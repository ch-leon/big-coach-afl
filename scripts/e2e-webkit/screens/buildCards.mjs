import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { BASE, IPHONE_UA, OUT_ROOT, toGrounds, closeWeekSummary, confirmStartingLeague, cardOverlapProblems, pictureProblems, reachProblems, recruitListView, waitForClubForm } from '../common.mjs';

const screen = '[data-screen-key="build"]';
const card = (id) => `${screen} [data-build-card="${id}"]`;
const view = (id) => `${screen} [data-build-layout="${id}"]`;
const place = '[data-place-facility="trainingPaddock"]';
const placement = '.nrl-placebar:not([hidden])';

export async function runBuildCards(browser) {
  const out = join(OUT_ROOT, 'webkit', 'build-cards');
  mkdirSync(out, { recursive: true });
  let failures = 0;
  for (const [width, height] of [[390, 844], [375, 667], [844, 390], [667, 375]]) {
    const landscape = width > height;
    // The game shows the rotate prompt on touch portrait devices. Check the playable portrait layout.
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: landscape, isMobile: landscape, deviceScaleFactor: 2, userAgent: IPHONE_UA });
    await context.addInitScript(() => localStorage.setItem('aussie-sim.iosInstallHintShown', '1'));
    await context.addInitScript(closeWeekSummary);
    await context.addInitScript(recruitListView); // signs from the Recruit List rows
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const press = (sel) => page.locator(sel).click();
    // Build is CLUB's first tile (#1377), and there is no home tab: the lit tab closes a screen.
    const openBuild = async () => {
      if (!(await page.locator('.nrl-nav-sheet:not([hidden])').count())) await press('.nrl-nav [data-nav-more]');
      await press('.nrl-nav-sheet [data-screen="build"]');
    };
    const home = () => toGrounds(page, (loc) => loc.click());
    try {
      await page.goto(BASE);
      if (width === 844) await page.evaluate(() => {
        for (const [side, px] of [['l', 47], ['r', 47], ['b', 21]]) document.documentElement.style.setProperty(`--nrl-safe-${side}`, `${px}px`);
      });
      await waitForClubForm(page);
      await press('[data-nrl-start]');
      await confirmStartingLeague(page, press);
      await press('[data-expansion-work]');
      await openBuild();
      await page.locator(screen).waitFor();
      // Cards is the default (#1115): nothing stored, no tap on the switch.
      assert.equal(await page.locator(view('cards')).getAttribute('aria-pressed'), 'true');
      assert.equal(await page.evaluate(() => localStorage.getItem('aussie-sim.buildView')), null);

      if (width === 667) {
        const before = await page.evaluate(() => window.__nrlState().money);
        await press(card('trainingPaddock'));
        assert.equal(await page.locator(placement).count(), 0, 'selecting a face does not enter placement');
        assert.equal(await page.evaluate(() => window.__nrlState().money), before);
        await press(place);
        await page.locator(placement).waitFor();
        assert.match(await page.locator(`${placement} [data-place-go]`).textContent(), /Build here · \$8,000/);
        await press(`${placement} [data-place-go]`);
        assert.deepEqual(await page.evaluate(() => {
          const s = window.__nrlState();
          return { money: s.money, facilities: s.facilities.map(f => [f.defId, f.level]) };
        }), { money: before - 8000, facilities: [['trainingPaddock', 1]] });
        await home();
        await press('.nrl-hud-actions > [data-hud="advance"]');
        await press('.nrl-mo-controls [data-pause]');
        await press('.nrl-mo-sheet [data-skip]');
        await press('.nrl-mo-ft [data-back-to-club]');
        await page.waitForFunction(() => window.__nrlState().week === 2);
      }
      await home();
      for (const size of ['normal', 'large', 'larger']) {
        if (size !== 'normal') {
          await home();
          await press('[data-nav-gear]'); // Settings is in the ⚙ menu (#1377)
          await press('.nrl-gear-menu [data-screen="settings"]');
          await press(`.nrl-settings-textsize [data-seg="${size}"]`);
          await press('.nrl-settings-modal .nrl-screen-x');
        }
        await openBuild();
        assert.equal(await page.locator(view('cards')).getAttribute('aria-pressed'), 'true');
        const paddock = page.locator(card('trainingPaddock'));
        assert.match(await paddock.textContent(), /Chase the Ute and Hot Potato/);
        assert.deepEqual(await pictureProblems(page, screen), []);
        assert.deepEqual(await cardOverlapProblems(page, screen), []);
        assert.ok(await paddock.locator('.nrl-loop-icon').count());
        assert.ok(await paddock.locator('.nrl-cardpart-inner').evaluate(el => el.scrollWidth <= el.clientWidth), 'facility copy fits its face');
        const id = width === 667 ? 'weightsRoom' : 'trainingPaddock';
        if (width === 667) {
          assert.equal(await paddock.getAttribute('aria-disabled'), 'true');
          await paddock.press('Enter');
          assert.ok(await page.locator('.nrl-build-bar .nrl-btn-primary').isDisabled());
          assert.match(await page.locator('.nrl-build-bar-detail').textContent(), /Built/);
        }
        const chosen = page.locator(card(id));
        await chosen.click();
        assert.equal(await chosen.getAttribute('aria-pressed'), 'true');
        if (width === 667 && size === 'normal') {
          await page.evaluate(() => window.__nrlNotify({ text: 'The grounds are ready for a new facility.', kind: 'success', ms: 4000 }));
          const toast = page.locator('.nrl-toast-lane[data-lane="dock"]:not([hidden]) > .nrl-toast').first();
          await toast.waitFor();
          const notice = await toast.boundingBox();
          const actions = await page.locator('.nrl-build-bar').boundingBox();
          assert.ok(notice && actions && actions.y + actions.height <= notice.y + 1, 'selection bar clear of the toast');
        }
        assert.match(await page.locator('.nrl-build-bar').innerText(), /one-off cost/i);
        assert.match(await page.locator('.nrl-build-bar-detail').innerText(), /No recurring upkeep/i);
        const pane = page.locator('.nrl-build-browser');
        await pane.evaluate(el => { el.scrollTop = 0; });
        const controls = [
          view('list'), view('cards'), ...['all', 'training', 'club'].map(id => `${screen} [data-seg="${id}"]`),
          `[data-place-facility="${id}"]`,
        ];
        assert.deepEqual(await reachProblems(page, screen, controls), []);
        for (const selector of controls) {
          const rect = await page.locator(selector).boundingBox();
          assert.ok(rect && rect.width >= 43.99 && rect.height >= 43.99, `${selector} must be at least 44×44`);
        }
        assert.ok(await pane.evaluate(el => el.scrollWidth <= el.clientWidth && el.clientHeight >= 44), 'catalogue scrolls vertically only');
        const dock = await page.locator('.nrl-nav').boundingBox();
        const bar = await page.locator('.nrl-build-bar').boundingBox();
        // Above the dock, or right of it when it stands as the rail (#1633).
        assert.ok(dock && bar && (bar.y + bar.height <= dock.y + 1 || bar.x >= dock.x + dock.width - 1), 'selection bar clear of the dock');
        if ((width === 390 && size === 'normal') || (width === 844 && size === 'normal') || (width === 667 && size === 'larger')) {
          if (landscape) await pane.evaluate(el => { el.scrollTop += el.querySelector('.nrl-build-card-grid').getBoundingClientRect().top - el.getBoundingClientRect().top; });
          const name = size === 'larger' ? 'larger' : landscape ? 'landscape' : 'portrait';
          await page.screenshot({ path: join(out, `${name}.png`), animations: 'disabled' });
        }
      }
      if (width === 667) {
        const locked = page.locator(card('teamGym'));
        assert.equal(await locked.getAttribute('aria-disabled'), 'true');
        await locked.press('Enter');
        assert.ok(await page.locator('.nrl-build-bar .nrl-btn-primary').isDisabled());
        assert.match(await page.locator('.nrl-build-bar-detail').textContent(), /Opens at/);
        await press(view('list'));
        assert.equal(await page.locator(card('trainingPaddock')).count(), 0);
        await home();
        await openBuild();
        assert.equal(await page.locator(view('list')).getAttribute('aria-pressed'), 'true');
      }
      console.log(`ok Build Cards ${width}x${height} at Normal, Large and Larger`);
    } catch (error) {
      failures++;
      console.log(`FAIL Build Cards ${width}x${height} — ${error.message}`);
      await page.screenshot({ path: join(out, `failure-${width}x${height}.png`), animations: 'disabled' }).catch(() => {});
    } finally {
      await context.close();
    }
  }
  return failures;
}
