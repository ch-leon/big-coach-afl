import { beforeAll, describe, expect, it } from 'vitest';
import { CENTRE, HALF_GOAL, HALF_MOUTH, LENGTH } from '../../../src/match/aussie/ground';
import { goingTo, type AussieSnapshot } from '../../../src/match/aussie/snapshot';
import { Camera, lookingAtGoals } from '../../../src/match/aussie/view/camera';
import { aussieLayout, BEHIND_POST_H, corners, FIGURE_HALF, FIGURE_PX, GOAL_POST_H, GROUND, insideRect, NO_INSETS, toScreen, type AussieLayout, type Insets, type Rect, type Viewport } from '../../../src/match/aussie/view/layout';
import { shotCardAt } from '../../../src/match/aussie/view/shotSeat';
import type { Spot } from '../../../src/match/aussie/view/contracts';
import { toField, toWorld } from '../../../src/match/aussie/view/project';
import { Stage } from '../../../src/match/aussie/view/stage';
import { densityFor } from '../../../src/world/viewport';
import { ticksOf } from './match';

const NOTCH: Insets = { top: 0, right: 47, bottom: 21, left: 47 };
const screen = (vp: Viewport, dpr: number, safe: Insets = NO_INSETS): AussieLayout => aussieLayout(vp, safe, densityFor(dpr));
const SEEDS = [1, 2, 3, 44];
/** The least of the ball's air at the edge that is let go for the drop, world px. */
const AIR = 9;
/**
 * `drop`: % of kicks with the drop in the picture 0.4 s after the boot, at least. `fits`: the same, of the kicks that
 * can have the ball and the drop in at once. `under`: % of live ticks with the ball or the drop under a corner, at
 * most. `whole`: all four posts go in the window at all (they stand 182 world px and want
 * all of a 390 or most of a 340). `gone`: % of a set shot he is out of the picture for the goals, at most.
 * `ends`: % of live ticks with the ball inside 31 m of a goal that have both its big posts in, at least; 11 to 25 on
 * the small ones when nothing asked for them.
 *
 * A long kick is further than a short window is high, and the ball is never let out of the window, so `drop` has a
 * ceiling. In these four matches (271 kicks), the ball given 9 world px of air, against what is seen:
 *
 *   844x390 at 3   99.6, 98.9     750x319 at 3   86.7, 85.2     844x390 at 2.625   94.5, 93.0
 *   844x340 at 3   93.4, 90.4     800x360 at 3   97.0, 95.9     750x319 at 2.625   81.9, 77.1
 *   750x369 at 3   98.5, 96.7     at 2 everything fits, and is seen
 *
 * What is between the two is the price of a picture that does not whip about. With no limit on its speed 800x360 is
 * still 95.9, 844x340 is 91.1 and 750x319 at 2.625 is 79.7, and it goes at more than twice the pace to get them.
 */
interface Case { name: string; l: AussieLayout; drop: number; fits: number; under: number; whole: boolean; gone: number; ends: number }
const SCREENS: Case[] = [
  { name: '844x390 at 3', l: screen({ w: 844, h: 390 }, 3), drop: 98, fits: 96, under: 1, whole: true, gone: 14, ends: 45 },
  { name: '844x340 at 3', l: screen({ w: 844, h: 340 }, 3), drop: 90, fits: 96, under: 2, whole: true, gone: 14, ends: 45 },
  { name: '750x369 clear at 3', l: screen({ w: 844, h: 390 }, 3, NOTCH), drop: 96, fits: 96, under: 2, whole: true, gone: 14, ends: 45 },
  { name: '750x319 clear at 3', l: screen({ w: 844, h: 340 }, 3, NOTCH), drop: 84, fits: 96, under: 2, whole: false, gone: 14, ends: 45 },
  { name: '800x360 at 3', l: screen({ w: 800, h: 360 }, 3), drop: 96, fits: 96, under: 2, whole: true, gone: 14, ends: 45 },
  { name: '667x375 at 2', l: screen({ w: 667, h: 375 }, 2), drop: 98, fits: 96, under: 1, whole: true, gone: 14, ends: 45 },
  { name: '844x390 at 2', l: screen({ w: 844, h: 390 }, 2), drop: 98, fits: 96, under: 1, whole: true, gone: 14, ends: 45 },
  { name: '844x390 at 2.625', l: screen({ w: 844, h: 390 }, 2.625), drop: 92, fits: 96, under: 2, whole: true, gone: 14, ends: 45 },
  // The least there is: a short window, both ears and a home bar.
  { name: '750x319 clear at 2.625', l: screen({ w: 844, h: 340 }, 2.625, NOTCH), drop: 76, fits: 94, under: 2, whole: false, gone: 16, ends: 30 },
];

