import { describe, expect, it } from 'vitest';
import type { SimEvent, Snapshot } from '../../../src/match/core/snapshot';
import { NINES } from '../../../src/match/league/rules';
import { DefensiveReplay, finishCall, HighlightCalls } from '../../../src/match/view/highlights';

const picture = (margin = 0, half = 2, seconds = (NINES.halfMinutes - 1) * 60): Snapshot => ({
  tick: 42, label: '', events: [],
  players: [{ who: 'p1', side: 'home', slot: 0, x: 0, y: 0, speed: 0, headX: 1, pose: 'run' }],
  ball: { x: 0, y: 0, lift: 0, holder: null },
  clock: { half, seconds, minute: 0, finished: false, siren: false },
  score: { home: 10, away: 10 + margin },
  phase: { kind: 'play', since: 1 },
});
const event = (kind: string, detail?: string): SimEvent => ({
  tick: 42, kind, text: '', player: 'Cruz Goalby', slot: 0, side: 'home', ...(detail ? { detail } : {}),
});

describe('the last minute, in Nines points', () => {
  it.each([
    [-1, ''], [0, 'Field goal for the lead'], [1, 'Field goal to level'],
    [2, 'Try for the lead'], [3, 'Try for the lead'], [4, 'Try to level'],
    [5, 'Try + kick for the lead'], [6, 'Try + kick to level'], [7, 'Bonus try + kick to level'], [8, ''],
  ] as const)('calls a %i point deficit from either end', (margin, words) => {
    expect(finishCall(picture(margin), 'home')).toBe(words);
    expect(finishCall(picture(-margin), 'away')).toBe(words);
  });

  it('waits until the last minute, stays off the try celebration and follows the siren until the whistle', () => {
    expect(finishCall(picture(1, 1, 149), 'home')).toBe('');
    expect(finishCall(picture(1, 2, (NINES.halfMinutes - 1) * 60 - 0.05), 'home')).toBe('');
    const p = picture(1);
    p.clock!.siren = true;
    expect(finishCall(p, 'home')).toBe('Siren · play on');
    p.phase!.kind = 'try';
    expect(finishCall(p, 'home')).toBe('');
    p.phase!.kind = 'conversion';
    p.conversion = { toward: 1, spot: { x: 20, y: 15 } };
    expect(finishCall(p, 'home')).toBe('Kick to win');
    p.clock!.finished = true;
    expect(finishCall(p, 'home')).toBe('');
  });

  it('uses the actual shortfall for a conversion or a penalty without promising a win before time is up', () => {
    const p = picture(2);
    p.phase!.kind = 'conversion';
    expect(finishCall(p, 'home')).toBe('Kick to level');
    p.conversion = { toward: 1, spot: { x: 20, y: 15 } };
    expect(finishCall(p, 'home')).toBe('Kick to level');
    p.score!.away--;
    expect(finishCall(p, 'home')).toBe('Kick for the lead');
    p.score!.away += 2;
    expect(finishCall(p, 'home')).toBe('');
  });

  it('ends the golden-point prompt the moment someone scores', () => {
    const p = picture(0, 3, 4);
    expect(finishCall(p, 'away')).toBe('Next score wins');
    p.phase!.kind = 'conversion';
    expect(finishCall(p, 'away')).toBe('Kick to win');
    p.score!.away++;
    p.phase!.kind = 'goal';
    expect(finishCall(p, 'home')).toBe('');
  });
});

