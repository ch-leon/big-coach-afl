// tests/match/aussie/sound.test.ts — the match's sound without a sound card. The samples themselves: none
// silent, none clipped, all of them there on a phone speaker. What is heard when, through whole matches:
// each sound on its tick, nothing that tells a result early, a crowd that follows the ball. And the booth on
// a page that pauses, seeks, hides, mutes, or has no audio at all.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TICK_S } from '../../../src/match/core/engine';
import type { AussieEvent, AussieSnapshot } from '../../../src/match/aussie/snapshot';
import { audibleAt, crowdAfter, crowdAt, cuesBetween, quiet, SOUND, type Crowd, type Cue, type SoundName } from '../../../src/match/aussie/sound/cues';
import { Booth, warmUp } from '../../../src/match/aussie/sound/index';
import { MUTE_KEY, readMuted, writeMuted } from '../../../src/match/aussie/sound/mute';
import { ceiling, pageSpeaker, SoundPlayer, type Speaker } from '../../../src/match/aussie/sound/player';
import { LOOPS, MIX, PRESETS, type LoopName } from '../../../src/match/aussie/sound/presets';
import { CEILING, finish, loudness, makeLoop, makeSound, peakOf, RATE } from '../../../src/match/aussie/sound/synth';
import { eventsTo, teams, ticksOf } from './match';

const NAMES = Object.keys(PRESETS) as SoundName[];
const LAYERS = Object.keys(LOOPS) as LoopName[];
const SEEDS = [1, 2, 3, 5, 44];

describe('the sounds', () => {
  const made = new Map(NAMES.map((n) => [n, finish(makeSound(n, PRESETS[n]))] as const));
  const loud = (n: SoundName): number => loudness(made.get(n)!);
  /** What is left on a phone: nothing much below 400 Hz. */
  const onPhone = (x: Float32Array): Float32Array => {
    let y = x;
    for (let pass = 0; pass < 2; pass++) {
      const k = 1 / (1 + (2 * Math.PI * 400) / RATE);
      const out = new Float32Array(y.length);
      for (let i = 1; i < y.length; i++) out[i] = k * (out[i - 1]! + y[i]! - y[i - 1]!);
      y = out;
    }
    return y;
  };

  it('are all there: none silent, none clipped, each as loud as its table says, ending on nothing', () => {
    for (const [name, x] of made) {
      expect(x.every(Number.isFinite), name).toBe(true);
      expect(peakOf(x), name).toBeLessThanOrEqual(CEILING + 1e-6);
      expect(loudness(x) / PRESETS[name].level, name).toBeGreaterThan(0.9);
      expect(loudness(x) / PRESETS[name].level, name).toBeLessThan(1.01);
      expect(Math.abs(x[x.length - 1]!), name).toBeLessThan(0.01);
      expect(Math.abs(x.reduce((a, v) => a + v, 0) / x.length), name).toBeLessThan(0.01);
    }
  });

  it('are still there on a phone', () => {
    for (const [name, x] of made) expect(20 * Math.log10(loudness(onPhone(x)) / loudness(x)), name).toBeGreaterThan(-7.5);
  });

  it('are in the right order: a big grab over a mark over a handball, the long kick over the pass', () => {
    expect(loud('bomb')).toBeGreaterThan(loud('boot') * 1.3);
    expect(loud('grab')).toBeGreaterThan(loud('mark') * 1.5);
    expect(loud('mark')).toBeGreaterThan(loud('handball') * 1.5);
    expect(loud('magpie')).toBeLessThan(loud('handball'));
    expect(loud('step')).toBeLessThan(loud('turf') / 2);
  });

  it('go round without a jump, and come out the same every time', () => {
    for (const name of LAYERS) {
      const x = finish(makeLoop(name, LOOPS[name]));
      let most = 0;
      for (let i = 1; i < x.length; i++) most = Math.max(most, Math.abs(x[i]! - x[i - 1]!));
      expect(Math.abs(x[0]! - x[x.length - 1]!), name).toBeLessThanOrEqual(most);
      expect(peakOf(x), name).toBeLessThanOrEqual(CEILING + 1e-6);
      expect(loudness(x), name).toBeCloseTo(LOOPS[name].level, 2);
    }
    expect(finish(makeSound('ball', PRESETS.ball))).toEqual(made.get('ball'));
  });

  it('cannot clip, whatever lands at once', () => {
    const c = ceiling();
    expect(Math.max(...c)).toBeLessThan(0.98);
    for (let i = 1; i < c.length; i++) expect(c[i]!).toBeGreaterThanOrEqual(c[i - 1]!);
  });
});

