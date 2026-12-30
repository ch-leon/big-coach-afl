// src/match/aussie/board.ts — the magnet board (whole-game plan, "One board from selection
// to the siren"): swap two men's spots, see what it gains and what it leaves, and have it
// happen at the next stoppage. The rival is never told of a swap before it happens: the
// sim's movement and choices read only `spot`, which changes on the commit.
import { markTable, normal, ruckWins, type MarkContest } from './contests';
import { otherSide, type Side } from './ground';
import { AUSSIE } from './knobs';
import { ON_GROUND, POSITION_NAME, SPOTS, fitAt, ratingsAt, type Footballer, type TeamSheet } from './sheets';
import { swapProblem, type SwapInput } from './inputs';
import { points, type AussieSnapshot, type CallKind } from './snapshot';
import type { AussieState } from './state';

export const manAt = (st: Pick<AussieState, 'men'>, side: Side, spot: number) => st.men.find((m) => m.side === side && m.spot === spot)!;

export function queueSwap(st: AussieState, input: SwapInput): void {
  if (input.cancel) st.pending[input.side] = null;
  else if (!swapProblem(input.a, input.b)) st.pending[input.side] = [input.a, input.b];
}

/** The stoppage: waiting swaps happen, and each man takes over the spot and the opponent that goes with it. */
export function commitSwaps(st: AussieState): void {
  for (const side of ['home', 'away'] as const) {
    const pair = st.pending[side];
    st.pending[side] = null;
    if (!pair) continue;
    const [a, b] = pair.map((who) => st.men.find((m) => m.side === side && m.who === who)!) as [AussieState['men'][number], AussieState['men'][number]];
    [a.spot, b.spot] = [b.spot, a.spot];
    for (const m of [a, b]) m.ratings = ratingsAt(st.teams[side].men[m.who]!, SPOTS[m.spot]!.position);
    // Extra back is a job for whoever is on that magnet.
    const c = st.calls[side];
    if (c && (c.man === a.id || c.man === b.id)) c.man = c.man === a.id ? b.id : a.id;
    st.events.push({ kind: 'swap', tick: st.tick, side, man: a.id, other: b.id, at: { ...a.body.pos }, spots: [a.spot, b.spot] });
  }
}

/** One of the two moves in a swap, as the board shows it. */
export interface MovePreview {
  who: number;
  name: string;
  cm: number;
  from: string;
  to: string;
  position: string;
  fit: number;
  aerial: { before: number; after: number };
  ground: { before: number; after: number };
  /** The man he picks up, and the height he gives away (−) or has over him (+). */
  opponent: { name: string; cm: number; heightEdge: number };
}
/** One end of the ground: how often the forward there marks a long ball against his man. */
export interface EndPreview { forward: string; defender: string; forwardIsOurs: boolean; before: number; after: number }
/** The middle, when the swap touches it. `taps`: how often our ruck wins the tap, %. `ground`: our three round the circle at a loose ball against theirs, in rating points a man, over (+) or under (−). */
export interface MiddlePreview { taps: { before: number; after: number }; ground: { before: number; after: number } }
export interface SwapPreview {
  moves: [MovePreview, MovePreview]; ends: EndPreview[];
  /** The opponent the best marker walks away from. */
  released: string | null;
  /** What it costs or gains at the bounce; null when neither man is in it. */
  middle?: MiddlePreview | null;
}

const marks = (forward: Footballer, fSpot: number, back: Footballer, bSpot: number): number =>
  normal(markTable({ edge: ratingsAt(forward, SPOTS[fSpot]!.position).aerial - ratingsAt(back, SPOTS[bSpot]!.position).aerial })).attacker;

/**
 * What a swap would do, from the same ratings and the same odds the sim uses. `spots` and
 * `theirs` give the man (by team sheet place) on each spot now. Only the board the coach can
 * already see is read: nothing about the rival's plans.
 */
export function previewSwap(team: TeamSheet, spots: readonly number[], rival: TeamSheet, theirs: readonly number[], a: number, b: number): SwapPreview {
  const spotOf = (who: number): number => spots.indexOf(who);
  const after = spots.map((who) => (who === a ? b : who === b ? a : who));
  const move = (who: number, to: number): MovePreview => {
    const f = team.men[who]!;
    const from = spotOf(who);
    const now = ratingsAt(f, SPOTS[from]!.position);
    const then = ratingsAt(f, SPOTS[to]!.position);
    const opponent = rival.men[theirs[SPOTS[to]!.opponent]!]!;
    return {
      who, name: f.name, cm: f.cm, from: SPOTS[from]!.name, to: SPOTS[to]!.name, position: POSITION_NAME[f.position],
      fit: Math.round(fitAt(f.position, SPOTS[to]!.position) * 100),
      aerial: { before: Math.round(now.aerial), after: Math.round(then.aerial) },
      ground: { before: Math.round(now.ground), after: Math.round(then.ground) },
      opponent: { name: opponent.name, cm: opponent.cm, heightEdge: f.cm - opponent.cm },
    };
  };
  const ends: EndPreview[] = [];
  for (const spot of [spotOf(a), spotOf(b)]) {
    const pos = SPOTS[spot]!.position;
    const attack = pos === 'key-forward' || pos === 'small-forward';
    const defend = pos === 'key-defender' || pos === 'small-defender';
    if (!attack && !defend) continue;
    const opp = SPOTS[spot]!.opponent;
    const them = rival.men[theirs[opp]!]!;
    const chance = (board: readonly number[]): number => {
      const us = team.men[board[spot]!]!;
      return Math.round(attack ? marks(us, spot, them, opp) : marks(them, opp, us, spot));
    };
    const us = team.men[after[spot]!]!;
    ends.push({ forward: attack ? us.name : them.name, defender: attack ? them.name : us.name, forwardIsOurs: attack, before: chance(spots), after: chance(after) });
  }
  const round = SPOTS.flatMap((s, i) => (s.position === 'ruck' || s.position === 'midfielder' ? [i] : []));
  const rate = (t: TeamSheet, board: readonly number[], spot: number) => ratingsAt(t.men[board[spot]!]!, SPOTS[spot]!.position);
  const middle = (board: readonly number[]): { taps: number; ground: number } => ({
    taps: Math.round(ruckWins(rate(team, board, round[0]!).ruck - rate(rival, theirs, round[0]!).ruck)),
    ground: Math.round(round.reduce((n, i) => n + rate(team, board, i).ground - rate(rival, theirs, i).ground, 0) / round.length),
  });
  const [now, then] = [middle(spots), middle(after)];
  const best = team.men[a]!.stats.handling + team.men[a]!.stats.strength >= team.men[b]!.stats.handling + team.men[b]!.stats.strength ? a : b;
  const left = SPOTS[spotOf(best)]!;
  return {
    moves: [move(a, spotOf(b)), move(b, spotOf(a))], ends,
    released: left.position === 'key-defender' || left.position === 'small-defender' ? rival.men[theirs[left.opponent]!]!.name : null,
    middle: round.includes(spotOf(a)) || round.includes(spotOf(b)) ? { taps: { before: now.taps, after: then.taps }, ground: { before: now.ground, after: then.ground } } : null,
  };
}

