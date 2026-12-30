import { describe, it, expect } from 'vitest';
import { mkEvent, type MatchEvent } from '../../src/sim/events';
import { foldEvents, playerOfTheMatch, applyMatchStats, topTryScorer, applyTenure, addPotm, potmSummary } from '../../src/systems/stats';
import { createNewGame } from '../../src/core/state';

const log: MatchEvent[] = [
  mkEvent(5, 'try', 'player', { player: 'Ann' }),
  mkEvent(9, 'tackle', 'player', { player: 'Bob' }),
  mkEvent(10, 'tackle', 'player', { player: 'Bob' }),
  mkEvent(11, 'big-hit', 'player', { player: 'Bob' }),
  mkEvent(20, 'break', 'player', { player: 'Ann' }),
  mkEvent(30, 'try', 'player', { player: 'Ann' }),
  mkEvent(31, 'try', 'rival', { player: 'Zed' }),
  mkEvent(40, 'error', 'player', { player: 'Bob' }),
];

describe('foldEvents', () => {
  it('matches a hand-built log', () => {
    const sheet = { clubId: 'player', roster: [
      { id: 'a', name: 'Ann', position: 'prop' as const },
      { id: 'b', name: 'Bob', position: 'centre' as const },
    ] };
    const m = foldEvents(log, sheet);
    expect(m.get('a')).toEqual({ games: 0, tries: 2, tackles: 0, lineBreaks: 1 });
    expect(m.get('b')).toEqual({ games: 0, tries: 0, tackles: 3, lineBreaks: 0 });
    expect(m.has('Zed')).toBe(false);
  });
});

describe('playerOfTheMatch', () => {
  it('is deterministic and picks from the winning side', () => {
    const r = { homeScore: 12, awayScore: 4, events: log };
    const a = playerOfTheMatch(r, 'player', 'rival');
    expect(a).toEqual(playerOfTheMatch(r, 'player', 'rival'));
    expect(a?.name).toBe('Ann');
    expect(playerOfTheMatch({ ...r, homeScore: 0, awayScore: 8 }, 'player', 'rival')?.name).toBe('Zed');
  });
  it('breaks ties by name', () => {
    const ev = [mkEvent(1, 'try', 'player', { player: 'Y' }), mkEvent(2, 'try', 'player', { player: 'X' })];
    expect(playerOfTheMatch({ homeScore: 8, awayScore: 0, events: ev }, 'player', 'r')?.name).toBe('X');
  });
});

describe('applyMatchStats / tenure', () => {
  it('attributes named events only to players on the frozen sheet, including the bench', () => {
    const [starter, bench, absent] = createNewGame('T', 1).squad.slice(0, 3).map((p, i) => ({ ...p, name: i === 0 ? 'Ann' : 'Bob' }));
    const squad = [absent!, starter!, bench!];
    const sheet = { clubId: 'player', roster: [starter!], bench: [bench!] };
    const out = applyMatchStats(squad, log, sheet, 1);
    expect(out[0]).toBe(absent);
    expect(out[1]!.career).toEqual({ games: 1, tries: 2, tackles: 0, lineBreaks: 1 });
    expect(out[2]!.career).toEqual({ games: 0, tries: 0, tackles: 3, lineBreaks: 0 });
  });

  it('adds games, career and season tallies; legend after 3 seasons', () => {
    const squad = createNewGame('T', 1).squad.slice(0, 2).map((p, i) => ({ ...p, name: ['Ann', 'Bob'][i]! }));
    const out = applyMatchStats(squad, log, { clubId: 'player', roster: [squad[0]!], bench: [squad[1]!] }, 1);
    expect(out[0]!.career).toEqual({ games: 1, tries: 2, tackles: 0, lineBreaks: 1 });
    expect(out[1]!.career).toEqual({ games: 0, tries: 0, tackles: 3, lineBreaks: 0 });
    expect(topTryScorer(out, 1)).toEqual({ name: 'Ann', tries: 2 });
    expect(topTryScorer(out, 2)).toBeUndefined();
    const stamped = applyTenure(out, 1, 2);
    expect(stamped[0]!.joinedSeason).toBe(1);
    expect(stamped[0]!.traits.map((t) => t.id)).not.toContain('clubLegend');
    expect(applyTenure(stamped, 3, 4)[0]!.traits.map((t) => t.id)).toContain('clubLegend');
  });
});

