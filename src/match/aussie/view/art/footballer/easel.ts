// src/match/aussie/view/art/footballer/easel.ts — the one canvas every footballer is painted on, wiped
// and used again. A picture changes in some man's cell a hundred times a second, on a phone, in the
// middle of a match, so it matters what one costs: this keeps the family's pixel rules exactly
// (labs/art/chibi/paint.ts, ink.ts and scale.ts) and does less to follow them. It works only where he is,
// finds an edge's rows once instead of asking every edge about every row, and outlines and reduces him in
// a single pass. tests/match/aussie/easel.test.ts holds it to the family's own painters, to the pixel.
import type { PixelBuffer } from '../../../../../art/pixel';
import { ink, type P } from '../../../../../labs/art/chibi/ink';
import { PaintBuffer } from '../../../../../labs/art/chibi/paint';

/** A colour as one word of an ImageData, signed: that way every word stays a small whole number to the machine. */
export const opaque = (c: number): number => 0xff000000 | ((c & 255) << 16) | (c & 0xff00) | ((c >>> 16) & 255);
const INK = opaque(ink);

/** Which pixels have anything in them: up to but not counting `x1` and `y1`. */
export interface Box { x0: number; y0: number; x1: number; y1: number }

/** The polygon in hand, whole pixels. */
const MOST = 64;
/** The most times one row of one goes in and out: an open hand's is eight. */
const TIMES = 16;
const X = new Int32Array(MOST), Y = new Int32Array(MOST);

export class Easel extends PaintBuffer {
  private readonly px = new Int32Array(this.data.buffer, this.data.byteOffset, this.w * this.h);
  /** For each row of the polygon in hand: how many edges cross it, and where, in order. */
  private readonly count = new Uint8Array(this.h);
  private readonly cross = new Float64Array(this.h * TIMES);
  /** Everything painted so far is in here. */
  readonly box: Box = { x0: this.w, y0: this.h, x1: 0, y1: 0 };

  /** A clean canvas. */
  wipe(): void {
    const { box, px, w } = this;
    for (let y = box.y0; y < box.y1; y++) px.fill(0, y * w + box.x0, y * w + box.x1);
    box.x0 = w;
    box.y0 = this.h;
    box.x1 = box.y1 = 0;
  }

  private grow(x0: number, y0: number, x1: number, y1: number): void {
    const { box } = this;
    if (x0 < box.x0) box.x0 = Math.max(0, x0);
    if (y0 < box.y0) box.y0 = Math.max(0, y0);
    if (x1 >= box.x1) box.x1 = Math.min(this.w, x1 + 1);
    if (y1 >= box.y1) box.y1 = Math.min(this.h, y1 + 1);
  }

  /** One opaque pixel, whole numbers. */
  dot(x: number, y: number, word: number): void {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.px[y * this.w + x] = word;
    const { box } = this;
    if (x < box.x0) box.x0 = x;
    if (x >= box.x1) box.x1 = x + 1;
    if (y < box.y0) box.y0 = y;
    if (y >= box.y1) box.y1 = y + 1;
  }

  /** Another picture on top of this one, `wide` across, turned over if it is `mirrored`. */
  stamp(from: Int32Array, wide: number, left: number, top: number, mirrored = false): void {
    const { w, h, px } = this;
    const high = from.length / wide;
    this.grow(left, top, left + wide - 1, top + high - 1);
    for (let y = Math.max(0, -top); y < Math.min(high, h - top); y++) {
      const row = (top + y) * w + left;
      for (let x = Math.max(0, -left), last = Math.min(wide, w - left); x < last; x++) {
        const word = from[y * wide + (mirrored ? wide - 1 - x : x)]!;
        if (word !== 0) px[row + x] = word;
      }
    }
  }

  override set(x: number, y: number, color: number, alpha = 1): void {
    if (alpha !== 1) throw new Error('A footballer is painted in solid colours');
    this.dot(Math.floor(x), Math.floor(y), opaque(color));
  }

  override blit(src: PixelBuffer, ox = 0, oy = 0): void {
    this.grow(ox, oy, ox + src.w - 1, oy + src.h - 1);
    super.blit(src, ox, oy);
  }

  override fillPoly(pts: readonly { x: number; y: number }[], color: number): void {
    for (let i = 0; i < pts.length; i++) {
      X[i] = pts[i]!.x;
      Y[i] = pts[i]!.y;
    }
    this.poly(pts.length, opaque(color));
  }

  override line(x0: number, y0: number, x1: number, y1: number, color: number): void {
    this.stroke(Math.round(x0), Math.round(y0), Math.round(x1), Math.round(y1), opaque(color));
  }

