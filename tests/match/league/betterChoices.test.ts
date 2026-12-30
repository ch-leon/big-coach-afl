// Choices a player looks up for (BAK-208 §4.2, §4.4): the free man past a wall, the marked man he
// keeps it from, whether anything is on as he runs or shifts the last, and a chip two men are under.
import { afterEach, describe, expect, it } from 'vitest';
import { sideSheet } from '../../../src/match/balance/measure';
import { SET_TACKLES } from '../../../src/config';
import { FIELD_LENGTH } from '../../../src/match/core/field';
import { KICK_CONTEST } from '../../../src/match/league/kickContest';
import { LiveSim } from '../../../src/match/league/live';
import { applyTuning } from '../../../src/match/league/tuning';

const CARRIER = 5, NEAR = 3, WIDE = 1;
type Spot = { ahead: number; across: number };

/** Home with the ball `out` metres from the line; two mates outside him, defenders where they are put, everyone else out of it. */
class LookSim extends LiveSim {
  constructor(readonly way: 1 | -1, out: number, defenders: Spot[], roll: number) {
    super(sideSheet('H', { rating: 60 }), sideSheet('A', { rating: 60 }), 1);
    this.tick = 200; this.ends = way; this.attacking = 'home'; this.dir = way;
    this.tackles = 1; this.retreat = null; this.markers = [];
    const x = way > 0 ? FIELD_LENGTH - out : out;
    this.players.forEach((p, i) => {
      p.lockUntil = p.cooldownUntil = p.busyUntil = 0;
      p.body.pos = { x: x - way * 25, y: 3 + (i % 9) * 7 };
      p.body.vel = { x: 0, y: 0 };
    });
    const h = this.players[CARRIER]!;
    h.body.pos = { x, y: 34 }; h.body.vel = { x: way * 6, y: 0 }; h.body.heading = { x: way, y: 0 };
    h.catchTick = 0; h.decided = false; h.immuneUntil = 0;
    this.players[NEAR]!.body.pos = { x: x - way, y: 40 };
    this.players[WIDE]!.body.pos = { x: x - way * 3, y: 45 };
    defenders.forEach((d, i) => { this.players[9 + i]!.body.pos = { x: x + way * d.ahead, y: 34 + d.across }; });
    this.ball = { kind: 'held', by: CARRIER };
    this.phase = { kind: 'play' };
    this.rng.next = () => roll;
  }
  /** Who he threw it to, or 'keep'. */
  decide(): number | 'keep' | null { this.stepPlay(); return this.ball.kind === 'flight' ? this.ball.receiver : 'keep'; }
  last(call: 'run' | 'pass') { this.tackles = SET_TACKLES - 1; this.lastPlay = true; this.kickCall = call; this.stepPlay(); return this.pendingKick ? 'kick' : this.ball.kind === 'flight' ? 'pass' : 'run'; }
  late(margin: number) { this.half = 2; Object.assign(this, { points: { home: Math.max(0, margin), away: Math.max(0, -margin) } }); this.clockTicks = 1e6; return this; }
  /** A chip comes down with these two under it, this far from the ball. */
  chip(chaser: number | null, catcher: number | null): 'home' | 'away' | null {
    // Home kicked it, so by now it is away's ball to field.
    this.attacking = 'away';
    const at = { x: this.players[CARRIER]!.body.pos.x + this.way * 10, y: 34 };
    for (const p of this.players) p.body.pos = { x: at.x - this.way * 30, y: p.body.pos.y };
    if (chaser !== null) this.players[CARRIER]!.body.pos = { x: at.x - chaser, y: at.y };
    if (catcher !== null) this.players[9]!.body.pos = { x: at.x + catcher, y: at.y };
    return (this as unknown as { contestChip(p: typeof at): { side: 'home' | 'away' } | null }).contestChip(at)?.side ?? null;
  }
}

