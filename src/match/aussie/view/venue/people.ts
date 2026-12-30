// src/match/aussie/view/venue/people.ts — the ones with something to do: two kids and a footy, the dog that
// wants it, the cook, the runner and the trainers, the kid on the scoreboard. Heads and shoulders are the
// family's own supporters (art/match/fans.ts) with legs drawn under them, at two texels to a world pixel.
// And the legs of everybody who stands still, painted straight onto the ground. Pure.
import { noise2, PixelBuffer, shade } from '../../../../art/pixel';
import { drawSpectator, type CrowdFrame, type CrowdView } from '../../../../art/match/crowd';
import { FAN_H, FAN_PX, FAN_W } from '../../../../art/match/fans';
import type { ClubPaint } from '../contracts';
import type { VenueCanvas } from './canvas';

export type Legs = 'none' | 'stand' | 'dangle' | 'rug' | 'knees';
const INK = 0x1c1a2a;
const TROUSERS = [0x35486b, 0x2c2f3d, 0x4a5a78, 0x8a7a58, 0x56604a, 0x3d3a44] as const;
const SKIN = [0xf3c9a0, 0xd59a68, 0xb97a4e, 0x8a5636] as const;

/** From the waist down, at a world pixel: jeans, or shorts whatever the weather. */
export function paintLegs(cv: VenueCanvas, x: number, y: number, legs: Legs, r: number, waist: number): void {
  if (legs === 'none') return;
  const id = Math.floor(r * 1e6);
  const c = TROUSERS[Math.floor(noise2(id, 3, 701) * TROUSERS.length)]!;
  const shorts = noise2(id, 4, 701) < 0.3;
  const skin = SKIN[Math.floor(noise2(id, 5, 701) * SKIN.length)]!;
  const shoe = noise2(id, 6, 701) < 0.5 ? 0xe9e6da : 0x33303a;
  const leg = (from: number, long: number, wide: number, top: number): void => {
    for (let j = 0; j < long; j++) for (let i = 0; i < wide; i++) {
      const base = j >= long - 2 ? shoe : shorts && j > long * 0.4 ? skin : c;
      cv.set(x + from + i, y + top + j, i === wide - 1 ? shade(base, 0.76) : base);
    }
  };
  if (legs === 'stand') {
    cv.rect(x - 5, y, 9, 3, c); cv.rect(x + 3, y, 1, 3, shade(c, 0.76));
    leg(-5, waist - 2, 4, 2); leg(1, waist - 2, 3, 2);
    // What he stands on is darker for it.
    for (let i = -7; i < 9; i++) if ((i < -5 || i > 3)) cv.set(x + i, y + waist, 0x14301f, 0.4);
  } else if (legs === 'dangle') { cv.rect(x - 5, y, 9, 2, c); leg(-5, 9, 3, 1); leg(1, 9, 3, 1); }
  else if (legs === 'knees') { cv.rect(x - 5, y, 4, 3, INK); cv.rect(x + 1, y, 4, 3, INK); for (const a of [-5, 1]) { cv.rect(x + a, y + 3, 3, 3, skin); cv.rect(x + a, y + 6, 3, 2, 0xe9e6da); } }
  else { cv.rect(x - 6, y, 5, 3, shorts ? skin : c); cv.rect(x + 1, y, 5, 3, shorts ? shade(skin, 0.9) : shade(c, 0.86)); cv.rect(x - 7, y + 2, 3, 2, shoe); cv.rect(x + 4, y + 2, 3, 2, shoe); }
}

// ── The cast ──
/** A cell in texels, and where its feet are in it. */
export const CELL = { w: 40, h: 82, x: 20, y: 79 } as const;
export { FAN_PX };
type Stance = 'stand' | 'step' | 'kick';

