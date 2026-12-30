// src/match/aussie/jobs.ts — who has what to do this tick (spec §4: "everyone has a job every tick").
// The few with something to do about the ball get it first: under a kick, at the foot of a pack, after a
// ball on the ground, at the man who has it. Everybody else is shape.ts, or restarts.ts when it is dead.
import { TICK_S } from '../core/engine';
import { arrive, brake, integrate, separate, type SteerOpts } from '../core/body';
import { dist, norm, type Vec } from '../core/vec';
import { AUSSIE } from './knobs';
import { attackDir, goalOf, inside, keepIn, otherSide, type Side } from './ground';
import { SPOTS } from './sheets';
import { extraBack, slowing } from './calls';
import { bootLine, moveWrap } from './carry';
import { fallIn, keepOff } from './restarts';
import { guard, keepPlace, inFront, maybeLead, outletFor, readOf, runPast, spareOf, support, sweep } from './shape';
import type { AussieState, Ball, Contest, Man, Pack } from './state';

type Flight = Extract<Ball, { kind: 'flight' }>;

export const ticks = (seconds: number): number => Math.max(1, Math.round(seconds / TICK_S));
export const isTall = (m: Man): boolean => ['key-defender', 'key-forward', 'ruck'].includes(SPOTS[m.spot]!.position);
export const opponentOf = (st: AussieState, m: Man): Man => st.men.find((o) => o.side !== m.side && o.spot === SPOTS[m.spot]!.opponent)!;

/** The nearest men to a point first; level distances go by ID, so the order never depends on the array. */
export function nearest(men: readonly Man[], to: Vec): Man[] {
  const off = new Map(men.map((m) => [m, dist(m.body.pos, to)]));
  return [...men].sort((a, b) => off.get(a)! - off.get(b)! || a.id - b.id);
}
/** The closest opponent to a point. */
export function closest(st: AussieState, side: Side, at: Vec): Man {
  let best: Man | null = null;
  let least = Infinity;
  for (const m of st.men) {
    if (m.side === side) continue;
    const dx = m.body.pos.x - at.x;
    const dy = m.body.pos.y - at.y;
    if (dx * dx + dy * dy >= least) continue;
    least = dx * dx + dy * dy;
    best = m;
  }
  return best!;
}
/** Metres to him. */
export const space = (st: AussieState, side: Side, at: Vec): number => dist(closest(st, side, at).body.pos, at);

/** Where the ball is on the ground now. */
export function ballSpot(st: AussieState): Vec {
  const b = st.ball;
  if (b.kind === 'held') return st.men[b.by]!.body.pos;
  if (b.kind === 'loose') return b.at;
  const u = Math.max(0, Math.min(1, (st.tick - b.t0) / b.ticks));
  return { x: b.from.x + (b.to.x - b.from.x) * u, y: b.from.y + (b.to.y - b.from.y) * u };
}

const go = (m: Man, to: Vec, pace: number, opts: SteerOpts = {}): void => {
  m.hold = null;
  arrive(m.body, to, TICK_S, { ...opts, maxSpeed: m.body.maxSpeed * pace });
};

/**
 * Who has what to do with a ball in the air, named once, as it is kicked. Up for it: the man it is for,
 * the man on him, and one more who can get there. At their feet, when there is going to be a contest: one
 * a side, one in front and one behind. Everybody else keeps off.
 */
