// src/match/aussie/contest.ts — the ball in dispute: a kick coming down (§5.2), the bounce (§5.5)
// and the ball on the ground (§5.3).
//
// A kick is settled `contest.lead` seconds before it lands, from where everybody is and how fast he
// can get there. The men in it are then committed to it (jobs.ts runs them to their places), so a man
// can leave the ground, or put a knee in somebody's back, before the ball is there. Nothing is said
// about it until it lands.
import { TICK_S } from '../core/engine';
import { dist, norm, type Vec } from '../core/vec';
import { AUSSIE } from './knobs';
import { otherSide, type Side } from './ground';
import { act, anyWay, between, launch, roam, roll, say, spill, type Flight } from './ball';
import { manAt } from './board';
import { take } from './carry';
import { goingLong, isLoose } from './calls';
import { draw, looseChances, markTable, ruckWins } from './contests';
import { nearest, packFor, ticks } from './jobs';
import { SPOTS } from './sheets';
import type { AussieState, Contest, Man } from './state';

/** Seconds before it lands that this ball is settled. */
export const settleAt = (f: Flight): number => f.t0 + Math.max(1, f.ticks - ticks(AUSSIE.contest.lead));

/** Metres short of the drop he will be when it lands: from the pace he has toward it now, up to flat out. */
function short(m: Man, at: Vec, left: number): number {
  const b = m.body;
  const d = dist(b.pos, at);
  const now = d > 0.01 ? Math.max(-2, ((at.x - b.pos.x) * b.vel.x + (at.y - b.pos.y) * b.vel.y) / d) : 0;
  const build = Math.min(left, Math.max(0, (b.maxSpeed - now) / b.accel));
  return d - (now * build + (b.accel * build * build) / 2 + b.maxSpeed * (left - build));
}

export function settleKick(st: AussieState, f: Flight): void {
  const at = f.to;
  const side = f.side!;
  const m = AUSSIE.mark;
  const lands = f.t0 + f.ticks;
  const left = (lands - st.tick) * TICK_S;
  const pack = st.pack?.t0 === f.t0 ? st.pack : packFor(st, f);
  const goers = pack.up.map((id) => st.men[id]!).filter((x) => st.tick >= x.stunned && short(x, at, left) <= 0.4);
  const near = (s: Side): Man[] => nearest(goers.filter((x) => x.side === s), at);
  const attackers = near(side);
  const defenders = near(otherSide(side));
  if (!attackers.length && !defenders.length) return stretch(st, f, left);
  const far = f.metres >= AUSSIE.kick.markFrom;
  const receiver = attackers.find((x) => x.id === f.target) ?? null;
  const base = { kind: 'mark' as const, at: { ...at }, lands, tapTo: null };

  // Nobody near enough to him to matter: he takes it or he drops it.
  const clear = receiver && f.onTarget && st.men.every((o) => o.side === side || short(o, at, left) >= AUSSIE.kick.clearBy);
  const alone = clear ? receiver : attackers.length ? (defenders.length ? null : attackers[0]!) : defenders[0]!;
  if (alone) {
    const held = roll(st, AUSSIE.kick.clearMark);
    st.contest = { ...base, men: [alone.id], outcome: held ? (far ? 'mark' : 'gather') : 'drop', winner: held ? alone.id : null, loser: held ? null : alone.id, contested: false, grab: false };
    act(st, alone, held ? (far ? 'chest' : 'receive') : 'drop', lands);
    return;
  }

  const best = (men: Man[]): Man => men.reduce((a, b) => (b.ratings.aerial > a.ratings.aerial || (b.ratings.aerial === a.ratings.aerial && b.id < a.id) ? b : a));
  const a = receiver ?? best(attackers);
  const d = best(defenders);
  // In front is on the side the ball is coming from.
  const back = norm({ x: f.from.x - at.x, y: f.from.y - at.y });
  const ahead = (x: Man): number => (x.body.pos.x - at.x) * back.x + (x.body.pos.y - at.y) * back.y;
  const lead = ahead(a) - ahead(d);
  const run = (x: Man): number => (x.runUp >= m.runUpFrom ? 1 : 0);
  const called = goingLong(st, side) && SPOTS[a.spot]!.position === 'key-forward';
  const result = draw(markTable({
    edge: a.ratings.aerial - d.ratings.aerial, front: Math.abs(lead) < 0.3 ? 0 : lead > 0 ? 1 : -1, runUp: run(a) - run(d),
    extraAttackers: attackers.length - 1, extraDefenders: defenders.length - 1 + (defenders.some((x) => isLoose(st, x)) ? AUSSIE.call.wall : 0) + (called ? AUSSIE.call.known : 0),
    ...(called ? { tell: AUSSIE.call.tell } : {}),
  }), st.rng);
  const all = [...attackers, ...defenders];
  const won = result === 'attacker' ? a : result === 'defender' ? d : null;
  const lost = won === a ? d : a;
  const grab = !!won && far && run(won) === 1 && ahead(won) < ahead(lost) - 0.3;
  st.contest = {
    ...base, men: all.map((x) => x.id), contested: true, grab,
    outcome: won ? (far ? 'mark' : 'gather') : result === 'spoil' ? 'spoil' : 'drop',
    winner: won?.id ?? (result === 'spoil' ? d.id : null), loser: lost.id,
  };
  for (const x of all) act(st, x, 'fly', lands, { with: x === a ? d.id : a.id });
  if (won) {
    act(st, won, grab ? 'grab' : 'mark', lands, { with: lost.id });
    if (grab) act(st, lost, 'ridden', lands, { with: won.id });
  } else if (result === 'spoil') act(st, d, 'spoil', lands, { with: a.id });
  else act(st, a, 'drop', lands, { with: d.id });
}

