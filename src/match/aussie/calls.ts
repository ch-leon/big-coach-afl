// src/match/aussie/calls.ts — the three calls a coach can make (spec §7): Go long, Slow it down and Extra
// back. This file turns them on and off and says what each asks of a man; what he does about it is in
// carry.ts and shape.ts, beside what he would have done anyway. A side with nothing on plays exactly as
// it would if there were no calls.
import { otherSide, type Side } from './ground';
import { say } from './ball';
import { extraSpot, manAt } from './board';
import { AUSSIE } from './knobs';
import { SPOTS } from './sheets';
import type { AussieEvent, CallKind } from './snapshot';
import type { AussieState, Man } from './state';
import { opponentOf } from './jobs';

const on = (st: AussieState, side: Side, kind: CallKind): boolean => st.calls[side]?.kind === kind;
export const goingLong = (st: AussieState, side: Side): boolean => on(st, side, 'long');
export const slowing = (st: AussieState, side: Side): boolean => on(st, side, 'slow');
/** The small forward who has gone behind the ball for `side`. */
export const extraBack = (st: AussieState, side: Side): number | null => (on(st, side, 'extra') ? st.calls[side]!.man : null);

/** With nobody to mind: he has gone back for an extra, or he is the man that one left. */
export const isLoose = (st: AussieState, m: Man): boolean => extraBack(st, m.side) === m.id || opponentOf(st, m).id === extraBack(st, otherSide(m.side));

/** The key forward with the most marking over the man on him. */
export function bigTarget(st: AussieState, side: Side): Man {
  const over = (m: Man): number => m.ratings.aerial - opponentOf(st, m).ratings.aerial;
  return st.men.filter((m) => m.side === side && SPOTS[m.spot]!.position === 'key-forward').reduce((a, b) => (over(b) >= over(a) ? b : a));
}

export function endCall(st: AussieState, side: Side, why: NonNullable<AussieEvent['why']>): void {
  const was = st.calls[side];
  if (!was) return;
  st.calls[side] = null;
  say(st, 'call-off', was.man === null ? null : st.men[was.man]!, st.men[0]!.body.pos, { side, call: was.kind, why });
}
/** One more kick into the 50 for `side`: Go long is good for so many of them. */
export function countEntry(st: AussieState, side: Side): void {
  const c = st.calls[side];
  if (c?.kind !== 'long' || c.left === null) return;
  c.left--;
  if (c.left <= 0) endCall(st, side, 'done');
}
export function makeCall(st: AussieState, side: Side, call: CallKind | 'drop'): void {
  if (st.overAt !== null || st.calls[side]?.kind === call) return;
  endCall(st, side, call === 'drop' ? 'dropped' : 'changed');
  if (call === 'drop') return;
  const board = st.men.filter((m) => m.side === side).sort((a, b) => a.spot - b.spot).map((m) => m.who);
  const man = call === 'extra' ? manAt(st, side, extraSpot(st.teams[side], board)) : null;
  st.calls[side] = { kind: call, since: st.tick, left: call === 'long' ? AUSSIE.call.entries : null, man: man?.id ?? null };
  say(st, 'call', man, st.men[0]!.body.pos, { side, call });
}
