import { LiveSim } from '../../src/match/league/live';
import { sideSheet } from '../../src/match/balance/measure';
import { FIELD_LENGTH } from '../../src/match/core/field';
import { SET_TACKLES } from '../../src/config';
import { expect, it, onTestFinished } from 'vitest';
import { applyTuning } from '../../src/match/league/tuning';
import { CallerCGeneral, awardCaption, callerRoutine, takesLead, oneToBeat } from '../../src/fx/callerCGeneral';
import type { Side, SimEvent, Snapshot } from '../../src/match/core/snapshot';
import { lineKey } from '../../src/match/view/commentary';

function frame(half = 1, minute = .5, margin = 0, events: SimEvent[] = []) {
  return {
    tick: 200, events, score: { home: margin, away: 0 },
    clock: { half, minute, seconds: 30, finished: false, siren: false },
  };
}
const scrum = 'scrum:knock-on';
const paid = { payoff: true };
const early = frame();
const second = frame(2, 3, 7);

it.each(['home', 'away'] as const)('uses the live keys without any %s player identity or career data', (side: Side) => {
  const call = (kind: string, detail: string = '') =>
    callerRoutine(lineKey({ kind, detail, side, tick: 10, text: '' }, false));
  expect(call('kick', 'bomb')).toBe('bomb');
  expect(call('intercept')).toBe('intercept');
  expect(call('held-up')).toBe('held');
  expect([call('error', 'knock-on'), call('scrum', 'knock-on')].filter(Boolean)).toEqual(['scrum']);
  expect(call('scrum', 'forward-pass')).toBe('forward');
  expect([call('kick', 'chip'), call('gamble'), call('tackle'), call('unknown')])
    .toEqual(Array(4).fill(undefined));
});

it('allows comparison of a single scrum without changing the seed and never repeats the joke', () => {
  const trial = new CallerCGeneral(8, 2.5);
  expect(trial.choose(scrum, early, undefined, 'straight')).toBeUndefined();
  const cheeky = trial.choose(scrum, early, undefined, 'cheeky');
  expect(callerRoutine(scrum, cheeky)).toBe('scrum-joke');
  expect(trial.choose(scrum, early, undefined, 'cheeky')).toBeUndefined();
  expect(trial.choose('try', early, paid)).toBeUndefined();
  expect(trial.choose(scrum, second, undefined, 'cheeky')).toBeUndefined();
  expect(trial.choose('try:bonus', second, paid)).toEqual(paid);
});

it('shares the half allowance with the coach, but never spends it on a milestone', () => {
  const trial = new CallerCGeneral(4, 2.5);
  const milestone = { milestone: 'hat' } as const;
  expect(trial.choose('try', early, milestone)).toBe(milestone);
  expect(trial.choose('try', early, paid)).toEqual(paid);
  expect(trial.choose(scrum, early, undefined, 'cheeky')).toBeUndefined();
  expect(trial.choose('try', second, paid)).toBeUndefined();
  expect(trial.choose(scrum, second, undefined, 'cheeky')).toEqual({ scrumJoke: expect.any(String) });
});

it('uses seed and tick, rebuilding the same decisions on a silent seek', () => {
  const select = (seed: number, tick: number) => {
    const trial = new CallerCGeneral(seed, 2.5);
    return [trial.choose(scrum, { ...early, tick }), trial.choose('try', early, paid)];
  };
  const samples = Array.from({ length: 40 }, (_, i) => select(i, 10));
  expect(samples).toContainEqual([{ scrumJoke: expect.any(String) }, undefined]);
  expect(samples).toContainEqual([undefined, paid]);
  expect(Array.from({ length: 40 }, (_, i) => select(i, 10))).toEqual(samples);
  expect(Array.from({ length: 40 }, (_, i) => select(i, 11))).not.toEqual(samples);
});

it('stays straight with four minutes left and six in it, in golden point and at interruptions', () => {
  const interrupted = ['injury', 'penalty', 'sin-bin', 'scuffle', 'coach-call'].map(kind =>
    frame(1, .5, 0, [{ tick: 200, kind, text: '' }]));
  for (const picture of [frame(1, 1, 6), frame(2, 4, 0), frame(3, 5, 9), ...interrupted]) {
    const trial = new CallerCGeneral(8, 2.5);
    expect(trial.choose(scrum, picture, undefined, 'cheeky')).toBeUndefined();
    expect(trial.choose('try', picture, paid)).toBeUndefined();
    expect(trial.choose(scrum, early, undefined, 'cheeky')).toEqual({ scrumJoke: expect.any(String) });
  }
});

