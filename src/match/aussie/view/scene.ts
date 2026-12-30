// src/match/aussie/view/scene.ts — the match's Phaser scene. World units are art px in project.ts's 2:1
// projection; the camera shows a window of them at a whole number of canvas px to each. Each frame it
// reads the Runner's two snapshots, asks stage.ts where everybody and the ball are, moment.ts how fast to
// play it and camera.ts where to look, and puts them there. The scoreboard, the names and the words are
// DOM over it (hud/), told about this same moment through `showing`, `window` and `whereIs`.
//
// Every man has a cell of his own on one texture, which takes his next picture when it changes. The
// pictures are painted the first time they are wanted and kept (art/footballer/frames.ts), and only the
// part of a cell a man fills is sent to the graphics chip: twenty-four of them change ten times a second.
import Phaser from 'phaser';
import { PixelBuffer, toTexture } from '../../../art/pixel';
import { screenDensity } from '../../../world/viewport';
import { TICK_MS } from '../../core/engine';
import type { TeamSheet } from '../sheets';
import type { AussieSnapshot } from '../snapshot';
import {
  anchorsOf, BALL_ANGLES, BALL_CELL, BALL_SPINS, bare, FOOTBALLER_SCALE, FootballerFrames, footballerTeam, FRAME_H, FRAME_W, ORIGIN_X, ORIGIN_Y, paintBall, paintBallLine, umpireLook,
  type Footballer, type Worn,
} from './art/footballer';
import { Camera } from './camera';
import { DEPTH, UMPIRES, type AnchorsOf, type AussieSceneApi, type AussieSceneData, type ClubPaint, type PaintedVenue, type StageBody, type VenueOptions } from './contracts';
import { aussieLayout, FIGURE_HALF, FIGURE_PX, snapPx, type AussieLayout, type Insets, type Point, type Rect } from './layout';
import { Marks } from './marks';
import { Director } from './moment';
import { Stage } from './stage';
import { addVenue, paintVenueSoon, type Ground } from './venue';

export const AUSSIE_SCENE_KEY = 'AussieLab';

const OUTSIDE = 0x1c2a1e;
const TEX = { men: 'aussie-men', ball: 'aussie-ball', line: 'aussie-ball-line', shadow: 'aussie-shadow' } as const;
/** Cells across the men's texture. */
const ACROSS = 8;
/** More ticks than this between two frames is a seek, not play. */
const MOST_TICKS = 12;
/** The most real time one frame may play, ms: a phone back from the lock screen carries on from where it was. */
const MOST_MS = 250;
/** A blob under a man, world px; he is lit from the left, so it lies to the right of him, more so off the ground. */
const SHADOW = { w: 32, h: 16, across: 2, perUp: 0.3 } as const;
/** A tap that moved less than this, CSS px, and how near him it has to land, world px. */
const TAP = { still: 12, near: 26 } as const;
/** Phaser's events for losing the graphics chip, by name: the Phaser we ship has no Renderer to look them up in (vendor/phaser-slim.js). */
const CHIP = { gone: 'losewebgl', back: 'restorewebgl' } as const;
/** Ms behind the curtain spent on painting men ahead, and how long a slice of that is. */
const AHEAD = { most: 900, slice: 8 } as const;
/** The page gets its turn, without the wait a timer adds. */
const breath = (): Promise<void> => new Promise((next) => {
  const { port1, port2 } = new MessageChannel();
  port1.onmessage = () => { port1.close(); next(); };
  port2.postMessage(0);
});
/** Air round the window in which a man is already kept painted, world px. */
const WINGS = 24;

interface Body extends Worn {
  sprite: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Image;
  /** His cell's place on the texture, and the rows and columns of it with anything in them. */
  cell: { x: number; y: number };
  box: Box;
}
interface Box { x0: number; y0: number; x1: number; y1: number }
const NOTHING: Box = { x0: FRAME_W, y0: FRAME_H, x1: 0, y1: 0 };

