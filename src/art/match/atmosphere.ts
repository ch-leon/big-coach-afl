// src/art/match/atmosphere.ts — match-day atmosphere: lighting variant, weather
// grade and the small generated textures the atmosphere layer draws with
// (GitHub #16).
//
// Pure + deterministic + Phaser-free (unit-tested under node). The Phaser side
// (src/fx/atmosphere.ts) turns these numbers into a multiply "light map", glows,
// and pooled rain / wind emitters.
//
//   • lightingForFixture() — 'day' | 'dusk' | 'night', a pure function of the
//     fixture (season, round, home, away). Finals are always under lights;
//     regular rounds hash to roughly 45% day / 30% dusk / 25% night.
//   • atmosphereGrade() — the colour grade for a weather × lighting pair: the
//     multiply colours for the brightest parts of the pitch and the surrounds,
//     grey rain haze, and floodlight / stand glow strengths.
//   • buildLightmap() — a low-res RGB buffer over the stadium extent, sampled
//     from lightAt(); the scene uploads it with LINEAR filtering and draws it
//     with MULTIPLY blend above every world layer.
//   • atmosphereParticles() — emitter budgets for rain / splashes / leaves /
//     gusts / the try reaction, halved under prefers-reduced-motion.
//   • drawGlow / drawRainStreaks / drawLeaf / drawGust — tiny white textures
//     (tinted at runtime).
import { PixelBuffer, mix, noise2 } from '../pixel';
import { isoProject, isoUnproject } from './iso3d';
import { FLOODLIGHT_TOWERS, normalizeGround, RING, stadiumWorldBounds, standProfile, venueBoard, type GroundLook, type WorldRect } from './stadium';
import { NAMEBOARD_W } from './venue';
import { HONOUR_W, kiosk, membersGate } from './venueLife';
import { FIELD_LONG, FIELD_WIDE } from '../../scenes/matchField';
import { SEASON_ROUNDS } from '../../config';
import type { WeatherKind } from '../../core/state';

export type Lighting = 'day' | 'dusk' | 'night';

/** The bits of a Fixture the lighting choice depends on. */
export interface FixtureKey {
  stageId?: string;
  round: number;
  homeId: string;
  awayId: string;
}

/** Regular-round lighting split (cumulative thresholds on the fixture hash). */
export const NIGHT_SHARE = 0.25;
export const DUSK_SHARE = 0.3;

/** FNV-1a over a string, finished through noise2 → [0, 1). Stable everywhere. */
export function hashUnit(key: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return noise2(h | 0, key.length, 1607);
}

/**
 * Career finals start their own round count. Older fixtures count on from
 * the regular season. Keep the original lighting draw for every other game.
 */
export function lightingForFixture(fixture: FixtureKey | undefined, season = 1): Lighting {
  if (!fixture) return 'day';
  if (fixture.stageId === 'finals' || fixture.round > SEASON_ROUNDS) return 'night';
  const h = hashUnit(`${season}|${fixture.round}|${fixture.homeId}|${fixture.awayId}`);
  if (h < NIGHT_SHARE) return 'night';
  if (h < NIGHT_SHARE + DUSK_SHARE) return 'dusk';
  return 'day';
}

// ── Grade ────────────────────────────────────────────────────────────────────

export interface AtmosphereGrade {
  lighting: Lighting;
  weather: WeatherKind;
  /** Multiply colour in the brightest areas on the pitch (white = untouched). */
  pool: number;
  /** Multiply colour far from the pitch (stands, trees, roof). */
  edge: number;
  /** Tiles beyond the field edge over which pool → edge. */
  falloff: number;
  /** Normal-blend wash over everything (rain mist → desaturation), or null. */
  haze: { color: number; alpha: number } | null;
  /** Floodlight lamp glow strength 0..1 (0 = lights off). */
  glow: number;
  /** Lit-stand glow strength 0..1 (corporate boxes + seat rows). */
  standGlow: number;
  /** Warm tint of the lamp glows. */
  lampColor: number;
}

const WHITE = 0xffffff;
/** Multiply applied on top of the lighting grade in rain (cool, ~25% darker). */
export const RAIN_TINT = 0xaeb6c2;

