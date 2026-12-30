// src/match/aussie/ball.ts — the ball leaving somebody: how high and how long a kick hangs, a spill
// along the grass, and the two small things every part of the play does as it happens (an event said,
// an act begun).
import { TICK_S } from '../core/engine';
import type { Vec } from '../core/vec';
import { AUSSIE } from './knobs';
import { ticks } from './jobs';
import type { ActKind, AussieEvent, EventKind } from './snapshot';
import type { AussieState, Ball, Man } from './state';

export type Flight = Extract<Ball, { kind: 'flight' }>;

export const roll = (st: AussieState, percent: number): boolean => st.rng.next() * 100 < percent;
/** A direction without trig: every side of the square is as likely, near enough even. */
export function anyWay(st: AussieState): Vec {
  for (;;) {
    const x = st.rng.next() * 2 - 1;
    const y = st.rng.next() * 2 - 1;
    const n = x * x + y * y;
    if (n > 0.05 && n <= 1) return { x: x / Math.sqrt(n), y: y / Math.sqrt(n) };
  }
}
export const between = (st: AussieState, least: number, most: number): number => least + (most - least) * st.rng.next();

export function say(st: AussieState, kind: EventKind, man: Man | null, at: Vec, more: Partial<AussieEvent> = {}): void {
  st.events.push({ kind, tick: st.tick, side: man?.side ?? null, man: man?.id ?? null, other: null, at: { ...at }, ...more });
}

/** Ticks a man is still in it after the moment itself, when nobody says. */
const AFTER: Partial<Record<ActKind, number>> = { grab: 14, ridden: 16, mark: 9, spoil: 11, fly: 9, drop: 10, ruck: 10, kick: 9, snap: 9, gather: 6, receive: 5, chest: 6, handball: 7 };
/** He starts something whose moment is on tick `hit`. */
export function act(st: AussieState, m: Man, kind: ActKind, hit = st.tick, o: { until?: number; with?: number | null } = {}): void {
  m.act = { kind, from: st.tick, hit, until: o.until ?? hit + (AFTER[kind] ?? 10), with: o.with ?? null };
}

/** Seconds a ball kicked this high is in the air. */
const hang = (peak: number): number => 2 * Math.sqrt((2 * peak) / 9.81);
export function kickShape(metres: number): { peak: number; ticks: number } {
  const k = AUSSIE.kick;
  const peak = metres < k.shortTo ? k.peakShort : metres < k.mediumTo ? k.peakMedium : k.peakLong;
  return { peak, ticks: ticks(Math.max(metres / k.speed, hang(peak))) };
}

export function launch(st: AussieState, f: Omit<Flight, 'kind' | 't0' | 'from'> & { from: Vec }): void {
  st.ball = { kind: 'flight', t0: st.tick, ...f, from: { ...f.from }, to: { ...f.to } };
  st.carry = null;
  st.contest = null;
}

/** It goes along the grass from `from`, off somebody's hands at `lift0` or up off the turf. */
export function roam(st: AussieState, from: Vec, to: Vec, seconds: number, peak: number, lift0: number): void {
  const metres = Math.sqrt((to.x - from.x) * (to.x - from.x) + (to.y - from.y) * (to.y - from.y));
  launch(st, { what: 'spill', from, to, ticks: ticks(seconds), peak, lift0, lift1: 0, by: null, side: null, target: null, onTarget: false, metres, result: null });
}
/** The ball comes out along the ground. */
export function spill(st: AussieState, from: Vec, metres: number): void {
  const w = anyWay(st);
  const by = Math.max(1, metres * (0.5 + 0.5 * st.rng.next()));
  roam(st, from, { x: from.x + w.x * by, y: from.y + w.y * by }, 0.35 + by * 0.07, 0.9, 1);
}

/** Where a kick to him should come down: on his line, as far as he runs while it hangs. */
export const secondsOf = (metres: number): number => kickShape(metres).ticks * TICK_S;
