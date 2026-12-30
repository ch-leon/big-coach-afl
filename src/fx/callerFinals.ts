import type { Side } from '../match/core/snapshot';

// Only return a key from the recorded list. Never interpolate a player's text into a URL.
export const surnames = [
  'kettledrum', 'ironbark', 'steplock', 'wardrop', 'quartermaine', 'wingfield',
  'penhallow', 'edmunds', 'gallagan', 'wolstenby', 'radbourne', 'scrumworth',
  'esky', 'tryhorn', 'chargeworth', 'bumpus', 'cobbleton', 'kickworth',
  'yeomans', 'airball', 'mudflap', 'bombscombe', 'grubberton', 'fullbrook',
  'bootle', 'binnington',
] as const;
export type Surname = typeof surnames[number];

export function recordedSurname(name: string): Surname | undefined {
  const last = name.trim().split(/\s+/).pop()?.toLowerCase();
  return surnames.find(key => key === last);
}

export const openers = ['park', 'semi', 'shelf', 'decider', 'southport', 'wolves'] as const;
export type Opener = typeof openers[number];
export interface FinalsCalls {
  opening: Exclude<Opener, 'shelf'>;
  side: Side;
}

/** Only the authored Redcliffe finals have a two-title backstory. */
export function finalsCalls(side: Side, semi: boolean, opponent: string, seed: number): FinalsCalls | undefined {
  if (semi) {
    if (side !== 'home' || opponent !== 'rival-thunder') return;
    return { side, opening: seed % 2 ? 'park' : 'semi' };
  }
  if (opponent !== 'rival-stingrays' && opponent !== 'rival-wolves') return;
  return { side, opening: seed % 2 ? 'decider' : opponent === 'rival-wolves' ? 'wolves' : 'southport' };
}
