import * as THREE from 'three';
import { V, clamp, clamp01, damp, rand, wrap } from '../math.js';
import { terrain } from '../ground.js';
import { HX, HZ, WATER } from './land.js';
import { BASES } from './map.js';
import { ARMS, RACKS } from './arms.js';
import { Guard } from './missile.js';
import { TRY, Motor, KINDS, Arm } from './motor.js';
import { Pilot, Gunner, Rotor } from './pilot.js';
import { Howitzer } from './howitzer.js';
import { MODERN } from './era.js';
import { MAP } from './maps/index.js';
import { CANYON } from './canyon.js';

// Everything that flies, and the guns that shoot at it. A plane is a Motor like a tank: seats, crew, guns, damage, coming back. It flies
// where its pilot points. Height takes care of itself: planes follow the land, go round nothing, and dive when you ask. Nothing in this
// file draws anything (see hangar.js).

const gunner = (name, at, mount, arm, gun) => ({ name, role: 'gun', shut: true, at, mount, arm, gun, tilt: [-0.95, 0.9] });
// cruise, fast, slow: metres a second. turn: the tightest, radians a second. agile: how quickly it gets into a turn. high, low: above the land. span: half the wings.
Object.assign(KINDS, {
  bf109: { id: 'bf109', model: 'Bf109', name: 'Bf 109', team: 0, air: true, job: 'fighter', about: 'Fighter', hp: 330, wide: 0.9, long: 4.3, span: 5, cruise: 40, fast: 53, slow: 27, turn: 1.5, agile: 5.5, bank: 1.15, high: 27, low: 12, climb: 15, dive: 24, back_in: 45,
    guns: 'mg151', muzzles: [V(-2, -0.2, -1.6), V(2, -0.2, -1.6), V(-0.14, 0.46, -3.1), V(0.14, 0.46, -3.1)], load: RACKS.roll, bomb: { ...RACKS.bomb, r: 7.5, power: 240, load: 26 }, engines: [V(0, 0.02, -3.28)], seats: [{ name: 'Pilot', role: 'drive', shut: true, at: V(0, 0.2, 0.2) }] },
  stuka: { id: 'stuka', model: 'Stuka', name: 'Stuka', team: 0, air: true, job: 'attack', about: 'Tank hunter', hp: 520, wide: 1, long: 4.9, span: 6.7, cruise: 34, fast: 44, slow: 22, turn: 1.15, agile: 4, bank: 0.95, high: 27, low: 12, climb: 12, dive: 27, back_in: 60, siren: true,
    guns: 'mg17', muzzles: [V(-1.9, -0.8, -1.4), V(1.9, -0.8, -1.4)], load: RACKS.bk37, racks: [V(-2.75, -1.02, -2.9), V(2.75, -1.02, -2.9)], bomb: RACKS.bomb, engines: [V(0, 0, -3.95)],
    seats: [{ name: 'Pilot', role: 'drive', shut: true, at: V(0, 0.3, -0.3) }, gunner('Rear gun', V(0, 0.4, 1.3), V(0, 1.05, 1.75), 'mg81', 'Twin_Gun')] },
  heinkel: { id: 'heinkel', model: 'Heinkel', name: 'He 111', team: 0, air: true, job: 'bomber', about: 'Bomber', hp: 900, wide: 1.2, long: 6.3, span: 8.7, cruise: 30, fast: 38, slow: 21, turn: 0.78, agile: 2.6, bank: 0.6, high: 29, low: 17, climb: 9, dive: 13, back_in: 80,
    guns: 'mg131', muzzles: [V(0, -0.1, -5.3)], load: RACKS.stick, engines: [V(-2.2, -0.14, -3.5), V(2.2, -0.14, -3.5)],
    seats: [{ name: 'Pilot', role: 'drive', shut: true, at: V(0, 0.4, -3.4) }, gunner('Top gun', V(0, 0.4, 0.5), V(0, 1.12, 0.75), 'mg81', 'Twin_Gun'), gunner('Belly gun', V(0, -0.2, 1.6), V(0, -0.7, 2.2), 'mg81', 'Single_Gun')] },
  mustang: { id: 'mustang', model: 'Mustang', name: 'P-51 Mustang', team: 1, air: true, job: 'fighter', about: 'Fighter', hp: 330, wide: 0.9, long: 4.4, span: 5.6, cruise: 41, fast: 55, slow: 27, turn: 1.42, agile: 5.5, bank: 1.15, high: 27, low: 12, climb: 15, dive: 24, back_in: 45,
    guns: 'm2_six', muzzles: [V(-2.2, -0.3, -1.4), V(2.2, -0.3, -1.4), V(-2.6, -0.3, -1.3), V(2.6, -0.3, -1.3)], load: RACKS.roll, bomb: { ...RACKS.bomb_us, r: 7.5, power: 240, load: 26 }, engines: [V(0, 0.04, -3.45)], seats: [{ name: 'Pilot', role: 'drive', shut: true, at: V(0, 0.2, 0.2) }] },
  thunderbolt: { id: 'thunderbolt', model: 'Thunderbolt', name: 'P-47 Thunderbolt', team: 1, air: true, job: 'attack', about: 'Ground attack', hp: 560, wide: 1.1, long: 4.5, span: 6.1, cruise: 36, fast: 48, slow: 23, turn: 1.15, agile: 4, bank: 0.95, high: 27, low: 12, climb: 12, dive: 26, back_in: 60,
    guns: 'm2_eight', muzzles: [V(-2.1, -0.3, -1.6), V(2.1, -0.3, -1.6), V(-2.6, -0.3, -1.4), V(2.6, -0.3, -1.4)], load: RACKS.rockets, racks: [V(-3.4, -0.7, -0.6), V(3.4, -0.7, -0.6), V(-4.2, -0.6, -0.4), V(4.2, -0.6, -0.4)], bomb: RACKS.bomb_us, engines: [V(0, 0, -3.38)],
    seats: [{ name: 'Pilot', role: 'drive', shut: true, at: V(0, 0.3, 0.3) }] },
  mitchell: { id: 'mitchell', model: 'Mitchell', name: 'B-25 Mitchell', team: 1, air: true, job: 'bomber', about: 'Bomber', hp: 900, wide: 1.2, long: 6.2, span: 8.3, cruise: 31, fast: 39, slow: 21, turn: 0.78, agile: 2.6, bank: 0.6, high: 29, low: 17, climb: 9, dive: 13, back_in: 80,
    guns: 'm2_nose', muzzles: [V(-0.78, 0.05, -4.8), V(0.78, 0.05, -4.8), V(-0.78, -0.3, -4.7), V(0.78, -0.3, -4.7)], load: RACKS.stick_us, engines: [V(-2.25, 0.13, -3.16), V(2.25, 0.13, -3.16)], domes: [V(0, 0.82, 0.9)],
    seats: [{ name: 'Pilot', role: 'drive', shut: true, at: V(0, 0.6, -2.8) }, gunner('Top turret', V(0, 0.5, 0.9), V(0, 1.06, 0.9), 'browning_50', 'Twin_Gun'), gunner('Tail gun', V(0, 0.3, 6.6), V(0, 0.36, 7), 'browning_50', 'Single_Gun')] },
  flak: { id: 'flak', model: 'Flak', name: 'Flak 38', team: 0, still: true, about: 'Anti-aircraft gun', hp: 420, wide: 0.75, long: 0.85, tall: 1.3, weight: 30, face: [0.7, 1, 1.2], back_in: 70, ring: V(0, 0.5, 0), turn: 2.4, seats: [{ name: 'Gunner', role: 'gun', sit: true, turret: true, at: V(0, 0.16, 0.8), mount: V(0, 0.8, 0), reach: 2.2, arm: 'flak38', gun: 'Flak_Gun', tilt: [-0.35, 0.97] }] },
  bofors: { id: 'bofors', model: 'Bofors', name: 'Twin 20 mm', team: 1, still: true, about: 'Anti-aircraft gun', hp: 420, wide: 0.75, long: 0.85, tall: 1.3, weight: 30, face: [0.7, 1, 1.2], back_in: 70, ring: V(0, 0.5, 0), turn: 2.4, seats: [{ name: 'Gunner', role: 'gun', sit: true, turret: true, at: V(0, 0.16, 0.8), mount: V(0, 0.8, 0), reach: 2.2, arm: 'twin20', gun: 'Bofors_Gun', tilt: [-0.35, 0.97] }] },
});
const CHUTE = { id: 'chute', model: 'Chute', name: 'Parachute', team: -1, air: true, chute: true, hp: 1e9, wide: 0.3, long: 0.3, tall: 1.2, face: [1, 1, 1], seats: [{ name: 'Parachute', role: 'ride', sit: true, at: V(0, 0, 0), tilt: [-0.95, 0.6] }] };
// Today's: a jet and an attack helicopter for each army (the helicopter in Iron Pact paint for them). flares: G throws them.
const JET = { air: true, jet: true, job: 'fighter', about: 'Jet fighter', cruise: 52, fast: 72, slow: 34, turn: 1.6, agile: 5.5, bank: 1.2, high: 32, low: 15, climb: 18, dive: 30, back_in: 50, guns: 'gau25', load: RACKS.aam, flares: true, weight: 14, feet: 2 };
const HELI = { model: 'Hornet', name: 'Hornet', air: true, heli: true, job: 'attack', about: 'Attack helicopter', hp: 480, wide: 1.1, long: 6.9, span: 3, fast: 24, cruise: 24, slow: 10, turn: 1.5, agile: 3.5, bank: 0.5, high: 17, low: 8, climb: 7, dive: 9, back_in: 55,
  guns: 'chin30', swing: 1.1, muzzles: [V(0, -1.25, -5)], load: RACKS.hydra, racks: [V(-1.47, -0.75, -3), V(1.47, -0.75, -3)], engines: [V(-0.7, 0.9, 0.4), V(0.7, 0.9, 0.4)], rotor: V(0, 1.67, -1.99), blade: 6.87, flares: true,
  seats: [{ name: 'Pilot', role: 'drive', shut: true, at: V(0, 0.2, -2.6) }, { name: 'Gunner', role: 'ride', shut: true, at: V(0, 0.2, -3.8) }] };
