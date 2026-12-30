// src/match/aussie/view/venue/stand.ts — the grandstand: brick to the waist, timber above, six rows of
// slatted benches under a tin roof with a gable in the middle. What the crowd sits on goes in the back
// layer; the roof, the posts that hold it up and the lettering go over them. Pure.
import { mix, noise2, shade } from '../../../../art/pixel';
import type { ClubPaint } from '../contracts';
import type { P3, VenueCanvas } from './canvas';
import { AISLE, AISLES, COLUMN_Y, COLUMNS, EAVE_Y, GABLE, RIDGE_Y, rowY, rowZ, STAND, standBack } from './plan';
import type { ShadeMask } from './shadows';
import { plain, signText, signWidth } from './signwriting';
import { readable } from './turf';

const BRICK = 0xa8543c;
const MORTAR = 0x8c4433;
const TIMBER = 0xc2955f;
const TIMBER_LIT = 0xe0b87c;
const TIMBER_DARK = 0x86603c;
const UNDER = 0x3c2c2a;
const CREAM = 0xf2e8cd;
const IRON = 0xeef0ea;
const TIN = 0xb7c3c2;
const STONE = 0xc9bfa8;

const { x0, x1, front, rows, base, eave, ridge } = STAND;
const inAisle = (x: number): boolean => AISLES.some((a) => Math.abs(x - a) < AISLE);
/** Rows from here back sit in the shade of the roof. */
export const SHADE_ROW = 3;

/** Red bricks in courses of three pixels. */
export function brick(along: number, up: number): number {
  const course = Math.floor(up / 3);
  if (up % 3 === 2) return MORTAR;
  const a = along * 10 + (course & 1) * 4;
  if (Math.floor(a) % 8 === 0) return MORTAR;
  const v = noise2(Math.floor(a / 8), course, 17);
  return v < 0.2 ? shade(BRICK, 0.9) : v > 0.82 ? shade(BRICK, 1.12) : BRICK;
}

export function standShade(m: ShadeMask): void {
  m.box(x0, standBack, x1, front, 80);
  m.box(x0, RIDGE_Y - 3, x1, EAVE_Y, ridge, eave - 20);
}

/** Everything the crowd sits in front of. */
export function paintStand(cv: VenueCanvas, home: ClubPaint): void {
  const back = standBack;
  // The boards along the back, in the gloom, with daylight through the gaps.
  cv.wallX(back, x0, x1, rowZ(rows - 1), eave + 12, (x, up) => {
    if (((x * 10) | 0) % 7 === 0) return noise2((x * 10) | 0, up >> 3, 5) < 0.16 ? 0xb9a878 : 0x33262a;
    return up > 40 ? 0x2f252a : 0x45342f;
  });
  for (let k = rows - 1; k >= 0; k--) {
    const y1 = rowY(k);
    const y0 = y1 - STAND.deep;
    const z = rowZ(k);
    const dim = k >= SHADE_ROW ? 0.66 : 1;
    const d = (c: number): number => (dim < 1 ? mix(shade(c, dim), 0x2f3350, 0.12) : c);
    if (k > 0) cv.wallX(y1, x0, x1, z - STAND.rise, z + 1, (x, up) => (inAisle(x) ? d(up >= STAND.rise - 2 ? 0xf0cf52 : STONE) : up >= STAND.rise - 1 ? d(TIMBER_DARK) : UNDER));
    const club = [home.main, home.trim][k & 1]!;
    cv.slab(x0, y0, x1, y1, z, (x, y) => {
      // Counted in whole pixels back from the edge, so every slat is one clean line.
      const q = Math.floor((y1 - y) * 10);
      if (inAisle(x)) return d(q < 2 ? 0xf0cf52 : q === 8 ? shade(STONE, 0.78) : STONE);
      if (q < 5) return d(q === 0 ? shade(STONE, 1.08) : noise2((x * 8) | 0, k, 4) < 0.1 ? shade(STONE, 0.84) : shade(STONE, 0.93));
      if (q === 5 || q > 13) return UNDER;
      if (q === 8 || q === 11) return d(TIMBER_DARK);
      // Every bench end is painted in the colours.
      const end = Math.min(...AISLES.map((a) => Math.abs(Math.abs(x - a) - AISLE)), x - x0, x1 - x);
      if (end < 0.5) return d(club);
      if (((x - x0) % 3.6) < 0.1) return d(TIMBER_DARK);
      return d(q === 6 ? TIMBER_LIT : noise2(((x - x0) / 3.6) | 0, k, 9) < 0.3 ? mix(TIMBER, 0x9d9484, 0.45) : TIMBER);
    });
  }
  // The brick front, its stone cap, and the way up.
  cv.wallX(front, x0, x1, 0, base + 1, (x, up) => {
    if (inAisle(x)) return up % 4 === 3 ? shade(STONE, 1.1) : shade(STONE, 0.8 + (up / base) * 0.12);
    if (up >= base - 2) return up >= base - 1 ? CREAM : shade(CREAM, 0.8);
    return brick(x, up);
  });
  // The open end: brick steps up the side, capped, with a door under for the line marker and his radio.
  const stepped = (y: number): number => rowZ(Math.max(0, Math.min(rows - 1, Math.floor((front - y) / STAND.deep)))) + 6;
  cv.wallY(x1, back, front, 0, rowZ(rows - 1) + 6, (y, up) => {
    const h = stepped(y);
    if (up >= h) return -1;
    if (up >= h - 2) return shade(CREAM, 0.78);
    const at = front - y;
    if (at > 5 && at < 6.3 && up < 24) return up > 21 ? shade(CREAM, 0.6) : at < 5.12 || at > 6.18 ? shade(CREAM, 0.6) : Math.abs(at - 5.32) < 0.07 && Math.abs(up - 11) < 1.2 ? 0xe8c14c : shade(readable(BRICK, home.trim), 0.75);
    return shade(brick(y + 40, up), 0.66);
  });
  // The foot of each post, before the people in front of it.
  for (const x of COLUMNS) cv.wallX(COLUMN_Y, x - 0.15, x + 0.15, rowZ(1), rowZ(1) + 14, home.trim);
}

