// src/match/aussie/sound/synth.ts — turns the tables in presets.ts into samples. Plain arithmetic on
// arrays, no WebAudio: the same numbers come out in a browser, in node and in a test, so what was
// measured is what is heard. Noise is seeded. A sound is made a slice at a time, so the player can fit
// the work between frames instead of stopping the match for it. The player (player.ts) plays the results.
import { makeRng } from '../../../utils/rng';
import type { Burst, Echo, Loop, Parts, Preset, Shape, Tone, Voice } from './presets';

/** Half the usual rate: nothing here is above 9 kHz, and a phone makes it in half the time. */
export const RATE = 22050;
const TAU = Math.PI * 2;
/** Filters take a new setting this often, samples. */
const BLOCK = 32;
/** A slice of work is this many samples of one part: well under a millisecond. */
const SLICE = 2048;
/** Loudness is the loudest stretch this long, seconds: about what an ear takes in as one sound. */
const WINDOW_S = 0.05;
/** No sample goes past this. */
export const CEILING = 0.92;

/** Work that stops now and then to let a frame through, and ends in what it made. */
export type Making<T> = Generator<void, T, void>;
/** All of it, now. */
export function finish<T>(making: Making<T>): T {
  for (;;) {
    const r = making.next();
    if (r.done) return r.value;
  }
}

/** A name as a number: the same noise for the same sound every time. */
export function seedOf(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h ^ (h >>> 13)) >>> 0;
}

/** A second-order filter (the usual cookbook ones), told where to go as it runs. */
class Filter {
  private x1 = 0;
  private x2 = 0;
  private y1 = 0;
  private y2 = 0;
  private b0 = 0;
  private b1 = 0;
  private b2 = 0;
  private a1 = 0;
  private a2 = 0;
  constructor(private readonly type: Burst['filter'], private readonly q: number, freq?: number) {
    if (freq !== undefined) this.tune(freq);
  }

  tune(freq: number): void {
    const w = (TAU * Math.min(RATE * 0.45, Math.max(20, freq))) / RATE;
    const c = Math.cos(w);
    const alpha = Math.sin(w) / (2 * this.q);
    const a0 = 1 + alpha;
    if (this.type === 'bandpass') {
      this.b0 = alpha / a0;
      this.b1 = 0;
      this.b2 = -alpha / a0;
    } else {
      const k = this.type === 'lowpass' ? 1 - c : 1 + c;
      this.b0 = this.b2 = k / 2 / a0;
      this.b1 = (this.type === 'lowpass' ? k : -k) / a0;
    }
    this.a1 = (-2 * c) / a0;
    this.a2 = (1 - alpha) / a0;
  }

  run(x: number): number {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1;
    this.x1 = x;
    this.y2 = this.y1;
    this.y1 = y;
    return y;
  }
}

/** Takes the edge off a jump, so a saw does not whistle back down from the top of the range. */
function smooth(p: number, step: number): number {
  if (p < step) return 2 * (p / step) - (p / step) ** 2 - 1;
  if (p > 1 - step) return ((p - 1) / step) ** 2 + 2 * ((p - 1) / step) + 1;
  return 0;
}
/** One sample of a wave at phase `p`, 0 to 1, moving `step` a sample. */
function wave(shape: Shape, p: number, step: number): number {
  switch (shape) {
    case 'sine': return Math.sin(TAU * p);
    case 'triangle': return 1 - 4 * Math.abs(((p + 0.25) % 1) - 0.5);
    case 'saw': return 2 * p - 1 - smooth(p, step);
    case 'square': return (p < 0.5 ? 1 : -1) + smooth(p, step) - smooth((p + 0.5) % 1, step);
  }
}

/** Up over `attack`, held to `hold`, then away to next to nothing by the end. */
function envelope(t: number, duration: number, attack = 0.002, hold = 0): number {
  if (t < attack) return t / attack;
  const from = Math.max(attack, hold);
  return t <= from ? 1 : Math.exp((-6.9 * (t - from)) / Math.max(0.001, duration - from));
}

/** Add `duration` seconds from `start` to `out`; a loop's tail comes round to its beginning. */
function* put(out: Float32Array, start: number, duration: number, wrap: boolean, sample: (t: number, i: number) => number): Making<void> {
  const at = Math.round(start * RATE);
  const n = Math.round(duration * RATE);
  // The last few milliseconds go to nothing, whatever the envelope had left.
  const tail = Math.min(n, 60);
  for (let i = 0; i < n; i++) {
    const v = sample(i / RATE, i) * (i > n - tail ? (n - i) / tail : 1);
    const j = at + i;
    if (j < out.length) out[j]! += v;
    else if (wrap) out[j % out.length]! += v;
    if (i % SLICE === SLICE - 1) yield;
  }
}

