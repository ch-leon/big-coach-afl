// src/match/aussie/shape.ts — how two sides of twelve spread out (spec §4): where a man stands when the
// ball is somewhere else. With the ball: hold a spot, lead at the kicker, run past him for the handball
// or keep the wing wide. Without it: mind an opponent, tight where it hurts and loose where it does not,
// with one man free behind the ball.
//
// Nobody moves on the same tick as anybody else. Each man sees his opponent a moment late, stands a
// little further off or closer than the next one, and stays put until he is well out of place: all of it
// from who he is, and none of it from the dice.
import { TICK_S } from '../core/engine';
import { arrive, brake } from '../core/body';
import { dist, norm, type Vec } from '../core/vec';
import { AUSSIE } from './knobs';
import { CENTRE, attackDir, fromOwn, goalOf, halfWidthAt, keepIn, otherSide, upfield, type Side } from './ground';
import { bigTarget, goingLong, slowing } from './calls';
import { closest, opponentOf, space, ticks } from './jobs';
import { SPOTS } from './sheets';
import type { AussieState, Man } from './state';

const clamp = (v: number, least: number, most: number): number => Math.max(least, Math.min(most, v));

/** 0 to 1, the same for the same man all match. `what`: which of his habits. */
export const habit = (id: number, what: number): number => ((id * 617 + what * 389 + 211) % 997) / 997;

/** Off he goes, no harder than the distance asks: a step or two is a walk and a long way is a run. */
export function stroll(m: Man, to: Vec, most: number = AUSSIE.shape.run): void {
  const s = AUSSIE.shape;
  const d = dist(m.body.pos, to);
  if (d < 0.3) return brake(m.body, TICK_S);
  arrive(m.body, to, TICK_S, { maxSpeed: Math.min(m.body.maxSpeed * most, s.walk + Math.max(0, d - 1) * s.hurry) });
}
/** Stands where he is until his place has moved `give` metres from under him, then goes to it. */
export function keepPlace(m: Man, to: Vec, give: number, most?: number): void {
  if (!m.hold || dist(m.hold, to) > give) m.hold = { ...to };
  stroll(m, m.hold, most);
}
/** Where a man wants to be, how far that has to move before he does, and how hard he goes. */
export interface Place { to: Vec; give: number; most?: number }
const giveOf = (m: Man, ballOff: number): number => (ballOff < AUSSIE.shape.sagFrom ? 0.4 : AUSSIE.shape.fidget * (0.6 + 0.8 * habit(m.id, 1)));

/** Seconds later than the next man that he reads the play. A forward sent back brings a forward's idea of defending. */
export const readOf = (m: Man): number => AUSSIE.shape.read * (AUSSIE.stat.baseline - m.ratings.iq);

/** His spot on the board, with the whole side sliding toward the ball. A side with the ball deep in its own end keeps men up the ground to kick to. */
export function homeSpot(m: Man, ball: Vec, spot = m.spot): Vec {
  const s = SPOTS[spot]!;
  const c = AUSSIE.shape;
  const up = upfield(m.side, ball);
  const x = clamp(s.x + (up - 50) * c.follow, c.deepest + s.x * 0.3, 100 - c.deepest);
  if (s.position === 'wing') {
    // The wing keeps the ground wide: near the line, up ahead of the ball.
    const wide = keepIn(fromOwn(m.side, x + 4, 0), 1);
    return { x: wide.x, y: CENTRE.y - halfWidthAt(wide.x) + c.wide };
  }
  const y = s.y + (ball.y - CENTRE.y) * c.across + (habit(m.id, 2) - 0.5) * 4;
  return keepIn(fromOwn(m.side, x, y), 4);
}

const spotFor = (st: AussieState, m: Man, ball: Vec): Vec => {
  if (SPOTS[m.spot]!.position !== 'key-forward' || !goingLong(st, m.side)) return homeSpot(m, ball);
  // The one with the most on his man has the goal square to himself, and the other gives him the room.
  const [near, far] = SPOTS.flatMap((s, i) => (s.position === 'key-forward' ? [i] : [])) as [number, number];
  const him = bigTarget(st, m.side) === m;
  const at = homeSpot(m, ball, him ? far : near);
  return him ? keepIn({ x: at.x + attackDir(m.side) * AUSSIE.call.deep, y: at.y + (CENTRE.y - at.y) * 0.4 }, AUSSIE.shape.deepest) : at;
};

