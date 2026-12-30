import type { PlayerSnap, Snapshot } from '../../../match/core/snapshot';
import type { Signals } from '../../../match/view/support';
import { screenHeading } from '../../../match/view/screenFacing';
import type { PitchPicture } from './pose';
import type { PartnerSignal } from './stoppages';

export type Signal = 'ask' | 'askBack' | 'point' | 'pointBack' | 'chase' | 'saveLift' | 'saveFist' | 'saveDrop' | PartnerSignal;

/** A single fist on the way back into place, with no new footwork. */
export function savePicture(p: PitchPicture, player: PlayerSnap, s: Snapshot): PitchPicture {
  if (player.heldUpRelease === undefined || s.phase?.kind !== 'set-piece' || s.contact || player.who !== p.who ||
      p.possession || p.stop || p.jink !== undefined || p.stand || player.absent || player.binned || player.interchanging ||
      player.fall || player.miss || (player.pose !== 'idle' && player.pose !== 'run') ||
      (s.ball.holder?.side === player.side && s.ball.holder.slot === player.slot) || (p.action !== 'idle' && p.action !== 'run')) return p;
  const age = s.tick - player.heldUpRelease;
  if (age < 0 || age >= 12) return p;
  return { ...p, signal: age < 3 ? 'saveLift' : age < 8 ? 'saveFist' : 'saveDrop' };
}

export function signalPicture(p: PitchPicture, player: PlayerSnap, read: Signals, screenDir: number, ball: Snapshot['ball']): PitchPicture {
  if (p.possession || p.tired === 2 || p.stand || p.jink !== undefined || p.stop ||
      (p.action !== 'idle' && p.action !== 'run')) return p;
  if (player === read.chase) return { ...p, signal: 'chase' };
  if (player === read.ask) {
    const x = screenHeading(ball.x - player.x, ball.y - player.y, screenDir).x;
    const behind = Math.abs(x) > .2 && (x < 0) !== p.left;
    return { ...p, signal: behind ? 'askBack' : 'ask' };
  }
  if (player === read.warn && read.ask) {
    const x = screenHeading(read.ask.x - player.x, read.ask.y - player.y, screenDir).x;
    if (Math.abs(x) > .2) return { ...p, signal: (x < 0) === p.left ? 'point' : 'pointBack' };
  }
  return p;
}
