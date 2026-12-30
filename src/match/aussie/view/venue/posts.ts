// src/match/aussie/view/venue/posts.ts — the four sticks at each end, two tall and two not, padded at the
// foot in a club's colours. Each is a picture of its own with where its foot is and what it sorts by, so a
// man can run round behind one and in front of the next. Two texels to a world pixel, like the men. Pure.
import { mix, PixelBuffer, shade } from '../../../../art/pixel';
import type { Chunk, ClubPaint } from '../contracts';
import { BEHIND_POST_H, GOAL_POST_H } from '../layout';
import { depthOf, toWorld } from '../project';
import { POSTS, type Post } from './plan';

/** Texels to a world pixel. */
export const FINE = 2;
const INK = 0x1b2230;
const PAINT = [0xffffff, 0xffffff, 0xf0f1ec, 0xd5d9d9, 0xaab2ba] as const;
const PAD_H = 32;
/** The post's middle, texels from the left of its picture. */
export const POST_MID = 13;

/** A piece that stands among the men. `fine`: texels to a world pixel, 1 when left out. */
export interface Piece extends Chunk { depth: number; fine?: number }

export function drawPost(tall: boolean, club: ClubPaint): PixelBuffer {
  const h = (tall ? GOAL_POST_H : BEHIND_POST_H) * FINE;
  const b = new PixelBuffer(POST_MID * 2 + 1, h + 12);
  const foot = h + 4;
  for (let y = 4; y <= foot; y++) {
    // A pole, a touch thinner at the top, with its cap.
    const r = tall && y > h * 0.4 ? 3 : 2;
    for (let i = -r; i <= r; i++) b.set(POST_MID + i, y, y < 6 ? 0xd5d9d9 : PAINT[Math.min(4, Math.round(((i + r) / (r * 2)) * 4))]!);
  }
  const pad = PAD_H * FINE;
  for (let j = 0; j < pad; j++) {
    const round = j < 2 || j > pad - 2 ? 1 : 0;
    const up = pad - j;
    const band = (up > 12 && up < 20) || (up > pad - 18 && up < pad - 10);
    const c = band ? club.trim : club.main;
    for (let i = -8 + round; i <= 8 - round; i++) {
      const v = (i + 8) / 16;
      const seam = j % 21 === 20;
      b.set(POST_MID + i, foot - pad + 1 + j, shade(v < 0.14 ? mix(c, 0xffffff, 0.12) : v < 0.36 ? mix(c, 0xffffff, 0.34) : v > 0.82 ? shade(c, 0.58) : v > 0.62 ? shade(c, 0.8) : c, seam ? 0.86 : 1));
    }
  }
  b.outline(INK);
  // Its own shade on the grass.
  for (let j = -4; j <= 5; j++) for (let i = -11; i <= 12; i++) {
    const y = foot + j;
    if ((i / 12) ** 2 + (j / 5) ** 2 < 1 && y < b.h && !b.data[(y * b.w + POST_MID + i) * 4 + 3]) b.set(POST_MID + i, y, 0x12301f, 0.36);
  }
  return b;
}

/** How see-through a post gets with the ball behind it, how near its middle that starts, and over how much of the way: a man at a run crosses that in a fifth of a second. World px. */
const THROUGH = { alpha: 0.35, near: 9, over: 13 } as const;
const share = (v: number): number => Math.max(0, Math.min(1, v));
/** What must not be lost behind a post: the ball, or whoever has it. The grass under him, how high he is off it and half his width, world px. */
export interface Subject { x: number; ground: number; up: number; half: number }
/** How solid a post is with `at` where he is: 1, unless he is behind it. */
export function solid(post: Post, at: Subject): number {
  const p = toWorld(post.x, post.y);
  const tall = post.tall ? GOAL_POST_H : BEHIND_POST_H;
  const across = share(1 - (Math.abs(at.x - p.x) - at.half * 0.4 - THROUGH.near * 0.5) / THROUGH.over);
  const behind = share((p.y - at.ground + 1) / 5) * share((at.ground - at.up - p.y + tall) / 8);
  return 1 - (1 - THROUGH.alpha) * across * behind;
}

export function postPieces(home: ClubPaint, away: ClubPaint): Piece[] {
  const art = new Map<string, PixelBuffer>();
  return POSTS.map((p, i) => {
    const key = `${p.end}${p.tall}`;
    if (!art.has(key)) art.set(key, drawPost(p.tall, p.end === 'far' ? home : away));
    const buf = art.get(key)!;
    const w = toWorld(p.x, p.y);
    return { name: `post-${i}`, buf, x: w.x - (POST_MID + 0.5) / FINE, y: w.y - (buf.h - 7) / FINE, depth: depthOf(p), fine: FINE };
  });
}
