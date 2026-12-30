// What a new building, or a week that opened something, lets the coach do: the "Now open"
// card's tiles and its one button (docs/specs/reward-moments.md). Reads the state only.
// ui/rewardMoment.ts draws it.
import type { GameState, PlacedFacility } from '../core/state';
import { drillsFor } from '../data/drills';
import { CAMP_WEEK, CAP_UPGRADE_TIERS } from '../data/economySinks';
import { FACILITY_CATALOG, STARTING_FACILITIES, type FacilityDefId } from '../data/facility';
import { capUpgradePrice, STAFF_APPOINTMENT_PRICES, type FinanceLevel } from '../data/financeRules';
import { CHALLENGE_EDITIONS } from '../data/individualChallengeRules';
import { MISSION_FIRST_WEEK, MISSION_IDS, MISSIONS } from '../data/missions';
import { OUTREACH_DAY_IDS, OUTREACH_DAYS } from '../data/outreach';
import { CAMP_RULES } from '../data/playerAssignmentRules';
import { PLAY_LIST } from '../data/plays';
import { SIGN_SPACES, SPONSOR_IDS, SPONSORS } from '../data/sponsors';
import { buildPrice } from '../systems/buildPrice';
import { previewCamp } from '../systems/campWeek';
import { publishedCap } from '../systems/cap';
import { clubLoopOn } from '../systems/clubLoop';
import { matchIncomeTier } from '../systems/matchIncomeTier';
import { sponsorCardShown } from '../systems/noticeSubjects';
import { refreshNewFaces } from '../systems/recruitRefresh';
import type { RewardMoment, RewardPrize } from '../systems/rewardMoments';
import { sponsorBoardLevel, sponsorSigned, sponsorUnlocked } from '../systems/sponsors';
import { ATTACK_SPECIALITIES, attackCoach, STAFF_ROLES } from '../systems/staff';
import { focusLabel } from '../systems/training';
import { isFacilityOpen, isScreenOpen } from '../systems/unlocks';
import { fmtMoney } from '../utils/money';
import { officeCallNames } from './coachCallsText';
import { lineupSpecials } from './lineupSpecials';
import { clubMatchBase, sponsorPayText } from './screens/sponsors';

type Go = NonNullable<RewardMoment['go']>;
const DRILLS_GO: Go = { label: 'Open Drills', screen: 'drills' };

/** Where a building's button goes, when it isn't to its drill. */
const BUILDING_GO: Partial<Record<FacilityDefId, Go>> = {
  coachsOffice: { label: 'See calls', screen: 'calls' },
  scoutOffice: { label: 'Open Recruit', screen: 'recruit' },
  sponsorBoard: { label: 'Open Sponsors', screen: 'sponsors' },
  canteen: { label: 'Open Supporters', screen: 'supporters' },
  grandstand: { label: 'Open Supporters', screen: 'supporters' },
};

function buildingTiles(state: GameState, id: FacilityDefId, level: number): RewardPrize[] {
  const names = id === 'coachsOffice' && state.settings.coachCalls !== false ? officeCallNames(1) : [];
  const tiles: RewardPrize[] = names.length ? [{ art: { kind: 'skill' }, value: `${names.length} match calls`, label: names.join(', ') }] : [];
  if (!clubLoopOn(state)) return tiles;
  for (const drill of drillsFor(id)) {
    tiles.push({ art: { kind: 'skill' }, value: `${drill.effect.kind === 'stat' ? focusLabel(drill.effect.stat) : 'Recovery'} drill`, label: drill.name });
  }
  if (id === 'sponsorBoard') tiles.push({ art: { kind: 'sponsor' }, value: `${SIGN_SPACES[level]} sponsor signs`, label: 'to fill' });
  if (id === 'scoutOffice') tiles.push({ art: { kind: 'player' }, value: 'Send the scouts', label: `${refreshNewFaces(level)} new faces a trip` });
  for (const day of OUTREACH_DAY_IDS.map(d => OUTREACH_DAYS[d])) {
    if (day.unlock.kind === 'building' && day.unlock.building === id) tiles.push({ art: { kind: 'supporters' }, value: day.name, label: 'supporter day' });
  }
  for (const mission of MISSION_IDS.map(m => MISSIONS[m])) {
    if (mission.building === id) tiles.push({ art: { kind: 'player' }, value: mission.short, label: 'can turn up in Events' });
  }
  return tiles;
}

/** What `facility` lets the coach do now it is up, or null when it only helps in the background (Academy, Medical Bay). */
export function buildingOpened(state: GameState, facility: PlacedFacility): RewardMoment | null {
  if (state.cardWeek) return null;
  const { defId: id, level } = facility;
  const prizes = buildingTiles(state, id, level);
  if (!prizes.length) return null;
  return { id: `built:${facility.id}`, outcome: 'open', kicker: 'Now open', title: FACILITY_CATALOG[id].name, why: '', prizes,
    go: BUILDING_GO[id] ?? DRILLS_GO, facilityId: facility.id };
}

