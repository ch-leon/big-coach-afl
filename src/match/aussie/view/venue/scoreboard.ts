// src/match/aussie/view/venue/scoreboard.ts — the hand-operated board: tin numbers on hooks, goals, behinds
// and the total for each club, changed by whoever is twelve and has a sister in the seconds. It lags the
// umpire by the time it takes to find a nine. The face is a picture of its own, redrawn when it changes. Pure.
import { mix, noise2, PixelBuffer, shade } from '../../../../art/pixel';
import { points, type AussieEvent, type AussieSnapshot, type Line } from '../../snapshot';
import type { Side } from '../../ground';
import type { ClubPaint } from '../contracts';
import { toWorld } from '../project';
import type { VenueCanvas } from './canvas';
import { BOARD } from './plan';
import type { ShadeMask } from './shadows';
import { plain, signText, signWidth } from './signwriting';
import { letter } from './stand';
import { readable } from './turf';

const GREEN = 0x274a3c;
const DARK = 0x16302a;
const CREAM = 0xf3ecd2;
const TIMBER = 0x8a6240;

export interface BoardState {
  score: Record<Side, Line>;
  /** Whose plates are off their hooks, and which. */
  off: { side: Side; plate: 'goals' | 'behinds' } | null;
  /** What the strip along the top says. */
  strip: string;
}
/** Ticks before he hears about it, and until the new plate is up. */
const HEARS = 16;
const HANGS = 34;

const clock = (left: number): string => `${Math.floor(Math.max(0, left) / 60)}:${String(Math.floor(Math.max(0, left)) % 60).padStart(2, '0')}`;

/** What it says at this tick. `past`: the events so far, oldest first. */
export function boardState(s: AussieSnapshot, past: readonly AussieEvent[]): BoardState {
  const score = { home: { ...s.score.home }, away: { ...s.score.away } };
  let off: BoardState['off'] = null;
  for (let i = past.length - 1; i >= 0; i--) {
    const e = past[i]!;
    const age = s.tick - e.tick;
    if (age < 0) continue;
    if (age >= HANGS) break;
    if ((e.kind !== 'goal' && e.kind !== 'behind') || !e.side) continue;
    const plate = e.kind === 'goal' ? 'goals' : 'behinds';
    if (age < HEARS) score[e.side][plate] = Math.max(0, score[e.side][plate] - 1);
    else off = { side: e.side, plate };
  }
  const strip = s.finished || s.phase === 'over' ? 'FULL TIME' : s.clock ? `${s.clock.quarters > 1 ? `Q${s.clock.quarter}  ` : 'TO GO  '}${clock(s.clock.left)}` : s.passage ? `PASSAGE ${s.passage.n} OF ${s.passage.of}` : 'HOME OF THE HOT PIE';
  return { score, off, strip };
}
export const boardKey = (b: BoardState): string => `${b.score.home.goals}.${b.score.home.behinds}-${b.score.away.goals}.${b.score.away.behinds}-${b.off?.side ?? ''}${b.off?.plate ?? ''}-${b.strip}`;

/** The face is a sloping sheet: a pixel down for every two along. */
export const FACE = { w: BOARD.w, h: BOARD.h + BOARD.w / 2 } as const;
/** World position of its top left. */
export const faceAt = (): { x: number; y: number } => { const p = toWorld(BOARD.x, BOARD.y); return { x: Math.round(p.x), y: Math.round(p.y) - BOARD.z - BOARD.h }; };

const ROW = 20;
const TOP = 21;
/** Where the columns start and how wide they are, pixels. */
export const COLS = { name: 5, goals: { x: 37, w: 26 }, behinds: { x: 67, w: 26 }, total: { x: 97, w: 36 } } as const;

/** The biggest lettering a club's short name fits its place in. */
export function shortName(c: ClubPaint): { text: string; hand: 'tall' | 'thin' } {
  const room = COLS.goals.x - COLS.name - 4;
  for (let n = 4; n > 0; n--) {
    const text = plain(c.short).slice(0, n);
    if (signWidth(text, 'tall') <= room) return { text, hand: 'tall' };
    if (signWidth(text, 'thin') <= room) return { text, hand: 'thin' };
  }
  return { text: '', hand: 'thin' };
}

