// src/match/aussie/view/hud/boardButton.ts — the one button there always is: the magnet board, in the corner
// under a right thumb. While a swap is waiting it says who, and once the match is over it brings the
// full-time card back.
import { el } from '../../../../ui/dom';
import type { TeamSheet } from '../../sheets';
import type { AussieLayout } from '../layout';
import { put } from './host';

const MAGNETS = '<svg viewBox="0 0 26 26" aria-hidden="true"><rect x="1.5" y="3" width="23" height="20" rx="3" fill="#1f4a35" stroke="#a5743f" stroke-width="2.4"/><ellipse cx="13" cy="13" rx="8.6" ry="6.6" fill="none" stroke="#ffffff80" stroke-width="1"/><circle cx="8.6" cy="12" r="3.1" fill="#ffd23d" stroke="#05070d"/><circle cx="17" cy="14.4" r="3.1" fill="#fff" stroke="#05070d"/></svg>';

export interface ButtonModel { text: string; small: string; waiting: boolean }
export const buttonModel = (team: TeamSheet, pending: readonly [number, number] | null, over: boolean): ButtonModel =>
  over ? { text: 'Full time', small: 'The card again', waiting: false }
    : pending ? { text: pending.map((p) => team.men[p]!.name).join(' / '), small: 'At the next stoppage', waiting: true }
    : { text: 'Magnet board', small: '', waiting: false };

export class BoardButton {
  private readonly text = el('b');
  private readonly small = el('small');
  readonly node: HTMLButtonElement;
  private last = '';

  constructor(parent: HTMLElement, private readonly team: TeamSheet, press: () => void) {
    this.node = el('button', { class: 'ah-open', attrs: { type: 'button' }, onClick: press }, el('i', { html: MAGNETS }), el('span', {}, this.text, this.small));
    parent.append(this.node);
  }
  relayout(l: AussieLayout): void {
    put(this.node, l.boardButton);
  }
  sync(pending: readonly [number, number] | null, over: boolean): void {
    const m = buttonModel(this.team, pending, over);
    const key = `${m.text}:${m.small}`;
    if (key === this.last) return;
    this.last = key;
    this.text.textContent = m.text;
    this.small.textContent = m.small;
    this.small.hidden = !m.small;
    this.node.toggleAttribute('data-waiting', m.waiting);
    this.node.setAttribute('aria-label', m.waiting ? `${m.text.replace(' / ', ' and ')} swap at the next stoppage. Open the magnet board` : m.text);
  }
}
