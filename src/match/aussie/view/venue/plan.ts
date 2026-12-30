// src/match/aussie/view/venue/plan.ts — where everything at the ground stands, in metres on the sim's own
// axes (ground.ts), heights in world pixels. The far side (small x + y) faces the camera and gets whatever
// is tall; the near side is kept low, so nothing there hides a play. Pure.
//
// Two distances, never mixed up. The turf's edge and the boundary line follow ground.ts exactly, straight
// goal mouths and all. Everything outside is measured by `reach`, metres past the smooth oval, so the
// fence, the track, the cars and the trees are bands of one number and cannot cross.
import { ARC, CENTRE, HALF_GOAL, HALF_MOUTH, LENGTH, POST_GAP, halfWidthAt } from '../../ground';
import { PX_X, PX_Y } from '../project';

/** The oval's half axes, from ground.ts's own shape. */
export const B = halfWidthAt(CENTRE.x);
export const A = LENGTH / 2 / Math.sqrt(1 - (HALF_MOUTH / B) ** 2);

/** Metres past the oval; below 0 inside it. */
export function reach(x: number, y: number): number {
  const dx = x - CENTRE.x;
  const dy = y - CENTRE.y;
  const v = Math.sqrt((dx / A) ** 2 + (dy / B) ** 2);
  // Deep inside there is no nearest edge worth finding.
  if (v < 0.6) return (v - 1) * B;
  let r = 0;
  for (let i = 0; i < 4; i++) {
    const a = dx / (A + r);
    const b = dy / (B + r);
    r += (Math.sqrt(a * a + b * b) - 1) * ((A + B) / 2 + r);
  }
  return r;
}
/** The point `r` metres past the oval at `t` turns round it: 0 behind the right hand goals, a quarter the near wing, a half the far goals, three quarters the grandstand wing. */
export const rim = (t: number, r: number): { x: number; y: number } => ({
  x: CENTRE.x + Math.cos(t * Math.PI * 2) * (A + r),
  y: CENTRE.y + Math.sin(t * Math.PI * 2) * (B + r),
});
/** On the camera's side of the ground: it belongs in the front layer. */
export const isNear = (x: number, y: number): boolean => (x - CENTRE.x) / (A * A) + (y - CENTRE.y) / (B * B) > 0;

/** World pixels from the bottom of the oval down to a point on the grass: how tall a thing can stand there without reaching the play. */
export function headroom(x: number, y: number): number {
  const at = columnAt(x - y);
  return at ? (x + y) * PX_Y - at[1] : Infinity;
}
/** The top and the bottom of the oval, world pixels, down the screen column where x - y is `q`; null when that column misses it. */
export function columnAt(q: number): [top: number, bottom: number] | null {
  // x - y is fixed there, so it solves a quadratic in p = x + y.
  const a = 1 / (4 * A * A) + 1 / (4 * B * B);
  const u = q / 2 - CENTRE.x;
  const v = -q / 2 - CENTRE.y;
  const b = u / (A * A) + v / (B * B);
  const c = (u * u) / (A * A) + (v * v) / (B * B) - 1;
  const d = b * b - 4 * a * c;
  return d <= 0 ? null : [((-b - Math.sqrt(d)) / (2 * a)) * PX_Y, ((-b + Math.sqrt(d)) / (2 * a)) * PX_Y];
}

// ── Paint on the grass ──
/** The centre square is fifty metres as people say it, so it is the arc's own size. */
export const SQUARE = ARC / 2;
export const CIRCLE = 5;
export const INNER_CIRCLE = 1.6;
export const GOAL_SQUARE = { deep: 5.6, half: HALF_GOAL } as const;
/** The table end: where men run on and off, on the far wing. */
export const GATE = { x: CENTRE.x, half: 5.5, deep: 1.7 } as const;
/** The synthetic strip under the bounce, which is a cricket pitch from October. */
export const PITCH = { half: 6.4, wide: 1.15 } as const;

// ── Rings ──
export const FENCE = 4.1;
export const FENCE_H = 16;
export const NEAR_FENCE_H = 13;
/** The boundary track: a raked gravel path people walk laps of at three quarter time. */
export const TRACK_IN = FENCE + 0.45;
export const TRACK_OUT = TRACK_IN + 2.5;
/** Where people stand to lean on the fence. */
export const LEAN = FENCE + 0.75;

