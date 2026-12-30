// src/match/aussie/view/stage-state.ts — what the stage keeps for each tick: every man's track, the
// umpires', how the ball is getting where it is going, and the puffs of dust. A picture is drawn between
// two of these and nothing else, which is why a seek and a replay show what playing on would have.
import type { Vec } from '../../core/vec';
import type { AussieSnapshot } from '../snapshot';
import type { Reads, Track } from './anim-track';
import type { FootPicture } from './art/footballer/picture';
import type { Anchors, AnchorsOf, Puff, Spot } from './contracts';
import { LIFT_PX, toWorld } from './project';
import type { UmpTrack } from './stage-umpires';

/** How the ball is getting where it is going, since a tick. */
export interface Leg {
  /**
   * `sim`: along the sim's own path, closing the gap it started with. `over`: across to the hands that
   * turn out to have it. `toss`: thrown back to the umpire for a bounce. `on`: out of play and still
   * going. `drop`: down onto the grass where the sim has already left it lying.
   */
  kind: 'sim' | 'over' | 'toss' | 'on' | 'drop';
  from: Spot;
  at: number;
  ticks: number;
  /** The way its nose pointed as it set out, and how it was sent. */
  angle: number;
  spin: 'punt' | 'snap' | 'handball' | 'loose';
  /** How far out to one side it swings on its way, world px, to come round the man in front of it. */
  bow?: number;
  /** `on`: where from, how high, and how fast, metres and seconds. */
  run?: { at: Vec; z: number; v: Vec; vz: number };
}

export interface State {
  snap: AussieSnapshot;
  men: Track[];
  umps: UmpTrack[];
  reads: Reads;
  leg: Leg;
  /** Where the ball was drawn on the tick itself, and how it lay. */
  ball: Spot;
  angle: number;
  turn: number;
  puffs: readonly Puff[];
}

export const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
export const smooth = (v: number): number => {
  const u = clamp01(v);
  return u * u * (3 - 2 * u);
};
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Drawn heights flatten off above the knee toward the most, world px: a real kick would leave a phone. */
const SKY = { knee: 78, most: 140 } as const;
export function softLift(px: number): number {
  if (px <= SKY.knee) return px;
  const span = SKY.most - SKY.knee;
  return SKY.knee + span * (1 - Math.exp(-(px - SKY.knee) / span));
}
/** Half the ball: how high its middle is when it lies on the grass, world px. */
export const RESTING = 2.5;
export const spotAt = (at: Vec, z: number): Spot => {
  const w = toWorld(at.x, at.y);
  return { x: w.x, ground: w.y, height: Math.max(RESTING, softLift(z * LIFT_PX)) };
};
export const spotGap = (a: Spot, b: Spot): number => Math.hypot(a.x - b.x, a.ground - a.height - b.ground + b.height);
export const between = (a: Spot, b: Spot, u: number): Spot => ({ x: mix(a.x, b.x, u), ground: mix(a.ground, b.ground, u), height: mix(a.height, b.height, u) });

/** Good enough until the rig says better, and for the tests: about where things are on a 37 px man. */
export const roughAnchors: AnchorsOf = (_, p) => {
  const way = (p.left ? -1 : 1) * (p.view === 'side' ? 1 : 0.6);
  const at = (x: number, up: number): { x: number; up: number } => ({ x: x * way, up });
  const f = p.frame;
  const [hands, boot, fist] = rough(p, f);
  const low = p.anim === 'down' || (p.anim === 'tackled' && f > 4) || (p.anim === 'bringDown' && f > 3);
  // The ball off his boot: it falls from his hands to where the boot will meet it.
  const falling = (p.anim === 'dropPunt' && (f === 3 || f === 4)) || (p.anim === 'snap' && f === 3);
  const ball: readonly [number, number] = falling ? [8, f === 3 ? 13 : 10] : hands;
  return { ball: at(ball[0], ball[1]), hands: at(hands[0], hands[1]), boot: at(boot[0], boot[1]), fist: at(fist[0], fist[1]), head: at(low ? 14 : 1, low ? 5 : 31) };
};
type XY = readonly [number, number];
function rough(p: Readonly<FootPicture>, f: number): readonly [hands: XY, boot: XY, fist: XY] {
  const boot: XY = p.anim === 'dropPunt' && f >= 5 ? [10, 8 + (f - 5) * 4] : [3, 1];
  switch (p.anim) {
    case 'overheadMark': return [f < 4 ? [4, 24 + f * 4] : f === 4 ? [4, 41] : [5, 41 - (f - 4) * 6], boot, [4, 41]];
    case 'specky': return [f < 5 ? [4, 22 + f * 4] : f < 8 ? [4, 42] : [6, 24], boot, [4, 42]];
    case 'fumble': return [p.reach === 'high' ? [5, 38] : [7, 20], boot, [5, 34]];
    case 'spoil': case 'ruck': case 'fly': return [[4, 34], boot, [5, 42]];
    case 'scoop': return [f < 4 ? [7, 4] : [6, 12 + (f - 4) * 4], boot, [6, 5]];
    case 'receive': return [p.reach === 'high' ? [6, 34] : p.reach === 'low' ? [7, 9] : [7, 20], boot, [7, 20]];
    case 'handball': return [[5, 17], boot, [9, 20]];
    case 'tackled': return [[5, 17 - 2 * f], boot, [6, 8]];
    case 'bounceDown': return [f < 3 ? [4, 40] : [6, 6], boot, [4, 40]];
    case 'sight': return [[9, 24], boot, [6, 18]];
    default: return [[5, 18], boot, [6, 18]];
  }
}
export const spotOn = (at: Vec, a: Anchors[keyof Anchors], up: number): Spot => {
  const w = toWorld(at.x, at.y);
  return { x: w.x + a.x, ground: w.y, height: Math.max(1, a.up + up) };
};
