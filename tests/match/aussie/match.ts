// A whole seeded match as its snapshots, played once a file and shared: what the view, the words and
// the sound are tested on. Do not pin a seed to exact events; look for the first of what you need.
import { TEAMS } from '../../../src/match/aussie/sheets';
import { AussieSim } from '../../../src/match/aussie/sim';
import type { AussieEvent, AussieSnapshot } from '../../../src/match/aussie/snapshot';

export const teams = { home: TEAMS.local!, away: TEAMS.mallee! };
const played = new Map<number, AussieSnapshot[]>();
export function ticksOf(seed: number): AussieSnapshot[] {
  let out = played.get(seed);
  if (!out) {
    const sim = new AussieSim(teams.home, teams.away, seed);
    out = [sim.snapshot()];
    while (!sim.finished) {
      sim.step();
      out.push(sim.snapshot());
    }
    played.set(seed, out);
  }
  return out;
}
export const eventsTo = (seed: number, tick = Infinity): AussieEvent[] => ticksOf(seed).filter((s) => s.tick <= tick).flatMap((s) => [...s.events]);
