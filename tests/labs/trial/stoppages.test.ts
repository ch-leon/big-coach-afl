import { describe, expect, it, vi } from 'vitest';
vi.mock('phaser', () => ({ default: { Scenes: { Events: { SHUTDOWN: 'shutdown' } } } }));
import { Runner } from '../../../src/match/core/engine';
import { FIELD_WIDTH, MID_X, MID_Y, benchSeat } from '../../../src/match/core/field';
import type { Snapshot } from '../../../src/match/core/snapshot';
import { CornerScrumMatch } from '../../../src/match/lab/cornerScrum';
import { DEFAULT_AWAY, DEFAULT_HOME, labSheet } from '../../../src/match/lab/sheets';
import { DEFAULT_ROTATION } from '../../../src/match/league/bench';
import { LEGS_ENERGY } from '../../../src/match/league/fatigue';
import { LiveSim } from '../../../src/match/league/live';
import { benchJog, benchSeated } from '../../../src/match/view/officials';
import { drawFrame, frameKey, matchCast } from '../../../src/labs/art/trial/frame';
import { matchPose, type PitchPicture } from '../../../src/labs/art/trial/pose';
import { encouragePicture, encouragement, farewell, type PartnerSignal } from '../../../src/labs/art/trial/stoppages';
import { Tiles } from '../../../src/labs/art/trial/tiles';
import { TrialView } from '../../../src/labs/art/trial/view';
import { scene, sheet } from './scene';

function team(name: string) {
  const source = sheet(name);
  const roster = source.roster!.map((e, i) => ({ ...e, id: name + i, stats: { ...e.stats!, footyIQ: i === 2 ? 94 : 60 } }));
  const bench = [0, 1].map(i => ({ ...roster[1]!, id: name + (9 + i), name: name + ' reserve ' + i }));
  return { ...source, captain: name + 3, roster, bench };
}
const sheets = { home: team('H'), away: team('A') };

class ErrorMatch extends CornerScrumMatch {
  constructor(seed: number) { super(sheets.home, sheets.away, seed); }
  swap(slot: number, bench: number) { this.swapIn(this.at('away', slot), bench); }
  binCaptain() {
    this.at('away', 3).binUntilS = 90;
    this.refreshOnField();
  }
}

class Rotation extends LiveSim {
  constructor(seed: number, how: 'met' | 'injury' | 'late' = 'met') {
    super(sheets.home, sheets.away, seed);
    const p = this.at('home', 1);
    p.body.pos = { x: benchSeat('home', 2).x, y: how === 'late' ? MID_Y : FIELD_WIDTH - 1 };
    p.energy = .1;
    p.hurt = how === 'injury';
    this.afterScore('home');
    if (how === 'late') p.subAt = -500;
  }
}

/** Keep the real whistle and ownership. Put the two men within earshot in this drawing. */
function together() {
  const runner = new Runner(seed => new ErrorMatch(seed), 3);
  runner.skipUntil(s => !!s.scrumError, 60);
  const s = runner.cur;
  const captain = s.players.find(p => p.who === 'A3')!;
  const player = s.players.find(p => p.who === 'A1')!;
  Object.assign(captain, { x: MID_X, y: MID_Y, headX: 1 });
  Object.assign(player, { x: MID_X + 4, y: MID_Y, headX: -1 });
  s.tick = s.phase!.since + 8;
  return { s, captain, player };
}

function leaving(s: Snapshot) {
  const exit = s.interchangeExits?.[0];
  if (!exit) return;
  const seat = benchSeated(sheets.home, 'home', s).indexOf(exit.who);
  const at = benchJog(exit, seat, s.tick);
  if (!at) return;
  return { role: 'exit' as const, exit, at, seat, facing: 'front' as const, left: false, stride: at.stride };
}

function handoff() {
  const runner = new Runner(seed => new Rotation(seed), 1);
  runner.skipUntil(s => {
    const f = leaving(s);
    return !!f && !!farewell(s, f.exit, f.at, f.left, 1);
  }, 18);
  const frame = leaving(runner.cur)!;
  expect(frame?.exit.replacement).toEqual({ slot: 1, who: 'H9' });
  return { runner, frame, s: runner.cur };
}

