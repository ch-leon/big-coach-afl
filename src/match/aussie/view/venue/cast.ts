// src/match/aussie/view/venue/cast.ts — where the people with something to do are, and what they are doing at
// a moment: a pure function of the match's clock and mood, so a pause stops the kids' ball in the air. Pure.
import type { CrowdMood } from '../../../../art/match/crowd';
import { depthOf, toWorld } from '../project';
import { BENCH_BACK, BENCHES, BOARD, KIDS, SIZZLE } from './plan';
import type { BoardState } from './scoreboard';
import { LEDGE } from './scoreboard';

/** One of them now: his frame, his feet in world px, and what he sorts by. `lift`: off the ground, world px. */
export interface Turn { name: string; x: number; y: number; flip: boolean; depth: number }

/** Over the crowd and the roofs, under every footballer: none of them is ever on the field of play. */
const BEHIND = -8400;
/** Milliseconds between one kid kicking it and the other. */
const LEG = 2600;

export function castAt(time: number, calm: boolean, mood: CrowdMood, board: BoardState, out: Turn[] = []): Turn[] {
  out.length = 0;
  const put = (name: string, x: number, y: number, up = 0, flip = false, order = 0): void => {
    const w = toWorld(x, y);
    out.push({ name, x: Math.round(w.x * 2) / 2, y: Math.round((w.y - up) * 2) / 2, flip, depth: BEHIND + (depthOf({ x, y }) + order) / 1000 });
  };
  const t = calm ? LEG * 0.6 : Math.max(0, time);
  // Kick to kick, taught by nobody.
  const n = Math.floor(t / LEG);
  const k = (t % LEG) / LEG;
  const { a, b, dog } = KIDS;
  const [from, to] = n % 2 ? [b, a] : [a, b];
  const fly = Math.max(0, Math.min(1, (k - 0.3) / 0.42));
  const pose = (me: 0 | 1): number => (n % 2 === me ? (k > 0.24 && k < 0.42 ? 1 : 0) : k > 0.62 && k < 0.86 ? 2 : 0);
  put(`kidA${pose(0)}`, a.x, a.y);
  put(`kidB${pose(1)}`, b.x, b.y);
  if (k > 0.3 && k < 0.74) put(`ball${Math.floor(t / 90) % 2}`, from.x + (to.x - from.x) * fly, from.y + (to.y - from.y) * fly, 10 + 4 * 34 * fly * (1 - fly), false, 2);
  // The dog goes with every kick and never gets there first.
  const chase = Math.max(0, Math.min(1, (k - 0.36) / 0.5));
  const run = chase > 0 && chase < 1;
  const side = (n % 2 ? 1 - chase : chase) * 2 - 1;
  put(run ? `dog${Math.floor(t / 110) % 2}` : 'dog2', dog.x + side * 2.3, dog.y + side * 2.1, 0, n % 2 === 1);
  put(`cook${Math.floor(t / 1900) % 4 === 1 ? 1 : 0}`, SIZZLE.x - 0.5, SIZZLE.y - 0.75);
  // The gate: a runner waiting on a message, the trainers, and a coach for each side feeling it.
  const [home, away] = BENCHES;
  const feel = (up: number, down: number): number => (up > 0.45 ? 1 : down > 0.45 ? 2 : 0);
  put(`runner${Math.floor(t / 420) % 5 === 0 ? 1 : 0}`, home!.x1 + 1.3, BENCH_BACK + 2.2);
  put(`trainer${mood.home > 0.4 ? 1 : 0}`, away!.x0 - 0.8, BENCH_BACK + 1.3, 0, true);
  put(`coach${feel(mood.home, mood.groan?.home ?? 0)}`, home!.x0 - 0.9, BENCH_BACK + 1.6);
  put(`coach${feel(mood.away, mood.groan?.away ?? 0)}`, away!.x1 + 1.3, BENCH_BACK + 2.2, 0, true);
  put(`scorer${board.off ? 1 : 0}`, LEDGE - 0.6, BOARD.y + 0.45, BOARD.z - 1);
  // Gulls, wherever a chip has been.
  for (let i = 0; i < 6; i++) put(`gull${(Math.floor(t / 460) + i * 3) % 7 < 2 ? 1 : 0}`, 101 + ((i * 37) % 11) * 0.8, 12.6 + ((i * 23) % 7) * 0.55, 0, i % 2 === 0);
  return out;
}
