// #2031. Only the lettering that fits on the boards goes to the art worker.
import { mix, shade } from '../pixel';
import { drawText, textWidth } from './font';
import type { Canvas3D } from './iso3d';
import { luminance, OUTLINE, type Kit } from './kit';

export type VenueSigns =
  | { kind: 'host'; club: string; ground: string }
  | { kind: 'neutral'; home: string; away: string };

export const NAMEBOARD_W = 204;
const LETTER_LIMIT = 24;

/** Keep the full club name. Longer ground names keep the place and last word,
 * with initials in between. The original spelling stays in the save. */
export function venueLetters(name = ''): string {
  const words = name.normalize('NFKD').replace(/\p{M}/gu, '').toUpperCase()
    .replace(/[‘’]/g, "'").replace(/[^A-Z0-9'-]+/g, ' ').trim();
  if (!/[A-Z0-9]/.test(words)) return '';
  if (words.length <= LETTER_LIMIT) return words;
  const parts = words.split(' ');
  const last = parts.pop()!;
  if (!parts.length || last.length >= LETTER_LIMIT - 1) return last.slice(0, LETTER_LIMIT);
  const place = parts.shift()!;
  const initials = parts.map(word => word[0]).join('');
  const first = initials ? `${place} ${initials}` : place;
  return `${first.slice(0, LETTER_LIMIT - 1 - last.length).trimEnd()} ${last}`;
}

/** One scarf on the rail, or the same colours on a nameboard with two posts.
 * The 2:1 shear follows the hoardings. Keep the letters clear even when a
 * manager has chosen two near-identical colours for the jersey and trim. */
export function paintNameboard(
  cv: Canvas3D, centre: { x: number; y: number }, direction: 1 | -1, kit: Kit, letters: string, posts = 0,
): void {
  const width = NAMEBOARD_W;
  const height = posts ? 22 : 18;
  const x0 = Math.round(centre.x) - width / 2;
  const foot = (x: number): number => Math.round(centre.y) + direction * Math.floor((x - width / 2) / 2);
  const paper = 0xfffae6;
  const tone = luminance(kit.jersey);
  const light = tone > 136;
  const ink = light ? OUTLINE : paper;
  // Mid-tones need a little more contrast under the wet dusk grade.
  const face = mix(kit.jersey, light ? paper : OUTLINE, Math.abs(tone - 136) < 45 ? 0.55 : 0.35);
  if (posts) {
    for (const x of [14, width - 17]) {
      cv.buf.fillRect(x0 + x, foot(x), 4, posts, OUTLINE);
      cv.buf.fillRect(x0 + x, foot(x), 2, posts, 0xb59a73);
    }
  }
  for (let x = 0; x < width; x++) {
    const end = Math.min(x, width - 1 - x);
    const top = foot(x) - height;
    cv.buf.fillRect(x0 + x, top, 1, height, OUTLINE);
    if (!end) continue;
    cv.buf.fillRect(x0 + x, top + 1, 1, height - 2, face);
    cv.buf.set(x0 + x, top + 1, mix(kit.trim, paper, 0.24));
    cv.buf.set(x0 + x, foot(x) - 2, shade(kit.trim, 0.8));
    // Two inward chevrons, with a slim piping stripe between them.
    if (end < 18) {
      for (let y = 2; y < height - 2; y++) {
        const stripe = end + Math.floor(Math.abs(y - height / 2) / 2);
        if (stripe < 9 || stripe === 14) cv.buf.set(x0 + x, top + y, stripe < 5 ? kit.jersey : kit.trim);
        if (stripe === 10) cv.buf.set(x0 + x, top + y, ink);
      }
    }
  }
  // Tighten the tracking to one pixel for the longest names.
  const tight = letters.length > 21;
  const run = 2 * textWidth(letters) - (tight ? letters.length - 1 : 0);
  const start = Math.floor((width - run) / 2);
  drawText(letters, (gx, gy) => {
    const left = start + 2 * gx - (tight ? Math.floor(gx / 4) : 0);
    for (let x = left; x < left + 2; x++) {
      cv.buf.fillRect(x0 + x, foot(x) - height / 2 - 5 + 2 * gy, 1, 2, ink);
    }
  });
}
