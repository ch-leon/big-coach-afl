// src/match/aussie/view/hud/scoreboard.ts — the strip along the top, as the telly does it: both clubs in
// their colours, goals and behinds and what they add up to, a ball by whoever has it with chevrons the way
// they are kicking, how long to the siren (and which quarter, when there is more than one), and a chip that
// says what is going on for anybody who has just looked up. The words are a pure model of the snapshot.
import { TICK_S } from '../../../core/engine';
import { dist } from '../../../core/vec';
import { el } from '../../../../ui/dom';
import { ARC, CENTRE, LENGTH, saidMetres, type Side } from '../../ground';
import { ballPlace, points, type AussieSnapshot } from '../../snapshot';
import type { AussieLayout } from '../layout';
import { isOver, put, scoreText, setText, SIDES, wear, type Teams } from './host';

/** The last seconds of a quarter show tenths. */
const TENTHS_S = 10;
/** The clock goes hot. */
const LATE_S = 60;
/** Metres off the middle of the ground that count as a wing. */
const WING = 20;
/** A chip stays this long before a small change of scene moves it on. */
const CHIP_S = 1.2;

const BALL = '<svg viewBox="0 0 20 12"><path d="M1 6C5-.8 15-.8 19 6 15 12.8 5 12.8 1 6Z" fill="#c8321f" stroke="#fff" stroke-width="1.4"/><path d="M6.5 6h7M8.6 4.5v3M11.4 4.5v3" stroke="#fff" stroke-width="1.1"/></svg>';
const WAY = '<svg viewBox="0 0 17 12"><path d="M1.5 1.5 6 6l-4.5 4.5M7 1.5 11.5 6 7 10.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

export interface BoardSide { name: string; short: string; line: string; total: string; ball: boolean; /** Kicking to the right of the screen. */ right: boolean }
export interface BoardModel {
  home: BoardSide;
  away: BoardSide;
  /** `Q2` and `1:24`; the clock alone in a match of one quarter; `Siren` or `Full time` and no clock. */
  period: string;
  time: string;
  chip: Chip;
}
export interface Chip { text: string; small: string; /** One to stand up for. */ big: boolean; /** Where the ball is, no more: it can wait for a better moment to change. */ mild: boolean }

/** `1:23`, and `8.4` in the last ten seconds. */
export function clockText(s: number): string {
  if (s > 0 && s < TENTHS_S) return s.toFixed(1);
  const whole = Math.ceil(s - 1e-9);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}
export function breakName(quarter: number, quarters: number): string {
  if (quarter >= quarters) return 'Full time';
  if (quarter * 2 === quarters) return 'Half time';
  return quarter === 1 ? 'Quarter time' : 'Three-quarter time';
}

/** What is going on. `mine`: whose 50 is `our 50`; null for nobody's, and the letters are used. */
export function chipFor(s: AussieSnapshot, teams: Teams, mine: Side | null): Chip {
  const chip = (text: string, small = '', o: { big?: boolean; mild?: boolean } = {}): Chip => ({ text, small, big: !!o.big, mild: !!o.mild });
  if (isOver(s)) return chip('');
  const goalX = (side: Side): number => (s.attack[side] > 0 ? LENGTH : 0);
  if (s.shot) return chip('Set shot', `${saidMetres(s.shot.metres)} m`, { big: true });
  switch (s.phase) {
    case 'set-up': case 'bounce': return chip('Centre bounce');
    case 'throw-in': return chip('Throw-in');
    case 'ball-up': return chip('Ball-up');
    case 'kick-in': return chip('Kick-in');
    case 'free': return chip('Free kick');
    case 'interval': return chip('Have an orange');
    case 'dead':
      switch (s.reason) {
        case 'goal': return chip('Goal', '', { big: true });
        case 'behind': return chip('Behind');
        case 'out': return chip(s.restart?.kind === 'free' ? 'Out on the full' : 'Out of bounds');
        default: return chip('');
      }
    default: break;
  }
  const b = s.ball;
  if (b.kind === 'air' && b.what === 'shot' && b.side) return chip('Shot at goal', `${saidMetres(dist(b.from, { x: goalX(b.side), y: CENTRE.y }))} m`, { big: true });
  const { at } = ballPlace(b, s.tick, s.men);
  for (const side of SIDES) {
    if (dist(at, { x: goalX(side), y: CENTRE.y }) > ARC) continue;
    return chip(mine === null ? `In the ${teams[side].short} 50` : side === mine ? 'In our 50' : 'In their 50', '', { mild: true });
  }
  return chip(Math.abs(at.y - CENTRE.y) > WING ? 'On the wing' : 'In the middle', '', { mild: true });
}

export function boardModel(s: AussieSnapshot, teams: Teams, mine: Side | null): BoardModel {
  const over = isOver(s);
  // A ball in the air is still theirs who kicked it; one on the grass is anybody's.
  const loose = s.ball.kind === 'loose' || (s.ball.kind === 'air' && (s.ball.what === 'spill' || s.ball.what === 'bounce'));
  const having: Side | null = over || s.phase === 'dead' || s.phase === 'set-up' || loose ? null : s.possession;
  const side = (k: Side): BoardSide => ({ name: teams[k].name, short: teams[k].short, line: scoreText(s.score[k]), total: String(points(s.score[k])), ball: having === k, right: s.attack[k] > 0 });
  const c = s.clock;
  const [period, time] = over ? ['Full time', '']
    : !c ? ['', '']
    : s.phase === 'interval' ? [breakName(c.quarter, c.quarters), '']
    // It has gone, and somebody still has his kick.
    : c.left <= 0 ? ['Siren', '']
    : [c.quarters > 1 ? `Q${c.quarter}` : '', clockText(c.left)];
  return { home: side('home'), away: side('away'), period, time, chip: chipFor(s, teams, mine) };
}