function tone(out: Float32Array, t: Tone, wrap: boolean): Making<void> {
  const low = t.low ? new Filter('lowpass', 0.8) : null;
  let phase = t.phase ?? 0;
  return put(out, t.start ?? 0, t.duration, wrap, (s, i) => {
    const slid = t.to === undefined ? t.freq : t.freq + (t.to - t.freq) * Math.min(1, s / (t.glide ?? t.duration));
    const freq = slid * (t.wobble ? 1 + t.wobble[1] * Math.sin(TAU * t.wobble[0] * s) : 1);
    const step = freq / RATE;
    phase = (phase + step) % 1;
    const v = wave(t.type, phase, step);
    if (low && i % BLOCK === 0) low.tune(t.low![0] + (t.low![1] - t.low![0]) * Math.min(1, s / 0.06));
    return (low ? low.run(v) : v) * t.gain * envelope(s, t.duration, t.attack, t.hold);
  });
}

function burst(out: Float32Array, b: Burst, wrap: boolean, noise: () => number): Making<void> {
  const f = new Filter(b.filter, b.q ?? 0.7);
  return put(out, b.start ?? 0, b.duration, wrap, (s, i) => {
    if (i % BLOCK === 0) f.tune(b.freq + ((b.to ?? b.freq) - b.freq) * (s / b.duration));
    return f.run(noise()) * b.gain * envelope(s, b.duration, b.attack, b.hold);
  });
}

/** A throat: a buzz, with breath in it at the front, through the few bands a vowel is made of. There are hundreds of them, so all but the buzz moves a block at a time. */
function voice(out: Float32Array, v: Voice, wrap: boolean, noise: () => number): Making<void> {
  const from = v.formants;
  const to = v.into ?? from;
  const [a, b, c] = from.map(([freq, q]) => new Filter('bandpass', q, freq)) as [Filter, Filter, Filter];
  const [rate, deep] = v.wobble ?? [0, 0];
  const loud = (t: number): number => envelope(t, v.duration, v.attack, v.hold) * v.gain;
  let phase = v.phase ?? 0;
  let step = 0;
  let air = 1;
  let [ga, gb, gc] = [0, 0, 0];
  let [amp, rise] = [0, 0];
  return put(out, v.start ?? 0, v.duration, wrap, (s, i) => {
    if (i % BLOCK === 0) {
      const k = s / v.duration;
      step = ((v.freq + (v.to - v.freq) * k) * (1 + deep * Math.sin(TAU * rate * s))) / RATE;
      air = Math.max(0, 1 - s / v.breath);
      amp = loud(s);
      rise = (loud(s + BLOCK / RATE) - amp) / BLOCK;
      if (i === 0 || v.into) [ga, gb, gc] = from.map((f, j) => f[2] + (to[j]![2] - f[2]) * k) as [number, number, number];
      if (v.into || (v.lips && s < v.lips * 1.1)) {
        // Shut lips pull every band down; they open over `lips` seconds. That is most of a "b".
        const open = v.lips ? 0.45 + 0.55 * Math.min(1, s / v.lips) : 1;
        [a, b, c].forEach((f, j) => f.tune((from[j]![0] + (to[j]![0] - from[j]![0]) * k) * open));
      }
    }
    amp += rise;
    phase += step;
    if (phase >= 1) phase -= 1;
    const x = (2 * phase - 1 - smooth(phase, step)) * (1 - air) + noise() * (0.08 + 1.1 * air);
    return (a.run(x) * ga + b.run(x) * gb + c.run(x) * gc) * amp;
  });
}

/** The loudest `WINDOW_S` of it, as a root mean square. */
export function loudness(x: Float32Array): number {
  const n = Math.min(x.length, Math.round(WINDOW_S * RATE));
  let sum = 0;
  let top = 0;
  for (let i = 0; i < x.length; i++) {
    sum += x[i]! * x[i]!;
    if (i >= n) sum -= x[i - n]! * x[i - n]!;
    if (sum > top) top = sum;
  }
  return Math.sqrt(top / n);
}
export function peakOf(x: Float32Array): number {
  let top = 0;
  for (let i = 0; i < x.length; i++) if (Math.abs(x[i]!) > top) top = Math.abs(x[i]!);
  return top;
}