export function packFor(st: AussieState, b: Flight): Pack {
  const p = AUSSIE.pack;
  const secs = b.ticks * TICK_S;
  const off = (m: Man): number => dist(m.body.pos, b.to);
  const gets = (m: Man): boolean => off(m) <= m.body.maxSpeed * Math.max(0, secs - 0.25 - (m.side === b.side ? 0 : AUSSIE.shape.react + readOf(m))) + 0.5;
  const men = nearest(st.men.filter((m) => m.id !== b.by && st.tick >= m.stunned - secs / TICK_S), b.to);
  const up: Man[] = [];
  if (b.target !== null) up.push(st.men[b.target]!, opponentOf(st, st.men[b.target]!));
  else for (const side of ['home', 'away'] as const) up.push(men.find((m) => m.side === side)!);
  const them = up.find((m) => m.side !== b.side)!;
  // His own man is beaten to it: the next one across has to come. Otherwise it is whoever has a run at it, the spare man first.
  const rest = men.filter((m) => !up.includes(m) && gets(m) && (gets(them) || m.side !== b.side));
  const eager = (m: Man): number => off(m) - (st.spare[m.side]?.man === m.id || extraBack(st, m.side) === m.id ? 6 : 0) - (isTall(m) ? 3 : 0);
  const [extra] = rest.sort((a, z) => eager(a) - eager(z) || a.id - z.id);
  if (extra && up.length < p.up) up.push(extra);
  const crumbs: Pack['crumbs'] = [];
  if (up.some((m) => m.side === 'home' && gets(m)) && up.some((m) => m.side === 'away' && gets(m))) {
    const small = (m: Man): number => off(m) + (isTall(m) ? 7 : 0);
    for (const side of ['home', 'away'] as const) {
      const [m] = men.filter((x) => x.side === side && !up.includes(x) && off(x) < x.body.maxSpeed * secs + 3).sort((a, z) => small(a) - small(z) || a.id - z.id);
      if (m) crumbs.push({ man: m.id, front: true });
    }
    if (crumbs.length === 2) {
      const spot = feet(b, true);
      const [a, z] = crumbs.map((c) => dist(st.men[c.man]!.body.pos, spot)) as [number, number];
      crumbs[a <= z ? 1 : 0]!.front = false;
    }
  }
  return { t0: b.t0, up: up.map((m) => m.id), crumbs };
}
/** The foot of the pack: in front is the side the ball is coming from. */
function feet(b: Flight, front: boolean, further = 1): Vec {
  const back = norm({ x: b.from.x - b.to.x, y: b.from.y - b.to.y });
  const off = (front ? AUSSIE.pack.front : -AUSSIE.pack.back) * further;
  return keepIn({ x: b.to.x + back.x * off, y: b.to.y + back.y * off }, 1);
}

/** Men going up for one run to their places in it and get there as the ball does: the man taking it on the drop, the other a step off, the rest round them. */
function commit(st: AussieState, c: Contest): void {
  const left = Math.max(1, c.lands - st.tick) * TICK_S;
  const first = c.winner ?? c.loser!;
  c.men.forEach((id, i) => {
    const m = st.men[id]!;
    m.job = 'up';
    m.hold = null;
    const off = c.kind === 'ruck' ? 0.45 : id === first ? 0 : id === c.loser || id === c.winner ? 0.7 : 1.7 + i * 0.1;
    let way = c.kind === 'ruck' ? { x: -attackDir(m.side), y: 0 } : norm({ x: m.body.pos.x - c.at.x, y: m.body.pos.y - c.at.y });
    // The third man comes in from the side of it, not behind the other two.
    if (c.kind === 'mark' && id !== first && id !== c.loser && id !== c.winner && st.ball.kind === 'flight') {
      const line = norm({ x: st.ball.from.x - c.at.x, y: st.ball.from.y - c.at.y });
      const side = way.x * -line.y + way.y * line.x >= 0 ? 1 : -1;
      way = { x: -line.y * side, y: line.x * side };
    }
    const to = { x: c.at.x + way.x * off, y: c.at.y + way.y * off };
    const d = dist(m.body.pos, to);
    // He may stretch out a little past his best to be there on time.
    if (st.tick < m.stunned) brake(m.body, TICK_S);
    else arrive(m.body, to, TICK_S, { through: d > 1.2, maxSpeed: Math.min(m.body.maxSpeed * 1.1, Math.max(0.8, (d / left) * 1.15)) });
  });
}

/** The whistle has gone: the scorer's mates come to him, and everybody else pulls up and then goes where he is wanted next. */
function deadBall(st: AussieState): void {
  const s = AUSSIE.shape;
  const since = st.tick - st.phase.start;
  const party = st.men.find((m) => m.act?.kind === 'cheer');
  for (const m of st.men) {
    m.job = 'set';
    const star = m.act?.kind === 'mob' && m.act.with !== null ? st.men[m.act.with]! : null;
    if (star) {
      const d = dist(m.body.pos, star.body.pos);
      if (d > 1.3) go(m, star.body.pos, AUSSIE.shape.run);
      else brake(m.body, TICK_S);
    } else if (party && m.side !== party.side && st.tick >= m.stunned && dist(m.body.pos, party.body.pos) < AUSSIE.passage.clearOf) {
      // Not his party. He turns his back on it.
      const way = norm({ x: m.body.pos.x - party.body.pos.x + 0.01, y: m.body.pos.y - party.body.pos.y });
      go(m, keepIn({ x: party.body.pos.x + way.x * (AUSSIE.passage.clearOf + 1.5), y: party.body.pos.y + way.y * (AUSSIE.passage.clearOf + 1.5) }, 0.5), s.jog);
    } else if (m.act?.kind === 'cheer' && since < 30) go(m, keepIn({ x: m.body.pos.x + m.body.heading.x * 4, y: m.body.pos.y + m.body.heading.y * 4 }, 4), 0.5);
    else if (since < 10 + (m.id * 5) % 14 || m.act?.kind === 'cheer' || m.act?.kind === 'gutted' || st.tick < m.stunned) brake(m.body, TICK_S);
    else fallIn(st, m);
  }
}

