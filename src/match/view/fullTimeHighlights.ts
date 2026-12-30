// The whistle's shortlist (#2108). Only event ticks, no stored pictures and
// no changes to the match record. A resumed match rebuilds it on the way in.
import type { Fixture } from '../../core/state';
import type { SimFactory } from '../core/engine';
import { copySnapshot, type Side, type SimEvent, type Snapshot } from '../core/snapshot';
import { NINES } from '../league/rules';
import { saveKind } from './impact';
import { replayFrom } from './replay';

type Slot = 'Score' | 'Save' | 'Hit' | 'Magic';

export interface MatchClip {
  title: string;
  why: string;
  side: Side;
  player: string;
  tick: number;
  kind: string;
  slot: number;
  who: string;
  detail: string | undefined;
  to: number;
}

export interface FullTimeHighlights {
  fixture: Fixture;
  clips: readonly MatchClip[];
  /** Null while loading, then the index on screen. The return value cancels both. */
  watch: (show: (index: number | null) => void, done: () => void) => () => void;
}

interface PickOfPlay {
  slot: Slot;
  rank: number;
  why: string;
  /** Leave room for the landing. A kick or held-up ruling ends at the decision itself. */
  tail: number;
}

/** A late stop in a one-try game can beat a routine score. A late equaliser,
 * lead change or golden point winner takes priority. Ties keep the first play. */
function judge(e: SimEvent, side: Side, s: Snapshot, before: Snapshot['score']): PickOfPlay | undefined {
  const { clock, score } = s;
  if (!clock || !score) return;
  const other = side === 'home' ? 'away' : 'home';
  const margin = score[side] - score[other];
  const golden = clock.half > 2;
  const late = golden || (clock.half === 2 && (clock.siren || clock.seconds >= (NINES.halfMinutes - 1) * 60));
  const bonus = e.detail === 'bonus';
  if (e.kind === 'try' || (e.kind === 'field-goal' && e.detail === 'good')) {
    const kick = e.kind === 'field-goal';
    const points = kick ? NINES.fieldGoalPoints : bonus ? NINES.bonusTryPoints : NINES.tryPoints;
    if (!before || score[side] - before[side] !== points) return;
    const scoreText = kick ? 'Field goal' : bonus ? 'Bonus try' : 'Try';
    const lead = margin > 0 && before[side] <= before[other];
    const stakes = golden ? ' in golden point' : lead ? ' for the lead' : margin === 0 ? ' to level' : '';
    const rank = golden ? 100 : (lead || margin === 0 ? late ? 90 : 68 : 56) + (bonus ? 4 : 0);
    return { slot: 'Score', rank, why: scoreText + stakes, tail: kick ? 0 : 18 };
  }
  const save = saveKind(e);
  if (save) {
    const last = save === 'held-up' && s.events.some(a => a.kind === 'handover');
    const tight = margin >= 0 && margin <= NINES.bonusTryPoints;
    const what = save === 'held-up' ? 'Held up' : save === 'ankle-tap' ? 'Ankle tap' : 'Diving try-saver';
    const when = last ? ' on the last' : clock.siren ? ' at the siren' : '';
    return { slot: 'Save', rank: (late && tight ? 78 : 48) + (last ? 6 : 0), why: what + when, tail: save === 'held-up' ? 0 : 12 };
  }
  if (e.kind === 'big-hit') return { slot: 'Hit', rank: e.trait ? 32 : 30, why: 'Drives him backwards', tail: 14 };
  if (e.kind === '40-20') return { slot: 'Magic', rank: 47, why: '40/20 to keep the ball', tail: 0 };
  if (e.kind === 'regather' && e.detail === 'contest') return { slot: 'Magic', rank: 46, why: 'Taps it back in the air', tail: 20 };
  if (e.kind === 'step' && e.duel?.winner.side === side && e.duel.winner.slot === e.slot) {
    return { slot: 'Magic', rank: e.trait ? 43 : 40, why: 'Steps ' + e.duel.loser.name, tail: 24 };
  }
  return;
}

