// src/match/aussie/words/remarks.ts — everything the expert could say just now, and how much each is
// worth. She speaks to facts: why that worked, who is getting hold of whom, and above all what a swap has
// done at both ends of the ground. Pure, like moments.ts; commentary.ts picks the best of these and keeps
// her from going on about any of them.
import { otherSide, upfield } from '../ground';
import type { AussieEvent } from '../snapshot';
import { callNews } from './callNews';
import { BOOK, doneBy, metresToGoal, zoneOf, type Moved, type Swap, type Tally } from './book';
import { countWord, list, some, wideness, type Fill } from './fill';
import { CALLER, leftAt, menFill, sideFill, swapStory, type Scene } from './moments';
import { SIDES, footballer, sideOf } from './names';

export interface Remark {
  keys: readonly string[];
  /** 10 is the reason she is up here; 1 is the snags. */
  worth: number;
  fill: Fill;
  /** She does not come back to the same subject for a while; and with `once`, ever. */
  topic: string;
  once?: boolean;
  /** What she goes on to, if she has not said it already. */
  then?: Remark;
}

export const EXPERT = {
  /** A man's day is read out as it passes the first number, and each step of the second after. */
  goals: [2, 1], marks: [5, 3], cuts: [3, 2], tackles: [4, 2], spoils: [3, 2], taps: [4, 3], touches: [9, 4],
  /** Times one man beats another in the air before it is a problem, and by how many. */
  hold: 3,
  holdBy: 2,
  /** Behinds that make a side wasteful, and how many more of them than goals. */
  behinds: 4,
  /** Goals on the trot; minutes of play without a score; times the ball changes hands in a scrap. */
  run: 3,
  drought: 3,
  scrap: 7,
  /** Seconds of play after theirs that a goal is still an answer to it. */
  answer: 60,
  /** Centimetres between a man and his new opponent worth a word. */
  tall: 4,
  /** A shot he ought to kick: this close, this straight. */
  easy: 22,
  straight: 0.42,
  /** Kicking on the team sheet. */
  goodKick: 64,
  poorKick: 55,
  /** Seconds of play since the swap before she adds it up, and before nothing much is worth saying. */
  ledger: 25,
  quiet: 75,
  /** She talks about the finish with this much of the clock left, seconds. */
  finish: 150,
} as const;

const step = (n: number, [from, by]: readonly [number, number]): number => (n < from ? 0 : 1 + Math.floor((n - from) / by));

/** "a goal, two marks": the best two things in it; null for nothing much. */
export function doneWords(t: Tally): string | null {
  const parts = [...(t.goals ? [some(t.goals, 'goal')] : []), ...(t.marks ? [some(t.marks, 'mark')] : []), ...(t.spoils ? [some(t.spoils, 'spoil')] : [])].slice(0, 2);
  return parts.length ? list(parts) : null;
}

/** The two ends of a swap: the man who has gone forward, and the man who has gone back; null for one that only moved about. */
export function endsOf({ ends: [a, b] }: Swap): { up: Moved | null; down: Moved | null } {
  return {
    up: zoneOf(a.now) === 'forward' && zoneOf(a.was) !== 'forward' ? a : null,
    down: zoneOf(b.now) === 'back' && zoneOf(b.was) !== 'back' ? b : null,
  };
}

