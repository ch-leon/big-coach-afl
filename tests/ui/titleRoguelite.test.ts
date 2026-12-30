import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadCareer, setActiveSlot, slotKey, writeSlot } from '../../src/core/save';
import { ACADEMY_CLUB_KEY, ACADEMY_PIN_KEY, ROGUELITE_CARD_PREFIX } from '../../src/core/storageKeys';
import { LATEST_DECK_VERSION } from '../../src/data/rogueliteDeck';
import { __setLabs } from '../../src/labs/flags';
import { startLeagueCareer } from '../../src/systems/leagueCareerSetup';
import { showTitleFlow, type TitleChoice } from '../../src/ui/title';
import { stubLocalStorage } from '../commercial/memStorage';
import { leagueSlotState } from '../helpers/leagueSlot';
import { stubDocument, StubNode } from './stubDom';

function title() {
  const root = new StubNode('div');
  const choice = showTitleFlow(root as unknown as HTMLElement);
  const get = (key: string) => root.querySelector(`[data-${key}]`)!;
  function choose(mode: 'management' | 'roguelite' | 'card-week') {
    const target = get(`nrl-${mode}`);
    // Match the radio group's native selection before its change event.
    for (const row of root.querySelectorAll('.nrl-title-mode')) row.children[0]!.checked = row.children[0] === target;
    target.change();
  }
  return { choice, get, choose, root };
}

async function start(result: Promise<TitleChoice>) {
  const choice = await result;
  if (choice.mode !== 'new') throw Error('Expected a new career');
  const started = await startLeagueCareer({ ...choice, clubName: choice.clubName!, seed: choice.seed! }, choice.destination);
  if (!started.ok) throw Error(started.message);
  return started.state;
}

