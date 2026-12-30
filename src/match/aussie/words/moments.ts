// src/match/aussie/words/moments.ts — which moment an event is: the caller's half of the box. An event
// becomes the lists of lines (callerLines.ts) that are true of it, how much it matters and the names that
// go in the blanks. Pure: it reads the book (book.ts) and says nothing itself; commentary.ts does.
import { ARC, CENTRE, otherSide, upfield, type Side } from '../ground';
import { SPOTS } from '../sheets';
import { points, type AussieEvent } from '../snapshot';
import { BOOK, metresToGoal, missOf, zoneOf, type Book, type Moved, type Swap } from './book';
import { countWord, distWords, plural, wideness, type Fill } from './fill';
import { footballer, nameOf, sideOf, type Teams } from './names';

/** 0 filler, 1 the play so far, 2 what it came to, 3 a big one, 4 cannot wait. */
export type Weight = 0 | 1 | 2 | 3 | 4;

/** Something that may be said: one line from any of `keys`, all of them true of it. */
export interface Moment {
  keys: readonly string[];
  weight: Weight;
  fill: Fill;
  who: 'call' | 'colour';
  /** Seconds to wait before it may be said, and how long it keeps after that. */
  after?: number;
  keep?: number;
  /** It is happening now: whatever is up has had long enough. */
  sharp?: boolean;
  /** What the other one, or the same one, says straight after it. */
  then?: Moment;
}

export const CALLER = {
  /** A long kick at goal; how far off straight in front is an angle, and is nearly on the line. */
  long: 28,
  fifty: ARC,
  angle: 0.36,
  wide: 0.72,
  /** A long kick to the full forward that means to come down this near the goals is a bomb. */
  square: 14,
  bombFrom: 19,
  longKick: 20,
  shortKick: 12,
  /** From this near his own goals he is just getting it out of there. */
  trouble: 24,
  /** Centimetres: a man this size picking it up off the ground is news. */
  tall: 191,
  /** Disposals in a row before anybody counts them, then each this many more; and how far makes it a run. */
  chain: 4,
  chainMore: 3,
  chainRun: 26,
  /** A lead that is a hiding, one kick's worth, and points behind at some stage that make a comeback. */
  hiding: 25,
  /** Points nobody gets back in the last minute. */
  done: 12,
  close: 6,
  comeback: 9,
} as const;

/** The state of things as an event happens. */
export interface Scene {
  teams: Teams;
  /** The coach's side: whose magnets these are. */
  coach: Side;
  book: Book;
  /** What had just happened before this event. */
  before: { last: AussieEvent | null; hands: AussieEvent | null };
  /** How long the match is, seconds of play; null when nobody can say. */
  length: number | null;
}

/** Everything any line may ask for of the score and the two sides, from one side's end. */
export function sideFill({ teams, book }: Pick<Scene, 'teams' | 'book'>, side: Side | null): Fill {
  const { leader } = book;
  const [h, a] = [book.points('home'), book.points('away')];
  const line = side && book.score[side];
  return {
    ...(side && { team: teams[side].name, other: teams[otherSide(side)].name, score: `${line!.goals}.${line!.behinds} (${points(line!)})` }),
    ...(leader && { leader: teams[leader].name, trailer: teams[otherSide(leader)].name, margin: plural(book.margin, 'point') }),
    ...(!leader && { each: countWord(h) }),
    hi: String(Math.max(h, a)), lo: String(Math.min(h, a)),
  };
}
/** Two men of the same name in one line helps nobody. */
export function menFill(teams: Teams, player: number | null, on: number | null = null, by: number | null = null): Fill {
  const names = [player, on, by].map((id) => (id === null ? undefined : nameOf(teams, id)));
  return { player: names[0], on: names[1] === names[0] ? undefined : names[1], by: names[2] === names[0] || names[2] === names[1] ? undefined : names[2] };
}
/** The ones that are a place on the ground more than a job. */
const PLACES: ReadonlySet<string> = new Set(['Back pocket', 'Ruck', 'Centre', 'Wing', 'Forward pocket']);
/** What he goes to: "full forward", "the wing". */
export const spotName = (spot: number): string => (PLACES.has(SPOTS[spot]!.name) ? 'the ' : '') + SPOTS[spot]!.name.toLowerCase();

const say = (keys: string | readonly string[], weight: Weight, fill: Fill, more: Partial<Moment> = {}): Moment => ({ keys: typeof keys === 'string' ? [keys] : keys, weight, fill, who: 'call', ...more });
const some = (...keys: (string | false | null | undefined)[]): string[] => keys.filter((k): k is string => !!k);

