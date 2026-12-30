// What a new building or a settled week opens, and the card that says so
// (docs/specs/reward-moments.md, "Now open").
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bus } from '../../src/core/events';
import { getState, setState, type GameState } from '../../src/core/state';
import { FACILITY_CATALOG, type FacilityDefId } from '../../src/data/facility';
import { __setStorage, __unlockSaves, setActiveSlot } from '../../src/core/save';
import { clearHeldWeek, clearSeasonHooks, clearTickHooks } from '../../src/core/time';
import { noticeSettled } from '../../src/systems/noticeSubjects';
import { sponsorUnlockNotices } from '../../src/systems/sponsors';
import { currentOffer, offerBuild, UNDO_MS } from '../../src/systems/undo';
import { closeModal, dialogOpen } from '../../src/ui/dom';
import { buildingOpened, buildingUpgraded, nextOpening, openingsBaseline } from '../../src/ui/nowOpen';
import { initRewardMoments, openRewardMoments } from '../../src/ui/rewardMoment';
import { leagueCareer } from '../helpers/clubLoopCareer';
import { stubDocument } from './stubDom';

beforeEach(async () => {
  stubDocument();
  const bytes = new Map<string, string>();
  __setStorage({ getItem: k => bytes.get(k) ?? null, setItem: (k, v) => { bytes.set(k, v); }, removeItem: k => { bytes.delete(k); } });
  __unlockSaves();
  setActiveSlot(1);
  await leagueCareer(42);
});
afterEach(() => {
  closeModal(); vi.useRealTimers(); vi.unstubAllGlobals();
  clearHeldWeek(); clearTickHooks(); clearSeasonHooks(); bus.clear(); __setStorage(null);
});

const placed = (defId: FacilityDefId) => ({ id: `f-${defId}`, defId, level: 1 as const, x: 0, y: 0 });
const tiles = (defId: FacilityDefId): string[] => buildingOpened(getState(), placed(defId))?.prizes.map(p => `${p.value}: ${p.label}`) ?? [];

describe('a new building', () => {
  it('names what it opens, with a door to it', () => {
    expect(tiles('coachsOffice')).toEqual(['4 match calls: Shift, Rush, Offload, Gang tackle', 'Kicking drill: Punt It Past the Bins']);
    expect(buildingOpened(getState(), placed('coachsOffice'))!.go).toEqual({ label: 'See calls', screen: 'calls' });
    expect(tiles('sponsorBoard')).toEqual(['3 sponsor signs: to fill', 'Autographs at the Servo: supporter day', 'Long Lunch: can turn up in Events']);
    expect(tiles('physioCentre')).toEqual(['Recovery drill: Ice baths']);
    expect(buildingOpened(getState(), placed('videoRoom'))!.go).toEqual({ label: 'Open Drills', screen: 'drills' });
  });

  it('has a card for every building but the two that only help in the background', () => {
    const silent = (Object.keys(FACILITY_CATALOG) as FacilityDefId[]).filter(id => !buildingOpened(getState(), placed(id)));
    expect(silent.sort()).toEqual(['academy', 'medicalBay']);
  });

  it('leaves out the calls when coach calls are off', () => {
    setState({ settings: { ...getState().settings, coachCalls: false } });
    expect(tiles('coachsOffice')).toEqual(['Kicking drill: Punt It Past the Bins']);
  });
});

describe('an upgraded building', () => {
  it('names the calls a Coach’s Office opens at each level, and stays quiet for the rest', () => {
    const at = (level: 2 | 3) => buildingUpgraded(getState(), { ...placed('coachsOffice'), level });
    expect(at(2)).toMatchObject({ title: 'Coach’s Office level 2', go: { screen: 'calls' } });
    expect(at(2)!.prizes).toHaveLength(5);
    expect(at(3)!.prizes).toHaveLength(3);
    expect(buildingUpgraded(getState(), { ...placed('canteen'), level: 2 })).toBeNull();
    setState({ settings: { ...getState().settings, coachCalls: false } });
    expect(at(2)).toBeNull();
  });
});

