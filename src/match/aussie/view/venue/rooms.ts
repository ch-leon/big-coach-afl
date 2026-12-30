// src/match/aussie/view/venue/rooms.ts — the clubrooms with their verandah and the bar window, the canteen,
// the sausage sizzle on the grass out the front, and last week's guernseys on the line. Pure.
import { mix, noise2, shade } from '../../../../art/pixel';
import type { ClubPaint } from '../contracts';
import { LIT, type VenueCanvas } from './canvas';
import { CANTEEN, ROOMS, SIZZLE } from './plan';
import type { ShadeMask } from './shadows';
import { signText, signWidth } from './signwriting';
import { brick, letter, tin } from './stand';
import { readable, townOf } from './turf';

const BOARD = 0xf0e4c6;
const TRIMWORK = 0xfbf7ea;
const TIN = 0xa9b8b4;
const WARM = 0xffd58a;
const DECK = 0xa8875f;

const R = ROOMS;
/** The verandah's front edge, and how high its roof is there. */
export const VERANDAH_Y = R.y1 + R.verandah;
const VERANDAH_Z = 35;
const RIDGE_Y = (R.y0 + R.y1) / 2;
/** The bar's window, metres along the front. */
export const BAR = { x0: 91.4, x1: 95.6 } as const;

export function roomsShade(m: ShadeMask): void {
  m.box(R.x0, R.y0, R.x1, VERANDAH_Y, R.h);
  m.box(R.x0, RIDGE_Y, R.x1, RIDGE_Y, R.h + R.ridge);
  m.box(CANTEEN.x0, CANTEEN.y0, CANTEEN.x1, CANTEEN.y1, CANTEEN.h + 6);
  m.box(SIZZLE.x - 1.4, SIZZLE.y - 0.5, SIZZLE.x + 2.6, SIZZLE.y + 0.4, 11);
}

const weatherboard = (up: number): number => (up % 5 === 0 ? shade(BOARD, 0.82) : BOARD);

