// src/match/aussie/view/hud/callButtons.ts — the three calls: always there while the match is on, one at a
// time, and a tap on the one that is on drops it. The one that is on says what is left of it (three pips for
// Go long) or who it is about (Extra back). What a call buys and what it costs goes up over them the first
// time each is made, and whenever one is held down. The rival's call hangs off his end of the scoreboard.
import { TICK_S } from '../../../core/engine';
import { el } from '../../../../ui/dom';
import type { CallPreview } from '../../board';
import { otherSide } from '../../ground';
import { CALLS } from '../../inputs';
import type { AussieSnapshot, CallKind, CallView } from '../../snapshot';
import type { CoachHost, HudFrame } from '../contracts';
import type { AussieLayout, Rect } from '../layout';
import { CALL_NAMES } from './callTally';
import { ballBehind, nameOf, put, wear, type Teams } from './host';

/** Held this long it is a question, not an order, ms. */
const HOLD_MS = 380;
/** How long the price stays up: the first time, once a finger is lifted, and a word on why not. */
const PRICE_MS = { first: 5200, held: 1400, no: 2400 } as const;
/** Ticks between looks at whether the score and the clock are right for one. */
const LOOK = Math.round(1 / TICK_S);
const ENTRIES = 3;
/** CSS px: the price, and the flag under the scoreboard. */
const PRICE = { w: 270, h: 46 } as const;
const FLAG = { w: 98, h: 22 } as const;
/** The chip hangs there, held upright. */
const CHIP_W = 120;

export interface CallButton { kind: CallKind; on: boolean; /** Go long: entries to go. */ left: number | null; /** Extra back: who dropped back. */ man: string }
/** `calling`: the one he has asked for, which on a paused screen the picture has not got to. */
export function callButtons(now: CallView | null, calling: CallKind | null, teams: Teams): CallButton[] {
  return CALLS.map((kind) => {
    const on = kind === calling;
    const view = on && now?.kind === kind ? now : null;
    return { kind, on, left: on && kind === 'long' ? (view?.left ?? ENTRIES) : null, man: view ? nameOf(teams, view.man) : '' };
  });
}

export interface Price { buys: string; costs: string }
/** What it gets him and what he pays, in that order, always both. */
export function priceOf(p: CallPreview, name: (place: number) => string): Price {
  switch (p.kind) {
    case 'long': return { buys: p.end ? `${p.end.forward} marks ${p.end.before}% of the long ones` : 'Long marks near goal', costs: 'No short options, fewer crumbs' };
    case 'slow': return { buys: 'Keeps the ball, eats the clock', costs: 'Less ground made, fewer shots' };
    case 'extra': return { buys: p.end ? `${p.end.forward}: ${p.end.before}% to mark it, now ${p.end.after}%` : 'Fewer marks and goals against', costs: `${p.man === null ? 'A forward' : name(p.man)} goes back: one less to kick to` };
  }
}
const FLAGS: Readonly<Record<CallKind, string>> = { long: 'Going long', slow: 'Slowing it', extra: 'Extra back' };

interface Part { node: HTMLButtonElement; small: HTMLElement; pips: HTMLElement }

export class CallRow {
  private readonly parts: Record<CallKind, Part>;
  private readonly root = el('div', { class: 'ah-calls', attrs: { role: 'group', 'aria-label': 'Calls' } });
  private readonly buys = el('span', { class: 'ah-p-buys' });
  private readonly costs = el('span', { class: 'ah-p-costs' });
  private readonly price = el('div', { class: 'ah-price', attrs: { role: 'status' } }, this.buys, this.costs);
  private readonly flag = el('div', { class: 'ah-flag' });
  private readonly told = new Set<CallKind>();
  private priceAt: Rect = { x: 0, y: 0, w: 0, h: 0 };
  private priceTo = 0;
  private held: number | null = null;
  /** The press that has just been a question. */
  private asked = false;
  private last = '';
  private flagLast = '';
  private suitsAt = -1;
  private suits: readonly CallKind[] = [];

  constructor(parent: HTMLElement, private readonly host: CoachHost, private readonly teams: Teams, private readonly now: () => number = () => performance.now()) {
    this.parts = Object.fromEntries(CALLS.map((kind) => {
      const small = el('small');
      const pips = el('i', { class: 'ah-pips', attrs: { 'aria-hidden': 'true' } }, ...Array.from({ length: ENTRIES }, () => el('i')));
      const node = el('button', { class: 'ah-call', attrs: { type: 'button', 'aria-pressed': 'false', 'data-kind': kind }, onClick: () => this.press(kind) }, el('b', { text: CALL_NAMES[kind] }), small, pips);
      node.addEventListener('pointerdown', () => {
        this.asked = false;
        this.held = window.setTimeout(() => {
          this.asked = true;
          this.say(kind, Infinity);
        }, HOLD_MS);
      });
      for (const up of ['pointerup', 'pointercancel', 'pointerleave'] as const) node.addEventListener(up, () => this.lift());
      node.addEventListener('contextmenu', (e) => e.preventDefault());
      return [kind, { node, small, pips }];
    })) as Record<CallKind, Part>;
    this.root.append(...CALLS.map((k) => this.parts[k].node));
    this.price.hidden = this.flag.hidden = true;
    parent.append(this.root, this.price, wear(this.flag, teams[otherSide(host.side)].kit));
  }

