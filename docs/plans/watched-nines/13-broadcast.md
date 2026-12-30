# 13. Give the coach a better seat

On a small landscape phone the viewer should know four things at a glance. Who has it, which tackle is it, how long is left and what would a score mean? Coaching actions still need to be within reach.

## First useful build

Start with the [chase shot](08-direction.md) and [defensive replay choices](06-defence.md). The current match already has camera changes, skippable try close-ups, key moments and an eight-second replay window. Compare the space they use at the narrowest supported layout before introducing another setting.

Prototype a collapsible broadcast view. Keep both team colours and names, score, clock, possession, tackle count, a mute control and a clearly labelled Coach button. Retain a single short line when the call adds information. Restore the tray for an actual decision and return to the previous view afterwards. Keep touch targets, keyboard focus, large type and safe areas usable. Never hide the way back, pause state or a decision behind a camera effect.

## Replay desk

Start with pause and slower playback over the existing snapshots. Then add a scrubber with the original release, tackle and grounding ticks. Let the viewer choose a closer view, hide labels and exit to exactly the held live picture. Test a replay during a pending call, an interrupted worker, a seek into contact, a resumed fixture and full time. Replaying cannot advance the clock, play commentary twice, change an award or dismiss a decision.

| Full-time slot | Selection evidence |
|---|---|
| Play of the match | Score and clock impact, standout execution and resulting possession |
| Save | Tries denied and last-tackle defence can win without a score |
| Hit | An actual dominant collision or forced error |
| Magic | An exceptional assist, step, regather, milestone or successful called play |

Group events from the same passage. Prefer one strong clip over four labels for the same try. Leave a slot empty if nothing qualifies. Start with one match, then decide memory, storage, version and deletion policy before offering career highlights. Keep camera presets optional until the ordinary framing works.

**Done when** a phone viewer can move from live play to replay and back, make a coaching decision and reach full time without missing a live tick. Watch, skip and resume agree on the result. The current rollout only tackles the chase and expanded highlights.

[All 16 plans](README.md) · [First ten changes](README.md#first-ten-changes)

## 27 December 2026 · first replay choices implemented for [#2008](https://github.com/ch-leon/nrl-sim/issues/2008)

Hold the [defensive replay](06-defence.md) until play breaks. End the eight-second clip at most six seconds beyond the win so even a long return leaves room to see how he got there. Early in the match, only use the ticks available. Skip, seek and restore cannot bank the offer. Keep the live clock, score and decisions where the coach left them. A collapsible view and a full-time desk remain open.

## 29 December 2026 · Play of the match implemented for [#2108](https://github.com/ch-leon/nrl-sim/issues/2108)

Tap **Highlights** on the result of a watched Nines match. The first replay is the play of the match. A try for the lead, a golden point winner or a save with the game on the line can take it. At nil-all, watch for a hold on the last. Both clubs are in the running. Player of the Match remains a separate award.

Pick up to one score, save, big hit and bit of magic. A successful step, a contested tap-back or a 40/20 can take the last spot. Drop recalled plays and avoid repeating a passage, even if it earns two mentions. Leave out empty spots and hide Highlights when there is nothing to show.

Keep just the ticks and details needed to recognise each play. Resume rebuilds those details quietly. On request, use the fixture’s original teams, seed, calls and conditions to replay one window at a time. Check the action and player before showing it. **Back to result** works during loading and playback. The same result, report and way back to the club stay available. Skip and old reports have no package. Nothing goes in the save. Editing, scrubbing, sharing and additional camera modes remain outside this change.
