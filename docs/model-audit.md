# Model audit (21 Dec 2026)

## Done on 21 Dec: converted and ready to wire in

- **Guns, 19 in `public/models/guns/`** (`tools/export_new_guns.py`): Chauchat, DP-28, Lewis, Madsen, SMLE Mk III, Bren, QBZ-192, AKB-15, Troy PAR, SKS bullpup, BA-50, MRAD, M240B, M60, RPD, RPK, Ultimax 100, M134, Panzerfaust 3. Parts and sockets are named as `src/gun.js` expects. The M240B trigger does not move (not found in the file).
- Already in the game, so not converted again: RPG-7, BAR, MG 42, PKM, M249, Barrett M82A1.
- **Vehicles, 15 in `public/models/rigged/`**, one file each (`tools/export_new_vehicles.py`): `<Name>_Hull`, `_Turret`, `_Gun`, `_TrackL/R`, `_W..` wheels, `_Rotor`, `_Rotor2` (Ka-52), `_TailRotor`, `_Prop0-3` (AC-130), `_Gear` (hide in flight), `_Stores` (bombs and missiles), `_T0-T3` (Bismarck main turrets, 0 at the bow), `_PropL/R` and `_Mast` (Type XXI). Front to -Z, real metres, except the ships: Bismarck is 100 m long (real 251), Type XXI 55 m (real 77).
- The Gepard is already in the game as the Bastion (same model).
- Real insignia were removed from planes and tanks.

Still to do before they can be used: definitions (hands, recoil, reload, damage for guns; speed, armour, seats, camera for vehicles), sounds, waterline of the two ships, and tracks: they are one solid piece per side, so they do not roll yet. Meshes are split by colour and get merged when loaded, as the other vehicles are.

The rest of this file is the first check, made before the conversion.

## Guns (`Assets\New guns`, 34 files, TastyTony, CC BY, credit needed)

- Every file carries author and licence in its metadata. None has textures; colours are flat materials, which suits our low-poly style.
- 32 are skinned, with bones named after real parts (`body`, `bolt`, `mag`, `charginghandle`, `bullet`, `safety`). The mesh pieces themselves are anonymous `Object_N`. Our guns need rigid parts plus `Socket_Muzzle`, `Socket_Grip`, `Socket_Eject`. None has sockets. So each gun needs a Blender pass: split by bone, rename parts, add sockets, set scale and orientation (barrel along one axis).
- 2 are already rigid (Korsac EM1 and RPG-7): easiest. The Lewis has its parts as unnamed cylinders and needs the most guesswork.
- Weight: 5k to 44k vertices each (our Walther P38 is 5.8k). Plan to decimate to about 8-12k, because 64 soldiers carry them.
- The Bren is only a `.blend`; it needs exporting.
- New ones you added: QBZ-192 (29k), AKB-15 (29k), Troy PAR (32k), Bushmaster BA-50 (23k), RPG-7 (5k, rigid, easy).
- Skip (wrong style): KS-23, Six 12, Model 29, Simeon North 1826, VPO-102, RG-6, RSh-12.

## Vehicles (`Assets\New vehicles`, SIpriv, CC BY 4.0, credit already in CREDITS.md)

All are built from `bone_N` groups with `cuboid`/`cylinder` pieces. Names are generic, but the hierarchy tells which group is which.

| Model | Verts | Moving parts found | Verdict |
|---|---|---|---|
| M3A3 Bradley | 38k | turret group (12.6k), two track groups (8.5k each), an action animation | good: turret and tracks separate |
| T-62 | 27k | turret group (5.9k), hull (13.5k), no animation | good |
| Vickers MBT Mk7 | 25k | turret (5.8k), two track groups, no animation | good |
| Flakpanzer Gepard | 34k | turret (5.3k), radar spin animation | good, needs the guns found by hand |
| A-10 Warthog | 21k | landing gear animation, gear and flaps as groups | good; gun barrel must be found |
| SU-30 | 25k | landing gear animation (18 channels) | good |
| AC-130 | 12k | landing animation | good, light |
| UH-60 Black Hawk | 36k | no animation, one big group with 11 kids | rotors must be found by hand |
| Ka-52 | 34k | no animation | rotors must be found by hand (two coaxial) |
| Kms Bismarck | 42k | flag animation, 26 groups, 427 meshes | good; turrets in the groups; heavy mesh count |
| Type XXI | 9k | one animation | good, light |
| X-02 Wyvern | 10k | one animation | fine |
| BTR-82 | 35k | one animation | good |
| Leichttraktor, Pz III J, Tiger VI | `.blend` + colour atlas (CC0) | | export from Blender first |

Catches for all of them:
- Mesh counts are high (100-430 pieces). Merge pieces per part before the game uses them (the old models were merged).
- Scale in the files varies; each needs a size set to its real length.
- Missile parts: none by name; the Falken was done by hand.
- Before release, check each Sketchfab page still says CC BY.
