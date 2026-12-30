import { describe, expect, it, vi } from 'vitest';
import { TEAMS } from '../../../src/match/aussie/sheets';
import type { ActKind, AussieSnapshot } from '../../../src/match/aussie/snapshot';
import { anchorsOf, footballerTeam, umpireLook } from '../../../src/match/aussie/view/art/footballer';
import { FRAMES, holding, MOMENT, type FootAnim, type FootPicture } from '../../../src/match/aussie/view/art/footballer/picture';
import { UMPIRES, type AnchorsOf, type StageBall, type StageBody } from '../../../src/match/aussie/view/contracts';
import { toField } from '../../../src/match/aussie/view/project';
import { PUFF_TICKS, roughAnchors, softLift, Stage } from '../../../src/match/aussie/view/stage';
import { ticksOf } from './match';

const cast = [...footballerTeam(TEAMS.local!, 'home'), ...footballerTeam(TEAMS.mallee!, 'away')];
const umps = UMPIRES.map((u) => umpireLook(u.kind));
const rig: AnchorsOf = (id, p) => anchorsOf(id >= 1000 ? umps[id - 1000]! : cast[id]!, p);
const SEEDS = [1, 2];
// These play whole matches, and the machine may be busy.
vi.setConfig({ testTimeout: 30000 });

/** Every frame of a match at `n` pictures a tick. `see` is hung on the runner, so the stage has each tick before it is drawn. */
function watch(seed: number, n: number, look: (st: Stage, p: AussieSnapshot, c: AussieSnapshot, k: number) => void, to = Infinity): void {
  const all = ticksOf(seed);
  const st = new Stage(all[0]!, rig);
  for (let i = 1; i < all.length && i <= to; i++) {
    st.see(all[i]!);
    for (let k = 0; k < n; k++) {
      st.update(all[i - 1]!, all[i]!, k / n);
      look(st, all[i - 1]!, all[i]!, k);
    }
  }
}
type Ball = Pick<StageBall, 'x' | 'ground' | 'height' | 'visible'>;
/** A match as it is drawn on every tick, and a thousandth of a tick before it, played once and shared. */
interface Still { p: AussieSnapshot; bodies: StageBody[]; ball: Ball; before: { pictures: FootPicture[]; ball: Ball } }
const films = new Map<number, Still[]>();
function film(seed: number): Still[] {
  let out = films.get(seed);
  if (!out) {
    const all = ticksOf(seed);
    const st = new Stage(all[0]!, rig);
    out = all.slice(1).map((c, i) => {
      st.see(c);
      st.update(all[i]!, c, 0.999);
      const before = { pictures: st.bodies.map((b) => b.picture), ball: { ...st.ball } };
      st.update(all[i]!, c, 1);
      return { p: c, bodies: st.bodies.map((b) => ({ ...b })), ball: { ...st.ball }, before };
    });
    films.set(seed, out);
  }
  return out;
}
const drawn = (st: Stage): string => JSON.stringify([st.bodies, st.ball, st.puffs, st.cutAt]);
/** World px on the screen from the ball to a place on a man's picture. */
function off(ball: Pick<StageBall, 'x' | 'ground' | 'height'>, b: StageBody, part: 'ball' | 'boot' | 'fist', p: FootPicture = b.picture): number {
  const a = rig(b.id, p)[part];
  return Math.hypot(ball.x - (b.x + a.x), ball.ground - ball.height - (b.ground - b.up - a.up));
}
const REELS: Partial<Record<ActKind, readonly FootAnim[]>> = {
  kick: ['dropPunt'], snap: ['snap'], handball: ['handball'], mark: ['overheadMark'], grab: ['specky'], ridden: ['ridden'], chest: ['chestMark'], spoil: ['spoil'],
  fly: ['fly'], drop: ['fumble'], ruck: ['ruck'], receive: ['receive'], tackle: ['tackle', 'dragging'], tackled: ['tackled'], gather: ['scoop'],
};

