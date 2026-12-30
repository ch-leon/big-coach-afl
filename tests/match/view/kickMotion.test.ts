import { afterEach, describe, expect, it, vi } from 'vitest';
import { bus } from '../../../src/core/events';
import type { BallFlightSnap, Snapshot } from '../../../src/match/core/snapshot';
import { kickTurn, turfContact } from '../../../src/match/view/kickMotion';
import { KickSounds, kickContact } from '../../../src/match/view/kickSound';
import { FRAME_MARGIN, keepBallInFrame, kickPoints, KickLayer, KickWatch, type Kick } from '../../../src/match/view/kickLayer';
import { ovalAtlas } from '../../../src/art/match/oval';
import { ballPixels } from '../../../src/art/prototype/player';
import { LiveView } from '../../../src/match/view/liveView';

const from = { x: 5, y: 12 }, to = { x: 45, y: 28 };
const flight: BallFlightSnap = {
  via: 'kick', from, to, fromLift: .4, startedTick: 10, arrivesTick: 58,
  kick: { peak: 8, endOverEnd: true },
};
function snapshot(tick: number, f?: BallFlightSnap, kind?: string): Snapshot {
  return {
    tick, players: [], label: '', events: kind ? [{ tick, kind, text: '', side: 'home', slot: 4 }] : [],
    ball: { ...from, holder: null, lift: .4, ...(f ? { flight: f } : {}) },
  };
}

