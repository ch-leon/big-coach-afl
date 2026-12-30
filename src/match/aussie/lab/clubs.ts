// src/match/aussie/lab/clubs.ts — who can be picked for the lab. Two clubs come from sheets.ts and two
// more from the whole-game plan, each pushed into its own shape so they play differently and not only
// better or worse: Bay Sprinters are small and quick and hopeless under a high ball, Foundry West can
// defend all day and cannot kick straight. The sides rated sixty at everything are for testing.
//
// The id is all a link or a Flag carries, so an id has to mean the same twelve men every time.
import type { Side } from '../ground';
import { ratingsAt, SPOTS, TEAMS, type Footballer, type Position, type TeamSheet } from '../sheets';

type Six = readonly [speed: number, strength: number, stamina: number, handling: number, kicking: number, footyIQ: number];
const man = (num: number, name: string, position: Position, cm: number, [speed, strength, stamina, handling, kicking, footyIQ]: Six): Footballer =>
  ({ num, name, position, cm, stats: { speed, strength, stamina, handling, kicking, footyIQ } });

const bay: TeamSheet = {
  id: 'bay', name: 'Bay Sprinters', short: 'BAY', about: 'Handballs, wings, and never stop.',
  kit: { design: 'hoops', main: 0x35b7c4, trim: 0xf6f3ea, ink: 0x14324a, shorts: 0x14324a, socks: 0xf6f3ea, sockTrim: 0x35b7c4 },
  men: [
    man(6, 'Tull', 'key-defender', 191, [63, 58, 66, 60, 60, 64]),
    man(19, 'Okafor', 'key-defender', 190, [66, 57, 66, 61, 58, 60]),
    man(28, 'Lim', 'small-defender', 176, [74, 45, 70, 64, 61, 62]),
    man(13, 'Harlow', 'small-defender', 179, [73, 46, 70, 63, 63, 62]),
    man(35, 'Bauer', 'ruck', 197, [58, 60, 70, 60, 54, 62]),
    man(2, 'Petrakis', 'midfielder', 177, [73, 48, 72, 69, 60, 67]),
    man(15, 'Moss', 'midfielder', 180, [70, 50, 76, 65, 58, 64]),
    man(10, 'Adeyemi', 'wing', 181, [84, 45, 80, 68, 63, 62]),
    man(4, 'Quill', 'small-forward', 172, [79, 42, 70, 71, 63, 66]),
    man(21, 'Santos', 'small-forward', 175, [76, 46, 68, 71, 62, 63]),
    man(17, 'Byrne', 'key-forward', 188, [67, 51, 66, 61, 63, 60]),
    man(40, 'Fitch', 'key-forward', 190, [74, 41, 70, 47, 62, 62]),
  ],
  starts: [[1, 10], [7, 9], [2, 5]],
};

const foundry: TeamSheet = {
  id: 'foundry', name: 'Foundry West', short: 'FWT', about: 'Hard to get past, and harder to watch in front of goal.',
  kit: { design: 'yoke', main: 0x4a3f86, trim: 0xd5d9e2, ink: 0xd5d9e2, shorts: 0x23203a, socks: 0x4a3f86, sockTrim: 0xd5d9e2 },
  men: [
    man(25, 'Vaughan', 'key-defender', 195, [54, 71, 64, 66, 53, 68]),
    man(1, 'Marchetti', 'key-defender', 197, [53, 74, 64, 68, 54, 70]),
    man(30, 'Lowe', 'small-defender', 183, [66, 60, 68, 63, 54, 68]),
    man(7, 'Siddiqui', 'small-defender', 184, [67, 58, 68, 64, 56, 68]),
    man(18, 'Stubbings', 'ruck', 205, [45, 76, 62, 55, 46, 60]),
    man(11, 'Reddy', 'midfielder', 185, [61, 66, 68, 61, 57, 64]),
    man(23, 'Kowal', 'midfielder', 186, [60, 68, 68, 60, 55, 63]),
    man(9, 'Pham', 'wing', 180, [69, 50, 72, 61, 59, 62]),
    man(5, 'Dewar', 'small-forward', 178, [67, 52, 64, 60, 55, 58]),
    man(33, 'Ferro', 'small-forward', 181, [64, 54, 62, 58, 56, 58]),
    man(44, 'Tamati', 'key-forward', 196, [50, 70, 58, 60, 52, 56]),
    man(12, 'Bligh', 'key-forward', 193, [54, 54, 58, 50, 56, 56]),
  ],
  starts: [[1, 10], [2, 6], [7, 9]],
};

const CLUBS: Readonly<Record<string, TeamSheet>> = { local: TEAMS.local!, mallee: TEAMS.mallee!, bay, foundry, even: TEAMS.even!, even2: TEAMS.even2! };
/** The menu's, and the ones a developer can ask for as well. */
export const CLUB_IDS = ['local', 'mallee', 'bay', 'foundry'] as const;
/** What the menu has room to say about each. */
export const SAY: Readonly<Record<(typeof CLUB_IDS)[number], string>> = {
  local: 'One great mark, eleven triers.', mallee: 'Long kicks to tall men.', bay: 'Quick hands. Never stop.', foundry: 'A brick wall. Kicks like one.',
};
export const ALL_IDS: readonly string[] = Object.keys(CLUBS);
export const isClub = (id: string): boolean => ALL_IDS.includes(id);
export const club = (id: string): TeamSheet => CLUBS[id] ?? CLUBS.local!;

/** Both sheets. A club against itself is the firsts and the seconds, the seconds in a clash strip. */
export function clubMatch(home: string, away: string): Record<Side, TeamSheet> {
  const h = club(home);
  const a = club(away);
  if (h !== a) return { home: h, away: a };
  const { main, trim, shorts } = a.kit;
  const kit = { ...a.kit, main: 0xf3efe4, trim: main === 0xf3efe4 ? trim : main, ink: shorts, shorts: main, socks: 0xf3efe4, sockTrim: main };
  return { home: h, away: { ...a, id: `${a.id}-2`, name: `${a.name.split(' ')[0]} Seconds`, short: `${a.short.slice(0, 2)}2`, kit } };
}

/** The man you would want under a high ball: his place on the sheet. */
export function bestMark(t: TeamSheet): number {
  const aerial = t.men.map((m, i) => ratingsAt(m, SPOTS[i]!.position).aerial);
  return aerial.indexOf(Math.max(...aerial));
}
