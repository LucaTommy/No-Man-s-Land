import { MODERN } from './era.js';

// The guns of the vehicles, and the rockets people carry against them. Same meaning of every field as in ../weapons.js.

/** What is bolted on. load: seconds to reload. face: how much of a hit goes through the front, the side, the back. */
const MG = { heavy: true, mode: 'auto', cls: 'Machine gun', flash: 1.1 };
/** How fast a mortar bomb has to leave the tube to come down `l` metres away, at a steep angle: more powder for more distance. */
export const charge = (l) => Math.sqrt((9.8 * l) / 0.93);
export const ARMS = {
  kwk36: { id: 'kwk36', name: 'Tiger cannon', cls: 'Cannon', speed: 240, dmg: 380, blast: [6.4, 250], crater: 'shell', load: 5.2, carry: 30, kick: 1.15, heavy: true, flash: 3, reach: 480 },
  m3: { id: 'm3', name: 'Sherman cannon', cls: 'Cannon', speed: 230, dmg: 310, blast: [6, 220], crater: 'shell', load: 3.9, carry: 36, kick: 0.85, heavy: true, flash: 2.6, reach: 460 },
  kwk39: { id: 'kwk39', name: 'Panzer III cannon', cls: 'Cannon', speed: 240, dmg: 235, blast: [4.8, 175], crater: 'shell', load: 3, carry: 40, kick: 0.7, heavy: true, flash: 2.2, reach: 430 },
  kwk37: { id: 'kwk37', name: '3.7 cm cannon', cls: 'Cannon', speed: 240, dmg: 140, blast: [3.4, 120], crater: 'rocket', load: 1.9, carry: 60, kick: 0.4, heavy: true, flash: 1.7, reach: 380 },
  mg34: { ...MG, id: 'mg34', name: 'MG 34', rpm: 780, mag: 75, carry: 750, load: 3.2, dmg: 24, speed: 270, falloff: 55, spread: 0.6 },
  browning_30: { ...MG, id: 'browning_30', name: 'Browning .30', rpm: 540, mag: 100, carry: 700, load: 3.6, dmg: 31, speed: 270, falloff: 55, spread: 0.55 },
  browning_50: { ...MG, id: 'browning_50', name: 'Browning .50', rpm: 470, mag: 60, carry: 480, load: 4, dmg: 46, speed: 300, falloff: 70, spread: 0.5 },
  panzerfaust: { id: 'lnch_panzerfaust_60', name: 'Fist Rocket', rocket: true, cls: 'Rocket', speed: 62, dmg: 430, near: 3.4, blast: [3.8, 150], crater: 'rocket', heavy: true, flash: 1.6 },
  bazooka: { id: 'lnch_bazooka', name: 'Tube Rocket', rocket: true, cls: 'Rocket', speed: 78, dmg: 390, near: 3.4, blast: [3.8, 150], crater: 'rocket', heavy: true, flash: 1.6 },
};
/** Guns of the planes and against them. air: what one hit does to a plane; everything else does a fifth of its damage. `puff`: bursts close to a plane. */
const WING = { hull: 0.8, ...MG, carry: Infinity, speed: 340, falloff: 170, spread: 0.45, flash: 1 };
Object.assign(ARMS, {
  mg151: { ...WING, id: 'mg151', name: 'Cannon and machine guns', rpm: 860, mag: 110, load: 3.2, dmg: 34, air: 17 }, mg17: { ...WING, id: 'mg17', name: 'MG 17', rpm: 800, mag: 130, load: 3.4, dmg: 26, air: 11 }, mg131: { ...WING, id: 'mg131', name: 'MG 131', rpm: 560, mag: 90, load: 3.6, dmg: 30, air: 13 }, mg81: { ...WING, id: 'mg81', name: 'MG 81', rpm: 900, mag: 100, load: 3.4, dmg: 22, air: 8, spread: 0.9 },
  m2_six: { ...WING, id: 'm2_six', name: 'Six machine guns', rpm: 960, mag: 120, load: 3.2, dmg: 32, air: 15.5 }, m2_eight: { ...WING, id: 'm2_eight', name: 'Eight machine guns', rpm: 1100, mag: 150, load: 3.6, dmg: 32, air: 14 }, m2_nose: { ...WING, id: 'm2_nose', name: 'Nose guns', rpm: 760, mag: 120, load: 3.6, dmg: 32, air: 14 },
  mortar81: { id: 'mortar81', name: '21 cm mortar', cls: 'Cannon', mode: 'semi', rpm: 20, mag: 1, carry: 40, load: 14, speed: 60, dmg: 1100, blast: [18, 760], steel: 4, crater: 'shell', kick: 2.4, heavy: true, flash: 4, spread: 0.3, life: 24, lob: true, range: [45, 640] },      // lobbed high from a ship's deck onto a spot picked from above (mortar.js), only while she lies still
  field105: { id: 'field105', name: 'Howitzer', cls: 'Cannon', mode: 'semi', rpm: 20, mag: 1, carry: Infinity, load: 11, speed: 60, dmg: 480, blast: [9, 340], steel: 2, crater: 'shell', kick: 1, heavy: true, flash: 3, spread: 0.35, life: 24, lob: true, small: true, range: [50, 560] },      // the two guns of an operation (howitzer.js)
  mortar12: { id: 'mortar12', name: '12 cm mortar', cls: 'Cannon', mode: 'semi', rpm: 20, mag: 1, carry: 18, load: 9, speed: 60, dmg: 560, blast: [9.5, 360], steel: 2, crater: 'shell', kick: 0.9, heavy: true, flash: 2.6, spread: 0.35, life: 24, lob: true, small: true, range: [35, 320] },      // on the back of one tank of each army
  navy105: { id: 'navy105', name: '10.5 cm naval gun', cls: 'Cannon', mode: 'auto', rpm: 14, mag: 2, carry: 400, load: 3.2, speed: 320, dmg: 520, blast: [8, 340], crater: 'shell', kick: 1.8, heavy: true, flash: 4.4, spread: 0.35, life: 4, arc: true },
  navy88: { id: 'navy88', name: '8.8 cm deck gun', cls: 'Cannon', mode: 'auto', rpm: 12, mag: 1, carry: 300, load: 4.5, speed: 300, dmg: 430, blast: [6.6, 270], crater: 'shell', kick: 1.4, heavy: true, flash: 3.6, spread: 0.4, life: 4, arc: true },
  flak38: { ...MG, id: 'flak38', name: 'Flak 38', rpm: 300, mag: 20, carry: Infinity, load: 2.2, dmg: 60, air: 24, speed: 330, falloff: 220, spread: 0.35, flash: 1.8, puff: true }, twin20: { ...MG, id: 'twin20', name: 'Twin 20 mm', rpm: 400, mag: 30, carry: Infinity, load: 2.8, dmg: 55, air: 18, speed: 330, falloff: 220, spread: 0.45, flash: 1.8, puff: true },
}); ARMS.mg34.air = 7; ARMS.browning_30.air = 8; ARMS.browning_50.air = 12;
/** What hangs under the wings, or inside. n: how many. gap: seconds between two. load: seconds until the racks are full again. steel: how much of the blast a tank feels. */
export const RACKS = {
  roll: { id: 'roll', name: 'Barrel roll', roll: true, n: 1, gap: 0.9, load: 4.5 },
  bk37: { id: 'bk37', name: '37 mm cannons', n: 6, gap: 0.5, load: 11, kick: 2, speed: 330, dmg: 215, blast: [2.6, 120], crater: 'rocket', heavy: true, flash: 2.4 },
  rockets: { id: 'hvar', name: 'Rockets', n: 4, pair: 2, gap: 0.4, load: 13, speed: 105, rocket: true, dmg: 250, blast: [4.6, 170], crater: 'rocket', heavy: true, flash: 1.4 },
  bomb: { id: 'bomb', name: 'Bomb', bomb: true, big: true, n: 1, gap: 1, load: 20, fall: 15, r: 10, power: 330, steel: 4.4 }, bomb_us: { id: 'bomb', name: 'Bomb', bomb: true, big: true, us: true, n: 1, gap: 1, load: 20, fall: 15, r: 10, power: 330, steel: 4.4 },
  stick: { id: 'bomb_small', name: 'Bombs', bomb: true, n: 10, gap: 0.24, load: 17, fall: 15, r: 7.6, power: 240, steel: 1.9 }, stick_us: { id: 'bomb_small', name: 'Bombs', bomb: true, us: true, n: 10, gap: 0.24, load: 17, fall: 15, r: 7.6, power: 240, steel: 1.9 },
};
// Today's air war. seek: it steers itself at the plane it was locked on; flares make it lose its way.
Object.assign(ARMS, {
  gau25: { ...WING, id: 'gau25', name: '25 mm cannon', rpm: 900, mag: 180, load: 3.4, dmg: 40, air: 19, speed: 420 },
  chin30: { ...WING, id: 'chin30', name: '30 mm chin gun', rpm: 300, mag: 90, load: 5, dmg: 30, air: 16, speed: 330, spread: 1.4, blast: [1.2, 22], crater: 'rocket', heavy: true, flash: 1.3 },
  gau8: { ...WING, id: 'gau8', name: '30 mm rotary cannon', rpm: 900, mag: 120, load: 5, dmg: 30, air: 14, speed: 400, spread: 0.9, blast: [1.2, 22], crater: 'rocket', heavy: true, flash: 1.4 },
  mini: { ...WING, id: 'mini', name: 'Minigun', rpm: 1500, mag: 300, load: 5, dmg: 13, air: 7, speed: 360, spread: 1.6 },
});
Object.assign(RACKS, {
  aam: { id: 'aam', name: 'Missiles', n: 4, gap: 0.8, load: 18, speed: 115, rocket: true, seek: true, agile: 2.4, dmg: 520, air: 520, blast: [5, 220], crater: 'rocket', heavy: true, flash: 1.6 },
  hydra: { id: 'hydra', name: 'Rockets', n: 8, pair: 2, gap: 0.3, load: 22, speed: 115, rocket: true, dmg: 220, blast: [3.6, 120], crater: 'rocket', heavy: true, flash: 1.2 },
  pods: { id: 'pods', name: 'Rockets', n: 6, pair: 2, gap: 0.3, load: 20, speed: 110, rocket: true, dmg: 160, blast: [3, 90], crater: 'rocket', heavy: true, flash: 1 },
  flares: { id: 'flares', name: 'Flares', n: 3, gap: 1.5, load: 16 },
});
/** What a tank throws with V. Today: burning flares that a missile follows instead. In 1944: a signal flare over the place it points at. */
export const TOSS = MODERN ? { id: 'tossed', name: 'Flares', mag: 3, carry: Infinity, rpm: 40, load: 18 } : { id: 'tossed', name: 'Signal flare', mag: 1, carry: Infinity, rpm: 40, load: 40 };
export const rackName = (id) => Object.values(RACKS).find((r) => r.id === id)?.name.replace(/s$/, '');
// Today's guns on vehicles.
Object.assign(ARMS, {
  kodiak120: { id: 'kodiak120', name: '120 mm cannon', cls: 'Cannon', speed: 300, dmg: 420, blast: [6.8, 270], crater: 'shell', load: 5.5, carry: 32, kick: 1.2, heavy: true, flash: 3.2, reach: 600 },
  ac30: { id: 'ac30', name: '30 mm autocannon', cls: 'Cannon', mode: 'auto', rpm: 220, mag: 20, speed: 320, dmg: 95, blast: [2.6, 80], crater: 'rocket', load: 4.5, carry: 200, kick: 0.22, heavy: true, flash: 1.6 },
  coax762: { ...MG, id: 'coax762', name: 'Coaxial gun', rpm: 750, mag: 100, carry: 800, load: 3.4, dmg: 26, speed: 300, falloff: 60, spread: 0.5 },
  twin35: { ...MG, id: 'twin35', name: 'Twin 35 mm', mode: 'auto', rpm: 550, mag: 40, carry: 640, load: 4, dmg: 50, air: 30, speed: 560, falloff: 420, reach: 480, fuse: 0.95, spread: 0.4, flash: 1.8, puff: true, light: true, kick: 0.08 },
  hmg50: { ...MG, id: 'hmg50', name: 'Heavy machine gun', rpm: 520, mag: 80, carry: 560, load: 4, dmg: 44, speed: 320, falloff: 75, spread: 0.45 },
});
// The Bastion's two launchers, three missiles each: one press sends all six. At aircraft they steer themselves, but each is weak
// and flares fool most of them; at anything on the ground they fly straight where they are aimed.
ARMS.sam = { id: 'sam', name: 'Missiles', salvo: true, mag: 6, carry: Infinity, rpm: 400, load: 14, speed: 120, rocket: true, seek: true, agile: 3.4, dmg: 110, air: 110, blast: [2.6, 70], crater: 'rocket', heavy: true, flash: 1.1 };
ARMS.sam_r = { ...ARMS.sam, id: 'sam_r', name: 'Rockets', salvo: false, seek: false, speed: 105, dmg: 140, blast: [3.2, 100] };
// The ships and the carrier of Amber Coast. guided: the missiles of missile.js. smart: a mortar that fires under way, with shells that think.
Object.assign(ARMS, {
  navy127: { ...ARMS.navy105, id: 'navy127', name: '127 mm gun', rpm: 24, mag: 6, carry: 600, load: 4.5, dmg: 430, blast: [7, 300], spread: 0.2, speed: 420 },
  navy380: { ...ARMS.navy105, id: 'navy380', name: '38 cm guns', rpm: 40, mag: 2, carry: 200, load: 13, speed: 330, dmg: 1300, air: 1500, near: 9, blast: [17, 760], mighty: true, steel: 3, kick: 3, flash: 7, spread: 0.9 },
  navy150: { ...ARMS.navy105, id: 'navy150', name: '15 cm guns', rpm: 24, mag: 3, load: 7, dmg: 420, air: 420, near: 6, blast: [8, 320], spread: 0.5 },
  mortar600: { ...ARMS.mortar81, id: 'mortar600', name: '60 cm mortar', carry: Infinity, load: 24, dmg: 3200, blast: [32, 1600], steel: 5, kick: 4, flash: 8, range: [130, 1000] },
  navy76: { ...ARMS.navy105, id: 'navy76', name: '76 mm gun', rpm: 55, mag: 12, carry: 900, load: 4.5, speed: 430, dmg: 210, blast: [4.4, 170], kick: 0.8, flash: 3, spread: 0.3 },
  twin30: { ...ARMS.twin35, id: 'twin30', name: 'Twin 30 mm', mag: 60, carry: Infinity, load: 3.4, dmg: 44, air: 24 },
  ac40: { ...ARMS.ac30, id: 'ac40', name: '40 mm cannon', rpm: 130, mag: 12, load: 4, dmg: 130, blast: [3.2, 110], carry: 180, speed: 380 },
  mortar120: { ...ARMS.mortar81, id: 'mortar120', name: 'Smart mortar', smart: true, rpm: 70, mag: 6, carry: 90, load: 10, dmg: 900, blast: [12, 430], steel: 2.6, range: [60, 1250] },
  // The submarine's monster: one huge missile up into the sky, where it opens and nine warheads pick their own targets on the way down.
  mirv: { ...ARMS.mortar81, id: 'mirv', name: 'Leviathan', smart: true, heads: 9, spreadOut: 62, rpm: 60, mag: 1, carry: 6, load: 55, dmg: 640, blast: [13, 430], steel: 2.4, range: [120, 1500] },
  spear: { id: 'spear', name: 'Guided missiles', cls: 'Rocket', guided: true, rpm: 70, speed: 92, agile: 1.8, range: 1400, dmg: 720, air: 460, blast: [8, 320], steel: 2, crater: 'shell', heavy: true, flash: 2.4 },
  // The one you fly yourself: slower, so you can steer it, with fuel for a quarter of a minute and a much bigger charge.
  cruise: { id: 'cruise', name: 'Guided missile', cls: 'Rocket', guided: true, rpm: 70, speed: 62, agile: 2.2, range: 680, dmg: 1700, air: 900, blast: [16, 700], steel: 4, crater: 'shell', heavy: true, flash: 3 },
  lance: { id: 'lance', name: 'Guided missiles', cls: 'Rocket', guided: true, mag: 4, carry: 36, rpm: 55, load: 11, speed: 88, agile: 2.6, range: 800, dmg: 640, air: 420, blast: [4.5, 170], steel: 1.2, crater: 'rocket', heavy: true, flash: 1.6 },
});
Object.assign(RACKS, {
  gbu: { id: 'bomb', name: 'Bombs', bomb: true, big: true, us: true, n: 2, gap: 0.7, load: 18, fall: 15, r: 10.5, power: 340, steel: 4.4 },
  carpet: { id: 'bomb', name: 'Bunker busters', bomb: true, big: 2.6, steer: 26, us: true, n: 6, gap: 0.34, load: 20, fall: 19, r: 15, power: 540, steel: 4.4 },
  none: { id: 'none', n: 0, gap: 1, load: 999 }, barrage: { id: 'barrage', name: 'Artillery', bomb: true, n: 1, gap: 1, load: 1, fall: 15, r: 7.4, power: 250, steel: 2 },
  // The Ka-52's: they ride a beam to wherever you point, all the way, so they go round corners and no flare fools them.
  vikhr: { id: 'vikhr', name: 'Beam missiles', beam: true, n: 6, gap: 1.1, load: 20, speed: 78, range: 620, rocket: true, seek: true, agile: 4, dmg: 520, air: 420, blast: [4.6, 180], steel: 1.2, crater: 'rocket', heavy: true, flash: 1.5 },
  pike: { id: 'pike', name: 'Guided missiles', n: 6, gap: 1, load: 22, speed: 95, rocket: true, seek: true, agile: 2.8, dmg: 480, air: 420, blast: [4.4, 170], crater: 'rocket', heavy: true, flash: 1.4 },
});
ARMS.rpg7 = { id: 'lnch_rpg7', name: 'Rocket Tube R7', rocket: true, cls: 'Rocket', speed: 82, dmg: 460, near: 3, blast: [4, 160], crater: 'rocket', heavy: true, flash: 1.7 };
/** The homing launcher. lock: seconds it has to look at a vehicle before it follows it; range: from how far. Flares and smoke fool it. */
ARMS.stinger = { id: 'lnch_fim92_stinger', name: 'Homing Launcher', rocket: true, seek: true, lock: 0.9, range: 260, agile: 2.5, cls: 'Rocket', speed: 92, dmg: 340, air: 420, blast: [3.6, 140], crater: 'rocket', heavy: true, flash: 1.7 };
export const ROCKET = MODERN ? [ARMS.rpg7, ARMS.rpg7] : [ARMS.panzerfaust, ARMS.bazooka];
// The three guns in the side of the AC-130, light, medium and heavy. They load by themselves and never run out while she is there.
Object.assign(ARMS, {
  ac130_25: { ...ARMS.ac30, id: 'ac130_25', name: '25 mm cannon', rpm: 420, mag: 80, carry: Infinity, load: 3, speed: 420, reach: 700, life: 2.4, spread: 0.5, dmg: 80, blast: [3.4, 95], kick: 0.12, flash: 1.8 },
  ac130_40: { ...ARMS.ac30, id: 'ac130_40', name: '40 mm cannon', rpm: 120, mag: 10, carry: Infinity, load: 3.6, speed: 340, reach: 700, life: 3, arc: true, spread: 0.25, dmg: 320, blast: [8, 320], steel: 1.2, kick: 0.5, flash: 2.6 },
  ac130_105: { ...ARMS.ac30, id: 'ac130_105', name: '105 mm howitzer', mode: 'semi', rpm: 60, mag: 1, carry: Infinity, load: 5.5, speed: 260, reach: 700, life: 4, arc: true, mighty: true, spread: 0.1, dmg: 1500, blast: [17, 900], steel: 2.6, crater: 'shell', kick: 1.4, flash: 6 },
});
