// src/match/aussie/view/hud/offer.ts — the bench has a word. When one of theirs has clearly got hold of one
// of yours, two of yours are on the wrong magnets, or you are behind and running out of match, the next dead
// ball puts two cards along the foot: the swap the bench would make, with what it does at both ends, or leave
// it. Leaving it is already chosen, so doing nothing is a decision too. A swap is only put to him when the
// numbers on its own card come out ahead. When a man is being beaten and nobody would do better, the bench
// says that much over the calls, with nothing to press.
//
// The seconds are the coach's, not the match's: they count real time while the match is going, and the
// dead ball is slowed so play does not start again on him while he thinks.
import { TICK_MS, TICK_S } from '../../../core/engine';
import { el } from '../../../../ui/dom';
import type { EndPreview, SwapPreview } from '../../board';
import type { Side } from '../../ground';
import { SPOTS } from '../../sheets';
import { AUSSIE } from '../../knobs';
import { points, type AussieEvent, type AussieSnapshot } from '../../snapshot';
import type { CoachHost } from '../contracts';
import type { AussieLayout } from '../layout';
import { benchSwap, chaseSwap, judge, settleSwap, swapKey, toneOf, troubleAt, troubleText, wantOf, type Bench, type Trouble } from './coach';
import { low, nameOf, sheetOf, type Teams } from './host';
import { endOf } from './tally';
import { disc } from './magnets';
import type { FaceOf } from './faces';

/** Real seconds to choose. */
export const ASK_S = 6;
/** Seconds of the dead ball gone before the bench speaks. A goal is left to be a goal: nobody talks until his mates have let go of him. */
const AFTER_S = { goal: Math.min(AUSSIE.passage.party + 1.1, AUSSIE.passage.goalPause - 0.9), other: 0.9 } as const;
/** At most this many a match, and this far apart, ticks. */
const MOST = 3;
const APART = 900;
/** A tap this soon was meant for whatever was there before. */
const GUARD_MS = 220;
/** How long the chosen card stays once the other has gone. */
const OUT_MS = 520;
/** A frame longer than this was the phone being elsewhere. */
const LONGEST_FRAME_MS = 250;

/** `trouble`: whoever has got hold of somebody, when the swap is about him. */
export interface Offer { trouble: Trouble | null; swap: Bench; key: string; /** The tick it starts again, and any swap goes in. */ until: number }

/** With less than this to the siren there is nothing left for a swap to do, seconds. */
const LATE_S = 25;
/** Nothing worth asking about comes after this one, or it is somebody's ball on the line already. */
const noTime = (s: AussieSnapshot): boolean => s.reason === 'time' || s.restart?.kind === 'free' || (s.clock !== null && s.clock.left < LATE_S);
/** The bench has let whatever stopped it be itself for a bit. */
export const settled = (s: AussieSnapshot, time: number): boolean => s.phase === 'dead' && time >= s.phaseAt + (s.reason === 'goal' ? AFTER_S.goal : AFTER_S.other) / TICK_S;
type Bencher = Pick<CoachHost, 'preview' | 'board' | 'side' | 'pending' | 'teams'>;
/** Something put to him: the dead ball it was at, and the swap, as `swapKey`. */
export interface Asked { at: number; key: string }
/** What the bench would do now, or null. The match has to be going on afterwards for it to matter. `asked`: what it has put to him already, which it never says twice. */
export function offerFor(host: Bencher, s: AussieSnapshot, events: readonly AussieEvent[], time: number, asked: readonly Asked[] = []): Offer | null {
  if (s.phase !== 'dead' || s.finished || host.pending() || noTime(s)) return null;
  const goal = s.reason === 'goal';
  if (!settled(s, time) || asked.length >= MOST || s.phaseAt - (asked[asked.length - 1]?.at ?? -Infinity) < APART) return null;
  const said = asked.map((a) => a.key);
  const until = s.phaseAt + Math.round((goal ? AUSSIE.passage.goalPause : AUSSIE.passage.deadPause) / TICK_S);
  const trouble = troubleAt(s, events, host.side);
  const on = trouble && benchSwap(host, s, trouble, said);
  const swap = on ?? chaseSwap(host, s, AUSSIE.match.length, said) ?? settleSwap(host, wantOf(s, host.side), said);
  return swap && { trouble: on && trouble, swap, key: `${s.phaseAt}`, until };
}
/** A man of his is being beaten and there is nobody better: what the bench says instead. Two lines, nothing to press. */
export function wordFor(host: Pick<CoachHost, 'side' | 'calling' | 'previewCall' | 'teams'>, s: AussieSnapshot, events: readonly AussieEvent[]): { key: string; head: string; more: string } | null {
  if (s.phase !== 'dead' || s.finished || noTime(s) || host.calling() === 'extra') return null;
  const t = troubleAt(s, events, host.side);
  if (!t) return null;
  const rival = nameOf(host.teams, t.rival);
  const { end } = host.previewCall('extra');
  return { key: `${t.rival}:${t.ours}`, head: `${rival} has got hold of ${nameOf(host.teams, t.ours)}.`, more: end?.forward === rival ? `Nobody better. Extra back takes him to ${end.after}%.` : 'Nobody better. Extra back might help.' };
}
/** The pace that brings the match to the bounce as the coach's time runs out, as a share of its speed. */
export const askPace = (ticksLeft: number, msLeft: number, speed: number): number =>
  msLeft <= 0 ? 1 : Math.max(0.05, Math.min(1, (Math.max(0, ticksLeft) * TICK_MS) / (msLeft * speed)));

