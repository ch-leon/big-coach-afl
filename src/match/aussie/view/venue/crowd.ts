// src/match/aussie/view/venue/crowd.ts — how they take it. The faces, shirts and poses are the family's own
// (art/match/crowd.ts); this reads the game for them: who has just done something, whose people have their
// heads in their hands, and whether there is a ball up there worth looking at. A pure function of the
// snapshot and the events so far, so a pause, a seek or a replay finds the same crowd in the same mood.
import { buildCrowdAtlas, crowdShirts, type CrowdMood, type CrowdView } from '../../../../art/match/crowd';
import { kitFromColors } from '../../../../art/match/kit';
import { otherSide, type Side } from '../../ground';
import type { AussieEvent, AussieSnapshot } from '../../snapshot';
import type { ClubPaint, VenueOptions } from '../contracts';
import { GRADES, lightAt, tintBuffer } from './light';

type Atlas = ReturnType<typeof buildCrowdAtlas>;
let kept: { key: string; front?: Atlas; back?: Atlas } = { key: '' };
const hex = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;
/** Everybody in every pose, seen from one side, in these clubs' shirts and this light. The last lot is kept: it is painted with the ground, and wanted when the ground goes up. */
export function crowdAtlas(o: VenueOptions, view: CrowdView): Atlas {
  const key = JSON.stringify([o.home, o.away, o.weather]);
  if (kept.key !== key) kept = { key };
  const had = kept[view];
  if (had) return had;
  const kit = (c: ClubPaint, who: string) => kitFromColors([hex(c.main), hex(c.trim)], who);
  const atlas = buildCrowdAtlas(crowdShirts(kit(o.home, 'home'), kit(o.away, 'away')), view);
  const grade = GRADES[o.weather];
  if (grade) tintBuffer(atlas.buf, lightAt(grade, 50, view === 'front' ? -4 : 80));
  return (kept[view] = atlas);
}

/** What a thing is worth to the side that did it, what it costs the other, and how long it lasts in ticks. */
function worth(e: AussieEvent): { up: number; down: number; ticks: number } | null {
  switch (e.kind) {
    case 'goal': return { up: 1, down: 0.95, ticks: 130 };
    case 'behind': return { up: 0.3, down: 0.12, ticks: 44 };
    case 'mark': return e.grab ? { up: 0.95, down: 0.35, ticks: 84 } : e.contested ? { up: 0.55, down: 0.1, ticks: 46 } : e.inside50 ? { up: 0.5, down: 0.15, ticks: 46 } : null;
    case 'spoil': return { up: 0.32, down: 0, ticks: 28 };
    case 'tackle': return e.away ? null : { up: 0.42, down: 0, ticks: 32 };
    case 'run-bounce': return { up: 0.3, down: 0, ticks: 24 };
    case 'clearance': return { up: 0.25, down: 0, ticks: 22 };
    default: return null;
  }
}
/** The siren goes on longer than anything. */
const SIREN = 400;
export const MEMORY = SIREN;

export function crowdMood(s: AussieSnapshot, past: readonly AussieEvent[]): CrowdMood {
  const up: Record<Side, number> = { home: 0, away: 0 };
  const down: Record<Side, number> = { home: 0, away: 0 };
  for (let i = past.length - 1; i >= 0; i--) {
    const e = past[i]!;
    const age = s.tick - e.tick;
    if (age < 0) continue;
    if (age > MEMORY) break;
    if (e.kind === 'end') {
      const lead = s.score.home.goals * 6 + s.score.home.behinds - s.score.away.goals * 6 - s.score.away.behinds;
      const left = 1 - (age / SIREN) ** 2;
      if (lead) { const won: Side = lead > 0 ? 'home' : 'away'; up[won] = Math.max(up[won], left); down[otherSide(won)] = Math.max(down[otherSide(won)], 0.7 * left); }
      continue;
    }
    const w = worth(e);
    if (!w || !e.side || age > w.ticks) continue;
    const left = 1 - (age / w.ticks) ** 2;
    up[e.side] = Math.max(up[e.side], w.up * left);
    down[otherSide(e.side)] = Math.max(down[otherSide(e.side)], w.down * left);
  }
  const b = s.ball;
  const high = b.kind === 'air' && ((b.what === 'kick' && b.peak > 3) || b.what === 'shot');
  // On their feet while somebody lines one up.
  return { home: up.home, away: up.away, groan: down, up: high ? 1 : 0, rise: s.shot ? 0.35 : 0 };
}
