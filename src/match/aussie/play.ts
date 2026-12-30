// src/match/aussie/play.ts — the passage: a bounce in the middle, and on until somebody kicks a goal. A
// behind or a ball over the line stops it only as long as it takes to start again from there
// (restarts.ts). Nothing else ends one but the siren, and a man with a mark in range still has his kick
// after that. What the man with the ball does is carry.ts, a ball in dispute is contest.ts, and
// everybody else is jobs.ts.
import { dist, norm, type Vec } from '../core/vec';
import { AUSSIE } from './knobs';
import { CENTRE, HALF_GOAL, exitOf, inside, keepIn, otherSide, upfield } from './ground';
import { act, launch, say, type Flight } from './ball';
import { commitSwaps } from './board';
import { endCall } from './calls';
import { stepCarry, stepLunge, take } from './carry';
import { contestLoose, handsOut, landKick, landRuck, settleAt, settleKick, settleRuck } from './contest';
import { ballSpot, nearest, ticks } from './jobs';
import { bounceSpot, freeKick, inTheMiddle, kickIn, rucksFor, startRestart, stepKickIn, stepThrowIn, throwIn, waitForRucks } from './restarts';
import { points, type DeadReason, type Line } from './snapshot';
import type { AussieState, Man, Restart } from './state';

/** Ticks before a kick lands that a man who has ended up beside it puts his hands out. */
const HANDS = 4;

export const scoreNow = (st: AussieState): { home: Line; away: Line } => ({ home: { ...st.score.home }, away: { ...st.score.away } });

const pauseFor = (st: AussieState, reason: DeadReason): number =>
  ticks(reason === 'goal' ? AUSSIE.passage.goalPause : st.restart.kind === 'free' ? AUSSIE.freeKick.pause : AUSSIE.passage.deadPause);

/** The whistle. `next`: how it starts again, when that is not back in the middle. */
function end(st: AussieState, reason: DeadReason, next: Restart | null = null): void {
  st.phase = { kind: 'dead', start: st.tick, reason };
  st.carry = st.contest = st.wrap = st.lunge = st.pack = st.chain = st.tight = null;
  st.restart = next ?? { kind: 'bounce' };
  st.ready = st.tick + pauseFor(st, reason) + ticks(st.restart.kind === 'bounce' ? AUSSIE.passage.setUp : st.restart.kind === 'throw-in' ? AUSSIE.throwIn.least : AUSSIE.kickIn.least);
  for (const m of st.men) {
    m.lead = null;
    m.hold = null;
  }
  if (st.restart.kind === 'throw-in') st.rucks = rucksFor(st, st.restart.at);
}

/** That is the match. They are out there a few seconds yet: the winners get round one of theirs, and the losers wish they were somewhere else. */
function fullTime(st: AussieState): void {
  const at = ballSpot(st);
  st.ball = { kind: 'loose', at: keepIn(at, 0.3) };
  st.siren = true;
  st.running = false;
  st.overAt = st.tick;
  end(st, 'time');
  for (const side of ['home', 'away'] as const) endCall(st, side, 'siren');
  const until = st.tick + ticks(AUSSIE.match.outro);
  st.ready = until + ticks(20);
  const gap = points(st.score.home) - points(st.score.away);
  if (gap !== 0) {
    const won = nearest(st.men.filter((m) => m.side === (gap > 0 ? 'home' : 'away')), at);
    const star = won[0]!;
    act(st, star, 'cheer', st.tick + 6, { until });
    for (const m of won.slice(1, 6)) act(st, m, 'mob', st.tick + ticks(1), { until, with: star.id });
    for (const m of st.men) if (m.side !== star.side) act(st, m, 'gutted', st.tick + 6 + (m.id * 5) % 14, { until });
  }
  say(st, 'end', null, at, { score: scoreNow(st) });
}
/** The siren. It waits for a pass in the air or a man in a tackle; a shot in the air, or a man lining one up, still counts. */
function siren(st: AussieState): void {
  const b = st.ball;
  if (b.kind !== 'loose' && ((b.kind === 'flight' && b.what === 'shot') || st.carry?.setShot)) {
    st.siren = true;
    return say(st, 'time', b.by === null ? null : st.men[b.by]!, ballSpot(st));
  }
  if (b.kind !== 'flight' && !st.wrap && !st.carry?.windup) fullTime(st);
}

