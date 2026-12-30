// An optional selection on the grounds and the card that ends the attempt.
import { bus } from '../../core/events';
import { save } from '../../core/save';
import { getState, setState, type GameState } from '../../core/state';
import { weekHeld } from '../../core/time';
import { overallRating } from '../../data/player';
import { FINALS_EVENT, finalsStage, trialOver } from '../../prologue/finalsTrial';
import { nextSeasonFixture } from '../../systems/leagueSeasonView';
import { commitLineup, isSelectable, LINEUP_SLOTS, placeAt } from '../../systems/lineup';
import { lineupAbsences } from '../../systems/playerAvailability';
import { playerMatchPending } from '../../systems/matchday';
import { coachLine } from '../coachVoice';
import { activeScreen, button, dialogOpen, el, mount, onDialogChange, onScreenChange } from '../dom';
import { openDecisions } from '../decisions';
import { confirmDialog, riskWord } from '../parts';
import { whenNoMatch } from '../updatePrompt';

const SLOT = LINEUP_SLOTS.indexOf('five-eighth');
const SEEN = 'finals-side'; // Also honours a visit to Matchday in older saves.

function fiveEighths(state: GameState) {
  const { squad, lineup } = state;
  const away = lineupAbsences(state);
  const starter = squad.find(p => p.id === lineup.starters[SLOT]);
  const reserve = squad.find(p => p.position === 'five-eighth' && !lineup.starters.includes(p.id) && isSelectable(p, away));
  if (starter?.position !== 'five-eighth' || !isSelectable(starter, away) || !reserve) return;
  return { starter, reserve };
}

export interface FinalsPrompt {
  text: string;
  screen?: 'lineup';
  decision?: true;
  pair?: NonNullable<ReturnType<typeof fiveEighths>>;
}

const first = (name: string) => name.split(' ')[0]!;

export function finalsPrompt(state: GameState): FinalsPrompt | null {
  const stage = finalsStage(state);
  if (!stage || stage.at === 'over') return null;
  if (stage.at === 'final') {
    const fixture = nextSeasonFixture(state, state.clubId);
    const rivalId = fixture && (fixture.homeId === state.clubId ? fixture.awayId : fixture.homeId);
    const rival = state.league.clubs.find(c => c.id === rivalId)?.name ?? 'the other mob';
    return { text: `Grand Final v ${rival}. Review the side or hit PLAY WEEK.`, screen: 'lineup' };
  }
  if (state.eventDeck.pending.some(e => e.cardId === FINALS_EVENT)) {
    const pair = !state.settings.hintsSeen?.includes(SEEN) && fiveEighths(state);
    if (pair) {
      const { starter, reserve } = pair;
      const safer = starter.injuryRisk > reserve.injuryRisk ? reserve : starter;
      const risk = riskWord(starter.injuryRisk) === riskWord(reserve.injuryRisk) ? '' : ` ${first(safer.name)} has lower injury risk.`;
      return { text: `${first(starter.name)} rates ${Math.round(overallRating(starter))}, ${first(reserve.name)} ${Math.round(overallRating(reserve))}.${risk} ${first(starter.name)} starts at five-eighth unless you swap.`, pair };
    }
    return { text: 'Their coach had a go at our captain on breakfast radio. Your call, Coach.', decision: true };
  }
  return { text: 'Happy with that side? Hit PLAY WEEK. You make the calls from the sideline.' };
}

function moveOn(): void {
  const { settings } = getState();
  if (settings.hintsSeen?.includes(SEEN)) return;
  setState({ settings: { ...settings, hintsSeen: [...(settings.hintsSeen ?? []), SEEN] } });
  save(getState());
}

const CSS = `
.gf-guide { position: fixed; z-index: 50; left: calc(var(--nrl-rail-x, var(--nrl-safe-l, 0px)) + 8px);
  right: calc(var(--nrl-safe-r, 0px) + 8px); margin-inline: auto; display: flex; align-items: center; gap: 10px;
  bottom: calc(var(--nrl-nav-h, 60px) + 12px); max-width: 580px; padding: 6px 8px 6px 14px; border-radius: 12px;
  background: var(--nrl-panel, #16213a); border: 1px solid var(--nrl-accent, #ff6b1a); color: var(--nrl-text, #fff);
  font-size: 0.8125rem; line-height: 1.3; pointer-events: auto; }
.gf-guide[hidden], .nrl-match-active .gf-guide { display: none; }
.gf-guide .nrl-btn { flex: 0 0 auto; min-height: 44px; }
.gf-guide .gf-actions { display: flex; gap: 6px; }
.gf-guide .gf-options { width: 100%; display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 4px; }
.gf-options b { display: block; }
@media (max-width: 740px) {
  .gf-guide .gf-actions { flex-direction: column; gap: 4px; }
  .gf-guide .nrl-btn { padding-inline: 8px; }
}
.gf-guide:not(:has(.nrl-btn)) { padding: 12px 14px; }
`;

