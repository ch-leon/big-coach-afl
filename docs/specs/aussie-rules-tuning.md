# Aussie rules: every match number

The numbers in [`src/match/aussie/knobs.ts`](../../src/match/aussie/knobs.ts). Change a value there
and its row here in the same PR: `tests/match/aussie/knobs.test.ts` fails when the two disagree.
Percentages are written as whole numbers, distances are metres and times are seconds.

**From** says where a value was decided: a section of the
[match design](aussie-rules-live-match.md), the [whole-game plan](../plans/aussie-rules-whole-game.md),
`A1` for a starting value set while building that slice, or `look` for one set or moved when the shape, the pack
and the restarts were tuned by eye and by reading ([Decided while building](aussie-rules-live-match.md#decided-while-building)).
All of them are to be revisited in A2 and A8.

Try a value without editing code:

```bash
npm run aussie -- --knobs mark.attacker:34,kick.long:55
npm run aussie -- --home local --away mallee --swap 0,11 --seeds 110      # with and without a swap
```

or in the lab: `/#aussielab?knobs=mark.attacker:34`.

| Name | Value | What it does | From |
|---|---|---|---|
| `stat.baseline` | 60 | Rating the spec's percentages are written for | §5 |
| `fit.natural` | 100 | % of his stats a man brings to his own position | plan |
| `fit.related` | 92 | … to a related one (key defender to key forward) | plan |
| `fit.unrelated` | 80 | … to any other | plan |
| `height.from` | 190 | Height, cm, that adds nothing | §5.2 |
| `height.perCm` | 0.5 | Aerial and Ruck points a centimetre | §5.2 |
| `height.cap` | 6 | Most points height can add or take | §5.2 |
| `match.length` | 415 | Seconds on the clock, siren to siren. It stops from a goal to the next bounce, so this is about 7.7 minutes to watch | look |
| `match.outro` | 5 | Seconds the men are still out there after the siren | look |
| `match.lastGoal` | 2.6 | Seconds held on a goal kicked after the siren, before it is all over | look |
| `passage.deadPause` | 1.8 | Seconds held on a behind, a ball out or time | look |
| `passage.goalPause` | 3.8 | … after a goal, while they get round him and start back | look |
| `passage.party` | 3.4 | Seconds his mates stay round him before they head back | look |
| `passage.mob` | 4 | Men who get round the scorer | look |
| `passage.mobFrom` | 25 | Furthest one comes from, metres | look |
| `passage.clearOf` | 3.4 | Metres the men who have been beaten keep from the scorer | look |
| `passage.setUp` | 3 | Seconds the men are given to get back for a bounce. They pace themselves to it | look |
| `passage.resetLeast` | 1.5 | Least seconds before the bounce once the ball is in the middle | look |
| `passage.resetMost` | 6 | Most | look |
| `passage.ruckWait` | 4 | Seconds more a bounce or a throw-in waits for a ruck who is not within a metre of his place | look |
| `passage.near` | 15 | Metres from his spot a man who is not in the middle may still be at the bounce | look |
| `kick.short` | 90 | % on target up to `shortTo` | §5.1 |
| `kick.medium` | 76 | % on target up to `mediumTo` | §5.1 |
| `kick.long` | 60 | % on target beyond that | §5.1 |
| `kick.shortTo` | 12 | Metres a short kick reaches | §5.1 |
| `kick.mediumTo` | 20 | Metres a medium kick reaches | §5.1 |
| `kick.longTo` | 32 | Longest pass anyone tries, metres | §5.1 |
| `kick.pressure` | 15 | Points off a kick under pressure | §5.1 |
| `kick.perDelivery` | 0.4 | Points a point of Delivery from 60 | §5.1 |
| `kick.clearBy` | 2 | Metres clear that make a mark uncontested. The spec says 2.5 | look |
| `kick.clearMark` | 92 | % an uncontested kick is held | §5.1 |
| `kick.markFrom` | 10 | Metres a kick must travel to be a mark | §5.1 |
| `kick.missLeast` | 3 | Nearest a missed kick lands to its target, metres | A1 |
| `kick.missMost` | 7 | Furthest | A1 |
| `kick.speed` | 19 | Metres a second along the ground | A1 |
| `kick.peakShort` | 1.7 | Height of a short kick, metres. Higher gives the defender longer | A1 |
| `kick.peakMedium` | 3.2 | Height of a medium kick | A1 |
| `kick.peakLong` | 7 | Height of a long kick | A1 |
| `kick.switchAcross` | 18 | Metres across that count as a switch | A1 |
| `kick.switchGain` | 14 | Most metres forward a switch can go | A1 |
| `handball.free` | 92 | % to a teammate within `freeTo` | §5.1 |
| `handball.guarded` | 78 | % beyond that | §5.1 |
| `handball.freeTo` | 6 | Metres | §5.1 |
| `handball.most` | 12 | Longest handball, metres | §5.1 |
| `handball.pressure` | 15 | Points off under pressure | §5.1 |
| `handball.perHandling` | 0.4 | Points a point of Handling from 60 | §5.1 |
| `handball.speed` | 13 | Metres a second | A1 |
| `mark.attacker` | 26 | Share marked by the attacker. The spec says 30 | look |
| `mark.defender` | 13 | Share marked by the defender. The spec says 20 | look |
| `mark.spoil` | 45 | Share spoiled. The spec says 34, which left more marks held in a pack than spoiled | look |
| `mark.drop` | 9 | Share dropped | §5.2 |
| `mark.free` | 0 | Share that is a free kick. **0 until A3**; the spec's 7 is spread over the rest | §5.2 |
| `mark.reach` | 2.2 | Metres from the drop a man can contest it | A1 |
| `mark.stretch` | 1.6 | Metres short of a dropping kick a man can still get a hand to it when nobody is under it | look |
| `mark.halfVolley` | 60 | % he takes it on the half volley then. The rest he fumbles | look |
| `mark.perPoint` | 0.5 | Points a point of Aerial edge | §5.2 |
| `mark.most` | 10 | Most points Aerial can move | §5.2 |
| `mark.front` | 4 | Points for the front spot | A1 |
| `mark.runUp` | 3 | Points for a run at it | A1 |
| `mark.runUpFrom` | 4.5 | Metres a second that count as a run | A1 |
| `mark.extraDefender` | 9 | Points off for each extra defender | §5.2 |
| `mark.extraAttacker` | 6 | Points on for each extra attacker | §5.2 |
| `mark.spoilLeast` | 2.5 | Shortest a spoil travels, metres | A1 |
| `mark.spoilMost` | 6 | Furthest | A1 |
| `mark.setBack` | 1.7 | Seconds a man takes after a mark | look |
| `mark.playOn` | 1.2 | Seconds when he plays on at once | look |
| `mark.playOnClear` | 5 | Metres clear he needs to do that | look |
| `mark.stand` | 5 | Metres from the kicker the man on the mark stands it, at this ground's scale | A1.5 |
| `contest.lead` | 0.7 | Seconds before it lands that a ball in the air is settled, so men can leave the ground in time | A1.5 |
| `wind.kick` | 0.3 | Seconds from making up his mind to the ball leaving his boot. Comes out of `choose.think` | A1.5 |
| `wind.snap` | 0.2 | … for a snap | A1.5 |
| `wind.handball` | 0.15 | … for a handball | A1.5 |
| `wind.pace` | 0.75 | Share of his running pace while he does it | A1.5 |
| `loose.perMetre` | 10 | Points a metre closer | §5.3 |
| `loose.perPoint` | 0.5 | Points a point of Ground ball | §5.3 |
| `loose.most` | 15 | Most points Ground ball can move | §5.3 |
| `loose.reach` | 2 | Metres from the ball a man is in the contest | A1 |
| `loose.grab` | 0.9 | Metres the nearest must reach before it is picked up | A1 |
| `loose.extraAttacker` | 5 | Points for each teammate also there | A1 |
| `loose.rollMost` | 5 | Furthest a loose ball rolls, metres | A1 |
| `loose.prop` | 1.7 | Times harder a man stops and turns for a loose ball when he is about to run past it | look |
| `tackle.away` | 40 | Share handballed away in time | §5.4 |
| `tackle.spill` | 22 | Share spilled. The other three rows arrive with A3 | §5.4 |
| `tackle.miss` | 12 | % of tackles the man with the ball breaks | §5.4 |
| `tackle.reach` | 1.3 | Metres to lay a tackle | look |
| `tackle.notice` | 0.2 | Seconds from going for him to having hold of him, so the arms go out first | look |
| `tackle.lunge` | 0.9 | Seconds a tackler who got nothing is out of it | look |
| `tackle.perPoint` | 0.5 | Points a point of Ground ball over Pressure | A1 |
| `tackle.most` | 15 | Most that can move | A1 |
| `tackle.stun` | 0.7 | Seconds both are out of it | A1 |
| `tackle.prior` | 0.3 | Seconds with the ball before he can be tackled | look |
| `tackle.safe` | 0.3 | Seconds more for a man who won it on the ground in traffic, so he is seen with it | look |
| `tackle.holdLeast` | 0.5 | Least seconds he is held before the ball comes out | A1.5 |
| `tackle.holdMost` | 0.9 | Most | A1.5 |
| `tackle.drag` | 1.4 | Metres a second he drags the tackler meanwhile | A1.5 |
| `tackle.down` | 1.1 | Seconds a man taken to ground is out of it | A1.5 |
| `ruck.perPoint` | 0.5 | Points a point of Ruck edge | §5.5 |
| `ruck.most` | 25 | Most Ruck can move | §5.5 |
| `ruck.toHand` | 60 | % of won taps that reach a midfielder | §5.5 |
| `ruck.up` | 1.3 | Seconds the bounce is in the air | A1 |
| `ruck.peak` | 5 | Height of the bounce, metres | A1 |
| `ruck.late` | 1.8 | Metres from the drop beyond which a ruck does not get a hand to it when the other one is there | look |
| `shot.close` | 92 | % goal, set shot in front, inside `closeTo`. The spec says 88 | look |
| `shot.near` | 87 | … inside `nearTo`. The spec says 70 | look |
| `shot.far` | 73 | … inside `farTo`. The spec says 50 | look |
| `shot.beyond` | 42 | … beyond the arc. The spec says 28 | look |
| `shot.closeTo` | 12 | Metres | §5.6 |
| `shot.nearTo` | 20 | Metres | §5.6 |
| `shot.farTo` | 31 | Metres | §5.6 |
| `shot.most` | 38 | Longest shot anyone takes, metres | A1 |
| `shot.angle` | 24 | Points off at the tightest angle. The spec says 30 | look |
| `shot.onRun` | 7 | Points off on the run. The spec says 12 | look |
| `shot.snap` | 14 | Points off for a snap under pressure. The spec says 20 | look |
| `shot.perKicking` | 0.5 | Points a point of Kicking from 60 | §5.6 |
| `shot.behind` | 75 | % of misses that are a behind | §5.6 |
| `shot.post` | 0.4 | Metres outside the goal post that count as having hit it | look |
| `shot.back` | 6 | Metres he walks back for a set shot | A1.5 |
| `shot.walk` | 2.3 | Seconds that takes | A1.5 |
| `shot.sight` | 1.2 | Seconds looking at the goals | A1.5 |
| `shot.runIn` | 1.9 | Seconds running in | A1.5 |
| `shot.short` | 1.2 | Metres short of his mark he kicks it | A1.5 |
| `shot.lane` | 4.5 | Metres either side of the line from him to the goals that everybody but the man on the mark clears out of | look |
| `shot.runWorth` | 2.2 | Points a shot must be worth before a moving man takes it | look |
| `shot.setWorth` | 2.2 | … before a man with a mark takes it, from where he would kick it | look |
| `shot.eager` | 1 | Points a shot is worth on top of its chance, against giving it to somebody else | look |
| `choose.think` | 1.2 | Seconds before a man in space decides | look |
| `choose.rushed` | 0.7 | … with someone on him | look |
| `choose.again` | 0.5 | … after he has run on | look |
| `choose.carryMost` | 18 | Most metres carried | §5.1 |
| `choose.bounceEvery` | 9 | Metres between running bounces | §5.1 |
| `choose.pressureAt` | 3 | Metres to the nearest opponent that count as pressure | A1 |
| `choose.worthBack` | 0.4 | Points having the ball is worth on your own goal line | A1 |
| `choose.worthFront` | 4.4 | … on theirs | look |
| `choose.turnover` | 0.8 | How much of the other side's gain counts against a risky ball | A1 |
| `choose.free` | 0.8 | Points for finding a man in space | A1 |
| `choose.noise` | 0.7 | Spread of a decision, points. Higher is less predictable | A1 |
| `choose.kickLeast` | 10.5 | Shortest kick, metres. Under `kick.markFrom` it cannot be a mark | look |
| `choose.pack` | 1.6 | Points off a kick to a covered man outside the 50 | look |
| `choose.back` | 0.8 | Points off a kick that goes backward, and twice that near his own goal | look |
| `choose.homeHand` | 1.5 | Points off a handball with nobody on him … | look |
| `choose.home` | 30 | … this near his own goals, metres | look |
| `choose.giveBack` | 4 | Seconds after a kick lands before it can go back to the man who kicked it | look |
| `choose.chain` | 2 | Handballs in a row that get nowhere before he would sooner do something else | look |
| `choose.chainGain` | 6 | Metres that count as getting somewhere | look |
| `choose.chainCost` | 4 | Points off one handball more | look |
| `choose.burnt` | 1.6 | Points off a kick to the man they last kicked at and lost it | look |
| `choose.burntFor` | 45 | Seconds they remember that | look |
| `choose.bootClear` | 1.9 | Metres in front of the boot that have to be clear of opponents | look |
| `choose.bootWide` | 0.75 | … and either side of the line | look |
| `choose.line` | 28 | Long down the line when nobody is on: metres | look |
| `choose.lineIn` | 9 | … how far in from the boundary it is aimed, metres | look |
| `choose.lineWorth` | 0.6 | … and the points it is worth to him | look |
| `choose.target` | 0.08 | Points a kick into the 50 gains for each point of Aerial a key forward has over his man. **What sends the ball to a tall you swing forward** | A1 |
| `choose.handball` | 0.85 | Points a handball gives up against a kick | look |
| `choose.handballRushed` | 0.6 | … with a man on him | look |
| `shape.follow` | 0.48 | How far the whole side slides up and down with the ball, 0 to 1 | look |
| `shape.across` | 0.22 | … and across | A1 |
| `shape.deepest` | 9 | Nearest to either goal line anybody holds a spot, metres | look |
| `shape.wide` | 7 | Metres in from the boundary the wing holds his width | look |
| `shape.guardOff` | 2.2 | Metres goal side a defender stands when the ball is near | look |
| `shape.sag` | 3 | Metres further off he gets as the ball goes away. **With `guardOff`, what sets how glued the pairs look** | look |
| `shape.sagFrom` | 9 | Metres from his man to the ball before he sags at all | look |
| `shape.sagOver` | 15 | Metres over which he sags the lot | look |
| `shape.offMost` | 2.3 | Most metres one man stands off further than another. Each has his own | look |
| `shape.fold` | 0.16 | How far a sagging man folds in toward the corridor, 0 to 1 | look |
| `shape.danger` | 28 | An opponent this near goal, metres … | look |
| `shape.dangerBall` | 58 | … with the ball this near it is minded closely | look |
| `shape.dangerSag` | 0.5 | Share of the sag left then | look |
| `shape.zone` | 0.45 | How far the forwards drift back to their own spots when the ball is a long way away, 0 to 1 | look |
| `shape.zoneFrom` | 26 | Metres that counts from | look |
| `shape.lateLeast` | 0.2 | Least seconds a defender is behind what his man is doing. Each has his own | look |
| `shape.lateMost` | 0.6 | Most | look |
| `shape.fidget` | 1.6 | Metres a place moves before a man far from the ball bothers to go with it | look |
| `shape.slip` | 1.5 | Metres an attacker works himself off the nearest man while he waits | look |
| `shape.react` | 0.5 | Seconds before a defender reads a kick off the boot | look |
| `shape.read` | 0.03 | Seconds later he is to that, and to his man, for each point of Footy IQ under 60, position fit included. Sooner over it. **What makes a forward sent back cost something** | look |
| `shape.leadFrom` | 9 | Nearest a man leads from, metres | look |
| `shape.leadTo` | 42 | Furthest | A1 |
| `shape.leadLength` | 13 | Metres in a lead | A1 |
| `shape.leadLeast` | 1.2 | Least seconds in a lead | look |
| `shape.leadMost` | 1.9 | Most, before he breaks off | look |
| `shape.leadRest` | 3 | Seconds before he goes again | look |
| `shape.leaders` | 3 | Men leading at once. Without a limit ten or more were within 8 m of the ball 1.5% of the time; at 3 it is 0.2% | A1 |
| `shape.spareLeast` | 12 | The spare man back: nearest he plays to the ball, metres | look |
| `shape.spareMost` | 26 | … and furthest | look |
| `shape.spareFor` | 5 | Seconds he has the job before it can pass to another | look |
| `shape.outletOff` | 4.5 | The runner past for a handball: metres to the side | look |
| `shape.outletPace` | 4.5 | … metres a second he goes by at | look |
| `shape.outletFrom` | 16 | … furthest he comes from, metres | look |
| `shape.coverOff` | 7 | Metres goal side of the ball the second man covers from while the first one presses | look |
| `shape.pressOff` | 1.8 | Metres the first man stands off while he cannot tackle yet or is too late to stop the kick | look |
| `shape.elbow` | 1.7 | Metres men who are not in a contest keep between them | look |
| `shape.berth` | 3.2 | Metres a team-mate gives the man with the ball | look |
| `shape.shove` | 0.3 | How hard they mind, metres a second each tick | look |
| `shape.walk` | 1.5 | Slowest anybody moves to a place, metres a second | look |
| `shape.hurry` | 1.3 | How hard a man goes at the gap to his place. Higher closes it sooner | look |
| `shape.jog` | 0.62 | Share of top speed when jogging | A1 |
| `shape.run` | 0.88 | … when running | A1 |
| `pack.up` | 3 | Most men up for one ball, both sides together. With two crumbers that is five in it | look |
| `pack.front` | 2.6 | Metres in front of the drop one crumber waits | look |
| `pack.back` | 2.4 | … and behind it the other | look |
| `pack.early` | 0.25 | Seconds before it lands they go in | look |
| `pack.clear` | 6.5 | Metres everybody else keeps off a pack, a loose ball or a tackle | look |
| `pack.room` | 3.4 | A man this near one with no part in it gets out of there, metres | look |
| `pack.second` | 1.6 | The second man after a loose ball goes in only if he is this close behind the first, metres | look |
| `pack.ring` | 2.8 | Metres the second man waits off a loose ball | look |
| `throwIn.far` | 9 | Metres in from the line it is thrown | look |
| `throwIn.up` | 1.3 | Seconds in the air | look |
| `throwIn.peak` | 5.5 | Height, metres | look |
| `throwIn.least` | 1.4 | Least seconds before it comes in | look |
| `throwIn.most` | 4 | Most, waiting for the rucks | look |
| `throwIn.ruckFrom` | 26 | Metres the ruck will come for it. Further off, the nearest tall goes up | look |
| `throwIn.clear` | 9 | Metres the men not in it keep off | look |
| `freeKick.inFrom` | 1.5 | Out on the full: metres in from the line it is taken | look |
| `freeKick.pause` | 1.3 | Seconds between the whistle and the ball coming back to him | look |
| `kickIn.kick` | 15 | Shortest kick worth having from the goal square, metres | look |
| `kickIn.out` | 3.5 | Metres in front of his goal line he kicks from | look |
| `kickIn.least` | 0.6 | Least seconds before the ball is tossed to him | look |
| `kickIn.most` | 5 | Most, waiting for him to get there | look |
| `kickIn.toss` | 0.7 | Seconds the toss takes | look |
| `kickIn.look` | 1.5 | Seconds he looks for somebody | look |
| `kickIn.wait` | 5 | Most seconds he waits when nobody is on | look |
| `kickIn.steady` | 35 | Delivery he gains from having all day | look |
| `kickIn.stand` | 8 | Metres from him the man on the mark stands | look |
| `kickIn.zone` | 6 | Metres up the ground from each man kicking in that the other side sets up | look |
| `kickIn.pocket` | 20 | Metres the other side stands off the two short men in the pockets | look |
| `call.entries` | 3 | **Go long**: kicks into the 50 it lasts for | §7 |
| `call.target` | 3.6 | Points a kick in there gains for the key forward with the most on his man … | §7 |
| `call.second` | 0.8 | … and for the other one | §7 |
| `call.others` | 1.6 | … and loses for anybody else | §7 |
| `call.deep` | 3 | Metres nearer goal the first of them stands for it | §7 |
| `call.tell` | 3 | Times over what he has on his man counts, `mark.most` included, when everybody knows it is coming to him. **What makes it pay with a mismatch and cost without one** | §7 |
| `call.known` | 1.2 | … and how many more men that is worth to the other side in the pack, in `mark.extraDefender`, whoever he is. Left on all match it cost 1.4 ± 1.3 points a match over 1000 even pairs | §7 |
| `call.look` | 11 | **Slow it down**: longest he stands there with a mark and nobody he is sure of, seconds | §7 |
| `call.sure` | 78 | % on target that is sure | §7 |
| `call.steady` | 30 | Delivery a man with a mark gains from taking his time | §7 |
| `call.safe` | 1 | Points a kick he is sure of gains | §7 |
| `call.noLine` | 0.6 | … and one long down the line loses | §7 |
| `call.care` | 1.2 | Times over he minds losing it | §7 |
| `call.handy` | 3 | Metres shorter a lead is run | §7 |
| `call.home` | 30 | Men whose spot is this far from their own goal or nearer stay on their man instead of running on | §7 |
| `call.front` | 3.5 | **Extra back**: metres in front of their tall forward he plants himself | §7 |
| `call.wall` | 2 | How many more men he is worth in a pack, in `mark.extraDefender`. The man he left does the same to us at the other end, which is the price | §7 |

## Readings, 30 December 2026

**Even sides**, 300 matches (`npm run aussie -- --seeds 300`). A match is 6:55 on the clock and 7.8 minutes to watch. In it there
are 57 kicks, 35 handballs, 34 marks (6.7 contested, 1.8 big grabs), 8.3 spoils, 28 tackles, 6.5 goals, 4.2 behinds and 5.2 balls
out, 2.1 of them on the full. Each side scores 21.5 points. The longest wait for a goal is 143 seconds in the middle match and
220 in one of ten.

**Does it look right.** The same command prints these, from the first 40 matches.

| Reading | First build | Now | Aim |
|---|---|---|---|
| Glued: pairs away from the ball within 3 m of each other | 81% | 24% | under 25% |
| Gap from an attacker to his man | 2.6 m | 5.7 m | 4.2 to 6 m |
| Heap: six or more within 3.5 m of the ball, share of play | 2.3% | 0.1% | none |
| Control to disposal, middle value | 0.75 s | 1.2 s | 1.2 to 1.6 s |
| Kicks to handballs | 2.5 | 2.0 | 1.5 to 2.0 |
| Contested share of marks | 33% | 22% | 15 to 22% |
| Spoils for each contested mark | 0.8 | 1.03 | over 1 |
| Kicks that go backward | 20% | 4% | few |
| … straight back to the man who kicked it | 5.4% | under 0.1% | none |

**What a crowd would groan at**, Coolibah Flat against Mallee Towers. "Second build" is seven passages with a 75 second limit, over 20 matches; now is over 60.

| Reading | Second build | Now | Aim |
|---|---|---|---|
| Goals a match | 3.9 | 6.6 | 6 to 8 |
| Longest wait for a goal, middle match | 235 s | 142 s | short |
| Whistles for no reason a match | 1.9 | 0 | none |
| Two men handballing to each other three times or more, a match | 0.60 | 0.00 | none |
| Kicks through a man standing in the way | 4.6% | 2.2% | few |
| Kick-ins the other side scores from before it is cleared | 37% | 23% | 15 to 20% |

### The swing

Walsh, the star key defender, swaps with Hogan, the full forward, before the first bounce. 450 matches,
each played with and without the swap on the same seed (three blocks of 150, from 1, 1001 and 2001):

| A match | Without | With | Change (95%) |
|---|---|---|---|
| Our kicks into the 50 meant for the full forward | 3.96 | 5.22 | +1.26 ± 0.23 |
| … and marked by us | 1.27 | 2.36 | +1.09 ± 0.16 |
| Their kicks to their full forward, marked by them | 1.14 | 2.52 | +1.38 ± 0.16 |
| Points for | 21.2 | 25.1 | +3.9 ± 1.4 |
| Points against | 20.5 | 25.2 | +4.7 ± 1.4 |
| Margin | +0.7 | −0.1 | −0.8 ± 2.2 |

Points for and points against each rise by more than the noise in all three blocks. The margin is −3.6, −1.6 and +2.8
in the three, give or take 3.6 to 4.2: close to even. So it is a gamble for a side that needs goals, not a free upgrade.

Two things hide the price, and both will come back if they are undone:

- **A match that is counted in goals**, or stopped at each one, takes away one of their chances for every extra goal of ours. It runs on a clock.
- **Every defender reading the play equally well** leaves their full forward with only the shots his mates would have had. That is what
  `shape.read` is for.

**No swap is a bargain yet.** The same swing against the other two clubs, 250 matches each: +3.3 and −4.9 against Bay Sprinters (margin
−1.6 ± 3.0), +3.0 and −4.8 against Foundry West (−1.8 ± 2.7). Trading the two centre half spots, or a ruckman for a key forward, came to between −0.5
and −1.5, inside the noise. Every man starts where he is best, so a swap changes the kind of match more than the result. Two or three
good ones a club would need line-ups with a man out of place on purpose. That is still to do.
