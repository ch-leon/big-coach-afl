// src/match/aussie/view/art/footballer/strides.ts — everything that goes by distance: the run (the
// rugby players' own twelve-beat stride, labs/art/chibi/stride.ts), the same legs with the ball under
// one arm, in two hands or being bounced, a jog, a walk, going backwards, and being hung on to.
//
// A planted boot has to go back exactly as far as he goes forward or he skates. Side on that is along
// the screen. Coming at you or going away he crosses it at the lie of the ground, two along to one up
// or down, so there the planted boot does too: it lands nearer the way he is going and leaves lower or
// higher than it came down. `PX_PER_LOOP` is the ground each loop covers, worked out from the same
// numbers the boots move by, for the stage to turn distance into frames.
import type { ChibiLook } from '../../../../../labs/art/chibi/identity';
import { sum, type P } from '../../../../../labs/art/chibi/ink';
import type { Leg } from '../../../../../labs/art/chibi/limbs';
import { carryStride, TRACK_STEP } from '../../../../../labs/art/chibi/stride';
import { CENTRE as RUGBY_CENTRE, FOOT as RUGBY_FOOT } from '../../../../../art/prototype/player';
import type { Shape } from './build';
import { FRAMES, type View } from './picture';
import { along, blend, CENTRE, FLOOR, HALF_ARM, joint, lerp, mid, shinOf, shoulderAt, SKULL, solve, spun, TORSO, type Arm, type Key, type Pose } from './rig';

/** Three-quarters on, a stride is this much shorter along the screen, and climbs or drops this much for each step along it. */
const ACROSS: Readonly<Record<View, number>> = { front: 0.82, side: 1, back: 0.82 };
const CLIMB: Readonly<Record<View, number>> = { front: 0.5, side: 0, back: -0.5 };
/** World pixels gone by for texels of planted boot, in a view. */
const ground = (view: View, texels: number): number => (texels * ACROSS[view] * Math.hypot(1, CLIMB[view])) / 4;

/** A jog is this much of a run. */
const JOG = 0.62;
/** Half a step, and the share of the loop each boot is down, for the gaits that aren't the rugby run. */
const WALK = { reach: 22, down: 0.6, lift: 7 } as const;
const BACK = { reach: 17, down: 0.55, lift: 9 } as const;
const HAULED = { reach: 15, down: 0.56, lift: 13 } as const;

export type Stride = 'run' | 'carry' | 'runUp' | 'lookBack' | 'bounce' | 'plane' | 'jog' | 'walk' | 'backpedal' | 'dragged' | 'dragging';
const every = (texels: number): Readonly<Record<View, number>> => ({ front: ground('front', texels), side: ground('side', texels), back: ground('back', texels) });
const RUN = every(12 * TRACK_STEP), HAUL = every((2 * HAULED.reach) / HAULED.down);
/** World pixels of ground one time round each loop covers, by view. At a stand these don't turn. */
export const PX_PER_LOOP: Readonly<Record<Stride, Readonly<Record<View, number>>>> = {
  run: RUN, carry: RUN, runUp: RUN, lookBack: RUN, bounce: RUN, plane: RUN, jog: every(12 * TRACK_STEP * JOG),
  walk: every((2 * WALK.reach) / WALK.down), backpedal: every((2 * BACK.reach) / BACK.down), dragged: HAUL, dragging: HAUL,
};

/** The rugby stride's idea of a man: only his height matters to it here. */
const runner = (s: Shape): ChibiLook => ({
  skin: 0xb97a4e, hair: 0x16141c, head: 'bald', beard: false, build: 'athletic', tape: false, boots: 0, stature: s.rise * 0.9,
});

