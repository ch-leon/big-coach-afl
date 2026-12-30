// src/match/aussie/view/art/footballer/kit.ts — a footballer's limbs and what he wears on them, in the
// rugby match's chibi style: bare arms from the shoulder, short shorts with a good deal of thigh under
// them, long hooped socks and boots. Tape, a strapped knee and the odd long sleeve are his own. The
// skin and cloth ramps, the hands and the boot are the family's (labs/art/chibi). Everything is painted
// at four texels to a world pixel, joint to joint, and reduced once by the composer (body.ts); every
// line is two texels thick or it comes out of that as dirt.
import { grasp } from '../../../../../labs/art/chibi/ball';
import { chalk, cloth as linen, ink, PixelBuffer, tools, type Colour, type P, type Ramp } from '../../../../../labs/art/chibi/ink';
import { boot, callingHand, fist, pointingHand, type Leg } from '../../../../../labs/art/chibi/limbs';
import type { Shape } from './build';
import { brush, type Brush, type Place } from './easel';
import type { View } from './picture';
import type { Arm } from './rig';

/** What he has on that isn't his club's: the same for every match he plays. */
export interface Gear {
  /** Tape on both wrists. */
  tape: boolean;
  /** A long sleeve under the guernsey, and which arm. */
  sleeve?: { on: 'near' | 'far' | 'both'; ramp: Ramp };
  /** A strapped knee. */
  strap?: 'near' | 'far';
  /** Socks fallen to his ankles, like a rover's. */
  socksDown: boolean;
}
/** Who dresses him: his club, or the league. A goal umpire has the coat. */
export type Dress = 'player' | 'umpire' | 'goal';

/** A brush whose y runs from `p` to `q` over `height` units and whose x runs across the limb. */
export function bone(b: PixelBuffer, p: P, q: P, height: number, start: number, end = start): Brush {
  const u = q[0] - p[0], v = q[1] - p[1];
  const length = Math.max(0.01, Math.hypot(u, v));
  return brush(b, (x, y, to) => {
    const t = Math.min(1, Math.max(0, y / height));
    const across = (start + (end - start) * t) / length;
    to[0] = p[0] + x * v * across + (y * u) / height;
    to[1] = p[1] - x * u * across + (y * v) / height;
    return to;
  });
}

/** The body's own ground: y runs from the collar (0) to the belt (43), x across the shoulders, however he leans. */
export function trunk(hip: P, neck: P, tilt: number): Place {
  const t = (tilt * Math.PI) / 180, cos = Math.cos(t), sin = Math.sin(t);
  return (x, y, to) => {
    const u = y / 43;
    to[0] = neck[0] * (1 - u) + hip[0] * u + x * cos;
    to[1] = neck[1] * (1 - u) + hip[1] * u + x * sin;
    return to;
  };
}
/** How wide his body is in a view and a turn: on its side or in profile it is not as wide as square on. */
export function girth(view: View, tilt: number): number {
  const flat = Math.min(1, Math.max(0, Math.abs(tilt) - 25) / 55);
  return (view === 'side' ? 0.84 : 1) * (1 - 0.2 * flat);
}

const covered = (gear: Gear, near: boolean): Ramp | undefined => (gear.sleeve && (gear.sleeve.on === 'both' || gear.sleeve.on === (near ? 'near' : 'far')) ? gear.sleeve.ramp : undefined);

