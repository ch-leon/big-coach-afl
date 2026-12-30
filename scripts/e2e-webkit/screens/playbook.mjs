import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { confirmStartingLeague, closeWeekSummary, OUT_ROOT, BASE, IPHONE_UA, log, toGrounds, openNav, openAllForQA, waitForClubForm } from '../common.mjs';

/**
 * Set plays on the club side (#326), at phone landscape (667×375 and 844×390), as a
 * veteran's new club (everything open, so the coaches can be hired), all on MATCHDAY ▸ Plays:
 *   - no attack coach: the four coaches to hire, Razzle short of supporters at a new club; Hire Direct;
 *   - his three to buy; Buy the block play, which is taken as it is bought; a tap leaves it out and back;
 *   - SQUAD ▸ Staff shows him in the job;
 *   - Change coach releases him: the bought play stays, and the four coaches are back.
 * At every step nothing is wider than the screen, the body scrolls (or fits), and
 * every button the step uses is a 44px tap. A few seconds a size. Each size logs how long
 * its steps took, and a failure says which step it was on.
 */

/**
 * Release the attack coach: one tap arms the button, a second inside ARMED_MS (4 s, dom.ts) confirms.
 * On a slow runner the second can land after the button has gone back to Release, and only arm it
 * again (#1810). The page notes what each tap landed on, and when: only a second tap that found the
 * button disarmed with its 4 s up is made again, up to three times. A button that disarmed early, a
 * tap that never reached it, and an armed tap that released nobody are real failures.
 */
const ARMED_MS = 4000;
async function releaseCoach(page) {
  // A toast can lie over the button and hold a tap until it goes.
  await page.waitForFunction(() => !document.querySelector('.nrl-toast'), null, { timeout: 20000 });
  await page.evaluate(() => {
    window.__releaseTaps = [];
    document.addEventListener('click', (e) => {
      const b = e.target.closest?.('[data-staff-action="attackCoach"]');
      if (b) window.__releaseTaps.push({ armed: b.classList.contains('nrl-btn-armed'), t: performance.now() });
    }, true);
  });
  const release = page.locator('[data-staff-action="attackCoach"]');
  const armed = page.locator('[data-staff-action="attackCoach"].nrl-btn-armed');
  const hire = page.locator('[data-hire-attack="direct"]');
  for (let i = 0; i < 3; i++) {
    if (!(await armed.count())) await release.tap();
    await armed.waitFor();
    if (await hire.count()) throw new Error('the coach left before release was confirmed');
    // Past the 300 ms in which a second tap is the same stab at the screen, and the 400 ms double-tap guard.
    await page.waitForTimeout(450);
    const n = await page.evaluate(() => window.__releaseTaps.length);
    await release.tap();
    const [first, second] = await page.evaluate((n) => [window.__releaseTaps[n - 1], window.__releaseTaps[n]], n);
    if (!second) throw new Error('the second release tap never reached the button');
    if (second.armed) { await hire.waitFor(); return; }
    const after = Math.round(second.t - first.t);
    // 10 ms for a browser that rounds its clock.
    if (after < ARMED_MS - 10) throw new Error(`the release button disarmed itself within ${after} ms`);
    log(`    playbook: the second release tap landed ${after} ms after the first, once the button had disarmed; tapping again`);
  }
  throw new Error('three release taps in a row landed after the button had disarmed');
}

