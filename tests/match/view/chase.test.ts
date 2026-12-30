import { describe, expect, it } from 'vitest';
import { shirtForSeat, shirtSide } from '../../../src/art/match/crowd';
import { crowdSeats, CLASSIC_GROUND } from '../../../src/art/match/stadium';
import { FIELD_LENGTH, FIELD_WIDTH, MID_X, toFieldPt } from '../../../src/match/core/field';
import type { PlayerSnap, SimEvent, Snapshot } from '../../../src/match/core/snapshot';
import { DEFAULT_AWAY, DEFAULT_HOME, labSheet } from '../../../src/match/lab/sheets';
import { DEFAULT_ROTATION } from '../../../src/match/league/bench';
import { LiveSim } from '../../../src/match/league/live';
import { chaseFrame, followChase } from '../../../src/match/view/chase';
import { frontRow, watchChase } from '../../../src/scenes/matchChaseCrowd';
import { cameraFrame, FRAME_MARGIN } from '../../../src/match/view/kickLayer';
import { shownBreak } from '../../../src/match/view/lineBreak';
import { benchPoses, benchSeated } from '../../../src/match/view/officials';
import { fieldToWorldPoint } from '../../../src/scenes/matchField';

const event: SimEvent = { kind: 'line-break', tick: 100, side: 'home', slot: 2, playerId: 'wing', text: '' };
function play(dir: 1 | -1 = 1, y = 2) {
  const carrier: PlayerSnap = { side: 'home', slot: 2, who: 'wing', x: MID_X, y, headX: dir, speed: 8, pose: 'run', freeRun: true };
  const cover: PlayerSnap = { ...carrier, side: 'away', slot: 0, who: 'fullback', x: MID_X + 17 * dir, headX: -dir };
  const behind: PlayerSnap = { ...carrier, side: 'away', slot: 3, who: 'chaser', x: MID_X - 6 * dir };
  const s: Snapshot = {
    openRun: { dir, through: true }, tick: event.tick, phase: { kind: 'play', since: 1 }, attacking: 'home',
    label: '', events: [event], players: [carrier, cover, behind], ball: { x: carrier.x, y, lift: 0, holder: { side: 'home', slot: 2 } },
  };
  return { s, carrier, cover, behind };
}
const start = (s: Snapshot) => followChase(s, null, shownBreak(event, s));

