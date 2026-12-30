// src/match/aussie/view/venue/canvas.ts — a pixel buffer that sits in the world and is painted in metres
// (project.ts), with heights in world pixels. Upright faces are painted a column at a time on the ground
// line's own 2:1 steps, so a wall, the sign on it and the line at its foot never disagree by a pixel, and
// anything that leans (a roof, an awning, a windscreen) is a panel with its own two edges. Pure, no Phaser.
import { PixelBuffer } from '../../../../art/pixel';
import type { Rect } from '../layout';
import { PX_X, PX_Y } from '../project';

export type P3 = readonly [x: number, y: number, z?: number];
/** A face's paint: metres along it and pixels up it, to a colour. Below 0 leaves the pixel alone. */
export type FacePaint = (along: number, up: number) => number;

/** Added to a colour: this pixel makes its own light, so dusk does not dim it (light.ts). */
export const LIT = 0x1000000;
/** Pixels along a wall for each one down: the 2:1 of it. */
const STEP = PX_X / PX_Y;

export class VenueCanvas {
  readonly buf: PixelBuffer;
  /** One where a pixel is LIT. */
  readonly lit: Uint8Array;
  /** World position of the top left pixel. */
  readonly ox: number;
  readonly oy: number;

  constructor(r: Rect) {
    this.ox = Math.floor(r.x);
    this.oy = Math.floor(r.y);
    this.buf = new PixelBuffer(r.w, r.h);
    this.lit = new Uint8Array(this.buf.w * this.buf.h);
  }

  /** One pixel, in buffer pixels. Below 0 is nothing. */
  set(px: number, py: number, c: number, alpha = 1): void {
    const x = Math.floor(px);
    const y = Math.floor(py);
    if (c < 0 || x < 0 || y < 0 || x >= this.buf.w || y >= this.buf.h) return;
    this.buf.set(x, y, c & 0xffffff, alpha);
    this.lit[y * this.buf.w + x] = c >= LIT ? 1 : 0;
  }

