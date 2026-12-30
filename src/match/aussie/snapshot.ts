// src/match/aussie/snapshot.ts — the picture the sim hands out each tick, and the only thing the
// view, the words, the sound and the HUD know about a match. Plain data: no bodies, no dice, no
// reasons. The lead owns this file; everybody else asks for a change.
//
// Three rules keep the picture honest.
//  1. An act says when its moment is (`hit`): boot on ball, hands on ball, fist on ball, arms round
//     him. The stage lines the drawing up on it, so nothing is drawn after it has happened.
//  2. A contest is settled a little before the ball comes down, so men can leave the ground in time.
//     What was settled is under `stageOnly`. Words, sound, HUD and camera may not read it: they hear
//     about it from the event, which comes when the ball arrives.
//  3. The attack direction is read from `attack`, never from the side.
import type { Vec } from '../core/vec';
import type { Side } from './ground';
import type { Position } from './sheets';

export type ActKind =
  // Getting rid of it. `hit`: it leaves the boot or the fist.
  | 'kick' | 'snap' | 'handball'
  // A set shot: walking back, looking at the goals, running in. The kick itself is `kick`.
  | 'set-walk' | 'set-sight' | 'set-run'
  // The air. `hit`: the ball meets hands (or a fist, or for the men who miss out, where it would have).
  | 'mark' | 'chest' | 'grab' | 'ridden' | 'fly' | 'spoil' | 'drop' | 'ruck'
  // The ground. `hit`: hands on ball.
  | 'gather' | 'receive' | 'bounce'
  // Contact. `hit` for a tackler: arms round him, a few ticks after `from`, so he can throw them out in time. For the man tackled: he goes down, or the ball gets away.
  | 'tackle' | 'held' | 'tackled'
  // Standing the mark, and what a goal does to people.
  | 'on-mark' | 'cheer' | 'mob' | 'gutted'
  // A tackle that got nothing. `hit`: he goes through where the man was. He is out of it until `until`; the other man runs on.
  | 'lunge';

export interface Act {
  kind: ActKind;
  /** Ticks: he starts, the moment itself, and when he is his own man again. */
  from: number;
  hit: number;
  until: number;
  /** The other man in it: under the ride, over the ball, being tackled, being mobbed. */
  with: number | null;
}

export interface ManView {
  /** His index in `men`. Never changes, and says nothing about his side. */
  id: number;
  side: Side;
  /** His place on the team sheet. */
  place: number;
  num: number;
  name: string;
  cm: number;
  pos: Position;
  /** His spot on the magnet board. */
  spot: number;
  /** The man he is standing. */
  opponent: number;
  at: Vec;
  heading: Vec;
  /** m/s. */
  speed: number;
  /** null: on his own feet, and what he looks like follows from how fast he is going. */
  act: Act | null;
  /** Running at the kicker, calling for it. */
  leading: boolean;
  /** 0 to 100. 100 until legs arrive (A4). */
  energy: number;
  tired: 0 | 1;
}

export type FlightKind = 'kick' | 'shot' | 'handball' | 'tap' | 'bounce' | 'spill' | 'throw-in';
/** Heights are metres above the grass. */
export type BallView =
  | { kind: 'held'; by: number }
  /** Lying there, or in an umpire's hands before a bounce. */
  | { kind: 'loose'; at: Vec }
  | {
      kind: 'air';
      what: FlightKind;
      from: Vec; to: Vec; z0: number; z1: number; peak: number; t0: number; ticks: number;
      /** Bouncing along the grass: how many hops, each lower than the last. 0 for anything in the air. */
      hops: number;
      by: number | null; side: Side | null; target: number | null;
      /** It crosses the line before it comes down: where, how far along the flight (0 to 1) and what that is worth. */
      leaves: { at: Vec; k: number; kind: 'goal' | 'behind' | 'boundary' } | null;
    };

