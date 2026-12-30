import { describe, expect, it, vi } from 'vitest';
import { Runner, replayTo } from '../../../src/match/core/engine';
import { boardOf } from '../../../src/match/aussie/board';
import { AUSSIE } from '../../../src/match/aussie/knobs';
import { exitOf, inside } from '../../../src/match/aussie/ground';
import { playOut } from '../../../src/match/aussie/measure';
import { SPOTS, TEAMS, fitAt, ratingsAt } from '../../../src/match/aussie/sheets';
import { AussieSim } from '../../../src/match/aussie/sim';
import type { SwapInput } from '../../../src/match/aussie/inputs';
import { points, type AussieEvent } from '../../../src/match/aussie/snapshot';

const { local, mallee } = TEAMS as Record<string, (typeof TEAMS)[string]>;
const swing: SwapInput = { tick: 0, side: 'home', a: 0, b: 11 };
const plain = (v: unknown): unknown => JSON.parse(JSON.stringify(v));

/** The whole match of a seed, played once however many tests ask for it. */
const played = new Map<number, AussieEvent[]>();
const eventsOf = (seed: number): AussieEvent[] => {
  if (!played.has(seed)) played.set(seed, playOut(local!, mallee!, seed).events);
  return played.get(seed)!;
};
// Whole matches, on a machine that may be busy.
vi.setConfig({ testTimeout: 30_000 });

describe('the match', () => {
  it('are the same match for the same seed, and another for another', () => {
    const a = playOut(local!, mallee!, 12);
    const b = playOut(local!, mallee!, 12);
    expect(b.events).toEqual(a.events);
    expect(plain(b.sim.snapshot())).toEqual(plain(a.sim.snapshot()));
    expect(playOut(local!, mallee!, 13).events).not.toEqual(a.events);
  });

  it('seek and replay to the same picture, with a swap made part way', () => {
    const swaps: SwapInput[] = [{ ...swing, tick: 200 }];
    const make = (seed: number) => new AussieSim(local!, mallee!, seed, swaps);
    const live = new Runner(make, 5);
    for (let i = 0; i < 1500; i++) live.step();
    const picture = plain(live.cur);
    live.seek(1500);
    expect(plain(live.cur)).toEqual(picture);
    expect(plain(replayTo(make, 5, 1500))).toEqual(picture);
  });

  it('finish, keep everyone and the ball in, and score what the events say', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const sim = new AussieSim(local!, mallee!, seed);
      let astray = 0;
      const n = { home: 0, away: 0 };
      while (!sim.finished) {
        sim.step();
        if (sim.finished) break;
        for (const m of sim.state.men) if (!inside(m.body.pos, -0.1)) astray++;
        for (const e of sim.state.events) if (e.side && (e.kind === 'goal' || e.kind === 'behind')) n[e.side] += e.kind === 'goal' ? 6 : 1;
      }
      expect(astray).toBe(0);
      // Siren to siren by the clock, and a bounce for every goal.
      expect(sim.state.left).toBe(0);
      expect(sim.state.passage).toBeGreaterThanOrEqual(sim.state.score.home.goals + sim.state.score.away.goals);
      expect({ home: points(sim.state.score.home), away: points(sim.state.score.away) }).toEqual(n);
    }
  });

  it('score at the crossing the picture draws', () => {
    let seen = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const sim = new AussieSim(local!, mallee!, seed);
      const air = () => { const b = sim.snapshot().ball; return b.kind === 'air' ? b : null; };
      let flight = air();
      while (!sim.finished) {
        sim.step();
        for (const e of sim.finished ? [] : sim.state.events) if (e.kind === 'goal' && flight) {
          expect(exitOf(flight.from, flight.to)).toMatchObject({ kind: 'goal', side: e.side, at: e.at });
          expect(flight.leaves).toMatchObject({ kind: 'goal', at: e.at });
          seen++;
        }
        flight = air() ?? flight;
      }
    }
    expect(seen).toBeGreaterThan(8);
  });
});

