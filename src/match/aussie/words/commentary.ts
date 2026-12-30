// src/match/aussie/words/commentary.ts — the two in the box: who speaks, when, and in which words. Wal
// calls the play (moments.ts, callerLines.ts) and Deb has the quiet after the whistle (remarks.ts,
// expertLines.ts). Text only.
//
// It works from the event log and nothing else, a tick at a time, on dice of its own: the same match gets
// the same words however it was reached, whether played, stepped or wound back, and a look at the words
// never touches the match. More happens than anybody could say, so every moment has a weight. A line keeps
// the strip long enough to be read, a bigger moment may cut in sooner, and what is waiting goes stale. No
// line comes round again until its moment has used up the rest; a routine one that has used them all goes
// without.
//
// Two silences are on purpose. Nobody starts a sentence in the last second before a kick comes down, nor
// from the moment a man starts his run-up until the ball is off his boot.
import { TICK_S } from '../../core/engine';
import { makeRng } from '../../../utils/rng';
import { AUSSIE } from '../knobs';
import type { Side } from '../ground';
import type { AussieEvent, AussieSnapshot } from '../snapshot';
import type { Called } from '../view/contracts';
import { Book, DEAD, lengthOf, openingOf } from './book';
import { callNews, callView } from './callNews';
import { CALLER_LINES } from './callerLines';
import { EXPERT_LINES, YARNS } from './expertLines';
import { FIT_CHARS, fillLine, hashText } from './fill';
import { callOf, scoreLine, sideFill, type Moment, type Scene, type Weight } from './moments';
import { startSpots, type Teams } from './names';
import { shotView, stockTake, swapNews, swapView, whyRemarks, type Remark } from './remarks';

/** The two in the box: the strip can put a name to a line. */
export const VOICES = { call: 'Wal', colour: 'Deb' } as const;

/** A line as said: which list it came from, and the tick of what it is about. */
export interface Call extends Called { key: string; line: string; of: number }

/** When a thing is worth saying. */
export const CALLS = {
  /** A line stays at least this long, seconds, before one that cannot wait, a bigger one, an equal or a smaller one takes over; and filler waits for a gap. */
  hold: { now: 0.5, bigger: 1.1, equal: 1.6, smaller: 2.2, filler: 2.6 },
  /** Characters read in a second: a line stays until it has been. A bigger moment allows a faster reader. */
  read: 20,
  skim: 25,
  most: 2.8,
  /** What is waiting is dropped after this long, seconds: filler, the rest, Deb, and a big one. */
  stale: { filler: 0.4, play: 1.6, colour: 4, big: 5 },
  /** The last second before a ball comes down is the ball's. A kick can land this far short of where he meant it, metres. */
  hush: 1,
  astray: 7,
  /** Deb lets the whistle go before she starts, seconds; and the swap gets a breath in the middle of play. */
  breath: 1.7,
  aside: 1.2,
  /** Seconds before she comes back to a subject, and before she uses the same sort of line. */
  again: 100,
  gap: 45,
  /** How often, out of a hundred: she has the line as a man goes back for a kick, and passes up something only so-so. */
  shots: 30,
  shy: 25,
  /** A line is never used again within this many. */
  apart: 60,
} as const;

const ticksIn = (s: number): number => Math.round(s / TICK_S);
const LINES: Readonly<Record<'call' | 'colour', Readonly<Record<string, readonly string[]>>>> = { call: CALLER_LINES, colour: EXPERT_LINES };

/** The least time a kick that was meant to go this far hangs, ticks: the sim's own sums, for a miss that drops short. */
export function hangTicks(metres: number): number {
  const k = AUSSIE.kick;
  const peak = metres < k.shortTo ? k.peakShort : metres < k.mediumTo ? k.peakMedium : k.peakLong;
  return ticksIn(Math.max(metres / k.speed, 2 * Math.sqrt((2 * peak) / 9.81)));
}

interface Waiting extends Moment {
  tick: number;
  /** Not before this tick. */
  from: number;
}

export class Commentary {
  private said: Call[] = [];
  private book: Book;
  /** The spot each man runs out on. */
  private readonly outset: readonly number[];
  private tick = -1;
  /** Seconds of play in the match. */
  private length: number | null = null;
  /** Events taken from the log, and the last of them: a log that has changed underneath is another match. */
  private taken = 0;
  private lastTaken: AussieEvent | null = null;
  /** The board at the first bounce, if it was seen: it can still be changed until then. */
  private start = '';
  private waiting: Waiting[] = [];
  private readonly used = new Set<string>();
  /** The tick each of Deb's subjects was last raised on. */
  private readonly told = new Map<string, number>();
  /** Runs on from every event, so two matches part ways as soon as they differ. */
  private mix: number;

