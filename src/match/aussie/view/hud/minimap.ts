// src/match/aussie/view/hud/minimap.ts — the whole ground in the corner, leaning the same way as the picture
// so left is left: every man a dot, yours on top with a white edge, the ball, where a kick is coming down,
// and the part of the ground on screen now.
import type { Vec } from '../../../core/vec';
import { ARC, CENTRE, LENGTH, halfWidthAt, POST_GAP, type Side } from '../../ground';
import { ballPlace, goingTo, type AussieSnapshot } from '../../snapshot';
import type { HudFrame } from '../contracts';
import type { AussieLayout, Rect } from '../layout';
import { toWorld } from '../project';
import { glow, hex, put, type Teams } from './host';

/** Room round the ground inside its corner, CSS px. */
const PAD = 5;
/** Two men who would share a dot stand this far apart, CSS px. */
const APART = 4;

const OUTLINE: readonly Vec[] = [
  ...Array.from({ length: 41 }, (_, i) => ({ x: (i / 40) * LENGTH, y: CENTRE.y - halfWidthAt((i / 40) * LENGTH) })),
  ...Array.from({ length: 41 }, (_, i) => ({ x: (1 - i / 40) * LENGTH, y: CENTRE.y + halfWidthAt((1 - i / 40) * LENGTH) })),
];
const WORLD = ((): Rect => {
  const w = OUTLINE.map((p) => toWorld(p.x, p.y));
  const x = Math.min(...w.map((p) => p.x));
  const y = Math.min(...w.map((p) => p.y));
  return { x, y, w: Math.max(...w.map((p) => p.x)) - x, h: Math.max(...w.map((p) => p.y)) - y };
})();

/** World px to the map's own px, for a map of this size. */
export function mapScale(size: { w: number; h: number }): (p: Vec) => Vec {
  const k = Math.min((size.w - PAD * 2) / WORLD.w, (size.h - PAD * 2) / WORLD.h);
  const left = (size.w - WORLD.w * k) / 2;
  const top = (size.h - WORLD.h * k) / 2;
  return (p) => ({ x: left + (p.x - WORLD.x) * k, y: top + (p.y - WORLD.y) * k });
}

/** Your men where they are, and any rival standing on one nudged off him so both can be counted. */
export function dotsAt(s: Pick<AussieSnapshot, 'men'>, front: Side, to: (p: Vec) => Vec): { id: number; side: Side; at: Vec }[] {
  const at = (v: Vec): Vec => to(toWorld(v.x, v.y));
  const ours = s.men.filter((m) => m.side === front).map((m) => ({ id: m.id, side: m.side, at: at(m.at) }));
  const theirs = s.men.filter((m) => m.side !== front).map((m) => {
    const p = at(m.at);
    let near: Vec | null = null;
    let d = APART;
    for (const o of ours) {
      const n = Math.hypot(o.at.x - p.x, o.at.y - p.y);
      if (n < d) [near, d] = [o.at, n];
    }
    if (near) {
      const [dx, dy] = d < 0.01 ? [1, 0] : [(p.x - near.x) / d, (p.y - near.y) / d];
      return { id: m.id, side: m.side, at: { x: near.x + dx * APART, y: near.y + dy * APART } };
    }
    return { id: m.id, side: m.side, at: p };
  });
  return [...theirs, ...ours];
}

export class Minimap {
  private readonly canvas = document.createElement('canvas');
  private ctx: CanvasRenderingContext2D | null = null;
  private ground: HTMLCanvasElement | null = null;
  private to: (p: Vec) => Vec = (p) => p;
  private size = { w: 0, h: 0 };
  private last = '';

  constructor(parent: HTMLElement, private readonly teams: Teams, private readonly front: Side) {
    this.canvas.className = 'ah-map';
    this.canvas.setAttribute('aria-hidden', 'true');
    parent.append(this.canvas);
  }
  relayout(l: AussieLayout): void {
    put(this.canvas, l.map);
    const d = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
    this.size = { w: l.map.w, h: l.map.h };
    this.to = mapScale(this.size);
    for (const c of [this.canvas, (this.ground = document.createElement('canvas'))]) {
      c.width = Math.round(l.map.w * d);
      c.height = Math.round(l.map.h * d);
    }
    this.ctx = this.canvas.getContext('2d');
    this.ctx?.scale(d, d);
    this.last = '';
    this.ground = this.ctx ? this.paintGround(this.ground!, d) : null;
  }

