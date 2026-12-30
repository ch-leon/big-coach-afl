// Shared by Chromium and WebKit. A new club has just one form, also used for Mick’s licence.
export async function waitForClubForm(page) {
  await page.locator('[data-nrl-clubname]').waitFor({ state: 'attached' });
  await page.locator('[data-nrl-start]').waitFor({ state: 'attached' });
}

/** Retired and developer controls must be absent from the DOM, including when the keyboard is used. */
export async function checkPublicClubForm(page) {
  await waitForClubForm(page);
  const forbidden = [
    '[data-nrl-next]', '[data-nrl-stepchip]', '[data-nrl-open-all]', '[data-nrl-management]', '[data-nrl-roguelite]',
    '[data-nrl-card-week]', '[data-starting-local]', '[data-starting-academy]', '[data-nrl-mick-preset]',
    '[data-nrl-difficulty-easy]', '[data-nrl-difficulty-normal]', '[data-nrl-difficulty-hard]',
  ];
  for (const selector of forbidden) {
    if (await page.locator(selector).count()) throw new Error('Public New club contains ' + selector);
  }
}

/**
 * After Start, the new club is a League career waiting on its first league.
 * Confirm that league so the expansion intro can show.
 * `press` is for a phone held upright, where the rotate card covers the chooser
 * and only a DOM click lands.
 */
export async function confirmStartingLeague(page, press) {
  await page.locator('[data-nrl-league-selection]').waitFor({ state: press ? 'attached' : 'visible', timeout: 60000 });
  await page.waitForFunction(() => document.querySelector('[data-nrl-league-confirm]')?.getAttribute('aria-disabled') !== 'true');
  if (press) await press('[data-nrl-league-confirm]');
  else await page.locator('[data-nrl-league-confirm]').tap();
  await page.locator('[data-nrl-league-selection]').waitFor({ state: 'detached', timeout: 60000 });
}

/** Open save slot `slot`'s ⋯ on the title: its exports, New club over a season, and Delete. */
export async function slotMenu(page, slot) {
  await page.locator(`[data-nrl-slot-${slot}]`).waitFor();
  if (await page.locator(`[data-nrl-slot-${slot}]`).getAttribute('data-open') !== 'true') await page.locator(`[data-nrl-more-${slot}]`).click();
  await page.locator(`[data-nrl-slot-${slot}][data-open="true"]`).waitFor();
}
