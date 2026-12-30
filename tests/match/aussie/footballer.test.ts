// The footballers: every reel in every view drawn whole, limbs that stay the length they are, boots that
// stay where they are put, the ball in the hands that have it, and a number that reads both ways round.
import { describe, expect, it } from 'vitest';
import type { PixelBuffer } from '../../../src/art/pixel';
import { TEAMS } from '../../../src/match/aussie/sheets';
import {
  anchorsOf, BALL_ANGLES, BALL_CELL, BALL_SPINS, FOOTBALLER_SCALE, footballerTag, footballerTeam, FRAME_H, FRAME_W, FRAMES, GATHERED, holding, LIFT, LOOPS, MOMENT, ORIGIN_X, ORIGIN_Y, paintBall, paintFootballer,
  PX_PER_LOOP, RELEASED, umpireLook, VIEWS, type FootAnim, type Footballer, type FootPicture, type Stride, type View,
} from '../../../src/match/aussie/view/art/footballer';
import { SHAPES, shapeFor } from '../../../src/match/aussie/view/art/footballer/build';
import { numberInk } from '../../../src/match/aussie/view/art/footballer/guernsey';
import { footballerPose } from '../../../src/match/aussie/view/art/footballer/poses';
import { dist, FLOOR, type Pose } from '../../../src/match/aussie/view/art/footballer/rig';
import { FIGURE_PX } from '../../../src/match/aussie/view/layout';

const ANIMS = Object.keys(FRAMES) as FootAnim[];
const local = footballerTeam(TEAMS.local!, 'home'), away = footballerTeam(TEAMS.mallee!, 'away');
const by = (men: readonly Footballer[], rank: (f: Footballer) => number): Footballer => [...men].sort((a, b) => rank(b) - rank(a))[0]!;
const giant = by([...local, ...away], (f) => f.shape.rise), rover = by([...local, ...away], (f) => -f.shape.rise);
const pic = (anim: FootAnim, frame = 0, more: Partial<FootPicture> = {}): FootPicture => ({ anim, frame, view: 'front', left: false, ball: false, tired: 0, ...more });
const pose = (f: Footballer, p: FootPicture): Pose => footballerPose(f.shape, p);
const each = (visit: (anim: FootAnim, frame: number, view: View) => void): void => {
  for (const anim of ANIMS) for (const view of VIEWS) for (let f = 0; f < FRAMES[anim]; f++) visit(anim, f, view);
};
const ink = ({ data, w, h }: PixelBuffer): { x0: number; y0: number; x1: number; y1: number; n: number } => {
  const box = { x0: w, y0: h, x1: -1, y1: -1, n: 0 };
  for (let i = 3; i < data.length; i += 4) if (data[i]) {
    const x = (i >> 2) % w, y = Math.floor((i >> 2) / w);
    if (x < box.x0) box.x0 = x;
    if (x > box.x1) box.x1 = x;
    if (y < box.y0) box.y0 = y;
    box.y1 = y;
    box.n++;
  }
  return box;
};

describe('the frame', () => {
  it.each([['the tallest man', giant], ['the shortest man', rover]] as const)('holds every reel of %s, whichever way he is turned', (_, man) => {
    const out: string[] = [];
    each((anim, frame, view) => {
      const { x0, y0, x1, y1, n } = ink(paintFootballer(man, pic(anim, frame, { view, ball: true })));
      if (n < 900 || x0 < 1 || y0 < 1 || x1 > FRAME_W - 2 || y1 > FRAME_H - 2) out.push(`${anim} ${frame} ${view}: ${x0},${y0} to ${x1},${y1}`);
    });
    expect(out).toEqual([]);
  }, 20_000);
  it('holds the flags of a goal umpire', () => {
    const goal = umpireLook('goal');
    for (const anim of ['flags', 'oneFlag', 'goalSignal', 'behindSignal'] as const) for (const view of VIEWS) for (let f = 0; f < FRAMES[anim]; f++) {
      const box = ink(paintFootballer(goal, pic(anim, f, { view })));
      expect(Math.min(box.x0, box.y0, FRAME_W - 1 - box.x1), `${anim} ${f} ${view}`).toBeGreaterThan(0);
    }
  });
  it('stands him on his mark at the size the stage counts on', () => {
    const box = ink(paintFootballer(by(local, (f) => -Math.abs(f.shape.rise)), pic('idle')));
    expect(Math.abs((box.x0 + box.x1) / 2 - ORIGIN_X)).toBeLessThan(5);
    expect(Math.abs(box.y1 - ORIGIN_Y)).toBeLessThan(3);
    expect(Math.abs((box.y1 - box.y0) * FOOTBALLER_SCALE - FIGURE_PX)).toBeLessThan(4);
  });
});