it('calls the last tackle at a new ruck and a short team pass only at launch, including later sets in the half', () => {
  const general = new CallerCGeneral(10, 2.5);
  const snap = { ...early, phase: { kind: 'ruck', since: 200 }, ball: {} } as Snapshot;
  expect(general.action(snap, SET_TACKLES)).toBeUndefined();
  expect(general.action(snap, SET_TACKLES - 1)).toBe('caller:last');
  expect(general.action({ ...snap, tick: 201 }, SET_TACKLES - 1)).toBeUndefined();
  expect(general.action({ ...snap, tick: 800, phase: { ...snap.phase!, since: 800 } }, SET_TACKLES - 1)).toBe('caller:last');
  const pass = { via: 'pass', startedTick: 200, from: { x: 0, y: 0 }, to: { x: 3, y: 2 },
    source: { player: { side: 'away' } }, receiver: { side: 'away' } };
  const offer = (changes = {}) => general.action({ ...snap, ball: { flight: { ...pass, ...changes } } } as Snapshot, 1);
  for (const change of [{ startedTick: 199 }, { receiver: { side: 'home' } }, { via: 'kick' },
    { source: undefined }, { to: { x: 3, y: 4 } }]) expect(offer(change)).toBeUndefined();
  expect(offer()).toBe('caller:short');
  snap.tick = 300;
  expect(offer()).toBeUndefined();
  expect(offer({ startedTick: 300 })).toBe('caller:short');
});

it('only calls a lead change from a known non-opening score', () => {
  const before = { home: 6, away: 4 };
  expect(takesLead('away', before, { home: 6, away: 8 })).toBe(true);
  expect(takesLead('home', before, { home: 10, away: 4 })).toBe(false);
  expect(takesLead('home', { home: 0, away: 0 }, before)).toBe(false);
  expect(takesLead('home', { home: 2, away: 6 }, { home: 6, away: 6 })).toBe(false);
  expect(takesLead('away', undefined, before)).toBe(false);
});

it('offers the second tackle on a new ruck, even in the opening set', () => {
  const trial = new CallerCGeneral(4, 2.5);
  const snap = { ...frame(), phase: { kind: 'ruck', since: 200 }, ball: {} } as Snapshot;
  snap.clock!.seconds = 12;
  expect(trial.action(snap, 1)).toBeUndefined();
  expect(trial.action(snap, 2)).toBe('caller:two');
  snap.clock!.seconds = 31;
  expect(trial.action({ ...snap, tick: 201 }, 2)).toBeUndefined();
  expect(trial.action(snap, 2)).toBe('caller:two');
  snap.clock!.half = 2;
  expect(trial.action(snap, 2)).toBe('caller:two');
});

it.each(['home', 'away'] as const)('calls twenty out at the right end for %s and gives the last tackle priority', attacking => {
  const trial = new CallerCGeneral(4, 2.5);
  const snap = { ...frame(), attacking, phase: { kind: 'ruck', since: 200 },
    ball: { x: attacking === 'home' ? FIELD_LENGTH - 20 : 20 } } as Snapshot;
  const wrong = { ...snap, ball: { ...snap.ball, x: FIELD_LENGTH - snap.ball.x } };
  expect(trial.action(wrong, 1)).toBeUndefined();
  expect(trial.action(snap, SET_TACKLES - 1)).toBe('caller:last');
  expect(trial.action(snap, 2)).toBe('caller:twenty');
  expect(trial.action({ ...snap, tick: 201 }, 1)).toBeUndefined();
  snap.clock!.half = 2;
  wrong.clock!.half = 2;
  expect(trial.action(snap, 1)).toBeUndefined();
  expect(trial.action(wrong, 1)).toBe('caller:twenty');
});

