import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { bus } from '../../src/core/events';
import { createNewGame } from '../../src/core/state';
import { CallerCGeneral } from '../../src/fx/callerCGeneral';
import { VoiceCommentary } from '../../src/fx/voiceCommentary';

import { contactJokeClips, conversionBanter, conversionClips, matchBanter, matchCalls, playClips, reactionClips, regularEvents } from '../../src/fx/callerCPlay';
import { openers, surnames } from '../../src/fx/callerFinals';
import manifest from '../../scripts/caller-c-lines.json';
import recorded from '../../src/data/recordedCommentaryNames.json';

const cuts = [...manifest.lines, ...manifest.devLines, ...manifest.openers, ...manifest.surnames, ...manifest.general, ...manifest.banter, ...manifest.reactions, ...manifest.contact, ...manifest.situations];
const lengths: Record<string, number> = Object.fromEntries(cuts.map(({ key, seconds }) => [key, seconds]));
function buffer(id: string) {
  const duration = lengths[id] ?? 1.1;
  return { id, duration, length: Math.ceil(48000 * duration), numberOfChannels: 1 } as unknown as AudioBuffer;
}
const load = vi.fn(async (url: string, _signal?: AbortSignal): Promise<AudioBuffer | null> =>
  buffer(url.slice(url.lastIndexOf('/') + 1, -4)));
const cancel = vi.fn();
const audio = {
  commentaryVolume: 1, commentarySampleRate: 48000,
  loadCommentaryClip: load,
  playCommentaryClip: vi.fn((_phrase: AudioBuffer, _end: () => void, _name?: AudioBuffer, _gap?: number) => cancel),
  duckCrowdForCommentary: vi.fn(), onStalled: () => () => {},
};
let voice: VoiceCommentary;
beforeEach(() => {
  vi.stubGlobal('document', new EventTarget());
  vi.stubGlobal('window', new EventTarget());
  vi.clearAllMocks();
  audio.commentaryVolume = 1;
});
afterEach(() => { voice?.destroy(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
async function ready() {
  voice = new VoiceCommentary('caller-c', audio, ['marlow', 'sampson', 'barrow', 'barrow']);
  await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(26));
}

it('schedules the tested name gaps, falls back at speed and stops both parts at full time', async () => {
  await ready();
  expect(load.mock.calls.map(([url]) => url)).toContain('/audio/caller-c/marlow.m4a');
  const play = audio.playCommentaryClip;
  voice.offer('try', 'Score', { name: 'marlow', milestone: 'first' });
  voice.flush();
  expect(play).toHaveBeenLastCalledWith(buffer('first'), expect.any(Function), buffer('marlow'), .13);
  voice.setSpeed(8);
  expect(cancel).toHaveBeenCalledOnce();
  voice.offer('try:bonus', 'Score', { name: 'barrow', milestone: 'hundred' });
  voice.flush();
  expect(play.mock.calls[1]?.[0]).toEqual(buffer('hundred'));
  expect(play.mock.calls[1]?.[2]).toBeUndefined();
  voice.offer('full-time:win', 'Full time');
  voice.flush();
  expect(cancel).toHaveBeenCalledTimes(2);
  expect(audio.duckCrowdForCommentary).toHaveBeenLastCalledWith(false);
  voice.setSpeed(1);
  voice.offer('try', 'Score', { name: 'sampson', milestone: 'hat', payoff: true });
  voice.flush();
  expect(play).toHaveBeenLastCalledWith(buffer('hat'), expect.any(Function), buffer('sampson'), .22);
});

it('limits requests across teardown and never plays a stale call or an isolated name', async () => {
  let release!: () => void;
  const held = new Promise<AudioBuffer | null>(resolve => { release = () => resolve(buffer('first')); });
  load.mockReturnValueOnce(held).mockReturnValueOnce(held);
  voice = new VoiceCommentary('caller-c', audio, ['marlow']);
  voice.offer('try', 'Score', { name: 'marlow', milestone: 'first' });
  voice.flush();
  const old = voice;
  old.destroy();
  voice = new VoiceCommentary('caller-c', audio, ['sampson']);
  expect(load).toHaveBeenCalledTimes(2);
  expect(load.mock.calls.every(([, signal]) => signal?.aborted)).toBe(true);
  release();
  await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(26));
  expect(audio.playCommentaryClip).not.toHaveBeenCalled();
  voice.offer('try', 'Score', { name: 'marlow', milestone: 'first' });
  voice.flush();
  expect(audio.playCommentaryClip.mock.calls[0]?.[0]).toEqual(buffer('first'));
  expect(audio.playCommentaryClip.mock.calls[0]?.[2]).toBeUndefined();
});

it('drops a missing phrase, respects the break cooldown and preempts for a score', async () => {
  const original = load.getMockImplementation()!;
  load.mockImplementation(async url => {
    if (url.endsWith('/hat.m4a')) throw new Error('offline');
    return original(url);
  });
  try { await ready(); } finally { load.mockImplementation(original); }
  voice.offer('line-break', 'Break'); voice.flush();
  const play = audio.playCommentaryClip;
  expect(play.mock.calls[0]?.[0]).toEqual(buffer('break'));
  voice.stop();
  voice.offer('line-break', 'Break'); voice.flush();
  expect(play).toHaveBeenCalledOnce();
  voice.offer('try', 'Score', { name: 'sampson', milestone: 'hat' }); voice.flush();
  expect(play.mock.calls[1]?.[0]).toEqual(buffer('try'));
  expect(play.mock.calls[1]?.[2]).toBeUndefined();
});

it('does no work while muted and loads only shared clips if no names apply', async () => {
  audio.commentaryVolume = 0;
  voice = new VoiceCommentary('caller-c', audio);
  expect(load).not.toHaveBeenCalled();
  audio.commentaryVolume = 1;
  bus.emit('state:changed', createNewGame('Test', 41));
  await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(23));
  voice.offer('try', 'Score', { payoff: true }); voice.flush();
  expect(audio.playCommentaryClip.mock.calls[0]?.[0]).toEqual(buffer('payoff'));
  voice.destroy();
  voice.offer('try', 'Score'); voice.flush();
  expect(audio.playCommentaryClip).toHaveBeenCalledOnce();
});

