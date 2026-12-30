// A fixture's own pictures and facts (#2109). The live banner and the report
// each start with the same pre-match evidence. Neither needs a voice setting.
import { kitFromColors, kitFromDesign, type Kit } from '../art/match/kit';
import { resolveKits } from '../art/match/kitClash';
import { portraitDataUrl } from '../art/portrait';
import { RETIRE_HARD_AGE } from '../config';
import type { LiveMatchData } from '../core/events';
import type { Fixture, GameState, Player, SeasonRecord } from '../core/state';
import { careerNamespace } from '../core/storage/local';
import { isChampionsSeries } from '../data/championsSeries';
import type { MatchEvent, TeamSheet } from '../sim/events';
import { matchActors } from '../sim/matchActors';
import { calendarFixtureContext } from '../systems/competitionCalendar';
import { isOpenCupInstance } from '../systems/openCup';
import { el } from './dom';
import './careerMoments.css';

export interface CareerMoment {
  kind: 'first' | 'hundred' | 'farewell' | 'retired';
  player: Pick<Player, 'id' | 'name' | 'appearanceKey' | 'position'>;
  kit: Kit;
  club: string;
  label: string;
  detail?: string;
}

export interface CareerMoments {
  farewells: CareerMoment[];
  reader(): (event: MatchEvent) => CareerMoment | undefined;
}

function recorded(p: Pick<Player, 'career' | 'seasonStats'>, stat: 'tries' | 'games'): number | undefined {
  const total = p.career?.[stat];
  if (total === undefined || !Number.isSafeInteger(total) || total < 0) return;
  const season = p.seasonStats;
  if (season && (!Number.isSafeInteger(season[stat]) || season[stat] < 0 || season[stat] > total)) return;
  return total;
}

function gamesPlayed(games: number | undefined): { detail?: string } {
  return games ? { detail: `${games} career game${games === 1 ? '' : 's'}` } : {};
}

/** Freeze the accepted division, the actual starters and the interchange bench.
 * The launch demo's club has a scripted past. Its opening zeros prove nothing. */
