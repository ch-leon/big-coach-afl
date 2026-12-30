# Running on · a defender level with him is no reason to pass

27 December 2026 · Engine revision 62 · Approved and merged (#1993)

Reported from watched matches: a player makes a half break, and with the defender
already behind him he still throws the pass early. The [close-range rule](2026-12-close-range-tries.md)
only covers the last 10 m. This rule fixes a small part of what was reported; see
[what it leaves](#what-it-leaves).

## What was happening

A carrier decides whether to pass once the nearest defender is within 4.5 m
(`live.engageM`). `committed()` ranks men behind him last, so the nearest is a man
in front or exactly level whenever there is one. A man level with him, who can't stop
him from the front, was enough to set off the pass. In the independent review's 300 matches the rule
stops 394 passes, 1.3 a match. The nearest man was level to 0.5 m in front in 377 of
them, up to 0.5 m behind in 1, and further behind in 16.

80 matches on revision 61, even 60 v 60, no set plays. Each ordinary pass thrown more than
10 m out, with nobody eligible in front within 4.5 m, was replayed with the ball kept.
The review measured the same choice on other matches, in and out of the last 10 m.

| Nearest defender level or behind | Cases | Metres, pass | Metres, keep | Ball lost, pass | Ball lost, keep | Tries, pass | Tries, keep |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| More than 10 m out | 96 | 6.3 | 12.9 | 25% | 9% | 3% | 8% |
| More than 10 m out (review) | 491 | 6.5 | 11.6 | 19% | 2% | 6% | 10% |
| Inside 10 m (review) | 334 | 3.2 | 4.8 | 15% | 2% | 36% | 32% |

Inside 10 m he keeps the ball more often but scores no more; the small drop in tries could be luck.

With the nearest man in front of him (241 cases), keeping it gained nothing
(-0.2 ± 0.8 m). Neither did it on a wide shift (275 cases, -0.6 ± 0.8 m).

## The rule

A carrier about to throw an ordinary pass keeps the ball when the nearest defender
is level with him or behind (`live.runOnAheadM`, 0.5 m), and nobody in front is
within 4.5 m. There is no new dice roll, and `live.runOnOn` at 0 replays the old matches.

**Tried and dropped:** ignoring a man level or behind altogether, so he decides again when
the next man closes. Tries fell from 4.4 to 4.2 a match over 300 matches, with more
passes thrown, because he often passed anyway, only later.

## What it does to matches

`balance/plans/run-on.json`, 400 matches a row: [report](https://github.com/ch-leon/nrl-sim/blob/balance-log/runs/20261227-074152-run-on/report.md).

| Matchup | Tries a match | Points a match | Line breaks a match |
| --- | ---: | ---: | ---: |
| Even 60 v 60 | 4.8 → 4.8 | 24.7 → 24.9 | 7.8 → 8.2 |
| 65 v 60 | 5.0 → 5.2 | 26.0 → 26.8 | 8.8 → 9.0 |
| 70 v 50 | 4.7 → 4.7 | 24.2 → 24.1 | 8.0 → 8.3 |
| Grind v balanced | 4.5 → 4.7 | 23.4 → 24.1 | 7.5 → 7.7 |
| Expansive v balanced | 4.6 → 4.5 | 23.6 → 23.2 | 7.6 → 7.8 |
| Kick-chase v balanced | 4.4 → 4.5 | 23.0 → 23.4 | 7.3 → 7.6 |
| All-out v balanced | 4.9 → 4.8 | 25.1 → 24.7 | 8.2 → 8.3 |
| Rush v slide | 4.9 → 4.9 | 25.6 → 25.4 | 7.3 → 7.4 |
| Compressed v slide | 4.8 → 4.8 | 24.7 → 24.6 | 7.9 → 8.2 |
| Balanced, direct plays, IQ 60 | 4.8 → 4.8 | 24.8 → 24.9 | 8.3 → 8.3 |
| Tight, direct plays, IQ 60 | 4.5 → 4.5 | 23.4 → 23.5 | 7.3 → 7.5 |
| Expansive, width plays, IQ 60 | 4.5 → 4.7 | 23.2 → 24.1 | 7.5 → 7.7 |
| Kick-chase, kicking plays, IQ 60 | 4.6 → 4.6 | 23.5 → 23.7 | 7.1 → 7.2 |
| All-out, razzle plays, IQ 60 | 5.0 → 5.1 | 25.8 → 26.2 | 8.3 → 8.5 |

Scoring barely moves: every row stays between 4.5 and 5.2 tries, against a target of
4 to 7. Every matchup has as many line breaks or a few more.
Win shares (800 matches, both ways round) move by 3.5 points at most: all-out with razzle
plays 50.9% to 47.4%, all-out 46.0% to 48.5%, compressed 48.3% to 45.9%. Those go both
ways and are about what luck gives across 13 matchups.

## What it leaves

The reported picture, a beaten man close behind the runner, usually has another defender
within 4.5 m in front, and he still passes then. 120 matches with this rule on, passes
more than 10 m out with a man within 4.5 m behind and another within 4.5 m in front:

| Man in front | Times a match | Metres, pass | Metres, keep | Ball lost, pass | Ball lost, keep |
| --- | ---: | ---: | ---: | ---: | ---: |
| All (381 cases) | 3.2 | 6.1 | 6.2 (+0.1 ± 0.6) | 23% | 10% |
| More ahead than across (227) | 1.9 | 6.4 | 5.3 (-1.0 ± 0.9) | 21% | 10% |
| More across than ahead (154) | 1.3 | 5.6 | 7.4 (+1.7 ± 0.9) | 26% | 10% |

With a man in his path the pass is fair. That split was picked after seeing the data, so it
was measured again on 220 fresh matches. It held: with the front man more across than ahead
(268 cases), 5.6 m passing and 8.9 m keeping it (+3.3 ± 0.8), ball lost 23% against 13%. With
him more ahead than across (413 cases), keeping it was worse by 1.5 ± 0.6 m. Built next as
[through the hole](2026-12-through-the-hole.md).