/** Every sound and the crowd's level at each tick of a seed's match, from the pictures handed in. */
interface Listened { cues: (Cue & { tick: number })[]; crowd: Crowd[] }
function listen(all: readonly AussieSnapshot[], history: readonly AussieEvent[]): Listened {
  const out: Listened = { cues: [], crowd: [quiet()] };
  for (let i = 1; i < all.length; i++) {
    const [a, b] = [all[i - 1]!, all[i]!];
    for (const c of cuesBetween({ time: a.tick, snap: a }, { time: b.tick, snap: b }, history, 'town')) out.cues.push({ ...c, tick: b.tick });
    out.crowd.push(crowdAt(b, history, b.tick));
  }
  return out;
}
const heard = new Map(SEEDS.map((s) => [s, listen(ticksOf(s), eventsTo(s))] as const));

describe('what is heard', () => {
  it('puts each sound on the tick it happens', () => {
    const HOW: Partial<Record<AussieEvent['kind'], readonly SoundName[]>> = {
      kick: ['boot', 'bomb', 'snap'], shot: ['boot', 'bomb', 'snap'], handball: ['handball'], mark: ['mark', 'chest', 'grab'], spoil: ['spoil'], drop: ['drop'], tap: ['tap'], bounce: ['slam'], goal: ['whistle'], out: ['whistle'],
    };
    for (const seed of SEEDS) for (const e of eventsTo(seed)) {
      const names = HOW[e.kind];
      if (names) expect(heard.get(seed)!.cues.filter((c) => c.tick === e.tick && names.includes(c.name)).length, `${e.kind} at ${e.tick} on ${seed}`).toBeGreaterThan(0);
    }
  });

  it('sounds the siren once, when the time is up: with the end of it, or before a kick somebody still has', () => {
    for (const seed of SEEDS) {
      const sirens = heard.get(seed)!.cues.filter((c) => c.name === 'siren').map((c) => c.tick);
      expect(sirens).toEqual([eventsTo(seed).find((e) => e.kind === 'time' || e.kind === 'end')!.tick]);
    }
    // One that had his kick after it.
    const s = ticksOf(1)[50]!;
    const past: AussieEvent[] = (['time', 'end'] as const).map((kind, i) => ({ kind, tick: 48 + i * 2, side: null, man: null, other: null, at: { x: 50, y: 38 }, ...(kind === 'end' && { score: s.score }) }));
    const names = (from: number, to: number): SoundName[] => cuesBetween({ time: from, snap: s }, { time: to, snap: s }, past).map((c) => c.name);
    expect(names(47, 48)).toContain('siren');
    expect(names(49, 50)).not.toContain('siren');
  });

  it('gives a long kick the big boot, and more of it the longer it is', () => {
    for (const seed of SEEDS) for (const e of eventsTo(seed)) if (e.kind === 'kick') {
      const c = heard.get(seed)!.cues.find((x) => x.tick === e.tick && ['boot', 'bomb'].includes(x.name));
      if (c) expect(c.name).toBe(e.metres! >= SOUND.boot.far ? 'bomb' : 'boot');
    }
  });

  it('leans on several horns for a home goal, no two alike, and never before it', () => {
    const cars = ['ute', 'wagon', 'truck', 'hatch', 'sedan'];
    let goals = 0;
    for (const seed of SEEDS) {
      const { cues } = heard.get(seed)!;
      for (const c of cues) if (cars.includes(c.name)) expect(eventsTo(seed).some((e) => e.tick === c.tick && (e.kind === 'goal' || e.kind === 'end'))).toBe(true);
      for (const e of eventsTo(seed)) if (e.kind === 'goal' && e.side === 'home') {
        goals++;
        const mine = cues.filter((c) => c.tick === e.tick && cars.includes(c.name));
        expect(mine.length).toBeGreaterThanOrEqual(4);
        for (const what of ['rate', 'pan', 'delay'] as const) expect(new Set(mine.map((c) => c[what])).size, what).toBe(mine.length);
      }
    }
    expect(goals).toBeGreaterThan(2);
  });

  it('shouts "BALL!" only at a man who has been held a moment and has still got it, and before the ruling', () => {
    let shouts = 0;
    for (const seed of SEEDS) for (const c of heard.get(seed)!.cues) if (c.name === 'ball') {
      shouts++;
      const s = ticksOf(seed)[c.tick]!;
      expect(s.ball.kind).toBe('held');
      const by = s.ball.kind === 'held' ? s.ball.by : -1;
      expect(s.men.some((m) => m.act?.kind === 'tackle' && m.act.with === by)).toBe(true);
    }
    expect(shouts).toBeGreaterThan(SEEDS.length * 3);
  });

  it('never tells a result early: with everything the sim has settled ahead of time scrambled, it sounds the same', () => {
    const TURN: Record<string, string> = { mark: 'spoil', chest: 'drop', grab: 'fly', spoil: 'mark', drop: 'grab', fly: 'chest', ridden: 'fly', held: 'tackled', tackled: 'held' };
    const scrambled = (s: AussieSnapshot): AussieSnapshot => ({
      ...s,
      men: s.men.map((m) => (m.act && m.act.hit > s.tick && TURN[m.act.kind] ? { ...m, act: { ...m.act, kind: TURN[m.act.kind] as never, with: null } } : m)),
      ball: s.ball.kind === 'air' && s.ball.leaves ? { ...s.ball, leaves: { ...s.ball.leaves, kind: s.ball.leaves.kind === 'goal' ? 'behind' : 'goal' } } : s.ball,
      contest: s.contest && ({ ...s.contest, get stageOnly(): never { throw new Error('nobody but the stage may look'); } } as AussieSnapshot['contest']),
      shot: s.shot && { ...s.shot, chance: 100 - s.shot.chance },
    });
    for (const seed of SEEDS) {
      const all = ticksOf(seed).map(scrambled);
      const events = eventsTo(seed).map((e) => (e.kind === 'shot' || e.kind === 'set-shot' ? { ...e, short: !e.short, chance: 1 } : e));
      const again = listen(all, events);
      expect(again.cues).toEqual(heard.get(seed)!.cues);
      expect(again.crowd).toEqual(heard.get(seed)!.crowd);
    }
  });

  it('knows nothing of an event the picture has not reached', () => {
    const all = ticksOf(44);
    const goal = eventsTo(44).find((e) => e.kind === 'goal')!;
    const [a, b] = [all[goal.tick - 1]!, all[goal.tick]!];
    // The sim is a tick ahead of the screen, and its history has the goal in it already.
    expect(cuesBetween({ time: a.tick, snap: a }, { time: goal.tick - 0.1, snap: a }, eventsTo(44)).some((c) => c.name === 'whistle')).toBe(false);
    expect(crowdAt(a, eventsTo(44), goal.tick - 0.1)).toEqual(crowdAt(a, eventsTo(44, goal.tick - 1), goal.tick - 0.1));
    expect(cuesBetween({ time: goal.tick - 0.1, snap: a }, { time: goal.tick + 0.1, snap: b }, eventsTo(44)).some((c) => c.name === 'whistle')).toBe(true);
  });
});

