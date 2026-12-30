import { afterEach, expect, it, vi } from 'vitest';
import { createNewGame } from '../../../src/core/state';
import type { FullTimeHighlights } from '../../../src/match/view/fullTimeHighlights';
import type { MatchResult } from '../../../src/sim/events';
import { closeTopMost } from '../../../src/ui/back';
import { buildMatchReport, setFullTimeExit, showFullTime } from '../../../src/ui/screens/matchReport';
import { stubDocument } from '../stubDom';

afterEach(() => {
  setFullTimeExit(null);
  vi.unstubAllGlobals();
});

it('offers only the watched fixture and returns from loading and playback to the original card', () => {
  stubDocument();
  createNewGame('Hill Test', 14);
  const fixture = { round: 2, homeId: 'player', awayId: 'gulls' };
  const result: MatchResult = {
    homeScore: 0, awayScore: 0, events: [], injuries: [], momentumTimeline: [], weather: 'clear',
    stats: { possession: [50, 50], tackles: [0, 0], errors: [0, 0], tries: [0, 0] },
  };
  const report = buildMatchReport(result, fixture, { player: 'Hill Test', gulls: 'Gulls' }, null);
  const card = () => showFullTime(report, result, { ...fixture });
  const cancel = vi.fn();
  const watch = vi.fn<FullTimeHighlights['watch']>(show => { show(null); return cancel; });
  const highlights: FullTimeHighlights = {
    fixture: { ...fixture, round: 1 }, watch,
    clips: [{ tick: 40, to: 40, slot: 0, who: 'p', side: 'away', player: 'Cruz Goalby', kind: 'held-up',
      detail: undefined, title: 'Play of the match', why: 'Held up on the last' }],
  };
  const leave = vi.fn();
  expect(card().querySelector('.nrl-ft-watch')).toBeNull();
  setFullTimeExit(leave, { fullTimeHighlights: highlights });
  expect(card().querySelector('.nrl-ft-watch')).toBeNull();
  highlights.fixture = fixture;
  const original = card();
  const open = original.querySelector<HTMLButtonElement>('.nrl-ft-watch')!;
  open.click();
  open.click();
  expect(watch).toHaveBeenCalledOnce();
  expect(original.hidden).toBe(true);
  expect(closeTopMost()).toBe(true);
  expect(original.hidden).toBe(false);
  expect(cancel).toHaveBeenCalledOnce();
  open.click();
  const [show, done] = watch.mock.lastCall!;
  show(0);
  expect(document.querySelector('.nrl-highlights-line')!.textContent).toBe('GUL · Cruz Goalby · Held up on the last');
  done();
  expect(document.querySelector('.nrl-ft-highlights')).toBeNull();
  expect(original.hidden).toBe(false);
  expect(original.querySelector('.nrl-ft-watch')).toBe(open);
  expect(leave).not.toHaveBeenCalled();
  original.querySelector<HTMLButtonElement>('[data-back-to-club]')!.click();
  expect(leave).toHaveBeenCalledOnce();
});
