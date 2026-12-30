// #2124: exercise real worker installation and update consent against three web
// builds at the same URL. See docs/QA-pwa.md for preparing the builds.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile, readdir } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import { chromium } from 'playwright-core';

const [before, unchanged, changed, base = '/'] = process.argv.slice(2);
assert(before && unchanged && changed && /^\/(?:[\w-]+\/)*$/.test(base),
  'Usage: node scripts/e2e-pwa-uk-update.mjs <before> <same-pack update> <changed-pack update> [base path]');
const ukPattern = /^uk-[\w-]+\.js$/;
const ukChunks = async dir => (await readdir(join(dir, 'assets'))).filter(name => ukPattern.test(name));
const oldChunks = await ukChunks(before);
const sameChunks = await ukChunks(unchanged);
const newChunks = await ukChunks(changed);
const updatedEntry = (await readdir(join(changed, 'assets'))).find(name => /^index-[\w-]+\.js$/.test(name));
assert(oldChunks.length && newChunks.length);
assert(updatedEntry, 'Expected the changed build to have an application entry chunk');
assert.deepEqual(sameChunks, oldChunks, 'Unchanged build must have the same UK chunk hashes');
assert.notDeepEqual(newChunks, oldChunks, 'Changed build must have different UK chunk hashes');
assert.notDeepEqual(await readFile(join(before, 'sw.js')), await readFile(join(unchanged, 'sw.js')),
  'Unchanged pack test still needs a new worker');

const fixtures = new URL('../tests/fixtures/saves/league-career/', import.meta.url);
const uk = await readFile(new URL('v32-uk-week-6.json', fixtures), 'utf8');
const au = await readFile(new URL('v32-au-week-6.json', fixtures), 'utf8');
const cacheName = 'aussie-uk-pack-' + base;
const types = {
  '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.png': 'image/png',
  '.woff2': 'font/woff2', '.m4a': 'audio/mp4', '.webmanifest': 'application/manifest+json',
};

let dist, fallback, registrationGate, ukUnavailable;
const downloaded = [];
const server = createServer(async (req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname;
  if (!pathname.startsWith(base)) return res.writeHead(404).end();
  const asset = pathname.slice(base.length);
  if (asset === 'sw.js') await registrationGate;
  const optionalUk = ukPattern.test(asset.replace(/^assets\//, ''));
  if (optionalUk) {
    downloaded.push(asset);
    if (ukUnavailable) return res.writeHead(503).end();
  }
  const file = asset === '' || asset === fallback ? 'index.html' : asset === 'privacy' ? 'privacy.html' : asset;
  try {
    const data = await readFile(join(dist, file));
    res.writeHead(200, {
      'Content-Type': types[extname(file)] ?? 'application/octet-stream',
      'Cache-Control': 'no-store',
    }).end(data);
  } catch {
    res.writeHead(404).end();
  }
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
const url = origin + base + '?e2e';
const packUrls = chunks => chunks.map(name => origin + base + 'assets/' + name);

async function openCareer(page, slot, pack) {
  await page.locator('[data-nrl-continue-' + slot + ']').click();
  await page.locator('.nrl-dock').waitFor();
  await page.waitForFunction(pack => window.__nrlState?.().pack === pack, pack);
}

async function startControlledCareer(page, control, pack) {
  await page.goto(url);
  // The game registers its worker when the club first opens.
  await openCareer(page, 1, pack);
  await control();
  await openCareer(page, 1, pack);
}

async function waitForPacks(page, chunks) {
  await page.waitForFunction(async ([name, urls]) => {
    if (!await caches.has(name)) return false;
    const cache = await caches.open(name);
    const responses = await Promise.all(urls.map(url => cache.match(url)));
    return responses.every(response => response?.headers.get('content-type') === 'application/javascript');
  }, [cacheName, packUrls(chunks)]);
}

async function installUpdate(page) {
  return page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    if (reg.waiting) return reg.waiting.state;
    const state = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Worker update did not settle')), 30000);
      const watch = () => {
        const next = reg.installing;
        if (!next) return;
        const settle = () => {
          if (next.state !== 'installed' && next.state !== 'redundant') return;
          clearTimeout(timeout);
          resolve(next.state);
        };
        next.addEventListener('statechange', settle);
        settle();
      };
      reg.addEventListener('updatefound', watch, { once: true });
      watch();
    });
    const [outcome] = await Promise.all([state, reg.update()]);
    return outcome;
  });
}