  /** `coach`: whose magnets they talk about. `seed`: the match's, so that two matches open differently too. */
  constructor(private readonly teams: Teams, private readonly coach: Side, private readonly seed = 0) {
    this.outset = startSpots(teams);
    this.book = new Book(this.outset);
    this.mix = hashText(`box:${seed}`);
  }

  /** Everything said up to `cur`, oldest first. `history`: every event of the match so far. */
  calls(history: readonly AussieEvent[], cur: AussieSnapshot): readonly Call[] {
    const changed = history.length < this.taken || (this.taken > 0 && history[this.taken - 1] !== this.lastTaken);
    if (changed || cur.tick < this.tick || (cur.tick === 0 && boardOf(cur) !== this.start)) this.reset();
    if (this.tick < 0) {
      this.length = lengthOf(cur);
      if (cur.tick === 0) this.start = boardOf(cur);
      this.tick = 0;
      for (const e of openingOf(history, cur, this.outset)) this.take(e);
      this.speak(0);
    }
    while (this.tick < cur.tick) {
      this.tick++;
      for (; this.taken < history.length && history[this.taken]!.tick <= this.tick; this.taken++) {
        this.lastTaken = history[this.taken]!;
        if (this.lastTaken.tick > 0) this.take(this.lastTaken);
      }
      this.speak(this.tick);
    }
    return this.said;
  }

  private reset(): void {
    this.said = [];
    this.book = new Book(this.outset);
    this.tick = -1;
    this.taken = 0;
    this.lastTaken = null;
    this.waiting = [];
    this.used.clear();
    this.told.clear();
    this.mix = hashText(`box:${this.seed}`);
  }

  // ── What there is to say ──────────────────────────────────────────────────

  private take(e: AussieEvent): void {
    const { book } = this;
    this.mix = hashText(`${this.mix}:${e.kind}:${e.tick}:${e.man ?? ''}`);
    const scene: Scene = { teams: this.teams, coach: this.coach, book, length: this.length, before: { last: book.last, hands: book.hands } };
    book.write(e);
    this.overtaken(e);
    const call = callOf(e, scene);
    // Several magnets can move before the first bounce. One of them is news.
    if (call && !(call.keys[0] === 'swap:start' && this.waiting.some((w) => w.keys[0] === 'swap:start'))) this.add(call, e.tick);

    // The last bounce or so says all the scoreboard needs to.
    if (call?.keys[0]?.startsWith('restart:last')) this.waiting = this.waiting.filter((w) => !w.keys[0]!.startsWith('score:'));

    if (e.kind === 'mark' || e.kind === 'spoil') {
      const news = [swapNews(e, scene), callNews(e, scene)].find((x) => x && this.fresh(x, e.tick));
      if (news) this.remark(news, e.tick, { after: CALLS.aside, keep: 2, weight: 2 });
    }
    // One of them has the line as he goes back, not both.
    if (e.kind === 'set-shot') {
      const waits = this.waiting.some((w) => w.who === 'colour' && w.tick === e.tick);
      const view = waits ? null : shotView(e, scene);
      if (waits || (view!.worth && this.roll(e.tick, 'shot') < CALLS.shots && this.fresh(view!, e.tick))) {
        this.waiting = this.waiting.filter((w) => !w.keys.some((k) => k.startsWith('set:')));
        if (view) this.remark(view, e.tick, { after: 1.4, keep: 1.8, weight: 2 });
      }
    }
    if (e.kind === 'swap') {
      const view = swapView(scene);
      if (view) this.remark(view, e.tick, { after: 3, keep: 3, weight: 2 });
    }
    if (e.kind === 'call') {
      const view = callView(e, scene);
      if (view) this.remark(view, e.tick, { after: 2.2, keep: 5, weight: 2 });
    }
    if (DEAD.has(e.kind) && e.kind !== 'end') {
      // A goal has the walk back to the middle to come. The rest is a throw or a kick away from going again, so it is one or the other.
      const why = this.best(e.kind === 'goal' ? whyRemarks(e, scene) : [...whyRemarks(e, scene), ...stockTake(scene, e.tick)], e.tick);
      if (why) this.remark(why, e.tick, { after: CALLS.breath, keep: CALLS.stale.colour, weight: why.worth >= 7 ? 2 : 1 });
      if (e.kind === 'quarter-end') this.add({ keys: ['break'], weight: 1, who: 'colour', fill: {}, after: 3, keep: 6 }, e.tick);
      if (e.kind === 'goal') {
        const board = scoreLine(scene, e.side!);
        if (board) this.add(board, e.tick);
      }
    }
    if (e.kind === 'passage' && book.bounces && !this.waiting.some((w) => w.keys[0]!.startsWith('swap:'))) this.between(scene, e.tick);
  }