export function paintRooms(cv: VenueCanvas, home: ClubPaint): void {
  const w = R.x1 - R.x0;
  // The front wall: change rooms either end, the bar in the middle with somebody behind it.
  cv.wallX(R.y1, R.x0, R.x1, 0, R.h, (x, up) => {
    const at = x - R.x0;
    if (up < 6) return brick(x, up);
    for (const door of [1.1, w - 2.2]) {
      if (at > door && at < door + 1.1 && up < 25) return up > 23 || at < door + 0.1 || at > door + 1 ? TRIMWORK : Math.abs(at - door - 0.85) < 0.07 && Math.abs(up - 14) < 1.5 ? 0xe8c14c : home.main;
    }
    if (x > BAR.x0 && x < BAR.x1 && up > 12 && up < 27) {
      if (up < 14) return 0x7a4f33;
      const u = x - BAR.x0;
      if (u < 0.12 || u > BAR.x1 - BAR.x0 - 0.12 || up > 25) return TRIMWORK;
      // Shelves of bottles, a row of taps, and Shaz.
      if (Math.abs(u - 2.6) < 0.45) { if (up < 21) return Math.abs(u - 2.6) < 0.4 ? home.trim : LIT | 0xe9b35c; if (up < 25.5 && Math.abs(u - 2.6) < 0.32) return up > 23 ? 0x6b3f28 : 0xd59a68; }
      if (up < 17 && ((u * 10) | 0) % 6 === 2 && u < 2) return CHROME;
      if (up === 19) return 0x8b5e3c;
      if (up > 19 && up < 23 && u > 3.1) return [LIT | 0x9fd0a0, LIT | 0xf2efe0, LIT | 0xd98a4a][((u * 7) | 0) % 3]!;
      return LIT | (up > 22 ? 0xffe6ad : WARM);
    }
    for (const win of [3.3, w - 4.4]) {
      if (at > win && at < win + 1.2 && up > 13 && up < 24) return up < 14.5 || up > 22 || at < win + 0.1 || at > win + 1.1 || Math.abs(at - win - 0.6) < 0.06 ? TRIMWORK : (at * 10 + up) % 9 < 2 ? 0x8fb8c8 : 0x3c5a68;
    }
    return weatherboard(up);
  });
  // The end wall, in shade, up into the gable.
  const deep = R.y1 - R.y0;
  cv.wallY(R.x1, R.y0, R.y1, 0, R.h + R.ridge, (y, up) => {
    const top = R.h + R.ridge * (1 - Math.abs(y - RIDGE_Y) / (deep / 2)) - 1;
    if (up > top) return -1;
    if (up < 6) return shade(brick(y + 30, up), 0.66);
    const at = R.y1 - y;
    if (at > 2.6 && at < 5 && up > 13 && up < 24) return up < 15 || up > 22 || Math.abs((at - 2.6) % 0.8) < 0.07 ? shade(TRIMWORK, 0.72) : 0x2f4650;
    return shade(weatherboard(up), 0.68);
  });
  cv.panel([R.x0 - 0.4, R.y1 + 0.3, R.h - 1], [R.x1 + 0.4, R.y1 + 0.3, R.h - 1], [R.x0 - 0.4, RIDGE_Y, R.h + R.ridge], (u, v) => tin(u, v, (w + 0.8) * 10, TIN, 3));
  cv.poly([[R.x1 + 0.4, RIDGE_Y, R.h + R.ridge], [R.x1 + 0.4, R.y1 + 0.3, R.h - 1], [R.x1 + 0.4, R.y1 + 0.3, R.h - 4], [R.x1 + 0.4, RIDGE_Y, R.h + R.ridge - 3]], shade(home.main, 0.7));
  // The name, on the roof, where the planes can see it.
  const p = cv.at(R.x0 + 7.4, (R.y1 + 0.3 + RIDGE_Y) / 2, R.h + R.ridge / 2);
  const name = `${townOf(home.name)} F.N.C.`;
  const nw = signWidth(name, 'tall');
  signText(name, (x, y) => cv.set(Math.round(p.x - nw / 2) + x, Math.floor(p.y + (x - nw / 2) / 2) + y - 5, readable(TIN, home.trim)), 'tall');
  // A flue, for the deep fryer.
  const f = cv.at(R.x0 + 3.6, RIDGE_Y, R.h + R.ridge);
  cv.rect(f.x, f.y - 9, 4, 11, 0x7f8b8a); cv.rect(f.x, f.y - 9, 1, 11, 0xc3cdca); cv.rect(f.x - 1, f.y - 11, 6, 2, 0x5b6563);
  // The deck under the verandah, boards running out.
  cv.slab(R.x0, R.y1, R.x1, VERANDAH_Y, 2, (x) => (((x * 10) | 0) % 5 === 0 ? shade(DECK, 0.78) : DECK));
  cv.wallX(VERANDAH_Y, R.x0, R.x1, 0, 2, shade(DECK, 0.6));
}

const CHROME = 0xd9e0e2;
const POSTS = [0.15, 0.25, 0.4, 0.6, 0.75, 0.85].map((k) => R.x0 + 0.3 + ((k - 0.15) / 0.7) * (R.x1 - R.x0 - 0.6));

/** The verandah's posts and roof, over whoever is having a quiet one under it. */
export function paintVerandah(cv: VenueCanvas, home: ClubPaint): void {
  for (const x of POSTS) cv.wallX(VERANDAH_Y - 0.1, x - 0.1, x + 0.1, 2, VERANDAH_Z, (at) => (at < x ? TRIMWORK : shade(TRIMWORK, 0.72)));
  const long = (R.x1 - R.x0 + 0.6) * 10;
  cv.panel([R.x0 - 0.3, VERANDAH_Y + 0.15, VERANDAH_Z], [R.x1 + 0.3, VERANDAH_Y + 0.15, VERANDAH_Z], [R.x0 - 0.3, R.y1, R.h - 3], (u, v) => {
    // Striped like a proper one: colours, cream, colours.
    const c = tin(u, v, long, Math.floor(u * 15) & 1 ? mix(TRIMWORK, 0xd8cda8, 0.4) : home.main, 5);
    return v < 0.06 ? shade(c, 0.8) : c;
  });
  cv.wallX(VERANDAH_Y + 0.15, R.x0 - 0.3, R.x1 + 0.3, VERANDAH_Z - 4, VERANDAH_Z, (x, up) => (up === 0 && ((x * 10) | 0) % 4 < 2 ? -1 : TRIMWORK));
  // Stood up on the edge, over the window it belongs to.
  const mid = (BAR.x0 + BAR.x1) / 2;
  const q = cv.at(mid, VERANDAH_Y + 0.2, VERANDAH_Z + 1);
  const w = signWidth('BAR', 'tall');
  for (let i = -6; i < w + 6; i++) for (let j = -1; j < 14; j++) {
    const edge = i === -6 || i === w + 5 || j === -1 || j === 13;
    cv.set(Math.round(q.x - w / 2) + i, Math.floor(q.y + (i - w / 2) / 2) + j - 16, edge ? shade(home.trim, 0.6) : home.trim);
  }
  signText('BAR', (x, y) => cv.set(Math.round(q.x - w / 2) + x, Math.floor(q.y + (x - w / 2) / 2) + y - 14, LIT | readable(home.trim, home.main)), 'tall');
}

