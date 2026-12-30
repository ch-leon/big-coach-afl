// src/match/aussie/carry.ts — the man with the ball: what he does with it (§5.1), the wind-up before
// it leaves him, going back for a set shot (§5.6) and being tackled (§5.4).
import { TICK_S } from '../core/engine';
import { arrive, brake } from '../core/body';
import { dist, norm, type Vec } from '../core/vec';
import { AUSSIE } from './knobs';
import { ARC, CENTRE, HALF_GOAL, HALF_MOUTH, attackDir, goalOf, keepIn, otherSide, upfield, type Side } from './ground';
import { act, anyWay, between, kickShape, launch, roll, say, secondsOf, spill, type Flight } from './ball';
import { getsItAway, handballReaches, kickOnTarget, markTable, shotChance, type ShotKind } from './contests';
import { bigTarget, countEntry, goingLong, slowing } from './calls';
import { closest, nearest, opponentOf, space, ticks } from './jobs';
import { SPOTS } from './sheets';
import type { AussieState, Carry, Man, Windup } from './state';

const shotPoints = (chance: number): number => (chance / 100) * 6 + (1 - chance / 100) * (AUSSIE.shot.behind / 100);
/** Back `metres` from a mark, on the line from the goals. */
function backFrom(m: Man, mark: Vec, metres: number): Vec {
  const goal = goalOf(m.side);
  const away = norm({ x: mark.x - goal.x, y: mark.y - goal.y });
  return keepIn({ x: mark.x + away.x * metres, y: mark.y + away.y * metres }, 0.6);
}
/** From where he would be kicking it. */
function setShotWorth(m: Man): number {
  const from = backFrom(m, m.body.pos, AUSSIE.shot.short);
  return dist(from, goalOf(m.side)) > AUSSIE.shot.most ? 0 : shotPoints(shotChance(from, m.side, m.ratings.kicking, 'set'));
}

/** He means to be rid of it on tick `due`, so he has to make up his mind before that. */
function decideBy(st: AussieState, carry: Carry, seconds: number): void {
  carry.due = st.tick + ticks(seconds);
  carry.decideAt = Math.max(st.tick + 1, carry.due - ticks(AUSSIE.wind.kick));
}

/** The ball is his. `hard`: he won it with a man on him, and has a moment before he can be tackled. */
export function take(st: AussieState, m: Man, how: 'mark' | 'gather' | 'handball' | 'kick-in' | 'free', hard = false): void {
  const c = AUSSIE.choose;
  const won = st.possession !== m.side;
  st.ball = { kind: 'held', by: m.id };
  st.possession = m.side;
  st.contest = null;
  if (how !== 'handball' || st.chain?.side !== m.side) st.chain = null;
  m.lead = null;
  m.stunned = 0;
  if (won) st.reboundFor = upfield(m.side, m.body.pos) < 38 ? m.side : null;
  const clear = space(st, m.side, m.body.pos);
  const carry: Carry = (st.carry = {
    since: st.tick, from: { ...m.body.pos }, decideAt: 0, due: 0, protectedMark: how === 'mark' || how === 'kick-in' || how === 'free', setShot: null, windup: null, bounced: 0,
    safe: st.tick + ticks(AUSSIE.tackle.prior + (hard ? AUSSIE.tackle.safe : 0)), outlet: null, side: 1,
  });
  if (how === 'kick-in') return decideBy(st, carry, AUSSIE.kickIn.look);
  if (how !== 'mark' && how !== 'free') return decideBy(st, carry, clear < c.pressureAt ? c.rushed : c.think);
  const mk = AUSSIE.mark;
  if (setShotWorth(m) >= AUSSIE.shot.setWorth) return lineUp(st, m, carry);
  decideBy(st, carry, clear > mk.playOnClear && !slowing(st, m.side) ? mk.playOn : mk.setBack);
}