/** What the stage tells the camera at every tick, played once for each match however many screens watch it. */
interface Seen { ball: Spot; cutAt: number }
const played = new Map<number, Seen[]>();
function staged(seed: number): Seen[] {
  let out = played.get(seed);
  if (!out) {
    const all = ticksOf(seed);
    const stage = new Stage(all[0]!);
    out = all.map((s) => {
      stage.see(s);
      return { ball: { ...stage.lastBall }, cutAt: stage.cutAt };
    });
    played.set(seed, out);
  }
  return out;
}
/** Plays a match through the camera, handing over every tick's window. */
function watch(l: AussieLayout, seed: number, each: (s: AussieSnapshot, w: Rect, ball: Spot, cam: Camera, prev: AussieSnapshot) => void, to = Infinity): Camera {
  const all = ticksOf(seed);
  const seen = staged(seed);
  const cam = new Camera(l, all[0]!, seen[0]!.ball);
  for (let i = 1; i < all.length && i <= to; i++) {
    const { ball, cutAt } = seen[i]!;
    cam.see(all[i]!, ball, cutAt);
    each(all[i]!, cam.frame(1, ball), ball, cam, all[i - 1]!);
  }
  return cam;
}
const onPage = (l: AussieLayout, w: Rect, x: number, y: number): { x: number; y: number } => toScreen(l, { x: w.x + w.w / 2, y: w.y + w.h / 2 }, { x, y }, l.view.w / w.w - 1);
/** The posts at one end, and how many of the four can be seen from the grass to the top. */
const posts = (l: AussieLayout, w: Rect, way: 1 | -1): number => [[HALF_GOAL, GOAL_POST_H], [-HALF_GOAL, GOAL_POST_H], [HALF_MOUTH, BEHIND_POST_H], [-HALF_MOUTH, BEHIND_POST_H]].filter(([off, up]) => {
  const p = toWorld(way > 0 ? 100 : 0, CENTRE.y + off!);
  return insideRect(l.clear, onPage(l, w, p.x, p.y)) && insideRect(l.clear, onPage(l, w, p.x, p.y - up!));
}).length;

/** Both big posts, their feet and `up` world px of them. */
const mouth = (l: AussieLayout, w: Rect, way: 1 | -1, up: number): boolean => [HALF_GOAL, -HALF_GOAL].every((off) => {
  const p = toWorld(way > 0 ? LENGTH : 0, CENTRE.y + off);
  return insideRect(l.clear, onPage(l, w, p.x, p.y)) && insideRect(l.clear, onPage(l, w, p.x, p.y - up));
});

// The matches are played before anything is timed.
beforeAll(() => {
  for (const seed of SEEDS) staged(seed);
}, 60_000);

