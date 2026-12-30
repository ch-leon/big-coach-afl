// src/ui/screens/drillPicker.ts — who trains: the second step of a drill (drills.ts). Run drill
// opens it over the drill cards. It is Matchday's pitch, the nine in their lanes with the bench and
// the reserves beside them, so the whole squad is here with their faces. A card shows
// the stat now and what the session adds, or why he can't train. Tap one to three, then Start drill.

import { getState, type GameState, type Player } from '../../core/state';
import { DEFAULT_PLAYER_COLORS } from '../../config';
import { DRILL_MAX_PLAYERS, type DrillDef } from '../../data/drills';
import { playerStars } from '../../data/player';
import { kitFromColors } from '../../art/match/kit';
import { portraitDataUrl } from '../../art/portrait';
import { drillBlockText, drillCandidates, drillClub, drillPlayerPreview, type DrillBlock, type DrillPlayerPreview } from '../../systems/drills';
import { PLAYER_ID } from '../../systems/fixtures';
import { POSITION_SHORT } from '../../systems/lineup';
import { focusLabel } from '../../systems/training';
import { setBackLayer } from '../back';
import { backButton, button, el, hintScroll, keepScroll, screenHead } from '../dom';
import { ensurePartsStyles, playerCard } from '../parts';
import { ensureLineupStyles, pitchLanes, shortName } from './lineup';

/** A gain to the hundredth the rules work in, without trailing zeros past one decimal. */
export const gainText = (n: number): string => `+${Number.isInteger(n * 10) ? n.toFixed(1) : n.toFixed(2)}`;
const one = (n: number): string => (Math.round(n * 10) / 10).toFixed(1);

/** "62.3 → 62.8" or "Out 3 wk → 2 wk". */
export function changeText(p: DrillPlayerPreview): string {
  return p.stat ? `${one(p.before)} → ${one(p.after)}` : `Out ${p.before} wk → ${p.after ? `${p.after} wk` : 'fit'}`;
}

/** Why he can't train, short enough for his card. A tap gives the whole reason. */
const BLOCK_SHORT: Readonly<Record<DrillBlock, string>> = {
  away: 'Away', injured: 'Injured', 'not-shown': 'Not his stat', 'at-ceiling': 'At ceiling', 'not-injured': 'Fit',
};

/** The squad where Matchday has it: the saved nine by slot, the bench, then everyone else. Nobody is left out. */
export function squadPlaces(s: Pick<GameState, 'squad' | 'lineup'>): { starters: (Player | null)[]; bench: Player[]; reserves: Player[] } {
  const left = new Map(s.squad.map(p => [p.id, p]));
  const take = (id: string | null): Player | null => {
    const p = id === null ? undefined : left.get(id);
    if (p) left.delete(p.id);
    return p ?? null;
  };
  const starters = s.lineup.starters.map(take);
  const bench = s.lineup.bench.map(take).filter(p => p !== null);
  return { starters, bench, reserves: [...left.values()] };
}

export interface DrillPickerIn {
  drill: DrillDef;
  price: HTMLElement;
  picked: () => readonly string[];
  /** A tap on a player: he goes in or out, or `block` is why he can't. */
  onTap: (player: Player, block: DrillBlock | null) => void;
  onStart: () => void;
  onBack: () => void;
  /** The line under the drill's name, and whether Start is off. */
  status: () => { text: string; warn: boolean; off: boolean };
}

export interface DrillPicker { el: HTMLElement; start: HTMLButtonElement; render: () => void; dispose: () => void }