/** Counter the opposite leg: swing from the shoulder and let the forearm follow a little later. `drive`: how hard, 1 flat out. */
export function pump(shoulder: P, s: Shape, view: View, beat: number, near: boolean, drive = 1): Arm {
  const phase = (beat * Math.PI) / 6 + (near ? Math.PI : 0);
  const swing = Math.cos(phase + 0.3);
  const arc = (s.arm > 1.2 ? 32 : s.arm < 1 ? 41 : 37) * drive;
  const lower = ((-4 - 31 * Math.cos(phase) * drive) * Math.PI) / 180;
  const out = near ? -1 : 1;
  if (view === 'front') {
    // Coming at you the elbows go out and the fists come across.
    const reach = (arc * swing) / 4;
    const elbow = sum(shoulder, out * (6 + 3 * s.arm) + reach, 18 - 2 * Math.abs(swing));
    const wrist = sum(elbow, near ? 10 + 2 * swing : 10, 14 * Math.sin(lower) - 2);
    return { shoulder, elbow, wrist, hand: 'fist', aim: along(elbow, wrist) - (near ? 7 : 16), layer: near ? 'over' : 'behind', grips: false };
  }
  const upper = ((-18 + arc * swing) * Math.PI) / 180;
  const rear = view === 'back';
  const across = rear ? 0.45 : 1;
  const elbow = sum(shoulder, 21 * Math.sin(upper) * across + (rear ? 9 * out : 0), 21 * Math.cos(upper));
  const wrist = sum(elbow, 18 * Math.cos(lower) * (rear ? 0.55 : across), 18 * Math.sin(lower));
  return { shoulder, elbow, wrist, hand: 'fist', aim: along(elbow, wrist), layer: near && !rear ? 'over' : 'behind', grips: false };
}

/** The ball put away: nose up under the palm, the back point in the crook of the elbow, tight to the ribs. */
export function tuck(s: Shape, view: View): Pick<Key, 'ball' | 'ballAngle' | 'nearArm'> {
  const w = s.shoulder;
  if (view === 'side') return { ball: [10, 23], ballAngle: -34, nearArm: { to: 'ball', grip: [6, 9], bend: [-0.8, 1], aim: -48, layer: 'over' } };
  if (view === 'back') return { ball: [-w - 5, 23], ballAngle: -66, nearArm: { to: 'ball', grip: [5, 9], bend: [-1, 0.5], aim: -40, layer: 'behind' } };
  return { ball: [-w + 1, 23], ballAngle: -52, nearArm: { to: 'ball', grip: [5, 10], bend: [-1, 0.9], aim: -52, layer: 'over' } };
}

export function tuckedArm(s: Shape, view: View, neck: P, tilt = 0): Pick<Pose, 'ball' | 'ballAngle' | 'nearArm'> {
  const t = tuck(s, view);
  const shoulder = shoulderAt(s, view, neck, tilt, true);
  // Off his feet it goes over with his chest. Face down, his near side is the low one.
  const over = Math.abs(tilt) > 30 ? tilt : 0;
  const turned = ([x, y]: P): P => (over ? spun(over > 0 ? Math.abs(x) : x, y, tilt) : [x, y]);
  const at = sum(neck, ...turned(t.ball as P));
  // The grass is as low as it goes.
  const ball: P = over ? [at[0], Math.min(at[1], FLOOR - 7)] : at;
  const reach = sum(ball, ...turned(t.nearArm.grip as P));
  const wrist: P = over ? [reach[0], Math.min(reach[1], FLOOR - 5)] : reach;
  return {
    ball, ballAngle: t.ballAngle!,
    nearArm: { shoulder, wrist, elbow: joint(shoulder, wrist, HALF_ARM, t.nearArm.bend!), hand: 'palm', aim: t.nearArm.aim!, layer: t.nearArm.layer!, grips: true },
  };
}