async function acceptUpdate(page, build) {
  const reload = page.locator('[data-nrl-update] button', { hasText: 'Reload' });
  await Promise.all([page.waitForEvent('domcontentloaded'), reload.click()]);
  if (build === changed) await page.waitForFunction(name => document.querySelector('script[type=module]').src.endsWith('/' + name), updatedEntry);
}

async function storedUkSave(page) {
  const save = await page.evaluate(() => localStorage.getItem('aussie-sim-save-slot-1'));
  assert(save, 'The UK career save must still exist');
  return save;
}

function careerFields(save) {
  const { clubId, clubName, pack, season, week, money, settings } = JSON.parse(save);
  return { clubId, clubName, pack, season, week, money, settings };
}

async function scenario(browser, title, start, saves, run) {
  if (process.env.E2E_SCENARIO && !title.includes(process.env.E2E_SCENARIO)) return;
  console.log('RUN  ' + title + ' (' + base + ')');
  dist = start;
  fallback = undefined;
  registrationGate = undefined;
  ukUnavailable = false;
  downloaded.length = 0;
  const context = await browser.newContext({
    viewport: { width: 1160, height: 660 },
    storageState: {
      cookies: [],
      origins: [{
        origin,
        localStorage: saves.map((value, index) => ({ name: 'aussie-sim-save-slot-' + (index + 1), value })),
      }],
    },
  });
  context.setDefaultTimeout(30000);
  const workerErrors = [];
  const page = await context.newPage();
  try {
    const cdp = await context.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('ServiceWorker.enable');
    cdp.on('ServiceWorker.workerErrorReported', ({ errorMessage }) => workerErrors.push(errorMessage.errorMessage));
    const offline = async () => {
      await context.setOffline(true);
      await cdp.send('Network.clearBrowserCache');
    };
    const control = async () => {
      const scope = await page.evaluate(() => new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Service worker did not become ready')), 30000);
        navigator.serviceWorker.ready.then(reg => {
          clearTimeout(timeout);
          resolve(reg.scope);
        });
      }));
      assert.equal(scope, origin + base);
      await page.reload();
      await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    };
    await run({ page, context, control, offline });
    console.log('PASS ' + title + ' (' + base + ')');
  } catch (error) {
    if (workerErrors.length) console.error(workerErrors);
    console.error(await page.locator('body').innerText({ timeout: 1000 }).then(text => text.slice(0, 1000), () => ''));
    throw error;
  } finally {
    await context.setOffline(false);
    await context.close();
  }
}

