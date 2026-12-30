// src/match/aussie/view/project.ts — metres on the grass to world pixels and back: the family's 2:1
// iso, the same along the ground as across it. +x (the way home kicks) runs down and right, +y down and
// left, height straight up. Everything drawn goes through here: turf, posts, stands, men, ball and
// marks. Nobody writes a 10, a 5 or a 14 of their own.
import type { Vec } from '../../core/vec';

/** World pixels for a metre: right and down for x, left and down for y, and up for height. */
export const PX_X = 10;
export const PX_Y = 5;
export const LIFT_PX = 14;

export const toWorld = (x: number, y: number, z = 0): Vec => ({ x: (x - y) * PX_X, y: (x + y) * PX_Y - z * LIFT_PX });
export const toField = (wx: number, wy: number): Vec => ({ x: (wx / PX_X + wy / PX_Y) / 2, y: (wy / PX_Y - wx / PX_X) / 2 });
/** A direction on the grass as it is seen on screen (not unit length). */
export const dirOnScreen = (d: Vec): Vec => ({ x: (d.x - d.y) * PX_X, y: (d.x + d.y) * PX_Y });
/** Who stands in front: nearer the camera is greater. */
export const depthOf = (at: Vec): number => (at.x + at.y) * PX_Y;