describe('the crowd', () => {
  const total = (c: Crowd): number => LAYERS.reduce((n, k) => n + c[k] * LOOPS[k].level, 0);
  const mean = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length;

  it('gets louder as the ball goes in to the home side’s goal, and less so at the other end', () => {
    const parts = { middle: [] as number[], ours: [] as number[], theirs: [] as number[] };
    for (const seed of SEEDS) ticksOf(seed).forEach((s, i) => {
      if (s.phase !== 'play' || s.ball.kind !== 'held' || s.shot) return;
      const x = s.men[s.ball.by]!.at.x;
      (x > 72 ? parts.ours : x < 28 ? parts.theirs : x > 40 && x < 60 ? parts.middle : []).push(total(heard.get(seed)!.crowd[i]!));
    });
    expect(mean(parts.ours)).toBeGreaterThan(mean(parts.middle) * 1.5);
    expect(mean(parts.theirs)).toBeGreaterThan(mean(parts.middle) * 1.15);
    expect(mean(parts.ours)).toBeGreaterThan(mean(parts.theirs) * 1.1);
  });

  it('goes "ooohhh" as a pack flies, most as the ball gets there', () => {
    let packs = 0;
    for (const seed of SEEDS) ticksOf(seed).forEach((s, i) => {
      const c = s.contest;
      // Three of the same side in each other's way is a groan if it is anything.
      if (!c || c.kind !== 'mark' || c.men.length < 3 || c.lands !== s.tick + 1 || new Set(c.men.map((id) => s.men[id]!.side)).size < 2) return;
      const { crowd } = heard.get(seed)!;
      packs++;
      expect(crowd[i]!.ooh).toBeGreaterThan(0.45);
      expect(crowd[i - 10]!.ooh).toBeLessThan(crowd[i - 3]!.ooh);
    });
    expect(packs).toBeGreaterThan(3);
  });

  it('hushes for a home set shot, and climbs while the ball is on its way', () => {
    let shots = 0;
    for (const seed of SEEDS) for (const e of eventsTo(seed)) if (e.kind === 'set-shot') {
      const all = ticksOf(seed);
      const { crowd } = heard.get(seed)!;
      let boot = e.tick;
      while (all[boot]?.shot) boot++;
      // The siren going in the middle of it gets a gasp out of anybody.
      if (eventsTo(seed).some((x) => x.kind === 'time' && x.tick >= e.tick && x.tick <= boot)) continue;
      if (e.side !== 'home') {
        expect(total(crowd[boot - 2]!)).toBeGreaterThan(total(crowd[e.tick]!) * 0.5);
        continue;
      }
      shots++;
      expect(total(crowd[boot - 2]!)).toBeLessThan(0.025);
      expect(total(crowd[boot + 15]!)).toBeGreaterThan(total(crowd[boot + 3]!) * 1.5);
    }
    expect(shots).toBeGreaterThan(3);
  });

  it('roars for a home goal, and much less for one of theirs, which it groans at', () => {
    for (const seed of SEEDS) for (const e of eventsTo(seed)) if (e.kind === 'goal') {
      const { crowd, cues } = heard.get(seed)!;
      const after = Math.max(...crowd.slice(e.tick, e.tick + 40).map((c) => c.roar));
      if (e.side === 'home') expect(after).toBeGreaterThan(0.95);
      else expect(after).toBeLessThan(0.4);
      expect(cues.some((c) => c.name === 'groan' && c.tick === e.tick)).toBe(e.side === 'away');
    }
  });

  it('goes home after the siren', () => {
    const { hold, fade } = SOUND.crowd.end;
    expect(crowdAfter('home', 2).roar).toBeGreaterThan(crowdAfter('away', 2).roar * 2);
    expect(crowdAfter(null, 2).roar).toBe(0);
    for (const k of LAYERS) expect(crowdAfter('home', hold + fade)[k]).toBe(0);
    const then = { ...quiet(), roar: 0.8 };
    expect(crowdAfter('home', 0, then).roar).toBeCloseTo(0.8);
  });
});