/** Who gets to the scorer: the near ones, from every side of him there is somebody on. Not the ruck or the midfield, or the bounce would wait for them. */
function mobFor(st: AussieState, star: Man): Man[] {
  const p = AUSSIE.passage;
  const off = (m: Man): number => dist(m.body.pos, star.body.pos);
  const near = nearest(st.men.filter((m) => m.side === star.side && m !== star && !inTheMiddle(m) && off(m) <= p.mobFrom), star.body.pos);
  const way = (m: Man): Vec => norm({ x: m.body.pos.x - star.body.pos.x, y: m.body.pos.y - star.body.pos.y });
  const out: Man[] = [];
  // First one from each way, then whoever is left.
  for (const apart of [0.5, 2]) for (const m of near) {
    if (out.length >= p.mob || out.includes(m)) continue;
    if (out.every((o) => way(o).x * way(m).x + way(o).y * way(m).y < apart)) out.push(m);
  }
  return out;
}

/** The ball left the ground: the same crossing the view and the minimap draw. */
function crossed(st: AussieState, f: Flight, x: NonNullable<ReturnType<typeof exitOf>>): void {
  const by = f.by === null ? null : st.men[f.by]!;
  st.ball = { kind: 'loose', at: { ...x.at } };
  // Off a hand or along the ground through the middle is rushed: a behind (§5.1).
  const kind = x.kind === 'goal' && (f.what !== 'shot' && f.what !== 'kick') ? 'behind' : x.kind;
  if (kind === 'boundary' || x.side === null) {
    // Off the boot without a bounce: on the full, and it is the other side's.
    const full = !!f.side && (f.what === 'kick' || f.what === 'shot');
    say(st, 'out', by, x.at, full ? { full } : {});
    return end(st, 'out', full ? freeKick(st, otherSide(f.side!), x.at, f.by) : throwIn(x.at));
  }
  const own = by && by.side === x.side ? by : null;
  st.score[x.side][kind === 'goal' ? 'goals' : 'behinds']++;
  say(st, kind, own, x.at, { side: x.side, score: scoreNow(st), ...(own ? { metres: dist(f.from, x.at) } : {}), ...(kind === 'behind' && own && Math.abs(Math.abs(x.at.y - CENTRE.y) - HALF_GOAL) < AUSSIE.shot.post ? { post: true } : {}) });
  if (own && kind === 'goal') {
    // His mates come to him; the men who were on it wish they were somewhere else.
    const until = st.tick + ticks(AUSSIE.passage.party);
    act(st, own, 'cheer', st.tick + 6, { until: until + 10 });
    for (const m of mobFor(st, own)) act(st, m, 'mob', st.tick + ticks(1), { until, with: own.id });
    for (const m of nearest(st.men.filter((x) => x.side !== own.side && !inTheMiddle(x)), own.body.pos).slice(0, 4)) act(st, m, 'gutted', st.tick + 4 + (m.id * 3) % 7, { until });
  }
  end(st, kind, kind === 'behind' ? kickIn(st, otherSide(x.side), x.at) : null);
}

function landed(st: AussieState, f: Flight): void {
  if (f.what === 'bounce' || f.what === 'throw-in') return landRuck(st, f);
  if (f.what === 'tap' || f.what === 'handball') {
    const to = st.men[f.target!]!;
    if (st.phase.kind === 'kick-in' || st.phase.kind === 'free') {
      const how = st.phase.kind;
      say(st, how, to, to.body.pos, { other: st.restart.kind === 'free' ? st.restart.off : null });
      return take(st, to, how);
    }
    if (f.onTarget && dist(to.body.pos, f.to) <= 2.5 && st.tick >= to.stunned) return take(st, to, 'handball');
    st.ball = { kind: 'loose', at: { ...f.to } };
    return;
  }
  if (f.what === 'spill') {
    st.ball = { kind: 'loose', at: { ...f.to } };
    return;
  }
  landKick(st, f);
}

export function startPassage(st: AussieState): void {
  st.passage++;
  st.phase = { kind: 'reset', start: st.tick };
  st.possession = null;
  st.reboundFor = null;
  st.carry = st.contest = st.wrap = st.lunge = st.pack = st.chain = st.tight = null;
  st.restart = { kind: 'bounce' };
  st.ready = Math.max(st.ready, st.tick + ticks(AUSSIE.passage.resetLeast));
  st.ball = { kind: 'loose', at: { ...CENTRE } };
  for (const m of st.men) {
    m.lead = null;
    m.hold = null;
    m.leadAgain = 0;
    m.stunned = 0;
    m.act = null;
  }
  commitSwaps(st);
  say(st, 'passage', null, CENTRE);
}

