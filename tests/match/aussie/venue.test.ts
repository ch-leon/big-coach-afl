// tests/match/aussie/venue.test.ts — the ground as it is painted: it covers what the camera can show, it is
// the same every time, nothing on it hides the play, and every sign can be read to its last letter.
import { beforeAll, describe, expect, it } from 'vitest';
import { crowdPose } from '../../../src/art/match/crowd';
import { inside, LENGTH, CENTRE, POST_GAP } from '../../../src/match/aussie/ground';
import type { AussieEvent, AussieSnapshot } from '../../../src/match/aussie/snapshot';
import { DEPTH, type ClubPaint, type PaintedVenue, type VenueOptions, type Weather } from '../../../src/match/aussie/view/contracts';
import { GROUND } from '../../../src/match/aussie/view/layout';
import { depthOf, toField, toWorld } from '../../../src/match/aussie/view/project';
import { castAt } from '../../../src/match/aussie/view/venue/cast';
import { crowdMood } from '../../../src/match/aussie/view/venue/crowd';
import { feet, hang, walk } from '../../../src/match/aussie/view/venue/fence';
import { rugs } from '../../../src/match/aussie/view/venue/hill';
import { CHUNK, OVER_DEPTH, paintVenue, paintVenueSoon, venueJobs } from '../../../src/match/aussie/view/venue/paintVenue';
import { cast } from '../../../src/match/aussie/view/venue/people';
import { AISLE, AISLES, BOARD, headroom, hillZ, isNear, POSTS, reach, rowY, rowZ, STAND, TOWERS } from '../../../src/match/aussie/view/venue/plan';
import { postPieces, solid, type Piece } from '../../../src/match/aussie/view/venue/posts';
import { boardKey, boardState, COLS, drawFace, FACE, shortName } from '../../../src/match/aussie/view/venue/scoreboard';
import { APART, seats } from '../../../src/match/aussie/view/venue/seats';
import { nearCars } from '../../../src/match/aussie/view/venue/site';
import { birds, birdSheet, clouds, under } from '../../../src/match/aussie/view/venue/sky';
import { signText, signWidth } from '../../../src/match/aussie/view/venue/signwriting';
import { flakes, MOST, type Flake } from '../../../src/match/aussie/view/venue/weather';

const home: ClubPaint = { main: 0xf2c230, trim: 0x1d2a57, name: 'Coolibah Flat', short: 'COO' };
const away: ClubPaint = { main: 0x8e1f3b, trim: 0xf4f1e6, name: 'Mallee Towers', short: 'MAL' };
const at = (weather: Weather): VenueOptions => ({ home, away, weather });

/** Enough of a snapshot for the ground, which looks at the score, the ball and the clock. */
const snap = (over: Partial<AussieSnapshot> = {}): AussieSnapshot => ({
  tick: 100, events: [], phase: 'play', phaseAt: 0, reason: null, passage: { n: 2, of: 6 }, clock: null, men: [], ball: { kind: 'loose', at: CENTRE },
  contest: null, shot: null, possession: null, attack: { home: 1, away: -1 }, score: { home: { goals: 3, behinds: 2 }, away: { goals: 1, behinds: 4 } },
  pending: { home: null, away: null }, finished: false, ...over,
});
const event = (kind: AussieEvent['kind'], tick: number, side: 'home' | 'away', more: Partial<AussieEvent> = {}): AussieEvent => ({ kind, tick, side, man: 1, other: null, at: CENTRE, ...more });

let fine: PaintedVenue;
beforeAll(() => { fine = paintVenue(at('fine')); }, 30_000);
const all = (p: PaintedVenue) => [...p.back, ...p.front, ...p.standing];

