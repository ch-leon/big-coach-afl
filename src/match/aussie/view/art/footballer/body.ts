// src/match/aussie/view/art/footballer/body.ts — puts a footballer together: limbs, kit and head painted
// at four texels to a world pixel, one ink outline round the lot, then one reduction by two. The scene
// draws the result at FOOTBALLER_SCALE. Three arm layers (behind him, over the guernsey, over his head)
// and a rule for raised legs are all the depth there is; the ball goes between forearms and fingers
// when a hand is on it, and by itself in front of him on its way down to his boot.
import { head } from '../../../../../labs/art/chibi/head';
import { PixelBuffer, type Colour, type P } from '../../../../../labs/art/chibi/ink';
import { distant } from '../../../../../labs/art/chibi/limbs';
import type { Anchor, Anchors } from '../../contracts';
import { football } from './ball';
import { colourOf, type Footballer } from './cast';
import { Easel, type Box } from './easel';
import { guernsey, printNumber } from './guernsey';
import { forearm, hand, leg, seat, upperArm } from './kit';
import { coat, flag, hat, whistle } from './officials';
import { pack, type Packed } from './pack';
import { holding, reel, RELEASED, type FootAnim, type FootPicture, type View } from './picture';
import { footballerPose } from './poses';
import { CENTRE, FLOOR, HEIGHT, spun, WIDTH, type Arm, type Pose } from './rig';

/** A painted picture, in its own pixels: half a world pixel each. */
export const FRAME_W = WIDTH / 2;
export const FRAME_H = HEIGHT / 2;
/** The point under him on the grass. The picture is symmetrical about it, so turning him doesn't move him. */
export const ORIGIN_X = CENTRE / 2;
export const ORIGIN_Y = FLOOR / 2;
/** What a man's picture, and the ball's own, is drawn at in the world. */
export const FOOTBALLER_SCALE = 0.5;

/** Every head is drawn this big, with the middle of the skull here. */
export const HEAD = { w: 60, h: 64, x: 30, y: 32 } as const;

/** The way his head is turned. */
export const headView = (p: FootPicture, pose: Pose): View => pose.look ?? p.view;
/** His head for a pose, before it is mounted: frames.ts keeps these. */
export const headFor = (f: Footballer, p: FootPicture, pose: Pose): PixelBuffer =>
  head(f.look, colourOf(f), headView(p, pose), pose.hairSway, !!p.blink, false, pose.mouth, pose.eyes);

/** Put a head on its collar by the middle of the skull, turned with the fall and mirrored for a look back. */
function mount(out: Easel, face: PixelBuffer, at: P, angle: number, mirrored: boolean): void {
  const x = 2 * Math.round(at[0] / 2), y = 2 * Math.round(at[1] / 2);
  const px = new Int32Array(face.data.buffer, face.data.byteOffset, HEAD.w * HEAD.h);
  // A degree or two is not worth breaking the eyes for.
  if (Math.abs(angle) < 5) return out.stamp(px, HEAD.w, x - (mirrored ? HEAD.w - HEAD.x : HEAD.x), y - HEAD.y, mirrored);
  const t = (angle * Math.PI) / 180, cos = Math.cos(t), sin = Math.sin(t);
  const reach = 46;
  for (let v = -reach; v < reach; v++) for (let u = -reach; u < reach; u++) {
    const a = (u + 0.5) * cos + (v + 0.5) * sin, b = (v + 0.5) * cos - (u + 0.5) * sin;
    const sx = Math.floor(HEAD.x + (mirrored ? -a : a)), sy = Math.floor(HEAD.y + b);
    if (sx < 0 || sy < 0 || sx >= HEAD.w || sy >= HEAD.h) continue;
    const word = px[sy * HEAD.w + sx]!;
    if (word !== 0) out.dot(x + u, y + v, word);
  }
}

export interface PaintOptions {
  pose?: Pose;
  /** A head painted before (frames.ts keeps them). */
  face?: PixelBuffer;
}

/** Everybody's canvas, and what he is reduced onto before he is put away. */
const easel = new Easel(WIDTH, HEIGHT);
const small = new Int32Array(FRAME_W * FRAME_H);

