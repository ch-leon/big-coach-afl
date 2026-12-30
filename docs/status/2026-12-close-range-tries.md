# Close-range tries · backing himself

27 December 2026 · Engine revision 61 · Approved and merged (#1986)

Reported from watched matches: a player 5 m or less from the line, with a gap in front of him,
often passes or offloads when he would most likely have scored.

## What was happening

A carrier decided whether to pass once a defender came within 4.5 m
(`live.engageM`), in any direction, and nothing in that decision looked at the
try line. A defender level with him was enough, and one behind him when nobody was in front. In 300 matches, the
nearest defender to a runner with a clear run was in front of him by more than a
metre only 28% of the time. He was the fullback about 2% of the time; mostly he
was a man from the line sliding across.

600 matches on revision 60, even 60 v 60, 60 m field, no set plays. Every pass
thrown inside 10 m in open play was replayed with the ball kept instead.
"Clear" is the rule below. "Scores" means a try before the next play-the-ball.

| Pass thrown | Times a match | Scores from the pass | Scores if he keeps it |
| --- | ---: | ---: | ---: |
| Clear, inside 10 m | 0.64 | 34% | 80% |
| Clear, inside 5 m | 0.40 | 36% | 79% |
| Cover 0.5 to 1 m inside reach | 0.24 | 36% | 50% |
| Cover 1 to 1.5 m inside reach | 0.36 | 28% | 33% |
| Covered by more than that | 3.24 | 34% | 15% |

These figures are for ordinary passes; the matches had no set plays. The independent
review replayed both. Ordinary passes: 77% kept, 36% passed (261 cases). Set play
passes: 59% kept, 48% passed (95 cases), a smaller gain that could be luck.

So passing is right most of the time close in, and wrong when he is clear.

## The rule

Within 10 m of the line (`live.finishFromM`), a carrier about to pass keeps the
ball when no defender could get to him before he is over, with half a metre of
slack (`live.finishSlackM`). It covers the ordinary pass, a wide shift, a shift on
the last and a set play's pass. There is no new dice roll, and `live.finishFromM`
at 0 replays the old matches exactly.

Left alone:

- **An offload in the tackle.** He has already been caught. Close in, the offload
  led to a try 25 to 50% of the time and being held to almost none.
- **A pass the coach steers**, and the dummy-half's pass from the ruck.

## What it does to matches

`balance/plans/finish-the-try.json`, 400 matches a row (800 for win shares, both
ways round): [report](https://github.com/ch-leon/nrl-sim/blob/balance-log/runs/20261227-052947-finish-the-try/report.md).

| Matchup | Tries a match | Points a match | Side's win share |
| --- | ---: | ---: | ---: |
| Even 60 v 60 | 4.6 → 4.8 | 23.4 → 24.7 | |
| 65 v 60 | 5.0 → 5.0 | 25.8 → 26.0 | 53.3% → 54.5% |
| 70 v 50 | 4.6 → 4.7 | 23.6 → 24.2 | 69.5% → 69.4% |
| Grind v balanced | 4.4 → 4.5 | 22.5 → 23.4 | 45.6% → 43.3% |
| Expansive v balanced | 4.5 → 4.6 | 22.8 → 23.6 | 43.9% → 43.6% |
| Kick-chase v balanced | 4.3 → 4.4 | 22.1 → 23.0 | 45.1% → 44.8% |
| All-out v balanced | 4.8 → 4.9 | 24.8 → 25.1 | 45.0% → 46.0% |
| Rush v slide | 4.7 → 4.9 | 24.6 → 25.6 | 48.8% → 49.5% |
| Compressed v slide | 4.5 → 4.8 | 23.3 → 24.7 | 47.4% → 48.3% |

Every row, the five with set plays included, stays between 4.4 and 5.0 tries
against a target of 4 to 7. The biggest win share move is 3.1 points (all-out with
razzle plays), about what luck gives. Dummy passes don't move.
