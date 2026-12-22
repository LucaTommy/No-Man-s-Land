# Models made by code, and what could replace them

These are the things in the game that I built out of boxes and cylinders. Everything not listed here is already a real model.
The first table shows what has been replaced. The lists after it are what is still missing.

## What to look for

- **Licence:** CC0 or CC-BY. With CC-BY, keep the link and the author's name: they go in the credits. Leave out "NonCommercial", "NoDerivatives" and "Editorial".
- **Format:** GLB or glTF (a .blend or .fbx also works).
- **Style:** low poly with plain colours, like the tanks you found. No photo textures, no thick rust.
- **Size of the file:** under about 10,000 triangles for something you stand next to, under 3,000 for small things.
- **Separate parts:** things that move need their moving piece as an object of its own. If it is one solid piece, send it anyway: I can often cut it.
- Put them in `Downloads\Assets\Operations`, with a small text file for the links.

## In the game since 22 Dec 2026

All of them go through `tools/export_works.py` (Blender) and `tools/pack_stage.mjs`: flat colours, no pictures, 127 kB together for the battles.

| What | Comes from | Where it stands |
|---|---|---|
| **Field gun** | `Cannon_Naval` in Assets.blend, barrel set free, with my shield | One Day |
| **Radio mast** | `Cell_Tower_Triangle`, half as high, without dishes | One Day |
| **Wooden bridge** and planks | `Bridge_Tribal_Tier1`, `Planks_Stack_Unpacked` | One Day, grows piece by piece |
| **Generator** | `Generator` | One Day |
| **Drums, ammunition, charge** | `Barrel`, `Creates_Army_Stack`, `Bomb` (`Dynamite_Pack` is ready for a 1944 map) | Amber Coast |
| **Piers** | `Pier_Tile_Straight` | Cape Anvil, Amber Coast, Operation Fjord. The high bridges and ramps are still mine |
| **Field radio** | [A7B USSR Military Radio set](https://sketchfab.com/3d-models/a7b-ussr-military-radio-set-101e7684e876454992bdf0ef6934315c) by [EricKos](https://sketchfab.com/Ledger9o9), CC BY 4.0 | One Day, headquarters |
| **Field telephone, switchboard** | [WW2 German Field Telephone Equipment](https://sketchfab.com/3d-models/ww2-german-field-telephone-equipment-bd2148ccb0c24f36a46939d6d55ebb05) by [Basic Hsu](https://sketchfab.com/Hsu.Pei.Ge), CC BY 4.0 | headquarters |
| **Film projector** | [VINTAGE FILM PROJECTOR Inspired by Revue Super 8](https://sketchfab.com/3d-models/vintage-film-projector-inspired-by-revue-super-8-d6d45b70ab9f4ce78ba7282abbe22a83) by [Eternitale](https://sketchfab.com/Eternitale), CC BY 4.0 | headquarters, the reels turn |

## 1. Operations: still to find

| What | Size in the game | What has to move | Search for |
|---|---|---|---|
| **Junction box** (the red one where you cut the cable) | 1.4 m tall | a door that opens, if you find one | `electrical box low poly`, `fuse box`, `switch box` |
| **Shells for the howitzer** | 60 cm long | one shell alone, and a stack | `artillery shell low poly`, `ammo crate shells` |

## 2. On the battlefield

| What | Where | What has to move | Search for |
|---|---|---|---|
| **Mortar on the back of the tank** | the tanks with a mortar | the plate turns, the tube tilts | `heavy mortar low poly`, `mortar turret` |
| **Missile boxes** on the turret | Bastion | nothing; three tubes a side | `missile launcher pod low poly` |
| **Quick gun** between the missile boxes | Badger | barrel up and down | `autocannon low poly`, `30mm cannon` |
| **Ring and post** for the machine gun | on the turrets | the ring turns | `machine gun mount low poly`, `pintle mount` |
| **Great mortar** of the battleship | Cape Anvil | the base turns, the barrel tilts | `naval gun turret low poly`, `siege mortar` |
| **Guided missile** | ships and carriers | nothing, 3.7 m long | `cruise missile low poly`, `anti ship missile` |
| **Landing gear** | planes on the runway | nothing | `landing gear low poly` |
| **Bridges over the river** | Old Town, the big stone and wood ones | nothing | `stone bridge low poly`, `road bridge` |

## 3. The headquarters

| What | Size | What has to move | Search for |
|---|---|---|---|
| **War room table** with a tilted top | 3.1 × 1.8 m | nothing. The top must be flat and empty: the book lies there | `map table low poly`, `drafting table` |
| **Notice board** with a small roof | 3 m wide, 2.7 m tall | nothing, flat and empty front | `notice board low poly`, `bulletin board wood` |
| **Cloth screen** on two poles | 4.5 × 2.5 m | nothing, flat and empty front | `projection screen`, `outdoor cinema screen` |
| **Reward crate** | 1.2 × 0.7 m | the lid, with its hinge at the back | `ammo crate open low poly`, `wooden military crate lid` |
| **Tent roof** over the table | 5 × 4 m | nothing | `canvas tarp low poly`, `military canopy` |

## 4. Better left as they are

- **The skyscrapers of Port Meridian.** One drawing trick paints all their windows and rooms, so 130 m of tower costs no more than a cottage. Models would look good close by, but slow the game down.
- **Trenches, craters, the ground, water, smoke, fire and tracks.** They change while you play.
- **The letter, the envelope and the medal case.** They open and fold in a way a model would not.
- **The small tabletop battlefield.** It is drawn from the real map each time.

## If you want to look for more

Nothing here is urgent any more. Nice to have: a howitzer of 1944 with rubber tyres and a shield, and an electrical switch box.
