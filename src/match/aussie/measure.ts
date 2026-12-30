// src/match/aussie/measure.ts — what happens over many seeds: the rates A1 is judged on and
// the paired comparison that shows what a swap gains and what it leaves. Run it with
// `npm run aussie` (scripts/aussie.ts); the tests use it on fewer seeds.
import { MAX_MATCH_TICKS, TICK_S } from '../core/engine';
import { dist, type Vec } from '../core/vec';
import { otherSide, upfield, type Side } from './ground';
import { ballSpot, opponentOf, space } from './jobs';
import { AussieSim } from './sim';
import type { SwapInput } from './inputs';
import type { TeamSheet } from './sheets';
import { points, type AussieEvent, type CallKind } from './snapshot';

export interface Tally {
  runs: number; passages: number; seconds: number;
  goals: number; behinds: number; /** Over the line, and how many of those were on the full. */ outs: number; full: number; /** The longest each match went without a goal, seconds. */ dry: number[];
  kicks: number; handballs: number; switches: number;
  marks: number; contested: number; grabs: number; intercepts: number; spoils: number; tackles: number; rebounds: number;
  points: Record<Side, number>;
  entries: Record<Side, number>;
  /** Long balls into the 50 marked by the side kicking them. */
  forwardMarks: Record<Side, number>;
  /** Kicks inside 50 meant for the full forward's spot, and how many of those were marked by his side. */
  deepTargets: Record<Side, number>;
  deepMarks: Record<Side, number>;
  wins: Record<Side, number>;
}
const pair = (): Record<Side, number> => ({ home: 0, away: 0 });
export const emptyTally = (): Tally => ({
  runs: 0, passages: 0, seconds: 0, goals: 0, behinds: 0, outs: 0, full: 0, dry: [], kicks: 0, handballs: 0, switches: 0,
  marks: 0, contested: 0, grabs: 0, intercepts: 0, spoils: 0, tackles: 0, rebounds: 0,
  points: pair(), entries: pair(), forwardMarks: pair(), deepTargets: pair(), deepMarks: pair(), wins: pair(),
});

/** Play one seed out; every event in order, and the finished sim. */
export function playOut(home: TeamSheet, away: TeamSheet, seed: number, swaps: readonly SwapInput[] = []): { sim: AussieSim; events: AussieEvent[] } {
  const sim = new AussieSim(home, away, seed, swaps);
  // A swap already made is said again on the first tick.
  const events: AussieEvent[] = sim.state.events.filter((e) => e.kind !== 'swap');
  while (!sim.finished && sim.tick < MAX_MATCH_TICKS) {
    sim.step();
    if (!sim.finished) events.push(...sim.state.events);
  }
  return { sim, events };
}

export function measure(home: TeamSheet, away: TeamSheet, seeds: readonly number[], swaps: readonly SwapInput[] = []): Tally {
  const t = emptyTally();
  for (const seed of seeds) {
    const { sim, events } = playOut(home, away, seed, swaps);
    t.runs++;
    t.passages += sim.state.passage;
    t.seconds += sim.tick * TICK_S;
    let entry: Side | null = null;
    let deep = false;
    const goals = [0, ...events.filter((e) => e.kind === 'goal').map((e) => e.tick), sim.tick];
    t.dry.push(Math.max(...goals.slice(1).map((at, i) => at - goals[i]!)) * TICK_S);
    for (const e of events) {
      if (e.kind === 'goal') t.goals++;
      else if (e.kind === 'behind') t.behinds++;
      else if (e.kind === 'out') {
        t.outs++;
        if (e.full) t.full++;
      }
      else if (e.kind === 'kick') {
        t.kicks++;
        if (e.across) t.switches++;
        entry = e.inside50 ? e.side : null;
        deep = entry !== null && e.toSpot === 11;
        if (entry) t.entries[entry]++;
        if (entry && deep) t.deepTargets[entry]++;
      } else if (e.kind === 'handball') t.handballs++;
      else if (e.kind === 'spoil') t.spoils++;
      else if (e.kind === 'tackle') t.tackles++;
      else if (e.kind === 'rebound') t.rebounds++;
      else if (e.kind === 'mark') {
        t.marks++;
        if (e.contested) t.contested++;
        if (e.grab) t.grabs++;
        if (e.intercept) t.intercepts++;
        if (entry && e.side === entry) {
          t.forwardMarks[entry]++;
          if (deep) t.deepMarks[entry]++;
        }
        entry = null;
      }
    }
    const h = points(sim.state.score.home);
    const a = points(sim.state.score.away);
    t.points.home += h;
    t.points.away += a;
    if (h === a) {
      t.wins.home += 0.5;
      t.wins.away += 0.5;
    } else t.wins[h > a ? 'home' : 'away']++;
  }
  return t;
}

/**
 * Does it look like footy? What a person would notice from the fence and no score line shows: men glued in
 * pairs, a crowd at the ball, a ball nobody holds long enough to be seen holding.
 */