// ── The booth ────────────────────────────────────────────────────────────────

/** A page with a match on it, sixty frames a second, and a speaker that takes notes. */
class Page {
  time = 0;
  now = 1000;
  speed = 1;
  playing = true;
  running = false;
  closed = 0;
  resumed = 0;
  on = false;
  readonly cues: Cue[] = [];
  readonly crowds: Crowd[] = [];
  /** What it was given to make sounds in, milliseconds, each time. */
  readonly warmed: number[] = [];
  readonly paces: number[] = [];
  readonly booth: Booth;
  constructor(readonly seed = 44) {
    const page = this;
    const speaker: Speaker = {
      play: (c) => void (this.cues.push({ ...c }), (this.on = true)),
      crowd: (l, pace) => void (this.crowds.push({ ...l }), this.paces.push(pace), (this.on = true)),
      hush: () => void (this.on = false),
      warm: (ms) => (this.warmed.push(ms), false),
      resume: async () => void (this.resumed++, (this.running = true)),
      rest: () => void (this.running = false),
      close: () => void this.closed++,
      get running() { return page.running; },
    };
    this.booth = new Booth(teams, 'home', { speaker: () => speaker, clock: () => this.now });
  }
  pace(): number {
    return this.paces[this.paces.length - 1]!;
  }
  /** `pace`: how fast the director lets it run. */
  frames(n: number, pace = 1): this {
    const all = ticksOf(this.seed);
    for (let i = 0; i < n; i++) {
      this.now += 1000 / 60;
      if (this.playing) this.time = Math.min(all.length - 1, this.time + (this.speed * pace) / 60 / TICK_S);
      const cur = all[Math.min(all.length - 1, Math.floor(this.time) + 1)]!;
      this.booth.sync(cur, eventsTo(this.seed, cur.tick), this.time, { speed: this.speed, playing: this.playing && !cur.finished });
    }
    return this;
  }
}