Object.assign(KINDS, {
  krait: { ...JET, id: 'krait', model: 'Krait', name: 'Krait', team: 0, hp: 420, wide: 1, long: 6, span: 4.15, muzzles: [V(0.25, -0.1, -3.6)], racks: [V(-2.6, -0.4, 0.4), V(2.6, -0.4, 0.4)], engines: [V(-0.6, 0, 6)], seats: [{ name: 'Pilot', role: 'drive', shut: true, at: V(0, 0.4, -2.5) }] },
  viper: { ...JET, id: 'viper', model: 'Viper', name: 'Viper', team: 1, feet: 2.5, hp: 450, wide: 1.1, long: 7.5, span: 5.25, muzzles: [V(-0.6, 0.3, -4)], racks: [V(-3, -0.6, 0), V(3, -0.6, 0)], engines: [V(0, 0, 7.2)], seats: [{ name: 'Pilot', role: 'drive', shut: true, at: V(0, 0.5, -3.2) }] },
  hornet_0: { ...HELI, id: 'hornet_0', team: 0, tail: V(0.2, 0.72, 6.3), dye: [0.1, 0.1, 0.095] }, hornet_1: { ...HELI, id: 'hornet_1', team: 1, tail: V(0.2, 0.72, 6.3) },
  wraith: { ...JET, id: 'wraith', model: 'Wraith', name: 'Wraith', about: 'Stealth attack jet', job: 'attack', team: 0, hp: 470, wide: 1.6, long: 6.3, span: 6.5, cruise: 48, fast: 66, turn: 1.4, agile: 4.6, muzzles: [V(0, -0.3, -4)], racks: [V(-1.5, -0.6, 0), V(1.5, -0.6, 0)], engines: [V(0, 0.2, 5.8)], seats: [{ name: 'Pilot', role: 'drive', shut: true, at: V(0, 0.5, -2.5) }] },
  falcon: { ...JET, id: 'falcon', model: 'Falcon', name: 'Falcon', about: 'Strike jet', job: 'attack', team: 1, hp: 460, wide: 1.1, long: 8, span: 6.3, cruise: 48, fast: 68, turn: 1.45, agile: 4.8, muzzles: [V(-0.88, -1.35, -4.4)], racks: [V(-4, -0.6, 0.5), V(4, -0.6, 0.5)], engines: [V(0, 0, 7.8)], seats: [{ name: 'Pilot', role: 'drive', shut: true, at: V(0, 0.6, -3.5) }] },
  wasp_0: { ...HELI, id: 'wasp_0', model: 'Wasp', name: 'Wasp', about: 'Scout helicopter, room for two', team: 0, hp: 300, long: 5.5, span: 2, fast: 31, cruise: 31, turn: 1.9, agile: 4.5, high: 15, guns: 'mini', swing: 0.9, muzzles: [V(-2, -0.96, -1.7), V(2, -0.96, -1.7)], load: RACKS.pods, racks: [V(-1.52, -0.97, -2.15), V(1.52, -0.97, -2.15)], tail: V(-0.33, 0.445, 4.63), engines: [V(0, 0.9, 1.5)], rotor: V(0, 1.7, -1.25), blade: 5.82,
    seats: [{ name: 'Pilot', role: 'drive', shut: true, at: V(0, 0.2, -1.2) }, { name: 'Passenger', role: 'ride', shut: true, at: V(-0.4, 0.2, 0) }, { name: 'Passenger', role: 'ride', shut: true, at: V(0.4, 0.2, 0) }] },
});
Object.assign(KINDS, { wasp_1: { ...KINDS.wasp_0, id: 'wasp_1', team: 1 } });
// Amber Coast: the jets there carry bombs under the wings (G, flares go to V), a stealth bomber that cannot be locked on from afar, and the
// Reaper, a heavy helicopter whose missiles find tanks and ships by themselves.
if (MAP.desert) for (const k of ['krait', 'viper']) Object.assign(KINDS[k], { bomb: RACKS.gbu, about: 'Jet with bombs' });
for (const t of [0, 1]) Object.assign(KINDS, {
  [`shade_${t}`]: { ...JET, id: `shade_${t}`, model: 'Shade', name: 'Shade', about: 'Stealth bomber', job: 'bomber', stealth: true, team: t, feet: 1.5, hp: 620, wide: 2, long: 3, span: 7.7, cruise: 40, fast: 54, slow: 28, turn: 1, agile: 3.4, bank: 0.8, high: 33, low: 18, climb: 12, dive: 18, back_in: 70, view: [190, 620], nozzle: 0.4, muzzles: [V(-1, -0.3, -2.6), V(1, -0.3, -2.6)], load: RACKS.carpet, engines: [V(-1.5, 0.15, 1.6), V(1.5, 0.15, 1.6)], seats: [{ name: 'Pilot', role: 'drive', shut: true, at: V(0, 0.3, -1.5) }] },
  [`reaper_${t}`]: { ...HELI, id: `reaper_${t}`, model: 'Reaper', name: 'Reaper', about: 'Heavy attack helicopter', team: t, dye: t ? null : [0.1, 0.1, 0.095], hp: 620, long: 7.6, span: 2.6, fast: 23, cruise: 23, turn: 1.35, agile: 3, high: 18, muzzles: [V(0.17, -1.64, -4.9)], load: RACKS.pike, tail: V(-0.22, 0.615, 6.45), racks: [V(-2.09, -1.05, -2.95), V(2.28, -1.05, -2.85), V(-1.32, -1.05, -2.95), V(1.51, -1.05, -2.85)], engines: [V(-0.8, 0.7, 0.6), V(0.8, 0.7, 0.6)], rotor: V(0.08, 0.8, -1.47), blade: 6.4, seats: [{ name: 'Pilot', role: 'drive', shut: true, at: V(0, 0.2, -3) }, { name: 'Gunner', role: 'ride', shut: true, at: V(0, 0.1, -4.6) }] },
});
// Dustline's own (models in rigged.js): a heavy fighter and a gunship with two rotors against the tank hunter and the transport. `legs`: landing gear that comes with the model, `cold`: no flame behind the engines.
Object.assign(KINDS, {
  su30: { ...JET, id: 'su30', model: 'Su30', file: 'su30', name: 'Su-30', about: 'Heavy fighter with bombs', team: 0, legs: true, feet: 2.09, hp: 480, wide: 1.4, long: 8, span: 6.4, turn: 1.55, muzzles: [V(0.9, 0.2, -4)], racks: [V(-4.4, -0.9, 1.5), V(4.4, -0.9, 1.5)], bomb: RACKS.gbu, engines: [V(-0.95, -0.2, 7.2), V(0.95, -0.2, 7.2)], nozzle: 0.45, seats: [{ name: 'Pilot', role: 'drive', shut: true, at: V(0, 0.6, -4) }] },
  warthog: { ...JET, id: 'warthog', model: 'Warthog', file: 'warthog', name: 'A-10 Warthog', about: 'Tank hunter', job: 'attack', team: 1, cold: true, feet: 2.76, hp: 720, wide: 1.2, long: 7, span: 7.1, cruise: 40, fast: 52, slow: 28, turn: 1.45, agile: 4.2, bank: 1, high: 28, low: 13, back_in: 65, guns: 'gau8', muzzles: [V(0, -1.19, -7.1)], load: RACKS.pike, racks: [V(-3.4, -1.3, -0.6), V(3.4, -1.3, -0.6)], bomb: RACKS.gbu, engines: [V(-1.2, 0.8, 3), V(1.2, 0.8, 3)], seats: [{ name: 'Pilot', role: 'drive', shut: true, at: V(0, 0.5, -4) }] },
  ka52: { ...HELI, id: 'ka52', model: 'Ka52', file: 'ka52', name: 'Ka-52', about: 'Hunter with a radar and beam missiles', team: 0, hp: 560, long: 6.5, turn: 2.7, agile: 5, nimble: 2.6, fast: 27, cruise: 27, radar: 240, eject: true, feet: 2.2, muzzles: [V(0.62, -1.2, -4)], racks: [V(-2.2, -1.1, -2), V(2.2, -1.1, -2)], load: RACKS.vikhr, engines: [V(-0.9, 0.3, -0.6), V(0.9, 0.3, -0.6)], rotor: V(0, 0.69, -1.64), rotor2: V(0, 1.42, -1.64), blade: 5.9, seats: [{ name: 'Pilot', role: 'drive', shut: true, at: V(-0.4, 0.1, -4) }, { name: 'Gunner', role: 'ride', shut: true, at: V(0.4, 0.1, -4) }] },
  blackhawk: { ...HELI, id: 'blackhawk', model: 'Blackhawk', file: 'blackhawk', name: 'Black Hawk', about: 'Transport helicopter, room for five', team: 1, hp: 640, long: 6.6, span: 2.7, fast: 28, cruise: 28, turn: 1.6, feet: 1.8, guns: 'mini', swing: 0.9, muzzles: [V(-1.4, -0.5, -2.8), V(1.4, -0.5, -2.8)], load: RACKS.hydra, racks: [V(-2.4, -0.7, -2.6), V(2.4, -0.7, -2.6)], engines: [V(-0.7, 0.6, -0.4), V(0.7, 0.6, -0.4)], rotor: V(0, 0.46, -1.66), tail: V(0.28, 0.79, 5.94), blade: 5.3,
    seats: [{ name: 'Pilot', role: 'drive', shut: true, at: V(0, 0, -4) }, ...[[-0.6, -1.6], [0.6, -1.6], [-0.6, -0.4], [0.6, -0.4]].map(([x, z]) => ({ name: 'Passenger', role: 'ride', shut: true, at: V(x, -0.2, z) }))] },
});
// The gunship: comes once a round, for the side that is losing, circles over the fight for a while and leaves. She flies herself; whoever is on board has the guns.
const PORT = (name, arm, z) => ({ name, role: 'gun', shut: true, at: V(-1, -1.4, z), mount: V(-3.1, -2.2, z), arm, tilt: [-1.5, 0.15], reach: 3.2, range: 170 });
for (const t of [0, 1]) KINDS[`ac130_${t}`] = { id: `ac130_${t}`, model: 'Ac130', file: 'ac130', name: 'AC-130', about: 'Gunship with three cannons', air: true, orbit: 84, event: 4, stay: 110, hands: 3, guards: [{ at: [0, 2.6, 5], range: 260 }], job: 'gunship', team: t, hp: 2600, wide: 2.6, long: 14, tall: 3, span: 18, face: [1, 1, 1], turn: 0.46, agile: 2, bank: 0.3, high: 88, low: 88, climb: 8, dive: 9, cruise: 33, fast: 33, slow: 33, back_in: 1e9, guns: 'ac130_25', load: RACKS.none, flares: true, weight: 60, feet: 5, muzzles: [V()],
  hail: ['Your AC-130 is here', 'Take a seat at her guns from the map', 'Enemy AC-130', 'Get into cover. The Bastion, jets and homing launchers can bring her down'], engines: [V(-11.3, -1.73, -5.17), V(-6.1, -1.73, -5.17), V(6.1, -1.73, -5.17), V(11.3, -1.73, -5.17)], seats: [PORT('25 mm', 'ac130_25', -3), PORT('40 mm', 'ac130_40', 3), PORT('105 mm', 'ac130_105', 6)] };
const SQUADRON = MAP.squadron || (MODERN ? [['krait', 'wraith', 'hornet_0', 'wasp_0'], ['viper', 'falcon', 'hornet_1', 'wasp_1']] : [['bf109', 'bf109', 'stuka', 'heinkel'], ['mustang', 'mustang', 'thunderbolt', 'mitchell']]);
const a = V(), b = V(), c = V(), ONE = V(1, 1, 1), UP = V(0, 1, 0), M = new THREE.Matrix4(), Q = new THREE.Quaternion();

