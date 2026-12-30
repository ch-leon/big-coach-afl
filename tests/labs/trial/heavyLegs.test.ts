import { describe, expect, it, vi } from 'vitest';
vi.mock('phaser', () => ({ default: { Scenes: { Events: { SHUTDOWN: 'shutdown' } } } }));
import { buildKit } from '../../../src/art/match/kit';
import { appearanceFor, FOOT } from '../../../src/art/prototype/player';
import { drawFrame, frameKey, hand, uniform } from '../../../src/labs/art/trial/frame';
import { effortPicture } from '../../../src/labs/art/trial/heavyLegs';
import { matchPose, type PitchPicture } from '../../../src/labs/art/trial/pose';
import { standing } from '../../../src/labs/art/trial/standing';
import { Tiles } from '../../../src/labs/art/trial/tiles';
import { TrialView } from '../../../src/labs/art/trial/view';
import { Runner } from '../../../src/match/core/engine';
import type { PlayerSnap, Snapshot } from '../../../src/match/core/snapshot';
import { DEFAULT_AWAY, DEFAULT_HOME, labSheet } from '../../../src/match/lab/sheets';
import { FATIGUE, LEGS_ENERGY } from '../../../src/match/league/fatigue';
import { LiveSim } from '../../../src/match/league/live';
import { pictureContext, playerPicture } from '../../../src/match/view/playerPicture';
import { scene } from './scene';

const prop: PlayerSnap = { side: 'home', slot: 7, who: 'Simms', x: 15, y: 24, headX: 1, pose: 'idle', speed: 0 };
const person = uniform(prop.side, prop.who!, buildKit(0x19304d, 0xef3146, 'v'), { ...appearanceFor(prop.who!, 'prop'), number: 12 });
const play: Snapshot = {
  tick: 50, players: [prop], phase: { kind: 'play', since: 20 }, label: '', events: [],
  ball: { holder: null, x: 35, y: 24, lift: 0 },
};
const facings = ['front', 'side', 'back'] as const;
const bands = [LEGS_ENERGY.fresh, LEGS_ENERGY.late, LEGS_ENERGY.spent];
const boots = (q: ReturnType<typeof matchPose>) => [q.near, q.far].map(({ ankle, angle }) => [ankle, angle]);

function picture(player: PlayerSnap, change: Partial<PitchPicture> = {}, s = play) {
  return effortPicture({ ...playerPicture(player, player, s.tick, s.ball.holder, 1), ...change }, player, s);
}

