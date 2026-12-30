// src/match/aussie/inputs.ts — what the coach has asked for, as a list: replaying a seed with the
// same list replays the match. The lab, a shared link and the HUD all write it through here.
import type { Side } from './ground';
import { ON_GROUND } from './sheets';
import type { CallKind } from './snapshot';

/**
 * Swap two places on the team sheet at the next stoppage, or take back the swap that is waiting. With
 * `call` it is not a swap at all: a call to the whole side from this tick on, or `drop` for the one that is
 * on, and `a` and `b` are nothing.
 */
export interface SwapInput { tick: number; side: Side; a: number; b: number; cancel?: boolean; call?: CallKind | 'drop' }
export const CALLS: readonly CallKind[] = ['long', 'slow', 'extra'];
const isCall = (x: string | undefined): x is CallKind | 'drop' => x === 'drop' || CALLS.some((c) => c === x);

/** Why a swap cannot be made, or null when it can. */
export function swapProblem(a: number, b: number): string | null {
  const ok = (n: number): boolean => Number.isInteger(n) && n >= 0 && n < ON_GROUND;
  if (!ok(a) || !ok(b)) return 'Pick two of the twelve on the ground.';
  return a === b ? 'Pick two different players.' : null;
}

/**
 * `all` with one more on the end. What was asked for later, before the match was wound back, never happened.
 * On the same tick the last swap stands and the last call stands, whichever came first. Before the first
 * bounce each swap builds on the last.
 */
export const addInput = (all: readonly SwapInput[], one: SwapInput): SwapInput[] =>
  [...all.filter((s) => s.tick < one.tick || (s.tick === one.tick && ((s.tick === 0 && !one.call) || !s.call !== !one.call))), one];

/** `120.0.11,300.x,400.long,520.drop`: at tick 120 swap places 0 and 11; at 300 take it back; at 400 go long; at 520 stop. Only the coach's own side is written. */
export function parseSwaps(text: string | null): SwapInput[] {
  const out: SwapInput[] = [];
  for (const part of (text ?? '').split(',')) {
    const [tick, a, b] = part.split('.');
    const at = Number(tick);
    if (!part || !Number.isInteger(at) || at < 0) continue;
    if (a === 'x') out.push({ tick: at, side: 'home', a: 0, b: 0, cancel: true });
    else if (isCall(a)) out.push({ tick: at, side: 'home', a: 0, b: 0, call: a });
    else if (a && b && !swapProblem(Number(a), Number(b))) out.push({ tick: at, side: 'home', a: Number(a), b: Number(b) });
  }
  return out;
}
export const swapsText = (swaps: readonly SwapInput[]): string => swaps.map((s) => (s.call ? `${s.tick}.${s.call}` : s.cancel ? `${s.tick}.x` : `${s.tick}.${s.a}.${s.b}`)).join(',');