export function paintCanteen(cv: VenueCanvas, home: ClubPaint): void {
  const { x0, x1, y0, y1, h } = CANTEEN;
  cv.box(x0, y0, x1, y1, 0, h, TIN, (x, up) => {
    const at = x - x0;
    if (up < 3) return shade(BOARD, 0.6);
    if (at > 0.7 && at < 4.2 && up > 9 && up < 22) {
      if (up < 11) return 0x9a6a42;
      // The pie warmer, the urn, and Darl.
      if (at > 1 && at < 1.9 && up < 19) return up === 15 ? 0x9aa2a8 : LIT | (((at * 10) | 0) % 3 ? 0xf2b04e : 0xfff0b8);
      if (Math.abs(at - 2.7) < 0.42 && up < 17) return home.main;
      if (Math.abs(at - 2.7) < 0.3 && up < 21) return up > 19 ? 0x9a9690 : 0xf3c9a0;
      if (at > 3.4 && at < 3.9 && up < 17) return CHROME;
      return LIT | WARM;
    }
    return up % 5 === 0 ? shade(0xd9e4da, 0.84) : 0xd9e4da;
  }, (_y, up) => (up % 5 === 0 ? shade(0xd9e4da, 0.56) : shade(0xd9e4da, 0.68)));
  // The menu beside the hatch. Hot is a matter of opinion.
  const m = cv.at(x0 + 4.35, y1, 26);
  for (let i = 0; i < 13; i++) for (let j = 0; j < 17; j++) cv.set(m.x + i, Math.floor(m.y + i / 2) + j, i === 0 || i === 12 || j === 0 || j === 16 ? 0x7a5a3c : (j % 3 === 0 && i > 1 && i < 10 - (j % 5)) ? 0xe9eee8 : 0x26352f);
  // A skillion roof tipped back, and the sign standing on the front of it.
  cv.panel([x0 - 0.3, y1 + 0.3, h - 1], [x1 + 0.3, y1 + 0.3, h - 1], [x0 - 0.3, y0, h + 9], (u, v) => tin(u, v, (x1 - x0 + 0.6) * 10, TIN, 11));
}

/** Its awning and its sign, over the queue. */
export function paintAwning(cv: VenueCanvas, home: ClubPaint): void {
  const { x0, x1, y1, h } = CANTEEN;
  const stripe = (u: number): number => (Math.floor(u * 9) & 1 ? TRIMWORK : home.main);
  cv.panel([x0 + 0.5, y1 + 1.25, 21], [x0 + 4.5, y1 + 1.25, 21], [x0 + 0.5, y1, 26], (u) => stripe(u));
  cv.wallX(y1 + 1.25, x0 + 0.5, x0 + 4.5, 17, 21, (x, up) => (up === 0 && ((x * 10) | 0) % 4 < 2 ? -1 : shade(stripe((x - x0 - 0.5) / 4), 0.86)));
  const mid = (x0 + x1) / 2;
  const w = signWidth('CANTEEN', 'tall');
  const half = (w / 2 + 3) / 10;
  cv.wallX(y1 + 0.35, mid - half, mid + half, h - 2, h + 13, (_x, up) => (up === 0 || up === 14 ? 0x8f2d28 : up === 13 ? 0xe67a68 : 0xc8382f));
  letter(cv, 'CANTEEN', mid, y1 + 0.35, h + 12, 0xfff3cf, 'x');
}

