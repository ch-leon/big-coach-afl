// src/match/aussie/view/stage-ball.ts — the ball: one of it, always, and never a jump. The sim's kicks
// start and end at a man's middle; here they start on the boot that is drawn and end in the hands that are
// drawn. While a man has it, it is painted into his picture; the rest of the time it is a sprite of its
// own, and this file says where, which way its nose points and how it is turning.
import { TICK_S } from '../../core/engine';
import { clamp, clampLen, dist, lerp, scale, sub, type Vec } from '../../core/vec';
import { CENTRE } from '../ground';
import { ballPlace, type BallView } from '../snapshot';
import { reachFor, ruckManner, TAKES, type AnimContext, type AnimPick } from './anim-track';
import { airReel, takesFacing, takesOver } from './anim-air';
import { lifted } from './anim-cues';
import { holding, MOMENT, RELEASED, type FootAnim, type FootPicture } from './art/footballer/picture';
import type { Anchors, AnchorsOf, Spot, StageBall, StageBody } from './contracts';
import { hash, squareTo } from './look';
import { LIFT_PX, toField, toWorld } from './project';
import { between, clamp01, mix, smooth, spotAt, spotGap, spotOn, type Leg, type State } from './stage-state';

/** Below this a pair of hands is not over his head, world px. */
const FIGURE_HEAD = 30;
/** A ball moved further than this between passages is not thrown back: the picture cuts, metres. */
export const CUT_M = 24;
/** World px a tick it covers going from where it was to the hands that turn out to have it, and the most ticks that takes. */
const OVER = { px: 14, most: 5 } as const;
/** Its last ticks bend all the way to where the man's hands really are; the rest of the bend is only for their height. */
const HOME = 4;
/** A man this far from where it comes down is not taking it; past the second it does not bend for him at all, metres. */
const NEAR = [2.4, 3.4] as const;
/** Turns a second: a drop punt goes end over end backwards, a snap tumbles as it goes, a handball comes over slowly. */
const SPIN = { punt: 1.6, snap: 1.15, handball: 0.9 } as const;
/** High enough to clear the top of a man's hair, world px, and the ticks from the end it is up there from. */
const OVERHEAD = { up: 46, from: 3 } as const;
/** How much higher than the sim has it a tap is drawn, world px, at the most. */
const TAP_UP = 18;
/**
 * A man between us and it, world px: how far either side of him it is behind him, and how high up him he
 * covers it. In the air it is drawn over anybody who stands no further than `air` in front of it, and on
 * the grass over the boots of a man standing on top of it (`grass`). A man lying down is `long` wider and only `flat` high. Behind anybody else it shows through him.
 */
const COVER = { half: 9, soft: 6, tall: 40, air: 16, grass: 7, long: 18, flat: 20 } as const;
/** How wide it swings to come round a man standing between us and where it is going, world px from the middle of him. */
const BOW = 17;
/** Out of play it rolls on no further than this, metres: there is a fence. */
const FENCE_M = 3.4;

type Air = Extract<BallView, { kind: 'air' }>;
/** What the ball needs to know of the people: the picture of any man or umpire at a time. */
export interface People {
  picture(st: State, id: number, time: number): { p: FootPicture; pick: AnimPick };
  /** The umpire's who has it before a bounce or a throw-in, `i` of the five. */
  umpire(st: State, next: State, i: number, alpha: number, time: number): { at: Vec; p: FootPicture; id: number };
}

export class BallPath {
  constructor(private readonly anchors: AnchorsOf, private readonly people: People) {}

  /** Which umpire has it, or is about to. -1: none. */
  static keeper(st: State): number {
    return st.umps.findIndex((u) => u.has);
  }

