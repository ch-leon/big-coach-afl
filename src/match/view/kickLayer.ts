// src/match/view/kickLayer.ts — kicks go wide (N15.3, BAK-208 §4.4 and §6): the
// camera pulls back to hold the kicker and where the ball will come down, a trail
// follows the ball from the boot and fades after the catch or the bounce, and then
// the framing comes back within a second. A bomb or a cross-field kick shows the
// contest under the ball (the two men planted at the drop, and which of
// them won it, BAK-206's polish item); a grubber shows where it skids and hops.
//
// Pure over the snapshots and events, like the other layers: KickWatch follows
// the kick event by event and tick by tick, predictFlight, kickFrame and trailAlpha
// are maths, and KickLayer is two Phaser Graphics drawing what they say. No dice,
// nothing the sim reads. The three-tick estimate is for pictures without flight data.
import type Phaser from 'phaser';
import type { BallFlightSnap, PlantedPlayer, PlayerSnap, Side, SimEvent, Snapshot } from '../core/snapshot';
import { flightLift } from '../core/ball';
import { TICK_MS, type Runner } from '../core/engine';
import { clamp, lerp } from '../core/vec';
import { flightPlayer } from './handling';
import { turfContact } from './kickMotion';
import { goalFrame, kickEnd, type KickEnd } from './kickEnd';
import { drawContact, drawHops, drawRuling } from './kickMarks';
import { reducedMotion, reducedMotionQuery } from './impact';
import { MID_X, outOfBounds, toFieldPt } from '../core/field';
import { LIFT_PX_PER_M, type BallView, type LiveView } from './liveView';
import { GROUNDED_LIFT } from './commentary';
import { RING_STYLES } from '../../art/match/kitClash';
import { drawRing } from './rings';
import { screenDensity } from '../../world/viewport';

/** The events a kick in general play starts with. */
export const KICK_STARTS: ReadonlySet<string> = new Set(['kick', 'kickoff', 'drop-out']);
/** What brings a kick down: a catch or a scoop, a regather, a spill, touch, dead, a try, the whistle. */
const KICK_ENDS: ReadonlySet<string> = new Set([
  'set-start', 'regather', 'drop', 'touch', 'dead-ball', 'on-full', '40-20', 'try', 'error', 'penalty', 'charge-down', 'tackle', 'intercept', 'half-time', 'full-time', 'golden-point',
]);
/** The kicks with a catch contest under them (§4.4: the bomb onto the fullback, the cross-field winger on winger). */
const CONTEST_KICKS: ReadonlySet<string> = new Set(['bomb', 'cross-field']);
/** The contest is shown from the top of the flight, between men this close (metres) to where it comes down. */
export const CONTEST_M = 9;
/** A grubber skids where its hops come down below this, metres. */
export const SKID_LIFT_M = 0.12;
/** A flight read off three ticks that comes down later than this (ticks) is not a kick's: none is that long. */
const MAX_FLIGHT_TICKS = 400;

/** Real ms the framing holds after the kick comes down, then the time it has to get back. */
export const KICK_HOLD_MS = 200;
export const KICK_RETURN_MS = 800;
/**
 * Ease rates (per second) for the zoom and the pan going out to a kick (95% in half a
 * second) and coming back (the zoom whole again, from 1 to 2, inside KICK_RETURN_MS).
 */
export const KICK_OUT_PER_S = 6;
export const KICK_BACK_PER_S = 8;
/** The pan's speed cap going out and back (world px per ms): too high to bind, so the ease alone sets the pace. Finite: a 0 ms frame times Infinity is NaN. */
export const KICK_PAN_MAX_PX_PER_MS = 1e6;
/** The trail fades over this long after the kick comes down (real ms); the winner's ring grows over the first part of it. */
export const TRAIL_FADE_MS = 900;
/** The chibi study clears the trail soon after the catch, so the receiver stays visible. */
export const CLEAR_TRAIL_FADE_MS = 160;
/** Screen px to leave between a study trail and the ball, and over which to taper its tail. */
const CLEAR_TRAIL_GAP_PX = 12;
const CLEAR_TRAIL_TAPER_PX = 40;
const CLEAR_TRAIL_MIN_SCALE = 0.12;
const WIN_POP_MS = 400;
/** Screen px kept clear: the scoreboard above, the ticker and the speed buttons below, the Stats panel on the right, the edges. */
export const FRAME_MARGIN = { top: 76, bottom: 120, left: 40, right: 160 } as const;
export interface FrameMargin { top: number; bottom: number; left: number; right: number }
/** Screen px the landing keeps inside that band when the rest cannot all be held: room for the men under it and their rings. */
export const LANDING_INSET = 40;

export interface BallPoint {
  /** Field metres along and across, and metres up. */
  x: number;
  y: number;
  lift: number;
  /** Painted hand position in world pixels during the last part of a high reception. */
  tip?: WorldPt;
}

/** Where a kick comes down and the top of its flight, read off its first ticks in the air. */
export interface KickFlight {
  landing: { x: number; y: number };
  apex: BallPoint;
  arrivesTick?: number;
}

