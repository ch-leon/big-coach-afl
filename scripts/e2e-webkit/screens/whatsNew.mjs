import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BASE, confirmStartingLeague, IPHONE_UA, reachProblems, waitForClubForm } from '../common.mjs';

const notes = JSON.parse(readFileSync('src/content/changelog.json', 'utf8'));

export async function runWhatsNew(browser) {
  for (const [width, height] of [[667, 375], [844, 390]]) {
    const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true,
      userAgent: IPHONE_UA, serviceWorkers: 'block' });
    const page = await ctx.newPage();
    page.setDefaultTimeout(15000);
    const tap = selector => page.locator(selector).tap();
    const card = page.locator('.nrl-whats-new');
    const check = async (box, selector) => {
      const target = page.locator(selector);
      await target.scrollIntoViewIfNeeded();
      const size = await target.boundingBox();
      assert.ok(size.width >= 44 && size.height >= 44, selector);
      assert.deepEqual(await reachProblems(page, box, [selector]), []);
      await target.tap();
    };
    try {
      await page.goto(BASE);
      await waitForClubForm(page);
      await page.locator('[data-nrl-clubname]').fill('Test Club');
      await tap('[data-nrl-start]');
      await confirmStartingLeague(page);
      await tap('[data-expansion-work]');
      assert.equal(await card.count(), 0);
      assert.equal(await page.evaluate(() => localStorage.getItem('aussie-sim.lastSeenVersion')), notes[0].version);
      await page.evaluate(() => localStorage.setItem('aussie-sim.lastSeenVersion', '0.0.1'));
      await page.reload();
      await tap('[data-nrl-continue-1]');
      await card.waitFor();
      assert.equal(await card.locator('h2').textContent(), "What's new in " + notes[0].version);
      assert.deepEqual(await card.locator('li').allTextContents(), notes[0].bullets);
      await check('.nrl-whats-new', '.nrl-whats-new .nrl-btn-primary');
      await page.reload();
      await tap('[data-nrl-continue-1]');
      await tap('[data-nav-gear]'); // Settings is in the ⚙ menu (#1377)
      await tap('.nrl-gear-menu [data-screen="settings"]');
      assert.equal(await card.count(), 0);
      await check('.nrl-settings-modal', '.nrl-all-changes');
      const list = page.locator('.nrl-release-notes .nrl-modal-scroll');
      assert.deepEqual(await list.locator('h3').allTextContents(), notes.map(n => n.version + ' · ' + n.date));
      assert.deepEqual(await list.locator('li').allTextContents(), notes.flatMap(n => [...n.bullets, ...(n.details ?? [])]));
      await list.locator('li').last().scrollIntoViewIfNeeded();
      assert.ok(await list.evaluate(node => node.scrollWidth <= node.clientWidth));
      await check('.nrl-release-notes', '.nrl-release-notes .nrl-screen-x');
      console.log('ok release notes', width, height);
    } finally { await ctx.close(); }
  }
  return 0;
}