  /** Has it changed hands, been let go or been lost? Then a new leg starts from where it was drawn. Says so if the picture has to cut. */
  passOn(st: State, was: State): boolean {
    const { snap } = st;
    const { tick } = snap;
    const b = snap.ball;
    const p = was.snap.ball;
    const start = (kind: Leg['kind'], from: Spot, ticks: number, more: Partial<Leg> = {}): void => {
      st.leg = { kind, from, at: tick, ticks, angle: was.angle, spin: 'loose', ...more };
    };
    const from = this.at(was, st, 1, tick);
    const keeper = BallPath.keeper(st);
    if (keeper >= 0) {
      if (BallPath.keeper(was) === keeper) return false;
      const d = dist(toField(from.x, from.ground), keeper ? st.umps[keeper]!.at : CENTRE);
      if (!keeper && d > CUT_M) {
        start('toss', from, 0);
        return true;
      }
      start('toss', from, Math.round(clamp(8 + d * 0.7, 8, 24)));
      return false;
    }
    if (b.kind === 'held') {
      if (p.kind === 'held' && p.by === b.by) return false;
      start('over', from, 0);
      const d = spotGap(from, this.hand(st, b.by, tick));
      st.leg.ticks = d < 5 ? 0 : clamp(Math.ceil(d / OVER.px), 1, OVER.most);
      return false;
    }
    if (b.kind === 'loose') {
      if (p.kind === 'loose' && dist(p.at, b.at) < 0.4) return false;
      if (snap.phase === 'dead') {
        // Through the posts, or over the line: the sim has finished with it, and it has not finished bouncing.
        const f = p.kind === 'air' ? p : null;
        const secs = f ? f.ticks * TICK_S : 1;
        const v = f ? clampLen(scale(sub(f.to, f.from), 1 / secs), 12) : scale(snap.men[p.kind === 'held' ? p.by : 0]!.heading, 3);
        const z = f ? ballPlace(f, tick, snap.men).z : 1;
        const before = f ? ballPlace(f, tick - 1, snap.men).z : 1;
        start('on', from, 0, { run: { at: b.at, z, v, vz: f && !f.hops ? (z - before) / TICK_S : -1 } });
      } else start('drop', from, 0);
      return false;
    }
    if (p.kind === 'air' && p.t0 === b.t0) {
      // Time was called with it still up there.
      if (snap.phase === 'dead' && was.leg.kind === 'sim' && tick >= b.t0 + b.ticks) start('on', from, 0, { run: { at: b.to, z: b.z1, v: clampLen(scale(sub(b.to, b.from), 0.6 / (b.ticks * TICK_S)), 8), vz: -4 } });
      return false;
    }
    start('sim', from, b.ticks, { at: b.t0 });
    return false;
  }

  /** Once everybody is turned the way he is going to be: it leaves the boot, or the fist, that is drawn on this very tick. */
  release(st: State): void {
    const { snap, leg } = st;
    const b = snap.ball;
    if (b.kind !== 'air' || leg.kind !== 'sim' || b.t0 !== snap.tick) return;
    if (b.what === 'bounce') leg.from = spotAt(b.from, 0);
    if (b.what === 'tap' || b.what === 'spill') leg.bow = this.swing(st, b);
    if (b.what === 'throw-in') {
      const i = b.from.y < CENTRE.y ? 1 : 2;
      const { at, p, id } = this.people.umpire(st, st, i, 0, snap.tick);
      leg.from = spotOn(at, this.anchors(id, p).hands, 0);
      return;
    }
    if (b.by === null || (b.what !== 'kick' && b.what !== 'shot' && b.what !== 'handball')) return;
    const m = snap.men[b.by]!;
    const t = st.men[m.id]!;
    const anim: FootAnim = b.what === 'handball' ? 'handball' : m.act?.kind === 'snap' ? 'snap' : 'dropPunt';
    const p: FootPicture = { anim, frame: MOMENT[anim]!, ...t.facing, ball: false, tired: 0 };
    const a = this.anchors(m.id, p);
    leg.from = spotOn(t.at, anim === 'handball' ? a.fist : a.boot, 0);
    leg.spin = anim === 'handball' ? 'handball' : anim === 'snap' ? 'snap' : 'punt';
    leg.angle = anim === 'handball' ? (t.facing.left ? 180 : 0) : 75;
  }