/** Bombs, rockets, heavy shells: so many on board, and some time after the last one the racks are full again. */
/** The highest roof under a point, within `pad` metres of a wall. Trees and fences don't count: an aircraft goes through those. */
const CITY = !!MAP.city, LONG = [...Array(20)].map((_, i) => i * 0.23);          // over a city of skyscrapers a jet looks four seconds ahead and pulls up hard
const STRIP = MAP.desert?.runway || null;                                // where jets can land: a runway along x, or nothing on this map
const FEET = 1.94;                                                    // from the middle of a helicopter down to its wheels
const TALL = CITY || CANYON, LIFT = 26;                                                      // how fast a helicopter climbs over a tower
function roof(S, x, z, pad) {
  let y = -1e9, hit = null; for (const q of S.near(x, z, pad + 2)) { if (q.vehicle || q.tag === 'tree' || q.tag === 'rock' || q.h < 3) continue; const dx = x - q.x, dz = z - q.z; if (Math.hypot(Math.max(0, Math.abs(dx * q.c - dz * q.s) - q.hw), Math.max(0, Math.abs(dx * q.s + dz * q.c) - q.hd)) < pad && q.y + q.h > y) { y = q.y + q.h; hit = q; } }
  return [y, hit];
}

class Rack {
  constructor(D) { this.D = D; this.fill(); }
  fill() { this.left = this.D.n; this.cool = this.wait = 0; }
  get ready() { return this.left > 0 && this.cool <= 0; }
  update(dt) { this.cool -= dt; if (this.left < this.D.n && (this.wait -= dt) < 0) { this.left = this.D.n; return true; } return false; }
  shot() { this.left--; this.cool = this.D.gap; this.wait = this.D.load * (this.left ? 1.3 : 1); }
}

export class Plane extends Motor {
  constructor(fleet, K, i) {
    super(fleet, K, i); this.brain = new Pilot(this); this.gun = new Arm(ARMS[K.guns]); this.rack = new Rack(K.load); this.bay = K.bomb ? new Rack(K.bomb) : null; this.flare = K.flares ? new Rack(RACKS.flares) : null; this.up = false; this.lane = (i % 4) * 1.1; this.front = V(0, 0, -1); this.nose = V(); this.sight = V(); this.n = this.k = 0;
    const w = { ...this.box, hw: K.span, hd: 1.2 }; w.r = Math.hypot(w.hw, w.hd); this.box.h = w.h = 2.6; this.boxes.push((this.wings = w));
  }
  /** In the air and whole. A plane that waits for a pilot is nowhere on the map. */
  get shown() { return this.live && this.up; }
  get alive() { return this.shown; }
  get hidden() { return false; }
  get human() { return !!this.driver?.human; }
  get parked() { return this.live && !this.up; }
  get chest() { return this.mid.copy(this.pos); }
  get far() { return this.M.away(this.pos) > 210; }
  get burning() { return this.health < 0.25; }
  get high() { return this.pos.y - terrain.at(this.pos.x, this.pos.z); }
  get rolling() { return this.trick > 0; }

  arrive() {
    const B = BASES[this.home]; this.state = 'ready'; this.up = false; this.hp = this.K.hp; this.parts.reset(); this.stuck = false; this.pos.set(B.x, 400, B.z); this.yaw = this.v = this.spin = this.pitch = this.roll = this.ty = this.tp = this.vy = this.trick = this.idle = this.went = this.store = 0; this.vel.set(0, 0, 0); this.by = this.killer = null; this.fired = this.hot = -9; for (const s of [this.rock, this.sway, this.slide]) s.x = s.v = 0;
    this.gun.fill(); this.rack.fill(); this.bay?.fill(); for (const g of this.arms) g?.fill(); for (const m of this.mounts) { m.yaw = m.pitch = 0; m.fire = false; } this.reset(0); this.brain.start(); this.place(); this.fleet.on.arrive?.(this);
  }
  reset(i) { super.reset(i); if (i === 0) { const I = this.I; I.way = null; I.low = I.drop = I.flare = false; } }
  /** Only your own army flies it, and people may take the stick from a bot. */
  room(s) { return this.live && s.team === this.home && this.crew.some((o) => !o || (s.human && !o.human)); }
  board(s, seat = -1) { if (!this.room(s) || s.ride || !s.alive) return false; if (s.human && !this.crew.some((o) => o?.human)) { this.hp = this.K.hp; this.parts.reset(); this.by = null; this.stock(); this.up = false; } if (!this.up) this.launch(); this.trade = true; const ok = super.board(s, seat); this.trade = false; return ok; }
  /** Comes in over its own lines. */
  launch() { const B = BASES[this.home], e = Math.sign(B.x), p = this.pos, C = this.K.jet && this.M.rules?.op?.catapult?.(this.home); this.cat = 0; if (C) { p.set(C.x, C.y + (this.K.feet || 2), C.z); this.yaw = this.vy = 0; this.v = 3; this.cat = C.end; this.up = true; this.floor = p.y; this.look_ = 0; this.pitch = this.roll = this.spin = this.lean = this.trick = this.dip = 0; this.safe = this.M.now + 7; this.place(); return; } p.set(e * (HX - 30), 0, clamp(B.z + rand(-110, 110), 60 - HZ, HZ - 60)); p.y = terrain.base(p.x, p.z) + this.K.high + 8; this.yaw = Math.atan2(p.x * 0.7, p.z * 0.4); this.v = this.K.cruise; this.vy = 0; this.up = true; this.floor = p.y; this.look_ = 0; this.pitch = this.roll = this.spin = this.lean = this.trick = this.dip = 0; this.safe = this.M.now + 5; this.place(); }

  /** Out of the door: a parachute opens. */
  out(s) {
    const i = this.crew.indexOf(s); if (i < 0) return; this.crew[i] = null; this.reset(i); s.ride = null; const C = this.fleet.chutes.find((o) => !o.up); const shot = this.K.eject && this.state === 'fall'; if (C && s.alive && this.up && (shot || this.high > 5)) { C.open(s, this); if (shot) { C.vel.y = 24; C.t = -0.7; this.fleet.on.eject?.(this, s); } this.fleet.on.ride?.(s, C, true); } else { const o = this.map.field.open(this.pos.x, this.pos.z, 20) || BASES[this.home]; s.pos.set(o.x, this.map.land.at(o.x, o.z), o.z); s.vel.set(0, 0, 0); this.fleet.on.ride?.(s, this, false); }
    if (s.human && !this.crew.some((o) => o?.human)) for (const o of this.people) if (i === 0 || o.squad === s.squad) this.out(o); if (!this.people.length && this.live && !this.trade) this.wreck(null, { id: this.K.id });
  }
  /** Nobody is shot down while still taking off. */
  hurt(n, by, cause) { if (this.M.now < (this.safe ?? -9)) return; super.hurt(n, by, cause); }
  inside() { return false; }
  reach(p) { return Math.hypot(p.x - this.pos.x, p.z - this.pos.z, (p.y ?? 0) - this.pos.y); }
  place() {
    super.place(); const B = this.box, W = this.wings, r = Math.abs(Math.cos(this.roll)); if (!W) return; W.x = B.x; W.z = B.z; W.c = B.c; W.s = B.s; W.hw = Math.max(1.6, this.K.span * r); B.y = W.y = this.pos.y - 1.2;
  }

