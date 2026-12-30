// src/match/aussie/view/hud/summary.ts — full time: the score, what the paper will say, the best on ground,
// what each side did to get it, and every move and call you made with what came of it at both ends. All of it is
// read off the event log, so a line about a man is only ever what the log says he did.
import { el } from '../../../../ui/dom';
import { otherSide, type Side } from '../../ground';
import { points, type AussieEvent, type AussieSnapshot } from '../../snapshot';
import type { AussieLayout } from '../layout';
import { isOver, nameOf, scoreLong, sheetOf, shirt, sideOf, SIDES, wear, type Teams } from './host';
import { askedOf, askedReceipt } from './callTally';
import { daysOf, daySentence, endedAt, movesOf, receiptFor, teamDays, worth, type Receipt, type TeamDay } from './tally';

/** CSS px: past this there is only air at the foot of it. */
const MOST_H = 400;

export interface Report { head: string; lines: readonly string[] }
export interface SummaryAction { label: string; press(): void }

export interface SummaryModel {
  kicker: string;
  /** Whoever won first; home when nobody did. */
  sides: [Side, Side];
  winner: Side | null;
  best: { id: number; side: Side; num: number; name: string; line: string }[];
  /** Label, home, away, and which of the two had the better of it. */
  rows: { label: string; home: string; away: string; more: Side | null }[];
  moves: (Receipt & { over: boolean })[];
}
export function summaryModel(s: AussieSnapshot, events: readonly AussieEvent[], teams: Teams, mine: Side | null): SummaryModel {
  const [h, a] = [points(s.score.home), points(s.score.away)];
  const winner: Side | null = h === a ? null : h > a ? 'home' : 'away';
  const t = teamDays(events);
  const row = (label: string, f: (d: TeamDay) => number, text: (d: TeamDay) => string = (d) => String(f(d))) => {
    const [x, y] = [f(t.home), f(t.away)];
    return { label, home: text(t.home), away: text(t.away), more: x === y ? null : x > y ? ('home' as const) : ('away' as const) };
  };
  const best = daysOf(events, teams).filter((d) => worth(d) > 0).sort((x, y) => worth(y) - worth(x) || x.id - y.id).slice(0, 3)
    .map((d) => ({ id: d.id, side: sideOf(teams, d.id), num: sheetOf(teams, d.id)!.num, name: nameOf(teams, d.id), line: daySentence(d) }));
  const all = mine === null ? [] : movesOf(events, teams, mine);
  return {
    kicker: winner === null ? 'Full time, all square' : 'Full time', sides: [winner ?? 'home', otherSide(winner ?? 'home')], winner, best,
    rows: [
      row('Shots', (d) => d.shots), row('Inside 50s', (d) => d.inside), row('Marks inside 50', (d) => d.marksInside), row('Marks', (d) => d.marks),
      row('Contested marks', (d) => d.contested), row('Intercepts', (d) => d.intercepts), row('First hands', (d) => d.firstHands), row('Tackles', (d) => d.tackles), row('Disposals', (d) => d.disposals),
    ],
    moves: [
      ...all.map((m) => ({ at: m.tick, ...receiptFor(m, events, teams, Math.min(endedAt(m, all), s.tick)), over: endedAt(m, all) <= s.tick })),
      ...(mine === null ? [] : askedOf(events, mine)).map((a) => ({ at: a.from, ...askedReceipt(a, events, teams, s.tick), over: false })),
    ].sort((a, b) => a.at - b.at).map(({ at: _, ...m }) => m),
  };
}

const PAGES = ['The match', 'The paper', 'Numbers'] as const;

export class SummaryCard {
  private readonly body = el('div', { class: 'ah-f-body', attrs: { role: 'tabpanel' } });
  private readonly kicker = el('span', { class: 'ah-kicker' });
  private readonly title = el('h2');
  private readonly tabs: HTMLButtonElement[];
  private pages: HTMLElement[][] = PAGES.map(() => []);
  private readonly root: HTMLElement;
  private up = false;
  private closed = false;
  /** The siren has gone; and he has asked for the card since. */
  private over = false;
  private asked = false;