/** What the notch and the home bar cover (`viewport-fit=cover` puts the page under them). */
function safeInsets(): Insets {
  const probe = document.createElement('div');
  const side = (s: string): string => `var(--nrl-safe-${s[0]}, env(safe-area-inset-${s}, 0px))`;
  probe.style.cssText = `position:fixed;visibility:hidden;padding:${side('top')} ${side('right')} ${side('bottom')} ${side('left')}`;
  document.body.appendChild(probe);
  const c = getComputedStyle(probe);
  const px = (v: string): number => parseFloat(v) || 0;
  const out = { top: px(c.paddingTop), right: px(c.paddingRight), bottom: px(c.paddingBottom), left: px(c.paddingLeft) };
  probe.remove();
  return out;
}
const calmDevice = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A blob, dark in the middle and soft at the rim. */
function blob(w: number, h: number): PixelBuffer {
  const b = new PixelBuffer(w * 2, h * 2);
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
    const r = Math.hypot((x + 0.5 - w) / w, (y + 0.5 - h) / h);
    if (r <= 1) b.set(x, y, 0x0b1c12, r < 0.62 ? 0.5 : r < 0.84 ? 0.38 : 0.2);
  }
  return b;
}

/** The ground painted last, so another match on it opens at once. */
let ground: { key: string; painted: PaintedVenue } | null = null;

export class AussieScene extends Phaser.Scene implements AussieSceneApi {
  stage!: Stage;
  cam!: Camera;
  layout!: AussieLayout;
  showing = 0;
  window: Rect = { x: 0, y: 0, w: 1, h: 1 };
  private from!: AussieSceneData;
  private director!: Director;
  private venue: Ground | null = null;
  private marks!: Marks;
  private men: Footballer[] = [];
  private bodies: Body[] = [];
  private ball!: Phaser.GameObjects.Image;
  private ballShadow!: Phaser.GameObjects.Image;
  /** Where it is while somebody stands in front of it. */
  private ballLine!: Phaser.GameObjects.Image;
  /** Every picture painted so far, bounded; it outlives a restart. */
  private readonly frames = new FootballerFrames();
  private readonly scratch = new PixelBuffer(FRAME_W, FRAME_H);
  /** Cells to send this frame. */
  private readonly sending: { at: Body; box: Box; pixels: Uint8Array }[] = [];
  private pace = 1;
  private calm = false;
  private seen: AussieSnapshot | null = null;
  private lastTick = -1;
  private lastTime = NaN;
  private dark = false;
  private cost = 0;
  private sent = 0;
  private most = 0;
  /** Counts the matches this scene has shown, so a ground that turns up late knows it is not wanted. */
  private match = 0;

  constructor() {
    super(AUSSIE_SCENE_KEY);
  }

  init(data: AussieSceneData): void {
    this.from = data;
    this.calm = calmDevice();
    this.bodies = [];
    this.venue = null;
    this.pace = 1;
    this.seen = null;
    this.lastTick = -1;
    this.lastTime = NaN;
    this.dark = false;
    this.most = 0;
    this.match++;
  }

  create(): void {
    const { runner, teams, weather = 'fine' } = this.from;
    this.men = [...footballerTeam(teams.home, 'home'), ...footballerTeam(teams.away, 'away'), ...UMPIRES.map((u) => umpireLook(u.kind))];
    const rig: AnchorsOf = (id, p) => anchorsOf(this.look(id), p);
    this.frames.prepare(this.men);
    this.stage = new Stage(runner.cur, rig, this.calm);
    this.director = new Director(this.calm);
    this.layout = this.measure();
    this.cam = new Camera(this.layout, runner.cur, this.stage.lastBall);
    this.cameras.main.setOrigin(0, 0).setBackgroundColor(OUTSIDE).setRoundPixels(false);
    this.makeMen();
    this.marks = new Marks(this, teams, this.calm);
    this.relayout();

    this.scale.on(Phaser.Scale.Events.RESIZE, this.relayout, this);
    this.input.on(Phaser.Input.Events.POINTER_UP, this.tapped, this);
    this.renderer.on(CHIP.gone, this.lost, this);
    this.renderer.on(CHIP.back, this.restored, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.close, this);

    const paint = (t: TeamSheet): ClubPaint => ({ main: t.kit.main, trim: t.kit.trim, name: t.name, short: t.short });
    void this.open({ home: paint(teams.home), away: paint(teams.away), weather });
  }

