import { PixelBuffer } from '../pixel';
import { ballPixels } from '../prototype/player';

/** The same nine-pixel oval as the held ball. The laces turn through the lit
 * face and round the back, leaving its dark outline and green ends alone. */
export function ovalAtlas() {
  const base = ballPixels();
  const { w, h } = base;
  const buf = new PixelBuffer(w * 4, h);
  const frames = [];
  for (let i = 0; i < 4; i++) {
    const x = i * w;
    frames.push({ name: String(i), x, y: 0, w, h });
    buf.blit(base, x, 0);
    if (i === 0) continue;
    buf.set(x + 4, 2, 0xffffff);
    if (i === 2) continue; // plain leather on the far side
    const y = i === 1 ? 3 : 1;
    buf.set(x + 3, y, 0x58736a);
    buf.set(x + 4, y, 0xb3c6b3);
    buf.set(x + 5, y, 0x58736a);
  }
  return { buf, frames };
}
