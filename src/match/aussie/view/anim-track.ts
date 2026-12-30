// src/match/aussie/view/anim-track.ts — what is kept about a man from tick to tick that a snapshot cannot
// say alone: how far he has run (his stride goes by distance drawn, never by time), what gait that is,
// which way he was turned, how the ball he is after is coming, and that he is on the ground and has to get
// up. Stepped once a tick by the stage; anim.ts reads it, with the time on screen, and never writes it.
import { TICK_S } from '../../core/engine';
import { add, dist, dot, len, norm, scale, sub, type Vec } from '../../core/vec';
import { CENTRE, LENGTH } from '../ground';
import { ballPlace, type Act, type ActKind, type AussieSnapshot, type BallView, type ManView } from '../snapshot';
import { FRAMES, type FootAnim, type View } from './art/footballer/picture';
import { PX_PER_LOOP } from './art/footballer/strides';
import type { Facing } from './contracts';
import { faceToward, hash, hashName, sameFacing, squareTo, turnBy } from './look';
import { toField, toWorld } from './project';

/** Paces (m/s), distances (metres) and timings (ticks unless they say otherwise). They move the picture only. */
export const ANIM = {
  /** Faster than the first of each he moves up a gait, slower than the second he comes back down: walking, jogging, running. */
  walk: [0.5, 0.28],
  jog: [2.5, 2],
  run: [4.4, 3.6],
  /** How much of the gap to his real pace his shown pace closes each tick: one tick's stumble is not a stop. */
  paceEase: 0.45,
  /** Loops a second a sprinter never drops under or goes over: straight up the screen he covers few pixels. */
  cadence: [1.3, 2.9],
  /** Being hung on to he goes nowhere much, at no fewer loops a second than this. */
  tug: 1.3,
  /** Which way he is going is eased by this much a tick below a run, and he looks a new way no sooner than this many ticks after the last, nor for less than this, m/s. */
  wayEase: 0.22, settle: 9, drift: 0.95,
  /** Frames a second of the loops that stand still. */
  breathe: 2.4, ready: 3.2, sight: 2.4, arms: 5, party: 9, shove: 8,
  /** He goes back facing the ball, not running, when it is this far behind the way he is going (a cosine), and turns when it no longer is. */
  back: [-0.5, -0.15],
  /** How near a ball on the grass he starts to bend, is down, and has his hands on it. */
  bend: [2.1, 1.6, 1.15],
  /** Hands reach for a ball this many ticks out, however long he has been running for it. */
  hands: 4,
  /** A man with this much room, whose side has it this near, puts a hand up for it. */
  call: { room: 7, near: 32, every: 26 },
} as const;

/** World px of ground one time round a stride covers in a view, so a planted boot stays where it was put; 0 for what doesn't go by distance. */
export const loopPx = (anim: FootAnim, view: View): number => (PX_PER_LOOP as Partial<Record<FootAnim, Readonly<Record<View, number>>>>)[anim]?.[view] ?? 0;

export type Gait = 0 | 1 | 2 | 3;
/** What is kept about a man from tick to tick. */
export interface Track {
  /** What the sim has him in the middle of, or null. */
  act: Act | null;
  /** Eased pace, m/s, and the gait it puts him in: standing, walking, jogging, running. */
  pace: number;
  gait: Gait;
  /** Times round his stride, all match: whole and part. */
  beat: number;
  facing: Facing;
  /** The way he has been going lately, m/s: what a man in no hurry is turned by. */
  way: Vec;
  /** The tick he last changed gait. */
  stood: number;
  /** The tick he last turned. */
  turned: number;
  /** Still coming down from something that stopped being shown: how high, and since when. */
  drop: { from: number; at: number } | null;
  /** The way he wanted to be turned last tick, and what he was seen doing: one tick's twitch turns nobody. */
  wish: Facing;
  shown: FootAnim | null;
  /** Going backwards with his eyes on the ball. */
  back: boolean;
  /** Hand up for it. */
  calling: boolean;
  /** The way the ball he went up for came from, on the grass. */
  sky: Vec;
  /** It was coming over his shoulder, and he flat out, when he went for it. */
  over: boolean;
  /** What he was doing about the goal, until they go back for the bounce. */
  glad: Act | null;
  /** Beaten, and walking off out of the other lot's way: which way, metres this tick. */
  trudge: Vec | null;
  /** At a ruck: he gets there, or he is beaten to it. Nothing shows it until he is on his way up. */
  won: -1 | 0 | 1;
  /** On the ground, or about to be, and when he gets off it. */
  fall: Fall | null;
  /** The tick the ball reached his hands in the picture. */
  got: number;
  /** How the last ball to him was taken. */
  hands: 'high' | 'chest' | 'low';
  /** Where he is drawn, metres, and how far that is from where the sim has him. */
  at: Vec;
  nudge: Vec;
}