describe('the skeleton', () => {
  it('keeps every limb a limb', () => {
    for (const man of [giant, rover]) each((anim, frame, view) => {
      const q = pose(man, pic(anim, frame, { view, ball: true }));
      const what = `${man.id} ${anim} ${frame} ${view}`;
      for (const a of [q.nearArm, q.farArm]) {
        expect(dist(a.shoulder, a.elbow), what).toBeLessThan(46);
        expect(dist(a.elbow, a.wrist), what).toBeLessThan(46);
        expect(dist(a.shoulder, a.elbow) + dist(a.elbow, a.wrist), what).toBeGreaterThan(18);
      }
      for (const l of [q.near, q.far]) {
        expect(dist(l.hip, l.knee), what).toBeLessThan(40);
        expect(dist(l.knee, l.ankle), what).toBeLessThan(40);
      }
    });
  });
  it('steps from frame to frame, and never pops', () => {
    // World px between two frames. Hands are quick; heads and hips aren't.
    for (const ball of [false, true]) each((anim, frame, view) => {
      if (!LOOPS.has(anim) && frame === FRAMES[anim] - 1) return;
      const a = pose(giant, pic(anim, frame, { view, ball })), b = pose(giant, pic(anim, frame + 1, { view, ball }));
      const what = `${anim} ${frame} ${view}`;
      expect(dist(a.hip, b.hip) / 4, what).toBeLessThan(9);
      expect(dist(a.face, b.face) / 4, what).toBeLessThan(12);
      for (const limb of ['near', 'far'] as const) expect(dist(a[limb].ankle, b[limb].ankle) / 4, what).toBeLessThan(13);
      for (const limb of ['nearArm', 'farArm'] as const) expect(dist(a[limb].wrist, b[limb].wrist) / 4, what).toBeLessThan(24);
    });
  });
  it('has a drawing of its own for every frame', () => {
    each((anim, frame, view) => {
      if (FRAMES[anim] < 5 || (!LOOPS.has(anim) && frame === FRAMES[anim] - 1)) return;
      expect(pose(giant, pic(anim, frame + 1, { view })), `${anim} ${frame} ${view}`).not.toEqual(pose(giant, pic(anim, frame, { view })));
    });
  });
  it('lies down in one place, so the end of one reel is the start of the next', () => {
    for (const view of VIEWS) for (const ball of [false, true]) {
      const down = pose(giant, pic('down', 0, { view, ball }));
      expect(pose(giant, pic('tackled', 7, { view, ball }))).toEqual(down);
      expect(pose(giant, pic('getUp', 0, { view, ball }))).toEqual(down);
      expect(pose(giant, pic('getUp', 0, { view, ball, flat: true }))).toEqual(pose(giant, pic('down', 0, { view, ball, flat: true })));
    }
    for (const view of VIEWS) expect(pose(giant, pic('bringDown', 5, { view }))).toEqual(pose(giant, pic('down', 0, { view })));
  });
});

describe('boots', () => {
  /** How the ground lies across the screen for a man running that way. */
  const LIE: Readonly<Record<View, number>> = { front: 0.5, side: 0, back: -0.5 };
  it.each(Object.keys(PX_PER_LOOP) as Stride[])('stay where they are put: %s', (anim) => {
    for (const man of [giant, rover]) for (const view of VIEWS) {
      const n = FRAMES[anim], step = PX_PER_LOOP[anim][view] / n;
      let planted = 0;
      for (let f = 0; f < n; f++) for (const side of ['near', 'far'] as const) {
        const [a, b] = [f, f + 1].map((g) => pose(man, pic(anim, g, { view }))[side].ankle);
        const dx = b![0] - a![0], dy = b![1] - a![1];
        const goes = Math.hypot(dx, dy) / 4;
        // Down is going back with the ground and along the way it lies.
        const back = anim === 'backpedal' ? dx > 0 : dx < 0;
        if (back && Math.abs(goes - step) < 0.06 * step + 0.05 && Math.abs(dy - LIE[view] * dx) < 0.8) planted++;
      }
      // A run has a boot down two frames in every six (a bounce, on fewer frames, one in four), the rest all the time.
      const least = ['run', 'carry', 'runUp', 'lookBack', 'plane', 'jog'].includes(anim) ? n / 3 : anim === 'bounce' ? n / 4 : n - 2;
      expect(planted, `${man.id} ${view}`).toBeGreaterThanOrEqual(least);
    }
  });
});