export function paintFootballer(f: Footballer, p: FootPicture, o: PaintOptions = {}): PixelBuffer {
  const out = new PixelBuffer(FRAME_W, FRAME_H);
  paint(f, p, o);
  const px = new Int32Array(out.data.buffer);
  easel.half(px);
  if (p.left) turnOver(px, { x0: 0, y0: 0, x1: FRAME_W, y1: FRAME_H });
  return out;
}

/** The same picture, put away small. */
export function packFootballer(f: Footballer, p: FootPicture, o: PaintOptions = {}): Packed {
  paint(f, p, o);
  const box = easel.half(small);
  const at = p.left ? turnOver(small, box) : box;
  const kept = pack(small, FRAME_W, at);
  for (let y = at.y0; y < at.y1; y++) small.fill(0, y * FRAME_W + at.x0, y * FRAME_W + at.x1);
  return kept;
}

/** Mirror what is in a box about the middle of the picture. */
function turnOver(px: Int32Array, b: Box): Box {
  const x0 = Math.min(b.x0, FRAME_W - b.x1), x1 = FRAME_W - x0;
  for (let y = b.y0; y < b.y1; y++) px.subarray(y * FRAME_W + x0, y * FRAME_W + x1).reverse();
  return { x0: FRAME_W - b.x1, y0: b.y0, x1: FRAME_W - b.x0, y1: b.y1 };
}

const rank = (a: Arm): number => (a.grips ? (a.layer === 'top' ? 2 : a.layer === 'over' ? 1 : 0) : 0);

/** Every colour he is painted in, for the arm and the leg on his far side. */
const dimmed = new WeakMap<Colour, Colour>();
function dimOf(c: Colour): Colour {
  let d = dimmed.get(c);
  if (!d) dimmed.set(c, (d = distant(c)));
  return d;
}

