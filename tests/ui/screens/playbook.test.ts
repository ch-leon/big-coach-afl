// tests/ui/screens/playbook.test.ts — MATCHDAY ▸ Plays (#326) on the stand-in DOM: the attack
// coaches to hire, his plays to buy, the plays owned with their ticks, the other coaches' plays
// folded away; the half-time line; the words behind them.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { stubDocument, type StubNode } from '../stubDom';
import { createNewGame, getState, setState } from '../../../src/core/state';
import { bus } from '../../../src/core/events';
import { closeModal, closeScreen } from '../../../src/ui/dom';
import { PLAYS_BY_ID, PLAY_IDS } from '../../../src/data/plays';
import { hireAttackCoach, releaseStaff } from '../../../src/systems/staff';
import { buyPlay, ownedPlays } from '../../../src/systems/playbook';
import { openPlaysScreen } from '../../../src/ui/screens/playbook';
import { openLineupScreen } from '../../../src/ui/screens/lineup';
import { showPlanCard } from '../../../src/ui/screens/matchOverlay';
import { halfTimePlaysLine, playFitLine, playFitShort, playWhenLine, playsButtonLabel, todaysNine } from '../../../src/ui/playbookText';
import { setPlaysBullets } from '../../../src/ui/guide/pages';

const body = (): StubNode => document.body as unknown as StubNode;
const q = (sel: string): StubNode | null => body().querySelector(sel);
const qa = (sel: string): StubNode[] => body().querySelectorAll(sel);
const tap = (n: StubNode | null): void => { expect(n).not.toBeNull(); n!.click(); };

beforeEach(() => {
  bus.clear();
  stubDocument();
  createNewGame('Playbook FC', 7, { openAll: true });
  setState({ money: 200_000 });
});
afterEach(() => {
  closeScreen();
  closeModal();
  bus.clear();
  vi.unstubAllGlobals();
});

