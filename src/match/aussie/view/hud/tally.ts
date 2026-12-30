// src/match/aussie/view/hud/tally.ts — the match counted up off the event log: a man's day, a side's, and
// what a move on the board has done since it was made. Pure, and only ever what the log says happened.
import { dist } from '../../../core/vec';
import { ARC, goalOf, type Side } from '../../ground';
import type { SwapInput } from '../../inputs';
import { SPOTS, startBoard, type Position } from '../../sheets';
import { points, type AussieEvent, type Line } from '../../snapshot';
import { cap, idOf, listed, low, nameOf, scoreText, SIDES, some, type Teams } from './host';

export interface Day {
  id: number;
  kicks: number; handballs: number; marks: number; contested: number; grabs: number; intercepts: number;
  goals: number; behinds: number; tackles: number; spoils: number; gathers: number; taps: number;
}
const blank = (id: number): Day => ({ id, kicks: 0, handballs: 0, marks: 0, contested: 0, grabs: 0, intercepts: 0, goals: 0, behinds: 0, tackles: 0, spoils: 0, gathers: 0, taps: 0 });

function count(d: Day, e: AussieEvent): void {
  switch (e.kind) {
    case 'kick': case 'shot': d.kicks++; break;
    case 'handball': d.handballs++; break;
    case 'mark':
      d.marks++;
      if (e.contested) d.contested++;
      if (e.grab) d.grabs++;
      if (e.intercept) d.intercepts++;
      break;
    case 'goal': d.goals++; break;
    case 'behind': d.behinds++; break;
    case 'tackle': d.tackles++; break;
    case 'spoil': d.spoils++; break;
    case 'gather': d.gathers++; break;
    case 'tap': if (e.away) d.taps++; break;
    default: break;
  }
}
/** Every man's day between two ticks (after `from`, up to and including `to`), by id. */
export function daysOf(events: readonly AussieEvent[], teams: Teams, to = Infinity, from = -1): Day[] {
  const all = SIDES.flatMap((s) => teams[s].men).map((_, id) => blank(id));
  for (const e of events) if (e.man !== null && e.tick > from && e.tick <= to) count(all[e.man]!, e);
  return all;
}
export const dayOf = (events: readonly AussieEvent[], id: number, to = Infinity, from = -1): Day => {
  const d = blank(id);
  for (const e of events) if (e.man === id && e.tick > from && e.tick <= to) count(d, e);
  return d;
};

/** His day in a sentence, the best of it first; '' when he has done nothing to write down. */
export function daySentence(d: Day, most = 4): string {
  const disposals = d.kicks + d.handballs;
  const parts = [
    d.goals && some(d.goals, 'goal'), d.marks && some(d.marks, 'mark'), d.behinds && !d.goals && some(d.behinds, 'behind'),
    d.spoils && some(d.spoils, 'spoil'), d.tackles && some(d.tackles, 'tackle'), d.taps && some(d.taps, 'tap to hand', 'taps to hand'), disposals && some(disposals, 'disposal'),
  ].filter((x): x is string => !!x).slice(0, most);
  return parts.length ? `${cap(listed(parts.map(low)))}.` : '';
}
/** How much of the match was his, for picking the best on ground. */
export const worth = (d: Day): number => d.goals * 6 + d.grabs * 3 + d.contested * 2 + d.marks * 1.2 + d.intercepts * 2 + d.spoils * 2 + d.tackles * 1.2 + d.behinds + d.taps * 0.8 + (d.kicks + d.handballs) * 0.6 + d.gathers * 0.4;