describe('the ball', () => {
  /** Frames it is in the air between his hands and his boot, or the turf. */
  const LOOSE: Readonly<Partial<Record<FootAnim, readonly number[]>>> = { dropPunt: [3, 4], snap: [2, 3], bounce: [2, 3, 4, 5] };
  it('is in his hands whenever it is in his picture', () => {
    for (const man of [giant, rover]) each((anim, frame, view) => {
      const p = pic(anim, frame, { view, ball: true });
      if (!holding(p)) return;
      const q = pose(man, p);
      const held = [q.nearArm, q.farArm].filter((a) => a.grips);
      const what = `${man.id} ${anim} ${frame} ${view}`;
      expect(held.length === 0, what).toBe(!!LOOSE[anim]?.includes(frame));
      for (const a of held) expect(dist(a.wrist, q.ball), what).toBeLessThan(19);
      expect(q.ball[1], what).toBeLessThan(FLOOR + 1);
    });
  });
  it('goes down from his hands to his boot, and is on the laces when he hits it', () => {
    for (const man of [giant, rover]) for (const view of VIEWS) for (const left of [false, true]) {
      const at = (f: number) => anchorsOf(man, pic('dropPunt', f, { view, left, ball: true }));
      const hit = MOMENT.dropPunt!;
      for (let f = 2; f < hit; f++) expect(at(f + 1).ball.up, `${view} ${f}`).toBeLessThan(at(f).ball.up);
      expect(at(hit).ball).toEqual(at(hit).boot);
      // It has a foot or so still to fall between the last picture of it and the boot.
      expect(Math.hypot(at(hit).ball.x - at(hit - 1).ball.x, at(hit).ball.up - at(hit - 1).ball.up)).toBeLessThan(6);
      expect(at(7).boot.up).toBeGreaterThan(17);
    }
  });
  it('is met where it is: by the fist, the palm and the hands', () => {
    for (const view of VIEWS) {
      const ball = (f: number) => anchorsOf(giant, pic('handball', f, { view, ball: true }));
      expect(Math.hypot(ball(3).fist.x - ball(2).ball.x, ball(3).fist.up - ball(2).ball.up)).toBeLessThan(4.5);
      const head = anchorsOf(giant, pic('ruck', 0, { view })).head.up;
      expect(anchorsOf(giant, pic('ruck', MOMENT.ruck, { view })).fist.up).toBeGreaterThan(head + 6);
      expect(anchorsOf(giant, pic('spoil', MOMENT.spoil, { view })).fist.up).toBeGreaterThan(head + 4);
      for (const anim of ['overheadMark', 'chestMark', 'scoop', 'receive', 'specky'] as const) {
        const at = anchorsOf(giant, pic(anim, GATHERED[anim], { view, ball: true }));
        expect(Math.hypot(at.hands.x - at.ball.x, at.hands.up - at.ball.up), `${anim} ${view}`).toBeLessThan(5);
      }
    }
  });
  it('anchors mirror with the man', () => {
    each((anim, frame, view) => {
      const r = anchorsOf(giant, pic(anim, frame, { view, ball: true })), l = anchorsOf(giant, pic(anim, frame, { view, ball: true, left: true }));
      for (const k of ['ball', 'hands', 'boot', 'fist', 'head'] as const) {
        expect(l[k].x).toBeCloseTo(-r[k].x, 6);
        expect(l[k].up).toBe(r[k].up);
      }
    });
  });
  it('is a red ball with white laces at every angle, fatter than it is thin', () => {
    const seen = new Set<string>();
    for (let a = 0; a < BALL_ANGLES; a++) for (let t = 0; t < BALL_SPINS; t++) {
      const cell = paintBall(a, t);
      expect([cell.w, cell.h]).toEqual([BALL_CELL, BALL_CELL]);
      const box = ink(cell);
      expect(Math.min(box.x0, box.y0, BALL_CELL - 1 - box.x1, BALL_CELL - 1 - box.y1)).toBeGreaterThanOrEqual(0);
      seen.add(cell.data.join());
    }
    expect(seen.size).toBeGreaterThan(110);
    const flat = ink(paintBall(0, 0));
    const ratio = (flat.x1 - flat.x0) / (flat.y1 - flat.y0);
    expect(ratio).toBeGreaterThan(1.2);
    expect(ratio).toBeLessThan(1.6);
  });
  it('leaves his picture when it is let go', () => {
    for (const [anim, frame] of Object.entries(RELEASED) as [FootAnim, number][]) {
      expect(holding(pic(anim, frame - 1, { ball: true })), anim).toBe(true);
      expect(holding(pic(anim, frame, { ball: true })), anim).toBe(false);
    }
  });
});

