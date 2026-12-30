// The launch demo's two club weeks (#1321) in a real browser: poster, optional selection,
// the radio call, the semi and, when it is won, the grand final. The seeds fix each attempt,
// not its results, so either branch is a pass and the log says which one was played.
// The two watched semis check BIFF. A third uses Skip and exercises the loss route on the current engine.
// Mick's remark needs a five-eighth who did something. With the home crowd's lift (engine revision 65) seed 22222222's is
// sin-binned with nothing to his name, so the 568 trial plays 33333333, where he scores.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { IPHONE_UA, OUT_ROOT, checkPublicClubForm, advanceOnce, leaveFullTimeForClub, log, setMatchSpeed, skipFromPill, watchPage } from '../common.mjs';

const RUN = 'aussie-sim-grand-final-week';
const CLUB = 'aussie-sim-finals:aussie-sim-save-slot-1';
const LIVE = 'aussie-sim-finals:aussie-live-match-1';

export async function playFinalsTrial(browser, url) {
  let failures = 0;
  for (const { width, height, seed, answer, fight, selection } of [
    { width: 844, height: 390, seed: '11111111', answer: 1, fight: 'skip', selection: 'keep' },
    { width: 568, height: 320, seed: '33333333', answer: 0, fight: 'whistle', selection: 'swap' },
    { width: 667, height: 375, seed: '44444444', answer: 0, fight: null, selection: 'ignore' },
  ]) {
    const dir = join(OUT_ROOT, 'webkit', 'finals-trial', `${width}x${height}`);
    mkdirSync(dir, { recursive: true });
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, userAgent: IPHONE_UA, serviceWorkers: 'block' });
    const page = await context.newPage();
    const pageState = watchPage(browser, page);
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    page.setDefaultTimeout(45000);
    const snap = async label => { await page.waitForTimeout(200); await page.screenshot({ path: join(dir, label + '.png') }); };
    const nrl = name => page.locator(`[data-nrl-${name}]`).first();
    const guide = page.locator('[data-nrl-finals-guide]:not([hidden])');
    const read = key => page.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
    const club = async () => { const s = await read(CLUB); return [s.week, s.money, s.rngSeed, s.reputation]; };
    /** Close the page and pick the club up from the poster, with nothing settled again. */
    const resume = async () => {
      const before = await club();
      await page.reload();
      await nrl('prologue-start').tap();
      return before;
    };
    try {
      await page.goto(url);
      await page.fill('[data-nrl-prologue-name]', 'Sam');
      await snap('01-poster');
      await nrl('prologue-start').tap();
      await guide.waitFor();
      await page.evaluate(([key, id]) => {
        const run = JSON.parse(localStorage.getItem(key));
        localStorage.setItem(key, JSON.stringify({ ...run, id }));
      }, [RUN, seed.padEnd(32, '0')]);
      await page.reload();
      await nrl('prologue-start').tap();
      await guide.waitFor();
      await snap('02-grounds');
      // A club message sits above the prompt, never over it: both choices stay accessible.
      await page.evaluate(() => window.__nrlNotify({ text: 'The Wandering Dim Sim will take a sit-down now, coach. Club ▸ Sponsors, and bring a tray of snags.', kind: 'info' }));
      const toast = page.locator('.nrl-toast').first();
      await toast.waitFor();
      await page.waitForTimeout(500);
      const [message, prompt] = [await toast.boundingBox(), await guide.boundingBox()];
      assert.ok(message.y + message.height <= prompt.y, 'a message covers the prompt');
      await toast.tap();
      await toast.waitFor({ state: 'detached' });
      const nine = () => page.evaluate(() => {
        const s = window.__nrlState();
        return s.lineup.starters.map(id => s.squad.find(p => p.id === id).name);
      });
      const initial = await nine();
      assert.equal(initial[4], 'Nash Wingfield');
      const reachable = async () => {
        for (const control of [...await guide.locator('button').all(), page.locator('.nrl-dock [data-hud="advance"]')]) {
          const box = await control.boundingBox();
          assert.ok(box.height >= 44 && box.x >= 0 && box.x + box.width <= width && box.y + box.height <= height, 'control leaves the screen');
          await control.tap({ trial: true });
        }
      };
      await reachable();
      if (selection !== 'ignore') {
        if (selection === 'swap') {
          await guide.getByRole('button', { name: 'Compare players' }).tap();
          await reachable();
          await snap('03-compare');
          assert.match(await guide.innerText(), /75 OVR · moderate injury risk/i);
          assert.match(await guide.innerText(), /70 OVR · low injury risk/i);
          assert.deepEqual(await nine(), initial);
        }
        await guide.getByRole('button', { name: selection === 'swap' ? 'Start Tama' : 'Keep Nash' }).tap();
        await resume();
        await guide.waitFor();
        assert.match(await guide.innerText(), /breakfast radio/i);
        // The one club event: answered once, and still answered after a reload.
        const event = () => page.evaluate(() => { const s = window.__nrlState(); return [s.reputation, s.boardPatience, s.squad.map(p => p.morale), s.eventDeck.pending.length]; });
        const before = await event();
        assert.equal(before[3], 1);
        await guide.locator('button').tap();
        await page.locator('[data-event-id] .nrl-event-choice').first().waitFor();
        await snap('04-radio');
        await page.locator(`[data-event-choice="${answer}"]`).tap();
        await page.waitForFunction(() => window.__nrlState().eventDeck.pending.length === 0);
        const after = await event();
        if (answer === 0) assert.equal(after[0], before[0] + 2);
        else assert.deepEqual(after[2], before[2].map(m => m + 7));
        await page.waitForTimeout(600); // The debounced save.
        await resume();
        await guide.waitFor();
        assert.deepEqual(await event(), after);
        assert.equal(await guide.locator('button').count(), 0);

      }
      const expected = [...initial];
      if (selection === 'swap') expected[4] = 'Tama Whakarua';
      assert.deepEqual(await nine(), expected);
      assert.equal(await advanceOnce(page), 'match');
      if (fight) {
        const lane = page.locator('.nrl-mo-restart [data-restart-lane="middle"]');
        if (await lane.isVisible()) await lane.tap();
        const coach = page.locator('[data-coach]');
        await page.waitForFunction(() => !/no calls/i.test(document.querySelector('[data-coach]').textContent));
        await coach.tap();
        await snap('04-call');
        await page.keyboard.press('Escape');
        assert.deepEqual(await resume(), await club());
        await page.waitForSelector('body.nrl-match-active');
        await snap('05-resumed');
        // BIFF at the first real opening. A page closed on it meets the same fight; once the
        // verdict is in, a reload does not offer another.
        const biff = page.locator('.biff');
        const verdict = () => page.evaluate(k => JSON.parse(localStorage.getItem(k)).scuffles, LIVE);
        // The match waits for the coach at a drop-out or a kick-off, so answer any that comes before the fight.
        // The fight can also come after half-time, so start the second half when its card is up.
        const secondHalf = page.locator('.nrl-mo-plan-go');
        const reachBiff = async () => {
          for (const end = Date.now() + 180000; Date.now() < end && !await biff.isVisible(); await page.waitForTimeout(250)) {
            if (await lane.isVisible()) await lane.tap({ timeout: 2000 }).catch(() => {});
            if (await secondHalf.isVisible()) await secondHalf.tap({ timeout: 2000 }).catch(() => {});
          }
          await biff.waitFor({ timeout: 1000 });
        };
        await setMatchSpeed(page, 8);
        await reachBiff();
        assert.equal(await page.locator('[data-hb-skip]').isVisible(), true);
        await snap('05-biff');
        await resume();
        await reachBiff();
        assert.equal((await verdict()).decision, undefined);
        if (fight === 'skip') await page.locator('[data-hb-skip]').tap();
        else {
          await page.locator('[data-hb-start]').tap();
          await page.waitForTimeout(500);
          const controls = page.locator('button[data-biff-guide]');
          if (await controls.isVisible()) await controls.tap();
        }
        await page.locator('[data-hb-continue]').waitFor({ timeout: 45000 });
        await snap('05-biff-verdict');
        const ruling = await verdict();
        assert.ok(ruling.decision);
        await resume();
        await page.waitForSelector('body.nrl-match-active');
        await page.waitForTimeout(2500);
        assert.equal(await biff.count(), 0, 'a settled fight was offered again');
        assert.deepEqual(await verdict(), ruling);
      }
      await skipFromPill(page);
      await page.locator('.nrl-mo-ft [data-back-to-club]').waitFor({ timeout: 90000 });
      await snap('06-semi-report');
      const remark = page.locator('.nrl-mo-ft [data-five-eighth]');
      assert.ok((await remark.innerText({ timeout: 3000 })).includes(expected[4]), 'Mick credited the wrong starter');
      // Read the settled result before dismissing the report. A loss now leaves
      // the Reapers directly, so the dock won't come back on that path.
      await page.waitForFunction(() => window.__nrlState().week === 25);
      const won = await page.evaluate(() => {
        const s = window.__nrlState();
        return s.competitions.instances.some(i => i.season === s.season && i.fixtures.some(f => f.slot === 25 && [f.homeId, f.awayId].includes(s.clubId)));
      });
      if (won) {
        await leaveFullTimeForClub(page);
        await guide.waitFor();
        assert.equal(await nrl('trial-over').count(), 0);
        await snap('07-final-week');
        assert.deepEqual(await resume(), await club());
        await guide.waitFor();
        assert.equal(await advanceOnce(page), 'match');
        await skipFromPill(page);
        await page.locator('.nrl-mo-ft [data-back-to-club]').waitFor({ timeout: 90000 });
        await snap('08-final-report');
        await leaveFullTimeForClub(page);
        const over = page.locator('[data-nrl-trial-over="final"]');
        await over.waitFor();
        await snap('09-over');
        // Looking around cannot play on: the dock only opens the same card.
        const settled = await club();
        await page.locator('[data-confirm="no"]').tap();
        await page.locator('[data-hud="advance"]').tap();
        await over.waitFor();
        await page.locator('[data-confirm="yes"]').tap();
        await page.locator('[data-nrl-gf-result]').waitFor();
        await snap('10-ending');
        const { result } = await read(RUN);
        assert.equal(await nrl('gf-result').getAttribute('data-nrl-gf-result'), result.won ? 'champion' : 'sacked');
        assert.deepEqual(await club(), settled);
        await nrl('gf-board').tap();
      } else {
        await page.locator('.nrl-mo-ft [data-back-to-club]').tap();
        const loss = page.locator('[data-nrl-finals-over="semi"]');
        await loss.waitFor();
        const settled = await club();
        await page.reload();
        await loss.waitFor();
        assert.deepEqual(await club(), settled);
        assert.deepEqual(await loss.locator('button').allTextContents(), ['Start My Own Club ▸']);
        await snap('10-knocked-out');
        await nrl('finals-verdict').tap();
        await nrl('gf-answer').waitFor();
        const run = await read(RUN);
        assert.equal(run.result.semi, true);
        assert.equal(run.id.slice(0, 8), seed);
      }
      await snap('11-kev');
      await nrl('gf-answer').tap();
      await snap('12-mick');
      await nrl('gf-licence').tap();
      await page.locator('[data-nrl-form-1]').waitFor();
      await checkPublicClubForm(page);
      // No offer or new career slot before the Local form.
      assert.equal(await page.locator('.nrl-paywall').count(), 0);
      assert.equal(await page.evaluate(() => [1, 2, 3].some(n => localStorage.getItem('aussie-sim-save-slot-' + n) !== null)), false);
      // The current finals story must also hand over to a playable club, not just the legacy checkpoints.
      await page.fill('[data-nrl-clubname]', 'Toowoomba Bandits');
      await nrl('start').tap();
      const welcome = page.locator('[data-hint="local-welcome"]');
      await welcome.waitFor();
      assert.match(await welcome.textContent(), /Mick Dorney.*Training Paddock.*sign a player.*Play Week/);
      assert.equal(await page.locator('[data-nrl-local], [data-nrl-paywall], .nrl-tutorial').count(), 0);
      const local = await read('aussie-sim-save-slot-1');
      assert.equal(local.week, 1);
      assert.equal(local.facilities.length, 0);
      assert.equal(local.prologue.firstSigning, undefined);
      await snap('13-own-club');
      await page.locator('[data-hud="advance"]').tap();
      await page.locator('.nrl-mo-controls').waitFor({ timeout: 90000 });
      assert.equal(await welcome.count(), 0);
      await snap('14-round-one');
      assert.deepEqual(errors, []);
      log(`ok finals trial ${width}×${height}, seed ${seed}: semi ${won ? 'won, final played' : 'lost, Local licence offered'}`);
    } catch (error) {
      failures++;
      const state = await pageState();
      await snap('error').catch(() => {});
      log(`FAIL finals trial ${width}×${height} ${state}`, error, errors);
    } finally { await context.close(); }
  }
  return failures;
}
