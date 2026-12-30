# 4. Give the other seventeen a job

**Freeze a two-on-one.** The outside man has a hand up, the fullback is trying to keep both men in front of him and the inside defender is pointing out the threat. Release the picture. The carrier might still take the tackle.

## First changes · priorities 3 and 4

1. Choose at most one genuinely available runner in open play. He must be on the same side, within a plausible backwards pass, moving with the carrier and clear enough to ask. Keep his feet at running pace. One raised hand is a request.
2. Preserve the two-handed committed call already used at dummy half and the receiving pose on the flight. A decoy, the bloke in the bin or a substitute occupying an old slot must never inherit the gesture.
3. Let one defender signal the overlap while he has time. When the carrier is close, his hands come down to tackle. A defender beaten for position turns his effort into a chase. Use the current direction of attack at either end.
4. Clear the cues on the release, contact, turnover or whistle. Let special movements, fatigue, missed tackles and the ball take priority. Use a short stable pose, with no floating icons.

Start with `pictureContext`, `playerPicture`, the live shape and player facts and the existing chibi motion and frame keys. Keep selection cheap across all 18 players. [#672](https://github.com/ch-leon/nrl-sim/issues/672) already has a committed call. [#1419](https://github.com/ch-leon/nrl-sim/issues/1419) has the ready and tired poses.

## Later

Give a sweeping fullback a glance at the short runner. Let a half point across the ruck before drifting into the pocket on the fifth. Let a decoy run hard through the line, a centre look across at his winger and the winger let him know when he butchered the overlap. Give a retreating defender a distinct effort from a marker holding square. These gestures need room and purpose. A routine midfield carry can stay quiet.

**Done when** the same opening can lead to the pass or the carrier keeping it. Test a covered winger, a receiver ahead of the ball, a player leaving the field, an actual pass intercepted, an overlap closing and a last defender turning. Pause and seek should reproduce the gestures without knowledge of the next tick.

[All 16 plans](README.md) · [First ten changes](README.md#first-ten-changes)

## Implementation · 27 December 2026

[First pass #2005](https://github.com/ch-leon/nrl-sim/issues/2005) uses the ordinary backwards pass window and the players' current availability. The nearest open, moving runner can ask for part of a second. He looks back when the ball is behind his shoulder on screen. A defender inside the threat can point with either arm. When the line has been broken, a defender actually chasing from behind leans into his stride until he gets within tackling range. The running legs keep their ground contacts.

The decision uses the current snapshot. A pass, a scripted play, a tackle, a whistle or a fresh assignment owns its own pose. Reduce Motion and the smaller comparison artwork omit these gestures. The watched view reads retreat eligibility without updating it. [Tests](../../../tests/labs/trial/signals.test.ts) compare a watched and unwatched passage, actual painted players, a seek, a covered lane and both screen directions.

On rules revision 64, try `?artTrial=88#lab?seed=1&tick=129`. Toby Cobbleton asks over his shoulder and Levi Fonoti points across. Watch Cash Leggett chase at tick 268. On seed 5 at tick 130, Wiremu Goalby asks and Taj Quartermaine points across. The marking distance follows the live pass rule. In seed 5, Wade Trylingham stays quiet at 4194 when Nash Fonoti is less than five metres away.
