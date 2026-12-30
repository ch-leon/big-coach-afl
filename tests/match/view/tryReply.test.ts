import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PlayerSnap, SimEvent, Snapshot } from '../../../src/match/core/snapshot';
import { LiveView, type ActorView } from '../../../src/match/view/liveView';
import type { PlayerPicture } from '../../../src/match/view/playerPicture';
import { tryReply, TryReplies } from '../../../src/match/view/tryReply';

// Match Lab seed 18, tick 6622. First the recorded bundle, then give
// Goalby a try in the same corner to exercise a possible answer.
const carrier = { who: 'Wiremu Goalby', side: 'away', slot: 5 } as const;
const tackler = { who: 'Dane Addison', side: 'home', slot: 5 } as const;
const bundled: SimEvent = {
  tick: 6622, kind: 'touch', text: 'Dane Addison bundles Wiremu Goalby into touch',
  side: 'home', slot: 5, player: tackler.who, detail: 'bundled',
  contact: { startedTick: 6622, carrier, defenders: [tackler], joinedTicks: [6622] },
};
const at = (age = 27, end = 1) => {
  const x = end === 1 ? 61 : -1;
  const scorer: PlayerSnap = { ...carrier, x, y: 63, pose: 'dive', headX: end, speed: 0, tryTick: 7500, celebrationTick: 7500 };
  const defender: PlayerSnap = { ...tackler, x: x - end * 5, y: 63, pose: 'idle', headX: end, speed: 0 };
  const s: Snapshot = {
    tick: 7500 + age, phase: { kind: 'try', since: 7500 }, label: '', events: [],
    players: [scorer, defender], ball: { x, y: 63, holder: { side: 'away', slot: 5 }, lift: 0.5 },
  };
  return { s, scorer, defender };
};