describe('the booth', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is silent in a pause, and says nothing about what a seek went past', () => {
    const p = new Page().frames(120);
    expect(p.on).toBe(true);
    p.playing = false;
    p.frames(2);
    expect(p.on).toBe(false);
    const n = p.cues.length;
    p.time = 900;
    p.playing = true;
    p.frames(1);
    expect(p.on).toBe(false);
    expect(p.cues).toHaveLength(n);
    p.time = 300;
    p.frames(1);
    expect(p.cues).toHaveLength(n);
  });

  it('drops the crowd back in slow motion and brings it up again, and does not pump on a stray frame', () => {
    const p = new Page().frames(60);
    expect(p.pace()).toBe(1);
    p.frames(40, 0.4);
    expect(p.pace()).toBeLessThan(0.5);
    p.frames(60);
    expect(p.pace()).toBe(1);
  });

  it('is quiet above twice the speed: a low crowd, and no sound but the siren', () => {
    const p = new Page();
    p.speed = 4;
    p.frames(900);
    expect(p.cues).toHaveLength(0);
    expect(Math.max(...p.crowds.map((c) => Math.max(c.murmur, c.urge, c.roar, c.clap, c.ooh)))).toBeLessThanOrEqual(SOUND.far);
    expect(audibleAt('siren', 8)).toBe(true);
    expect(audibleAt('handball', 2)).toBe(false);
    expect(audibleAt('bomb', 2)).toBe(true);
  });

  it('sounds the siren once at the end, lets the crowd go home, and then stops', () => {
    const p = new Page();
    const [siren, end] = [eventsTo(44).find((e) => e.kind === 'time' || e.kind === 'end')!, eventsTo(44).find((e) => e.kind === 'end')!];
    p.time = siren.tick - 60;
    p.frames(end.tick - siren.tick + 200);
    expect(p.cues.filter((c) => c.name === 'siren')).toHaveLength(1);
    expect(p.on).toBe(true);
    // A card that comes up and holds the match does not send them home early.
    p.playing = false;
    p.frames(60);
    expect(p.on).toBe(true);
    p.playing = true;
    p.frames(60 * 9);
    expect(p.on).toBe(false);
  });

  it('makes its sounds a sliver of a frame at a time while the ball is live, and more while there is nothing to see', () => {
    const p = new Page().frames(60 * 40);
    const [least, most] = [Math.min(...p.warmed), Math.max(...p.warmed)];
    expect(p.warmed).toHaveLength(60 * 40);
    expect(least).toBeLessThanOrEqual(2);
    expect(most).toBeGreaterThan(least * 2);
    expect(most).toBeLessThanOrEqual(8);
  });

  it('makes the first of them behind the curtain, for a third of a second and no more', () => {
    const slices: number[] = [];
    const speaker = { warm: (ms: number) => (slices.push(ms), true) } as unknown as Speaker;
    const warm = warmUp(() => speaker);
    for (let i = 0; i < 500; i++) warm();
    expect(slices.length).toBeGreaterThan(20);
    expect(slices.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(340);
    // Muted, there is nothing to get ready for.
    vi.stubGlobal('localStorage', { getItem: () => '1', setItem: () => {} });
    slices.length = 0;
    warmUp(() => speaker)();
    expect(slices).toHaveLength(0);
  });

  it('remembers mute the way the other game does, under its own name', () => {
    const kept = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
    const p = new Page().frames(30);
    p.booth.muted = true;
    expect(p.on).toBe(false);
    p.frames(30);
    expect(p.on).toBe(false);
    expect([...kept]).toEqual([[MUTE_KEY, '1']]);
    expect(new Page().booth.muted).toBe(true);
    p.booth.muted = false;
    expect(readMuted()).toBe(false);
    p.frames(3);
    expect(p.on).toBe(true);
    const refuses = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
    expect(readMuted(refuses)).toBe(false);
    expect(() => writeMuted(true, refuses)).not.toThrow();
  });

  it('stops when the page is hidden, comes back with it, and lets go of the page when it is done', () => {
    const on = new Map<string, () => void>();
    const doc = { hidden: false, addEventListener: (k: string, f: () => void) => void on.set(k, f), removeEventListener: (k: string) => void on.delete(k) };
    vi.stubGlobal('document', doc);
    vi.stubGlobal('window', { addEventListener: () => {}, removeEventListener: () => {} });
    const p = new Page().frames(30);
    p.booth.wake();
    doc.hidden = true;
    on.get('visibilitychange')!();
    expect(p.on).toBe(false);
    expect(p.running).toBe(false);
    doc.hidden = false;
    on.get('visibilitychange')!();
    expect(p.running).toBe(true);
    p.booth.destroy();
    expect(p.closed).toBe(1);
    expect(on.size).toBe(0);
  });
});

