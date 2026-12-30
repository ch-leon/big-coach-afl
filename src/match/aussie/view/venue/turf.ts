// src/match/aussie/view/venue/turf.ts — the ground itself: grass mown in bands across the oval, worn where
// the game is played, painted, and lying in the light. One loop over the picture, a few rows at a time.
//
// It works in twentieths of a metre along and across, which is what one pixel moves you, so every line
// falls on the same clean two-across one-down steps. Grass is a number on a short ramp of greens (look.ts):
// the mower, the light and the blades each nudge it up or down a tone. Pure and seeded by position: the
// same ground every time.
import { mix, shade } from '../../../../art/pixel';
import { noiseTile, sampleTile, whiteTile, type NoiseTile } from '../../../../art/match/iso3d';
import { luminance } from '../../../../art/match/kit';
import { CENTRE, HALF_GOAL, HALF_MOUTH, LENGTH } from '../../ground';
import type { ClubPaint, Weather } from '../contracts';
import { PX_X } from '../project';
import { LIT, type VenueCanvas } from './canvas';
import { lettering, STROKE, tidy, type Lettering } from './letters';
import { fifty, lined } from './lines';
import { lookOf, shaded, TONES, type Look } from './look';
import { A, B, CIRCLE, FENCE, GATE, GOAL_SQUARE, PITCH, reach } from './plan';
import type { ShadeMask } from './shadows';

/** How much of the dirt shows at each step down. */
const THIN = [0.45, 0.62, 0.74, 0.86] as const;
/** Pixels' own units: to a metre. */
const U = PX_X * 2;
/** The mower's cut, metres: sixteen passes across the ground. */
const CUT = LENGTH / 16;

let noise: { clump: NoiseTile; grain: NoiseTile; speck: NoiseTile; broad: NoiseTile } | null = null;
export const tiles = () => (noise ??= { clump: noiseTile(256, 16, 19), grain: noiseTile(128, 4, 31), speck: whiteTile(256, 7), broad: noiseTile(256, 32, 41) });

/** A colour that shows on `on`: the first choice, or white or ink when they are too alike. */
export function readable(on: number, first: number): number {
  if (Math.abs(luminance(on) - luminance(first)) > 62) return first;
  return luminance(on) > 140 ? 0x1c1a2a : 0xfffaf0;
}

/** The town out of a club's name: its longest word, or all of it when it is short. */
export function townOf(name: string): string {
  const all = tidy(name);
  return all.length <= 9 ? all : all.split(' ').reduce((a, b) => (b.length > a.length ? b : a));
}

interface Painted { letters: Lettering; k: number; ku: number; mid: number; top: number; ink: number; edge: number }
const NAME_TALL = 2.7;
/** The names in the centre square, metres, and the hoop round the circle: from and to. */
const SQUARE_TALL = 3.8;
const HOOP = [CIRCLE + 0.4, CIRCLE + 2] as const;
/** A name across the grass behind the goals. `top`: metres from the goal line to the tops of its letters, back from the camera. */
function behindGoals(c: ClubPaint, far: boolean): Painted {
  const letters = lettering(townOf(c.name));
  const k = letters.h / NAME_TALL;
  const fit = Math.min(1.25, (HALF_MOUTH * 2 - 0.6) / (letters.w / k));
  const ink = Math.max(luminance(c.main), luminance(c.trim)) === luminance(c.main) ? c.main : c.trim;
  return { letters, k, ku: k / fit, mid: letters.w / 2, top: far ? -4 : LENGTH + 1.1, ink, edge: ink === c.main ? c.trim : c.main };
}

