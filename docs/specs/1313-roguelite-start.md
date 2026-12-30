# Starting a Roguelite career

**26 December 2026 · Accepted by Leon in the release review.** This supersedes the public mode picker in [#1313](https://github.com/ch-leon/nrl-sim/issues/1313).
The [review](../status/2026-12-25-release-review.md) found that Mick's licence
offered Roguelite but saved Management. Release players now have one path.

**New club** shows the club, coach, ground and colours with a live jersey.
**Start career** validates the names, confirms replacement if the slot is occupied
and starts Normal Management with staged unlocks. Back returns to the slots.
Mick’s **See my grounds** uses the same form and always starts a Normal AU Local
Management club, even if testing overrides were previously selected.

**Developer Settings → New club** offers three independent controls on testing builds.
**Show Roguelite** adds a mode choice to the same form, defaulting to Management.
**Unlock everything** opens buildings and Club tiles for new Management clubs.
Card careers keep blueprint requirements. Developer Settings in a running
career also has a separate, confirmed shortcut for that club. **Difficulty**
retains Easy and Hard for manual legacy checks. Reset all clears the overrides.
Existing careers keep their difficulty, scores, unlocks and mode.

**Normal is the sole development and QA target.** No new tuning, feature work,
release criteria, balance plans or simulation cohorts for Easy or Hard.
Compatibility checks for existing saves and developer controls remain.
Release builds ignore stored switches and developer URLs.

Choosing **Roguelite** reveals the starting club and changes the action to
**Open pack**. Local starts with the standard squad. The locked Academy Club
shows the goal and lets the coach pin it. A coach who has earned Academy can
choose it immediately. The opening contains eight cards. League matches let
the coach pick up to two cards. Finishing a season adds eligible opening
discoveries to the library. Up to three library cards can join a later run.
The [deck rules](1290-roguelite-deck.md) determine which cards can appear.

The [first season review](https://github.com/ch-leon/nrl-sim/issues/1416)
checks those opening cards against the library on this device. Open **View
opening cards** to see each one. An already owned card counts once. If a
write failed, **Retry saving cards** checks the current slot and refreshes
both the library and Academy results. History shows the same list for the
first season, including after promotion. Viewing it never grants a card.

**13 December 2026 · Implemented · [#1466](https://github.com/ch-leon/nrl-sim/issues/1466).**
Dismissal blocks History. A Local or Academy coach who earned opening
discoveries can see the confirmed count on the board's final result.
Choose **Cards** to review the first opening and retry any missing profile
writes from the saved club. **Back to result** keeps the board decision
final. **New club** still returns to the title, where the coach can choose
another slot. Choose Roguelite again to use eligible cards.

Continue uses the mode stored in the selected save. The Roguelite label on a
save slot comes from the title's existing inspection of those bytes. The switch controls visibility only. Card week (test) and the two Silver City presets
remain in Labs. Silver City applies only to Local.

## Evidence

- [Library tests](../../tests/ui/rogueliteLibraryReview.test.ts) cover both
  starts, later dismissal, a partial device write and recovery without
  changing the slot. A detached control, a new slot or a reloaded club
  cannot retry the previous receipt.
- [Setup tests](../../tests/ui/titleRoguelite.test.ts) start Local and earned
  Academy careers, load each again and create a separate Management save.
  They also check obsolete controls, switching modes and the Labs boundary.
- [Phone journey](../../scripts/e2e-webkit/screens/rogueliteStart.mjs) checks
  keyboard and touch controls at 568×320, including Larger text. At 844×390 it
  opens a pack after explicit developer opt-in, plays a card, resumes with seven remaining and
  verifies that starting Management in slot two leaves slot one unchanged.
  The existing Roguelite browser check runs this journey and keeps screenshots
  in its test output.
