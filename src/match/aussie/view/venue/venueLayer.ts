// src/match/aussie/view/venue/venueLayer.ts — the ground in a Phaser scene: the only file here that touches
// one. It uploads what paintVenue drew, puts each piece at its depth, and once a frame moves the few things
// that move: the crowd, the kids and the dog, the scoreboard, the lamps, the rain. Everything follows the
// match's clock and the snapshot, so a pause holds it all still and a seek finds it as it was.
import Phaser from 'phaser';
import { drawGlow } from '../../../../art/match/atmosphere';
import { CAST, crowdFrameName, crowdPose, fanSpot, flagFrameName, flagSpot, flipForSeat, memberForSeat, poseLift, POSE_FRAME, shirtForSeat, shirtSide, type CrowdMood } from '../../../../art/match/crowd';
import { FAN_PX } from '../../../../art/match/fans';
import { PixelBuffer, toTexture } from '../../../../art/pixel';
import { fineBlitter } from '../../../../scenes/fineBlitter';
import type { AussieEvent } from '../../snapshot';
import { DEPTH, type PaintedVenue, type VenueLayer, type VenueOptions } from '../contracts';
import { castAt, type Turn } from './cast';
import { crowdAtlas, crowdMood, MEMORY } from './crowd';
import { GRADES, lightAt, tintBuffer } from './light';
import { lampAt, POSTS, TOWERS } from './plan';
import { cast, CELL } from './people';
import { solid, type Piece, type Subject } from './posts';
import { boardKey, boardState, drawFace, FACE, faceAt } from './scoreboard';
import { seats, type Seat } from './seats';
import { birds, birdSheet, CLOUD_ALPHA, clouds, drawCloud, under } from './sky';
import { flakeAtlas, flakes, MOST, type Flake } from './weather';

/** Real milliseconds to a beat of the crowd. */
const BEAT = 130;
interface Frame { name: string; x: number; y: number; w: number; h: number }
interface Fan { seat: Seat; member: number; side: 'home' | 'away' | null; bob: Phaser.GameObjects.Bob; y: number; frame: number; flag: Phaser.GameObjects.Bob | null; flagY: number }

/** The ground, and what the scene tells it besides the match. */
export interface Ground extends VenueLayer {
  /** Who is being watched, as drawn this frame: a post he is behind goes thin while he is. */
  uncover(at: Subject): void;
}

let serial = 0;

/** Who is in a seat: his own number says, unless he is on the bench with his top on. */
export function memberOf(s: Seat): { member: number; side: 'home' | 'away' | null } {
  if (s.shirt === undefined) return { member: memberForSeat(s), side: shirtSide(shirtForSeat(s)) };
  const wear = CAST.flatMap((m, i) => (m.shirt === s.shirt ? [i] : []));
  return { member: wear[Math.floor(s.r * wear.length)]!, side: shirtSide(s.shirt) };
}

