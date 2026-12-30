// src/match/aussie/view/venue/cars.ts — utes backed up to the pickets, wagons parked nose in, and what they
// brought in the back. Two ways round: tail to the fence at the far end so people can sit on the tailgate,
// nose to it on the near wing so the horn points at the umpire. Pure and seeded by the number plate.
import { mix, noise2, shade } from '../../../../art/pixel';
import { LIT, type VenueCanvas } from './canvas';
import type { ShadeMask } from './shadows';

export type CarKind = 'ute' | 'wagon' | 'sedan' | 'van';
/** `tail`: where the back of it points: along +x (at the far end, toward the play) or +y (at the camera's left). */
export interface Car { x: number; y: number; tail: 'x' | 'y'; kind: CarKind; seed: number; lights?: boolean }

export const CAR_W = 2;
export const CAR_L = 4.7;
/** How high you sit on a tailgate, pixels. */
export const TAILGATE_Z = 10;

const PAINTS = [0xf0ede2, 0x9e2f2a, 0x2d5f8e, 0xc9a14a, 0x4f7058, 0x8d97a0, 0x31414f, 0xb5613a, 0xd8d2bf, 0x6f8fa0] as const;
const TYRE = 0x20222a;
const GLASS = 0x34505f;
const GLINT = 0x8fb8c8;
const CHROME = 0xc9d0d3;

export const paintOf = (seed: number): number => PAINTS[(seed * 7) % PAINTS.length]!;

export function carShade(m: ShadeMask, c: Car): void {
  const [hx, hy] = c.tail === 'x' ? [CAR_L / 2, CAR_W / 2] : [CAR_W / 2, CAR_L / 2];
  m.box(c.x - hx, c.y - hy, c.x + hx, c.y + hy, 14);
}

