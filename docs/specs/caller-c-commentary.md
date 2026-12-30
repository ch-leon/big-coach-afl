# Big Coach · Caller C remembers your players

[Roadmap](../hub/roadmap.md#designs-and-ideas) · [Implementation plan](../superpowers/plans/2026-12-24-caller-c.md) · [Existing voice experiment](voice-commentary-spike.md)

## Ordinary dev visits

**27 December 2026 · Approved [#1984](https://github.com/ch-leon/nrl-sim/issues/1984).** Leon chose “For everyone who opens the normal dev site”. This replaces the invitation requirement below for dev. The original 56 game cuts and the additions below are public on dev only. Audition files, previews, credentials and raw takes stay private. Production clearance and a physical iPhone match are outstanding.

Open [dev](https://nrl-sim-dev.pages.dev/) and play the semi at 1×. No prompt or extra tab is required. The opening finals can use recorded surnames. Player career milestones remain limited to eligible Australian League Career matches.

**27 December 2026 · Approved [#1995](https://github.com/ch-leon/nrl-sim/issues/1995).** Leon chose **Match commentary**, on by default. Use that name in title and in-game Settings. Respect master sound and saved voice preferences. Earlier builds stored no value for Off, so those devices start with the default. Off and Reset all now persist the opt-out. The normal caller alone never marks a developer session or changes analytics consent.

**27 December 2026 · Approved [#1998](https://github.com/ch-leon/nrl-sim/issues/1998).** Leon asked to remove the AI voice note from Settings. The hint only explains when changes take effect. Compact layouts hide it like the other hints. The [audio credits](../audio-credits.md#caller-c) document the recordings.

See [deployment](../deployment.md#dev-commentary) for staging and rollback. Keep the authenticated player for private comparisons.

## Situational banter

**29 December 2026 · Approved [#2128](https://github.com/ch-leon/nrl-sim/issues/2128).** Leon raised the shared limit to three jokes per half. This replaces the original one-joke rule. Keep at least 20 real seconds between audible joke starts, including at 2× and across speed changes. All existing categories count, including the second-half shelf opener. Do not repeat a joke in the match or force a joke to fill a quota.

The match picture reserves up to three opportunities per half, at least 20 seconds of simulation apart. A silent seek rebuilds those reservations. A cold clip, interruption or a busy caller may mean fewer jokes play. The audio clock checks the real gap as well. Leave close finishes and extra time serious. At 4× and above skip the banter.

The dev and invited games use two readings for each situation. The following thresholds are trial settings.

- **Knock-ons.** Wait for a second or later knock-on scrum conceded by the same side in a half. The feed belongs to the opponents. Ignore loose balls, forward passes and unresolved advantage.
- **Runaway lead.** The leading team converts to go at least 24 points clear. Do not call a win early or celebrate a consolation goal.
- **Missed sitter.** The conversion decision confirms a miss from within six metres either side of the centre line through the posts. Ignore penalty attempts and kicks still in flight.
- **Discipline.** The third consecutive penalty conceded by the same side in a half. An opposing penalty breaks the run. Stay quiet for a bin, injury, scuffle or coach prompt.

Finish the ordinary decision or kick result before the remark. Skip the extra if the original call is cancelled, unavailable or interrupted. A score, ruling, break or last tackle can cut the remark short. Never add a timer to play missed jokes later.

Choose one whistle and one conversion option per fixture using the seed. Rotate their loading order with contact, cover and step, after names, regular calls and the existing conversion alternative. Not all will fit. Keep the 500,000-byte match transfer cap, 12 MB decoded or reserved and two jobs. The eight cuts add 93,233 bytes, bringing dev to 180 clips and 1,631,117 bytes. Keep the 56-cut invitation and leave production and precache unchanged.

## Contact and pressure

**29 December 2026 · Dev trial [#2102](https://github.com/ch-leon/nrl-sim/issues/2102).** Leon asked for more general calls and cheeky banter. The normal dev game and invited game use the same 21 new readings at 1× and 2×. Keep **Match commentary** on by default.

- Call a big hit on the confirmed outcome. Give cover defence and tackle-count calls priority.
- Wait until the intended teammate holds the ball on the arrival tick. Skip an intercepted, dropped or recalled offload. Leave room for a named break when three or fewer defenders are clearly ahead. A break or the last tackle can interrupt the new calls.
- Call pressure at the start of a live attacking ruck strictly inside ten metres, accounting for the change of ends. Keep the second and last tackle calls. Never assume a score or a change of possession.
- Pick one of four straight readings per situation for the fixture. Give one situation a chance at one of its three jokes. Share the [half allowance](#situational-banter), including on a silent seek. Keep tight finishes and extra time free of jokes. Use the straight line if the joke is missing. Drop stale calls.
- The session adds 193,171 bytes to the dev library, now 172 clips and 1,537,884 bytes. Keep names and rulings first, then regular calls and the conversion alternative. Rotate priority among contact, cover and step before the six optional general calls. Some options will miss out on larger sheets. Keep the 500,000-byte match cap, 12 MB decoded or reserved and two simultaneous loads. The 56-cut invitation, production and offline precache stay unchanged.

## Match banter

**28 December 2026 · Approved for dev [#2025](https://github.com/ch-leon/nrl-sim/issues/2025).** Leon chose cover defence, footwork and coaching decisions for the next session. Twelve new voice-only reactions join ordinary dev and invited live matches. The fixture seed picks one option per group.

- **Cover defence.** Reward a try-saver or ankle tap. A run-down starts a contest. Wait for a tackle or big hit from that same contact before praising it. The runner might still get away.
- **Footwork.** Use a confirmed step with more than three defenders over three metres ahead. Leave the last defenders to the break call. Keep the straight step when the joke is ineligible, already spent or unavailable, subject to normal spacing. Drop a cold cover line.
- **Coach.** Rotate four new lines with the existing one in its single slot. Use the commentator’s credit for our set play producing a clean break or try. A half-break, an opponent’s move or just tapping a tactic earns nothing. Keep the existing lead, milestone and player priorities. A straight scrum comparison does not disable coach credit. A live play completed at the siren still qualifies under the original coach rules, subject to the tight finish and interruption checks. If the chosen coach recording fails, call the break or try normally. Loading a second coaching line would take space from other events.
- At 1× and 2×, share the [three-joke limit](#situational-banter) across these moments, conversions, scrums and the half-time shelf line. Each category gets one opportunity per match. A silent seek consumes the same opportunities. Never queue a missed reading. Keep the four-second routine gap, interruption rules and quiet finish in a close game.
- The new cuts add 144,461 bytes on the server, bringing dev to 151 clips and 1,344,713 bytes. Load the cover and step options after the conversion choice, ahead of six rotating general calls. Fewer optional calls may fit. Keep the 500,000-byte transfer cap per match, two concurrent loads and 12 MB decoded or reserved. Leave the 56-cut invitation, production assets and offline precache unchanged.
- Listen across several fixtures on a physical iPhone. Check whether the payoff makes sense, whether name calls still land and whether the jokes are too scarce or repetitive. Production clearance remains open.

## Conversion banter

**28 December 2026 · Dev playtest [#2022](https://github.com/ch-leon/nrl-sim/issues/2022).** Leon asked for cheeky banter after the general calls. This new session covers the result of a conversion. Try it on normal dev or in the invited live game. The private listening reel stays unchanged.

- Pick one of nine readings with the match seed. Five start with a successful kick and four with a miss. Only offer it for the matching confirmed conversion at 1× or 2×. Use one result call with a punchline in place of the straight reading. No extra captions or player names.
- Use the first eligible opportunity, at most once per fixture. Share the [half allowance](#situational-banter) with the scrum, coach and shelf lines. Follow the ordinary timing limits. Skip jokes at the siren, in golden point, during interruptions and with six or fewer points in it in the last four minutes. Rebuild decisions silently on catch-up. A skipped or interrupted opportunity never queues a joke.
- The cache tries one extra clip after names, rulings and all eight regular events, before the six rotating options. If space is tight, fewer optional calls fit. Keep a straight result if the selected joke is unavailable and that result is ready. The [same match budget](#general-play) applies. The nine files added 122,731 bytes on dev, bringing the library to 139 files and 1,200,252 bytes before match banter.
- Test the spacing and the balance of straight and cheeky calls across multiple fixtures on a phone. Production clearance is still open.

## General play

**28 December 2026 · Dev playtest [#2018](https://github.com/ch-leon/nrl-sim/issues/2018).** Leon asked for general commentary next. The new session adds 40 voice-only cuts across 34 events for the opening finals and eligible Australian League Career matches. Use the same live game for normal dev visits and the older invitation.

- At 1× and 2× use the actual event and outcome. A chip and a regather are separate opportunities. A defence that stays square gets a different call from one that buys the dummy. Only a successful kick earns points. No name is required.
- Leave routine kick-off catches quiet. For steps and fends, leave space for a break unless at least four active defenders are more than three metres ahead. Keep four seconds between ordinary starts, eight between breaks and forty before repeating an ordinary line. Six again and a scrum won against the feed explain possession immediately. Tries take priority. No backlog after a pause, interruption or silent seek.
- Choose one reading each for a catch, dummy-half run, step, fend, conversion made or missed, six again and a scrum steal. Draw six other events without replacement using the fixture seed. No gameplay random numbers are consumed. Load up to 14 cuts after existing calls and names, subject to the same 500,000 byte request budget, two concurrent loads and 12 MB decoded or reserved per engine.
- This session brought the hosted library to 130 cuts and 1,077,521 bytes before conversion banter. Decode game speech at its native 32 kHz on higher-rate devices that support a separate decoder. Fall back to budgeting at the live rate when unavailable. Effects and music stay on the live context. The older invitation still carries its original 56 files separately.
- Verify in mobile WebKit and listen on iPhone for timing, especially a named break just after a step. Clearance for production remains open.

## Redcliffe finals

**27 December 2026 · Dev playtest [#2001](https://github.com/ch-leon/nrl-sim/issues/2001).** Leon set the blocked general session aside and asked to move ahead with new material. This separate finals session uses the selected voice. No new captions. The former anonymous finals restriction below is superseded on normal dev.

- Offer one introduction on the first kick-off. For the home semi against Toowoomba, alternate by match seed between Reaper Park and the fixture. In the grand final use the actual Southport or Wolves pairing, or the Reapers’ pursuit of three straight. The demo establishes two titles. Never infer a player milestone or previous club from that backstory.
- At the second-half kick-off, offer the shelf joke only if Redcliffe are ahead outside the close finish restriction. It uses the second-half joke slot. Consume kick-offs during silent catch-up. No repeat after points, in golden point or during Skip. Ordinary speeds, interruptions, mute and missed-load rules apply.
- On dev, match a rostered player’s last word against 26 new recorded surnames on both team sheets. Only the fixed audio keys can be loaded. The 26 surnames match 292 entries in the opening catalogue before line-up and ambiguity checks. A chosen nickname or None wins. Drop a shared name across starters and both benches. Use a unique name on eligible breaks and tries, and in ordinary careers on verified milestones. The three original full-name aliases and the Rename list stay as before.
- Before the general play session, the 90 game files totalled 789,627 bytes. A normal match schedules at most 500,000 encoded bytes. Load the selected introduction first. Prioritise existing nickname choices and rulings over extra surname files. Never wait for a missing file. Keep the two-load and 12 MB decoded/reserved limits. The older invitation still transfers its original pack separately, so that visit can exceed 500 kB.

## Kick or run

**27 December 2026 · Approved [#1991](https://github.com/ch-leon/nrl-sim/issues/1991).** Leon chose voice only and two unused takes from the original Caller C session. No added captions. The new recording session was blocked. New spoken jokes and additional events remain open.

At 1× and 2×, offer “He shapes to kick” on the actual open-play wind-up before contact. Ignore restarts, drop-outs and goal attempts. Offer “Oh, they’re running it!” only when the side has the ball and commits to running on the last. Consume the opportunity once per play, including during a silent seek. Keep the existing four-second gap, forty seconds before the same phrase, and immediate priority for scores and rulings.

The original invitation transfers its 56 clips (498,031 bytes) before the match. The two kick and run additions total 18,950 bytes. The [finals session](#redcliffe-finals) extends the dev library separately.

## Opening finals for invited testers

**27 December 2026 · Private test for [#1912](https://github.com/ch-leon/nrl-sim/issues/1912).** Leon wants more testers to hear Caller C. A fresh dev visit starts at Grand Final Week, outside the original League Career pilot. Use a separate invitation for the group. The later decision above changes ordinary dev visits. Other voice settings and production stay unchanged.

- Run `node scripts/build-caller-trial.mjs --testers` with the same private folder as below. The generated `e2e-output/caller-testers.html` contains the verified game pack. Only serve it behind tester authentication, separately from access to the listening library. Never include the invitation, generated file or access key in Git or CI artifacts.
- Open Big Coach from the invitation. The optional sound check uses “One to beat!” from the verified pack. Play with Caller C stops the sample. Watch at 1×. Reopen the invitation after a refresh.
- Match eligibility still checks the active league, calendar, coached side and both sheets. Only the finals save's current semi and earned final get the new calls. The Reapers have an authored past. Use the picture and referee decisions, including the usual joke limits. The original private trial left out names and history. See [Redcliffe finals](#redcliffe-finals) for the current dev rules. Personal commentary continues in eligible League Career rounds and finals.
- Verify with and without the voice on the same seed. Compare scores, week, club cash and random state after Skip and Back to Club. Live iPhone testing and public distribution clearance remain open.

## Full matches on dev

**27 December 2026 · Approved private trial.** Leon asked about hearing Caller C on the dev site and approved proceeding after the distinction between the dev voices and private recordings was explained. [#1912](https://github.com/ch-leon/nrl-sim/issues/1912) stays open for live iPhone sound, smooth play, navigation and distribution clearance.

1. Finish any match and close other dev tabs. Use the private listening page to open dev in Safari. Apply any pending game update first.
2. Tap **Play with Caller C**. Continue an Australian League Career on dev. Your existing dev saves and normal autosaves apply. For a named call pick a unique spoken nickname under Player → Rename.
3. Check sound and watch at 1×. Listen for a possession change or try. Repeat Play Week, Skip and Back to Club, including a second match. Compare with Off under Settings → Developer settings → Experiments.
4. Reopen the private link after refreshing. A plain dev visit keeps the saved commentary preference. A missing or outdated recording pack offers a way to continue without it.

The authenticated listening page opens a fresh dev tab. Each side checks the other window and exact origin. Only the audio bytes cross to dev. The receiving tab verifies the manifest sizes and digests before enabling the voice. It holds the 498,031 encoded bytes in memory, copies selected clips for decoding and keeps the existing two-load and 12 MB decoded limits. No recording, listening key or trial mode goes into dev storage. Player nickname choices still save normally.

For a private update, run `node scripts/build-caller-trial.mjs` with `CALLER_C_DIR` set to the private pack. Serve the generated `e2e-output/caller-trial.html` only through the existing authenticated listening site. Never publish this file in Pages, the service worker, source control or CI artifacts. Production and other builds do not launch this trial.

## Original pilot

**Next proposal** — [Career stories](caller-c-career-stories.md) builds on the three pilot milestones after the full-match phone checks.

**Edited names · 25 December** — With Caller C enabled in a private build, use the [nickname picker](caller-c-career-stories.md#spoken-nicknames-in-the-player-editor) to select and preview a spoken name. Automatic keeps the original unnamed fallback for unrecognised names.

**24 December 2026 · Reusable names selected by Leon. Private developer pilot.** No change to the live game. Evidence comes from the three-way listening session and Leon's follow-up about player names, career history and performance. Code references use [main at ea346f8fd](https://github.com/ch-leon/nrl-sim/tree/ea346f8fdb2d6589378719f567168bb6c8fed322).

## What a coach should hear

Finn Marlow has played six games without scoring. On the last tackle he ducks through a gap. The crowd lifts. Only when the referee awards the try does the caller say **“Marlow! His first career try!”** If Finn scores again after half-time, the caller leaves the first-try line alone. On his third, the call changes again. The coach hears the career they’ve built.

Keep Caller C’s local footy delivery. Give the play room to breathe. Save the cheek for the moment after the score, and let the crowd take over when the picture moves on. Follow the [game tone](../hub/tone.md). The 20-second audition demonstrates delivery. In play each call must earn its place independently.

| Decision | Status and reason |
| --- | --- |
| Caller C, Straight Cooked | Selected after A, B and C called the same passage. Keep the lift on the break and the chuckle after the try. |
| **First career try only** | Leon’s explicit choice on 24 December. Use the player’s recorded career across clubs and seasons. Promotion, a new club or a new division never renews it. Drop “first in the top grade” entirely. |
| Names plus match and career history | Explore the three moments below. Reduce content if the game suffers. Keep the story in each call even if the surname has to go. |
| Reusable surname recordings | Selected on 24 December after Leon found all three comparisons acceptable and preferred the saving. Keep the pause after the name. |
| Wider coverage, volume, limits and rollout | Proposals for testing. No public default, download size, new setting or mass recording commitment has been approved. |

## The three calls to prove

All examples are new audition scripts. The pilot uses real catalogue identities in controlled fixtures. Any of the three can earn any of the three calls.

| Moment | Required evidence at the awarded try | Joined call | Short or unnamed fallback |
| --- | --- | --- | --- |
| First career try | Known pre-match career tries = 0 and scorer’s try count now = 1 | “Marlow! His first career try!” | “His first career try!” |
| Hundredth game | 99 credited games before kick-off, in the frozen starting nine, first try this match | “Barrow! A try in his hundredth game!” | “A try in his hundredth game!” |
| Hat-trick | Same scorer’s third awarded try this match, including bonus tries once each | “Sampson! That’s his hat-trick!” | “That’s his hat-trick!” |

The hundredth-game line here celebrates **scoring** on the occasion. No invented score or automatic announcement for a non-scoring starter. A future pre-match mention for a non-scorer is a separate choice.

### Facts before flair

- Start with watched Australian League Career fixtures, regular rounds and finals, at home and away. Use the coached club for career assertions. A rival may earn a match-only hat-trick. The opening finals get general calls only under the private test above. Leave preseason trials, cups, Card Week, standalone scenarios, simulations without a viewer and other packs outside this pilot. Keep existing modes intact. Earlier games still count exactly as the saved tally counts them.
- Freeze the pre-result facts for the fixture. [Career stats](../../src/systems/stats.ts) credit a game to a starter only. An interchange player can score, including a first try or hat-trick. A reserve on 99 games does not reach 100 by coming on. A bench try counts in career tries even if games is zero.
- Resolve the event against the [frozen sheet](../../src/sim/matchActors.ts), including the bench, using side and player ID. Never infer a scorer from the current slot occupant or split the commentary text. Without a valid ID, allow only a unique exact legacy match on that side. Reject an explicit ID absent from that side. An unresolved actor gets a generic try.
- Track match tries by side and ID. Use the existing [Commentator](../../src/match/view/commentary.ts) count after the event. Never count possession, replay frames, the conversion or the celebration a second time. A fourth try is not another hat-trick. Only a qualified try event can trigger these three lines.
- Missing history means unknown. Never use `?? 0` to assert a first. Use valid recorded game and try totals from [supported saves](../../src/core/save.ts). If a tally is missing or lower than the recorded season total, suppress the affected career claim. Do not change the existing save-version boundary. No alternative stat ledger or save migration in the pilot.
- Resolve speech separately from identity. When set to Automatic, match the current frozen name to an approved pronunciation. Use a full-name alias table for the three pilot players. For a renamed player with no match, use the unnamed line. If two active squad members share a surname, prefer an unambiguous approved full name or omit the name. Never pronounce a prior name, upload a save, or send typed names to a voice service.
- A valid fact survives missing audio. For an eligible ranked moment try its named recording, then its unnamed recording, then a generic current-event clip, then silence. Never append a late name. The existing on-screen information remains available.

### What wins the microphone

One voice, one winning call per frame. At a try choose hat-trick, first career try, hundredth-game try, confirmed coach payoff, then ordinary try, in that order. A first career try in game 100 gets one first-try call. A coach payoff requires the coached side’s confirmed `playHit === 'try'` for that play. A coach opening the tray or an AI move is insufficient. No commentary about the final result before confirmation.

| Playback | Proposed rule |
| --- | --- |
| ×1 and ×2 | Up to 4 s per call. Priority 1 for a clean break, 2 for scores, 3 for stoppages, 4 for results. Only a higher priority can interrupt. |
| ×4 and ×8 | Keep match speed. Drop priority 1. Limit scores to 3 s and 2.5 s respectively. Allow up to 4 s at breaks and results. Cancel a now-ineligible call on a speed change. |
| Repeats | Once per player per milestone per fixture. Leave at least 4 real seconds between ordinary calls, 8 between clean breaks and 40 before repeating the same tackle, field position or short pass recording. See the [dev pacing trial](caller-c-career-stories.md#an-ordinary-saturday). Scores and rulings bypass the routine cooldown. Rulings still yield to scores. |
| Pause, replay, Skip, save and exit, hidden app, mute or audio stall | Cancel immediately, restore crowd and music gains, clear pending speech. No backlog. During resume rebuild counts silently up to the saved tick. Only fresh events speak. |

Preserve stock and phone voice behaviour. The pilot has its own Developer settings choice, **Caller C**, off on a fresh install and after Reset all. Select before watching. Use the existing master volume and mute. Never fall back to a different speaker mid-game. Dialogue must never delay the simulation, coach prompt, replay, results, save or exit.

## How much to record

**Listening decision.** Leon heard three blind comparisons with the same words, crowd and speech levels. All sounded fine to him. He chose one reusable recording per surname for the storage saving. Keep whole takes as an offline reference. Check each new pronunciation and compare on a phone before expanding.

**Playable pilot.** Thirty-three names, three milestones and twenty general calls and reactions make **56 files** in the [26 December private trial](caller-c-career-stories.md#an-ordinary-saturday). Schedule both parts on the same audio clock, leaving 130 ms before the first-try phrase, 190 ms before the hundredth-game phrase and 220 ms before the hat-trick. If only the milestone fits or the name is missing, play the milestone by itself. If the milestone is missing, skip the name too. Stop both sources together. Mix dry takes with the existing crowd during play. The [credits](../audio-credits.md) distinguish this private trial from CC0 effects. Distribution clearance remains open.

**Only after a successful pilot.** Consider one pronunciation per surname across the 91 surnames in the [opening catalogue](../../src/content/career/players.v1.ts), with intake, other regions and custom names audited separately. Extend to a break against a former club, a debut, a late change of lead or an academy player winning a premiership only when the game has reliable evidence for every part of the line. Keep a second caller and alternate dialects outside this decision.

## Size, memory and the order of cuts

[Measurements](../status/2026-12-24-caller-c-sizing.md) distinguish encoded storage from live memory. The **proposed** pilot budgets are 0.5 MB of additional encoded speech and 12 MB of decoded samples, including active and reserved buffers. For scale, aim for 20 MB of resident samples and a hard 24 MB allocation limit including in-flight reservations. These are decimal MB. Track whole-process memory separately.

| Option | Audio only | Decision |
| --- | ---: | --- |
| Nine original clips | 111,278 bytes measured | Original comparison. |
| Twelve trial clips | 139,105 bytes measured | Earlier comparison. |
| Sixteen trial clips | 167,952 bytes measured | Private open-play trial only. |
| Possession trial, 26 clips | 320,398 bytes measured | Includes eight explanations, two play-on cuts and an updated knock-on reaction. |
| Nickname trial, 56 clips | 498,031 bytes measured | Adds 30 spoken nicknames for 177,633 bytes. |
| 91 names plus three milestones | 0.81 MB estimated | Compare with 6.17 MB for 273 complete lines. Both exclude general calls. |
| 1,396 clips from the earlier broad concept | 25.9 MB | Comparison only. Loading every clip would require about 647 MB of decoded samples at 48 kHz. |

**Keep the initial game light.** The existing [web build](../../vite.config.ts) excludes commentary from initial offline caching. The [native build](../../capacitor.config.ts) copies bundled assets even if disabled. Stage pilot recordings in an explicitly enabled test build only. A large optional library would need its own versioned download, verified free space, progress, cancel, retry, offline reuse, removal and safe rollback after interrupted updates. Test both native storage and web cache eviction before offering it. No required network at kick-off. A switch that only silences bundled recordings saves no install space.

**Keep playback light.** Load eight core calls, then only eligible names from the two frozen sheets, then routine calls. Reserve each verified duration plus 80 ms for AAC padding and resampling, capped at four seconds. Keep the 12,000,000-byte pool limit even at higher device sample rates. Each name covers all milestones. Limit concurrent loads to two, reserve bytes first, skip any file that cannot fit and release the cache on teardown. Revisit eviction for larger sets. No blocking file work or network wait in the event loop. Skip an unready call. Cache failures must never prevent play.

**If the test fails**, first fix decode bursts, leakage or bad scheduling. Reduce preloaded sounds and move rare files out of the initial download. Then cut duplicate routine variants, long jokes and rarely heard names, retaining an unnamed version of all three milestones. If a name sounds stitched, cut the join. If the small pilot still hurts the game, keep it off. Re-run the same test after each change. A smaller download alone does not fix excess decoded memory.

## Done when

1. Leon can play the same fixture off and on, hear all three named moments in controlled examples and compare a full call with a joined call. The caller is understandable above the crowd and responds to the correct event. No routine joke obscures the next scoring play.
2. All [acceptance cases and paired performance checks](../superpowers/plans/2026-12-24-caller-c.md#acceptance-and-performance) pass on the tested build. Report the raw comparison, including failures. No change to results, stats, save content or RNG. No commentary requests when off.
3. Record a **keep, trim or stop** verdict with Leon’s listening feedback and physical phone results. Passing a desktop check alone leaves the pilot open. Public settings, larger packs, coverage and defaults remain open until that verdict.

**Related work.** Builds on [#981](https://github.com/ch-leon/nrl-sim/issues/981) and [#982](https://github.com/ch-leon/nrl-sim/pull/982). Uses [#1772](https://github.com/ch-leon/nrl-sim/pull/1772) for the mix and [#1708](https://github.com/ch-leon/nrl-sim/issues/1708) for performance context. [#446](https://github.com/ch-leon/nrl-sim/issues/446) mentions voice preferences. This proposal leaves that broader question open.
