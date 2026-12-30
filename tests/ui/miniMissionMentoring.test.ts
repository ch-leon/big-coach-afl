import { afterEach, beforeEach, expect, it, onTestFinished, vi } from 'vitest';
import { bus, type Events } from '../../src/core/events';
import { migrateState } from '../../src/core/save';
import { readLiveMatch } from '../../src/systems/liveMatchRecord';
import { MATCH_ACTIVE_CLASS } from '../../src/ui/screens/matchOverlay';
import { advanceWeek, clearHeldWeek } from '../../src/core/time';
import { runMatch } from '../../src/match/league/match';
import { applyTuning } from '../../src/match/league/tuning';
import { initMatchReport } from '../../src/ui/screens/matchReport';
import { calledLesson, lessonReport, type UsedLesson } from '../../src/systems/miniMissions/evidence';
import type { TeamSheet } from '../../src/sim/events';
import { getState, setState } from '../../src/core/state';
import { setCareerNamespace } from '../../src/core/storage/local';
import { renamePlayersPatch } from '../../src/systems/rename';
import { openDecisions } from '../../src/ui/decisions';
import { closeModal, closeScreen } from '../../src/ui/dom';
import { miniMissionWeekUpdate } from '../../src/ui/miniMissionReceipt';
import { openMiniMissionDetail } from '../../src/ui/screens/miniMission';
import { openPlayerPage } from '../../src/ui/screens/player';
import { leagueCareer, playSlot } from '../helpers/clubLoopCareer';
import { drawLesson, pupil, reload, teacher, startLesson } from '../helpers/miniMissionMentoring';
import { installCupTestHooks } from '../helpers/openCupCareer';
import { StubNode, stubDocument } from './stubDom';

installCupTestHooks();
const body = () => document.body as unknown as StubNode;
const q = (selector: string) => body().querySelector(selector);
const tap = (selector: string) => {
  const node = q(selector);
  expect(node,selector).toBeTruthy();
  node!.click();
};
beforeEach(() => {
  setCareerNamespace(null);
  stubDocument();
  vi.stubGlobal('Element',StubNode);
  vi.stubGlobal('HTMLElement',StubNode);
  vi.stubGlobal('requestAnimationFrame',() => 1);
  vi.stubGlobal('cancelAnimationFrame',() => {});
});
afterEach(() => { closeModal(); closeScreen(); });

it('shows the real pupil cost, progress and signed trait on each surface', async () => {
  await drawLesson();
  openDecisions();
  tap('[data-mini-offer]');
  await vi.waitFor(() => expect(q('[data-mini-preview]')).toBeTruthy());
  const toby = body().querySelectorAll('[data-mini-option]').find(el => el.textContent.includes('Toby Wexbury'));
  expect(toby).toBeDefined();
  toby!.click();
  expect(q('[data-mini-lesson-xp]')?.textContent).toMatch(/15 XP.*30 XP.*level 2/i);
  expect(q('[data-mini-preview]')?.textContent).toMatch(/20 base XP.*5 morale/);
  expect(q('[data-mini-preview]')?.textContent).toContain('Offload King II');
  tap('[data-mini-confirm]');
  const s = reload();
  expect(s.miniMissions.active?.terms.people[1]?.id).toBe(pupil().id);
  playSlot();
  const one = reload();
  expect(miniMissionWeekUpdate(one,1)?.text).toContain('1/2 sessions · 15 XP forgone');
  openMiniMissionDetail(one.miniMissions.active!.terms.runKey);
  expect(q('[data-mini-detail]')?.textContent).toContain('1/2 sessions · 15 XP forgone');
  closeScreen();
  setState(renamePlayersPatch(one,new Map([[teacher().id,'Alex Coach']]))!);
  playSlot();
  const saved = reload();
  expect(miniMissionWeekUpdate(saved,2)?.text).toContain('Offload King I from Sully Muddock');
  openPlayerPage(pupil(),{kind:'squad'});
  tap('[data-player-tab="traits"]');
  expect(q('[data-taught-by]')?.textContent).toContain('Offload King I · Taught by Sully Muddock');
  expect(q('[data-player-panel="traits"]')?.childNodes[0]).toBe(q('[data-taught-by]'));
  tap('[data-player-tab="record"]');
  expect(q('[data-lesson-history]')?.textContent).toContain('Sully Muddock');
  expect(q('[data-lesson-history]')?.textContent).not.toContain('First use');
});