/** What everybody can see on this tick, worked out once. */
export interface Reads {
  /** The ball, on the grass. */
  ball: Vec;
  /** The nearest opponent to the man running with it, close enough to be reaching for him, or -1. */
  hunter: number;
  /** The nearest man of each side to a ball lying there. */
  benders: readonly number[];
}

/** Ticks it takes to get off the grass. */
export const GET_UP = 8;
/** The man who made the tackle is up first: this much of the time the other one is out of it. */
const UP_FIRST = 0.7;
/** On his way to the ground: how, the tick his knees reach it, and the tick he starts to get up. */
export interface Fall { how: 'tackled' | 'tackler' | 'slid' | 'lunge'; hit: number; up: number }

/** Has he gone down, or is he still down from before? */
export function newlyDown(s: AussieSnapshot, m: ManView, was: Pick<Track, 'fall'>): Fall | null {
  const act = m.act;
  if (act?.kind === 'lunge') return { how: 'lunge', hit: act.hit, up: Math.max(act.hit + 5, act.until - GET_UP) };
  if (act?.kind === 'tackled') return { how: 'tackled', hit: act.hit, up: act.until - GET_UP };
  if (act?.kind === 'tackle' && act.with !== null) {
    const o = s.men[act.with]!.act;
    if (o && (o.kind === 'tackled' || o.kind === 'held') && o.with === m.id) {
      if (o.kind === 'held') return { how: 'slid', hit: o.hit, up: o.hit + 2 };
      return { how: 'tackler', hit: o.hit, up: o.hit + Math.round((o.until - o.hit) * UP_FIRST) - GET_UP };
    }
  }
  return was.fall && s.tick < was.fall.up + GET_UP ? was.fall : null;
}

/** What is going on, for everybody. `snap` is the snapshot the picture's state comes from. */
export interface AnimContext {
  snap: AussieSnapshot;
  reads: Reads;
  /** The tick on screen, with its fraction. */
  time: number;
  /** Who has the ball in the picture, or -1; and the tick it gets there, when it is still on its way over. */
  holder: number;
  due: number;
  men: readonly Track[];
}

export interface AnimPick {
  anim: FootAnim;
  frame: number;
  ball: boolean;
  /** World px off the grass. */
  up: number;
  /** Which way he looks: a direction on the grass; null keeps him as he was. */
  face: Vec | null;
  reach?: 'high' | 'chest' | 'low';
  push?: -1 | 0 | 1;
  manner?: 0 | 1 | 2;
  flat?: true;
}
/** Puts a pick together: he looks the way he is going, on the grass, with the ball if it is his. */
export type Show = (anim: FootAnim, frame: number, face?: Vec | null, more?: Partial<AnimPick>) => AnimPick;
/** Everything one man's part of the picture is chosen from. */
export interface Part {
  m: ManView;
  t: Track;
  ctx: AnimContext;
  has: boolean;
  show: Show;
  /** A loop that goes by the clock, each man at his own point in it. */
  timed(anim: FootAnim, fps: number): number;
  /** A loop that goes by the ground he covers. */
  stride(anim: FootAnim): number;
  /** On his own feet: going somewhere, or standing about. */
  travel(): AnimPick;
}

/** He comes round at once for these; for the rest he turns on his own feet. */
const SQUARE: ReadonlySet<FootAnim> = new Set<FootAnim>(['dropPunt', 'snap', 'handball', 'receive', 'chestMark', 'overheadMark', 'specky', 'ridden', 'fly', 'spoil', 'ruck', 'bodyUp', 'tackle', 'dragging', 'tackled', 'bringDown', 'pump']);
/** Whatever way he was turned as it began, he stays. */
export const LOCKED: ReadonlySet<FootAnim> = new Set<FootAnim>(['fumble', 'tackled', 'bringDown', 'down', 'getUp', 'land']);

/** The ball is his from the tick these have their moment. */
export const TAKES: ReadonlySet<ActKind> = new Set<ActKind>(['mark', 'chest', 'grab', 'receive', 'gather']);

export const loop = (anim: FootAnim, f: number): number => ((Math.floor(f) % FRAMES[anim]) + FRAMES[anim]) % FRAMES[anim];
export const goalFor = (s: AussieSnapshot, m: ManView): Vec => ({ x: s.attack[m.side] > 0 ? LENGTH : 0, y: CENTRE.y });
const live = (s: AussieSnapshot): boolean => s.phase === 'play' || s.phase === 'bounce';
type Air = Extract<BallView, { kind: 'air' }>;
/** A kick or a shot in the air, to be watched and run under. */
export const highBall = (b: BallView): Air | null => (b.kind === 'air' && (b.what === 'kick' || b.what === 'shot') ? b : null);

