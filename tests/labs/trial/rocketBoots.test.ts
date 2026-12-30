import { expect, it, vi } from 'vitest';
vi.mock('phaser', () => ({ default: { Scenes: { Events: { SHUTDOWN: 'shutdown' } } } }));
import { LiveSim } from '../../../src/match/league/live';
import { DEFAULT_HOME, DEFAULT_AWAY, labSheet, withPlays } from '../../../src/match/lab/sheets';
import { DEFAULT_ROTATION } from '../../../src/match/league/bench';
import { LEGS_ENERGY } from '../../../src/match/league/fatigue';
import { ImpactTurf } from '../../../src/labs/art/trial/impactTurf';
import type { Snapshot } from '../../../src/match/core/snapshot';
import { TrialView } from '../../../src/labs/art/trial/view';
import { scene } from './scene';

it('gives the planted receiver one rare picture on a real catch, live and on seek (#2034)', () => {
  const side = (club: string) => withPlays({ ...labSheet(club), rotation: DEFAULT_ROTATION }, undefined);
  const sheets = { home: side(DEFAULT_HOME), away: side(DEFAULT_AWAY) };
  const sim = new LiveSim(sheets.home, sheets.away, 1, {
    touchJudges: true, scuffles: { mode: 'occasional' }, energy: LEGS_ENERGY.fresh, weather: 'clear', calls: [],
  });
  while (sim.tick < 2126 && !sim.finished) sim.step();
  const before = sim.snapshot();
  sim.step();
  const now = sim.snapshot();
  const contest = now.bombContest!;
  expect(contest?.players[1]).toMatchObject({ side: 'away', who: 'Wade Fullbrook' });
  const preference = { matches: false };
  vi.stubGlobal('window', { matchMedia: () => preference });
  const world = scene();
  const view = new TrialView(world.surface, sheets);
  const rockets = vi.spyOn(ImpactTurf.prototype, 'rockets');
  const wings = vi.spyOn(ImpactTurf.prototype, 'wings');
  try {
    view.drawing.select(88);
    const saved = structuredClone(now);
    const paint = (previous: Snapshot, current: Snapshot, speed: number) => {
      rockets.mockClear();
      wings.mockClear();
      view.draw(previous, current, 1, speed);
      expect(view.drawing.renderReason).toBe('trial');
      return [rockets.mock.calls.length, wings.mock.calls.length];
    };
    expect(paint(before, now, 1)).toEqual([1, 0]);
    const live = rockets.mock.calls[0]!;
    expect(live[2]).toBe(0);
    expect(paint(now, now, 2)).toEqual([1, 0]);
    expect(rockets.mock.calls[0]).toEqual(live);
    const close = { ...now, score: { home: 6, away: 6 }, clock: { ...now.clock!, half: 2 } };
    expect(paint(close, close, 1)).toEqual([0, 1]);
    const released = { ...now, bombContest: { ...contest, releasedTick: now.tick } };
    expect(paint(released, released, 1)).toEqual([0, 0]);
    preference.matches = true;
    expect(paint(now, now, 1)).toEqual([0, 0]);
    expect(now).toEqual(saved);
  } finally {
    rockets.mockRestore();
    wings.mockRestore();
    view.drawing.dispose(false);
    vi.unstubAllGlobals();
  }
});