describe('two men in one picture', () => {
  it('puts the big mark on the other man: his knees over the shoulders, the ball over everything', () => {
    // World px off the grass; the stage adds LIFT, which is 27 at the top of it.
    for (const view of VIEWS) {
      const rider = pose(giant, pic('specky', 5, { view, ball: true })), under = pose(rover, pic('ridden', MOMENT.ridden, { view }));
      const up = (y: number): number => (FLOOR - y) / 4;
      const knee = up(Math.max(rider.near.knee[1], rider.far.knee[1])) + 27;
      const stood = pose(rover, pic('idle', 0, { view }));
      expect(under.neck[1]).toBeGreaterThan(stood.neck[1] + 8);
      expect(knee).toBeGreaterThan(up(under.neck[1]) - 2);
      expect(up(rider.ball[1]) + 27).toBeGreaterThan(up(under.face[1]) + 26);
      expect(up(rider.near.ankle[1])).toBeLessThan(1);
    }
  });
  it('goes up and comes down once, however he folds his legs', () => {
    for (const anim of ['specky', 'overheadMark', 'fly', 'spoil', 'ruck'] as const) {
      const up = LIFT[anim]!.map((lift, f) => lift + (FLOOR - pose(giant, pic(anim, f)).neck[1]) / 4);
      const top = up.indexOf(Math.max(...up)), low = up.indexOf(Math.min(...up.slice(0, top + 1)));
      for (let f = low; f < up.length - 1; f++) if (f < top) expect(up[f + 1], `${anim} ${f}`).toBeGreaterThan(up[f]! - 0.5);
      else expect(up[f + 1], `${anim} ${f}`).toBeLessThan(up[f]! + (f >= up.length - 2 ? 4 : 0.5));
    }
  });
  it('locks the tackler’s arms round the height of the other man’s belt', () => {
    for (const view of VIEWS) for (let f = 0; f < FRAMES.dragging; f++) {
      const { hands } = anchorsOf(giant, pic('dragging', f, { view }));
      expect(hands.up).toBeGreaterThan(6);
      expect(hands.up).toBeLessThan(17);
      expect(hands.x).toBeGreaterThan(6);
    }
  });
});

describe('kit', () => {
  /** Everywhere the number's own colour is, as rows of a picture cut to size. */
  const number = (f: Footballer, p: FootPicture): string => {
    const out = paintFootballer(f, p), { digit } = numberInk(f.kit);
    const on: [number, number][] = [];
    for (let y = 0; y < out.h; y++) for (let x = 0; x < out.w; x++) if (out.data[(y * out.w + x) * 4 + 3] && out.get(x, y).color === digit) on.push([x, y]);
    const x0 = Math.min(...on.map((c) => c[0])), y0 = Math.min(...on.map((c) => c[1]));
    return on.map(([x, y]) => `${x - x0},${y - y0}`).sort().join(' ');
  };
  // A colour nothing else he wears has.
  const marked = (f: Footballer): Footballer => ({ ...f, kit: { ...f.kit, ink: 0x00ff66 } });
  it('reads his number the right way round, whichever way he faces', () => {
    const seen = new Set<string>();
    for (const man of [...local, ...away].map(marked)) {
      const right = number(man, pic('idle', 0, { view: 'back' }));
      expect(right.length, man.id).toBeGreaterThan(80);
      expect(number(man, pic('idle', 0, { view: 'back', left: true })), man.id).toBe(right);
      seen.add(right);
    }
    expect(seen.size).toBe(new Set([...local, ...away].map((m) => m.num)).size);
  });
  it('has it on his back and nowhere else', () => {
    const man = marked(local[0]!);
    for (const view of ['front', 'side'] as const) expect(number(man, pic('idle', 0, { view }))).toBe('');
  });
  it('keeps a sash over the same shoulder, and mirrors everything else', () => {
    const trimAt = (left: boolean, design: Footballer['kit']['design']): number => {
      const man: Footballer = { ...local[0]!, gear: { tape: false, socksDown: false }, kit: { design, main: 0xffffff, trim: 0x1020ff, ink: 0x1020ff, shorts: 0xffffff, socks: 0xffffff, sockTrim: 0xffffff } };
      const out = paintFootballer(man, pic('idle', 0, { left }));
      // Which way the blue runs, down the middle of the shirt.
      const rows: number[] = [];
      for (let y = 66; y < 80; y++) {
        const xs: number[] = [];
        for (let x = 55; x < 74; x++) { const { color } = out.get(x, y); if ((color & 255) - (color >>> 16) > 90) xs.push(x); }
        if (xs.length) rows.push(xs.reduce((a, x) => a + x, 0) / xs.length);
      }
      return rows[rows.length - 1]! - rows[0]!;
    };
    expect(trimAt(false, 'sash')).toBeGreaterThan(4);
    expect(trimAt(true, 'sash')).toBeGreaterThan(4);
  });
  it('makes six different guernseys, front and back', () => {
    for (const view of ['front', 'back'] as const) {
      const art = (['sash', 'vee', 'hoops', 'stripes', 'yoke', 'plain'] as const).map((design) => paintFootballer({ ...local[1]!, kit: { ...local[1]!.kit, design } }, pic('idle', 0, { view })).data);
      for (let i = 0; i < art.length; i++) for (let j = 0; j < i; j++) {
        let n = 0;
        for (let k = 0; k < art[i]!.length; k += 4) if (art[i]![k] !== art[j]![k]) n++;
        expect(n, `${view} ${i} ${j}`).toBeGreaterThan(20);
      }
    }
  });
});

