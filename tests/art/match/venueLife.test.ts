import { describe, expect, it } from 'vitest';
import { atmosphereGrade, cachedLightmap, luma } from '../../../src/art/match/atmosphere';
import { fixtureArtKey } from '../../../src/art/match/fixtureArt';
import { Canvas3D, isoProject, isoUnproject } from '../../../src/art/match/iso3d';
import { buildKit } from '../../../src/art/match/kit';
import { scoreboardOrigin } from '../../../src/art/match/scoreboard';
import {
  cameraWorldBounds, CLASSIC_GROUND, normalizeGround, RING, stadiumWorldBounds,
  standProfile, venueBoard, type GroundLook,
} from '../../../src/art/match/stadium';
import { paintNameboard } from '../../../src/art/match/venue';
import { kiosk, membersGate, paintMembers, paintPicnic, paintQueue } from '../../../src/art/match/venueLife';
import { FIELD_WIDE, fieldOffsetX } from '../../../src/scenes/matchField';

const offset = fieldOffsetX();
const near = FIELD_WIDE + RING;
const home = buildKit(0x1e3a8a, 0xfacc15, 'plain');
const away = buildKit(0x711218, 0xffffff, 'hoops');
const club: GroundLook = {
  ...CLASSIC_GROUND, queue: 7, premierSeason: 5,
  signs: { kind: 'host', club: 'TIGERS', ground: 'FIGTREE OVAL' },
};

describe('the hill, the members and the pie queue (#2060)', () => {
  it('changes the painting for a new queue or season, and drops details the ground cannot show', () => {
    const key = (look: GroundLook) => fixtureArtKey(offset, { home, away }, look);
    expect(new Set([club, { ...club, queue: 1 }, { ...club, premierSeason: 6 }].map(key)).size).toBe(3);
    expect(key({ ...club, queue: 100 })).toBe(key(club));
    for (const look of [{ ...club, fill: 0 }, { ...club, canteen: 0 }, { ...club, queue: NaN }] as const) {
      expect(normalizeGround(look).queue).toBeUndefined();
    }
    for (const look of [{ ...club, stand: 0 }, { ...club, premierSeason: -5 }, { ...club, premierSeason: 1.5 }] as const) {
      expect(normalizeGround(look).premierSeason).toBeUndefined();
    }
    const neutral: GroundLook = { ...CLASSIC_GROUND, signs: { kind: 'neutral', home: 'TIGERS', away: 'MAGPIES' } };
    for (const look of [CLASSIC_GROUND, neutral]) {
      expect(key({ ...look, queue: 4, premierSeason: 9 })).toBe(key(look));
    }
  });

  it('keeps every figure and sign in camera reach, off the field and clear of both boards', () => {
    const bounds = stadiumWorldBounds(offset);
    const camera = cameraWorldBounds(offset);
    for (const stand of [0, 1, 2, 3] as const) {
      const look = normalizeGround({ ...club, stand, canteen: stand });
      const cv = new Canvas3D(bounds.x, bounds.y, bounds.width, bounds.height, offset);
      const profile = standProfile(look);
      const board = venueBoard(profile);
      const sign = new Canvas3D(bounds.x, bounds.y, bounds.width, bounds.height, offset);
      paintNameboard(sign, sign.at(board.gx, board.gy, board.z), 1, home, 'T'.repeat(24), board.posts);
      const score = scoreboardOrigin(offset, look);
      if (stand) {
        paintMembers(cv, home, look, profile);
        paintQueue(cv, home, 7, stand, near);
      } else {
        paintPicnic(cv, home);
      }
      const pixels = new Uint32Array(cv.buf.data.buffer);
      let far = 0;
      let queue = 0;
      for (let i = 0; i < pixels.length; i++) {
        if (!pixels[i]) continue;
        const x = cv.ox + i % cv.buf.w;
        const y = cv.oy + Math.floor(i / cv.buf.w);
        if (x < camera.x || x >= camera.x + camera.width || y < camera.y || y >= camera.y + camera.height) {
          throw new Error(`Outside camera at ${x}, ${y} on stand ${stand}`);
        }
        const { gy } = isoUnproject(x, y, offset);
        if (gy > FIELD_WIDE) { queue++; continue; }
        if (gy >= 0) throw new Error(`On field at ${x}, ${y} on stand ${stand}`);
        if (x >= score.x || sign.buf.data[i * 4 + 3]) {
          throw new Error(`Over a board at ${x}, ${y} on stand ${stand}`);
        }
        far++;
      }
      expect(far).toBeGreaterThan(1000);
      if (stand) expect(queue).toBeGreaterThan(1000);
    }
  });

  it('reuses lights in the same places and leaves a linear-filter margin round the pitch', () => {
    const day = atmosphereGrade('rain', 'day');
    const night = atmosphereGrade('rain', 'night');
    expect(cachedLightmap(offset, day, 8, club)).toBe(cachedLightmap(offset, day));
    const base = cachedLightmap(offset, night);
    const map = cachedLightmap(offset, night, 8, club);
    expect(cachedLightmap(offset, night, 8, { ...club, queue: 2, premierSeason: 11 })).toBe(map);
    expect(cachedLightmap(offset, night, 8, { ...club, premierSeason: 0 })).not.toBe(map);
    const { buf, rect, scale } = map;
    const lightGain = (gx: number, gy: number, z: number) => {
      const p = isoProject(gx, gy, z, offset);
      const x = Math.floor((p.x - rect.x) / scale);
      const y = Math.floor((p.y - rect.y) / scale);
      return luma(buf.get(x, y).color) - luma(base.buf.get(x, y).color);
    };
    const profile = standProfile(club);
    const name = venueBoard(profile);
    const entry = membersGate(club.stand, profile);
    const { hatch } = kiosk(club.canteen, near);
    expect(lightGain(name.gx, name.gy, name.z + 11)).toBeGreaterThan(45);
    expect(lightGain(entry.centre, entry.front, entry.top + 9)).toBeGreaterThan(45);
    expect(lightGain(-3.78, hatch + 0.42, 10)).toBeGreaterThan(45);
    for (let y = 0; y < buf.h; y++) for (let x = 0; x < buf.w; x++) {
      if (buf.get(x, y).color === base.buf.get(x, y).color) continue;
      const { gy } = isoUnproject(rect.x + (x + 0.5) * scale, rect.y + (y + 0.5) * scale, offset);
      if (gy >= -scale / 16 && gy <= FIELD_WIDE + scale / 16) throw new Error('Light spill on field');
    }
  });
});
