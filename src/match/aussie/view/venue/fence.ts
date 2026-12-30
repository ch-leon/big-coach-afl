// src/match/aussie/view/venue/fence.ts — white pickets all the way round, walked by their own length: the
// boards face in from the far half, and the near half shows its back. Pure.
import { shade } from '../../../../art/pixel';
import type { ClubPaint } from '../contracts';
import { toWorld } from '../project';
import type { VenueCanvas } from './canvas';
import { BENCH_BACK, BENCHES, FENCE, FENCE_H, isNear, NEAR_FENCE_H, rim } from './plan';
import { BOARD_H, boardOf, boards, BEDSHEETS, sheetOf, type Panel } from './signs';
import { signText } from './signwriting';

const WHITE = [0xffffff, 0xf3f1e8, 0xcdd0ca] as const;
const RAIL = 0xb4bab6;
const PLY = 0xb58d5e;

/** A step along the fence as the camera sees it: a pixel column, the row of its foot, and how far round we are in pixels. */
interface Step { wx: number; base: number; s: number }

/** The run on one side of the ground, left to right. */
export function walk(near: boolean): Step[] {
  const out: Step[] = [];
  const N = 16000;
  // Both halves meet at the far left and far right of the picture.
  let from = 0;
  while (isNear(rim(from / N, FENCE).x, rim(from / N, FENCE).y) === near) from++;
  while (isNear(rim(from / N, FENCE).x, rim(from / N, FENCE).y) !== near) from++;
  const run: { x: number; y: number }[] = [];
  for (let i = from; i < from + N; i++) {
    const p = rim(i / N, FENCE);
    if (isNear(p.x, p.y) !== near) break;
    run.push(p);
  }
  if (near) run.reverse();
  let s = 0;
  for (const p of run) {
    const w = toWorld(p.x, p.y);
    const wx = Math.floor(w.x);
    const base = Math.floor(w.y);
    const last = out[out.length - 1];
    if (last && last.wx === wx && last.base === base) continue;
    if (last) s += Math.max(Math.abs(wx - last.wx), Math.abs(base - last.base));
    out.push({ wx, base, s });
  }
  return out;
}

/** Pickets four pixels apart, their tops cut to a point, on two rails. -1 is the gap you watch through. */
function picket(s: number, up: number, h: number): number {
  const k = s & 3;
  if (k === 3) return up === 4 || up === h - 6 ? RAIL : -1;
  if (up >= h - (k === 1 ? 0 : 1)) return -1;
  return up < 2 ? shade(WHITE[k]!, 0.8) : WHITE[k]!;
}

/** Where each board went: its first column, world px, and its art. */
export interface Hung { panel: Panel; at: number }

/** The row of the fence's foot in every column of a run. */
export function feet(run: readonly Step[]): Map<number, number> {
  const out = new Map<number, number>();
  for (const { wx, base } of run) if (!out.has(wx)) out.set(wx, base);
  return out;
}

/** Boards in pairs, then a stretch of pickets, wherever the fence is square enough to the camera to read. */
export function hang(foot: ReadonlyMap<number, number>, home: ClubPaint, away: ClubPaint): Hung[] {
  const out: Hung[] = [];
  const signs = boards(home, away).map(boardOf);
  const sheets = BEDSHEETS.map((b, i) => sheetOf(b, i + 3));
  const end = Math.max(...foot.keys());
  let col = Math.min(...foot.keys());
  const fits = (w: number): boolean => {
    for (let i = col; i < col + w; i += 8) {
      const [a, b] = [foot.get(i), foot.get(Math.min(col + w, i + 8))];
      if (a === undefined || b === undefined || Math.abs(b - a) > (col > 600 ? 8 : 5)) return false;
    }
    // Nothing is hung behind the benches.
    return NO_BOARDS.every(([from, to]) => col + w < from || col > to);
  };
  for (let n = 0; col < end && signs.length;) {
    // The next one along, or whichever is short enough for the space.
    const i = signs.findIndex((s) => fits(s.w));
    if (i < 0) { col += 4; continue; }
    const panel = signs.splice(i, 1)[0]!;
    out.push({ panel, at: col });
    col += panel.w + 3;
    if (++n % 2) continue;
    // The linen goes on the bare stretch.
    const sheet = sheets[n / 2 - 1];
    if (sheet && fits(sheet.w + 14)) { out.push({ panel: sheet, at: col + 8 }); col += sheet.w + 18; } else col += 30;
  }
  return out;
}
/** World columns the benches stand in front of. */
const NO_BOARDS = BENCHES.map((b) => [toWorld(b.x0, BENCH_BACK).x - 24, toWorld(b.x1, BENCH_BACK).x + 6] as const);

export function paintFence(cv: VenueCanvas, home: ClubPaint, away: ClubPaint, near: boolean): void {
  const run = walk(near);
  const h = near ? NEAR_FENCE_H : FENCE_H;
  for (const { wx, base, s } of run) {
    for (let up = 0; up < h; up++) {
      const c = picket(s, up, h);
      if (c >= 0) cv.set(wx - cv.ox, base - up - cv.oy, near ? shade(c, 0.9) : c);
    }
  }
  if (near) { backs(cv, run); return; }
  const foot = feet(run);
  for (const { panel, at } of hang(foot, home, away)) {
    const board = panel.h === BOARD_H && panel.at(0, 0) >= 0;
    for (let i = 0; i < panel.w; i++) {
      const wx = at + i;
      const base = foot.get(wx)!;
      for (let j = 0; j < panel.h; j++) {
        const c = panel.at(i, j);
        if (c >= 0) cv.set(wx - cv.ox, base - (board ? BOARD_H : FENCE_H - 1) + j - cv.oy, c);
      }
    }
  }
}

/** The near half is the back of somebody's advertising: bare ply, two battens and one helpful label. */
function backs(cv: VenueCanvas, run: readonly Step[]): void {
  const H = 11;
  const foot = feet(run);
  const [first, last] = [run[0]!.wx, run[run.length - 1]!.wx];
  for (const [share, w, label] of [[0.2, 74, ''], [0.42, 88, 'BACK OF SIGN'], [0.62, 70, ''], [0.8, 80, 'WET PAINT']] as const) {
    const from = Math.floor(first + (last - first) * share);
    const art = new Int32Array(w * H).fill(PLY);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < w; x++) {
        const rim = y === 0 || y === H - 1 || x === 0 || x === w - 1;
        art[y * w + x] = rim ? shade(PLY, 0.72) : x % 34 > 30 ? shade(PLY, 0.84) : (x * 7 + y * 3) % 23 === 0 ? shade(PLY, 0.93) : PLY;
      }
    }
    if (label) signText(label, (x, y) => { art[(y + 2) * w + x + 6] = 0x4a3428; }, 'thin');
    for (let i = 0; i < w; i++) {
      for (let j = 0; j < H; j++) cv.set(from + i - cv.ox, foot.get(from + i)! - H + j - cv.oy, art[j * w + i]!);
    }
  }
}