export interface Contestant {
  side: Side;
  slot: number;
  who?: string;
}

/** One kick in general play, from the boot until it comes down. */
export interface Kick {
  /** The general play kick, restart, shot at goal or penalty for touch. */
  type: string;
  side: Side;
  slot: number;
  /** Where the kicker stood when he struck it, field metres. */
  strike: { x: number; y: number };
  strikeTick: number;
  strikeTip?: WorldPt;
  /** The ball each tick while it was free. */
  path: BallPoint[];
  /** Where it comes down and how high it goes. A grubber has hops instead. */
  flight: KickFlight | null;
  /** Where a grubber or a rebound hit the grass. */
  skids: (BallPoint & { tick?: number; strength?: number })[];
  /** The tick it came down (caught, landed, out, dead), or null while it is up. */
  downTick: number | null;
  /** A loose kick may still have hops to make before it stops or crosses the line. */
  reboundUntil?: number;
  /** Keep the low path separate so it can outlive the old aerial trail. */
  rebound?: { flight: BallFlightSnap; path: BallPoint[] };
  blocker?: PlantedPlayer;
  ending?: KickEnd;
  fielders?: readonly PlantedPlayer[];
  /** The two under a bomb or a cross-field kick as it comes down: the kicking side's man, then the receiver's. */
  contest: [Contestant, Contestant] | null;
  /** Who took the ball out of the contest, or null (a spill is nobody's). */
  winner: Contestant | null;
  /** Big Boot made the kick (the event names the trait): the trail is wider and in the trait colour (N15.4). The flight is already longer. */
  boot?: boolean;
}

/**
 * Where a kick comes down and how high it goes, from its first three ticks in the air.
 * The sim flies a kick at a steady pace over the ground on a parabola in time
 * (core/ball.ts `flightLift`), so three heights fix the curve and two places the pace:
 * it lands where the curve comes back to the ground. Null when the heights are not a
 * falling curve (a grubber's hops) or it would land absurdly late.
 */
export function predictFlight(path: readonly BallPoint[]): KickFlight | null {
  const [p0, p1, p2] = path;
  if (!p0 || !p1 || !p2) return null;
  // lift(t) = a·t² + b·t + c, t in ticks from p0.
  const a = (p2.lift - 2 * p1.lift + p0.lift) / 2;
  if (a > -1e-6) return null;
  const b = p1.lift - p0.lift - a;
  const c = p0.lift;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return null;
  const down = (-b - Math.sqrt(disc)) / (2 * a); // the later root (a < 0)
  if (!(down >= 2) || down > MAX_FLIGHT_TICKS) return null;
  const top = Math.max(0, -b / (2 * a));
  const vx = p1.x - p0.x;
  const vy = p1.y - p0.y;
  return {
    landing: { x: p0.x + vx * down, y: p0.y + vy * down },
    apex: { x: p0.x + vx * top, y: p0.y + vy * top, lift: a * top * top + b * top + c },
  };
}

/**
 * Whether this event is a kick taken on the full, by the receivers or a chaser: the holder's catch, on this
 * tick, of a ball that had not bounced. The view's own reading, for the sound of it; a scoop is not a catch.
 */
export function kickCaught(e: Pick<SimEvent, 'kind'>, s: Snapshot): boolean {
  const by = s.ball.holder;
  if ((e.kind !== 'set-start' && e.kind !== 'regather') || !by) return false;
  return s.players.some((p) => p.side === by.side && p.slot === by.slot && p.aerialCatchTick === s.tick);
}

/** The nearest man of each side to the ball's spot, within CONTEST_M; null unless both are there. */
export function contestants(s: Snapshot, at: { x: number; y: number }, kicking: Side): [Contestant, Contestant] | null {
  const nearest = (side: Side): Contestant | null => {
    let best: Contestant | null = null;
    let bd = CONTEST_M;
    for (const p of s.players) {
      if (p.side !== side || p.binned) continue;
      const d = Math.hypot(p.x - at.x, p.y - at.y);
      if (d < bd) {
        bd = d;
        best = { side: p.side, slot: p.slot };
      }
    }
    return best;
  };
  const a = nearest(kicking);
  const r = nearest(kicking === 'home' ? 'away' : 'home');
  return a && r ? [a, r] : null;
}

/**
 * Follows the kicks in a match: an event starts one (KICK_STARTS) or brings it
 * down (KICK_ENDS); each tick's ball draws its path, reads where it will land,
 * sees it held, landed or lying on the ground (down), marks a grubber's skids and
 * finds the two under a contest kick. Give it every event and every tick
 * in order; ticks only go forward (a replay that goes back wants its own watch).
 */
export class KickWatch {
  kick: Kick | null = null;
  drop: PlayerSnap | undefined;

  private groundAt = -2;
  private prevLift = 0;
  private launch: BallFlightSnap | undefined;
  private hops: BallFlightSnap | undefined;

  /** Give the three-tick drop and the rising boot time to read on live playback. */
  slowDrop(tick: number, runner: Pick<Runner, 'speed' | 'slowFromStep'>): void {
    if (this.drop?.kick?.startedTick === tick && runner.speed >= 1 && !reducedMotion()) {
      runner.slowFromStep(650, .45 / runner.speed);
    }
  }

