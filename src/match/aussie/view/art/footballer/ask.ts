// src/match/aussie/view/art/footballer/ask.ts — what a key pose is written with: who, how he is turned
// and what the picture says about him, and the few measures every reel uses. `v` picks a number by
// view: front, side, back.
import type { P } from '../../../../../labs/art/chibi/ink';
import type { Shape } from './build';
import type { FootPicture, View } from './picture';
import { shoulderAt, TORSO, type Hand, type HandShape, type Key } from './rig';
import { tuck } from './strides';

/** The longest an arm is drawn, foreshortening and all, in texels. */
const REACH = 74;

export const over = { layer: 'over' as const }, top = { layer: 'top' as const }, behind = { layer: 'behind' as const };
export type Arms = Pick<Key, 'nearArm' | 'farArm'>;

export interface Ask {
  s: Shape;
  view: View;
  back: boolean;
  /** The ball is his on some frame of this, which is not the same as on this one. */
  ball: boolean;
  reach: NonNullable<FootPicture['reach']>;
  push: -1 | 0 | 1;
  manner: 0 | 1 | 2;
  flat: boolean;
  /** Shoulder width, and how high his hips stand. */
  w: number;
  tall: number;
  v: (front: number, side: number, back: number) => number;
  /** A hand's place measured from the collar, whatever his width, or as near it as his arm goes. */
  from: (near: boolean, x: number, y: number, tilt?: number) => P;
  /** For a near arm over his head: side on, its elbow goes out behind him and leaves his face alone. */
  clear: Partial<Hand>;
  /** Arms at his sides. */
  hang: Arms;
  fists: (near: P, far: P) => Arms;
  palms: (x: number, y: number, gap?: number) => Arms;
  /** The ball `up` off the grass at `x` along, for a key whose collar is wherever it is. */
  put: (k: Key, x: number, up: number) => Key;
  tucked: Pick<Key, 'ball' | 'ballAngle' | 'nearArm'>;
  /** The near arm on the ball if he has one, else working. */
  inside: (free: Hand) => Pick<Key, 'nearArm'> & Partial<Key>;
  /** The other hand over the top of a ball put away. */
  safe: Hand;
}

export function ask(s: Shape, p: FootPicture): Ask {
  const { view } = p;
  const at = view === 'front' ? 0 : view === 'side' ? 1 : 2;
  const back = view === 'back';
  const v = (front: number, side: number, rear: number): number => [front, side, rear][at]!;
  const tall = 48 + 2 * s.rise;
  const from = (near: boolean, x: number, y: number, tilt = 0): P => {
    const o = shoulderAt(s, view, [0, 0], tilt, near);
    const far = Math.min(1, REACH / Math.hypot(x - o[0], y - o[1]));
    return [(x - o[0]) * far, (y - o[1]) * far];
  };
  const out = 5 + (s.arm - 1) * 8;
  const tucked = tuck(s, view);
  const own = back ? behind : over;
  return {
    s, view, back, v, tall, from, tucked, clear: view === 'side' ? { slack: 0.59 } : {}, w: s.shoulder, ball: p.ball, reach: p.reach ?? 'chest', push: p.push ?? 0, manner: p.manner ?? 0, flat: !!p.flat,
    hang: { nearArm: { to: [-out, 31], hand: 'fist', half: 16.6 }, farArm: { to: [out + 3, 32], hand: 'fist', layer: 'behind', half: 17 } },
    fists: (near, far) => ({ nearArm: { to: near, hand: 'fist', ...own }, farArm: { to: far, hand: 'fist' } }),
    palms: (x, y, gap = 9) => ({
      nearArm: { to: from(true, x - gap, y), hand: 'open', bend: [-1, 0.5], ...own }, farArm: { to: from(false, x + gap, y - 2), hand: 'open', bend: [1, 0.5] },
    }),
    put: (k, x, up) => ({ ...k, ball: [x - (k.lean ?? 3), (k.sat ?? tall - (k.dip ?? 0)) + TORSO + (k.stretch ?? 0) - up] }),
    inside: (free) => (p.ball ? tucked : { nearArm: free }),
    safe: { to: 'ball', grip: [v(8, 12, 6), v(-5, -2, -3)], bend: [1, 0.8], aim: 190, layer: back ? 'behind' : 'over' },
  };
}

/** Hips at a height and the collar somewhere off them: for a man who isn't standing up. */
export const spine = (sat: number, dx: number, up: number): Pick<Key, 'sat' | 'lean' | 'stretch'> => ({ sat, lean: dx, stretch: up - TORSO });

/** Both hands on a ball, `gap` either side of its middle. */
export const both = (gap: number, dy: number, o: { hand?: HandShape; near?: number; far?: number; bends?: readonly [P, P]; nearOn?: Hand['layer']; farOn?: Hand['layer'] } = {}): Arms => ({
  nearArm: { to: 'ball', grip: [-gap, dy], hand: o.hand ?? 'palm', bend: o.bends?.[0] ?? [-0.6, 1], aim: o.near ?? -20, ...(o.nearOn && { layer: o.nearOn }) },
  farArm: { to: 'ball', grip: [gap, dy - 2], hand: o.hand ?? 'palm', bend: o.bends?.[1] ?? [0.7, 1], aim: o.far ?? 200, ...(o.farOn && { layer: o.farOn }) },
});