/** Under a kick, or at the feet of the men who are. */
function underIt(st: AussieState, b: Flight, busy: Set<number>): void {
  const s = AUSSIE.shape;
  const p = AUSSIE.pack;
  if (st.pack?.t0 !== b.t0) st.pack = packFor(st, b);
  const left = Math.max(1, b.t0 + b.ticks - st.tick) * TICK_S;
  // Until he reads the kick a defender is still minding his man.
  const read = (m: Man): boolean => m.side === b.side || st.tick - b.t0 >= ticks(s.react + readOf(m));
  for (const id of st.pack.up) {
    const m = st.men[id]!;
    if (busy.has(id) || !read(m)) continue;
    busy.add(id);
    m.job = 'up';
    m.lead = null;
    if (st.tick < m.stunned) {
      brake(m.body, TICK_S);
      continue;
    }
    // Once it is settled who is going up, a man who is too late for it pulls up short.
    const to = st.contest ? keepOff(b.to, b.to, 2.4, m) : b.to;
    const d = dist(m.body.pos, to);
    const need = d / Math.max(0.2, left) / m.body.maxSpeed;
    const meant = id === b.target;
    // The man it was kicked to runs onto it. The others come so as to have a run at it, and pull up under the drop.
    go(m, to, meant ? Math.min(1, need + 0.03) : Math.max(s.jog, Math.min(1, need * 1.15)), { through: meant || d > 2.5 });
  }
  for (const c of st.pack.crumbs) {
    const m = st.men[c.man]!;
    if (busy.has(c.man) || !read(m) || st.tick < m.stunned) continue;
    busy.add(c.man);
    m.job = 'crumb';
    m.lead = null;
    // He waits a few steps out, and is on his way in before it gets to their hands.
    const wait = left > p.early + 0.3;
    const to = feet(b, c.front, wait ? 1.9 : 1);
    const d = dist(m.body.pos, to);
    go(m, to, wait ? Math.max(0.3, Math.min(1, d / Math.max(0.3, left - p.early) / m.body.maxSpeed)) : 0.9);
  }
}

/** Flat out at a ball on the ground. When he is going to run past it he props and comes back round, a good deal harder than he can start. */
function hunt(m: Man, at: Vec): void {
  const b = m.body;
  const x = at.x - b.pos.x;
  const y = at.y - b.pos.y;
  const d = Math.max(0.01, Math.sqrt(x * x + y * y));
  const wide = Math.abs(b.vel.x * y - b.vel.y * x) / d;
  const on = (b.vel.x * x + b.vel.y * y) / d;
  // How far to the side of it he would go by if he kept running like this.
  const miss = on > 0 ? (wide * d) / Math.max(on, wide, 0.5) : wide > 1 || on < -1 ? d : 0;
  if (miss < 0.6) return go(m, at, 1, { through: d > 1.5 });
  const { accel } = b;
  b.accel = accel * AUSSIE.loose.prop;
  go(m, at, Math.max(0.15, Math.min(1, Math.sqrt(accel * d) / b.maxSpeed)) * 0.6);
  b.accel = accel;
}

/** After a ball on the ground: the nearest of each side goes in. A second man right there with him waits a step or two off, on his own side of it, for what comes out. */
function afterIt(st: AussieState, at: Vec, busy: Set<number>): void {
  for (const side of ['home', 'away'] as const) {
    const [a, b] = nearest(st.men.filter((m) => m.side === side && st.tick >= m.stunned && !busy.has(m.id)), at);
    if (!a) continue;
    const second = b && dist(b.body.pos, at) - dist(a.body.pos, at) < AUSSIE.pack.second && dist(b.body.pos, at) < 6;
    for (const m of second ? [a, b] : [a]) {
      busy.add(m.id);
      m.job = 'chase';
      m.lead = null;
      if (m === a) {
        hunt(m, at);
        continue;
      }
      const own = goalOf(otherSide(side));
      const way = norm({ x: own.x - at.x, y: own.y - at.y });
      go(m, keepIn({ x: at.x + way.x * AUSSIE.pack.ring, y: at.y + way.y * AUSSIE.pack.ring }, 0.5), 1);
    }
  }
}