/** Back from the mark on the line from the goals, a look at them, and in. */
function lineUp(st: AussieState, m: Man, carry: Carry): void {
  const s = AUSSIE.shot;
  const mark = { ...m.body.pos };
  const sight = st.tick + ticks(s.walk);
  const run = sight + ticks(s.sight);
  const leaves = run + ticks(s.runIn);
  const kick = backFrom(m, mark, s.short);
  const chance = shotChance(kick, m.side, m.ratings.kicking, 'set');
  carry.setShot = { start: st.tick, mark, back: backFrom(m, mark, s.back), kick, sight, run, leaves, chance };
  carry.decideAt = carry.due = leaves;
  say(st, 'set-shot', m, mark, { metres: dist(kick, goalOf(m.side)), chance });
}
function stepSetShot(st: AussieState, m: Man, carry: Carry): void {
  const s = carry.setShot!;
  const goal = goalOf(m.side);
  const b = m.body;
  if (st.tick >= s.leaves) return shoot(st, m, 'set');
  if (st.tick < s.sight) {
    if (m.act?.kind !== 'set-walk' && st.tick - s.start >= 8) act(st, m, 'set-walk', s.sight, { until: s.sight });
    if (st.tick - s.start >= 8) arrive(b, s.back, TICK_S, { maxSpeed: Math.max(1.2, dist(b.pos, s.back) / Math.max(0.2, (s.sight - st.tick) * TICK_S)) });
    else brake(b, TICK_S);
  } else if (st.tick < s.run) {
    if (m.act?.kind !== 'set-sight') act(st, m, 'set-sight', s.run, { until: s.run });
    brake(b, TICK_S);
    b.heading = norm({ x: goal.x - b.pos.x, y: goal.y - b.pos.y });
  } else {
    const wind = s.leaves - ticks(AUSSIE.wind.kick);
    if (m.act?.kind === 'set-sight') act(st, m, 'set-run', wind, { until: wind });
    if (st.tick === wind) act(st, m, 'kick', s.leaves);
    // Building up, so he is at the spot as he kicks it.
    const left = Math.max(1, s.leaves - st.tick) * TICK_S;
    arrive(b, s.kick, TICK_S, { through: true, maxSpeed: Math.min(b.maxSpeed * 0.8, dist(b.pos, s.kick) / left) });
  }
}

/** What having the ball here is worth to a side, in points. */
function worthAt(side: Side, at: Vec): number {
  const c = AUSSIE.choose;
  const u = Math.max(0, Math.min(1, upfield(side, at) / 100));
  // The pockets are worth less than the corridor.
  const wide = Math.abs(at.y - CENTRE.y) / 38;
  return c.worthBack + (c.worthFront - c.worthBack) * u * u * (1 - 0.35 * wide * u);
}

/** Where a kick to him should come down: on his line, as far as he runs while it hangs. */
function meet(from: Vec, m: Man): { at: Vec; seconds: number } {
  let at = m.body.pos;
  let seconds = 0;
  for (let i = 0; i < 3; i++) {
    seconds = secondsOf(dist(from, at));
    at = keepIn({ x: m.body.pos.x + m.body.vel.x * seconds, y: m.body.pos.y + m.body.vel.y * seconds }, 2.5);
  }
  return { at, seconds };
}
/** How far short of the drop the best-placed opponent will be, once he has read the kick. */
function gapAt(st: AussieState, side: Side, at: Vec, seconds: number): number {
  let least = Infinity;
  for (const o of st.men) if (o.side !== side) least = Math.min(least, dist(o.body.pos, at) - o.body.maxSpeed * Math.max(0, seconds - AUSSIE.shape.react));
  return least;
}

/** The first time a side gets it well away from a bounce or a throw-in. */
function getsItClear(st: AussieState, m: Man, far: number): void {
  if (!st.tight || dist(st.tight, m.body.pos) < far) return;
  st.tight = null;
  say(st, 'clearance', m, m.body.pos);
}
/** Which way the ball is about to leave him. */
export const bootLine = (st: AussieState, m: Man, w: Windup): Vec => {
  const to = w.at ?? (w.target === null ? goalOf(m.side) : st.men[w.target]!.body.pos);
  return norm({ x: to.x - m.body.pos.x, y: to.y - m.body.pos.y });
};
/** An opponent stands where the boot is about to go, or will `soon` seconds from now. */
function blocked(st: AussieState, m: Man, to: Vec, soon = 0): boolean {
  const c = AUSSIE.choose;
  const from = m.body.pos;
  const way = norm({ x: to.x - from.x, y: to.y - from.y });
  return st.men.some((o) => {
    if (o.side === m.side) return false;
    const there = (t: number): boolean => {
      const x = o.body.pos.x - from.x + (o.body.vel.x - m.body.vel.x) * t;
      const y = o.body.pos.y - from.y + (o.body.vel.y - m.body.vel.y) * t;
      const on = x * way.x + y * way.y;
      return on > 0 && on < c.bootClear && Math.abs(x * way.y - y * way.x) < c.bootWide;
    };
    return there(0) || (soon > 0 && (there(soon / 2) || there(soon)));
  });
}