describe('the replay call', () => {
  it('only offers a kick when it has paid off and a tackle when it saved a try', () => {
    const calls = new HighlightCalls(42);
    const p = picture();
    for (const e of [event('kick', 'long'), event('tackle'), event('drop-goal'), event('field-goal', 'missed'), event('injury')]) {
      expect(calls.note(e, p)).toBeNull();
    }
    expect(calls.note(event('field-goal', 'good'), p)?.label).toBe('Replay field goal');
    expect(calls.note(event('40-20'), p)?.label).toBe('Replay 40/20');
    expect(calls.note(event('tackle', 'ankle-tap'), p)?.label).toBe('Replay ankle tap');
    expect(calls.note(event('tackle', 'try-saver'), p)?.label).toBe('Replay try-saver');
  });

  it('remembers a save and a scorer by player, not by the jersey he handed to a replacement', () => {
    const calls = new HighlightCalls(1);
    const p = picture();
    calls.note(event('tackle', 'ankle-tap'), p);
    expect(calls.note(event('held-up'), p)?.line).toBe('Goalby saves another!');
    expect(calls.note(event('try'), p)?.line).toBe('Goalby saved one. Now he’s scored one!');
    expect(calls.note(event('try'), p, 'A double!')?.line).toBe('A double!');
    expect(calls.note(event('held-up'), p)?.line).toBe('Goalby saves another!');
    p.players[0]!.who = 'p2';
    expect(calls.note(event('try'), p, 'Back in front!')?.line).toBe('Back in front!');
  });

  it('gives a last tackle hold, a double and a golden point winner their own words', () => {
    const calls = new HighlightCalls(2);
    const p = picture(0, 1, 10);
    p.events.push(event('handover'));
    expect(calls.note(event('held-up'), p)?.line).toBe('On the last! Handover.');
    p.players[0]!.who = 'p2';
    expect(calls.note(event('try'), p, 'Goalby bags a double.')?.line).toBe('Goalby bags a double.');
    expect(calls.note(event('field-goal', 'good'), picture(0, 3, 10))?.line).toBe('Golden point winner!');
  });

  it('calls the actual result of a late field goal, including a winner on the siren', () => {
    const calls = new HighlightCalls(7);
    const e = event('field-goal', 'good');
    const p = picture(0);
    expect(calls.note(e, p)?.line).toBe('10 all!');
    e.side = 'away';
    p.score!.away++;
    expect(calls.note(e, p)?.line).toBe('One point in front!');
    p.clock!.siren = true;
    expect(calls.note(e, p)?.line).toBe('Wins it at the siren!');
    expect(calls.note(event('held-up'), p)?.line).toBe('Right on the siren!');
  });

  it('uses a repeatable aside at most once per half and leaves a tight finish alone', () => {
    function watch() {
      const calls = new HighlightCalls(4);
      return [1, 1, 2, 2].map(half => calls.note(event('40-20'), picture(0, half, 20))!.line);
    }
    const lines = watch();
    expect(watch()).toEqual(lines);
    expect(lines[0]).toBeTruthy();
    expect(lines[2]).toBeTruthy();
    expect(lines[2]).not.toBe(lines[0]);
    expect([lines[1], lines[3]]).toEqual(['', '']);
    expect(new HighlightCalls(4).note(event('40-20'), picture())?.line).toBe('');
  });
});

