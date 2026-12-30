// src/match/aussie/view/art/footballer/pack.ts — a painted man put away small: his colours once, and for
// each row of him where it starts, how long it is and which colour each pixel has. About two kilobytes,
// where the picture itself is sixty. It is the rugby match's way (labs/art/trial/codec.ts), kept with the
// box he fills, so nobody has to look for him again, and undone without making anything new.
import type { Box } from './easel';

export interface Packed {
  readonly box: Box;
  /** Row by row: the first pixel's column, how many there are, and each one's place in `colours`, from 1; 0 is bare. */
  readonly rows: Uint8Array;
  readonly colours: Int32Array;
  readonly bytes: number;
}

/** The most colours a picture can have. A footballer has about sixty. */
const MOST = 255;
/** Which place a colour has: an open table, emptied after every picture. */
const SLOTS = 1024;
const known = new Int32Array(SLOTS);
const place = new Uint8Array(SLOTS);
const slotOf = (c: number): number => (Math.imul(c, 0x9e3779b1) >>> 22) & (SLOTS - 1);
const colours = new Int32Array(MOST);
let scratch = new Uint8Array(4096);

/** Pack what is in `box` of a picture `wide` pixels across. */
export function pack(px: Int32Array, wide: number, box: Box): Packed {
  const { x0, y0, x1, y1 } = box;
  const room = (x1 - x0 + 2) * (y1 - y0);
  if (scratch.length < room) scratch = new Uint8Array(room);
  let n = 0, many = 0, last = 0, index = 0;
  for (let y = y0; y < y1; y++) {
    const row = y * wide;
    let from = row + x0, to = row + x1;
    while (from < to && px[from] === 0) from++;
    while (to > from && px[to - 1] === 0) to--;
    scratch[n++] = from - row;
    scratch[n++] = to - from;
    for (let i = from; i < to; i++) {
      const c = px[i]!;
      if (c === 0) {
        scratch[n++] = 0;
        continue;
      }
      if (c !== last) {
        let s = slotOf(c);
        while (known[s] !== 0 && known[s] !== c) s = (s + 1) & (SLOTS - 1);
        if (known[s] === 0) {
          if (many === MOST) throw new Error('A footballer in more than ' + MOST + ' colours');
          known[s] = c;
          colours[many++] = c;
          place[s] = many;
        }
        last = c;
        index = place[s]!;
      }
      scratch[n++] = index;
    }
  }
  known.fill(0);
  return { box, rows: scratch.slice(0, n), colours: colours.slice(0, many), bytes: n + many * 4 };
}

/** Put it on a clean picture, turned over if he is going the other way. Returns the box he fills. */
export function unpack({ box, rows, colours: ink }: Packed, px: Int32Array, wide: number, turned = false): Box {
  let n = 0;
  for (let y = box.y0; y < box.y1; y++) {
    const from = rows[n++]!;
    let left = rows[n++]!;
    const step = turned ? -1 : 1;
    let i = y * wide + (turned ? wide - 1 - from : from);
    for (; left > 0; left--, i += step) {
      const k = rows[n++]!;
      if (k !== 0) px[i] = ink[k - 1]!;
    }
  }
  return turned ? { x0: wide - box.x1, y0: box.y0, x1: wide - box.x0, y1: box.y1 } : box;
}