  /** The ground is painted a slice at a time, and the match begins when it is there. */
  private async open(o: VenueOptions): Promise<void> {
    const { match } = this;
    const key = JSON.stringify(o);
    if (ground?.key !== key) {
      // The last one goes first: two of them at once is a lot to ask of a phone.
      ground = null;
      const painted = await paintVenueSoon(o, (share) => { if (this.match === match) this.from.onLoading?.(share); });
      ground = { key, painted };
    }
    // Then a second at the most on the strides everybody is about to need, a slice at a time.
    for (const till = performance.now() + AHEAD.most; this.frames.ahead(AHEAD.slice) < 1 && performance.now() < till && this.match === match;) await breath();
    if (this.match !== match) return;
    this.venue = addVenue(this, { ...o, painted: ground.painted });
    this.from.onReady?.(this);
  }

  private close(): void {
    this.match++;
    this.scale.off(Phaser.Scale.Events.RESIZE, this.relayout, this);
    this.input.off(Phaser.Input.Events.POINTER_UP, this.tapped, this);
    this.renderer.off(CHIP.gone, this.lost, this);
    this.renderer.off(CHIP.back, this.restored, this);
    this.venue?.destroy();
    this.venue = null;
    this.marks.destroy();
    for (const o of [...this.bodies.flatMap((b) => [b.sprite, b.shadow]), this.ball, this.ballShadow, this.ballLine]) o.destroy();
    for (const k of Object.values(TEX)) if (this.textures.exists(k)) this.textures.remove(k);
  }

  private look(id: number): Footballer {
    const u = UMPIRES.findIndex((x) => x.id === id);
    return this.men[u < 0 ? id : this.men.length - UMPIRES.length + u]!;
  }

  private makeMen(): void {
    for (const [key, paint] of [[TEX.ball, paintBall], [TEX.line, paintBallLine]] as const) {
      const sheet = new PixelBuffer(BALL_CELL * BALL_ANGLES, BALL_CELL * BALL_SPINS);
      for (let s = 0; s < BALL_SPINS; s++) for (let a = 0; a < BALL_ANGLES; a++) sheet.blit(paint(a, s), a * BALL_CELL, s * BALL_CELL);
      toTexture(this, key, sheet);
      const t = this.textures.get(key);
      for (let s = 0; s < BALL_SPINS; s++) for (let a = 0; a < BALL_ANGLES; a++) t.add(s * BALL_ANGLES + a, 0, a * BALL_CELL, s * BALL_CELL, BALL_CELL, BALL_CELL);
    }
    toTexture(this, TEX.shadow, blob(SHADOW.w, SHADOW.h));

    const all = this.stage.bodies;
    if (this.textures.exists(TEX.men)) this.textures.remove(TEX.men);
    const cells = this.textures.createCanvas(TEX.men, ACROSS * FRAME_W, Math.ceil(all.length / ACROSS) * FRAME_H)!;
    this.bodies = all.map((_, i): Body => {
      const cell = { x: (i % ACROSS) * FRAME_W, y: Math.floor(i / ACROSS) * FRAME_H };
      cells.add(i, 0, cell.x, cell.y, FRAME_W, FRAME_H);
      return {
        ...bare(), cell, box: NOTHING,
        shadow: this.add.image(0, 0, TEX.shadow).setDepth(DEPTH.shadow),
        sprite: this.add.image(0, 0, TEX.men, i).setOrigin(ORIGIN_X / FRAME_W, ORIGIN_Y / FRAME_H).setScale(FOOTBALLER_SCALE),
      };
    });
    this.ballShadow = this.add.image(0, 0, TEX.shadow).setDepth(DEPTH.ballShadow);
    this.ball = this.add.image(0, 0, TEX.ball, 0).setScale(FOOTBALLER_SCALE);
    this.ballLine = this.add.image(0, 0, TEX.line, 0).setScale(FOOTBALLER_SCALE).setDepth(DEPTH.front - 1);
  }