  /** Silent seeks rebuild an active kick, without reviving one from an earlier set. */
  observe(prev: Snapshot, cur: Snapshot, view: LiveView, seeking: boolean): void {
    if (cur.phase?.kind === 'half-time' || cur.phase?.kind === 'full-time') {
      this.clear();
      return;
    }
    if (prev.tick === 0) this.clear();
    const holder = cur.ball.holder;
    this.drop = holder && cur.phase?.kind === 'play' ? cur.players.find(p => p.side === holder.side && p.slot === holder.slot
      && p.kick?.kind === 'drop' && !p.goalKick && cur.tick < p.kick.strikeTick) : undefined;
    for (const e of cur.events) this.event(e, cur);
    // Shots at goal and penalties for touch have no ordinary kick event.
    // The actual launch is enough to draw a trail, with no target or verdict.
    const f = cur.ball.flight;
    if (f?.kick && f.startedTick === cur.tick && this.kick?.strikeTick !== cur.tick) {
      const p = cur.players.find(p => p.kick?.strikeTick === f.startedTick && !p.binned && !p.absent);
      if (p) {
        const type = cur.events.some(e => e.kind === 'drop-goal' && e.tick === cur.tick) ? 'field-goal'
          : p.kick?.kind === 'drop' ? 'goal' : 'penalty-touch';
        this.start(cur, cur.tick, p.side, p.slot, type, false);
      }
    }
    if (!this.kick) return;
    const end = this.kick.reboundUntil ?? this.kick.downTick;
    if (seeking && end !== null && cur.tick > end) {
      this.clear();
      return;
    }
    if (this.kick.downTick === null || this.kick.downTick === cur.tick || this.hops) {
      this.tick(cur, view.kickPoint(cur, prev));
    }
  }

  /** An event on the tick `snap` shows. */
  event(e: SimEvent, snap: Snapshot): void {
    if (KICK_STARTS.has(e.kind) && e.side && e.slot !== undefined) {
      const boot = typeof e.trait === 'string' && (e.trait === 'Big Boot' || e.trait.startsWith('Big Boot '));
      this.start(snap, e.tick, e.side, e.slot, e.kind === 'kick' ? e.detail ?? 'long' : e.kind, boot);
      return;
    }
    // A charge-down never leaves on the intended arc. It starts directly
    // with a backward bounce. The event names the defender, not the kicker.
    const f = snap.ball.flight;
    if (e.kind === 'charge-down' && e.tick === snap.tick && f?.rebound && f.startedTick === e.tick) {
      const defender = snap.players.find(p => p.side === e.side && p.slot === e.slot && !p.binned && !p.absent);
      const kicker = snap.players.find(p => p.side !== e.side && p.kick?.strikeTick === e.tick && !p.binned && !p.absent);
      if (!kicker) return;
      const kick = this.start(snap, e.tick, kicker.side, kicker.slot, e.kind, false);
      if (defender?.who) {
        const { x, y, who, side, slot } = defender;
        kick.blocker = { x, y, who, side, slot };
      }
      kick.strike = f.from;
      kick.downTick = e.tick;
      this.rebound(kick, f);
      return;
    }
    const k = this.kick;
    if (!k || k.downTick !== null || !KICK_ENDS.has(e.kind)) return;
    k.downTick = e.tick;
    // Out of the contest: the man who took it won it; a spill is nobody's.
    if (k.contest && (e.kind === 'set-start' || e.kind === 'regather')) k.winner = this.winner(snap);
  }

  private start(snap: Snapshot, strikeTick: number, side: Side, slot: number, type: string, boot: boolean): Kick {
    const f = snap.ball.flight;
    this.launch = f?.via === 'kick' && f.startedTick === strikeTick ? f : undefined;
    this.hops = this.launch?.grubber ? this.launch : undefined;
    const p = this.launch?.from ?? snap.players.find(q => q.side === side && q.slot === slot) ?? snap.ball;
    this.kick = {
      type, side, slot, strikeTick, boot, strike: { x: p.x, y: p.y },
      path: [], flight: null, skids: [], downTick: null, contest: null, winner: null,
    };
    if (this.launch?.kick) {
      const { from, to, fromLift, kick: { peak } } = this.launch;
      const u = peak > 0 ? Math.max(0, .5 - fromLift / (8 * peak)) : 0;
      this.kick.flight = { landing: to, arrivesTick: this.launch.arrivesTick, apex: { ...lerp(from, to, u), lift: flightLift(fromLift, peak, u) } };
    }
    this.groundAt = -2;
    this.prevLift = snap.ball.lift;
    return this.kick;
  }

  private rebound(k: Kick, flight: BallFlightSnap): void {
    this.hops = flight;
    k.reboundUntil = flight.arrivesTick;
    k.rebound = { flight, path: [] };
  }

  private winner(s: Snapshot): Contestant | null {
    const h = s.ball.holder;
    if (!h || !this.launch) return h;
    const p = s.players.find(p => p.side === h.side && p.slot === h.slot && !p.binned && p.aerialCatchTick === s.tick);
    return p?.who ? { ...h, who: p.who } : null;
  }

