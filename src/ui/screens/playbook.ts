// MATCHDAY ▸ Plays (#326): the plays you own as rows, tap to take or leave out; then the attack
// coach who opens more, hired right here, and his plays to buy. The other coaches' plays are
// folded away.
import { el, button, guardDoubleTap, keepScroll, openScreen, screenHead } from '../dom';
import { cardFace, priceBadge, type CardView } from '../cards';
import { ensureCardShopStyles, markShopCard } from '../cards/shop';
import { getState, type GameState } from '../../core/state';
import { bus } from '../../core/events';
import { save } from '../../core/save';
import { PLAYS_BY_ID, PLAY_LIST, type Play, type PlayId } from '../../data/plays';
import { PLAYS, type PlayMan } from '../../match/league/plays';
import { buyPlay, buyRefusal, ownedPlays, takePlay, validPlays } from '../../systems/playbook';
import { ATTACK_COACHES, attackCoach } from '../../systems/staff';
import { matchdayTabs } from '../dockTabs';
import { playFitLine, playFitShort, playStyleLabel, playWhenLine, todaysNine } from '../playbookText';
import { attackCoachCards, heldCoachCard, staffAction, type StaffCard } from './board';

const PLAY_ICONS = {
  direct: 'M12 20V4m-5 5 5-5 5 5M5 17h3m8 0h3',
  width: 'M3 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0M8 15l11-9m-6 0h6v6',
  kicking: 'M3 19Q9 0 21 11m-5 0h5V6M8 21h5',
  razzle: 'M13 2 5 13h6l-1 9 9-12h-6z',
};

interface PlayCard {
  play: Play;
  iq: ReturnType<typeof playFitShort>;
  needs: string;
  /** Another coach's play: not for sale until he is hired. */
  other: boolean;
  reason: string | null;
}

function playCardView(card: PlayCard, bank: number): CardView {
  const { play, iq, other, reason } = card;
  return {
    family: 'Club',
    type: `${ATTACK_COACHES[play.family].short} play`,
    title: play.name,
    iconPath: PLAY_ICONS[play.family],
    artTag: playStyleLabel(play),
    facts: [[{ kind: 'pill', text: iq.text, tone: iq.ok ? 'positive' : 'caution' }]],
    hint: `When · ${playWhenLine(play)}\n${play.blurb}`,
    description: [playStyleLabel(play), iq.text, playWhenLine(play), play.blurb].join('. '),
    ...(!other ? {
      promise: 'Buy',
      price: reason ? { kind: 'short', amount: play.price - bank } : { kind: 'cash', amount: play.price },
    } : {}),
    ...(reason ? { availability: { kind: other ? 'locked' : 'refused', reason } } : {}),
  };
}

function playAction(card: PlayCard): HTMLElement {
  const { play, other, reason } = card;
  const action = button('Buy', () => {
    if (!reason) tapBuy(play.id);
    else if (!other) bus.emit('ui:notify', { text: reason, kind: 'danger' });
  }, { class: 'nrl-btn-primary' });
  action.setAttribute('data-play-buy', play.id);
  action.replaceChildren('Buy · ', priceBadge({ kind: 'cash', amount: play.price }, 'long'));
  if (reason) {
    // A short bank still gives the refusal toast on activation.
    if (!other) {
      action.setAttribute('aria-disabled', 'true');
      action.setAttribute('data-refused', '');
    } else {
      action.disabled = true;
    }
    action.title = reason;
  }
  return el('div', { class: 'nrl-shop-bar' },
    el('div', { class: 'nrl-shop-summary' }, el('b', { text: play.name }),
      el('p', { class: 'nrl-shop-detail', attrs: { 'data-play-fit': card.iq.ok ? 'met' : 'short' }, text: card.needs }),
      ...(reason ? [el('p', { class: 'nrl-shop-reason', text: reason })] : [])),
    action);
}

