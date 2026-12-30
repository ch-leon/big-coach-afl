# The Aussie rules fork

This is Big Coach's Aussie rules game. It started on 29 December 2026 as a copy, with full
history, of the rugby league game at a fixed revision:

| | |
|---|---|
| League repository | `ch-leon/nrl-sim` |
| Pinned revision | `724b21e95f465ab6d543c799f6d09b60d7ff1302` |
| Plan | [Three sport forks](plans/2026-12-three-sport-forks.md), route B |
| Match design | [Aussie rules live match](specs/aussie-rules-live-match.md) |
| Whole game | [Aussie rules whole game](plans/aussie-rules-whole-game.md) |

The plans hold all three new sports until the league game launches. On 29 December Leon asked
for this repository and a start on Aussie rules, so that hold is lifted for Aussie rules only.

## What is isolated

The two games can be open on one web origin and installed on one phone.
[`tests/forkIdentity.test.ts`](../tests/forkIdentity.test.ts) checks these:

- Browser storage, locks, caches and worker names start `aussie-sim` or `aussie-live`.
- Flag codes start `aussie1`. League codes are refused.
- The app id is `au.straightcooked.bigfootycoach` on both phones. It is a **private test identity**
  and has not been registered with either store. The final one is chosen at stage 6.
- The four workflows that deploy or build a store bundle are deleted. Every other league
  workflow runs by hand only. `fork-ci.yml` is the one that runs by itself.
- No analytics key is set anywhere.

`src/brand.ts` still calls the game Big Coach, which is the family name. The disclaimer and the
export filename are this game's own.

**Not isolated yet:** a save file exported from the league game can still be imported here.
B1 resets the save format and must refuse it. Do not start a career you want to keep before then.

## Patches from the league game

No code is shared after the fork. A league fix comes across as a reviewed patch, and is recorded
here whether it was applied or skipped. In a clone, add the league repository as a fetch-only remote:

```bash
git remote add league https://github.com/ch-leon/nrl-sim.git
git remote set-url --push league DISABLED
git fetch --no-tags league main
git cherry-pick -x <commit>
```

| League commit | What | Here |
|---|---|---|
| none yet | | |

## The removals still to do

The plan lists B1–B6 before the first sport. They wait here until A1 passes its phone check,
because A1 decides whether this game goes ahead and needs none of them. They come before any
club work.

| Step | Removes | Status |
|---|---|---|
| B1 | Old saves: version 1, no upgrade steps, and league saves refused | To do |
| B2 | The old 16-club season | To do |
| B3 | The UK pack | To do |
| B4 | One-on-one challenges | To do |
| B5 | Grand Final Week and BIFF | To do |
| B6 | Roguelite, then Card Week | To do |
| B7 | Identity | Done, apart from the save import above |

Until the club switch-over, everything outside `src/match/aussie/` is still rugby league, and so
is every doc that this page, the README and the Aussie rules specs do not mention.