  /** Each tick's snapshot, after its events. */
  tick(s: Snapshot, tip?: WorldPt): void {
    const k = this.kick;
    if (!k || s.tick < k.strikeTick) return;
    if (s.tick === k.strikeTick) {
      if (tip) k.strikeTip = tip;
      k.rebound?.path.push({ ...k.strike, lift: 0, ...(tip ? { tip } : {}) });
      return;
    }
    const b = s.ball;
    const incoming = this.hops ?? this.launch;
    if (incoming?.arrivesTick === s.tick) {
      const ending = kickEnd(s, incoming);
      if (ending) {
        k.ending = ending;
        k.downTick ??= s.tick;
        if (!k.rebound) k.path.push({ ...incoming.to, lift: 0 });
      }
    }
    // The award can replace the flight on its final tick. Keep that last contact,
    // and continue marking a free bounce after the aerial trail starts fading.
    if (this.hops) {
      const hit = turfContact(this.hops, s.tick);
      if (hit) k.skids.push({ ...hit, lift: 0 });
      if (s.tick >= this.hops.arrivesTick) this.hops = undefined;
    }
    if (b.flight?.rebound && b.flight.startedTick === s.tick && this.launch?.arrivesTick === s.tick) {
      this.rebound(k, b.flight);
      if (!this.launch.grubber && !s.events.some(e => e.kind === 'drop')) {
        k.skids.push({ ...b.flight.from, lift: 0, tick: s.tick, strength: 1 });
      }
    }
    const point = { x: b.x, y: b.y, lift: b.lift, ...(tip ? { tip } : {}) };
    if (k.rebound && s.tick <= k.rebound.flight.arrivesTick) {
      const f = k.rebound.flight;
      if (s.tick === f.arrivesTick) k.rebound.path.push({ ...f.to, lift: 0 });
      else if (b.flight?.startedTick === f.startedTick && b.flight.rebound) k.rebound.path.push(point);
    }
    if (k.downTick !== null) {
      // Events run first. Include the winner's hands or the point of the spill on that last tick.
      if (tip && k.downTick === s.tick) k.path.push(point);
      return;
    }
    if (b.holder !== null) {
      // Taken without a word (grounded in-goal, say): whoever has it won the contest.
      k.downTick = s.tick;
      if (k.contest) k.winner = this.winner(s);
      if (tip) k.path.push(point);
      return;
    }
    k.path.push(point);
    if (this.launch) {
      // A nearby runner is not necessarily one of the two who jumped. A lone
      // take, an abandoned jump or an interchange must not inherit the rings.
      const cue = s.highCatch ?? s.bombContest;
      if (s.tick < this.launch.arrivesTick) {
        const reaching = cue && cue.arrivesTick === this.launch.arrivesTick && cue.releasedTick === undefined
          && cue.players.every(ref => flightPlayer(s, ref));
        if (reaching) k.fielders = cue.players;
        else delete k.fielders;
        k.contest = reaching && cue.players.length === 2
          ? [cue.players[0], cue.players[1]] : null;
      } else k.downTick = s.tick;
      return;
    }
    if (k.path.length === 3 && k.type !== 'grubber') k.flight = predictFlight(k.path);
    if (k.type === 'grubber' && b.lift < SKID_LIFT_M && this.prevLift >= SKID_LIFT_M) k.skids.push({ x: b.x, y: b.y, lift: 0 });
    if (CONTEST_KICKS.has(k.type) && b.lift < this.prevLift) k.contest = contestants(s, k.flight?.landing ?? b, k.side);
    this.prevLift = b.lift;
    if (b.lift < GROUNDED_LIFT) {
      // A kick whose flight is read has landed the first tick it touches the ground (the
      // bounce); anything else is down once it lies there two ticks running (a grubber's hops
      // touch it a tick at a time).
      if (k.flight || this.groundAt === s.tick - 1) k.downTick = s.tick;
      this.groundAt = s.tick;
    }
  }

  /** Forget the kick (a skipped or resumed stretch). */
  clear(): void {
    this.kick = null;
    this.drop = undefined;
    this.launch = this.hops = undefined;
  }
}

/** A point on screen to frame, world px. */
export interface WorldPt {
  x: number;
  y: number;
}

/** Where the camera centres and at what zoom. */
export interface Frame {
  cx: number;
  cy: number;
  zoom: number;
}

/**
 * Which frame the camera takes (N15.6, note 10). A replay frames the ball.
 * A kick's own framing is skipped once the player has pinched or wheeled
 * (`handHeld`): otherwise the kick pans away from the ball he zoomed onto.
 */
export function cameraFrame(replay: Frame | null, kick: Frame | null, handHeld: boolean): Frame | null {
  if (replay) return replay;
  return handHeld ? null : kick;
}

/** On a short screen a tall bomb can leave even the widest frame. Only move
 * the centre far enough to keep the actual ball clear of the match controls.
 * The normal framing takes over again on the way down. */
