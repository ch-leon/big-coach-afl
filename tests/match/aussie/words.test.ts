import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { saidMetres } from '../../../src/match/aussie/ground';
import { ON_GROUND, SPOTS, startBoard } from '../../../src/match/aussie/sheets';
import { AussieSim } from '../../../src/match/aussie/sim';
import { points, type AussieEvent, type AussieSnapshot, type EventKind } from '../../../src/match/aussie/snapshot';
import { CALLS, Commentary, hangTicks, type Call } from '../../../src/match/aussie/words/commentary';
import { CALLER_LINES } from '../../../src/match/aussie/words/callerLines';
import { EXPERT_LINES, YARNS } from '../../../src/match/aussie/words/expertLines';
import { FIT_CHARS, NAME_FIT, countWord, fillLine, nthWord, some } from '../../../src/match/aussie/words/fill';
import { matchReport, nameOf, plainLine } from '../../../src/match/aussie/words';
import { EXTRAS, HEADLINES, MAGNETS, MEN, OPENERS, RIVALS, SWINGS } from '../../../src/match/aussie/words/reportLines';
import { eventsTo, teams, ticksOf } from './match';

const SEEDS = [1, 2, 3, 44];
const last = (all: readonly AussieSnapshot[]): AussieSnapshot => all[all.length - 1]!;
const said = new Map<number, readonly Call[]>();
const callsOf = (seed: number): readonly Call[] => {
  if (!said.has(seed)) said.set(seed, new Commentary(teams, 'home', seed).calls(eventsTo(seed), last(ticksOf(seed))));
  return said.get(seed)!;
};
/** A match with Walsh and Hogan swapped, from its log as a Runner keeps it: nothing from the first tick. */
function swapped(seed: number, tick: number): { log: AussieEvent[]; end: AussieSnapshot; minute: number } {
  const sim = new AussieSim(teams.home, teams.away, seed, [{ tick, side: 'home', a: 0, b: 11 }]);
  const log: AussieEvent[] = [];
  const full = sim.snapshot().clock!.left;
  let minute = 1;
  while (!sim.finished) {
    sim.step();
    const s = sim.snapshot();
    log.push(...s.events);
    if (s.events.some((e) => e.kind === 'swap')) minute = Math.floor((full - s.clock!.left) / 60) + 1;
  }
  return { log, end: sim.snapshot(), minute };
}
const FOE = ON_GROUND + startBoard(teams.away)[SPOTS[0]!.opponent]!;
const MOVED: ({ seed: number } & ReturnType<typeof swapped>)[] = [];
// The matches are played before anything is timed.
beforeAll(() => {
  for (const seed of SEEDS) ticksOf(seed);
  for (const seed of [1, 2, 4, 5]) MOVED.push({ seed, ...swapped(seed, 900) });
}, 60_000);
const say = (m: { seed: number; log: AussieEvent[]; end: AussieSnapshot }): readonly Call[] => new Commentary(teams, 'home', m.seed).calls(m.log, m.end);

const BANK = [...Object.entries(CALLER_LINES), ...Object.entries(EXPERT_LINES), ['yarn', YARNS.flat()] as const];
const PAPER = [HEADLINES, OPENERS, SWINGS, MEN, EXTRAS, MAGNETS].flatMap((x) => Object.values(x as Record<string, readonly string[]>).flat()).concat(RIVALS);
const wide = { player: 'x'.repeat(NAME_FIT.player), team: 'y'.repeat(NAME_FIT.team) };
const LONGEST = {
  player: wide.player, on: wide.player, by: wide.player, team: wide.team, other: wide.team, leader: wide.team, trailer: wide.team,
  hi: '56', lo: '49', each: 'eleven', margin: 'eleven points', score: '8.12 (60)', n: 'eleven', dist: 'thirty-seven', spot: 'full forward', done: 'two marks and a goal',
};

