// The home crowd's lift: the side playing at its own ground gets a point or
// more on each starter's four shown stats, in the match only. The player's grows with
// his supporters; every rival has the same small one. Club loop careers only,
// where the coach can see the count and grow it. Pure.
import type { Fixture, GameState } from '../core/state';
import { HOME_CROWD } from '../data/supporters';
import type { TeamSheet } from '../sim/events';
import { clubLoopOn } from './clubLoopRules';
import { homeGate } from './economy';
import { supporterCount } from './supporters';

/** The player's lift by supporters, lowest first. The last step reached applies, and slips back if the count does. */
export const HOME_CROWD_STEPS = [
  { supporters: 0, get points() { return HOME_CROWD.start; } },
  { supporters: 1800, get points() { return HOME_CROWD.song; } },
  { supporters: 3000, get points() { return HOME_CROWD.town; } },
];

/** The player's lift at home with this many supporters. */
export function homeCrowdPoints(supporters: number): number {
  return HOME_CROWD_STEPS.reduce((points, step) => (supporters >= step.supporters ? step.points : points), 0);
}

/** The next step up from this many supporters, or undefined at the top. */
export function nextHomeCrowdStep(supporters: number): { supporters: number; points: number } | undefined {
  return HOME_CROWD_STEPS.find(step => step.supporters > supporters);
}

/** What the home side of the player's `fixture` gets: 0 on neutral ground, or for his own club behind closed gates. */
export function homeCrowdLift(state: GameState, fixture: Fixture): number {
  if (!clubLoopOn(state)) return 0;
  const saved = state.competitions?.instances.find(i => i.id === fixture.competitionId)?.fixtures.find(f => f.id === fixture.id);
  if (saved?.neutral) return 0;
  if (fixture.homeId !== state.clubId) return HOME_CROWD.rival;
  return homeGate(state, fixture).attendance > 0 ? homeCrowdPoints(supporterCount(state.reputation)) : 0;
}

/** The home sheet with the lift on every starter, on top of any boost of his own (the twins). */
export function withHomeCrowd(state: GameState, fixture: Fixture, home: TeamSheet): TeamSheet {
  const lift = homeCrowdLift(state, fixture);
  if (!lift || !home.roster) return home;
  return { ...home, roster: home.roster.map(p => ({ ...p, boost: (p.boost ?? 0) + lift })) };
}