/** The plays not bought yet: the coach's to buy, and the other coaches'. */
function catalogue(state: GameState, owned: readonly PlayId[], nine: readonly PlayMan[]): PlayCard[] {
  const coach = attackCoach(state);
  return PLAY_LIST.filter((play) => !owned.includes(play.id)).map((play) => {
    const other = play.family !== coach?.speciality;
    const reason = other ? `Hire the ${ATTACK_COACHES[play.family].short} coach to buy` : buyRefusal(state, play.id);
    return { play, iq: playFitShort(play, nine), needs: playFitLine(play, nine), other, reason };
  });
}

/** One owned play: a numbered tick when taken, in the order taken. */
function ownedRow(id: PlayId, taken: readonly PlayId[], nine: readonly PlayMan[]): HTMLElement {
  const play = PLAYS_BY_ID[id];
  const at = taken.indexOf(id);
  const full = at < 0 && taken.length >= PLAYS.takeMax;
  const short = playFitShort(play, nine);
  const row = el('button', {
    class: 'nrl-lineup-play',
    attrs: { type: 'button', 'data-play': id, 'aria-pressed': String(at >= 0), title: full ? 'Three is the most' : playFitLine(play, nine) },
    onClick: () => takePlay(id),
  },
  el('span', { class: 'nrl-lineup-play-tick', attrs: { 'aria-hidden': 'true' }, text: at >= 0 ? String(at + 1) : '' }),
  el('span', { class: 'nrl-lineup-play-text' },
    el('span', { class: 'nrl-lineup-play-name' }, play.name, el('span', { class: `nrl-lineup-play-fit${short.ok ? '' : ' nrl-lineup-play-short'}`, text: short.text })),
    el('span', { class: 'nrl-lineup-play-when', text: full ? 'Three is the most: leave one out first' : `${playStyleLabel(play)} · ${playWhenLine(play)}` })));
  if (full) row.setAttribute('data-full', '');
  return row;
}

/** Buys the play, and takes it into the match when one of the three places is free. */
function tapBuy(id: PlayId): void {
  const why = buyRefusal(getState(), id);
  if (why !== null || !buyPlay(id)) {
    bus.emit('ui:notify', { text: why ?? 'Not enough money', kind: 'danger' });
    return;
  }
  if (validPlays(getState().lineup.plays, ownedPlays(getState())).length < PLAYS.takeMax) takePlay(id);
  else save(getState());
}

/** What the bar is about: a coach's card or a play's. */
type Picked = { coach: StaffCard['id'] } | { play: PlayId };