/** Channel-wise multiply of two colours (both 0xRRGGBB). */
export function mulColor(a: number, b: number): number {
  const ch = (s: number) => Math.round((((a >> s) & 0xff) * ((b >> s) & 0xff)) / 255);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

/** Perceived luminance 0..255 of a colour (Rec. 601 weights). */
export function luma(c: number): number {
  return ((c >> 16) & 0xff) * 0.299 + ((c >> 8) & 0xff) * 0.587 + (c & 0xff) * 0.114;
}

const BASE: Record<Lighting, Omit<AtmosphereGrade, 'lighting' | 'weather' | 'haze'>> = {
  day: { pool: WHITE, edge: WHITE, falloff: 8, glow: 0, standGlow: 0, lampColor: 0xfff4d0 },
  dusk: { pool: 0xffd2a7, edge: 0x826e94, falloff: 7, glow: 0.62, standGlow: 0.5, lampColor: 0xffdea5 },
  night: { pool: 0xc1cde8, edge: 0x303e65, falloff: 5, glow: 1, standGlow: 0.9, lampColor: 0xe4efff },
};

/**
 * Colour grade for a weather × lighting pair. Rain cools + darkens the whole
 * grade and adds a grey mist (desaturates); in daylight it also switches the
 * floodlights on, dimly, as grounds do on a grim afternoon. Wind keeps the
 * light as-is — it reads through the drifting leaves and gusts instead.
 */
export function atmosphereGrade(weather: WeatherKind, lighting: Lighting): AtmosphereGrade {
  const b = BASE[lighting];
  if (weather !== 'rain') return { ...b, lighting, weather, haze: null };
  return {
    ...b,
    lighting,
    weather,
    // Floodlights still reach the wet pitch. Applying the full daylight rain
    // tint on top of the night grade crushes the detail in dark strips.
    pool: mulColor(b.pool, lighting === 'night' ? mix(RAIN_TINT, WHITE, 0.6) : RAIN_TINT),
    edge: mulColor(b.edge, mix(RAIN_TINT, 0x8a92a0, 0.5)),
    haze: { color: lighting === 'night' ? 0x4a5468 : 0x8e98a6, alpha: lighting === 'day' ? 0.16 : 0.12 },
    glow: Math.max(b.glow, 0.35),
  };
}

/** True when the grade changes the picture at all (else skip the light map). */
export function gradeIsNeutral(g: AtmosphereGrade): boolean {
  return g.pool === WHITE && g.edge === WHITE && g.haze === null && g.glow === 0 && g.standGlow === 0;
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

// Aim each tower inward so its pool lands on the playing surface. Keep a broad
// fill around midfield where the banks overlap, with a softer wash between them.
const NIGHT_POOLS = FLOODLIGHT_TOWERS.map(({ gx, gy }) => ({
  gx: gx * 0.54 + FIELD_LONG * 0.23,
  gy: gy * 0.54 + FIELD_WIDE * 0.23,
}));

/**
 * Multiply colour at a world point. Distance is measured on the ground plane
 * (z = 0 unprojection), so raised structures — whose pixels unproject to points
 * further "behind" — fall off naturally toward the edge colour.
 */
export function lightAt(wx: number, wy: number, offsetX: number, g: AtmosphereGrade): number {
  if (g.pool === g.edge) return g.pool;
  const { gx, gy } = isoUnproject(wx, wy, offsetX);
  const dx = gx < 0 ? -gx : gx > FIELD_LONG ? gx - FIELD_LONG : 0;
  const dy = gy < 0 ? -gy : gy > FIELD_WIDE ? gy - FIELD_WIDE : 0;
  const d = Math.hypot(dx, dy);
  if (d >= g.falloff) return g.edge;

  let pitch = g.pool;
  let falloff = g.falloff;
  if (g.lighting === 'dusk') {
    // Low sun from the left, warming that end of the pitch and reaching further
    // into its surrounds. The opposite end falls into the cooler sky fill.
    const shade = smoothstep(-0.55, 0.56, gx / FIELD_LONG - gy / FIELD_WIDE);
    pitch = mix(g.pool, mulColor(g.pool, 0xc2c9ed), shade);
    falloff *= 1 - 0.24 * shade;
  } else if (g.lighting === 'night') {
    const mx = (gx - FIELD_LONG / 2) / 12;
    const my = (gy - FIELD_WIDE / 2) / 9;
    let lit = 1 - smoothstep(0.07, 1, mx * mx + my * my);
    for (const pool of NIGHT_POOLS) {
      const lx = (gx - pool.gx) / 13;
      const ly = (gy - pool.gy) / 9;
      lit = Math.max(lit, 1 - smoothstep(0.05, 1, lx * lx + ly * ly));
    }
    pitch = mix(mulColor(g.pool, 0xb5c1db), g.pool, lit);
  }
  return mix(pitch, g.edge, smoothstep(0.5, falloff, d));
}

export interface Lightmap {
  buf: PixelBuffer;
  /** World rect the buffer covers (each buffer pixel = `scale` world px). */
  rect: WorldRect;
  scale: number;
}

/** Only the places with lights affect the map. A new name, year or queue
 * in the same place can keep it. An empty hill has no barbecue. */
export function venueLightKey(ground?: GroundLook): string {
  if (!ground?.signs) return '';
  const look = normalizeGround(ground);
  const open = (!look.stand || !!look.canteen) && !!look.fill;
  return [ground.signs.kind, look.stand, look.canteen, !!look.premierSeason, open].join('|');
}

/** Little pools of light on the existing map, following each fascia's 2:1
 * slope. Fade the spill out before the pitch, allowing for linear filtering. */
function lightVenue(map: Lightmap, offsetX: number, g: AtmosphereGrade, look: GroundLook): void {
  const { buf, rect, scale } = map;
  const warm = mix(g.pool, 0xffefd8, 0.38);
  function strip(gx: number, gy: number, z: number, halfWidth: number, halfHeight: number, strength: number, colour = warm) {
    const p = isoProject(gx, gy, z, offsetX);
    const across = halfWidth + 22;
    const x0 = Math.max(0, Math.floor((p.x - rect.x - across) / scale));
    const x1 = Math.min(buf.w, Math.ceil((p.x - rect.x + across) / scale));
    for (let x = x0; x < x1; x++) {
      const wx = rect.x + (x + 0.5) * scale;
      const base = p.y + (wx - p.x) / 2;
      const along = 1 - smoothstep(halfWidth - 4, across, Math.abs(wx - p.x));
      const y0 = Math.max(0, Math.floor((base - rect.y - halfHeight - 22) / scale));
      const y1 = Math.min(buf.h, Math.ceil((base - rect.y + halfHeight + 22) / scale));
      for (let y = y0; y < y1; y++) {
        const wy = rect.y + (y + 0.5) * scale;
        const off = isoUnproject(wx, wy, offsetX).gy;
        const verge = smoothstep(scale / 16, scale / 16 + 1.2, Math.max(-off, off - FIELD_WIDE));
        const up = 1 - smoothstep(halfHeight, halfHeight + 22, Math.abs(wy - base));
        buf.set(x, y, colour, strength * along * up * verge);
      }
    }
  }
  const profile = standProfile(look);
  if (look.signs?.kind === 'host') {
    const name = venueBoard(profile);
    strip(name.gx, name.gy, name.z + 11, NAMEBOARD_W / 2, 10, 0.65);
    if (!look.stand && look.fill) strip(1, -3, 14, 74, 25, 0.39);
  }
  if (profile.far !== null) {
    const gate = membersGate(look.stand, profile);
    strip(gate.centre, gate.front, gate.top + 5, gate.half * 32, 15, 0.67);
    if (look.premierSeason) strip(gate.centre, (gate.front + gate.back) / 2, gate.roof + 15, HONOUR_W / 2, 9, 0.78);
  }
  if (look.canteen && look.fill) {
    const { little, hatch, sign } = kiosk(look.canteen, FIELD_WIDE + RING);
    strip(sign.gx, sign.gy, sign.z + 9, 22, 11, 0.75);
    strip(-3.5, hatch, 5, little ? 34 : 49, 35, 0.47);
    strip(-3.68, hatch + 0.28, 9, 34, 16, 0.8, 0xffd38a);
  }
}

/** Low-res light map over the whole painted stadium (one pixel per `scale`²). */
export function buildLightmap(offsetX: number, g: AtmosphereGrade, scale = 8, ground?: GroundLook): Lightmap {
  const rect = stadiumWorldBounds(offsetX);
  const w = Math.ceil(rect.width / scale);
  const h = Math.ceil(rect.height / scale);
  const buf = new PixelBuffer(w, h);
  for (let y = 0; y < h; y++) {
    const wy = rect.y + (y + 0.5) * scale;
    for (let x = 0; x < w; x++) {
      buf.set(x, y, lightAt(rect.x + (x + 0.5) * scale, wy, offsetX, g));
    }
  }
  const map = { buf, rect, scale };
  if (ground?.signs && g.lighting !== 'day') lightVenue(map, offsetX, g, normalizeGround(ground));
  return map;
}

/** Light maps built last, kept for the next match (about 60 KB each). */
const LIGHTMAPS_KEPT = 4;
const lightmaps = new Map<string, Lightmap>();

/**
 * buildLightmap, kept: the next fixture's are built in an idle slice during the week
 * (matchArtAhead.ts), so the match's start only uploads one. Read-only: never write into it.
 */
export function cachedLightmap(offsetX: number, g: AtmosphereGrade, scale = 8, ground?: GroundLook): Lightmap {
  const venue = g.lighting === 'day' ? '' : venueLightKey(ground);
  const key = `${offsetX}|${scale}|${g.lighting}|${g.pool}|${g.edge}|${g.falloff}|${venue}`;
  let lm = lightmaps.get(key);
  if (lm) {
    lightmaps.delete(key);
  } else {
    lm = buildLightmap(offsetX, g, scale, ground);
    while (lightmaps.size >= LIGHTMAPS_KEPT) lightmaps.delete(lightmaps.keys().next().value!);
  }
  lightmaps.set(key, lm);
  return lm;
}

// ── Particles ────────────────────────────────────────────────────────────────

/**
 * Live-particle budgets for the atmosphere emitters. Rain and wind are mutually
 * exclusive, so a match runs at most one weather set; the try reaction is
 * shared. Kept so atmosphere + MATCH_CAPS stays within MAX_LIVE_PARTICLES.
 */
export const ATMOS_CAPS = {
  rain: 96,
  splash: 16,
  leaves: 64,
  gusts: 16,
  standBurst: 36, // streamers, split evenly between the two sides' emitters
  flashes: 12, // camera-phone flashes in the stands
} as const;

export interface AtmosphereParticles {
  /** Rain streak sprites alive at once (each sprite holds 3 streaks). */
  rain: number;
  splash: number;
  leaves: number;
  gusts: number;
  standBurst: number;
  flashes: number;
  /** Idle camera-phone flashes in the stands (per second), dusk/night only. */
  flashesPerSec: number;
}

/** Emitter budgets for a match; reduced motion halves the moving weather. */
export function atmosphereParticles(weather: WeatherKind, lighting: Lighting, reducedMotion = false): AtmosphereParticles {
  const k = reducedMotion ? 0.5 : 1;
  return {
    rain: weather === 'rain' ? Math.round(ATMOS_CAPS.rain * k) : 0,
    splash: weather === 'rain' && !reducedMotion ? ATMOS_CAPS.splash : 0,
    leaves: weather === 'wind' ? Math.round(ATMOS_CAPS.leaves * k) : 0,
    gusts: weather === 'wind' ? Math.round(ATMOS_CAPS.gusts * k) : 0,
    standBurst: ATMOS_CAPS.standBurst,
    flashes: ATMOS_CAPS.flashes,
    flashesPerSec: reducedMotion || lighting === 'day' ? 0 : lighting === 'night' ? 2.5 : 1.2,
  };
}

/** Rain falls down-and-left at this angle (Phaser degrees: 90 = straight down). */
export const RAIN_ANGLE = 90 + 18;

// ── Textures (white; tinted per emitter) ─────────────────────────────────────

/** Soft radial glow with a bright core and a wide, faint halo. */
export function drawGlow(size = 64): PixelBuffer {
  const b = new PixelBuffer(size, size);
  const c = (size - 1) / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = Math.hypot(x - c, y - c) / (size / 2);
      if (r >= 1) continue;
      const core = 1 - r;
      const halo = 1 - r * r;
      const a = 0.62 * core ** 3 + 0.38 * halo ** 2;
      const i = (y * size + x) * 4;
      b.data[i] = 255;
      b.data[i + 1] = 255;
      b.data[i + 2] = 255;
      b.data[i + 3] = Math.round(a * 255);
    }
  }
  return b;
}

