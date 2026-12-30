// src/match/aussie/lab/cards.ts — the two cards the lab puts over the ground before anybody can be
// expected to know what is going on: who you are and what the magnet board is for, once, the first time;
// and which way up to hold the phone. The match waits while either is up. Neither can strand anybody: the
// first one bounces the ball itself, and the other has a button for people who like it upright.
import { el } from '../../../ui/dom';
import { watchOrientation } from '../../../ui/orientation';
import type { Side } from '../ground';
import type { TeamSheet } from '../sheets';
import type { AussieSnapshot } from '../snapshot';
import { bestMark } from './clubs';
import { recall, remember } from './store';

/** Real seconds the first-day card stays before it gets on with it. */
const WAIT_S = 14;
const MET = 'met';

abstract class Card {
  private readonly root = el('div', { class: 'al-card' });
  private readonly before = document.activeElement;
  private going = false;

  /** `away`: what Escape does, and Enter or the space bar with nothing on it picked out. */
  constructor(parent: HTMLElement, label: string, sheet: HTMLElement, away: () => void) {
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-label', label);
    sheet.tabIndex = -1;
    sheet.addEventListener('keydown', (e) => { if (e.key === 'Escape' || (e.target === sheet && (e.key === ' ' || e.key === 'Enter'))) away(); });
    this.root.append(sheet);
    this.root.setAttribute('data-from', '');
    parent.append(this.root);
    // Its first frame is where it comes from.
    void this.root.offsetWidth;
    this.root.removeAttribute('data-from');
    // A frame that has not been touched may not take the focus, and a browser says so in red.
    if (document.hasFocus()) sheet.focus({ preventScroll: true });
  }
  close(): void {
    if (this.going) return;
    this.going = true;
    this.root.setAttribute('data-from', '');
    this.root.style.pointerEvents = 'none';
    if (this.before instanceof HTMLElement && this.before.isConnected) this.before.focus({ preventScroll: true });
    window.setTimeout(() => this.root.remove(), 260);
  }
  get up(): boolean {
    return !this.going;
  }
}

export const metBefore = (): boolean => recall(MET) !== null;

export interface FirstDayHooks { board(): void; portrait(place: number): HTMLElement }

export class FirstDay extends Card {
  private left = WAIT_S;
  private readonly fuse: HTMLElement;

  constructor(parent: HTMLElement, teams: Readonly<Record<Side, TeamSheet>>, coach: Side, s: Pick<AussieSnapshot, 'attack' | 'tick'>, hooks: FirstDayHooks) {
    const us = teams[coach];
    const best = us.men[bestMark(us)]!;
    const them = teams[coach === 'home' ? 'away' : 'home'];
    const fuse = el('i');
    const go = el('button', { class: 'al-btn al-main', text: s.tick ? 'Righto' : 'Bounce it', attrs: { type: 'button' }, onClick: () => this.close() });
    go.append(fuse);
    const sheet = el('div', { class: 'al-sheet' },
      el('div', { class: 'al-shot', attrs: { 'aria-hidden': 'true' } }, hooks.portrait(bestMark(us))),
      el('h2', { text: `You coach ${us.name}, kicking ${s.attack[coach] > 0 ? 'right' : 'left'}.` }),
      el('p', {}, el('b', { text: `${best.name} is your best mark.` }), ` ${them.men[bestMark(them)]!.name} is theirs.`),
      el('p', {}, 'The ', el('b', { text: 'magnet board' }), ' is how you run it. Swap any two men, see what it buys and what it leaves open, and it happens at the next stoppage.'),
      el('p', {}, 'The ', el('b', { text: 'three calls' }), ' go to all twelve, straight away. Hold one down to see what it costs.'),
      el('div', { class: 'al-row' }, go, el('button', { class: 'al-btn', text: 'Show me the board', attrs: { type: 'button' }, onClick: () => { this.close(); hooks.board(); } })));
    super(parent, 'Your first day', sheet, () => this.close());
    this.fuse = fuse;
    remember(MET, '1');
    // Anybody touching the card is reading it.
    sheet.addEventListener('pointerdown', () => (this.left = Infinity));
  }
  /** Once a frame. */
  pass(seconds: number): void {
    if (!this.up) return;
    this.left -= seconds;
    this.fuse.style.setProperty('--left', String(Number.isFinite(this.left) ? Math.max(0, this.left / WAIT_S) : 0));
    if (this.left <= 0) this.close();
  }
}

class TurnIt extends Card {
  constructor(parent: HTMLElement, stay: () => void) {
    const upright = (): void => { stay(); this.close(); };
    super(parent, 'Turn your phone sideways', el('div', { class: 'al-sheet' }, el('div', { class: 'al-phone', attrs: { 'aria-hidden': 'true' } }),
      el('div', {}, el('h2', { text: 'Turn your phone sideways' }), el('p', { text: 'An oval is wider than it is tall. So is a decent view of one.' }),
        el('div', { class: 'al-row' }, el('button', { class: 'al-btn', text: 'Watch it upright', attrs: { type: 'button' }, onClick: upright })))), upright);
  }
}

/** Asks a phone held upright to turn, until it does or its owner says no. */
export class Sideways {
  private card: TurnIt | null = null;
  private asked = false;

  /** `turned` is told each time it changes, for the canvas to be measured again. */
  constructor(parent: HTMLElement, turned: () => void) {
    const ask = (): void => {
      if (!this.asked && !this.card) this.card = new TurnIt(parent, () => { this.asked = true; this.card = null; });
      turned();
    };
    watchOrientation({
      onBlock: ask,
      onUnblock: () => {
        this.card?.close();
        this.card = null;
        turned();
      },
    }, (q) => window.matchMedia(q));
  }
  get waiting(): boolean {
    return this.card !== null;
  }
}
