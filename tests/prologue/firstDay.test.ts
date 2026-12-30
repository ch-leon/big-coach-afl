import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { __setCommercial } from '../../src/commercial/flags';
import { __resetDemo, demoBlocked } from '../../src/commercial/demo';
import { __resetEntitlementService, getEntitlementService } from '../../src/commercial/entitlements';
import { bus } from '../../src/core/events';
import { getState } from '../../src/core/state';
import { advanceUntil } from '../../src/core/advance';
import { advanceWeek, advanceWeeks, withFastForward, clearTickHooks, clearHeldWeek } from '../../src/core/time';
import { registerFixturesSystem } from '../../src/systems/fixtures';
import { registerPlayerMatchSystem } from '../../src/systems/matchday';
import { STARTING_FACILITIES } from '../../src/data/facility';
import { save } from '../../src/core/save';
import { buildFacility, validCells } from '../../src/world/placement';
import { discoveredFreeAgents } from '../../src/systems/playerCareer';
import { prepareSigning, signPlayer } from '../../src/systems/freeagency';
import { localClub, localStore, reopen } from './local';

beforeEach(() => { localStore(); });
afterEach(() => {
  clearHeldWeek();
  clearTickHooks();
  bus.clear();
  __setCommercial(null);
  __resetDemo();
  __resetEntitlementService();
  vi.unstubAllGlobals();
});

it.each(['', 'build', 'sign', 'build sign', 'sign build'])('allows Round 1 after [%s], then gates every Week 2 path', async choices => {
  const won = choices.startsWith('build');
  const start = await localClub(won);
  expect(start.pack).toBe('au');
  expect(start.squad.length).toBeGreaterThan(9);
  expect(start.facilities).toHaveLength(0);
  expect(start.unlocks?.facilities).toEqual([...STARTING_FACILITIES]);
  expect(start.roguelite).toBeUndefined();
  expect(start.cardWeek).toBeUndefined();
  expect(start.prologue?.ending).toBe(won ? 'champion' : 'sacked');
  expect(start.competitions?.leagueCareer?.access).toHaveLength(1);
  expect(demoBlocked()).toBe(false);
  let club = reopen();
  let cash = club.money;
  for (const choice of choices.split(' ').filter(Boolean)) {
    if (choice === 'build') {
      const { x, y } = validCells(club, 'trainingPaddock')[0]!;
      const placed = buildFacility('trainingPaddock', x, y);
      expect(placed).toBeTruthy();
      cash -= placed!.constructionSpend!;
    } else {
      const player = discoveredFreeAgents(club).find(p => prepareSigning(club, p.id, true).ok)!;
      const quote = prepareSigning(club, player.id, true);
      if (!quote.ok) throw new Error(quote.message);
      expect(signPlayer(club, player.id, { intoLineup: true }).ok).toBe(true);
      cash -= quote.fee;
    }
    save(getState());
    club = reopen();
    expect(club.money).toBe(cash);
    expect(demoBlocked()).toBe(false);
  }
  expect(club.facilities).toHaveLength(Number(choices.includes('build')));
  expect(club.squad).toHaveLength(start.squad.length + Number(choices.includes('sign')));
  registerFixturesSystem();
  registerPlayerMatchSystem();
  const done = vi.fn();
  const remove = bus.on('commercial:demoEnded', done);
  try {
    advanceWeeks(1);
    expect(done).not.toHaveBeenCalled();
    const after = reopen();
    expect(after.week).toBe(2);
    expect(after.prologue).toEqual(club.prologue);
    expect(after.league.ladder.every(row => row.played === 1)).toBe(true);
    expect(after.competitions!.calendar!.slots).toHaveLength(21);
    expect(after.competitions!.instances.flatMap(i => i.fixtures).some(f =>
      f.stageId === 'regular' && f.round === 1 && f.slot === 1 && [f.homeId, f.awayId].includes(after.clubId) && f.status === 'completed')).toBe(true);
    expect(demoBlocked()).toBe(true);
    advanceWeek();
    advanceWeeks(4);
    withFastForward(advanceWeek);
    const run = await advanceUntil({ kind: 'weeks', weeks: 3 }, async () => {});
    expect(run).toMatchObject({ weeksPlayed: 0, stop: { kind: 'demo' } });
    expect(done).toHaveBeenCalledTimes(4);
    expect(getState()).toEqual(after);
    await getEntitlementService().purchase('standard');
    expect(demoBlocked()).toBe(false);
    expect(reopen()).toEqual(after);
  } finally { remove(); }
}, 25000);