  // ── The screen ─────────────────────────────────────────────────────────────

  private measure(): AussieLayout {
    const d = screenDensity();
    return aussieLayout({ w: this.scale.width / d, h: this.scale.height / d }, safeInsets(), d);
  }
  private relayout(): void {
    const l = (this.layout = this.measure());
    const px = (v: number): number => Math.round(v * l.density);
    this.cameras.main.setViewport(px(l.field.x), px(l.field.y), px(l.field.w), px(l.field.h));
    this.cam.cover = this.from.covered();
    this.cam.relayout(l, this.from.runner.cur, this.stage.lastBall);
    this.lastTick = -1;
    this.from.onLayout?.(l);
  }

  /** The graphics chip has gone (another app, the lock screen): hold everything until it is back, then paint the men again. */
  private lost(): void {
    this.dark = true;
  }
  private restored(): void {
    this.dark = false;
    this.lastTick = -1;
    for (const b of this.bodies) Object.assign(b, bare(), { box: NOTHING });
  }

  // ── Every frame ────────────────────────────────────────────────────────────

  /** The next tick has been played: hang it on the runner's onStep, so a seek and a pause draw what play would have. */
  see(): void {
    const { runner } = this.from;
    this.seen = runner.cur;
    this.stage.see(runner.cur, runner.history);
    this.director.see(runner.cur, runner.history);
    this.cam.cover = this.from.covered();
    this.cam.see(runner.cur, this.stage.lastBall, this.stage.cutAt);
  }

  override update(_clock: number, delta: number): void {
    if (!this.venue || this.dark || this.from.held()) return;
    const began = performance.now();
    const real = Math.min(delta, MOST_MS);
    const r = this.from.runner;
    r.update(r.playing ? real * this.pace : real);
    const { prev, cur } = r;
    // Standing on a tick, it is drawn as it stands, not on its way there.
    const whole = r.finished || (!r.playing && r.alpha === 0) || this.lastTime === cur.tick;
    const alpha = whole ? 1 : r.alpha;
    this.stage.update(prev, cur, alpha, r.finished ? Math.min(delta, 50) / 1000 : 0, r.history);
    if (this.seen !== cur) this.see();
    const time = (this.showing = prev.tick + (cur.tick - prev.tick) * alpha);
    this.lastTime = time;
    const jumped = this.lastTick < 0 || cur.tick < this.lastTick || cur.tick - this.lastTick > MOST_TICKS || (this.stage.cutAt > this.lastTick && this.stage.cutAt <= cur.tick);
    this.lastTick = cur.tick;
    // What is on screen belongs to the earlier tick until the later one arrives.
    const s = alpha < 1 ? prev : cur;
    const way = this.director.update(time, r.playing || r.finished ? real / 1000 : 0, r.speed);
    this.pace = way.pace;
    this.aim(alpha, way.lean, way.at, way.shake);
    this.venue.update(s, time * TICK_MS, this.calm, r.history);
    this.marks.draw(s, this.stage, time, this.layout, this.window, this.from.covered(), r.history);
    this.venue.uncover(this.subject());
    this.drawMen(s, jumped || !r.playing);
    this.drawBall();
    if (r.playing && !jumped) this.frames.spare(delta, s.phase !== 'play' || !!s.shot);
    this.cost += (performance.now() - began - this.cost) * 0.05;
  }

  private aim(alpha: number, lean: number, at: Point | undefined, shake: Point): void {
    const l = this.layout;
    const w = this.cam.frame(alpha, this.stage.ball, lean, at);
    this.window = { x: snapPx(l, w.x), y: snapPx(l, w.y), w: w.w, h: w.h };
    // The jolt is the glass's, not the camera's: nothing that is worked out from the window feels it.
    this.cameras.main.setZoom(l.zoom * (1 + lean)).setScroll(snapPx(l, this.window.x + shake.x / l.artPx), snapPx(l, this.window.y + shake.y / l.artPx));
  }

