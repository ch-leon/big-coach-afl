import { FACILITY_CATALOG } from '../data/facility';
import type { GameState, Objective } from '../core/state';

/** How many facilities can still exist, keeping legacy duplicate buildings in the count. */
export function boardBuildCapacity(state: Pick<GameState, 'facilities'>): number {
  const duplicates = state.facilities.length - new Set(state.facilities.map(f => f.defId)).size;
  return Object.keys(FACILITY_CATALOG).length + duplicates;
}

/** A build objective is active when its saved/current capacity can still contain it. */
export function isBoardObjectiveActive(o: Objective, state: Pick<GameState, 'facilities'>): boolean {
  return o.kind !== 'build' || o.target <= (o.buildCapacity ?? boardBuildCapacity(state));
}

/** Objectives the board can still judge, including targets saved by older versions. */
export function activeBoardObjectives(state: Pick<GameState, 'facilities' | 'objectives'>): Objective[] {
  return state.objectives.filter(o => isBoardObjectiveActive(o, state));
}
