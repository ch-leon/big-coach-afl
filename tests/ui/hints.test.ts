import { describe, it, expect, vi } from 'vitest';
import { createNewGame, getState, setState, type GameState } from '../../src/core/state';
import { HINTS, hintFor, hintsArmed, markHintSeen } from '../../src/ui/hints';

describe('first-visit hints (#370)', () => {
  const base: GameState['settings'] = { muted: false, volume: 1, tutorialDone: true, difficulty: 'normal' };

  it('are for Lineup, News, Finance and Contracts, one sentence each', () => {
    expect(Object.keys(HINTS).sort()).toEqual(['contracts', 'finance', 'lineup', 'news']);
    for (const [k, t] of Object.entries(HINTS)) expect(t.split(/[.!?]+/).filter(Boolean).length, k).toBe(1);
  });

  it('never show on a save without hintsSeen (every save from before #370)', () => {
    expect(hintsArmed(base)).toBe(false);
    for (const k of Object.keys(HINTS)) expect(hintFor(base, k)).toBeNull();
  });

  it('show once per screen once armed', () => {
    let settings: GameState['settings'] = { ...base, hintsSeen: [] };
    expect(hintsArmed(settings)).toBe(true);
    expect(hintFor(settings, 'lineup')).toContain('on the Pitch and open Roles');
    settings = markHintSeen(settings, 'lineup');
    expect(hintFor(settings, 'lineup')).toBeNull();
    expect(hintFor(settings, 'news')).toBe(HINTS.news);
    expect(markHintSeen(settings, 'lineup')).toBe(settings); // already seen: unchanged
    expect(settings.hintsSeen).toEqual(['lineup']);
  });

  it('none on a screen without one, or with no screen', () => {
    const armed = { ...base, hintsSeen: [] };
    expect(hintFor(armed, 'squad')).toBeNull();
    expect(hintFor(armed, 'build')).toBeNull();
    expect(hintFor(armed, null)).toBeNull();
    expect(hintFor(armed, 'toString')).toBeNull();
  });
});

const screenListener = vi.hoisted(() => ({ fn: null as null | ((key: string | null) => void) }));
vi.mock('../../src/ui/dom', async (original) => ({
  ...await original<typeof import('../../src/ui/dom')>(),
  mount: (node: HTMLElement) => document.body.appendChild(node),
  onScreenChange: (fn: (key: string | null) => void) => { screenListener.fn = fn; return () => { screenListener.fn = null; }; },
}));

it('first-visit hints contain the shared coach block (#476)', async () => {
  const { coachDocument } = await import('./coachDom');
  const { initFirstVisitHints } = await import('../../src/ui/hints');
  const { COACH_NAME } = await import('../../src/ui/coachVoice');
  createNewGame('Test Club', 1);
  setState({ settings: { ...getState().settings, hintsSeen: [] } });
  const root = coachDocument();
  const off = initFirstVisitHints();
  try {
    const screen = document.createElement('div');
    screen.querySelector = () => null;
    (screen as unknown as import('./stubDom').StubNode & { prepend: (n: import('./stubDom').StubNode) => void }).prepend = (n) => (screen as unknown as import('./stubDom').StubNode).appendChild(n);
    root.appendChild(screen as unknown as import('./stubDom').StubNode);
    document.querySelector = (() => screen) as typeof document.querySelector;
    screenListener.fn?.('lineup');
    expect(root.querySelectorAll('[data-hint="lineup"]')).toHaveLength(1);
    expect(root.querySelectorAll('[data-coach-line]')).toHaveLength(1);
    expect(root.textContent).toContain(HINTS.lineup);
    expect(root.textContent).toContain(COACH_NAME);
  } finally { off(); vi.unstubAllGlobals(); }
});
