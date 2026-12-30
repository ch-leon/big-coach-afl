// #487: new-game Round 1 without trials; screenshots live only in CI artifacts.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { advanceOnce, confirmStartingLeague, BASE, OUT_ROOT, IPHONE_UA, closeWeekSummary, openNav, reachProblems, waitForClubForm } from '../common.mjs';

export async function runOpeningRound(browser) {
  const out = join(OUT_ROOT, 'webkit', 'opening-round');
  mkdirSync(out, { recursive: true });
  const results = [];
  for (const [width, height] of [[667, 375], [844, 390]]) {
    const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: true, userAgent: IPHONE_UA, isMobile: true, serviceWorkers: 'block' });
    await ctx.addInitScript(closeWeekSummary);
    const page = await ctx.newPage();
    const tag = `${width}x${height}`;
    const rec = { tag, problems: [] };
    page.on('pageerror', e => rec.problems.push(e.message));
    const shot = name => page.screenshot({ path: join(out, `${tag}-${name}.png`) });
    try {
      await page.goto(BASE);
      await waitForClubForm(page);
      await page.locator('[data-nrl-clubname]').fill('Opening Club');
      await page.locator('[data-nrl-start]').tap();
      await confirmStartingLeague(page);
      await page.locator('[data-expansion-work]').tap();
      const week = await page.locator('.nrl-dock-week').innerText();
      if (!/WK\s*1/.test(week) || !week.includes('/21')) throw new Error(`the dock did not label week 1 of the league (${week})`);
      await shot('grounds');
      await openNav(page, 'fixtures');
      await page.locator('[data-next-row]').waitFor();
      await page.locator('[data-next-row]').scrollIntoViewIfNeeded();
      await shot('fixtures-before');
      rec.problems.push(...await reachProblems(page, '.nrl-screen-region', ['[data-next-row]']));
      const opening = await page.evaluate(() => window.__nrlState());
      const games = opening.competitions.instances.flatMap(i => i.fixtures).filter(f => [f.homeId, f.awayId].includes(opening.clubId));
      if (games.length !== 14 || !games.some(f => f.slot === 1 && f.round === 1 && f.stageId === 'regular')
        || opening.league.ladder.some(r => r.played || r.points)) throw new Error('Expected a fresh Round 1 draw');
      await openNav(page, 'club');
      if (await advanceOnce(page) !== 'match') throw new Error('The first regular week was not a match');
      await page.locator('.nrl-mo-controls [data-pause]').tap();
      await page.locator('.nrl-mo-sheet [data-skip]').tap();
      await page.locator('[data-back-to-club]:visible').first().tap({ timeout: 60000 });
      await page.waitForSelector('body:not(.nrl-match-active) .nrl-dock');
      const state = await page.evaluate(() => window.__nrlState());
      if (state.week !== 2 || state.league.ladder.some(r => r.played !== 1)) throw new Error('Round 1 did not count exactly once');
      await openNav(page, 'club');
      await shot('club-after-round1');
      // The first iOS install prompt belongs on a later visit, never over the opening week.
      await page.reload();
      await page.locator('[data-nrl-continue-1]').tap();
      const hint = page.locator('.nrl-toast-lane[data-lane="dock"] .nrl-toast').filter({ hasText: 'Add to Home Screen' });
      await hint.waitFor({ timeout: 15000 });
      await shot('week-2-install');
      rec.played = state.competitions.instances.flatMap(i => i.fixtures).filter(f => f.result && (f.homeId === 'player' || f.awayId === 'player')).map(f => f.round);
      if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) throw new Error('Horizontal page overflow');
    } catch (e) {
      rec.problems.push(e.stack ?? String(e));
      await shot('failure').catch(() => {});
    } finally { await ctx.close(); }
    results.push(rec);
    console.log(`${rec.problems.length ? 'FAIL' : 'ok'} opening round ${tag}: ${rec.problems.join('; ')}`);
  }
  writeFileSync(join(out, 'report.json'), JSON.stringify(results, null, 2));
  return results.reduce((n, r) => n + r.problems.length, 0);
}
