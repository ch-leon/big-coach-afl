import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('phaser', () => ({ default: { Scenes: { Events: { SHUTDOWN: 'shutdown' } } } }));
import { landingTick } from '../../../src/art/prototype/contact';
import { TrialView } from '../../../src/labs/art/trial/view';
import { ImpactTurf } from '../../../src/labs/art/trial/impactTurf';
import { TRY_LANDING } from '../../../src/labs/art/trial/tryDive';
import { standing } from '../../../src/labs/art/trial/standing';
import type { PitchPicture } from '../../../src/labs/art/trial/pose';
import { advanceContactAnimation, type ContactAnimation } from '../../../src/match/view/contactAnimation';
import { LiveSim } from '../../../src/match/league/live';
import type { PlayerSnap, Snapshot } from '../../../src/match/core/snapshot';
import { scene, sheet } from './scene';

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

/** Record one ground layer's paint operations, including erases between frames. */
function pitch(wetPitch: boolean) {
  const { surface, ballSprite } = scene({ contact: true });
  Object.assign(surface, { wetPitch });
  const marks: number[][] = [];
  const g = surface.add.graphics();
  const layers = vi.spyOn(surface.add, 'graphics').mockReturnValue(g);
  let colour = 0, opacity = 0;
  g.clear = () => { marks.length = 0; return g; };
  g.fillStyle = (c, a = 1) => { colour = c; opacity = a; return g; };
  g.fillRect = (x, y, w, h) => { marks.push([colour, opacity, x, y, w, h]); return g; };
  return { surface, marks, layers, ballSprite };
}

function groundFrame() {
  const sheets = { home: sheet('H'), away: sheet('A') };
  const sim = new LiveSim(sheets.home, sheets.away, 1);
  const opening = sim.snapshot();
  while (!sim.finished && sim.tick < 4000) {
    sim.step();
    const frame = sim.snapshot();
    if (frame.contact?.outcome !== 'tackle') continue;
    const state = advanceContactAnimation(null, frame);
    if (state && landingTick(state) === frame.tick - 2) return { sheets, opening, frame, state };
  }
  throw new Error('No grounded tackle in the opening passage');
}

describe('the patch of grass under the players (#2032)', () => {
  it('fits the splash to the real ruck and keeps a held-up runner clear of the grass', () => {
    const { state } = groundFrame();
    const landed = (releaseTick: number, kind: ContactAnimation['kind'] = 'wrap') => landingTick({
      ...state, kind, variant: kind === 'dominant' ? 'stop' : 'square', resolvedTick: 10,
      contact: { ...state.contact, resolvedTick: 10, releaseTick },
    });
    expect(landed(17)).toBe(12);
    expect(landed(32)).toBe(17);
    expect(landed(32, 'low')).toBe(15);
    expect(landed(32, 'dominant')).toBe(17);
    for (const kind of ['break', 'steal', 'offload'] as const) expect(landed(32, kind)).toBeUndefined();
    expect(landingTick({ ...state, contact: { ...state.contact, outcome: 'held-up' } })).toBeUndefined();
    expect(landingTick({ ...state, phase: 'ptb' })).toBeUndefined();
    expect(landingTick({ ...state, resolvedTick: null })).toBeUndefined();
  });

  it('rebuilds one wet landing from a direct seek, goes quiet in place and clears for the next fixture', () => {
    const motion = { matches: false };
    vi.stubGlobal('window', { matchMedia: () => motion });
    const { sheets, opening, frame } = groundFrame();
    const before = structuredClone(frame);
    for (const wet of [true, false]) {
      const { surface, marks, layers, ballSprite } = pitch(wet);
      const view = new TrialView(surface, sheets);
      view.drawing.select(88);
      const pair = vi.spyOn(view.drawing.tiles!, 'pair');
      const paint = (s: Snapshot) => {
        view.draw(s, s, 1);
        expect(view.drawing.renderReason).toBe('trial');
        return marks.slice();
      };
      const landing = paint(frame);
      expect(landing.some(([colour]) => colour === 0xdbfff8)).toBe(wet);
      expect(landing.some(([colour]) => colour === 0x4e3626)).toBe(!wet);
      expect(landing.length).toBeGreaterThan(4);
      expect(ballSprite.visible).toBe(false);
      expect('wetShorts' in pair.mock.lastCall![0].pose).toBe(wet);
      expect(paint(frame)).toEqual(landing);
      motion.matches = true;
      const quiet = paint(frame);
      expect(quiet).toHaveLength(wet ? 4 : 0);
      expect(paint(opening)).toEqual([]);
      motion.matches = false;
      expect(paint(frame)).toEqual(landing);
      expect(layers).toHaveBeenCalledTimes(1);
      view.drawing.dispose(false);
    }
    expect(frame).toEqual(before);
  });

  it('leaves a low wake behind either dive and clears it before the cheer', () => {
    for (const dir of [-1, 1]) {
      const { surface, marks, layers } = pitch(true);
      const turf = new ImpactTurf(surface, true);
      turf.slide(100, 55, dir, TRY_LANDING - .5);
      expect(marks).toHaveLength(0);
      turf.slide(100, 55, dir, TRY_LANDING + 3);
      const [, , x, , width] = marks[0];
      expect(dir > 0 ? x + width : x).toBe(100 - dir * 4);
      expect(marks.every(([, , , y]) => y > 38 && y < 61)).toBe(true);
      turf.clear();
      turf.slide(100, 55, dir, TRY_LANDING + 3, true);
      expect(marks).toHaveLength(4);
      turf.clear();
      turf.slide(100, 55, dir, TRY_LANDING + 11);
      expect(marks).toHaveLength(0);
      expect(layers).toHaveBeenCalledTimes(1);
      turf.destroy();
    }
  });

  it('lets an idle wet hooker wipe once and never delays a duty or replaces an error reaction', () => {
    const p: PlayerSnap = { side: 'home', slot: 6, who: 'Hooker', headX: 1, pose: 'idle', x: 26, y: 28, speed: 0 };
    const pic: PitchPicture = { who: 'Hooker', action: 'idle', frame: 0, facing: 'front', left: false, possession: false };
    const s: Snapshot = { tick: 20, label: '', events: [], players: [p], attacking: 'home',
      ball: { holder: null, x: 50, y: 34, lift: 0 }, phase: { kind: 'restart', since: 20 } };
    const frames = (wetHooker: boolean, reduced: boolean, who = p, pose = pic) =>
      Array.from({ length: 140 }, (_, i) => standing(pose, who, who, { ...s, tick: i + 20 }, 1, reduced, wetHooker).stand)
        .filter(v => v?.startsWith('wipe'));
    const wipe = frames(true, false);
    expect(wipe).toEqual(['wipeHigh', 'wipeLow', 'wipeHigh', 'wipeLow'].flatMap(v => [v, v, v]));
    expect(frames(false, false)).toEqual([]);
    expect(frames(true, true)).toEqual([]);
    expect(frames(true, false, p, { ...pic, action: 'receive' })).toEqual([]);
    for (const change of [{ speed: 1 }, { react: 'error' as const }, { interchanging: true }, { who: 'New man' }]) {
      expect(frames(true, false, { ...p, ...change })).toEqual([]);
    }
    s.ball.holder = p;
    expect(frames(true, false)).toEqual([]);
    s.ball.holder = null;
    s.phase!.kind = 'play';
    expect(frames(true, false)).toEqual([]);
  });
});