/** Flat out, arms free. `beat` may fall between two of the twelve. */
export function run(s: Shape, view: View, beat: number): Pose {
  const whole = Math.floor(beat);
  if (beat !== whole) return blend(run(s, view, whole), run(s, view, whole + 1), beat - whole);
  // Going away he runs the same stride as coming at you, seen from behind.
  const q = carryStride(runner(s), view === 'side' ? 'side' : 'front', beat, false);
  const rear = view === 'back';
  const [dx, dy] = [CENTRE - 4 * RUGBY_CENTRE, FLOOR - 4 * RUGBY_FOOT];
  const move = (p: P): P => [p[0] + dx, p[1] + dy];
  const hip = move(q.hip);
  const thick = (s.thigh - 1) * 5 + (rear ? 2 : 0);
  const leg = (l: Leg, near: boolean): Leg => {
    const from = sum(move(l.hip), (near ? -1 : 1) * thick, 0);
    const pull = (p: P, share: number): P => {
      const x = (p[0] - l.hip[0]) * ACROSS[view];
      return [from[0] + x, p[1] + dy + x * CLIMB[view] * share];
    };
    return { ...l, ...(rear && { rear: true as const }), hip: from, knee: pull(l.knee, 0.4), ankle: pull(l.ankle, 1) };
  };
  const lean = q.neck[0] - q.hip[0] - (rear ? 4 : 0);
  const neck: P = [hip[0] + lean, hip[1] - TORSO + (q.neck[1] - q.hip[1] + 39)];
  const [sx, sy] = SKULL[view];
  return {
    hip, neck, face: sum(neck, sx, sy + (q.headLift ?? 0)), near: leg(q.near, true), far: leg(q.far, false),
    nearArm: pump(shoulderAt(s, view, neck, 0, true), s, view, beat, true), farArm: pump(shoulderAt(s, view, neck, 0, false), s, view, beat, false),
    ball: sum(neck, 4, 26), ballAngle: -30, spin: 0, tilt: 0, headAngle: 0, hairSway: [-2, -2, 0, 2, 2, 0][((beat % 6) + 6) % 6]!,
  };
}

/** The arms of a key pose, on a body that is already somewhere. */
export function armsOn(s: Shape, view: View, q: Pose, k: Pick<Key, 'nearArm' | 'farArm'> & Partial<Key>): Pose {
  const { nearArm, farArm, ball, ballAngle, spin } = solve(s, view, { lean: 0, ...k });
  const at = solve(s, view, { lean: 0, nearArm: { to: [0, 0] }, farArm: { to: [0, 0] } }).neck;
  const move = (p: P): P => [p[0] + q.neck[0] - at[0], p[1] + q.neck[1] - at[1]];
  const arm = (a: Arm): Arm => ({ ...a, shoulder: move(a.shoulder), elbow: move(a.elbow), wrist: move(a.wrist) });
  return { ...q, nearArm: arm(nearArm), farArm: arm(farArm), ball: move(ball), ballAngle, spin };
}

/** The ball in both hands in front of his belt, nose down over the boot that is going to kick it. */
export function twoHands(view: View): Pick<Key, 'ball' | 'ballAngle' | 'nearArm' | 'farArm'> {
  const v = (front: number, side: number, back: number): number => (view === 'front' ? front : view === 'side' ? side : back);
  const layer = view === 'back' ? ('behind' as const) : ('over' as const);
  return {
    ball: [v(15, 27, 29), v(33, 32, 29)], ballAngle: 76,
    nearArm: { to: 'ball', grip: [v(-10, -10, -9), v(-7, -6, -4)], bend: [-1, 0.6], aim: v(30, 28, 20), layer: view === 'back' ? 'behind' : 'top' },
    farArm: { to: 'ball', grip: [v(10, 9, 9), -8], bend: [1, 0.8], aim: 150, layer },
  };
}
/** Coming in to kick it: the run, with the ball held out and rocking a little with the stride. */
export function runUp(s: Shape, view: View, beat: number): Pose {
  const hold = twoHands(view);
  const rock = Math.sin((beat * Math.PI) / 3);
  return armsOn(s, view, run(s, view, beat), { ...hold, ball: [hold.ball![0], hold.ball![1] + 1.5 * rock] });
}

