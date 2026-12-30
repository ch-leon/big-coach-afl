// src/match/aussie/view/venue/hill.ts — the grass bank behind the pocket: four soft ledges mown when Trev
// gets round to it, with rugs, eskies and one camp chair whose owner arrives at nine to get the spot. It is
// drawn as a height over the ground, a screen column at a time from the back to the front. Pure.
import { mix, noise2, shade } from '../../../../art/pixel';
import { sampleTile } from '../../../../art/match/iso3d';
import type { ClubPaint, Weather } from '../contracts';
import { PX_X, toField, toWorld } from '../project';
import type { P3, VenueCanvas } from './canvas';
import { lookOf, TONES } from './look';
import { HILL, hillZ, reach, rim } from './plan';
import { tiles } from './turf';

/** `part` of `of`: a slice of it, left to right. */
export function paintHill(cv: VenueCanvas, weather: Weather, part = 0, of = 1): void {
  const look = lookOf(weather);
  const { broad, grain } = tiles();
  // The piece of the picture it takes up.
  let x0 = Infinity; let x1 = -Infinity; let y0 = Infinity; let y1 = -Infinity;
  for (let i = 0; i <= 40; i++) for (const r of [HILL.foot, HILL.foot + HILL.deep * (HILL.steps + 2)]) {
    const p = rim(HILL.t0 + ((HILL.t1 - HILL.t0) * i) / 40, r);
    const w = toWorld(p.x, p.y);
    x0 = Math.min(x0, w.x); x1 = Math.max(x1, w.x); y0 = Math.min(y0, w.y); y1 = Math.max(y1, w.y);
  }
  const from = Math.floor(x0 + ((x1 + 1 - x0) * part) / of);
  const to = Math.floor(x0 + ((x1 + 1 - x0) * (part + 1)) / of);
  for (let wx = from; wx < to; wx++) {
    let drawn = -Infinity;
    for (let wy = Math.floor(y0); wy <= y1; wy++) {
      const f = toField(wx + 0.5, wy + 0.5);
      const z = hillZ(f.x, f.y);
      const below = toField(wx + 0.5, wy + 1.5);
      const at = Math.round(wy - z);
      if (z <= 0.3) { drawn = at; continue; }
      // A step down toward us: what shows is the face of it.
      const top = drawn === -Infinity ? at : Math.max(drawn + 1, at - 14);
      const fall = 1 + z - hillZ(below.x, below.y);
      const blade = sampleTile(grain, wx, wy * 2);
      const patch = sampleTile(broad, wx, wy * 2);
      let v = (fall > 1.6 ? 8.6 : 13.4) + (blade - 0.5) * 3.4 + (patch > 0.62 ? 1 : patch < 0.36 ? -1.1 : 0);
      if (fall > 1.6 && noise2(wx >> 1, wy >> 1, 3) < 0.2) v -= 2;
      let c = look.rough[Math.max(0, Math.min(TONES - 1, Math.round(v)))]!;
      // Worn bald along the best ledges.
      if (fall <= 1.6 && patch + blade * 0.3 > 0.93) c = mix(c, look.worn[1]!, 0.55);
      for (let y = top; y <= at; y++) cv.set(wx - cv.ox, y - cv.oy, c);
      if (at > drawn) drawn = at;
    }
  }
}

/** A cloth on a ledge, lying along it: `tx, ty` is which way that runs, `half` half its length, metres. */
export interface Rug { x: number; y: number; z: number; tx: number; ty: number; half: number; c: readonly [number, number]; esky: boolean; who: number }
/** Room for each person on one, metres. */
export const RUG_ROOM = 1.3;