  // --- flying -------------------------------------------------------------------------------------------------------------------
  /** The height to keep: the land ahead, and whatever stands on it. */
  /** What lies ahead: the land and the roofs. It looks further the faster it goes, so it clears the towers in time. */
  survey() {
    const p = this.pos, S = this.map.solids, go = CANYON && this.K.heli ? Math.hypot(this.vel.x, this.vel.z) : 0, fx = go > 4 ? this.vel.x / go : -Math.sin(this.yaw), fz = go > 4 ? this.vel.z / go : -Math.cos(this.yaw); let g = -9, t = -9; const ahead = Math.max(this.K.heli ? 16 : 30, Math.abs(this.v || 0)); for (const k of CITY && !this.K.heli ? LONG : [0, 0.45, 1, 1.7, 2.5]) { const d = k * ahead, x = clamp(p.x + fx * d, 2 - HX, HX - 2), z = clamp(p.z + fz * d, 2 - HZ, HZ - 2); g = Math.max(g, (MAP.carrier ? terrain.at(x, z) : terrain.base(x, z)) - d * 0.03); for (const q of S.near(x, z, 7)) if (!q.vehicle && q.h > 5 && q.tag !== 'rock') t = Math.max(t, q.y + q.h); for (const A of this.map.arches || []) if (Math.hypot(A.x - x, A.z - z) < A.r) t = Math.max(t, A.top); } this.ground = CANYON ? Math.max(g, (this.ground ?? -9) - 1.2) : g;      // over the canyons it does not dive into every gap this.tops = CITY ? Math.max(t, (this.tops ?? -9) - 1.1) : t;
  }
  /** Metres a second for what the pilot does with the throttle, the height to fly at, and how close the land may come. */
  pace(I) { const K = this.K; return I.gas > 0 ? K.fast : I.gas < 0 ? K.slow : K.cruise; }
  level(I, dip) { const K = this.K; return Math.max((this.ground ?? 0) + (I.low ? K.low : K.high - dip) + this.lane, (this.tops ?? -9) + 3.5); }
  get least() { return 3.5; }
  fly(dt) {
    const K = this.K, I = this.I, p = this.pos, B = this.parts, torn = B.go?.out, hurt = (this.health < 0.25 ? 0.85 : 1) * (B.engine?.out ? 0.8 : 1); if ((this.look_ -= dt) < 0) { this.look_ = 0.1; this.survey(); }
    if (this.cat) { const p0 = p.z, end = p0 < this.cat; this.v = Math.min(K.cruise * 1.1, this.v + 34 * dt); p.z -= this.v * dt; this.vel.set(0, 0, -this.v); this.went += this.v * dt; this.floor = p.y; this.lean = this.roll = 0; this.pitch = damp(this.pitch, 0.05, 4, dt); if (end) { this.cat = 0; this.vy = 5; } return; }      // the catapult has it: straight on until the bow
    let way = I.way ?? this.yaw, wheel = I.wheel || 0; const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), ox = Math.abs(p.x) > HX - 45 ? Math.sign(p.x) * fx : 0, oz = Math.abs(p.z) > HZ - 45 ? Math.sign(p.z) * fz : 0; if (ox > 0 || oz > 0) this.home_ = 1.1; this.home_ = (this.home_ || 0) - dt; this.edge = this.home_ > 0; if (this.edge) { way = Math.atan2(p.x, p.z); wheel = 0; }      // the battle is the other way
    const turn = wheel ? wheel * 1.1 : clamp(wrap(way - this.yaw) * 2.6, -1, 1); this.spin = damp(this.spin, (turn * (torn ? 0.72 : 1) - (torn ? B.lame * 0.1 : 0)) * K.turn * hurt, K.agile, dt); this.yaw = wrap(this.yaw + this.spin * dt); const hard = Math.abs(this.spin) / K.turn, top = this.pace(I) * hurt;
    this.v = damp(this.v, top * (1 - 0.16 * hard), 0.9, dt) - clamp(this.vy, -30, 20) * 0.28 * dt;
    const dip = this.dip > 0 ? 5 : 0, want = this.level(I, dip); this.floor = damp(this.floor, want, 5, dt); this.vy = damp(this.vy, clamp((this.floor - p.y) * 1.5, -K.dive, K.climb * (TALL ? 2 : 1)), 3.4, dt); this.dip = (this.dip || 0) - dt;
    p.x += fx * this.v * dt; p.z += fz * this.v * dt; p.y = Math.max(p.y + this.vy * dt, terrain.at(p.x, p.z) + this.least); this.vel.set(fx * this.v, this.vy, fz * this.v); this.went += this.v * dt;
    const wob = Math.sin(this.M.now * 1.3 + this.i * 2) * 0.025; if (this.trick > 0) this.trick = Math.max(0, this.trick - dt / 0.8); const t = this.trick, flip = t > 0 ? (1 - t * t * (3 - 2 * t)) * Math.PI * 2 * this.side_ : 0; this.lean = damp(this.lean || 0, clamp(this.spin / K.turn, -1.1, 1.1) * K.bank + wob * (torn ? 3 : 1) - (torn ? B.lame * 0.12 : 0), 6, dt); this.roll = this.lean + flip;
    this.pitch = damp(this.pitch, Math.atan2(this.vy, this.v) * 1.05 + hard * 0.06 - (dip ? 0.12 : 0), 5, dt); this.rock.update(dt); this.sway.update(dt); this.slide.update(dt);
  }
  /** Where a bomb would land if it left now. */
  fallAt(D, out = this.sight) { const p = this.pos; let t = 1, y = terrain.at(p.x, p.z); for (let i = 0; i < 4; i++) { const h = Math.max(0.5, p.y - 1 - y), v = this.vel.y; t = (v + Math.sqrt(v * v + 2 * D.fall * h)) / D.fall; out.set(p.x + this.vel.x * t, 0, p.z + this.vel.z * t); y = terrain.at(clamp(out.x, 2 - HX, HX - 2), clamp(out.z, 2 - HZ, HZ - 2)); } out.y = y; out.t = t; return out; }

  // --- what it carries ------------------------------------------------------------------------------------------------------------
  arm(dt) {
    const K = this.K, I = this.I, s = this.driver, on = this.fleet.on, w = a.copy(this.aim).sub(this.pos), l = Math.hypot(w.x, w.z), off = wrap(Math.atan2(-w.x, -w.z) - this.yaw), sw = K.swing || 0.17, q = this.yaw + clamp(off, -sw, sw), up = clamp(Math.atan2(w.y, Math.max(l, 1)), K.heli ? -1.2 : -0.7, 0.55), far = clamp(Math.hypot(l, w.y), K.heli ? 12 : 45, 220);
    this.off = off; this.front.set(-Math.sin(q) * Math.cos(up), Math.sin(up), -Math.cos(q) * Math.cos(up)); this.nose.copy(this.pos).addScaledVector(this.front, far); const G = this.gun; G.update(dt); if (this.flare?.update(dt)) on.ready?.(this, RACKS.flares); if (this.rack.update(dt)) on.ready?.(this, K.load); if (this.bay?.update(dt)) on.ready?.(this, K.bomb); if (!s?.alive) return; this.fallAt((K.bomb || K.load).fall ? K.bomb || K.load : RACKS.bomb);
    const from = (L) => b.copy(L[this.n++ % L.length]).applyMatrix4(this.hull), ground = up < -0.12;
    for (let n = 0; n < 3 && I.fire && G.ready; n++) { const late = Math.min(0, G.cool); G.shot(); G.cool += Math.max(-dt, late); this.fired = s.fired = this.M.now; if (ground) this.dip = 0.35; const f = from(K.muzzles), d = c.copy(this.nose).sub(f).normalize(); on.round?.(this, s, f.clone(), d.clone(), G.D, this.nose); }
    if ((I.flare || (I.drop && !this.bay && !K.load.bomb)) && this.flare?.ready) { this.flare.shot(); this.flareT = this.M.now + 2.6; on.flares?.(this); }
    const R = this.rack, D = K.load; if (I.mg && R.ready) { if (D.roll) { this.trick = 1; this.side_ = Math.sign(this.spin || rand(-1, 1)); on.roll?.(this); R.shot(); } else this.release(R, D, s); } if (I.drop && this.bay?.ready) this.release(this.bay, K.bomb, s); else if (I.drop && !this.bay && D.bomb && R.ready) this.release(R, D, s);
  }
  release(R, D, s) {
    const on = this.fleet.on; R.shot(); s.fired = this.fired = this.M.now; this.lock = D.seek ? this.find() : null; if (D.bomb) { on.bomb?.(this, s, b.set(D.n > 1 && !D.steer ? rand(-0.7, 0.7) : 0, -1.1, 0).applyMatrix4(this.hull).clone(), D); return; } if (D.beam && s.human) { const f = b.copy(this.K.racks[this.k++ % this.K.racks.length]).applyMatrix4(this.hull).clone(); this.fleet.missiles.launch(this, s, f, c.copy(this.nose).sub(f).normalize(), D, null, this.aim, 0.25); return; } const pair = D.pair || 1; for (let i = 0; i < pair; i++) { const f = b.copy(this.K.racks[this.k++ % this.K.racks.length]).applyMatrix4(this.hull), d = c.copy(this.nose).sub(f).normalize(); on.heavy?.(this, s, f.clone(), d.clone(), D, this.nose); } this.dip = 0.4; if (D.kick) this.v -= D.kick;
  }
  /** What a missile would go for: the enemy aircraft closest to straight ahead. */
  find() {
    const T = this.driver?.team ?? this.home; let best = null, bs = 0.6; for (const o of this.fleet.list) { if (!o.K.air || !o.shown || o === this || o.side !== 1 - T) continue; a.copy(o.pos).sub(this.pos); const l = a.length(); if (l > 330 || l < 12) continue; const k = Math.acos(clamp(a.dot(this.front) / l, -1, 1)); if (o.K.stealth && l > 130) continue; if (k < bs) { bs = k; best = o; } } const E = this.eye; if (E?.live && !E.hidden && !E.K.air && E.side !== T && this.driver?.human) return E; if (best) return best;
    bs = 26; for (const o of this.fleet.list) { if (o.K.air || !o.live || o.side !== 1 - T || o.hidden) continue; const d = o.K.boat ? o.reach(this.aim) * 1.5 : Math.hypot(o.pos.x - this.aim.x, o.pos.z - this.aim.z); if (d < bs) { bs = d; best = o; } } return best;      // else the enemy vehicle nearest the cross
  }
  stock() { this.flare?.fill(); this.gun.fill(); this.rack.fill(); this.bay?.fill(); for (const g of this.arms) g?.fill(); }

  // --- damage ----------------------------------------------------------------------------------------------------------------------
  struck(d, D, by) { if (!this.live) return 0; const n = (D.air ?? (D.blast ? D.dmg : D.dmg * 0.5)) * rand(0.9, 1.1); this.hurt(n, by, { id: D.id }); return n; }
  facing() { return 1; }
  /** Shot down. It falls burning; whoever is quick can still jump. */
  wreck(by, cause) {
    if (!this.live) return; this.state = 'fall'; this.hp = 0; this.t = 0; this.killer = by; this.cause = cause; this.flop = Math.random() < 0.5 ? -1 : 1; this.I.fire = this.I.mg = this.I.drop = false; const men = this.people, foe = by && men.some((s) => s.team !== by.team); if (foe) { this.M.did?.(by, 'wreck', 1, cause); this.M.did?.(by, 'plane'); by.score += this.K.job === 'bomber' ? 300 : 200; by.planes = (by.planes || 0) + 1; }
    this.stick = this.driver; this.held = false; this.ram = this.stick && !this.stick.human && !cause?.crash && Math.random() < 0.3 ? this.prey() : null; this.jump = this.ram ? [] : this.K.eject && !cause?.crash ? men.map((s, i) => [s, s.human ? 2.4 : 0.35 + i * 0.25]) : men.filter((s) => !s.human && Math.random() < 0.55).map((s) => [s, rand(0.3, 1.5)]); this.fleet.on.down?.(this, by, cause, foe);
  }
  /** An enemy on the ground that a lost aircraft could still reach. */
  prey() {
    const T = this.stick.team; let best = null, bs = 1e9; for (const o of this.fleet.list) { if (!o.live || o.K.air || o.K.still || o.hidden || o.side !== 1 - T) continue; const x = o.pos.x - this.pos.x, z = o.pos.z - this.pos.z, l = Math.hypot(x, z); if (l < 25 || l > 110 || Math.abs(wrap(Math.atan2(-x, -z) - this.yaw)) > 0.7) continue; if (l < bs) { bs = l; best = o; } } return best;
  }
  /** Whoever stays at the stick of a falling aircraft can still pull it to one side: -1 to 1. */
  pull() {
    const s = this.driver, I = this.I, p = this.pos; if (!s?.alive || s !== this.stick || this.stuck) return 0; if (!s.human) { const o = this.ram; return o?.live ? clamp(wrap(Math.atan2(p.x - o.pos.x, p.z - o.pos.z) - this.yaw) * 2, -1, 1) : 0; }
    const k = clamp((I.wheel || 0) + (I.way === null || I.way === undefined ? 0 : wrap(I.way - this.yaw) * 1.5), -1, 1); if (Math.abs(k) > 0.25) this.held = true; return k;
  }
  /** Who jumps now. An ejection seat fires at the last safe moment, also when the aircraft was low already. */
  leap(dt) { const seat = this.K.eject, last = seat && this.vy < 0 && this.high < 15; for (const j of this.jump) if (j[1] > 0 && ((j[1] -= dt) <= 0 || last) && j[0].ride === this && this.high > (seat ? 3 : 7)) { j[1] = 0; this.out(j[0]); } }
  /** What it lands on. A vehicle under it is lost, and that counts for a pilot who steered there. */
  smash() {
    const by = this.stick && (this.held || this.ram) ? this.stick : null; this.blame = by; for (const o of this.fleet.list) { if (o === this || !o.live || o.K.still || (o.K.air && !o.down) || o.reach(this.pos) > (this.K.heli ? 2 : 2.6) || (by && o.side === by.team)) continue; o.hurt(o.K.boat || o.K.rails || o.K.event ? 700 : o.K.hp * 1.5, by, { id: 'plane' }); if (by?.human) this.fleet.on.rammed?.(this, o, by); }
  }
  fall(dt) {
    const p = this.pos, k = this.pull(), own = this.held || this.ram; this.vy = Math.max(own ? -26 : -34, this.vy - (own ? 9 : 13) * dt); this.v = damp(this.v, this.stuck ? 0 : own ? 30 : 24, 0.5, dt); this.spin = damp(this.spin, this.flop * (own ? 0.12 : 0.55) + k * 0.75, own ? 2.4 : 1.5, dt); this.yaw = wrap(this.yaw + this.spin * dt); if (own) this.roll = damp(this.roll, k * 0.9 + this.flop * 0.25 * Math.sin(this.t * 5), 2.5, dt); else this.roll += this.flop * Math.min(2.6, this.t * 1.6) * dt; this.pitch = damp(this.pitch, -0.75, 1.1, dt); const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw); p.x += fx * this.v * dt; p.z += fz * this.v * dt; p.y += this.vy * dt; this.vel.set(fx * this.v, this.vy, fz * this.v);
    this.leap(dt); const y = this.under(p); if (p.y < y + 0.9) { p.y = y + 0.5; this.crash(); } else if (!this.stuck && roof(this.map.solids, p.x, p.z, 1.5)[1] && p.y < roof(this.map.solids, p.x, p.z, 1.5)[0]) { this.v = 0; this.stuck = true; }
  }
  /** Flew into a building: it blows up against the wall and drops at its foot, or onto the roof it clipped. */
  bump() {
    const p = this.pos, [top, q] = roof(this.map.solids, p.x, p.z, this.K.heli ? 1.6 : 2.2); if (!q || p.y > top - 0.6) return false;
    const n = Math.hypot(this.vel.x, this.vel.z) || 1; p.x -= (this.vel.x / n) * 2.5; p.z -= (this.vel.z / n) * 2.5; this.vel.x = this.vel.z = 0; this.v = 0; this.stuck = true;
    this.map.towers?.blast(p, { r: 8, dmg: this.K.heli ? 500 : 900, by: this.by }); this.fleet.on.bump?.(this, p); this.wreck(this.by || null, { id: this.K.id, crash: true }); this.place(); return true;
  }
  /** The ground under a falling aircraft: the land, or a roof. */
  under(p) { const x = clamp(p.x, 2 - HX, HX - 2), z = clamp(p.z, 2 - HZ, HZ - 2); return Math.max(terrain.at(x, z), roof(this.map.solids, x, z, 0.8)[0]); }
  crash() { this.smash(); this.state = 'wreck'; this.t = 0; this.v = 0; this.up = false; this.pitch = -0.12; this.roll = this.flop * 0.22; for (const s of this.people) { this.drop(s); s.hp = -100; this.M.kill(s, this.killer, { ...(this.cause || { id: this.K.id }), zone: 'blast', crew: this.K.id }); } this.place(); this.fleet.on.crash?.(this); }

  update(dt) {
    if (this.state === 'gone') return; this.t += dt; if (this.state === 'wreck') return; if (this.state === 'fall') { this.fall(dt); if (this.state === 'fall') { this.place(); this.carry(); } return; } if (!this.up) return;
    if (!this.people.length) { this.wreck(null, { id: this.K.id }); return; } this.brain.update(dt); this.fly(dt); if (this.bump()) return; this.place(); this.arm(dt); this.shoot(dt); this.carry();
    // Over headquarters the ground crew does its work without a landing.
    const B = this.M.bases[this.home], home = Math.hypot(this.pos.x - B.x, this.pos.z - B.z) < 130; this.fixing = home && !this.sound; if (this.fixing) this.mend(this.K.hp * 0.09 * dt); else if (this.burning && this.M.now - this.hot > 1.5) { this.hp -= 5 * dt; if (this.hp <= 0) { this.hp = 1; this.hurt(5, this.by, this.cause); } }
    if (home && (this.store -= dt) < 0) { this.store = 3; if (this.gun.left < this.gun.D.carry * 0.6 || this.rack.left < this.rack.D.n || (this.bay && !this.bay.left)) { this.stock(); this.fleet.on.stock?.(this); } }
  }
}

