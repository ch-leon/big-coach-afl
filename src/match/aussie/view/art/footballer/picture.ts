// src/match/aussie/view/art/footballer/picture.ts — what one drawn frame of a footballer (or an umpire)
// shows: his action, the frame of it, which way he is turned and whether the ball is in his hands. The
// stage chooses it from the snapshot (anim.ts), the store keys on it and the pose is built from it.
// Every field that changes a pixel is in `pictureKey` (frames.ts). A picture is painted on 256 by 240
// texels and shown at half that, 128 by 120 (FRAME_W, FRAME_H). The lead owns this file.

/** Toward the camera (three-quarter), in profile, and away from it (three-quarter). */
export type View = 'front' | 'side' | 'back';
export const VIEWS: readonly View[] = ['front', 'side', 'back'];

export type FootAnim =
  // Standing about.
  | 'idle' | 'spent' | 'crouch' | 'gutted'
  // On the move. `carry` has the ball tucked in one arm, `runUp` in both hands; `lookBack` runs one way and looks the other, for a ball coming over his shoulder.
  | 'run' | 'jog' | 'walk' | 'carry' | 'runUp' | 'backpedal' | 'lookBack'
  // With the ball. `bounce` is over running legs and the ball comes back to him; `sight` is holding it out at the goals.
  | 'bounce' | 'sight'
  // Getting rid of it.
  | 'dropPunt' | 'snap' | 'handball'
  // Getting it.
  | 'scoop' | 'receive' | 'chestMark' | 'overheadMark' | 'specky' | 'fumble'
  // In the air without it: under the man on his back, going up and missing, punching it, the ruck; `bodyUp` is leaning on each other waiting for it.
  | 'ridden' | 'fly' | 'spoil' | 'ruck' | 'bodyUp' | 'land'
  // Contact. `dragging` hangs on, `dragged` keeps his feet; then both go down.
  | 'tackle' | 'dragging' | 'dragged' | 'tackled' | 'bringDown' | 'down' | 'getUp'
  // The man on the mark, arms up.
  | 'onMark'
  // The good bit.
  | 'cheer' | 'plane' | 'pump' | 'mob'
  // Umpires.
  | 'whistle' | 'bounceDown' | 'throwUp' | 'markSignal' | 'goalSignal' | 'behindSignal' | 'flags' | 'oneFlag'
  // The boundary umpire, back to the play, swinging it up and over his head; and both arms out level for one out on the full.
  | 'throwIn' | 'fullSignal'
  // A man with a set shot, the ball under his arm, pulling his socks up.
  | 'socks';

export interface FootPicture {
  anim: FootAnim;
  /** Whole frames, on the action's own reel (`FRAMES`). Loops wrap, the rest hold their last. */
  frame: number;
  view: View;
  /** Drawn facing left: mirrored, with the number and the sash painted to read the right way. */
  left: boolean;
  /** The ball is his to be drawn with: in his hands, or between them and his boot. */
  ball: boolean;
  /** Heavy legs. One step only, and only standing or jogging: a second set of every stride is not worth its memory. */
  tired: 0 | 1;
  /** Where the ball meets him on `receive` and `fumble`. */
  reach?: 'high' | 'chest' | 'low';
  /** `bodyUp`: winning the shove, level, or losing it. `ruck`: 1 he gets there, -1 he is beaten to it. */
  push?: -1 | 0 | 1;
  /** A man's own way of doing it: `ruck` only. */
  manner?: 0 | 1 | 2;
  blink?: boolean;
  /** `down` and `getUp` from flat on his back. Left out, from his front. */
  flat?: true;
}

