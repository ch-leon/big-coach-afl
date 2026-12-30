// src/match/aussie/knobs.ts — every number the Aussie rules sim uses, registered by name
// with the shared knob registry. docs/specs/aussie-rules-tuning.md has a row for each.
// Percentages are written as the spec writes them (30 means 30%); distances are metres,
// speeds metres a second and times seconds. A comment names the spec section a number came
// from; one with no section is A1's own starting value.
import { knobRegistry, type Overrides } from '../core/knobs';

export const AUSSIE = {
  stat: {
    /** The spec's baselines are for two 60-rated players. */
    baseline: 60,
  },
  /** Position fit (whole-game plan, "Learn a second job"), %. */
  fit: { natural: 100, related: 92, unrelated: 80 },
  /** Height in Aerial and Ruck (§5.2): points a centimetre from `from`, capped. */
  height: { from: 190, perCm: 0.5, cap: 6 },
  /** The lab match: one long quarter, by a clock that stops from a goal to the next bounce. `outro`: seconds they are out there after the siren. */
  match: { length: 415, outro: 5, /** After a goal kicked once it has gone. */ lastGoal: 2.6 },
  /** From one bounce in the middle to the next goal, and the stops on the way. */
  passage: { deadPause: 1.8, goalPause: 3.8,
    /** Seconds the scorer's mates are round him before they head back, how many of them, and from how far, metres. */
    party: 3.4, mob: 4, mobFrom: 25,
    /** Metres the other side keeps from the man they are round. */
    clearOf: 3.4,
    setUp: 3, resetLeast: 1.5, resetMost: 6,
    /** It is not bounced or thrown in without both rucks within a metre, up to this much longer, seconds. */
    ruckWait: 4,
    /** The men not at the bounce need only be this near their spots, metres. */
    near: 15 },
  /** §5.1 The kick to a teammate, % on target by length. */
  kick: {
    short: 90, medium: 76, long: 60,
    shortTo: 12, mediumTo: 20, longTo: 32,
    pressure: 15,
    perDelivery: 0.4,
    /** Clear by this much, an on-target kick is marked this often. */
    clearBy: 2, clearMark: 92,
    /** A mark needs this much travel in the air. */
    markFrom: 10,
    /** A miss comes down this far from where it was meant. */
    missLeast: 3, missMost: 7,
    speed: 19,
    peakShort: 1.7, peakMedium: 3.2, peakLong: 7,
    /** Across the ground by this much, going no more than `switchGain` forward, is a switch. */
    switchAcross: 18, switchGain: 14,
  },
  /** §5.1 A handball. */
  handball: { free: 92, guarded: 78, freeTo: 6, most: 12, pressure: 15, perHandling: 0.4, speed: 13 },
  /** §5.2 The marking contest. The free kick row is 0 until A3 and its share goes back to the rest. */
  mark: {
    attacker: 26, defender: 13, spoil: 45, drop: 9, free: 0,
    reach: 2.2,
    /** Nobody under it, but a man this few metres short: he takes it on the half volley this often, %. */
    stretch: 1.6, halfVolley: 60,
    /** Rating points of advantage for one percentage point, and the most it can move. */
    perPoint: 0.5, most: 10,
    front: 4, runUp: 3, runUpFrom: 4.5,
    extraDefender: 9, extraAttacker: 6,
    spoilLeast: 2.5, spoilMost: 6,
    setBack: 1.7, playOn: 1.2, playOnClear: 5,
    /** Metres from the kicker the man on the mark stands it. The laws say fifteen in from a full-size ground. */
    stand: 5,
  },
  /** A ball coming down is settled this long before it lands, so men can leave the ground in time. No kick hangs for less than 1.2 s. */
  contest: { lead: 0.7 },
  /** From making up his mind to the ball leaving him, seconds. It comes out of `choose.think`. */
  wind: { kick: 0.3, snap: 0.2, handball: 0.15, /** Share of his running pace while he does it. */ pace: 0.75 },
  /** §5.3 The loose ball. */
  loose: { perMetre: 10, perPoint: 0.5, most: 15, reach: 2, grab: 0.9, extraAttacker: 5, rollMost: 5, /** How much harder a man turns back for a ball he has run past than he starts. */ prop: 1.7 },
  /** §5.4 Only two of the five rows until A3: away in time, or spilled. */
  tackle: { away: 40, spill: 22, miss: 12, reach: 1.3,
    /** Seconds from going for him to having him, and how long a man who gets nothing is out of it. */
    notice: 0.2, lunge: 0.9,
     perPoint: 0.5, most: 15, stun: 0.7, prior: 0.3, safe: 0.3,
    /** Seconds he is held before it comes out, how fast he drags the other man meanwhile, and how long he is down after. */
    holdLeast: 0.5, holdMost: 0.9, drag: 1.4, down: 1.1 },
  /** §5.5 The ruck. */
  ruck: { perPoint: 0.5, most: 25, toHand: 60, up: 1.3, peak: 5, /** Further from the drop than this as it comes down, metres, and he does not get a hand to it. */ late: 1.8 },
  /** §5.6 The shot, % goal straight in front from a set kick. */
  shot: {
    close: 92, near: 87, far: 73, beyond: 42,
    closeTo: 12, nearTo: 20, farTo: 31, most: 38,
    angle: 24, onRun: 7, snap: 14, perKicking: 0.5,
    behind: 75,
    /** A miss this close outside the post, metres, hit it. */
    post: 0.4,
    /** Going back for it: metres back, seconds to walk there, to look at the goals and to run in, and how far short of his mark he kicks it. */
    back: 6, walk: 2.3, sight: 1.2, runIn: 1.9, short: 1.2,
    /** Nobody but the man on the mark stands this near the line from him to the goals, metres either side. */
    lane: 4.5,
    /** Points a shot must be worth before a player on the move takes one. */
    runWorth: 2.2, setWorth: 2.2,
    /** … and what having one is worth on top of its points, against giving it to somebody else. */
    eager: 1,
  },
  /** The three calls (§7). Nothing here is read unless a side has one on. */
  call: {
    /** Go long: kicks into the 50 it lasts for. */
    entries: 3,
    /** Points a kick in there gains when it is for the key forward with the most on his man, and for the other one, and what one to anybody else loses. */
    target: 3.6, second: 0.8, others: 1.6,
    /** How much nearer goal he stands for it, metres; and how many times over what he has on his man counts, when everybody knows it is coming to him. */
    deep: 3, tell: 3,
    /** … and how many more men that is worth to the other side in the pack (`mark.extraDefender`), whoever he is. */
    known: 1.2,
    /** Slow it down: longest he stands there with a mark and nobody he is sure of, seconds; how sure that is, %; and Delivery he gains from taking his time. */
    look: 11, sure: 78, steady: 30,
    /** … points a kick he is sure of gains and one long down the line loses; how many times over he minds losing it; and how much shorter a lead is run, metres. */
    safe: 1, noLine: 0.6, care: 1.2, handy: 3,
    /** … and men who start this far from their own goal or nearer mind their man instead of running on, metres. */
    home: 30,
    /** Extra back: how far in front of their tall forward he plants himself, on the side the ball comes from, metres. */
    front: 3.5,
    /** … and how many more men he is worth in a pack (`mark.extraDefender`). The man he left does the same to us at the other end. */
    wall: 2,
  },
  /** Choosing what to do with the ball. Values are points a possession is worth. */
  choose: {
    think: 1.2, rushed: 0.7, again: 0.5,
    carryMost: 18, bounceEvery: 9, pressureAt: 3,
    worthBack: 0.4, worthFront: 4.4,
    turnover: 0.8, free: 0.8, noise: 0.7,
    kickLeast: 10.5,
    /** Points off a kick to a man who is covered, outside the 50, and off one that goes backward (twice over inside his own 40 m). */
    pack: 1.6, back: 0.8,
    /** … and off a handball with nobody on him this near his own goals, metres: that is a kick to anybody watching. */
    homeHand: 1.5, home: 30,
    /** Seconds after a kick lands before it can go back to the man who kicked it. */
    giveBack: 4,
    /** Handballs in a row that have gained less than `chainGain` metres before he has to do something else, and what one more costs, points. */
    chain: 2, chainGain: 6, chainCost: 4,
    /** Points off a kick at a man who has just been cut off, and for how long, seconds. */
    burnt: 1.6, burntFor: 45,
    /** A kick goes nowhere near an opponent this far in front of his boot, metres, and this far either side of the line. */
    bootClear: 1.9, bootWide: 0.75,
    /** Long down the line when nobody is on: how far, how near the boundary, and what it is worth. */
    line: 28, lineIn: 9, lineWorth: 0.6,
    /** Points a kick inside 50 gains for each point of Aerial a key forward has over his man. */
    target: 0.08,
    /** What a handball gives up against a kick, in points: it gains no ground. Less with a man on him. */
    handball: 0.85, handballRushed: 0.6,
  },
  /** Off the ball (shape.ts). */
  shape: {
    follow: 0.48, across: 0.22,
    /** Nobody holds a spot nearer either goal line than this, and the wing stays this close to the line, metres. */
    deepest: 9, wide: 7,
    /** Metres goal side a defender stands: tight, and how much further off once the ball is `sagFrom` + `sagOver` away from his man. `offMost`: some stand further off than others. */
    guardOff: 2.2, sag: 3, sagFrom: 9, sagOver: 15, offMost: 2.3,
    /** How far a man who is sagging folds in toward the corridor, 0 to 1. */
    fold: 0.16,
    /** An opponent this near goal with the ball this near it is minded closely: only this share of the sag. */
    danger: 28, dangerBall: 58, dangerSag: 0.5,
    /** Forwards without it drift back toward their own spots once the ball is this far off, 0 to 1. */
    zone: 0.45, zoneFrom: 26,
    /** Seconds behind his man each defender is. */
    lateLeast: 0.2, lateMost: 0.6,
    /** Metres a man's place moves before he bothers to, a long way from the ball. */
    fidget: 1.6,
    /** Metres an attacker works himself off the nearest man while he waits. */
    slip: 1.5,
    /** Seconds before a defender reads a kick off the boot and turns to the drop. */
    react: 0.5,
    /** Seconds later he is to all of that for each point of Footy IQ under the baseline, and sooner for each one over. */
    read: 0.03,
    leadFrom: 9, leadTo: 42, leadLength: 13, leadLeast: 1.2, leadMost: 1.9, leadRest: 3,
    /** Men of the side with the ball on a lead at once. */
    leaders: 3,
    /** The man free behind the ball: how far behind it, and how long he has the job. */
    spareLeast: 12, spareMost: 26, spareFor: 5,
    /** The man running past for the handball: how far to the side, how fast he goes by, and the furthest he comes from. */
    outletOff: 4.5, outletPace: 4.5, outletFrom: 16,
    /** The second man at whoever has it cuts off the way to goal from this far. */
    coverOff: 7,
    /** The first man stands this far off while he cannot tackle yet, or while the ball is on its way to the boot. */
    pressOff: 1.8,
    /** What men who are not in a contest keep between them, and what a team-mate gives the man with it, metres; and how hard they mind, metres a second each tick. */
    elbow: 1.7, berth: 3.2, shove: 0.3,
    walk: 1.5, hurry: 1.3,
    jog: 0.62, run: 0.88,
  },
  /** A ball coming down with men under it. */
  pack: {
    /** Most men going up for it, both sides together. */
    up: 3,
    /** Metres in front of the drop and behind it that the two crumbers wait, and how long before it lands they go in, seconds. */
    front: 2.6, back: 2.4, early: 0.25,
    /** Everybody else keeps this far off a pack, a loose ball or a tackle, metres. */
    clear: 6.5,
    /** … and a man this near one with no part in it gets out of there, metres. */
    room: 3.4,
    /** The second man after a loose ball only goes in if he is this close behind the first, metres. */
    second: 1.6,
    /** … and waits this far off it for whatever comes out, metres. */
    ring: 2.8,
  },
  /** Out of bounds: thrown back in over the boundary umpire's head. */
  throwIn: { far: 9, up: 1.3, peak: 5.5, least: 1.4, most: 4, ruckFrom: 26, clear: 9 },
  /** Out on the full: taken this far in from the line, metres. */
  freeKick: { inFrom: 1.5, pause: 1.3 },
  /** After a behind. `zone`: metres the other side stands off in front of the man they mind, and `pocket`: off the two short ones. `kick`: the shortest one worth having. */
  kickIn: { kick: 15, steady: 35, wait: 5, out: 3.5, least: 0.6, most: 5, toss: 0.7, look: 1.5, stand: 8, zone: 6, pocket: 20 },
};

const registry = knobRegistry(AUSSIE, { hint: 'docs/specs/aussie-rules-tuning.md lists them' });
export const checkAussie = (over: Overrides): string[] => registry.check(over);
export const applyAussie = (over: Overrides): (() => void) => registry.apply(over);
export const listAussie = (): { path: string; value: number }[] => registry.list();
