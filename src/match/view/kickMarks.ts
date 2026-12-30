// Small broadcast marks anchored to the paint. Use the existing kick
// graphics, with a dark edge against both mown grass and white lines.
import type Phaser from 'phaser';
import { CROSSBAR_Z } from '../../scenes/matchField';
import { MID_X, MID_Y, lineM } from '../core/field';
import type { Vec } from '../core/vec';
import { uprights, type KickEnd } from './kickEnd';

type Ink = Phaser.GameObjects.Graphics;
const EDGE = 0x14202a;
const CHALK = 0xfffbdf;
const GOLD = 0xffcd48;
const RED = 0xff7051;

/** The short trace of a loose bounce. The first aerial trail fades
 * independently as soon as it reaches hands or turf. */
export function drawHops(g: Ink, points: Vec[], px: number, alpha: number): void {
  for (const [width, colour] of [[4, EDGE], [1.8, CHALK]] as const) {
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1]!, b = points[i]!;
      g.lineStyle(width * px, colour, alpha * (.35 + .55 * i / points.length));
      g.lineBetween(a.x, a.y, b.x, b.y);
    }
  }
}

/** Short open rays clear of the player and oval. On a block they point
 * back to the boot, on a spill they break away from the empty hands. */
export function drawContact(g: Ink, at: Vec, side: number, px: number, alpha: number): void {
  const x = at.x + side * 12;
  for (const i of [-1, 0, 1]) {
    const end = x + side * (i === 0 ? 11 : 8) * px;
    for (const [width, colour] of [[4, EDGE], [2, GOLD]] as const) {
      g.lineStyle(width * px, colour, alpha);
      g.lineBetween(x, at.y + i * 4 * px, end, at.y + i * 9 * px);
    }
  }
}

export function drawRuling(g: Ink, end: KickEnd, target: Vec, world: (p: Vec) => Vec, px: number, alpha: number): void {
  const stroke = (a: Vec, b: Vec, colour: number) => {
    g.lineStyle(6 * px, EDGE, .9 * alpha).lineBetween(a.x, a.y, b.x, b.y);
    g.lineStyle(3 * px, colour, alpha).lineBetween(a.x, a.y, b.x, b.y);
  };
  const cross = ({ x, y }: Vec) => {
    for (const dy of [-5 * px, 5 * px]) stroke({ x: x - 5 * px, y: y + dy }, { x: x + 5 * px, y: y - dy }, RED);
  };
  if (end.kind === 'goal') {
    const posts = uprights(target.x > MID_X, world);
    if (!end.good) {
      // Only after a miss is called, use the recorded wide side.
      const far = target.y < MID_Y;
      const post = posts[far ? 0 : 1];
      cross({ x: post.x + (far ? 13 : -13) * px, y: post.y - CROSSBAR_Z - 13 });
      return;
    }
    // Light the bar and tick the space above it only on a made shot.
    const [a, b] = posts;
    stroke({ x: a.x, y: a.y - CROSSBAR_Z }, { x: b.x, y: b.y - CROSSBAR_Z }, GOLD);
    const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2 - CROSSBAR_Z - 16 * px;
    const joint = { x: x - 2 * px, y: y + 5 * px };
    stroke({ x: x - 8 * px, y }, joint, GOLD);
    stroke(joint, { x: x + 8 * px, y: y - 6 * px }, GOLD);
    return;
  }

  const { x, y } = world(end.at);
  if (end.kind === 'dead-ball') {
    cross({ x, y });
    return;
  }
  const retained = end.kind === '40-20';
  if (retained) {
    // Show just the section of touch inside the marked 20, on any pitch length.
    const twenty = end.at.x < MID_X ? lineM(20) : lineM(80);
    stroke(world({ x: twenty, y: end.at.y }), { x, y }, GOLD);
  }
  // Pin a small chequered flag to the actual exit. Two gold pennants for
  // the retained 40/20, one for touch, a red slash for out on the full.
  // Point out of play, clear of the winger's legs on the near sideline.
  const far = end.at.y < MID_Y;
  const pole = x + (far ? 7 : -7) * px;
  const rect = (dx: number, dy: number, w: number, h: number, colour: number) =>
    g.fillStyle(colour, alpha).fillRect(pole + (far ? dx : -dx - w) * px, y + (far ? -dy - h : dy) * px, w * px, h * px);
  const height = retained ? 31 : 20;
  stroke({ x, y }, { x: pole, y: y + (far ? -7 : 7) * px }, CHALK);
  rect(-2, 6, 4, height - 6, EDGE);
  rect(-1, 7, 2, height - 8, CHALK);
  for (let i = 8; i < height - 1; i += 11) {
    rect(1, i, 15, 12, EDGE);
    rect(1, i + 1, 14, 10, end.kind === 'on-full' ? RED : GOLD);
    if (end.kind === 'on-full') {
      for (let n = 0; n < 5; n++) rect(2 + n * 2, i + 1 + n * 2, 4, 2, CHALK);
    } else {
      const check = retained ? CHALK : 0xdf532c;
      rect(1, i + 1, 7, 5, check);
      rect(8, i + 6, 7, 5, check);
    }
  }
}
