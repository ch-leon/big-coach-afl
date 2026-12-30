// src/match/aussie/view/marks.ts — what is marked on the grass, so nobody watching has to ask: a ring and
// an arrow under the man with the ball, the way he is kicking; a bold ring where a kick is coming down,
// with another closing on it and a dotted line to it from the ball's shadow; a ring round a loose ball; a
// chevron before a man leading for it; the line of a set shot up to the goals. And what comes up off the
// grass when somebody hits it. Names are the HUD's.
//
// The marks are painted once, at two texels to a world px like the men, and moved about. They are pure
// functions of the snapshot and the time, so a paused picture and a replayed one agree.
import type Phaser from 'phaser';
import { mix, noise2, PixelBuffer, shade, toTexture } from '../../../art/pixel';
import { TICK_S } from '../../core/engine';
import { dist, type Vec } from '../../core/vec';
import { goalOf, type Side } from '../ground';
import type { Kit, TeamSheet } from '../sheets';
import { goingTo, type AussieEvent, type AussieSnapshot } from '../snapshot';
import { DEPTH, type Puff, type StageApi } from './contracts';
import { chipUnit, edgeChip, paintChip, turnOf } from './edge';
import { GOAL_POST_H, snapPx, type AussieLayout, type Point, type Rect } from './layout';
import { dirOnScreen, PX_X, toField, toWorld } from './project';

const FINE = 2;
const DARK = 0x0f2318;
const TURNS = 16;
/** How far back an arrow on the grass is tipped: 2 is lying flat. */
const TIP = 1.25;
/** World px and seconds. */
export const MARK = {
  /** The landing ring's own width, and the closing one's from the boot to the grass. */
  ring: 30, from: 86, to: 32, step: 2,
  /** A dot of the line to the drop every so far, how fast they run along it, and how much of each end is left clear. */
  dot: 11, march: 26, ends: [7, 17],
  /** The ring round a loose ball breathes once in this long. */
  pulse: 0.8,
  /** A shot is anybody's guess until it is nearly there: the drop is not marked before this much of its way. */
  shotFrom: 0.66,
  /** A man this near the drop is under it, metres. */
  there: 2.6,
  /** Off the ground by this much, world px, a man has not landed. */
  aloft: 3,
  /** How high a set shot is drawn passing between the posts, and how many dots it takes to get there. */
  goalUp: GOAL_POST_H * 0.44, arcDots: 17,
  /** How long what comes up off the grass takes to settle. */
  dust: 0.62, turf: 0.7, thump: 0.3,
} as const;

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (v: number): number => {
  const u = clamp01(v);
  return u * u * (3 - 2 * u);
};

// ── Where the marks go (pure) ────────────────────────────────────────────────

/** Width of the closing ring `k` of the way through a kick: slow to start with, so the last of it is the part you watch. */
export const closing = (k: number): number => MARK.from + (MARK.to - MARK.from) * Math.pow(clamp01(k), 1.35);
const ringWidth = (w: number): number => Math.max(24, Math.min(MARK.from, Math.round(w / MARK.step) * MARK.step));

/** Dots from `a` to `b` on the grass, marching with `time` (s), each thinner near an end. */
export function dotted(a: Point, b: Point, time: number): { x: number; y: number; alpha: number }[] {
  const d = Math.hypot(b.x - a.x, (b.y - a.y) * 2);
  const [from, to] = [MARK.ends[0]!, d - MARK.ends[1]!];
  const out: { x: number; y: number; alpha: number }[] = [];
  if (d < 1) return out;
  for (let at = from + ((((time * MARK.march) % MARK.dot) + MARK.dot) % MARK.dot); at < to; at += MARK.dot) {
    out.push({ x: a.x + ((b.x - a.x) * at) / d, y: a.y + ((b.y - a.y) * at) / d, alpha: Math.min(1, (at - from + 3) / 12, (to - at + 3) / 12) });
  }
  return out;
}