/** Half a run: back to his spot, or following the play in. */
export function jog(s: Shape, view: View, beat: number): Pose {
  const up = solve(s, view, {
    lean: 4, dip: 1, near: [-6, 0, 0], far: [6, 0, 0],
    nearArm: { to: [-7, 27], hand: 'fist' }, farArm: { to: [8, 27], hand: 'fist', layer: 'behind' },
  });
  const full = run(s, view, beat);
  const q = blend(up, full, JOG);
  const arm = (near: boolean): Arm => pump(shoulderAt(s, view, q.neck, 0, near), s, view, beat, near, JOG);
  // Straight blends of the joints here: the two poses are close, and a swing would lag the feet.
  const leg = (a: Leg, b: Leg): Leg => ({ ...b, hip: mid(a.hip, b.hip, JOG), knee: mid(a.knee, b.knee, JOG), ankle: mid(a.ankle, b.ankle, JOG), angle: b.angle * JOG });
  return { ...q, near: leg(up.near, full.near), far: leg(up.far, full.far), nearArm: arm(true), farArm: arm(false), hairSway: full.hairSway };
}

/** Up the ground with his eyes over his shoulder for the ball. */
export function lookBack(s: Shape, view: View, beat: number): Pose {
  const q = run(s, view, beat);
  return { ...q, glance: true, look: view === 'back' ? 'side' : 'front', face: sum(q.neck, view === 'back' ? -1 : view === 'side' ? 0 : 1, -25), hairSway: 0 };
}

interface Tread { reach: number; down: number; lift: number }
/** One boot of a plain step, `u` of the way round: down, it goes back under him; up, it comes through. `way` -1 walks backwards. */
function tread({ reach, down, lift }: Tread, phase: number, way: 1 | -1): readonly [x: number, lift: number, angle: number] {
  const u = ((phase % 1) + 1) % 1;
  if (u < down) {
    const k = u / down;
    return [way * reach * (1 - 2 * k), 0, way > 0 ? (k > 0.7 ? (k - 0.7) * 70 : k < 0.15 ? -10 : 0) : k > 0.75 ? (k - 0.75) * -50 : 0];
  }
  const k = (u - down) / (1 - down);
  // Quick through the middle, easy at both ends.
  const e = k * k * (3 - 2 * k);
  return [way * reach * (2 * e - 1), lift * Math.sin(k * Math.PI), way > 0 ? lerp(24, -10, k) : 24 * Math.sin(k * Math.PI)];
}
/** A pose with its legs stepping under it. `wide`: how far each boot is from under his middle. */
function stepping(q: Pose, s: Shape, view: View, t: Tread, u: number, way: 1 | -1, wide = 6): Pose {
  const leg = (l: Leg, near: boolean): Leg => {
    const [x, lift, angle] = tread(t, near ? u : u + 0.5, way);
    const along = x * ACROSS[view];
    const ankle: P = [CENTRE + (near ? -1 : 1) * (view === 'side' ? wide * 0.5 : wide) + along, FLOOR - (near ? 11 : 13) - lift + along * CLIMB[view]];
    return { ...l, knee: joint(l.hip, ankle, shinOf(s), [1, -0.1], view === 'side' ? 1 : 0.8), ankle, angle };
  };
  return { ...q, near: leg(q.near, true), far: leg(q.far, false) };
}
const beats = (view: View, u: number): { wave: number; bob: number } => ({ wave: Math.cos(u * 2 * Math.PI) * (view === 'side' ? 1 : 0.6), bob: Math.cos(u * 4 * Math.PI) });

/** In no hurry: back to his mark, or off the ground at the break. */
export function walk(s: Shape, view: View, frame: number, ball: boolean): Pose {
  const u = frame / FRAMES.walk;
  const { wave, bob } = beats(view, u);
  const q = solve(s, view, {
    lean: 4, dip: 1.5 + bob, ...(ball ? tuck(s, view) : { nearArm: { to: [-6 - 9 * wave, 30 - Math.abs(wave) * 2], hand: 'fist' as const, half: 17, ...(view !== 'back' && { layer: 'over' as const }) } }),
    farArm: { to: [8 + 9 * wave, 30 - Math.abs(wave) * 2], hand: 'fist', half: 17, layer: 'behind' },
  });
  return stepping(q, s, view, WALK, u, 1);
}

