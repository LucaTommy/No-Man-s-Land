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

- Guns: `sks`, `mrad`, `m240b`, `m60`, `rpd`, `rpk`, `ultimax`, `chauchat`, `lewis`, `madsen`, `dp28`, `bren`, `smle`, `panzerfaust3`, and `drum_in`, `drum_out`
- Vehicles: `t62`, `wyvern`

# Lobby, menus and music

All recorded and in the game since 22 December (`src/music.js`, `src/clicks.js`, `src/lobby/sound.js`). A new version of a piece is simply one more file with a number, such as `music_lobby_old5`.

# Voices without words, for the dialogues

One recording fits many lines, in every language, so **no real words may be understood**: mumbled, made-up syllables, only the feeling is clear. **All recorded and in the game: a is the male voice, c the female one.** Every soldier keeps one of the two, and it stays at these two.

- Dry and close: no radio crackle, room echo, music or battle in the background. The game adds distance and walls itself, and I can add the muffled sound there.
- One person per file, starting at once, without silence at the beginning.
- Names: `voice_a_calm1`, `voice_a_calm2`, `voice_b_calm1`... The letter is the person, so a soldier always keeps the same voice.
- Three people: **a** deep and rough, older. **b** ordinary, young. **c** higher and nervous, or a woman.
- Smallest useful set: voices a and b, two takes of each kind (52 files). All of it: three voices, three takes (117 files).

Quiet:

- `voice_a_calm`: a tired, low mumble, like somebody chatting by a fire, 2 to 3 seconds
- `voice_a_ask`: a short mumble that goes up at the end, a question, 1 to 1.5 seconds
- `voice_a_yes`: a short grunt that means "yes, understood", 0.5 seconds
- `voice_a_hush`: a sharp, whispered "shh", 0.5 to 1 second
- `voice_a_laugh`: a short, relieved laugh through the nose, 1 second

In a fight:

- `voice_a_order`: a firm, short command, 1 to 1.5 seconds
- `voice_a_shout`: an urgent call over the noise, 1 to 1.5 seconds
- `voice_a_warn`: a sudden, frightened warning, one or two syllables, 0.5 to 1 second
- `voice_a_cheer`: a hoarse shout of joy, 1 to 1.5 seconds

Dramatic:

- `voice_a_pain`: a cry of pain through the teeth, 1 second (longer than `hurt`, he is lying on the ground)
- `voice_a_weak`: weak, trembling breath and moaning, 2 to 3 seconds
- `voice_a_comfort`: a soft, warm, slow mumble, somebody calming a wounded friend, 2 to 3 seconds
- `voice_a_shock`: a broken "no" that is almost only breath, 1 to 1.5 seconds

## Vehicles that break (22 December)

Everything works without these: until they are here, the game uses the metal hit sound you already made. All of them close by, dry, no music.

- `break_track`: a tank track snaps and slaps on the ground, heavy chain, 1.5 seconds
- `break_engine`: a big engine takes a hit, bangs and coughs, 1.5 seconds
- `engine_cough`: the same engine running badly, a loop of 3 to 4 seconds
- `break_turret`: heavy steel jams, a short grinding screech, 1 second
- `break_wing`: thin metal tears in the wind, 1 second
- `part_fixed`: a last turn with a big wrench and a clunk, 0.7 seconds

## Operations: One Day (22 December)

Everything works without these: until they are here, sounds you already made are used. All of them close by, dry, no music.

- `op_hammer`: hammering on wood, three or four hits, 1.5 seconds (building the bridge and cover)
- `op_wrench`: a wrench working on steel, 1.5 seconds (repairing)
- `op_cut`: a thick cable is cut, a snap with a few sparks, 0.8 seconds
- `op_bridge`: the last part of a wooden bridge falls into place, heavy, 1.5 seconds
- `op_howitzer`: a field gun fires, deep and dry, 2 seconds
- `op_generator`: a small diesel generator running, a loop of 4 seconds
- `op_generator_die`: the same generator coughs and stops, 2 seconds
- `op_radio`: soft radio noise with voices nobody can understand, a loop of 5 seconds

## Operations: The Drowned Town (23 December)

Everything works without these: until they are here, sounds you already made are used, or it stays quiet. Dry, no music.

- `op_siren`: an old hand siren on the dam, rising and falling, 5 seconds (the flood is coming)
- `op_flood`: a lot of water rushing through a narrow gate, a loop of 5 seconds
- `op_wheel`: a big rusty wheel is turned, squeaking iron, 2 seconds
- `op_gate`: a heavy steel sluice falls shut under water, deep, 1.5 seconds
- `op_barge`: a slow diesel boat engine, a loop of 4 seconds
- `op_drown`: a tank engine swallows water, coughs and dies, 2 seconds
- `op_flag`: a flag goes up a pole, rope and cloth in the wind, 1.5 seconds

## Operations: The Hollow Mountain (23 December)

Everything works without these: until they are here, sounds you already made are used, or it stays quiet. Dry, no music.

- `op_doors`: two heavy steel doors slide open in the rock, grinding, 2 seconds (players listen for this one: it is the moment to attack the gun)
- `op_cannon`: a very big gun fires from inside a cave, deep, with the echo of the tunnel, 3 seconds
- `op_flak`: one shot of an anti-aircraft gun, sharp and dry, 0.6 seconds
- `op_tunnel`: boots running through a long tunnel, with echo, 2 seconds (you hear it while you walk through the mountain)
- `op_rocks`: rocks roll down a slope, 5 seconds

## Operations: Iron Island (24 December)

Everything works without these: until they are here, sounds you already made are used, or it stays quiet. Dry, no music.

- `op_lift`: a big electric ship lift moving, deep hum and chains, a loop of 4 seconds
- `op_lift_stop`: the lift platform locks into place, heavy steel clang, 1.2 seconds
- `op_lift_bell`: three short warning beeps before the lift moves, 1.5 seconds
- `op_catapult`: a catapult throws a jet off the ship, steam hiss, a hard slam and a long rush, 3 seconds (the big one)
- `op_deckgun`: a short burst of a fast anti-aircraft gun on a ship, 1 second
- `op_hull`: the hull of a huge stranded ship groans, 4 seconds
