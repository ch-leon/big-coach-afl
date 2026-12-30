// src/match/aussie/view/art/footballer/rig.ts — the skeleton. An action is a few key poses (hips, spine,
// hands, feet and the ball) solved into joints: knees and elbows are found from where the feet and
// hands are, so a hand on the ball stays on the ball and a hand on the grass stays on the grass.
// Frames between keys turn the limbs round their joints, so nothing shrinks half way.
//
// Units are drawing texels, four to a world pixel; y down; he faces right. Hips stand about 48 up, the
// collar 41 above them and the middle of the skull 25 above that. Legs are long
// for a two-metre ruck and bent for a crumber, and a hand can hold a flag for the men in white coats.
import type { MatchMouth, ReactionEyes } from '../../../../../labs/art/chibi/emotion';
import { sum, type P } from '../../../../../labs/art/chibi/ink';
import type { Leg } from '../../../../../labs/art/chibi/limbs';
import type { Shape } from './build';
import type { View } from './picture';

/** The drawing: room for a ruck's arm at full stretch, and to lie flat out with an arm out. */
export const WIDTH = 256;
export const HEIGHT = 240;
/** Where he stands: the middle of the frame and the grass under his boots. */
export const CENTRE = 128;
export const FLOOR = 216;
export const TORSO = 41;

export type HandShape = 'fist' | 'palm' | 'open' | 'point';
export interface Arm {
  shoulder: P;
  elbow: P;
  wrist: P;
  hand: HandShape;
  /** Which way the fingers point, degrees clockwise from along the screen. */
  aim: number;
  /** Behind the body, over the guernsey, or over his head and the ball as well. */
  layer: 'behind' | 'over' | 'top';
  /** On the ball: it goes where the ball goes. */
  grips: boolean;
  /** A flag in it: the way the staff points, degrees clockwise from along the screen. */
  staff?: number;
}
export interface Pose {
  hip: P;
  neck: P;
  /** The middle of the skull. */
  face: P;
  near: Leg;
  far: Leg;
  nearArm: Arm;
  farArm: Arm;
  /** Where the ball is while he has it, which way its nose points and how far it has rolled. */
  ball: P;
  ballAngle: number;
  spin: number;
  /** The shoulders' own turn, degrees: 0 square, 90 face down with his head to the right. */
  tilt: number;
  headAngle: number;
  /** His head turned another way from his chest; `glance` mirrors it, to look back over a shoulder. */
  look?: View;
  glance?: boolean;
  hairSway: number;
  mouth?: MatchMouth;
  eyes?: ReactionEyes;
}

/** Along from the middle of the frame, up off the grass, and the toe's angle (+ is up on his toes, - is toes in the air). */
export type Foot = readonly [x: number, lift: number, angle: number];
export interface Hand {
  /** From his own shoulder; `ball`: gripping it, offset from its middle; `floor`: along from the middle of the frame, up off the grass. */
  to: P | 'ball' | 'floor';
  grip?: P;
  /** The way the elbow points. */
  bend?: P;
  /** Half the arm's length: shorter hangs straighter. */
  half?: number;
  /** How much longer than it needs to be a stretched arm is drawn, so the elbow stands off the line: a half and a bit. */
  slack?: number;
  hand?: HandShape;
  /** Degrees the wrist bends from the line of the forearm, or the way the fingers point whatever the arm does. */
  flex?: number;
  aim?: number;
  layer?: Arm['layer'];
  staff?: number;
}
export interface Key {
  /** In a square stance both knees track out over the boots. */
  square?: boolean;
  /** Hips this far off the grass, whatever his height. */
  sat?: number;
  /** Hips down (+) and along, the collar ahead of the hips, the spine's stretch. */
  dip?: number;
  shift?: number;
  lean?: number;
  stretch?: number;
  tilt?: number;
  /** The head's own angle, how far it is dropped (+), and, off his feet, where it is from the collar. */
  head?: number;
  nod?: number;
  face?: P;
  look?: View;
  glance?: boolean;
  near?: Foot;
  far?: Foot;
  /** Which way a knee points when it isn't forward. */
  nearKnee?: P;
  farKnee?: P;
  nearArm: Hand;
  farArm: Hand;
  /** From the collar. */
  ball?: P;
  ballAngle?: number;
  spin?: number;
  mouth?: MatchMouth;
  eyes?: ReactionEyes;
}

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const mid = (a: P, b: P, t: number): P => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
export const dist = (a: P, b: P): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** The way a forearm points, degrees. */
export const along = (elbow: P, wrist: P): number => (Math.atan2(wrist[1] - elbow[1], wrist[0] - elbow[0]) * 180) / Math.PI;
export const spun = (x: number, y: number, degrees: number): P => {
  const t = (degrees * Math.PI) / 180;
  return [x * Math.cos(t) - y * Math.sin(t), x * Math.sin(t) + y * Math.cos(t)];
};

