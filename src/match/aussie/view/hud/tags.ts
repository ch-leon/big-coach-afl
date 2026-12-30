// src/match/aussie/view/hud/tags.ts — who has it, and who it is going to: his number and name on the grass
// at his feet in his club's colours, and `to Mercer` under the man a kick was meant for. At his feet and
// not over his head, because over his head is where the hands go up and the ball comes down. Nobody else is
// named; they are a tap away.
import { TICK_S } from '../../../core/engine';
import { dist } from '../../../core/vec';
import { el } from '../../../../ui/dom';
import type { AussieSnapshot } from '../../snapshot';
import type { HudFrame } from '../contracts';
import { FIGURE_PX, type AussieLayout, type Point, type Rect } from '../layout';
import { sheetOf, sideOf, wear, type Teams } from './host';

export interface NameTags { has: number | null; to: number | null }

/** Seconds he has had it before he is named: a ball straight through his hands was never his. */
const HIS_S = 0.35;
/** Seconds before a kick comes down when its tag goes, so nothing is near the hands. */
const CLEAR_S = 0.6;

export function tagsFor(s: AussieSnapshot): NameTags {
  const none = { has: null, to: null };
  const b = s.ball;
  // The card names a man lining one up, and there are heads all round his boots.
  if (s.shot || (s.phase !== 'play' && s.phase !== 'kick-in' && s.phase !== 'free')) return none;
  if (b.kind === 'held') {
    const act = s.men[b.by]!.act;
    // Under a tackle there are two men on the tag, and coming down with a mark it is still over his head.
    if (act && (act.kind === 'held' || act.kind === 'tackled' || (CATCHING.has(act.kind) && s.tick < act.hit + HIS_S / TICK_S))) return none;
    return { has: b.by, to: null };
  }
  // A handball is there before anybody could read a name.
  if (b.kind !== 'air' || b.what !== 'kick' || s.contest || b.target === null) return none;
  return b.t0 + b.ticks - s.tick <= CLEAR_S / TICK_S ? none : { has: null, to: b.target };
}
const CATCHING: ReadonlySet<string> = new Set(['mark', 'grab', 'chest', 'gather', 'receive', 'ruck', 'fly', 'ridden']);

/** World px from the top of his head (`whereIs`) to clear of the ring at his feet. */
const DOWN = FIGURE_PX + 4 + 10;
/** The most a tag takes up, CSS px. */
export const TAG = { w: 96, h: 18 } as const;
/** Anybody this near him, metres, and only his number goes up: names on top of names help nobody. */
const NEAR = 3.2;

/** Where the tag of a man goes, head at `head`, at `k` CSS px to a world px. */
export const tagBox = (head: Point, k: number): Rect => ({ x: head.x - TAG.w / 2, y: head.y + DOWN * k, ...TAG });

export class TagLayer {
  private readonly has = el('div', { class: 'ah-tag' }, el('b'), el('span'));
  private readonly to = el('div', { class: 'ah-tag ah-tag-to' }, el('b'), el('span'));
  private readonly who = [-1, -1];
  private l: AussieLayout | null = null;

  constructor(parent: HTMLElement, private readonly teams: Teams) {
    this.has.hidden = this.to.hidden = true;
    parent.append(el('div', { class: 'ah-tags', attrs: { 'aria-hidden': 'true' } }, this.to, this.has));
  }
  relayout(l: AussieLayout): void {
    this.l = l;
  }

  /** `hush`: a big word is up, or something is open over the ground. */
  sync(s: AussieSnapshot, f: HudFrame, hush: boolean): void {
    const t = hush ? { has: null, to: null } : tagsFor(s);
    this.place(0, this.has, t.has, s, f, '');
    this.place(1, this.to, t.to, s, f, 'to ');
  }

  private place(slot: 0 | 1, node: HTMLElement, id: number | null, s: AussieSnapshot, f: HudFrame, word: string): void {
    const head: Point | null = id === null ? null : f.whereIs(id);
    const c = this.l?.clear;
    const at = head && tagBox(head, f.layout.field.w / f.window.w);
    // Out of the picture: no tag is better than one pointing at nobody.
    if (id === null || !at || !c || head!.x < c.x || head!.x > c.x + c.w || head!.y < c.y || at.y + at.h > c.y + c.h) {
      node.hidden = true;
      this.who[slot] = -1;
      return;
    }
    if (this.who[slot] !== id) {
      this.who[slot] = id;
      const p = sheetOf(this.teams, id)!;
      wear(node, this.teams[sideOf(this.teams, id)].kit);
      node.firstElementChild!.textContent = String(p.num);
      node.lastElementChild!.textContent = word + p.name;
      node.hidden = false;
      // Said again from the start for a new man.
      node.getAnimations?.().forEach((a) => { a.cancel(); a.play(); });
    }
    const him = s.men[id]!;
    node.toggleAttribute('data-tight', s.men.some((m) => m.id !== id && dist(m.at, him.at) < NEAR));
    const x = Math.max(c.x + at.w / 2, Math.min(c.x + c.w - at.w / 2, head!.x));
    node.style.translate = `${Math.round(x * 2) / 2}px ${Math.round(at.y * 2) / 2}px`;
  }
}
