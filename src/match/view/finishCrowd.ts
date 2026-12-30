import type { Snapshot } from '../core/snapshot';
import { NINES } from '../league/rules';

// A stable share of the ground on its feet, and a multiplier on the looping
// crowd alone. The boot, the call and the supporters' answer stay clear.
const minute = { standing: 0.18, bed: 1.12 };
const thirty = { standing: 0.41, bed: 1.24 };
const last = { standing: 0.71, bed: 1.42 };
const golden = { standing: 0.82, bed: 1.48 };
const drop = { standing: 0.9, bed: 0.46, lookUp: false };
const flight = { standing: 0.96, bed: 0.58, lookUp: true };
export type FinishCrowd = { standing: number; bed: number; lookUp?: boolean };

const bands = { minute, thirty, last, golden };
/** Share the thresholds with the score bug, even when the stands are out of shot. */
export function finishBand(half: number | 'gp', left: number, gap: number): keyof typeof bands | null {
  if (half === 'gp') return gap === 0 ? 'golden' : null;
  if (half !== 2 || left > 60 || Math.abs(gap) > NINES.bonusTryPoints + NINES.conversionPoints) return null;
  return left <= 10 ? 'last' : left <= 30 ? 'thirty' : 'minute';
}

/** The picture on screen is sufficient, including after a seek or a resume.
 * Neither the aim of a flight nor the eventual decision is read here. */
export function finishCrowd(s?: Snapshot | null): FinishCrowd | null {
  if (!s) return null;
  const { phase, clock, score, ball, tick } = s;
  if (!phase || !clock || !score || clock.finished || clock.half < 2) return null;
  if (phase.kind !== 'play' && phase.kind !== 'tackle' && phase.kind !== 'ruck' && phase.kind !== 'scrum') return null;
  const half = clock.half > 2 && phase.golden ? 'gp' : clock.half;
  const band = finishBand(half, clock.siren ? 0 : NINES.halfMinutes * 60 - clock.seconds, score.home - score.away);
  if (!band) return null;

  if (phase.kind === 'play') {
    const f = ball.flight;
    // A kick-off or drop-out is also end over end. It starts the play phase.
    if (f?.via === 'kick' && f.kick?.endOverEnd) return f.startedTick > phase.since ? flight : null;
    const h = ball.holder;
    if (h) {
      const k = s.players.find(p => p.side === h.side && p.slot === h.slot)?.kick;
      if (k?.kind === 'drop' && !k.restartDir && tick >= k.startedTick && tick < k.strikeTick) return drop;
    }
  }
  return bands[band];
}
