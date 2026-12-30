// src/match/aussie/view/hud/callTally.ts — what each of the three calls came to, counted up off the event
// log like a move on the board (tally.ts): what it got at one end and what it cost at the other, whichever
// way that went. Pure.
import { dist } from '../../../core/vec';
import { ARC, goalOf, otherSide, type Side } from '../../ground';
import type { AussieEvent, CallKind, Line } from '../../snapshot';
import { low, nameOf, scoreText, some, type Teams } from './host';
import { dayOf, type Receipt } from './tally';

export const CALL_NAMES: Readonly<Record<CallKind, string>> = { long: 'Go long', slow: 'Slow it down', extra: 'Extra back' };

/** One call, from when it was made to when it came off. `to`: null while it is still on. */
export interface Asked { kind: CallKind; side: Side; from: number; to: number | null; why: AussieEvent['why'] | null; man: number | null }
/** Every call a side has made up to `time`, in order. */
export function askedOf(events: readonly AussieEvent[], side: Side, time = Infinity): Asked[] {
  const out: Asked[] = [];
  for (const e of events) {
    if (e.tick > time) break;
    if (e.side !== side) continue;
    if (e.kind === 'call') out.push({ kind: e.call!, side, from: e.tick, to: null, why: null, man: e.man });
    else if (e.kind === 'call-off' && out.length) Object.assign(out[out.length - 1]!, { to: e.tick, why: e.why ?? null });
  }
  return out;
}

/** The last kick of Go long goes on being its doing until the next bounce, the next change of hands, or this many ticks. */
const LANDS = 200;
/** When the last of a call has been seen: a kick of Go long still has to come down. */
export function doneAt(a: Asked, events: readonly AussieEvent[]): number | null {
  if (a.to === null) return null;
  if (a.why !== 'done') return a.to;
  const over = events.find((e) => e.tick > a.to! && (e.kind === 'goal' || e.kind === 'behind' || e.kind === 'out' || e.kind === 'passage' || (e.side !== a.side && (e.kind === 'mark' || e.kind === 'gather'))));
  return Math.min(over?.tick ?? Infinity, a.to + LANDS);
}

const times = (n: number): string => (n === 1 ? 'once' : n === 2 ? 'twice' : `${low(some(n, 'time'))}`);
/** What it did, counted up to `time` or to the end of it: `yours` at your end, `theirs` at theirs. */
export function askedReceipt(a: Asked, events: readonly AussieEvent[], teams: Teams, time: number): Receipt {
  const them = otherSide(a.side);
  const to = Math.min(time, doneAt(a, events) ?? Infinity);
  const all = events.filter((e) => e.tick > a.from && e.tick <= to);
  const of = (side: Side, is: (e: AussieEvent) => boolean): number => all.filter((e) => e.side === side && is(e)).length;
  const line = (side: Side): Line => ({ goals: of(side, (e) => e.kind === 'goal'), behinds: of(side, (e) => e.kind === 'behind') });
  const [us, foe] = [line(a.side), line(them)];
  const cut = of(them, (e) => (e.kind === 'spoil' || (e.kind === 'mark' && !!e.intercept)) && dist(e.at, goalOf(a.side)) <= ARC);
  const touches = (side: Side): number => of(side, (e) => e.kind === 'kick' || e.kind === 'handball' || e.kind === 'shot');
  const kicked = (who: string, l: Line): string => (l.goals + l.behinds ? `${who} kicked ${scoreText(l)}` : `${who} did not score`);
  const title = CALL_NAMES[a.kind];
  switch (a.kind) {
    case 'long': {
      const marks = of(a.side, (e) => e.kind === 'mark' && dist(e.at, goalOf(a.side)) <= ARC);
      const kicks = of(a.side, (e) => e.kind === 'kick' && !!e.inside50);
      const got = [low(some(marks, 'mark')), ...(us.goals ? [low(some(us.goals, 'goal'))] : us.behinds ? [low(some(us.behinds, 'behind'))] : [])].join(', ');
      return { title, yours: `${some(kicks, 'inside 50')}: ${got}`, theirs: `${cut ? `They cut it off ${times(cut)}` : 'Nothing cut off'}. ${kicked('They', foe)}` };
    }
    case 'slow': return { title, yours: `${touches(a.side) || 'No'} touches to their ${touches(them)}. ${kicked('We', us)}`, theirs: kicked('They', foe) };
    case 'extra': {
      const d = a.man === null ? null : dayOf(events, a.man, to, a.from);
      const did = d ? [d.spoils && some(d.spoils, 'spoil'), d.marks && some(d.marks, 'mark'), d.tackles && some(d.tackles, 'tackle')].filter((x): x is string => !!x).map(low).slice(0, 2).join(', ') : '';
      return { title: a.man === null ? title : `${title}: ${nameOf(teams, a.man)}`, yours: `A target short. ${kicked('We', us)}`, theirs: `${kicked('They', foe)}${a.man === null ? '' : `. ${nameOf(teams, a.man)}: ${did || 'not a touch'}`}` };
    }
  }
}
