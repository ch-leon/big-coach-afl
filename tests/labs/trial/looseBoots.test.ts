import { describe, expect, it, vi } from 'vitest';
vi.mock('phaser', () => ({ default: { Scenes: { Events: { SHUTDOWN: 'shutdown' } } } }));
import { buildKit } from '../../../src/art/match/kit';
import { appearanceFor } from '../../../src/art/prototype/player';
import { uniform } from '../../../src/labs/art/trial/frame';
import { fallenTackler, type MissFrame } from '../../../src/labs/art/trial/miss';
import { drawMiss } from '../../../src/labs/art/trial/missEffects';
import { missedPose } from '../../../src/labs/art/trial/missPose';
import { DEFAULTS, Tiles } from '../../../src/labs/art/trial/tiles';
import { TrialView } from '../../../src/labs/art/trial/view';
import type { PlayerSnap, Snapshot } from '../../../src/match/core/snapshot';
import { LiveSim } from '../../../src/match/league/live';
import { bootsGiveChase } from '../../../src/match/view/contactAnimation';
import { scene, sheet } from './scene';

const man = 'Cruz Goalby';
const person = uniform('home', man, buildKit(0xeee331, 0x721e11, 'v'), appearanceFor(man, 'winger'));
const fall = { tick: 186, carrier: { side: 'away' as const, slot: 7, who: 'Hunter Faleolo' },
  behind: false, index: 0, wrestle: false, x: 36, y: 38, runX: -.948, runY: .318 };
const p: PlayerSnap = { side: 'home', slot: 4, who: man, pose: 'down', headX: 1, speed: 0, x: 36, y: 38, fall };
const clock = { half: 1, seconds: 15, minute: 1, siren: false, finished: false };
const snap: Snapshot = { tick: 193, clock, players: [p], phase: { kind: 'play', since: 186 }, score: { home: 0, away: 0 },
  ball: { x: 35, y: 37, holder: fall.carrier, lift: 1 }, events: [], label: '' };
const at = (frame: number, chase?: 1 | -1): MissFrame => ({
  reaction: 'shoulder', frame, left: false, back: false, x: 100, y: 10, ground: false, fend: false,
  highlight: true, ...(chase ? { chase } : {}),
});

describe('a second finish for the existing shoulder gag', () => {
  it('stays with one named first-half defender through a seek, shirt change or score', () => {
    expect(bootsGiveChase(snap, p)).toBe(true);
    expect(bootsGiveChase({ ...snap, tick: 198, score: { home: 0, away: 4 } }, { ...p, slot: 0 })).toBe(true);
    expect(bootsGiveChase(snap, { ...p, side: 'away', who: 'Toby Cobbleton', fall: { ...fall, tick: 3275 } })).toBe(false);
    const noFall = { ...p };
    delete noFall.fall;
    expect(bootsGiveChase(snap, noFall)).toBe(false);
    for (const unavailable of [{ binned: true }, { who: '' },
      { fall: { ...fall, wrestle: true } }, { fall: { ...fall, index: 1 } }]) {
      expect(bootsGiveChase(snap, { ...p, ...unavailable })).toBe(false);
    }
    for (const late of [{ clock: { ...clock, half: 2 } }, { clock: { ...clock, half: 3 } },
      { clock: { ...clock, finished: true } }, { phase: { kind: 'play', since: 1, golden: true } }]) {
      expect(bootsGiveChase({ ...snap, ...late }, p)).toBe(false);
    }
    const feet = { x: 10, y: 25 };
    expect(fallenTackler(fall, 193, 1, feet, () => feet, 0).highlight).toBe(true);
  });

  it('chases the runner from either approach and clears on a paused change of motion preference', () => {
    const sheets = { home: sheet('H'), away: sheet('A') };
    sheets.home.roster![p.slot].name = man;
    sheets.away.roster![fall.carrier.slot].name = fall.carrier.who;
    const opening = new LiveSim(sheets.home, sheets.away, 1).snapshot();
    const motion = { matches: false };
    vi.stubGlobal('window', { matchMedia: () => motion });
    const miss = vi.spyOn(Tiles.prototype, 'miss');
    const view = new TrialView(scene({ contact: true }).surface, sheets);
    try {
      view.drawing.select(88);
      const seek = (behind: boolean, runX: number) => {
        miss.mockClear();
        const players = opening.players.map(a => a.side === p.side && a.slot === p.slot
          ? { ...p, fall: { ...fall, behind, runX } } : a);
        const frame = { ...snap, players };
        view.draw(frame, frame, 1);
        expect(view.drawing.report().reason).toBe('trial');
        return miss.mock.calls[0]?.[2];
      };
      for (const runX of [-1, 1]) for (const behind of [true, false]) {
        const m = seek(behind, runX)!;
        expect(m.chase! * (m.left ? -1 : 1)).toBe(runX);
      }
      const live = seek(false, -1);
      motion.matches = true;
      expect(seek(false, -1)).toBeUndefined();
      motion.matches = false;
      expect(seek(false, -1)).toEqual(live);
      view.drawing.select(44);
      expect(seek(false, -1)).toBeUndefined();
    } finally {
      view.drawing.dispose(false);
      miss.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it('keeps the tackle, socks and recovery intact and leaves ordinary misses alone', () => {
    for (const frame of [0, 4, 5, 13, 18, 23, 33, 34, 40]) {
      const original = drawMiss(person, at(frame));
      for (const dir of [-1, 1] as const) {
        const m = at(frame, dir);
        const chasing = drawMiss(person, m);
        expect(missedPose(m)).toEqual(missedPose(at(frame)));
        expect(chasing.data.some((v, i) => original.data[i] !== v)).toBe(frame >= 5 && frame < 34);
      }
    }
    const ordinary = drawMiss(person, { ...at(17), highlight: false });
    const other = drawMiss(person, { ...at(17, -1), highlight: false });
    expect(ordinary.data.every((v, i) => v === other.data[i])).toBe(true);
  });

  it('keeps both sets of studs clear and moves each plant downfield in alternate steps', () => {
    for (const dir of [-1, 1] as const) {
      const positions = [10, 14, 18, 22, 26].map((frame, i) => {
        const tile = drawMiss(person, at(frame, dir));
        const y = 106 + (i % 2 ? 32 : 12);
        const studs = Array.from({ length: 96 }, (_, x) => x).filter(x => tile.get(x, y + 4).alpha > 0);
        expect(studs.length).toBeGreaterThan(8);
        return studs[0];
      });
      for (let i = 1; i < positions.length; i++) {
        expect((positions[i] - positions[i - 1]) * dir).toBeGreaterThan(8);
      }
    }
  });

  it('caches each version separately and reuses the same wide canvas on seek', () => {
    const tiles = new Tiles(scene().surface, 88, DEFAULTS);
    try {
      for (const dir of [undefined, -1, 1, 1, -1, undefined] as const) tiles.miss(0, person, at(17, dir));
      expect(tiles.report()).toMatchObject({ painted: 3, decoded: 2, uploaded: 5, textures: 1 });
    } finally {
      tiles.close(false);
    }
  });
});