/**
 * Three slanted rain streaks of different lengths in one sprite, so each live
 * particle draws three drops. Slope matches RAIN_ANGLE (≈1px left per 3px down).
 */
export function drawRainStreaks(): PixelBuffer {
  const b = new PixelBuffer(48, 44);
  const streak = (x0: number, y0: number, len: number, alpha: number): void => {
    for (let i = 0; i < len; i++) {
      const x = x0 - i / 3;
      const left = Math.floor(x);
      const frac = x - left;
      const a = alpha * (0.28 + (0.72 * i) / (len - 1));
      b.set(left, y0 + i, 0xffffff, a * (1 - frac));
      b.set(left + 1, y0 + i, 0xffffff, a * frac);
    }
  };
  // Space the two faint drops away from the foreground streak so they
  // blend with neighbouring particles instead of falling in tight triplets.
  streak(5, 28, 11, 0.66);
  streak(27, 9, 16, 1);
  streak(46, 0, 8, 0.54);
  return b;
}

/** Droplets around a flattened impact ring. The emitter spreads it across the turf. */
export function drawRainSplash(): PixelBuffer {
  const b = new PixelBuffer(11, 7);
  b.set(2, 1, 0xffffff, 0.62);
  b.set(8, 0, 0xffffff, 0.72);
  b.set(5, 2, 0xffffff, 0.7);
  b.set(3, 3, 0xffffff, 0.45);
  b.set(7, 3, 0xffffff, 0.45);
  b.line(0, 5, 2, 4, 0xffffff, 0.64);
  b.line(8, 4, 10, 5, 0xffffff, 0.64);
  b.line(2, 6, 8, 6, 0xffffff, 0.8);
  b.set(5, 5, 0xffffff);
  return b;
}

