# 2. Make contact carry weight

**The bloke on the hill should feel it.** A fresh prop meets one defender. The defender's feet stop first, then his hips give ground. A second man arrives lower, the prop has one last drive and the pile goes down. In the reverse contest the defender gets underneath him and the prop's next stride never arrives.

## First change · priority 1

Build on the contact participants and join ticks already in `ContactSnap`. The view knows the approach, hold, result and release. Let the approach decide the grip. Use the visible drive and resistance to move the hips, knees, shoulder and spare arm together. Keep a support foot down and both bodies within reach. Only a named joiner can enter the contact drawing.

| Beat | Runner has momentum | Defence has momentum |
|---|---|---|
| Entry | Short last step, shoulder down, ball protected | Tackler gets low, carrier checks his stride |
| Hold | Knees keep working, first defender dragged, second arrives on his own tick | Brace, hips back, driving leg comes through |
| Finish | Runner works towards his front, hands available | Low wrap trips the legs or a square hit rocks him back |
| Release | Immediate effort to rise | Extra effort to gather the legs underneath him |

The first pass stays inside existing simulation travel and time. Use the shared layout, `trial/hold.ts`, `duo.ts` and `collisions.ts`. Preserve strips, offload release anchors, held-up carries, ankle taps and the transition to [the ruck](03-ruck.md). Never push the ball through a defender to get a bigger hit.

## More contests

Add a shirt grab from behind, a small defender hanging on like a backpack, grass cutters, a turn into touch and the last pair of arms under the ball on the line. A dramatic mismatch should still allow a textbook stop by a smaller player. Only use an actual size or strength input if it exists for both participants. Team position alone is weak evidence. A new drive into touch needs a real touch ruling first.

**Done when** a normal wrap, dominant hit, low stop and multi-man drive read differently. Review the frame before contact, first plant, each arrival, fall and final grip. No sliding support foot, double player, extra ball, teleport or premature restart. Check three-man congestion and a replay opening halfway through a hold. See [#1410](https://github.com/ch-leon/nrl-sim/issues/1410).

[All 16 plans](README.md) · [First ten changes](README.md#first-ten-changes)

## Implementation · 27 December 2026

[First pass #2004](https://github.com/ch-leon/nrl-sim/issues/2004) gives the square wrestle a step for ground actually gained. The near and far knees alternate as the runner drives, then settle as his fight goes. The tackler yields at the shoulders without losing his grip. The side drag, low fall, dominant hit, ankle tap, strip and held-up decision keep their own actions. No new travel, contact chance or injury effect. [Contact checks](../../../tests/labs/trial/hold.test.ts) compare both directions with the same oval and supporting sole.
