// src/match/aussie/view/shotSeat.ts — where the set shot card goes, for the card and for the camera, which
// have to agree: in one of the four corners, whichever is furthest from the line between the man and the
// goals. It waits until the picture has been to look at the goals and is on its way back to him. Pure.
import { CENTRE, HALF_GOAL, LENGTH } from '../ground';
import type { AussieSnapshot } from '../snapshot';
import { FIGURE_HALF, FIGURE_PX, type AussieLayout, type Point, type Rect } from './layout';
import { toWorld } from './project';

/** Set shot, ticks: he has marked it, then the goals are shown, and it is this long coming back to him. */
export const LOOK = { from: 18, for: 18, back: 14 } as const;
/** CSS px. The card is always this big, whoever's name is on it. */
export const SHOT_CARD = { w: 212, h: 68 } as const;
const GAP = 8;
/** Under the caller's line; held upright that hangs lower and may take two rows. */
const UNDER = { wide: 5, upright: 48 } as const;
/** Air round the two of them, world px, and this much more than that from the card is as good as any, CSS px. */
const AIR = 9;
const PLENTY = 70;
/** How much of a big post says goals, world px. */
export const STUMP = 44;

/** Top left, top right, bottom left, bottom right: inside whatever has each corner already. */
export function seats(l: AussieLayout): Rect[] {
  const up = l.orientation === 'portrait';
  const left = l.map.x;
  const right = l.boardButton.x + l.boardButton.w - SHOT_CARD.w;
  const top = l.ticker.y + l.ticker.h + (up ? UNDER.upright : UNDER.wide);
  const over = (r: Rect): number => (up ? l.calls : r).y - GAP - SHOT_CARD.h;
  // In a short window the board button's corner is up against the play buttons: go beside them.
  const low = over(l.boardButton);
  const beside = l.dock.x - GAP - SHOT_CARD.w;
  return [[left, top], [beside, top], [left, over(l.map)], [low < l.dock.y + l.dock.h + GAP ? beside : right, low]].map(([x, y]) => ({ x: x!, y: y!, ...SHOT_CARD }));
}

/** How far apart two boxes are; less than nothing when one lies on the other. */
function between(a: Rect, b: Rect): number {
  const x = Math.max(b.x - a.x - a.w, a.x - b.x - b.w);
  const y = Math.max(b.y - a.y - a.h, a.y - b.y - b.h);
  return x > 0 && y > 0 ? Math.hypot(x, y) : Math.max(x, y);
}

/** Where the card is now, CSS px, or null when it is not up: the one place for the whole of a shot. `soon`: or is about to be, for the camera, which makes room for it on its way back. */
export function shotCardAt(l: AussieLayout, s: AussieSnapshot, soon = false): Rect | null {
  const { shot } = s;
  if (!shot || s.tick < shot.start + LOOK.from + LOOK.for + (soon ? 0 : LOOK.back)) return null;
  const way = s.attack[s.men[shot.by]!.side] > 0 ? LENGTH : 0;
  const m = toWorld(shot.mark.x, shot.mark.y);
  const him: Rect = { x: m.x - FIGURE_HALF, y: m.y - FIGURE_PX, w: 2 * FIGURE_HALF, h: FIGURE_PX + 5 };
  const [p, q] = [toWorld(way, CENTRE.y + HALF_GOAL), toWorld(way, CENTRE.y - HALF_GOAL)];
  const goals: Rect = { x: p.x, y: q.y - STUMP, w: q.x - p.x, h: p.y - q.y + STUMP };
  // The picture has the two of them either side of its middle, or as near as they will go to its edges.
  const k = l.artPx;
  const place = (a: keyof Point, size: 'w' | 'h'): [number, number] => {
    const from = Math.min(him[a], goals[a]);
    const room = l.clear[size] / k - 2 * AIR;
    const spare = (l.clear[size] / k - (Math.max(him[a] + him[size], goals[a] + goals[size]) - from)) / 2;
    const at = (r: Rect): number => l.clear[a] + k * Math.max(AIR, Math.min(AIR + room - r[size], r[a] - from + spare));
    return [at(him), at(goals)];
  };
  const [x, y] = [place('x', 'w'), place('y', 'h')];
  const on = [him, goals].map((r, i): Rect => ({ x: x[i]!, y: y[i]!, w: r.w * k, h: r.h * k }));
  // Clear of both, and then the further from what is between them the better.
  const mid: Rect = { x: (on[0]!.x + on[1]!.x) / 2, y: (on[0]!.y + on[1]!.y) / 2, w: on[0]!.w, h: on[0]!.h };
  const clear = (r: Rect): number => Math.min(PLENTY, ...on.map((o) => between(r, o))) + between(r, mid) / 100;
  return seats(l).reduce((a, b) => (clear(b) > clear(a) ? b : a));
}
