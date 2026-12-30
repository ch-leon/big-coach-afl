// Calls for the watched match. Only use the picture and decisions the crowd has seen.
import type { Side, SimEvent, Snapshot } from '../core/snapshot';
import { NINES } from '../league/rules';
import { PENALTY } from '../league/penalties';
import { variantIndex } from './commentary';
import { saveKind } from './impact';
import { surnameOf } from './popups';
import { REPLAY_TICKS } from './replay';
import { contactPlayerKey } from './contactAnimation';

const lastMinute = (clock: NonNullable<Snapshot['clock']>): boolean =>
  clock.half === 2 && clock.seconds >= (NINES.halfMinutes - 1) * 60;

/** The side on the ball chip stays the kicking side while the ball is in flight. */
export function finishCall(picture: Pick<Snapshot, 'clock' | 'score' | 'phase' | 'conversion'>, side: Side): string {
  const { clock, score, phase } = picture;
  if (!clock || !score || !phase || clock.finished || clock.half < 2 || phase.kind === 'half-time' || phase.kind === 'full-time') return '';
  const shot = phase.kind === 'conversion';
  if (clock.half > 2) {
    if (score.home !== score.away) return '';
    return shot ? 'Kick to win' : 'Next score wins';
  }
  if (!lastMinute(clock)) return '';
  const behind = side === 'home' ? score.away - score.home : score.home - score.away;
  if (shot) {
    const points = picture.conversion ? NINES.conversionPoints : PENALTY.goalPoints;
    if (behind === points) return 'Kick to level';
    if (behind >= 0 && behind < points) return clock.siren ? 'Kick to win' : 'Kick for the lead';
    return '';
  }
  if (phase.kind !== 'play' && phase.kind !== 'ruck' && phase.kind !== 'tackle' && phase.kind !== 'scrum') return '';
  if (clock.siren) return 'Siren · play on';
  if (behind < 0) return '';
  if (behind < NINES.fieldGoalPoints) return 'Field goal for the lead';
  if (behind === NINES.fieldGoalPoints) return 'Field goal to level';
  if (behind < NINES.tryPoints) return 'Try for the lead';
  if (behind === NINES.tryPoints) return 'Try to level';
  const six = NINES.tryPoints + NINES.conversionPoints;
  if (behind < six) return 'Try + kick for the lead';
  if (behind === six) return 'Try + kick to level';
  if (behind === NINES.bonusTryPoints + NINES.conversionPoints) return 'Bonus try + kick to level';
  return '';
}

const REPLAY_LABEL = {
  try: 'Replay try',
  'try-saver': 'Replay try-saver',
  'ankle-tap': 'Replay ankle tap',
  'held-up': 'Replay · Held up',
  '40-20': 'Replay 40/20',
  'field-goal': 'Replay field goal',
} as const;
type Highlight = keyof typeof REPLAY_LABEL;

export interface ReplayCall {
  label: string;
  line: string;
}

function highlight(e: SimEvent): Highlight | undefined {
  if (e.kind === 'try' || e.kind === '40-20') return e.kind;
  if (e.kind === 'field-goal' && e.detail === 'good') return e.kind;
  return saveKind(e);
}

const HILL: Record<Highlight, readonly string[]> = {
  try: ['Mum’s sent it to the group chat.', 'He’ll say it was from halfway.', 'Tell the sheds it was a solo effort.'],
  'try-saver': ['Someone buy him a pie.', 'That’s a week off tackle bags.', 'That’s the captain’s shout.'],
  'ankle-tap': ['Should’ve worn shorter socks.', 'One bootlace was enough.', 'Still got the sock, mate?'],
  'held-up': ['The grass will have to wait.', 'Ball’s still looking for grass.', 'Even the turf reckons no try.'],
  '40-20': ['Get that boot its own contract.', 'Could land it in an Esky.', 'That boot’s up for a pay rise.'],
  'field-goal': ['One point. Plenty of cheek.', 'Leave the posts where they are.'],
};

/**
 * One aside per half, never over a tight finish. Rebuild the same memory on
 * resume, even though only watched moments put a replay button on the field.
 */
export class HighlightCalls {
  private lastHalf = 0;
  private lastLine = '';
  /** A try pays off the player's save once. His next save still counts as a repeat. */
  private readonly saves = new Map<string, 'saved' | 'scored'>();

  constructor(private readonly seed: number) {}

