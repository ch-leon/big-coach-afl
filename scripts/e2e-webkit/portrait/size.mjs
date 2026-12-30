import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { confirmStartingLeague, closeWeekSummary, BOOST, OUT_ROOT, BASE, IPHONE_UA, log, reachProblems, boostFonts, scrolls, fitsOrScrolls, openNav, waitForClubForm, toGrounds } from '../common.mjs';

// ── One size ─────────────────────────────────────────────────────────────────
export async function runSize(browser, W, H) {
  const OUT = join(OUT_ROOT, 'webkit', `${W}x${H}`);
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  const report = { size: `${W}x${H}`, steps: [], errors: [] };
  const ctx = await browser.newContext({
    viewport: { width: W, height: H }, deviceScaleFactor: 3, hasTouch: true, isMobile: true, userAgent: IPHONE_UA,
  });
  await ctx.addInitScript(closeWeekSummary);
  const page = await ctx.newPage();
  page.setDefaultTimeout(10000);
  page.on('pageerror', (e) => report.errors.push(`pageerror: ${e.message}`));
  let n = 0;
  const step = async (name, fn) => {
    n++;
    const rec = { n, name, ok: true, notes: [] };
    try {
      const problems = (await fn(rec)) ?? [];
      if (problems.length) { rec.ok = false; rec.notes.push(...problems); }
    } catch (err) {
      rec.ok = false;
      rec.notes.push(`threw: ${err.message.split('\n')[0]}`);
    }
    rec.file = `${String(n).padStart(2, '0')}-${name}.png`;
    await page.screenshot({ path: join(OUT, rec.file) }).catch(() => {});
    report.steps.push(rec);
    log(`${rec.ok ? 'ok ' : 'FAIL'} ${W}x${H} ${rec.file}${rec.notes.length ? ` — ${rec.notes.join('; ')}` : ''}`);
  };
  const tap = (sel) => page.locator(sel).first().tap();
  await step('new-game', async () => {
    await page.goto(BASE);
    await waitForClubForm(page);
    await page.fill('[data-nrl-clubname]', 'Safari FC');
    await tap('[data-nrl-start]');
    await confirmStartingLeague(page);
    await page.locator('[data-expansion-work]').tap();
    await page.waitForSelector('[data-hud="advance"]');
    await page.waitForTimeout(700);
    // WebKit on Linux has no text autosizer and drops the property from computed
    // style, so read what the page's own <style> asks for.
    const adjust = await page.evaluate(() =>
      [...document.querySelectorAll('style')].some((st) => /html\s*\{[^}]*-webkit-text-size-adjust:\s*100%/.test(st.textContent ?? '')));
    return adjust ? [] : ['the page does not set html { -webkit-text-size-adjust: 100% }'];
  });
  // A sheet has no ✕ (Broadcast Quiet). No tab owns the Guide (it is in the ⚙ menu, #1377): on a
  // phone its way out is a dock tab, so the dock's CLUB must be whole and tappable beside it.
  const GUIDE = ['.nrl-guide-modal', ['.nrl-nav [data-nav-more]', '.nrl-guide-tab']];
  // #1245: a rejected import can stay cached until a new URL is requested.
  // Fail the built Guide chunk once, then open it normally in the same page.
  if (W === 844 && H === 390 && !process.env.E2E_URL) {
    await step('guide-offline', async () => {
      await page.route(/\/assets\/guide-[\w-]+\.js$/, route => route.abort(), { times: 1 });
      await openNav(page, 'help');
      await page.getByText("Couldn't load the Guide.", { exact: false }).first().waitFor();
      if (await page.locator('[data-lazy-loading="help"]').count()) return ['failed Guide left Loading behind'];
    });
  }
  await step('guide', async () => {
    await openNav(page, 'help');
    await page.waitForSelector('[data-guide]');
    return reachProblems(page, ...GUIDE);
  });
  // #611: the Guide reopens on the page it was left on, and the eight topics can outrun their
  // list on a short screen: that page's row must be whole in the list.
  await step('guide-reopens-on-its-tab', async () => {
    await tap('[data-guide-tab="nines"]');
    await toGrounds(page);
    await page.waitForSelector('[data-guide]', { state: 'detached' });
    await openNav(page, 'help');
    await page.waitForSelector('[data-guide-page="nines"]');
    await page.waitForTimeout(300);
    const out = await page.evaluate(() => {
      const track = document.querySelector('.nrl-guide-rail').getBoundingClientRect();
      const on = document.querySelector('.nrl-guide-tab[aria-pressed="true"]').getBoundingClientRect();
      return on.top >= track.top - 1 && on.bottom <= track.bottom + 1 ? []
        : [`the open page's row is cut by its list (${Math.round(on.top)}–${Math.round(on.bottom)} in ${Math.round(track.top)}–${Math.round(track.bottom)})`];
    });
    // Back to the first page for the steps below.
    await tap('[data-guide-tab="week"]');
    await page.waitForTimeout(700);
    return out;
  });
  await step('guide-boosted', async () => {
    await boostFonts(page, '.nrl-guide-modal', BOOST);
    const out = await reachProblems(page, ...GUIDE);
    if (!(await scrolls(page, '.nrl-guide-body'))) out.push('the Guide page does not scroll under its header');
    return out;
  });
  await step('guide-close', async () => {
    if (await page.locator('.nrl-guide-replay').count()) throw new Error('retired tutorial replay is still present');
    await toGrounds(page);
  });
  // #203: the player page (Squad → a player) sits above the dock (there is no top bar
  // any more), with ◂ SQUAD (it has no ✕) and Renew / Sell / Release on screen; the
  // dock's tabs stay whole and tappable.
  // SuperCOOKED 37: the deals are on the Deal tab; Sell shows only with a buyer, so it is not asked for.
  const PLAYER = ['.nrl-player-modal', ['.nrl-player-modal [data-back]', '[data-player-tab="stats"]', '[data-player-action="renew"]',
    '[data-player-action="release"]']];
  await step('player-page', async () => {
    await openNav(page, 'squad');
    await tap('.nrl-card-open .nrl-row-name');
    await page.waitForSelector('[data-player-page]');
    await tap('[data-player-tab="deal"]');
    await page.waitForTimeout(300);
    const out = await reachProblems(page, ...PLAYER);
    out.push(...await page.evaluate(() => {
      const box = document.querySelector('.nrl-player-modal').getBoundingClientRect();
      const dock = document.querySelector('.nrl-dock').getBoundingClientRect();
      // The dock along the bottom or, on a phone on its side, the rail down the left (#1633).
      const hits = box.left < dock.right - 1 && box.right > dock.left + 1 && box.top < dock.bottom - 1 && box.bottom > dock.top + 1;
      const problems = hits ? [`the player page runs into the dock (${Math.round(box.bottom)} > ${Math.round(dock.top)}, ${Math.round(box.left)} < ${Math.round(dock.right)})`] : [];
      if (box.top < -1) problems.push(`the player page runs off the top (${Math.round(box.top)})`);
      for (const b of document.querySelectorAll('.nrl-nav .nrl-btn')) {
        const r = b.getBoundingClientRect();
        if (r.width < 1 || r.height < 1) continue; // a More-sheet row while the sheet is shut
        const hit = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2);
        if (!hit || !b.contains(hit)) problems.push(`nav "${b.textContent.trim()}" covered`);
      }
      return problems;
    }));
    return out;
  });
  // The new deal's review keeps its way out and its button on screen, and signing it
  // re-renders the page from state: the ✕ and the actions must survive it.
  await step('player-page-renewed', async (rec) => {
    const renew = page.locator('[data-player-action="renew"]');
    if (await renew.isDisabled()) { rec.notes.push('renew not offered for this player'); return []; }
    await renew.tap();
    await page.locator('[data-renewal-review]').waitFor();
    const review = await reachProblems(page, '.nrl-player-modal', ['[data-renewal-cancel]', '[data-renewal-confirm]']);
    await page.locator('[data-renewal-confirm]').tap();
    await page.waitForTimeout(300);
    return [...review, ...await reachProblems(page, '.nrl-player-modal', ['.nrl-player-modal [data-back]', '[data-player-action="release"]'])];
  });
  await step('player-page-closed', async () => {
    await tap('.nrl-player-modal [data-back]');
    await page.waitForSelector('[data-player-page]', { state: 'detached' });
    return (await page.locator('.nrl-card-open').count()) ? [] : ['the Squad screen did not stay open under the player page'];
  });

  for (const e of report.errors) log(`  error: ${e}`);
  writeFileSync(join(OUT, 'report.json'), JSON.stringify(report, null, 2));
  await ctx.close();
  return report.steps.filter((s) => !s.ok).length + report.errors.length;
}
