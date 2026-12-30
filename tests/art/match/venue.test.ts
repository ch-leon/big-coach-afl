import { describe, expect, it } from 'vitest';
import { atmosphereGrade, lightAt, mulColor } from '../../../src/art/match/atmosphere';
import { fixtureArtKey } from '../../../src/art/match/fixtureArt';
import { Canvas3D, isoProject, isoUnproject } from '../../../src/art/match/iso3d';
import { buildKit, luminance } from '../../../src/art/match/kit';
import { CLASSIC_GROUND, HOARD, paintBackground, type GroundLook } from '../../../src/art/match/stadium';
import { NAMEBOARD_W, paintNameboard, venueLetters } from '../../../src/art/match/venue';
import { mix } from '../../../src/art/pixel';
import { FIELD_LONG, FIELD_WIDE, fieldOffsetX } from '../../../src/scenes/matchField';

const off = fieldOffsetX();
const home = buildKit(0x1e3a8a, 0xfacc15, 'plain');
const away = buildKit(0x711218, 0xffffff, 'hoops');
const named: GroundLook = { ...CLASSIC_GROUND, signs: { kind: 'host', club: 'TIGERS', ground: 'FIGTREE OVAL' } };

describe('the ground without the score bug (#2031)', () => {
  it('fits real names, including a long visiting club, and leaves unsupported lettering out', () => {
    expect(venueLetters('Bundaberg Cane Cutters')).toBe('BUNDABERG CANE CUTTERS');
    expect(venueLetters('  Kōwhai    Stár’s  ')).toBe("KOWHAI STAR'S");
    expect(venueLetters('Wollongong District Recreation Oval')).toBe('WOLLONGONG DR OVAL');
    expect(venueLetters('A'.repeat(48))).toHaveLength(24);
    expect(venueLetters('東京')).toBe('');
    expect(venueLetters()).toBe('');
  });

  it('keeps 24 letters inside the frame and readable on similar colours through rain at dusk', () => {
    const grade = atmosphereGrade('rain', 'dusk');
    const centre = isoProject(FIELD_LONG / 2, -HOARD, 0, off);
    const light = lightAt(centre.x, centre.y - 10, off, grade);
    const lit = (c: number) => luminance(mix(mulColor(c, light), grade.haze!.color, grade.haze!.alpha));
    for (const jersey of [0x141315, 0xfaf9ed, 0x888888]) {
      const kit = buildKit(jersey, jersey + 1, 'plain');
      const cv = new Canvas3D(0, 0, NAMEBOARD_W + 2, 200, 0);
      const middle = { x: 1 + NAMEBOARD_W / 2, y: 100 };
      paintNameboard(cv, middle, 1, kit, 'T'.repeat(24));
      const at = (x: number, up: number) => cv.buf.get(x, middle.y + Math.floor((x - middle.x) / 2) - up);
      // Both T crossbars and the empty face immediately above them.
      for (const x of [20, NAMEBOARD_W - 20]) {
        expect(Math.abs(lit(at(x, 14).color) - lit(at(x, 15).color))).toBeGreaterThan(65);
      }
      expect(at(0, 14).alpha).toBe(0);
      expect(at(NAMEBOARD_W + 1, 14).alpha).toBe(0);
    }
  });

  it('changes a cached picture when the lettering changes, without painting on the pitch', () => {
    const key = (look: GroundLook) => fixtureArtKey(off, { home, away }, look);
    const renamed: GroundLook = { ...named, signs: { kind: 'host', club: 'TIGERS', ground: 'NORTH OVAL' } };
    const neutral: GroundLook = { ...named, signs: { kind: 'neutral', home: 'TIGERS', away: 'MAGPIES' } };
    expect(new Set([CLASSIC_GROUND, named, renamed, neutral].map(key)).size).toBe(4);
    const base = paintBackground(off, home, away);
    const data = (look: GroundLook) => Buffer.from(paintBackground(off, home, away, look).buf.data.buffer);
    const first = data(named);
    expect(data(renamed).equals(first)).toBe(false);
    const split = data(neutral);
    expect(data(structuredClone(named)).equals(first)).toBe(true);
    expect(data(CLASSIC_GROUND).equals(Buffer.from(base.buf.data.buffer))).toBe(true);
    const pixels = new Uint32Array(base.buf.data.buffer);
    for (const bytes of [first, split]) {
      const changed = new Uint32Array(bytes.buffer, bytes.byteOffset, pixels.length);
      let differences = 0;
      for (let i = 0; i < pixels.length; i++) {
        if (pixels[i] === changed[i]) continue;
        differences++;
        const { gx, gy } = isoUnproject(base.ox + i % base.buf.w, base.oy + Math.floor(i / base.buf.w), off);
        if (gx >= 0 && gy >= 0 && gx <= FIELD_LONG && gy <= FIELD_WIDE) throw new Error('Venue painted on field');
      }
      expect(differences).toBeGreaterThan(0);
    }
  }, 30_000);
});