describe('one oval from the boot (#2029)', () => {
  afterEach(() => bus.clear());

  it('keeps the same outline, ends and centre as the carried ball through four seam positions', () => {
    const { buf, frames } = ovalAtlas(), carried = ballPixels();
    const phases = new Set<string>();
    for (const frame of frames) {
      expect([frame.w, frame.h]).toEqual([carried.w, carried.h]);
      const colours = [];
      for (let x = 0; x < frame.w; x++) for (let y = 0; y < frame.h; y++) {
        const a = carried.get(x, y), b = buf.get(frame.x + x, y);
        expect(b.alpha).toBe(a.alpha);
        if (frame.name === '0' || x < 3 || x > 5 || y === 0 || y > 3) expect(b).toEqual(a);
        colours.push(b.color);
      }
      phases.add(colours.join(','));
    }
    expect(phases.size).toBe(4);
  });

  it.each([1, 2])('keeps a rising bomb inside the band clear of a phone’s controls at density %i', d => {
    const screen = { width: 740 * d, height: 360 * d };
    const centre = { x: 400, y: 255 };
    const ball = { x: 890, y: 70 };
    const zoom = d * 1.25;
    const fit = (point: typeof ball) => keepBallInFrame(centre, point, screen, zoom, FRAME_MARGIN, d);
    expect(fit(centre)).toEqual(centre);
    const safe = fit(ball);
    expect((ball.y - safe.y) * zoom + screen.height / 2).toBeCloseTo((FRAME_MARGIN.top + 10) * d);
    expect((ball.x - safe.x) * zoom + screen.width / 2).toBeCloseTo(screen.width - (FRAME_MARGIN.right + 10) * d);
  });

  it('rolls the seam of a punt, turns a drop kick end over end and keeps both steady under Reduce Motion', () => {
    const punt = { ...flight, kick: { peak: 13, endOverEnd: false } };
    const pose = (f: BallFlightSnap, t: number, mirror = 1, reduced = false) =>
      kickTurn(f, t, { x: 0, y: 0 }, { x: 400 * mirror, y: 80 }, reduced)!;
    expect([18, 20, 22, 24].map(t => pose(punt, t).seam)).toEqual([0, 1, 2, 3]);
    expect(pose(punt, 22).angle).toBeLessThan(0);
    expect(pose(punt, 40).angle).toBeGreaterThan(0);
    expect(pose(flight, 14).angle).toBeCloseTo(Math.PI / 2);
    expect(pose(flight, 18).angle).toBeCloseTo(Math.PI);
    for (const f of [flight, punt]) {
      expect(pose(f, 21.5, -1).angle).toBeCloseTo(-pose(f, 21.5).angle);
      expect(pose(f, 21.5, 1, true)).toMatchObject({ angle: 0, seam: 0 });
      expect(pose(f, 21.5)).toEqual(pose(structuredClone(f), 21.5));
    }
  });

  it('makes a single boot sound at launch even for a silent strike, then no second boot on a ruling or restored flight', () => {
    const heard: string[] = [];
    bus.on('match:kick-contact', e => heard.push(e.kind));
    const start = snapshot(10, flight);
    const sounds = new KickSounds();
    sounds.step(snapshot(9), start);
    for (const alpha of [0, .9, .9, 1]) sounds.draw(start, alpha);
    const resumed = new KickSounds();
    resumed.step(start, snapshot(11, flight));
    for (const kind of ['conversion', 'field-goal', 'penalty-goal', '40-20', 'on-full']) {
      expect(kickContact(snapshot(57, flight), snapshot(58, undefined, kind))).toBeUndefined();
    }
    expect(heard).toEqual(['boot']);
    for (const via of ['pass', 'roll', 'bounce'] as const) {
      expect(kickContact(snapshot(9), snapshot(10, { ...flight, via }))).toBeUndefined();
    }
  });

  it('holds the field goal drop, follows the flight to the posts and leaves Reduce Motion wide', () => {
    const watch = new KickWatch();
    const view = new LiveView({ players: { home: [], away: [] }, ball: { place() {} }, fieldToWorld: (x, y) => ({ x, y }) });
    const drop = snapshot(7);
    drop.phase = { kind: 'play', since: 1 };
    drop.ball.holder = { side: 'home', slot: 4 };
    drop.players = [{ ...from, ...drop.ball.holder, headX: 1, pose: 'kick', speed: 0,
      kick: { startedTick: 7, untilTick: 15, strikeTick: 10, kind: 'drop' } }];
    watch.observe(snapshot(6), drop, view, false);
    expect(watch.drop).toBe(drop.players[0]);
    expect(watch.kick).toBeNull();
    const runner = { speed: 2, slowFromStep: vi.fn() };
    watch.slowDrop(7, runner);
    watch.slowDrop(8, runner);
    expect(runner.slowFromStep).toHaveBeenCalledOnce();

    const strike = snapshot(10, flight, 'drop-goal');
    strike.players = drop.players;
    watch.observe(drop, strike, view, true);
    expect(watch.drop).toBeUndefined();
    const kick = watch.kick!;
    expect(kick.type).toBe('field-goal');
    const world = (x: number, y: number) => ({ x, y });
    const start = kickPoints(kick, world);
    const wide = kickPoints(kick, world, true);
    kick.path = Array(40).fill({ ...to, lift: 5 });
    expect(kickPoints(kick, world)[0]).toEqual(wide[0]);
    expect(kickPoints(kick, world)[0]).not.toEqual(start[0]);
    expect(kickPoints(kick, world, true)).toEqual(wide);
    expect(kick.ending).toBeUndefined();
  });

  it('draws a silent goal launch from the boot without marking the verdict on the grass', () => {
    const watch = new KickWatch();
    const launch = snapshot(10, flight);
    launch.players = [{ ...from, side: 'home', slot: 4, who: 'kicker', headX: 1, pose: 'kick', speed: 0,
      kick: { startedTick: 7, untilTick: 15, strikeTick: 10, kind: 'drop' } }];
    const view = new LiveView({ players: { home: [], away: [] }, ball: { place() {} }, fieldToWorld: (x, y) => ({ x, y }) });
    watch.observe(snapshot(9), launch, view, true);
    expect(watch.kick).toMatchObject({ strike: from, strikeTick: 10, type: 'goal', downTick: null });
    const ink = { setDepth: vi.fn().mockReturnThis(), clear() {}, fillStyle: vi.fn().mockReturnThis(), fillEllipse: vi.fn(),
      lineStyle: vi.fn().mockReturnThis(), strokeEllipse: vi.fn(), lineBetween: vi.fn() };
    const scene = { add: { graphics: () => ink } };
    const layer = new KickLayer(scene as unknown as ConstructorParameters<typeof KickLayer>[0], { air: 2, ground: 1 }, () => ({ home: 0, away: 1 }));
    watch.observe(launch, snapshot(11, flight), view, false);
    layer.update(watch.kick, 16, 1, (x, y) => ({ x, y }), () => null, { x: 45, y: 20, tick: 11 });
    expect(ink.lineBetween).toHaveBeenCalled();
    expect(ink.fillEllipse).not.toHaveBeenCalled();
    const result = snapshot(58, undefined, 'conversion');
    watch.observe(snapshot(57, flight), result, view, false);
    expect(watch.kick?.downTick).toBe(58);
    watch.observe(result, snapshot(59), view, true);
    expect(watch.kick).toBeNull();
  });

  it('marks the exact fractional hop once, even across a fast frame or a final-tick pickup', () => {
    const grubber: BallFlightSnap = { via: 'kick', from, to, startedTick: 10, arrivesTick: 33, fromLift: .3,
      grubber: { bounces: 4, peak: .9 } };
    const ticks: number[] = [];
    bus.on('match:kick-contact', e => { if (e.kind === 'turf') ticks.push(e.tick); });
    const sounds = new KickSounds();
    const watch = new KickWatch();
    const launch = snapshot(10, grubber, 'kick');
    watch.event({ ...launch.events[0]!, detail: 'grubber' }, launch);
    watch.tick(launch, { x: 10, y: -3 });
    let prev = launch;
    for (let t = 11; t <= 33; t++) {
      const s = t < 33 ? snapshot(t, grubber) : snapshot(t, undefined, 'set-start');
      for (const e of s.events) watch.event(e, s);
      watch.tick(s);
      sounds.step(prev, s);
      if (t === 16) {
        sounds.draw(s, .749);
        expect(ticks).toEqual([]);
        sounds.draw(s, .75);
        sounds.draw(s, .75);
        expect(ticks).toEqual([15.75]);
      } else if (t % 4 === 0 || t === 33) sounds.draw(s, 1);
      prev = s;
    }
    expect(ticks).toEqual([15.75, 21.5, 27.25, 33]);
    expect(watch.kick).toMatchObject({ strikeTip: { x: 10, y: -3 }, downTick: 33, flight: null });
    expect(watch.kick!.skids.map(p => [p.x, p.y, p.tick])).toEqual([
      [15, 16, 15.75], [25, 20, 21.5], [35, 24, 27.25], [45, 28, 33],
    ]);
    expect(turfContact(grubber, 17)).toBeUndefined();
    expect(watch.kick!.skids[0]!.strength).toBeGreaterThan(watch.kick!.skids[3]!.strength!);
  });

  it('drops a pending turf sound on a seek, even to the same tick on another kick', () => {
    const sounds = new KickSounds();
    const ticks: number[] = [];
    bus.on('match:kick-contact', e => ticks.push(e.tick));
    const b: BallFlightSnap = { via: 'bounce', from, to, startedTick: 58, arrivesTick: 74, fromLift: 0,
      rebound: { peak: 1.2, bounces: 3 } };
    const landing = snapshot(58, b);
    sounds.step(snapshot(57, flight), landing);
    sounds.draw(landing, .8);
    sounds.draw(structuredClone(landing), 1);
    sounds.step(landing, snapshot(59, b));
    expect(ticks).toEqual([]);
    expect(kickContact(snapshot(57, flight), landing)).toMatchObject({ kind: 'turf', tick: 58 });
    expect(kickContact(snapshot(57), snapshot(58, b, 'charge-down'))).toEqual({ kind: 'boot', tick: 58 });
    expect(turfContact(b, 64)?.tick).toBeCloseTo(58 + 16 / 3);
  });

  it('paints the last hop only when the displayed ball touches the line, even after the aerial trail has faded', () => {
    const graphics = () => ({ setDepth: vi.fn().mockReturnThis(), clear() {}, fillStyle: vi.fn().mockReturnThis(),
      fillEllipse: vi.fn(), lineStyle() {}, lineBetween() {} });
    const air = graphics(), ground = graphics();
    const scene = { add: { graphics: vi.fn().mockReturnValueOnce(air).mockReturnValueOnce(ground) } };
    const layer = new KickLayer(scene as unknown as ConstructorParameters<typeof KickLayer>[0], { air: 10, ground: 1 }, () => ({ home: 0, away: 1 }));
    const kick: Kick = { type: 'long', side: 'home', slot: 4, strike: from, strikeTick: 10, downTick: 58, reboundUntil: 74,
      flight: null, contest: null, winner: null, path: [], skids: [{ x: 45, y: 0, lift: 0, tick: 74 }] };
    const draw = (tick: number, elapsed: number) =>
      layer.update(kick, elapsed, 1, (x, y) => ({ x, y }), () => null, undefined, true, tick);
    draw(73.99, 3000);
    expect(ground.fillEllipse).not.toHaveBeenCalled();
    draw(74, 16);
    expect(ground.fillEllipse).toHaveBeenCalledOnce();
    draw(74, 0);
    expect(ground.fillEllipse).toHaveBeenCalledTimes(2);
    draw(75, 1000);
    expect(ground.fillEllipse).toHaveBeenCalledTimes(2);
  });
});
