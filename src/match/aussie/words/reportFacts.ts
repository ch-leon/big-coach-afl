// src/match/aussie/words/reportFacts.ts — what the paper knows: the match added up from the log by the same
// book the box keeps (book.ts), then the story it makes, the swing of it, who was best and what each swap
// did at both ends. Pure facts; reportLines.ts has the words and report.ts puts the two together.
import { otherSide, type Side } from '../ground';
import { SPOTS } from '../sheets';
import type { AussieEvent, AussieSnapshot } from '../snapshot';
import { BOOK, Book, doneBy, lengthOf, openingOf, type Day, type Score, type Swap, type Tally } from './book';
import { countWord, list, nthWord, plural, some } from './fill';
import { CALLER, spotName } from './moments';
import { doneWords, endsOf } from './remarks';
import { SIDES, nameOf, sideOf, startSpots, type Teams } from './names';

export type Story = 'draw' | 'last' | 'comeback' | 'hiding' | 'wasteful' | 'close' | 'shootout' | 'slog' | 'steady';
export type Swing = 'run' | 'seesaw' | 'wire' | 'front' | 'level';
export type Shape = 'goals' | 'cuts' | 'spoils' | 'marks' | 'tackles' | 'taps' | 'ball' | 'allround';
export type Extra = 'grab' | 'sprayed' | 'drops' | 'full';
export type Magnet = 'up:goals' | 'up:marks' | 'up:quiet' | 'down:goals' | 'down:marks' | 'down:clean' | 'start' | 'start:quiet' | 'other' | 'home' | 'more' | 'theirs' | 'none';
export type ReportFill = Readonly<Record<string, string>>;
export interface Fact<K extends string> { key: K; fill: ReportFill }

export const PAPER = {
  /** Goals between them that make a shootout, and a slog. */
  shootout: 8,
  slog: 2,
  /** Goals in a row, and changes of lead, worth a sentence. */
  run: 3,
  seesaw: 3,
  /** What a man has to have done before that is what he is known for. */
  shapes: [['goals', 2], ['cuts', 2], ['spoils', 4], ['marks', 5], ['taps', 6], ['tackles', 4], ['touches', 8]],
  /** What each thing is worth when the paper picks its best. */
  worth: { goals: 6, marks: 1, contested: 1.5, cuts: 1.5, spoils: 2, tackles: 1.5, taps: 0.8, touches: 0.6 },
  best: 3,
  drops: 5,
  full: 2,
  /** Swaps the paper has room for. */
  swaps: { ours: 2, theirs: 1 },
} as const;

export interface Facts {
  book: Book;
  story: Fact<Story>;
  swing: Fact<Swing> | null;
  man: Fact<Shape>;
  rival: ReportFill;
  extras: Fact<Extra>[];
  magnets: Fact<Magnet>[];
  /** Best on ground each side, best first. */
  best: Record<Side, number[]>;
}

/** The whole match in the book. */
export function writeUp(history: readonly AussieEvent[], teams: Teams, last: AussieSnapshot): Book {
  const start = startSpots(teams);
  const book = new Book(start);
  for (const e of openingOf(history, last, start)) book.write(e);
  for (const e of history) if (e.tick > 0 && e.tick <= last.tick) book.write(e);
  return book;
}

export function reportFacts(history: readonly AussieEvent[], teams: Teams, coach: Side, last: AussieSnapshot): Facts {
  const book = writeUp(history, teams, last);
  const best = { home: bestOf(book, 'home'), away: bestOf(book, 'away') };
  const winner = book.leader ?? (worthOf(book, best.home[0]!) >= worthOf(book, best.away[0]!) ? 'home' : 'away');
  return {
    book,
    story: storyOf(book, teams, lengthOf(last)),
    swing: swingOf(book, teams),
    man: shapeOf(book, teams, best[winner][0]!),
    rival: dayFill(teams, best[otherSide(winner)][0]!, book.day(best[otherSide(winner)][0]!)),
    extras: extrasOf(history, book, teams),
    magnets: magnetsOf(book, teams, coach),
    best,
  };
}

/** "3.2 (20)". */
const lineOf = (book: Book, side: Side): string => `${book.score[side].goals}.${book.score[side].behinds} (${book.points(side)})`;
/** Who led after it. */
const ledBy = (s: Score): Side | null => (s.now.home === s.now.away ? null : s.now.home > s.now.away ? 'home' : 'away');