/** What can stand on the ground. down: it stands on its wheels. Empty, it waits there for anybody of its own army. `touch(dt)` is what it does down there. */
class Lander extends Plane {
  get side() { for (const s of this.crew) if (s) return s.team; return this.down ? this.home : null; }
  get empty() { return !this.crew.some(Boolean); }
  arrive() { this.stand(false); this.spot = null; super.arrive(); }
  go() { this.stand(false); this.up = false; super.go(); }
  stand(on) { this.down = on; this.lone = 0; this.free = false; for (const b of this.boxes) b.on = on; }
  reach(p) { return this.down ? Motor.prototype.reach.call(this, p) : super.reach(p); }
  inside(x, z, pad) { return this.down && Motor.prototype.inside.call(this, x, z, pad); }
  board(s, seat = -1) { if (!this.down) return super.board(s, seat); this.trade = true; const ok = Motor.prototype.board.call(this, s, seat); this.trade = false; return ok; }
  out(s) { if (this.down) Motor.prototype.out.call(this, s); else super.out(s); }
  hurtFor(s) { return this.live && this.down && !this.sound && s.team === this.home; }
  wreck(by, cause) { if (this.live) { this.stand(false); this.spot = null; } super.wreck(by, cause); }
  /** Standing without anybody in it: the crew is gone, the machine is not. */
  update(dt) {
    if (this.live && this.up && this.down && this.empty) { this.t += dt; this.touch(dt); this.place(); this.I.fire = this.I.mg = this.I.drop = false; this.fixing = false; return; }
    super.update(dt); if (this.live && this.down && !this.sound && this.M.now - this.hot > 6) this.mend(this.K.hp * 0.02 * dt);
  }
}

/** A jet on a map with a runway. L puts the wheels out: it flies slowly and, lined up with the tarmac, comes down by itself. On the ground W is
 *  the throttle, S the brakes, and the nose follows the pointer. Fast enough it lifts off again. Off the tarmac at speed it breaks up. */
const FLOAT = 42, LIFTOFF = 33, SAND = 17;      // metres a second: too fast to settle, enough to fly, too fast for the sand
export class Jet extends Lander {
  arrive() { this.gear = false; this.legs = 0; this.served = 0; super.arrive(); }
  launch() { this.gear = false; super.launch(); }
  room(s) { return (!this.down || s.human) && super.room(s); }
  /** Lost on the ground it has nowhere to fall: it goes up where it stands. */
  wreck(by, cause) { const low = this.live && this.down; super.wreck(by, cause); if (low) { this.jump = []; this.pos.y = this.under(this.pos) + 0.5; this.crash(); } }
  get least() { return this.gear || this.M.now - (this.offT ?? -9) < 4 ? this.K.feet : 3.5; }
  get paved() { const p = this.pos; return Math.abs(p.x - STRIP.x) < STRIP.len / 2 + 3 && Math.abs(p.z - STRIP.z) < STRIP.w / 2 + 1; }
  /** The way in. e: which way along the runway. along: metres past its near end, less than nothing before it. side: beside the middle. off: how crooked. `lined`: good enough to come down. */
  glide() {
    const p = this.pos, half = STRIP.len / 2, dx = p.x - STRIP.x, fx = -Math.sin(this.yaw); let e = dx < 0 ? 1 : -1; if (Math.abs(dx) < half + 260 && Math.abs(fx) > 0.75) e = fx > 0 ? 1 : -1;
    const G = (this.way_ ||= {}), along = dx * e + half, side = p.z - STRIP.z, off = wrap(this.yaw + (e * Math.PI) / 2); G.e = e; G.along = along; G.side = side; G.off = off; G.lined = Math.abs(off) < 0.5 && along > -300 && along < STRIP.len - 50 && Math.abs(side) < STRIP.w * 0.42 + Math.max(0, -along) * 0.22; G.over = along > 0 && along < STRIP.len && Math.abs(side) < STRIP.w / 2 - 1; return G;
  }
  pace(I) { return this.gear ? (I.gas > 0 ? this.K.cruise : I.gas < 0 ? 27 : 35) : super.pace(I); }
  level(I, dip) {
    if (!this.gear) return super.level(I, dip); const G = this.way_, g = this.ground ?? 0, K = this.K, clear = (this.tops ?? -9) + 3.5; if (!G?.lined) return Math.max(g + K.low + 3, clear);
    const y = terrain.at(clamp(this.pos.x, STRIP.x - STRIP.len / 2, STRIP.x + STRIP.len / 2), STRIP.z) + K.feet + (G.over ? (this.v > FLOAT ? 1.6 : -0.4) : 1 + Math.max(0, -G.along - 14) * 0.13); return G.along < -80 ? Math.max(Math.min(y, g + K.low + 3), clear) : y;
  }
  /** L. Returns what happened. */
  land() { if (this.down) return 'roll'; this.gear = !this.gear; return this.gear ? 'gear' : 'stop'; }
  fly(dt) {
    if (this.down) return this.touch(dt); if (this.gear && !this.human) this.gear = false;
    if (this.gear) {
      const I = this.I, p = this.pos, G = this.glide(); if (G.lined) { const way = Math.atan2(-(G.e * 55), -(STRIP.z - p.z)), d = wrap((I.way ?? this.yaw) - way); if (!I.wheel && Math.abs(d) < 0.6) I.way = way + d * 0.25; }      // the last bit of steering helps you
      super.fly(dt); this.glide(); if (G.over && G.lined && this.v <= FLOAT && p.y - terrain.at(p.x, p.z) < this.K.feet + 0.1) { this.stand(true); this.served = 0; this.vy = 0; this.rock.v -= 0.9; this.fleet.on.touch?.(this); } return;
    }
    super.fly(dt);
  }
  /** Rolling and standing. */
  touch(dt) {
    const p = this.pos, I = this.I, K = this.K, s = this.driver, gas = s?.alive ? I.gas : -1, paved = this.paved, was = this.v; this.gear = true; this.edge = false;
    const acc = !paved && was > 9 ? -13 : gas > 0 ? (paved || was < 8 ? 10 : 0) : gas < 0 ? -12 : -(2.5 + was * 0.07); this.v = Math.max(0, was + acc * dt); if (!paved && this.v > SAND) { this.wreck(this.by || null, { id: K.id, crash: true }); return; }
    const turn = !s ? 0 : I.wheel ? I.wheel : clamp(wrap((I.way ?? this.yaw) - this.yaw) * 2, -1, 1), v = this.v; this.spin = damp(this.spin, turn * Math.min(0.95, v / 4, 10 / Math.max(1, v)), 6, dt); this.yaw = wrap(this.yaw + this.spin * dt);
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), x = p.x, z = p.z; p.x = clamp(x + (fx * v + this.slip.x) * dt, 12 - HX, HX - 12); p.z = clamp(z + (fz * v + this.slip.z) * dt, 12 - HZ, HZ - 12); this.slip.multiplyScalar(Math.exp(-4 * dt)); if (terrain.at(p.x, p.z) < WATER + 0.1) { p.x = x; p.z = z; this.v = 0; } this.went += v * dt; this.vel.set(fx * this.v, 0, fz * this.v);
    if (gas > 0 && v > LIFTOFF) { this.stand(false); this.gear = false; this.offT = this.M.now; this.floor = p.y; this.vy = 3; this.look_ = 0; this.safe = Math.max(this.safe, this.M.now + 1.5); this.fleet.on.off?.(this); return; }
    if (v > 0.2) { const q = this.v; Motor.prototype.bump.call(this, dt); if (!this.live) return; if (q > 14 && 1 - this.v / q > 4 * dt) { this.wreck(this.by || null, { id: K.id, crash: true }); return; } }      // into something solid at speed
    const g = (d, w) => terrain.at(p.x + fx * d - fz * w, p.z + fz * d + fx * w), k = 1 - Math.exp(-9 * dt); p.y += (Math.max((g(3, 0) + g(-2, 1.2) + g(-2, -1.2)) / 3, g(0, 0) - 0.3) + K.feet - p.y) * (1 - Math.exp(-14 * dt)); this.vy = 0; this.floor = p.y;
    this.pitch += (Math.atan2(g(3, 0) - g(-3, 0), 6) + (gas > 0 ? clamp01((v - 24) / 9) * 0.1 : 0) - this.pitch) * k; this.lean = damp(this.lean || 0, Math.atan2(g(0, 1.5) - g(0, -1.5), 3), 8, dt); this.roll = this.lean; this.rock.v -= acc * 0.004 * dt * 9; this.rock.update(dt); this.sway.update(dt); this.slide.update(dt);
    // Standing on the tarmac it is made ready again: repairs, bombs, shells.
    if (paved && v < 1 && s) { if (!this.sound && this.M.now - this.hot > 3) { this.mend(K.hp * 0.06 * dt); this.fixing = true; } if ((this.served += dt) > 3.5) { this.served = -8; this.stock(); this.fleet.on.stock?.(this); } } else if (v > 3) this.served = 0;
  }
  bump() { return this.down ? false : super.bump(); }
  arm(dt) { if (this.down) this.I.mg = this.I.drop = this.I.flare = false; super.arm(dt); }
  /** For the pilot: the point to fly to and what is wrong. */
  get advice() { const G = this.glide(); return { x: STRIP.x - G.e * STRIP.len / 2, z: STRIP.z, e: G.e, good: G.lined && this.v <= FLOAT, say: !G.lined ? 'Line up' : this.v > FLOAT ? 'Too fast, hold S' : G.over ? 'Touching down' : 'Good, keep straight' }; }
}

