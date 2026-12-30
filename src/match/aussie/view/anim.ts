// src/match/aussie/view/anim.ts — what each of the twenty-four is doing in the picture, read from the
// snapshot: which reel, which frame of it, which way he is turned and how high he is off the grass.
// `pickAnim` is a pure function of the snapshot, what is kept about him from tick to tick (anim-track.ts)
// and the time on screen: everything is timed from the tick it began or from its moment, so the same tick
// gives the same picture at any frame rate, after a pause and after a seek. Nothing here draws, and
// nothing reaches the sim.
//
// The air is in anim-air.ts, contact in anim-contact.ts, and what a goal does to people in anim-party.ts.
import { TICK_S } from '../../core/engine';
import { dist, len, scale, sub } from '../../core/vec';
import { CENTRE } from '../ground';
import type { AussieSnapshot, ManView } from '../snapshot';
import { airborne } from './anim-air';
import { grapple, onTheFloor, reaching } from './anim-contact';
import { cued, ends } from './anim-cues';
import { afterGoal, celebrating } from './anim-party';
import { ANIM, goalFor, highBall, LOCKED, loop, overShoulder, TAKES, type AnimContext, type AnimPick, type Part, type Reads, type Show, type Track } from './anim-track';
import { FRAMES, LOOPS, type FootAnim, type FootPicture } from './art/footballer/picture';
import type { Facing } from './contracts';
import { hash, jostling } from './look';

/** Ticks from one hop to the next for the man on the mark. */
const HOP = 9;
/** Ticks it takes to pull up two socks. */
const SOCKS = 15;

/**
 * What he is doing at `ctx.time`. `beat` is how far round his stride he is by then. Everything is timed
 * from the tick it began or from its moment, so any time can be asked for on its own.
 */
export function pickAnim(m: ManView, t: Track, ctx: AnimContext, beat = t.beat): AnimPick {
  const { time } = ctx;
  const has = ctx.holder === m.id && time >= ctx.due;
  const show: Show = (anim, frame, face = m.heading, more = {}) => ({ anim, frame, ball: has, up: 0, ...more, face: LOCKED.has(anim) ? null : face });
  const p: Part = {
    m, t, ctx, has, show,
    timed: (anim, fps) => loop(anim, time * TICK_S * fps + (hash(m.id, 3) % 40) / 10),
    stride: (anim) => loop(anim, beat * FRAMES[anim]),
    travel: () => travel(p),
  };
  return choose(p);
}

function choose(p: Part): AnimPick {
  const { m, t, ctx, has, show } = p;
  const { snap, time } = ctx;
  const act = t.act;
  // Off his feet comes first, whatever he is wanted for; but he takes hold of a ball that reaches him.
  if (t.fall && !(act && TAKES.has(act.kind) && time >= act.hit - 2)) {
    const lying = onTheFloor(p, t.fall);
    if (lying) return lying;
  }
  if (act) {
    const e = time - act.hit;
    const lead = act.hit - act.from;
    switch (act.kind) {
      case 'kick':
      case 'snap':
      case 'handball': {
        const anim: FootAnim = act.kind === 'kick' ? 'dropPunt' : act.kind;
        const f = cued(anim, e, lead);
        // Time was called as he swung: he still has it.
        if (f < 0 || e > ends(anim) || (has && e >= 0)) break;
        // Once he has started his swing he is not coming round for anybody.
        const to = act.with === null ? goalFor(snap, m) : snap.men[act.with]!.at;
        return show(anim, f, f < 2 ? sub(to, m.at) : null);
      }
      case 'set-walk':
        return t.gait > 0 ? show('walk', p.stride('walk')) : show('idle', p.timed('idle', ANIM.breathe), sub(goalFor(snap, m), m.at));
      case 'set-sight':
        // Socks first, both of them, whatever the clock says. Then he has a look at it.
        if (time - act.from < SOCKS && act.hit - act.from > SOCKS) return show('socks', Math.min(FRAMES.socks - 1, Math.floor(((time - act.from) / SOCKS) * FRAMES.socks)), sub(goalFor(snap, m), m.at));
        return show('sight', p.timed('sight', ANIM.sight), sub(goalFor(snap, m), m.at));
      case 'set-run':
        return show('runUp', p.stride('runUp'), sub(goalFor(snap, m), m.at));

      case 'mark': case 'grab': case 'chest': case 'drop': case 'fly': case 'spoil': case 'ridden': case 'ruck': {
        const up = airborne(p, act);
        if (up) return up;
        break;
      }

      case 'receive': {
        const f = cued('receive', e, Math.min(lead, ANIM.hands));
        if (f < 0 || e > ends('receive')) break;
        return show('receive', f, e < 0 ? t.sky : null, { reach: t.hands });
      }
      case 'gather': {
        if (e < 0) break;
        if (has && e <= ends('scoop')) return show('scoop', cued('scoop', e), null);
        break;
      }
      case 'bounce':
        // The ball is on the grass half way through his wind-up and back in his palm on the moment.
        return show('bounce', e < 0 ? Math.max(0, Math.min(4, Math.floor((1 + e / lead) * 5))) : Math.min(7, 5 + Math.floor(e / 1.7)));

      case 'tackle': case 'held': case 'tackled': {
        const held = grapple(p, act);
        if (held) return held;
        break;
      }

      case 'on-mark': {
        // Arms up, and as he comes in to kick it he jumps about.
        const c = act.with === null ? null : snap.men[act.with]!;
        const inHisRun = c?.act?.kind === 'set-run' || c?.act?.kind === 'kick';
        if (t.gait > 1) break;
        const n = Math.floor(time / HOP);
        const hop = time / HOP - n;
        // A hop he is in the middle of when the run-up starts is still a little one.
        const big = inHisRun && (c.act!.kind === 'kick' || c.act!.from <= n * HOP);
        const by = n * HOP < act.from ? 0 : big ? 6 : hash(m.id, n) % 3 === 0 ? 3 : 0;
        return show('onMark', p.timed('onMark', ANIM.arms), c ? sub(c.at, m.at) : m.heading, { up: hop < 0.6 ? 4 * by * (hop / 0.6) * (1 - hop / 0.6) : 0 });
      }
      case 'cheer': case 'mob': case 'gutted': {
        const good = celebrating(p, act);
        if (good) return good;
        break;
      }
    }
  }
  // Standing about after a goal he is still pleased about it.
  if (t.glad && !act && t.gait === 0) {
    const still = celebrating(p, t.glad);
    if (still) return still;
  }
  return reaching(p) ?? bending(p) ?? afterGoal(p) ?? travel(p);
}

