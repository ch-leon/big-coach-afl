// What a human call actually did (#2009). The judge, including its losses,
// is authoritative. The last man in the commentary can be the wrong player.
import type { CoachMoment, TeamSheet } from '../../sim/events';
import { matchActors } from '../../sim/matchActors';
import type { Side, SimEvent } from '../core/snapshot';
import { callResultText, type CallVerdict } from './calls';

export interface CallFrame {
  tick: number;
  verdicts: readonly CallVerdict[];
  tickEvents: readonly SimEvent[];
  tackledCarrier?: { side: Side; id: string } | undefined;
}

const NAMED = new Set(['line-break', 'try', 'offload', 'strip', 'intercept', '40-20', 'regather',
  'field-goal', 'penalty-goal', 'error', 'drop', 'play-breaks-down', 'play-falls-apart']);

/** Only an event that settled this call can supply the name. A tackle
 * event names the defender, so follow the carrier in the contact instead. */
function actor(v: CallVerdict, events: readonly SimEvent[], carrier: CallFrame['tackledCarrier']): string | undefined {
  if (v.special) return events.find(e => e.side === v.side && e.detail === v.special
    && (e.kind === 'special-success' || e.kind === 'signature-success'))?.playerId;
  if (v.how === 'gain' && (v.play || v.call === 'hit-up' || v.call === 'shift-left' || v.call === 'shift-right')) {
    if (carrier?.side === v.side) return carrier.id;
    return events.find(e => (e.kind === 'tackle' || e.kind === 'big-hit') && e.contact?.carrier.side === v.side)?.contact?.carrier.who;
  }
  const kind = v.how === 'breakdown' ? 'play-breaks-down' : v.how === 'fell-apart' ? 'play-falls-apart' : v.how;
  if (!NAMED.has(kind)) return;
  return events.find(e => e.kind === kind && e.side === v.side)?.playerId;
}

export class CallMoments {
  private seen = 0;
  private readonly rows: CoachMoment[] = [];

  constructor(private readonly sheets?: Readonly<Record<Side, TeamSheet>>, private readonly ai: readonly Side[] = []) {}

  /** An advantage can end several ticks after the judge returned a verdict. */
  recall(from: number): void {
    while (this.rows.length && this.rows[this.rows.length - 1]!.tick > from) this.rows.pop();
  }

  read(seconds: number, frame: CallFrame): void {
    const { verdicts, tick } = frame;
    if (this.seen === verdicts.length) return;
    const events = frame.tickEvents.filter(e => e.tick === tick);
    const recalled = events.some(e => e.recalled || e.calledBackFrom !== undefined);
    while (this.seen < verdicts.length) {
      const v = verdicts[this.seen++]!;
      if (recalled || this.ai.includes(v.side) || v.how === 'lapsed' || v.how === 'no-kick') continue;
      // A call still armed at the whistle can expire without a play.
      if (v.how === 'set-end' && !v.paid && !v.metres) continue;
      const carrier = v.how === 'gain' ? frame.tackledCarrier : undefined;
      if (v.how === 'gain' && !v.metres && !carrier && !events.some(e => e.kind === 'tackle' || e.kind === 'big-hit' || e.kind === 'held-up')) continue;
      const sheet = this.sheets?.[v.side];
      const playerId = actor(v, events, carrier);
      const man = playerId && sheet ? matchActors(sheet)({ teamId: sheet.clubId, playerId }) : undefined;
      const release = v.call === 'offload' && v.how === 'offload' && v.paid && playerId
        ? events.find(e => e.kind === 'offload' && e.side === v.side && e.playerId === playerId) : undefined;
      this.rows.push({
        tick, minute: Math.floor(seconds / 60), second: Math.floor(seconds % 60), side: v.side, paid: v.paid,
        how: v.how, text: callResultText(v).replace(': ', ' · '),
        ...(man && playerId ? { playerId, player: man.name } : {}),
        ...(release?.receiverId && release.contact?.offload ? { offload: {
          receiverId: release.receiverId, arrivesTick: release.contact.offload.arrivesTick,
        } } : {}),
        ...(v.play ? { play: v.play } : {}), ...(v.special ? { special: v.special } : {}),
      });
    }
  }

  result(): CoachMoment[] {
    return this.rows.map(row => ({ ...row, ...(row.offload ? { offload: { ...row.offload } } : {}) }));
  }
}