it('fits the longest 26 distinct names and every shared phrase at 48 kHz', async () => {
  const names = (Object.keys(recorded) as (keyof typeof recorded)[]).sort((a, b) => lengths[b]! - lengths[a]!);
  const picked = names.slice(0, 26);
  voice = new VoiceCommentary('caller-c', audio, picked);
  await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(49));
  const requested = load.mock.calls.map(([url]) => url.split('/').pop()!.slice(0, -4));
  expect(requested.filter(key => key in recorded).sort()).toEqual(picked.sort());
  expect(requested.reduce((sum, key) => sum + buffer(key).length * 4, 0)).toBeLessThanOrEqual(12_000_000);
});

it('warms both dev calls after the base pack, deferring to the memory ceiling on large sheets', async () => {
  vi.stubEnv('VITE_APP_ENV', 'dev');
  vi.stubEnv('VITE_DEV_COMMENTARY', '1');
  voice = new VoiceCommentary('caller-c', audio);
  await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(25));
  for (const { key } of manifest.devLines) {
    expect(load.mock.calls.some(([url]) => url.endsWith('/' + key + '.m4a'))).toBe(true);
  }
  voice.destroy();
  load.mockClear();
  const names = (Object.keys(recorded) as (keyof typeof recorded)[]).sort((a, b) => lengths[b]! - lengths[a]!);
  const picked = names.slice(0, 26);
  voice = new VoiceCommentary('caller-c', audio, picked);
  await vi.waitFor(() => expect(load.mock.calls.length).toBeGreaterThanOrEqual(49));
  const requested = load.mock.calls.map(([url]) => url.split('/').pop()!.slice(0, -4));
  expect(requested.filter(key => key in recorded).sort()).toEqual(picked.sort());
  expect(requested.reduce((sum, key) => sum + buffer(key).length * 4, 0)).toBeLessThanOrEqual(12_000_000);
  const bytes = [...manifest.lines, ...manifest.devLines].sort((a, b) => b.bytes - a.bytes);
  const largest = bytes.filter(l => l.key in recorded).slice(0, 26);
  expect([...bytes.filter(l => !(l.key in recorded)), ...largest].reduce((sum, l) => sum + l.bytes, 0)).toBeLessThanOrEqual(500_000);
});