export interface Looks {
  /** Share of opposing pairs a long way from the ball who are standing in each other's pockets, %. */
  glued: number;
  /** Metres from a man of the side with the ball to the nearest opponent, and the share with room, %. */
  gap: number;
  room: number;
  /** Seconds from having it to being rid of it (not set shots), and to being tackled: 10th, 50th and 90th. */
  control: [number, number, number];
  caught: [number, number, number];
  /** Share of play with six or more within ten metres of the ball, and with more than five on top of it, %. */
  crowd: number;
  heap: number;
  /** Share of marks that were contested, %, and spoils for each of those. */
  contested: number;
  spoils: number;
  ratio: number;
  /** Share of kicks that go backward, and straight back to the man who last kicked it, %. */
  back: number;
  returned: number;
  /** Share of a man's time spent standing, %, and how often a minute he turns on his heel at a run. */
  still: number;
  jinks: number;
  /** Seconds of play in all, and what happened in them. */
  live: number;
  n: { kicks: number; hands: number; marks: number; contested: number; spoils: number; tackles: number; shots: number; points: number };
}
/** What a pair, a crowd and a heap are, metres. */
const LOOK = { far: 25, pair: 3, room: 5, crowd: 10, heap: 3.5 } as const;
const tenths = (v: number[]): [number, number, number] => {
  const s = [...v].sort((a, b) => a - b);
  const at = (k: number): number => s[Math.min(s.length - 1, Math.floor(s.length * k))] ?? 0;
  return [at(0.1), at(0.5), at(0.9)];
};
export function looks(home: TeamSheet, away: TeamSheet, seeds: readonly number[], swaps: readonly SwapInput[] = []): Looks {
  const n = { ticks: 0, far: 0, glued: 0, gaps: 0, gap: 0, room: 0, crowd: 0, heap: 0, men: 0, still: 0, jinks: 0, kicks: 0, hands: 0, back: 0, returned: 0, marks: 0, contested: 0, spoils: 0, tackles: 0, shots: 0, points: 0 };
  const control: number[] = [];
  const caught: number[] = [];
  for (const seed of seeds) {
    const sim = new AussieSim(home, away, seed, swaps);
    const st = sim.state;
    let since = { by: -1, tick: 0 };
    let wrapped = false;
    let last = { by: -1, to: -1 };
    const ways = st.men.map(() => [] as Vec[]);
    while (!sim.finished && sim.tick < MAX_MATCH_TICKS) {
      sim.step();
      if (sim.finished) break;
      const b = st.ball;
      for (const e of st.events) {
        const mine = since.by === e.man ? (st.tick - since.tick) * TICK_S : null;
        if (e.kind === 'kick' || e.kind === 'handball' || (e.kind === 'shot' && e.how !== 'set')) if (mine !== null && !e.away) control.push(mine);
        if (e.kind === 'handball') n.hands++;
        if (e.kind === 'spoil') n.spoils++;
        if (e.kind === 'tackle') n.tackles++;
        if (e.kind === 'shot') n.shots++;
        if (e.kind === 'goal' || e.kind === 'behind') n.points += e.kind === 'goal' ? 6 : 1;
        if (e.kind === 'mark') {
          n.marks++;
          if (e.contested) n.contested++;
        }
        if (e.kind === 'kick' || e.kind === 'shot') n.kicks++;
        if (e.kind === 'kick' && b.kind === 'flight') {
          if (upfield(e.side!, b.to) < upfield(e.side!, b.from) - 1) n.back++;
          if (last.to === e.man && last.by === e.other) n.returned++;
          last = { by: e.man!, to: e.other! };
        }
      }
      if (b.kind === 'held' && b.by !== since.by) since = { by: b.by, tick: st.tick };
      if (b.kind !== 'held') since = { by: -1, tick: st.tick };
      if (st.wrap && !wrapped && st.wrap.carrier === since.by) caught.push((st.tick - since.tick) * TICK_S);
      wrapped = st.wrap !== null;
      if (st.phase.kind !== 'play') continue;
      const ball = ballSpot(st);
      n.ticks++;
      const off = st.men.map((m) => dist(m.body.pos, ball));
      if (off.filter((d) => d < LOOK.crowd).length >= 6) n.crowd++;
      if (off.filter((d) => d < LOOK.heap).length > 5) n.heap++;
      for (const m of st.men) {
        const v = dist(m.body.vel, { x: 0, y: 0 });
        n.men++;
        if (v < 0.5) n.still++;
        const way = ways[m.id]!;
        way.push(v > 2.5 ? { x: m.body.vel.x / v, y: m.body.vel.y / v } : { x: 0, y: 0 });
        if (way.length > 12) way.shift();
        const [was, now] = [way[0]!, way[way.length - 1]!];
        if (was.x * now.x + was.y * now.y < -0.6) {
          n.jinks++;
          way.length = 0;
        }
        const near = space(st, m.side, m.body.pos);
        if (m.side === 'home') {
          const o = opponentOf(st, m);
          if (off[m.id]! > LOOK.far && off[o.id]! > LOOK.far) {
            n.far++;
            if (dist(m.body.pos, o.body.pos) < LOOK.pair) n.glued++;
          }
        }
        if (m.side === st.possession && !(b.kind === 'held' && b.by === m.id)) {
          n.gaps++;
          n.gap += near;
          if (near >= LOOK.room) n.room++;
        }
      }
    }
  }
  const pc = (a: number, of: number): number => (100 * a) / Math.max(1, of);
  return {
    glued: pc(n.glued, n.far), gap: n.gap / Math.max(1, n.gaps), room: pc(n.room, n.gaps), control: tenths(control), caught: tenths(caught),
    crowd: pc(n.crowd, n.ticks), heap: pc(n.heap, n.ticks), contested: pc(n.contested, n.marks), spoils: n.spoils / Math.max(1, n.contested), ratio: n.kicks / Math.max(1, n.hands),
    back: pc(n.back, n.kicks), returned: pc(n.returned, n.kicks), still: pc(n.still, n.men), jinks: n.jinks / Math.max(1, (n.men * TICK_S) / 60),
    live: n.ticks * TICK_S, n,
  };
}

