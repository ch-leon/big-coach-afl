import { describe, expect, it } from 'vitest';
import type { Facing } from '../../../src/match/aussie/view/contracts';
import { faceToward, hash, hashName, sameFacing, turnBy } from '../../../src/match/aussie/view/look';

const front: Facing = { view: 'front', left: false };
const all: Facing[] = (['front', 'side', 'back'] as const).flatMap((view) => [{ view, left: false }, { view, left: true }]);
/** A direction on the grass that is seen at this many degrees on screen, clockwise from right. */
const seenAt = (deg: number): { x: number; y: number } => {
  const [sx, sy] = [Math.cos((deg * Math.PI) / 180) / 10, Math.sin((deg * Math.PI) / 180) / 5];
  return { x: (sx + sy) / 2, y: (sy - sx) / 2 };
};

describe('which way a man is turned', () => {
  it('toward the goals he is seen three-quarters on: home from the front, away from the back', () => {
    expect(faceToward({ x: 1, y: 0 }, front)).toEqual({ view: 'front', left: false });
    expect(faceToward({ x: -1, y: 0 }, front)).toEqual({ view: 'back', left: true });
    expect(faceToward({ x: 0, y: 1 }, front)).toEqual({ view: 'front', left: true });
    expect(faceToward({ x: 0, y: -1 }, front)).toEqual({ view: 'back', left: false });
  });
  it('is side-on along the screen, and keeps his left and right going straight up or down it', () => {
    expect(faceToward({ x: 1, y: -1 }, front)).toEqual({ view: 'side', left: false });
    expect(faceToward({ x: -1, y: 1 }, front)).toEqual({ view: 'side', left: true });
    for (const left of [true, false]) expect(faceToward({ x: 1, y: 1 }, { view: 'side', left })).toEqual({ view: 'front', left });
  });
  it('stays as he was with nowhere to look', () => {
    for (const was of all) expect(faceToward({ x: 0, y: 0 }, was)).toEqual(was);
  });
  it('does not flicker on the edge of a view', () => {
    // In between the two bands he stays whichever he was.
    const d = seenAt(18);
    expect(faceToward(d, front).view).toBe('front');
    expect(faceToward(d, { view: 'side', left: false }).view).toBe('side');
    for (const mid of [18, -18, 90, 270]) {
      let was = faceToward(seenAt(mid), front);
      let turns = 0;
      for (let i = 0; i < 40; i++) {
        const now = faceToward(seenAt(mid + (i % 2 ? 1.5 : -1.5)), was);
        if (!sameFacing(now, was)) turns++;
        was = now;
      }
      expect(turns, `${mid} degrees`).toBeLessThanOrEqual(1);
    }
  });
});

describe('coming round', () => {
  it('goes a sixth at a time, the short way, and gets there in three', () => {
    for (const from of all) for (const to of all) {
      let at = from;
      let steps = 0;
      while (!sameFacing(at, to) && steps < 9) {
        at = turnBy(at, to, 1);
        steps++;
      }
      expect(steps).toBeLessThanOrEqual(3);
      expect(turnBy(from, to, 3)).toEqual(to);
    }
  });
  it('turns right round by the front, where his face is', () => {
    expect(turnBy({ view: 'side', left: false }, { view: 'side', left: true }, 1).view).toBe('front');
    expect(turnBy({ view: 'side', left: true }, { view: 'side', left: false }, 1).view).toBe('front');
  });
});

describe('habits', () => {
  it('are the same every time and spread evenly', () => {
    expect(hash(4, 7)).toBe(hash(4, 7));
    expect(hashName('Bluey Trout')).toBe(hashName('Bluey Trout'));
    for (const n of [2, 3, 5, 12]) {
      const count = new Array<number>(n).fill(0);
      for (let i = 0; i < 1200; i++) count[hash(i, 3) % n]!++;
      expect(Math.min(...count), `of ${n}`).toBeGreaterThan((1200 / n) * 0.65);
    }
  });
});