it('refuses a second concurrent reservation above the byte limit and releases it on failure', async () => {
  // At this synthetic rate the opening try alone reserves 9.76 MB.
  const loader = { ...audio, commentarySampleRate: 2_000_000 };
  let release!: () => void;
  load.mockReturnValueOnce(new Promise(resolve => { release = () => resolve(null); }));
  voice = new VoiceCommentary('caller-c', loader, ['marlow']);
  await new Promise(resolve => setTimeout(resolve, 10));
  expect(load).toHaveBeenCalledOnce();
  voice.destroy();
  voice.destroy();
  release();
  await new Promise(resolve => setTimeout(resolve, 10));
  voice = new VoiceCommentary('caller-c', loader);
  expect(load).toHaveBeenCalledTimes(2);
});

it('rejects stereo and oversized clips and cannot play without an audio context', async () => {
  voice = new VoiceCommentary('caller-c', { ...audio, commentarySampleRate: 0 });
  expect(load).not.toHaveBeenCalled();
  voice.destroy();
  load.mockResolvedValueOnce({ ...buffer('try'), numberOfChannels: 2 })
    .mockResolvedValueOnce({ ...buffer('first'), length: 48000 * 5 });
  await ready();
  voice.offer('try', 'Score', { name: 'marlow', milestone: 'first' });
  voice.flush();
  expect(audio.playCommentaryClip).not.toHaveBeenCalled();
});

it.each(['last', 'short'])('plays a ready %s and makes way for a named go-ahead try', async id => {
  await ready();
  voice.offer('caller:' + id, ''); voice.flush();
  expect(audio.playCommentaryClip.mock.calls[0]?.[0]).toEqual(buffer(id));
  voice.offer('try', '', { name: 'barrow', front: true }); voice.flush();
  expect(cancel).toHaveBeenCalledOnce();
  expect(audio.playCommentaryClip).toHaveBeenLastCalledWith(buffer('front'), expect.any(Function), buffer('barrow'), .14);
});

it('uses a selected name at normal speed and the short phrase at high speed', async () => {
  await ready();
  voice.offer('try', '', { name: 'barrow' }); voice.flush();
  expect(audio.playCommentaryClip).toHaveBeenLastCalledWith(buffer('try'), expect.any(Function), buffer('barrow'), .12);
  voice.stop();
  voice.setSpeed(4);
  voice.offer('try', '', { name: 'barrow' }); voice.flush();
  expect(audio.playCommentaryClip.mock.calls[1]?.[2]).toBeUndefined();
});

it('cuts a credited break joke short as soon as the try lands', async () => {
  await ready();
  voice.offer('line-break', '', { payoff: true }); voice.flush();
  expect(audio.playCommentaryClip.mock.calls[0]?.[0]).toEqual(buffer('payoff'));
  voice.offer('try', '', { milestone: 'first' }); voice.flush();
  expect(cancel).toHaveBeenCalledOnce();
  expect(audio.playCommentaryClip.mock.calls[1]?.[0]).toEqual(buffer('first'));
});

it('pairs the selected name with the correct break call and lets a score interrupt', async () => {
  await ready();
  voice.offer('line-break', '', { name: 'barrow', one: true }); voice.flush();
  expect(audio.playCommentaryClip).toHaveBeenLastCalledWith(buffer('one'), expect.any(Function), buffer('barrow'), .12);
  voice.offer('try', '', { milestone: 'first' }); voice.flush();
  expect(cancel).toHaveBeenCalledOnce();
  expect(audio.playCommentaryClip.mock.calls[1]?.[0]).toEqual(buffer('first'));
});

it.each(['two', 'twenty'])('plays %s on its own route', async id => {
  await ready();
  voice.offer('caller:' + id, ''); voice.flush();
  expect(audio.playCommentaryClip.mock.calls[0]?.[0]).toEqual(buffer(id));
});

it('only captions an audible scrum joke and removes it on interruption', async () => {
  await ready();
  const remove = vi.fn(), show = vi.fn(() => remove);
  voice.offer('scrum:knock-on', '', { scrumJoke: 'That’s going straight in the group chat.' }, 200); voice.flush(201, show);
  expect(show).not.toHaveBeenCalled();
  voice.offer('scrum:knock-on', '', { scrumJoke: 'That’s going straight in the group chat.' }, 300); voice.flush(300, show);
  expect(show).toHaveBeenCalledWith('That’s going straight in the group chat.');
  expect(audio.playCommentaryClip.mock.calls[0]?.[0]).toEqual(buffer('scrum-joke'));
  voice.offer('injury', ''); voice.flush();
  expect(remove).toHaveBeenCalledOnce();
});