/** The line he means to kick: dots in the air from his boot, over the top and between the posts. `upTo`: how much of it is drawn. */
export function shotArc(from: Vec, side: Side, upTo = 1): { x: number; ground: number; up: number }[] {
  const goal = goalOf(side);
  const metres = dist(from, goal);
  const over = Math.min(66, 16 + metres * 1.5);
  const out = [];
  for (let i = 1; i <= MARK.arcDots; i++) {
    const k = i / MARK.arcDots;
    if (k > upTo) break;
    const w = toWorld(from.x + (goal.x - from.x) * k, from.y + (goal.y - from.y) * k);
    out.push({ x: w.x, ground: w.y, up: 8 + (MARK.goalUp - 8) * k + 4 * over * k * (1 - k) });
  }
  return out;
}

export interface Bit { frame: string; x: number; y: number; ground: number; alpha: number }
const CLOUDS = 4;
/** What is in the air `age` seconds after somebody hit the grass: clouds that spread and thin, clods that go up and come down. */
export function puffBits(p: Puff, age: number): Bit[] {
  const life = MARK[p.kind];
  if (age < 0 || age >= life) return [];
  const u = age / life;
  const seed = Math.round(p.x * 7 + p.ground * 13) + p.at;
  const roll = (i: number, n: number): number => noise2(i, n, seed);
  const out: Bit[] = [];
  const clouds = p.kind === 'dust' ? 6 : p.kind === 'turf' ? 3 : 0;
  const ease = 1 - (1 - u) * (1 - u);
  for (let i = 0; i < clouds; i++) {
    const a = ((i + roll(i, 1) * 0.7) / clouds) * 2 * Math.PI;
    const far = 4 + (8 + 9 * roll(i, 2)) * ease;
    const ground = p.ground + Math.sin(a) * far * 0.5;
    out.push({ frame: `cloud${Math.min(CLOUDS - 1, Math.floor(u * CLOUDS + roll(i, 3) * 0.6))}`, x: p.x + Math.cos(a) * far, y: ground - 2 - (3 + 6 * roll(i, 4)) * ease, ground, alpha: 0.85 * (1 - u * u) });
  }
  if (p.kind === 'turf') {
    for (let i = 0; i < 8; i++) {
      const vx = (roll(i, 5) - 0.5) * 66;
      const vy = (roll(i, 6) - 0.4) * 22;
      const up = Math.max(0, (44 + 40 * roll(i, 7)) * age - 125 * age * age);
      const ground = p.ground + vy * age;
      out.push({ frame: `clod${i % 3}`, x: p.x + vx * age, y: ground - up, ground, alpha: u > 0.8 ? (1 - u) * 5 : 1 });
    }
  }
  if (p.kind === 'thump') out.push({ frame: `thump${Math.min(2, Math.floor(u * 3))}`, x: p.x, y: p.ground, ground: p.ground, alpha: 1 - u * 0.6 });
  return out;
}

/** Who a kick, or a kick about to be made, is for. */
export function meantFor(s: AussieSnapshot): number | null {
  const b = s.ball;
  if (b.kind === 'air') return b.what === 'kick' ? b.target : null;
  if (b.kind !== 'held') return null;
  const act = s.men[b.by]!.act;
  return act && (act.kind === 'kick' || act.kind === 'snap') ? act.with : null;
}

// ── The paint ────────────────────────────────────────────────────────────────

/** Paint a shape lying on the grass: `at` is given metres from its middle and says what is there. */
function onGrass(wide: number, at: (x: number, y: number) => readonly [number, number] | null): PixelBuffer {
  const b = new PixelBuffer(wide * FINE, (wide / 2) * FINE);
  for (let j = 0; j < b.h; j++) for (let i = 0; i < b.w; i++) {
    const g = toField((i + 0.5 - b.w / 2) / FINE, (j + 0.5 - b.h / 2) / FINE);
    const c = at(g.x, g.y);
    if (c) b.set(i, j, c[0], c[1]);
  }
  return b;
}
/** Metres to the edge of a ring `wide` world px across, which is as far along as across once it lies on the grass. */
const radius = (wide: number): number => wide / 2 / Math.hypot(PX_X, PX_X);