  /** Knocked down behind somebody, it goes out round him on the side it is going, or away from the man beside him, and not down his back. */
  private swing(st: State, b: Air): number {
    const from = toWorld(b.from.x, b.from.y), to = toWorld(b.to.x, b.to.y);
    const seen = st.men.map((t) => toWorld(t.at.x, t.at.y));
    const near = (p: Vec): boolean => Math.abs(p.x - from.x) < 26 && Math.abs(p.y - from.y) < 16;
    const front = seen.filter((p) => near(p) && p.y > Math.min(from.y, to.y) && Math.abs(p.x - (from.x + to.x) / 2) < COVER.half + 4).sort((p, q) => Math.abs(p.x - from.x) - Math.abs(q.x - from.x))[0];
    if (!front) return 0;
    const beside = seen.find((p) => p !== front && near(p) && Math.abs(p.x - front.x) > 6);
    const side = Math.abs(to.x - front.x) > 5 || !beside ? Math.sign(to.x - front.x || 1) : Math.sign(front.x - beside.x);
    return front.x + side * BOW - (from.x + to.x) / 2;
  }

  /** Where it is in the hands of a man who has it, or was a frame ago. */
  hand(st: State, id: number, time: number, at: Vec = st.men[id]!.at): Spot {
    const { p, pick } = this.people.picture(st, id, time);
    return spotOn(at, this.painted(id, p), pick.up);
  }
  /** The ball in a picture that has it. In one that has just let it go, where it was before that. */
  private painted(id: number, p: FootPicture): Anchors['ball'] {
    const gone = RELEASED[p.anim];
    return this.anchors(id, { ...p, ball: true, ...(gone !== undefined && p.frame >= gone && { frame: gone - 1 }) }).ball;
  }

  /** Where it is at `time`, `alpha` of the way from `st` to `next`. */
  at(st: State, next: State, alpha: number, time: number): Spot {
    const { snap, leg } = st;
    const b = snap.ball;
    const manAt = (id: number): Vec => (next !== st ? lerp(st.men[id]!.at, next.men[id]!.at, alpha) : st.men[id]!.at);
    const keeper = BallPath.keeper(st);
    if (keeper >= 0) {
      const down = next.snap.phase === 'bounce' && st.snap.phase === 'set-up';
      const u = down ? this.people.umpire(st, st, keeper, 0, st.snap.tick) : this.people.umpire(st, next, keeper, alpha, time);
      const hand = spotOn(u.at, this.painted(u.id, u.p), 0);
      // Down it goes, hard, in the last of the ticks before it bounces.
      if (down) return between(hand, spotAt(CENTRE, 0), alpha);
      if (time >= leg.at + leg.ticks) return hand;
      const k = clamp01((time - leg.at) / leg.ticks);
      const hop = Math.min(26, 3 + Math.hypot(leg.from.x - hand.x, leg.from.ground - hand.ground) * 0.12);
      const s = between(leg.from, hand, k);
      return { ...s, height: s.height + 4 * hop * k * (1 - k) };
    }
    if (b.kind === 'held') {
      const hand = this.hand(st, b.by, time, manAt(b.by));
      if (leg.kind !== 'over' || time >= leg.at + leg.ticks) return hand;
      return between(leg.from, hand, clamp01((time - leg.at) / leg.ticks));
    }
    if (leg.kind === 'on' && leg.run) return rolling(leg, (time - leg.at) * TICK_S);
    const n = next.snap.ball;
    // Somebody has his hands on it as this tick ends, whether or not he was ever going for it.
    const taken = (s: Spot): Spot => (next !== st && n.kind === 'held' && leg.kind !== 'on' ? between(s, this.hand(next, n.by, next.snap.tick), smooth(alpha)) : s);
    if (b.kind === 'air') return taken(this.flying(st, b, time, manAt));
    const rest = spotAt(b.at, 0);
    return taken(leg.kind === 'drop' ? settling(leg, rest, time - leg.at) : rest);
  }