/** How trodden a place is, 0 to 1 and a bit: the bounce, the goal squares, the gate and the wings. */
function traffic(x: number, y: number, out: number): number {
  const dx = Math.abs(x - CENTRE.x);
  const dy = Math.abs(y - CENTRE.y);
  const end = Math.min(x, LENGTH - x);
  const bounce = 1.08 - Math.sqrt(dx * dx + dy * dy) / (CIRCLE * 1.5);
  const square = 1.05 - Math.max(0, end - GOAL_SQUARE.deep * 0.55) / 5 - Math.max(0, dy - HALF_GOAL * 0.55) / 4.6;
  const mouth = 0.62 - Math.max(0, end - 6) / 22 - dy / 17;
  // The wings go where men run the line and the boundary umpire runs beside them.
  const wing = 0.6 - Math.abs(out + 0.075) / 0.12 - Math.max(0, dx - 22) / 22;
  const gate = 0.74 - Math.max(0, dx - 3) / 6 - Math.max(0, Math.abs(y - (CENTRE.y - B)) - 1.2) / 3.6;
  return Math.max(0, bounce, square, mouth, wing, gate);
}

/** Where the clover is, metres: a middle and how far it has spread each way. */
const DRIFTS = [[31, 12, 7, 3.4], [16, 53, 5, 4], [71, 66, 8, 3], [84, 28, 4.5, 4.5], [38, 62, 6, 3], [66, 24, 5, 3]] as const;
function clover(x: number, y: number): number {
  for (let i = 0; i < DRIFTS.length; i++) {
    const at = DRIFTS[i]!;
    const dx = (x - at[0]) / at[2];
    if (dx > 1 || dx < -1) continue;
    const dy = (y - at[1]) / at[3];
    const d = 1 - dx * dx - dy * dy;
    if (d > 0) return d;
  }
  return 0;
}

export interface TurfOptions { home: ClubPaint; away: ClubPaint; weather: Weather }
/** What lies past the fence, by where it is, how far out, and its pixel. */
export type Beyond = (x: number, y: number, out: number, wx: number, wy: number) => number;

