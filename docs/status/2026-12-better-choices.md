# Better choices · the free man, the marked man, the last tackle and the chip

27 December 2026 · Engine revision 64 · Awaiting an OK before it merges

Real decisions from played matches were replayed with the other option, to find choices players
regularly get wrong. Four stood out. Leon asked for all four to be fixed.

## How the choices were found

At each decision the match was copied, every option was forced in turn, and each copy played on
six times. Options were scored by the points that followed plus field position. What showed up on
one set of matches was checked on a fresh set.

| Choice | How often, both sides | What it cost |
| --- | --- | --- |
| Runs into three or more defenders with a team-mate 8 m clear | about 6 a match | 0.5 to 0.7 points each |
| Runs or passes on the last instead of kicking | about 1 a match | about 2 points each |
| Passes to a man with a defender within 3 m | under 1 a match | 0.8 points each |
| Chips from inside 12 m, where the attack scored about 7 in 10 | n/a | too hard to defend |

## The rules

1. **The free man** (`live.freeManPass` 0.4). Three or more defenders within 8 m in front, the
   nearest in his path, and a team-mate in reach with nobody within 8 m: he is 40 points likelier
   to pass, and it goes to the free man with most room.
2. **Is it on?** (`lastTackle.readOn`). Further than 10 m out, a kicker who meant to run needs 9 m
   clear in front, and one who meant to shift needs a man with nobody within 12 m. If not, he kicks.
   Behind in the last minute, a coach's Run it and a ball-watching marker are left alone.
3. **The marked man** (`live.markedM` 5). He keeps an ordinary pass when a defender is within 5 m
   of the man he picked.
4. **The contested chip** (`kickContest.chip`). With a man from each side under it, one roll of the
   chaser's Speed against the defender's Skill settles it, 40% to the chaser at even stats. The
   kicker used to win nearly all of these. A set play's or a late chasing side's chip keeps its own odds.

The free man and the marked man add no dice. A kicker who gives up a run or shift takes the ordinary
kick roll, and the chip has its own. With `live.freeManPass`, `live.markedM`, `lastTackle.readOn` and
`kickContest.chip.on` all at 0, 60 matches replayed exactly as on revision 63, and so did the pinned test results.

## Does each choice help the side that makes it?

One side made the better choice and the other played as before, 1,250 matches each. 50% means no help.

| Only this side | Share of the points | Margin a match |
| --- | ---: | ---: |
| Finds the free man | 56.3% ± 1.4 | +2.1 |
| That, and never passes to a marked man | 61.4% ± 1.4 | +3.3 |
| Never passes to a marked man, alone | 50.7% ± 1.4 | no clear gain |
| Always kicks on the last beyond 6 m | 52.5% ± 1.4 | +1.2 |

These tested the plain ideas with no style or variety in them, so the shipped rules, which are softer, will be worth less.

## A second check on the finished rules

The reviewer played 180 fresh matches (even 60 v 60) and replayed each changed decision with that rule
off for that one moment. Net points are over the next 900 ticks of play:

| Rule | Decisions changed | Metres, new against old | Net points for his side | Ball lost, new against old |
| --- | ---: | ---: | ---: | ---: |
| Free man | 2,024 | 9.3 against 6.1 | +0.56 ± 0.20 | 7% against 4% |
| Marked man | 753 | 7.3 against 6.2 | +0.25 ± 0.34 | 1% against 10% |
| Last tackle | 103 | he kicks instead | +2.0 ± 1.0 | not comparable |

So passing past the wall is riskier and still worth it. Keeping it from a marked man saves the ball but
shows no clear gain in points on its own.

## The last tackle: some variety is kept on purpose

In 1,134 replayed last tackles kicking came out ahead by about 2 points however much room there was.
Always kicking would be the strongest play, but every side would then do the same thing. The rule cuts
the runs and shifts with nothing on and keeps the roomy ones. Last tackles that end in a kick go from 54% to 65% (even 60 v 60).

## The chip

From inside 12 m, replayed chips now end in points for the attack 49% of the time, down from about 74%.
A grubber there gives 47% and a run 33% (only 43 cases), so the chip is still worth trying and no longer the obvious answer.

## What it does to matches

`balance/plans/better-choices.json`, 400 matches a row (800 for win shares, both ways round). Tries
are shown as each rule goes in: before, with 1 and 3, with 2 as well, with all four. Win share is outright wins; about 4% to 6% are drawn.

| Matchup | Tries a match | Points a match | Side's win share |
| --- | ---: | ---: | ---: |
| Even 60 v 60 | 5.0 → 5.2 → 5.3 → 5.3 | 25.5 → 27.0 |  |
| 65 v 60 | 5.2 → 5.7 → 5.8 → 5.7 | 27.0 → 29.4 | 53.6% → 51.5% |
| 70 v 50 | 5.1 → 5.6 → 5.7 → 5.6 | 26.1 → 29.1 | 68.0% → 72.3% |
| Grind v balanced | 4.7 → 5.1 → 5.1 → 5.1 | 24.5 → 26.3 | 42.5% → 40.8% |
| Expansive v balanced | 4.7 → 5.2 → 5.3 → 5.3 | 24.0 → 27.0 | 40.6% → 42.0% |
| Kick-chase v balanced | 4.7 → 5.1 → 5.2 → 5.2 | 24.1 → 26.4 | 45.4% → 48.3% |
| All-out v balanced | 5.0 → 5.5 → 5.5 → 5.4 | 25.6 → 27.8 | 50.4% → 50.0% |
| Rush v slide | 4.9 → 5.4 → 5.4 → 5.4 | 25.4 → 28.2 | 49.0% → 45.0% |
| Compressed v slide | 4.8 → 5.3 → 5.5 → 5.3 | 24.8 → 27.3 | 46.9% → 46.5% |
| Balanced, direct plays, IQ 60 | 5.0 → 5.5 → 5.5 → 5.5 | 25.8 → 28.8 | 49.5% → 48.0% |
| Tight, direct plays, IQ 60 | 4.6 → 4.9 → 5.0 → 5.0 | 24.0 → 26.1 | 48.9% → 52.3% |
| Expansive, width plays, IQ 60 | 4.6 → 5.2 → 5.2 → 5.1 | 23.8 → 26.0 | 50.5% → 50.4% |
| Kick-chase, kicking plays, IQ 60 | 4.7 → 5.2 → 5.2 → 5.2 | 24.5 → 26.7 | 49.6% → 52.0% |
| All-out, razzle plays, IQ 60 | 5.2 → 5.9 → 5.9 → 5.8 | 26.6 → 30.1 | 50.1% → 49.8% |

Tries go up by about half a try a match, nearly all of it from finding the free man, and every row
stays between 5.0 and 5.8 against a target of 4 to 7.

Rush and Expansive were played again on fresh seeds, 1,200 matches a row (2,400 for win shares):

| Matchup | Tries a match | Side's win share | Drawn |
| --- | ---: | ---: | ---: |
| Expansive v balanced | 4.6 → 5.1 | 43.2% → 43.0% | 4.9% → 4.7% |
| Rush v slide | 4.9 → 5.6 | 48.8% → 46.4% | 4.4% → 4.0% |

- **Rush gives up a little**, about 2 points of win share. That fits: a rushing line leaves men free outside, and runners now find them.
- **Expansive is no better off.** An earlier test, where every runner always passed to the free man,
  had suggested this would close its gap to Balanced (43% to 48%). With the shipped rules it doesn't. That gap is still open.
