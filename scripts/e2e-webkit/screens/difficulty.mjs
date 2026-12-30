// Screenshots stay in the existing CI artifact, never in git.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { confirmStartingLeague, OUT_ROOT, BASE, IPHONE_UA, checkPublicClubForm } from '../common.mjs';

export async function runDifficulty(browser) {
  const out = join(OUT_ROOT, 'webkit', 'difficulty');
  mkdirSync(out, { recursive: true });
  const results = [];
  for (const [width, height] of [[568, 320], [667, 375], [844, 390]]) {
    const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, userAgent: IPHONE_UA });
    const page = await ctx.newPage();
    const record = { size: `${width}x${height}`, layouts: [], problems: [] };
    page.on('pageerror', (e) => record.problems.push(e.message));
    try {
      // Each viewport starts in a fresh context with empty storage.
      await page.goto(BASE);
      for (const saved of [false, true]) {
        await checkPublicClubForm(page);
        const layout = await page.locator('[data-nrl-start]').evaluate(button => {
          const { top, bottom, left, width, height } = button.getBoundingClientRect();
          return { top, bottom, height, reachable: button.contains(document.elementFromPoint(left + width / 2, top + height / 2)) };
        });
        record.layouts.push({ saved, ...layout });
        if (!layout.reachable || layout.top < 0 || layout.bottom > height || layout.height < 44) {
          record.problems.push('Start is off screen, covered or too small');
        }
        await page.screenshot({ path: join(out, record.size + (saved ? '-returning' : '-fresh') + '.png') });
        if (!saved) {
          await page.locator('[data-nrl-start]').tap();
          await confirmStartingLeague(page);
          await page.locator('[data-expansion-work]').tap();
          const correct = await page.evaluate(() => {
            const s = window.__nrlState();
            return s.settings.difficulty === 'normal' && !s.roguelite && !s.cardWeek && !!s.unlocks;
          });
          if (!correct) record.problems.push('Expected a Normal Management club with staged unlocks');
          await page.screenshot({ path: join(out, `${width}x${height}-club-home.png`) });
          await page.reload();
          await page.locator('[data-nrl-new-2]').tap();
        }
      }
    } catch (e) {
      record.problems.push(e.message);
    } finally {
      await ctx.close();
    }
    results.push(record);
    console.log(`${record.problems.length ? 'FAIL' : 'ok'} difficulty ${record.size}: ${record.problems.join('; ')}`);
  }
  writeFileSync(join(out, 'report.json'), JSON.stringify(results, null, 2));
  return results.reduce((n, r) => n + r.problems.length, 0);
}