/** A pointed leaf, with a bright midrib and a darker underside. */
export function drawLeaf(): PixelBuffer {
  const b = new PixelBuffer(7, 4);
  b.line(1, 0, 3, 0, 0xd0d0d0);
  b.line(0, 1, 5, 1, 0xffffff);
  b.line(1, 2, 5, 2, 0xa0a0a0);
  b.line(2, 3, 3, 3, 0x777777);
  b.set(6, 3, 0xa0a0a0);
  return b;
}

/** A tapering gust with a lighter, shorter streak alongside its core. */
export function drawGust(len = 40): PixelBuffer {
  const b = new PixelBuffer(len, 5);
  for (let x = 0; x < len; x++) {
    const a = Math.sin((Math.PI * (x + 0.5)) / len);
    b.set(x, 0, 0xffffff, a);
    b.set(x, 1, 0xffffff, a * 0.38);
    b.set(x, 4, 0xffffff, a ** 5 * 0.32);
  }
  return b;
}

// ── Floodlights coming on (#673) ─────────────────────────────────────────────

/** Each bank starts this long after the one before (ms), stutters for FLICKER_MS, then warms up over WARM_MS. */
export const LIGHTS_STAGGER_MS = 450;
export const LIGHTS_FLICKER_MS = 360;
export const LIGHTS_WARM_MS = 2200;

/**
 * How far floodlight bank `bank` is on, 0..1, `ms` after kick-off at a dusk or night
 * fixture: off until its turn, a stutter (on, off, on), then a metal-halide warm-up
 * from a third to full. Wall-clock only. The ground's whole set is on by
 * `lightsOnMs(banks)`.
 */
export function floodlightRamp(ms: number, bank: number): number {
  const t = ms - bank * LIGHTS_STAGGER_MS;
  if (t <= 0) return 0;
  if (t < LIGHTS_FLICKER_MS) return [0.6, 0, 0.45, 0, 0.35][Math.floor((t / LIGHTS_FLICKER_MS) * 5)] ?? 0;
  const w = Math.min(1, (t - LIGHTS_FLICKER_MS) / LIGHTS_WARM_MS);
  return 0.35 + 0.65 * (1 - (1 - w) * (1 - w));
}

/** When every one of `banks` floodlight banks is fully on (ms after kick-off). */
export function lightsOnMs(banks: number): number {
  return (banks - 1) * LIGHTS_STAGGER_MS + LIGHTS_FLICKER_MS + LIGHTS_WARM_MS;
}
