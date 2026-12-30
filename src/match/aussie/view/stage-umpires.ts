// src/match/aussie/view/stage-umpires.ts — the five in the picture who are not in the match. The one in
// the middle bounces it, backs out of the way, and after that keeps ten metres off the ball and out of
// everybody's road. One on each side runs the line, says when it is out, and turns his back on
// the lot of them to throw it in again. One at each end stands between the big posts, walks to
// where it is coming through, and signals. They follow the phase, the ball and the men, a step a tick;
// they roll no dice and nothing in the match knows they are there.
import { TICK_S } from '../../core/engine';
import { add, clamp, clampLen, dist, dot, len, norm, scale, sub, type Vec } from '../../core/vec';
import { CENTRE, HALF_GOAL, LENGTH, halfWidthAt, keepIn } from '../ground';
import { goingTo, type AussieSnapshot } from '../snapshot';
import { ANIM, loop, loopPx, strideOf, type AnimPick, type Gait, type Reads } from './anim-track';
import { cued, ends } from './anim-cues';
import { FRAMES, type FootAnim } from './art/footballer/picture';
import { UMPIRES, type Facing } from './contracts';
import { faceToward, sameFacing, turnBy } from './look';
import { toWorld } from './project';

export const UMP = {
  /** Metres he keeps off the ball: he moves when it is nearer or further than these, until it is about the middle one. */
  near: 8, off: 10, far: 12,
  /** Most each runs, and the one in the middle going backwards, m/s; and how hard he starts, and starts getting out from behind the rucks, m/s². */
  field: 7.2, backing: 4.3, boundary: 7, goal: 3, accel: 8, away: 16,
  /** Metres from a man he keeps, and how far ahead he looks for one, seconds. */
  clear: 1.7, ahead: 0.9,
  /** Outside the line, and behind the goals; and when the play is this near the line, how far along it from there. */
  outside: 1.5, behind: 1.2, tight: 9, along: 4.5,
  /** He starts walking in again this far from the middle when the picture has cut there. */
  walkIn: 5,
  /** With no more than this many men still running, the ball goes up over his head. */
  running: 4,
  /** Ticks after it goes through: he has seen it, he signals, he gets his flags; and the man at the far end answers. */
  signal: 14, flags: 32, flagsTo: 92, answer: 46,
  /** Ticks a whistle is at his lips, and an arm is up. */
  blow: 9, arm: 22, out: 24,
  /** To throw it in he stands this far outside where it went, starts his swing no sooner than this many ticks after the whistle, and waits for the rucks to be going no faster than this, m/s. */
  throwOut: 1, swing: 13, settled: 1.6,
} as const;
/** Where he stands to bounce it: beside the spot, on the far side, so nobody's view is of his back. */
const BESIDE: Vec = { x: CENTRE.x - 0.75, y: CENTRE.y - 1.05 };

export interface UmpTrack {
  at: Vec;
  v: Vec;
  gait: Gait;
  pace: number;
  beat: number;
  facing: Facing;
  wish: Facing;
  /** On his way somewhere, until he gets there. */
  going: boolean;
  /** Where he is getting to out of the road of a bounce. */
  out: Vec | null;
  /** The last thing he had to tell everybody, and when. */
  said: { what: 'whistle' | 'mark' | 'goal' | 'behind' | 'out' | 'full'; at: number; ours: boolean } | null;
  /** The tick the ball went up over his head, ready to bounce it; or he started his swing to throw it in. */
  raised: number;
  /** The ball is his: to bounce, to throw in, or to look after if the siren beat him to it. */
  has: boolean;
  /** The tick he last let one go from the line. */
  threw: number;
}

const still = (at: Vec, facing: Facing): UmpTrack => ({ at, v: { x: 0, y: 0 }, gait: 0, pace: 0, beat: 0, facing, wish: facing, going: false, out: null, said: null, raised: Infinity, has: false, threw: -Infinity });
const lineAt = (i: number, x: number): Vec => ({ x, y: CENTRE.y + (i === 1 ? -1 : 1) * (halfWidthAt(x) + UMP.outside) });
/** Where it is to be thrown in from, from the whistle that says so until it has landed; null for anything else. */
function throwFrom(s: AussieSnapshot): Vec | null {
  if (s.phase !== 'throw-in') return null;
  const b = s.ball;
  return s.restart?.kind === 'throw-in' ? s.restart.from : b.kind === 'loose' ? b.at : b.kind === 'air' && b.what === 'throw-in' ? b.from : null;
}
/** Which of them the match says has it, or is about to: the one in the middle before a bounce, the one on the line before a throw-in. -1: none. */
function keeperOf(s: AussieSnapshot): number {
  if (s.ball.kind !== 'loose') return -1;
  const from = throwFrom(s);
  return from ? (from.y < CENTRE.y ? 1 : 2) : s.phase === 'set-up' ? 0 : -1;
}
/** Just outside that, on the way out from the middle. */
function onTheLine(from: Vec): Vec {
  return add(from, scale(norm(sub(from, CENTRE)), UMP.throwOut));
}
const endAt = (i: number, y: number): Vec => ({ x: i === 3 ? -UMP.behind : LENGTH + UMP.behind, y });

