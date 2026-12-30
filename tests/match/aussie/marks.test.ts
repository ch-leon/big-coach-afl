import { describe, expect, it } from 'vitest';
import { TEAMS } from '../../../src/match/aussie/sheets';
import type { Puff } from '../../../src/match/aussie/view/contracts';
import { chipUnit, edgeChip, paintChip } from '../../../src/match/aussie/view/edge';
import { aussieLayout, corners, FIGURE_PX, windowAt, type Rect } from '../../../src/match/aussie/view/layout';
import { closing, dotted, MARK, markSheet, meantFor, puffBits, shotArc } from '../../../src/match/aussie/view/marks';
import { toWorld } from '../../../src/match/aussie/view/project';
import { ticksOf } from './match';

const NOTCH = { top: 0, right: 47, bottom: 21, left: 47 };

describe('where a kick is coming down', () => {
  it('closes on the spot, and is there as the ball is', () => {
    let was = Infinity;
    for (let k = 0; k <= 1.001; k += 0.05) {
      expect(closing(k)).toBeLessThanOrEqual(was);
      was = closing(k);
    }
    expect(closing(0)).toBe(MARK.from);
    expect(closing(1)).toBe(MARK.to);
  });
  it('is joined to the ball by dots that keep off both ends and run toward it', () => {
    const a = { x: 0, y: 0 };
    const b = { x: 300, y: 60 };
    const d = dotted(a, b, 1);
    expect(d.length).toBeGreaterThan(15);
    for (const p of d) {
      expect(p.x).toBeGreaterThan(3);
      expect(p.x).toBeLessThan(290);
      expect(p.y / p.x).toBeCloseTo(0.2, 6);
      expect(p.alpha).toBeGreaterThan(0);
    }
    expect(dotted(a, b, 1.05)[0]!.x).toBeGreaterThan(d[0]!.x);
    expect(dotted(a, a, 1)).toEqual([]);
  });
  it('is meant for somebody from the moment he shapes to kick it', () => {
    let before = 0;
    let kicks = 0;
    const all = ticksOf(44);
    for (let i = 5; i < all.length; i++) {
      const s = all[i]!;
      if (s.ball.kind !== 'air' || s.ball.what !== 'kick' || s.ball.t0 !== s.tick) continue;
      kicks++;
      if (meantFor(all[i - 3]!) === s.ball.target) before++;
    }
    expect(kicks).toBeGreaterThan(20);
    expect(before / kicks).toBeGreaterThan(0.95);
  });
});

describe('the line of a set shot', () => {
  it.each([['home', 78, 24], ['away', 25, 60]] as const)('runs from his boot, over the top and between the posts: %s', (side, x, y) => {
    const arc = shotArc({ x, y }, side);
    expect(arc).toHaveLength(MARK.arcDots);
    const end = arc[arc.length - 1]!;
    const goal = toWorld(side === 'home' ? 100 : 0, 38);
    expect([end.x, end.ground]).toEqual([goal.x, goal.y]);
    expect(end.up).toBeCloseTo(MARK.goalUp, 6);
    expect(Math.max(...arc.map((d) => d.up))).toBeGreaterThan(MARK.goalUp + 10);
    // Drawn on from him, not all at once.
    expect(shotArc({ x, y }, side, 0.5).length).toBe(Math.floor(MARK.arcDots / 2));
  });
});

describe('what comes up off the grass', () => {
  it.each(['dust', 'turf', 'thump'] as const)('is the same every time, and settles: %s', (kind) => {
    const p: Puff = { kind, x: 120, ground: 440, at: 300 };
    expect(puffBits(p, 0.1)).toEqual(puffBits(p, 0.1));
    expect(puffBits(p, 0.1).length).toBeGreaterThan(0);
    expect(puffBits(p, -0.01)).toEqual([]);
    expect(puffBits(p, MARK[kind])).toEqual([]);
    const { frames } = markSheet({ home: TEAMS.local!.kit, away: TEAMS.mallee!.kit });
    const names = new Set(frames.map((f) => f.name));
    for (let t = 0; t < MARK[kind]; t += 0.03) for (const b of puffBits(p, t)) {
      expect(names.has(b.frame)).toBe(true);
      expect(b.alpha).toBeGreaterThanOrEqual(0);
      expect(Math.hypot(b.x - p.x, b.y - p.ground)).toBeLessThan(60);
    }
  });
});