/** Going back with his eyes on the ball: low, hands ready, never crossing his feet. */
export function backpedal(s: Shape, view: View, frame: number): Pose {
  const u = frame / FRAMES.backpedal;
  const { wave, bob } = beats(view, u);
  const q = solve(s, view, {
    square: true, dip: 9 + 1.5 * bob, lean: view === 'side' ? 9 : 6, stretch: -2,
    nearArm: { to: [-11 + 5 * wave, 20 - 3 * wave], hand: 'fist', bend: [-1, 0.6], layer: view === 'back' ? 'behind' : 'over', aim: -30 },
    farArm: { to: [13 + 5 * wave, 19 + 3 * wave], hand: 'fist', bend: [1, 0.6], aim: -20 },
  });
  return stepping(q, s, view, BACK, u, -1, 9);
}

/** Hung on to and still going: bent right over it, high short steps, getting nowhere fast. */
export function dragged(s: Shape, view: View, frame: number, ball: boolean): Pose {
  const u = frame / FRAMES.dragged;
  const { wave, bob } = beats(view, u);
  const v = (front: number, side: number, back: number): number => (view === 'front' ? front : view === 'side' ? side : back);
  const back = view === 'back';
  const q = solve(s, view, {
    // Twisting one way and then the other to get out of it.
    dip: 11 + 3.5 * bob, lean: v(17, 23, 15) + 5 * wave, stretch: -5, tilt: v(12, 18, 10) + 8 * wave, head: v(4, 7, 3) - 7 * wave, nod: 2, mouth: 'grit', eyes: 'stern',
    ...(ball ? tuck(s, view) : { nearArm: { to: [-16, 18] as P, hand: 'fist' as const, bend: [-1, 0.6] as P, layer: back ? ('behind' as const) : ('over' as const) } }),
    // The free arm paddles for something to hold.
    farArm: { to: [30 + 6 * wave, 2 - 17 * wave], hand: 'open', bend: [0.6, 1], ...(!back && { layer: 'over' as const }) },
  });
  return stepping(q, s, view, HAULED, u, 1, 7);
}

/** The man hanging on: arms locked round him, dug in, going where he goes. */
export function dragging(s: Shape, view: View, frame: number, arms: Pick<Key, 'nearArm' | 'farArm'>): Pose {
  const u = frame / FRAMES.dragging;
  const { wave, bob } = beats(view, u);
  const v = (front: number, side: number, back: number): number => (view === 'front' ? front : view === 'side' ? side : back);
  const q = solve(s, view, { dip: 23 + 3.5 * bob, shift: -21 + 3 * wave, lean: v(26, 30, 25), stretch: -14, tilt: 41 + 5 * wave, head: 9 + 5 * wave, mouth: 'grit', eyes: 'stern', ...arms });
  // His boots are always a step behind where he'd like them.
  const at = stepping(q, s, view, HAULED, u + 0.25, 1, 7);
  const back = (l: Leg): Leg => {
    const ankle = sum(l.ankle, -27, 0);
    return { ...l, ankle, knee: joint(l.hip, ankle, shinOf(s), [1, 0.1]), angle: l.angle + 16 };
  };
  return { ...at, near: back(at.near), far: back(at.far) };
}