function hoop(wide: number, paint: (inPx: number) => readonly [number, number] | null): PixelBuffer {
  const r = radius(wide);
  const px = r / (wide / 2);
  return onGrass(wide, (x, y) => {
    const deep = (r - Math.hypot(x, y)) / px;
    return deep < 0 ? null : paint(deep);
  });
}
const angle = (d: Point): number => Math.atan2(d.y, d.x);
/** The colour of a side that shows up on grass: a dark one is lifted, and the white round it does the rest. */
const bright = (c: number): number => {
  const light = (0.3 * (c >> 16) + 0.59 * ((c >> 8) & 255) + 0.11 * (c & 255)) / 255;
  return light < 0.34 ? mix(c, 0xffffff, 0.16) : c;
};

/**
 * An arrowhead on the grass before a man, pointing `turn` as it looks on the glass: its tail on a ring
 * `at` world px across, how long it is, half its width, and how deep it is through the middle (left out,
 * solid, with a notch in its tail so there is no mistaking which end is the point). Tipped back less than the ground is: lying quite flat, one that points down the ground is a wedge.
 */
function head(turn: number, colour: number, o: { at: number; long: number; half: number; thick?: number }): PixelBuffer {
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  const b = new PixelBuffer((o.at + 2 * o.long + 6) * FINE, (o.at / 2 + 2 * o.long + 6) * FINE);
  // Tails sit round the ring; a head pointing up or down is foreshortened.
  const from = 1 / Math.hypot(c / (o.at / 2), s / (o.at / 4));
  const long = o.long * (1 - 0.28 * s * s);
  const len = Math.hypot(c, s * TIP);
  const [ux, uy] = [c / len, (s * TIP) / len];
  for (let j = 0; j < b.h; j++) for (let i = 0; i < b.w; i++) {
    const x = (i + 0.5 - b.w / 2) / FINE - c * (from + long);
    const y = ((j + 0.5 - b.h / 2) / FINE - s * (from + long)) * TIP;
    const back = -(x * ux + y * uy) / len;
    const front = (back * o.half) / long - Math.abs(x * uy - y * ux);
    if (front < 0 || back > long || (o.thick === undefined ? back > long * (0.62 + (0.38 * Math.abs(x * uy - y * ux)) / o.half) : front > o.thick)) continue;
    b.set(i, j, colour);
  }
  rim(b, 0xffffff);
  rim(b, DARK, 0.8);
  return b;
}
/** A line one texel wide round whatever is painted. */
function rim(b: PixelBuffer, colour: number, alpha = 1): void {
  const on: number[] = [];
  const full = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < b.w && y < b.h && b.data[(y * b.w + x) * 4 + 3]! > 0;
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (!full(x, y) && (full(x - 1, y) || full(x + 1, y) || full(x, y - 1) || full(x, y + 1))) on.push(x, y);
  for (let i = 0; i < on.length; i += 2) b.set(on[i]!, on[i + 1]!, colour, alpha);
}