it('avoids repeating a break nickname on the immediate score, without dropping the try call', async () => {
  await ready();
  voice.offer('line-break', '', { name: 'sampson' }); voice.flush();
  expect(audio.playCommentaryClip).toHaveBeenLastCalledWith(buffer('break'), expect.any(Function), buffer('sampson'), .12);
  audio.playCommentaryClip.mock.calls[0]![1]();
  voice.offer('try', '', { name: 'sampson' }); voice.flush();
  expect(audio.playCommentaryClip).toHaveBeenLastCalledWith(buffer('try'), expect.any(Function), undefined, undefined);
  voice.stop();
  voice.offer('try', '', { name: 'barrow' }); voice.flush();
  expect(audio.playCommentaryClip).toHaveBeenLastCalledWith(buffer('try'), expect.any(Function), buffer('barrow'), .12);
});

it('shows a text-only nickname at the break while keeping the real phrase audible', async () => {
  await ready();
  const remove = vi.fn(), show = vi.fn(() => remove);
  voice.offer('line-break', '', { name: 'rocket', one: true }); voice.flush(undefined, show);
  expect(audio.playCommentaryClip).toHaveBeenCalledWith(buffer('one'), expect.any(Function), undefined, undefined);
  expect(show).toHaveBeenCalledWith('Rocket · One to beat!');
  voice.stop();
  expect(remove).toHaveBeenCalledOnce();
});

it('warms the chosen introduction and sheet surnames only and plays the named try', async () => {
  vi.stubEnv('VITE_APP_ENV', 'dev');
  vi.stubEnv('VITE_DEV_COMMENTARY', '1');
  expect(manifest.openers.map(c => c.key)).toEqual(openers);
  expect(manifest.surnames.map(c => c.key)).toEqual(surnames);
  voice = new VoiceCommentary('caller-c', audio, ['wingfield'], false, undefined, { opening: 'semi', side: 'home' });
  await vi.waitFor(() => expect(load.mock.calls.some(([url]) => url.endsWith('/wingfield.m4a'))).toBe(true));
  const keys = load.mock.calls.map(([url]) => url.split('/').pop()!.slice(0, -4));
  expect(keys[0]).toBe('semi');
  expect(keys).toContain('shelf');
  expect(keys).not.toContain('wolves');
  expect(keys).not.toContain('ironbark');
  expect(keys).not.toContain('first');
  voice.offer('kickoff', '', { opener: 'semi' });
  voice.flush();
  expect(audio.playCommentaryClip.mock.calls[0]?.[0]).toEqual(buffer('semi'));
  voice.offer('try', '', { name: 'wingfield' });
  voice.flush();
  expect(audio.playCommentaryClip).toHaveBeenLastCalledWith(buffer('try'), expect.any(Function), buffer('wingfield'), .12);
});

it('caps encoded requests on a full sheet even at a low decode sample rate', async () => {
  vi.stubEnv('VITE_APP_ENV', 'dev');
  vi.stubEnv('VITE_DEV_COMMENTARY', '1');
  const names = [...surnames].sort((a, b) => lengths[b]! - lengths[a]!);
  voice = new VoiceCommentary('caller-c', { ...audio, commentarySampleRate: 32000 }, names, false, undefined, { opening: 'decider', side: 'home' }, 42);
  await vi.waitFor(() => expect(load.mock.calls.length).toBeGreaterThan(36));
  const keys = load.mock.calls.map(([url]) => url.split('/').pop()!.slice(0, -4));
  const total = cuts.filter(c => keys.includes(c.key)).reduce((sum, c) => sum + c.bytes, 0);
  expect(total).toBeLessThanOrEqual(500_000);
  expect(keys).toContain('strip');
  expect(keys).toContain('decider');
});

it('rotates verified general calls by fixture, with one reading per live outcome', () => {
  expect([...playClips, ...contactJokeClips].sort()).toEqual([...manifest.general, ...manifest.contact].map(c => c.key).sort());
  expect(new Set(cuts.map(c => c.key)).size).toBe(cuts.length);
  const heard = new Set<string>();
  for (let seed = 0; seed < 128; seed++) {
    const calls = matchCalls(seed);
    expect(calls.size).toBe(17);
    expect(calls).toEqual(matchCalls(seed));
    expect(['extras', 'through']).toContain(calls.get('conversion:good'));
    expect(['no-extras', 'unsuccessful']).toContain(calls.get('conversion:missed'));
    expect(calls.get('scrum-win:steal')).toBe('tighthead');
    for (const id of calls.values()) heard.add(id);
  }
  expect(heard).toEqual(new Set(playClips));
});

