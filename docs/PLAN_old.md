# Game plan

Where the game is today, what is wrong with it, what it could become, and the order I would build it in.

-----------------
MTD // Missing to do

### New tools that make it fun

- **Breaching charge:** stick it on a wall, step back, detonate.
- **Shaped charge:** clean hole, little damage behind it.
- **Sledgehammer:** slow and quieter, opens house walls by hand.
- **Digging tool / sandbags:** make or repair cover.
- **Enemy breachers** who come through the wall instead of the door.

Performace must be fixed.

| **One small map, same start** | 48 × 48 m, you always begin in the same corner. | Random start first, then new maps (section 10). | S, then L |
| **Nothing is kept** | Close the tab and it is all gone. | Save settings, unlocks, best scores and progress. | S |

- The M249's ammo box touches the left forearm (2-3 cm), and its stock grazes the arm while sprinting (3-4 cm).
- The Winchester's stock grazes the arm when relaxed (up to 5 cm).
- Hands are simple blocks without fingers. At the normal camera height you will not notice. In a close-up or a character screen you would.
- The asset pack has only **idle, walk, run, sitting and dead** animations. Everything else is calculated by code. Vaulting, rolling, crawling, melee, opening doors and reviving all need new animations, either from code or from a free library such as Mixamo retargeted to this skeleton.

### Movement // to do

- **Vault** low walls and through windows. Enemies too. (M)
- **Dodge roll or slide,** costing stamina. (M)
- **Lean and peek** around corners. (M)
- **Doors:** open quietly, kick, lock, block, breach. (M)
- **Prone and crawl,** needed for craters and gaps under walls. (M)
- **Stairs, roofs, ladders.** Hard with this camera: upper floors must fade out. (XL)

Sounds rework
Animations rework
----------------

**Contents**