export function addVenue(scene: Phaser.Scene, o: VenueOptions & { painted: PaintedVenue }): Ground {
  const id = ++serial;
  const keys: string[] = [];
  const objects: Phaser.GameObjects.GameObject[] = [];
  const grade = GRADES[o.weather];
  const lit = (buf: PixelBuffer, x: number, y: number): PixelBuffer => (grade ? tintBuffer(buf, lightAt(grade, x, y)) : buf);

  const texture = (name: string, buf: PixelBuffer, frames: readonly Frame[] = []): string => {
    const key = `aussie-venue-${id}-${name}`;
    toTexture(scene, key, buf);
    keys.push(key);
    const t = scene.textures.get(key);
    for (const f of frames) t.add(f.name, 0, f.x, f.y, f.w, f.h);
    return key;
  };
  const own = <T extends Phaser.GameObjects.GameObject>(g: T): T => { objects.push(g); return g; };
  const image = (x: number, y: number, key: string, depth: number): Phaser.GameObjects.Image => own(scene.add.image(x, y, key).setOrigin(0, 0).setDepth(depth));

  // ── What was painted ──
  for (const c of o.painted.back) image(c.x, c.y, texture(c.name, c.buf), DEPTH.ground);
  for (const c of o.painted.front) image(c.x, c.y, texture(c.name, c.buf), DEPTH.front);
  const shared = new Map<PixelBuffer, string>();
  const sticks: Phaser.GameObjects.Image[] = [];
  for (const c of o.painted.standing as readonly Piece[]) {
    let key = shared.get(c.buf);
    if (!key) shared.set(c.buf, (key = texture(c.name, c.buf)));
    const g = image(c.x, c.y, key, c.depth).setScale(1 / (c.fine ?? 1));
    // They come first, in the order they were planted (postPieces).
    if (sticks.length < POSTS.length) sticks.push(g);
  }

  // ── The lamps ──
  const glowing = grade && grade.glow > 0 ? grade : null;
  const shine = (sway: number): number => (0.5 + 0.04 * sway) * (glowing?.glow ?? 0);
  const glowKey = glowing ? texture('glow', drawGlow(64)) : '';
  const glows = !glowing ? [] : TOWERS.map((t) => {
    const l = lampAt(t);
    return own(scene.add.image(l.x, l.y, glowKey).setDepth(DEPTH.crowdFront + 1).setBlendMode(Phaser.BlendModes.ADD).setTint(glowing.lamp).setScale(3, 2.4).setAlpha(shine(0)));
  });

  // ── The crowd: one atlas a side, one batch of quads each ──
  const fans: Fan[] = [];
  const all = seats(o.home, o.away).sort((a, b) => a.y - b.y || a.x - b.x);
  for (const view of ['front', 'back'] as const) {
    const atlas = crowdAtlas(o, view);
    const blit = own(fineBlitter(scene, texture(`crowd-${view}`, atlas.buf, atlas.frames), FAN_PX).setDepth(view === 'front' ? DEPTH.crowdBack : DEPTH.crowdFront));
    for (const seat of all) {
      if (seat.view !== view) continue;
      const spot = fanSpot(seat);
      const flip = flipForSeat(seat);
      let flag: Phaser.GameObjects.Bob | null = null;
      let flagY = 0;
      if (seat.flag && view === 'front') {
        const f = flagSpot(spot, flip);
        flag = blit.create(f.x, f.y, flagFrameName(0));
        flag.setFlipX(flip);
        flagY = f.y;
      }
      const who = memberOf(seat);
      const bob = blit.create(spot.x, spot.y, crowdFrameName(who.member, 0));
      bob.setFlipX(flip);
      fans.push({ seat, ...who, bob, y: spot.y, frame: 0, flag, flagY });
    }
  }

  // ── The ones with something to do ──
  const people = cast(o.home, o.away);
  const COLS = 8;
  const sheet = new PixelBuffer(COLS * CELL.w, Math.ceil(people.length / COLS) * CELL.h);
  const cells = people.map((p, i) => {
    const x = (i % COLS) * CELL.w;
    const y = Math.floor(i / COLS) * CELL.h;
    sheet.blit(p.buf, x, y);
    return { name: p.name, x, y, w: CELL.w, h: CELL.h };
  });
  const castKey = texture('cast', lit(sheet, 100, 10), cells);
  const turns: Turn[] = [];
  const actors: Phaser.GameObjects.Image[] = [];

  // ── The scoreboard ──
  const boardTex = `aussie-venue-${id}-board`;
  const board = scene.textures.createCanvas(boardTex, FACE.w, FACE.h);
  if (board) { keys.push(boardTex); const at = faceAt(); image(at.x, at.y, boardTex, DEPTH.ground + 1); }
  let shown = '';

  // ── The weather ──
  const wet = o.weather !== 'fine';
  const sky = flakeAtlas();
  const air = wet ? own(scene.add.blitter(0, 0, texture('sky', sky.buf, sky.frames)).setDepth(DEPTH.weather)) : null;
  const drops = air ? Array.from({ length: MOST }, () => { const b = air.create(0, 0, 'splash'); b.setVisible(false); return b; }) : [];
  const inAir: Flake[] = [];
  const shade = clouds(o.weather, 0, true).length ? texture('cloud', drawCloud()) : '';
  const shades = clouds(o.weather, 0, true).map(() => own(scene.add.image(0, 0, shade).setDepth(DEPTH.marks - 1).setAlpha(CLOUD_ALPHA)));
  const flock = birdSheet();
  const birdKey = texture('birds', flock.buf, flock.frames);
  const mob: { bird: Phaser.GameObjects.Image; under: Phaser.GameObjects.Image }[] = [];

  // ── Each frame ──
  let kept: AussieEvent[] = [];
  let lastTick = -1;
  let lastBeat = NaN;

  const seatCrowd = (mood: CrowdMood, beat: number, calm: boolean): void => {
    for (const f of fans) {
      const pose = crowdPose(f.seat.r, f.side, calm ? 0 : beat, mood, f.seat.along);
      const frame = POSE_FRAME[pose];
      if (frame !== f.frame) { f.frame = frame; f.bob.setFrame(crowdFrameName(f.member, frame)); }
      f.bob.y = f.y - poseLift(pose);
      if (!f.flag) continue;
      f.flag.setFrame(flagFrameName(mood.home > 0.3 ? 1 + (calm ? 0 : (beat + (f.y & 3)) % 3) : 0));
      f.flag.y = f.flagY - poseLift(pose);
    }
  };

  return {
    update(s, time, calm, past) {
      const jumped = s.tick < lastTick || s.tick > lastTick + 12;
      if (past === undefined) {
        // Nobody has kept the events for us, so remember what we are shown.
        if (s.tick < lastTick) kept = kept.filter((e) => e.tick <= s.tick);
        if (s.tick !== lastTick) kept.push(...s.events);
        if (kept.length > 400) kept = kept.filter((e) => s.tick - e.tick <= MEMORY);
      }
      const events = past ?? kept;
      const mood = crowdMood(s, events);
      const beat = Math.floor(time / BEAT);
      if (beat !== lastBeat || jumped) seatCrowd(mood, beat, calm);
      lastTick = s.tick;
      lastBeat = beat;

      const face = boardState(s, events);
      const key = boardKey(face);
      if (board && key !== shown) {
        shown = key;
        const art = lit(drawFace(face, o.home, o.away), 76, 2);
        const ctx = board.getContext();
        const img = ctx.createImageData(art.w, art.h);
        img.data.set(art.data);
        ctx.putImageData(img, 0, 0);
        board.refresh();
      }

      castAt(time, calm, mood, face, turns);
      for (let i = 0; i < Math.max(turns.length, actors.length); i++) {
        const t = turns[i];
        const a = (actors[i] ??= own(scene.add.image(0, 0, castKey, cells[0]!.name).setOrigin(CELL.x / CELL.w, CELL.y / CELL.h).setScale(1 / FAN_PX)));
        a.setVisible(!!t);
        if (t) a.setFrame(t.name).setPosition(t.x, t.y).setFlipX(t.flip).setDepth(t.depth);
      }

      if (air) {
        // Where the camera is now: its worldView is only brought up to date when it draws, a frame late after a cut.
        const cam = scene.cameras.main;
        const [w, h] = [cam.width / cam.zoom, cam.height / cam.zoom];
        const n = flakes(o.weather, time, { x: cam.scrollX + (cam.width - w) / 2, y: cam.scrollY + (cam.height - h) / 2, w, h }, calm, inAir);
        drops.forEach((d, i) => {
          const f = i < n ? inAir[i]! : null;
          d.setVisible(!!f);
          if (!f) return;
          d.setFrame(f.frame);
          d.x = f.x;
          d.y = f.y;
          d.setAlpha(f.alpha);
        });
      }
      const sky = clouds(o.weather, time, calm);
      shades.forEach((g, i) => g.setPosition(Math.round(sky[i]!.x), Math.round(sky[i]!.y)).setFlipX(sky[i]!.flip));
      const up = birds(o.weather, time, calm);
      for (let i = 0; i < Math.max(up.length, mob.length); i++) {
        const b = up[i];
        const g = (mob[i] ??= {
          bird: own(scene.add.image(0, 0, birdKey, 'bird1').setScale(0.5).setDepth(DEPTH.weather - 1)),
          under: own(scene.add.image(0, 0, birdKey, 'under1').setScale(0.5).setDepth(DEPTH.shadow - 1).setAlpha(0.32)),
        });
        g.bird.setVisible(!!b);
        g.under.setVisible(!!b);
        if (!b) continue;
        g.bird.setPosition(b.x, b.ground - b.up).setFrame(`bird${b.wing}`).setFlipX(b.flip);
        const u = under(b);
        g.under.setPosition(u.x, u.y).setFrame(`under${b.wing}`).setFlipX(b.flip);
      }
      if (!calm) glows.forEach((g, i) => g.setAlpha(shine(Math.sin(time / 900 + i * 2))));
    },
    uncover(at) {
      sticks.forEach((g, i) => g.setAlpha(solid(POSTS[i]!, at)));
    },
    destroy() {
      for (const g of objects) g.destroy();
      objects.length = 0;
      actors.length = 0;
      for (const k of keys) if (scene.textures.exists(k)) scene.textures.remove(k);
      keys.length = 0;
    },
  };
}