describe('a settled week', () => {
  /** A career in `week` with these open, no star in the nine and no Protein for a camp. */
  const career = (facilities: FacilityDefId[], screens: string[], more: Partial<GameState> = {}): GameState => {
    const s = getState();
    return { ...s, week: 2, squad: s.squad.map(p => ({ ...p, traits: [] })), clubLoop: { ...s.clubLoop, electrolytes: 0 }, unlocks: { facilities, screens }, ...more };
  };
  const star = (s: GameState): GameState => ({ ...s, squad: s.squad.map(p => p.id === s.lineup.starters[0] ? { ...p, traits: [{ id: 'jets', level: 2 }] } : p) });

  it('lists the buildings it opened with their prices, and nothing on a quiet week', () => {
    const { moment, seen } = nextOpening(career(['videoRoom', 'physioCentre'], []), []);
    expect(moment).toMatchObject({ title: '2 new buildings', go: { screen: 'build' } });
    expect(moment!.prizes.map(p => p.value)).toEqual(['Video Room', 'Physio Centre']);
    expect(nextOpening(career(['videoRoom', 'physioCentre'], []), seen)).toEqual({ moment: null, seen });
  });

  it('says set plays are open once staff can be hired', () => {
    expect(nextOpening(career([], ['staff']), []).moment).toMatchObject({ title: 'Set plays', go: { screen: 'plays' },
      prizes: [{ value: 'Attack coach', label: 'from $16,000' }, { value: '10 plays' }, { value: '3 more staff', label: 'in Squad' }] });
  });

  it('brings one card a week, events first, and the rest wait their turn', () => {
    let seen: string[] = [];
    const titles: (string | undefined)[] = [];
    for (let week = 4; week <= 8; week++) {
      const next = nextOpening(star(career(['scoutOffice'], ['staff'], { week })), seen);
      titles.push(next.moment?.title);
      seen = next.seen;
    }
    expect(titles).toEqual(['Events', 'Set plays', 'Scout Office', 'Flat chat', undefined]);
  });

  it('names only the events still to be entered', () => {
    const at = (week: number) => nextOpening(career([], [], { week }), []).moment;
    expect(at(3)).toBeNull();
    expect(at(4)!.prizes.map(p => p.label)).toEqual(['enter in Week 4', 'enter in Week 5', 'enter in Week 6', 'from Week 5']);
    expect(at(6)!.prizes.map(p => p.label)).toEqual(['enter in Week 6', 'from Week 5']);
    expect(at(7)).toBeNull();
  });

  it('names the star move and who has it', () => {
    const s = star(career([], []));
    const man = s.squad.find(p => p.id === s.lineup.starters[0])!;
    expect(nextOpening(s, []).moment).toMatchObject({ title: 'Flat chat', prizes: [{ value: man.name, label: 'his special' }, { label: 'once a half' }], go: { screen: 'lineup' } });
    expect(nextOpening({ ...s, settings: { ...s.settings, coachCalls: false } }, []).moment).toBeNull();
  });

  it('names the first sponsor who comes round, once there is a board for the sign', () => {
    const s = career([], []);
    const ready = { ...s, clubLoop: { ...s.clubLoop, supporters: { ...s.clubLoop.supporters, reached: ['gotASong'] } } } as GameState;
    expect(nextOpening(ready, []).moment).toBeNull();
    const board = { ...ready, facilities: [placed('sponsorBoard')] };
    expect(nextOpening(board, []).moment).toMatchObject({ kicker: 'New sponsor', title: 'Studs & Duds Sports', go: { screen: 'sponsors' } });
  });

  it('takes only the toast of the sponsor its card names, once the card is up', () => {
    const s = career([], []);
    const base = { ...s, facilities: [placed('sponsorBoard')] };
    const came = { ...base, clubLoop: { ...s.clubLoop, supporters: { ...s.clubLoop.supporters, reached: ['regulars', 'gotASong'] } } } as GameState;
    const notices = sponsorUnlockNotices(base, came);
    expect(notices.map(n => n.about)).toEqual([{ sponsor: 'wanderingDimSim' }, { sponsor: 'studsAndDuds' }]);
    expect(notices.some(n => n.quiet)).toBe(false);
    const left = (at: GameState) => notices.filter(n => !noticeSettled(at, n.about!)).map(n => n.about);
    // Something ahead of it in the order has the week's card: both toasts show.
    const busy = nextOpening({ ...came, week: 4 }, []);
    expect(busy.moment!.title).toBe('Events');
    expect(left({ ...came, settings: { ...came.settings, openingsSeen: busy.seen } })).toHaveLength(2);
    // Its own week: the one it names goes, the other stays.
    const { moment, seen } = nextOpening(came, []);
    expect(left({ ...came, settings: { ...came.settings, openingsSeen: seen } })).toEqual([{ sponsor: moment!.title === 'Studs & Duds Sports' ? 'wanderingDimSim' : 'studsAndDuds' }]);
    expect(nextOpening(came, seen).moment).toBeNull();
  });

  it('says Camp Week is there the first time the club can pay for it', () => {
    const s = career([], []);
    expect(nextOpening({ ...s, clubLoop: { ...s.clubLoop, electrolytes: 119 } }, []).moment).toBeNull();
    expect(nextOpening({ ...s, clubLoop: { ...s.clubLoop, electrolytes: 120 } }, []).moment).toMatchObject({ title: 'Camp Week', go: { screen: 'squad' } });
  });

  it('says the salary cap can go up once the club reaches the Championship', () => {
    const s = career([], []);
    const up = { ...s, capAccount: { ...s.capAccount, tier: 'championship' as const } };
    expect(nextOpening(up, []).moment).toMatchObject({ title: 'Raise your salary cap', prizes: [{ label: 'cap room' }, { value: '$60,000' }], go: { screen: 'finance' } });
    expect(nextOpening({ ...up, capAccount: { ...up.capAccount, purchasedLevel: 1 as const } }, [])).toEqual({ moment: null, seen: ['cap'] });
  });

  it('says nothing about what the coach already uses, or in Card Week', () => {
    const s = career(['scoutOffice'], []);
    expect(nextOpening({ ...s, facilities: [placed('scoutOffice')] }, [])).toEqual({ moment: null, seen: ['build:scoutOffice'] });
    expect(nextOpening({ ...s, cardWeek: {} as never }, []).moment).toBeNull();
  });

  it('counts what a career under way already has as shown, and nothing on a new one', () => {
    const s = star(career(['scoutOffice'], ['staff'], { week: 8 }));
    const seen = openingsBaseline(s);
    expect(nextOpening({ ...s, week: 9 }, seen).moment).toBeNull();
    expect(seen).toContain('events');
    expect(openingsBaseline({ ...s, week: 1 })).toEqual([]);
    expect(openingsBaseline({ ...s, week: 2 })).not.toContain('events');
  });
});

