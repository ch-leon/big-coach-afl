# 5. Give the grounding as much character as the celebration

A winger has room for one boot before the touchline. He launches over the corner, swings his legs clear, gets the footy down and slides. The camera waits for the grounding before it looks for his face.

## First change · priority 6

Classify a confirmed try from the real scorer and the place he grounded it. At the corner, stretch the ball out and trail the legs to the safe side. In space nearer the posts, show a more composed finish with the ball close. Keep the existing dive elsewhere. Work from the same take-off, landing and rise anchors in `trial/finish.ts` and `tryDive.ts`. Hold the existing close-up for the gun show, bow, jet ski or ear cup. Use no extra game time.

Run the corner check at both flags and in both directions. Sort a foreground flag or judge behind the grounding only while needed. The single oval must meet the turf with the scoring hand. Check that a held-up attacker, a loose in-goal grubber and a desperate tackle short of the line get none of this treatment. See [#1424](https://github.com/ch-leon/nrl-sim/issues/1424) and [#1568](https://github.com/ch-leon/nrl-sim/issues/1568).

## Signature Nines sequence

Seven down, siren gone. The winger crosses out wide, keeps running in-goal, checks the chase and arcs towards the bonus zone. Stay wide enough to see the posts and the last defender. The scoreboard waits for the award. Five points and a successful two-point drop kick can level the match. If cover closes, show the four-point grounding where the engine puts it. Never announce a bonus on the crossing alone.

Follow with the prop crashing over, a dummy-half sneak, a sliding kick regather, a one-handed stretch and the casual walk-in. Use recent verified carry, kick and contest facts. A new grounding rule or contested finish with a different result belongs in the engine.

**Done when** a spectator can tell a corner finish from one under the posts before the celebration, the points agree with the sim and replay returns the same finish. Review an ordinary try as well as a bonus try and a save.

[All 16 plans](README.md) · [First ten changes](README.md#first-ten-changes)

## Implementation · 27 December 2026

[First pass #2006](https://github.com/ch-leon/nrl-sim/issues/2006) gives a winger within six metres of either flag a reach with the outside boot kicked high. This distance is an art choice. For a grounding in the bonus zone the scorer folds onto a knee, close to the ball. That check shares the actual width of the posts with the game. A try elsewhere keeps the long dive. The sim still decides every point.

Both new finishes start on the existing stride, reach turf on tick eight after the award and join the usual rise on tick seventeen. Reduce Motion keeps the compact grounding. [Tests](../../../tests/labs/trial/finish.test.ts) check both ends, both sidelines, mirrored screens, ball and grip positions, edge pixels, the bonus boundary and the return to the celebration.

On rules revision 64, use `?artTrial=88#lab?seed=2&tick=2102` for Nate Hetaraka at the near flag and tick 5389 for Wade Trylingham at the far one. Watch each for another seventeen ticks. For the finish at the posts, switch to seed 1 at tick 5787. Seed 2 at tick 275 shows a runner held up instead.