afterEach(() => vi.unstubAllGlobals());
describe('the answer after a try', () => {
  it('waits for the grounding and rise, then faces the right opponent at both ends on either camera', () => {
    for (const end of [-1, 1]) for (const camera of [-1, 1]) {
      const { s, scorer, defender } = at(19, end);
      expect(tryReply(s, scorer, [bundled], camera)).toBeUndefined();
      s.tick++;
      const pair = tryReply(s, scorer, [bundled], camera)!;
      expect(pair.defender).toBe(defender);
      expect(pair.scorerFaces.left).toBe(camera === end);
      expect(pair.defenderFaces.left).toBe(camera !== end);
    }
  });

  it('reads earlier named duels and solo saves, respects a reshuffle and skips the ordinary tackle', () => {
    const { s, scorer, defender } = at();
    const faced = (e: Partial<SimEvent>) => tryReply(s, scorer, [{ ...bundled, ...e }], 1)?.defender;
    for (const kind of ['big-hit', 'strip']) expect(faced({ kind })).toBe(defender);
    for (const detail of ['try-saver', 'ankle-tap']) expect(faced({ kind: 'tackle', detail })).toBe(defender);
    const duel = { winner: { ...tackler, name: 'Dane' }, loser: { ...carrier, name: 'Wiremu' } };
    defender.slot = 1;
    expect(faced({ kind: 'fend', duel })).toBe(defender);
    expect(faced({ kind: 'run-down', duel })).toBeUndefined();
    expect(faced({ kind: 'fend', duel: { winner: duel.loser, loser: duel.winner } })).toBeUndefined();
    expect(faced({ kind: 'tackle', detail: 'held' })).toBeUndefined();
    expect(faced({ detail: 'loose' })).toBeUndefined();
    expect(faced({ slot: 3 })).toBeUndefined();
    expect(faced({ contact: { ...bundled.contact!, defenders: [tackler, { ...tackler, slot: 1 }] } })).toBeUndefined();
    expect(faced({ contact: { ...bundled.contact!, carrier: { ...carrier, who: 'Different player' } } })).toBeUndefined();
  });

  it('waits for the exact solo run-down to finish and keeps the real rival if the runner scores through the grip', () => {
    const { s, scorer, defender } = at();
    const grip: SimEvent = {
      tick: 7494, kind: 'run-down', side: 'home', slot: tackler.slot, text: '',
      duel: { winner: { ...tackler, name: 'Dane' }, loser: { ...carrier, name: 'Wiremu' } },
    };
    const contact = { ...bundled.contact!, startedTick: grip.tick, joinedTicks: [grip.tick] };
    const held: SimEvent = { ...bundled, tick: 7498, kind: 'tackle', detail: 'held', contact };
    const response = (...events: SimEvent[]) => tryReply(s, scorer, events, 1)?.defender;
    expect(response(grip, held)).toBe(defender);
    expect(response(grip)).toBeUndefined();
    expect(response(grip, { ...held, tick: 7501 })).toBeUndefined();
    expect(response(grip, { ...held, recalled: true })).toBeUndefined();
    expect(response(grip, { ...held, contact: { ...contact, startedTick: 7495 } })).toBeUndefined();
    const other = { ...tackler, slot: 2, who: 'Another man' };
    expect(response(grip, { ...held, contact: { ...contact, defenders: [other] } })).toBeUndefined();
    expect(response(grip, { ...held, contact: { ...contact, defenders: [tackler, other] } })).toBeUndefined();
    expect(response(grip, { ...held, contact: { ...contact, carrier: { ...carrier, who: 'Teammate' } } })).toBeUndefined();
    const actual = { ...defender, ...other, x: 57 };
    s.players.push(actual);
    const first: SimEvent = {
      tick: 1940, kind: 'fend', side: 'home', slot: other.slot, text: '',
      duel: { winner: { ...other, name: other.who }, loser: grip.duel!.loser },
    };
    expect(response(first, grip)).toBe(actual);
  });

  it('uses the earlier history on a replay and forgets a wiped stop and a settled score', () => {
    const { s, scorer } = at();
    const answer = (...log: SimEvent[]) => tryReply(s, scorer, log, 1);
    const future = { ...bundled, tick: 7600 };
    expect(answer(future)).toBeUndefined();
    expect(answer(bundled, future)).toEqual(answer(bundled));
    expect(answer({ ...bundled, recalled: true })).toBeUndefined();
    expect(answer(bundled, { tick: 6650, kind: 'scrum', text: '', calledBackFrom: 6620 })).toBeUndefined();
    const previous: SimEvent = { tick: 7000, kind: 'try', text: '', side: 'away', player: carrier.who };
    expect(answer(bundled, previous)).toBeUndefined();
    expect(answer(bundled, { ...previous, player: 'Another player' })).toBeDefined();
    expect(answer()).toBeUndefined();
  });

  it('cannot borrow a shirt number, a distant defender, a departing player or a ball', () => {
    for (const change of [{ binned: true }, { interchanging: true }, { absent: true }, { who: 'New man' }, { who: '' }, { x: 48 }, { x: 61 }]) {
      const { s, scorer, defender } = at();
      Object.assign(defender, change);
      expect(tryReply(s, scorer, [bundled], 1)).toBeUndefined();
    }
    const { s, scorer } = at();
    s.injuredOnBench = { home: [tackler.who] };
    expect(tryReply(s, scorer, [bundled], 1)).toBeUndefined();
    delete s.injuredOnBench;
    s.ball.holder = null;
    expect(tryReply(s, scorer, [bundled], 1)).toBeUndefined();
  });

  it('holds one gesture as the defender leaves and rebuilds it after a rewind', () => {
    const memory = new TryReplies();
    const rise = at(20), end = at(44);
    end.defender.x -= 7;
    memory.step(rise.s, [bundled], 1);
    expect(memory.picture(end.s, end.scorer)?.defender).toBe(end.defender);
    const back = at(8);
    expect(memory.picture(back.s, back.scorer)).toBeUndefined();
    memory.step({ ...rise.s, tick: 1 }, [], 1);
    expect(memory.picture(end.s, end.scorer)).toBeUndefined();
    memory.step(rise.s, [bundled], 1);
    expect(memory.picture(end.s, end.scorer)?.defender).toBe(end.defender);
    end.defender.who = 'Bench player';
    expect(memory.picture(end.s, end.scorer)).toBeUndefined();
  });

  it('turns two actual pictures in the live view and leaves a replay, a new fixture and Reduce Motion independent', () => {
    const motion = { matches: false };
    vi.stubGlobal('window', { matchMedia: () => motion });
    const pictures = new Map<string, PlayerPicture>();
    const actor = (): ActorView => ({ place() {}, play() {}, paint(p) { pictures.set(p.who, p); } });
    const view = new LiveView({
      players: { home: Array.from({ length: 9 }, actor), away: Array.from({ length: 9 }, actor) },
      ball: { place() {} }, fieldToWorld: (x, y) => ({ x, y }),
    });
    const { s } = at(36);
    const before = JSON.stringify(s);
    const draw = () => { view.draw(s, s, 1); return pictures.get(carrier.who)!; };
    const ordinary = draw();
    const log = [bundled];
    view.watchTry(at(20).s, log);
    const after = draw();
    expect(after).toMatchObject({ reply: true, left: true, possession: true, action: 'point' });
    expect(pictures.get(tackler.who)).toMatchObject({ left: false, action: 'armsFolded', possession: false });
    motion.matches = true;
    expect(draw()).toEqual(ordinary);
    motion.matches = false;
    expect(draw()).toEqual(after);
    const moving = at(27);
    Object.assign(moving.defender, { pose: 'run', speed: 5, headX: -1 });
    view.draw(moving.s, moving.s, 1);
    expect(pictures.get(tackler.who)).toMatchObject({ action: 'run', glance: 'behind' });
    view.watchTry({ ...s, tick: 1 }, []);
    expect(draw()).toEqual(ordinary);
    expect(JSON.stringify(s)).toBe(before);
  });
});