interface Look { shirt: number; gear: number; who: number; view: CrowdView; legs: number; sock?: number; shoe?: number; tall?: number }
function person(l: Look, frame: CrowdFrame, stance: Stance): PixelBuffer {
  const b = new PixelBuffer(CELL.w, CELL.h);
  const long = l.tall ?? 27;
  const top = CELL.y - long;
  const limb = (x0: number, y0: number, x1: number, y1: number): void => {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let i = 0; i <= n; i++) {
      const k = n ? i / n : 0;
      const x = Math.round(x0 + (x1 - x0) * k);
      const y = Math.round(y0 + (y1 - y0) * k);
      const base = k > 0.88 ? (l.shoe ?? 0x2c2a33) : k > 0.62 && l.sock !== undefined ? l.sock : k > 0.4 && l.sock !== undefined ? 0xe0b088 : l.legs;
      for (let w = 0; w < 6; w++) b.set(x - 3 + w, y, w > 3 ? shade(base, 0.78) : base);
    }
    b.fillRect(x1 - 4, y1 - 1, 8, 2, l.shoe ?? 0x2c2a33);
  };
  const [cx, foot] = [CELL.x, CELL.y - 1];
  if (stance === 'kick') { limb(cx - 4, top, cx - 5, foot); limb(cx + 4, top, cx + 15, foot - 15); }
  else if (stance === 'step') { limb(cx + 4, top, cx - 5, foot - 3); limb(cx - 3, top, cx + 8, foot); }
  else { limb(cx - 5, top, cx - 6, foot); limb(cx + 5, top, cx + 6, foot); }
  b.fillRect(cx - 9, top - 1, 18, 6, l.legs);
  b.outline(INK);
  b.blit(drawSpectator(l.shirt, l.who, l.view, frame, l.gear), cx - FAN_W / 2, top + 1 - FAN_H + 2);
  for (let j = -3; j <= 3; j++) for (let i = -14; i <= 14; i++) if ((i / 14) ** 2 + (j / 3) ** 2 < 1 && CELL.y + j < CELL.h && !b.get(cx + i, CELL.y + j - 1).alpha) b.set(cx + i, CELL.y + j - 1, 0x12301f, 0.34);
  return b;
}

/** Red heeler, more or less: 0 and 1 running, 2 sitting up for a chip. Faces right. */
export function drawDog(pose: 0 | 1 | 2): PixelBuffer {
  const b = new PixelBuffer(CELL.w, CELL.h);
  const y = CELL.y;
  const coat = 0xb0663a;
  const pale = 0xe8c79a;
  const dark = 0x5a3524;
  const blob = (cx: number, cy: number, rx: number, ry: number, c: number): void => {
    for (let j = -ry; j <= ry; j++) for (let i = -rx; i <= rx; i++) if ((i / (rx + 0.4)) ** 2 + (j / (ry + 0.4)) ** 2 < 1) b.set(cx + i, cy + j, j < -ry * 0.3 ? shade(c, 1.12) : j > ry * 0.5 ? shade(c, 0.8) : c);
  };
  const leg = (x0: number, x1: number, top: number): void => { for (let j = 0; j < y - top; j++) b.fillRect(Math.round(x0 + ((x1 - x0) * j) / (y - top)), top + j, 3, 1, j > (y - top) * 0.6 ? pale : coat); };
  if (pose === 2) {
    leg(24, 25, y - 11); leg(15, 17, y - 5); blob(19, y - 9, 6, 8, coat); blob(22, y - 9, 3, 6, pale); b.line(12, y - 3, 6, y - 7, dark); b.line(12, y - 4, 6, y - 8, coat);
    blob(25, y - 20, 5, 4, coat); blob(31, y - 18, 3, 2, pale);
  } else {
    const s = pose ? 1 : -1;
    leg(12, 12 - 5 * s, y - 9); leg(15, 15 + 4 * s, y - 9); leg(25, 25 + 5 * s, y - 9); leg(28, 28 - 4 * s, y - 9);
    blob(20, y - 13, 10, 5, coat); blob(24, y - 11, 5, 3, pale); b.line(10, y - 15, 4, y - 21 + pose, coat); b.line(10, y - 14, 4, y - 20 + pose, dark);
    blob(31, y - 19, 5, 4, coat); blob(36, y - 17, 3, 2, pale);
  }
  const hx = pose === 2 ? 25 : 31;
  const hy = pose === 2 ? y - 20 : y - 19;
  b.fillRect(hx - 4, hy - 7, 3, 5, dark); b.fillRect(hx + 1, hy - 7, 3, 5, dark);
  b.set(hx + 2, hy - 1, INK); b.set(hx + 3, hy - 1, INK); b.fillRect(hx + 7, hy + 1, 2, 2, INK);
  b.outline(INK);
  return b;
}

