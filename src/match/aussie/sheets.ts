// src/match/aussie/sheets.ts — who plays: the seven positions, the twelve spots on the
// magnet board, the ratings worked out from six stats and a height (spec §3), and the two
// preset sides A1 is watched with.
import { AUSSIE } from './knobs';

export type Position = 'key-defender' | 'small-defender' | 'ruck' | 'midfielder' | 'wing' | 'small-forward' | 'key-forward';
export const POSITION_NAME: Record<Position, string> = {
  'key-defender': 'Key defender', 'small-defender': 'Small defender', ruck: 'Ruck', midfielder: 'Midfielder',
  wing: 'Wing', 'small-forward': 'Small forward', 'key-forward': 'Key forward',
};

export interface Stats { speed: number; strength: number; stamina: number; handling: number; kicking: number; footyIQ: number }
export interface Footballer { num: number; name: string; position: Position; cm: number; stats: Stats }

/** A place on the magnet board, from the side's own goal line; `opponent` is the spot it stands on. */
export interface Spot { name: string; short: string; position: Position; x: number; y: number; opponent: number }
export const SPOTS: readonly Spot[] = [
  { name: 'Full back', short: 'FB', position: 'key-defender', x: 14, y: 36, opponent: 11 },
  { name: 'Centre half-back', short: 'CHB', position: 'key-defender', x: 30, y: 42, opponent: 10 },
  { name: 'Back pocket', short: 'BP', position: 'small-defender', x: 18, y: 56, opponent: 8 },
  { name: 'Half-back', short: 'HB', position: 'small-defender', x: 28, y: 18, opponent: 9 },
  { name: 'Ruck', short: 'R', position: 'ruck', x: 50, y: 38, opponent: 4 },
  { name: 'Centre', short: 'C', position: 'midfielder', x: 46, y: 28, opponent: 5 },
  { name: 'Rover', short: 'RV', position: 'midfielder', x: 46, y: 50, opponent: 6 },
  { name: 'Wing', short: 'W', position: 'wing', x: 50, y: 11, opponent: 7 },
  { name: 'Forward pocket', short: 'FP', position: 'small-forward', x: 82, y: 56, opponent: 2 },
  { name: 'Half-forward', short: 'HF', position: 'small-forward', x: 72, y: 18, opponent: 3 },
  { name: 'Centre half-forward', short: 'CHF', position: 'key-forward', x: 70, y: 42, opponent: 1 },
  { name: 'Full forward', short: 'FF', position: 'key-forward', x: 86, y: 36, opponent: 0 },
];
export const ON_GROUND = SPOTS.length;

const RELATED: readonly (readonly [Position, Position])[] = [
  ['key-defender', 'key-forward'], ['key-defender', 'ruck'], ['key-forward', 'ruck'],
  ['small-defender', 'small-forward'], ['midfielder', 'wing'],
];
/** How much of himself a man brings to a spot, 0 to 1. */
export function fitAt(own: Position, spot: Position): number {
  const { natural, related, unrelated } = AUSSIE.fit;
  if (own === spot) return natural / 100;
  return (RELATED.some(([a, b]) => (a === own && b === spot) || (b === own && a === spot)) ? related : unrelated) / 100;
}

export interface Ratings { aerial: number; ruck: number; ground: number; delivery: number; pressure: number; kicking: number; handling: number; iq: number }
/** The worked-out ratings (§3.2). Fit scales the stats; height is added after, so it counts once. */
export function ratingsAt(f: Footballer, spot: Position): Ratings {
  const fit = fitAt(f.position, spot);
  const { speed, strength, handling, kicking, footyIQ } = f.stats;
  const h = AUSSIE.height;
  const tall = Math.max(-h.cap, Math.min(h.cap, (f.cm - h.from) * h.perCm));
  return {
    aerial: ((handling + strength) / 2) * fit + tall,
    ruck: ((strength + footyIQ) / 2) * fit + tall,
    ground: ((speed + handling) / 2) * fit,
    delivery: ((kicking + footyIQ) / 2) * fit,
    pressure: ((speed + strength) / 2) * fit,
    kicking: kicking * fit, handling: handling * fit, iq: footyIQ * fit,
  };
}

/** A sleeveless guernsey, short shorts and long socks. Colours are 0xrrggbb. */
export type Guernsey = 'sash' | 'vee' | 'hoops' | 'stripes' | 'yoke' | 'plain';
export interface Kit { design: Guernsey; main: number; trim: number; /** The number on his back. */ ink: number; shorts: number; socks: number; sockTrim: number }

export interface TeamSheet {
  id: string;
  name: string;
  short: string;
  kit: Kit;
  /** One line for the menu: what they are like. */
  about: string;
  /** Twelve men, listed on the spots they are cut out for. */
  men: readonly Footballer[];
  /** Pairs of them (by place) who run out on each other's magnets: somebody picked the side in a hurry, and it is there for a coach to see. */
  starts?: readonly (readonly [number, number])[];
}
/** The board a side runs out with: the man (place) on each spot. */
export function startBoard(t: TeamSheet): number[] {
  const board = t.men.map((_, i) => i);
  for (const [a, b] of t.starts ?? []) {
    const [x, y] = [board.indexOf(a), board.indexOf(b)];
    [board[x], board[y]] = [b, a];
  }
  return board;
}