/** From the shoulder to the elbow: the cap of the shoulder, then the biceps. */
export function upperArm(b: PixelBuffer, arm: Arm, c: Colour, s: Shape, gear: Gear, dress: Dress, near: boolean): void {
  const { f, g } = bone(b, arm.shoulder, arm.elbow, 21, s.arm * 1.06, s.arm);
  const k = dress === 'goal' ? c.top : covered(gear, near) ?? c.skin;
  g(k[1], k[0], -8, -2, -5, -7, 1, -8, 6, -6, 8, 0, 8, 9, 6, 15, 6, 22, 3, 25, -3, 25, -6, 22, -8, 15, -9, 6);
  f(k[2], -7, 0, -4, -5, 1, -6, 5, -4, 7, 2, 7, 10, 5, 15, 4, 21, 1, 23, -3, 23, -6, 18, -7, 12);
  f(k[3], -6, 1, -3, -4, 1, -5, 4, -1, 5, 5, 4, 11, 2, 18, -4, 20, -6, 13);
  if (k === c.skin) {
    f(k[4], -4, -1, -1, -3, 1, -1, -1, 3, -4, 4);
    // Under the shoulder's cap, and the back of the arm.
    f(k[2], -6, 6, -1, 8, 4, 6, 4, 8, -1, 10, -6, 8);
    f(k[1], 6, 8, 5, 13, 1, 15, 1, 13, 4, 11);
  }
  if (dress === 'umpire') {
    // A short sleeve, banded.
    const j = c.top;
    g(j[1], ink, -10, 0, -7, -7, 1, -9, 7, -7, 10, 0, 9, 13, 3, 15, -4, 15, -10, 13);
    f(j[2], -8, 1, -6, -5, 1, -7, 6, -5, 8, 1, 7, 11, -8, 11);
    f(j[3], -7, 1, -5, -4, 0, -5, -1, 4, -6, 8);
    f(c.trim[2], -10, 10, -3, 12, 4, 12, 9, 10, 9, 13, 4, 15, -4, 15, -10, 13);
  }
}

export function forearm(b: PixelBuffer, arm: Arm, c: Colour, s: Shape, gear: Gear, dress: Dress, near: boolean): void {
  const { f, g, l } = bone(b, arm.elbow, arm.wrist, 18, s.arm, 0.5 + s.arm * 0.5);
  const k = dress === 'goal' ? c.top : covered(gear, near) ?? c.skin;
  g(k[1], k[0], -6, 0, -4, -4, 3, -5, 6, -2, 7, 5, 5, 12, 4, 19, -4, 19, -5, 12, -7, 5);
  f(k[2], -5, -1, -1, -4, 3, -3, 5, 1, 6, 5, 4, 14, -3, 15, -5, 9);
  f(k[3], -4, -2, 1, -3, 4, 0, 3, 8, 1, 14, -3, 14, -5, 6);
  if (k === c.skin) {
    l(k[4], -3, -1, -4, 2, -4, 6);
    f(k[1], 6, 3, 5, 9, 4, 13, 3, 9);
  }
  if (gear.tape) {
    g(linen[3], linen[0], -6, 12, 5, 12, 5, 18, -5, 18);
    l(linen[1], -4, 15, 4, 15);
  }
}

export function hand(b: PixelBuffer, arm: Arm, c: Colour): void {
  // A fist and an open hand are drawn pointing up, the gripping hand pointing right.
  if (arm.hand === 'fist') fist(b, arm.wrist, arm.aim + 90, c);
  else if (arm.hand === 'point') pointingHand(b, arm.wrist, arm.aim + 90, c);
  else if (arm.hand === 'open') callingHand(b, arm.wrist, arm.aim + 90, c);
  else grasp(b, arm.wrist, c, arm.aim);
}

