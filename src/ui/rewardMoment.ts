// What you won or missed out on, and why: one card for cup ties, finals, missions and mini
// missions (docs/specs/reward-moments.md). A played cup tie shows it on the full-time card.
// Anything settled away from a match opens it once on the grounds, before the week's payout.
// What a new building or a new week opened (ui/nowOpen.ts) uses the same card and queue.
import { advanceInProgress } from '../core/advance';
import { bus } from '../core/events';
import { getActiveSlot } from '../core/save';
import { getState, setState, stateInstallation, type GameState } from '../core/state';
import { careerNamespace } from '../core/storage/local';
import { settledMoments, type RewardArt, type RewardMoment, type RewardPrize } from '../systems/rewardMoments';
import { currentOffer, holdUndo, undoNow } from '../systems/undo';
import { facilityPicture } from './cards/clubPictures';
import { pictureCanvas } from './cards/picture';
import { currencyIcon, gearIcon, pixelIcon } from './clubLoop';
import { activeScreen, button, closeModal, dialogOpen, el, openModal } from './dom';
import { buildingOpened, buildingUpgraded, nextOpening, openingsBaseline } from './nowOpen';
import { honourIcon, honourStage } from './honoursArt';
import { MATCH_ACTIVE_CLASS } from './updatePrompt';
import './rewardMoment.css';

const FILL = { o: '#0b1220', y: '#ffd23f', g: '#c99a1e', s: '#e0a878', w: '#fff4dc', r: '#ff5a4f' };
const ICON = {
  // Two in the crowd, scarves up.
  supporters: ['r........r', 'rr.oooo.rr', '.rossssor.', '.rossssor.', '..oossoo..', '.oyyyyyyo.', 'oyyyyyyyyo', 'oygyyyygyo', 'oygyyyygyo', '.oooooooo.'],
  // A signed sheet.
  sponsor: ['.ooooooo..', '.owwwwwoo.', '.owgggwwo.', '.owwwwwwo.', '.owggggwo.', '.owwwwwwo.', '.owrwrrwo.', '.owwrwwwo.', '.oooooooo.', '..........'],
  player: ['...oooo...', '..osssso..', '..osssso..', '...osso...', '.oyyyyyyo.', 'oyywwwwyyo', 'osyyyyyyso', 'osowwwwoso', '..owoowo..', '..oo..oo..'],
  skill: ['....oo....', '...oyyo...', '..oyyyyo..', '.oyyyyyyo.', 'oyyyyyyyyo', 'ooogyygooo', '..ogyygo..', '..ogyygo..', '..ogyygo..', '..oooooo..'],
} as const;

function artOf(art: RewardArt): HTMLElement {
  switch (art.kind) {
    case 'cash': return currencyIcon('cash');
    case 'currency': return currencyIcon(art.currency);
    case 'gear': return gearIcon(art.id, { size: 48 });
    case 'facility': return pictureCanvas(facilityPicture(art.id, 1));
    case 'trophy': return honourIcon('cup');
    default: return el('span', { class: 'nrl-loop-icon', html: pixelIcon(ICON[art.kind], FILL) });
  }
}

const PRIZES_LABEL: Record<RewardMoment['outcome'], string> = { won: 'You won', missed: 'You missed out on', open: 'You can now use' };

/** The prizes as tiles: gold and dropping in when won, grey and slipping away when missed. */
export function rewardPrizes(prizes: readonly RewardPrize[], outcome: RewardMoment['outcome']): HTMLElement {
  return el('div', { class: 'nrl-reward-prizes', attrs: { 'data-reward-prizes': outcome } },
    el('p', { class: 'nrl-reward-label', text: PRIZES_LABEL[outcome] }),
    el('ul', {}, ...prizes.map((prize, i) => el('li', { attrs: { style: `--i:${i}` } },
      el('span', { class: 'nrl-reward-art', attrs: { 'aria-hidden': 'true' } }, artOf(prize.art)),
      el('span', { class: 'nrl-reward-text' }, el('strong', { text: prize.value }),
        ...(prize.label ? [' ', el('small', { text: prize.label })] : []))))));
}