export function newUmpires(s: AussieSnapshot, reads: Reads): UmpTrack[] {
  const waiting = s.phase === 'set-up' || s.phase === 'bounce';
  const field = waiting ? BESIDE : keepIn({ x: reads.ball.x, y: reads.ball.y + (reads.ball.y > CENTRE.y ? -UMP.off : UMP.off) }, 3);
  const keeper = keeperOf(s);
  return UMPIRES.map((_, i) => ({ ...still(i === 0 ? field : i < 3 ? lineAt(i, clamp(reads.ball.x, 8, LENGTH - 8)) : endAt(i, CENTRE.y), { view: 'front', left: i % 2 === 0 }), has: i === keeper }));
}

/** A tick on. `cut`: the picture has gone to the middle for a bounce, and so has he. */
export function stepUmpires(was: readonly UmpTrack[], s: AussieSnapshot, reads: Reads, cut: boolean): UmpTrack[] {
  return was.map((u, i) => {
    const t: UmpTrack = { ...u };
    listen(t, i, s);
    t.has = keeperOf(s) === i || (u.has && (s.phase === 'over' || (s.phase === 'dead' && s.reason === 'time')) && s.ball.kind === 'loose');
    if (i === 0) field(t, s, reads, cut);
    else if (i < 3) boundary(t, i, s, reads);
    else goal(t, i, s, reads);
    t.pace = u.pace + (len(t.v) - u.pace) * ANIM.paceEase;
    t.gait = t.pace > ANIM.run[u.gait === 3 ? 1 : 0] ? 3 : t.pace > ANIM.jog[u.gait >= 2 ? 1 : 0] ? 2 : t.pace > ANIM.walk[u.gait >= 1 ? 1 : 0] ? 1 : 0;
    turn(t, u, i, s, reads);
    return t;
  });
}

/** What has just happened that he has to say something about. */
function listen(t: UmpTrack, i: number, s: AussieSnapshot): void {
  for (const e of s.events) {
    if (i === 0) {
      if (e.kind === 'set-shot') t.said = { what: 'mark', at: s.tick, ours: true };
      else if (e.kind === 'mark' || e.kind === 'out' || e.kind === 'time' || e.kind === 'goal' || e.kind === 'behind') t.said = { what: 'whistle', at: s.tick, ours: true };
    } else if (i < 3 && e.kind === 'out') {
      if ((e.at.y < CENTRE.y) === (i === 1)) t.said = { what: e.full ? 'full' : 'out', at: s.tick, ours: true };
    } else if (i > 2 && (e.kind === 'goal' || e.kind === 'behind')) t.said = { what: e.kind, at: s.tick, ours: (e.at.x > CENTRE.x) === (i === 4) };
  }
}

function steer(t: UmpTrack, to: Vec, most: number, accel: number = UMP.accel): void {
  const way = sub(to, t.at);
  const d = len(way);
  const want = d < 0.05 ? { x: 0, y: 0 } : scale(way, Math.min(most, Math.sqrt(2 * accel * 0.6 * d)) / d);
  t.v = clampLen(add(t.v, clampLen(sub(want, t.v), accel * TICK_S)), most);
}
const stop = (t: UmpTrack, accel?: number): void => steer(t, t.at, UMP.field, accel);

