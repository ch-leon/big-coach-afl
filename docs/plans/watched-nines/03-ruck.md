# 3. Show who won the ruck

**The useful clue comes before the hooker touches it.** Watch how fast the carrier gets a knee under him. Glance behind him. Are the markers square or is the line still coming back?

## First change · priority 2

Follow one tackle through to the first receiver. The runner's recovery, the roll off the boot, the hooker's crouch and the markers' stance tell one story. Take the time available from the current phase and deadlines. Do not give a dominant hit a quicker or slower restart just because of its name.

| Moment | Attack gets organised first | Defence gets organised first |
|---|---|---|
| Grip released | Carrier springs over a planted knee | Carrier has to gather himself and push off the turf |
| Ball set | Hooker down early, hands reaching | Markers planted and ready to come up |
| Heel | Foot sweeps once while defenders are still retreating | Hooker waits tight behind the mark |
| Pickup | Ball is in the hooker's hands at the real pickup | Line comes up as the ball clears the ruck |

Use `src/match/view/playerPicture.ts`, the shared contact release and `src/labs/art/trial/ruck.ts`. Test the visible timing against both the short and long cases in the current rules. If the engine gives two tackles the same deadline, show differences in effort and stance within that window. Keep standalone taps, scrum exits and handovers separate. The hooker's **next** movement belongs to the real pass call or dart.

## Later

Add the hooker checking each side, a marker organising the line, a big runner asking for the next carry and a tired tackler struggling to peel away. If we want ruck speed to influence dummy-half choices more strongly, measure possession, metres, retreat and penalties using the balance harness before changing any knob.

**Done when** on a side-on phone view a viewer can pick the quicker recovery. Seek across the release one tick at a time. A single ball moves from turf to boot to the real dummy half, each defender gets out of the way on time and no imported picture needs a guessed result. Recheck [#1411](https://github.com/ch-leon/nrl-sim/issues/1411) with the current main revision before reusing its historic tick numbers.

[All 16 plans](README.md) · [First ten changes](README.md#first-ten-changes)

## Implementation · 27 December 2026

[First pass #2004](https://github.com/ch-leon/nrl-sim/issues/2004) uses the existing quick and slow designations. The shared fall keeps the same landing and last frame. The knee comes underneath earlier on a quick ruck and later on a slow one. At full detail a settled dummy half crouches before the heel, the markers spread their hands and the pickup accelerates or waits inside its existing window. The hooker can be a stand-in. Use the actual cover and marker assignments. The markers and hooker can also set for an ordinary tackled restart. A handover or standalone play-the-ball keeps its own poses.

The snapshot exposes these temporary facts only to the picture. The pose key separates pace and role. Reduced motion omits the new hand and stance variations. [Ruck tests](../../../tests/labs/trial/ruckContest.test.ts) check the support boot, ball, deadline, legal participants and a replay from a single snapshot.