  /** Fill the polygon in hand: a pixel is in it if its centre is, even and odd. */
  poly(n: number, word: number): void {
    if (n < 3) return;
    const { w, h, px, count, cross } = this;
    let left = X[0]!, right = left, top = Y[0]!, foot = top;
    for (let i = 1; i < n; i++) {
      const x = X[i]!, y = Y[i]!;
      if (x < left) left = x;
      else if (x > right) right = x;
      if (y < top) top = y;
      else if (y > foot) foot = y;
    }
    const first = Math.max(0, top), last = Math.min(h, foot);
    for (let i = 0; i < n; i++) {
      const j = i + 1 === n ? 0 : i + 1;
      const ax = X[i]!, ay = Y[i]!, bx = X[j]!, by = Y[j]!;
      if (ay === by) continue;
      const to = Math.min(last, ay > by ? ay : by);
      for (let y = Math.max(first, ay < by ? ay : by); y < to; y++) {
        const x = ax + ((y + 0.5 - ay) / (by - ay)) * (bx - ax);
        const row = y * TIMES;
        let k = row + count[y]!++;
        while (k > row && cross[k - 1]! > x) {
          cross[k] = cross[k - 1]!;
          k--;
        }
        cross[k] = x;
      }
    }
    for (let y = first; y < last; y++) {
      const row = y * TIMES, end = row + count[y]!, at = y * w;
      count[y] = 0;
      for (let k = row; k + 1 < end; k += 2) {
        const to = at + Math.min(w - 1, Math.floor(cross[k + 1]! - 0.5));
        for (let i = at + Math.max(0, Math.ceil(cross[k]! - 0.5)); i <= to; i++) px[i] = word;
      }
    }
    if (first < last) this.grow(left, first, right, last - 1);
  }

  /** Go round the polygon in hand. */
  round(n: number, word: number): void {
    for (let i = 0; i < n; i++) {
      const j = i + 1 === n ? 0 : i + 1;
      this.stroke(X[i]!, Y[i]!, X[j]!, Y[j]!, word);
    }
  }

  /** A line, both ends counted (Bresenham's, as art/pixel.ts draws it). */
  stroke(ax: number, ay: number, bx: number, by: number, word: number): void {
    const { w, h, px } = this;
    const x0 = ax < bx ? ax : bx, x1 = ax < bx ? bx : ax, y0 = ay < by ? ay : by, y1 = ay < by ? by : ay;
    if (x1 < 0 || y1 < 0 || x0 >= w || y0 >= h) return;
    const inside = x0 >= 0 && y0 >= 0 && x1 < w && y1 < h;
    this.grow(x0, y0, x1, y1);
    const dx = x1 - x0, dy = y0 - y1;
    const sx = ax < bx ? 1 : -1, sy = ay < by ? 1 : -1, row = sy * w;
    let err = dx + dy, x = ax, y = ay, i = ay * w + ax;
    for (;;) {
      if (inside || (x >= 0 && y >= 0 && x < w && y < h)) px[i] = word;
      if (x === bx && y === by) return;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x += sx;
        i += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y += sy;
        i += row;
      }
    }
  }

  /**
   * One line of ink round everything, then half the size, each pixel the one of its four nearest their
   * average, into `out` (clean, and half as big). Returns where on it he is.
   */
  half(out: Int32Array): Box {
    const { w, h, px, box } = this;
    const wide = w / 2;
    let left = wide, right = -1, top = h / 2, foot = -1;
    if (box.x1 <= box.x0) return { x0: left, y0: top, x1: 0, y1: 0 };
    // The line of ink is one outside him. Nobody comes near the edge of his picture (footballer.test.ts), so what is next to a block is always on it.
    const x0 = Math.max(1, (box.x0 - 1) >> 1), x1 = Math.min(wide - 1, (box.x1 >> 1) + 1), y0 = Math.max(1, (box.y0 - 1) >> 1), y1 = Math.min(h / 2 - 1, (box.y1 >> 1) + 1);
    for (let y = y0; y < y1; y++) {
      let from = -1, to = 0;
      for (let x = x0, i = 2 * (y * w + x0), o = y * wide + x0; x < x1; x++, i += 2, o++) {
        const j = i + w;
        const a = px[i]!, b = px[i + 1]!, c = px[j]!, d = px[j + 1]!;
        let word = a;
        if (((a ^ b) | (a ^ c) | (a ^ d)) !== 0) word = a !== 0 && b !== 0 && c !== 0 && d !== 0 ? nearest(a, b, c, d) : this.rim(i, a, b, c, d);
        else if (a === 0 && (px[i - 1]! | px[i + 2]! | px[j - 1]! | px[j + 2]! | px[i - w]! | px[i + 1 - w]! | px[j + w]! | px[j + 1 + w]!) !== 0) word = this.rim(i, a, b, c, d);
        if (word === 0) continue;
        out[o] = word;
        if (from < 0) from = x;
        to = x;
      }
      if (from < 0) continue;
      if (from < left) left = from;
      if (to > right) right = to;
      if (top > y) top = y;
      foot = y;
    }
    return { x0: left, y0: top, x1: right + 1, y1: foot + 1 };
  }

  /** A block on the edge of him: which of its bare ones have him next to them, and so are the line; it is ink if two of the four are anything, and bare if not. */
  private rim(i: number, a: number, b: number, c: number, d: number): number {
    const { w, px } = this;
    const j = i + w;
    const na = (a | b | c | px[i - 1]! | px[i - w]!) !== 0, nb = (a | b | d | px[i + 2]! | px[i + 1 - w]!) !== 0;
    const nc = (a | c | d | px[j - 1]! | px[j + w]!) !== 0, nd = (b | c | d | px[j + 2]! | px[j + 1 + w]!) !== 0;
    const n = +na + +nb + +nc + +nd;
    return n < 2 ? 0 : n < 4 ? INK : nearest(a || INK, b || INK, c || INK, d || INK);
  }
}

