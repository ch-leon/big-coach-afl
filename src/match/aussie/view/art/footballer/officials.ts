// src/match/aussie/view/art/footballer/officials.ts — what the umpires wear that nobody else does. The
// one in the middle and the two on the boundary are in hot pink and white shorts, which no club would be
// seen dead in, with a whistle; the goal umpires are the
// best-dressed men on the ground: a long white coat, a broad white hat, and two white flags.
import { ink, PixelBuffer, tools, type P, type Ramp } from '../../../../../labs/art/chibi/ink';
import type { Kit } from '../../../sheets';
import type { Shape } from './build';
import { brush } from './easel';
import { girth, trunk } from './kit';
import type { View } from './picture';
import type { Arm, Pose } from './rig';

const PINK = 0xff5fa8;
export const FIELD_KIT: Kit = { design: 'plain', main: PINK, trim: 0xf4f1e6, ink: 0x23262f, shorts: 0xf4f1e6, socks: 0xf4f1e6, sockTrim: PINK };
export const GOAL_KIT: Kit = { design: 'plain', main: 0xf2f0ea, trim: 0xf2f0ea, ink: 0x23262f, shorts: 0x2a2f3d, socks: 0x2a2f3d, sockTrim: 0x2a2f3d };
export const WHITE: Ramp = [0x6d6a80, 0xbdb9c9, 0xf2f0ea, 0xfffdf6, 0xffffff];

/** The whistle on its cord. */
export function whistle(b: PixelBuffer, hip: P, neck: P, s: Shape, view: View, tilt: number): void {
  if (view === 'back') return;
  const { f, g } = brush(b, trunk(hip, neck, tilt));
  const x = view === 'side' ? 8 : 4, w = s.chest * 0.42;
  f(0x23262f, -w, 0, -w + 2, 0, x + 1, 20, x - 1, 20);
  f(0x23262f, w, -1, w + 2, -1, x + 1, 20, x - 1, 20);
  g(0xd7dde6, ink, x - 3, 18, x + 4, 18, x + 4, 23, x - 3, 23);
}

/** The coat below the belt, over both legs, with the buttons down it and its collar. */
export function coat(b: PixelBuffer, q: Pose, s: Shape, view: View): void {
  const { f, g, l } = brush(b, trunk(q.hip, q.neck, q.tilt));
  const w = s.belt * girth(view, q.tilt) + 2;
  // It swings with his knees.
  const [a, z] = [q.near.knee[0], q.far.knee[0]].map((x) => x - q.hip[0]);
  const lo = Math.min(-w - 1, Math.min(a!, z!) - 8), hi = Math.max(w + 1, Math.max(a!, z!) + 8);
  g(WHITE[1], ink, -w, 40, w, 40, hi, 64, hi - 5, 66, lo + 5, 66, lo, 64);
  f(WHITE[2], -w + 3, 41, w - 2, 41, hi - 3, 63, lo + 6, 63);
  f(WHITE[1], -w, 41, w, 41, w, 43, -w, 43);
  const x = view === 'side' ? 9 : 4;
  if (view === 'back') return f(WHITE[1], -1, 46, 1, 46, 1, 66, -1, 66);
  f(WHITE[1], x, 9, x + 2, 9, x + 3, 65, x + 1, 65);
  for (const y of [15, 24, 33]) f(0x4a4d5e, x - 4, y, x - 2, y, x - 2, y + 2, x - 4, y + 2);
  // Lapels, over a dark tie.
  f(0x2a2f3d, x - 2, 1, x + 3, 1, x + 2, 9, x, 11, x - 1, 9);
  f(WHITE[3], -9, -1, -3, -2, x, 10, x - 3, 11);
  f(WHITE[3], 13, -2, 9, -3, x + 2, 10, x + 4, 11);
  l(WHITE[0], -9, 1, x - 3, 12);
}

/** The hat, on the middle of his skull: a crown and a brim you could land a plane on. */
export function hat(b: PixelBuffer, at: P, view: View): void {
  const { f, g, oval } = tools(b, 2 * Math.round(at[0] / 2), 2 * Math.round(at[1] / 2));
  const x = view === 'side' ? 0 : view === 'back' ? -1 : 1;
  const brim = view === 'back' ? -9 : -12;
  g(WHITE[1], ink, x - 21, brim, x - 19, -24, x - 13, -32, x - 4, -34, x + 6, -34, x + 14, -31, x + 19, -24, x + 21, brim);
  f(WHITE[2], x - 18, brim, x - 16, -23, x - 10, -30, x - 3, -32, x + 6, -32, x + 12, -29, x + 16, -23, x + 17, brim);
  f(WHITE[3], x - 13, -22, x - 8, -29, x - 1, -31, x - 5, -24, x - 8, -17, x - 14, -17);
  // The band.
  f(0x2a2f3d, x - 21, brim - 5, x + 21, brim - 5, x + 22, brim, x - 22, brim);
  oval(ink, x, brim + 2, 37, 7);
  oval(WHITE[1], x, brim + 2, 35, 5);
  oval(WHITE[2], x, brim + 1, 34, 4);
  oval(WHITE[3], x - 9, brim - 1, 18, 1);
  // Back over the brim: the crown's own foot.
  f(0x2a2f3d, x - 21, brim - 4, x + 21, brim - 4, x + 18, brim - 1, x - 18, brim - 1);
}

/** A flag in his fist: a short staff and a square of white. */
export function flag(b: PixelBuffer, arm: Arm): void {
  if (arm.staff === undefined) return;
  const t = (arm.staff * Math.PI) / 180, u = Math.cos(t), v = Math.sin(t);
  const side = u < 0 ? -1 : 1;
  const { f, g } = brush(b, (x, y, to) => {
    to[0] = arm.wrist[0] + u * x - v * y * side;
    to[1] = arm.wrist[1] + v * x + u * y * side;
    return to;
  });
  g(WHITE[1], ink, 17, 0, 47, 0, 45, 11, 48, 24, 32, 22, 18, 25, 20, 12);
  f(WHITE[2], 19, 2, 45, 2, 43, 11, 45, 21, 32, 19, 21, 22, 22, 12);
  f(WHITE[3], 21, 3, 34, 3, 32, 10, 33, 16, 23, 18, 24, 11);
  f(WHITE[1], 36, 3, 38, 3, 36, 11, 38, 19, 36, 19, 34, 11);
  g(0xb98a52, ink, -9, -2, 48, -2, 48, 1, -9, 1);
}
