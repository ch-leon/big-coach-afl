import { expect, it, vi } from 'vitest';
import { resolveKits } from '../../src/art/match/kitClash';
import { RETIRE_HARD_AGE } from '../../src/config';
import { bus } from '../../src/core/events';
import { buildNewGameState, loadState, type SeasonRecord } from '../../src/core/state';
import { careerNamespace, setCareerNamespace } from '../../src/core/storage/local';
import { FINALS_PREFIX } from '../../src/core/storageKeys';
import { buildChampionsSeries } from '../../src/data/championsSeries';
import { profileAppearanceKey } from '../../src/data/playerAppearance';
import type { MatchEvent, MatchResult, TeamSheet } from '../../src/sim/events';
import { fixtureBridge } from '../../src/systems/competitionCalendar';
import { drawOpenCup } from '../../src/systems/openCup';
import { archiveRetirees } from '../../src/systems/playerCareer';
import { applyMatchStats, buildAnnualReviewAdditions, snapshotBeforeRollover } from '../../src/systems/stats';
import { careerMoments, careerRow, retiredMoment } from '../../src/ui/careerMoments';
import { closeModal } from '../../src/ui/dom';
import { initMatchReport } from '../../src/ui/screens/matchReport';
import { competitions, entrySnapshots, progress } from '../data/leagueCareerFixtures';
import { cupDefinition } from '../fixtures/competition';
import { stubDocument } from './stubDom';

function match(planSide: 'home' | 'away' = 'home') {
  const state = buildNewGameState('Cove', 42);
  const c = state.competitions = competitions(1, false);
  const instance = c.instances.find(i => i.entrantIds.includes(state.clubId))!;
  const leagueId = c.world!.divisions.find(d => d.instanceId === instance.id)!.id;
  c.leagueCareer = { ...progress(), phase: 'active', accepted: {
    season: 1, leagueId, startInterval: 0, receiptId: 'receipt', allocationPolicy: 'adjacent-vacancy-v1',
    movements: [], ...entrySnapshots(c, 1, leagueId),
  } };
  const scheduled = instance.fixtures.find(f => (planSide === 'home' ? f.homeId : f.awayId) === state.clubId)!;
  state.week = scheduled.slot!;
  const fixture = fixtureBridge({ instance, fixture: scheduled });
  const sheet = (clubId: string): TeamSheet => ({ clubId, name: clubId === state.clubId ? state.clubName : 'Bay',
    colors: ['#214185', '#fcc344'], attack: 60, defense: 60, kicking: 60, fitness: 60 });
  const sheets = { home: sheet(fixture.homeId), away: sheet(fixture.awayId) };
  state.league.clubs = Object.values(sheets).map(({ clubId, name, colors }) => ({ id: clubId, name, colors, strength: 60 }));
  const team = sheets[planSide];
  const skipper = state.squad[0]!, sub = state.squad[1]!;
  skipper.career = { games: 99, tries: 3, tackles: 44, lineBreaks: 1 };
  sub.career = { games: 0, tries: 0, tackles: 0, lineBreaks: 0 };
  sub.appearanceKey = profileAppearanceKey('v1-academy-intake');
  team.captain = skipper.id;
  team.roster = [{ ...skipper }];
  team.bench = [{ ...sub }];
  const kickoff: MatchEvent = { t: 0, kind: 'kickoff', teamId: sheets.away.clubId };
  const score: MatchEvent = { t: 3, kind: 'try', detail: 'bonus', teamId: state.clubId, playerId: sub.id, player: sub.name };
  const freeze = () => careerMoments(state, fixture, { planSide }, sheets);
  return { state, scheduled, fixture, team, sheets, skipper, sub, freeze, kickoff, score };
}

it.each(['home', 'away'] as const)('uses the real %s captain and bench scorer once, independent of their slot or voice', side => {
  const { state, team, sheets, skipper, sub, freeze, kickoff, score } = match(side);
  const picture = freeze()!;
  const watch = picture.reader();
  const events = [kickoff, score, { ...score, t: 8 }];
  state.squad = applyMatchStats(state.squad, events, team, state.season);
  expect(state.squad[0]!.career?.games).toBe(100);
  expect(state.squad[1]!.career).toMatchObject({ games: 0, tries: 2 });
  expect(watch(kickoff)).toMatchObject({ kind: 'hundred', player: { id: skipper.id } });
  expect(watch(kickoff)).toBeUndefined();
  expect(watch({ ...score, teamId: 'elsewhere' })).toBeUndefined();
  expect(watch({ ...score, kind: 'conversion' })).toBeUndefined();
  const first = watch(score)!;
  expect(first).toMatchObject({ kind: 'first', detail: 'Off the bench', kit: resolveKits(sheets.home, sheets.away)[side],
    player: { id: sub.id, name: sub.name, appearanceKey: sub.appearanceKey } });
  expect(watch(score)).toBeUndefined();
  // A resumed match restores the opening and try silently. A report can read them again from scratch.
  const restore = picture.reader();
  restore(kickoff);
  restore(score);
  expect([restore(kickoff), restore(score)]).toEqual([undefined, undefined]);
  expect(events.map(picture.reader()).map(m => m?.kind)).toEqual(['hundred', 'first', undefined]);
  expect(freeze()).toBeUndefined();
});