it('checks goal-side cover on a clean break, excluding empty and binned slots', () => {
  const event = { side: 'home', slot: 2 } as const;
  const runner = { side: 'home', slot: 2, x: 48 };
  const back = { side: 'away', slot: 0, x: 72 };
  const snap = { ...frame(), players: [runner, back, { ...back, binned: true }, { ...back, absent: true }] } as Snapshot;
  expect(oneToBeat(event, snap)).toBe(true);
  expect(oneToBeat({ ...event, slot: 3 }, snap)).toBe(false);
  snap.players.push({ ...snap.players[1]!, slot: 3 });
  expect(oneToBeat(event, snap)).toBe(false);
  snap.clock!.half = 2;
  expect(oneToBeat(event, snap)).toBe(false);
  snap.players[1]!.x = 25;
  expect(oneToBeat(event, snap)).toBe(true);
});

it('rotates brief scrum captions while keeping the same seed repeatable', () => {
  const variants = () => Array.from({ length: 50 }, (_, seed) =>
    new CallerCGeneral(seed, 2.5).choose(scrum, early, undefined, 'cheeky')?.scrumJoke);
  expect(variants()).toEqual(variants());
  expect(new Set(variants()).size).toBe(3);
});

it.each(['home', 'away'] as const)('uses the actual award, not a possession flip, for a %s coach', coach => {
  const other = coach === 'home' ? 'away' : 'home';
  expect(awardCaption('scrum:knock-on', coach, coach)).toBe('Knock-on · Your feed');
  expect(awardCaption('scrum:forward-pass', other, coach)).toBe('Forward pass · Their feed');
  expect(awardCaption('strip', other, coach)).toBe('One-on-one strip · Their ball');
  expect(awardCaption('handover', other, coach)).toBe('Held on the last · Your ball');
  expect(awardCaption('penalty:offside', coach, coach)).toBe('Offside · Penalty to them');
  expect(awardCaption('penalty:high', other, coach)).toBe('High tackle · Penalty to you');
  expect(awardCaption('penalty:recalled', other, coach)).toBe('No advantage · Penalty to you');
  expect(awardCaption('penalty:scuffle', other, coach)).toBe('Scuffle · Penalty to you');
  expect(awardCaption('penalty', undefined, coach)).toBeUndefined();
  expect(awardCaption('penalty', coach, undefined)).toBeUndefined();
  for (const key of ['advantage', 'advantage:handling', 'error:knock-on', 'penalty-choice:tap', 'penalty-goal:good']) {
    expect(awardCaption(key, coach, coach)).toBeUndefined();
    expect(callerRoutine(key)).toBeUndefined();
  }
});

it.each(['knock-on', 'forward-pass'])('remembers a %s through advantage without predicting a scrum', cause => {
  const trial = new CallerCGeneral(8, 2.5);
  const key = (kind: string, detail: string, side: Side = 'away') => {
    const e = { kind, detail, side, tick: 4, text: '' };
    return trial.eventKey(e, lineKey(e, false));
  };
  const reason = cause === 'knock-on' ? 'Knock-on' : 'Forward pass';
  const clip = cause === 'knock-on' ? 'knock-play-on' : 'forward-play-on';
  expect(callerRoutine(key('advantage', cause))).toBeUndefined();
  const zero = key('advantage-over', 'tackle-zero');
  expect(callerRoutine(zero)).toBe(clip);
  expect(awardCaption(zero, 'away', 'home')).toBe(reason + ' · Their ball · Tackle zero');
  expect(callerRoutine(key('advantage-over', 'tackle-zero'))).toBeUndefined();
  const played = key('advantage-over', cause);
  expect(callerRoutine(played)).toBe(clip);
  expect(awardCaption(played, 'away', 'away')).toBe(reason + ' · Your ball · Play on');
  for (const interruption of ['scrum', 'penalty', 'half-time']) {
    key('advantage', cause);
    key(interruption, cause);
    expect(callerRoutine(key('advantage-over', 'tackle-zero'))).toBeUndefined();
  }
  key('advantage', cause);
  expect(callerRoutine(key('advantage-over', 'tackle-zero', 'home'))).toBeUndefined();
  expect(callerRoutine(key('advantage-over', ''))).toBeUndefined();
});

