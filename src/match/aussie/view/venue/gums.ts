// src/match/aussie/view/venue/gums.ts — the trees: big old river gums with pale forked trunks, bark hanging
// off them in strips and thin olive crowns you can see the sky through, and the bottlebrush somebody's nan
// planted along the fence. Five pictures drawn once and stood about. Pure and seeded by position.
import { noise2, PixelBuffer } from '../../../../art/pixel';
import { valueNoise } from '../../../../art/match/iso3d';
import { LENGTH, WIDTH } from '../../ground';
import type { Rect } from '../layout';
import { toWorld } from '../project';
import { BOARD, CANTEEN, headroom, isNear, reach, ROOMS, STAND, standBack, TOWERS, TRACK_OUT } from './plan';

/** Deep shade to a leaf with the sun on it. */
const LEAF = [0x2b4437, 0x3c5b40, 0x56764a, 0x769355, 0x9cb268] as const;
const BARK = [0x7a6656, 0xa8937e, 0xd3c3ac, 0xf0e6d2] as const;
const PEEL = 0x8a6248;

export interface Tree { buf: PixelBuffer; fx: number; fy: number }

/** One gum, `tall` pixels: its foot at (fx, fy). */
export function drawGum(seed: number, tall: number): Tree {
  const w = Math.round(tall * 1.16);
  const h = tall + 10;
  const b = new PixelBuffer(w, h);
  const cx = Math.round(w * 0.5);
  const foot = h - 5;
  const rnd = (i: number, k: number): number => noise2(i, seed * 13 + k, 57);
  const limb = (x0: number, y0: number, x1: number, y1: number, r0: number, r1: number, bow: number): void => {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0)) * 1.4;
    for (let i = 0; i <= n; i++) {
      const k = i / n;
      const r = r0 + (r1 - r0) * k;
      const x = x0 + (x1 - x0) * k + Math.sin(k * Math.PI) * bow;
      const y = y0 + (y1 - y0) * k;
      const from = Math.round(x - r / 2);
      const wide = Math.max(1, Math.round(r));
      for (let q = 0; q < wide; q++) {
        const v = wide === 1 ? 0.45 : q / (wide - 1);
        const strip = wide > 3 && valueNoise(from + q + 40, y * 0.35, 3, seed + 5) > 0.72;
        b.set(from + q, y, strip ? PEEL : v < 0.3 ? BARK[3] : v < 0.62 ? BARK[2] : v < 0.85 ? BARK[1] : BARK[0]);
      }
    }
  };
  /** A clump of leaves: a flat top in the sun and ragged ends hanging under it. */
  const clump = (x0: number, y0: number, rx: number, ry: number, k: number): void => {
    for (let j = -ry - 2; j <= ry + 6; j++) {
      for (let i = -rx - 2; i <= rx + 2; i++) {
        const x = Math.round(x0 + i);
        const y = Math.round(y0 + j);
        const leaf = valueNoise(x + 9, y * 1.6, 3, seed + 81) - 0.5;
        const hang = j > 0 ? valueNoise(x, 4, 2.4, seed + k) * 7 : 0;
        const d = (i / rx) ** 2 + (j / (ry + hang)) ** 2;
        if (d > 0.92 + leaf * 0.95) continue;
        const v = 0.58 - (i / rx) * 0.17 - (j / ry) * 0.34 + leaf * 0.62;
        b.set(x, y, LEAF[v < 0.16 ? 0 : v < 0.38 ? 1 : v < 0.62 ? 2 : v < 0.86 ? 3 : 4]);
      }
    }
  };
  const lean = (rnd(1, 1) - 0.5) * tall * 0.16;
  const fork = foot - tall * (0.27 + rnd(2, 1) * 0.08);
  const arms = tall > 90 ? 5 : 3;
  const tips = Array.from({ length: arms }, (_, i) => {
    const a = -Math.PI / 2 + ((i + 0.5) / arms - 0.5) * 2.05 + (rnd(i, 2) - 0.5) * 0.35;
    const len = tall * (0.4 + rnd(i, 3) * 0.17);
    return { x: cx + lean + Math.cos(a) * len, y: Math.max(tall * 0.13, fork + Math.sin(a) * len), i };
  });
  const size = tall / 11;
  // Leaves behind the limbs, then the limbs, then the leaves in front, with gaps left between.
  for (const t of tips) clump(t.x + (rnd(t.i, 4) - 0.5) * 14, t.y + size * 0.9, size * 1.45, size * 0.72, t.i);
  limb(cx, foot, cx + lean, fork, tall / 14, tall / 19, (rnd(3, 1) - 0.5) * 5);
  limb(cx, foot, cx - tall / 30, foot - 1, 3, 1, 0);
  for (const t of tips) {
    limb(cx + lean, fork + 2, t.x, t.y, tall / 26, 1.2, (rnd(t.i, 5) - 0.5) * 13);
    limb((cx + lean + t.x) / 2, (fork + t.y) / 2, t.x + (rnd(t.i, 6) - 0.5) * 26, t.y + size * 0.7, 2.2, 1, 3);
  }
  for (const t of tips) {
    clump(t.x, t.y - size * 0.25, size * 1.6, size * 0.86, t.i + 9);
    clump(t.x + (rnd(t.i, 7) - 0.5) * size * 3.4, t.y - size * (0.4 + rnd(t.i, 8) * 0.8), size * 1.12, size * 0.62, t.i + 17);
  }
  return { buf: b, fx: cx, fy: foot };
}

