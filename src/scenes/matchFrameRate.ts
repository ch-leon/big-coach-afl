import type Phaser from 'phaser';
import { batterySaverOn } from '../ui/batterySaver';

const FRAME_MS = 1000 / 30;

type FrameClock = {
  loop: Pick<Phaser.Core.TimeStep, 'callback'>;
  scale: { on(event: string, fn: () => void): void; off(event: string, fn: () => void): void };
  canvas: EventTarget;
};

/** Pause holds the match already. During live play carry elapsed game time
 * into the next frame so drawing less often leaves the simulation rate alone. */
export function matchFrameRate(game: FrameClock, paused: () => boolean, saving = batterySaverOn): () => void {
  const { loop, scale, canvas } = game;
  const original = loop.callback;
  let backdropDue = -Infinity;
  let frameDue = -Infinity;
  let elapsed = 0;
  const reset = (): void => { backdropDue = frameDue = -Infinity; };
  const draw: typeof original = (time, delta) => {
    if (paused()) {
      elapsed = 0;
      frameDue = -Infinity;
      if (time < backdropDue) return;
      backdropDue = time + 500;
    } else {
      backdropDue = -Infinity;
      elapsed += delta;
      if (saving()) {
        // Follow the target cadence across 60, 90 and 120 Hz screens. Allow
        // rounded timestamps and skip missed deadlines after a long stall.
        if (time + 1 < frameDue) return;
        frameDue = (time - frameDue >= FRAME_MS ? time : frameDue) + FRAME_MS;
      } else frameDue = -Infinity;
      delta = elapsed;
      elapsed = 0;
    }
    original.call(loop, time, delta);
  };
  loop.callback = draw;
  scale.on('resize', reset);
  canvas.addEventListener('webglcontextrestored', reset);
  return () => {
    if (loop.callback === draw) loop.callback = original;
    scale.off('resize', reset);
    canvas.removeEventListener('webglcontextrestored', reset);
  };
}
