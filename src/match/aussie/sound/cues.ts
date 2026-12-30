// src/match/aussie/sound/cues.ts — what the match sounds like, decided without making a sound. Each frame
// the booth takes down what the picture shows, and `cuesBetween` says which sounds fall due between one
// frame and the next: events when the picture reaches their tick, and from the snapshot what has no event
// of its own (arms round a man, the ball along the grass, studs in a run-up, a man coming down out of a
// pack). `crowdAt` says what the people round the fence are up to. Pure: no audio, no Phaser, no dice,
// so whole matches are tested in node.
//
// It must never tell a result early, and the sim settles some of them early: who takes a mark, whether a
// tackled man gets it away, what a shot is worth. So nothing here looks at an act before its `hit`, or at
// where a kick leaves the ground. sound.test.ts scrambles all of that and expects the same sounds.
//
// An event kind it doesn't know makes no sound.
import { TICK_S } from '../../core/engine';
import { LENGTH, type Side } from '../ground';
import { ballPlace, points, type AussieEvent, type AussieSnapshot, type BallView, type ManView } from '../snapshot';
import type { LoopName } from './presets';
import { seedOf } from './synth';

export type SoundName =
  | 'boot' | 'bomb' | 'snap' | 'handball' | 'mark' | 'chest' | 'grab' | 'spoil' | 'drop' | 'tap' | 'gather' | 'turf' | 'runBounce' | 'slam'
  | 'tackle' | 'fall' | 'land' | 'step' | 'pip' | 'whistle' | 'siren'
  | 'ute' | 'wagon' | 'truck' | 'hatch' | 'sedan' | 'cowbell' | 'magpie' | 'magpieMate' | 'ball' | 'groan';

/** One sound due now. */
export interface Cue {
  name: SoundName;
  /** Multiplies the sound's own level. */
  gain: number;
  /** Seconds to wait before it starts, in real time (the horns after a goal). */
  delay: number;
  /** -1 left to 1 right. */
  pan: number;
  /** Its pitch against how it was made. */
  rate: number;
}
/** How loud each of the crowd's noises is, 0 to 1. */
export type Crowd = Record<LoopName, number>;
export const quiet = (): Crowd => ({ murmur: 0, urge: 0, ooh: 0, roar: 0, clap: 0 });

/** What decides when a sound is made and how loud. The sounds themselves are in presets.ts. */
export const SOUND = {
  /** Metres. From `far` it is the long one. A kick gets louder and lower as it gets longer. */
  boot: { near: 10, far: 23, most: 42, soft: 0.7, loud: 1.12, high: 1.07, low: 0.92 },
  /** The umpire's breath: seconds after a mark, after a score, and after a set shot is paid. */
  whistle: { mark: 0.16, plain: 0.55, score: 0.75, behind: 0.6 },
  /** Studs in the run-up, seconds apart, and how much closer together the last are. */
  step: { every: 0.36, last: 0.23 },
  /** The crowd wants him pinged when he has been held this long, seconds, if he had it this long before that. One in `skip` they let go. */
  ball: { held: 0.35, prior: 0.7, skip: 4, theirs: 0.35 },
  /** A man out of a pack is back on the grass this long after the ball came, seconds. */
  land: 0.42,
  horns: { from: 0.7, over: 3.2, cars: 5, away: 2, soft: 0.5, bell: 1.1 },
  /** Magpies: in each stretch this long, seconds, one moment they would sing if it is quiet enough to and nothing has happened for `since`. A pair answers `mate` seconds later. */
  bird: { every: 28, calm: 0.16, mate: 2.3, since: 0.8 },
  /** At this speed and over a sound goes; above `most` it is only the siren, over a crowd turned down to `far`. */
  skim: { handball: 2, gather: 2, turf: 2, land: 2, step: 2, tap: 2, pip: 2, magpie: 2, magpieMate: 2 } as Readonly<Partial<Record<SoundName, number>>>,
  most: 2,
  far: 0.35,
  crowd: {
    murmur: 0.6,
    /** While it is dead they look for the pie van. */
    slack: 0.5,
    /** The ball `from` metres up the ground to `to`: they get louder. How loud for the home side, how loud for theirs, and with nobody in control. */
    near: { from: 54, to: 82, home: 0.62, away: 0.34, loose: 0.8 },
    /** A pack: how much of an "ooohhh" by how many are going up, and what it loses a long way from goal. */
    pack: { two: 0.42, three: 0.75, more: 1, lead: 0.7, middle: 0.7 },
    /** A home set shot: they shut up. */
    hush: { murmur: 0.3, over: 1.2 },
    /** An away one: they don't. */
    jeer: 0.34,
    /** The ball in the air at goal. */
    rise: { urge: 0.5, ooh: 0.62, away: 0.55 },
    /** The last of it with a goal in it. */
    tense: 0.14,
    late: 60,
    /** After the siren, seconds: as long as they are out there, and then to the car. */
    end: { hold: 4.5, fade: 4, away: 0.3 },
  },
} as const;