describe('the stage', () => {
  it('draws one ball, every man on a frame he has, and nobody jumping about', () => {
    for (const seed of SEEDS) {
      let men: { x: number; y: number }[] = [];
      let ball: { x: number; y: number } | null = null;
      let flew = true;
      watch(seed, 3, (st, p) => {
        const at = `seed ${seed} tick ${p.tick}`;
        let painted = 0;
        for (const b of st.bodies) {
          const q = b.picture;
          if (!Number.isFinite(b.x + b.ground + b.up + b.depth) || b.up < 0) throw new Error(`${at}: ${b.id} is nowhere`);
          if (!Number.isInteger(q.frame) || q.frame < 0 || q.frame >= FRAMES[q.anim]) throw new Error(`${at}: ${q.anim} ${q.frame}`);
          if (holding(q)) painted++;
        }
        if (painted + (st.ball.visible ? 1 : 0) !== 1) throw new Error(`${at}: ${painted} painted, sprite ${st.ball.visible}`);
        const cut = st.cutAt === p.tick || st.cutAt === p.tick + 1;
        men.forEach((o, i) => {
          const b = st.bodies[i]!;
          const d = toField(b.x - o.x, b.ground - o.y);
          if (Math.hypot(d.x, d.y) > 0.6 && !(cut && i === 24)) throw new Error(`${at}: ${b.id} went ${Math.hypot(d.x, d.y).toFixed(2)} m in a frame`);
        });
        men = st.bodies.map((b) => ({ x: b.x, y: b.ground }));
        const now = { x: st.ball.x, y: st.ball.ground - st.ball.height };
        // In a man's hands it goes where they go. On its own it flies, and never further than this.
        if (ball && !cut && (flew || st.ball.visible) && Math.hypot(now.x - ball.x, now.y - ball.y) > 18) throw new Error(`${at}: the ball jumped ${Math.hypot(now.x - ball.x, now.y - ball.y).toFixed(0)} px`);
        ball = now;
        flew = st.ball.visible;
      });
    }
  });

  it('shows the moment on its tick, with the wind-up before it, however short', () => {
    const seen = new Map<ActKind, number>();
    for (const seed of [...SEEDS, 3, 4]) {
      for (const { p: c, bodies, before } of film(seed)) {
        for (const m of c.men) {
          const act = m.act;
          const reels = act && act.hit === c.tick ? REELS[act.kind] : undefined;
          if (!act || !reels) continue;
          // Time called in the middle of it, or somebody else got there first: it never happened.
          const has = c.ball.kind === 'held' && c.ball.by === m.id;
          if ((act.kind === 'gather') !== has && (act.kind === 'gather' || act.kind === 'kick' || act.kind === 'snap' || act.kind === 'handball')) continue;
          const at = `seed ${seed} tick ${c.tick} ${act.kind}`;
          const q = bodies[m.id]!.picture;
          if (act.kind === 'tackle') continue;
          expect(reels, at).toContain(q.anim);
          expect(q.frame, at).toBe(MOMENT[q.anim]);
          const was = before.pictures[m.id]!;
          if (act.hit - act.from > 2 && act.kind !== 'gather' && act.kind !== 'drop') {
            expect(was.anim, at).toBe(q.anim);
            expect(was.frame, at).toBe(MOMENT[q.anim]! - 1);
          }
          seen.set(act.kind, (seen.get(act.kind) ?? 0) + 1);
        }
      }
    }
    for (const k of ['kick', 'handball', 'mark', 'grab', 'ridden', 'chest', 'spoil', 'fly', 'drop', 'ruck', 'receive', 'tackled', 'gather'] as const) expect(seen.get(k) ?? 0, k).toBeGreaterThan(1);
  });

  it('leaves the boot and the fist that are drawn, and meets the hands that are drawn', () => {
    const n = { boot: 0, fist: 0, hands: 0 };
    for (const seed of SEEDS) {
      for (const { p: c, bodies, ball, before } of film(seed)) {
        const at = `seed ${seed} tick ${c.tick}`;
        const b = c.ball;
        if (b.kind === 'air' && b.t0 === c.tick && b.by !== null && (b.what === 'kick' || b.what === 'shot' || b.what === 'handball')) {
          const part = b.what === 'handball' ? 'fist' : 'boot';
          expect(off(ball, bodies[b.by]!, part), at).toBeLessThan(2);
          n[part]++;
        }
        const act = b.kind === 'held' ? c.men[b.by]!.act : null;
        if (b.kind === 'held' && act?.hit === c.tick && ['mark', 'grab', 'chest', 'receive', 'gather'].includes(act.kind)) {
          const man = bodies[b.by]!;
          expect(holding(man.picture), at).toBe(true);
          // Where it was a thousandth of a tick before is where it is now that it is his.
          expect(off(before.ball, man, 'ball'), `${at} ${act.kind}`).toBeLessThan(2);
          n.hands++;
        }
      }
    }
    expect(n.boot).toBeGreaterThan(80);
    expect(n.fist).toBeGreaterThan(25);
    expect(n.hands).toBeGreaterThan(100);
  });

  it('goes up as a pair for a grab: the man underneath is in front, and both have their moment together', () => {
    let grabs = 0;
    // Only a few a match, so a few matches.
    for (const seed of [1, 2, 3, 4, 5, 6]) film(seed).forEach(({ p, ...st }) => {
      const m = p.men.find((x) => x.act?.kind === 'grab' && x.act.hit === p.tick);
      if (!m) return;
      const [top, under] = [st.bodies[m.id]!, st.bodies[m.act!.with!]!];
      expect([top.picture.anim, under.picture.anim]).toEqual(['specky', 'ridden']);
      expect(top.up).toBeGreaterThan(20);
      const gap = toField(top.x - under.x, top.ground - under.ground);
      expect(Math.hypot(gap.x, gap.y)).toBeLessThan(0.95);
      expect(top.facing).toEqual(under.facing);
      grabs++;
    });
    expect(grabs).toBeGreaterThan(5);
  });

  it('stand side by side to ruck, and the ball comes off the hand of the one who won it', () => {
    let taps = 0;
    for (const seed of SEEDS) film(seed).forEach(({ p, bodies, ball }) => {
      const men = p.men.filter((m) => m.act?.kind === 'ruck' && m.act.hit === p.tick);
      const by = p.ball.kind === 'air' && p.ball.what === 'tap' && p.ball.t0 === p.tick ? p.ball.by : null;
      if (men.length !== 2 || by === null) return;
      const at = `seed ${seed} tick ${p.tick}`;
      const [a, b] = men.map((m) => bodies[m.id]!) as [StageBody, StageBody];
      expect(Math.abs(a.x - b.x), at).toBeGreaterThan(16);
      const [won, lost] = a.id === by ? [a, b] : [b, a];
      expect(off(ball, won, 'fist'), at).toBeLessThan(4);
      expect(off(ball, lost, 'fist'), at).toBeGreaterThan(off(ball, won, 'fist') + 6);
      taps++;
    });
    expect(taps).toBeGreaterThan(8);
  });

  it('is the same picture after a seek as by playing to it', () => {
    const all = ticksOf(1);
    const stops = [60, 122, 700, 1525, 2300, 3003];
    const played = new Map<number, string>();
    watch(1, 2, (st, p, _c, k) => void (stops.includes(p.tick) && played.set(p.tick * 2 + k, drawn(st))), 3100);
    // A seek runs the ticks through `see` without drawing any of them; then back, and on again.
    const st = new Stage(all[0]!, rig);
    let at = 0;
    for (const stop of [...stops, ...stops]) {
      if (stop < at) {
        st.see(all[0]!);
        at = 0;
      }
      while (at < stop + 1) st.see(all[++at]!);
      for (const k of [1, 0]) {
        st.update(all[at - 1]!, all[at]!, k / 2);
        const now = JSON.parse(drawn(st)) as unknown[];
        const then = JSON.parse(played.get(stop * 2 + k)!) as unknown[];
        // Going back to the start is itself a cut.
        expect(now.slice(0, 3), `tick ${stop}+${k / 2}`).toEqual(then.slice(0, 3));
      }
    }
  });

  it('is the same picture at any frame rate', () => {
    const slow: string[] = [];
    const fast: string[] = [];
    watch(2, 1, (st) => void slow.push(drawn(st)), 900);
    watch(2, 5, (st, _p, _c, k) => void (k === 0 && fast.push(drawn(st))), 900);
    expect(fast).toEqual(slow);
  });

  it('keeps up without the hook', () => {
    const all = ticksOf(1);
    const a = new Stage(all[0]!, rig);
    const b = new Stage(all[0]!, rig);
    for (let i = 1; i < 400; i++) {
      a.see(all[i]!);
      a.update(all[i - 1]!, all[i]!, 0.5);
      b.update(all[i - 1]!, all[i]!, 0.5);
      if (drawn(a) !== drawn(b)) throw new Error(`tick ${i}`);
    }
    // And picks up cold in the middle.
    const cold = new Stage(all[900]!, rig);
    cold.update(all[900]!, all[901]!, 0.4);
    expect(cold.bodies.every((x) => Number.isFinite(x.x))).toBe(true);
  });
});

