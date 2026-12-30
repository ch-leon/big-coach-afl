# Win and miss cards

Status: built. The look was approved on 24 December 2026. Raised by a coach on 24 December 2026: they lost
their first Open Cup tie, had forgotten it was a knockout, and nothing but the match
report said they were out or what the prize was.

**The rule.** When the club wins something, or loses its shot at something, one card says
what it was and why. Won is gold and the prizes drop in. Missed is grey: each prize shows
in full colour for a beat, then goes grey and struck through.

## Where it shows

| Moment | Where | Won | Missed |
| --- | --- | --- | --- |
| Open Cup tie | Full-time card and match report | Prize money, supporters, gear or the trophy, and the week of the next tie | "Out of the Open Cup", the score margin, that it's a knockout, and the money, supporters and trophy that went with it. Money already won is named as kept |
| League final lost | Full-time card and match report | As before | That one loss ends the season, the title prize and the title |
| Forfeited cup tie | Card on the grounds | Through, with no prize (a walkover pays none) | Out, and why |
| Mission back | Card on the grounds | What the player brought back, and his line | A player called home gets the toast he always had |
| Mini mission finished (a "goal" on screen) | Card on the grounds | The skill or reward, such as the documentary's fee and supporters | Why it ended, and what was on offer |
| Mick's contests, once the player is home | Card on the grounds | The purse, any gear and his XP | The score, and the purse, gear and title he missed. His camp XP is named as kept |
| Skills Camp | Card on the grounds | XP and stat points | Why he couldn't go, and the XP |
| Supporter milestone | Card on the grounds | The Snags, and the head count that earned them | |
| New gear from a long injury or a League title, or from a sponsor signed over a Long Lunch | Card on the grounds | The item, where it came from and what it does | |
| A star leaves after you turned down a [rival's bid](career-competitions.md#rival-bids-for-your-star) | Card on the grounds, next season | | Where he went, why, and the fee you said no to |
| Sponsor signed at a sit-down | The signing receipt | The same gold card, over the pay and perk lines | |

Gear that comes with a cup tie, a mission, a contest or the minor premiership shows on that
card, not twice. News still records everything.

## Now open

Status: decided and built, 29 December 2026. A coach built a Coach's Office and couldn't tell what it had opened.

The same gold card says what the club can now do, with one button that goes there:

| What opened | Tiles | Button |
| --- | --- | --- |
| A new building | Its match calls, drills, sponsor signs, scouting trips, supporter days and missions | See calls, Open Recruit, Open Sponsors, Open Supporters or Open Drills |
| Coach's Office at level 2 or 3 | The calls that level opens | See calls |

These come when a week settles, one a week at most, in this order:

| What opened | When | Button |
| --- | --- | --- |
| Events: Skills Camp, Break the Line, the Open Cup and missions, on one card | Week 4, the first week any of them can be entered | Open Events |
| Set plays | League round 4 | Open Plays |
| New buildings the club may put up | When they open; several share a card | Open Build |
| Raising the salary cap | The first week in the Championship, before it is played | Open Finance |
| A player's [special](specials.md), by name | A man in the nine has one | Open Lineup |
| The first sponsor who comes to the club | Ready to sit down, with a Sponsor Board up | Open Sponsors |
| Camp Week | The club can pay for one | Open Squad |

The second table was picked on 29 December 2026: the first cards were liked, and the coach asked for them wherever a feature opens.

- **One a week.** The first in the list that is ready shows; the rest wait for later weeks. Events leads because its entries close. A prize card and one of these can share a week. A building or an upgrade the coach has just paid for always gets its card.
- **Only what is news.** Something the coach has started using while its card waited gets none. A career already under way when these arrived counts everything open then as shown.
- What has shown is kept in the save, in `settings.openingsSeen`, so a reload never replays a card.
- The card takes the place of the office upgrade's toast, and of the toast of the one sponsor it names. Any other sponsor who turns up, or one whose card has to wait its turn, still gets a toast at once. News keeps every sponsor's line.

- The Academy and the Medical Bay open nothing to tap, so they keep the plain toast.
- A new building's card comes up as the building lands. It carries **Undo build**, and the five seconds wait while the card is up.
- No other upgrade gets a card: nothing new opens to tap.
- No card for stat points or gear (the payout and the prize cards have buttons to them), Finance, Contracts or BIFF.
- Finance and Contracts are always open, so their notices stay toasts. Card Week careers build and hire from cards and get none of these.
- The They've Got a Song Now milestone's card also names the Razzle coach and Karaoke Night.
- The code is `src/ui/nowOpen.ts`.

## Before the match

An Open Cup tie says it's a knockout in four places: Play Week ("Cup knockout · away"),
the next-match preview ("On the line"), the match intro (Mick's line has the prize), and
the first line of the cup's entry terms. The prize quoted is the one the tie pays.

## How it behaves

- Cards on the grounds open once, after the week is saved and before the week's payout.
  Reloading never replays one.
- The money, Protein, Smarts and Snags totals wait behind the card, so the payout's coins still
  count them up. Going to a screen from the card shows the new totals straight away.
- Test builds can skip several weeks. The skip isn't interrupted, and missions, mini
  missions and forfeited ties from it open together on one card when it stops. A cup tie
  played during the skip isn't on that card. Player builds have no multi-week skip.
- Escape, Android's Back or a tap outside closes the card.
- A finished mini mission shows a prize only when the save records that it was given.
- It waits for a match, another dialog, an open screen, the ⚙ or More menu, or the tutorial to finish.
- Cards from the season's last week wait behind the season review and the league choice, and
  open on the grounds once the next season starts. Opening another career drops them.
- With Reduce Motion the card is still, and says the same things.
- Nothing about prizes, odds or the save changed. The card reads receipts already saved.

## Building on it

`src/systems/rewardMoments.ts` turns saved receipts into a `RewardMoment` (title, reason,
prizes) and has no DOM. `src/ui/rewardMoment.ts` draws it. To add a moment, return it from
`settledMoments`, or put `rewardMomentEl` on a card that's already open.

## Left as toasts

- Boot deal and White Boots money, which can land most weeks.
- A sponsor becoming available, which is a chance and not yet a reward.
