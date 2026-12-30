// src/match/aussie/view/edge.ts — a man worth knowing about who is out of the picture: a chip with his
// number on it at the edge of the glass, and a nub on it pointing his way. The camera never pulls out,
// so this is how a kick to somebody out of sight still says who. Pure: where it goes, and its paint.
import { PixelBuffer } from '../../../art/pixel';
import { corners, insideRect, toScreen, type AussieLayout, type Point, type Rect } from './layout';

/** How far round a circle of `n` a direction is, from the right and clockwise. */
export const turnOf = (d: Point, n: number): number => ((Math.round((Math.atan2(d.y, d.x) / (2 * Math.PI)) * n) % n) + n) % n;
export const CHIP_TURNS = 16;
/** Half the chip and its nub, CSS px, the air it keeps from the edge, and how far inside the edge still counts as in the picture. */
const ROOM = { half: 22, air: 4, seen: 6 } as const;

export interface EdgeChip {
  /** Its middle, CSS px on the page. */
  x: number;
  y: number;
  /** Which way he is, in sixteenths of a turn. */
  turn: number;
}

/**
 * Where the chip for a man at `at` (world px) goes, or null when he can be seen. On the edge of the clear
 * part of the glass, along the line to him, and slid clear of whatever has the corner.
 */
export function edgeChip(l: AussieLayout, window: Rect, at: Point, cover = 0): EdgeChip | null {
  const cam = { x: window.x + window.w / 2, y: window.y + window.h / 2 };
  const p = toScreen(l, cam, at, l.view.w / window.w - 1);
  const c: Rect = { ...l.clear, h: Math.max(1, l.clear.h - cover) };
  if (insideRect(c, p, ROOM.seen)) return null;
  const mid = { x: c.x + c.w / 2, y: c.y + c.h / 2 };
  const halfW = Math.max(1, c.w / 2 - ROOM.half - ROOM.air);
  const halfH = Math.max(1, c.h / 2 - ROOM.half - ROOM.air);
  const d = { x: p.x - mid.x, y: p.y - mid.y };
  const k = 1 / Math.max(Math.abs(d.x) / halfW, Math.abs(d.y) / halfH, 1e-6);
  const on = { x: mid.x + d.x * k, y: mid.y + d.y * k };
  const inX = (v: number): number => Math.max(mid.x - halfW, Math.min(mid.x + halfW, v));
  const inY = (v: number): number => Math.max(mid.y - halfH, Math.min(mid.y + halfH, v));
  const boxes = corners(l);
  const gap = ROOM.half + 2;
  const free = (q: Point): boolean => boxes.every((b) => q.x <= b.x - gap || q.x >= b.x + b.w + gap || q.y <= b.y - gap || q.y >= b.y + b.h + gap);
  // Along the edge past the corner, or in from it, whichever is nearer.
  const spots = [on, ...boxes.flatMap((b) => [
    { x: inX(b.x - gap), y: on.y }, { x: inX(b.x + b.w + gap), y: on.y }, { x: on.x, y: inY(b.y - gap) }, { x: on.x, y: inY(b.y + b.h + gap) },
  ])].filter(free);
  const best = spots.reduce<Point | null>((a, b) => (a && Math.hypot(a.x - on.x, a.y - on.y) <= Math.hypot(b.x - on.x, b.y - on.y) ? a : b), null) ?? on;
  return { ...best, turn: turnOf({ x: p.x - best.x, y: p.y - best.y }, CHIP_TURNS) };
}

const DIGITS = [
  '01110100011001110101110011000101110', '00100011000010000100001000010001110', '01110100010000100010001000100011111', '11111000100010000010000011000101110', '00010001100101010010111110001000010',
  '11111100001111000001000011000101110', '00110010001000011110100011000101110', '11111000010001000100010000100001000', '01110100011000101110100011000101110', '01110100011000101111000010001001100',
];

/** The chip for one man, one texel to a canvas pixel: `unit` canvas px to a dot of the number, so it is as big as print on any screen. */
export function paintChip(num: number, turn: number, unit: number, paint: { main: number; ink: number }): PixelBuffer {
  const r = 8.4 * unit;
  const size = Math.ceil(2 * (r + 4.4 * unit));
  const b = new PixelBuffer(size, size);
  const mid = size / 2;
  const a = (turn / CHIP_TURNS) * 2 * Math.PI;
  const way = { x: Math.cos(a), y: Math.sin(a) };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = x + 0.5 - mid;
    const dy = y + 0.5 - mid;
    // How far inside the disc, and inside the nub on its rim.
    const along = dx * way.x + dy * way.y;
    const off = Math.abs(dy * way.x - dx * way.y);
    const nub = along > r * 0.6 ? (r + 4 * unit - along - off) * 0.71 : -9;
    const disc = r - Math.hypot(dx, dy);
    const deep = Math.max(disc, nub);
    if (deep < 0) continue;
    b.set(x, y, deep < 0.55 * unit ? 0x14202a : disc < 1.5 * unit ? 0xffffff : paint.main, deep < 0.55 * unit ? 0.85 : 1);
  }
  const text = String(num);
  const w = (text.length * 6 - 1) * unit;
  [...text].forEach((c, i) => {
    const dots = DIGITS[Number(c)]!;
    for (let j = 0; j < 35; j++) if (dots[j] === '1') b.fillRect(Math.round(mid - w / 2) + (i * 6 + (j % 5)) * unit, Math.round(mid - 3.5 * unit) + Math.floor(j / 5) * unit, unit, unit, paint.ink);
  });
  return b;
}
/** Canvas px to a dot of the number: seven of them stand at least 13 CSS px tall. */
export const chipUnit = (density: number): number => Math.max(1, Math.ceil((13 * density) / 7));
