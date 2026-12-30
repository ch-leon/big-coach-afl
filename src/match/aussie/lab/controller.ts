// src/match/aussie/lab/controller.ts — the lab without a screen: a Runner on an AussieSim, the
// coach's swaps as an input log, and the two ways a moment is passed around. A link has it all in the
// address; a Flag code has no field for swaps or knobs, so they ride at the head of its note and come off
// again when it is loaded. You coach the home side. This is the HUD's CoachHost.
import { Runner } from '../../core/engine';
import { decodeFlag, encodeFlag } from '../../core/flag';
import { hashQuery, knobsText, parseKnobs, parseRunPoint, runPointParams } from '../../lab/runControl';
import { boardOf, previewCall, previewSwap, type CallPreview, type SwapPreview } from '../board';
import type { Side } from '../ground';
import { addInput, parseSwaps, swapProblem, swapsText, type SwapInput } from '../inputs';
import { DEFAULT_AWAY, DEFAULT_HOME, type TeamSheet } from '../sheets';
import { AussieSim } from '../sim';
import type { AussieSnapshot, CallKind } from '../snapshot';
import type { CoachHost, Weather } from '../view/contracts';
import { clubMatch, isClub } from './clubs';

export const AUSSIE_LAB_HASH = '#aussielab';
export const isAussieLabHash = (hash: string): boolean => hash === AUSSIE_LAB_HASH || hash.startsWith(`${AUSSIE_LAB_HASH}?`);
export const SKIES: readonly Weather[] = ['fine', 'dusk', 'rain'];

export interface AussieLabParams {
  seed: number;
  home: string;
  away: string;
  tick: number;
  swaps: readonly SwapInput[];
  /** Knob overrides by name (`knobs=mark.attacker:34`), as the tuning reference has them. */
  knobs?: Record<string, number>;
  /** What the sky is doing. Only the picture knows; the ball is no wetter. */
  sky?: Weather;
}

/** The match a bare `#aussielab` opens on: goals at both ends early, the lead going back and forth, and a winner in the last minute. */
export const FIRST_MATCH = 395;

type Extras = Pick<AussieLabParams, 'swaps' | 'knobs' | 'sky'>;
function extras(swaps: string | null, knobs: string | null, sky: string | null): Extras {
  const k = parseKnobs(knobs);
  const w = SKIES.find((x) => x === sky && x !== 'fine');
  return { swaps: parseSwaps(swaps), ...(k && { knobs: k }), ...(w && { sky: w }) };
}
/** Everything but where and when, as `name=value` pairs. */
const pairs = (p: Extras): [string, string][] => [
  ...(p.swaps.length ? [['swaps', swapsText(p.swaps)] as [string, string]] : []),
  ...(p.knobs && Object.keys(p.knobs).length ? [['knobs', knobsText(p.knobs)] as [string, string]] : []),
  ...(p.sky && p.sky !== 'fine' ? [['sky', p.sky] as [string, string]] : []),
];

/** The match a Flag code points at, or null when it is not one of ours. */
export function flagParams(code: string): AussieLabParams | null {
  const f = decodeFlag(code);
  if (!f || !isClub(f.home) || !isClub(f.away)) return null;
  const note = new URLSearchParams(f.note);
  return { seed: Math.max(1, f.seed), home: f.home, away: f.away, tick: f.tick, ...extras(note.get('swaps'), note.get('knobs'), note.get('sky')) };
}

/** `#aussielab`, `#aussielab?seed=7&home=bay&away=mallee&tick=1200&swaps=120.0.11` or `#aussielab?flag=aussie1:…`. */
export function parseAussieHash(hash: string): AussieLabParams {
  const sp = hashQuery(hash);
  const flagged = flagParams(sp.get('flag') ?? '');
  if (flagged) return flagged;
  sp.delete('flag');
  const p = parseRunPoint(sp, { home: DEFAULT_HOME, away: DEFAULT_AWAY });
  return {
    seed: sp.has('seed') ? p.seed : FIRST_MATCH, tick: p.tick,
    home: isClub(p.home) ? p.home : DEFAULT_HOME, away: isClub(p.away) ? p.away : DEFAULT_AWAY,
    ...extras(sp.get('swaps'), sp.get('knobs'), sp.get('sky')),
  };
}

export class AussieLab implements CoachHost {
  readonly side: Side = 'home';
  readonly teams: Readonly<Record<Side, TeamSheet>>;
  readonly runner: Runner<AussieSnapshot>;
  private readonly swaps: SwapInput[];

