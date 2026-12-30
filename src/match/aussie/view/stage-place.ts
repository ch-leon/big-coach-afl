// src/match/aussie/view/stage-place.ts — where each man is drawn: where the sim has him, but for the few
// moments when some men have to be exactly so far apart to make one picture. The sim keeps everybody's
// boots nine tenths of a metre from everybody else's, whichever way that falls on the screen. An arm
// round somebody or a knee in his back needs them closer; two rucks, or three men under one ball, need
// to be side by side as we see them, or they are one man with six arms. Nobody is moved more than a few
// centimetres a frame, and he drifts back after.
import { TICK_S } from '../../core/engine';
import { add, clampLen, dist, len, norm, scale, sub, type Vec } from '../../core/vec';
import type { Act, AussieSnapshot, ManView } from '../snapshot';
import { ruckWay } from './anim-track';
import { hash, jostling, turned } from './look';
import { toField, toWorld } from './project';
import type { State } from './stage-state';

/** Metres apart, as drawn: a tackler and the man he has hold of, and a big mark and the man under it. */
export const APART = { tackle: 0.5, ride: 0.5 } as const;
/** World px from one to the next across the screen: the two rucks, and men under one ball, no nearer than the first of these and no further than the second. Three of them need more room than two, or the one in the middle is a pair of arms. */
const ABREAST = { ruck: 22, pack: [11, 15], three: [15, 18] } as const;
/** World px up and down the screen that men in a pack are from each other, at most. */
const RANK = 4;
/** Most a man is moved from where the sim has him, metres a tick: into a clinch, and out of one; and the furthest for a pack. */
const SLIDE = { in: 0.2, out: 0.1, pack: 1.9 } as const;
/** Ticks before and after the ball gets there that they keep their places. */
const RIDE = { from: 14, to: 7 } as const;
/** Nobody covers grass faster than this, m/s: what the sim moves him beyond it he makes up over the next few ticks. */
const FASTEST = 9.2;
/** Round the man who kicked it, world px from him: one either side and the rest up on his back, none straight behind him. */
const RING: readonly (readonly (readonly [x: number, down: number])[])[] = [
  [[15, 1]], [[-16, 1], [16, -2]], [[-17, 1], [6, -6], [17, -2]], [[-17, 1], [-7, -6], [8, -7], [17, -2]],
];
/** The men who were beaten keep this far to one side of the man who kicked it, world px, those further off a little further; how quickly they get there, metres a tick; and everybody is reckoned to be where he will have run to in `ahead` seconds. */
const CLEAR = { px: 46, spread: 0.35, most: 0.11, ahead: 0.8 } as const;
/** Ticks after they go down that the man on top is off the ball, and how far, world px. */
const ROLL = { from: 3, to: 13, px: 12, up: 6 } as const;

/** A place `x` px across the screen and `down` px down it from another, metres on the grass. */
const over = (from: Vec, x: number, down: number): Vec => add(from, toField(x, down));

/** Somewhere he is wanted in the picture, and how quickly. */
interface Want { at: Vec; most: number }

const UP_FOR_IT: ReadonlySet<Act['kind']> = new Set<Act['kind']>(['mark', 'fly', 'spoil', 'drop', 'grab', 'ridden']);

export function place(st: State, was: State): void {
  const { snap } = st;
  const { tick } = snap;
  const ticks = tick - was.snap.tick;
  const wants = new Map<number, Want>();
  packs(st, was, wants);
  parties(st, was, wants);
  beaten(st, was, wants);
  for (const m of snap.men) {
    const t = st.men[m.id]!;
    const old = was.men[m.id]!;
    const ran = sub(m.at, was.snap.men[m.id]!.at);
    const most = FASTEST * TICK_S * ticks;
    const from = len(ran) > most ? add(old.nudge, scale(ran, most / len(ran) - 1)) : old.nudge;
    const w = wants.get(m.id) ?? contact(st, was, m);
    let to: Vec = w ? sub(w.at, m.at) : { x: 0, y: 0 };
    // Lying down he stays where he fell.
    if (!w && t.fall && tick >= t.fall.hit && tick < t.fall.up) to = from;
    const step = clampLen(sub(to, from), (w?.most ?? SLIDE.out) * ticks);
    t.nudge = add(from, step);
    t.at = add(m.at, t.nudge);
    if (m.act?.kind === 'gutted') t.trudge = dist(t.at, old.at) > 0.03 ? sub(t.at, old.at) : null;
  }
}