export function keepBallInFrame(centre: WorldPt, ball: WorldPt, view: { width: number; height: number }, zoom: number, margin: FrameMargin, density = screenDensity()): WorldPt {
  const fit = (c: number, p: number, size: number, start: number, end: number) => {
    const lo = (start + 10) * density;
    const hi = size - (end + 10) * density;
    if (hi <= lo) return c;
    const screen = (p - c) * zoom + size / 2;
    return c + (screen - Math.min(hi, Math.max(lo, screen))) / zoom;
  };
  return {
    x: fit(centre.x, ball.x, view.width, margin.left, margin.right),
    y: fit(centre.y, ball.y, view.height, margin.top, margin.bottom),
  };
}

/**
 * The framing that holds the points: the widest whole-number zoom from `base` down
 * (never under ×1 in CSS terms, where a player is still 20 px tall) at which their box
 * fits inside the view less its margins, centred in the band the overlay leaves clear.
 * Whole numbers of canvas px keep the pixel art crisp (world/viewport.ts). The points
 * come in order of need: when they cannot all fit even at ×1, the first stays inside
 * the band (and LANDING_INSET in from its edges), then each next one as far as it still can.
 * `view` and the zooms are in canvas px, which are `density` to a CSS px (#627); the
 * margins (the overlay's, unless a caller has its own) are CSS px, so they are scaled by it.
 */
export function kickFrame(points: readonly WorldPt[], view: { width: number; height: number }, base: number, density = screenDensity(), margin: FrameMargin = FRAME_MARGIN): Frame {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const y0 = Math.min(...ys);
  const y1 = Math.max(...ys);
  const availW = Math.max(1, view.width - (margin.left + margin.right) * density);
  const availH = Math.max(1, view.height - (margin.top + margin.bottom) * density);
  const widest = Math.max(1, Math.round(density));
  let zoom = Math.max(widest, Math.round(base));
  while (zoom > widest && ((x1 - x0) * zoom > availW || (y1 - y0) * zoom > availH)) zoom -= 1;
  // The band's middle, in world px: the box's middle, kept where it holds each point in turn.
  const hw = availW / 2 / zoom;
  const hh = availH / 2 / zoom;
  const inset = { x: Math.min(LANDING_INSET * density, availW / 4) / zoom, y: Math.min(LANDING_INSET * density, availH / 4) / zoom };
  let lo = { x: -Infinity, y: -Infinity };
  let hi = { x: Infinity, y: Infinity };
  for (const [i, p] of points.entries()) {
    const w = i === 0 ? hw - inset.x : hw;
    const h = i === 0 ? hh - inset.y : hh;
    const nlo = { x: Math.max(lo.x, p.x - w), y: Math.max(lo.y, p.y - h) };
    const nhi = { x: Math.min(hi.x, p.x + w), y: Math.min(hi.y, p.y + h) };
    if (nlo.x <= nhi.x) (lo.x = nlo.x), (hi.x = nhi.x);
    if (nlo.y <= nhi.y) (lo.y = nlo.y), (hi.y = nhi.y);
  }
  const bx = Math.min(hi.x, Math.max(lo.x, (x0 + x1) / 2));
  const by = Math.min(hi.y, Math.max(lo.y, (y0 + y1) / 2));
  // The band sits off the screen's middle: the scoreboard above is shorter than the ticker
  // and buttons below, and the Stats panel wider than the left edge's margin.
  const shiftX = ((margin.left - margin.right) * density) / 2;
  const shiftY = ((margin.top - margin.bottom) * density) / 2;
  return { cx: bx - shiftX / zoom, cy: by - shiftY / zoom, zoom };
}

/** Room for the backswing, support foot and the first few metres off the boot. */
function dropFrame(feet: WorldPt): WorldPt[] {
  return [{ x: feet.x, y: feet.y - 22 }, { x: feet.x - 42, y: feet.y - 52 }, { x: feet.x + 42, y: feet.y + 8 }];
}

/**
 * The points a kick's framing holds, in order of need: where it comes down (the ball
 * on the ground until that is known), the kicker where he struck it, and the ball at
 * the top of its flight (or where it is now).
 */