const ticksIn = (s: number): number => Math.round(s / TICK_S);
const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
/** 0 at `a`, 1 at `b`, with no corners. */
const ease = (a: number, b: number, v: number): number => {
  const k = clamp01((v - a) / (b - a));
  return k * k * (3 - 2 * k);
};
/** A number from 0 to 1 that is always the same for the same words. */
const chance = (text: string): number => seedOf(text) / 4294967296;

// ── The sounds ───────────────────────────────────────────────────────────────

/** What one frame of the picture has in it to hear: the time on screen, in ticks, and the last whole tick it has reached. */
export interface Heard { time: number; snap: AussieSnapshot }
type Add = (name: SoundName, gain?: number, o?: Partial<Pick<Cue, 'delay' | 'pan' | 'rate'>>) => void;

/** Who lives here: the same ground has the same cars and the same birds every week. */
export type Town = string;

/**
 * The sounds due after `was` and up to `now`, into `out`. `history` is every event so far, oldest first;
 * one counts when the picture reaches its tick.
 */
export function cuesBetween(was: Heard, now: Heard, history: readonly AussieEvent[], town: Town = '', out: Cue[] = []): Cue[] {
  out.length = 0;
  if (now.time <= was.time) return out;
  const add: Add = (name, gain = 1, o = {}) => {
    // One blast a frame, however many things ended on it.
    if ((name === 'whistle' || name === 'pip') && out.some((c) => c.name === 'whistle')) return;
    out.push({ name, gain, delay: 0, pan: 0, rate: 1, ...o });
  };
  const due = (tick: number): boolean => was.time < tick && tick <= now.time;

  let first = history.length;
  while (first > 0 && history[first - 1]!.tick > was.time) first--;
  for (let k = first; k < history.length && history[k]!.tick <= now.time; k++) eventCues(history, k, now.snap, town, add);

  const s = now.snap;
  for (const m of s.men) if (m.act) actCues(m, s, history, due, add);
  ballCues(was.snap.ball, s, history, due, add);
  if (s.shot) {
    // He runs in, and it is so quiet you can hear it.
    const { every, last } = SOUND.step;
    const run = s.men[s.shot.by]!.act;
    let at = s.shot.leaves * TICK_S - last;
    for (let i = 0; run?.kind === 'set-run' && at >= run.from * TICK_S; i++) {
      if (due(Math.round(at / TICK_S))) add('step', 1 - i * 0.07, { pan: i % 2 ? 0.08 : -0.08 });
      at -= Math.min(every, last + i * 0.03);
    }
  }
  birds(now, history, due, town, add);
  return out;
}

/** One kick: which boot, and how much of it. */
function boot(e: AussieEvent, hurried: boolean, add: Add): void {
  const { near, far, most, soft, loud, high, low } = SOUND.boot;
  const metres = e.metres ?? near;
  const k = clamp01((metres - near) / (most - near));
  add(hurried ? 'snap' : metres >= far ? 'bomb' : 'boot', soft + (loud - soft) * k, { rate: high + (low - high) * k });
}