function field(t: UmpTrack, s: AussieSnapshot, reads: Reads, cut: boolean): void {
  const since = s.tick - s.phaseAt;
  if (s.phase === 'set-up') {
    if (cut && dist(t.at, BESIDE) > UMP.walkIn) t.at = { x: BESIDE.x - 3, y: BESIDE.y - UMP.walkIn };
    steer(t, BESIDE, cut ? 0 : 5);
    const there = dist(t.at, BESIDE) < 0.35;
    if (there && since > 12 && t.raised > s.tick && s.men.filter((m) => m.speed > 3).length <= UMP.running) t.raised = s.tick;
    t.at = add(t.at, scale(t.v, TICK_S));
    return keepOff(t, s, 0.8);
  }
  if (s.phase === 'bounce') {
    if (since <= 4) {
      // Wherever he was, it is bounced from here.
      t.at = add(t.at, clampLen(sub(BESIDE, t.at), 0.3));
      t.v = { x: 0, y: 0 };
      return;
    }
    t.raised = Infinity;
    t.out ??= wayOut(t.at, s);
    steer(t, t.out, UMP.backing, UMP.away);
  } else {
    t.raised = Infinity;
    const talking = t.said !== null && s.tick - t.said.at < (t.said.what === 'mark' ? UMP.arm : UMP.blow);
    if (talking) stop(t);
    else if (s.phase === 'dead') steer(t, { x: BESIDE.x, y: BESIDE.y - 2 }, 5);
    else if (s.phase === 'play' && t.out && dist(t.at, t.out) > 1.5) steer(t, t.out, UMP.backing);
    else if (s.phase === 'play') {
      t.out = null;
      follow(t, s, reads);
    }
    else stop(t);
  }
  dodge(t, s);
  t.at = keepIn(add(t.at, scale(t.v, TICK_S)), 1.5);
  keepOff(t, s, 1.1);
}

/** The gap between the men round the circle with the most room in it, on his own side of the two big ones. */
function wayOut(from: Vec, s: AussieSnapshot): Vec {
  let best = -Infinity;
  let out = from;
  for (let i = 1; i < 12; i++) {
    const a = -(i / 12) * Math.PI;
    const way = { x: Math.cos(a), y: Math.sin(a) };
    let room = 4;
    for (const m of s.men) {
      // The rovers are on their way in to the foot of it.
      const rel = sub(add(m.at, scale(m.heading, m.speed * 0.8)), from);
      const along = Math.min(dot(rel, way), UMP.off);
      // The two big ones are right on top of him whichever way he goes.
      if (along > 1) room = Math.min(room, len(sub(rel, scale(way, along))) + along * 0.08);
    }
    // All else equal out to the side as we see it, where he is not behind anybody.
    const score = Math.min(room, 2.5) - Math.abs(i - 4) * 0.14;
    if (score > best) [best, out] = [score, add(from, scale(way, UMP.off))];
  }
  return out;
}

/** Ten metres off where the ball is, or is coming down, on whichever side of it he already is, and not up ahead where they are kicking. */
function follow(t: UmpTrack, s: AussieSnapshot, reads: Reads): void {
  const ball = goingTo(s) ?? reads.ball;
  const d = dist(t.at, ball);
  t.going = t.going ? Math.abs(d - UMP.off) > 0.8 : d < UMP.near || d > UMP.far;
  if (!t.going) return stop(t);
  let from = norm(sub(t.at, ball));
  const way = s.possession ? s.attack[s.possession] : 0;
  if (from.x * way > 0.2) from = norm({ x: from.x - way * 0.5, y: from.y + (from.y < 0 ? -0.6 : 0.6) });
  const to = keepIn(add(ball, scale(from, UMP.off)), 4);
  steer(t, to, d < UMP.near - 2 || d > UMP.far + 5 ? UMP.field : 5.4);
}

/** Sees a man coming and steps round him. */
function dodge(t: UmpTrack, s: AussieSnapshot): void {
  let push: Vec = { x: 0, y: 0 };
  for (const m of s.men) {
    const rel = sub(t.at, m.at);
    if (dot(rel, rel) > 80) continue;
    const rv = sub(t.v, scale(m.heading, m.speed));
    const rr = dot(rv, rv);
    const when = rr < 0.01 ? 0 : clamp(-dot(rel, rv) / rr, 0, UMP.ahead);
    const then = add(rel, scale(rv, when));
    const miss = len(then);
    if (miss >= UMP.clear) continue;
    // Straight at him: he goes to his own left, every time.
    const out = miss > 0.15 ? norm(then) : norm({ x: -rel.y, y: rel.x });
    push = add(push, scale(out, (UMP.clear - miss) * (1.15 - when)));
  }
  if (push.x !== 0 || push.y !== 0) t.v = clampLen(add(t.v, clampLen(scale(push, 1.6), 0.9)), UMP.field);
}
/** And never stands in anybody's boots. */
function keepOff(t: UmpTrack, s: AussieSnapshot, metres: number): void {
  for (let k = 0; k < 2; k++) for (const m of s.men) {
    const d = dist(t.at, m.at);
    if (d >= metres) continue;
    const out = d > 1e-6 ? norm(sub(t.at, m.at)) : { x: 0, y: -1 };
    t.at = add(t.at, scale(out, Math.min(0.5, metres - d)));
  }
}