/** Frames in each action. Stride loops keep rugby's twelve beats, so feet and distance agree. */
export const FRAMES: Readonly<Record<FootAnim, number>> = {
  idle: 4, spent: 4, crouch: 4, gutted: 4,
  run: 12, jog: 12, walk: 12, carry: 12, runUp: 12, backpedal: 8, lookBack: 12,
  bounce: 8, sight: 4,
  dropPunt: 10, snap: 8, handball: 7,
  scoop: 6, receive: 6, chestMark: 7, overheadMark: 8, specky: 12, fumble: 6,
  ridden: 8, fly: 6, spoil: 7, ruck: 10, bodyUp: 8, land: 4,
  tackle: 6, dragging: 8, dragged: 8, tackled: 8, bringDown: 6, down: 1, getUp: 5,
  onMark: 4,
  cheer: 8, plane: 12, pump: 8, mob: 8,
  whistle: 3, bounceDown: 8, throwUp: 6, markSignal: 4, goalSignal: 6, behindSignal: 4, flags: 8, oneFlag: 8,
  throwIn: 9, fullSignal: 4, socks: 8,
};
export const LOOPS: ReadonlySet<FootAnim> = new Set<FootAnim>([
  'idle', 'spent', 'crouch', 'run', 'jog', 'walk', 'carry', 'runUp', 'backpedal', 'lookBack', 'sight', 'bodyUp', 'dragging', 'dragged', 'onMark', 'cheer', 'plane', 'mob', 'flags', 'oneFlag',
]);

/**
 * The frame each action's moment falls on: boot on ball, fist on ball, hands on ball, palm on ball,
 * arms round him, knees on the grass. The stage shows this frame on the act's `hit` tick.
 */
export const MOMENT: Readonly<Partial<Record<FootAnim, number>>> = {
  dropPunt: 5, snap: 4, handball: 3, scoop: 3, receive: 3, chestMark: 3, overheadMark: 4, specky: 5, fumble: 2,
  ridden: 3, fly: 3, spoil: 3, ruck: 6, tackle: 3, tackled: 3, bringDown: 3, bounceDown: 4, throwUp: 3, throwIn: 4,
};
/**
 * The first frame with the ball gone from his picture (none: he keeps it). A drop punt leaves the
 * hands at frame 3 and is still painted here, falling, until the boot meets it: there is only ever
 * one ball on screen.
 */
export const RELEASED: Readonly<Partial<Record<FootAnim, number>>> = { dropPunt: 5, snap: 4, handball: 3, fumble: 2, tackled: 3, bounceDown: 4, throwUp: 3, throwIn: 4 };
/** The first frame with the ball in his picture. */
export const GATHERED: Readonly<Partial<Record<FootAnim, number>>> = { scoop: 3, receive: 3, chestMark: 3, overheadMark: 4, specky: 5 };

export function reel(anim: FootAnim, frame: number): number {
  const n = FRAMES[anim];
  const f = Math.floor(frame);
  return LOOPS.has(anim) ? ((f % n) + n) % n : Math.max(0, Math.min(n - 1, f));
}

/** Is the ball painted in this frame? */
export function holding(p: Pick<FootPicture, 'anim' | 'frame' | 'ball'>): boolean {
  if (!p.ball) return false;
  const f = reel(p.anim, p.frame);
  return f < (RELEASED[p.anim] ?? Infinity) && f >= (GATHERED[p.anim] ?? 0);
}

/**
 * How high off the grass each frame of a leap is, world px: a stage offset, never part of the picture,
 * so a pose is drawn as if he were standing at the height of his own feet. `ridden` is his hips
 * sinking under the weight, which the pose draws, so it is not here.
 */
export const LIFT: Readonly<Partial<Record<FootAnim, readonly number[]>>> = {
  specky: [0, 0, 4, 14, 23, 27, 27, 24, 18, 10, 3, 0],
  overheadMark: [0, 0, 4, 7, 8, 6, 2, 0],
  spoil: [0, 2, 8, 11, 9, 4, 0],
  fly: [0, 3, 7, 8, 4, 0],
  ruck: [0, 0, 0, 3, 9, 14, 16, 13, 6, 0],
  cheer: [0, 2, 5, 6, 5, 2, 0, 0],
};
