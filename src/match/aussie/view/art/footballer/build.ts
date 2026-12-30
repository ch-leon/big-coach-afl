// src/match/aussie/view/art/footballer/build.ts — how big a man is, in the drawing's texels. His own
// position sets the shape, never the spot he is standing on: a key defender swung forward still looks
// like himself, which is how you follow the move from the bench. Height sets his legs, his strength
// and speed trim the rest, and nobody on a side is quite anybody's twin.
import type { Position, Stats } from '../../../sheets';

export interface Shape {
  /** From the middle of the collar to a shoulder joint, front on. */
  shoulder: number;
  /** Half the guernsey's width under the arms, round the middle and at the belt. */
  chest: number;
  middle: number;
  belt: number;
  /** Arm, thigh and calf thickness: 1 is the family's own figure. */
  arm: number;
  thigh: number;
  calf: number;
  /** Two-texel steps the hips stand higher (+) or lower (-) than the family's figure: the legs carry it. */
  rise: number;
}
type Trunk = Omit<Shape, 'rise'>;

export const SHAPES: Readonly<Record<Position, Trunk>> = {
  ruck: { shoulder: 23, chest: 19.5, middle: 16.5, belt: 15, arm: 1.08, thigh: 1.02, calf: 0.98 },
  'key-defender': { shoulder: 25, chest: 22.5, middle: 18, belt: 16.5, arm: 1.26, thigh: 1.2, calf: 1.08 },
  'key-forward': { shoulder: 24.5, chest: 22, middle: 19.5, belt: 17.5, arm: 1.24, thigh: 1.24, calf: 1.1 },
  midfielder: { shoulder: 21.5, chest: 19, middle: 16.5, belt: 15.5, arm: 1.1, thigh: 1.18, calf: 1.06 },
  wing: { shoulder: 19.5, chest: 17, middle: 14.5, belt: 13.5, arm: 0.92, thigh: 0.94, calf: 0.9 },
  'small-defender': { shoulder: 20.5, chest: 18.5, middle: 16, belt: 15, arm: 1.04, thigh: 1.08, calf: 0.98 },
  'small-forward': { shoulder: 18.5, chest: 16.5, middle: 14.5, belt: 13.5, arm: 0.92, thigh: 1, calf: 0.92 },
};

const clamp = (n: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, n));
const half = (n: number): number => Math.round(2 * n) / 2;

export function shapeFor(pos: Position, cm: number, stats?: Pick<Stats, 'strength' | 'speed'>): Shape {
  const s = SHAPES[pos];
  const big = clamp(((stats?.strength ?? 58) - 58) / 30, -1, 1);
  const quick = clamp(((stats?.speed ?? 62) - 62) / 30, -1, 1);
  const bulk = big * 1.2 - quick * 0.8;
  return {
    shoulder: half(s.shoulder + bulk * 0.6), chest: half(s.chest + bulk * 0.7), middle: half(s.middle + bulk), belt: half(s.belt + bulk * 0.7),
    arm: s.arm + big * 0.07, thigh: s.thigh + bulk * 0.04, calf: s.calf,
    rise: half(clamp((cm - 187) * 0.42, -4.5, 7)),
  };
}