it('uses only the frozen side for legacy identity, and never substitutes a name for an explicit ID', () => {
  const player = { id: 'p', name: 'Alex', position: 'prop' as const };
  const own = { clubId: 'player', roster: [player], bench: [{ ...player, id: 'bench' }] };
  // Even identical IDs and names on the two sides belong to separate players.
  const rival = { clubId: 'rival', roster: [player] };
  const events: MatchEvent[] = [
    mkEvent(1, 'try', 'player', { player: 'Alex' }),
    mkEvent(2, 'try', 'player', { player: 'Alex', playerId: 'unknown' }),
    mkEvent(3, 'try', 'player', { player: 'Display from kickoff', playerId: 'p' }),
    mkEvent(4, 'tackle', 'player', { player: 'Alex', playerId: 'bench' }),
    mkEvent(5, 'try', 'rival', { player: 'Alex' }),
    mkEvent(6, 'tackle', 'rival', { playerId: 'p' }),
  ];
  expect(foldEvents(events, own)).toEqual(new Map([
    ['p', { games: 0, tries: 1, tackles: 0, lineBreaks: 0 }],
    ['bench', { games: 0, tries: 0, tackles: 1, lineBreaks: 0 }],
  ]));
  expect(foldEvents(events, rival).get('p')).toEqual({ games: 0, tries: 1, tackles: 1, lineBreaks: 0 });
  const result = { homeScore: 4, awayScore: 4, events };
  expect(playerOfTheMatch(result, own, rival)).toMatchObject({ teamId: 'rival', playerId: 'p', tries: 1, tackles: 1 });
  expect(playerOfTheMatch({ ...result, homeScore: 8 }, own, rival)).toMatchObject({
    teamId: 'player', playerId: 'p', name: 'Display from kickoff', tries: 1, tackles: 0,
  });
});

it('keeps the season awards of namesakes separate and reads historical name counts', () => {
  const old = { season: 1, counts: { 'Legacy Alex': 2 } };
  const first = addPotm(old, 1, 'Alex', 'starter');
  const second = addPotm(first, 1, 'Alex', 'bench');
  const third = addPotm(second, 1, 'Alex', 'starter');
  expect(third.byPlayer).toEqual({ starter: { name: 'Alex', count: 2 }, bench: { name: 'Alex', count: 1 } });
  expect(potmSummary(third, 1)).toEqual({ total: 5 });
  expect(potmSummary({ ...third, counts: {} }, 1)).toEqual({ total: 3, best: { name: 'Alex', count: 2 } });
  expect(potmSummary(old, 1)).toEqual({ total: 2, best: { name: 'Legacy Alex', count: 2 } });
});

it('keeps the total when a legacy award name matches an ID-bearing award', () => {
  const tally = { season: 1, counts: { Bob: 2 }, byPlayer: {
    bob: { name: 'Bob', count: 2 }, ann: { name: 'Ann', count: 3 },
  } };
  expect(potmSummary(tally, 1)).toEqual({ total: 7 });
  expect(tally.counts).toEqual({ Bob: 2 });
  expect(tally.byPlayer.bob.count).toBe(2);
});

it('keeps every award and omits the leader if namesakes could change it', () => {
  const tally = { season: 1, counts: { Bob: 2 }, byPlayer: {
    bob: { name: 'Bob', count: 2 }, anotherBob: { name: 'Bob', count: 1 }, ann: { name: 'Ann', count: 3 },
  } };
  expect(potmSummary(tally, 1)).toEqual({ total: 8 });
  const additionalAward = addPotm(tally, 1, 'Ann', 'ann');
  expect(potmSummary(additionalAward, 1)).toEqual({ total: 9 });
});

it('keeps the total when legacy and ID-bearing award names differ', () => {
  const tally = { season: 1, counts: { Bob: 2 }, byPlayer: {
    renamed: { name: 'Charlie', count: 2 }, ann: { name: 'Ann', count: 3 },
  } };
  expect(potmSummary(tally, 1)).toEqual({ total: 7 });
});
