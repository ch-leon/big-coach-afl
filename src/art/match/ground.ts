// src/art/match/ground.ts — which ground a fixture is played on (#824).
//
// Home matches use the club's saved buildings (economy.facilityLevel, the
// level the gate's capacity reads) and that fixture's gate (economy.homeGate,
// read only). Away matches use the home club's league:
// a small stand in Local, the full ground in the Premier League. A save with
// no league ladder (Classic) treats every away ground as Premier, the one
// league that mode has. The art worker never imports this: it receives the
// plain GroundLook.
import { divisionForClub } from '../../data/competitionDivisions';
import { tierForRank, type FinanceTier } from '../../data/financeRules';
import type { Fixture, GameState } from '../../core/state';
import { facilityLevel, homeGate } from '../../systems/economy';
import { leagueTitleRewards } from '../../systems/leagueTitleRewards';
import { CLASSIC_GROUND, type GroundLook } from './stadium';
import { venueLetters } from './venue';
import { pieQueueLength } from './venueLife';

/** How an away ground reads, by the home club's league. Fill is the picture, not the gate. */
const AWAY_GROUND: Record<FinanceTier, GroundLook> = {
  local: { stand: 1, sponsor: 1, canteen: 1, fill: 0.72 },
  championship: { stand: 2, sponsor: 2, canteen: 2, fill: 0.86 },
  premier: { stand: 3, sponsor: 3, canteen: 3, fill: 1 },
};

function venueTier(state: GameState, fixture: Fixture, neutral: boolean): FinanceTier {
  const world = state.competitions?.world;
  const instances = state.competitions?.instances;
  if (!world || !instances) return 'premier';
  // The order of the sides in a neutral draw mustn't choose the stadium.
  const rank = neutral
    ? world.divisions.find(d => d.instanceId === fixture.competitionId)?.rank
    : divisionForClub(world, instances, fixture.homeId)?.division.rank;
  return rank === 0 || rank === 1 || rank === 2 ? tierForRank(rank) : 'premier';
}

function isNeutral(state: GameState, fixture: Fixture): boolean {
  if (!fixture.competitionId || !fixture.id) return false;
  const instance = state.competitions?.instances.find((i) => i.id === fixture.competitionId);
  return instance?.fixtures.find((f) => f.id === fixture.id)?.neutral === true;
}

function isClubHome(state: GameState, fixture: Fixture): boolean {
  return fixture.homeId === state.clubId && !isNeutral(state, fixture);
}

/** Show the year beside the Lid only in home fixtures played after the winning season. */
function premierSeasonAtMatch(state: GameState, fixture: Fixture): number | undefined {
  const season = state.competitions?.instances.find(instance => instance.id === fixture.competitionId)?.season;
  if (!season || !Number.isSafeInteger(season) || !state.history?.length || !isClubHome(state, fixture)) return;
  const { trophySeason } = leagueTitleRewards(state);
  if (trophySeason === undefined || !Number.isSafeInteger(trophySeason) || trophySeason <= 0 || trophySeason >= season) return;
  return trophySeason;
}

export function premierTrophyAtMatch(state: GameState, fixture: Fixture): boolean {
  return premierSeasonAtMatch(state, fixture) !== undefined;
}

/** The ground drawn for `fixture` from the saved club. The same save draws the same ground. */
export function groundForMatch(state: GameState, fixture: Fixture | undefined): GroundLook {
  if (!fixture) return CLASSIC_GROUND;
  const club = (id: string): string => venueLetters(id === state.clubId ? state.clubName : state.league.clubs.find(c => c.id === id)?.name);
  const home = club(fixture.homeId);
  if (isNeutral(state, fixture)) {
    return {
      ...AWAY_GROUND[venueTier(state, fixture, true)],
      signs: { kind: 'neutral', home, away: club(fixture.awayId) },
    };
  }
  if (fixture.homeId !== state.clubId) {
    // Rival clubs have names and kits, but no saved venue names or gate figures.
    const look = AWAY_GROUND[venueTier(state, fixture, false)];
    return home ? { ...look, signs: { kind: 'host', club: home, ground: '' } } : look;
  }
  const gate = homeGate(state, fixture);
  const fill = gate.capacity > 0 ? gate.attendance / gate.capacity : 0;
  const ground = venueLetters(state.groundName);
  const stand = facilityLevel(state, 'grandstand');
  const canteen = facilityLevel(state, 'canteen');
  // The same gate spread over more seats still buys just as many pies.
  const queue = canteen ? pieQueueLength(gate.attendance) : 0;
  const premierSeason = stand ? premierSeasonAtMatch(state, fixture) : undefined;
  return {
    stand,
    sponsor: facilityLevel(state, 'sponsorBoard'),
    canteen,
    fill,
    ...(queue ? { queue } : {}),
    ...(premierSeason !== undefined ? { premierSeason } : {}),
    // Keep the home end and colours even if neither name fits the pixel alphabet.
    signs: { kind: 'host', club: home, ground },
  };
}

/** The away picture for a tier, for tests that do not build a whole career. */
export function awayGround(tier: FinanceTier): GroundLook {
  return AWAY_GROUND[tier];
}
