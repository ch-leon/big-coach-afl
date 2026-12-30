// The crowd, the scoreboard flash and the catch marks follow Reduce Motion during a match
// (#1778), as the weather does (tests/fx/atmosphereMotion.test.ts). Phaser does not run
// under node, so stand-ins take the place of the pictures and the clock.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => {
  class Scene {}
  return { default: { Scene, BlendModes: {}, Scenes: { Events: {} }, Textures: { FilterMode: {} }, Math: {} } };
});
/** The last state the scoreboard was asked to paint. */
const painted = vi.hoisted(() => ({ state: undefined as BoardState | undefined }));
vi.mock('../../src/art/match/scoreboard', async (original) => {
  const real = await original<typeof import('../../src/art/match/scoreboard')>();
  const drawScoreboard: typeof real.drawScoreboard = (state, ...rest) => {
    painted.state = state;
    return real.drawScoreboard(state, ...rest);
  };
  return { ...real, drawScoreboard };
});

import type { BoardState } from '../../src/art/match/scoreboard';
import { flagFrameName, flagSpot } from '../../src/art/match/crowd';
import { kitFromColors } from '../../src/art/match/kit';
import { ContestLayer } from '../../src/match/view/contestLayer';
import type { SimEvent, Snapshot } from '../../src/match/core/snapshot';
import { MatchOfficials } from '../../src/scenes/matchOfficials';
import { MatchScene } from '../../src/scenes/MatchScene';
import type { MatchEvent } from '../../src/sim/events';

/** The phone's setting.. */
let query: { matches: boolean };
beforeEach(() => {
  query = { matches: false };
  vi.stubGlobal('window', { matchMedia: () => query });
});
afterEach(() => vi.unstubAllGlobals());

/** Every flag in the stands shares one tick, so a held flag is one frame over and over. */
function crowd(score: { home: number; away: number }) {
  const scene = new MatchScene() as unknown as {
    time: { now: number };
    home: { clubId: string };
    playback: { score: typeof score };
    crowdReact(event: MatchEvent): void;
    onFinished(args: { result: { homeScore: number; awayScore: number; events: MatchEvent[] }; skipped: boolean }): void;
    officials: unknown;
    crowdBobs: unknown[];
    mood: { home: number; away: number; wave?: number; rise?: number };
    moodUntil: { home: number; away: number };
    groanMood: { home: number; away: number };
    stadiumWind(): number;
    animateCrowd(): void;
  };
  let frame = '';
  const bob = { x: 200, y: 0, setFrame: () => undefined };
  const flag = {
    x: flagSpot(bob).x, y: 0, flipX: false,
    setFrame: (f: string) => { frame = f; },
    setFlipX: (value: boolean) => { flag.flipX = value; },
  };
  scene.time = { now: 60_000 };
  scene.officials = { latest: { score, ball: { holder: { side: 'home', slot: 0 }, lift: 0 } } };
  scene.crowdBobs = [{ bob, seat: { r: 0.4, along: 0.5 }, member: 0, side: 'home', y: 0, flag, flagY: 0 }];
  const tick = () => {
    scene.time.now += 220;
    scene.animateCrowd();
    return frame;
  };
  return { scene, tick, flag, bob, flown: (n = 6) => new Set(Array.from({ length: n }, tick)) };
}

