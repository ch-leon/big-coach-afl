// src/match/aussie/view/venue/weather.ts — what is in the air over the window: rain and where it lands, or
// the moths round the lamps at dusk. Each is worked out from its number and the match's clock and wraps
// round the window in world space, so it does not slide with the camera and a replay looks the same. Pure.
import { noise2, PixelBuffer } from '../../../../art/pixel';
import { drawRainSplash } from '../../../../art/match/atmosphere';
import type { Weather } from '../contracts';
import type { Rect } from '../layout';
import { lampAt, TOWERS } from './plan';

export type FlakeFrame = 'rain0' | 'rain1' | 'splash' | 'moth0' | 'moth1';
export interface Flake { frame: FlakeFrame; x: number; y: number; alpha: number }

/** How many of each at once. Reduced motion hangs a third of the rain still and lands none of it. */
const BUDGET: Readonly<Record<Weather, { fall: number; land: number; moths: number }>> = {
  fine: { fall: 0, land: 0, moths: 0 },
  rain: { fall: 120, land: 34, moths: 0 },
  dusk: { fall: 0, land: 0, moths: 20 },
};
export const MOST = 160;

const wrap = (v: number, from: number, size: number): number => from + ((((v - from) % size) + size) % size);

/** Fill `out` with everything in the air over `view` at `time` ms; returns how many. */
export function flakes(weather: Weather, time: number, view: Rect, calm: boolean, out: Flake[]): number {
  const b = BUDGET[weather];
  const t = calm ? 0 : time / 1000;
  const w = view.w + 80;
  const h = view.h + 80;
  const x0 = view.x - 40;
  const y0 = view.y - 40;
  let n = 0;
  const put = (frame: FlakeFrame, x: number, y: number, alpha: number): void => {
    const f = (out[n] ??= { frame, x, y, alpha });
    f.frame = frame; f.x = x; f.y = y; f.alpha = alpha;
    n++;
  };
  for (let i = 0; i < b.fall * (calm ? 1 / 3 : 1); i++) {
    const r = noise2(i, 1, 401);
    const v = 560 + r * 220;
    put(r > 0.6 ? 'rain1' : 'rain0', wrap(noise2(i, 3, 401) * 4096 - (v / 3) * t, x0, w), wrap(noise2(i, 4, 401) * 4096 + v * t, y0, h), 0.4 + noise2(i, 2, 401) * 0.4);
  }
  for (let i = 0; i < (calm ? 0 : b.land); i++) {
    // A splash lives a sixth of a second, then turns up somewhere else.
    const life = t * 6 + noise2(i, 5, 401);
    const k = Math.floor(life);
    put('splash', wrap(noise2(i, k, 409) * 4096, x0, w), wrap(noise2(i, k, 419) * 4096, y0, h), 0.5 * (1 - (life - k)));
  }
  for (let i = 0; i < b.moths; i++) {
    const lamp = lampAt(TOWERS[i % TOWERS.length]!);
    const a = t * (1.1 + noise2(i, 9, 401) * 1.6) + i * 1.9;
    const r = 13 + noise2(i, 10, 401) * 22;
    put((Math.floor(t * 9 + i) & 1) === 0 ? 'moth0' : 'moth1', lamp.x + Math.cos(a) * r * 1.4 + Math.sin(a * 2.3) * 5, lamp.y + Math.sin(a * 1.3) * r * 0.8, 0.8);
  }
  return n;
}

/** All of it on one small texture. */
export function flakeAtlas(): { buf: PixelBuffer; frames: { name: FlakeFrame; x: number; y: number; w: number; h: number }[] } {
  const buf = new PixelBuffer(64, 32);
  const frames: { name: FlakeFrame; x: number; y: number; w: number; h: number }[] = [];
  const cell = (name: FlakeFrame, x: number, y: number, art: PixelBuffer): void => {
    buf.blit(art, x, y);
    frames.push({ name, x, y, w: art.w, h: art.h });
  };
  for (const [name, x, long] of [['rain0', 0, 12], ['rain1', 8, 18]] as const) {
    const b = new PixelBuffer(7, 18);
    for (let i = 0; i < long; i++) b.set(6 - i / 3, i, 0xd6e6f6, 0.25 + (0.75 * i) / long);
    cell(name, x, 0, b);
  }
  cell('splash', 17, 0, drawRainSplash());
  for (const [name, x, up] of [['moth0', 0, 0], ['moth1', 4, 1]] as const) {
    const b = new PixelBuffer(3, 2);
    b.set(0, up, 0xfff6d8); b.set(2, up, 0xfff6d8); b.set(1, 1, 0xcfc09a);
    cell(name, x, 20, b);
  }
  return { buf, frames };
}
