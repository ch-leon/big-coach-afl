import { describe, expect, it, vi } from 'vitest';
vi.mock('phaser', () => ({ default: { Scenes: { Events: { SHUTDOWN: 'shutdown' } } } }));
import { FIELD_LENGTH, MID_Y, toFieldPt } from '../../../src/match/core/field';
import type { PlayerSnap, Side, Snapshot } from '../../../src/match/core/snapshot';
import { conversionJudges } from '../../../src/match/view/conversionJudges';
import type { RunOn } from '../../../src/match/view/runOn';
import { breakScene, FT_BEAT, FT_REACT, whistlePicture } from '../../../src/match/view/walkOff';
import { drawFrame, frameKey, matchCast, type HeadStore } from '../../../src/labs/art/trial/frame';
import { interval } from '../../../src/labs/art/trial/intervals';
import { matchPose, type PitchPicture } from '../../../src/labs/art/trial/pose';
import { FrameStore } from '../../../src/labs/art/trial/store';
import { Tiles } from '../../../src/labs/art/trial/tiles';
import { TrialView } from '../../../src/labs/art/trial/view';
import { scene, sheet } from './scene';

function team(side: Side) {
  const source = sheet(side);
  return { ...source, roster: source.roster!.map(e => ({ ...e, id: e.name })), captain: side + ' 1' };
}
const sheets = { home: team('home'), away: team('away') };
const cast = matchCast(sheets);
const captains = { home: sheets.home.captain, away: sheets.away.captain };
function man(side: Side, slot: number, x: number, y: number): PlayerSnap {
  return { who: side + ' ' + slot, side, slot, x, y, headX: 1, pose: 'idle', speed: 0 };
}
function shot(toward: 1 | -1 = 1) {
  const end = toward > 0 ? FIELD_LENGTH : 0;
  const spot = { x: end - toward * 14, y: MID_Y };
  const kicker = man('home', 0, spot.x, spot.y);
  kicker.goalKick = { readyTick: 100, strikeTick: 130, toward };
  const a = man('away', 4, end + 3 * toward, MID_Y);
  const b = man('away', 5, end + 3 * toward, MID_Y + 4);
  const s: Snapshot = {
    tick: 110, label: '', events: [], phase: { kind: 'conversion', since: 80 },
    conversion: { toward, spot }, players: [kicker, a, b],
    ball: { ...spot, holder: { side: 'home', slot: 0 }, lift: 1 },
  };
  return { s, kicker, a, b };
}
function whistle(home = 18, away = 12): Snapshot {
  return {
    tick: 900, phase: { kind: 'full-time', since: 900 }, events: [], label: '', score: { home, away },
    ball: { holder: null, x: 31, y: 20, lift: 0 },
    players: [man('home', 0, 30, 20), man('home', 1, 30, 27), man('away', 0, 38, 20), man('away', 1, 38, 29)],
  };
}

function playback(test: (draw: (s: Snapshot, held?: number, run?: RunOn, speed?: number) => PitchPicture[],
  motion: { matches: boolean }, view: TrialView) => void, setup?: (surface: ReturnType<typeof scene>['surface']) => void) {
  const motion = { matches: false };
  vi.stubGlobal('window', { matchMedia: () => motion });
  const { surface } = scene({ contact: true });
  setup?.(surface);
  const view = new TrialView(surface, sheets);
  const spy = vi.spyOn(Tiles.prototype, 'prepare');
  try {
    view.drawing.select(88);
    test((s, held = 0, run, speed = 1) => {
      const original = structuredClone(s);
      spy.mockClear();
      view.draw(s, s, 1, speed, held, run);
      expect(s).toEqual(original);
      expect(view.drawing.renderReason).toBe('trial');
      return spy.mock.calls.map(([, , p]) => p);
    }, motion, view);
  } finally {
    spy.mockRestore();
    view.drawing.dispose(false);
    vi.unstubAllGlobals();
  }
}

