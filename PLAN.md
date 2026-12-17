# No Man's Land: plan (rewritten 17 December)

Old long plan kept in `docs/PLAN_old.md` (siege, raid, battle royale, loadouts, skins). Parked on purpose.
Other files: `docs/HOSTING.md` (how to publish), `sounds/SOUNDS_REWORK.md` (sounds to make), `docs/modern-vehicles/*.jpg` (vehicle pictures).

## The game: three modes
1. **War 32 vs 32** (main). Built: foot, jeeps, tanks, planes, squads, flags, rounds, prone, vault, roll, slide, revive. Tested by you: planes with mouse and touchpad.
2. **Deploy / Story** (the Depot, reworked). Talk after War is finished.
3. **Third mode:** later, when the game has grown.

## Roadmap
1. **Fix list** (below) and balance.
2. **Online** (must). Lobby on your laptop, friends join, bots fill empty slots. Order: lobby server, two players in one match, vehicles/planes/flags for guests, hosting. Plan: docs/ONLINE.md (browser to browser, no tunnel). **Steps 1 and 2 of 6 (several humans in one war, two windows on one laptop) BUILT, 17 December, tested by the user. Step 3 (a link for a friend) built, switched off: PeerJS refuses it, our own meeting point on Cloudflare is suggested.** Friends who are invited stay on one team, strangers from matchmaking are spread at random.
3. **Technical:** performance pass, maps as data files, in-game map editor (mostly for the story, but needed).
4. **War, old era: 3 maps** (now: The Front). Ideas below.
5. **Sounds:** variations, then the sound study (`sounds/SOUNDS_REWORK.md`).
6. **Modern War 32v32:** new weapons, vehicles, missiles, guided missiles, 3 maps.
7. **Story** (after War, done carefully).
8. Name for the public release (you decide later). CrazyGames later: size, loading, SDK.

## Fix and feature list (your notes, 17 Dec)
Bugs
- FIXED 17 Dec: two house models stood up to 2 m beside their collision box.
- FIXED 17 Dec: AI circling (route finder sent people back from half-blocked squares; close fights no longer orbit).
- FIXED 17 Dec: nobody on the ground attacks you from off your screen; crews and soldiers no longer notice what is behind them unless it is close or shooting.
- FIXED 17 Dec: gun recordings with several shots are cut to one when the game loads them.
- CHANGED 17 Dec: grenades reach 20 m (was 26), less when crouching or lying, slower arc. Range = REACH in src/war/player.js.
Gameplay
- BUILT 17 Dec, waiting for test: AI awareness. Bots hear shots and running feet (not creeping), call out enemies to their squad, leave cover when hit from the side, look over their shoulder; tank crews turn to whoever hit them.
- BUILT 17 Dec, waiting for test: fallen soldiers leave health (medic), grenades (assault) or ammunition (support, scout). Walk over it to take it; bots use it too.
- BUILT 17 Dec, waiting for test: one revive per life, for everybody.
- BUILT 17 Dec, waiting for test: support and medics repair vehicles (hold R next to it); AI crews repair when nobody is shooting at them.
- BUILT 17 Dec, waiting for test: Steve. One bot with the same body and guns as anybody and a much better head. Every round: your squad, elsewhere in your army, or the enemy.
- Balance pass (guns, classes, vehicles, tickets).
UI
- UI scale for different screens and devices.
- M map in 3D (tilted terrain with flags and units; the flat one stays as an option).
Rework later: sounds (see file), animations (small tweaks only).
Done 17 Dec: guns renamed (no real brand names), build works in a subfolder, GitHub Pages workflow added.

## Old era maps (3)
1. **The Front** (now): hills, town, river, trenches.
2. **Harbour Town:** sea, docks, destroyers and gunboats; ships are vehicles (patrol boat, cargo ship as a base).
3. **Desert Road:** long open ground, convoys, planes matter.
4. Optional **Winter Forest** instead of one: snow, fog, tanks in tree lines.
New old-era vehicles worth adding: WW1 rhomboid tank (you have it: Military_009), biplane (Aircraft_032), armoured car, half-track, truck for troop transport, destroyer.

## Modern War: vehicle shortlist (pictures in docs/modern-vehicles)
From `Assets/Vehicles`, what we already own:
- **Main battle tank** Military_001: fast, armoured, guided shells.
- **8-wheel IFV** Military_002: cannon, carries squad.
- **Missile carrier APC** Military_003: launches guided missiles at tanks and planes.
- **Armed SUV** Military_006 and **Humvee** Military_010: fast scout, machine gun.
- **Rocket SUV** Military_011: unguided rocket barrage.
- **Trucks** Military_004/005/007/008: supply (ammo, repair), spawn point.
- **Jet** Aircraft_010 and **stealth fighter** Aircraft_015: guided air-to-air and air-to-ground.
- **Attack helicopters** Aircraft_012 and 020, **transport** Aircraft_009 and **tiltrotor** Aircraft_006.
- **Stealth bomber** Aircraft_016, **flying wing** 013/014 and **stealth strike** 018/019.
- **Airship** Aircraft_007 as a map boss.
- **Ships:** patrol/frigate Ship_001, speedboats 007/009/010/013, inflatable boat 011, jet ski with gun 015, submarine 006, cargo ship 002.
**Must have (asked 17 Dec, modern era only):** flyable helicopters, flyable jets, and **flares**: a key drops burning decoys that pull guided missiles away; limited salvos, a warning tone when a missile locks on, AI pilots use them too.
Ideas to surprise: guided missile you steer by camera (one at a time), laser designator by the scout, anti-air flak vehicle, drone you throw and fly, mine-laying truck, helicopter you can leave while hovering, ship deck guns, landing boats.
Factions for the modern maps: two fictional armies, so no real countries or logos.
Modern maps (3): **Coastal city** (sea, bridges, ships), **Mountain pass** (helicopters, tunnels), **Airbase and desert** (jets, hangars).
New modern guns also need renaming and new sound lists (written before we build).

## Hosting
Live at tommi.ink/No-Man-s-Land, repo LucaTommy/No-Man-s-Land. How to update and fix: `docs/HOSTING.md`.

- BUILT 17 Dec, waiting for test: balance. Simulated rounds: sides 28 to 27 wins, classes even away from the camera. Grenade range (20 m) approved by the user.
- BUILT 17 Dec, waiting for test: the interface scales with the window (src/fit.js, drawn for 1440 x 810), and the M map and the deploy map are a 3D model (src/war/diorama.js).
- BUILT 17 Dec, waiting for test: performance (src/weld.js shares corners, only map squares near the camera are in the scene, Pace in src/fit.js lowers and restores sharpness) and maps as data files (src/war/maps, see its README.md; war.html?map=<id>). The M map now lies straight along its long side.
- BUILT 17 Dec, waiting for test: death screen (who, with what, their health left, your life in numbers, the camera goes to them; Space skips).
