// src/match/aussie/view/moment.ts — the few moments the picture plays differently. A ball coming down on
// a pack is slowed, the same whoever is going to get it, so the pace never gives it away. There is only
// room for a few, so it holds out for a good one: by how many are under it, how near a goal it is and how
// long it has been in the air, which anybody at the ground can see, and it gets less fussy as it waits. Only once a
// big grab is held does it hang there a little longer. A big tackle and a big grab stop the picture dead
// for a blink and jolt it. The scene feeds the pace to the runner as less real time, so the match plays
// the same ticks. It hears of what happened from the events and the acts, and may not look at how a
// contest has been settled. None of it above normal speed, nor for anybody who has asked for less motion.
import { TICK_S } from '../../core/engine';
import { dot, norm, scale, sub, type Vec } from '../../core/vec';
import { LENGTH } from '../ground';
import type { AussieEvent, AussieSnapshot, ManView } from '../snapshot';
import type { Point } from './layout';
import { toWorld } from './project';

export const MOMENT_FEEL = {
  /** Share of normal pace under a high ball, and hanging on to a big grab. */
  pack: 0.5, grab: 0.36,
  /** Seconds of the match before it comes down that it starts to slow and is slow, and after that it lets go and is back. */
  from: 0.55, by: 0.3, hold: 0.15, back: 0.5,
  /** The same after a big grab. */
  grabHold: 0.45, grabBack: 0.85,
  /** At most one in this many seconds of the match; one as good as `fussy` is slowed as soon as that is up, and one a point worse for each `less` seconds it has waited since. */
  every: 12, fussy: 4, less: 9,
  /** How much closer the camera comes for a pack, and for the ruck. */
  lean: 0.16, ruckLean: 0.07,
  /** A tackle is a big one when they come together at this, m/s. */
  bigHit: 5.6,
  /** Real seconds the picture stops, and it shakes for, and by how many px at most. */
  stop: 0.09, shakeFor: 0.11, shake: 4, tackleShake: 3.2,
  /** World px above the grass the camera leans toward. */
  up: 30,
} as const;

export interface Direction { pace: number; lean: number; at?: Point; shake: Point }
interface Pack { lands: number; at: Point; slow: boolean; grab: boolean }
interface Blow { tick: number; px: number }

const STILL: Point = { x: 0, y: 0 };
/** More ticks than this between two pictures, or any back, and it is somewhere else in the match. */
const JUMP = 12;
const smooth = (v: number): number => {
  const u = v < 0 ? 0 : v > 1 ? 1 : v;
  return u * u * (3 - 2 * u);
};
/** 0 to 1 to 0: up over `from`..`by` before the moment, down over `hold`..`back` after it. `e`: seconds from it. */
const swell = (e: number, from: number, by: number, hold: number, back: number): number => Math.min(smooth((e + from) / (from - by)), 1 - smooth((e - hold) / (back - hold)));

export class Director {
  private last: AussieSnapshot | null = null;
  private pack: Pack | null = null;
  /** The tick the last one that was slowed came down. */
  private slowed = -Infinity;
  private blows: Blow[] = [];
  /** How fast each man was coming in when he started his tackle, m/s: by the time his arms are round him they are one body. */
  private readonly closing = new Map<number, number>();
  private shown = -Infinity;
  private blow: { px: number; age: number } | null = null;

  constructor(private readonly calm: boolean) {}

