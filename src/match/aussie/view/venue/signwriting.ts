// src/match/aussie/view/venue/signwriting.ts — small painted capitals, pixel by pixel: what is lettered on
// the fence boards, the scoreboard and the menu, where letters.ts would go soft. One five by seven alphabet,
// in three hands: thin, bold (stems two pixels wide) and tall (bold, two rows higher). Pure.

/** Seven rows of five, a hex pair a row, the left pixel worth 16. */
const GLYPHS: Record<string, string> = {
  A: '0e11111f111111', B: '1e11111e11111e', C: '0e11101010110e', D: '1e11111111111e', E: '1f10101e10101f', F: '1f10101e101010',
  G: '0e11101711110f', H: '1111111f111111', I: '0e04040404040e', J: '0702020202120c', K: '11121418141211', L: '1010101010101f',
  M: '111b1515111111', N: '11191915131311', O: '0e11111111110e', P: '1e11111e101010', Q: '0e11111115120d', R: '1e11111e141211',
  S: '0f10100e01011e', T: '1f040404040404', U: '1111111111110e', V: '11111111110a04', W: '11111115151b11', X: '11110a040a1111',
  Y: '1111110a040404', Z: '1f01020408101f',
  0: '0e11111111110e', 1: '040c040404040e', 2: '0e11010204081f', 3: '1f02040201110e', 4: '02060a121f0202', 5: '1f101e0101110e',
  6: '0608101e11110e', 7: '1f010204080808', 8: '0e11110e11110e', 9: '0e11110f01020c',
  '&': '0c12140815120d', "'": '04040000000000', '-': '0000000e000000', '.': '00000000000606', ',': '00000000060602', '!': '04040404040004', '?': '0e110102040004', '$': '040f140e051e04', '%': '18190204081303', '/': '01010204081010', ':': '00060600060600',
};
/** The letters that clog when their stems are doubled, drawn fat by hand. */
const FAT: Record<string, readonly string[]> = {
  M: ['##...##', '###.###', '#######', '##.#.##', '##...##', '##...##', '##...##'],
  W: ['##...##', '##...##', '##...##', '##.#.##', '#######', '###.###', '##...##'],
  N: ['##..##', '###.##', '######', '##.###', '##..##', '##..##', '##..##'],
  G: ['.####.', '##..##', '##....', '##.###', '##..##', '##..##', '.#####'],
  0: ['.####.', '##..##', '##..##', '##..##', '##..##', '##..##', '.####.'],
  Q: ['.####.', '##..##', '##..##', '##..##', '##.###', '##..#.', '.###.#'],
};
const THIN = new Set(["'", '.', ',', '!', ':', 'I', '1']);

export type Hand = 'thin' | 'bold' | 'tall';
export const HAND_H: Readonly<Record<Hand, number>> = { thin: 7, bold: 7, tall: 9 };
/** Which of the seven rows each of a tall letter's nine comes from. */
const TALL = [0, 1, 1, 2, 3, 4, 5, 5, 6] as const;

/** Only what there is a letter for. */
export const plain = (text: string): string =>
  text.normalize('NFKD').replace(/\p{M}/gu, '').toUpperCase().replace(/[‘’]/g, "'").replace(/[^A-Z0-9&'.,!?$%/: -]+/g, ' ').replace(/\s+/g, ' ').trim();

/** Where each letter starts and the width of the lot, in pixels. */
function set(text: string, hand: Hand): { at: number[]; w: number; from: number[] } {
  const fat = hand === 'thin' ? 0 : 1;
  const at: number[] = [];
  const from: number[] = [];
  let x = 0;
  for (const ch of text) {
    at.push(x);
    // The narrow ones lose the empty columns either side of them.
    const cut = ch === "'" || ch === '!' ? 2 : THIN.has(ch) ? 1 : 0;
    from.push(cut);
    x += ch === ' ' ? 3 + fat : fat && FAT[ch] ? FAT[ch]![0]!.length + 1 : 5 - cut * 2 + fat + 1;
  }
  return { at, from, w: Math.max(0, x - 1) };
}

/** How wide a line of it is. */
export const signWidth = (text: string, hand: Hand = 'bold'): number => set(plain(text), hand).w;

/** Call `plot` for each inked pixel, from the top left of the text; `k` blows every pixel up. Returns the width. */
export function signText(raw: string, plot: (x: number, y: number) => void, hand: Hand = 'bold', k = 1): number {
  const text = plain(raw);
  const { at, from, w } = set(text, hand);
  const fat = hand === 'thin' ? 0 : 1;
  const rows = HAND_H[hand];
  [...text].forEach((ch, i) => {
    const g = GLYPHS[ch];
    if (!g) return;
    const own = fat ? FAT[ch] : undefined;
    for (let y = 0; y < rows; y++) {
      const r = hand === 'tall' ? TALL[y]! : y;
      const bits = parseInt(g.slice(r * 2, r * 2 + 2), 16);
      const fatBits = fat ? (bits << 1) | bits : bits;
      for (let x = 0; x < (own ? own[r]!.length : 5 + fat); x++) {
        if (own ? own[r]![x] !== '#' : !((fatBits >> (4 + fat - x)) & 1)) continue;
        const px = at[i]! + x - from[i]!;
        for (let b = 0; b < k; b++) for (let a = 0; a < k; a++) plot(px * k + a, y * k + b);
      }
    }
  });
  return w * k;
}