/** While the ball is live, or just dead: a swap paying off, or the hole it left. */
export function swapNews(e: AussieEvent, s: Scene): Remark | null {
  const { teams, book, coach } = s;
  if (e.man === null || (e.kind !== 'mark' && e.kind !== 'goal' && e.kind !== 'spoil')) return null;
  const mine = sideOf(e.man) === coach;
  if (mine) {
    const moved = book.movedBy(e.man);
    if (!moved) return null;
    const { me } = moved;
    const fill = { ...sideFill(s, coach), ...menFill(teams, e.man, e.other) };
    if (zoneOf(me.now) === 'forward' && zoneOf(me.was) !== 'forward') {
      if (e.kind === 'goal') return { keys: ['paid:goal'], worth: 10, fill, topic: `paid:goal:${me.own.goals}`, once: true };
      if (e.kind === 'mark' && metresToGoal(coach, e.at) <= CALLER.fifty) return { keys: ['paid:mark'], worth: 8, fill, topic: 'paid:mark' };
    }
    if (zoneOf(me.now) === 'back' && zoneOf(me.was) !== 'back' && (e.kind === 'spoil' || e.intercept) && upfield(coach, e.at) < 40) return { keys: ['paid:back'], worth: 8, fill, topic: 'paid:back' };
    return null;
  }
  if (e.kind === 'spoil') return null;
  const on = book.opponentOf(e.man);
  const moved = book.movedBy(on);
  if (!moved || moved.swap.start || zoneOf(moved.me.now) !== 'back' || zoneOf(moved.me.was) === 'back') return null;
  const fill = { ...sideFill(s, otherSide(coach)), ...menFill(teams, e.man, on, moved.mate.man) };
  if (e.kind === 'goal') return { keys: ['hole:goal'], worth: 10, fill, topic: `hole:goal:${doneBy(moved.me, e.man).goals}`, once: true };
  return metresToGoal(sideOf(e.man), e.at) <= CALLER.fifty ? { keys: ['hole:mark'], worth: 8, fill, topic: 'hole:mark' } : null;
}

/** What she makes of a swap as the magnets go up. */
export function swapView(s: Scene): Remark | null {
  const { teams, book, coach } = s;
  const swap = book.swaps[book.swaps.length - 1]!;
  if (swap.start) return null;
  const one = (keys: string[], fill: Fill): Remark => ({ keys, worth: 9, fill: { ...sideFill(s, swap.side), ...fill }, topic: `swap:${swap.tick}`, once: true });
  const { key, star, mate } = swapStory(swap);
  if (swap.side !== coach) return one(['swap:rival'], menFill(teams, star.man));
  if (swap.home) return one(['swap:home'], menFill(teams, star.man, mate.man));
  const taller = (m: Moved): number => footballer(teams, m.man).cm - footballer(teams, book.opponentOf(m.man)).cm;
  if (key === 'ends') {
    const foe = book.opponentOf(mate.man);
    const [up, down] = [taller(star), -taller(mate)];
    // One sum she can do out loud, or failing that who minds whom now.
    if (up >= EXPERT.tall && up >= down) return one(['swap:tall'], { ...menFill(teams, star.man, book.opponentOf(star.man)), n: countWord(up) });
    if (down >= EXPERT.tall && swap.tick % 2 === 0) return one(['swap:short'], { ...menFill(teams, mate.man, foe), n: countWord(down) });
    return one(['swap:ends'], menFill(teams, star.man, mate.man, foe));
  }
  return one(['swap:one'], menFill(teams, star.man, mate.man));
}

/** Going back for a shot: where he is and how he kicks. */
export function shotView(e: AussieEvent, s: Scene): Remark {
  const f = footballer(s.teams, e.man!);
  const metres = e.metres ?? metresToGoal(e.side!, e.at);
  const wide = wideness(e.at, metres);
  const where = wide >= CALLER.wide ? 'set:wide' : metres >= CALLER.long ? 'set:long' : wide < CALLER.angle ? 'set:front' : null;
  const { kicking } = f.stats;
  const keys = [...(where ? [where] : []), ...(kicking >= EXPERT.goodKick ? ['set:good'] : kicking <= EXPERT.poorKick ? ['set:poor'] : [])];
  return { keys, worth: keys.length ? 5 : 0, fill: menFill(s.teams, e.man), topic: 'set' };
}

