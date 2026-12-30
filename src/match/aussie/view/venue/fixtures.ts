// src/match/aussie/view/venue/fixtures.ts — the club's own ironmongery: the light towers, the interchange
// benches either side of the gate, and the roller nobody has moved since the cricket. Pure.
import { shade } from '../../../../art/pixel';
import type { ClubPaint } from '../contracts';
import { LIT, type VenueCanvas } from './canvas';
import { BENCH_BACK, BENCH_DEEP, BENCHES, lampAt, TOWERS, type Tower } from './plan';
import type { ShadeMask } from './shadows';
import { plain, signText, signWidth } from './signwriting';
import { readable } from './turf';

const STEEL = [0xe3e8e6, 0xb6bfc1, 0x7d888d] as const;
export const BENCH_ROOF = 40;

export function fixtureShade(m: ShadeMask): void {
  for (const t of TOWERS) m.pole(t.x, t.y, t.h + 12, 4);
  for (const b of BENCHES) m.box(b.x0, BENCH_BACK, b.x1, BENCH_BACK + BENCH_DEEP, BENCH_ROOF);
  m.box(ROLLER.x - 0.2, ROLLER.y - 1.9, ROLLER.x + 0.6, ROLLER.y + 0.2, 14);
}

/** One steel pole with a rack of lamps on it, burning or not. */
export function paintTower(cv: VenueCanvas, t: Tower, on: boolean): void {
  const p = cv.at(t.x, t.y);
  const x = Math.round(p.x);
  const y = Math.round(p.y);
  // The concrete foot, then the pole, thinner as it climbs.
  cv.rect(x - 4, y - 5, 9, 6, 0xa9a596); cv.rect(x + 2, y - 5, 3, 6, 0x857f72);
  for (let z = 5; z < t.h; z++) {
    const w = z < t.h * 0.5 ? 4 : 3;
    for (let i = 0; i < w; i++) cv.set(x - 1 + i, y - z, STEEL[Math.min(2, Math.floor((i / w) * 3))]!);
    if (z > 14 && z % 7 === 0) cv.set(x - 2, y - z, STEEL[2]); // rungs
  }
  const l = lampAt(t);
  const cx = l.x - cv.ox;
  const cy = l.y - cv.oy;
  cv.rect(cx - 15, cy - 8, 31, 17, 0x4a525a);
  for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) {
    const lx = cx - 14 + i * 7 + (i > 1 ? 1 : 0);
    const ly = cy - 7 + j * 8;
    for (let b = 0; b < 7; b++) for (let a = 0; a < 6; a++) {
      const rim = (a === 0 || a === 5) && (b === 0 || b === 6);
      if (rim) continue;
      cv.set(lx + a, ly + b, on ? LIT | (a > 0 && a < 5 && b > 0 && b < 6 ? 0xffffff : 0xffeec2) : a + b < 4 ? 0xf4f8f8 : a + b < 8 ? 0xc3d2d8 : 0x93a5ae);
    }
  }
}