describe('starting again', () => {
  it('is from where the ball went dead: a throw-in, a kick-in, a free on the line, or the middle after a goal and only a goal', () => {
    const n = { 'throw-in': 0, 'kick-in': 0, free: 0, goal: 0 };
    for (let seed = 1; seed <= 12; seed++) {
      const sim = new AussieSim(local!, mallee!, seed);
      let why = '';
      let at = { x: 0, y: 0 };
      let side: string | null = null;
      let full = false;
      let began = 0;
      while (!sim.finished) {
        sim.step();
        if (sim.finished) break;
        for (const e of sim.state.events) {
          if (e.kind === 'goal' || e.kind === 'behind' || e.kind === 'out' || e.kind === 'time') { why = e.kind; at = e.at; side = e.side; full = !!e.full; began = sim.tick; }
          if (e.kind === 'throw-in') {
            expect(why).toBe('out');
            expect(full).toBe(false);
            expect(Math.hypot(e.at.x - at.x, e.at.y - at.y)).toBeLessThan(0.5);
            expect((sim.tick - began) / 20).toBeLessThan(AUSSIE.passage.deadPause + AUSSIE.throwIn.most + AUSSIE.passage.ruckWait + 0.1);
            const both = Object.values(sim.state.rucks).map((id) => sim.state.men[id]!);
            expect(both.map((m) => m.side).sort()).toEqual(['away', 'home']);
            n['throw-in']++;
          }
          if (e.kind === 'free') {
            expect(why).toBe('out');
            expect(full).toBe(true);
            // To a man of the other side, where it went over.
            expect(e.side).not.toBe(side);
            expect(Math.hypot(e.at.x - at.x, e.at.y - at.y)).toBeLessThan(4);
            n.free++;
          }
          if (e.kind === 'kick-in') {
            expect(why).toBe('behind');
            const m = sim.state.men[e.man!]!;
            expect(m.side).not.toBe(side);
            // From his own goal square, on foot.
            expect(m.side === 'home' ? m.body.pos.x : 100 - m.body.pos.x).toBeLessThan(6);
            expect(SPOTS[m.spot]!.x).toBeLessThan(40);
            n['kick-in']++;
          }
          if (e.kind === 'passage' && sim.state.passage > 1) { expect(why).toBe('goal'); n.goal++; }
        }
      }
    }
    expect(Math.min(...Object.values(n))).toBeGreaterThan(5);
  });

  it('gets them set in a few seconds, with the midfield round the circle for the bounce', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const sim = new AussieSim(local!, mallee!, seed);
      while (!sim.finished) {
        sim.step();
        if (sim.finished || !sim.state.events.some((e) => e.kind === 'bounce')) continue;
        const mids = sim.state.men.filter((m) => SPOTS[m.spot]!.position === 'midfielder' || SPOTS[m.spot]!.position === 'ruck');
        for (const m of mids) expect(Math.hypot(m.body.pos.x - 50, m.body.pos.y - 38), `seed ${seed} at ${sim.tick}`).toBeLessThan(11);
      }
    }
  });
});

describe('what a footy crowd would groan at', () => {
  it('never stops play but for a score, a ball out or the siren, and always restarts the way the rules say', () => {
    const AFTER: Record<string, string[]> = { goal: ['passage', 'end'], behind: ['kick-in', 'end'], out: ['throw-in', 'free', 'end'] };
    let stops = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const events = eventsOf(seed);
      let why = '';
      for (const e of events) {
        if (why && ['passage', 'kick-in', 'throw-in', 'free', 'end'].includes(e.kind)) {
          expect(AFTER[why], `seed ${seed} at ${e.tick}`).toContain(e.kind);
          why = '';
          stops++;
        }
        if (e.kind in AFTER) why = e.kind;
        // The siren with a kick to come: nothing after it but the kick, what it does, and the end.
        if (e.kind === 'time') expect(events.filter((x) => x.tick > e.tick).every((x) => ['shot', 'goal', 'behind', 'out', 'end'].includes(x.kind))).toBe(true);
      }
      expect(events[events.length - 1]!.kind).toBe('end');
      expect(events.filter((e) => e.kind === 'end')).toHaveLength(1);
      expect(events.filter((e) => e.kind === 'time').length).toBeLessThan(2);
    }
    expect(stops).toBeGreaterThan(100);
  });

  it('has nobody handballing back and forth on the spot', () => {
    let runs = 0;
    for (let seed = 1; seed <= 20; seed++) {
      let n = 0;
      let last = { man: -1, other: -1 };
      for (const e of eventsOf(seed)) {
        if (e.kind === 'handball') {
          n = e.man === last.other && e.other === last.man ? n + 1 : 0;
          if (n === 2) runs++;
          last = { man: e.man!, other: e.other! };
        } else if (e.kind === 'kick' || e.kind === 'shot' || e.kind === 'mark') last = { man: -1, other: -1 };
      }
    }
    expect(runs).toBeLessThanOrEqual(3);
  });

  it('says a clearance once, with the disposal that made it, after every bounce or throw-in that somebody wins', () => {
    let n = 0;
    for (let seed = 1; seed <= 4; seed++) {
      const events = eventsOf(seed);
      let owed = 0;
      events.forEach((e, i) => {
        if (e.kind === 'tap') owed = 1;
        if (e.kind !== 'clearance') return;
        expect(owed).toBe(1);
        owed = 0;
        const next = events[i + 1]!;
        expect(['kick', 'handball', 'run-bounce']).toContain(next.kind);
        expect([next.tick, next.man]).toEqual([e.tick, e.man]);
        n++;
      });
    }
    expect(n).toBeGreaterThan(15);
  });

  it('hears of a swap made before the first bounce on the first tick', () => {
    const live = new Runner((seed: number) => new AussieSim(local!, mallee!, seed, [swing]), 5);
    live.step();
    live.step();
    expect(live.history.filter((e) => e.kind === 'swap')).toMatchObject([{ tick: 0, side: 'home', man: 0, other: 11 }]);
  });
});