it('only offers a real open-play wind-up or last-tackle carry once per play', () => {
  const sim = new LiveSim(sideSheet('H', { rating: 60 }), sideSheet('A', { rating: 60 }), 2);
  const caller = new CallerCGeneral(3, 2.5);
  const heard = new Set<string>();
  const decisions = new Set<number>();
  while (!sim.finished) {
    sim.step();
    const snap = sim.snapshot();
    const key = caller.action(snap, sim.tackleCount, sim.openPlayChoice);
    if (key !== 'caller:shape' && key !== 'caller:running') continue;
    expect(decisions.has(snap.phase!.since)).toBe(false);
    decisions.add(snap.phase!.since);
    expect(snap.phase?.kind).toBe('play');
    expect(snap.ball.holder?.side).toBe(snap.attacking);
    const holder = snap.players.find(p => p.side === snap.attacking && p.slot === snap.ball.holder?.slot)!;
    if (key === 'caller:shape') {
      expect(holder.kick?.strikeTick).toBeGreaterThan(snap.tick);
      expect(holder.kick?.restartDir).toBeUndefined();
      expect(holder.goalKick).toBeUndefined();
    } else {
      expect(sim.tackleCount).toBe(SET_TACKLES - 1);
      expect(holder.kick).toBeUndefined();
    }
    heard.add(callerRoutine(key)!);
  }
  expect([...heard].sort()).toEqual(['running', 'shape']);
});

it('does not retry a decision after an interruption or a silent seek', () => {
  const g = new CallerCGeneral(7, 2.5);
  const snap = { ...early, phase: { kind: 'play', since: 198 }, ball: {} } as Snapshot;
  expect(g.action({ ...snap, events: [{ tick: 200, kind: 'coach-call', text: '' }] }, 3, 'kick')).toBeUndefined();
  expect(g.action({ ...snap, tick: 201 }, 3, 'kick')).toBeUndefined();
  snap.phase!.since = 202;
  g.action({ ...snap, tick: 202 }, SET_TACKLES - 1, 'run');
  expect(g.action({ ...snap, tick: 203 }, SET_TACKLES - 1, 'run')).toBeUndefined();
});

it('keeps a selected field goal quiet before its kick animation begins', () => {
  // This field goal was found before runners through a hole kept the ball (engine revision 63)
  // and before the better choices with the ball (64).
  onTestFinished(applyTuning({ 'live.holeM': 0, 'live.freeManPass': 0, 'live.markedM': 0, 'lastTackle.readOn': 0, 'kickContest.chip.on': 0 }));
  const sim = new LiveSim(sideSheet('H', { rating: 60 }), sideSheet('A', { rating: 60 }), 217);
  while (!sim.finished && sim.tick < 6185) sim.step();
  while (!sim.finished && sim.tick < 6202) {
    expect(sim.openPlayChoice).toBeUndefined();
    sim.step();
  }
  expect(sim.snapshot().events.some(e => e.kind === 'drop-goal')).toBe(true);
});

it('withdraws the wind-up at contact even though the play phase continues', () => {
  // This wind-up was found before the better choices with the ball (engine revision 64).
  onTestFinished(applyTuning({ 'live.freeManPass': 0, 'live.markedM': 0, 'lastTackle.readOn': 0, 'kickContest.chip.on': 0 }));
  const sim = new LiveSim(sideSheet('H', { rating: 60 }), sideSheet('A', { rating: 60 }), 3);
  while (!sim.finished && sim.tick < 2455) sim.step();
  expect(sim.openPlayChoice).toBe('kick');
  const phase = sim.snapshot().phase?.since;
  while (!sim.finished && sim.tick < 2460) sim.step();
  expect(sim.snapshot().phase?.since).toBe(phase);
  expect(sim.openPlayChoice).toBeUndefined();
});

it('consumes only the opening kick of each half, even through a silent seek', () => {
  const general = new CallerCGeneral(5, 2.5);
  const finals = { opening: 'semi', side: 'home' } as const;
  const opening = general.choose('kickoff', early, { finals });
  expect(callerRoutine('kickoff', opening)).toBe('semi');
  expect(general.choose('kickoff', early, { finals })).toBeUndefined();
  expect(general.choose('kickoff', second, { finals })).toEqual({ opener: 'shelf' });
  expect(general.choose('kickoff', second, { finals })).toBeUndefined();
  expect(general.choose(scrum, second, undefined, 'cheeky')).toBeUndefined();
  expect(general.choose('kickoff', frame(3, 5, 7), { finals })).toBeUndefined();
});