describe.each([1, -1] as const)('one clean break, direction %i (#2007)', dir => {
  it('keeps a real last defender in shot, then follows a pursuer or clear grass', () => {
    const { s, cover, behind } = play(dir);
    const q = start(s)!;
    expect(q.cover).toBe(cover);
    // A second defender approaching from the side must not pull the lens back and forth.
    s.players.push({ ...cover, slot: 5, who: 'spare', x: MID_X + 10 * dir });
    s.tick++;
    expect(followChase(s, q)?.cover).toBe(cover);
    s.players.pop();
    cover.interchanging = true;
    const next = followChase(s, q)!;
    expect(next.age).toBe(1);
    expect(next.cover).toBe(behind);
    behind.headX *= -1;
    expect(followChase(s, next)?.cover).toBeNull();
    behind.headX *= -1;
    delete behind.freeRun;
    expect(followChase(s, next)?.cover).toBeNull();
  });

  it('stays quiet for a half break and ends on a release, replacement, stoppage or turnover', () => {
    const { s, cover } = play(dir);
    const q = start(s)!;
    cover.x = MID_X + 10 * dir;
    expect(start(s)).toBeNull();
    expect(followChase(s, null)).toBeNull();
    expect(followChase({ ...s, phase: { kind: 'tackle', since: s.tick } }, q)).toBeNull();
    expect(followChase({ ...s, ball: { ...s.ball, holder: null } }, q)).toBeNull();
    expect(followChase({ ...s, ball: { ...s.ball, holder: { side: 'home', slot: 4 } } }, q)).toBeNull();
    expect(followChase({ ...s, attacking: 'away' }, q)).toBeNull();
    expect(followChase({ ...s, openRun: { dir, through: false } }, q)).toBeNull();
    const changed = structuredClone(s);
    changed.players[0]!.who = 'reserve';
    expect(followChase(changed, q)).toBeNull();
    expect(followChase(changed, null, event)).toBeNull();
    delete s.openRun; // Includes a kick being set up.
    expect(followChase(s, q)).toBeNull();
  });

  it('protects the ball on either edge and gives replay and manual framing priority', () => {
    const world = (x: number, y: number) => fieldToWorldPoint(x, y, 540);
    const feet = (p: PlayerSnap) => { const f = toFieldPt(p); return world(f.fx, f.fy); };
    for (const y of [1, FIELD_WIDTH - 1]) for (const density of [1, 2]) {
      const { s, carrier, cover } = play(dir, y);
      const view = { width: 667 * density, height: 320 * density };
      for (const spread of [0, 18]) {
        cover.y = y < 2 ? y + spread : y - spread;
        const q = start(s)!;
        const f = chaseFrame(q, feet, world, view, 2 * density, density)!;
        expect(f.zoom).toBeGreaterThanOrEqual(density);
        for (const p of spread ? [carrier] : [carrier, cover]) {
          const spot = feet(p);
          const x = (spot.x - f.cx) * f.zoom + view.width / 2;
          const y = (spot.y - 18 - f.cy) * f.zoom + view.height / 2;
          expect(x).toBeGreaterThan(FRAME_MARGIN.left * density);
          expect(x).toBeLessThan(view.width - FRAME_MARGIN.right * density);
          expect(y).toBeGreaterThan(FRAME_MARGIN.top * density);
          expect(y).toBeLessThan(view.height - FRAME_MARGIN.bottom * density);
        }
        expect(cameraFrame(null, f, true)).toBeNull();
        const replay = { ...f, zoom: 3 };
        expect(cameraFrame(replay, f, false)).toBe(replay);
        expect(chaseFrame(q, () => null, world, view, 2, density)).toBeNull();
      }
    }
  });

  it('stages the nearby rows in sparse and full grounds, leaving the decision alone', () => {
    for (const y of [2, FIELD_WIDTH - 2]) {
      const { s, carrier } = play(dir, y);
      const q = start(s)!;
      carrier.x = dir > 0 ? FIELD_LENGTH - 4 : 4;
      const row = frontRow({ ...q, age: 14 });
      for (const fill of [.3, 1]) {
        const seats = crowdSeats({ ...CLASSIC_GROUND, fill });
        const reacting = seats.filter(seat => watchChase(row, seat, 'home', 0) === 8);
        expect(reacting.length).toBeGreaterThan(0);
        expect(reacting.length).toBeLessThan(seats.length / 4);
        for (const seat of reacting) {
          expect(watchChase({ ...row, age: 0 }, seat, 'home', 0)).not.toBe(8);
          expect(watchChase(row, seat, 'home', 3)).toBe(3);
          expect(watchChase(row, seat, 'home', 5)).toBe(5);
          if (watchChase(row, seat, 'away', 0) === 8) expect(watchChase(row, seat, 'home', 0)).toBe(8);
        }
      }
    }
  });
});

it('lets a neutral fan get up and a home fan stay seated regardless of the shirt assignment', () => {
  const row = { ...frontRow(start(play().s)!), age: 16 };
  const seats = crowdSeats().map(seat => ({ ...seat, gx: row.gx, gy: -2 }));
  const byShirt = (side: 'home' | null) => seats.filter(seat => shirtSide(shirtForSeat(seat)) === side)
    .map(seat => watchChase(row, seat, side, 0));
  for (const side of ['home', null] as const) expect(new Set(byShirt(side))).toEqual(new Set([0, 8]));
});

