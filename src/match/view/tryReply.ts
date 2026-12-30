import type { ContactPlayer, PlayerSnap, SimEvent, Snapshot } from '../core/snapshot';
import { contactPlayerKey } from './contactAnimation';
import { screenFacing, screenHeading } from './screenFacing';

/** Keep the two sides in view and identify them by the man, even after a reshuffle. */
const ready = (p: PlayerSnap): p is PlayerSnap & ContactPlayer => !!p.who && !p.absent && !p.binned && !p.interchanging;
const same = (a: ContactPlayer, b: PlayerSnap) => a.side === b.side && a.who === b.who;

/** Use the identified winner of a duel, or a defender who made the stop alone. */
function rival(e: SimEvent, scorer: PlayerSnap, nextStop: SimEvent | undefined): ContactPlayer | undefined {
  if (e.recalled) return;
  if (e.duel && same(e.duel.loser, scorer)) {
    if (e.kind === 'run-down') {
      // The chase is called at first grip. He can still bust free or score.
      // Only a completed solo stop of that exact pair earns the reply.
      const stop = nextStop?.contact;
      const [first] = stop?.defenders ?? [];
      if (!stop || stop.startedTick !== e.tick || !first || stop.defenders.length !== 1 ||
        contactPlayerKey(first) !== contactPlayerKey(e.duel.winner) ||
        contactPlayerKey(stop.carrier) !== contactPlayerKey(e.duel.loser)) return;
    }
    return e.duel.winner;
  }
  const c = e.contact;
  if (!c || !same(c.carrier, scorer) || c.defenders.length !== 1) return;
  if (e.kind === 'touch' && e.detail === 'bundled'
    || e.kind === 'tackle' && (e.detail === 'ankle-tap' || e.detail === 'try-saver')
    || e.kind === 'big-hit' || e.kind === 'strip') return c.defenders[0];
  return undefined;
}

export interface TryReply {
  defender: PlayerSnap;
  scorerFaces: ReturnType<typeof screenFacing>;
  defenderFaces: ReturnType<typeof screenFacing>;
}

/** Judge distance and direction when he gets to his feet. A fullback can be
 * halfway back to the restart by the end of the cheer. Do not pick a second
 * man or switch to an unrelated celebration as he runs out of shot. */
export class TryReplies {
  private readonly atRise = new Map<number, TryReply & { scorer: string }>();

  step(s: Snapshot, history: readonly SimEvent[], screenDir: number): void {
    if (s.tick <= 1) this.atRise.clear();
    const phase = s.phase;
    if (phase?.kind !== 'try' || s.tick - phase.since !== 20) return;
    const scorer = s.players.find(p => p.tryTick === phase.since);
    const pair = scorer && tryReply(s, scorer, history, screenDir);
    if (pair && scorer?.who) this.atRise.set(phase.since, { ...pair, scorer: scorer.who });
    else this.atRise.delete(phase.since);
  }

  picture(s: Snapshot, scorer: PlayerSnap): TryReply | undefined {
    const tick = scorer.tryTick;
    if (tick === undefined || s.phase?.kind !== 'try' || s.phase.since !== tick || s.tick < tick + 20 ||
      !ready(scorer) || s.ball.holder?.side !== scorer.side || s.ball.holder.slot !== scorer.slot) return;
    const pair = this.atRise.get(tick);
    if (!pair || pair.scorer !== scorer.who || pair.defender.side === scorer.side) return;
    const d = s.players.find(p => p.side === pair.defender.side && p.who === pair.defender.who);
    if (!d || !ready(d) || s.injuredOnBench?.[d.side]?.includes(d.who)) return;
    return { ...pair, defender: d };
  }
}

/** A replay can see the whole history. Work back from this grounding, stopping at the
 * scorer's previous try. Only look during his reaction, once he's on his feet. */
export function tryReply(s: Snapshot, scorer: PlayerSnap, history: readonly SimEvent[], screenDir: number): TryReply | undefined {
  const start = scorer.tryTick;
  if (start === undefined || s.phase?.kind !== 'try' || s.phase.since !== start || scorer.celebrationTick !== start
    || s.tick - start < 20 || !ready(scorer) || s.ball.holder?.side !== scorer.side || s.ball.holder.slot !== scorer.slot) return;
  let through = start;
  let nextStop: SimEvent | undefined;
  for (let i = history.length - 1; i >= 0; i--) {
    const e = history[i]!;
    if (e.tick >= start || e.tick > through) continue;
    if (e.calledBackFrom !== undefined) {
      through = e.calledBackFrom;
      nextStop = undefined;
    }
    if (e.kind === 'try' && e.side === scorer.side && (e.playerId ?? e.player) === scorer.who) return;
    if (!e.recalled && (e.kind === 'tackle' || e.kind === 'big-hit')) nextStop = e;
    const opponent = rival(e, scorer, nextStop);
    if (!opponent || opponent.side === scorer.side || e.side !== opponent.side || e.slot !== opponent.slot) continue;
    const d = s.players.find(p => same(opponent, p));
    if (!d || !ready(d) || s.injuredOnBench?.[d.side]?.includes(d.who)) continue;
    const x = d.x - scorer.x, y = d.y - scorer.y;
    const distance = Math.hypot(x, y);
    // A man directly behind him on screen would make a sideways point misleading.
    if (distance < 1 || distance > 8 || Math.abs(screenHeading(x, y, screenDir).x) < .42) continue;
    const forward = { headX: x, headY: y }, back = { headX: -x, headY: -y };
    return { defender: d, scorerFaces: screenFacing(forward, forward, screenDir), defenderFaces: screenFacing(back, back, screenDir) };
  }
  return undefined;
}
