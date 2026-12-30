// src/match/aussie/view/venue/seats.ts — who came and where they are: the benches in the stand, the rugs on
// the hill, the tailgates, the queue for a snag, and everybody leaning on the fence. The near ones only
// stand where the play is clear over their heads, arms up and all. Pure.
import { noise2 } from '../../../../art/pixel';
import type { ClubPaint } from '../contracts';
import { toWorld } from '../project';
import { CAR_L, TAILGATE_Z } from './cars';
import { paintLegs, type Legs } from './people';
import type { VenueCanvas } from './canvas';
import { RUG_ROOM, rugs } from './hill';
import { AISLE, AISLES, BENCH_BACK, BENCHES, CANTEEN, GATE, headroom, HILL, isNear, KIDS, LEAN, rim, ROOMS, rowY, rowZ, SIZZLE, STAND, TOWERS } from './plan';
import { farCars, nearCars, parked, turn } from './site';
import { VERANDAH_Y } from './rooms';

/** Metres from one to the next. */
export const APART = 1.37;
export type Place = 'stand' | 'hill' | 'fence' | 'tailgate' | 'rooms' | 'near' | 'bench';
export interface Seat {
  /** Where his waist is, world px, and the grass he is over, metres. */
  x: number;
  y: number;
  at: { x: number; y: number };
  view: 'front' | 'back';
  bay: 'home' | 'away' | 'mixed';
  /** His own number, 0 to 1: his shirt, his face and how soon he is up. */
  r: number;
  along: number;
  place: Place;
  legs: Legs;
  /** One of the big flags. */
  flag: boolean;
  /** In the club's own colours, whatever his number says. */
  shirt?: 0 | 2;
}

/** A standing man's waist, pixels up; and at the near fence, where everybody leans a bit lower. */
const WAIST = 14;
const NEAR_WAIST = 12;
/** A fan at full stretch and off the ground: the most he ever takes up over his waist. */
const REACH = 32;

/** Clear picture over somebody's whole width, world px: he is sixteen wide, and the line slopes. */
const over = (p: { x: number; y: number }): number => Math.min(headroom(p.x - 0.4, p.y + 0.4), headroom(p.x + 0.4, p.y - 0.4));

