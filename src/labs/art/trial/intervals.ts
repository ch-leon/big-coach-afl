// A call under the posts and a moment for the hill (#2070).
import { FIELD_LENGTH, MID_Y } from '../../../match/core/field';
import type { PlayerSnap, Side, Snapshot } from '../../../match/core/snapshot';
import { goalRoutineFrame } from '../../../match/view/goalKick';
import { tiredLevel } from '../../../match/view/playerPicture';
import type { RunOn } from '../../../match/view/runOn';
import { screenHeading } from '../../../match/view/screenFacing';
import { FT_REACT } from '../../../match/view/walkOff';
import type { PitchPicture } from './pose';

export interface Gesture {
  kind: 'call' | 'answer' | 'hill' | 'applause' | 'knee';
  beat: number;
  behind?: boolean;
}
type Captains = Record<Side, string | undefined>;
type Cue = (player: PlayerSnap, picture: PitchPicture) => PitchPicture;
type InView = (player: PlayerSnap) => boolean;

function available(s: Snapshot, player: PlayerSnap) {
  const holder = s.ball.holder;
  return !!player.who && !player.binned && !player.absent && !player.interchanging &&
    !player.goalKick && !player.kick && !player.fall && !player.miss && !player.step &&
    !player.dummyBite && !player.ruckRole && player.heldUpRelease === undefined &&
    !(holder && holder.side === player.side && holder.slot === player.slot);
}

function free(p: PitchPicture, player: PlayerSnap) {
  return player.who === p.who && !p.possession && !p.signal && !p.response &&
    !p.ruck && !p.jump && !p.lookUp && !p.release && !p.stop && p.jink === undefined;
}

function regroup(s: Snapshot, screenDir: number): Cue | undefined {
  const shot = s.conversion, holder = s.ball.holder;
  if (!shot || shot.decision || !holder || s.clock?.finished) return;
  const kicker = s.players.find(p => p.side === holder.side && p.slot === holder.slot);
  if (!kicker?.goalKick || kicker.goalKick.toward !== shot.toward || kicker.absent || kicker.binned || kicker.interchanging) return;
  const beat = goalRoutineFrame(kicker.goalKick, s.tick);
  if (beat === null) return;

  // Defenders return in four-metre lanes either side of the posts. Take two
  // neighbouring lanes before checking reach so a call can't change hands
  // just because another runner has come closer. Never move anyone there.
  const line = s.players.filter(p => p.side !== holder.side)
    .sort((a, b) => a.slot - b.slot);
  const lane = Math.min(line.length - 2, Math.floor(line.length / 2) + (shot.spot.y > MID_Y ? 1 : 0));
  const caller = line[lane], mate = line[lane + 1];
  if (!caller || !mate || caller.who === mate.who) return;
  const post = shot.toward === 1 ? FIELD_LENGTH : 0;
  for (const man of [caller, mate]) {
    if (!available(s, man) || tiredLevel(man) === 2 || (man.pose !== 'idle' && man.pose !== 'run') ||
        Math.abs(man.x - post) > 15 || Math.abs(man.y - MID_Y) > 14 ||
        Math.hypot(man.x - kicker.x, man.y - kicker.y) < 3) return;
  }
  const dx = mate.x - caller.x, dy = mate.y - caller.y;
  const distance = Math.hypot(dx, dy), across = screenHeading(dx, dy, screenDir).x;
  if (distance < 2.5 || distance > 6 || Math.abs(across) < .65) return;

  return (player, p) => {
    if ((player !== caller && player !== mate) || !free(p, player) || (p.action !== 'idle' && p.action !== 'run')) return p;
    const lead = player === caller;
    const towards = beat < 3 ? (lead ? across : -across)
      : screenHeading(kicker.x - player.x, kicker.y - player.y, screenDir).x;
    const behind = (towards < 0) !== (p.left !== !!p.turn);
    return { ...p, gesture: { kind: lead ? 'call' : 'answer', beat, behind } };
  };
}

/** The camera looks for a group of winners and losers. Prefer a man with
 * room to drop to a knee near the other side. */
function whistle(s: Snapshot, age: number, captains: Captains, inView?: InView): Cue | undefined {
  const score = s.score;
  if (!score || score.home === score.away || 'skippedPlayers' in s || s.conversion?.decision ||
      age < 4 || age >= FT_REACT) return;
  const winner = score.home > score.away ? 'home' : 'away';
  const on = s.players.filter(p => available(s, p) && (p.pose === 'idle' || p.pose === 'run') && (!inView || inView(p)));
  const distance = (a: PlayerSnap, b: PlayerSnap) => Math.hypot(a.x - b.x, a.y - b.y);
  const order = on.map(man => {
    const crowded = s.players.some(q => man !== q && !q.binned && !q.absent && distance(man, q) < 1.5);
    const nearest = Math.min(100, ...on.filter(q => q.side !== man.side).map(q => distance(man, q)));
    const rank = nearest + .5 * Math.hypot(man.x - s.ball.x, man.y - s.ball.y);
    return { man, crowded, rank };
  }).sort((a, b) => Number(a.crowded) - Number(b.crowded) || a.rank - b.rank);
  const won = order.filter(({ man }) => man.side === winner);
  const wave = won.find(({ man, crowded }) => !crowded && man.who === captains[winner])?.man ?? won[0]?.man;
  const clap = wave && won.find(({ man, crowded }) => !crowded && distance(man, wave) >= 4)?.man;
  const lost = order.find(({ man }) => man.side !== winner)?.man;
  const beat = Math.min(10, Math.floor((age - 4) / 4));
  return (player, p) => {
    const kind = player === wave ? 'hill' : player === clap ? 'applause' : player === lost ? 'knee' : undefined;
    if (!kind || !free(p, player)) return p;
    if (kind === 'knee' ? p.action !== 'handsOnHips' && p.action !== 'handsOnHead'
      : p.action !== 'celebrate' && p.action !== 'point' && p.action !== 'fistPump') return p;
    return { ...p, action: 'idle', frame: 0, lift: 0, facing: kind === 'knee' ? 'side' : 'front', gesture: { kind, beat } };
  };
}

export function interval(s: Snapshot, age: number, screenDir: number, captains: Captains, run?: RunOn | null,
  inView?: InView): Cue | undefined {
  if (!s.phase || s.contact || s.ball.flight) return;
  if (run) {
    if (s.phase.kind !== 'restart' || run.ms === null || run.still || run.total <= 0) return;
    const beat = Math.floor((run.ms / run.total - .2) * 20);
    if (beat < 0 || beat > 8) return;
    return (man, p) => man.who === captains[man.side] && p.action === 'run' && available(s, man) && free(p, man)
      ? { ...p, gesture: { kind: 'hill', beat } } : p;
  }
  if (s.phase.kind === 'conversion') return regroup(s, screenDir);
  if (s.phase.kind === 'full-time') return whistle(s, age, captains, inView);
  return;
}
