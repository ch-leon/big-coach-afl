// src/match/aussie/view/venue/light.ts — the light of the day, painted in once, so the phone never blends a
// light map over a moving match. A fine afternoon is already in the paint (look.ts, shadows.ts); dusk turns
// the towers on over the oval and lets the paddock go, and rain takes the shine off everything. Pure.
import type { PixelBuffer } from '../../../../art/pixel';
import type { Weather } from '../contracts';
import { PX_X, PX_Y } from '../project';
import type { VenueCanvas } from './canvas';
import { FENCE, reach } from './plan';

/** Channel multipliers: 1 leaves the paint alone. */
export type Tint = readonly [r: number, g: number, b: number];
export interface Grade {
  /** Under the lamps, between their pools, and out in the paddock. */
  pool: Tint;
  fill: Tint;
  edge: Tint;
  /** Metres past the fence over which it goes. */
  fall: number;
  /** How hard the lamps burn: 0 is off. */
  glow: number;
  lamp: number;
}
/** null: nothing to do. */
export const GRADES: Readonly<Record<Weather, Grade | null>> = {
  fine: null,
  dusk: { pool: [1.04, 1, 0.93], fill: [0.83, 0.8, 0.88], edge: [0.5, 0.44, 0.66], fall: 20, glow: 1, lamp: 0xfff0cc },
  rain: { pool: [0.96, 0.99, 1.02], fill: [0.85, 0.9, 0.97], edge: [0.7, 0.76, 0.86], fall: 26, glow: 0.62, lamp: 0xe8f2ff },
};

const smooth = (a: number, b: number, v: number): number => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** Where each rack is aimed, metres. */
const POOLS = [[22, 20], [78, 20], [22, 56], [78, 56], [50, 38]] as const;

export function lightAt(g: Grade, x: number, y: number): [number, number, number] {
  let lit = 0;
  for (const [px, py] of POOLS) {
    const dx = (x - px) / 31;
    const dy = (y - py) / 27;
    lit = Math.max(lit, 1 - smooth(0.02, 1, dx * dx + dy * dy));
  }
  const dark = smooth(-2, g.fall, reach(x, y) - FENCE);
  return [0, 1, 2].map((k) => (g.fill[k]! + (g.pool[k]! - g.fill[k]!) * lit) * (1 - dark) + g.edge[k]! * dark) as [number, number, number];
}

const CELL = 8;
/** Multiply some rows of a painted layer by the light: worked out every eight pixels and blended between. */
export function gradeLayer(cv: VenueCanvas, g: Grade, y0 = 0, y1 = cv.buf.h): void {
  const { buf, lit } = cv;
  const cw = Math.ceil(buf.w / CELL) + 1;
  const line = (j: number): Float32Array => {
    const row = new Float32Array(cw * 3);
    const b = (cv.oy + j * CELL) / PX_Y;
    for (let k = 0; k < cw; k++) {
      const a = (cv.ox + k * CELL) / PX_X;
      row.set(lightAt(g, (a + b) / 2, (b - a) / 2), k * 3);
    }
    return row;
  };
  const d = buf.data;
  let j = -1;
  let top: Float32Array = new Float32Array(0);
  let foot: Float32Array = top;
  const row = new Float32Array(cw * 3);
  for (let y = y0; y < Math.min(y1, buf.h); y++) {
    const cell = (y / CELL) | 0;
    if (cell !== j) { top = cell === j + 1 && foot.length ? foot : line(cell); foot = line(cell + 1); j = cell; }
    const t = (y % CELL) / CELL;
    for (let i = 0; i < row.length; i++) row[i] = top[i]! + (foot[i]! - top[i]!) * t;
    let i = y * buf.w * 4;
    for (let x = 0; x < buf.w; x++, i += 4) {
      if (!d[i + 3] || lit[i >> 2]) continue;
      const k = ((x / CELL) | 0) * 3;
      const f = (x % CELL) / CELL;
      d[i] = d[i]! * (row[k]! + (row[k + 3]! - row[k]!) * f);
      d[i + 1] = d[i + 1]! * (row[k + 1]! + (row[k + 4]! - row[k + 1]!) * f);
      d[i + 2] = d[i + 2]! * (row[k + 2]! + (row[k + 5]! - row[k + 2]!) * f);
    }
  }
}

/** A flat grade for whatever is placed at run time: the crowd, the cast, the posts. */
export function tintBuffer(buf: PixelBuffer, t: Tint): PixelBuffer {
  const d = buf.data;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    d[i] = d[i]! * t[0];
    d[i + 1] = d[i + 1]! * t[1];
    d[i + 2] = d[i + 2]! * t[2];
  }
  return buf;
}

/** Add light round a point, world pixels: a rack of lamps, a window. Only where there is something painted. */
export function glowAt(cv: VenueCanvas, wx: number, wy: number, rx: number, ry: number, color: number, strength: number): void {
  const { buf } = cv;
  const d = buf.data;
  const c = [(color >> 16) & 255, (color >> 8) & 255, color & 255];
  for (let y = Math.max(0, Math.floor(wy - cv.oy - ry)); y <= Math.min(buf.h - 1, Math.ceil(wy - cv.oy + ry)); y++) {
    for (let x = Math.max(0, Math.floor(wx - cv.ox - rx)); x <= Math.min(buf.w - 1, Math.ceil(wx - cv.ox + rx)); x++) {
      const i = (y * buf.w + x) * 4;
      if (!d[i + 3]) continue;
      const r = Math.hypot((x + 0.5 + cv.ox - wx) / rx, (y + 0.5 + cv.oy - wy) / ry);
      if (r >= 1) continue;
      const k = strength * (0.62 * (1 - r) ** 3 + 0.38 * (1 - r * r) ** 2);
      for (let q = 0; q < 3; q++) d[i + q] = d[i + q]! + c[q]! * k;
    }
  }
}
