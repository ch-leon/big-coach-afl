import { kitFromColors } from '../../art/match/kit';
import { portraitDataUrl } from '../../art/portrait';
import { DEFAULT_PLAYER_COLORS } from '../../config';
import type { GameState, Player } from '../../core/state';
import { playerStars } from '../../data/player';
import { POSITION_SHORT } from '../../systems/lineup';
import { el } from '../dom';
import { injuryRiskTone, riskLabel, playerCard } from '../parts';

export function playerChoices(state: GameState, players: Player[], label: string, selected: string | null,
  onPick: (id: string) => void): HTMLElement {
  const colors = state.league.clubs.find(c => c.id === state.clubId)?.colors ?? DEFAULT_PLAYER_COLORS;
  const kit = kitFromColors(colors, state.clubId);
  const grid = el('div', { class: 'nrl-player-choices', attrs: { role: 'group', 'aria-label': label } });
  for (const p of players) {
    const card = playerCard({
      name: p.name, portrait: portraitDataUrl(p, kit), stars: playerStars(p), position: POSITION_SHORT[p.position],
      fitness: { tone: injuryRiskTone(p.injuryRisk), word: riskLabel(p.injuryRisk) },
      onClick: () => onPick(p.id),
    });
    card.setAttribute('data-player-choice', p.id);
    card.setAttribute('aria-pressed', String(selected === p.id));
    grid.append(card);
  }
  return grid;
}