function boundary(t: UmpTrack, i: number, s: AussieSnapshot, reads: Reads): void {
  const out = s.phase === 'dead' && s.reason === 'out';
  const from = throwFrom(s) ?? (out && s.restart?.kind === 'throw-in' ? s.restart.from : null);
  const b = s.ball;
  if (b.kind === 'air' && b.what === 'throw-in' && b.t0 === s.tick && (b.from.y < CENTRE.y) === (i === 1)) t.threw = s.tick;
  // He pulls up and says it is out first, and then he goes and gets it.
  const saying = t.said !== null && s.tick - t.said.at < UMP.out;
  if (from && (from.y < CENTRE.y) === (i === 1)) {
    const at = onTheLine(from);
    if (saying) stop(t, UMP.away);
    else steer(t, at, UMP.boundary);
    t.at = add(t.at, scale(t.v, TICK_S));
    if (s.phase === 'throw-in' && t.raised > s.tick && b.kind === 'loose' && dist(t.at, at) < 0.4 && s.tick - s.phaseAt >= UMP.swing && rucksReady(s, from)) t.raised = s.tick;
    return;
  }
  t.raised = Infinity;
  // The siren went with it in his hands.
  if (t.has) return stop(t);
  // Arms still over his head after it.
  if (s.tick - t.threw < ends('throwIn') - 2) return stop(t);
  if (saying) {
    stop(t, UMP.away);
    t.at = add(t.at, scale(t.v, TICK_S));
    return;
  }
  const mine = (reads.ball.y < CENTRE.y) === (i === 1);
  const ball = s.phase === 'set-up' ? CENTRE : goingTo(s) ?? reads.ball;
  // With the play on top of the line he stands along it a bit, not in front of it.
  const tight = mine && Math.abs(ball.y - lineAt(i, ball.x).y) < UMP.tight;
  const x = clamp(ball.x + (tight ? (t.at.x < ball.x ? -UMP.along : UMP.along) : 0), 7, LENGTH - 7);
  const d = Math.abs(x - t.at.x);
  // The one on the far side is in no hurry.
  t.going = t.going ? d > 0.7 : d > (mine ? 2.5 : 7);
  steer(t, t.going ? lineAt(i, x) : t.at, mine || out ? UMP.boundary : 4.5);
  const on = lineAt(i, clamp(t.at.x + t.v.x * TICK_S, 5, LENGTH - 5));
  // Back onto the line from wherever he threw one in.
  t.at = add(t.at, clampLen(sub(on, t.at), 0.4));
}
/** The two going up for it have got there. */
function rucksReady(s: AussieSnapshot, from: Vec): boolean {
  const r = s.restart?.kind === 'throw-in' ? s.restart : null;
  const at = r?.at ?? from;
  const two = r ? r.rucks.map((id) => s.men[id]!) : [...s.men].sort((a, b) => dist(a.at, at) - dist(b.at, at)).slice(0, 2);
  return two.every((m) => m.speed < UMP.settled && (!r || dist(m.at, at) < 2));
}

function goal(t: UmpTrack, i: number, s: AussieSnapshot, reads: Reads): void {
  const b = s.ball;
  const end = i === 3 ? 0 : LENGTH;
  let y = CENTRE.y;
  const said = t.said && s.tick - t.said.at < UMP.flagsTo ? t.said : null;
  if (said?.ours) y = s.tick - said.at < 8 ? t.at.y : CENTRE.y;
  else if (!said && s.phase === 'play' && Math.abs(reads.ball.x - end) < 45) {
    // To where it is coming through, a step to the side of it; or a little that way while it is only near.
    const coming = b.kind === 'air' && (b.what === 'shot' || b.what === 'kick') && Math.abs((b.leaves?.at ?? b.to).x - end) < 6 ? (b.leaves?.at ?? b.to).y : null;
    y = coming === null ? CENTRE.y + (reads.ball.y - CENTRE.y) * 0.06 : coming + (coming < CENTRE.y ? 0.9 : -0.9);
  }
  steer(t, endAt(i, clamp(y, CENTRE.y - HALF_GOAL + 0.7, CENTRE.y + HALF_GOAL - 0.7)), UMP.goal);
  t.at = add(t.at, scale({ x: 0, y: t.v.y }, TICK_S));
}

