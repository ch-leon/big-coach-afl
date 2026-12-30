// src/match/aussie/view/hud/popups.ts — the words over the ground. A goal, a point and a big grab get the
// full treatment; a ball cut off, a goal saved and a mark taken in traffic near goal get a tag over the man;
// everything else is on the grass for anybody to see. Pure: the event log and the time the picture has
// reached, in; what is up, out. So a seek, a pause and a replay show the same words, and nothing is said
// before the picture gets there.
import { TICK_S } from '../../../core/engine';
import type { Vec } from '../../../core/vec';
import { el } from '../../../../ui/dom';
import { saidMetres, type Side } from '../../ground';
import { points, type AussieEvent, type Line, type ManView } from '../../snapshot';
import type { HudFrame } from '../contracts';
import { FIGURE_HALF, FIGURE_PX, type AussieLayout, type Rect } from '../layout';
import { LOOK } from '../shotSeat';
import { onPage, put, sheetOf, some, ticksIn, wear, type Teams } from './host';

export interface Popup {
  text: string;
  /** A second, smaller line: whose it was. */
  sub: string;
  /** slam: across the ground, the lot. word: the same, quieter. tag: small, over a man. */
  size: 'slam' | 'word' | 'tag';
  /** hot: good news for the coach (or for whoever did it, with nobody coaching). cold: not. */
  tone: 'hot' | 'cold';
  side: Side | null;
  man: number | null;
  at: Vec;
  /** How high up what it is about goes, metres: the words keep off it. */
  tall: number;
  /** The tick it goes up: a beat after it happened, so the eye gets there first. */
  tick: number;
  /** A goal: where he kicked it from. The picture is on its way to him. */
  star?: Vec;
  /** How long it stays, seconds at ×1. */
  hold: number;
  /** The tick it is gone by, however fast the match is going: a man is lining one up. */
  until?: number;
}

/** Ticks after a catch before anybody says so. */
const BEAT = 3;
const HOLD = { goal: 1.95, grab: 1.7, word: 1.3, tag: 1.4 } as const;
/** A tag waits its turn: seconds since the last of anything. */
const TAG_GAP_S = 15;
/** Metres: the goal posts, and a man with another on his shoulders. */
const POSTS = 6;
const LEAP = 3.6;

interface Before { kick: AussieEvent | null; shot: AussieEvent | null; /** The siren has gone already, and he had his kick. */ siren?: boolean }

/** What an event says, or null. `was`: the last kick and the last shot before it. */
export function popupFor(e: AussieEvent, was: Before, teams: Teams, mine: Side | null): Popup | null {
  const p = sheetOf(teams, e.man);
  const who = p ? `#${p.num} ${p.name}` : '';
  const tone = mine === null || e.side === mine ? 'hot' : 'cold';
  const up = (text: string, size: Popup['size'], hold: number, o: Partial<Popup> = {}): Popup =>
    ({ text, size, hold, tone, sub: '', side: e.side, man: e.man, at: e.at, tall: LEAP, tick: e.tick + BEAT, ...o });
  switch (e.kind) {
    case 'goal': {
      const s = was.shot && was.shot.man === e.man ? was.shot : null;
      const from = s?.metres ? saidMetres(s.metres) : 0;
      const how = !s ? '' : s.how === 'set' ? `, set shot from ${from}` : s.how === 'snap' ? `, snap from ${from}` : `, on the run from ${from}`;
      return up('Goal!', 'slam', HOLD.goal, { sub: who ? who + how : e.side ? teams[e.side].name : '', tall: POSTS, tick: e.tick + 1, ...(e.man !== null && { star: s?.at ?? e.at }) });
    }
    case 'behind': return up(e.post ? 'Hit the post!' : 'Behind', 'word', HOLD.word, { sub: who ? `${p!.name}, one point` : 'Rushed through', tall: POSTS, tick: e.tick + 1 });
    case 'mark': {
      const forward = was.kick?.inside50 === true && was.kick.side === e.side;
      if (e.grab) return up('Big grab!', 'slam', HOLD.grab, { sub: who });
      if (e.contested && e.intercept) return up('Cut off!', 'tag', HOLD.tag);
      return e.contested && forward ? up('Strong hands!', 'tag', HOLD.tag) : null;
    }
    case 'spoil': return was.kick?.inside50 && was.kick.side !== e.side ? up('Saved it!', 'tag', HOLD.tag) : null;
    case 'out': return e.full ? up('On the full', 'word', HOLD.word, { sub: p ? `${p.name} will want that back` : '', man: null, tall: 0, tick: e.tick + 1 }) : null;
    case 'time': return up('Siren!', 'slam', HOLD.grab, { side: null, tone: 'hot', man: null, sub: p ? `${p.name} still has his kick` : 'Not over yet', tall: p ? LEAP : 0, tick: e.tick });
    case 'quarter-end': return up('Siren!', 'slam', HOLD.goal, { side: null, tone: 'hot', man: null, sub: 'That is the quarter', tall: 0 });
    case 'end': return up(was.siren ? 'Full time!' : 'Siren!', 'slam', HOLD.goal, { side: null, tone: 'hot', man: null, sub: e.score ? wonBy(e.score, teams) : '', tall: 0, tick: e.tick });
    default: return null;
  }
}

