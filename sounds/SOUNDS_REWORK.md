# Sound rework: what to generate

Rule: no new sounds, no removed sounds. Only **more variations** of what exists, so nothing repeats. Same names, next number: `footstep_dirt_2.mp3`, `footstep_dirt_3.mp3`. The game already never plays the same file twice in a row.

**One shot per file.** The game picks one file per shot, so each gun recording must contain exactly ONE shot (tail/echo allowed, no second bang). Several of your current gunshots hold 3 shots (see "Fix" at the bottom).

Priority 1 (heard constantly) - 3 more each
- footstep (concrete) x3, footstep2 x3, footstep_dirt x3, plus grass/metal/wood/water if you want later
- hurt x3 more (you have 4), death x3 (you have 3 incl. death2/3), enemy_alert x3
- impact_body x3, impact_concrete x3, impact_metal x3, impact_wood x3
- bullet_whiz x3, ricochet (4, ok), debris (4, ok)
- explosion x2, explosion_low (3, ok), distant_boom (2, ok)
- shell_drop x3, shotgun_shell_drop x2, mag_out x2, mag_in x2, mag_drop x2, bolt_back x2, bolt_forward x2, dry_fire x2, weapon_swap x2
- hit_marker x2, headshot x2

Priority 2 - gunshots, 2 more each (single shot each)
- m4a1, akm, mp5, mp40, thompson, garand (has 2), gewehr43, bar, mg42, m249, kar98k, enfield (has 2), awm, m1911, p38, deagle, python, remington870, coach, winchester

Priority 3 - vehicles, planes, throwables
- jeep_engine (3), tank_engine (3), tank_tracks x1 more, tiger_shot (4), sherman_shot x1, tank_crush (2), vehicle_in/out x1
- plane_engine (4), bomber_engine (3), plane_hit x1, flak_burst (3), stuka_siren (4): ok
- grenade_bounce x2, grenade_pin x1, throw x2, smoke_pop x1, charge_beep x1
- prone_crawl (3, ok), roll x2, slide x2, vault x2, revive (2, ok)

Priority 4 - ambience: amb_* each x1 more (different take, same length), thunder (3, ok)

## Fix for the 3-shots-in-one files
Do not retake yet. The game can cut each file at its first gap of silence when it loads it (your files stay untouched). Hear it first; only the files that still sound wrong need a new recording. Planned, not built.

## Sound study (built on 20 December 2026, in `src/audio.js`)
1. **Loudness map:** your gun loudest, other guns by distance, explosions on top, vehicles under, footsteps and voices lowest. Target levels written in a table, measured in the game.
2. **Priority:** limit how many sounds play at once (about 32). Explosions, your gun and hits win; distant footsteps drop first.
3. **Ducking:** big explosions lower everything else for half a second.
4. **Distance:** muffled and delayed with distance; own gun never muffled; behind walls quieter.
5. **Map:** stereo position, indoors vs outdoors.
