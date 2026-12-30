import { situationPicks } from './callerCSituations';
import { variantIndex } from '../match/view/commentary';

// Event keys are the live ticker's settled outcomes, never a prediction from the
// kick animation. Choose one reading per event for the whole fixture.
const contactCalls = {
  'caller:hit': ['hit-wall', 'hit-driven', 'hit-solid', 'hit-stopped'],
  'caller:offload': ['pop-away', 'pop-support', 'pop-alive', 'pop-hands'],
  'caller:pressure': ['close-ten', 'close-press', 'close-near', 'close-hold'],
} as const;

const contactJokes = {
  'caller:hit': ['hit-headset', 'hit-change', 'hit-chair'],
  'caller:offload': ['pop-wrap', 'pop-spare', 'pop-sleeves'],
  'caller:pressure': ['close-chalk', 'close-key', 'close-feet'],
} as const satisfies Record<keyof typeof contactCalls, readonly string[]>;

export const contactEvents: ReadonlySet<string> = new Set(Object.keys(contactCalls));
export const contactJokeClips = Object.values(contactJokes).flat();
const regular = {
  'set-start:caught': ['safe', 'fields', 'taken'],
  dart: ['scoot', 'himself'],
  step: ['footwork', 'sidestep'],
  'conversion:good': ['extras', 'through'],
  'conversion:missed': ['no-extras', 'unsuccessful'],
  'six-again': ['reset'],
  'scrum-win:steal': ['tighthead'],
  fend: ['palm'],
  ...contactCalls,
} as const;

export const regularEvents: ReadonlySet<string> = new Set(Object.keys(regular));

const rotation = {
  'quick-ptb': ['quick-ruck'],
  'slow-ptb': ['slow-ruck'],
  'dummy-pass:bite': ['buys'],
  'dummy-pass:square': ['square'],
  'cut-out': ['skip-pass'],
  regather: ['kick-back'],
  'kick:chip': ['little-chip'],
  'kick:grubber': ['deck'],
  'kick:cross-field': ['across'],
  'kick:long': ['deep'],
  'loose-ball': ['free'],
  'set-start:scramble': ['scramble'],
  'loose-ball:in-goal': ['race'],
  'set-start:gathered': ['scoop'],
  'dead-ball:held': ['trapped'],
  'dead-ball:20m': ['twenty-restart'],
  'drop-out': ['dropout'],
  'touch:penalty': ['pen-touch'],
  tap: ['take-tap'],
  'scrum-win:retained': ['own-feed'],
  'penalty-goal:good': ['pen-two'],
  'penalty-goal:missed': ['pen-miss'],
  'field-goal:good': ['single'],
  'field-goal:missed': ['field-miss'],
  '40-20': ['forty'],
  'touch:kick': ['kick-touch'],
} as const;

export const playClips = [...Object.values(regular), ...Object.values(rotation)].flat();
export type PlayClip = typeof playClips[number];

export function matchCalls(seed: number): ReadonlyMap<string, PlayClip> {
  const calls = new Map<string, PlayClip>();
  for (const [event, variants] of Object.entries(regular)) {
    calls.set(event, variants[variantIndex(variants.length, seed, event, 0, 0)]!);
  }
  // Draw six more without replacement. The match RNG belongs to the sim.
  const pool = Object.entries(rotation);
  for (let i = 0; i < 6; i++) {
    const index = variantIndex(pool.length, seed, 'caller-play', i, 0);
    const [event, [clip]] = pool.splice(index, 1)[0]!;
    calls.set(event, clip);
  }
  return calls;
}

const made = ['boot-bus', 'fridge', 'contract', 'pie', 'neighbours'] as const;
const missed = ['ute', 'wind', 'booth', 'posts'] as const;
export const conversionClips = [...made, ...missed] as const;
export type ConversionClip = typeof conversionClips[number];

/** Pick just one result and reading per fixture. The other result stays straight. */
export function conversionBanter(seed: number) {
  const index = variantIndex(conversionClips.length, seed, 'conversion-banter', 0, 0);
  return { event: index < made.length ? 'conversion:good' : 'conversion:missed', clip: conversionClips[index]! };
}

const cover = ['cover-snag', 'cover-shower', 'cover-pie', 'cover-rest'] as const;
const step = ['step-box', 'step-dance', 'step-map', 'step-ticket'] as const;
const coach = ['coach-laminate', 'coach-pen', 'coach-calendar', 'coach-bus'] as const;
export const reactionClips = [...cover, ...step, ...coach] as const;
export type ReactionClip = typeof reactionClips[number] | typeof contactJokeClips[number];

/** The coach line replaces the old payoff in the same slot, including the original in rotation. */
export function matchBanter(seed: number) {
  const pick = <T extends string>(keys: readonly T[], kind: string) =>
    keys[variantIndex(keys.length, seed, kind, 0, 0)]!;
  // Only one of these three moments earns a second reading in a fixture.
  const options = Object.entries(contactJokes);
  const [contactEvent, jokes] = options[variantIndex(options.length, seed, 'contact-event', 0, 0)]!;
  return {
    ...conversionBanter(seed),
    situations: situationPicks(seed),
    // Rotate who gets first use of the remaining decoded space on larger team sheets.
    firstReaction: variantIndex(5, seed, 'first-reaction', 0, 0),
    contactEvent,
    contact: pick(jokes, 'contact-banter'),
    cover: pick(cover, 'cover-banter'),
    step: pick(step, 'step-banter'),
    coach: pick([...coach, 'payoff'], 'coach-banter'),
  };
}