export function openPlaysScreen(): HTMLElement {
  ensurePlaybookStyles();
  ensureCardShopStyles();
  const body = el('div', { class: 'nrl-pb-scroll nrl-shop-scroll' });
  const bar = el('div', { class: 'nrl-pb-bar' });
  const change = button('Change coach', () => {
    const held = heldCoachCard(getState());
    if (!held) return;
    markShopCard(body.querySelector('[data-selected]'), false);
    picked = { coach: 'attackCoach' };
    showBar(coachBar(held));
  }, { class: 'nrl-btn-outline' });
  change.setAttribute('data-plays-change-coach', '');
  const sheet = el('div', { class: 'nrl-screen nrl-playbook nrl-card-shop', attrs: { 'data-plays-sheet': '' } },
    screenHead('', { lead: [matchdayTabs('plays')], controls: [change] }), body, bar);
  guardDoubleTap(sheet);
  let picked: Picked | undefined;
  let cancelConfirm: (() => void) | undefined;

  const showBar = (make?: () => HTMLElement): void => {
    cancelConfirm?.();
    cancelConfirm = undefined;
    const button = (): HTMLElement | null => bar.querySelector<HTMLElement>('.nrl-btn');
    const focused = !!button() && document.activeElement === button();
    bar.replaceChildren(...(make ? [make()] : []));
    if (focused) button()?.focus();
  };
  const coachBar = (card: StaffCard) => (): HTMLElement => staffAction(card, (cancel) => { cancelConfirm = cancel; });

  const render = (): void => {
    const state = getState();
    const open = body.querySelector<HTMLDetailsElement>('[data-plays-others]')?.open ?? false;
    const owned = ownedPlays(state);
    const taken = validPlays(state.lineup.plays, owned);
    const nine = todaysNine(state);
    const plays = catalogue(state, owned, nine);
    const held = heldCoachCard(state);
    change.hidden = !held;
    const coaches = held ? [held] : attackCoachCards(state);

    const pickable = (view: CardView, key: Picked, make: () => HTMLElement, attrs: Record<string, string>): HTMLElement => {
      const selected = !!picked && JSON.stringify(picked) === JSON.stringify(key);
      const node = cardFace(view, {
        selected,
        onSelect: () => {
          markShopCard(body.querySelector('[data-selected]'), false);
          picked = key;
          markShopCard(node, true);
          showBar(make);
        },
      });
      for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
      return node;
    };
    const face = (card: PlayCard): HTMLElement => {
      const { play } = card;
      return el('li', { attrs: { 'data-play': play.id, ...(card.other ? { 'data-other': play.family } : { 'data-to-buy': '' }) } },
        pickable(playCardView(card, state.money), { play: play.id }, () => playAction(card), { 'data-play-card': play.id }));
    };
    const heading = (text: string): HTMLElement => el('h3', { class: 'nrl-label nrl-pb-head', text });

    const parts: HTMLElement[] = [];
    if (owned.length) {
      parts.push(heading(`${taken.length} of ${PLAYS.takeMax} taken · your half picks what suits`),
        el('div', { class: 'nrl-lineup-plays-list', attrs: { 'data-plays-list': '' } }, ...owned.map((id) => ownedRow(id, taken, nine))));
    }
    const coach = attackCoach(state);
    if (held && coach) {
      const family = coach.speciality ? ATTACK_COACHES[coach.speciality].short : 'Attack';
      const toBuy = plays.filter((card) => !card.other);
      parts.push(el('section', { attrs: { 'data-plays-coach': coach.speciality ?? '' } },
        heading(`Coach ${coach.name} · ${family} plays`),
        toBuy.length ? el('ul', { class: 'nrl-shop-grid', attrs: { 'data-plays-buy': '' } }, ...toBuy.map(face))
          : el('p', { class: 'nrl-shop-detail nrl-pb-empty', text: 'You have every play your coach teaches.' })));
    } else {
      parts.push(el('section', { attrs: { 'data-plays-coach': '' } },
        heading(`Hire an attack coach to open ${owned.length ? 'more ' : ''}plays`),
        el('div', { class: 'nrl-shop-grid' }, ...coaches.map((card) =>
          pickable(card.view, { coach: card.id }, coachBar(card), { 'data-hire-attack': card.id })))));
    }
    const others = plays.filter((card) => card.other);
    if (others.length) {
      const details = el('details', { class: 'nrl-pb-others', attrs: { 'data-plays-others': '' } },
        el('summary', { class: 'nrl-pb-others-head', text: `${held ? 'Other coaches’ plays' : 'What each coach teaches'} · ${others.length}` }),
        el('ul', { class: 'nrl-shop-grid' }, ...others.map(face)));
      details.open = open;
      parts.push(details);
    }
    body.replaceChildren(el('div', { class: 'nrl-pb-body' }, ...parts));

    // A hire, a release or a buy takes its card away: the bar goes with it.
    const at = picked;
    const card = at && ('coach' in at ? coaches.find((c) => c.id === at.coach) : plays.find((c) => c.play.id === at.play));
    if (!card) picked = undefined;
    showBar(!card ? undefined : 'play' in card ? () => playAction(card) : coachBar(card));
  };
  render();
  const off = bus.on('state:changed', () => { if (sheet.isConnected) keepScroll(body, render); });
  return openScreen(sheet, () => { cancelConfirm?.(); off(); }, 'plays');
}