describe('MATCHDAY ▸ Plays: hire the coach and buy his plays on one screen', () => {
  it('before round 4 the four coaches show, locked with when they open', () => {
    createNewGame('Early FC', 7);
    openPlaysScreen();
    expect(qa('[data-hire-attack]').map((b) => b.attrs['data-hire-attack'])).toEqual(['direct', 'width', 'kicking', 'razzle']);
    for (const card of qa('[data-hire-attack]')) expect(card.textContent).toContain('Opens at round 4');
    tap(q('[data-hire-attack="direct"]'));
    expect(q('[data-staff-action="direct"]')!.disabled).toBe(true);
  });

  it('four coaches at their wages and fees, Razzle short of 1,800 supporters (reputation 50); every play folded', () => {
    setState({ reputation: 30 });
    openPlaysScreen();
    expect(body().words()).toContain('Hire an attack coach to open plays');
    const hires = qa('[data-hire-attack]');
    expect(hires.map((b) => b.querySelector('.nrl-cardpart-title')!.textContent)).toEqual(['Direct', 'Width', 'Kicking', 'Razzle']);
    expect(hires.slice(0, 3).map((b) => b.querySelector('.nrl-cardpart-facts')!.textContent)).toEqual(['$800/wk', '$950/wk', '$900/wk']);
    expect(hires.slice(0, 3).map((b) => b.querySelector('.nrl-cardpart-price')!.textContent)).toEqual(['$16k once', '$19k once', '$18k once']);
    expect(hires.map((b) => b.attrs['aria-disabled'])).toEqual([undefined, undefined, undefined, 'true']);
    expect(q('[data-hire-attack="razzle"]')!.textContent).toContain('Needs 1,800 supporters. You have 1,200.');
    expect(q('[data-plays-others]')!.querySelectorAll('[data-other]')).toHaveLength(PLAY_IDS.length);
  });

  it('at reputation 50 the Razzle coach can be hired', () => {
    setState({ reputation: 50 });
    openPlaysScreen();
    tap(q('[data-hire-attack="razzle"]'));
    expect(q('[data-staff-action="razzle"]')!.disabled).toBe(false);
  });

  it('hires, buys and takes a play in four taps, booking the money', () => {
    openPlaysScreen();
    tap(q('[data-hire-attack="direct"]'));
    tap(q('[data-staff-action="direct"]'));
    expect(qa('[data-hire-attack]')).toHaveLength(0);
    expect(q('.nrl-pb-bar')!.children).toHaveLength(0);
    const coach = q('[data-plays-coach]')!;
    expect(coach.attrs['data-plays-coach']).toBe('direct');
    expect(coach.textContent).toContain(`Coach ${getState().staff[0]!.name} · Direct plays`);
    expect(qa('[data-to-buy]').map((r) => r.attrs['data-play'])).toEqual(['block-play', 'inside-ball', 'short-side-raid']);

    tap(q('[data-play-card="block-play"]'));
    const buy = q('[data-play-buy="block-play"]')!;
    expect(buy.textContent).toBe('Buy · $8,000');
    expect(q('.nrl-pb-bar')!.words()).toContain(playFitLine(PLAYS_BY_ID['block-play'], todaysNine(getState())));
    expect(q('[data-plays-buy]')!.words()).toContain(playWhenLine(PLAYS_BY_ID['block-play']));
    const others = q('[data-plays-others]')!;
    expect(others.querySelectorAll('[data-other]')).toHaveLength(PLAY_IDS.length - 3);
    expect(others.querySelector('[data-play="cut-out-winger"]')!.textContent).toContain('Hire the Width coach to buy');

    tap(buy);
    expect(getState().money).toBe(200_000 - 16_000 - 8000);
    expect(ownedPlays(getState())).toEqual(['block-play']);
    expect(getState().lineup.plays).toEqual(['block-play']);
    expect(q('[data-plays-list]')!.querySelector('[data-play="block-play"]')!.attrs['aria-pressed']).toBe('true');
    expect(q('[data-plays-buy]')!.querySelector('[data-play="block-play"]')).toBeNull();
  });

  it('a fourth play is bought but not taken: three is the most', () => {
    hireAttackCoach('width');
    for (const id of ['cut-out-winger', 'second-man', 'block-shift'] as const) buyPlay(id);
    releaseStaff('attackCoach');
    hireAttackCoach('direct');
    setState({ money: 200_000, lineup: { ...getState().lineup, plays: ['cut-out-winger', 'second-man', 'block-shift'] } });
    openPlaysScreen();
    tap(q('[data-play-card="block-play"]'));
    tap(q('[data-play-buy="block-play"]'));
    expect(ownedPlays(getState())).toContain('block-play');
    expect(getState().lineup.plays).toEqual(['cut-out-winger', 'second-man', 'block-shift']);
    expect(q('[data-plays-list]')!.querySelector('[data-play="block-play"]')!.textContent).toContain('Three is the most');
  });

  it('short of money: Buy says so when tapped and buys nothing', () => {
    hireAttackCoach('direct');
    setState({ money: 5000 });
    const toasts: string[] = [];
    bus.on('ui:notify', ({ text }) => toasts.push(text));
    openPlaysScreen();
    tap(q('[data-play-card="block-play"]'));
    const b = q('[data-play-buy="block-play"]')!;
    expect(b.hasAttribute('data-refused')).toBe(true);
    tap(b);
    expect(toasts).toContain('Not enough money');
    expect(ownedPlays(getState())).toEqual([]);
    expect(getState().money).toBe(5000);
  });

  it('Change coach releases him in two taps, keeps the plays and brings the four coaches back', () => {
    hireAttackCoach('direct');
    buyPlay('block-play');
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
    openPlaysScreen();
    tap(q('[data-plays-change-coach]'));
    const release = q('[data-staff-action="attackCoach"]')!;
    tap(release);
    expect(release.textContent).toBe('Really release?');
    now.mockReturnValue(1300);
    tap(release);
    now.mockRestore();
    expect(getState().staff).toEqual([]);
    expect(qa('[data-hire-attack]')).toHaveLength(4);
    expect(body().words()).toContain('Hire an attack coach to open more plays');
    expect(q('[data-plays-list]')!.querySelector('[data-play="block-play"]')).not.toBeNull();
  });
});