  /** The grass and the lines, once. */
  private paintGround(canvas: HTMLCanvasElement, d: number): HTMLCanvasElement {
    const c = canvas.getContext('2d')!;
    c.scale(d, d);
    const path = (points: readonly Vec[]): void => {
      c.beginPath();
      for (const p of points) {
        const m = this.to(toWorld(p.x, p.y));
        c.lineTo(m.x, m.y);
      }
    };
    path(OUTLINE);
    c.closePath();
    c.fillStyle = '#2f7a35';
    c.fill();
    c.save();
    c.clip();
    // The mower's bands, the same way they run on the real one.
    c.fillStyle = '#ffffff12';
    for (let x = 0; x < LENGTH; x += 20) {
      path([{ x, y: -5 }, { x: x + 10, y: -5 }, { x: x + 10, y: 81 }, { x, y: 81 }]);
      c.fill();
    }
    c.strokeStyle = '#ffffff8c';
    c.lineWidth = 0.9;
    for (const end of [0, LENGTH]) {
      path(Array.from({ length: 25 }, (_, i) => {
        const a = (i / 24 - 0.5) * Math.PI;
        return { x: end + (end ? -1 : 1) * Math.cos(a) * ARC, y: CENTRE.y + Math.sin(a) * ARC };
      }));
      c.stroke();
    }
    path([{ x: 34, y: 22 }, { x: 66, y: 22 }, { x: 66, y: 54 }, { x: 34, y: 54 }]);
    c.closePath();
    c.stroke();
    c.restore();
    path(OUTLINE);
    c.closePath();
    c.strokeStyle = '#fff';
    c.lineWidth = 1.2;
    c.stroke();
    return canvas;
  }

  sync(s: AussieSnapshot, f: HudFrame): void {
    const c = this.ctx;
    if (!c || !this.ground) return;
    const w = f.window;
    const key = `${s.tick}:${f.time.toFixed(1)}:${Math.round(w.x)}:${Math.round(w.y)}:${Math.round(w.w)}`;
    if (key === this.last) return;
    this.last = key;
    c.clearRect(0, 0, this.size.w, this.size.h);
    c.drawImage(this.ground, 0, 0, this.size.w, this.size.h);

    // Each end belongs to whoever kicks at it.
    for (const side of ['home', 'away'] as const) {
      const x = s.attack[side] > 0 ? LENGTH : 0;
      const [a, b] = [-1, 1].map((k) => this.to(toWorld(x, CENTRE.y + k * POST_GAP * 1.5))) as [Vec, Vec];
      c.strokeStyle = '#05070d';
      c.lineWidth = 5;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(a.x, a.y);
      c.lineTo(b.x, b.y);
      c.stroke();
      c.strokeStyle = hex(glow(this.teams[side].kit));
      c.lineWidth = 3;
      c.stroke();
    }

    const p = this.to(w);
    const q = this.to({ x: w.x + w.w, y: w.y + w.h });
    const [x0, y0, x1, y1] = [Math.max(1, p.x), Math.max(1, p.y), Math.min(this.size.w - 1, q.x), Math.min(this.size.h - 1, q.y)];
    if (x1 > x0 && y1 > y0) {
      c.fillStyle = '#ffffff1f';
      c.fillRect(x0, y0, x1 - x0, y1 - y0);
      c.strokeStyle = '#ffffffd0';
      c.lineWidth = 1;
      c.strokeRect(Math.round(x0) + 0.5, Math.round(y0) + 0.5, Math.round(x1 - x0) - 1, Math.round(y1 - y0) - 1);
    }

    for (const d of dotsAt(s, this.front, this.to)) {
      const ours = d.side === this.front;
      c.beginPath();
      c.arc(d.at.x, d.at.y, ours ? 2.7 : 2.3, 0, Math.PI * 2);
      c.fillStyle = hex(this.teams[d.side].kit.main);
      c.fill();
      c.strokeStyle = ours ? '#fff' : '#05070d';
      c.lineWidth = 1;
      c.stroke();
    }

    const ball = ballPlace(s.ball, f.time, s.men);
    const at = this.to(toWorld(ball.at.x, ball.at.y));
    const going = goingTo(s);
    if (going) {
      const to = this.to(toWorld(going.x, going.y));
      c.strokeStyle = '#ffd23d';
      c.lineWidth = 1.3;
      c.setLineDash([2.5, 2]);
      c.beginPath();
      c.moveTo(at.x, at.y);
      c.lineTo(to.x, to.y);
      c.stroke();
      c.setLineDash([]);
      c.beginPath();
      c.ellipse(to.x, to.y, 5, 2.5, 0, 0, Math.PI * 2);
      c.stroke();
    }
    c.beginPath();
    c.arc(at.x, at.y, 3, 0, Math.PI * 2);
    c.fillStyle = '#ffd23d';
    c.fill();
    c.strokeStyle = '#05070d';
    c.lineWidth = 1.4;
    c.stroke();
  }
}
