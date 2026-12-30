// #2069. Three small pieces of turf at world resolution. The mowing, lines,
// bonus zones and goalpost shadows all belong to the stadium underneath.
import { FIELD_LONG, FIELD_WIDE, TEN_METRES, fieldOffsetX } from '../../scenes/matchField';
import { PixelBuffer, mix, noise2 } from '../pixel';
import { isoProject, isoUnproject, noiseTile, sampleTile } from './iso3d';
import { POST_GX, POST_GY, POST_SHADOW_TILES } from './stadium';

export const TURF_LAYERS = ['dry', 'wet', 'sheen'] as const;
export type TurfLayer = typeof TURF_LAYERS[number];
export type TurfPixels = Record<TurfLayer, TurfPatch[]>;

export interface TurfPatch {
  x: number;
  y: number;
  buf: PixelBuffer;
}

/** The picture on screen owns the wear, including during a replay. */
export function wearAlpha(half: number): number {
  return half >= 3 ? 1 : half === 2 ? 0.66 : 0;
}

const halfway = FIELD_LONG / 2;
const middle = FIELD_WIDE / 2;
const offset = fieldOffsetX();

/** Leave clear grass around the snapped paint, including the centre spot.
 * Stay between the two rows of dashes and inside the try lines, so only
 * the first set of posts can cast a shadow across the work. */
function bareGrass(gx: number, gy: number): boolean {
  const fromLine = gx - POST_GX[0];
  if (fromLine < 0.08 || gx > POST_GX[1] - 0.08 || gy < 3.1 || gy > FIELD_WIDE - 3.1) return false;
  if (Math.abs(fromLine - Math.round(fromLine / TEN_METRES) * TEN_METRES) < 0.06) return false;
  if (Math.abs(gx - halfway) < 0.13 && Math.abs(gy - middle) < 0.13) return false;
  if (fromLine <= POST_SHADOW_TILES) {
    if (Math.abs(gy - POST_GY[0]) < 0.05 || Math.abs(gy - POST_GY[1]) < 0.05) return false;
    if (Math.abs(fromLine - 0.95) < 0.05 && gy > POST_GY[0] && gy < POST_GY[1]) return false;
  }
  return true;
}

/** A dragging boot tears out short strips in bunches. A few blades catch
 * the light on the lower lip. Their placement is fixed, even after a seek. */
function divots(patch: TurfPatch, cx: number, rx: number, ry: number, wet: boolean, seed: number): void {
  const dark = wet ? 0x33281d : 0x5b4124;
  const lip = wet ? 0x8d8951 : 0xccaf66;
  const count = cx === halfway ? 34 : 22;
  for (let i = 0; i < count; i++) {
    const angle = noise2(i, 1, seed) * Math.PI * 2;
    const radius = 0.16 + noise2(i, 2, seed) * 0.74;
    const p = isoProject(cx + Math.cos(angle) * rx * radius, middle + Math.sin(angle) * ry * radius, 0, offset);
    const slope = (noise2(i, 3, seed) - 0.5) * 1.2;
    const size = 5 + Math.floor(noise2(i, 4, seed) * 7);
    const strength = 0.95 - 0.25 * radius;
    for (let dx = 0; dx < size; dx++) {
      const x = Math.floor(p.x - patch.x) + dx;
      const y = Math.floor(p.y - patch.y + slope * dx);
      const fleck = noise2(i, dx, seed + 13);
      if (fleck < 0.15) continue;
      patch.buf.set(x, y, dark, strength);
      if (fleck > 0.38) patch.buf.set(x, y + 1, lip, strength * 0.82);
      if (fleck > 0.64) {
        patch.buf.set(x - 1, y - 1, dark, strength * 0.78);
        patch.buf.set(x - 2, y - 3, dark, strength * 0.75);
      }
    }
  }
}

