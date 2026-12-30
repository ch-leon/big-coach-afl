// src/match/aussie/sound/index.ts — the sound booth: it listens to the picture, frame by frame, and tells
// the player what to sound. It is on only while the match is played: a pause, a step, a seek or a scrub is
// silent, and what was sounding stops. The end of the match is let ring out. Nothing is heard until a tap
// has woken it, and it makes the page no trouble where there is no sound to be had.
import { TICK_S } from '../../core/engine';
import type { Side } from '../ground';
import type { TeamSheet } from '../sheets';
import { points, type AussieEvent, type AussieSnapshot } from '../snapshot';
import { audibleAt, crowdAfter, crowdAt, cuesBetween, quiet, sirenGone, SOUND, type Cue, type Heard } from './cues';
import { readMuted, writeMuted } from './mute';
import { SoundPlayer, type Speaker } from './player';

export { pageSpeaker } from './player';

/** More ticks than this between two frames is a seek or a stall, not play. */
const MOST_TICKS = 14;
/** Making sounds gets this much of a frame, milliseconds: a sliver while the ball is live, more while there is nothing to see. And of the curtain, each time it moves and altogether. */
const WARM_MS = { play: 1.5, still: 6, curtain: 6, curtainMost: 320 } as const;
/** Slow motion is told from how fast the match really goes, evened out over this long, seconds. */
const PACE_OVER = 0.12;
const TAPS = ['pointerup', 'touchend', 'keydown'] as const;

/** What a test, or a browser without one of them, puts in. */
export interface BoothParts {
  speaker?: (asleep: () => void) => Speaker;
  /** Real time, milliseconds. */
  clock?: () => number;
}

/** The first of the sounds, made a little at a time while the curtain is down. Call it each time that moves. */
export function warmUp(speaker: (asleep: () => void) => Speaker): () => void {
  if (readMuted()) return () => {};
  const p = speaker(() => {});
  let left: number = WARM_MS.curtainMost;
  return () => {
    if (left <= 0) return;
    left -= WARM_MS.curtain;
    p.warm(WARM_MS.curtain);
  };
}

export class Booth {
  private readonly speaker: Speaker;
  private readonly clock: () => number;
  private readonly town: string;
  private _muted = readMuted();
  /** Somebody has tapped, so it may come back by itself after a sleep. */
  private woken = false;
  private listening = false;

  private was: Heard | null = null;
  /** The last two pictures handed over: the newer may be a moment ahead of the screen. */
  private shown: AussieSnapshot | null = null;
  private before: AussieSnapshot | null = null;
  private at = 0;
  private pace = 1;
  /** The match was being played, and heard, last frame. */
  private live = false;
  /** Real seconds since the siren was heard, or -1. */
  private ended = -1;
  private readonly cues: Cue[] = [];
  private readonly levels = quiet();
  /** What the crowd was doing when the siren went. */
  private then = quiet();

  /** The crowd is the home side's whoever is coaching, so `_coach` changes nothing. */
  constructor(teams: Readonly<Record<Side, TeamSheet>>, _coach: Side, parts: BoothParts = {}) {
    this.town = teams.home.id;
    this.speaker = (parts.speaker ?? ((asleep) => new SoundPlayer(asleep)))(this.listen);
    this.clock = parts.clock ?? (() => performance.now());
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', this.seen);
  }

  /** Call it inside a tap: browsers let sound start only there. */
  wake(): void {
    this.woken = true;
    if (this._muted) return;
    // If this was not a tap after all, or the browser says no, the next one does it.
    this.listen();
    void this.speaker.resume().then(() => {
      if (this.speaker.running) this.deafen();
    });
  }

  get muted(): boolean {
    return this._muted;
  }
  set muted(muted: boolean) {
    this._muted = muted;
    writeMuted(muted);
    if (muted) this.stop();
    // The button is a tap too.
    else this.wake();
  }

