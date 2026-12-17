// The guns of the vehicles, and the rockets people carry against them. Same meaning of every field as in ../weapons.js.

/** What is bolted on. load: seconds to reload. face: how much of a hit goes through the front, the side, the back. */
const MG = { heavy: true, mode: 'auto', cls: 'Machine gun', flash: 1.1 };
export const ARMS = {
  kwk36: { id: 'kwk36', name: 'Tiger cannon', cls: 'Cannon', speed: 240, dmg: 380, blast: [6.4, 250], crater: 'shell', load: 5.2, carry: 30, kick: 1.15, heavy: true, flash: 3 },
  m3: { id: 'm3', name: 'Sherman cannon', cls: 'Cannon', speed: 230, dmg: 310, blast: [6, 220], crater: 'shell', load: 3.9, carry: 36, kick: 0.85, heavy: true, flash: 2.6 },
  mg34: { ...MG, id: 'mg34', name: 'MG 34', rpm: 780, mag: 75, carry: 750, load: 3.2, dmg: 24, speed: 270, falloff: 55, spread: 0.6 },
  browning_30: { ...MG, id: 'browning_30', name: 'Browning .30', rpm: 540, mag: 100, carry: 700, load: 3.6, dmg: 31, speed: 270, falloff: 55, spread: 0.55 },
  browning_50: { ...MG, id: 'browning_50', name: 'Browning .50', rpm: 470, mag: 60, carry: 480, load: 4, dmg: 46, speed: 300, falloff: 70, spread: 0.5 },
  panzerfaust: { id: 'lnch_panzerfaust_60', name: 'Fist Rocket', rocket: true, cls: 'Rocket', speed: 62, dmg: 430, blast: [3.8, 150], crater: 'rocket', heavy: true, flash: 1.6 },
  bazooka: { id: 'lnch_bazooka', name: 'Tube Rocket', rocket: true, cls: 'Rocket', speed: 78, dmg: 390, blast: [3.8, 150], crater: 'rocket', heavy: true, flash: 1.6 },
};
/** Guns of the planes and against them. air: what one hit does to a plane; everything else does a fifth of its damage. `puff`: bursts close to a plane. */
const WING = { ...MG, carry: Infinity, speed: 340, falloff: 170, spread: 0.45, flash: 1 };
Object.assign(ARMS, {
  mg151: { ...WING, id: 'mg151', name: 'Cannon and machine guns', rpm: 860, mag: 110, load: 3.2, dmg: 34, air: 17 }, mg17: { ...WING, id: 'mg17', name: 'MG 17', rpm: 800, mag: 130, load: 3.4, dmg: 26, air: 11 }, mg131: { ...WING, id: 'mg131', name: 'MG 131', rpm: 560, mag: 90, load: 3.6, dmg: 30, air: 13 }, mg81: { ...WING, id: 'mg81', name: 'MG 81', rpm: 900, mag: 100, load: 3.4, dmg: 22, air: 8, spread: 0.9 },
  m2_six: { ...WING, id: 'm2_six', name: 'Six machine guns', rpm: 960, mag: 120, load: 3.2, dmg: 32, air: 15.5 }, m2_eight: { ...WING, id: 'm2_eight', name: 'Eight machine guns', rpm: 1100, mag: 150, load: 3.6, dmg: 32, air: 14 }, m2_nose: { ...WING, id: 'm2_nose', name: 'Nose guns', rpm: 760, mag: 120, load: 3.6, dmg: 32, air: 14 },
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
export const rackName = (id) => Object.values(RACKS).find((r) => r.id === id)?.name.replace(/s$/, '');
export const ROCKET = [ARMS.panzerfaust, ARMS.bazooka];