function eventCues(history: readonly AussieEvent[], k: number, s: AussieSnapshot, town: Town, add: Add): void {
  const e = history[k]!;
  const act = e.man === null ? null : s.men[e.man]!.act;
  const along = (kind: AussieEvent['kind']): boolean => history.some((x) => x.tick === e.tick && x.kind === kind);
  const { whistle } = SOUND;
  switch (e.kind) {
    case 'bounce': case 'ball-up': return add('slam');
    case 'tap': return add('tap');
    case 'kick': return boot(e, act?.kind === 'snap', add);
    case 'shot': return boot(e, e.how === 'snap', add);
    case 'handball': return add('handball', e.away ? 1.2 : 1);
    case 'mark':
      add(e.grab ? 'grab' : act?.kind === 'chest' ? 'chest' : 'mark', e.contested ? 1.15 : 0.85);
      // A set shot gets the long one instead.
      return along('set-shot') ? undefined : add('pip', e.contested ? 1 : 0.7, { delay: whistle.mark });
    case 'set-shot': return add('whistle', 0.85, { delay: whistle.plain });
    case 'spoil': return add('spoil', 1.1);
    case 'drop': return add('drop');
    case 'gather': return add('gather', e.contested ? 1.25 : 0.8);
    case 'run-bounce': return add('runBounce');
    // He got it away, or they both go down.
    case 'tackle': return e.away ? undefined : add('fall');
    case 'out':
      if (e.side === 'home' && triedForGoal(history, k)) add('groan', 0.85);
      return add('whistle');
    case 'behind':
      if (e.side === 'home') add('groan', 0.8);
      return add('pip', 1, { delay: whistle.behind });
    case 'goal':
      add('whistle', 1, { delay: whistle.score });
      if (e.side === 'home') {
        horns(`${town}:${e.tick}`, SOUND.horns.cars, 1, add);
        return add('cowbell', 1, { delay: SOUND.horns.bell, pan: -0.55 });
      }
      add('groan', 1, { delay: 0.12 });
      return horns(`${town}:${e.tick}`, SOUND.horns.away, SOUND.horns.soft, add);
    // It goes once: on the clock when somebody still has his kick, and with the end of it when nobody has.
    case 'quarter-start': case 'quarter-end': case 'time': return add('siren');
    case 'end':
      if (!history.some((x) => x.kind === 'time' && x.tick <= e.tick)) add('siren');
      // Both ends of the ground, over the top of it.
      return e.score && points(e.score.home) > points(e.score.away) ? horns(`${town}:end`, SOUND.horns.cars, 1, add, 1.4) : undefined;
    default:
  }
}

/** The home side has just had a shot, and that was where it went. */
function triedForGoal(history: readonly AussieEvent[], k: number): boolean {
  for (let i = k - 1; i >= 0 && history[k]!.tick - history[i]!.tick < ticksIn(3); i--) if (history[i]!.kind === 'shot') return history[i]!.side === 'home';
  return false;
}

const CARS: readonly SoundName[] = ['ute', 'wagon', 'truck', 'hatch', 'sedan'];
/** The cars along the fence, each when its driver gets to it, from wherever he parked. */
function horns(key: string, cars: number, gain: number, add: Add, wait = 0): void {
  const { from, over } = SOUND.horns;
  const at = seedOf(key) % CARS.length;
  for (let i = 0; i < cars; i++) {
    const late = i === 0 ? 0 : over * ((i + chance(`${key}:late:${i}`) - 0.5) / cars);
    add(CARS[(at + i) % CARS.length]!, gain * (0.65 + 0.35 * chance(`${key}:near:${i}`)), {
      delay: wait + from + late,
      pan: ((i * 2 + 1) % 5) / 2.5 - 0.8,
      rate: 0.96 + 0.08 * chance(`${key}:tune:${i}`),
    });
  }
}

/** What a man is in the middle of, from its moment on: before that it would be telling. */
function actCues(m: ManView, s: AussieSnapshot, history: readonly AussieEvent[], due: (tick: number) => boolean, add: Add): void {
  const act = m.act!;
  if (act.kind === 'tackle') {
    if (due(act.hit)) add('tackle', 1);
    // He has him, and he has still got it.
    const shout = act.hit + ticksIn(SOUND.ball.held);
    if (due(shout) && act.with !== null && s.ball.kind === 'held' && s.ball.by === act.with && hadHisChance(history, act.hit) && seedOf(`ball:${act.hit}`) % SOUND.ball.skip) add('ball', m.side === 'home' ? 1 : SOUND.ball.theirs);
  }
  // Whoever went highest comes down with a bump, once a pack.
  if ((act.kind === 'grab' || act.kind === 'spoil') && due(act.hit + ticksIn(SOUND.land))) add('land', act.kind === 'grab' ? 1.2 : 0.8);
}

