// src/match/aussie/words/names.ts — who a ManView id is, from the team sheets alone: twelve home men in
// the order of their sheet, then twelve away.
import type { Side } from '../ground';
import { ON_GROUND, startBoard, type Footballer, type TeamSheet } from '../sheets';

export type Teams = Readonly<Record<Side, TeamSheet>>;
export const SIDES: readonly Side[] = ['home', 'away'];
export const sideOf = (id: number): Side => (id < ON_GROUND ? 'home' : 'away');
export const footballer = (teams: Teams, id: number): Footballer => teams[sideOf(id)].men[id % ON_GROUND]!;
/** The spot each man (ManView id) runs out on, before anybody touches a magnet. */
export const startSpots = (teams: Teams): number[] => SIDES.flatMap((side) => {
  const board = startBoard(teams[side]);
  return board.map((_, who) => board.indexOf(who));
});
export const nameOf = (teams: Teams, id: number): string => footballer(teams, id).name;
