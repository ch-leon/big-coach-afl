// #482, #831, #1075: season-one League CLUB tiles play-through (the Office before #1377); screenshots live in the CI artifact.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { confirmStartingLeague, leagueUnlockProgress, playSkippedWeek, BASE, OUT_ROOT, IPHONE_UA, buildListView, closeWeekSummary, toGrounds, waitForClubForm, openNav, openLeaguePanel } from '../common.mjs';

const HOME_LOCK = 'Opens after your first home game';

export async function runOfficeUnlocks(browser) {
  const out = join(OUT_ROOT, 'webkit', 'office-unlocks');
  mkdirSync(out, { recursive: true });
  const results = [];
  for (const [width, height] of [[667, 375], [844, 390]]) {
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, userAgent: IPHONE_UA });
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    const record = { size: `${width}x${height}`, problems: [], rounds: [] };
    page.on('pageerror', (e) => record.problems.push(e.message));
    await page.addInitScript(closeWeekSummary);
    await page.addInitScript(buildListView); // reads the List rows
    const shot = async (tag) => {
      await page.setViewportSize({ width, height });
      await openNav(page, 'office');
      const tiles = await page.locator('.nrl-nav-sheet [data-screen]').evaluateAll((nodes) => nodes.map((b) => ({ id: b.dataset.screen, locked: b.getAttribute('aria-disabled') === 'true', text: b.textContent, opacity: getComputedStyle(b).opacity })));
      record.rounds.push({ tag, tiles });
      await page.screenshot({ path: join(out, `${width}x${height}-${tag}.png`) });
      await toGrounds(page);
      return tiles;
    };
    const checkCoachsOffice = async (tag, open) => {
      // Coach's Office is a facility under Build. Its separate See calls button
      // is always usable, so check the purchase row and its lock reason instead.
      await openNav(page, 'build');
      const office = page.locator('.nrl-build-row').filter({ has: page.getByText("Coach's Office", { exact: true }) });
      await office.waitFor();
      await office.scrollIntoViewIfNeeded();
      const details = await office.evaluate(row => ({
        buildable: row.getAttribute('data-facility') === 'coachsOffice',
        reason: row.querySelector('.nrl-build-why')?.textContent ?? '',
      }));
      record.rounds.at(-1).coachsOffice = details;
      if (!open && (details.buildable || details.reason !== HOME_LOCK)) {
        record.problems.push(`Coach's Office lacks the home-match lock at ${tag}: "${details.reason}"`);
      }
      // The unlock alone does not guarantee cash to buy it. A funds-only warning
      // is also valid once the home-match lock has gone.
      if (open && !details.buildable && !details.reason.startsWith('Need $')) {
        record.problems.push(`Coach's Office did not unlock at ${tag}: "${details.reason}"`);
      }
      await page.screenshot({ path: join(out, `${width}x${height}-coach-office-${tag}.png`) });
      await toGrounds(page);
    };
    // #1379: "The board wants" atop SEASON ▸ Ladder (under its Board chip, #1651) from round 1.
    const boardGoals = () => page.locator('[data-board-wants] [data-board-goal]')
      .evaluateAll((rows) => rows.map((r) => `${r.dataset.boardGoal}:${r.dataset.status}`));
    const checkLadderGoals = async (tag) => {
      await openNav(page, 'ladder');
      await openLeaguePanel(page, 'board'); // behind the strip's Board chip (#1651)
      await page.locator('[data-board-wants="ladder"]').waitFor();
      const goals = await boardGoals();
      if (!goals.length) record.problems.push(`no board goals atop the Ladder at ${tag}`);
      // The block sits above the ladder table.
      const above = await page.evaluate(() => {
        const block = document.querySelector('[data-board-wants="ladder"]')?.getBoundingClientRect();
        const table = document.querySelector('.nrl-ladder-table')?.getBoundingClientRect();
        return !!block && (!table || block.bottom <= table.top + 1);
      });
      if (!above) record.problems.push(`the board's goals are not above the ladder at ${tag}`);
      await page.screenshot({ path: join(out, `${width}x${height}-ladder-goals-${tag}.png`) });
      await toGrounds(page);
    };
    // SQUAD ▸ Staff opens on league rounds played (#844): its cards say so until then.
    const checkStaff = async (tag, open) => {
      await openNav(page, 'staff');
      const card = page.locator('[data-staff-card="attackCoach"]');
      await card.waitFor();
      const locked = (await card.textContent()).includes('Opens at league round 4');
      if (locked === open) record.problems.push(`Staff ${locked ? 'locked' : 'not locked'} at ${tag}`);
      await page.screenshot({ path: join(out, `${width}x${height}-staff-${tag}.png`) });
      await toGrounds(page);
    };
    try {
      await page.goto(BASE);
      await waitForClubForm(page);
      await page.locator('[data-nrl-start]').tap();
      await confirmStartingLeague(page);
      await page.locator('[data-expansion-work]').tap();
      await page.waitForFunction(() => !!window.__nrlState);
      const start = await shot('start');
      await checkStaff('start', false);
      for (const id of ['finance', 'contracts']) {
        if (start.find(t => t.id === id)?.locked !== false) {
          record.problems.push(`${id} did not show as available at start`);
          continue;
        }
        await openNav(page, 'office');
        await page.locator(`.nrl-nav-sheet [data-screen="${id}"]`).tap();
        await page.locator(`.nrl-screen-region[data-screen-key="${id}"]`).waitFor();
        await toGrounds(page);
      }
      await checkCoachsOffice('start', false);
      await checkLadderGoals('round-1');

      // The dock's balance says Finance at phone landscape (it gives the word up at 620px and
      // under, where the dock's tabs need the room), and still opens Finance at 568×320.
      const financeLabel = page.locator('[data-hud="money"][aria-label$="Tap for Finance"]');
      await financeLabel.waitFor({ state: 'visible' });
      await page.setViewportSize({ width: 568, height: 320 });
      await financeLabel.tap();
      await page.locator('[data-finance-contracts]').tap();
      await page.locator('[data-screen-key="contracts"] [data-contract-renew]').first().waitFor();
      await toGrounds(page);
      await page.setViewportSize({ width, height });

      // Staff opens on league rounds played (#844).
      let homeSeen = false;
      for (let i = 0; i < 30 && (await leagueUnlockProgress(page)).round < 12; i++) {
        const before = await leagueUnlockProgress(page);
        console.log(`Office ${width}x${height} playing week ${before.week} (league round ${before.round})`);
        await playSkippedWeek(page);
        const progress = await leagueUnlockProgress(page);
        const state = await page.evaluate(() => window.__nrlState());
        if (!homeSeen && progress.home) {
          await shot('first-home');
          await checkCoachsOffice('first-home', true);
          homeSeen = true;
        }
        // No screens list (or no unlocks record) means every screen is open.
        const staffOpen = state.unlocks?.screens === undefined || state.unlocks.screens.includes('staff');
        if (progress.round >= 4 && !staffOpen) record.problems.push(`Staff not open at league round ${progress.round}`);
      }
      if ((await leagueUnlockProgress(page)).round < 12) record.problems.push('never reached league round 12');
      const end = await shot('round-12');
      for (const id of ['finance', 'contracts']) {
        if (end.find(t => t.id === id)?.locked !== false) record.problems.push(`${id} unavailable at round 12`);
      }
      await checkLadderGoals('round-12');
      await checkStaff('round-12', true);
      if (!homeSeen) record.problems.push('never completed a competitive home game');
      // The guide lines remain readable in News (the ✉ inbox, #1378) after a run.
      await openNav(page, 'news');
      await page.screenshot({ path: join(out, `${width}x${height}-news.png`) });
    } catch (e) {
      record.problems.push(e.message);
      await page.screenshot({ path: join(out, `${width}x${height}-failure.png`) }).catch(() => {});
    } finally { await context.close(); }
    results.push(record);
    console.log(`${record.problems.length ? 'FAIL' : 'ok'} Office unlocks ${record.size}: ${record.problems.join('; ')}`);
  }
  writeFileSync(join(out, 'report.json'), JSON.stringify(results, null, 2));
  return results.reduce((sum, r) => sum + r.problems.length, 0);
}