export function drillPicker(o: DrillPickerIn): DrillPicker {
  ensureLineupStyles();
  ensurePartsStyles();
  const { drill } = o;
  const start = button('Start drill', o.onStart, { class: 'nrl-btn-primary' });
  start.setAttribute('data-drill-start', '');
  start.setAttribute('aria-describedby', 'nrl-drill-pick-status');
  const status = el('div', { class: 'nrl-screen-sub', attrs: { role: 'status', id: 'nrl-drill-pick-status', 'data-drill-pick-status': '' } });
  const field = el('div', { class: 'nrl-lineup-field' });
  const side = el('div', { class: 'nrl-side-cards nrl-drill-pick-side' });
  const root = el('div', { class: 'nrl-drill-pick', attrs: { role: 'group', 'aria-label': `${drill.name}: pick players`, 'data-drill-picker': drill.id } },
    screenHead(drill.name, { lead: [backButton('Drills', o.onBack)], sub: status, controls: [o.price, start] }),
    el('div', { class: 'nrl-lineup nrl-drill-pick-squad' }, el('div', { class: 'nrl-lineup-body' }, field, side)));
  const unhint = [hintScroll(field), hintScroll(side)];
  const dropBack = setBackLayer(root, o.onBack);

  function render(): void {
    const s = getState();
    const kit = kitFromColors(s.league.clubs.find(c => c.id === PLAYER_ID)?.colors ?? DEFAULT_PLAYER_COLORS, PLAYER_ID);
    const blocks = new Map(drillCandidates(drillClub(s), drill.id).map(c => [c.player.id, c.block]));
    const picked = o.picked();
    const full = picked.length >= DRILL_MAX_PLAYERS;

    const card = (p: Player, position = p.position): HTMLElement => {
      const block = blocks.get(p.id) ?? null;
      const on = picked.includes(p.id);
      const change = block ? null : drillPlayerPreview(drill, p);
      const said = block ? drillBlockText(block, drill)
        : change!.stat ? `${focusLabel(change!.stat)} ${changeText(change!)}, ${gainText(change!.gain)}` : changeText(change!);
      const c = playerCard({ portrait: portraitDataUrl(p, kit), name: shortName(p.name), stars: playerStars(p),
        position: POSITION_SHORT[position], fitness: { tone: 'muted', word: said } });
      c.querySelector('.nrl-pcard-fit')?.remove();
      // The stars give way to what this drill does for him.
      c.querySelector('.nrl-pcard-foot')!.replaceChildren(
        block ? el('span', { class: 'nrl-drill-pick-why', text: BLOCK_SHORT[block] })
          : el('span', { class: 'nrl-drill-pick-change nrl-num', attrs: { 'data-drill-change': '' } },
            change!.stat ? one(change!.before) : `${change!.before} wk → ${change!.after ? `${change!.after} wk` : 'fit'}`,
            ...(change!.stat ? [el('span', { class: 'nrl-pos', text: gainText(change!.gain) })] : [])),
        el('span', { class: 'nrl-pcard-pos', text: POSITION_SHORT[position] }));
      if (on) c.append(el('span', { class: 'nrl-drill-pick-tick', text: '✓', attrs: { 'aria-hidden': 'true' } }));
      c.setAttribute('role', 'checkbox');
      c.setAttribute('aria-checked', String(on));
      c.setAttribute('aria-label', `${p.name}, ${POSITION_SHORT[position]}, ${said}`);
      c.setAttribute('data-drill-player', p.id);
      if (block) {
        c.setAttribute('aria-disabled', 'true');
        c.setAttribute('data-drill-block', block);
      } else if (full && !on) c.setAttribute('data-dim', '');
      c.addEventListener('click', () => {
        o.onTap(p, block);
        root.querySelector<HTMLElement>(`[data-drill-player="${p.id}"]`)?.focus({ preventScroll: true });
      });
      return c;
    };

    const { starters, bench, reserves } = squadPlaces(s);
    // Whoever can train comes first among the reserves; the nine and the bench stay in their places.
    const open = (p: Player): number => Number(blocks.get(p.id) !== null);
    reserves.sort((a, b) => open(a) - open(b));
    const group = (label: string, players: Player[]): HTMLElement[] =>
      players.length ? [el('span', { class: 'nrl-drill-pick-label', text: label }), ...players.map(p => card(p))] : [];
    keepScroll(field, () => field.replaceChildren(...pitchLanes((slot, position) => {
      const p = starters[slot];
      return p ? card(p, position) : el('span', { class: 'nrl-drill-pick-empty', text: POSITION_SHORT[position] });
    })));
    keepScroll(side, () => side.replaceChildren(...group('Bench', bench), ...group('Reserves', reserves)));
    const line = o.status();
    status.textContent = line.text;
    status.classList.toggle('nrl-drill-pick-warn', line.warn);
    start.disabled = line.off;
  }

  return { el: root, start, render, dispose: () => { dropBack(); for (const off of unhint) off(); root.remove(); } };
}

