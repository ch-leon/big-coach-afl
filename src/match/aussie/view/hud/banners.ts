// src/match/aussie/view/hud/banners.ts — the lower third: the score after a goal and how it came about, two
// men trading places, and the breaks. It waits for the big word to finish. Read straight off the event log at
// the tick the picture has reached, so a pause, a seek and a replay all show the same one.
import { el } from '../../../../ui/dom';
import { otherSide, saidMetres, type Side } from '../../ground';
import { points, type AussieEvent, type Line } from '../../snapshot';
import type { AussieLayout } from '../layout';
import { hex, nameOf, oneOf, scoreLong, ticksIn, wear, type Teams } from './host';
import { moveTitle, movesOf } from './tally';

/** Seconds at ×1: how long after a goal it goes up, and how long it stays. */
const AFTER_S = 2;
const HOLD_S = 3.4;
const LONGEST_S = AFTER_S + HOLD_S;
/** Letters in the two names together that still fit. */
const NAMES_FIT = 22;

export interface Banner { side: Side | null; title: string; line: string; tick: number }

const BREAK = ['Oranges, water, and a word from the coach', 'Somebody has lost a boot. Somebody always has', 'The kids are on for a kick. Best skills all day'] as const;

/** `Coolibah Flat 5.3 (33), Mallee Towers 4.4 (28)`, whoever is in front first. */
export function scoreLine(score: Readonly<Record<Side, Line>>, teams: Teams, long = false): string {
  const lead: Side = points(score.away) > points(score.home) ? 'away' : 'home';
  const trail = otherSide(lead);
  const name = (k: Side): string => (long || teams.home.name.length + teams.away.name.length <= NAMES_FIT ? teams[k].name : teams[k].short);
  return `${name(lead)}\u00a0${scoreLong(score[lead])}, ${name(trail)}\u00a0${scoreLong(score[trail])}`;
}

/** How a goal was kicked and who set it up. */
function goalLine(events: readonly AussieEvent[], i: number, teams: Teams): string {
  const e = events[i]!;
  let shot: AussieEvent | null = null;
  let from: AussieEvent | null = null;
  for (let j = i - 1; j >= 0 && events[j]!.kind !== 'passage'; j--) {
    const x = events[j]!;
    if (!shot && x.kind === 'shot') shot = x;
    // Whoever put it in his hands, if it was one of his own and nobody else had it in between.
    else if (shot && (x.kind === 'kick' || x.kind === 'handball') && x.side === e.side && x.other === e.man) {
      from = x;
      break;
    } else if (shot && x.side !== e.side && (x.kind === 'gather' || x.kind === 'mark')) break;
  }
  const m = saidMetres(shot?.metres ?? 0);
  const how = shot?.how === 'set' ? `set shot from ${m}` : shot?.how === 'snap' ? `a snap from ${m}` : `on the run from ${m}`;
  return `${nameOf(teams, e.man)}, ${how}${from ? `. ${nameOf(teams, from.man)} found him` : ''}`;
}

export function bannerAt(events: readonly AussieEvent[], time: number, teams: Teams, speed = 1): Banner | null {
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i]!;
    if (e.tick > time) continue;
    if (e.tick <= time - ticksIn(LONGEST_S, speed)) return null;
    const age = time - e.tick;
    const up = (side: Side | null, title: string, line: string, wait = 0): Banner | null =>
      age >= ticksIn(wait, speed) && age < ticksIn(wait + HOLD_S, speed) ? { side, title, line, tick: e.tick } : null;
    let b: Banner | null = null;
    if (e.kind === 'goal' && e.score && e.side) b = up(e.side, scoreLine(e.score, teams), e.man === null ? 'Off a hand and through' : goalLine(events, i, teams), AFTER_S);
    else if (e.kind === 'swap' && e.side) {
      const [m] = movesOf([e], teams, e.side);
      if (m) b = up(e.side, moveTitle(m), 'New men to mind at both ends', 0.4);
    } else if (e.kind === 'quarter-end' && e.score) b = up(null, scoreLine(e.score, teams), oneOf(BREAK, e.tick), AFTER_S);
    if (b) return b;
  }
  return null;
}

export class BannerStrip {
  private readonly title = el('div', { class: 'ah-n-title' });
  private readonly line = el('div', { class: 'ah-n-line' });
  private readonly root = el('div', { class: 'ah-banner' }, this.title, this.line);
  private last = '';

  constructor(parent: HTMLElement, private readonly teams: Teams) {
    this.root.hidden = true;
    parent.append(this.root);
  }
  relayout(l: AussieLayout): void {
    // Along the foot, between the calls and the board's button; upright there is no between, so over the lot.
    const left = l.calls.x + l.calls.w + 8;
    const up = l.orientation === 'portrait';
    this.root.style.left = `${up ? l.map.x : left}px`;
    this.root.style.bottom = `${l.vp.h - (up ? l.calls.y - 8 : l.calls.y + l.calls.h)}px`;
    this.root.style.maxWidth = `${up ? l.clear.w - 16 : l.boardButton.x - 8 - left}px`;
  }
  /** `busy`: there is something else over the foot of the ground. */
  sync(events: readonly AussieEvent[], time: number, speed: number, busy: boolean): void {
    const b = busy ? null : bannerAt(events, time, this.teams, speed);
    const key = b ? `${b.tick}:${b.title}` : '';
    if (key === this.last) return;
    this.last = key;
    this.root.hidden = !b;
    if (!b) return;
    this.title.textContent = b.title;
    this.line.textContent = b.line;
    if (b.side) wear(this.root, this.teams[b.side].kit);
    else {
      this.root.style.setProperty('--main', hex(0xff6b1a));
      this.root.style.setProperty('--trim', hex(0xffffff));
    }
  }
}
