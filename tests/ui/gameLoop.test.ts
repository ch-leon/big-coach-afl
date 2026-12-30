import { EventEmitter } from 'node:events';
import { afterEach, expect, it, vi } from 'vitest';
import { guardGameLoop } from '../../src/ui/gameLoop';

afterEach(() => vi.unstubAllGlobals());

function rig(running = true, initiallyHidden = false) {
  const win = new EventTarget();
  const doc = Object.assign(new EventTarget(), { visibilityState: initiallyHidden ? 'hidden' : 'visible' });
  vi.stubGlobal('window', win);
  vi.stubGlobal('document', doc);
  const loop = {
    running,
    sleep: vi.fn(() => { loop.running = false; }),
    wake: vi.fn(() => { loop.running = true; }),
    resetDelta: vi.fn(),
  };
  const events = new EventEmitter();
  let portrait = false;
  const sync = guardGameLoop({ loop, events }, () => portrait);
  const rotate = (upright: boolean) => { portrait = upright; sync(); };
  const hide = (hidden: boolean) => {
    doc.visibilityState = hidden ? 'hidden' : 'visible';
    doc.dispatchEvent(new Event('visibilitychange'));
  };
  return { loop, events, win, rotate, hide };
}

it('stops immediately, ignores a rotation while hidden and never catches up time away', () => {
  const { loop, rotate, hide } = rig();
  hide(true);
  expect(loop.running).toBe(false);
  rotate(true);
  rotate(false);
  expect(loop.wake).not.toHaveBeenCalled();
  hide(false);
  expect(loop.resetDelta).toHaveBeenCalledBefore(loop.wake);
  expect(loop.wake).toHaveBeenCalledOnce();
  hide(false);
  expect(loop.wake).toHaveBeenCalledOnce();
});

it('holds through a history restore into portrait and cleans up when destroyed', () => {
  const { loop, events, win, hide, rotate } = rig();
  win.dispatchEvent(new Event('pagehide'));
  expect(loop.running).toBe(false);
  hide(false);
  expect(loop.running).toBe(false);
  rotate(true);
  win.dispatchEvent(new Event('pageshow'));
  expect(loop.running).toBe(false);
  rotate(false);
  expect(loop.running).toBe(true);
  events.emit('destroy');
  hide(true);
  expect(loop.running).toBe(true);
});

it('handles a hidden boot without starting a clock another owner stopped', async () => {
  const { loop, events, hide } = rig(false, true);
  await Promise.resolve();
  hide(false);
  expect(loop.wake).not.toHaveBeenCalled();
  hide(true);
  events.emit('ready');
  loop.running = true;
  await Promise.resolve();
  expect(loop.running).toBe(false);
  hide(false);
  expect(loop.running).toBe(true);
});

it('sleeps immediately after boot in portrait and leaves a landscape boot running', async () => {
  const upright = rig();
  upright.rotate(true);
  const sideways = rig();
  await Promise.resolve();
  expect(upright.loop.running).toBe(false);
  expect(sideways.loop.running).toBe(true);
});

it('rechecks orientation after ready, including a turn before the first frame', async () => {
  for (const turn of [true, false]) {
    const { loop, rotate, events } = rig(false);
    rotate(true);
    await Promise.resolve();
    events.emit('ready');
    if (turn) rotate(false);
    loop.running = true;
    await Promise.resolve();
    expect(loop.running).toBe(turn);
  }
});