describe('the picture of the ground', () => {
  it('covers all the camera can show, with no hole in it', () => {
    const seen = new Uint8Array(GROUND.w * GROUND.h);
    for (const c of fine.back) for (let y = 0; y < c.buf.h; y++) for (let x = 0; x < c.buf.w; x++) {
      if (c.buf.data[(y * c.buf.w + x) * 4 + 3] === 255) seen[(c.y - GROUND.y + y) * GROUND.w + c.x - GROUND.x + x] = 1;
    }
    expect(seen.indexOf(0)).toBe(-1);
  });

  it('comes in pieces a phone can take, and not too much of it', () => {
    let texels = 0;
    for (const c of all(fine)) {
      expect(Math.max(c.buf.w, c.buf.h), c.name).toBeLessThanOrEqual(CHUNK + 1);
      texels += c.buf.w * c.buf.h;
    }
    expect(texels).toBeLessThan(4.2e6);
    expect(new Set(all(fine).map((c) => c.name)).size).toBe(all(fine).length);
  });

  it('is the same every time, in one go or a slice at a time', async () => {
    const shares: number[] = [];
    const again = await paintVenueSoon(at('fine'), (s) => shares.push(s));
    const [a, b] = [all(fine), all(again)];
    expect(b.map((c) => [c.name, c.x, c.y])).toEqual(a.map((c) => [c.name, c.x, c.y]));
    for (let i = 0; i < a.length; i++) expect(Buffer.compare(Buffer.from(a[i]!.buf.data.buffer), Buffer.from(b[i]!.buf.data.buffer)), a[i]!.name).toBe(0);
    // Small enough jobs that the page keeps answering, and a bar that only goes up.
    let jobs = 0;
    for (const run = venueJobs(at('fine')); !run.next().done;) jobs++;
    expect(jobs).toBeGreaterThan(90);
    expect(shares.length).toBeGreaterThan(5);
    expect(shares.every((s, i) => i === 0 || s >= shares[i - 1]!)).toBe(true);
    expect(shares[shares.length - 1]).toBe(1);
  }, 30_000);

  it('changes with the weather', () => {
    const wet = paintVenue(at('rain'));
    expect(Buffer.compare(Buffer.from(fine.back[0]!.buf.data.buffer), Buffer.from(wet.back[0]!.buf.data.buffer))).not.toBe(0);
  }, 30_000);
});

describe('nothing hides the play', () => {
  it('keeps the front layer off the field', () => {
    let over = 0;
    for (const c of fine.front) for (let y = 0; y < c.buf.h; y++) for (let x = 0; x < c.buf.w; x++) {
      if (c.buf.data[(y * c.buf.w + x) * 4 + 3]! > 0 && inside(toField(c.x + x + 0.5, c.y + y + 0.5))) over++;
    }
    expect(over).toBe(0);
  });
  it('keeps every roof off it too', () => {
    let over = 0;
    for (const c of fine.standing) if (c.depth === OVER_DEPTH) for (let y = 0; y < c.buf.h; y++) for (let x = 0; x < c.buf.w; x++) {
      if (c.buf.data[(y * c.buf.w + x) * 4 + 3]! > 0 && inside(toField(c.x + x + 0.5, c.y + y + 0.5))) over++;
    }
    expect(over).toBe(0);
  });
  it('stands nobody on the near side where his arms would reach it', () => {
    for (const s of seats(home, away)) {
      if (s.view !== 'back') continue;
      // The top of a jumping fan with his hands up: 26 px of him and 6 of air.
      for (const dx of [-8, 0, 7]) expect(inside(toField(s.x + dx, s.y - 32)), `${s.at.x},${s.at.y}`).toBe(false);
    }
  });
  it('has nothing over 45 px within six metres of the near line', () => {
    for (const s of seats(home, away)) if (s.view === 'back' && reach(s.at.x, s.at.y) < 6) expect(toWorld(s.at.x, s.at.y).y - (s.y - 32)).toBeLessThanOrEqual(45);
    for (const c of nearCars()) expect(reach(c.x, c.y)).toBeGreaterThan(6);
    for (const t of TOWERS) if (isNear(t.x, t.y)) expect(headroom(t.x, t.y)).toBeGreaterThan(t.h);
  });
  it('keeps the kids, the dog and the trainers off it', () => {
    const names = new Set(cast(home, away).map((c) => c.name));
    const face = boardState(snap(), []);
    for (let t = 0; t < 12_000; t += 170) for (const p of castAt(t, false, { home: 1, away: 0, groan: { home: 0, away: 1 } }, face)) {
      expect(names, p.name).toContain(p.name);
      expect(inside(toField(p.x, p.y)), p.name).toBe(false);
      expect(p.depth).toBeLessThan(DEPTH.marks);
    }
  });
});