describe.each(SCREENS)('the camera at $name', ({ l, drop, fits: least, under, whole, gone: most, ends }) => {
  it('has the ball always, the drop early, men round it, nothing important under a corner and the goals before a set shot', () => {
    const wrong: string[] = [];
    let live = 0;
    let hidden = 0;
    let kicks = 0;
    let late = 0;
    let near = 0;
    let nearSeen = 0;
    let fits = 0;
    let fitsSeen = 0;
    let shots = 0;
    let shotTicks = 0;
    let gone = 0;
    let goneMost = 0;
    let end = 0;
    let endSeen = 0;
    const speeds: number[] = [];
    for (const seed of SEEDS) {
      let was: Rect | null = null;
      let four = false;
      let two = false;
      let both = false;
      let lost = 0;
      watch(l, seed, (s, w, b, cam, prev) => {
        const at = onPage(l, w, b.x, b.ground - b.height);
        const to = goingTo(s);
        const d = to && toWorld(to.x, to.y);
        if (w.x < GROUND.x - 1 || w.y < GROUND.y - 1 || w.x + w.w > GROUND.x + GROUND.w + 1 || w.y + w.h > GROUND.y + GROUND.h + 1) wrong.push(`${seed}:${s.tick} off the ground`);
        if (w.w !== l.view.w) wrong.push(`${seed}:${s.tick} zoomed`);
        if (was && cam.cutAt !== s.tick) speeds.push(Math.hypot(w.x - was.x, w.y - was.y) * l.artPx * 20);
        // Cuts are for a ball that has turned up somewhere else, which is between passages.
        if (cam.cutAt === s.tick && s.phase !== 'set-up') wrong.push(`${seed}:${s.tick} cut in play`);
        was = w;
        if (s.phase === 'play') {
          live++;
          const in_ = insideRect(l.clear, at);
          if (!in_ && !s.shot) wrong.push(`${seed}:${s.tick} lost the ball ${s.ball.kind}`);
          const page = d && onPage(l, w, d.x, d.y);
          if (corners(l).some((c) => insideRect(c, at) || (page && insideRect(c, page)))) hidden++;
          if (!s.shot) for (const m of s.men) {
            const p = toWorld(m.at.x, m.at.y);
            if (Math.hypot(p.x - b.x, (p.y - b.ground) * 2) > 120 * Math.SQRT2) continue;
            near++;
            if (insideRect(l.clear, onPage(l, w, p.x, p.y - FIGURE_PX / 2))) nearSeen++;
          }
        }
        if (d && s.ball.kind === 'air' && s.tick === s.ball.t0 + 8) {
          kicks++;
          const seen = insideRect(l.clear, onPage(l, w, d.x, d.y), 5) && insideRect(l.clear, onPage(l, w, d.x, d.y - 18));
          if (!seen) late++;
          const [bx, by] = [b.x, b.ground - b.height];
          const five = 5 / l.artPx;
          if (Math.max(bx + AIR, d.x + five) - Math.min(bx - AIR, d.x - five) <= l.clear.w / l.artPx && Math.max(by + AIR, d.y + five) - Math.min(by - AIR, d.y - 18) <= l.clear.h / l.artPx) {
            fits++;
            if (seen) fitsSeen++;
          }
        }
        // Play near a goal has the goal in it.
        const at50 = toField(b.x, b.ground).x;
        if (s.phase === 'play' && !s.shot && Math.min(at50, LENGTH - at50) < 31) {
          end++;
          if (mouth(l, w, at50 > CENTRE.x ? 1 : -1, 2)) endSeen++;
        }
        if (s.shot) {
          // He is never lost sight of for more than a look at the goals.
          const way = s.attack[s.men[s.shot.by]!.side];
          const him = toWorld(s.men[s.shot.by]!.at.x, s.men[s.shot.by]!.at.y);
          const there = insideRect(l.clear, onPage(l, w, him.x, him.y)) && insideRect(l.clear, onPage(l, w, him.x, him.y - FIGURE_PX));
          if (!prev.shot) { four = two = both = false; lost = 0; }
          shotTicks++;
          lost = there ? 0 : lost + 1;
          if (!there) gone++;
          goneMost = Math.max(goneMost, lost);
          four ||= posts(l, w, way) === 4;
          two ||= mouth(l, w, way, 40);
          both ||= there && mouth(l, w, way, 28);
        } else if (prev.shot) {
          shots++;
          if (!two && !both) wrong.push(`${seed}:${s.tick} had a shot with no goals`);
          if (whole && !both && !four) wrong.push(`${seed}:${s.tick} a look at the goals without all four posts`);
        }
      });
    }
    expect(wrong.slice(0, 6)).toEqual([]);
    expect(kicks).toBeGreaterThan(200);
    expect(100 * (1 - late / kicks)).toBeGreaterThanOrEqual(drop);
    expect((100 * hidden) / live).toBeLessThanOrEqual(under);
    expect((100 * nearSeen) / near).toBeGreaterThan(95);
    expect(shots).toBeGreaterThan(15);
    expect((100 * fitsSeen) / fits).toBeGreaterThanOrEqual(least);
    // From too far out to have him and the goals at once, it leaves him for them, once, for a second and three quarters at most.
    expect(goneMost).toBeLessThanOrEqual(34);
    expect((100 * gone) / shotTicks).toBeLessThan(most);
    expect((100 * endSeen) / end).toBeGreaterThan(ends);
    speeds.sort((x, y) => x - y);
    expect(speeds[Math.floor(speeds.length * 0.95)]!).toBeLessThan(480);
  }, 15000);
});