describe('the sheet of them', () => {
  it('has every mark for both sides, on a texture any phone takes, none over another', () => {
    const { buf, frames } = markSheet({ home: TEAMS.local!.kit, away: TEAMS.mallee!.kit });
    expect(buf.w).toBeLessThanOrEqual(1024);
    expect(buf.h).toBeLessThanOrEqual(2048);
    for (const f of frames) {
      expect(f.x + f.w <= buf.w && f.y + f.h <= buf.h, f.name).toBe(true);
      for (const o of frames) if (o !== f) expect(f.x < o.x + o.w && o.x < f.x + f.w && f.y < o.y + o.h && o.y < f.y + f.h, `${f.name} ${o.name}`).toBe(false);
      let on = 0;
      for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) if (buf.get(f.x + x, f.y + y).alpha) on++;
      expect(on, f.name).toBeGreaterThan(5);
    }
  });
});

describe('a man out of the picture', () => {
  const l = aussieLayout({ w: 844, h: 340 }, NOTCH, 1.5);
  const w = windowAt(l, { x: 120, y: 440 });
  const hits = (c: { x: number; y: number }, r: Rect): boolean => c.x > r.x - 17 && c.x < r.x + r.w + 17 && c.y > r.y - 17 && c.y < r.y + r.h + 17;
  it('has a chip on the edge of the glass, his way, off the map and the buttons', () => {
    let shown = 0;
    for (let a = 0; a < 360; a += 3) for (const far of [330, 700]) {
      const at = { x: 120 + Math.cos((a * Math.PI) / 180) * far, y: 440 + Math.sin((a * Math.PI) / 180) * far };
      const c = edgeChip(l, w, at, 0);
      if (!c) continue;
      shown++;
      expect(c.x - 16 >= l.clear.x && c.x + 16 <= l.clear.x + l.clear.w && c.y - 16 >= l.clear.y && c.y + 16 <= l.clear.y + l.clear.h, `${a}`).toBe(true);
      expect(corners(l).some((r) => hits(c, r)), `${a} at ${far}: ${c.x.toFixed(0)},${c.y.toFixed(0)}`).toBe(false);
      const nub = (c.turn / 16) * 2 * Math.PI;
      const px = { x: l.field.x + (at.x - w.x) * l.artPx - c.x, y: l.field.y + (at.y - w.y) * l.artPx - c.y };
      expect((Math.cos(nub) * px.x + Math.sin(nub) * px.y) / Math.hypot(px.x, px.y)).toBeGreaterThan(0.97);
    }
    expect(shown).toBeGreaterThan(200);
  });
  it('has none when he can be seen, and one above the cards when they are up', () => {
    expect(edgeChip(l, w, { x: 120, y: 440 })).toBeNull();
    expect(edgeChip(l, w, { x: 120, y: 500 })).toBeNull();
    expect(edgeChip(l, w, { x: 120, y: 500 }, 90)!.y).toBeLessThan(l.clear.y + l.clear.h - 90);
  });
  it('has a number on it big enough to read, on any screen', () => {
    for (const d of [1, 1.3125, 1.5, 2]) {
      const u = chipUnit(d);
      expect((7 * u) / d).toBeGreaterThanOrEqual(12);
      expect(paintChip(23, 3, u, TEAMS.local!.kit).w / d).toBeLessThan(FIGURE_PX * 1.6);
    }
  });
});
