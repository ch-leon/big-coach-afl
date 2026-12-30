// src/match/aussie/view/art/footballer/reelsStand.ts — key poses for a man on his own: waiting, blowing,
// lining one up, standing the mark, and what a goal does to people.
import { behind, over, spine, top, type Ask } from './ask';
import type { Hand, Key } from './rig';

export type StandAnim = 'idle' | 'spent' | 'crouch' | 'gutted' | 'sight' | 'onMark' | 'cheer' | 'pump' | 'mob' | 'land' | 'socks';

export function standing(anim: StandAnim, q: Ask): readonly Key[] {
  const { v, w, back, from, hang, inside, tucked, safe, clear } = q;
  const own = back ? behind : over;
  switch (anim) {
    case 'idle':
      return [
        { ...hang },
        { stretch: -1.5, dip: 0.5, nearArm: { ...hang.nearArm, to: [(hang.nearArm.to as [number, number])[0] - 1.5, 31] }, farArm: { ...hang.farArm, to: [(hang.farArm.to as [number, number])[0] + 1.5, 32] } },
      ];
    case 'spent': {
      // Hands on knees, blowing.
      const k = (dip: number): Key => ({
        square: true, dip, lean: v(15, 24, 13), stretch: -11, tilt: v(10, 18, 8), head: v(6, 10, 4), nod: 5, mouth: 'parted', near: [-21, 0, 0], far: [21, 0, 0],
        nearArm: { to: 'floor', grip: [v(-19, -8, -20), 31], hand: 'palm', bend: [-1, 0.1], aim: 80, ...over }, farArm: { to: 'floor', grip: [v(24, 25, 23), 32], hand: 'palm', bend: [1, 0.1], aim: 100 },
      });
      return [k(9), k(12)];
    }
    case 'crouch': {
      const k = (d: number): Key => ({
        square: true, dip: 11 + d, lean: v(9, 15, 8), stretch: -5, tilt: v(4, 8, 3), near: [-23, 0, 0], far: [23, 0, 0],
        nearArm: { to: [v(-9, 8, -11), 21 - d], hand: 'open', bend: [-1, 0.5], aim: v(60, 20, 120), ...over }, farArm: { to: [v(13, 23, 13), 19 - d], hand: 'open', bend: [1, 0.5], aim: v(40, 10, 60) },
      });
      return [k(0), k(3)];
    }
    case 'gutted': {
      // Hands on his head, looking at nothing.
      const k = (nod: number): Key => ({
        lean: 4, stretch: -3, dip: 2, nod, head: v(3, 5, 2), mouth: 'frown', eyes: 'worry',
        nearArm: { to: from(true, v(-23, -13, -24), -27), hand: 'palm', bend: [-1, 0.5], aim: -40, ...top }, farArm: { to: from(false, v(30, 25, 26), -27), hand: 'palm', bend: [1, 0.5], aim: -140, ...(back ? top : behind) },
      });
      return [k(3), k(5)];
    }
    case 'sight': {
      // Ball out at arm's length, nose to the ground, and the big sticks over the top of it.
      const k = (d: number): Key => ({
        lean: v(5, 6, 5), dip: 1.5 - d * 0.4, stretch: d * 0.5, head: v(2, 2, 0), near: [-17, 0, 0], far: [18, 0, 0], ball: [v(24, 43, 42), v(8, 6, 4) - d], ballAngle: 84,
        nearArm: { to: 'ball', grip: [-9, 3], bend: [-0.4, 1], aim: v(-6, -8, -6), ...(back ? behind : top) }, farArm: { to: 'ball', grip: [9, 1], bend: [0.7, 1], aim: 184, ...(back ? behind : over) },
      });
      return [k(0), k(3)];
    }
    case 'socks': {
      // Down he goes for one, then the other. It has never made anybody kick straighter.
      const bend = (o: Partial<Key>, x: number, up: number, sink = 0): Key => ({
        square: true, dip: 15 + sink, lean: v(19, 26, 17), stretch: -11 - sink * 0.4, tilt: v(20, 32, 17), head: v(9, 14, 7), nod: 5, near: [-20, 0, 0], far: [22, 0, 0], ...inside({ to: [-12, 24], hand: 'fist', ...own }),
        farArm: { to: 'floor', grip: [x, up], hand: 'fist', bend: [1, 0.2], aim: 95, ...over }, ...o,
      });
      const stand: Key = { lean: 4, near: [-17, 0, 0], far: [18, 0, 0], ...inside(hang.nearArm), farArm: hang.farArm };
      return [
        stand, bend({}, 25, 24), bend({}, 25, 17, 3), bend({}, 26, 36, -1), bend({}, v(-6, 4, -8), 18, 3), bend({}, v(-6, 5, -8), 37, -1),
        { ...stand, dip: 5, lean: v(10, 14, 9), stretch: -4, tilt: v(8, 12, 7), farArm: { to: [16, 27], hand: 'fist', bend: [1, 0.6] } },
        { ...stand, head: -3, stretch: 1 },
      ];
    }
    case 'onMark': {
      // As tall as he can get, and a bit of a bounce to put him off.
      const k = (up: number, sway: number): Key => ({
        square: true, dip: 3 - up, stretch: 1, lean: 3 + sway, tilt: sway, head: v(-3, -4, 0), near: [-20, up * 0.7, up * 4], far: [20, up * 0.7, up * 4], mouth: 'parted',
        nearArm: { to: from(true, v(-w - 6, -30, -w - 6) + sway, -46 - up), hand: 'open', bend: [-1, 0], aim: -98, ...clear, ...top }, farArm: { to: from(false, v(w + 6, 30, w + 6) + sway, -50 - up), hand: 'open', bend: [1, 0], aim: -82, ...top },
      });
      return [k(0, -2), k(4, 0), k(0, 2), k(4, 0)];
    }
    case 'land':
      return [
        { dip: -1, lean: 5, near: [-14, 1, 34], far: [14, 3, 24], ...inside({ to: [-24, 10], hand: 'open', bend: [-1, 0.6], ...own }), farArm: { to: [26, 8], hand: 'open', bend: [1, 0.6] } },
        { square: true, dip: 14, lean: v(10, 14, 9), stretch: -4, tilt: v(5, 9, 4), near: [-23, 0, 0], far: [23, 0, 0], ...inside({ to: [-22, 17], hand: 'open', bend: [-1, 0.6], ...own }), farArm: { to: [27, 13], hand: 'open', bend: [1, 0.6] } },
        { square: true, dip: 8, lean: 8, near: [-21, 0, 0], far: [21, 0, 0], ...inside({ to: [-16, 22], hand: 'fist', ...own }), farArm: { to: [19, 21], hand: 'fist', bend: [1, 0.6] } },
        { dip: 2, lean: 4, near: [-18, 0, 0], far: [18, 0, 0], ...inside({ to: [-10, 28], hand: 'fist', ...own }), farArm: { to: [11, 28], hand: 'fist' } },
      ];
    case 'cheer': {
      const arms = (y: number, k: number, hand: Hand['hand'] = 'fist'): Pick<Key, 'nearArm' | 'farArm'> & Partial<Key> => ({
        ...inside({ to: from(true, v(-w - 12 + k, -20 + k, -w - 12 + k), y), hand: hand!, bend: [-1, 0], aim: -96, ...clear, ...top }), farArm: { to: from(false, v(w + 12 - k, 34 - k, w + 12 - k), y - 2), hand: hand!, bend: [1, 0], aim: -84, ...top },
      });
      return [
        { dip: 12, lean: 5, near: [-20, 0, 0], far: [20, 0, 0], mouth: 'smile', eyes: 'beam', ...inside({ to: [-22, 8], hand: 'fist', bend: [-1, 0.5], ...own }), farArm: { to: [24, 6], hand: 'fist', bend: [1, 0.5] } },
        { dip: -3, lean: 3, stretch: 2, head: v(-5, -8, 0), near: [-14, 1, 34], far: [13, 2, 30], mouth: 'roar', eyes: 'beam', ...arms(-40, 0) },
        { dip: -4, lean: 3, stretch: 3, head: v(-7, -10, 0), near: [-16, 6, 46], far: [15, 10, 38], mouth: 'roar', eyes: 'beam', ...arms(-52, 4) },
        { dip: 4, lean: 4, near: [-18, 0, 0], far: [18, 0, 0], mouth: 'roar', eyes: 'beam', ...arms(-44, 0) },
      ];
    }
    case 'pump': {
      // Winds it up from the boots and lets the outer hear about it.
      const low: Hand = { to: [-14, 22], hand: 'fist', bend: [-1, 0.6], ...own };
      return [
        { dip: 6, lean: 7, near: [-21, 0, 0], far: [21, 0, 0], mouth: 'smile', eyes: 'beam', ...inside(low), farArm: { to: [20, 18], hand: 'fist', bend: [1, 0.6] } },
        { square: true, dip: 15, lean: v(12, 17, 11), stretch: -4, tilt: 9, near: [-24, 0, 0], far: [24, 0, 0], mouth: 'grit', eyes: 'stern', ...inside(low), farArm: { to: [18, 27], hand: 'fist', bend: [1, 0.3], aim: 60, ...own } },
        { square: true, dip: 8, lean: 5, tilt: -3, near: [-23, 0, 0], far: [23, 4, 10], mouth: 'roar', eyes: 'beam', ...inside(low), farArm: { to: [30, -10], hand: 'fist', bend: [1, 0.8], half: 20, aim: -80, ...top } },
        { dip: -1, lean: 1, stretch: 2, tilt: -8, head: v(-6, -8, 0), near: [-20, 0, 14], far: [20, 16, 6], farKnee: [1, -0.4], mouth: 'roar', eyes: 'beam', ...inside(low), farArm: { to: from(false, v(30, 32, 32), -56), hand: 'fist', bend: [1, 0.1], aim: -90, ...top } },
        { dip: 1, lean: 2, stretch: 2, tilt: -6, head: v(-6, -8, 0), near: [-20, 0, 6], far: [21, 8, 2], mouth: 'roar', eyes: 'beam', ...inside(low), farArm: { to: from(false, v(30, 32, 32), -58), hand: 'fist', bend: [1, 0.1], aim: -90, ...top } },
        { square: true, dip: 6, lean: 3, tilt: -2, near: [-22, 0, 0], far: [23, 0, 0], mouth: 'roar', eyes: 'beam', ...inside(low), farArm: { to: [30, -16], hand: 'fist', bend: [1, 0.8], half: 20, aim: -80, ...top } },
        { dip: 2, lean: 2, stretch: 2, tilt: -5, head: v(-5, -7, 0), near: [-20, 0, 0], far: [21, 0, 0], mouth: 'roar', eyes: 'beam', ...inside(low), farArm: { to: from(false, v(30, 32, 32), -56), hand: 'fist', bend: [1, 0.1], aim: -90, ...top } },
        { dip: 3, lean: 4, near: [-19, 0, 0], far: [20, 0, 0], mouth: 'smile', eyes: 'beam', ...inside(low), farArm: { to: [32, -4], hand: 'fist', bend: [1, 0.8], half: 20, aim: -70, ...top } },
      ];
    }
    case 'mob': {
      // Hanging off somebody's neck and messing his hair up.
      const k = (dip: number, rub: number, lift: number): Key => ({
        dip, lean: v(13, 18, 12), tilt: v(8, 11, 7), head: v(3, 4, 2), near: [-20, lift, lift * 3], far: [21, 0, lift * 2], mouth: lift > 2 ? 'roar' : 'smile', eyes: 'beam',
        ...(q.ball ? tucked : { nearArm: { to: from(true, v(46, 52, 44), v(6, 4, 4)), hand: 'palm' as const, bend: [-0.4, 1] as [number, number], aim: 14, ...own } }),
        farArm: { to: from(false, v(56, 62, 56) + rub, v(-32, -34, -32) - Math.abs(rub)), hand: 'palm', bend: [0.8, 0.8], aim: 20 + rub * 4, ...top },
      });
      return [k(6, -4, 0), k(0, 3, 6), k(6, 4, 0), k(1, -3, 5)];
    }
    default: return [{ ...spine(48, 3, 41), ...hang, farArm: q.ball ? safe : hang.farArm }];
  }
}
