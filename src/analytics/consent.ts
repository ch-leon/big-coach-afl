// src/analytics/consent.ts — the player's own answer to "share play stats?" (#455).
//
// Nothing is sent until they say yes: no answer and no both mean off (config.ts's guard).
// It belongs to the device, not a career, so it is never in a save or an export.

import { browserStorage } from '../core/storage/local';
import { SHARE_STATS_KEY } from '../core/storageKeys';

export type ShareChoice = 'yes' | 'no';

// A failed write may leave an old choice behind. Never keep a local yes that
// can outlive withdrawal in another tab. A new successful choice clears this.
let writeFailed = false;

/** Their answer, or null when they have not been asked yet. */
export function shareChoice(): ShareChoice | null {
  if (writeFailed) return 'no';
  try {
    const kept = browserStorage()?.getItem(SHARE_STATS_KEY);
    return kept === 'yes' || kept === 'no' ? kept : null;
  } catch {
    return null; // can't tell: not a yes
  }
}

export function keepShareChoice(choice: ShareChoice): void {
  writeFailed = true;
  try {
    const storage = browserStorage();
    if (!storage) return;
    // The old answer goes first: a no that cannot be written (storage full) must not leave a yes behind.
    storage.removeItem(SHARE_STATS_KEY);
    storage.setItem(SHARE_STATS_KEY, choice);
    writeFailed = false;
  } catch { /* Storage full or blocked: keep sharing off. */ }
}