/** From behind: the heel, then the studs as he comes up on his toes. */
function heel(b: PixelBuffer, at: P, angle: number, c: Colour): void {
  const { g, f, l, r } = tools(b, ...at);
  const [deep, shade, base, light, glint] = c.boot;
  const roll = Math.min(1, Math.max(0, angle / 80));
  const toe = Math.round(5 - 2 * roll), end = Math.round(3 + 14 * roll), rim = Math.round(6 - 8 * roll);
  g(shade, ink, -7, -6, -4, -8, 2, -7, 6, -7, toe + 5, end - 5, toe + 6, end, toe + 2, end + 3, 2, 9, -5, 9, -8, 6);
  f(base, -6, -5, 2, -5, 6, -6, toe + 4, end - 4, toe + 4, end - 1, 4, 5, -5, 5);
  f(light, 1, -4, 5, -5, toe + 3, end - 4, 5, 1);
  f(c.bootStripe, -6, 0, 0, 1, 6, -1, 5, 2, 0, 4, -5, 3);
  l(deep, -6, -5, -2, -4, 5, -6);
  r(glint, -4, -3, 2, 2);
  if (roll < 0.2) {
    l(ink, -7, 8, 3, 8, toe + 5, end + 1);
    r(chalk, -5, 9, 3, 2);
    r(chalk, 2, 9, 3, 2);
    return;
  }
  g(0x4f3a3c, ink, -7, rim, -4, rim - 2, 2, rim - 2, 5, rim, toe + 5, end - 5, toe + 5, end, toe + 2, end + 2, toe - 5, end + 2, toe - 8, end - 1, -6, rim + 4);
  for (const [x, y] of [[-5, rim], [1, rim], [toe - 5, end - 3], [toe + 1, end - 3]] as const) r(chalk, x, y, 3, 3);
}

/** One leg: the calf, the sock and the boot, then the thigh, then the shorts over the top of it. */
export function leg(b: PixelBuffer, l: Leg, c: Colour, s: Shape, gear: Gear, dress: Dress, near: boolean, raised = false): void {
  if (dress === 'goal') return trouser(b, l, c, s);
  const { skin: k, sock: j, hoop: t, pants: p } = c;
  const low = bone(b, l.knee, l.ankle, 22, s.calf * 1.04, 0.45 + s.calf * 0.55);
  low.g(k[1], ink, -6, -2, -3, -6, 3, -6, 6, -2, 7, 3, 6, 9, 4, 20, 2, 23, -4, 21, -6, 10, -7, 6);
  low.f(k[2], -5, -2, 2, -5, 5, -2, 6, 3, 5, 10, 2, 15, -4, 13, -5, 6);
  low.f(k[3], -1, -3, 3, -3, 5, 1, 5, 6, 2, 11, -2, 8, -2, 2);
  if (gear.socksDown) {
    // In a roll round his ankles, and all that shin.
    low.f(k[1], -6, 5, -4, 6, -3, 15, -5, 14);
    low.g(j[1], ink, -6, 15, 5, 15, 6, 23, -5, 23);
    low.f(j[2], -4, 16, 4, 16, 4, 22, -3, 22);
    low.f(t[2], -6, 15, 5, 15, 6, 18, -6, 18);
  } else {
    // Pulled up, the top turned over just under the knee, and a hoop round the calf.
    low.g(j[1], ink, -7, 3, -3, 4, 3, 4, 7, 3, 7, 11, 5, 18, 5, 23, -5, 23, -6, 15, -7, 11);
    low.f(j[2], -5, 5, 1, 5, 5, 4, 5, 11, 3, 18, 3, 22, -3, 22, -3, 16);
    low.f(j[3], 1, 14, 3, 14, 2, 20, 0, 20);
    low.f(t[2], -7, 3, -2, 4, 3, 4, 7, 3, 7, 6, 2, 7, -3, 7, -7, 6);
    low.f(t[2], -7, 10, 0, 11, 6, 10, 6, 13, 0, 14, -6, 13);
  }
  if (l.rear) heel(b, l.ankle, l.angle, c);
  else boot(b, l.ankle, l.angle, c, l.left);

  const q = bone(b, l.hip, l.knee, 23, s.thigh, 0.35 + s.thigh * 0.62);
  if (l.rear) {
    q.g(k[1], ink, -9, 2, 9, 1, 9, 12, 7, 21, 5, 25, -5, 25, -8, 18, -10, 10);
    q.f(k[2], -8, 8, 8, 8, 6, 18, 3, 23, -2, 21, -5, 22);
    q.f(k[3], -3, 12, 6, 10, 5, 17, 2, 19, -2, 18);
  } else {
    q.g(k[1], ink, -9, 1, -6, -5, 4, -6, 9, -2, 9, 9, 7, 19, 6, 24, 4, 27, -1, 28, -6, 25, -8, 19, -10, 11);
    q.f(k[2], -8, 6, 7, 4, 8, 11, 6, 19, 6, 23, 4, 26, -2, 26, -6, 23, -7, 18);
    // The quad, and the kneecap under it.
    q.f(k[3], -2, 9, 7, 6, 7, 14, 5, 19, 1, 20, -3, 16);
    q.f(k[3], 0, 22, 4, 21, 5, 24, 3, 26, 0, 25);
    q.f(k[1], -7, 13, -5, 14, -4, 19, -6, 21);
  }
  if (gear.strap === (near ? 'near' : 'far')) {
    q.g(linen[3], linen[0], -7, 18, 7, 18, 6, 27, -5, 27);
    q.f(linen[1], -5, 21, 5, 21, 5, 23, -5, 23);
  }
  // The hem is a hand above the knee.
  if (raised) {
    // Foreshortened, and over the guernsey: only the end of the leg of them shows.
    q.g(p[1], ink, -8, 1, 0, -2, 8, 1, 9, 9, 0, 11, -9, 9);
    q.f(p[2], -6, 2, 0, 0, 6, 2, 7, 7, 0, 9, -6, 7);
    return;
  }
  q.g(p[1], ink, -10, -4, -5, -8, 5, -8, 10, -2, 11, 7, 8, 11, 1, 12, -7, 12, -11, 10);
  q.f(p[2], -6, -4, 4, -7, 9, -2, 9, 6, 6, 9, 0, 10, -6, 9);
  q.f(p[3], 0, -2, 5, -5, 8, 0, 7, 4, 5, 6, 2, 5);
  if (near) q.f(c.trim[2], -9, -4, -6, -5, -6, 4, -7, 10, -10, 9, -10, 3);
}