export function careerMoments(state: GameState, fixture: Fixture | undefined,
  live: Pick<LiveMatchData, 'planSide' | 'coachSide'>, sheets: { home: TeamSheet; away: TeamSheet }): CareerMoments | undefined {
  const side = live.planSide;
  const career = state.competitions?.leagueCareer;
  const entry = career?.accepted;
  if (careerNamespace() !== null || !side || (live.coachSide && live.coachSide !== side) ||
      !fixture || fixture.result || fixture.unplayed || fixture.homeId === fixture.awayId ||
      sheets.home.clubId !== fixture.homeId || sheets.away.clubId !== fixture.awayId ||
      sheets[side].clubId !== state.clubId || career?.phase !== 'active' ||
      career.clubId !== state.clubId || entry?.season !== state.season) return;
  const current = calendarFixtureContext(state, fixture);
  const division = state.competitions?.world?.divisions.find(d => d.id === entry.leagueId);
  if (!current || !division || current.fixture.result || !current.instance.entrantIds.includes(state.clubId)) return;
  // Matchday counts these competitive starts and tries on the same career tally.
  const league = division.instanceId === current.instance.id && current.instance.definition.format.kind === 'league'
    && (fixture.stageId === 'regular' || fixture.stageId === 'finals');
  const cup = current.instance.definition.format.kind === 'knockout' && isOpenCupInstance(current.instance);
  if (!league && !cup && !isChampionsSeries(current.instance)) return;

  const { homeId, awayId } = fixture;
  const team = sheets[side];
  const { clubId } = team;
  const starters = team.roster ?? [];
  const players = [...starters, ...(team.bench ?? [])];
  const resolve = matchActors({ clubId, roster: players.map(p => ({ ...p })) });
  const kit = resolveKits(sheets.home, sheets.away)[side];
  const lastWeek = league && state.week === state.competitions?.calendar?.slots.length;
  let captain: CareerMoment | undefined;
  const firsts = new Map<string, CareerMoment>();
  const farewells: CareerMoment[] = [];
  for (const actor of players) {
    const { id, name, position, appearanceKey } = actor;
    if (!id || !name.trim() || players.filter(p => p.id === id).length !== 1) continue;
    const matches = state.squad.filter(p => p.id === id);
    if (matches.length !== 1 || matches[0]!.name !== name || matches[0]!.appearanceKey !== appearanceKey) continue;
    const person = matches[0]!;
    const player = { id, name, position, ...(appearanceKey ? { appearanceKey } : {}) };
    const badge = { player, club: team.name, kit };
    const starter = starters.includes(actor);
    if (recorded(person, 'tries') === 0) {
      firsts.set(id, { ...badge, kind: 'first', label: 'First career try', ...(starter ? {} : { detail: 'Off the bench' }) });
    }
    if (!starter) continue; // Only a start earns a game.
    const games = recorded(person, 'games');
    if (id === team.captain && games === 99) {
      captain = { ...badge, kind: 'hundred', label: 'Captain · 100th game' };
    }
    // At the hard age even a worn-in Scrum Cap cannot buy another season.
    // Show this only after the last week has an accepted, played result.
    if (lastWeek && person.age + 1 === RETIRE_HARD_AGE) {
      farewells.push({ ...badge, kind: 'farewell', label: 'Last game · Thanks for the footy',
        ...gamesPlayed(games === undefined ? undefined : games + 1) });
    }
  }
  if (!captain && !firsts.size && !farewells.length) return;
  return {
    farewells,
    /** A fresh reader per playback or report. A silent restore consumes exactly
     * the same events. Watching a replay never feeds the live log again. */
    reader() {
      let opening = true;
      const remaining = new Map(firsts);
      return (event: MatchEvent): CareerMoment | undefined => {
        if (opening && event.kind === 'kickoff') {
          opening = false;
          if (event.t === 0 && (event.teamId === homeId || event.teamId === awayId)) return captain;
          return;
        }
        if (event.kind !== 'try' || event.teamId !== clubId || !remaining.size) return;
        const id = resolve(event)?.id;
        if (!id) {
          // An ambiguous earlier try makes a later "first" unsafe, too.
          for (const [key, possible] of remaining) {
            if (!event.player || possible.player.name === event.player) remaining.delete(key);
          }
          return;
        }
        const first = remaining.get(id);
        remaining.delete(id);
        if (first && (!event.player || event.player === first.player.name)) return first;
        return;
      };
    },
  };
}

/** Review rows keep a name and age only. Require one matching archived
 * identity and a last spell ending at this club on the retirement date. */
export function retiredMoment(state: GameState, entry: SeasonRecord, person: { name: string; age: number }): CareerMoment | undefined {
  const { name, age } = person;
  if (state.season <= entry.season || entry.review?.retired?.filter(p => p.name === name && p.age === age).length !== 1) return;
  const records = state.playerPopulation.retired.filter(p => p.name === name && p.age === age && p.retiredAt.season === entry.season + 1);
  const p = records[0];
  const colours = state.league.clubs.find(c => c.id === state.clubId)?.colors;
  if (records.length !== 1 || !p || !colours) return;
  const spells = p.clubHistory.spells;
  const last = spells[spells.length - 1];
  if (!last || last.clubId !== state.clubId || last.end?.season !== p.retiredAt.season || last.end.week !== p.retiredAt.week ||
      (last.departure !== 'retirement' && last.departure !== 'expiry')) return;
  const kit = state.kit ? kitFromDesign(colours[0], state.kit) : kitFromColors(colours, state.clubId);
  return { player: p, club: state.clubName, kit, kind: 'retired', label: `Retired at ${age} · Thanks for the footy`,
    ...gamesPlayed(recorded(p, 'games')) };
}

export function careerPortrait({ player, kit }: CareerMoment): HTMLElement {
  const src = portraitDataUrl(player, kit);
  return el('img', { class: 'nrl-career-face', attrs: { src, alt: '', 'data-career-player': player.id } });
}

export function careerRow(moment: CareerMoment): HTMLElement {
  return el('div', { class: 'nrl-career-row', attrs: { 'data-career-moment': moment.kind } },
    careerPortrait(moment),
    el('div', {}, el('span', { text: moment.label }), el('bdi', { text: moment.player.name }),
      el('small', { text: moment.detail ? `${moment.club} · ${moment.detail}` : moment.club })));
}