  note(e: SimEvent, snap: Snapshot, memory?: string): ReplayCall | null {
    const kind = highlight(e);
    if (!kind) return null;
    const label = REPLAY_LABEL[kind];
    const player = snap.players.find(p => p.side === e.side && p.slot === e.slot);
    const key = player?.who && `${player.side}:${player.who}`;
    const stopped = kind === 'try-saver' || kind === 'ankle-tap' || kind === 'held-up';
    const previous = key && this.saves.get(key);
    if (key && stopped) this.saves.set(key, 'saved');
    const { clock } = snap;
    if (clock && clock.half > 2 && (kind === 'try' || kind === 'field-goal')) return { label, line: 'Golden point winner!' };
    const who = surnameOf(e.player) || 'He';
    if (kind === 'held-up' && snap.events.some(event => event.kind === 'handover')) return { label, line: 'On the last! Handover.' };
    if (kind === 'held-up' && clock?.siren) return { label, line: 'Right on the siren!' };
    if (kind === 'field-goal' && clock && lastMinute(clock) && snap.score && e.side) {
      const them = e.side === 'home' ? 'away' : 'home';
      const margin = snap.score[e.side] - snap.score[them];
      if (margin === 0) return { label, line: `${snap.score.home} all!` };
      if (margin === NINES.fieldGoalPoints) return { label, line: clock.siren ? 'Wins it at the siren!' : 'One point in front!' };
    }
    if (previous && stopped) return { label, line: `${who} saves another!` };
    if (kind === 'held-up' && e.player && snap.contact?.outcome === 'held-up') {
      const [first] = snap.contact.defenders;
      if (first && first.side === player?.side && first.slot === player.slot && first.who === player.who &&
          (!e.playerId || first.who === e.playerId)) {
        return { label, line: snap.contact.defenders.length === 1 ? `${who} gets under it!` : `${who} and the cover!` };
      }
    }
    if (key && kind === 'try' && previous === 'saved') {
      this.saves.set(key, 'scored');
      return { label, line: `${who} saved one. Now he’s scored one!` };
    }
    if (memory && kind === 'try') return { label, line: memory };
    if (clock && clock.half !== this.lastHalf && clock.half <= 2 && !clock.siren && !lastMinute(clock)) {
      const lines = HILL[kind];
      const pick = variantIndex(lines.length, this.seed, kind, e.tick, 0);
      this.lastLine = lines[pick] === this.lastLine ? lines[(pick + 1) % lines.length]! : lines[pick]!;
      this.lastHalf = clock.half;
      return { label, line: this.lastLine };
    }
    return { label, line: '' };
  }
}

/** Keep at least two seconds before the win, even if the return goes much
 * further before the first stoppage. The clip never reads an unplayed tick. */
const RETURN_TICKS = Math.floor(REPLAY_TICKS * .75);

function defensiveWin(e: SimEvent, s: Snapshot): ReplayCall | null {
  if (e.tick !== s.tick || e.recalled || !e.side || e.slot === undefined ||
      (e.kind !== 'strip' && e.kind !== 'intercept' && e.kind !== 'charge-down')) return null;
  const man = s.players.find(p => p.side === e.side && p.slot === e.slot);
  if (!man?.who || man.binned || man.absent || (e.playerId && e.playerId !== man.who)) return null;
  const name = surnameOf(e.player);
  // A charged-down kick can go straight back to the attackers. Credit the block alone.
  if (e.kind === 'charge-down') return { label: 'Replay charge-down', line: name ? name + ' gets a hand to it!' : '' };
  const holder = s.ball.holder;
  if (holder?.side !== man.side || holder.slot !== man.slot || s.attacking !== man.side) return null;
  // If he is tackled the instant he picks it off the catch picture is
  // already gone. The new contact still names him as the carrier.
  if (e.kind === 'strip' && (e.contact?.outcome !== 'strip' || e.contact.resolvedTick !== s.tick ||
      e.contact.defenders.length !== 1)) return null;
  const won = e.kind === 'strip' ? e.contact?.defenders[0]
    : s.interception?.tick === e.tick ? s.interception.player
    : s.contact?.startedTick === e.tick ? s.contact.carrier : undefined;
  if (won?.side !== man.side || won.slot !== man.slot || won.who !== man.who) return null;
  if (e.kind === 'strip') return { label: 'Replay strip', line: name ? name + ' rips it free!' : '' };
  return { label: 'Replay intercept', line: name ? name + ' picks it off!' : '' };
}

/** Wait for the return to finish. Two steals in the same scramble share one
 * clip. A try, save or scoring kick owns its own offer and cancels this one. */
export class DefensiveReplay {
  private pending: { tick: number; call: ReplayCall } | null = null;
  private pursuit: SimEvent | undefined;

  step(s: Snapshot, silent: boolean): { tick: number; call: ReplayCall } | null {
    if (!this.pending && !this.pursuit && !s.events.length) return null;
    if (silent || s.events.some(e => e.recalled || highlight(e))) {
      this.pending = null;
      this.pursuit = undefined;
      return null;
    }
    // A run-down is announced at first contact. He can still bust free
    // or ground the ball. Wait for this exact duel to end in a tackle.
    const chase = s.events.find(e => e.kind === 'run-down' && e.tick === s.tick) ?? this.pursuit;
    this.pursuit = undefined;
    if (chase?.duel) {
      const { winner, loser } = chase.duel;
      const stop = s.events.find(e => (e.kind === 'tackle' || e.kind === 'big-hit') && e.contact?.startedTick === chase.tick);
      const c = stop?.contact;
      if (c?.defenders[0] && contactPlayerKey(c.defenders[0]) === contactPlayerKey(winner) &&
          contactPlayerKey(c.carrier) === contactPlayerKey(loser)) {
        const name = surnameOf(winner.name);
        this.pending = { tick: chase.tick, call: { label: 'Replay run-down', line: name ? name + ' reels him in!' : '' } };
      } else if (!stop && s.phase?.kind === 'tackle' && s.contact?.startedTick === chase.tick) this.pursuit = chase;
    }
    for (const e of s.events) {
      const call = defensiveWin(e, s);
      if (call) this.pending = { tick: s.tick, call };
    }
    const saved = this.pending;
    if (!saved) return null;
    const phase = s.phase?.kind;
    if (s.tick >= saved.tick && !s.clock?.finished && (phase === 'play' || phase === 'tackle')) return null;
    this.pending = null;
    if (s.tick < saved.tick) return null;
    return { tick: Math.min(s.tick, saved.tick + RETURN_TICKS), call: saved.call };
  }
}
