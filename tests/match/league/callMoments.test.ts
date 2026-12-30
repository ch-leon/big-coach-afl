import { describe, expect, it } from 'vitest';
import type { SimEvent } from '../../../src/match/core/snapshot';
import type { CallVerdict } from '../../../src/match/league/calls';
import { WhatWonTally } from '../../../src/match/league/whatWon';
import type { TeamSheet } from '../../../src/sim/events';

const home = { clubId: 'player', roster: [{ name: 'Leo Ward', id: 'a' }], bench: [{ name: 'Max Ward', id: 'b' }] } as TeamSheet;
const away = { clubId: 'rival', roster: [{ name: 'Max Ward', id: 'c' }] } as TeamSheet;
const tally = () => new WhatWonTally({ home, away }, ['away']);
const call = (rest: Partial<CallVerdict> = {}): CallVerdict =>
  ({ side: 'home', call: 'shift-left', how: 'gain', metres: 3, paid: false, ...rest });
const action = (kind: string, more: Partial<SimEvent> = {}): SimEvent =>
  ({ tick: 100, side: 'home', kind, text: '', playerId: 'b', ...more });
const held = action('tackle', {
  side: 'away', playerId: 'c', contact: {
    startedTick: 88, resolvedTick: 100, outcome: 'tackle',
    carrier: { side: 'home', slot: 2, who: 'b' }, defenders: [{ side: 'away', slot: 3, who: 'c' }],
  },
});

describe('the call on the full-time report (#2009)', () => {
  it('names the carrier from the bench on a short gain and ignores the last man mentioned', () => {
    const t = tally();
    const tick = { tick: 100, verdicts: [call()], tickEvents: [held, action('fresh-impact', { playerId: 'a' })] };
    t.calls.read(65.9, tick);
    t.calls.read(66, tick);
    const read = t.result()!.coaching!;
    expect(read).toEqual([{ tick: 100, minute: 1, second: 5, side: 'home', player: 'Max Ward', playerId: 'b',
      text: 'Shift left +3m', how: 'gain', paid: false }]);
    read[0]!.text = 'changed';
    expect(t.result()!.coaching![0]!.text).toBe('Shift left +3m');
  });

  it('follows a big hit through to the start of the ruck when the gain is settled later', () => {
    const t = tally();
    t.note(held);
    t.calls.read(66, { tick: 109, verdicts: [call({ call: 'hit-up' })], tickEvents: [], tackledCarrier: { side: 'home', id: 'b' } });
    expect(t.result()!.coaching![0]).toMatchObject({ tick: 109, text: 'Hit-up +3m', playerId: 'b' });
  });

  it('only follows a named result on this side and tick, even against a namesake', () => {
    for (const play of [action('line-break'), action('line-break', { playerId: 'c' }), action('line-break', { tick: 98 }),
      action('line-break', { side: 'away' }), action('line-break', { playerId: 'gone' }), action('try')]) {
      const t = tally();
      t.calls.read(5, { tick: 100, verdicts: [call({ call: 'set-play', play: 'block-play', paid: true, how: 'line-break' })], tickEvents: [play] });
      const row = t.result()!.coaching![0]!;
      expect(row.text).toBe('Block play · line break!');
      expect(row.playerId).toBe(play.playerId === 'b' && play.kind === 'line-break' && play.tick === 100 && play.side === 'home' ? 'b' : undefined);
    }
    const t = tally();
    t.calls.read(20, { tick: 100, verdicts: [call({ how: 'intercept' })], tickEvents: [action('intercept', { side: 'away', playerId: 'c' })] });
    expect(t.result()!.coaching![0]).toMatchObject({ text: 'Shift left · intercepted', paid: false });
    expect(t.result()!.coaching![0]).not.toHaveProperty('player');
  });

  it('carries the actual pass target and arrival tick only for a settled offload', () => {
    const t = tally();
    const release = action('offload', { receiverId: 'a', contact: { ...held.contact!, outcome: 'offload',
      offload: { to: { x: 34, y: 18 }, arrivesTick: 107 } } });
    t.calls.read(10, { tick: 100, verdicts: [call({ call: 'offload', paid: true, how: 'offload' })], tickEvents: [release] });
    expect(t.result()!.coaching![0]).toMatchObject({ playerId: 'b', offload: { receiverId: 'a', arrivesTick: 107 } });
  });

  it('omits a queued or expired call, a rival, and a call settled on a recalled whistle', () => {
    const t = tally();
    const verdicts = [call({ call: 'set-play', play: 'block-play', how: 'lapsed' }), call({ side: 'away', paid: true }),
      call({ call: 'grubber', how: 'no-kick' }), call({ how: 'set-end', metres: 0 }), call({ metres: 0 })];
    t.calls.read(8, { tick: 99, verdicts, tickEvents: [] });
    t.calls.read(10, { tick: 100, verdicts: [...verdicts, call()], tickEvents: [held, action('penalty', { recalled: true })] });
    expect(t.result()).toBeUndefined();
  });

  it('withdraws just the wiped passage and can show the same move later', () => {
    const t = tally();
    const verdicts = [call({ paid: true, how: 'line-break' })];
    t.calls.read(3, { tick: 100, verdicts, tickEvents: [action('line-break')] });
    verdicts.push(call({ call: 'rush', paid: true, how: 'strip' }));
    t.calls.read(4, { tick: 105, verdicts, tickEvents: [action('strip', { tick: 105 })] });
    expect(t.result()!.coaching).toHaveLength(2);
    t.note(action('scrum', { tick: 116, calledBackFrom: 100 }));
    verdicts.push(call({ call: 'rush', paid: true, how: 'strip' }));
    t.calls.read(7, { tick: 133, verdicts, tickEvents: [action('strip', { tick: 133 })] });
    expect(t.result()!.coaching!.map(c => c.tick)).toEqual([100, 133]);
  });
});