export async function runPlaybook(browser, sizes = [[667, 375], [844, 390]]) {
  const started = Date.now();
  const OUT = join(OUT_ROOT, 'webkit', 'playbook');
  mkdirSync(OUT, { recursive: true });
  let failed = 0;
  for (const [w, h] of sizes) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, userAgent: IPHONE_UA });
    await ctx.addInitScript(closeWeekSummary);
    // The install hint lifts every sheet for its eight seconds, then drops it under whatever tap is next.
    await ctx.addInitScript(() => localStorage.setItem('aussie-sim.iosInstallHintShown', '1'));
    const page = await ctx.newPage();
    page.setDefaultTimeout(10000);
    /** The step under way, and how long each one before it took. */
    let step = '';
    let stepAt = Date.now();
    const times = [];
    const begin = (next) => {
      if (step) times.push(`${step} ${((Date.now() - stepAt) / 1000).toFixed(1)}s`);
      step = next;
      stepAt = Date.now();
    };
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    /** Nothing wider than the screen; `scroll` scrolls when it overflows; every `taps` 44px tall and on screen once scrolled to. */
    const check = async (step, sheet, scroll, taps) => {
      const p = await page.evaluate(([sheet, scroll]) => {
        const s = document.querySelector(sheet);
        if (!s) return { missing: sheet };
        const r = s.getBoundingClientRect();
        const wideKids = [...s.querySelectorAll('*')].filter((el) => {
          const b = el.getBoundingClientRect();
          return b.width > 0 && (b.right > innerWidth + 1 || b.left < -1);
        }).map((el) => el.className || el.tagName).slice(0, 3);
        const sc = scroll ? document.querySelector(scroll) : null;
        return {
          wide: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) > innerWidth + 1 || r.right > innerWidth + 1 || r.left < -1,
          wideKids,
          scrolls: !sc ? 'fits' : sc.scrollHeight > sc.clientHeight + 1 ? getComputedStyle(sc).overflowY : 'fits',
        };
      }, [sheet, scroll]);
      if (p.missing) throw new Error(`${step}: ${p.missing} not shown`);
      if (p.wide || p.wideKids.length) throw new Error(`${step}: wider than the screen (${p.wideKids.join(', ')})`);
      if (p.scrolls !== 'fits' && p.scrolls !== 'auto' && p.scrolls !== 'scroll') throw new Error(`${step}: the body overflows without scrolling (${p.scrolls})`);
      for (const sel of taps) {
        const loc = page.locator(sel).first();
        await loc.scrollIntoViewIfNeeded();
        const box = await loc.boundingBox();
        if (!box) throw new Error(`${step}: ${sel} not on screen`);
        if (box.height < 44 - 0.5) throw new Error(`${step}: ${sel} is ${box.height.toFixed(1)}px tall`);
        if (box.left < -1 || box.right > w + 1 || box.top < -1 || box.bottom > h + 1) throw new Error(`${step}: ${sel} off screen`);
      }
      await page.screenshot({ path: join(OUT, `${step}-${w}x${h}.png`) });
    };
    try {
      begin('new club');
      await page.addInitScript(openAllForQA);
      await page.goto(BASE);
      await waitForClubForm(page);
      await page.locator('[data-nrl-start]').tap();
      await confirmStartingLeague(page);
      await page.locator('[data-expansion-work]').tap();

      begin('no coach');
      await openNav(page, 'plays');
      await page.locator('[data-hire-attack="direct"]').waitFor();
      const hires = await page.locator('[data-hire-attack]').evaluateAll((bs) => bs.map((b) => `${b.getAttribute('data-hire-attack')}:${b.getAttribute('aria-disabled') === 'true' ? 'locked' : 'open'}`).join(','));
      if (hires !== 'direct:open,width:open,kicking:open,razzle:locked') throw new Error(`hire buttons ${hires}`);
      await check('plays-no-coach', '[data-plays-sheet]', '.nrl-pb-scroll', ['[data-hire-attack="direct"]', '[data-hire-attack="razzle"]', '[data-plays-others] summary']);

      begin('hire the coach');
      await page.locator('[data-hire-attack="direct"]').tap();
      await page.locator('[data-staff-action="direct"]').tap();
      await page.locator('[data-plays-coach="direct"]').waitFor();
      const toBuy = await page.locator('[data-plays-buy] [data-to-buy]').evaluateAll((rs) => rs.map((r) => r.getAttribute('data-play')).join(','));
      if (toBuy !== 'block-play,inside-ball,short-side-raid') throw new Error(`to buy: ${toBuy}`);

      begin('buy the play');
      await page.locator('[data-play-card="block-play"]').tap();
      await check('plays-buy', '[data-plays-sheet]', '.nrl-pb-scroll', ['[data-play-buy="block-play"]', '[data-plays-change-coach]']);
      const before = await page.evaluate(() => window.__nrlState().money);
      await page.locator('[data-play-buy="block-play"]').tap();
      const row = (taken) => page.locator(`[data-plays-list] [data-play="block-play"][aria-pressed="${taken}"]`);
      await row(true).waitFor();
      const after = await page.evaluate(() => window.__nrlState().money);
      if (before - after !== 8000) throw new Error(`the block play cost ${before - after}`);
      await row(true).tap();
      await row(false).waitFor();
      // Past the 400 ms double-tap guard.
      await page.waitForTimeout(450);
      await row(false).tap();
      await row(true).waitFor();
      if (await page.locator('[data-plays-sheet] [data-tactic]').count()) throw new Error('the Plays sheet holds the plan’s presets');
      await check('plays-owned', '[data-plays-sheet]', '.nrl-pb-scroll', ['[data-plays-list] [data-play="block-play"]', '[data-play-card="inside-ball"]']);
      await toGrounds(page);

      begin('the coach on Staff');
      await openNav(page, 'staff');
      await page.locator('[data-staff-card="attackCoach"]').tap();
      await check('staff-held', '.nrl-staff', '.nrl-staff-list', ['[data-staff-action="attackCoach"]']);
      await toGrounds(page);

      begin('change the coach');
      await openNav(page, 'plays');
      await page.locator('[data-plays-change-coach]').tap();
      await releaseCoach(page);
      await row(true).waitFor();
      const kept = await page.evaluate(() => window.__nrlState().playbook.owned.join(','));
      if (kept !== 'block-play') throw new Error(`owned after release: ${kept}`);
      await check('plays-released', '[data-plays-sheet]', '.nrl-pb-scroll', ['[data-plays-list] [data-play="block-play"]', '[data-hire-attack="width"]']);
      if (errors.length) throw new Error(`page errors: ${errors.join(' | ')}`);
      begin('');
      log(`ok  playbook ${w}x${h}`);
    } catch (err) {
      log(`FAIL playbook ${w}x${h} — at "${step}", ${((Date.now() - stepAt) / 1000).toFixed(1)}s in: ${err.message}`);
      await page.screenshot({ path: join(OUT, `failure-${w}x${h}.png`) }).catch(() => {});
      failed++;
    } finally {
      log(`    playbook ${w}x${h} steps: ${times.join(', ')}`);
      await ctx.close();
    }
  }
  log(`    playbook (${((Date.now() - started) / 1000).toFixed(1)}s)`);
  return failed;
}
