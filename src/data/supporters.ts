// src/data/supporters.ts — the supporter milestone ladder (#984,
// docs/specs/club-loop-stage-2.md, Milestones). Five head counts, each with a
// one-off Snags gift from the supporters' club and an id later stages hang their
// own unlocks on. Playtest defaults: #547 owns tuning.

export const SUPPORTER_MILESTONE_IDS = ['regulars', 'standingRoom', 'gotASong', 'awayBus', 'wholeTown'] as const;
export type SupporterMilestoneId = typeof SUPPORTER_MILESTONE_IDS[number];

export interface SupporterMilestone {
  id: SupporterMilestoneId;
  /** The head count that reaches it. */
  supporters: number;
  name: string;
  /** The supporters' club's one-off gift, paid when it is reached (#986). */
  giftSnags: number;
}

/** In ladder order, lowest first. */
export const SUPPORTER_MILESTONES: readonly SupporterMilestone[] = [
  { id: 'regulars', supporters: 1350, name: 'The Hill Has Regulars', giftSnags: 20 },
  { id: 'standingRoom', supporters: 1500, name: 'Standing Room Only', giftSnags: 20 },
  { id: 'gotASong', supporters: 1800, name: "They've Got a Song Now", giftSnags: 30 },
  { id: 'awayBus', supporters: 2400, name: 'The Away Bus Is Full', giftSnags: 40 },
  { id: 'wholeTown', supporters: 3000, name: "The Whole Town's Here", giftSnags: 50 },
];

/** The milestones a head count is at or above, in ladder order. */
export function milestonesPassed(supporters: number): SupporterMilestoneId[] {
  return SUPPORTER_MILESTONES.filter(m => supporters >= m.supporters).map(m => m.id);
}

/**
 * The home crowd's lift, in points of `boost` for every starter at his own ground. Which step a club
 * is on, and when there's no crowd, is club code (systems/homeCrowd.ts). Named in the match sim's knobs (match/league/tuning.ts).
 */
export const HOME_CROWD = {
  /** The coach's club from the start. */
  start: 1,
  /** From the supporters' song, 1,800. */
  song: 2,
  /** From the whole town, 3,000. */
  town: 3,
  /** Every rival. */
  rival: 1,
};