/** With the ball, and nothing better to do: his spot, a few steps off the nearest man on the side the ball would come. */
export function support(st: AussieState, m: Man, ball: Vec): Place {
  const s = AUSSIE.shape;
  const spot = spotFor(st, m, ball);
  const opp = closest(st, m.side, m.body.pos);
  const away = dist(opp.body.pos, m.body.pos) < s.slip * 2 ? norm({ x: spot.x - opp.body.pos.x, y: spot.y - opp.body.pos.y }) : { x: 0, y: 0 };
  m.job = SPOTS[m.spot]!.position === 'wing' ? 'wide' : 'hold';
  return { to: keepIn({ x: spot.x + away.x * s.slip, y: spot.y + away.y * s.slip }, 3), give: giveOf(m, dist(ball, m.body.pos)) };
}

/**
 * Goal side of his man. In front of goal, with the ball close enough to hurt, he is in his pocket. The
 * further the ball is from the two of them the further off he stands, folding in toward the corridor.
 */
export function guard(st: AussieState, m: Man, ball: Vec): Place {
  const s = AUSSIE.shape;
  const opp = opponentOf(st, m);
  // What he goes by is where the man was a moment ago.
  const late = 1 / Math.max(1, (s.lateLeast + (s.lateMost - s.lateLeast) * habit(m.id, 3) + readOf(m)) / TICK_S);
  m.seen = m.seen && dist(m.seen, opp.body.pos) < 12 ? { x: m.seen.x + (opp.body.pos.x - m.seen.x) * late, y: m.seen.y + (opp.body.pos.y - m.seen.y) * late } : { ...opp.body.pos };
  const own = goalOf(otherSide(m.side));
  const d = dist(ball, opp.body.pos);
  const danger = dist(own, opp.body.pos) < s.danger && dist(own, ball) < s.dangerBall;
  const far = clamp((d - s.sagFrom) / s.sagOver, 0, 1) * (danger ? s.dangerSag : 1);
  const back = norm({ x: own.x - m.seen.x, y: own.y - m.seen.y });
  const off = s.guardOff + (s.offMost * habit(m.id, 4) + s.sag) * far;
  let at = { x: m.seen.x + back.x * off, y: m.seen.y + back.y * off };
  at.y += (CENTRE.y - at.y) * s.fold * far;
  // A forward without the ball keeps half a mind on getting it back.
  if (SPOTS[m.spot]!.x > 60 && d > s.zoneFrom) {
    const spot = spotFor(st, m, ball);
    at = { x: at.x + (spot.x - at.x) * s.zone, y: at.y + (spot.y - at.y) * s.zone };
  }
  m.job = 'guard';
  // His man has gone: so has he.
  const sprint = opp.lead !== null || d < s.sagFrom || danger;
  return { to: keepIn(at, 1), give: sprint ? 0.4 : giveOf(m, d), most: sprint ? 1 : s.run };
}

/** One small defender a side leaves his man and minds the space behind the ball. The same one for a while, or the two of them would swap about. */
export function spareOf(st: AussieState, side: Side, ball: Vec): Man | null {
  const s = AUSSIE.shape;
  const was = st.spare[side];
  if (was && st.tick < was.until && SPOTS[st.men[was.man]!.spot]!.position === 'small-defender') return st.men[was.man]!;
  const far = (m: Man): number => dist(opponentOf(st, m).body.pos, ball);
  const [a, b] = st.men.filter((m) => m.side === side && SPOTS[m.spot]!.position === 'small-defender');
  if (!a || !b) return null;
  const man = far(b) > far(a) ? b : a;
  st.spare[side] = { man: man.id, until: st.tick + ticks(s.spareFor) };
  return man;
}
export function sweep(m: Man, ball: Vec): Place {
  const s = AUSSIE.shape;
  const own = goalOf(otherSide(m.side));
  const d = dist(own, ball);
  const off = clamp(d / 2, Math.min(s.spareLeast, d * 0.7), s.spareMost);
  const way = norm({ x: own.x - ball.x, y: own.y - ball.y });
  m.job = 'spare';
  return { to: keepIn({ x: ball.x + way.x * off, y: ball.y + way.y * off }, 2), give: giveOf(m, off) };
}

/** Extra back: in front of the tall forward a long one would go to, in the way of it. The man he used to play on has nobody to mind, and does the same at the other end. */
export function inFront(st: AussieState, m: Man, ball: Vec): Place {
  const own = goalOf(otherSide(m.side));
  const back = norm({ x: own.x - ball.x, y: own.y - ball.y });
  const line = (t: Man): number => Math.abs((t.body.pos.x - ball.x) * back.y - (t.body.pos.y - ball.y) * back.x) - t.ratings.aerial * 0.2;
  const [a, b] = st.men.filter((t) => t.side !== m.side && SPOTS[t.spot]!.position === 'key-forward') as [Man, Man];
  const tall = line(b) < line(a) ? b : a;
  const at = tall.lead?.to ?? tall.body.pos;
  const way = norm({ x: ball.x - at.x, y: ball.y - at.y });
  m.job = 'spare';
  return { to: keepIn({ x: at.x + way.x * AUSSIE.call.front, y: at.y + way.y * AUSSIE.call.front }, 2), give: 0.6, most: 1 };
}

