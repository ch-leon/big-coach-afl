// src/match/aussie/view/hud/index.ts — everything in DOM over the ground, in one object. Whoever runs the
// match makes it once, gives it the parent the ground is in, calls `sync` after every frame it draws, asks
// how much of the foot is covered, and holds the match while it is `busy`. The parts read the snapshot the
// picture has reached, never the one the sim is on, so nothing here gives a play away.
import { el } from '../../../../ui/dom';
import type { AussieEvent, AussieSnapshot } from '../../snapshot';
import type { CoachHost, HudFrame } from '../contracts';
import type { AussieLayout } from '../layout';
import { BannerStrip } from './banners';
import { BoardButton } from './boardButton';
import { CallRow } from './callButtons';
import { facesOf } from './faces';
import { isOver, onAir } from './host';
import './hud.css';
import { MagnetBoard } from './magnetBoard';
import { ManCard } from './manCard';
import { Minimap } from './minimap';
import { OfferStrip } from './offer';
import { PopupLayer } from './popups';
import { ReceiptSlip } from './receipts';
import { Scoreboard } from './scoreboard';
import { ShotCard } from './shotCard';
import { SummaryCard, type Report, type SummaryAction } from './summary';
import { TagLayer } from './tags';
import { firstBoard } from './tally';
import { Ticker } from './ticker';

export type { Report, SummaryAction } from './summary';
export type { Popup } from './popups';

export interface HudOptions {
  /** Nobody is coaching: no board, no offers, nothing to press but a man. */
  watching?: boolean;
  /** On the full-time card. The first is the main one. */
  actions?: readonly SummaryAction[];
  /** What the paper says, for the full-time card. */
  report?(events: readonly AussieEvent[], last: AussieSnapshot): Report;
}

export class Hud {
  private readonly root = el('div', { class: 'ah-root' });
  private readonly score: Scoreboard;
  private readonly ticker: Ticker;
  private readonly map: Minimap;
  private readonly words: PopupLayer;
  private readonly tags: TagLayer;
  private readonly banner: BannerStrip;
  private readonly shot: ShotCard;
  private readonly man: ManCard;
  private readonly final: SummaryCard;
  private readonly button: BoardButton | null = null;
  private readonly calls: CallRow | null = null;
  private readonly board: MagnetBoard | null = null;
  private readonly offer: OfferStrip | null = null;
  private readonly slip: ReceiptSlip | null = null;
  private layout: AussieLayout | null = null;
  /** What is on the screen, for anything opened by a press between two frames. */
  private seen: AussieSnapshot;
  private log: readonly AussieEvent[] = [];
  private early: { n: number; k: number; last: AussieEvent | undefined; log: readonly AussieEvent[] } = { n: 0, k: -1, last: undefined, log: [] };
  private readonly onKey = (e: KeyboardEvent): void => {
    if (e.key !== 'Escape') return;
    if (this.board?.open) this.board.escape();
    else if (this.man.man !== null) this.man.close();
    else if (this.final.open) this.final.close();
    else return;
    e.stopPropagation();
  };

  constructor(parent: HTMLElement, private readonly host: CoachHost, o: HudOptions = {}) {
    const { teams, side } = host;
    const mine = o.watching ? null : side;
    const face = facesOf(teams);
    this.seen = host.runner.cur;
    parent.append(this.root);
    this.tags = new TagLayer(this.root, teams);
    this.map = new Minimap(this.root, teams, side);
    this.words = new PopupLayer(this.root, teams, mine);
    this.banner = new BannerStrip(this.root, teams);
    this.shot = new ShotCard(this.root, teams);
    if (!o.watching) {
      this.button = new BoardButton(this.root, teams[side], () => (this.final.away ? this.final.reopen() : this.openBoard()));
      this.calls = new CallRow(this.root, host, teams);
      this.slip = new ReceiptSlip(this.root, teams, side);
      this.offer = new OfferStrip(this.root, host, teams, face, (head, more) => this.calls?.word(head, more));
    }
    this.score = new Scoreboard(this.root, teams, mine);
    this.ticker = new Ticker(this.root);
    this.man = new ManCard(this.root, teams, mine, face, (place) => this.openBoard(place));
    if (!o.watching) {
      // His twelve are painted now, behind the curtain, and not under his thumb the first time he picks the board up.
      teams[side].men.forEach((_, place) => face(side, place));
      this.board = new MagnetBoard(this.root, host, face, () => this.shown());
    }
    this.final = new SummaryCard(this.root, teams, mine, o.actions ?? [], o.report);
    document.addEventListener('keydown', this.onKey);
  }

