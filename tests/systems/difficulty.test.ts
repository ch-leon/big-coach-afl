// Normal is the only balance target. Preserve legacy preset and saved multiplier handling.
import { describe, it, expect } from 'vitest';
import {
  DIFFICULTY, DIFFICULTIES, isValidColorPair,
  PLAYER_PRIMARY_COLORS, PLAYER_SECONDARY_COLORS, DEFAULT_PLAYER_COLORS,
} from '../../src/config';
import { createNewGame, getState, setState } from '../../src/core/state';
import { weeklyWages } from '../../src/systems/economy';
import { initLeague, PLAYER_ID } from '../../src/systems/fixtures';
import { FINANCE_STARTING_CASH } from '../../src/data/financeRules';
import { rivalEdge } from '../../src/match/league/spread';
import { injuryChance } from '../../src/match/league/weather';

describe('difficulty multipliers', () => {
  it('normal is the identity', () => {
    expect(DIFFICULTY.normal).toEqual({ wages: 1, injuryRate: 1, rivalEdge: 0, startRating: 0, prize: 1 });
  });

  it.each(DIFFICULTIES)('%s scales starting money', (d) => {
    const s = createNewGame('T', 1, { difficulty: d });
    expect(s.settings.difficulty).toBe(d);
    expect(s.money).toBe(FINANCE_STARTING_CASH[d]);
  });

  it('defaults to normal', () => {
    expect(createNewGame('T', 1).settings.difficulty).toBe('normal');
  });

  it.each(DIFFICULTIES)('%s scales weekly wages', (d) => {
    createNewGame('T', 1, { difficulty: d });
    const base = getState().squad.reduce((n, p) => n + p.wage, 0);
    expect(weeklyWages(getState())).toBe(Math.round(base * DIFFICULTY[d].wages));
  });

  it('Normal gives rivals no extra edge and injuries still reflect player risk', () => {
    expect(rivalEdge('away', 'normal')).toBeUndefined();
    const { injuryRate } = DIFFICULTY.normal;
    expect(injuryChance({ injuryRisk: 100 }, injuryRate)).toBeGreaterThan(injuryChance({ injuryRisk: 0 }, injuryRate));
  });
});

describe('club colours', () => {
  it('initLeague writes the chosen colours to the player club', () => {
    const s = createNewGame('T', 1);
    const league = initLeague(s, ['#c0392b', '#ffffff']);
    expect(league.clubs.find((c) => c.id === PLAYER_ID)?.colors).toEqual(['#c0392b', '#ffffff']);
    setState({});
  });

  it('defaults to the gold/navy kit', () => {
    const league = initLeague(createNewGame('T', 1));
    expect(league.clubs.find((c) => c.id === PLAYER_ID)?.colors).toEqual(DEFAULT_PLAYER_COLORS);
  });

  it('the default pair is valid and every primary has a readable secondary', () => {
    expect(isValidColorPair(...DEFAULT_PLAYER_COLORS)).toBe(true);
    for (const p of PLAYER_PRIMARY_COLORS) {
      expect(PLAYER_SECONDARY_COLORS.some((s) => isValidColorPair(p, s))).toBe(true);
    }
  });

  it('rejects off-palette and low-contrast pairs', () => {
    expect(isValidColorPair('#00ff00', '#1a1a2e')).toBe(false);
    expect(isValidColorPair('#f4d03f', '#f4d03f')).toBe(false);
    expect(isValidColorPair('#1a1a2e', '#1a1a2e')).toBe(false);
  });
});