  /** The next tick, from the runner's `onStep`. */
  see(s: AussieSnapshot, _history: readonly AussieEvent[] = []): void {
    const was = this.last;
    if (was?.tick === s.tick) return;
    if (was && (s.tick < was.tick || s.tick - was.tick > JUMP)) {
      this.pack = null;
      this.blows = [];
      this.slowed = -Infinity;
    }
    this.last = s;
    const c = s.contest;
    if (c && c.lands !== this.pack?.lands && bothSides(s, c.men)) {
      const waited = Math.min((c.lands - this.slowed) * TICK_S, c.lands * TICK_S + MOMENT_FEEL.every) - MOMENT_FEEL.every;
      const slow = c.kind === 'mark' && waited >= 0 && worth(s, c.men.length) >= MOMENT_FEEL.fussy - waited / MOMENT_FEEL.less;
      if (slow) this.slowed = c.lands;
      const w = toWorld(c.at.x, c.at.y);
      this.pack = { lands: c.lands, at: { x: w.x, y: w.y - MOMENT_FEEL.up }, slow, grab: false };
    }
    this.blows = this.blows.filter((b) => s.tick - b.tick < JUMP);
    if (s.events.some((e) => e.kind === 'mark' && e.grab)) {
      if (this.pack && this.pack.lands === s.tick) this.pack.grab = true;
      this.blows.push({ tick: s.tick, px: MOMENT_FEEL.shake });
    }
    for (const m of was ? s.men : []) if (m.act?.kind === 'tackle' && was!.men[m.id]!.act?.from !== m.act.from) this.closing.set(m.id, closing(was!, m));
    if (s.men.some((m) => m.act?.kind === 'tackle' && m.act.hit === s.tick && (this.closing.get(m.id) ?? 0) > MOMENT_FEEL.bigHit)) this.blows.push({ tick: s.tick, px: MOMENT_FEEL.tackleShake });
  }

  /** How to play the picture at `time` (ticks and a fraction), `real` seconds after the last one. */
  update(time: number, real: number, speed: number): Direction {
    const before = this.shown;
    this.shown = time;
    if (this.calm || speed > 1) {
      this.blow = null;
      return { pace: 1, lean: 0, shake: STILL };
    }
    if (time < before || time - before > JUMP) this.blow = null;
    else for (const b of this.blows) if (before < b.tick && b.tick <= time) this.blow = { px: b.px, age: 0 };
    const way = this.lookAt(time);
    // Paused, or stepped a tick at a time: hold the picture square.
    if (!this.blow || real <= 0) return { ...way, shake: STILL };
    const { px, age } = this.blow;
    this.blow = age + real < Math.max(MOMENT_FEEL.stop, MOMENT_FEEL.shakeFor) ? { px, age: age + real } : null;
    const left = Math.max(0, 1 - age / MOMENT_FEEL.shakeFor);
    const now = px * left * Math.cos(age * 170);
    return { ...way, pace: age < MOMENT_FEEL.stop ? 0 : way.pace, shake: { x: now * 0.5, y: now * 0.85 } };
  }

  /** The pace and the lean, by the match's own clock and nothing else. */
  private lookAt(time: number): { pace: number; lean: number; at?: Point } {
    const p = this.pack;
    if (!p) return { pace: 1, lean: 0 };
    const f = MOMENT_FEEL;
    const e = (time - p.lands) * TICK_S;
    const near = swell(e, f.from, f.by, f.hold, f.back);
    const held = p.grab && e >= 0 ? 1 - smooth((e - f.grabHold) / (f.grabBack - f.grabHold)) : 0;
    const w = Math.max(near, held);
    if (w <= 0) return { pace: 1, lean: 0 };
    if (!p.slow) return { pace: 1, lean: f.ruckLean * w, at: p.at };
    // Into the grab's own pace over a few frames, not in one.
    const pace = f.pack + (f.grab - f.pack) * (held > 0 ? smooth(e / 0.1) : 0);
    return { pace: 1 - (1 - pace) * w, lean: f.lean * w, at: p.at };
  }
}

/** How good a contest it looks from the outer, 0 to 6 or so: nothing here knows who will win it. */
function worth(s: AussieSnapshot, men: number): number {
  const { x } = s.contest!.at;
  const b = s.ball;
  const way = s.possession ? s.attack[s.possession] : 0;
  const out = way > 0 ? LENGTH - x : way < 0 ? x : LENGTH;
  const hang = b.kind === 'air' ? b.ticks * TICK_S : 0;
  return men - 1 + (out < 28 ? 2 : out < 45 ? 1 : 0) + (hang > 2 ? 1 : 0);
}
const bothSides = (s: AussieSnapshot, men: readonly number[]): boolean => new Set(men.map((id) => s.men[id]!.side)).size > 1;
const going = (m: ManView): Vec => scale(m.heading, m.speed);

/** How fast he and the man he is going for were coming together, a tick ago. */
function closing(was: AussieSnapshot, m: ManView): number {
  if (m.act?.with == null) return 0;
  const [a, b] = [was.men[m.id]!, was.men[m.act.with]!];
  return dot(sub(going(a), going(b)), norm(sub(b.at, a.at)));
}