/** Tin laid up a slope: a rib every few pixels, sheets lapped halfway, and rust where the nails are. */
export function tin(u: number, v: number, long: number, tone: number, seed: number): number {
  const rib = Math.floor(u * long) % 4;
  const sheet = Math.floor((u * long) / 24);
  const old = noise2(sheet, v < 0.5 ? 0 : 1, seed);
  const c = old < 0.14 ? mix(tone, 0xa5623f, 0.42) : old > 0.8 ? shade(tone, 1.06) : tone;
  if (Math.abs(v - 0.5) < 0.012 || v > 0.985) return shade(c, 0.72);
  return rib === 0 ? shade(c, 1.12) : rib === 2 ? shade(c, 0.84) : rib === 3 ? shade(c, 0.93) : c;
}

/** What is over their heads: posts, lacework, fascia, roof and gable. */
export function paintStandRoof(cv: VenueCanvas, home: ClubPaint): void {
  const drop = 13;
  const long = (x1 - x0 + 1.2) * 10;
  // Posts, white over a club-coloured boot, with iron lace in the corners.
  const from = rowZ(1) + 14;
  for (const x of COLUMNS) {
    cv.wallX(COLUMN_Y, x - 0.15, x + 0.15, from, eave - drop + 1, (at) => (at < x - 0.05 ? IRON : at < x + 0.05 ? shade(IRON, 0.9) : shade(IRON, 0.62)));
    cv.wallX(COLUMN_Y, x - 0.25, x + 0.25, eave - drop - 11, eave - drop - 9, shade(IRON, 0.86));
  }
  cv.wallX(COLUMN_Y, x0, x1, eave - drop - 9, eave - drop, (x, up) => {
    const bay = (x1 - x0 - 0.5) / (COLUMNS.length - 1);
    const at = ((x - x0 - 0.25) % bay + bay) % bay;
    const in_ = Math.min(at, bay - at);
    const arch = 9 - up;
    if (arch > 1 && arch > 9 - in_ * 7) return ((((x * 10) | 0) + up) & 1) === 0 || arch === Math.floor(9 - in_ * 7) + 1 ? IRON : -1;
    return up >= 7 ? (((x * 10) | 0) % 3 === 0 ? IRON : up === 8 ? IRON : -1) : -1;
  });
  // The roof, then the board along the front of it with the name on.
  cv.panel([x0 - 0.6, EAVE_Y, eave], [x1 + 0.6, EAVE_Y, eave], [x0 - 0.6, RIDGE_Y, ridge], (u, v) => {
    const c = tin(u, v, long, TIN, 7);
    const at = Math.floor(u * 6);
    return at === 0 || at === 5 ? mix(c, home.main, 0.55) : c;
  });
  cv.wallX(EAVE_Y, x0 - 0.6, x1 + 0.6, eave - drop, eave + 1, (_x, up) => (up === 0 || up === drop ? shade(home.trim, 0.7) : up === drop - 1 ? mix(home.trim, 0xffffff, 0.25) : home.trim));
  const ink = readable(home.trim, home.main);
  const name = `${plain(home.name)} OVAL`;
  letter(cv, name, (x0 + x1) / 2, EAVE_Y, eave - 1, ink, 'x');
  // The open gable end, boards running up to a finial.
  const deep = EAVE_Y - RIDGE_Y;
  cv.wallY(x1 + 0.6, RIDGE_Y - deep * 0.55, EAVE_Y, eave - drop, ridge + 1, (y, up) => {
    const rise = (ridge - eave) * (1 - Math.abs(y - RIDGE_Y) / deep) + drop;
    if (up > rise) return -1;
    if (up > rise - 3) return shade(home.main, 0.72);
    if (up < drop - 3) return ((y * 10) | 0) % 3 === 0 && up < 4 ? -1 : shade(CREAM, 0.7);
    return ((y * 10) | 0) % 5 === 0 ? shade(CREAM, 0.56) : shade(CREAM, 0.7);
  });
  gable(cv, home, ink);
  // Ridge capping and two poles for the flags.
  cv.line([x0 - 0.6, RIDGE_Y, ridge], [x1 + 0.6, RIDGE_Y, ridge], 0xdfe7e4);
  for (const x of FLAG_X) { const p = cv.at(x, RIDGE_Y, ridge); cv.rect(p.x, p.y - 26, 1, 26, 0xe9ece8); cv.rect(p.x + 1, p.y - 26, 1, 26, 0x8d979c); }
}
/** Where the flagpoles stand along the ridge. */
export const FLAG_X = [x0 + 4.5, x1 - 4.5] as const;

