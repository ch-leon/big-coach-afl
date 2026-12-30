// src/match/aussie/view/art/footballer/reelsBall.ts — key poses with the ball on the ground or in his
// hands: the drop punt, the snap, the handball, picking it up, taking a pass and dropping it.
//
// The drop punt is the game's signature. The ball is held nose down over the kicking thigh, guided
// down with one hand and let go at frame 3; it falls in front of him, painted here, and is on his
// laces at 5. From there it is the stage's, and his leg goes up after it as high as his chest.
import type { P } from '../../../../../labs/art/chibi/ink';
import { behind, both, over, spine, top, type Arms, type Ask } from './ask';
import type { Hand, Key } from './rig';
import { twoHands } from './strides';

export type BallAnim = 'dropPunt' | 'snap' | 'handball' | 'scoop' | 'receive' | 'fumble';

export function withBall(anim: BallAnim, q: Ask): readonly Key[] {
  const { v, w, back, from, fists, put, tucked, safe, inside, hang, tall, clear } = q;
  const own = back ? behind : over;
  /** Arms out for balance, near then far. */
  const out = (a: P, b: P, far: Hand['layer'] = back ? 'behind' : 'behind'): Arms => ({ nearArm: { to: a, hand: 'open', bend: [-0.5, 1], ...own }, farArm: { to: b, hand: 'open', bend: [0.5, 1], layer: far! } });
  /** A ball he has let go of falls from as high as he is. */
  const drop = (up: number, share: number): number => up + (tall - 48) * share;
  switch (anim) {
    case 'dropPunt': {
      const hold = twoHands(q.view);
      /** The kicking hand walks it down onto the boot; the other has gone out in front of him. */
      const guide: Hand = { to: 'ball', grip: [-3, -12], bend: [-0.8, 0.8], aim: 24, ...(back ? behind : top) };
      return [
        // Eyes down, last step but one.
        { dip: 4, lean: 8, head: 5, nod: 1, near: [13, 0, 0], far: [-21, 7, 48], ...hold },
        { dip: 5, lean: 9, head: 7, nod: 1, near: [-20, 1, 34], far: [24, 7, -12], ...hold, ball: [v(20, 31, 31), 33], ballAngle: 82 },
        { dip: 7, shift: -1, lean: v(6, 6, 6), head: 9, nod: 2, near: [-29, 12, 62], far: [18, 0, 0], nearKnee: [0.3, 1], ball: [v(24, 33, 33), 36], ballAngle: 86, nearArm: guide, farArm: { to: [31, 6], hand: 'open', bend: [0.5, 1], ...own } },
        // Let go: it falls the way it was held.
        put({ dip: 7, lean: v(3, 2, 3), tilt: -3, head: 10, nod: 2, near: [-31, 24, 86], far: [15, 0, 0], nearKnee: [0.5, 1], ballAngle: 88, nearArm: { to: from(true, v(17, 26, 26), 19), hand: 'palm', bend: [-0.8, 0.8], aim: 40, ...(back ? behind : top) }, farArm: { to: [35, -4], hand: 'open', bend: [0.5, 1], ...own } }, v(30, 35, 36), drop(41, 0.85)),
        // The knee has come through and the boot hasn't.
        put({ dip: 5, lean: v(-1, -3, 0), tilt: -6, head: 10, nod: 1, near: [-8, 17, 58], far: [11, 0, 0], nearKnee: [1, 0.1], ballAngle: 89, nearArm: { to: [v(4, 6, 0), 21], hand: 'open', bend: [-0.8, 0.8], aim: 60, ...own }, farArm: { to: [36, -10], hand: 'open', bend: [0.5, 1], ...own } }, v(35, 38, 39), drop(35, 0.25)),
        // On the laces.
        { dip: 3, lean: v(-6, -9, -5), tilt: -10, head: 9, near: [35, 7, -8], far: [8, 0, 4], nearKnee: [1, -0.4], mouth: 'grit', ...out([-14, 18], [36, -8]) },
        { dip: 0, lean: v(-10, -15, -9), tilt: -14, head: 3, near: [50, 42, -38], far: [3, 0, 18], ...out([-18, 14], [36, -5]) },
        // Up on his plant toes with his boot at his chest, watching it go.
        { dip: -2, lean: v(-13, -18, -12), tilt: -16, head: -3, near: [44, 76, -66], far: [0, 3, 32], ...out([-20, 11], [35, -2]) },
        { dip: 1, lean: v(-4, -6, -3), tilt: -7, head: -5, near: [43, 34, -32], far: [-3, 1, 22], ...out([-19, 15], [32, 5]) },
        { dip: 5, lean: 6, head: -5, near: [22, 1, -6], far: [-15, 0, 20], ...out([-15, 21], [23, 15]) },
      ];
    }
    case 'snap': {
      // Side on, round his body, falling away from it.
      const hold = twoHands(q.view);
      return [
        { dip: 6, lean: 7, head: 4, near: [-17, 0, 0], far: [19, 0, 0], ...hold },
        { dip: 8, shift: -2, lean: v(-3, -3, -2), tilt: -7, head: 8, near: [-25, 4, 34], far: [20, 0, 0], ball: [v(25, 34, 34), 27], ballAngle: 52, nearArm: { to: 'ball', grip: [-6, -8], bend: [-0.8, 0.8], aim: 24, ...(back ? behind : top) }, farArm: { to: [29, 4], hand: 'open', bend: [0.6, 1], ...own } },
        put({ dip: 8, shift: -3, lean: v(-9, -10, -8), tilt: -14, head: 10, near: [-32, 20, 78], far: [17, 0, 0], nearKnee: [0.5, 1], ballAngle: 48, nearArm: { to: from(true, v(20, 28, 28), 20), hand: 'palm', bend: [-0.8, 0.8], aim: 40, ...(back ? behind : top) }, farArm: { to: [33, -6], hand: 'open', bend: [0.6, 1], ...own } }, v(33, 38, 38), drop(44, 0.85)),
        put({ dip: 6, shift: -4, lean: v(-14, -16, -13), tilt: -20, head: 10, near: [-4, 20, 40], far: [14, 0, 0], nearKnee: [1, 0], ballAngle: 45, mouth: 'grit', nearArm: { to: [-10, 20], hand: 'open', bend: [-0.8, 0.8], ...own }, farArm: { to: [33, -12], hand: 'open', bend: [0.6, 1], ...own } }, v(39, 42, 42), drop(38, 0.4)),
        { dip: 4, shift: -5, lean: v(-19, -22, -17), tilt: -25, head: 8, near: [37, 19, -26], far: [11, 0, 6], nearKnee: [1, -0.4], mouth: 'grit', ...out([-20, 13], [30, -14]) },
        { dip: 3, shift: -6, lean: v(-22, -26, -20), tilt: -28, head: 2, near: [46, 42, -52], far: [9, 0, 14], ...out([-24, 8], [28, -16]) },
        // One boot to get home on.
        { dip: 7, shift: -7, lean: v(-14, -17, -13), tilt: -18, head: -2, near: [27, 13, -14], far: [2, 0, 8], ...out([-25, 9], [28, -4]) },
        { square: true, dip: 9, shift: -5, lean: 2, near: [-21, 0, 0], far: [23, 0, 0], head: -3, ...out([-20, 17], [25, 13]) },
      ];
    }
    case 'handball': {
      // Off the flat of one hand with the fist of the other: thrown is a free kick.
      const x = v(31, 41, 39), y = v(27, 25, 23);
      const plate = (dx = 0, dy = 0): Hand => ({ to: from(false, x + 4 + dx, y + 11 + dy), hand: 'palm', bend: [0.8, 1], aim: 178, ...(back ? behind : over) });
      const platform: Hand = { to: 'ball', grip: [4, 10], bend: [0.8, 1], aim: 184, ...(back ? behind : over) };
      const swing = (a: number, b: number, o: Partial<Hand> = {}): Hand => ({ to: from(true, a, b), hand: 'fist', bend: [-1, 0.5], ...(back ? behind : top), ...o });
      return [
        { dip: 7, lean: v(7, 11, 6), near: [-20, 0, 0], far: [21, 0, 0], ball: [v(15, 28, 28), 27], ballAngle: -12, ...both(9, 4, { nearOn: back ? 'behind' : 'top', farOn: back ? 'behind' : 'over' }) },
        { dip: 9, shift: -1, lean: v(8, 12, 7), tilt: -3, near: [-21, 0, 0], far: [24, 5, -8], ball: [x - 5, y], ballAngle: -10, nearArm: swing(v(-w - 10, -26, -w - 8), 30), farArm: platform },
        { dip: 11, shift: 1, lean: v(12, 17, 11), tilt: 5, near: [-23, 0, 16], far: [26, 0, 0], ball: [x, y], ballAngle: -8, nearArm: swing(v(2, 10, 4), 42, { bend: [-1, 0.2] }), farArm: platform },
        // Through the point of it.
        { dip: 11, shift: 3, lean: v(14, 19, 13), tilt: 8, near: [-25, 0, 28], far: [27, 0, 0], mouth: 'grit', nearArm: swing(x - 8, y - 1, { bend: [-0.6, 1], aim: -20 }), farArm: plate(-1) },
        { dip: 9, shift: 4, lean: v(15, 20, 14), tilt: 9, near: [-26, 1, 36], far: [26, 0, 0], nearArm: swing(x + 12, y - 25, { bend: [-0.4, 1], aim: -48 }), farArm: plate(-6, -1) },
        { dip: 8, shift: 3, lean: v(12, 17, 11), tilt: 6, near: [-24, 0, 26], far: [25, 0, 0], nearArm: swing(x + 6, y - 28, { bend: [-0.6, 1], aim: -56 }), farArm: plate(-11, 0) },
        { dip: 5, shift: 1, lean: 7, near: [-19, 0, 0], far: [21, 0, 0], ...fists([v(12, 20, 14), 18], [16, 22]) },
      ];
    }
    case 'scoop': {
      const bend = (dip: number, lean: number, up: number): Key => ({ dip: dip + 2 * q.s.rise, lean, stretch: up - 41, tilt: 38, head: 10, nod: 4, near: [-26, 0, 22], far: [27, 0, 0], ballAngle: -8, ...hang });
      const low = bend(22, v(32, 36, 31), 20), x = v(46, 50, 46);
      const hands: Arms = { nearArm: { to: 'ball', grip: [-9, 2], bend: [-1, 0.2], aim: 20, ...top }, farArm: { to: 'ball', grip: [10, -3], bend: [1, 0.2], aim: 150, ...(back ? over : top) } };
      const open: Arms = { nearArm: { ...hands.nearArm, grip: [-15, 0], hand: 'open', aim: 40 }, farArm: { ...hands.farArm, grip: [16, -4], hand: 'open', aim: 120 } };
      return [
        { dip: 10, lean: v(16, 20, 15), tilt: 14, stretch: -4, near: [-24, 7, 44], far: [22, 0, 0], nearArm: { to: [v(4, 14, -8), 25], hand: 'open', ...own }, farArm: { to: [19, 20], hand: 'open' } },
        put({ ...bend(18, v(27, 31, 26), 26), ...open }, x, 16),
        put({ ...low, ...open }, x, 10),
        put({ ...low, ...hands }, x, 10),
        { dip: 13, lean: v(18, 22, 17), tilt: 18, stretch: -6, near: [-24, 0, 18], far: [25, 0, 0], ball: [v(10, 27, 26), 30], ballAngle: -24, ...hands, nearArm: { ...hands.nearArm, ...(back ? behind : top) }, farArm: { ...hands.farArm, aim: 185, ...own } },
        { dip: 7, lean: v(11, 15, 10), near: [-24, 6, 40], far: [21, 0, 0], ...tucked, farArm: safe },
      ];
    }
    case 'receive': {
      const high = q.reach === 'high', low = q.reach === 'low';
      const b: P = high ? [v(8, 20, 10), -60] : low ? [v(33, 44, 34), 40] : [v(27, 42, 38), v(10, 8, 6)];
      const body: Key = high
        ? { dip: -2, lean: 4, stretch: 2, head: v(-6, -10, 0), near: [-18, 0, 20], far: [17, 0, 12], mouth: 'parted', ...hang }
        : low
          ? { dip: 16, lean: v(17, 23, 16), stretch: -8, tilt: v(12, 18, 11), head: 6, near: [-25, 0, 24], far: [25, 0, 0], ...hang }
          : { dip: 5, lean: v(8, 12, 7), tilt: 4, near: [-22, 0, 14], far: [24, 0, 0], ...hang };
      const layer = high || low || !back ? top : behind, farLayer = high ? top : back ? behind : low ? top : over;
      const cup = (gap: number, dy: number, hand: Hand['hand']): Arms => ({
        nearArm: { to: 'ball', grip: [-gap, dy + (high ? 9 : 7)], hand: hand!, bend: high ? [-1, 0] : [-0.5, 1], aim: high ? -72 : low ? 30 : -18, ...(high && clear), ...layer },
        farArm: { to: 'ball', grip: [gap, dy + (high ? 8 : 5)], hand: hand!, bend: high ? [1, 0] : [0.7, 1], aim: high ? -108 : low ? 60 : 200, ...farLayer },
      });
      const held: Partial<Key> = { ball: b, ballAngle: high ? -18 : low ? 8 : -20 };
      return [
        { dip: 7, lean: v(8, 12, 7), near: [-22, 0, 12], far: [22, 0, 0], nearArm: { to: [-10, 16], hand: 'open', bend: [-1, 0.5], ...own }, farArm: { to: [16, 13], hand: 'open', bend: [1, 0.5] } },
        { ...body, dip: (body.dip ?? 0) + 3, ...held, ball: [b[0] - (high ? 0 : 7), b[1] + (high ? 30 : low ? -10 : 5)], ...cup(high ? 24 : 14, 1, 'open') },
        { ...body, ...held, ...cup(14, 0, 'open') },
        { ...body, ...held, ...cup(9, 0, 'palm') },
        { dip: 8, lean: v(6, 10, 6), near: [-20, 0, 8], far: [22, 0, 0], ball: high ? [v(5, 22, 25), v(2, 4, 4)] : [v(0, 19, 23), v(20, 21, 20)], ballAngle: -36, ...both(8, 3, { near: -30, far: 195, nearOn: back ? 'behind' : 'over', farOn: back ? 'behind' : 'over' }) },
        { dip: 6, lean: v(9, 13, 8), near: [-22, 3, 28], far: [21, 0, 0], ...tucked, farArm: safe },
      ];
    }
    case 'fumble': {
      const high = q.reach === 'high';
      // It hits his hands and it doesn't stay there.
      const b: P = high ? [v(8, 20, 10), -58] : [v(26, 40, 37), v(10, 8, 6)];
      // Down by his boots it bobbles up off the grass and through him; from there on he stoops after it like anybody.
      const down = (dip: number): Key => ({ dip, lean: v(17, 23, 16), stretch: -8, tilt: v(12, 18, 11), head: 6, near: [-25, 0, 24], far: [25, 0, 0], mouth: 'parted', ...hang });
      const pat = (gap: number, dy: number): Arms => ({
        nearArm: { to: 'ball', grip: [-gap, dy + 7], hand: 'open', bend: [-0.5, 1], aim: 30, ...top },
        farArm: { to: 'ball', grip: [gap, dy + 5], hand: 'open', bend: [0.7, 1], aim: 60, ...top },
      });
      const x = v(33, 44, 34);
      const first: Key[] = q.reach === 'low' ? [
        { ...down(16), ball: [x, 40], ballAngle: 8, ...pat(11, 0) },
        { ...down(15), eyes: 'worry', ball: [x + 3, 36], ballAngle: 40, ...pat(15, 2) },
        { ...down(15), eyes: 'worry', nearArm: { to: from(true, v(20, 32, 20), 34), hand: 'open', bend: [-0.5, 1], ...top }, farArm: { to: from(false, v(46, 56, 48), 30), hand: 'open', bend: [0.7, 1], ...top } },
      ] : [
        { dip: 5, lean: v(7, 10, 6), head: high ? -5 : 0, near: [-21, 0, 8], far: [22, 0, 0], mouth: 'parted', ball: b, ballAngle: -20, ...both(10, high ? 8 : 6, { bends: high ? [[-1, 0], [1, 0]] : [[-0.6, 1], [0.7, 1]], near: high ? -72 : -18, far: high ? -108 : 200, nearOn: high || !back ? 'top' : 'behind', farOn: high ? 'top' : back ? 'behind' : 'over' }) },
        { dip: 4, lean: v(4, 6, 4), tilt: -4, head: high ? -4 : 2, near: [-21, 0, 4], far: [23, 0, 0], mouth: 'parted', eyes: 'worry', ball: [b[0] + 2, b[1] - 3], ballAngle: 25, ...both(13, high ? 9 : 7, { hand: 'open', bends: high ? [[-1, 0], [1, 0]] : [[-0.6, 1], [0.7, 1]], near: high ? -80 : -24, far: high ? -100 : 214, nearOn: high || !back ? 'top' : 'behind', farOn: high ? 'top' : back ? 'behind' : 'over' }) },
        { dip: 6, lean: v(1, 2, 1), tilt: -7, near: [-22, 0, 0], far: [24, 4, -8], mouth: 'parted', eyes: 'worry', nearArm: { to: from(true, v(8, 24, 16), high ? -42 : 4), hand: 'open', bend: [-0.8, 1], ...(back ? behind : top) }, farArm: { to: from(false, v(44, 54, 48), high ? -40 : -2), hand: 'open', bend: [0.6, 1], ...own } },
      ];
      return [
        ...first,
        { dip: 9, lean: v(9, 13, 8), tilt: 6, near: [-22, 0, 10], far: [25, 0, 0], mouth: 'parted', eyes: 'worry', nearArm: { to: [v(10, 24, -12), 18], hand: 'open', bend: [-0.8, 1], ...(back ? behind : top) }, farArm: { to: [31, 13], hand: 'open', bend: [0.6, 1] } },
        { dip: 14, lean: v(18, 23, 17), tilt: 16, stretch: -6, head: 8, near: [-25, 4, 34], far: [27, 0, 0], mouth: 'parted', nearArm: { to: [v(20, 32, -4), 26], hand: 'open', bend: [-0.8, 1], ...(back ? behind : top) }, farArm: { to: [33, 24], hand: 'open', bend: [0.6, 1] } },
        { dip: 12, lean: v(16, 20, 15), tilt: 14, stretch: -5, head: 6, near: [-24, 0, 14], far: [26, 0, 0], mouth: 'frown', nearArm: { to: [v(14, 26, -6), 27], hand: 'open', bend: [-0.8, 1], ...(back ? behind : top) }, farArm: { to: [29, 26], hand: 'open', bend: [0.6, 1] } },
      ];
    }
    default: return [{ ...spine(tall, 3, 41), ...inside(hang.nearArm), farArm: hang.farArm }];
  }
}

