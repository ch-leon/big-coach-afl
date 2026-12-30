# 16. Keep the ridiculous stuff rare

A prop puts a bloke on his backside. For once his headgear spins round. The game keeps moving. By the time someone asks if that really happened, the hooker has already picked it up.

## The first variation · 28 December 2026

Watch a towering kick come down. Most catches look ordinary. If the receiver was already due a pair of wings, once in a while you’ll see two little jets under his boots instead. They move with the soles and die away as he lands. They never help him win the ball.

[The first pass](https://github.com/ch-leon/nrl-sim/issues/2034) uses the same high-ball picture, jumper, timing and chance. The variation comes from his identity and the kick’s arrival tick. Keep the wings in golden point and when seven points or fewer separate the teams in the second half. A bonus try and the kick can still draw the sides level. The new picture adds no sound, pause or camera change. Reduce Motion keeps the catch without either effect.

On revision 64 with the default sides, try `?artTrial=88#lab?seed=1&tick=2127` for Wade Fullbrook. Then try seed 4 at tick 1102 for his wings, or seed 6 at 8198 for Sonny Tamihana facing the other way. Start a second early and watch at ×1 or ×2.

We compared every tick of seven complete fixtures before and after the change. Across 61,998 ticks on seeds 1–6 and 26, [the shared selector](../../../src/labs/art/trial/highlights.ts) picked the same 16 moments. Nine were high balls. Six kept the wings and three got the boots. The contest at seed 3, tick 8181 counts once even though the receiver changed as the kick came down. [Separate step and fend reactions](../../../src/labs/art/trial/miss.ts) sit outside that count. Seed 26 finished without a gag from either group.

## The boots keep going · 28 December 2026

Hunter Faleolo runs through Cruz Goalby. Cruz lands on his back. Both boots take off across the paddock without him. Five quick steps and they spring back onto his socks just as he sits up.

**Decision adopted in [#2071](https://github.com/ch-leon/nrl-sim/issues/2071).** Three of the shoulder bumps in the seven games above already sent both boots flying. For roughly a third of those first-half pictures, let the boots have a crack at the tackle themselves. Use the defender, his side and the tick of the bump to pick the ending. The direction comes from the original carry, even if the ball has since gone through two more sets of hands. Leave the second half and golden point alone.

The [missed-tackle picture](../../../src/labs/art/trial/looseBoots.ts) uses the defender’s actual boots, socks and fall. The receiver’s wings now pivot at the shoulders and drop four small feathers as they fold. His rockets turn with the studs, throwing a warm streak across the grass on take-off and a second puff on landing. All three follow playback time. A seek needs no particle history. Reduce Motion and the 44 px players skip these extras.

Use the default sides and clear weather in Match Lab on revision 64. Hide the controls, mute it and watch at ×1 and ×2. Start at the earlier tick so you can follow the runner.

| Seed | Start | Look at | What to watch |
|---|---:|---:|---|
| 2 | 170 | 193 | Goalby on his back. The boots keep chasing to the left. |
| 18 | 3254 | 3277 | Nash Fonoti loses his boots running the other way. |
| 11 | 1349 | 1372 | Deakin Stampton comes from behind. His boots follow Dane Fonoti. |
| 4 | 3259 | 3282 | Toby Cobbleton gets the original two spinning boots. |
| 5 | 5924 | 5947 | A close second half keeps the earlier version. |
| 1 | 2174 | 2197 | An ordinary broken tackle. Both boots stay on. |

Try seed 4 from 1094 to see the wings settle and seed 2 from 6774 to see both jets by the corner flag. Rewind to the same catch with Reduce Motion on. The ball, its owner and the referee’s decision should match.

## Choosing another variation

Watch a handful of full games and note the first rare animation that starts feeling familiar. Add one alternative to that event's existing pool. Keep its trigger frequency, duration and cooldown. Choose the variation deterministically from the same player and moment. Leave the normal move fully legible underneath. Reuse the existing rare highlight paths in `src/labs/art/trial/highlights.ts` and [#1623](https://github.com/ch-leon/nrl-sim/issues/1623).

| Real event | Existing or proposed gag | Readability guard |
|---|---|---|
| Dominant hit | Lightning | Keep the point of contact visible |
| Broken shoulder tackle | Two spinning boots or a pair still running | Let the carrier go through and bring both boots back as the defender sits up |
| Sold dummy | Defender hugs the training bag | Keep the real opposing player and ball recognisable |
| Exceptional catch | Folding wings or two tiny jets | Let the receiver and the ball stay clear |
| Fend | Headgear turns backwards | Only when the defender wears it |
| Powerful carry | Three little steam puffs | Behind the runner, away from the ball |
| Huge touch-finder | Tiny rocket tail | Clear before the deciding bounce |
| Exhausted runaway | Scorer lies down for a breather | Only after the real grounding |
| Ankle tap | Defender finds himself holding a sock | A save and a miss get different endings |

## Keep the tone

Let the humour come from the situation. Protect injuries, serious stoppages, the result of a tight final, crowd safety and the actual officials' signals. No fake penalty flags or second ball. A joke in the commentary can carry the moment alone. Skip new flashes, shakes and moving trails with Reduce Motion. Keep the club voice within the [tone guide](../../hub/tone.md).

**Done when** the same rare event still occurs at the same ticks across the reference fixtures, the variant is recognisable on replay from either end and the ordinary version remains common. Check the previous and new distribution with the same fixtures, including fixtures with no gag at all. Test ×1, ×2, sound off and reduced motion.

[All 16 plans](README.md) · [First ten changes](README.md#first-ten-changes)
