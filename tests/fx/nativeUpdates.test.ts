import { describe, expect, it, vi } from 'vitest';
import { App } from '@capacitor/app';
import { CapacitorHttp } from '@capacitor/core';
import { AppUpdate, AppUpdateAvailability, AppUpdateResultCode, FlexibleUpdateInstallStatus } from '@capawesome/capacitor-app-update';
import { checkIphone, checkPlay, claimLookup, shouldShowUpdate } from '../../src/fx/nativeUpdates';
import { APP_VERSION } from '../../src/content/releases';

const iphone = { id: 'com.example.coach', name: 'Coach', version: '2.3.4', build: '12' };
vi.mock('@capacitor/app', () => ({ App: { getInfo: vi.fn(async () => iphone) } }));
vi.mock('@capacitor/core', () => ({ CapacitorHttp: { get: vi.fn() } }));
vi.mock('@capawesome/capacitor-app-update', async () => ({
  ...await import('@capawesome/capacitor-app-update/dist/esm/definitions'),
  AppUpdate: { getAppUpdateInfo: vi.fn(), addListener: vi.fn(), startFlexibleUpdate: vi.fn(), completeFlexibleUpdate: vi.fn() },
}));

function storage() {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); },
    removeItem: (k: string) => { data.delete(k); } };
}

