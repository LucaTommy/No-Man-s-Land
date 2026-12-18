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

## The ship, in rules (decided)
- **Anchored for good, and not a vehicle.** The battleship (from the WW2 Ships pack) is a huge set piece that is the flag F: soldiers and bots stand on its deck and fight there, with cover on deck, ladders or a gangway from the water and from the dock, and walkable solids built from its decks and superstructure. Its turrets may turn and fire as scenery (aimed at the shore), but nobody drives it.
- **Capturing:** by boarding. Climb aboard from a boat or the gangway and hold the deck; the flag radius covers the deck.
- **Comeback rule (kept, simple):** the trailing team gets a faster respawn on board and the other team is told.
- **Bots:** bots board it from boats and the gangway and fight on deck.
- The animated ships are the small ones: the destroyer (torpedo boat, scaled down) and the landing transport (landing boat, scaled down).

## Models
- In the asset library: `Ship_Colonial` (large sailing ship, too old), `Ship_Cargo`, `Submarine`, `Boat_Speed`, `Boat_Fishing`, `Cannon_Naval`, `Lighthouse`, `Pier_*`, `Dock_Wood`, `Crane_Docks`, `Bunker_*`, `Trenches_*`.
- **Added by you:** `Assets/WW2 Ships` (CC BY 4.0, by winyunq, AI-generated, credit and note changes): battleship, battlecruiser, cruiser, destroyer, frigate, carrier, landing transport, submarine. Rigged versions have separate yaw and pitch nodes per turret and muzzle, wake and smoke points, so guns can really aim. Bow along +X, metres, the battleship is 250 m long: scale it to about 100 m.
- Credit them in the game and the repo.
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

- **A modern map with ships (reminder):** a later modern map will also be fought on water. The WW2 pack has nothing truly modern; the *frigate* and the *carrier* are the closest and can be kept for it, repainted grey with modern guns and missile boxes. Look for modern hulls (patrol boat, corvette, landing craft) when that map starts. The boat physics and water built for Cape Anvil are shared, so only the models and weapons change.
