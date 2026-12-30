// src/match/aussie/lab/guernsey.ts — a club's guernsey on a hook, 22 × 24 px: what the menu and the
// curtain show a club by. Sleeveless, and the same six designs the men run out in.
import { PixelBuffer, shade } from '../../../art/pixel';
import type { Kit } from '../sheets';

const W = 22;
const H = 24;
const MID = (W - 1) / 2;

/** Half its width at each row, and the neck cut out of the top. */
const half = (y: number): number => (y < 8 ? 6.5 + y * 0.18 : y < 10 ? 8.5 : 9);
const cloth = (x: number, y: number): boolean => {
  const d = Math.abs(x - MID);
  if (x < 0 || x >= W || y < 1 || y >= H - 1 || d > half(y)) return false;
  return !(y < 6 && d < 3.6 - y * 0.45);
};

function colour(k: Kit, x: number, y: number): number {
  const d = Math.abs(x - MID);
  const edge = !cloth(x - 2, y) || !cloth(x + 2, y) || (y < 7 && d < 5.4 - y * 0.45);
  switch (k.design) {
    // Off his right shoulder, as he wears it.
    case 'sash': return Math.abs(x + 1.5 - y * 0.95) < 3 ? k.trim : k.main;
    case 'vee': return Math.abs(y - 13 + d * 0.95) < 2.6 ? k.trim : k.main;
    case 'hoops': return Math.floor((y + 1) / 4) % 2 ? k.trim : k.main;
    case 'stripes': return Math.floor((x + 1) / 4) % 2 ? k.trim : k.main;
    case 'yoke': return y < 9 ? k.trim : k.main;
    case 'plain': return edge ? k.trim : k.main;
  }
}

export function paintGuernsey(k: Kit): PixelBuffer {
  const b = new PixelBuffer(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (cloth(x, y)) {
      const fold = x > MID + 5 || y > H - 4 ? 0.82 : x < MID - 5 ? 1.12 : 1;
      b.set(x, y, shade(colour(k, x, y), fold));
    } else if (cloth(x - 1, y) || cloth(x + 1, y) || cloth(x, y - 1) || cloth(x, y + 1)) b.set(x, y, 0x0b1220);
  }
  return b;
}

/** Any picture as a canvas on the page, `scale` CSS px to each of its own. */
export function onPage(b: PixelBuffer, scale: number, cls = ''): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = b.w;
  c.height = b.h;
  c.className = cls;
  c.setAttribute('aria-hidden', 'true');
  c.style.cssText = `width:${b.w * scale}px;height:${b.h * scale}px;image-rendering:pixelated`;
  c.getContext('2d')?.putImageData(new ImageData(new Uint8ClampedArray(b.data), b.w, b.h), 0, 0);
  return c;
}