it('keeps the trophy joke out of close games, interruptions and losing positions', () => {
  const finals = { opening: 'wolves', side: 'away' } as const;
  for (const picture of [second, frame(2, 3, 0), frame(2, 3, -8, [{ kind: 'injury', text: '', tick: 200 }])]) {
    const general = new CallerCGeneral(2, 2.5);
    expect(general.choose('kickoff', picture, { finals })).toBeUndefined();
    expect(general.choose('kickoff', frame(2, 3, -10), { finals })).toBeUndefined();
  }
});

it('leaves kick-off returns and the last defenders clear for a line break', () => {
  const trial = new CallerCGeneral(9, 2.5);
  const event = { side: 'home', slot: 2, tick: 10, text: '' } as const;
  const caught = { ...event, kind: 'set-start', detail: 'caught' };
  trial.eventKey({ ...event, kind: 'kickoff' }, 'kickoff');
  expect(trial.eventKey(caught, 'set-start:caught')).not.toBe('set-start:caught');
  trial.eventKey({ ...event, kind: 'kick' }, 'kick:long');
  expect(trial.eventKey(caught, 'set-start:caught')).toBe('set-start:caught');

  const defenders = [51, 52, 53, 70, 75, 80].map((x, slot) => ({ side: 'away', x, slot }));
  const picture = { ...frame(), players: [{ ...event, x: 50 }, ...defenders] } as Snapshot;
  for (const kind of ['step', 'fend']) {
    picture.players[0]!.x = 50;
    expect(trial.eventKey({ ...event, kind }, kind, picture)).not.toBe(kind);
    picture.players[0]!.x = 40;
    expect(trial.eventKey({ ...event, kind }, kind, picture)).toBe(kind);
  }
});

it('shares the half allowance with the scrum, coaching payoff and shelf joke', () => {
  const good = 'conversion:good';
  const trial = new CallerCGeneral(7, 9, { event: good });
  expect(trial.choose('conversion:missed', early)).toBeUndefined();
  expect(trial.choose(good, early)).toEqual({ conversionJoke: true });
  expect(trial.choose(scrum, early, undefined, 'cheeky')).toBeUndefined();
  expect(trial.choose('try', early, paid)).toBeUndefined();
  expect(trial.choose(good, second)).toBeUndefined();
  expect(trial.choose('try', second, paid)).toBe(paid);
  const finals = { side: 'home', opening: 'semi' } as const;
  const other = new CallerCGeneral(8, 9, { event: good });
  expect(other.choose(scrum, early, undefined, 'cheeky')).toHaveProperty('scrumJoke');
  expect(other.choose(good, early)).toBeUndefined();
  expect(other.choose('kickoff', second, { finals })).toEqual({ opener: 'shelf' });
  expect(other.choose(good, second)).toBeUndefined();
});

it('uses the confirmed conversion once, including silent reconstruction, and reads the room', () => {
  const missed = 'conversion:missed';
  const trial = new CallerCGeneral(5, 9, { event: missed });
  expect(new CallerCGeneral(5, 9).choose(missed, early)).toBeUndefined();
  expect(trial.choose(missed, early, undefined, 'straight')).toBeUndefined();
  for (const kind of ['injury', 'penalty', 'sin-bin', 'scuffle', 'coach-call']) {
    expect(trial.choose(missed, frame(1, 2, 0, [{ kind, tick: 200, text: '' }]))).toBeUndefined();
  }
  for (const picture of [frame(2, 14, -6), frame(3, 19, 10),
    { ...early, clock: { ...early.clock, siren: true } },
    { ...early, clock: { ...early.clock, finished: true } }]) {
    expect(trial.choose(missed, picture)).toBeUndefined();
  }
  expect(trial.choose(missed, early)).toEqual({ conversionJoke: true });
  expect(trial.choose(missed, frame(2, 14, -7))).toBeUndefined();
});

it('only rewards a run-down when that contact ends in a stop', () => {
  const trial = new CallerCGeneral(7, 9, { event: 'conversion:good' });
  const chase = { kind: 'run-down', tick: 75, text: '' };
  const contact = { startedTick: 75, carrier: { side: 'away' as const, slot: 1, who: 'runner' }, defenders: [] };
  const result = (kind: 'tackle' | 'big-hit' | 'break-tackle', startedTick = 75) => trial.eventKey({
    kind, tick: 83, text: '', contact: { ...contact, startedTick, outcome: kind },
  }, kind);
  expect(result('tackle')).toBe('tackle');
  expect(trial.choose(trial.eventKey(chase, 'run-down'), early)).toBeUndefined();
  expect(result('break-tackle')).toBe('break-tackle');
  expect(result('tackle')).toBe('tackle');
  trial.eventKey(chase, 'run-down');
  expect(result('tackle', 81)).toBe('tackle');
  expect(result('tackle')).toBe('tackle:cover');
  expect(result('tackle')).toBe('tackle');
  trial.eventKey(chase, 'run-down');
  expect(result('big-hit')).toBe('tackle:cover');
});

