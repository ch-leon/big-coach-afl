// What a crowd of men must not hide: the ball, the man who kicked the goal, and each other. Measured on the
// paint itself, on every tick of whole matches.
import { describe, expect, it, vi } from 'vitest';
import { PixelBuffer } from '../../../src/art/pixel';
import { TEAMS } from '../../../src/match/aussie/sheets';
import type { ActKind, AussieSnapshot } from '../../../src/match/aussie/snapshot';
import {
  anchorsOf, BALL_ANGLES, BALL_CELL, BALL_SPINS, FootballerFrames, footballerTeam, FRAME_H, FRAME_W, ORIGIN_X, ORIGIN_Y, paintBall, paintBallLine, umpireLook,
} from '../../../src/match/aussie/view/art/footballer';
import { UMPIRES, type AnchorsOf, type StageBall } from '../../../src/match/aussie/view/contracts';
import { Stage } from '../../../src/match/aussie/view/stage';
import { ticksOf } from './match';

const cast = [...footballerTeam(TEAMS.local!, 'home'), ...footballerTeam(TEAMS.mallee!, 'away'), ...UMPIRES.map((u) => umpireLook(u.kind))];
const rig: AnchorsOf = (id, p) => anchorsOf(cast[id >= 1000 ? cast.length - UMPIRES.length + id - 1000 : id]!, p);
// The last is the match the lab opens on.
const SEEDS = [45, 395];
vi.setConfig({ testTimeout: 30000 });

function watch(seed: number, look: (st: Stage, s: AussieSnapshot) => void): void {
  const all = ticksOf(seed);
  const st = new Stage(all[0]!, rig);
  for (let i = 1; i < all.length; i++) {
    st.see(all[i]!);
    st.update(all[i - 1]!, all[i]!, 1);
    look(st, all[i]!);
  }
}

const round = (v: number, n: number): number => ((v % n) + n) % n;
const words = (b: PixelBuffer): Uint32Array => new Uint32Array(b.data.buffer, b.data.byteOffset, b.w * b.h);
const store = new FootballerFrames();
const page = new PixelBuffer(FRAME_W, FRAME_H);
/** The share of the ball's paint that is under men drawn in front of it. */
function covered(st: Stage, b: StageBall): number {
  const ball = words(paintBall(round(Math.round((b.angle / 360) * BALL_ANGLES), BALL_ANGLES), round(Math.floor(b.turn * BALL_SPINS), BALL_SPINS)));
  const dots: { x: number; y: number; under: boolean }[] = [];
  ball.forEach((c, i) => {
    if (c) dots.push({ x: b.x + ((i % BALL_CELL) + 0.5 - BALL_CELL / 2) / 2, y: b.ground - b.height + (Math.floor(i / BALL_CELL) + 0.5 - BALL_CELL / 2) / 2, under: false });
  });
  st.bodies.forEach((m, i) => {
    if (m.depth <= b.depth || Math.abs(m.x - b.x) > 40 || Math.abs(m.ground - b.ground) > 80) return;
    store.read(cast[i]!, m.picture, page);
    const px = words(page);
    for (const d of dots) {
      const [u, v] = [Math.floor(ORIGIN_X + (d.x - m.x) * 2), Math.floor(ORIGIN_Y + (d.y - m.ground + m.up) * 2)];
      if (u >= 0 && v >= 0 && u < FRAME_W && v < FRAME_H && px[v * FRAME_W + u]) d.under = true;
    }
  });
  return dots.filter((d) => d.under).length / dots.length;
}

