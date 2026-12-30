// src/match/aussie/view/camera.ts — where the window looks. In this game the contest under the ball is
// the match, so on a kick the drop comes first: it is in the picture before the ball is half way there.
// With a man running, him and the grass he is running into; at a set shot the goals, then the kicker,
// then the ball; after a goal the posts and then the man who kicked it.
//
// It never zooms to fit one more man in: what will not fit is left out, least important first. It moves
// by the tick on a spring with no wobble in it, and the picture reads between two ticks, so a seek or a
// pause finds the same view. It keeps the ball and the drop out from under the map and the buttons, and
// it cuts only when the ball turns up somewhere else altogether.
import { TICK_S } from '../../core/engine';
import { dist, type Vec } from '../../core/vec';
import { CENTRE, HALF_GOAL, HALF_MOUTH, LENGTH, WIDTH } from '../ground';
import { goingTo, type AussieSnapshot, type ManView } from '../snapshot';
import type { CameraApi, Spot } from './contracts';
import { BEHIND_POST_H, corners, FIGURE_HALF, FIGURE_PX, GOAL_POST_H, GROUND, windowAt, type AussieLayout, type Point, type Rect } from './layout';
import { PX_X, toField, toWorld } from './project';
import { LOOK, shotCardAt, STUMP } from './shotSeat';
import { columnAt } from './venue/plan';

/** World px, seconds and metres. */
export const CAM = {
  /** Air round whatever is framed; the least the ball is let near an edge, and that with a kick to fit in. */
  pad: 16, ball: 24, ballUp: 7,
  /** Lining one up it is allowed less air, and less of a post, if that gets him and the goals in together. */
  padShot: [7, 30],
  /** How hard the spring pulls, per second: walking back, at the bounce, with a carrier, on a loose ball, a handball, winding up and a kick, lining one up, over to the goals and after it. */
  reset: 3.2, bounce: 5, carry: 5, loose: 5.4, handball: 4.8, windUp: 7, kick: 12, setShot: 6, look: 8.5, dead: 4.6,
  /** The fastest it goes, CSS px a second: with play, and to get to a drop; and the most that may change in a tick. Only the ball leaving the picture breaks either. */
  most: 560, mostKick: 1200, push: 130, pushKick: 300,
  /** How much of the room left over it uses to stay where it is rather than put everything in the middle, 0 to 1; and with a kick coming down. */
  stay: 0.85, stayKick: 0.4,
  /** How far ahead of a carrier it looks: metres toward goal, and seconds of his run; and how much more grass up the ground if there is room. */
  aheadM: 4, aheadS: 0.8, onM: 16,
  /** Men round a carrier, a loose ball, a drop and a ball on its way that belong in the picture, metres. */
  roundHim: 10, roundIt: 9, roundDrop: 8, roundBoot: 12,
  /** The big posts come into it with the ball this near them, and are wanted as much as the men round it by this near, metres. */
  goalsFrom: 42, goalsBy: 34,
  /** And how far into the air round the picture their feet may stand, world px. */
  goalsAir: 16,
  /** A window this short, world px, seldom has room for them and the men round the ball. */
  short: 160, shortFew: 6,
  /** How much of a big post says goals: enough to see it is one, world px; and the air under its foot at the end the board's button is on. */
  stump: STUMP, underFoot: 34,
  /** Room over the drop for a man off the ground with his arms up. */
  leap: 74,
  /** Where a kick comes down is brought in from the edge as it comes: from and by this much of the way, to this much of the picture from the side. */
  settle: [0.35, 0.8], inFrom: 0.27,
  /** The caller's line along the top, and some air, world px. */
  line: 34,
  /** And when the ball is out from under it, if it is ever going to be: ticks after the boot. */
  clearBy: [2, 12],
  /** Ticks it stays with a man who has just taken a big one. */
  hang: 17,
  /** How far behind his mark he turns round, metres. */
  walkBack: 6.1,
  /** After a goal, ticks: the posts and the man in the white coat, then whoever kicked it. */
  signal: 22,
  /** The middle of the window stays this far in from the ends and the sides, metres, so the picture is of the ground; and the ends again when the goals are the subject. */
  inX: 13, inY: 10, inGoal: -4,
  /** How near the fence it has to be to lean that way for the crowd, as a share of the picture's height it would take. */
  fence: [1.15, 0.8],
  /** How fast it makes way for the cards, CSS px a tick. */
  foot: 14,
  /** Air between the ball or the drop and a corner it is kept out from under: the most it asks for, and what it settles for. */
  corner: [12, 8, 2],
  /** Getting out of the way, a man round the ball, or a big post it is near, left out of it is as bad as this much further to go, world px. */
  leaveOut: 70, round: 150,
  /** And with a man lining one up and the goals in one picture, any of it. */
  leaveShot: 400,
  /** And going anywhere else for it while he does, this much of the way there on top. */
  leaveIt: 2,
} as const;
/** Half the drop's ring, world px. */
const DROP = { x: 24, y: 13 } as const;
/** Longest gap in the ticks that is still played through rather than started again. */
const GAP = 12;