it.each([1, 2])('plays general calls without names at ×%i and protects breaks, rulings and tries', async speed => {
  vi.stubEnv('VITE_APP_ENV', 'dev');
  vi.stubEnv('VITE_DEV_COMMENTARY', '1');
  const calls = matchCalls(7);
  const loader = { ...audio, commentarySampleRate: 32000, loadCommentaryClip: vi.fn(async (url: string) => {
    const clip = buffer(url.split('/').pop()!.slice(0, -4));
    return { ...clip, length: Math.ceil(32000 * clip.duration) } as AudioBuffer;
  }) };
  voice = new VoiceCommentary('caller-c', loader, [], false, undefined, undefined, 7);
  await vi.waitFor(() => expect(loader.loadCommentaryClip).toHaveBeenCalledTimes(31 + calls.size));
  const ids = loader.loadCommentaryClip.mock.calls.map(([url]) => url.split('/').pop()!.slice(0, -4));
  const expected: string[] = [...calls.values()];
  const { clip, contact, cover, step, situations } = matchBanter(7);
  expected.splice(regularEvents.size, 0, clip, cover, step, situations.lead!, contact, situations.penalties!);
  expect(ids.slice(25)).toEqual(expected);
  expect(cuts.filter(c => ids.includes(c.key)).reduce((n, c) => n + c.bytes, 0)).toBeLessThanOrEqual(500_000);
  expect(ids.reduce((n, id) => n + Math.ceil(32000 * lengths[id]!) * 4, 0)).toBeLessThanOrEqual(12_000_000);
  const spoken = () => audio.playCommentaryClip.mock.calls.map(([c]) => (c as AudioBuffer & { id: string }).id);
  voice.setSpeed(4);
  voice.offer('dart', ''); voice.flush();
  voice.setSpeed(speed);
  voice.offer('step', '', {}, 1); voice.flush(2);
  expect(spoken()).toEqual([]);
  voice.offer('dart', ''); voice.offer('line-break', ''); voice.offer('step', ''); voice.flush();
  expect(spoken()).toEqual(['break']);
  voice.offer('six-again', ''); voice.flush();
  voice.offer('scrum-win:steal', ''); voice.flush();
  voice.offer('try', ''); voice.offer('fend', ''); voice.flush();
  expect(spoken()).toEqual(['break', 'reset', 'tighthead', 'try']);
});

it('selects only a matching result and can reach every recorded conversion joke', () => {
  expect(manifest.banter.map(c => c.key)).toEqual([...conversionClips]);
  const made = new Set<string>(), missed = new Set<string>();
  for (let seed = 0; seed < 128; seed++) {
    const pick = conversionBanter(seed);
    expect(conversionBanter(seed)).toEqual(pick);
    (pick.event === 'conversion:good' ? made : missed).add(pick.clip);
  }
  expect(made).toEqual(new Set(['boot-bus', 'fridge', 'contract', 'pie', 'neighbours']));
  expect(missed).toEqual(new Set(['ute', 'wind', 'booth', 'posts']));
});

it.each([7, 106619827])('uses one matched conversion alternative and protects scores for seed %i', async seed => {
  vi.stubEnv('VITE_APP_ENV', 'dev');
  vi.stubEnv('VITE_DEV_COMMENTARY', '1');
  const { event, clip } = conversionBanter(seed);
  voice = new VoiceCommentary('caller-c', audio, [], false, undefined, undefined, seed);
  await vi.waitFor(() => expect(load.mock.calls.some(([url]) => url.endsWith('/' + clip + '.m4a'))).toBe(true));
  expect(voice.banter?.event).toBe(event);
  const cue = { conversionJoke: true } as const;
  for (const speed of [4, 8]) {
    voice.setSpeed(speed);
    voice.offer(event, '', cue); voice.flush();
  }
  voice.setSpeed(seed === 7 ? 1 : 2);
  voice.offer(event, '', cue, 1); voice.flush(2);
  audio.commentaryVolume = 0;
  voice.offer(event, '', cue); voice.flush();
  audio.commentaryVolume = 1;
  expect(audio.playCommentaryClip).not.toHaveBeenCalled();
  voice.offer(event, '', cue); voice.flush();
  voice.offer('try', '', { milestone: 'first' }); voice.flush();
  expect(cancel).toHaveBeenCalledOnce();
  expect(audio.playCommentaryClip.mock.calls.map(([b]) => b)).toEqual([buffer(clip), buffer('first')]);
});

