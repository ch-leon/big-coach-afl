// src/ui/updatePrompt.ts — "New version ready: reload" (N7, GitHub #181).
//
// The service worker no longer swaps itself under a running game
// (vite.config.ts: registerType 'prompt'). When a new build is waiting,
// src/fx/pwa.ts asks this module to put up a small bar with a Reload button.
// It never appears during a match: while the match overlay is mounted <body>
// carries `nrl-match-active` (src/ui/screens/matchOverlay.ts), so the prompt
// waits for that class to go, and the stylesheet hides the bar should a match
// start while it is up. The scheduling is pure so it can be tested without a DOM.

import { button, el, mount } from './dom';

/** Mirrors MATCH_ACTIVE_CLASS in screens/matchOverlay.ts (a test keeps them equal). */
export const MATCH_ACTIVE_CLASS = 'nrl-match-active';

/** What the scheduler needs from its surroundings. */
export interface UpdatePromptHooks {
  /** Is a match on screen right now? */
  matchActive(): boolean;
  /** Call `cb` each time the match flag may have changed; returns a disposer. */
  onMatchFlagChange(cb: () => void): () => void;
  /** Put the prompt up. */
  show(): void;
}

/**
 * Show the prompt now, or once the match on screen has ended. Returns what it
 * did. The deferred show happens exactly once, the first time the flag is seen
 * clear, and then stops listening.
 */
export function scheduleUpdatePrompt(h: UpdatePromptHooks): 'shown' | 'deferred' {
  if (!h.matchActive()) {
    h.show();
    return 'shown';
  }
  let done = false;
  let off: (() => void) | null = null;
  const check = (): void => {
    if (done || h.matchActive()) return;
    done = true;
    off?.();
    h.show();
  };
  off = h.onMatchFlagChange(check);
  // The flag may already have cleared between the test above and subscribing.
  check();
  return 'deferred';
}

/** The real hooks for `show`: <body>'s class list watched with a MutationObserver. */
export function domMatchHooks(show: () => void): UpdatePromptHooks {
  return {
    matchActive: () => document.body.classList.contains(MATCH_ACTIVE_CLASS),
    onMatchFlagChange: (cb) => {
      if (typeof MutationObserver === 'undefined') return () => {};
      const mo = new MutationObserver(cb);
      mo.observe(document.body, { attributes: true, attributeFilter: ['class'] });
      return () => mo.disconnect();
    },
    show,
  };
}

/** Run `show` now, or once the match on screen has ended (the season review, #190, uses it too). */
export function whenNoMatch(show: () => void): 'shown' | 'deferred' {
  return scheduleUpdatePrompt(domMatchHooks(show));
}

export interface UpdateStatus {
  pending: boolean;
  problem?: string;
}

/** Show the update and retry controls without replacing a dialog. */
export function showUpdateToast(onReload: () => void, onLater: () => void): void {
  if (document.querySelector('[data-nrl-update]')) return;
  const text = el('span', { class: 'nrl-update-text', text: 'New version ready' });
  const reload = button('Reload', onReload, { class: 'nrl-update-reload nrl-btn-primary' });
  const later = button('Later', onLater, { class: 'nrl-update-later' });
  later.setAttribute('aria-label', 'Not now');
  mount(el('div', { class: 'nrl-update-toast', attrs: { role: 'status', 'data-nrl-update': '' } }, text, reload, later));
}

export function syncUpdateToast(status: UpdateStatus): void {
  const toast = document.querySelector('[data-nrl-update]');
  if (!toast) return;
  const text = toast.querySelector<HTMLElement>('.nrl-update-text')!;
  const reload = toast.querySelector<HTMLButtonElement>('.nrl-update-reload')!;
  const later = toast.querySelector<HTMLButtonElement>('.nrl-update-later')!;
  toast.toggleAttribute('data-update-problem', !!status.problem);
  text.textContent = status.problem ?? 'New version ready';
  reload.textContent = status.pending ? 'Reloading…' : status.problem ? 'Retry update' : 'Reload';
  reload.disabled = later.disabled = status.pending;
  later.textContent = status.problem ? 'Keep playing' : 'Later';
  later.setAttribute('aria-label', status.problem ? 'Keep playing' : 'Not now');
}