it('never turns a substitute on 99 games, a different starter, or an adjacent game into the captain’s hundredth', () => {
  const { team, sub, skipper, freeze } = match();
  expect(freeze()!.reader()({ t: 5, kind: 'kickoff', teamId: team.clubId })).toBeUndefined();
  sub.career = { ...skipper.career! };
  team.captain = sub.id;
  expect(freeze()).toBeUndefined();
  team.captain = skipper.id;
  for (const n of [98, 100, NaN]) {
    skipper.career!.games = n;
    expect(freeze()).toBeUndefined();
  }
});

it('does not fill in absent or contradictory totals, including a new intake with no record', () => {
  const { skipper, sub, freeze } = match();
  const a = skipper.career!, b = sub.career!;
  delete skipper.career;
  delete sub.career;
  expect(freeze()).toBeUndefined();
  skipper.career = a;
  sub.career = b;
  skipper.seasonStats = { ...a, season: 1, games: 100 };
  sub.seasonStats = { ...b, season: 1, tries: 1 };
  expect(freeze()).toBeUndefined();
});

it('uses a unique legacy name only on its own sheet, and never rescues a bad ID or chooses between namesakes', () => {
  const { freeze, state, skipper, sub, team, score } = match();
  const nameOnly: MatchEvent = { kind: 'try', t: 4, player: sub.name, teamId: state.clubId };
  expect(freeze()!.reader()(nameOnly)?.player.id).toBe(sub.id);
  expect(freeze()!.reader()({ ...score, playerId: 'stale' })).toBeUndefined();
  expect(freeze()!.reader()({ ...score, player: skipper.name })).toBeUndefined();
  team.roster![0]!.name = skipper.name = sub.name;
  const read = freeze()!.reader();
  expect(read(nameOnly)).toBeUndefined();
  expect(read(score)).toBeUndefined();
  expect(freeze()!.reader()(score)?.player.id).toBe(sub.id);
  state.squad.push({ ...sub });
  expect(freeze()!.reader()(score)).toBeUndefined();
  state.squad.pop();
  team.roster!.push({ ...sub });
  expect(freeze()!.reader()(score)).toBeUndefined();
});

it('stays out of an authored demo, a stale match and mismatched teams', () => {
  const { freeze, scheduled, fixture, team } = match();
  const original = careerNamespace();
  try {
    setCareerNamespace(FINALS_PREFIX);
    expect(freeze()).toBeUndefined();
  } finally { setCareerNamespace(original); }
  fixture.round++;
  expect(freeze()).toBeUndefined();
  fixture.round--;
  scheduled.status = 'completed';
  expect(freeze()).toBeUndefined();
  scheduled.status = 'scheduled';
  team.clubId = 'other';
  expect(freeze()).toBeUndefined();
});

it('reserves the last-game picture for a starter at the hard limit in the last calendar slot', () => {
  const { skipper, sub, scheduled, fixture, state, freeze } = match();
  skipper.age = sub.age = RETIRE_HARD_AGE - 1;
  expect(freeze()!.farewells).toEqual([]);
  scheduled.stageId = fixture.stageId = 'finals';
  scheduled.slot = fixture.slot = state.week = state.competitions!.calendar!.slots.length;
  expect(freeze()!.farewells.map(m => m.player.id)).toEqual([skipper.id]);
  skipper.age--;
  expect(freeze()!.farewells).toEqual([]);
});

