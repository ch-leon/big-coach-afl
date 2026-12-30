// The three calls: they start at once, end when they say, change what is on the ground within seconds, and
// each has a price. What they are worth in points takes hundreds of pairs to see; the readings are in the
// tuning reference.
import { describe, expect, it, vi } from 'vitest';
import { Runner } from '../../../src/match/core/engine';
import { callSuits } from '../../../src/match/aussie/board';
import { upfield, type Side } from '../../../src/match/aussie/ground';
import { addInput, parseSwaps, swapsText, type SwapInput } from '../../../src/match/aussie/inputs';
import { ballSpot } from '../../../src/match/aussie/jobs';
import { playOut } from '../../../src/match/aussie/measure';
import { SPOTS, TEAMS } from '../../../src/match/aussie/sheets';
import { AussieSim } from '../../../src/match/aussie/sim';
import type { CallKind } from '../../../src/match/aussie/snapshot';

const { local, mallee, even, even2 } = TEAMS as Record<string, (typeof TEAMS)[string]>;
const call = (tick: number, kind: CallKind | 'drop', side: Side = 'home'): SwapInput => ({ tick, side, a: 0, b: 0, call: kind });
const plain = (v: unknown): unknown => JSON.parse(JSON.stringify(v));
const seeds = (n: number): number[] => Array.from({ length: n }, (_, i) => i + 1);
vi.setConfig({ testTimeout: 40_000 });

/** A match with `kind` asked for again whenever nothing is on, read a tick at a time. */
function kept(seed: number, kind: CallKind | null, see: (sim: AussieSim) => void): void {
  const list: SwapInput[] = [];
  const sim = new AussieSim(even!, even2!, seed, list);
  while (!sim.finished) {
    if (kind && !sim.state.calls.home && sim.state.overAt === null) list.push(call(sim.tick, kind));
    sim.step();
    if (!sim.finished) see(sim);
  }
}

describe('a call', () => {
  it('is on by the next tick, says so, and is over when it is dropped, changed or the siren goes', () => {
    const { sim, events } = playOut(local!, mallee!, 4, [call(300, 'slow'), call(400, 'slow'), call(500, 'extra'), call(700, 'drop'), call(900, 'slow')]);
    const said = events.filter((e) => e.kind === 'call' || e.kind === 'call-off').map((e) => [e.tick, e.kind, e.call, e.why]);
    expect(said).toEqual([
      [301, 'call', 'slow', undefined], [501, 'call-off', 'slow', 'changed'], [501, 'call', 'extra', undefined],
      [701, 'call-off', 'extra', 'dropped'], [901, 'call', 'slow', undefined], [sim.state.overAt, 'call-off', 'slow', 'siren'],
    ]);
    expect(events.filter((e) => e.kind === 'call').every((e) => e.side === 'home')).toBe(true);
    expect(sim.snapshot().calls).toEqual({ home: null, away: null });
  });

  it('is part of the match like any other input: played again, wound back or sent in a link it comes out the same', () => {
    const list = [call(0, 'extra'), call(620, 'long'), { tick: 700, side: 'home' as const, a: 0, b: 11 }, call(2400, 'slow'), call(3000, 'drop')];
    const a = playOut(local!, mallee!, 6, list);
    expect(playOut(local!, mallee!, 6, parseSwaps(swapsText(list))).events).toEqual(a.events);
    expect(playOut(local!, mallee!, 6, []).events).toEqual(playOut(local!, mallee!, 6).events);
    expect(a.events).not.toEqual(playOut(local!, mallee!, 6).events);
    const live = new Runner((seed: number) => new AussieSim(local!, mallee!, seed, list), 6);
    for (let i = 0; i < 2600; i++) live.step();
    const picture = plain(live.cur);
    live.seek(2600);
    expect(plain(live.cur)).toEqual(picture);
  });

  it('sits beside a swap made on the same tick, and the last word on a tick is the one that counts', () => {
    const swap: SwapInput = { tick: 90, side: 'home', a: 0, b: 11 };
    let all = addInput([], swap);
    all = addInput(all, call(90, 'long'));
    all = addInput(all, call(90, 'slow'));
    expect(swapsText(all)).toBe('90.0.11,90.slow');
    expect(swapsText(addInput(all, { ...swap, a: 1 }))).toBe('90.slow,90.1.11');
    expect(swapsText(addInput([call(0, 'long'), { ...swap, tick: 0 }], { ...swap, tick: 0, a: 1, b: 2 }))).toBe('0.long,0.0.11,0.1.2');
    expect(parseSwaps('5.shout,6.long,-1.slow')).toEqual([call(6, 'long')]);
  });
});