export interface TeamDay { shots: number; inside: number; marksInside: number; marks: number; contested: number; firstHands: number; tackles: number; spoils: number; intercepts: number; disposals: number }
export function teamDays(events: readonly AussieEvent[]): Record<Side, TeamDay> {
  const zero = (): TeamDay => ({ shots: 0, inside: 0, marksInside: 0, marks: 0, contested: 0, firstHands: 0, tackles: 0, spoils: 0, intercepts: 0, disposals: 0 });
  const t = { home: zero(), away: zero() };
  let bounced = false;
  for (const e of events) {
    if (e.kind === 'bounce' || e.kind === 'ball-up' || e.kind === 'throw-in') bounced = true;
    if (!e.side) continue;
    const s = t[e.side];
    if (bounced && ((e.kind === 'tap' && e.away) || e.kind === 'gather')) {
      s.firstHands++;
      bounced = false;
    }
    if (e.kind === 'kick') {
      if (e.inside50) s.inside++;
      s.disposals++;
    } else if (e.kind === 'handball') s.disposals++;
    else if (e.kind === 'mark') {
      s.marks++;
      // Whoever kicked it, and from wherever: he has it, and he is in range.
      if (dist(e.at, goalOf(e.side)) <= ARC) s.marksInside++;
      if (e.contested) s.contested++;
      if (e.intercept) s.intercepts++;
    } else if (e.kind === 'shot') {
      s.shots++;
      s.disposals++;
    } else if (e.kind === 'tackle') s.tackles++;
    else if (e.kind === 'spoil') s.spoils++;
  }
  return t;
}

// ---- What a move has done ----

/** Which end a spot is at for the side that owns it. */
export const endOf = (p: Position): 'forward' | 'back' | 'middle' => (p === 'key-forward' || p === 'small-forward' ? 'forward' : p === 'key-defender' || p === 'small-defender' ? 'back' : 'middle');
const WHERE = { forward: 'forward', back: 'back', middle: 'to the middle' } as const;

export interface Move { tick: number; side: Side; /** The two men, and the spot each went to. */ men: readonly [Moved, Moved] }
export interface Moved { id: number; name: string; spot: number; end: 'forward' | 'back' | 'middle' }
/** Every swap that has happened, off the log. */
export function movesOf(events: readonly AussieEvent[], teams: Teams, side: Side, to = Infinity): Move[] {
  return events.flatMap((e): Move[] => {
    if (e.kind !== 'swap' || e.side !== side || e.man === null || e.other === null || !e.spots || e.tick > to) return [];
    const one = (id: number, spot: number): Moved => ({ id, spot, name: nameOf(teams, id), end: endOf(SPOTS[spot]!.position) });
    return [{ tick: e.tick, side, men: [one(e.man, e.spots[0]), one(e.other, e.spots[1])] }];
  });
}
/** `Walsh forward, Hogan back`; `Tran and Bishop trade spots` when neither changes ends. */
export function moveTitle(m: Move): string {
  const [a, b] = m.men;
  if (a.end === b.end) return `${a.name} to ${low(SPOTS[a.spot]!.name)}, ${b.name} to ${low(SPOTS[b.spot]!.name)}`;
  return `${a.name} ${WHERE[a.end]}, ${b.name} ${WHERE[b.end]}`;
}

/** Goals and marks in a few words: `two marks, one goal`; with neither, how often it was kicked his way: `kicked to twice, no mark`. */
const forwardWork = (events: readonly AussieEvent[], id: number, to: number, from: number): string => {
  const d = dayOf(events, id, to, from);
  const parts = [d.marks && low(some(d.marks, 'mark')), d.goals && low(some(d.goals, 'goal')), !d.goals && d.behinds && low(some(d.behinds, 'behind'))].filter((x): x is string => !!x);
  const looks = events.filter((e) => e.kind === 'kick' && e.other === id && e.tick > from && e.tick <= to).length;
  return parts.length ? parts.join(', ') : looks ? `kicked to ${looks === 1 ? 'once' : looks === 2 ? 'twice' : `${low(some(looks, 'time'))}`}, no mark` : 'not a look at it';
};
/** Has anything come of it: a mark or a score by the man sent forward, or by the forward the other one picked up? */
export function told(m: Move, events: readonly AussieEvent[], teams: Teams, to: number): boolean {
  const them: Side = m.side === 'home' ? 'away' : 'home';
  const ids = m.men.flatMap((x) => (x.end === 'forward' ? [x.id] : x.end === 'back' ? [foeAt(events, teams, them, SPOTS[x.spot]!.opponent, to)] : []));
  return events.some((e) => e.tick > m.tick && e.tick <= to && e.man !== null && ids.includes(e.man) && (e.kind === 'mark' || e.kind === 'goal' || e.kind === 'behind'));
}
const kicked = (events: readonly AussieEvent[], side: Side, from: number, to: number): Line => {
  const l = { goals: 0, behinds: 0 };
  for (const e of events) if (e.side === side && e.tick > from && e.tick <= to) {
    if (e.kind === 'goal') l.goals++;
    else if (e.kind === 'behind') l.behinds++;
  }
  return l;
};
export interface Receipt { title: string; yours: string; theirs: string }
/**
 * What a move has done at both ends, until `to`. At his end, what the man sent forward has done; at
 * theirs, what the forward left with the man sent back has done. An end nobody was sent to gets the
 * score there since, so there are always two halves to it.
 */
