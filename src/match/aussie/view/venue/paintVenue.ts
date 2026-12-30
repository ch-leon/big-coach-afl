// src/match/aussie/view/venue/paintVenue.ts — the whole ground for one game, as plain pixels: a back layer
// under every man, a front one over them, and what stands between, cut into chunks a phone can upload one
// at a time. It is written as a list of small jobs, so it can be run in one go or a slice at a time with the
// page still answering. The clubs and the weather are all it is told: the same fixture is the same picture.
import { PixelBuffer } from '../../../../art/pixel';
import type { Chunk, PaintedVenue, VenueOptions } from '../contracts';
import { BEHIND_POST_H, GOAL_POST_H, GROUND, type Rect } from '../layout';
import { VenueCanvas } from './canvas';
import { carShade, paintCar } from './cars';
import { crowdAtlas } from './crowd';
import { paintFence } from './fence';
import { fixtureShade, paintBench, paintBenchRoof, paintRoller, paintTower } from './fixtures';
import { groves, trees } from './gums';
import { hillKept, paintHill, paintRugs, paintUmbrella } from './hill';
import { glowAt, gradeLayer, GRADES } from './light';
import { lookOf } from './look';
import { BENCHES, isNear, lampAt, POSTS, TOWERS } from './plan';
import { postPieces } from './posts';
import { paintAwning, paintCanteen, paintRooms, paintSizzle, paintSizzleSign, paintVerandah, paintWashing, roomsShade } from './rooms';
import { boardShade, paintBoard } from './scoreboard';
import { paintSeated, seats } from './seats';
import { ShadeMask } from './shadows';
import { farCars, nearCars, parked, roadCars, siteGround } from './site';
import { paintStand, paintStandRoof, standShade } from './stand';
import { drawCloud } from './sky';
import { tiles, turfPainter } from './turf';

/** Texture edge: a bigger one stalls a phone while it uploads. */
export const CHUNK = 512;
/** Rows of grass to a job. */
const ROWS = 8;
/** What goes over the crowd on the far side and under every man: roofs, awnings. */
export const OVER_DEPTH = -8500;
const OVER: Rect = { x: 340, y: -40, w: 700, h: 560 };
const FRONT: Rect = { x: GROUND.x, y: 200, w: GROUND.w, h: GROUND.y + GROUND.h - 200 };

/**
 * One tile of a layer, trimmed to what is painted; null when nothing is. Each runs a pixel into the next,
 * solid pixels only, so a camera between two pixels never shows a line of nothing down the join.
 */
export function chunkAt(prefix: string, cv: VenueCanvas, cx: number, cy: number): Chunk | null {
  const { buf } = cv;
  const w = Math.min(CHUNK + 1, buf.w - cx);
  const h = Math.min(CHUNK + 1, buf.h - cy);
  let x0 = w; let x1 = -1; let y0 = h; let y1 = -1;
  for (let y = 0; y < h; y++) {
    const row = ((cy + y) * buf.w + cx) * 4 + 3;
    let a = 0;
    while (a < w && !buf.data[row + a * 4]) a++;
    if (a === w) continue;
    let z = w - 1;
    while (!buf.data[row + z * 4]) z--;
    if (a < x0) x0 = a;
    if (z > x1) x1 = z;
    if (y < y0) y0 = y;
    y1 = y;
  }
  if (x1 < 0) return null;
  const part = new PixelBuffer(x1 - x0 + 1, y1 - y0 + 1);
  for (let y = 0; y < part.h; y++) {
    const from = ((cy + y0 + y) * buf.w + cx + x0) * 4;
    part.data.set(buf.data.subarray(from, from + part.w * 4), y * part.w * 4);
  }
  // Half-clear pixels would go down twice on the overlap.
  const clear = (x: number, y: number): void => { const a = (y * part.w + x) * 4 + 3; if (part.data[a]! < 255) part.data[a] = 0; };
  if (x1 === CHUNK) for (let y = 0; y < part.h; y++) clear(part.w - 1, y);
  if (y1 === CHUNK) for (let x = 0; x < part.w; x++) clear(x, part.h - 1);
  return { name: `${prefix}-${cx / CHUNK}-${cy / CHUNK}`, x: cv.ox + cx + x0, y: cv.oy + cy + y0, buf: part };
}
function* chunks(prefix: string, cv: VenueCanvas, into: (c: Chunk) => void): Generator<void> {
  for (let cy = 0; cy < cv.buf.h; cy += CHUNK) for (let cx = 0; cx < cv.buf.w; cx += CHUNK) {
    const c = chunkAt(prefix, cv, cx, cy);
    if (c) into(c);
    yield;
  }
}

