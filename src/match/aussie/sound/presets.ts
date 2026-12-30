// src/match/aussie/sound/presets.ts — the sounds themselves, as numbers, with what each is made of
// written over it: tones, bursts of noise and throats, with their envelopes, and the crowd as loops. No
// recordings, and no tune anybody owns. Phone speakers give little below 250 Hz, so every low thump also
// has a voice above that. Pure data; synth.ts makes samples of it, cues.ts decides when it is heard.
import { makeRng } from '../../../utils/rng';
import type { SoundName } from './cues';
import { seedOf } from './synth';

export type Shape = 'sine' | 'triangle' | 'saw' | 'square';
export interface Tone {
  type: Shape;
  freq: number;
  /** Slides here, over `glide` seconds or its whole length. */
  to?: number;
  glide?: number;
  /** Shakes: times a second, and how far as a share of its pitch. */
  wobble?: readonly [number, number];
  /** Where in its wave it starts, 0 to 1. */
  phase?: number;
  start?: number;
  duration: number;
  gain: number;
  attack?: number;
  /** Stays at its peak this long before it dies away (a horn, a whistle). */
  hold?: number;
  /** A lowpass that opens from the one to the other as the note speaks: brass, and anything with a mouth. */
  low?: readonly [number, number];
}
export interface Burst {
  filter: 'lowpass' | 'bandpass' | 'highpass';
  freq: number;
  to?: number;
  q?: number;
  start?: number;
  duration: number;
  gain: number;
  attack?: number;
  hold?: number;
}
/** A band of a vowel: frequency, sharpness, level. */
type Formant = readonly [number, number, number];
type Vowel = readonly [Formant, Formant, Formant];
export interface Voice {
  freq: number;
  to: number;
  wobble?: readonly [number, number];
  phase?: number;
  start?: number;
  duration: number;
  gain: number;
  attack?: number;
  hold?: number;
  /** Seconds of "h" before the vowel is all vowel. */
  breath: number;
  /** Seconds for shut lips to open: a "b". */
  lips?: number;
  formants: Vowel;
  /** The vowel it has turned into by the end. */
  into?: Vowel;
}
export interface Parts { tones?: readonly Tone[]; bursts?: readonly Burst[]; voices?: readonly Voice[] }
export interface Echo { after: number; gain: number; dull: number }
export interface Preset extends Parts {
  /** How loud it is made: the root mean square of its loudest twentieth of a second. */
  level: number;
  /** The same sound again within this many real seconds is dropped, whatever the speed: no pile-up. */
  gap: number;
  /** How far its pitch wanders from one to the next, either way, so repeats don't sound stamped out. */
  vary?: number;
  /** Dropped first when a lot is sounding at once. */
  small?: boolean;
  /** Made by the crowd: it sits with them, to both sides, and sinks when they do. */
  crowd?: boolean;
  /** Off the shed and the hill. */
  echo?: Echo;
  /** How hard it is leaned on, 1 and up: folds the peaks over, so it is fuller for the same size. */
  drive?: number;
  /** Everything above this is lost on the way here. */
  far?: number;
}

// ── Throats ──────────────────────────────────────────────────────────────────

const AH: Vowel = [[760, 5, 1], [1220, 6, 0.7], [2550, 7, 0.16]];
const EH: Vowel = [[560, 5, 1], [1600, 7, 0.4], [2450, 7, 0.12]];
const OH: Vowel = [[480, 5, 1], [860, 6, 0.6], [2400, 7, 0.05]];
const OO: Vowel = [[390, 4, 1], [800, 5, 0.8], [2250, 7, 0.04]];
const AW: Vowel = [[610, 5, 1], [920, 6, 0.8], [2500, 7, 0.1]];
/** The dark "l" that "ball" ends in: tongue up, mouth nearly shut. */
const ULL: Vowel = [[400, 5, 1], [760, 6, 0.4], [2300, 7, 0.04]];