  private flying(st: State, b: Air, time: number, manAt: (id: number) => Vec): Spot {
    const { leg } = st;
    const u = clamp01((time - b.t0) / Math.max(1, b.ticks));
    const p = ballPlace(b, time, st.snap.men);
    const out = spotAt(p.at, p.z);
    // It starts from where it was drawn, and is on the sim's own path by half way.
    const first = spotAt(b.from, b.z0);
    const w = 1 - smooth(u / 0.5);
    out.x += (leg.from.x - first.x) * w;
    out.ground += (leg.from.ground - first.ground) * w;
    out.height += (leg.from.height - first.height) * w;
    if (leg.bow) out.x += leg.bow * Math.sin(Math.PI * u);
    // A tap goes over the heads of the two who went up for it, not through them.
    if (b.what === 'tap') out.height += TAP_UP * Math.sin(Math.PI * Math.min(1, u * 1.15));
    const taker = b.leaves ? null : this.taker(st, b);
    if (taker) {
      const at = manAt(taker.id);
      const near = 1 - smooth((dist(at, b.to) - NEAR[0]) / (NEAR[1] - NEAR[0]));
      const bend = smooth((u - 0.4) / 0.6) * near;
      const home = smooth(1 - (b.t0 + b.ticks - time) / HOME) * near;
      const end = spotAt(b.to, b.z1);
      const feet = toWorld(at.x, at.y);
      out.x += taker.x * bend + (feet.x - end.x) * home;
      out.ground += (feet.y - end.ground) * home;
      out.height += (taker.up - end.height) * bend;
      // From behind him it comes over the top of his head and drops in front, not through the back of it.
      const left = b.t0 + b.ticks - time;
      if (taker.over) out.height += Math.max(0, OVERHEAD.up - out.height) * near * clamp01(left) * (1 - smooth((left - OVERHEAD.from) / 3));
    }
    out.height = Math.max(1, out.height);
    return out;
  }

  /** Whose hands, or fist, it is coming to, and where they are from the grass under him on the tick it gets there. */
  private taker(st: State, b: Air): { id: number; x: number; up: number; over: boolean } | null {
    const lands = b.t0 + b.ticks;
    const { snap } = st;
    for (const m of snap.men) {
      const act = m.act;
      if (!act || act.hit !== lands || act.from === lands) continue;
      const won = act.kind === 'ruck' ? st.men[m.id]!.won > 0 : snap.contest?.stageOnly.winner === m.id;
      if (!TAKES.has(act.kind) && act.kind !== 'drop' && !((act.kind === 'spoil' || act.kind === 'ruck') && won)) continue;
      // The way he will be turned by then: he comes round to it as he leaves the ground.
      const facing = squareTo(takesFacing(act, m, st.men[m.id]!));
      const look = (anim: FootAnim, more: Partial<FootPicture> = {}): Anchors => this.anchors(m.id, { anim, frame: MOMENT[anim]!, ...facing, ball: true, tired: 0, ...more });
      if (act.kind === 'receive') {
        const a = look('receive', { reach: reachFor(b) }).ball;
        return { id: m.id, x: a.x, up: a.up, over: false };
      }
      if (act.kind === 'gather') continue;
      const reel = airReel(act);
      const low = act.kind === 'drop' && act.with === null && reachFor(b) === 'low';
      const up = low ? 0 : lifted(reel, 0, act.hit - act.from);
      const a = low ? look('fumble', { reach: 'low', ball: false }).hands : act.kind === 'drop' ? look('fumble', { reach: act.with === null ? 'chest' : 'high', ball: false }).hands : TAKES.has(act.kind) ? look(reel, takesOver(act, st.men[m.id]!) ? { reach: 'high' } : {}).ball : look(reel, { ball: false, ...(act.kind === 'ruck' && { push: 1 as const, manner: ruckManner(snap, m, act.with) }) }).fist;
      return { id: m.id, x: a.x, up: a.up + up, over: takesOver(act, st.men[m.id]!) };
    }
    return null;
  }

