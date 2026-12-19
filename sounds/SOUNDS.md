# Sounds to generate

Drop files into this folder with the names below and the game uses them after a page refresh. No code changes needed.

- Formats: mp3, wav, ogg, m4a or flac. Mono is best.
- Start the sound immediately: no silence at the beginning.
- "x3" means three variations: `m4a1_shot_1.mp3`, `m4a1_shot_2.mp3`, `m4a1_shot_3.mp3`. One is picked at random. A single file without a number also works.
- Dry recordings: no music, no voices, no long reverb. All about equally loud.
- Until a file exists, a Kenney recording stands in for it.

## 1. Gunshots (do these first)

| File | Length | Prompt |
| --- | --- | --- |
| `m4a1_shot` x3 | 0.6 s | Single 5.56 rifle shot, sharp tight crack, short outdoor tail, close up |
| `akm_shot` x3 | 0.7 s | Single AK rifle shot, 7.62, deeper and heavier than an M4, punchy low thump |
| `mp5_shot` x3 | 0.4 s | Single 9mm submachine gun shot, light, snappy, dry |
| `m249_shot` x3 | 0.5 s | Single light machine gun shot, 5.56, hard crack with metallic belt rattle |
| `m1911_shot` x2 | 0.6 s | Single .45 pistol shot, round low pop, close up |
| `deagle_shot` x2 | 0.8 s | Single .50 Desert Eagle shot, huge heavy pistol boom |
| `python_shot` x2 | 0.8 s | Single .357 magnum revolver shot, loud sharp bang |
| `remington870_shot` x2 | 0.9 s | Single 12 gauge pump shotgun blast, thick and wide, no pump sound |
| `coach_shot` x2 | 1.0 s | Single sawed-off double barrel shotgun blast, very loud, rough, boomy |
| `winchester_shot` x2 | 0.8 s | Single old lever action rifle shot, western, crisp crack |
| `awm_shot` x2 | 1.6 s | Single .338 sniper rifle shot, massive crack, long rolling tail |
| `silenced_shot` x3 | 0.4 s | Single suppressed rifle shot, dry muffled thump with a metallic bolt click, no echo. (New. For any gun with a suppressor. `m4a1_silenced_shot` and so on work too, for one gun only. Until then you hear the gun's own recording, muffled.) |
| `rpg_launch` | 1.2 s | RPG-7 launch, hard thump then a rocket whoosh leaving |

## 2. Explosions and throwables

| File | Length | Prompt |
| --- | --- | --- |
| `explosion` x3 | 2.5 s | Grenade explosion, close, deep punch, debris falling at the end |
| `explosion_low` x2 | 2.0 s | Only the deep part of a big explosion: chest-shaking sub bass thump with a long low rumble, no crackle. (New. Plays under every explosion and carries further.) |
| `debris` x3 | 2.0 s | Dirt, small stones and gravel raining down on concrete after an explosion. (New) |
| `ear_ring` | 4.0 s | High, thin ringing in the ears after a blast, starts strong, fades out slowly. (New. Only when you are close. Silent until you add it.) |
| `wall_break` x3 | 1.8 s | Brick wall blown open, heavy crumble, bricks and plaster falling. (New) |
| `wall_crack` x2 | 0.7 s | Brick wall cracking, short dry crack with a little plaster falling. (New) |
| `charge_place` | 0.7 s | Explosive pack pressed onto a wall, tape and a firm thud, small switch click. (New) |
| `charge_beep` | 0.1 s | One short electronic beep of an armed charge. (New) |
| `charge_click` | 0.3 s | Hand detonator squeezed, two plastic clicks. (New) |
| `grenade_pin` | 0.4 s | Grenade pin pulled, small metal click and ping |
| `throw` x2 | 0.4 s | Arm throwing an object, quick cloth and air swish |
| `grenade_bounce` x3 | 0.3 s | Metal grenade bouncing once on concrete |
| `smoke_pop` | 2.5 s | Smoke grenade pops, then hisses and fades out |
| `stun_bang` | 1.5 s | Flashbang, extremely sharp bang, short ear ringing tail |
| `molotov_break` | 1.8 s | Glass bottle smashes, petrol ignites with a whoosh |

## 3. Reloading and handling

Shared by all guns. To give one gun its own, put its name in front: `akm_mag_in.mp3`, `awm_bolt_back.mp3`. Gun names: m4a1, akm, mp5, m249, m1911, deagle, python, remington870, coach, winchester, awm, rpg.

| File | Length | Prompt |
| --- | --- | --- |
| `mag_out` x2 | 0.3 s | Rifle magazine released and pulled out, metal and plastic |
| `mag_in` x2 | 0.3 s | Rifle magazine pushed in until it clicks |
| `bolt_back` x2 | 0.25 s | Gun bolt pulled back, metal slide |
| `bolt_forward` x2 | 0.25 s | Gun bolt snapping forward, solid metal clack |
| `bolt_slap` | 0.3 s | Charging handle slapped forward, hard metal hit |
| `shell_insert` x3 | 0.25 s | Shotgun shell pushed into a tube magazine |
| `latch` x2 | 0.15 s | Small gun latch or lever click |
| `dry_fire` | 0.15 s | Empty gun trigger click |
| `weapon_swap` x2 | 0.5 s | Rifle lifted and shouldered, cloth and sling rattle |
| `mag_drop` x2 | 0.4 s | Empty metal magazine dropped on concrete |
| `shell_drop` x4 | 0.5 s | One small brass casing landing on concrete, light tinkle |
| `shotgun_shell_drop` x3 | 0.4 s | One empty plastic shotgun shell landing on concrete |

### Knife (new)

| File | Length | Prompt |
| --- | --- | --- |
| `knife_swing` x3 | 0.3 s | Fast knife slash through air, short sharp whoosh, no hit |
| `knife_hit` x3 | 0.35 s | Knife hitting cloth and a tactical vest, short dull thud with a fabric rip, not gory |

## 4. Bullets hitting things

| File | Length | Prompt |
| --- | --- | --- |
| `impact_concrete` x4 | 0.4 s | Bullet hitting concrete, dry crack with dust and chips |
| `impact_metal` x3 | 0.5 s | Bullet hitting a metal barrel, hollow clang |
| `impact_body` x4 | 0.3 s | Bullet hitting a body through clothing, dull thud, not gory |
| `bullet_whiz` x4 | 0.4 s | Bullet flying past very close, fast snap and whizz |

## 5. People

| File | Length | Prompt |
| --- | --- | --- |
| `footstep` x5 | 0.25 s | One boot step on dusty concrete |
| `footstep_dirt` x3 | 0.3 s | Boot step / landing thud on soft earth and grass |
| `hurt` x3 | 0.4 s | Man grunts in pain, short |
| `death` x3 | 0.9 s | Man's short dying groan |
| `enemy_alert` x3 | 0.8 s | Soldier shouts "Contact!", tense, at a distance (silent until you add it) |
| `plate_in` | 0.7 s | Heavy ceramic armour plate slid into a nylon vest and patted tight (new) |
| `plate_break` x2 | 0.5 s | Ceramic armour plate cracking apart under a bullet, dull and crunchy (new) |
| `impact_armour` x3 | 0.3 s | Bullet stopped by a body armour plate, hard dull clack (new) |
| `heal` | 0.9 s | Bandage unwrapped and pulled tight |
| `pickup` | 0.4 s | Ammo box picked up, short rattle |

## 6. Ambience (new)

Background loops, one per time of day. They must loop without a gap. Silent until you add them, except thunder and distant guns, which borrow an explosion sound for now.

| File | Length | Prompt |
| --- | --- | --- |
| `amb_dusk` | 30 s loop | Abandoned industrial yard at sunset, light warm wind, distant crickets starting, loose metal sheet creaking now and then, no music |
| `amb_night` | 30 s loop | Abandoned military depot at night, low electric hum of street lamps, crickets, faint wind, far dog bark, tense, no music |
| `amb_storm` | 30 s loop | Heavy rain on concrete and metal containers, water dripping into puddles, gusts of wind, no thunder, no music |
| `amb_dawn` | 30 s loop | Cold foggy early morning in an empty yard, soft wind, a few distant birds, one far crow, very quiet, no music |
| `thunder` x3 | 4 s | Thunder clap rolling away over open land, deep |
| `distant_boom` x3 | 3 s | Artillery far away at night, low muffled thump with long echo |

## 7. Feedback

| File | Length | Prompt |
| --- | --- | --- |
| `hit_marker` | 0.1 s | Very short soft tick, confirms a hit |
| `headshot` | 0.25 s | Short crisp metallic ding, confirms a headshot |
| `wave_start` | 1.5 s | Short low military horn, warning |
| `wave_clear` | 1.5 s | Short calm two-note signal, all clear |

## 8. War (new)

For the big battle. Until you add one, each of these borrows the closest sound you already made (last column). Same rules as before: put the mp3 in any folder, several versions are `name_1.mp3`, `name_2.mp3`.

| File | Length | Prompt | Borrows now |
| --- | --- | --- | --- |
| `kar98k_shot` x3 | 1.6 s | Single shot of a German bolt-action infantry rifle outdoors, very sharp crack, long rolling echo over open fields | AWM |
| `enfield_shot` x3 | 1.6 s | Single shot of a British .303 bolt-action rifle outdoors, heavy crack, echo off distant houses | AWM |
| `garand_shot` x3 | 1.0 s | Single shot of a 1940s American semi-automatic .30-06 rifle outdoors, punchy and full | Winchester |
| `clip_ping` x2 | 0.5 s | Empty steel en-bloc clip thrown out of a rifle, bright metallic ping | silent |
| `gewehr43_shot` x3 | 1.0 s | Single shot of a 1940s German semi-automatic 7.92 rifle outdoors, hard crack | Winchester |
| `thompson_shot` x3 | 0.6 s | Single shot of a .45 submachine gun from the 1920s, deep and thumpy | MP5 |
| `mp40_shot` x3 | 0.6 s | Single shot of a 1940s German 9 mm submachine gun, dry and slow, loose metal rattle | MP5 |
| `bar_shot` x3 | 0.9 s | Single shot of a 1918 American automatic rifle, .30-06, heavy boom | AKM |
| `mg42_shot` x3 | 0.5 s | One round of a very fast German machine gun, tearing, harsh, made to be played 20 times a second | M249 |
| `p38_shot` x3 | 0.7 s | Single shot of a 1940s 9 mm German pistol, snappy | M1911 |
| `whistle` x2 | 1.4 s | Officer blows a brass trench whistle, one long blast, starts an attack | wave horn |
| `flag_ours` | 2 s | Short proud field bugle call, a place has been taken, slightly distant, no drums | wave clear |
| `flag_lost` | 2 s | Short falling field bugle call, a place has been lost, slightly distant | wave horn |
| `rocket_flare` | 1.4 s | Signal flare fired from a flare pistol, sharp pop then hiss rising into the sky | rpg launch |
| `amb_field` | 30 s loop | Battlefield in the French countryside on a summer afternoon, far artillery rumble, distant rifle shots, wind in wheat, no voices, no music | silent |

### Tanks and jeeps

The three loops must run on without a gap: ask for a seamless loop, and no fade at the start or end.

| File | Length | Prompt | Borrows now |
| --- | --- | --- | --- |
| `tiger_shot` x3 | 2.5 s | Cannon of a heavy 1940s German tank fired outdoors, close, enormous sharp crack with a deep boom, long echo rolling over fields | explosion |
| `sherman_shot` x3 | 2 s | Cannon of a medium 1940s American tank fired outdoors, close, hard bark, deep boom, echo | explosion |
| `tank_loaded` x2 | 0.8 s | Heavy brass shell pushed into a tank cannon, steel breech block slams shut, heard inside | bolt |
| `tank_engine` | 6 s loop | Idling heavy petrol tank engine from the 1940s, steady low rumble, seamless loop, no tracks, no voices | burner, slowed down |
| `tank_tracks` | 6 s loop | Steel tank tracks rolling over earth and stones, squeaking links and clatter, steady speed, seamless loop, no engine | silent |
| `jeep_engine` | 6 s loop | Small four-cylinder 1940s military jeep engine at steady speed, seamless loop, no horn, no wind | burner, slowed down |
| `vehicle_in` x2 | 0.6 s | Soldier climbs into a military vehicle, boots on steel, hatch closes | latch |
| `vehicle_out` x2 | 0.6 s | Hatch opens, soldier jumps off a steel vehicle, boots hit the ground | latch |
| `mg34_shot` x3 | 0.5 s | One round of a 1930s German belt-fed machine gun, sharp and metallic, made to be played quickly in a row | M249 |
| `browning30_shot` x3 | 0.6 s | One round of an American .30 belt-fed machine gun, steady and full | AKM |
| `browning50_shot` x3 | 0.8 s | One round of an American .50 heavy machine gun, very heavy thump with a hard crack | AWM |
| `panzerfaust_shot` x2 | 1.2 s | German single-use anti-tank launcher fired, dull blast and a short whoosh | rocket launch |
| `bazooka_shot` x2 | 1.5 s | 1940s American bazooka fired, blast out of the tube and a rocket hissing away | rocket launch |
| `ricochet` x3 | 1.2 s | Tank shell bounces off thick armour, huge metallic clang, then whining away | bullet on metal |
| `ricochet_small` x4 | 0.6 s | Rifle bullet bounces off tank armour, bright ping with a short whine | bullet on metal |
| `armour_hit` x3 | 1.5 s | Tank shell punches through armour, brutal steel impact, parts rattling | armour hit |
| `tank_crush` x3 | 1.2 s | Wooden fence and crates crushed under a heavy tank, splintering | debris |

### Planes and anti-aircraft guns

The three loops must run on without a gap: ask for a seamless loop, and no fade at the start or end.

| File | Length | Prompt | Borrows now |
| --- | --- | --- | --- |
| `plane_engine` | 6 s loop | Single 1940s fighter plane engine at steady speed, deep throaty V12 with propeller, heard from close by, seamless loop, no wind, no voices | burner |
| `bomber_engine` | 6 s loop | Two heavy 1940s bomber engines droning slightly out of step, steady, seamless loop | burner, slowed down |
| `stuka_siren` | 5 s loop | Wailing siren of a 1940s dive bomber in a dive, one steady howling tone, seamless loop | silent |
| `fighter_guns` x3 | 0.4 s | One short hammering shot of German aircraft cannon and machine guns, made to be played quickly in a row | M249 |
| `fighter_guns_us` x3 | 0.4 s | One short shot of several American .50 aircraft machine guns together, made to be played quickly in a row | AKM |
| `mg81_shot` x3 | 0.3 s | One round of a very fast light German aircraft machine gun | M249 |
| `flak_shot` x3 | 0.7 s | One round of a 20 mm anti-aircraft cannon, hard metallic bang | AWM |
| `flak_burst` x3 | 1.2 s | Small anti-aircraft shell bursting in the sky, dry crack and a puff, short echo | explosion |
| `bk37_shot` x2 | 1.2 s | 37 mm aircraft cannon fired once, very heavy bang | explosion |
| `air_rocket` x2 | 1.5 s | Aircraft rocket leaving the wing, sharp whoosh going away | rocket launch |
| `bomb_whistle` x3 | 2 s | Falling bomb whistling, tone going down, no explosion | silent |
| `plane_hit` x2 | 0.8 s | Plane torn open by gunfire, metal ripping | armour hit |
| `plane_fall` x2 | 3 s | Shot-down plane screaming towards the ground, engine howling, no explosion | silent |
| `plane_roll` x2 | 0.8 s | Plane rolling quickly, rush of air | silent |

### Ships and Amber Coast

The wind beds and `ciws` must run on without a gap: ask for a seamless loop, and no fade at the start or end.

| File | Length | Prompt | Borrows now |
| --- | --- | --- | --- |
| `leviathan` | 4 s | Giant ballistic missile bursting out of a submarine through the water, deep boom, spray, then a huge roaring engine climbing away | helicopter missile, much slower |
| `scar_shot` x3 | 0.6 s | Single 7.62 battle rifle shot, hard heavy crack, short outdoor tail | M4 |
| `vector_shot` x3 | 0.4 s | Single .45 submachine gun shot, short dull punchy pop | MP5 |
| `pkm_shot` x3 | 0.6 s | Single shot of a belt-fed 7.62 machine gun, heavy hammering bang, metal rattle | M249 |
| `barrett_shot` x2 | 2 s | Single .50 calibre rifle shot, enormous blast with a concussive thump, very long rolling echo | sniper rifle |
| `missile_launch` x2 | 2.5 s | Guided missile leaving a warship straight up out of its cell, hard blast of gas, then a roaring rocket climbing away | helicopter missile, slower |
| `ciws` | 4 s loop | Automatic gatling gun of a warship firing without pause, deep tearing roar at 75 rounds a second, seamless loop | helicopter minigun |
| `ship_gun` x3 | 2 s | Big naval gun fired once, sharp heavy crack with a long echo over open water | explosion |
| `mortar_shot` x2 | 1.5 s | Heavy ship mortar fired, deep hollow thump out of a wide tube | rocket launch |
| `torpedo_launch` x2 | 1.5 s | Torpedo pushed out of its tube by compressed air, then a heavy splash | rocket launch |
| `torpedo_hit` x2 | 3 s | Torpedo exploding under a ship, deep underwater boom, tall column of water falling back | explosion |
| `splash` x3 | 1.5 s | Large shell hitting the sea, tall splash, water raining down | silent |
| `amb_shamal` | 30 s loop | Strong desert sandstorm, hissing sand and howling wind, no music, no voices, seamless loop | silent |
| `amb_amber` | 30 s loop | Warm evening desert by the sea, light wind over dry grass, far surf, seamless loop | silent |
| `amb_inferno` | 30 s loop | Night desert with oil wells burning in the distance, low rumbling fire and wind, seamless loop | silent |
| `amb_pearl` | 30 s loop | Quiet hazy morning on a desert coast, soft surf, a few far gulls, seamless loop | silent |
