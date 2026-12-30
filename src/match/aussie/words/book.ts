// src/match/aussie/words/book.ts — what the box writes down as the match goes: who is standing whom, how
// a side came by the ball, everybody's day, the scoreboard, and what each swap has done at both ends of
// the ground. Built from the event log and the team sheets and nothing else, so the same log always gives
// the same book. The two voices (moments.ts, remarks.ts) and the paper (report.ts) all read from it.
import { TICK_S } from '../../core/engine';
import { AUSSIE } from '../knobs';
import { CENTRE, HALF_GOAL, HALF_MOUTH, goalOf, otherSide, upfield, type Side } from '../ground';
import { ON_GROUND, SPOTS } from '../sheets';
import { points, type AussieEvent, type AussieSnapshot, type CallKind, type Line } from '../snapshot';
import type { Vec } from '../../core/vec';
import { SIDES, sideOf } from './names';

export type Zone = 'back' | 'ruck' | 'mid' | 'forward';
/** Which end of the board a spot is. */
export const zoneOf = (spot: number): Zone => (spot < 4 ? 'back' : spot === 4 ? 'ruck' : spot < 8 ? 'mid' : 'forward');
export const metresToGoal = (side: Side, at: Vec): number => {
  const g = goalOf(side);
  return Math.sqrt((at.x - g.x) * (at.x - g.x) + (at.y - g.y) * (at.y - g.y));
};

/** What the box has to say about a goal, a kick or a place on the ground. Metres are the ground's own. */
export const BOOK = {
  /** A chain that starts this near its own goal and ends in a goal went from one end to the other. */
  coastFrom: 30,
  /** Ticks after hands on it that a ball on the ground is still crumbs: three seconds. */
  crumb: Math.round(3 / TICK_S),
  /** Seconds of the clock left that are the last of it. */
  late: 60,
  /** Ticks after the last of Go long's kicks that a mark or a goal is still off it: ten seconds, for a set shot. */
  lands: Math.round(10 / TICK_S),
  /** A behind this close to the big stick, and this close to the little one. */
  shaved: 0.9,
  barely: 1.3,
} as const;

/** What a man, or the man on him, has done over some stretch of the match. */
export interface Tally { marks: number; goals: number; spoils: number }
const nothing = (): Tally => ({ marks: 0, goals: 0, spoils: 0 });

export interface Day extends Tally {
  behinds: number;
  contested: number;
  cuts: number;
  tackles: number;
  taps: number;
  /** Kicks, handballs and shots. */
  touches: number;
  /** Times he has beaten a man in the air, by the other man. */
  over: Map<number, number>;
}
const newDay = (): Day => ({ ...nothing(), behinds: 0, contested: 0, cuts: 0, tackles: 0, taps: 0, touches: 0, over: new Map() });

/** One of the two men in a swap, from the stoppage he took his new spot at: what he has done since, who he found there, and what each man has done while standing him. */
export interface Moved { man: number; was: number; now: number; own: Tally; met: number; foes: Map<number, Tally> }
export const doneBy = (m: Moved, foe: number): Tally => m.foes.get(foe) ?? nothing();
export interface Swap {
  tick: number;
  /** Seconds of play before it. */
  at: number;
  side: Side;
  /** Before the first bounce: the board he starts with. */
  start: boolean;
  /** The one now nearer the goals he is kicking at comes first. */
  ends: readonly [Moved, Moved];
  /** Both back on the magnets they ran out on. */
  home: boolean;
  /** One of them has been moved again: the count is finished. */
  closed: boolean;
}

/** One side with the ball, from the moment it got it. */
export interface Chain {
  side: Side;
  /** How far up the ground it started, and how far it has got. */
  from: number;
  at: number;
  disposals: number;
  switched: boolean;
  /** Straight off a kick the other side had just let go. */
  turnover: boolean;
}

/** From one stoppage to the next, however the ball came back in. */
export interface Spell {
  by: AussieEvent['kind'] | null;
  turnovers: number;
  /** The ball is dead. */
  over: boolean;
  grab: AussieEvent | null;
  /** The last of each that went the way of the man who did it. */
  tackle: AussieEvent | null;
  spoil: AussieEvent | null;
  drop: AussieEvent | null;
}
const newSpell = (by: Spell['by']): Spell => ({ by, turnovers: 0, over: false, grab: null, tackle: null, spoil: null, drop: null });