it('falls back to the straight conversion when the selected joke cannot load', async () => {
  vi.stubEnv('VITE_APP_ENV', 'dev');
  vi.stubEnv('VITE_DEV_COMMENTARY', '1');
  const { clip, event } = conversionBanter(7);
  const loader = vi.fn(async (url: string) => url.endsWith('/' + clip + '.m4a') ? null : load(url));
  voice = new VoiceCommentary('caller-c', { ...audio, loadCommentaryClip: loader }, [], false, undefined, undefined, 7);
  await vi.waitFor(() => expect(loader.mock.calls.some(([url]) => url.endsWith('/' + clip + '.m4a'))).toBe(true));
  voice.offer(event, '', { conversionJoke: true }); voice.flush();
  expect(audio.playCommentaryClip.mock.calls[0]?.[0]).toEqual(buffer(matchCalls(7).get(event)!));
});

it('rotates through all twelve new recordings and retains the original coach line', () => {
  expect(manifest.reactions.map(c => c.key)).toEqual([...reactionClips]);
  const picks = new Set<string>();
  for (let seed = 1; seed <= 512; seed++) {
    const { cover, step, coach } = matchBanter(seed);
    picks.add(cover).add(step).add(coach);
  }
  expect(picks).toEqual(new Set([...reactionClips, 'payoff']));
});

it.each(['step', 'cover', 'coach'] as const)('plays the %s recording once and gives way to a milestone', async kind => {
  vi.stubEnv('VITE_APP_ENV', 'dev');
  vi.stubEnv('VITE_DEV_COMMENTARY', '1');
  const clip = matchBanter(7)[kind];
  expect(clip).toMatch(new RegExp('^' + kind + '-'));
  voice = new VoiceCommentary('caller-c', audio, [], false, undefined, undefined, 7);
  await vi.waitFor(() => expect(load.mock.calls.some(([url]) => url.endsWith('/' + clip + '.m4a'))).toBe(true));
  const key = kind === 'coach' ? 'line-break' : kind === 'cover' ? 'tackle:cover' : 'step';
  const offer = () => voice.offer(key, '', kind === 'coach' ? { payoff: true } : { reaction: kind }, 1);
  voice.setSpeed(4);
  offer(); voice.flush(1);
  voice.setSpeed(2);
  offer(); voice.flush(2);
  audio.commentaryVolume = 0;
  offer(); voice.flush(1);
  audio.commentaryVolume = 1;
  expect(audio.playCommentaryClip).not.toHaveBeenCalled();
  offer(); voice.flush(1);
  voice.offer('try', '', { payoff: true, milestone: 'first' }); voice.flush();
  expect(cancel).toHaveBeenCalledOnce();
  expect(audio.playCommentaryClip.mock.calls.map(([b]) => b)).toEqual([buffer(clip), buffer('first')]);
});

it('stays quiet on a missing cover call and keeps the straight step', async () => {
  vi.stubEnv('VITE_APP_ENV', 'dev');
  vi.stubEnv('VITE_DEV_COMMENTARY', '1');
  const loader = vi.fn(async (url: string) => /\/(cover|step)-/.test(url) ? null : load(url));
  voice = new VoiceCommentary('caller-c', { ...audio, loadCommentaryClip: loader }, [], false, undefined, undefined, 7);
  await vi.waitFor(() => expect(loader.mock.calls.some(([url]) => url.includes('/step-'))).toBe(true));
  voice.offer('tackle:cover', '', { reaction: 'cover' }); voice.flush();
  expect(audio.playCommentaryClip).not.toHaveBeenCalled();
  voice.offer('step', '', { reaction: 'step' }); voice.flush();
  expect(audio.playCommentaryClip.mock.calls[0]?.[0]).toEqual(buffer(matchCalls(7).get('step')!));
});

it('still speaks the ordinary step after a step joke was spent during a silent seek', async () => {
  vi.stubEnv('VITE_APP_ENV', 'dev');
  vi.stubEnv('VITE_DEV_COMMENTARY', '1');
  voice = new VoiceCommentary('caller-c', audio, [], false, undefined, undefined, 7);
  await vi.waitFor(() => expect(load.mock.calls.some(([url]) => url.includes('/step-'))).toBe(true));
  const general = new CallerCGeneral(7, 9, voice.banter);
  const picture = {
    tick: 200, events: [], score: { home: 0, away: 0 },
    clock: { half: 1, minute: 1, seconds: 0, finished: false, siren: false },
  };
  expect(general.choose('step', picture)).toEqual({ reaction: 'step' });
  voice.offer('step', '', general.choose('step', { ...picture, tick: 600 }));
  voice.flush();
  expect(audio.playCommentaryClip.mock.calls[0]?.[0]).toEqual(buffer(matchCalls(7).get('step')!));
});