/** A helicopter: it hangs in the air, goes any way you push it and turns to the pointer. It rises from its own headquarters. */
export class Heli extends Lander {
  constructor(fleet, K, i) { super(fleet, K, i); this.brain = new Rotor(this); }
  get far() { return this.M.away(this.pos) > 170; }
  launch() {
    const B = BASES[this.home], e = -Math.sign(B.x), p = this.pos; p.set(B.x + e * rand(18, 34), 0, B.z + rand(-30, 30)); p.y = terrain.base(p.x, p.z) + 2.5; this.yaw = Math.atan2(-e, 0); this.v = this.vy = 0; this.vel.set(0, 0, 0); this.up = true; this.floor = p.y; this.look_ = 0;
    this.pitch = this.roll = this.spin = this.lean = this.trick = this.dip = 0; this.safe = this.M.now + 4; this.place();
  }
  // --- on the ground ---------------------------------------------------------------------------------------------------------------
  // spot: the place it is settling onto.
  /** Flat, dry and with room for the blades: the nearest place like that, or null. */
  place_() {
    const S = this.map.solids, P = this.pos, ok = (x, z, wide) => { if (Math.abs(x) > HX - 14 || Math.abs(z) > HZ - 14) return null; let lo = 1e9, hi = -1e9; for (const [a, b] of [[0, 0], [2.4, 0], [-2.4, 0], [0, 4], [0, -4]]) { const y = terrain.at(x + a, z + b); lo = Math.min(lo, y); hi = Math.max(hi, y); } if (lo < WATER + 0.15 || hi - lo > 1.1) return null; for (const q of S.near(x, z, 9)) { if (q.vehicle === this) continue; const dx = x - q.x, dz = z - q.z; if (Math.hypot(Math.max(0, Math.abs(dx * q.c - dz * q.s) - q.hw), Math.max(0, Math.abs(dx * q.s + dz * q.c) - q.hd)) < (q.h > 1.6 ? wide : 3.4)) return null; } return { x, z, y: hi }; };
    for (const wide of [8.2, 5.6]) for (let r = 0; r < 27; r += 2.2) for (let i = 0, n = Math.max(1, Math.round(r * 2)); i < n; i++) { const o = ok(P.x + this.vel.x * 0.6 + Math.cos((i / n) * 6.283) * r, P.z + this.vel.z * 0.6 + Math.sin((i / n) * 6.283) * r, wide); if (o) return o; } return null;
  }
  /** L: look for a place and go down there; again: up. Returns what happened. */
  land() { if (this.down) { this.rise(); return 'up'; } if (this.spot) { this.spot = null; return 'stop'; } this.spot = this.place_(); return this.spot ? 'land' : 'none'; }
  rise() { this.stand(false); this.floor = this.pos.y; this.vy = 0; this.look_ = 0; this.safe = Math.max(this.safe, this.M.now + 1); }
  /** The last metres, and standing there. */
  touch(dt) {
    const p = this.pos, v = this.vel, I = this.I, s = this.driver; this.rock.update(dt); this.sway.update(dt); this.slide.update(dt);
    if (this.down) {
      const on = s && (Math.hypot(I.mx || 0, I.mz || 0) > 0.3 || I.gas > 0); if (!on) this.free = true; if (s && ((on && this.free) || !s.human)) { this.rise(); return; }      // pushing the stick takes it up, once it was let go
      v.set(0, 0, 0); this.v = this.vy = this.spin = 0; this.lean = this.roll; this.edge = false; return;
    }
    const S = this.spot, dx = S.x - p.x, dz = S.z - p.z, l = Math.hypot(dx, dz), y = S.y + (this.K.feet ?? FEET), k = Math.min(14, l * 1.1) / (l || 1), over = l > 2.2; v.x = damp(v.x, dx * k, 2.6, dt); v.z = damp(v.z, dz * k, 2.6, dt); if (over && (this.look_ -= dt) < 0) { this.look_ = 0.1; this.survey(); }
    const want = over ? Math.max(Math.min(p.y, (this.ground ?? 0) + this.K.high), y + 6, (this.tops ?? -9) + 4) : y; this.vy = damp(this.vy, clamp((want - p.y) * 1.3, -6.5, this.K.climb), 4, dt); v.y = this.vy; this.floor = p.y; p.x += v.x * dt; p.z += v.z * dt; p.y = Math.max(y, p.y + this.vy * dt); this.spin = damp(this.spin, 0, 4, dt); this.yaw = wrap(this.yaw + this.spin * dt); this.went += l * dt;
    const X = Math.sin(this.yaw), Z = Math.cos(this.yaw), near = clamp01(1 - (p.y - y) / 5), g = (a_, b_) => terrain.at(p.x + a_ * Z + b_ * X, p.z - a_ * X + b_ * Z), fwd = -v.x * X - v.z * Z; this.v = fwd; this.pitch = damp(this.pitch, near ? Math.atan2(g(0, -3) - g(0, 3), 6) * near : clamp(-fwd * 0.016, -0.2, 0.2), 4, dt); this.lean = damp(this.lean || 0, Math.atan2(g(1.3, 0) - g(-1.3, 0), 2.6) * near, 4, dt); this.roll = this.lean;
    if (!over && p.y - y < 0.07) { this.spot = null; this.stand(true); this.vy = 0; v.set(0, 0, 0); this.fleet.on.touch?.(this); }
  }
  fly(dt) {
    if (this.spot && !this.driver) this.spot = null; if (this.down || this.spot) return this.touch(dt);
    const K = this.K, I = this.I, p = this.pos, B = this.parts, torn = B.go?.out, hurt = (this.health < 0.25 ? 0.8 : 1) * (B.engine?.out ? 0.7 : 1); if (torn) { this.rock.v += rand(-1, 1) * dt * 3; this.sway.v += rand(-1, 1) * dt * 3; } if ((this.look_ -= dt) < 0) { this.look_ = 0.1; this.survey(); }
    const way = I.way ?? this.yaw, turn = clamp(wrap(way - this.yaw) * 2.8, -1, 1) + (I.wheel || 0); this.spin = damp(this.spin, (clamp(turn, -1.2, 1.2) * (torn ? 0.6 : 1) - (torn ? B.lame * 0.07 : 0)) * K.turn, K.agile, dt); this.yaw = wrap(this.yaw + this.spin * dt);
    let mx = this.driver ? I.mx || 0 : 0, mz = this.driver ? I.mz || 0 : 0; const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; } const top = K.fast * (I.gas > 0 ? 1.3 : 1) * hurt * clamp((p.y - (this.ground ?? -99)) / 6, 0.25, 1);      // off the ground first, then away
    if (Math.abs(p.x) > HX - 40) mx = -Math.sign(p.x) * 0.6; if (Math.abs(p.z) > HZ - 40) mz = -Math.sign(p.z) * 0.6;
    const grip = K.nimble || 1.25; this.vel.x = damp(this.vel.x, mx * top, grip, dt); this.vel.z = damp(this.vel.z, mz * top, grip, dt); if (K.radar && this.driver) this.scan(dt);
    // Low over the canyon floor: it stays between the walls and slides along them, under the arches, instead of climbing over.
    const slot = (this.slot = CANYON && I.low && !!this.driver?.human), want = slot ? terrain.base(p.x, p.z) + K.low : Math.max((this.ground ?? 0) + (I.low ? K.low : K.high), (this.tops ?? -9) + 4); if (slot) this.between();
    this.floor = damp(this.floor, want, TALL ? 8 : 3, dt); this.vy = damp(this.vy, clamp((this.floor - p.y) * 1.2, TALL ? -14 : -K.dive, TALL ? LIFT : K.climb), TALL ? 4 : 2.4, dt); this.vel.y = this.vy; if (CITY) this.canyon(dt);
    p.x += this.vel.x * dt; p.z += this.vel.z * dt; p.y = Math.max(p.y + this.vy * dt, terrain.at(p.x, p.z) + 1.6);
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), fwd = this.vel.x * fx + this.vel.z * fz, side = this.vel.x * -fz + this.vel.z * fx; this.v = fwd; this.went += Math.hypot(this.vel.x, this.vel.z) * dt;
    const wob = Math.sin(this.M.now * 1.7 + this.i * 2) * 0.02; this.pitch = damp(this.pitch, clamp(-fwd * 0.016, -0.32, 0.22) + wob, 3.5, dt); this.lean = damp(this.lean || 0, clamp(-side * 0.022 + this.spin * 0.08, -0.4, 0.4), 3.5, dt); this.roll = this.lean;
    this.rock.update(dt); this.sway.update(dt); this.slide.update(dt);
  }
  /** The radar on the mast: enemy vehicles all around show on the map for the whole army, through rock and walls. */
  scan(dt) { if ((this.ping = (this.ping || 0) - dt) > 0) return; this.ping = 1; const T = this.driver.team, now = this.M.now; for (const v of this.fleet.list) if (v.live && v.side === 1 - T && !v.hidden && (!v.K.air || v.shown) && Math.hypot(v.pos.x - this.pos.x, v.pos.z - this.pos.z) < this.K.radar) v.seen[T] = now; }
  /** Walls beside a low helicopter: whatever speed goes into them is lost. */
  between() { const p = this.pos, v = this.vel, sp = Math.hypot(v.x, v.z), r = 4.5 + sp * 0.22; for (let i = 0; i < 12; i++) { const x = Math.cos(i * 0.5236), z = Math.sin(i * 0.5236), s = v.x * x + v.z * z; if (s > 0 && terrain.at(clamp(p.x + x * r, 2 - HX, HX - 2), clamp(p.z + z * r, 2 - HZ, HZ - 2)) > p.y - 1) { v.x -= x * s; v.z -= z * s; } } }
  /** In the city it looks where it is going, not where its nose points: how high the roofs on the way are, and how fast it may go to be over them in time. */
  survey() {
    if (!CITY) return super.survey(); const p = this.pos, I = this.I, S = this.map.solids; this.ground = terrain.base(clamp(p.x, 2 - HX, HX - 2), clamp(p.z, 2 - HZ, HZ - 2));
    let x = I.mx || 0, z = I.mz || 0, l = Math.hypot(x, z); if (!this.driver || l < 0.15) { x = this.vel.x; z = this.vel.z; l = Math.hypot(x, z); if (l < 3) l = 0; } if (l) { x /= l; z /= l; } this.wx = x; this.wz = z; const sp = Math.hypot(this.vel.x, this.vel.z);
    let top = roof(S, p.x, p.z, 5)[0], cap = 99; if (l) for (let d = 4; d < 20 + sp * 1.7; d += 4) { const h = roof(S, p.x + x * d, p.z + z * d, 4)[0]; if (h < 4) continue; top = Math.max(top, h); if (h > p.y - 1.5) cap = Math.min(cap, Math.max(0, d - 8) / ((h + 4 - p.y) / LIFT * 1.15 + 0.35)); }
    this.cap = cap; this.tops = Math.max(top, (this.tops ?? -9) - 1.2);
  }
  /** Too close to a tower it slows down until it is above the roof. Whoever holds the throttle open flies into the glass. */
  canyon(dt) {
    const p = this.pos, v = this.vel; if (this.driver?.human && this.I.gas > 0) return; const on = v.x * this.wx + v.z * this.wz, cap = this.cap ?? 99; if (on > cap) { const k = (on - cap) * Math.min(1, dt * 6); v.x -= this.wx * k; v.z -= this.wz * k; }
    for (const q of this.map.solids.near(p.x, p.z, 6)) {
      if (q.vehicle || q.tag !== 'house' || q.y + q.h < p.y - 0.5) continue; const dx = p.x - q.x, dz = p.z - q.z, lx = dx * q.c - dz * q.s, lz = dx * q.s + dz * q.c, ex = Math.abs(lx) - q.hw, ez = Math.abs(lz) - q.hd; let nx, nz, d;
      if (ex > 0 || ez > 0) { const a = Math.max(0, ex) * Math.sign(lx), b = Math.max(0, ez) * Math.sign(lz); d = Math.hypot(a, b); nx = a / d; nz = b / d; } else if (ex > ez) { nx = Math.sign(lx); nz = 0; d = ex; } else { nx = 0; nz = Math.sign(lz); d = ez; } if (d > 5) continue;
      const X = nx * q.c + nz * q.s, Z = -nx * q.s + nz * q.c, into = -(v.x * X + v.z * Z), k = clamp((5 - d) / 2.5, 0, 1); if (into > 0) { v.x += X * into * k; v.z += Z * into * k; } const o = (5 - d) * Math.min(1, dt * 2.5); p.x += X * o; p.z += Z * o;
    }
  }
  /** Shot down: it spins and drops. */
  fall(dt) {
    const p = this.pos, s = this.driver, I = this.I, own = !!s?.alive && !this.stuck, m = own && !s.human && this.ram?.live ? a.copy(this.ram.pos).sub(p).setY(0).clampLength(0, 1) : own && s.human ? a.set(I.mx || 0, 0, I.mz || 0).clampLength(0, 1) : a.set(0, 0, 0); if (own && s.human && m.lengthSq() > 0.1) this.held = true;      // it spins, but it still drifts the way you push
    this.vy = Math.max(-26, this.vy - (this.held ? 7 : 9) * dt); this.vel.x = damp(this.vel.x, m.x * 13, 0.7, dt); this.vel.z = damp(this.vel.z, m.z * 13, 0.7, dt); this.vel.y = this.vy; this.spin = damp(this.spin, this.flop * (this.held ? 2.6 : 4.5), 1.4, dt); this.yaw = wrap(this.yaw + this.spin * dt); this.roll = damp(this.roll, this.flop * 0.35, 1, dt); this.pitch = damp(this.pitch, -0.2, 1, dt);
    p.x += this.vel.x * dt; p.z += this.vel.z * dt; p.y += this.vy * dt; this.leap(dt);
    const y = this.under(p); if (p.y < y + 1) { p.y = y + 0.6; this.crash(); } else if (!this.stuck && p.y < roof(this.map.solids, p.x, p.z, 1.2)[0]) { this.vel.x = this.vel.z = 0; this.stuck = true; }
  }
}