describe('what they do to the ground', () => {
  it('Go long: the next three into the 50 are for the key forwards, and then it is over', () => {
    let on = 0;
    let tall = 0;
    for (const seed of seeds(12)) {
      const { events } = playOut(even!, even2!, seed, [call(200, 'long')]);
      const off = events.find((e) => e.kind === 'call-off')!;
      // Some days they do not get it in there three times.
      if (off.why === 'siren') continue;
      expect(off.why).toBe('done');
      const into = events.filter((e) => e.kind === 'kick' && e.side === 'home' && e.inside50 && e.tick > 200 && e.tick <= off.tick);
      expect(into).toHaveLength(3);
      on += 3;
      tall += into.filter((e) => SPOTS[e.toSpot!]!.position === 'key-forward').length;
    }
    expect(on).toBeGreaterThan(24);
    expect(tall / on).toBeGreaterThan(0.85);
  });

  it('Extra back: the named small forward is behind the ball within seconds, and their men up forward have company', () => {
    let late = 0;
    let n = 0;
    for (const seed of seeds(8)) {
      const sim = new AussieSim(even!, even2!, seed, [call(400, 'extra')]);
      while (sim.tick < 401) sim.step();
      const man = sim.state.men[sim.state.calls.home!.man!]!;
      expect(SPOTS[man.spot]!.position).toBe('small-forward');
      for (let i = 0; i < 160; i++) sim.step();
      for (let i = 0; i < 600; i++) {
        sim.step();
        if (sim.state.phase.kind !== 'play' || upfield('home', ballSpot(sim.state)) < 40) continue;
        n++;
        if (upfield('home', man.body.pos) > upfield('home', ballSpot(sim.state))) late++;
      }
    }
    expect(n).toBeGreaterThan(500);
    expect(late / n).toBeLessThan(0.12);
  });

  it('Slow it down: more of the clock with the ball, more of the kicks marked, fewer metres and fewer shots at both ends', () => {
    const read = (kind: CallKind | null) => {
      const r = { held: 0, kicks: 0, marks: 0, metres: 0, shots: 0 };
      for (const seed of seeds(14)) kept(seed, kind, ({ state: st }) => {
        if (st.phase.kind === 'play' && st.possession === 'home') r.held++;
        for (const e of st.events) {
          if (e.kind === 'shot') r.shots++;
          if (e.side !== 'home') continue;
          if (e.kind === 'kick') { r.kicks++; r.metres += e.metres!; }
          if (e.kind === 'mark' && !e.intercept) r.marks++;
        }
      });
      return r;
    };
    const [was, now] = [read(null), read('slow')];
    expect(now.held).toBeGreaterThan(was.held * 1.05);
    expect(now.marks / now.kicks).toBeGreaterThan(was.marks / was.kicks);
    expect(now.metres / now.kicks).toBeLessThan(was.metres / was.kicks);
    expect(now.shots).toBeLessThan(was.shots);
  });
});

describe('when to make one', () => {
  it('lights up for the right moment and not the wrong one', () => {
    expect([callSuits('extra', 9, 100, 0), callSuits('extra', 9, 300, 0), callSuits('extra', -9, 100, 0), callSuits('extra', 40, 100, 0)]).toEqual([true, false, false, false]);
    expect([callSuits('slow', 3, 60, 0), callSuits('slow', -3, 60, 0)]).toEqual([true, false]);
    expect([callSuits('long', -12, 200, 0), callSuits('long', 0, 200, 20), callSuits('long', 9, 200, 0)]).toEqual([true, true, false]);
  });
});