it.each(['step', 'tackle:try-saver', 'tackle:ankle-tap', 'tackle:cover'])(
  'shares the half with other jokes, protects key moments and never repeats %s', key => {
    const event = 'conversion:good';
    const ordinary = {};
    const trial = new CallerCGeneral(7, 9, { event });
    expect(new CallerCGeneral(7, 9).choose(key, early)).toBeUndefined();
    expect(trial.choose(key, early, ordinary, 'straight')).toBe(ordinary);
    expect(trial.choose(key, frame(2, 14, 6), ordinary)).toBe(ordinary);
    for (const kind of ['injury', 'penalty', 'sin-bin', 'scuffle', 'coach-call', 'handover', 'try', 'line-break']) {
      expect(trial.choose(key, frame(1, 1, 0, [{ kind, tick: 200, text: '' }]), ordinary)).toBe(ordinary);
    }
    expect(trial.choose(key, early)).toEqual({ reaction: key === 'step' ? 'step' : 'cover' });
    expect(trial.choose(scrum, early, undefined, 'cheeky')).toBeUndefined();
    expect(trial.choose(event, early)).toBeUndefined();
    expect(trial.choose('line-break', early, paid)).toBeUndefined();
    expect(trial.choose(key, second, ordinary)).toBe(ordinary);
    expect(trial.choose('line-break', second, paid)).toBe(paid);
  });

it('retains the original coach eligibility with a straight scrum trial or a live play at the siren', () => {
  for (const options of [undefined, { event: 'conversion:good' }]) {
    const trial = new CallerCGeneral(7, 9, options);
    expect(trial.choose('line-break', early, paid, 'straight')).toBe(paid);
    const siren = { ...second, clock: { ...second.clock, siren: true } };
    const late = new CallerCGeneral(7, 9, options);
    expect(late.choose('step', siren)).toBeUndefined();
    expect(late.choose('try', siren, paid)).toBe(paid);
  }
});

it('preserves the tackle-zero cause when a cover stop ends an advantage', () => {
  const trial = new CallerCGeneral(7, 9, { event: 'conversion:good' });
  const event = { tick: 20, text: '', side: 'home' as const };
  trial.eventKey({ ...event, kind: 'advantage', detail: 'knock-on' }, 'advantage');
  trial.eventKey({ ...event, kind: 'run-down' }, 'run-down');
  const contact = { startedTick: 20, carrier: { side: event.side, slot: 1, who: 'runner' }, defenders: [], outcome: 'tackle' as const };
  expect(trial.eventKey({ ...event, tick: 29, kind: 'tackle', contact }, 'tackle')).toBe('tackle:cover');
  expect(trial.eventKey({ ...event, tick: 29, kind: 'advantage-over', detail: 'tackle-zero' }, 'advantage-over')).toBe('zero:knock-on');
});

const contact = { event: 'conversion:good', contactEvent: 'caller:offload' };

it('waits for the offload target to take the ball and leaves room for a break', () => {
  const target = { side: 'home', slot: 2 } as const;
  const release = { ...early, events: [{ kind: 'offload', side: 'home', contact: { offload: { arrivesTick: 204 } } }],
    ball: { flight: { via: 'pass', startedTick: 200, arrivesTick: 204, receiver: target,
      source: { player: { side: 'home' } }, from: { x: 10, y: 5 }, to: { x: 9, y: 6 } } } } as Snapshot;
  const players = [{ ...target, x: 9 }, ...[15, 20, 21, 22].map(x => ({ side: 'away', x }))];
  const caught = { ...early, tick: 204, ball: { holder: target }, players } as Snapshot;
  const check = (arrival: Snapshot) => {
    const g = new CallerCGeneral(1, 9, contact);
    expect(g.action(release, 1)).toBeUndefined();
    const key = g.action(arrival, 1);
    expect(g.action(caught, 1)).toBeUndefined();
    return key;
  };
  expect(check(caught)).toBe('caller:offload');
  for (const holder of [null, { ...target, side: 'away' as const }, { ...target, slot: 3 }]) {
    expect(check({ ...caught, ball: { ...caught.ball, holder } })).toBeUndefined();
  }
  expect(check({ ...caught, tick: 205 })).toBeUndefined();
  expect(check({ ...caught, players: caught.players.slice(0, 4) })).toBeUndefined();
  expect(check({ ...caught, events: [{ tick: 204, kind: 'error', text: '' }] })).toBeUndefined();
  expect(new CallerCGeneral(1, 9, contact).action(caught, 1)).toBeUndefined();
});