1. [The short version](#1-the-short-version)
2. [What does not work well, and how to fix it](#2-what-does-not-work-well-and-how-to-fix-it)
3. [Craters and breakable walls](#3-craters-and-breakable-walls)
4. [Core mechanics to add](#4-core-mechanics-to-add)
5. [Modes](#5-modes)
6. [Story](#6-story)
7. [Loadouts, guns and gear](#7-loadouts-guns-and-gear)
8. [Skins and progression](#8-skins-and-progression)
9. [Enemy and squad AI](#9-enemy-and-squad-ai)
10. [Maps](#10-maps)
11. [Vehicles](#11-vehicles)
12. [Screens, controls and comfort](#12-screens-controls-and-comfort)
13. [Sound and music](#13-sound-and-music)
14. [Technical work](#14-technical-work)
15. [Build order](#15-build-order)
16. [Decisions only you can make](#16-decisions-only-you-can-make)

Size labels: **S** = small change, **M** = a feature of its own, **L** = touches many systems, **XL** = a project in itself.

---

## 1. The short version // done

The base is good: shooting, throwables, reloads, cover and enemy tactics all work. What is missing is **a reason to think**. You see every enemy all the time, you carry every gun, ammo barely matters, and the only goal is "kill the wave".

Four changes would do more than anything else here:

| | Change | Why it matters most |
|---|---|---|
| 1 | **You only see what your character can see** | Without it there is no scouting, flanking, ambush or surprise. Every tactical idea depends on it. |
| 2 | **Choose a loadout, with limited ammo** | Turns 12 guns into 12 decisions. |
| 3 | **Craters and breakable walls** (your idea) | Makes your own route through the map. This can be the thing people remember about the game. |
| 4 | **Objectives** | Missions, battle royale and story all need goals other than killing. |

Build those on the current map first. Every mode then uses the same parts.

---

## 2. What does not work well, and how to fix it

Based on reading the code and on automated test fights (about 70 runs with a scripted player).

### 2.1 Hurts the game most // done

| Flaw | What happens now | Fix | Size |
|---|---|---|---|
| **No hidden information** | Enemies behind walls are drawn, and arrows point at the ones off screen. You can never be surprised, or surprise anyone. | Hide enemies out of sight. Show a fading "last seen here" marker, and a ring where you heard shots or running. | M |
| **No choices before a fight** | All 12 guns are carried at once. | Primary, secondary, throwables, one gadget (section 7). | M |
| **Ammo does not matter** | Spare ammo is unlimited for everything but the RPG. | Limited magazines, ammo on bodies and in crates. | S |
| **One goal** | Waves only, and they stop changing after wave 7. | Objectives and modes (section 5). | L |

### 2.2 Combat and balance // done

| Flaw | What happens now | Fix | Size |
|---|---|---|---|
| **Guns overlap** | M4A1 and AKM kill in 0.23 s and 0.20 s. The M249 does the same with 100 rounds. | Give each one a clear job: range, control, noise, armour damage, weight. | S |
| **Some guns have no reason to exist** | The Winchester needs 0.63 s to kill, three times slower than a rifle. | Make it accurate, quiet-handling and strong at range, or move it to a western mode. | S |
| **Fights end in an instant** | Most guns kill in under 0.4 s, so positioning mistakes cannot be recovered. | Armour plates, plus slightly lower damage for tactical modes. | M |
| **Bullets stop at anything** | A wooden crate protects as well as concrete. | Material strength: wood and thin metal let bullets through, weakened. | M |
| **Blasts are nearly blocked by cover** | A frag behind a crate does 12% damage. | Better once cover itself can be destroyed (section 3). | M |

### 2.3 Enemies // done

| Flaw | What happens now | Fix | Size |
|---|---|---|---|
| **They search too much** | Roughly 55-65% of their time is spent looking for you. | Share sightings, search in pairs, check likely hiding spots, keep pressure on. | M |
| **They sometimes stand still** | About 3-5% of the time they are "Thinking" with nothing to do. One occasionally gets stuck for over 12 s. | Always give a fallback job (watch an angle, change cover). Detect being stuck and pick a new route. | S |
| **They cut corners** | They can brush a little inside blocked ground near walls. | Smooth their path against the real wall shapes. | S |
| **They hurt themselves** | Two were killed by their own grenade in one batch of runs. | Check the safe distance again at the moment of throwing. | S |
| **They are hard to tell apart** | Four body models, no team colours. | A silhouette and colour per role, and a clear team marker. | S |
| **Same difficulty for everyone** | No easy or hard setting. | Four levels that change reaction, accuracy and teamwork, not health. | S |

### 2.4 Animation and holding guns // done

You were right about this one. I measured all 12 guns in every stance:

| Problem found | Before | Now |
|---|---|---|
| Stocks buried in the chest | 5-9 cm deep on the long guns | Rest on the vest, at most about 1 cm in the poses measured |
| RPG support hand | Inside the torso, under the chin | On the front of the tube |
| Remington and Winchester | Elbow raised, arm through the stock | Elbow down, stock visible on the shoulder |
| Pistols | Held close and high, forearm kinked up | Arms further out, at shoulder height |
| Long guns | Support hand would float off | Slides back along the gun to what the arm can reach |

Running had its own fault: sprinting away from the mouse twisted the spine past its limit, so the hands jumped 40-80 cm in one frame. Now the body turns to where it runs, the path curves instead of snapping between eight directions, and it leans into bends.

### 2.5 Sound // not done

WIP - SOUNDS.md

### 2.6 Comfort and technical // Ui must be improved

| Flaw | Fix | Size |
|---|---|---|
| No settings at all: volume, mouse speed, keys, graphics. | Settings screen. | M |
| No minimap, no tutorial. | Section 12. | M |
| Sharpness drops automatically on a slow graphics chip and never comes back up. | Raise it again when there is room, and let you lock it. | S |
| Short hitches of about 20 ms when several enemies plan at once. | Spread planning over several frames. | M |
| Small striped shadows at some wall bases. | Adjust the shadow settings per wall. | S |
| No version history. A bad change cannot be undone. | Put the project in git. **I would do this before anything else.** | S |
| Tests exist only as my temporary scripts. | Keep the test fights and the gun-clipping check inside the project. | S |
| Keyboard and mouse only. | Gamepad first, touch later. | M |

---

## 3. Craters and breakable walls

Yes, this would be very cool, and the game is in a good position for it. Walls are already simple pieces that can be switched off, and the enemies' map of where they can walk is already recalculated when a barrel explodes.

### How it would work

**Walls** // done

- Each wall becomes a row of panels about 0.5 m wide, in two layers: lower and upper.
- An explosion breaks panels within its radius. Debris flies, dust hangs, rubble stays.
- **Lower and upper gone = a doorway** you can walk through. **Only the upper gone = a firing hole** you can shoot and throw through.
- Neighbouring panels crack first, so you can see that a wall is weak.
- Enemies notice at once: new routes, new sight lines, new places to be shot from.

**Craters** // done

- The ground is pushed down in a bowl up to about 0.8 m deep, with a raised rim and scorched dirt.
- Anyone can walk in. Feet, guns, grenades and bodies follow the new ground.
- **Crouched in a deep crater, you are below the line of fire.** You can make your own cover in open ground.
- Grenades roll into craters. Deep ones slow vehicles and break roads.
- Two blasts in the same spot dig deeper, up to a limit.
- **Tunnelling:** a crater beside a thin wall or fence leaves a gap *under* it that you can crawl through.

### What breaks what // can be modified

| Material | Bullets | Frag | Breaching charge | RPG |
|---|---|---|---|---|
| Wood, doors, crates | Splinter over time | Destroyed | Destroyed | Destroyed |
| House wall | Chips only | Cracks, small hole | **Doorway** | **Large hole** |
| Concrete barrier | Nothing | Chips | Damaged version, then rubble | Rubble |
| Shipping container | Goes through thin sides | Dents | Hole in one side | Hole in one side |
| Outer map wall | Never breaks | Never | Never | Never |
| Dirt, sand | - | Small crater | Medium crater | Large crater |
| Concrete floor | - | Scorch mark | Shallow crater | Medium crater |

### Risks // Must do

- **Performance.** All fixed scenery is one merged object, which is why it runs well. I would split it into tiles and rebuild only the damaged one.
- **The floor is flat everywhere in the code.** Craters need a ground-height lookup used by feet, bullets, grenades, bodies and camera. That is most of the work.
- **Balance.** If everything breaks, cover vanishes and maps turn empty. Keep some pieces unbreakable and limit explosives.
- **Online play.** Every hole must match for all players. Fine if planned for from the start.

**Size:** walls **M**, craters **L**. I would build walls first, then craters.

---

## 4. Core mechanics to add

Ordered by how much they add for the effort.

### Seeing and being seen // done

- **Vision cone** with a small circle around you. Aiming narrows and lengthens it. (M)
- **Sound rings:** running, shots and reloads show roughly where, not exactly. (S)
- **Light and dark:** night maps, torches, shooting out lamps, flares, night vision. (L)
- **Stealth:** unaware, suspicious, alert. Silent takedowns, hiding bodies. (L)

### Combat // done

- **Armour plates** that absorb damage and are swapped by hand. (Built.)
- **Bullets through materials.** (M)
- **Suppression:** near misses blur the edges and shake your aim. (Built.)
- **Down but not out:** crawl, be revived by a teammate. (M)
- **Wounds:** bleeding needs a bandage, a leg hit slows you. For tactical modes only. (M)
- **Melee and throwing knives.** The pack has knives, swords, katanas and shields. (M)
- **Throw an enemy grenade back.** (S)
- **Mounting** the M249 or AWM on cover for control. (S)

### The world

- **Interaction key** for doors, loot, switches, bombs, hostages. Needed by nearly every mode. (S)
- **Looting** bodies and crates, with a small backpack. (M)
- **Traps:** mines, tripwires, alarms, cameras, barbed wire. (M)
- **Weather:** rain hides footsteps, fog shortens sight, wind moves smoke. (M)
- **Fire that spreads** across wood, grass and fuel. (M)

---

## 5. Modes

### 5.1 Raid (tactical)

*Plan, enter, do the job, get out.*

- Four-person squad: you and three AI teammates, later friends.
- **Planning screen:** top view of the building, choose entry points, draw routes, set "go" signals.
- **Freeze time** to give orders: hold, breach, cover this angle, stack on the door, throw smoke there.
- Jobs: rescue hostages, defuse a bomb, arrest a target, steal documents, destroy equipment.
- Enemies, hostages and traps move each time, so a plan can never be memorised.
- Scored on time, injuries, civilians and noise. One life each.
- **Needs:** vision, doors, interaction, objectives, squad orders, breakable walls.
- **Size L.** The best fit for this camera and this AI. It stays the best mode for planning; war is the one for spectacle.

### 5.2 Battle royale

*Land with nothing. Last one alive.*

- Version 1 is **you against bots**: 24-30 fighters, solo or squads of three.
- Map of about 250 × 250 m, then larger. Parachute in, loot, closing storm, supply drops, vehicles.
- Loot in five levels, armour, backpacks, attachments.
- Distant bots run on simplified rules so the computer can cope.
- Craters and holes change the map as the match goes on, so the final circle is never the same.
- A 10-minute match suits this better than 25.
- **Needs:** vision, loot, backpack, large map loading, vehicles, storm.
- **Size XL** with bots.
- **Online is a second project of the same size:** a server that runs every match, protection against cheating, lag handling, hosting costs. And it needs enough players to fill matches. I would only start it once the bot version is fun.

### 5.3 Command (strategic)

*You give orders more than you shoot.*

- Lead 3-4 squads of four on a larger map. Zoom out to command, or drop into any soldier and play.
- Hold points to earn supplies. Spend them on reinforcements, mortars, smoke, vehicles.
- Build sandbags, wire, turrets, bunkers. Trenches and craters are part of the battlefield.
- Squads keep their names and experience between battles, and death is permanent.
- **Size L-XL.** The squad AI is a good start. The interface is most of the work.

### 5.4 Siege defence

*Build by day, survive by night.*

- Improves the current wave mode: spend points between waves on walls, traps, turrets, guns and repairs.
- Enemies attack weak spots and break through walls.
- Special waves: breachers, snipers in fog, an armoured vehicle, zombies or robots.
- **Size M.** Cheapest new mode, since the waves already exist.

### 5.5 Quick modes

| Mode | Idea | Size |
|---|---|---|
| **Extraction** | Enter, loot, leave alive or lose what you carried. Great tension, reuses battle royale looting. | L |
| **Team fight** | Two bot teams, first to a score. | S |
| **Control** | Hold three zones. | S |
| **Bomb** | One side plants, the other defends. Rounds with a small budget for guns. | M |
| **Gun game** | Each kill gives the next gun. All 128 could appear. | S |
| **Infection** | Survivors against growing zombies. Models exist. | M |
| **One in the chamber** | One bullet, one knife. | S |
| **Daily challenge** | Same map and rules for everyone, one try. | S |
| **Training range** | Targets, moving dummies, time trials, test any gun. Your original idea lives on. | S |
| **Co-op** | Two on one computer, then online. | M, then XL |

### 5.6 War (the mode being built now)

*Two armies, six flags, one huge map. You are one soldier in the middle of it.*

Your idea, in the spirit of Battlefield 1. On 15 December you moved it to the front, ahead of siege. It has its own page (`war.html`) and its own map, and shares the soldiers, guns, effects and sounds with the Depot.

**From the menu to the fight**

1. **Country.** Germany or the United States, 32 soldiers each. A full army cannot be joined, so you get the other one.
2. **Squad.** Apples, Butter, Charlie and so on, five soldiers each. A person who joins takes the place of a bot; when they leave, a bot takes over again.
3. **Class and gun.** See below.
4. **Spawn point.** Your headquarters, any flag your army holds, or a squad mate who is not under fire.

**How a round goes**

- Six flags, A to F. More of your soldiers near a flag than theirs, and it slowly turns yours.
- Every flag you hold earns points. After 20 minutes the army with more points wins.
- **An army that loses every flag loses its spawn points.** Those still alive have 30 seconds to take one back. If they fail, the round is lost and a new one starts.

**Your squad is closer to you than the army**

- Everyone in your army is on the map. Your squad is green, and only your squad answers your calls: a medic, ammo, support, or an attack on the place you point at.
- Most wounds do not kill at once. You lie there for a while, and somebody from your squad can bring you back.

**Four classes**

| Class | Germany | United States | Job |
|---|---|---|---|
| **Assault** | MP 40 | Thompson | Storms flags, most grenades |
| **Medic** | Gewehr 43 | M1 Garand | Revives, drops a medical bag |
| **Support** | MG 42 | BAR | Pins people down, drops ammunition |
| **Scout** | Kar98k | Lee-Enfield | Kills from far away, flare that shows enemies |

**Bots with a character.** Some push, some hold back, snipers look for height, gunners pin you down, medics run into fire for a wounded friend. Squads decide together whether to attack, go round, hold or fall back. They are written so that the same brain can climb into a tank or a plane later.

**Bullets you can see.** Each one really flies, drops over distance and leaves a glowing streak.

**The map.** 1280 × 960 m, over 500 times the Depot yard: hills, a town, villages, farms, woods, a river, trenches and a cratered front line. Explosions dig it up and the holes stay until the round ends.

**Four parts, each one playable**

| Part | What you can play | State |
|---|---|---|
| **1. On foot** | The map, the screens, flags, rounds, 32 against 32, squads, glowing bullets | **Built 15 December, ready to test** |
| **2. Vehicles** | Jeeps and two tanks per army, for you and for bots. W is forward | **Built 15 December** |
| **3. Planes** | Two fighters, an attack plane and a bomber per army, parachutes, anti-aircraft guns | **Built 16 December, ready to test** |
| **4. Online** | A server, so that people take the place of bots. It also has to check aim and auto-fire, so nobody gains from pretending to use a touchpad | Later, needs a machine to run on |

Kept for later: shelling that walks across the field, the airship and the great tank for the losing side, jumping over fences, houses you can enter.

---

## 6. Story

**Working title: *Dead Ground*** (military term for ground you cannot see into, which fits a game about sight and craters).

You are **Mara Voss**, an engineer who opens routes for others. After a mission at a freight depot goes wrong, the army reports your unit dead and closes the file. Three of you are alive. Someone sold your position.

The theme: **every wall has another side.** You solve problems by breaking through, and the story does the same to the official version.

| Act | Mission | Place | Introduces |
|---|---|---|---|
| **1. Depot** | *Freight* | The current map | Basics, then everything goes wrong |
| | *Under the Fence* | Depot at night | Craters, crawling, stealth |
| | *Safe House* | Small-town house | Doors, rooms, choosing whom to trust |
| **2. Trail** | *Paper Soldiers* | Police station | Steal your own death report |
| | *Market Day* | Crowded old town | Civilians, no explosives allowed |
| | *Convoy* | Desert road | Vehicles, ambush, crater the road |
| | *Harbour* | Docks, cranes | Large map, several ways in |
| **3. Break** | *The Long Wall* | Military base | Full squad planning |
| | *Cooling Tower* | Ruined power plant | Collapsing building |
| | *Dead Ground* | The depot, destroyed | Return to mission 1, with every hole you made still there |

**What makes it yours**

- The depot remembers. What you destroyed in mission 1 is still destroyed in the finale.
- Three squadmates who can die for good, and later missions change: **Ilya** (marksman, talks too much), **Sef** (medic, wants to stop), **Dunn** (breacher, knows more than he says).
- Between missions: a hideout to talk, change gear, and pin evidence to a board.
- Two endings, depending on whether you publish the file or use it.

**How to tell it:** radio dialogue and short in-game scenes, portraits with text, notes to find. No long films. Needs dialogue recordings from you and roughly 10 maps. **Size XL**, but it can arrive one act at a time.

---

## 7. Loadouts, guns and gear

### Loadout

| Slot | Choice |
|---|---|
| Primary | Rifle, SMG, shotgun, marksman, machine gun |
| Secondary | Pistol, revolver, sawed-off, machine pistol |
| Throwables | 2 types, limited count |
| Gadget | 1 of the list below |
| Armour | None (fast, quiet), light, heavy (slow, loud) |
| Perk | 1 small bonus |

Everything has **weight**. Heavy gear means slower, louder and quicker to tire. Five saved loadouts, plus recommended ones for new players.

### Classes

| Class | Job | Special |
|---|---|---|
| **Assault** | Push | Faster reload after a kill |
| **Engineer** | Make routes | Breaching charge, repairs, extra crater depth |
| **Medic** | Keep the team alive | Fast revive, smoke |
| **Recon** | Find them first | Drone or sensor, marks enemies |
| **Support** | Hold ground | Machine gun, ammo box, deployable shield |
| **Marksman** | Long range | Longer vision when aiming |

### Guns

Your Arsenal folder has **128 guns and the game uses 12**. Each new one needs its hold, reload and balance set up, then passes the same clipping check I ran today. I would add them in groups:

1. **Fill the gaps (8):** marksman rifle, carbine, bullpup, machine pistol, semi-automatic shotgun, suppressed SMG, light machine gun, grenade launcher.
2. **Themed sets:** WW2 (16 available), western (8), historic (8) for special modes and gun game.
3. **The rest** as unlocks.

**Attachments (built):** suppressor, red dot, combat scope, foregrip, bipod, large magazine, on eight guns. Each gives something and costs something. Still open: laser, under-barrel launcher, and earning them by using a gun.

### Gadgets

Breaching charge, shaped charge, claymore, tripwire alarm, drone, motion sensor, riot shield, deployable cover, grappling hook, jammer, decoy that plays gunfire, medkit, ammo box, mortar marker, flare.

### More throwables

Sticky bomb, impact grenade, gas (forces people out of cover), flare, coloured signal smoke (five colours exist in the pack), throwing knife.

---

## 8. Skins and progression

### Skins

The pack has **about 110 people with a skeleton**. The game uses 4.

| Set | Examples in the pack |
|---|---|
| **Military** | Soldiers (several nations), SWAT, bomb disposal, police |
| **Street** | Mafia, cowboy, metalhead, tattooed, suit, casual |
| **Work** | Firefighter, doctor, construction, hazmat, explorer |
| **History** | Knight, samurai (2), viking, Spartan, Roman, gladiator, pirate |
| **Strange** | Astronaut, alien, skeleton, zombie, robot, sci-fi |

- All appear to share one skeleton type, so the gun handling should carry over. Each still needs checking against the chest measurements.
- **Gun skins:** camouflage, worn, gold, per-part colours. Cheap to make in code.
- **Also:** tracer colours, emotes, victory poses, badges (your Kenney packs include ranks, medals and emotes).
- **Rule:** skins never change strength. In competitive modes, teams are marked by outline colour so a skin cannot confuse anyone.

### Progression

- **Player level** unlocks gear sideways (more choices) and never makes you stronger.
- **Gun mastery:** use a gun to earn its attachments and colours.
- **Challenges:** "win without firing", "enter through a wall you made", "three kills from one crater".
- **Statistics page,** medals and match history.
- Everything earned by playing. No paid random boxes.

---

## 9. Enemy and squad AI

**Today:** five roles that share sightings, take cover, flank, push, retreat, heal and throw grenades.

**Next**

1. **Use destruction:** breach walls to reach you, avoid weak cover, hide in craters. (M)
2. **Real squad moves:** one fires while others move, split up, regroup, pull back together. (M)
3. **Better searching:** in pairs, checking corners, returning to their post when they give up. (Built.)
4. **Morale:** shaken when the leader dies, may flee or surrender. (M)
5. **Memory within a run:** camp a corner and they bring grenades, snipe and they bring smoke. (M)
6. **More roles:** medic, shield, engineer, drone operator, dog, leader, heavy. (M each)
7. **Personality:** aggressive, careful, loyal. (S)
8. **Teammates for you,** using the same AI plus orders. (L)
9. **Bosses** with a trick to work out, such as an armoured breacher who only comes through walls. (M)

**Fair rules stay:** enemies use the same body, guns and senses as you. No seeing through walls.

---

## 10. Maps

Built from what you already own.

| Map | Made from | Size | Best for |
|---|---|---|---|
| **Depot** (now) | Containers, blockhouse | 48 m | Siege, quick modes |
| **Suburb** | House walls, furniture, gardens | 80 m | Raid: rooms and doors |
| **Dead City** | 183 apocalypse pieces, wrecks | 120 m | Siege, story, infection |
| **Harbour** | Dock crane, containers, ships | 150 m | Command, story |
| **Airport** | Terminal, hangars, tower, planes | 200 m | Battle royale zone |
| **Army Base** | Barracks, bunkers, towers, tanks | 150 m | Raid, Command |
| **Old Temple** | Egypt, India or Japan sets | 100 m | Themed, sword modes |
| **Construction Site** | Scaffolding, cranes, pipes | 80 m | Destruction showcase |
| **Amusement Park** | Ferris wheel, coaster, carousel | 120 m | Night map |
| **The Front** | 30 m hill, valley and plain pieces, trenches, wire, bunkers, ruined village | 160 m, then 400 m | War |
| **The Island** | All of the above joined | 400 m+ | Battle royale |

**Tools**

- A **map editor** inside the game. Speeds up every map I build, and players could make their own. (L)
- **Random building interiors,** so raids differ each time. (M)
- **Rules for a good map:** three ways into every place, no cover that controls everything, landmarks to find your way.

---

## 11. Vehicles

- **In your folders:** over 260 cars, 11 military vehicles, 33 aircraft, plus bikes, boats, trucks and emergency vehicles.
- **Start with three:** a fast bike, a car for four, an armoured truck.
- Passengers can shoot. Tyres burst, engines smoke, fuel explodes.
- Cars are moving cover, and break light walls.
- **Tanks, armoured cars and fighters are driven by you in the war mode** (section 5.6). In the small modes a tank or helicopter works better as an event or boss.
- They only make sense on maps of 150 m or more. **Size L.**

---

## 12. Screens, controls and comfort

**Already done:** the mouse stays inside the game until you press Esc.

- **Main menu:** mode, map, loadout, with your character standing there. (M)
- **Settings:** volume per type, mouse speed, all keys, graphics level, screen shake, blood on or off. (M)
- **In-game screen in the spirit of Battlefield 1:** a two-coloured bar at the top, a round map with a compass, lettered markers, who killed whom, and thin white text straight on the picture. (M)
- **Minimap** that shows only what you know. (M)
- **Throwable wheel** on a held key. (S)
- **Tutorial** of five minutes on the training range. (M)
- **Readability:** choose crosshair colour and size, colour-blind palettes, larger text, icons for sounds. (S)
- **After each match:** what killed you, accuracy, a map of your route. (M)
- **Replay / kill camera.** (L)
- **Gamepad,** then touch. (M, L)
- **Installable desktop version.** (S)

---

## 13. Sound and music

Same rule as always: **I never generate sound in code.** You create it, or we use files you already have.

**Already in your Kenney folder:** spoken lines in a male and a female voice ("reloading", "cover me", "medic", "sniper", "go go go", "mission completed") plus music loops and short jingles. These could give enemies and teammates real voices at no cost.

**For you to generate, in order of effect**

1. Variations, 3-4 each: footsteps, M4, AKM, MP5, concrete hits, body hits.
2. Footsteps on metal, wood, dirt, water.
3. **Destruction:** wall crack, wall collapse, rubble falling, dirt blast, wood breaking, glass breaking, charge beep.
4. Doors: open, close, kick, locked.
5. Background: wind, distant fighting, night insects, rain.
6. Music: menu, calm, tense, fight, victory, defeat. Same speed and key for the middle three, so they can blend.
7. Distant versions of gunshots, and indoor versions.
8. Vehicles: start, idle, drive, brake, crash.

---

## 14. Technical work

Not exciting, but it decides whether the rest is possible.

| Work | Needed for | Size |
|---|---|---|
| **Version control** | Everything | S |
| **Tests inside the project:** fights, clipping, speed | Changing things safely | S |
| **Modes as separate files** (the rules are now inside `main.js`) | Any second mode | M |
| **Maps as data files** (the map is now written in code) | Any second map, editor | M |
| **Scenery in tiles** | Destruction, large maps | M |
| **Ground height** | Craters, hills | L |
| **AI in three levels of detail:** full, simple, counted | War, battle royale | L |
| **AI in a background thread** | More than about 12 fighters | M |
| **Simplified distant characters** | War, battle royale | M |
| **Vehicle driving, seats, armour** | War, battle royale | L |
| **Save system** | Progress, loadouts | S |
| **Load only what is needed** | More maps and guns without long waits | M |
| **Fixed time step and repeatable randomness** | Replays, online | M |
| **Server** | Online only | XL |

**Before publishing it**

- The Arsenal licence allows use in a finished game, but not sharing the raw models.
- I have not checked the licence of the pack in `Assets.blend`. That should happen before the game goes public.
- Real gun names can be trademarks. For a public release I would rename them.

---

## 15. Build order

Each phase ends with something better to play.

| Phase | Contents | Result |
|---|---|---|
| **0. Safety** | Version control, settings screen, saving. Done with the lobby. | Nothing can be lost |
| **1. Make it tactical** | *Part 1:* limited sight, footprints where you hear somebody, limited ammo, supply crates, random start, gun roles, a knife as fourth weapon, new in-game screen with map and attachments. *Part 2:* armour plates and vests, enemies that search in pairs, suppression you can feel. Both built 15 December, waiting for your test | The same map becomes a different game |
| **2. Break things** | *Part 1:* breakable walls, breaching charge, dangerous explosions, enemies that use them. Built 15 December, waiting for your test. *Part 2:* craters. Built 15 December, waiting for your test | The signature feature |
| **3. War** | *Part 1:* the big map on foot, 32 against 32, squads, flags, rounds. *Part 2:* jeeps and tanks. *Part 3:* planes. *Part 4:* online. See 5.6 | The big one |
| **3b. Left over from phase 2** | Digging under walls, breakable crates and barriers, lying down | Wanted, after the war mode |
| **3c. Siege** | Building and buying between waves, special waves, bosses | A mode about building |
| **4. Raid** | Doors, vaulting, teammates and orders, planning, objectives, Suburb map | The planning mode |
| **5. Content** | 8 new guns, attachments, skins, progression, quick modes, two maps | Reasons to come back |
| **6. Story act 1** | Three missions, hideout, dialogue | A campaign begins |
| **7. Battle royale with bots** | Loot, storm, the first large map, jeeps and armoured cars | The big mode |
| **8. Command, acts 2-3** | Strategic mode, rest of the story | |
| **9. Online** | Battle royale with friends | |

**Why war now?** It is the hardest mode, and you asked for it first. It brings vehicles, a large map and an AI for crowds, which battle royale needs as well.

**Why not battle royale first?** It needs almost everything else: vision, loot, armour, vehicles, a large map and faster AI. Built first, it would be large and empty.

**What I would leave out:** multi-floor buildings (poor fit for this camera), crafting, and hunger or thirst.

---

## 16. Decisions only you can make

1. **What comes first?** Decided on 15 December: the war mode, straight after phase 2.
2. **Realistic or arcade?** Wounds, permanent death and limited sight, or faster and more forgiving. I suggest realistic for Raid and story, arcade for quick modes.
3. **Serious or playful?** Soldiers only, or astronauts and samurai too. I suggest serious in the story, anything goes elsewhere.
4. **Just for you and friends, or public?** This decides licences, names and whether online is worth it.
5. **Is the story direction right?** Names, theme and places are all easy to change now.

Zombie mode

### 16 December, after the first plane test
Tank smoke (G), roll (B), slide (C while running), revive and get-up moves from the user's Mixamo files (`tools/export_moves.py` -> `public/models/moves.json`, `src/moves.js`), new sounds in use, calmer crops, take-off protection for planes, Back to lobby on the deploy and pause screens. Prone (Z) and vaulting (run or Space) built the same day, bots use both; camera presets moved to Y. Not used yet: crawling while down, doors, kicks, hit reactions.
