import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

it.each([60, 80, 100] as const)('keeps every turf pixel off the %sm markings, bonus zones and post shadows', async length => {
  vi.resetModules();
  vi.stubGlobal('name', length === 60 ? 'match-art' : `match-art--field-${length}`);
  const { FIELD_LENGTH } = await import('../../../src/match/core/field');
  const { FIELD_LONG, FIELD_WIDE, fieldOffsetX, TEN_METRES } = await import('../../../src/scenes/matchField');
  const { POST_GX, POST_GY, POST_SHADOW_TILES } = await import('../../../src/art/match/stadium');
  const { isoUnproject } = await import('../../../src/art/match/iso3d');
  const { pitchWear } = await import('../../../src/art/match/pitchWear');
  expect(FIELD_LENGTH).toBe(length);
  const offset = fieldOffsetX();
  const lines = Array.from({ length: 11 }, (_, n) => Math.round((POST_GX[0] + n * TEN_METRES) * 64) / 64);
  for (const layer of ['dry', 'wet', 'sheen'] as const) {
    const patches = pitchWear(layer);
    expect(pitchWear(layer)).toBe(patches);
    expect(patches).toHaveLength(3);
    for (const [i, { x, y, buf }] of patches.entries()) {
      const cx = [POST_GX[0], FIELD_LONG / 2, POST_GX[1]][i]!;
      let near = 0;
      let peak = 0;
      expect(buf.w).toBeLessThanOrEqual(512);
      for (let n = 3; n < buf.data.length; n += 4) {
        const alpha = buf.data[n]!;
        if (!alpha) continue;
        peak = Math.max(peak, alpha);
        const pixel = (n - 3) / 4;
        const { gx, gy } = isoUnproject(x + pixel % buf.w + 0.5, y + Math.floor(pixel / buf.w) + 0.5, offset);
        if (gx <= POST_GX[0] || gx >= POST_GX[1] || gy <= FIELD_WIDE * 0.16 || gy >= FIELD_WIDE * 0.84) {
          throw new Error(`Over the in-goal or touch dashes at ${gx}, ${gy}`);
        }
        if (lines.some(line => Math.abs(gx - line) <= 2 / 64)
            || (Math.abs(gx - lines[5]!) < 0.09 && Math.abs(gy - FIELD_WIDE / 2) < 0.09)) {
          throw new Error(`Over a line or centre mark at ${gx}, ${gy}`);
        }
        for (const post of POST_GX) {
          if (gx < post || gx > post + POST_SHADOW_TILES) continue;
          if (POST_GY.some(py => Math.abs(gy - py) < 0.05)
              || (Math.abs(gx - (post + 0.95)) < 0.05 && gy > POST_GY[0] && gy < POST_GY[1])) {
            throw new Error(`Over a goalpost shadow at ${gx}, ${gy}`);
          }
        }
        if (Math.abs(gx - cx) < 1 && Math.abs(gy - FIELD_WIDE / 2) < 2 && alpha > 20) near++;
      }
      expect(near).toBeGreaterThan(100);
      expect(peak).toBeLessThanOrEqual(layer === 'sheen' ? 96 : 250);
    }
  }
  // The same scars darken in the rain.
  const red = (mode: 'dry' | 'wet') => pitchWear(mode)[1]!.buf.data
    .reduce((sum, c, i, bytes) => sum + (i % 4 === 0 ? c * bytes[i + 3]! : 0), 0);
  expect(red('wet')).toBeLessThan(red('dry'));
});