/** A gull after a chip: up, and down on it. */
export function drawGull(pose: 0 | 1): PixelBuffer {
  const b = new PixelBuffer(CELL.w, CELL.h);
  const y = CELL.y;
  b.fillRect(18, y - 4, 1, 4, 0xd8622c); b.fillRect(21, y - 4, 1, 4, 0xd8622c);
  for (let j = -3; j <= 3; j++) for (let i = -7; i <= 6; i++) if ((i / 7) ** 2 + (j / 3.4) ** 2 < 1) b.set(20 + i, y - 7 + j, j < 0 && i < 3 ? 0xaab4bc : 0xffffff);
  b.fillRect(11, y - 8, 4, 2, INK);
  const [hx, hy] = pose ? [28, y - 6] : [25, y - 13];
  if (!pose) b.fillRect(24, y - 11, 3, 4, 0xffffff);
  b.fillRect(hx - 2, hy - 1, 5, 4, 0xffffff); b.set(hx + 1, hy, INK); b.fillRect(hx + 3, hy + 1, 3, 1, 0xd8622c);
  b.outline(0x4a5560);
  return b;
}

/** The kids' ball: red, and past its best. */
export function drawFooty(turned: 0 | 1): PixelBuffer {
  const b = new PixelBuffer(CELL.w, CELL.h);
  const [rx, ry] = turned ? [3, 5] : [5, 3];
  for (let j = -ry; j <= ry; j++) for (let i = -rx; i <= rx; i++) if ((i / (rx + 0.3)) ** 2 + (j / (ry + 0.3)) ** 2 < 1) b.set(20 + i, CELL.y - 5 + j, i + j < -2 ? 0xe8604a : i + j > 3 ? 0x8c2a22 : 0xc23c2c);
  b.outline(INK);
  return b;
}

/** Everybody, by name and pose. */
export function cast(home: ClubPaint, away: ClubPaint): { name: string; buf: PixelBuffer }[] {
  const out: { name: string; buf: PixelBuffer }[] = [];
  const all = (name: string, l: Look, poses: readonly (readonly [CrowdFrame, Stance])[]): void => poses.forEach(([f, s], i) => out.push({ name: `${name}${i}`, buf: person(l, f, s) }));
  const kid = { legs: 0x2b3350, shoe: 0xf0ede2, tall: 19 };
  // 0 waiting, 1 kicking, 2 up for it.
  all('kidA', { ...kid, shirt: home.main, gear: home.trim, who: 5, view: 'front' }, [[0, 'stand'], [2, 'kick'], [1, 'step']]);
  all('kidB', { ...kid, shirt: away.main, gear: away.trim, who: 10, view: 'back' }, [[0, 'stand'], [2, 'kick'], [1, 'step']]);
  // 0 minding it, 1 turning them, tongs aloft.
  all('cook', { shirt: 0xf4f1e6, gear: 0xc8382f, who: 9, view: 'front', legs: 0x2c2f3d }, [[0, 'stand'], [2, 'stand']]);
  all('runner', { shirt: 0xf26a9a, gear: 0xfff3f7, who: 1, view: 'front', legs: 0x23263a, sock: 0xffffff }, [[0, 'stand'], [5, 'step']]);
  all('trainer', { shirt: 0x59c0d8, gear: 0xffffff, who: 6, view: 'front', legs: 0x23263a, sock: 0xffffff }, [[0, 'stand'], [5, 'stand']]);
  all('coach', { shirt: shade(home.trim, 1), gear: home.main, who: 8, view: 'front', legs: 0x3a3d47 }, [[0, 'stand'], [2, 'stand'], [3, 'stand']]);
  all('scorer', { shirt: home.main, gear: home.trim, who: 10, view: 'back', legs: 0x35486b, tall: 19 }, [[0, 'stand'], [1, 'stand']]);
  for (const p of [0, 1, 2] as const) out.push({ name: `dog${p}`, buf: drawDog(p) });
  for (const p of [0, 1] as const) out.push({ name: `gull${p}`, buf: drawGull(p) }, { name: `ball${p}`, buf: drawFooty(p) });
  return out;
}
