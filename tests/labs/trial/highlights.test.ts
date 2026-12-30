import type Phaser from 'phaser';
import { describe, expect, it } from 'vitest';
import { buildKit } from '../../../src/art/match/kit';
import { appearanceFor } from '../../../src/art/prototype/player';
import { uniform } from '../../../src/labs/art/trial/frame';
import { highlight } from '../../../src/labs/art/trial/highlights';
import { catchHighlight } from '../../../src/labs/art/trial/catchHighlight';
import { drawRockets } from '../../../src/labs/art/trial/rocketBoots';
import { matchPose } from '../../../src/labs/art/trial/pose';
import type { Snapshot } from '../../../src/match/core/snapshot';
import { rocketBoots } from '../../../src/match/view/bombContest';
import { hitHighlight } from '../../../src/labs/art/trial/hitHighlight';
import { tryHighlight } from '../../../src/labs/art/trial/tryHighlight';
import { fallenTackler, type MissFrame } from '../../../src/labs/art/trial/miss';
import { drawMiss } from '../../../src/labs/art/trial/missEffects';
import { launchHeight, missedPose } from '../../../src/labs/art/trial/missPose';

const player = { side: 'away' as const, slot: 7, who: 'runner' };
const person = uniform('home', 'tackler', buildKit(0x263363, 0xdb1071, 'v'), appearanceFor('tackler', 'prop'));

function pixels(draw: (g: Phaser.GameObjects.Graphics) => void) {
  const rectangles: number[][] = [];
  let paint: number[];
  const g = {
    fillStyle(c: number, a = 1) { paint = [c, a]; return this; },
    fillRect(x: number, y: number, w: number, h: number) { rectangles.push([x, y, w, h, ...paint]); return this; },
  };
  draw(g as unknown as Phaser.GameObjects.Graphics);
  return rectangles;
}