/** A box that must hold some things and stretches toward others as far as the window allows. */
class Frame {
  x0 = Infinity;
  x1 = -Infinity;
  y0 = Infinity;
  y1 = -Infinity;
  /** The goals are the subject, so the window may look past the end of the ground. */
  goals = false;
  constructor(public w: number, public h: number) {}

  /** Lets whatever `more` asks for into the air at the edges, `px` of it all round. */
  into(px: number, more: () => void): void {
    this.w += 2 * px;
    this.h += 2 * px;
    more();
    this.w -= 2 * px;
    this.h -= 2 * px;
  }

  hold(x: number, y: number, up = 0, half = 0): void {
    this.x0 = Math.min(this.x0, x - half);
    this.x1 = Math.max(this.x1, x + half);
    this.y0 = Math.min(this.y0, y - up);
    this.y1 = Math.max(this.y1, y);
  }
  toward(x: number, y: number, up = 0, half = 0): void {
    if (this.x0 > this.x1) return this.hold(x, y, up, half);
    if (x - half < this.x0) this.x0 = Math.max(x - half, Math.min(this.x0, this.x1 - this.w));
    if (x + half > this.x1) this.x1 = Math.min(x + half, Math.max(this.x1, this.x0 + this.w));
    if (y - up < this.y0) this.y0 = Math.max(y - up, Math.min(this.y0, this.y1 - this.h));
    if (y > this.y1) this.y1 = Math.min(y, Math.max(this.y1, this.y0 + this.h));
  }
  /** Go only `share` of the way toward whatever `more` asks for, so nothing is wanted all at once. */
  some(share: number, more: () => void): void {
    if (share <= 0) return;
    const { x0, x1, y0, y1 } = this;
    more();
    if (share >= 1 || x0 > x1) return;
    this.x0 = x0 + (this.x0 - x0) * share;
    this.x1 = x1 + (this.x1 - x1) * share;
    this.y0 = y0 + (this.y0 - y0) * share;
    this.y1 = y1 + (this.y1 - y1) * share;
  }
  man(at: Vec, up: number = FIGURE_PX + 8): void {
    const p = toWorld(at.x, at.y);
    this.toward(p.x, p.y + 5, up, FIGURE_HALF);
  }
  men(all: readonly ManView[]): void {
    for (const m of all) this.man(m.at);
  }
  /** The big pair at the end `way` leads to: their feet, with enough of them to know them by. */
  mouth(way: 1 | -1, stump: number = CAM.stump): void {
    this.goals = true;
    for (const p of feet(way, HALF_GOAL)) this.toward(p.x, p.y + 2, stump, 6);
  }
  /** All four, to their tops. */
  posts(way: 1 | -1): void {
    this.mouth(way);
    for (const [off, up] of [[HALF_GOAL, GOAL_POST_H], [HALF_MOUTH, BEHIND_POST_H]] as const) for (const p of feet(way, off)) this.toward(p.x, p.y + 2, up + 2, 6);
  }
}
const feet = (way: 1 | -1, off: number): Vec[] => [-off, off].map((o) => toWorld(way > 0 ? LENGTH : 0, CENTRE.y + o));

/** `foot`: how much of the cover the picture has made way for, CSS px. `away`: it has left the ball on purpose, and is not dragged back to it but comes back. `room`: how near an edge the ball is let. `top`: and how much more than that over it. */
interface Place { x: number; y: number; vx: number; vy: number; foot: number; away: boolean; room: number; top: number }
/** How it moves: the pull of the spring, per second, the fastest it goes, CSS px a second, and the most that changes in a tick. */
interface Pace { pull: number; most: number; push: number }

const near = (v: number, c: number, room: number): number => Math.max(c - room, Math.min(c + room, v));
/** 0 at `from`, 1 at `to`, soft at both. */
const ramp = (v: number, from: number, to: number): number => {
  const u = Math.max(0, Math.min(1, (v - from) / (to - from)));
  return u * u * (3 - 2 * u);
};
const isKick = (s: AussieSnapshot): boolean => goingTo(s) !== null;
const byRange = (men: readonly ManView[], from: Vec): ManView[] => [...men].sort((a, b) => dist(a.at, from) - dist(b.at, from) || a.id - b.id);

/** Lining one up, and the picture is on the goals. */
export const lookingAtGoals = (s: AussieSnapshot): boolean => {
  const age = s.shot ? s.tick - s.shot.start : -1;
  return age >= LOOK.from && age < LOOK.from + LOOK.for;
};
/** The look is over, and it is on its way back to him. */
const comingBack = (s: AussieSnapshot): boolean => !!s.shot && s.tick - s.shot.start >= LOOK.from + LOOK.for && s.tick - s.shot.start < LOOK.from + LOOK.for + LOOK.back;
/** He has a big one in his hands, and is still coming down with it. */
const hanging = (s: AussieSnapshot): ManView | null =>
  s.phase === 'play' && s.ball.kind === 'held' ? (s.men.find((m) => m.act?.kind === 'grab' && s.tick >= m.act.hit && s.tick < m.act.hit + CAM.hang) ?? null) : null;

