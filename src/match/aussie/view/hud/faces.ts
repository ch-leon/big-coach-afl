// src/match/aussie/view/hud/faces.ts — his face for his magnet and his card: head and shoulders out of the
// same picture the ground draws him with, so the man on the board is the man out there. Painted the first
// time he is asked for and kept.
import type { Side } from '../../ground';
import { anchorsOf, footballerTeam, FRAME_W, ORIGIN_X, ORIGIN_Y, FOOTBALLER_SCALE, paintFootballer, type Footballer, type FootPicture } from '../art/footballer/index';
import type { Teams } from './host';

/** His face, as a new node each time. */
export type FaceOf = (side: Side, place: number) => HTMLElement;

/** Texels across the round, and how much of it is over the crown of his head. */
const ACROSS = 42;
const OVER = 3;
const LOOKING: FootPicture = { anim: 'idle', frame: 0, view: 'front', left: false, ball: false, tired: 0 };

function paint(f: Footballer): ImageData {
  const p = paintFootballer(f, LOOKING);
  const { head } = anchorsOf(f, LOOKING);
  const x0 = Math.round(ORIGIN_X + head.x / FOOTBALLER_SCALE - ACROSS / 2);
  const y0 = Math.round(ORIGIN_Y - head.up / FOOTBALLER_SCALE - OVER);
  const out = new ImageData(ACROSS, ACROSS);
  for (let y = Math.max(0, -y0); y < ACROSS; y++) {
    const from = ((y + y0) * FRAME_W + x0) * 4;
    out.data.set(p.data.subarray(from, from + ACROSS * 4), y * ACROSS * 4);
  }
  return out;
}

export function facesOf(teams: Teams): FaceOf {
  const cast: Partial<Record<Side, Footballer[]>> = {};
  const kept = new Map<string, ImageData>();
  return (side, place) => {
    const key = `${side}${place}`;
    let face = kept.get(key);
    if (!face) {
      cast[side] ??= footballerTeam(teams[side], side);
      kept.set(key, (face = paint(cast[side]![place]!)));
    }
    const c = document.createElement('canvas');
    c.width = c.height = ACROSS;
    c.getContext('2d')!.putImageData(face, 0, 0);
    return c;
  };
}
