// src/ui/screens/drills.ts — the Drills screen (#965, docs/specs/club-loop-stage-1.md).
// TRAINING ▸ Drills (#1377): the weekly focus on top, then the drills. Two steps: pick a drill
// here and tap Run drill, then pick who trains on the pitch (drillPicker.ts) and tap Start drill.
// That checks the picks against the live career, saves the session and shows the gains, with Run
// again for the same players. A locked drill names its building and an unaffordable one what it is
// short. Only in League careers with Card Week off.

import { bus } from '../../core/events';
import { getState, type GameState } from '../../core/state';
import { DRILL_MAX_PLAYERS, DRILLS, drillDef, type DrillDef, type DrillId } from '../../data/drills';
import { DRILL_PRICE_MULTIPLIER } from '../../data/economySinks';
import { CURRENCY_LABEL, FACILITY_CATALOG } from '../../data/facility';
import { clubLoopOn } from '../../systems/clubLoop';
import { captureDrillPreview, confirmDrill, drillHeldProblem } from '../../systems/drillCommit';
import {
  canAfford, drillBlockText, drillCandidates, drillClub, drillCost, drillPlayerPreview, drillPriceView, drillUnlocked,
  type DrillPlayerPreview, type DrillPreview,
} from '../../systems/drills';
import { focusLabel } from '../../systems/training';
import { cardFace, ensureCardPartStyles, priceBadge, type CardCurrencyAmount } from '../cards';
import { drillPicture } from '../cards/clubPictures';
import { balanceRow, SHOWN_CURRENCIES } from '../clubLoop';
import { backButton, button, closeModal, el, keepScroll, openModal, openScreen, screenHead } from '../dom';
import { trainingTabs } from '../dockTabs';
import { trainingFocusStrip } from '../trainingFocus';
import { confirmDialog } from '../parts';
import { missionSpendWarning } from '../../systems/miniMissions/headroom';
import { DRILL_ANIMATION_CSS, drillStill, playDrillAnimation } from './drillAnimation';
import { changeText, drillPicker, DRILL_PICKER_CSS, gainText, type DrillPicker } from './drillPicker';

function drillSpendWarning(s: GameState, changes: readonly DrillPlayerPreview[]) {
  for (const change of changes) {
    const player = s.squad.find(p => p.id === change.playerId);
    const warning = player && change.stat && missionSpendWarning(s,player,change.stat,change.after);
    if (warning) return warning;
  }
  return undefined;
}

/** What the drill does to each player: "Speed +0.5" or "1 week off an injury". */
export function drillEffectText(drill: DrillDef): string {
  return drill.effect.kind === 'stat' ? `${focusLabel(drill.effect.stat)} ${gainText(drill.effect.gain)}` : `${drill.effect.weeks} week off an injury`;
}

/** Why a drill can't run now, or null: its building is missing, or the bank is short. */
export function drillLockText(state: Parameters<typeof drillClub>[0], drill: DrillDef): string | null {
  const club = drillClub(state);
  if (!drillUnlocked(club.facilities, drill)) return `Needs a ${FACILITY_CATALOG[drill.building].name}`;
  if (canAfford(club, drill)) return null;
  const cost = drillCost(drill, club);
  return `Need ${SHOWN_CURRENCIES.filter(c => club.balance[c] < cost[c]).map(c => `${cost[c] - club.balance[c]} more ${CURRENCY_LABEL[c]}`).join(' and ')}`;
}

/** Use the current quote, including the usual price when a sponsor changes it. */
function cardPrice(cost: DrillPreview['cost'], was?: DrillPreview['usualCost'] | null): CardCurrencyAmount[] {
  return SHOWN_CURRENCIES.filter(c => cost[c] > 0).map(currency => ({
    kind: 'currency', currency, amount: cost[currency],
    ...(was && was[currency] !== cost[currency] ? { was: was[currency] } : {}),
  }));
}

let selectedDrill: DrillId | null = null;