describe('the posts', () => {
  it('stand where the sim says they are, and sort with the men', () => {
    const posts = fine.standing.filter((c) => c.name.startsWith('post')) as Piece[];
    expect(posts).toHaveLength(8);
    for (const [i, end] of [0, LENGTH].entries()) for (const [j, k] of [-1.5, -0.5, 0.5, 1.5].entries()) {
      const p = posts[i * 4 + j]!;
      const foot = { x: end, y: CENTRE.y + k * POST_GAP };
      const w = toWorld(foot.x, foot.y);
      expect(p.depth).toBe(depthOf(foot));
      // Its middle column and its foot, to half a world pixel.
      expect(Math.abs(p.x + p.buf.w / 2 / p.fine! - w.x)).toBeLessThan(0.51);
      const solid = (y: number): boolean => p.buf.data[(y * p.buf.w + (p.buf.w >> 1)) * 4 + 3] === 255;
      let y = p.buf.h - 1;
      while (!solid(y)) y--;
      expect(Math.abs(p.y + y / p.fine! - w.y)).toBeLessThanOrEqual(1.5);
    }
  });
  it('are two tall ones between two short ones', () => {
    const h = postPieces(home, away).map((p) => p.buf.h);
    for (const o of [0, 4]) { expect(h[o + 1]).toBe(h[o + 2]); expect(h[o]).toBe(h[o + 3]); expect(h[o + 1]!).toBeGreaterThan(h[o]! * 1.4); }
    expect(POSTS).toHaveLength(8);
  });
  it('thin out while the man with the ball is behind one, and only then', () => {
    const post = POSTS[5]!;
    const p = toWorld(post.x, post.y);
    const him = (x: number, ground: number): number => solid(post, { x: p.x + x, ground: p.y + ground, up: 0, half: 13 });
    expect(him(0, -10)).toBeCloseTo(0.35, 6);
    expect(him(0, 12)).toBe(1);
    expect(him(40, -10)).toBe(1);
    expect(him(0, -140)).toBe(1);
    // It comes and goes over a few strides, not in a blink: at a run he covers 5 px a tick.
    for (let x = -40; x < 40; x += 5) expect(Math.abs(him(x + 5, -10) - him(x, -10))).toBeLessThan(0.3);
  });
});

describe('over the ground', () => {
  it('has clouds going by on a fine day, and none that jump into the picture', () => {
    expect(clouds('rain', 5000, false)).toEqual([]);
    for (let t = 0; t < 400_000; t += 1000) clouds('fine', t, false).forEach((c, i) => {
      const n = clouds('fine', t + 1000, false)[i]!;
      if (n.x < c.x) expect(c.x - 220).toBeGreaterThan(GROUND.x + GROUND.w - 12);
      else expect(n.x - c.x).toBeLessThan(20);
    });
    expect(clouds('fine', 90_000, true)).toEqual(clouds('fine', 0, true));
  });
  it('has a mob of birds now and then, the same ones every time, well over their heads', () => {
    let up = 0;
    for (let t = 0; t < 260_000; t += 500) {
      const mob = birds('fine', t, false);
      expect(mob).toEqual(birds('fine', t, false));
      if (mob.length) up++;
      for (const b of mob) { expect(b.up).toBeGreaterThan(80); expect(under(b).x).toBeGreaterThan(b.x); }
    }
    expect(up / 520).toBeGreaterThan(0.2);
    expect(up / 520).toBeLessThan(0.45);
    expect(birds('fine', 16_000, true)).toEqual([]);
    expect(new Set(birdSheet().frames.map((f) => f.name)).size).toBe(6);
  });
});

