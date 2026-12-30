// Match-day details painted straight into the fixture's background (#2060).
// Grid positions for the buildings and grass, whole world pixels for the little
// figures. The same supporters and shirts as the animated crowd, with legs.
import { reduce } from '../../labs/art/chibi/scale';
import { eskyArt } from '../grounds/trainingKit';
import { mix, PixelBuffer, shade } from '../pixel';
import { drawSpectator } from './crowd';
import { FAN_PX, FANS } from './fans';
import { drawText, textWidth } from './font';
import { isoUnproject, type Canvas3D } from './iso3d';
import { OUTLINE, type Kit } from './kit';
import type { GroundLevel, GroundLook, StandProfile } from './stadium';

const CREAM = 0xfff4d7;
const IRON = 0xbac6c9;
const STEEL = 0x536070;

/** A little contact shadow, with a soft edge on the grass. */
function shadow(b: PixelBuffer, x: number, y: number, r: number): void {
  for (let i = -2; i <= 2; i++) b.fillRect(x - r + i + Math.abs(i), y + i, 2 * (r - Math.abs(i)), 1, 0x202037, 0.34);
}

function supporter(b: PixelBuffer, x: number, y: number, who: number, shirt: number, trim: number, cook = false): void {
  const fan = reduce(drawSpectator(shirt, who, cook ? 'front' : 'back', 0, trim), FAN_PX);
  const legs = FANS[who]!.kid ? 5 : 8;
  shadow(b, x, y, 9);
  for (const dx of [-5, 0]) {
    b.fillRect(x + dx, y - legs, 5, legs, OUTLINE);
    b.fillRect(x + dx + 1, y - legs, 3, legs - 2, who % 2 ? STEEL : 0x495580);
    if (who % 3 === 2) b.fillRect(x + dx + 1, y - 4, 3, 2, FANS[who]!.look.skin);
    b.fillRect(x + dx - 1, y - 2, 5, 2, OUTLINE);
    b.fillRect(x + dx - 1, y - 1, 5, 1, IRON);
  }
  b.blit(fan, x - fan.w / 2, y - legs - fan.h + 1);
}

// The queue turns at the first hatch, then runs along the grass verge, clear
// of the front terraces. Heights, hats and the odd neutral shirt break it up.
const QUEUE = [
  [-3.78, 2.42, 2], [-3.94, 3.05, 5], [-3.32, 3.30, 1], [-2.77, 3.28, 9],
  [-2.24, 3.22, 7], [-1.70, 3.29, 10], [-1.24, 3.21, 3],
] as const;
export const QUEUE_LIMIT = QUEUE.length;

export function pieQueueLength(attendance: number): number {
  return Math.min(QUEUE_LIMIT, Math.ceil(attendance / 500));
}

/** The existing small hatch and striped kiosk have different counter heights. */
export function kiosk(level: GroundLevel, near: number) {
  const little = level === 1;
  return {
    little, hatch: near + (little ? 1.45 : 2), side: little ? -2.7 : -2.2,
    sign: { gx: -3.53, gy: near + 0.97, z: little ? 15 : 22 },
  };
}

export function paintQueue(cv: Canvas3D, kit: Kit, count: number, level: GroundLevel, near: number): void {
  // Replace a short length of the hedge with the paved approach to the hatch.
  const { little, hatch, side, sign } = kiosk(level, near);
  const end = -0.75;
  cv.poly([
    { gx: -4.5, gy: hatch, z: 0 }, { gx: end, gy: near + 2, z: 0 },
    { gx: end, gy: near + 3.68, z: 0 }, { gx: -3.9, gy: near + 3.68, z: 0 },
    { gx: -4.5, gy: near + 3, z: 0 },
  ], 0x918f7b, (x, y) => {
    const { gx, gy } = isoUnproject(x + cv.ox, y + cv.oy, cv.offsetX);
    const join = (d: number) => d * 1.5 - Math.floor(d * 1.5) < 0.05;
    return gy > near + 3.57 || join(gx) || join(gy) ? 0x797869 : 0x918f7b;
  });
  lintel(cv, cv.at(sign.gx, sign.gy, sign.z), 42, 'PIES', 0xa6372f, CREAM);
  // A louvred vent above a stack of empty milk crates at the short end.
  const top = little ? 12 : 17;
  cv.face({ gx: side, gy: hatch - 0.25 }, { gx: side, gy: hatch - 0.69 }, top - 6, top, IRON,
    (u, v) => u < 0.08 || u > 0.92 || Math.floor(v) % 2 === 0 ? STEEL : IRON);
  for (const z of little ? [0] : [0, 6]) {
    const colour = z ? 0x517583 : 0x954934;
    cv.box(side, hatch - 0.41, side + 0.32, hatch - 0.1, z, z + 6, shade(colour, 1.3), colour, shade(colour, 0.7));
    cv.face({ gx: side + 0.32, gy: hatch - 0.17 }, { gx: side + 0.32, gy: hatch - 0.33 }, z + 3, z + 5, OUTLINE);
  }
  if (!count) return;
  // A lit pie warmer on the counter, and tomato sauce within reach.
  const left = little ? -3.69 : -3.26;
  const sill = little ? 4 : 6;
  cv.box(left, hatch, left + 0.44, hatch + 0.13, sill - 1, sill + 1, IRON, STEEL, STEEL);
  cv.face({ gx: left + 0.02, gy: hatch }, { gx: left + 0.38, gy: hatch }, sill + 1, sill + 6, 0xfcc478,
    (u, v) => v > sill + 5 ? CREAM : (Math.floor(u * 11) % 4 === 0 ? 0xac5931 : 0xe79842));
  const bottle = cv.at(left + 0.44, hatch + 0.09, sill + 1);
  cv.buf.fillRect(bottle.x, bottle.y - 7, 1, 2, CREAM);
  cv.buf.fillRect(bottle.x - 1, bottle.y - 5, 3, 5, 0xde382c);
  const shirts = [kit.jersey, 0xd76a46, kit.trim, 0xe7dbb9, kit.jersey, kit.trim, 0x366372];
  for (let i = 0; i < count; i++) {
    const [gx, gy, who] = QUEUE[i]!;
    const p = cv.at(gx, near + gy - (little ? 0.42 : 0));
    supporter(cv.buf, Math.round(p.x), Math.round(p.y), who, shirts[i]!, i % 2 ? kit.jersey : kit.trim);
  }
}