/** He had time to get rid of it before they got to him. */
function hadHisChance(history: readonly AussieEvent[], grabbed: number): boolean {
  let i = history.length - 1;
  while (i >= 0 && (history[i]!.tick > grabbed || !['mark', 'gather', 'handball', 'tap'].includes(history[i]!.kind))) i--;
  return i >= 0 && (grabbed - history[i]!.tick) * TICK_S >= SOUND.ball.prior;
}

/** The ball on grass: each hop of one that is bouncing along, and one that nobody got to. */
function ballCues(old: BallView, s: AussieSnapshot, history: readonly AussieEvent[], due: (tick: number) => boolean, add: Add): void {
  const b = s.ball;
  if (b.kind === 'air' && b.hops > 0) {
    // As snapshot.ts bounces it: down in half a hop, then a hop at a time.
    for (let n = 0; n <= b.hops; n++) if (due(b.t0 + Math.round((b.ticks * (n + 0.5)) / (b.hops + 0.5)))) add('turf', 0.95 * 0.68 ** n, { rate: 1 + n * 0.05 });
    // A kick that came straight down on it.
    if (b.z0 < 0.3 && due(b.t0) && old.kind === 'air' && !history.some((e) => e.tick === b.t0 && e.kind === 'spoil')) add('turf', 1.3, { rate: 0.94 });
  }
  if (b.kind === 'loose' && old.kind === 'air' && old.hops === 0 && s.phase === 'play' && due(old.t0 + old.ticks)) add('turf', 0.8);
}

/** Magpies sing when nobody else is making a noise: before the first bounce, while a man lines one up, on a slow afternoon. */
function birds(now: Heard, history: readonly AussieEvent[], due: (tick: number) => boolean, town: Town, add: Add): void {
  const { every, calm, mate, since } = SOUND.bird;
  const long = ticksIn(every);
  const slot = Math.floor(now.time / long);
  // The first one is up before the ball is.
  const at = slot === 0 ? 3 : slot * long + Math.floor(chance(`${town}:bird:${slot}`) * long * 0.85);
  if (!due(at) || now.snap.contest || history.some((e) => e.tick > 0 && e.tick <= now.time && now.time - e.tick < ticksIn(since))) return;
  const c = crowdAt(now.snap, history, now.time);
  if (Math.max(c.urge, c.roar, c.clap, c.ooh) > calm) return;
  const pan = chance(`${town}:tree:${slot}`) * 1.4 - 0.7;
  add('magpie', 0.7 + 0.3 * chance(`${town}:how:${slot}`), { pan });
  if (chance(`${town}:pair:${slot}`) < 0.6) add('magpieMate', 0.8, { pan: -pan, delay: mate });
}

/** The match is over, on the siren: there is only the noise of it to come. */
export const sirenGone = (s: AussieSnapshot): boolean => s.finished || (s.clock !== null && s.phase === 'dead' && s.reason === 'time');

/** Whether a sound is still worth making with the match at `speed`. */
export const audibleAt = (name: SoundName, speed: number): boolean => name === 'siren' || (speed <= SOUND.most && speed < (SOUND.skim[name] ?? Infinity));

// ── The crowd ────────────────────────────────────────────────────────────────

/** How loud, seconds to get there, to stay there and to die away. `after`: seconds before it starts. */
interface Shape { loop: LoopName; level: number; attack: number; hold: number; release: number; after?: number }
const noise = (loop: LoopName, level: number, attack: number, hold: number, release: number, after = 0): Shape => ({ loop, level, attack, hold, release, after });
/** The longest any of it lasts, seconds. */
const MEMORY = 13;

