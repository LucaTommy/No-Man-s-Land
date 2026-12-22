# New sounds to make

These play as soon as the file is in `sounds/` (until then a stand-in or nothing plays):

- `bismarck_mortar`: the 60 cm mortar of the Bismarck. A very deep, heavy thump, then a long low roll over the water, about 3 seconds

These are for the new map rules. I connect them to the game once they are recorded:

- `sandstorm`: a loop of heavy wind full of sand, 20 to 30 seconds
- `fuel_fire`: a loop of a big, roaring fuel fire, 10 to 15 seconds
- `barrage_far`: artillery landing far away, several dull thuds one after the other, 6 to 10 seconds
- `bridge_collapse`: a stone and steel bridge breaking and falling into water, 4 to 6 seconds
- `power_cut`: the electricity of a city going off: a deep clunk, then a hum that dies, 2 to 3 seconds
- `siren`: an old air raid siren, one rise and fall, 6 to 8 seconds
- `ramp_drop`: the steel ramp of a landing craft falling onto a beach, 1 to 2 seconds

For the letter at the end of a round. The game already asks for these, so they work as soon as they are in the folder:

- `letter_fall`: paper fluttering down through light wind, close to you, 3 to 4 seconds
- `letter_grab`: a leather glove catching an envelope, short
- `letter_open`: a wax seal breaking, the envelope opening and paper unfolding, 1.5 to 2 seconds
- `letter_stamp`: a rubber stamp pressed firmly on paper on a wooden desk, short

For the orders of the day and the medals. The game already asks for these, so they work as soon as they are in the folder:

- `order_done`: a pencil ticking off a line on paper, then a short tap on the table, under 1 second. Quiet: it plays in the middle of a battle
- `medal`: a heavy medal with its ribbon swinging against a uniform button, one clear, warm ring of metal, about 1.5 seconds. No fanfare
- `letter_case`: a small leather case with a brass catch: the click, then the lid opening on a stiff hinge, about 1 second

For the lobby. I connect them once they are recorded:

- `crate_open`: the wooden lid of an army crate levered up on two iron hinges, a creak and a knock at the end, about 1.5 seconds
- `crate_take`: something heavy lifted out of dry straw, short
- `crate_wear`: a brush of paint over metal, two strokes, about 1 second
- `lobby_projector`: a loop of an old film projector rattling, 10 to 15 seconds
- `lobby_paper`: a sheet of paper pinned to a wooden board, short
- `lobby_teleprinter`: a loop of a teleprinter in a tent next door, 8 to 12 seconds
- `lobby_guns_far`: artillery very far away, a few dull thuds, 10 to 15 seconds
- `lobby_canvas`: a loop of tent canvas moving in the wind, 15 to 20 seconds
- `lobby_radio`: a loop of low, unclear voices over a field radio, 15 to 20 seconds
- `lobby_fire`: a loop of a small campfire, 10 to 15 seconds

Already recorded, but waiting for the thing that makes the sound (they are not loaded until then, see `LATER` in `src/audio.js`):

- Guns: `akb15`, `qbz192`, `troy_par`, `ba50`, `sks`, `mrad`, `m240b`, `m60`, `rpd`, `rpk`, `ultimax`, `chauchat`, `lewis`, `madsen`, `dp28`, `bren`, `smle`, `panzerfaust3`, and `drum_in`, `drum_out`
- Vehicles: `t62`, `wyvern`

# Lobby, menus and music

Put these in a new folder `sounds/Lobby`. The game does not ask for them yet: I connect them when the files are there. All without voices, unless it says so.

## Music

Instrumental, no singing. Start softly, without a hard first beat. The lobby pieces must loop: the end should lead back into the start.

- `music_lobby_old`: headquarters in 1944. Slow, sad and proud: low strings, a lonely horn, a soft snare drum far away. 2 to 3 minutes, loop
- `music_lobby_modern`: headquarters today. Dark and tense: deep pulsing synth, low strings, slow heavy drums. 2 to 3 minutes, loop
- `music_loading`: the way to the battle. Drums and strings that build up and stay tense, 30 to 40 seconds, loop
- `music_last_minutes`: the last two minutes of a close round. Fast war drums and short, hard strings, no melody, so that shots stay easy to hear. 60 seconds, loop
- `music_victory`: the end of a won round. Full orchestra, brass and choir "aah", big but dignified, 12 to 15 seconds, fades out
- `music_defeat`: the end of a lost round. One cello or trumpet over quiet strings, 12 to 15 seconds, fades out

## Buttons and pages

Real objects from a headquarters, no electronic beeps. Dry, close and quiet.

- `ui_hover`: a fingertip brushing over paper, very soft, under 0.1 seconds. Three versions
- `ui_click`: a small metal switch or typewriter key, under 0.15 seconds. Three versions
- `ui_back`: the same switch going back, a little lower, under 0.15 seconds
- `ui_page`: turning one page of a heavy paper file, 0.4 seconds. Three versions
- `ui_switch`: the click of a turning radio knob, for the settings, under 0.1 seconds
- `ui_error`: a dull, short knock on wood, for a wrong code, 0.2 seconds
- `ui_deploy`: the big red button. A heavy lever pulled down, then a deep hit that rings out, 1.5 seconds

## The stations of the headquarters

- `lobby_map`: a big paper map spread out on a wooden table, 0.8 seconds
- `lobby_projector`: an old film projector starting and clicking on, 1.5 seconds (news)
- `lobby_radio`: turning through radio static, 1 second (settings)
- `lobby_phone_up`: picking up the receiver of an old field telephone, 0.6 seconds (friends)
- `lobby_phone_ring`: a field telephone ringing twice, 2 seconds, when a friend joins your battle
- `crate_open`: a crowbar opening a nailed wooden crate, the lid creaking and falling back, 2 seconds
- `crate_take`: lifting a thing out of straw, 0.8 seconds
- `rank_up`: one deep drum hit and a short, proud brass chord, 2 to 3 seconds, for a new level

## Life in the camp

- `camp_fire`: a small crackling fire, 20 to 30 seconds, loop
- `camp_rain`: rain on a tent roof, 30 seconds, loop
- `camp_talk`: a few soldiers talking quietly far away, no words to understand, 20 to 30 seconds, loop
- `camp_truck`: a truck driving past in the distance, 6 to 8 seconds
- `camp_plane`: a plane passing high above, 8 to 10 seconds