  relayout(l: AussieLayout): void {
    const up = l.orientation === 'portrait';
    put(this.root, l.calls);
    this.priceAt = { x: l.calls.x, y: l.calls.y - PRICE.h - 6, ...PRICE };
    put(this.price, this.priceAt);
    // Under his own name on the scoreboard, clear of the buttons in that corner and of the caller's line.
    const right = l.board.x + l.board.w;
    const left = up ? l.board.x + CHIP_W : l.board.x + 8;
    put(this.flag, { x: this.host.side === 'home' ? l.dock.x - 8 - FLAG.w : Math.min(left, right - FLAG.w), y: l.board.y + l.board.h, ...FLAG });
    this.last = '';
  }

  sync(s: AussieSnapshot, f: HudFrame, over: boolean): void {
    const now = this.now();
    this.root.hidden = over;
    if (!this.price.hidden) {
      if (over || now >= this.priceTo) this.price.hidden = true;
      else this.price.toggleAttribute('data-faint', ballBehind(this.priceAt, s, f));
    }
    const calling = this.host.calling();
    const look = Math.floor(s.tick / LOOK);
    if (look !== this.suitsAt) {
      this.suitsAt = look;
      this.suits = calling || over ? [] : CALLS.filter((k) => this.host.previewCall(k).suits);
    }
    const all = callButtons(s.calls?.[this.host.side] ?? null, calling, this.teams);
    const key = `${all.map((b) => `${b.on}${b.left}${b.man}`).join()}|${calling ? '' : this.suits.join()}`;
    if (key !== this.last) {
      this.last = key;
      for (const b of all) this.draw(b);
    }
    const theirs = over ? null : (s.calls?.[otherSide(this.host.side)]?.kind ?? null);
    if ((theirs ?? '') !== this.flagLast) {
      this.flagLast = theirs ?? '';
      this.flag.hidden = !theirs;
      if (theirs) this.flag.textContent = FLAGS[theirs];
    }
  }

  private draw(b: CallButton): void {
    const { node, small, pips } = this.parts[b.kind];
    node.setAttribute('aria-pressed', String(b.on));
    node.toggleAttribute('data-suits', !b.on && this.suits.includes(b.kind));
    small.textContent = b.man;
    small.hidden = !b.man;
    pips.hidden = b.left === null;
    [...pips.children].forEach((p, i) => p.toggleAttribute('data-spent', b.left !== null && i >= b.left));
    node.setAttribute('aria-label', [CALL_NAMES[b.kind], b.on ? 'on, tap to drop it' : '', b.left !== null ? `${b.left} to go` : '', b.man && `${b.man} has dropped back`].filter(Boolean).join(', '));
  }

  private press(kind: CallKind): void {
    // He was reading about it.
    if (this.asked) return void (this.asked = false);
    const drop = this.host.calling() === kind;
    const no = this.host.call(drop ? null : kind);
    if (no) return this.put({ buys: no, costs: '' }, PRICE_MS.no);
    if (drop || this.told.has(kind)) return void (this.price.hidden = true);
    this.told.add(kind);
    this.say(kind, PRICE_MS.first);
  }
  private lift(): void {
    if (this.held !== null) clearTimeout(this.held);
    this.held = null;
    if (this.asked && this.priceTo === Infinity) this.priceTo = this.now() + PRICE_MS.held;
  }
  private say(kind: CallKind, ms: number): void {
    this.put(priceOf(this.host.previewCall(kind), (place) => this.teams[this.host.side].men[place]!.name), ms);
  }
  private put(p: Price, ms: number, word = !p.costs): void {
    this.price.toggleAttribute('data-word', word);
    this.buys.textContent = p.buys;
    this.costs.textContent = p.costs;
    this.costs.hidden = !p.costs;
    this.price.hidden = false;
    this.priceTo = this.now() + ms;
  }
  /** The bench, over the buttons: something to know, with nothing to press but them. */
  word(head: string, more: string): void {
    this.put({ buys: head, costs: more }, PRICE_MS.first, true);
  }
  /** The slip over the buttons is up, and wants the foot of the screen to itself. */
  get telling(): boolean {
    return !this.price.hidden;
  }
  destroy(): void {
    this.lift();
  }
}