/** How well he kicks it to a man. Kicking in, or told to slow it down and with a mark in his hands, he takes his time over it. */
const footOf = (st: AussieState, m: Man): number => m.ratings.delivery + (st.phase.kind === 'kick-in' ? AUSSIE.kickIn.steady : slowing(st, m.side) && st.carry?.protectedMark ? AUSSIE.call.steady : 0);
function kickTo(st: AussieState, m: Man, target: Man, pressured: boolean, place: Vec | null = null): void {
  const k = AUSSIE.kick;
  const from = { ...m.body.pos };
  const at = place ?? meet(from, target).at;
  const metres = dist(from, at);
  const onTarget = roll(st, kickOnTarget(metres, footOf(st, m), pressured));
  let to = at;
  // Off the side of his boot, but never through the man beside him.
  for (let tries = 0; !onTarget && (to === at || (tries < 4 && blocked(st, m, to))); tries++) {
    const w = anyWay(st);
    const by = between(st, k.missLeast, k.missMost);
    to = { x: at.x + w.x * by, y: at.y + w.y * by };
  }
  const shape = kickShape(dist(from, to));
  const forward = upfield(m.side, at) - upfield(m.side, from);
  const across = Math.abs(at.y - from.y) >= k.switchAcross && forward <= k.switchGain;
  const goal = goalOf(m.side);
  st.fedBy = { man: m.id, until: st.tick + shape.ticks + ticks(AUSSIE.choose.giveBack) };
  getsItClear(st, m, 0);
  const inside50 = dist(from, goal) > ARC && dist(at, goal) <= ARC;
  say(st, 'kick', m, from, { other: target.id, toSpot: target.spot, metres, across, inside50 });
  if (inside50) countEntry(st, m.side);
  launch(st, { what: 'kick', from, to, ...shape, lift0: 0.5, lift1: 2.4, by: m.id, side: m.side, target: target.id, onTarget, metres: dist(from, to), result: null, led: target.lead !== null });
}

function handballTo(st: AussieState, m: Man, target: Man, pressured: boolean, inTackle = false): void {
  const h = AUSSIE.handball;
  const from = { ...m.body.pos };
  const metres = dist(from, target.body.pos);
  const t = metres / h.speed;
  const at = keepIn({ x: target.body.pos.x + target.body.vel.x * t, y: target.body.pos.y + target.body.vel.y * t }, 2);
  const good = roll(st, handballReaches(metres, m.ratings.handling, pressured));
  st.fedBy = { man: m.id, until: st.tick + ticks(AUSSIE.choose.giveBack) };
  if (!st.chain || upfield(m.side, from) - upfield(m.side, st.chain.from) >= AUSSIE.choose.chainGain) st.chain = { side: m.side, from, n: 0 };
  st.chain.n++;
  getsItClear(st, m, 10);
  say(st, 'handball', m, from, { other: target.id, metres, away: inTackle });
  let to = at;
  if (!good) {
    const w = anyWay(st);
    to = { x: at.x + w.x * 2.5, y: at.y + w.y * 2.5 };
  }
  const air = ticks(Math.max(0.2, dist(from, to) / h.speed));
  launch(st, { what: 'handball', from, to, ticks: air, peak: 0.6, lift0: 1.1, lift1: 1.1, by: m.id, side: m.side, target: target.id, onTarget: good, metres, result: null });
  if (good) act(st, target, 'receive', st.tick + air);
}