it('changes the named subject before reviewing a different mentor’s offer', async () => {
  await leagueCareer(294);
  const s = getState();
  setState({eventDeck:{...s.eventDeck,rng:7},miniMissions:{...s.miniMissions,eligibleDrawsPassed:2}});
  playSlot();
  const other = reload().miniMissions.invitation!.otherMentors![0].people[0];
  openDecisions();
  expect(q('.nrl-event-story')!.textContent.indexOf('Switch mentor')).toBeLessThan(q('.nrl-event-story')!.textContent.indexOf('can take'));
  tap(`[data-mini-mentor="${other.id}"]`);
  await vi.waitFor(() => expect(q('.nrl-event-text')?.textContent).toContain(other.name));
  tap('[data-mini-offer]');
  await vi.waitFor(() => expect(q('[data-mini-preview]')?.textContent).toContain(other.name));
  expect(q('[data-mini-preview]')?.textContent).toMatch(/Back.*change mentor/);
  tap('[data-mini-confirm]');
  expect(reload().miniMissions.active?.terms.people[0]).toEqual(other);
});

it('records the first verified match once, including report and player history after reload', async () => {
  // Revision 41's gas moved Toby's seeded offload in this trial; the test is about the evidence, so it plays on
  // the original gas and defensive line (no goal-line hold, no quick play-the-ball edge).
  onTestFinished(applyTuning({ 'homeCrowd.start': 0, 'homeCrowd.rival': 0, 'live.holdGoalLine': 0, 'live.meetPassM': 0, 'live.finishFromM': 0, 'live.runOnOn': 0, 'live.holeM': 0, 'live.freeManPass': 0, 'live.markedM': 0, 'lastTackle.readOn': 0, 'kickContest.chip.on': 0, 'live.shortLineBust': 0, 'gas.tankBase': 0.5, 'gas.breakRefill': 0, 'live.restartChaseOn': 0 }));
  await drawLesson();
  startLesson();
  playSlot();
  playSlot();
  // Full time trims ordinary summary lines when a short landscape phone overflows.
  vi.stubGlobal('MutationObserver',class {observe() {} disconnect() {}});
  const create = document.createElement.bind(document);
  vi.spyOn(document,'createElement').mockImplementation(tag => Object.assign(create(tag),{scrollHeight:300,clientHeight:180}));
  body().classList.add(MATCH_ACTIVE_CLASS);
  const offReport = initMatchReport();
  let started: Events['match:started'] | undefined;
  const off = bus.on('match:started', m => { started = m; });
  try {
    advanceWeek();
    if (!started) throw Error('Expected the first pre-season match');
    const {home,away,live} = started;
    const own = home.clubId === getState().clubId ? home : away;
    expect(own.mission?.lessons).toMatchObject([{actorId:pupil().id,skill:'offloadKing',teacher:'Sully Muddock'}]);
    const result = runMatch(home,away,live);
    expect(result.missionEvidence).toMatchObject([{actorId:pupil().id,skill:'offloadKing',kind:'offload'}]);
    const tick = result.missionEvidence![0].tick + 1;
    expect(live.onProgress?.([],tick,[])).toBe(true);
    expect(readLiveMatch()).toMatchObject({tick,seed:live.seed,fixtureId:started.fixture.id});
    clearHeldWeek();
    expect(reload().miniMissions.lessons![0].firstUse).toBeUndefined();
    advanceWeek();
    const {fixture} = started;
    expect(started.live.resumeAt).toBe(tick);
    const restored = runMatch(started.home,started.away,started.live);
    expect(restored.missionEvidence).toEqual(result.missionEvidence);
    bus.emit('match:finished',{fixture,result:restored,skipped:true});
    expect(readLiveMatch()).toBeNull();
    tap('[data-report]');
    expect(body().querySelectorAll('[data-lesson-report]')).toHaveLength(1);
    expect(q('[data-lesson-report]')?.textContent).toMatch(/Toby Wexbury.*Offload King.*Sully Muddock/);
    const pass = result.missionEvidence![0]!;
    if (pass.skill !== 'offloadKing') throw new Error('Expected the verified catch');
    const receiver = [...(own.roster ?? []), ...(own.bench ?? [])].find(p => p.id === pass.receiverId);
    expect(receiver?.name).toBeTruthy();
    expect(q('[data-lesson-report]')?.textContent).toContain(`offload to ${receiver!.name}`);
    closeModal();
    const s = reload();
    body().classList.remove(MATCH_ACTIVE_CLASS);
    q('.nrl-mo-ft')?.remove();
    // A late report can only read the saved receipt for this exact contest.
    bus.emit('match:committed',{fixture,result});
    expect(body().querySelectorAll('[data-lesson-report]')).toHaveLength(1);
    closeModal();
    const receipt = s.miniMissions.lessons![0].firstUse!;
    expect(receipt).toMatchObject({...result.missionEvidence![0],week:4,fixtureId:fixture.id});
    for (const mutation of [{actorId:teacher().id},{tick:1,minute:0,second:0},{tick:100_001},
      {tick:1,minute:3},{minute:9999},{minute:6,tick:12000},{defenderId:'extra'}]) {
      const forged = structuredClone(s);
      Object.assign(forged.miniMissions.lessons![0].firstUse!,mutation);
      expect(migrateState(forged).ok,JSON.stringify(mutation)).toBe(false);
    }
    openPlayerPage(pupil(),{kind:'squad'});
    tap('[data-player-tab="record"]');
    expect(q('[data-lesson-history]')?.textContent).toContain('First use');
    closeModal();
    playSlot();
    expect(reload().miniMissions.lessons![0].firstUse).toEqual(receipt);
    expect(q('[data-lesson-report]')).toBeNull();
  } finally { body().classList.remove(MATCH_ACTIVE_CLASS); off(); offReport(); }
},10000);

