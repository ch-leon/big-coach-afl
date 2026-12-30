import type { Body } from '../../core/body';
import { TICK_S } from '../../core/engine';
import { dist, dot, norm, sub } from '../../core/vec';
import { LIVE, runOn } from './knobs';

/** Longer than any run from `live.finishFromM` takes, even from a standing start. */
const MAX_RUN_S = 4;

/**
 * Metres to spare on a straight run at the try line, `toLine` metres off, at
 * `speed`: how far outside tackling reach the best-placed defender still is at
 * the closest he can get. Negative: he can make the tackle. Defenders are given
 * their full pace.
 */
export function finishRoom(carrier: Body, dir: 1 | -1, toLine: number, speed: number, defenders: readonly Body[]): number {
  let room = Infinity;
  for (let t = 0, run = 0; t <= MAX_RUN_S && run < toLine; t += TICK_S) {
    run = Math.min(toLine, runOn(carrier.vel.x * dir, carrier.accel, speed, t));
    const at = { x: carrier.pos.x + dir * run, y: carrier.pos.y };
    for (const d of defenders) {
      const closing = dot(d.vel, norm(sub(at, d.pos)));
      room = Math.min(room, dist(at, d.pos) - LIVE.tackleReach - runOn(closing, d.accel, d.maxSpeed, t));
    }
  }
  return room;
}
