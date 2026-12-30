import { describe, expect, it, vi } from 'vitest';
import type { AussieSnapshot } from '../../../src/match/aussie/snapshot';
import { Director, MOMENT_FEEL, type Direction } from '../../../src/match/aussie/view/moment';
import { ticksOf } from './match';

// These play whole matches, and the machine may be busy.
vi.setConfig({ testTimeout: 30000 });
const FRAME = 1 / 60;
interface Shot extends Direction { time: number }
/** A match as the scene plays it: the pace is how much of each frame's time the match gets. */
function play(all: readonly AussieSnapshot[], { calm = false, speed = 1, from = 0, to = all.length - 1 } = {}): Shot[] {
  const d = new Director(calm);
  const out: Shot[] = [];
  for (let i = 0; i <= from + 1; i++) d.see(all[i]!);
  let i = from + 1;
  let alpha = 0;
  let frames = 0;
  while (i <= to && frames++ < 400000) {
    const time = i - 1 + alpha;
    const way = d.update(time, FRAME, speed);
    out.push({ ...way, time });
    alpha += way.pace * speed * FRAME * 20;
    while (alpha >= 1 && i <= to) {
      alpha -= 1;
      i++;
      if (i <= to) d.see(all[i]!);
    }
  }
  return out;
}
const marks = (all: readonly AussieSnapshot[]): NonNullable<AussieSnapshot['contest']>[] => {
  const out = new Map<number, NonNullable<AussieSnapshot['contest']>>();
  for (const s of all) if (s.contest?.kind === 'mark' && new Set(s.contest.men.map((m) => s.men[m]!.side)).size > 1) out.set(s.contest.lands, s.contest);
  return [...out.values()];
};

describe('slowing down', () => {
  it('is for a ball coming down on a pack, slow by the time it gets there, and no more than once in twelve seconds', () => {
    for (const seed of [1, 2]) {
      const all = ticksOf(seed);
      const shots = play(all);
      const landings = marks(all).map((c) => c.lands);
      const slow = shots.filter((s) => s.pace < 0.55 && s.pace > 0);
      const runs = slow.filter((s, i) => i === 0 || s.time - slow[i - 1]!.time > 20).map((s) => landings.find((l) => l >= s.time)!);
      expect(runs.length).toBeGreaterThan(5);
      runs.slice(1).forEach((l, i) => expect((l - runs[i]!) / 20).toBeGreaterThanOrEqual(MOMENT_FEEL.every));
      for (const s of shots) if (s.pace < 0.99 && s.pace > 0) {
        const near = landings.some((l) => s.time > l - 11.01 && s.time < l + 17.01);
        expect(near, `slow at ${s.time}`).toBe(true);
      }
      // The match is not made much longer by it.
      expect(shots.length * FRAME).toBeLessThan((all.length / 20) * 1.12);
    }
  });
  it('gives nothing away before it is taken: the same pace whoever has won it, and however', () => {
    const taken = new Map<string, Set<string>>();
    for (const seed of [1, 2, 3]) {
      const all = ticksOf(seed);
      const shots = play(all);
      const shape = (l: number): string => [10, 8, 6, 4, 2, 0.5].map((b) => {
        const s = shots.filter((x) => x.pace > 0 && x.time <= l - b).slice(-1)[0]!;
        return ((s.pace - 1) / 0.06).toFixed(0);
      }).join();
      for (const c of marks(all)) {
        const way = shape(c.lands);
        // The ones it lets go by at full pace are not in this.
        if (way.endsWith(',0')) continue;
        const k = c.stageOnly.outcome + (c.stageOnly.grab ? ' grab' : '');
        taken.set(k, (taken.get(k) ?? new Set()).add(way));
      }
    }
    expect(taken.size).toBeGreaterThan(2);
    // One frame's difference in when it starts is all there is between them.
    const starts = [...taken.values()].flatMap((v) => [...v]).map((v) => v.split(',').map(Number));
    for (const a of starts) for (const [i, v] of a.entries()) expect(Math.abs(v - starts[0]![i]!)).toBeLessThanOrEqual(1);
    // And turning over what every contest has been settled as changes nothing: not the pace, nor which of them is slowed.
    const all = ticksOf(1);
    const lie = all.map((s) => (s.contest ? { ...s, contest: { ...s.contest, stageOnly: { outcome: 'spoil' as const, winner: null, loser: null, grab: !s.contest.stageOnly.grab } } } : s));
    const quiet = (x: readonly AussieSnapshot[]): AussieSnapshot[] => x.map((s) => (s.events.some((e) => e.kind === 'mark') ? { ...s, events: [] } : s));
    expect(play(quiet(lie))).toEqual(play(quiet(all)));
  });
  it('hangs on longer, and slower, for a big grab, and only once he has it', () => {
    let seen = 0;
    for (const seed of [1, 2]) {
      const all = ticksOf(seed);
      for (const s of play(all)) {
        if (s.pace <= 0 || s.pace > MOMENT_FEEL.pack - 0.05) continue;
        seen++;
        expect(all.some((x) => x.tick <= s.time && x.tick > s.time - 18 && x.events.some((e) => e.kind === 'mark' && e.grab))).toBe(true);
      }
    }
    expect(seen).toBeGreaterThan(20);
  });
});

describe('a jolt', () => {
  it('stops the picture for a blink and shakes it no more than four px, for a big tackle or a big grab', () => {
    const all = ticksOf(1);
    const shots = play(all);
    let stops = 0;
    let run = 0;
    for (const s of shots) {
      expect(Math.hypot(s.shake.x, s.shake.y)).toBeLessThanOrEqual(4);
      if (s.pace === 0) {
        if (run++ === 0) stops++;
        const at = all.slice(Math.max(0, Math.floor(s.time) - 1), Math.floor(s.time) + 1);
        expect(at.some((x) => x.events.some((e) => e.grab) || x.men.some((m) => m.act?.kind === 'tackle' && m.act.hit === x.tick))).toBe(true);
      } else {
        if (run) expect(run * FRAME).toBeLessThan(0.12);
        run = 0;
      }
    }
    expect(stops).toBeGreaterThan(2);
    expect(stops).toBeLessThan(20);
    const shaking = shots.filter((s) => s.shake.x !== 0 || s.shake.y !== 0).length;
    expect(shaking / stops).toBeLessThanOrEqual(8);
  });
});

describe('leave it alone', () => {
  it('with less motion asked for, or above normal speed', () => {
    const all = ticksOf(1);
    for (const o of [{ calm: true }, { speed: 2 }]) {
      for (const s of play(all, { ...o, to: 1200 })) expect([s.pace, s.lean, s.shake.x, s.shake.y]).toEqual([1, 0, 0, 0]);
    }
  });
  it('after a seek back there is nothing left over, and paused it does not shake', () => {
    const all = ticksOf(1);
    const c = marks(all)[0]!;
    const d = new Director(false);
    for (let i = 0; i <= c.lands; i++) d.see(all[i]!);
    expect(d.update(c.lands - 0.5, FRAME, 1).pace).toBeLessThan(0.6);
    expect(d.update(c.lands, 0, 1).shake).toEqual({ x: 0, y: 0 });
    for (let i = 0; i < 20; i++) d.see(all[i]!);
    expect(d.update(19, FRAME, 1)).toEqual({ pace: 1, lean: 0, shake: { x: 0, y: 0 } });
  });
});
