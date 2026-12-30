import { describe, expect, it } from 'vitest';
import { makeRng } from '../../../src/utils/rng';
import { applyAussie } from '../../../src/match/aussie/knobs';
import { draw, handballReaches, kickOnTarget, looseChances, markTable, normal, pairChance, ruckWins, shotChance, transfer } from '../../../src/match/aussie/contests';

const sum = (t: Record<string, number>): number => Object.values(t).reduce((n, v) => n + v, 0);
const at = (metres: number, wide = 0) => ({ x: 100 - metres, y: 38 + wide });

describe('contest tables', () => {
  it('is the tuning reference for an even mark once A3 turns the free kick row on', () => {
    const undo = applyAussie({ 'mark.free': 7 });
    try {
      const t = markTable({ edge: 0 });
      for (const [k, v] of Object.entries({ attacker: 26, defender: 13, spoil: 45, drop: 9, free: 7 })) expect(t[k as keyof typeof t]).toBeCloseTo(v, 9);
    } finally { undo(); }
  });

  it('shares the missing free kick row out in proportion until then', () => {
    const t = markTable({ edge: 0 });
    expect(sum(t)).toBeCloseTo(100, 9);
    expect(t.attacker / t.defender).toBeCloseTo(26 / 13, 9);
  });

  it('moves one point for two of Aerial, stops at ten, and takes it from the other man', () => {
    const even = markTable({ edge: 0 });
    const up = markTable({ edge: 10 });
    expect(up.attacker - even.attacker).toBeCloseTo(5, 9);
    expect(even.defender - up.defender).toBeCloseTo(5, 9);
    expect(up.spoil).toBeCloseTo(even.spoil, 9);
    expect(markTable({ edge: 80 }).attacker).toBeCloseTo(markTable({ edge: 20 }).attacker, 9);
  });

  it('never goes below nothing or off 100, however crowded', () => {
    for (let ea = 0; ea <= 4; ea++) for (let ed = 0; ed <= 5; ed++) for (const edge of [-90, -15, 0, 15, 90]) for (const front of [-1, 0, 1]) {
      const t = markTable({ edge, front, runUp: front, extraAttackers: ea, extraDefenders: ed });
      expect(sum(t)).toBeCloseTo(100, 6);
      expect(Math.min(...Object.values(t))).toBeGreaterThanOrEqual(0);
    }
    expect(markTable({ edge: 0, extraDefenders: 1 }).attacker).toBeCloseTo(markTable({ edge: 0 }).attacker - 9, 9);
  });

  it('refuses a broken table and never transfers more than there is', () => {
    expect(() => normal({ a: -1, b: 5 })).toThrow();
    expect(() => normal({ a: 0, b: 0 })).toThrow();
    expect(transfer({ a: 3, b: 5 }, 'a', 'b', 10)).toEqual({ a: 0, b: 8 });
    expect(transfer({ a: 3, b: 5 }, 'a', 'b', -2)).toEqual({ a: 5, b: 3 });
  });

  it('draws each row as often as the table says', () => {
    const rng = makeRng(4);
    const t = markTable({ edge: 0 });
    const n = { attacker: 0, defender: 0, spoil: 0, drop: 0, free: 0 };
    for (let i = 0; i < 20000; i++) n[draw(t, rng)]++;
    for (const k of Object.keys(n) as (keyof typeof n)[]) expect(Math.abs(n[k] / 200 - t[k])).toBeLessThan(1.2);
    expect(n.free).toBe(0);
  });
});

describe('the loose ball', () => {
  const c = (id: number, metres: number, ground = 60) => ({ id, metres, ground });
  it("is the spec's three-man example", () => {
    const got = looseChances([c(1, 1), c(2, 1.1), c(3, 1.2)]);
    expect(got.map((x) => x.chance)).toEqual([expect.closeTo(34 + 1 / 3, 9), expect.closeTo(33 + 1 / 3, 9), expect.closeTo(32 + 1 / 3, 9)]);
  });
  it('does not care what order the men are passed in', () => {
    const men = [c(9, 0.7, 72), c(2, 1.4), c(5, 1.1, 51)];
    expect(looseChances([men[2]!, men[0]!, men[1]!])).toEqual(looseChances(men));
  });
  it('never punishes a man for getting closer', () => {
    let last = -1;
    for (let m = 2; m >= 0; m -= 0.1) {
      const mine = looseChances([c(1, m), c(2, 1), c(3, 0.6, 80)])[0]!.chance;
      expect(mine).toBeGreaterThanOrEqual(last - 1e-9);
      last = mine;
    }
  });
  it('caps skill at fifteen points and gives a lone man the lot', () => {
    expect(pairChance(c(1, 1, 99), c(2, 1, 20))).toBe(65);
    expect(looseChances([c(4, 1.9)])).toEqual([{ id: 4, chance: 100 }]);
  });
});

describe('kicks, taps and shots', () => {
  it('keeps the spec baselines for a 60-rated player', () => {
    expect([8, 15, 28].map((m) => kickOnTarget(m, 60, false))).toEqual([90, 76, 60]);
    expect(kickOnTarget(15, 70, true)).toBeCloseTo(76 - 15 + 4, 9);
    expect(handballReaches(5, 60, false)).toBe(92);
    expect(handballReaches(9, 60, true)).toBe(63);
    expect([ruckWins(0), ruckWins(20), ruckWins(200), ruckWins(-200)]).toEqual([50, 60, 75, 25]);
    expect([8, 15, 25, 35].map((m) => shotChance(at(m), 'home', 60, 'set'))).toEqual([92, 87, 73, 42]);
  });
  it('takes off up to twenty-four for angle, seven on the run and fourteen for a snap', () => {
    expect(shotChance(at(0, 18), 'home', 60, 'set')).toBeCloseTo(87 - 24, 9);
    expect(shotChance(at(15), 'home', 60, 'run')).toBe(80);
    expect(shotChance(at(15), 'home', 60, 'snap')).toBe(73);
    expect(shotChance({ x: 15, y: 38 }, 'away', 70, 'set')).toBe(92);
  });
});
