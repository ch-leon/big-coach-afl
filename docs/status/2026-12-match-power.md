# Match power checks, 28 December 2026

An iPhone player using the dev Home Screen shortcut reported that the phone
got hot while watching matches and stayed hot after switching apps. We can
test the work the game requests. We cannot tell how hot that phone got or how
long iOS continued to run the page.

## Which game was running

At the time of the check, the [dev site](https://nrl-sim-dev.pages.dev/)
served `/assets/index-AnbVmWQH.js`, labelled `2026-12-28 20a5c41`. That
matches the baseline in this comparison. An installed shortcut can have an
older version cached. The earlier local Play Week work was outside this build.

The dev workflow runs the bundled web build. It enables developer settings
and offers recorded commentary by default in eligible games. The release
workflow disables those extras. The production URL returned HTTP 522 during
the check. There was no production comparison. Neither the hosting address
nor commentary has been established as the cause of the heat.

Two fresh desktop WebKit sessions used the dev site's club game with
`?e2e`, the development prologue preference set to off and service workers
blocked. The ordinary dev landing screen opens Grand Final Week, so this
kept the route comparable with local club tests. Through the first trial
and pause, the default made 47 requests under `/audio/caller-c/`. Turning
Match commentary off made zero. Both ran the match and the audio clock
through a simulated hide when browser callbacks remained available.
These request counts say nothing about a warm cache or watts used.

## Local changes

- Stop the Phaser loop when hidden. Coordinate the return with the portrait
  guard, reset elapsed time and keep a manually paused match paused.
- Suspend the sound engine. An interruption used to trigger an immediate
  restart attempt even when the game was out of view. Wait until the page
  is back. Pause the title song too.
- Draw the stationary pitch twice per second behind Pause and its Settings.
  The menus still take input directly.
- Trial an optional **Battery Saver** in Settings. It targets 30 frames a
  second for live club matches. Normal motion stays the default. A device
  preference leaves existing careers and exported saves alone.

## Desktop WebKit

Used a fresh 844 × 390 mobile viewport, 2× density and the same trial match
as the performance walkthrough, seed 441270272. These are short samples of
local web builds. Game timing and rendering used the real browser clock.
The original was `20a5c4173`. The first off-screen comparison used
`ceb36aa96`, then `754316090` added the Battery Saver comparison.

| Work | Before | After |
| --- | ---: | ---: |
| Frames behind Pause over 1.6 seconds | 97 | 3 |
| Frames over 1.6 seconds after a simulated app switch | 96 | 0 |
| Match ticks during that simulated absence | 32 | 0 |
| Audio clock advance during that simulated absence | 1,600 ms | 0 ms |

The test deliberately kept browser callbacks available. It set `document.hidden`
and `visibilityState` and fired `visibilitychange`. Real iOS can suspend the
page itself. This is a check of the game's response to the signal. It does
not show the actual rate of background work on an iPhone. A second suspend
request while hidden left the context suspended. A unit test separately
covers an interrupted context. Browser automation disables the normal title
song and effects, so their playback controls were also tested with fakes.
On return, active play and the audio clock resumed. A paused match remained
paused. Chromium showed the same behaviour.

| First four seconds of live play on the changed build | Default | Battery Saver |
| --- | ---: | ---: |
| Frames drawn | 241 | 120 |
| Graphics draw calls | 1,204 | 599 |
| Texture uploads | 1,083 | 908 |
| Simulation ticks | 106 | 106 |

The switch worked both ways from the pause sheet. After changing it, resuming
and skipping to full time, the serialized game state matched byte for byte
both at full time and at the club in the WebKit and Chromium comparisons.
Counting draws cannot measure battery life or temperature. Other work,
including texture uploads, still needs power.

## Watching the whole match

Two WebKit sessions watched the same fixture at ×8 without using Skip.
Both chose the middle lane when asked and carried on at half-time with
the same plan. Both reached full time in the 165-second poll. Counts run
from match controls appearing through that poll, sampled every five seconds.

| Measure | Default | Battery Saver |
| --- | ---: | ---: |
| Frames drawn | 9,013 | 4,668 |
| Graphics draw calls | 45,063 | 23,338 |
| Texture uploads | 101,043 | 68,208 |
| Last simulation tick | 9,154 | 9,154 |
| Score | 4–24 | 4–24 |

Both complete 200-event logs matched byte for byte, as did the serialized
game states. Half-time occurred at tick 4,622 in both logs. The test clicked
the second-half button on different frames at ticks 4,629 and 4,637.
The comparison flagged that timing difference. The pause was offered in
both runs. This checks one seed and one set of choices.

## Verification

The build and tool type check passed. All six targeted WebKit sections
passed on the switch build (49 checks including the trial, prologue, replay,
full-time, intro, pause, app switching and rotation paths).

Independent review found a first audio unlock could still request sounds
after the user had left. A test reproduced it. The correction in `bbc9c8b08`
discards the late request. The 421 focused tests passed with the correction.
The earlier full run overlapped that change and failed the new test.
The committed version passed all 80 audio tests. A fresh full run on that
revision passed all 10,522 tests in 843 files. The tools check, production
build and independent code recheck passed. Hosted CI and QA remain open.

On the corrected build both browsers again recorded zero frames, ticks and
audio clock advance in the hidden windows. Resuming and switching the frame
rate worked both ways. The short WebKit live samples showed 235 and 115
frames over four seconds with 106 ticks each. A Chromium run timed out
before the title on a temporary HTTP server. Both Chromium cases passed
on the repository’s Vite preview server using the same build. All 31 WebKit
pause and rotation checks passed again.

## Follow-up with sound enabled, 29 December 2026

The same player reported hearing both the title song and the match after
switching apps from the iPhone Home Screen shortcut. Dev then served
`/assets/index-Bxn_0NPu.js` with the label `2026-12-28 fb723b8`. That revision
predates this fix. The build cached by the shortcut is unknown.

I compared local web builds of `fb723b888` and the power branch with the
same dev flags. The test bypassed the usual automation setting that disables
recordings, in a fresh local browser context only. Desktop WebKit played the
actual title file and match sounds with speaker output muted. The analyser
sat after the game's limiter and before the test's silent output. These checks
do not require the separately staged dev commentary pack.

| While hidden, between two readings about 550 ms apart | Before | With fix |
| --- | ---: | ---: |
| Title song playback clock advance | 556 ms | 0 ms |
| Match sound clock advance | 555 ms | 0 ms |
| Match simulation ticks | 14 | 0 |

Both clocks restarted on return. In another pass the test deliberately
rejected the request to suspend Web Audio. The earlier local fix left
a signal in the mix. The revised game mutes the master gain before
requesting suspension. Both hidden readings were silent even while the
audio clock advanced. The crowd returned with the match. The game cannot
guarantee that the browser stops audio processing in that failure case.
Unit tests cover a saved mute, changes to volume while hidden, a late
audio start and a title opened while already hidden.

On a Mac with the project's WebKit installed, run these from the repo root
to check the regular club route and the dev site's Grand Final Week route.
The script serves only the local build. It checks the title on both
`visibilitychange` and `pagehide`, then a live match with a normal and
a refused suspension. Keep it separate from the Linux browser suite
because real media playback can stall that environment.

```sh
npm run build
node scripts/e2e-audio-background.mjs
VITE_APP_ENV=dev VITE_DEV_COMMENTARY=1 npm run build
node scripts/e2e-audio-background.mjs
```

The tools type check, dev build, 317 focused tests and 31 WebKit pause
and portrait checks passed. The dev build also passed the new recording
checks on the Grand Final Week poster and first match.

Independent review spotted two gaps in the older five-day Grand Final
saved games. They have a separate scene and sound engine. Install the
visibility handler before that engine first tries to play. Keep the
two-second crowd fade on leaving the match, but end it immediately if the
player switches away. Both the `pagehide` and `visibilitychange` tests
failed before the correction. The expanded audio, prologue, match timing
and page lifecycle run passed all 392 tests afterwards.

Desktop checks simulate the switch while leaving browser callbacks active.
The report establishes continued sound on the player's phone. It does
not establish the cause of the heat or verify the fix on iOS.

## Reproduction

Serve the baseline and changed web bundles in turn. Use the new club and
first fixture steps from `scripts/e2e-perf.mjs` with no CPU slowdown, then
count Phaser `postrender` events and WebGL draw and texture upload calls.
Read `playback.tick` and the sound context's `currentTime` at each boundary.
The switch can be changed from Pause → Settings. For a fresh run its stored
value is `nrlsim.batterySaver` set to `on` or `off`. The continuing app switch
and settings checks live in `scripts/e2e-webkit/match/pauseSettings.mjs`.

The local trial has not been deployed. Confirm on a physical iPhone using
the Home Screen shortcut before making any claim about temperature. Compare
similar play sessions at the same brightness and charge state, check that
the game goes quiet when covered and that sound returns on a tap. Do not
continue a session if the phone gets hot.