export class Camera implements CameraApi {
  cover = 0;
  /** The tick of the last cut: the picture changes at once on it. */
  cutAt = -Infinity;
  private a: Place;
  private b: Place;
  private at: number;
  /** Who kicked the last goal: the picture stays with him when his mates have let go of him. */
  private scorer: number | null = null;
  /** Whether this shot's man and the goals go in together. */
  private fits: { l: AussieLayout; foot: number; start: number; by: number; is: boolean } | null = null;

  constructor(private l: AussieLayout, s: AussieSnapshot, ball: Readonly<Spot>) {
    this.a = this.b = this.start(s, ball);
    this.at = s.tick;
  }

  /** A turned phone or a new density: the same view, in the new window. */
  relayout(l: AussieLayout, s: AussieSnapshot, ball: Readonly<Spot>): void {
    this.l = l;
    this.a = this.b = this.start(s, ball);
    this.at = s.tick;
  }

  /** Take the next tick, after the stage has: `ball` is where that has it drawn (`stage.lastBall`), `cutAt` its last cut. Out of order it starts again. */
  see(s: AussieSnapshot, ball: Readonly<Spot>, cutAt = -Infinity): void {
    const gap = s.tick - this.at;
    if (gap === 0) return;
    this.scorer = s.phase === 'dead' || s.phase === 'over' ? (s.men.find((m) => m.act?.kind === 'cheer')?.id ?? (gap > 0 && gap <= GAP ? this.scorer : null)) : null;
    this.at = s.tick;
    this.a = this.b;
    if (gap < 0 || gap > GAP || (cutAt === s.tick && s.phase !== 'set-up')) {
      this.cutAt = s.tick;
      this.b = this.start(s, ball);
      if (gap < 0 || gap > GAP) this.a = this.b;
      return;
    }
    const was = this.b;
    const foot = near(this.cover, was.foot, CAM.foot * gap);
    const to = this.target(s, ball, foot, was);
    const pace = paceOf(s);
    const k = this.l.artPx;
    const room = roomFor(s);
    const top = this.topFor(s, ball, foot);
    let p: Place = { ...was, foot, room, top };
    // A card coming up is made way for at once, however idle the picture is.
    const pull = foot > was.foot ? Math.max(pace.pull, CAM.windUp) : pace.pull;
    for (let i = 0; i < gap; i++) p = chase(p, to, pull, pace.most / k, pace.push / k, TICK_S);
    const free = this.leaves(s, foot) || fetching(s);
    const kept = free ? this.onGround(p) : this.keep(p, ball, foot, room, was.away ? was : null, 0, top);
    const away = free || (was.away && !this.holds(kept, ball, foot));
    // Pushed along by the ball, it keeps that way on: the spring does not start again from rest.
    this.b = {
      x: kept.x, y: kept.y, foot, room, top, away,
      vx: kept.x === p.x ? p.vx : (kept.x - was.x) / (gap * TICK_S), vy: kept.y === p.y ? p.vy : (kept.y - was.y) / (gap * TICK_S),
    };
  }

  /** How much of the foot of the picture it is keeping clear of at `alpha`, CSS px. */
  footAt(alpha: number): number {
    return alpha >= 1 ? this.b.foot : this.a.foot + (this.b.foot - this.a.foot) * Math.max(0, alpha);
  }

  /** The middle of the window `alpha` of the way through the tick. A cut waits for the end of it, as the men and the ball do. */
  view(alpha: number): Point {
    if (alpha >= 1 || this.a === this.b) return { x: this.b.x, y: this.b.y };
    if (this.cutAt === this.at) return { x: this.a.x, y: this.a.y };
    return { x: this.a.x + (this.b.x - this.a.x) * alpha, y: this.a.y + (this.b.y - this.a.y) * alpha };
  }

  /** The window to draw this frame: leaning in on `focus` by `lean`, with the ball as drawn inside it whatever that does. */
  frame(alpha: number, ball: Readonly<Spot>, lean = 0, focus?: Point): Rect {
    const c = this.view(alpha);
    if (lean > 0 && focus) {
      const w = Math.min(1, lean * 1.6);
      c.x += (focus.x - c.x) * w;
      c.y += (focus.y - c.y) * w;
    }
    const cut = alpha < 1 && this.cutAt === this.at;
    const away = this.b.away || this.a.away;
    return windowAt(this.l, away || cut ? this.onGround(c, lean) : this.keep(c, ball, this.footAt(alpha), Math.min(this.a.room, this.b.room), null, lean, Math.min(this.a.top, this.b.top)), lean);
  }

  private start(s: AussieSnapshot, ball: Readonly<Spot>): Place {
    const away = this.leaves(s, this.cover);
    const room = roomFor(s);
    const top = this.topFor(s, ball, this.cover);
    const to = this.target(s, ball, this.cover);
    return { ...(away ? this.onGround(to) : this.keep(to, ball, this.cover, room, null, 0, top)), vx: 0, vy: 0, foot: this.cover, room, top, away };
  }

