# Roadmap notes (saved 21 Dec 2026)

Saved so we do not forget it. Written as the plan after the lobby remake.

## What I think

**Lobby remake.** Keep the 3D camp and make the menu shorter.

- DEPLOY is one big button. It starts a match with your last era and map, and the map vote we already built does the rest. That keeps the "no ten minutes of menus" rule.
- WAR ROOM picks era, map and faction. VEHICLES, RECORDS and MISSIONS sit in a smaller second row. BATTLEFIELD NEWS is a small panel on the side, not a full page.

**Removing Depot.** Hide it first and delete it later, because git keeps the history. Depot is the only solo mode, and the "Guns / Soldier / Throwables" loadout screen belongs to it. Rename that screen to Armory and keep it. The 3D camp scene stays too.

**Missions, XP and crates.** XP, levels and unlocks are good. Make unlocks earned, not random crates (random crates feel like gambling even with a fake currency). Progress is saved on the player's own computer, so it can be edited. Fine for a hobby game, but don't tie it to anything competitive.

**Operations.** The best idea on the list. One big map with three zones is the right size. It is also the biggest job.

**AC-130.** Powerful but not freely flyable. The Sovereign missile is a precedent for taking over a weapon camera. Flak 38 and the Gepard model are the natural counter.

**New models.** All 24 have CC-BY-4.0 and the author SIpriv embedded in the files, with the Sketchfab source link. That allows commercial use and changes, but we must credit SIpriv in the game and say the models are modified (done: CREDITS.md and credits.html). Before release, check that each Sketchfab page still shows CC BY, as the creator's note suggests.

Where the models fit:

- Old era: only the Bismarck and the Type XXI submarine.
- Modern map: everything else, including the Warthog.
- AC-130: the model is in the pack.
- B-52, B-1 and B-2: too big to fly in a fight. Use them as call-in bombing runs.
- Gepard: the AA counter to the AC-130.
- Warthog: its 30 mm gun has to hurt armour, an exception to the small bullet damage.
- Nimitz: a carrier set-piece, with real deck landings much later.

Two catches:

- Parts. The parts inside the files have generic names, so each turret, rotor and landing gear must be identified by hand.
- Missiles. No missile parts found by name; the models need to be looked at to find them (the Falken missile was found and is in).

## Order, easiest to hardest

| # | Item | Size | State |
|---|------|------|-------|
| 1 | Bigger smoke | minutes | done |
| 2 | Credits screen and licence file | small | done |
| 3 | Swim animations, climbing back onto a ship | small to medium | done |
| 4 | Model missiles instead of code-made ones | small once found | done (Falken) |
| 5 | Day cycle and weather | medium | done |
| 6 | Lobby remake: DEPLOY, WAR ROOM, SETTINGS, NEWS, camp changes per era | medium | done (slices 1-2) |
| 7 | Vehicles page, Records upgrade | medium | done (3D viewer, war records) |
| 8 | Vehicle damage states: tracks, turret, engine, fixed by holding R | medium to hard | done 22 Dec (`src/war/parts.js`; also wings, rotors and front wheels) |
| 9 | New vehicles in groups: ground (Vickers, T-62, BTR-82, Bradley, Gepard), then air (Black Hawk, Ka-52, Warthog, jets), then ships | hard, about a day each | |
| 10 | Missions, XP, levels and skins (skins need art) | large | |
| 11 | AC-130 | hard | done (Dustline, 22 Dec) |
| 12 | Operations | hardest | 22 Dec: One Day on Old Town is built (`operations-plan.md`). Next: water that changes height, then The Drowned Town |

Multiplayer is not ranked, because we don't know yet what is broken. It should come before Operations and the AC-130, since both are shared between players. Start with a two-browser test, then the gaming PC. A short room code and an invite link would make joining easy.

Before the vehicle batches: check how the bigger models affect speed in a full 32v32 match.

## Two new maps (ideas from the user, to discuss)

**Old map.** Special event vehicle: the Bismarck, used when the losing team needs help (so the map needs water). New tank: T-62 (1960s). Found three CC0 tanks in `Assets\New vehicles\Tanks`: Leichttraktor, Panzer III J, Tiger VI (CC0: no credit needed, commercial use and changes allowed; FBX, Blender, Unitypackage).

**Modern map.** Special vehicle: AC-130. Planes: A-10 Warthog, Su-30. Helicopters: Black Hawk, Ka-52. Tanks: M3A3, MBT Mk7. Anti-air: Flakpanzer (Gepard). Plus the usual transport vehicles. Maybe mostly an air map, with the X-02 Strike Wyvern. No water.

Open questions: guns for both eras, map sizes, contents, season, lighting, setting.

## Decisions (21 Dec)