describe('the cast', () => {
  it('draws a man the same in every match', () => {
    expect(footballerTeam(TEAMS.local!, 'home').map(footballerTag)).toEqual(local.map(footballerTag));
  });
  it('gives every man on the ground a look of his own, and a mullet or two to each side', () => {
    for (const men of [local, away]) {
      expect(new Set(men.map((m) => `${m.look.head} ${m.look.hair}`)).size).toBe(men.length);
      const mullets = men.filter((m) => m.look.head === 'mullet').length;
      expect(mullets).toBeGreaterThanOrEqual(2);
      expect(mullets).toBeLessThanOrEqual(3);
      expect(men.filter((m) => m.look.head === 'headgear').length).toBeLessThanOrEqual(1);
    }
    expect(new Set([...local, ...away].map(footballerTag)).size).toBe(local.length + away.length);
  });
  it('builds a ruck tall and lean, a small forward short, and a key defender broad', () => {
    const ruck = shapeFor('ruck', 203), crumber = shapeFor('small-forward', 176), back = shapeFor('key-defender', 196), wing = shapeFor('wing', 184);
    expect(ruck.rise - crumber.rise).toBeGreaterThan(8);
    expect(back.shoulder).toBeGreaterThan(ruck.shoulder);
    expect(ruck.shoulder).toBeGreaterThan(crumber.shoulder);
    expect(back.arm).toBeGreaterThan(wing.arm);
    expect(Object.keys(SHAPES)).toHaveLength(7);
    const tall = (f: Footballer): number => { const b = ink(paintFootballer(f, pic('idle'))); return b.y1 - b.y0; };
    expect(tall(giant) - tall(rover)).toBeGreaterThan(8);
  });
  it('sends visitors out in white shorts when their own are dark', () => {
    const dark = Object.values(TEAMS).find((t) => ((t.kit.shorts >>> 8) & 255) < 90)!;
    expect(footballerTeam(dark, 'home')[0]!.kit.shorts).toBe(dark.kit.shorts);
    expect(footballerTeam(dark, 'away')[0]!.kit.shorts).toBeGreaterThan(0xf00000);
  });
  it('dresses the umpires for the job', () => {
    const [field, boundary, goal] = (['field', 'boundary', 'goal'] as const).map(umpireLook);
    expect(field!.num ?? boundary!.num ?? goal!.num).toBeUndefined();
    expect(field!.kit).toEqual(boundary!.kit);
    expect(footballerTag(field!)).not.toBe(footballerTag(boundary!));
    expect(goal!.dress).toBe('goal');
    // White flags over his head: a lot more of him than there was.
    const spread = (anim: FootAnim): number => { const b = ink(paintFootballer(goal!, pic(anim))); return b.x1 - b.x0; };
    expect(spread('flags')).toBeGreaterThan(spread('idle') * 1.8);
  });
});
