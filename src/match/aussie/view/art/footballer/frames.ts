// src/match/aussie/view/art/footballer/frames.ts — painted frames, kept. Twenty-four men and their
// umpires in three views, both ways, over three hundred and more frames is thousands of pictures, so
// nothing is painted until it is first wanted, only a few are painted in any one frame of the match,
// and what is kept is bounded: the least recently seen go first. A man whose picture isn't ready wears
// the nearest one of the same action that is. The store and its packing are the rugby match's own
// (labs/art/trial/store.ts and codec.ts).
import { PixelBuffer } from '../../../../../art/pixel';
import { FrameStore } from '../../../../../labs/art/trial/store';
import { FRAME_H, FRAME_W, HEAD, headFor, headView, packFootballer } from './body';
import type { Footballer } from './cast';
import type { Box } from './easel';
import { pack, unpack, type Packed } from './pack';
import { FRAMES, holding, LOOPS, reel, type FootAnim, type FootPicture } from './picture';
import { footballerPose } from './poses';

/** Room for a whole match's worth of pictures and a ceiling on their memory. */
export const LIMITS = { frames: 12288, bytes: 24 * 1024 * 1024, heads: 800 } as const;

/** New pictures in one frame of the match: for anybody, for somebody who can't wait, and how many frames makes anybody that. */
export const PAINT = { most: 2, hard: 3, wait: 3 } as const;

/**
 * What nearly every man on the ground is seen doing inside the first minute, all twelve steps of it and
 * from all sides, the likeliest first: painted ahead, or the first minute is where it all comes due.
 */
const COMMON: readonly FootAnim[] = ['run', 'jog', 'walk', 'backpedal'];
const WAYS: readonly Pick<FootPicture, 'view' | 'left'>[] = (['side', 'front', 'back'] as const).flatMap((view) => [{ view, left: false }, { view, left: true }]);
/** Painting ahead while the match is on. `dead`, `live`: ms of a frame with the ball dead, and with it alive on a phone that has kept up for `steady` frames in a row; `quick`: ms between two frames that is keeping up. */
export const SPARE = { dead: 4, live: 2, quick: 19, steady: 30 } as const;

/** Actions somebody else is part of, or that the ball arrives at or leaves from: late, and the two don't meet. */
const NOW: ReadonlySet<FootAnim> = new Set<FootAnim>([
  'dropPunt', 'snap', 'handball', 'scoop', 'receive', 'chestMark', 'overheadMark', 'specky', 'fumble', 'ridden', 'fly', 'spoil', 'ruck', 'tackle', 'tackled', 'bringDown', 'bounceDown', 'throwUp', 'throwIn', 'goalSignal', 'behindSignal',
]);
/** Which actions read which of a picture's extras. The rest are left out of the key, so they can't split it. */
const TIRES: ReadonlySet<FootAnim> = new Set<FootAnim>(['idle', 'jog', 'walk']);
const REACHES: ReadonlySet<FootAnim> = new Set<FootAnim>(['receive', 'fumble', 'chestMark']);
const PUSHES: ReadonlySet<FootAnim> = new Set<FootAnim>(['bodyUp', 'ruck']);

/** A name for everything painted into a man that isn't his pose: the same name, the same art. */
export function footballerTag(f: Footballer): string {
  return JSON.stringify([f.num, f.look, f.shape, f.gear, f.kit, f.dress]);
}

/** One picture's key: two pictures that would paint the same pixels share it. `frame` stands in for the picture's own. */
export function pictureKey(p: FootPicture, frame = p.frame): string {
  const { anim } = p;
  // A man with the ball coming to him is posed for it before he has it.
  const ball = p.ball ? (holding({ ...p, frame }) ? 'b' : 'c') : '';
  const extra =
    (TIRES.has(anim) && p.tired ? 't' : '') +
    (REACHES.has(anim) && p.reach && p.reach !== 'chest' ? p.reach[0]! : '') +
    (PUSHES.has(anim) && p.push ? 'p' + p.push : '') +
    (anim === 'ruck' && p.manner ? 'm' + p.manner : '') +
    ((anim === 'down' || anim === 'getUp') && p.flat ? 'f' : '');
  return `${anim}/${reel(anim, frame)}/${p.view}${p.left ? '<' : '>'}${ball}${p.blink ? 'z' : ''}/${extra}`;
}

