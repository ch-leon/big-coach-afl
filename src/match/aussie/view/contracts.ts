// src/match/aussie/view/contracts.ts — what the parts of the picture hand each other. Types only, so
// the footballers, the stage, the camera, the ground, the HUD, the words and the sound can be built
// and tested apart. The lead owns this file.
import type { PixelBuffer } from '../../../art/pixel';
import type { Runner } from '../../core/engine';
import type { SwapInput } from '../inputs';
import type { CallPreview, SwapPreview } from '../board';
import type { Side } from '../ground';
import type { TeamSheet } from '../sheets';
import type { AussieEvent, AussieSnapshot, CallKind } from '../snapshot';
import type { FootPicture, View } from './art/footballer/picture';
import type { AussieLayout, Point, Rect } from './layout';

// ---- The footballers (art/footballer) and the stage ----

/** A place in a man's picture, world px from the grass under him: across (right is +) and up. */
export interface Anchor { x: number; up: number }
/** Where things are in one drawn picture. `ball`: its middle, wherever the picture has it. `boot`: the kicking foot. `hands`: between them, whether or not he has it. `fist`: the hand that punches or taps. */
export interface Anchors { ball: Anchor; hands: Anchor; boot: Anchor; fist: Anchor; head: Anchor }
/** `id`: a ManView id, or `umpireId(n)`. */
export type AnchorsOf = (id: number, p: Readonly<FootPicture>) => Anchors;

/** Toward the camera, across it or away from it, and to the left or the right. */
export interface Facing { view: View; left: boolean }
export interface Ellipse { x: number; y: number; rx: number; ry: number; alpha: number }
export interface StageBody {
  id: number;
  /** The grass under him, world px, and how high he is off it. */
  x: number;
  ground: number;
  up: number;
  facing: Facing;
  picture: FootPicture;
  /** Where he sorts, back to front. */
  depth: number;
  shadow: Ellipse;
  /** In the picture at all. */
  on: boolean;
}
/** Umpires are drawn by the same rig: three in the field and at the boundary, one at each end. They are the stage's, not the sim's: they follow the phase and the ball and never touch the dice. */
export type UmpireKind = 'field' | 'boundary' | 'goal';
export interface Umpire { id: number; kind: UmpireKind }
export const UMPIRES: readonly Umpire[] = [{ id: 1000, kind: 'field' }, { id: 1001, kind: 'boundary' }, { id: 1002, kind: 'boundary' }, { id: 1003, kind: 'goal' }, { id: 1004, kind: 'goal' }];

export interface StageBall {
  x: number;
  /** The grass under it, and how high its middle is, world px. */
  ground: number;
  height: number;
  /** The way its nose points on screen, degrees clockwise from right. */
  angle: number;
  /** How far round its long axis it has turned, 0..1. */
  turn: number;
  /** Drawn on its own; otherwise it is painted into the picture of whoever has it. */
  visible: boolean;
  /** Who has it in the picture, or -1. */
  by: number;
  depth: number;
  shadow: Ellipse;
}
/** A place in the picture, world px. */
export interface Spot { x: number; ground: number; height: number }

/** Something worth a jolt: a big hit, a mark held high, a landing. World px, and the tick it happened. */
export interface Puff { kind: 'dust' | 'thump' | 'turf'; x: number; ground: number; at: number }

export interface StageApi {
  /** Men in the order of the snapshot, then the umpires. */
  readonly bodies: readonly StageBody[];
  readonly ball: StageBall;
  readonly lastBall: Readonly<Spot>;
  readonly puffs: readonly Puff[];
  /** The tick of the last cut: the ball is somewhere else and so should the camera be. */
  readonly cutAt: number;
  /** Once a tick, from the runner's `onStep`. */
  see(s: AussieSnapshot, history?: readonly AussieEvent[]): void;
  /** The picture `alpha` of the way from `prev` to `cur`; `dt` is seconds of real time, for what goes on after the siren. */
  update(prev: AussieSnapshot, cur: AussieSnapshot, alpha: number, dt?: number, history?: readonly AussieEvent[]): void;
}

export interface CameraApi {
  /** CSS px of the foot covered by cards. */
  cover: number;
  see(s: AussieSnapshot, ball: Readonly<Spot>, cutAt?: number): void;
  /** The world window to show. */
  frame(alpha: number, ball: Readonly<Spot>, lean?: number, focus?: Point): Rect;
  relayout(l: AussieLayout, s: AussieSnapshot, ball: Readonly<Spot>): void;
}

// ---- The ground (venue/) ----

