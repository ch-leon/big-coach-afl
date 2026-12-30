// Expressions worn only during match reactions (#2059). The painted iris, jaw,
// haircut, whiskers and face marks still belong to the player.
import type { Mouth } from '../../../art/playerExpression';
import { jawTools } from './features';
import type { ChibiLook } from './identity';
import { chalk, mix, tools, type Colour, type PixelBuffer } from './ink';

export type ReactionEyes = 'bright' | 'beam' | 'arch' | 'wink' | 'stern' | 'worry' | 'wince';
export type MatchMouth = Mouth | 'roar' | 'grit' | 'frown';

/** Draw from the temple to the bridge of the nose on both sides. Keep the
 * eyes under the hair and the scar, including in a turn to profile. */
export function reactionEyes(b: PixelBuffer, a: ChibiLook, c: Colour, side: boolean, eyes: ReactionEyes, blink: boolean) {
  const [shade, shadow, base, skin, glow] = c.skin;
  const ink = mix(c.hair[0], 0x291b28, .45);
  const width = a.features === 'strong' ? 4 : a.features === 'fine' ? 2 : 3;
  const dy = side || a.beard ? 0 : -1;
  function eye(far: boolean) {
    const x = side ? 35 : far ? 51 : 21;
    const w = side ? 13 : far ? 9 : 11;
    const { f, l, r } = tools(b, x, dy, (u, v) => [far ? -u : u, v]);
    // The near brow cocks up on its own. A squeeze shuts the eye from
    // both corners. The opposite lid stays open for a cheeky wink.
    const squeezed = eyes === 'wince' || eyes === 'wink' && !far;
    const raised = eyes === 'bright' || eyes === 'beam' || (eyes === 'arch' || eyes === 'wink') && !far;
    const worried = eyes === 'worry';
    const outer = raised ? 29 : worried ? 32 : 27;
    const crown = raised ? 25 : worried ? 30 : 28;
    const inner = raised ? 27 : worried ? 26 : 34;
    f(ink, -2, outer, 3, crown, w + 1, inner, w, inner + width, 4, crown + width, -2, outer + 2);
    l(mix(ink, c.hair[2], .4), 0, outer, 4, crown, w, inner);
    if (blink) return;
    if (squeezed || eyes === 'beam') {
      // Preserve the nose and ear just outside each eye socket.
      f(base, -1, 34, 2, 32, w - 3, 32, w + 1, 35, w + 1, 41, w - 2, 43, 1, 42, -1, 39);
      const mid = Math.round(w / 2);
      if (squeezed) {
        l(ink, -1, 34, w, 38, 0, 41);
        l(ink, 1, 34, w - 2, 38, 1, 40);
        l(shadow, 0, 37, 5, 38);
      } else {
        f(ink, -1, 39, 2, 35, mid, 34, w - 2, 35, w + 1, 39, w, 40, mid, 37, 3, 37, 0, 40);
        l(skin, 1, 41, mid, 40, w - 1, 41);
      }
      l(glow, 2, 42, mid, 41);
    } else if (eyes === 'stern' || eyes === 'arch' && far) {
      f(base, -1, 32, w, 32, w, 37, 3, 34);
      l(ink, -1, 34, 3, 33, w, 37);
      l(ink, 3, 34, w, 38);
      r(chalk, far ? 2 : w - 5, 37, 2);
    } else if (worried) {
      l(shade, 0, 36, 3, 33, w - 2, 32);
      l(shadow, 0, 41, 4, 43, w - 2, 42);
    } else if (raised) {
      r(chalk, far ? 3 : w - 5, 35, 2, 2);
      r(chalk, far ? 5 : w - 3, 38);
    }
  }
  eye(false);
  if (!side) eye(true);
}

/** Fit the new mouth to the same chin as his resting expression. */
export function reactionMouth(b: PixelBuffer, a: ChibiLook, c: Colour, side: boolean, mouth: MatchMouth) {
  const { f, g, l } = jawTools(b, a, side ? 'side' : 'front');
  const rim = 0x421e2a;
  const x = side ? 45 : 36, w = side ? 6 : 10;
  if (mouth === 'roar') {
    g(0x78203c, rim, x - w, 47, x + w, 47, x + w - 1, 53, x + 3, 57, x - 4, 57, x - w, 52);
    f(chalk, x - w + 1, 48, x + w - 1, 48, x + w - 2, 50, x - w + 2, 50);
    f(0xf47880, x - 4, 55, x, 53, x + 4, 54, x + 3, 56, x - 3, 56);
  } else if (mouth === 'grit') {
    g(chalk, rim, x - w, 51, x - 4, 47, x + w - 1, 48, x + w, 54, x, 53, x - w, 54);
    l(0x745065, x - w + 2, 51, x - 2, 50, x + w - 1, 51);
  } else if (mouth === 'frown') {
    f(rim, x - w, 54, x - 5, 49, x + 4, 49, x + w, 54, x + 3, 52, x - 4, 52);
    l(c.skin[4], x - 3, 54, x + 3, 54);
  }
}