/** The man on the mark stands it: between the kicker and the goals, `stand` metres off, a step to the side so the goals can be seen past him. */
function standTheMark(st: AussieState, carrier: Man, busy: Set<number>): void {
  // The same man from start to finish, however far the kicker walks back.
  const standing = st.men.find((m) => m.side !== carrier.side && st.tick >= m.stunned && (m.job === 'mark' || (m.act?.kind === 'on-mark' && m.act.with === carrier.id)));
  const m = standing ?? nearest(st.men.filter((o) => o.side !== carrier.side && st.tick >= o.stunned), carrier.body.pos)[0];
  if (!m) return;
  busy.add(m.id);
  m.job = 'mark';
  const from = st.carry!.setShot?.mark ?? carrier.body.pos;
  const g = norm({ x: goalOf(carrier.side).x - from.x, y: goalOf(carrier.side).y - from.y });
  const off = st.phase.kind === 'kick-in' ? AUSSIE.kickIn.stand : AUSSIE.mark.stand;
  const spot = keepIn({ x: from.x + g.x * off - g.y * 0.8, y: from.y + g.y * off + g.x * 0.8 }, 1);
  go(m, spot, AUSSIE.shape.run);
  if (dist(m.body.pos, spot) >= 0.8) return;
  m.body.heading = norm({ x: carrier.body.pos.x - m.body.pos.x, y: carrier.body.pos.y - m.body.pos.y });
  if (m.act?.kind !== 'on-mark') m.act = { kind: 'on-mark', from: st.tick, hit: st.tick + 4, until: st.tick + 4, with: carrier.id };
  else m.act.until = st.tick + 3;
}

/** `pressOff` metres off a man going `h` or kicking that way, on whichever side of him the other one already is. */
function beside(carrier: Man, m: Man, at: Vec, h: Vec): Vec {
  const x = m.body.pos.x - carrier.body.pos.x;
  const y = m.body.pos.y - carrier.body.pos.y;
  const side = x * -h.y + y * h.x >= 0 ? 1 : -1;
  const on = Math.max(-0.8, Math.min(0.2, x * h.x + y * h.y));
  const off = AUSSIE.shape.pressOff;
  return keepIn({ x: at.x - h.y * side * off + h.x * on, y: at.y + h.x * side * off + h.y * on }, 0.5);
}

/** The closest man goes at whoever has it. The next one gets between him and the goals and waits for him. */
function close(st: AussieState, carrier: Man, busy: Set<number>): void {
  const s = AUSSIE.shape;
  const [first, next] = nearest(st.men.filter((m) => m.side !== carrier.side && st.tick >= m.stunned && !busy.has(m.id) && dist(m.body.pos, carrier.body.pos) < 30), carrier.body.pos);
  if (first && !st.wrap) {
    busy.add(first.id);
    first.job = 'press';
    const c = st.carry!;
    const at = { x: carrier.body.pos.x + carrier.body.vel.x * 0.25, y: carrier.body.pos.y + carrier.body.vel.y * 0.25 };
    const going = st.lunge?.tackler === first.id;
    const soon = c.windup && c.windup.release - st.tick <= ticks(AUSSIE.tackle.notice);
    if (going || (st.tick >= c.safe - ticks(AUSSIE.tackle.notice) - 3 && !soon)) go(first, at, 1, { through: true });
    // He cannot have him yet, or he is too late to stop the kick: up beside him, never in front of his boot.
    else go(first, beside(carrier, first, at, c.windup ? bootLine(st, carrier, c.windup) : carrier.body.heading), 1);
  }
  if (next && dist(next.body.pos, carrier.body.pos) < s.coverOff * 2) {
    const own = goalOf(carrier.side);
    const way = norm({ x: own.x - carrier.body.pos.x, y: own.y - carrier.body.pos.y });
    busy.add(next.id);
    next.job = 'cover';
    keepPlace(next, keepIn({ x: carrier.body.pos.x + way.x * s.coverOff, y: carrier.body.pos.y + way.y * s.coverOff }, 1.5), 0.6);
  }
}