let shown = false;

/** Full time on the attempt. The result is already saved; the title has the next step. */
export function openTrialOver(): void {
  const result = trialOver(getState());
  if (!result || weekHeld() || playerMatchPending()) return;
  shown = true;
  // The title shows the single loss action. Save and leave only after the report has closed.
  if (result.semi) {
    bus.emit('ui:openScreen', { id: 'quit' });
    return;
  }
  const score = `Redcliffe ${result.scored}–${result.conceded} ${result.opponent}`;
  confirmDialog({
    title: result.won ? 'Premiers!' : 'Runners-up',
    line: result.won ? `${score}. The board wants a word before the open-top bus.` : `${score}. The board wants a word. Bring a box for your desk.`,
    cancel: 'Look around', confirm: 'What’s next ▸',
    onConfirm: () => bus.emit('ui:openScreen', { id: 'quit' }),
  }).setAttribute('data-nrl-trial-over', 'final');
}

/** Mount the line and watch for the end of the attempt. Returns the teardown. */
export function initFinalsGuide(open: (id: string) => void): () => void {
  shown = false;
  const strip = el('div', { class: 'gf-guide', attrs: { role: 'status', hidden: '', 'data-nrl-finals-guide': '' } });
  document.head.append(el('style', { text: CSS }));
  mount(strip);
  let comparing = false;
  const render = (): void => {
    const prompt = finalsPrompt(getState());
    strip.hidden = !prompt || activeScreen() !== null || dialogOpen() || weekHeld() || playerMatchPending();
    if (!prompt || strip.hidden) return;
    strip.replaceChildren();
    if (prompt.pair) {
      const { starter, reserve } = prompt.pair;
      const keep = button(`Keep ${first(starter.name)}`, moveOn, { class: 'nrl-btn-outline' });
      if (!comparing) {
        const compare = button('Compare players', () => {
          comparing = true;
          render();
          strip.querySelector('button')?.focus();
        }, { class: 'nrl-btn-primary' });
        strip.append(coachLine(prompt.text), el('div', { class: 'gf-actions' }, keep, compare));
        return;
      }
      const row = (p: typeof starter) => el('div', {}, el('b', { text: p.name }),
        `${Math.round(overallRating(p))} OVR · ${riskWord(p.injuryRisk)} injury risk`);
      const swap = button(`Start ${first(reserve.name)}`, () => {
        const state = getState(), pair = finalsPrompt(state)?.pair;
        if (pair?.starter.id !== starter.id || pair.reserve.id !== reserve.id) return render();
        if (commitLineup(placeAt(state.lineup, { kind: 'starter', slot: SLOT }, reserve.id, lineupAbsences(state)))) moveOn();
      }, { class: 'nrl-btn-primary' });
      strip.append(el('div', { class: 'gf-options' }, row(starter), keep, row(reserve), swap));
      return;
    }
    strip.append(el('span', { text: prompt.text }));
    if (prompt.decision) strip.append(button('Answer ▸', () => openDecisions(), { class: 'nrl-btn-primary' }));
    if (prompt.screen) strip.append(button('Matchday ▸', () => open('lineup'), { class: 'nrl-btn-primary' }));
  };
  const offs = [
    onScreenChange(key => {
      if (key === 'lineup' && finalsPrompt(getState())?.pair) moveOn();
      render();
    }),
    onDialogChange(render),
    bus.on('state:changed', render),
    ...(['week:advanced', 'season:ended'] as const).map(event => bus.on(event, () => {
      if (!trialOver(getState())) return render();
      whenNoMatch(() => { if (!shown) openTrialOver(); });
    })),
  ];
  render();
  return () => { offs.forEach(off => off()); strip.remove(); };
}
