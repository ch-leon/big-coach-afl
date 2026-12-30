import { expect, it } from 'vitest';
import { CallerCGeneral } from '../../src/fx/callerCGeneral';
import { situationClips, situationPicks } from '../../src/fx/callerCSituations';
import { MID_Y } from '../../src/match/core/field';
import type { Side, SimEvent } from '../../src/match/core/snapshot';
import manifest from '../../scripts/caller-c-lines.json';

const caller = () => new CallerCGeneral(2, 9, {
  event: 'conversion:good', contactEvent: 'caller:hit',
  situations: { handling: 'towel', penalties: 'trilogy', lead: 'ladder', miss: 'tuesday' },
});
function frame(tick: number, half = 1, events: SimEvent[] = []) {
  return { tick, clock: { half, minute: half === 1 ? 1 : 10, seconds: 0, siren: false, finished: false },
    events, score: { home: 24, away: 0 } };
}
function whistle(tick: number, side: Side, kind: 'scrum' | 'penalty', half = 1) {
  return frame(tick, half, [{ tick, kind, side, text: '', detail: kind === 'scrum' ? 'knock-on' : 'offside' }]);
}

it('reserves three spaced opportunities per half including silent replay and the trophy line', () => {
  const g = caller();
  expect(g.choose('step', frame(1))).toEqual({ reaction: 'step' });
  expect(g.choose('caller:hit', frame(400))).toBeUndefined();
  expect(g.choose('caller:hit', frame(401))).toEqual({ reaction: 'contact' });
  expect(g.choose('tackle:cover', frame(801))).toEqual({ reaction: 'cover' });
  expect(g.choose('try', frame(1201), { payoff: true })).toBeUndefined();
  expect(g.choose('kickoff', frame(1601, 2), { finals: { opening: 'semi', side: 'home' } })).toEqual({ opener: 'shelf' });
  expect(g.choose('step', frame(2001, 2))).toBeUndefined();
  expect(g.choose('try', frame(2001, 2), { payoff: true })).toEqual({ payoff: true });
  expect(g.choose('conversion:good', frame(2401, 2))).toEqual({ conversionJoke: true });
  expect(g.choose('scrum:knock-on', frame(2801, 2), undefined, 'cheeky')).toBeUndefined();
});

it('counts only confirmed knock-on scrums for the same team in this half', () => {
  const g = caller();
  const call = (tick: number, side: Side, half = 1) => g.choose('scrum:knock-on', whistle(tick, side, 'scrum', half));
  expect(call(100, 'home')?.situation).toBeUndefined();
  expect(call(100, 'home')?.situation).toBeUndefined();
  expect(call(600, 'away')?.situation).toBeUndefined();
  expect(call(1100, 'home', 2)?.situation).toBeUndefined();
  expect(call(1600, 'home', 2)).toEqual({ situation: 'towel' });
  expect(call(2100, 'home', 2)).toBeUndefined();
});

it('waits for the third consecutive penalty by one team, respecting changes of offender and half', () => {
  const g = caller();
  const call = (tick: number, side: Side, half = 1) => g.choose('penalty:offside', whistle(tick, side, 'penalty', half));
  expect(call(1, 'away')).toBeUndefined();
  expect(call(2, 'away')).toBeUndefined();
  expect(call(3, 'home')).toBeUndefined();
  expect(call(4, 'home')).toBeUndefined();
  expect(call(5, 'home', 2)).toBeUndefined();
  expect(call(6, 'home', 2)).toBeUndefined();
  expect(call(7, 'home', 2)).toEqual({ situation: 'trilogy' });
  expect(call(407, 'home', 2)).toBeUndefined();
});

it('requires the actual missed conversion decision near the posts', () => {
  const miss = (offset: number, tick = 200, good = false) => ({ ...frame(200),
    conversion: { toward: -1 as const, spot: { x: 10, y: MID_Y + offset }, decision: { tick, good } } });
  const g = caller();
  for (const invalid of [frame(200), miss(6.1), miss(-7), miss(1, 199), miss(1, 200, true)]) {
    expect(g.choose('conversion:missed', invalid)).toBeUndefined();
  }
  expect(g.choose('conversion:missed', miss(-6))).toEqual({ situation: 'tuesday' });
});

it('requires the leading team to convert at least 24 points clear', () => {
  const convert = (side: Side, lead: number) => ({ ...frame(200, 1, [{ tick: 200, kind: 'conversion', detail: 'good', side, text: '' }]),
    score: { home: lead, away: 0 } });
  expect(caller().choose('conversion:good', convert('away', 24))?.situation).toBeUndefined();
  expect(caller().choose('conversion:good', convert('home', 23))?.situation).toBeUndefined();
  expect(caller().choose('conversion:good', convert('home', 24))).toEqual({ situation: 'ladder' });
});

it('does not joke about a penalty with an injury, a bin, in extra time or in a close finish', () => {
  for (const kind of ['injury', 'sin-bin', 'coach-call', 'scuffle', 'close', 'extra', 'straight']) {
    const g = caller();
    const half = kind === 'extra' ? 3 : 2;
    for (const tick of [1, 2]) g.choose('penalty:offside', whistle(tick, 'home', 'penalty', half));
    const picture = whistle(3, 'home', 'penalty', half);
    if (kind === 'close') { picture.score.home = 6; picture.clock.minute = 17; }
    else if (kind !== 'extra' && kind !== 'straight') picture.events.push({ kind, tick: 3, text: '' });
    expect(g.choose('penalty:offside', picture, undefined, kind === 'straight' ? 'straight' : undefined)).toBeUndefined();
  }
});

it('rotates all eight recordings without using the match RNG', () => {
  const seen = new Set<string>();
  for (let seed = 0; seed < 128; seed++) {
    const options = situationPicks(seed);
    expect(options).toEqual(situationPicks(seed));
    expect(Object.keys(options)).toHaveLength(2);
    for (const id of Object.values(options)) seen.add(id);
  }
  expect(seen).toEqual(new Set(situationClips));
  expect(seen).toEqual(new Set(manifest.situations.map(c => c.key)));
});
