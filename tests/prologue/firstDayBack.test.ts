import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { __resetDemo, demoBlocked } from '../../src/commercial/demo';
import { __resetEntitlementService, getEntitlementService } from '../../src/commercial/entitlements';
import { __setCommercial } from '../../src/commercial/flags';
import { bus } from '../../src/core/events';
import { advanceWeeks, clearTickHooks, clearHeldWeek } from '../../src/core/time';
import { registerFixturesSystem } from '../../src/systems/fixtures';
import { getState } from '../../src/core/state';
import { closeTopMost } from '../../src/ui/back';
import { closeModal, dialogOpen } from '../../src/ui/dom';
import { showLocalOffer } from '../../src/ui/prologue/localOffer';
import { stubDocument, type StubNode } from '../ui/stubDom';
import { localClub, localStore, reopen } from './local';

let reload: ReturnType<typeof vi.fn>;
beforeEach(() => { localStore(); });
// The career saves first; only then the page stands in for the app.
function page() {
  stubDocument();
  reload = vi.fn();
  vi.stubGlobal('location', { reload, pathname: '/', search: '', hash: '' });
  vi.stubGlobal('history', { replaceState: vi.fn() });
}
afterEach(() => {
  closeModal();
  clearHeldWeek();
  clearTickHooks();
  bus.clear();
  __setCommercial(null);
  __resetDemo();
  __resetEntitlementService();
  vi.unstubAllGlobals();
});

const sheet = () => (document.body as unknown as StubNode).querySelector('[data-nrl-local]')!;

it('enters Week 1 for free, then Back and Not now leave Week 2 open for review', async () => {
  await localClub();
  page();
  expect(demoBlocked(reopen())).toBe(false);
  showLocalOffer();
  expect(dialogOpen()).toBe(false);
  registerFixturesSystem();
  advanceWeeks(1);
  const saved = reopen();
  expect(saved.week).toBe(2);
  expect(dialogOpen()).toBe(false);
  for (const leave of [() => closeTopMost(), () => sheet().querySelector('[data-nrl-paywall-later]')!.click()]) {
    showLocalOffer();
    expect(sheet().querySelector('[data-nrl-paywall-buy]')!.textContent).toBe('Unlock full career');
    expect(sheet().querySelector('[data-nrl-paywall-later]')!.textContent).toBe('Not now');
    expect(sheet().querySelector('[data-nrl-paywall-replay]')).toBeNull();
    leave();
    expect(dialogOpen()).toBe(false);
    expect(demoBlocked()).toBe(true);
    expect(getState()).toEqual(saved);
  }
  showLocalOffer();
  await getEntitlementService().purchase('standard');
  expect(dialogOpen()).toBe(false);
  expect(demoBlocked()).toBe(false);
  expect(reopen()).toEqual(saved);
  expect(reload).not.toHaveBeenCalled();
});