/**
 * Open TRAINING ▸ Drills. Returns null (opening nothing) outside the club loop, where the
 * TRAINING tab opens the focus alone (training.ts). From the tab it is keyed 'training';
 * from a shortcut with a way back (a Build facility's Open Drills, a mini mission), 'drills',
 * which TRAINING holds.
 */
export function openDrillsScreen(back?: () => void, first?: DrillId, backLabel = 'Back'): HTMLElement | null {
  if (!clubLoopOn(getState())) return null;
  ensureCardPartStyles();
  ensureDrillStyles();

  let picked: string[] = [];
  let message = '';
  let picker: DrillPicker | null = null;
  let listScroll = 0;
  let animationDialog: HTMLElement | null = null;
  // A shortcut picks the drill in this visit only; remember explicit choices as before.
  let activeDrill = first ?? selectedDrill;
  if (activeDrill && !drillDef(activeDrill)) activeDrill = null;

  const sub = el('div', { class: 'nrl-screen-sub nrl-drills-bank' });
  const drillsCol = el('div', { class: 'nrl-drills-list', attrs: { role: 'group', 'aria-label': 'Drills' } });
  const status = el('p', { class: 'nrl-drills-status', attrs: { role: 'status', id: 'nrl-drills-status', 'data-drills-status': '' } });
  const summary = el('div', { class: 'nrl-drills-summary', attrs: { 'data-drills-summary': '' } });
  const run = button('Run drill', () => openPicker(), { class: 'nrl-btn-primary nrl-drills-run' });
  run.setAttribute('data-drills-run', '');
  run.setAttribute('aria-describedby', 'nrl-drills-status');
  const selection = el('strong', { class: 'nrl-drills-selection' });
  const bar = el('div', { class: 'nrl-drills-bar' },
    el('div', { class: 'nrl-drills-bar-info' }, selection, summary, status),
    el('div', { class: 'nrl-drills-actions' }, run));

  function drillCard(drill: DrillDef): HTMLElement {
    const s = getState();
    const unlocked = drillUnlocked(s.facilities, drill);
    const why = drillLockText(s, drill);
    const building = FACILITY_CATALOG[drill.building].name;
    const effect = drillEffectText(drill);
    const { cost, was } = drillPriceView(drill, drillClub(s));
    const card = cardFace({
      family: 'Matchday', type: 'Drill', title: drill.name, bandWord: building,
      picture: drillPicture(drill.id, s), effect, description: `${building}. ${effect}`,
      promise: `1–${DRILL_MAX_PLAYERS} players`, price: cardPrice(cost, was),
      // A missing building still shows what the drill will cost, like other refusals.
      ...(why ? { availability: { kind: 'refused', reason: why } } : {}),
    }, {
      selected: drill.id === activeDrill,
      onSelect: () => {
        // A locked drill only says what to build; the drill and the players already picked stay.
        if (unlocked && activeDrill !== drill.id) { activeDrill = drill.id; picked = []; }
        if (unlocked) selectedDrill = drill.id;
        message = unlocked ? '' : `${drill.name}: build a ${building} to unlock it.`;
        render();
        drillsCol.querySelector<HTMLElement>(`[data-drill="${drill.id}"]`)?.focus({ preventScroll: true });
      },
    });
    card.setAttribute('data-drill', drill.id);
    if (!unlocked) {
      card.setAttribute('data-drill-locked', '');
      card.setAttribute('data-locked-art', '');
    }
    card.querySelector('.nrl-cardpart-reason')?.setAttribute('data-drill-why', '');
    return card;
  }

  /** What stops the drill picked from running now: a held week, a missing building, a short bank, or nobody to train. */
  function whyNot(s: GameState): string | null {
    const drill = activeDrill ? drillDef(activeDrill) : undefined;
    if (!drill) return 'Pick a drill.';
    return drillHeldProblem(s)?.message ?? drillLockText(s, drill)
      ?? (drillCandidates(drillClub(s), drill.id).some(c => c.block === null) ? null : 'Nobody can do this one right now.');
  }

  function render(): void {
    if (!clubLoopOn(getState())) return;
    keepScroll(body, renderList);
    picker?.render();
  }

  function renderList(): void {
    const s = getState();
    sub.replaceChildren(el('span', { class: 'nrl-drills-bank-label', text: 'Bank ' }), balanceRow(s.clubLoop));
    drillsCol.replaceChildren(...DRILLS.map(drillCard));
    const drill = activeDrill ? drillDef(activeDrill) : undefined;
    const club = drillClub(s);
    // Gone from the squad, or now blocked (an injury, a camp): off the selection.
    if (drill && picked.length) {
      const free = new Set(drillCandidates(club, drill.id).filter(c => c.block === null).map(c => c.player.id));
      picked = picked.filter(id => free.has(id));
    }
    // The bar: price and what is left, or what stops the session.
    const price = drill ? drillPriceView(drill, club) : null;
    selection.textContent = drill?.name ?? '';
    summary.replaceChildren(...(price ? [
      el('span', { class: 'nrl-drills-sumline' }, el('span', { class: 'nrl-drills-sumlabel', text: 'Price ' }), priceBadge(cardPrice(price.cost, price.was), 'long')),
      el('span', { class: 'nrl-drills-sumline', attrs: { 'data-drills-left': '' } }, el('span', { class: 'nrl-drills-sumlabel', text: 'Left after ' }),
        balanceRow({ electrolytes: s.clubLoop.electrolytes - price.cost.electrolytes, smarts: s.clubLoop.smarts - price.cost.smarts, snags: s.clubLoop.snags })),
    ] : []));
    const why = whyNot(s);
    run.disabled = !!why;
    status.textContent = message || why || '';
    status.classList.toggle('nrl-drills-warn', !!message || (!!drill && !!why));
  }

  /** The second step: who trains, on the pitch. `note` says why it opened, when Run drill didn't open it. */
  function openPicker(keep: readonly string[] = [], note = ''): void {
    const s = getState();
    const drill = activeDrill ? drillDef(activeDrill) : undefined;
    if (!drill || picker) return;
    const { cost, was } = drillPriceView(drill, drillClub(s));
    picked = [...keep];
    message = note;
    listScroll = body.scrollTop;
    picker = drillPicker({
      drill, price: priceBadge(cardPrice(cost, was)), picked: () => picked,
      onTap: (player, block) => {
        message = '';
        if (block) message = `${player.name}: ${drillBlockText(block, drill)}.`;
        else if (picked.includes(player.id)) picked = picked.filter(id => id !== player.id);
        else if (picked.length >= DRILL_MAX_PLAYERS) message = `${DRILL_MAX_PLAYERS} is the most a session takes. Tap one to take him out.`;
        else picked = [...picked, player.id];
        render();
      },
      onStart: runDrill,
      onBack: () => { closePicker(); render(); run.focus({ preventScroll: true }); },
      status: () => {
        const now = getState();
        const why = whyNot(now);
        const warning = why ? undefined : drillSpendWarning(now, picked.flatMap(id => {
          const p = now.squad.find(x => x.id === id);
          return p ? [drillPlayerPreview(drill, p)] : [];
        }));
        return { text: message || why || warning || `${drill.effect.kind === 'stat' ? focusLabel(drill.effect.stat) : 'Injuries'} · ${picked.length}/${DRILL_MAX_PLAYERS} picked`,
          warn: !!(message || why || warning), off: !!why || !picked.length };
      },
    });
    screen.replaceChildren(picker.el);
    screen.removeAttribute('data-screen-action-bar');
    render();
    picker.el.querySelector<HTMLElement>('[data-back]')?.focus({ preventScroll: true });
  }

  /** Back to the drill cards, where they were. */
  function closePicker(): void {
    if (!picker) return;
    picker.dispose();
    picker = null;
    picked = [];
    message = '';
    screen.replaceChildren(head, body, bar);
    screen.setAttribute('data-screen-action-bar', '');
    body.scrollTop = listScroll;
  }

  function runDrill(): void {
    if (!activeDrill) return;
    const captured = captureDrillPreview(activeDrill, picked);
    const s = getState();
    if (captured.ok && s.miniMissions.active?.terms.kind === 'specialistCoach') {
      const warning = drillSpendWarning(s,captured.preview.players);
      if (warning) {
        confirmDialog({returnFocus:picker?.start ?? run,title:'Run the drill for a smaller bonus?',line:warning,cancel:'Cancel',confirm:'Run drill',
          onConfirm:() => { if (screen.isConnected && getState() === s) applySession(captured); }});
        return;
      }
    }
    applySession(captured);
  }

  function applySession(captured: ReturnType<typeof captureDrillPreview>) {
    const result = captured.ok ? confirmDrill(captured.preview) : captured;
    if (!result.ok) {
      message = result.message;
      render();
      return;
    }

    closePicker();
    picked = [];
    message = '';
    render();
    const showResults = () => {
      animationDialog = null;
      openApplied(result.preview);
    };
    const drill = drillDef(result.preview.drillId)!;
    animationDialog = playDrillAnimation(result.preview, drill.name, result.state, showResults);
    if (!animationDialog) openApplied(result.preview, drillStill(result.preview, result.state));
  }

  function openApplied(preview: DrillPreview, still?: HTMLCanvasElement): void {
    const drill = drillDef(preview.drillId)!;
    const done = button('Done', () => closeModal(), { class: 'nrl-btn-primary' });
    done.setAttribute('data-drills-done', '');
    // The same drill and players in one tap, while the bank covers it.
    const s = getState();
    const lock = drillHeldProblem(s)?.message ?? drillLockText(s, drill);
    const { cost, was } = drillPriceView(drill, drillClub(s));
    const again = button('Run again', () => runAgain(preview), { class: 'nrl-btn-outline nrl-drills-again' });
    again.append(priceBadge(cardPrice(cost, was)));
    again.setAttribute('data-drills-again', '');
    again.disabled = !!lock;
    openModal(el('div', { class: 'nrl-drills-dialog', attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-label': `${drill.name} done`, 'data-drills-applied': '' } },
      el('h2', { class: still ? 'nrl-drill-still-heading' : '' }, `${drill.name} done`, ...(still ? [still] : [])),
      el('div', { class: 'nrl-drills-dlist' }, ...preview.players.map(p => el('div', { class: 'nrl-drills-dline', attrs: { 'data-drill-applied': p.playerId } },
        el('span', { class: 'nrl-drills-pname', text: p.name }),
        el('span', { class: 'nrl-num' }, `${p.stat ? `${focusLabel(p.stat)} ` : ''}${changeText(p)}`,
          el('span', { class: 'nrl-pos', text: p.stat ? ` ${gainText(p.gain)}` : ` −${p.gain} wk` }))))),
      el('div', { class: 'nrl-drills-foot' },
        el('span', { class: 'nrl-drills-sumline' }, el('span', { class: 'nrl-drills-sumlabel', text: 'Bank ' }), balanceRow(preview.balanceAfter)),
        ...(lock ? [el('span', { class: 'nrl-drills-status', text: lock, attrs: { 'data-drills-again-why': '' } })] : []),
        el('div', { class: 'nrl-drills-actions' }, again, done))), { region: true, class: 'nrl-drills-modal' });
    done.focus();
  }

  /** Someone who can't go again (at his ceiling, or fit) sends the coach to the pitch with the rest still picked. */
  function runAgain(preview: DrillPreview): void {
    closeModal();
    activeDrill = preview.drillId;
    const drill = drillDef(preview.drillId)!;
    const ids = preview.players.map(p => p.playerId);
    const candidates = drillCandidates(drillClub(getState()), drill.id).filter(c => ids.includes(c.player.id));
    const out = candidates.filter(c => c.block !== null);
    if (out.length || candidates.length < ids.length) {
      openPicker(ids.filter(id => candidates.some(c => c.player.id === id && c.block === null)),
        out.map(c => `${c.player.name}: ${drillBlockText(c.block!, drill)}.`).join(' '));
      return;
    }
    picked = ids;
    runDrill();
  }

  const lead = [...(back ? [backButton(backLabel, back)] : []), trainingTabs('training')];
  const focus = trainingFocusStrip();
  const head = screenHead('', { lead, controls: [sub] });
  const body = el('div', { class: 'nrl-drills-body' },
    focus.el, drillsCol,
    // Under the cards: the one picked lifts, and would cover a line above it.
    el('div', { class: 'nrl-drills-status', text: `Drill prices rise in the Championship (x${DRILL_PRICE_MULTIPLIER.championship}) and Premier League (x${DRILL_PRICE_MULTIPLIER.premier}).` }));
  const screen = el('div', { class: 'nrl-screen nrl-drills', attrs: { 'data-drills-screen': '', 'data-screen-action-bar': '' } }, head, body, bar);
  const off = bus.on('state:changed', () => { if (screen.isConnected) render(); });
  openScreen(screen, () => {
    off();
    picker?.dispose();
    focus.dispose();
    if (animationDialog?.isConnected) closeModal();
  }, back ? 'drills' : 'training');
  render();
  return screen;
}

const DRILLS_STYLE_ID = 'nrl-drills-styles';
/** The Drills screen's stylesheet; the scouts' confirm on Recruit borrows its dialog (#994). */
export function ensureDrillStyles(): void {
  if (typeof document === 'undefined' || document.getElementById(DRILLS_STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = DRILLS_STYLE_ID;
  style.textContent = DRILLS_CSS + DRILL_ANIMATION_CSS + DRILL_PICKER_CSS;
  document.head.appendChild(style);
}

export const DRILLS_CSS = `
.nrl-drills-bank { display: flex; align-items: center; gap: 6px; -webkit-line-clamp: unset; min-width: 0; }
.nrl-drills-bank-label, .nrl-drills-sumlabel { font-family: var(--nrl-f-num); font-size: 0.625rem; letter-spacing: 0.12em; text-transform: uppercase; color: var(--nrl-muted); }
.nrl-drills-body { flex: 1 1 auto; min-height: 0; display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 3fr); gap: 8px; }
.nrl-drills-list { min-height: 0; overflow-y: auto; overscroll-behavior: contain; display: flex; flex-direction: column; gap: 4px; }
.nrl-drills-player {
  pointer-events: auto; cursor: pointer; font: inherit; color: var(--nrl-text); text-align: left;
  border: 0; border-radius: 10px; background: var(--nrl-panel); box-shadow: inset 0 0 0 1px var(--nrl-line);
  min-height: 44px; padding: 6px 10px; box-sizing: border-box; flex: 0 0 auto;
}
.nrl-drills-why { font-size: 0.75rem; color: var(--nrl-neg); }
.nrl-drills-player { display: grid; grid-template-columns: 1.4em minmax(0, 1fr) auto; gap: 8px; align-items: center; }
.nrl-drills-blocked .nrl-drills-who { opacity: 0.5; }
.nrl-drills-who { display: flex; flex-direction: column; min-width: 0; }
.nrl-drills-pname { font-weight: 600; overflow-wrap: anywhere; }
.nrl-drills-pos { font-size: 0.6875rem; color: var(--nrl-muted); }
.nrl-drills-player .nrl-drills-why { text-align: right; }
.nrl-drills-none { color: var(--nrl-text-2); margin: 4px; }
.nrl-drills-status { margin: 4px 0 0; font-size: 0.75rem; color: var(--nrl-text-2); flex: 0 0 auto; }
/* Empty, it takes no room (it stays in place for a screen reader). */
.nrl-drills-status:empty { margin: 0; }
.nrl-drills-status.nrl-drills-warn { color: var(--nrl-neg); }
.nrl-drills-bar { display: flex; align-items: center; flex-wrap: wrap; gap: 2px 14px; margin-bottom: 6px; flex: 0 0 auto; }
.nrl-drills-bar .nrl-drills-status { margin: 0; }
.nrl-drills-foot { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 4px 12px; padding-top: 6px; flex: 0 0 auto; }
.nrl-drills-summary { display: flex; flex-wrap: wrap; gap: 2px 14px; align-items: center; min-width: 0; }
.nrl-drills-sumline { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.nrl-drills-actions { display: flex; gap: 8px; margin-left: auto; }
.nrl-drills-again > .nrl-cardpart-prices { margin-inline-start: 8px; }
/* Drill and club action dialogs: the list scrolls if it must; the head and the buttons hold still. */
.nrl-drills-modal .nrl-drills-dialog { display: flex; flex-direction: column; gap: 6px; max-height: 100%; min-height: 0; }
.nrl-modal.nrl-drills-modal { display: flex; flex-direction: column; overflow: hidden; }
.nrl-modal.nrl-drills-modal > .nrl-drills-dialog { flex: 1 1 auto; }
.nrl-drills-dialog h2 { margin: 0; font-family: var(--nrl-f-label); font-size: 1.125rem; letter-spacing: 0.03em; text-transform: uppercase; flex: 0 0 auto; }
.nrl-drills-dlist { display: flex; flex-direction: column; gap: 4px; min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
.nrl-drills-dline { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 4px 10px; min-height: 32px; box-sizing: border-box; border-radius: 10px; background: var(--nrl-panel); flex: 0 0 auto; }
.nrl-drills-dialog .nrl-drills-summary, .nrl-drills-dialog .nrl-drills-actions, .nrl-drills-dialog .nrl-drills-foot, .nrl-drills-dialog .nrl-drills-status { flex: 0 0 auto; }
@media (max-height: 340px) {
  .nrl-drills-player { padding: 4px 8px; }
  .nrl-drills .nrl-screen-head { margin-bottom: 4px; }
}


/* The card catalogue and its bottom bar belong only to Drills. Sponsors and
   Supporters still use the list rules above, and several screens use the dialog. */
[data-drills-screen] .nrl-screen-tools { overflow: visible; }
[data-drills-screen] .nrl-drills-bank { display: grid; grid-template-columns: auto minmax(0, 1fr); flex: 0 1 auto; overflow: visible; }
[data-drills-screen] .nrl-drills-bank .nrl-loop-balance, [data-drills-screen] .nrl-drills-bar .nrl-loop-balance { flex-wrap: wrap; }
[data-drills-screen] .nrl-drills-body { display: block; overflow: auto; overscroll-behavior: contain; }
[data-drills-screen] .nrl-drills-list {
  --nrl-drill-card-width: 148px;
  display: grid; grid-template-columns: repeat(auto-fit, var(--nrl-drill-card-width)); gap: 14px 10px;
  padding: 16px 6px 8px; overflow: visible;
}
[data-drills-screen] [data-drill] { --nrl-cardpart-size: var(--nrl-drill-card-width); }
[data-drills-screen] .nrl-drills-list .nrl-cardpart-reason { margin-block-start: auto; }
[data-drills-screen] .nrl-drills-bar { gap: 4px 12px; border-top: 1px solid var(--nrl-line); padding-top: 6px; margin-bottom: 0; }
.nrl-drills-bar-info { flex: 1 1 210px; min-width: 0; }
.nrl-drills-selection { display: block; }
.nrl-drills-selection:empty { display: none; }
[data-drills-screen] .nrl-drills-bar .nrl-btn { min-height: 44px; }
@media (orientation: landscape) and (max-height: 450px) {
  [data-drills-screen] .nrl-drills-list { --nrl-drill-card-width: 190px; }
  [data-drills-screen] [data-drill] { --nrl-cardpart-height: 136px; }
  [data-drills-screen] .nrl-cardpart-title { display: block; overflow: visible; font-size: .8125rem; }
  [data-drills-screen] [data-drill] { --nrl-cardpart-picture: 52px; }
  /* Every price sits straight under its drill, so the first row shows them without scrolling. */
  [data-drills-screen] .nrl-cardpart-body { flex: none; padding-block: 4px 2px; }
}
`;