it('uses the receiver or defender from the right bench in this fixture only (#2009)', () => {
  const ids = { season: 2, week: 5, competitionId: 'cup', fixtureId: 'cup5', teamId: 'player' };
  const own = { clubId: 'player', roster: [{ id: 'p', name: 'Toby Ward' }], bench: [{ id: 'b', name: 'Sam Ward' }],
    mission: { ...ids, lessons: ['offloadKing', 'finisher'].map(skill => ({ actorId: 'p', skill, teacher: 'Mick', pupil: 'Toby' })) } } as TeamSheet;
  const other = { clubId: 'rival', name: 'Reds', bench: [{ id: 'd', name: 'Leo Ward' }] } as TeamSheet;
  const kickOff = { home: other, away: own };
  const first = { ...ids, minute: 2, second: 4, tick: 3000, opponent: 'Reds', actorId: 'p' };
  const pass: UsedLesson = { season: 2, week: 3, xp: 50, runKey: 'a', skill: 'offloadKing',
    pupil: { id: 'p', name: 'Toby Ward' }, teacher: { id: 't', name: 'Mick' },
    firstUse: { ...first, skill: 'offloadKing', kind: 'offload', receiverId: 'b' } };
  expect(lessonReport(pass, kickOff)).toContain('2:04 · offload to Sam Ward');
  const call = { side: 'away' as const, playerId: 'p', how: 'offload', text: 'Offload · got it away', paid: true,
    tick: 2990, minute: 2, second: 4, offload: { receiverId: 'b', arrivesTick: 3000 } };
  expect(calledLesson(pass, kickOff, [call])).toBe(call);
  for (const different of [{ side: 'home' as const }, { playerId: 'b' }, { paid: false }, { tick: 3100 },
    { offload: { ...call.offload, receiverId: 'd' } }, { offload: { ...call.offload, arrivesTick: 3001 } }]) {
    expect(calledLesson(pass, kickOff, [{ ...call, ...different }])).toBeUndefined();
  }
  expect(lessonReport(pass)).toContain('offload to support');
  expect(lessonReport(pass, { home: other, away: { ...own, bench: [] } })).toContain('offload to support');
  expect(lessonReport(pass, { home: other, away: { ...own, mission: { ...own.mission!, fixtureId: 'other' } } })).toContain('offload to support');
  for (const kind of ['step', 'fend', 'break-tackle'] as const) {
    const move: UsedLesson = { ...pass, skill: 'finisher', firstUse: { ...first, kind, skill: 'finisher', defenderId: 'd' } };
    expect(lessonReport(move, kickOff)).toContain('Leo Ward');
    expect(lessonReport(move, { home: { ...other, bench: [] }, away: own })).not.toContain('Leo Ward');
  }
});
