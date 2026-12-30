// src/match/aussie/view/anim-party.ts — what a goal does to people. The man who kicked it has his own way
// of being pleased about it, the same way every time; his mates run in and climb on him; the men who were
// on them look at the grass. Further off, some of his side put their arms up and the others wander back.
import { TICK_S } from '../../core/engine';
import { dist, sub, type Vec } from '../../core/vec';
import type { Act } from '../snapshot';
import { ANIM, loop, type AnimPick, type Part } from './anim-track';
import { FRAMES, LIFT } from './art/footballer/picture';
import { hash, hashName } from './look';
import { toField, toWorld } from './project';

/** Down and toward the viewer: where a man shows off to. */
const CAMERA: Vec = { x: 1, y: 0.55 };
/** The fist pump runs once in this many seconds, then he does it again. */
const PUMP = { play: 0.8, every: 1.5 } as const;
/** His mates are on him from this near, metres. */
const ON_HIM = 1.9;

/** Every man has his own way of being pleased with himself. */
export const partyOf = (name: string): 'cheer' | 'plane' | 'pump' => (['cheer', 'plane', 'pump', 'cheer', 'plane'] as const)[hashName(name) % 5]!;

/** Up and down as the arms go, between the frames' own heights. */
function hop(f: number): number {
  const up = LIFT.cheer!;
  const i = Math.floor(f);
  const [a, b] = [up[((i % up.length) + up.length) % up.length]!, up[(((i + 1) % up.length) + up.length) % up.length]!];
  return a + (b - a) * (f - i);
}

/** `s`: seconds since he started; the first hop is a small one. */
function hopping(p: Part, s: number, face: Vec, high = 1): AnimPick {
  const f = p.ctx.time * TICK_S * ANIM.party + (hash(p.m.id, 9) % 16) / 2;
  return p.show('cheer', loop('cheer', f), face, { up: hop(f) * high * Math.min(1, s / 0.3, ((p.ctx.time - p.t.stood) * TICK_S) / 0.3), ball: false });
}
function pumping(p: Part, s: number, face: Vec): AnimPick {
  return p.show('pump', Math.min(FRAMES.pump - 1, Math.floor(((s % PUMP.every) / PUMP.play) * FRAMES.pump)), face, { ball: false });
}

export function celebrating(p: Part, act: Act): AnimPick | null {
  const { m, t, ctx, show } = p;
  const s = (ctx.time - act.from) * TICK_S;
  if (act.kind === 'gutted') {
    if (t.gait > 1) return null;
    if (t.trudge) return show('walk', p.stride('walk'), t.trudge, { ball: false });
    // He has seen enough: his back to them, and to us.
    const star = ctx.snap.men.find((o) => o.side !== m.side && o.act?.kind === 'cheer');
    const x = star ? Math.sign(toWorld(t.at.x, t.at.y).x - toWorld(ctx.men[star.id]!.at.x, ctx.men[star.id]!.at.y).x) : 0;
    return show('gutted', Math.min(FRAMES.gutted - 1, Math.floor(s / 0.14)), toField(x, -1), { ball: false });
  }
  if (act.kind === 'mob') {
    const star = act.with === null ? null : ctx.men[act.with]!;
    if (!star || dist(star.at, t.at) > ON_HIM) return null;
    // The ones behind him are up on his back, arms over the top of him.
    const [me, him] = [toWorld(t.at.x, t.at.y), toWorld(star.at.x, star.at.y)];
    const f = ctx.time * TICK_S * ANIM.party + (hash(m.id, 5) % 8);
    const on = him.y - me.y > 3.5 && Math.abs(him.x - me.x) < 10 ? Math.min(1, s / 0.4) * (9 + 0.5 * hop(f)) : 0;
    return show('mob', loop('mob', f), sub(star.at, t.at), { ball: false, up: on });
  }
  // A second to see it go through, and off he goes.
  if (s < 0.3) return null;
  const own = partyOf(m.name);
  if (t.gait > 0 && own !== 'pump') return show('plane', p.stride('plane'), m.heading, { ball: false });
  if (t.gait > 1) return null;
  return own === 'pump' ? pumping(p, s, CAMERA) : hopping(p, s - 0.3, CAMERA);
}

/** Everybody else, for the first couple of seconds. */
export function afterGoal(p: Part): AnimPick | null {
  const { m, t, ctx } = p;
  const { snap } = ctx;
  if (snap.phase !== 'dead' || snap.reason !== 'goal' || t.gait > 0 || m.act) return null;
  const e = snap.events.find((x) => x.kind === 'goal') ?? null;
  const ours = (e?.side ?? snap.possession) === m.side;
  const h = hash(m.id, snap.phaseAt);
  const s = (ctx.time - snap.phaseAt) * TICK_S - 0.25 - (h % 8) / 20;
  if (!ours || s < 0 || s > 2 || h % 3 === 0) return null;
  return h % 3 === 1 ? hopping(p, s, sub(ctx.reads.ball, m.at), 0.7) : pumping(p, s, sub(ctx.reads.ball, m.at));
}