const pct = (a: number, b: number, goodUp: boolean): HTMLElement =>
  el('span', { class: 'ah-o-pct', attrs: { 'data-tone': toneOf(b - a, goodUp) } }, el('s', { text: `${a}%` }), el('b', { text: `${b}%` }));

/** One man's contest: his chance of a mark now and after. */
function duel(e: EndPreview): HTMLElement {
  const title = e.forwardIsOurs ? 'Your end' : 'Their end';
  return el('span', { class: 'ah-o-end', attrs: { 'data-say': `${title}, ${e.forward} marks a long one ${e.before}% now, ${e.after}% after` } },
    el('span', { text: title }), pct(e.before, e.after, e.forwardIsOurs), el('small', { text: `${e.forward} on ${e.defender}` }));
}
/** The end nobody's swap touches: or what else it costs, when one of them is off to the middle. */
function quiet(p: SwapPreview, ours: boolean): HTMLElement {
  const title = ours ? 'Your end' : 'Their end';
  // A man sent to the middle is not at either end, and he still has to do the job.
  const middle = p.moves.find((m) => endOf(SPOTS.find((x) => x.name === m.to)!.position) === 'middle');
  const h = middle?.opponent.heightEdge ?? 0;
  const taps = p.middle?.taps;
  if (taps && taps.before !== taps.after) {
    return el('span', { class: 'ah-o-end', attrs: { 'data-say': `Taps, we win ${taps.before}% now, ${taps.after}% after` } }, el('span', { text: 'Taps' }), pct(taps.before, taps.after, true), el('small', { text: middle ? `${middle.name} in the middle` : 'in the middle' }));
  }
  const rest = middle ? `Same. ${h === 0 ? 'Eye to eye' : `${Math.abs(h)} cm ${h > 0 ? 'taller' : 'shorter'}`} at ${low(middle.to)}: ${middle.name}` : 'Stays as it is';
  return el('span', { class: 'ah-o-end', attrs: { 'data-say': `${title}, ${rest}` } }, el('span', { text: title }), el('small', { class: 'ah-o-rest', text: rest }));
}
/** The two lines on the card. Both men's, whichever ends they are at: one of two at the same end is half the story. */
function rowsOf(p: SwapPreview): HTMLElement[] {
  const all = [...p.ends].sort((a, b) => Number(a.forwardIsOurs) - Number(b.forwardIsOurs) || Math.abs(b.after - b.before) - Math.abs(a.after - a.before)).map(duel);
  if (all.length > 1) return all;
  const ours = p.ends[0]?.forwardIsOurs ?? false;
  return ours ? [quiet(p, false), ...all] : [...all, quiet(p, true)];
}