export function kickPoints(k: Kick, toWorld: (fx: number, fy: number) => WorldPt, reduced = false): WorldPt[] {
  const ground = (p: { x: number; y: number }): WorldPt => {
    const f = toFieldPt(p);
    return toWorld(f.fx, f.fy);
  };
  const air = (p: BallPoint): WorldPt => {
    const g = ground(p);
    return { x: g.x, y: g.y - p.lift * LIFT_PX_PER_M };
  };
  const strike = ground(k.strike);
  if (k.rebound) {
    const { from, to } = k.rebound.flight;
    const feet = ground(from);
    const points = [ground(to), feet, { x: feet.x, y: feet.y - 50 }];
    if (k.blocker) points.push(ground(k.blocker));
    if (reduced && k.flight) points.push(strike, air(k.flight.apex));
    return points;
  }
  if (k.flight) {
    const { landing, apex, arrivesTick } = k.flight;
    const at = ground(landing);
    if (k.type === 'goal' || k.type === 'field-goal') {
      const posts = goalFrame(landing.x > MID_X, ground);
      if (k.type === 'goal' || reduced || !arrivesTick) return [...posts, at, strike, air(apex)];
      // Follow the oval out of the pocket. Settle on the bar before it crosses,
      // keeping the real landing (including a wide miss) in the shot.
      const age = k.path.length;
      const u = clamp((age - 3) / Math.max(1, .7 * (arrivesTick - k.strikeTick) - 3), 0, 1);
      const pan = u * u * (3 - 2 * u);
      const ball = k.path[age - 1];
      const focus = dropFrame(strike).map((p, i) => lerp(p, posts[i]!, pan));
      return [...focus, lerp(strike, at, pan), ball ? air(ball) : strike];
    }
    // Ease the boot out of the shot on the descent so the corner and the
    // reaching hands fill it by the plant. Keep the wide shot in Reduce Motion.
    if (!reduced && arrivesTick !== undefined) {
      const u = clamp((k.path.length / (arrivesTick - k.strikeTick) - .6) / .32, 0, 1);
      if (u > 0) {
        const high = { x: at.x, y: at.y - 55 };
        const points = [at, lerp(strike, at, u), lerp(air(apex), high, u)];
        for (const p of k.fielders ?? []) {
          const feet = ground(p);
          points.push(feet, { x: feet.x, y: feet.y - 48 });
        }
        return points;
      }
    }
    return [at, strike, air(apex)];
  }
  const b = k.path[k.path.length - 1];
  return b ? [ground(b), strike, air(b)] : [strike];
}

/** The trail's alpha: full while the kick is up, fading over TRAIL_FADE_MS once it is down, then gone. */
export function trailAlpha(msSinceDown: number | null, clearKickTrail = false): number {
  if (msSinceDown === null) return 1;
  return Math.max(0, 1 - msSinceDown / (clearKickTrail ? CLEAR_TRAIL_FADE_MS : TRAIL_FADE_MS));
}

/** Trim a screen-sized gap from a polyline's final point, preserving its earlier path. */
export function trimTrailEnd(points: readonly WorldPt[], distance: number): WorldPt[] {
  if (points.length < 2 || !(distance > 0)) return [...points];
  const result = [...points];
  let remaining = distance;
  while (result.length > 1) {
    const end = result[result.length - 1]!;
    const prev = result[result.length - 2]!;
    const segment = Math.hypot(end.x - prev.x, end.y - prev.y);
    if (segment <= remaining) {
      remaining -= segment;
      result.pop();
      continue;
    }
    const keep = (segment - remaining) / segment;
    result[result.length - 1] = { x: prev.x + (end.x - prev.x) * keep, y: prev.y + (end.y - prev.y) * keep };
    return result;
  }
  return result;
}

/** Width and alpha multiplier by screen px from the study trail's tapered tip. */
export function clearTrailTailScale(distanceToTipPx: number): number {
  const t = Math.max(0, Math.min(1, distanceToTipPx / CLEAR_TRAIL_TAPER_PX));
  return CLEAR_TRAIL_MIN_SCALE + (1 - CLEAR_TRAIL_MIN_SCALE) * t;
}

/** Whether a kick still holds the framing: up, or down less than KICK_HOLD_MS ago. */
export function framingHeld(msSinceDown: number | null): boolean {
  return msSinceDown === null || msSinceDown < KICK_HOLD_MS;
}

const TRAIL_COLOR = 0xffffff;
const TRAIL_SHADE = 0x1b2a12;
/** Big Boot's trail: wider, and in the trait colour (popups.ts TRAIT_COLOR), so his kick reads as his (N15.4). */
export const BOOT_TRAIL_COLOR = 0xd9a5ff;
const PLAIN_WIDTHS: readonly [number, number] = [5, 3];
const BOOT_WIDTHS: readonly [number, number] = [9, 5];

/** The trail's two widths (shade, then the line) and the line's colour. Wider and in the trait colour when Big Boot struck it. */
export function trailStyle(boot: boolean): { widths: readonly [number, number]; color: number } {
  return boot ? { widths: BOOT_WIDTHS, color: BOOT_TRAIL_COLOR } : { widths: PLAIN_WIDTHS, color: TRAIL_COLOR };
}
const SKID_COLOR = 0xd9c9a3;
const MARK_COLOR = 0xffffff;
/** The contest's rings and the landing mark, world px: the carrier's ring is 22 × 11 (MatchScene). */
const RING_W = 22;
const RING_H = 11;

interface KickFade {
  sinceDown: number | null;
  sinceLastHop: number | null;
}

/**
 * Draws the trail (in the air, over the players), and on the ground under them where
 * the kick comes down, a grubber's skids and the contest's rings; keeps the time since
 * the kick came down (real ms) for the fade and the framing.
 */
export class KickLayer {
  private readonly air: Phaser.GameObjects.Graphics;
  private readonly ground: Phaser.GameObjects.Graphics;
  // A replay borrows the same two graphics. Its own kicks must never reset
  // the live fade, even when the clip contains the very same play.
  private readonly fades = new WeakMap<Kick, KickFade>();
  private readonly motion = reducedMotionQuery();
  private drawn: KickFade | null = null;

