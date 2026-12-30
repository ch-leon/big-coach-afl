// src/match/aussie/view/stage.ts — where the 24 men, the five umpires and the ball are in the picture.
// Between the snapshot and the sprites: the grass under each man, how high he is off it and which painted
// picture he shows (anim.ts chooses it), and the ball (stage-ball.ts), which is in somebody's hands while
// he has it and a sprite of its own the rest of the time. Pure and Phaser-free. World px, unsnapped.
//
// Everything is kept by the tick: `see` takes each snapshot once, `update` only reads between two of
// them. Hang `see` on the runner's `onStep` and a seek, a pause, ×4 and slow motion all show the same
// frame for the same moment. Without the hook `update` keeps up by itself, and after a seek starts
// again from the snapshot: the same acts, but a stride may land on the other foot.
import { TICK_S } from '../../core/engine';
import { lerp } from '../../core/vec';
import { CENTRE } from '../ground';
import type { AussieEvent, AussieSnapshot, ManView } from '../snapshot';
import { pickAnim, pictureOf } from './anim';
import { airReel } from './anim-air';
import { landsAt } from './anim-cues';
import { follow, newTrack, readsOf, settle, type AnimContext, type AnimPick, type Track } from './anim-track';
import { FRAMES, LIFT, type FootAnim, type FootPicture } from './art/footballer/picture';
import { UMPIRES, type AnchorsOf, type Puff, type Spot, type StageApi, type StageBall, type StageBody } from './contracts';
import { LIFT_PX, toWorld } from './project';
import { BallPath } from './stage-ball';
import { place } from './stage-place';
import { clamp01, mix, roughAnchors, spotAt, type State } from './stage-state';
import { newUmpires, pickUmpire, stepUmpires } from './stage-umpires';

export { roughAnchors, softLift } from './stage-state';

/** Longest gap in the ticks that is still played through rather than started again. */
const GAP = 12;
/** Ticks a puff of dust hangs about. */
export const PUFF_TICKS = 14;
/** Half as wide and half as deep as the shadow under him is, lying down and standing up, world px. */
const SPREAD = { flat: 15, stand: 8.5, deepFlat: 5, deep: 4 } as const;

export class Stage implements StageApi {
  readonly bodies: StageBody[];
  readonly ball: StageBall = {
    x: 0, ground: 0, height: 0, angle: 0, turn: 0, visible: true, by: -1, depth: 0, shadow: { x: 0, y: 0, rx: 4, ry: 2, alpha: 1 },
  };
  puffs: readonly Puff[] = [];
  cutAt = -Infinity;
  private a: State;
  private b: State;
  private readonly path: BallPath;
  /** Ticks' worth of time since full time: nothing moves in the match any more, but the party goes on. */
  private after = 0;

  /** For the match `s` is from, at whatever tick. `calm`: nobody hops about once it is over. */
  constructor(s: AussieSnapshot, anchors: AnchorsOf = roughAnchors, private readonly calm = false) {
    this.path = new BallPath(anchors, {
      picture: (st, id, time) => {
        const m = st.snap.men[id]!;
        const pick = pickAnim(m, st.men[id]!, this.context(st, time));
        return { p: pictureOf(m, pick, st.men[id]!.facing, time), pick };
      },
      umpire: (st, next, i, alpha, time) => {
        const u = st.umps[i]!;
        const { id } = UMPIRES[i]!;
        const at = next !== st ? lerp(u.at, next.umps[i]!.at, alpha) : u.at;
        return { at, id, p: pictureOf({ id, tired: 0 }, this.umpirePick(st, next, i, alpha, time), u.facing, time) };
      },
    });
    this.a = this.b = this.cold(s);
    const blank = (id: number): StageBody => ({
      id, x: 0, ground: 0, up: 0, facing: { view: 'front', left: false }, picture: { anim: 'idle', frame: 0, view: 'front', left: false, ball: false, tired: 0 },
      depth: 0, shadow: { x: 0, y: 0, rx: 8, ry: 4, alpha: 1 }, on: true,
    });
    this.bodies = [...s.men.map((m) => blank(m.id)), ...UMPIRES.map((u) => blank(u.id))];
    this.show(s.tick, 1);
  }

  /** The tick last seen. */
  get tick(): number {
    return this.b.snap.tick;
  }
  /** Where to look for the ball on the last tick seen: the ball itself, or the chest of whoever has it, so a camera does not follow every pump of his arm. */
  get lastBall(): Readonly<Spot> {
    const { snap, leg, men, ball } = this.b;
    const keeper = BallPath.keeper(this.b);
    if (keeper >= 0) return spotAt(keeper ? this.b.umps[keeper]!.at : CENTRE, 1.2);
    if (snap.ball.kind !== 'held' || (leg.kind === 'over' && this.tick < leg.at + leg.ticks)) return ball;
    return spotAt(men[snap.ball.by]!.at, 1.2);
  }