export interface MarkFrame { name: string; x: number; y: number; w: number; h: number }
/** Every mark on one sheet. */
export function markSheet(kits: Readonly<Record<Side, Kit>>): { buf: PixelBuffer; frames: MarkFrame[] } {
  const all: { name: string; buf: PixelBuffer }[] = [];
  const add = (name: string, buf: PixelBuffer): void => { all.push({ name, buf }); };
  for (let w = 24; w <= MARK.from; w += MARK.step) add(`ring${w}`, hoop(w, (d) => (d < 1 ? [DARK, 0.75] : d < 3.6 ? [0xffffff, 1] : d < 4.6 ? [DARK, 0.6] : null)));
  for (const side of ['home', 'away'] as const) {
    const c = bright(kits[side].main);
    add(`${side}-man`, hoop(38, (d) => (d < 1 ? [DARK, 0.7] : d < 2.2 ? [0xffffff, 1] : d < 5.6 ? [c, 1] : d < 6.8 ? [DARK, 0.7] : [DARK, 0.18])));
    add(`${side}-drop`, hoop(MARK.ring, (d) => (d < 1 ? [DARK, 0.8] : d < 3 ? [0xffffff, 1] : d < 11 ? [c, 0.8] : d < 12.4 ? [DARK, 0.6] : [0xffffff, 1])));
    for (const x of [1, -1] as const) add(`${side}-way${x}`, head(angle(dirOnScreen({ x, y: 0 })), c, { at: 45, long: 21, half: 9 }));
    for (let t = 0; t < TURNS; t++) add(`${side}-lead${t}`, head((t / TURNS) * 2 * Math.PI, c, { at: 26, long: 12, half: 9.5, thick: 5.5 }));
  }
  add('dot', hoop(7, (d) => (d < 0.9 ? [DARK, 0.7] : [0xffffff, 1])));
  const ball = new PixelBuffer(9, 9);
  for (let y = 0; y < 9; y++) for (let x = 0; x < 9; x++) {
    const d = 4.5 - Math.hypot(x + 0.5 - 4.5, y + 0.5 - 4.5);
    if (d > 0) ball.set(x, y, d < 1.1 ? DARK : d < 3 || y > 4 ? 0xf4f8ef : 0xffffff, d < 1.1 ? 0.75 : 1);
  }
  add('air', ball);
  for (let i = 0; i < CLOUDS; i++) add(`cloud${i}`, cloud(i));
  for (let i = 0; i < 3; i++) add(`clod${i}`, clod(i));
  for (let i = 0; i < 3; i++) add(`thump${i}`, thump(i));

  const wide = 512;
  const frames: MarkFrame[] = [];
  let x = 0;
  let y = 0;
  let row = 0;
  for (const { name, buf } of [...all].sort((a, b) => b.buf.h - a.buf.h)) {
    if (x + buf.w > wide) {
      x = 0;
      y += row + 1;
      row = 0;
    }
    frames.push({ name, x, y, w: buf.w, h: buf.h });
    x += buf.w + 1;
    row = Math.max(row, buf.h);
  }
  const buf = new PixelBuffer(wide, y + row);
  const by = new Map(all.map((a) => [a.name, a.buf]));
  for (const f of frames) buf.blit(by.get(f.name)!, f.x, f.y);
  return { buf, frames };
}

/** A puff off a dry ground: full, then ragged, then a few specks. */
function cloud(i: number): PixelBuffer {
  const b = new PixelBuffer(26, 18);
  const r = [6.5, 8, 8.4, 8][i]!;
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
    const d = Math.hypot((x + 0.5 - 13) / 1.4, y + 0.5 - 10) + (noise2(x >> 1, y >> 1, 40 + i) - 0.5) * (2 + i * 1.6);
    if (d > r || noise2(x >> 1, y >> 1, 9 + i) < i * 0.2) continue;
    b.set(x, y, y + 0.5 < 10 - r * 0.2 ? 0xe9e6c6 : d > r - 2 ? 0xb4b58a : 0xd2d0a6, 0.9 - i * 0.12);
  }
  return b;
}
function clod(i: number): PixelBuffer {
  const b = new PixelBuffer(9, 9);
  const w = [8, 6, 5][i]!;
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
    if ((x === 0 || x === w - 1) && (y === 0 || y === w - 1)) continue;
    b.set(x, y, y < 2 ? 0x8fc25a : y === 2 && x < 4 ? 0x5e9440 : shade(0x7a5532, y === w - 1 ? 0.7 : 1));
  }
  return b;
}
/** Short strokes round where a big man came down. */
function thump(i: number): PixelBuffer {
  const b = new PixelBuffer(104, 52);
  const [r0, r1] = ([[17, 25], [25, 38], [36, 46]] as const)[i]!;
  for (let k = 0; k < 12; k++) {
    const a = ((k + 0.5) / 12) * 2 * Math.PI;
    const long = k % 2 ? 0.7 : 1;
    for (const [w, c, al] of [[2.6, DARK, 0.5], [1.4, 0xffffff, 1]] as const) {
      for (let r = r0; r <= r0 + (r1 - r0) * long; r += 0.5) for (let o = -w; o <= w; o += 0.7) b.set(52 + Math.cos(a) * r - Math.sin(a) * o * 0.7, 26 + Math.sin(a) * r * 0.5 + Math.cos(a) * o * 0.5, c, al);
    }
  }
  return b;
}

// ── In the scene ─────────────────────────────────────────────────────────────

const KEY = 'aussie-marks';
const CHIP = 'aussie-chip';
const GOT: ReadonlySet<string> = new Set(['gather', 'mark', 'handball', 'tap', 'passage']);

export class Marks {
  private readonly pool: Phaser.GameObjects.Image[] = [];
  private used = 0;
  private readonly chip: Phaser.GameObjects.Image;
  private chipKey = '';
  private l!: AussieLayout;