/** What a call turns on, for the button to say before it is pressed. */
export interface CallPreview {
  kind: CallKind;
  /** By team sheet place. `long`: the key forward with the most over his man, who they look for first. `extra`: the small forward who drops back. `slow`: nobody. */
  man: number | null;
  /** How often a contest is marked, %. `long`: him, as it is and when everybody knows it is coming to him. `extra`: their best key forward, with nobody helping and with the extra man in the pack. */
  end: EndPreview | null;
  /** The score and the clock are right for it: see `callSuits`. */
  suits: boolean;
}
/** Seconds from the siren that count as late. */
const LATE = 150;
/** Where each call pays (tuning reference, "The three calls"): the tall one when there is a mismatch to kick to or goals to find, and the other two with a lead to look after. */
export function callSuits(kind: CallKind, lead: number, left: number, edge: number): boolean {
  if (kind === 'long') return edge >= 12 || lead <= -7;
  return left <= LATE && (kind === 'slow' ? lead >= 1 : lead >= 6 && lead <= 12);
}
export function previewCall(kind: CallKind, side: Side, teams: Readonly<Record<Side, TeamSheet>>, s: Pick<AussieSnapshot, 'men' | 'score' | 'clock'>): CallPreview {
  const [us, them] = [teams[side], teams[otherSide(side)]];
  const [spots, theirs] = [boardOf(s.men, side), boardOf(s.men, otherSide(side))];
  const aerial = (t: TeamSheet, board: readonly number[], spot: number): number => ratingsAt(t.men[board[spot]!]!, SPOTS[spot]!.position).aerial;
  const talls = SPOTS.flatMap((x, i) => (x.position === 'key-forward' ? [i] : []));
  /** The key forward of `t` with the most over the man on him. */
  const best = (t: TeamSheet, board: readonly number[], o: TeamSheet, on: readonly number[]): { spot: number; edge: number } =>
    talls.map((spot) => ({ spot, edge: aerial(t, board, spot) - aerial(o, on, SPOTS[spot]!.opponent) })).reduce((a, b) => (b.edge > a.edge ? b : a));
  const mark = (c: MarkContest): number => Math.round(normal(markTable(c)).attacker);
  const { call } = AUSSIE;
  const ours = best(us, spots, them, theirs);
  const suits = callSuits(kind, points(s.score[side]) - points(s.score[otherSide(side)]), s.clock?.left ?? 0, ours.edge);
  if (kind === 'slow') return { kind, man: null, end: null, suits };
  const end = (t: TeamSheet, b: readonly number[], o: TeamSheet, on: readonly number[], spot: number, edge: number, after: number): EndPreview =>
    ({ forward: t.men[b[spot]!]!.name, defender: o.men[on[SPOTS[spot]!.opponent]!]!.name, forwardIsOurs: t === us, before: mark({ edge }), after });
  if (kind === 'long') return { kind, man: spots[ours.spot]!, end: end(us, spots, them, theirs, ours.spot, ours.edge, mark({ edge: ours.edge, tell: call.tell, extraDefenders: call.known })), suits };
  const danger = best(them, theirs, us, spots);
  return { kind, man: spots[extraSpot(us, spots)]!, end: end(them, theirs, us, spots, danger.spot, danger.edge, mark({ edge: danger.edge, extraDefenders: 1 + call.wall })), suits };
}
/** The spot whose man goes back for Extra back: whichever small forward defends better. */
export function extraSpot(t: TeamSheet, board: readonly number[]): number {
  const worth = (spot: number): number => {
    const r = ratingsAt(t.men[board[spot]!]!, 'small-defender');
    return r.aerial + r.ground;
  };
  return SPOTS.flatMap((x, i) => (x.position === 'small-forward' ? [i] : [])).reduce((a, b) => (worth(b) > worth(a) ? b : a));
}

/** The board as it stands: the man (team sheet place) on each spot. */
export function boardOf(men: readonly { side: Side; place: number; spot: number }[], side: Side): number[] {
  const out = new Array<number>(ON_GROUND).fill(0);
  for (const m of men) if (m.side === side) out[m.spot] = m.place;
  return out;
}
