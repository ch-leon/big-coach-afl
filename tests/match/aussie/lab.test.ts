import { describe, expect, it } from 'vitest';
import { parseSwaps, swapsText } from '../../../src/match/aussie/inputs';
import { ALL_IDS, bestMark, CLUB_IDS, club, clubMatch } from '../../../src/match/aussie/lab/clubs';
import { AussieLab, FIRST_MATCH, flagParams, isAussieLabHash, parseAussieHash } from '../../../src/match/aussie/lab/controller';
import { speedAfter } from '../../../src/match/aussie/lab/panel';
import { ON_GROUND, SPOTS, startBoard, TEAMS } from '../../../src/match/aussie/sheets';
import type { AussieSnapshot, EventKind } from '../../../src/match/aussie/snapshot';

const base = { seed: 4, home: 'local', away: 'mallee', tick: 0, swaps: [] };
const step = (lab: AussieLab, n: number): void => { for (let i = 0; i < n; i++) lab.step(); };
const has = (kind: EventKind) => (s: AussieSnapshot): boolean => s.events.some((e) => e.kind === kind);

describe('the lab', () => {
  it('brings the same moment back from its link and from its Flag, swaps and all', () => {
    const lab = new AussieLab({ ...base, away: 'bay', knobs: { 'mark.attacker': 40 }, sky: 'dusk' });
    step(lab, 300);
    expect(lab.swap(0, 11)).toBeNull();
    expect(lab.pending()).toEqual([0, 11]);
    step(lab, 1200);
    expect(lab.board('home')[11]).toBe(0);
    const want = { seed: 4, home: 'local', away: 'bay', tick: 1500, swaps: lab.inputs(), knobs: { 'mark.attacker': 40 }, sky: 'dusk' };
    for (const p of [parseAussieHash(lab.hash()), flagParams(lab.flag())!, parseAussieHash(`#aussielab?flag=${lab.flag()}`)]) {
      expect(p).toEqual(want);
      expect(JSON.stringify(new AussieLab(p).snap)).toBe(JSON.stringify(lab.snap));
    }
  });

  it('changes the starting board before the first bounce, and can take a swap back', () => {
    const lab = new AussieLab(base);
    lab.play();
    lab.swap(0, 11);
    expect(lab.board('home')[11]).toBe(0);
    // Building it in winds back to the start, and does not stop a match that was going.
    expect(lab.runner.playing).toBe(true);
    step(lab, 100);
    lab.swap(4, 5);
    lab.cancel();
    expect(lab.pending()).toBeNull();
    lab.step();
    expect(lab.pending()).toBeNull();
    expect(lab.inputs()).toHaveLength(2);
  });

  it('builds a starting board from several swaps', () => {
    const lab = new AussieLab(base);
    lab.swap(0, 11);
    lab.swap(1, 10);
    lab.swap(0, 11);
    // The first and the third undo each other, so it is the side he was given with 1 and 10 traded.
    const board = startBoard(TEAMS.local!).map((who) => (who === 1 ? 10 : who === 10 ? 1 : who));
    expect(lab.board('home')).toEqual(board);
    expect(new AussieLab(parseAussieHash(lab.hash())).board('home')).toEqual(lab.board('home'));
  });

  it('forgets swaps from a future that has been rewound past', () => {
    const lab = new AussieLab(base);
    step(lab, 400);
    lab.swap(0, 11);
    lab.seek(100);
    expect(lab.pending()).toBeNull();
    lab.swap(1, 10);
    expect(lab.inputs()).toEqual([{ tick: 100, side: 'home', a: 1, b: 10 }]);
  });

  it('goes to the next of something with a run-up, or stays where it is', () => {
    const lab = new AussieLab(base);
    lab.play();
    expect(lab.jump(has('goal'), 50)).toBe(true);
    expect(lab.runner.playing).toBe(true);
    const at = lab.tick;
    while (!has('goal')(lab.snap)) lab.step();
    expect(lab.tick - at).toBe(50);
    expect(lab.jump(has('quarter-end'))).toBe(false);
    expect(lab.tick).toBe(at + 50);
  });

  it('will not take a swap after the siren', () => {
    const lab = new AussieLab(base);
    // As it goes, with the men still out there, and once they have gone in.
    for (const over of [has('end'), (s: AussieSnapshot) => s.finished]) {
      lab.jump(over);
      expect(lab.swap(0, 11)).toMatch(/siren/);
    }
    expect(lab.inputs()).toEqual([]);
  });

  it('reads and writes the swap list, and drops what it cannot read', () => {
    expect(swapsText(parseSwaps('120.0.11,300.x'))).toBe('120.0.11,300.x');
    expect(parseSwaps('120.0.0,oops,-4.1.2,5.1.99,,7.1.2')).toEqual([{ tick: 7, side: 'home', a: 1, b: 2 }]);
    expect(parseAussieHash('#aussielab')).toEqual({ seed: FIRST_MATCH, home: 'local', away: 'mallee', tick: 0, swaps: [] });
    expect(parseAussieHash('#aussielab?home=nobody&seed=9&sky=locusts')).toEqual({ seed: 9, home: 'local', away: 'mallee', tick: 0, swaps: [] });
    expect(parseAussieHash('#aussielab?flag=grid1:7:1:a~b:&seed=5').seed).toBe(5);
    expect([flagParams('nope'), flagParams('aussie1:4:10:local~nobody:')]).toEqual([null, null]);
    expect([isAussieLabHash('#aussielab'), isAussieLabHash('#aussielab?seed=1'), isAussieLabHash('#aussielabs'), isAussieLabHash('#lab')]).toEqual([true, true, false, false]);
  });

  it('goes round the speeds on the key and stops at the ends on the arrows', () => {
    expect([1, 2, 4].map((s) => speedAfter(s, 1, true))).toEqual([2, 4, 1]);
    expect([speedAfter(4, 1), speedAfter(1, -1), speedAfter(2, -1)]).toEqual([4, 1, 1]);
  });
});