export interface ClubPaint { main: number; trim: number; name: string; short: string }
export type Weather = 'fine' | 'rain' | 'dusk';
export interface VenueOptions { home: ClubPaint; away: ClubPaint; weather: Weather }
/** A piece of the painted ground, at its place in the world. */
export interface Chunk { name: string; x: number; y: number; buf: PixelBuffer }
/** `back` lies behind every man, `front` in front of them all. Posts and anything a man can pass on either side of are `standing`: they sort at `depth` with the men. */
export interface PaintedVenue { back: Chunk[]; front: Chunk[]; standing: (Chunk & { depth: number })[] }
export interface VenueLayer {
  /** Every frame: the crowd, the flags, the scoreboard. `timeMs`: match time. */
  update(s: AussieSnapshot, timeMs: number, calm: boolean, past?: readonly AussieEvent[]): void;
  destroy(): void;
}
/** Draw order. Men, posts, umpires and the ball sort by `depthOf` where they stand (0 to 880). */
export const DEPTH = { ground: -10000, crowdBack: -9000, marks: -6000, ring: -5001, shadow: -5000, ballShadow: -4999, front: 5000, crowdFront: 5100, weather: 6000 } as const;

// ---- The scene ----

export interface AussieSceneData {
  runner: Runner<AussieSnapshot>;
  teams: Readonly<Record<Side, TeamSheet>>;
  weather?: Weather;
  /** The coach's side. For the marks on the grass, once there is an instruction to draw for his men (A5); the scene reads nothing from it yet. */
  coach?: Side;
  /** CSS px of the foot of the ground cards cover now. */
  covered(): number;
  /** The match is being run ahead unseen: leave the last picture up. For skipping to the next break (A2): always false until then. */
  held(): boolean;
  onTap?(man: number | null, right: boolean): void;
  onLayout?(l: AussieLayout): void;
  /** The ground is being painted: 0 to 1. */
  onLoading?(share: number): void;
  /** Everything is made and the next frame will draw it. */
  onReady?(scene: AussieSceneApi): void;
}
export interface AussieSceneApi {
  /** The time on screen, in ticks: what the DOM over it should show. */
  readonly showing: number;
  readonly layout: AussieLayout;
  /** The world window on screen now. */
  readonly window: Rect;
  /** Where the top of a man's head is, CSS px on the page; null when he is out of the picture. */
  whereIs(man: number): Point | null;
  see(): void;
  stats(): { frameMs: number; textures: number; textureMB: number; painted: number; mostPainted: number };
}

// ---- The HUD (view/hud), the words and the sound ----

export type HudRunner = Pick<Runner<AussieSnapshot>, 'prev' | 'cur' | 'alpha' | 'playing' | 'finished' | 'speed' | 'history' | 'play' | 'pause' | 'setSpeed'>
  // A beat that gives the coach his seconds before the ball goes up.
  & Partial<Pick<Runner<AussieSnapshot>, 'slowMo' | 'endBeat'>>;
/** What the paper says at full time. */
export interface MatchPaper { head: string; lines: readonly string[] }
/** Who writes it: the HUD's `report` option. `last`: the snapshot the match finished on. */
export type PaperOf = (history: readonly AussieEvent[], last: AussieSnapshot) => MatchPaper;
export interface CoachHost {
  readonly runner: HudRunner;
  /** The coach's side. */
  readonly side: Side;
  readonly teams: Readonly<Record<Side, TeamSheet>>;
  inputs(): readonly SwapInput[];
  /** Swap two places on his team sheet at the next stoppage, or say why not. */
  swap(a: number, b: number): string | null;
  cancel(): void;
  /** The swap waiting, counting one just made on a paused screen. */
  pending(): readonly [number, number] | null;
  /** The man (team sheet place) on each spot. */
  board(side: Side): number[];
  preview(a: number, b: number): SwapPreview;
  /** Ask his whole side for something from now on, or null for their own game again. Says why not when it cannot be. */
  call(kind: CallKind | null): string | null;
  /** The call that is on, counting one just made on a paused screen. */
  calling(): CallKind | null;
  previewCall(kind: CallKind): CallPreview;
}
/** A line from the box. `weight`: 0 filler to 4 stop everything. `who`: the caller, or the expert beside him. */
export interface Called { tick: number; text: string; weight: 0 | 1 | 2 | 3 | 4; who: 'call' | 'colour' }
export interface HudFrame {
  /** The tick the picture has reached, whole or part. */
  time: number;
  layout: AussieLayout;
  /** The world window on screen, for the map's box. */
  window: Rect;
  calls: readonly Called[];
  whereIs(man: number): Point | null;
}