const STOP = new Set(['tackle', 'big-hit', 'held-up', 'try', 'handover', 'scrum', 'kickoff', 'penalty',
  'error', 'touch', 'dead-ball', 'field-goal', '40-20', 'half-time', 'full-time']);

export class HighlightIndex {
  private readonly candidates: { play: PickOfPlay; clip: MatchClip; passage: number }[] = [];
  private passage = 0;

  note(s: Snapshot, before: Snapshot['score']): void {
    for (const e of s.events) {
      // A whistle can cancel a whole advantage several ticks after the action.
      if (e.calledBackFrom !== undefined) {
        while (this.candidates.length && this.candidates[this.candidates.length - 1]!.clip.tick > e.calledBackFrom) this.candidates.pop();
      }
      if (e.tick !== s.tick || e.recalled || !e.side || e.slot === undefined) continue;
      const play = judge(e, e.side, s, before);
      if (!play) continue;
      const man = s.players.find(p => p.side === e.side && p.slot === e.slot);
      if (!man?.who || man.absent || man.binned || (e.playerId && e.playerId !== man.who)) continue;
      if (e.kind === 'step' && e.duel?.winner.who !== man.who) continue;
      this.candidates.push({ play, passage: this.passage, clip: {
        title: play.slot, why: play.why, side: e.side, player: e.player ?? '', slot: e.slot, who: man.who,
        tick: e.tick, kind: e.kind, detail: e.detail, to: e.tick + play.tail,
      } });
    }
    if (s.events.some(e => STOP.has(e.kind))) this.passage++;
  }

  finish(lastTick: number): MatchClip[] {
    const chosen: MatchClip[] = [];
    const slots = new Set<Slot>();
    const passages = new Set<number>();
    for (const { play, passage, clip } of this.candidates.sort((a, b) => b.play.rank - a.play.rank)) {
      if (slots.has(play.slot) || passages.has(passage) || clip.tick > lastTick) continue;
      const to = Math.min(lastTick, clip.to);
      if (chosen.some(c => replayFrom(c.to) <= to && replayFrom(to) <= c.to)) continue;
      const title = !chosen.length ? 'Play of the match' : play.slot === 'Score' ? (clip.kind === 'try' ? 'Best try' : 'Field goal') : play.slot;
      chosen.push({ ...clip, title, to });
      slots.add(play.slot);
      passages.add(passage);
    }
    this.candidates.length = 0;
    return chosen;
  }
}

/** An incomplete window or a different player in the same slot is not this play. */
export function matchesClip(clip: MatchClip, frames: readonly Snapshot[]): boolean {
  const from = replayFrom(clip.to);
  const s = frames[clip.tick - from];
  return frames.length === clip.to - from + 1 && frames.every((frame, i) => frame.tick === from + i)
    && !!s && s.players.some(p => p.side === clip.side && p.slot === clip.slot && p.who === clip.who)
    && s.events.some(e => !e.recalled && e.tick === clip.tick && e.side === clip.side && e.slot === clip.slot
      && e.kind === clip.kind && e.detail === clip.detail && (!e.playerId || e.playerId === clip.who));
}

/** No worker: yield while reaching a late play, so Back still works. Copy
 * only the replay window and measure the longest uninterrupted slice. */
export async function localClip(factory: SimFactory, seed: number, to: number, signal: AbortSignal) {
  const from = replayFrom(to);
  let start = performance.now();
  const sim = factory(seed);
  const snaps: Snapshot[] = [];
  let block = 0;
  while (!signal.aborted) {
    if (sim.tick >= from) snaps.push(copySnapshot(sim.snapshot()));
    if (sim.finished || sim.tick >= to) break;
    sim.step();
    if (sim.tick % 32 === 0 && performance.now() - start >= 8) {
      block = Math.max(block, performance.now() - start);
      await new Promise(resolve => setTimeout(resolve, 0));
      start = performance.now();
    }
  }
  return { snaps, block: Math.max(block, performance.now() - start) };
}
