// src/match/aussie/view/venue/sky.ts — what goes over the ground on a fine afternoon: the shadows of a few
// clouds sliding across the grass, and every so often a mob of cockatoos on their way to somebody's orchard.
// The middle of an oval is a paddock with lines on it, and this is what stops it looking like one. All of it
// is worked out from the match's clock, so a pause holds the birds where they are. Pure.
import { bayer, noise2, PixelBuffer, shade } from '../../../../art/pixel';
import { CENTRE } from '../../ground';
import type { Weather } from '../contracts';
import { GROUND } from '../layout';
import { toWorld } from '../project';
import { FALL } from './shadows';

/** World px a second, and how dark. */
const DRIFT = { speed: 11, alpha: 0.17 } as const;
export const CLOUD = { w: 440, h: 190 } as const;
/** Where each cloud starts, and which way round it is. */
const CLOUDS = [{ x: 0, y: 150, flip: false }, { x: 760, y: 420, flip: true }, { x: 1480, y: 230, flip: false }] as const;
export interface CloudAt { x: number; y: number; flip: boolean }
/** Their middles at `time` ms. They come round again off the edge of the picture. */
export function clouds(weather: Weather, time: number, calm: boolean): CloudAt[] {
  if (weather !== 'fine') return [];
  const round = GROUND.w + CLOUD.w;
  const gone = calm ? 0 : (time / 1000) * DRIFT.speed;
  return CLOUDS.map((c) => ({ x: GROUND.x - CLOUD.w / 2 + ((c.x + gone) % round), y: GROUND.y + c.y + CLOUD.h / 2, flip: c.flip }));
}
export const CLOUD_ALPHA = DRIFT.alpha;

let cloud: PixelBuffer | null = null;
/** One cloud's shadow: a few lumps run together, ragged at the rim. Drawn once. */
export function drawCloud(): PixelBuffer {
  if (cloud) return cloud;
  const b = new PixelBuffer(CLOUD.w, CLOUD.h);
  const lumps = [[0.24, 0.56, 0.2, 0.34], [0.42, 0.4, 0.22, 0.36], [0.6, 0.55, 0.24, 0.4], [0.79, 0.46, 0.17, 0.28], [0.5, 0.66, 0.3, 0.26]] as const;
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
    let deep = 0;
    for (const [cx, cy, rx, ry] of lumps) deep = Math.max(deep, 1 - Math.hypot((x / b.w - cx) / rx, (y / b.h - cy) / ry));
    if (deep > 0 && deep * 5 + (noise2(x >> 3, y >> 2, 77) - 0.5) * 0.9 > bayer(x, y)) b.set(x, y, 0x0c2436);
  }
  return (cloud = b);
}

// ── The cockatoos ──
/** Birds in a mob, seconds from one mob to the next, how long one takes to cross, how high it is, world px. */
const MOB = { birds: 7, every: 26, cross: 8.5, up: 96 } as const;
export type Wing = 0 | 1 | 2;
export interface Bird { x: number; ground: number; up: number; wing: Wing; flip: boolean }
/** Who is in the air at `time` ms. None for reduced motion: a bird that hangs there is not a bird. */
export function birds(weather: Weather, time: number, calm: boolean): Bird[] {
  if (weather === 'rain' || calm) return [];
  const t = time / 1000 + 14;
  const n = Math.floor(t / MOB.every);
  const k = (t - n * MOB.every) / MOB.cross;
  if (k >= 1) return [];
  const flip = n % 2 === 1;
  const mid = toWorld(CENTRE.x, CENTRE.y);
  // Over the middle somewhere, on a slant.
  const over = mid.y + (noise2(n, 1, 613) - 0.5) * 190;
  const slant = (noise2(n, 2, 613) - 0.5) * 240;
  const half = GROUND.w / 2 + 130;
  const along = (k * 2 - 1) * half;
  return Array.from({ length: MOB.birds }, (_, i) => {
    // A ragged line, the noisy ones out the back.
    const back = i * 19 + noise2(i, n, 617) * 16;
    const wide = (noise2(i, n, 619) - 0.5) * 74 + Math.sin(t * 1.7 + i * 2.1) * 5;
    const beat = t * (4.6 + noise2(i, 3, 617)) + i * 0.37;
    const go = along - back;
    return {
      x: mid.x + (flip ? -go : go), ground: over + (go / half) * slant + wide, up: MOB.up + noise2(i, n, 631) * 26 + Math.sin(beat * Math.PI * 2) * 1.5,
      wing: ([0, 1, 2, 1] as const)[Math.floor((beat % 1) * 4)]!, flip,
    };
  });
}
/** Where the shadow of a bird falls. */
export const under = (b: Bird): { x: number; y: number } => ({ x: b.x + b.up * FALL.x, y: b.ground + b.up * FALL.y });

export const BIRD = { w: 30, h: 26 } as const;
/** A bird flying to the right at two texels to a world px: wings up, out and down, and the same three as shadows. */
export function birdSheet(): { buf: PixelBuffer; frames: { name: string; x: number; y: number; w: number; h: number }[] } {
  const buf = new PixelBuffer(BIRD.w * 3, BIRD.h * 2);
  const frames: { name: string; x: number; y: number; w: number; h: number }[] = [];
  const WHITE = 0xfbfaf2;
  for (const wing of [0, 1, 2] as const) {
    const b = new PixelBuffer(BIRD.w, BIRD.h);
    const line = (x: number, y: number, w: number, c: number): void => { for (let i = 0; i < w; i++) b.set(x + i, y, c); };
    // The far wing, the body and the tail, the near wing over them.
    const sweep = (x: number, lift: number, c: number): void => {
      for (let i = 0; i < 9; i++) line(Math.round(x - i * 0.55), 13 + Math.round(lift * i), Math.max(3, 8 - Math.round(i * 0.55)), i > 6 ? shade(c, 0.9) : c);
    };
    const lift = [-1.15, -0.25, 0.9][wing]!;
    sweep(15, lift * 0.8 - 0.2, 0xd5dbdc);
    line(6, 13, 17, WHITE); line(8, 14, 15, WHITE); line(3, 13, 5, 0xf3e9a6); line(4, 14, 4, 0xe3e6e2); line(9, 15, 11, 0xd5dbdc);
    // His head, his beak, and the yellow feathers he is so pleased with.
    line(21, 11, 4, WHITE); line(21, 12, 5, WHITE); line(22, 13, 4, WHITE); line(26, 12, 2, 0x3d3f4a); b.set(26, 13, 0x3d3f4a); b.set(24, 12, 0x22242e);
    line(18, 10, 5, 0xf6cf3a); line(17, 9, 3, 0xf6cf3a);
    sweep(13, lift, WHITE);
    b.outline(0x33424c);
    buf.blit(b, wing * BIRD.w, 0);
    frames.push({ name: `bird${wing}`, x: wing * BIRD.w, y: 0, w: BIRD.w, h: BIRD.h });
    for (let y = 0; y < BIRD.h; y++) for (let x = 0; x < BIRD.w; x++) if (b.data[(y * b.w + x) * 4 + 3]) buf.set(wing * BIRD.w + x, BIRD.h + 6 + (y >> 1), 0x0c2436);
    frames.push({ name: `under${wing}`, x: wing * BIRD.w, y: BIRD.h, w: BIRD.w, h: BIRD.h });
  }
  return { buf, frames };
}
