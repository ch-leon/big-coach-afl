import type { CompetitionDefinition } from '../../data/competition';
import type { RegionalCareerProfile } from '../../data/divisions';
import type { CompetitionCalendarSlot } from '../../data/competitionCalendar';

// Retained v1 schedules are immutable save data.
export const INITIAL_TRIAL_SLOTS = [1, 4] as const;
export const INITIAL_REGULAR_SLOTS: readonly number[] = [5, 6, 8, 9, 11, 12, 14, 15, 17, 18, 20, 21, 22, 23];
export const INITIAL_FINALS_SLOTS: readonly number[] = [24, 25];
export const INITIAL_CALENDAR: readonly CompetitionCalendarSlot[] = Array.from({ length: 25 }, (_, index) => ({
  id: index + 1, kind: index === 0 || index === 3 ? 'preseason' : index === 1 || index === 2 ? 'rest' : 'competition',
}));

// Management v2. Leave the v1 definitions above intact for saved seasons,
// historical scenarios and the Reapers' already-played finals story.

export const ROUND_ONE_VERSION = 2;
export const CUP_WEEKS = [7, 10, 13, 16, 19] as const;
export const SERIES_WEEKS = [2, 3, 4] as const;

function leagueYear(series: boolean) {
  const weeks = series ? 24 : 21;
  const slots: CompetitionCalendarSlot[] = Array.from({ length: weeks }, (_, i) => ({ id: i+1, kind: 'competition' }));
  const reserved = new Set<number>(series ? [...CUP_WEEKS, ...SERIES_WEEKS] : CUP_WEEKS);
  const regular = slots.slice(0, -2).map(s => s.id).filter(id => !reserved.has(id));
  return { weeks, slots, regular, finals: [weeks-1, weeks] };
}

export const ROUND_ONE_YEAR = leagueYear(false);
export const SERIES_YEAR = leagueYear(true);

export function roundOneProfile(profile: RegionalCareerProfile): RegionalCareerProfile {
  const year = ROUND_ONE_YEAR;
  return { ...profile, version: ROUND_ONE_VERSION, slotCount: year.weeks, calendarSlots: year.slots, trialSlots: [],
    divisions: profile.divisions.map(d => ({ ...d, regularSlots: year.regular, finalsSlots: year.finals })) };
}

/** Preview and acceptance must use the same target dates, including after leaving Premier. */
export function leagueYearDefinition(d: CompetitionDefinition, series: boolean): CompetitionDefinition {
  const year = series ? SERIES_YEAR : ROUND_ONE_YEAR;
  return { ...d, slotCount: year.weeks, stages: d.stages.map(s => ({
    ...s, slotIds: [...(s.kind === 'league' ? year.regular : year.finals)],
  })) };
}

/** Four lost production weeks, spread across the season. No extra ticks, sponsor perks or injury recovery. */
export function productionRate(weeks?: number, week?: number): number {
  if (weeks === ROUND_ONE_YEAR.weeks && [4, 9, 14, 19].includes(week ?? 0)) return 2;
  return weeks === SERIES_YEAR.weeks && week === 14 ? 2 : 1;
}

/** Reconstruct event fixture ordinals even after the original draw has been pruned. */
export function regularDates(weeks?: number): readonly number[] {
  return weeks === SERIES_YEAR.weeks ? SERIES_YEAR.regular
    : weeks === ROUND_ONE_YEAR.weeks ? ROUND_ONE_YEAR.regular : INITIAL_REGULAR_SLOTS;
}