/** `Mallee Towers by 11`. */
export function wonBy(score: Readonly<Record<Side, Line>>, teams: Teams): string {
  const by = points(score.home) - points(score.away);
  return by === 0 ? 'All square. Nobody gets the cake' : `${teams[by > 0 ? 'home' : 'away'].name} by ${some(Math.abs(by), 'point').toLowerCase()}`;
}

/** Every word in the log up to `time`, in order. A tag is dropped if something else was only just up, so there are never more than somebody can read. */
export function popupsIn(events: readonly AussieEvent[], time: number, teams: Teams, mine: Side | null = null): Popup[] {
  const out: Popup[] = [];
  const was: Before = { kick: null, shot: null };
  let last = -Infinity;
  for (const e of events) {
    if (e.tick > time) break;
    const p = popupFor(e, was, teams, mine);
    if (e.kind === 'kick') was.kick = e;
    else if (e.kind === 'shot') was.shot = e;
    else if (e.kind === 'mark' || e.kind === 'gather') was.kick = null;
    else if (e.kind === 'time') was.siren = true;
    // He has the glass to himself. What is still up about his own mark comes down while the picture is away at the goals.
    const up = out[out.length - 1];
    if (e.kind === 'set-shot' && up) up.until = e.tick + (up.man === e.man ? LOOK.from + LOOK.for : 0);
    if (!p || (p.size === 'tag' && p.tick - last < TAG_GAP_S / TICK_S)) continue;
    last = p.tick;
    out.push(p);
  }
  return out;
}

/** What is up at `time` (ticks, whole or part), one at a time: the last word is the one that counts, but a tag never knocks off a slam. */
export function popupAt(events: readonly AussieEvent[], time: number, teams: Teams, mine: Side | null = null, speed = 1): Popup | null {
  let up: Popup | null = null;
  for (const p of popupsIn(events, time, teams, mine)) {
    if (p.tick > time || Math.min(p.tick + ticksIn(p.hold, speed), p.until ?? Infinity) <= time) continue;
    if (!up || p.size !== 'tag' || up.size === 'tag') up = p;
  }
  return up;
}

/** CSS px. */
const TAG_ROOM = 70;
const GAP = 8;
const UPRIGHT_ROWS = 40;
/** World px over the top of his head that his hands and the ball go. */
const REACH = 17;
/** A man under a big word is as bad as this many square px of the thing it is about; and being off to one side as this many of him. */
const MAN_COSTS = 700;
const ASIDE = 260;
/** Air round whoever it is about, for his arms and the steps he takes, CSS px. */
const ROOM = 9;
/** After a goal the picture goes to whoever kicked it and has him here: how far down his boots are, as a share of what can be seen (camera.ts). */
const STAR_FEET = 0.7;
/** And how long before it goes, seconds: he is off and running all that time. */
const STAR_RUNS = 1.1;