/** A shrub in flower, red brushes on grey-green. */
export function drawBottlebrush(seed: number): Tree {
  const b = new PixelBuffer(36, 30);
  for (let y = 2; y < 27; y++) {
    for (let x = 1; x < 35; x++) {
      const leaf = valueNoise(x, y, 3, seed + 3) - 0.5;
      const d = ((x - 18) / 16) ** 2 + ((y - 15) / 12) ** 2;
      if (d > 0.9 + leaf * 0.8) continue;
      const v = 0.6 - (x - 18) / 60 - (y - 15) / 28 + leaf * 0.6;
      const flower = noise2(x >> 1, y >> 2, seed + 7) < 0.17 && v > 0.42;
      b.set(x, y, flower ? (v > 0.7 ? 0xe4574a : 0xb93636) : LEAF[v < 0.22 ? 0 : v < 0.45 ? 1 : v < 0.72 ? 2 : 3]);
    }
  }
  return { buf: b, fx: 18, fy: 26 };
}

let set: { big: Tree[]; small: Tree[]; brush: Tree[] } | null = null;
/** The five pictures, a brush or two, painted once. */
export const trees = () => (set ??= {
  big: [drawGum(3, 126), drawGum(8, 138), drawGum(14, 116)], small: [drawGum(21, 78), drawGum(27, 88)], brush: [drawBottlebrush(1), drawBottlebrush(2)],
});

export interface Stood { tree: Tree; x: number; y: number }

const inBox = (x: number, y: number, x0: number, y0: number, x1: number, y1: number, pad: number): boolean => x > x0 - pad && x < x1 + pad && y > y0 - pad && y < y1 + pad;

/** Is a spot clear of everything people built, and of the view of the play? */
function clear(x: number, y: number, tall: number): boolean {
  if (inBox(x, y, 0, 0, LENGTH, WIDTH, 0)) return false;
  const out = reach(x, y);
  if (isNear(x, y)) {
    if (out < 21 || headroom(x, y) < tall + 24) return false;
  } else if (out < TRACK_OUT + 6) return false;
  // Nothing in front of the grandstand's back, the board's face or the rooms.
  if (inBox(x, y, STAND.x0, standBack, STAND.x1, STAND.front, 3.4) || inBox(x, y, BOARD.x - 2, BOARD.y - 5, BOARD.x + 15, BOARD.y + 7, 1)) return false;
  if (inBox(x, y, ROOMS.x0, ROOMS.y0, ROOMS.x1 + 14, 34, 2.4) || inBox(x, y, CANTEEN.x0, CANTEEN.y0, CANTEEN.x1, CANTEEN.y1 + 6, 4)) return false;
  if (TOWERS.some((t) => Math.hypot(t.x - x, t.y - y) < 4)) return false;
  return true;
}

/** Every tree at the ground, back to front, for a site that has already taken `kept` for itself. */
export function groves(ground: Rect, kept: (x: number, y: number) => boolean): Stood[] {
  const { big, small } = trees();
  const out: Stood[] = [];
  const STEP = 6.2;
  for (let j = -14; j < 24; j++) {
    for (let i = -10; i < 26; i++) {
      const x = (i + (noise2(i, j, 211) - 0.5) * 0.8) * STEP;
      const y = (j + (noise2(i, j, 223) - 0.5) * 0.8) * STEP;
      const p = toWorld(x, y);
      if (p.x < ground.x - 40 || p.x > ground.x + ground.w + 40 || p.y < ground.y || p.y > ground.y + ground.h + 120) continue;
      const thick = (valueNoise(i + 50, j + 50, 3, 227) - 0.42) * 2.6;
      if (noise2(i, j, 229) > thick || kept(x, y)) continue;
      const k = noise2(i, j, 233);
      const tree = k < 0.34 ? small[Math.floor(k * 5.8)]! : big[Math.floor(noise2(i, j, 239) * big.length)]!;
      if (clear(x, y, tree.buf.h)) out.push({ tree, x, y });
    }
  }
  return out.sort((a, b) => a.x + a.y - b.x - b.y);
}
