// Kicks are drawn from the launched flight. The contact between two 20 Hz samples
// belongs to the same point on the curve for the oval, the skid and the sound.
import type { BallFlightSnap } from '../core/snapshot';
import { clamp, lerp, type Vec } from '../core/vec';
import { LIFT_PX_PER_M } from './aerialBall';

/** The last hop to finish in (tick - 1, tick]. Each hop lasts at least one tick. */
export function turfContact(flight: BallFlightSnap, tick: number) {
  const hops = flight.grubber ?? flight.rebound;
  const duration = flight.arrivesTick - flight.startedTick;
  if (!hops || duration <= 0 || tick <= flight.startedTick || tick > flight.arrivesTick) return;
  const n = Math.floor((tick - flight.startedTick) * hops.bounces / duration);
  const u = n / hops.bounces;
  const at = flight.startedTick + duration * u;
  if (!n || at <= tick - 1) return;
  return { ...lerp(flight.from, flight.to, u), tick: at, strength: 1 - .7 * u };
}

export interface KickTurn {
  angle: number;
  left: boolean;
  seam: number;
}

/** Keep a punt's nose along the screen tangent while its seam rolls around the long axis.
 * Drop kicks turn over the short axis. An interpolated or sought frame needs no prior spin. */
export function kickTurn(flight: BallFlightSnap, tick: number, from: Vec, to: Vec, reduced: boolean): KickTurn | undefined {
  const kick = flight.kick;
  const duration = flight.arrivesTick - flight.startedTick;
  if (!kick || duration <= 0) return;
  const age = clamp(tick - flight.startedTick, 0, duration);
  const dx = to.x - from.x;
  const left = dx < 0;
  const dir = left ? -1 : 1;
  if (reduced) return { angle: 0, left, seam: 0 };
  // Reach the hands level after a whole number of half turns.
  if (kick.endOverEnd) {
    const turns = Math.max(1, Math.round(duration / 8));
    return { angle: dir * Math.PI * turns * age / duration, left, seam: 0 };
  }
  const rise = 4 * kick.peak * (1 - 2 * age / duration) - flight.fromLift;
  const dy = to.y - from.y - rise * LIFT_PX_PER_M;
  const heading = Math.atan2(dir * dy, Math.abs(dx));
  const free = Math.min(1, age / 3, (duration - age) / 3);
  return { angle: heading * free, left, seam: free === 1 ? Math.floor(age / 2) % 4 : 0 };
}