  /** How much of the ball is out of sight behind somebody, 0 to 1: the scene shows a line round it through him. */
  get veil(): number {
    return this.path.veil;
  }

  /** Take the next tick's snapshot: once each, in order. Out of order it starts again from this one. */
  see(s: AussieSnapshot, _history: readonly AussieEvent[] = []): void {
    const { tick } = this.b.snap;
    if (s.tick === tick) return;
    this.after = 0;
    this.a = this.b;
    if (s.tick > tick && s.tick - tick <= GAP) this.b = this.next(this.b, s);
    else {
      this.cutAt = s.tick;
      this.a = this.b = this.cold(s);
    }
  }

  update(prev: AussieSnapshot, cur: AussieSnapshot, alpha: number, dt = 0, history: readonly AussieEvent[] = []): void {
    if (this.tick !== cur.tick) {
      this.see(prev, history);
      this.see(cur, history);
    }
    if (cur.finished && !this.calm) this.after += Math.max(0, dt) / TICK_S;
    // What is going on is the earlier snapshot's until the later one's tick arrives, so a flight is seen to its end.
    if (alpha >= 1 || cur.finished || this.a === this.b) this.show(cur.tick + (cur.finished ? this.after : 0), 1);
    else this.show(prev.tick + (cur.tick - prev.tick) * Math.max(0, alpha), Math.max(0, alpha));
  }

  // ── A tick at a time ───────────────────────────────────────────────────────

  private cold(s: AussieSnapshot): State {
    const reads = readsOf(s);
    const at = spotAt(reads.ball, s.ball.kind === 'held' ? 1.2 : 0);
    const st: State = {
      snap: s, reads, men: s.men.map((m) => newTrack(s, m)), umps: newUmpires(s, reads), puffs: [],
      leg: { kind: 'sim', from: s.ball.kind === 'air' ? spotAt(s.ball.from, s.ball.z0) : at, at: s.ball.kind === 'air' ? s.ball.t0 : -Infinity, ticks: 0, angle: 75, spin: s.ball.kind === 'air' && s.ball.by !== null && s.ball.what !== 'tap' ? 'punt' : 'loose' },
      ball: at, angle: -20, turn: 0,
    };
    this.pose(st, null);
    this.settleBall(st);
    return st;
  }

  private next(was: State, s: AussieSnapshot): State {
    const reads = readsOf(s);
    const st: State = { ...was, snap: s, reads, men: s.men.map((m) => follow(was.men[m.id]!, s, m, reads)) };
    place(st, was);
    // Whether it cuts is worked out from where the ball was, before the umpire has been moved to it.
    st.umps = stepUmpires(was.umps, s, reads, false);
    if (this.path.passOn(st, was)) {
      this.cutAt = s.tick;
      st.umps = stepUmpires(was.umps, s, reads, true);
    }
    this.pose(st, was);
    this.path.release(st);
    this.settleBall(st);
    st.puffs = [...was.puffs.filter((p) => s.tick - p.at < PUFF_TICKS), ...this.puffsOf(st, was)];
    return st;
  }

  private settleBall(st: State): void {
    const { tick } = st.snap;
    st.ball = this.path.at(st, st, 1, tick);
    const held = st.snap.ball.kind === 'held' && st.leg.kind !== 'over';
    [st.angle, st.turn] = BallPath.spin(st, tick, !held);
  }

  /** Turn each man to face what he is doing, now that everybody has been placed. */
  private pose(st: State, was: State | null): void {
    const ctx = this.context(st, st.snap.tick);
    for (const m of st.snap.men) {
      const t = st.men[m.id]!;
      const pick = pickAnim(m, t, ctx);
      const old = was?.men[m.id] ?? { ...t };
      settle(t, old, pick, st.snap.tick);
      if (was && (old.drop || LEAPS.has(old.shown!))) t.drop = this.coming(was, old, m, pick.up, st.snap.tick);
    }
  }

  /** Whatever had him in the air is over before he is down: he falls the rest of the way. */
  private coming(was: State, old: Track, m: ManView, up: number, tick: number): Track['drop'] {
    const shown = pickAnim(was.snap.men[m.id]!, old, this.context(was, tick)).up;
    const high = airUp(old, shown, tick);
    if (high <= up + 1.5) return null;
    return old.drop && high > shown ? old.drop : { from: high, at: tick };
  }

  private context(st: State, time: number): AnimContext {
    const { snap, leg, reads, men } = st;
    return { snap, reads, men, time, holder: snap.ball.kind === 'held' ? snap.ball.by : -1, due: leg.kind === 'over' ? leg.at + leg.ticks : -Infinity };
  }