function shoot(st: AussieState, m: Man, kind: ShotKind): void {
  const s = AUSSIE.shot;
  const from = { ...m.body.pos };
  const goal = goalOf(m.side);
  const metres = dist(from, goal);
  const chance = st.carry?.setShot?.chance ?? shotChance(from, m.side, m.ratings.kicking, kind);
  const result: Flight['result'] = roll(st, chance) ? 'goal' : roll(st, s.behind) ? 'behind' : roll(st, 50) ? 'short' : 'wide';
  const hand = roll(st, 50) ? 1 : -1;
  const past = attackDir(m.side) * 4;
  // Aimed at a point on the goal line and carried on past it, so exitOf finds the crossing the result needs.
  const cross = (off: number): Vec => {
    const line = { x: goal.x, y: goal.y + off * hand };
    const k = (line.x + past - from.x) / (line.x - from.x);
    return { x: from.x + (line.x - from.x) * k, y: from.y + (line.y - from.y) * k };
  };
  let to: Vec;
  if (result === 'goal') to = cross(between(st, 0, HALF_GOAL - 0.4));
  else if (result === 'behind') to = cross(between(st, HALF_GOAL + 0.3, HALF_MOUTH - 0.4));
  else if (result === 'wide') to = cross(between(st, HALF_MOUTH + 0.5, HALF_MOUTH + 4));
  else {
    const back = norm({ x: from.x - goal.x, y: from.y - goal.y });
    const by = Math.min(metres * 0.5, between(st, 4, 8));
    to = keepIn({ x: goal.x + back.x * by, y: goal.y + back.y * by }, 1.5);
  }
  const { peak, ticks: air } = kickShape(dist(from, to));
  say(st, 'shot', m, from, { metres, chance, how: kind, ...(result === 'short' ? { short: true } : {}) });
  launch(st, { what: 'shot', from, to, peak, ticks: air, lift0: 0.5, lift1: 2.4, by: m.id, side: m.side, target: null, onTarget: result === 'goal', metres: dist(from, to), result });
}

/** He has made up his mind. It leaves him when he meant it to, or a wind-up from now if that is later. */
function wind(st: AussieState, m: Man, carry: Carry, w: Omit<Windup, 'release' | 'at'> & { at?: Vec }): void {
  const release = Math.max(carry.due, st.tick + ticks(AUSSIE.wind[w.kind]));
  carry.windup = { at: null, ...w, release };
  act(st, m, w.kind, release, { with: w.target });
}
function letGo(st: AussieState, m: Man, w: Windup): void {
  if (w.shot) return shoot(st, m, w.shot);
  const mate = st.men[w.target!]!;
  if (w.kind === 'handball') handballTo(st, m, mate, w.pressured);
  else kickTo(st, m, mate, w.pressured, w.at);
}

const fedHim = (st: AussieState, mate: Man): boolean => mate.id === st.fedBy?.man && st.tick < st.fedBy.until;

/** Nobody on: long down the line, to the best mark who can get to it. */
function downTheLine(st: AussieState, m: Man, offer: (target: Man, at: Vec) => void): void {
  const c = AUSSIE.choose;
  const here = m.body.pos;
  const x = here.x + attackDir(m.side) * c.line * 0.95;
  const edge = keepIn({ x, y: here.y < CENTRE.y ? 0 : CENTRE.y * 2 }, c.lineIn);
  const way = norm({ x: edge.x - here.x, y: edge.y - here.y });
  const at = keepIn({ x: here.x + way.x * c.line, y: here.y + way.y * c.line }, 4);
  if (dist(here, at) < AUSSIE.kick.mediumTo) return;
  const seconds = secondsOf(dist(here, at));
  let best: Man | null = null;
  for (const mate of st.men) {
    if (mate.side !== m.side || mate === m || st.tick < mate.stunned || fedHim(st, mate) || dist(mate.body.pos, at) > mate.body.maxSpeed * (seconds - 0.4)) continue;
    if (!best || mate.ratings.aerial > best.ratings.aerial) best = mate;
  }
  if (best) offer(best, at);
}