describe('a crowd on the stage', () => {
  it('never swallows the ball: tapped, flying or loose, it or the line round it is there to be seen', () => {
    for (const seed of SEEDS) {
      let run = 0;
      let taps = 0;
      let hid = 0;
      let live = 0;
      watch(seed, (st, s) => {
        if (s.phase !== 'play' || !st.ball.visible) return void (run = 0);
        live++;
        const under = covered(st, st.ball) > 0.7;
        if (under) hid++;
        run = under && st.veil < 0.5 ? run + 1 : 0;
        if (s.events.some((e) => e.kind === 'tap' && e.tick === s.tick)) taps++;
        expect(run, `seed ${seed} tick ${s.tick}: lost behind somebody`).toBeLessThan(4);
      });
      expect(taps).toBeGreaterThan(5);
      // And the line is for now and then: it is nearly always the ball itself.
      expect(hid / live, `seed ${seed}`).toBeLessThan(0.04);
    }
  });

  it('knocks the first bounce out to one side, not down the back of the man who won it', () => {
    let now = -Infinity;
    let under = 0;
    watch(395, (st, s) => {
      if (now === -Infinity && s.events.some((e) => e.kind === 'tap' && e.tick === s.tick)) now = s.tick;
      if (s.tick - now < 12 && covered(st, st.ball) > 0.3) under++;
    });
    expect(now).toBeGreaterThan(0);
    expect(under).toBeLessThan(3);
  });

  it('has a line for every way the ball can lie, open in the middle', () => {
    for (let a = 0; a < BALL_ANGLES; a++) for (let s = 0; s < BALL_SPINS; s++) {
      const line = words(paintBallLine(a, s)).filter((c) => c !== 0).length;
      expect(line).toBeGreaterThan(40);
      expect(line).toBeLessThan(BALL_CELL * BALL_CELL * 0.4);
    }
  });

  it('keeps the men who were beaten out from in front of the party, their backs to it', () => {
    let seen = 0;
    let blocked = 0;
    let faced = 0;
    for (const seed of SEEDS) watch(seed, (st, s) => {
      const star = s.men.find((m) => m.act?.kind === 'cheer');
      // Give them a second to get there.
      if (!star || s.tick - s.phaseAt < 20) return;
      const him = st.bodies[star.id]!;
      for (const m of s.men) {
        if (m.act?.kind !== 'gutted') continue;
        const b = st.bodies[m.id]!;
        const [dx, dy] = [b.x - him.x, b.ground - him.ground];
        seen++;
        if (Math.abs(dx) < 28 && dy > -6 && dy < 45) blocked++;
        if (b.picture.anim === 'gutted' && Math.abs(dx) < 70 && Math.abs(dy) < 60 && (b.facing.view === 'front' || (b.facing.view === 'side' && b.facing.left === dx > 0))) faced++;
      }
    });
    expect(seen).toBeGreaterThan(500);
    expect(blocked / seen).toBeLessThan(0.01);
    expect(faced / seen).toBeLessThan(0.01);
  });

  it('three men under one ball are three men, from before they leave the ground', () => {
    const UP: ReadonlySet<ActKind> = new Set<ActKind>(['mark', 'fly', 'spoil', 'drop', 'grab']);
    let packs = 0;
    for (const seed of SEEDS) {
      const under = new Map<number, Set<number>>();
      for (const s of ticksOf(seed)) for (const m of s.men) if (m.act && UP.has(m.act.kind) && m.act.with !== null) under.set(m.act.hit, (under.get(m.act.hit) ?? new Set()).add(m.id));
      watch(seed, (st, s) => {
        for (const [hit, ids] of under) {
          if (ids.size < 3 || s.tick < hit - 6 || s.tick > hit) continue;
          if (s.tick === hit) packs++;
          const x = [...ids].map((id) => st.bodies[id]!.x).sort((a, b) => a - b);
          for (let i = 1; i < x.length; i++) expect(x[i]! - x[i - 1]!, `seed ${seed} tick ${s.tick}, ${s.tick - hit} from the ball`).toBeGreaterThan(8.5);
        }
      });
    }
    expect(packs).toBeGreaterThan(4);
  });

  it('gets down to a half volley, whether it sticks or not, and the ball is at his hands', () => {
    let seen = 0;
    for (const seed of [...SEEDS, 1, 7]) {
      let low = -1;
      let by = -1;
      watch(seed, (st, s) => {
        const b = s.ball;
        if (b.kind === 'air' && b.what === 'kick' && b.z1 < 0.8) low = b.t0 + b.ticks;
        if (s.tick === low - 1) by = s.men.find((m) => (m.act?.kind === 'receive' || m.act?.kind === 'drop') && m.act.hit === low)?.id ?? -1;
        if (s.tick !== low || by < 0) return;
        const him = st.bodies[by]!;
        const at = `seed ${seed} tick ${s.tick} ${him.picture.anim}`;
        expect(['receive', 'fumble'], at).toContain(him.picture.anim);
        expect(him.picture.reach, at).toBe('low');
        expect(him.up, at).toBe(0);
        // Down there it is nearer the grass than his belt.
        if (st.ball.visible) expect(st.ball.height, at).toBeLessThan(16);
        const hands = rig(by, him.picture)[st.ball.visible ? 'hands' : 'ball'];
        expect(hands.up, at).toBeLessThan(16);
        if (st.ball.visible) expect(Math.hypot(st.ball.x - him.x - hands.x, st.ball.ground - st.ball.height - (him.ground - hands.up)), at).toBeLessThan(6);
        seen++;
      });
    }
    expect(seen).toBeGreaterThan(2);
  });
});
