// src/match/aussie/view/art/footballer/reelsContact.ts — key poses for one man bringing another to
// ground. The two are drawn apart and stood together by the stage, so each is painted for the other:
// the tackler's arms close at the height of the other man's belt, and both of them go over the same way.
import type { P } from '../../../../../labs/art/chibi/ink';
import { behind, over, spine, top, type Arms, type Ask } from './ask';
import { solve, type Hand, type HandShape, type Key, type Pose } from './rig';

export type ContactAnim = 'tackle' | 'tackled' | 'bringDown' | 'down' | 'getUp';

/** Arms round somebody: `x`, `y` from the collar, `gap` to the near hand. */
export function round({ from, back }: Ask, x: number, y: number, gap: number, hand: HandShape = 'open'): Arms {
  const open = hand === 'open';
  return {
    nearArm: { to: from(true, x - gap, y), hand, bend: [-0.7, 0.8], aim: open ? -10 : 40, ...(back ? over : top) },
    farArm: { to: from(false, x + gap * 0.6, y - 5), hand, bend: [0.7, 0.9], aim: open ? -20 : 160, ...(back ? behind : over) },
  };
}

export function contact(anim: ContactAnim, q: Ask): readonly Key[] {
  const { v, back, ball, inside, fists } = q;
  const own = back ? behind : over;
  const brace = (x: number, up: number): Hand => ({ to: 'floor', grip: [x, up], hand: 'palm', bend: [0.5, 1], aim: 40, ...own });
  const hold = (x: number, y: number, a = -30): Partial<Key> & Pick<Key, 'nearArm'> => (ball
    ? { ball: [x, y], ballAngle: a, nearArm: { to: 'ball', grip: [-5, -6], bend: [-0.4, 1], aim: 40, ...over } }
    : { nearArm: { to: [x + 6, y - 4], hand: 'fist', bend: [-0.4, 1], ...over } });
  const flat: Key = { ...spine(17, 40, 7), shift: -16, tilt: 78, head: 20, face: [19, -20], near: [-36, 2, 30], far: [-40, 9, 44], nearKnee: [0.8, 1], farKnee: [0, 1], mouth: 'grit', eyes: 'wince', ...hold(1, 19, -8), farArm: brace(52, 6) };
  const onBack: Key = {
    ...spine(15, -40, 4), shift: 16, tilt: -84, head: -62, face: [-24, -14], near: [31, 0, -20], far: [42, 1, -30], nearKnee: [0.2, -1], farKnee: [0.4, -1], mouth: 'parted', eyes: 'wince', look: 'front',
    ...(ball ? { ball: [-3, 12] as P, ballAngle: -10, nearArm: { to: 'ball' as const, grip: [2, -8] as P, bend: [0.6, -1] as P, aim: 90, ...over } } : { nearArm: { to: 'floor' as const, grip: [12, 6] as P, hand: 'open' as const, bend: [0, 1] as P, aim: 20, ...over } }),
    farArm: { to: 'floor', grip: [-40, 32], hand: 'palm', bend: [0, -1], aim: -120, ...behind },
  };
  switch (anim) {
    case 'down': return [q.flat ? onBack : flat];
    case 'tackle': return [
      { square: true, dip: 13, lean: v(12, 18, 11), stretch: -4, tilt: 7, near: [-25, 0, 0], far: [25, 0, 0], nearArm: { to: [-16, 14], hand: 'open', bend: [-1, 0.6], ...own }, farArm: { to: [21, 9], hand: 'open', bend: [1, 0.6] } },
      { dip: 17, shift: -8, lean: v(20, 24, 19), stretch: -8, tilt: 24, head: 0, near: [-27, 2, 44], far: [24, 0, 0], mouth: 'grit', ...round(q, v(42, 50, 44), 14, 18) },
      { dip: 20, shift: -15, lean: v(24, 28, 23), stretch: -11, tilt: 34, head: 3, near: [-29, 2, 52], far: [21, 0, 4], mouth: 'grit', ...round(q, v(50, 56, 50), 12, 13) },
      // Got him: hands locked round the far side of him, cheek on his ribs.
      { dip: 23, shift: -20, lean: v(25, 29, 24), stretch: -13, tilt: 40, head: 9, near: [-24, 0, 34], far: [16, 0, 0], mouth: 'grit', ...round(q, v(49, 54, 49), 12, 6, 'palm') },
      { dip: 25, shift: -21, lean: v(25, 29, 24), stretch: -14, tilt: 42, head: 10, near: [-26, 0, 44], far: [18, 0, 0], mouth: 'grit', ...round(q, v(48, 53, 48), 13, 6, 'palm') },
      { dip: 24, shift: -21, lean: v(26, 30, 25), stretch: -14, tilt: 41, head: 9, near: [-22, 0, 30], far: [12, 0, 10], mouth: 'grit', ...round(q, v(48, 53, 48), 13, 6, 'palm') },
    ];
    case 'tackled': return [
      { dip: 6, lean: v(5, 6, 5), tilt: -6, head: -7, near: [-22, 0, 0], far: [24, 5, -10], mouth: 'parted', ...inside({ to: [-22, 12], hand: 'open', ...own }), farArm: { to: [30, 6], hand: 'open', bend: [0.5, 1] } },
      { dip: 14, lean: v(15, 19, 14), stretch: -5, tilt: 15, head: 5, near: [-26, 3, 40], far: [21, 0, 0], mouth: 'grit', ...inside({ to: [-10, 22], hand: 'fist', ...own }), farArm: { to: [27, 13], hand: 'open', bend: [0.6, 1] } },
      { ...spine(37, 26, 30), tilt: 35, head: 10, near: [-31, 2, 52], far: [16, 0, 0], mouth: 'grit', ...hold(4, 25), farArm: brace(62, 30) },
      { ...spine(29, 36, 19), shift: -6, tilt: 57, head: 16, face: [15, -21], near: [-36, 4, 58], far: [-22, 6, 54], nearKnee: [0.4, 1], farKnee: [0.4, 1], mouth: 'grit', eyes: 'wince', ...hold(4, 22), farArm: brace(64, 12) },
      { ...spine(17, 41, 4), shift: -14, tilt: 84, head: 25, face: [19, -17], near: [-41, 10, 48], far: [-43, 23, 60], nearKnee: [0.4, 1], farKnee: [0, 1], mouth: 'grit', eyes: 'wince', ...hold(2, 15, -8), farArm: brace(56, 5) },
      { ...spine(20, 40, 8), shift: -16, tilt: 79, head: 19, face: [19, -21], near: [-39, 7, 40], far: [-42, 18, 54], nearKnee: [0.6, 1], farKnee: [0, 1], mouth: 'grit', eyes: 'wince', ...hold(2, 19, -8), farArm: brace(54, 6) },
      { ...spine(18, 40, 7), shift: -16, tilt: 78, head: 20, face: [19, -20], near: [-37, 3, 34], far: [-41, 12, 48], nearKnee: [0.7, 1], farKnee: [0, 1], mouth: 'grit', eyes: 'wince', ...hold(1, 19, -8), farArm: brace(53, 6) },
      flat,
    ];
    case 'bringDown': {
      const none = { ...flat, ...contact('down', { ...q, ball: false, flat: false })[0]! };
      return [
        { dip: 24, shift: -21, lean: v(26, 30, 25), stretch: -14, tilt: 42, head: 9, near: [-22, 0, 34], far: [10, 0, 10], mouth: 'grit', ...round(q, v(48, 53, 48), 13, 6, 'palm') },
        { ...spine(30, v(29, 32, 28), 24), shift: -22, tilt: 47, head: 11, face: [13, -22], near: [-24, 2, 52], far: [-3, 1, 34], mouth: 'grit', ...round(q, v(48, 52, 48), 14, 7, 'palm') },
        { ...spine(27, 33, 20), shift: -21, tilt: 53, head: 13, face: [15, -21], near: [-27, 2, 58], far: [-14, 3, 54], nearKnee: [0.5, 1], farKnee: [0.5, 1], mouth: 'grit', ...round(q, v(48, 52, 48), 15, 8, 'palm') },
        // Dead weight.
        { ...spine(24, 36, 15), shift: -20, tilt: 62, head: 15, face: [17, -20], near: [-32, 2, 54], far: [-26, 5, 52], nearKnee: [0.6, 1], farKnee: [0.5, 1], mouth: 'grit', eyes: 'wince', ...round(q, v(48, 52, 48), 16, 11, 'palm') },
        { ...spine(18, 40, 8), shift: -18, tilt: 75, head: 18, face: [18, -20], near: [-37, 5, 42], far: [-39, 12, 50], nearKnee: [0.7, 1], farKnee: [0.2, 1], mouth: 'grit', eyes: 'wince', nearArm: { to: 'floor', grip: [38, 10], hand: 'palm', bend: [-0.4, 1], aim: 30, ...over }, farArm: brace(58, 8) },
        none,
      ];
    }
    case 'getUp': {
      const press = (a: number, b: number): Arms => ({ nearArm: { to: 'floor', grip: [a, 6], hand: 'palm', bend: [-1, 0.3], aim: 30, ...over }, farArm: { to: 'floor', grip: [b, 9], hand: 'palm', bend: [1, 0], aim: 30, ...own } });
      const up: Key[] = [
        { ...spine(30, v(24, 27, 23), 33), tilt: 26, head: 4, near: [-24, 0, 62], far: [20, 0, 0], nearKnee: [0.6, 1], farKnee: [0.6, -0.6], ...inside({ to: 'floor', grip: [v(-2, 10, -10), 27], hand: 'palm', bend: [-1, 0.3], aim: 70, ...over }), farArm: { to: 'floor', grip: [v(44, 42, 42), 26], hand: 'palm', bend: [1, 0.2], aim: 110, ...own } },
        { dip: 15, lean: v(18, 22, 17), stretch: -7, tilt: 14, near: [-22, 0, 22], far: [21, 0, 0], ...fists([-8, 26], [14, 24]), ...inside({ to: [-8, 26], hand: 'fist', ...own }) },
        { dip: 3, lean: 6, near: [-18, 0, 0], far: [18, 0, 0], ...fists([-9, 28], [11, 28]), ...inside({ to: [-9, 28], hand: 'fist', ...own }) },
      ];
      return q.flat
        // Off his back: sit up first, then the same knee.
        ? [onBack, { ...spine(16, -17, 38), shift: 8, tilt: -24, head: -4, near: [32, 0, -8], far: [34, 1, -14], nearKnee: [0.4, -1], farKnee: [0.5, -1], ...inside({ to: 'floor', grip: [-33, 6], hand: 'palm', bend: [-1, 0.2], aim: 120, ...over }), farArm: { to: 'floor', grip: [24, 34], hand: 'palm', bend: [1, 0.2], aim: 60, ...own } }, ...up]
        : [flat, { ...spine(28, 37, 22), shift: -8, tilt: 56, head: 6, face: [15, -21], near: [-24, 0, 58], far: [-19, 3, 46], nearKnee: [0.8, 0.6], farKnee: [0.8, 0.6], ...press(32, 52), ...(ball && hold(4, 22)) }, ...up];
    }
  }
}