const upInTheAir = (from: Vec): Omit<Flight, 'kind' | 't0'> => ({ what: 'bounce', from, to: from, ticks: ticks(AUSSIE.ruck.up), peak: AUSSIE.ruck.peak, lift0: 0, lift1: 2.8, by: null, side: null, target: null, onTarget: true, metres: 0, result: null });

/** One tick of whatever is happening. Bodies are moved afterwards, from the state this leaves. */
export function stepPlay(st: AussieState): void {
  for (const m of st.men) if (m.act && st.tick > m.act.until) m.act = null;
  const p = st.phase;
  if (st.overAt !== null) {
    if (st.tick - st.overAt >= ticks(AUSSIE.match.outro)) st.finished = true;
    return;
  }
  st.running = p.kind !== 'reset' && !(p.kind === 'dead' && p.reason === 'goal') && !st.siren;
  if (st.running && st.left > 0) st.left--;
  if (p.kind === 'dead') {
    // The siren has gone, or goes now: nothing starts again.
    if (st.siren || st.left <= 0) return st.tick - p.start < (p.reason === 'goal' ? ticks(AUSSIE.match.lastGoal) : 0) ? undefined : fullTime(st);
    if (st.tick - p.start < pauseFor(st, p.reason)) return;
    return st.restart.kind === 'bounce' ? startPassage(st) : startRestart(st);
  }
  if (st.left <= 0 && !st.siren) {
    siren(st);
    if (st.overAt !== null) return;
  }
  if (p.kind === 'reset') {
    const waited = st.tick - p.start;
    // The six round the circle have to be there. The rest only have to be on their way.
    const ready = st.men.every((m) => dist(m.body.pos, bounceSpot(m)) < (inTheMiddle(m) ? 2 : AUSSIE.passage.near));
    if ((ready && waited >= ticks(AUSSIE.passage.resetLeast)) || (waited >= ticks(AUSSIE.passage.resetMost) && !waitForRucks(st, waited - ticks(AUSSIE.passage.resetMost)))) {
      st.phase = { kind: 'bounce', start: st.tick };
      launch(st, upInTheAir({ ...CENTRE }));
      say(st, 'bounce', null, CENTRE);
    }
    return;
  }
  if (p.kind === 'throw-in' && st.restart.kind === 'throw-in') stepThrowIn(st, st.restart);
  if ((p.kind === 'kick-in' || p.kind === 'free') && (st.restart.kind === 'kick-in' || st.restart.kind === 'free')) stepKickIn(st, st.restart);

  const b = st.ball;
  if (st.lunge && b.kind !== 'held') stepLunge(st, null);
  if (b.kind === 'flight') {
    // It leaves the ground at the crossing, not where it would have come down.
    const x = b.what === 'bounce' || b.what === 'throw-in' ? null : exitOf(b.from, b.to);
    if (x) {
      if (st.tick - b.t0 >= Math.max(1, Math.round(b.ticks * x.t))) crossed(st, b, x);
      return;
    }
    if (st.tick === settleAt(b)) {
      if (b.what === 'bounce' || b.what === 'throw-in') settleRuck(st, b);
      else if (b.what === 'kick' || b.what === 'shot') settleKick(st, b);
    }
    if ((b.what === 'kick' || b.what === 'shot') && b.t0 + b.ticks - st.tick === HANDS) handsOut(st, b);
    // A kick after the siren that comes down in play is no use to anybody.
    if (st.tick - b.t0 >= b.ticks) st.siren ? fullTime(st) : landed(st, b);
    return;
  }
  if (b.kind === 'loose') {
    if (st.phase.kind === 'play') contestLoose(st, b.at);
    return;
  }

  const m = st.men[b.by]!;
  if (st.reboundFor === m.side && upfield(m.side, m.body.pos) >= 50) {
    st.reboundFor = null;
    say(st, 'rebound', m, m.body.pos);
  }
  stepCarry(st, m);
  // The kick-in is over once he has kicked it, or played on.
  if ((st.phase.kind === 'kick-in' || st.phase.kind === 'free') && !st.carry?.protectedMark) st.phase = { kind: 'play', start: st.tick };
  if (st.ball.kind === 'held' && !st.carry!.protectedMark && !inside(m.body.pos, 0.1)) {
    say(st, 'out', m, m.body.pos);
    const out = keepIn(m.body.pos, 0);
    st.ball = { kind: 'loose', at: out };
    end(st, 'out', throwIn(out));
  }
}
