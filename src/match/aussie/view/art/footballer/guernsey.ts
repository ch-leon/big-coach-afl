// src/match/aussie/view/art/footballer/guernsey.ts — the guernsey: no sleeves, cut in at the armhole and
// worn out over the shorts. In this game the design is the club, so shading and design are painted
// apart: the cloth goes down in marker tones, then every marked texel is asked where on the shirt it is
// and dyed in the colour the design has there. Six designs then follow every lean, fall and build with
// no drawing of their own, and a sash stays over the shoulder it was sewn on when he turns round.
import { drawText, GLYPH_H, GLYPH_W } from '../../../../../art/match/font';
import { luminance } from '../../../../../art/match/kit';
import { dye, ink, mix, PixelBuffer, type Colour, type P, type Ramp } from '../../../../../labs/art/chibi/ink';
import type { Guernsey, Kit } from '../../../sheets';
import type { Shape } from './build';
import { brush, opaque } from './easel';
import { girth, trunk, type Dress } from './kit';
import type { View } from './picture';

/** The number's own patch of plain cloth, on the back: half its width as a share of the shirt's, and its top and bottom. */
const PATCH = { half: 0.76, top: 11, foot: 43 } as const;

/** Which colour the design has at a place on the shirt: `u` -1 to 1 across the ribs, `y` 0 at the collar to 43 at the belt. */
function trimmed(d: Guernsey, u: number, y: number, view: View): boolean {
  const back = view === 'back';
  // The middle of his chest, which three-quarters on isn't the middle of the picture.
  const c = view === 'side' ? 0.3 : back ? 0 : 0.1;
  if (back && d !== 'plain' && d !== 'yoke' && Math.abs(u) < PATCH.half && y > PATCH.top && y < PATCH.foot) return false;
  switch (d) {
    case 'plain': return Math.abs(u) > 0.82 && y > 15;
    case 'yoke': return y < (back ? 11 : 12 + 11 * (1 - Math.min(1, Math.abs(u - c) * 1.15)));
    // Off his right shoulder to his left hip, whichever side of him you see.
    case 'sash': return Math.abs(y - 5 - ((back ? -u : u) + 1) * 17) < 6.4;
    case 'hoops': return Math.floor((y + 1) / 8) % 2 === 1;
    case 'stripes': return Math.floor((u - c) / 0.38 + 20.5) % 2 === 1;
    case 'vee': return back ? y < 7 : Math.abs(y - (27 - Math.abs(u - c) * 20)) < 5.2;
  }
}

/** Marker tones: shadow, base, light. No ramp has anything as dark. */
const TONE = [0x010101, 0x020202, 0x030303] as const;
const MARKS = TONE.map(opaque);

/** `left`: the whole picture is mirrored afterwards, so a sash is painted the other way round first. */
export function guernsey(b: PixelBuffer, hip: P, neck: P, c: Colour, kit: Kit, s: Shape, view: View, tilt: number, left: boolean, dress: Dress): void {
  const { f, g, l } = brush(b, trunk(hip, neck, tilt));
  const w = girth(view, tilt), k = c.skin;
  const sh = s.shoulder * w * (dress === 'player' ? 0.8 : 0.96), ch = s.chest * w, mi = s.middle * w, be = s.belt * w;
  // The bare points of the shoulders, and his neck.
  g(k[1], k[0], -ch, 10, -ch + 3, 2, -8, -3, 8, -4, ch - 3, 1, ch, 9, ch - 1, 18, -ch + 1, 18);
  f(k[2], -ch + 3, 8, -ch + 6, 3, 7, -1, ch - 4, 4, ch - 2, 10, ch - 3, 16, -ch + 4, 16);
  f(k[3], -ch + 4, 7, -ch + 7, 3, -8, 2, -10, 8, -ch + 5, 11);
  // The cloth.
  f(TONE[0], -sh, 1, -7, -2, 7, -3, sh, 0, sh + 0.5, 9, ch - 1, 14, ch + 1, 18, mi + 1, 30, be + 2, 42, be + 2, 47, be * 0.4, 49, -be * 0.4, 49, -be - 2, 47, -be - 2, 42, -mi - 1, 30, -ch - 1, 18, -ch + 1, 14, -sh - 0.5, 9);
  f(TONE[1], -sh + 3, 2, sh - 2, 2, sh - 2, 10, ch - 2, 17, ch - 2, 21, mi - 2, 30, be - 1, 42, be - 2, 46, -be + 3, 46, -mi + 3, 31, -ch + 4, 20, -sh + 3, 12);
  f(TONE[2], -sh + 4, 3, -sh + 9, 2, -sh + 8, 10, -ch + 10, 18, -ch + 5, 19, -sh + 4, 12);
  f(TONE[2], sh - 5, 4, sh - 3, 4, sh - 3, 11, ch - 5, 17, ch - 8, 17);
  // It bags over the belt on his near side.
  f(TONE[0], -mi + 1, 32, -mi + 7, 36, -be + 9, 40, -be + 1, 42);
  dyed(b, hip, neck, c, kit, { ch, mi, be }, view, tilt, left);
  const pipe = kit.design === 'yoke' ? c.top : c.trim;
  if (dress === 'player') for (const d of [0, 1]) {
    l(pipe[2], -sh + d, 1, -sh - 0.5 + d, 9, -ch + 1 + d, 14, -ch - 1 + d, 18);
    l(pipe[2], sh - d, 1, sh + 0.5 - d, 9, ch - 1 - d, 14, ch + 1 - d, 18);
  }
  l(ink, -be - 2, 47, -be * 0.4, 49, be * 0.4, 49, be + 2, 47);
  if (view === 'back') f(pipe[2], -10, -2, 10, -3, 9, 1, -9, 1);
  else {
    const v = view === 'side' ? 9 : 4;
    f(pipe[2], -10, -2, 12, -3, 13, 2, v + 3, 10, v - 3, 10, -9, 2);
    f(k[1], -7, -6, 9, -7, 10, 1, v + 2, 7, v - 2, 7, -6, 1);
    f(k[2], -3, -5, 8, -6, 9, 0, v + 1, 5, v - 1, 5);
  }
}