/** Every size he might hold it at, long way and upright, and the two more matches the checks were made on. */
const HELD = [
  screen({ w: 844, h: 340 }, 3), screen({ w: 852, h: 345 }, 3), screen({ w: 844, h: 300 }, 3), screen({ w: 844, h: 340 }, 3, NOTCH), screen({ w: 750, h: 319 }, 3),
  screen({ w: 667, h: 375 }, 2), screen({ w: 852, h: 345 }, 1), screen({ w: 390, h: 780 }, 3), screen({ w: 375, h: 667 }, 2),
];
const over = (a: Rect, b: Rect): number => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

describe('a set shot, with the card up', { timeout: 15000 }, () => {
  it.each([1, 3, 45])('never has him under anything, nor the goals under the card, from the walk back to the kick: seed %i', (seed) => {
    for (const l of HELD) {
      const name = `${l.vp.w}x${l.vp.h} at ${l.density}`;
      let ticks = 0;
      let out = 0;
      watch(l, seed, (s, w) => {
        const card = shotCardAt(l, s);
        if (!s.shot || !card) return;
        ticks++;
        const him = toWorld(s.men[s.shot.by]!.at.x, s.men[s.shot.by]!.at.y);
        const p = onPage(l, w, him.x - FIGURE_HALF, him.y - FIGURE_PX);
        const box: Rect = { x: p.x, y: p.y, w: 2 * FIGURE_HALF * l.artPx, h: FIGURE_PX * l.artPx };
        const covered = [...corners(l), card].reduce((sum, c) => sum + over(box, c), 0) / (box.w * box.h);
        expect(covered, `${name}: tick ${s.tick}`).toBeLessThanOrEqual(0.15);
        if (!insideRect(l.clear, p) || !insideRect(l.clear, { x: p.x + box.w, y: p.y + box.h })) out++;
        const [a, b] = [HALF_GOAL, -HALF_GOAL].map((off) => toWorld(s.attack[s.men[s.shot!.by]!.side] > 0 ? LENGTH : 0, CENTRE.y + off)).map((q) => onPage(l, w, q.x, q.y)).sort((q, r) => q.x - r.x) as [Rect, Rect];
        const goals: Rect = { x: a.x, y: Math.min(a.y, b.y) - 44 * l.artPx, w: b.x - a.x, h: Math.abs(a.y - b.y) + 44 * l.artPx };
        expect(over(goals, card) / (goals.w * goals.h), `${name}: the goals, tick ${s.tick}`).toBeLessThanOrEqual(0.15);
      });
      expect(ticks, name).toBeGreaterThan(100);
      expect(out / ticks, name).toBeLessThan(0.1);
    }
  });
});