/** The score that put a side in front for the last time. */
function frontOf(book: Book, side: Side): Score | null {
  return [...book.scores].reverse().find((x) => x.side === side && x.was[side] <= x.was[otherSide(side)] && x.now[side] > x.now[otherSide(side)]) ?? null;
}

function storyOf(book: Book, teams: Teams, length: number | null): Fact<Story> {
  const { leader, margin } = book;
  const base = { home: teams.home.name, away: teams.away.name };
  if (!leader) return { key: 'draw', fill: { ...base, score: `${lineOf(book, 'home')}${book.score.home.goals === book.score.away.goals ? ' apiece' : ` to ${lineOf(book, 'away')}`}` } };
  const loser = otherSide(leader);
  const shots = (s: Side): number => book.scores.filter((x) => x.side === s).length;
  const goals = book.score.home.goals + book.score.away.goals;
  const front = frontOf(book, leader);
  const fill: ReportFill = {
    ...base, winners: teams[leader].name, losers: teams[loser].name, score: `${lineOf(book, leader)} to ${lineOf(book, loser)}`, margin: plural(margin, 'point'),
    down: plural(book.behind[leader], 'point'), ours: countWord(shots(leader)), theirs: countWord(shots(loser)), goals: countWord(goals),
  };
  const key: Story = front && length !== null && length - front.at <= BOOK.late ? 'last'
    : book.behind[leader] >= CALLER.comeback ? 'comeback'
    : margin >= CALLER.hiding ? 'hiding'
    : shots(loser) > shots(leader) ? 'wasteful'
    : margin <= CALLER.close ? 'close'
    : goals >= PAPER.shootout ? 'shootout'
    : goals <= PAPER.slog ? 'slog' : 'steady';
  return { key, fill };
}

/** The minute of play something happened in, by the clock. */
const minuteOf = ({ at }: { at: number }): number => Math.floor(at / 60) + 1;
const whenOf = (x: Score | Swap): string => ('siren' in x && x.siren ? 'after the siren' : `in the ${nthWord(minuteOf(x))} minute`);
/** The minutes something happened over. */
const between = (from: number, to: number): string => (from === to ? `in the ${nthWord(from)} minute` : `between the ${nthWord(from)} and ${nthWord(to)} minutes`);

function swingOf(book: Book, teams: Teams): Fact<Swing> | null {
  const { scores, leader } = book;
  const at = (s: Score): ReportFill => ({ when: whenOf(s), ...(s.man !== null && { player: nameOf(teams, s.man) }) });
  let run: Score[] = [];
  let most: Score[] = [];
  for (const s of scores) if (s.goal) {
    run = run[0]?.side === s.side ? [...run, s] : [s];
    if (run.length > most.length) most = run;
  }
  if (most.length >= PAPER.run) return { key: 'run', fill: { team: teams[most[0]!.side].name, n: countWord(most.length), between: between(minuteOf(most[0]!), minuteOf(most[most.length - 1]!)) } };
  const leads = scores.map(ledBy).filter((x): x is Side => x !== null);
  const changes = leads.filter((x, i) => i > 0 && x !== leads[i - 1]).length;
  if (changes >= PAPER.seesaw) return { key: 'seesaw', fill: { n: countWord(changes) } };
  if (!leader) {
    const s = scores[scores.length - 1];
    return s ? { key: 'level', fill: { ...at(s), team: teams[s.side].name } } : null;
  }
  const front = frontOf(book, leader);
  return front && { key: front === scores[0] ? 'wire' : 'front', fill: { ...at(front), winners: teams[leader].name, losers: teams[otherSide(leader)].name } };
}

function worthOf(book: Book, id: number): number {
  const d = book.day(id);
  return (Object.entries(PAPER.worth) as [keyof typeof PAPER.worth, number][]).reduce((sum, [k, w]) => sum + d[k] * w, 0);
}
/** The paper's best, a side: most to its name first. */
function bestOf(book: Book, side: Side): number[] {
  const ids = [...Array(SPOTS.length).keys()].map((i) => i + (side === 'home' ? 0 : SPOTS.length));
  return ids.map((id) => [id, worthOf(book, id)] as const).sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, PAPER.best).map(([id]) => id);
}
function shapeOf(book: Book, teams: Teams, id: number): Fact<Shape> {
  const d = book.day(id);
  const known = PAPER.shapes.find(([k, least]) => d[k] >= least)?.[0];
  return { key: known === 'touches' ? 'ball' : known ?? 'allround', fill: { ...dayFill(teams, id, d), n: countWord(known ? d[known] : 0) } };
}
/** "two goals, three marks and a tackle": the two or three things he did most of note. */
function dayWords(d: Day): string {
  const all: [number, string][] = [[d.goals, 'goal'], [d.marks, 'mark'], [d.spoils, 'spoil'], [d.taps, 'tap'], [d.tackles, 'tackle']];
  const parts = all.filter(([n]) => n > 0).slice(0, 3).map(([n, word]) => some(n, word));
  return parts.length ? list(parts) : plural(d.touches, 'touch', 'touches');
}
const dayFill = (teams: Teams, id: number, d: Day): ReportFill => ({ player: nameOf(teams, id), team: teams[sideOf(id)].name, done: dayWords(d) });

