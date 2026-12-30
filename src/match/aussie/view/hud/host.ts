// src/match/aussie/view/hud/host.ts — what every part of the HUD shares: which snapshot is on screen, whose
// colours are whose, how a man and a score are written, and where a rectangle of the layout goes on the page.
import { TICK_S } from '../../../core/engine';
import { el } from '../../../../ui/dom';
import type { Vec } from '../../../core/vec';
import type { Side } from '../../ground';
import type { Footballer, Kit, TeamSheet } from '../../sheets';
import { ballPlace, points, type AussieSnapshot, type Line } from '../../snapshot';
import type { HudFrame, HudRunner } from '../contracts';
import type { Rect } from '../layout';
import { toWorld } from '../project';

export type Teams = Readonly<Record<Side, TeamSheet>>;
export const SIDES: readonly Side[] = ['home', 'away'];

/** The snapshot whose words may be read. The runner is up to a tick ahead of the picture, and a score that changes before the ball gets there gives it away. */
export const onAir = (r: Pick<HudRunner, 'prev' | 'cur' | 'finished'>, time: number): AussieSnapshot => (r.finished || r.cur.tick <= Math.floor(time) ? r.cur : r.prev);

/** Ticks in `seconds` on the coach's wrist: played faster, a word stays up for more of the match. */
export const ticksIn = (seconds: number, speed = 1): number => (seconds * Math.max(1, speed)) / TICK_S;

/** The sheets have a side each, and a man's id says which place on which: home first. */
export function sheetOf(teams: Teams, id: number | null | undefined): Footballer | null {
  if (id === null || id === undefined) return null;
  const n = teams.home.men.length;
  return (id < n ? teams.home.men[id] : teams.away.men[id - n]) ?? null;
}
export const sideOf = (teams: Teams, id: number): Side => (id < teams.home.men.length ? 'home' : 'away');
export const idOf = (teams: Teams, side: Side, place: number): number => (side === 'home' ? place : teams.home.men.length + place);
export const nameOf = (teams: Teams, id: number | null | undefined): string => sheetOf(teams, id)?.name ?? '';

export const scoreText = (l: Line): string => `${l.goals}.${l.behinds}`;
/** `5.3 (33)`, held together so a line never breaks inside it. */
export const scoreLong = (l: Line): string => `${scoreText(l)}\u00a0(${points(l)})`;

const ONES = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'] as const;
/** `Three marks`, `One goal`. Past twelve, the figures. */
export const some = (n: number, one: string, many = `${one}s`): string => `${ONES[n] ?? n} ${n === 1 ? one : many}`;
export const low = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);
export const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
/** `a`, `a and b`, `a, b and c`. */
export const listed = (all: readonly string[]): string => (all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} and ${all[all.length - 1]!}`);
/** One of a few lines, by the moment, so a replay reads the same. */
export const oneOf = (lines: readonly string[], tick: number): string => lines[tick % lines.length]!;

// ---- Colours ----

export const hex = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;
/** Relative luminance, 0 to 1. */
function light(c: number): number {
  const ch = (v: number): number => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
  return 0.2126 * ch((c >> 16) & 255) + 0.7152 * ch((c >> 8) & 255) + 0.0722 * ch(c & 255);
}
export function contrast(a: number, b: number): number {
  const [x, y] = [light(a), light(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
const WHITE = 0xffffff;
export const INK = 0x05070d;
/** What can be read on a guernsey: his trim if it stands out, or whichever of white and ink does. */
export const inkOn = (main: number, trim?: number): number => (trim !== undefined && contrast(trim, main) >= 4.5 ? trim : contrast(WHITE, main) >= contrast(INK, main) ? WHITE : INK);
/** The club's colour that shows up against ink: the brighter of its two if the first is nearly black. */
export const glow = (k: Kit): number => (contrast(k.main, INK) >= 2.4 || contrast(k.main, INK) >= contrast(k.trim, INK) ? k.main : k.trim);

/** Dress a node in a side's colours: `--main`, `--trim`, `--ink-on`, `--glow`. */
export function wear<T extends HTMLElement>(node: T, kit: Kit): T {
  const s = node.style;
  s.setProperty('--main', hex(kit.main));
  s.setProperty('--trim', hex(kit.trim));
  s.setProperty('--ink-on', hex(inkOn(kit.main, kit.trim)));
  s.setProperty('--glow', hex(glow(kit)));
  return node;
}
/** The front of a guernsey as a CSS background, for a disc: a sash still reads as a sash at 40 px. */
export function guernseyPaint(k: Kit): string {
  const [m, t] = [hex(k.main), hex(k.trim)];
  switch (k.design) {
    case 'sash': return `linear-gradient(135deg, ${m} 0 37%, ${t} 37% 63%, ${m} 63%)`;
    case 'vee': return `conic-gradient(from -52deg at 50% 74%, ${t} 0 104deg, ${m} 0)`;
    case 'hoops': return `repeating-linear-gradient(${m} 0 9px, ${t} 9px 18px)`;
    case 'stripes': return `repeating-linear-gradient(90deg, ${m} 0 9px, ${t} 9px 18px)`;
    case 'yoke': return `linear-gradient(${t} 0 36%, ${m} 36%)`;
    case 'plain': return m;
  }
}
/** His number on a scrap of guernsey. */
export const shirt = (kit: Kit, num: number, cls = ''): HTMLElement => wear(el('b', { class: `ah-shirt ${cls}`.trim(), text: String(num) }), kit);

/** The siren has gone and that was the match, though they are still out there shaking hands. */
export const isOver = (s: AussieSnapshot): boolean => s.finished || s.phase === 'over' || (s.clock !== null && s.phase === 'dead' && s.reason === 'time');

// ---- Places on the page ----

/** Put a node exactly on a rectangle of the layout. */
export function put(node: HTMLElement, r: Rect): void {
  const s = node.style;
  s.left = `${r.x}px`;
  s.top = `${r.y}px`;
  s.width = `${r.w}px`;
  s.height = `${r.h}px`;
}
/** Where a place on the ground, `z` metres up, is on the page. */
export function onPage(f: Pick<HudFrame, 'layout' | 'window'>, at: Vec, z = 0): Vec {
  const w = toWorld(at.x, at.y, z);
  const r = f.layout.field;
  return { x: r.x + ((w.x - f.window.x) / f.window.w) * r.w, y: r.y + ((w.y - f.window.y) / f.window.h) * r.h };
}

/** CSS px round a line of words the ball is given: most of a man. */
const AROUND = 34;
/** Is the ball, or the man with it, behind this box? */
export function ballBehind(r: Rect, s: AussieSnapshot, f: HudFrame): boolean {
  const b = ballPlace(s.ball, f.time, s.men);
  const p = onPage(f, b.at, b.z);
  return p.x > r.x - AROUND && p.x < r.x + r.w + AROUND && p.y > r.y - AROUND && p.y < r.y + r.h + AROUND;
}

/** Only what changed is written: the HUD is asked for every frame. */
export function setText(node: HTMLElement, text: string): void {
  if (node.textContent !== text) node.textContent = text;
}
