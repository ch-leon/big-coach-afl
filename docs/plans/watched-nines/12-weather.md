# 12. Make weather visible in the footy

Start dry. A prop plants a boot and a couple of flecks come up. Run the same passage on a wet night. Spray kicks sideways from the same plant and the landing leaves a dark smear. The ball is still the clearest object in the picture.

## First useful build

Extend the current ground lighting, atmosphere and impact turf. Tie the material effect to the landing foot, slide or recorded collision. In the wet, give the hooker a quick hand wipe at a break and use a darker patch at the hips of a player who went down. In the dry, keep the dust short and low. Prefer a few cached marks shared by the turf. Leave rain and flags in agreement with the actual conditions.

| Condition | Motion | Surface and player |
|---|---|---|
| Shower | Small boot spray and streak on landing | Dark sleeves, softened grass contrast |
| Heavy rain | Short splash at contact | Worn middle and goal mouths stand out |
| Dry afternoon | Flecks on impact | Bare patches and hands on hips at breaks |
| Wind | Flags and loose fabric follow the same direction | Catcher adjusts only to the recorded ball |
| Cold night | Brief breath on a stationary player | Bench jackets under floodlights |

Wear must follow real play. If a replay cannot reconstruct an old scuff exactly, start with a deterministic pitch by period and leave local persistent scuffs for a later version. Clear fixture effects on the next game. Reduce Motion retains lighting and surface distinctions with no distracting spray.

## First pass · 28 December 2026

A grounded tackle uses the same fall as the pair of players. A fast release brings the hip down sooner. A runner held up over the line gets no landing mark. The camera can come back to the exact tick after a seek and the mark will be there. Nothing accumulates between tackles or fixtures.

On a wet pitch, look for two low fans of spray, a dark skid and grass on the runner's shorts. An idle hooker can wipe his hands on his shorts during a break. A player with the ball or a job to do keeps his hands for that job. Dry boots flick up a few clods instead. Reduce Motion keeps the wet mark and shorts but drops the spray and wipe.

Use the default Match Lab sides on rules revision 64. Start a few ticks early to see the landing. Each pair below has the same players, positions, ball, score and clock in both conditions.

| Look for | Dry | Rain |
|---|---|---|
| Wade Fullbrook coming down between Xavier Stampton and Levi Fonoti | `?artTrial=88#lab?seed=1&tick=155` | `?artTrial=88#lab?seed=1&wx=rain&tick=155` |
| Wiremu Goalby sliding in after his dive | `?artTrial=88#lab?seed=2&tick=422` | `?artTrial=88#lab?seed=2&wx=rain&tick=422` |

On the wet run with seed 1, look for Taj Quartermaine before the first restart at tick 7. See the [renderer checks](../../../tests/labs/trial/weather.test.ts) and [#2032](https://github.com/ch-leon/nrl-sim/issues/2032). Persistent mud after the restart is still open.

## Fixture lighting

Career finals have their own round numbers. Use the finals stage to turn the lights on for those games, including a Round 2 grand final. Older saves continue to use the rounds after the regular season. The pitch, shadows and art prepared before kick-off all use the same fixture lighting ([#2035](https://github.com/ch-leon/nrl-sim/issues/2035)).

## The pitch after half-time · 28 December 2026

At kick-off the mower stripes still show. Under lights in the rain, little pools pick up the white of the lamps. By the second half there are divots either side of halfway and in front of both sets of posts. The soil comes through pale in the dry and dark in the wet. Golden point deepens the same patches.

The [three patches](../../../src/art/match/pitchWear.ts) stay fixed to the ground below the splashes and player shadows. They leave the lines, centre spot, bonus zones and post shadows clear. The picture the officials just drew sets the wear. A replay that starts before half-time shows the opening grass until the second half kicks off. A fresh fixture starts on the opening grass too. Only the brief landing mark follows a particular tackle. There is no scuff history to save.

The weather is still undecided when the ground is painted. The [art worker](../../../src/art/match/artWorker.ts) sends the dry soil, wet soil and reflections with the first fixture. The page keeps those pixels for its [chosen field length](../../../tests/scenes/matchArtAheadField.test.ts). Each fixture uploads only what it needs and releases those textures afterwards. If the worker fails, the page prepares each set in a separate task before building the match scene.

After [Skip](../../../tests/match/view/skipFinalClock.test.ts), the players stand where play was paused. The full-time picture uses the same clock as the scoreboard. A golden-point finish shows the deepest wear when the worker returns that period.

When the breeze gets up, the flags on the hill open out the same way as the corner flags. The pole stays in the same hand when the Lab changes the wind. Reduce Motion holds the cloth open and leaves the ground still. The kick, catch and score all come from the same play as before.

### Viewing checks for [#2069](https://github.com/ch-leon/nrl-sim/issues/2069)

Use the default Match Lab sides on the 60 metre pitch. Keep the camera on halfway, then pan along each try line.

| Start here | Look for |
|---|---|
| `?artTrial=88#lab?seed=4&final=1&tick=155` | Seek to 6200 for the second half, then 8652 for golden point at 18–18. Return to 155 to check the marks have gone. |
| `?artTrial=88#lab?seed=1&wx=rain&tick=3945` | Play at ×4 through tick 3951. The wet scuffs arrive with the second half. |
| `?artTrial=88#lab?seed=1&wx=wind&tick=155` | The cloth flies left. Change the seed to 4 to see it fly right. Switch Reduce Motion on and off. |

For a wet night use a rainy career final. Compare the opening with the second half from the same spot. Look for the broken reflections either side of the white line, even when the camera pauses. Check the ball, ring and shadow as a runner crosses the middle. See the [surface checks](../../../tests/art/match/pitchWear.test.ts) and [period changes](../../../tests/fx/atmosphereMotion.test.ts).

## Separate rules work

[#1613](https://github.com/ch-leon/nrl-sim/issues/1613) tracks the existing look. [#661](https://github.com/ch-leon/nrl-sim/issues/661) deals with wind and handling changes. A kick cannot drift away from its recorded landing point. Prove any proposed change to trajectory, footing, spills or stamina in the existing balance harness and take it through rules review first.

**Done when** a wet and dry version of the same contact are distinguishable without losing the ball, kits, possession ring or shadow. Review a night game at ×4, seek back to the first half and start the next fixture. No accumulating particles or weather left from the previous ground.

[All 16 plans](README.md) · [First ten changes](README.md#first-ten-changes)