/** Seconds left as something happens. */
export const leftAt = ({ book, length }: Pick<Scene, 'book' | 'length'>, tick: number): number => (length === null ? Infinity : Math.max(0, length - book.playedAt(tick)));
const late = (s: Scene, tick: number): boolean => leftAt(s, tick) <= BOOK.late;

function markOf(e: AussieEvent, s: Scene, base: Fill): Moment {
  const { book, before } = s;
  const { player } = base;
  const side = e.side!;
  const near = metresToGoal(side, e.at);
  const kick = before.last?.kind === 'kick' ? before.last : null;
  if (e.grab) return say('mark:grab', 3, base);
  if (before.last?.kind === 'shot') return say('short', 2, { ...menFill(s.teams, before.last.man, e.man) });
  const in50 = near <= CALLER.fifty;
  const duel = e.contested && e.other !== null && book.opponentOf(e.man!) === e.other;
  if (e.intercept) {
    const wanted = kick?.other != null && nameOf(s.teams, kick.other) !== player ? nameOf(s.teams, kick.other) : undefined;
    return say(some('mark:intercept', duel && 'mark:duel'), 2, { ...base, on: wanted ?? base.on });
  }
  if (e.contested) return say(some('mark:contested', duel && 'mark:duel', in50 && 'mark:in50'), 2, base);
  if (in50) return say(some('mark:in50', e.led && 'mark:lead'), 2, base);
  return say(some('mark', e.led && 'mark:lead'), 1, base);
}

function kickOf(e: AussieEvent, s: Scene, base: Fill): Moment | null {
  const side = e.side!;
  const metres = e.metres ?? 0;
  const near = metresToGoal(side, e.at);
  const chain = chainOf(s, base);
  if (chain) return chain;
  // Across the front of goal is not a switch: that is made behind the play, to open the ground up.
  if (near <= CALLER.fifty) return say(e.across ? 'kick:centre' : 'kick:short', 1, base);
  if (e.inside50) return say(e.toSpot === 11 && metres >= CALLER.bombFrom && near - metres <= CALLER.square ? 'kick:bomb' : 'kick:in50', 2, base);
  if (e.across) return say('kick:switch', 2, base);
  if (upfield(side, e.at) < CALLER.trouble && Math.abs(e.at.y - CENTRE.y) < 26) return say(some('kick:clear', metres >= CALLER.longKick && 'kick:long'), 1, base);
  if (metres >= CALLER.longKick) return say('kick:long', 1, base);
  return metres < CALLER.shortKick ? say('kick:short', 0, base) : say(some('kick', metres < 15 && 'kick:short'), 1, base);
}

/** The side has kept it for a while: a line for that, in place of one more short kick. */
function chainOf({ book }: Scene, base: Fill): Moment | null {
  const c = book.chain;
  if (!c || c.disposals < CALLER.chain || (c.disposals - CALLER.chain) % CALLER.chainMore) return null;
  return say(c.at - c.from >= CALLER.chainRun ? 'chain:run' : 'chain:keep', 1, { ...base, n: countWord(c.disposals) });
}

/** Going back for a kick: where from, unless there is more riding on it than that. */
function lineUp(e: AussieEvent, s: Scene, base: Fill): Moment {
  const { book } = s;
  const side = e.side!;
  const metres = e.metres ?? metresToGoal(side, e.at);
  const wide = wideness(e.at, metres);
  const down = book.points(otherSide(side)) - book.points(side);
  const where = wide >= CALLER.wide ? 'set:wide' : metres >= CALLER.long ? 'set:long' : wide >= CALLER.angle ? 'set:angle' : 'set:front';
  return say(late(s, e.tick) && down >= 1 && down < 6 ? 'set:lead' : where, 2, { ...base, dist: distWords(metres) }, { after: 1.3, keep: 1.8 });
}

function goalCall(e: AussieEvent, s: Scene, base: Fill): Moment {
  const { book, before } = s;
  const side = e.side!;
  const got = book.scores[book.scores.length - 1]!;
  const them = otherSide(side);
  const { last } = before;
  if (late(s, got.tick) && got.was[side] <= got.was[them] && got.now[side] >= got.now[them]) {
    const level = got.now[side] === got.now[them];
    return say(got.siren ? (level ? 'goal:siren-level' : 'goal:siren') : level ? 'goal:late-level' : 'goal:late-lead', 4, base);
  }
  if (last?.kind === 'kick') return say('goal:fluke', 3, { ...base, on: menFill(s.teams, last.man, last.other).on });
  const from = last?.kind === 'shot' ? last : e;
  const metres = from.metres ?? metresToGoal(side, from.at);
  const how = last?.how ?? 'set';
  const chain = book.chain;
  return say(some(
    chain?.side === side && chain.from <= BOOK.coastFrom && 'goal:coast',
    metres >= CALLER.long && 'goal:long',
    wideness(from.at, metres) >= CALLER.wide && 'goal:angle',
    `goal:${how}`,
  ), 3, { ...base, dist: distWords(metres) });
}

