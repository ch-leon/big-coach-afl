import { describe, expect, it } from 'vitest';
import { aussieLayout, BOARD_H, clampLabel, corners, FIGURE_PX, fromScreen, GROUND, insideRect, NO_INSETS, snapPx, toScreen, windowAt, type Insets, type Viewport } from '../../../src/match/aussie/view/layout';
import { toField, toWorld } from '../../../src/match/aussie/view/project';
import { halfWidthAt } from '../../../src/match/aussie/ground';
import { densityFor } from '../../../src/world/viewport';

export const NOTCH: Insets = { top: 0, right: 47, bottom: 21, left: 47 };
const phones: [string, Viewport, number, Insets][] = [];
for (const dpr of [2, 2.625, 3]) {
  for (const [name, vp, safe] of [
    ['844x390', { w: 844, h: 390 }, NO_INSETS], ['844x340', { w: 844, h: 340 }, NO_INSETS], ['750x369 clear', { w: 844, h: 390 }, NOTCH], ['750x319 clear', { w: 844, h: 340 }, NOTCH],
    ['800x360', { w: 800, h: 360 }, NO_INSETS], ['667x375', { w: 667, h: 375 }, NO_INSETS],
  ] as const) phones.push([`${name} at ${dpr}`, vp, dpr, safe]);
}

describe('the screen', () => {
  it.each(phones)('gives the ground the whole width and men a decent size: %s', (_, vp, dpr, safe) => {
    const l = aussieLayout(vp, safe, densityFor(dpr));
    // The other game halves its men on a phone a few px short. Not here.
    expect(l.zoom).toBe(2);
    expect(FIGURE_PX * l.artPx).toBeGreaterThanOrEqual(37);
    expect(FIGURE_PX * l.artPx).toBeLessThanOrEqual(57);
    expect(l.field).toEqual({ x: 0, y: BOARD_H, w: vp.w, h: vp.h - BOARD_H });
    // Never more to show than has been painted.
    expect(l.view.w).toBeLessThanOrEqual(GROUND.w);
    expect(l.view.h).toBeLessThanOrEqual(GROUND.h);
    for (const c of corners(l)) {
      expect(insideRect(l.clear, { x: c.x, y: c.y })).toBe(true);
      expect(insideRect(l.clear, { x: c.x + c.w, y: c.y + c.h })).toBe(true);
    }
  });

  it.each(phones)('has corners that keep out of each other’s way: %s', (_, vp, dpr, safe) => {
    const all = corners(aussieLayout(vp, safe, densityFor(dpr)));
    for (const a of all) for (const b of all) if (a !== b) expect(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h).toBe(false);
  });

  it('never has less than one canvas px to an art px, whatever it is given', () => {
    for (const vp of [{ w: 1, h: 1 }, { w: 320, h: 180 }, { w: 390, h: 844 }, { w: 2560, h: 1440 }]) for (const d of [0, 1, 1.25, 2, 3]) {
      const l = aussieLayout(vp, undefined, d);
      expect(Number.isInteger(l.zoom)).toBe(true);
      expect(l.zoom).toBeGreaterThanOrEqual(1);
      expect(l.view.w > 0 && l.view.h > 0 && Number.isFinite(l.artPx)).toBe(true);
    }
  });

  it('finds the same place on the way there and back', () => {
    const l = aussieLayout({ w: 844, h: 390 }, NOTCH, 1.5);
    const cam = { x: 312, y: 407 };
    for (const lean of [0, 0.2]) {
      const p = toScreen(l, cam, { x: 280, y: 390 }, lean);
      const w = fromScreen(l, cam, p, lean);
      expect(w.x).toBeCloseTo(280, 6);
      expect(w.y).toBeCloseTo(390, 6);
      const r = windowAt(l, cam, lean);
      expect(toScreen(l, cam, { x: r.x, y: r.y }, lean).x).toBeCloseTo(l.field.x, 6);
      expect(toScreen(l, cam, { x: r.x, y: r.y }, lean).y).toBeCloseTo(l.field.y, 6);
    }
    expect(snapPx(l, 10.26) * l.zoom).toBe(Math.round(10.26 * l.zoom));
    expect(clampLabel({ x: 0, y: 0, w: 100, h: 50 }, { x: 99, y: -4 }, 20, 10)).toEqual({ x: 90, y: 5 });
  });

  it('has the whole oval on the painted ground, and the same place in metres', () => {
    for (let x = 0; x <= 100; x += 5) for (const s of [-1, 1]) {
      const y = 38 + s * halfWidthAt(x);
      const w = toWorld(x, y);
      expect(insideRect(GROUND, w, 100)).toBe(true);
      const back = toField(w.x, w.y);
      expect(back.x).toBeCloseTo(x, 9);
      expect(back.y).toBeCloseTo(y, 9);
    }
  });
});
