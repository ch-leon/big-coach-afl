// src/match/aussie/sound/player.ts — plays the sounds: buffers made by synth.ts, through WebAudio.
// Nothing opens until the first tap, and what is asked for before then, or while muted, is dropped, never
// saved up. Sounds are made a few milliseconds a frame (`warm`), so no tap and no goal ever waits for one;
// one that is not made yet is left out and made next. `hush` stops everything at once.
//
//   ball and bodies ─────────────────────────┐
//   the crowd ── dull in slow motion ─────────┴─ air ─ master ─ limiter ─ ceiling ─ out
import { makeRng } from '../../../utils/rng';
import type { Crowd, Cue, SoundName } from './cues';
import { LOOPS, MIX, PRESETS, type LoopName } from './presets';
import { makeLoop, makeSound, RATE, type Making } from './synth';

/** What the booth needs of it: tests hand it one that takes notes. */
export interface Speaker {
  play(cue: Cue): void;
  /** How loud each of the crowd's noises is now; `pace`: 1 as it happens, less in slow motion. */
  crowd(levels: Readonly<Crowd>, pace: number): void;
  hush(): void;
  /** Make a little more of what is not made yet, for about this many milliseconds. False when it is all there. */
  warm(ms: number): boolean;
  resume(): Promise<void>;
  /** Off, but ready to go again (the page is hidden). */
  rest(): void;
  close(): void;
  readonly running: boolean;
}

/**
 * One player for a page that has many matches: each booth is handed it in turn, and one that leaves only
 * hushes it. What has been made stays made, the tap that woke it still counts, and a phone lets a page
 * open only so many.
 */
export function pageSpeaker(make: (asleep: () => void) => Speaker = (asleep) => new SoundPlayer(asleep)): (asleep: () => void) => Speaker {
  let tell = (): void => {};
  let one: Speaker | null = null;
  return (asleep) => {
    tell = asleep;
    const p = (one ??= make(() => tell()));
    return {
      play: (cue) => p.play(cue), crowd: (levels, pace) => p.crowd(levels, pace), hush: () => p.hush(), warm: (ms) => p.warm(ms),
      resume: () => p.resume(), rest: () => p.rest(), close: () => p.hush(),
      get running() { return p.running; },
    };
  };
}

const LAYERS = Object.keys(LOOPS) as LoopName[];
type Key = SoundName | `loop:${LoopName}`;
/** What is wanted first is made first: the crowd, the boot, hands. Then the rest as they come. */
const ORDER: readonly Key[] = [...new Set<Key>([
  'loop:murmur', 'boot', 'mark', 'slam', 'pip', 'tackle', 'turf', 'handball', 'whistle', 'loop:roar', 'loop:urge', 'loop:ooh', 'bomb', 'spoil', 'fall', 'loop:clap', 'grab', 'groan', 'ball',
  ...(Object.keys(PRESETS) as SoundName[]),
])];
/** A level is left alone until it has moved this much. */
const STEP = 0.012;
/** A hush is over by now, so what follows it does not click. */
const HUSHED_MS = MIX.hush * 1000 + 40;

function openContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as Partial<Record<'AudioContext' | 'webkitAudioContext', new () => AudioContext>>;
  const Ctor = w.AudioContext ?? w.webkitAudioContext;
  try {
    return Ctor ? new Ctor() : null;
  } catch {
    return null; // A browser can have it and still refuse to open one: the match stays silent.
  }
}

/** Where it is supported, sit under the player's own music and mind the silent switch. */
function sitUnder(): void {
  try {
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
    if (session) session.type = 'ambient';
  } catch {
    // Then the browser decides.
  }
}

/** Straight up to 0.7, then bent so that nothing, however many things land at once, goes past 0.97. */
export function ceiling(): Float32Array<ArrayBuffer> {
  const n = 2049;
  return Float32Array.from({ length: n }, (_, i) => {
    const x = (i / (n - 1)) * 2 - 1;
    const a = Math.abs(x);
    return Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.27 * Math.tanh((a - 0.7) / 0.27));
  });
}

/** Everything after the sounds themselves. A test in a browser runs the same one offline. */
export function mixer(ctx: BaseAudioContext): AudioNode {
  const master = ctx.createGain();
  master.gain.value = MIX.master;
  // A goal, five cars and a cowbell together would clip.
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -10;
  limiter.knee.value = 8;
  limiter.ratio.value = 12;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.25;
  // The limiter takes 3 ms to notice; a boot is over in ten.
  const cap = ctx.createWaveShaper();
  cap.curve = ceiling();
  master.connect(limiter).connect(cap).connect(ctx.destination);
  return master;
}

