// src/match/aussie/lab/portrait.ts — one of the men, standing about, for the curtain and the first-day
// card: the stage's own picture of him, trimmed to what is painted.
import { PixelBuffer } from '../../../art/pixel';
import type { TeamSheet } from '../sheets';
import type { Side } from '../ground';
import { footballerTeam, paintFootballer, type FootAnim } from '../view/art/footballer';
import { onPage } from './guernsey';

export function portrait(team: TeamSheet, side: Side, place: number, o: { anim: FootAnim; frame?: number; ball?: boolean; left?: boolean; scale: number }): HTMLCanvasElement {
  const p = paintFootballer(footballerTeam(team, side)[place]!, { anim: o.anim, frame: o.frame ?? 0, view: 'front', left: o.left ?? false, ball: o.ball ?? false, tired: 0 });
  let [x0, y0, x1, y1] = [p.w, p.h, 0, 0];
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (p.data[(y * p.w + x) * 4 + 3]) {
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x + 1);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y + 1);
  }
  const out = new PixelBuffer(x1 - x0, y1 - y0);
  for (let y = 0; y < out.h; y++) out.data.set(p.data.subarray(((y + y0) * p.w + x0) * 4, ((y + y0) * p.w + x1) * 4), y * out.w * 4);
  return onPage(out, o.scale);
}
