import type { FullTimeHighlights } from '../../match/view/fullTimeHighlights';
import { isTopBackLayer, setBackLayer } from '../back';
import { button, el, mount } from '../dom';
import { matchColours, teamCodes } from './matchOverlay';
import './matchHighlights.css';

/** Swap the settled card for the pitch. Keep the original award, scroll
 * position, report buttons and any round still coming in behind it. */
export function offerHighlights(wrap: HTMLElement, chips: HTMLElement, highlights: FullTimeHighlights,
  home: string, away: string, returned: () => void): () => void {
  const { fixture, clips, watch } = highlights;
  const [h, a] = teamCodes(home, away);
  const colours = matchColours(fixture.homeId, fixture.awayId);
  let dispose: (() => void) | undefined;
  const open = button('Highlights', () => {
    if (dispose || wrap.hidden || !wrap.isConnected || wrap.hasAttribute('data-beat')) return;
    const label = el('div', { class: 'nrl-highlights-label' });
    const line = el('div', { class: 'nrl-highlights-line' });
    const caption = el('div', { class: 'nrl-highlights-caption', attrs: { role: 'status', 'aria-atomic': 'true' } }, label, line);
    const back = button('Back to result', () => close(), { class: 'nrl-highlights-back' });
    const layer = el('div', { class: 'nrl-ft-highlights', attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Match highlights' } }, caption, back);
    const key = (e: KeyboardEvent) => {
      if (!isTopBackLayer(layer) || (e.key !== 'Escape' && e.key !== 'Tab')) return;
      e.preventDefault();
      if (e.key === 'Escape') close();
      else back.focus({ preventScroll: true });
    };
    wrap.hidden = true;
    mount(layer);
    const offBack = setBackLayer(layer, () => close());
    document.addEventListener('keydown', key);
    back.focus({ preventScroll: true });
    let cancel: (() => void) | undefined;
    const teardown = () => close(true);
    function close(gone = false): void {
      if (dispose !== teardown) return;
      dispose = undefined;
      cancel?.();
      offBack();
      document.removeEventListener('keydown', key);
      layer.remove();
      if (gone || !wrap.isConnected) return;
      wrap.hidden = false;
      returned();
      open.focus({ preventScroll: true });
    }
    dispose = teardown;
    cancel = watch(index => {
      if (index === null) {
        layer.setAttribute('data-loading', '');
        label.textContent = 'Loading replay…';
        line.textContent = '';
        return;
      }
      layer.removeAttribute('data-loading');
      const clip = clips[index]!;
      caption.style.borderColor = colours[clip.side];
      label.textContent = `Replay ${index + 1}/${clips.length} · ${clip.title}`;
      line.textContent = [clip.side === 'home' ? h : a, clip.player, clip.why].filter(Boolean).join(' · ');
    }, () => close());
  }, { class: 'nrl-ft-watch' });
  open.setAttribute('aria-label', `Watch highlights, ${clips.length} ${clips.length === 1 ? 'play' : 'plays'}`);
  open.append(el('span', { text: String(clips.length), attrs: { 'aria-hidden': 'true' } }));
  chips.prepend(open);
  chips.hidden = false;
  return () => dispose?.();
}