// Share the two noise tables across conditions, without painting at import.
let clumpTile: ReturnType<typeof noiseTile> | undefined;
let grainTile: ReturnType<typeof noiseTile> | undefined;
function paint(layer: TurfLayer): TurfPatch[] {
  const sheen = layer === 'sheen';
  const wet = layer === 'wet';
  const clumps = clumpTile ??= noiseTile(128, 16, 37);
  const grain = grainTile ??= noiseTile(128, 4, 93);
  const earth: [number, number] = wet ? [0x493729, 0x806042] : [0x946539, 0xc6a155];
  const spots = [POST_GX[0] + 0.88, halfway, POST_GX[1] - 0.88];
  return spots.map((cx, i) => {
    const rx = (cx === halfway ? 3.1 : 1.7) * (sheen ? 1.32 : 1);
    const ry = (cx === halfway ? 4.5 : 3.3) * (sheen ? 1.24 : 1);
    const centre = isoProject(cx, middle, 0, offset);
    // A projected ellipse has half-width 32·hypot(rx, ry), half-height half that.
    const h = Math.ceil(16 * Math.hypot(rx, ry)) + 5;
    const buf = new PixelBuffer(4 * h, 2 * h);
    const patch = { x: Math.round(centre.x) - 2 * h, y: Math.round(centre.y) - h, buf };
    const seed = 43 + i * 17;
    for (let y = 0; y < buf.h; y++) for (let x = 0; x < buf.w; x++) {
      const { gx, gy } = isoUnproject(patch.x + x + 0.5, patch.y + y + 0.5, offset);
      const traffic = 1 - ((gx - cx) / rx) ** 2 - ((gy - middle) / ry) ** 2;
      if (traffic <= 0) continue;
      const u = gx * 25 + seed;
      const v = gy * 24;
      const clump = sampleTile(clumps, u, v);
      const blade = sampleTile(grain, u * 0.7, v);
      if (sheen) {
        // Shallow wet hollows reflect the banks in broken, level slivers.
        const streak = sampleTile(grain, x / 2.4 + seed, y * 2.4);
        const damp = Math.max(0, clump * 0.66 + blade * 0.34 - 0.33);
        const glint = Math.max(0, streak - 0.57);
        const shine = Math.min(0.36, traffic * damp * (0.34 + glint * 4.2));
        buf.set(x, y, glint > 0.12 ? 0xc3e3ed : 0x99bdcd, shine);
      } else {
        // A faded base with islands of exposed soil and torn edges.
        const tuft = sampleTile(grain, x * 1.4, y * 2 + seed);
        const tear = clump * 0.48 + blade * 0.32 + tuft * 0.28 + noise2(x, y, seed) * 0.14;
        const exposed = Math.min(1, Math.max(0, (tear + traffic * 0.32 - 0.82) * 6));
        const wear = traffic * 0.15 + exposed * Math.min(1, traffic * 3) * 0.76;
        buf.set(x, y, mix(earth[0], earth[1], blade), Math.floor(wear * 8) / 8);
      }
    }
    if (!sheen) divots(patch, cx, rx, ry, wet, seed);
    // Mask the final pixels, including the tips of the boot marks.
    for (let j = 3; j < buf.data.length; j += 4) {
      if (!buf.data[j]) continue;
      const pixel = (j - 3) / 4;
      const p = isoUnproject(patch.x + pixel % buf.w + 0.5, patch.y + Math.floor(pixel / buf.w) + 0.5, offset);
      if (!bareGrass(p.gx, p.gy)) buf.data[j] = 0;
    }
    return patch;
  });
}

/** The art worker transfers fresh buffers. Never detach a retained painting. */
export function paintPitchWear(): TurfPixels {
  return { dry: paint('dry'), wet: paint('wet'), sheen: paint('sheen') };
}

// Field geometry is fixed for the page. All fixtures share the nine patches,
// including a fixture that supersedes the first while it is being painted.
const cache = new Map<TurfLayer, TurfPatch[]>();
export function pitchWearReady(): boolean {
  return cache.size === TURF_LAYERS.length;
}

/** Wrap the worker's transferred arrays without another pixel copy. */
export function adoptPitchWear(raw: TurfPixels): void {
  for (const layer of TURF_LAYERS) {
    cache.set(layer, raw[layer].map(({ x, y, buf }) => ({ x, y, buf: new PixelBuffer(buf.w, buf.h, buf.data) })));
  }
}

/** The Lab can draw directly, without preparing fixture art ahead. */
export function pitchWear(layer: TurfLayer): readonly TurfPatch[] {
  let patches = cache.get(layer);
  if (!patches) {
    patches = paint(layer);
    cache.set(layer, patches);
  }
  return patches;
}