interface Layer { gain: GainNode; sources: AudioBufferSourceNode[]; level: number }
/** What everything sounding now goes through. A hush fades it and throws it away. */
interface Air { out: GainNode; crowd: BiquadFilterNode; stands: GainNode; pace: number; layers: Partial<Record<LoopName, Layer>> }

export class SoundPlayer implements Speaker {
  private ctx: AudioContext | null = null;
  private master: AudioNode | null = null;
  private air: Air | null = null;
  private readonly samples = new Map<Key, Float32Array>();
  private readonly buffers = new Map<Key, AudioBuffer>();
  private readonly queue: Key[] = [...ORDER];
  private making: { key: Key; work: Making<Float32Array> } | null = null;
  private readonly sounding = new Set<AudioBufferSourceNode>();
  private readonly last = new Map<SoundName, number>();
  // No two boots quite the same, but the same ones every time.
  private readonly wander = makeRng(1);
  private resting: ReturnType<typeof setTimeout> | undefined;

  /** `asleep`: the browser has put it to sleep (a phone call, the lock screen) and only a tap will wake it. */
  constructor(private readonly asleep: () => void = () => {}, private readonly open: () => AudioContext | null = openContext) {}

  get running(): boolean {
    return this.ctx?.state === 'running';
  }

  /** Open it, or wake it. Call it inside a tap: browsers allow it only there. */
  async resume(): Promise<void> {
    clearTimeout(this.resting);
    if (!this.ctx) this.build();
    const state = this.ctx?.state as string | undefined;
    if (state !== 'suspended' && state !== 'interrupted') return;
    try {
      await this.ctx!.resume();
    } catch {
      /* Refused: the next tap tries again. */
    }
  }

  private build(): void {
    const ctx = this.open();
    if (!ctx) return;
    sitUnder();
    this.ctx = ctx;
    this.master = mixer(ctx);
    ctx.addEventListener('statechange', () => {
      const state = ctx.state as string;
      if (state === 'suspended' || state === 'interrupted') this.asleep();
    });
  }

  warm(ms: number): boolean {
    const until = performance.now() + ms;
    do {
      if (!this.making) {
        const key = this.queue.shift();
        if (!key) return false;
        const loop = key.startsWith('loop:') ? (key.slice(5) as LoopName) : null;
        this.making = { key, work: loop ? makeLoop(loop, LOOPS[loop]) : makeSound(key, PRESETS[key as SoundName]) };
      }
      const r = this.making.work.next();
      if (r.done) {
        this.samples.set(this.making.key, r.value);
        this.making = null;
      }
    } while (performance.now() < until);
    return true;
  }

  /** The sound, if it is made; if not, it is next. */
  private buffer(key: Key): AudioBuffer | null {
    const have = this.buffers.get(key);
    if (have) return have;
    const x = this.samples.get(key);
    if (!x) {
      const at = this.queue.indexOf(key);
      if (at > 0) this.queue.unshift(...this.queue.splice(at, 1));
      return null;
    }
    const b = this.ctx!.createBuffer(1, x.length, RATE);
    b.getChannelData(0).set(x);
    this.buffers.set(key, b);
    this.samples.delete(key);
    return b;
  }

  private airOf(ctx: AudioContext): Air {
    if (this.air) return this.air;
    const out = ctx.createGain();
    const stands = ctx.createGain();
    const crowd = ctx.createBiquadFilter();
    crowd.type = 'lowpass';
    crowd.Q.value = 0.5;
    crowd.frequency.value = MIX.slow.open;
    crowd.connect(stands).connect(out);
    out.connect(this.master!);
    this.air = { out, crowd, stands, pace: 1, layers: {} };
    return this.air;
  }

  /** A source on its way to `into`, off to one side. */
  private source(ctx: AudioContext, buffer: AudioBuffer, into: AudioNode, level: number, pan: number): { src: AudioBufferSourceNode; gain: GainNode } {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const gain = ctx.createGain();
    gain.gain.value = level;
    // An older phone has no panner, and hears it all in the middle.
    if (pan && typeof ctx.createStereoPanner === 'function') {
      const side = ctx.createStereoPanner();
      side.pan.value = pan;
      src.connect(gain).connect(side).connect(into);
    } else src.connect(gain).connect(into);
    return { src, gain };
  }