describe('Roguelite in new League careers (#1313)', () => {
  beforeEach(() => {
    stubDocument();
    stubLocalStorage();
    vi.stubGlobal('navigator', {});
    __setLabs({ visible: true, on: {}, hintsSeen: [], overrides: { 'show-roguelite': true } });
    setActiveSlot(1);
  });
  afterEach(() => {
    __setLabs(null);
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('offers a labelled choice before revealing starting clubs and the goal, with Management selected', async () => {
    const { choice, choose, get } = title();
    expect(get('nrl-management')).toMatchObject({ checked: true, type: 'radio' });
    expect(get('nrl-roguelite')).toMatchObject({ checked: false, type: 'radio' });
    expect(get('nrl-roguelite').parentNode!.textContent).toMatch(/Open 8 cards.*2 per League match.*Finish a season.*library/);
    expect(get('nrl-roguelite').getAttribute('aria-describedby')).toBe('nrl-mode-roguelite-detail');
    expect(get('nrl-card-week')).toBeNull();
    expect(get('nrl-mick-preset')).toBeNull();
    const clubs = get('starting-local').parentNode!;
    expect(clubs.hidden).toBe(true);
    choose('roguelite');
    expect(clubs.hidden).toBe(false);
    expect(get('starting-local').getAttribute('aria-pressed')).toBe('true');
    expect(get('starting-academy').disabled).toBe(true);
    expect(clubs.textContent).toContain('Qualify for Local League finals');
    expect(get('nrl-start').textContent).toBe('Open pack ▸');
    choose('management');
    expect(clubs.hidden).toBe(true);
    expect(get('nrl-start').textContent).toBe('Start career ▸');
    get('nrl-start').click();
    const state = await start(choice);
    expect(state.cardWeek).toBeUndefined();
    expect(state.roguelite).toBeUndefined();
  });

  it.each(['local', 'academy'] as const)('starts and reloads %s with the developer switch, keeping a second save ordinary', async club => {
    if (club === 'academy') localStorage.setItem(ACADEMY_CLUB_KEY, '1');
    const first = title();
    first.choose('roguelite');
    first.get(`starting-${club}`).click();
    expect(first.get('pin-academy').hidden).toBe(club === 'academy');
    first.get('nrl-start').click();
    const rogue = await start(first.choice);
    expect(rogue.roguelite).toMatchObject({ startingClub: club, deckVersion: LATEST_DECK_VERSION });
    expect(rogue.roguelite!.opening.pack).toHaveLength(8);
    const bytes = localStorage.getItem(slotKey(1));
    const second = title();
    expect(second.get('nrl-slot-1').textContent).toContain('Roguelite');
    second.get('nrl-new-2').click();
    expect(second.get('nrl-management').checked).toBe(true);
    second.get('nrl-start').click();
    const ordinary = await start(second.choice);
    expect(ordinary.cardWeek).toBeUndefined();
    expect(ordinary.roguelite).toBeUndefined();
    expect(localStorage.getItem(slotKey(1))).toBe(bytes);
    // A player can continue an existing run in a public build with the switch gone.
    vi.stubEnv('VITE_RELEASE', '1');
    const reopen = title();
    expect(reopen.get('nrl-slot-2').textContent).not.toContain('Roguelite');
    reopen.get('nrl-continue-1').click();
    expect(await reopen.choice).toEqual({ mode: 'continue' });
    expect(loadCareer()).toMatchObject({ status: 'ok', state: { roguelite: rogue.roguelite } });
    expect(Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i))
      .some(key => key?.startsWith(ROGUELITE_CARD_PREFIX))).toBe(false);
  });

  it('ignores a detached Continue, Start, confirmation and goal pin after changing mode and slot', async () => {
    writeSlot(1, await leagueSlotState('One'));
    const original = localStorage.getItem(slotKey(1));
    const { choice, choose, get } = title();
    const resume = get('nrl-continue-1');
    get('nrl-new-1').click();
    get('nrl-start').click();
    const confirm = get('nrl-start-confirm');
    choose('roguelite');
    expect(get('nrl-confirm')).toBeNull();
    confirm.click();
    const oldStart = get('nrl-start');
    const pin = get('pin-academy');
    get('nrl-back').click();
    get('nrl-new-2').click();
    resume.click();
    oldStart.click();
    pin.click();
    get('nrl-start').click();
    const result = await choice;
    expect(result).toMatchObject({ mode: 'new', destination: { slot: 2, expectedOriginal: null } });
    expect(result.roguelite).toBeUndefined();
    expect(localStorage.getItem(slotKey(1))).toBe(original);
    expect(localStorage.getItem(ACADEMY_PIN_KEY)).toBeNull();
  });

  it('preserves a legacy save when starting a new public club in another slot', async () => {
    const old = await leagueSlotState('Veterans');
    old.settings.difficulty = 'easy';
    expect(writeSlot(1, old)).toBe(true);
    vi.stubEnv('VITE_RELEASE', '1');
    const before = localStorage.getItem(slotKey(1));
    const next = title();
    next.get('nrl-new-2').click();
    expect(next.get('nrl-roguelite')).toBeNull();
    next.get('nrl-start').click();
    expect((await start(next.choice)).settings.difficulty).toBe('normal');
    expect(localStorage.getItem(slotKey(1))).toBe(before);
    const resume = title();
    resume.get('nrl-continue-1').click();
    expect(await resume.choice).toEqual({ mode: 'continue' });
    expect(loadCareer()).toMatchObject({ status: 'ok', state: { settings: { difficulty: 'easy' } } });
  });

  it('ignores all saved developer choices in a release build', async () => {
    __setLabs({ visible: true, on: { 'card-week': true }, hintsSeen: [], newClubDifficulty: 'hard',
      overrides: { 'show-roguelite': true, 'open-all': true } });
    vi.stubEnv('VITE_RELEASE', '1');
    const { choice, get } = title();
    for (const key of ['nrl-roguelite', 'nrl-management', 'nrl-card-week', 'nrl-mick-preset', 'starting-local']) {
      expect(get(key)).toBeNull();
    }
    get('nrl-start').click();
    const result = await choice;
    expect(result).toMatchObject({ mode: 'new', difficulty: 'normal' });
    expect(result.openAll || result.roguelite || result.cardWeek).toBeFalsy();
  });

  it('leaves Card Week and Silver City in Labs and makes the three modes mutually exclusive', async () => {
    __setLabs({ visible: true, on: { 'card-week': true }, hintsSeen: [], overrides: { 'show-roguelite': true, 'open-all': true } });
    const { choice, choose, get, root } = title();
    expect(get('nrl-card-week').checked).toBe(false);
    // main shows the Silver City presets as buttons (aria-pressed), not a select.
    const preset = (id: string) => root.querySelector(`[data-nrl-mick-preset="${id}"]`)!;
    expect(preset('thin').disabled).toBe(true);
    choose('roguelite');
    expect(preset('thin').disabled).toBe(false);
    preset('thin').click();
    expect(preset('thin').getAttribute('aria-pressed')).toBe('true');
    choose('card-week');
    expect(preset('thin').disabled).toBe(true);
    expect(preset('thin').getAttribute('aria-pressed')).toBe('false');
    expect(preset('local').getAttribute('aria-pressed')).toBe('true');
    expect(get('starting-local').parentNode!.hidden).toBe(true);
    get('nrl-start').click();
    const regular = await start(choice);
    expect(regular.cardWeek).toBeDefined();
    expect(regular.roguelite).toBeUndefined();
  });
});