/** The jobs, in order. Every `yield` is a place to stop for breath; it says nothing. */
export function* venueJobs(o: VenueOptions): Generator<void, PaintedVenue> {
  const { home, away, weather } = o;
  const grade = GRADES[weather];
  const on = !!grade?.glow;
  const far = farCars();
  const near = nearCars();
  const road = roadCars();
  trees();
  yield;
  const people = seats(home, away);
  yield;
  const wood = groves(GROUND, (x, y) => hillKept(x, y) || parked(far, x, y, 2.4) || parked(near, x, y, 1.6) || people.some((p) => Math.hypot(p.at.x - x, p.at.y - y) < 1.8));
  yield;

  // Where the sun does not get.
  const mask = new ShadeMask(GROUND, lookOf(weather).sun);
  for (const p of POSTS) mask.pole(p.x, p.y, p.tall ? GOAL_POST_H : BEHIND_POST_H, 3);
  standShade(mask); roomsShade(mask); fixtureShade(mask); boardShade(mask);
  for (const c of [...far, ...near, ...road]) carShade(mask, c);
  for (const p of people) if (p.legs === 'stand') { if (lookOf(weather).sun) mask.pole(p.at.x, p.at.y, 34, 5); else mask.blob(p.at.x, p.at.y, 7, 3); }
  yield;
  for (let i = 0; i < wood.length; i++) {
    const t = wood[i]!;
    mask.sprite(t.tree.buf, t.tree.fx, t.tree.fy, t.x, t.y);
    if (i % 12 === 11) yield;
  }
  tiles();
  yield;

  const back = new VenueCanvas(GROUND);
  const mow = turfPainter(back, o, mask, siteGround(weather));
  for (let y = 0; y < GROUND.h; y += ROWS) { mow(y, y + ROWS); yield; }
  for (let i = 0; i < 5; i++) { paintHill(back, weather, i, 5); yield; }

  // Whatever stands on the far side, from the back of the picture to the front.
  type Job = { d: number; paint: () => void };
  const jobs: Job[] = [];
  const job = (d: number, paint: () => void): void => { jobs.push({ d, paint }); };
  for (const t of wood) if (!isNear(t.x, t.y)) job(t.x + t.y, () => back.stamp(t.tree.buf, t.tree.fx, t.tree.fy, t.x, t.y));
  for (const t of TOWERS) if (!isNear(t.x, t.y)) job(t.x + t.y, () => paintTower(back, t, on));
  for (const c of [...far, ...road]) job(c.x + c.y, () => paintCar(back, c));
  job(41, () => paintStand(back, home));
  job(76, () => paintBoard(back, home));
  job(20.5, () => paintCanteen(back, home));
  job(94, () => paintRooms(back, home));
  job(126, () => paintWashing(back, 113.4, 12.6, home));
  jobs.sort((a, b) => a.d - b.d);
  for (let i = 0; i < jobs.length; i++) { jobs[i]!.paint(); if (i % 6 === 5) yield; }
  yield;
  paintUmbrella(back, home);
  paintRugs(back, home, away);
  paintRoller(back);
  paintSizzle(back, home);
  paintSizzleSign(back);
  paintSeated(back, people, (s) => s.view === 'front' && s.place !== 'bench');
  yield;
  paintFence(back, home, away, false);
  for (const b of BENCHES) paintBench(back, b.x0, b.x1, b.side === 'home' ? home : away);
  paintSeated(back, people, (s) => s.place === 'bench');
  yield;

  const over = new VenueCanvas(OVER);
  paintStandRoof(over, home);
  yield;
  paintVerandah(over, home);
  paintAwning(over, home);
  for (const b of BENCHES) paintBenchRoof(over, b.x0, b.x1, b.side === 'home' ? home : away);
  yield;

  const front = new VenueCanvas(FRONT);
  paintFence(front, home, away, true);
  yield;
  const ours: Job[] = [];
  for (const t of wood) if (isNear(t.x, t.y)) ours.push({ d: t.x + t.y, paint: () => front.stamp(t.tree.buf, t.tree.fx, t.tree.fy, t.x, t.y) });
  for (const t of TOWERS) if (isNear(t.x, t.y)) ours.push({ d: t.x + t.y, paint: () => paintTower(front, t, on) });
  for (const c of near) ours.push({ d: c.x + c.y, paint: () => paintCar(front, c) });
  ours.sort((a, b) => a.d - b.d);
  paintSeated(front, people, (s) => s.view === 'back');
  for (let i = 0; i < ours.length; i++) { ours[i]!.paint(); if (i % 6 === 5) yield; }
  yield;

  if (grade) {
    for (const cv of [back, over, front]) {
      for (let y = 0; y < cv.buf.h; y += 48) { gradeLayer(cv, grade, y, y + 48); yield; }
    }
    for (const t of TOWERS) {
      const l = lampAt(t);
      for (const cv of isNear(t.x, t.y) ? [front] : [back, over]) {
        glowAt(cv, l.x, l.y, 78, 60, grade.lamp, 0.46 * grade.glow);
        glowAt(cv, l.x, l.y, 24, 18, 0xffffff, 0.5 * grade.glow);
      }
    }
    yield;
  }

  const out: PaintedVenue = { back: [], front: [], standing: postPieces(home, away) };
  yield* chunks('back', back, (c) => out.back.push(c));
  yield* chunks('over', over, (c) => out.standing.push({ ...c, depth: OVER_DEPTH }));
  yield* chunks('front', front, (c) => out.front.push(c));
  crowdAtlas(o, 'front');
  yield;
  crowdAtlas(o, 'back');
  yield;
  if (weather === 'fine') drawCloud();
  return out;
}

