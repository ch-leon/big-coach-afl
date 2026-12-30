// src/match/aussie/view/anim-air.ts — men going up for it. A contest is settled before the ball comes
// down, and this and the stage are the only places that may look: a knee has to be in somebody's back
// before the ball gets there. Everybody in one works to the same clock, counted from the tick it lands,
// so the man on top and the man underneath are always at the same point of it. Until they leave the
// ground nothing here says who is going to win: they lean on each other, or run at it, or back under it.
import { TICK_S } from '../../core/engine';
import { dist, dot, type Vec } from '../../core/vec';
import type { Act, ManView } from '../snapshot';
import { ANIM, overShoulder, loop, ruckManner, type AnimPick, type Part, type Track } from './anim-track';
import { cued, ends, lifted } from './anim-cues';
import type { FootAnim } from './art/footballer/picture';
import { hash } from './look';

const REEL: Partial<Record<Act['kind'], FootAnim>> = { mark: 'overheadMark', grab: 'specky', chest: 'chestMark', fly: 'fly', spoil: 'spoil', ridden: 'ridden', ruck: 'ruck' };
/** Two men this near each other under a ball, going no faster than this, are leaning on each other. */
const LEAN = { near: 1.35, pace: 3.2 } as const;
/** The ruck who is beaten to it gets this share of the winner's height. */
const BEATEN = 0.72;

/** The reel an act of the air plays, up to its moment. A man who drops it goes for it like anybody else. */
export const airReel = (act: Act): FootAnim => REEL[act.kind] ?? (act.with === null ? 'chestMark' : 'overheadMark');

/** Square to where it is coming from; but one that comes over the shoulder of a man at full pace he takes over his shoulder. */
export const takesFacing = (act: Act, m: ManView, t: Track): Vec => (takesOver(act, t) ? m.heading : t.sky);
/** Over his shoulder and into his hands out in front of him, and he never breaks stride. */
export const takesOver = (act: Act, t: Track): boolean => t.over && act.kind !== 'receive' && airReel(act) === 'chestMark';

export function airborne(p: Part, act: Act): AnimPick | null {
  const { m, t, ctx, show } = p;
  const e = ctx.time - act.hit;
  const lead = act.hit - act.from;
  // At a half volley he doesn't jump: he gets down to it.
  const low = act.kind === 'drop' && act.with === null && t.hands === 'low';
  if (low && e < 0) {
    const g = cued('receive', e, Math.min(lead, ANIM.hands));
    return g < 0 ? p.travel() : show('receive', g, takesFacing(act, m, t), { reach: 'low' });
  }
  const reel = airReel(act);
  const f = cued(reel, e, lead);
  if (f < 0) return waiting(p, act);
  if (act.kind === 'drop' && e >= 0) {
    // Down he comes, and it is on the grass in front of him.
    if (e > ends('fumble')) return null;
    return show('fumble', cued('fumble', e), null, { up: low ? 0 : lifted(reel, e, lead), reach: low ? 'low' : act.with === null ? 'chest' : 'high' });
  }
  if (e > ends(reel)) return null;
  const ruck = act.kind === 'ruck' && f > 2 ? { manner: ruckManner(ctx.snap, m, act.with), ...(f > 3 && f < 9 && t.won && { push: t.won }) } : {};
  return show(reel, f, e < 0 ? takesFacing(act, m, t) : null, { up: lifted(reel, e, lead) * (t.won < 0 ? BEATEN : 1), ...(takesOver(act, t) && { reach: 'high' as const }), ...ruck });
}

/** Before he leaves the ground. */
function waiting(p: Part, act: Act): AnimPick {
  const { m, t, ctx, show } = p;
  const { snap } = ctx;
  if (act.kind === 'ruck') return t.gait > 1 ? p.travel() : show('crouch', p.timed('crouch', ANIM.ready), t.sky);
  const o = act.with === null ? null : snap.men[act.with]!;
  if (o && o.side !== m.side && t.pace < LEAN.pace && dist(ctx.men[o.id]!.at, t.at) < LEAN.near) {
    // Both work to one beat, and the shove goes one way and then the other.
    const pair = hash(Math.min(m.id, o.id), act.hit);
    const way = (pair + Math.floor((ctx.time - act.from) / 5)) % 3;
    const push = way === 0 ? 0 : ((way === 1) === m.id < o.id ? 1 : -1);
    return show('bodyUp', loop('bodyUp', ctx.time * TICK_S * ANIM.shove + (pair % 8)), t.sky, { push, ball: false });
  }
  if (t.gait === 3) return overShoulder(m, snap) ? show('lookBack', p.stride('lookBack')) : show('run', p.stride('run'));
  if (t.gait > 0) return dot(t.way, t.sky) < -0.3 ? show('backpedal', p.stride('backpedal'), t.sky) : p.travel();
  return show('crouch', p.timed('crouch', ANIM.ready), t.sky);
}
