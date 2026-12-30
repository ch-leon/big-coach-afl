import { afterEach, expect, it, vi } from 'vitest';
import { BATTERY_SAVER_KEY } from '../../src/core/storageKeys';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

it('stays off by default, persists on this device and reads storage only once per load', async () => {
  const store = new Map<string, string>();
  const getItem = vi.fn((k: string) => store.get(k) ?? null);
  vi.stubGlobal('localStorage', { getItem, setItem: (k: string, v: string) => store.set(k, v) });
  const prefs = await import('../../src/ui/batterySaver');
  expect(prefs.batterySaverOn()).toBe(false);
  prefs.setBatterySaver(true);
  expect(prefs.batterySaverOn()).toBe(true);
  expect(getItem).toHaveBeenCalledOnce();
  expect([...store.keys()]).toEqual([BATTERY_SAVER_KEY]);
  vi.resetModules();
  const reload = await import('../../src/ui/batterySaver');
  expect(reload.batterySaverOn()).toBe(true);
  reload.setBatterySaver(false);
  vi.resetModules();
  expect((await import('../../src/ui/batterySaver')).batterySaverOn()).toBe(false);
});

it('honours the switch for the session even with storage blocked', async () => {
  const { batterySaverOn, setBatterySaver } = await import('../../src/ui/batterySaver');
  expect(batterySaverOn()).toBe(false);
  setBatterySaver(true);
  expect(batterySaverOn()).toBe(true);
});