/** Down for a ball on the grass as he gets to it, whoever ends up with it. */
function bending(p: Part): AnimPick | null {
  const { m, t, ctx, has, show } = p;
  if (has || !ctx.reads.benders.includes(m.id)) return null;
  const d = dist(t.at, ctx.reads.ball);
  return show('scoop', d < ANIM.bend[2] ? 2 : d < ANIM.bend[1] ? 1 : 0, sub(ctx.reads.ball, t.at));
}

/** On his feet and going somewhere, or standing about. */
function travel(p: Part): AnimPick {
  const { m, t, ctx, has, show } = p;
  const { snap, reads } = ctx;
  const eyes = sub(reads.ball, m.at);
  // A step or two one way and then the other is shuffling, not turning round.
  const way = t.gait === 3 ? m.heading : len(t.way) > ANIM.drift ? t.way : null;
  if (has) {
    if (t.gait > 1) return show('carry', p.stride('carry'), way);
    return t.gait === 1 ? show('walk', p.stride('walk'), way) : show('idle', p.timed('idle', ANIM.breathe));
  }
  if (t.gait === 0) {
    if (t.calling) return show('onMark', p.timed('onMark', ANIM.arms), eyes);
    if (readyForIt(m, snap, reads) || jostling(m, snap)) return show('crouch', p.timed('crouch', ANIM.ready), eyes);
    return show(m.tired ? 'spent' : 'idle', p.timed('idle', ANIM.breathe), snap.phase === 'dead' && snap.reason !== 'goal' && snap.tick - snap.phaseAt > 16 ? m.heading : eyes);
  }
  if (t.calling) return show('walk', p.stride('walk'), way);
  if (t.back) return show('backpedal', p.stride('backpedal'), way && scale(way, -1));
  if (t.gait === 3) return overShoulder(m, snap) ? show('lookBack', p.stride('lookBack')) : show('run', p.stride('run'));
  return t.gait === 2 ? show('jog', p.stride('jog'), way) : show('walk', p.stride('walk'), way);
}

/** On his toes: round the circle at a bounce, or at the foot of a pack. */
function readyForIt(m: ManView, s: AussieSnapshot, reads: Reads): boolean {
  if (s.phase === 'bounce' || (s.phase === 'set-up' && s.tick - s.phaseAt > 10)) return dist(m.at, CENTRE) < 9;
  if (s.phase === 'throw-in') return dist(m.at, s.restart?.kind === 'throw-in' ? s.restart.at : reads.ball) < 9;
  return s.phase === 'play' && s.ball.kind !== 'held' && dist(m.at, highBall(s.ball)?.to ?? reads.ball) < 7;
}

const BLINKS: ReadonlySet<FootAnim> = new Set<FootAnim>(['idle', 'spent', 'crouch', 'sight', 'onMark', 'gutted']);

/** The picture a pick and a way of facing come to. */
export function pictureOf(m: Pick<ManView, 'id' | 'tired'>, pick: AnimPick, facing: Facing, time: number): FootPicture {
  // Only a man standing still is seen to: on the run it would be a picture painted for a fiftieth of a second.
  const blink = BLINKS.has(pick.anim) && facing.view !== 'back' && hash(m.id, Math.floor(time / 3)) % 31 === 0;
  const legs = pick.anim === 'idle' || pick.anim === 'spent' || pick.anim === 'walk' || pick.anim === 'jog';
  return {
    anim: pick.anim, frame: LOOPS.has(pick.anim) ? loop(pick.anim, pick.frame) : pick.frame, view: facing.view, left: facing.left, ball: pick.ball, tired: legs ? m.tired : 0,
    ...(pick.reach && { reach: pick.reach }), ...(pick.push !== undefined && { push: pick.push }), ...(pick.manner && { manner: pick.manner }), ...(pick.flat && { flat: true as const }), ...(blink && { blink: true }),
  };
}