type Span = readonly [number, number];
interface Mob {
  people: number;
  /** When they start, seconds. */
  from: Span;
  lasts: Span;
  /** What a man's voice starts at, and what share of that it ends at. Women and kids are higher by `high`. */
  pitch: Span;
  slide: Span;
  high: number;
  vowels: readonly Vowel[];
  into?: Vowel;
  breath: Span;
  attack: Span;
  /** Share of its length each holds before it dies away. */
  hold: number;
  lips?: number;
}
/** A lot of people making much the same noise: every one a bit early or late, high or low. */
function mob(name: string, m: Mob): Voice[] {
  const rng = makeRng(seedOf(name));
  const of = ([a, b]: Span): number => a + (b - a) * rng.next();
  return Array.from({ length: m.people }, (): Voice => {
    const high = rng.next() < 0.36 ? m.high : 1;
    const freq = of(m.pitch) * high;
    const duration = of(m.lasts);
    const v = m.vowels[Math.floor(rng.next() * m.vowels.length)]!;
    // A smaller head: a higher voice has higher bands too.
    const size = high > 1 ? 1.14 + rng.next() * 0.1 : 0.94 + rng.next() * 0.12;
    const sized = (x: Vowel): Vowel => x.map(([f, q, g]) => [f * size, q, g] as const) as unknown as Vowel;
    return {
      freq, to: freq * of(m.slide), phase: rng.next(), wobble: [4 + rng.next() * 3, 0.008 + rng.next() * 0.012],
      start: of(m.from), duration, hold: duration * m.hold, attack: of(m.attack), gain: 0.5 + rng.next() * 0.5, breath: of(m.breath),
      formants: sized(v), ...(m.into ? { into: sized(m.into) } : {}), ...(m.lips ? { lips: m.lips } : {}),
    };
  });
}

/** Heard from across the ground with their backs turned: the edges of every word gone. */
const muffled = (vs: readonly Voice[], top: number): Voice[] => vs.map((v) => ({ ...v, gain: v.gain * 0.85, formants: [v.formants[0], [v.formants[1][0], v.formants[1][1], v.formants[1][2] * (top + 1) / 2], [v.formants[2][0], v.formants[2][1], v.formants[2][2] * top]] }));

// ── Machinery ────────────────────────────────────────────────────────────────

/** One toot: reeds a third or so apart, each sagging into its note as the battery takes the load. */
const toot = (notes: readonly number[], start: number, duration: number, gain = 0.3): Tone[] => notes.flatMap((freq, i): Tone[] => [
  { type: 'square', freq: freq * 0.965, to: freq, glide: 0.05, phase: i * 0.3, start, duration: duration + 0.05, hold: duration, attack: 0.012, gain, low: [900, 2600] },
  { type: 'saw', freq: freq * 0.968, to: freq * 1.003, glide: 0.05, phase: i * 0.21, start, duration: duration + 0.05, hold: duration, attack: 0.012, gain: gain * 0.5, low: [900, 3000] },
]);
/** The other wing: a good hundred metres, with the shed behind it. */
const CARPARK = { far: 3200, echo: { after: 0.19, gain: 0.2, dull: 1500 } } as const;

/** One reed of the siren: it winds up to its note, holds, and runs down when the button is let go. */
const reed = (type: Shape, freq: number, gain: number): Tone[] => {
  const [up, held, down] = [0.42, 3.3, 0.95];
  return [
    { type, freq: freq * 0.62, to: freq, glide: up, phase: (freq * 0.37) % 1, duration: held + 0.06, hold: held, attack: 0.16, gain, low: [500, 2900] },
    { type, freq, to: freq * 0.55, phase: (freq * 0.71) % 1, start: held, duration: down, hold: 0.05, attack: 0.03, gain, low: [2900, 2900] },
  ];
};

/** One hit on a cowbell: folded tin, so its two loud notes are not a chord anybody would choose. */
const clank = (start: number, gain: number): Tone[] => [
  { type: 'square', freq: 566, start, duration: 0.24, gain: gain * 0.4, low: [3400, 1500] },
  { type: 'triangle', freq: 848, start, duration: 0.3, gain },
  { type: 'sine', freq: 1427, start, duration: 0.16, gain: gain * 0.5 },
  { type: 'sine', freq: 2310, start, duration: 0.07, gain: gain * 0.35 },
];

/** One note of a magpie. It has two voice boxes and uses both: a flute, and another flute that does not quite agree, with the gargle in between. */
const carol = (from: number, to: number, start: number, duration: number, gain = 0.5, gargle = 0): Tone[] => {
  const wobble = gargle ? { wobble: [gargle, 0.085] as const } : { wobble: [9, 0.006] as const };
  const shape = { start, duration, hold: duration * 0.45, attack: Math.min(0.03, duration * 0.25) };
  return [
    { type: 'sine', freq: from, to, ...shape, ...wobble, gain },
    { type: 'sine', freq: from * 2, to: to * 2, ...shape, ...wobble, gain: gain * 0.16 },
    { type: 'sine', freq: from * 1.335, to: to * 1.26, ...shape, ...(gargle ? { wobble: [gargle * 1.31, 0.06] as const } : {}), gain: gain * 0.42 },
  ];
};
const GUMS = { far: 3800, echo: { after: 0.23, gain: 0.22, dull: 1800 } } as const;