  /** Who has it in the picture, or the ball on its own. */
  private subject(): { x: number; ground: number; up: number; half: number } {
    const { ball, bodies } = this.stage;
    const by = ball.by < 0 ? null : bodies.find((b) => b.id === ball.by);
    return by ? { x: by.x, ground: by.ground, up: by.up, half: FIGURE_HALF } : { x: ball.x, ground: ball.ground, up: ball.height, half: BALL_CELL * FOOTBALLER_SCALE * 0.5 };
  }

  private drawMen(s: AussieSnapshot, all: boolean): void {
    const l = this.layout;
    const w = this.window;
    const before = this.frames.stats().painted;
    this.frames.begin(all);
    const { bodies } = this.stage;
    // The ones nearest the ball are the ones being watched: they have first call on the paint.
    const order = bodies.map((_, i) => i).sort((a, b) => far(bodies[a]!, this.stage.ball) - far(bodies[b]!, this.stage.ball) || a - b);
    for (const i of order) {
      const at = bodies[i]!;
      const b = this.bodies[i]!;
      const seen = at.on && at.x > w.x - WINGS && at.x < w.x + w.w + WINGS && at.ground > w.y - WINGS && at.ground - at.up < w.y + w.h + FIGURE_PX * 1.6;
      b.sprite.setVisible(seen);
      b.shadow.setVisible(seen);
      if (!seen) continue;
      const who = this.men[i]!;
      const key = this.frames.next(b, who, at.picture);
      if (key !== null) {
        this.wear(b, this.frames.read(who, at.picture, this.scratch, key));
      }
      b.sprite.setPosition(snapPx(l, at.x), snapPx(l, at.ground - at.up)).setDepth(at.depth);
      const { x, y, rx, ry, alpha } = at.shadow;
      b.shadow.setPosition(snapPx(l, x + SHADOW.across + at.up * SHADOW.perUp), snapPx(l, y)).setDisplaySize(rx * 2, ry * 2).setAlpha(alpha);
    }
    this.send();
    this.sent = this.frames.stats().painted - before;
    // A cut or a seek paints a screenful, and nobody is counting on that one being quick.
    if (!all && s.phase === 'play') this.most = Math.max(this.most, this.sent);
  }

  /** What is in `scratch` is what he looks like now. */
  private wear(b: Body, box: Box): void {
    // Over everything the last one covered as well, to rub it out.
    const over = { x0: Math.min(box.x0, b.box.x0), y0: Math.min(box.y0, b.box.y0), x1: Math.max(box.x1, b.box.x1), y1: Math.max(box.y1, b.box.y1) };
    b.box = box;
    const w = over.x1 - over.x0;
    const h = over.y1 - over.y0;
    if (w <= 0 || h <= 0) return;
    const pixels = new Uint8Array(w * h * 4);
    const from = this.scratch.data;
    for (let y = 0; y < h; y++) {
      const at = ((over.y0 + y) * FRAME_W + over.x0) * 4;
      pixels.set(from.subarray(at, at + w * 4), y * w * 4);
    }
    this.sending.push({ at: b, box: over, pixels });
  }