/** The most forward spots first. */
function byDepth(st: AussieState): Man[] {
  const out: Man[] = [];
  for (let spot = SPOTS.length - 1; spot >= 0; spot--) for (const m of st.men) if (m.spot === spot) out.push(m);
  return out;
}

/** Where a man may stand while somebody lines one up: `to`, or beside the lane from the kicker to the goals, on the side he is on already so that nobody runs across it. */
function offTheLine(st: AussieState, kicker: Man, m: Man, to: Vec): Vec {
  const s = st.carry!.setShot!;
  const goal = goalOf(kicker.side);
  const way = norm({ x: goal.x - s.back.x, y: goal.y - s.back.y });
  const on = (p: Vec): number => (p.x - s.back.x) * way.x + (p.y - s.back.y) * way.y;
  const off = (p: Vec): number => (p.x - s.back.x) * -way.y + (p.y - s.back.y) * way.x;
  const { lane } = AUSSIE.shot;
  const [here, wide] = [on(m.body.pos), off(m.body.pos)];
  const abreast = here > -2;
  if (on(to) < -2 && !abreast) return to;
  const side = (abreast ? wide : off(to)) >= 0 ? 1 : -1;
  if (on(to) >= -2 && off(to) * side >= lane) return to;
  const up = Math.max(on(to) < -2 || Math.abs(wide) < lane - 0.5 ? here : on(to), 3);
  return keepIn({ x: s.back.x + way.x * up - way.y * lane * side, y: s.back.y + way.y * up + way.x * lane * side }, 1.2);
}

/** Everybody but the man with the ball. */
export function moveOthers(st: AussieState): void {
  const s = AUSSIE.shape;
  const ball = ballSpot(st);
  const b = st.ball;
  const carrier = b.kind === 'held' ? st.men[b.by]! : null;
  const phase = st.phase.kind;
  if (phase === 'dead') return deadBall(st);
  if (phase === 'reset' || phase === 'throw-in' || ((phase === 'kick-in' || phase === 'free') && !carrier)) {
    for (const m of st.men) if (!st.contest?.men.includes(m.id)) {
      m.job = 'set';
      fallIn(st, m);
    }
    if (st.contest) commit(st, st.contest);
    return;
  }

  const busy = new Set<number>(carrier ? [carrier.id] : []);
  if (carrier) carrier.job = 'ball';
  if (st.contest) {
    for (const id of st.contest.men) busy.add(id);
    commit(st, st.contest);
  }
  if (st.wrap) {
    busy.add(st.wrap.tackler);
    moveWrap(st);
  }
  /** Where there is a contest for it, and nobody without a part in it may be. */
  let scrum: Vec | null = null;
  if (b.kind === 'flight' && (b.what === 'kick' || b.what === 'shot')) {
    underIt(st, b, busy);
    scrum = b.to;
  } else if (b.kind === 'loose' || (b.kind === 'flight' && (b.what === 'spill' || b.what === 'tap'))) {
    scrum = b.kind === 'loose' ? b.at : b.to;
    if (b.kind === 'flight' && b.what === 'tap' && b.target !== null) {
      busy.add(b.target);
      go(st.men[b.target]!, b.to, s.run);
    }
    afterIt(st, scrum, busy);
  } else if (b.kind === 'flight' && b.target !== null) {
    // A handball: the receiver holds his line to meet it.
    busy.add(b.target);
    st.men[b.target]!.job = 'ball';
    go(st.men[b.target]!, b.to, s.run);
  }
  if (st.wrap) scrum = ball;

  if (carrier) {
    const c = st.carry!;
    if (c.protectedMark) standTheMark(st, carrier, busy);
    else close(st, carrier, busy);
    if (!c.setShot) {
      const mate = c.outlet === null ? null : st.men[c.outlet]!;
      if (!mate || busy.has(mate.id) || st.tick < mate.stunned || dist(mate.body.pos, carrier.body.pos) > s.outletFrom * 1.3) {
        const o = outletFor(st, carrier);
        c.outlet = o.man;
        c.side = o.side;
      }
      if (c.outlet !== null) {
        busy.add(c.outlet);
        st.men[c.outlet]!.lead = null;
        runPast(st, st.men[c.outlet]!, carrier);
      }
    }
  }

  const attacking = st.possession;
  const spare = attacking && spareOf(st, otherSide(attacking), ball);
  let leading = st.men.filter((m) => m.lead && m.side === attacking && !busy.has(m.id)).length;
  // Somebody to kick to: whoever has it now, or is about to with nobody near him.
  const kicker = carrier ?? (b.kind === 'flight' && b.what === 'kick' && b.side === attacking && b.target !== null && st.contest?.contested === false ? st.men[b.target]! : null);
  // The most forward spot gets first go at a lead.
  for (const m of byDepth(st)) {
    if (busy.has(m.id)) continue;
    if (st.tick < m.stunned) {
      brake(m.body, TICK_S);
      continue;
    }
    let place;
    if (m.id === extraBack(st, m.side)) {
      m.lead = null;
      place = inFront(st, m, ball);
    } else if (m.side === attacking && slowing(st, m.side) && SPOTS[m.spot]!.x <= AUSSIE.call.home) {
      m.lead = null;
      place = guard(st, m, ball);
    } else if (m.side === attacking) {
      if (kicker && m !== kicker && !st.carry?.setShot && (m.lead || leading < s.leaders)) {
        const on = m.lead !== null;
        maybeLead(st, m, kicker);
        leading += Number(m.lead !== null) - Number(on);
      } else if (!kicker) m.lead = null;
      if (st.carry?.setShot) m.lead = null;
      if (m.lead) {
        m.job = 'lead';
        go(m, m.lead.to, 1, { through: true });
        if (dist(m.body.pos, m.lead.to) < 1.5) m.lead.until = st.tick;
        continue;
      }
      place = support(st, m, ball);
    } else {
      m.lead = null;
      place = opponentOf(st, m).id === extraBack(st, otherSide(m.side)) ? inFront(st, m, ball) : m === spare ? sweep(m, ball) : guard(st, m, ball);
    }
    if (carrier && st.carry?.setShot) {
      const to = offTheLine(st, carrier, m, place.to);
      if (to !== place.to) {
        // Out of it well before he has walked back.
        go(m, to, s.jog);
        continue;
      }
    }
    // Caught up in it with nothing to do there: out, and quickly.
    if (scrum && dist(m.body.pos, scrum) < AUSSIE.pack.room) {
      go(m, keepOff(m.body.pos, scrum, AUSSIE.pack.clear, m), s.jog);
      continue;
    }
    // Nobody without a part in it stands in the middle of it.
    keepPlace(m, scrum ? keepOff(place.to, scrum, AUSSIE.pack.clear, m) : place.to, place.give, place.most);
  }
}