/** The same seeds with and without a swap: mean change a run, with its 95% half-width. */
export function compareSwap(home: TeamSheet, away: TeamSheet, seeds: readonly number[], swaps: readonly SwapInput[], side: Side = 'home'): Record<'for' | 'against' | 'margin' | 'marksInside' | 'marksConceded' | 'deepTargets' | 'deepMarks' | 'deepMarksConceded', { before: number; after: number; change: number; within: number }> {
  const them = otherSide(side);
  const read = (t: Tally): number[] => [t.points[side], t.points[them], t.points[side] - t.points[them], t.forwardMarks[side], t.forwardMarks[them], t.deepTargets[side], t.deepMarks[side], t.deepMarks[them]];
  const rows = seeds.map((s) => [read(measure(home, away, [s])), read(measure(home, away, [s], swaps))] as const);
  const col = (i: number) => {
    const n = rows.length;
    const before = rows.reduce((v, r) => v + r[0][i]!, 0) / n;
    const after = rows.reduce((v, r) => v + r[1][i]!, 0) / n;
    const change = after - before;
    const spread = rows.reduce((v, r) => v + (r[1][i]! - r[0][i]! - change) ** 2, 0) / Math.max(1, n - 1);
    return { before, after, change, within: 1.96 * Math.sqrt(spread / n) };
  };
  return { for: col(0), against: col(1), margin: col(2), marksInside: col(3), marksConceded: col(4), deepTargets: col(5), deepMarks: col(6), deepMarksConceded: col(7) };
}

/** When a coach would make a call: his lead between the two, and no more than this long to go, seconds. */
export interface Moment { least: number; most: number; left: number }
/**
 * A call against none on the same seeds, in points and in matches won (a draw is half of one), %. With no
 * `when` it is on from the first bounce and made again whenever it runs out. With one it is made the first
 * time the moment comes, left on, and matches in which it never comes are left out.
 */
export function compareCall(home: TeamSheet, away: TeamSheet, seeds: readonly number[], call: CallKind, when: Moment | null = null): Record<'for' | 'against' | 'margin' | 'won', { before: number; after: number; change: number; within: number }> & { runs: number } {
  const play = (seed: number, calling: boolean): { score: [number, number]; came: boolean } => {
    const inputs: SwapInput[] = [];
    const sim = new AussieSim(home, away, seed, inputs);
    const st = sim.state;
    const score = (): [number, number] => [points(st.score.home), points(st.score.away)];
    let came = false;
    while (!sim.finished) {
      const lead = score()[0] - score()[1];
      const now = !when || (st.phase.kind === 'play' && st.left * TICK_S <= when.left && lead >= when.least && lead <= when.most);
      came ||= now;
      if (calling && now && !st.calls.home && st.overAt === null) inputs.push({ tick: st.tick, side: 'home', a: 0, b: 0, call });
      sim.step();
    }
    return { score: score(), came };
  };
  const rows = seeds.flatMap((seed) => {
    const plain = play(seed, false);
    return plain.came ? [[plain.score, play(seed, true).score] as const] : [];
  });
  const read = (of: (us: number, them: number) => number) => {
    const n = Math.max(1, rows.length);
    const before = rows.reduce((v, [a]) => v + of(...a), 0) / n;
    const after = rows.reduce((v, [, b]) => v + of(...b), 0) / n;
    const spread = rows.reduce((v, [a, b]) => v + (of(...b) - of(...a) - (after - before)) ** 2, 0) / Math.max(1, n - 1);
    return { before, after, change: after - before, within: 1.96 * Math.sqrt(spread / n) };
  };
  return { for: read((u) => u), against: read((_, t) => t), margin: read((u, t) => u - t), won: read((u, t) => (u > t ? 100 : u === t ? 50 : 0)), runs: rows.length };
}
