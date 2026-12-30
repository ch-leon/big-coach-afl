import type Phaser from 'phaser';
import { CENTRE, FOOT } from '../../../art/prototype/player';
import type { CarryPose } from '../chibi/carry';
import { turn } from '../chibi/limbs';

/** Follow the painted soles, including the leg tucked up on the way down.
 * The jets splay away from the jumper. Their last puffs stay on the turf. */
export function drawRockets(g: Phaser.GameObjects.Graphics, x: number, y: number, age: number,
  lift: number, pose: CarryPose, left: boolean) {
  if (age <= -4 || age >= 5) return;
  const dir = left ? -1 : 1;
  const power = Math.min(1, (age + 4) / 2, Math.max(0, (3 - age) / 2));
  const patch = (u: number, v: number, size: number, h: number, c: number, opacity = 1) =>
    g.fillStyle(c, opacity).fillRect(Math.round(u - size / 2), Math.round(v), size, h);
  const sole = (leg: CarryPose['near']) => turn(leg.ankle, leg.angle)(leg.left ? -5 : 5, 8);
  const near = sole(pose.near), far = sole(pose.far);
  const nearSide = near[0] < far[0] ? -dir : dir;
  for (const foot of [near, far]) {
    const side = foot === near ? nearSide : -nearSide;
    const bootX = x + dir * (foot[0] / 4 - CENTRE);
    const bootY = y - lift + foot[1] / 4 - FOOT;
    if (power > 0) {
      const length = Math.round(Math.min(22, Math.max(0, y + 1 - bootY)) * power);
      // A red cuff, chrome lip, and one hot white core in each orange plume.
      patch(bootX, bootY - 2, 9, 4, 0x34213c, power);
      patch(bootX, bootY - 2, 7, 2, 0xf24d32, power);
      patch(bootX + side * 2, bootY - 2, 2, 1, 0xffdf81, power);
      patch(bootX, bootY, 7, 1, 0xc0eeff, power);
      for (let j = 1; j <= length; j++) {
        const t = j / length;
        const u = bootX + side * j * (.28 + .42 * t + .1 * Math.sin(age * 3 - t * 4));
        const w = Math.ceil(4 * (1 - t));
        patch(u, bootY + j, 2 * w + 2, 1, 0xee5227, power);
        if (w > 0) patch(u, bootY + j, 2 * w, 1, 0xffb325, power);
        if (w > 1) patch(u, bootY + j, w, 1, 0xfffee2, power);
      }
      // The exhaust kicks out across the grass, then sputters on the way down.
      const jet = bootX + side * length * .7;
      for (let i = 0; i < 3; i++) {
        const t = ((age + 4 + .53 * i) % 1.6) / 1.6;
        const u = jet + side * (2 + t * 10);
        const v = Math.min(y + 1, bootY + length + t * 4) - 4 * t * (1 - t) * (i + 2);
        patch(u, v, 3 - i, 1, i === 0 ? 0xfffee2 : 0xffac22, power * (1 - t));
      }
    }
    // A hot wake races out along the turf on take-off. A shorter cold
    // puff catches up from inside as the legs extend to land.
    for (const landing of [false, true]) {
      const spread = landing ? (age - 1) / 4 : (age + 3) / 8;
      if (spread <= 0) continue;
      const fade = 4 * spread * (1 - spread);
      const mid = x + side * (landing ? 5 + 22 * spread : 8 + 30 * spread);
      if (!landing && spread < .55) {
        const heat = fade * (1 - spread / .55);
        patch(mid, y, 17, 2, 0xff962a, heat);
        patch(mid, y, 11, 1, 0xffeb94, heat);
      }
      for (let i = -1; i <= 1; i++) {
        const u = mid + side * i * (3 + 4 * spread);
        const v = y + 1 - (i ? 2 : landing ? 4 : 7) * fade;
        const width = (landing ? 5 : 6) + Math.round(4 * fade);
        patch(u, v, width, 3, 0x637e92, .8 * fade);
        patch(u, v - 1, width - 2, 3, 0xdde8dd, fade);
        patch(u + side, v - 2, width - 4, 1, 0xfff8db, fade);
      }
    }
  }
}