describe('the umpires', () => {
  it('bounce it, keep near it, and go through nobody', () => {
    for (const seed of SEEDS) {
      const gaps: number[] = [];
      let bounces = 0;
      let through = 0;
      let ticks = 0;
      film(seed).forEach(({ p, ...st }) => {
        const u = st.bodies[24]!;
        const at = toField(u.x, u.ground);
        ticks++;
        if (st.bodies.slice(0, 24).some((b) => {
          const f = toField(b.x, b.ground);
          return Math.hypot(f.x - at.x, f.y - at.y) < 0.6;
        })) through++;
        if (p.phase === 'bounce' && p.tick === p.phaseAt) {
          bounces++;
          expect(u.picture.anim).toBe('bounceDown');
          expect(u.picture.frame).toBe(MOMENT.bounceDown);
        }
        if (p.phase === 'play' && p.tick === p.phaseAt + 20 && p.ball.kind !== 'held') expect(Math.hypot(at.x - 50, at.y - 38), 'backed out of the road').toBeGreaterThan(2.5);
        if (p.phase !== 'play') return;
        const b = toField(st.ball.x, st.ball.ground);
        gaps.push(Math.hypot(b.x - at.x, b.y - at.y));
      });
      gaps.sort((a, b) => a - b);
      expect(bounces).toBeGreaterThan(2);
      expect(through / ticks, 'share of the match on top of somebody').toBeLessThan(0.002);
      expect(gaps[Math.floor(gaps.length / 2)]!).toBeGreaterThan(8);
      expect(gaps[Math.floor(gaps.length / 2)]!).toBeLessThan(12.5);
      expect(gaps[Math.floor(gaps.length * 0.05)]!).toBeGreaterThan(4);
    }
  });

  it('one of them brings it back in from the boundary: it is in his hands, over his head, and his arms follow it', () => {
    let throws = 0;
    const signs = { plain: 0, full: 0 };
    for (const seed of SEEDS) {
      const all = film(seed);
      all.forEach(({ p, bodies, ball }, i) => {
        const out = p.events.find((e) => e.kind === 'out');
        if (out) {
          const anim = out.full ? 'fullSignal' : 'markSignal';
          // On the run when it goes out, he takes a step or two to pull up.
          expect(all.slice(i, i + 20).some((f) => f.bodies.slice(25, 27).some((b) => b.picture.anim === anim)), `seed ${seed} tick ${p.tick} ${anim}`).toBe(true);
          signs[out.full ? 'full' : 'plain']++;
        }
        if (!p.events.some((e) => e.kind === 'throw-in')) return;
        const at = `seed ${seed} tick ${p.tick}`;
        const u = bodies.slice(25, 27).find((b) => b.picture.anim === 'throwIn')!;
        expect(u, at).toBeDefined();
        expect(u.picture.frame, at).toBe(MOMENT.throwIn);
        // He had it before he threw it, and it starts from where his hands are.
        const j = u.id - 1000 + 24;
        expect(holding(all[i - 3]!.bodies[j]!.picture), at).toBe(true);
        expect(ball.visible, at).toBe(true);
        expect(Math.hypot(ball.x - u.x, ball.ground - u.ground), at).toBeLessThan(20);
        for (let k = 1; k <= 10; k++) expect(all[i + k]!.bodies[j]!.picture.anim, at).toBe('throwIn');
        throws++;
      });
    }
    expect(throws).toBeGreaterThan(2);
    expect(signs.plain).toBeGreaterThan(2);
    expect(signs.full).toBeGreaterThan(0);
  });

  it('signal a goal with both hands and both flags, and a behind with one', () => {
    const want = { goal: ['goalSignal', 'flags'], behind: ['behindSignal', 'oneFlag'] } as const;
    for (const seed of SEEDS) {
      const after: Record<string, string[]> = {};
      let last: { kind: 'goal' | 'behind'; tick: number; man: number } | null = null;
      film(seed).forEach(({ p, ...st }) => {
        const e = p.events.find((x) => x.kind === 'goal' || x.kind === 'behind');
        if (e) last = { kind: e.kind as 'goal' | 'behind', tick: p.tick, man: e.at.x > 50 ? 28 : 27 };
        if (!last || p.tick - last.tick > 60) return;
        const seen = (after[`${last.kind} ${last.tick}`] ??= []);
        const anim = st.bodies[last.man]!.picture.anim;
        if (seen[seen.length - 1] !== anim) seen.push(anim);
      });
      expect(Object.keys(after).length).toBeGreaterThan(1);
      for (const [k, seen] of Object.entries(after)) {
        const [a, b] = want[k.split(' ')[0] as keyof typeof want];
        expect(seen.indexOf(a), `${k}: ${seen.join(' ')}`).toBeGreaterThanOrEqual(0);
        expect(seen.indexOf(b), `${k}: ${seen.join(' ')}`).toBeGreaterThan(seen.indexOf(a));
      }
    }
  });
});

