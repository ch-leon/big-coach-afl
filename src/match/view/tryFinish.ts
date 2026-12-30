import { FIELD_LENGTH, FIELD_WIDTH, MID_X, MID_Y } from '../core/field';
import type { PlayerSnap } from '../core/snapshot';
import { inBonusZone, postsFor } from '../league/goals';

export type TryFinish = 'nearCorner' | 'farCorner' | 'posts';

/** A visual reach within six metres of a flag. The centre finish uses
 * the exact bonus-zone boundary. Neither test awards points. */
export function finishAt(player: PlayerSnap): TryFinish | undefined {
  const dir = player.x < MID_X ? -1 : 1;
  if (inBonusZone(player, postsFor(dir, FIELD_LENGTH, MID_Y), dir)) return 'posts';
  if (player.y <= 6) return 'farCorner';
  if (player.y >= FIELD_WIDTH - 6) return 'nearCorner';
  return undefined;
}