describe('the effort between plays (#2113)', () => {
  it('takes longer to rise off each planted boot, over the same run, wrist and oval', () => {
    for (const facing of facings) for (const left of [false, true]) for (const carrying of [false, true]) {
      for (const gait of [0, 3, 6, 9]) {
        const heights = bands.map(() => [] as number[]);
        for (let beat = 0; beat < 6; beat++) {
          const half = beat % 2;
          const samples = bands.map(legs => {
            const player = { ...prop, pose: 'run', speed: gait >= 6 ? 2 : 6, legs };
            const strideFrame = gait + Math.floor(beat / 2);
            const p = picture(player, { strideFrame, facing, left, sole: [8, -8] },
              { ...play, ball: { ...play.ball, holder: carrying ? player : null } });
            return { p, q: matchPose(person.look, p, half) };
          });
          const fresh = samples[0]!;
          samples.forEach(({ p, q }, i) => {
            expect(!!p.exertion).toBe(i > 0);
            heights[i]!.push(q.neck[1]);
            expect(boots(q)).toEqual(boots(fresh.q));
            if (carrying) {
              expect(q.carry.wrist).toEqual(fresh.q.carry.wrist);
              expect(hand(person, p, half)).toEqual(hand(person, fresh.p, half));
            }
          });
        }
        expect(heights.map(h => h.indexOf(Math.max(...h)))).toEqual([1, 2, 3]);
      }
    }
  });

  it('braces one hand at the hip, then both on the knees, over grounded soles at either size', () => {
    for (const facing of facings) for (const size of [44, 88] as const) {
      const samples = bands.map(legs => [0, 1].map(frame => {
        const p = picture({ ...prop, legs }, { facing, frame });
        const pixels = drawFrame(person, p, 0, size);
        const scale = size / 44;
        const inkAt = (row: number) => pixels.data.subarray(row * size * 4, (row + 1) * size * 4).some(v => v);
        expect(inkAt(FOOT * scale - 1)).toBe(true);
        expect(inkAt(pixels.h - 1)).toBe(false);
        return matchPose(person.look, p, 0);
      }));
      const [[fresh], [tired, up], [spent, breath]] = samples;
      expect(tired.carry.wrist[1]).toBeLessThan(tired.hip[1]);
      expect(spent.carry.wrist[1]).toBeGreaterThan(spent.hip[1]);
      expect(spent.free.wrist[1]).toBeGreaterThan(spent.hip[1]);
      expect(spent.carry.wrist).toEqual(breath.carry.wrist);
      expect(spent.free.wrist).toEqual(breath.free.wrist);
      expect(tired.neck[1] - up.neck[1]).toBeGreaterThan(3);
      expect(spent.neck[1] - breath.neck[1]).toBeGreaterThan(tired.neck[1] - up.neck[1]);
      for (const q of samples.flat()) expect(boots(q)).toEqual(boots(fresh));
    }
  });

  it('holds the rest in reduced motion and gives it back on recovery or the next play', () => {
    for (const legs of bands.slice(1)) {
      const man = { ...prop, legs };
      const keys = new Set<string>();
      for (let tick = 0; tick < 60; tick++) {
        const p = playerPicture(man, man, tick, null, 1);
        const held = effortPicture(standing(p, man, man, { ...play, tick }, 1, true), man, play);
        expect(held.exertion).toBe(true);
        keys.add(frameKey(person, held, 0, 88));
      }
      expect(keys.size).toBe(1);
      const near = { ...play, ball: { ...play.ball, x: man.x + 2 } };
      expect(picture(man, {}, near).exertion).toBeUndefined();
      const flight = { via: 'kick' as const, from: play.ball, to: man, startedTick: 48, arrivesTick: 60, fromLift: 0 };
      expect(picture(man, {}, { ...play, ball: { ...play.ball, flight } }).exertion).toBeUndefined();
      expect(picture(man, { stand: 'nearFoot' }).exertion).toBeUndefined();
      expect(picture(man, { signal: 'saveFist' }).exertion).toBeUndefined();
      expect(picture({ ...man, ruckRole: 'marker' }).exertion).toBeUndefined();
      expect(picture({ ...man, interchanging: true }).exertion).toBeUndefined();
      expect(picture({ ...man, legs: FATIGUE.tiredAt })).toEqual(picture(prop));
    }
    expect(picture({ ...prop, blown: true }).exertion).toBe(true);
    expect(picture({ ...prop, legs: FATIGUE.spentAt })).toMatchObject({ tired: 1, exertion: true });
    expect(picture({ ...prop, legs: 1 }, { tired: 2 }).exertion).toBeUndefined();
  });

  it('keeps committed jobs, the high ball and personal gestures, and keys an actual effort separately', () => {
    const man = { ...prop, pose: 'run', speed: 5, legs: LEGS_ENERGY.late };
    const base = playerPicture(man, man, 50, null, 1);
    const cues: Partial<PitchPicture>[] = [
      { action: 'call' }, { action: 'receive' }, { action: 'guard' }, { action: 'tackle' }, { action: 'ptb' },
      { action: 'catch' }, { action: 'pass' }, { action: 'fend' }, { action: 'dummyPass' }, { action: 'intercept' },
      { signal: 'point' }, { signal: 'ask' }, { signal: 'wave' }, { response: 'nod' }, { movement: 'drive' },
      { release: { x: 4, y: -5 } }, { ruck: 'marker' }, { stop: 'near' }, { jump: 'receive' },
      { movement: 'cutForward', jink: 1 }, { gesture: { kind: 'call', beat: 1 } }, { lookUp: 1 },
    ];
    for (const change of cues) {
      const busy = { ...base, ...change };
      expect(effortPicture(busy, man, play)).toBe(busy);
    }
    expect(effortPicture(base, { ...man, who: 'Sub' }, play)).toBe(base);
    const key = (p: PitchPicture) => frameKey(person, p, 0, 88);
    const moving = effortPicture(base, man, play);
    expect(key(base)).not.toBe(key(moving));
    expect(key(effortPicture(base, { ...man, legs: .28 }, { ...play, tick: 100 }))).toBe(key(moving));
  });

  it('lets a blown sprinter recover on the exact tick his tank does, even on fresh legs', () => {
    const home = labSheet(DEFAULT_HOME), away = labSheet(DEFAULT_AWAY);
    const game = new Runner(seed => new LiveSim(home, away, seed, {
      energy: LEGS_ENERGY.fresh, touchJudges: true, scuffles: { mode: 'occasional' }, calls: [],
    }), 1);
    const frame = (man: PlayerSnap) => {
      const { cur, prev } = game;
      const earlier = prev.players.find(p => p.side === man.side && p.who === man.who)!;
      return playerPicture(man, earlier, cur.tick, cur.ball.holder, 1, pictureContext(cur, prev));
    };
    // A man may spend his entire recovery braking or making a tackle.
    // Find an ordinary stride independently of the effort painter.
    const runner = () => game.cur.players.find(man => {
      if (!man.blown || man.pose !== 'run' || man.binned || man.interchanging || man.ruckRole ||
          man.kick || man.step || man.miss || man.fall || man.dummyBite || man.speed <= .6) return false;
      const p = frame(man);
      return p.action === 'run' && !p.movement && !p.lookUp;
    });
    game.skipUntil(() => !!runner(), 6000);
    const blown = runner()!;
    expect(blown).toBeDefined();
    expect(blown.legs).toBeGreaterThan(FATIGUE.tiredAt);
    expect(effortPicture(frame(blown), blown, game.cur)).toMatchObject({ tired: 2, exertion: true });

    const same = (s: Snapshot) => s.players.find(p => p.side === blown.side && p.who === blown.who)!;
    game.skipUntil(s => !same(s).blown, 300);
    const recovered = same(game.cur);
    expect(same(game.prev).blown).toBe(true);
    expect(recovered.blown).toBeFalsy();
    expect(recovered.legs).toBeGreaterThan(FATIGUE.tiredAt);
    const pic = effortPicture(frame(recovered), recovered, game.cur);
    expect(pic.tired).toBeUndefined();
    expect(pic.exertion).toBeUndefined();
  }, 60_000);

  it('uses the real tick through a substitution and a seek, without affecting the match', () => {
    const home = labSheet(DEFAULT_HOME), away = labSheet(DEFAULT_AWAY);
    const make = (seed: number) => new LiveSim(home, away, seed, {
      energy: LEGS_ENERGY.late, touchJudges: true, scuffles: { mode: 'occasional' }, calls: [],
    });
    const watched = new Runner(make, 2), plain = make(2);
    const view = new TrialView(scene({ contact: true }).surface, { home, away });
    const frames = vi.spyOn(Tiles.prototype, 'prepare');
    try {
      view.drawing.select(88);
      const draw = () => {
        frames.mockClear();
        view.draw(watched.prev, watched.cur, 1);
        expect(view.drawing.report().reason).toBe('trial');
        return frames.mock.calls.map(([, , p]) => p);
      };
      expect(draw().some(p => p.exertion && p.action === 'idle')).toBe(true);
      let running = false;
      while (!watched.finished && watched.tick < 5000) {
        watched.step();
        plain.step();
        if (!running && watched.tick % 20 === 0) running = draw().some(p => p.exertion && p.action === 'run');
        const exit = watched.cur.interchangeExits?.find(e => e.tick === watched.tick && e.replacement);
        if (!exit) continue;
        expect(running).toBe(true);
        const sub = exit.replacement!;
        const now = draw();
        expect(now.some(p => p.who === exit.who)).toBe(false);
        const incoming = watched.cur.players.find(p => p.side === exit.side && p.slot === sub.slot)!;
        expect(incoming.who).toBe(sub.who);
        const entry = now.find(p => p.who === sub.who);
        expect(entry).toBeDefined();
        expect(incoming.legs).toBeGreaterThanOrEqual(FATIGUE.tiredAt);
        expect(entry?.tired).toBeUndefined();
        expect(entry?.exertion).toBeUndefined();
        expect(watched.cur).toEqual(plain.snapshot());
        const count = view.drawing.report().uploaded;
        expect(draw()).toEqual(now);
        expect(view.drawing.report().uploaded).toBe(count);
        watched.seek(exit.tick);
        expect(draw()).toEqual(now);
        expect(watched.cur).toEqual(plain.snapshot());
        return;
      }
      throw new Error('Expected an interchange with a named replacement');
    } finally {
      frames.mockRestore();
      view.drawing.dispose(false);
    }
  }, 60_000);
});
