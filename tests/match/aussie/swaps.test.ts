// Every club runs out with a pair or two on the wrong magnets, so there is always something for a coach to
// find before the first bounce. These read the board's own sums; what the same swaps are worth in points is in
// the tuning reference.
import { describe, expect, it } from 'vitest';
import { previewSwap } from '../../../src/match/aussie/board';
import { CLUB_IDS, clubMatch } from '../../../src/match/aussie/lab/clubs';
import { SPOTS, fitAt, startBoard, type Footballer, type TeamSheet } from '../../../src/match/aussie/sheets';
import { AussieSim } from '../../../src/match/aussie/sim';
import { gain, netOf } from '../../../src/match/aussie/view/hud/coach';

const all = (m: Footballer): number => Object.values(m.stats).reduce((n, v) => n + v, 0);
const star = (t: TeamSheet): Footballer => t.men.reduce((a, b) => (all(b) > all(a) ? b : a));

describe('the board at the first bounce', () => {
  it('has three swaps worth making whoever plays whom, one of them with the star in it or for theirs', () => {
    for (const h of CLUB_IDS) for (const a of CLUB_IDS) {
      const { home, away } = clubMatch(h, a);
      const [ours, theirs] = [startBoard(home), startBoard(away)];
      const good: { names: string; worth: number; star: boolean }[] = [];
      for (let i = 0; i < home.men.length; i++) for (let j = i + 1; j < home.men.length; j++) {
        const p = previewSwap(home, ours, away, theirs, i, j);
        const worth = gain(netOf(p));
        const named = [home.men[i]!, home.men[j]!].includes(star(home)) || p.moves.some((m) => m.opponent.name === star(away).name);
        if (worth >= 4) good.push({ names: `${home.men[i]!.name} and ${home.men[j]!.name}`, worth, star: named });
      }
      expect(good.length, `${h} against ${a}: ${good.map((g) => g.names).join(', ')}`).toBeGreaterThanOrEqual(3);
      expect(good.some((g) => g.star), `${h} against ${a}, with a star in it`).toBe(true);
    }
  });

  it('puts them out where the sheet says, and rates them on the job they have got', () => {
    const { home, away } = clubMatch('mallee', 'local');
    const board = startBoard(home);
    expect([...board].sort((a, b) => a - b)).toEqual(SPOTS.map((_, i) => i));
    expect(board).not.toEqual(SPOTS.map((_, i) => i));
    const { men } = new AussieSim(home, away, 1).state;
    expect(men.filter((m) => m.side === 'home').sort((a, b) => a.spot - b.spot).map((m) => m.who)).toEqual(board);
    // Out of place is there to be seen: his fit is on the board.
    for (const id of CLUB_IDS) {
      const { home: t } = clubMatch(id, id);
      expect(startBoard(t).filter((who, spot) => fitAt(t.men[who]!.position, SPOTS[spot]!.position) < 1).length).toBeGreaterThanOrEqual(4);
    }
  });
});
