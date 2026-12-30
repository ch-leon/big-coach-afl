import { coachLine } from './coachVoice';
import { getState, setState, type GameState } from '../core/state';
import { el, button, mount, onScreenChange, SCREEN_KEY_ATTR } from './dom';
import { OPENING_ADVICE } from './expansionCopy';

type Settings = GameState['settings'];

/**
 * The one-line hints shown the first time each screen opens (#370), by the
 * screen's nav key. They carry what the old tour's steps for these screens said.
 */
export const HINTS: Readonly<Record<string, string>> = {
  lineup: 'Pick your nine on the Pitch and open Roles to appoint your captain or goal-kicker.',
  news: 'Your inbox: decisions on top (one due this week turns Play Week red), then results and warnings.',
  finance: "See where every dollar comes and goes here, and find the board's season goals on Season ▸ Ladder.",
  contracts: 'Keep an eye on expiry dates so you can re-sign a bloke before he walks or sell him for a fee.',
};

/**
 * Whether first-visit hints are on for this save (#370). `hintsSeen` absent is a
 * legacy save without hints, so an
 * existing save sees nothing new. `[]` is armed, none seen yet.
 */
export function hintsArmed(settings: Pick<Settings, 'hintsSeen'>): boolean {
  return Array.isArray(settings.hintsSeen);
}

/** The hint to show on screen `key` now, or null (not a hint screen, not armed, or already seen). */
export function hintFor(settings: Pick<Settings, 'hintsSeen'>, key: string | null): string | null {
  if (key === null || !Object.prototype.hasOwnProperty.call(HINTS, key)) return null;
  if (!hintsArmed(settings) || settings.hintsSeen!.includes(key)) return null;
  return HINTS[key]!;
}

/** `settings` with screen `key`'s hint marked seen (it shows once). */
export function markHintSeen(settings: Settings, key: string): Settings {
  const seen = settings.hintsSeen ?? [];
  return seen.includes(key) ? settings : { ...settings, hintsSeen: [...seen, key] };
}

function hintLine(key: string, text: string): HTMLElement {
  const line = el('div', { class: 'nrl-hint', attrs: { 'data-hint': key, role: 'note' } }, coachLine(text, { class: 'nrl-hint-text' }));
  const x = button('✕', () => line.remove(), { class: 'nrl-hint-x' });
  x.setAttribute('aria-label', 'Dismiss hint');
  line.append(x);
  return line;
}

/**
 * Show each screen's one-line hint the first time it opens (#370): at the top of
 * the screen, under its header (inside a framed screen's scroll, which its own
 * re-renders leave alone). It is marked seen as it shows, so it shows once.
 * Call once after registering the screens. Returns the unsubscribe.
 */
export function initFirstVisitHints(): () => void {
  return onScreenChange((key) => {
    const s = getState();
    const text = hintFor(s.settings, key);
    if (!text || !key) return;
    const node = document.querySelector<HTMLElement>(`[${SCREEN_KEY_ATTR}="${key}"]`);
    // A mission opens on a specific edit. Leave the general first-visit
    // hint unseen until the coach actually visits Squad or Lineup.
    if (!node || node.hasAttribute('data-mini-edit') || node.hasAttribute('data-mini-detail')) return;
    const line = hintLine(key, text);
    const scroll = node.querySelector('.nrl-modal-scroll');
    const head = node.querySelector('.nrl-screen-head');
    if (scroll) scroll.prepend(line);
    else if (head) head.after(line);
    else node.prepend(line);
    setState({ settings: markHintSeen(s.settings, key) });
  });
}

/** One note on the grounds. Any club action clears it without taking the tap. */
export function welcomeLocalCoach(free: boolean): void {
  const { settings } = getState();
  const key = 'local-welcome';
  if (settings.hintsSeen?.includes(key)) return;
  const line = hintLine(key, OPENING_ADVICE + (free ? ' Week 1 is free. Unlock for Week 2.' : ''));
  line.classList.add('nrl-local-welcome');
  mount(line);
  const clear = () => {
    line.remove();
    document.removeEventListener('pointerdown', clear, true);
    document.removeEventListener('keydown', clear, true);
  };
  document.addEventListener('pointerdown', clear, true);
  document.addEventListener('keydown', clear, true);
  setState({ settings: markHintSeen(settings, key) });
}