/** He runs about: a word nearer than this to where he should be costs this much for each px nearer. */
const WIDE = 60;
const CLOSE = 45;

const apart = (a: Rect, b: Rect): number => Math.hypot(Math.max(0, b.x - a.x - a.w, a.x - b.x - b.w), Math.max(0, b.y - a.y - a.h, a.y - b.y - b.h));
const overlap = (a: Rect, b: Rect): number => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

/**
 * Where a big word goes, CSS px: under the caller's line or over the corners at the foot, in the middle for
 * choice, or to one side. `about`: what it must not lie on, all the places that will be while it is up. `men`: the rest of them.
 */
export function wordSpot(l: AussieLayout, size: { w: number; h: number }, about: readonly Rect[], men: readonly Rect[]): Rect {
  const { clear } = l;
  // Upright the caller's line hangs under the chip, and takes two rows when it has to.
  const high = l.ticker.y + l.ticker.h + GAP + (l.orientation === 'portrait' ? UPRIGHT_ROWS : 0);
  const foot = clear.y + clear.h - GAP - size.h;
  const middle = clear.x + (clear.w - size.w) / 2;
  const right = clear.x + clear.w - GAP - size.w;
  const at: [number, number][] = [
    [middle, high], [middle, foot],
    [clear.x + GAP, high], [Math.min(right, l.dock.x - GAP - size.w), high],
    [clear.x + GAP, l.map.y - GAP - size.h], [right, l.boardButton.y - GAP - size.h],
  ];
  const close = (r: Rect): number => Math.max(0, ...about.map((b) => WIDE - apart(r, b)));
  const cost = (r: Rect): number => about.reduce((n, b) => n + overlap(r, b) * 20, 0) + close(r) * CLOSE + MAN_COSTS * men.filter((m) => overlap(r, m) > 0).length + ASIDE * (Math.abs(r.x - middle) > 1 ? 1 : 0);
  return at.map(([x, y]): Rect => ({ x: Math.max(clear.x, x), y, w: size.w, h: size.h })).reduce((a, b) => (cost(b) < cost(a) ? b : a));
}
/** Air the picture leaves round the goals while they are what it is about, CSS px: to a side, over them, under them. */
const POSTS_IN = { side: 70, over: 130, under: 30 } as const;
/** Everywhere he will be, near enough, while the picture goes to the goals and then to him. `him`: his boots now; `next`: and in a second or so, at the rate he is going; `goals`: where it went through, CSS px. */
export function wayToStar(l: AussieLayout, him: Vec, next: Vec, goals: Vec): Rect[] {
  const c = l.clear;
  const inside = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v)) - v;
  const over = { x: next.x + inside(goals.x, c.x + POSTS_IN.side, c.x + c.w - POSTS_IN.side), y: next.y + inside(goals.y, c.y + POSTS_IN.over, c.y + c.h - POSTS_IN.under) };
  const to = { x: c.x + c.w / 2, y: c.y + c.h * STAR_FEET };
  const [w, h] = [2 * FIGURE_HALF * l.artPx + 2 * ROOM, FIGURE_PX * l.artPx + 2 * ROOM];
  const leg = (a: Vec, b: Vec): Rect[] => [0, 0.25, 0.5, 0.75, 1].map((t) => ({ x: a.x + (b.x - a.x) * t - w / 2, y: a.y + (b.y - a.y) * t - h + ROOM, w, h }));
  // Near a fence the picture has nowhere to go but up or down, so he comes in on the side he is.
  return [...leg(him, over), ...leg(over, to), ...leg(over, { x: over.x, y: to.y })];
}

/** Where he will be when the picture turns to him, metres. */
export const runsTo = (m: Pick<ManView, 'at' | 'heading' | 'speed'>): Vec => ({ x: m.at.x + m.heading.x * m.speed * STAR_RUNS, y: m.at.y + m.heading.y * m.speed * STAR_RUNS });

export class PopupLayer {
  private readonly strong = el('strong');
  private readonly sub = el('span', { class: 'ah-w-sub' });
  private readonly big = el('div', { class: 'ah-word' }, el('i', { class: 'ah-w-sash' }), this.strong, this.sub);
  private readonly tag = el('div', { class: 'ah-pop' });
  private key = '';
  private l: AussieLayout | null = null;

