# Everything the new assets need (estimate, 21 Dec 2026)

One list for the 19 new guns, the 15 new vehicles and the two new maps. "Have" means the game already has something close that can be reused. Sounds are only listed, never made in code: you generate them, I wire them in. Sizes are guesses.

Priority: **A** = needed before the thing can be used, **B** = makes it feel right, **C** = nice to have.

---

## 1. Sounds you would need to generate

Sounds the game already has (shots for AKM, M4A1, M249, MG 42, PKM, Barrett, Enfield, Panzerfaust, RPG; mag in/out, bolt, dry fire, shell drop, casings, jets, bomber engine, CIWS, missile launch, AA tank, helicopter "buzzard" and "wasp") are reused wherever they fit. Same file can serve several guns, with a small pitch change in code.

### 1a. Gun shots (one each; two variants where marked)

| Sound | For | Pri | Notes |
|---|---|---|---|
| `qbz192_shot` | QBZ-192 | A | Modern assault rifle, crisp. Could reuse M4A1 at first |
| `akb15_shot` | AKB-15 | A | Heavier crack than the AKM |
| `troy_par_shot` | Troy PAR | A | 5.56 rifle, close to M4A1; reuse is fine |
| `ba50_shot` (+2 variants) | BA-50 | A | .50 sniper: huge boom plus tail; Barrett's may do |
| `mrad_shot` (+1) | MRAD | A | .338 sniper, sharper than the Barrett |
| `sks_shot` | SKS bullpup | B | Mid-power rifle |
| `m240b_shot`, `m60_shot` | M240B, M60 | A | Belt-fed 7.62, slow rattle, loopable |
| `rpd_shot`, `rpk_shot` | RPD, RPK | B | Lighter 7.62x39 LMG sounds |
| `ultimax_shot` | Ultimax 100 | B | Light 5.56 LMG |
| `m134_spin_up`, `m134_fire_loop`, `m134_spin_down` | M134 minigun | A | Three parts: the whine is the whole weapon |
| `panzerfaust3_launch` | Panzerfaust 3 | B | Modern, quieter backblast than the WW2 one |
| `chauchat_shot`, `lewis_shot`, `madsen_shot` | old LMGs | B | Slow, clanky WW2 automatic fire |
| `dp28_shot` | DP-28 | B | Soviet WW2 LMG |
| `bren_shot` | Bren | B | Steady, deeper than the Lewis |
| `smle_shot` | SMLE Mk III | B | Bolt-action; Enfield's may do |

### 1b. Gun handling

| Sound | For | Pri |
|---|---|---|
| `drum_in`, `drum_out` | Chauchat/Lewis/DP-28 pan mags, RPD drum | B |
| `belt_box_open`, `belt_feed`, `belt_box_close` | M240B, M60, RPD, M249 | A |
| `top_cover_open`, `top_cover_close` | M240B, M60, Bren-style covers | B |
| `bolt_cycle_heavy` | .50 and .338 sniper rifles | B |
| `rocket_load` | Panzerfaust 3 | C |
| `minigun_ammo_feed` | M134 | C |

### 1c. Vehicles

| Sound | For | Pri | Notes |
|---|---|---|---|
| `bradley_engine` (loop, idle + revving) | Bradley | A | Diesel tracked, lighter than a tank |
| `bradley_cannon`, `bradley_coax` | Bradley | A | 25 mm autocannon burst, coax MG |
| `bradley_tow` | Bradley | C | Missile launch; reuse `missile_launch` |
| `vickers_engine` | Vickers Mk7 | A | Heavy modern tank, turbine-ish |
| `vickers_cannon` | Vickers Mk7 | A | Big modern tank gun |
| `t62_engine`, `t62_cannon` | T-62 | A | Older Soviet diesel, rougher |
| `btr82_engine` (wheeled), `btr82_cannon` | BTR-82 | A | 30 mm gun, wheeled engine |
| `leichttraktor_engine`, `panzer3_engine`, `tiger_engine` | old tanks | A | Three different WW2 petrol engines; Tiger the deepest |
| `leichttraktor_gun`, `panzer3_gun`, `tiger_gun` | old tanks | A | 37 mm, 50 mm, 88 mm: three sizes of boom |
| `tracks_clank` (loop) | all tracked | B | Metal track rattle; may exist as `Vehicles/` |
| `a10_engine` (twin turbofan) | A-10 | A | Whine, not roar |
| `a10_gau8` | A-10 | A | **The "BRRRT".** The most distinctive sound in the pack |
| `a10_flyby` | A-10 | B | |
| `su30_engine`, `su30_afterburner`, `su30_flyby` | SU-30 | A | Can pitch-shift the `jet_` ones; real recording sounds better |
| `wyvern_engine`, `wyvern_flyby` | X-02 | B | Futuristic jet; made-up, so any style |
| `ac130_engine` (four props) | AC-130 | A | Heavy turboprop drone, loopable |
| `ac130_25mm`, `ac130_40mm`, `ac130_105mm` | AC-130 | A | Three guns, each a distinct sound (the tension of the vehicle) |
| `ac130_radio` | AC-130 | B | Crackle "cleared hot / shot out" lines, only if you want voice |
| `blackhawk_rotor` (loop) | Black Hawk | A | Heavy chop, reuse `buzzard_engine` at first |
| `blackhawk_minigun` | Black Hawk door gun | B | Reuse M134 sounds |
| `ka52_rotor` | Ka-52 | A | Coaxial rotors: sharper beat |
| `ka52_cannon`, `ka52_rockets` | Ka-52 | B | 30 mm gun; rocket pods can reuse `air_rocket` |
| `landing_gear_down`, `landing_gear_up` | all aircraft | B | Hydraulic whine and thunk |
| `touchdown_tyre` | planes | C | Tyre chirp |
| `bismarck_main_gun` (+2) | Bismarck | A | 38 cm shell, the loudest thing in the game |
| `bismarck_secondary` | Bismarck | B | 15 cm guns; reuse `leviathan` partly |
| `bismarck_engine` | Bismarck | B | Deep ship engine drone |
| `typexxi_engine`, `typexxi_diesel`, `typexxi_sonar_ping`, `torpedo_launch` | Type XXI | B | Hull creak, pings underwater |
| `ship_horn` | ships | C | Used for the Bismarck arrival |
| `water_splash_big` | Bismarck shells, swimming | B | Probably partly exists |