export interface Score {
  tick: number;
  /** Seconds of play before it, and whether the siren had gone. */
  at: number;
  siren: boolean;
  side: Side;
  man: number | null;
  goal: boolean;
  /** Before it and after it, points. */
  was: Record<Side, number>;
  now: Record<Side, number>;
}

/** One of the coach's three calls, from the moment he makes it. */
export interface Asked { side: Side; kind: CallKind; tick: number; /** Extra back: who dropped back. */ man: number | null; /** When it came off, and why; null while it is on. */ off: { tick: number; why: AussieEvent['why'] } | null }

export class Book {
  readonly days = new Map<number, Day>();
  readonly swaps: Swap[] = [];
  /** Every call either side has made. */
  readonly asked: Asked[] = [];
  readonly scores: Score[] = [];
  readonly score: Record<Side, Line> = { home: { goals: 0, behinds: 0 }, away: { goals: 0, behinds: 0 } };
  /** Goals in a row to one side. */
  run: { side: Side | null; goals: number } = { side: null, goals: 0 };
  /** The most points each side has been behind by. */
  readonly behind: Record<Side, number> = { home: 0, away: 0 };
  spell = newSpell(null);
  /** The one before. */
  previous = newSpell(null);
  /** Bounces in the middle so far. */
  bounces = 0;
  /** Ticks of play, and the bounce it is running from: it stops from a goal to the next bounce, and for nothing else but the siren. */
  private played = 0;
  private running: number | null = null;
  /** The siren has gone, and somebody still has his kick. */
  siren = false;
  /** Whoever got it out of a stoppage, on the tick he does it. */
  cleared: AussieEvent | null = null;
  chain: Chain | null = null;
  /** The last kick or shot, until something comes of it. */
  flight: AussieEvent | null = null;
  /** The last thing anybody did, and the one before: a kick, then the drop, then who swooped. */
  last: AussieEvent | null = null;
  /** The last mark. */
  mark: AussieEvent | null = null;
  /** The last ball off hands in the air. */
  hands: AussieEvent | null = null;
  /** The man going back for a kick, and the tick he starts his run in. */
  lining: { man: number; runs: number; kicks: number } | null = null;
  finished = false;
  private readonly spots: number[];
  /** `start`: the spot each man runs out on. */
  constructor(private readonly start: readonly number[]) {
    this.spots = [...start];
  }

  spotOf(id: number): number {
    return this.spots[id]!;
  }
  /** Who is on a spot now. */
  manOn(side: Side, spot: number): number {
    const from = side === 'home' ? 0 : ON_GROUND;
    return from + this.spots.slice(from, from + ON_GROUND).indexOf(spot);
  }
  /** The man he is standing. */
  opponentOf(id: number): number {
    return this.manOn(otherSide(sideOf(id)), SPOTS[this.spotOf(id)]!.opponent);
  }
  /** Seconds of play up to a tick, the last one written or later. */
  playedAt(tick: number): number {
    return (this.played + (this.running === null ? 0 : tick - this.running)) * TICK_S;
  }
  day(id: number): Day {
    let d = this.days.get(id);
    if (!d) this.days.set(id, (d = newDay()));
    return d;
  }
  points(side: Side): number {
    return points(this.score[side]);
  }
  get margin(): number {
    return Math.abs(this.points('home') - this.points('away'));
  }
  get leader(): Side | null {
    const [h, a] = [this.points('home'), this.points('away')];
    return h === a ? null : h > a ? 'home' : 'away';
  }
  /** The swap a man is in now, and his end of it. */
  movedBy(man: number): { swap: Swap; me: Moved; mate: Moved } | null {
    for (let i = this.swaps.length - 1; i >= 0; i--) {
      const swap = this.swaps[i]!;
      const at = swap.ends.findIndex((e) => e.man === man);
      if (at >= 0) return swap.closed || swap.home ? null : { swap, me: swap.ends[at]!, mate: swap.ends[1 - at]! };
    }
    return null;
  }

  private lastAsked(side: Side): Asked | undefined {
    return this.asked.filter((x) => x.side === side).pop();
  }
  /** What a side is playing to at a tick. The last kick of Go long goes on until something has come of it. */
  askedOf(side: Side, tick: number): Asked | null {
    const a = this.lastAsked(side);
    return a && (!a.off || (a.off.why === 'done' && tick - a.off.tick <= BOOK.lands)) ? a : null;
  }