const man = (num: number, name: string, position: Position, cm: number, speed: number, strength: number, stamina: number, handling: number, kicking: number, footyIQ: number): Footballer =>
  ({ num, name, position, cm, stats: { speed, strength, stamina, handling, kicking, footyIQ } });

/**
 * The first-Saturday matchup from the whole-game plan: your best player is a key defender
 * who takes pack marks, and theirs are one tall forward and a dangerous crumber. Your own
 * full forward is honest and no more, which is what makes the swing worth weighing.
 */
export const TEAMS: Record<string, TeamSheet> = {
  local: {
    id: 'local', name: 'Coolibah Flat', short: 'COO', about: 'One great mark, eleven honest triers.',
    kit: { design: 'sash', main: 0xf2c230, trim: 0x1d2a57, ink: 0x1d2a57, shorts: 0x1d2a57, socks: 0x1d2a57, sockTrim: 0xf2c230 },
    men: [
      man(5, 'Walsh', 'key-defender', 198, 57, 80, 62, 84, 66, 68),
      man(12, 'Doolan', 'key-defender', 193, 54, 64, 60, 61, 55, 60),
      man(17, 'Pike', 'small-defender', 180, 66, 50, 64, 60, 58, 60),
      man(24, 'Rahimi', 'small-defender', 183, 68, 48, 66, 61, 64, 62),
      man(20, 'Osborne', 'ruck', 202, 48, 68, 60, 57, 50, 60),
      man(8, 'Tran', 'midfielder', 181, 67, 54, 70, 66, 63, 66),
      man(3, 'Kelleher', 'midfielder', 184, 64, 58, 68, 62, 62, 64),
      man(14, 'Bishop', 'wing', 182, 72, 46, 72, 60, 64, 58),
      man(33, 'Nolan', 'small-forward', 176, 70, 45, 62, 63, 62, 62),
      man(27, 'Farr', 'small-forward', 179, 67, 47, 60, 60, 63, 60),
      man(9, 'Mercer', 'key-forward', 192, 57, 60, 58, 60, 62, 58),
      man(31, 'Hogan', 'key-forward', 194, 52, 57, 56, 47, 54, 54),
    ],
    starts: [[1, 10], [7, 8]],
  },
  mallee: {
    id: 'mallee', name: 'Mallee Towers', short: 'MAL', about: 'Long kicks to tall men, and a pest at their feet.',
    kit: { design: 'vee', main: 0x8e1f3b, trim: 0xf4f1e6, ink: 0xf4f1e6, shorts: 0xf4f1e6, socks: 0x8e1f3b, sockTrim: 0xf4f1e6 },
    men: [
      man(2, 'Grange', 'key-defender', 195, 55, 65, 60, 62, 58, 61),
      man(16, 'Sutter', 'key-defender', 192, 56, 60, 60, 50, 57, 60),
      man(29, 'Lyle', 'small-defender', 181, 66, 50, 64, 59, 58, 59),
      man(11, 'Amato', 'small-defender', 180, 67, 50, 64, 61, 60, 60),
      man(22, 'Whelan', 'ruck', 204, 49, 68, 60, 58, 54, 62),
      man(7, 'Dunne', 'midfielder', 183, 66, 58, 68, 64, 63, 64),
      man(4, 'Sato', 'midfielder', 179, 69, 51, 70, 66, 63, 65),
      man(18, 'Craig', 'wing', 184, 70, 48, 72, 59, 62, 58),
      man(1, 'Vella', 'small-forward', 174, 78, 46, 66, 76, 64, 68),
      man(25, 'Boyd', 'small-forward', 181, 66, 49, 60, 60, 61, 59),
      man(10, 'Rourke', 'key-forward', 191, 60, 53, 60, 53, 60, 57),
      man(23, 'Stamatis', 'key-forward', 200, 54, 74, 58, 74, 64, 62),
    ],
    starts: [[10, 11], [5, 8], [7, 9], [3, 6]],
  },
  even: {
    id: 'even', name: 'Level Sixties', short: 'LVL', about: 'Sixty at everything. For testing.',
    kit: { design: 'hoops', main: 0x2f7dd1, trim: 0xffffff, ink: 0xffffff, shorts: 0x14284d, socks: 0x2f7dd1, sockTrim: 0xffffff },
    men: SPOTS.map((s, i) => man(i + 1, `Sixty ${i + 1}`, s.position, 190, 60, 60, 60, 60, 60, 60)),
  },
  even2: {
    id: 'even2', name: 'Square Sixties', short: 'SQR', about: 'Sixty at everything, in orange.',
    kit: { design: 'stripes', main: 0xe2572b, trim: 0x201a2b, ink: 0xffffff, shorts: 0x201a2b, socks: 0x201a2b, sockTrim: 0xe2572b },
    men: SPOTS.map((s, i) => man(i + 1, `Square ${i + 1}`, s.position, 190, 60, 60, 60, 60, 60, 60)),
  },
};
export const DEFAULT_HOME = 'local';
export const DEFAULT_AWAY = 'mallee';
