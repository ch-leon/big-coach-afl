// src/match/aussie/view/hud/ticker.ts — the commentary: one line hung off the scoreboard, as wide as what is
// said, that goes see-through while the ball is behind it. What is said is the box's (words/); which line is
// up at this speed, at the tick the picture has reached, is `tickerModel`, pure.
import { el } from '../../../../ui/dom';
import type { Side } from '../../ground';
import type { AussieEvent, AussieSnapshot } from '../../snapshot';
import type { Called, HudFrame } from '../contracts';
import type { AussieLayout, Rect } from '../layout';
import { ballBehind, ticksIn } from './host';

export interface TickerModel { text: string; big: boolean; who: Called['who'] }

/** From this speed up only the better moments are shown: the rest would go by unread. */
const SKIM_SPEED = 2;
const BIG = 3;
/** A line goes once it is this old, seconds at ×1: yesterday's news is worse than none. */
const STALE_S = 3.6;
/** It goes sooner, once there has been time to read it, if the other side has got the ball since. */
const READ_S = 1.8;
/** A bigger moment keeps the strip this long from a smaller one. */
const KEEP_S = 2.2;
/** CSS px the scoreboard's chip hangs down, held upright, and a gap. */
const UNDER_CHIP = 28;

/** The last tick by `through` that the ball went from one side to the other. */
export function turnedAt(events: readonly AussieEvent[], through: number): number {
  let last = -Infinity;
  let has: Side | null = null;
  for (const e of events) {
    if (e.tick > through) break;
    if (e.kind === 'passage') has = null;
    if (!e.side || !(e.kind === 'mark' || e.kind === 'gather' || (e.kind === 'tap' && e.away !== false))) continue;
    if (has && has !== e.side) last = e.tick;
    has = e.side;
  }
  return last;
}

/** `turned`: when the ball last changed sides. */
export function tickerModel(calls: readonly Called[], speed: number, through: number, turned = -Infinity): TickerModel | null {
  const least = speed >= SKIM_SPEED ? 2 : 0;
  let up: Called | null = null;
  for (let i = calls.length - 1; i >= 0; i--) {
    const c = calls[i]!;
    if (c.tick > through || c.weight < least) continue;
    if (through - c.tick > ticksIn(up ? KEEP_S : STALE_S, speed)) break;
    if (!up || c.weight > up.weight) up = c;
  }
  if (up && up.tick < turned && through - up.tick > ticksIn(READ_S, speed)) return null;
  return up && { text: up.text, big: up.weight >= BIG, who: up.who };
}

export class Ticker {
  private readonly line = el('span', { class: 'ah-t-line' });
  private readonly root = el('div', { class: 'ah-ticker', attrs: { role: 'status', 'aria-label': 'Commentary' } }, this.line);
  private last = '';
  /** Where the words are, measured when they change: asking the page every frame is dear. */
  private box: Rect | null = null;
  private top = 0;

  constructor(parent: HTMLElement) {
    this.line.hidden = true;
    parent.append(this.root);
  }
  relayout(l: AussieLayout): void {
    this.top = l.board.y;
    this.last = '';
    this.box = null;
    const s = this.root.style;
    // Upright the line runs under the scoreboard's chip, clear of the dock, and may take two rows.
    const up = l.orientation === 'portrait';
    const x = up ? l.clear.x + 8 : l.ticker.x;
    s.left = `${x}px`;
    s.width = `${up ? l.dock.x - 8 - x : l.ticker.w}px`;
    s.top = `${l.board.y + l.board.h + (up ? UNDER_CHIP : 0)}px`;
  }
  sync(s: AussieSnapshot, events: readonly AussieEvent[], f: HudFrame, speed: number): void {
    const through = f.time;
    const m = tickerModel(f.calls, speed, through, turnedAt(events, through));
    const key = m ? `${m.who}:${m.text}` : '';
    if (key !== this.last) this.write(m, key);
    if (this.box) this.root.toggleAttribute('data-faint', ballBehind(this.box, s, f));
  }
  private write(m: TickerModel | null, key: string): void {
    this.last = key;
    this.line.hidden = !m;
    this.line.textContent = m?.text ?? '';
    this.line.toggleAttribute('data-big', !!m?.big);
    this.line.dataset.who = m?.who ?? '';
    const { offsetLeft: x, offsetTop: y } = this.root;
    const { offsetLeft, offsetWidth: w, offsetHeight: h } = this.line;
    this.box = m && { x: offsetLeft + (this.line.offsetParent === this.root ? x : 0), y: this.top, w, h: y + h - this.top };
  }
}