describe('the camera between ticks', { timeout: 15000 }, () => {
  const { l } = SCREENS[3]!;
  it('keeps the ball in the picture however far it leans, and never swings', () => {
    const all = ticksOf(2);
    const stage = new Stage(all[0]!);
    const cam = new Camera(l, all[0]!, stage.lastBall);
    const wrong: string[] = [];
    let was: Rect | null = null;
    for (let i = 1; i < all.length; i++) {
      const [prev, cur] = [all[i - 1]!, all[i]!];
      stage.see(cur);
      cam.see(cur, stage.lastBall, stage.cutAt);
      for (const k of [0, 0.5]) {
        stage.update(prev, cur, k);
        const { ball } = stage;
        const lean = cam.frame(k, ball, 0.2, toWorld(CENTRE.x, CENTRE.y));
        if (prev.phase === 'play' && !prev.shot && !cur.shot && !insideRect(l.clear, onPage(l, lean, ball.x, ball.ground - ball.height), 4)) wrong.push(`tick ${prev.tick} ${prev.ball.kind}`);
        const flat = cam.frame(k, ball);
        // A twentieth of the screen in half a tick is as hard as it ever moves.
        if (was && !(stage.cutAt === prev.tick && k === 0) && Math.hypot(flat.x - was.x, flat.y - was.y) > l.view.w * 0.05) wrong.push(`tick ${prev.tick} swung ${Math.hypot(flat.x - was.x, flat.y - was.y).toFixed(0)}`);
        was = flat;
      }
    }
    expect(wrong.slice(0, 8)).toEqual([]);
  });

  it('finds the same view for the same tick every time', () => {
    for (const t of [200, 905, 1700]) expect(watch(l, 2, () => undefined, t).view(0.4)).toEqual(watch(l, 2, () => undefined, t).view(0.4));
  });

  it('goes to the goals, back to the kicker, and then after the ball', () => {
    // Tall enough for all four posts, too short for them and him.
    const { l } = SCREENS[0]!;
    // The first from far enough out that they do not all fit.
    const cam = new Camera(l, ticksOf(1)[0]!, staged(1)[0]!.ball);
    const far = (seed: number): number => ticksOf(seed).findIndex((s, i) => s.shot && s.shot.metres > 26 && !ticksOf(seed)[i - 1]!.shot && !cam.together(s));
    const seed = SEEDS.find((x) => far(x) > 0)!;
    const all = ticksOf(seed);
    const from = far(seed);
    const { shot } = all[from]!;
    let looked = -1;
    let back = false;
    let last = -1;
    watch(l, seed, (s, w) => {
      if (s.tick < shot!.start || s.tick > shot!.leaves + 12) return;
      const way = s.attack[all[from]!.men[shot!.by]!.side];
      if (lookingAtGoals(s) && posts(l, w, way) === 4) looked = s.tick;
      const k = toWorld(s.men[shot!.by]!.at.x, s.men[shot!.by]!.at.y);
      const kicker = insideRect(l.clear, onPage(l, w, k.x, k.y)) && insideRect(l.clear, onPage(l, w, k.x, k.y - FIGURE_PX));
      if (s.tick === shot!.leaves - 20) back = kicker;
      const d = goingTo(s);
      if (d && last < 0 && insideRect(l.clear, onPage(l, w, toWorld(d.x, d.y).x, toWorld(d.x, d.y).y))) last = s.tick;
    });
    expect(looked).toBeGreaterThan(shot!.start);
    expect(looked).toBeLessThan(shot!.leaves - 40);
    expect(back).toBe(true);
    expect(last - shot!.leaves).toBeLessThanOrEqual(8);
  });

  it('makes way for the cards in good time, not in a jump', () => {
    const all = ticksOf(1);
    // Back from the goals and standing still, waiting for the bounce.
    const at = all.findIndex((s, i) => i > 400 && s.phase === 'set-up' && all[i - 1]!.phase !== 'set-up' && all[i + 64]?.phase === 'set-up') + 50;
    const stage = new Stage(all[0]!);
    const cam = new Camera(l, all[0]!, stage.lastBall);
    const plain = new Camera(l, all[0]!, stage.lastBall);
    for (let i = 1; i < at + 14; i++) {
      stage.see(all[i]!);
      if (i === at) cam.cover = 120;
      for (const c of [cam, plain]) c.see(all[i]!, stage.lastBall, stage.cutAt);
      if (i === at) expect(cam.footAt(1)).toBeLessThan(40);
    }
    expect(cam.footAt(1)).toBe(120);
    expect(cam.view(1).y).toBeGreaterThan(plain.view(1).y + 12);
  });

  it('takes a turned phone in its stride', () => {
    const all = ticksOf(1);
    const at = all.findIndex((s, i) => i > 600 && s.phase === 'play' && !s.shot);
    const cam = watch(l, 1, () => undefined, at);
    const stage = new Stage(all[at]!);
    cam.relayout(screen({ w: 390, h: 844 }, 2, { top: 47, right: 0, bottom: 34, left: 0 }), all[at]!, stage.lastBall);
    const w = cam.frame(1, stage.ball);
    expect(Number.isFinite(w.x + w.y)).toBe(true);
    expect(insideRect(w, { x: stage.ball.x, y: stage.ball.ground - stage.ball.height })).toBe(true);
  });
});