  constructor(parent: HTMLElement, private readonly teams: Teams, private readonly mine: Side | null) {
    this.big.hidden = this.tag.hidden = true;
    // For eyes only: the commentary says the same things to a screen reader.
    parent.append(el('div', { class: 'ah-words', attrs: { 'aria-hidden': 'true' } }, this.tag, this.big));
  }
  relayout(l: AussieLayout): void {
    this.l = l;
    this.key = '';
  }

  /** What is up now, for whatever has to keep out of the way of it. */
  sync(events: readonly AussieEvent[], f: HudFrame, speed: number, on: readonly ManView[]): Popup | null {
    const p = popupAt(events, f.time, this.teams, this.mine, speed);
    const key = p ? `${p.tick}:${p.text}` : '';
    if (key !== this.key) {
      this.key = key;
      this.big.hidden = !p || p.size === 'tag';
      this.tag.hidden = p?.size !== 'tag';
      if (p) this.write(p, f, speed, on);
    }
    if (p?.size === 'tag') {
      const at = p.man === null ? null : f.whereIs(p.man);
      this.tag.style.visibility = at ? '' : 'hidden';
      if (at && this.l) {
        const c = this.l.clear;
        const x = Math.max(c.x + TAG_ROOM, Math.min(c.x + c.w - TAG_ROOM, at.x));
        this.tag.style.translate = `${Math.round(x)}px ${Math.round(Math.max(this.l.ticker.y + this.l.ticker.h + 32, at.y - REACH * (f.layout.field.w / f.window.w)))}px`;
      }
    }
    return p;
  }

  private write(p: Popup, f: HudFrame, speed: number, on: readonly ManView[]): void {
    const node = p.size === 'tag' ? this.tag : this.big;
    node.dataset.tone = p.tone;
    node.dataset.size = p.size;
    wear(node, this.teams[p.side ?? 'home'].kit);
    // Landed on by a seek, it is already this far through arriving.
    node.style.setProperty('--age', `${-Math.round(((f.time - p.tick) * TICK_S * 1000) / Math.max(0.1, speed))}ms`);
    if (p.size === 'tag') {
      this.tag.textContent = p.text;
      return;
    }
    this.strong.textContent = p.text;
    this.sub.textContent = p.sub;
    this.sub.hidden = !p.sub;
    const l = this.l;
    if (!l) return;
    Object.assign(this.big.style, { left: '0', width: '', height: '' });
    const size = { w: Math.min(l.clear.w, Math.max(this.strong.offsetWidth, this.sub.offsetWidth) + 2 * GAP), h: this.big.offsetHeight };
    const k = l.artPx;
    const box = (x: number, y: number): Rect => ({ x: x - FIGURE_HALF * k, y, w: 2 * FIGURE_HALF * k, h: FIGURE_PX * k });
    const men = Array.from({ length: this.teams.home.men.length * 2 }, (_, id) => (id === p.man ? null : f.whereIs(id))).filter((m) => m !== null).map((m) => box(m.x, m.y));
    // A goal is about whoever kicked it, a point about the posts it went between, and a siren about nobody.
    const him = p.man === null ? null : f.whereIs(p.man);
    const at = onPage(f, p.at);
    const boots = him ? { x: him.x, y: him.y + FIGURE_PX * k } : onPage(f, p.star ?? p.at);
    const m = p.man === null ? undefined : on[p.man];
    const [now, soon] = m ? [onPage(f, m.at), onPage(f, runsTo(m))] : [boots, boots];
    const about = p.star ? wayToStar(l, boots, { x: boots.x + soon.x - now.x, y: boots.y + soon.y - now.y }, at) : p.tall ? [{ x: at.x - TAG_ROOM / 2, y: onPage(f, p.at, p.tall).y - GAP, w: TAG_ROOM, h: at.y - onPage(f, p.at, p.tall).y + 2 * GAP }] : [];
    put(this.big, { ...wordSpot(l, size, about, men) });
  }
}
