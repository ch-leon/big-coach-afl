// src/match/aussie/view/art/footballer/reelsAir.ts — key poses for the ball in the air: marks on the
// chest and over the head, the big one off another man's shoulders and the man it is off, going up and
// missing, the punch, and the ruck. The stage lifts a leaping man off the grass (LIFT in picture.ts),
// so these are drawn as if the ground went up with him.
import type { P } from '../../../../../labs/art/chibi/ink';
import { behind, both, over, top, type Arms, type Ask } from './ask';
import type { Hand, Key } from './rig';

export type AirAnim = 'chestMark' | 'overheadMark' | 'specky' | 'ridden' | 'fly' | 'spoil' | 'ruck';

export function inTheAir(anim: AirAnim, q: Ask): readonly Key[] {
  const { v, w, back, from, hang, tucked, clear, push, manner } = q;
  const own = back ? behind : over;
  /** Both hands either side of a ball over his head: thumbs together, elbows out. */
  const crown = (gap: number, hand: Hand['hand'] = 'open'): Arms => ({
    nearArm: { to: 'ball', grip: [-gap, 9], hand: hand!, bend: [-1, 0.1], aim: -70, ...clear, ...top }, farArm: { to: 'ball', grip: [gap, 8], hand: hand!, bend: [1, 0.1], aim: -110, ...top },
  });
  /** Both hands up with nothing in them, this far apart and this high. */
  const up = (x: number, y: number, gap: number, hand: Hand['hand'] = 'open'): Arms => ({
    nearArm: { to: from(true, x - gap, y), hand: hand!, bend: [-1, 0.1], aim: hand === 'open' ? -76 : -60, ...clear, ...top }, farArm: { to: from(false, x + gap, y - 1), hand: hand!, bend: [1, 0.1], aim: hand === 'open' ? -104 : -120, ...top },
  });
  /** Arms thrown back before he goes up. */
  const wound: Arms = { nearArm: { to: [-24, 16], hand: 'fist', bend: [-1, 0.4], ...own }, farArm: { to: [v(20, 2, 24), 22], hand: 'fist', bend: [1, 0.4], ...behind } };
  const over2: P = [v(7, 15, 8), -66];
  const chest: Pick<Key, 'ball' | 'ballAngle'> & Arms = {
    ball: [v(4, 15, 20), v(20, 21, 20)], ballAngle: -58, ...both(9, 4, { near: -34, far: 200, bends: [[-1, 0.7], [1, 0.8]], nearOn: back ? 'behind' : 'over', farOn: back ? 'behind' : 'over' }),
  };
  switch (anim) {
    case 'chestMark': {
      const b: P = [v(8, 24, 24), 17];
      const cradle = (gap: number, dy: number, hand: Hand['hand']): Arms => ({
        nearArm: { to: from(true, b[0] - gap, b[1] + dy), hand: hand!, bend: [-1, 0.6], aim: -20, ...own }, farArm: { to: from(false, b[0] + gap + 3, b[1] + dy - 4), hand: hand!, bend: [1, 0.7], aim: 198, ...own },
      });
      if (q.reach === 'high') {
        // Running with it and it comes over the top of him: eyes up, hands out in front like a man at a letterbox.
        const o: P = [v(24, 40, 20), -9];
        const under = (gap: number, dy: number, hand: Hand['hand']): Arms => ({
          nearArm: { to: from(true, o[0] - gap, o[1] + dy), hand: hand!, bend: [-0.4, 1], aim: -34, ...(back ? behind : top) }, farArm: { to: from(false, o[0] + gap, o[1] + dy - 3), hand: hand!, bend: [0.6, 1], aim: -76, ...own },
        });
        return [
          { dip: 5, lean: v(9, 13, 8), head: -9, near: [-22, 3, 34], far: [22, 2, -6], mouth: 'parted', nearArm: { to: [-8, 15], hand: 'open', bend: [-1, 0.6], ...own }, farArm: { to: [24, 6], hand: 'open', bend: [1, 0.6], ...own } },
          { dip: 5, lean: v(9, 14, 8), head: -14, near: [-20, 8, 48], far: [23, 0, -4], mouth: 'parted', ...under(16, 10, 'open') },
          { dip: 4, lean: v(9, 14, 8), head: -13, near: [-10, 14, 40], far: [16, 0, 4], mouth: 'parted', ...under(12, 9, 'open') },
          // In over his shoulder and he never looked at anything else.
          { dip: 5, lean: v(9, 14, 8), head: -8, near: [14, 10, 4], far: [-4, 0, 14], mouth: 'grit', ball: o, ballAngle: -50, ...both(9, 7, { near: -34, far: 206, bends: [[-0.4, 1], [0.6, 1]], nearOn: back ? 'behind' : 'top', farOn: back ? 'behind' : 'over' }) },
          { dip: 7, lean: v(9, 13, 8), head: 1, near: [23, 0, -4], far: [-20, 3, 34], ...chest, ball: [v(13, 28, 24), 10] },
          { dip: 6, lean: 7, head: 3, near: [-21, 0, 0], far: [21, 0, 0], ...chest },
          { dip: 3, lean: 5, near: [-19, 0, 0], far: [19, 0, 0], mouth: 'smile', ...chest },
        ];
      }
      return [
        { dip: 5, lean: v(8, 11, 7), head: -3, near: [-20, 2, 24], far: [22, 0, 0], mouth: 'parted', nearArm: { to: [-9, 17], hand: 'open', bend: [-1, 0.5], ...own }, farArm: { to: [18, 12], hand: 'open', bend: [1, 0.6], ...own } },
        { dip: 5, lean: v(9, 12, 8), head: -2, near: [-21, 0, 16], far: [23, 0, 0], mouth: 'parted', ...cradle(17, 3, 'open') },
        { dip: 6, lean: v(9, 12, 8), head: 1, near: [-22, 0, 12], far: [23, 0, 0], ...cradle(14, 4, 'open') },
        // Hugged. It knocks a bit of wind out of him.
        { dip: 9, lean: v(5, 7, 5), stretch: -2, head: 6, nod: 2, near: [-23, 0, 0], far: [23, 0, 0], ...chest, ball: b },
        { dip: 10, lean: v(6, 8, 6), stretch: -3, head: 7, nod: 3, near: [-23, 0, 0], far: [23, 0, 0], mouth: 'grit', ...chest },
        { dip: 6, lean: 6, head: 3, near: [-21, 0, 0], far: [21, 0, 0], ...chest },
        { dip: 3, lean: 5, near: [-19, 0, 0], far: [19, 0, 0], mouth: 'smile', ...chest },
      ];
    }
    case 'overheadMark':
      return [
        { dip: 12, lean: v(9, 13, 8), head: -8, near: [-22, 0, 14], far: [21, 0, 0], ...wound },
        { dip: 5, lean: 7, head: -9, near: [-17, 0, 30], far: [17, 0, 16], mouth: 'parted', nearArm: { to: from(true, v(-24, -14, -24), -16), hand: 'open', bend: [-1, 0.5], ...top }, farArm: { to: from(false, v(38, 46, 38), -18), hand: 'open', bend: [1, 0.5], ...top } },
        { dip: -1, lean: 5, stretch: 1, head: -10, near: [-15, 2, 46], far: [15, 20, 8], farKnee: [1, -0.4], mouth: 'parted', ...up(over2[0], -52, 17) },
        { dip: -3, lean: 4, stretch: 2, head: -10, near: [-16, 3, 52], far: [14, 24, 12], farKnee: [1, -0.4], mouth: 'parted', ...up(over2[0], -64, 14) },
        // Out of the sky.
        { dip: -3, lean: 4, stretch: 2, head: -8, near: [-17, 4, 52], far: [13, 22, 14], farKnee: [1, -0.4], mouth: 'grit', ball: over2, ballAngle: -14, ...crown(13, 'palm') },
        { dip: -1, lean: 4, stretch: 1, head: -5, near: [-17, 2, 42], far: [15, 12, 14], farKnee: [1, -0.2], ball: [v(27, 37, 29), -54], ballAngle: -20, ...crown(12, 'palm') },
        // Down past his ear and onto his chest, never across his face.
        { dip: 11, lean: v(7, 10, 6), head: 1, near: [-21, 0, 10], far: [21, 0, 0], ball: [v(24, 34, 26), 4], ballAngle: -34, ...both(9, 5, { near: -44, far: 214, bends: [[-1, 0.5], [1, 0.5]], nearOn: 'top', farOn: 'top' }) },
        { dip: 5, lean: 6, near: [-21, 0, 0], far: [21, 0, 0], mouth: 'smile', ...chest },
      ];
    case 'specky': {
      // Knees on the shoulders in front of him, shins down that man's back, and nothing under his boots.
      const ride = (sat: number, o: Partial<Key> = {}): Pick<Key, 'near' | 'far' | 'nearKnee' | 'farKnee' | 'sat' | 'lean'> & Partial<Key> => ({
        sat, lean: v(8, 11, 7), near: [-7, -13, 62], far: [13, -10, 56], nearKnee: [1, -0.4], farKnee: [1, -0.5], ...o,
      });
      const sky: P = [v(8, 18, 9), -68];
      return [
        { dip: 9, lean: v(12, 16, 11), head: -7, near: [-26, 6, 46], far: [22, 0, 0], ...wound },
        { dip: 13, lean: v(10, 14, 9), head: -9, near: [23, 0, -4], far: [-17, 6, 46], mouth: 'parted', nearArm: { to: [-20, 20], hand: 'open', bend: [-1, 0.4], ...own }, farArm: { to: [v(24, 14, 26), 18], hand: 'open', bend: [1, 0.4] } },
        // Off one leg, the other knee looking for something to stand on.
        { dip: 0, lean: 9, head: -9, near: [-15, 1, 48], far: [16, 26, 24], farKnee: [1, -0.5], mouth: 'parted', nearArm: { to: from(true, v(-24, -14, -24), -18), hand: 'open', bend: [-1, 0.4], ...top }, farArm: { to: from(false, v(40, 46, 40), -20), hand: 'open', bend: [1, 0.4], ...top } },
        { ...ride(30), near: [-10, -1, 60], far: [14, 2, 48], head: -10, mouth: 'parted', ...up(sky[0], -48, 17) },
        { ...ride(17), head: -10, stretch: 1, mouth: 'parted', ...up(sky[0], -64, 14) },
        // Got it.
        { ...ride(11), head: -8, stretch: 2, mouth: 'grit', ball: sky, ballAngle: -12, ...crown(13, 'palm') },
        { ...ride(11), head: -6, stretch: 2, mouth: 'roar', near: [-9, -10, 66], far: [16, -14, 50], ball: [v(18, 28, 19), -62], ballAngle: -20, ...crown(12, 'palm') },
        // Hauled in while he is still up there.
        { ...ride(20), near: [-12, -6, 58], far: [15, -8, 44], head: 0, stretch: -1, mouth: 'roar', ball: [v(29, 42, 30), -36], ballAngle: -30, ...crown(11, 'palm') },
        // Down the other side of him, boots looking for the ground.
        { sat: 36, lean: 8, head: 0, near: [-14, 0, 48], far: [15, 5, 26], farKnee: [1, -0.2], ball: [v(26, 36, 28), 0], ballAngle: -34, ...both(9, 5, { near: -44, far: 214, bends: [[-1, 0.5], [1, 0.5]], nearOn: 'top', farOn: 'top' }) },
        { dip: 1, lean: 8, near: [-15, 1, 30], far: [16, 4, 14], ball: [v(20, 28, 24), 8], ballAngle: -40, ...both(9, 5, { near: -44, far: 214, bends: [[-1, 0.5], [1, 0.5]], nearOn: 'top', farOn: 'top' }) },
        { dip: 16, lean: v(12, 16, 11), stretch: -4, tilt: 8, near: [-24, 0, 12], far: [23, 0, 0], ...chest },
        { dip: 6, lean: 6, near: [-20, 0, 0], far: [20, 0, 0], mouth: 'smile', eyes: 'beam', ...chest },
      ];
    }
    case 'ridden': {
      // Watching it all the way, until somebody uses him as a stepladder.
      const under = (dip: number, lean: number, tilt: number, nod: number, o: Partial<Key> = {}): Partial<Key> & Pick<Key, 'nearArm' | 'farArm'> => ({
        square: true, dip, lean: v(lean, lean + 5, lean - 1), stretch: -dip * 0.32, tilt, head: tilt * 0.5, nod, near: [-24, 0, 0], far: [24, 0, 0], mouth: 'grit', eyes: 'wince',
        nearArm: { to: [-17, 17], hand: 'open', bend: [-1, 0.5], ...own }, farArm: { to: [24, 15], hand: 'open', bend: [1, 0.5], ...own }, ...o,
      });
      return [
        { dip: 6, lean: 5, head: -9, near: [-20, 0, 0], far: [21, 0, 0], mouth: 'parted', nearArm: { to: from(true, v(-w - 8, -20, -w - 8), -8), hand: 'open', bend: [-1, 0.5], ...(back ? behind : top) }, farArm: { to: from(false, v(w + 12, 44, w + 12), -12), hand: 'open', bend: [1, 0.5], ...(back ? behind : top) } },
        { dip: 6, lean: 5, stretch: 1, head: -10, near: [-20, 0, 6], far: [21, 0, 4], mouth: 'parted', ...up(v(8, 16, 9), -44, 17) },
        under(9, 9, 7, 2, { eyes: 'worry', nearArm: { to: [-24, 4], hand: 'open', bend: [-1, 0.5], ...own }, farArm: { to: [30, 0], hand: 'open', bend: [1, 0.5], ...own } }),
        under(16, 14, 15, 5),
        // Two knees in the back of the neck: his own go.
        under(26, 19, 23, 8, { near: [-25, 1, 34] }),
        under(30, 21, 26, 9, { near: [-26, 2, 48], nearArm: { to: [-10, 24], hand: 'open', bend: [-1, 0.5], ...own }, farArm: { to: [27, 22], hand: 'open', bend: [1, 0.5], ...own } }),
        { square: true, dip: 18, lean: v(17, 23, 16), stretch: -6, tilt: 17, head: 7, near: [-24, 0, 16], far: [25, 0, 0], mouth: 'frown', nearArm: { to: [-12, 24], hand: 'open', bend: [-1, 0.4], ...own }, farArm: { to: [24, 20], hand: 'open', bend: [1, 0.5] } },
        { dip: 5, lean: 7, head: 3, nod: 3, near: [-20, 0, 0], far: [21, 0, 0], mouth: 'frown', nearArm: { to: from(true, v(-16, 8, -w - 6), 27), hand: 'palm', bend: [-1, 0.6], aim: -20, ...own }, farArm: { to: [14, 27], hand: 'fist', bend: [1, 0.6] } },
      ];
    }
    case 'fly':
      return [
        { dip: 12, lean: v(9, 13, 8), head: -8, near: [-22, 0, 14], far: [21, 0, 0], ...wound },
        { dip: 1, lean: 6, head: -10, near: [-16, 1, 42], far: [15, 14, 8], farKnee: [1, -0.3], mouth: 'parted', ...up(over2[0] + 6, -26, 24) },
        { dip: -3, lean: 4, stretch: 2, head: -10, near: [-16, 3, 52], far: [14, 23, 12], farKnee: [1, -0.4], mouth: 'parted', ...up(over2[0], -64, 14) },
        // An armful of nothing.
        { dip: -3, lean: 4, stretch: 2, head: -7, near: [-17, 4, 52], far: [13, 19, 14], farKnee: [1, -0.4], mouth: 'parted', ...up(over2[0], -66, 7, 'palm') },
        { dip: 1, lean: 5, head: -2, near: [-17, 2, 36], far: [15, 6, 10], mouth: 'frown', eyes: 'worry', nearArm: { to: from(true, v(-14, 4, -14), -28), hand: 'open', bend: [-1, 0.4], ...top }, farArm: { to: from(false, v(34, 38, 34), -26), hand: 'open', bend: [1, 0.4], ...top } },
        { dip: 9, lean: 8, head: 2, near: [-21, 0, 0], far: [21, 0, 0], mouth: 'frown', eyes: 'worry', nearArm: { to: [-18, 14], hand: 'open', bend: [-1, 0.5], ...own }, farArm: { to: [24, 11], hand: 'open', bend: [1, 0.5] } },
      ];
    case 'spoil': {
      // A closed fist, always: an open hand there is a free kick and a talking-to.
      const punch = (x: number, y: number, aim: number): Hand => ({ to: from(false, x, y), hand: 'fist', bend: [1, 0.3], aim, ...top });
      const counter = (x: number, y: number): Hand => ({ to: [x, y], hand: 'open', bend: [-1, 0.5], ...own });
      return [
        { dip: 13, lean: v(9, 13, 8), head: -6, near: [-22, 0, 14], far: [21, 0, 0], nearArm: counter(-18, 14), farArm: { to: [v(20, 4, 24), 19], hand: 'fist', bend: [1, 0.4] } },
        { dip: 2, lean: 6, head: -9, near: [-17, 1, 40], far: [16, 10, 12], farKnee: [1, -0.3], mouth: 'parted', nearArm: counter(-22, 10), farArm: punch(w + 14, -16, -110) },
        { dip: -3, lean: 4, stretch: 1, tilt: -5, head: -8, near: [-16, 5, 50], far: [14, 22, 16], farKnee: [1, -0.4], mouth: 'grit', nearArm: counter(-23, 9), farArm: punch(v(22, 18, 24), -56, -96) },
        // Clean through it.
        { dip: -4, lean: 7, stretch: 3, tilt: 5, head: -5, near: [-19, 6, 56], far: [12, 23, 20], farKnee: [1, -0.4], mouth: 'roar', nearArm: counter(-24, 12), farArm: punch(v(36, 42, 36), -72, -66) },
        { dip: -2, lean: 10, stretch: 1, tilt: 10, head: 0, near: [-20, 5, 52], far: [14, 16, 16], farKnee: [1, -0.3], mouth: 'roar', nearArm: counter(-24, 14), farArm: punch(v(56, 64, 56), -42, -28) },
        { dip: 3, lean: 11, tilt: 9, near: [-19, 2, 28], far: [18, 4, 8], mouth: 'grit', nearArm: counter(-22, 16), farArm: punch(v(54, 60, 54), -4, 14) },
        { dip: 11, lean: v(10, 14, 9), near: [-22, 0, 0], far: [22, 0, 0], nearArm: { to: [-16, 20], hand: 'fist', ...own }, farArm: { to: [24, 16], hand: 'fist', bend: [1, 0.6] } },
      ];
    }
    case 'ruck': {
      const palm = (x: number, y: number, aim: number, hand: Hand['hand'] = 'open'): Hand => ({ to: from(false, x, y), hand: hand!, bend: [1, 0.1], aim, ...top });
      const fend = (x: number, y: number): Hand => ({ to: [x, y], hand: 'fist', bend: [-1, 0.6], ...own });
      // No two big men get up there the same way: a knee first, off the other leg with a hip in, or straight up with a forearm out.
      const legs = (f: 0 | 1 | 2 | 3 | 4): Partial<Key> => {
        const rise = [1, 3, 4, 5, 4][f]!;
        const knee: readonly (readonly [number, number, number])[] = manner === 1 ? [[-6, 20, 8], [-3, 30, 12], [-2, 32, 14], [-4, 29, 18], [-9, 20, 18]] : [[17, 22, 6], [15, 30, 10], [14, 31, 14], [13, 28, 18], [14, 20, 18]];
        if (manner === 1) return { near: knee[f]!, nearKnee: [1, -0.5], far: [18, rise, 40 + 5 * f] };
        if (manner === 2) return { near: [-15, 4 + 3 * f, 44 + 6 * f], far: [7, 5 + 3 * f, 40 + 6 * f] };
        return { near: [-14 - f, rise, [46, 54, 58, 60, 52][f]!], far: knee[f]!, farKnee: [1, f === 4 ? -0.4 : -0.5] };
      };
      const bend = manner === 1 ? -6 : manner === 2 ? 4 : 0;
      const guard = (x: number, y: number): Hand => (manner === 2 ? { to: from(true, v(20, 32, 16), 2), hand: 'fist', bend: [-0.6, 1], aim: -30, ...own } : fend(x, y));
      // The one who gets there has it over his own head; the other is a hand short of it.
      const hand = (f: 0 | 1 | 2, x: number, y: number): readonly [number, number] => (push > 0 ? ([[21, -58], [21, -77], [25, -77]] as const)[f] : push < 0 ? ([[34, -30], [37, -43], [41, -46]] as const)[f] : [x, y]);
      const reach = (f: 0 | 1 | 2, x: number, y: number, aim: number): Hand => palm(...hand(f, x, y), push < 0 ? aim + 26 : aim);
      return [
        { square: true, dip: 8, lean: v(8, 12, 7), head: -7, near: [-22, 0, 0], far: [22, 0, 0], ...hang, nearArm: fend(-12, 20), farArm: { to: [18, 16], hand: 'open', bend: [1, 0.6] } },
        { dip: 7, lean: v(9, 13, 8), head: -8, near: [-24, 4, 40], far: [20, 0, 0], nearArm: fend(-18, 18), farArm: { to: [v(20, 10, 22), 20], hand: 'open', bend: [1, 0.5] } },
        { dip: 14, lean: v(10, 14, 9), stretch: -3, head: -9, near: [21, 0, 0], far: [-19, 3, 40], mouth: 'parted', nearArm: fend(v(4, 14, -14), 20), farArm: { to: [v(18, -4, 24), 24], hand: 'open', bend: [1, 0.3], ...behind } },
        // Off one leg, the knee up to say hello.
        { dip: 1, lean: 7, head: -10, ...legs(0), mouth: 'parted', nearArm: guard(-20, 14), farArm: palm(w + 12, -22, -80) },
        { dip: -3, lean: 5, stretch: 2, tilt: -4 + bend, head: -11, ...legs(1), mouth: 'parted', nearArm: guard(-23, 11), farArm: reach(0, v(24, 26, 26), -56, -86) },
        { dip: -4, lean: 5, stretch: 3, tilt: -7 + bend, head: -11, ...legs(2), mouth: 'grit', nearArm: guard(-24, 11), farArm: reach(1, v(26, 30, 28), -74, -84) },
        // As high as a big man goes.
        { dip: -5, lean: 6, stretch: 4, tilt: -6 + bend, head: -9, ...legs(3), mouth: push > 0 ? 'roar' : 'grit', nearArm: guard(-24, 12), farArm: reach(2, v(33, 40, 34), -73, -60) },
        { dip: -3, lean: 7, stretch: 2, tilt: 2, head: -4, ...legs(4), mouth: 'grit', nearArm: fend(-22, 14), farArm: palm(v(48, 54, 48), push < 0 ? -30 : -44, 4) },
        { dip: 1, lean: 9, tilt: 5, near: [-18, 2, 34], far: [17, 7, 10], nearArm: fend(-19, 17), farArm: palm(v(48, 54, 48), -16, 34) },
        { dip: 12, lean: v(10, 14, 9), near: [-22, 0, 0], far: [22, 0, 0], nearArm: fend(-15, 20), farArm: { to: [23, 15], hand: 'open', bend: [1, 0.6] } },
      ];
    }
    default: return [{ ...tucked, farArm: hang.farArm }];
  }
}
