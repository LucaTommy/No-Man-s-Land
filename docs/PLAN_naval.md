# Next old-war map: the island and the ship (plan, nothing built yet)

## The idea
A 1944-style map where two armies fight over a piece of land and one big ship. Vehicles: **one tank, planes, ships**. Fictional factions, as everywhere.
Working name: **Cape Anvil** (an island with a fort, a village, a beach landing and a dock, and a battleship anchored off the coast).

## What Battlefield 1 does that we can borrow
(From a Haiku research pass. Sources were thin: the wiki was blocked, so treat the numbers as soft.)
- **The big ship is a comeback tool.** In BF1 the Dreadnought appears for the team that is losing by about 50 points, and the other side gets an alert. We copy that: the ship does not sit idle for the leaders.
- **Seats, not one driver.** The Dreadnought has artillery seats with explosive shells; the rest of the crew spawn on it. We copy that: one captain, two or three gunners.
- **Staged damage with alerts** ("part damaged", "destroyed") and a big reward for sinking it. The wreck stays as cover.
- **Counters are different for each threat:** planes and torpedo boats against the ship, AA and fighters against planes, mines, rockets and rifles against the tank. Nothing is unbeatable.
- **Flags that reach into the water** (Empire's Edge): a boat near a flag on the shore helps capture it, but only a limited reach (about 100 m).
- **Landing beaches (Cape Helles):** wrecks and obstacles on the approach give cover; landing craft are the favourite target.
- **Tanks are fragile at the tracks and guns,** bullets bounce off, trenches can trap them. Light tanks die to anti-tank rifles.

## Layout
Size 1280 x 960 again, the sea on three sides, reusing the coast code written for Port Meridian (coast polygon, shallow and deep water, islands).

| Flag | Place | What it is |
|---|---|---|
| A | The Beach | landing beach, wrecks, hedgehogs, trenches; the Iron Pact side's way in |
| B | The Fort | on the cliff, bunkers, wire, a coastal gun |
| C | The Village | the middle of the island, stone houses, a church, orchards |
| D | The Dock | piers, cranes, warehouses; boats spawn here |
| E | The Ridge | hill with an observation post and trenches |
| F | The Ship | the battleship at anchor; boarding a boat and reaching its deck takes the flag |

- West headquarters at sea (a carrier-less fleet anchorage: a transport ship with a landing craft); east headquarters in an inland camp. Alternative: both armies start on opposite coasts and the middle is the island.
- The ship sits off the south coast within reach of the Dock and the Beach.

## Vehicles
- **Tank:** one per army, easy to drive (as now), in a spawn at the headquarters. Counter: rockets, mines, rifles.
- **Planes:** as in the 1944 war (fighter, bomber, attack plane); two per army.
- **Ships (new):**
  - **Landing boat:** carries a squad from the anchorage to the beach; one machine gun.
  - **Torpedo boat:** fast, torpedoes for the ship, a cannon; two per army.
  - **The battleship:** one, owned by the team that holds F or by the losing team (see below). Main guns, secondary guns, flak. Staged damage: guns, engines, hull.
- **Water in the engine:** boats read the sea level and shore from the existing coast data. They float on it, turn with the same arcade feel as the tank, and cannot leave the water.

## The ship, in rules
- Starts **neutral and anchored**; its flag F is captured like any other (by standing on the deck or by a torpedo boat staying near).
- Whoever **holds it** can crew it: captain steers slowly, gunners fire. It never leaves its anchorage in the first version: it is a fortress that shoots, not a vehicle you race.
- **Comeback rule:** if one team trails by about 50 points, its gunners get a faster reload on the ship's guns and the other team is told ("The battleship is in action").
- **Damage:** three sections (guns, engines, hull). Planes' bombs, torpedoes and tank shells hurt; rifles do nothing. Sinking it: the flag turns neutral, big points, the wreck stays in shallow water as cover.
- **Bots:** crews take the ship when they hold it; torpedo boats go for the ship if it is the enemy's, otherwise for boats and the beach.

## Models
- In the asset library: `Ship_Colonial` (large sailing ship, too old), `Ship_Cargo`, `Submarine`, `Boat_Speed`, `Boat_Fishing`, `Cannon_Naval`, `Lighthouse`, `Pier_*`, `Dock_Wood`, `Crane_Docks`, `Bunker_*`, `Trenches_*`.
- **Missing:** a 1944 warship and a landing craft. Needs a model from you (like the Flakpanzer), or I can build a low-poly one from pieces (hull, deck, turrets).
- No ship sounds: I will list what to record (ship engine, big naval gun, torpedo launch, water splash, horn, sinking).

## Order of work
1. Boats on water: a driving test boat, coast collision, wake and splash effects.
2. The map file and builder (coast, beach, fort, village, dock, ridge, island fortifications).
3. Torpedo and landing boats with bots driving them.
4. The ship: model, seats, sections, capture rule, comeback rule.
5. Balance pass, then a lobby card for the map.

## For the modern war (separate, later)
- **APC:** six seats (driver, gunner, four riders who can fire from the sides), a cannon or heavy machine gun, armour between jeep and tank. It carries a squad to a flag. Lives in the same vehicle list; models to pick from the modern vehicle sheets in `docs/modern-vehicles`.
- Still open from before: modern anti-air at the headquarters, a shoulder-fired missile, the thermal battery in the HUD, L and K in the controls list.

## Questions for you
1. Do you have a warship model for the old war, or shall I build a low-poly one?
2. Boarding to capture the ship's flag: climb up from a boat, or just stand close to it?
3. Should the ship be able to sail, or stay at anchor for now?
