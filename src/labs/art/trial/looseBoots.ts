import type { CarryPose } from '../chibi/carry';
import { ink, palette, PixelBuffer, type P } from '../chibi/ink';
import { boot, turn } from '../chibi/limbs';
import { reduce } from '../chibi/scale';
import type { Uniform } from './frame';

const { round, sin, PI } = Math;

export function flyingBoot(b: PixelBuffer, person: Uniform, x: number, y: number, angle: number, left = false) {
  const shoe = new PixelBuffer(44, 44);
  boot(shoe, turn([22, 22], angle)(left ? 5 : -5, -2), angle, palette(person.look, person.kit), left);
  shoe.outline(ink);
  b.blit(reduce(shoe, 2), round(x) - 11, round(y) - 11);
}

// Five alternating footfalls along the strip just below the fallen player.
// The far foot leads. Hold each plant for two frames before rolling over the toe.
export function chasingBoots(b: PixelBuffer, person: Uniform, frame: number, dir: -1 | 1,
  pose: CarryPose, [bodyX, bodyY]: P, [x, y]: P) {
  if (frame < 5 || frame >= 34) return;
  const plant = (i: number) => x - 54 + dir * (i - 2) * 12;
  for (const far of [true, false]) {
    const leg = far ? pose.far : pose.near;
    const [u, v] = turn(leg.ankle, leg.angle)(5, 2);
    const first = far ? 10 : 14, last = far ? 26 : 22;
    // Enough vertical separation for one boot to pass the other, even mid-step.
    const ground = y + (far ? 12 : 32);
    const frameOnGrass = Math.max(first, Math.min(last + 2, frame));
    const step = Math.floor((frameOnGrass - first) / 8);
    const swing = Math.max(0, (frameOnGrass - first - step * 8 - 2) / 6);
    const stride = swing * swing * (3 - 2 * swing);
    const foot = plant((far ? 0 : 1) + 2 * (step + stride));
    // Kick clear quickly, then spring back onto the actual moving socks.
    const returning = Math.max(0, (frame - last - 2) / (34 - last - 2));
    const reach = frame < first ? ((first - frame) / (first - 5)) ** 2 : returning * (2 - returning);
    const lift = 4 * reach * (1 - reach) * (far ? 38 : 62) + sin(PI * swing) * (far ? 18 : 9);
    const bx = round(foot + (bodyX + u / 2 - foot) * reach);
    const by = round(ground + (bodyY + v / 2 - ground) * reach - lift);
    const roll = dir * 41 * sin(2 * PI * swing);
    const spin = far ? 1 : -1;
    const flip = dir < 0 && reach < .5;
    const angle = roll + reach * leg.angle + spin * (dir > 0 ? 360 * reach : 180 * (flip ? reach : reach - 1));
    if (reach < .4) {
      const r = round(7 - Math.min(4, lift / 4));
      b.fillRect(bx - r, ground + 4, 2 * r, 2, 0x172f32, .58 - reach);
      if (lift > 3) {
        b.line(bx - dir * 6, by - 2, bx - dir * 15, by - 1, 0xffbf4a);
        b.line(bx - dir * 6, by - 1, bx - dir * 13, by, 0xfff6ac);
        b.line(bx - dir * 7, by + 2, bx - dir * 12, by + 3, 0xfff6ac);
      } else {
        b.fillRect(bx - dir * 10 - 1, by + 2, 3, 2, 0x543427);
        b.fillRect(bx - dir * 13, by, 2, 2, 0xdde865);
      }
    }
    flyingBoot(b, person, bx, by, angle, flip);
  }
}