let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  await scenario(browser, 'first UK load handed off before worker control', changed, [uk], async ({ page, control, offline }) => {
    const gate = Promise.withResolvers();
    registrationGate = gate.promise;
    try {
      await page.goto(url);
      await openCareer(page, 1, 'uk');
      assert.equal(await page.evaluate(() => navigator.serviceWorker.controller), null);
    } finally {
      gate.resolve();
    }
    await control();
    await waitForPacks(page, newChunks);
    await offline();
    await page.reload();
    await openCareer(page, 1, 'uk');
  });

  for (const [build, chunks] of [[unchanged, sameChunks], [changed, newChunks]]) {
    await scenario(browser, 'offline update with ' + (build === changed ? 'changed' : 'unchanged') + ' UK pack', before, [uk, au],
      async ({ page, context, control, offline }) => {
        await startControlledCareer(page, control, 'uk');
        await waitForPacks(page, oldChunks);
        await offline();
        await page.reload();
        await openCareer(page, 1, 'uk');
        await context.setOffline(false);
        dist = build;
        assert.equal(await installUpdate(page), 'installed');
        await waitForPacks(page, chunks);
        const save = await storedUkSave(page);
        await offline();
        await acceptUpdate(page, build);
        assert.deepEqual(careerFields(await storedUkSave(page)), careerFields(save));
        await openCareer(page, 1, 'uk');
      });
  }

  await scenario(browser, 'HTML fallback blocks update and reconnect retries online', before, [uk],
    async ({ page, context, control, offline }) => {
      await startControlledCareer(page, control, 'uk');
      await waitForPacks(page, oldChunks);
      dist = changed;
      fallback = 'assets/' + newChunks.find(name => !oldChunks.includes(name));
      assert.equal(await installUpdate(page), 'redundant');
      const newUrls = packUrls(newChunks.filter(name => !oldChunks.includes(name)));
      const cachedNewUrls = await page.evaluate(async ([name, urls]) => {
        const cache = await caches.open(name);
        return (await Promise.all(urls.map(url => cache.match(url)))).filter(Boolean).length;
      }, [cacheName, newUrls]);
      assert.equal(cachedNewUrls, 0);
      const save = await storedUkSave(page);
      await offline();
      await page.reload();
      assert.equal(await storedUkSave(page), save);
      await openCareer(page, 1, 'uk');
      fallback = undefined;
      await context.setOffline(false);
      assert.equal(await installUpdate(page), 'installed');
      await acceptUpdate(page, changed);
      await openCareer(page, 1, 'uk');
    });

  await scenario(browser, 'evicted pack preserves UK save and AU play; retry works online', before, [uk, au],
    async ({ page, context, control, offline }) => {
      await startControlledCareer(page, control, 'uk');
      await waitForPacks(page, oldChunks);
      dist = changed;
      assert.equal(await installUpdate(page), 'installed');
      assert.equal(await page.evaluate(name => caches.delete(name), cacheName), true);
      ukUnavailable = true;
      await offline();
      await acceptUpdate(page, changed);
      const save = await storedUkSave(page);
      const ukContinue = page.locator('[data-nrl-continue-1]');
      await ukContinue.click();
      await page.getByRole('button', { name: 'Reload to retry' }).waitFor();
      assert.equal(await storedUkSave(page), save);
      await openCareer(page, 2, 'au');
      await page.reload();
      await ukContinue.click();
      const retry = page.getByRole('button', { name: 'Reload to retry' });
      await retry.waitFor();
      ukUnavailable = false;
      await context.setOffline(false);
      await Promise.all([page.waitForEvent('domcontentloaded'), retry.click()]);
      await openCareer(page, 1, 'uk');
      await waitForPacks(page, newChunks);
    });

  await scenario(browser, 'AU install and update skip UK download; privacy remains separate', unchanged, [au],
    async ({ page, context, control, offline }) => {
      await startControlledCareer(page, control, 'au');
      // Seed an unrelated same-origin installation to prove it is not a UK
      // signal for the hosting path being updated.
      const otherPath = base === '/' ? '/nrl-sim/' : '/';
      await page.evaluate(async ([path, file]) => {
        const other = await caches.open('aussie-uk-pack-' + path);
        await other.put(path + 'assets/' + file, new Response('export {}', {
          headers: { 'Content-Type': 'application/javascript' },
        }));
      }, [otherPath, oldChunks[0]]);
      dist = changed;
      assert.equal(await installUpdate(page), 'installed');
      await offline();
      await acceptUpdate(page, changed);
      await openCareer(page, 1, 'au');
      await context.setOffline(false);
      await page.goto(origin + base + 'privacy');
      assert.match(await page.title(), /privacy/i);
      assert.deepEqual(downloaded, []);
    });
} finally {
  await browser?.close();
  server.close();
}