  /** The ball is back in the middle and nobody is doing anything: the match so far, or the snags. */
  private between(s: Scene, tick: number): void {
    // After a goal the scoreboard comes first.
    const after = this.waiting.length ? 2 : 0.6;
    const r = this.best(stockTake(s, tick), tick);
    if (r) this.remark(r, tick, { after, keep: 6, weight: r.worth >= 7 ? 2 : 1 });
    this.idle(s, tick, r ? after + (r.then ? 7 : 4) : after);
  }
  private idle(s: Scene, tick: number, after: number): void {
    const at = this.roll(tick, 'between');
    if (at < 25) this.add({ keys: ['restart'], weight: 1, who: 'call', fill: sideFill(s, null), after, keep: 3 }, tick);
    else if (at < 47) this.add({ keys: ['ground'], weight: 1, who: 'call', fill: {}, after, keep: 4 }, tick);
    else if (at < 70) {
      const left = YARNS.filter(([w]) => !this.used.has(w));
      if (left.length) {
        const [ask, reply] = makeRng(hashText(`${this.mix}:yarn`)).pick(left);
        this.add({ keys: [`=${ask}`], weight: 1, who: 'call', fill: {}, after, keep: 3, then: { keys: [`=${reply}`], weight: 1, who: 'colour', fill: {}, keep: 3 } }, tick);
      }
    } else this.add({ keys: ['banter'], weight: 1, who: 'colour', fill: {}, after, keep: 4 }, tick);
  }

  private add(m: Moment, tick: number): void {
    this.waiting.push({ ...m, tick, from: tick + ticksIn(m.after ?? 0) });
  }

  /** Once a thing has moved on, a word on how it got there is old news. */
  private overtaken(e: AussieEvent): void {
    if (e.kind === 'rebound' || e.kind === 'swap' || e.kind === 'call' || e.kind === 'call-off' || e.kind === 'passage' || e.kind === 'set-shot') return;
    const over = DEAD.has(e.kind) || e.kind === 'bounce';
    // A ball that has come down makes the kick old news; a kick only makes filler of what was small.
    const least: Weight = over ? 3 : e.kind === 'kick' || e.kind === 'handball' || e.kind === 'run-bounce' ? 2 : 3;
    this.waiting = this.waiting.filter((w) => w.weight >= least || (!over && w.who === 'colour'));
  }

  // ── Who speaks ────────────────────────────────────────────────────────────

  /** Nobody starts a sentence now. */
  private hushed(tick: number): boolean {
    const { flight, lining } = this.book;
    if (lining) return tick >= lining.runs && tick < lining.kicks + 2;
    if (!flight || tick <= flight.tick) return false;
    if (flight.kind === 'shot') return true;
    return tick > flight.tick + hangTicks(Math.max(0, (flight.metres ?? 0) - CALLS.astray)) - ticksIn(CALLS.hush) && tick < flight.tick + hangTicks((flight.metres ?? 0) + CALLS.astray) + 2;
  }

