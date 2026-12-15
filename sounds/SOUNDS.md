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
| `rpg_launch` | 1.2 s | RPG-7 launch, hard thump then a rocket whoosh leaving |

## 2. Explosions and throwables

| File | Length | Prompt |
| --- | --- | --- |
| `explosion` x3 | 2.5 s | Grenade explosion, close, deep punch, debris falling at the end |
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
| `hurt` x3 | 0.4 s | Man grunts in pain, short |
| `death` x3 | 0.9 s | Man's short dying groan |
| `enemy_alert` x3 | 0.8 s | Soldier shouts "Contact!", tense, at a distance (silent until you add it) |
| `heal` | 0.9 s | Bandage unwrapped and pulled tight |
| `pickup` | 0.4 s | Ammo box picked up, short rattle |

## 6. Feedback

| File | Length | Prompt |
| --- | --- | --- |
| `hit_marker` | 0.1 s | Very short soft tick, confirms a hit |
| `headshot` | 0.25 s | Short crisp metallic ding, confirms a headshot |
| `wave_start` | 1.5 s | Short low military horn, warning |
| `wave_clear` | 1.5 s | Short calm two-note signal, all clear |