describe('the rest of it', () => {
  it('while he lines it up his socks get a pull, the one man waves his arms at him, and somebody else is on his toes', () => {
    let shots = 0;
    let toes = 0;
    for (const seed of SEEDS) film(seed).forEach(({ p, bodies }) => {
      const m = p.men.find((x) => x.act?.kind === 'set-sight');
      if (!m) return;
      if (m.act!.from === p.tick - 6) {
        shots++;
        expect(bodies[m.id]!.picture.anim).toBe('socks');
      }
      const waving = p.men.filter((x) => bodies[x.id]!.picture.anim === 'onMark');
      expect(waving.every((x) => x.act?.kind === 'on-mark'), `seed ${seed} tick ${p.tick}`).toBe(true);
      if (p.men.some((x) => bodies[x.id]!.picture.anim === 'crouch')) toes++;
    });
    expect(shots).toBeGreaterThan(3);
    expect(toes / shots).toBeGreaterThan(5);
  });

  it('the scorer gets mates from both sides of him, one of them up on his back', () => {
    let best = 0;
    for (const seed of SEEDS) film(seed).forEach(({ p, bodies }) => {
      const mob = p.men.filter((m) => m.act?.kind === 'mob' && bodies[m.id]!.picture.anim === 'mob' && m.act.with !== null);
      if (mob.length < 2) return;
      const x = bodies[mob[0]!.act!.with!]!.x;
      const sides = new Set(mob.map((m) => bodies[m.id]!).filter((b) => Math.abs(b.x - x) < 30).map((b) => Math.sign(b.x - x)));
      if (sides.size > 1) best = Math.max(best, mob.length);
    });
    expect(best).toBeGreaterThan(2);
  });

  it('a goal is a party for one side and not the other', () => {
    const seen = new Set<string>();
    for (const seed of SEEDS) film(seed).forEach(({ p, ...st }) => {
      if (p.phase !== 'dead' || p.reason !== 'goal') return;
      for (const m of p.men) {
        const { anim } = st.bodies[m.id]!.picture;
        if (['cheer', 'plane', 'pump', 'mob', 'gutted'].includes(anim)) {
          seen.add(anim);
          expect((m.side === p.possession) === (anim !== 'gutted'), `seed ${seed} tick ${p.tick} ${m.name} ${anim}`).toBe(true);
        }
      }
    });
    expect([...seen].sort()).toEqual(['cheer', 'gutted', 'mob', 'plane', 'pump']);
  });

  it('puffs where men land, hit each other and dig it out, and they blow away', () => {
    const kinds = new Set<string>();
    watch(1, 1, (st, p) => {
      for (const f of st.puffs) {
        kinds.add(f.kind);
        expect(p.tick - f.at).toBeLessThan(PUFF_TICKS);
      }
    }, 2500);
    expect([...kinds].sort()).toEqual(['dust', 'thump', 'turf']);
  });

  it('flattens the top of a long kick off without ever turning it over', () => {
    let was = 0;
    for (let px = 0; px < 600; px += 2) {
      const h = softLift(px);
      expect(h).toBeGreaterThanOrEqual(was);
      expect(h).toBeLessThanOrEqual(px);
      was = h;
    }
    expect(softLift(60)).toBe(60);
    expect(was).toBeLessThan(145);
  });

  it('goes on breathing after the last siren, and does not for anybody who has asked for less', () => {
    const all = ticksOf(1);
    const [p, c] = [all[all.length - 2]!, all[all.length - 1]!];
    expect(c.finished).toBe(true);
    for (const calm of [false, true]) {
      const st = new Stage(all[0]!, roughAnchors, calm);
      for (const s of all.slice(1)) st.see(s);
      const frames = new Set<string>();
      for (let i = 0; i < 90; i++) {
        st.update(p, c, 1, 1 / 60);
        frames.add(st.bodies.map((b) => b.picture.anim + b.picture.frame).join());
      }
      if (calm) expect(frames.size).toBe(1);
      else expect(frames.size).toBeGreaterThan(1);
    }
  });
});
