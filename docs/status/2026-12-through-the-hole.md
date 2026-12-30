# Through the hole · one man off to the side is no reason to pass

27 December 2026 · Engine revision 63 · Approved and merged (#1994)

Reported from watched matches: runners get into a hole but always pass it. The
[running on](2026-12-running-on.md) rule covers a defender level with him; this covers a
defender in front who is off to the side.

## The rule

More than 10 m out (`live.finishFromM`), a carrier about to throw an ordinary pass keeps
the ball when exactly one defender is within 8 m in front of him (`live.holeM`) and that man
is more across than ahead. There is no new dice roll, and `live.holeM` at 0 replays the old matches.

## Why this rule

Each ordinary pass thrown with a defender within 4.5 m in front was replayed with the ball
kept. 80 matches, even 60 v 60, no set plays, more than 10 m out:

| Man in front | A man close behind too? | Cases | Metres, keep minus pass |
| --- | --- | ---: | ---: |
| In his path | No | 1,535 | -3.7 ± 0.4 |
| In his path | Yes | 159 | -2.0 ± 1.0 |
| Off to the side, another within 8 m | No | 584 | +0.4 ± 0.5 |
| Off to the side, another within 8 m | Yes | 32 | -2.1 ± 2.1 |
| Off to the side, on his own | No | 162 | +2.9 ± 1.0 |
| Off to the side, on his own | Yes | 57 | +3.4 ± 1.8 |

So the pass is right with a man in his path, and a second man near closes the hole. Whether
a beaten man is behind him makes little difference. Inside 10 m the pass scores far more often
than the run (about 40% against 13%), so the [close-range rule](2026-12-close-range-tries.md) still decides there.

That split was picked from those matches, so the finished rule was measured on 180 others.
It stops 2.8 passes a match (508 cases):

| | Metres gained | Ball lost | Tries |
| --- | ---: | ---: | ---: |
| He passes | 6.9 | 22% | 5% |
| He keeps it | 9.2 (+2.3 ± 0.6) | 9% | 7% |

## What it does to matches

`balance/plans/through-the-hole.json`, 400 matches a row (800 for win shares, both ways round): [report](https://github.com/ch-leon/nrl-sim/blob/balance-log/runs/20261227-085932-through-the-hole/report.md).

| Matchup | Tries a match | Points a match | Errors a match | Line breaks a match | Side's win share |
| --- | ---: | ---: | ---: | ---: | ---: |
| Even 60 v 60 | 4.8 → 5.0 | 24.9 → 25.5 | 4.0 → 4.0 | 8.2 → 8.6 |  |
| 65 v 60 | 5.2 → 5.2 | 26.8 → 27.0 | 3.9 → 3.8 | 9.0 → 9.1 | 53.6% → 53.6% |
| 70 v 50 | 4.7 → 5.1 | 24.1 → 26.1 | 4.1 → 4.0 | 8.3 → 8.7 | 69.1% → 68.0% |
| Grind v balanced | 4.7 → 4.7 | 24.1 → 24.5 | 3.7 → 3.5 | 7.7 → 7.9 | 43.5% → 42.5% |
| Expansive v balanced | 4.5 → 4.7 | 23.2 → 24.0 | 3.9 → 3.8 | 7.8 → 8.1 | 43.0% → 40.6% |
| Kick-chase v balanced | 4.5 → 4.7 | 23.4 → 24.1 | 4.1 → 3.9 | 7.6 → 8.1 | 46.8% → 45.4% |
| All-out v balanced | 4.8 → 5.0 | 24.7 → 25.6 | 4.1 → 3.8 | 8.3 → 8.8 | 48.5% → 50.4% |
| Rush v slide | 4.9 → 4.9 | 25.4 → 25.4 | 4.1 → 4.0 | 7.4 → 7.7 | 51.6% → 49.0% |
| Compressed v slide | 4.8 → 4.8 | 24.6 → 24.8 | 4.1 → 3.9 | 8.2 → 8.5 | 45.9% → 46.9% |
| Balanced, direct plays, IQ 60 | 4.8 → 5.0 | 24.9 → 25.8 | 3.8 → 3.7 | 8.3 → 8.7 | 49.5% → 49.5% |
| Tight, direct plays, IQ 60 | 4.5 → 4.6 | 23.5 → 24.0 | 3.7 → 3.7 | 7.5 → 7.7 | 50.5% → 48.9% |
| Expansive, width plays, IQ 60 | 4.7 → 4.6 | 24.1 → 23.8 | 3.9 → 3.8 | 7.7 → 7.8 | 49.8% → 50.5% |
| Kick-chase, kicking plays, IQ 60 | 4.6 → 4.7 | 23.7 → 24.5 | 4.2 → 3.9 | 7.2 → 7.4 | 51.2% → 49.6% |
| All-out, razzle plays, IQ 60 | 5.1 → 5.2 | 26.2 → 26.6 | 4.0 → 3.8 | 8.5 → 8.6 | 47.4% → 50.1% |

Tries go up a little, 0.1 a match on average, and every row stays between 4.6 and 5.2 against a
target of 4 to 7. Only 70 v 50 moves by more than luck on its own (4.7 to 5.1). Win shares move by
2.7 points at most, in both directions, about what luck gives.

One to watch: Expansive against Balanced is down to 40.6%. It was 43.9% before the close-range rule,
and has slipped with each of the three rules. No single step is bigger than luck, but a style that
lives on passing could plausibly lose a little when runners keep the ball more.
