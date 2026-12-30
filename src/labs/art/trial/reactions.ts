// The same bloke after a try, a mistake and a held-up call (#2030, #2059).
// Only dress an existing reaction. Its owner, feet and deadline belong to the match.
import { hashString } from '../../../art/match/kit';
import type { Position } from '../../../core/state';
import type { PlayerSnap, Snapshot } from '../../../match/core/snapshot';
import { REACT_HOLD_TICKS, tiredLevel } from '../../../match/view/playerPicture';
import type { CarryPose } from '../chibi/carry';
import { sum } from '../chibi/ink';
import type { PitchPicture } from './pose';

// Each name is the player's signature gesture. Only the named skipper taps the badge.
export type ReactionStyle = 'arms' | 'chest' | 'point' | 'ear' | 'flex' | 'clap' | 'tuck';
// Weight the gestures by position without consuming a match or roster roll.
const backs = ['ear', 'arms', 'tuck', 'ear'] as const;
const forwards = ['point', 'flex', 'tuck', 'clap', 'flex'] as const;
const halves = ['point', 'arms', 'clap', 'point', 'clap'] as const;

/** Pick once per fixture, including the bench. A tactical shirt isn't a player's identity. */
export function reactionStyle(who: string, position: Position, captain: boolean, age?: number): ReactionStyle {
  if (captain) return 'chest';
  if (age !== undefined && age >= 30) return 'point';
  if (age !== undefined && age <= 21) return 'arms';
  const outside = position === 'winger' || position === 'centre' || position === 'fullback';
  const pack = position === 'prop' || position === 'second-row' || position === 'lock';
  const choices = outside ? backs : pack ? forwards : halves;
  return choices[(hashString(who + '/reaction') >>> 8) % choices.length]!;
}

export function personalReaction(p: PitchPicture, player: PlayerSnap, s: Snapshot, style: ReactionStyle): PitchPicture {
  const phase = s.phase;
  if (!phase || s.clock?.finished || s.contact || p.possession || p.who !== player.who ||
      player.binned || player.absent || player.interchanging || player.miss || player.fall ||
      player.kick || player.goalKick || player.step || player.dummyBite || p.ruck || p.stop ||
      p.lookUp || p.stand || p.jump || p.jink !== undefined || p.release ||
      (s.ball.holder?.side === player.side && s.ball.holder.slot === player.slot)) return p;
  const response = tiredLevel(player) === 2 ? 'nod' : style;
  // The scorer keeps his own eight celebrations. Mates still running in keep running.
  if (phase.kind === 'try' && player.tryTick === undefined && player.celebrationTick === phase.since &&
      phase.since <= s.tick && s.ball.holder?.side === player.side &&
      (p.action === 'celebrate' || p.action === 'fistPump' || p.action === 'point' || p.action === 'kneeSlide')) {
    // Beyond the four mates running in, the shared picture also picks from the scorer's
    // cheers. Stand the slider up and restore the ordinary loop, not its held final frame.
    const action = p.action === 'point' || p.action === 'kneeSlide' ? 'celebrate' : p.action;
    const frame = p.action === 'kneeSlide' ? Math.floor((s.tick - phase.since) / 3 + player.slot) % 6 : p.frame;
    return { ...p, action, frame, response, ...(response !== 'arms' && { lift: 0 }) };
  }
  // The shared picture already gives way to a pass, catch or nearby opponent.
  if ((phase.kind === 'scrum' || phase.kind === 'play') && player.react === 'error' &&
      player.reactTick !== undefined && p.action === 'handsOnHead') {
    const age = s.tick - player.reactTick;
    if (age >= 0 && age < REACT_HOLD_TICKS) return { ...p, response, frame: Math.floor(age * 3 / REACT_HOLD_TICKS) };
  }
  // savePicture has checked the named defender, release and restart window.
  if (p.signal === 'saveLift' || p.signal === 'saveFist' || p.signal === 'saveDrop') return { ...p, response };
  return p;
}

// Wind up, hold and settle within the existing frames. A spill starts at impact.
const cheer = [.15, .65, 1, 1, .65, .25];
const spill = [1, .7, 0];
function intensity(p: PitchPicture) {
  if (p.signal === 'saveLift') return .5;
  if (p.signal === 'saveFist') return 1;
  if (p.signal === 'saveDrop') return .2;
  return (p.action === 'handsOnHead' ? spill : cheer)[p.frame]!;
}

/** The cheering rig puts the near shoulder on the opposite side to the running
 * rig. Author both arms from the collar, outwards on their own side of him. */