### 1d. Modes and interface

| Sound | For | Pri |
|---|---|---|
| `bismarck_arrival_sting` | event: the battleship arrives for the losing team | B |
| `ac130_inbound_warning`, `ac130_call_in`, `ac130_leaving` | AC-130 flow | B |
| `camera_thermal_hum`, `camera_zoom_tick` | AC-130 camera | B |
| `operation_zone_captured`, `operation_zone_lost`, `operation_final_push` | Operations | B |
| `reinforcement_tick` | Operations | C |
| `vehicle_damage_engine_fire` (loop) | damage states | B |
| `vehicle_track_broken`, `vehicle_turret_jam`, `engine_dead` | damage states | B |
| `radar_lock_warning`, `missile_warning_loop` | aircraft | A (the old lock sounds may do) |
| `flare_release` | aircraft countermeasures | C |
| `weather_rain_loop`, `weather_thunder` (+2), `wind_gust` | weather, if rain comes | C |

Rough count: about 70 distinct files, but only about 25 are A-priority and a good half can start as reused/pitched versions of what exists.

---

## 2. Animations

### 2a. Guns (hands and parts; game animates these in code from the part names, not from clips)

Each new gun needs a **definition** (hold pose, hand positions, recoil strength, reload steps) in `src/war/guns.js`. Parts that already exist in the files and can move: Magazine, Bolt, Charging_Handle, Trigger, Top_Cover, Ammo_Box, Ammo_Visible, Selector, Pump, Warhead.

| Animation | Which guns | Pri |
|---|---|---|
| Standard mag reload (out, in, charge) | QBZ-192, AKB-15, Troy PAR, SKS, MRAD, BA-50, Ultimax | A |
| Belt reload (open top cover, lay belt, close, pull handle) | M240B, M60, RPD, RPK | A |
| Pan/drum swap | Lewis, DP-28, Chauchat, Madsen, Bren (curved mag) | B |
| Bolt-action cycle | SMLE, MRAD, BA-50 | A |
| Launcher: load rocket, fire, discard tube | Panzerfaust 3 | B |
| Minigun spin-up, barrels rotate, spin-down | M134 | A (the barrels spin in code; needs the barrel cluster as its own part. **Check the file: it may be one piece**) |
| Bipod deploy (LMGs and snipers) | M240B, M60, Bren, Lewis, DP-28, Chauchat, BA-50, MRAD | B (needs a bipod part or a simple prop in code) |
| Sprint, walk, hip hold | per hold type (rifle, LMG, sniper, launcher) | Mostly shared. Only LMG and launcher need new hold poses |
| Inspect / swap | all | C |
| Shooting through the AC-130 camera or minigun hold | M134 | B |

### 2b. Vehicles (everything moves from code through the named parts; no clips needed)