  write(e: AussieEvent): void {
    const { side, man } = e;
    // A call is the coach's doing: whatever they were in the middle of goes on.
    if (e.kind === 'call') return void this.asked.push({ side: side!, kind: e.call!, tick: e.tick, man, off: null });
    if (e.kind === 'call-off') {
      const a = this.lastAsked(side!);
      if (a) a.off = { tick: e.tick, why: e.why };
      return;
    }
    // Neither is something a man does with the ball: what he was doing goes on.
    if (e.kind === 'time') {
      this.siren = true;
      return this.stop(e.tick);
    }
    if (e.kind === 'clearance') return void (this.cleared = e);
    const day = man === null ? null : this.day(man);
    this.lining = null;
    if (RESTARTS.has(e.kind)) {
      this.previous = this.spell;
      this.spell = newSpell(e.kind);
      this.chain = null;
      this.flight = this.hands = this.mark = null;
    }
    switch (e.kind) {
      case 'bounce':
        this.bounces++;
        this.running = e.tick;
        break;
      case 'swap': return this.swap(e);
      case 'tap':
        day!.taps++;
        if (e.away) this.won(side!, e.at, false);
        break;
      case 'kick':
        day!.touches++;
        this.disposal(side!, e.at);
        if (e.across && this.chain) this.chain.switched = true;
        break;
      case 'handball':
        day!.touches++;
        this.disposal(side!, e.at);
        break;
      case 'shot':
        day!.touches++;
        break;
      case 'mark': {
        const cut = !!e.intercept;
        this.won(side!, e.at, cut);
        day!.marks++;
        if (cut) day!.cuts++;
        if (e.contested) day!.contested++;
        if (e.contested && e.other !== null) this.beat(e);
        if (e.grab) this.spell.grab = e;
        this.mark = e;
        break;
      }
      case 'gather':
        // Off the other side's boot and straight up: that is a turnover too.
        this.won(side!, e.at, this.flight?.kind === 'kick' && this.flight.side !== side);
        break;
      case 'spoil':
        day!.spoils++;
        this.hands = this.spell.spoil = e;
        if (e.other !== null) this.beat(e);
        break;
      case 'drop':
        this.hands = this.spell.drop = e;
        break;
      case 'tackle':
        day!.tackles++;
        if (!e.away) this.spell.tackle = e;
        break;
      case 'set-shot': {
        const s = AUSSIE.shot;
        this.lining = { man: man!, runs: e.tick + Math.round((s.walk + s.sight) / TICK_S), kicks: e.tick + Math.round((s.walk + s.sight + s.runIn) / TICK_S) };
        break;
      }
      case 'goal': case 'behind':
        this.scored(e, e.kind === 'goal');
        break;
      case 'end':
        this.finished = true;
        this.stop(e.tick);
        break;
      default:
    }
    if (DEAD.has(e.kind)) this.spell.over = true;
    this.ledger(e);
    this.flight = e.kind === 'kick' || e.kind === 'shot' ? e : null;
    this.last = e;
  }

  /** Ball to a side, off nobody or off the other lot. */
  private won(side: Side, at: Vec, turnover: boolean): void {
    if (this.chain?.side === side) {
      this.chain.at = Math.max(this.chain.at, upfield(side, at));
      return;
    }
    if (this.chain) this.spell.turnovers++;
    const from = upfield(side, at);
    this.chain = { side, from, at: from, disposals: 0, switched: false, turnover };
  }
  private disposal(side: Side, at: Vec): void {
    this.won(side, at, false);
    this.chain!.disposals++;
  }
  private beat(e: AussieEvent): void {
    const { over } = this.day(e.man!);
    over.set(e.other!, (over.get(e.other!) ?? 0) + 1);
  }

  private scored(e: AussieEvent, goal: boolean): void {
    const side = e.side!;
    const was = { home: this.points('home'), away: this.points('away') };
    this.score[side][goal ? 'goals' : 'behinds']++;
    if (e.score) Object.assign(this.score, { home: { ...e.score.home }, away: { ...e.score.away } });
    if (e.man !== null) this.day(e.man)[goal ? 'goals' : 'behinds']++;
    if (goal) this.run = this.run.side === side ? { side, goals: this.run.goals + 1 } : { side, goals: 1 };
    const now = { home: this.points('home'), away: this.points('away') };
    for (const s of SIDES) this.behind[s] = Math.max(this.behind[s], now[otherSide(s)] - now[s]);
    this.scores.push({ tick: e.tick, at: this.playedAt(e.tick), siren: this.siren, side, man: e.man, goal, was, now });
    if (goal) this.stop(e.tick);
  }
  private stop(tick: number): void {
    this.played += this.running === null ? 0 : tick - this.running;
    this.running = null;
  }