/** A tin roof on a timber box with a bench in it. The men on it belong to seats.ts. */
export function paintBench(cv: VenueCanvas, x0: number, x1: number, c: ClubPaint): void {
  const y0 = BENCH_BACK;
  const y1 = y0 + BENCH_DEEP;
  const dark = shade(c.main, 0.5);
  cv.wallX(y0, x0, x1, 0, BENCH_ROOF, (x) => (((x * 10) | 0) % 6 === 0 ? shade(dark, 0.8) : dark));
  cv.slab(x0, y0, x1, y1, 0.5, (x) => (((x * 10) | 0) % 5 === 0 ? 0x7c6448 : 0x9a7e5a));
  cv.box(x0 + 0.2, y0 + 0.1, x1 - 0.2, y0 + 0.65, 5, 8, 0xd9ad72, 0x9b7446, 0x7d5c38);
  // Water bottles in their crate, and a magnet board leaning on it.
  cv.box(x1 - 1.2, y1 - 0.5, x1 - 0.55, y1 - 0.15, 0, 5, 0xeef4f6, 0x2f6fb0, 0x24568a);
}
/** The end wall, the roof and its lettering: over the men sitting in it. */
export function paintBenchRoof(cv: VenueCanvas, x0: number, x1: number, c: ClubPaint): void {
  const y0 = BENCH_BACK;
  const y1 = y0 + BENCH_DEEP;
  cv.wallY(x1, y0, y1, 0, BENCH_ROOF, (y, up) => (up > BENCH_ROOF - 3 || y1 - y < 0.12 ? shade(c.trim, 0.72) : up > 14 && up < 32 ? 0x8fb4c2 : shade(c.main, 0.62)));
  cv.wallX(y1, x0, x0 + 0.14, 0, BENCH_ROOF, shade(c.trim, 0.95));
  cv.slab(x0 - 0.15, y0 - 0.1, x1 + 0.15, y1 + 0.1, BENCH_ROOF + 1, (x, y) => (((x * 10) | 0) % 4 === 0 ? shade(c.main, 0.86) : y - y0 < 0.1 ? shade(c.main, 1.15) : c.main));
  const text = plain(c.short);
  const w = signWidth(text, 'bold');
  const mid = (x0 + x1) / 2;
  const half = (w + 10) / 20;
  cv.wallX(y1 + 0.1, x0 - 0.15, x1 + 0.15, BENCH_ROOF - 9, BENCH_ROOF + 1, (x, up) => (up < 1 || up > 8 ? shade(c.trim, 0.72) : Math.abs(x - mid) < half ? c.main : c.trim));
  const p = cv.at(mid, y1 + 0.1, BENCH_ROOF);
  signText(text, (px, py) => cv.set(Math.round(p.x - w / 2) + px, Math.floor(p.y + (px - w / 2) / 2) + py + 1, readable(c.main, c.trim)), 'bold');
}

export const ROLLER = { x: 21.5, y: -9.5 } as const;
export function paintRoller(cv: VenueCanvas): void {
  const p = cv.at(ROLLER.x, ROLLER.y);
  const x = Math.round(p.x);
  const y = Math.round(p.y);
  // The drum, lying up and to the right, dark along its foot and rusty at the rim; then the end that faces us.
  for (let k = 0; k <= 22; k++) for (let j = -8; j <= 8; j++) {
    const half = Math.round(Math.sqrt(64.5 - j * j) * 0.55);
    const c = j === -8 || j === 8 ? 0x343a42 : j < -4 ? 0xb4bfbd : j < 1 ? 0x8f9b9b : j < 5 ? 0x717d80 : 0x535e64;
    for (let i = -half; i <= half; i++) cv.set(x + i + k, y - 8 + j - (k >> 1), k === 22 && i === half ? 0x343a42 : k % 11 === 10 && j > -8 && j < 8 ? shade(c, 0.82) : c);
  }
  for (let j = -8; j <= 8; j++) {
    const half = Math.round(Math.sqrt(64.5 - j * j) * 0.55);
    for (let i = -half; i <= half; i++) {
      const rim = Math.abs(j) === 8 || Math.abs(i) === half;
      cv.set(x + i, y - 8 + j, rim ? 0x343a42 : Math.abs(i) >= half - 1 || Math.abs(j) === 7 ? 0x9c6a48 : i === 0 || j === 0 ? 0x7f8a8c : 0x4a545b);
    }
  }
  // Its handle, a T nobody can lift.
  cv.buf.line(x, y - 9, x - 20, y - 3, 0xa9653c); cv.buf.line(x, y - 8, x - 20, y - 2, 0x6f3f26);
  cv.buf.line(x - 23, y - 5, x - 17, y - 1, 0xb06a3e); cv.buf.line(x - 23, y - 4, x - 17, y, 0x6f3f26);
}
