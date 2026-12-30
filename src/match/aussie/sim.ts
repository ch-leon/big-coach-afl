// src/match/aussie/sim.ts — the Aussie rules passages as a MatchSim for the shared engine.
// One tick takes the coach's inputs, steps the play, then moves all 24 bodies. Deterministic:
// the same sheets, seed and board moves give the same match, tick for tick.
import type { MatchSim } from '../core/engine';
import { makeBody, maxSpeedFor } from '../core/body';
import { makeRng } from '../../utils/rng';
import { TICK_S } from '../core/engine';
import { dist } from '../core/vec';
import { attackDir, exitOf, goalOf, type Side } from './ground';
import { AUSSIE } from './knobs';
import { SPOTS, ratingsAt, startBoard, type TeamSheet } from './sheets';
import { commitSwaps, queueSwap } from './board';
import type { SwapInput } from './inputs';
import { makeCall } from './calls';
import { moveOthers, opponentOf, settle, ticks } from './jobs';
import { bounceSpot } from './restarts';
import { scoreNow, startPassage, stepPlay } from './play';
import type { AussieSnapshot, BallView, ManView, RestartView } from './snapshot';
import type { AussieState, Man } from './state';

const SIDES: readonly Side[] = ['home', 'away'];

export class AussieSim implements MatchSim<AussieSnapshot> {
  readonly state: AussieState;

  /** `swaps` is read live, so the lab can add to it as the match is watched. */
  constructor(home: TeamSheet, away: TeamSheet, seed: number, private readonly swaps: readonly SwapInput[] = []) {
    const teams = { home, away };
    const men: Man[] = SIDES.flatMap((side, s) => {
      const board = startBoard(teams[side]);
      return teams[side].men.map((f, who) => {
      const spot = board.indexOf(who);
      return {
        id: s * SPOTS.length + who, side, who, spot,
        body: makeBody({ x: 0, y: 0 }, maxSpeedFor(f.stats.speed), { x: attackDir(side), y: 0 }),
        ratings: ratingsAt(f, SPOTS[spot]!.position), act: null, stunned: 0, lead: null, leadAgain: 0, hold: null, seen: null, job: 'set', runUp: 0,
      };
      });
    });
    for (const m of men) m.body.pos = bounceSpot(m);
    this.state = {
      tick: 0, rng: makeRng(seed), teams, men, ball: { kind: 'loose', at: { x: 50, y: 38 } },
      phase: { kind: 'reset', start: 0 }, carry: null, contest: null, wrap: null, lunge: null, pack: null, fedBy: null, chain: null, burnt: { home: null, away: null }, tight: null,
      restart: { kind: 'bounce' }, ready: 0, rucks: { home: 4, away: 16 }, spare: { home: null, away: null }, possession: null, reboundFor: null,
      score: { home: { goals: 0, behinds: 0 }, away: { goals: 0, behinds: 0 } },
      passage: 0, left: ticks(AUSSIE.match.length), running: false, siren: false, overAt: null, pending: { home: null, away: null }, calls: { home: null, away: null }, events: [], finished: false,
    };
    // Swaps made before the first bounce are the starting board, one after another.
    for (const s of swaps) if (s.tick === 0 && !s.call) {
      queueSwap(this.state, s);
      commitSwaps(this.state);
    }
    startPassage(this.state);
    for (const m of men) m.body.pos = bounceSpot(m);
  }

  get tick(): number {
    return this.state.tick;
  }
  get finished(): boolean {
    return this.state.finished;
  }

  step(): void {
    const st = this.state;
    if (st.finished) return;
    // A swap made before the first bounce is said on the first tick too, for whoever only hears of what happens on one.
    st.events = st.tick === 0 ? st.events.filter((e) => e.kind === 'swap') : [];
    for (const s of this.swaps) if (s.tick === st.tick && s.tick > 0 && !s.call) queueSwap(st, s);
    st.tick++;
    // A call is on from the next tick, whatever is happening: nobody waits for a whistle to hear it.
    for (const s of this.swaps) if (s.tick === st.tick - 1 && s.call) makeCall(st, s.side, s.call);
    stepPlay(st);
    if (st.finished) return;
    moveOthers(st);
    settle(st);
  }

  snapshot(): AussieSnapshot {
    const st = this.state;
    const c = st.contest;
    const set = st.carry?.setShot;
    const p = st.phase;
    return {
      tick: st.tick, events: st.events,
      phase: st.finished ? 'over' : p.kind === 'reset' ? 'set-up' : p.kind, phaseAt: p.start, reason: p.kind === 'dead' ? p.reason : null,
      passage: null, clock: { quarter: 1, quarters: 1, left: st.left * TICK_S, running: st.running },
      men: st.men.map((m): ManView => {
        const f = st.teams[m.side].men[m.who]!;
        const v = m.body.vel;
        return {
          id: m.id, side: m.side, place: m.who, num: f.num, name: f.name, cm: f.cm, pos: f.position, spot: m.spot, opponent: opponentOf(st, m).id,
          at: m.body.pos, heading: m.body.heading, speed: Math.sqrt(v.x * v.x + v.y * v.y),
          act: m.act && { ...m.act }, leading: m.lead !== null, energy: 100, tired: 0,
        };
      }),
      ball: ballView(st),
      contest: c && { kind: c.kind, at: c.at, lands: c.lands, men: [...c.men], stageOnly: { outcome: c.outcome, winner: c.winner, loser: c.loser, grab: c.grab } },
      shot: set && st.ball.kind === 'held' ? { by: st.ball.by, mark: set.mark, from: set.kick, metres: dist(set.kick, goalOf(st.men[st.ball.by]!.side)), chance: set.chance, start: set.start, leaves: set.leaves } : null,
      restart: restartView(st),
      possession: st.possession,
      attack: { home: attackDir('home'), away: attackDir('away') },
      score: scoreNow(st), pending: { ...st.pending },
      calls: { home: st.calls.home && { ...st.calls.home }, away: st.calls.away && { ...st.calls.away } }, finished: st.finished,
    };
  }
}

/** Said from the whistle until the ball is somebody's. */
function restartView(st: AussieState): RestartView | null {
  const r = st.restart;
  if (st.phase.kind === 'play' || st.overAt !== null) return null;
  if (r.kind === 'throw-in') return { kind: r.kind, from: r.from, at: r.at, rucks: [st.rucks.home, st.rucks.away] };
  return r.kind === 'bounce' ? r : { kind: r.kind, by: r.by, at: r.at };
}

function ballView(st: AussieState): BallView {
  const b = st.ball;
  if (b.kind !== 'flight') return b.kind === 'held' ? { kind: 'held', by: b.by } : { kind: 'loose', at: b.at };
  const x = b.what === 'bounce' || b.what === 'throw-in' ? null : exitOf(b.from, b.to);
  return {
    kind: 'air', what: b.what, from: b.from, to: b.to, z0: b.lift0, z1: b.lift1, peak: b.peak, t0: b.t0, ticks: b.ticks,
    hops: b.what === 'spill' ? Math.max(1, Math.round(b.metres / 1.6)) : 0,
    by: b.by, side: b.side, target: b.target, leaves: x && { at: x.at, k: x.t, kind: x.kind },
  };
}
