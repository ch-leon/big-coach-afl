// src/match/aussie/view/venue/site.ts — the ground outside the ground: the gravel track, the lawns, the car
// park behind the far goals, the road into town, and who has parked where. Pure.
import { mix, noise2, shade } from '../../../../art/pixel';
import { sampleTile } from '../../../../art/match/iso3d';
import { CENTRE } from '../../ground';
import type { Weather } from '../contracts';
import { PX_X } from '../project';
import { CAR_L, CAR_W, type Car, type CarKind } from './cars';
import { lookOf, TONES } from './look';
import { A, B, BOARD, FAR_PARK, FENCE, headroom, reach, ROAD, ROOMS, STAND, TOWERS, TRACK_IN, TRACK_OUT } from './plan';
import { tiles, type Beyond } from './turf';

/** How far round the oval a point is, in turns. */
export const turn = (x: number, y: number): number => (Math.atan2((y - CENTRE.y) / B, (x - CENTRE.x) / A) / (Math.PI * 2) + 1) % 1;

/** What is underfoot past the fence. */
export function siteGround(weather: Weather): Beyond {
  const look = lookOf(weather);
  const wet = weather === 'rain';
  const { broad, grain, clump, speck } = tiles();
  const ROADWAY = wet ? 0x4d525c : 0x6d6a6c;
  const KERB = 0xc9bfa8;
  return (x, y, out, wx, wy) => {
    const n = (wx + 2 * wy) | 0;
    const m = (2 * wy - wx) | 0;
    const g = sampleTile(grain, n, m);
    const p = sampleTile(broad, n >> 1, m >> 1);
    const gravel = (): number => {
      const pebble = sampleTile(speck, wx, wy);
      if (pebble < 0.02) return shade(look.gravel[0]!, 0.86);
      if (wet && p > 0.74) return 0x9aabb2;
      return look.gravel[pebble > 0.975 ? 3 : g + (p - 0.5) * 0.7 > 0.66 ? 2 : g + (p - 0.5) * 0.7 < 0.34 ? 0 : 1]!;
    };
    const lawn = (base: number): number => {
      const c = sampleTile(clump, n, m * 2);
      return look.rough[Math.max(0, Math.min(TONES - 1, Math.round(base + (g - 0.5) * 3.2 + (c - 0.5) * 2.6 + (p - 0.5) * 4)))]!;
    };
    // The road, its kerbs and its line, with a gravel verge the council has plans for.
    if (y < ROAD.y1 + 1.6 && y > ROAD.y0 - 1.2) {
      if (y > ROAD.y1 || y < ROAD.y0) return Math.min(Math.abs(y - ROAD.y1), Math.abs(y - ROAD.y0)) < 0.16 ? KERB : g > 0.6 ? lawn(9) : gravel();
      if (Math.abs(y - (ROAD.y0 + ROAD.y1) / 2) < 0.09 && ((x + 60) % 3.2) < 1.7) return 0xe6e0cc;
      return wet && p > 0.62 ? 0x77838e : g > 0.72 ? shade(ROADWAY, 1.08) : g < 0.24 ? shade(ROADWAY, 0.93) : ROADWAY;
    }
    const edge = (g - 0.5) * 0.5;
    if (out + edge > TRACK_IN && out + edge < TRACK_OUT) {
      // Raked, with two lines worn in it by the ute that tows the rake.
      const v = (out - TRACK_IN) / (TRACK_OUT - TRACK_IN);
      const c = gravel();
      return Math.abs(v - 0.3) < 0.07 || Math.abs(v - 0.72) < 0.07 ? shade(c, 0.93) : c;
    }
    if (out > TRACK_OUT - 0.5) {
      // Paving from the track to the foot of the grandstand, and as far as the scoreboard's ladder.
      if (x > STAND.x0 - 1.4 && x < STAND.x1 + 1.2 && y > STAND.front - 0.2 && y < 0) {
        const jx = ((x + 60) * PX_X) % 14;
        const jy = ((y + 60) * PX_X) % 14;
        return jx < 1 || jy < 1 ? 0x9b907c : g > 0.7 ? 0xc6baa2 : g < 0.25 ? 0xaea28b : 0xbbaf97;
      }
      const t = x < 14 ? turn(x, y) : 0;
      if (t > FAR_PARK.t0 - 0.02 && t < FAR_PARK.t1 + 0.012 && out + (p - 0.5) * 5 < FAR_PARK.out) return p + g * 0.2 > 0.86 ? lawn(9) : gravel();
      // Where people walk between the bar and the fence.
      if (x > ROOMS.x0 - 2 && x < ROOMS.x1 + 1 && y < 13 && y > ROOMS.y1) return g + p * 0.8 > 0.98 ? lawn(10) : g + p * 0.8 < 0.66 ? gravel() : mix(look.worn[1]!, lawn(11), 0.45);
      if (x > BOARD.x - 1 && x < BOARD.x + 14 && y < -1 && y > BOARD.y - 1 && g + p < 0.8) return look.worn[1]!;
    }
    return lawn(out < TRACK_IN ? 7.4 : 10.4);
  };
}