function decide(st: AussieState, m: Man, carry: Carry): void {
  const c = AUSSIE.choose;
  const here = m.body.pos;
  const clear = space(st, m.side, here);
  const pressured = clear < c.pressureAt && !carry.protectedMark;

  const noise = (): number => (st.rng.next() - 0.5) * c.noise * (1.4 - m.ratings.iq / 100);
  let best: { worth: number; go: () => void } = { worth: -Infinity, go: () => undefined };
  const offer = (worth: number, go: () => void): void => {
    if (worth > best.worth) best = { worth, go };
  };

  const long = goingLong(st, m.side);
  const slow = slowing(st, m.side);
  const him = long ? bigTarget(st, m.side) : null;
  const { call } = AUSSIE;
  // From the goal square it is a kick to somebody, or running it out first: no handball under the posts, and no little one.
  const kickIn = st.phase.kind === 'kick-in';
  /** What losing it there costs. */
  const loses = (at: Vec): number => c.turnover * worthAt(otherSide(m.side), at) * (slow ? call.care : 1);

  const goalDist = dist(here, goalOf(m.side));
  const stuck = (st.chain?.n ?? 0) >= c.chain;
  if (goalDist <= AUSSIE.shot.most && (carry.protectedMark || !blocked(st, m, goalOf(m.side), AUSSIE.wind.kick))) {
    const kind: ShotKind = carry.protectedMark ? 'set' : pressured ? 'snap' : 'run';
    const worth = shotPoints(shotChance(here, m.side, m.ratings.kicking, kind));
    if (worth >= AUSSIE.shot.runWorth) offer(worth + AUSSIE.shot.eager, () => wind(st, m, carry, { kind: kind === 'snap' ? 'snap' : 'kick', target: null, shot: kind, pressured }));
  }

  const up = upfield(m.side, here);
  let on = false;
  let sure = false;
  for (const mate of st.men) {
    // It never goes straight back to the man who gave it to him.
    if (mate.side !== m.side || mate === m || st.tick < mate.stunned || fedHim(st, mate)) continue;
    const metres = dist(here, mate.body.pos);
    if (metres <= AUSSIE.handball.most && !kickIn && (!carry.protectedMark || mate.id === carry.outlet)) {
      const p = handballReaches(metres, m.ratings.handling, pressured) / 100;
      const room = Math.min(1, space(st, m.side, mate.body.pos) / 5);
      const worth = p * (worthAt(m.side, mate.body.pos) + room * c.free * 2) - (1 - p) * loses(here);
      offer(worth - (pressured ? c.handballRushed : c.handball) - (stuck ? c.chainCost : 0) - (up < c.home && !pressured ? c.homeHand : 0) + noise(), () => wind(st, m, carry, { kind: 'handball', target: mate.id, shot: null, pressured }));
    }
    const { at, seconds } = meet(here, mate);
    const length = dist(here, at);
    if (length < (kickIn ? AUSSIE.kickIn.kick : c.kickLeast) || length > AUSSIE.kick.longTo || (!carry.protectedMark && blocked(st, m, at, AUSSIE.wind.kick))) continue;
    const open = gapAt(st, m.side, at, seconds) >= AUSSIE.kick.clearBy;
    const p = kickOnTarget(length, footOf(st, m), pressured) / 100;
    const edge = mate.ratings.aerial - opponentOf(st, mate).ratings.aerial;
    // In the air he is backed at the odds the contest will use, counting half of what spills.
    const forward = SPOTS[mate.spot]!.position === 'key-forward';
    const odds = markTable({ edge, tell: long && forward ? call.tell : 1 });
    const held = open ? AUSSIE.kick.clearMark / 100 : (odds.attacker + (odds.spoil + odds.drop) / 2) / 100;
    const near = dist(at, goalOf(m.side)) <= ARC + 4;
    // A key forward who has his man covered is the one they look for, going in.
    const targetMan = forward && near ? Math.max(0, edge) * c.target : 0;
    const gain = upfield(m.side, at) - up;
    const back = gain < -1 ? c.back * Math.min(1.5, 0.5 - gain / 12) * (up < 40 ? 2 : 1) : 0;
    const safe = slow && open && p >= call.sure / 100;
    sure ||= safe;
    const keep = p * held + (1 - p) * 0.35;
    // Go long: into the 50 it is one of the two of them or nobody.
    const asked = long && near && gain > 0 ? (mate === him ? call.target : forward ? call.second : -call.others) : 0;
    on ||= open && gain > -6;
    offer(keep * worthAt(m.side, at) - (1 - keep) * loses(at) + (open ? c.free + (safe ? call.safe : 0) : near ? 0 : -c.pack) + asked - back - (st.burnt[m.side]?.man === mate.id && st.tick < st.burnt[m.side]!.until ? c.burnt : 0) + targetMan + noise(), () => wind(st, m, carry, { kind: 'kick', target: mate.id, shot: null, pressured }));
  }
  if (!on && !kickIn && goalDist > AUSSIE.shot.most) downTheLine(st, m, (target, at) => offer((slow ? -call.noLine : 0) + c.lineWorth + worthAt(m.side, at) / 2 - (c.turnover / 2) * worthAt(otherSide(m.side), at) + noise(), () => wind(st, m, carry, { kind: 'kick', target: target.id, at, shot: null, pressured })));

  const carried = dist(carry.from, here);
  if (!pressured && carried < c.carryMost - 2) {
    const d = attackDir(m.side);
    const ahead = keepIn({ x: here.x + d * 7, y: here.y }, 3);
    const room = Math.min(1, space(st, m.side, ahead) / 6);
    offer(worthAt(m.side, ahead) * (0.55 + 0.4 * room), () => {
      decideBy(st, carry, c.again);
      carry.protectedMark = false;
    });
  }
  // Slow it down: with a mark in his hands and nobody he is sure of, he stands there and lets the clock run.
  if (slow && carry.protectedMark && !sure && (st.tick - carry.since) * TICK_S < call.look && goalDist > AUSSIE.shot.most) return decideBy(st, carry, c.again);
  if (kickIn && !on && (st.tick - carry.since) * TICK_S < AUSSIE.kickIn.wait) return decideBy(st, carry, c.again);
  best.go();
  // Nobody to give it to and nowhere to go: hold it and look again.
  if (st.carry === carry && !carry.windup && carry.decideAt <= st.tick) decideBy(st, carry, c.rushed);
}

