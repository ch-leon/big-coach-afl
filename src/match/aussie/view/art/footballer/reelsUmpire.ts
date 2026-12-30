// src/match/aussie/view/art/footballer/reelsUmpire.ts — key poses for the umpires: the whistle, the
// bounce, the ball-up, a mark paid, and the goal umpire's great moment. He looks, he thinks about it,
// he comes to attention, and both index fingers go out from the hip; then the flags. And the one on the
// boundary, who turns his back on the lot of them and heaves it over his head.
import { behind, both, over, top, type Arms, type Ask } from './ask';
import type { Hand, Key } from './rig';

export type UmpireAnim = 'whistle' | 'bounceDown' | 'throwUp' | 'markSignal' | 'goalSignal' | 'behindSignal' | 'flags' | 'oneFlag' | 'throwIn' | 'fullSignal';

export function umpiring(anim: UmpireAnim, q: Ask): readonly Key[] {
  const { v, w, back, from, hang, put, clear } = q;
  const own = back ? behind : over;
  const attention: Partial<Key> = { dip: -1, lean: 2, stretch: 2, near: [-9, 0, 0], far: [9, 0, 0] };
  switch (anim) {
    case 'whistle': {
      const blow = (x: number, y: number): Hand => ({ to: from(false, x, y), hand: 'fist', bend: [1, 0.8], aim: -130, ...(back ? behind : top) });
      return [
        { lean: 4, ...hang, farArm: blow(v(20, 26, 22), 8) },
        { lean: 5, stretch: 1, head: -3, ...hang, farArm: blow(v(14, 24, 18), v(-6, -7, -7)) },
        { lean: 6, stretch: 1, head: -4, eyes: 'stern', ...hang, farArm: blow(v(14, 24, 18), v(-7, -8, -8)) },
      ];
    }
    case 'bounceDown': {
      const lifted = both(11, 6, { bends: [[-1, 0.1], [1, 0.1]], near: -60, far: -120, nearOn: 'top', farOn: 'top' });
      const high: Arms = { ...lifted, nearArm: { ...lifted.nearArm, ...clear } };
      const low = both(11, -5, { bends: [[-1, 0.4], [1, 0.4]], near: 60, far: 120, nearOn: back ? 'behind' : 'top', farOn: back ? 'behind' : 'over' });
      const open = (x: number, y: number): Arms => ({
        nearArm: { to: from(true, x - 13, y), hand: 'open', bend: [-1, 0.3], aim: 70, ...(back ? behind : top) }, farArm: { to: from(false, x + 13, y - 2), hand: 'open', bend: [1, 0.3], aim: 100, ...own },
      });
      const deep: Partial<Key> = { square: true, dip: 17, lean: v(23, 28, 22), stretch: -9, tilt: 25, head: 8, nod: 3, near: [-25, 0, 0], far: [26, 0, 0] };
      return [
        { dip: 5, lean: 6, near: [-20, 0, 0], far: [20, 0, 0], ball: [v(12, 28, 28), 20], ballAngle: 88, ...both(10, 2, { nearOn: back ? 'behind' : 'over', farOn: back ? 'behind' : 'over' }) },
        // Right up on his toes with it.
        { dip: -3, lean: v(-1, -3, 0), stretch: 3, tilt: -6, head: -7, near: [-20, 0, 26], far: [21, 0, 18], mouth: 'grit', ball: [v(6, 12, 8), -60], ballAngle: 88, ...high },
        { dip: 5, lean: v(12, 15, 11), stretch: -2, tilt: 9, near: [-22, 0, 8], far: [23, 0, 0], mouth: 'grit', ball: [v(38, 48, 42), 8], ballAngle: 88, ...low },
        put({ ...deep, dip: 13, stretch: -7, mouth: 'grit', ballAngle: 88, ...low }, v(50, 58, 52), 30),
        // Gone into the turf.
        { ...deep, mouth: 'grit', ...open(v(38, 40, 38), 38) },
        { ...deep, dip: 14, lean: v(17, 21, 16), tilt: 17, head: -2, near: [-26, 5, 20], ...open(v(38, 42, 38), 26) },
        // And out of the road of two big men.
        { dip: 9, shift: -3, lean: v(4, 5, 4), tilt: 2, head: -8, near: [-27, 0, 0], far: [18, 5, -8], mouth: 'parted', nearArm: { to: [v(2, 10, -12), 20], hand: 'open', bend: [-1, 0.6], ...own }, farArm: { to: [28, 12], hand: 'open', bend: [1, 0.6] } },
        { dip: 5, shift: -4, lean: 3, head: -9, near: [-20, 0, 0], far: [20, 0, 0], mouth: 'parted', nearArm: { to: [-13, 22], hand: 'fist', bend: [-1, 0.6], ...own }, farArm: { to: [17, 21], hand: 'fist', bend: [1, 0.6] } },
      ];
    }
    case 'throwUp': {
      const scoop = both(10, 7, { bends: [[-0.8, 1], [0.8, 1]], near: -20, far: 200, nearOn: back ? 'behind' : 'top', farOn: back ? 'behind' : 'over' });
      const after = (y: number): Arms => ({
        nearArm: { to: from(true, v(-12, -4, -10) - 14 - y / 4, y), hand: 'open', bend: [-1, 0.6], aim: -80, ...top }, farArm: { to: from(false, v(42, 50, 42), y - 1), hand: 'open', bend: [1, 0.6], aim: -96, ...top },
      });
      return [
        { dip: 9, lean: v(9, 13, 8), near: [-21, 0, 0], far: [21, 0, 0], ball: [v(18, 32, 32), 34], ballAngle: 86, ...scoop },
        { dip: 13, lean: v(13, 17, 12), stretch: -2, tilt: 6, near: [-22, 0, 0], far: [22, 0, 0], ball: [v(22, 34, 34), 42], ballAngle: 86, ...scoop },
        { dip: 2, lean: 5, head: -5, near: [-20, 0, 12], far: [20, 0, 6], mouth: 'parted', ball: [v(28, 40, 32), 0], ballAngle: 88, ...scoop },
        { dip: -2, lean: 3, stretch: 2, head: -9, near: [-19, 0, 20], far: [19, 0, 14], mouth: 'parted', ...after(-46) },
        { dip: 5, shift: -2, lean: 3, head: -10, near: [-24, 0, 0], far: [18, 4, -8], mouth: 'parted', ...after(-14) },
        { dip: 4, shift: -4, lean: 3, head: -9, near: [-20, 0, 0], far: [20, 0, 0], mouth: 'parted', nearArm: { to: [-13, 22], hand: 'fist', bend: [-1, 0.6], ...own }, farArm: { to: [17, 21], hand: 'fist', bend: [1, 0.6] } },
      ];
    }
    case 'throwIn': {
      const grip = both(11, 4, { bends: [[-1, 0.5], [1, 0.5]], near: 40, far: 140, nearOn: back ? 'behind' : 'top', farOn: back ? 'behind' : 'over' });
      const aloft = both(12, 6, { bends: [[-1, 0.1], [1, 0.1]], near: -60, far: -120, nearOn: 'top', farOn: 'top' });
      const gone = (x: number, y: number, gap: number): Arms => ({
        nearArm: { to: from(true, x - gap, y), hand: 'open', bend: [-1, 0.2], aim: -118, ...clear, ...top }, farArm: { to: from(false, x + gap, y - 1), hand: 'open', bend: [1, 0.2], aim: -96, ...top },
      });
      return [
        { dip: 2, lean: 5, near: [-20, 0, 0], far: [20, 0, 0], ball: [v(14, 29, 28), 27], ballAngle: 88, ...grip },
        put({ square: true, dip: 14, lean: v(18, 23, 17), stretch: -7, tilt: 19, head: 6, nod: 3, near: [-25, 0, 0], far: [25, 0, 0], ballAngle: 88, ...grip }, v(28, 40, 34), 30),
        // Down between his knees with it.
        put({ square: true, dip: 20, lean: v(21, 27, 20), stretch: -10, tilt: 26, head: 9, nod: 4, near: [-26, 0, 0], far: [26, 0, 0], mouth: 'grit', ballAngle: 88, ...grip }, v(18, 28, 24), 30),
        { dip: 3, lean: v(4, 5, 4), stretch: 1, tilt: -2, head: -8, near: [-23, 0, 8], far: [24, 0, 6], mouth: 'grit', ball: [v(14, 18, 15), -15], ballAngle: 88, ...aloft, nearArm: { ...aloft.nearArm, ...clear } },
        // Away over the back of his head, and he goes up on his toes after it.
        { dip: -3, lean: v(-7, -10, -6), stretch: 3, tilt: -13, head: -17, near: [-23, 0, 22], far: [24, 0, 26], mouth: 'roar', ...gone(v(0, -3, 0), -57, 15) },
        { dip: 0, lean: v(-11, -15, -9), stretch: 2, tilt: -19, head: -23, near: [-26, 0, 4], far: [23, 0, 20], mouth: 'parted', ...gone(v(-20, -34, -14), -60, 16) },
        { dip: 2, lean: v(-9, -12, -8), stretch: 1, tilt: -15, head: -20, near: [-26, 0, 0], far: [22, 0, 10], mouth: 'parted', ...gone(v(-17, -30, -12), -52, 18) },
        { dip: 2, lean: -2, tilt: -6, head: -9, near: [-23, 0, 0], far: [21, 0, 0], nearArm: { to: [-24, -4], hand: 'open', bend: [-1, 0.6], aim: -100, ...own }, farArm: { to: [27, -6], hand: 'open', bend: [1, 0.6], aim: -80, ...own } },
        { lean: 3, near: [-19, 0, 0], far: [19, 0, 0], ...hang },
      ];
    }
    case 'fullSignal': {
      // Both arms out level, so nobody at the back of the stand can say they missed it.
      const wide = (y: number, k: number): Arms => ({
        nearArm: { to: from(true, -(w + 34) * k, y), hand: 'open', bend: [0, 1], aim: 180, ...own }, farArm: { to: from(false, (w + 36) * k, y - 1), hand: 'open', bend: [0, 1], aim: 0, ...own },
      });
      return [{ lean: 4, ...hang }, { ...attention, eyes: 'stern', ...wide(22, 0.8) }, { ...attention, eyes: 'stern', ...wide(5, 1) }, { ...attention, eyes: 'stern', ...wide(7, 1) }];
    }
    case 'markSignal': {
      const up = (x: number, y: number, aim: number): Hand => ({ to: from(false, x, y), hand: 'open', bend: [1, 0.1], aim, ...top });
      return [
        { lean: 4, ...hang, farArm: { to: [24, 4], hand: 'open', bend: [1, 0.6] } },
        { ...attention, ...hang, eyes: 'stern', farArm: up(w + 10, -40, -84) },
        { ...attention, ...hang, eyes: 'stern', farArm: up(w + 6, -60, -88) },
        { ...attention, ...hang, eyes: 'stern', farArm: up(w + 6, -58, -88) },
      ];
    }
    case 'goalSignal':
    case 'behindSignal': {
      const two = anim === 'goalSignal';
      /** From the hip, forearm level, finger the way he faces. From behind they show past his elbows. */
      const finger = (near: boolean, out: number, y: number, aim: number): Hand => ({
        to: from(near, near ? v(-w + 6, 12, -w - 9) + out * v(0.8, 1, -0.4) : v(w + 5, 21, w + 8) + out * v(0.8, 1, 0.7), y), hand: 'point', bend: [-1, near ? 0.5 : 1],
        aim: v(22, 0, near ? -104 : -34) + aim, ...(back ? behind : near ? top : over),
      });
      const still = hang.nearArm;
      const stage = (out: number, y: number, aim: number): Arms => ({ nearArm: two ? finger(true, out, y, aim) : still, farArm: finger(false, out, y, aim) });
      const cocked: Arms = { nearArm: two ? { to: from(true, v(-w - 4, 0, -w - 6), 16), hand: 'fist', bend: [-1, 0.6], ...own } : still, farArm: { to: from(false, v(w + 6, 16, w + 6), 14), hand: 'fist', bend: [1, 0.6], ...own } };
      return two
        ? [
          { ...attention, ...hang },
          { ...attention, dip: 1, head: 2, eyes: 'stern', ...cocked },
          { ...attention, eyes: 'stern', ...stage(6, 24, -10) },
          { ...attention, dip: 0, lean: 4, eyes: 'stern', ...stage(14, 27, 6) },
          { ...attention, eyes: 'stern', ...stage(12, 25, -2) },
          { ...attention, eyes: 'stern', ...stage(13, 26, 0) },
        ]
        : [{ ...attention, ...hang }, { ...attention, dip: 1, eyes: 'stern', ...cocked }, { ...attention, dip: 0, lean: 4, eyes: 'stern', ...stage(14, 27, 6) }, { ...attention, eyes: 'stern', ...stage(12, 26, 0) }];
    }
    case 'flags':
    case 'oneFlag': {
      const two = anim === 'flags';
      /** Swung over his head from one side to the other: `u` -1 to 1. */
      const wave = (near: boolean, u: number, high: number): Hand => ({
        to: from(near, (near ? -w - 4 : w + 6) * (0.55 + 0.45 * Math.abs(u)) + (near ? -1 : 1) * u * 9, -34 - high), hand: 'palm', bend: [near ? -1 : 1, 0.2], aim: near ? -100 : -80, staff: near ? -90 - 46 * u : -90 + 46 * u, ...top,
      });
      const k = (u: number, high: number, dip: number): Key => ({
        ...attention, dip, near: [-13, 0, 0], far: [13, 0, 0], eyes: 'stern', head: -2,
        nearArm: two ? wave(true, u, high) : hang.nearArm, farArm: wave(false, u, high),
      });
      return [k(1, 0, 1), k(0.5, 12, 0), k(-0.2, 18, -1), k(-0.8, 14, 0), k(-1, 6, 1), k(-0.6, 12, 0), k(0.1, 18, -1), k(0.7, 13, 0)];
    }
  }
}
