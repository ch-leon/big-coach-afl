// src/match/aussie/view/hud/manCard.ts — tap a man and here he is: the number, how tall, where he is playing,
// what he is like in the air and on the ground there, who he is standing and what he has done today. Your
// own can be moved from here, and so can whoever is minding one of theirs. The match waits while it is up.
import { el } from '../../../../ui/dom';
import type { Side } from '../../ground';
import { ratingsAt, SPOTS } from '../../sheets';
import type { AussieEvent, AussieSnapshot } from '../../snapshot';
import type { AussieLayout } from '../layout';
import type { FaceOf } from './faces';
import { nameOf, sheetOf, shirt, wear, type Teams } from './host';
import { disc } from './magnets';
import { dayOf, daySentence } from './tally';

export interface ManModel {
  id: number;
  side: Side;
  place: number;
  num: number;
  name: string;
  /** `Full back, 198 cm`. */
  what: string;
  air: number;
  ground: number;
  opponent: { id: number; num: number; name: string; cm: number; side: Side; air: number };
  /** `Three marks, one goal and two kicks.` */
  day: string;
  /** What the man on him has done, for the coach to be cross about. */
  his: string;
  /** Whose magnet to pick up: his, or the man of yours who is on him. Null when it is nobody's to move. */
  move: { place: number; label: string } | null;
}
export function manModel(s: AussieSnapshot, id: number, events: readonly AussieEvent[], teams: Teams, mine: Side | null): ManModel | null {
  const m = s.men[id];
  const p = sheetOf(teams, id);
  const o = m && s.men[m.opponent];
  if (!m || !p || !o) return null;
  const r = ratingsAt(p, SPOTS[m.spot]!.position);
  const foe = sheetOf(teams, o.id)!;
  const own = m.side === mine;
  return {
    id, side: m.side, place: m.place, num: m.num, name: m.name, what: `${SPOTS[m.spot]!.name}, ${m.cm} cm`,
    air: Math.round(r.aerial), ground: Math.round(r.ground),
    opponent: { id: o.id, num: o.num, name: o.name, cm: o.cm, side: o.side, air: Math.round(ratingsAt(foe, SPOTS[o.spot]!.position).aerial) },
    day: daySentence(dayOf(events, id, s.tick)) || 'Has not troubled the scorers yet.',
    his: daySentence(dayOf(events, o.id, s.tick), 3) || 'Nothing yet.',
    move: mine === null || s.finished ? null : own ? { place: m.place, label: 'Move him' } : { place: o.place, label: `Move ${nameOf(teams, o.id)} off him` },
  };
}

export class ManCard {
  private readonly root = el('div', { class: 'ah-man', attrs: { role: 'dialog', tabindex: '-1' } });
  private id: number | null = null;
  private last = '';
  private before: Element | null = null;

  constructor(parent: HTMLElement, private readonly teams: Teams, private readonly mine: Side | null, private readonly face: FaceOf, private readonly move: (place: number) => void) {
    this.root.hidden = true;
    parent.append(this.root);
  }
  relayout(l: AussieLayout): void {
    const s = this.root.style;
    s.setProperty('--left', `${l.clear.x + 8}px`);
    s.setProperty('--right', `${l.vp.w - l.clear.x - l.clear.w + 8}px`);
    s.top = `${l.clear.y + 6}px`;
    s.maxHeight = `${l.clear.h - 12}px`;
  }
  get man(): number | null {
    return this.id;
  }
  /** `right`: he is on the right half of the screen, so the card goes on the left, clear of him. */
  open(id: number, right: boolean): void {
    if (this.id === null) this.before = document.activeElement;
    this.id = id;
    this.last = '';
    this.root.toggleAttribute('data-left', right);
  }
  close(): void {
    if (this.id === null) return;
    const inside = this.root.contains(document.activeElement);
    this.id = null;
    this.root.hidden = true;
    if (inside && this.before instanceof HTMLElement && this.before.isConnected) this.before.focus({ preventScroll: true });
  }

  sync(s: AussieSnapshot, events: readonly AussieEvent[]): void {
    if (this.id === null) return;
    const m = manModel(s, this.id, events, this.teams, this.mine);
    if (!m) return this.close();
    const key = JSON.stringify(m);
    if (key === this.last) return;
    const fresh = !this.last;
    this.last = key;
    wear(this.root, this.teams[m.side].kit);
    this.root.setAttribute('aria-label', `Number ${m.num}, ${m.name}`);
    const box = (label: string, n: number, them?: number): HTMLElement =>
      el('div', { class: 'ah-m-box' }, el('span', { class: 'ah-kicker', text: label }), el('b', { text: String(n) }), ...(them === undefined ? [] : [el('small', { text: them === n ? 'level with his man' : `his man ${them}` })]));
    this.root.replaceChildren(
      el('div', { class: 'ah-m-top' }, disc(this.teams[m.side].kit, m.num, this.face(m.side, m.place), 'ah-disc-big'), el('span', { class: 'ah-m-id' }, el('strong', { text: m.name }), el('span', { text: m.what })),
        el('button', { class: 'ah-x', text: '×', attrs: { type: 'button', 'aria-label': 'Close' }, onClick: () => this.close() })),
      el('div', { class: 'ah-m-boxes' }, box('In the air', m.air, m.opponent.air), box('On the ground', m.ground)),
      el('p', { class: 'ah-m-line' }, el('b', { text: 'Today' }), el('span', { text: m.day })),
      el('p', { class: 'ah-m-line' }, el('b', { text: 'On' }), el('span', {}, shirt(this.teams[m.opponent.side].kit, m.opponent.num), el('strong', { text: ` ${m.opponent.name}, ${m.opponent.cm} cm. ` }), m.his)),
      ...(m.move ? [el('button', { class: 'ah-btn ah-main', text: m.move.label, attrs: { type: 'button' }, onClick: () => { const { place } = m.move!; this.close(); this.move(place); } })] : []));
    this.root.hidden = false;
    if (fresh) this.root.focus({ preventScroll: true });
  }
}