it('keeps empty, exiting and binned seats out of the two bench reactions', () => {
  const { s, carrier } = play();
  s.players.push({ ...carrier, who: 'binned', slot: 1, binned: true });
  const who = benchSeated({ name: 'Hosts', roster: [{ name: 'wing' }, { name: 'binned' }], bench: ['exit', 'new', 'last', 'prop', 'back'].map(name => ({ name })) }, 'home', s);
  expect(who).toEqual(['exit', 'new', 'last', 'prop', 'back']);
  who[0] = ''; // The jogger has his own picture.
  const chase = start(s)!;
  expect(benchPoses(who, 'home', chase)).toBeUndefined();
  expect(benchPoses(who, 'home', { ...chase, age: 3 })).toEqual(['sit', 'lean', 'sit', 'sit', 'sit']);
  expect(benchPoses(who, 'home', { ...chase, age: 12 })).toEqual(['sit', 'rise', 'lean', 'lean', 'sit']);
  expect(benchPoses(who, 'away', { ...chase, age: 12 })).toEqual(['sit', 'lean', 'sit', 'sit', 'sit']);
  expect(benchPoses([''], 'home', { ...chase, age: 12 })).toBeUndefined();
  expect(benchPoses(who, 'home', null)).toBeUndefined();
});

it('skips injured reserves in place on both benches, including the first choice to rise', () => {
  const who = ['10', '11', '', '13'];
  const chase = { ...start(play().s)!, age: 12 };
  const injured = { home: ['10', '11'], away: ['10'] };
  expect(benchPoses(who, 'home', chase, injured)).toEqual(['sit', 'sit', 'sit', 'rise']);
  expect(benchPoses(who, 'away', chase, injured)).toEqual(['sit', 'lean', 'sit', 'sit']);
  expect(benchPoses(who, 'home', chase, { home: ['10', '11', '13'] })).toBeUndefined();
  expect(who).toEqual(['10', '11', '', '13']);
});

it('keeps both injured players seated through the seed 80 break and preserves the earlier bench on replay', () => {
  const home = { ...labSheet(DEFAULT_HOME), rotation: DEFAULT_ROTATION };
  const away = { ...labSheet(DEFAULT_AWAY), rotation: DEFAULT_ROTATION };
  const sim = new LiveSim(home, away, 80, { touchJudges: true, scuffles: { mode: 'occasional' }, energy: 1, weather: 'clear', calls: [] });
  const opening = sim.snapshot();
  let first: Snapshot | undefined;
  while (sim.tick < 8940 && !sim.finished) {
    sim.step();
    if (!first && sim.tickEvents.some(e => e.kind === 'interchange' && e.side === 'home')) {
      const s = sim.snapshot();
      if (s.injuredOnBench?.home?.length === 1) first = s;
    }
  }
  const start = sim.snapshot();
  let chase = followChase(start, null, shownBreak(start.events.find(e => e.kind === 'line-break')!, start));
  for (let i = 0; i < 10; i++) {
    sim.step();
    chase = followChase(sim.snapshot(), chase);
  }
  const s = sim.snapshot();
  expect(chase).toMatchObject({ started: 8940, carrier: { who: 'Ryder Thornwell', side: 'home' } });
  expect(s.interchangeExits).toBeUndefined();
  const who = benchSeated(home, 'home', s);
  expect(who).toEqual(['Cash Leggett', 'Levi Fonoti', 'Brayden Gallagan', 'Jett Sidestepney']);
  expect(benchPoses(who, 'home', chase, s.injuredOnBench)).toEqual(['sit', 'sit', 'rise', 'lean']);
  expect(opening.injuredOnBench).toBeUndefined();
  expect(first?.injuredOnBench?.home).toHaveLength(1);
  expect(new Set(s.injuredOnBench?.home)).toEqual(new Set(who.slice(0, 2)));
  const replay = structuredClone(s);
  expect(benchPoses(benchSeated(home, 'home', replay), 'home', chase, replay.injuredOnBench)).toEqual(['sit', 'sit', 'rise', 'lean']);
}, 30_000);
