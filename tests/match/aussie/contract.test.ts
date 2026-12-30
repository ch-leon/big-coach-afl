import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { AUSSIE } from '../../../src/match/aussie/knobs';
import { ballPlace, type ActKind } from '../../../src/match/aussie/snapshot';
import { ticksOf } from './match';

const SEEDS = [1, 2, 3, 44];
const LEAD = Math.round(AUSSIE.contest.lead * 20);
const far = (a: { x: number; y: number }, b: { x: number; y: number }): number => Math.hypot(a.x - b.x, a.y - b.y);

describe('the picture the sim hands out', () => {
  it('puts the moment of every act on the tick it happens', () => {
    const HOW: Record<string, readonly ActKind[]> = { kick: ['kick', 'snap'], shot: ['kick', 'snap'], handball: ['handball', 'held'], mark: ['mark', 'chest', 'grab'], spoil: ['spoil'], drop: ['drop'], tap: ['ruck'] };
    let seen = 0;
    for (const seed of SEEDS) for (const s of ticksOf(seed)) for (const e of s.events) {
      const kinds = HOW[e.kind];
      if (!kinds || e.man === null) continue;
      const act = s.men[e.man]!.act;
      expect(kinds, `${e.kind} at ${s.tick} on seed ${seed}`).toContain(act?.kind);
      expect(act!.hit, `${e.kind} at ${s.tick} on seed ${seed}`).toBe(s.tick);
      if (e.kind !== 'handball' || act!.kind === 'handball') expect(s.tick - act!.from, e.kind).toBeGreaterThanOrEqual(3);
      seen++;
    }
    expect(seen).toBeGreaterThan(300);
  }, 30_000);

  it('names a contest in time for a leap, and it comes out as it was settled with everybody there', () => {
    let seen = 0;
    let late = 0;
    for (const seed of SEEDS) {
      const all = ticksOf(seed);
      for (let i = 1; i < all.length; i++) {
        const c = all[i]!.contest;
        if (!c || all[i - 1]!.contest) continue;
        expect(c.lands - all[i]!.tick).toBe(LEAD);
        const s = all[i + LEAD]!;
        seen++;
        const at = c.men.filter((id) => far(s.men[id]!.at, c.at) > 2);
        if (at.length) late++;
        const said = s.events.map((e) => e.kind);
        if (said.length) expect(said, `${c.stageOnly.outcome} at ${s.tick} on ${seed}`).toContain(c.stageOnly.outcome);
        else late++;
      }
    }
    expect(seen).toBeGreaterThan(100);
    expect(late / seen).toBeLessThan(0.03);
  });

  it('moves nobody faster than he runs, and the ball without a jump', () => {
    let most = 0;
    let jumps = 0;
    for (const seed of SEEDS) {
      const all = ticksOf(seed);
      for (let i = 1; i < all.length; i++) {
        const [a, b] = [all[i - 1]!, all[i]!];
        for (const m of b.men) most = Math.max(most, far(m.at, a.men[m.id]!.at));
        if (b.phase === 'set-up' && a.phase !== 'set-up') continue;
        if (far(ballPlace(a.ball, a.tick, a.men).at, ballPlace(b.ball, b.tick, b.men).at) > 2.6) jumps++;
      }
    }
    expect(most).toBeLessThan(1);
    expect(jumps).toBe(0);
  });
});

describe('who may know what', () => {
  const root = fileURLToPath(new URL('../../../src/match/aussie/', import.meta.url));
  const files = (dir: string): string[] => readdirSync(root + dir, { withFileTypes: true, recursive: true }).filter((f) => f.isFile() && f.name.endsWith('.ts')).map((f) => `${f.parentPath}/${f.name}`.slice(root.length));
  const outside = [...files('view'), ...files('words'), ...files('sound')];

  it('keeps the sim out of the picture, the words and the sound', () => {
    for (const f of outside) expect(readFileSync(root + f, 'utf8'), f).not.toMatch(/from '(\.\.\/)+(state|play|carry|contest|jobs|ball|sim|lab\/[^']+)'/);
  });
  it('lets nobody but the stage read a result before it happens', () => {
    for (const f of outside) if (!/^view\/(stage|anim|pairs)[^/]*\.ts$/.test(f)) expect(readFileSync(root + f, 'utf8').replace(/\/\/.*$/gm, ''), f).not.toMatch(/stageOnly/);
  });
  it('rolls no dice of its own', () => {
    for (const f of outside) expect(readFileSync(root + f, 'utf8'), f).not.toMatch(/Math\.random/);
  });
});