/** A tucker-mad kelpie, ears up, eyes on the hotplate. */
function kelpie(b: PixelBuffer, x: number, y: number, trim: number): void {
  const dog = new PixelBuffer(30, 22);
  dog.sprite([
    '......k....k...............',
    '......kk..kk...............',
    '......ktkkak...............',
    '.....kwwkkak...............',
    '....ktwwtkak...............',
    '....kKwwKtkak..............',
    '.KKwwwwwttkkk.............w',
    '.kwwwwwwttkkk............ww',
    '..kkkkkkktttk...........aa.',
    '....pp.wwcccckkkkkaaa..ka..',
    '.......wwwakaaaaaaaakkaa...',
    '.......wwwkkaaaaaaakkka....',
    '........wwkkkkkkkkkkkk.....',
    '........wtkkttttttttkk.....',
    '........kt.k.......tk.k....',
    '........tt.t.......tt.t....',
    '........ww.w.......tw.t....',
    '.......www.ww.....www.ww...',
  ], { k: 0x322839, K: 0x100d19, a: 0x564350, t: 0xdc8a44, w: CREAM, c: trim, p: 0xf47478 }, 1, 1);
  dog.outline(OUTLINE);
  shadow(b, x, y, 12);
  b.blit(dog, x - 15, y - 19);
}

/** Two folding X-frames. The backs and slings are cut from club strip. */
function chair(b: PixelBuffer, x: number, y: number, cloth: number, piping: number): void {
  shadow(b, x, y, 12);
  for (const dx of [-9, 6]) {
    for (const dir of [-1, 1]) {
      const a = x + dx + 4 * dir;
      const c = x + dx - 4 * dir;
      b.line(a, y - 11, c, y, OUTLINE);
      b.line(a + 1, y - 11, c + 1, y, IRON);
      b.fillRect(c, y, 3, 2, OUTLINE);
    }
  }
  b.sprite([
    '..mmmmmmmmmmmmmmmmmm.',
    '..mlllllllcccccccccm.',
    '..mccccccccccccccccm.',
    '..mccccccccccccccccm.',
    '..mttttttttttttttttm.',
    '..mccccccccccccccccm.',
    '..mccccccccccccccccm.',
    '..mddddddddddddddddm.',
    '..m................m.',
    'mmmmmm..........mmmmm',
    'm.mdddddddddddddddm.m',
    'm.cccccccccccccccc..m',
    'mccccccccccccccccc..m',
    'mttttttttttttttttt..m',
    'mddddddddddddddddd..m',
  ], { m: IRON, t: piping, l: mix(cloth, CREAM, 0.4), c: cloth, d: shade(cloth, 0.7) }, x - 11, y - 22);
}

