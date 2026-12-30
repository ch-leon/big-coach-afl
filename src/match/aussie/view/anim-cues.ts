// src/match/aussie/view/anim-cues.ts — when each frame of a one-off action comes up, in ticks either side
// of its moment: boot on ball, hands on ball, knees on the grass. The act says which tick the moment is
// (`hit`), the art says which frame it is (`MOMENT`), and this table puts the one on the other, so nothing
// is ever drawn after it has happened. A leap's height runs through the same times, as one smooth curve,
// though the picture changes only ten or so times on the way.
import { FRAMES, LIFT, MOMENT, type FootAnim } from './art/footballer/picture';

/** The tick each frame comes up, counted from the moment. The moment's own frame is at 0. */
const CUES: Partial<Record<FootAnim, readonly number[]>> = {
  // Getting rid of it. The sim gives a kick about six ticks from making up his mind to the boot.
  dropPunt: [-6, -4.9, -3.7, -2.5, -1.2, 0, 1, 2.4, 4.6, 6.6],
  snap: [-6, -4.4, -2.8, -1.3, 0, 1.3, 3, 5],
  handball: [-4.5, -3, -1.4, 0, 1, 2.4, 4],
  // Getting it.
  scoop: [-3, -2, -1, 0, 1.4, 2.8],
  receive: [-4, -2.7, -1.3, 0, 1.4, 2.8],
  chestMark: [-5, -3.4, -1.6, 0, 1.6, 3.2, 4.8],
  overheadMark: [-7, -5, -3.4, -1.6, 0, 2.4, 4.8, 7],
  specky: [-8, -6.4, -5, -3.4, -1.8, 0, 2.4, 4.8, 7, 9, 10.8, 12.4],
  fumble: [-2.4, -1.2, 0, 1.6, 3.4, 5.4],
  // The air without it.
  ridden: [-5, -3.4, -1.7, 0, 2.2, 4.8, 8, 11.5],
  fly: [-6.4, -4.2, -2, 0, 2.6, 5],
  spoil: [-7, -4.8, -2.4, 0, 1.6, 3.6, 6],
  ruck: [-10, -8.2, -6.4, -4.6, -3, -1.5, 0, 2.2, 4.6, 7],
  // Contact.
  tackle: [-4.5, -3, -1.5, 0, 1.5, 3],
  tackled: [-3, -2, -1, 0, 1.2, 2.4, 3.6, 5],
  bringDown: [-3, -2, -1, 0, 1.6, 3.4],
  // Umpires.
  bounceDown: [-7, -5, -3, -0.6, 0, 1.6, 3.4, 5.4],
  // Arms up after it for the best part of a second, so nobody can wonder who threw it.
  throwIn: [-7, -5, -3, -1, 0, 2, 7, 13, 16],
};

const cueOf = (anim: FootAnim): readonly number[] => CUES[anim]!;
/** The last tick the action is on for, from its moment. */
export const ends = (anim: FootAnim): number => cueOf(anim)[FRAMES[anim] - 1]! + 1.5;

/** `e` ticks from the moment, on the reel's own clock, for an act with only `lead` ticks before it. */
const own = (cue: readonly number[], e: number, lead: number): number => (e < 0 && lead > 0 && lead < -cue[0]! ? (e * -cue[0]!) / lead : e);

/** The frame `e` ticks from the moment; -1 while it has not started. A reel that is over holds its last. */
export function cued(anim: FootAnim, e: number, lead = Infinity): number {
  const cue = cueOf(anim);
  const t = own(cue, e, lead) + 1e-6;
  let f = -1;
  while (f + 1 < cue.length && cue[f + 1]! <= t) f++;
  // Its own moment is never early or late, whatever the rounding.
  const m = MOMENT[anim] ?? 0;
  return e < 0 ? Math.min(f, m - 1) : Math.max(f, m);
}

/** How high off the grass he is `e` ticks from the moment, world px: a curve through the frames' own heights. */
export function lifted(anim: FootAnim, e: number, lead = Infinity): number {
  const cue = cueOf(anim);
  const up = LIFT[anim];
  if (!up) return 0;
  const t = own(cue, e, lead);
  const last = up.length - 1;
  if (t <= cue[0]! || t >= cue[last]!) return 0;
  let i = 0;
  while (cue[i + 1]! <= t) i++;
  const slope = (k: number): number => (k <= 0 || k >= last || (up[k - 1] === 0 && up[k] === 0) || (up[k + 1] === 0 && up[k] === 0) ? 0 : (up[k + 1]! - up[k - 1]!) / (cue[k + 1]! - cue[k - 1]!));
  const w = cue[i + 1]! - cue[i]!;
  const u = (t - cue[i]!) / w;
  const [a, b] = [up[i]!, up[i + 1]!];
  const y = a + (b - a) * u * u * (3 - 2 * u) + w * u * (1 - u) * (slope(i) * (1 - u) - slope(i + 1) * u);
  return Math.max(0, y);
}
/** The tick, from the moment, his feet are back on the grass; null for an action that never leaves it. */
export function landsAt(anim: FootAnim): number | null {
  const up = LIFT[anim];
  if (!up || !CUES[anim]) return null;
  let k = up.length - 1;
  while (k > 0 && up[k - 1] === 0) k--;
  return Math.round(cueOf(anim)[k]!);
}