/** The AC-130. She moves over the thickest of the fight by herself until somebody on board says where to go. `center`: what she circles; the right button of the first person on board moves it. `off`: her time is up and she flies away. */
export class Gunship extends Plane {
  get hidden() { return false; }
  get commander() { return this.crew.find((s) => s?.human) || null; }
  /** Where most enemies are close together, away from their headquarters. */
  thick() {
    const M = this.M, T = this.home, H = M.bases[1 - T], L = M.armies[1 - T].filter((s) => s.alive && Math.hypot(s.pos.x - H.x, s.pos.z - H.z) > 90), C = this.goal_; let best = null, bs = 1.5;
    for (let i = 0; i < L.length; i += 2) { const p = L[i].pos; let n = 0; for (const s of L) if (Math.hypot(s.pos.x - p.x, s.pos.z - p.z) < 55) n++; for (const v of this.fleet.list) if (v.live && !v.K.air && v.side === 1 - T && v.K.tank && Math.hypot(v.pos.x - p.x, v.pos.z - p.z) < 65) n += 2; const s = n - Math.hypot(p.x - C.x, p.z - C.z) / 130; if (s > bs) { bs = s; best = p; } } return best;
  }
  get left() { return Math.max(0, this.K.stay - this.t); }
  arrive() {
    if (!this.called) { this.state = 'gone'; for (const b of this.boxes) b.on = false; this.t = 1e9; return; } super.arrive(); const B = BASES[this.home], M = this.M, e = Math.sign(B.x), F = M.flags.filter((f) => f.owner !== this.home).sort((p, q) => Math.abs(p.x - B.x) - Math.abs(q.x - B.x))[0] || M.flags[0];
    this.told = 0; this.off = false; this.guards ||= this.K.guards.map((G) => new Guard(this, G)); this.center = V(F.x, terrain.base(F.x, F.z), F.z); this.goal_ = this.center.clone(); this.pos.set(e * (HX + 40), this.center.y + this.K.high + 14, clamp(F.z, 80 - HZ, HZ - 80)); this.yaw = Math.atan2(e, 0); this.up = true; this.t = 0; this.idle = 0; this.safe = this.M.now + 6; this.work = this.K.seats.map((_, i) => ({ t: i * 2 + 3, shots: 0, at: V(), foe: null })); this.place();
  }
  launch() {}
  room(s) { return this.live && this.up && !this.off && s.team === this.home && this.crew.some((o) => !o || (s.human && !o.human)); }
  board(s, seat = -1) {
    if (!this.room(s) || s.ride || !s.alive) return false; let i = seat >= 0 && !this.crew[seat] ? seat : this.crew.indexOf(null); if (s.human && !this.commander) { i = 0; const o = this.crew[0]; if (o) { const k = this.crew.indexOf(null); if (k > 0) { this.crew[k] = o; o.seat = k; } else this.out(o); } } else if (i < 0) { i = this.crew.findIndex((o) => !o.human); this.out(this.crew[i]); }
    if (s.f && !s.human) this.M.on.free?.(s); this.crew[i] = s; s.ride = this; s.seat = i; s.foe = null; this.idle = 0; this.reset(i); this.carry(); this.fleet.on.ride?.(s, this, true); return true;
  }
  out(s) { const i = this.crew.indexOf(s); if (i < 0) return; this.trade = true; super.out(s); this.trade = false; }
  /** Her time is up: everybody jumps, she turns for home. */
  leave() { this.off = true; this.t = 0.01; this.fleet.on.leaving?.(this); for (const s of this.people) this.out(s); }
  hurt(n, by, cause) { if (!this.off) super.hurt(n, by, cause); }
  update(dt) {
    if (this.state !== 'ready') return super.update(dt); if (!this.up) return; const p = this.pos, K = this.K, C = this.center; if (this.t > 0 || Math.hypot(p.x - C.x, p.z - C.z) < K.orbit * 1.7) this.t += dt;      // the clock starts when she is over the fight
    if (!this.off) { const c = this.commander; if (c && this.I.circle) { this.goal_.copy(this.I.circle); this.told = 35; } if ((this.told = (this.told || 0) - dt) < 0) { this.told = 5; const q = this.thick(); if (q) this.goal_.copy(q); } const G = this.goal_; G.x = clamp(G.x, 60 - HX, HX - 60); G.z = clamp(G.z, 60 - HZ, HZ - 60); const dx = G.x - C.x, dz = G.z - C.z, l = Math.hypot(dx, dz), go = Math.min(l, 24 * dt); if (l > 0.1) { C.x += (dx / l) * go; C.z += (dz / l) * go; } C.y = damp(C.y, terrain.base(C.x, C.z), 1, dt); if (TRY && !this.people.length) { this.t = 0; this.idle = 4; } if (this.t > K.stay || (!this.people.length && (this.idle += dt) > 25)) { this.leave(); } }
    // Round and round with the guns, on the left side, towards the middle: the wanted heading is along the circle, bent in or out towards it.
    const x = p.x - C.x, z = p.z - C.z, l = Math.hypot(x, z) || 1, th = Math.atan2(z, x), bend = clamp((l - K.orbit) / 60, -1.1, 1.35), way = this.off ? Math.atan2(-Math.sign(BASES[this.home].x), 0) : -th + bend; this.spin = damp(this.spin, clamp(wrap(way - this.yaw) * 1.6, -1, 1) * K.turn, K.agile, dt); this.yaw = wrap(this.yaw + this.spin * dt); this.v = damp(this.v || K.cruise, K.cruise * (this.off ? 1.6 : l > K.orbit * 2.6 ? 2.6 : 1), 0.6, dt);
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), want = Math.max(C.y, terrain.base(clamp(p.x + fx * 40, 2 - HX, HX - 2), clamp(p.z + fz * 40, 2 - HZ, HZ - 2)) - 18) + K.high + (this.off ? 20 : 0); this.vy = damp(this.vy, clamp((want - p.y) * 0.5, -K.dive, K.climb), 1.5, dt); p.x += fx * this.v * dt; p.z += fz * this.v * dt; p.y += this.vy * dt; this.vel.set(fx * this.v, this.vy, fz * this.v); this.went += this.v * dt; this.lean = damp(this.lean || 0, (this.spin / K.turn) * K.bank, 2, dt); this.roll = this.lean; this.pitch = damp(this.pitch, this.vy * 0.012, 2, dt); this.edge = false;
    this.rock.update(dt); this.sway.update(dt); this.slide.update(dt); this.place(); if (this.off) { if (Math.abs(p.x) > HX + 70 || this.t > 30) { this.up = false; this.go(); this.t = 1e9; } return; }
    for (const G of this.guards) G.update(dt); this.flare?.update(dt); if (this.flare?.ready && this.M.now - (this.threat ?? -9) < 1.5 && Math.random() < dt * 1.2) { this.flare.shot(); this.flareT = this.M.now + 2.6; this.fleet.on.flares?.(this); } this.crew.forEach((s, i) => { if (s?.alive && !s.human) this.gunner(s, i, dt); }); for (const w of this.mounts) if (w.fire) { a.copy(w.at).sub(w.p); if (a.lengthSq() > 9) w.d.copy(a).normalize(); } this.shoot(dt); this.carry();
  }
  /** A bot at one of the guns: the light one for people, the others for vehicles first. Never better than a rough hit, and with long pauses. */
  gunner(s, i, dt) {
    const g = this.work[i], w = this.mounts[i], M = this.M, C = this.center; w.fire = false; if (M.over) return; if (g.foe) { w.at.copy(g.foe.pos).add(g.at); if (g.t < 1.2 && g.shots > 0) w.fire = true; } if ((g.t -= dt) > 0) return; if (g.shots > 0) { g.shots = 0; g.foe = null; g.t = [2.5, 4.5, 8][i] * rand(0.8, 1.4); return; }
    let best = null, bs = 150; if (i) for (const v of this.fleet.list) if (!v.K.air && v.live && v.side === 1 - s.team && !v.hidden) { const l = Math.hypot(v.pos.x - C.x, v.pos.z - C.z) + rand(40); if (l < bs) { bs = l; best = v; } } if (!best) for (const e of M.armies[1 - s.team]) if (e.alive && !e.hidden && !e.ride && !(e.human && Math.random() < 0.6)) { const l = Math.hypot(e.pos.x - C.x, e.pos.z - C.z) + rand(50); if (l < bs) { bs = l; best = e; } } if (!best || (i && M.armies[s.team].some((o) => o.alive && Math.hypot(o.pos.x - best.pos.x, o.pos.z - best.pos.z) < [0, 9, 19][i]))) { g.t = 1; return; }
    const k = (4 + 7 * (1 - s.skill)) * (best.human ? 1.4 : 1); g.foe = best; g.at.set(rand(-k, k), 0.5, rand(-k, k)); g.shots = 1; g.t = 1.2 + [1.6, 1.8, 0.9][i]; if (this.far && Math.random() < 0.3) { const id = K_(this, i); if (best.K) best.hurt(rand(60, 180), s, { id }); else M.hurt(best, rand(50, 130), s, { id, zone: 'blast' }); }
  }
}
const K_ = (v, i) => v.K.seats[i].arm;