function extrasOf(history: readonly AussieEvent[], book: Book, teams: Teams): Fact<Extra>[] {
  const out: Fact<Extra>[] = [];
  for (const side of SIDES) {
    const line = book.score[side];
    if (line.behinds >= 4 && line.behinds >= line.goals + 2) out.push({ key: 'sprayed', fill: { team: teams[side].name, line: lineOf(book, side) } });
  }
  const drops = history.filter((e) => e.kind === 'drop').length;
  if (drops >= PAPER.drops) out.push({ key: 'drops', fill: { n: countWord(drops) } });
  const full = history.filter((e) => e.kind === 'out' && e.full).length;
  if (full >= PAPER.full) out.push({ key: 'full', fill: { n: countWord(full) } });
  const grabs = history.filter((e) => e.kind === 'mark' && e.grab && e.other !== null);
  const grab = grabs[grabs.length - 1];
  if (grab) out.push({ key: 'grab', fill: { player: nameOf(teams, grab.man!), on: nameOf(teams, grab.other!) } });
  return out;
}

/** Goals and marks: a swap is judged on those. */
const gotOf = (t: Tally): string | null => doneWords({ ...t, spoils: 0 });
/** What the swaps did, both ends of each: the coach's first, then the other side's. */
function magnetsOf(book: Book, teams: Teams, coach: Side): Fact<Magnet>[] {
  const out: Fact<Magnet>[] = [];
  for (const side of [coach, otherSide(coach)]) {
    const made = book.swaps.filter((s) => s.side === side);
    if (!made.length) {
      if (side === coach) out.push({ key: 'none', fill: { team: teams[side].name } });
      continue;
    }
    if (side !== coach) out.push({ key: 'theirs', fill: { team: teams[side].name } });
    const size = (s: Swap): number => s.ends.reduce((n, m) => n + m.own.goals * 6 + m.own.marks + [...m.foes.values()].reduce((k, t) => k + t.goals * 6 + t.marks, 0), 0);
    const told = made.filter((s) => !s.home).sort((a, b) => size(b) - size(a) || b.tick - a.tick).slice(0, side === coach ? PAPER.swaps.ours : PAPER.swaps.theirs).sort((a, b) => a.tick - b.tick);
    for (const swap of told) {
      out.push(...endsWords(swap, teams));
      const next = made[made.indexOf(swap) + 1];
      if (next?.home && next.ends.every((m) => swap.ends.some((x) => x.man === m.man))) out.push({ key: 'home', fill: {} });
    }
    if (made.length > told.length + 1) out.push({ key: 'more', fill: { team: teams[side].name, n: countWord(made.length) } });
  }
  return out;
}
function endsWords(swap: Swap, teams: Teams): Fact<Magnet>[] {
  const [a, b] = swap.ends;
  const when = whenOf(swap);
  const out: Fact<Magnet>[] = [];
  const { up, down } = endsOf(swap);
  if (up) {
    const done = gotOf(up.own);
    const fill = { player: nameOf(teams, up.man), when, done: done ?? '' };
    out.push({ key: swap.start ? (done ? 'start' : 'start:quiet') : up.own.goals ? 'up:goals' : done ? 'up:marks' : 'up:quiet', fill });
  } else out.push({ key: 'other', fill: { player: nameOf(teams, a.man), on: nameOf(teams, b.man), when: swap.start ? 'before the first bounce' : when, spot: spotName(a.now) } });
  if (down) {
    const foe = [...down.foes].sort(([, x], [, y]) => y.goals - x.goals || y.marks - x.marks)[0]?.[0] ?? down.met;
    const lost = doneBy(down, foe);
    out.push({ key: lost.goals ? 'down:goals' : lost.marks ? 'down:marks' : 'down:clean', fill: { foe: nameOf(teams, foe), on: nameOf(teams, down.man), lost: gotOf(lost) ?? '' } });
  }
  return out;
}