  constructor(private readonly scene: Phaser.Scene, private readonly teams: Readonly<Record<Side, TeamSheet>>, private readonly calm: boolean) {
    const { buf, frames } = markSheet({ home: teams.home.kit, away: teams.away.kit });
    toTexture(scene, KEY, buf);
    const t = scene.textures.get(KEY);
    for (const f of frames) t.add(f.name, 0, f.x, f.y, f.w, f.h);
    this.chip = scene.add.image(0, 0, KEY, 'dot').setDepth(DEPTH.weather + 10).setVisible(false);
  }

  draw(s: AussieSnapshot, stage: StageApi, time: number, l: AussieLayout, window: Rect, covered: number, history: readonly AussieEvent[]): void {
    this.l = l;
    this.used = 0;
    const live = s.phase === 'play' || s.phase === 'bounce' || s.phase === 'ball-up' || s.phase === 'throw-in' || s.phase === 'kick-in' || s.phase === 'free';
    const target = live ? meantFor(s) : null;
    if (live) {
      this.holder(s, stage, time, history);
      this.kick(s, stage, time);
      this.leads(s, stage, time, target);
      this.shot(s, stage, time);
    }
    for (const p of stage.puffs) for (const b of puffBits(p, (time - p.at) * TICK_S)) this.put(b.frame, b.x, b.y, p.kind === 'thump' ? DEPTH.ring : b.ground + 1, b.alpha);
    for (let i = this.used; i < this.pool.length; i++) this.pool[i]!.setVisible(false);
    this.point(s, stage, target, window, covered);
  }

  private put(frame: string, x: number, y: number, depth: number, alpha = 1): Phaser.GameObjects.Image {
    let g = this.pool[this.used];
    if (!g) this.pool.push((g = this.scene.add.image(0, 0, KEY, 'dot').setScale(1 / FINE)));
    this.used++;
    return g.setFrame(frame).setPosition(snapPx(this.l, x), snapPx(this.l, y)).setDepth(depth).setAlpha(alpha).setVisible(true);
  }

  /** Under whoever has it, and the way he is going. Loose, round the ball. */
  private holder(s: AussieSnapshot, stage: StageApi, time: number, history: readonly AussieEvent[]): void {
    const b = s.ball;
    if (b.kind === 'held') {
      const at = stage.bodies[b.by]!;
      const { side, act } = s.men[b.by]!;
      // Up on somebody's back, the grass under him is under the other man, who has not got it. It is marked when he is down.
      if (act?.kind === 'grab' && at.up > MARK.aloft) return;
      // It closes on him as he gets it.
      let i = history.length - 1;
      while (i >= 0 && !GOT.has(history[i]!.kind)) i--;
      const age = i < 0 ? 9 : (time - history[i]!.tick) * TICK_S;
      if (age < 0.22 && !this.calm) this.put(`ring${ringWidth(76 - 40 * smooth(age / 0.22))}`, at.x, at.ground, DEPTH.ring - 1, 0.9);
      this.put(`${side}-man`, at.x, at.ground, DEPTH.ring);
      this.put(`${side}-way${s.attack[side]}`, at.x, at.ground, DEPTH.ring);
    } else if (stage.ball.visible && (b.kind === 'loose' || b.what === 'spill')) {
      const breath = this.calm ? 0.5 : 0.5 + 0.5 * Math.sin((time * TICK_S * 2 * Math.PI) / MARK.pulse);
      this.put(`ring${ringWidth(27 + 9 * breath)}`, stage.ball.x, stage.ball.ground, DEPTH.ring, 0.95);
    }
  }

