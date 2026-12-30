// src/match/aussie/ground.ts — the oval in metres (docs/specs/aussie-rules-live-match.md §2, §5).
// x runs goal to goal (0 to 100), y across (0 to 76). The boundary is an oval cut off by a
// short straight goal mouth at each end. The sim, the camera, the minimap and a replay all
// ask this file where a ball crossed, so they cannot disagree. Only + − × ÷ and Math.sqrt:
// every browser rounds those the same way, so a seed is the same match on every device.
import type { Vec } from '../core/vec';

export type Side = 'home' | 'away';
export const otherSide = (s: Side): Side => (s === 'home' ? 'away' : 'home');

export const LENGTH = 100;
export const WIDTH = 76;
export const CENTRE: Vec = { x: LENGTH / 2, y: WIDTH / 2 };
/** Each gap between posts, metres: behind, goal, behind. */
export const POST_GAP = 6.4;
export const HALF_GOAL = POST_GAP / 2;
/** Half the straight goal mouth: centre of the goals to an outer post. */
export const HALF_MOUTH = POST_GAP * 1.5;
/** The arc called the 50, drawn at five eighths (§2). */
export const ARC = 31;

/** A distance as players say it: the arc is the 50, so a metre here is said as 1.6. `step`: 1 on the HUD, 5 in a caller's mouth. */
export const saidMetres = (metres: number, step = 1): number => Math.round((metres * 50) / ARC / step) * step;

const B = WIDTH / 2;
/** The oval's long half-axis: chosen so it meets the outer posts exactly. */
const A = LENGTH / 2 / Math.sqrt(1 - (HALF_MOUTH / B) * (HALF_MOUTH / B));

/** +1 when the side kicks toward x = 100. Ends do not change until A2 brings quarters. */
export const attackDir = (side: Side): 1 | -1 => (side === 'home' ? 1 : -1);
/** The middle of the goals a side is kicking at. */
export const goalOf = (side: Side): Vec => ({ x: side === 'home' ? LENGTH : 0, y: CENTRE.y });
/** How far up the ground a point is for a side: 0 its own goal line, 100 the one it attacks. */
export const upfield = (side: Side, p: Vec): number => (side === 'home' ? p.x : LENGTH - p.x);
/** A point written from a side's own goal line, on the ground. */
export const fromOwn = (side: Side, x: number, y: number): Vec => ({ x: side === 'home' ? x : LENGTH - x, y });

function ovalValue(p: Vec, inset: number): number {
  const dx = (p.x - CENTRE.x) / (A - inset);
  const dy = (p.y - CENTRE.y) / (B - inset);
  return dx * dx + dy * dy;
}

/** Inside the boundary, at least `inset` metres from it. */
export function inside(p: Vec, inset = 0): boolean {
  return p.x >= inset && p.x <= LENGTH - inset && ovalValue(p, inset) <= 1;
}

/** The point itself, or the nearest one along the line to the centre that is `inset` metres in. */
export function keepIn(p: Vec, inset = 0): Vec {
  let { x, y } = p;
  const v = ovalValue(p, inset);
  if (v > 1) {
    const k = 1 / Math.sqrt(v);
    x = CENTRE.x + (x - CENTRE.x) * k;
    y = CENTRE.y + (y - CENTRE.y) * k;
  }
  return { x: Math.max(inset, Math.min(LENGTH - inset, x)), y };
}

export type ExitKind = 'goal' | 'behind' | 'boundary';
export interface Exit {
  at: Vec;
  /** How far along the path it crossed, 0 to 1. */
  t: number;
  kind: ExitKind;
  /** Whose score it is (the side attacking that end); null over the boundary. */
  side: Side | null;
}

/**
 * Where a straight path from inside the ground first leaves it, or null when it stays in.
 * Over the goal line it is a goal between the inner posts and a behind out to the outer
 * ones. Hitting an inner post is a behind and an outer post is out (§5.1).
 */
export function exitOf(from: Vec, to: Vec): Exit | null {
  if (inside(to)) return null;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  let best: Exit | null = null;
  const line = dx > 0 ? LENGTH : 0;
  if (dx !== 0) {
    const t = (line - from.x) / dx;
    const y = from.y + dy * t;
    const off = Math.abs(y - CENTRE.y);
    if (t >= 0 && t <= 1 && off < HALF_MOUTH) {
      best = { at: { x: line, y }, t, kind: off < HALF_GOAL ? 'goal' : 'behind', side: dx > 0 ? 'home' : 'away' };
    }
  }
  if (best) return best;
  // The oval: |from + t·d|² = 1 in the oval's own units, taking the way out.
  const ux = (from.x - CENTRE.x) / A;
  const uy = (from.y - CENTRE.y) / B;
  const vx = dx / A;
  const vy = dy / B;
  const a = vx * vx + vy * vy;
  if (a === 0) return null;
  const b = ux * vx + uy * vy;
  const c = ux * ux + uy * uy - 1;
  const t = Math.max(0, Math.min(1, (-b + Math.sqrt(Math.max(0, b * b - a * c))) / a));
  return { at: { x: from.x + dx * t, y: from.y + dy * t }, t, kind: 'boundary', side: null };
}

/** Half the ground's width at `x`: the art and the minimap draw the boundary from this. */
export function halfWidthAt(x: number): number {
  const dx = (x - CENTRE.x) / A;
  return B * Math.sqrt(Math.max(0, 1 - dx * dx));
}
