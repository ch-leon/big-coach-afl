# 10. Wake up the bench, the hill and the officials

Watch the people nearest the corner. The front row starts standing as the winger gets clear. A couple of reserves lean out for a look. If the fullback gets him, the roar comes from the other end.

## First change · priority 9

Share the [clean-break cue](08-direction.md) between the match picture, existing spectator poses and the bench. Stage a small movement ahead of the runner. Use position, side and stable seat variation. Some people keep their seats. Only available reserves can get up. A player leaving the field, an empty seat or a sin-binned player should keep the right picture. The result belongs to the actual decision and can go either way.

Use the crowd update in `MatchScene`, the existing fan atlas in `art/match/crowd.ts` and the reserve and official pictures. Reuse textures and the crowd's existing update frequency. Avoid one new animation loop per spectator. Switching Reduce Motion clears any moving swell immediately. Recheck [#1617](https://github.com/ch-leon/nrl-sim/issues/1617), [#1430](https://github.com/ch-leon/nrl-sim/issues/1430) and [#1708](https://github.com/ch-leon/nrl-sim/issues/1708).

## Follow the footy

| Play | Near the bench | In the crowd and on the line |
|---|---|---|
| Routine carry | Coach nods, most stay seated | Scattered claps |
| Big hit | Two reserves recoil | Front row flinches |
| Bomb | Heads tip up | Chasers and touch judge keep running |
| Dropped sitter | Hands on head | Groan rolls through the attacking end |
| Away winner | Travelling bench erupts | Small pocket of away colours jumps up, home end slumps |
| Close call in touch | Both benches look at the flag | Judge signals only on a real ruling |

Cast a few regulars at home fixtures. The bloke with the pie, a kid in the fullback's jumper, the fan with a misspelt sign, the folding chair and the visiting fan among the locals can recur by club and seat. Save mascot antics and the dog for stoppages. Keep the referee moving with advantage, release and touch decisions.

**Done when** a break that gets stopped and one that goes the distance have the same anticipation and different payoffs. Check a sparse hill and a packed grandstand, a bench after interchanges, both sidelines, night rain, a seek and reduced motion. The footy remains the easiest thing to follow.

[All 16 plans](README.md) · [First ten changes](README.md#first-ten-changes)

## Implementation · 27 December 2026

[First pass #2007](https://github.com/ch-leon/nrl-sim/issues/2007) brings up a band in the first two rows beside the run and around the corner. Heads go up first. Some supporters stand, some stay put and no hands go up in celebration on the strength of the break. The same crowd tick and fan pictures cover a full stand and a thin hill.

On the bench, up to three attacking reserves and one anxious opponent lean forward. One attacking reserve can push off the seat on a longer run. [The boots stay planted](../../../tests/labs/trial/seated.test.ts). The picture uses the current occupants after interchanges, leaves a space for a jogger and keeps the bin separate. Each side keeps its existing canvas. Fast playback and Reduce Motion omit both reactions. A save or a score still gets the existing response.

Watch the bench during a clean break in a career match. Players who came off injured stay seated, even on replay. In the [automated check](../../../tests/match/view/chase.test.ts) at seed 80, tick 8950, the first two home reserves sit out Ryder Thornwell’s break while the third rises and the fourth leans forward.