export function rewardMomentEl(moment: RewardMoment): HTMLElement {
  return el('section', { class: 'nrl-reward', attrs: { 'data-reward-moment': moment.id, 'data-outcome': moment.outcome,
    ...(moment.trophy ? { 'data-trophy': '' } : {}) } },
  ...(moment.outcome !== 'missed' ? [el('div', { class: 'nrl-reward-burst', attrs: { 'aria-hidden': 'true' } },
    ...Array.from({ length: 14 }, (_, i) => el('i', { attrs: { style: `--i:${i};--d:${250 + (i * 5 % 7) * 70}ms` } })))] : []),
  ...(moment.trophy ? [honourStage('cup')] : []),
  el('div', { class: 'nrl-reward-say' },
    el('p', { class: 'nrl-reward-kicker', text: moment.kicker }),
    el('h2', { text: moment.title }),
    ...(moment.why ? [el('p', { class: 'nrl-reward-why', text: moment.why })] : [])),
  ...(moment.prizes.length ? [rewardPrizes(moment.prizes, moment.outcome)] : []),
  ...(moment.next ? [el('p', { class: 'nrl-reward-next', text: moment.next })] : []));
}

/** Play the card's entrance, once. The styles leave it still under reduced motion. */
export function revealReward(node: HTMLElement): void {
  node.setAttribute('data-revealed', '');
  if (node.hasAttribute('data-trophy')) node.classList.add('nrl-season-reveal');
}

const LOOK_AGAIN_MS = 400;
const BUILD_LANDS_MS = 350;
let waiting: RewardMoment[] = [];
let owner: string | undefined;
let card: HTMLElement | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;
/** A settled week, or a new league, may bring one card for something that opened. */
let openingDue = false;
/** What this career had open before its first settled week, until the save keeps it. */
let baseline: string[] | undefined;

const openingsSeen = (s: GameState): readonly string[] => s.settings.openingsSeen ?? baseline ?? openingsBaseline(s);

/** Whose cards are waiting. Choosing next season's league and other saved choices install
 * a new state for the same career, so its cards must outlive the installation. */
function careerOf(s: GameState): string {
  const career = s.competitions?.leagueCareer;
  return JSON.stringify([careerNamespace(), getActiveSlot(), career ? [career.scheduleSeed, career.clubId] : stateInstallation()]);
}

/** A card is about to open: the week's payout lets it go first. */
export function rewardMomentsWaiting(): boolean {
  const s = getState();
  return owner === careerOf(s) && (waiting.length > 0 || (openingDue && nextOpening(s, openingsSeen(s)).moment !== null));
}

/** A card is on screen. Nothing is bought on it, so the top strip can hold the week's credit behind it. */
export function rewardMomentsOpen(): boolean {
  return dialogOpen() && !!card?.isConnected;
}

/** The ⚙ menu or the More sheet is open: a card would shut it under the coach's thumb. */
function menuOpen(): boolean {
  return ['.nrl-gear-menu', '.nrl-nav-sheet'].some(sel => document.querySelector<HTMLElement>(sel)?.hidden === false);
}

function look(): void {
  timer = undefined;
  if (owner !== careerOf(getState()) || getState().sacked) { waiting = []; openingDue = false; return; }
  if (!waiting.length && !openingDue) return;
  // A test build's multi-week skip runs on; what settled off the field opens on one card at the end.
  if (advanceInProgress() || document.body.classList.contains(MATCH_ACTIVE_CLASS) || dialogOpen() || activeScreen() !== null || menuOpen()) {
    timer = setTimeout(look, LOOK_AGAIN_MS);
    return;
  }
  // A building taken back, or knocked down, before its card opened has nothing to say.
  const moments = waiting.filter(m => !m.facilityId || getState().facilities.some(f => f.id === m.facilityId));
  waiting = [];
  if (openingDue) {
    openingDue = false;
    const s = getState();
    const { moment, seen } = nextOpening(s, openingsSeen(s));
    baseline = undefined;
    if (seen.length !== s.settings.openingsSeen?.length) setState({ settings: { ...s.settings, openingsSeen: seen } });
    if (moment) moments.push(moment);
  }
  if (moments.length) openRewardMoments(moments);
}