  /** How far out of sight it is behind whoever is in front of it, 0 to 1: for a line round it that shows through him. */
  veil = 0;

  /** Whether it is drawn on its own, which way its nose points and how it is turning, and its shadow. */
  dress(out: StageBall, bodies: readonly StageBody[], st: State, next: State, alpha: number, ctx: AnimContext): void {
    const { time } = ctx;
    const s = this.at(st, next, alpha, time);
    out.x = s.x;
    out.ground = s.ground;
    out.height = s.height;
    const b = st.snap.ball;
    const keeper = BallPath.keeper(st);
    const who = b.kind === 'held' ? b.by : keeper < 0 ? -1 : st.snap.men.length + keeper;
    out.by = who < 0 ? -1 : bodies[who]!.id;
    out.visible = who < 0 || !holding(bodies[who]!.picture);
    // Nobody is painted with a ball that is somewhere else.
    if (out.visible && who >= 0) bodies[who]!.picture.ball = false;
    if (out.visible && who >= 0 && b.kind !== 'held') out.by = -1;
    [out.angle, out.turn] = BallPath.spin(st, time, out.visible);
    out.depth = out.ground + 0.5;
    const left = b.kind === 'air' && !b.leaves ? b.t0 + b.ticks - time : Infinity;
    const to = left < 2 ? this.taker(st, b as Air) : null;
    // Down the far side of a man going away from us, into hands he has in front of him: he is in the way of it.
    const far = to && bodies[to.id]!.facing.view === 'back' && (to.over ? left < 1.2 : to.up < FIGURE_HEAD) ? to.id : -1;
    this.uncover(out, bodies, b.kind !== 'loose' || out.height > 8 ? COVER.air : COVER.grass, far);
    if (far >= 0) out.depth = Math.min(out.depth, bodies[far]!.depth - 0.5);
    if (st.snap.phase === 'dead') this.veil = 0;
    const high = clamp01(out.height / 110);
    out.shadow = { x: out.x, y: out.ground, rx: mix(4.5, 2.5, high), ry: mix(2.2, 1.3, high), alpha: out.visible ? mix(1, 0.45, high) : 0 };
  }

  /** Bring it in front of whoever it is right behind, and work out how much of it anybody else hides. */
  private uncover(out: StageBall, bodies: readonly StageBody[], reach: number, not: number): void {
    this.veil = 0;
    if (!out.visible) return;
    const y = out.ground - out.height;
    const hides = (m: StageBody): number => {
      const flat = m.picture.anim === 'down' || m.picture.anim === 'getUp' || m.picture.anim === 'tackled';
      if (!m.on || m.depth <= out.ground + 0.5 || y > m.ground - m.up + 2 || y < m.ground - m.up - (flat ? COVER.flat : COVER.tall)) return 0;
      return clamp01((COVER.half + (flat ? COVER.long : 0) + COVER.soft - Math.abs(m.x - out.x)) / COVER.soft);
    };
    for (const m of bodies) if (m.id !== not && m.ground - out.ground <= reach && hides(m) > 0) out.depth = Math.max(out.depth, m.depth + 0.4);
    for (const m of bodies) if (m.id !== not && m.depth > out.depth) this.veil = Math.max(this.veil, hides(m));
  }