/** Swap the marker tones for the club's colours, a texel at a time. */
function dyed(b: PixelBuffer, hip: P, neck: P, c: Colour, kit: Kit, at: { ch: number; mi: number; be: number }, view: View, tilt: number, left: boolean): void {
  const words = new Int32Array(b.data.buffer, b.data.byteOffset, b.w * b.h);
  const [top, trim] = [c.top, c.trim].map((r) => [r[1], r[2], r[3]].map(opaque)) as [number[], number[]];
  const t = (tilt * Math.PI) / 180, cos = Math.cos(t), sin = Math.sin(t);
  const vx = (hip[0] - neck[0]) / 43, vy = (hip[1] - neck[1]) / 43;
  const det = cos * vy - sin * vx;
  const mirrored = left && kit.design === 'sash';
  // The least box round the cloth, wherever he is leaning.
  const map = trunk(hip, neck, tilt), r = at.ch + 9;
  const corners = [map(-r, -4, [0, 0]), map(r, -4, [0, 0]), map(-r, 51, [0, 0]), map(r, 51, [0, 0])];
  const xs = corners.map((p) => p[0]), ys = corners.map((p) => p[1]);
  const x0 = Math.max(0, Math.floor(Math.min(...xs))), x1 = Math.min(b.w - 1, Math.ceil(Math.max(...xs)));
  const y0 = Math.max(0, Math.floor(Math.min(...ys))), y1 = Math.min(b.h - 1, Math.ceil(Math.max(...ys)));
  for (let y = y0; y <= y1; y++) {
    const dy = y - neck[1], dyvx = dy * vx, cosdy = cos * dy;
    for (let x = x0, i = y * b.w + x0; x <= x1; x++, i++) {
      const was = words[i]!;
      // Bare grass, skin and ink, which is nearly all of it, go by on one test.
      if (was === 0 || (was & 0xfcfcfc) !== 0) continue;
      const tone = was === MARKS[0] ? 0 : was === MARKS[1] ? 1 : was === MARKS[2] ? 2 : -1;
      if (tone < 0) continue;
      const dx = x - neck[0];
      const across = (dx * vy - dyvx) / det, down = (cosdy - sin * dx) / det;
      const half = down < 14 ? at.ch : down < 30 ? at.ch + ((at.mi - at.ch) * (down - 14)) / 16 : at.mi + ((at.be - at.mi) * (down - 30)) / 13;
      const u = across / half;
      words[i] = (trimmed(kit.design, mirrored ? -u : u, down, view) ? trim : top)[tone]!;
    }
  }
}

