// src/match/aussie/lab/curtain.ts — what is up while the ground is being painted: the fence, the gums and
// the far end of a suburban oval early on the first Saturday, the best mark of either club sizing the other
// up, and a footy hopping along the boundary to the posts as far as the painting has got. It lifts by itself.
import { bayer, mix, noise2, PixelBuffer, shade } from '../../../art/pixel';
import { el } from '../../../ui/dom';
import type { Side } from '../ground';
import type { TeamSheet } from '../sheets';
import { wear } from '../view/hud/host';
import { bestMark } from './clubs';
import { onPage } from './guernsey';
import { portrait } from './portrait';

const INK = 0x1c2a22;
const SKY = [0x6fb7dc, 0x9fd3e6, 0xd9ecdf, 0xfbe9bd] as const;
/** CSS px to a px of the picture. */
const BIG = 3;
/** How far up from the foot of it things are, px of the picture. */
const FENCE = 44;
const LINE = 19;

/** What somebody at the ground would say about how it is going. */
const WAITS = [
  'Sausages are on. The first dozen are for the staff, apparently.',
  'Boundary line going down. Dead straight, says the bloke pushing it.',
  'Gold coin at the gate. Bring a rug for the hill.',
  'Somebody has the key to the siren. We are finding out who.',
  'Magpie on the centre square. Nobody is going near it.',
  'Urn is on. Biscuits have been counted.',
];

const LEAF = [0x3f6247, 0x547a50, 0x6f945f, 0x93b077] as const;
/** A gum: a pale trunk in two limbs, and the leaves in tufts, each lit from the left. */
function gum(b: PixelBuffer, x: number, foot: number, tall: number, seed: number): void {
  const fork = foot - tall * 0.38;
  for (const [dx, up, c] of [[-1, 0.8, 0xd3cab8], [0, 0.78, 0x9d9483]] as const) {
    b.line(x + dx, foot, x + dx, fork, c);
    b.line(x + dx, fork, x + dx - tall * 0.2, foot - tall * up, c);
    b.line(x + dx, fork, x + dx + tall * 0.18, foot - tall * up * 0.95, c);
  }
  const tufts = Array.from({ length: 9 }, (_, i) => {
    const a = noise2(i, seed, 3) * Math.PI * 2;
    const out = Math.sqrt(noise2(i, seed, 5));
    return { x: x + Math.cos(a) * out * tall * 0.38, y: foot - tall * 0.78 + Math.sin(a) * out * tall * 0.24, r: tall * (0.1 + noise2(i, seed, 7) * 0.07) };
  }).sort((p, q) => q.y - p.y);
  for (const t of tufts) {
    const wide = t.r * 1.7;
    for (let y = Math.floor(-t.r); y <= t.r; y++) for (let xx = Math.floor(-wide); xx <= wide; xx++) {
      const px = Math.round(t.x + xx);
      const py = Math.round(t.y + y);
      const d = Math.hypot(xx / wide, y / t.r);
      if (d > 0.78 + noise2(px, py, seed) * 0.3) continue;
      const lit = 1.7 - y / t.r - (xx / wide) * 0.7 + (bayer(px, py) - 0.5) * 0.9;
      b.set(px, py, LEAF[Math.max(0, Math.min(3, Math.floor(lit)))]!);
    }
  }
}

/** The four posts, `x` the middle of them. */
function posts(b: PixelBuffer, x: number, foot: number): void {
  for (const [dx, h] of [[-27, 30], [-9, 46], [9, 46], [27, 30]] as const) {
    b.fillRect(x + dx, foot - h, 2, h, 0xf7f4e8);
    b.fillRect(x + dx + 1, foot - h, 1, h, 0xb9c4c4);
    b.fillRect(x + dx - 1, foot - 9, 4, 9, dx * dx < 100 ? 0xd8482f : 0x2c5aa0);
    for (let i = 0; i < 9; i++) b.set(x + dx + 3 + i, foot, 0x2c5a30, 0.6);
  }
}

