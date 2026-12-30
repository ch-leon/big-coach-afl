# 14. Show what the coach put into the side

You spent two training weeks pairing a veteran with a young forward. In traffic the youngster frees his arm and pops the ball back inside. Show who taught him, who took the pass and what actually came of it. Give the same honesty to a call that went wrong.

## First change · priority 10

Build on the existing set-play results, special records, training lessons and first-use evidence. Use the player ID, side and fixture that took the field. Tell the viewer one useful fact at the point of play or in the recap. If the current line already tells the story, improve that line. Keep the ball clear of another panel.

| Proven fact | Picture or line | Withhold when |
|---|---|---|
| A called move actually runs | Name the move, the runner and the recorded result | The move was only queued or a different one ran |
| A lesson turns up in play | Put the pupil, skill and teacher together with that offload, kick, break or team tackle | A player has the trait but no matching lesson and action |
| A call comes to nothing | Describe the stop, lost ball or other recorded ending | The whistle recalled the incident or there is no outcome |
| A substitute makes an impact | Point out the incoming player's first credited effort | Only the shirt number matches |

Use `systems/miniMissions/evidence.ts`, `league/whatWon.ts`, `view/commentary.ts` and the match report. [#1891](https://github.com/ch-leon/nrl-sim/pull/1891) and [#1893](https://github.com/ch-leon/nrl-sim/pull/1893) already explain called plays. [#1359](https://github.com/ch-leon/nrl-sim/issues/1359) gives a teacher and pupil. Keep those records authoritative.

## Next

Show a trained speedster's chase or a stronger prop's drive using actual pace and contact. A training focus can award XP in the future. It does not prove that today's runner gained speed. For drill-specific credit, first establish whether a confirmed drill gain, its date and player identity survive a save. A stat comparison needs genuine values from both dates. Let Expansive and Tight read through the depth and width of real support. Never change ratings for the sake of a story.

**Done when** a coach can find an actual training moment, a successful call and a failed one. Test a rival, duplicate surnames, a changed lineup, a recalled play, no lesson, a skipped fixture and a mid-match restore. No made-up credit or repeated award.

[All 16 plans](README.md) · [First ten changes](README.md#first-ten-changes)

## 27 December 2026 · first change implemented for [#2009](https://github.com/ch-leon/nrl-sim/issues/2009)

On a short phone, try the Larger text setting with a long surname. Every call, verdict and team score must be readable by scrolling, with Back to Club in reach. The round label must wrap inside the report column. Leave the full-time card alone.

Open Match Report after making a call. **Your calls** picks one that paid off and one that fell short, when both exist. Show them in match order. Prefer a named move and a player we can identify to a routine restart. A shift that earned four metres can still fall short. Keep the call judge's actual verdict, even in a win. An existing special or set-play card can carry the time of the coach's call when it describes that same outcome.

The judge can settle a hit-up several ticks after the tackle animation starts. At the start of that ruck look up the carrier's ID on the frozen side, including the bench. A surname, shirt number and last line of commentary cannot identify him. Omit the name if the evidence ends at team level. A whistle can wipe a passage after the judgement. Drop that passage. The report reads the same channel on watch, skip and resume. No new entry goes in the save or the official result.

The mentoring line still needs an accepted first use. A successful Offload call means he got the pass away. Only a confirmed catch by the intended teammate can earn the **Offload King** lesson. Read the receiver on his own sheet and the beaten defender on the other one. A later lineup cannot rewrite the match. If those sheets are unavailable, keep the saved lesson without a second name.

If both lines describe a single offload, join them on the lesson. The side, pupil, receiver and arrival tick of the particular pass must all match. Two passes in the same minute, or even the same second, can be different plays. See the career reload, timing and namesake checks in `miniMissionMentoring.test.ts` and `callMoments.test.ts`.

## 29 December 2026 · career landmarks implemented for [#2109](https://github.com/ch-leon/nrl-sim/issues/2109)

In a watched League, Open Cup or Champions Series match, use the coach’s team sheet, the kit worn on the day and the player’s portrait. Put the skipper’s **100th game** beside the score at the opening kick-off. Let the scorer’s face and **First career try** share the normal try banner, including the bonus, play credit or conversion. Match Report keeps each occasion once, even after Skip. Restoring a saved match catches up silently. Replay, the clock and [Caller C](../../specs/caller-c-commentary.md) keep their own timing.

Take the totals before the game. Only a starter with 99 recorded games earns a hundredth. A starter or replacement with zero recorded tries can earn a first. Follow the credited ID on the frozen side, accepting an old name-only score only if it identifies a single player. Leave out missing or contradictory totals, uncertain identities and the demo’s scripted history. No new save data.

A starter who reaches the compulsory retirement age next season gets **Thanks for the footy** at full time after a played result settles in the final calendar week. Younger players can still go round again. Once the next season is signed, reopen the old Season Review from History. Its retirement notice can show a face when the name, age, year and last spell identify a single archived player. Show the veteran’s career game count only when the tally holds up. Keep the original text for an uncertain identity.

Check the Regular and Finals fixtures in `tests/ui/careerMoments.test.ts`, then the bonus try, conversion, replay, resume and Skip cases in `tests/ui/screens/matchOverlayWrites.test.ts`. On a short phone with Larger text and commentary off, check the name and score stay clear of each other and Back to Club remains in reach.