  /**
   * Once a frame, after the match has moved on. `s` is the newest picture and `time` what the screen has
   * reached, in ticks: what is in `s` but not on screen yet is not heard yet.
   */
  sync(s: AussieSnapshot, history: readonly AussieEvent[], time: number, o: { speed: number; playing: boolean }): void {
    const clock = this.clock();
    const dt = this.was ? Math.max(0, (clock - this.at) / 1000) : 0;
    this.at = clock;
    if (this._muted) {
      this.was = null;
      return;
    }
    this.speaker.warm(o.playing && s.phase === 'play' && !s.shot ? WARM_MS.play : WARM_MS.still);

    const { was } = this;
    const now = this.hear(s, time);
    this.was = now;
    const jumped = !was || now.time < was.time || now.time - was.time > MOST_TICKS * Math.max(1, o.speed / 2);
    if (jumped) return this.stop();
    // They are out there a while yet, and whether the match is held for a card or not, so are the crowd.
    if (sirenGone(now.snap)) return this.after(was, now, history, o.speed, dt);
    if (!o.playing) return this.stop();
    if (dt > 0) {
      const going = ((now.time - was.time) * TICK_S) / dt;
      this.pace += (Math.min(1, going) - this.pace) * (1 - Math.exp(-dt / PACE_OVER));
    }
    this.live = true;
    this.sound(was, now, history, o.speed);
    this.stands(crowdAt(now.snap, history, now.time, this.levels), o.speed);
  }

  /** The last whole tick on screen, and the time. No tick follows the last, so that one is heard to its end. */
  private hear(s: AussieSnapshot, time: number): Heard {
    if (s !== this.shown) [this.before, this.shown] = [this.shown, s];
    if (s.finished) return { time: s.tick, snap: s };
    const old = this.before;
    return { time, snap: s.tick > time && old && old.tick <= time ? old : s };
  }

  private after(was: Heard, now: Heard, history: readonly AussieEvent[], speed: number, dt: number): void {
    if (this.live) {
      this.live = false;
      this.ended = 0;
      this.pace = 1;
      this.then = crowdAt(now.snap, history, now.time);
      this.sound(was, now, history, speed);
    } else if (this.ended >= 0) this.ended += dt;
    if (this.ended < 0) return this.stop();
    const { hold, fade } = SOUND.crowd.end;
    if (this.ended >= hold + fade) return this.speaker.hush(); // Everyone has gone home.
    const gap = points(now.snap.score.home) - points(now.snap.score.away);
    this.stands(crowdAfter(gap > 0 ? 'home' : gap < 0 ? 'away' : null, this.ended, this.then, this.levels), 1);
  }

  private sound(was: Heard, now: Heard, history: readonly AussieEvent[], speed: number): void {
    for (const cue of cuesBetween(was, now, history, this.town, this.cues)) if (audibleAt(cue.name, speed)) this.speaker.play(cue);
  }

  /** Run fast, the match is a murmur from the next room. */
  private stands(levels: typeof this.levels, speed: number): void {
    if (speed > SOUND.most) for (const k of Object.keys(levels) as (keyof typeof levels)[]) levels[k] *= SOUND.far;
    // A hair under full pace is a dropped frame, not slow motion.
    this.speaker.crowd(levels, speed >= 1 && this.pace > 0.9 ? 1 : this.pace);
  }

  private stop(): void {
    this.live = false;
    this.ended = -1;
    this.pace = 1;
    this.speaker.hush();
  }

  // ── The page ──

  private readonly tapped = (): void => this.wake();
  /** The browser put the sound to sleep: the next tap anywhere wakes it. */
  private readonly listen = (): void => {
    if (this.listening || !this.woken || typeof window === 'undefined') return;
    this.listening = true;
    for (const t of TAPS) window.addEventListener(t, this.tapped, true);
  };
  private deafen(): void {
    if (!this.listening) return;
    this.listening = false;
    for (const t of TAPS) window.removeEventListener(t, this.tapped, true);
  }
  /** No frames run behind another tab, so nothing else would tell the crowd to stop. */
  private readonly seen = (): void => {
    if (document.hidden) {
      this.stop();
      this.was = null;
      this.speaker.rest();
    } else if (this.woken) this.wake();
  };

  destroy(): void {
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', this.seen);
    this.woken = false;
    this.deafen();
    this.speaker.close();
  }
}