it('waits for a confirmed retirement and keeps the text alone when the archive is ambiguous', () => {
  const { state, skipper } = match();
  skipper.age = 34;
  const before = snapshotBeforeRollover(state);
  const next = { ...state, season: 2, week: 1, squad: state.squad.slice(1) };
  const retired = archiveRetirees(next, [{ ...skipper, age: 35 }], next);
  const entry: SeasonRecord = { season: 1, ladderPosition: 2, premiership: false, review: buildAnnualReviewAdditions(before, retired) };
  const row = entry.review!.retired![0]!;
  expect(retiredMoment(state, entry, row)).toBeUndefined();
  expect(retiredMoment(next, entry, row)).toBeUndefined();
  const moment = retiredMoment(retired, entry, row)!;
  expect(moment.player.id).toBe(skipper.id);
  expect(moment.detail).toBe('99 career games');
  stubDocument();
  try {
    const badge = careerRow(moment);
    expect(badge.textContent).toContain('Retired at 35');
    expect(badge.textContent).toContain(skipper.name);
  } finally { vi.unstubAllGlobals(); }
  retired.playerPopulation.retired.push({ ...retired.playerPopulation.retired[0]!, id: 'twin' });
  expect(retiredMoment(retired, entry, row)).toBeUndefined();
});

it.each(['played', 'forfeit', 'other fixture', 'not finished', 'other score'] as const)(
  'waits for the same played fixture to settle before showing its farewell and skipped scores (%s)', how => {
    const { state, team, scheduled, fixture, sheets, kickoff, skipper, sub, score } = match();
    skipper.age = RETIRE_HARD_AGE - 1;
    scheduled.stageId = fixture.stageId = 'finals';
    scheduled.slot = fixture.slot = state.week = state.competitions!.calendar!.slots.length;
    const result: MatchResult = {
      homeScore: 10, awayScore: 0, events: [kickoff, score, { ...score, t: 5 }], weather: 'clear',
      stats: { possession: [50, 50], tackles: [0, 0], errors: [0, 0], tries: [2, 0] }, momentumTimeline: [], injuries: [],
    };
    loadState(state);
    stubDocument();
    const stop = initMatchReport();
    try {
      bus.emit('match:started', { fixture, ...sheets, live: { seed: 42, weather: 'clear', planSide: 'home' } });
      if (how !== 'not finished') {
        const played = how === 'other fixture' ? { ...fixture, round: 5 } : fixture;
        bus.emit('match:finished', { fixture: played, result, skipped: true });
      }
      expect(document.body.querySelector('.nrl-report')).toBeNull();
      state.squad = applyMatchStats(state.squad, result.events, team, state.season);
      scheduled.status = 'completed';
      scheduled.result = { homeScore: how === 'other score' ? 4 : 10, awayScore: 0, decider: how === 'forfeit' ? 'forfeit' : 'score', winnerId: state.clubId };
      bus.emit('match:committed', { fixture, result });
      const report = document.body.querySelector('.nrl-report')!;
      const rows = Array.from(report.querySelectorAll('[data-career-moment]'));
      expect(rows.map(row => row.getAttribute('data-career-moment'))).toEqual(how === 'played' ? ['hundred', 'first', 'farewell'] : []);
      if (how === 'played') {
        expect(rows[1]!.textContent).toContain(sub.name);
        expect(rows[1]!.textContent).toContain('Cove · Off the bench');
        expect(rows[2]!.textContent).toContain(skipper.name);
        expect(rows[2]!.textContent).toContain('100 career games');
      }
    } finally {
      stop();
      closeModal();
      vi.unstubAllGlobals();
    }
  });

it('counts an official Open Cup or Champions Series score in the same career, never an exhibition', () => {
  const { state, sheets, fixture, kickoff, score } = match();
  const c = state.competitions!;
  const definition = cupDefinition('au');
  definition.id = 'au:open-cup';
  definition.stages[0]!.slotIds = [1, 2];
  const { instance: cup } = drawOpenCup({ definition, season: 1, seed: 4, clubIds: [state.clubId, fixture.awayId], currentSlot: 0 });
  const series = buildChampionsSeries(c.instances[0]!, state.clubId, fixture.awayId, false);
  c.instances.push(cup, series);
  for (const instance of [cup, series]) {
    const game = instance.fixtures[0]!;
    state.week = game.slot!;
    const side = game.homeId === state.clubId ? 'home' : 'away';
    const selected = side === 'home' ? sheets : { home: sheets.away, away: sheets.home };
    const freeze = () => careerMoments(state, fixtureBridge({ instance, fixture: game }), { planSide: side }, selected);
    const read = freeze()!.reader();
    expect(read(kickoff)?.kind).toBe('hundred');
    expect(read(score)?.kind).toBe('first');
    instance.definition.format = { kind: 'exhibition' };
    expect(freeze()).toBeUndefined();
  }
});