/** One with his arms round another, or who missed him, or who is getting off him. */
function contact(st: State, was: State, m: ManView): Want | null {
  const { snap } = st;
  const { tick } = snap;
  const act = m.act;
  const o = act && act.with !== null ? snap.men[act.with]! : null;
  const seen = (x: ManView): Vec => add(x.at, was.men[x.id]!.nudge);
  if (act?.kind === 'lunge' && tick >= act.hit && tick < act.until - 6) return { at: add(m.at, scale(m.heading, Math.min(0.9, (tick - act.hit) * 0.16))), most: SLIDE.in };
  // Edging one way and the other for the best spot, his feet never still.
  if (jostling(m, snap)) return { at: over(m.at, 3.5 * Math.sin(tick * 0.24 + m.id), 1.2 * Math.sin(tick * 0.17 + m.id * 2)), most: 0.05 };
  if (!act || !o) return null;
  if (act.kind === 'tackle' && o.act?.with === m.id) {
    if (tick <= o.act.hit) {
      // Hanging off his back: whichever way he came in, he is towed round behind him, and swung about.
      const age = Math.min(1, (tick - act.from) / 8);
      const side = norm(sub(m.at, o.at));
      const back = norm({ x: side.x * (1 - age) - o.heading.x * age, y: side.y * (1 - age) - o.heading.y * age });
      const swing = tick > act.hit ? SWING * Math.sin((tick - act.hit) * 0.55) * Math.min(1, (tick - act.hit) / 4) : 0;
      return { at: add(seen(o), scale(turned(back, swing), APART.tackle)), most: SLIDE.in };
    }
    if (o.act.kind === 'held') {
      // It is away: he is left hanging on the side it did not go.
      const b = snap.ball;
      if (b.kind !== 'air' || tick > o.act.hit + 6) return null;
      return { at: add(seen(o), scale(norm(sub(b.to, b.from)), -0.8)), most: 0.14 };
    }
    // Over he rolls, off the ball and away from us, so it can be seen who has it.
    const e = tick - o.act.hit;
    if (e < ROLL.from || e > ROLL.to) return null;
    const dx = toWorld(m.at.x, m.at.y).x - toWorld(o.at.x, o.at.y).x;
    return { at: over(seen(o), (Math.abs(dx) > 2 ? dx > 0 : hash(m.id, act.hit) % 2) ? ROLL.px : -ROLL.px, -ROLL.up), most: 0.13 };
  }
  // Hit: he is knocked a step the way the other man was going.
  if ((act.kind === 'tackled' || act.kind === 'held') && o.act?.kind === 'tackle' && tick >= o.act.hit && tick <= act.hit) {
    const e = tick - o.act.hit;
    const hit = scale(norm(sub(m.at, o.at)), 0.34 * Math.exp(-e / 4));
    return { at: add(m.at, hit), most: SLIDE.in };
  }
  return null;
}
/** How far round he is thrown one way and the other, radians. */
const SWING = 0.6;

/** Everybody going up for one ball, side by side as we see them. */
function packs(st: State, was: State, wants: Map<number, Want>): void {
  const { snap } = st;
  const { tick } = snap;
  const byBall = new Map<number, ManView[]>();
  for (const m of snap.men) {
    const act = m.act;
    if (!act || act.with === null || tick >= act.hit + RIDE.to) continue;
    if (act.kind === 'ruck') ruck(snap, m, act, wants);
    else if (tick > act.hit - RIDE.from && UP_FOR_IT.has(act.kind)) byBall.set(act.hit, [...(byBall.get(act.hit) ?? []), m]);
  }
  for (const men of byBall.values()) {
    const top = men.find((m) => m.act!.kind === 'grab');
    // The man on top and the man underneath are one thing, as wide as one man.
    const line = men.filter((m) => !top || m.act!.kind !== 'ridden').map((m) => ({ m, was: toWorld(was.men[m.id]!.at.x, was.men[m.id]!.at.y).x, ...toWorld(m.at.x, m.at.y) })).sort((a, b) => a.was - b.was || a.m.id - b.m.id);
    const sky = scale(top ? st.men[top.id]!.sky : { x: 0, y: 0 }, APART.ride);
    const under = toWorld(sky.x, sky.y).x;
    if (line.length > 1) {
      const [least, far] = line.length > 2 ? ABREAST.three : ABREAST.pack;
      const x = [line[0]!.x];
      for (let i = 1; i < line.length; i++) {
        const gap = line[i]!.x - line[i - 1]!.x;
        const near = dist(line[i]!.m.at, line[i - 1]!.m.at) < 2.2;
        // Clear of the big one, and of the man underneath him on whichever side he is.
        const more = !top ? 0 : (line[i]!.m === top) === under < 0 ? 3 + Math.abs(under) : 3;
        x.push(x[i - 1]! + (near ? Math.max(least + more, Math.min(far + more, gap)) : Math.max(least + more, gap)));
      }
      const off = line.reduce((s, p, i) => s + p.x - x[i]!, 0) / line.length;
      const mid = line.reduce((s, p) => s + p.y, 0) / line.length;
      line.forEach((p, i) => {
        // Nobody stands in front of the man everybody is looking at.
        const level = mid + Math.max(-RANK, Math.min(RANK, p.y - mid));
        const at = over(p.m.at, x[i]! + off - p.x, (top && p.m !== top ? Math.min(level, mid - 2) : top ? mid : level) - p.y);
        wants.set(p.m.id, { at: add(p.m.at, clampLen(sub(at, p.m.at), SLIDE.pack)), most: SLIDE.in });
      });
    }
    for (const m of men) {
      if (m.act!.kind !== 'ridden' || !top) continue;
      // In front of the man on his back, on the side the ball is coming from.
      wants.set(m.id, { at: add(wants.get(top.id)?.at ?? top.at, scale(st.men[m.id]!.sky, APART.ride)), most: SLIDE.in });
    }
  }
}