/** The ball comes down to `z` metres instead of to hands held up for it, from where it is now and without a jump. */
function dropTo(st: AussieState, f: Flight, z: number): void {
  const k = Math.min(0.9, (st.tick - f.t0) / f.ticks);
  f.peak += (f.lift1 - z) / (4 * (1 - k));
  f.lift1 = z;
}
/** Nobody is under it in time. Whoever is only a stride short goes for it anyway, at full stretch: he takes it on the half volley, or it beats him. */
function stretch(st: AussieState, f: Flight, left: number): void {
  const m = AUSSIE.mark;
  const lands = f.t0 + f.ticks;
  const off = (x: Man): number => short(x, f.to, left);
  const [who] = st.men.filter((x) => x.id !== f.by && lands >= x.stunned && off(x) <= m.stretch).sort((a, b) => off(a) - off(b) || a.id - b.id);
  dropTo(st, f, who ? 0.5 : 0);
  if (!who) return;
  const held = roll(st, m.halfVolley);
  who.stunned = Math.min(who.stunned, st.tick);
  st.contest = { kind: 'mark', at: { ...f.to }, lands, tapTo: null, men: [who.id], outcome: held ? 'gather' : 'drop', winner: held ? who.id : null, loser: held ? null : who.id, contested: false, grab: false };
  act(st, who, held ? 'receive' : 'drop', lands);
}
/** The last moment before it lands: anybody else who has ended up right there has his hands out too. */
export function handsOut(st: AussieState, f: Flight): void {
  const lands = f.t0 + f.ticks;
  const left = (lands - st.tick) * TICK_S;
  for (const x of st.men) {
    if (x.act || lands < x.stunned || st.contest?.men.includes(x.id)) continue;
    const at = { x: x.body.pos.x + x.body.vel.x * left, y: x.body.pos.y + x.body.vel.y * left };
    if (dist(at, f.to) <= 1.8) act(st, x, st.pack?.up.includes(x.id) ? 'fly' : 'gather', lands);
  }
}

export function landKick(st: AussieState, f: Flight): void {
  const at = f.to;
  const c = st.contest;
  st.contest = null;
  const man = (id: number | null): Man | null => (id === null ? null : st.men[id]!);
  const there = (x: Man | null): boolean => !!x && dist(x.body.pos, at) <= AUSSIE.mark.reach;
  const winner = man(c?.winner ?? null);
  // Kicked at him and lost: they look for somebody else for a while.
  if (f.side && f.target !== null && winner?.side !== f.side) st.burnt[f.side] = { man: f.target, until: st.tick + ticks(AUSSIE.choose.burntFor) };
  const loser = man(c?.loser ?? null);
  // Nobody under it, or the man who was going to take it did not get there: it bounces on the way it was going.
  if (!c || (c.outcome !== 'drop' && !there(winner)) || (c.outcome === 'drop' && !there(loser))) {
    const way = norm({ x: at.x - f.from.x, y: at.y - f.from.y });
    const by = between(st, 1.5, AUSSIE.loose.rollMost);
    return roam(st, at, { x: at.x + way.x * by, y: at.y + way.y * by }, 0.6, 1.4, 0);
  }
  for (const id of c.men) if (id !== c.winner || c.outcome === 'spoil') st.men[id]!.stunned = st.tick + ticks(id === c.loser && c.grab ? 0.8 : 0.45);
  if (c.outcome === 'spoil') {
    say(st, 'spoil', winner, at, { other: c.loser });
    const w = anyWay(st);
    const by = between(st, AUSSIE.mark.spoilLeast, AUSSIE.mark.spoilMost);
    return roam(st, at, { x: at.x + w.x * by, y: at.y + w.y * by }, 0.7, 1.2, 2.4);
  }
  if (c.outcome === 'drop') {
    const over = c.men.find((id) => st.men[id]!.side !== loser!.side) ?? null;
    say(st, 'drop', loser, at, { other: over });
    return spill(st, at, 2);
  }
  const who = winner!;
  who.body.vel = { x: who.body.vel.x * 0.4, y: who.body.vel.y * 0.4 };
  if (c.outcome === 'gather') {
    say(st, 'gather', who, at, { contested: c.contested });
    return take(st, who, 'gather', c.contested);
  }
  say(st, 'mark', who, at, { other: c.contested ? c.loser : null, contested: c.contested, grab: c.grab, intercept: who.side !== f.side, metres: f.metres, ...(f.led && who.id === f.target ? { led: true } : {}) });
  take(st, who, 'mark');
}

