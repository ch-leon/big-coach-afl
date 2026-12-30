# 6. Let defence win the highlight

The prop goes over on the fifth. There's a pair of arms under the ball. The referee calls held up. The defending end goes off and the bloke underneath finally gets a moment of his own.

## First change · priority 8

Build on the existing try-saver, ankle-tap and held-up replays in `src/match/view/highlights.ts`. Add a replay for a clear defensive win such as a clean strip or an intercept even if the return dies at halfway. Name the real defender when the record identifies him. Check whether an event refers to the attacker, defender or team before assigning credit. A group stop can celebrate as a group.

Give the hero or the nearest free teammate a quick salute after a confirmed stop. Prefer a genuine handover or a break in play. Leave the man on the ball free to run. A player still on the ground, backpedalling or needed in the line cannot stop for a chest beat. Keep the save, its replay label and any late score in chronological order. Treat a chain ending in a try as one highlight where possible.

## Build the defensive reel

| Candidate | Evidence needed before calling it |
|---|---|
| Last-tackle stand | Stop plus handover or siren, with no intervening penalty |
| Forced knock-on | Same collision and turnover, with defensive credit |
| Sweeper saves a kick | Real in-goal pickup and chasers, then the actual ruling |
| Repeat effort | Two distinct stops by the same identity in the same defence |
| Match-saving chase | Verified stop followed by a result that really settles the game |

Keep a separate full-time slot for the best defensive passage. The winner should survive a later routine try. Test an interception followed by an error, an ordinary tackle, a try-saver with play continuing, a held-up handover and a final whistle. Replay and resume must never award the same save twice.

**Done when** a scoreless stop earns its own watchable reaction and replay. Check [#1425](https://github.com/ch-leon/nrl-sim/issues/1425) for transitions and [the broadcast plan](13-broadcast.md) for selection and replay controls.

[All 16 plans](README.md) · [First ten changes](README.md#first-ten-changes)

## 27 December 2026 · first change implemented for [#2008](https://github.com/ch-leon/nrl-sim/issues/2008)

An intercept or strip needs the actual new carrier. A charge-down gets credit for blocking the kick regardless of who picks it up. A run-down only counts when that same defender completes the tackle on that same runner. The first grab can still end in a bust or a try. In a double steal the later win gets the label. A score, 40/20 or an existing save gets first dibs.

On a held-up decision, look for the first defender in the referee's call. Once his time on the turf ends he lifts a fist, then drops it as he runs. The hand is free for twelve ticks at most. His feet keep moving. There is no gesture during the wrestle, after a change of player, on the ball or with Reduce Motion. Check the names and the return to live play in `highlights.test.ts`, `tackleHold.test.ts` and the trial art tests. The full-time defensive reel is still a future change.