/** Both hands, the turf, both hands: a bounce to a loop, over running legs. Every fifteen metres or it is a free kick. */
export function bounce(s: Shape, view: View, frame: number, ball: boolean): Pose {
  const q = run(s, view, (frame * 12) / FRAMES.bounce);
  if (!ball) return q;
  const [x, up] = ([[33, 52], [38, 47], [43, 27], [46, 9], [47, 11], [44, 29], [39, 45], [35, 52]] as const)[frame]!;
  const across = view === 'side' ? 6 : view === 'front' ? -4 : 0;
  const at: P = [CENTRE + x + across, FLOOR - up];
  const held = frame < 2 || frame > 5;
  const own = view === 'back' ? ('behind' as const) : ('top' as const);
  const far = view === 'back' ? ('behind' as const) : ('over' as const);
  // Hands go down after it a little way and wait there for it to come back.
  const wait = [0, 0, 3, 1, -3, -2, 0, 0][frame]!;
  const from = (near: boolean, px: number, py: number): P => {
    const o = shoulderAt(s, view, q.neck, 0, near);
    return [px - o[0], py - o[1]];
  };
  const rest: P = [CENTRE + 37 + across, FLOOR - 50 + wait];
  const posed = armsOn(s, view, q, {
    ball: [at[0] - q.neck[0], at[1] - q.neck[1]], ballAngle: [80, 84, 70, 40, -10, -50, -80, -96][frame]!, spin: 0,
    nearArm: held ? { to: 'ball', grip: [-9, -2], bend: [-1, 0.6], aim: 10, layer: own } : { to: from(true, rest[0] - 10, rest[1]), hand: 'open', bend: [-1, 0.6], aim: 30, layer: own },
    farArm: held ? { to: 'ball', grip: [9, -4], bend: [1, 0.8], aim: 172, layer: far } : { to: from(false, rest[0] + 8, rest[1] - 3), hand: 'open', bend: [1, 0.8], aim: 60, layer: far },
  });
  return { ...posed, headAngle: held ? 2 : 6 };
}

/** Arms out, banking round the boundary: nobody on the ground is as pleased with him as he is. */
export function plane(s: Shape, view: View, beat: number, ball: boolean): Pose {
  const q = run(s, view, beat);
  const bank = 8 * Math.sin((beat * Math.PI) / 6);
  const w = s.shoulder;
  const from = (near: boolean, x: number, y: number): P => {
    const o = shoulderAt(s, view, [0, 0], 0, near);
    return [x - o[0], y - o[1]];
  };
  const out = view === 'side' ? 42 : w + 34;
  const posed = armsOn(s, view, q, {
    ...(ball ? tuck(s, view) : { nearArm: { to: from(true, -out, 8 - bank), hand: 'open' as const, bend: [0, 1] as P, aim: 180 - bank, layer: view === 'back' ? ('behind' as const) : ('over' as const) } }),
    farArm: { to: from(false, out + 6, 6 + bank), hand: 'open', bend: [0, 1], aim: bank, layer: 'behind' },
  });
  return { ...posed, headAngle: bank * 0.6, mouth: 'roar', eyes: 'beam' };
}

/** Tired men carry less of everything: the head drops, the hands hang and the shoulders come forward. */
export function heavy(q: Pose, tired: 0 | 1): Pose {
  if (!tired) return q;
  const d = 3.5;
  const hang = (a: Arm): Arm => {
    const shoulder = sum(a.shoulder, d, d);
    if (a.grips) return { ...a, shoulder, elbow: sum(a.elbow, d * 0.7, d), wrist: sum(a.wrist, d, d) };
    const t = 0.45;
    const elbow = sum(shoulder, (a.elbow[0] - a.shoulder[0]) * (1 - t), lerp(a.elbow[1] - a.shoulder[1], 20, t));
    const wrist = sum(elbow, (a.wrist[0] - a.elbow[0]) * (1 - t * 0.5), lerp(a.wrist[1] - a.elbow[1], 15, t));
    return { ...a, shoulder, elbow, wrist, aim: along(elbow, wrist) };
  };
  return { ...q, neck: sum(q.neck, d, d), face: sum(q.face, d * 1.3, d + 2), ball: sum(q.ball, d, d), nearArm: hang(q.nearArm), farArm: hang(q.farArm), mouth: 'parted' };
}
