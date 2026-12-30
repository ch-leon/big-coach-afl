// src/match/aussie/view/venue/look.ts — the colours of the day. Each weather is a short ramp of greens laid
// out by hand from deep shade to full sun, which the turf picks from by number, so the grass is always one
// of a dozen painted tones and never a gradient. Pure.
import { mix } from '../../../../art/pixel';
import type { Weather } from '../contracts';

export interface Look {
  /** The oval, and the rougher paddock outside it: darkest to lightest. */
  turf: readonly number[];
  rough: readonly number[];
  /** Where feet have been: thin grass, straw, dirt, mud. */
  worn: readonly number[];
  gravel: readonly number[];
  line: number;
  /** How far the wear has got. */
  wear: number;
  /** What a shadow does to what it lies on, by channel. */
  shade: readonly [number, number, number];
  /** Sun or none: how much lighter one side of the ground is than the other, in tones. */
  sun: number;
}

/** A few key colours stretched into `n` tones. */
function ramp(keys: readonly number[], n: number): number[] {
  return Array.from({ length: n }, (_, i) => {
    const at = (i / (n - 1)) * (keys.length - 1);
    const k = Math.min(keys.length - 2, Math.floor(at));
    return mix(keys[k]!, keys[k + 1]!, at - k);
  });
}
/** Tones in a ramp. */
export const TONES = 21;

const LOOKS: Readonly<Record<Weather, Look>> = {
  fine: {
    turf: ramp([0x24583a, 0x2f6e3c, 0x3f863f, 0x529c43, 0x69b14a, 0x86c455, 0xa8d46a], TONES),
    rough: ramp([0x33553a, 0x44683d, 0x5a7d42, 0x73924a, 0x8da656, 0xaaba6a], TONES),
    worn: [0x7f9a48, 0x9d9d52, 0xb39a5d, 0x9a7b4a],
    gravel: [0x9d7f5c, 0xb29068, 0xc4a377, 0xd3b689],
    line: 0xfbfbf2, wear: 1, shade: [0.6, 0.7, 0.82], sun: 1,
  },
  dusk: {
    turf: ramp([0x24583a, 0x2f6e3c, 0x3f863f, 0x529c43, 0x69b14a, 0x86c455, 0xa8d46a], TONES),
    rough: ramp([0x33553a, 0x44683d, 0x5a7d42, 0x73924a, 0x8da656, 0xaaba6a], TONES),
    worn: [0x7f9a48, 0x9d9d52, 0xb39a5d, 0x9a7b4a],
    gravel: [0x9d7f5c, 0xb29068, 0xc4a377, 0xd3b689],
    line: 0xfbfbf2, wear: 1, shade: [0.78, 0.82, 0.9], sun: 0,
  },
  rain: {
    turf: ramp([0x1f4d38, 0x28603b, 0x34743f, 0x438744, 0x55994a, 0x6cab54, 0x88bc66], TONES),
    rough: ramp([0x2c4b38, 0x3a5c3b, 0x4c6e40, 0x5f8047, 0x769251, 0x90a463], TONES),
    worn: [0x647f42, 0x77763f, 0x7a6543, 0x5d4a35],
    gravel: [0x73604b, 0x856f55, 0x967e60, 0xa68d6d],
    line: 0xeaf0ea, wear: 1.45, shade: [0.84, 0.88, 0.94], sun: 0,
  },
};
export const lookOf = (w: Weather): Look => LOOKS[w];

/** A colour in the shade of something. */
export function shaded(c: number, s: readonly [number, number, number]): number {
  return (Math.round(((c >> 16) & 255) * s[0]) << 16) | (Math.round(((c >> 8) & 255) * s[1]) << 8) | Math.round((c & 255) * s[2]);
}