function behindOf(e: AussieEvent, s: Scene, base: Fill): Moment {
  const got = s.book.scores[s.book.scores.length - 1]!;
  const side = e.side!;
  const them = otherSide(side);
  if (got.was[side] === got.was[them] && s.book.scores.length > 1) return say('behind:lead', 3, base);
  if (got.now[side] === got.now[them]) return say('behind:level', 3, base);
  if (e.man === null) return say('behind:rushed', 2, base);
  if (e.post) return say('behind:post', 3, base);
  const miss = missOf(e.at);
  return miss === 'plain' ? say('behind', 3, base) : say([`behind:${miss}`], 3, base);
}

/** What a score does to the scoreboard, once the shouting is over. */
export function scoreLine(s: Scene, side: Side): Moment | null {
  const { book } = s;
  const got = book.scores[book.scores.length - 1]!;
  const them = otherSide(side);
  const base = sideFill(s, side);
  const later = { after: 4.4, keep: 4 };
  if (!got.goal) return null;
  if (book.scores.filter((x) => x.goal).length === 1 && book.leader === side) return say('score:first', 2, base, later);
  if (got.now[side] === got.now[them]) return say('score:level', 2, base, later);
  if (got.now[side] < got.now[them]) return say('score:behind', 2, base, later);
  return say(got.was[side] <= got.was[them] ? 'score:lead' : 'score:ahead', 2, base, later);
}

/** The one a swap is about: whoever went to the busier end. */
export function swapStory(swap: Swap): { key: 'ends' | 'forward' | 'back' | 'around'; star: Moved; mate: Moved } {
  const [up, down] = swap.ends;
  const zones = (m: Moved): string => `${zoneOf(m.was)}>${zoneOf(m.now)}`;
  if (zones(up) === 'back>forward') return { key: 'ends', star: up, mate: down };
  if (zoneOf(up.now) === 'forward' && zoneOf(up.was) !== 'forward') return { key: 'forward', star: up, mate: down };
  if (zoneOf(down.now) === 'back' && zoneOf(down.was) !== 'back') return { key: 'back', star: down, mate: up };
  return { key: 'around', star: up, mate: down };
}
function swapOf(e: AussieEvent, s: Scene): Moment {
  const swap = s.book.swaps[s.book.swaps.length - 1]!;
  const { key, star, mate } = swapStory(swap);
  const fill = { ...sideFill(s, e.side), ...menFill(s.teams, star.man, mate.man), spot: spotName(star.now) };
  const which = swap.start ? 'swap:start' : e.side !== s.coach ? 'swap:rival' : swap.home ? 'swap:home' : `swap:${key}`;
  return say(which, 3, fill, { after: swap.start ? 0 : 0.5, keep: 6 });
}

export function endOf({ book, teams, length }: Scene): Moment {
  const fill = sideFill({ teams, book }, null);
  const { leader, margin } = book;
  const key = ((): string => {
    // The siren has been and gone, and he has had his kick.
    if (book.siren) return leader ? 'end:after' : 'end:after-draw';
    if (!leader) return 'end:draw';
    // The score that put them in front for good, and when it came.
    const last = [...book.scores].reverse().find((x) => x.side === leader && x.was[leader] <= x.was[otherSide(leader)]);
    if (length !== null && last && length - last.at <= BOOK.late) return 'end:last';
    if (book.behind[leader] >= CALLER.comeback) return 'end:comeback';
    return margin <= CALLER.close ? 'end:close' : margin >= CALLER.hiding ? 'end:hiding' : 'end';
  })();
  return say(key, 4, { ...fill, ...(leader && { n: countWord(book.behind[leader]) }) });
}

/** The last thing was a handball out of a tackle, and it is his own side that has it now. */
const outOf = ({ before: { last } }: Scene, side: Side | null): boolean => last?.kind === 'handball' && !!last.away && last.side === side;