describe('the crowd and Reduce Motion', () => {
  it('takes a skipped golden-point comeback from the result, clearing the parked lead and skipped cheers', () => {
    const parked = { home: 0, away: 4 };
    const { scene, tick } = crowd(parked);
    scene.home = { clubId: 'BEN' };
    scene.playback = { score: parked };
    const events: MatchEvent[] = [
      { t: 4, teamId: 'CAV', kind: 'big-hit' },
      { t: 4, teamId: 'BEN', kind: 'try' },
      { t: 5, teamId: 'BEN', kind: 'field-goal' },
      { t: 5, teamId: '', kind: 'full-time', detail: 'golden-point' },
    ];
    for (const e of events) scene.crowdReact(e);
    scene.onFinished({ skipped: true, result: { homeScore: 5, awayScore: 4, events } });
    tick();
    expect(scene.mood).toMatchObject({ home: 1, away: 0, rise: 0 });
    expect(scene.moodUntil.away).toBe(0);
    expect(scene.groanMood).toEqual({ home: 0, away: 0.95 });
    expect(scene.playback.score).toEqual({ home: 0, away: 4 });
  });

  it('leaves neither side celebrating a skipped draw, even after a late try', () => {
    const { scene, tick } = crowd({ home: 4, away: 0 });
    scene.home = { clubId: 'BEN' };
    const events: MatchEvent[] = [
      { t: 4, teamId: 'CAV', kind: 'try' },
      { t: 5, teamId: '', kind: 'full-time' },
    ];
    for (const e of events) scene.crowdReact(e);
    scene.onFinished({ skipped: true, result: { homeScore: 4, awayScore: 4, events } });
    tick();
    expect(scene.mood).toMatchObject({ home: 0, away: 0, rise: 1 });
    expect(scene.groanMood).toEqual({ home: 0, away: 0 });
  });

  it('takes the wind from the current match, including a Lab reseed, without drifting off the hand', () => {
    const { scene, flag, bob, flown } = crowd({ home: 0, away: 0 });
    const wind = vi.spyOn(scene, 'stadiumWind');
    for (const direction of [-1, 1, -1, 1]) {
      wind.mockReturnValue(direction);
      query.matches = true;
      expect(flown()).toEqual(new Set([flagFrameName(2)]));
      expect(flag.flipX).toBe(direction < 0);
      expect(flag.x).toBe(flagSpot(bob, direction < 0).x);
      query.matches = false;
      expect(flown().size).toBe(3);
    }
    wind.mockReturnValue(0);
    expect(flown()).toEqual(new Set([flagFrameName(0)]));
  });

  it('holds the flags still when it comes on mid-match, and waves them again when it goes off', () => {
    const { scene, flown } = crowd({ home: 6, away: 0 });
    scene.mood.home = 1;
    scene.moodUntil.home = Infinity;
    expect(flown().size).toBe(3);
    query.matches = true;
    expect(flown()).toEqual(new Set([flagFrameName(2)]));
    query.matches = false;
    expect(flown().size).toBe(3);
  });

  it('stops a wave already going round, starts none, and lets them start again after', () => {
    const { scene, tick } = crowd({ home: 30, away: 0 });
    tick();
    tick();
    expect(scene.mood.wave).toBeGreaterThan(0);
    query.matches = true;
    tick();
    expect(scene.mood.wave).toBeUndefined();
    scene.time.now += 120_000;
    tick();
    expect(scene.mood.wave).toBeUndefined();
    query.matches = false;
    tick();
    expect(scene.mood.wave).toBeDefined();
  });
});

describe('the scoreboard flash and Reduce Motion', () => {
  /** `show` draws the score `ms` on and says whether the word is lit. */
  function board() {
    const time = { now: 0 };
    const image: object = new Proxy({}, { get: () => () => image });
    const context = { createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData: () => undefined };
    const scene = {
      time,
      add: { image: () => image, sprite: () => image },
      textures: { get: () => ({ getContext: () => context, refresh: () => undefined }) },
    };
    const art = { canvas: (key: string) => key, texture: (key: string) => key };
    const officials = new MatchOfficials(scene as never, art as never, {
      kits: { home: kitFromColors(['#1144aa', '#ffffff'], 'home'), away: kitFromColors(['#aa2211', '#111111'], 'away') },
      toWorld: (x: number, y: number) => ({ x, y }),
      tags: ['AAA', 'BBB'], shadowKey: 'shadow', offsetX: 0, boardDepth: 0,
    } as never) as unknown as { drawBoard(score: readonly [number, number]): void };
    const show = (score: readonly [number, number], ms = 0) => {
      time.now += ms;
      officials.drawBoard(score);
      return painted.state?.flash?.on;
    };
    return { show };
  }

  it('holds the word lit when it comes on mid-flash, and flashes again when it goes off', () => {
    const { show } = board();
    show([0, 0]);
    expect(show([4, 0])).toBe(true);
    expect(show([4, 0], 280)).toBe(false);
    query.matches = true;
    expect([show([4, 0]), show([4, 0], 280), show([4, 0], 280)]).toEqual([true, true, true]);
    query.matches = false;
    expect([show([4, 0]), show([4, 0], 280)]).toEqual([false, true]);
  });
});

describe('the catch marks and Reduce Motion', () => {
  it('stops the rays spreading when it comes on mid-catch, and spreads them when it goes off', () => {
    const rays: number[] = [];
    const graphics = () => {
      const g = { setDepth: () => g, clear: () => undefined, lineStyle: () => undefined, lineBetween: (x: number) => void rays.push(x) };
      return g;
    };
    const layer = new ContestLayer({ add: { graphics } } as never, 100, -79_999);
    const snap = { players: [{ side: 'home', slot: 0, x: 50, y: 34, headX: 1 }], ball: { holder: null } } as unknown as Snapshot;
    layer.note({ tick: 1, kind: 'intercept', text: '', side: 'home', slot: 0 } as SimEvent, snap);
    /** How far the rays start from the catcher, `ms` later. */
    const gap = (ms: number) => {
      rays.length = 0;
      layer.update(ms, 1, (x, y) => ({ x, y }), () => ({ x: 100, y: 100 }));
      return Math.max(...rays) - 100;
    };
    expect(gap(60)).toBeGreaterThan(24);
    query.matches = true;
    expect([gap(30), gap(30)]).toEqual([24, 24]);
    query.matches = false;
    expect(gap(30)).toBeGreaterThan(24);
  });
});