/** Each digit's three columns and five rows, in painted pixels: strokes two thick, so they last down to one screen pixel to a world pixel. */
const ROWS = { small: [2, 3, 2, 3, 2], big: [3, 3, 2, 3, 3] } as const;
const COLS = { small: [2, 2, 2], big: [3, 2, 3] } as const;

interface Cells { w: number; h: number; at: (x: number, y: number) => 0 | 1 | 2 }
const lettered = new Map<string, Cells>();
/** The number as a picture of its own, in painted pixels (two texels): 1 a digit, 2 its backing. */
export function numberCells(number: number, wide: boolean): Cells {
  const name = `${number}${wide}`;
  let cells = lettered.get(name);
  if (!cells) lettered.set(name, (cells = letter(number, wide)));
  return cells;
}
function letter(number: number, wide: boolean): Cells {
  const label = String(Math.max(0, Math.min(99, Math.round(number))));
  const size = wide || label.length === 1 ? 'big' : 'small';
  const rows = ROWS[size], cols = COLS[size];
  const digit = cols[0] + cols[1] + cols[2];
  const w = label.length * digit + (label.length - 1) * 2, h = rows.reduce((a, n) => a + n, 0);
  const lit = new Uint8Array(w * h);
  drawText(label, (gx, gy) => {
    const which = Math.floor(gx / (GLYPH_W + 1)), col = gx % (GLYPH_W + 1);
    let x0 = which * (digit + 2), y0 = 0;
    for (let i = 0; i < col; i++) x0 += cols[i as 0 | 1 | 2];
    for (let i = 0; i < gy && i < GLYPH_H; i++) y0 += rows[i as 0 | 1 | 2 | 3 | 4];
    for (let y = 0; y < rows[gy as 0]; y++) for (let x = 0; x < cols[col as 0]; x++) lit[(y0 + y) * w + x0 + x] = 1;
  });
  const on = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < w && y < h && lit[y * w + x] === 1;
  const what = (x: number, y: number): 0 | 1 | 2 => {
    if (on(x, y)) return 1;
    for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) if (on(x + u, y + v)) return 2;
    return 0;
  };
  // With its backing it is one bigger all round.
  const all = Array.from({ length: (w + 2) * (h + 2) }, (_, i) => what((i % (w + 2)) - 1, Math.floor(i / (w + 2)) - 1));
  return { w, h, at: (x, y) => (x < -1 || y < -1 || x > w || y > h ? 0 : all[(y + 1) * (w + 2) + x + 1]!) };
}

/** The club's own number colour, backed so it reads: dark behind pale digits, the shirt behind dark ones. */
export function numberInk(kit: Kit): { digit: number; edge: number } {
  const shirt: Ramp = dye(kit.main);
  return luminance(kit.ink) > 130 ? { digit: mix(kit.ink, 0xfffdf4, 0.5), edge: mix(shirt[0], ink, 0.45) } : { digit: mix(kit.ink, ink, 0.15), edge: kit.main };
}

/**
 * The number, whole painted pixels at a time so the reduction can't break it, turned with the
 * shoulders. `left` letters it backwards, because the whole picture is mirrored afterwards.
 */
export function printNumber(b: PixelBuffer, number: number, hip: P, neck: P, kit: Kit, s: Shape, tilt: number, left: boolean): void {
  const { w, h, at: cell } = numberCells(number, s.chest >= 21);
  const { digit, edge } = numberInk(kit);
  const at = trunk(hip, neck, tilt)(0, 27.5, [0, 0]);
  const [ox, oy] = [Math.round(at[0] / 2), Math.round(at[1] / 2)];
  // A lean of a few degrees isn't worth ragged strokes: step it straight.
  const t = ((Math.abs(tilt) < 9 ? 0 : tilt) * Math.PI) / 180, cos = Math.cos(t), sin = Math.sin(t);
  const reach = Math.ceil(Math.hypot(w, h) / 2) + 2;
  for (let y = -reach; y <= reach; y++) for (let x = -reach; x <= reach; x++) {
    const u = (x + 0.5) * cos + (y + 0.5) * sin, v = (y + 0.5) * cos - (x + 0.5) * sin;
    const what = cell(Math.floor((left ? -u : u) + w / 2), Math.floor(v + h / 2));
    if (!what) continue;
    const px = 2 * (ox + x), py = 2 * (oy + y);
    if (px < 0 || py < 0 || px >= b.w || py >= b.h || !b.data[(py * b.w + px) * 4 + 3]) continue;
    b.fillRect(px, py, 2, 2, what === 1 ? digit : edge);
  }
}