export class OfferStrip {
  private readonly head = el('p', { class: 'ah-o-head' });
  private readonly cards = el('div', { class: 'ah-cards' });
  private readonly root = el('div', { class: 'ah-strip', attrs: { role: 'group' } }, this.head, this.cards);
  private readonly count = el('span', { class: 'ah-count', attrs: { 'aria-hidden': 'true' } }, el('b'));
  private up: Offer | null = null;
  /** What he has been asked, and the dead ball it was at. */
  private asked: Asked[] = [];
  /** Men it has shaken its head over, and when. */
  private shook: Asked[] = [];
  /** The dead ball it last had a look at the board for. */
  private looked = -1;
  private left = 0;
  private was: number | null = null;
  private shownAt = 0;
  private outAt = Infinity;
  private slowed = false;
  /** Measured as the cards are dealt and when the glass changes, never in between. */
  private tall = 0;

  constructor(parent: HTMLElement, private readonly host: CoachHost, private readonly teams: Teams, private readonly face: FaceOf, private readonly tell: (head: string, more: string) => void = () => {}, private readonly now: () => number = () => performance.now()) {
    this.root.hidden = true;
    parent.append(this.root);
  }
  relayout(l: AussieLayout): void {
    const s = this.root.style;
    s.paddingLeft = `${l.clear.x + 8}px`;
    s.paddingRight = `${l.vp.w - l.clear.x - l.clear.w + 8}px`;
    s.paddingBottom = `${l.safe.bottom + 7}px`;
    this.tall = this.root.offsetHeight;
  }
  get open(): boolean {
    return this.up !== null;
  }
  /** On the screen: open, or the card he took still going. */
  get shown(): boolean {
    return !this.root.hidden;
  }
  get height(): number {
    return this.open ? this.tall : 0;
  }

  sync(s: AussieSnapshot, events: readonly AussieEvent[], time: number, busy: boolean): void {
    const now = this.now();
    const { runner } = this.host;
    // Wound back to before he was asked: ask again.
    this.asked = this.asked.filter((a) => a.at <= s.tick);
    if (this.up && (s.phase !== 'dead' || `${s.phaseAt}` !== this.up.key || s.finished)) this.away(now, null);
    this.shook = this.shook.filter((a) => a.at <= s.tick);
    if (s.phase !== 'dead') this.looked = -1;
    // Once a dead ball: it is every pair on the board, and nothing changes while it waits.
    else if (!this.up && !busy && this.looked !== s.phaseAt && settled(s, time)) {
      this.looked = s.phaseAt;
      const o = offerFor(this.host, s, events, time, this.asked);
      const w = o ? null : wordFor(this.host, s, events);
      if (o) this.show(o, s, now);
      else if (w && !this.shook.some((a) => a.key === w.key)) {
        this.shook.push({ at: s.phaseAt, key: w.key });
        this.tell(w.head, w.more);
      }
    }
    if (this.up) {
      const running = runner.playing && !busy && !document.hidden;
      this.root.toggleAttribute('data-paused', !running);
      if (this.was !== null && running) this.left = Math.max(0, this.left - Math.min(LONGEST_FRAME_MS, now - this.was));
      this.was = running ? now : null;
      this.count.firstElementChild!.textContent = String(Math.ceil(this.left / 1000));
      this.root.style.setProperty('--left', (this.left / (ASK_S * 1000)).toFixed(3));
      if (this.left === 0) this.away(now, 'leave');
      else if (running) {
        const pace = askPace(this.up.until - 2 - runner.cur.tick, this.left, runner.speed);
        if (pace < 0.98) runner.slowMo?.(this.left, pace);
        this.slowed = true;
      }
    }
    if (now >= this.outAt) {
      this.outAt = Infinity;
      this.root.hidden = true;
    }
  }

