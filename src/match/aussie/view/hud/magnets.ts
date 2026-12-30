// src/match/aussie/view/hud/magnets.ts — a man as a magnet: a round of his club's guernsey with his number
// on it. The board, his card and the bench's offer all use the same one, so he is known on sight.
import { el } from '../../../../ui/dom';
import type { Kit } from '../../sheets';
import { guernseyPaint, wear } from './host';

export function disc(kit: Kit, num: number, face: HTMLElement | null = null, cls = ''): HTMLElement {
  const cloth = el('i', { class: 'ah-d-cloth' });
  cloth.style.background = guernseyPaint(kit);
  const d = wear(el('span', { class: `ah-disc ${cls}`.trim() }, cloth, el('b', { text: String(num) })), kit);
  if (face) {
    d.insertBefore(face, d.lastElementChild);
    d.setAttribute('data-face', '');
  }
  return d;
}