interface Part { root: HTMLElement; line: HTMLElement; total: HTMLElement }

export class Scoreboard {
  private readonly parts: Record<Side, Part>;
  private readonly period = el('span', { class: 'ah-b-period' });
  private readonly time = el('span', { class: 'ah-b-time' });
  private readonly text = el('b');
  private readonly small = el('span');
  private readonly chip = el('span', { class: 'ah-b-chip' }, this.text, this.small);
  private readonly row: HTMLElement;
  private readonly root: HTMLElement;
  private last = '';
  private up: { chip: Chip; tick: number } | null = null;

  constructor(parent: HTMLElement, private readonly teams: Teams, private readonly mine: Side | null) {
    this.parts = { home: this.part('home'), away: this.part('away') };
    this.row = el('div', { class: 'ah-b-row' }, this.parts.home.root, el('span', { class: 'ah-b-clock' }, this.period, this.time), this.parts.away.root, this.chip);
    this.root = el('div', { class: 'ah-board', attrs: { role: 'group' } }, this.row);
    parent.append(this.root);
  }

  private part(k: Side): Part {
    const t = this.teams[k];
    const line = el('span', { class: 'ah-b-line' });
    const total = el('span', { class: 'ah-b-total' });
    const root = wear(el('span', { class: `ah-b-team ah-b-${k}` },
      el('span', { class: 'ah-b-name' }, el('span', { class: 'ah-b-long', text: t.name }), el('span', { class: 'ah-b-short', text: t.short })),
      el('i', { class: 'ah-b-has', attrs: { 'aria-hidden': 'true' } }, el('i', { class: 'ah-b-ball', html: BALL }), el('i', { class: 'ah-b-way', html: WAY })), line, total), t.kit);
    return { root, line, total };
  }

  relayout(l: AussieLayout): void {
    // The ink runs under the notch; the words do not.
    put(this.root, { x: 0, y: 0, w: l.vp.w, h: l.board.y + l.board.h });
    put(this.row, l.board);
    this.fitNames();
    // The first time, the lettering may not have turned up yet.
    void document.fonts?.ready.then(() => this.fitNames());
  }
  /** The whole name if it goes in, closed up if it nearly does, and three letters if it will not. */
  private fitNames(): void {
    for (const k of SIDES) {
      const { root } = this.parts[k];
      const name = root.querySelector('.ah-b-name')!;
      const over = (): boolean => name.scrollWidth > name.clientWidth;
      root.removeAttribute('data-long');
      root.removeAttribute('data-tight');
      root.toggleAttribute('data-tight', over());
      root.toggleAttribute('data-long', over());
    }
  }

  sync(s: AussieSnapshot): void {
    const m = boardModel(s, this.teams, this.mine);
    m.chip = this.steady(m.chip, s.tick);
    const key = JSON.stringify(m);
    if (key === this.last) return;
    this.last = key;
    for (const k of SIDES) {
      const p = this.parts[k];
      setText(p.line, m[k].line);
      if (p.total.textContent !== m[k].total) {
        // A new score lands with a thump, but not the first time the board is written.
        if (p.total.textContent) p.total.animate?.([{ transform: 'scale(1.5)' }, { transform: 'none' }], { duration: 360, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
        p.total.textContent = m[k].total;
      }
      p.root.toggleAttribute('data-ball', m[k].ball);
      p.root.toggleAttribute('data-left', !m[k].right);
    }
    setText(this.period, m.period);
    setText(this.time, m.time);
    // The last minute is a different game.
    this.root.toggleAttribute('data-late', !!s.clock && s.clock.quarter >= s.clock.quarters && s.clock.left <= LATE_S && !isOver(s));
    // Stopped, it says so: a goal is not eating anybody's time.
    this.root.toggleAttribute('data-stopped', !!s.clock && !s.clock.running);
    setText(this.text, m.chip.text);
    setText(this.small, m.chip.small);
    this.chip.toggleAttribute('data-big', m.chip.big);
    this.chip.toggleAttribute('data-empty', !m.chip.text);
    const having = SIDES.find((k) => m[k].ball);
    this.root.setAttribute('aria-label', `${m.home.name} ${m.home.line}, ${m.home.total}. ${m.away.name} ${m.away.line}, ${m.away.total}. ${[m.period, m.time].filter(Boolean).join(' ')}. ${[m.chip.text, m.chip.small].filter(Boolean).join(', ')}${having ? `. ${m[having].name} have it, kicking ${m[having].right ? 'right' : 'left'}` : ''}`);
  }

  /** The ball crosses an arc and back in a second; the chip does not have to. */
  private steady(next: Chip, tick: number): Chip {
    const was = this.up;
    const age = was ? tick - was.tick : 0;
    if (was && was.chip.text !== next.text && was.chip.mild && next.mild && age >= 0 && age < CHIP_S / TICK_S) return was.chip;
    if (!was || was.chip.text !== next.text || age < 0) this.up = { chip: next, tick };
    return next;
  }
}
