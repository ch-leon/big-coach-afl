# 9. Give each player a way of carrying himself

The rookie is still jumping when the veteran half has turned back to halfway. The prop who flattened their centre wants everyone to know. The captain has gone to get the bloke who dropped the previous pass.

## Seven ways to take it · 28 December 2026

[The first pass](https://github.com/ch-leon/nrl-sim/issues/2030) gave teammates two ways to take the same news. [#2059](https://github.com/ch-leon/nrl-sim/issues/2059) brings that to seven, each recognisable across three moments. Watch the shoulders and hands from the hill. Up close, look for the wink, the wince and the set jaw.

| Player | A mate scores | He spills it | He holds one up |
|---|---|---|---|
| Captain | Taps the badge and sweeps a hand in | Hands on hips, frowning | Calls the line across with an open hand |
| Veteran | One finger up and a crooked smile | Puts a hand up, then nods | Points the way out |
| Young gun | Throws both palms up and beams | Grabs his head and winces | Both fists high, mouth wide open |
| Show pony | Cups an ear and roars | Hand to the back of the neck, looking round | Cocks his head and raises the other fist |
| Enforcer | Elbows wide, fists low, lets out a roar | Hunches over clenched fists | Curls both arms and grits his teeth |
| Pest | Claps beside his chin and winks | Palms up, one eyebrow raised | A quick clap high beside his cheek |
| Quiet finisher | Folds his arms with a little smirk | Looks down at his empty hands | Keeps a fist low and sets his jaw |

The 88 px match art picks once per player on each team sheet, including reserves. The named captain gets first call. When the club supplies ages, players aged 30 or over take the veteran’s part and those aged 21 or under get the young gun’s. For everyone else, position and player identity decide. A generated side without a named captain never gets a stand-in badge tap. Nothing goes into a save or changes a roll, result or highlight.

The scorer keeps all eight cheers. A mate still running in keeps running. The existing [save cue](06-defence.md) waits for the credited tackler to let go. A mistake gives way to play, the whistle, an interchange or a [word from the skipper](15-stoppages.md). A spent player gives a nod. A defender already bent over catching his breath stays there. No extra match time. Reduce Motion and the 44 px view keep the simpler pictures.

## Follow the players without names

Use the default Match Lab teams and the 88 px view. Each pair below is a seed and a tick. For example, open `?artTrial=88#lab?seed=13&tick=7423` and look just to the right of the scorer. Dane Addison has both palms up. Taj Quartermaine claps on the other side.

| Follow | A mate scores | Spill | Save |
|---|---|---|---|
| Dane Addison, grey quiff in maroon and gold | 13 / 7423 | 1 / 7982 | 3 / 7894 |
| Dane Fonoti, bald crown in grey | 14 / 5113 | 10 / 3924 | 8 / 4275 |
| Toby Cobbleton, grey No. 7 | 3 / 2924 | 2 / 4536 | 8 / 1727 |

Try seed 2 at ticks 275 and 298, either side of the save. The arms stay down during the hold and the gesture has finished by the second picture. At seed 8, tick 4275, switch Reduce Motion on and off at the same instant. Check the quiet nod from the spent Sonny Tamihana at 8 / 5424.

**Done when** a spectator can recognise at least two contrasting players across three different moments. Check a changed captain, a reserve taking a starter’s slot, a duplicated surname and a final whistle after a mistake. A reserve keeps his own number and gesture. No celebration from the conceding side.

[All 16 plans](README.md) · [First ten changes](README.md#first-ten-changes)

## Remember me? · 29 December 2026

[Decision #2112](https://github.com/ch-leon/nrl-sim/issues/2112) lets two opponents settle a score in the same game. When a winger scores near the man who drove him out, the winger finishes grounding the ball, turns, points and cups an ear. The ball stays tucked. A standing defender faces him before folding his arms. A running defender glances over without breaking stride. A player on the ground finishes his movement.

A confirmed one-on-one win, solo big hit, strip or try-saving tackle can earn the same answer. Both identities must match the current players. A crowd of tacklers, a replacement wearing the shirt, a distant opponent, a man off hurt and a recalled play all miss out. The two must be a stride apart and within eight metres, with room on screen to tell who he means. The scorer's previous try closes the book on earlier losses.

The run-down call marks first contact. Count it only when that same defender completes the tackle alone. If the runner breaks free or scores through the tackle, an earlier real opponent still counts.

Read the match history up to that try when the scorer rises. Fix the direction then so the fullback jogging back to halfway cannot change the celebration halfway through it. Seeking or resuming through the rise gives the same answer. The short Replay try clip ends on the award, before he gets up. A new fixture starts clear. Reduce Motion keeps the original celebration. No saved rivalry, extra stoppage or change to the result.

In the default Match Lab, [Fullbrook flattens Stampton](https://ch-leon.github.io/nrl-sim/?artTrial=88#lab?seed=7&tick=175). [Stampton gets him back](https://ch-leon.github.io/nrl-sim/?artTrial=88#lab?seed=7&tick=588) at the same end. Watch the two after the grounding at tick 600.

[Pair and replay checks](../../../tests/match/view/tryReply.test.ts) · [Scorer poses](../../../tests/labs/trial/tryCheer.test.ts)