  /** Say the biggest thing waiting, if the line up now has had its time. */
  private speak(tick: number): void {
    const { hold, stale } = CALLS;
    this.waiting = this.waiting.filter((w) => tick - w.from <= ticksIn(w.keep ?? (w.weight >= 3 ? stale.big : w.who === 'colour' ? stale.colour : w.weight === 0 ? stale.filler : stale.play)));
    if (this.hushed(tick) && !this.waiting.some((w) => w.keys[0]!.startsWith('time:'))) return;
    for (;;) {
      const ready = this.waiting.filter((w) => w.from <= tick);
      if (!ready.length) return;
      const next = ready.reduce((a, b) => (b.weight >= a.weight ? b : a));
      const now = this.said[this.said.length - 1];
      if (now && !this.book.finished) {
        const bigger = next.weight > now.weight;
        // Two people can share a silence sooner than one can fill it.
        // And the goal is the end of the line about the shot.
        const through = next.who === 'call' && next.keys[0]!.startsWith('goal') && now.key.startsWith('shot');
        const least = next.weight === 4 || through ? hold.now : next.sharp ? hold.bigger : next.weight === 0 ? hold.filler : bigger ? hold.bigger : next.weight === now.weight || next.who !== now.who ? hold.equal : hold.smaller;
        const read = next.weight === 4 || next.sharp || through ? 0 : Math.min(CALLS.most, now.text.length / (bigger ? CALLS.skim : CALLS.read));
        if (tick - now.tick < ticksIn(Math.max(least, read))) return;
      }
      const line = this.deal(next, tick);
      // What happened before it, or with it, has been passed over; a big one still gets its turn, and so does whatever was timed for later.
      this.waiting = this.waiting.filter((w) => w !== next && (line === null || w.weight >= 3 || w.from > tick || w.tick > next.tick));
      if (line === null) continue;
      this.said.push({ tick, of: next.tick, weight: next.weight, who: next.who, ...line });
      if (next.then) this.waiting.push({ ...next.then, tick, from: tick + ticksIn(Math.max(hold.equal, line.text.length / CALLS.read)) });
      return;
    }
  }

  /** A line for a moment that has its names and fits the strip; null when a routine one has none left. */
  private deal(m: Moment, tick: number): Pick<Call, 'key' | 'line' | 'text'> | null {
    const bank = LINES[m.who];
    const recent = new Set(this.said.slice(-CALLS.apart).map((c) => c.line));
    const from = (key: string, open: (line: string) => boolean): Pick<Call, 'key' | 'line' | 'text'>[] => {
      if (key.startsWith('=')) return this.used.has(key.slice(1)) ? [] : [{ key: 'yarn', line: key.slice(1), text: key.slice(1) }];
      return (bank[key] ?? []).filter(open).flatMap((line) => {
        const text = fillLine(line, m.fill);
        return text !== null && text.length <= FIT_CHARS ? [{ key, line, text }] : [];
      });
    };
    const rng = makeRng(hashText(`${this.mix}@${tick}:${m.keys.join()}`));
    const lists = (open: (line: string) => boolean) => m.keys.map((k) => from(k, open)).filter((l) => l.length);
    let left = lists((l) => !this.used.has(l));
    // Its lines have all been heard: a big moment starts them again, leaving out the ones still in the ear.
    if (!left.length && m.weight >= 2 && m.who === 'call') left = lists((l) => !recent.has(l));
    if (!left.length) return null;
    const pick = rng.pick(rng.pick(left));
    this.used.add(pick.line);
    return pick;
  }

  // ── Deb ───────────────────────────────────────────────────────────────────

  private roll(tick: number, what: string): number {
    return makeRng(hashText(`${this.mix}#${tick}:${what}`)).next() * 100;
  }
  /** She has not just been on about it, and has a line left for it. */
  private fresh(r: Remark, tick: number): boolean {
    const { told } = this;
    const last = told.get(r.topic);
    if (last !== undefined && (r.once || tick - last < ticksIn(CALLS.again))) return false;
    if (!r.once && tick - (told.get(`~${r.keys[0]!}`) ?? -Infinity) < ticksIn(CALLS.gap)) return false;
    return r.keys.some((k) => (EXPERT_LINES[k] ?? []).some((l) => !this.used.has(l) && (fillLine(l, r.fill)?.length ?? Infinity) <= FIT_CHARS));
  }
  private best(all: readonly Remark[], tick: number): Remark | null {
    const fresh = all.filter((r) => this.fresh(r, tick));
    if (!fresh.length) return null;
    const most = Math.max(...fresh.map((r) => r.worth));
    if (most < 6 && this.roll(tick, 'shy') < CALLS.shy) return null;
    return makeRng(hashText(`${this.mix}#${tick}`)).pick(fresh.filter((r) => r.worth === most));
  }
  private remark(r: Remark, tick: number, o: { after: number; keep: number; weight: Weight }): void {
    const as = (x: Remark): Moment => {
      this.told.set(x.topic, tick).set(`~${x.keys[0]!}`, tick);
      return { keys: x.keys, fill: x.fill, weight: o.weight, who: 'colour', keep: o.keep };
    };
    const then = r.then && this.fresh(r.then, tick) ? as(r.then) : null;
    this.add({ ...as(r), after: o.after, ...(then && { then }) }, tick);
  }
}

const boardOf = (cur: AussieSnapshot): string => cur.men.map((m) => m.spot).join();
