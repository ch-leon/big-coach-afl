import { describe, expect, it } from 'vitest';
import { AussieLab } from '../../../src/match/aussie/lab/controller';
import { AUSSIE } from '../../../src/match/aussie/knobs';
import { points, type AussieSnapshot } from '../../../src/match/aussie/snapshot';
import { chasing, ruckLoss, settleSwap, swapKey, worth, WORTH, type Bench, type Trouble } from '../../../src/match/aussie/view/hud/coach';
import { askPace, offerFor, settled, wordFor, type Asked } from '../../../src/match/aussie/view/hud/offer';
import { teams } from './match';

const SEEDS = [1, 2, 3, 5, 44];
const lab = (seed: number): AussieLab => new AussieLab({ seed, home: 'local', away: 'mallee', tick: 0, swaps: [] }, () => {});

describe('the bench', () => {
  /** A match with the bench listened to, or not: what it put to him, and what he won by. */
  const coached = (seed: number, take: boolean): { put: { swap: Bench; s: AussieSnapshot; trouble: Trouble | null }[]; margin: number; left: Bench | null } => {
    const host = lab(seed);
    const { runner } = host;
    const put: { swap: Bench; s: AussieSnapshot; trouble: Trouble | null }[] = [];
    const asked: Asked[] = [];
    let looked = -1;
    while (!runner.finished) {
      runner.step();
      const s = runner.cur;
      if (s.phaseAt === looked || !settled(s, s.tick)) continue;
      looked = s.phaseAt;
      const o = offerFor(host, s, runner.history, s.tick, asked);
      if (!o) continue;
      // Nothing said while the goal is still going up.
      expect(offerFor(host, s, runner.history, s.phaseAt, asked)).toBeNull();
      asked.push({ at: s.phaseAt, key: swapKey(o.swap.ours, o.swap.place) });
      put.push({ swap: o.swap, s, trouble: o.trouble });
      if (take) host.swap(o.swap.ours, o.swap.place);
    }
    return { put, margin: points(runner.cur.score.home) - points(runner.cur.score.away), left: settleSwap(host, 'goals') };
  };

  it('speaks at dead balls, a few times a match at most, and only for a swap that comes out ahead on its own card', () => {
    let asked = 0;
    for (const seed of SEEDS) {
      const { put } = coached(seed, false);
      for (const { swap, s, trouble } of put) {
        const chase = swap.how === 'chase';
        // Chasing goals late it may cost something, and the card says so. Any other time it is worth it or it is not said.
        if (chase) {
          expect(chasing(s, 'home', AUSSIE.match.length)).toBe(true);
          expect(swap.net.yours).toBeGreaterThanOrEqual(2);
          expect(worth(swap.net)).toBeGreaterThanOrEqual(-3);
        } else expect(worth(swap.net)).toBeGreaterThan(WORTH);
        expect(ruckLoss(swap.preview)).toBe(0);
        expect(s.clock!.left).toBeGreaterThanOrEqual(25);
        // It says somebody is being beaten only when it moves him, and the one doing it is worse off for it.
        expect(trouble !== null).toBe(swap.how === 'on');
        if (!trouble) continue;
        expect(trouble.marks >= 3 || trouble.goals >= 2).toBe(true);
        expect(s.men[trouble.rival]!.opponent).toBe(trouble.ours);
        expect(swap.ours).toBe(s.men[trouble.ours]!.place);
        const e = swap.preview.ends.find((x) => x.forward === teams.away.men[s.men[trouble.rival]!.place]!.name)!;
        expect(e.after).toBeLessThan(e.before);
      }
      expect(put.length, `seed ${seed}`).toBeLessThanOrEqual(3);
      expect(new Set(put.map((x) => swapKey(x.swap.ours, x.swap.place))).size).toBe(put.length);
      asked += put.length;
    }
    expect(asked).toBeGreaterThan(0);
  }, 20_000);

  it('sees men on the wrong magnets in the first two minutes, and has no more to say about it once they are put right', () => {
    for (const seed of SEEDS) {
      const { put, left } = coached(seed, true);
      expect(put[0]!.swap.how).toBe('set');
      expect(put[0]!.s.clock!.left, `seed ${seed}`).toBeGreaterThan(AUSSIE.match.length - 120);
      expect(left, `seed ${seed}`).toBeNull();
    }
  }, 20_000);

  it('says so when a man is being beaten and there is nobody better, with the call that helps', () => {
    let words = 0;
    for (const seed of SEEDS) {
      const host = lab(seed);
      while (!host.runner.finished) {
        host.runner.step();
        const s = host.runner.cur;
        const w = s.phase === 'dead' && s.tick === s.phaseAt + 30 ? wordFor(host, s, host.runner.history) : null;
        if (!w) continue;
        words++;
        expect(w.head).toMatch(/ has got hold of /);
        expect(w.more).toMatch(/^Nobody better\. Extra back/);
      }
    }
    expect(words).toBeGreaterThan(0);
  }, 20_000);

  // Sixteen matches only catch advice that throws games away. Over 140 (seeds 1 up, every offer taken) it was
  // worth 4.0 points a match, give or take 3.4: help, and not a match on its own.
  it('does not throw matches away for him', () => {
    const changes: number[] = [];
    for (let seed = 1; seed <= 16; seed++) {
      const heard = coached(seed, true);
      if (heard.put.length) changes.push(heard.margin - coached(seed, false).margin);
    }
    expect(changes.length).toBeGreaterThan(3);
    const mean = changes.reduce((a, c) => a + c, 0) / changes.length;
    const spread = Math.sqrt(changes.reduce((a, c) => a + (c - mean) ** 2, 0) / (changes.length - 1));
    expect(mean).toBeGreaterThan(-1.96 * spread / Math.sqrt(changes.length));
  }, 30_000);

  it('gives the coach his seconds before the ball goes up', () => {
    // 30 ticks are 1.5 s of match: slowed to a quarter, they take the six.
    expect(askPace(30, 6000, 1)).toBeCloseTo(0.25);
    expect(askPace(30, 6000, 2)).toBeCloseTo(0.125);
    expect(askPace(400, 6000, 1)).toBe(1);
  });
});