/** Half an arm: the painters' bicep and forearm, about as long as each other. */
export const HALF_ARM = 20.5;

/** The joint between two ends, bent toward `way` (less when `turn` hides the bend); a limb asked to reach further than it is long stretches. */
export function joint(from: P, to: P, half: number, way: P, turn = 1): P {
  const dx = to[0] - from[0], dy = to[1] - from[1];
  const d = Math.max(0.01, Math.hypot(dx, dy));
  const out = turn * Math.sqrt(Math.max(0, half * half - (d * d) / 4));
  const sign = -dy * way[0] + dx * way[1] >= 0 ? 1 : -1;
  return [(from[0] + to[0]) / 2 + (sign * out * -dy) / d, (from[1] + to[1]) / 2 + (sign * out * dx) / d];
}

const STAND_NEAR: Foot = [-17, 0, 0];
const STAND_FAR: Foot = [17, 0, 0];

/**
 * A shoulder joint for a collar and a turn of the shoulders. Upright they are either side of him;
 * flat out, the near one is the one nearer the camera, whichever way his head lies.
 */
export function shoulderAt(s: Shape, view: View, neck: P, tilt: number, near: boolean): P {
  const side = view === 'side';
  const w = near ? (side ? -0.42 * s.shoulder : -s.shoulder) : side ? 0.45 * s.shoulder : s.shoulder - 1;
  const flat = Math.min(1, Math.max(0, Math.abs(tilt) - 25) / 55);
  const own = lerp(w, tilt > 0 ? (near ? 1 : -1) * 0.36 * s.shoulder : (near ? -1 : 1) * 0.42 * s.shoulder, flat);
  return sum(neck, ...spun(own, 9 + 2 * flat, tilt));
}

/** The middle of an upright skull, from the collar, in each view. */
export const SKULL: Readonly<Record<View, P>> = { front: [4, -25], side: [7, -25], back: [2, -25] };

/** Half a leg. A short man's comes down with his hips, or he stands bow-legged; a tall man's goes up with them. */
export const shinOf = (s: Shape): number => 19 + (s.rise < 0 ? s.rise : s.rise * 0.85);

/** Solve a key pose into joints for this body and this way of turning. */
export function solve(s: Shape, view: View, k: Key): Pose {
  const back = view === 'back', side = view === 'side';
  const shift = k.shift ?? 0;
  const hip: P = [CENTRE + shift, k.sat !== undefined ? FLOOR - k.sat : FLOOR - 48 - 2 * s.rise + (k.dip ?? 0)];
  const neck = sum(hip, k.lean ?? 3, -TORSO - (k.stretch ?? 0));
  const tilt = k.tilt ?? 0;
  const w = s.thigh * 4 - 4;
  const shin = shinOf(s);
  const leg = (near: boolean): Leg => {
    const [x, lift, angle] = (near ? k.near : k.far) ?? (near ? STAND_NEAR : STAND_FAR);
    const flat = Math.min(1, Math.max(0, Math.abs(tilt) - 30) / 50);
    const h = sum(hip, (near ? -1 : 1) * lerp(9 + w, 2, flat), (near ? 1 : -1) * lerp(0, 5, flat) + 1);
    const ankle: P = [CENTRE + shift + x + Math.sign(x) * w * 0.6, FLOOR - (near ? 11 : 13) - lift];
    const wide = back || (k.square && !side);
    const own = near ? k.nearKnee : k.farKnee;
    const way: P = own ?? [wide ? Math.sign(x || 1) : 1, wide ? -0.2 : 0];
    return { ...(back && { rear: true as const }), hip: h, knee: joint(h, ankle, shin, way, wide && !own ? 0.6 : 1), ankle, angle };
  };
  const ball = sum(neck, ...(k.ball ?? ([4, 24] as P)));
  const arm = (near: boolean): Arm => {
    const h = near ? k.nearArm : k.farArm;
    const from = shoulderAt(s, view, neck, tilt, near);
    const grip = h.grip ?? (near ? ([-9, 5] as P) : ([10, 3] as P));
    const wrist: P = h.to === 'ball' ? sum(ball, ...grip) : h.to === 'floor' ? [CENTRE + shift + grip[0], FLOOR - grip[1]] : sum(from, ...h.to);
    // Even a stretched arm keeps a little of its bend.
    const half = h.half ?? Math.max(HALF_ARM, (h.slack ?? 0.53) * dist(from, wrist));
    const elbow = joint(from, wrist, half, h.bend ?? [near ? -0.6 : 0.6, 1]);
    return {
      shoulder: from, elbow, wrist, hand: h.hand ?? 'palm', aim: h.aim ?? along(elbow, wrist) + (h.flex ?? 0),
      layer: h.layer ?? (back ? 'behind' : near ? 'top' : 'over'), grips: h.to === 'ball', ...(h.staff !== undefined && { staff: h.staff }),
    };
  };
  const [sx, sy] = SKULL[view];
  return {
    hip, neck, face: k.face ? sum(neck, ...k.face) : sum(neck, sx, sy + (k.nod ?? 0)),
    near: leg(true), far: leg(false), nearArm: arm(true), farArm: arm(false),
    ball, ballAngle: k.ballAngle ?? -30, spin: k.spin ?? 0, tilt, headAngle: k.head ?? 0, hairSway: 0,
    ...(k.look && { look: k.look }), ...(k.glance && { glance: true }), ...(k.mouth && { mouth: k.mouth }), ...(k.eyes && { eyes: k.eyes }),
  };
}