describe('the exchange under the posts (#2070)', () => {
  it.each([1, -1] as const)('faces a real mate and then the kick toward %i, keeping the kicker and flags', toward => {
    playback((draw, motion, view) => {
      const { s, kicker } = shot(toward);
      const at = (tick: number, speed = 1) => {
        s.tick = tick;
        const all = draw(s, 0, undefined, speed);
        expect(all.filter(p => p.possession).map(p => p.who)).toEqual([kicker.who]);
        expect(all.find(p => p.possession)?.gesture).toBeUndefined();
        return all.filter(p => p.gesture);
      };
      expect(at(99)).toEqual([]);
      const calls = at(110);
      expect(calls.map(p => p.gesture?.kind)).toEqual(['call', 'answer']);
      expect(calls[0]!.gesture?.behind).not.toBe(calls[1]!.gesture?.behind);
      expect(at(110, 4)).toEqual(calls);
      expect(at(115).map(p => p.gesture?.beat)).toEqual([3, 3]);
      expect(at(129).map(p => p.gesture?.beat)).toEqual([5, 5]);
      expect(at(130)).toEqual([]);
      expect(at(110)).toEqual(calls);
      expect(conversionJudges(s)?.pose).toBe('ready');
      motion.matches = true;
      expect(at(110)).toEqual([]);
      motion.matches = false;
      view.drawing.select(44);
      expect(at(110)).toEqual([]);
      view.drawing.select(88);
      expect(at(110)).toEqual(calls);
    });
  });

  it('stops for a penalty shot, a decision, an early change of phase or a missing kicker', () => {
    const { s, kicker } = shot();
    const read = (snap: Snapshot) => interval(snap, 0, 1, captains);
    expect(read(s)).toBeDefined();
    expect(read({ ...s, phase: { kind: 'restart', since: s.tick } })).toBeUndefined();
    expect(read({ ...s, ball: { ...s.ball, holder: null } })).toBeUndefined();
    expect(read({ ...s, conversion: { ...s.conversion!, decision: { tick: s.tick, good: false } } })).toBeUndefined();
    const penalty = { ...s };
    delete penalty.conversion;
    expect(read(penalty)).toBeUndefined();
    kicker.goalKick!.toward = -1;
    expect(read(s)).toBeUndefined();
    delete kicker.goalKick;
    expect(read(s)).toBeUndefined();
  });

  it('requires two free defenders in reach, with no call to a hidden or occupied man', () => {
    const { s, a, b } = shot();
    const read = (changes: Partial<PlayerSnap>) =>
      interval({ ...s, players: [s.players[0]!, a, { ...b, ...changes }] }, 0, 1, captains);
    for (const change of [{ y: a.y + 7 }, { y: a.y }, { x: a.x + 4 }, { pose: 'pass' }, { blown: true },
      { binned: true }, { absent: true }, { interchanging: true }, { who: a.who! }]) {
      expect(read(change)).toBeUndefined();
    }
    s.players.pop();
    expect(interval(s, 0, 1, captains)).toBeUndefined();
  });

  it('does not change the stride or reuse a glance pointing the wrong way on a mirrored pitch', () => {
    const { s, a } = shot();
    const pic: PitchPicture = { who: a.who!, action: 'run', strideFrame: 3, frame: 3, facing: 'front', left: false, possession: false };
    const actor = cast.away.get(a.who!)!;
    const natural = matchPose(actor.look, pic, 1);
    const poses = [1, -1].map(dir => interval(s, 0, dir, captains)!(a, pic));
    const keys = poses.map(p => frameKey(actor, p, 1, 88));
    expect(new Set(keys).size).toBe(2);
    for (const p of poses) {
      const q = matchPose(actor.look, p, 1);
      expect([q.hip, q.near, q.far, q.centre]).toEqual([natural.hip, natural.near, natural.far, natural.centre]);
      expect(q.look === 'behind').toBe(p.gesture!.behind);
    }
  });
});