function barbecue(b: PixelBuffer, x: number, y: number, kit: Kit): void {
  supporter(b, x - 17, y - 6, 8, CREAM, kit.trim, true);
  // A trolley, a red enamel hood, three snags on the hotplate and a gas bottle.
  shadow(b, x, y, 18);
  b.sprite([
    '........mmmmmmmm.............',
    '.....kkkkkkkkkkkkkkk.........',
    '....rhhhhhhrrrrrrrrrd........',
    '...rhhrrrrrrrrrrrrrrrd.......',
    '...rkkkaaaaaaaaaaaakkk.......',
    '...rkaaaaaaaaaaaaaaaak.......',
    '...rkaaaaaaaaaaaaaaaak....w..',
    '...rkaaaaaaaaaaaaaaaak....r..',
    '...rkaaaaaaaaaaaaaaaak...rrr.',
    '...kkkkkkkkkkkkkkkkkkk...rrr.',
    '..kmmmsmmmmmsmmmmmsmmmk..rrr.',
    '.kaaasaaaaasaaaaasaaaakkkkkkk',
    'kmmmsmmmmmsmmmmmsmmmmmkmmmmmm',
    'kaasaaaaasaaaaasaaaaaakkkkkkk',
    'kkkkkkkkkkkkkkkkkkkkkkk.k....',
    'rhhhhrrrrrrrrrrrrrrrddr.k....',
    'rmmkkrrrmmkkrrrmmkkkddr.k....',
    'krrrrrrrrrrrrrrrrrrdddk.k....',
    '.kkkkkkkkkkkkkkkkkkkkk..m....',
    '..mk..........wwww..mk..m....',
    '..mk.........wmmmmw.mk.......',
    '..mk........wwwwwwmmmk.......',
    '..mk........wwwwwmmmmk.......',
    '..mk........wmmmmmmmmk.......',
    '..mkkkkkkkkkkkkkkkkkkk.......',
    '.kkk...............kkk.......',
    '.kmk...............kmk.......',
    '.kkk...............kkk.......',
  ], { m: IRON, h: 0xff9c69, k: OUTLINE, d: 0x8f3534, r: 0xe45139, s: 0xff9e48, w: CREAM, a: STEEL }, x - 12, y - 28);
  b.line(x - 13, y - 17, x - 4, y - 22, CREAM);
  b.line(x - 13, y - 17, x - 3, y - 19, IRON);
  for (const dx of [3, 10]) {
    for (let i = 0; i < 18; i++) {
      b.fillRect(x + dx + Math.sin(i / 3 + dx) * 2, y - 19 - i, 2, 1, CREAM, 0.7 - i * 0.035);
    }
  }
}

/** The open patch next to the hill. A tartan rug and a striped sunshade mark
 * the club colours even at match zoom. Keep cook and dog left of the sign. */
export function paintPicnic(cv: Canvas3D, kit: Kit): void {
  const b = cv.buf;
  const { jersey, trim } = kit;
  const rug = [0xe3ce9c, 0xbf6552, 0x9d443d];
  cv.poly([
    { gx: 0.4, gy: -3.68, z: 0 }, { gx: 2.59, gy: -3.68, z: 0 },
    { gx: 2.59, gy: -2.05, z: 0 }, { gx: 0.4, gy: -2.05, z: 0 },
  ], CREAM, (x, y) => {
    const p = isoUnproject(x + cv.ox, y + cv.oy, cv.offsetX);
    return rug[(Math.floor(p.gx * 5) & 1) + (Math.floor(p.gy * 5) & 1)]!;
  });
  const { x, y } = cv.at(1, -3);
  barbecue(b, x - 67, y - 14, kit);
  kelpie(b, x - 34, y, trim);
  // The parasol post behind the folding chairs, then the panels of the canopy.
  b.fillRect(x + 21, y - 56, 3, 50, OUTLINE);
  b.fillRect(x + 21, y - 56, 1, 50, IRON);
  chair(b, x - 6, y + 15, jersey, trim);
  chair(b, x + 19, y + 27, trim, jersey);
  b.blit(eskyArt(), x + 34, y + 13);
  const ribs = [[-37, -39], [-24, -33], [-6, -31], [13, -31], [29, -34], [38, -40]];
  const tip = { x: x + 22, y: y - 58 };
  for (let i = 1; i < ribs.length; i++) {
    const edge = (n: number) => ({ x: tip.x + ribs[n]![0]!, y: y + ribs[n]![1]! });
    const a = edge(i - 1);
    const c = edge(i);
    const color = i % 2 ? jersey : trim;
    const edgeColour = mix(color, OUTLINE, 0.38);
    b.fillPoly([a, c, { ...c, y: c.y + 5 }, { ...a, y: a.y + 5 }], edgeColour);
    b.fillPoly([tip, a, c], mix(color, CREAM, (5 - i) * 0.055));
    b.line(tip.x, tip.y, c.x, c.y, CREAM, 0.6);
  }
  b.fillRect(tip.x - 1, tip.y - 3, 3, 4, CREAM);
}