  private puffsOf(st: State, was: State): Puff[] {
    const { snap } = st;
    const out: Puff[] = [];
    const puff = (kind: Puff['kind'], m: ManView): void => {
      const w = toWorld(st.men[m.id]!.at.x, st.men[m.id]!.at.y);
      out.push({ kind, x: w.x, ground: w.y, at: snap.tick });
    };
    for (const m of snap.men) {
      const act = m.act;
      const fall = st.men[m.id]!.fall;
      if (fall && fall.how !== 'slid' && snap.tick === fall.hit + 2) puff('dust', m);
      if (!act) continue;
      const e = snap.tick - act.hit;
      if (act.kind === 'tackle' && e === 0) puff('thump', m);
      else if (act.kind === 'gather' && e === 0 && was.snap.ball.kind === 'loose') puff('turf', m);
      else if ((act.kind === 'mark' || act.kind === 'grab' || act.kind === 'fly' || act.kind === 'spoil' || act.kind === 'ruck' || (act.kind === 'drop' && act.with !== null)) && e === landsAt(airReel(act))) puff('dust', m);
      // And as the big one leaves the ground.
      else if (act.kind === 'grab' && e === -5) puff('dust', m);
    }
    if (snap.phase === 'bounce' && was.snap.phase === 'set-up') {
      const w = toWorld(CENTRE.x, CENTRE.y);
      out.push({ kind: 'turf', x: w.x, ground: w.y, at: snap.tick });
    }
    return out;
  }

  // ── The picture ────────────────────────────────────────────────────────────

  private show(time: number, alpha: number): void {
    const st = alpha < 1 ? this.a : this.b;
    const next = alpha < 1 ? this.b : st;
    const ctx = this.context(st, time);
    for (const m of st.snap.men) {
      const t = st.men[m.id]!;
      const u = next.men[m.id]!;
      const pick = pickAnim(m, t, ctx, mix(t.beat, u.beat, alpha < 1 ? alpha : 1));
      this.draw(this.bodies[m.id]!, m, pick, airUp(t, pick.up, time), t.facing, alpha < 1 ? lerp(t.at, u.at, alpha) : t.at, time);
    }
    UMPIRES.forEach((id, i) => {
      const t = st.umps[i]!;
      const u = next.umps[i]!;
      // Nobody sees him go to the middle: the picture has cut there too.
      const jumped = Math.hypot(u.at.x - t.at.x, u.at.y - t.at.y) > 1.2;
      this.draw(this.bodies[st.snap.men.length + i]!, { id: id.id, tired: 0 }, this.umpirePick(st, next, i, alpha, time), 0, t.facing, alpha < 1 && !jumped ? lerp(t.at, u.at, alpha) : t.at, time);
    });
    this.path.dress(this.ball, this.bodies, st, next, alpha, ctx);
    this.puffs = st.puffs;
  }

  private umpirePick(st: State, next: State, i: number, alpha: number, time: number): AnimPick {
    const t = st.umps[i]!;
    const has = i === BallPath.keeper(st) && time >= st.leg.at + st.leg.ticks && !(next.snap.phase === 'bounce' && alpha > 0.4);
    const b = next.snap.ball;
    const goes = next !== st && ((next.snap.phase === 'bounce' && st.snap.phase === 'set-up') || (has && b.kind === 'air' && b.what === 'throw-in'));
    const bouncing = goes ? Math.max(1e-6, alpha) : 0;
    return pickUmpire(t, i, st.snap, st.reads, time, next === st ? t.beat : mix(t.beat, next.umps[i]!.beat, alpha), bouncing, has);
  }

  private draw(out: StageBody, m: Pick<ManView, 'id' | 'tired'>, pick: AnimPick, up: number, facing: StageBody['facing'], at: { x: number; y: number }, time: number): void {
    const w = toWorld(at.x, at.y);
    out.x = w.x;
    out.ground = w.y;
    out.up = up;
    out.facing = facing;
    out.picture = pictureOf(m, pick, facing, time);
    out.depth = w.y + (m.id % 100) * 1e-3;
    const flat = flatness(out.picture);
    const high = clamp01(up / 30);
    out.shadow = {
      x: w.x, y: w.y, rx: mix(SPREAD.stand, SPREAD.flat, flat) * (1 - 0.25 * high), ry: mix(SPREAD.deep, SPREAD.deepFlat, flat) * (1 - 0.25 * high), alpha: 1 - 0.35 * high,
    };
  }
}

/** What takes him off the grass. */
const LEAPS: ReadonlySet<FootAnim> = new Set<FootAnim>(['onMark', 'cheer', ...(Object.keys(LIFT) as FootAnim[])]);
/** How high he is drawn, counting a fall he has not finished, world px. */
const airUp = (t: Track, up: number, time: number): number => (t.drop ? Math.max(up, t.drop.from - 4.9 * LIFT_PX * ((time - t.drop.at) * TICK_S) ** 2) : up);

/** How far to lying down he is, 0 to 1. */
function flatness(p: FootPicture): number {
  if (p.anim === 'down') return 1;
  if (p.anim === 'getUp') return 1 - p.frame / (FRAMES.getUp - 1);
  if (p.anim === 'tackled' || p.anim === 'bringDown') return clamp01(p.frame / (FRAMES[p.anim] - 2));
  return 0;
}