| Thing | Parts | Animation | Pri |
|---|---|---|---|
| Tanks and Bradley | `_Turret`, `_Gun`, `_TrackL/R` | Turret traverse, gun elevation, recoil kick. **Track roll**: the tracks are one solid piece per side, so need either link instances (as the existing tanks do) or a scrolling texture | A / B |
| BTR-82 | `_W..` wheels | Wheel spin and front steering (same as existing) | A |
| Warthog, SU-30, Wyvern | `_Gear`, `_Stores` | Gear retract/extend; stores drop when fired. Control surfaces are not separate parts, so none | A / B |
| AC-130 | `_Prop0-3`, `_Gun`, `_Gear` | Props spin, the gun group aims, gear. Orbit flight path (circle around the target) | A |
| Black Hawk | `_Rotor`, `_TailRotor` | Spin, with blur at speed | A |
| Ka-52 | `_Rotor`, `_Rotor2` | Two rotors, **counter-rotating** | A |
| Bismarck | `_T0-T3` | Turret traverse and barrel recoil with big smoke; sinking animation (list, bow dip, break apart) | A / B |
| Type XXI | `_PropL/R`, `_Mast` | Props spin, mast raise, dive/surface | B |
| Damage states (planned) | all | Smoking, burning, broken track, turret blown off, wreck model swap | B |
| Crew | all manned vehicles | Seat poses: tank commander in hatch, gunner, pilot; Black Hawk door gunner; passenger sit in BTR. Use existing sit pose | A (for each new seat layout) |
| Climb in / out | all | Short animation. Existing one is reused | C |

### 2c. World

| Animation | Notes | Pri |
|---|---|---|
| Ship wake and bow wave | Bismarck, Type XXI | B |
| Shell splash columns | Bismarck | B |
| Parachute / paradrop | Operations reinforcements | C |
| Zone capture flag | Operations | B |
| AC-130 camera: thermal view, crosshair, ammo wheel, target "cleared" flashes | AC-130 | A |
| Bomb falling and tumbling | Warthog stores, bombers | B |

---

## 3. Models and textures still to find or make

| Asset | Why | Pri |
|---|---|---|
| Bipods (2 styles: WW2 folding, modern) | LMGs and snipers | B |
| M134 barrel cluster as a separate part | to spin | A (check first) |
| Rocket for the Panzerfaust 3 and any launcher ammo | visible loading | C |
| Ammo belt as separate pieces | M240B/M60 | B |
| Hand-held optics: red dot, ACOG, scope | the new rifles | C |
| Missiles for Warthog and Ka-52 | "no missile meshes in the pack" | B |
| Bombs for the Warthog | stores are a single piece for now | C |
| Smoke/flare countermeasure sprites | aircraft | C |
| Bismarck waterline split | hull is one piece | B |
| Wrecks: one burnt-out version per vehicle class (or a shader that blackens the model) | damage states | B |
| Made-up faction insignia and flags (two for each era, original names) | you want invented sides | A for the new maps |
| Camouflage / paint variants (desert, snow, woodland) | maps with a season | C |
| Pilot and crew models: Helmets for pilot and tank crew (modern + WW2) | seats | B |
| AC-130 crew voice lines (optional) | atmosphere | C |

## 4. The two new maps

| Asset | Old map | Modern map | Pri |
|---|---|---|---|
| Terrain heightmap and layout | water for the Bismarck | open space for jets and a flight line | A |
| Buildings set | farms, ruined town, trenches | city blocks or airfield, concrete | A |
| Props | hedges, barbed wire, sandbags, wrecks | barriers, containers, antennas, fuel tanks | A |
| Spawn points, zones, vehicle spots | yes | yes, plus runway | A |
| Skybox / lighting preset | grey, overcast | clear, hot | B |
| Ambience loops | wind, distant guns | city/airfield hum, jets | B |
| Minimap and map-vote picture | yes | yes | B |
| Vehicle spawn list per map | Leichttraktor, Pz III, Tiger, Bismarck event | Bradley, Vickers, BTR-82, A-10, SU-30, Ka-52, Black Hawk, Gepard, AC-130 special | A |
| Water, shoreline, docks | **required** | optional | A (old map) |
| Runway and hangars | none | **required** for planes | A (modern) |

## 5. Game-side work (code, not assets)

- Definitions for 19 guns (hands, recoil, reload, damage, magazine size, spread, loadout slot, unlock).
- Definitions for 15 vehicles (speed, armour, seats, weapons, camera, damage, spawn rules).
- Flight model additions: A-10 slow and tough, SU-30 fast, Wyvern, Ka-52 and Black Hawk using the existing helicopter code.
- Ships: float, steer, fire the turrets (existing ships: copy).
- AC-130 flow: call-in, orbit, camera, three weapons, leave; multiplayer sync.
- Event: the battleship arriving for the losing team.
- Era and faction pickers for the two new maps.
- Vehicles page and loadout screen entries (the viewer already reads model files).

## 6. Suggested minimum for the first playable test (cheapest path)

1. Reuse sounds for everything; generate only: `a10_gau8`, `ac130_25mm/40mm/105mm`, `bismarck_main_gun`, `m134_fire_loop`, `m134_spin_up`.
2. Wire in the 4 guns you asked for (QBZ-192, AKB-15, Troy PAR, BA-50) with standard mag reload.
3. Wire in the three old tanks and the Bradley/Vickers, which reuse the existing tank code (only track roll is new).
4. Then the helicopters (code exists), then planes, then ships, and the AC-130 last.

This order gets something visible quickly and leaves the expensive items (AC-130, Operations, Bismarck event) for later.
