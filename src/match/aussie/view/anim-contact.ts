// src/match/aussie/view/anim-contact.ts — a tackle, from the arms going out to the pair of them getting up
// again. The sim holds a man for half a second or so before the ball comes out: the tackler hangs on and is
// towed along, the man with it tries to stay on his feet, and then either he gets a handball away out of it
// and the tackler slides off him, or they both go down and stay down for as long as they are out of the play.
import { dist, sub } from '../../core/vec';
import type { Act } from '../snapshot';
import { cued, ends } from './anim-cues';
import { GET_UP, type AnimPick, type Fall, type Part } from './anim-track';
import { FRAMES } from './art/footballer/picture';
import { turned } from './look';

/** Ticks the tackle's own reel runs before the tug starts. */
const HOLD = 4;
/** Ticks after they land that he is over onto his back. */
const ROLLS = 8;
/** How far round the pair of them are spun while he hangs on, radians, and how many ticks one way takes. */
const SPUN = { by: 1.1, ticks: 9 } as const;
/** How near his man he throws his arms out, and is at full stretch. */
const REACH = [2.6, 2, 1.55] as const;

/** Going down, lying there and getting up; null while he is still on his feet, and after. */
export function onTheFloor(p: Part, fall: Fall): AnimPick | null {
  const { ctx, show } = p;
  const e = ctx.time - fall.hit;
  if (ctx.time >= fall.up + GET_UP) return null;
  if (ctx.time >= fall.up) {
    // Off his knees, or up off his chest.
    const from = fall.how === 'slid' ? 2 : 0;
    const n = FRAMES.getUp - from;
    return show('getUp', from + Math.min(n - 1, Math.floor(((ctx.time - fall.up) / GET_UP) * n)), null, fall.how === 'tackler' ? { flat: true } : {});
  }
  if (fall.how === 'slid') return null;
  if (fall.how === 'lunge') {
    // Full stretch at where the man was, and along the grass on his chest.
    const f = e < 0 ? Math.min(2, cued('tackle', e)) : cued('bringDown', Math.max(e, 0) + 1.6);
    return f < 0 ? null : e < 0 ? show('tackle', f, p.m.heading, { ball: false }) : e > ends('bringDown') - 1.6 ? show('down', 0) : show('bringDown', f);
  }
  const reel = fall.how === 'tackled' ? 'tackled' : 'bringDown';
  const f = cued(reel, e);
  if (f < 0) return null;
  if (e <= ends(reel)) return show(reel, f);
  // The one who made the tackle rolls off it onto his back, and up from there.
  return show('down', 0, null, fall.how === 'tackler' && e > ROLLS ? { flat: true } : {});
}

/** Still on their feet, one hanging off the other. */
export function grapple(p: Part, act: Act): AnimPick | null {
  const { m, t, ctx, show } = p;
  const e = ctx.time - act.hit;
  const o = act.with === null ? null : ctx.snap.men[act.with]!;
  if (act.kind === 'tackle') {
    const f = cued('tackle', e, act.hit - act.from);
    const to = o ? sub(ctx.men[o.id]!.at, t.at) : m.heading;
    // Nobody in his arms any more: he is on his own feet.
    if (f < 0 || (e >= 0 && o?.act?.with !== m.id)) return null;
    return e < HOLD ? show('tackle', f, to, { ball: false }) : show('dragging', p.stride('dragging'), to, { ball: false });
  }
  if (act.kind === 'held') {
    // An arm comes free and he gets it away.
    const f = cued('handball', e, 3);
    if (f >= 0) return e > ends('handball') || (p.has && e >= 0) ? null : show('handball', f, null);
  }
  // He is swung one way and then the other, and does not go quietly.
  const age = Math.max(0, ctx.time - act.from);
  return show('dragged', p.stride('dragged'), turned(m.heading, SPUN.by * Math.sin((age / SPUN.ticks) * Math.PI)));
}

/** The nearest man to a runner puts his arms out before he gets there. */
export function reaching(p: Part): AnimPick | null {
  const { m, t, ctx, show } = p;
  const b = ctx.snap.ball;
  if (ctx.reads.hunter !== m.id || b.kind !== 'held') return null;
  const c = ctx.men[b.by]!;
  const d = dist(c.at, t.at);
  return d > REACH[0] ? null : show('tackle', d < REACH[2] ? 2 : d < REACH[1] ? 1 : 0, sub(c.at, t.at));
}