/** Onto the easel, facing right. */
function paint(f: Footballer, p: FootPicture, { pose = footballerPose(f.shape, p), face }: PaintOptions): void {
  const { shape: s, gear, dress } = f;
  const c = colourOf(f), dim = dimOf(c);
  const out = easel;
  out.wipe();
  const { hip, neck, tilt, nearArm, farArm } = pose;
  const back = p.view === 'back';
  const ball = holding(p), held = ball && (nearArm.grips || farArm.grips);
  const drawBall = (): void => football(out, pose.ball, pose.ballAngle, pose.spin);
  const upper = (arm: Arm, near: boolean, k: Colour): void => upperArm(out, arm, k, s, gear, dress, near);
  const lower = (arm: Arm, near: boolean, k: Colour): void => {
    forearm(out, arm, k, s, gear, dress, near);
    flag(out, arm);
    hand(out, arm, k);
  };
  const front = Math.max(rank(nearArm), rank(farArm));
  /** Every hand on the ball at once: forearms, then the ball, then the fingers over it. */
  const grip = (far: Colour, near: Colour): void => {
    if (farArm.grips) forearm(out, farArm, far, s, gear, dress, false);
    if (nearArm.grips) forearm(out, nearArm, near, s, gear, dress, true);
    drawBall();
    if (farArm.grips) hand(out, farArm, far);
    if (nearArm.grips) hand(out, nearArm, near);
  };
  const free = (arm: Arm): boolean => !(held && arm.grips);
  const own = back ? c : dim;
  // From behind, whatever he is doing in front of him is on the far side of his body.
  if (back && ball && !held) drawBall();
  if (farArm.layer === 'behind') {
    upper(farArm, false, dim);
    if (free(farArm)) lower(farArm, false, dim);
  }
  if (nearArm.layer === 'behind') {
    upper(nearArm, true, own);
    if (free(nearArm)) lower(nearArm, true, own);
  }
  if (held && front === 0) grip(dim, own);
  // A knee that comes up past the belt comes up in front of the guernsey, unless you are behind him.
  const raised = (l: Pose['near']): boolean => !back && Math.abs(tilt) < 30 && l.knee[1] < l.hip[1] - 8;
  const far = raised(pose.far), near = raised(pose.near);
  if (!far) leg(out, pose.far, dim, s, gear, dress, false);
  seat(out, hip, neck, c, s, p.view, tilt);
  if (!near) leg(out, pose.near, c, s, gear, dress, true);
  guernsey(out, hip, neck, c, f.kit, s, p.view, tilt, p.left, dress);
  if (dress === 'goal') coat(out, pose, s, p.view);
  else if (dress === 'umpire') whistle(out, hip, neck, s, p.view, tilt);
  if (back && f.num !== undefined) printNumber(out, f.num, hip, neck, f.kit, s, tilt, p.left);
  if (far) leg(out, pose.far, dim, s, gear, dress, false, true);
  if (near) leg(out, pose.near, c, s, gear, dress, true, true);
  if (!back && ball && !held) drawBall();
  if (farArm.layer === 'over') {
    upper(farArm, false, c);
    if (free(farArm)) lower(farArm, false, c);
  }
  if (nearArm.layer === 'over') {
    upper(nearArm, true, c);
    if (free(nearArm)) lower(nearArm, true, c);
  }
  if (held && front === 1) grip(c, c);
  // An arm that goes up past the ear is painted after his head, or its elbow goes missing behind it.
  const up = (a: Arm): boolean => a.layer === 'top' && a.elbow[1] < a.shoulder[1] - 6 && Math.abs(tilt) < 45;
  // In profile his far arm goes up the other side of his face.
  const beyond = p.view === 'side' && up(farArm);
  if (farArm.layer === 'top' && (beyond || !up(farArm))) upper(farArm, false, beyond ? dim : c);
  if (beyond && free(farArm)) lower(farArm, false, dim);
  if (nearArm.layer === 'top' && !up(nearArm)) upper(nearArm, true, c);
  mount(out, face ?? headFor(f, p, pose), pose.face, pose.headAngle, !!pose.glance);
  if (dress === 'goal') hat(out, pose.face, headView(p, pose));
  if (up(farArm) && !beyond) upper(farArm, false, c);
  if (up(nearArm)) upper(nearArm, true, c);
  if (farArm.layer === 'top' && free(farArm) && !beyond) lower(farArm, false, c);
  if (nearArm.layer === 'top' && free(nearArm)) lower(nearArm, true, c);
  if (held && front === 2) grip(c, c);
}

/** Which hand does the hitting. */
const NEAR_FIST: ReadonlySet<FootAnim> = new Set<FootAnim>(['handball']);
const KICKS: ReadonlySet<FootAnim> = new Set<FootAnim>(['dropPunt', 'snap']);

/** Where the ball, hands, boot, fist and the top of his head are, world pixels. Cheap: nothing is painted. */
export function anchorsOf(f: Footballer, p: FootPicture): Anchors {
  const q = footballerPose(f.shape, p);
  const at = ([x, y]: P): Anchor => ({ x: ((p.left ? -1 : 1) * (x - CENTRE)) / 4, up: (FLOOR - y) / 4 });
  const palm = (a: Arm): P => {
    const [x, y] = spun(a.hand === 'open' ? 11 : 7, 0, a.aim);
    return [a.wrist[0] + x, a.wrist[1] + y];
  };
  const [near, far] = [palm(q.nearArm), palm(q.farArm)];
  // The ball sits on his laces, not in his ankle.
  const [lx, ly] = spun(11, -9, q.near.angle);
  const boot: P = [q.near.ankle[0] + lx, q.near.ankle[1] + ly];
  const fist = NEAR_FIST.has(p.anim) ? near : far;
  const gone = RELEASED[p.anim] !== undefined && reel(p.anim, p.frame) >= RELEASED[p.anim]!;
  return {
    ball: at(gone && KICKS.has(p.anim) ? boot : gone && p.anim === 'handball' ? fist : q.ball),
    hands: at([(near[0] + far[0]) / 2, (near[1] + far[1]) / 2]), boot: at(boot), fist: at(fist), head: at([q.face[0], q.face[1] - 30]),
  };
}
