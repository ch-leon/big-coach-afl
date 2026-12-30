import { describe, expect, it } from 'vitest';
import type { Side, SimEvent, Snapshot } from '../../../src/match/core/snapshot';
import { HighlightIndex, matchesClip } from '../../../src/match/view/fullTimeHighlights';
import { REPLAY_TICKS } from '../../../src/match/view/replay';
import { NINES } from '../../../src/match/league/rules';

function scene(tick: number, kind: string, side: Side = 'home', more: Partial<SimEvent> = {}): Snapshot {
  return {
    tick, label: '', score: { home: 0, away: 0 },
    players: [{ side, slot: 0, who: 'p', x: 0, y: 0, headX: 1, speed: 0, pose: 'run' }],
    ball: { x: 0, y: 0, lift: 0, holder: null },
    clock: { half: 2, seconds: 132, minute: 4, siren: false, finished: false },
    events: [{ kind, side, slot: 0, playerId: 'p', player: 'Cruz Goalby', text: '', tick, ...more }],
  };
}

describe('the full-time selection', () => {
  it('lets an away stop win at nil-all, gives the other two moments their own windows and keeps no pictures', () => {
    const index = new HighlightIndex();
    const stop = scene(600, 'held-up', 'away');
    stop.events.push({ tick: 600, kind: 'handover', text: '' });
    for (const s of [scene(20, 'big-hit'), scene(300, '40-20'), stop, scene(800, 'big-hit')]) index.note(s, s.score);
    const clips = index.finish(810);
    expect(clips.map(c => [c.title, c.tick, c.side, c.why])).toEqual([
      ['Play of the match', 600, 'away', 'Held up on the last'],
      ['Magic', 300, 'home', '40/20 to keep the ball'],
      ['Hit', 20, 'home', 'Drives him backwards'],
    ]);
    expect(index.finish(810)).toEqual([]);
    expect(JSON.stringify(clips)).not.toContain('players');
  });

  it('gives golden point priority and collapses an entire run and intersecting windows', () => {
    const index = new HighlightIndex();
    const early = scene(50, 'regather', 'home', { detail: 'contest' });
    const score = scene(400, 'try', 'home', { detail: 'bonus' });
    score.score!.home = NINES.bonusTryPoints;
    const kick = scene(1030, 'field-goal', 'away', { detail: 'good' });
    kick.clock!.half = 3;
    kick.score!.away = NINES.fieldGoalPoints;
    index.note(early, early.score);
    index.note(score, early.score);
    expect(index.finish(500)).toMatchObject([{ tick: 400, why: 'Bonus try for the lead', to: 418 }]);
    const last = scene(950, 'big-hit');
    for (const s of [scene(514, 'tackle', 'home', { detail: 'ankle-tap' }), scene(720, '40-20'), last, kick]) index.note(s, last.score);
    const clips = index.finish(1040);
    expect(clips.map(c => c.tick)).toEqual([1030, 514, 720]);
    expect(clips[0]).toMatchObject({ why: 'Field goal in golden point', side: 'away', to: 1030 });
    for (const c of clips) for (const other of clips) if (c !== other) expect(Math.abs(c.to - other.to)).toBeGreaterThan(REPLAY_TICKS);
  });

  it('omits routine tackles, missed kicks, unverified steps, stale players, unscored tries and recalled advantages', () => {
    const index = new HighlightIndex();
    for (const s of [
      scene(12, 'tackle'), scene(26, 'field-goal', 'away', { detail: 'missed' }), scene(40, 'step'),
      scene(50, 'try'), scene(60, 'big-hit', 'away', { playerId: 'old' }), scene(80, '40-20', 'home', { recalled: true }),
      scene(100, 'big-hit'), scene(102, 'penalty', 'away', { recalled: true, calledBackFrom: 98 }),
    ]) index.note(s, s.score);
    expect(index.finish(202)).toEqual([]);
  });

  it('accepts only complete clips containing the same action and actor, even at the opening or final tick', () => {
    const index = new HighlightIndex();
    const snap = scene(4, 'tackle', 'away', { detail: 'try-saver' });
    index.note(snap, snap.score);
    const [clip] = index.finish(6);
    expect(clip!.to).toBe(6);
    const frames = Array.from({ length: 7 }, (_, tick) => tick === 4 ? snap : scene(tick, 'play'));
    expect(matchesClip(clip!, frames)).toBe(true);
    expect(matchesClip(clip!, frames.slice(1))).toBe(false);
    snap.events[0]!.detail = 'ankle-tap';
    expect(matchesClip(clip!, frames)).toBe(false);
    snap.events[0]!.detail = 'try-saver';
    snap.players[0]!.who = 'sub';
    expect(matchesClip(clip!, frames)).toBe(false);
  });
});