export function paintVenue(o: VenueOptions): PaintedVenue {
  const jobs = venueJobs(o);
  for (;;) { const step = jobs.next(); if (step.done) return step.value; }
}

/** How many jobs there are, near enough, for a loading bar: some weather is a coat of light over the lot. */
const JOBS = { fine: 174, dusk: 222, rain: 222 } as const;

/** How long it works before it lets the page have a turn, ms. Every turn costs a whole picture of the curtain, so a turn after each small job is most of the wait. */
const STINT = 26;

/** The same, letting go of the page every stint. `onShare`: how far through, 0 to 1. */
export async function paintVenueSoon(o: VenueOptions, onShare: (share: number) => void): Promise<PaintedVenue> {
  const jobs = venueJobs(o);
  // A message to ourselves: the page gets its turn, without the wait a timer adds each time.
  const { port1, port2 } = new MessageChannel();
  const breath = (): Promise<void> => new Promise((next) => { port1.onmessage = () => { next(); }; port2.postMessage(0); });
  for (let n = 0, began = performance.now(); ; n++) {
    const step = jobs.next();
    if (step.done) { port1.close(); onShare(1); return step.value; }
    if (performance.now() - began < STINT) continue;
    onShare(Math.min(0.99, n / JOBS[o.weather]));
    await breath();
    began = performance.now();
  }
}