export function seats(home: ClubPaint, away: ClubPaint): Seat[] {
  const out: Seat[] = [];
  const add = (x: number, y: number, z: number, place: Place, legs: Legs, bay: Seat['bay'], more: Partial<Seat> = {}): void => {
    const w = toWorld(x, y);
    const n = out.length;
    out.push({
      x: Math.round(w.x), y: Math.round(w.y - z), at: { x, y }, view: isNear(x, y) ? 'back' : 'front', bay,
      r: Math.min(0.999999, noise2(n, 1, 601) * 0.98 + noise2(n, 2, 601) * 0.02), along: Math.max(0, Math.min(1, (turn(x, y) - 0.44) / 0.5)), place, legs, flag: false, ...more,
    });
  };
  const clear = (x: number, y: number, gap: number): boolean => out.every((s) => (s.at.x - x) ** 2 + (s.at.y - y) ** 2 > gap * gap);

  // The stand: every seat a place on a bench, bar the ones who are at the bar.
  for (let k = STAND.rows - 1; k >= 0; k--) {
    const blocks = [STAND.x0, ...AISLES.flatMap((a) => [a - AISLE, a + AISLE]), STAND.x1];
    for (let b = 0; b < blocks.length; b += 2) {
      const [from, to] = [blocks[b]! + 0.25, blocks[b + 1]! - 0.25];
      const n = Math.floor((to - from) / APART);
      for (let i = 0; i < n; i++) {
        if (noise2(i + b * 40, k, 611) < 0.02) continue;
        const x = from + ((i + 0.5) * (to - from)) / n;
        add(x, rowY(k) - STAND.deep * 0.44, rowZ(k) + 1, 'stand', 'none', x > STAND.x1 - 9 ? 'away' : 'home');
      }
    }
  }
  // The hill, a rug at a time, and the flags.
  rugs(home, away).forEach((g, i) => {
    for (let j = 0; j < g.who; j++) {
      const a = (j - (g.who - 1) / 2) * RUG_ROOM;
      add(g.x + g.tx * a, g.y + g.ty * a, g.z + 4, 'hill', 'rug', i % 5 === 3 ? 'away' : 'home', { flag: j === 0 && i % 9 === 4 });
    }
  });
  // The tailgates.
  const far = farCars();
  for (const c of far) {
    if (c.kind !== 'ute') continue;
    for (const s of c.seed % 3 ? [-0.52, 0.52] : [0.1]) add(c.x + CAR_L / 2 + 0.3, c.y + s, TAILGATE_Z + 1, 'tailgate', 'dangle', 'away');
  }
  // Leaning on the far fence, in knots with gaps between them; and a second row where there is something to see.
  for (const [row, share] of [[0, 0.84], [1, 0.7]] as const) {
    for (let i = 0; i < 260; i++) {
      const t = 0.43 + i * 0.0021;
      if (t > 0.93) break;
      const p = rim(t, LEAN + row * 1.2 + noise2(i, row, 621) * 0.25);
      if (isNear(p.x, p.y) || !clear(p.x, p.y, APART * 0.9)) continue;
      // Not through the gate, nor standing in front of the grandstand, where they would hear about it.
      if (Math.abs(p.x - GATE.x) < GATE.half + 1.5 || (p.x > STAND.x0 - 2 && p.x < STAND.x1 + 1)) continue;
      if (noise2(i >> 2, row, 627) > share || noise2(i, row, 629) > 0.86 || (t > 0.79 && (row > 0 || noise2(i, 5, 629) < 0.3)) || parked(far, p.x, p.y, 0.2)) continue;
      if (row && t > HILL.t0 - 0.01 && t < HILL.t1 + 0.01) continue;
      add(p.x, p.y, WAIST, 'fence', 'stand', t < 0.54 ? 'away' : t > 0.86 ? 'mixed' : 'home');
    }
  }
  // A quiet one out from under the verandah, where you can see their faces, the bar's overflow, the canteen's queue and the sizzle's.
  for (let i = 0; i < 9; i++) if (i < 3 || i > 5) add(ROOMS.x0 + 1 + i * 1.55, VERANDAH_Y + 1.1 + (i & 1) * 0.5, WAIST, 'rooms', 'stand', 'home');
  for (const [i, x, y] of [[0, 88.4, 5.6], [1, 89.4, 6.6], [2, 97.6, 5.4], [3, 98.8, 6.3], [4, 100.2, 5.2]] as const) add(x, y, WAIST, 'rooms', 'stand', i % 2 ? 'away' : 'mixed');
  for (let i = 0; i < 5; i++) add(SIZZLE.x + 3.3 + i * 1.3, SIZZLE.y + 0.5 + (i & 1) * 0.3, WAIST, 'rooms', 'stand', 'mixed');
  for (let i = 0; i < 4; i++) add(CANTEEN.x0 + 1.2 + i * 1.3, CANTEEN.y1 + 1.5 + i * 0.1, WAIST, 'rooms', 'stand', 'mixed');
  // Four on each bench with their tops on, wanting a run.
  for (const b of BENCHES) for (let i = 0; i < 5; i++) add(b.x0 + 0.95 + i * 1.42, BENCH_BACK + 0.62, 8, 'bench', 'knees', b.side, { shirt: b.side === 'home' ? 0 : 2 });
  // The near side: backs to us, and nobody whose arms would reach the play.
  const near = nearCars();
  for (const row of [0, 1, 2]) {
    for (let i = 0; i < 260; i++) {
      const t = (0.955 + i * 0.0021) % 1;
      if (t > 0.44 && t < 0.9) break;
      if (noise2(i >> 2, row, 643) > (t > 0.94 || t < 0.035 ? [0.3, 0, 0] : [0.92, 0.66, 0.44])[row]! || noise2(i, row, 647) > 0.86) continue;
      let r = LEAN + noise2(i, row, 641) * 0.2;
      let p = rim(t, r);
      while (over(p) < NEAR_WAIST + REACH + 2 && r < 14) p = rim(t, (r += 0.1));
      r += row * 1.45;
      p = rim(t, r);
      if (!isNear(p.x, p.y) || r > 10.5 || !clear(p.x, p.y, APART * 0.95) || parked(near, p.x, p.y, 0.35)) continue;
      if (TOWERS.some((o) => Math.hypot(o.x - p.x, o.y - p.y) < 1.4) || Math.hypot(p.x - KIDS.dog.x, p.y - KIDS.dog.y) < 6) continue;
      add(p.x, p.y, NEAR_WAIST, 'near', 'stand', t > 0.9 || t < 0.06 ? 'home' : t > 0.3 ? 'away' : 'mixed');
    }
  }
  return out;
}

/** Everybody's legs: painted, since they never move. */
export function paintSeated(cv: VenueCanvas, all: readonly Seat[], which: (s: Seat) => boolean): void {
  for (const s of all) if (which(s)) paintLegs(cv, s.x - cv.ox, s.y - cv.oy, s.legs, s.r, s.place === 'near' ? NEAR_WAIST : WAIST);
}