export function settleRuck(st: AussieState, f: Flight): void {
  const lands = f.t0 + f.ticks;
  const [h, a] = f.what === 'throw-in' ? [st.men[st.rucks.home]!, st.men[st.rucks.away]!] : [manAt(st, 'home', 4), manAt(st, 'away', 4)];
  const [hOff, aOff] = [dist(h.body.pos, f.to), dist(a.body.pos, f.to)];
  const late = AUSSIE.ruck.late;
  const even = roll(st, ruckWins(h.ratings.ruck - a.ratings.ruck));
  const home = hOff > late && aOff <= late ? false : aOff > late && hOff <= late ? true : even;
  const [won, lost] = home ? [h, a] : [a, h];
  const mid = manAt(st, won.side, [5, 6][st.rng.int(0, 1)]!);
  st.contest = {
    kind: 'ruck', at: { ...f.to }, lands, men: [h.id, a.id], outcome: 'tap', winner: won.id, loser: lost.id, contested: true, grab: false,
    tapTo: roll(st, AUSSIE.ruck.toHand) ? mid.id : null,
  };
  act(st, h, 'ruck', lands, { with: a.id });
  act(st, a, 'ruck', lands, { with: h.id });
}

export function landRuck(st: AussieState, f: Flight): void {
  const c = st.contest as Contest;
  st.contest = null;
  const won = st.men[c.winner!]!;
  for (const id of c.men) st.men[id]!.stunned = st.tick + ticks(0.5);
  say(st, 'tap', won, f.to, { other: c.tapTo ?? c.loser, away: c.tapTo !== null });
  st.phase = { kind: 'play', start: st.tick };
  st.tight = { ...f.to };
  if (c.tapTo === null) return spill(st, f.to, 4);
  const mid = st.men[c.tapTo]!;
  launch(st, { what: 'tap', from: f.to, to: { ...mid.body.pos }, ticks: ticks(0.4), peak: 1, lift0: 2.8, lift1: 1.1, by: won.id, side: won.side, target: mid.id, onTarget: true, metres: 5, result: null });
  act(st, mid, 'receive', st.tick + ticks(0.4));
}

export function contestLoose(st: AussieState, at: Vec): void {
  const l = AUSSIE.loose;
  const ready = nearest(st.men.filter((m) => st.tick >= m.stunned && dist(m.body.pos, at) <= l.reach), at);
  // The nearest one starts to bend as he gets there, so his hands are down when the ball is his.
  const first = ready[0];
  if (first && first.act?.kind !== 'gather') {
    const d = dist(first.body.pos, at);
    const on = ((at.x - first.body.pos.x) * first.body.vel.x + (at.y - first.body.pos.y) * first.body.vel.y) / Math.max(0.01, d);
    const soon = Math.max(1, Math.ceil((d - l.grab) / Math.max(0.05, on * TICK_S)));
    if (soon <= 5) act(st, first, 'gather', st.tick + soon);
  }
  if (!first || dist(first.body.pos, at) > l.grab) return;
  const three = ready.slice(0, 3);
  const mates = (m: Man): number => three.filter((x) => x.side === m.side).length;
  const chances = looseChances(three.map((m) => ({ id: m.id, metres: dist(m.body.pos, at), ground: m.ratings.ground, bonus: (mates(m) - 1) * l.extraAttacker })));
  const id = draw(Object.fromEntries(chances.map((c) => [String(c.id), c.chance])), st.rng);
  const m = st.men[Number(id)]!;
  // He reaches for it: a step at most, never a jump.
  const d = dist(m.body.pos, at);
  const by = Math.min(0.15, d * 0.5) / Math.max(0.01, d);
  m.body.pos = { x: m.body.pos.x + (at.x - m.body.pos.x) * by, y: m.body.pos.y + (at.y - m.body.pos.y) * by };
  act(st, m, 'gather');
  const hard = three.some((x) => x.side !== m.side);
  say(st, 'gather', m, at, { contested: hard });
  take(st, m, 'gather', hard);
}

