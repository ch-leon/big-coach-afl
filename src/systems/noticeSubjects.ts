// src/systems/noticeSubjects.ts — whether what a notice is about is settled (#1645), so a
// toast still queued doesn't show after the fact: "Decision needed" after the card was
// answered (or took its default), "will sit out a week" after the ban was served, a sponsor's
// "will take a sit-down now" once he has signed or his own card has said it.
// Pure; main.ts hands it to the toast lane with the live state.
import type { NoticeSubject } from '../core/events';
import type { GameState } from '../core/state';

/** Kept in settings.openingsSeen beside `sponsor`: which sponsor the one card named (ui/nowOpen.ts). */
export const sponsorCardShown = (id: string): string => `sponsor:${id}`;

export function noticeSettled(state: Pick<GameState, 'eventDeck' | 'squad' | 'clubLoop' | 'settings'>, about: NoticeSubject): boolean {
  if ('decision' in about) return !state.eventDeck.pending.some(p => p.id === about.decision);
  if ('sponsor' in about) {
    return state.clubLoop.sponsors.signed.some(id => id === about.sponsor) || !!state.settings.openingsSeen?.includes(sponsorCardShown(about.sponsor));
  }
  const player = state.squad.find(p => p.id === about.ban);
  return !player || (player.suspendedWeeks ?? 0) <= 0;
}