// ── The posts: two tall ones and a shorter one either side, at both ends. ──
export interface Post { x: number; y: number; tall: boolean; end: 'far' | 'near' }
export const POSTS: readonly Post[] = [0, LENGTH].flatMap((x) => [-1.5, -0.5, 0.5, 1.5].map((k) => ({
  x, y: CENTRE.y + k * POST_GAP, tall: Math.abs(k) < 1, end: x === 0 ? ('far' as const) : ('near' as const),
})));

// ── The grandstand, on the far wing. ──
export const STAND = { x0: 39, x1: 68, front: -6.5, rows: 6, deep: 1.45, rise: 7, base: 15, eave: 150, ridge: 172 } as const;
export const standBack = STAND.front - STAND.rows * STAND.deep;
/** The posts that hold the roof up stand on the second step. */
export const COLUMN_Y = STAND.front - STAND.deep * 1.04;
export const EAVE_Y = COLUMN_Y + 0.35;
export const COLUMNS = [0, 1, 2, 3, 4, 5, 6].map((i) => STAND.x0 + 0.25 + (i * (STAND.x1 - STAND.x0 - 0.5)) / 6);
export const RIDGE_Y = STAND.front - 5.9;
/** The gable over the middle. */
export const GABLE = { x0: 48.7, x1: 58.3, up: 27 } as const;
export const rowZ = (k: number): number => STAND.base + k * STAND.rise;
export const rowY = (k: number): number => STAND.front - k * STAND.deep;
/** Steps up between the benches. */
export const AISLES = [STAND.x0 + 9.6, STAND.x1 - 9.6] as const;
export const AISLE = 0.7;

// ── The scoreboard, between the grandstand and the rooms. ──
export const BOARD = { x: 71.2, y: -4.2, z: 14, w: 136, h: 62 } as const;

// ── The rooms, and what is out the front of them. ──
export const ROOMS = { x0: 86.5, x1: 101, y0: -7, y1: 0.8, h: 44, ridge: 18, verandah: 1.7 } as const;
export const SIZZLE = { x: 101.4, y: 9 } as const;

// ── The hill, on the flank between the far goals and the stand. ──
/** In turns round the oval, and metres out. */
export const HILL = { t0: 0.553, t1: 0.668, foot: TRACK_OUT + 0.2, steps: 4, deep: 1.65, rise: 6 } as const;
/** How high the bank is at a point, pixels: four soft ledges, tapering away at either end. */
export function hillZ(x: number, y: number): number {
  const t = (Math.atan2((y - CENTRE.y) / B, (x - CENTRE.x) / A) / (Math.PI * 2) + 1) % 1;
  const side = Math.min(t - HILL.t0, HILL.t1 - t) / 0.016;
  if (side <= 0) return 0;
  const s = (reach(x, y) - HILL.foot) / HILL.deep;
  if (s <= 0 || s > HILL.steps + 2) return 0;
  const k = Math.min(HILL.steps - 1, Math.floor(s));
  const f = Math.min(1, (s - k) / 0.45);
  const up = (k + f * f * (3 - 2 * f)) * HILL.rise;
  const taper = Math.min(1, side);
  return up * taper * taper * (3 - 2 * taper);
}

/** The canteen, between the hill and the stand. */
export const CANTEEN = { x0: 29.6, x1: 35.6, y0: -10, y1: -6.4, h: 30 } as const;

// ── Benches inside the fence, either side of the gate. ──
export const BENCHES = [
  { x0: 34.5, x1: 43, side: 'home' as const },
  { x0: 57, x1: 65.5, side: 'away' as const },
];
export const BENCH_BACK = -3.3;
export const BENCH_DEEP = 1.35;

// ── Lights ──
export interface Tower { x: number; y: number; h: number }
export const TOWERS: readonly Tower[] = [
  { ...rim(0.525, 15), h: 150 }, { x: 85.2, y: -8.6, h: 150 }, { ...rim(0.37, 24), h: 150 }, { ...rim(0.045, 27), h: 150 },
];
/** The middle of a bank of lamps, world pixels. */
export const lampAt = (t: Tower): { x: number; y: number } => ({ x: Math.round((t.x - t.y) * PX_X), y: Math.round((t.x + t.y) * PX_Y) - t.h - 7 });

// ── Out the back ──
/** The road into town, behind the grandstand. */
export const ROAD = { y0: -33, y1: -27.5 } as const;
/** In front of the rooms, where kids kick a footy when they are told not to, clear of the right hand end of the oval. */
export const KIDS = { a: { x: 104.5, y: 16.5 }, b: { x: 112, y: 23.5 }, dog: { x: 108.6, y: 17.6 } } as const;
/** The far goals' car park, in turns. */
export const FAR_PARK = { t0: 0.44, t1: 0.548, out: 13.5 } as const;
