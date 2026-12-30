import type Phaser from 'phaser';

const WING_WIDTH = 38;
const SHOULDER_ROW = 24;
const WING_COLORS = {
  '.': 0x1a7589,
  c: 0x5fd2e0,
  '#': 0xdbfcff,
  '*': 0xfffff8,
  '+': 0xffcd67,
};

// Right wing at full extension, with overlapping coverts and stepped primary tips.
const WING = [
  '                                    .',
  '                                  ..+.',
  '                               ...c+c.',
  '                             ...c+++.',
  '                           ...c#++#c.',
  '                          ..c#++##c..',
  '                        ...#######..',
  '                      ...+++#####c....',
  '                    ...++++####cc...+.',
  '                   ..+++++.###cc..c++',
  '                 ..++++*#####cc..c++.',
  '                .##*****#.##c..c#++c.',
  '               .#**+***#.#cc..c##cc.',
  '             .##*++**###.cc.c###cc..',
  '            .##++++*###.c.cc##ccc.c.',
  '           .#*+++**###.c.c###ccc.cc.',
  '         .##++++**##..ccc##ccc.cc#c.',
  '        .#*++*****#..cc###ccc.c##c.',
  '      .#*********#..c###ccc..####..',
  '   .##**+++*####...###cccc.c####c.',
  '  .#**++++*####..####ccc..####cc..',
  ' .#*+++++*####..###ccc.cc####cc..',
  '.***+++***#+#..cccccccc####c#cc.',
  '***++***+++#..cccccc########cc.',
  '***+**#++++#.ccccc#####c####c..',
  '#*+***+++##.ccc#####cc#####cc.',
  '#****##+##.cccccccc######ccc..',
  ' .##*###..ccccc##########cc..',
  ' ..####..ccc############cc..',
  '  ......ccccccccc#######c.',
  '  .cccccc##############c..',
  '   .c#c#############ccc..',
  '   .cc############ccc..',
  '    .c###########ccc..',
  '    ..c#########c...',
  '     ..ccc#ccccc.',
  '       .ccccc...',
  '        .....',
];

type Span = { column: number; top: number; height: number };

// Vertical runs can keep their shape as the wingtip sweeps up or down.
const wingSpans = Object.entries(WING_COLORS).map(([ink, color]) => {
  const spans: Span[] = [];
  for (let column = 0; column < WING_WIDTH; column++) {
    for (let row = 0; row < WING.length; row++) {
      if (WING[row][column] !== ink) continue;
      const top = row;
      while (WING[row + 1]?.[column] === ink) row++;
      spans.push({ column, top, height: row - top + 1 });
    }
  }
  return { color, spans };
});

// [extension, tip slope, opacity] from the plant through the landing.
const WING_POSES = [
  [.24, .4, 0],
  [.56, -.18, .8],
  [.82, -.38, 1],
  [1, -.16, 1],
  [.98, .17, 1],
  [.92, .68, .98],
  [.75, .76, .87],
  [.40, .34, .64],
  [.16, -.12, 0],
];

const SHED_FEATHERS = [
  { side: -1, start: -.8, offset: 37, rise: 12, drift: 17 },
  { side: 1, start: -.2, offset: 38, rise: 10, drift: 16 },
  { side: -1, start: .7, offset: 31, rise: -2, drift: 10 },
  { side: 1, start: 1.25, offset: 30, rise: -4, drift: 12 },
];

// The quill pitches first one way then the other as the vane drifts down.
function feather(g: Phaser.GameObjects.Graphics, x: number, y: number, side: number, age: number, alpha: number) {
  const pitch = Math.round(Math.cos(2.4 * age));
  const barb = (u: number, v: number, width: number, color: number) =>
    g.fillStyle(color, alpha).fillRect(x + side * u - (side < 0 ? width - 1 : 0), y + v, width, 1);
  barb(-3, -pitch + 1, 3, 0x1a7589);
  barb(-1, 1, 3, 0x5fd2e0);
  barb(1, pitch + 1, 2, 0x5fd2e0);
  barb(-2, -pitch, 2, 0xffcd67);
  barb(-1, 0, 3, 0xfffff8);
  barb(0, -1, 2, 0xdbfcff);
  barb(2, pitch, 2, 0xfffff8);
}

/** Draw the high-ball catch wings from match time so pauses and replay seeks are exact. */
export function catchHighlight(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  age: number,
  shoulderHeight: number,
): void {
  if (age < -4 || age >= 5) return;
  const wingX = Math.round(x);
  const wingY = Math.round(y - shoulderHeight);
  const turf = Math.round(y);

  if (age < 4) {
    const frame = age + 4;
    const index = Math.floor(frame);
    const fraction = frame - index;
    const [fromScale, fromSlope, fromAlpha] = WING_POSES[index];
    const [toScale, toSlope, toAlpha] = WING_POSES[index + 1];
    const scale = fromScale + (toScale - fromScale) * fraction;
    const slope = fromSlope + (toSlope - fromSlope) * fraction;
    const alpha = fromAlpha + (toAlpha - fromAlpha) * fraction;

    for (const { color, spans } of wingSpans) {
      g.fillStyle(color, alpha);
      for (const { column, top, height } of spans) {
        const left = Math.round(column * scale);
        const right = Math.round((column + 1) * scale);
        if (left === right) continue;
        const rowY = wingY + top - SHOULDER_ROW + Math.round(left * slope);
        const visible = Math.min(height, turf - rowY);
        if (visible <= 0) continue;
        g.fillRect(wingX + 4 + left, rowY, right - left, visible);
        g.fillRect(wingX - 3 - right, rowY, right - left, visible);
      }
    }
  }

  for (const { side, start, offset, rise, drift } of SHED_FEATHERS) {
    const elapsed = age - start;
    if (elapsed < 0) continue;
    const t = elapsed / (5 - start);
    const featherX = wingX + side * Math.round(offset + drift * t + 3 * Math.sin(2.4 * elapsed));
    const drop = (1 - t * t) * (shoulderHeight + rise);
    const featherY = turf - Math.max(3, Math.round(drop));
    feather(g, featherX, featherY, side, elapsed, Math.min(1, 5 - age));
  }
}
