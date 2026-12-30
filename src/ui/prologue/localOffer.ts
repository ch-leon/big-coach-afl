import { track } from '../../analytics';
import { kitPreviewArt } from '../../art/kitPreview';
import { appearanceFor } from '../../art/prototype/player';
import { kitFromColors } from '../../art/match/kit';
import { LOOKS, drawPlayerFrame } from '../../art/match/players';
import { encodeCanvas } from '../../art/portrait';
import { localDemoEnded } from '../../commercial/demo';
import { getEntitlementService } from '../../commercial/entitlements';
import { DEFAULT_PLAYER_COLORS } from '../../config';
import { getState, type GameState } from '../../core/state';
import { setBackLayer } from '../back';
import { closeModal, el, openModal } from '../dom';
import { buildPaywall, ensurePaywallStyles } from '../screens/paywall';
import { LOCAL_CSS } from './localStyle';

function clubDetails(initial: GameState) {
  const kit = kitFromColors(initial.league.clubs.find(c => c.id === initial.clubId)?.colors ?? DEFAULT_PLAYER_COLORS, initial.clubId);
  const model = initial.squad[0];
  const preview = kitPreviewArt();
  const jersey = preview && model
    ? preview(appearanceFor(model.appearanceKey ?? model.id, model.position), kit, 1, 'front')
    : encodeCanvas(drawPlayerFrame(kit, LOOKS[0]!, 'idle', 0));
  const name = initial.clubName;
  const ground = initial.groundName || name + ' Oval';
  return { name, ground, jersey };
}

function localPanel(label: string) {
  const root = el('section', { class: 'gf-local', attrs: {
    'data-nrl-local': '', role: 'dialog', 'aria-modal': 'true', 'aria-label': label,
  }});
  const area = el('div', { class: 'gf-local-area' });
  root.append(el('style', { text: LOCAL_CSS }), area);
  return { root, area };
}

/** A Week 2 advance opens the offer over the current club, never on a reload or at full time. */
export function showLocalOffer(): void {
  const state = getState();
  if (!localDemoEnded(state)) return;
  const { name, ground, jersey } = clubDetails(state);
  const { root, area } = localPanel('Unlock the full career');
  ensurePaywallStyles();
  const dismiss = () => { if (root.isConnected) closeModal(); };
  const offer = buildPaywall({
    reason: 'demo', club: { name, ground, jersey, later: dismiss }, devLogin: import.meta.env.DEV,
  }, dismiss);
  area.append(el('div', { class: 'gf-local-panel gf-local-offer' }, offer));
  const release = getEntitlementService().onChange(() => {
    if (!localDemoEnded(getState())) dismiss();
  });
  openModal(root, { fullScreen: true, onRemove: release });
  setBackLayer(root, dismiss);
  offer.querySelector<HTMLElement>('[data-nrl-paywall-buy]')?.focus({ preventScroll: true });
  track('unlock_offer_viewed', { entry: 'demo' });
}