/** He runs past the man with it, on the side with nobody in it, and on up the ground. */
export function runPast(st: AussieState, m: Man, carrier: Man): void {
  const s = AUSSIE.shape;
  const c = st.carry!;
  const d = attackDir(m.side);
  const gone = st.wrap ? 0 : (st.tick - c.since) * TICK_S;
  const on = clamp(-3 + gone * s.outletPace, -3, 5);
  const at = carrier.body.pos;
  m.job = 'outlet';
  m.hold = null;
  const to = keepIn({ x: at.x + d * on, y: at.y + c.side * s.outletOff }, 2);
  const far = dist(m.body.pos, to);
  arrive(m.body, to, TICK_S, { maxSpeed: m.body.maxSpeed * clamp(far / 4, 0.3, 1) });
}
/** Who that is: a runner or a small near enough to matter, and not somebody already up ahead. */
export function outletFor(st: AussieState, carrier: Man): { man: number | null; side: 1 | -1 } {
  const s = AUSSIE.shape;
  const at = carrier.body.pos;
  const room = (y: number): number => space(st, carrier.side, keepIn({ x: at.x + attackDir(carrier.side) * 3, y: at.y + y }, 1));
  const side = room(s.outletOff) >= room(-s.outletOff) ? 1 : -1;
  const to = { x: at.x - attackDir(carrier.side) * 3, y: at.y + side * s.outletOff };
  const slow = (m: Man): number => (['key-defender', 'key-forward', 'ruck'].includes(SPOTS[m.spot]!.position) ? 5 : 0);
  let best: Man | null = null;
  let least: number = s.outletFrom;
  for (const m of st.men) {
    if (m.side !== carrier.side || m === carrier || st.tick < m.stunned) continue;
    const d = dist(m.body.pos, to) + slow(m);
    if (d < least) {
      least = d;
      best = m;
    }
  }
  return { man: best?.id ?? null, side };
}

/**
 * A forward or a runner breaks for the ball (§4). He goes away from the man on him and into room, a runner
 * up the ground and a deep forward back at the kicker, for a second or two. Then he props, and works his way back.
 */
export function maybeLead(st: AussieState, m: Man, kicker: Man): void {
  const s = AUSSIE.shape;
  if (m.lead && st.tick >= m.lead.until) {
    m.lead = null;
    m.hold = null;
    m.leadAgain = st.tick + ticks(s.leadRest * (0.7 + 0.6 * habit(m.id, 5)));
  }
  if (m.lead || st.tick < m.leadAgain) return;
  const from = m.body.pos;
  const d = dist(from, kicker.body.pos);
  const up = upfield(m.side, from);
  if (d < s.leadFrom || d > s.leadTo || up < upfield(m.side, kicker.body.pos) - 8) return;
  const opp = closest(st, m.side, from);
  const at = norm({ x: kicker.body.pos.x - from.x, y: kicker.body.pos.y - from.y });
  const off = norm({ x: from.x - opp.body.pos.x, y: from.y - opp.body.pos.y });
  const on = attackDir(m.side);
  // Slow it down: short, and where he can be found.
  const length = s.leadLength - (slowing(st, m.side) ? AUSSIE.call.handy : 0);
  let best: Vec | null = null;
  let most = 0;
  // At him, or either way across him, or square of him.
  for (const [c, a] of [[1, 0], [0.75, 0.66], [0.75, -0.66], [0.2, 0.98], [0.2, -0.98], [-0.5, 0.87], [-0.5, -0.87]] as const) {
    const way = { x: at.x * c - at.y * a, y: at.y * c + at.x * a };
    const free = way.x * off.x + way.y * off.y;
    if (free < 0.1) continue;
    const to = { x: from.x + way.x * length, y: from.y + way.y * length };
    const kept = keepIn(to, 6);
    if (dist(kept, to) > 3) continue;
    const mates = Math.min(8, ...st.men.filter((x) => x.side === m.side && x !== m && x !== kicker).map((x) => dist(x.lead?.to ?? x.body.pos, to)));
    const worth = free + Math.min(8, space(st, m.side, to)) * 0.15 + mates * 0.12 + way.x * on * (up > 62 ? 0.1 : 0.7);
    if (worth > most) {
      most = worth;
      best = kept;
    }
  }
  if (!best) return;
  const long = s.leadLeast + (s.leadMost - s.leadLeast) * habit(m.id + st.tick, 6);
  m.lead = { to: best, until: st.tick + ticks(long) };
}