/** The whistle has gone: why it went that way. `e` is the event that killed the ball. */
export function whyRemarks(e: AussieEvent, s: Scene): Remark[] {
  const { teams, book, before } = s;
  const out: Remark[] = [];
  const add = (keys: string | string[], worth: number, fill: Fill = {}, topic?: string, once = false): void => {
    const all = typeof keys === 'string' ? [keys] : keys;
    out.push({ keys: all, worth, fill, topic: topic ?? all[0]!, ...(once && { once }) });
  };
  const shot = before.last?.kind === 'shot' ? before.last : null;
  const metres = shot ? (shot.metres ?? metresToGoal(shot.side!, shot.at)) : 0;
  const wide = shot ? wideness(shot.at, metres) : 0;
  const news = swapNews(e, s);
  if (news) out.push(news);
  const paid = callNews(e, s);
  if (paid) out.push({ ...paid, worth: 9 });

  if (e.kind === 'goal') {
    const side = e.side!;
    const them = otherSide(side);
    const got = book.scores[book.scores.length - 1]!;
    const prior = [...book.scores].reverse().find((x) => x !== got && x.goal);
    const fill: Fill = { ...sideFill(s, side), ...menFill(teams, e.man) };
    const n = e.man === null ? 0 : book.day(e.man).goals;
    if (n >= EXPERT.goals[0]) add('tally:goals', 8, { ...fill, n: countWord(n) }, `goals:${e.man}:${n}`, true);
    if (book.run.goals >= EXPERT.run) add('run', 8, { ...fill, n: countWord(book.run.goals) }, `run:${side}:${book.run.goals}`, true);
    if (book.behind[side] >= CALLER.comeback && got.now[them] - got.now[side] <= 3 && got.now[side] - got.now[them] <= 6) add('comeback', 8, { ...fill, n: countWord(book.behind[side]) }, `comeback:${side}`, true);
    if (got.was[side] <= got.was[them] && got.now[side] > got.now[them] && book.scores.length > 2) add(side === s.coach ? 'lead' : 'lead:theirs', 6, fill);
    if (got.now[side] === got.now[them]) add('level', 7, fill);
    if (book.margin >= CALLER.hiding) add('hiding', 7, sideFill(s, side));
    if (prior && prior.side === them && got.at - prior.at <= EXPERT.answer) add('answer', 6, fill);
    if (!shot) return out;
    // How they came by it, then how he kicked it.
    const { chain } = book;
    const own = chain?.side === side ? chain : null;
    const mark = shot.how === 'set' && book.mark?.man === shot.man ? book.mark : null;
    const crumbed = shot.how !== 'set' && book.hands && shot.tick - book.hands.tick <= BOOK.crumb && upfield(side, book.hands.at) > 65;
    if (own && own.from <= BOOK.coastFrom) add('goal:coast', 7, fill);
    if (own?.switched) add('goal:switch', 7, fill);
    if (own?.turnover) add('goal:turnover', 6, fill);
    if (crumbed) add('goal:crumb', 7, fill);
    if (mark?.contested && mark.other !== null) add('goal:duel', 6, { ...fill, ...menFill(teams, mark.man, mark.other) });
    if (metres >= CALLER.long) add('goal:long', 6, fill);
    if (wide >= CALLER.wide) add('goal:angle', 6, fill);
    add(`goal:${shot.how ?? 'set'}`, 5, fill);
    return out;
  }

  if (e.kind === 'behind') {
    const side = e.side!;
    const line = book.score[side];
    const fill: Fill = { ...sideFill(s, side), ...menFill(teams, e.man) };
    if (e.man === null) add('rushed', 4, fill);
    if (line.behinds >= EXPERT.behinds && line.behinds >= line.goals + 2) add('wasteful', 7, { ...fill, n: countWord(line.behinds) }, `wasteful:${side}`);
    if (e.man !== null && shot) add(wide >= CALLER.wide ? 'miss:wide' : metres >= CALLER.long ? 'miss:long' : shot.how !== 'set' ? 'miss:play' : metres <= EXPERT.easy && wide <= EXPERT.straight ? 'miss:easy' : 'miss', 5, fill);
  }
  if (e.full) add('full', 5);
  if (book.spell.turnovers >= EXPERT.scrap) add('scrap', 5);
  return out;
}