/** An anti-aircraft gun: it stands still, the gunner turns with it. */
export class Nest extends Motor {
  constructor(fleet, K, i, pad, team) { super(fleet, K, i); this.home = team; this.pad = pad; this.brain = new Gunner(this); }
  get parked() { return false; }
  arrive() { super.arrive(); }
  place() { super.place(); this.top.multiplyMatrices(this.hull, M.compose(this.K.ring, Q.setFromAxisAngle(UP, this.ty), ONE)); }
  room(s) { const T = this.side; return this.live && (T === null || T === s.team) && (!this.crew[0] || (s.human && !this.crew[0].human)); }
  board(s) { const o = this.crew[0]; if (!this.room(s) || s.ride || !s.alive) return false; if (o) this.out(o); return super.board(s, 0); }
  update(dt) {
    if (this.state === 'gone') return; this.t += dt; if (this.state === 'wreck') return; this.brain.update(dt); const s = this.crew[0], w = this.mounts[0]; if (s?.alive) { const x = w.at.x - this.pos.x, z = w.at.z - this.pos.z, off = Math.hypot(x, z) > 1 ? wrap(Math.atan2(-x, -z) - this.yaw - this.ty) : 0; this.whirl = damp(this.whirl || 0, clamp(off * 9, -this.K.turn, this.K.turn), 16, dt); this.ty = wrap(this.ty + this.whirl * dt); }
    this.rock.update(dt); this.sway.update(dt); this.place(); this.shoot(dt); this.carry(); if (this.hp < this.K.hp && this.M.now - this.hot > 12) this.mend(12 * dt); if (!s && this.M.now - this.hot > 20) this.arms[0]?.fill();
  }
}

/** Somebody under a parachute. They can steer a little, and shoot. */
export class Chute extends Motor {
  constructor(fleet, i) { super(fleet, CHUTE, i); this.up = false; this.state = 'ready'; this.hp = 1e9; this.yaw = this.ty = this.pitch = this.roll = this.v = this.spin = 0; }
  get parked() { return false; }
  get shown() { return this.up; }
  room() { return false; }
  swap() { return false; }
  open(s, v) { this.up = true; this.t = 0; this.pos.copy(v.pos).add(a.set(rand(-1, 1), -1.5, rand(-1, 1))); this.vel.copy(v.vel).multiplyScalar(0.7); this.vel.y = Math.min(0, this.vel.y); this.yaw = v.yaw; this.crew[0] = s; s.ride = this; s.seat = 0; s.foe = null; this.reset(0); this.mounts[0].d.set(-Math.sin(v.yaw), 0, -Math.cos(v.yaw)); this.mounts[0].at.copy(this.pos).addScaledVector(this.mounts[0].d, 20); this.place(); this.carry(); }
  update(dt) {
    if (!this.up) return; const s = this.crew[0], p = this.pos; this.t += dt; if (!s || s.ride !== this) { this.up = false; this.crew[0] = null; return; } const k = clamp01((this.t - 0.35) / 0.6); let mx = this.I.mx, mz = this.I.mz; if (!s.human) { const f = this.M.flags.reduce((m, o) => (Math.hypot(o.x - p.x, o.z - p.z) < Math.hypot(m.x - p.x, m.z - p.z) ? o : m)), l = Math.hypot(f.x - p.x, f.z - p.z) || 1; mx = (f.x - p.x) / l; mz = (f.z - p.z) / l; }
    this.vel.x = damp(this.vel.x, mx * 6.5 + 0.8, 0.6 + k * 1.4, dt); this.vel.z = damp(this.vel.z, mz * 6.5, 0.6 + k * 1.4, dt); this.vel.y = damp(this.vel.y, k < 1 ? -11 : -5.4, this.t < 0 ? 0.6 : 3, dt); p.addScaledVector(this.vel, dt); p.x = clamp(p.x, 12 - HX, HX - 12); p.z = clamp(p.z, 12 - HZ, HZ - 12); const w = this.mounts[0]; this.yaw = wrap(this.yaw + wrap(Math.atan2(-w.d.x, -w.d.z) - this.yaw) * (1 - Math.exp(-3 * dt))); this.pitch = damp(this.pitch, Math.sin(this.t * 1.7) * 0.07, 3, dt); this.roll = damp(this.roll, Math.cos(this.t * 1.3) * 0.08, 3, dt); this.place(); this.shoot(dt); this.carry();
    let y = terrain.at(p.x, p.z); for (const q of this.map.solids.near(p.x, p.z, 0.6)) if (!q.vehicle && q.tag !== 'tree' && Math.hypot(Math.max(0, Math.abs((p.x - q.x) * q.c - (p.z - q.z) * q.s) - q.hw), Math.max(0, Math.abs((p.x - q.x) * q.s + (p.z - q.z) * q.c) - q.hd)) < 0.4) y = Math.max(y, q.y + q.h); if (p.y < y + 0.12) { this.up = false; super.out(s); this.fleet.on.landed?.(s); }
  }
  /** Killed on the way down. */
  out(s) { this.up = false; super.out(s); }
}

/** What the sky adds to the fleet: the squadrons, the guns on the ground, and parachutes for everyone. */
export function sky(fleet) {
  const F = fleet.map.field, M0 = fleet.match, list = SQUADRON.flatMap((row) => row.filter((k) => KINDS[k]).map((k, i) => new (KINDS[k].orbit ? Gunship : KINDS[k].heli ? Heli : KINDS[k].jet && STRIP ? Jet : Plane)(fleet, KINDS[k], i))), spots = [], put = (id, x, z, team, n) => { const o = F.roomy(x, z, F.wide.tank); let best = null, bs = 1e9; for (let d = 0; d < 26 && !best; d += 2) for (let q = 0; q < 6.28; q += 0.7) { const X = o.x + Math.cos(q) * d, Z = o.z + Math.sin(q) * d, r = fleet.map.road(X, Z); if (r < 2.6 || !F.walkable(X, Z) || !fleet.clearing(X, Z, 2.1) || spots.some((s) => Math.hypot(s.x - X, s.z - Z) < 14)) continue; const s = d + r * 0.2; if (s < bs) { bs = s; best = { x: X, z: Z }; } } best ||= o; spots.push(best); list.push(new Nest(fleet, KINDS[id], n, { ...best, yaw: Math.atan2(best.x, best.z) }, team)); };
  for (const t of [0, 1]) { const B = BASES[t], e = -Math.sign(B.x), id = t ? 'bofors' : 'flak'; put(id, B.x + e * 46, B.z - 34, t, 0); put(id, B.x + e * 40, B.z + 40, t, 1); } M0.flags.forEach((f, i) => !f.afloat && !(MAP.carrier && f.camp === undefined) && put(i % 2 ? 'bofors' : 'flak', f.x + (i % 2 ? 19 : -19), f.z + (i % 3 ? 15 : -15), -1, 2 + i)); if (MAP.ship) { const S = MAP.ship; put('flak', S.x - 30, S.z, -1, 9); put('bofors', S.x + 26, S.z, -1, 10); }      // two guns on the battleship's deck against the planes
  if (MAP.op && !MAP.lake && !MAP.peak && !MAP.carrier) list.push(new Howitzer(fleet, 0), new Howitzer(fleet, 1));
  fleet.chutes = [...Array(12)].map((_, i) => new Chute(fleet, i)); return list;
}