// ── The player, on a context that only takes notes ───────────────────────────

class FakeParam {
  value = 0;
  readonly to: number[] = [];
  setValueAtTime(v: number): void { this.value = v; }
  linearRampToValueAtTime(v: number): void { this.to.push(v); }
  setTargetAtTime(v: number): void { this.to.push(v); }
}
class FakeNode {
  readonly [key: string]: unknown;
  readonly params = new Map<string, FakeParam>();
  loop = false;
  buffer: { duration: number } | null = null;
  curve: Float32Array | null = null;
  onended: (() => void) | null = null;
  started = NaN;
  stopped = Infinity;
  constructor(private readonly ctx: FakeContext) {
    for (const k of ['gain', 'playbackRate', 'pan', 'frequency', 'Q', 'threshold', 'knee', 'ratio', 'attack', 'release']) (this as Record<string, unknown>)[k] = new FakeParam();
  }
  connect<T>(to: T): T { return to; }
  start(at: number): void {
    this.started = at;
    this.ctx.sources.push(this);
  }
  stop(at: number): void { this.stopped = at; }
}
class FakeContext {
  state = 'suspended';
  currentTime = 0;
  closed = false;
  readonly destination = {};
  readonly sources: FakeNode[] = [];
  private readonly told: (() => void)[] = [];
  addEventListener(_: string, fn: () => void): void { this.told.push(fn); }
  become(state: string): void {
    this.state = state;
    for (const fn of this.told) fn();
  }
  async resume(): Promise<void> { this.become('running'); }
  async suspend(): Promise<void> { this.become('suspended'); }
  async close(): Promise<void> { this.closed = true; }
  private readonly node = (): FakeNode => new FakeNode(this);
  createGain = this.node;
  createBufferSource = this.node;
  createDynamicsCompressor = this.node;
  createStereoPanner = this.node;
  createBiquadFilter = this.node;
  createWaveShaper = this.node;
  createBuffer = (_: number, length: number, rate: number): unknown => ({ duration: length / rate, getChannelData: () => new Float32Array(length) });
  get live(): FakeNode[] {
    return this.sources.filter((n) => Math.min(n.stopped, n.loop ? Infinity : n.started + n.buffer!.duration) > this.currentTime);
  }
}

