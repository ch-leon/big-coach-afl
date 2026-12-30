# 11. Make the ground tell the club's story

Take a photo from the same corner in seasons one, five and ten. The shape of the hill and the home colours should be familiar. The queue at the canteen ought to be a fair bit longer.

## The first signs · 28 December 2026

[Issue #2031](https://github.com/ch-leon/nrl-sim/issues/2031) builds on [the saved stadium](https://github.com/ch-leon/nrl-sim/pull/827). Find the club scarf on the hill rail and along the far touchline. The ground name starts on posts, rises above the Bleachers and moves onto the roof of the Covered Stand and Club Grandstand. The home gate fills the available places at each level. A quiet week can leave a lot of bare seats.

On the road, the host’s name and colours come from its club and kit. Rivals have no saved ground name or attendance figure, so the same club name goes on the stand and the existing league picture supplies the crowd. A missing ground name follows that same rule. The boards fit 24 letters, fold accents for the pixel font and shorten longer names. There’s no lettering where the font can’t render a name.

Only a fixture marked neutral gets two equal scarves, split supporter bays and no home flags. Its ground follows the competition tier where known. The [Big Tin Lid](https://github.com/ch-leon/nrl-sim/issues/954) keeps its existing home scoreboard spot after the winning season.

## From the picnic rug to the members’ gate · 28 December 2026

[Issue #2060](https://github.com/ch-leon/nrl-sim/issues/2060) uses the four existing Grandstand levels. Look just beyond the corner of the hill for a kelpie eyeing the snags, a pair of camp chairs, an esky and a shade in the club colours. Build the Bleachers and the picnic gives way to a tin gate marked MEMBERS. The Covered Stand gets glazed doors above the seats. The Club Grandstand gets a wider entrance with lamps. At a neutral final the sign reads ENTRY.

The first Premier League season that earned the club the Lid goes above the members’ entrance from the following season. A club that won in season five sees PREMIERS YR 5. A hill has nowhere to hang it. A visit, neutral game, earlier fixture or missing record can’t put it there.

Across the hill, one person joins the pie queue for every 500 through the home gate, rounding up to a maximum of seven. An extra row of seats can spread the crowd out while the same three people wait for pies. Nobody queues without a Canteen or behind closed gates. Closed gates also clear the picnic. Away and neutral grounds have no gate figure to draw a queue from.

The figures and lettering share the fixture background. Changing a name, queue length or winning season repaints it. The lamps use the existing dusk and night light maps. Moving an entrance changes the map. Changing one year to another leaves the lamps in place.

### Viewing checks

- From the same far corner, follow the scarf and nameboard through all four levels. Check the small gate against a full top row. Compare a rival win with a home title and look for daylight between the gold sign, the moving score and the Lid.
- Pan round to the striped awning. Compare a closed gate, 300 through the gate and 3,060 on the same ground. Look for zero, one and seven customers. Check the empty corner before the Canteen goes up.
- Try a long name and similar kit colours, a visit and a neutral final. At 568 × 320 in night rain, find the pie warmer and read the entrance. Return to the ball with the score bug on. Check all three pitch lengths and compare a worker painting with the same fixture painted at kick-off.

## Wider art direction

These sketches go beyond the four levels available today. Further work should keep the playing surface, camera anchors and collision boundaries clear.

| Look | Distinctive silhouette | Small detail worth finding |
|---|---|---|
| Council oval | Temporary rail, utes and open hill | A barbecue, camp chairs and a dog behind the dead-ball line |
| Local ground | Tin roof and little canteen | Painted sponsor boards and hand-operated numbers |
| Suburban fortress | Covered dugouts, branded pads, flag bay | A familiar supporter hanging a homemade banner |
| Regional stadium | Floodlight towers and electronic board | A block of travelling supporters |
| Major stadium | Upper deck, tunnel and illuminated ribbon | A genuine premiership year on the fascia |
| Grand final | Neutral entrance and split ends | Presentation stage that stays clear until the whistle |

Use actual history for years, honourees and club colours. Keep old saves playable with a neutral fallback. A bigger stand can have empty seats. Build atmosphere from real attendance before proposing a new form-to-attendance formula. Derbies and finals can change the mix only when the fixture supplies that context.

## Review

Compare a new club, a rebuilt home ground, a weak turnout, an away fixture and a neutral final at the same framing. Test names that do not fit, similar colours, a club without a title and a save from before ground improvements. Check texture reuse, front-row occlusion and day/night contrast. Coordinate [the cast](10-ground.md) and [weather](12-weather.md).

**Done when** the home ground is identifiable without the HUD, a real upgrade is visible during play, an away match uses the host's ground and nobody gets a banner for a season they never won.

[All 16 plans](README.md) · [First ten changes](README.md#first-ten-changes)