/** The rugs, a few to a ledge, never two the same side by side. */
export function rugs(home: ClubPaint, away: ClubPaint): Rug[] {
  const cloths: readonly (readonly [number, number])[] = [[home.main, home.trim], [0xb8352f, 0x23263a], [0x2f6b86, 0xe8e2cf], [away.main, away.trim], [0x5b7a4a, 0xe9d9a0], [0x7a4a78, 0xe6c9d8]];
  const out: Rug[] = [];
  for (let k = 0; k < HILL.steps; k++) {
    const r = HILL.foot + (k + 0.72) * HILL.deep;
    const n = 7 + (k & 1);
    for (let i = 0; i < n; i++) {
      const t = HILL.t0 + 0.012 + ((HILL.t1 - HILL.t0 - 0.024) * (i + 0.5 + (noise2(i, k, 401) - 0.5) * 0.24)) / n;
      const p = rim(t, r);
      const q = rim(t + 0.004, r);
      const long = Math.hypot(q.x - p.x, q.y - p.y);
      const who = 2 + Math.floor(noise2(i, k, 407) * 1.99);
      out.push({ ...p, z: hillZ(p.x, p.y) + 0.5, tx: (q.x - p.x) / long, ty: (q.y - p.y) / long, half: (who * RUG_ROOM) / 2 + 0.1, c: cloths[(i * 2 + k * 3) % cloths.length]!, esky: noise2(i, k, 405) < 0.6, who });
    }
  }
  return out;
}

export function paintRugs(cv: VenueCanvas, home: ClubPaint, away: ClubPaint): void {
  for (const g of rugs(home, away).sort((a, b) => a.x + a.y - b.x - b.y)) {
    const at = (along: number, out: number): P3 => [g.x + g.tx * along + g.ty * out, g.y + g.ty * along - g.tx * out, g.z];
    // `out` runs down the hill, toward the play.
    const corners: P3[] = [at(-g.half, -0.75), at(g.half, -0.75), at(g.half, 0.8), at(-g.half, 0.8)];
    cv.poly(corners, 0, (px, py) => {
      const f = cv.field(px, py, g.z);
      const a = (((f.x - g.x) * g.tx + (f.y - g.y) * g.ty + 9) * PX_X) | 0;
      const b = (((f.x - g.x) * g.ty - (f.y - g.y) * g.tx + 9) * PX_X) | 0;
      const check = (a % 6 < 2 ? 1 : 0) + (b % 6 < 2 ? 1 : 0);
      return check === 0 ? g.c[0] : check === 1 ? mix(g.c[0], g.c[1], 0.5) : g.c[1];
    });
    if (g.esky) {
      const [ex, ey] = at(g.half + 0.45, 0.25);
      const ez = hillZ(ex, ey);
      const lid = noise2(Math.round(g.x * 10), 7, 409) < 0.5 ? 0xd8443a : 0x3a86b8;
      cv.box(ex - 0.35, ey - 0.25, ex + 0.35, ey + 0.25, ez, ez + 7, 0xf7f5ec, lid, shade(lid, 0.68));
    }
  }
}

/** The camp chair and its umbrella, in front of three rows of people. */
export function paintUmbrella(cv: VenueCanvas, home: ClubPaint): void {
  const p = rim(HILL.t1 - 0.012, HILL.foot + HILL.deep * 2.6);
  const z = hillZ(p.x, p.y);
  const q = cv.at(p.x, p.y, z);
  const cx = Math.round(q.x);
  const cy = Math.round(q.y);
  cv.rect(cx, cy - 40, 1, 40, 0xe9ece8);
  for (let j = 0; j < 14; j++) {
    const half = Math.round(24 * Math.sqrt(1 - ((13 - j) / 14) ** 2));
    for (let i = -half; i <= half; i++) {
      const seg = Math.floor(((i / Math.max(1, half)) * 0.5 + 0.5) * 6 * 0.999);
      const c = seg & 1 ? 0xfbf7ea : home.main;
      cv.set(cx + i, cy - 50 + j + (j === 13 && ((i + 60) % 8) < 4 ? 1 : 0), shade(c, 1.04 - (i + half) / (half * 2 + 1) * 0.3));
    }
  }
}
/** Ground the bank and the people on it have taken. */
export const hillKept = (x: number, y: number): boolean => hillZ(x, y) > 0 && reach(x, y) < HILL.foot + HILL.deep * (HILL.steps + 0.9);
