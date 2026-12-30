// src/match/aussie/view/venue/letters.ts — sign-writer's block capitals for the turf, the boards and the
// buildings. Each letter is a few strokes on a 4 by 6 grid with its corners cut, so one alphabet can be
// asked "how far is this point from the ink?" at any size: the fill is inside the stroke and the outline is
// the ring round it. Pure.

/** Strokes: runs of points (x 0..4 across, y 0..6 down), space separated; a slash starts a new run. */
const STROKES: Record<string, string> = {
  A: '06 01 10 30 41 46/03.4 43.4',
  B: '00 30 41 42 33 44 45 36 06 00/03 33',
  C: '41.4 41 30 10 01 05 16 36 45 44.6',
  D: '00 30 41 45 36 06 00',
  E: '40 00 06 46/03 33',
  F: '40 00 06/03 33',
  G: '41.4 41 30 10 01 05 16 36 45 43.2 2.53.2',
  H: '00 06/40 46/03 43',
  I: '20 26/0.80 3.20/0.86 3.26',
  J: '40 45 36 16 05 04.4',
  K: '00 06/40 0.63.4/1.62.6 46',
  L: '00 06 46',
  M: '06 00 0.40 23 3.60 40 46',
  N: '06 00 0.40 3.66 46 40',
  O: '10 30 41 45 36 16 05 01 10',
  P: '06 00 30 41 42.4 33.4 03.4',
  Q: '10 30 41 45 36 16 05 01 10/2.44.4 46.2',
  R: '06 00 30 41 42.2 33.2 03.2/23.2 46',
  S: '41.4 41 30 10 01 02 13 33 44 45 36 16 05 04.6',
  T: '00 40/20 26',
  U: '00 05 16 36 45 40',
  V: '00 03.4 26 43.4 40',
  W: '00 06 0.46 23.2 3.66 46 40',
  X: '00 46/40 06',
  Y: '00 01.6 23.2 41.6 40/23.2 26',
  Z: '00 40 41 05 06 46',
  '0': '10 30 41 45 36 16 05 01 10',
  '1': '0.81.2 20 26/0.76 3.36',
  '2': '01.5 01 10 30 41 42 05 06 46',
  '3': '01.2 01 10 30 41 42 33 44 45 36 16 05 04.8/1.43 33',
  '4': '30 04 44/36 30',
  '5': '40 00 02.6 32.6 43.6 45 36 16 05 04.8',
  '6': '41.2 41 30 10 01 05 16 36 45 43.6 32.6 02.6',
  '7': '00 40 41 1.64 1.66',
  '8': '10 30 41 42 33 44 45 36 16 05 04 13 02 01 10/13 33',
  '9': '43.4 13.4 02.4 01 10 30 41 45 36 16 05 04.8',
  '&': '46 0.61.6 0.60.8 1.30 2.30 30.8 31.6 04 05 16 2.46 44',
  "'": '20 21.6',
  '-': '0.83 3.23',
  '.': '25.8 26',
  '!': '20 23.8/25.8 26',
};

const GRID_W = 4;
const GRID_H = 6;
/** Half a stroke, on the letter grid. */
export const STROKE = 0.62;
/** From one letter's left edge to the next: four across, a stroke's width and a gap. */
const ADVANCE = GRID_W + STROKE * 2 + 0.75;
const NARROW: Record<string, number> = { I: 1.2, '1': 0.7, "'": 2.6, '.': 2.6, '!': 2.6, ' ': 2.2 };

type Seg = readonly [number, number, number, number];
const glyphs = new Map<string, readonly Seg[]>();

function glyph(ch: string): readonly Seg[] {
  let g = glyphs.get(ch);
  if (g) return g;
  const segs: Seg[] = [];
  for (const run of (STROKES[ch] ?? '').split('/')) {
    // A point is two numbers run together: one digit, or a digit and a decimal.
    const pts = run.split(' ').filter(Boolean).map((p) => {
      const m = /^(\d(?:\.\d)?)(\d(?:\.\d)?)$/.exec(p)!;
      return [Number(m[1]), Number(m[2])] as const;
    });
    for (let i = 0; i + 1 < pts.length; i++) segs.push([pts[i]![0], pts[i]![1], pts[i + 1]![0], pts[i + 1]![1]]);
  }
  glyphs.set(ch, (g = segs));
  return g;
}

/** Only what the alphabet has: capitals, digits and a little punctuation. */
export const tidy = (text: string): string =>
  text.normalize('NFKD').replace(/\p{M}/gu, '').toUpperCase().replace(/[‘’]/g, "'").replace(/[^A-Z0-9&'.! -]+/g, ' ').replace(/\s+/g, ' ').trim();

export interface Lettering {
  /** Overall size in letter-grid units, ink included. */
  w: number;
  h: number;
  /** Distance from the ink's middle at a point (0,0 is the top left of the ink); under STROKE is ink. */
  dist(u: number, v: number): number;
}

const cache = new Map<string, Lettering>();

/** Lay a line of text out. `dist` is cheap: it only looks at the letter under the point and its neighbours. */
export function lettering(raw: string): Lettering {
  const text = tidy(raw);
  const kept = cache.get(text);
  if (kept) return kept;
  const at: number[] = [];
  let x = 0;
  for (const ch of text) {
    const cut = NARROW[ch] ?? 0;
    at.push(x - cut / 2);
    x += ADVANCE - cut;
  }
  const w = Math.max(0, x - 0.75);
  const segs = [...text].map(glyph);
  const out: Lettering = {
    w,
    h: GRID_H + STROKE * 2,
    dist(u, v) {
      const py = v - STROKE;
      let best = 99;
      for (let i = 0; i < at.length; i++) {
        const px = u - STROKE - at[i]!;
        if (px < -1.8) break;
        if (px > GRID_W + 1.8) continue;
        for (const [ax, ay, bx, by] of segs[i]!) {
          const dx = bx - ax;
          const dy = by - ay;
          const n = dx * dx + dy * dy;
          const t = n ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / n)) : 0;
          const ex = Math.abs(px - ax - dx * t);
          const ey = Math.abs(py - ay - dy * t);
          // Square ends and cut corners: an octagon, not a round nib.
          const d = Math.max(ex, ey, (ex + ey) * 0.74);
          if (d < best) best = d;
        }
      }
      return best;
    },
  };
  if (cache.size > 64) cache.clear();
  cache.set(text, out);
  return out;
}