/** Where hands meet a ball that is given to him: most at the chest, some down at the shins, and always the same for the same ball. */
export function reachFor(b: BallView): 'high' | 'chest' | 'low' {
  if (b.kind !== 'air') return 'chest';
  // A kick he only just gets to is a half volley, down by his boots.
  if (b.what !== 'handball') return b.z1 < 0.8 && b.what === 'kick' ? 'low' : 'chest';
  const r = hash(b.t0, b.by ?? 0) % 12;
  return r < 2 ? 'high' : r < 10 ? 'chest' : 'low';
}

export function readsOf(s: AussieSnapshot): Reads {
  const ball = ballPlace(s.ball, s.tick, s.men).at;
  let hunter = -1;
  const benders: number[] = [];
  if (s.phase === 'play' && s.ball.kind === 'held') {
    const c = s.men[s.ball.by]!;
    // Nobody lays a hand on a man who has marked it, and he is the one standing still.
    let near = c.speed > 1.8 && !c.act?.kind.startsWith('set') ? 2.6 : 0;
    for (const m of s.men) {
      if (m.side === c.side || m.act !== null) continue;
      const d = dist(m.at, c.at);
      if (d < near && dot(m.heading, sub(c.at, m.at)) > 0) [near, hunter] = [d, m.id];
    }
  } else if (s.phase === 'play' && (s.ball.kind === 'loose' || (s.ball.kind === 'air' && s.ball.what === 'spill' && s.ball.t0 + s.ball.ticks - s.tick < 3))) {
    for (const side of ['home', 'away'] as const) {
      let near: number = ANIM.bend[0];
      let who = -1;
      for (const m of s.men) {
        if (m.side !== side || (m.act !== null && m.act.kind !== 'gather')) continue;
        const d = dist(m.at, ball);
        if (d < near) [near, who] = [d, m.id];
      }
      if (who >= 0) benders.push(who);
    }
  }
  return { ball, hunter, benders };
}

const gaitFor = (pace: number, was: Gait): Gait => {
  const over = (band: readonly [number, number], g: Gait): boolean => pace > band[0] || (was >= g && pace > band[1]);
  return over(ANIM.run, 3) ? 3 : over(ANIM.jog, 2) ? 2 : over(ANIM.walk, 1) ? 1 : 0;
};

export function newTrack(s: AussieSnapshot, m: ManView): Track {
  const facing = faceToward(m.heading, { view: 'front', left: s.attack[m.side] < 0 });
  const t: Track = {
    act: m.act, pace: m.speed, gait: gaitFor(m.speed, 0), beat: (hash(m.id) % 24) / 24, facing, wish: facing, shown: null, way: scale(m.heading, m.speed), turned: -Infinity, stood: -Infinity, drop: null, back: false, calling: false,
    sky: m.heading, over: false, glad: null, trudge: null, won: 0, fall: null, got: -Infinity, hands: 'chest', at: { ...m.at }, nudge: { x: 0, y: 0 },
  };
  t.fall = newlyDown(s, m, t);
  noteBall(t, s, m);
  return t;
}

/**
 * From one ruck to the other as they are drawn, a direction on the grass: side by side as we see them,
 * now level and now one a little nearer to us, each on the side he defends.
 */
export function ruckWay(s: AussieSnapshot, m: ManView, hit: number): Vec {
  const down = [0, 0.45, -0.45][hash(hit, 7) % 3]!;
  const d = toField(1, down);
  return scale(norm(d), s.attack[m.side]);
}
/** Which of the three ways of going up is his; two of a kind and the visitor has to think of something else. */
export function ruckManner(s: AussieSnapshot, m: ManView, other: number | null): 0 | 1 | 2 {
  const own = (x: ManView): number => hashName(x.name) % 3;
  const o = other === null ? null : s.men[other]!;
  return ((own(m) + (o && o.id < m.id && own(o) === own(m) ? 1 : 0)) % 3) as 0 | 1 | 2;
}

/** Remember how the ball he is going for is coming. */
function noteBall(t: Track, s: AussieSnapshot, m: ManView): void {
  const b = s.ball;
  if (m.act?.kind !== 'ruck') t.won = 0;
  else if (s.contest?.kind === 'ruck') t.won = s.contest.stageOnly.winner === m.id ? 1 : s.contest.stageOnly.loser === m.id ? -1 : 0;
  if (b.kind !== 'air' || !m.act || b.t0 + b.ticks !== m.act.hit) return;
  t.hands = reachFor(b);
  // The two rucks look at each other.
  const from = m.act.kind === 'ruck' && m.act.with !== null ? ruckWay(s, m, m.act.hit) : sub(b.from, b.to);
  if (dot(from, from) > 0.01) t.sky = norm(from);
}

