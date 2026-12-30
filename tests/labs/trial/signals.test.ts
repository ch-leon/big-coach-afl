import { describe, expect, it, vi } from 'vitest';
vi.mock('phaser', () => ({ default: { Scenes: { Events: { SHUTDOWN: 'shutdown' } } } }));
import { TrialView } from '../../../src/labs/art/trial/view';
import { Tiles } from '../../../src/labs/art/trial/tiles';
import { scene, sheet } from './scene';
import { DEFAULT_AWAY, DEFAULT_HOME, labSheet, withPlays } from '../../../src/match/lab/sheets';
import { DEFAULT_ROTATION } from '../../../src/match/league/bench';
import { LEGS_ENERGY } from '../../../src/match/league/fatigue';
import type { PlayerSnap, Snapshot } from '../../../src/match/core/snapshot';
import { LiveSim } from '../../../src/match/league/live';
import { LIVE } from '../../../src/match/league/live/knobs';
import { signals } from '../../../src/match/view/support';
import { DefensiveReplay } from '../../../src/match/view/highlights';
import { savePicture, signalPicture, type Signal } from '../../../src/labs/art/trial/signals';
import { buildKit } from '../../../src/art/match/kit';
import { appearanceFor } from '../../../src/art/prototype/player';
import { drawFrame, frameKey, uniform } from '../../../src/labs/art/trial/frame';
import { matchPose, type PitchPicture } from '../../../src/labs/art/trial/pose';
import type { TeamSheet } from '../../../src/sim/events';

const person = uniform('home', 'A', buildKit(0x19304d, 0xef3146, 'v'), appearanceFor('A', 'halfback'));
const travel: PitchPicture = { who: 'A', action: 'run', strideFrame: 2, frame: 2, facing: 'front', left: false, possession: false };
function passage(dir: 1 | -1 = 1) {
  const c: PlayerSnap = { side: 'home', slot: 5, pose: 'run', who: 'C', speed: 5, headX: dir, x: 40, y: 34, caughtTick: 20, freeRun: true };
  const runner: PlayerSnap = { ...c, who: 'A', slot: 1, x: c.x - 2 * dir, y: 42 };
  const cover: PlayerSnap = { ...c, who: 'D', side: 'away', slot: 0, x: c.x + 12 * dir, headX: -dir };
  const chase: PlayerSnap = { ...c, who: 'E', side: 'away', slot: 3, x: c.x - 7 * dir };
  const s: Snapshot = {
    players: [c, runner, cover, chase], phase: { kind: 'play', since: 19 }, openRun: { dir, through: false },
    tick: 26, label: '', events: [], attacking: 'home', ball: { x: c.x, y: c.y, lift: 1, holder: { side: 'home', slot: 5 } },
  };
  return { c, runner, cover, chase, s };
}

