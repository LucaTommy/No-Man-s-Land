# A different war on every map

Plan, 22 Dec 2026. Nothing in the "new" columns is built yet.

## The problem

All six maps look different, but they play the same: six flags, hold more than the other side, twenty minutes. A new tank or plane does not change that. What changes it is **a different way to win**.

So every map gets three things of its own:

1. **A rule**: how you win here, or what the flags do.
2. **An event**: something big that happens during the round and changes the plan.
3. **A toy**: something you can only use here.

Shooting, squads, controls and the points at the top stay the same everywhere, so nobody has to learn the game again.

## The six maps

| Map | Rule (new) | Event | Toy |
|---|---|---|---|
| **Dustline** | **Every flag gives a power** | AC-130 for the losing side (built) | Canyons and arches to fly through (built) |
| **Operation Fjord** | **The armoured train** | Avalanches and the Bismarck (built) | Driving the train and its gun (new) |
| **Old Town** | **The front line** | Creeping artillery barrage (new) | Blow up and rebuild the bridge (new) |
| **Amber Coast** | **Oil is money** | Sandstorm that grounds aircraft (new) | Setting the wells on fire (new) |
| **Cape Anvil** | **The landing**: one side attacks, one defends | Whiteout storm (new) | Landing boats, the fort's guns (partly there) |
| **Port Meridian** | **Hot zones** that move through the city | Blackout (new) | Falling towers (built), rooftop drops (new) |

### Dustline: every flag gives a power

- **Radar Hill:** enemy vehicles show on your map.
- **The Airbase:** your aircraft come back twice as fast.
- **Fuel Depot:** your tanks come back twice as fast. It can be blown up, then nobody has it for two minutes.
- **The Quarry:** your squad can call one artillery strike every few minutes.
- **The Boneyard:** repairs vehicles that stop there.
- **Highway Town:** the closest place to spawn to everything else.

You stop asking "which flag is nearest?" and start asking "what do we need right now?"

### Operation Fjord: the armoured train

- A train with a heavy gun runs between West Station and East Station. Whoever has more people aboard drives it.
- While it stands at a place, that place is taken much faster.
- An avalanche on the track stops it until somebody clears the snow with explosives. The slides that are already built get a real purpose.

### Old Town: the front line

- Only the two places at the front can be taken, in order. The line moves back and forth like in the real war, and the whole army fights in one spot instead of six.
- Before a push, a barrage walks slowly ahead of the attackers. Follow it closely and you arrive while they still have their heads down.
- The bridge can be blown up. Engineers rebuild it under fire, or you go through the water.

### Amber Coast: oil is money

- The Oil Field, the Refinery and Platform Seven pump oil for whoever holds them.
- Your side spends it: a guided bomb, a supply drop, an extra tank, a smoke screen. Real players choose, bots only choose when no player does.
- If you cannot hold a well, set it on fire. Nobody earns from it, and the smoke blocks the view.
- Once per round a sandstorm rolls in for about 90 seconds: aircraft land or fly blind, and infantry gets its chance.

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
- **Squad orders with a reward.** Your squad gets a job that fits the map ("clear the track", "burn the well"). Doing it earns something useful, not only points.
- **A last two minutes.** When a round is close, the final two minutes count double.
- **Bots that know the map's rule.** Without this the rules are only decoration, so it is part of every step below.

## Order

| # | Step | Size | Why here |
|---|---|---|---|
| 1 | Dustline: flag powers | small | Quickest way to find out if this direction is fun |
| 2 | Old Town: front line | medium | The first map people see, and the rule is reused in step 5 |
| 3 | Fjord: the train | medium to large | Gives the avalanches a purpose |
| 4 | Amber Coast: oil and sandstorm | medium | Needs a small "spend" menu |
| 5 | Cape Anvil: the landing | large | Attack and defence, side swap |
| 6 | Port Meridian: hot zones and blackout | medium | Mostly bot movement |
| 7 | Openings, squad orders, last two minutes | medium | Easier once the rules exist |

Play each step before the next one starts. If flag powers do not make Dustline more fun, the rest of this plan should change.

## What you would need to make

- **Fjord:** a train engine and a gun wagon (models), train sounds (engine, whistle, wheels, brakes).
- **Amber Coast:** a sandstorm recording and a burning well.
- **Old Town:** a barrage falling far away, and a bridge collapsing.
- **Port Meridian:** a power cut, and a siren.

Exact file names come in `sounds/NEW_SOUNDS.md` when a step starts, so nothing is recorded that ends up unused.
