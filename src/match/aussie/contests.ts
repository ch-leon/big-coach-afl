// src/match/aussie/contests.ts — the odds of every contest (spec §5), as pure functions of
// ratings and distances. Nothing here rolls a dice except `draw`, and nothing here moves a body.
//
// The rule for every table (docs/plans/2026-12-three-sport-careers.md, "Contests and
// balance"): start with the spec's rows, move points between them, never below nothing,
// and round once by drawing against the total.
import type { Rng } from '../../utils/rng';
import { AUSSIE } from './knobs';
import { CENTRE, goalOf, type Side } from './ground';
import { dist, type Vec } from '../core/vec';

export type Table<K extends string> = Record<K, number>;
const keysOf = <K extends string>(t: Table<K>): K[] => Object.keys(t) as K[];
const total = <K extends string>(t: Table<K>): number => keysOf(t).reduce((n, k) => n + t[k], 0);

/** The table as shares of 100. A row below nothing, or a table of nothing, is a mistake upstream. */
export function normal<K extends string>(t: Table<K>): Table<K> {
  const sum = total(t);
  if (!(sum > 0) || keysOf(t).some((k) => !(t[k] >= 0))) throw new Error(`Bad contest table: ${JSON.stringify(t)}`);
  const out = { ...t };
  for (const k of keysOf(t)) out[k] = (t[k] / sum) * 100;
  return out;
}

/** Move up to `points` from one row to another, never more than it has. A negative move goes the other way. */
export function transfer<K extends string>(t: Table<K>, from: K, to: K, points: number): Table<K> {
  if (points < 0) return transfer(t, to, from, -points);
  const moved = Math.min(points, t[from]);
  return { ...t, [from]: t[from] - moved, [to]: t[to] + moved };
}

/** Raise (or lower) one row, taking from (or giving back to) the others in proportion to what they hold. */
export function shift<K extends string>(t: Table<K>, key: K, points: number): Table<K> {
  const rest = total(t) - t[key];
  const by = Math.max(-t[key], Math.min(rest, points));
  if (rest <= 0 || by === 0) return { ...t };
  const out = { ...t };
  for (const k of keysOf(t)) out[k] = k === key ? t[k] + by : t[k] - (by * t[k]) / rest;
  return out;
}

export function draw<K extends string>(t: Table<K>, rng: Rng): K {
  const keys = keysOf(t);
  let at = rng.next() * total(t);
  for (const k of keys) {
    if (at < t[k]) return k;
    at -= t[k];
  }
  const live = keys.filter((k) => t[k] > 0);
  return live[live.length - 1]!;
}

const pct = (v: number): number => Math.max(0, Math.min(100, v));
const capped = (v: number, most: number): number => Math.max(-most, Math.min(most, v));

/** §5.1: how often a kick this long goes where it was meant. */
export function kickOnTarget(metres: number, delivery: number, pressured: boolean): number {
  const k = AUSSIE.kick;
  const base = metres < k.shortTo ? k.short : metres < k.mediumTo ? k.medium : k.long;
  return pct(base - (pressured ? k.pressure : 0) + (delivery - AUSSIE.stat.baseline) * k.perDelivery);
}

export function handballReaches(metres: number, handling: number, pressured: boolean): number {
  const h = AUSSIE.handball;
  return pct((metres <= h.freeTo ? h.free : h.guarded) - (pressured ? h.pressure : 0) + (handling - AUSSIE.stat.baseline) * h.perHandling);
}

export type MarkResult = 'attacker' | 'defender' | 'spoil' | 'drop' | 'free';
export interface MarkContest {
  /** Aerial, attacker less defender. */
  edge: number;
  /** Who has the front spot: 1 the attacker, −1 the defender, 0 neither. */
  front?: number;
  /** Who has a run at it, the same way. */
  runUp?: number;
  extraAttackers?: number;
  extraDefenders?: number;
  /** How many times over their marking counts, when everybody knows it is coming to him. */
  tell?: number;
}
/** §5.2. The two competitors trade with each other; bodies in the pack move the attacker's own row. */
export function markTable(c: MarkContest): Table<MarkResult> {
  const m = AUSSIE.mark;
  let t = normal<MarkResult>({ attacker: m.attacker, defender: m.defender, spoil: m.spoil, drop: m.drop, free: m.free });
  t = shift<MarkResult>(t, 'attacker', (c.extraAttackers ?? 0) * m.extraAttacker - (c.extraDefenders ?? 0) * m.extraDefender);
  const by = (c.front ?? 0) * m.front + (c.runUp ?? 0) * m.runUp + capped(c.edge * m.perPoint, m.most) * (c.tell ?? 1);
  return transfer<MarkResult>(t, 'defender', 'attacker', by);
}

export interface Chaser { id: number; metres: number; ground: number; /** Extra points for numbers at the fall of the ball. */ bonus?: number }
/** §5.3 for a pair: the first man's chance, %. */
export function pairChance(a: Chaser, b: Chaser): number {
  const l = AUSSIE.loose;
  return pct(50 + (b.metres - a.metres) * l.perMetre + capped((a.ground - b.ground) * l.perPoint, l.most) + (a.bonus ?? 0) - (b.bonus ?? 0));
}
/** §5.3: each chaser's chance, %, in ID order. Up to three, so the order they are passed in cannot matter. */
export function looseChances(chasers: readonly Chaser[]): { id: number; chance: number }[] {
  const men = [...chasers].sort((a, b) => a.id - b.id);
  if (men.length < 2) return men.map((c) => ({ id: c.id, chance: 100 }));
  const mean = men.map((c) => men.reduce((n, o) => (o === c ? n : n + pairChance(c, o)), 0) / (men.length - 1));
  const sum = mean.reduce((n, v) => n + v, 0);
  return men.map((c, i) => ({ id: c.id, chance: (mean[i]! / sum) * 100 }));
}

/** §5.5: how often the home ruck wins the tap, %. */
export function ruckWins(edge: number): number {
  return 50 + capped(edge * AUSSIE.ruck.perPoint, AUSSIE.ruck.most);
}

export type ShotKind = 'set' | 'run' | 'snap';
/** §5.6: a goal, %. */
export function shotChance(at: Vec, side: Side, kicking: number, kind: ShotKind): number {
  const s = AUSSIE.shot;
  const metres = dist(at, goalOf(side));
  const base = metres < s.closeTo ? s.close : metres < s.nearTo ? s.near : metres < s.farTo ? s.far : s.beyond;
  // 0 straight in front, 1 on the goal line out by the boundary.
  const wide = metres > 0 ? Math.abs(at.y - CENTRE.y) / metres : 0;
  return pct(base - wide * s.angle - (kind === 'run' ? s.onRun : kind === 'snap' ? s.snap : 0) + (kicking - AUSSIE.stat.baseline) * s.perKicking);
}

/** §5.4's first two rows, %: he gets it away before he is wrapped up. */
export function getsItAway(ground: number, pressure: number): number {
  const t = AUSSIE.tackle;
  return pct((t.away / (t.away + t.spill)) * 100 + capped((ground - pressure) * t.perPoint, t.most));
}