export interface ContestView {
  kind: 'mark' | 'ruck';
  /** Where and when it comes down. */
  at: Vec;
  lands: number;
  /** Everybody going up for it. */
  men: number[];
  /** Settled already, for the men drawing it and nobody else. */
  stageOnly: { outcome: 'mark' | 'gather' | 'spoil' | 'drop' | 'tap'; winner: number | null; loser: number | null; grab: boolean };
}

/** `free`: out on the full, and the other side has it on the line. `ball-up` and `interval` arrive with whole matches (A2). */
export type PhaseKind = 'set-up' | 'bounce' | 'throw-in' | 'ball-up' | 'kick-in' | 'play' | 'dead' | 'interval' | 'over' | 'free';
/** `time`: the siren has gone and that was the match. */
export type DeadReason = 'goal' | 'behind' | 'out' | 'time';
export interface Line { goals: number; behinds: number }
export const points = (s: Line): number => s.goals * 6 + s.behinds;

/** Lining one up. Null again once it has left the boot. */
export interface ShotView {
  by: number;
  /** Where he took the mark, and where he kicks it from. */
  mark: Vec;
  from: Vec;
  metres: number;
  /** % a goal. */
  chance: number;
  start: number;
  leaves: number;
}

/** How it starts again, from the whistle on: who is wanted where before the ball gets there. */
export type RestartView =
  /** Bounced in the middle. */
  | { kind: 'bounce' }
  /** Thrown from `from` on the line, to come down at `at` between these two. */
  | { kind: 'throw-in'; from: Vec; at: Vec; rucks: readonly [number, number] }
  /** `by` has it at `at`: from his goal square after a behind, or on the line when it was kicked out on the full. */
  | { kind: 'kick-in' | 'free'; by: number; at: Vec };

/**
 * The end of a match is two events. `time`: the siren has gone but somebody still has his kick, or it is
 * in the air. `end`: that is the match, with the score. Most matches have only `end`, on the siren itself.
 * The men go on for a few seconds after it (`dead`, for `time`) before `finished`.
 *
 * `clearance` comes with the kick, the handball or the run that first gets it clear of a bounce or a
 * throw-in, just before that event on the same tick. `free` is a man given it on the line; `other` kicked it there.
 */
/** What the coach is asking his whole side for. One at a time, from the moment he asks (spec §7). */
export type CallKind = 'long' | 'slow' | 'extra';
/** The one a side is playing to now. */
export interface CallView {
  kind: CallKind;
  /** The tick he asked for it. */
  since: number;
  /** `long`: kicks into the 50 still to go to the key forwards, 3 down to 1. Null for the others: they stay on until he drops them. */
  left: number | null;
  /** `extra`: the small forward who has gone behind the ball, by ManView id. */
  man: number | null;
}

export type EventKind =
  | 'passage' | 'bounce' | 'tap' | 'clearance' | 'gather' | 'kick' | 'handball' | 'run-bounce' | 'mark' | 'spoil' | 'drop' | 'tackle'
  | 'rebound' | 'set-shot' | 'shot' | 'goal' | 'behind' | 'out' | 'time' | 'swap' | 'end'
  | 'quarter-start' | 'quarter-end' | 'throw-in' | 'ball-up' | 'kick-in' | 'free'
  // A call starts, and is over: `side`, `call`, `why` for the end of it, and `man` when it is about one.
  | 'call' | 'call-off';