/** A double-size line on the entrance's 2:1 fascia. Single-size for long season numbers. */
function lintel(cv: Canvas3D, centre: { x: number; y: number }, width: number, label: string, face: number, ink: number): void {
  const x0 = Math.round(centre.x) - width / 2;
  const foot = (x: number) => Math.round(centre.y) + Math.floor((x - width / 2) / 2);
  for (let x = 0; x < width; x++) {
    cv.buf.fillRect(x0 + x, foot(x) - 18, 1, 19, OUTLINE);
    if (x > 0 && x < width - 1) {
      cv.buf.fillRect(x0 + x, foot(x) - 17, 1, 17, face);
      cv.buf.set(x0 + x, foot(x) - 1, ink);
    }
  }
  const scale = textWidth(label) * 2 <= width - 4 ? 2 : 1;
  const start = Math.floor((width - textWidth(label) * scale) / 2);
  drawText(label, (gx, gy) => {
    const left = start + gx * scale;
    for (let x = left; x < left + scale; x++) {
      cv.buf.fillRect(x0 + x, foot(x) - 9 - Math.floor(5 * scale / 2) + gy * scale, 1, scale, ink);
    }
  });
}

export const HONOUR_W = 114;

/** Gate at the back of the bleachers, then a stair head on the stand's upper
 * concourse. Its whole span fits between the nameboard and the scoreboard,
 * even with the Lid on display. On neutral ground anyone can use it. */
export function membersGate(stand: GroundLevel, profile: StandProfile) {
  const grand = stand === 3;
  const covered = !!profile.wall;
  const centre = 11.96;
  const half = grand ? 1.39 : covered ? 1.24 : 1.05;
  const front = profile.far! - 0.10;
  const depth = grand ? 0.98 : covered ? 0.65 : 0.44;
  const back = front - depth;
  const base = covered ? profile.roofZ : 13;
  const top = base + (covered ? 30 : 36);
  return { grand, covered, centre, half, front, back, base, top, roof: top + 19 };
}

export function paintMembers(cv: Canvas3D, kit: Kit, look: GroundLook, profile: StandProfile): void {
  const { jersey, trim } = kit;
  const neutral = look.signs?.kind === 'neutral';
  const { grand, covered, centre, half, front, back, base, top, roof } = membersGate(look.stand, profile);
  const left = centre - half;
  const right = centre + half;
  const fascia = mix(jersey, OUTLINE, 0.71);
  const light = mix(trim, CREAM, 0.73);
  // Glazed central doors. The free-standing little gate is open between posts.
  if (covered) {
    cv.box(left, back, right, front, base, top, STEEL, OUTLINE, shade(jersey, 0.62));
    cv.face({ gx: left, gy: front }, { gx: right, gy: front }, base + 1, top, STEEL, (u, v) => {
      const px = Math.floor(u * 76);
      const row = Math.floor(v - base);
      if (px < 8 || px > 67) return jersey;
      if (row === 15 || row > 26 || (px - 8) % 15 < 2) return OUTLINE;
      if ((px === 35 || px === 41) && row > 6 && row < 14) return CREAM;
      if (row > 15) return grand ? 0xffd583 : 0xc2ced0;
      return (px + row) % 18 < 4 ? 0x728aaa : 0x46516a;
    });
  }
  for (const gx of [left, right - 0.18]) {
    cv.box(gx, front - 0.16, gx + 0.18, front + 0.07, base, top, IRON, covered ? jersey : 0xab7c53, fascia);
    for (const z of [top - 7, top - 4]) cv.box(gx, front - 0.16, gx + 0.18, front + 0.07, z, z + 2, trim, trim, shade(trim, 0.76));
  }
  // Corrugated iron over the gate grows into the club's canopied entrance.
  cv.box(left, back, right, front, top, roof - 4, OUTLINE, fascia, shade(fascia, 0.75));
  cv.box(left - 0.09, back, right + 0.09, front + 0.10, roof - 4, roof, IRON, trim, STEEL);
  for (let gx = left; gx < right; gx += 0.18) {
    cv.line({ gx, gy: front + 0.1, z: roof }, { gx, gy: back, z: roof }, STEEL, 0.5);
  }
  lintel(cv, cv.at(centre, front + 0.09, top - 1), Math.round(half * 32) * 2, neutral ? 'ENTRY' : 'MEMBERS', fascia, CREAM);
  if (grand) {
    for (const gx of [left + 0.3, right - 0.3]) {
      cv.box(gx, front + 0.01, gx + 0.08, front + 0.18, top - 5, top - 2, CREAM, light, IRON);
    }
  }
  // Mount the first Premier League title on the roof, clear of the entrance.
  if (look.premierSeason) {
    const gy = (front + back) / 2;
    for (const gx of [left + 0.2, right - 0.2]) cv.box(gx, gy - 0.08, gx + 0.08, gy, roof, roof + 7, STEEL, IRON, STEEL);
    lintel(cv, cv.at(centre, gy, roof + 6), HONOUR_W, `PREMIERS YR ${look.premierSeason}`, 0xffda75, OUTLINE);
  }
}