/** Lightness, red to green and blue to yellow, near enough to how different two colours look. */
function seen(hex: number): [number, number, number] {
  const [r, g, b] = [16, 8, 0].map((s) => (((hex >> s) & 255) / 255) ** 2.2) as [number, number, number];
  const f = (t: number): number => Math.cbrt(Math.max(t, 0.0089));
  const [x, y, z] = [f((0.41 * r + 0.36 * g + 0.18 * b) / 0.95), f(0.21 * r + 0.72 * g + 0.07 * b), f((0.02 * r + 0.12 * g + 0.95 * b) / 1.09)];
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

describe('the clubs', () => {
  it('have twelve men each, on their own spots, with a number to themselves', () => {
    for (const id of ALL_IDS) {
      const t = club(id);
      expect(t.id).toBe(id);
      expect(t.men).toHaveLength(ON_GROUND);
      expect(new Set(t.men.map((m) => m.num)).size, id).toBe(ON_GROUND);
      expect(t.men.map((m) => m.position), id).toEqual(SPOTS.map((s) => s.position));
    }
    const names = CLUB_IDS.flatMap((id) => club(id).men.map((m) => m.name));
    expect(new Set(names).size).toBe(names.length);
    expect(club('local').men[bestMark(club('local'))]!.name).toBe('Walsh');
  });

  it('can be told apart whoever plays whom, and by somebody who sees no red from green', () => {
    for (const h of CLUB_IDS) for (const a of CLUB_IDS) {
      const { home, away } = clubMatch(h, a);
      expect(home.id).not.toBe(away.id);
      expect(home.name).not.toBe(away.name);
      const [p, q] = [seen(home.kit.main), seen(away.kit.main)];
      expect(Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), `${h} v ${a}`).toBeGreaterThan(35);
      expect(Math.hypot(p[0] - q[0], p[2] - q[2]), `${h} v ${a}`).toBeGreaterThan(20);
    }
  });
});
