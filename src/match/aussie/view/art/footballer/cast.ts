// src/match/aussie/view/art/footballer/cast.ts — which face, hair, body and boots each man has. All of
// it is hashed from his club and his name, so he is drawn the same in every match, on every seed and
// after every seek, and it never touches the match's dice. Nobody wears a helmet here: hair is how you
// tell twelve men apart, so a side shares out the cuts and only the mullets come round twice. The
// umpires are cast here too.
import { buildKit, luminance } from '../../../../../art/match/kit';
import { faceDetails } from '../../../../../art/prototype/details';
import type { ChibiLook } from '../../../../../labs/art/chibi/identity';
import { dye, mix, palette, type Colour, type Ramp } from '../../../../../labs/art/chibi/ink';
import type { Side } from '../../../ground';
import type { Footballer as Listed, Kit, TeamSheet } from '../../../sheets';
import type { UmpireKind } from '../../contracts';
import { shapeFor, type Shape } from './build';
import type { Dress, Gear } from './kit';
import { FIELD_KIT, GOAL_KIT, WHITE } from './officials';

/** A man to draw. */
export interface Footballer {
  /** His club and his name, or which umpire he is. */
  id: string;
  /** On his back; an umpire has none. */
  num?: number;
  look: ChibiLook;
  shape: Shape;
  gear: Gear;
  kit: Kit;
  dress: Dress;
}

const SKIN = [0xf3c9a0, 0xf3c9a0, 0xd59a68, 0xd59a68, 0xb97a4e, 0x8a5636, 0x6d4334] as const;
/** Hair for the lighter skins, sun and all, and for the rest. */
const FAIR_HAIR = [0x16141c, 0x3a2416, 0x3a2416, 0x9c4a2b, 0xc9973f, 0xc9973f, 0xe6c878] as const;
const DARK_HAIR = [0x16141c, 0x16141c, 0x3a2416] as const;
const CUTS = ['short', 'buzz', 'curls', 'braids', 'mohawk', 'bald', 'ponytail', 'flatTop', 'headband', 'mullet', 'mullet'] as const;
/** The twelfth man's: one more mullet, or the only soft helmet on the ground. */
const LAST = ['headgear', 'mullet', 'headgear', 'short'] as const;
const JAW = ['round', 'square', 'narrow', 'broad', 'long', 'soft'] as const;
const FEATURES = ['soft', 'strong', 'fine'] as const;
const MOUTH = ['closed', 'closed', 'smirk', 'parted', 'smile'] as const;
/** White, black, gold and one pair you can see from the car park. */
const BOOTS = [0xf3eee0, 0x293449, 0x293449, 0xe6be57, 0xf3eee0, 0x293449, 0x8fd93f, 0x4fc3e8] as const;

type Cut = (typeof CUTS)[number] | (typeof LAST)[number];
const pick = <T>(from: readonly T[], h: number): T => from[h % from.length]!;

/** FNV-1a with a final stir, so keys that differ in one letter spread over every field. */
export function hashKey(key: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
  return (h ^ (h >>> 12)) >>> 0;
}

/** The deepest skin has a warm ramp of its own, as the others do in the family's palette. */
const DEEP: Ramp = [0x2a1620, 0x4a2422, 0x6f3b28, 0x935636, 0xc48350];

function gearFor(kit: Kit, roll: (what: string) => number): Gear {
  const strap = roll('strap') % 14;
  return {
    tape: roll('tape') % 4 === 0,
    ...(roll('sleeve') % 11 === 0 && { sleeve: { on: pick(['near', 'both', 'far'] as const, roll('sleeve-arm')), ramp: dye(luminance(kit.main) > 130 ? kit.trim : mix(kit.main, 0x14101f, 0.25)) } }),
    ...(strap < 2 && { strap: strap ? ('near' as const) : ('far' as const) }),
    socksDown: roll('socks') % 7 === 0,
  };
}

interface Face { id: string; hair: number; cut: Cut; tall: boolean; club: Kit; roll: (what: string) => number }
function lookFor({ id, hair, cut, tall, club, roll }: Face, shape: Shape, skin: number, num?: number): ChibiLook {
  const beard = roll('beard') % (tall ? 3 : 5) === 0;
  const whiskers = roll('whiskers') % 7;
  const look: ChibiLook = {
    skin, hair, head: cut, jaw: pick(JAW, roll('jaw')), features: pick(FEATURES, roll('features')),
    beard, restingMouth: pick(MOUTH, roll('mouth')), build: 'athletic', tape: false, boots: pick(BOOTS, roll('boots')), stature: Math.round(shape.rise),
    ...(num !== undefined && { number: num }),
    ...(!beard && whiskers < 3 && { facialHair: whiskers < 2 ? ('moustache' as const) : ('stubble' as const) }),
    ...((cut === 'braids' || cut === 'ponytail') && { hairTie: club.trim }),
    ...(cut === 'headgear' && { headwear: { kind: 'cap' as const, color: luminance(club.trim) < 90 ? club.trim : mix(club.main, 0x14101f, 0.3) } }),
  };
  const { mark, ...finer } = faceDetails(id, look);
  return { ...look, ...finer, ...(mark !== undefined && mark !== 'ear' && { mark }) };
}