/** What a thing does to them. It is the home side's ground: a busload came for the others. */
function reaction(e: AussieEvent, late: boolean): readonly Shape[] | null {
  const home = e.side === 'home';
  switch (e.kind) {
    case 'goal': {
      const winner = late && e.score ? Math.abs(points(e.score.home) - points(e.score.away)) <= 6 : false;
      return home
        ? // Whoever was already up, then the whole ground.
          [noise('ooh', 0.6, 0, 0.05, 0.4), noise('roar', 0.78, 0.14, 1, 2), noise('roar', 1, winner ? 0.6 : 1.3, winner ? 3.6 : 1.1, 4.2), noise('clap', 0.75, 1, 2.6, 3.5, 0.9), noise('urge', 0.6, 0.8, 4, 4.5)]
        : [noise('ooh', 0.3, 0, 0.05, 0.3), noise('roar', 0.3, 0.35, 0.8, 1.8), noise('clap', 0.22, 0.5, 1, 2, 0.7)];
    }
    case 'behind': return home ? [noise('ooh', 0.6, 0, 0.12, 0.5), noise('clap', 0.4, 0.5, 0.9, 1.8, 0.8)] : [noise('roar', 0.3, 0.2, 0.4, 1.2), noise('clap', 0.35, 0.3, 0.8, 1.6, 0.3)];
    case 'mark':
      if (e.grab) return home ? [noise('roar', 0.88, 0.09, 1.1, 2.6), noise('clap', 0.65, 0.5, 1.5, 2.4, 0.5)] : [noise('roar', 0.5, 0.1, 0.7, 2), noise('clap', 0.4, 0.5, 1, 2, 0.5)];
      if (e.contested || e.intercept) return home ? [noise('roar', 0.48, 0.12, 0.4, 1.4), noise('clap', 0.42, 0.3, 0.8, 1.6, 0.25)] : [noise('roar', 0.16, 0.15, 0.2, 0.9)];
      return home ? [noise('clap', 0.22, 0.25, 0.4, 1, 0.2)] : null;
    case 'set-shot': return home ? [noise('roar', 0.5, 0.15, 0.4, 1.3), noise('clap', 0.4, 0.3, 0.6, 1.4, 0.3)] : null;
    case 'spoil': return home ? [noise('roar', 0.36, 0.1, 0.25, 1.1), noise('clap', 0.26, 0.25, 0.5, 1.1, 0.2)] : [noise('ooh', 0.3, 0.08, 0.15, 0.7)];
    case 'drop': return [noise('ooh', home ? 0.45 : 0.25, 0.08, 0.2, 0.8)];
    case 'tackle': return home ? (e.away ? [noise('urge', 0.4, 0.1, 0.2, 0.9)] : [noise('roar', 0.5, 0.12, 0.5, 1.5), noise('clap', 0.3, 0.3, 0.5, 1.2, 0.3)]) : null;
    case 'rebound': return home ? [noise('urge', 0.42, 0.5, 0.6, 1.6), noise('clap', 0.3, 0.4, 0.6, 1.4, 0.2)] : null;
    case 'run-bounce': return home ? [noise('urge', 0.4, 0.3, 0.8, 1.4)] : null;
    case 'bounce': return [noise('urge', 0.24, 0.3, 0.8, 1.8)];
    // The siren, and he still has his kick.
    case 'time': return [noise('ooh', 0.6, 0.2, 0.6, 1.6), noise('urge', 0.4, 0.3, 0.8, 1.6)];
    default: return null;
  }
}
const shaped = (x: Shape, age: number): number => {
  const t = age - (x.after ?? 0);
  if (t <= 0) return 0;
  if (t < x.attack) return x.level * ease(0, x.attack, t);
  const left = 1 - clamp01((t - x.attack - x.hold) / x.release);
  return x.level * left * left * (1.6 - 0.6 * left);
};

/** The last of it, with a kick in it. */
function tight(m: AussieSnapshot): boolean {
  if (m.finished || !m.clock || Math.abs(points(m.score.home) - points(m.score.away)) > 6) return false;
  return m.clock.quarter >= m.clock.quarters && m.clock.left < SOUND.crowd.late;
}

/** What the crowd is up to at `time` ticks. */
export function crowdAt(m: AussieSnapshot, history: readonly AussieEvent[], time: number, out: Crowd = quiet()): Crowd {
  const c = SOUND.crowd;
  const live = m.phase === 'play' || m.phase === 'bounce' || m.phase === 'throw-in' || m.phase === 'ball-up' || m.phase === 'kick-in' || m.phase === 'free';
  out.murmur = live ? c.murmur : c.slack;
  out.urge = out.ooh = out.roar = out.clap = 0;
  const late = tight(m);

  if (m.shot) lining(m, time, out);
  else if (m.ball.kind === 'air' && m.ball.what === 'shot' && live) watching(m, m.ball, history, time, out);
  else if (live) {
    out.urge = excitement(m, time);
    out.ooh = flying(m, time);
  }
  if (late && live && out.murmur >= c.murmur) out.urge = Math.min(1, out.urge + c.tense);

  for (let i = history.length - 1; i >= 0; i--) {
    const e = history[i]!;
    const age = (time - e.tick) * TICK_S;
    if (age < 0) continue;
    if (age > MEMORY) break;
    for (const x of reaction(e, late) ?? []) out[x.loop] = Math.max(out[x.loop], shaped(x, age));
  }
  // They talk louder over a noise of their own.
  out.murmur = clamp01(out.murmur + 0.18 * out.urge);
  return out;
}