describe('the card', () => {
  it('leads with the door, and a tap opens it', () => {
    const opened = vi.fn();
    bus.on('ui:openScreen', opened);
    const card = openRewardMoments([buildingOpened(getState(), placed('canteen'))!]);
    expect(card.textContent).toMatch(/Now open.*Canteen.*You can now use.*Sausage Sizzle/);
    const go = card.querySelector<HTMLButtonElement>('[data-reward-go]')!;
    expect(go.className).toContain('nrl-btn-primary');
    expect(card.querySelector('[data-reward-undo]')).toBeNull();
    go.click();
    expect(opened).toHaveBeenCalledWith({ id: 'supporters' });
    expect(dialogOpen()).toBe(false);
  });

  function build(): void {
    const f = placed('canteen');
    setState({ facilities: [f], money: 100 });
    offerBuild(f, 12_000);
    bus.emit('facility:built', f);
  }

  it('carries the build’s Undo, and keeps it past the toast’s five seconds', () => {
    vi.useFakeTimers();
    const off = initRewardMoments();
    build();
    vi.advanceTimersByTime(1000);
    vi.advanceTimersByTime(UNDO_MS * 2);
    document.querySelector<HTMLButtonElement>('[data-reward-undo]')!.click();
    expect(getState().facilities).toEqual([]);
    expect(getState().money).toBe(12_100);
    expect(dialogOpen()).toBe(false);
    off();
  });

  it('never offers to take back a different building', () => {
    const first = placed('canteen');
    const second = placed('sponsorBoard');
    setState({ facilities: [first, second] });
    offerBuild(second, 10_000);
    const card = openRewardMoments([buildingOpened(getState(), first)!]);
    expect(card.querySelector('[data-reward-undo]')).toBeNull();
  });

  it('ends the held Undo once the card is closed', () => {
    vi.useFakeTimers();
    const off = initRewardMoments();
    build();
    vi.advanceTimersByTime(UNDO_MS * 2);
    expect(currentOffer()).not.toBeNull();
    closeModal();
    expect(currentOffer()).toBeNull();
    off();
  });

  it('stays shut for a building already taken back', () => {
    vi.useFakeTimers();
    const off = initRewardMoments();
    build();
    setState({ facilities: [] });
    vi.advanceTimersByTime(1000);
    expect(dialogOpen()).toBe(false);
    off();
  });

  it('opens one card after a settled week, keeps the record, and never replays it', () => {
    vi.useFakeTimers();
    const before = { ...getState(), week: 1 };
    setState({ week: 2, squad: getState().squad.map(p => ({ ...p, traits: [] })), unlocks: { facilities: ['videoRoom'], screens: ['staff'] } });
    const off = initRewardMoments();
    const titles: string[] = [];
    for (let i = 0; i < 3; i++) {
      bus.emit('league:fixtures-settled', { before, after: getState() });
      vi.advanceTimersByTime(500);
      titles.push(document.querySelector('[data-reward-moment]')?.getAttribute('data-reward-moment') ?? '');
      closeModal();
    }
    expect(titles).toEqual(['screen:staff', 'buildings:videoRoom', '']);
    expect(getState().settings.openingsSeen).toEqual(['plays', 'build:videoRoom']);
    off();
  });

  it.each(['nrl-gear-menu', 'nrl-nav-sheet'])('waits while the coach has a menu open (%s)', menuClass => {
    vi.useFakeTimers();
    const before = { ...getState(), week: 1 };
    setState({ week: 2, squad: getState().squad.map(p => ({ ...p, traits: [] })), unlocks: { facilities: [], screens: ['staff'] } });
    const menu = document.createElement('div');
    menu.className = menuClass;
    document.body.append(menu);
    const off = initRewardMoments();
    bus.emit('league:fixtures-settled', { before, after: getState() });
    vi.advanceTimersByTime(2000);
    expect(dialogOpen()).toBe(false);
    menu.hidden = true;
    vi.advanceTimersByTime(500);
    expect(document.querySelector('[data-reward-moment]')?.getAttribute('data-reward-moment')).toBe('screen:staff');
    off();
  });

  it('opens the salary cap card as the club goes up a league', () => {
    vi.useFakeTimers();
    setState({ settings: { ...getState().settings, openingsSeen: [] }, squad: getState().squad.map(p => ({ ...p, traits: [] })), unlocks: { facilities: [], screens: [] } });
    const off = initRewardMoments();
    setState({ money: getState().money });
    setState({ capAccount: { ...getState().capAccount, tier: 'championship' } });
    vi.advanceTimersByTime(500);
    expect(document.querySelector('[data-reward-moment]')?.getAttribute('data-reward-moment')).toBe('cap');
    off();
  });
});