  /** Where it is coming down, and how long there is. */
  private kick(s: AussieSnapshot, stage: StageApi, time: number): void {
    const b = s.ball;
    const drop = goingTo(s);
    if (!drop || b.kind !== 'air') return;
    const k = clamp01((time - b.t0) / (b.ticks * (b.leaves?.k ?? 1)));
    // Over the line it is not coming down to anybody, and a shot keeps its secret until it is nearly there.
    const shown = b.what === 'shot' ? smooth((k - MARK.shotFrom) / 0.16) : 1;
    if (shown <= 0) return;
    const p = toWorld(drop.x, drop.y);
    const from = { x: stage.ball.x, y: stage.ball.ground };
    for (const d of dotted(from, p, this.calm ? 0 : time * TICK_S)) this.put('dot', d.x, d.y, DEPTH.ring - 2, d.alpha * shown * 0.95);
    this.put(`${b.side ?? 'home'}-drop`, p.x, p.y, DEPTH.ring - 1, shown);
    this.put(`ring${ringWidth(closing(k))}`, p.x, p.y, DEPTH.ring, shown * (0.6 + 0.4 * smooth(k * 1.6)));
  }

  /** The men running at the kicker, or the one it was kicked to. */
  private leads(s: AussieSnapshot, stage: StageApi, time: number, target: number | null): void {
    const { possession: side, ball } = s;
    if (!side || s.shot) return;
    for (const m of s.men) {
      const going = m.id === target;
      if (m.side !== side || !(going || (m.leading && ball.kind === 'held')) || !stage.bodies[m.id]!.on) continue;
      const at = stage.bodies[m.id]!;
      const drop = going ? goingTo(s) : null;
      // He is there: the ring says so, and an arrow inside it is a muddle.
      if (drop && dist(drop, m.at) < MARK.there) continue;
      const way = dirOnScreen(drop ? { x: drop.x - m.at.x, y: drop.y - m.at.y } : m.heading);
      const beat = this.calm ? 1 : 0.8 + 0.2 * Math.sin(time * TICK_S * 9 + m.id);
      this.put(`${side}-lead${turnOf(way, TURNS)}`, at.x, at.ground, DEPTH.ring - 1, going ? 1 : beat);
    }
  }

  /** The line he has in his head, while he goes through all that. */
  private shot(s: AussieSnapshot, stage: StageApi, time: number): void {
    const { shot } = s;
    if (!shot) return;
    const { side, act, at } = s.men[shot.by]!;
    const left = (shot.leaves - time) * TICK_S;
    // From when he turns round to look at them until his boot is through it.
    const since = act?.kind === 'set-sight' ? (time - act.from) * TICK_S : act?.kind === 'set-run' || act?.kind === 'kick' ? 9 : -1;
    if (since < 0) return;
    const body = stage.bodies[shot.by]!;
    const from = toField(body.x, body.ground);
    const fade = smooth(left / 0.3);
    const run = this.calm ? 0 : (time * TICK_S * 1.3) % 1;
    shotArc(dist(from, at) < 3 ? from : at, side, smooth(since / 0.7)).forEach((d, i, all) => {
      const near = clamp01(1 - Math.abs(i / all.length - run) * 5);
      this.put('air', d.x, d.ground - d.up, d.ground, fade * (0.78 + 0.22 * near));
      if (i % 2) this.put('dot', d.x, d.ground, DEPTH.ring - 2, fade * 0.35);
    });
  }

  /** The man a kick is for, when he is out of the picture. */
  private point(s: AussieSnapshot, stage: StageApi, target: number | null, window: Rect, covered: number): void {
    const { l } = this;
    const at = target === null ? null : stage.bodies[target]!;
    const chip = at && edgeChip(l, window, { x: at.x, y: at.ground - at.up - 18 }, covered);
    this.chip.setVisible(chip !== null);
    if (!chip || target === null) return;
    const m = s.men[target]!;
    const { main, ink } = this.teams[m.side].kit;
    const unit = chipUnit(l.density);
    const key = `${m.side}/${m.num}/${chip.turn}/${unit}`;
    if (key !== this.chipKey) {
      this.chipKey = key;
      toTexture(this.scene, CHIP, paintChip(m.num, chip.turn, unit, { main, ink }));
    }
    const k = l.field.w / window.w;
    this.chip.setTexture(CHIP).setScale(1 / (k * l.density)).setPosition(snapPx(l, window.x + (chip.x - l.field.x) / k), snapPx(l, window.y + (chip.y - l.field.y) / k));
  }

  destroy(): void {
    for (const g of this.pool) g.destroy();
    this.chip.destroy();
    for (const k of [KEY, CHIP]) if (this.scene.textures.exists(k)) this.scene.textures.remove(k);
  }
}