export const DRILL_PICKER_CSS = `
.nrl-drill-pick { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; container: nrl-drill-pick / inline-size; }
.nrl-drill-pick-squad { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; }
.nrl-drill-pick .nrl-screen-sub.nrl-drill-pick-warn { color: var(--nrl-neg); }
.nrl-drill-pick .nrl-screen-tools { overflow: visible; }
.nrl-drill-pick .nrl-screen-tools > .nrl-btn { min-height: 44px; }
.nrl-drill-pick .nrl-pcard[aria-checked="true"] { box-shadow: 0 0 0 2px var(--nrl-accent), 0 4px 12px rgba(0, 0, 0, 0.35); }
.nrl-drill-pick .nrl-pcard[data-drill-block] { opacity: 0.45; cursor: default; }
/* No fitness dot here, so the name can use its corner. */
.nrl-drill-pick .nrl-lineup .nrl-pcard .nrl-pcard-body > .nrl-pcard-name { padding-right: 0; }
.nrl-drill-pick-tick { position: absolute; top: 3px; left: 5px; width: 16px; height: 16px; border-radius: 50%; display: flex; align-items: center; justify-content: center; background: var(--nrl-accent); color: var(--nrl-on-accent); font-size: 0.75rem; font-weight: 700; line-height: 1; }
.nrl-drill-pick-change { display: inline-flex; gap: 0.35em; font-size: 0.75rem; white-space: nowrap; color: var(--nrl-text); }
.nrl-drill-pick-why { font-size: 0.6875rem; line-height: 1.1; color: var(--nrl-text-2); }
.nrl-drill-pick-label { flex: 0 0 auto; font-family: var(--nrl-f-label); font-size: 0.6875rem; font-weight: 600; letter-spacing: 0.12em; text-transform: uppercase; color: var(--nrl-muted); }
.nrl-drill-pick-empty { flex: 0 1 10rem; min-width: 0; min-height: 44px; border-radius: 10px; border: 1px dashed var(--nrl-outline); display: flex; align-items: center; justify-content: center; color: var(--nrl-muted); font-size: 0.75rem; }
/* A small phone: the status goes under the drill's name, and the price goes (Run drill showed it). */
@container nrl-drill-pick (max-width: 33rem) {
  .nrl-drill-pick .nrl-screen-titles { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 0 10px; }
  .nrl-drill-pick .nrl-screen-titles > .nrl-back { grid-row: 1 / 3; }
  .nrl-drill-pick .nrl-screen-title { font-size: 0.875rem; white-space: normal; align-self: end; }
  .nrl-drill-pick .nrl-screen-sub { font-size: 0.75rem; line-height: 1.2; align-self: start; }
  .nrl-drill-pick .nrl-screen-tools > .nrl-cardpart-prices { display: none; }
  .nrl-drill-pick .nrl-screen-tools { flex: 0 0 auto; }
  .nrl-drill-pick .nrl-screen-titles { flex: 1 1 auto; }
  /* Lineup drops the faces here. They matter more than the position, which the lane gives. */
  .nrl-drill-pick .nrl-lineup .nrl-pcard .nrl-pcard-face { display: flex; flex-basis: 26px; }
  .nrl-drill-pick .nrl-pcard-face > img { width: 26px; height: auto; }
  .nrl-drill-pick .nrl-pcard-pos { display: none; }
  .nrl-drill-pick .nrl-pcard .nrl-pcard-body { padding-inline: 4px 2px; }
  .nrl-drill-pick .nrl-lineup .nrl-pcard .nrl-pcard-body > .nrl-pcard-name { font-size: 0.75rem; overflow-wrap: anywhere; }
}
@container nrl-drill-pick (max-width: 30rem) {
  .nrl-drill-pick .nrl-drill-pick-change { font-size: 0.625rem; gap: 3px; letter-spacing: -0.03em; }
  .nrl-drill-pick .nrl-lineup .nrl-pcard .nrl-pcard-body > .nrl-pcard-name { font-size: 0.6875rem; }
}
@container nrl-drill-pick (max-width: 25rem) {
  .nrl-drill-pick .nrl-lineup .nrl-pcard .nrl-pcard-body > .nrl-pcard-name { font-size: 0.625rem; }
}
/* Large text on the smallest phone: no room for a face beside the numbers. */
@container nrl-drill-pick (max-width: 23rem) {
  .nrl-drill-pick .nrl-lineup .nrl-pcard .nrl-pcard-face { display: none; }
  .nrl-drill-pick-tick { left: auto; right: 3px; }
}
`;
