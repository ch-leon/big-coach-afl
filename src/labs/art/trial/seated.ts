import { CENTRE, FOOT } from '../../../art/prototype/player';
import { drawCarry, type CarryPose } from '../chibi/carry';
import { sum, type P, type PixelBuffer } from '../chibi/ink';
import type { Size, Uniform } from './frame';
import type { BenchPose } from '../../../match/view/officials';

/** Rear view from the near stand. Place the hips above the plank at FOOT - 5. */
export function drawSeated({ look, kit }: Uniform, size: Size, reaction: BenchPose = 'sit'): PixelBuffer {
  // The joints are in the chibi master's 4× coordinates.
  const x = CENTRE * 4;
  const y = FOOT * 4;
  const build = look.build === 'stocky' ? 4 : look.build === 'lean' ? -2 : 0;
  // Fold over the knees for a look, then push off the seat. Both boots
  // stay where they were on the apron throughout the movement.
  const rising = reaction === 'rise', lean = reaction === 'lean';
  const hip: P = rising ? [x + 8, y - 48] : [x, y - 27];
  const neck = sum(hip, lean ? 18 : rising ? 11 : 5, (lean ? -33 : -39) - 2 * look.stature);
  const nearKnee = sum(hip, (rising ? 26 : 34) + build, rising ? 14 : -3);
  const farKnee = sum(hip, rising ? 10 : 17, rising ? 10 : -7);
  const pose: CarryPose = {
    hip, neck, centre: hip,
    near: { hip: sum(hip, 5, 2), knee: nearKnee, ankle: [nearKnee[0] + 1, y - 11], angle: 0 },
    far: { hip: sum(hip, -10, -2), knee: farKnee, ankle: [x + 13, y - 16], angle: 0 },
    carry: {
      shoulder: sum(neck, 18 + build, 8),
      elbow: sum(hip, (lean ? 34 : rising ? 30 : 21) + build, -16),
      wrist: sum(nearKnee, -3, -7),
    },
    free: {
      shoulder: sum(neck, -17 - build, 8),
      elbow: sum(hip, (lean ? -7 : rising ? -11 : -19) - build, -17),
      wrist: sum(farKnee, -2, -7),
    },
    nearHand: rising ? 'palm' : 'fist',
    nearAngle: 150,
    freeAngle: 112,
  };
  return drawCarry(look, { resolution: size, pose, kit, facing: 'back', possession: false }).pixels;
}