export const PRESETS: Readonly<Record<SoundName, Preset>> = {
  // ── Boot and ball ──

  // A drop punt to a man: a hollow leather "tock". The ball's own low note falling as it squashes, the
  // skin of it an octave and a bit up and gone in half the time, and 12 ms of slap off the laces.
  boot: {
    tones: [{ type: 'sine', freq: 230, to: 98, duration: 0.14, gain: 0.5 }, { type: 'triangle', freq: 610, to: 360, duration: 0.075, gain: 0.8 }],
    bursts: [{ filter: 'bandpass', freq: 1100, q: 0.6, duration: 0.05, gain: 1.5 }, { filter: 'lowpass', freq: 480, duration: 0.09, gain: 1.2 }, { filter: 'highpass', freq: 2400, duration: 0.012, gain: 0.35 }],
    level: 0.18,
    drive: 1.6,
    gap: 0.15,
    vary: 0.05,
  },
  // He has really got on to it: the same boot with a lot more ball in it. Lower, longer, the slap broader,
  // and it comes back off the hill.
  bomb: {
    tones: [
      { type: 'sine', freq: 205, to: 68, duration: 0.27, gain: 0.7 },
      { type: 'triangle', freq: 560, to: 300, duration: 0.15, gain: 1 },
      { type: 'triangle', freq: 345, to: 225, start: 0.012, duration: 0.17, gain: 0.5 },
    ],
    bursts: [{ filter: 'bandpass', freq: 880, q: 0.55, duration: 0.09, gain: 1.8 }, { filter: 'lowpass', freq: 420, duration: 0.14, gain: 1.2 }, { filter: 'highpass', freq: 2100, duration: 0.016, gain: 0.35 }],
    level: 0.26,
    drive: 1.8,
    gap: 0.25,
    vary: 0.035,
    echo: { after: 0.27, gain: 0.15, dull: 900 },
  },
  // Off the outside of the boot with a man on him: all skin and not much ball, and a scuff after it.
  snap: {
    tones: [{ type: 'triangle', freq: 790, to: 400, duration: 0.06, gain: 0.8 }, { type: 'sine', freq: 260, to: 130, duration: 0.09, gain: 0.35 }],
    bursts: [{ filter: 'bandpass', freq: 1700, q: 0.7, duration: 0.045, gain: 1.7 }, { filter: 'bandpass', freq: 2300, to: 1200, q: 0.8, start: 0.03, duration: 0.11, gain: 0.45, attack: 0.02 }],
    level: 0.165,
    drive: 1.7,
    gap: 0.2,
    vary: 0.05,
  },
  // A fist through the end of the ball: a flat little pop with no weight behind it.
  handball: {
    tones: [{ type: 'triangle', freq: 430, to: 285, duration: 0.055, gain: 0.8 }],
    bursts: [{ filter: 'bandpass', freq: 1000, q: 0.8, duration: 0.03, gain: 0.8 }],
    level: 0.08,
    gap: 0.12,
    vary: 0.08,
    small: true,
  },
  // Hands on ball: two palms, not quite together, and the leather stopping.
  mark: {
    tones: [{ type: 'triangle', freq: 500, to: 255, duration: 0.065, gain: 0.5 }],
    bursts: [{ filter: 'bandpass', freq: 1500, q: 0.8, duration: 0.036, gain: 1.2 }, { filter: 'bandpass', freq: 1150, q: 0.8, start: 0.014, duration: 0.055, gain: 1 }, { filter: 'lowpass', freq: 500, duration: 0.05, gain: 0.6 }],
    level: 0.135,
    drive: 1.4,
    gap: 0.12,
    vary: 0.07,
  },
  // Into the bread basket: the ball meets a rib cage, and then the arms close.
  chest: {
    tones: [{ type: 'sine', freq: 200, to: 105, duration: 0.11, gain: 0.45 }, { type: 'triangle', freq: 470, to: 290, duration: 0.08, gain: 0.8 }],
    bursts: [{ filter: 'bandpass', freq: 720, q: 0.6, duration: 0.07, gain: 1.6 }, { filter: 'bandpass', freq: 1300, to: 900, q: 0.7, start: 0.045, duration: 0.09, gain: 0.45, attack: 0.02 }],
    level: 0.135,
    drive: 1.5,
    gap: 0.12,
    vary: 0.06,
  },
  // The one they came for. Up there there is nothing under him, so it is all crack: the hardest hands on
  // the ground, with the slap carrying back off the shed.
  grab: {
    tones: [{ type: 'triangle', freq: 580, to: 250, duration: 0.09, gain: 0.7 }, { type: 'sine', freq: 215, to: 120, duration: 0.1, gain: 0.3 }],
    bursts: [{ filter: 'bandpass', freq: 1500, q: 0.6, duration: 0.06, gain: 1.8 }, { filter: 'bandpass', freq: 1100, q: 0.7, start: 0.018, duration: 0.08, gain: 1.3 }, { filter: 'highpass', freq: 2600, duration: 0.012, gain: 0.35 }],
    level: 0.225,
    drive: 2,
    gap: 0.4,
    vary: 0.03,
    echo: { after: 0.21, gain: 0.18, dull: 1400 },
  },
  // Fist on ball, and most of a forearm: a crack, with the ball ringing off it.
  spoil: {
    tones: [{ type: 'triangle', freq: 640, to: 270, duration: 0.075, gain: 0.7 }, { type: 'sine', freq: 340, to: 210, start: 0.004, duration: 0.1, gain: 0.35 }],
    bursts: [{ filter: 'bandpass', freq: 1950, q: 0.7, duration: 0.036, gain: 1.5 }, { filter: 'bandpass', freq: 950, q: 0.7, start: 0.006, duration: 0.07, gain: 1.1 }],
    level: 0.175,
    drive: 1.8,
    gap: 0.15,
    vary: 0.06,
  },
  // Through the fingers: one hand, the other hand, neither.
  drop: {
    tones: [{ type: 'triangle', freq: 470, to: 290, duration: 0.045, gain: 0.6 }, { type: 'triangle', freq: 400, to: 260, start: 0.075, duration: 0.05, gain: 0.45 }],
    bursts: [{ filter: 'bandpass', freq: 1500, q: 0.9, duration: 0.03, gain: 0.8 }, { filter: 'bandpass', freq: 1250, q: 0.9, start: 0.075, duration: 0.035, gain: 0.6 }],
    level: 0.11,
    gap: 0.2,
    vary: 0.06,
  },
  // The ruckman's palm.
  tap: {
    tones: [{ type: 'triangle', freq: 450, to: 270, duration: 0.05, gain: 0.6 }],
    bursts: [{ filter: 'bandpass', freq: 1350, q: 0.8, duration: 0.035, gain: 0.9 }],
    level: 0.11,
    gap: 0.3,
    vary: 0.05,
  },
  // Scooping it up: a hand through the grass, then on to leather.
  gather: {
    tones: [{ type: 'triangle', freq: 330, to: 220, start: 0.05, duration: 0.05, gain: 0.45 }],
    bursts: [{ filter: 'bandpass', freq: 2300, to: 1500, q: 0.7, duration: 0.07, gain: 0.35, attack: 0.03 }, { filter: 'bandpass', freq: 900, q: 0.8, start: 0.05, duration: 0.04, gain: 0.7 }],
    level: 0.07,
    gap: 0.2,
    vary: 0.08,
    small: true,
  },
  // The ball off turf: a full bladder on hard summer ground, so it is more "donk" than thud.
  turf: {
    tones: [{ type: 'triangle', freq: 455, to: 310, duration: 0.09, gain: 1 }, { type: 'sine', freq: 175, to: 110, duration: 0.1, gain: 0.35 }],
    bursts: [{ filter: 'bandpass', freq: 800, q: 0.7, duration: 0.05, gain: 1.2 }, { filter: 'highpass', freq: 2800, start: 0.008, duration: 0.06, gain: 0.1 }],
    level: 0.12,
    drive: 1.3,
    gap: 0.08,
    vary: 0.07,
    small: true,
  },
  // Touching it down on the run: off the turf, and straight back into the hand.
  runBounce: {
    tones: [{ type: 'triangle', freq: 465, to: 315, duration: 0.085, gain: 1 }, { type: 'sine', freq: 180, to: 115, duration: 0.09, gain: 0.3 }, { type: 'triangle', freq: 490, to: 320, start: 0.2, duration: 0.045, gain: 0.45 }],
    bursts: [{ filter: 'bandpass', freq: 850, q: 0.7, duration: 0.05, gain: 1.1 }, { filter: 'bandpass', freq: 1400, q: 0.8, start: 0.2, duration: 0.03, gain: 0.7 }],
    level: 0.12,
    drive: 1.3,
    gap: 0.4,
    vary: 0.04,
  },
  // The umpire slamming it into the centre circle with both hands: the loudest the ground itself gets.
  slam: {
    tones: [{ type: 'sine', freq: 190, to: 78, duration: 0.2, gain: 0.55 }, { type: 'triangle', freq: 520, to: 320, duration: 0.12, gain: 1 }],
    bursts: [{ filter: 'bandpass', freq: 760, q: 0.6, duration: 0.08, gain: 1.7 }, { filter: 'lowpass', freq: 420, duration: 0.1, gain: 0.9 }, { filter: 'highpass', freq: 2500, duration: 0.02, gain: 0.2 }],
    level: 0.185,
    drive: 1.6,
    gap: 1,
    vary: 0.03,
    echo: { after: 0.26, gain: 0.12, dull: 900 },
  },

  // ── Bodies ──

  // Arms round him: two chests, then half a second of scuffle. Jumper, studs, and the breath going out of
  // somebody.
  tackle: {
    tones: [{ type: 'sine', freq: 170, to: 78, duration: 0.16, gain: 0.45 }, { type: 'triangle', freq: 500, to: 300, duration: 0.1, gain: 0.7 }],
    bursts: [
      { filter: 'bandpass', freq: 900, q: 0.55, duration: 0.08, gain: 1.8 },
      { filter: 'bandpass', freq: 640, q: 0.6, start: 0.04, duration: 0.11, gain: 1.3 },
      { filter: 'lowpass', freq: 460, duration: 0.12, gain: 1 },
      { filter: 'bandpass', freq: 1700, to: 1100, q: 0.7, start: 0.09, duration: 0.17, gain: 0.32, attack: 0.05 },
      { filter: 'bandpass', freq: 720, q: 0.8, start: 0.2, duration: 0.09, gain: 0.45 },
      { filter: 'bandpass', freq: 1500, to: 2100, q: 0.7, start: 0.26, duration: 0.2, gain: 0.22, attack: 0.07 },
    ],
    level: 0.18,
    drive: 1.6,
    gap: 0.15,
    vary: 0.08,
  },
  // And both of them into the ground: one, then the other on top.
  fall: {
    tones: [{ type: 'sine', freq: 135, to: 60, duration: 0.2, gain: 0.4 }, { type: 'triangle', freq: 470, to: 285, duration: 0.1, gain: 0.75 }, { type: 'triangle', freq: 440, to: 270, start: 0.1, duration: 0.1, gain: 0.5 }],
    bursts: [
      { filter: 'bandpass', freq: 680, q: 0.6, duration: 0.1, gain: 1.7 },
      { filter: 'bandpass', freq: 590, q: 0.6, start: 0.1, duration: 0.13, gain: 1.3 },
      { filter: 'lowpass', freq: 380, duration: 0.16, gain: 0.9 },
      { filter: 'highpass', freq: 2400, start: 0.03, duration: 0.22, gain: 0.1, attack: 0.04 },
    ],
    level: 0.155,
    drive: 1.5,
    gap: 0.25,
    vary: 0.07,
  },
  // Coming down out of a pack: boots, then the rest of him.
  land: {
    tones: [{ type: 'sine', freq: 150, to: 68, duration: 0.15, gain: 0.35 }, { type: 'triangle', freq: 480, to: 290, duration: 0.085, gain: 0.8 }],
    bursts: [{ filter: 'bandpass', freq: 700, q: 0.6, duration: 0.09, gain: 1.6 }, { filter: 'bandpass', freq: 620, q: 0.7, start: 0.05, duration: 0.09, gain: 0.8 }, { filter: 'highpass', freq: 2500, start: 0.01, duration: 0.07, gain: 0.12 }],
    level: 0.14,
    drive: 1.4,
    gap: 0.3,
    vary: 0.07,
    small: true,
  },
  // Studs in turf. Only ever heard in the hush, as he runs in.
  step: {
    tones: [{ type: 'triangle', freq: 430, to: 280, duration: 0.045, gain: 0.5 }],
    bursts: [{ filter: 'bandpass', freq: 780, q: 0.7, duration: 0.045, gain: 1.1 }, { filter: 'bandpass', freq: 2600, q: 0.7, start: 0.014, duration: 0.05, gain: 0.25 }],
    level: 0.045,
    gap: 0.1,
    vary: 0.09,
    small: true,
  },

  // ── The officials ──

  // A pea whistle, blown short: "that's yours". Two close notes, chopped forty times a second by the pea.
  pip: {
    tones: [
      { type: 'sine', freq: 2960, duration: 0.17, hold: 0.1, gain: 0.5, attack: 0.01, wobble: [41, 0.035] },
      { type: 'sine', freq: 3140, duration: 0.17, hold: 0.1, gain: 0.4, attack: 0.01, wobble: [41, 0.03] },
      { type: 'sine', freq: 3055, duration: 0.17, hold: 0.1, gain: 0.25, attack: 0.02 },
      { type: 'sine', freq: 6100, duration: 0.15, hold: 0.09, gain: 0.05, attack: 0.02 },
    ],
    bursts: [{ filter: 'bandpass', freq: 3050, q: 2, duration: 0.15, hold: 0.09, gain: 0.35, attack: 0.012 }],
    level: 0.07,
    gap: 0.5,
    vary: 0.012,
    echo: { after: 0.24, gain: 0.12, dull: 2600 },
  },
  // The same whistle with his cheeks full: play has stopped. It leans up into the note and falls off it.
  whistle: {
    tones: [
      { type: 'sine', freq: 2840, to: 2960, glide: 0.07, duration: 0.74, hold: 0.6, gain: 0.5, attack: 0.02, wobble: [41, 0.035] },
      { type: 'sine', freq: 3010, to: 3140, glide: 0.07, duration: 0.74, hold: 0.6, gain: 0.4, attack: 0.02, wobble: [41, 0.03] },
      { type: 'sine', freq: 2930, to: 3055, glide: 0.07, duration: 0.74, hold: 0.6, gain: 0.25, attack: 0.03 },
      { type: 'sine', freq: 5900, to: 6100, glide: 0.07, duration: 0.7, hold: 0.55, gain: 0.05, attack: 0.03 },
    ],
    bursts: [{ filter: 'bandpass', freq: 3050, q: 2, duration: 0.7, hold: 0.55, gain: 0.35, attack: 0.02 }],
    level: 0.085,
    gap: 0.8,
    vary: 0.012,
    echo: { after: 0.24, gain: 0.14, dull: 2600 },
  },
  // The siren: not a football stadium's, a country ground's. The hooter off a woodshed, wound up by a
  // volunteer with his thumb on the button: it climbs to its note, two reeds beat against each other the
  // whole way, and it sags when he lets go. The timekeeper has waited all day for this and holds it.
  siren: {
    tones: [...reed('saw', 330, 0.36), ...reed('saw', 331.7, 0.36), ...reed('square', 495.4, 0.13), ...reed('triangle', 165, 0.22), ...reed('saw', 662, 0.16)],
    level: 0.24,
    drive: 1.3,
    gap: 4,
    echo: { after: 0.34, gain: 0.22, dull: 1200 },
  },

  // ── The fence. Everybody who parked at it leans on the horn for a goal, and no two were tuned together ──

  // A ute: two and a long one.
  ute: { tones: [...toot([349, 440], 0, 0.13), ...toot([349, 440], 0.24, 0.13), ...toot([349, 440], 0.48, 0.75)], level: 0.15, gap: 1, vary: 0.02, ...CARPARK },
  // A family wagon: a run of cheerful ones.
  wagon: { tones: [0, 0.21, 0.44, 0.64, 0.87].flatMap((s, i) => toot([404, 506], s, i === 4 ? 0.32 : 0.1)), level: 0.13, gap: 1, vary: 0.02, ...CARPARK },
  // A stock truck with air horns, who only knows one word.
  truck: { tones: toot([233, 294, 352, 466], 0, 1.35, 0.3), level: 0.15, gap: 1, vary: 0.015, far: 2800, echo: CARPARK.echo },
  // A small hatchback, very excited.
  hatch: { tones: [0, 0.15, 0.3, 0.46, 0.62, 0.79, 0.95].flatMap((s) => toot([533, 667], s, 0.07)), level: 0.115, gap: 1, vary: 0.025, ...CARPARK },
  // Grandad's sedan, one reed gone: it wavers on the one note.
  sedan: { tones: [...toot([446, 455], 0, 0.4), ...toot([446, 455], 0.55, 0.95)].map((t) => ({ ...t, wobble: [5, 0.008] as const })), level: 0.125, gap: 1, vary: 0.02, ...CARPARK },

  // A cowbell, shaken by somebody's aunty: she can't quite keep it even.
  cowbell: {
    tones: [0, 0.15, 0.29, 0.45, 0.58, 0.74, 0.87, 1.04, 1.17].flatMap((s, i) => clank(s, i % 2 ? 0.62 : 1)),
    level: 0.095,
    gap: 1.5,
    vary: 0.03,
    far: 4200,
    echo: { after: 0.21, gain: 0.12, dull: 2200 },
  },

  // ── The gums behind the goals ──

  // A magpie's carol: slurred flutes in pairs, a gargle in the middle of it, and an end that goes up as if
  // it had asked something.
  magpie: {
    tones: [
      ...carol(780, 1020, 0, 0.17), ...carol(1060, 820, 0.18, 0.15), ...carol(840, 870, 0.36, 0.26, 0.55, 27),
      ...carol(1240, 980, 0.66, 0.16), ...carol(900, 940, 0.84, 0.3, 0.5, 33), ...carol(1010, 1380, 1.2, 0.13), ...carol(1420, 1130, 1.34, 0.34, 0.45),
    ],
    level: 0.05,
    gap: 6,
    vary: 0.04,
    ...GUMS,
  },
  // And its mate, answering from the next tree: lower, longer, more gargle.
  magpieMate: {
    tones: [
      ...carol(620, 700, 0, 0.3, 0.5, 24), ...carol(930, 760, 0.33, 0.14), ...carol(760, 1010, 0.49, 0.16),
      ...carol(700, 660, 0.7, 0.42, 0.55, 29), ...carol(880, 1120, 1.18, 0.12), ...carol(1080, 700, 1.32, 0.42, 0.45),
    ],
    level: 0.045,
    gap: 6,
    vary: 0.04,
    ...GUMS,
  },

  // ── The crowd, in one voice ──

  // "BAAALL!" Thirty-five people who have all seen the same thing: shut lips, a flat wide "aw" that goes up
  // in outrage and comes down, and a dark "l" on the end of it. A few quick ones get in first.
  ball: {
    voices: [
      ...mob('ball-early', { people: 5, from: [0, 0.03], lasts: [0.75, 1], pitch: [235, 290], slide: [0.74, 0.84], high: 1.55, vowels: [AW], into: ULL, breath: [0.01, 0.02], attack: [0.012, 0.025], hold: 0.55, lips: 0.055 }),
      ...mob('ball', { people: 30, from: [0.05, 0.2], lasts: [0.75, 1.15], pitch: [205, 300], slide: [0.68, 0.84], high: 1.6, vowels: [AW, AW, AH], into: ULL, breath: [0.01, 0.03], attack: [0.015, 0.04], hold: 0.5, lips: 0.06 }),
    ],
    bursts: [{ filter: 'bandpass', freq: 900, q: 0.7, start: 0.05, duration: 0.95, hold: 0.3, attack: 0.08, gain: 0.5 }],
    level: 0.2,
    gap: 7,
    vary: 0.03,
    crowd: true,
    echo: { after: 0.2, gain: 0.14, dull: 1200 },
  },
  // "Awwww." Everybody lets go of the same breath, and it goes down the stairs.
  groan: {
    voices: mob('groan', { people: 32, from: [0, 0.32], lasts: [1.1, 1.9], pitch: [175, 255], slide: [0.5, 0.68], high: 1.6, vowels: [AW, OH, AH], into: OH, breath: [0.05, 0.14], attack: [0.06, 0.16], hold: 0.3 }),
    bursts: [{ filter: 'bandpass', freq: 700, to: 430, q: 0.8, duration: 1.8, hold: 0.4, attack: 0.15, gain: 1 }],
    level: 0.16,
    gap: 2.5,
    vary: 0.04,
    crowd: true,
  },
};

