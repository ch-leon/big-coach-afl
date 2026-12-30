import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { bus, type Events } from '../../../src/core/events';
import { createNewGame } from '../../../src/core/state';
import { AudioEngine } from '../../../src/fx/audio';
import { attachMatchFx } from '../../../src/fx/particles';
import type { VoiceCommentary } from '../../../src/fx/voiceCommentary';
import type { SimEvent } from '../../../src/match/core/snapshot';
import { toFieldPt } from '../../../src/match/core/field';
import { DEFAULT_AWAY, DEFAULT_HOME, labSheet } from '../../../src/match/lab/sheets';
import { DEFAULT_ROTATION } from '../../../src/match/league/bench';
import { sideSheet } from '../../../src/match/balance/measure';
import { callResultText, type CallInput } from '../../../src/match/league/calls';
import { runMatch } from '../../../src/match/league/match';
import { NINES } from '../../../src/match/league/rules';
import { LivePlayback, type LivePlaybackOptions, type LivePlaybackScene, type SkipJob } from '../../../src/match/view/livePlayback';
import { LiveView } from '../../../src/match/view/liveView';
import type { KickLayer } from '../../../src/match/view/kickLayer';
import { momentumShapes, momentumWindow, type MomentumEvent } from '../../../src/match/view/momentum';
import { installLiveMatch, type LiveMatchNative } from '../../../src/native/liveMatch';
import type { MatchEvent } from '../../../src/sim/events';
import { mountMatchOverlay, unmountMatchOverlay } from '../../../src/ui/screens/matchOverlay';
import { StubNode, stubDocument } from '../../ui/stubDom';
import type Phaser from 'phaser';

vi.mock('phaser', () => ({ default: { Scenes: { Events: { SHUTDOWN: 'shutdown' } } } }));

const noop: unknown = new Proxy(function () {}, {
  get: (_t, p) => p === Symbol.toPrimitive ? () => 0 : noop,
  apply: () => noop,
});
function scene(overrides: Record<string, unknown> = {}): LivePlaybackScene & Phaser.Scene {
  const actor = () => ({
    sprite: { x: 0, y: 0, flipX: false },
    place() {}, play() {}, fade() {}, setSpriteVisible() {},
  });
  const base = {
    players: { home: Array.from({ length: 9 }, actor), away: Array.from({ length: 9 }, actor) },
    ball: { place() {} },
    cameras: { main: { zoom: 1, worldView: { x: 0, y: 0, width: 800, height: 400 }, shake() {}, centerOn() {} } },
    fieldToWorld: (fx: number, fy: number) => ({ x: fx * 10, y: fy * 4 }),
    focus: { carrier() {} },
    sideColors: { home: 0xffffff, away: 0 },
    ...overrides,
  };
  return new Proxy(base, { get: (t, p) => p in t ? (t as Record<string | symbol, unknown>)[p] : noop }) as unknown as LivePlaybackScene & Phaser.Scene;
}

class PageNode extends StubNode {
  dataset: Record<string, string> = {};
  getBoundingClientRect() { return { left: 16, top: 12, right: 330, bottom: 60 }; }
}

const page = (): PageNode => document.body as unknown as PageNode;
const node = (selector: string) => page().querySelector(selector);
const word = (selector: string) => node(selector)?.textContent;
const fixture = { round: 1, homeId: 'H', awayId: 'A' };
const home = sideSheet('H', { rating: 60 }), away = sideSheet('A', { rating: 60 });
const overlayFor = (h = home, a = away) => mountMatchOverlay({ home: h, away: a, weather: 'clear', halfMinutes: NINES.halfMinutes, mine: 'home' });