/** The goal umpire's: long, dark and pressed. */
function trouser(b: PixelBuffer, l: Leg, c: Colour, s: Shape): void {
  const p = c.pants;
  if (l.rear) heel(b, l.ankle, l.angle, c);
  else boot(b, l.ankle, l.angle, c, l.left);
  const low = bone(b, l.knee, l.ankle, 22, s.calf * 1.02, 1);
  low.g(p[1], ink, -7, -4, 7, -4, 7, 8, 7, 21, -7, 21, -7, 8);
  low.f(p[2], -4, -3, 5, -3, 5, 19, -4, 19);
  low.f(p[3], 1, -2, 3, -2, 3, 18, 1, 18);
  const q = bone(b, l.hip, l.knee, 23, s.thigh, 0.35 + s.thigh * 0.62);
  q.g(p[1], ink, -9, -4, -5, -8, 5, -8, 9, -3, 9, 9, 8, 26, -7, 26, -9, 12);
  q.f(p[2], -6, -3, 4, -6, 7, -1, 7, 12, 6, 25, -5, 25, -6, 12);
  q.f(p[3], 1, -3, 4, -4, 4, 24, 2, 24);
}

/** The seat of the shorts between the two legs. The guernsey hangs over the top of it. */
export function seat(b: PixelBuffer, hip: P, neck: P, c: Colour, s: Shape, view: View, tilt: number): void {
  const { f, g } = brush(b, trunk(hip, neck, tilt));
  const p = c.pants, w = s.belt * girth(view, tilt);
  g(p[1], ink, -w, 38, w, 38, w + 1, 48, w * 0.55, 55, -w * 0.55, 55, -w - 1, 48);
  f(p[2], -w + 4, 40, w - 3, 40, w - 2, 48, w * 0.45, 53, -w * 0.4, 53);
}
