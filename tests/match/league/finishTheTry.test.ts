import { afterEach, describe, expect, it } from 'vitest';
import { sideSheet } from '../../../src/match/balance/measure';
import { SET_TACKLES } from '../../../src/config';
import { makeBody } from '../../../src/match/core/body';
import { FIELD_LENGTH } from '../../../src/match/core/field';
import { LiveSim } from '../../../src/match/league/live';
import { finishRoom } from '../../../src/match/league/live/finish';
import { applyTuning } from '../../../src/match/league/tuning';

const CARRIER = 5, MATE = 3, COVER = 14;

/** Home on the attack `out` metres from the line, one mate outside the carrier and one defender near him; everyone else is out of it. */
class CloseSim extends LiveSim {
  constructor(readonly way: 1 | -1, out: number, cover: { ahead: number; across: number }) {
    super(sideSheet('H', { rating: 60 }), sideSheet('A', { rating: 60 }), 1);
    this.tick = 200; this.ends = way; this.attacking = 'home'; this.dir = way;
    this.tackles = 1; this.retreat = null; this.markers = [];
    const x = way > 0 ? FIELD_LENGTH - out : out;
    this.players.forEach((p, i) => {
      p.lockUntil = p.cooldownUntil = p.busyUntil = 0;
      p.body.pos = { x: x - way * 30, y: 3 + (i % 9) * 7 };
      p.body.vel = { x: 0, y: 0 };
    });
    const h = this.players[CARRIER]!;
    h.body.pos = { x, y: 34 }; h.body.vel = { x: way * 6, y: 0 }; h.body.heading = { x: way, y: 0 };
    h.catchTick = 0; h.decided = false; h.immuneUntil = 0;
    this.players[MATE]!.body.pos = { x: x - way, y: 40 };
    this.players[COVER]!.body.pos = { x: x + way * cover.ahead, y: 34 - cover.across };
    this.ball = { kind: 'held', by: CARRIER };
    this.phase = { kind: 'play' };
    // Every roll says yes: whenever he may pass, he does.
    this.rng.next = () => 0;
  }
  lastTackle() { this.tackles = SET_TACKLES - 1; this.kickCall = 'pass'; return this; }
  /** The set play has come off so far and it is his turn to throw. */
  setPlay() {
    this.scripted = { id: 'block-shift', side: 'home', edge: 'left', men: [CARRIER, MATE], step: 1, outcome: 'ok', bonus: {}, bonusFor: -1, bonusUsed: false, fromScrum: false, by: 'side' } as unknown as typeof this.scripted;
    return this;
  }
  second(cover: { ahead: number; across: number }) {
    const { x, y } = this.players[CARRIER]!.body.pos;
    this.players[COVER + 1]!.body.pos = { x: x + this.way * cover.ahead, y: y - cover.across };
    return this;
  }
  decide() { this.stepPlay(); return this.ball.kind === 'flight' ? 'pass' : 'keep'; }
}

const CLEAR = { ahead: 0, across: 4 };
const WIDE = { ahead: 1.5, across: 3 };
const COVERED = { ahead: 3, across: 0 };
let undo = () => {};
afterEach(() => { undo(); undo = () => {}; });