/** Shoulder to shoulder under a high ball: both looking up, both shoving, neither looking at the other. */
export function bodyUp(q: Ask, frame: number, frames: number): Pose {
  const { s, view, v, back, push, from } = q;
  const wave = Math.sin((frame / frames) * 2 * Math.PI);
  const chop = (phase: number): number => Math.max(0, Math.sin((frame / frames + phase) * 2 * Math.PI));
  // Winning he is under the other man and driving; losing he is upright with his heels dug in.
  const lean = v(12, 16, 11) + push * 7;
  const wide = 22 + push * 4;
  return solve(s, view, {
    square: true, dip: 11 + push * 2 + Math.abs(wave) * 1.5, lean, stretch: -4, tilt: lean * 0.45, head: -10 - lean * 0.3, mouth: push < 0 ? 'parted' : 'grit',
    near: [-wide + 5 * chop(0) - push * 3, 6 * chop(0), 10 + push * 12 + 10 * chop(0)], far: [wide - 4 * chop(0.5) - push * 4, 6 * chop(0.5), push < 0 ? -8 : 0],
    nearArm: { to: from(true, v(18, 28, 20) + 2 * wave, 21), hand: 'fist', bend: [-1, 0.7], aim: -20, ...(back ? behind : over) },
    farArm: { to: from(false, v(42, 46, 42) - 2 * wave, 2 - push * 3), hand: 'open', bend: [0.8, 1], aim: -56, ...(back ? behind : over) },
  });
}