  constructor(
    scene: Phaser.Scene,
    depths: { air: number; ground: number },
    /** The sides' colours (the carrier ring's): the contest's rings wear them. */
    private readonly colors: () => Readonly<Record<Side, number>>,
  ) {
    this.air = scene.add.graphics().setDepth(depths.air);
    this.ground = scene.add.graphics().setDepth(depths.ground);
  }

  /** Real ms since the kick on screen came down (null while it is up or none is). */
  get msSinceDown(): number | null {
    return this.drawn?.sinceDown ?? null;
  }

  /** Whether a kick is on screen (up, or its trail still fading). */
  get active(): boolean {
    return this.drawn !== null && trailAlpha(this.drawn.sinceLastHop) > 0;
  }

  framing(k: Kick | null, toWorld: (fx: number, fy: number) => WorldPt, view: { width: number; height: number }, base: number, margin: FrameMargin = FRAME_MARGIN, drop?: PlayerSnap): Frame | null {
    const reduced = this.motion?.matches;
    if (drop && !reduced) {
      const f = toFieldPt(drop);
      return kickFrame(dropFrame(toWorld(f.fx, f.fy)), view, base + 2, screenDensity(), margin);
    }
    // Framing runs before the layer paints the first live frame after a replay.
    if (!k || !framingHeld(this.fades.get(k)?.sinceLastHop ?? null)) return null;
    const zoom = k.type === 'field-goal' && !reduced ? base + 2 : base;
    return kickFrame(kickPoints(k, toWorld, reduced), view, zoom, screenDensity(), margin);
  }

  /** The lab, a watched game and its replays all follow the painted feet.
   * A replacement in the same slot never inherits somebody else's ring. */
  draw(k: Kick | null, deltaMs: number, zoom: number, scene: {
    fieldToWorld(fx: number, fy: number): WorldPt;
    players: Record<Side, readonly { sprite: WorldPt; groundY?: number }[]>;
    ball: BallView & { sprite?: WorldPt & { visible: boolean } };
  }, view: LiveView, shown: Snapshot): void {
    const ball = scene.ball.sprite;
    const free = !shown.ball.holder || view.drawnTick < shown.tick;
    const tip = view.kickTip ?? (k && free && ball?.visible ? { x: ball.x, y: ball.y, tick: shown.tick } : undefined);
    this.update(k, deltaMs, zoom, (fx, fy) => scene.fieldToWorld(fx, fy), (side, slot, who) => {
      if (who && !shown.players.some(p => p.side === side && p.slot === slot && p.who === who && !p.binned && !p.absent)) return null;
      const actor = scene.players[side][slot];
      return actor ? { x: actor.sprite.x, y: actor.groundY ?? actor.sprite.y } : null;
    }, tip, view.largePlayers, view.drawnTick);
  }