it.each(['home', 'away'] as const)('respects the goal line, change of ends and tackle calls for %s', attacking => {
  const g = new CallerCGeneral(1, 9, contact);
  const ruck = (out: number, half = 1) => ({ ...frame(half), attacking, phase: { kind: 'ruck', since: 200 },
    ball: { x: attacking === 'home' ? FIELD_LENGTH - out : out } } as Snapshot);
  expect(g.action(ruck(9), 1)).toBe('caller:pressure');
  expect(g.action(ruck(10), 1)).toBeUndefined();
  expect(g.action(ruck(0), 1)).toBeUndefined();
  expect(g.action(ruck(9, 2), 1)).toBeUndefined();
  expect(g.action(ruck(FIELD_LENGTH - 9, 2), 1)).toBe('caller:pressure');
  expect(g.action(ruck(1), 2)).toBe('caller:two');
  expect(g.action(ruck(1), SET_TACKLES - 1)).toBe('caller:last');
  expect(g.action({ ...ruck(1), tick: 201 }, 1)).toBeUndefined();
  expect(new CallerCGeneral(1, 9).action(ruck(1), 1)).toBeUndefined();
});

it('shares contact banter with the half, even on silent replay, and stays straight in a tight finish', () => {
  const g = new CallerCGeneral(7, 9, contact);
  const key = contact.contactEvent;
  expect(g.choose('caller:hit', early)).toBeUndefined();
  expect(g.choose(key, early, undefined, 'straight')).toBeUndefined();
  expect(g.choose(key, early)).toEqual({ reaction: 'contact' });
  expect(g.choose('step', early)).toBeUndefined();
  expect(g.choose(key, second)).toBeUndefined();
  expect(g.choose('step', second)).toEqual({ reaction: 'step' });
  expect(new CallerCGeneral(7, 9, contact).choose(key, frame(2, 17, 6))).toBeUndefined();
});

it('finds all three moments from live match snapshots', () => {
  const seen = new Set<string>();
  for (const seed of [1, 2, 3]) {
    const sim = new LiveSim(sideSheet('H', { rating: 60 }), sideSheet('A', { rating: 60 }), seed);
    const g = new CallerCGeneral(seed, 9, contact);
    while (!sim.finished && seen.size < 3) {
      sim.step();
      const snap = sim.snapshot();
      for (const event of snap.events) g.eventKey(event, lineKey(event, false, snap.score), snap);
      const key = g.action(snap, sim.tackleCount, sim.openPlayChoice);
      if (key === 'caller:offload' || key === 'caller:pressure' || key === 'caller:hit') seen.add(key);
    }
  }
  expect(seen.size).toBe(3);
});

it('does not double-call cover or crowd out the last tackle with a big hit', () => {
  const g = new CallerCGeneral(1, 9, contact);
  const hit = { kind: 'big-hit', tick: 200, text: '', contact: { startedTick: 195, outcome: 'big-hit' } } as SimEvent;
  const snap = { ...early, ball: {}, events: [hit] } as Snapshot;
  expect(g.action(snap, 0)).toBe('caller:hit');
  expect(g.action(snap, SET_TACKLES - 2)).toBeUndefined();
  expect(g.action({ ...snap, events: [hit, { kind: 'injury', tick: 200, text: '' }] }, 0)).toBeUndefined();
  g.eventKey({ kind: 'run-down', tick: 195, text: '' }, 'run-down');
  expect(g.eventKey(hit, 'big-hit')).toBe('tackle:cover');
  expect(g.action(snap, 0)).toBeUndefined();
});
