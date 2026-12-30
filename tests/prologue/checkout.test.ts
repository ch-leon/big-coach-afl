import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { __resetAnalytics, startAnalytics } from '../../src/analytics';
import { initGameAnalytics } from '../../src/analytics/gameEvents';
import { __resetDemo, demoBlocked, demoStops } from '../../src/commercial/demo';
import {
  __resetEntitlementService, entitlementsFor, EntitlementService, getEntitlementService, type StorePurchase,
} from '../../src/commercial/entitlements';
import { __setCommercial } from '../../src/commercial/flags';
import { bus } from '../../src/core/events';
import { advanceWeeks, clearTickHooks, clearHeldWeek } from '../../src/core/time';
import { registerFixturesSystem } from '../../src/systems/fixtures';
import { getState } from '../../src/core/state';
import { slotKey } from '../../src/core/storageKeys';
import { buildPaywall } from '../../src/ui/screens/paywall';
import { stubDocument, type StubNode } from '../ui/stubDom';
import { localClub, localStore, reopen } from './local';

const events: { name: string; props: Record<string, string | boolean> }[] = [];
const names = () => events.map(e => e.name);
const tick = () => new Promise(resolve => setTimeout(resolve, 0));

beforeEach(async () => {
  localStore();
  events.length = 0;
  await startAnalytics({
    env: { MODE: 'production', VITE_POSTHOG_KEY: 'phc_fake0000000000000000' },
    page: { hash: '', search: '', labs: false, automated: false, doNotTrack: false, consent: true }, defer: run => run(),
    load: async () => ({ createClient: () => ({ capture: (name, props) => { events.push({ name, props }); } }) }),
  });
});
afterEach(() => {
  clearHeldWeek();
  clearTickHooks();
  bus.clear();
  __resetAnalytics();
  __setCommercial(null);
  __resetDemo();
  __resetEntitlementService();
  vi.unstubAllGlobals();
});

it('records completion once for the saved Round 1 result, never on setup, an early advance or reload', async () => {
  // No career observer during Saturday.
  bus.emit('facility:built', { id: 'f1', defId: 'canteen', level: 1, x: 0, y: 0 });
  const start = await localClub();
  const off = initGameAnalytics(start, true);
  expect(demoStops()).toBe(false);
  expect(names()).toEqual(['career_started']);
  off();
  const stop = initGameAnalytics(reopen(), false);
  registerFixturesSystem();
  advanceWeeks(1);
  expect(names().filter(name => name === 'demo_completed')).toHaveLength(1);
  stop();
  initGameAnalytics(reopen(), false);
  demoStops();
  expect(names().filter(name => name === 'demo_completed')).toHaveLength(1);
  expect(JSON.stringify(events)).not.toMatch(/Sam|Bandits|Patch|runId|fixtureId|slot|playerId|firstFacility|seed/i);
});

it('waits for a failed Round 1 save to recover before reporting completion or opening the offer', async () => {
  const start = await localClub();
  initGameAnalytics(start, true);
  registerFixturesSystem();
  const before = localStorage.getItem(slotKey(1));
  const write = localStorage.setItem;
  const offer = vi.fn();
  bus.on('commercial:demoEnded', offer);
  try {
    localStorage.setItem = (k, v) => { if (k !== slotKey(1)) write(k, v); };
    advanceWeeks(3);
    expect(getState().week).toBe(2);
    expect(localStorage.getItem(slotKey(1))).toBe(before);
    expect(offer).not.toHaveBeenCalled();
    expect(names()).not.toContain('demo_completed');
  } finally { localStorage.setItem = write; }
  advanceWeeks(1);
  expect(offer).toHaveBeenCalledOnce();
  expect(reopen().week).toBe(2);
  expect(names().filter(name => name === 'demo_completed')).toHaveLength(1);
});

