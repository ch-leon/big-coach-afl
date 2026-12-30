// src/match/aussie/view/art/footballer/poses.ts — which pose goes with which picture. The reels are key
// poses, sorted by what he is doing (reelsStand, reelsBall, reelsAir, reelsContact, reelsUmpire); the
// loops that turn with distance are in strides.ts; `TIMING` is where an action's frames fall along its
// keys when it isn't one frame to a key.
import { ask } from './ask';
import type { Shape } from './build';
import { FRAMES, holding, reel, type FootAnim, type FootPicture } from './picture';
import { inTheAir } from './reelsAir';
import { withBall } from './reelsBall';
import { bodyUp, contact, round } from './reelsContact';
import { standing } from './reelsStand';
import { umpiring } from './reelsUmpire';
import { blend, solve, type Key, type Pose } from './rig';
import { backpedal, bounce, dragged, dragging, heavy, jog, lookBack, plane, run, runUp, tuckedArm, walk } from './strides';

const BREATHE = [0, 0.5, 1, 0.5] as const;
const TIMING: Readonly<Partial<Record<FootAnim, readonly number[]>>> = {
  idle: BREATHE, spent: BREATHE, crouch: BREATHE, gutted: BREATHE, sight: BREATHE,
  // Up quick, a hang, and down again onto the first key.
  cheer: [0, 1, 1.7, 2, 1.8, 1.2, 3, 3.5],
  mob: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5],
};

function keys(p: FootPicture, s: Shape): readonly Key[] | undefined {
  const q = ask(s, p);
  switch (p.anim) {
    case 'idle': case 'spent': case 'crouch': case 'gutted': case 'sight': case 'onMark': case 'cheer': case 'pump': case 'mob': case 'land': case 'socks': return standing(p.anim, q);
    case 'dropPunt': case 'snap': case 'handball': case 'scoop': case 'receive': case 'fumble': return withBall(p.anim, q);
    case 'chestMark': case 'overheadMark': case 'specky': case 'ridden': case 'fly': case 'spoil': case 'ruck': return inTheAir(p.anim, q);
    case 'tackle': case 'tackled': case 'bringDown': case 'down': case 'getUp': return contact(p.anim, q);
    case 'whistle': case 'bounceDown': case 'throwUp': case 'markSignal': case 'goalSignal': case 'behindSignal': case 'flags': case 'oneFlag': case 'throwIn': case 'fullSignal': return umpiring(p.anim, q);
    default: return undefined;
  }
}

function striding(s: Shape, p: FootPicture, f: number): Pose {
  switch (p.anim) {
    case 'runUp': return p.ball ? runUp(s, p.view, f) : run(s, p.view, f);
    case 'jog': return heavy(jog(s, p.view, f), p.tired);
    case 'walk': return heavy(walk(s, p.view, f, p.ball), p.tired);
    case 'lookBack': return lookBack(s, p.view, f);
    case 'backpedal': return backpedal(s, p.view, f);
    case 'bounce': return bounce(s, p.view, f, p.ball);
    case 'plane': return plane(s, p.view, f, p.ball);
    case 'dragged': return dragged(s, p.view, f, p.ball);
    case 'dragging': {
      const q = ask(s, p);
      return dragging(s, p.view, f, round(q, q.v(48, 53, 48), 13 + 1.5 * Math.sin((f * Math.PI) / 4), 6, 'palm'));
    }
    case 'bodyUp': return bodyUp(ask(s, p), f, FRAMES.bodyUp);
    default: return run(s, p.view, f);
  }
}

function posed(s: Shape, p: FootPicture, f: number, k: readonly Key[]): Pose {
  const t = TIMING[p.anim]?.[f] ?? f;
  const i = Math.min(k.length - 1, Math.floor(t)), from = solve(s, p.view, k[i]!);
  const pose = t === i ? from : blend(from, solve(s, p.view, k[(i + 1) % k.length]!), t - i);
  return p.anim === 'idle' ? heavy(pose, p.tired) : pose;
}

/** On its way down, or up again, with no hand on it. */
const LOOSE: Readonly<Partial<Record<FootAnim, readonly [from: number, to: number]>>> = { dropPunt: [3, 4], snap: [2, 3], bounce: [2, 5] };

/** The joints for a picture. A pure function: the same man and picture, the same pose. */
export function footballerPose(s: Shape, p: FootPicture): Pose {
  const f = reel(p.anim, p.frame);
  const k = keys(p, s);
  const pose = k ? posed(s, p, f, k) : striding(s, p, f);
  const [from, to] = LOOSE[p.anim] ?? [Infinity, 0];
  if (!holding(p) || pose.nearArm.grips || pose.farArm.grips || (f >= from && f <= to)) return pose;
  // Whatever nobody planned to do with the ball, he does with it under his near arm.
  return { ...pose, ...tuckedArm(s, p.view, pose.neck, pose.tilt) };
}