describe('the two little exchanges between plays (#2033)', () => {
  it.each(['late', 'fresh'] as const)('finds the pair on their natural routes with %s legs in the lab', state => {
    const side = (club: string) => ({ ...labSheet(club), rotation: DEFAULT_ROTATION });
    const home = side(DEFAULT_HOME), away = side(DEFAULT_AWAY);
    const sim = new LiveSim(home, away, 2, {
      touchJudges: true, scuffles: { mode: 'occasional' }, energy: LEGS_ENERGY[state], weather: 'clear', calls: [],
    });
    const event = state === 'late' ? 'interchange' : 'scrum';
    let watchUntil = 0;
    while (!sim.finished && sim.tick < 5000) {
      sim.step();
      if (sim.tickEvents.some(e => e.kind === event)) watchUntil = sim.tick + 20;
      if (sim.tick >= watchUntil) continue;
      const s = sim.snapshot();
      if (state === 'fresh') {
        const pair = encouragement(s, 1);
        if (pair && pair.age >= 7) {
          expect(pair.captain.who).not.toBe(pair.player.who);
          expect(pair.player.side).toBe(pair.captain.side);
          return;
        }
        continue;
      }
      for (const exit of s.interchangeExits ?? []) {
        const seat = benchSeated(exit.side === 'home' ? home : away, exit.side, s).indexOf(exit.who);
        const at = seat >= 0 && benchJog(exit, seat, s.tick);
        if (at && farewell(s, exit, at, false, 1)) {
          expect(exit.replacement?.who).not.toBe(exit.who);
          expect(s.players).toContainEqual(expect.objectContaining({ side: exit.side, ...exit.replacement }));
          return;
        }
      }
    }
    throw new Error(`Expected a nearby pair at a ${event} on seed 2`);
  }, 20_000);

  it('remembers the original handling error through advantage and uses the current captain', () => {
    const game = new Runner(seed => new ErrorMatch(seed), 3);
    game.step();
    expect(game.cur.events.some(e => e.kind === 'error' && e.slot === 1)).toBe(true);
    expect(game.cur.scrumError).toBeUndefined();
    game.skipUntil(s => s.phase?.kind === 'scrum', 60);
    const award = game.cur;
    expect(award.scrumError).toEqual({ player: { side: 'away', slot: 1, who: 'A1' }, captain: { side: 'away', slot: 3, who: 'A3' } });
    game.seek(award.tick);
    expect(game.cur).toEqual(award);
    const sim = game.current as ErrorMatch;
    sim.swap(3, 0);
    expect(sim.snapshot().scrumError?.captain).toEqual({ side: 'away', slot: 2, who: 'A2' });
    sim.swap(1, 1);
    expect(sim.snapshot().scrumError).toBeUndefined();
    game.seek(award.tick);
    (game.current as ErrorMatch).binCaptain();
    expect(game.current.snapshot().scrumError?.captain.who).toBe('A2');
    game.skipUntil(s => s.players.some(p => p.pose === 'scrumBind'), 250);
    expect(game.cur.players.some(p => p.pose === 'scrumBind')).toBe(true);
    expect(game.cur.scrumError).toBeUndefined();
  });

  it('offers an open hand, gets a reply, then clears both even if the scrum is still forming', () => {
    const { s, captain, player } = together();
    const p = { who: captain.who!, action: 'run', frame: 2, strideFrame: 2, left: false, facing: 'front', possession: false } as const;
    const first = encouragement(s, 1)!;
    expect(encouragePicture(p, captain, first).signal).toBe('encourage');
    expect(encouragePicture(p, captain, encouragement(s, -1)!).signal).toBe('encourageBack');
    const mate = { ...p, who: player.who!, action: 'handsOnHead' as const, response: 'arms' as const };
    const reply = encouragePicture(mate, player, first);
    expect(reply.signal).toBe('replyBack');
    expect(reply.response).toBeUndefined();
    expect(encouragePicture(mate, player, { ...first, age: 2 })).toBe(mate);
    for (const action of ['scrumBind', 'pass', 'kick', 'carry', 'guard'] as const) {
      const busy = { ...p, action };
      expect(encouragePicture(busy, captain, first)).toBe(busy);
    }
    expect(encouragement({ ...s, tick: s.phase!.since + 20 }, 1)).toBeUndefined();
    for (const changes of [{ x: MID_X + 8 }, { who: 'reserve' }, { side: 'home' as const }, { binned: true }, { absent: true },
      { interchanging: true }, { pose: 'pass' as const }, { blown: true }]) {
      const players = s.players.map(p => p === player ? { ...p, ...changes } : p);
      expect(encouragement({ ...s, players }, 1)).toBeUndefined();
    }
    expect(encouragement(s, 1)).toBeDefined();
    s.ball.holder = captain;
    expect(encouragement(s, 1)).toBeUndefined();
  });

  it('links only a genuine touchline swap, using the actual reserve through seek and skip', () => {
    for (const how of ['injury', 'late'] as const) {
      const sim = new Rotation(1, how);
      sim.step();
      const exit = sim.snapshot().interchangeExits?.[0];
      expect(exit?.who).toBe('H1');
      expect(exit?.replacement).toBeUndefined();
    }
    const { runner, s, frame: { exit, at } } = handoff();
    expect(exit.who).toBe('H1');
    expect(s.players.find(p => p.side === 'home' && p.slot === 1)?.who).toBe('H9');
    expect(new Set([farewell(s, exit, at, false, 1), farewell(s, exit, at, false, -1)])).toEqual(new Set(['wave', 'waveBack']));
    expect(farewell(s, exit, { x: at.x - 12, y: at.y }, false, 1)).toBeUndefined();
    expect(farewell(s, { ...exit, replacement: { slot: 1, who: 'H10' } }, at, false, 1)).toBeUndefined();
    expect(farewell({ ...s, tick: exit.tick + 4 }, exit, at, false, 1)).toBeUndefined();
    expect(farewell({ ...s, tick: exit.tick + 16 }, exit, at, false, 1)).toBeUndefined();
    runner.seek(s.tick);
    expect(runner.cur).toEqual(s);
    runner.skipUntil(s => s.phase?.kind === 'play', 500);
    expect(runner.cur.phase?.kind).toBe('play');
    expect(farewell(runner.cur, exit, at, false, 1)).toBeUndefined();
    expect(runner.history.filter(e => e.kind === 'interchange')).toHaveLength(1);
  });

  it('draws the gestures above the same stride, turning either way in each view', () => {
    const person = matchCast(sheets).home.get('H1')!;
    const gestures: PartnerSignal[] = ['encourage', 'encourageBack', 'reply', 'replyBack', 'wave', 'waveBack'];
    for (const facing of ['front', 'side', 'back'] as const) {
      const base: PitchPicture = { who: 'H1', action: 'run', facing, left: false, frame: 2, strideFrame: 8, possession: false };
      const plain = matchPose(person.look, base, 0);
      const raw = drawFrame(person, base, 0, 88).data;
      const keys = new Set([frameKey(person, base, 0, 88)]);
      for (const signal of gestures) {
        const p = { ...base, signal };
        const pose = matchPose(person.look, p, 0);
        expect([pose.near, pose.far, pose.hip, pose.centre]).toEqual([plain.near, plain.far, plain.hip, plain.centre]);
        expect(pose.look).toBe(signal.endsWith('Back') ? 'behind' : 'ahead');
        expect(drawFrame(person, p, 0, 88).data.some((v, i) => raw[i] !== v)).toBe(true);
        keys.add(frameKey(person, p, 0, 88));
      }
      expect(keys.size).toBe(gestures.length + 1);
      const sad = { ...base, action: 'handsOnHead' as const };
      const reply = matchPose(person.look, { ...sad, signal: 'replyBack' }, 0);
      expect(reply.carry.wrist[1]).toBeGreaterThan(reply.neck[1] + 20);
    }
  });

  it('keeps a single ball at speed and clears the exchange on Reduce Motion or a losing siren', () => {
    const preference = { matches: false };
    vi.stubGlobal('window', { matchMedia: () => preference });
    const view = new TrialView(scene({ contact: true }).surface, sheets);
    const frames = vi.spyOn(Tiles.prototype, 'prepare');
    try {
      view.drawing.select(88);
      const draw = (s: Snapshot, speed: number, frame?: ReturnType<typeof leaving>) => {
        frames.mockClear();
        view.draw(s, s, 1, speed);
        expect(view.drawing.renderReason).toBe('trial');
        if (frame) expect(view.drawing.sideline(frame)).toBeTruthy();
        const pictures = frames.mock.calls.map(([, , p]) => p);
        expect(pictures.filter(p => p.possession)).toHaveLength(1);
        return pictures.filter(p => p.signal).map(p => [p.who, p.signal]);
      };
      const swap = handoff();
      for (const { s, frame } of [{ s: together().s, frame: undefined }, swap]) {
        const before = structuredClone(s);
        const live = draw(s, 1, frame);
        if (frame) expect(live).toEqual([['H1', expect.stringMatching(/^wave/)]]);
        else expect(live).toEqual([['A1', expect.stringMatching(/^reply/)], ['A3', expect.stringMatching(/^encourage/)]]);
        expect(draw(s, 4, frame)).toEqual(live);
        preference.matches = true;
        expect(draw(s, 2, frame)).toEqual([]);
        preference.matches = false;
        expect(draw(s, 1, frame)).toEqual(live);
        const loss = { ...s, score: { home: 0, away: 6 }, clock: { ...s.clock!, siren: true, finished: true } };
        expect(draw(loss, 1, frame)).toEqual([]);
        expect(s).toEqual(before);
      }
    } finally {
      frames.mockRestore();
      view.drawing.dispose(false);
      vi.unstubAllGlobals();
    }
  });
});