// ── Styles (injected once, beside the shared kit) ───────────────────────────

const PLAYBOOK_STYLE_ID = 'nrl-playbook-styles';

function ensurePlaybookStyles(): void {
  if (typeof document === 'undefined') return;
  if (document.getElementById(PLAYBOOK_STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = PLAYBOOK_STYLE_ID;
  style.textContent = PLAYBOOK_CSS;
  document.head.appendChild(style);
}

const PLAYBOOK_CSS = `
.nrl-pb-body { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
.nrl-pb-head { margin: 0 8px; overflow-wrap: anywhere; }
/* Larger text on a small phone: the button takes two lines, not the sheet's edge. */
.nrl-playbook .nrl-screen-tools > [data-plays-change-coach] { flex: 0 1 auto; min-width: 0; min-height: 44px; padding: 0 12px; white-space: normal; }
.nrl-playbook .nrl-screen-tools > [data-plays-change-coach][hidden] { display: none; }
.nrl-playbook .nrl-cardpart-hint { white-space: pre-line; }
.nrl-pb-empty { margin: 4px 8px; }
.nrl-pb-others { background: var(--nrl-panel); box-shadow: inset 0 0 0 1px var(--nrl-line); border-radius: 12px; padding: 0 8px; }
.nrl-pb-others-head { min-height: 44px; display: flex; align-items: center; cursor: pointer; list-style: none; font-family: var(--nrl-f-label); font-weight: 700; }
.nrl-pb-others-head::-webkit-details-marker { display: none; }
.nrl-pb-others-head::after { content: '▸'; margin-left: auto; padding-left: 12px; color: var(--nrl-muted); }
.nrl-pb-others[open] > .nrl-pb-others-head::after { content: '▾'; }
/* The plays owned, as rows: a numbered tick for each taken, in the order taken. */
.nrl-lineup-plays-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr)); gap: 6px; padding: 0 2px; }
.nrl-lineup-play { display: flex; align-items: center; gap: 10px; min-height: 52px; padding: 4px 10px; border: 0; border-radius: 10px; background: var(--nrl-button); color: var(--nrl-text); text-align: left; cursor: pointer; min-width: 0; font: inherit; }
.nrl-lineup-play[aria-pressed="true"] { background: var(--nrl-me); }
/* Pressed (#604): a button's pressed fill, so it shows under reduced motion too (dom.ts adds the scale). */
.nrl-lineup-play:not([aria-pressed="true"]):active { background: var(--nrl-raised-hover); }
.nrl-lineup-play[data-full] { opacity: 0.55; }
.nrl-lineup-play:focus-visible { outline: 2px solid var(--nrl-accent); outline-offset: -2px; }
.nrl-lineup-play-tick { flex: 0 0 auto; width: 26px; height: 26px; border-radius: 50%; border: 2px solid var(--nrl-line); display: flex; align-items: center; justify-content: center; font-family: var(--nrl-f-num); font-size: 0.875rem; font-weight: 700; box-sizing: border-box; }
.nrl-lineup-play[aria-pressed="true"] .nrl-lineup-play-tick { background: var(--nrl-accent); border-color: var(--nrl-accent); color: var(--nrl-navy); }
.nrl-lineup-play-text { display: flex; flex-direction: column; min-width: 0; line-height: 1.25; }
.nrl-lineup-play-name { font-size: 0.875rem; font-weight: 600; display: flex; gap: 8px; align-items: baseline; flex-wrap: wrap; }
.nrl-lineup-play-fit { font-size: 0.6875rem; font-weight: 500; color: var(--nrl-pos); }
.nrl-lineup-play-fit.nrl-lineup-play-short { color: var(--nrl-accent); }
.nrl-lineup-play-when { font-size: 0.6875rem; color: var(--nrl-muted); overflow-wrap: anywhere; }
`;