/** A hotplate, a trestle with the bread on it, and the rules. */
export function paintSizzle(cv: VenueCanvas, home: ClubPaint): void {
  const { x, y } = SIZZLE;
  // The barbecue: a gas bottle under it and a row of snags on top.
  cv.box(x - 1.4, y - 0.45, x + 0.2, y + 0.35, 7, 11, (px, py) => (((px * 10) | 0) % 3 === 0 && Math.abs(py - y) < 0.3 ? (noise2((px * 10) | 0, 3, 8) < 0.7 ? 0xb5633a : 0x8f4a2b) : 0x33363d), 0x4a4e57, 0x2f3239);
  for (const at of [x - 1.35, x + 0.1]) cv.wallX(y + 0.35, at, at + 0.1, 0, 7, 0x5b6068);
  cv.box(x - 0.9, y - 0.2, x - 0.5, y + 0.2, 0, 6, 0xf3f1e8, 0xe8e6dc, 0xb7b7b0);
  // The trestle: a cloth in the colours, a loaf, a tub of onions and the sauce.
  cv.box(x + 0.7, y - 0.45, x + 2.6, y + 0.35, 0, 11, TRIMWORK, (at, up) => (up < 2 ? -1 : ((at * 10) | 0) % 6 < 3 ? home.main : TRIMWORK), shade(home.main, 0.7));
  cv.box(x + 0.85, y - 0.3, x + 1.45, y, 11, 15, 0xf7e7c2, 0xdcae6a, 0xb98a4c);
  cv.box(x + 1.6, y - 0.25, x + 1.95, y + 0.05, 11, 14, 0xf0dcae, 0xc9d2d6, 0x9aa5aa);
  const s = cv.at(x + 2.3, y - 0.1, 11);
  cv.rect(s.x, s.y - 6, 2, 6, 0xc8301f); cv.rect(s.x, s.y - 7, 1, 1, 0xf3f1e8); cv.rect(s.x + 3, s.y - 5, 2, 6, 0xe6b422);
}

/** The board out the front settles the argument. */
export const SIZZLE_SIGN = ['SNAGS $3', 'ONION UNDER'] as const;
export function paintSizzleSign(cv: VenueCanvas): void {
  const w = Math.max(...SIZZLE_SIGN.map((t) => signWidth(t, 'thin'))) + 8;
  const p = cv.at(SIZZLE.x - 1.7, SIZZLE.y + 2.5);
  const left = Math.round(p.x - w / 2);
  const top = Math.round(p.y) - 27;
  for (const i of [4, w - 6]) cv.rect(left + i, top + 20, 2, 7, 0x6b4a32);
  cv.rect(left, top, w, 22, 0x6b4a32);
  cv.rect(left + 1, top + 1, w - 2, 20, 0x2b3a33);
  SIZZLE_SIGN.forEach((t, i) => signText(t, (x, y) => cv.set(left + 4 + x, top + 3 + i * 9 + y, i ? 0xffe08a : 0xf4f6ee), 'thin'));
}

/** Last week's guernseys, drying behind the rooms on the rotary line. */
export function paintWashing(cv: VenueCanvas, x: number, y: number, home: ClubPaint): void {
  const p = cv.at(x, y);
  const cx = Math.round(p.x);
  const cy = Math.round(p.y);
  cv.rect(cx, cy - 40, 2, 40, 0x9aa5a8);
  for (const [dx, dy] of [[-26, 5], [26, 5], [-20, -8], [20, -8]] as const) cv.buf.line(cx, cy - 40, cx + dx, cy - 38 + dy, 0xb8c2c4);
  cv.buf.line(cx - 26, cy - 33, cx + 26, cy - 33, 0xe0e4e2);
  for (let i = 0; i < 5; i++) {
    const gx = cx - 25 + i * 11;
    const c = i % 2 ? home.trim : home.main;
    for (let j = 0; j < 12; j++) for (let k = 0; k < 8; k++) {
      if (j < 3 && (k === 0 || k === 7 || (k > 2 && k < 5))) continue; // no sleeves to dry
      cv.set(gx + k, cy - 32 + j, k + j > 7 && k + j < 11 ? (i % 2 ? home.main : home.trim) : k === 7 ? shade(c, 0.8) : c);
    }
  }
}
