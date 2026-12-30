// src/match/aussie/view/venue/signs.ts — what is painted round the ground: who paid for the fence, and what
// was hung on it overnight. Every business is invented, and every board is cut to fit its words, so none is
// ever clipped or squeezed. Pure.
import { mix, noise2, shade } from '../../../../art/pixel';
import type { ClubPaint } from '../contracts';
import { HAND_H, plain, signText, signWidth } from './signwriting';
import { readable, townOf } from './turf';

export interface Sign { text: string; bg: number; ink: number }

/** The committee sold these over the bar. */
export const SPONSORS: readonly Sign[] = [
  { text: 'NEARLY LEVEL FENCING', bg: 0xf4f1e6, ink: 0x2c6b4f },
  { text: "KEV'S LUKEWARM PIES", bg: 0xc8382f, ink: 0xfff3cf },
  { text: 'SIDEWAYS TOWING', bg: 0x20263a, ink: 0xffc93c },
  { text: 'DRIP & SONS PLUMBING', bg: 0x2f86ad, ink: 0xffffff },
  { text: 'YOUR AD HERE', bg: 0xf4f1e6, ink: 0x9a4038 },
];
/** The boards round the fence for this fixture, in the order you walk past them from behind the far goals. */
export function boards(home: ClubPaint, away: ClubPaint): Sign[] {
  const out = [...SPONSORS];
  out.splice(3, 0, { text: `CARN ${townOf(home.name)}`, bg: home.main, ink: readable(home.main, home.trim) });
  out.splice(5, 0, { text: `VISITORS: ${plain(away.short)}`, bg: away.main, ink: readable(away.main, away.trim) });
  return out;
}

/** On the bare pickets, in house paint. */
export const BEDSHEETS: readonly Sign[] = [
  { text: 'HI NAN', bg: 0xf3ead2, ink: 0xb23a3a },
  { text: 'BAAALL!', bg: 0xf6f1e2, ink: 0x23263a },
];

export const BOARD_H = 15;
const MARGIN = 6;
export interface Panel {
  text: string;
  w: number;
  h: number;
  /** Where the lettering starts and how wide it is: the test that none is clipped. */
  left: number;
  inked: number;
  /** A colour, or -1, from the top left. */
  at(x: number, y: number): number;
}

/** One board, as wide as its words. */
export function boardOf(s: Sign): Panel {
  const inked = signWidth(s.text, 'tall');
  const w = inked + MARGIN * 2;
  const art = new Int32Array(w * BOARD_H);
  for (let y = 0; y < BOARD_H; y++) {
    for (let x = 0; x < w; x++) {
      const rim = x === 0 || x === w - 1 || y === 0 || y === BOARD_H - 1;
      art[y * w + x] = rim ? shade(s.bg, 0.6) : y === 1 ? mix(s.bg, 0xffffff, 0.28) : y === BOARD_H - 2 ? shade(s.bg, 0.86) : s.bg;
    }
  }
  const top = (BOARD_H - HAND_H.tall) / 2;
  signText(s.text, (x, y) => { art[(y + top) * w + x + MARGIN] = s.ink; }, 'tall');
  return { text: s.text, w, h: BOARD_H, left: MARGIN, inked, at: (x, y) => art[y * w + x] ?? -1 };
}

/** A sheet with a slogan on it, sagging between two pegs. */
export function sheetOf(s: Sign, seed: number): Panel {
  const inked = signWidth(s.text, 'bold');
  const w = inked + 10;
  const h = 15;
  const art = new Int32Array(w * h).fill(-1);
  const sag = (x: number): number => Math.round(Math.sin((x / (w - 1)) * Math.PI) * 1.6);
  for (let x = 0; x < w; x++) {
    const fold = noise2((x / 5) | 0, seed, 9) < 0.28;
    for (let y = 0; y < 13; y++) art[(y + sag(x)) * w + x] = x === 0 || x === w - 1 || y === 12 ? shade(s.bg, 0.72) : fold ? shade(s.bg, 0.92) : s.bg;
  }
  signText(s.text, (x, y) => { art[(y + 3 + sag(x + 5)) * w + x + 5] = s.ink; }, 'bold');
  return { text: s.text, w, h, left: 5, inked, at: (x, y) => art[y * w + x] ?? -1 };
}