/** Facing left is facing right in a mirror, but for a number, and for a sash that has to stay on its shoulder. */
const mirrors = (f: Footballer, p: FootPicture): boolean => f.kit.design !== 'sash' && !(p.view === 'back' && f.num !== undefined);

const wordsOf = ({ data }: PixelBuffer): Int32Array => new Int32Array(data.buffer, data.byteOffset, data.length / 4);

/** What a man's canvas has on it: the picture's key, whose it is, whether the ball is in it, and how many frames he has waited for the one he wants. */
export interface Worn {
  shown: string;
  man: Footballer | null;
  ball: boolean;
  waited: number;
}

export const bare = (): Worn => ({ shown: '', man: null, ball: false, waited: 0 });

export class FootballerFrames {
  private readonly frames: FrameStore<Packed>;
  private readonly heads: FrameStore<Packed>;
  private readonly face = new PixelBuffer(HEAD.w, HEAD.h);
  /** Short stand-ins for the tags, so a key stays short. */
  private readonly tags = new Map<string, string>();
  private readonly known = new WeakMap<Footballer, string>();
  private painted = 0;
  /** New pictures asked for this frame, and whether there is no counting them. */
  private spent = 0;
  private free = true;
  private most = 0;
  private stood = 0;
  /** Still to be painted ahead, how many there were, and how long this phone has been keeping up. */
  private queue: Iterator<readonly [Footballer, FootPicture]> | null = null;
  private due = 0;
  private done = 0;
  private quick = 0;

  constructor(limits: { frames: number; bytes: number; heads: number } = LIMITS) {
    this.frames = new FrameStore(limits.frames, limits.bytes);
    this.heads = new FrameStore(limits.heads, limits.heads * HEAD.w * HEAD.h);
  }

  /** The key a man's picture goes by. */
  key(f: Footballer, p: FootPicture, frame = p.frame): string {
    let id = this.known.get(f);
    if (id === undefined) {
      const tag = footballerTag(f);
      id = this.tags.get(tag);
      if (id === undefined) this.tags.set(tag, (id = '#' + this.tags.size.toString(36)));
      this.known.set(f, id);
    }
    return `${id} ${pictureKey(p, frame)}`;
  }

  /** The key it is kept under: one drawing does for both ways round where it can. */
  private home(f: Footballer, p: FootPicture, key: string): string {
    return p.left && mirrors(f, p) ? key.replace('<', '>') : key;
  }

  /** A new frame of the match. `all`: every picture is wanted at once (a seek, a step, a pause). */
  begin(all: boolean): void {
    this.spent = 0;
    this.free = all;
  }

  /** The nearest frame of the same action that is painted and has the ball where this one does. The one just gone beats the one to come. */
  private nearest(f: Footballer, p: FootPicture): string | null {
    const n = FRAMES[p.anim], at = reel(p.anim, p.frame), loops = LOOPS.has(p.anim);
    const ball = holding(p);
    for (let d = 1; d < (loops ? n / 2 + 1 : n); d++) for (const frame of [at - d, at + d]) {
      if ((!loops && (frame < 0 || frame >= n)) || holding({ ...p, frame }) !== ball) continue;
      const key = this.key(f, p, frame);
      if (this.frames.has(this.home(f, p, key))) return key;
    }
    return null;
  }

  /**
   * The key of the picture to put on a canvas now, or null to leave what is on it: it is the same one,
   * or neither it nor anything near it is painted and there is no paint left this frame.
   */
  next(on: Worn, f: Footballer, p: FootPicture): string | null {
    let key = this.key(f, p);
    if (key === on.shown) {
      on.waited = 0;
      return null;
    }
    const ball = holding(p);
    if (!this.free && !this.frames.has(this.home(f, p, key))) {
      const urgent = NOW.has(p.anim) || on.man !== f || on.ball !== ball || on.waited >= PAINT.wait;
      if (this.spent >= (urgent ? PAINT.hard : PAINT.most)) {
        on.waited++;
        const near = this.nearest(f, p);
        if (near === null || near === on.shown) return null;
        this.stood++;
        key = near;
      } else this.spent++;
    } else if (!this.frames.has(this.home(f, p, key))) this.spent++;
    if (!this.free) this.most = Math.max(this.most, this.spent);
    if (key === this.key(f, p)) on.waited = 0;
    on.shown = key;
    on.man = f;
    on.ball = ball;
    return key;
  }

