# Why play one more round: levels, XP and crates

Agreed on 22 December 2026, with the changes from the first review.

## The idea

A round is fun, but nothing stays when it ends. So every round should leave something behind:

- **Right after the round:** XP, and a bar that fills.
- **This evening:** three daily orders to finish, and a crate.
- **This month:** a new rank, a skin for your favourite tank, medals on the board.

Rules we keep:

- No money and no shop during a round. Everything is counted after it.
- Rewards change how things look, never how strong they are. A new player and an old one fight on equal terms.
- Nothing is sold. Crates come only from playing.
- No punishment for staying away: no streak that breaks, no reward that disappears.

## 1. XP: everything that helps counts

XP is added up when the round ends. Attacking, helping and holding all pay.

| What you did | XP | Most per round |
|---|---|---|
| Fought the round (less if you came late) | 200 | |
| Won it | +150 | |
| Took a place | 50 | |
| Set or defused a charge | 50 | |
| Finished a squad job | 75 | |
| Defended a place, per 2 seconds with enemies there | 1 | 150 |
| Kill | 10 | |
| Kill while defending a place | +5 | |
| Assist: you hurt someone another soldier then took out | 5 | |
| Pinned an enemy down with your fire | 2 | 100 |
| Damage to an enemy tank, plane or ship, for its full health | 40 | |
| Destroyed one | 40 | |
| Repaired a vehicle, for its full health | 30 | 150 |
| Resupplied someone | 5 | 100 |
| Healed someone, for full health | 10 | 150 |
| Got someone back on their feet | 25 | |
| Drove soldiers to a place, each | 10 | 120 |
| Pointed out an enemy | 2 | 40 |

The limits stop people from repeating one easy thing all round. If you leave early you keep what you earned, without the first two lines.

## 2. Levels: a curve

The step to the next level is `400 + 60 x (level - 1)`, and from level 10 also `+ 2.5 x (level - 10)^2`. At about 800 XP a round:

| Level | XP for the next one | Rounds for it | Rounds so far |
|---|---|---|---|
| 1 | 400 | half | 0 |
| 5 | 640 | 1 | 2 to 3 |
| 10 | 940 | 1 to 2 | 7 |
| 20 | 1790 | 2 | 23 |
| 30 | 3140 | 4 | 53 |
| 40 | 4990 | 6 | 102 |
| 49 | 7083 | 9 | 168 |
| 50 | the last one | | 177 |

So the first ten levels take about seven rounds, and level 50 about 45 to 60 hours. Ranks run from Recruit to General. The numbers are a first guess: check them against real rounds.

## 3. The letter

No flashing numbers and no spinning wheels. When the round ends, a letter from headquarters falls out of the sky. You see it from your own eyes: it drifts down, you catch it, open it and read what you did, typed on paper. A new rank is stamped on it. Then you put it away and vote for the next map. Crates will be announced in the same letter.

## 4. Crates

- **You choose.** A crate holds three different items. You take one, and the other two go back into the collection.
- **Never the same item twice.**
- Three grades: common, rare, special. For each of the three places in the crate the chance is 70, 25 and 5 percent. The chances are written on the crate.
- After five crates without a rare or special item, the next one holds at least one.
- **When a grade runs out:** the chance stays the same. If you own every common item, that place in the crate is filled with a **finish** for something you already have (worn, polished, numbered), not with a rare item. So rare things stay rare to the end.
- When everything in the collection is yours, crates stop and the letter says so, until new items come.

How many crates there are:

- One for each level: 50 on the way to level 50. (Until 22 December: 30. The collection has doubled since.)
- One for every three days of finished daily orders. The days need not follow each other.

## 5. What is in them: 80 items to start, 160 since 22 December

There are two crates: 1944 and modern. You choose which one to open. An item belongs to one of them or to both, and everything can be worn in both eras.

They are mostly colours on the models we have, so no new models are needed.

| Kind | Items |
|---|---|
| Gun finishes (paint, worn metal, wood, winter white, desert) | 24 |
| Tank and car paint | 14 |
| Plane and helicopter paint | 10 |
| Ship paint | 4 |
| Vehicle signs, numbers and nose art | 10 |
| Uniform colours | 8 |
| Helmets (only if the soldier model allows it) | 4 |
| Parachute and smoke colours | 6 |

No grainy camouflage.

## 6. Mastery: by what you contribute

Each gun and vehicle has five steps, and points for it come from its own job, not only from kills. The last step gives a gold version that no crate contains.

| What | Points for |
|---|---|
| Rifles and machine guns | kills, assists, pinning down, kills while defending |
| Tanks | damage, vehicles destroyed, kills, time defending a place |
| Planes and helicopters | damage, vehicles destroyed, kills |
| Jeeps, landing boats, transport helicopters | soldiers brought to a place |
| Ships | damage, ships sunk, time near the fight |
| Medic | healing and getting people up |
| Support | repairs and resupply (and things built, once the game has building) |

## 7. Daily orders and medals

Built (`src/honours.js`, the models in `src/medal.js`):

- Three orders a day, the same for everybody: one attack or defence, one that helps others, one for a certain map. Progress stays from round to round. 150 experience each, 200 more for all three. Finished days are counted already, for the crates.
- 18 medals for one round: twelve for deeds (four revives, ten kills in one life, a kill on foot over 70 m, winning from far behind and so on) and one for a victory on each map. Bronze the first time, silver at five, gold at twenty (map medals at fifteen).
- Where you see them: a card in the battle, the deploy screen, Tab and the pause menu, a case with the real medals beside the letter, the missions board, the service record, the war room and the first picture of the lobby.
- New medal: a line in `MEDALS` and a look in `LOOK`, then take the picture again with `tools/medals.html`.

## Order of building

1. XP, levels, ranks and the letter.
2. Daily orders and medals. Done.
3. Crates with the 80 items. **Done.** The list and the rules are in `src/crates.js`, how things are painted in `src/war/coat.js`. To add an item: one line at the end of its kind in `src/crates.js`, its name in the four languages, then open `tools/crates.html` through the source server and save the new sheet as `public/crates.webp`.
4. Mastery and gold versions. **Done.** Steps, points and names are in `src/mastery.js`, the rings and the gold in `src/war/coat.js`, the arsenal page in `src/lobby/pages.js`. A new gun: one line in `GUNS` there, its name in the four languages, then open `tools/mastery.html` through the source server and save the new sheet as `public/mastery.webp`.

## Good to know

Progress is saved in the browser on that computer, like the records today. Someone could change it by hand, and it does not follow you to another computer. As rewards only change looks, that is fine for now. Accounts can come later.