/** He is lining one up: at home they hush, and for one of theirs they do what they can. */
function lining(m: AussieSnapshot, time: number, out: Crowd): void {
  const { hush, jeer, murmur } = SOUND.crowd;
  const { shot } = m;
  if (m.men[shot!.by]!.side === 'home') out.murmur = murmur + (hush.murmur * murmur - murmur) * ease(0, hush.over, (time - shot!.start) * TICK_S);
  else out.urge = jeer * ease(shot!.start, shot!.leaves, time);
}

/** Watching it go: up from the hush, or, for one off a man on the run, from whatever they were already yelling. The same for one that is dead straight as for one that is not. */
function watching(m: AussieSnapshot, b: Extract<BallView, { kind: 'air' }>, history: readonly AussieEvent[], time: number, out: Crowd): void {
  const { hush, murmur, rise } = SOUND.crowd;
  const k = clamp01((time - b.t0) / b.ticks) ** 1.4;
  const size = b.side === 'home' ? 1 : rise.away;
  const hushed = b.side === 'home' && history.some((e) => e.kind === 'set-shot' && e.man === b.by && e.tick < b.t0 && (b.t0 - e.tick) * TICK_S < 12);
  out.murmur = murmur * (hushed ? hush.murmur + (1 - hush.murmur) * k : 1);
  out.urge = Math.max(rise.urge * k * size, hushed ? 0 : excitement(m, time) * (1 - 0.5 * k));
  // One dropping short has men under it, and they go up for it like any other.
  out.ooh = Math.max(flying(m, time), rise.ooh * k * size);
}

/** How far up the ground it is, and who it is good for. */
function excitement(m: AussieSnapshot, time: number): number {
  const { from, to, home, away, loose } = SOUND.crowd.near;
  const up = (x: number): number => (m.attack.home === 1 ? x : LENGTH - x);
  const at = (x: number): number => Math.max(home * ease(from, to, up(x)) * (m.possession === 'home' ? 1 : loose), away * ease(from, to, LENGTH - up(x)));
  const b = m.ball;
  const here = at(ballPlace(b, time, m.men).at.x);
  // A long one going in: they are ahead of the ball.
  return b.kind === 'air' && b.what === 'kick' ? Math.max(here, at(b.to.x) * clamp01((time - b.t0) / b.ticks)) : here;
}

/** "Ooohhh": a few going up for it, from both sides. It grows until the ball gets there. */
function flying(m: AussieSnapshot, time: number): number {
  const c = m.contest;
  if (!c || c.kind !== 'mark' || new Set(c.men.map((id) => m.men[id]!.side)).size < 2) return 0;
  const { two, three, more, lead, middle } = SOUND.crowd.pack;
  const size = c.men.length === 2 ? two : c.men.length === 3 ? three : more;
  const close = Math.abs(c.at.x - LENGTH / 2) > 20 ? 1 : middle;
  return size * close * ease(0, 1.05, 1 - ((c.lands - time) * TICK_S) / lead);
}

/** The crowd `seconds` after the siren, from what they were doing when it went: the winners' noise, then they go and find the car. */
export function crowdAfter(winner: Side | null, seconds: number, then: Readonly<Crowd> = quiet(), out: Crowd = quiet()): Crowd {
  const { hold, fade, away } = SOUND.crowd.end;
  const left = 1 - clamp01((seconds - hold) / fade);
  const up = ease(0, 0.8, seconds);
  const go = (loop: LoopName, to: number): void => void (out[loop] = (then[loop] + (to - then[loop]) * up) * left);
  go('murmur', SOUND.crowd.murmur);
  go('urge', winner === 'home' ? 0.6 : 0.2);
  go('ooh', 0);
  go('roar', winner === 'home' ? 1 : winner === 'away' ? away : 0);
  go('clap', winner === 'home' ? 0.75 : 0.4);
  return out;
}