describe('reading an overlap in open play (#2005)', () => {
  it('can ask and be ignored, then chase a real break in either direction with no previous frame', () => {
    for (const dir of [1, -1] as const) {
      const { s, runner, cover, chase } = passage(dir);
      const read = signals(s)!;
      expect(read).toEqual({ ask: runner, warn: cover });
      const ask = (mirror: number) => signalPicture(travel, runner, read, mirror, s.ball).signal;
      expect(new Set([ask(1), ask(-1)])).toEqual(new Set(['ask', 'askBack']));
      const warning = (mirror: number) => signalPicture(travel, cover, read, mirror, s.ball).signal;
      expect(new Set([warning(1), warning(-1)])).toEqual(new Set(['point', 'pointBack']));
      for (const action of ['guard', 'tackle', 'receive', 'call', 'blowing', 'wrongFoot'] as const) {
        const busy = { ...travel, action };
        expect(signalPicture(busy, runner, read, 1, s.ball)).toBe(busy);
      }
      expect(signals(structuredClone(s))).toEqual(read);
      expect(signalPicture(travel, { ...runner, who: 'replacement' }, read, 1, s.ball)).toBe(travel);
      s.tick = 41;
      expect(signals(s)).toBeUndefined();
      expect(s.ball.holder?.slot).toBe(5);
      s.openRun!.through = true;
      expect(signals(s)).toEqual({ chase });
      chase.x = 40 - dir * 3;
      expect(signals(s)).toBeUndefined();
    }
  });

  it('sees a marked runner behind the ball and rejects a defender sprinting away from the play', () => {
    for (const dir of [1, -1] as const) {
      const { c, runner, chase, s } = passage(dir);
      runner.x = c.x - 6 * dir;
      chase.x = c.x - dir;
      chase.y = runner.y;
      chase.headX = -dir;
      expect(signals(s)).toBeUndefined();
      chase.x = c.x - 2 * dir;
      chase.y = c.y + 9;
      chase.headX = .6 * dir;
      chase.headY = .8;
      s.openRun!.through = true;
      s.tick = 41;
      expect(signals(s)).toBeUndefined();
      chase.headY = -.8;
      expect(signals(s)).toEqual({ chase });
    }
  });

  it('respects the live marking radius on both sides, including a tired defender', () => {
    for (const dir of [1, -1] as const) {
      const { s, runner, chase } = passage(dir);
      // Alongside the runner and outside his lane. At exactly the boundary
      // the ordinary pass is still available. Inside it, no offer or warning.
      chase.x = runner.x;
      chase.y = runner.y + LIVE.markedM;
      chase.blown = true;
      expect(signals(s)?.ask).toBe(runner);
      chase.y -= .1;
      expect(signals(s)).toBeUndefined();
      delete chase.freeRun;
      expect(signals(s)?.ask).toBe(runner);
    }
  });

  function lab(seed: number) {
    const side = (club: string) => withPlays({ ...labSheet(club), rotation: DEFAULT_ROTATION }, undefined);
    return new LiveSim(side(DEFAULT_HOME), side(DEFAULT_AWAY), seed, {
      touchJudges: true, scuffles: { mode: 'occasional' }, energy: LEGS_ENERGY.fresh, weather: 'clear', calls: [],
    });
  }

  it('keeps a real open call but withdraws both marked offers on revision 64', () => {
    const sim = lab(5);
    for (const [tick, name] of [[130, 'Wiremu Goalby'], [4194, 'Wade Trylingham'], [4968, 'Sonny Tamihana']] as const) {
      while (sim.tick < tick && !sim.finished) sim.step();
      const snap = sim.snapshot();
      const runner = snap.players.find(p => p.who === name)!;
      expect(runner.freeRun).toBe(true);
      const ask = signals(snap)?.ask;
      if (tick === 130) expect(ask).toBe(runner);
      else {
        const distance = Math.min(...snap.players.filter(p => p.side !== runner.side && p.freeRun)
          .map(p => Math.hypot(p.x - runner.x, p.y - runner.y)));
        expect(distance).toBeGreaterThan(4);
        expect(distance).toBeLessThan(LIVE.markedM);
        expect(ask).not.toBe(runner);
      }
    }
  }, 30_000);

  it.each([[55, 'play'], [158, 'tackle']] as const)('yields the intercepted pass on seed %i to the next %s', (seed, phase) => {
    const sim = lab(seed);
    let before = sim.snapshot();
    while (!sim.finished && sim.tick < 4000) {
      sim.step();
      const s = sim.snapshot();
      if (!s.events.some(e => e.kind === 'intercept')) { before = s; continue; }
      const interceptor = before.ball.flight?.receiver;
      expect(before.ball.flight?.via).toBe('pass');
      expect(signals(before)).toBeUndefined();
      expect(s.phase?.kind).toBe(phase);
      expect(interceptor).toMatchObject(s.ball.holder!);
      // The first receiver steps on the catch. The other is wrapped immediately.
      expect(phase === 'play' ? s.interception?.player : s.contact?.carrier).toEqual(interceptor);
      const replay = new DefensiveReplay();
      expect(replay.step(s, false)).toBeNull();
      expect(replay.step({ ...s, tick: s.tick + 1, events: [], phase: { kind: 'ruck', since: s.tick + 1 } }, false)?.call.label).toBe('Replay intercept');
      expect(signals(s)).toBeUndefined();
      return;
    }
    throw new Error('No intercepted pass in this passage');
  });

  it('stays quiet for an unavailable man, a covered pass, a scripted decoy or a whistle', () => {
    const cases: Array<(p: ReturnType<typeof passage>) => void> = [
      p => { p.runner.x = 41; }, p => { p.runner.x = 31; }, p => { p.runner.y = 47; },
      p => { p.runner.blown = true; }, p => { p.runner.binned = true; }, p => { delete p.runner.freeRun; },
      p => { p.runner.interchanging = true; }, p => { p.cover.y = 42; },
      p => { p.cover.x = 43; p.cover.y = 42; },
      p => { p.chase.x = 37; p.chase.y = 42; },
      p => { p.s.phase!.kind = 'half-time'; }, p => { p.s.ball.holder = null; }, p => { delete p.s.openRun; },
      p => { p.s.attacking = 'away'; }, p => { p.s.tick = 22; },
      p => { p.s.setPlay = { runner: { who: 'C', side: 'home', slot: 5 }, decoys: [{ who: 'A', side: 'home', slot: 1 }] }; },
    ];
    for (const change of cases) {
      const p = passage();
      change(p);
      expect(signals(p.s), String(change)).toBeUndefined();
    }
  });

  it('changes only the upper body, uses distinct art and keeps the foot plant in both views', () => {
    const moves: Signal[] = ['ask', 'askBack', 'point', 'pointBack', 'chase', 'saveLift', 'saveFist', 'saveDrop'];
    for (const facing of ['front', 'side', 'back'] as const) for (const left of [true, false]) {
      const p = { ...travel, facing, left };
      const base = matchPose(person.look, p, 1);
      const keys = new Set<string>();
      const normal = drawFrame(person, p, 1, 88).data;
      for (const signal of moves) {
        const pic = { ...p, signal };
        keys.add(frameKey(person, pic, 1, 88));
        const q = matchPose(person.look, pic, 1);
        expect([q.hip, q.near, q.far]).toEqual([base.hip, base.near, base.far]);
        if (signal === 'ask' || signal === 'askBack') {
          expect(q.free.wrist[1]).toBeLessThan(q.neck[1] - 20);
          expect(q.free.wrist[0]).toBeGreaterThan(q.neck[0] + 28);
        }
        if (signal === 'saveFist') {
          expect(q.farHand).toBe('fist');
          expect(q.free.wrist[1]).toBeLessThan(q.neck[1] - 23);
        }
        if (signal === 'askBack') expect(q.look).toBe('behind');
        if (signal === 'pointBack') expect(q.nearHand).toBe('point');
        const pixels = drawFrame(person, pic, 1, 88).data;
        expect(pixels.some((c, i) => c !== normal[i])).toBe(true);
      }
      expect(keys.size).toBe(moves.length);
    }
  });

  it('salutes once after release and never takes a man out of a live assignment (#2008)', () => {
    const { s, runner } = passage();
    s.phase = { kind: 'set-piece', since: s.tick - 10 };
    runner.heldUpRelease = s.tick;
    const show = (age: number) => savePicture(travel, runner, { ...s, tick: s.tick + age });
    expect(show(-1)).toBe(travel);
    expect(show(0).signal).toBe('saveLift');
    expect(show(4).signal).toBe('saveFist');
    expect(show(8).signal).toBe('saveDrop');
    expect(show(12)).toBe(travel);
    for (const change of [{ who: 'replacement' }, { pose: 'down' }, { binned: true }, { interchanging: true }, { absent: true }]) {
      expect(savePicture(travel, { ...runner, ...change }, s)).toBe(travel);
    }
    for (const kind of ['play', 'ruck', 'tackle', 'half-time', 'full-time']) {
      expect(savePicture(travel, runner, { ...s, phase: { ...s.phase, kind } })).toBe(travel);
    }
    s.ball.holder = runner;
    expect(show(5)).toBe(travel);
  });

  it('draws the same support on a cold seek and steps aside for reduced motion', () => {
    const teams = { home: sheet('H'), away: sheet('A') };
    const sim = new LiveSim(teams.home, teams.away, 1);
    const preference = { matches: false };
    vi.stubGlobal('window', { matchMedia: () => preference });
    const stage = scene({ contact: true });
    const view = new TrialView(stage.surface, teams);
    const frames = vi.spyOn(Tiles.prototype, 'prepare');
    try {
      view.drawing.select(88);
      let prev = sim.snapshot();
      while (!sim.finished && sim.tick < 2000) {
        sim.step();
        const s = sim.snapshot();
        const runner = signals(s)?.ask;
        if (!runner) { prev = s; continue; }
        const draw = (previous: Snapshot) => {
          frames.mockClear();
          view.draw(previous, s, 1);
          expect(view.drawing.report().reason).toBe('trial');
          const pictures = frames.mock.calls.map(([, , p]) => p);
          expect(pictures.filter(p => p.possession)).toHaveLength(1);
          return pictures.filter(p => p.signal).map(p => ({ who: p.who, signal: p.signal }));
        };
        const live = draw(prev);
        expect(live.some(p => p.who === runner.who && p.signal?.startsWith('ask'))).toBe(true);
        expect(draw(s)).toEqual(live);
        preference.matches = true;
        expect(draw(s)).toEqual([]);
        preference.matches = false;
        expect(draw(s)).toEqual(live);
        return;
      }
      throw new Error('No outside runner in this passage');
    } finally {
      frames.mockRestore();
      view.drawing.dispose(false);
      vi.unstubAllGlobals();
    }
  });

  it('reads a watched match without affecting even one headless outcome', () => {
    const team = (name: string): TeamSheet => ({ clubId: name, name, attack: 60, defense: 60, kicking: 60, fitness: 60, colors: ['#111', '#eee'] });
    const create = () => new LiveSim(team('H'), team('A'), 1);
    const watched = create(), plain = create();
    const evidence = new Set<string>();
    for (let tick = 0; tick < 1100 && !watched.finished; tick++) {
      watched.step();
      plain.step();
      const s = watched.snapshot();
      const read = signals(s);
      if (read?.ask) evidence.add('ask');
      if (read?.warn) evidence.add('warn');
      if (s.events.length || plain.tickEvents.length) expect(s.events).toEqual(plain.tickEvents);
    }
    expect(watched.snapshot()).toEqual(plain.snapshot());
    expect(evidence).toContain('ask');
  });
});