/** The calls a Coach's Office has just opened by going up a level. No other upgrade opens something to tap. */
export function buildingUpgraded(state: GameState, facility: PlacedFacility): RewardMoment | null {
  if (state.cardWeek || facility.defId !== 'coachsOffice' || state.settings.coachCalls === false) return null;
  const names = officeCallNames(facility.level);
  if (!names.length) return null;
  return { id: `upgraded:${facility.id}:${facility.level}`, outcome: 'open', kicker: 'Now open', title: `Coach’s Office level ${facility.level}`, why: '',
    prizes: names.map(name => ({ art: { kind: 'skill' }, value: name, label: 'match call' })), go: BUILDING_GO.coachsOffice! };
}

/** Something the club can use now, for the one card a settled week may bring. */
interface Opening {
  /** Kept in settings.openingsSeen once it has shown. */
  id: string;
  /** The coach is already using it, so it needs no card. */
  used?: boolean;
  /** Kept beside `id`: what the card named, so only that one's toast goes. */
  named?: string;
  moment: () => RewardMoment;
}

const LAST_EVENTS_WEEK = 6;
const open = (id: string, title: string, prizes: RewardPrize[], go: Go, kicker = 'Now open'): RewardMoment =>
  ({ id, outcome: 'open', kicker, title, why: '', prizes, go });

/** SEASON's entries: they open one a week from Week 4, so one card names the lot. */
function eventsOpening(state: GameState): Opening | null {
  const { closesWeek } = CAMP_RULES;
  const cup = state.competitions?.openCupEntry?.current;
  if (state.competitions?.leagueCareer?.phase !== 'active' || state.week < closesWeek || state.week > LAST_EVENTS_WEEK) return null;
  const derby = CHALLENGE_EDITIONS.showground;
  const rows: [week: number, prize: RewardPrize][] = [
    [closesWeek, { art: { kind: 'skill' }, value: CAMP_RULES.title, label: `enter in Week ${closesWeek}` }],
    [derby.bookingEndWeek, { art: { kind: 'player' }, value: derby.name, label: `enter in Week ${derby.bookingEndWeek}` }],
  ];
  if (cup?.season === state.season) rows.push([cup.deadline - 1, { art: { kind: 'trophy' }, value: cup.definition.name, label: `enter in Week ${cup.deadline - 1}` }]);
  if (clubLoopOn(state)) rows.push([Infinity, { art: { kind: 'supporters' }, value: 'Missions', label: `from Week ${MISSION_FIRST_WEEK}` }]);
  return { id: 'events', moment: () => open('events', 'Events', rows.filter(([week]) => week >= state.week).map(([, prize]) => prize), { label: 'Open Events', screen: 'events' }) };
}

function playsOpening(state: GameState): Opening | null {
  if (!isScreenOpen(state, 'staff')) return null;
  return { id: 'plays', used: !!attackCoach(state), moment: () => open('screen:staff', 'Set plays', [
    { art: { kind: 'player' }, value: 'Attack coach', label: `from ${fmtMoney(Math.min(...ATTACK_SPECIALITIES.map(sp => STAFF_APPOINTMENT_PRICES[sp])))}` },
    { art: { kind: 'skill' }, value: `${PLAY_LIST.length} plays`, label: 'to buy' },
    { art: { kind: 'player' }, value: `${STAFF_ROLES.length} more staff`, label: 'in Squad' },
  ], { label: 'Open Plays', screen: 'plays' }) };
}

function starMoveOpening(state: GameState): Opening | null {
  if (state.settings.coachCalls === false) return null;
  const nine = new Set(state.squad.filter(p => state.lineup.starters.includes(p.id)).map(p => p.name));
  const row = lineupSpecials(state).own.find(r => nine.has(r.name));
  if (!row) return null;
  return { id: 'star-move', moment: () => open('star-move', row.special, [
    { art: { kind: 'player' }, value: row.name, label: 'his special' },
    { art: { kind: 'skill' }, value: 'Call it in a match', label: 'once a half' },
  ], { label: 'Open Lineup', screen: 'lineup' }) };
}

function sponsorOpening(state: GameState): Opening | null {
  const came = SPONSOR_IDS.filter(id => SPONSORS[id].unlock.kind !== 'board' && sponsorUnlocked(state, id));
  const keen = came.find(id => !sponsorSigned(state, id));
  const used = came.some(id => sponsorSigned(state, id));
  if (!clubLoopOn(state) || !came.length || (!used && !sponsorBoardLevel(state))) return null;
  return { id: 'sponsor', used, ...(keen ? { named: sponsorCardShown(keen) } : {}), moment: () => {
    const def = SPONSORS[keen!];
    return open('sponsor', def.name, [
      { art: { kind: 'sponsor' }, value: 'Ready to sit down', label: `${def.sitDowns} sit-downs to sign` },
      { art: { kind: 'cash' }, value: sponsorPayText(def, clubMatchBase(state)), label: 'once signed' },
    ], { label: 'Open Sponsors', screen: 'sponsors' }, 'New sponsor');
  } };
}

