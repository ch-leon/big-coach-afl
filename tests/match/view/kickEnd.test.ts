import type Phaser from 'phaser';
import { describe, expect, it, vi } from 'vitest';
import { POST_H } from '../../../src/art/match/stadium';
import { FIELD_LENGTH, FIELD_WIDTH, IN_GOAL, MID_X, MID_Y, lineM, toFieldPt } from '../../../src/match/core/field';
import type { BallFlightSnap, Snapshot } from '../../../src/match/core/snapshot';
import type { Vec } from '../../../src/match/core/vec';
import { kickEnd, uprights } from '../../../src/match/view/kickEnd';
import { FRAME_MARGIN, KickLayer, kickFrame, kickPoints, type Kick } from '../../../src/match/view/kickLayer';
import { LiveView } from '../../../src/match/view/liveView';
import { fieldOffsetX, fieldToWorldPoint } from '../../../src/scenes/matchField';

const from = { x: MID_X, y: MID_Y };
const finish = { x: lineM(88), y: FIELD_WIDTH };
const launch: BallFlightSnap = { via: 'kick', from, to: finish, startedTick: 10, arrivesTick: 60,
  fromLift: .4, kick: { peak: 10, endOverEnd: false } };
const decision = (kind: string, detail = ''): Snapshot => ({
  tick: 60, players: [], label: '', events: [{ kind, tick: 60, detail, text: '' }],
  ball: { ...from, holder: { side: 'home', slot: 1 }, lift: .4 },
});
const project = (x: number, y: number) => fieldToWorldPoint(x, y, fieldOffsetX());
const ground = (p: Vec) => {
  const { fx, fy } = toFieldPt(p);
  return project(fx, fy);
};

function layer() {
  const g = {
    setDepth() { return this; }, clear() {}, lineStyle() { return this; }, fillStyle() { return this; },
    lineBetween: vi.fn(), fillEllipse: vi.fn(), strokeEllipse: vi.fn(), fillRect: vi.fn(),
  };
  const scene = { add: { graphics: () => g } } as unknown as Phaser.Scene;
  return { g, ink: new KickLayer(scene, { ground: 0, air: 1 }, () => ({ home: 0, away: 1 })) };
}

function shot(to: Vec): Kick {
  return { type: 'goal', side: 'away', slot: 1, strike: from, strikeTick: 10, path: [],
    flight: { landing: to, arrivesTick: 60, apex: { x: (to.x + MID_X) / 2, y: MID_Y, lift: 10 } },
    skids: [], downTick: 60, winner: null, contest: null };
}

