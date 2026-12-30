// Small scenes fitted to the existing run, routine and walk-off (#2070).
import type { CarryPose } from '../chibi/carry';
import { sum, type P } from '../chibi/ink';
import type { Gesture } from './intervals';

const between = (a: P, b: P, k: number): P => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];

/** The wrist is placed from the collar so the hand clears the same head
 * through a turn. Bend the elbow out from the middle of the reach. */
function reach(q: CarryPose, arm: CarryPose['carry'], x: number, y: number, out: number, down: number) {
  arm.wrist = sum(q.neck, x, y);
  arm.elbow = sum(between(arm.shoulder, arm.wrist, .5), out, down);
}

function look(q: CarryPose, dx: number, dip: number, tilt: number) {
  q.face = sum(q.neck, dx, -22 + dip);
  q.face[1] = Math.max(39, q.face[1]);
  q.headAngle = tilt;
}

/** Call across the line with an open palm. His mate checks back, nods and
 * turns as the caller sweeps the arm round to face the kick. */
function lineUp(q: CarryPose, { kind, beat, behind }: Gesture) {
  const side = behind ? -1 : 1;
  const answer = kind === 'answer';
  const dip = answer && beat === 2;
  const ready = beat >= 4;
  if (answer && beat === 0) return;
  q.look = behind ? 'behind' : 'ahead';
  q.twist = (q.twist ?? 0) + side * (ready ? 2 : 5);
  look(q, side * 7, dip ? 8 : ready ? 3 : 0, side * (dip ? 21 : ready ? -4 : -10));
  q.mouth = ready || answer ? 'closed' : 'parted';
  const arm = behind ? q.carry : q.free;
  if (ready) {
    // Down before the kicker runs in. Don't change his mate's footfall.
    reach(q, arm, side * 25, 24 + 6 * (beat - 4), side * 9, 4);
    if (behind) { q.nearHand = 'fist'; q.nearAngle = -155; }
    else { q.farHand = 'fist'; q.freeAngle = 155; }
  } else if (answer) {
    reach(q, arm, side * (dip ? 34 : 28), dip ? -8 : 6, side * 11, 11);
    if (behind) { q.nearHand = 'fist'; q.nearAngle = -9; }
    else { q.farHand = 'fist'; q.freeAngle = 9; }
  } else if (beat === 3) {
    reach(q, arm, side * 48, 5, side * 2, 7);
    if (behind) { q.nearHand = 'point'; q.nearAngle = -78; }
    else { q.farHand = 'point'; q.freeAngle = 78; }
  } else {
    const high = beat > 0;
    reach(q, arm, side * (high ? 44 : 34), high ? -21 : -4, side * 7, 6);
    if (behind) { q.nearHand = 'palm'; q.nearAngle = -112; }
    else { q.farHand = 'signal'; q.freeAngle = 22; }
  }
}

/** Wave to the hill. Only the free arm leaves the stride on the run out. */
function hill(q: CarryPose, beat: number) {
  const height = [.12, .7, 1, 1, 1, 1, .9, .6, .2, 0, 0][beat]!;
  const out = beat === 3 || beat === 5;
  const x = 27 + (out ? 23 : 9) * height;
  reach(q, q.free, x, 34 - 61 * height, 12 - 5 * height, 3);
  q.freeAngle = height > .5 ? out ? 30 : -12 : 150;
  q.farHand = height > .5 ? 'signal' : 'fist';
  q.mouth = 'smile';
  look(q, 3 - 6 * height, 2 * (1 - height), -13 * height);
}

/** Two claps beside the head, then bring both hands back to the ribs. */
function applaud(q: CarryPose, beat: number) {
  const lift = [0, .55, .9, 1, 1, 1, 1, .6, .2, 0, 0][beat]!;
  const together = beat === 3 || beat === 5;
  const gap = together ? 5 : 18;
  const x = 29 * lift;
  const y = 30 - 34 * lift;
  reach(q, q.carry, x - gap, y, -4, together ? 5 : 14);
  reach(q, q.free, x + gap, y, 9, 10);
  q.freeArmOverShirt = true;
  q.nearHand = q.farHand = lift > .5 ? 'palm' : 'fist';
  q.nearAngle = lift > .5 ? -70 : -163;
  q.freeAngle = lift > .5 ? -110 : 163;
  q.mouth = 'smile';
  look(q, -6 * lift, 0, -11 * lift);
}

/** A planted front boot takes the weight. Fold the other shin back onto
 * the turf, wipe the brow, then press off the raised thigh to stand again. */
function recover(q: CarryPose, beat: number) {
  const down = [.15, .52, .9, 1, 1, 1, .95, .64, .24, 0, 0][beat]!;
  const wipe = beat === 3 || beat === 4;
  const x = q.hip[0];
  q.hip = between(q.hip, [x - 5, 119], down);
  q.near.hip = sum(q.hip, -6, 1);
  q.far.hip = sum(q.hip, 6, 1);
  q.near.knee = between(q.near.knee, [x - 5, 141], down);
  q.near.ankle = between(q.near.ankle, [x - 28, 131], down);
  q.near.angle = 55 * down;
  q.far.knee = between(q.far.knee, [x + 24, 111], down);
  q.neck = sum(q.hip, 4 + 14 * down, -38 + 8 * down);
  q.tilt = 22 * down;
  q.carry.shoulder = sum(q.neck, -11, 10);
  q.free.shoulder = sum(q.neck, 6, 8);
  reach(q, q.free, 13, 35 - 14 * down, 13, 4);
  reach(q, q.carry, wipe ? 22 : -16 + 23 * down, wipe ? -15 : 32 - 7 * down, wipe ? 7 : -13, 8);
  q.freeArmOverShirt = true;
  q.nearHand = q.farHand = 'palm';
  q.nearAngle = wipe ? -119 : 130 - 112 * down;
  q.freeAngle = 52;
  q.mouth = 'closed';
  look(q, 7, 3 + 6 * down, 10 + 22 * down);
}

export function intervalPose(q: CarryPose, gesture: Gesture) {
  switch (gesture.kind) {
    case 'call':
    case 'answer': return lineUp(q, gesture);
    case 'hill': return hill(q, gesture.beat);
    case 'applause': return applaud(q, gesture.beat);
    case 'knee': return recover(q, gesture.beat);
  }
}