function campOpening(state: GameState): Opening | null {
  if (!clubLoopOn(state)) return null;
  const used = !!state.clubLoop.camp?.startedAt;
  const camp = previewCamp(state);
  if (!used && !camp.ok) return null;
  return { id: 'camp-week', used, moment: () => open('camp-week', 'Camp Week', [
    { art: { kind: 'skill' }, value: `+${CAMP_WEEK.GAIN} speed, strength, stamina`, label: `whole squad, next ${CAMP_WEEK.MATCHES} matches` },
    { art: { kind: 'currency', currency: 'electrolytes' }, value: `${CAMP_WEEK.PROTEIN[matchIncomeTier(state)]} Protein`, label: 'you have enough' },
  ], { label: 'Open Squad', screen: 'squad' }) };
}

function capOpening(state: GameState): Opening | null {
  const { tier, purchasedLevel } = state.capAccount;
  const price = capUpgradePrice(tier, purchasedLevel);
  if (!state.competitions?.leagueCareer || !CAP_UPGRADE_TIERS.includes(tier)) return null;
  return { id: 'cap', used: purchasedLevel > 0 || price === null, moment: () => {
    const now = publishedCap(state.capAccount);
    const next = publishedCap({ ...state.capAccount, purchasedLevel: (purchasedLevel + 1) as FinanceLevel });
    return open('cap', 'Raise your salary cap', [
      { art: { kind: 'player' }, value: `+${fmtMoney(next - now)}`, label: 'cap room' },
      { art: { kind: 'cash' }, value: fmtMoney(price!), label: 'to buy, once a season' },
    ], { label: 'Open Finance', screen: 'finance' });
  } };
}

/** Buildings the club may put up and hasn't: one card for the lot, each kept by its own id. */
function buildingOpenings(state: GameState): Opening[] {
  return (Object.keys(FACILITY_CATALOG) as FacilityDefId[])
    .filter(id => isFacilityOpen(state, id) && !(STARTING_FACILITIES as readonly FacilityDefId[]).includes(id))
    .map(id => ({ id: `build:${id}`, used: state.facilities.some(f => f.defId === id), moment: () => buildMoment(state, [id]) }));
}

function buildMoment(state: GameState, ids: readonly FacilityDefId[]): RewardMoment {
  const one = ids.length === 1;
  return open(`buildings:${ids.join()}`, one ? FACILITY_CATALOG[ids[0]!].name : `${ids.length} new buildings`, ids.map(id => {
    const { name } = FACILITY_CATALOG[id];
    const price = fmtMoney(buildPrice(state, FACILITY_CATALOG[id], 1));
    return { art: { kind: 'facility', id }, value: one ? price : name, label: one ? 'to build' : price };
  }), { label: 'Open Build', screen: 'build' }, 'Ready to build');
}

/** In the order they get a week's one card. Events lead, because their entries close. */
function openings(state: GameState): Opening[] {
  if (state.cardWeek || state.sacked) return [];
  return [eventsOpening(state), playsOpening(state), ...buildingOpenings(state), capOpening(state), starMoveOpening(state), sponsorOpening(state), campOpening(state)]
    .filter(o => o !== null);
}

/**
 * What counts as already shown for a career with no record yet: nothing on a new one, and
 * everything open now on one already under way, so it only hears about what opens next.
 */
export function openingsBaseline(state: GameState): string[] {
  const fresh = state.season === 1 && state.week <= 1;
  if (!fresh) {
    const now = openings(state).map(o => o.id).filter(id => id !== 'events');
    return state.season === 1 && state.week < CAMP_RULES.closesWeek ? now : ['events', ...now];
  }
  // A career started with everything open has no buildings or staff left to announce.
  return state.unlocks ? [] : ['plays', ...buildingOpenings(state).map(o => o.id)];
}

/**
 * The one card this week may bring, or null, and the record to keep once it has shown. What
 * waits its turn is found again next week, unless the coach has started using it by then.
 */
export function nextOpening(state: GameState, seen: readonly string[]): { moment: RewardMoment | null; seen: string[] } {
  const all = openings(state);
  const used = all.filter(o => o.used && !seen.includes(o.id)).map(o => o.id);
  const first = all.find(o => !o.used && !seen.includes(o.id));
  if (!first) return { moment: null, seen: [...seen, ...used] };
  if (!first.id.startsWith('build:')) return { moment: first.moment(), seen: [...seen, ...used, first.id, ...(first.named ? [first.named] : [])] };
  const ids = buildingOpenings(state).filter(o => !o.used && !seen.includes(o.id)).map(o => o.id);
  return { moment: buildMoment(state, ids.map(id => id.slice('build:'.length) as FacilityDefId)), seen: [...seen, ...used, ...ids] };
}
