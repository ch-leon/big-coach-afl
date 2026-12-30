# 15. Tell the little stories between plays

After a dropped bomb the fullback has his head down. His captain goes across, gives him a pat and points back to where he needs him. The whistle goes and they're ready. The match has taken no longer.

## First useful build

Reserve the first pass for two moments with clear owners and spare time. Let an outgoing substitute acknowledge the incoming player if they actually pass each other. Let the captain offer an encouragement after an error when both players are free and close. Use the real interchange IDs and captain on the field. A missed meeting becomes a glance or a nod. Do not move either player's match position to stage a handshake.

## First pass · 28 December 2026 · [#2033](https://github.com/ch-leon/nrl-sim/issues/2033)

When the ref calls play back after a handling error, the skipper can put a palm out and get a nod from the bloke who dropped it. The match remembers who made the mistake through advantage and checks who's leading the side as the scrum forms. Both must be free, within six metres and able to see each other. The exchange lasts at most a second and ends when the scrum binds.

At the gate the man coming off can wave back once his replacement is visible. An injury, a forced swap away from the gate or a change in the sheds gets no wave. Both scenes use the existing 88 px match art and leave the players' feet, the clock and the next decision alone. Reduce Motion leaves them out.

Try `?artTrial=88#lab?seed=2&tick=3741` with the default sides for the skipper's gesture. For the wave, start the same match with `?artTrial=88#lab?seed=2&legs=late` and look towards the benches during the early interchanges.

## Under the posts and at the whistle · 28 December 2026 · [#2070](https://github.com/ch-leon/nrl-sim/issues/2070)

**Decision.** Use the six beats of the kicker's existing routine. One defender raises a palm to his mate, gets a glance and a nod back, then points towards the kicker. Both look back at the kick and lower their hands before the run-up. Pick two neighbouring lanes near the posts. Both players must be free, 2½ to six metres apart and clear of the kicker. If one gets too close to him, both give way. A penalty shot, the strike and the judges' signals get the pitch to themselves.

At the last whistle a winner waves to the hill and a second can clap. Across from them a beaten player folds onto one knee, wipes his brow and pushes himself up. Use the final score and players in the existing camera shot, favouring those with room. The main gestures land about a second into the usual wait for the card. Everyone is up before the walk off. A draw stays quiet. A held-up pile keeps its own picture. When Skip returns a score without the final players, keep the existing group reactions.

On the run out a captain with a free hand can wave in stride. Use the captain named on the team sheet, with no stand-in. These scenes are for the 88 px players with motion enabled. They use the time and ground the match already gives them, including at ×4. A tap can still bring the card straight up.

### Watch with names off

- Open `?artTrial=88#lab?seed=3&tick=6594` with the default sides. Watch the grey shirts by the posts at 6604, the turn at 6608 and the strike at 6624. Try `?artTrial=88#lab?seed=5&tick=6221` for the other end.
- At seed 1, tick 3289, one defender is too close to the kicker. At seed 4 a defender is in the bin at 801 and the pair are twelve metres apart at 8074. No call in any of these pictures.
- Play through `?artTrial=88#lab?seed=1&tick=7985`. At 7992 the clock stops on 19–6. Watch the wave, the two claps and the player getting back up. Compare seed 2 at 10880 for an away win, seed 4 at 8612 for a draw and seed 5 at 9239 for a held-up finish.
- In a phone-sized career check, the managed side won 14–4. In a separate Grand Final with earlier rounds set up, the side lost 15–18. The card showed runners-up and the report confirmed the three-point loss.

## Later ideas

| Window | Later possibilities | End immediately on |
|---|---|---|
| Before kickoff | Rookie looks up, prop loosens shoulders, kicker settles | Skip or real restart |
| Ruling or scrum | Trainer with water, half directing the next play, referee dismissing a complaint | Whistle or next choice |
| Bin or injury | Shaking head on the walk off, a teammate helping a player up | Actual removal or restart |
| Conversion | Passer acknowledged, kicker takes his own familiar steps | Strike or skip |
| Full time | Veteran takes a final lap | Report or exit |
| Premiership | Real winning squad, trophy, coach and a quiet shot of the runners-up | Continue or skip |

Build on `runOn.ts`, `walkOff.ts`, `tryMob.ts`, the interchange exit picture and the existing honours data. The sport already has run-outs, walk-offs and scorer reactions. Protect the time available to those actions. A retirement scene needs a confirmed retirement. A trophy lift needs the recorded winner and actual squad, including bench players and the right captain.

**Done when** both first scenes read with names hidden and disappear cleanly at the next action. Compare normal, fast, skip and reduced-motion paths. Test a replacement captain, no partner in reach, a repeated fixture after resume and a final lost by the managed side. No added pause, hidden controls or premature screen change.

[All 16 plans](README.md) · [First ten changes](README.md#first-ten-changes)