  /** Its nose, degrees, and how far it has rolled, at `time`. In somebody's hands there is nothing to say. */
  static spin(st: State, time: number, loose: boolean): [angle: number, turn: number] {
    const { leg } = st;
    const b = st.snap.ball;
    const s = Math.max(0, time - leg.at) * TICK_S;
    if (!loose) return [-20, 0];
    const way = (d: Vec): number => ((d.x - d.y) < 0 ? -1 : 1);
    if (leg.kind === 'on' && leg.run) {
      // It tumbles while it moves, and lies down when it stops.
      const gone = 1 - Math.exp(-Math.max(3, Math.hypot(leg.run.v.x, leg.run.v.y)) * 0.5 * s);
      return [leg.angle + lyingDown(leg.angle, way(leg.run.v) * 500) * gone, (0.6 * gone) % 1];
    }
    if (b.kind === 'air' && leg.kind === 'sim') {
      const dir = way(sub(b.to, b.from));
      if (leg.spin !== 'loose') return [leg.angle - dir * 360 * SPIN[leg.spin] * s, leg.spin === 'snap' ? (s * 1.3) % 1 : 0];
      if (b.what === 'spill') {
        // An egg on the grass: it goes over and over, never quite the same way twice.
        const h = hash(b.t0);
        const u = clamp01(s / (b.ticks * TICK_S));
        return [leg.angle + lyingDown(leg.angle, dir * 260 * b.ticks * TICK_S) * u * (1.5 - 0.5 * u) + 24 * Math.sin(s * 11 + (h % 6)) * (1 - u) * u, (((h % 6) / 6 + s * 0.9 * (1 - 0.5 * u)) % 1)];
      }
      return [leg.angle + dir * 220 * s, (s * 0.5) % 1];
    }
    return [st.angle, st.turn];
  }
}

/** About this far round, degrees, from `angle`, and it ends up on its side: an egg does not stand on its point. */
const lyingDown = (angle: number, about: number): number => Math.round((angle + about - 12) / 180) * 180 + 12 - angle;

/** Bounces from `v` m/s straight up, each keeping under half of the last: how high at `s`, metres. */
function hops(s: number, v: number): number {
  let t = s;
  let up = v;
  for (let i = 0; i < 4; i++) {
    const air = (2 * up) / 9.8;
    if (t < air) return up * t - 4.9 * t * t;
    t -= air;
    up *= 0.45;
  }
  return 0;
}

/** A ball the sim has done with, `s` seconds on: down to the grass and a few bounces the way it was going, up against the fence. */
function rolling(leg: Leg, s: number): Spot {
  const r = leg.run!;
  const g = 9.8;
  const down = (r.vz + Math.sqrt(r.vz * r.vz + 2 * g * Math.max(0, r.z))) / g;
  const v = Math.sqrt(r.v.x * r.v.x + r.v.y * r.v.y);
  // It slows from the speed it had and stops short of the fence, however hard it was hit.
  const far = v > 0.01 ? (FENCE_M * (1 - Math.exp((-v * s) / FENCE_M))) / v : 0;
  const z = s < down ? r.z + r.vz * s - 0.5 * g * s * s : hops(s - down, Math.min(4, Math.abs(r.vz - g * down) * 0.4));
  const out = spotAt({ x: r.at.x + r.v.x * far, y: r.at.y + r.v.y * far }, z);
  const first = spotAt(r.at, r.z);
  const w = 1 - smooth(s / 0.3);
  return { x: out.x + (leg.from.x - first.x) * w, ground: out.ground + (leg.from.ground - first.ground) * w, height: Math.max(1, out.height + (leg.from.height - first.height) * w) };
}

/** Missed by everybody: it falls where the sim has left it, with a bounce to it. `e`: ticks. */
function settling(leg: Leg, rest: Spot, e: number): Spot {
  const s = e * TICK_S;
  const fall = Math.sqrt((2 * Math.max(0, leg.from.height - rest.height)) / LIFT_PX / 9.8);
  const w = 1 - smooth(s / Math.max(0.15, fall));
  const height = s < fall ? leg.from.height - 4.9 * s * s * LIFT_PX : rest.height + hops(s - fall, 1.6) * LIFT_PX;
  return { x: rest.x + (leg.from.x - rest.x) * w, ground: rest.ground + (leg.from.ground - rest.ground) * w, height };
}