export function receiptFor(m: Move, events: readonly AussieEvent[], teams: Teams, to: number): Receipt {
  const them: Side = m.side === 'home' ? 'away' : 'home';
  const since = (side: Side): string => {
    const l = kicked(events, side, m.tick, to);
    const who = side === m.side ? 'We' : 'They';
    return points(l) ? `${who} have kicked ${scoreText(l)} since` : `${who} have not scored since`;
  };
  const said = (end: 'forward' | 'back'): string | null => {
    const men = m.men.filter((x) => x.end === end);
    if (!men.length || (men.length === 2 && end === 'back')) return null;
    return men.map((x) => {
      if (end === 'forward') return `${x.name}: ${forwardWork(events, x.id, to, m.tick)}`;
      const foe = foeAt(events, teams, them, SPOTS[x.spot]!.opponent, to);
      return `${nameOf(teams, foe)}: ${forwardWork(events, foe, to, m.tick)} on ${x.name}`;
    }).join('; ');
  };
  return { title: moveTitle(m), yours: said('forward') ?? since(m.side), theirs: said('back') ?? since(them) };
}
/** Who `side` has at a spot, from where everybody started and every swap since. */
export function foeAt(events: readonly AussieEvent[], teams: Teams, side: Side, spot: number, to = Infinity): number {
  const first = side === 'home' ? 0 : teams.home.men.length;
  let who = first + spot;
  for (const e of events) if (e.kind === 'swap' && e.side === side && e.spots && e.tick <= to) {
    if (e.spots[0] === spot) who = e.man!;
    else if (e.spots[1] === spot) who = e.other!;
  }
  return who;
}
/** When a move was undone or overtaken: the next swap with either man in it. */
export const endedAt = (m: Move, all: readonly Move[]): number => all.find((x) => x.tick > m.tick && x.men.some((y) => m.men.some((z) => z.id === y.id)))?.tick ?? Infinity;

/** The moves made before the first bounce, as if the log had them: they built the board everybody started on, so nobody saw them happen. Only the ones still standing at the bounce. */
export function firstBoard(inputs: readonly SwapInput[], teams: Teams): AussieEvent[] {
  const board: Record<Side, number[]> = { home: startBoard(teams.home), away: startBoard(teams.away) };
  const made = inputs.filter((i) => i.tick === 0 && !i.cancel && !i.call).map((i): AussieEvent => {
    const b = board[i.side];
    const [x, y] = [b.indexOf(i.a), b.indexOf(i.b)];
    [b[x], b[y]] = [i.b, i.a];
    return { kind: 'swap', tick: 0, side: i.side, man: idOf(teams, i.side, i.a), other: idOf(teams, i.side, i.b), at: { x: 0, y: 0 }, spots: [y, x] };
  });
  const stands = (e: AussieEvent): boolean => idOf(teams, e.side!, board[e.side!][e.spots![0]]!) === e.man || idOf(teams, e.side!, board[e.side!][e.spots![1]]!) === e.other;
  return made.filter(stands);
}