// ── The crowd, going round ───────────────────────────────────────────────────

export type LoopName = 'murmur' | 'urge' | 'ooh' | 'roar' | 'clap';
export interface Loop extends Parts {
  level: number;
  seconds: number;
  /** Noise through a few bands, and how it swells: whole waves to the loop, and how deep. */
  hum?: { bands: readonly (readonly [Burst['filter'], number, number, number])[]; swell: readonly (readonly [number, number])[] };
  /** How far its pitch climbs from silent to full, as a share: people who get louder get higher. */
  lift?: number;
}

/** Hands: a lot of small cracks, each pair of them its own size and never in time. */
function hands(name: string, seconds: number, claps: number): Burst[] {
  const rng = makeRng(seedOf(name));
  return Array.from({ length: claps }, (): Burst => ({ filter: 'bandpass', freq: 750 + 1500 * rng.next() ** 1.4, q: 1.4, start: rng.next() * seconds, duration: 0.012 + rng.next() * 0.016, gain: 0.25 + 0.75 * rng.next() ** 2 }));
}

export const LOOPS: Readonly<Record<LoopName, Loop>> = {
  // A few hundred people round a boundary, talking about something else: a low bed of air with a
  // hundred and thirty scraps of talk in it. Nobody says a word you could catch.
  murmur: {
    seconds: 9,
    level: 0.095,
    hum: { bands: [['bandpass', 480, 1, 1], ['bandpass', 900, 1.4, 0.55]], swell: [[2, 0.12], [7, 0.1], [19, 0.07]] },
    voices: muffled(mob('murmur', { people: 130, from: [0, 9], lasts: [0.12, 0.42], pitch: [105, 175], slide: [0.8, 1.15], high: 1.75, vowels: [AH, EH, OH, OO], breath: [0.005, 0.02], attack: [0.02, 0.06], hold: 0.4 }), 0.25),
  },
  // On their feet: the ball is going their way. The same people, higher, all shouting at him what to do.
  urge: {
    seconds: 7,
    level: 0.15,
    lift: 0.1,
    hum: { bands: [['bandpass', 620, 0.9, 1], ['bandpass', 1050, 1.3, 0.7]], swell: [[2, 0.12], [9, 0.12], [23, 0.08]] },
    voices: muffled(mob('urge', { people: 95, from: [0, 7], lasts: [0.25, 0.8], pitch: [170, 290], slide: [0.75, 1.3], high: 1.7, vowels: [AH, AH, EH, OH], breath: [0.01, 0.05], attack: [0.02, 0.07], hold: 0.5 }), 0.45),
  },
  // "Ooohhh": every eye on one ball. Round, held, and it climbs as it swells.
  ooh: {
    seconds: 5,
    level: 0.15,
    lift: 0.24,
    hum: { bands: [['bandpass', 480, 1.2, 0.7], ['bandpass', 900, 1.4, 0.5]], swell: [[2, 0.08], [7, 0.06]] },
    voices: mob('ooh', { people: 40, from: [0, 5], lasts: [1.4, 2.6], pitch: [205, 300], slide: [0.97, 1.08], high: 1.65, vowels: [OO, OH, OH], breath: [0.05, 0.12], attack: [0.15, 0.35], hold: 0.6 }),
  },
  // A goal at home. Throats first, air second: held "yeah"s all over the place, most of them men, with the
  // top end that a crowd outdoors does not have left out.
  roar: {
    seconds: 6.4,
    level: 0.23,
    lift: 0.1,
    hum: { bands: [['bandpass', 560, 0.8, 1], ['bandpass', 950, 0.9, 0.8], ['bandpass', 1500, 1.2, 0.3]], swell: [[2, 0.07], [11, 0.07], [31, 0.05]] },
    voices: mob('roar', { people: 95, from: [0, 6.4], lasts: [0.7, 1.9], pitch: [215, 370], slide: [0.78, 1.12], high: 1.6, vowels: [AH, AH, AH, EH, AW], breath: [0.02, 0.06], attack: [0.03, 0.12], hold: 0.6 }),
  },
  // Clapping, somewhere between a few and a lot.
  clap: { seconds: 5.7, level: 0.12, bursts: hands('clap', 5.7, 1500) },
};

/** Levels of the whole. */
export const MIX = {
  master: 0.8,
  /** Sounds going at once before the small ones are dropped, and before any is. */
  busy: 9,
  most: 16,
  /** Everything stops within this many seconds of a pause or a seek. */
  hush: 0.06,
  /** How quickly the crowd follows what is asked of it, up and down, seconds. The shapes are in cues.ts; this only rounds the corners. */
  up: 0.09,
  down: 0.22,
  /** Slow motion: the crowd drops back and goes dull, and comes back as fast. `edge`: Hz they are cut at. */
  slow: { crowd: 0.42, edge: 520, open: 9000, ease: 0.09 },
  /** The two copies of the crowd: how far to each side, and how far apart they run, so they never line up. */
  wide: { pan: 0.7, rate: 0.973 },
} as const;