  private show(o: Offer, s: AussieSnapshot, now: number): void {
    this.up = o;
    this.asked.push({ at: s.phaseAt, key: swapKey(o.swap.ours, o.swap.place) });
    this.left = ASK_S * 1000;
    this.was = null;
    this.shownAt = now;
    this.outAt = Infinity;
    const { side } = this.host;
    const them: Side = side === 'home' ? 'away' : 'home';
    const { ends, moves } = o.swap.preview;
    const rival = o.trouble && sheetOf(this.teams, o.trouble.rival)!;
    const ours = o.trouble && sheetOf(this.teams, o.trouble.ours)!;
    const on = o.swap.how === 'on' && rival;
    // Whoever is going up the ground, for the title: the one who ends up a forward.
    const [a, b] = moves;
    const up = ends.find((e) => e.forwardIsOurs && (e.forward === a.name || e.forward === b.name))?.forward === b.name ? b : a;
    const fresh = this.teams[side].men[o.swap.place]!;
    const settle = o.swap.how === 'set';
    const title = on ? `Put ${fresh.name} on ${rival.name}` : settle ? `Swap ${a.name} and ${b.name}` : `Try ${up.name} at ${low(up.to)}`;
    const down = points(s.score[them]) - points(s.score[side]);
    // Chasing, it may cost more than it buys, so the price is in the asking.
    const price = ends.filter((e) => !e.forwardIsOurs && e.after > e.before).sort((x, y) => y.after - y.before - x.after + x.before)[0];
    this.head.replaceChildren(...(rival
      ? [el('b', { text: `${rival.name} has got hold of ${ours!.name}.` }), ` ${troubleText(o.trouble!)}.`]
      : settle ? [el('b', { text: `${a.name} and ${b.name} are on the wrong magnets.` }), ' Easily done.']
        : [el('b', { text: `${down} points behind.` }), price ? ` Goals, at a price: ${price.forward} goes from ${price.before}% to ${price.after}%.` : ' Time to throw somebody forward.']));
    this.root.setAttribute('aria-label', `${this.head.textContent} The bench would: ${title}`);
    this.root.removeAttribute('data-out');

    const rows = rowsOf(o.swap.preview);
    const v = judge(o.swap.preview);
    const magnet = (k: Side, place: number): HTMLElement => disc(this.teams[k].kit, this.teams[k].men[place]!.num, this.face(k, place));
    const swap = this.card('swap', false, [
      el('span', { class: 'ah-chalk ah-o-chalk' }, magnet(side, on ? o.swap.place : o.swap.ours), el('i', { class: 'ah-o-on', text: on ? 'on' : 'for' }), on ? magnet(them, s.men[o.trouble!.rival]!.place) : magnet(side, o.swap.place)),
      el('span', { class: 'ah-c-words' }, el('span', { class: 'ah-c-tag', text: 'The bench would' }), el('strong', { text: title }), ...rows),
    ], `${title}. ${rows.map((r) => r.getAttribute('data-say')).join('. ')}. ${v.text}`);
    const stay = ours ? `${ours.name} gets another go at him` : 'Back the men who are out there';
    const leave = this.card('leave', true, [
      el('span', { class: 'ah-c-words' }, el('span', { class: 'ah-c-tag', text: 'No tap' }), el('strong', { text: 'Leave it' }), el('span', { class: 'ah-c-why', text: stay })),
    ], `Leave it. ${stay}`);
    leave.append(this.count);
    this.cards.replaceChildren(swap, leave);
    this.root.hidden = false;
    this.tall = this.root.offsetHeight;
  }

  private card(kind: 'swap' | 'leave', chosen: boolean, body: HTMLElement[], label: string): HTMLButtonElement {
    return el('button', { class: `ah-card ah-card-${kind}`, attrs: { type: 'button', 'aria-pressed': String(chosen), 'aria-label': label, 'data-kind': kind }, onClick: () => this.pick(kind) }, ...body);
  }

  private pick(kind: 'swap' | 'leave'): void {
    const now = this.now();
    if (!this.up || now - this.shownAt < GUARD_MS) return;
    if (kind === 'swap') this.host.swap(this.up.swap.ours, this.up.swap.place);
    this.away(now, kind);
  }

  /** `kept`: the card that is going ahead stays up a moment, so it is seen to be the one. */
  private away(now: number, kept: 'swap' | 'leave' | null): void {
    this.up = null;
    if (this.slowed) this.host.runner.endBeat?.();
    this.slowed = false;
    for (const b of this.cards.children) b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.kind === kept));
    this.root.setAttribute('data-out', kept ?? '');
    this.outAt = now + (kept ? OUT_MS : 0);
    if (!kept) this.root.hidden = true;
  }
}
