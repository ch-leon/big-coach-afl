import { describe, expect, it } from 'vitest';
import { compareSwap, looks, measure } from '../../../src/match/aussie/measure';
import { TEAMS } from '../../../src/match/aussie/sheets';

// Wide bands on few seeds, so this catches a broken match and not a tuning change. The
// readings to tune from come from `npm run aussie` on hundreds, and so does what a swap is worth in
// points: that takes two hundred pairs to see.
describe('what the match is judged on', () => {
  const seeds = (n: number, from = 1): number[] => Array.from({ length: n }, (_, i) => from + i);

  it('is a game of kicks, marks and scores between even sides, six to eight minutes long', () => {
    const t = measure(TEAMS.even!, TEAMS.even2!, seeds(20));
    const each = (n: number): number => n / t.runs;
    expect(each(t.kicks)).toBeGreaterThan(48);
    expect(each(t.marks)).toBeGreaterThan(24);
    expect(each(t.tackles)).toBeGreaterThan(16);
    expect(each(t.tackles)).toBeLessThan(42);
    expect(t.goals / (t.goals + t.behinds)).toBeGreaterThan(0.45);
    expect(t.goals / (t.goals + t.behinds)).toBeLessThan(0.65);
    expect(each(t.goals)).toBeGreaterThan(4.8);
    expect(each(t.goals)).toBeLessThan(9);
    // Nobody sits through half a match without one.
    expect([...t.dry].sort((a, b) => a - b)[Math.floor(t.runs / 2)]).toBeLessThan(200);
    expect(t.seconds / t.runs / 60).toBeGreaterThan(6);
    expect(t.seconds / t.runs / 60).toBeLessThan(8);
    expect([t.switches, t.rebounds, t.grabs, t.intercepts, t.spoils].every((n) => n > 0)).toBe(true);
  }, 60_000);

  it('looks like footy: room to lead into, few in the pack, and time to see who has it', () => {
    const l = looks(TEAMS.even!, TEAMS.even2!, seeds(12));
    expect(l.glued).toBeLessThan(30);
    expect(l.gap).toBeGreaterThan(4.2);
    expect(l.gap).toBeLessThan(6);
    expect(l.heap).toBeLessThan(1);
    expect(l.control[1]).toBeGreaterThanOrEqual(1);
    expect(l.control[1]).toBeLessThan(1.6);
    expect(l.ratio).toBeGreaterThan(1.4);
    expect(l.ratio).toBeLessThan(2.2);
    expect(l.contested).toBeGreaterThan(12);
    expect(l.contested).toBeLessThan(25);
    expect(l.spoils).toBeGreaterThan(1);
    expect(l.back).toBeLessThan(8);
    expect(l.returned).toBeLessThan(1);
  }, 60_000);

  it('gives a swing something at one end and costs something at the other', () => {
    const s = compareSwap(TEAMS.local!, TEAMS.mallee!, seeds(36), [{ tick: 0, side: 'home', a: 0, b: 11 }]);
    expect(s.deepMarks.change).toBeGreaterThan(s.deepMarks.within);
    expect(s.deepMarksConceded.change).toBeGreaterThan(s.deepMarksConceded.within);
  }, 60_000);
});
