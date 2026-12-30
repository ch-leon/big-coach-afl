import { describe, expect, it, vi } from 'vitest';
vi.mock('phaser', () => ({ default: { Scenes: { Events: { SHUTDOWN: 'shutdown' } } } }));
import { recoveryTime } from '../../../src/art/prototype/contact';
import { LiveSim } from '../../../src/match/league/live';
import type { Snapshot } from '../../../src/match/core/snapshot';
import { pictureContext, playerPicture } from '../../../src/match/view/playerPicture';
import { advanceContactAnimation } from '../../../src/match/view/contactAnimation';
import { frameKey, matchCast } from '../../../src/labs/art/trial/frame';
import { matchPose, type PitchPicture } from '../../../src/labs/art/trial/pose';
import { ruckPicture } from '../../../src/labs/art/trial/ruck';
import { TrialView } from '../../../src/labs/art/trial/view';
import { Tiles } from '../../../src/labs/art/trial/tiles';
import { scene, sheet } from './scene';

const sheets = { home: sheet('H'), away: sheet('A') };
const person = [...matchCast(sheets).home.values()][0]!;
const pickup: PitchPicture = { action: 'dummyHalf', left: false, facing: 'front', frame: 2, possession: true, who: person.id };

describe('the drive, the rise and the heel (#2004)', () => {
  it('gives both recoveries the same landing and endpoints while keeping the heel on its mark', () => {
    expect(recoveryTime(.58, 'quick')).toBeGreaterThan(recoveryTime(.58, 'slow'));
    for (const pace of ['quick', 'slow'] as const) {
      for (const t of [0, .32, 1, 1.05]) expect(recoveryTime(t, pace)).toBe(t);
      for (let i = 1; i <= 100; i++) {
        expect(recoveryTime(i / 100, pace)).toBeGreaterThan(recoveryTime((i - 1) / 100, pace));
      }
    }
    for (const facing of ['front', 'back', 'side'] as const) for (let frame = 0; frame <= 5; frame++) {
      const pose = (action: 'ptb' | 'dummyHalf', ruck: 'quick' | 'slow') =>
        matchPose(person.look, { ...pickup, facing, action, frame, ruck }, 0);
      const q = pose('ptb', 'quick'), s = pose('ptb', 'slow');
      expect(q.centre).toEqual(s.centre);
      expect(q.far.ankle).toEqual(s.far.ankle);
      expect(q.near.ankle).toEqual(s.near.ankle);
      if (frame === 0 || frame === 5) {
        expect(q).toEqual(s);
        expect(pose('dummyHalf', 'quick')).toEqual(pose('dummyHalf', 'slow'));
      } else {
        expect(q.neck).not.toEqual(s.neck);
        expect(pose('dummyHalf', 'quick').centre[1]).toBeLessThan(pose('dummyHalf', 'slow').centre[1]);
      }
    }
    expect(frameKey(person, { ...pickup, ruck: 'slow' }, 0, 88))
      .not.toBe(frameKey(person, { ...pickup, ruck: 'quick' }, 0, 88));
  });

  it('uses only the named players at the mark and yields to travel, a new action and the whistle', () => {
    const p = { ...pickup, possession: false, action: 'idle' as const };
    const player = { side: 'home' as const, slot: 6, who: p.who, x: 49, y: 20, headX: 1, pose: 'idle', speed: 0 };
    const s: Snapshot = { tick: 20, players: [player], phase: { kind: 'ruck', since: 19 }, ruckPace: 'quick',
      ball: { x: 50, y: 20, lift: 1, holder: { side: 'home', slot: 7 } }, events: [], label: '' };
    const dh = { ...player, ruckRole: 'scoop' as const };
    const marker = { ...player, side: 'away' as const, ruckRole: 'marker' as const };
    expect(ruckPicture(p, dh, s)).toMatchObject({ ruck: 'scoop', possession: false });
    const { ruckPace: _pace, ...ordinary } = s;
    expect(ruckPicture(p, dh, ordinary).ruck).toBe('scoop');
    expect(ruckPicture(p, marker, s)).toMatchObject({ ruck: 'marker', possession: false });
    for (const other of [player, { ...dh, x: 22 }, { ...dh, binned: true }, { ...marker, side: player.side }]) {
      expect(ruckPicture(p, other, s)).toBe(p);
    }
    for (const busy of [{ ...p, action: 'call' as const }, { ...p, strideFrame: 1 }, { ...p, possession: true }]) {
      expect(ruckPicture(busy, dh, s)).toBe(busy);
    }
    expect(ruckPicture(p, dh, { ...s, phase: { kind: 'play', since: 20 } })).toBe(p);
  });

  it('honours motion changes on a paused ruck and keeps one ball through the roll', () => {
    const preference = { matches: false };
    vi.stubGlobal('window', { matchMedia: () => preference });
    const output = scene({ contact: true });
    const view = new TrialView(output.surface, sheets);
    const frames = vi.spyOn(Tiles.prototype, 'prepare');
    try {
      view.drawing.select(88);
      const sim = new LiveSim(sheets.home, sheets.away, 1);
      let previous = sim.snapshot();
      while (sim.tick < 4000 && !sim.finished) {
        sim.step();
        const now = sim.snapshot();
        if (previous.ruckPace && previous.ball.holder && now.ball.flight?.via === 'roll') {
          const draw = (s: Snapshot, reduced: boolean) => {
            preference.matches = reduced;
            frames.mockClear();
            view.draw(previous, s, 1);
            expect(view.drawing.report().reason).toBe('trial');
            const pictures = frames.mock.calls.map(([, , p]) => p);
            expect(pictures.filter(p => p.possession).length + Number(output.ballSprite.visible)).toBe(1);
            return pictures;
          };
          const heel = draw(previous, false).find(p => p.action === 'ptb');
          expect(heel?.ruck).toBe(previous.ruckPace);
          expect(draw(previous, true).some(p => p.ruck)).toBe(false);
          expect(draw(previous, false).find(p => p.action === 'ptb')).toEqual(heel);
          for (const reduced of [true, false]) {
            expect(draw(now, reduced).some(p => p.possession)).toBe(false);
            expect(output.ballSprite.visible).toBe(true);
          }
          return;
        }
        previous = now;
      }
      throw new Error('No paced roll in the recorded passage');
    } finally {
      frames.mockRestore();
      view.drawing.dispose(false);
      vi.unstubAllGlobals();
    }
  });

  it('reconstructs effort and assignments on actual rucks with no earlier pictures', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 6 && seen.size < 5; seed++) {
      const sim = new LiveSim(sheets.home, sheets.away, seed);
      while (!sim.finished && seen.size < 5) {
        sim.step();
        const s = sim.snapshot();
        if (s.wrestle?.metres && s.contact) {
          const state = advanceContactAnimation(null, s);
          expect(state?.drive?.metres).toBe(s.wrestle.metres);
          seen.add('drive');
        }
        if (s.ruckPace) expect(s.phase?.kind).toBe('ruck');
        for (const e of s.events) {
          if (e.kind !== 'quick-ptb' && e.kind !== 'slow-ptb') continue;
          expect(s.ruckPace + '-ptb').toBe(e.kind);
          seen.add(e.kind);
        }
        for (const player of s.players) {
          if (!player.ruckRole) continue;
          expect(s.contact?.releaseTick).toBeDefined();
          expect(s.players.some(p => p.pose === 'ptb')).toBe(true);
          const p = playerPicture(player, player, s.tick, s.ball.holder, 1, pictureContext(s));
          if (ruckPicture(p, player, s).ruck === player.ruckRole) seen.add(player.ruckRole);
        }
      }
    }
    expect([...seen].sort()).toEqual(['drive', 'marker', 'quick-ptb', 'scoop', 'slow-ptb']);
  });
});