/** Carry a man's track on to this tick's snapshot: everything but where he is drawn and which way he is turned (`settle`, once he has been placed). */
export function follow(was: Track, s: AussieSnapshot, m: ManView, reads: Reads): Track {
  const t: Track = { ...was, act: m.act };
  t.pace = was.pace + (m.speed - was.pace) * ANIM.paceEase;
  t.gait = gaitFor(t.pace, was.gait);
  if (t.gait !== was.gait) t.stood = s.tick;
  t.way = add(scale(was.way, 1 - ANIM.wayEase), scale(m.heading, m.speed * ANIM.wayEase));
  t.fall = newlyDown(s, m, was);
  t.glad = m.act?.kind === 'cheer' || m.act?.kind === 'mob' ? m.act : s.phase === 'dead' && s.reason === 'goal' ? was.glad : null;
  if (m.act?.kind !== 'gutted') t.trudge = null;
  noteBall(t, s, m);
  if (m.act && m.act.hit !== was.act?.hit) t.over = t.gait === 3 && dot(m.heading, t.sky) < -0.3;
  if (s.ball.kind === 'held' && s.ball.by === m.id && m.act?.hit === s.tick && TAKES.has(m.act.kind)) t.got = s.tick;
  const eyes = norm(sub(reads.ball, m.at));
  const back = dot(norm(t.way), eyes) < ANIM.back[was.back ? 1 : 0] && dist(reads.ball, m.at) > 3;
  t.back = s.phase === 'play' && !m.leading && t.gait > 0 && t.gait < 3 && (len(t.way) > ANIM.drift ? back : was.back);
  t.calling = calls(s, m, t);
  return t;
}

/** On his own, near enough, and his side has it: hand up. Now and then, by the clock and who he is. */
function calls(s: AussieSnapshot, m: ManView, t: Track): boolean {
  // With a shot being lined up the only arms in the air belong to the man on the mark.
  if (s.phase !== 'play' || s.shot || s.ball.kind !== 'held' || s.ball.by === m.id || m.act || t.gait > 1) return false;
  const c = s.men[s.ball.by]!;
  if (c.side !== m.side || dist(c.at, m.at) > ANIM.call.near || hash(m.id, Math.floor(s.tick / ANIM.call.every)) % 2) return false;
  return s.men.every((o) => o.side === m.side || dist(o.at, m.at) > ANIM.call.room);
}

/** Once he has been placed: how far that took him round his stride, and which way it leaves him turned. */
export function settle(t: Track, was: Track, pick: AnimPick, tick: number): void {
  const px = loopPx(pick.anim, t.facing.view);
  if (px) t.beat = was.beat + strideOf(pick.anim, t.gait, pixels(was.at, t.at), px);
  t.shown = pick.anim;
  if (!pick.face) return;
  const to = faceToward(pick.face, was.facing);
  t.wish = to;
  const square = SQUARE.has(pick.anim);
  if (square && was.shown !== pick.anim) t.facing = squareTo(pick.face);
  else if (sameFacing(to, was.wish) && (square || t.gait === 3 || tick - was.turned >= ANIM.settle)) t.facing = turnBy(was.facing, to, t.gait === 3 || square ? 2 : 1);
  // Half way round he keeps going; it is starting again he waits for.
  if (!sameFacing(t.facing, was.facing) && sameFacing(t.facing, to)) t.turned = tick;
}
const pixels = (a: Vec, b: Vec): number => {
  const [p, q] = [toWorld(a.x, a.y), toWorld(b.x, b.y)];
  return Math.hypot(p.x - q.x, p.y - q.y);
};
export function strideOf(anim: FootAnim, gait: Gait, px: number, loopPx: number): number {
  const by = px / loopPx;
  if (anim === 'dragged' || anim === 'dragging') return Math.max(ANIM.tug * TICK_S, by);
  if (gait < 3 || px < 1.5) return by;
  return Math.max(ANIM.cadence[0] * TICK_S, Math.min(ANIM.cadence[1] * TICK_S, by));
}

/** Running with the flight of a kick, or away from where it is coming, to get to where it lands. */
export function overShoulder(m: ManView, s: AussieSnapshot): boolean {
  const b = highBall(s.ball);
  if (!b || !live(s)) return false;
  const to = sub(b.to, m.at);
  return dot(m.heading, sub(b.from, m.at)) < 0 && (dist(b.to, m.at) < 2 || dot(m.heading, norm(to)) > 0.4) && dist(b.to, m.at) < 24;
}