  /** After every frame, moving or not: the coach's few seconds run on real time. */
  sync(f: HudFrame): void {
    const r = this.host.runner;
    if (f.layout !== this.layout) this.relayout(f.layout);
    const s = onAir(r, f.time);
    const log = this.logOf(r.history);
    this.seen = s;
    this.log = log;
    const busy = this.busy;
    this.score.sync(s);
    this.ticker.sync(s, log, f, r.speed);
    this.map.sync(s, f);
    this.offer?.sync(s, log, f.time, busy);
    this.shot.sync(s);
    const asking = this.offer?.open ?? false;
    // Until the card he took has gone, too: the corners would come back up through it.
    this.root.toggleAttribute('data-asking', this.offer?.shown ?? false);
    const over = isOver(s);
    this.root.toggleAttribute('data-over', over && this.final.away);
    this.banner.sync(log, f.time, r.speed, asking || over || s.shot !== null || (this.calls?.telling ?? false));
    this.slip?.sync(log, f.time, r.speed, asking || over || s.shot !== null);
    const up = this.words.sync(log, f, r.speed, s.men);
    this.tags.sync(s, f, busy || (up !== null && up.size !== 'tag'));
    this.calls?.sync(s, f, over);
    this.button?.sync(this.host.pending(), over && this.final.away);
    this.man.sync(s, log);
    this.final.sync(s, log);
    this.shown();
  }

  /** The event log, with the moves made before the first bounce on the front of it. */
  private logOf(history: readonly AussieEvent[]): readonly AussieEvent[] {
    const early = this.host.inputs().filter((i) => i.tick === 0 && !i.call);
    // A sim that puts them in its own log has said it already.
    if (!early.length || history.some((e) => e.kind === 'swap' && e.tick === 0)) return history;
    const last = history[history.length - 1];
    if (this.early.n !== early.length || this.early.k !== history.length || this.early.last !== last) this.early = { n: early.length, k: history.length, last, log: [...firstBoard(early, this.host.teams), ...history] };
    return this.early.log;
  }

  private relayout(l: AussieLayout): void {
    this.layout = l;
    this.root.toggleAttribute('data-upright', l.orientation === 'portrait');
    for (const p of [this.score, this.ticker, this.map, this.words, this.tags, this.banner, this.shot, this.button, this.calls, this.slip, this.offer, this.board, this.man, this.final]) p?.relayout(l);
  }
  /** What has the screen, for the stylesheet to clear the rest out of its way. */
  private shown(): void {
    this.root.dataset.up = this.board?.open ? 'board' : this.final.open ? 'final' : this.man.man !== null ? 'man' : '';
  }

  /** A tap on a man (his ManView id), or on nobody. `right`: he is on the right half of the screen. */
  tap(man: number | null, right: boolean): void {
    if (this.board?.open || this.final.open) return;
    // The siren has gone: he has seen enough of them shaking hands.
    if (this.final.coming) return this.final.reopen();
    if (man === null || man === this.man.man || !this.seen.men[man]) this.man.close();
    else this.man.open(man, right);
  }
  openBoard(pick?: number): void {
    if (!this.board || isOver(this.seen)) return;
    this.man.close();
    this.board.show(this.seen, this.log, pick);
  }

  /** CSS px of the foot of the ground cards cover now. Keep the ball above it. */
  get covered(): number {
    return this.offer?.height ?? 0;
  }
  /** The board or a card has the screen, and the match should wait for it. */
  get busy(): boolean {
    return (this.board?.open ?? false) || this.man.man !== null || this.final.open;
  }

  destroy(): void {
    this.calls?.destroy();
    document.removeEventListener('keydown', this.onKey);
    this.root.remove();
  }
}