describe('the return belongs to the stop until a bigger moment takes over (#2008)', () => {
  function win(kind: 'intercept' | 'strip' | 'charge-down' = 'intercept') {
    const s = picture(0, 1, 60);
    const player = { who: 'p1', side: 'home' as const, slot: 0 };
    const e = { ...event(kind), playerId: player.who };
    if (kind === 'strip') e.contact = {
      carrier: { who: 'lost', slot: 2, side: 'away' }, defenders: [player],
      startedTick: s.tick, resolvedTick: s.tick, outcome: 'strip',
    };
    if (kind === 'intercept') s.interception = { tick: s.tick, player, fromX: 0, fromY: 12 };
    if (kind !== 'charge-down') { s.ball.holder = player; s.attacking = player.side; }
    s.events = [e];
    return s;
  }

  const finish = (s: Snapshot, kind = 'ruck', ticks = 10): Snapshot => ({
    ...s, tick: s.tick + ticks, events: [], phase: { kind, since: s.tick + ticks },
  });

  it.each([
    ['intercept', 'Replay intercept', 'Goalby picks it off!'],
    ['strip', 'Replay strip', 'Goalby rips it free!'],
    ['charge-down', 'Replay charge-down', 'Goalby gets a hand to it!'],
  ] as const)('offers a named %s exactly once and keeps at least two seconds of build-up', (kind, label, line) => {
    const s = win(kind);
    const replay = new DefensiveReplay();
    expect(replay.step(s, false)).toBeNull();
    expect(replay.step(finish(s, 'tackle'), false)).toBeNull();
    expect(replay.step(finish(s, 'ruck', 320), false)).toEqual({ tick: s.tick + 120, call: { label, line } });
    expect(replay.step(finish(s, 'ruck', 325), false)).toBeNull();
  });

  it.each(['half-time', 'full-time', 'scrum'])('settles at %s including a return that ended with an error', kind => {
    const s = win();
    const replay = new DefensiveReplay();
    replay.step(s, false);
    const end = finish(s, kind);
    end.events = [{ ...event('error'), tick: end.tick }];
    expect(replay.step(end, false)?.call.label).toBe('Replay intercept');
    expect(replay.step(end, false)).toBeNull();
  });

  it('credits a run-down only after the same two players finish the tackle', () => {
    const s = picture();
    const winner = { side: 'home' as const, slot: 0, who: 'p1', name: 'Cruz Goalby' };
    const loser = { side: 'away' as const, slot: 3, who: 'r1', name: 'Sam Swift' };
    s.events = [{ ...event('run-down'), duel: { winner, loser } }];
    s.contact = { startedTick: s.tick, carrier: loser, defenders: [winner] };
    s.phase = { kind: 'tackle', since: s.tick };
    for (const result of ['held', 'bust', 'replacement', 'different chase', 'grounding']) {
      const replay = new DefensiveReplay();
      expect(replay.step(s, false)).toBeNull();
      expect(replay.step(finish(s, 'tackle', 2), false)).toBeNull();
      const end = finish(s);
      const kind = result === 'bust' ? 'break-tackle' : result === 'grounding' ? 'try' : 'tackle';
      end.events = [{ ...event(kind), tick: end.tick, contact: {
        ...s.contact, startedTick: s.tick + (result === 'different chase' ? 1 : 0),
        defenders: [{ ...winner, who: result === 'replacement' ? 'sub' : winner.who }],
      } }];
      const offer = replay.step(end, false);
      if (result === 'held') expect(offer?.call).toEqual({ label: 'Replay run-down', line: 'Goalby reels him in!' });
      else expect(offer).toBeNull();
      expect(replay.step(end, false)).toBeNull();
    }
  });

  it('gives a double steal one offer and leaves the chip to a try, kick or save', () => {
    const replay = new DefensiveReplay();
    const s = win();
    replay.step(s, false);
    const again = win('strip');
    again.tick += 14;
    again.events[0]!.tick = again.tick;
    again.events[0]!.contact!.resolvedTick = again.tick;
    expect(replay.step(again, false)).toBeNull();
    expect(replay.step(finish(again), false)?.call.label).toBe('Replay strip');
    for (const big of [event('try'), event('held-up'), event('tackle', 'try-saver'), event('tackle', 'ankle-tap'),
      event('field-goal', 'good'), event('40-20'), { ...event('penalty'), recalled: true as const }]) {
      replay.step(s, false);
      expect(replay.step({ ...finish(s), events: [big] }, false)).toBeNull();
      expect(replay.step(finish(s), false)).toBeNull();
    }
  });

  it('does not bank an attempt, a wrong player or anything skipped, restored or rewound', () => {
    for (const edit of [
      (s: Snapshot) => { s.ball.holder = null; },
      (s: Snapshot) => { s.attacking = 'away'; },
      (s: Snapshot) => { s.players[0]!.who = 'sub'; },
      (s: Snapshot) => { s.players[0]!.binned = true; },
      (s: Snapshot) => { s.events[0]!.recalled = true; },
      (s: Snapshot) => { s.interception!.player.who = 'other'; },
      (s: Snapshot) => { delete s.interception; },
    ]) {
      const s = win();
      edit(s);
      const replay = new DefensiveReplay();
      expect(replay.step(s, false)).toBeNull();
      expect(replay.step(finish(s), false)).toBeNull();
    }
    for (const change of ['different contact', 'stale strip', 'two in the tackle']) {
      const s = win('strip');
      const c = s.events[0]!.contact!;
      if (change === 'different contact') c.outcome = 'tackle';
      if (change === 'stale strip') c.resolvedTick = s.tick - 1;
      if (change === 'two in the tackle') c.defenders = [...c.defenders, { who: 'mate', slot: 1, side: 'home' }];
      const replay = new DefensiveReplay();
      replay.step(s, false);
      expect(replay.step(finish(s), false)).toBeNull();
    }
    for (const [quietStart, quietEnd, rewind] of [[true, false, false], [false, true, false], [false, false, true]]) {
      const s = win('strip');
      const replay = new DefensiveReplay();
      replay.step(s, quietStart!);
      expect(replay.step(finish(s, 'ruck', rewind ? -1 : 20), quietEnd!)).toBeNull();
      expect(replay.step(finish(s), false)).toBeNull();
    }
  });
});