describe('MATCHDAY ▸ Plays (plan §4.2, #1377)', () => {
  it('a Plays segment beside Lineup and Game plan opens its own screen: owned plays as rows, ticked in the order tapped, three at most', () => {
    hireAttackCoach('direct');
    for (const id of ['block-play', 'inside-ball', 'short-side-raid'] as const) buyPlay(id);
    releaseStaff('attackCoach');
    hireAttackCoach('kicking');
    buyPlay('kick-pass');
    openLineupScreen();
    expect(qa('[data-dock-seg]').map((b) => b.textContent)).toEqual(['Lineup', 'Game plan', 'Plays']);
    const opened: string[] = [];
    bus.on('ui:openScreen', ({ id }) => opened.push(id));
    tap(q('[data-dock-seg="plays"]'));
    expect(opened).toEqual(['plays']);
    openPlaysScreen();
    const sheet = q('[data-plays-sheet]')!;
    expect(sheet).not.toBeNull();
    expect(q('[data-dock-seg="plays"]')!.attrs['aria-pressed']).toBe('true');
    // Not the game plan: no presets in it, and no Done (a tap keeps).
    expect(sheet.querySelectorAll('[data-tactic]')).toHaveLength(0);
    expect(q('[data-plays-done]')).toBeNull();
    const rows = (): StubNode[] => q('[data-plays-list]')!.querySelectorAll('[data-play]');
    expect(rows().map((r) => r.attrs['data-play'])).toEqual(['block-play', 'inside-ball', 'short-side-raid', 'kick-pass']);
    tap(rows().find((r) => r.attrs['data-play'] === 'kick-pass')!);
    tap(rows().find((r) => r.attrs['data-play'] === 'block-play')!);
    expect(getState().lineup.plays).toEqual(['kick-pass', 'block-play']);
    expect(rows().find((r) => r.attrs['data-play'] === 'kick-pass')!.attrs['aria-pressed']).toBe('true');
    tap(rows().find((r) => r.attrs['data-play'] === 'inside-ball')!);
    // The fourth is greyed and refused.
    const fourth = rows().find((r) => r.attrs['data-play'] === 'short-side-raid')!;
    expect(fourth.hasAttribute('data-full')).toBe(true);
    tap(fourth);
    expect(getState().lineup.plays).toEqual(['kick-pass', 'block-play', 'inside-ball']);
    // A second tap leaves one out; the others keep their order.
    tap(rows().find((r) => r.attrs['data-play'] === 'block-play')!);
    expect(getState().lineup.plays).toEqual(['kick-pass', 'inside-ball']);
    // Auto pick on the Lineup keeps the plays.
    openLineupScreen();
    tap(q('[data-auto-pick]'));
    expect(getState().lineup.plays).toEqual(['kick-pass', 'inside-ball']);
  });
});

describe('the half-time card’s read-only line and the words', () => {
  it('"Plays: …" under the tendency when the side took any; nothing otherwise', () => {
    const card = showPlanCard({ head: 'Half-time', tactics: { attack: 'balanced', defence: 'slide' }, onPick: () => null, onDone: () => {}, plays: halfTimePlaysLine(['block-play', 'cut-out-winger']) ?? undefined });
    const line = (card.el as unknown as StubNode).querySelector('[data-plan-plays]')!;
    expect(line.textContent).toBe('Plays: Block play · Cut-out');
    expect((card.el as unknown as StubNode).querySelectorAll('[data-play-take]')).toHaveLength(0);
    card.close();
    const none = showPlanCard({ head: 'Half-time', tactics: { attack: 'balanced', defence: 'slide' }, onPick: () => null, onDone: () => {}, plays: halfTimePlaysLine(undefined) ?? undefined });
    expect((none.el as unknown as StubNode).querySelector('[data-plan-plays]')).toBeNull();
    none.close();
    expect(halfTimePlaysLine([])).toBeNull();
  });

  it('fit lines name each man against the need; when lines read the catalogue', () => {
    const nine = Array.from({ length: 9 }, (_, i) => ({ name: `Man Number${i}`, footyIQ: 55 }));
    expect(playFitLine(PLAYS_BY_ID['block-play'], nine)).toBe('Needs: Number5 55/50 ✓ · Number7 55/42 ✓ · Number8 55/44 ✓');
    expect(playFitShort(PLAYS_BY_ID['second-man'], nine)).toEqual({ ok: false, text: '⚠ Number5 55/60' });
    expect(playFitShort(PLAYS_BY_ID['inside-ball'], nine)).toEqual({ ok: true, text: '✓ IQ' });
    expect(playWhenLine(PLAYS_BY_ID['block-play'])).toBe('Tackles 1–3 · your half to their half');
    expect(playWhenLine(PLAYS_BY_ID['short-side-raid'])).toBe('Tackles 1–3 · anywhere but your 20 · down the short side');
    expect(playWhenLine(PLAYS_BY_ID['kick-pass'])).toBe('Tackle 5 · inside 20 m of their line · to the open side');
    expect(playWhenLine(PLAYS_BY_ID['tap-rambo'])).toBe('Off a tap or scrum · their half to their 20');
    expect(playWhenLine(PLAYS_BY_ID['long-ball'])).toBe('Off a tap, scrum or play-the-ball · tackles 1–2 · anywhere but your 20 · to the open side');
    expect(playsButtonLabel([])).toBe('Plays: — · — · —');
    expect(playsButtonLabel(['block-play', 'cut-out-winger'])).toBe('Plays: Block play · Cut-out · —');
  });

  it('the Guide’s set-plays bullets come from the staff table and the catalogue', () => {
    const text = setPlaysBullets().join(' ');
    expect(text).toContain('Direct ($16,000 upfront), Width ($19,000 upfront), Kicking ($18,000 upfront), Razzle ($25,000 upfront)');
    expect(text).toContain('needs 1,800 supporters');
    expect(text).not.toMatch(/reputation/i);
    for (const id of PLAY_IDS) expect(text).toContain(PLAYS_BY_ID[id].name);
    expect(text).toContain('Take up to 3');
  });
});
