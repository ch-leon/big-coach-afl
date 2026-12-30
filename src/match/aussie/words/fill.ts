// src/match/aussie/words/fill.ts — putting names and numbers into a line. Shared by the two in the box
// (commentary.ts) and the local paper (report.ts).
import { CENTRE, saidMetres } from '../ground';
import type { Vec } from '../../core/vec';

/** The longest line, names and all, that sits on one row of the strip on a phone. */
export const FIT_CHARS = 56;
/** The longest player and club names that budget allows for. */
export const NAME_FIT = { player: 10, team: 14 } as const;

/** What a line can ask for. One that asks for something the moment has not got is passed over. */
export interface Fill {
  player?: string | undefined;
  /** The other man in it: under him, on him, or the one it is meant for. */
  on?: string | undefined;
  /** The third man: whoever made the tackle, or the forward somebody walked away from. */
  by?: string | undefined;
  team?: string | undefined;
  other?: string | undefined;
  leader?: string | undefined;
  trailer?: string | undefined;
  hi?: string | undefined;
  lo?: string | undefined;
  /** Level: what they both have, in words. */
  each?: string | undefined;
  /** "one point", "nine points". */
  margin?: string | undefined;
  /** The side's score as a scoreboard has it: "3.2 (20)". */
  score?: string | undefined;
  /** A count in words. */
  n?: string | undefined;
  /** "forty-five", "fifty-two": metres in words. */
  dist?: string | undefined;
  /** "full forward". */
  spot?: string | undefined;
  /** "two marks and a goal". */
  done?: string | undefined;
}

const ONES = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
/** A count in words, under a hundred. */
export const countWord = (n: number): string => ONES[n] ?? (n < 100 ? TENS[Math.floor(n / 10)]! + (n % 10 ? `-${ONES[n % 10]!}` : '') : String(n));
const NTHS: Readonly<Record<number, string>> = { 1: 'first', 2: 'second', 3: 'third', 5: 'fifth', 8: 'eighth', 9: 'ninth', 12: 'twelfth' };
/** "third", "tenth", "twenty-first". */
export const nthWord = (n: number): string => NTHS[n] ?? (n < 20 ? `${countWord(n)}th` : n % 10 ? `${TENS[Math.floor(n / 10)]!}-${nthWord(n % 10)}` : `${TENS[n / 10]!.slice(0, -1)}ieth`);
/** "one point", "nine points". */
export const plural = (n: number, one: string, many = `${one}s`): string => `${countWord(n)} ${n === 1 ? one : many}`;
/** "a goal", "three marks". */
export const some = (n: number, one: string): string => (n === 1 ? `a ${one}` : plural(n, one));
/** A number from some text, always the same one (FNV-1a): the box and the paper both roll their dice from it. */
export function hashText(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}
/** Joined the way people talk: "a goal, two marks and a spoil". */
export const list = (parts: readonly string[]): string => (parts.length < 2 ? parts[0] ?? '' : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]!}`);
/** Metres as the card beside him has them, so the two never argue. */
export const distWords = (metres: number): string => countWord(Math.max(1, saidMetres(metres)));

/** How far off straight in front a place is: 0 in the corridor, 1 on the goal line. */
export const wideness = (at: Vec, metres: number): number => (metres > 0 ? Math.min(1, Math.abs(at.y - CENTRE.y) / metres) : 0);

/** The line with its names in and a capital first; null when it asks for something `fill` has not got. */
export function fillLine(line: string, fill: Readonly<Fill> | Readonly<Record<string, string>>): string | null {
  let whole = true;
  const text = line.replace(/\{(\w+)\}/g, (_, k: string) => {
    const v = (fill as Readonly<Record<string, string | undefined>>)[k];
    if (!v) whole = false;
    return v ?? '';
  });
  // A count can open a sentence in the middle of a line as well as at its start; three dots only pause one.
  return whole ? text.replace(/(^|(?<!\.\.)[.!?] )([a-z])/g, (_, gap: string, c: string) => gap + c.toUpperCase()) : null;
}
