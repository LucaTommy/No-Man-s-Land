# A different war on every map

Plan, 22 Dec 2026. Every rule, the smarter bots, the openings, the squad jobs and the last two minutes are built (22 Dec); all of it still needs playing. Agreed with the player: all six rules, and **no currency during a round**.

## The problem

All six maps look different, but they play the same: six flags, hold more than the other side, twenty minutes. A new tank or plane does not change that. What changes it is **a different way to win**.

So every map gets three things of its own:

1. **A rule**: how you win here, or what the flags do.
2. **An event**: something big that happens during the round and changes the plan.
3. **A toy**: something you can only use here.

Shooting, squads, controls and the points at the top stay the same everywhere, so nobody has to learn the game again.

## The six maps

| Map | Rule | Event | Toy |
|---|---|---|---|
| **Dustline** | **Every flag gives a power** (built) | AC-130 for the losing side (built) | Canyons and arches to fly through (built) |
| **Operation Fjord** | **The armoured train** (built) | Avalanches and the Bismarck (built) | Six wagons, each with its own job (built) |
| **Old Town** | **The front line** | Creeping artillery barrage (built) | Blow up and rebuild the bridge (built) |
| **Amber Coast** | **Sabotage**: blow up their three places | Sandstorm that grounds aircraft (built) | Charges to plant and defuse (built) |
| **Cape Anvil** | **The landing**: one side attacks, one defends | Whiteout storm (built) | Landing boats, the fort's guns (built) |
| **Port Meridian** | **Hot zones** that move through the city | Blackout (built) | Falling towers (built), rooftop drops (built) |

### Dustline: every flag gives a power (built)

- **Radar Hill:** enemy vehicles show on your map.
- **The Airbase:** your aircraft come back twice as fast.
- **Fuel Depot:** your tanks come back twice as fast. It can be blown up, then nobody has it for two minutes.
- **The Quarry:** your squad can call artillery every 100 seconds: point, T, then 6. Red smoke warns whoever stands there.
- **The Boneyard:** repairs vehicles that stop there.
- **Highway Town:** your soldiers come back about a third faster.

You stop asking "which flag is nearest?" and start asking "what do we need right now?"

### Operation Fjord: the armoured train

Built. The train belongs to nobody: whoever boards it drives it, on one track across the whole map. Front to back:

1. **Front gun wagon:** a 5 cm cannon in a turret.
2. **Infantry wagon:** a machine gun, and your side can spawn there, wherever the train is.
3. **Command wagon:** the driver; points out every enemy close by. Broken, the train is slow.
4. **Workshop wagon:** heals soldiers, repairs vehicles, hands out ammunition, and repairs the train itself when it stands still.
5. **Flak wagon:** keeps aircraft away.
6. **Rear gun wagon:** a second cannon for the other side.

- Every wagon has its own health. A broken one stops doing its job until it is repaired.
- When too much is broken, the crew has to get out. After 45 seconds it runs again, for whoever gets there first.
- While it stands at a station, that station is taken faster.
- The two avalanches at the far ends can bury the track. Push through slowly, or blow the snow away.

### Old Town: the front line

- Only the two places at the front can be taken, in order. The line moves back and forth like in the real war, and the whole army fights in one spot instead of six.
- Before a push, a barrage walks slowly ahead of the attackers. Follow it closely and you arrive while they still have their heads down.
- The bridge can be blown up. Engineers rebuild it under fire, or you go through the water.

### Amber Coast: sabotage

- Each side owns three of the six places. Destroy all three of theirs before they destroy yours.
- Plant a charge in an enemy place and guard it until it blows. The defenders can defuse it.
- A destroyed place burns with black smoke for the rest of the round, so you can see across the desert how the war is going.
- If time runs out, whoever destroyed more wins.
- Once per round a sandstorm rolls in for about 90 seconds: aircraft land or fly blind, and infantry gets its chance.
- Nothing is earned or bought.

### Cape Anvil: the landing

- One side holds the coast, the other comes from the sea with a limited number of soldiers.
- Three steps: the beach, then the village and the battery, then the fort. Each step won gives the attackers more time.
- Then the sides swap. Whoever got further wins.
- A whiteout storm cuts the view to a few metres and favours the attackers for a minute.

### Port Meridian: hot zones

- Only two of the six places count at a time. After three minutes they move, and everybody races across the city.
- Helicopters drop squads onto roofs, because the streets are too slow.
- Blackout: the lights go out for two minutes. Thermal sights and lasers suddenly matter.

## Things that help every map

- **Every round starts differently.** One of three openings per map, for example "their side holds the centre" or "no aircraft for five minutes".
- **Squad orders with a reward.** Your squad gets a job that fits the map ("clear the track", "defuse the charge"). Doing it earns something useful, not only points.
- **A last two minutes.** When a round is close, the final two minutes count double.
- **Smarter bots that notice more** (asked for on 22 Dec). They should hear shots and engines, look where friends are being hit from, use cover that is really between them and the enemy, warn each other, avoid grenades, artillery and vehicles, and use ships, mortars and guided missiles well. Without cheating: only what a person could see or hear.
- **Bots that know the map's rule.** Without this the rules are only decoration, so it is part of every step below.

## Order

| # | Step | Size | State |
|---|---|---|---|
| 1 | Dustline: flag powers | small | built, needs playing |
| 2 | Fjord: the train | medium to large | built, needs playing |
| 3 | Smarter bots that notice more | medium | built, needs playing |
| 4 | Old Town: front line | medium | built, needs playing |
| 5 | Amber Coast: sabotage and sandstorm | medium | built, needs playing |
| 6 | Cape Anvil: the landing | large | built, needs playing |
| 7 | Port Meridian: hot zones and blackout | medium | built, needs playing |
| 8 | Openings, squad orders, last two minutes | medium | built, needs playing |

Play each step before the next one starts. If flag powers do not make Dustline more fun, the rest of this plan should change.

## What you would need to make

- **Fjord:** train sounds (engine, whistle, wheels, brakes), listed in `sounds/NEW_SOUNDS.md`. The model is found and in the game.
- **Amber Coast:** a sandstorm, a charge ticking, and a big fuel fire.
- **Old Town:** a barrage falling far away, and a bridge collapsing.
- **Port Meridian:** a power cut, and a siren.

Exact file names come in `sounds/NEW_SOUNDS.md` when a step starts, so nothing is recorded that ends up unused.