describe('the lines', () => {
  it('has plenty, every one of them once', () => {
    const all = BANK.flatMap(([, lines]) => lines);
    expect(all.length).toBeGreaterThan(1000);
    expect(new Set(all).size).toBe(all.length);
    for (const [key, lines] of BANK) expect(lines.length, key).toBeGreaterThanOrEqual(6);
    for (const key of ['bounce', 'tap:clean', 'tap:spill', 'clearance', 'kick:short', 'kick', 'kick:long', 'kick:in50', 'kick:switch', 'hands:tackle', 'mark', 'mark:in50', 'mark:contested', 'mark:duel', 'mark:intercept', 'mark:grab', 'spoil', 'drop', 'gather', 'gather:hard', 'tackle:spill', 'boot', 'goal:set', 'behind']) {
      expect(CALLER_LINES[key]!.length, key).toBeGreaterThanOrEqual(12);
    }
  });

  it('asks only for blanks there are, and every moment has lines that fit the longest names', () => {
    for (const [key, lines] of BANK) {
      const texts = lines.map((l) => fillLine(l, LONGEST));
      for (const [i, t] of texts.entries()) expect(t, `${key}: ${lines[i]!}`).not.toBeNull();
      expect(texts.filter((t) => t!.length <= FIT_CHARS).length, key).toBeGreaterThanOrEqual(3);
    }
  });

  it('keeps off gambling, real clubs and brands, the weather, and left and right', () => {
    const bad = [
      /\b(odds|bets?|betting|(?<!drop )punt(s|er|ers|ing)?|wager|gambl\w*|jackpot|bookies?|flutter)\b/i,
      /\b(AFL|VFL|SANFL|WAFL|Collingwood|Carlton|Essendon|Hawthorn|Richmond|Geelong|Melbourne|Sydney|Fremantle|Adelaide|Brisbane|Footscray|St Kilda|Magpies?|Swans|Eagles|Dockers|Bombers|Tigers|Demons|Saints|Bulldogs|Lions|Suns|Giants|Crows|Kangaroos|Hawks|Bluey?s?)\b/,
      /\b(Sherrin|Holden|Ford|Toyota|Milo|Vegemite|Gatorade|Coke|McDonald\w*|Bunnings|Kookaburra|Velcro)\b/i,
      /\b(rain\w*|windy?|sunny|sunshine|mud(dy)?|drizzle|overcast|humid|tonight|this (morning's|afternoon|evening))\b/i,
      /\b(left|right)[- ](foot|boot|hand|pocket|side)\b/i,
      /\b(fuck\w*|shit\w*|bastard\w*|arse\w*|bloody|crap)\b/i,
    ];
    for (const line of [...BANK.flatMap(([, l]) => l), ...PAPER]) for (const re of bad) expect(line).not.toMatch(re);
  });

  it('never looks at how a kick will turn out', () => {
    const dir = fileURLToPath(new URL('../../../src/match/aussie/words/', import.meta.url));
    for (const f of readdirSync(dir)) expect(readFileSync(dir + f, 'utf8'), f).not.toMatch(/\.(short|chance|outcome|result)\b/);
  });
});

describe('the two in the box', () => {
  it('fills every line it says and keeps it to one row', () => {
    for (const seed of SEEDS) for (const c of callsOf(seed)) {
      expect(c.text, c.key).not.toMatch(/[{}]|undefined|null/);
      expect(c.text.length, c.text).toBeLessThanOrEqual(FIT_CHARS);
      expect(c.text[0], c.text).toBe(c.text[0]!.toUpperCase());
    }
  });

  it('does not come back to a line while it is still in the ear, and Deb never does', () => {
    for (const seed of SEEDS) {
      const lines = callsOf(seed).map((c) => c.line);
      lines.forEach((l, i) => expect(lines.slice(Math.max(0, i - CALLS.apart), i), `seed ${seed}: ${l}`).not.toContain(l));
      const deb = callsOf(seed).filter((c) => c.who === 'colour').map((c) => c.line);
      expect(new Set(deb).size).toBe(deb.length);
      expect(deb.length).toBeGreaterThan(5);
      expect(deb.length).toBeLessThan(lines.length / 4);
    }
  });

  it('knows nothing before it happens: a match cut short was called the same way up to there', () => {
    for (const seed of SEEDS) {
      const all = ticksOf(seed);
      for (const part of [0.13, 0.37, 0.61, 0.88]) {
        const at = all[Math.floor(all.length * part)]!;
        const cut = new Commentary(teams, 'home', seed).calls(eventsTo(seed, at.tick), at);
        expect(cut).toEqual(callsOf(seed).filter((c) => c.tick <= at.tick));
      }
      for (const c of callsOf(seed)) expect(c.tick, c.text).toBeGreaterThanOrEqual(c.of);
    }
  });

  it('says the same words tick by tick, all at once, wound back, and with or without the first tick', () => {
    const [seed] = SEEDS;
    const all = ticksOf(seed!);
    const log: AussieEvent[] = [];
    const box = new Commentary(teams, 'home', seed);
    let now: readonly Call[] = [];
    for (const s of all) {
      if (s.tick > 0) log.push(...s.events);
      now = box.calls(log, s);
    }
    expect(now).toEqual(callsOf(seed!));
    const mid = all[3000]!;
    expect(box.calls(eventsTo(seed!, mid.tick), mid)).toEqual(callsOf(seed!).filter((c) => c.tick <= mid.tick));
    expect(box.calls(eventsTo(seed!), last(all))).toEqual(callsOf(seed!));
  });

  it('gives two matches different words', () => {
    const texts = SEEDS.map((s) => new Set(callsOf(s).map((c) => c.text)));
    const both = [...texts[0]!].filter((t) => texts[1]!.has(t)).length;
    expect(both / texts[0]!.size).toBeLessThan(0.15);
  });

  it('shuts up for the last second before a kick comes down, and from the run-up to the boot', () => {
    let [marks, shots, early] = [0, 0, 0];
    for (const seed of SEEDS) {
      const starts = callsOf(seed);
      let kick: AussieEvent | null = null;
      let lining = false;
      for (const e of eventsTo(seed)) {
        if (kick && (e.kind === 'mark' || e.kind === 'spoil' || e.kind === 'drop' || e.kind === 'goal' || e.kind === 'behind')) {
          const from = Math.max(kick.tick + 1, e.tick - 20);
          marks++;
          // Now and then a kick falls so far short of where he meant it that nobody could have seen it coming.
          if (starts.some((c) => c.tick >= from && c.tick < e.tick)) early++;
        }
        if (e.kind === 'set-shot') lining = true;
        else if (lining && e.kind === 'shot') {
          // Unless the siren goes. That will not wait.
          expect(starts.filter((c) => c.tick >= e.tick - 36 && c.tick < e.tick && !c.key.startsWith('time:')).map((c) => c.text)).toEqual([]);
          shots++;
          lining = false;
        } else lining = false;
        kick = e.kind === 'kick' || e.kind === 'shot' ? e : null;
      }
    }
    expect(marks).toBeGreaterThan(120);
    expect(shots).toBeGreaterThan(8);
    expect(early / marks).toBeLessThan(0.03);
    expect(hangTicks(40)).toBeGreaterThan(hangTicks(10));
  });

  it('calls every score as it is scored, and leaves a line up long enough to read', () => {
    let [quick, all] = [0, 0];
    for (const seed of SEEDS) {
      const calls = callsOf(seed);
      for (const e of eventsTo(seed)) if (e.kind === 'goal') expect(calls.some((c) => c.tick - e.tick >= 0 && c.tick - e.tick <= 10 && c.weight >= 3), `goal at ${e.tick} on seed ${seed}`).toBe(true);
      const end = eventsTo(seed).find((e) => e.kind === 'end')!;
      expect(calls.some((c) => c.key.startsWith('end') && c.tick - end.tick >= 0 && c.tick - end.tick < 20)).toBe(true);
      calls.slice(1).forEach((c, i) => {
        all++;
        if (calls[i]!.text.length / ((c.tick - calls[i]!.tick) / 20) > CALLS.skim) quick++;
      });
    }
    expect(quick / all).toBeLessThan(0.06);
  });

  it('has the score right whenever it reads it out', () => {
    for (const seed of SEEDS) {
      const log = eventsTo(seed);
      for (const c of callsOf(seed)) {
        const m = /(\d+)–(\d+)/.exec(c.text);
        if (!m) continue;
        const now = log.filter((e) => e.score && e.tick <= c.of).pop()!.score!;
        const both = [points(now.home), points(now.away)].sort((a, b) => b - a);
        expect([Number(m[1]), Number(m[2])], c.text).toEqual(both);
      }
    }
  });
});

/** Seconds of play left at a tick. */
const leftAt = (seed: number, tick: number): number => ticksOf(seed)[tick]!.clock!.left;

describe('the clock', () => {
  it('only says it is late when it is', () => {
    let late = 0;
    for (const seed of [...SEEDS, 5, 6]) for (const c of callsOf(seed)) if (/^(restart:last|goal:late|goal:siren|last:)/.test(c.key)) {
      expect(leftAt(seed, c.of), c.text).toBeLessThanOrEqual(60.05);
      late++;
    }
    expect(late).toBeGreaterThan(0);
  });

  it('gets the siren in when somebody still has his kick, and does not say it twice', () => {
    // The siren between his mark and his kick, put into a match where it did not go there.
    const seed = SEEDS.find((s) => eventsTo(s).some((e) => e.kind === 'set-shot') && !eventsTo(s).some((e) => e.kind === 'time'))!;
    const all = ticksOf(seed);
    const set = eventsTo(seed).filter((e) => e.kind === 'set-shot').pop()!;
    const next = eventsTo(seed).find((e) => e.tick > set.tick && (e.kind === 'goal' || e.kind === 'behind' || e.kind === 'out'))!;
    for (const [wait, key] of [[90, 'time:set'], [112, 'time:air']] as const) {
      const log = eventsTo(seed, next.tick);
      const kick = log.filter((e) => e.kind === 'shot').pop()!;
      const at = key === 'time:air' ? kick.tick + 3 : Math.min(set.tick + wait, kick.tick - 1);
      const siren: AussieEvent = { ...set, kind: 'time', tick: at };
      const end: AussieEvent = { ...set, kind: 'end', tick: next.tick + 40, side: null, man: null };
      const upTo = { ...all[next.tick + 60]!, clock: { ...all[next.tick]!.clock!, left: 0 } };
      const calls = new Commentary(teams, 'home', seed).calls([...log.filter((e) => e.tick <= at), siren, ...log.filter((e) => e.tick > at), end], upTo);
      expect(calls.find((c) => c.of === at)?.key).toBe(key);
      const lastCall = calls[calls.length - 1]!;
      expect(lastCall.key).toMatch(/^end:after/);
      expect(lastCall.text).not.toMatch(/siren/i);
    }
  });

  it('has one line for a man who gets it out, and the right one for how he did it', () => {
    let out = 0;
    for (const seed of SEEDS) for (const c of callsOf(seed)) if (c.key.startsWith('clearance')) {
      const now = eventsTo(seed).filter((e) => e.tick === c.of).map((e) => e.kind);
      expect(now).toContain('clearance');
      expect(now).toContain(c.key === 'clearance:hands' ? 'handball' : c.key === 'clearance:run' ? 'run-bounce' : 'kick');
      out++;
    }
    expect(out).toBeGreaterThan(8);
  });

  it('gives a shot the distance on the card', () => {
    let read = 0;
    for (const seed of [...SEEDS, 5, 6]) for (const c of callsOf(seed)) if (c.key.startsWith('set:') && c.line.includes('{dist}')) {
      const shot = eventsTo(seed).find((e) => e.kind === 'set-shot' && e.tick === c.of)!;
      expect(c.text.toLowerCase()).toContain(countWord(saidMetres(shot.metres!)));
      read++;
    }
    expect(read).toBeGreaterThan(2);
  });
});

describe('the calls', () => {
  /** All three, one after another, in six matches. */
  const asked = [1, 2, 4, 5, 9, 45].map((seed) => {
    const side = 'home' as const;
    const at = { side, a: 0, b: 0 };
    const sim = new AussieSim(teams.home, teams.away, seed, [{ ...at, tick: 200, call: 'long' }, { ...at, tick: 3200, call: 'extra' }, { ...at, tick: 5600, call: 'slow' }, { ...at, tick: 7600, call: 'drop' }]);
    const log: AussieEvent[] = [];
    while (!sim.finished) {
      sim.step();
      log.push(...sim.snapshot().events);
    }
    return { seed, log, end: sim.snapshot() };
  });

  it('are called as they go on, and the two of them notice when one pays off or bites', () => {
    let [paid, bitten] = [0, 0];
    for (const m of asked) {
      const calls = say(m);
      // He may be in the middle of a goal. Two of the three, and promptly.
      const heard = m.log.filter((e) => e.kind === 'call' && calls.some((c) => c.who === 'call' && c.key === `call:${e.call!}` && c.tick - e.tick <= 60));
      expect(heard.length, `seed ${m.seed}`).toBeGreaterThanOrEqual(2);
      for (const c of calls) {
        const [, how, kind] = /^(paid|bite):(long|slow|extra)/.exec(c.key) ?? [];
        if (!how) continue;
        const on = m.log.filter((e) => e.kind === 'call' && e.tick <= c.tick).pop();
        expect(on?.call, c.text).toBe(kind);
        if (how === 'paid') paid++;
        else bitten++;
      }
    }
    expect(paid).toBeGreaterThan(3);
    expect(bitten).toBeGreaterThan(1);
  });
});

describe('a handball out of a tackle', () => {
  it('has got away only once a mate has it', () => {
    let got = 0;
    for (const seed of [...SEEDS, 5, 6]) for (const c of callsOf(seed)) {
      if (c.key === 'hands:tackle') expect(c.text).not.toMatch(/(gets|got) it away|gets it out|has it/i);
      if (c.key !== 'hands:got') continue;
      const now = eventsTo(seed).filter((e) => e.tick === c.of && e.kind === 'gather').pop()!;
      const from = eventsTo(seed).filter((e) => e.tick < c.of && e.kind === 'handball').pop()!;
      expect(from.away).toBe(true);
      expect(now.side).toBe(from.side);
      got++;
    }
    expect(got).toBeGreaterThan(2);
  });
});

describe('the swap', () => {
  const since = (log: readonly AussieEvent[], man: number, from: number, to: number, kind: EventKind): number => log.filter((e) => e.kind === kind && e.man === man && e.tick >= from && e.tick <= to).length;

  it('is called when it is made, and Deb has it adding up at both ends', () => {
    let [up, down] = [0, 0];
    for (const m of MOVED) {
      const calls = say(m);
      const made = m.log.find((e) => e.kind === 'swap')!;
      const call = calls.find((c) => c.key.startsWith('swap:') && c.who === 'call')!;
      expect(call.of).toBe(made.tick);
      expect(call.text).toMatch(/Walsh/);
      // Whoever ran out on the magnet across from the one Walsh left.
      const foe = FOE;
      expect(calls.some((c) => c.who === 'colour' && c.key.startsWith('swap:'))).toBe(true);
      for (const c of calls) {
        const [man, ends] = c.key === 'ledger:up' ? [0, 'up'] : c.key === 'ledger:down' ? [foe, 'down'] : [null, null];
        if (man === null) continue;
        if (ends === 'up') up++; else down++;
        // What she adds up is what the log has, as the ball went dead or back to the middle.
        const at = m.log.filter((e) => (e.kind === 'passage' || e.kind === 'behind' || e.kind === 'out') && e.tick <= c.tick).pop()!.tick;
        const [goals, marks] = [since(m.log, man, made.tick, at, 'goal'), since(m.log, man, made.tick, at, 'mark')];
        expect(c.text).toContain(nameOf(teams, man));
        for (const [n, word] of [[goals, 'goal'], [marks, 'mark']] as const) {
          if (n) expect(c.text.toLowerCase()).toContain(some(n, word));
          else expect(c.text.toLowerCase()).not.toContain(` ${word}`);
        }
      }
    }
    expect(up).toBeGreaterThan(2);
    expect(down).toBeGreaterThan(2);
  });

  it('is seen on the board he started with, whether or not the log has it', () => {
    const m = { seed: 2, ...swapped(2, 0) };
    for (const log of [m.log, m.log.filter((e) => e.tick > 0)]) {
      const calls = say({ ...m, log });
      expect(calls.filter((c) => c.key === 'swap:start')).toHaveLength(1);
      expect(calls[0]!.key + calls[1]!.key).toContain('swap:start');
      expect(matchReport(log, teams, 'home', m.end).lines[1]).toMatch(/Walsh (started|was sent) forward/);
    }
  });
});

describe('the paper', () => {
  it('is true to the log, whichever log it is given', () => {
    for (const seed of SEEDS) {
      const end = last(ticksOf(seed));
      const r = matchReport(eventsTo(seed), teams, 'home', end);
      expect(matchReport(eventsTo(seed).filter((e) => e.tick > 0), teams, 'home', end)).toEqual(r);
      expect(r.head.length).toBeGreaterThan(5);
      expect(r.lines).toHaveLength(5);
      for (const l of [r.head, ...r.lines]) expect(l).not.toMatch(/[{}]|undefined|null|  /);
      for (const side of ['home', 'away'] as const) expect(r.lines[0]).toContain(`${end.score[side].goals}.${end.score[side].behinds} (${points(end.score[side])})`);
      // Every goal is on the list, against the man who kicked it.
      const kicked = new Map<number, number>();
      for (const e of eventsTo(seed)) if (e.kind === 'goal' && e.man !== null) kicked.set(e.man, (kicked.get(e.man) ?? 0) + 1);
      for (const [id, n] of kicked) expect(r.lines[3]).toMatch(new RegExp(`${nameOf(teams, id)}${n > 1 ? ` ${n}` : '[,.]'}`));
    }
  });

  it('has a headline about the side that is reading it', () => {
    for (const lines of Object.values(HEADLINES)) for (const [us, them] of [['{winners}', '{losers}'], ['{losers}', '{winners}']] as const) {
      expect(lines.filter((l) => l.includes(us) || !l.includes(them)).length).toBeGreaterThanOrEqual(2);
    }
    for (const seed of SEEDS) for (const coach of ['home', 'away'] as const) {
      const { head } = matchReport(eventsTo(seed), teams, coach, last(ticksOf(seed)));
      const [us, them] = coach === 'home' ? [teams.home.name, teams.away.name] : [teams.away.name, teams.home.name];
      expect(head.includes(them) && !head.includes(us), head).toBe(false);
    }
  });

  it('has both ends of a swap, with the numbers', () => {
    for (const m of MOVED) {
      const made = m.log.find((e) => e.kind === 'swap')!;
      const story = matchReport(m.log, teams, 'home', m.end).lines[1]!;
      const [goals, theirs] = [0, FOE].map((id) => m.log.filter((e) => e.kind === 'goal' && e.man === id && e.tick > made.tick).length);
      expect(story).toContain('Walsh');
      expect(story).toContain('Hogan');
      expect(story).toContain(`in the ${nthWord(m.minute)} minute`);
      const [up, down] = story.split('Down back') as [string, string];
      if (goals) expect(up).toContain(some(goals, 'goal'));
      if (theirs) expect(down).toContain(some(theirs, 'goal'));
      else expect(down).toMatch(/no goal|not a goal|a mark or a goal/);
    }
  });

  it('has a line for a score nobody kicked', () => {
    const nobody = { when: 'in the third minute', winners: 'A', losers: 'B', team: 'A' };
    for (const key of ['wire', 'front', 'level'] as const) expect(SWINGS[key].some((l) => fillLine(l, nobody) !== null), key).toBe(true);
  });
});

describe('the plain feed', () => {
  it('has a sentence for everything that can happen', () => {
    const KINDS: EventKind[] = ['passage', 'bounce', 'tap', 'clearance', 'gather', 'kick', 'handball', 'run-bounce', 'mark', 'spoil', 'drop', 'tackle', 'rebound', 'set-shot', 'shot', 'goal', 'behind', 'out', 'time', 'swap', 'end', 'quarter-start', 'quarter-end', 'throw-in', 'ball-up', 'kick-in', 'free', 'call', 'call-off'];
    const at = { x: 50, y: 38 };
    const bare = KINDS.map((kind): AussieEvent => ({ kind, tick: 1, side: null, man: null, other: null, at }));
    const full = KINDS.map((kind): AussieEvent => ({ kind, tick: 1, side: 'home', man: 0, other: 23, at, metres: 31, contested: true, away: true, spots: [11, 0], call: 'extra', why: 'done', score: { home: { goals: 1, behinds: 2 }, away: { goals: 0, behinds: 0 } } }));
    for (const e of [...bare, ...full, ...eventsTo(1)]) expect(plainLine(e, teams), e.kind).toMatch(/^[A-Z][^{}]*\.$/);
    expect(plainLine(full.find((e) => e.kind === 'goal')!, teams)).toContain('1.2 (8)');
  });
  it('counts the way people do', () => {
    expect([1, 2, 3, 4, 9, 12, 20, 21, 30].map(nthWord)).toEqual(['first', 'second', 'third', 'fourth', 'ninth', 'twelfth', 'twentieth', 'twenty-first', 'thirtieth']);
    expect([0, 1, 13, 45].map(countWord)).toEqual(['no', 'one', 'thirteen', 'forty-five']);
  });
});