  /** Fill `out` (FRAME_W x FRAME_H) with a man's picture, painting it if it isn't kept. Returns the box he fills. */
  read(f: Footballer, p: FootPicture, out: PixelBuffer, key = this.key(f, p)): Box {
    if (out.w !== FRAME_W || out.h !== FRAME_H) throw new Error('A footballer is painted ' + FRAME_W + ' x ' + FRAME_H);
    const home = this.home(f, p, key), turned = home !== key;
    const px = wordsOf(out);
    px.fill(0);
    return unpack(this.frames.get(home) ?? this.paint(f, turned ? { ...p, left: false } : p, home), px, FRAME_W, turned);
  }

  /** A new picture, and into the store with it. */
  private paint(f: Footballer, p: FootPicture, home: string): Packed {
    const pose = footballerPose(f.shape, p);
    // One face, expression and swing of the hair in one view is one drawing, whatever the body is doing.
    const name = [home.slice(0, home.indexOf(' ')), headView(p, pose), pose.mouth ?? '', pose.eyes ?? '', pose.hairSway, p.blink ? 'z' : ''].join(' ');
    let head = this.heads.get(name);
    if (!head) {
      head = pack(wordsOf(headFor(f, p, pose)), HEAD.w, { x0: 0, y0: 0, x1: HEAD.w, y1: HEAD.h });
      this.heads.put(this.heads.epoch, name, head);
    }
    const px = wordsOf(this.face);
    px.fill(0);
    unpack(head, px, HEAD.w);
    const kept = packFootballer(f, p, { pose, face: this.face });
    this.painted++;
    this.frames.put(this.frames.epoch, home, kept);
    return kept;
  }

  /** These are the people: `ahead` starts on what they will all soon be doing. */
  prepare(people: readonly Footballer[]): void {
    this.queue = common(people);
    this.due = COMMON.reduce((n, anim) => n + FRAMES[anim], 0) * WAYS.length * people.length;
    this.done = 0;
  }

  /** Paint ahead for `ms`, and say how far through it is, 0 to 1. */
  ahead(ms: number): number {
    const till = performance.now() + ms;
    while (this.queue && performance.now() < till) {
      // A few hundred may be there already from the match before: those cost nothing.
      for (let i = 0; i < 8; i++) {
        const next = this.queue.next();
        if (next.done) {
          this.queue = null;
          break;
        }
        this.done++;
        const [f, p] = next.value;
        const home = this.home(f, p, this.key(f, p));
        if (this.frames.has(home)) continue;
        this.paint(f, home.includes('<') ? p : { ...p, left: false }, home);
        if (performance.now() >= till) break;
      }
    }
    return this.queue ? this.done / this.due : 1;
  }

  /** After a frame of the match, `delta` ms after the last one: some of it goes on painting ahead if nobody is going to miss it. `dead`: so is the ball. */
  spare(delta: number, dead: boolean): void {
    this.quick = delta <= SPARE.quick ? this.quick + 1 : 0;
    // What it had to paint comes first, and the two of them never fall on one frame.
    if (this.spent === 0 && (dead || this.quick > SPARE.steady)) this.ahead(dead ? SPARE.dead : SPARE.live);
  }

  /** For the lab: pictures painted since kick-off, the most in one frame of play, how often a man wore the one next to his, and what is kept. */
  stats(): { painted: number; most: number; stoodIn: number; kept: number; bytes: number; heads: number; evicted: number } {
    const f = this.frames.stats();
    return { painted: this.painted, most: this.most, stoodIn: this.stood, kept: f.size, bytes: f.bytes, heads: this.heads.stats().size, evicted: f.evictions };
  }

  clear(): void {
    this.frames.reset();
    this.heads.reset();
  }
}

function* common(people: readonly Footballer[]): Generator<readonly [Footballer, FootPicture]> {
  for (const anim of COMMON) for (const way of WAYS) for (const f of people) for (let frame = 0; frame < FRAMES[anim]; frame++) yield [f, { anim, frame, ...way, ball: false, tired: 0 }];
}
