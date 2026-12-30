// src/match/aussie/words/report.ts — the local paper: a headline, three short paragraphs and the two lists
// everybody turns to first, goals and best. Pure: the same match always gets the same paper. What happened
// and how comes first and the magnets second, because a card may only have room for those two.
import { makeRng } from '../../../utils/rng';
import type { Side } from '../ground';
import type { AussieEvent, AussieSnapshot } from '../snapshot';
import { fillLine, hashText } from './fill';
import { nameOf, SIDES, type Teams } from './names';
import { reportFacts, type Facts, type ReportFill } from './reportFacts';
import { EXTRAS, HEADLINES, MAGNETS, MEN, OPENERS, RIVALS, SWINGS } from './reportLines';

export interface MatchReport { head: string; lines: string[] }

export function matchReport(history: readonly AussieEvent[], teams: Teams, coach: Side, last: AussieSnapshot): MatchReport {
  const f = reportFacts(history, teams, coach, last);
  const issue = hashText(`${teams.home.name}:${teams.away.name}:${last.tick}:${f.book.scores.map((s) => s.tick).join()}`);
  const write = (from: string, lines: readonly string[], fill: ReportFill): string => {
    const text = fillLine(makeRng(hashText(`${issue}:${from}`)).pick(lines), fill);
    if (text === null) throw new Error(`The paper has a blank it cannot fill: ${from}`);
    return text;
  };
  // It is this club's paper: a line about one side is about them, win or lose.
  const { leader } = f.book;
  const [us, them] = leader === coach ? ['{winners}', '{losers}'] : ['{losers}', '{winners}'];
  const ours = (l: string): boolean => l.includes(us!) || !l.includes(them!);
  const extra = f.extras[issue % Math.max(1, f.extras.length)];
  const swing = f.swing && !(f.swing.key === 'front' && f.story.key === 'last') ? f.swing : null;
  return {
    head: write(`head:${f.story.key}`, HEADLINES[f.story.key].filter(ours), f.story.fill),
    lines: [
      [write(`open:${f.story.key}`, OPENERS[f.story.key], f.story.fill), ...(swing ? [write(`swing:${swing.key}`, whole(SWINGS[swing.key], swing.fill), swing.fill)] : [])].join(' '),
      f.magnets.map((m, i) => write(`magnet:${m.key}:${i}`, MAGNETS[m.key], m.fill)).join(' '),
      [write(`man:${f.man.key}`, MEN[f.man.key], f.man.fill), write('rival', RIVALS, f.rival), ...(extra ? [write(`extra:${extra.key}`, EXTRAS[extra.key], extra.fill)] : [])].join(' '),
      goals(f, teams),
      `Best. ${SIDES.map((s) => `${teams[s].name}: ${f.best[s].map((id) => nameOf(teams, id)).join(', ')}.`).join(' ')}`,
    ],
  };
}

/** The lines that ask for nothing the match has not got: a rushed behind belongs to nobody. */
const whole = (lines: readonly string[], fill: ReportFill): readonly string[] => lines.filter((l) => fillLine(l, fill) !== null);

/** "Goals. Coolibah Flat: Mercer 2, Farr." Most first. */
function goals({ book }: Facts, teams: Teams): string {
  const of = (side: Side): string => {
    const got = new Map<number, number>();
    for (const s of book.scores) if (s.side === side && s.goal && s.man !== null) got.set(s.man, (got.get(s.man) ?? 0) + 1);
    return [...got].sort((a, b) => b[1] - a[1]).map(([id, n]) => nameOf(teams, id) + (n > 1 ? ` ${n}` : '')).join(', ') || 'none';
  };
  return `Goals. ${SIDES.map((s) => `${teams[s].name}: ${of(s)}.`).join(' ')}`;
}
