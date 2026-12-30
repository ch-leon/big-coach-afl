# Watched Nines · The next six

**29 December 2026** · [Tracker #2057](https://github.com/ch-leon/nrl-sim/issues/2057) · [31 plays to try](../plans/watched-nines/from-the-hill.md) · [All sixteen briefs](../plans/watched-nines/README.md)

Try [the last knock-on](https://ch-leon.github.io/nrl-sim/?artTrial=88#lab?seed=1&tick=7972) at ×1. Watch the bounce, read the call and let the 19–6 result play out. Find a wave, a pair of clapping hands and a player on one knee. Then try [the draw](https://ch-leon.github.io/nrl-sim/?artTrial=88#lab?seed=4&tick=8592).

## What changed

Compare the same fixture, camera and time on [the earlier game](https://github.com/ch-leon/nrl-sim/commit/20a5c4173ae3c1ab7ddfdaaeda43ea76e3a771d9) and this pass. Use rules revision 64, the 60 m pitch and 88 px art. A seed and tick below refer to the default Lab teams. The linked reviews give the individual checks and limits.

| Follow | Example | Check the quieter case |
|---|---|---|
| [The kick](https://github.com/ch-leon/nrl-sim/pull/2084) | At 31 / 567 the last hop, gold flags and strip of touch belong to the same 40/20. Follow the charge-down back to the pickup at 106 / 6804. | At 10 / 5515 the other side gets the ball. An ordinary kick into touch gets one chequered flag. |
| [A familiar face](https://github.com/ch-leon/nrl-sim/pull/2082) | At 13 / 7423 Quartermaine claps and Addison puts both hands up for the same try. The seven styles use the team sheet, named skipper and known ages where available. | Tired legs tone it down. A reserve keeps his own reaction when he takes over a shirt. |
| [The visitors on the hill](https://github.com/ch-leon/nrl-sim/pull/2083) | Controlled Figtree Oval fixtures show the picnic, the members’ entrance and the Tigers’ first title in season five, visible in season six. At 3,060 through the gates the canteen queue is seven deep. | A neutral ground gets a plain entrance. A closed gate gets no queue. A home club with no title gets no year. |
| [The ground underfoot](https://github.com/ch-leon/nrl-sim/pull/2087) | At 1 / 3951 in rain, wear appears across the change of ends. Rewind for the fresh surface. After Skip the officials and score now show the same half. | Scuffs follow the period on screen. Reduce Motion holds the cloth open. Neither needs any saved history. |
| [The next job](https://github.com/ch-leon/nrl-sim/pull/2086) | At 3 / 6604 Goalby calls and Cobbleton answers. They turn back by 6608, before the strike at 6624. | At 2 / 8601 the defenders are too far apart to talk. A draw keeps both teams neutral. |
| [The boots](https://github.com/ch-leon/nrl-sim/pull/2085) | At 11 / 1372 Stampton’s boots carry on for five steps. Watch the wings fold into the shoulders at 4 / 1104. | The old spin still turns up at 4 / 3282. Seed 26 has no big gag from the shared selection. |

## Playing them together

- The combined pass covered 28 passages at 844 × 390 and 13 controlled career views. The recordings compare 2,219 paired samples. An 88 px Match Lab fixture can show a change of ends or a gesture. The home club, stand, crowd, gate and history belong to a watched career.
- Across clear, rain and wind, 36 simulated matches produced the same records and 4,040 events. Another 18 live comparisons agreed through 162,179 snapshots and 3,179 events. The checks included coaching calls and reports.
- Seven complete Lab fixtures on seeds 1–6 and 26 produced the same 61,998 ticks and 1,106 events. The 16 shared highlights were six wings, three jets, one pair of running boots, two spins, two hits and two dives. The two single boots and two pairs of glasses were counted separately. No extra rolls.
- The combined source passed TypeScript and 182 tests in 18 suites. The phone fixes below have separate browser checks. No change to the save format or rules revision.

## Trying it on a phone

1. [The whistle](https://github.com/ch-leon/nrl-sim/pull/2089) used to put the last knock-on behind the controls. In 24 landscape runs at widths from 800 to 956 CSS pixels, all 290 loose-ball frames and 200 caption frames cleared the panel. Each of the nine compact buttons was at least 44 × 44. At ×4 on a 30 Hz screen the camera also follows the restart if a frame skips the change of ends.
2. [Starting on the play](https://github.com/ch-leon/nrl-sim/pull/2092) needed a fresh page. A test that centred its own camera missed the first pan across empty grass at 13 / 7403. Starting upright could also leave the expanded tools over the pitch after rotation. Open the link from portrait, turn sideways, then try 18 / 3264 at ×4. At 3277 the old camera kept looking ahead after pause. The corrected view kept the ball clear through all 36 paused frames. A fresh load at 30 Hz and ×4 with Reduce Motion passed all 31 passages at 568, 844 and 932 pixels wide with simulated side insets of 44, 47 and 59 pixels.
3. [After a corner try](https://github.com/ch-leon/nrl-sim/pull/2094), follow Addison all the way to the conversion at 13 / 7600. In a 568 × 320 view the walk to the mark can take him more than a screen away from the uprights. Leave the tools collapsed. The camera stays on him through the swing, then follows the ball towards both judges. Try [one corner](https://ch-leon.github.io/nrl-sim/?artTrial=88#lab?seed=2&tick=5398) and [the other](https://ch-leon.github.io/nrl-sim/?artTrial=88#lab?seed=2&tick=7916). A drag or pinch still has priority.

At first the camera left the kicker as soon as the ball came free. Even without a notch, 17 pixels of his body disappeared on the strike. The new check follows the whole swing. Seven kicks, including misses, played to the restart at ×½, ×1 and ×4. The kicker, ball and judges each had room when it was their turn. All 357 frames of the swing left at least nine CSS pixels. Both judges and the posts stayed clear on 606 decision frames. The 21 recordings matched the earlier game on timing, score, possession, ball position and events across 9,139 samples.

We opened all 31 links again on the [combined game](https://github.com/ch-leon/nrl-sim/commit/5a175acfaa4058703da8202d9b40110812c96600) at those three widths, using the game’s own opening camera. At ×4 and 30 Hz with Reduce Motion, the ball cleared the controls and screen insets on 903 active frames. The 194 visible captions also fit. The count excludes three transparent frames and 36 where possession had already moved on to the restart while the ruling was on screen.

## Keeping a club

The update test used a local browser profile and the published Pages files. It began on the earlier game with a saved career and a match in progress. The waiting update appeared after Save & Exit. The new build left the slot and match bytes intact. Continue worked offline, play resumed at the saved tick and both versions reached week two with the same 14–4 score, complete slot and no pending match.

## Where to measure next

The first attempt to paint a wet night added a second pass over the turf on the main thread. The first match worker now transfers nine extra buffers once per page, totalling 1,934,528 bytes. Its fallback draws one layer per task. All 27 checks of the resulting patches matched across 60, 80 and 100 m grounds.

One paired run in Chromium Canvas at 844 × 390, 2× pixel density and 4× CPU slowdown forced the same night and rain. The scene build improved, but the total wait was longer.

| Measured during the first fixture | Before moving the paint | With the worker |
|---|---:|---:|
| Synchronous turf paint in scene setup | 221.7 ms | 0 ms |
| Scene build | 912.8 ms | 572.6 ms |
| Longest block | 955 ms | 757 ms |
| Total handoff | 2,652 ms | 2,848 ms |

Both total waits exceed the 1,000 ms target. Both longest blocks exceed 300 ms. This was a [local stress test](https://github.com/ch-leon/nrl-sim/pull/2087).

The separate [hosted performance check](https://github.com/ch-leon/nrl-sim/actions/runs/52433427114/job/162198441382) after the camera changes recorded 599 ms to the match for the web build and 615 ms for the native build in a browser. Both passed the enforced limits. Compressed scripts and styles still triggered the size warning at 1,463 KB against 590 KB. Real phones still need [the device checks](https://github.com/ch-leon/nrl-sim/issues/1412) and [performance checks](https://github.com/ch-leon/nrl-sim/issues/1708).
