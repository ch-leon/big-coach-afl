// src/match/aussie/view/hud/magnetBoard.ts — the magnet board: twelve magnets on a green board in a timber
// frame, with a rival's disc against each. Pick a man up and every other magnet says what putting him there
// would do at both ends; put him on another and the two slide across while the slate beside them reads out
// your end, their end and what it comes to. Send it out and it happens at the next stoppage. Tap or drag;
// everything on it comes from the host's `preview`, the sim's own sums.
import { el } from '../../../../ui/dom';
import type { Side } from '../../ground';
import { ratingsAt, SPOTS } from '../../sheets';
import type { AussieEvent, AussieSnapshot } from '../../snapshot';
import type { EndPreview, MovePreview } from '../../board';
import type { CoachHost } from '../contracts';
import type { AussieLayout, Point } from '../layout';
import { candidates, FIT, judge, matchUps, signed, toneOf, trades, wantOf, worstOf, type Candidate, type Net, type Want } from './coach';
import type { FaceOf } from './faces';
import { hex, idOf, listed, low, wear, type Teams } from './host';
import { disc } from './magnets';
import { dayOf, daySentence } from './tally';

/** Where each spot is on the board, %, kicking right: the ground's own shape, spread until no two magnets touch. */
export const SEATS: readonly Point[] = [
  { x: 10.5, y: 46 }, { x: 30, y: 53 }, { x: 19, y: 80 }, { x: 22, y: 19 },
  { x: 50, y: 62 }, { x: 50, y: 37 }, { x: 50, y: 87 }, { x: 50, y: 12.5 },
  { x: 81, y: 80 }, { x: 78, y: 19 }, { x: 70, y: 53 }, { x: 89.5, y: 46 },
];
/** Held upright the ground stands on its end, kicking up the glass. */
const seatAt = (spot: number, upright: boolean): Point => {
  const p = SEATS[spot]!;
  return upright ? { x: p.y, y: 100 - p.x } : p;
};
/** CSS px a press moves before it is a drag, and how near another magnet it has to finish. */
const DRAG_FROM = 8;
const CATCH = 46;
/** Slate wide enough for its words, and the magnets no smaller or bigger than this across. */
const SLATE = { least: 228, most: 308, share: 0.35 } as const;
/** Upright it is under the magnets, and this tall. */
const UNDER = { least: 236, most: 292, share: 0.46 } as const;
const DISC = { least: 34, most: 50 } as const;

/** Chalked on: the boundary, both arcs, the square and the circle, and the posts. */
const chalk = (upright: boolean): string => `<svg viewBox="${upright ? '0 0 76 100' : '0 0 100 76'}" preserveAspectRatio="none" aria-hidden="true"><g${upright ? ' transform="matrix(0 -1 1 0 0 100)"' : ''}><g class="ah-k-lines">
<path class="ah-k-grass" d="M3 28C6 10 27 2.5 50 2.5S94 10 97 28V48C94 66 73 73.5 50 73.5S6 66 3 48Z"/>
<path d="M4.6 21C22 21 31 28 31 38S22 55 4.6 55M95.4 21C78 21 69 28 69 38S78 55 95.4 55"/>
<path d="M36 24H64V52H36Z"/><ellipse cx="50" cy="38" rx="4.5" ry="4.5"/></g>
<g class="ah-k-posts"><path d="M3 28h-1.2M3 34.7h-2.4M3 41.3h-2.4M3 48h-1.2M97 28h1.2M97 34.7h2.4M97 41.3h2.4M97 48h1.2"/></g></g></svg>`;
const ARROW = '<svg viewBox="0 0 54 14" aria-hidden="true"><path d="M2 8C14 5 30 9 50 7M42 2 51 7 43 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/** What a swap adds at each end, for a corner of a magnet. */
function badge(n: Net): HTMLElement {
  const one = (v: number | null, goodUp: boolean, cls: string): HTMLElement =>
    el('i', { class: cls, attrs: { 'data-tone': toneOf(v ?? 0, goodUp) } }, el('u'), v ? signed(v) : '–');
  return el('span', { class: 'ah-badge' }, one(n.yours, true, 'ah-g-ours'), one(n.theirs, false, 'ah-g-theirs'));
}

interface Magnet { place: number; node: HTMLButtonElement; badge: HTMLElement }