/** Either side of where it is coming down, never one behind the other. */
function ruck(s: AussieSnapshot, m: ManView, act: Act, wants: Map<number, Want>): void {
  const o = s.men[act.with!]!;
  const way = ruckWay(s, m, act.hit);
  const seen = toWorld(way.x, way.y);
  const mid = scale(add(m.at, o.at), 0.5);
  if (dist(m.at, o.at) > 2.6) return;
  // All but level with each other, however they are turned: with one of them higher up the screen it would not show who had the longer reach.
  const half = -ABREAST.ruck / 2 / Math.abs(seen.x);
  wants.set(m.id, { at: over(mid, seen.x * half, seen.y * half * 0.25), most: SLIDE.in });
}

/** His mates round the man who kicked it. */
function parties(st: State, was: State, wants: Map<number, Want>): void {
  const { snap } = st;
  const byStar = new Map<number, ManView[]>();
  for (const m of snap.men) {
    if (m.act?.kind !== 'mob' || m.act.with === null) continue;
    byStar.set(m.act.with, [...(byStar.get(m.act.with) ?? []), m]);
  }
  for (const [id, men] of byStar) {
    const star = add(snap.men[id]!.at, was.men[id]!.nudge);
    const x = (m: ManView): number => toWorld(was.men[m.id]!.at.x, was.men[m.id]!.at.y).x;
    const line = [...men].sort((a, b) => x(a) - x(b) || a.id - b.id).slice(0, RING.length);
    const ring = RING[line.length - 1]!;
    // Places are kept for the ones still on their way, so nobody has to change sides when they get there.
    line.forEach((m, i) => {
      if (dist(m.at, snap.men[id]!.at) > 2.4) return;
      // By himself he stays on the side he came from.
      const [dx, down] = ring[i]!;
      const flip = line.length === 1 && x(m) < toWorld(star.x, star.y).x ? -1 : 1;
      wants.set(m.id, { at: over(star, dx * flip, down), most: 0.16 });
    });
  }
}

/** The men who were on him have no business in the middle of that: off to the side they are on they go. */
function beaten(st: State, was: State, wants: Map<number, Want>): void {
  const { men } = st.snap;
  for (const star of men) {
    if (star.act?.kind !== 'cheer') continue;
    const from = add(add(star.at, was.men[star.id]!.nudge), scale(star.heading, star.speed * CLEAR.ahead));
    const mid = toWorld(from.x, from.y);
    for (const m of men) {
      if (m.act?.kind !== 'gutted' || m.side === star.side) continue;
      const now = add(m.at, was.men[m.id]!.nudge);
      const going = scale(m.heading, m.speed * CLEAR.ahead);
      const run = toWorld(going.x, going.y).x;
      const x = toWorld(now.x, now.y).x + run - mid.x;
      // On the side he is seen to be, and not back through the lot of them when the scorer runs past him. Once he is clear he stays there.
      const side = Math.sign(x) || 1;
      const short = CLEAR.px + Math.max(0, (toWorld(m.at.x, m.at.y).x + run - mid.x) * side) * CLEAR.spread - x * side;
      wants.set(m.id, { at: over(now, Math.max(0, short) * side, 0), most: CLEAR.most });
    }
  }
}