  /** Straight into the part of the texture it belongs in. Phaser's own way would send the whole of it each time. */
  private send(): void {
    if (this.sending.length === 0) return;
    const texture = this.textures.get(TEX.men) as Phaser.Textures.CanvasTexture;
    const gl = (this.renderer as Phaser.Renderer.WebGL.WebGLRenderer).gl as WebGLRenderingContext | undefined;
    if (gl) {
      gl.activeTexture(gl.TEXTURE0);
      const bound = gl.getParameter(gl.TEXTURE_BINDING_2D) as WebGLTexture | null;
      gl.bindTexture(gl.TEXTURE_2D, texture.source[0]!.glTexture!.webGLTexture);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      for (const { at, box, pixels } of this.sending) gl.texSubImage2D(gl.TEXTURE_2D, 0, at.cell.x + box.x0, at.cell.y + box.y0, box.x1 - box.x0, box.y1 - box.y0, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      gl.bindTexture(gl.TEXTURE_2D, bound);
    } else {
      const ctx = texture.getContext();
      for (const { at, box, pixels } of this.sending) ctx.putImageData(new ImageData(new Uint8ClampedArray(pixels.buffer as ArrayBuffer), box.x1 - box.x0), at.cell.x + box.x0, at.cell.y + box.y0);
    }
    this.sending.length = 0;
  }

  private drawBall(): void {
    const l = this.layout;
    const b = this.stage.ball;
    this.ball.setVisible(b.visible);
    this.ballShadow.setVisible(b.visible);
    const { veil } = this.stage;
    this.ballLine.setVisible(b.visible && veil > 0.05);
    if (!b.visible) return;
    const round = (v: number, n: number): number => ((v % n) + n) % n;
    this.ball.setFrame(round(Math.floor(b.turn * BALL_SPINS), BALL_SPINS) * BALL_ANGLES + round(Math.round((b.angle / 360) * BALL_ANGLES), BALL_ANGLES));
    this.ball.setPosition(snapPx(l, b.x), snapPx(l, b.ground - b.height)).setDepth(b.depth);
    if (this.ballLine.visible) this.ballLine.setFrame(this.ball.frame.name).setPosition(this.ball.x, this.ball.y).setAlpha(veil);
    this.ballShadow.setPosition(snapPx(l, b.shadow.x), snapPx(l, b.shadow.y)).setDisplaySize(b.shadow.rx * 2, b.shadow.ry * 2).setAlpha(b.shadow.alpha);
  }

  // ── For the DOM over it ────────────────────────────────────────────────────

  whereIs = (man: number): Point | null => {
    const at = this.stage.bodies[man];
    if (!at?.on) return null;
    const { field: f } = this.layout;
    const k = f.w / this.window.w;
    const x = f.x + (at.x - this.window.x) * k;
    const y = f.y + (at.ground - at.up - FIGURE_PX - 4 - this.window.y) * k;
    return x < f.x - 20 || x > f.x + f.w + 20 || y < f.y - 30 || y > f.y + f.h + 40 ? null : { x, y };
  };

  stats(): { frameMs: number; textures: number; textureMB: number; painted: number; mostPainted: number } {
    let textures = 0;
    let bytes = 0;
    for (const key of this.textures.getTextureKeys()) for (const src of this.textures.get(key).source) {
      textures++;
      bytes += src.width * src.height * 4;
    }
    return { frameMs: this.cost, textures, textureMB: bytes / (1024 * 1024), painted: this.sent, mostPainted: this.most };
  }

  private tapped(p: Phaser.Input.Pointer): void {
    const { layout: l, window: w } = this;
    if (Math.hypot(p.upX - p.downX, p.upY - p.downY) / l.density > TAP.still) return;
    const x = w.x + (p.upX / l.density - l.field.x) * (w.w / l.field.w);
    const y = w.y + (p.upY / l.density - l.field.y) * (w.h / l.field.h);
    let best: StageBody | null = null;
    let near: number = TAP.near;
    // Players only: nobody has a card on an umpire.
    for (const b of this.stage.bodies.slice(0, this.from.runner.cur.men.length)) {
      if (!b.on) continue;
      // To the nearest part of him, not to his boots.
      const d = Math.hypot(Math.max(0, Math.abs(x - b.x) - FIGURE_HALF / 2), Math.max(0, y - b.ground, b.ground - b.up - FIGURE_PX - y));
      if (d < near || (best && d === near && b.depth > best.depth)) {
        near = d;
        best = b;
      }
    }
    this.from.onTap?.(best?.id ?? null, p.upX / l.density > l.vp.w / 2);
  }
}

const far = (b: StageBody, to: { x: number; ground: number }): number => Math.hypot(b.x - to.x, (b.ground - to.ground) * 2);
