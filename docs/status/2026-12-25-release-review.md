# Big Coach · Release review

25 December 2026 · [Tested 2da8d3387](https://github.com/ch-leon/nrl-sim/commit/2da8d3387072adee9bfa14883052cafa777bfe6a) · Release discussion updated 26 December

### 26 December · New career setup

**Confirmed by Leon on 26 December.** New Club and Mick’s licence start a Normal Management career. Keep the names, colours, jersey preview and overwrite confirmation on one form. Remove the second setup screen. Buildings and Club tiles unlock through play. Only Developer Settings may expose Roguelite, enable the unlock shortcut or choose legacy Easy and Hard starts. Existing careers keep their settings and recorded scores.

**Development and testing.** Balance, new features, career simulations and release checks target Normal only. Keep the old values for save compatibility and manual developer use. [Career setup decision](../specs/1313-roguelite-start.md) · [Public form check](../../scripts/e2e-webkit/newClub.mjs).

**Paid unlock confirmed by Leon on 26 December.** Keep testing free. Launch with one full-game purchase per storefront once that store’s purchase and restore checks pass. Defer All Platforms until shared access and cloud saves work across devices. Existing ownership remains valid. [Storefront decision](../hub/marketing.md#pricing).

### 26 December · End of the demo

**Confirmed by Leon.** After a semi-final loss, make **Start My Own Club** the only action. Keep Kev’s takeover and Mick’s Local licence. Remove replay from the offer and send demo players with a saved club back to it. Include one full week with that club for free. Show the single storefront offer when they try to play Week 2. [Decision and checks](../specs/demo-prologue.md#the-local-club-and-unlock-1327).

**Local release playthrough.** In Chrome with the commercial switch on and developer settings off, Redcliffe lost 14–16. The button stayed visible at 844×390 and 568×320 after reload. Samford Bushrangers signed Flynn Wingfield and beat Dubbo 12–4 in the free Week 1 trial. The result and club survived declining the offer and reloading. Trying another slot pointed back to Slot 1. The test purchase kept that club in Week 2 and a separate advance reached Week 3. WebKit also reached Week 3 after a semi-final loss. The release build with the switch off still passed the public setup and offline recovery check.

### Local checks on 26 December

Tested the working branch based on `65b0f50da`. The release build and tools typecheck passed. The release browser ignored stale developer settings, resumed offline and started another slot without changing the first.

- WebKit covered fresh and returning clubs at 568×320, 667×375 and 844×390, plus desktop setup. The developer path opened a Roguelite pack, played a card and resumed the same career.
- All five WebKit demo journeys passed across 568×320, 667×375 and 844×390. Two semi-final wins led to the final and one loss led to Mick’s Local licence. The older champion and dismissal journeys each reached a Normal Management club, a single test offer and a Week 8 save.
- The Week 1 changes passed 1,948 focused tests across 84 files, including save recovery, progression, purchase and restore. Storefront tests also checked the removal of external checkout links and the second price. No live purchase or restore was attempted.
- The Chromium season walkthrough passed 74 steps through Season 2, reload and import, with no reported layout or console errors. One replay tap timed out on the first attempt. The repeat exercised Replay successfully. Its cause remains unconfirmed.
- All 41 active balance plans validated. A short Normal soak covered idle, managed and four player profiles. Skills Camp passed 8/8 pairs and individual challenges passed 6/6.
- The first full unit run had three stale expectations for the title, guide and simulation command. All passed after updates in a focused rerun of 1,140 tests. Follow-up checks covered the final store, balance and save changes. A fresh full suite, all WebKit groups, independent review and device purchase checks remain for release.

The findings below describe the 25 December build, before these changes.

**Keep the free test going. Hold the paid launch. Freeze new features for this release.** The best part of Big Coach is recognising someone you signed, seeing him come through in a match, then having to decide what he’s worth to the club. The recent work is strongest when it builds on that. The biggest remaining risk is that the game sometimes tells the coach the wrong thing about a decision.

If there’s room for **one gameplay improvement**, make the first five minutes about picking a side and seeing what happens to one named player. If there’s room for **one cut**, take out every choice the game can’t honour. Start with the mode selector on Mick’s licence.

<!-- shots:hook -->

## 1. What I’d ship

| Decision | Scope | Reason |
|---|---|---|
| Keep testing now | Public Management, developer-only Roguelite, existing saves, real phone matches | Good enough to learn from players. The career survived a season change, an import and a second season in the walkthrough. |
| Fix before showing the sales demo | Mick’s licence, semi-final exit, board verdict, first purchases | These screens can mislead players just as they decide whether to keep playing. |
| Hold real sales | Price, purchase, restore, account claims and existing-owner access for each store | The optional commercial build uses a test provider. The current production web workflow builds the free path. |
| Leave for later | More modes, extra currencies, expanding the story pool, art overhaul, blanket economy or match tuning | There’s already enough to learn. Make the existing choices easier to understand and remember. |

**Keep** Big Kev, Mick’s call, the grudge against your old club, the chibi players, a playable BIFF, auto-pick, skip, the quick way through a season, rival bids for stars, the twins and the season history. Keep Management as the public career and Roguelite available for developer testing. Give returning players quick access to their saves.

**Cut from the first session** the empty library stop, install reminder over decisions, duplicate score narration, vague “Leave it there”, weekly upkeep quotes and any unavailable purchase. Retain all existing saves, unlocked cards and genuine choices.

## 2. Where the demo loses trust

### The game accepts Roguelite and saves Management

**Block the commercial demo here.** In the release build with the commercial switch on, I won the semi 16–6 and the final 30–6, took Mick’s licence, named the Pine Rivers Danes and tapped Roguelite. The radio button was checked. “See my grounds” wrote a prologue club with neither Roguelite nor Card Week enabled. No pack appeared.

<!-- shots:mode -->

[The title form](https://github.com/ch-leon/nrl-sim/blob/2da8d3387072adee9bfa14883052cafa777bfe6a/src/ui/title.ts#L1135-L1162) sets `hidden` on the mode group. Its [grid styling](https://github.com/ch-leon/nrl-sim/blob/2da8d3387072adee9bfa14883052cafa777bfe6a/src/ui/title.ts#L344) still displays it. At the tap, the hidden property was true, computed display was grid and the Roguelite radio was checked. [Career creation](https://github.com/ch-leon/nrl-sim/blob/2da8d3387072adee9bfa14883052cafa777bfe6a/src/systems/leagueCareerSetup.ts#L45-L54) correctly enforces the single AU Local Management licence.

**Change** both public routes to omit the selector, dependent starting-club choices and unlock shortcut. Keep Mick’s licence restricted to Management even during developer testing. Check both finals outcomes and ordinary New Club for visible, tappable and keyboard-accessible controls, then read the actual saved mode after reload.

### The exit that sounds like quitting is the way forward

After losing the semi 6–14, I saw a full-width orange **Replay the semi** and a small **Leave it there**. The latter is how you reach the board, Mick and your own club. The previous prompt also says you can call it there. I’d expect first-time players to miss the most important part of the demo.

<!-- shots:exit -->

**Original suggestion, superseded on 26 December.** Keep the free replay prominent. Give the other button a clear destination such as **Start my own club** and add “Mick’s got a Local League licence for you.” Keep **Careers** separate and retain the true finish action on a replay. Change [both prompts](https://github.com/ch-leon/nrl-sim/blob/2da8d3387072adee9bfa14883052cafa777bfe6a/src/ui/prologue/finalsGuide.ts#L47-L56) and the [first-attempt choice](https://github.com/ch-leon/nrl-sim/blob/2da8d3387072adee9bfa14883052cafa777bfe6a/src/ui/prologue/entry.ts#L193-L208) together. Pass when a fresh tester can lose, find their club without a hint and return after declining the offer.

### The board tells a successful coach he failed

I lost the grand final 12–24. Redcliffe finished second, above third-placed Thunder. The saved review recorded **two goals met, zero missed, two patience, no sacking**. The next screen said **Board objective failed / Runners-up**. The same “So close it hurts” line appeared after both 13–14 and 12–48 in WebKit.

<!-- shots:board -->

[Finals setup](https://github.com/ch-leon/nrl-sim/blob/2da8d3387072adee9bfa14883052cafa777bfe6a/src/prologue/finalsCareer.ts#L237-L249) gives the club regular objectives. [The board](https://github.com/ch-leon/nrl-sim/blob/2da8d3387072adee9bfa14883052cafa777bfe6a/src/systems/board.ts#L166-L212) scores them. [The ending](https://github.com/ch-leon/nrl-sim/blob/2da8d3387072adee9bfa14883052cafa777bfe6a/src/ui/prologue/ending.ts#L86-L100) substitutes winning the title for that assessment. Keep Kev buying the club and appointing himself. The injustice is the joke. Use **Premiers**, **Runners-up** or **Knocked out**, give the margin its own line, then let Kev deliver the bad news. Save “Lost it by a point” for a genuine heartbreaker. Leave board balance alone.

### Show what the first purchase buys

**28 December 2026 · Accepted in [#2021](https://github.com/ch-leon/nrl-sim/issues/2021).** Keep League free of weekly fees and remove the old guided tour and mandatory shopping screen. Mick recommends the ordinary Build and Recruit screens. Coaches can go straight into Round 1. [Opening rules](../specs/demo-prologue.md#local-opening)

My demo offered Training Paddock for $8,000 plus “$80/week”, Weights Room $150/week, Canteen $120/week and Sponsor Board $100/week. League doesn’t debit those amounts. In ordinary Management, the Paddock says “No recurring upkeep”, but both weekly output labels were clipped at 844 × 390. The layout checker still passed.

<!-- shots:facility -->

[First day](https://github.com/ch-leon/nrl-sim/blob/2da8d3387072adee9bfa14883052cafa777bfe6a/src/ui/prologue/firstDay.ts#L86-L101) reads the legacy upkeep field. Use the [actual League rules](https://github.com/ch-leon/nrl-sim/blob/2da8d3387072adee9bfa14883052cafa777bfe6a/src/systems/economy.ts#L1-L4) and the same benefit text as Build. **“$8,000 once · +4 Protein a week · first drill in two payouts”** makes the first two weeks mean something. Keep the unit visible at 568 × 320 and Larger text. Never imply the whole rate is cash.

I could also buy a 41-rated hooker for $14,400 or a 65-rated fullback for $24,700 without knowing who would start. [Ordinary Recruit](https://github.com/ch-leon/nrl-sim/blob/2da8d3387072adee9bfa14883052cafa777bfe6a/src/ui/screens/recruit.ts#L817-L852) already does this well. Reuse its comparison and cap check. Show **starter or cover**, fee now, cap used and cash left before the tap. Don’t add another tutorial.

<!-- shots:signing -->

**What worked** on the losing route was worth keeping. I built the Paddock and signed Nate Tavaleosa. The $60,000 start became $37,600. **Not now → Careers → Continue → test unlock** preserved both IDs, the club, 11 players and the balance. An 8–12 trial loss took me to Week 2 with $39,600 and the same purchases. That continuity is a reason to buy.

### The storefront needs a separate release decision

In the commercial test, **Full Game** on the poster offered two Buy buttons with dashes for prices and no test-store warning. The later offer did say “Test store · No charge”. Both offered an all-platform product. The [production web workflow](https://github.com/ch-leon/nrl-sim/blob/2da8d3387072adee9bfa14883052cafa777bfe6a/.github/workflows/deploy-prod.yml#L66-L74) leaves the [commercial switch](https://github.com/ch-leon/nrl-sim/blob/2da8d3387072adee9bfa14883052cafa777bfe6a/src/commercial/flags.ts#L31-L42) off. The [native closed test](https://github.com/ch-leon/nrl-sim/blob/2da8d3387072adee9bfa14883052cafa777bfe6a/vite.config.ts#L29-L37) explicitly disables it. These observations concern the commercial variant.

<!-- shots:shop -->

[Entitlements](https://github.com/ch-leon/nrl-sim/blob/2da8d3387072adee9bfa14883052cafa777bfe6a/src/commercial/entitlements.ts#L236-L244) create a local stub. [RevenueCat purchase](https://github.com/ch-leon/nrl-sim/blob/2da8d3387072adee9bfa14883052cafa777bfe6a/src/commercial/revenuecat.ts#L73-L80) rejects, and the [paywall](https://github.com/ch-leon/nrl-sim/blob/2da8d3387072adee9bfa14883052cafa777bfe6a/src/ui/screens/paywall.ts#L44-L52) still has “Accounts are coming soon” copy. A successful test unlock proves local continuity only.

- Disable buying until the store returns a valid product and local price. Label both test screens and fence test unlocks out of paid builds. Offer only the product that works on that storefront.
- Before taking money, prove purchase, cancellation, retry after interruption, restore after reinstall, offline return and no duplicate charge or club. Withhold “everywhere” until a second device can sign in, restore access and safely continue the same club.
- Track each platform separately through [Android #1677](https://github.com/ch-leon/nrl-sim/issues/1677), [iPhone #1678](https://github.com/ch-leon/nrl-sim/issues/1678) and [web #1679](https://github.com/ch-leon/nrl-sim/issues/1679). I favour honouring existing Classic owners. Verify [#835](https://github.com/ch-leon/nrl-sim/issues/835) and [PR #1787](https://github.com/ch-leon/nrl-sim/pull/1787) before making that promise. The merged [rename repair](https://github.com/ch-leon/nrl-sim/pull/1850) covers a different case.

## 3. Make the coach matter sooner

### Give the first screen one job

Week 24 opens with **Squad** in Mick’s prompt, **Answer 1 first** in red and **1 to answer** at the top. Lineup already has 9/9 picked. [Guidance](https://github.com/ch-leon/nrl-sim/blob/2da8d3387072adee9bfa14883052cafa777bfe6a/src/ui/prologue/finalsGuide.ts#L20-L33) advances on [opening screens](https://github.com/ch-leon/nrl-sim/blob/2da8d3387072adee9bfa14883052cafa777bfe6a/src/ui/prologue/finalsGuide.ts#L82-L91). A first-time coach can follow every instruction without making a selection decision.

<!-- shots:opening -->

**Try one existing selection dilemma.** The trial has two five-eighths. Nash Wingfield is rated 75 with “Fitness 64%”. Tama Whakarua is 70 and 93%. Lineup simultaneously says “18/18 fit”. All three numbers can be correct, but a coach could easily think Nash starts with a third of his energy missing.

- [Squad fitness](https://github.com/ch-leon/nrl-sim/blob/2da8d3387072adee9bfa14883052cafa777bfe6a/src/ui/screens/player.ts#L262-L269) is 100 minus an injury-risk rating. It is neither his energy nor the percentage chance he’ll get hurt. [Actual injury rolls](https://github.com/ch-leon/nrl-sim/blob/2da8d3387072adee9bfa14883052cafa777bfe6a/src/match/league/weather.ts#L88-L93) use several inputs. [Kick-off energy](https://github.com/ch-leon/nrl-sim/blob/2da8d3387072adee9bfa14883052cafa777bfe6a/src/match/league/sheets.ts#L169-L177) comes from a separate fatigue calculation.
- Say **18 available**. Use the existing risk words for durability and reserve the energy bar for match readiness. Proposed Mick line — “Nash rates 75, Tama 70. Tama’s less of an injury risk. Who starts at five-eighth?”
- Default to the existing nine. Offer **Keep Nash** or **Compare with Tama** in the current guidance, with no forced swap. Follow up once with an event the chosen player actually produced. In my 30–6 final Nash scored three tries. That’s a story the coach can retell.
- Let the tongs story take its turn after the side is settled. Its joke works. Its +60 supporters versus +7 morale and 20% board risk are hard to value at a club the coach must leave. Give the response a short callback in the match or from Kev, then move on.

<!-- shots:selection -->

### Tell me what happened after my call

The faces, little mistakes over players’ heads and one-tap coaching are worth protecting. In the second trial I could see **Long kick +16m** and Tavaleosa caught ball watching. That is specific feedback. At 6–6 I changed to Expansive. We won 21–12. The full-time card repeated the score and named Finn Moengaroa, who scored twice.

<!-- shots:match -->

Replace the repeated line on that card with **“6–6 at the break. You went Expansive and won the second half 15–6.”** That’s a sequence the report can substantiate. Avoid claiming the switch caused the win. Prefer the named set play when the recorded play helped a try. Keep the full report and the existing explanations after losses. [The report already has the restart plan](https://github.com/ch-leon/nrl-sim/blob/2da8d3387072adee9bfa14883052cafa777bfe6a/src/ui/screens/matchReport.ts#L269-L310). Show the settled score immediately on skip and reduced motion. The current [count-up](https://github.com/ch-leon/nrl-sim/blob/2da8d3387072adee9bfa14883052cafa777bfe6a/src/ui/screens/matchReport.ts#L336-L345) can briefly disagree with the final margin.

**Keep BIFF, give delegating it an honest label.** I tapped **Skip** and got a draw, both men binned and a penalty to Redcliffe. [That button resolves the fight automatically](https://github.com/ch-leon/nrl-sim/blob/2da8d3387072adee9bfa14883052cafa777bfe6a/src/match/biff/dialog.ts#L210-L220). “Auto-resolve” with a one-line stakes reminder is clearer. Closing and reopening during a fight should preserve the same contest and outcome where possible. Verify [#1805](https://github.com/ch-leon/nrl-sim/issues/1805) separately from the existing reload check. A phone interruption should never be treated as a loss.

<!-- shots:biff -->

### Let the first signing become the story

Ordinary Management sold me on Koa Fonoti at fullback with **“Starts +17 on Thornwell”**. I signed him for $19,000 and renewed him for Season 2 for a $1,710 fee. At Week 16, **his twin turned up**. This is the strongest sequence I found. It gave a previous choice a life beyond the numbers.

<!-- shots:twins -->

Both visible reply cards send the brother away. The actual opportunity lives behind **See the goal**. Rename it **Review signing Koa’s twin** and show the fee and commitment up front. Keep the confirmation. [Start both in two of the next three League games](https://github.com/ch-leon/nrl-sim/blob/2da8d3387072adee9bfa14883052cafa777bfe6a/src/systems/miniMissions/twins.ts#L1-L12) and each gets [a six-point boost to his four main stats](https://github.com/ch-leon/nrl-sim/blob/2da8d3387072adee9bfa14883052cafa777bfe6a/src/systems/miniMissions/twinBond.ts#L10-L44) when starting together for the rest of the season. Let the lineup remind me before the second qualifying match.

**Be selective with interruptions.** Advancing from Week 12 to the finals stopped at Weeks 16, 18, 19, 21 and 23 for the twins, an eight-week contract warning, cameras, curfew and storm damage. Keep stops for an expiring choice, unavailable starter, first important bid or irreversible loss. Put early reminders in the weekly summary with a link and a final warning. Preserve the coach’s ability to stop for everything. Never silently choose a transfer or spend cash.

Of the [nine new stories](https://github.com/ch-leon/nrl-sim/blob/2da8d3387072adee9bfa14883052cafa777bfe6a/src/data/events.ts#L535-L639), **Everybody’s tipping us** is a model for the next batch. It follows three wins and the next result can embarrass the captain. **Grandstand seat number one** gives the building a human payoff. **The best man** is funny, but its away-bus dilemma currently moves morale either way. My proposed extension is a late arrival that changes who can start, with explicit advance warning. That is an example for later design, outside the release fixes. Don’t rush the remaining [#942 stories](https://github.com/ch-leon/nrl-sim/issues/942) into this build.

### Make a fresh Roguelite run quicker

My first pack gave me eight cards and sent me to a whole screen saying there were no extra cards available. A home-screen install reminder sat across both views. I then found eight **Opening cards** under **In play**, alongside a hand showing zero. The distinction makes sense once explained.

<!-- shots:rogue -->

When [the library is empty](https://github.com/ch-leon/nrl-sim/blob/2da8d3387072adee9bfa14883052cafa777bfe6a/src/ui/screens/rogueliteOpening.ts#L202-L227), confirm the pack where it is revealed and explain the first season’s discoveries there. Keep the library step when there are choices. Say **Opening pack · 8 left**, **Hand · 0/5** and **Active effects**. Defer installation until a quiet return to the grounds. Leave experimental short runs and preset starts out of the public introduction.

I played the Assistant Coach card, reloaded offline from the service worker and had the same seven cards left. A Management career in another slot stayed separate. That makes the mode worth keeping. The navigation repair needed to run this check is documented below.

### Give an exciting pair a playable next step

I simulated 25 fresh Local starts with the version 12 deck through five League games each. All 25 got eight opening cards. There were 100 ordinary picks and 25 Decrees, with no short or empty offers. The script played 100 distinct card IDs across those starts. **There’s enough variety.** Among 500 ordinary card slots, only 40 offered level II and six offered level III. I’d protect opportunities to improve a favourite before increasing the pool again.

Seven clubs fielded a compatible pair by the fifth game. Only one also had the [play or call needed to activate it](https://github.com/ch-leon/nrl-sim/blob/2da8d3387072adee9bfa14883052cafa777bfe6a/src/qa/rogueliteCatalogue.ts#L139-L149). The scripted coach followed a fixed purchase policy, so this measures one route. Keep the [existing pack hint](https://github.com/ch-leon/nrl-sim/blob/2da8d3387072adee9bfa14883052cafa777bfe6a/src/ui/foundingPartnerships.ts#L5-L16) and carry it onto Lineup when both players start. For example, point to the missing Cut-out play or the Coach’s Office, then acknowledge the first time the pair combines.

Separately, the Wattle Creek Magpies went 7–7, won Local at 12–2 the following year, then topped the Championship ladder three times at 11–3 without winning the finals. The same eight discoveries survived all five years and 24 save checks. I’d keep finals dangerous. After a run like that, History should be able to tell the story of a club that keeps falling at the last hurdle. One career can illustrate that tension, but it can’t establish that finals are too difficult.

## 4. What changed over four seasons

I replayed the same **36 Management careers on each build** with the repository’s League simulator. Twelve seed values for each of three scripted approaches, Australian League on Normal, missions on, Card Week off, taking the highest unlocked competition. The player club’s matches use the match sim. The rest of the league uses the faster results path. These are comparisons between scripts, with real differences in spending habits. They cannot predict the percentage of customers who will win or leave.

| Measure | [23 Dec · 351607c6e](https://github.com/ch-leon/nrl-sim/commit/351607c6e9c980aed9fd459aa00dcdec0b4bfbde) | 25 Dec · 2da8d3387 |
|---|---:|---:|
| Completed season records | 141 | 144 |
| First-season titles | 12 / 36 | 15 / 36 |
| Titles in Seasons 2 to 4 | 38 / 105 | 28 / 108 |
| In Premier in Season 4 | 13 / 33 | 8 / 36 |
| Premier titles across all years | 5 | 3 |
| Sackings | 8 | 4 |
| Forfeits | 2 | 0 |
| Regular games within six points, including draws | 42.0% | 44.0% |
| Regular games decided by 20 or more | 10.2% | 12.4% |
| Median regular margin | 8 | 8 |

**My read** is that the opener gives people a shot. Staying competitive as players turn over deserves more attention. The simple approach won three titles in Year 1 and eight thereafter on 23 December. This time it won five and then zero. It never renews stars or builds facilities. Four of the twelve coaches were sacked in Year 4. I like some consequence for neglecting a club. I’d use the season review to make it clear how to avoid that outcome.

At the other end, the optimiser won eight opening titles on each build and all three Premier titles this time. Three titles across this small Premier sample don’t justify making the [top tier harder](https://github.com/ch-leon/nrl-sim/issues/832) across the board. Track repeated titles and the seasons after promotion separately. The older build lost three later season records to early exits. The comparison spans 79 changes, with different paths through the calendar. No single change can be credited with the result.

### The economy needs a better explanation first

These are current medians except for counts. “Nine” is the rating of the strongest nine available to the script. Titles cover all four seasons at any tier. Cash is rounded to whole dollars.

| Strategy, 12 careers each | Nine, S1 → S4 | Closing cash, S1 → S4 | Titles | In Premier, S4 |
|---|---:|---:|---:|---:|
| Fill gaps cheaply, no buildings | 49.6 → 59.4 | $176,500 → $148,700 | 5 | 0 |
| Casual weekly, Paddock and late renewals | 56.9 → 73.4 | $74,128 → $306,025 | 15 | 1 |
| Improve the nine, invest and renew | 56.8 → 74.5 | $62,937 → $47,146 | 23 | 7 |

**Where I’d spend the design effort, in order**

1. **Explain last week’s money.** In the free walkthrough, $60,000 became $23,800 after spending, then $25,800 after the trial. Week 2 led with **−$34,200 net** and Mick suggested buying a Canteen. The arithmetic is correct. A new coach could think the club is losing $34k every week. Show **Purchases −$36,200 · Match +$2,000 · Bank $25,800**. Label [averaged future receipts](https://github.com/ch-leon/nrl-sim/blob/2da8d3387072adee9bfa14883052cafa777bfe6a/src/ui/screens/finance.ts#L134-L168) as a forecast. Prioritise the first drill or the next affordable action over a second sales pitch.
2. **Make the salary cap actionable.** Six of twelve casual careers hit the cap in Year 4. Across all twelve, the cap stopped a signing in 118 of 300 weeks, concentrated in those six clubs. That script buys very few facilities. It explains part of the cash hoard. [Recruit already calculates the exact shortfall](https://github.com/ch-leon/nrl-sim/blob/2da8d3387072adee9bfa14883052cafa777bfe6a/src/ui/screens/recruit.ts#L797-L838). From an empty Upgrades list, say how much room the best target needs, then link to expiring deals or an eligible cap upgrade. Keep the cash and cap separate. No automatic release.
3. **Show the cost of next season before moving up.** Put next year’s nine, unsigned starters, available cap and one recommended renewal together on the existing season review. I’d keep fees and the choice to let a star go to a bigger club. Make the replacement cost and existing contract visible at the decision. History already does a good job remembering what happened.
4. **Show when a building pays back.** The [unlock order](https://github.com/ch-leon/nrl-sim/blob/2da8d3387072adee9bfa14883052cafa777bfe6a/src/systems/unlocks.ts#L24-L35) is reasonable. Video and Physio open at Round 2 or the first qualifying win, Scout Office and Medical Bay at Round 5, Gym and Academy at Round 8. In 11 of 12 optimiser careers a signing came in Week 1. Median first Paddock purchase was Week 8. Only one bought the Scout Office in Year 1, in Week 25. Zero sent scouts that year and nine did in Year 2. That script buys the office fifth. Explain the fee discount and new intake before moving the unlock.
5. **Measure recruit value properly.** The optimiser sent 82 scouting trips. The separate Bush Bus activity found 40 players, three of whom were signed in the season counted. The earlier cohort signed 11 of 43. [These are distinct measures](https://github.com/ch-leon/nrl-sim/blob/2da8d3387072adee9bfa14883052cafa777bfe6a/src/qa/personas/missions.ts#L175-L192). Check available cap, position, rating gain and actual starts before improving the finds. The spending log alone can’t tell us what each recruit was worth.

<!-- shots:money -->

### The biggest grind risk is successful training

In the [fixed development test](https://github.com/ch-leon/nrl-sim/blob/2da8d3387072adee9bfa14883052cafa777bfe6a/src/qa/progressionReport.ts#L222-L275), a healthy 19-year-old prop first levelled in Week 3, a 25-year-old in Week 4 and a 31-year-old in Week 11, using base XP. Over three seasons their overall ratings changed by +11, +7.25 and −9.5 respectively. Keep the age curve and the squad-wide stat-point screen. Warn before a long veteran contract and make the mentor role visible. A level gained and an overall decline can happen together.

A separate drill test starts 13 players at age 25, pays the setup’s resources each week and takes every useful session. These **capacity tests** supply the buildings up front and run perfect attendance. They measure how many sessions are possible. Points are summed across the squad’s displayed stats, separate from XP.

| Setup | Weekly Protein / Electrolytes | Year 1 sessions | Drill points | Year 3 sessions | Drill points |
|---|---:|---:|---:|---:|---:|
| Paddock | 4 / 0 | 12 | 18.00 | 12 | 17.58 |
| Full level 1 setup | 13 / 16 | 90 | 135.00 | 90 | 67.19 |
| Full level 3 setup | 19 / 24 | 134 | 200.34 | 135 | 54.66 |

At the top end a diligent coach could be doing **five sessions a week** for shrinking gains. [The drill flow](https://github.com/ch-leon/nrl-sim/blob/2da8d3387072adee9bfa14883052cafa777bfe6a/src/ui/screens/drills.ts#L229-L268) clears the selected players and shows a result after each session. My first post-launch convenience change would be **Train these three again** from the result, with a fresh preview, cost, remaining bank, warning for capped players and one deliberate confirmation. Keep the short player animations and skip option. Measure actual repeated sessions before changing rewards.

Keep the three resources for now. Tie each to a next action on the payout — Protein to a drill, Electrolytes to a drill or trip, Snags to a sponsor meeting. Show the shortfall. A reserve is useful when there’s an obvious reason to save it.

## 5. Can the coach trust the tactical advice?

In Week 12 I was eighth, strength 50, playing second-placed Launceston, strength 41, in the rain. The preview said **“Tight v Compressed: countered. Fits are close.”** Then **“Try Expansive ★☆☆.”** Those labels answer two different questions — where the opponent leaves room, and whether my backs can exploit it.

<!-- shots:plan -->

**Use one sentence in plain footy language.** For this matchup I’d try “They pack the middle. There’s space out wide, but our backs are a poor fit.” Keep the option to act and the stars. Label the axes **Against them** and **Our nine**. [Fixtures](https://github.com/ch-leon/nrl-sim/blob/2da8d3387072adee9bfa14883052cafa777bfe6a/src/ui/screens/fixtures.ts#L835-L842) lists positive entries in a [fixed table](https://github.com/ch-leon/nrl-sim/blob/2da8d3387072adee9bfa14883052cafa777bfe6a/src/match/league/counterMatrix.ts#L4-L8). [Mick’s advice](https://github.com/ch-leon/nrl-sim/blob/2da8d3387072adee9bfa14883052cafa777bfe6a/src/ui/matchupRead.ts#L44-L67) filters out zero fits and sorts by fit. [Plan badges](https://github.com/ch-leon/nrl-sim/blob/2da8d3387072adee9bfa14883052cafa777bfe6a/src/ui/planFit.ts#L7-L16) label the direction Good or Risky. Drive all three from one explanation and suppress advice on a plan already in use.

**Question tested** — Does the suggested plan reliably stand out against Compressed? I ran two separate experiments at `2da8d3387`. No tuning changes. The first used identical 60-rated players. The second used generated Normal squads and a level rival, with the same 200 fresh seeds across attacks and both home and away orientations. Both held our defence at Slide and their attack at Balanced.

| Against Compressed | Flat teams, points share | Generated squads, wins | Generated squads, draws |
|---|---:|---:|---:|
| Balanced | 47.3% ± 2.4% | 48.8% | 5.5% |
| Expansive | 49.1% ± 2.5% | 49.3% | 4.5% |
| Kick-chase | 56.6% ± 2.4% | 53.0% | 6.0% |

Each cell covers 400 matches. Points share counts a draw as half a win. The ± values are one standard error. The second report lists wins and draws separately. **These are baseline samples.** There are no starred comparisons establishing a winning tactic. An advantage in one passage of play can coexist with an ordinary final score. Keep the engine stable. Before changing a counter, compare the same attack across different defences and different squad strengths. Measure more than the final result, including line breaks, errors and where each try started.

**Difficulty is a separate question.** [#1909](https://github.com/ch-leon/nrl-sim/issues/1909) reports 48.3% wins on Normal and 47.2% on Hard against level rivals across 1,200 games each. [PR #1911](https://github.com/ch-leon/nrl-sim/pull/1911) targets just Hard and was open at review. I’d keep it isolated, verify whole Hard careers on that revision and leave Normal alone. Replace “cheaper wages / dearer wages” in [setup](https://github.com/ch-leon/nrl-sim/blob/2da8d3387072adee9bfa14883052cafa777bfe6a/src/ui/title.ts#L95-L99) with [actual starting cash](https://github.com/ch-leon/nrl-sim/blob/2da8d3387072adee9bfa14883052cafa777bfe6a/src/data/financeRules.ts#L9-L15) of $90k / $60k / $45k and a short note about opponents. [League salary quotes](https://github.com/ch-leon/nrl-sim/blob/2da8d3387072adee9bfa14883052cafa777bfe6a/src/systems/cap.ts#L66-L89) don’t apply that difficulty multiplier.

## 6. Code and release evidence

### Where the code needs attention

| Priority | Finding | Smallest reliable change |
|---|---|---|
| Before demo | [WebKit’s current finals path](https://github.com/ch-leon/nrl-sim/blob/2da8d3387072adee9bfa14883052cafa777bfe6a/scripts/e2e-webkit/match/finalsTrial.mjs#L150-L181) stops at the first club form after reaching a final, or chooses replay on a semi loss. The older demo checks cover a different journey. | Extend the real two-week route through setup, saved purchase choices, decline, reload, failed unlock, restore, success and Week 2. Check the selected mode, club, player, building, money and unrelated slots. Assert what can actually be seen and tapped. |
| Before release | [The Roguelite release script](https://github.com/ch-leon/nrl-sim/blob/2da8d3387072adee9bfa14883052cafa777bfe6a/scripts/qa-roguelite-release.mjs#L47-L73) waited for an obsolete Club target and timed out. It also assumes the record is visible immediately after Continue. | Use the shared navigation helpers to reach Season → Ladder → Board on both visits. I proved this in a temporary copy. The tracked script still needs the repair. |
| Before release | The demo and ordinary club show different costs and availability. The tile test can pass while words are clipped. | Build both presentations from the same League quotes. Add checks for complete numbers, units and action labels at both landscape sizes and Larger text. |
| Next maintenance pass | [Historical board explanations](https://github.com/ch-leon/nrl-sim/blob/2da8d3387072adee9bfa14883052cafa777bfe6a/src/systems/board.ts#L216-L246) parse English phrases such as “Finish in the top”. A wording change can break a saved explanation. | Persist objective kind, target and result on new reviews. Keep the text fallback for old saves. Avoid an urgent migration. |
| Next maintenance pass | [One QA report template](https://github.com/ch-leon/nrl-sim/blob/2da8d3387072adee9bfa14883052cafa777bfe6a/src/qa/personas/report.ts#L261-L270) still says renewals are free and all potential is visible. [Renewals actually charge](https://github.com/ch-leon/nrl-sim/blob/2da8d3387072adee9bfa14883052cafa777bfe6a/src/systems/contracts.ts#L200-L216) and [scouting hides detail](https://github.com/ch-leon/nrl-sim/blob/2da8d3387072adee9bfa14883052cafa777bfe6a/src/ui/screens/player.ts#L324-L339). [The script renews separately from its purchases](https://github.com/ch-leon/nrl-sim/blob/2da8d3387072adee9bfa14883052cafa777bfe6a/src/qa/personas/policy.ts#L283-L325). | Correct the report and log renewal fees and recruit quality separately. Use actual closing balances until the spending categories reconcile. |

The regular career’s safety features deserve protection. I exited a match at 00:02 and resumed it. A forced close at 00:38 in the next watched match returned at 00:39 with 8× speed retained. The walkthrough also held an update prompt until the club returned, advanced a busy week without advancing twice, opened a previous season review and loaded an imported Season 2 career. Keep those tests during any UI simplification.

<!-- shots:history -->

### What ran

- Reviewed [the 20–25 December change range](https://github.com/ch-leon/nrl-sim/compare/159558ad46bb4681ef7e8a990fd4a03b123f7e89...2da8d3387072adee9bfa14883052cafa777bfe6a) from `159558ad4` to `2da8d3387` in an isolated checkout. **148 first-parent commits, 930 changed files, including 384 source files and 318 test files.** I focused the code review on player decisions, saves, purchases and recent changes that affect several parts of the game. I sampled the wider diff.
- Local tools typecheck and release build passed. **10,182 tests passed in 817 files** on `2da8d3387`. Two runs of the fixed player-development report produced identical JSON.
- Chromium at 844 × 390 completed **73 season steps** with zero reported failures, layout warnings or console errors. WebKit passed **four prologue checks** at 844 × 390 and 568 × 320, including two legacy checks. These repository walkthroughs use test hooks. I separately tested a release-flag commercial build through the UI without those hooks, plus free release Roguelite offline recovery. No real charges.
- Current career simulation completed **2,470 player fixtures**, including 2,016 regular games, **324 save checks** and zero reported problems. The comparison build completed 2,435 fixtures and 318 save checks. Scripted tests can’t measure enjoyment or predict purchases.
- [PR #1902 CI](https://github.com/ch-leon/nrl-sim/actions/runs/51769852504) passed all four WebKit groups and the aggregate. [Merged CI](https://github.com/ch-leon/nrl-sim/actions/runs/51773090203) passed. The WebKit shards skip on push by design. [Dev deploy](https://github.com/ch-leon/nrl-sim/actions/runs/51773090297) and [Android test APK](https://github.com/ch-leon/nrl-sim/actions/runs/51773090222) succeeded. I found no separate scheduled or manual full QA run for this merge when checked. The CI job named “unit qa” covers a subset.
- The release web build measured **1,264 KB initially** and **1,420 KB total** gzipped JavaScript and CSS, against a **590 KB total warning budget** in [the bundle check](https://github.com/ch-leon/nrl-sim/blob/2da8d3387072adee9bfa14883052cafa777bfe6a/scripts/bundle-size.mjs#L1-L16). This is a delivery-size warning. It doesn’t measure frame rate. Profile cold launch, Play Week and a busy match on the affected Pixel and an older iPhone before splitting bundles. Use the targets of 1,000 ms to enter a match and 300 ms for the longest input freeze. Compare both 1× and 2× playback. See [#1708](https://github.com/ch-leon/nrl-sim/issues/1708) and [#1626](https://github.com/ch-leon/nrl-sim/issues/1626). The [Events cleanup #1910](https://github.com/ch-leon/nrl-sim/pull/1910) was outside this test build.
- **During review**, [#1908](https://github.com/ch-leon/nrl-sim/pull/1908) landed as [b10165a84](https://github.com/ch-leon/nrl-sim/commit/b10165a8403156692a5bf90db22c9622ce575999). I inspected the 13-file diff and ran the three affected test files separately. All 21 tests passed. [PR checks](https://github.com/ch-leon/nrl-sim/actions/runs/51776137931) passed too. I ran the unmodified WebKit week-start section via a temporary runner filter. Normal motion, reduced motion and Card Week all passed at 844 × 390, including stat spending, undo and auto-spend. This preserves scroll position on redraw in Squad, Recruit, Lineup, Contracts, Kit and stat spending. It leaves the match engine, money, mode form and demo unchanged. The full walkthroughs and simulations above are on the earlier revision. Verify the fix on the affected iPhone. At the last GitHub check, the [new merge CI](https://github.com/ch-leon/nrl-sim/actions/runs/51779119572) and [dev deployment](https://github.com/ch-leon/nrl-sim/actions/runs/51779119527) still showed queued. I found no separate full QA run for this revision either.

### Phone performance on the follow-up revision

On `b10165a84` I ran both [performance paths](https://github.com/ch-leon/nrl-sim/blob/b10165a8403156692a5bf90db22c9622ce575999/scripts/e2e-perf.mjs#L1-L62) on the same Mac, in Chromium at 844 × 390, double pixel density and 4× CPU slowdown. Both used the same Week 1 match against Broken Hill in wind, seed 441270272. The native column is the bundled app’s JavaScript in that browser. No physical phone, store purchase, touch latency on a real device or sustained thermal load was tested. Other local checks were running. Treat these as a screening pass.

| Measurement | Web build | Native app build |
|---|---:|---:|
| Play Week to match | 304 ms | 287 ms |
| Longest block entering match | 159 ms | 149 ms |
| Average fps at 1× / 2× / 4× | 59.9 / 57.9 / 42.8 | 60.0 / 59.6 / 46.2 |
| Frames over 100 ms across 35 seconds | 0 | 0 |
| Skip to full time | 855 ms | 868 ms |
| Average week during grouped advances | 564 ms | 498 ms |
| Total compressed scripts and styles | 1,424 KB | 1,743 KB |

**Both passed all required timing checks.** The web size warning remained. The longest web block while advancing was 51 ms. I’d keep the current character detail and animation, prioritise 1× and 2× experience over 4× polish and repeat this exact sequence on the affected hardware. I wouldn’t reopen the recent performance work on the strength of the bundle warning alone.

### Reproduce the measurements

Use each commit’s own lockfile. The two tactical reports are included verbatim in the illustrated review. Local evidence includes the plans, results, development report and career logs. Screenshots stay outside Git.

```sh
npm ci
npx tsc --noEmit -p tsconfig.tools.json
npx vitest run --maxWorkers=4
VITE_RELEASE=1 VITE_APP_ENV=prod VITE_DEV_SETTINGS=0 npm run build
node scripts/bundle-size.mjs
VITE_RELEASE=1 VITE_APP_ENV=prod VITE_DEV_SETTINGS=0 VITE_COMMERCIAL=1 npx vite build --outDir /tmp/big-coach-commercial-review
npm run e2e:season
npm run e2e:webkit -- --prologue-only
npm run soak -- --personas newcomer,casual-weekly,min-maxer --career-mode league --missions --climb --difficulties normal --seasons 4 --seeds 12 --jobs 4 --json /tmp/league-review.json
npm run qa:progression -- --out /tmp/league-growth
npm run qa:roguelite -- --version 12 --profile career --seed 573 --out /tmp/card-review
npm run qa:roguelite -- --version 12 --profile local --runs 25 --live 25 --out /tmp/card-review
npm run balance -- --plan balance/plans/counters-matrix.json --jobs 3
npm run balance -- --plan balance/plans/experiments/20261225-compressed-advice.json --jobs 3
```

For the performance follow-up, use the same output folder on the newer revision and run `npm run e2e:perf -- --budget` followed by `npm run e2e:perf -- --native --budget` with `CHROMIUM_PATH` set.

The last balance plan is a local experiment. Its `plan.json` is included with the evidence under the second run folder. Run folders were `20261225-111930-counters-matrix` and `20261225-113243-compressed-advice`. The first covers 15 combinations and 6,000 games. The second covers 1,200 generated-squad games and a 100-game neutral control, using seeds starting at 41501.

## 7. The last release pass

1. **Fix trust first.** Correct the licence form, loss route, verdict and starting quotes. Add the combined demo test in the same changes. Keep the free test available throughout.
2. **Tighten the first session.** Offer one player comparison, a truthful first payout, a clear twin invitation and a factual match recap. Skip the empty library. Stop there if a change would put existing saves at risk.
3. **Run a blind phone test.** Give a first-time coach just “Get a club of your own and tell me about one call you made.” Observe without prompting. Can they find their club after a loss, name who they signed, predict what costs money and explain one match moment? Record time to offer, hesitations and the actual device. Cover both text sizes and interrupt a match and the offer. Use [#1328](https://github.com/ch-leon/nrl-sim/issues/1328) for that record.
4. **Decide whether the offer comes too early from that test.** I’d keep the current boundary for the first test. If players can describe Redcliffe but feel nothing for their own club, compare a version where they play their first Local trial for free and see their new signing before the offer. That changes what’s free and needs a product decision. No extra demo systems.
5. **Verify each candidate before release.** Independent review, green PR checks including all WebKit groups, separate full QA on the candidate revision, phone evidence and the relevant storefront checks. Verify old careers and ownership, consent and the published privacy page. Roll out only the platforms that pass. No release tag is implied by this review.

**My release test** is whether somebody comes away saying “I kept Koa, gave his brother a start and now I want to see what happens next.” If the first story they tell is about the club they built, the game has done its job.