it.each(['try', 'line-break'])('keeps the %s call when the selected coaching clip fails', async key => {
  vi.stubEnv('VITE_APP_ENV', 'dev');
  vi.stubEnv('VITE_DEV_COMMENTARY', '1');
  const loader = vi.fn(async (url: string) => url.includes('/coach-') ? null : load(url));
  voice = new VoiceCommentary('caller-c', { ...audio, loadCommentaryClip: loader }, [], false, undefined, undefined, 7);
  await vi.waitFor(() => expect(loader.mock.calls.some(([url]) => url.includes('/coach-'))).toBe(true));
  voice.offer(key, '', { payoff: true });
  voice.flush();
  expect(audio.playCommentaryClip.mock.calls[0]?.[0]).toEqual(buffer(key === 'try' ? 'try' : 'break'));
});

it('pairs each contact joke with its own moment across fixtures', () => {
  const picks = new Set<string>();
  for (let seed = 0; seed < 256; seed++) {
    const { contact, contactEvent } = matchBanter(seed);
    const prefix = matchCalls(seed).get(contactEvent)!.split('-')[0];
    expect(contact.split('-')[0]).toBe(prefix);
    picks.add(contact);
  }
  expect(picks).toEqual(new Set(contactJokeClips));
});

it.each([1, 2])('lets a named break interrupt contact at ×%i and never talks over a try', async speed => {
  vi.stubEnv('VITE_APP_ENV', 'dev');
  vi.stubEnv('VITE_DEV_COMMENTARY', '1');
  const { contact, contactEvent } = matchBanter(6);
  voice = new VoiceCommentary('caller-c', audio, ['barrow'], false, undefined, undefined, 6);
  await vi.waitFor(() => expect(load.mock.calls.some(([url]) => url.endsWith('/' + contact + '.m4a'))).toBe(true));
  const offer = () => voice.offer(contactEvent, '', { reaction: 'contact' }, 1);
  voice.setSpeed(4);
  offer(); voice.flush(1);
  voice.setSpeed(speed);
  offer(); voice.flush(2);
  audio.commentaryVolume = 0;
  offer(); voice.flush(1);
  audio.commentaryVolume = 1;
  expect(audio.playCommentaryClip).not.toHaveBeenCalled();
  offer(); voice.flush(1);
  voice.offer('line-break', '', { name: 'barrow' }); voice.flush();
  expect(cancel).toHaveBeenCalledOnce();
  expect(audio.playCommentaryClip.mock.calls[1]?.[2]).toEqual(buffer('barrow'));
  voice.offer('try', ''); offer(); voice.flush(1);
  expect(audio.playCommentaryClip.mock.calls.map(([b]) => b)).toEqual([buffer(contact), buffer('break'), buffer('try')]);
});

it('falls back to the same play when the contact joke is unavailable and yields to a ruling', async () => {
  vi.stubEnv('VITE_APP_ENV', 'dev');
  vi.stubEnv('VITE_DEV_COMMENTARY', '1');
  const { contact, contactEvent } = matchBanter(6);
  const loader = vi.fn(async (url: string) => url.endsWith('/' + contact + '.m4a') ? null : load(url));
  voice = new VoiceCommentary('caller-c', { ...audio, loadCommentaryClip: loader }, [], false, undefined, undefined, 6);
  await vi.waitFor(() => expect(loader.mock.calls.some(([url]) => url.endsWith('/' + contact + '.m4a'))).toBe(true));
  voice.offer(contactEvent, '', { reaction: 'contact' }); voice.flush();
  voice.offer('six-again', ''); voice.flush();
  expect(audio.playCommentaryClip.mock.calls.map(([b]) => b)).toEqual([buffer(matchCalls(6).get(contactEvent)!), buffer('reset')]);
});