  /** `spots`: where the two of them are now. Each has the other's old one. */
  private swap(e: AussieEvent): void {
    const [a, b] = [e.man!, e.other!];
    const [nowA, nowB] = e.spots!;
    for (const s of this.swaps) if (s.ends.some((m) => m.man === a || m.man === b)) s.closed = true;
    this.spots[a] = nowA;
    this.spots[b] = nowB;
    const moved = (man: number, was: number, now: number): Moved => ({ man, was, now, own: nothing(), met: this.opponentOf(man), foes: new Map() });
    const pair = [moved(a, nowB, nowA), moved(b, nowA, nowB)].sort((x, y) => SPOTS[y.now]!.x - SPOTS[x.now]!.x || x.man - y.man) as [Moved, Moved];
    this.swaps.push({ tick: e.tick, at: this.playedAt(e.tick), side: e.side!, start: this.bounces === 0, ends: pair, home: [a, b].every((m) => this.spots[m] === this.start[m]), closed: false });
  }
  /** Whatever a moved man does, or the man he has picked up, goes against the swap. */
  private ledger(e: AussieEvent): void {
    const { kind, man } = e;
    if (man === null || !(kind === 'mark' || kind === 'goal' || kind === 'spoil')) return;
    const add = (t: Tally): void => {
      if (kind === 'mark') t.marks++;
      if (kind === 'goal') t.goals++;
      if (kind === 'spoil') t.spoils++;
    };
    for (const s of this.swaps) if (!s.closed) for (const m of s.ends) {
      if (m.man === man) add(m.own);
      else if (sideOf(man) !== s.side && this.spotOf(man) === SPOTS[m.now]!.opponent) {
        const t = doneBy(m, man);
        m.foes.set(man, t);
        add(t);
      }
    }
  }
}

/**
 * The first tick of a match, which a Runner's log leaves out: the board as it starts, one swap at a time,
 * and the ball in the middle. Read from where everybody is now, with every swap in the log taken back.
 */
export function openingOf(history: readonly AussieEvent[], cur: AussieSnapshot, start: readonly number[]): AussieEvent[] {
  const spots = cur.men.map((m) => m.spot);
  for (let i = history.length - 1; i >= 0; i--) {
    const { kind, tick, man, other } = history[i]!;
    if (kind === 'swap' && tick > 0 && tick <= cur.tick) [spots[man!], spots[other!]] = [spots[other!]!, spots[man!]!];
  }
  const at = { ...CENTRE };
  const out: AussieEvent[] = [];
  const now = [...start];
  spots.forEach((spot, id) => {
    const was = now[id]!;
    if (was === spot) return;
    const other = now.findIndex((x, o) => x === spot && sideOf(o) === sideOf(id));
    [now[id], now[other]] = [spot, was];
    out.push({ kind: 'swap', tick: 0, side: sideOf(id), man: id, other, at, spots: [spot, was] });
  });
  return [...out, { kind: 'passage', tick: 0, side: null, man: null, other: null, at }];
}

/** How long a match is, seconds of play. Null with no clock, or one for each quarter. */
export const lengthOf = ({ clock }: AussieSnapshot): number | null => (clock?.quarters === 1 ? AUSSIE.match.length : null);

/** The ball is on its way back in. */
const RESTARTS: ReadonlySet<string> = new Set(['passage', 'throw-in', 'ball-up', 'kick-in', 'free', 'quarter-start']);
/** The ball is dead. */
export const DEAD: ReadonlySet<string> = new Set(['goal', 'behind', 'out', 'end', 'quarter-end']);

/** How a behind missed, from where it crossed the line. */
export function missOf(at: Vec): 'close' | 'wide' | 'plain' {
  const off = Math.abs(at.y - CENTRE.y);
  return off < HALF_GOAL + BOOK.shaved ? 'close' : off > HALF_MOUTH - BOOK.barely ? 'wide' : 'plain';
}
