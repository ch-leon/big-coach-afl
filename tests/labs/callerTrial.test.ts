import { afterEach, expect, it, vi } from 'vitest';
import { beginTrial } from '../../src/labs/callerTrial';
import { receiveTrialPack, verifyTrialPack } from '../../src/labs/callerTrialLaunch';
import { __setLabs, callerCEnabled, commentaryMode, devSettingsEntryVisible, labsBlocksAnalytics, setCommentaryMode, turnAllOff } from '../../src/labs/flags';
import manifest from '../../scripts/caller-c-lines.json';

const origin = 'https://big-coach-caller-c.straightcooked.workers.dev';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  __setLabs(null);
});

it('only accepts a pack from the original listening tab and origin', async () => {
  const source = { postMessage: vi.fn() } as unknown as Window;
  const target = new EventTarget();
  vi.stubGlobal('window', target);
  const answer = receiveTrialPack(source);
  expect(source.postMessage).toHaveBeenCalledWith({ type: 'caller-ready' }, origin);
  function send(from: string, sender: object, value: number) {
    const data = { type: 'caller-pack', pack: new Uint8Array([value]).buffer };
    target.dispatchEvent(Object.assign(new Event('message'), { origin: from, source: sender, data }));
  }
  send(origin + '.example.org', source, 1);
  send(origin, {}, 2);
  send(origin, source, 3);
  expect([...new Uint8Array(await answer)]).toEqual([3]);
});

it('stops listening if the authenticated tab does not answer', async () => {
  vi.useFakeTimers();
  const target = new EventTarget();
  vi.stubGlobal('window', target);
  const remove = vi.spyOn(target, 'removeEventListener');
  const answer = receiveTrialPack({ postMessage: vi.fn() } as unknown as Window);
  vi.advanceTimersByTime(10_000);
  await expect(answer).rejects.toThrow('timed out');
  expect(remove).toHaveBeenCalledWith('message', expect.any(Function));
});

it('refuses truncated packs and changed recordings of the right size', async () => {
  const bytes = manifest.lines.reduce((n, line) => n + line.bytes, 0);
  await expect(verifyTrialPack(new ArrayBuffer(bytes - 1))).rejects.toThrow('size');
  await expect(verifyTrialPack(new ArrayBuffer(bytes))).rejects.toThrow('Wrong clip');
});

it('overrides only this dev tab, respects Reset all and cannot enable Caller C in a release', () => {
  vi.stubEnv('VITE_APP_ENV', 'dev');
  vi.stubEnv('VITE_CALLER_C', '0');
  __setLabs({ visible: false, on: {}, hintsSeen: [], commentary: 'stock' });
  expect(callerCEnabled()).toBe(false);
  expect(commentaryMode()).toBe('stock');
  beginTrial(new Map());
  expect(commentaryMode()).toBe('caller-c');
  expect(labsBlocksAnalytics()).toBe(true);
  expect(devSettingsEntryVisible()).toBe(true);
  setCommentaryMode('phone');
  expect(commentaryMode()).toBe('phone');
  vi.stubEnv('VITE_APP_ENV', 'pages');
  expect(commentaryMode()).toBe('stock');
  expect(callerCEnabled()).toBe(false);
  vi.stubEnv('VITE_APP_ENV', 'dev');
  setCommentaryMode('caller-c');
  vi.stubEnv('VITE_RELEASE', '1');
  expect(callerCEnabled()).toBe(false);
  expect(commentaryMode()).toBe('off');
  vi.stubEnv('VITE_RELEASE', '0');
  vi.stubEnv('VITE_DEV_SETTINGS', '0');
  expect(callerCEnabled()).toBe(false);
  vi.stubEnv('VITE_DEV_SETTINGS', '1');
  turnAllOff();
  expect(commentaryMode()).toBe('off');
});