it.each([1, 2])('keeps seed 26’s last tackle 35 ticks after an offload at ×%i', async speed => {
  vi.stubEnv('VITE_APP_ENV', 'dev');
  vi.stubEnv('VITE_DEV_COMMENTARY', '1');
  voice = new VoiceCommentary('caller-c', audio, [], false, undefined, undefined, 26);
  await vi.waitFor(() => expect(load.mock.calls.some(([url]) => url.endsWith('/pop-alive.m4a'))).toBe(true));
  voice.setSpeed(speed);
  const clock = vi.spyOn(performance, 'now');
  try {
    clock.mockReturnValue(2405 * 50 / speed);
    voice.offer('caller:offload', ''); voice.flush();
    const [phrase, end] = audio.playCommentaryClip.mock.calls[0]!;
    expect(phrase).toEqual(buffer('pop-alive'));
    clock.mockReturnValue(2440 * 50 / speed);
    if (phrase.duration * 1000 <= 35 * 50 / speed) end();
    voice.offer('caller:last', ''); voice.flush();
    expect(audio.playCommentaryClip.mock.calls.map(([b]) => b)).toEqual([phrase, buffer('last')]);
    voice.stop();
    voice.offer('caller:last', ''); voice.flush();
    expect(audio.playCommentaryClip).toHaveBeenCalledTimes(2);
  } finally { clock.mockRestore(); }
});

async function situationVoice(missing?: string) {
  vi.stubEnv('VITE_APP_ENV', 'dev');
  vi.stubEnv('VITE_DEV_COMMENTARY', '1');
  const engine = { ...audio, commentarySampleRate: 32000, loadCommentaryClip: vi.fn(async (url: string) => {
    const id = url.split('/').pop()!.slice(0, -4);
    const clip = buffer(id);
    return id === missing ? null : { ...clip, length: Math.ceil(32000 * clip.duration) } as AudioBuffer;
  }) };
  voice = new VoiceCommentary('caller-c', engine, [], false, undefined, undefined, 7);
  await vi.waitFor(() => expect(engine.loadCommentaryClip.mock.calls.some(([url]) => url.endsWith('/whistle.m4a'))).toBe(true));
  return () => audio.playCommentaryClip.mock.calls.map(([b]) => (b as AudioBuffer & { id: string }).id);
}

it.each([1, 2])('finishes the penalty before the aside and makes room for the next break at ×%i', async speed => {
  const spoken = await situationVoice();
  voice.setSpeed(speed);
  voice.offer('penalty:offside', '', { situation: 'whistle' }); voice.flush();
  expect(spoken()).toEqual(['offside']);
  audio.playCommentaryClip.mock.calls[0]![1]();
  expect(spoken()).toEqual(['offside', 'whistle']);
  voice.offer('line-break', ''); voice.flush();
  expect(spoken()).toEqual(['offside', 'whistle', 'break']);
});

it('keeps the ruling with a missing aside', async () => {
  const spoken = await situationVoice('whistle');
  voice.offer('penalty', '', { situation: 'whistle' }); voice.flush();
  audio.playCommentaryClip.mock.calls[0]![1]();
  expect(spoken()).toEqual(['penalty']);
});

it('discards an interrupted reaction at a score and when a break arrives during the ruling', async () => {
  const spoken = await situationVoice();
  voice.offer('penalty', '', { situation: 'whistle' }); voice.flush();
  voice.offer('line-break', ''); voice.flush();
  audio.playCommentaryClip.mock.calls[0]![1]();
  expect(spoken()).toEqual(['penalty']);
  voice.offer('penalty', '', { situation: 'whistle' }); voice.flush();
  voice.offer('try', '', { milestone: 'first' }); voice.flush();
  audio.playCommentaryClip.mock.calls[1]![1]();
  expect(spoken()).toEqual(['penalty', 'penalty', 'first']);
});

it('spaces audible jokes across speed changes, leaving the ordinary call intact', async () => {
  const spoken = await situationVoice();
  const clock = vi.spyOn(performance, 'now');
  try {
    clock.mockReturnValue(1000);
    voice.offer('penalty', '', { situation: 'whistle' }); voice.flush();
    clock.mockReturnValue(2600);
    audio.playCommentaryClip.mock.calls[0]![1]();
    voice.setSpeed(2);
    clock.mockReturnValue(22599);
    voice.offer('scrum:knock-on', '', { scrumJoke: 'test' }); voice.flush();
    expect(spoken()).toEqual(['penalty', 'whistle', 'scrum']);
    clock.mockReturnValue(22600);
    voice.offer('scrum:knock-on', '', { scrumJoke: 'test' }); voice.flush();
    expect(spoken()).toEqual(['penalty', 'whistle', 'scrum', 'scrum-joke']);
  } finally { clock.mockRestore(); }
});