it.each(['AU', 'US'])('only offers the current store in a saved test club in %s', country => {
  stubDocument();
  const offer = buildPaywall({
    reason: 'demo', country, storefront: 'ios',
    club: { name: 'Bandits', ground: 'The Patch', jersey: 'data:', later: vi.fn() },
  }, vi.fn()) as unknown as StubNode;
  expect(offer.textContent).toContain('Test store · No charge.');
  expect(offer.querySelectorAll('[data-nrl-paywall-buy]')).toHaveLength(1);
  expect(offer.querySelector('[data-nrl-paywall-buy="standard"]')).not.toBeNull();
  expect(offer.querySelector('[data-nrl-paywall-web]')).toBeNull();
  expect(offer.querySelector('[data-nrl-paywall-webprice]')).toBeNull();
});

it('retains the same slot through cancellation, offline failure, repeated taps, restore and a test purchase', async () => {
  const start = await localClub();
  initGameAnalytics(start, true);
  registerFixturesSystem();
  advanceWeeks(1);
  expect(reopen().week).toBe(2);
  const before = localStorage.getItem(slotKey(1));
  const service = getEntitlementService();
  const demo = service.snapshot();
  const request = vi.spyOn(service, 'purchaseWithResult')
    .mockResolvedValueOnce({ outcome: 'cancelled', entitlements: demo })
    .mockResolvedValueOnce({ outcome: 'failed', entitlements: demo });
  stubDocument();
  const close = vi.fn();
  const later = vi.fn();
  const root = buildPaywall({
    reason: 'demo', country: 'AU', storefront: 'ios', service,
    prices: { storePrice: t => t === 'standard' ? 'AUD store price' : 'Upgrade price', webPrice: () => 'web only' },
    club: { name: 'Bandits', ground: 'The Patch', jersey: 'data:', later },
  }, close) as unknown as StubNode;
  expect(root.textContent).toContain('Your club. Your legacy.');
  expect(root.textContent).toContain('The Patch');
  expect(root.textContent).toContain('AUD store price');
  expect(root.textContent).not.toContain('web only');
  const buy = root.querySelector('[data-nrl-paywall-buy]')!;
  buy.click(); buy.click();
  await tick();
  expect(request).toHaveBeenCalledTimes(1);
  buy.click();
  await tick();
  root.querySelector('[data-nrl-paywall-restore]')!.click();
  await tick();
  root.querySelector('[data-nrl-paywall-later]')!.click();
  expect(root.querySelector('[data-nrl-paywall-replay]')).toBeNull();
  expect(later).toHaveBeenCalledOnce();
  expect(close).not.toHaveBeenCalled();
  expect(demoBlocked(reopen())).toBe(true);
  buy.click();
  await tick();
  expect(close).toHaveBeenCalledOnce();
  expect(demoBlocked(reopen())).toBe(false);
  expect(localStorage.getItem(slotKey(1))).toBe(before);
  expect(events.filter(e => e.name === 'purchase_result').map(e => e.props.outcome)).toEqual(['cancelled', 'failed', 'test']);
  expect(names().filter(name => name === 'purchase_tapped')).toHaveLength(3);
  expect(JSON.stringify(events)).not.toMatch(/Sam|Bandits|Patch|slot|runId/i);
});

it('separates verified new store replies, a retried receipt, upgrades and restored ownership', async () => {
  const owned = entitlementsFor('standard', 'revenuecat');
  const current = async () => owned;
  const service = new EntitlementService({
    current, restore: current, refresh: current, onChange: () => () => {},
    purchase: async (tier): Promise<StorePurchase> => ({ entitlements: entitlementsFor(tier, 'revenuecat'), disposition: 'purchased' }),
  }, entitlementsFor('demo', 'revenuecat'));
  expect((await service.purchaseWithResult('standard')).outcome).toBe('confirmed');
  expect((await service.purchaseWithResult('standard')).outcome).toBe('already_owned');
  expect((await service.purchaseWithResult('allPlatforms')).outcome).toBe('confirmed');
  await service.restore();
  expect((await service.purchaseWithResult('standard')).outcome).toBe('already_owned');
});