/** Men who are not in something together keep out of each other's way: they lean off, a little each tick, and nobody is moved. */
function elbowRoom(st: AussieState): void {
  const s = AUSSIE.shape;
  const carrier = st.ball.kind === 'held' && !st.wrap ? st.men[st.ball.by]! : null;
  const close = new Set<number>(st.contest?.men);
  for (const l of [st.wrap, st.lunge]) if (l) close.add(l.carrier).add(l.tackler);
  const men = st.men;
  for (let i = 0; i < men.length; i++) for (let j = i + 1; j < men.length; j++) {
    const a = men[i]!;
    const b = men[j]!;
    const x = b.body.pos.x - a.body.pos.x;
    const y = b.body.pos.y - a.body.pos.y;
    const mates = carrier !== null && (a === carrier || b === carrier) && a.side === b.side;
    const want = mates ? s.berth : s.elbow;
    if (x * x + y * y >= want * want || (close.has(a.id) && close.has(b.id)) || (a.job === 'chase' && b.job === 'chase')) continue;
    // The one tackling him has to get there.
    if ((a.job === 'press' && b === carrier) || (b.job === 'press' && a === carrier)) continue;
    const d = Math.max(0.05, Math.sqrt(x * x + y * y));
    const by = s.shove * Math.min(1, (want - d) / 0.6);
    for (const [m, way] of [[a, -1], [b, 1]] as const) {
      if (m === carrier || st.tick < m.stunned || close.has(m.id)) continue;
      m.body.vel = { x: m.body.vel.x + (way * by * x) / d, y: m.body.vel.y + (way * by * y) / d };
    }
  }
}

export function settle(st: AussieState): void {
  if (st.phase.kind === 'play') elbowRoom(st);
  for (const m of st.men) {
    const v = Math.sqrt(m.body.vel.x * m.body.vel.x + m.body.vel.y * m.body.vel.y);
    m.runUp = Math.max(v, m.runUp * 0.93);
    integrate(m.body, TICK_S);
  }
  separate(st.men.map((m) => m.body));
  for (const m of st.men) if (!inside(m.body.pos)) m.body.pos = keepIn(m.body.pos, 0.05);
}
