import { describe, expect, it } from 'vitest';
import { DEV_PROLOGUE_MODE_KEY, FINALS_PREFIX, FINALS_RUN_KEY, PROLOGUE_KEY } from '../../src/core/storageKeys';
import {
  LAST_SEEN_VERSION_KEY, LABS_KEY, DEV_SETTINGS_UNLOCK_KEY, ACADEMY_CLUB_KEY, ACADEMY_PIN_KEY, ROGUELITE_CARD_PREFIX, DEV_TEST_BACKUP_KEY, DEV_TEST_DISPLACED_KEY, DEV_TEST_PREFIX, CORRUPT_SAVE_KEY, DEVICE_ID_KEY, IOS_INSTALL_HINT_KEY, LEGACY_SAVE_KEY, LIVE_MATCH_PREFIX,
  coachMilestonesKey, liveMatchKey, recoveryKey, RECRUIT_VIEW_KEY, SQUAD_VIEW_KEY, retiredNoticeKey, retiredSaveKey, SAVE_META_PREFIX, SAVE_SLOT_PREFIX, saveMetaKey, slotKey,
  IOS_LOOKUP_KEY, UPDATE_DISMISSED_KEY, SOUND_PREFS_KEY, BATTERY_SAVER_KEY, BIFF_GUIDE_KEY, MATCH_INTRO_KEY, MATCH_OPENER_KEY, SHARE_STATS_KEY,
} from '../../src/core/storageKeys';
import { CORRUPT_KEY, SAVE_KEY, slotKey as saveSlotKey } from '../../src/core/save';
import { liveMatchKey as recordKey } from '../../src/systems/liveMatchRecord';

// #360: these keys hold players' careers. They are historical identifiers and must
// never follow the game's name. If this test fails, a rename is about to wipe saves:
// put the old string back.

describe('frozen storage keys (#360)', () => {
  it('pins every key string', () => {
    expect(LAST_SEEN_VERSION_KEY).toBe('aussie-sim.lastSeenVersion');

    expect(PROLOGUE_KEY).toBe('aussie-sim-grand-final-week');
    expect(FINALS_PREFIX).toBe('aussie-sim-finals:');
    expect(FINALS_RUN_KEY).toBe('aussie-sim-finals:run');
    expect(DEV_PROLOGUE_MODE_KEY).toBe('aussie-sim-dev-prologue-mode');
    expect(LABS_KEY).toBe('aussie-sim-labs');
    expect(BIFF_GUIDE_KEY).toBe('aussie-sim-biff-guide-seen');
    expect(DEV_SETTINGS_UNLOCK_KEY).toBe('aussie-sim-dev-settings-unlocked');
    expect(ROGUELITE_CARD_PREFIX).toBe('aussie-sim-roguelite-card:');
    expect(ACADEMY_CLUB_KEY).toBe('aussie-sim-roguelite-club:academy');
    expect(ACADEMY_PIN_KEY).toBe('aussie-sim-roguelite-pin:academy');
    expect(DEV_TEST_PREFIX).toBe('aussie-sim-devtest:');
    expect(DEV_TEST_BACKUP_KEY).toBe('aussie-sim-devtest-backup');
    expect(DEV_TEST_DISPLACED_KEY).toBe('aussie-sim-devtest-displaced');
    expect(SAVE_SLOT_PREFIX).toBe('aussie-sim-save-slot-');
    expect([1, 2, 3].map(slotKey)).toEqual(['aussie-sim-save-slot-1', 'aussie-sim-save-slot-2', 'aussie-sim-save-slot-3']);
    expect(LEGACY_SAVE_KEY).toBe('aussie-sim-save-v1');
    expect(CORRUPT_SAVE_KEY).toBe('aussie-sim-save-corrupt');
    expect([1, 2, 3].map(recoveryKey)).toEqual(['aussie-sim-save-recovery-1', 'aussie-sim-save-recovery-2', 'aussie-sim-save-recovery-3']);
    expect(retiredSaveKey(1)).toBe('aussie-sim-save-retired-1');
    expect(retiredNoticeKey(1)).toBe('aussie-sim-save-retired-notice-1');
    expect(SAVE_META_PREFIX).toBe('aussie-sim-save-meta-');
    expect([1, 2, 3].map(saveMetaKey)).toEqual(['aussie-sim-save-meta-1', 'aussie-sim-save-meta-2', 'aussie-sim-save-meta-3']);
    expect(coachMilestonesKey(2)).toBe('aussie-sim-coach-milestones-2');
    expect(DEVICE_ID_KEY).toBe('aussie-sim-device-id');
    expect(LIVE_MATCH_PREFIX).toBe('aussie-live-match-');
    expect([1, 2, 3].map(liveMatchKey)).toEqual(['aussie-live-match-1', 'aussie-live-match-2', 'aussie-live-match-3']);
    expect(IOS_INSTALL_HINT_KEY).toBe('aussie-sim.iosInstallHintShown');
    expect(IOS_LOOKUP_KEY).toBe('aussie-sim.iosLookupAt');
    expect(UPDATE_DISMISSED_KEY).toBe('aussie-sim.dismissedUpdate');
    expect(SOUND_PREFS_KEY).toBe('aussie-sim.soundPrefs');
    expect(BATTERY_SAVER_KEY).toBe('aussie-sim.batterySaver');
    expect(SHARE_STATS_KEY).toBe('aussie-sim.shareStats');
    expect(MATCH_INTRO_KEY).toBe('aussie-sim.matchIntro');
    expect(MATCH_OPENER_KEY).toBe('aussie-sim.matchOpener');
    expect(RECRUIT_VIEW_KEY).toBe('aussie-sim.recruitView');
    expect(SQUAD_VIEW_KEY).toBe('aussie-sim.squadView');
  });

  it('is the one source the save code and the live-match record use', () => {
    expect(SAVE_KEY).toBe('aussie-sim-save-v1');
    expect(CORRUPT_KEY).toBe('aussie-sim-save-corrupt');
    expect(saveSlotKey(2)).toBe('aussie-sim-save-slot-2');
    expect(recordKey(3)).toBe('aussie-live-match-3');
  });
});