beforeEach(() => {
  createNewGame('Quiet match resume', 14);
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
  stubDocument();
  const doc = document as unknown as Record<string, unknown>;
  doc.createElement = (tag: string) => new PageNode(tag);
  doc.createElementNS = (_ns: string, tag: string) => new PageNode(tag);
  doc.querySelector = () => null;
  Object.assign(document.documentElement.style, { removeProperty: () => '' });
  vi.stubGlobal('MutationObserver', class { observe() {} disconnect() {} });
  vi.stubGlobal('window', { addEventListener() {}, removeEventListener() {} });
  vi.stubGlobal('requestAnimationFrame', () => 1);
  vi.stubGlobal('cancelAnimationFrame', () => {});
});
afterEach(() => {
  unmountMatchOverlay();
  bus.clear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const options = (seed: number, overrides: Partial<LivePlaybackOptions> = {}): LivePlaybackOptions => ({
  home, away, seed, weather: 'clear', calls: [], speed: 8,
  fixture, goldenPoint: true, overlay: overrides.overlay === undefined ? overlayFor() : overrides.overlay, closeUpDone() {}, ...overrides,
});

it('stages a kick-off without drawing or advancing the match before the opening frame', () => {
  const surface = scene();
  const view = new LiveView(surface);
  const draw = vi.spyOn(view, 'draw');
  const pb = new LivePlayback(surface, options(14, { art: { view, onStep() {} }, deferKickoffDraw: true }));
  try {
    expect(draw).not.toHaveBeenCalled();
    pb.drawOpeningFrame();
    expect(draw).toHaveBeenCalledTimes(1);
    expect(draw.mock.calls[0]![1].tick).toBe(0);
    expect(pb.recordedEvents).toEqual([]);
  } finally {
    pb.destroy();
  }
});

function watchUntil(pb: LivePlayback, done: () => boolean) {
  for (let i = 0; !pb.finished && !done(); i++) {
    expect(i).toBeLessThan(7000);
    pb.update(100);
  }
}

function kickPlayback(seed: number, opts: Partial<LivePlaybackOptions> = {}) {
  const heard: string[] = [];
  bus.on('match:kick-contact', e => heard.push(e.kind));
  bus.on('match:kick-caught', () => heard.push('catch'));
  const pb = new LivePlayback(scene({ popupFrame: undefined }), options(seed, { overlay: null, speed: 2, ...opts }));
  const probe = pb as unknown as { kickLayer: KickLayer; beginReplay(tick: number): Promise<void> };
  const frame = (ms: number) => { pb.update(ms); pb.late(ms); };
  const framing = () => pb.kickFraming({ width: 740, height: 360 }, 2);
  return { pb, probe, frame, framing, heard };
}

it('keeps the opening kick faded after replaying the first try and pausing on return', async () => {
  const { pb, probe, frame, framing, heard } = kickPlayback(6);
  try {
    for (let i = 0; i < 300 && pb.tick < 275; i++) frame(50);
    expect(pb.recordedEvents.some(e => e.kind === 'try')).toBe(true);
    expect(probe.kickLayer.active).toBe(false);
    expect(framing()).toBeNull();
    const tick = pb.tick;
    await probe.beginReplay(275);
    expect(pb.replayFraming()).not.toBeNull();
    for (let i = 0; i < 170 && pb.replayFraming(); i++) frame(50);
    expect(pb.replayFraming()).toBeNull();
    expect(pb.tick).toBe(tick);
    expect(framing()).toBeNull();
    expect(probe.kickLayer.active).toBe(false);
    pb.hold();
    frame(1500);
    expect(framing()).toBeNull();
    expect(probe.kickLayer.active).toBe(false);
    expect(heard).toEqual(['boot', 'catch']);
  } finally { pb.destroy(); }
});

it('rebuilds a kick silently when Skip Set stops on the strike', () => {
  const { pb, probe, frame, framing, heard } = kickPlayback(14, { controlsSide: 'home' });
  try {
    for (let n = 0; n < 9; n++) {
      const sounds = heard.length;
      pb.skipSet();
      expect(heard).toHaveLength(sounds);
      frame(16);
    }
    const kick = pb.controlPicture.ball.flight!;
    expect(kick).toMatchObject({ startedTick: 2590, kick: { peak: 13 } });
    const soundAtLaunch = [...heard];
    expect(framing()).not.toBeNull();
    for (let i = 0; i < 100 && pb.tick < 2605; i++) frame(16);
    expect(pb.tick).toBeGreaterThanOrEqual(2605);
    expect(probe.kickLayer.active).toBe(true);
    expect(framing()).not.toBeNull();
    expect(pb.controlPicture.ball.flight).toEqual(kick);
    expect(heard).toEqual(soundAtLaunch);
    for (let i = 0; i < 350 && pb.tick <= kick.arrivesTick; i++) frame(16);
    expect(pb.controlPicture.ball.flight?.rebound).toBeDefined();
    expect(heard.slice(soundAtLaunch.length)).toEqual(['spill']);
  } finally { pb.destroy(); }
});

it.each([false, true])('shows the catch on a short replay, then restores the exact ×2 fade (reduced %s)', async reduced => {
  Object.assign(window, { matchMedia: () => ({ matches: reduced }) });
  const { pb, probe, frame, framing, heard } = kickPlayback(6);
  const draw = vi.spyOn(probe.kickLayer, 'draw');
  try {
    for (let i = 0; i < 150 && probe.kickLayer.msSinceDown === null; i++) frame(50);
    const elapsed = probe.kickLayer.msSinceDown;
    expect(elapsed).toBeGreaterThan(0);
    expect(framing()).not.toBeNull();
    const parked = pb.tick;
    await probe.beginReplay(120);
    // Cover both the original single late render and steady playback.
    if (reduced) {
      for (let i = 0; i < 120; i++) frame(50);
    } else frame(6000);
    expect(pb.replayFraming()).not.toBeNull();
    const [kick, , , , view, shown] = draw.mock.lastCall!;
    expect(kick?.downTick).toBe(120);
    expect(view.drawnTick).toBe(120);
    expect(shown.ball.holder).not.toBeNull();
    frame(50);
    expect(pb.replayFraming()).toBeNull();
    expect(pb.tick).toBe(parked);
    expect(probe.kickLayer.msSinceDown).toBe(elapsed);
    pb.hold();
    frame(1500);
    expect(probe.kickLayer.msSinceDown).toBe(elapsed);
    expect(framing()).not.toBeNull();
    pb.release();
    frame(200);
    expect(framing()).toBeNull();
    expect(heard).toEqual(['boot', 'catch']);
  } finally { pb.destroy(); }
});

it('replays a 40/20 to the final hop on the line, even when the tap is already in the snapshot', async () => {
  const { pb, probe, frame, heard } = kickPlayback(31, {
    home: { ...labSheet(DEFAULT_HOME, 'gen', {}), rotation: DEFAULT_ROTATION },
    away: { ...labSheet(DEFAULT_AWAY, 'gen', {}), rotation: DEFAULT_ROTATION },
    scuffles: { mode: 'occasional' }, goldenPoint: false,
  });
  const draw = vi.spyOn(probe.kickLayer, 'draw');
  try {
    await probe.beginReplay(567);
    for (let i = 0; i < 160; i++) frame(50);
    const [kick, , , , view, shown] = draw.mock.lastCall!;
    expect(view.drawnTick).toBe(567);
    expect(shown.ball.holder).not.toBeNull();
    const end = kick?.ending;
    if (end?.kind !== '40-20') throw Error('Expected the retained touch kick');
    const spot = toFieldPt(end.at);
    expect(pb.replayFraming()).toEqual({ cx: spot.fx * 10, cy: spot.fy * 4, zoom: 1 });
    const trace = kick!.rebound!.path;
    expect(trace[trace.length - 1]).toEqual({ ...end.at, lift: 0 });
    expect(probe.kickLayer.active).toBe(true);
    frame(50);
    expect(pb.replayFraming()).toBeNull();
    expect(pb.tick).toBe(0);
    expect(heard).toEqual([]);
  } finally { pb.destroy(); }
});

it('returns to the parked flight if skipping to full time fails', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const { pb, probe, frame, framing, heard } = kickPlayback(6, {
    skipElsewhere: async () => { throw new Error('Worker unavailable'); },
  });
  try {
    watchUntil(pb, () => heard.length > 0);
    frame(16);
    const before = framing();
    expect(before).not.toBeNull();
    const parked = pb.tick;
    const failed = new Promise<void>(resolve => pb.skip(resolve));
    frame(500);
    expect(framing()).toBeNull();
    expect(probe.kickLayer.active).toBe(false);
    await failed;
    expect(pb.tick).toBe(parked);
    expect(framing()).toEqual(before);
    frame(16);
    expect(probe.kickLayer.active).toBe(true);
    watchUntil(pb, () => heard.length > 1);
    expect(heard).toEqual(['boot', 'catch']);
  } finally { pb.destroy(); log.mockRestore(); }
});

it('leaves the previous half’s kick behind during the interval and the second run-on', () => {
  const { pb, probe, frame, framing, heard } = kickPlayback(6);
  try {
    watchUntil(pb, () => pb.controlPhase === 'half-time');
    pb.hold(true);
    frame(1500);
    expect(framing()).toBeNull();
    expect(probe.kickLayer.active).toBe(false);
    const atBreak = heard.length;
    expect(pb.armRunOn()).toBe(true);
    pb.hurryBreak();
    frame(1500);
    expect(pb.runOnStaged).toBe(true);
    expect(framing()).toBeNull();
    expect(probe.kickLayer.active).toBe(false);
    expect(heard).toHaveLength(atBreak);
    pb.release(true);
    pb.endRunOn();
    watchUntil(pb, () => heard.length > atBreak);
    expect(framing()).not.toBeNull();
    expect(heard.slice(atBreak)).toEqual(['boot']);
  } finally { pb.destroy(); }
});

it.each([1, 4] as const)('holds a kick and restores the flight without playing a second boot at ×%i', speed => {
  const heard: string[] = [];
  bus.on('match:kick-contact', e => heard.push(e.kind));
  bus.on('match:kick-caught', () => heard.push('catch'));
  const setup = { overlay: null, speed };
  const pb = new LivePlayback(scene(), options(14, setup));
  let saved: number;
  let landing: number;
  try {
    watchUntil(pb, () => heard.length > 0);
    saved = pb.tick;
    landing = pb.controlPicture.ball.flight!.arrivesTick;
    pb.hold();
    pb.update(2000);
    expect(pb.tick).toBe(saved);
    pb.release();
    pb.update(1);
    expect(heard).toEqual(['boot']);
  } finally {
    pb.destroy();
  }
  const resumed = new LivePlayback(scene(), options(14, { ...setup, resumeAt: saved }));
  try {
    expect(heard).toEqual(['boot']);
    expect(resumed.kickFraming({ width: 740, height: 360 }, 2)).not.toBeNull();
    watchUntil(resumed, () => resumed.tick > landing);
    expect(heard).toEqual(['boot', 'catch']);
  } finally {
    resumed.destroy();
  }
});

function voice() {
  const offer = vi.fn();
  return { offer, handle: { offer, flush() {}, setSpeed() {}, destroy() {}, stop() {} } as unknown as VoiceCommentary };
}

it('rebuilds the coach joke silently once per live event and keeps replays out of selection', () => {
  // Seed 6 opens with a try, then a knock-on scrum before the close-finish window.
  const cue = vi.fn((event: SimEvent) => event.kind === 'try' ? { payoff: true } : undefined);
  const caller = { names: [], former: false, cue };
  const speech = voice();
  const overlay = overlayFor();
  const replays = vi.spyOn(overlay, 'offerReplay');
  const stop = vi.spyOn(speech.handle, 'stop');
  const setup = { voice: speech.handle, caller, callerScrum: 'cheeky', speed: 2 } as const;
  const baseline = new LivePlayback(scene(), options(6, { ...setup, overlay }));
  let cut: number;
  try {
    watchUntil(baseline, () => baseline.recordedEvents.some(e => e.kind === 'try'));
    expect(speech.offer.mock.calls.find(([key]) => key === 'try')?.[2]).toEqual({ payoff: true });
    cut = baseline.tick;
    const count = cue.mock.calls.length;
    replays.mock.lastCall![0]();
    expect(stop).toHaveBeenCalledOnce();
    baseline.update(100);
    expect(cue).toHaveBeenCalledTimes(count);
  } finally {
    baseline.destroy();
  }
  const selected = cue.mock.calls.map(([e]) => [e.tick, e.kind]);
  // The coach uses one slot, leaving a later scrum eligible. Compare the
  // exact choice against the same match played straight through.
  speech.offer.mockClear();
  const uninterrupted = new LivePlayback(scene(), options(6, { ...setup, overlay: null }));
  const scrums = () => speech.offer.mock.calls.filter(([key]) => key === 'scrum:knock-on');
  let expected;
  try {
    watchUntil(uninterrupted, () => scrums().length > 0);
    expected = scrums();
    expect(expected).toHaveLength(1);
    expect(expected[0]![2]).toEqual({ scrumJoke: expect.any(String) });
  } finally {
    uninterrupted.destroy();
  }
  cue.mockClear();
  speech.offer.mockClear();
  const resumed = new LivePlayback(scene(), options(6, { ...setup, overlay: null, resumeAt: cut }));
  try {
    expect(cue.mock.calls.map(([e]) => [e.tick, e.kind])).toEqual(selected);
    expect(speech.offer).not.toHaveBeenCalled();
    watchUntil(resumed, () => scrums().length > 0);
    expect(scrums()).toEqual(expected);
  } finally {
    resumed.destroy();
  }
});

function overlayState() {
  return {
    score: word('.nrl-mo-score'),
    clock: word('.nrl-mo-clock'),
    half: word('.nrl-mo-half'),
    stats: word('.nrl-mo-stats-body'),
    momentum: node('.nrl-mo-momentum')?.getAttribute('aria-label'),
  };
}

// A match whose checkpoint (2nd half, 100 s in) includes a real penalty. Seed 5 did until the
// rev 41 sprint second wind and bigger tank; seed 1 does on rev 41.
const RESUME_SEED = 1;

it('restores a late match quietly, then delivers the same live events, commentary and result', async () => {
  const calls: CallInput[] = [];
  const uninterrupted: MatchEvent[] = [];
  const finals = vi.fn<(e: Events['match:finished']) => void>();
  bus.on('match:finished', finals);
  const save = vi.fn<NonNullable<LivePlaybackOptions['onProgress']>>(() => true);
  const watchedSpeech = voice();
  const watchedCall = vi.fn<NonNullable<LivePlaybackOptions['onCallResult']>>();
  const baselineOpts = options(RESUME_SEED, {
    coachSide: 'home', calls, speed: 4, onProgress: save, voice: watchedSpeech.handle, onCallResult: watchedCall,
  });
  const baseline = new LivePlayback(scene(), baselineOpts);
  const minuteAt = () => {
    const { half, seconds } = baseline.controlPicture.clock!;
    return (half - 1) * NINES.halfMinutes + seconds / 60;
  };
  const momentum: MomentumEvent[] = [];
  const offBaseline = bus.on('match:event', event => {
    uninterrupted.push(event);
    momentum.push({ at: minuteAt(), kind: event.kind, teamId: event.teamId });
  });
  baseline.setSpeed(8);
  watchUntil(baseline, () => baseline.call('home', 'hit-up') === null);
  watchUntil(baseline, () => baseline.half === 2 && (baseline.controlPicture.clock?.seconds ?? 0) >= 100);
  expect(baseline.saveProgress()).toBe(true);
  const [savedCalls, savedTick, , , savedSpeed] = structuredClone(save.mock.lastCall!);
  expect(savedTick).toBe(baseline.tick);
  expect(savedSpeed).toBe(8);
  // The hit-up, after the marker that holds the coach's specials for his call (specials.md).
  expect(savedCalls).toEqual([{ tick: 1, side: 'home', call: 'specials-held' }, expect.objectContaining({ side: 'home', call: 'hit-up' })]);
  const recorded = baseline.recordedEvents.slice();
  // Read the score off the uninterrupted game, so an engine revision doesn't re-pin it.
  expect(recorded.filter(e => e.kind === 'try').length).toBeGreaterThan(1);
  const { home: homeScore, away: awayScore } = baseline.controlPicture.score!;
  node('.nrl-mo-scoreboard')!.click();
  const display = overlayState();
  expect(display).toMatchObject({ score: homeScore + ' – ' + awayScore, clock: '04:10', half: '2H' });
  expect(display.stats).toContain('Calls paid off');
  const chip = word('.nrl-mo-tackle');
  expect(chip).toMatch(/^(Your|Their) ball · (TACKLE|LAST TACKLE)/);
  const possession = baseline.inPossession;
  const tackle = baseline.controlTackle;
  const { clock } = baseline.controlPicture;
  const momentumSamples = momentumWindow(momentum, home.clubId, minuteAt());
  expect(new Set(momentumSamples.map(sample => sample.value)).size).toBeGreaterThan(1);
  const tallies = structuredClone(baseline.calls);
  watchedSpeech.offer.mockClear();
  watchUntil(baseline, () => false);
  expect(finals).toHaveBeenCalledTimes(1);
  const { result: baselineFinal, whatWon } = structuredClone(finals.mock.lastCall![0]);
  const clips = baseline.fullTimeHighlights?.clips;
  expect(clips?.length).toBeGreaterThan(0);
  // A call settled before the save belongs on both reports, once, even though
  // rebuilding the match must not show its live notification a second time.
  expect(watchedCall).toHaveBeenCalledTimes(1);
  const [hitUp] = watchedCall.mock.lastCall!;
  expect(hitUp.call).toBe('hit-up');
  expect(whatWon?.coaching).toEqual([expect.objectContaining({
    side: 'home', paid: hitUp.paid, how: hitUp.how, text: callResultText(hitUp).replace(': ', ' · '),
  })]);
  expect(whatWon!.coaching![0]!.tick).toBeLessThan(savedTick);
  finals.mockClear();
  offBaseline();
  baseline.destroy();
  baselineOpts.overlay!.destroy();

  const startMatch = vi.fn<LiveMatchNative['startMatch']>(async () => ({ started: true }));
  const updateMatch = vi.fn<LiveMatchNative['updateMatch']>(async () => {});
  const stopTicker = installLiveMatch({
    bus, native: { startMatch, updateMatch, endMatch: async () => {}, isAvailable: async () => ({ available: true }) },
    halfMinutes: () => NINES.halfMinutes, onMatchLeft() {},
  });
  bus.emit('match:started', { fixture, home, away, live: { seed: RESUME_SEED, weather: 'clear', coachSide: 'home', resumeAt: savedTick } });
  const posted: MatchEvent[] = [];
  bus.on('match:event', event => posted.push(event));
  const penalties = vi.fn();
  const payoffs = vi.fn();
  const goalLineStands = vi.fn();
  const notices = vi.fn();
  bus.on('match:penalty', penalties);
  bus.on('match:call-paid', payoffs);
  bus.on('match:goal-line-stand', goalLineStands);
  bus.on('ui:notify', notices);
  const speech = voice();
  const audio = new AudioEngine();
  const playSfx = vi.spyOn(audio, 'playSfx');
  audio.subscribeBus();
  const particles = Array.from({ length: 5 }, () => ({
    explode: vi.fn(), emitParticleAt: vi.fn(), setDepth() {}, stop() {}, destroy() {},
  }));
  const data = new Map<string, unknown>([['home', home], ['away', away]]);
  let emitter = 0;
  const resumeScene = scene({
    data: { get: data.get.bind(data), set: data.set.bind(data), remove: data.delete.bind(data) },
    events: { once() {}, off() {} },
    textures: { exists: () => true },
    add: { particles: () => particles[emitter++], graphics: () => noop, text: () => noop },
  });
  const fx = attachMatchFx(resumeScene);
  const onCallResult = vi.fn();
  const onProgress = vi.fn(() => true);
  const resumeOpts = options(RESUME_SEED, {
    resumeAt: savedTick, calls: [...savedCalls], speed: savedSpeed!, coachSide: 'home', voice: speech.handle, onCallResult, onProgress,
  });
  const replay = vi.spyOn(resumeOpts.overlay!, 'offerReplay');
  const resumed = new LivePlayback(resumeScene, resumeOpts);
  // The checkpoint includes a real penalty, which has no corresponding recorder event.
  const { runner } = resumed as unknown as { runner: { history: readonly { kind: string }[] } };
  expect(runner.history.some(e => e.kind === 'penalty')).toBe(true);
  await Promise.resolve();
  vi.advanceTimersByTime(0);

  expect.soft(posted).toHaveLength(0);
  expect.soft(playSfx).not.toHaveBeenCalled();
  for (const particle of particles) {
    expect.soft(particle.explode).not.toHaveBeenCalled();
    expect.soft(particle.emitParticleAt).not.toHaveBeenCalled();
  }
  for (const listener of [speech.offer, penalties, payoffs, goalLineStands, notices, onCallResult, onProgress, replay]) {
    expect.soft(listener).not.toHaveBeenCalled();
  }
  expect.soft(node('.nrl-mo-banner')?.hidden).toBe(true);
  expect.soft(node('.nrl-mo-replay')).toBeNull();
  node('.nrl-mo-scoreboard')!.click();
  expect.soft(overlayState()).toEqual(display);
  expect.soft(node('.nrl-mo-tackle')?.hidden).toBe(false);
  expect.soft(word('.nrl-mo-tackle')).toBe(chip);
  expect.soft(resumed.inPossession).toBe(possession);
  expect.soft(resumed.controlTackle).toBe(tackle);
  const sparkline = node('.nrl-mo-momentum')!;
  const [, , width, height] = sparkline.getAttribute('viewBox')!.split(' ').map(Number);
  const expectedMomentum = momentumShapes(momentumSamples, width!, height!);
  const plotted = sparkline.querySelectorAll('.nrl-mo-momentum-fill').map(shape => shape.getAttribute('points'));
  expect.soft(plotted).toEqual(expect.arrayContaining([expectedMomentum.home, expectedMomentum.away]));
  expect.soft(resumed.controlPicture.clock).toEqual(clock);
  expect.soft(resumed.calls).toEqual(tallies);
  expect.soft(resumed.recordedEvents).toEqual(recorded);
  expect.soft(resumed.getSpeed()).toBe(8);
  expect.soft(resumed.canPark()).toBe(true);
  expect.soft(resumed.controlsAvailable).toBe(true);
  const currentTicker = {
    homeScore, awayScore, state: 'live', half: 'second', minute: 4,
    clock: "2nd half 4'", moment: 'Match resumed', pose: 'carry',
  };
  expect.soft(startMatch).toHaveBeenCalledTimes(1);
  expect.soft(startMatch).toHaveBeenCalledWith({ attributes: expect.any(Object), content: currentTicker });
  expect.soft(updateMatch).not.toHaveBeenCalled();

  posted.length = 0;
  updateMatch.mockClear();
  watchUntil(resumed, () => posted.length > 0);
  const remaining = uninterrupted.slice(recorded.length);
  expect(posted[0]).toEqual(remaining[0]);
  await Promise.resolve();
  watchUntil(resumed, () => false);
  expect([...recorded, ...posted]).toEqual(uninterrupted);
  expect(speech.offer.mock.calls).toEqual(watchedSpeech.offer.mock.calls);
  resumed.update(100);
  expect(finals).toHaveBeenCalledTimes(1);
  expect(finals).toHaveBeenCalledWith({ beatMs: expect.any(Number), fixture, result: baselineFinal, whatWon });
  expect(resumed.fullTimeHighlights?.clips).toEqual(clips);
  expect(word('.nrl-mo-score')).toBe(`${baselineFinal.homeScore} – ${baselineFinal.awayScore}`);
  expect(playSfx).toHaveBeenCalled();
  expect(onProgress).toHaveBeenCalled();
  const alerts = updateMatch.mock.calls.filter(([update]) => update.alert);
  expect(alerts).toEqual([[{
    alert: expect.objectContaining({ title: 'Full time' }),
    content: expect.objectContaining({ homeScore: baselineFinal.homeScore, awayScore: baselineFinal.awayScore, state: 'full-time' }),
  }]]);
  stopTicker();
  resumed.destroy();
  audio.dispose();
  fx.destroy();
}, 30_000);

it.each(['local', 'worker'] as const)('keeps %s Skip available after resume', async route => {
  const seed = 5;
  const save = vi.fn<NonNullable<LivePlaybackOptions['onProgress']>>(() => true);
  const watched = new LivePlayback(scene(), options(seed, { coachSide: 'home', overlay: null, onProgress: save }));
  watchUntil(watched, () => watched.call('home', 'hit-up') === null);
  watchUntil(watched, () => watched.tick >= 4_000);
  expect(watched.saveProgress()).toBe(true);
  const [calls, resumeAt] = structuredClone(save.mock.lastCall!);
  expect(calls).toEqual([{ tick: 1, side: 'home', call: 'specials-held' }, expect.objectContaining({ side: 'home', call: 'hit-up' })]);
  expect(calls[1]!.tick).toBeLessThan(resumeAt);
  watched.destroy();
  const { whatWon, ...result } = runMatch(home, away, {
    seed, weather: 'clear', goldenPoint: true, calls: [...calls], includeWhatWon: true,
  });
  expect(whatWon?.coaching).toEqual([expect.objectContaining({ side: 'home', paid: true, how: 'gain' })]);
  expect(whatWon!.coaching![0]!.tick).toBeLessThan(resumeAt);
  expect(result.calls?.made[0]).toBe(1);
  const posted = vi.fn();
  const finished = vi.fn();
  bus.on('match:event', posted);
  bus.on('match:finished', finished);
  const skipElsewhere = vi.fn(async (job: SkipJob) => {
    const transferred = structuredClone(job);
    return structuredClone(runMatch(transferred.home, transferred.away, transferred.opts));
  });
  const pb = new LivePlayback(scene(), options(seed, {
    resumeAt, calls: [...calls], coachSide: 'home',
    ...(route === 'worker' ? { skipElsewhere } : {}),
  }));
  const recorded = pb.recordedEvents.slice();
  expect(recorded.length).toBeGreaterThan(0);
  expect(posted).not.toHaveBeenCalled();

  pb.skip();
  await Promise.resolve();
  expect(pb.finished).toBe(true);
  expect([...recorded, ...posted.mock.calls.map(([event]) => event)]).toEqual(result.events);
  expect(finished).toHaveBeenCalledTimes(1);
  expect(finished).toHaveBeenCalledWith({ fixture, result, skipped: true, whatWon });
  expect(pb.fullTimeHighlights).toBeUndefined();
  expect(word('.nrl-mo-score')).toBe(`${result.homeScore} – ${result.awayScore}`);
  expect(skipElsewhere).toHaveBeenCalledTimes(route === 'worker' ? 1 : 0);
  // Skip hands the coach's specials back to the rule (specials.md), so the worker plays them as the rule would.
  if (route === 'worker') expect(skipElsewhere.mock.lastCall![0].opts.calls).toEqual([...calls, expect.objectContaining({ side: 'home', call: 'specials-auto' })]);
  pb.destroy();
}, 30_000);

it('plays real full-time passages quietly, then returns the same result, clock and calls without holding frames', async () => {
  vi.useRealTimers();
  Object.assign(window, { matchMedia: () => ({ matches: true }) });
  const finished = vi.fn();
  const posted = vi.fn();
  const progress = vi.fn(() => true);
  const speech = voice();
  const pb = new LivePlayback(scene(), options(RESUME_SEED, { voice: speech.handle, onProgress: progress }));
  bus.on('match:finished', finished);
  try {
    expect(pb.fullTimeHighlights).toBeUndefined();
    watchUntil(pb, () => false);
    const reel = pb.fullTimeHighlights!;
    expect(reel.fixture).toBe(fixture);
    expect(reel.clips.length).toBeGreaterThan(0);
    const display = overlayState();
    const { tick } = pb;
    const calls = structuredClone(pb.calls);
    const recorded = structuredClone(pb.recordedEvents);
    const live = pb as unknown as { replay: { snaps: { tick: number; events: SimEvent[] }[] } | null };
    const shown: number[] = [];
    let ended = 0;
    speech.offer.mockClear();
    progress.mockClear();
    bus.on('match:event', posted);
    reel.watch(i => { if (i !== null) shown.push(i); }, () => { ended++; });
    for (let i = 0; i < reel.clips.length; i++) {
      await vi.waitFor(() => expect(shown).toHaveLength(i + 1), { timeout: 20_000 });
      const clip = reel.clips[i]!;
      expect(live.replay!.snaps.find(s => s.tick === clip.tick)?.events).toContainEqual(expect.objectContaining({
        side: clip.side, kind: clip.kind, player: clip.player,
      }));
      expect(shown[i]).toBe(i);
      expect(pb.replayFraming()).not.toBeNull();
      expect(pb.controlsAvailable).toBe(false);
      expect(pb.canPark()).toBe(false);
      pb.skip();
      pb.update(12_000);
      expect(live.replay).toBeNull();
      if (i + 1 < reel.clips.length) {
        // No flash back to the final whistle between clips.
        expect(pb.replayFraming()).not.toBeNull();
        expect(word('.nrl-mo-half')).not.toBe('FT');
      }
    }
    pb.update(100);
    expect(ended).toBe(1);
    expect(pb.tick).toBe(tick);
    expect(pb.replayFraming()).toBeNull();
    expect(pb.calls).toEqual(calls);
    expect(pb.recordedEvents).toEqual(recorded);
    expect(overlayState()).toEqual(display);
    expect(finished).toHaveBeenCalledOnce();
    for (const listener of [posted, speech.offer, progress]) expect(listener).not.toHaveBeenCalled();
  } finally { pb.destroy(); }
  expect(pb.fullTimeHighlights).toBeUndefined();
}, 60_000);

it('drops an interrupted replay worker and ignores its late reply after a second tap or teardown', async () => {
  const workers: HeldWorker[] = [];
  class HeldWorker {
    onmessage?: (e: { data: { kind: 'replay'; snaps: [] } }) => void;
    terminate = vi.fn();
    postMessage() { workers.push(this); }
  }
  vi.stubGlobal('Worker', HeldWorker);
  const pb = new LivePlayback(scene(), options(RESUME_SEED));
  watchUntil(pb, () => false);
  const reel = pb.fullTimeHighlights!;
  const show = vi.fn();
  const done = vi.fn();
  const stop = reel.watch(show, done);
  stop();
  expect(workers[0]!.terminate).toHaveBeenCalledOnce();
  reel.watch(show, done);
  workers[0]!.onmessage!({ data: { kind: 'replay', snaps: [] } });
  await Promise.resolve();
  expect(workers).toHaveLength(2);
  expect((pb as unknown as { replayGate: string }).replayGate).toBe('loading');
  pb.destroy();
  expect(workers[1]!.terminate).toHaveBeenCalledOnce();
  await Promise.resolve();
  expect(show.mock.calls).toEqual([[null], [null]]);
  expect(done).not.toHaveBeenCalled();
  expect(pb.fullTimeHighlights).toBeUndefined();
  expect(pb.replayFraming()).toBeNull();
}, 30_000);