export function openRewardMoments(moments: readonly RewardMoment[]): HTMLElement {
  const cards = moments.map(rewardMomentEl);
  const opened = moments.filter(m => m.outcome === 'open');
  const said = opened.length === 1 ? opened[0]! : moments.length === 1 ? moments[0]! : undefined;
  const go = said?.go;
  // Something new leads with its own door; a prize leads back to the club.
  const lead = !!go && said?.outcome === 'open';
  const back = button('Back to club', closeModal, { class: lead ? 'nrl-btn-outline' : 'nrl-btn-primary' });
  back.setAttribute('data-reward-close', '');
  const more = go && button(go.label, () => { closeModal(); bus.emit('ui:openScreen', { id: go.screen }); }, { class: lead ? 'nrl-btn-primary' : 'nrl-btn-outline' });
  more?.setAttribute('data-reward-go', go!.screen);
  // The build's five-second Undo sits on this card, and waits for it: its toast is hidden behind.
  const canUndo = !!said?.facilityId && currentOffer()?.facilityId === said.facilityId;
  const release = canUndo ? holdUndo() : () => {};
  const undo = canUndo ? button('Undo build', () => { undoNow(); closeModal(); }, { class: 'nrl-btn-outline' }) : undefined;
  undo?.setAttribute('data-reward-undo', '');
  const modal = openModal(el('div', { class: 'nrl-reward-card', attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-label': moments.map(m => m.title).join(', ') } },
    el('div', { class: 'nrl-reward-list' }, ...cards),
    el('div', { class: 'nrl-reward-actions' }, ...(undo ? [undo] : []), ...(lead ? [back, more!] : [...(more ? [more] : []), back]))),
  { class: 'nrl-reward-modal', initialFocus: lead ? more! : back, closeOnEscape: true, onRemove: release });
  card = modal;
  cards.forEach(revealReward);
  return modal;
}

/** A settled, saved week opens its card. Reloading or reopening a career never replays one. */
export function initRewardMoments(): () => void {
  if (typeof document === 'undefined') return () => {};
  const queue = (moments: readonly RewardMoment[], delay: number): void => {
    const career = careerOf(getState());
    if (owner !== career) { waiting = []; openingDue = false; baseline = undefined; }
    owner = career;
    waiting.push(...moments);
    if (waiting.length || openingDue) timer ??= setTimeout(look, delay);
  };
  const queueOpening = (before: GameState, moments: readonly RewardMoment[]): void => {
    queue(moments, 0);
    if (!before.settings.openingsSeen) baseline ??= openingsBaseline(before);
    openingDue = true;
    queue([], 0);
  };
  // No career is loaded yet when the game starts.
  let last: GameState | undefined;
  const offs = [
    bus.on('league:fixtures-settled', ({ before }) => queueOpening(before, settledMoments(before, getState()))),
    // A new league can open something before its first week is played (the salary cap).
    bus.on('state:changed', now => {
      const before = last;
      last = now;
      if (before && before.capAccount.tier !== now.capAccount.tier && careerOf(before) === careerOf(now)) queueOpening(before, []);
    }),
    bus.on('facility:upgraded', f => { const moment = buildingUpgraded(getState(), f); if (moment) queue([moment], BUILD_LANDS_MS); }),
    // The building lands first, then its card.
    bus.on('facility:built', f => { const moment = buildingOpened(getState(), f); if (moment) queue([moment], BUILD_LANDS_MS); }),
  ];
  return () => { offs.forEach(off => off()); clearTimeout(timer); timer = undefined; waiting = []; openingDue = false; baseline = undefined; };
}