/** Of four colours the one nearest their average, green counting half as much again; the first of them if it is a tie. Sums, not averages, so it is all whole numbers. */
function nearest(a: number, b: number, c: number, d: number): number {
  // Of two colours it is the one there is more of, and the first if they are even: no sums needed, nine times in ten.
  if (a === b) {
    if (c === d || c === a || d === a) return a;
  } else if (a === c) {
    if (b === d || d === a) return a;
  } else if (a === d) {
    if (b === c) return a;
  } else if (b === c && b === d) return b;
  const r = (a & 255) + (b & 255) + (c & 255) + (d & 255);
  const g = ((a >>> 8) & 255) + ((b >>> 8) & 255) + ((c >>> 8) & 255) + ((d >>> 8) & 255);
  const l = ((a >>> 16) & 255) + ((b >>> 16) & 255) + ((c >>> 16) & 255) + ((d >>> 16) & 255);
  let word = a, best = off(a, r, g, l);
  const eb = off(b, r, g, l);
  if (eb < best) { word = b; best = eb; }
  const ec = off(c, r, g, l);
  if (ec < best) { word = c; best = ec; }
  return off(d, r, g, l) < best ? d : word;
}
function off(c: number, r: number, g: number, l: number): number {
  const x = 4 * (c & 255) - r, y = 4 * ((c >>> 8) & 255) - g, z = 4 * ((c >>> 16) & 255) - l;
  return 2 * x * x + 3 * y * y + 2 * z * z;
}

/** Puts a point of the drawing's own ground on the canvas, into `to`. */
export type Place = (x: number, y: number, to: P) => P;
export interface Brush {
  /** Fill a polygon, edges and all. */
  f(c: number, ...v: number[]): void;
  /** Fill it and put a line of another colour round it. */
  g(c: number, edge: number, ...v: number[]): void;
  /** A line through the points. */
  l(c: number, ...v: number[]): void;
}
const at: P = [0.5, 0.5];

/** The family's brushes (labs/art/chibi/ink.ts `tools`) on ground of their own, without an object to a point. */
export function brush(b: PixelBuffer, place: Place): Brush {
  if (!(b instanceof Easel)) throw new Error('Footballers are painted on the easel');
  const points = (v: readonly number[]): number => {
    const n = v.length >> 1;
    for (let i = 0; i < n; i++) {
      place(v[2 * i]!, v[2 * i + 1]!, at);
      X[i] = Math.round(at[0]);
      Y[i] = Math.round(at[1]);
    }
    return n;
  };
  return {
    f(c, ...v) {
      const n = points(v), word = opaque(c);
      b.poly(n, word);
      b.round(n, word);
    },
    g(c, edge, ...v) {
      const n = points(v);
      b.poly(n, opaque(c));
      b.round(n, opaque(edge));
    },
    l(c, ...v) {
      const n = points(v), word = opaque(c);
      for (let i = 0; i + 1 < n; i++) b.stroke(X[i]!, Y[i]!, X[i + 1]!, Y[i + 1]!, word);
    },
  };
}