/** The far end of the ground across a page `w` × `h` px of the picture. */
export function paintMorning(w: number, h: number): PixelBuffer {
  const b = new PixelBuffer(w, h);
  const fence = h - FENCE;
  const line = h - LINE;
  for (let y = 0; y < fence; y++) {
    const t = (y / fence) * (SKY.length - 1);
    const i = Math.min(SKY.length - 2, Math.floor(t));
    for (let x = 0; x < w; x++) b.set(x, y, t - i > bayer(x, y) ? SKY[i + 1]! : SKY[i]!);
  }
  // Low mist and the hills behind it.
  for (let x = 0; x < w; x++) {
    const top = fence - 17 - Math.round(4 * Math.sin(x / 29) + 3 * Math.sin(x / 13 + 2));
    for (let y = top; y < fence; y++) b.set(x, y, mix(0x8fb3ae, 0xe6e6cf, (y - top) / 22));
  }
  for (let x = -6, i = 0; x < w + 10; i++) {
    const tall = 24 + noise2(i, 4, 9) * 18;
    gum(b, Math.round(x), fence, tall, i + 1);
    x += 11 + noise2(i, 8, 1) * 26;
  }
  // The grass, mown across, with the dew still on the far side.
  for (let y = fence; y < h; y++) for (let x = 0; x < w; x++) {
    const near = (y - fence) / FENCE;
    const band = Math.floor((x - w / 2) / (14 + near * 40) + 100) % 2;
    const n = noise2(x / 2, y, 4);
    let c = band ? 0x5dbb4b : 0x4fae43;
    if (n > 0.8) c = shade(c, 1.1);
    else if (n < 0.14) c = shade(c, 0.9);
    b.set(x, y, near < 0.22 && bayer(x, y) > near * 4 ? mix(c, 0xd7ead0, 0.35) : c);
  }
  // Pickets, and their shadow.
  for (let x = 0; x < w; x++) {
    const p = x % 5;
    b.set(x, fence, 0x2f7434);
    b.set(x, fence + 1, 0x3c8a3c, 0.6);
    if (p < 3) for (let y = fence - 9 + (p === 1 ? -1 : 0); y < fence; y++) b.set(x, y, p === 2 ? 0xd6d9cd : 0xfbfaf1);
    b.set(x, fence - 7, 0xe9e9dd);
    b.set(x, fence - 3, 0xd9dccf);
  }
  b.fillRect(0, line, w, 2, 0xfbfaf1);
  posts(b, w - 38, line);
  return b;
}

/** A red footy on its side, `turn` eighths of the way over. */
function paintFooty(turn: number): PixelBuffer {
  const b = new PixelBuffer(15, 15);
  const a = (turn / 8) * Math.PI;
  const c = Math.cos(a);
  const s = Math.sin(a);
  for (let y = 0; y < 15; y++) for (let x = 0; x < 15; x++) {
    const u = (x - 7) * c + (y - 7) * s;
    const v = -(x - 7) * s + (y - 7) * c;
    const d = (u / 7) ** 2 + (v / 4.6) ** 2;
    if (d > 1) continue;
    const lace = Math.abs(v) < 0.8 && Math.abs(u) < 2.6;
    b.set(x, y, d > 0.72 ? 0x5c1a14 : lace ? 0xf7efdc : y < 6 ? 0xd9553a : 0xb93a28);
  }
  return b;
}

export class Curtain {
  readonly root = el('div', { class: 'al-curtain', attrs: { role: 'status', 'aria-live': 'polite' } });
  private readonly back = el('div', { class: 'al-back', attrs: { 'aria-hidden': 'true' } });
  private readonly sides: Record<Side, HTMLElement> = { home: el('div', { class: 'al-club', attrs: { 'data-side': 'home' } }), away: el('div', { class: 'al-club', attrs: { 'data-side': 'away' } }) };
  private readonly wait = el('p', { class: 'al-wait' });
  private readonly bar = el('div', { class: 'al-bar', attrs: { role: 'progressbar', 'aria-label': 'Painting the ground', 'aria-valuemin': '0', 'aria-valuemax': '100' } });
  private readonly balls = Array.from({ length: 8 }, (_, i) => onPage(paintFooty(i), 2, 'al-footy'));
  private size = '';

  constructor(parent: HTMLElement) {
    this.bar.append(...this.balls);
    this.root.append(this.back, el('p', { class: 'al-day', text: 'First Saturday of the season' }), el('div', { class: 'al-versus' }, this.sides.home, el('span', { class: 'al-v', text: 'v' }), this.sides.away), this.bar, this.wait);
    this.root.style.setProperty('--ink', `#${INK.toString(16).padStart(6, '0')}`);
    parent.append(this.root);
  }

  /** Down over the page for a match between these two. */
  drop(teams: Readonly<Record<Side, TeamSheet>>, seed: number): void {
    const w = Math.ceil(window.innerWidth / BIG);
    const h = Math.ceil(window.innerHeight / BIG);
    if (this.size !== `${w}/${h}`) {
      this.size = `${w}/${h}`;
      this.back.replaceChildren(onPage(paintMorning(w, h), BIG));
    }
    for (const side of ['home', 'away'] as const) {
      const t = teams[side];
      const man = portrait(t, side, bestMark(t), { anim: 'idle', left: side === 'away', scale: 2 });
      this.sides[side].replaceChildren(man, wear(el('div', { class: 'al-plate' }, el('strong', { text: t.name }), el('span', { text: t.about })), t.kit));
    }
    this.wait.textContent = WAITS[seed % WAITS.length]!;
    this.share(0);
    this.root.setAttribute('data-down', '');
  }

  /** 0 to 1 of the way there. */
  share(k: number): void {
    const n = Math.max(0, Math.min(1, k));
    this.bar.style.setProperty('--k', n.toFixed(3));
    this.bar.setAttribute('aria-valuenow', String(Math.round(n * 100)));
    // Four good hops and it is there.
    this.bar.style.setProperty('--hop', Math.abs(Math.sin(n * Math.PI * 5)).toFixed(3));
    const on = Math.floor(n * 40) % this.balls.length;
    this.balls.forEach((b, i) => (b.hidden = i !== on));
  }

  lift(): void {
    this.share(1);
    this.root.removeAttribute('data-down');
  }
}