describe('native updates', () => {
  it.each([
    ['1.10.0', null, false, false, true],
    ['1.9.0', null, false, false, false],
    ['1.8.9', null, false, false, false],
    [null, null, false, false, false],
    ['bad', null, false, false, false],
    ['1.10.0', '1.10.0', false, false, false],
    ['1.10.0', '1.9.1', false, false, true],
    ['1.10.0', null, true, false, false],
    ['1.10.0', null, false, true, false],
  ] as const)('latest %s, dismissed %s, match %s, notes %s', (latest, dismissed, match, notes, expected) => {
    expect(shouldShowUpdate('1.9.0', latest, dismissed, match, notes)).toBe(expected);
  });

  it('compares Play codes numerically and respects Later for this code only', () => {
    expect(shouldShowUpdate(9, 10, '9', false)).toBe(true);
    expect(shouldShowUpdate(9, 10, '10', false)).toBe(false);
    expect(shouldShowUpdate(10, 9, null, false)).toBe(false);
    expect(shouldShowUpdate(9, NaN, null, false)).toBe(false);
  });

  it('limits even an offline lookup to one attempt per 24 hours', async () => {
    const store = storage();
    vi.mocked(CapacitorHttp.get).mockRejectedValueOnce(new Error('offline'));
    const show = vi.fn();
    await expect(checkIphone(store, show)).rejects.toThrow('offline');
    await checkIphone(store, show);
    expect(CapacitorHttp.get).toHaveBeenCalledOnce();
    expect(show).not.toHaveBeenCalled();
    expect(claimLookup(store, Date.now() + 86400000)).toBe(true);
  });

  it('looks up the configured AU listing and opens its Apple URL only on tap', async () => {
    const bundleId = iphone.id;
    const version = '2.3.5';
    vi.mocked(CapacitorHttp.get).mockResolvedValueOnce({ status: 200, url: '', headers: {},
      data: { results: [{ bundleId, version, trackId: 42 }] } });
    const show = vi.fn();
    await checkIphone(storage(), show);
    expect(CapacitorHttp.get).toHaveBeenLastCalledWith(expect.objectContaining({
      url: 'https://itunes.apple.com/lookup?bundleId=' + bundleId + '&country=au',
    }));
    expect(show).toHaveBeenCalledWith(expect.objectContaining({ installed: iphone.version, version }));
    const open = vi.fn();
    vi.stubGlobal('window', { open });
    try {
      await show.mock.calls[0][0].accept();
      expect(open).toHaveBeenCalledWith('https://apps.apple.com/au/app/id42', '_blank');
    } finally { vi.unstubAllGlobals(); }
  });

  it.each(['', 'com.example.coach.dev', 'unresolved', 'bad.id&country=us'])('skips invalid or test ID %s without using the daily attempt', async id => {
    vi.mocked(App.getInfo).mockResolvedValueOnce({ ...iphone, id });
    vi.mocked(CapacitorHttp.get).mockClear();
    const store = storage();
    await checkIphone(store, vi.fn());
    expect(CapacitorHttp.get).not.toHaveBeenCalled();
    expect(claimLookup(store, Date.now())).toBe(true);
  });

  it('never substitutes a Play ID when native metadata is unavailable', async () => {
    vi.mocked(App.getInfo).mockRejectedValueOnce(new Error('no bridge'));
    vi.mocked(CapacitorHttp.get).mockClear();
    await expect(checkIphone(storage(), vi.fn())).rejects.toThrow('no bridge');
    expect(CapacitorHttp.get).not.toHaveBeenCalled();
  });

  it.each([
    [503, iphone.id, '3.0.0', 42], [200, 'other.bundle', '3.0.0', 42],
    [200, iphone.id, '3.0.0', 0], [200, iphone.id, 'bad', 42],
    [200, iphone.id, '2.3.4', 42], [200, iphone.id, '2.3.3', 42],
  ] as const)('ignores unrelated or unavailable Apple response %s %s %s %s', async (status, bundleId, version, trackId) => {
    vi.mocked(CapacitorHttp.get).mockResolvedValueOnce({ status, url: '', headers: {},
      data: { results: [{ bundleId, version, trackId }] } });
    const show = vi.fn();
    await checkIphone(storage(), show);
    expect(show).not.toHaveBeenCalled();
  });

  it('starts a flexible download on tap and waits for a separate restart tap', async () => {
    vi.mocked(AppUpdate.getAppUpdateInfo).mockResolvedValue({ currentVersionCode: '9', availableVersionCode: '10',
      currentVersionName: APP_VERSION, updateAvailability: AppUpdateAvailability.UPDATE_AVAILABLE, flexibleUpdateAllowed: true });
    vi.mocked(AppUpdate.addListener).mockResolvedValue({ remove: vi.fn().mockResolvedValue(undefined) });
    vi.mocked(AppUpdate.startFlexibleUpdate).mockResolvedValue({ code: AppUpdateResultCode.OK });
    const show = vi.fn();
    await checkPlay(show);
    expect(AppUpdate.startFlexibleUpdate).not.toHaveBeenCalled();
    await show.mock.calls[0][0].accept();
    expect(AppUpdate.startFlexibleUpdate).toHaveBeenCalledOnce();
    vi.mocked(AppUpdate.addListener).mock.calls[0][1]({ installStatus: FlexibleUpdateInstallStatus.DOWNLOADED,
      bytesDownloaded: 100, totalBytesToDownload: 100 });
    expect(show).toHaveBeenLastCalledWith(expect.objectContaining({ version: 10, restart: true }));
    expect(AppUpdate.completeFlexibleUpdate).not.toHaveBeenCalled();
    await show.mock.calls[1][0].accept();
    expect(AppUpdate.completeFlexibleUpdate).toHaveBeenCalledOnce();
  });

  it('recovers a completed download at launch even when a new download is unavailable', async () => {
    vi.mocked(AppUpdate.getAppUpdateInfo).mockResolvedValueOnce({
      currentVersionCode: '9', availableVersionCode: '10', currentVersionName: APP_VERSION,
      installStatus: FlexibleUpdateInstallStatus.DOWNLOADED,
      updateAvailability: AppUpdateAvailability.UPDATE_IN_PROGRESS, flexibleUpdateAllowed: false,
    });
    const show = vi.fn();
    await checkPlay(show);
    expect(show).toHaveBeenCalledWith(expect.objectContaining({ version: 10, restart: true }));
  });

  it('shows Restart when a download already in progress at launch finishes', async () => {
    vi.mocked(AppUpdate.getAppUpdateInfo).mockResolvedValueOnce({
      currentVersionCode: '9', availableVersionCode: '10', currentVersionName: APP_VERSION,
      installStatus: FlexibleUpdateInstallStatus.DOWNLOADING,
      updateAvailability: AppUpdateAvailability.UPDATE_IN_PROGRESS, flexibleUpdateAllowed: false,
    });
    const remove = vi.fn().mockResolvedValue(undefined);
    vi.mocked(AppUpdate.addListener).mockClear().mockResolvedValue({ remove });
    const show = vi.fn();
    await checkPlay(show);
    expect(show).not.toHaveBeenCalled();
    expect(AppUpdate.addListener).toHaveBeenCalledOnce();
    vi.mocked(AppUpdate.addListener).mock.calls[0][1]({ installStatus: FlexibleUpdateInstallStatus.DOWNLOADED,
      bytesDownloaded: 100, totalBytesToDownload: 100 });
    expect(show).toHaveBeenCalledWith(expect.objectContaining({ version: 10, restart: true }));
    await Promise.resolve();
    expect(remove).toHaveBeenCalled();
  });

  it('recovers a Play download after process death without a native callback', async () => {
    vi.useFakeTimers();
    try {
      const info = { currentVersionCode: '9', availableVersionCode: '10', currentVersionName: APP_VERSION,
        updateAvailability: AppUpdateAvailability.UPDATE_IN_PROGRESS };
      vi.mocked(AppUpdate.getAppUpdateInfo)
        .mockResolvedValueOnce({ ...info, installStatus: FlexibleUpdateInstallStatus.PENDING })
        .mockResolvedValueOnce({ ...info, installStatus: FlexibleUpdateInstallStatus.DOWNLOADING })
        .mockResolvedValueOnce({ ...info, installStatus: FlexibleUpdateInstallStatus.DOWNLOADED });
      const remove = vi.fn().mockResolvedValue(undefined);
      vi.mocked(AppUpdate.addListener).mockResolvedValueOnce({ remove });
      const show = vi.fn();
      await checkPlay(show);
      await vi.advanceTimersByTimeAsync(30000);
      expect(show).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(30000);
      expect(show).toHaveBeenCalledWith(expect.objectContaining({ version: 10, restart: true }));
      expect(remove).toHaveBeenCalledOnce();
      expect(vi.getTimerCount()).toBe(0);
    } finally { vi.useRealTimers(); }
  });
});