describe.each([1, -1] as const)('a carrier close to the line, direction %i', (way) => {
  it('keeps the ball with a clear run, though a man beside him is near', () => {
    expect(new CloseSim(way, 4, CLEAR).decide()).toBe('keep');
  });
  it('just runs: keeping it never throws in a free dummy', () => {
    const sim = new CloseSim(way, 4, { ahead: 1.5, across: 4 });
    expect(sim.decide()).toBe('keep');
    expect(sim.tickEvents.some((e) => e.kind === 'dummy-pass')).toBe(false);
  });
  it('still passes when a defender is in front of him', () => {
    expect(new CloseSim(way, 4, COVERED).decide()).toBe('pass');
  });
  it('further out, runs on from a man level with him or behind', () => {
    expect(new CloseSim(way, 14, CLEAR).decide()).toBe('keep');
    expect(new CloseSim(way, 14, { ahead: -3, across: 1 }).decide()).toBe('keep');
  });
  it('further out, still passes with a man in front, alone or with one behind', () => {
    expect(new CloseSim(way, 14, COVERED).decide()).toBe('pass');
    expect(new CloseSim(way, 14, CLEAR).second(COVERED).decide()).toBe('pass');
  });
  it('further out, runs on through a hole: one man near in front, more across than ahead', () => {
    expect(new CloseSim(way, 14, WIDE).decide()).toBe('keep');
    expect(new CloseSim(way, 14, WIDE).second({ ahead: -2, across: 1 }).decide()).toBe('keep');
    // Another man in front within reach of the hole closes it.
    expect(new CloseSim(way, 14, WIDE).second({ ahead: 6, across: 0 }).decide()).toBe('pass');
    // Close in, passing scores more often, so only a clear run keeps it there.
    const reach = { ahead: 2.5, across: 2.6 };
    expect(new CloseSim(way, 14, reach).decide()).toBe('keep');
    expect(new CloseSim(way, 8, reach).decide()).toBe('pass');
  });
  it('through the hole he just runs: no free dummy', () => {
    const sim = new CloseSim(way, 14, WIDE);
    expect(sim.decide()).toBe('keep');
    expect(sim.tickEvents.some((e) => e.kind === 'dummy-pass')).toBe(false);
  });
  it('with live.holeM at 0 a man off to the side in front makes him pass, as he used to', () => {
    undo = applyTuning({ 'live.holeM': 0 });
    expect(new CloseSim(way, 14, WIDE).decide()).toBe('pass');
  });
  it('with live.runOnOn at 0 a man level with him makes him pass, as he used to', () => {
    undo = applyTuning({ 'live.runOnOn': 0, 'live.holeM': 0 });
    expect(new CloseSim(way, 14, CLEAR).decide()).toBe('pass');
  });
  it('keeps it instead of shifting it wide on the last', () => {
    expect(new CloseSim(way, 4, CLEAR).lastTackle().decide()).toBe('keep');
    expect(new CloseSim(way, 4, COVERED).lastTackle().decide()).toBe('pass');
  });
  it('keeps it instead of throwing a set play’s pass', () => {
    expect(new CloseSim(way, 4, CLEAR).setPlay().decide()).toBe('keep');
    expect(new CloseSim(way, 4, COVERED).setPlay().decide()).toBe('pass');
  });
  it('with live.finishFromM at 0 he passes as he used to', () => {
    undo = applyTuning({ 'live.finishFromM': 0, 'live.runOnOn': 0, 'live.holeM': 0 });
    expect(new CloseSim(way, 4, CLEAR).decide()).toBe('pass');
    expect(new CloseSim(way, 4, CLEAR).lastTackle().decide()).toBe('pass');
    expect(new CloseSim(way, 4, CLEAR).setPlay().decide()).toBe('pass');
  });
});

describe('finishRoom', () => {
  const runner = () => ({ ...makeBody({ x: 0, y: 0 }, 8), vel: { x: 7, y: 0 } });
  it('is roomier the further away the cover is, and endless with none', () => {
    const at = (y: number) => finishRoom(runner(), 1, 4, 7.5, [makeBody({ x: 2, y }, 8)]);
    expect(at(8)).toBeGreaterThan(at(5));
    expect(at(8)).toBeGreaterThan(0);
    expect(at(1)).toBeLessThan(0);
    expect(finishRoom(runner(), 1, 4, 7.5, [])).toBe(Infinity);
  });
  it('counts a defender already sliding across at pace as closer than one standing', () => {
    const still = makeBody({ x: 3, y: 5 }, 8);
    expect(finishRoom(runner(), 1, 4, 7.5, [{ ...still, vel: { x: 0, y: -7 } }])).toBeLessThan(finishRoom(runner(), 1, 4, 7.5, [still]));
  });
});