function blendLeg(a: Leg, b: Leg, t: number): Leg {
  return { ...a, hip: mid(a.hip, b.hip, t), knee: mid(a.knee, b.knee, t), ankle: mid(a.ankle, b.ankle, t), angle: lerp(a.angle, b.angle, t) };
}
/** A leg between two poses. A knee keeps its bend when a straight blend would fold the shin into the thigh. */
function bentLeg(a: Leg, b: Leg, t: number): Leg {
  const leg = blendLeg(a, b, t);
  const thigh = lerp(dist(a.hip, a.knee), dist(b.hip, b.knee), t), shin = lerp(dist(a.knee, a.ankle), dist(b.knee, b.ankle), t);
  const half = Math.max((thigh + shin) / 2, 0.5 * dist(leg.hip, leg.ankle));
  const m = mid(leg.hip, leg.ankle, 0.5);
  if (dist(leg.knee, m) > 3) leg.knee = mid(leg.knee, joint(leg.hip, leg.ankle, half, [leg.knee[0] - m[0], leg.knee[1] - m[1]]), 0.7);
  return leg;
}

/** The turn from one angle to another, the short way, in degrees. */
export const turnTo = (a: number, b: number): number => ((((b - a) % 360) + 540) % 360) - 180;

/** Turn a limb through the shorter arc without shrinking it half way. */
function swingSegment(from: P, to: P, a: P, b: P, origin: P, t: number): P {
  const dx = to[0] - from[0], dy = to[1] - from[1];
  const x = b[0] - a[0], y = b[1] - a[1];
  const angle = Math.atan2(dy, dx) + t * Math.atan2(dx * y - dy * x, dx * x + dy * y);
  const length = lerp(Math.hypot(dx, dy), Math.hypot(x, y), t);
  return sum(origin, Math.cos(angle) * length, Math.sin(angle) * length);
}

export function swingArm(a: Arm, b: Arm, t: number): Arm {
  const nearer = { ...(t < 0.5 ? a : b), ...(a.staff !== undefined && b.staff !== undefined && { staff: a.staff + turnTo(a.staff, b.staff) * t }) };
  const shoulder = mid(a.shoulder, b.shoulder, t);
  const aim = a.aim + turnTo(a.aim, b.aim) * t;
  const elbow = swingSegment(a.shoulder, a.elbow, b.shoulder, b.elbow, shoulder, t);
  if (a.grips && b.grips) {
    // Both ends hold the ball, so in between he still does: the wrist rides with it and the elbow follows.
    const wrist = mid(a.wrist, b.wrist, t);
    const m = mid(shoulder, wrist, 0.5);
    return { ...nearer, shoulder, wrist, aim, elbow: joint(shoulder, wrist, Math.max(HALF_ARM, 0.53 * dist(shoulder, wrist)), [elbow[0] - m[0], elbow[1] - m[1]]) };
  }
  return { ...nearer, shoulder, elbow, wrist: swingSegment(a.elbow, a.wrist, b.elbow, b.wrist, elbow, t), aim };
}

/** Joints part of the way from one pose to the next. */
export function blend(a: Pose, b: Pose, t: number): Pose {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const nearer = t < 0.5 ? a : b;
  return {
    ...nearer, hip: mid(a.hip, b.hip, t), neck: mid(a.neck, b.neck, t), face: mid(a.face, b.face, t),
    near: bentLeg(a.near, b.near, t), far: bentLeg(a.far, b.far, t), nearArm: swingArm(a.nearArm, b.nearArm, t), farArm: swingArm(a.farArm, b.farArm, t),
    ball: mid(a.ball, b.ball, t), ballAngle: a.ballAngle + turnTo(a.ballAngle, b.ballAngle) * t, spin: lerp(a.spin, b.spin, t),
    tilt: lerp(a.tilt, b.tilt, t), headAngle: lerp(a.headAngle, b.headAngle, t),
  };
}