  /** A goal has been kicked, everybody has seen the signal, and the picture goes to the man who kicked it. */
  private star(s: AussieSnapshot): ManView | null {
    return this.scorer !== null && s.tick - s.phaseAt >= CAM.signal ? s.men[this.scorer]! : null;
  }
  /** Is it leaving whoever has the ball for a moment, to show what he is kicking at, or who kicked it? */
  private leaves(s: AussieSnapshot, foot: number): boolean {
    return this.star(s) !== null || (lookingAtGoals(s) && !this.together(s, foot));
  }
  /** Lining one up: is there a picture with him and the goals in it, from his mark back to where he turns round, and none of it under a corner? The same all shot long. */
  together(s: AussieSnapshot, foot = this.cover): boolean {
    if (!s.shot) return false;
    const { mark, from, by, start } = s.shot;
    const { l, fits } = this;
    if (fits && fits.l === l && fits.foot === foot && fits.start === start && fits.by === by) return fits.is;
    const o = this.open(foot);
    // He kicks it from a step behind his mark, but walks back a good deal further than that first.
    const far = CAM.walkBack / Math.max(0.1, dist(mark, from));
    const box = (add: (f: Frame) => void): Rect => {
      const f = new Frame(Infinity, Infinity);
      add(f);
      return { x: f.x0, y: f.y0, w: f.x1 - f.x0, h: f.y1 - f.y0 };
    };
    const him = box((f) => { for (const at of [mark, { x: mark.x + (from.x - mark.x) * far, y: mark.y + (from.y - mark.y) * far }]) f.man(at); });
    const goals = box((f) => f.mouth(s.attack[s.men[by]!.side], CAM.padShot[1]));
    // Every place for the window's corner that has both of them in, and the edges of what is in the way.
    const pad = CAM.padShot[0];
    const [x0, x1] = [Math.max(him.x + him.w, goals.x + goals.w) + pad - o.w, Math.min(him.x, goals.x) - pad];
    const [y0, y1] = [Math.max(him.y + him.h, goals.y + goals.h) + pad - o.h, Math.min(him.y, goals.y) - pad];
    const k = l.artPx;
    const taken = corners(l).map((c): Rect => ({ x: (c.x - l.clear.x) / k, y: (c.y - l.field.y) / k, w: c.w / k, h: c.h / k }));
    const things = [him, goals];
    const xs = [x0, x1, ...things.flatMap((t) => taken.flatMap((c) => [t.x - c.x - c.w, t.x + t.w - c.x]))].filter((x) => x >= x0 && x <= x1);
    const ys = [y0, y1, ...things.flatMap((t) => taken.flatMap((c) => [t.y - c.y - c.h, t.y + t.h - c.y]))].filter((y) => y >= y0 && y <= y1);
    const under = (x: number, y: number): boolean => things.some((t) => taken.some((c) => t.x - x < c.x + c.w - 0.1 && t.x + t.w - x > c.x + 0.1 && t.y - y < c.y + c.h - 0.1 && t.y + t.h - y > c.y + 0.1));
    const is = xs.some((x) => ys.some((y) => !under(x, y)));
    this.fits = { l, foot, start, by, is };
    return is;
  }

  /** The window less what covers it, world px: how big, and how far its middle is from the window's own. */
  private open(cover: number, lean = 0): { w: number; h: number; dx: number; dy: number } {
    const { l } = this;
    const k = l.artPx * (1 + lean);
    const foot = Math.min(Math.max(cover, 0), l.clear.h * 0.6) + l.safe.bottom;
    return {
      w: l.clear.w / k, h: (l.field.h - foot) / k,
      dx: (l.clear.x + l.clear.w / 2 - l.field.x - l.field.w / 2) / k, dy: -foot / 2 / k,
    };
  }

  /** Where it wants its middle: of all the places that show what matters, one near `from`, where it is. */
  target(s: AussieSnapshot, ball: Readonly<Spot>, cover = this.cover, from: Point | null = null): Point {
    const o = this.open(cover);
    const both = this.together(s, cover);
    const pad = both || lookingAtGoals(s) ? CAM.padShot[0] : CAM.pad;
    const f = new Frame(o.w - 2 * pad, o.h - 2 * pad);
    compose(f, s, ball, both, this.star(s));
    // The middle of what can be seen stays well inside the boundary: a frame full of car park is a frame of nobody.
    const inX = f.goals ? CAM.inGoal : CAM.inX;
    const mid = { x: (f.x0 + f.x1) / 2, y: (f.y0 + f.y1) / 2 };
    if (from) {
      const stay = isKick(s) ? CAM.stayKick : CAM.stay;
      mid.x = near(from.x + o.dx, mid.x, (stay * Math.max(0, f.w - (f.x1 - f.x0))) / 2);
      mid.y = near(from.y + o.dy, mid.y, (stay * Math.max(0, f.h - (f.y1 - f.y0))) / 2);
    }
    const g = toField(mid.x, mid.y);
    const gx = (g.x - CENTRE.x) / (LENGTH / 2 - inX);
    const gy = (g.y - CENTRE.y) / (WIDTH / 2 - CAM.inY);
    const out = Math.max(1, Math.sqrt(gx * gx + gy * gy));
    const on = toWorld(CENTRE.x + (g.x - CENTRE.x) / out, CENTRE.y + (g.y - CENTRE.y) / out);
    const to = this.onGround({ x: on.x - o.dx, y: on.y - o.dy });
    return this.leaves(s, cover) ? to : this.dodge(this.keep(to, ball, cover, roomFor(s)), s, ball, cover, from);
  }