/** The ball is dead: how the match is going, and the best of what has just gone. */
export function stockTake(s: Scene, tick: number): Remark[] {
  const { teams, book, coach } = s;
  const out: Remark[] = [];
  const add = (keys: string | string[], worth: number, fill: Fill, topic: string, once = false): void => void out.push({ keys: typeof keys === 'string' ? [keys] : keys, worth, fill, topic, ...(once && { once }) });
  // Asked as the whistle goes it is the one just over; asked as the ball goes back to the middle, the one before.
  const { grab, tackle, spoil, drop } = book.spell.over ? book.spell : book.previous;
  const now = book.playedAt(tick);
  const left = leftAt(s, tick);

  const swap = [...book.swaps].reverse().find((x) => x.side === coach && !x.closed && !x.home);
  if (swap) out.push(...ledgerOf(swap, s, now - swap.at));

  for (const [id, d] of book.days) {
    const side = sideOf(id);
    const mine = side === coach;
    const foe = book.opponentOf(id);
    const fill: Fill = { ...sideFill(s, side), ...menFill(teams, id, foe) };
    const beat = d.over.get(foe) ?? 0;
    const still = !book.swaps.some((x) => x.ends.some((m) => m.man === id || m.man === foe));
    if (beat >= EXPERT.hold && beat - (book.days.get(foe)?.over.get(id) ?? 0) >= EXPERT.holdBy) add(mine ? 'hold:ours' : 'hold:theirs', mine ? 6 : 8, { ...fill, n: countWord(beat) }, `hold:${id}:${beat}`, true);
    if (!mine && still && d.goals >= 2) add('hold:theirs-goals', 8, { ...fill, n: countWord(d.goals) }, `onhim:${id}:${d.goals}`, true);
    for (const [key, count, steps, worth] of [
      ['marks', d.marks, EXPERT.marks, 5], ['cuts', d.cuts, EXPERT.cuts, 6], ['tackles', d.tackles, EXPERT.tackles, 5],
      ['spoils', d.spoils, EXPERT.spoils, 5], ['taps', d.taps, EXPERT.taps, 5], ['ball', d.touches, EXPERT.touches, 5],
    ] as const) if (step(count, steps)) add(`tally:${key}`, worth, { ...fill, n: countWord(count) }, `${key}:${id}:${step(count, steps)}`, true);
  }

  const two = (e: AussieEvent): Fill => menFill(teams, e.man, e.other);
  if (grab) add('grab', 5, two(grab), `grab:${grab.tick}`, true);
  if (tackle) add('tackled', 3, two(tackle), 'tackled');
  if (spoil) add('spoiled', 3, two(spoil), 'spoiled');
  if (drop && drop.other === null) add('dropped', 4, two(drop), 'dropped');

  const fill = sideFill(s, coach);
  if (left <= BOOK.late) add(book.margin <= CALLER.close ? 'last:close' : 'last:over', book.margin > CALLER.close && book.margin <= CALLER.done ? 0 : 7, fill, 'last');
  else if (left <= EXPERT.finish && book.margin > 0 && book.margin <= 6) add('tight', 4, fill, 'tight');
  if (book.margin >= CALLER.hiding) add('hiding', 4, fill, 'hiding');
  for (const side of SIDES) {
    const last = [...book.scores].reverse().find((x) => x.side === side);
    const dry = Math.floor((now - (last?.at ?? 0)) / 60);
    if (dry >= EXPERT.drought) add('drought', 4, { ...sideFill(s, side), n: countWord(dry) }, `drought:${side}`);
  }
  return out.filter((r) => r.worth > 0);
}

/** Both ends of the coach's last swap, added up: hers is the only place on the ground that does it. Each end is read out again only once it has changed. */
function ledgerOf(swap: Swap, s: Scene, since: number): Remark[] {
  const { teams, book } = s;
  if (since < EXPERT.ledger) return [];
  const { up, down } = endsOf(swap);
  const foe = down && book.opponentOf(down.man);
  const got = up && doneWords(up.own);
  const lost = down && doneWords({ ...doneBy(down, foe!), spoils: 0 });
  const upKey = !up ? null : got ? (swap.start ? 'ledger:start' : 'ledger:up') : since >= EXPERT.quiet && !swap.start ? 'ledger:up-quiet' : null;
  const downKey = !down ? null : lost ? (swap.start ? 'ledger:start-down' : 'ledger:down') : since >= EXPERT.quiet ? 'ledger:down-clean' : null;
  const front: Remark | null = upKey && { keys: [upKey], worth: 9, fill: { ...menFill(teams, up!.man), done: got ?? undefined }, topic: `up:${swap.tick}:${got}`, once: true };
  const back: Remark | null = downKey && { keys: [downKey], worth: 8.5, fill: { ...menFill(teams, foe, down!.man), done: lost ?? undefined }, topic: `down:${swap.tick}:${lost}`, once: true };
  return [...(front ? [{ ...front, ...(back && { then: back }) }] : []), ...(back ? [back] : [])];
}