describe('a ball coming down', () => {
  it('has five in the pack at most, and the smalls either side of it', () => {
    let packs = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const sim = new AussieSim(local!, mallee!, seed);
      while (!sim.finished) {
        sim.step();
        const p = sim.state.pack;
        if (sim.finished || !p) continue;
        packs++;
        expect(p.up.length).toBeLessThanOrEqual(AUSSIE.pack.up);
        expect(new Set([...p.up, ...p.crumbs.map((c) => c.man)]).size).toBeLessThanOrEqual(5);
        // One in front of it and one behind, never the pair on one spot.
        if (p.crumbs.length === 2) expect(p.crumbs[0]!.front).not.toBe(p.crumbs[1]!.front);
      }
    }
    expect(packs).toBeGreaterThan(500);
  });
});

describe('the magnet board', () => {
  it('waits for the stoppage, whichever kind it is, then moves both men and their opponents', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 24; seed++) {
      const sim = new AussieSim(local!, mallee!, seed, [{ ...swing, tick: 60 }]);
      let stopped = false;
      while (boardOf(sim.snapshot().men, 'home')[11] !== 0) {
        expect(stopped, `seed ${seed} at ${sim.tick}`).toBe(false);
        sim.step();
        if (sim.tick > 60 && sim.state.phase.kind === 'dead') expect(sim.state.pending.home).toEqual([0, 11]);
        stopped = ['set-up', 'throw-in', 'kick-in', 'free'].includes(sim.snapshot().phase) && sim.tick > 60;
      }
      seen.add(sim.snapshot().phase);
    }
    expect([...seen].sort()).toEqual(['free', 'kick-in', 'set-up', 'throw-in']);
    const sim = new AussieSim(local!, mallee!, 3, [{ ...swing, tick: 60 }]);
    while (boardOf(sim.snapshot().men, 'home')[11] !== 0) sim.step();
    expect(sim.state.events.some((e) => e.kind === 'swap')).toBe(true);
    const board = boardOf(sim.snapshot().men, 'home');
    expect(board[0]).toBe(11);
    expect([...board].sort((a, b) => a - b)).toEqual(SPOTS.map((_, i) => i));
  });

  it('tells the rival nothing: a waiting swap changes no body, ball or roll before the stoppage', () => {
    const with_ = new AussieSim(local!, mallee!, 3, [{ ...swing, tick: 60 }]);
    const without = new AussieSim(local!, mallee!, 3);
    while (without.tick < 100 || without.state.phase.kind === 'play') {
      const a = with_.snapshot();
      const b = without.snapshot();
      expect(a.men).toEqual(b.men);
      expect(a.ball).toEqual(b.ball);
      with_.step();
      without.step();
    }
  });

  it('can be cancelled, and ignores a swap that makes no sense', () => {
    const swaps: SwapInput[] = [{ ...swing, tick: 60 }, { ...swing, tick: 90, cancel: true }, { tick: 95, side: 'home', a: 4, b: 4 }, { tick: 96, side: 'home', a: 2, b: 40 }];
    expect(playOut(local!, mallee!, 3, swaps).events).toEqual(playOut(local!, mallee!, 3).events);
  });

  it('scales the stats by fit and counts height once', () => {
    expect([fitAt('key-defender', 'key-defender'), fitAt('key-defender', 'key-forward'), fitAt('key-defender', 'wing')]).toEqual([1, 0.92, 0.8]);
    const walsh = local!.men[0]!;
    expect(ratingsAt(walsh, 'key-defender').aerial).toBeCloseTo(82 + 4, 9);
    expect(ratingsAt(walsh, 'key-forward').aerial).toBeCloseTo(82 * 0.92 + 4, 9);
    expect(ratingsAt({ ...walsh, cm: 230 }, 'wing').aerial).toBeCloseTo(82 * 0.8 + 6, 9);
  });
});
