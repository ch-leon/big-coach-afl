// src/match/aussie/view/venue/lines.ts — the white lines, asked one point at a time: is there paint here?
// Every line is worked out from ground.ts's geometry as a distance, never plotted as dots, so it steps as
// evenly at the pocket as on the wing and lies exactly where the sim says out is. Pure.
import { ARC, CENTRE, HALF_GOAL, HALF_MOUTH, LENGTH } from '../../ground';
import { lettering, STROKE } from './letters';
import { A, B, CIRCLE, GATE, GOAL_SQUARE, INNER_CIRCLE, SQUARE } from './plan';

/** Half the width of a painted line, metres, and of the boundary. */
const HALF = 0.085;
const BOUNDARY = 0.125;

const near = (v: number, at: number, half = HALF): boolean => Math.abs(v - at) < half;

/** On a white line? */
export function lined(x: number, y: number): boolean {
  const dx = x - CENTRE.x;
  const dy = y - CENTRE.y;
  const ay = Math.abs(dy);
  // From here on, both ends are one.
  const end = Math.min(x, LENGTH - x);
  // The boundary: the oval, then straight across the mouth of the goals.
  if (end < BOUNDARY && end > -BOUNDARY && ay <= HALF_MOUTH + BOUNDARY) return true;
  const v = Math.sqrt((dx / A) ** 2 + (dy / B) ** 2);
  const out = v - 1;
  if (out > -0.02) {
    // How steeply the oval's own number climbs here, so the line is as wide all the way round.
    const slope = Math.sqrt((dx / (A * A)) ** 2 + (dy / (B * B)) ** 2) / v;
    if (Math.abs(out / slope) < BOUNDARY && end > 0) return true;
  }
  const inside = out < 0 && end > 0;
  if (!inside) {
    // Two short marks across the line where the bench runs men on and off.
    return dy < 0 && out > 0 && y > CENTRE.y - B - GATE.deep && near(Math.abs(x - GATE.x), GATE.half);
  }
  if (end < GOAL_SQUARE.deep + HALF && ay < HALF_GOAL + HALF) return near(end, GOAL_SQUARE.deep) || near(ay, HALF_GOAL);
  const arc = Math.sqrt(end * end + dy * dy);
  if (near(arc, ARC)) return true;
  const ax = Math.abs(dx);
  if ((near(ax, SQUARE) && ay < SQUARE + HALF) || (near(ay, SQUARE) && ax < SQUARE + HALF)) return true;
  const r = Math.sqrt(dx * dx + dy * dy);
  return near(r, CIRCLE) || near(r, INNER_CIRCLE) || (r < CIRCLE && near(dx, 0, 0.06));
}

/** The number on the arc, either side of the ground at both ends, the right way up for the camera. */
const FIFTY = lettering('50');
const FIFTY_TALL = 2.5;
const FIFTY_WIDE = 4;
const FIFTIES = [0, LENGTH].flatMap((goal) => [-1, 1].map((s) => ({
  x: goal === 0 ? 21.4 : LENGTH - 21.4, y: CENTRE.y + s * 26,
})));
export function fifty(x: number, y: number): boolean {
  for (const f of FIFTIES) {
    const u = (f.y - y) / FIFTY_WIDE + 0.5;
    const v = (x - f.x) / FIFTY_TALL + 0.5;
    if (u > 0 && u < 1 && v > 0 && v < 1) return FIFTY.dist(u * FIFTY.w, v * FIFTY.h) < STROKE;
  }
  return false;
}
