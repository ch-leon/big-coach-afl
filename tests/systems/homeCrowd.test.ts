import { beforeEach, describe, expect, it } from 'vitest';
import { bus } from '../../src/core/events';
import { getState, type Fixture, type GameState } from '../../src/core/state';
import { setCareerNamespace } from '../../src/core/storage/local';
import { closedGatesFlag } from '../../src/data/events';
import { SUPPORTER_MILESTONES } from '../../src/data/supporters';
import { HOME_CROWD } from '../../src/data/supporters';
import { HOME_CROWD_STEPS, homeCrowdLift, homeCrowdPoints, nextHomeCrowdStep, withHomeCrowd } from '../../src/systems/homeCrowd';
import { resolveLineup } from '../../src/systems/lineup';
import { playerMatchSheet } from '../../src/systems/playerMatchSheet';
import { homeCrowdText } from '../../src/ui/screens/supporters';
import { leagueCareer, playSlot } from '../helpers/clubLoopCareer';
import { clone, installCupTestHooks } from '../helpers/openCupCareer';

installCupTestHooks();
beforeEach(() => setCareerNamespace(null));

/** The club's first match at home or away, as the match system hands it over. */
function game(s: GameState, home: boolean): Fixture {
  for (const instance of s.competitions!.instances) {
    const f = instance.fixtures.find(x => (home ? x.homeId : x.awayId) === s.clubId && !x.neutral);
    if (f) return { id: f.id, competitionId: instance.id, round: f.round, homeId: f.homeId, awayId: f.awayId, slot: f.slot! };
  }
  throw new Error('no fixture');
}
const sheet = (s: GameState) => playerMatchSheet(s, resolveLineup(s.lineup, s.squad), new Set());
const boosts = (s: GameState, f: Fixture) => withHomeCrowd(s, f, sheet(s)).roster!.map(p => p.boost ?? 0);

describe('the home crowd', () => {
  it('lifts by the count, and its steps sit on milestones the coach can see', () => {
    expect([330, 1200, 1799, 1800, 2999, 3000, 3300].map(homeCrowdPoints)).toEqual([1, 1, 1, 2, 2, 3, 3]);
    expect(nextHomeCrowdStep(1200)).toMatchObject({ supporters: 1800, points: 2 });
    expect(nextHomeCrowdStep(1800)).toMatchObject({ supporters: 3000, points: 3 });
    expect(nextHomeCrowdStep(3300)).toBeUndefined();
    const milestones = SUPPORTER_MILESTONES.map(m => m.supporters);
    for (const step of HOME_CROWD_STEPS.slice(1)) expect(milestones).toContain(step.supporters);
  });

  it('gives every starter of the home side the lift, and slips back with the count', async () => {
    await leagueCareer();
    const s = getState();
    const home = game(s, true);
    expect(boosts({ ...s, reputation: 50 }, home)).toEqual(Array(9).fill(2));
    expect(boosts({ ...s, reputation: 90 }, home)).toEqual(Array(9).fill(3));
    expect(boosts({ ...s, reputation: 49 }, home)).toEqual(Array(9).fill(1));
    expect(homeCrowdLift({ ...s, reputation: 90 }, game(s, false))).toBe(HOME_CROWD.rival);
  });

  it('adds to a man’s own boost and leaves the sheet it was given alone', async () => {
    await leagueCareer();
    const s = getState();
    const own = sheet(s);
    own.roster![0] = { ...own.roster![0]!, boost: 6 };
    const before = structuredClone(own);
    expect(withHomeCrowd(s, game(s, true), own).roster!.slice(0, 2).map(p => p.boost)).toEqual([7, 1]);
    expect(own).toEqual(before);
  });

  it('is quiet on neutral ground, behind closed gates and outside Management', async () => {
    await leagueCareer();
    const s = getState();
    const home = game(s, true);
    const neutral = clone(s);
    neutral.competitions!.instances.find(i => i.id === home.competitionId)!.fixtures.find(f => f.id === home.id)!.neutral = true;
    expect(homeCrowdLift(neutral, home)).toBe(0);
    const closed = clone(s);
    closed.eventDeck.flags.push(closedGatesFlag(s.season, home.slot!));
    expect(homeCrowdLift(closed, home)).toBe(0);
    const { competitions: _, ...old } = s;
    const legacy = old as GameState;
    const own = sheet(s);
    expect(withHomeCrowd(legacy, home, own)).toBe(own);
  });

  it('reaches the match that kicks off, home and away', async () => {
    await leagueCareer();
    const seen = new Set<boolean>();
    const off = bus.on('match:started', ({ fixture, home, away }) => {
      const lift = homeCrowdLift(getState(), fixture);
      expect(home.roster!.map(p => p.boost ?? 0)).toEqual(home.roster!.map(() => lift));
      expect(away.roster!.some(p => p.boost)).toBe(false);
      if (lift) seen.add(fixture.homeId === getState().clubId);
    });
    for (let week = 0; week < 12 && seen.size < 2; week++) playSlot();
    off();
    expect(seen.size).toBe(2);
  });

  it('tells the coach today’s lift and the next one', () => {
    expect(homeCrowdText(1200)).toBe("The crowd: at home your starters get +1 to their four main stats. At 1,800 supporters it's +2. Match cash doesn't change.");
    expect(homeCrowdText(3000)).toBe("The crowd: at home your starters get +3 to their four main stats. Match cash doesn't change.");
  });
});