describe('the hill, the final whistle and the walk off (#2070)', () => {
  it.each(['home', 'away'] as const)('uses the real %s result with a frozen clock and gives both sides back to the walk', side => {
    playback((draw, motion, view) => {
      const s = side === 'home' ? whistle() : whistle(4, 10);
      const at = (held: number, speed = 1) => draw(s, held, undefined, speed).filter(p => p.gesture);
      expect(at(0)).toEqual([]);
      const peak = at(21);
      expect(peak).toHaveLength(3);
      expect(peak.find(p => p.gesture?.kind === 'hill')?.who).toBe(captains[side]);
      expect(peak.find(p => p.gesture?.kind === 'applause')?.who).toBe(side + ' 0');
      const down = peak.find(p => p.gesture?.kind === 'knee')!;
      const loser = side === 'home' ? 'away' : 'home';
      expect(down.who).toMatch(new RegExp('^' + loser));
      const actor = cast[loser].get(down.who)!;
      const up = at(FT_BEAT + 1).find(p => p.who === down.who)!;
      const knee = matchPose(actor.look, down, 0);
      const stood = matchPose(actor.look, up, 0);
      expect(knee.near.knee[1]).toBeGreaterThan(stood.near.knee[1] + 15);
      expect(knee.far.ankle).toEqual(stood.far.ankle);
      expect(frameKey(actor, down, 0, 88)).not.toBe(frameKey(actor, up, 0, 88));
      const heads: HeadStore = new FrameStore(8, 150_000);
      for (const p of [down, up, down]) {
        const a = drawFrame(actor, p, 0, 88);
        const b = drawFrame(actor, p, 0, 88, heads);
        expect(b.data.every((v, i) => v === a.data[i])).toBe(true);
      }
      expect(heads.stats().hits).toBeGreaterThan(0);
      expect(at(21, 4)).toEqual(peak);
      expect(at(FT_REACT)).toEqual([]);
      expect(draw(s, FT_REACT + 1).every(p => p.action === 'run')).toBe(true);
      expect(breakScene(s, FT_REACT - 1)!.men.every(m => m.dx === 0 && m.dy === 0)).toBe(true);
      motion.matches = true;
      expect(at(21)).toEqual([]);
      motion.matches = false;
      view.drawing.select(44);
      expect(at(21)).toEqual([]);
      view.drawing.select(88);
      expect(at(21)).toEqual(peak);
    });
  });

  it('chooses visible players with room before the camera has cut to the whistle', () => {
    const s = whistle();
    const captain = s.players[1]!, nearest = s.players[2]!;
    playback(draw => {
      const gestures = () => draw(s, 21).filter(p => p.gesture).map(p => [p.who, p.gesture!.kind]);
      // The captain and the nearest opponent are outside this shot.
      captain.y = 56;
      nearest.y = 61;
      expect(gestures()).toEqual([['home 0', 'hill'], ['away 1', 'knee']]);
      // Both are now in the frame, obscuring one another.
      captain.y = nearest.y = 23;
      captain.x = nearest.x;
      expect(gestures()).toEqual([['home 0', 'hill'], ['away 1', 'knee']]);
    }, surface => {
      const f = toFieldPt(s.players[0]!);
      const { x, y } = surface.fieldToWorld(f.fx, f.fy);
      Object.assign(surface, {
        cameras: { main: { width: 844, height: 390 } },
        whistleFraming: () => ({ cx: x, cy: y + 20, zoom: 2 }),
      });
    });
  });

  it('leaves a draw, a whistle over a held-up pile, a decision and a half-time huddle alone', () => {
    const s = whistle();
    const enabled = (frame: Snapshot) => interval(frame, 21, 1, captains);
    expect(enabled(whistle(18, 18))).toBeUndefined();
    expect(enabled({ ...s, phase: { kind: 'half-time', since: s.tick, golden: true } })).toBeUndefined();
    expect(enabled({ ...s, conversion: { toward: 1, spot: { x: 10, y: 10 }, decision: { tick: s.tick, good: true } } })).toBeUndefined();
    expect(enabled({ ...s, contact: {
      startedTick: s.tick - 1, outcome: 'held-up', releaseTick: s.tick + 5,
      carrier: { side: 'home', slot: 0, who: 'home 0' }, defenders: [{ side: 'away', slot: 0, who: 'away 0' }],
    } })).toBeUndefined();
    playback(draw => {
      const tied = draw(whistle(12, 12), 21);
      expect(tied.every(p => !p.gesture && p.action === 'idle')).toBe(true);
    });
  });

  it('keeps the group picture after a worker Skip without claiming who finished the game', () => {
    playback(draw => {
      const last = whistle();
      const skip = whistlePicture({ ...last, phase: { kind: 'play', since: 820 } }, { home: 4, away: 16 });
      expect(draw(skip, 18).some(p => p.gesture)).toBe(false);
      expect(breakScene(skip, 18)!.men.some(m => m.side === 'away' &&
        ['celebrate', 'point', 'fistPump'].includes(m.action ?? ''))).toBe(true);
      // A watched whistle clears a last holder with the same helper.
      last.ball.holder = { side: 'home', slot: 0 };
      expect(draw(whistlePicture(last, last.score!), 18).some(p => p.gesture)).toBe(true);
    });
  });

  it('lets only named captains wave on the run, never the actual kicker or a still, hidden or finished entry', () => {
    playback(draw => {
      const s = whistle();
      s.phase = { kind: 'restart', since: s.tick };
      s.ball.holder = { side: 'home', slot: 1 };
      const run = { ms: 1650, total: 3700 };
      const seen = (entry?: RunOn) => draw(s, 0, entry).filter(p => p.gesture);
      expect(seen(run).map(p => [p.who, p.action])).toEqual([['away 1', 'run']]);
      expect(seen({ ...run, still: true })).toEqual([]);
      expect(seen({ ...run, ms: null })).toEqual([]);
      expect(seen({ ms: 1, total: 1 })).toEqual([]);
      expect(seen()).toEqual([]);
      const p: PitchPicture = { who: 'away 1', action: 'run', frame: 2, facing: 'back', left: true, possession: false };
      const cue = interval(s, 0, 1, { home: undefined, away: undefined }, run)!;
      expect(cue(s.players[3]!, p)).toBe(p);
    });
  });
});