export class MagnetBoard {
  private readonly green = el('div', { class: 'ah-k-green' });
  private readonly swapLine = el('span', { class: 'ah-k-swap' });
  private readonly slate = el('div', { class: 'ah-slate' });
  private readonly frame = el('div', { class: 'ah-k-frame' }, this.green, this.slate);
  private readonly root = el('div', { class: 'ah-mb', attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Magnet board', tabindex: '-1' } }, this.frame);
  private magnets: Magnet[] = [];
  /** Who is on each spot now, theirs, and the men picked up. */
  private ours: number[] = [];
  private theirs: number[] = [];
  private picked: number[] = [];
  /** The picked two are waiting already, not being thought about. */
  private waiting = false;
  private others: Candidate[] = [];
  private flip = false;
  private upright = false;
  private size = { w: 0, h: 0 };
  private before: Element | null = null;
  private s: AussieSnapshot | null = null;
  private events: readonly AussieEvent[] = [];
  private problem = '';
  private isOpen = false;
  private shutting = 0;

  constructor(parent: HTMLElement, private readonly host: CoachHost, private readonly face: FaceOf, private readonly changed: () => void) {
    this.root.hidden = true;
    this.root.addEventListener('pointerdown', (e) => { if (e.target === this.root) this.close(); });
    parent.append(this.root);
  }
  private get teams(): Teams {
    return this.host.teams;
  }
  get open(): boolean {
    return this.isOpen;
  }

  relayout(l: AussieLayout): void {
    const s = this.root.style;
    s.top = `${l.board.y + l.board.h}px`;
    s.paddingLeft = `${l.safe.left + 6}px`;
    s.paddingRight = `${l.safe.right + 6}px`;
    s.paddingBottom = `${Math.max(6, l.safe.bottom)}px`;
    // Less the frame's timber, both sides.
    const all = { w: l.clear.w - 12 - 14, h: l.vp.h - l.board.y - l.board.h - 6 - Math.max(6, l.safe.bottom) - 14 };
    const upright = l.orientation === 'portrait';
    const of = upright ? UNDER : SLATE;
    const slate = Math.round(Math.max(of.least, Math.min(of.most, (upright ? all.h : all.w) * of.share)));
    this.size = upright ? { w: all.w, h: all.h - slate } : { w: all.w - slate, h: all.h };
    const d = Math.max(DISC.least, Math.min(DISC.most, Math.min(this.size.h * 0.148, this.size.w * 0.12)));
    s.setProperty('--slate', `${slate}px`);
    s.setProperty('--d', `${Math.round(d)}px`);
    const room = upright ? slate : this.size.h;
    this.root.toggleAttribute('data-short', room < 326);
    this.root.toggleAttribute('data-low', room < 270);
    const turned = upright !== this.upright;
    this.upright = upright;
    if (this.isOpen && turned) {
      this.build();
      this.draw();
    } else if (this.isOpen) this.arrange();
  }

  show(s: AussieSnapshot, events: readonly AussieEvent[], pick?: number): void {
    window.clearTimeout(this.shutting);
    if (!this.isOpen) this.before = document.activeElement;
    this.isOpen = true;
    this.s = s;
    this.events = events;
    this.problem = '';
    const { side } = this.host;
    this.flip = s.attack[side] < 0;
    this.ours = this.host.board(side);
    this.theirs = this.host.board(side === 'home' ? 'away' : 'home');
    const pending = this.host.pending();
    this.picked = pick !== undefined ? [pick] : pending ? [...pending] : [];
    this.waiting = pick === undefined && pending !== null;
    this.build();
    this.root.hidden = false;
    this.root.removeAttribute('data-out');
    this.draw();
    // With nobody picked the first thing under a thumb is a magnet, not a button.
    this.root.focus({ preventScroll: true });
    this.changed();
  }
  close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.root.setAttribute('data-out', '');
    this.shutting = window.setTimeout(() => (this.root.hidden = true), matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 170);
    // First, or the button that opened it is still out of the way and will not take the focus.
    this.changed();
    if (this.before instanceof HTMLElement && this.before.isConnected) this.before.focus({ preventScroll: true });
  }
  /** One step back: put them back, then put it away. */
  escape(): void {
    if (this.picked.length && !this.waiting) this.pick([]);
    else this.close();
  }

  // ---- The board ----

  private at(spot: number): Point {
    const p = seatAt(spot, this.upright);
    const x = this.flip && !this.upright ? 100 - p.x : p.x;
    const y = this.flip && this.upright ? 100 - p.y : p.y;
    return { x: (x / 100) * this.size.w, y: (y / 100) * this.size.h };
  }
  private build(): void {
    const { side } = this.host;
    const them: Side = side === 'home' ? 'away' : 'home';
    const [us, foes] = [this.teams[side], this.teams[them]];
    wear(this.root, us.kit).style.setProperty('--foe', hex(foes.kit.main));
    const spots = SPOTS.map((s, i) => el('span', { class: 'ah-seat', attrs: { 'data-spot': String(i) } },
      el('i', { class: 'ah-k-name', text: s.short }), disc(foes.kit, foes.men[this.theirs[s.opponent]!]!.num, null, 'ah-disc-foe')));
    this.magnets = us.men.map((m, place) => {
      const tag = el('span');
      const node = el('button', { class: 'ah-mag', attrs: { type: 'button', 'data-who': String(place) } }, disc(us.kit, m.num, this.face(side, place)), el('span', { class: 'ah-mag-name', text: m.name }), tag);
      const mag = { place, node, badge: tag };
      this.drag(mag);
      return mag;
    });
    const way = el('span', { class: 'ah-k-way' }, el('span', { text: 'Our way' }), el('i', { html: ARROW }));
    way.toggleAttribute('data-flip', this.flip);
    this.green.replaceChildren(el('span', { class: 'ah-k-chalk', html: chalk(this.upright) }), way, this.swapLine, ...spots, ...this.magnets.map((m) => m.node));
    this.arrange();
    // The first time they are put down there is nothing to slide from.
    void this.green.offsetWidth;
  }

  /** Where every magnet and every rival is, with the two picked already across. */
  private arrange(): void {
    this.green.querySelectorAll<HTMLElement>('.ah-seat').forEach((n) => {
      const p = this.at(Number(n.dataset.spot));
      n.style.translate = `${Math.round(p.x)}px ${Math.round(p.y)}px`;
    });
    for (const m of this.magnets) {
      const p = this.at(this.seat(m.place));
      m.node.style.translate = `${Math.round(p.x)}px ${Math.round(p.y)}px`;
    }
    this.chalkSwap();
  }
  private seat(place: number): number {
    const [a, b] = this.picked;
    const at = this.ours.indexOf(place);
    if (a === undefined || b === undefined || this.waiting) return at;
    return place === a ? this.ours.indexOf(b) : place === b ? this.ours.indexOf(a) : at;
  }
  /** Two arrows between the spots that are changing hands. */
  private chalkSwap(): void {
    const [a, b] = this.picked;
    this.swapLine.replaceChildren();
    if (a === undefined || b === undefined) return;
    const [p, q] = [this.at(this.ours.indexOf(a)), this.at(this.ours.indexOf(b))];
    const d = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    const n = { x: -(q.y - p.y) / d, y: (q.x - p.x) / d };
    const bend = Math.min(34, d * 0.18);
    const gap = Math.min(d * 0.3, 48);
    const line = (from: Point, to: Point, k: number): string => {
      const u = { x: (to.x - from.x) / d, y: (to.y - from.y) / d };
      const s = { x: from.x + u.x * gap + n.x * k * 0.5, y: from.y + u.y * gap + n.y * k * 0.5 };
      const e = { x: to.x - u.x * gap + n.x * k * 0.5, y: to.y - u.y * gap + n.y * k * 0.5 };
      const c = { x: (from.x + to.x) / 2 + n.x * k * 1.6, y: (from.y + to.y) / 2 + n.y * k * 1.6 };
      const way = Math.atan2(e.y - c.y, e.x - c.x);
      const barb = (t: number): string => `${(e.x - Math.cos(way + t) * 9).toFixed(1)} ${(e.y - Math.sin(way + t) * 9).toFixed(1)}`;
      return `<path pathLength="1" d="M${s.x.toFixed(1)} ${s.y.toFixed(1)}Q${c.x.toFixed(1)} ${c.y.toFixed(1)} ${e.x.toFixed(1)} ${e.y.toFixed(1)}"/><path class="ah-k-barb" d="M${barb(0.5)}L${e.x.toFixed(1)} ${e.y.toFixed(1)}L${barb(-0.5)}"/>`;
    };
    this.swapLine.innerHTML = `<svg viewBox="0 0 ${this.size.w} ${this.size.h}" aria-hidden="true">${line(p, q, bend)}${line(q, p, -bend)}</svg>`;
  }

  /** Dress the magnets for what is picked, and write the slate. */
  private draw(): void {
    const us = this.teams[this.host.side];
    const one = this.picked.length === 1 ? this.picked[0]! : null;
    this.others = one === null ? [] : candidates(this.host, one);
    const best = new Set(Object.values(trades(this.others)).map((c) => c?.place));
    this.root.dataset.picked = String(this.picked.length);
    for (const m of this.magnets) {
      const on = this.picked.includes(m.place);
      const spot = SPOTS[this.ours.indexOf(m.place)]!;
      const foe = this.teams[this.host.side === 'home' ? 'away' : 'home'].men[this.theirs[spot.opponent]!]!;
      const c = this.others.find((x) => x.place === m.place);
      m.node.setAttribute('aria-pressed', String(on));
      m.node.toggleAttribute('data-best', best.has(m.place));
      m.badge.replaceChildren(...(c ? [badge(c.net)] : []));
      const net = c && `. ${c.net.yours === null ? 'Your end the same' : `Your end ${signed(c.net.yours)}`}, ${c.net.theirs === null ? 'their end the same' : `their end ${signed(c.net.theirs)}`}`;
      m.node.setAttribute('aria-label', `${us.men[m.place]!.name}, ${low(spot.name)}, on ${foe.name}${net ?? ''}`);
    }
    this.arrange();
    this.write(this.picked);
  }

  private pick(next: number[]): void {
    this.picked = next;
    this.waiting = false;
    this.problem = '';
    this.draw();
  }
  private tap(place: number): void {
    if (this.waiting || this.picked.length === 2) this.pick(this.picked.includes(place) && !this.waiting ? [] : [place]);
    else this.pick(this.picked.includes(place) ? [] : [...this.picked, place]);
  }

  /** A press that hardly moves is a tap; one let go over another magnet is both picks at once, and the slate reads it out on the way there. */
  private drag(m: Magnet): void {
    const b = m.node;
    let from: { x: number; y: number; id: number; at: Point } | null = null;
    let moved = false;
    let over: number | null = null;
    const nearest = (p: Point): number | null => {
      let best: number | null = null;
      let d = CATCH;
      for (const x of this.magnets) {
        if (x.place === m.place) continue;
        const q = this.at(this.ours.indexOf(x.place));
        const n = Math.hypot(q.x - p.x, q.y - p.y);
        if (n < d) [best, d] = [x.place, n];
      }
      return best;
    };
    const drop = (): void => {
      b.removeAttribute('data-held');
      for (const x of this.magnets) x.node.removeAttribute('data-over');
      from = null;
      over = null;
    };
    b.addEventListener('pointerdown', (e) => {
      if (!e.isPrimary || e.button > 0) return;
      from = { x: e.clientX, y: e.clientY, id: e.pointerId, at: this.at(this.seat(m.place)) };
      moved = false;
      b.setPointerCapture(e.pointerId);
    });
    b.addEventListener('pointermove', (e) => {
      if (!from || e.pointerId !== from.id) return;
      const [dx, dy] = [e.clientX - from.x, e.clientY - from.y];
      if (!moved) {
        if (Math.hypot(dx, dy) < DRAG_FROM) return;
        moved = true;
        // He comes off the board from wherever he is, and that is the one being thought about now.
        if (this.picked.length !== 1 || this.picked[0] !== m.place) this.pick([m.place]);
        b.setAttribute('data-held', '');
      }
      const p = { x: Math.max(0, Math.min(this.size.w, from.at.x + dx)), y: Math.max(0, Math.min(this.size.h, from.at.y + dy)) };
      b.style.translate = `${p.x}px ${p.y}px`;
      const on = nearest(p);
      if (on === over) return;
      over = on;
      for (const x of this.magnets) x.node.toggleAttribute('data-over', x.place === on);
      this.write(on === null ? this.picked : [m.place, on]);
    });
    b.addEventListener('pointerup', (e) => {
      if (!from || e.pointerId !== from.id) return;
      const on = over;
      const was = moved;
      drop();
      if (was) this.pick(on === null ? [m.place] : [m.place, on]);
    });
    const lost = (): void => {
      if (!from) return;
      const was = moved;
      drop();
      if (was) this.draw();
    };
    b.addEventListener('pointercancel', lost);
    b.addEventListener('lostpointercapture', lost);
    // Taps and the keyboard both arrive as a click; the one that ends a drag is not a tap.
    b.addEventListener('click', () => {
      if (moved) moved = false;
      else this.tap(m.place);
    });
  }

  // ---- The slate ----

  private write(picked: readonly number[]): void {
    const [a, b] = picked;
    const [head, body, foot] = a === undefined ? this.nobody() : b === undefined ? this.oneMan(a) : this.twoMen(a, b);
    this.slate.replaceChildren(
      el('div', { class: 'ah-s-head' }, ...head, el('button', { class: 'ah-x', text: '×', attrs: { type: 'button', 'aria-label': 'Close the board' }, onClick: () => this.close() })),
      el('div', { class: 'ah-s-body', attrs: { 'aria-live': 'polite' } }, ...body),
      ...(foot.length ? [el('div', { class: 'ah-s-foot' }, ...foot)] : []));
  }
  private button(text: string, main: boolean, go: () => void): HTMLButtonElement {
    return el('button', { class: `ah-btn${main ? ' ah-main' : ''}`, text, attrs: { type: 'button' }, onClick: go });
  }

  private nobody(): [HTMLElement[], HTMLElement[], HTMLElement[]] {
    const rows = worstOf(matchUps(this.host), 2);
    const row = (m: (typeof rows)[number]): HTMLElement =>
      el('button', { class: 'ah-s-row', attrs: { type: 'button', 'data-tone': m.forwardIsOurs ? 'ours' : 'theirs', 'aria-label': `${m.forward} on ${m.defender}, marks a long one ${m.chance}%. Pick up ${this.teams[this.host.side].men[m.place]!.name}` }, onClick: () => this.pick([m.place]) },
        el('span', {}, el('b', { text: m.forward }), ` on ${m.defender}`), el('b', { class: 'ah-s-n', text: `${m.chance}%` }));
    return [
      [el('h2', {}, 'Magnet board', el('small', { text: 'Tap two men, or drag one' }))],
      [el('h3', { text: 'Their best chances of a mark' }), ...rows.filter((m) => !m.forwardIsOurs).map(row),
        el('h3', { text: 'Your worst' }), ...rows.filter((m) => m.forwardIsOurs).map(row),
        el('p', { class: 'ah-s-small', text: 'His chance of marking a long one' })],
      [],
    ];
  }

  private oneMan(place: number): [HTMLElement[], HTMLElement[], HTMLElement[]] {
    const { side } = this.host;
    const f = this.teams[side].men[place]!;
    const spot = SPOTS[this.ours.indexOf(place)]!;
    const foe = this.teams[side === 'home' ? 'away' : 'home'].men[this.theirs[spot.opponent]!]!;
    const r = ratingsAt(f, spot.position);
    const best = trades(this.others);
    // What the score is crying out for first.
    const first: Want = this.s ? wantOf(this.s, side) : 'goals';
    const offers = ([first, first === 'goals' ? 'shut' : 'goals'] as const).flatMap((want) => {
      const c = best[want];
      return c ? [el('h3', { text: want === 'goals' ? 'If you need goals' : 'To shut them out' }), el('button', { class: 'ah-s-row', attrs: { type: 'button' }, onClick: () => this.pick([place, c.place]) }, el('span', {}, 'Swap ', el('b', { text: this.teams[side].men[c.place]!.name }), `, ${low(SPOTS[this.ours.indexOf(c.place)]!.name)}`), badge(c.net))] : [];
    });
    const day = daySentence(dayOf(this.events, idOf(this.teams, side, place), this.s?.tick ?? 0), 3);
    return [
      [disc(this.teams[side].kit, f.num, this.face(side, place)), el('h2', {}, f.name, el('small', { text: `${spot.name}, ${f.cm} cm` }))],
      [el('p', { class: 'ah-s-facts' }, 'On ', el('b', { text: foe.name }), `, ${foe.cm} cm. In the air `, el('b', { text: String(Math.round(r.aerial)) }), ', on the ground ', el('b', { text: String(Math.round(r.ground)) }), '.', ...(day ? [el('span', { class: 'ah-s-day', text: ` ${day}` })] : [])),
        ...(offers.length ? offers : [el('p', { class: 'ah-s-how', text: 'He is where he does most good. Tap another man to see what it costs to be clever.' })]),
        el('p', { class: 'ah-s-key' }, el('i', { class: 'ah-g-ours' }, el('u')), 'your end', el('i', { class: 'ah-g-theirs' }, el('u')), 'their end', el('span', { text: 'Chance of a mark, up or down. It is always a trade.' }))],
      [],
    ];
  }

  private twoMen(a: number, b: number): [HTMLElement[], HTMLElement[], HTMLElement[]] {
    const p = this.host.preview(a, b);
    const v = judge(p);
    const end = (title: string, ours: boolean): HTMLElement => {
      const all = p.ends.filter((e) => e.forwardIsOurs === ours);
      return el('div', { class: `ah-end ${ours ? 'ah-g-ours' : 'ah-g-theirs'}` }, el('h3', {}, el('u'), title, ...(all.length ? [] : [el('span', { class: 'ah-e-same', text: 'Stays as it is.' })])), ...all.map(endRow));
    };
    const pending = this.host.pending();
    const names = (pair: readonly number[]): string => listed(pair.map((who) => this.teams[this.host.side].men[who]!.name));
    const other = pending && !pending.every((who) => who === a || who === b) ? pending : null;
    const when = this.s?.tick === 0 ? 'Before the first bounce' : this.s?.phase === 'dead' ? 'Before play starts again' : 'At the next stoppage';
    const foot = this.waiting
      ? [this.button('Call it off', false, () => { this.host.cancel(); this.changed(); this.pick([]); }), this.button('Leave it on', true, () => this.close())]
      : [this.button('Put them back', false, () => this.pick([])), this.button('Send it out', true, () => this.send(a, b))];
    return [
      [el('h2', {}, `${p.moves[0].name} and ${p.moves[1].name}`, el('small', { text: other ? `Instead of ${names(other)}` : when }))],
      [el('p', { class: 'ah-verdict', attrs: { 'data-tone': this.problem ? 'bad' : v.tone } }, ...(this.problem ? [this.problem] : [...(v.risk ? [el('b', { text: v.risk }), ' '] : []), v.text])),
        end('Your end', true), end('Their end', false),
        el('div', { class: 'ah-s-moves' }, el('i'), ...p.moves.map((m) => el('p', { class: 'ah-s-move', text: moveLine(m) })))],
      foot,
    ];
  }

  private send(a: number, b: number): void {
    const no = this.host.swap(a, b);
    if (no) {
      this.problem = no;
      return this.write(this.picked);
    }
    this.close();
  }
}

/** `Walsh on Grange` and `27% to 40%`, with the bar going from one to the other. */
function endRow(e: EndPreview): HTMLElement {
  const good = toneOf(e.after - e.before, e.forwardIsOurs);
  const bar = el('span', { class: 'ah-e-bar', attrs: { 'data-tone': good } }, el('i'), el('s'));
  bar.style.setProperty('--from', String(e.before / 60));
  bar.style.setProperty('--to', String(e.after / 60));
  return el('div', { class: 'ah-e-row' }, el('span', { class: 'ah-e-who' }, el('b', { text: e.forward }), ` on ${e.defender}`),
    el('span', { class: 'ah-e-pct', attrs: { 'data-tone': good } }, el('small', { text: e.before === e.after ? 'still ' : `${e.before}% to ` }), el('b', { text: `${e.after}%` })), bar);
}
/** What the new job asks of him, in one line. */
function moveLine(m: MovePreview): string {
  const h = m.opponent.heightEdge;
  const tall = h === 0 ? 'eye to eye' : h > 0 ? `${h} cm taller` : `${-h} cm shorter`;
  return `${m.name}: ${m.fit === 100 ? 'plays there' : m.fit >= FIT ? 'knows the job' : 'out of position'}, ${tall}.`;
}