/** Bring it to the loudness asked for, or as near as leaves its peaks alone. */
function* level(x: Float32Array, to: number): Making<Float32Array> {
  const loud = loudness(x);
  yield;
  const k = Math.min(to / Math.max(1e-6, loud), CEILING / Math.max(1e-6, peakOf(x)));
  yield;
  for (let i = 0; i < x.length; i++) x[i]! *= k;
  return x;
}

const noiseFrom = (name: string): (() => number) => {
  const rng = makeRng(seedOf(name));
  return () => rng.next() * 2 - 1;
};

function* parts(out: Float32Array, name: string, p: Parts, wrap: boolean): Making<void> {
  const noise = noiseFrom(name);
  for (const t of p.tones ?? []) {
    yield* tone(out, t, wrap);
    yield;
  }
  for (const b of p.bursts ?? []) {
    yield* burst(out, b, wrap, noise);
    yield;
  }
  for (const v of p.voices ?? []) {
    yield* voice(out, v, wrap, noise);
    yield;
  }
}

/** It comes back off the shed and the hill: later, softer and duller each time. */
function* bounceBack(out: Float32Array, e: Echo): Making<void> {
  const n = Math.round(e.after * RATE);
  const f = new Filter('lowpass', 0.6, e.dull);
  for (let i = n; i < out.length; i++) {
    out[i]! += f.run(out[i - n]!) * e.gain;
    if (i % SLICE === 0) yield;
  }
}

/** Too far off for its top end: a bird in the gums, a car on the other wing. */
function* fromAfar(out: Float32Array, freq: number): Making<void> {
  const f = new Filter('lowpass', 0.6, freq);
  for (let i = 0; i < out.length; i++) {
    out[i] = f.run(out[i]!);
    if (i % SLICE === 0) yield;
  }
}

/** Lean on it: the peaks fold over and what is under them comes up. A thump gets a voice a phone can play. */
function drive(x: Float32Array, hard: number): void {
  const k = hard / Math.max(1e-6, peakOf(x));
  for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i]! * k);
}

/** How long a sound is before its echo, seconds. */
export const lengthOf = (p: Parts): number => Math.max(...[...(p.tones ?? []), ...(p.bursts ?? []), ...(p.voices ?? [])].map((x) => (x.start ?? 0) + x.duration));

/** One sound, start to finish. */
export function* makeSound(name: string, p: Preset): Making<Float32Array> {
  const out = new Float32Array(Math.ceil((lengthOf(p) + (p.echo ? p.echo.after * 2.5 : 0) + 0.01) * RATE));
  yield* parts(out, name, p, false);
  if (p.drive) drive(out, p.drive);
  if (p.far) yield* fromAfar(out, p.far);
  if (p.echo) {
    yield* bounceBack(out, p.echo);
    const tail = Math.min(out.length, 400);
    for (let i = 0; i < tail; i++) out[out.length - 1 - i]! *= i / tail;
  }
  return yield* level(out, p.level);
}

/** One of the crowd's noises, coming round to where it began. */
export function* makeLoop(name: string, l: Loop): Making<Float32Array> {
  const out = new Float32Array(Math.round(l.seconds * RATE));
  if (l.hum) {
    // Two passes round, and only the second is kept: the filter has settled, so the end meets the beginning.
    const noise = new Float32Array(out.length);
    const next = noiseFrom(name);
    for (let i = 0; i < noise.length; i++) {
      noise[i] = next();
      if (i % (SLICE * 4) === 0) yield;
    }
    const { swell } = l.hum;
    const bands = l.hum.bands.map(([type, freq, q, gain]) => ({ f: new Filter(type, q, freq), gain }));
    const w = TAU / out.length;
    for (let k = 0; k < out.length * 2; k++) {
      if (k % SLICE === 0) yield;
      const i = k % out.length;
      let v = 0;
      for (const b of bands) v += b.f.run(noise[i]!) * b.gain;
      if (k < out.length) continue;
      // Whole waves to the loop: it swells and sinks like a lot of people, and has no seam.
      let deep = 1;
      for (let j = 0; j < swell.length; j++) deep += swell[j]![1] * Math.sin(swell[j]![0] * w * i + j);
      out[i] = v * deep;
    }
  }
  yield* parts(out, name, l, true);
  return yield* level(out, l.level);
}