export function paintCar(cv: VenueCanvas, car: Car): void {
  const c = paintOf(car.seed);
  const top = mix(c, 0xffffff, 0.22);
  // `l` runs from the nose to the tail, `w` across it.
  const wide = (l0: number, l1: number, w0: number, w1: number): readonly [number, number, number, number] => (car.tail === 'x'
    ? [car.x - CAR_L / 2 + l0, car.y - CAR_W / 2 + w0, car.x - CAR_L / 2 + l1, car.y - CAR_W / 2 + w1]
    : [car.x - CAR_W / 2 + w0, car.y - CAR_L / 2 + l0, car.x - CAR_W / 2 + w1, car.y - CAR_L / 2 + l1]);
  // The face in the sun is the one toward +y: the flank of a car lying along x, the tail of the other.
  const lit = car.tail === 'x' ? { flank: 1, tail: 0.68 } : { flank: 0.68, tail: 1 };
  type Face = (at: number, up: number) => number;
  const box = (l0: number, l1: number, w0: number, w1: number, z0: number, z1: number, roof: number, flank: Face, tail: Face): void => {
    const [x0, y0, x1, y1] = wide(l0, l1, w0, w1);
    const L: Face = (at, up) => { const v = flank(at - (car.tail === 'x' ? x0 : y0) + l0, up + z0); return v < 0 || v >= LIT ? v : shade(v, lit.flank); };
    const W: Face = (at, up) => { const v = tail(at - (car.tail === 'x' ? y0 : x0) + w0, up + z0); return v < 0 || v >= LIT ? v : shade(v, lit.tail); };
    cv.box(x0, y0, x1, y1, z0, z1, roof, car.tail === 'x' ? L : W, car.tail === 'x' ? W : L);
  };
  const deck = 15;
  const wheel = (l: number, up: number): number => {
    for (const at of [0.95, CAR_L - 0.95]) {
      const d = Math.hypot((l - at) * 11, (up - 4) * 1.05);
      if (d < 4.6) return d < 2 ? CHROME : TYRE;
      if (d < 5.6 && up > 3) return shade(c, 0.55);
    }
    return -1;
  };
  const flank: Face = (l, up) => {
    const w = wheel(l, up);
    if (w >= 0) return w;
    if (up < 3) return -1;
    if (up === 3) return 0x2b2d35;
    if (up === 9) return shade(c, 0.86);
    if (up === 11 && Math.abs(l - 2.5) < 0.12) return CHROME;
    return up >= deck - 1 ? top : Math.abs(l - 1.75) < 0.05 || (car.kind !== 'ute' && Math.abs(l - 3.05) < 0.05) ? shade(c, 0.7) : up < 6 ? shade(c, 0.9) : c;
  };
  const tail: Face = (w, up) => {
    const d = Math.min(w, CAR_W - w);
    if (up < 3) return d < 0.45 ? TYRE : -1;
    if (up < 6) return up === 5 ? CHROME : 0x3a3d47;
    if (d < 0.26 && up < 12) return up > 9 ? 0xf2a24a : car.lights ? LIT | 0xff4a3a : 0xc9342c;
    if (up > 6 && up < 10 && Math.abs(w - CAR_W / 2) < 0.34) return up === 8 && ((w * 13) | 0) % 2 ? 0x39404c : 0xf0ead2; // the plate
    return up >= deck - 1 ? top : c;
  };
  const pane = (from: number, to: number, z0: number, z1: number): Face => (at, up) => {
    if (up > z0 && up < z1 && at > from && at < to) return (at * 10 + up) % 13 < 2.2 ? GLINT : GLASS;
    return up >= z1 + 1 ? top : c;
  };
  if (car.kind === 'ute') {
    const cab = 2.35;
    box(0, 1.3, 0, CAR_W, 3, deck, top, flank, tail);
    box(1.15, cab, 0.06, CAR_W - 0.06, 3, 26, top, (l, up) => (up < deck ? flank(l, up) : pane(1.3, cab - 0.12, deck, 23)(l, up)), pane(0.22, CAR_W - 0.22, deck + 1, 23));
    // The tray: ribbed floor, the headboard behind the cab, then the sides and whatever is rolling about in it.
    const [x0, y0, x1, y1] = wide(cab, CAR_L, 0, CAR_W);
    cv.slab(x0, y0, x1, y1, TAILGATE_Z - 1, (x, y) => (((car.tail === 'x' ? y - y0 : x - x0) * 6) | 0) % 2 ? 0x4b4f58 : 0x5a5e67);
    const load = noise2(car.seed, 3, 301);
    if (load < 0.62) {
      const [ex, ey, fx, fy] = wide(cab + 0.15, cab + 0.95, 0.2, 0.85);
      cv.box(ex, ey, fx, fy, 9, 17, 0xf7f5ec, 0xd8443a, 0xa3322b);
      const [gx, gy, hx, hy] = wide(cab + 0.2, cab + 0.8, 1.05, 1.75);
      cv.box(gx, gy, hx, hy, 9, 15, 0xf7f5ec, 0x3a86b8, 0x2c668d);
    }
    const rim: Face = (l, up) => flank(l, up);
    box(cab, CAR_L, CAR_W - 0.12, CAR_W, 3, deck, top, rim, tail);
    const [ax, ay, bx, by] = wide(cab, CAR_L, 0, 0.12);
    cv.slab(ax, ay, bx, by, deck, top);
    if (car.tail === 'x') {
      // The tailgate is down: a step out over the bumper, with the tail lights either side of it.
      cv.wallY(x1, y0, y1, 3, TAILGATE_Z, (at, up) => shade(tail(at - y0, up + 3) < 0 ? 0x2b2d35 : tail(at - y0, up + 3), 0.72));
      cv.box(x1, y0 + 0.12, x1 + 0.55, y1 - 0.12, TAILGATE_Z - 2, TAILGATE_Z, 0x767b84, shade(c, 0.95), shade(c, 0.62));
    } else cv.wallX(y1, x0, x1, 3, deck, (at, up) => { const v = tail(at - x0, up + 3); return v; });
  } else if (car.kind === 'van') {
    const h = 33;
    const two = mix(c, 0xffffff, 0.75);
    box(0, CAR_L, 0, CAR_W, 3, h, mix(two, 0xffffff, 0.4),
      (l, up) => (up < deck ? flank(l, up) : up > 18 && up < 28 && (l * 1.05) % 1 > 0.14 && l > 0.3 && l < 4.5 ? ((l * 10 + up) % 13 < 2 ? GLINT : GLASS) : up === deck ? CHROME : two),
      (w, up) => (up < deck ? tail(w, up) : up > 18 && up < 28 && w > 0.3 && w < CAR_W - 0.3 ? GLASS : two));
  } else {
    const back = car.kind === 'wagon' ? CAR_L - 0.12 : CAR_L - 1.1;
    box(0, CAR_L, 0, CAR_W, 3, deck, top, flank, tail);
    box(1.35, back, 0.1, CAR_W - 0.1, deck, 25, mix(top, 0xffffff, 0.15),
      (l, up) => (up > deck && up < 23 && l > 1.55 && l < back - 0.15 && Math.abs(l - 2.7) > 0.07 && Math.abs(l - 3.75) > 0.06 ? ((l * 10 + up) % 14 < 2.2 ? GLINT : GLASS) : c),
      pane(0.24, CAR_W - 0.24, deck + 1, 23));
    if (noise2(car.seed, 5, 301) < 0.4) {
      // A roof rack, and the tinnie nobody took off after Easter.
      const [x0, y0, x1, y1] = wide(1.5, back - 0.2, 0.35, CAR_W - 0.35);
      cv.box(x0, y0, x1, y1, 26, 30, 0xaeb9bf, 0xd6dee0, 0x8c989f);
    }
  }
}