/** What an event is worth saying as it happens; null for nothing, or when the next one says it better. */
export function callOf(e: AussieEvent, s: Scene): Moment | null {
  const { teams, book, before } = s;
  const { last } = before;
  const side = e.side ?? (e.man === null ? null : sideOf(e.man));
  const base: Fill = { ...sideFill(s, side), ...menFill(teams, e.man, e.other) };
  const cleared = book.cleared?.tick === e.tick && (book.spell.by === 'passage' ? 'clearance' : 'clearance:line');
  switch (e.kind) {
    case 'passage':
      if (!book.bounces) return say('open', 3, { ...sideFill(s, 'home') });
      // With it all over bar the walking off there is nothing riding on a bounce.
      if (late(s, e.tick) && book.margin <= CALLER.done) return say(book.leader ? 'restart:last' : 'restart:last-level', 2, base, { after: 0.6, keep: 6 });
      return null;
    case 'bounce': return say(book.bounces === 1 ? 'bounce:first' : 'bounce', 1, base);
    case 'tap': return say(e.away ? 'tap:clean' : 'tap:spill', 1, base);
    // Whatever he does with it, on the same tick, says it better.
    case 'clearance': return null;
    case 'kick': return cleared && !e.inside50 ? say(cleared, 2, base) : kickOf(e, s, base);
    case 'handball':
      if (cleared) return say('clearance:hands', 2, base);
      if (e.away && last?.kind === 'tackle') return say('hands:tackle', 1, { ...base, ...menFill(teams, e.man, e.other, last.man) });
      return chainOf(s, base) ?? say('hands', 0, base);
    case 'run-bounce': return cleared ? say('clearance:run', 2, base) : say('run-bounce', 1, base);
    case 'mark': return markOf(e, s, base);
    case 'gather': {
      if (last?.kind === 'shot') return say('short', 2, menFill(teams, last.man, e.man));
      const loose = before.hands && e.tick - before.hands.tick <= BOOK.crumb ? before.hands : null;
      if (loose && loose.man !== e.man && metresToGoal(side!, e.at) <= CALLER.fifty) return say(footballer(teams, e.man!).cm >= CALLER.tall ? 'crumb:tall' : 'crumb', 2, base);
      // A short kick straight into his arms is only a gather by the laws.
      if (outOf(s, side)) return say('hands:got', 1, { ...base, ...menFill(teams, last!.man, e.man) });
      return e.contested ? say('gather:hard', 1, base) : say('gather', 0, base);
    }
    case 'spoil': return say('spoil', 2, base);
    case 'drop': return say(e.other === null ? 'drop:alone' : 'drop', 2, base);
    // Got away: the handball on the same tick says so.
    case 'tackle': return e.away ? null : say('tackle:spill', 2, base);
    case 'rebound': return say('rebound', 2, base, { keep: 1.6 });
    case 'set-shot': return lineUp(e, s, base);
    case 'shot': {
      // The words are over before the ball is there.
      const set = last?.kind === 'set-shot';
      return say(set ? 'boot' : e.how === 'set' ? 'shot:play' : `shot:${e.how ?? 'run'}`, set ? 1 : 3, base, { keep: 0.2, sharp: true });
    }
    case 'goal': return { ...goalCall(e, s, base), sharp: true };
    case 'behind': return { ...behindOf(e, s, base), sharp: true };
    case 'out':
      if (e.full) return last?.kind === 'shot' ? say('out:shot', 3, base) : say('out:kick', 2, { ...base, on: menFill(teams, e.man, last?.other ?? null).on });
      return say(e.man !== null && last?.man === e.man && last.kind !== 'kick' && last.kind !== 'shot' && last.kind !== 'handball' ? 'out:carried' : 'out', 2, base);
    // It cannot wait, not even for a man in his run-up.
    case 'time': return say(last?.kind === 'shot' ? 'time:air' : 'time:set', 4, base, { sharp: true });
    case 'swap': return swapOf(e, s);
    case 'call': return say(side === s.coach ? `call:${e.call!}` : `call:their-${e.call!}`, 3, base, { after: 0.2, keep: 5 });
    // Changed for another, that is the news; and the siren needs no help.
    case 'call-off': return e.why === 'dropped' || e.why === 'done' ? say(side !== s.coach ? 'call-off:theirs' : e.why === 'done' ? 'call-off:done' : 'call-off:dropped', 1, base, { after: e.why === 'done' ? 3 : 0.2, keep: 3 }) : null;
    case 'end': return endOf(s);
    case 'quarter-start': return say('quarter-start', 3, base);
    case 'quarter-end': return say(book.leader ? 'quarter-end' : 'quarter-end:level', 3, base);
    case 'throw-in': case 'ball-up': return say(e.kind, 1, base);
    case 'kick-in': return say('kick-in', 1, base);
    case 'free': return say(last?.kind === 'out' ? 'free:full' : 'free', 1, base);
  }
}