  play(cue: Cue): void {
    if (!this.running) return;
    const ctx = this.ctx!;
    const p = PRESETS[cue.name];
    const at = ctx.currentTime + cue.delay;
    if (at - (this.last.get(cue.name) ?? -Infinity) < p.gap || this.sounding.size >= (p.small ? MIX.busy : MIX.most)) return;
    const buffer = this.buffer(cue.name);
    if (!buffer) return;
    this.last.set(cue.name, at);
    const air = this.airOf(ctx);
    // Slow motion is a little lower, as film is.
    const rate = cue.rate * (1 + (this.wander.next() * 2 - 1) * (p.vary ?? 0)) * (0.84 + 0.16 * air.pace);
    const one = (into: AudioNode, gain: number, pan: number, late: number, k: number): void => {
      const { src } = this.source(ctx, buffer, into, gain, pan);
      src.playbackRate.value = rate * k;
      this.sounding.add(src);
      src.onended = () => void this.sounding.delete(src);
      src.start(at + late);
    };
    if (!p.crowd) return one(air.out, cue.gain, cue.pan, 0, 1);
    // From both sides of the ground, the far side a touch behind.
    one(air.crowd, cue.gain * 0.75, -MIX.wide.pan, 0, 1);
    one(air.crowd, cue.gain * 0.75, MIX.wide.pan, 0.021, 0.985);
  }

  crowd(levels: Readonly<Crowd>, pace: number): void {
    if (!this.running) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const air = this.airOf(ctx);
    if (Math.abs(pace - air.pace) > 0.03) {
      const { slow } = MIX;
      air.pace = pace;
      air.crowd.frequency.setTargetAtTime(slow.edge * (slow.open / slow.edge) ** pace, now, slow.ease);
      air.stands.gain.setTargetAtTime(slow.crowd + (1 - slow.crowd) * pace, now, slow.ease);
    }
    for (const name of LAYERS) {
      const to = levels[name];
      const layer = air.layers[name] ?? (to > 0 ? this.layer(ctx, air, name) : null);
      if (!layer || (Math.abs(to - layer.level) < STEP && !(to === 0 && layer.level > 0))) continue;
      const over = to > layer.level ? MIX.up : MIX.down;
      layer.gain.gain.setTargetAtTime(to, now, over);
      const lift = LOOPS[name].lift ?? 0;
      if (lift) layer.sources.forEach((s, i) => s.playbackRate.setTargetAtTime((i ? MIX.wide.rate : 1) * (1 - lift + lift * to), now, over));
      layer.level = to;
    }
  }

  /** Two copies of a loop, one to each side and a little apart: a crowd all round, and no telling where it starts again. */
  private layer(ctx: AudioContext, air: Air, name: LoopName): Layer | null {
    const buffer = this.buffer(`loop:${name}`);
    if (!buffer) return null;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(air.crowd);
    const sources = [-MIX.wide.pan, MIX.wide.pan].map((pan, i) => {
      const { src } = this.source(ctx, buffer, gain, 0.75, pan);
      src.loop = true;
      src.playbackRate.value = (i ? MIX.wide.rate : 1) * (1 - (LOOPS[name].lift ?? 0));
      src.start(ctx.currentTime, i * buffer.duration * 0.43);
      return src;
    });
    return (air.layers[name] = { gain, sources, level: 0 });
  }

  hush(): void {
    const { ctx, air } = this;
    if (!ctx || !air) return;
    const now = ctx.currentTime;
    air.out.gain.setValueAtTime(1, now);
    air.out.gain.linearRampToValueAtTime(0, now + MIX.hush);
    const gone = now + MIX.hush + 0.01;
    for (const src of this.sounding) src.stop(gone);
    for (const layer of Object.values(air.layers)) for (const src of layer.sources) src.stop(gone);
    this.sounding.clear();
    this.last.clear();
    this.air = null;
  }

  rest(): void {
    this.hush();
    clearTimeout(this.resting);
    this.resting = setTimeout(() => void this.ctx?.suspend().catch(() => {}), HUSHED_MS);
  }

  close(): void {
    this.hush();
    clearTimeout(this.resting);
    this.queue.length = 0;
    this.making = null;
    this.samples.clear();
    this.buffers.clear();
    const { ctx } = this;
    this.ctx = this.master = null;
    if (ctx) setTimeout(() => void ctx.close().catch(() => {}), HUSHED_MS);
  }
}