export function reactionPose(q: CarryPose, p: PitchPicture) {
  const error = p.action === 'handsOnHead';
  const save = !!p.signal;
  const peak = intensity(p);
  const near = q.carry, far = q.free;
  const side = near.shoulder[0] < far.shoulder[0] ? -1 : 1;
  const back = p.facing === 'back';
  const turn = (x: number, drop: number, roll: number, dip: number, tilt: number) => {
    // Rotate the shoulder line above the same hip, boot plants and grip point.
    q.neck = sum(q.neck, x, drop);
    near.shoulder = sum(near.shoulder, x, drop + roll);
    far.shoulder = sum(far.shoulder, x, drop - roll);
    if (!back) q.tilt = side * roll * 3;
    q.twist = (q.twist ?? 0) + side * roll;
    const gaze = q.look === 'behind' ? -7 : q.look === 'ahead' ? 7 : back ? 0 : 3;
    q.face = sum(q.neck, gaze, -22 + dip);
    // Allow for the outer corner of tall hair when the head rolls.
    q.face[1] = Math.max(39, q.face[1]);
    q.headAngle = tilt;
  };
  function arm(limb: typeof near, x: number, y: number, out: number, down: number) {
    const dir = limb === near ? side : -side;
    const wrist = sum(q.neck, dir * x, y);
    // The shoulders are closer together in profile. Straighten the elbow
    // on a long reach so the upper arm doesn't stretch past the fingertips.
    const [sx, sy] = limb.shoulder;
    const bend = Math.min(1, Math.max(0, (50 - Math.hypot(wrist[0] - sx, wrist[1] - sy)) / 24));
    limb.elbow = [(sx + wrist[0]) / 2 + dir * out * bend, (sy + wrist[1]) / 2 + down * bend];
    limb.wrist = wrist;
  }
  q.nearHand = q.farHand = 'fist';
  q.nearAngle = q.freeAngle = 170;
  switch (p.response) {
    case 'nod':
      // The spent player keeps his wrists low and takes a breath.
      turn(2, 2, 0, 7 * peak, 14 * peak);
      arm(near, 22, 39, 3, 0);
      arm(far, 22, 39, 3, 0);
      q.mouth = error ? 'closed' : 'parted';
      return;
    case 'arms': {
      // Young gun. Two spread palms, two fists, or both hands on his head.
      turn(0, error ? 6 * peak : -3 * peak, 0, error ? 5 * peak : -2, error ? 17 * peak : -10 * peak);
      const span = error ? 29 - 6 * peak : 43;
      const y = error ? 14 - 37 * peak : 15 - 43 * peak;
      arm(near, span, y, error ? 16 : 10, 5);
      arm(far, span, y, error ? 16 : 10, 5);
      if (!save) q.nearHand = q.farHand = error ? 'palm' : 'signal';
      q.nearAngle = error ? -90 - side * 24 : side * 13;
      q.freeAngle = error ? -90 + side * 24 : -side * 13;
      q.eyes = error ? peak ? 'wince' : 'worry' : save || peak < 1 ? 'bright' : 'beam';
      q.mouth = error ? 'parted' : save ? 'roar' : 'smile';
      return;
    }
    case 'chest':
      // Skipper. Tap the badge, then sweep the line in with the opposite hand.
      // Own the mistake, elbows out, before looking up for the restart.
      turn(0, error ? 4 * peak : 0, 3 * peak, error ? 5 * peak : 0, error ? 12 * peak : -5);
      arm(near, error ? 18 : back ? 34 : 26 - 20 * peak, error ? 31 : 27 - (back ? 36 : 10) * peak, 12, 7);
      arm(far, error ? 18 : 26 + (save ? 28 : 19) * peak, error ? 31 : 31 - (save ? 32 : 20) * peak, 10, 4);
      if (!error) {
        q.nearAngle = back ? side * 18 : -side * 60;
        q.farHand = 'palm';
        q.freeAngle = side < 0 ? 20 : 160;
      }
      q.eyes = error || save ? 'stern' : 'bright';
      q.mouth = error ? 'frown' : save ? 'parted' : 'smile';
      return;
    case 'point':
      // Veteran. One finger up for the try. Point the way out after a save.
      // Put a hand up for his own mistake, then give a small nod.
      turn(-side * 3, 0, -3 * peak, error ? 6 * (1 - peak) : 1, error ? 18 - 14 * peak : -7 * peak);
      arm(near, 34 + (save ? 15 : 3) * peak, 17 - (error ? 29 : save ? 14 : 40) * peak, 8, 6);
      arm(far, 18, 33, 11, 4);
      q.nearHand = error ? 'signal' : 'point';
      q.nearAngle = side * (save ? 78 : error ? 20 : 6);
      q.eyes = error ? 'worry' : 'arch';
      q.mouth = error ? 'closed' : save ? 'parted' : 'smirk';
      return;
    case 'ear':
      // Show pony. Lean into a cupped ear, then fling the other arm out.
      // When it goes wrong the hand creeps round to the nape. Who saw that?
      // Show the ear on the same side as the lifted hand, even when the
      // cheering stance swaps shoulders with the running stride.
      if (peak >= .5) q.look = side === -1 ? 'ahead' : 'behind';
      turn(side * 7 * peak, error ? 4 : 1, -3 * peak, 1, error ? -14 * peak : side * 17 * peak);
      arm(near, 33 - 12 * peak, 9 - (error ? 15 : 25) * peak, 16, 6);
      arm(far, 27 + (error ? 12 : 24) * peak, 23 - (save ? 39 : error ? 3 : 24) * peak, 4, 5);
      q.nearHand = 'palm';
      q.nearAngle = -90 - side * (error ? 58 : 36);
      q.farHand = save ? 'fist' : 'palm';
      q.freeAngle = save ? -side * 41 : side < 0 ? 0 : 180;
      q.eyes = error ? 'bright' : 'arch';
      q.mouth = error ? 'parted' : save ? 'smile' : 'roar';
      return;
    case 'flex': {
      // Enforcer. Haul both elbows wide, fists below the ribs. After a save
      // the forearms curl up. After a spill he hunches over his clenched fists.
      turn(error ? 9 * peak : -2, error ? 8 * peak : -4 * peak, 0, error ? 6 : 0, error ? 21 * peak : -13 * peak);
      const span = error ? 14 : 28 + (save ? 10 : 5) * peak;
      const y = error ? 29 : 33 - (save ? 48 : 8) * peak;
      const elbow = error || save ? 7 : 4 - 11 * peak;
      arm(near, span, y, 10 + 4 * peak, elbow);
      arm(far, span, y, 10 + 4 * peak, elbow);
      q.nearAngle = side * (error ? -150 : save ? 4 : 163);
      q.freeAngle = -q.nearAngle;
      q.eyes = error && peak === 1 ? 'wince' : 'stern';
      q.mouth = error || save ? 'grit' : 'roar';
      return;
    }
    case 'clap': {
      // Pest. A sharp clap beside the chin with a wink at contact.
      // After a mistake the same palms spread in a questioning shrug.
      if (error) q.look = 'ahead';
      turn(-side * 4, error ? -4 * peak : 2, 2 * peak, 2, side * (error ? -16 : 9) * peak);
      const gap = error ? 25 + 20 * peak : 31 - 26 * peak;
      const across = error ? 0 : 24 * peak;
      const y = error ? 21 - 26 * peak : (save ? 21 : 28) - 11 * peak;
      arm(near, gap + across, y, 12, 13);
      arm(far, gap - across, y, 8, 11);
      q.freeArmOverShirt = !back;
      q.nearHand = q.farHand = 'palm';
      q.nearAngle = error ? side < 0 ? -152 : -28 : -90 - side * 21;
      q.freeAngle = -180 - q.nearAngle;
      q.eyes = error ? 'arch' : peak === 1 ? 'wink' : 'bright';
      q.mouth = error || save ? 'parted' : 'smirk';
      return;
    }
    case 'tuck':
      // Quiet finisher. Fold the arms in tight, or keep one fist low by his
      // side. Look down at the empty hands after a spill, then set the jaw.
      turn(error ? 6 * peak : 0, 3 * peak, 1, 6 * peak, (error ? 24 : 12) * peak);
      arm(near, back ? 23 : error ? 17 : 18 - 24 * peak, error ? 24 : 31 - 9 * peak, 8, 8);
      arm(far, back ? 23 : error ? 22 : save ? 31 : 20 - 15 * peak, error ? 24 : save ? 36 : 33 - 4 * peak, 8, 6);
      q.freeArmOverShirt = !back;
      if (error) q.nearHand = q.farHand = 'palm';
      q.nearAngle = error ? side < 0 ? -34 : -146 : -side * 87;
      q.freeAngle = error ? -180 - q.nearAngle : save ? 160 : side * 87;
      q.eyes = error ? 'worry' : save ? 'stern' : 'bright';
      q.mouth = error ? 'frown' : save ? 'closed' : 'smirk';
  }
}
