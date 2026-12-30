// #455. Run after e2e:analytics (its fake-token build), or pass a local dist.
// All requests are intercepted. Failures, attempts and aborts never reach a server.
import assert from 'node:assert/strict';
import { join, resolve, sep } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { chromium } from 'playwright-core';

const root = resolve(process.argv[2] ?? join(process.env.E2E_OUT ?? 'e2e-output', 'dist-analytics'));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? '/opt/pw-browsers/chromium' });
const origin = 'https://localhost';
const key = 'aussie-sim.shareStats';
const failures = [];
try {
  for (const scenario of ['blocked-choice', 'failed', 'in-flight', 'other-tab']) {
    const ctx = await browser.newContext({
      serviceWorkers: 'block', hasTouch: true, viewport: { width: 844, height: 390 },
      userAgent: 'Mozilla/5.0 (Linux; Android 16) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36',
    });
    await ctx.addInitScript(() => {
      Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
      const original = window.fetch;
      window.attempts = [];
      window.fetch = (url, options) => {
        if (String(url).startsWith('https://eu.i.posthog.com/')) {
          const entry = { consent: localStorage.getItem('aussie-sim.shareStats'), aborted: false };
          window.attempts.push(entry);
          options?.signal?.addEventListener('abort', () => { entry.aborted = true; });
        }
        return original(url, options);
      };
    });
    const events = [];
    let sdkLoads = 0;
    let withdrawn = false;
    let release;
    const hold = new Promise(resolve => { release = resolve; });
    await ctx.route('**/*', async route => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.origin === origin) {
        if (url.pathname.includes('posthogClient-')) sdkLoads++;
        if (url.pathname === '/blank') return route.fulfill({ contentType: 'text/html', body: 'blank' });
        const path = resolve(root, url.pathname === '/' ? 'index.html' : '.' + url.pathname);
        if (!path.startsWith(root + sep)) return route.abort();
        return route.fulfill({ path }).catch(() => route.abort());
      }
      if (url.origin !== 'https://eu.i.posthog.com') return route.abort();
      const b = req.postDataBuffer();
      const event = JSON.parse((b[0] === 31 ? gunzipSync(b) : b).toString());
      for (const e of Array.isArray(event) ? event : event.batch ?? [event]) {
        events.push({ name: e.event, code: e.properties.failure_code, withdrawn });
      }
      if (scenario !== 'failed') await hold;
      await route.abort('internetdisconnected').catch(() => {});
    });
    const page = await ctx.newPage();
    page.setDefaultTimeout(15000);
    if (scenario === 'blocked-choice') await page.addInitScript(k => {
      const write = Storage.prototype.setItem;
      Storage.prototype.setItem = function (name, value) {
        if (name === k && value === 'yes') {
          window.failedConsentWrite = true;
          throw new DOMException('Full', 'QuotaExceededError');
        }
        return write.call(this, name, value);
      };
      window.choices = [];
      window.addEventListener('storage', event => {
        if (event.key === k || event.key === null) window.choices.push(event.newValue);
      });
    }, key);
    await page.goto(origin + '/?analytics-probe=handled');
    await page.locator('[data-share-ask]').getByRole('button', { name: 'Share stats' }).click();
    if (await page.locator('[data-nrl-prologue-start]').count()) await page.locator('[data-nrl-back]').click();
    await page.locator('[data-nrl-settings]').first().click();
    if (scenario === 'blocked-choice') {
      assert.ok(await page.evaluate(() => window.failedConsentWrite));
      await page.waitForTimeout(4500);
      const other = await ctx.newPage();
      await other.goto(origin + '/blank');
      await other.evaluate(k => localStorage.setItem(k, 'no'), key);
      await page.waitForFunction(() => window.choices.includes('no'));
      await page.evaluate(() => { void Promise.reject(new TypeError('after-no')); });
      await other.evaluate(() => localStorage.clear());
      await page.waitForFunction(() => window.choices.includes(null));
      await page.evaluate(() => { void Promise.reject(new RangeError('after-clear')); });
      await page.waitForTimeout(1500);
      release();
      console.log(scenario, { sdkLoads, events, attempts: await page.evaluate(() => window.attempts) });
      assert.equal(sdkLoads, 0, 'failed opt-in must leave the SDK unloaded');
      assert.deepEqual(events, []);
      await ctx.close();
      continue;
    }
    for (let n = 0; n < 150 && !events.some(e => e.code === 'synthetic_probe'); n++) await page.waitForTimeout(100);
    assert.ok(events.some(e => e.name === '$exception' && e.code === 'synthetic_probe'), 'positive control');
    if (scenario === 'other-tab') {
      const other = await ctx.newPage();
      await other.goto(origin + '/blank');
      await other.evaluate(k => localStorage.setItem(k, 'no'), key);
    } else {
      await page.locator('[aria-label="Share play stats"]').click();
    }
    assert.equal(await page.evaluate(k => localStorage.getItem(k), key), 'no');
    withdrawn = true;
    await page.waitForTimeout(100);
    release();
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));
    await page.waitForTimeout(6500); // beyond maximum first jitter and two SDK polls
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await page.waitForTimeout(500);
    const attempts = await page.evaluate(() => window.attempts);
    await page.reload();
    await page.waitForTimeout(1200);
    console.log(scenario, { events, attempts });
    if (events.some(e => e.withdrawn) || attempts.some(a => a.consent !== 'yes')) failures.push(scenario + ': late request');
    if (scenario !== 'failed' && !attempts.some(a => a.aborted)) failures.push(scenario + ': not cancelled');
    await ctx.close();
  }
  assert.deepEqual(failures, []);
} finally {
  await browser.close();
}
