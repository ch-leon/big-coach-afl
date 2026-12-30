// A word after a handling error and a wave on the way off (#2033).
// Nothing follows a shirt number from the previous frame or holds up the restart.
import type { ContactPlayer, InterchangeExit, PlayerSnap, Snapshot } from '../../../match/core/snapshot';
import type { Vec } from '../../../match/core/vec';
import { tiredLevel } from '../../../match/view/playerPicture';
import { screenHeading } from '../../../match/view/screenFacing';
import type { CarryPose } from '../chibi/carry';
import { sum } from '../chibi/ink';
import type { PitchPicture } from './pose';

export type PartnerSignal = 'encourage' | 'encourageBack' | 'reply' | 'replyBack' | 'wave' | 'waveBack';

function available(s: Snapshot, ref: ContactPlayer) {
  const p = s.players.find(m => m.side === ref.side && m.slot === ref.slot && m.who === ref.who);
  if (!p || p.absent || p.binned || p.interchanging || p.kick || p.goalKick || p.fall || p.miss || p.step ||
      p.heldUpRelease !== undefined || (p.pose !== 'idle' && p.pose !== 'run') ||
      (s.ball.holder?.side === p.side && s.ball.holder.slot === p.slot)) return;
  return p;
}

/** A call across a few metres, never a staged touch. Ignore a pair hidden one behind the other. */
function toLeft(from: Vec, to: Vec, screenDir: number) {
  const dx = to.x - from.x, dy = to.y - from.y;
  const distance = Math.hypot(dx, dy);
  if (distance < 1 || distance > 6) return;
  const x = screenHeading(dx, dy, screenDir).x;
  return Math.abs(x) >= .3 ? x < 0 : undefined;
}

export function encouragement(s: Snapshot, screenDir: number) {
  if (!s.scrumError || s.phase?.kind !== 'scrum' || s.ball.flight || s.contact || s.clock?.finished || s.clock?.siren) return;
  const age = s.tick - s.phase.since;
  if (age < 0 || age >= 20) return;
  const captain = available(s, s.scrumError.captain);
  const player = available(s, s.scrumError.player);
  if (!captain || !player || captain.side !== player.side || captain.who === player.who ||
      tiredLevel(captain) === 2 || tiredLevel(player) === 2) return;
  const left = toLeft(captain, player, screenDir);
  return left === undefined ? undefined : { captain, player, left, age };
}

export function encouragePicture(p: PitchPicture, player: PlayerSnap, pair: NonNullable<ReturnType<typeof encouragement>>): PitchPicture {
  if (p.who !== player.who || p.possession || p.signal || p.stop || p.ruck || p.lookUp || p.jink !== undefined) return p;
  const free = p.action === 'run' || p.action === 'idle';
  if (player === pair.captain && free) {
    return { ...p, signal: p.left === pair.left ? 'encourage' : 'encourageBack' };
  }
  // Let him first show his own reaction. Then lower the hands and look his skipper in the eye.
  if (player === pair.player && pair.age >= 7 && (free || p.action === 'handsOnHead')) {
    const { response: _, ...rest } = p;
    return { ...rest, signal: p.left !== pair.left ? 'reply' : 'replyBack' };
  }
  return p;
}

/** Start after the incoming player's fade, while the outgoing man is still close by. */
export function farewell(s: Snapshot, exit: InterchangeExit, at: Vec, left: boolean, screenDir: number): PartnerSignal | undefined {
  const on = exit.replacement;
  if (!on || on.who === exit.who || !s.phase || s.phase.since > exit.tick ||
      !['scrum', 'set-piece', 'restart'].includes(s.phase.kind) || s.clock?.siren || s.clock?.finished ||
      s.ball.flight || s.contact || s.quickTap) return;
  const age = s.tick - exit.tick;
  if (age < 5 || age >= 16 || s.players.some(p => p.kick || p.pose === 'scrumBind' || p.pose === 'scrumHook' ||
      (p.side === exit.side && p.who === exit.who))) return;
  const mate = available(s, { side: exit.side, ...on });
  if (!mate) return;
  const toward = toLeft(at, mate, screenDir);
  if (toward === undefined) return;
  return toward === left ? 'wave' : 'waveBack';
}

/** Turn above the running hips. An open hand low for the skipper, a raised palm at the gate. */
export function partnerPose(q: CarryPose, p: PitchPicture, signal: PartnerSignal) {
  const back = signal === 'encourageBack' || signal === 'replyBack' || signal === 'waveBack';
  const sign = back ? -1 : 1;
  q.look = back ? 'behind' : 'ahead';
  if (signal === 'reply' || signal === 'replyBack') {
    q.face = sum(q.neck, sign * 7, -17);
    q.face[1] = Math.max(35, q.face[1]);
    q.headAngle = 12 * sign;
    if (p.action === 'handsOnHead') {
      for (const limb of [q.carry, q.free]) {
        const outward = limb === q.carry ? -1 : 1;
        limb.elbow = sum(limb.shoulder, outward * 10, 15);
        limb.wrist = sum(limb.shoulder, outward * 4, 30);
      }
      q.nearHand = q.farHand = 'fist';
      q.nearAngle = q.freeAngle = 170;
    }
    return;
  }
  const wave = signal === 'wave' || signal === 'waveBack';
  const arm = back ? q.carry : q.free;
  arm.elbow = sum(arm.shoulder, sign * 21, wave ? -11 : 7);
  arm.wrist = sum(arm.shoulder, sign * (wave ? 29 : 35), wave ? -34 : -4);
  if (back) {
    q.nearHand = 'palm';
    q.nearAngle = wave ? -82 : -146;
  } else {
    q.farHand = 'palm';
    q.freeAngle = wave ? -82 : -30;
  }
  q.mouth = wave ? 'smile' : 'parted';
}