  /** Never past the edge of what is painted. */
  private onGround(p: Point, lean = 0): Point {
    const w = this.l.view.w / (1 + lean);
    const h = this.l.view.h / (1 + lean);
    return {
      x: near(p.x, GROUND.x + GROUND.w / 2, Math.max(0, (GROUND.w - w) / 2)),
      y: near(p.y, GROUND.y + GROUND.h / 2, Math.max(0, (GROUND.h - h) / 2)),
    };
  }

  /** On the ground, then with the ball in: the ball has the last word. `from`: the window was away from it, and is let come back no faster than it was coming. */
  private keep(p: Point, ball: Readonly<Spot>, cover: number, room: number, from: Point | null = null, lean = 0, top = 0): Point {
    const o = this.open(cover, lean);
    const on = this.onGround(p, lean);
    const bx = ball.x - o.dx;
    const by = ball.ground - ball.height - o.dy;
    const rx = Math.max(0, o.w / 2 - room);
    const ry = Math.max(0, o.h / 2 - room);
    return { x: near(on.x, bx, from ? Math.max(rx, Math.abs(from.x - bx)) : rx), y: Math.min(near(on.y, by, from ? Math.max(ry, Math.abs(from.y - by)) : ry), from ? Infinity : by + Math.max(0, ry - top)) };
  }
  /** A kick on its way comes out from under the caller's line, by and by, as far as the drop can spare it. */
  private topFor(s: AussieSnapshot, ball: Readonly<Spot>, cover: number): number {
    const drop = goingTo(s);
    if (!drop || s.ball.kind !== 'air') return 0;
    const spare = this.open(cover).h - CAM.ballUp - (toWorld(drop.x, drop.y).y + DROP.y - ball.ground + ball.height);
    return Math.max(0, Math.min(CAM.line - CAM.ballUp, spare)) * ramp(s.tick - s.ball.t0, CAM.clearBy[0], CAM.clearBy[1]);
  }
  private holds(p: Point, ball: Readonly<Spot>, cover: number): boolean {
    const k = this.keep(p, ball, cover, CAM.ballUp);
    return Math.abs(k.x - p.x) < 1 && Math.abs(k.y - p.y) < 1;
  }

