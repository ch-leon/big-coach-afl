import { watchPageVisibility } from './pageVisibility';

interface GameClock {
  loop: { running: boolean; sleep(): void; wake(): void; resetDelta(): void };
  events: { once(event: string, fn: () => void): void };
}

/** Phaser's visibility pause resets timing but leaves drawing up to the browser.
 * Share one sleep between the rotate card and the page so neither wakes the other. */
export function guardGameLoop(game: GameClock, blocked: () => boolean): () => void {
  const { loop } = game;
  let hidden = false;
  let asleep = false;
  let destroyed = false;
  const sync = (): void => {
    if (destroyed) return;
    if (hidden || blocked()) {
      if (!loop.running) return;
      asleep = true;
      loop.sleep();
    } else if (asleep) {
      asleep = false;
      // wake() runs a step immediately, sometimes before Phaser's visibility listener.
      loop.resetDelta();
      loop.wake();
    }
  };
  const stop = watchPageVisibility(away => { hidden = away; sync(); });
  // Phaser starts the loop just after 'ready'. Cover both a synchronous boot
  // and one still waiting on textures, before either paints its first frame.
  queueMicrotask(sync);
  game.events.once('ready', () => queueMicrotask(sync));
  game.events.once('destroy', () => { destroyed = true; stop(); });
  return sync;
}
