// src/match/aussie/view/venue/shadows.ts — the long shadows of a winter afternoon. The sun is low on the
// left, so everything tall lies down to the right of itself. They are gathered on one stencil the size of
// the ground before the grass is painted: where two cross it is no darker, as in life. Pure.
import type { PixelBuffer } from '../../../../art/pixel';
import type { Rect } from '../layout';
import { PX_X, PX_Y } from '../project';

/** Where a shadow falls for each pixel of height, world pixels: right, and a touch toward you. */
export const FALL = { x: 0.92, y: 0.1 } as const;

type Pt = { x: number; y: number };

export class ShadeMask {
  private readonly on: Uint8Array;
  readonly w: number;
  readonly h: number;
  /** `sun`: 0 leaves only what is right underfoot. */
  constructor(private readonly r: Rect, private readonly sun: number) {
    this.w = r.w;
    this.h = r.h;
    this.on = new Uint8Array(r.w * r.h);
  }

  at(px: number, py: number): boolean { return this.on[py * this.w + px] === 1; }

  private dot(wx: number, wy: number): void {
    const x = Math.floor(wx - this.r.x);
    const y = Math.floor(wy - this.r.y);
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.on[y * this.w + x] = 1;
  }

  /** The hull of some world points, filled. */
  private fill(pts: Pt[]): void {
    pts.sort((a, b) => a.x - b.x || a.y - b.y);
    const cross = (o: Pt, a: Pt, b: Pt): number => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
    const half = (list: Pt[]): Pt[] => {
      const out: Pt[] = [];
      for (const p of list) {
        while (out.length > 1 && cross(out[out.length - 2]!, out[out.length - 1]!, p) <= 0) out.pop();
        out.push(p);
      }
      out.pop();
      return out;
    };
    const hull = [...half(pts), ...half([...pts].reverse())];
    const top = Math.floor(Math.min(...hull.map((p) => p.y)));
    const foot = Math.ceil(Math.max(...hull.map((p) => p.y)));
    for (let y = top; y <= foot; y++) {
      let x0 = Infinity;
      let x1 = -Infinity;
      for (let i = 0; i < hull.length; i++) {
        const a = hull[i]!;
        const b = hull[(i + 1) % hull.length]!;
        const cy = y + 0.5;
        if ((a.y <= cy) === (b.y <= cy)) continue;
        const x = a.x + ((cy - a.y) / (b.y - a.y)) * (b.x - a.x);
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
      }
      for (let x = Math.round(x0); x < x1; x++) this.dot(x, y);
    }
  }

  /** Under a box from `z0` up to `z1` pixels high. */
  box(x0: number, y0: number, x1: number, y1: number, z1: number, z0 = 0): void {
    const pts: Pt[] = [];
    for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] as const) {
      for (const z of [z0, z1]) pts.push({ x: (x - y) * PX_X + z * FALL.x * this.sun, y: (x + y) * PX_Y + z * FALL.y * this.sun });
    }
    this.fill(pts);
  }

  /** A pole or a post, `wide` pixels thick. */
  pole(x: number, y: number, h: number, wide: number): void {
    const p = { x: (x - y) * PX_X, y: (x + y) * PX_Y };
    for (let z = 0; z < h * this.sun; z += 0.5) {
      for (let k = 0; k < wide; k++) this.dot(p.x + z * FALL.x, p.y + z * FALL.y - (wide >> 1) + k * 0.8);
    }
  }

  /** A picture of something tall, tipped over: its foot at sprite pixel (fx, fy). */
  sprite(b: PixelBuffer, fx: number, fy: number, x: number, y: number): void {
    const p = { x: Math.round((x - y) * PX_X), y: Math.round((x + y) * PX_Y) };
    if (!this.sun) { this.blob(x, y, 18, 7); return; }
    for (let j = 0; j <= fy; j++) {
      const z = fy - j;
      for (let k = 0; k < b.w; k++) {
        if (b.data[(j * b.w + k) * 4 + 3]! < 200) continue;
        const side = k - fx;
        for (let q = 0; q < 2; q++) this.dot(p.x + z * FALL.x + side * 0.34 + q, p.y + z * FALL.y + side * 0.42);
      }
    }
  }

  /** A soft oval underfoot, world pixels. */
  blob(x: number, y: number, rx: number, ry: number): void {
    const p = { x: (x - y) * PX_X, y: (x + y) * PX_Y };
    for (let j = -ry; j <= ry; j++) for (let i = -rx; i <= rx; i++) if ((i / rx) ** 2 + (j / ry) ** 2 < 1) this.dot(p.x + i, p.y + j);
  }
}
