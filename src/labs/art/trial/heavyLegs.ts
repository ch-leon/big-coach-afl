// Show the effort between jobs, after the pass, tackle, reads and gestures have first pick (#2113).
import type { PlayerSnap, Snapshot } from '../../../match/core/snapshot';
import { tiredLevel } from '../../../match/view/playerPicture';
import type { CarryPose } from '../chibi/carry';
import { sum } from '../chibi/ink';
import type { PitchPicture } from './pose';
import { canRest } from './standing';

export function effortPicture(p: PitchPicture, player: PlayerSnap, s: Snapshot): PitchPicture {
  const level = p.action === 'blowing' ? 2 : p.tired;
  if (!level || p.who !== player.who || player.absent || player.binned || player.interchanging ||
      p.movement || p.lookUp || p.stop || p.ruck || p.jump || p.release || p.jink !== undefined ||
      p.stand || p.signal || p.response || p.gesture || p.turn ||
      player.ruckRole || player.step || player.miss || player.fall || player.dummyBite || player.kick || player.goalKick) return p;

  // A trudge after conceding uses the spent gait even if he has a full tank.
  const phase = s.phase?.kind;
  if (phase === 'try' || phase === 'full-time' || phase === 'half-time' || tiredLevel(player) !== level) return p;
  if (p.action === 'idle' || p.action === 'blowing') {
    if (p.possession || !canRest(player, s)) return p;
  } else if ((p.action !== 'run' && p.action !== 'carry') || (p.strideFrame ?? -1) < 0 || !player.speed) return p;
  return { ...p, exertion: true };
}

// Six half-frames from one plant to the next. The fresh runner is already
// coming up on beat two. A tired man takes another beat, a spent one longer.
const tiredDrop = [0, 0, 4, 5, 3, 1] as const;
const spentDrop = [0, 0, 3, 9, 8, 4] as const;

function stride(q: CarryPose, p: PitchPicture, beat: number) {
  const spent = p.tired === 2;
  const drop = spent ? spentDrop : tiredDrop;
  const load = drop[beat % 6];
  const side = p.facing === 'side';
  const support = beat < 6 ? -1 : 1;
  // Ride over alternate knees. In profile he pitches forward instead.
  const shift = side ? 0 : support * load * .6;
  const lean = side ? (spent ? 4 : 2) + load / 3 : shift;
  const dip = load * .6;
  q.hip = sum(q.hip, shift * .5, dip);
  for (const leg of [q.near, q.far]) {
    leg.hip = sum(leg.hip, shift * .5, dip);
    const loaded = (leg === q.near) === (support < 0);
    if (loaded) leg.knee = sum(leg.knee, side ? dip : shift, dip * .45);
  }
  q.neck = sum(q.neck, lean, load);
  // Let the elbows trail the shoulders on the way up. The carrying hand
  // and oval stay on their original track, including on a release tick.
  const lag = drop[(beat + 5) % 6] * .65;
  for (const arm of [q.carry, q.free]) {
    const near = arm === q.carry;
    if (near && p.possession) {
      arm.shoulder = sum(arm.shoulder, lean * .5, load * .5);
      arm.elbow = sum(arm.elbow, lean * .35, load * .45);
      continue;
    }
    const roll = (near ? -.65 : .65) * shift;
    arm.shoulder = sum(arm.shoulder, lean, load + roll);
    const dx = lean * .5 - (side ? lag : 0);
    arm.elbow = sum(arm.elbow, dx, lag + roll);
    arm.wrist = sum(arm.wrist, dx, lag + roll);
  }
}

/** One hand at the waist when tired. Spent, brace both palms over the
 * knees and breathe between them. Neither hand comes off on the inhale. */
function breather(q: CarryPose, p: PitchPicture) {
  const spent = p.action === 'blowing';
  const down = p.frame === 0;
  const side = p.facing === 'side';
  const lean = side ? (down ? 8 : 3) : down ? 3 : 0;
  const sink = down ? 6 : 0;
  const dip = 3;
  q.hip = sum(q.hip, 0, dip);
  for (const leg of [q.near, q.far]) {
    leg.hip = sum(leg.hip, 0, dip);
    leg.knee = sum(leg.knee, side ? dip : leg === q.near ? -3 : 3, dip * .5);
  }
  q.neck = sum(q.neck, lean, sink);
  q.headLift = (q.headLift ?? 0) + (down ? 2 : 0);
  for (const arm of [q.carry, q.free]) {
    const near = arm === q.carry;
    const out = near ? -1 : 1;
    arm.shoulder = sum(arm.shoulder, lean, sink);
    const knee = (near ? q.near : q.far).knee;
    arm.wrist = spent ? sum(knee, 0, -9) : near ? sum(q.hip, -18, -6) : sum(arm.shoulder, 8, 30);
    arm.elbow = [(arm.shoulder[0] + arm.wrist[0]) * .5 + out * (spent ? 9 : near ? 17 : 6),
      (arm.shoulder[1] + arm.wrist[1]) * .5 + (down ? 3 : 0)];
  }
  q.nearHand = q.farHand = 'palm';
  q.nearAngle = spent ? 67 : 32;
  q.freeAngle = spent ? 113 : 99;
  if (spent) q.freeArmOverShirt = true;
}

export function effortPose(q: CarryPose, p: PitchPicture, beat: number) {
  if (p.action === 'run' || p.action === 'carry') stride(q, p, beat);
  else breather(q, p);
}