function moveCarrier(st: AussieState, m: Man, carry: Carry): void {
  if (carry.setShot) return;
  if (carry.protectedMark) {
    brake(m.body, TICK_S);
    // He looks up the ground, or at the man he is about to kick it to.
    const to = carry.windup?.target === null || carry.windup?.target === undefined ? goalOf(m.side) : st.men[carry.windup.target]!.body.pos;
    if (st.tick - carry.since > 6) m.body.heading = norm({ x: to.x - m.body.pos.x, y: to.y - m.body.pos.y });
    return;
  }
  const here = m.body.pos;
  const goal = goalOf(m.side);
  const to = norm({ x: goal.x - here.x, y: (goal.y - here.y) * 0.6 });
  const opp = closest(st, m.side, here).body.pos;
  const d = Math.max(0.5, dist(opp, here));
  const push = Math.min(1.2, 4 / d);
  const dir = norm({ x: to.x + ((here.x - opp.x) / d) * push, y: to.y + ((here.y - opp.y) / d) * push });
  const pace = AUSSIE.shape.run * (carry.windup ? AUSSIE.wind.pace : 1);
  arrive(m.body, keepIn({ x: here.x + dir.x * 8, y: here.y + dir.y * 8 }, 2.5), TICK_S, { through: true, maxSpeed: m.body.maxSpeed * pace });
  // The law: bounce it or touch it down as you go.
  const carried = dist(carry.from, here);
  if (!carry.windup && carried - carry.bounced >= AUSSIE.choose.bounceEvery) {
    carry.bounced = carried;
    act(st, m, 'bounce', st.tick + 5, { until: st.tick + 10 });
    getsItClear(st, m, 10);
    say(st, 'run-bounce', m, here);
  }
}