/** Letters painted on an upright face, centred on a point: along x, or along y on the end walls. */
export function letter(cv: VenueCanvas, text: string, x: number, y: number, top: number, ink: number, along: 'x' | 'y', k = 1): void {
  const w = signWidth(text, 'tall') * k;
  const p = cv.at(x, y, top);
  const left = Math.round(p.x - w / 2);
  const slope = along === 'x' ? 0.5 : -0.5;
  signText(text, (px, py) => cv.set(left + px, Math.floor(p.y + (px - w / 2) * slope) + py + 2, ink), 'tall', k);
}

function gable(cv: VenueCanvas, home: ClubPaint, ink: number): void {
  const mid = (GABLE.x0 + GABLE.x1) / 2;
  const half = (GABLE.x1 - GABLE.x0) / 2;
  const y = EAVE_Y + 0.12;
  const apex: P3 = [mid, y, eave + GABLE.up];
  // Its shaded slope runs back to the main ridge, then the face with the club's roundel.
  cv.poly([apex, [GABLE.x1 + 0.4, y, eave - 1], [mid, RIDGE_Y, eave + GABLE.up]], 0, (px, py) => ((px + py * 2) % 4 === 0 ? shade(TIN, 0.6) : shade(TIN, 0.72)));
  cv.wallX(y, GABLE.x0, GABLE.x1, eave, eave + GABLE.up + 3, (x, up) => {
    const rise = GABLE.up * (1 - Math.abs(x - mid) / half);
    if (up > rise + 2) return -1;
    if (up > rise - 2) return up > rise + 1 ? mix(home.main, 0xffffff, 0.3) : home.main;
    const r = Math.hypot((x - mid) * 10, (up - 9.5) * 1.05);
    if (r < 8.6) return r > 7 ? home.main : home.trim;
    return ((x * 10) | 0) % 4 === 0 ? shade(CREAM, 0.88) : CREAM;
  });
  const p = cv.at(mid, y, eave + 13);
  const w = signWidth(home.short.slice(0, 1), 'bold');
  signText(home.short.slice(0, 1), (px, py) => cv.set(Math.round(p.x - w / 2) + px, Math.floor(p.y + (px - w / 2) / 2) + py, ink), 'bold');
  for (const [text, at] of [['18', -2.55], ['91', 2.5]] as const) {
    const q = cv.at(mid + at, y, eave + 10);
    const tw = signWidth(text, 'thin');
    signText(text, (px, py) => cv.set(Math.round(q.x - tw / 2) + px, Math.floor(q.y + (px - tw / 2) / 2) + py, 0x5a4a44), 'thin');
  }
  const top = cv.at(...apex);
  cv.rect(top.x, top.y - 9, 1, 8, 0xe9ece8);
  cv.rect(top.x - 1, top.y - 10, 3, 2, home.main);
}