describe('exceptional match pictures', () => {
  it('keeps every highlight uncommon, stable across seeks and independent of position', () => {
    const moves = ['hit', 'bump', 'dummy', 'dive', 'catch', 'contest', 'wrestle'] as const;
    const draws = moves.map(move => Array.from({ length: 1024 }, (_, tick) => highlight(move, tick, player)));
    for (const [i, draw] of draws.entries()) {
      expect(draw.filter(Boolean).length).toBeGreaterThan(10);
      expect(draw.filter(Boolean).length).toBeLessThan(512);
      for (let t = 1023; t >= 0; t -= 11) expect(highlight(moves[i], t, { ...player })).toBe(draw[t]);
    }
    expect(draws[4].filter(Boolean).length).toBeLessThan(draws[5].filter(Boolean).length);
  });

  it('keeps wings more common, with the same choice for a named jumper through a seek or shirt change', () => {
    const clock = { half: 1, seconds: 75, minute: 2, siren: false, finished: false };
    const s: Snapshot = { tick: 2127, players: [], events: [], label: '', clock, score: { home: 0, away: 0 },
      ball: { x: 45, y: 30, lift: 1, holder: null } };
    const wade = { side: 'away' as const, slot: 0, who: 'Wade Fullbrook' };
    const picks = Array.from({ length: 1024 }, (_, t) => rocketBoots(s, wade, t));
    expect(picks.filter(Boolean).length).toBeGreaterThan(240);
    expect(picks.filter(Boolean).length).toBeLessThan(410);
    for (let t = 1023; t >= 0; t -= 13) {
      expect(rocketBoots({ ...s, tick: t - 3 }, { ...wade, slot: 4 }, t)).toBe(picks[t]);
    }
    expect(rocketBoots(s, wade, 2127)).toBe(true);
    expect(rocketBoots(s, wade, 1102)).toBe(false);
    clock.half = 2;
    for (const lead of [-8, -7, -6, 0, 6, 7, 8]) {
      s.score = { home: 18 + lead, away: 18 };
      expect(rocketBoots(s, wade, 2127)).toBe(Math.abs(lead) > 7);
    }
    expect(rocketBoots({ ...s, phase: { kind: 'play', since: 1, golden: true } }, wade, 2127)).toBe(false);
    expect(rocketBoots({ ...s, clock: { ...clock, finished: true } }, wade, 2127)).toBe(false);
    clock.half = 3;
    expect(rocketBoots(s, wade, 2127)).toBe(false);
  });

  it('follows both boots in either direction and leaves only the last puffs as the player lands', () => {
    const q = matchPose(person.look, { action: 'airCatch', frame: 0, facing: 'front', left: false,
      possession: false, who: 'tackler', lift: 18 }, 0);
    const before = structuredClone(q);
    const ink = (t: number, left: boolean) => pixels(g => drawRockets(g, 150, 100, t, 18, q, left));
    expect(ink(-4, false)).toEqual([]);
    expect(ink(5, true)).toEqual([]);
    const a = ink(0, false), b = ink(0, true);
    expect(a.filter(r => r[4] === 0xc0eeff)).toHaveLength(2);
    expect(a.filter(r => r[4] === 0xfffee2).length).toBeGreaterThan(10);
    expect(a).toHaveLength(b.length);
    for (const [i, [x, y, w, h, colour, alpha]] of a.entries()) {
      const [otherX, ...rest] = b[i]!;
      expect(Math.abs(x + otherX + w - 300)).toBeLessThanOrEqual(1);
      expect(rest).toEqual([y, w, h, colour, alpha]);
      expect(y).toBeGreaterThan(62);
      expect(y + h).toBeLessThanOrEqual(104);
    }
    expect(ink(4, false).every(r => r[1] > 94)).toBe(true);
    expect(ink(0, false)).toEqual(a);
    expect(q).toEqual(before);
  });

  it('moves the jet collar with the sole as the boot turns around its ankle', () => {
    const q = matchPose(person.look, { action: 'airCatch', frame: 0, facing: 'front', left: false,
      possession: false, who: 'tackler', lift: 18 }, 0);
    const collar = (angle: number) => {
      const pose = { ...q, near: { ...q.near, angle, left: false } };
      return pixels(g => drawRockets(g, 150, 100, 0, 18, pose, false)).find(r => r[4] === 0xc0eeff)!;
    };
    const [x, y] = collar(-90);
    const [u, v] = collar(90);
    expect(x - u).toBe(4);
    expect(v - y).toBeGreaterThanOrEqual(2);
  });

  it('sweeps the wings from shoulder height, folds them and sheds feathers above the grass', () => {
    const ink = (age: number, height: number) => pixels(g => catchHighlight(g, 150, 100, age, height));
    const full = ink(-1, 36), low = ink(-1, 29);
    expect(low).toEqual(full.map(([x, y, ...rest]) => [x, y + 7, ...rest]));
    const span = (age: number) => Math.max(...ink(age, 35).filter(r => r[4] === 0x1a7589 && r[2] === 1).map(r => r[0]));
    expect(span(-1)).toBeGreaterThan(span(-3));
    expect(span(-1)).toBeGreaterThan(span(3));
    for (let age = -4; age < 5; age += .25) {
      expect(ink(age, 12).every(([x, y, w, h]) => [x, y, w, h].every(Number.isInteger)
        && w > 0 && h > 0 && y + h <= 100)).toBe(true);
    }
    const drift = ink(4, 18);
    expect(drift.some(([x]) => x < 110)).toBe(true);
    expect(drift.some(([x]) => x > 190)).toBe(true);
    expect(ink(5, 18)).toEqual([]);
    expect(ink(-1, 36)).toEqual(full);
  });

  it.each(['collapse', 'shoulder', 'airWrap'] as const)('adds the %s gag only during its own action', reaction => {
    const frame: MissFrame = { reaction, frame: 17, left: false, back: false, x: 5, y: 12, ground: false, fend: false };
    const special = { ...frame, highlight: true };
    const normal = drawMiss(person, frame).data;
    const image = drawMiss(person, special);
    expect(image.data.some((v, i) => v !== normal[i])).toBe(true);
    for (const i of [0, 40]) {
      const base = drawMiss(person, { ...frame, frame: i }).data;
      expect(drawMiss(person, { ...special, frame: i }).data.every((v, j) => v === base[j])).toBe(true);
    }
    if (reaction === 'shoulder') {
      const p = missedPose(special).pose;
      expect(p.near.sockOnly && p.far.sockOnly).toBe(true);
      expect(missedPose(frame).pose.near.sockOnly).toBe(false);
    }
    if (reaction === 'collapse') expect(launchHeight(special)).toBe(0);
  });

  it('gives only the first beaten defender the flock and keeps the approved fall path', () => {
    const falls = [0, 1, 2].map(index => fallenTackler({
      tick: 4014, carrier: player, runX: 1, runY: 0, x: 0, y: 0, behind: true, wrestle: true, index,
    }, 4021, 1, { x: 14, y: 10 }, () => ({ x: 50, y: 20 }), 0));
    expect(falls.map(f => f.highlight)).toEqual([true, false, false]);
    expect(falls.every(f => f.x < 50 && launchHeight(f) === 0)).toBe(true);
  });

  it('draws stable pixel effects and clears the field after the hit, catch and slide', () => {
    for (const draw of [
      (t: number) => pixels(g => hitHighlight(g, 150, 100, -1, t)),
      (t: number) => pixels(g => catchHighlight(g, 150, 100, t, 18)),
      (t: number) => pixels(g => tryHighlight(g, 150, 100, 1, t, 12)),
    ]) {
      const sample = draw(3);
      expect(sample.length).toBeGreaterThan(0);
      expect(draw(20)).toEqual([]);
      expect(draw(3)).toEqual(sample);
      expect(sample.every(row => row.slice(0, 4).every(Number.isInteger))).toBe(true);
    }
    expect(pixels(g => tryHighlight(g, 0, 0, -1, 5, 12)).every(([x]) => x > 0)).toBe(true);
    expect(pixels(g => tryHighlight(g, 0, 0, 1, 5, 12)).every(([x]) => x < 0)).toBe(true);
  });
});
