import { MID_Y } from '../match/core/field';
import type { Side, Snapshot } from '../match/core/snapshot';
import { variantIndex } from '../match/view/commentary';

const readings = {
  handling: ['towel', 'soap'],
  lead: ['overtime', 'ladder'],
  miss: ['tuesday', 'practice'],
  penalties: ['whistle', 'trilogy'],
} as const;
type Situation = keyof typeof readings;
export const situationClips = Object.values(readings).flat();
export type SituationClip = typeof situationClips[number];
export type SituationPicks = Partial<Record<Situation, SituationClip>>;

/** One whistle and one goal reaction compete for the optional space on a team sheet. */
export function situationPicks(seed: number): SituationPicks {
  const result: SituationPicks = {};
  for (const pair of [['handling', 'penalties'], ['lead', 'miss']] as const) {
    const kind = pair[variantIndex(2, seed, pair[0], 0, 0)]!;
    result[kind] = readings[kind][variantIndex(2, seed, 'situation-' + kind, 0, 0)]!;
  }
  return result;
}

type Picture = Pick<Snapshot, 'clock' | 'tick' | 'events' | 'score' | 'conversion'>;

/** Count settled rulings, including during a silent resume. Never infer a ruling from a loose ball. */
export class CallerSituations {
  private half = 0;
  private knocks = { home: 0, away: 0 };
  private offender: Side | undefined;
  private streak = 0;
  private lastWhistle = -1;

  observe(key: string, { clock, tick, events, score, conversion }: Picture): Situation | undefined {
    if (!clock || clock.half > 2) return;
    if (clock.half !== this.half) {
      this.half = clock.half;
      this.knocks = { home: 0, away: 0 };
      this.streak = 0;
      this.lastWhistle = -1;
    }
    if (key === 'conversion:missed' && conversion?.decision?.tick === tick && !conversion.decision.good
      && Math.abs(conversion.spot.y - MID_Y) <= 6) return 'miss';
    if (key === 'conversion:good' && score) {
      const kicker = events.find(e => e.kind === 'conversion' && e.detail === 'good')?.side;
      if (kicker && score[kicker] - score[kicker === 'home' ? 'away' : 'home'] >= 24) return 'lead';
    }
    if (this.lastWhistle === tick) return;
    if (key === 'scrum:knock-on') {
      const feed = events.find(e => e.kind === 'scrum' && e.detail === 'knock-on')?.side;
      if (!feed) return;
      this.lastWhistle = tick;
      if (++this.knocks[feed === 'home' ? 'away' : 'home'] >= 2) return 'handling';
    }
    if (key === 'penalty' || key.startsWith('penalty:')) {
      const foul = events.find(e => e.kind === 'penalty');
      if (!foul) return;
      this.lastWhistle = tick;
      this.streak = foul.side === this.offender ? this.streak + 1 : 1;
      this.offender = foul.side;
      if (foul.side && this.streak === 3 && foul.detail !== 'scuffle') return 'penalties';
    }
    return;
  }
}
