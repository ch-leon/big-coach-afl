// What the men do with themselves near the ball: nobody stands and watches one land beside him or roll
// away from him, nobody stands in front of a set shot, and nobody on the wrong side hangs round a goal party.
import { describe, expect, it, vi } from 'vitest';
import { dist, type Vec } from '../../../src/match/core/vec';
import { goalOf } from '../../../src/match/aussie/ground';
import { SPOTS, TEAMS } from '../../../src/match/aussie/sheets';
import { AussieSim } from '../../../src/match/aussie/sim';
import type { AussieState, Ball } from '../../../src/match/aussie/state';

const { local, mallee } = TEAMS as Record<string, (typeof TEAMS)[string]>;
vi.setConfig({ testTimeout: 40_000 });

function watch(seeds: number, see: (st: AussieState, was: Ball, seed: number) => void): void {
  for (let seed = 1; seed <= seeds; seed++) {
    const sim = new AussieSim(local!, mallee!, seed);
    for (;;) {
      const was = sim.state.ball;
      sim.step();
      if (sim.finished) break;
      see(sim.state, was, seed);
    }
  }
}
/** How far along the line from `a` to `b` a man is, and how far off it. */
function along(a: Vec, b: Vec, p: Vec): { on: number; off: number } {
  const long = dist(a, b);
  const [x, y] = [(b.x - a.x) / long, (b.y - a.y) / long];
  return { on: (p.x - a.x) * x + (p.y - a.y) * y, off: Math.abs((p.x - a.x) * y - (p.y - a.y) * x) };
}

describe('a man near the ball', () => {
  it('always does something about a kick that comes down beside him', () => {
    let kicks = 0;
    const idle: string[] = [];
    watch(12, (st, was, seed) => {
      if (was.kind !== 'flight' || was.what !== 'kick' || st.ball === was || st.tick - was.t0 < was.ticks || st.phase.kind === 'dead') return;
      kicks++;
      for (const m of st.men) if (!m.act && st.tick >= m.stunned && dist(m.body.pos, was.to) <= 1.2) idle.push(`seed ${seed} tick ${st.tick} man ${m.id}`);
    });
    expect(kicks).toBeGreaterThan(400);
    expect(idle).toEqual([]);
  });

  it('goes for a loose one if he is the nearest who can, and turns for it if he has run past', () => {
    // Eight ticks running that the nearest man is no closer to it than he was.
    let long = 0;
    let loose = 0;
    let man = -1;
    let gap = 0;
    let slack = 0;
    watch(24, (st) => {
      const b = st.ball;
      if (st.phase.kind !== 'play' || b.kind !== 'loose') {
        man = -1;
        return;
      }
      loose++;
      const near = st.men.filter((m) => st.tick >= m.stunned).reduce((a, m) => (dist(m.body.pos, b.at) < dist(a.body.pos, b.at) ? m : a));
      const d = dist(near.body.pos, b.at);
      slack = near.id === man && d >= 1 && d <= 6 && d >= gap - 0.02 ? slack + 1 : 0;
      if (slack === 8) long++;
      man = near.id;
      gap = d;
    });
    expect(loose).toBeGreaterThan(2000);
    // It was more than one a match when nobody turned for it.
    expect(long).toBeLessThanOrEqual(3);
  });
});

describe('a set shot and a goal', () => {
  it('has only the man on the mark between the kicker and the goals once he has walked back', () => {
    let shots = 0;
    let seen = 0;
    watch(16, (st) => {
      const s = st.carry?.setShot;
      if (!s || st.ball.kind !== 'held' || st.tick !== s.run) return;
      const kicker = st.men[st.ball.by]!;
      shots++;
      seen += st.men.filter((m) => {
        if (m === kicker || m.job === 'mark') return false;
        const { on, off } = along(kicker.body.pos, goalOf(kicker.side), m.body.pos);
        return on > 0 && on < dist(kicker.body.pos, goalOf(kicker.side)) - 1 && off < 3;
      }).length;
    });
    expect(shots).toBeGreaterThan(40);
    expect(seen / shots).toBeLessThan(0.1);
  });

  it('leaves the scorer to his mates: the men he beat keep two and a half metres off', () => {
    let ticks = 0;
    let near = 0;
    watch(16, (st) => {
      const star = st.men.find((m) => m.act?.kind === 'cheer');
      if (!star || st.phase.kind !== 'dead' || st.tick - st.phase.start <= 20 || st.tick - st.phase.start >= 68) return;
      ticks++;
      if (st.men.some((m) => m.side !== star.side && dist(m.body.pos, star.body.pos) < 2.5)) near++;
    });
    expect(ticks).toBeGreaterThan(1500);
    expect(near / ticks).toBeLessThan(0.03);
  });

  it('counts twelve spots a side, whoever starts on them', () => {
    const sim = new AussieSim(local!, mallee!, 1);
    for (const side of ['home', 'away'] as const) expect(sim.state.men.filter((m) => m.side === side).map((m) => m.spot).sort((a, b) => a - b)).toEqual(SPOTS.map((_, i) => i));
  });
});
