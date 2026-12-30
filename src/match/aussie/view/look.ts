// src/match/aussie/view/look.ts — which way a man is turned in the picture. The sim gives each man a
// heading; a jogging man's twitches from tick to tick, and drawn straight from it he would flip on the
// spot. So a direction on the grass is turned into one of six drawn ways round (three views, each
// mirrored), with bands he has to leave before he changes, and a man on his own feet comes round one of
// the six at a time. Pure, and stepped once a tick, so a replay turns him at the same moment.
import { dist, type Vec } from '../../core/vec';
import type { AussieSnapshot, ManView } from '../snapshot';
import type { Facing } from './contracts';
import { dirOnScreen } from './project';

/**
 * Within about 16° of level is side-on, and within about 12° of straight up or down, left and right are
 * not told apart. Straight at the goals is 27° off level, so a man running at them is always seen
 * three-quarters on. He holds each a little longer than it takes to get into it.
 */
const FACE = { leftRight: 0.2, sideIn: 0.27, sideOut: 0.34 } as const;

/** Face a direction on the grass, given how he was turned. No direction: he stays as he was. */
export function faceToward(d: Vec, was: Facing): Facing {
  const s = dirOnScreen(d);
  const n = Math.hypot(s.x, s.y);
  if (n < 1e-6) return was;
  const ux = s.x / n;
  const uy = s.y / n;
  return {
    view: Math.abs(uy) < (was.view === 'side' ? FACE.sideOut : FACE.sideIn) ? 'side' : uy < 0 ? 'back' : 'front',
    left: Math.abs(ux) > FACE.leftRight ? ux < 0 : was.left,
  };
}

/** Square to a direction whichever way he was turned before, so it can be known ahead of time. */
export const squareTo = (d: Vec): Facing => faceToward(d, { view: 'front', left: dirOnScreen(d).x < 0 });

/** A direction on the grass, `a` radians further round. */
export const turned = (d: Vec, a: number): Vec => ({ x: d.x * Math.cos(a) - d.y * Math.sin(a), y: d.x * Math.sin(a) + d.y * Math.cos(a) });

/** While a man lines up a shot the others do not stand to attention: is this one having a shove and a shuffle with whoever is on him? A second or two at a time. */
export function jostling(m: ManView, s: AussieSnapshot): boolean {
  if (!s.shot || s.shot.by === m.id || m.act || m.speed > 0.3 || s.ball.kind !== 'held') return false;
  const o = s.men.find((x) => x.side !== m.side && !x.act && x.speed <= 0.3 && x.id !== s.shot!.by && dist(x.at, m.at) < 4);
  // The two of them at the same time.
  const n = Math.floor(s.tick / 32);
  return o ? hash(Math.min(m.id, o.id), n, 5) % 3 !== 0 : hash(m.id, n, 5) % 5 === 0;
}

export const sameFacing = (a: Facing, b: Facing): boolean => a.view === b.view && a.left === b.left;

/** Once round, a sixth at a time. */
const ROUND: readonly Facing[] = [
  { view: 'front', left: false }, { view: 'side', left: false }, { view: 'back', left: false },
  { view: 'back', left: true }, { view: 'side', left: true }, { view: 'front', left: true },
];
const sixth = (f: Facing): number => ROUND.findIndex((r) => sameFacing(r, f));

/** Turn at most `most` sixths of the way from `was` to `to`, the short way; a full about-turn goes by the front, where his face is. */
export function turnBy(was: Facing, to: Facing, most: number): Facing {
  const from = sixth(was);
  const round = (sixth(to) - from + 6) % 6;
  if (round === 0) return was;
  const byFront = from <= 2 ? -1 : 1;
  const way = round === 3 ? byFront : round < 3 ? 1 : -1;
  const steps = Math.min(most, round < 3 ? round : 6 - round);
  return ROUND[(from + way * steps + 12) % 6]!;
}

/** A number from a few small ones, spread over 32 bits: what the view uses in place of a die, so a seek rolls the same. */
export function hash(...of: readonly number[]): number {
  let h = 0x811c9dc5;
  for (const v of of) {
    h ^= v | 0;
    h = Math.imul(h, 0x01000193);
    h ^= h >>> 13;
    h = Math.imul(h, 0x5bd1e995);
    h ^= h >>> 15;
  }
  return h >>> 0;
}
/** The same from a name, so a man's habits follow him from match to match. */
export function hashName(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return hash(h);
}