export interface AussieEvent {
  kind: EventKind;
  tick: number;
  side: Side | null;
  /** The man it happened to, then the other one. */
  man: number | null;
  other: number | null;
  at: Vec;
  metres?: number;
  /** % a goal, on `set-shot` and `shot`. */
  chance?: number;
  contested?: boolean;
  /** Taken from behind with a run-up. */
  grab?: boolean;
  intercept?: boolean;
  /** A kick across the ground. */
  across?: boolean;
  short?: boolean;
  inside50?: boolean;
  /** tackle: he got the ball away. tap: it went to hand. */
  away?: boolean;
  /** shot: from a mark, on the run, or a snap with a man on him. */
  how?: 'set' | 'run' | 'snap';
  /** behind: it hit the post on the way. */
  post?: boolean;
  /** mark: he had led for it. */
  led?: boolean;
  /** out: on the full, so it is the other side's ball. */
  full?: boolean;
  /** The board spot a kick was meant for. */
  toSpot?: number;
  /** The two spots of a swap. */
  spots?: readonly [number, number];
  /** call, call-off: which one. */
  call?: CallKind;
  /** call-off: the three entries are done, the coach dropped it, he asked for another one, or the siren. */
  why?: 'done' | 'dropped' | 'changed' | 'siren';
  /** goal, behind, end: the score after it. */
  score?: Record<Side, Line>;
}

export interface AussieSnapshot {
  tick: number;
  events: readonly AussieEvent[];
  phase: PhaseKind;
  phaseAt: number;
  /** Why it is dead. */
  reason: DeadReason | null;
  /** Which passage of how many; null in a match with a clock. */
  passage: { n: number; of: number } | null;
  /** To the siren. `left`: seconds, stopped from a goal to the next bounce. The lab match is one long quarter, so `quarters` is 1 and there is no quarter to name. */
  clock: { quarter: number; quarters: number; left: number; running: boolean } | null;
  men: ManView[];
  ball: BallView;
  contest: ContestView | null;
  shot: ShotView | null;
  /** How it starts again; null in play. */
  restart?: RestartView | null;
  /** Who last had it under control; null at a bounce. */
  possession: Side | null;
  /** Which way each side is kicking. */
  attack: Record<Side, 1 | -1>;
  score: Record<Side, Line>;
  /** The swap waiting for the next stoppage, as team sheet places. */
  pending: Record<Side, readonly [number, number] | null>;
  /** What each side has been asked for; null when it is playing its own game. Always there from the sim. */
  calls?: Record<Side, CallView | null>;
  finished: boolean;
}

/** How high it is `k` of the way along: an arc, or hops that die away. */
function height(b: Extract<BallView, { kind: 'air' }>, k: number): number {
  if (b.hops <= 0) return b.z0 + (b.z1 - b.z0) * k + 4 * b.peak * k * (1 - k);
  // Down from where it started in the first part of the way, then a hop to each part after.
  const u = k * (b.hops + 0.5);
  if (u < 0.5) return b.z0 + (0 - b.z0) * (u * 2) * (u * 2) + b.peak * 2 * u * (1 - 2 * u);
  const n = Math.floor(u - 0.5);
  const f = u - 0.5 - n;
  return ((4 * b.peak) / ((n + 1) * (n + 1) + 0.6)) * f * (1 - f);
}

/** Where the ball is at `tick` (whole or part), and how high. */
export function ballPlace(b: BallView, tick: number, men: readonly { at: Vec; heading: Vec }[]): { at: Vec; z: number } {
  switch (b.kind) {
    case 'held': {
      const m = men[b.by]!;
      return { at: { x: m.at.x + m.heading.x * 0.25, y: m.at.y + m.heading.y * 0.25 }, z: 1 };
    }
    case 'loose':
      return { at: b.at, z: 0 };
    case 'air': {
      const k = Math.max(0, Math.min(b.leaves?.k ?? 1, (tick - b.t0) / b.ticks));
      return { at: { x: b.from.x + (b.to.x - b.from.x) * k, y: b.from.y + (b.to.y - b.from.y) * k }, z: height(b, k) };
    }
  }
}

/** Where a kick or a shot is going, as far as anybody watching could tell: the drop, or where it crosses the line. */
export const goingTo = (s: Pick<AussieSnapshot, 'ball'>): Vec | null =>
  s.ball.kind === 'air' && (s.ball.what === 'kick' || s.ball.what === 'shot') ? (s.ball.leaves?.at ?? s.ball.to) : null;
