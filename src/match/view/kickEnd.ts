// The kick can be over on the very snapshot that puts the ball back in
// someone's hands for a restart. Read the ruling there and the spot from
// the incoming flight. Neither alone can tell us how the kick ended.
import { POST_H } from '../../scenes/matchField';
import { FIELD_LENGTH, FIELD_WIDTH, IN_GOAL, MID_Y } from '../core/field';
import type { BallFlightSnap, Snapshot } from '../core/snapshot';
import type { Vec } from '../core/vec';
import { GOALS } from '../league/goals';
import { exitPoint } from '../league/touch';

export type KickEnd =
  | { kind: 'goal'; tick: number; good: boolean }
  | { kind: '40-20' | 'touch' | 'on-full' | 'dead-ball'; tick: number; at: Vec };

/** An on-full kick flies past the paint. The last hop of a rolling kick
 * already ends on it. A grounding or a held-up runner has no crossing. */
function crossing(f: BallFlightSnap): Vec | undefined {
  const at = exitPoint(f.from, f.to)?.at;
  if (at) return at;
  const { x, y } = f.to;
  if (Math.min(Math.abs(y), Math.abs(y - FIELD_WIDTH), Math.abs(x + IN_GOAL), Math.abs(x - FIELD_LENGTH - IN_GOAL)) < 1e-6) return f.to;
  return undefined;
}

export function kickEnd(s: Snapshot, f?: BallFlightSnap): KickEnd | undefined {
  if (!f || f.arrivesTick !== s.tick || !(f.via === 'kick' || f.rebound)) return;
  const { tick } = s;
  for (const e of s.events) {
    if (e.tick !== tick) continue;
    if (e.kind === 'conversion' || e.kind === 'penalty-goal' || e.kind === 'field-goal') {
      if (f.kick && (e.detail === 'good' || e.detail === 'missed')) return { kind: 'goal', tick, good: e.detail === 'good' };
    }
    const kind = e.kind === 'penalty' && e.detail === 'kickoff' ? 'dead-ball' : e.kind;
    if (kind === '40-20' || kind === 'touch' || kind === 'on-full' || kind === 'dead-ball') {
      const at = crossing(f);
      if (at && e.detail !== 'held') return { kind, tick, at };
    }
  }
  return undefined;
}

/** The camera must allow for the full height of the uprights and for
 * the flags behind them. The ball's flight is never an unofficial score. */
export function uprights(right: boolean, world: (point: Vec) => Vec): [Vec, Vec] {
  const x = right ? FIELD_LENGTH : 0;
  return [world({ x, y: MID_Y - GOALS.halfPosts }), world({ x, y: MID_Y + GOALS.halfPosts })];
}

export function goalFrame(right: boolean, world: (point: Vec) => Vec): Vec[] {
  const [a, b] = uprights(right, world);
  return [{ x: (a.x + b.x) / 2, y: (a.y + b.y - POST_H) / 2 },
    { x: a.x + 18, y: a.y - POST_H - 6 }, { x: b.x - 18, y: b.y + 8 }];
}