/** Three across the front with the first in his path, and the near mate closed down; the wide one has room. */
const WALL: Spot[] = [{ ahead: 3, across: 0 }, { ahead: 4, across: 4 }, { ahead: 4, across: -4 }];
/** One man in his path and one right on the near mate. */
const MARKED: Spot[] = [{ ahead: 3, across: 0 }, { ahead: 1, across: 8 }];
/** One man in his path, nobody near his mates. */
const OPEN: Spot[] = [{ ahead: 4, across: -1 }];
let undo = () => {};
afterEach(() => { undo(); undo = () => {}; });

describe.each([1, -1] as const)('looking up, direction %i', (way) => {
  it('past a wall he finds the man with most room, on a roll that would have run it', () => {
    expect(new LookSim(way, 30, WALL, 0.7).decide()).toBe(WIDE);
    // Two in front is no wall.
    expect(new LookSim(way, 30, WALL.slice(0, 2), 0.7).decide()).toBe('keep');
    // Nobody free outside it.
    expect(new LookSim(way, 30, [...WALL, { ahead: 0, across: 15 }], 0.7).decide()).toBe('keep');
  });
  it('some of the time he still takes the wall on', () => {
    expect(new LookSim(way, 30, WALL, 0.95).decide()).toBe('keep');
  });
  it('with live.freeManPass at 0 he runs at it as he used to', () => {
    undo = applyTuning({ 'live.freeManPass': 0 });
    expect(new LookSim(way, 30, WALL, 0.7).decide()).toBe('keep');
  });
  it('keeps the ball from a marked man, with no free dummy thrown in', () => {
    expect(new LookSim(way, 30, OPEN, 0).decide()).toBe(NEAR);
    const sim = new LookSim(way, 30, MARKED, 0);
    expect(sim.decide()).toBe('keep');
    expect(sim.tickEvents.some((e) => e.kind === 'dummy-pass')).toBe(false);
    undo = applyTuning({ 'live.markedM': 0 });
    expect(new LookSim(way, 30, MARKED, 0).decide()).toBe(NEAR);
  });

  it('on the last he kicks when nothing is on, and goes when it is', () => {
    expect(new LookSim(way, 25, WALL, 0.95).last('run')).toBe('kick');
    expect(new LookSim(way, 25, MARKED, 0).last('pass')).toBe('kick');
    expect(new LookSim(way, 25, [], 0.95).last('run')).toBe('run');
    expect(new LookSim(way, 25, [{ ahead: 4, across: -6 }], 0).last('pass')).toBe('pass');
  });
  it('on the last he still goes close to the line, and behind late', () => {
    expect(new LookSim(way, 9, WALL, 0.95).last('run')).toBe('run');
    expect(new LookSim(way, 25, WALL, 0.95).late(-6).last('run')).not.toBe('kick');
    expect(new LookSim(way, 25, WALL, 0.95).late(6).last('run')).toBe('kick');
  });
  it('with lastTackle.readOn at 0 he goes whatever is in front of him', () => {
    undo = applyTuning({ 'lastTackle.readOn': 0 });
    expect(new LookSim(way, 25, WALL, 0.95).last('run')).toBe('run');
  });

  it('a chip with a man from each side under it goes either way on the roll', () => {
    const p = KICK_CONTEST.chip.won.base;
    expect(new LookSim(way, 10, [], p - 0.01).chip(0.5, 0.5)).toBe('home');
    expect(new LookSim(way, 10, [], p + 0.01).chip(0.5, 0.5)).toBe('away');
    // Only one side there, or the contest off: the ordinary catch decides.
    expect(new LookSim(way, 10, [], 0).chip(0.5, null)).toBeNull();
    expect(new LookSim(way, 10, [], 0).chip(null, 0.5)).toBeNull();
    undo = applyTuning({ 'kickContest.chip.on': 0 });
    expect(new LookSim(way, 10, [], 0).chip(0.5, 0.5)).toBeNull();
  });
});