  constructor(readonly params: AussieLabParams, onStep?: (r: Runner<AussieSnapshot>) => void) {
    this.swaps = [...params.swaps];
    this.teams = clubMatch(params.home, params.away);
    this.runner = new Runner((seed) => new AussieSim(this.teams.home, this.teams.away, seed, this.swaps), params.seed);
    this.runner.onStep = () => onStep?.(this.runner);
    if (params.tick) this.seek(params.tick);
  }

  get tick(): number {
    return this.runner.tick;
  }
  get snap(): AussieSnapshot {
    return this.runner.cur;
  }
  play(): void {
    this.runner.play();
  }
  step(): void {
    this.runner.step();
  }
  seek(tick: number): void {
    this.runner.seek(tick);
  }
  inputs(): readonly SwapInput[] {
    return this.swaps;
  }

  pending(): readonly [number, number] | null {
    const now = this.swaps.filter((s) => s.tick === this.tick && s.tick > 0 && !s.call).pop();
    if (now) return now.cancel ? null : [now.a, now.b];
    return this.snap.pending[this.side];
  }
  board(side: Side): number[] {
    return boardOf(this.snap.men, side);
  }
  preview(a: number, b: number): SwapPreview {
    return previewSwap(this.teams.home, this.board('home'), this.teams.away, this.board('away'), a, b);
  }

  private write(input: Omit<SwapInput, 'tick' | 'side'>): void {
    const { tick } = this;
    // The sim reads this very list as it goes, so it is changed in place.
    this.swaps.splice(0, this.swaps.length, ...addInput(this.swaps, { tick, side: this.side, ...input }));
    // Before the first bounce the board is still the starting one, so build it in.
    if (tick === 0) this.keepGoing(() => this.seek(0));
  }
  swap(a: number, b: number): string | null {
    const { finished, clock } = this.runner.cur;
    const problem = finished || clock?.left === 0 ? 'The siren has gone.' : swapProblem(a, b);
    if (!problem) this.write({ a, b });
    return problem;
  }
  cancel(): void {
    if (this.pending()) this.write({ a: 0, b: 0, cancel: true });
  }

  call(kind: CallKind | null): string | null {
    const { finished, clock } = this.runner.cur;
    if (finished || clock?.left === 0) return 'The siren has gone.';
    if (kind !== this.calling()) this.write({ a: 0, b: 0, call: kind ?? 'drop' });
    return null;
  }
  calling(): CallKind | null {
    const now = this.swaps.filter((s) => s.tick === this.tick && s.call).pop()?.call;
    return now ? (now === 'drop' ? null : now) : (this.snap.calls?.[this.side]?.kind ?? null);
  }
  previewCall(kind: CallKind): CallPreview {
    return previewCall(kind, this.side, this.teams, this.snap);
  }

  /** Seeking stops the clock. Do it and leave the match playing, or not, as it was. */
  keepGoing(seek: () => void): void {
    const { playing } = this.runner;
    seek();
    if (playing && !this.runner.finished) this.play();
  }
  /** On or back by some ticks. */
  nudge(ticks: number): void {
    this.keepGoing(() => this.seek(this.tick + ticks));
  }
  /** On to the next tick that is `wanted`, less a run-up so it is seen to happen. False, and back where we were, when there is none left. */
  jump(wanted: (s: AussieSnapshot) => boolean, runUp = 0): boolean {
    const from = this.tick;
    let found = false;
    this.keepGoing(() => {
      this.runner.skipUntil((s) => (found = wanted(s)));
      if (!found) this.seek(from);
      else if (runUp) this.seek(Math.max(0, this.tick - runUp));
    });
    return found;
  }

  private at(): AussieLabParams {
    return { ...this.params, seed: this.runner.seed, tick: this.tick, swaps: this.swaps };
  }
  /** The address of this moment: teams, seed, tick, every swap so far, any knobs and the sky. */
  hash(at = true): string {
    const p = this.at();
    const sp = runPointParams({ seed: p.seed, home: p.home, away: p.away, ...(at ? { tick: p.tick } : {}) });
    for (const [k, v] of pairs(p)) sp.set(k, v);
    return `${AUSSIE_LAB_HASH}?${sp.toString()}`;
  }
  /** The same moment as a short code, for where a link would go nowhere. */
  flag(): string {
    const p = this.at();
    return encodeFlag({ seed: p.seed, tick: p.tick, home: p.home, away: p.away, note: new URLSearchParams(pairs(p)).toString() });
  }
}