/** Round his stride, and round to face what he is looking at. */
function turn(t: UmpTrack, was: UmpTrack, i: number, s: AussieSnapshot, reads: Reads): void {
  const a = toWorld(was.at.x, was.at.y);
  const b = toWorld(t.at.x, t.at.y);
  const anim = gaitOf(t, i, s, reads);
  const px = loopPx(anim, was.facing.view);
  const gone = Math.hypot(b.x - a.x, b.y - a.y);
  if (px && gone < 12) t.beat = was.beat + strideOf(anim, t.gait, gone, px);
  const to = faceToward(looksAt(t, i, s, reads, anim), was.facing);
  t.wish = to;
  if (sameFacing(to, was.wish)) t.facing = turnBy(was.facing, to, t.gait === 3 ? 2 : 1);
}
function gaitOf(t: UmpTrack, i: number, s: AussieSnapshot, reads: Reads): FootAnim {
  if (t.gait === 0) return 'idle';
  if (i === 0 && t.gait < 3 && s.phase !== 'set-up' && dot(t.v, sub(reads.ball, t.at)) < 0) return 'backpedal';
  return t.gait === 3 ? 'run' : t.gait === 2 ? 'jog' : 'walk';
}
function looksAt(t: UmpTrack, i: number, s: AussieSnapshot, reads: Reads, anim: FootAnim): Vec {
  // Between the posts he looks up the ground, and signals so he can be seen.
  const from = throwFrom(s);
  if (i > 0 && i < 3 && ((from && dist(t.at, onTheLine(from)) < 1.2) || s.tick - t.threw < ends('throwIn'))) return sub(t.at, CENTRE);
  if (i > 2) return i === 3 ? { x: 1, y: 0.25 } : { x: -0.15, y: 1 };
  if (i === 0 && s.phase === 'set-up' && dist(t.at, BESIDE) < 1.5) return { x: 0, y: 1 };
  if (i === 0 && s.phase === 'bounce') return { x: 0, y: 1 };
  if (t.gait === 0 || anim === 'backpedal') return sub(reads.ball, t.at);
  return t.v;
}

/** What he is doing at `time`; `bouncing`: the ball hits the turf as this tick ends, and how much of the tick has gone. */
export function pickUmpire(t: UmpTrack, i: number, s: AussieSnapshot, reads: Reads, time: number, beat: number, bouncing: number, hasBall: boolean): AnimPick {
  const show = (anim: FootAnim, frame: number): AnimPick => ({ anim, frame, ball: hasBall, up: 0, face: null });
  const timed = (anim: FootAnim, fps: number): AnimPick => show(anim, loop(anim, time * TICK_S * fps + i * 1.7));
  if (i === 0 && s.phase === 'bounce') {
    const e = time - s.phaseAt;
    if (e <= ends('bounceDown') && t.gait < 2) return show('bounceDown', cued('bounceDown', e));
  }
  if (i === 0 && s.phase === 'set-up' && t.raised <= time) return show('bounceDown', bouncing > 0.4 ? 3 : Math.min(2, Math.floor((time - t.raised) / 2)));
  if (i > 0 && i < 3) {
    const e = time - t.threw;
    if (e >= 0 && e <= ends('throwIn')) return show('throwIn', cued('throwIn', e));
    if (bouncing > 0) return show('throwIn', 3);
    // Down between his knees and back up with it, getting the feel of it, until they are ready for him.
    if (hasBall && t.raised <= time) return show('throwIn', [1, 2, 2, 1, 0, 0][Math.floor((time - t.raised) / 2) % 6]!);
    if (hasBall) return show('throwIn', 0);
  }
  const said = t.said;
  if (said) {
    const e = time - said.at;
    if (i === 0 && t.gait === 0) {
      if (e < UMP.blow) return show('whistle', Math.min(FRAMES.whistle - 1, Math.floor(e / 1.6)));
      if (said.what === 'mark' && e < UMP.arm) return show('markSignal', Math.min(FRAMES.markSignal - 1, Math.floor((e - UMP.blow) / 1.7)));
    } else if (i > 0 && i < 3) {
      const signal = said.what === 'full' ? 'fullSignal' : 'markSignal';
      if (t.gait < 2 && e < UMP.out) return show(signal, Math.min(FRAMES[signal] - 1, Math.floor(e / 1.8)));
    } else if (i > 2 && e < UMP.flagsTo) {
      const big = said.what === 'goal';
      if (said.ours && e >= UMP.signal && e < UMP.flags) return show(big ? 'goalSignal' : 'behindSignal', Math.min(FRAMES[big ? 'goalSignal' : 'behindSignal'] - 1, Math.floor((e - UMP.signal) / 1.7)));
      if (e >= (said.ours ? UMP.flags : UMP.answer) && e < UMP.flagsTo) return timed(big ? 'flags' : 'oneFlag', ANIM.party);
    }
  }
  const anim = gaitOf(t, i, s, reads);
  return anim === 'idle' ? timed('idle', ANIM.breathe) : show(anim, loop(anim, beat * FRAMES[anim]));
}
