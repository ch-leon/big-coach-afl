import { noise2 } from '../art/pixel';
import type { CrowdPose } from '../art/match/crowd';
import { RING, TIER_D, type CrowdSeat } from '../art/match/stadium';
import { FIELD_LONG, FIELD_WIDE, fieldToGrid } from './matchField';
import { toFieldPt } from '../match/core/field';
import type { Side } from '../match/core/snapshot';
import type { Chase } from '../match/view/chase';

/** Project once per crowd update, in the stand's own grid. */
export function frontRow(chase: Chase) {
  const { fx, fy } = toFieldPt(chase.carrier);
  const { gx, gy } = fieldToGrid(fx, fy);
  return { gx, gy, dir: chase.dir, side: chase.carrier.side, age: chase.age };
}

/** Only the first two rows along the run. At the scoring end the band
 * curls around the corner. Hands stay down until the decision. */
export function watchChase(row: ReturnType<typeof frontRow>, seat: CrowdSeat, side: Side | null, pose: CrowdPose): CrowdPose {
  if (pose !== 0 && pose !== 1) return pose;
  const { gx, gy, r } = seat;
  const depth = Math.max(-gy, gy - FIELD_WIDE);
  const along = (gx - row.gx) * row.dir;
  const sideline = depth >= RING && depth < RING + TIER_D * 2;
  if (sideline) {
    if (along < -1 || along > 5 || Math.abs(gy - row.gy) > FIELD_WIDE * .78) return pose;
  } else {
    const end = row.dir === 1 ? gx - FIELD_LONG : -gx;
    if (end < RING || end > RING + TIER_D * 2 || along > 9 || Math.abs(gy - row.gy) > 3.8) return pose;
  }
  // The shirt colour already uses r. Draw a separate stable value so a
  // neutral can still stand and a local can stay in his seat.
  const id = Math.floor(r * 1e6);
  if (noise2(id, 13, 29) > (side === row.side ? .85 : side ? .48 : .35)) return pose;
  const delay = Math.floor(noise2(id, 14, 29) * 6);
  if (row.age < delay) return pose;
  return row.age < delay + 5 || along > (sideline ? 3.4 : 7) ? 6 : 8;
}