export function drawFace(b: BoardState, home: ClubPaint, away: ClubPaint): PixelBuffer {
  const out = new PixelBuffer(FACE.w, FACE.h);
  const flat = new Int32Array(BOARD.w * BOARD.h).fill(GREEN);
  const put = (x: number, y: number, c: number): void => { if (x >= 0 && y >= 0 && x < BOARD.w && y < BOARD.h) flat[y * BOARD.w + x] = c; };
  const rect = (x: number, y: number, w: number, h: number, c: number): void => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) put(x + i, y + j, c); };
  for (let y = 0; y < BOARD.h; y++) for (let x = 0; x < BOARD.w; x++) if (x % 23 === 0) put(x, y, shade(GREEN, 0.84)); else if (noise2(x, y >> 2, 811) < 0.05) put(x, y, shade(GREEN, 1.1));
  rect(0, 0, BOARD.w, 11, DARK);
  signText(b.strip, (x, y) => put(Math.round((BOARD.w - signWidth(b.strip, 'thin')) / 2) + x, 2 + y, 0xffd67a), 'thin');
  for (const [text, col] of [['G', COLS.goals], ['B', COLS.behinds], ['PTS', COLS.total]] as const) signText(text, (x, y) => put(Math.round(col.x + (col.w - signWidth(text, 'thin')) / 2) + x, 13 + y, CREAM), 'thin');
  (['home', 'away'] as const).forEach((side, r) => {
    const c = side === 'home' ? home : away;
    const y = TOP + r * ROW;
    rect(1, y, COLS.goals.x - 4, ROW - 2, c.main);
    rect(1, y + ROW - 4, COLS.goals.x - 4, 2, c.trim);
    const n = shortName(c);
    signText(n.text, (i, j) => put(COLS.name + i - 1, y + (n.hand === 'tall' ? 3 : 4) + j, readable(c.main, c.trim)), n.hand);
    const line = b.score[side];
    for (const [plate, value] of [['goals', line.goals], ['behinds', line.behinds], ['total', points(line)]] as const) {
      const col = COLS[plate];
      const gone = b.off?.side === side && (b.off.plate === plate || plate === 'total');
      rect(col.x, y, col.w, ROW - 2, DARK);
      for (const h of [6, col.w - 7]) rect(col.x + h, y, 1, 3, 0xb8c0b8);
      if (gone) continue;
      const total = plate === 'total';
      rect(col.x + 1, y + 1, col.w - 2, ROW - 4, total ? CREAM : 0x20232c);
      rect(col.x + 1, y + 1, col.w - 2, 1, total ? 0xffffff : 0x4b5160);
      const text = String(value);
      const w = signWidth(text, 'thin') * 2;
      signText(text, (i, j) => put(Math.round(col.x + (col.w - w) / 2) + i, y + 2 + j, total ? 0x1c1a2a : 0xfbfaf2), 'thin', 2);
    }
  });
  for (let x = 0; x < BOARD.w; x++) {
    const drop = x >> 1;
    for (let y = 0; y < BOARD.h; y++) out.set(x, y + drop, flat[y * BOARD.w + x]!);
  }
  return out;
}

/** The kid's ledge runs past the end of the face, so he is never in front of the score. */
export const LEDGE = BOARD.x + BOARD.w / 10 + 1.35;
export function boardShade(m: ShadeMask): void { m.box(BOARD.x, BOARD.y - 0.5, LEDGE, BOARD.y + 0.5, BOARD.z + BOARD.h, BOARD.z - 4); }

/** Its legs, its ledge, its little roof and who paid for it. */
export function paintBoard(cv: VenueCanvas, home: ClubPaint): void {
  const { x, y, z, h } = BOARD;
  const x1 = x + BOARD.w / 10;
  for (const at of [x + 0.4, x + 4.8, x + 9, x1 - 0.5]) cv.wallX(y - 0.2, at, at + 0.45, 0, z, (a, up) => (a < at + 0.25 ? shade(TIMBER, up < 3 ? 0.8 : 1.05) : shade(TIMBER, 0.68)));
  cv.line([x + 0.6, y - 0.2, 1], [x + 4.9, y - 0.2, z - 2], shade(TIMBER, 0.7));
  cv.line([x + 9.1, y - 0.2, z - 2], [x1 - 0.4, y - 0.2, 1], shade(TIMBER, 0.7));
  cv.box(x - 0.2, y - 0.9, x1 + 0.2, y, z, z + h, shade(GREEN, 0.9), DARK, shade(GREEN, 0.55));
  // The ledge, a rail at the end of it, and a ladder up.
  cv.box(x - 0.2, y, LEDGE, y + 0.75, z - 4, z - 1, (a) => (((a * 10) | 0) % 5 === 0 ? shade(TIMBER, 0.86) : mix(TIMBER, 0xffffff, 0.16)), shade(TIMBER, 0.9), shade(TIMBER, 0.6));
  for (let up = 0; up < z - 3; up++) for (const s of [0, 5]) { const p = cv.at(LEDGE - 0.9, y + 0.8); cv.set(p.x + s, p.y - up, 0xd8c39a); if (up % 3 === 1) cv.rect(p.x, p.y - up, 5, 1, 0xb99f74); }
  // A skillion over the top to keep the sun off the sums, lettered along its edge.
  cv.panel([x - 0.5, y + 0.55, z + h + 15], [x1 + 0.5, y + 0.55, z + h + 15], [x - 0.5, y - 1.1, z + h + 17], (u) => (((u * 146) | 0) % 4 === 0 ? 0xcfd9d5 : 0xaab8b4));
  const sign = 'NO PIES ON LADDER';
  cv.wallX(y + 0.55, x - 0.5, x1 + 0.5, z + h + 3, z + h + 16, (_a, up) => (up === 0 || up === 12 ? shade(home.trim, 0.68) : home.trim));
  letter(cv, sign, (x + x1) / 2, y + 0.55, z + h + 16, readable(home.trim, home.main), 'x');
}