const TALL: ReadonlySet<Listed['position']> = new Set<Listed['position']>(['ruck', 'key-defender', 'key-forward']);

/** The visitors wear white shorts, as visitors do, unless theirs are pale already. */
const travelling = (kit: Kit, side: Side): Kit => (side === 'away' && luminance(kit.shorts) < 130 ? { ...kit, shorts: 0xf4f1e6 } : kit);

export function footballerTeam(sheet: TeamSheet, side: Side): Footballer[] {
  const kit = travelling(sheet.kit, side);
  const deck: (Cut | null)[] = [...CUTS, pick(LAST, hashKey(`${sheet.id}/last cut`))];
  const seen = new Set<string>();
  return sheet.men.map((m) => {
    const id = `${sheet.id}/${m.name}`;
    const roll = (what: string): number => hashKey(`${id}/${what}`);
    if (deck.filter(Boolean).length === 0) CUTS.forEach((c, i) => (deck[i] = c));
    let at = roll('cut') % deck.length;
    while (deck[at] === null) at = (at + 1) % deck.length;
    const cut = deck[at]!;
    deck[at] = null;
    const skin = pick(SKIN, roll('skin'));
    const shades = skin === SKIN[0] || skin === SKIN[2] ? FAIR_HAIR : DARK_HAIR;
    // Two mullets on one side are a tradition; two the same colour are a mistake.
    let shade = roll('hair');
    for (let i = 0; i < shades.length && seen.has(cut + pick(shades, shade)); i++) shade++;
    const hair = pick(shades, shade);
    seen.add(cut + hair);
    const shape = shapeFor(m.position, m.cm, m.stats);
    return { id, num: m.num, shape, gear: gearFor(kit, roll), kit, dress: 'player' as const, look: lookFor({ id, hair, cut, tall: TALL.has(m.position), club: kit, roll }, shape, skin, m.num) };
  });
}

/** The man in the middle is fit, the ones on the line are fitter, and the one with the flags has a good lunch. */
const OFFICIALS: Readonly<Record<UmpireKind, { skin: number; hair: number; cut: Cut; shape: Shape }>> = {
  field: { skin: 0xd59a68, hair: 0x3a2416, cut: 'short', shape: { ...shapeFor('wing', 181), arm: 1 } },
  boundary: { skin: 0x8a5636, hair: 0x16141c, cut: 'buzz', shape: shapeFor('wing', 178) },
  goal: { skin: 0xf3c9a0, hair: 0xb9b4b8, cut: 'bald', shape: { ...shapeFor('midfielder', 180), middle: 19.5, belt: 18.5 } },
};
export function umpireLook(kind: UmpireKind): Footballer {
  const { skin, hair, cut, shape } = OFFICIALS[kind];
  const id = `umpire/${kind}`;
  const kit = kind === 'goal' ? GOAL_KIT : FIELD_KIT;
  const roll = (what: string): number => hashKey(`${id}/${what}`);
  const look = lookFor({ id, hair, cut, tall: false, club: kit, roll }, shape, skin);
  const { facialHair: _, ...clean } = look;
  return {
    id, shape, kit, dress: kind === 'goal' ? 'goal' : 'umpire', gear: { tape: false, socksDown: false },
    look: { ...clean, beard: false, boots: 0x293449, restingMouth: 'closed', ...(kind === 'goal' && { facialHair: 'moustache' as const }) },
  };
}

const painted = new WeakMap<Footballer, Colour>();
/** Every ramp he is painted in. */
export function colourOf(f: Footballer): Colour {
  let c = painted.get(f);
  if (!c) {
    const kit = { ...buildKit(f.kit.main, f.kit.trim, 'plain'), sock: f.kit.socks, sockHoop: f.kit.sockTrim };
    c = palette(f.look, kit, f.kit.trim, f.kit.shorts);
    if (f.look.skin === 0x6d4334) c = { ...c, skin: DEEP };
    // Pale cloth keeps its shade light, or the reduction makes dirt of it.
    if (luminance(f.kit.shorts) > 200) c = { ...c, pants: [c.pants[0], mix(c.pants[1], c.pants[2], 0.4), c.pants[2], c.pants[3], c.pants[4]] };
    if (luminance(f.kit.main) > 200) c = { ...c, top: [c.top[0], mix(c.top[1], c.top[2], 0.3), c.top[2], c.top[3], c.top[4]] };
    if (f.dress === 'goal') c = { ...c, top: WHITE };
    painted.set(f, c);
  }
  return c;
}