describe('the crowd', () => {
  const crowd = seats(home, away);
  it('is a good one for a Saturday', () => {
    expect(crowd.length).toBeGreaterThanOrEqual(420);
    expect(crowd.length).toBeLessThanOrEqual(480);
    expect(seats(home, away)).toEqual(crowd);
  });
  it('sits on the benches, a proper distance apart', () => {
    const stand = crowd.filter((s) => s.place === 'stand');
    expect(stand.length).toBeGreaterThan(80);
    for (const s of stand) {
      const k = Array.from({ length: STAND.rows }, (_, i) => i).find((i) => s.at.y < rowY(i) - 0.5 && s.at.y > rowY(i) - 1.4);
      expect(k, `${s.at.y}`).toBeDefined();
      const z = toWorld(s.at.x, s.at.y).y - s.y;
      expect(Math.abs(z - rowZ(k!))).toBeLessThan(3);
      expect(s.at.x).toBeGreaterThan(STAND.x0);
      expect(s.at.x).toBeLessThan(STAND.x1);
      for (const a of AISLES) expect(Math.abs(s.at.x - a)).toBeGreaterThan(AISLE);
      for (const o of stand) if (o !== s && o.at.y === s.at.y) expect(Math.abs(o.at.x - s.at.x)).toBeGreaterThanOrEqual(APART - 1e-9);
    }
  });
  it('has a rug under everybody on the hill', () => {
    const cloths = rugs(home, away);
    for (const s of crowd) if (s.place === 'hill') {
      expect(cloths.some((g) => Math.abs((s.at.x - g.x) * g.tx + (s.at.y - g.y) * g.ty) < g.half && Math.abs((s.at.x - g.x) * g.ty - (s.at.y - g.y) * g.tx) < 0.7)).toBe(true);
      expect(hillZ(s.at.x, s.at.y)).toBeGreaterThan(0);
    }
  });
  it('jumps for its own goal, sags at the other, and is in the same mood after a seek', () => {
    const past = [event('goal', 90, 'home'), event('goal', 300, 'away')];
    const mood = crowdMood(snap(), past);
    expect(mood.home).toBeGreaterThan(0.9);
    expect(mood.away).toBe(0);
    expect(mood.groan!.away).toBeGreaterThan(0.8);
    expect(crowdMood(snap(), past.slice(0, 1))).toEqual(mood);
    const poses = (side: 'home' | 'away'): number[] => crowd.map((s) => crowdPose(s.r, side, 40, mood, s.along));
    expect(poses('home').filter((p) => p >= 2 && p <= 4).length).toBeGreaterThan(crowd.length * 0.8);
    expect(poses('away').filter((p) => p === 5).length).toBeGreaterThan(crowd.length * 0.7);
    expect(crowdMood(snap({ tick: 100 + 300 }), past.slice(0, 1)).home).toBe(0);
  });
  it('looks up for a high ball', () => {
    const ball: AussieSnapshot['ball'] = { kind: 'air', what: 'kick', from: CENTRE, to: { x: 80, y: 38 }, z0: 1, z1: 2, peak: 7, t0: 90, ticks: 40, hops: 0, by: 1, side: 'home', target: null, leaves: null };
    expect(crowdMood(snap({ ball }), []).up).toBe(1);
    expect(crowdMood(snap(), []).up).toBe(0);
  });
});