  /** The least it has to move so that neither the ball nor the drop is under a corner; and lining one up, him all the way in to his mark, if there is a place for that. */
  private dodge(p: Point, s: AussieSnapshot, ball: Readonly<Spot>, cover: number, from: Point | null): Point {
    return (s.shot && s.ball.kind === 'held' ? this.clearOf(p, s, ball, cover, toWorld(s.shot.mark.x, s.shot.mark.y), from) : null) ?? this.clearOf(p, s, ball, cover) ?? p;
  }
  private clearOf(p: Point, s: AussieSnapshot, ball: Readonly<Spot>, cover: number, mark?: Point, from: Point | null = null): Point | null {
    const { l } = this;
    const k = l.artPx;
    const things: Rect[] = [];
    const drop = goingTo(s);
    const held = s.ball.kind === 'held';
    // Whoever has it, from his boots up; a ball on its own as it is.
    things.push(held ? { x: ball.x - FIGURE_HALF, y: ball.ground - FIGURE_PX, w: 2 * FIGURE_HALF, h: FIGURE_PX + 3 } : { x: ball.x - 7, y: ball.ground - ball.height - 7, w: 14, h: 14 });
    if (mark) {
      const him = things[0]!;
      const x = Math.min(him.x, mark.x - FIGURE_HALF);
      const y = Math.min(him.y, mark.y - FIGURE_PX);
      things[0] = { x, y, w: Math.max(him.x + him.w, mark.x + FIGURE_HALF) - x, h: Math.max(him.y + him.h, mark.y + 3) - y };
    }
    if (drop) {
      const d = toWorld(drop.x, drop.y);
      things.push({ x: d.x - DROP.x, y: d.y - DROP.y, w: 2 * DROP.x, h: 2 * DROP.y });
    }
    // The goals he is kicking at, if they can be spared the card as well.
    const both = this.together(s, cover);
    let goals: Rect | null = null;
    if (s.shot) {
      const [a, b] = feet(s.attack[s.men[s.shot.by]!.side], HALF_GOAL).sort((p, q) => p.x - q.x) as [Vec, Vec];
      goals = { x: a.x, y: Math.min(a.y, b.y) - CAM.padShot[1], w: b.x - a.x, h: Math.abs(a.y - b.y) + CAM.padShot[1] };
      if (both) things.push(goals);
    }
    // Each corner in world px from the middle of the window, and the card on a man lining one up.
    const card = shotCardAt(l, s, true);
    const boxes = (card ? [...corners(l), card] : corners(l)).map((c): Rect => ({ x: (c.x - l.field.x - l.field.w / 2) / k, y: (c.y - l.field.y - l.field.h / 2) / k, w: c.w / k, h: c.h / k }));
    const meet = (t: Rect, b: Rect, x: number, y: number, air: number): boolean => t.x - x < b.x + b.w + air && t.x + t.w - x > b.x - air && t.y - y < b.y + b.h + air && t.y + t.h - y > b.y - air;
    // Too far out for the two of them, and what can be seen of the goals still stays out from under the card if it can.
    const spare = card && goals && !both ? goals : null;
    const under = (x: number, y: number, air: number): boolean => things.some((t) => boxes.some((b) => meet(t, b, x, y, air))) || (air > CAM.corner[2] && spare !== null && meet(spare, boxes[boxes.length - 1]!, x, y, 0));
    const was = drop ? this.misses(p, drop, cover) + 0.5 : 0;
    const most = was < 9 ? was : Infinity;
    const o = this.open(cover);
    const men = s.men.map((m) => toWorld(m.at.x, m.at.y)).filter((m) => Math.hypot(m.x - ball.x, (m.y - ball.ground) * 2) < CAM.round).map((m) => ({ x: m.x, y: m.y - FIGURE_PX / 2 }));
    const at = toField(ball.x, ball.ground);
    if (both) men.push(...feet(s.attack[s.men[s.shot!.by]!.side], HALF_GOAL));
    else if (!drop && Math.min(at.x, LENGTH - at.x) < CAM.goalsBy) men.push(...feet(at.x > CENTRE.x ? 1 : -1, HALF_GOAL));
    // With room to spare if that can be had, since the picture is always a little behind.
    for (const air of CAM.corner) {
      if (!under(p.x, p.y, air)) return p;
      const xs = [p.x];
      const ys = [p.y];
      for (const t of spare ? [...things, spare] : things) for (const b of boxes) {
        xs.push(t.x - b.x - b.w - air, t.x + t.w - b.x + air);
        ys.push(t.y - b.y - b.h - air, t.y + t.h - b.y + air);
      }
      let best: Point | null = null;
      let least = Infinity;
      for (const x of xs) for (const y of ys) {
        // Two places as good as each other, and it stays with the one it is at: he is not to be lost on his way in.
        let off = Math.hypot(x - p.x, y - p.y) + (from ? CAM.leaveIt * Math.hypot(x - from.x, y - from.y) : 0);
        if (off < least) off += (both ? CAM.leaveShot : CAM.leaveOut) * men.filter((m) => Math.abs(m.x - x - o.dx) > o.w / 2 || Math.abs(m.y - y - o.dy) > o.h / 2).length;
        if (off >= least || under(x, y, air)) continue;
        // And his mark is in it, or it will have to move again before he gets there.
        if (mark && (Math.abs(mark.x - x - o.dx) > o.w / 2 - FIGURE_HALF || mark.y - y - o.dy > o.h / 2 || y + o.dy - mark.y > o.h / 2 - FIGURE_PX)) continue;
        const q = this.keep({ x, y }, ball, cover, CAM.ballUp);
        if (Math.abs(q.x - x) > 0.5 || Math.abs(q.y - y) > 0.5 || (drop && this.misses(q, drop, cover) > most)) continue;
        least = off;
        best = q;
      }
      if (best) return best;
    }
    return null;
  }
  /** How far out of the picture a drop would be, world px. */
  private misses(p: Point, at: Vec, cover: number): number {
    const o = this.open(cover);
    const w = toWorld(at.x, at.y);
    return Math.max(0, Math.abs(w.x - p.x - o.dx) - o.w / 2 + DROP.x / 2, Math.abs(w.y - p.y - o.dy) - o.h / 2 + DROP.y);
  }
}

/** How near an edge the ball is let: with a kick to fit in, nearer. */
const roomFor = (s: AussieSnapshot): number => (isKick(s) ? CAM.ballUp : CAM.ball);
/** Whoever has it is about to kick it, and has shaped to. */
const windingUp = (s: AussieSnapshot): boolean => {
  if (s.ball.kind !== 'held') return false;
  const { act } = s.men[s.ball.by]!;
  return act?.kind === 'kick' || act?.kind === 'snap';
};

/** Dead, and on its way back to where it starts from: somebody has it, and it is not where it was. The picture goes there at its own pace. */
const fetching = (s: AussieSnapshot): boolean => s.phase === 'set-up' || (s.ball.kind !== 'air' && (s.phase === 'throw-in' || s.phase === 'ball-up' || s.phase === 'kick-in' || s.phase === 'free'));