/** The man after him is there: arms out, and on him a moment later, unless it is gone by then or he breaks it. */
function goesFor(st: AussieState, m: Man, by: Man): void {
  const hit = st.tick + ticks(AUSSIE.tackle.notice);
  st.lunge = { carrier: m.id, tackler: by.id, from: st.tick, hit };
  act(st, by, 'tackle', hit, { with: m.id });
}
export function stepLunge(st: AussieState, m: Man | null): void {
  const l = st.lunge!;
  const by = st.men[l.tackler]!;
  if (st.tick < l.hit) return;
  const t = AUSSIE.tackle;
  st.lunge = null;
  if (m?.id === l.carrier && dist(m.body.pos, by.body.pos) <= t.reach + 0.5 && !roll(st, t.miss)) return grabbed(st, m, by, l.from);
  // Gone, or he has shrugged him off: the tackler is left with nothing.
  by.stunned = st.tick + ticks(t.lunge);
  act(st, by, 'lunge', st.tick, { until: by.stunned, with: l.carrier });
  by.act!.from = l.from;
  if (m?.id === l.carrier) st.carry!.safe = st.tick + ticks(t.lunge);
}
/** §5.4's three rows until A3: he shrugs it off, gets a handball away, or it spills. Settled as he is grabbed, seen when he has been held a moment. */
function grabbed(st: AussieState, m: Man, by: Man, from: number): void {
  const t = AUSSIE.tackle;
  const away = roll(st, getsItAway(m.ratings.ground, by.ratings.pressure));
  const mate = nearest(st.men.filter((x) => x.side === m.side && x !== m && st.tick >= x.stunned && !fedHim(st, x)), m.body.pos).find((x) => dist(x.body.pos, m.body.pos) <= AUSSIE.handball.most);
  const until = st.tick + ticks(between(st, t.holdLeast, t.holdMost));
  const out = away && !!mate;
  st.wrap = { carrier: m.id, tackler: by.id, until, to: out ? mate.id : null };
  st.carry!.windup = null;
  act(st, by, 'tackle', st.tick, { until: until + ticks(out ? t.stun : t.down), with: m.id });
  by.act!.from = from;
  act(st, m, out ? 'held' : 'tackled', until, { until: until + (out ? 4 : ticks(t.down)), with: by.id });
}
function stepWrap(st: AussieState): void {
  const w = st.wrap!;
  const m = st.men[w.carrier]!;
  const by = st.men[w.tackler]!;
  if (st.tick < w.until) return;
  const t = AUSSIE.tackle;
  st.wrap = null;
  let mate = w.to === null ? null : st.men[w.to]!;
  if (mate && dist(mate.body.pos, m.body.pos) > AUSSIE.handball.most * 1.2) mate = null;
  say(st, 'tackle', by, m.body.pos, { other: m.id, away: !!mate });
  if (mate) handballTo(st, m, mate, true, true);
  else spill(st, m.body.pos, AUSSIE.loose.rollMost * 0.6);
  by.stunned = st.tick + ticks(mate ? t.stun : t.down * 0.7);
  m.stunned = st.tick + ticks(mate ? t.stun : t.down);
}
/** The man in the tackle is dragged on a little, with the other on him. */
export function moveWrap(st: AussieState): void {
  const w = st.wrap!;
  const m = st.men[w.carrier]!;
  const by = st.men[w.tackler]!;
  const h = m.body.heading;
  arrive(m.body, { x: m.body.pos.x + h.x * 4, y: m.body.pos.y + h.y * 4 }, TICK_S, { through: true, maxSpeed: AUSSIE.tackle.drag });
  const side = norm({ x: by.body.pos.x - m.body.pos.x, y: by.body.pos.y - m.body.pos.y });
  arrive(by.body, { x: m.body.pos.x + side.x * 0.6, y: m.body.pos.y + side.y * 0.6 }, TICK_S, { maxSpeed: 4 });
}

/** One tick of a man having the ball. */
export function stepCarry(st: AussieState, m: Man): void {
  const carry = st.carry!;
  if (st.wrap) return stepWrap(st);
  if (st.lunge) {
    stepLunge(st, m);
    if (st.wrap) return;
  }
  if (carry.setShot) return stepSetShot(st, m, carry);
  if (carry.windup && st.tick >= carry.windup.release) return letGo(st, m, carry.windup);
  const hit = st.tick + ticks(AUSSIE.tackle.notice);
  if (!carry.windup && st.tick >= carry.decideAt) decide(st, m, carry);
  else if (!carry.protectedMark && !st.lunge && hit >= carry.safe && !(carry.windup && carry.windup.release <= hit)) {
    const [opp] = nearest(st.men.filter((o) => o.side !== m.side && st.tick >= o.stunned), m.body.pos);
    if (opp && dist(opp.body.pos, m.body.pos) <= AUSSIE.tackle.reach) goesFor(st, m, opp);
  }
  moveCarrier(st, m, carry);
}
