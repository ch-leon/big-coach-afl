import { describe, expect, it } from 'vitest';
import { crowdPose, POSE_FRAME, poseLift } from '../../../src/art/match/crowd';
import type { Side, Snapshot } from '../../../src/match/core/snapshot';
import { NINES } from '../../../src/match/league/rules';
import { finishCrowd } from '../../../src/match/view/finishCrowd';

function at(left: number, gap = 0, side: Side = 'home'): Snapshot {
  return {
    tick: 100, label: '', events: [],
    players: [{ who: 'p1', side, slot: 2, x: 0, y: 0, speed: 0, headX: 1, pose: 'run' }],
    ball: { x: 0, y: 0, lift: 0, holder: { side, slot: 2 } },
    clock: { half: 2, seconds: NINES.halfMinutes * 60 - left, minute: 4, finished: false, siren: left <= 0 },
    score: { home: 10, away: 10 + gap },
    phase: { kind: 'play', since: 81 },
  };
}

function tied(side: Side) {
  const s = at(0, 0, side);
  s.clock = { ...s.clock!, half: 3, seconds: 2, siren: false };
  s.phase!.golden = true;
  return s;
}

describe('the last set and golden point', () => {
  it('builds over one scoring play either way, stays up past the siren and resets on a seek', () => {
    const end = [60, 30, 10, 0].map(t => finishCrowd(at(t))!);
    expect(end[0]!.standing).toBeGreaterThan(0);
    expect(end[0]!.standing).toBeLessThan(end[1]!.standing);
    expect(end[1]!.standing).toBeLessThan(end[2]!.standing);
    expect(end[0]!.bed).toBeGreaterThan(1);
    expect(end[1]!.bed).toBeGreaterThan(end[0]!.bed);
    expect(end[2]!.bed).toBeGreaterThan(end[1]!.bed);
    expect(end[3]).toBe(end[2]);
    for (const sign of [-1, 1]) {
      expect(finishCrowd(at(0, 7 * sign))).toBe(end[3]);
      expect(finishCrowd(at(0, 8 * sign))).toBeNull();
    }
    expect(finishCrowd(at(61))).toBeNull();
    expect(finishCrowd(at(45))).toBe(end[0]);
  });

  it('leaves ordinary time, huddles, walk-offs and a decided game alone', () => {
    expect(finishCrowd()).toBeNull();
    const s = at(0);
    s.clock!.half = 1;
    expect(finishCrowd(s)).toBeNull();
    const g = tied('away');
    for (const kind of ['half-time', 'full-time', 'restart', 'try', 'conversion', 'set-piece']) {
      g.phase!.kind = kind;
      expect(finishCrowd(g)).toBeNull();
    }
    for (const kind of ['scrum', 'play', 'ruck', 'tackle']) {
      g.phase!.kind = kind;
      expect(finishCrowd(g)!.standing).toBeGreaterThan(finishCrowd(at(0))!.standing);
    }
    g.score!.home++;
    expect(finishCrowd(g)).toBeNull();
    g.score!.away++;
    g.clock!.finished = true;
    expect(finishCrowd(g)).toBeNull();
  });

  it.each(['away', 'home'] as const)('hushes for the actual %s kick and watches the ball whichever way it goes', side => {
    const g = tied(side);
    const waiting = finishCrowd(g)!;
    const k = g.players[0]!;
    k.kick = { kind: 'punt', startedTick: 99, strikeTick: 102, untilTick: 114 };
    expect(finishCrowd(g)).toBe(waiting);
    k.kick.kind = 'drop';
    expect(finishCrowd(g)!.bed).toBeLessThan(1);
    expect(finishCrowd(g)!.lookUp).toBeFalsy();
    k.kick.restartDir = 1;
    expect(finishCrowd(g)).toBe(waiting);
    g.tick = 102;
    g.ball.holder = null;
    const f = g.ball.flight = {
      via: 'kick', from: { x: 41, y: 28 }, to: { x: 62, y: 34 }, fromLift: 0.4,
      startedTick: 102, arrivesTick: 130, kick: { peak: 7, endOverEnd: true },
    };
    g.phase!.since = g.tick;
    expect(finishCrowd(g)).toBeNull(); // restart still airborne
    g.phase!.since = 81;
    delete k.kick;
    const shot = finishCrowd(g)!;
    expect(shot.bed).toBeLessThan(1);
    expect(shot.lookUp).toBe(true);
    f.to.y = 53;
    expect(finishCrowd(g)).toBe(shot);
    g.ball.flight = { ...f, kick: { ...f.kick, endOverEnd: false } };
    expect(finishCrowd(g)).toBe(waiting);
    g.ball.flight = { via: 'bounce', startedTick: 102, arrivesTick: 114, from: f.from, to: f.to, fromLift: 0.1 };
    expect(finishCrowd(g)).toBe(waiting); // blocked
  });

  it('keeps the same seats standing, with hands down, until the sides react', () => {
    const seats = Array.from({ length: 600 }, (_, i) => i / 601);
    const up = (t: number, tick: number) => seats.filter(r =>
      crowdPose(r, 'home', tick, { home: 0, away: 0, finish: finishCrowd(at(t)) }) === 8);
    const early = up(60, 1), late = up(10, 72);
    expect(early.length).toBeGreaterThan(40);
    expect(late.length).toBeGreaterThan(early.length * 2);
    expect(early.every(r => late.includes(r))).toBe(true);
    const mood = { home: 0, away: 0, finish: { standing: 1, lookUp: true } };
    expect(seats.every(r => crowdPose(r, 'away', 32, mood) === 9)).toBe(true);
    expect(poseLift(9)).toBe(poseLift(8));
    expect(POSE_FRAME[9]).toBe(POSE_FRAME[6]);
    const verdict = { home: 0, away: 1, groan: { home: 1, away: 0 } };
    // A replay can go back over the kick while those reactions would still be held.
    for (const side of ['home', 'away'] as const) {
      expect(seats.every(r => crowdPose(r, side, 32, { ...mood, ...verdict }) === 9)).toBe(true);
    }
    expect(seats.some(r => crowdPose(r, 'away', 32, verdict) === 2)).toBe(true);
    expect(seats.some(r => crowdPose(r, 'home', 32, verdict) === 5)).toBe(true);
  });
});