const KINDS: readonly CarKind[] = ['ute', 'ute', 'wagon', 'ute', 'van', 'sedan', 'ute', 'wagon'];

/** Backed up to the pickets behind the far goals. */
export function farCars(): Car[] {
  const out: Car[] = [];
  for (let i = 0; i < 12; i++) {
    const y = 17.6 + i * 3.62 + (noise2(i, 1, 311) - 0.5) * 0.4;
    let x = -4;
    while (Math.min(reach(x + CAR_L / 2, y - CAR_W / 2), reach(x + CAR_L / 2, y + CAR_W / 2)) < FENCE + 1.75) x -= 0.05;
    if (TOWERS.some((t) => Math.abs(t.x - x) < 4 && Math.abs(t.y - y) < 2)) continue;
    out.push({ x: x - noise2(i, 2, 311) * 0.5, y, tail: 'x', kind: KINDS[(i * 3) % KINDS.length]!, seed: 40 + i });
  }
  return out;
}

/** Nose in on the near wing, low enough that nobody on the field is ever behind one. */
export function nearCars(): Car[] {
  const out: Car[] = [];
  for (let i = 0; i < 22; i++) {
    const x = 4 + i * 3.5 + (noise2(i, 3, 313) - 0.5) * 0.5;
    if (noise2(i, 4, 313) < 0.2) continue;
    let y = 60;
    while (Math.min(reach(x - CAR_W / 2, y - CAR_L / 2), reach(x + CAR_W / 2, y - CAR_L / 2)) < FENCE + 3.1) y += 0.05;
    const kind = KINDS[(i * 5 + 2) % KINDS.length]!;
    const tall = kind === 'van' ? 36 : 32;
    if (headroom(x - CAR_W / 2, y - CAR_L / 2) < tall + 4 || TOWERS.some((t) => Math.hypot(t.x - x, t.y - y) < 3.4)) continue;
    out.push({ x, y: y + noise2(i, 5, 313) * 0.4, tail: 'y', kind: kind === 'van' && i % 2 ? 'wagon' : kind, seed: 60 + i });
  }
  return out;
}

/** The ones on the road behind the stand. */
export const roadCars = (): Car[] => [{ x: 30, y: ROAD.y0 + 1.5, tail: 'x', kind: 'sedan', seed: 91 }, { x: 77, y: ROAD.y1 - 1.4, tail: 'x', kind: 'van', seed: 97 }];

/** Is a spot taken by a car? */
export const parked = (cars: readonly Car[], x: number, y: number, pad: number): boolean => cars.some((c) => {
  const [hx, hy] = c.tail === 'x' ? [CAR_L / 2, CAR_W / 2] : [CAR_W / 2, CAR_L / 2];
  return Math.abs(x - c.x) < hx + pad && Math.abs(y - c.y) < hy + pad;
});
