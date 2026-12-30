# 7. Let the footy tell the story of a kick

A bomb hangs up long enough for the catcher to shuffle backwards, the chasers to close and the hill to look up. When it drops, the catcher's arms come down around the same ball that left the kicker's boot. A spill should change the mood immediately.

## First useful build

Take the existing strike, eyes-up and contest pictures through one complete kick. Use the recorded release, ball centre, height, flight and collision ticks in `src/match/core/ball.ts`, `view/eyesUp.ts`, `bombContest.ts` and `kickLayer.ts`. Let a tight spiral read differently from an end-over-end drop kick. On a grubber, rotate the long axis towards each actual bounce. Match the boot, turf and hands sounds to those contacts. Keep the ball silhouette distinct from grass, socks and posts.

| Then add | Picture | Negative case |
|---|---|---|
| Cross-field contest | Frame the target corner, both chasers, leap and landing | A lone catcher can still take it cleanly |
| 40/20 | Show the bounce and line crossing together | A long kick on the full gets the real ruling |
| Field goal | Deep pocket, closing defender, drop, strike, ball through the posts | A miss stays a miss with no early cheer |
| Short restart | Pack of jumpers, tap or take, one change of ownership | Stay quiet if nobody contests |

## Decisions for another pass

Use the existing chip and field-goal charge-down outcomes first. A banana kick, new wind drift or rebound off the upright needs a real trajectory and ruling before we draw it. Agree on eligible decisions, chase law, metres and possession impact with the rules owner. Compare the current kick distribution and new option with the balance harness. Coordinate [weather](12-weather.md) and [audio #635](https://github.com/ch-leon/nrl-sim/issues/635).

**Done when** a clean catch, a spill, a bouncing kick and a missed goal can be followed at phone scale with sound off. With sound on, the impact belongs to the visible boot, hands or turf. Check seek, mute, pause, ×4 and Reduce Motion. No duplicate strike on resume.

[All 16 plans](README.md) · [First ten changes](README.md#first-ten-changes)

## Implementation · 28 December 2026

[First pass #2029](https://github.com/ch-leon/nrl-sim/issues/2029) follows the same oval from the strike. The seam rolls on a punt. Restarts and shots at goal turn end over end. A grubber tips over each time it meets the turf. The marks get smaller as the hops die away. Reduce Motion holds the seam and angle steady.

The camera gives a high ball room above the players on a short screen. Drag, manual zoom and replay keep their own framing. The heads under a bomb use its recorded destination. Two rings mean two named jumpers. The winner needs a real catch. When the ball comes loose, it leaves the hands and follows the recorded bounce. A 40/20 can now reach touch before the ball appears at the tap.

The match mixer plays the boot at launch, a quieter knock for the turf and a different sound for a catch or spill. A goal decision gets the reaction once. Restoring a match in flight rebuilds its picture silently. All the extra flight information comes from the existing kick and rebound. The receiver, the adjudication, the clock and the random draws stay with the match.

An instant replay has its own trail and fade. When live play resumes, an old kick stays off screen and a recent one finishes fading from where it paused. Skip Set can stop on a strike. The ball stays in frame and the next contact is audible without repeating the skipped boot. The interval clears the previous half’s trail.

[Opening a Match Lab link or Flag](https://github.com/ch-leon/nrl-sim/issues/2044) during a kick rebuilds the flight silently before the first frame. Open seed 1 at tick 110, then scrub to the same tick. The wide shot, trail from the boot and landing point should match. At tick 130 the catch is over and the old trail is gone.

For the phone check in the match lab, try seed 1 at ticks 43–120 for the opening catch, 580–645 for a cross-field kick, 3309–3357 for a missed conversion and 3862–3951 for a spill. Seed 2 has a grubber at 2057–2093. Check once at ×1 and again at ×4. The standalone lab publishes the contact cues but has no match mixer of its own. Listen in a watched fixture. Real device checks remain with [#1708](https://github.com/ch-leon/nrl-sim/issues/1708).

## Where the kick ended · 28 December 2026

[Second pass #2058](https://github.com/ch-leon/nrl-sim/issues/2058) keeps the last bounce in shot. The high trail fades from first contact. A short chalk line follows the loose ball to its last hop, even when the match puts the ball straight into someone’s hands for the restart. The picture takes the crossing from the incoming flight and waits for the referee’s ruling before marking it.

The camera closes on the hands as a high ball descends. Reduce Motion keeps the wider view. On a charge-down the named defender gets a ring and the drop kick goes straight into its recorded backward bounce. A goal attempt keeps both uprights in frame. A gold bar and tick confirm a goal. A cross beside the wide post marks a miss.

### Repeat the phone check

Open `?artTrial=88#lab?seed=31&tick=547` with the default sides and settings. Mute the match and try these passages at ×1 and ×4. Pause before the award, then step over it. Only one oval should be visible. Check again with Reduce Motion.

| Seed | Ticks | What to look for |
|---|---|---|
| 31 | 491–567 | First bounce at 551, then the last hop and two gold flags at the crossing. The strip of touch inside the 20 lights up. |
| 44 | 971–1047 | Follow the same award at the other end, on the far touchline. |
| 10 | 5439–5515 | Ordinary touch gets one chequered flag. The trace ends on the line. |
| 330 | 5236–5296 | Out on the full gets a slashed red flag where the flight crosses touch. No skid. |
| 236 | 910–991 | A bounce into touch beyond the corner gets a cross at the exit and a 20 m restart. |
| 1 | 43–120, 580–645, 3939–3951 | One receiver, a pair under a cross-field kick, then a spill that leaves the hands and bounces away. |
| 1 | 2368–2416, 3309–3357 | A successful conversion and a miss at the opposite end. Watch the judges through the decision. |
| 13 | [7403–7608](https://ch-leon.github.io/nrl-sim/?artTrial=88#lab?seed=13&tick=7403) | After the corner try, follow the kicker to his mark. Watch the drop, the ball and both judges. |
| 2 | [5398–5616](https://ch-leon.github.io/nrl-sim/?artTrial=88#lab?seed=2&tick=5398), [7916–8132](https://ch-leon.github.io/nrl-sim/?artTrial=88#lab?seed=2&tick=7916) | Try the two wide conversions at opposite ends on a short landscape phone. |
| 40, 192 | 4738–4789, 5665–5716 | A field goal and a miss. The miss also goes dead and gets one ruling mark. |
| 106 | 6788–6804 | A closing defender blocks the kick at 6789. Follow the loose ball back to the pickup. |

Open the link directly at tick 567 and compare it with a pause there. Wheel or pinch during the flight to check manual framing. In a watched match, replay a kick and check the live clock and fade resume where they stopped. The replay can show the catch or crossing on its last frame without extending the clip or repeating a contact sound.

With the regular Lab tools collapsed, a kicker may start or walk more than a screen away from the posts. The camera keeps his whole body in picture through the strike and follow-through. The posts can go out of view during the approach. Follow the ball off the boot as the camera eases towards the flags and look for both judges at the decision. The shot leaves room for a phone notch on either side and keeps the call clear of the bottom edge. A drag or manual zoom takes priority. [Phone check #2093](https://github.com/ch-leon/nrl-sim/issues/2093).

## Field goals

Start seed 40 at tick 4730 for a successful shot or seed 192 at tick 5657 for a miss. At ×1 and ×4, watch for the upright drop, a strike on the rise and a high follow-through. The camera follows the ball to the posts. Reduce Motion keeps the wide view and skips the slow beat.

The field goal picture uses the kick’s sideways aim at the plane of the posts, four fifths of the way through the flight. This keeps angled shots on the correct side of the upright. The original kick determines the height, timing and ruling. A charge-down still goes straight into the rebound.