/** Sets up once, then paints the rows from `y0` up to `y1` each time it is called. */
export function turfPainter(cv: VenueCanvas, o: TurfOptions, mask: ShadeMask, beyond: Beyond): (y0: number, y1: number) => void {
  const look: Look = lookOf(o.weather);
  const wet = o.weather === 'rain';
  const { clump, grain, broad } = tiles();
  const { buf } = cv;
  const d = buf.data;
  const tone = (v: number): number => look.turf[v < 0 ? 0 : v > TONES - 1 ? TONES - 1 : Math.round(v)]!;
  const names = [behindGoals(o.home, true), behindGoals(o.away, false)] as const;
  const crest = lettering(o.home.short.slice(0, 3));
  const CREST = { tall: 4.6, wide: Math.min(11, (crest.w / crest.h) * 4.6 * 1.15) };
  const crestInk = readable(tone(9), luminance(o.home.main) > luminance(o.home.trim) ? o.home.main : o.home.trim);
  const crestEdge = crestInk === o.home.main ? o.home.trim : o.home.main;
  // Across the centre square: whose ground it is on the far side, who paid for the paint on the near one.
  const square = ([[townOf(o.home.name), -11.4], ["KEV'S PIES", 11.4]] as const).map(([text, y]) => {
    const letters = lettering(text);
    return { letters, y, wide: Math.min(27, (letters.w / letters.h) * SQUARE_TALL * 1.1) };
  });

  /** Grass on the oval or the run-off: which tone, before the paint. */
  const mown = (x: number, y: number, n: number, m: number, out: number, wx: number, wy: number, blade: number): number => {
    // The light comes low across the ground from the left.
    const light = look.sun * (-(wx - 160) / 640) * 1.25 - look.sun * ((wy - 440) / 320) * 0.35;
    if (out > 0) {
      // Outside the line it is cut round and round, one pass each way.
      const ring = out / 2.05;
      const lap = ring - Math.floor(ring);
      return 6.1 + (Math.floor(ring) & 1 ? 1.5 : 0) + (lap < 0.12 ? 0.6 : 0) + (blade - 0.5) * 3 + light;
    }
    const pass = x / CUT;
    const b = Math.floor(pass);
    const t = pass - b;
    const up = (b & 1) === 0;
    // Lit going away from you, dark coming back, and a bright lip where one pass laps the last.
    let v = up ? 13.2 - t * 1.5 : 7.8 + t * 1.2;
    if (t < 0.05) v += up ? 1.1 : -0.9;
    // Last week's cut still shows the other way.
    v += (Math.floor(y / CUT + 0.42) & 1 ? 0.65 : -0.65);
    return v + (blade - 0.5) * 3.6 + (sampleTile(broad, n >> 1, m >> 1) - 0.5) * 1.6 + light;
  };

  /** How far gone the grass is at a point: over 0 it shows, and the more the barer. */
  const thin = (go: number, patch: number, blade: number): number => go * look.wear * 1.5 + (patch - 0.5) * 1.7 + (blade - 0.5) * 1.05 - 0.62;
  const trod = (c: number, w: number, blade: number): number => {
    if (w <= 0) return c;
    const step = w > 0.86 ? 3 : w > 0.55 ? 2 : w > 0.26 ? 1 : 0;
    const dirt = look.worn[step]!;
    return mix(c, blade > 0.6 ? shade(dirt, 1.07) : blade < 0.4 ? shade(dirt, 0.93) : dirt, THIN[step]!);
  };
  const far = (px: number, wy: number): number => {
    const wx = px + cv.ox;
    return reach((wx + 2 * wy + 1.5) / U, (2 * wy - wx + 0.5) / U);
  };

  return (y0, y1) => {
    for (let py = y0; py < Math.min(y1, buf.h); py++) {
      const wy = py + cv.oy;
      let i = py * buf.w * 4;
      let r0 = 0; let r1 = 0; let r1At = -1;
      let go = 0;
      let drift = 0;
      for (let px = 0; px < buf.w; px++, i += 4) {
        const wx = px + cv.ox;
        const n = wx + 2 * wy + 1.5;
        const m = 2 * wy - wx + 0.5;
        const x = n / U;
        const y = m / U;
        const dx = (x - CENTRE.x) / A;
        const dy = (y - CENTRE.y) / B;
        const oval = Math.sqrt(dx * dx + dy * dy) - 1;
        let c: number;
        // Past the line, how far out: worked out every fourth pixel, since it bends less than a pixel between.
        const k4 = px & 3;
        if (!k4 || !px) { r0 = r1At === px ? r1 : far(px, wy); r1 = far(px + 4, wy); r1At = px + 4; }
        const out = oval > -0.01 ? r0 + ((r1 - r0) * k4) / 4 : -1;
        if (out < FENCE + 0.1) {
          const inside = oval < 0 && x > 0 && x < LENGTH;
          // Blades lie along the mower's way.
          const blade = sampleTile(clump, (n * 0.5) | 0, (m * 1.25) | 0) * 0.5 + sampleTile(grain, (n * 0.62) | 0, (m * 1.5) | 0) * 0.5;
          const v = mown(x, y, n, m, inside ? -1 : Math.max(0.01, out), wx, wy, blade);
          c = tone(v);
          const patch = sampleTile(broad, (n * 0.45) | 0, (m * 0.45) | 0);
          let w = -1;
          if (inside) {
            if (!k4) { go = traffic(x, y, oval); drift = clover(x, y); }
            // Clover gets away in a few quiet corners: a shade cooler. No flowers: one white pixel on grass looks like a dead one.
            if (drift > 0) {
              const mat = drift + (patch - 0.5) * 1.5 + (blade - 0.5) * 0.9;
              if (mat > 0.74) c = mix(tone(v - 1.5), 0x2f7f58, 0.16);
              else if (mat > 0.6) c = tone(v - 1.1);
            }
            if (Math.abs(x - CENTRE.x) < PITCH.half && Math.abs(y - CENTRE.y) < PITCH.wide) {
              const rolled = Math.abs(x - CENTRE.x) > PITCH.half - 0.2 || Math.abs(y - CENTRE.y) > PITCH.wide - 0.16;
              c = mix(look.worn[rolled ? 0 : 2]!, c, blade > 0.62 ? 0.5 : 0.22);
            }
            w = thin(go, patch, blade);
            c = trod(c, w, blade);
            for (const side of [-27.6, 27.4]) {
              const u = (x - CENTRE.x) / CREST.wide + 0.5;
              const q = (y - CENTRE.y - side) / CREST.tall + 0.5;
              if (u < -0.05 || u > 1.05 || q < -0.08 || q > 1.08) continue;
              const s = crest.dist(u * crest.w, q * crest.h);
              if (s < STROKE + 0.42) c = mix(s < STROKE * 1.05 ? crestInk : crestEdge, c, blade > 0.6 ? 0.66 : w > 0.1 ? 0.6 : 0.42);
            }
            const from = Math.sqrt((x - CENTRE.x) ** 2 + (y - CENTRE.y) ** 2);
            if (from > HOOP[0] && from < HOOP[1]) {
              const rim = Math.min(from - HOOP[0], HOOP[1] - from) < 0.3;
              c = mix(rim ? crestEdge : crestInk, c, blade > 0.62 ? 0.66 : w > 0.1 ? 0.6 : 0.4);
            }
            for (const p of square) {
              const q = (y - CENTRE.y - p.y) / SQUARE_TALL + 0.5;
              if (q < -0.08 || q > 1.08) continue;
              const u = (x - CENTRE.x) / p.wide + 0.5;
              if (u < -0.03 || u > 1.03) continue;
              const s = p.letters.dist(u * p.letters.w, q * p.letters.h);
              if (s < STROKE * 1.05) c = mix(look.line, c, blade > 0.62 ? 0.74 : w > 0.1 ? 0.66 : 0.5);
              else if (s < STROKE + 0.4) c = mix(crestEdge, c, 0.72);
            }
            if (fifty(x, y)) c = mix(look.line, c, blade > 0.68 ? 0.45 : 0.16);
          } else if (Math.abs(y - CENTRE.y) < HALF_MOUTH + 1 && (x < 0 || x > LENGTH)) {
            const p = names[x < 0 ? 0 : 1];
            const q = (x - p.top) * p.k;
            if (q > -0.6 && q < p.letters.h + 0.6) {
              const s = p.letters.dist((CENTRE.y - y) * p.ku + p.mid, q);
              if (s < STROKE * 1.06) c = mix(p.ink, c, blade > 0.7 ? 0.4 : 0.1);
              else if (s < STROKE + 0.5) c = mix(p.edge, c, blade > 0.7 ? 0.5 : 0.22);
            }
          } else if (y < 0 && Math.abs(x - GATE.x) < GATE.half + 3) c = trod(c, thin(traffic(x, y, oval), patch, blade), blade);
          else if (out > FENCE - 0.5 && blade > 0.42) c = tone(v - 2.2); // the mower never quite gets to the pickets
          if (lined(x, y)) c = w > 0.5 && blade > 0.55 ? mix(look.line, c, 0.5) : blade > 0.8 ? mix(look.line, c, 0.2) : look.line;
          if (wet && inside) {
            // Standing water where the feet have been, with the sky lying in it.
            const pool = sampleTile(broad, (n * 0.6) | 0, (m * 0.6) | 0) + Math.min(0.3, go * 0.34) - 0.95;
            if (pool > 0) c = pool < 0.022 ? shade(c, 0.78) : mix(c, sampleTile(grain, px * 2, py >> 1) > 0.68 ? 0xd9e6ec : 0x8ea6b2, pool > 0.06 ? 0.72 : 0.5);
          }
        } else c = beyond(x, y, out, wx, wy);
        if (mask.at(px, py)) c = shaded(c & 0xffffff, look.shade);
        d[i] = (c >> 16) & 255;
        d[i + 1] = (c >> 8) & 255;
        d[i + 2] = c & 255;
        d[i + 3] = 255;
        if (c >= LIT) cv.lit[py * buf.w + px] = 1;
      }
    }
  };
}