  /** Call every frame with the kick being watched, the real delta and the camera's zoom. */
  update(
    k: Kick | null,
    deltaMs: number,
    zoom: number,
    toWorld: (fx: number, fy: number) => WorldPt,
    feet: (side: Side, slot: number, who?: string) => WorldPt | null,
    drawnTip?: WorldPt & { tick: number },
    clearKickTrail = false,
    drawnTick = Infinity,
  ): void {
    const g = this.air;
    const under = this.ground;
    g.clear();
    under.clear();
    if (!k) { this.drawn = null; return; }
    let fade = this.fades.get(k);
    if (!fade) {
      // Seeking into a bounce should not restore a full airborne trail
      // through the players. After that first picture the fade is real time.
      const age = k.rebound && !deltaMs && Number.isFinite(drawnTick) ? drawnTick - k.rebound.flight.startedTick : 0;
      fade = { sinceDown: age > 0 ? age * TICK_MS : null, sinceLastHop: null };
      this.fades.set(k, fade);
    } else if (this.drawn !== fade) {
      // The last replay frame consumed this delta before returning to live.
      deltaMs = 0;
    }
    this.drawn = fade;
    const down = k.downTick !== null && drawnTick >= k.downTick;
    if (down) fade.sinceDown = (fade.sinceDown ?? 0) + deltaMs;
    // The aerial trail fades from first contact. Keep the low marks long enough
    // to see a 40/20 cross the line even in slow motion.
    if (down && drawnTick >= (k.reboundUntil ?? 0)) fade.sinceLastHop = (fade.sinceLastHop ?? 0) + deltaMs;
    const groundA = trailAlpha(fade.sinceLastHop);
    const a = trailAlpha(fade.sinceDown);
    const trailA = trailAlpha(fade.sinceDown, clearKickTrail);
    if (groundA <= 0) return;
    const px = 1 / zoom;
    const ground = (p: WorldPt): WorldPt => {
      const f = toFieldPt(p);
      return toWorld(f.fx, f.fy);
    };
    const at = (p: BallPoint): WorldPt => {
      const w = ground(p);
      return { x: w.x, y: w.y - p.lift * LIFT_PX_PER_M };
    };
    // The trail: from the boot to the ball, older stretches fainter, over a dark edge so it reads on the grass.
    let pts = [k.strikeTip ?? at({ ...k.strike, lift: 0.4 }), ...k.path.map(p => p.tip ?? at(p))];
    if (drawnTip && (k.downTick === null || k.downTick === drawnTip.tick) && (!k.ending || drawnTick < k.ending.tick)) pts[pts.length - 1] = drawnTip;
    pts = trimTrailEnd(pts, (clearKickTrail ? CLEAR_TRAIL_GAP_PX : 6) * px);
    if (trailA > 0) {
      const style = trailStyle(k.boot === true);
      for (const [width, color, strength] of [[style.widths[0], TRAIL_SHADE, 0.3], [style.widths[1], style.color, 1]] as const) {
        for (let i = 1; i < pts.length; i++) {
          const p = pts[i - 1]!;
          const q = pts[i]!;
          const taper = clearKickTrail
            ? clearTrailTailScale(Math.hypot(q.x - pts[pts.length - 1]!.x, q.y - pts[pts.length - 1]!.y) * zoom)
            : 1;
          g.lineStyle(width * px * taper, color, strength * trailA * (0.25 + 0.65 * (i / pts.length)) * taper);
          g.lineBetween(p.x, p.y, q.x, q.y);
        }
      }
    }
    // Where it comes down, marked on the ground while it is up: a ring the carrier's size and a spot.
    if (k.flight && !down && k.type !== 'goal' && k.type !== 'field-goal' && k.type !== 'penalty-touch' && !outOfBounds(k.flight.landing)) {
      const m = at({ ...k.flight.landing, lift: 0 });
      under.fillStyle(MARK_COLOR, 0.15).fillEllipse(m.x, m.y, RING_W, RING_H);
      under.lineStyle(1.5, MARK_COLOR, 0.8).strokeEllipse(m.x, m.y, RING_W, RING_H);
      under.fillStyle(MARK_COLOR, 0.8).fillEllipse(m.x, m.y, 4, 2);
    }
    // A grubber's skids: a puff where each hop came down.
    for (const s of k.skids) {
      if (s.tick !== undefined && drawnTick < s.tick) continue;
      const w = at(s);
      const strength = s.strength ?? 1;
      under.fillStyle(SKID_COLOR, 0.7 * groundA).fillEllipse(w.x, w.y, 5 + 6 * strength, 2 + 3 * strength);
    }
    if (k.rebound && drawnTick >= k.rebound.flight.startedTick) {
      const { flight, path } = k.rebound;
      const rolling = drawnTick < flight.arrivesTick;
      const trail = path.map(p => p.tip ?? at(p));
      if (rolling && drawnTip && trail.length) trail[trail.length - 1] = drawnTip;
      drawHops(g, rolling ? trimTrailEnd(trail, 6 * px) : trail, px, groundA);
      const blocker = k.blocker;
      if (blocker && rolling) {
        const f = feet(blocker.side, blocker.slot, blocker.who);
        if (f) {
          drawRing(under, f.x, f.y, RING_W + 6, RING_H + 3, RING_STYLES[blocker.side], { color: 0xffde68, width: 2, alpha: .95 });
          const strength = clamp(1 - (drawnTick - flight.startedTick) / 8, 0, 1);
          if (strength > 0) drawContact(g, { x: f.x, y: f.y - 20 }, f.x > ground(k.strike).x ? -1 : 1, px, strength);
        }
      } else if (flight.spill && path[0]?.tip && rolling) {
        const strength = clamp(1 - (drawnTick - flight.startedTick) / 7, 0, 1);
        const side = path[0].tip.x > ground(flight.spill).x ? 1 : -1;
        if (strength > 0) drawContact(g, path[0].tip, side, px, strength);
      }
    }
    if (k.ending && drawnTick >= k.ending.tick) {
      drawRuling(g, k.ending, k.flight?.landing ?? k.strike, ground, px, groundA);
    }
    // The contest under a bomb: a ring under each of the two in his side's colours, solid
    // for home and dashed for away (#371); once one has it his ring goes white and grows,
    // and the other's fades.
    if (k.contest && a > 0) {
      const won = (c: Contestant): boolean => down && k.winner !== null && k.winner.side === c.side && k.winner.slot === c.slot;
      for (const c of k.contest) {
        if (won(c)) continue;
        const f = feet(c.side, c.slot, c.who);
        if (!f) continue;
        const fade = down ? a * a : 1;
        drawRing(under, f.x, f.y, RING_W, RING_H, RING_STYLES[c.side], { color: this.colors()[c.side], width: 2, alpha: 0.95 * fade, fillAlpha: 0.22 * fade });
      }
      const w = down && k.winner ? feet(k.winner.side, k.winner.slot, k.winner.who) : null;
      if (w) {
        const grow = this.motion?.matches ? .5 : Math.min(1, (fade.sinceDown ?? 0) / WIN_POP_MS);
        drawRing(under, w.x, w.y, RING_W * (1 + 0.6 * grow), RING_H * (1 + 0.6 * grow), RING_STYLES[k.winner!.side], { color: 0xffffff, width: 2.5, alpha: a });
      }
    }
  }

  destroy(): void {
    this.air.destroy();
    this.ground.destroy();
  }
}
