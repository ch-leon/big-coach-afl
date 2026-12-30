// #478: fresh Normal games, Upgrades / Can sign / All, sign and undo on landscape phones
// (docs/specs/recruit-redesign.md).
// Screenshots stay in CI's e2e-webkit-screens artifact.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { confirmStartingLeague, BASE, OUT_ROOT, IPHONE_UA, openNav, reachProblems, toGrounds, waitForClubForm } from '../common.mjs';

export async function runRecruit(browser) {
  let failures = 0;
  for (const [width, height] of [[667, 375], [844, 390]]) {
    const tag = `${width}x${height}-normal`;
    const out = join(OUT_ROOT, 'webkit', `recruit-${tag}`);
    mkdirSync(out, { recursive: true });
    const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, userAgent: IPHONE_UA });
    // This journey needs an affordable recommended player to open, sign and undo.
    // Some generated pools legitimately have only a reach pick. Pin the seed,
    // not the pool or pricing, until the title has created this career.
    await ctx.addInitScript(() => {
      const now = Date.now;
      Date.now = () => 552321272;
      window.__restoreRecruitClock = () => { Date.now = now; };
    });
    const page = await ctx.newPage();
    page.setDefaultTimeout(10000);
    const report = { tag, errors: [], screenshots: [] };
    page.on('pageerror', (err) => report.errors.push(err.message));
    const check = (ok, text) => { if (!ok) throw new Error(text); };
    const shot = async (name) => {
      // Dismiss plain hints so the cards are clear on the short phones.
      // Keep the signing's action toast in the signed screenshot.
      for (const toast of await page.locator('.nrl-toast:not(:has(.nrl-toast-btn))').all()) await toast.tap();
      await page.screenshot({ path: join(out, `${name}.png`), animations: 'disabled' });
      report.screenshots.push(`${name}.png`);
    };
    try {
      await page.goto(BASE);
      await waitForClubForm(page);
      await page.locator('[data-nrl-clubname]').fill('Upgrades FC');
      await page.locator('[data-nrl-start]').tap();
      await page.evaluate(() => window.__restoreRecruitClock());
      await confirmStartingLeague(page);
      await page.locator('[data-expansion-work]').tap();
      await page.waitForSelector('.nrl-nav');
      await page.waitForTimeout(300);
      await toGrounds(page);
      // Let the install hint expire before capturing the recruit sheet.
      await page.waitForTimeout(5500);
      await shot('club-home');
      await openNav(page, 'recruit');
      // Recruit opens on Cards, in Upgrades, under the two-row header with its gauges.
      const screen = '[data-screen-key="recruit"]';
      const cards = page.locator(`${screen} [data-recruit-card]`);
      const which = (id) => page.locator(`${screen} [data-recruit-which="${id}"]`);
      const count = async (id) => Number(await which(id).locator('.nrl-recruit-which-count').textContent());
      const cardIds = () => cards.evaluateAll((ns) => ns.map((n) => n.getAttribute('data-recruit-card')));
      await page.locator(`${screen} [data-recruit-cap]`).waitFor();
      check(await page.locator(`${screen} [data-recruit-layout="cards"]`).getAttribute('aria-pressed') === 'true', 'opens on Cards');
      check(await which('upgrades').getAttribute('aria-pressed') === 'true', 'opens in Upgrades');
      check(await page.locator(`${screen} .nrl-recruit-row`).count() === 2, 'two header rows');
      check(!await page.locator(`${screen} .nrl-recruit-sub`).count(), 'no run-on line under the header');
      const problems = await reachProblems(page, screen, ['upgrades', 'canSign', 'all'].map((id) => `${screen} [data-recruit-which="${id}"]`)
        .concat([`${screen} [data-recruit-layout="list"]`, `${screen} [data-sort-menu]`]));
      check(problems.length === 0, problems.join('; '));
      // The header is two rows: nothing in a row wraps below the row's first control.
      const wraps = await page.locator(`${screen} .nrl-recruit-row`).evaluateAll((rs) => rs.flatMap((r, i) => {
        const kids = [...r.children].filter((c) => c.getBoundingClientRect().width > 0);
        const first = kids[0].getBoundingClientRect();
        return kids.filter((c) => c.getBoundingClientRect().top >= first.bottom - 1).map((c) => `row ${i + 1}: ${c.className}`);
      }));
      check(wraps.length === 0, `the header wraps (${wraps.join('; ')})`);
      const upgrades = await count('upgrades');
      const canSign = await count('canSign');
      const all = await count('all');
      check(upgrades <= canSign && canSign <= all, `counts ${upgrades}/${canSign}/${all}`);
      check(await page.locator('[data-sort-menu]').textContent() === 'Sort: Gain ▾', 'Gain sorts Upgrades');
      const shown = await cards.count();
      check(shown === upgrades, `Upgrades shows ${shown} cards for a count of ${upgrades}`);
      check(await page.locator('[data-coach-pick]').count() === (upgrades ? 1 : 0), 'one Coach\'s pick when there is an upgrade');
      if (!upgrades) check(/No upgrades you can sign today/.test(await page.locator(`${screen} .nrl-screen-empty`).textContent()), 'empty Upgrades says so');
      const opening = await cardIds();
      await shot('upgrades');
      // Every card's fit line is there; the dashed tile ends the list and counts the rest.
      if (upgrades) check(await page.locator(`${screen} [data-recruit-card] .nrl-recruit-fit`).count() === shown, 'a fit line on every card');
      // All: everyone, OVR first.
      await which('all').tap();
      check(await page.locator('[data-sort-menu]').textContent() === 'Sort: OVR ▾', 'OVR sorts All');
      check(await cards.count() === all, 'All shows everyone');
      check(await cards.evaluateAll((cs) => {
        const overall = (p) => {
          const keys = p.position === 'hooker' ? ['handling', 'footyIQ', 'stamina', 'strength']
            : ['five-eighth', 'halfback'].includes(p.position) ? ['handling', 'kicking', 'footyIQ', 'speed']
            : ['fullback', 'winger', 'centre'].includes(p.position) ? ['speed', 'handling', 'strength', 'footyIQ']
            : ['strength', 'stamina', 'speed', 'footyIQ'];
          return keys.reduce((sum, key) => sum + p.stats[key], 0) / 4;
        };
        const s = window.__nrlState();
        const shown = cs.map((c) => s.freeAgents.find((p) => p.id === c.getAttribute('data-recruit-card')));
        return shown.every((p, i) => i === 0 || overall(shown[i - 1]) >= overall(p));
      }), 'overall order');
      const refused = page.locator(`${screen} [data-recruit-card][data-state="refused"] .nrl-cardpart-reason`);
      for (const text of await refused.allTextContents()) check(/^(NEED \$[\d.,]+k?|OVER CAP|SQUAD FULL)$/.test(text.trim()), `refusal reads "${text}"`);
      check(await refused.count() === all - canSign, `${await refused.count()} out of reach for ${all - canSign}`);
      await shot('all');
      for (const sort of ['fee', 'age', 'rating']) {
        await page.locator('[data-sort-menu]').tap();
        await page.locator(`[data-sort="${sort}"]`).tap();
      }
      await which('canSign').tap();
      check(await cards.count() === canSign, 'Can sign shows who you can sign');
      // List keeps the same lists, rows and Sign.
      await page.locator(`${screen} [data-recruit-layout="list"]`).tap();
      check(await page.locator(`${screen} [data-row-player]`).count() === canSign, 'List shows the same players');
      check(await page.locator(`${screen} [data-row-player] .nrl-recruit-fit`).count() === canSign, 'the fit line is the row\'s second line');
      await shot('list');
      await page.locator(`${screen} [data-recruit-layout="cards"]`).tap();
      // Reopening returns to Upgrades and the same cards.
      await toGrounds(page);
      await openNav(page, 'recruit');
      await page.locator(`${screen} [data-recruit-cap]`).waitFor();
      check((await cardIds()).join(',') === opening.join(','), 'reopening returns to the same Upgrades');
      // Sign: the pick if there is one, else the first in Can sign. The sign bar takes the dock's place.
      if (!upgrades) await which('canSign').tap();
      const card = page.locator(`${screen} [data-recruit-card]:not([aria-disabled])`).first();
      const picked = await card.getAttribute('data-recruit-card');
      await card.tap();
      const bar = `${screen} .nrl-recruit-signbar`;
      await page.locator(`${bar}:not([hidden])`).waitFor();
      check(/^Fee · from cash/.test(await page.locator(`${bar} [data-signbar-fee]`).textContent()), 'fee labelled in the sign bar');
      check(/^Wage · on the cap/.test(await page.locator(`${bar} [data-signbar-wage]`).textContent()), 'wage labelled in the sign bar');
      check(/cap room after \$/.test(await page.locator(`${bar} [data-signbar-wage]`).textContent()), 'cap room after shown');
      // The dock fades out; its visibility turns hidden at the end of the fade. On the rail (#1633)
      // the rail stays and the bar is the sheet's foot, beside it.
      const onRail = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nrl-rail-w')) > 0);
      const dockGone = onRail
        ? await page.evaluate((b) => document.querySelector(b).getBoundingClientRect().left >= document.querySelector('.nrl-dock').getBoundingClientRect().right - 1, bar)
        : await page.waitForFunction(() => getComputedStyle(document.querySelector('.nrl-dock-wrap')).visibility === 'hidden', null, { timeout: 2000 }).then(() => true, () => false);
      check(dockGone, onRail ? 'the sign bar sits beside the rail' : 'the sign bar replaces the dock');
      await shot('selected');
      const before = await page.evaluate(() => ({ bank: window.__nrlState().money, squad: window.__nrlState().squad.length }));
      await page.locator(`${bar} .nrl-recruit-sign`).tap();
      await page.waitForFunction((id) => window.__nrlState().squad.some((p) => p.id === id), picked);
      check(await page.locator('.nrl-toast-btn').textContent() === 'Undo', 'undo toast');
      await page.waitForTimeout(1300); // the card's flight and the gap closing
      check(!await page.locator(`${screen} [data-recruit-card="${picked}"]`).count(), 'the signed card left the list');
      await shot('signed');
      await page.locator('.nrl-toast-btn').tap();
      check(await page.evaluate((b) => window.__nrlState().money === b.bank && window.__nrlState().squad.length === b.squad, before), 'undo restores bank and squad');
      await page.locator(`${screen} [data-recruit-card="${picked}"]`).waitFor();
      await shot('undone');
    } catch (err) { report.errors.push(err.message); await shot('failure').catch(() => {}); }
    failures += report.errors.length;
    writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 2));
    console.log(`${report.errors.length ? 'FAIL' : 'ok'} recruit ${tag}`, report.errors.join('; '));
    await ctx.close();
  }
  return failures;
}