  rect(px: number, py: number, w: number, h: number, c: number, alpha = 1): void {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) this.set(px + x, py + y, c, alpha);
  }

  /** Where a point is in the buffer. */
  at(x: number, y: number, z = 0): { x: number; y: number } {
    return { x: (x - y) * PX_X - this.ox, y: (x + y) * PX_Y - z - this.oy };
  }

  /** The point `z` pixels up that a buffer pixel shows. */
  field(px: number, py: number, z = 0): { x: number; y: number } {
    const a = (px + 0.5 + this.ox) / PX_X;
    const b = (py + 0.5 + this.oy + z) / PX_Y;
    return { x: (a + b) / 2, y: (b - a) / 2 };
  }

  poly(pts: readonly P3[], color: number, paint?: (px: number, py: number) => number): void {
    const { buf, lit } = this;
    buf.fillPoly(pts.map(([x, y, z = 0]) => this.at(x, y, z)), color, (px, py) => {
      const c = paint ? paint(px, py) : color;
      lit[py * buf.w + px] = c >= LIT ? 1 : 0;
      return c & 0xffffff;
    });
  }

  /** A level slab at `z`, painted by where each pixel is in metres. */
  slab(x0: number, y0: number, x1: number, y1: number, z: number, paint: number | ((x: number, y: number) => number)): void {
    const pts: P3[] = [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]];
    if (typeof paint === 'number') this.poly(pts, paint);
    else this.poly(pts, 0, (px, py) => { const f = this.field(px, py, z); return paint(f.x, f.y); });
  }

  /**
   * A flat piece at any tilt, from its corner `o` along to `a` and up to `b`. The paint gets how far along
   * each edge a pixel is, 0 to 1. Below 0 leaves the pixel alone.
   */
  panel(o: P3, a: P3, b: P3, paint: number | ((u: number, v: number) => number)): void {
    const p = this.at(...o);
    const q = this.at(...a);
    const r = this.at(...b);
    const ax = q.x - p.x; const ay = q.y - p.y;
    const bx = r.x - p.x; const by = r.y - p.y;
    const det = ax * by - ay * bx;
    if (Math.abs(det) < 1e-6) return;
    const xs = [p.x, q.x, r.x, q.x + bx];
    const ys = [p.y, q.y, r.y, q.y + by];
    for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++) {
      for (let x = Math.floor(Math.min(...xs)); x <= Math.ceil(Math.max(...xs)); x++) {
        const dx = x + 0.5 - p.x;
        const dy = y + 0.5 - p.y;
        const u = (dx * by - dy * bx) / det;
        const v = (ax * dy - ay * dx) / det;
        if (u < 0 || v < 0 || u >= 1 || v >= 1) continue;
        this.set(x, y, typeof paint === 'number' ? paint : paint(u, v));
      }
    }
  }

  line(a: P3, b: P3, color: number, alpha = 1): void {
    const p = this.at(...a);
    const q = this.at(...b);
    this.buf.line(p.x, p.y, q.x, q.y, color, alpha);
  }

  /** An upright face along x at `y` (it looks toward greater y, down and left, into the light), from `z0` up to `z1`. */
  wallX(y: number, x0: number, x1: number, z0: number, z1: number, paint: number | FacePaint, alpha = 1): void {
    const from = Math.round((x0 - y) * PX_X);
    const to = Math.round((x1 - y) * PX_X);
    for (let wx = from; wx < to; wx++) {
      this.column(wx, Math.floor(wx / STEP + y * PX_X), (wx + 0.5) / PX_X + y, z0, z1, paint, alpha);
    }
  }

  /** An upright face along y at `x` (it looks toward greater x, down and right, and is in shade). `along` is still y. */
  wallY(x: number, y0: number, y1: number, z0: number, z1: number, paint: number | FacePaint, alpha = 1): void {
    const from = Math.round((x - y1) * PX_X);
    const to = Math.round((x - y0) * PX_X);
    for (let wx = from; wx < to; wx++) {
      this.column(wx, Math.floor(x * PX_X - (wx + 1) / STEP), x - (wx + 0.5) / PX_X, z0, z1, paint, alpha);
    }
  }

  private column(wx: number, base: number, along: number, z0: number, z1: number, paint: number | FacePaint, alpha: number): void {
    for (let z = z0; z < z1; z++) {
      const c = typeof paint === 'number' ? paint : paint(along, z - z0);
      if (c >= 0) this.set(wx - this.ox, base - z - this.oy, c, alpha);
    }
  }

  /** A box with its three visible faces: the top, the lit one toward +y and the shaded one toward +x. */
  box(x0: number, y0: number, x1: number, y1: number, z0: number, z1: number, top: number | ((x: number, y: number) => number), front: number | FacePaint, side: number | FacePaint): void {
    // The faces go a pixel past the edge and the top is laid over them, so no grass shows down the join.
    this.wallX(y1, x0, x1, z0, z1 + 1, front);
    this.wallY(x1, y0, y1, z0, z1 + 1, side);
    this.slab(x0, y0, x1, y1, z1, top);
  }

  /** Lay a sprite with its foot (sprite pixel fx, fy) on a point. */
  stamp(b: PixelBuffer, fx: number, fy: number, x: number, y: number, z = 0): void {
    const p = this.at(x, y, z);
    const x0 = Math.round(p.x) - fx;
    const y0 = Math.round(p.y) - fy;
    for (let j = 0, i = 0; j < b.h; j++) {
      for (let k = 0; k < b.w; k++, i += 4) {
        const a = b.data[i + 3]!;
        if (a) this.set(x0 + k, y0 + j, (b.data[i]! << 16) | (b.data[i + 1]! << 8) | b.data[i + 2]!, a / 255);
      }
    }
  }
}