describe('the signs', () => {
  const clubs: ClubPaint[] = [home, away, { ...home, name: 'Upper Wagga Wombat Wanderers', short: 'WWWW' }, { ...away, name: 'Bo', short: 'B' }];
  it('are cut to fit their words, and hang whole between the ends of the fence', () => {
    const foot = feet(walk(false));
    for (const h of clubs) for (const a of clubs) {
      const hung = hang(foot, h, a);
      expect(hung.length).toBeGreaterThanOrEqual(7);
      let end = -Infinity;
      for (const { panel, at: from } of hung) {
        expect(panel.left, panel.text).toBeGreaterThanOrEqual(4);
        expect(panel.left + panel.inked, panel.text).toBeLessThanOrEqual(panel.w - 4);
        expect(from).toBeGreaterThan(end);
        end = from + panel.w;
        for (let x = from; x < end; x++) expect(foot.has(x)).toBe(true);
      }
    }
  });
  it('put every pixel of every letter on the board', () => {
    for (const { panel } of hang(feet(walk(false)), home, away)) {
      let dots = 0;
      signText(panel.text, () => { dots++; }, panel.h === 15 && panel.left === 6 ? 'tall' : 'bold');
      const counts = new Map<number, number>();
      for (let y = 0; y < panel.h; y++) for (let x = 0; x < panel.w; x++) { const c = panel.at(x, y); counts.set(c, (counts.get(c) ?? 0) + 1); }
      expect([...counts.values()], panel.text).toContain(dots);
    }
  });
});

describe('the scoreboard', () => {
  it('has room for any score and any club', () => {
    for (const c of [home, away, { ...home, short: 'WWWW' }, { ...home, short: 'MMM' }]) {
      const n = shortName(c);
      expect(n.text.length).toBeGreaterThan(1);
      expect(COLS.name + signWidth(n.text, n.hand)).toBeLessThan(COLS.goals.x);
    }
    expect(signWidth('88', 'thin') * 2).toBeLessThanOrEqual(COLS.goals.w - 2);
    expect(signWidth('188', 'thin') * 2).toBeLessThanOrEqual(COLS.total.w - 2);
    expect(COLS.total.x + COLS.total.w).toBeLessThanOrEqual(BOARD.w);
    for (const s of [snap(), snap({ passage: { n: 12, of: 12 } }), snap({ passage: null }), snap({ finished: true }), snap({ clock: { quarter: 4, quarters: 4, left: 1199, running: true } })]) {
      expect(signWidth(boardState(s, []).strip, 'thin')).toBeLessThan(BOARD.w - 6);
    }
  });
  it('shows both clubs, and changes a plate a little after the goal', () => {
    const goal = [event('goal', 90, 'home')];
    const when = (tick: number) => boardState(snap({ tick }), goal);
    expect(when(95).score.home.goals).toBe(2);
    expect(when(110).off).toEqual({ side: 'home', plate: 'goals' });
    expect(when(200).score.home).toEqual({ goals: 3, behinds: 2 });
    expect(when(200).off).toBeNull();
    expect(new Set([95, 110, 200].map((t) => boardKey(when(t)))).size).toBe(3);
    const face = drawFace(when(200), home, away);
    expect([face.w, face.h]).toEqual([FACE.w, FACE.h]);
    expect(Buffer.compare(Buffer.from(face.data.buffer), Buffer.from(drawFace(when(95), home, away).data.buffer))).not.toBe(0);
  });
});

describe('the weather', () => {
  it('falls the same way twice, and holds still for reduced motion', () => {
    const view = { x: 0, y: 200, w: 633, h: 267 };
    const run = (w: Weather, time: number, calm: boolean): Flake[] => { const out: Flake[] = []; const n = flakes(w, time, view, calm, out); return out.slice(0, n); };
    expect(run('rain', 5000, false)).toEqual(run('rain', 5000, false));
    expect(run('rain', 5000, true)).toEqual(run('rain', 9000, true));
    expect(run('fine', 5000, false)).toHaveLength(0);
    for (const w of ['rain', 'dusk'] as const) expect(run(w, 5000, false).length).toBeLessThanOrEqual(MOST);
  });
});