  /** `report`: what the paper says, if anybody is writing one. */
  constructor(parent: HTMLElement, private readonly teams: Teams, private readonly mine: Side | null, actions: readonly SummaryAction[], private readonly report?: (events: readonly AussieEvent[], s: AussieSnapshot) => Report) {
    this.tabs = PAGES.map((text, i) => el('button', { class: 'ah-f-tab', text, attrs: { type: 'button', role: 'tab' }, onClick: () => this.turn(i) }));
    this.root = el('div', { class: 'ah-final', attrs: { role: 'dialog', 'aria-label': 'Full time', tabindex: '-1' } },
      el('div', { class: 'ah-f-head' }, el('div', { class: 'ah-f-title' }, this.kicker, this.title),
        ...actions.map((a, i) => el('button', { class: `ah-btn${i === 0 ? ' ah-main' : ''}`, text: a.label, attrs: { type: 'button' }, onClick: () => a.press() })),
        el('button', { class: 'ah-btn', text: 'See the ground', attrs: { type: 'button' }, onClick: () => this.close() })),
      el('div', { class: 'ah-f-book' }, el('div', { class: 'ah-f-tabs', attrs: { role: 'tablist' } }, ...this.tabs), this.body));
    this.body.addEventListener('scroll', () => this.below(), { passive: true });
    this.root.hidden = true;
    parent.append(this.root);
  }
  relayout(l: AussieLayout): void {
    const s = this.root.style;
    s.top = `${l.clear.y + 5}px`;
    s.left = `${l.clear.x + 8}px`;
    s.right = `${l.vp.w - l.clear.x - l.clear.w + 8}px`;
    s.height = `${Math.min(l.clear.h - 11, MOST_H)}px`;
    if (this.up) this.below();
  }
  get open(): boolean {
    return this.up;
  }
  /** Over, and put away by hand. */
  get away(): boolean {
    return this.closed;
  }
  /** The siren has gone and the card has not come yet. */
  get coming(): boolean {
    return this.over && !this.up && !this.closed;
  }

  /** The siren is left to be heard, and the winners to be seen, before there is any reading to do: it comes when they have finished out there. Winding back puts it away. */
  sync(s: AussieSnapshot, events: readonly AussieEvent[]): void {
    this.over = isOver(s);
    if (!this.over) this.closed = this.asked = false;
    const show = this.over && !this.closed && (this.asked || s.finished);
    if (show === this.up) return;
    this.up = show;
    this.root.hidden = !show;
    if (!show) return;
    this.draw(summaryModel(s, events, this.teams, this.mine), s, this.report?.(events, s));
    this.root.focus({ preventScroll: true });
  }
  /** Bring it up now: again, or without waiting. */
  reopen(): void {
    this.closed = false;
    this.asked = true;
  }
  close(): void {
    this.closed = true;
    this.up = false;
    this.root.hidden = true;
  }

  private draw(m: SummaryModel, s: AussieSnapshot, report?: Report): void {
    this.kicker.textContent = m.kicker;
    this.title.replaceChildren(...m.sides.map((k) => {
      const side = wear(el('span', { class: 'ah-f-side' }, el('i', { class: 'ah-swatch' }), `${this.teams[k].name} `, el('b', { text: scoreLong(s.score[k]) })), this.teams[k].kit);
      side.toggleAttribute('data-won', m.winner === k);
      return side;
    }));
    const col = (title: string, ...of: HTMLElement[]): HTMLElement => el('section', {}, el('h3', { text: title }), ...of);
    const best = m.best.map((b) => el('p', { class: 'ah-f-man' }, shirt(this.teams[b.side].kit, b.num), el('span', {}, el('strong', { text: b.name }), ` ${b.line}`)));
    const moves = m.moves.map((r) => el('p', { class: 'ah-f-move' }, el('strong', { text: r.over ? `${r.title}, for a while` : r.title }), el('span', {}, el('b', { text: 'Your end' }), r.yours), el('span', {}, el('b', { text: 'Their end' }), r.theirs)));
    const table = (rows: SummaryModel['rows']): HTMLElement => el('table', { class: 'ah-f-numbers' },
      el('tr', {}, ...SIDES.flatMap((k, i) => [...(i ? [el('td')] : []), el('th', { attrs: { scope: 'col' } }, wear(el('i', { class: 'ah-swatch' }), this.teams[k].kit), this.teams[k].short)])),
      ...rows.map((r) => el('tr', {}, el('td', { text: r.home, attrs: r.more === 'home' ? { 'data-more': '' } : {} }), el('th', { text: r.label, attrs: { scope: 'row' } }), el('td', { text: r.away, attrs: r.more === 'away' ? { 'data-more': '' } : {} }))));
    const half = Math.ceil(m.rows.length / 2);
    this.pages = [
      [...(report ? [el('h4', { text: report.head })] : []),
        ...(this.mine === null ? [] : [col('Your moves and calls', ...(moves.length ? moves : [el('p', { class: 'ah-f-move', text: 'None. You picked them and got out of their way.' })]))]),
        ...(best.length ? [col('Best on ground', ...best)] : [])],
      report ? [el('div', { class: 'ah-f-report' }, el('strong', { text: report.head }), ...report.lines.map((text) => el('p', { text })))] : [],
      [table(m.rows.slice(0, half)), table(m.rows.slice(half))],
    ];
    this.tabs.forEach((t, i) => (t.hidden = !this.pages[i]!.length));
    this.turn(0);
  }
  private turn(to: number): void {
    this.tabs.forEach((t, i) => t.setAttribute('aria-selected', String(i === to)));
    this.body.dataset.page = String(to);
    this.body.setAttribute('aria-label', PAGES[to]!);
    this.body.replaceChildren(...this.pages[to]!);
    this.body.scrollTop = 0;
    this.below();
  }
  /** Is there more of it under the fold? The foot of it fades to say so. */
  private below(): void {
    this.body.toggleAttribute('data-more', this.body.scrollTop + this.body.clientHeight < this.body.scrollHeight - 6);
  }
}