function paceOf(s: AussieSnapshot): Pace {
  const at = (pull: number): Pace => ({ pull, most: CAM.most, push: CAM.push });
  const quick = (pull: number): Pace => ({ pull, most: CAM.mostKick, push: CAM.pushKick });
  if (s.phase === 'set-up' || s.phase === 'interval') return quick(CAM.reset);
  if (s.phase === 'dead' || s.phase === 'over') return quick(CAM.dead);
  // Over to the goals briskly, or the look is over before all four posts are in, and back to him the same.
  if (s.shot) return lookingAtGoals(s) || comingBack(s) ? quick(CAM.look) : at(CAM.setShot);
  const b = s.ball;
  if (b.kind === 'air') return isKick(s) ? quick(CAM.kick) : at(b.what === 'handball' ? CAM.handball : b.what === 'bounce' ? CAM.bounce : CAM.loose);
  return windingUp(s) ? quick(CAM.windUp) : at(b.kind === 'held' ? CAM.carry : CAM.loose);
}

/** A step of a critically damped spring, no faster than `most` and with no more of a jerk than `push`: off the mark, across, and in without going past. World px, seconds. */
function chase(p: Place, to: Point, w: number, most: number, push: number, dt: number): Place {
  const e = Math.exp(-w * dt);
  const bx = (p.vx + w * (p.x - to.x)) * dt;
  const by = (p.vy + w * (p.y - to.y)) * dt;
  let vx = (p.vx - w * bx) * e;
  let vy = (p.vy - w * by) * e;
  const v = Math.hypot(vx, vy);
  if (v > most) {
    vx *= most / v;
    vy *= most / v;
  }
  const d = Math.hypot(vx - p.vx, vy - p.vy);
  if (d > push) {
    vx = p.vx + ((vx - p.vx) * push) / d;
    vy = p.vy + ((vy - p.vy) * push) / d;
  }
  if (v <= most && d <= push) return { ...p, x: to.x + (p.x - to.x + bx) * e, y: to.y + (p.y - to.y + by) * e, vx, vy };
  return { ...p, x: p.x + ((p.vx + vx) / 2) * dt, y: p.y + ((p.vy + vy) / 2) * dt, vx, vy };
}

/** How many of the men round it come before the goals: `few` of them, or in the shortest of windows a few more. */
const first = (f: Frame, few: number): number => (f.h < CAM.short ? CAM.shortFew : few);