describe('the player', () => {
  const cue = (name: SoundName, delay = 0): Cue => ({ name, gain: 1, delay, pan: 0, rate: 1 });
  const make = (): { ctx: FakeContext; player: SoundPlayer; opened: () => number; slept: () => number } => {
    const ctx = new FakeContext();
    let [opened, slept] = [0, 0];
    const player = new SoundPlayer(() => slept++, () => (opened++, ctx as unknown as AudioContext));
    return { ctx, player, opened: () => opened, slept: () => slept };
  };

  it('opens nothing and saves nothing up before the first tap, though it gets ready', async () => {
    const { ctx, player, opened } = make();
    while (player.warm(20));
    player.play(cue('mark'));
    player.crowd({ ...quiet(), murmur: 0.5 }, 1);
    player.hush();
    expect(opened()).toBe(0);
    await player.resume();
    await player.resume();
    expect(opened()).toBe(1);
    expect(ctx.sources).toHaveLength(0);
    player.play(cue('mark', 0.2));
    expect(ctx.sources[0]!.started).toBeCloseTo(0.2);
  }, 20_000); // makes every sound there is

  it('leaves out a sound that is not made yet, and makes it next, a slice at a time', async () => {
    const { ctx, player } = make();
    await player.resume();
    player.play(cue('siren'));
    expect(ctx.sources).toHaveLength(0);
    let slices = 0;
    while (ctx.sources.length === 0 && slices < 5000) {
      player.warm(0);
      player.play(cue('siren'));
      slices++;
    }
    expect(slices).toBeGreaterThan(20);
    expect(ctx.sources).toHaveLength(1);
  });

  it('does not pile up, puts the crowd to both sides, and stops the lot at once', async () => {
    const { ctx, player } = make();
    while (player.warm(20));
    await player.resume();
    player.play(cue('tackle'));
    player.play(cue('tackle'));
    expect(ctx.sources).toHaveLength(1);
    for (const n of NAMES) player.play(cue(n));
    expect(ctx.sources.length).toBeLessThanOrEqual(MIX.most + 1);
    player.crowd({ murmur: 0.5, urge: 0, ooh: 0, roar: 0.4, clap: 0 }, 1);
    expect(ctx.sources.filter((s) => s.loop)).toHaveLength(4);
    player.hush();
    ctx.currentTime += MIX.hush + 0.02;
    expect(ctx.live).toHaveLength(0);
    player.crowd({ ...quiet(), murmur: 0.5 }, 1);
    expect(ctx.live).toHaveLength(2);
  });

  it('is one player for a page of many matches: the next has every sound already, and the tap still counts', async () => {
    const { ctx, player, opened } = make();
    const hand = pageSpeaker(() => player);
    const [one, two] = [hand(() => {}), hand(() => {})];
    while (one.warm(20));
    await one.resume();
    one.crowd({ ...quiet(), murmur: 0.5 }, 1);
    one.close();
    ctx.currentTime += MIX.hush + 0.02;
    expect(ctx.live).toHaveLength(0);
    expect([two.running, two.warm(1), opened(), ctx.closed]).toEqual([true, false, 1, false]);
    two.play(cue('mark'));
    expect(ctx.live).toHaveLength(1);
  }, 20_000);

  it('says when the browser puts it to sleep, rests, and closes behind itself', async () => {
    vi.useFakeTimers();
    try {
      const { ctx, player, slept } = make();
      await player.resume();
      ctx.become('interrupted');
      expect(slept()).toBe(1);
      expect(player.running).toBe(false);
      await player.resume();
      player.rest();
      vi.advanceTimersByTime(500);
      expect(ctx.state).toBe('suspended');
      player.close();
      vi.advanceTimersByTime(500);
      expect(ctx.closed).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('stays silent, and no trouble, where there is no sound to be had', async () => {
    const booth = new Booth(teams, 'home');
    expect(() => booth.wake()).not.toThrow();
    const [a, b] = [ticksOf(1)[40]!, ticksOf(1)[41]!];
    expect(() => {
      booth.sync(a, eventsTo(1, 40), 40, { speed: 1, playing: true });
      booth.sync(b, eventsTo(1, 41), 41, { speed: 1, playing: true });
      booth.destroy();
    }).not.toThrow();
    await Promise.resolve();
  });
});
