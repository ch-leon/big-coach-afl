// src/core/storageKeys.ts — every key the game keeps in browser storage (#360).
//
// These are historical identifiers, not branding. Careers live under them, so they
// must NEVER follow the game's name: a rebrand that derived a key from the new name
// would show every player an empty title screen. tests/core/storageKeys.test.ts pins
// each string, so renaming one fails CI. A new key gets a new name here and a pin
// there; an existing one never changes.
//
// No imports: save.ts, the live-match record and the PWA all read from here.

/** One save slot: `aussie-sim-save-slot-<1..3>`. */
export const SAVE_SLOT_PREFIX = 'aussie-sim-save-slot-';
/** The single save from before slots (GitHub #34). Kept until its data is safely in slot 1. */
export const LEGACY_SAVE_KEY = 'aussie-sim-save-v1';
/** The raw payload of the last corrupt save, kept for forensics. */
export const CORRUPT_SAVE_KEY = 'aussie-sim-save-corrupt';
/** A slot's metadata sidecar (#360): `aussie-sim-save-meta-<slot>`. Never inside the save JSON. */
export const SAVE_META_PREFIX = 'aussie-sim-save-meta-';
/** A random id for this browser, made once (#360). Not personal data. */
export const DEVICE_ID_KEY = 'aussie-sim-device-id';
/** The live match in progress beside a slot (coach calls #73): `aussie-live-match-<slot>`. */
export const LIVE_MATCH_PREFIX = 'aussie-live-match-';
/** Set once the iOS "Add to Home Screen" hint has shown (BAK-204). */
export const IOS_INSTALL_HINT_KEY = 'aussie-sim.iosInstallHintShown';

/** Store prompts are device preferences, independent of the current career. */
export const IOS_LOOKUP_KEY = 'aussie-sim.iosLookupAt';
export const UPDATE_DISMISSED_KEY = 'aussie-sim.dismissedUpdate';
/** 'yes' or 'no' to sharing play stats on this device (#455); absent until asked. Never in a career. */
export const SHARE_STATS_KEY = 'aussie-sim.shareStats';
/** The last mute and volume the game used, for the title song before a career loads (#977). */
export const SOUND_PREFS_KEY = 'aussie-sim.soundPrefs';
/** Opt in to 30 fps during live matches on this device. Never in a career. */
export const BATTERY_SAVER_KEY = 'aussie-sim.batterySaver';
/** 'on' shows the match intros in a browser driven by automation, which goes without them otherwise (matchIntro.ts). */
export const MATCH_INTRO_KEY = 'aussie-sim.matchIntro';
/** The match opener played last on this device, so the next match gets another (src/ui/openers/beats.ts). Never in a career. */
export const MATCH_OPENER_KEY = 'aussie-sim.matchOpener';
/** Set once a coach has read BIFF's controls on this device (#1764). Never in a career. */
export const BIFF_GUIDE_KEY = 'aussie-sim-biff-guide-seen';

export function slotKey(slot: number): string {
  return `${SAVE_SLOT_PREFIX}${slot}`;
}

export function saveMetaKey(slot: number): string {
  return `${SAVE_META_PREFIX}${slot}`;
}

/** Device-local progress counters; never exported in a career or sent to PostHog. */
export function coachMilestonesKey(slot: number): string {
  return `aussie-sim-coach-milestones-${slot}`;
}

export function liveMatchKey(slot: number): string {
  return `${LIVE_MATCH_PREFIX}${slot}`;
}

/** Local experiments, never part of a career (Labs: match controls (Leon, 30 Oct)). */
export const LABS_KEY = 'aussie-sim-labs';
/**
 * Developer settings shown in Settings on this device (Leon, 8 Dec 2026): `'1'` after five quick
 * taps on the title's logo, removed by Hide developer settings. A device preference of its own,
 * outside LABS_KEY, so Reset all never touches it, and never in a save.
 */
export const DEV_SETTINGS_UNLOCK_KEY = 'aussie-sim-dev-settings-unlocked';
export const ROGUELITE_CARD_PREFIX = 'aussie-sim-roguelite-card:';
export const ACADEMY_CLUB_KEY = 'aussie-sim-roguelite-club:academy';
export const ACADEMY_PIN_KEY = 'aussie-sim-roguelite-pin:academy';

/**
 * Developer settings' playtest career (#519). Its whole career (slots, meta, live
 * match, device id) lives under this prefix, so a normal slot key never sees a
 * test write: `aussie-sim-devtest:aussie-sim-save-slot-1` and so on.
 */
export const DEV_TEST_PREFIX = 'aussie-sim-devtest:';
/** The short Roguelite run in the playtest career (labs/shortRun), always under DEV_TEST_PREFIX. */
export const SHORT_RUN_KEY = 'aussie-sim-short-run';
/** The normal career's keys, byte for byte, as they were when a playtest career was set up (#519). */
export const DEV_TEST_BACKUP_KEY = 'aussie-sim-devtest-backup';
/** A normal key found changed on the way back, kept here before the backup is put back (#519). */
export const DEV_TEST_DISPLACED_KEY = 'aussie-sim-devtest-displaced';

/** The commercial build's entitlement cache, dev stub and first run (#362, #364). */
export const ENTITLEMENTS_CACHE_KEY = 'aussie-sim-entitlements-cache';
export const ENTITLEMENTS_STUB_KEY = 'aussie-sim-entitlements-stub';
export const COMMERCIAL_FIRST_RUN_KEY = 'aussie-sim-commercial-first-run';
/** Grand Final Week is playable even with three full career slots. */
export const PROLOGUE_KEY = 'aussie-sim-grand-final-week';
/** The launch demo's finals club (#1321): its save, meta and live match, under this prefix so no career slot is touched. */
export const FINALS_PREFIX = 'aussie-sim-finals:';
/** Which attempt the finals club belongs to, written after the club itself. */
export const FINALS_RUN_KEY = 'aussie-sim-finals:run';
/**
 * Developer settings' "Prologue & free-trial mode" override on this device: `'1'` on, `'0'` off,
 * absent for the build's default (on for the dev site, off in local dev).
 * Only a dev-site or local dev build reads it (commercial/flags.ts devPrologueToggleBuild).
 */
export const DEV_PROLOGUE_MODE_KEY = 'aussie-sim-dev-prologue-mode';
/** Recruit's Cards / List preference on this device. */
export const RECRUIT_VIEW_KEY = 'aussie-sim.recruitView';
/** Build's Cards / List preference on this device. */
export const BUILD_VIEW_KEY = 'aussie-sim.buildView';
/** Squad's Pitch / Cards / List preference on this device. */
export const SQUAD_VIEW_KEY = 'aussie-sim.squadView';

/** Original payloads preserved before migration/repair, scoped to a slot and career. */
export function recoveryKey(slot: number): string {
  return `aussie-sim-save-recovery-${slot}`;
}

/** Retired Classic saves and their title notice, outside the playable slot. */
export const RETIRED_SAVE_PREFIX = 'aussie-sim-save-retired-';
export const RETIRED_NOTICE_PREFIX = 'aussie-sim-save-retired-notice-';

export function retiredSaveKey(slot: number): string {
  return `${RETIRED_SAVE_PREFIX}${slot}`;
}

export function retiredNoticeKey(slot: number): string {
  return `${RETIRED_NOTICE_PREFIX}${slot}`;
}

/** Latest release seen on this device, shared across careers. */
export const LAST_SEEN_VERSION_KEY = 'aussie-sim.lastSeenVersion';