describe('where the kick was decided', () => {
  it('uses the recorded ruling and the first crossing, never the restart or a guess from the landing', () => {
    const wide = { ...launch, to: { x: lineM(90), y: -MID_Y } };
    for (const kind of ['on-full', 'touch']) {
      const end = kickEnd(decision(kind), wide);
      expect(end).toMatchObject({ kind, at: { x: lineM(70), y: 0 } });
    }
    for (const x of [-IN_GOAL, FIELD_LENGTH + IN_GOAL]) {
      const dead = { ...launch, to: { x, y: MID_Y } };
      expect(kickEnd(decision('dead-ball', '20m'), dead)).toMatchObject({ kind: 'dead-ball', at: dead.to });
      expect(kickEnd(decision('penalty', 'kickoff'), dead)).toMatchObject({ kind: 'dead-ball', at: dead.to });
      expect(kickEnd(decision('dead-ball', 'held'), dead)).toBeUndefined();
    }
    const award = decision('40-20');
    expect(kickEnd(award, launch)).toMatchObject({ kind: '40-20', at: finish });
    expect(kickEnd(decision('touch'), launch)).toMatchObject({ kind: 'touch', at: finish });
    expect(kickEnd(decision('set-start'), launch)).toBeUndefined();
    expect(kickEnd(award, { ...launch, arrivesTick: 61 })).toBeUndefined();
    expect(kickEnd(award, { ...launch, to: from })).toBeUndefined();
    expect(kickEnd(award, { ...launch, via: 'pass' })).toBeUndefined();
    award.events[0]!.tick--;
    expect(kickEnd(award, launch)).toBeUndefined();
  });

  it.each([true, false])('holds both uprights on a phone through a good or missed shot (right %s)', right => {
    const to = { x: right ? FIELD_LENGTH + 4 : -4, y: MID_Y + 5 };
    const k = shot(to);
    const points = kickPoints(k, project);
    expect(kickPoints(k, project, true)).toEqual(points);
    const frame = kickFrame(points, { width: 740, height: 360 }, 2, 1);
    for (const post of uprights(right, ground)) {
      const x = (post.x - frame.cx) * frame.zoom + 370;
      const y = (post.y - frame.cy) * frame.zoom + 180;
      expect(x).toBeGreaterThanOrEqual(FRAME_MARGIN.left);
      expect(x).toBeLessThanOrEqual(740 - FRAME_MARGIN.right);
      expect(y - POST_H * frame.zoom).toBeGreaterThanOrEqual(FRAME_MARGIN.top);
      expect(y).toBeLessThanOrEqual(360 - FRAME_MARGIN.bottom);
    }
    for (const kind of ['conversion', 'penalty-goal', 'field-goal']) {
      const result = decision(kind, right ? 'good' : 'missed');
      if (!right && kind === 'field-goal') result.events.push(...decision('dead-ball', '20m').events);
      const end = kickEnd(result, { ...launch, to })!;
      expect(end).toEqual({ kind: 'goal', tick: 60, good: right });
      expect(kickEnd(decision(kind), { ...launch, to })).toBeUndefined();
      const { g, ink } = layer();
      const draw = (tick: number) => ink.update({ ...k, ending: end }, 0, 1, project, () => null, undefined, true, tick);
      draw(59.999);
      expect(g.lineBetween).not.toHaveBeenCalled();
      expect(g.strokeEllipse).not.toHaveBeenCalled();
      draw(60);
      expect(g.lineBetween).toHaveBeenCalled();
    }
  });

  it('closes on both jumpers on the descent and keeps the original view in Reduce Motion', () => {
    const k: Kick = { ...shot(finish), type: 'cross-field', downTick: null };
    const wide = kickPoints(k, project);
    expect(wide[1]).toEqual(ground(from));
    k.fielders = [
      { ...finish, x: finish.x - 1, side: 'home', slot: 2, who: 'X' },
      { ...finish, x: finish.x + 1, side: 'away', slot: 4, who: 'Y' },
    ];
    k.path = Array.from({ length: 48 }, () => ({ ...finish, lift: 1 }));
    expect(kickPoints(k, project, true)).toEqual(wide);
    const close = kickPoints(k, project);
    expect(close).not.toContainEqual(ground(from));
    for (const player of k.fielders) expect(close).toContainEqual(ground(player));
    const phone = { width: 740, height: 360 };
    expect(kickFrame(close, phone, 2, 1).zoom).toBeGreaterThan(kickFrame(wide, phone, 2, 1).zoom);
  });

  it('keeps the skids, low trace and flags together after the flight fades, then releases the camera', () => {
    const first = { x: lineM(77), y: FIELD_WIDTH - 3 };
    const flight: BallFlightSnap = { via: 'bounce', startedTick: 60, arrivesTick: 76, from: first, to: finish,
      fromLift: 0, rebound: { peak: 1, bounces: 3 } };
    const k: Kick = { ...shot(first), type: 'long', path: [{ ...first, lift: 0 }],
      skids: [{ ...finish, lift: 0, tick: 76 }], ending: { kind: '40-20', tick: 76, at: finish },
      reboundUntil: 76, rebound: { flight, path: [{ ...first, lift: 0 }, { ...finish, lift: 0 }] } };
    const { ink, g } = layer();
    const draw = (tick: number, ms: number) => ink.update(k, ms, 1, project, () => null, undefined, true, tick);
    const frame = () => ink.framing(k, project, { width: 740, height: 360 }, 2);
    draw(75.99, 1800);
    expect(g.fillRect).not.toHaveBeenCalled();
    expect(g.fillEllipse).not.toHaveBeenCalled();
    expect(frame()).not.toBeNull();
    g.lineBetween.mockClear();
    draw(76, 0);
    const { x, y } = ground(finish);
    const twenty = ground({ x: lineM(80), y: FIELD_WIDTH });
    expect(g.fillEllipse).toHaveBeenCalledWith(x, y, expect.any(Number), expect.any(Number));
    expect(g.lineBetween).toHaveBeenCalledWith(ground(first).x, ground(first).y, x, y);
    expect(g.lineBetween).toHaveBeenCalledWith(twenty.x, twenty.y, x, y);
    expect(g.fillRect).toHaveBeenCalled();
    expect(frame()).not.toBeNull();
    draw(77, 210);
    expect(frame()).toBeNull();
    draw(78, 800);
    expect(ink.active).toBe(false);
  });

  it('marks the actual blocker, leaving a substitute in the same slot alone', () => {
    const blocker = { side: 'home' as const, slot: 0, who: 'A', x: from.x + 3, y: from.y };
    const flight: BallFlightSnap = { via: 'bounce', startedTick: 10, arrivesTick: 24, from, to: { ...from, x: from.x - 5 },
      fromLift: 0, rebound: { peak: 1, bounces: 2 } };
    const k: Kick = { ...shot(from), type: 'charge-down', flight: null, downTick: 10, blocker,
      reboundUntil: 24, rebound: { flight, path: [] } };
    const actor = { sprite: { x: 110, y: 88 }, groundY: 91, place() {}, play() {} };
    const surface = { players: { home: [actor], away: [] }, fieldToWorld: project, ball: { place() {} } };
    const view = new LiveView(surface);
    const { ink, g } = layer();
    const snap: Snapshot = { tick: 11, players: [{ ...blocker, pose: 'run', headX: -1, speed: 3 }],
      label: '', events: [], ball: { ...from, flight, holder: null, lift: .4 } };
    view.draw(snap, snap, 1);
    ink.draw(k, 16, 1, surface, view, snap);
    expect(g.strokeEllipse).toHaveBeenCalledWith(110, 91, expect.any(Number), expect.any(Number));
    expect(g.lineBetween).toHaveBeenCalled();
    g.strokeEllipse.mockClear();
    g.lineBetween.mockClear();
    ink.draw(k, 16, 1, surface, view, { ...snap, players: [{ ...snap.players[0]!, who: 'B' }] });
    expect(g.strokeEllipse).not.toHaveBeenCalled();
    expect(g.lineBetween).not.toHaveBeenCalled();
  });
});