/** What belongs in the picture at this moment: the things that must be there, then the rest in the order they matter. `together`: a man lining one up fits in with the goals. `scorer`: it is his turn. */
function compose(f: Frame, s: AussieSnapshot, ball: Readonly<Spot>, together: boolean, scorer: ManView | null): void {
  const b = s.ball;
  const at = toField(ball.x, ball.ground);
  const holdBall = (): void => f.hold(ball.x, ball.ground - ball.height + 7, 14, 10);
  /** Well in from every edge. */
  const middle = (x: number, y: number): void => f.toward(x, y - FIGURE_PX / 2 + f.h * 0.27, f.h * 0.54, f.w * CAM.inFrom);
  /** The big posts at the end `way` leads to, as far as what is at `from` is near them. */
  const goals = (from: Vec, way: 1 | -1): void => f.some(ramp(dist(from, { x: way > 0 ? LENGTH : 0, y: CENTRE.y }), CAM.goalsFrom, CAM.goalsBy), () => f.into(CAM.goalsAir, () => f.mouth(way)));
  /** The nearer fence, and the people on it, when it is near enough to be had. */
  const fence = (): void => {
    const rim = columnAt(ball.x / PX_X);
    if (!rim) return;
    const [up, down] = [ball.ground - rim[0], rim[1] - ball.ground];
    f.some(ramp(Math.min(up, down) / f.h, CAM.fence[0], CAM.fence[1]), () => f.toward(ball.x, up < down ? rim[0] - 30 : rim[1] + 16));
  };

  if (s.phase === 'dead' || s.phase === 'over') {
    if (scorer) {
      const w = toWorld(scorer.at.x, scorer.at.y);
      f.goals = true;
      // Two thirds of the way down: the big word goes over the top or along the foot, and he is clear of it either way.
      f.hold(w.x, w.y + f.h * 0.28, f.h * 0.95, f.w * 0.43);
      return;
    }
    // Where it went through, and the posts it went between.
    f.hold(ball.x, ball.ground + 7, 40, 14);
    if (s.reason === 'goal' || s.reason === 'behind') f.posts(at.x > CENTRE.x ? 1 : -1);
    else f.men(byRange(s.men, at).slice(0, 4));
    return;
  }
  if (s.phase === 'set-up' || s.phase === 'bounce' || s.phase === 'ball-up' || s.phase === 'throw-in') {
    // One frame, held: they come into it. Room over the top for the ball.
    f.hold(ball.x, ball.ground + 30, 130, 14);
    // From the line to where it is coming down, and the two who are going up for it.
    if (s.restart?.kind === 'throw-in') {
      f.man(s.restart.at);
      f.men(s.restart.rucks.map((id) => s.men[id]!));
    }
    f.men(byRange(s.men, at).filter((m) => dist(m.at, at) < CAM.roundIt));
    return;
  }

  const drop = goingTo(s);
  if (drop && b.kind === 'air') {
    const d = toWorld(drop.x, drop.y);
    // A shot is framed by the sticks, not by where it is going to cross: that would be telling.
    if (b.what === 'shot') f.mouth(s.attack[b.side ?? 'home']);
    f.toward(d.x, d.y + DROP.y, FIGURE_PX + 8, DROP.x);
    if (b.leaves && b.leaves.kind !== 'boundary') f.posts(drop.x > CENTRE.x ? 1 : -1);
    f.toward(ball.x, ball.ground - ball.height + 7, 14, 10);
    // And out from under the caller's line, when the drop can spare it and there is the height for that and the men.
    if (f.h >= CAM.short) f.toward(ball.x, ball.ground - ball.height, CAM.line, 10);
    const near = drop.x > CENTRE.x ? 1 : -1;
    const settled = b.leaves ? 0 : ramp((s.tick - b.t0) / b.ticks, CAM.settle[0], CAM.settle[1]);
    // Whoever is round the ball still belongs to it, the nearest of them before the goals and the rest after.
    const about = byRange(s.men, at).filter((m) => dist(m.at, at) < CAM.roundBoot);
    f.men(about.slice(0, first(f, 3)));
    if (b.what === 'kick') goals(drop, near);
    // Men are going up for it, so that is the picture. With nobody on him it is what he can see when he has it.
    if (s.contest?.kind === 'mark' && s.contest.men.length > 1) f.some(settled, () => middle(d.x, d.y));
    f.men(about.slice(0, 8));
    // The ones it is being kicked away from, while it is still under them.
    if (b.what === 'kick') goals(at, at.x > CENTRE.x ? 1 : -1);
    f.some(settled, () => middle(d.x, d.y));
    f.man(drop, CAM.leap);
    if (b.target !== null) f.man(s.men[b.target]!.at);
    f.men(byRange(s.men, drop).filter((m) => dist(m.at, drop) < CAM.roundDrop));
    if (b.by !== null) f.man(s.men[b.by]!.at);
    return;
  }

  const who = b.kind === 'held' ? s.men[b.by]! : null;
  if (!who) {
    holdBall();
    if (b.kind === 'air') {
      if (b.target !== null) f.man(s.men[b.target]!.at);
      f.man(b.to);
    }
    if (s.restart && 'by' in s.restart) f.man(s.men[s.restart.by]!.at);
    const from = b.kind === 'air' ? b.to : at;
    const about = byRange(s.men, from).slice(0, 6).filter((m) => dist(m.at, from) < CAM.roundIt * 1.6);
    f.men(about.slice(0, first(f, 0)));
    goals(from, from.x > CENTRE.x ? 1 : -1);
    f.men(about);
    fence();
    // Whoever had it is still going that way: a quick handball does not turn the picture round.
    if (s.possession) f.man({ x: from.x + s.attack[s.possession] * CAM.onM, y: from.y });
    return;
  }

  const way = s.attack[who.side];
  if (lookingAtGoals(s) && !together) {
    f.posts(way);
    f.man(who.at);
    return;
  }
  const p = toWorld(who.at.x, who.at.y);
  f.hold(p.x, p.y + 5, FIGURE_PX + 8, FIGURE_HALF);
  holdBall();
  const star = hanging(s);
  if (star || (s.shot && !together && s.tick < s.shot.start + LOOK.from)) {
    middle(p.x, p.y);
    if (star) return;
  }
  if (s.shot) {
    f.mouth(way, together ? CAM.padShot[1] : CAM.stump);
    f.posts(way);
    f.men(s.men.filter((m) => m.act?.kind === 'on-mark'));
    return;
  }
  // He is about to kick it: he is looking at somebody, and so is everybody watching.
  const act = who.act;
  if (act && windingUp(s)) {
    const to = act.with === null ? null : s.men[act.with]!;
    if (to) f.man({ x: to.at.x + to.heading.x * to.speed, y: to.at.y + to.heading.y * to.speed });
    else f.mouth(way);
  }
  const v = who.speed * CAM.aheadS;
  const mates = byRange(s.men.filter((m) => m !== who && dist(m.at, who.at) < CAM.roundHim), who.at);
  // The two right on him are the contest; the rest of them can wait for the goals.
  f.men(mates.slice(0, first(f, 2)));
  goals(who.at, way);
  goals(who.at, way > 0 ? -1 : 1);
  f.man({ x: who.at.x + who.heading.x * v + way * CAM.aheadM, y: who.at.y + who.heading.y * v });
  f.men(mates.slice(0, 5));
  fence();
  f.men(byRange(s.men.filter((m) => m.side === who.side && m.leading), who.at));
  f.man({ x: who.at.x + way * CAM.onM, y: who.at.y });
}
