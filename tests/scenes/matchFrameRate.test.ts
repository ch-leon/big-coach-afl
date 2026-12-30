import { EventEmitter } from 'node:events';
import { expect, it, vi } from 'vitest';
import { matchFrameRate } from '../../src/scenes/matchFrameRate';

function rig(saving = () => false) {
  const step = vi.fn((_time: number, _delta: number) => {});
  const loop = { callback: step as (time: number, delta: number) => void };
  const scale = new EventEmitter();
  const canvas = new EventTarget();
  let covered = true;
  const stop = matchFrameRate({ loop, scale, canvas }, () => covered, saving);
  const frame = (time: number) => loop.callback(time, 16);
  return { step, loop, scale, canvas, stop, frame, cover: (value: boolean) => { covered = value; } };
}

it('draws the field twice per second behind Pause and Settings, returning on the next frame', () => {
  const { step, frame, cover } = rig();
  for (let i = 0; i < 60; ++i) frame(i * 1000 / 60);
  expect(step).toHaveBeenCalledTimes(2);
  cover(false);
  frame(994);
  expect(step).toHaveBeenLastCalledWith(994, 16);
  frame(1010);
  expect(step).toHaveBeenCalledTimes(4);
});

it('redraws after a resize or graphics restore and hands the clock back on teardown', () => {
  const { step, loop, frame, scale, canvas, stop } = rig();
  frame(0);
  frame(16);
  scale.emit('resize');
  frame(32);
  frame(48);
  canvas.dispatchEvent(new Event('webglcontextrestored'));
  frame(64);
  expect(step.mock.calls.map(c => c[0])).toEqual([0, 32, 64]);
  stop();
  expect(loop.callback).toBe(step);
  expect(scale.listenerCount('resize')).toBe(0);
});

it('never overwrites a later owner of the clock', () => {
  const { loop, stop } = rig();
  const next = vi.fn();
  loop.callback = next;
  stop();
  expect(loop.callback).toBe(next);
});

it.each([60, 90, 120])('Battery Saver draws about 30 times on a %i Hz display and forwards all play time', hz => {
  const { loop, step, cover } = rig(() => true);
  cover(false);
  for (let i = 0; i <= hz; ++i) loop.callback(Math.round(i * 1000 / hz), i ? 1000 / hz : 0);
  expect(step).toHaveBeenCalledTimes(31); // opening frame plus a second
  expect(step.mock.calls.reduce((total, [, delta]) => total + delta, 0)).toBeCloseTo(1000);
});

it('does not slow an already slow display or burst to make up for a missed draw', () => {
  const { step, frame, cover } = rig(() => true);
  cover(false);
  for (const time of [0, 50, 100, 550, 556, 564, 585]) frame(time);
  expect(step.mock.calls.map(c => c[0])).toEqual([0, 50, 100, 550, 585]);
});

it('changes on resuming from Settings and drops elapsed time from behind the menu', () => {
  let saving = false;
  const { step, frame, cover } = rig(() => saving);
  cover(false);
  frame(0); frame(16);
  cover(true);
  frame(32); frame(48); frame(64);
  saving = true;
  cover(false);
  frame(80); frame(96); frame(113);
  expect(step.mock.calls).toEqual([[0, 16], [16, 16], [32, 16], [80, 16], [113, 32]]);
  saving = false;
  frame(129);
  expect(step).toHaveBeenLastCalledWith(129, 16);
});