- T-62 is kept for the Operations maps, not the two new maps.
- Old map tanks: Leichttraktor, Panzer III J, Tiger VI (CC0).
- Sides on the new maps are made up, with original names (no real flags).
- New guns found in `Assets\New guns` (30 files): TastyTony low-poly machine guns, CC BY, credit TastyTony (https://sketchfab.com/TastyTony). Must be added to CREDITS.md and credits.html before they ship. Mostly machine guns and a few rifles/launchers: BAR 1918 and M1918A2, Barrett M82A1 and MRAD, Chauchat, DP-28, G40, Korsac EM1, KS-23, Lewis, M134 Minigun, M240B, M249, M60, Madsen, MG 42, Model 29, Panzerfaust 3, PKM, RG-6, RPD, RPK, RSh-12, Simeon North 1826, Six 12, SKS Bullpup, SMLE Mk III, Ultimax 100, VPO-102, Bren (.blend only).

## The two map plans (proposed 21 Dec, updated with your decisions; not built yet)

### Operation Fjord (old map): Norway, 1944, winter dawn

**Built 22 Dec** (`tools/make_fjord.py`). The Bismarck comes when an army has lost 5 flags and is behind on points, once a round: all four turrets, 15 s to load, no repairs.

- **Setting:** a fjord with a coastal town, a rail line and a cliff battery. Snow, low sun, fog; blue-grey and orange. Reuses the Cape Anvil snow and naval code.
- **Size:** medium, a bit smaller than Cape Anvil, about two thirds land and one third water.
- **Special:** the Bismarck arrives for the losing side once they have lost a set number of flags. A slow scripted arrival, sits offshore, 2-3 main-gun seats, not driven. Long reload and it can be sunk (bombers are the counter), so the comeback stays fair.
- **Tanks:** Leichttraktor, Panzer III J, Tiger VI for one side; the Sherman for the other.
- **Sea:** Type XXI submarine as a second unit.

### Dustline (modern map): inland airbase, hot, midday

**Built 22 Dec** (`tools/make_dustline.py`). Canyons and the AC-130 came the same day. The four new guns (QBZ-192, AKB-15, Troy PAR, BA-50) are in as well (`LINE_GUNS` in `src/war/guns.js`). What makes each map its own: `unique-maps.md`.

- **Setting:** dry inland plateau with an airbase, a radar hill and a highway. Hard overhead sun and haze; dry steppe with rock ridges, so it does not look like Amber Coast. No water.
- **Size:** large, about 1.5 times Port Meridian, because aircraft need room.
- **Special:** the AC-130, called in by the losing team. Circles for a limited time, the player gets a gun camera, it can be shot down. The Flakpanzer is the counter.
- **Air:** A-10 (its gun hurts armour), Su-30, Black Hawk (transport), Ka-52 (attack). X-02 Wyvern held back: one sci-fi jet breaks the style (your call).
- **Ground:** Bradley, Vickers Mk7, Gepard. Not air only: infantry needs cover and flags.

### Still open

- Names for the made-up sides.
- Guns still missing for 1944: STG 44, M1 Carbine, M3, Sten. Modern: a DMR, a shotgun for the new map.
- Build order: Dustline vehicles first (shares the Amber Coast code); Fjord needs the new Bismarck event.

## For later (asked 22 Dec)

1. **Check that online play works** (done on one computer and published 22 Dec, points 1 and 2; two real computers still to try). Known gaps before the test: a guest cannot use the mortar of a ship or a tank yet (the host has to be told where the bomb goes), and a guest's paints are only seen by themselves.
2. **A page for invitations.** In the lobby: "Play with friends", a short code to read out or a link to send, who has joined, and a clear message when a code is wrong or the war is full. The link in the pause menu stays.
3. **Shot-down planes that hit something (done 22 Dec).** Today a wreck explodes where it lands (8 m, 190 damage) and nobody gets anything for it. Plan: while it falls, the pilot can still pull it a little to one side before jumping; a wreck that lands on a tank wrecks it and counts for the pilot. Bots try it now and then when they are lost anyway.
4. **Cinematic deaths (done 22 Dec, `src/gore.js`).** What hits somebody decides the fall: a last step, knees that give way, thrown by a blast, burning. Settings, Screen, Blood: off, some (standard), full. Full also tears bodies apart, at the user's wish. Not built: dropping over a wall.
5. **Vehicles standing around the map (done 22 Dec, `src/war/stray.js`: four jeeps on each map; trucks and motorcycles need models).** Jeeps, motorcycles or trucks at farms, stations and crossroads, a few for each map, belonging to nobody. Whoever gets in drives. A bot with more than about 150 m to walk takes one if it stands near, and picks up squad mates. They come back after a while when they are left behind or wrecked.
