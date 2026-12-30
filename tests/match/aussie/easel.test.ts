// The footballers' own canvas and store do less work than the family's painters for the same picture.
// Here both are given the same jobs, and every pixel has to agree.
import { describe, expect, it } from 'vitest';
import { ink, tools } from '../../../src/labs/art/chibi/ink';
import { PaintBuffer } from '../../../src/labs/art/chibi/paint';
import { reduce } from '../../../src/labs/art/chibi/scale';
import { brush, Easel } from '../../../src/match/aussie/view/art/footballer/easel';
import { pack, unpack } from '../../../src/match/aussie/view/art/footballer/pack';

const W = 256, H = 240;
/** Numbers to paint with, the same every time. */
function dice(seed: number): (n: number) => number {
  let s = seed;
  return (n) => {
    s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
    return (s >>> 8) % n;
  };
}
const words = (b: { data: Uint8ClampedArray }): Int32Array => new Int32Array(b.data.buffer, b.data.byteOffset, b.data.length / 4);
/** The first pixel they do not agree on; -1 if they do. */
const differs = (a: Int32Array, b: Int32Array): number => a.findIndex((w, i) => w !== b[i]);
const COLOURS = [0xd8392c, 0xf3c9a0, 0x263f73, 0xfffaf0, ink, 0x010101, 0x8fd93f];
/** Lines, blobs and combs of every shape, joints on halves of a pixel and all, a few of them off the edge. */
function daub(seed: number, over: number): [ours: Easel, theirs: PaintBuffer] {
  const ours = new Easel(W, H), theirs = new PaintBuffer(W, H);
  const roll = dice(seed);
  const a = brush(ours, (x, y, to) => {
    to[0] = x / 2;
    to[1] = y / 2;
    return to;
  });
  const b = tools(theirs, 0, 0, (x, y) => [x / 2, y / 2]);
  for (let i = 0; i < 24; i++) {
    const c = COLOURS[roll(COLOURS.length)]!, edge = COLOURS[roll(COLOURS.length)]!;
    const x = 60 + roll(2 * W - 120), y = 60 + roll(2 * H - 120), size = 4 + roll(over);
    const v = Array.from({ length: 2 * (3 + roll(14)) }, (_, k) => (k % 2 ? y : x) + roll(2 * size) - size);
    const how = roll(3);
    if (how === 0) { a.f(c, ...v); b.f(c, ...v); }
    else if (how === 1) { a.g(c, edge, ...v); b.g(c, edge, ...v); }
    else { a.l(c, ...v); b.l(c, ...v); }
  }
  return [ours, theirs];
}

describe('the easel', () => {
  it('fills, strokes, outlines and halves as the family does, to the pixel', () => {
    for (let seed = 1; seed < 60; seed++) {
      const [ours, theirs] = daub(seed, 50);
      expect(differs(words(ours), words(theirs)), `painted, ${seed}`).toBe(-1);
      const small = new Int32Array((W / 2) * (H / 2));
      const box = ours.half(small);
      theirs.outline(ink);
      const want = words(reduce(theirs, 2));
      expect(differs(small, want), `halved, ${seed}`).toBe(-1);
      // The box is the least one there is.
      const at = [...want.keys()].filter((i) => want[i] !== 0);
      const xs = at.map((i) => i % (W / 2)), ys = at.map((i) => Math.floor(i / (W / 2)));
      expect(box).toEqual({ x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs) + 1, y1: Math.max(...ys) + 1 });
    }
  });
  it('clips what goes over the edge', () => {
    for (let seed = 1; seed < 40; seed++) {
      const [ours, theirs] = daub(seed, 400);
      expect(differs(words(ours), words(theirs)), `${seed}`).toBe(-1);
    }
  });
  it('wipes clean', () => {
    const [ours] = daub(7, 120);
    ours.wipe();
    expect(words(ours).every((w) => w === 0)).toBe(true);
  });
  it('puts a picture away and gets the same one back, either way round', () => {
    const [ours] = daub(3, 60);
    const small = new Int32Array((W / 2) * (H / 2));
    const box = ours.half(small);
    const kept = pack(small, W / 2, box);
    expect(kept.bytes).toBeLessThan(small.length);
    const back = new Int32Array(small.length);
    expect(unpack(kept, back, W / 2)).toEqual(box);
    expect(differs(back, small)).toBe(-1);
    back.fill(0);
    const turned = unpack(kept, back, W / 2, true);
    expect([turned.x0, turned.x1]).toEqual([W / 2 - box.x1, W / 2 - box.x0]);
    for (let y = 0; y < H / 2; y++) back.subarray((y * W) / 2, ((y + 1) * W) / 2).reverse();
    expect(differs(back, small)).toBe(-1);
  });
});
