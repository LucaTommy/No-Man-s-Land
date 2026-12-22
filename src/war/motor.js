import * as THREE from 'three';
import { Parts } from './parts.js';
import { V, clamp, clamp01, lerp, damp, rand, wrap, Spring } from '../math.js';
import { terrain } from '../ground.js';
import { HX, HZ, WATER } from './land.js';
import { BASES } from './map.js';
import { Crew } from './crew.js';
import { ARMS, TOSS, charge, rackName } from './arms.js';
import { launcherOf } from './guns.js';
import { MODERN } from './era.js';
import { MAP } from './maps/index.js';
import { Missiles } from './missile.js';
import { calm, clock, swell } from './waves.js';
export { ARMS };

// Tanks and jeeps: how they drive, aim, shoot, break and come back. Nothing in this file draws anything (see garage.js), so it runs
// the same next to you, at the other end of the map, and one day on a server. Forward is -z, like everywhere.

export const armName = (id) => Object.values(ARMS).find((a) => a.id === id)?.name || rackName(id) || KINDS[id]?.name;

// wide, long: half of the hull. ring: where the turret sits. trunnion: where the gun tilts, seen from the ring. lay: how fast the turret turns.
export const KINDS = {
  tiger: {
    id: 'tiger', model: 'Tiger', name: 'Tiger', team: 0, tank: true, hp: 1150, wide: 1.76, long: 3.02, tall: 1.76, road: 8.6, off: 6.6, back: 3.8, turn: 0.78, gain: 2.5, weight: 57, face: [0.5, 1, 1.65], back_in: 60,
    ring: V(0, 1.78, -0.1), trunnion: V(0, 0.44, -1.02), barrel: 4.44, coax: V(0.52, 0.04, -0.45), lay: 0.72, tilt: [-0.2, 0.34], head: [1.1, 1.25, 0.95, 0.15], cannon: 'kwk36', coaxial: 'mg34', track: [1.42, 0.72],
    seats: [{ name: 'Driver', role: 'drive', shut: true, at: V(-0.5, 0.7, -1.4) }, { name: 'Roof gun', role: 'gun', turret: true, at: V(-0.48, 0.1, 0), mount: V(-0.48, 1.38, 0), orbit: 0.46, arm: 'mg34', gun: 'Kubel_Gun' }],
  },
  sherman: {
    id: 'sherman', model: 'Sherman', name: 'Sherman', team: 1, tank: true, hp: 1000, wide: 1.4, long: 2.8, tall: 1.92, road: 9.8, off: 7.5, back: 4.2, turn: 0.95, gain: 3.2, weight: 33, face: [0.52, 1, 1.6], back_in: 60,
    ring: V(0, 1.96, -0.22), trunnion: V(0, 0.38, -0.84), barrel: 2.52, coax: V(0.36, 0.03, -0.45), lay: 1.05, tilt: [-0.2, 0.36], head: [1.05, 1.2, 0.85, 0.15], cannon: 'm3', coaxial: 'browning_30', track: [1.13, 0.44],
    seats: [{ name: 'Driver', role: 'drive', shut: true, at: V(-0.5, 0.7, -1.2) }, { name: 'Roof gun', role: 'gun', turret: true, at: V(0.38, 0, 0.28), mount: V(0.38, 1.26, 0.28), orbit: 0.46, arm: 'browning_50', gun: 'Willys_Gun' }],
  },
  kubel: {
    id: 'kubel', model: 'Kubel', name: 'Kübelwagen', team: 0, tank: false, hp: 320, wide: 0.8, long: 1.85, tall: 0.98, road: 19, off: 13, back: 6, turn: 1.9, gain: 6, weight: 1, face: [1, 1, 1], back_in: 32,
    seats: [{ name: 'Driver', role: 'drive', sit: true, wheel: V(-0.34, 1.02, -0.3), at: V(-0.34, 0.3, 0) }, { name: 'Machine gun', role: 'gun', at: V(0, 0.42, 0.86), mount: V(0, 1.42, 0.42), arm: 'mg34', gun: 'Kubel_Gun' }, { name: 'Passenger', role: 'ride', sit: true, at: V(0.34, 0.3, 0) }],
  },
  willys: {
    id: 'willys', model: 'Willys', name: 'Willys jeep', team: 1, tank: false, hp: 320, wide: 0.8, long: 1.95, tall: 0.98, road: 19.5, off: 13.4, back: 6, turn: 1.9, gain: 6.4, weight: 1, face: [1, 1, 1], back_in: 32,
    seats: [{ name: 'Driver', role: 'drive', sit: true, wheel: V(-0.34, 1.05, -0.25), at: V(-0.35, 0.36, 0.28) }, { name: 'Machine gun', role: 'gun', at: V(0, 0.5, 1.08), mount: V(0, 1.46, 0.62), arm: 'browning_30', gun: 'Willys_Gun' }, { name: 'Passenger', role: 'ride', sit: true, at: V(0.35, 0.36, 0.28) }],
  },
};
// Today's vehicles: the same three for both armies, painted differently (dye).
const KODIAK = {
  model: 'Kodiak', name: 'Kodiak tank', tank: true, links: false, hp: 1250, wide: 1.9, long: 3.6, tall: 1.6, road: 11, off: 8.6, back: 5, turn: 0.9, gain: 3.6, weight: 60, face: [0.45, 1, 1.6], back_in: 60,
  ring: V(0, 1.58, 0.45), trunnion: V(0, 0.4, -1.87), barrel: 4.6, tip: [-0.03, -0.14], coax: V(0.45, 0.05, -0.5), lay: 0.95, tilt: [-0.18, 0.32], head: [1.1, 1.25, 0.95, 0.15], cannon: 'kodiak120', coaxial: 'coax762', track: [1.59, 0.5],
  seats: [{ name: 'Driver', role: 'drive', shut: true, at: V(-0.5, 0.7, -1.6) }, { name: 'Roof gun', role: 'gun', turret: true, at: V(0.5, 0.1, 0.3), mount: V(0.5, 1.38, 0.3), orbit: 0.46, arm: 'hmg50', gun: 'Willys_Gun' }],
};
const LANCER = {
  model: 'Lancer', name: 'Lancer carrier', tank: true, links: false, hp: 760, wide: 1.45, long: 3.5, tall: 2.2, road: 15, off: 11, back: 6, turn: 1.15, gain: 4.6, weight: 22, face: [0.6, 1, 1.4], back_in: 50,
  ring: V(0, 2.2, 0.915), trunnion: V(0, 0.35, -1.815), barrel: 2.75, coax: V(0.32, 0.05, -0.4), lay: 1.4, tilt: [-0.15, 0.5], head: [1.05, 1.2, 0.85, 0.15], cannon: 'ac30', coaxial: 'coax762', track: [1.37, 0.56],
  seats: [{ name: 'Driver', role: 'drive', shut: true, at: V(-0.5, 0.9, -2) }, { name: 'Roof gun', role: 'gun', turret: true, at: V(-0.55, -0.55, 0.135), mount: V(-0.55, 0.85, 0.135), orbit: 0.3, arm: 'hmg50', gun: 'Willys_Gun' }, { name: 'Back seat', role: 'ride', shut: true, at: V(-0.4, 0.9, 1.2) }, { name: 'Back seat', role: 'ride', shut: true, at: V(0.4, 0.9, 2) }],
};
const RANGER = {
  model: 'Ranger', name: 'Ranger', tank: false, hp: 420, wide: 1.15, long: 2.45, tall: 2, road: 21, off: 14.5, back: 7, turn: 1.75, gain: 6.8, weight: 3, face: [1, 1, 1], back_in: 32,
  seats: [{ name: 'Driver', role: 'drive', sit: true, wheel: V(-0.45, 1.25, -0.45), at: V(-0.45, 0.55, 0.05) }, { name: 'Roof gun', role: 'gun', at: V(0, 0.55, 1.05), mount: V(0, 1.83, 0.88), arm: 'hmg50', gun: 'Ranger_Top', rise: 0.58, reach: 1.11 }, { name: 'Passenger', role: 'ride', sit: true, at: V(0.45, 0.55, 0.05) }],
};
const BASTION = {
  model: 'Bastion', name: 'Bastion', about: 'Anti-aircraft tank', tank: true, aa: true, links: false, hp: 820, wide: 2, long: 3.5, tall: 1.8, road: 12, off: 9, back: 5, turn: 1, gain: 4, weight: 40, face: [0.5, 1, 1.5], back_in: 60,
  ring: V(-0.03, 1.17, -0.27), trunnion: V(-0.01, 0.73, 0.82), barrel: 4.4, tip: [0.96, 0.14, 2], pod: V(0.68, 1.5, 0.75), coax: V(0.4, 0, -0.4), lay: 1.7, elev: 1.4, tilt: [-0.1, 1.35], head: [1.1, 1.25, 0.95, 0.15], cannon: 'twin35', coaxial: 'sam', track: [1.6, 0.5],
  seats: [{ name: 'Driver', role: 'drive', shut: true, at: V(-0.5, 0.7, -1.8) }, { name: 'Commander', role: 'ride', shut: true, at: V(0.5, 0.7, 0) }],
};
// The carrier of Amber Coast: eight wheels' worth of speed on four, a quick 40 mm gun and two missiles that find their own way.
const BADGER = {
  model: 'Badger', name: 'Badger', about: 'Missile carrier', tank: true, links: false, hp: 700, wide: 1.32, long: 3.3, tall: 2, road: 18, off: 13, back: 7, turn: 1.3, gain: 5.2, weight: 18, face: [0.65, 1, 1.4], back_in: 45, swim: 13,
  ring: V(0, 1.95, 1.295), trunnion: V(0, 0.64, 0), barrel: 2.35, coax: V(0.4, 0.2, -0.4), lay: 1.9, elev: 1, tilt: [-0.15, 0.9], head: [0.9, 1, 0.8, 0.05], cannon: 'ac40', coaxial: 'lance', track: [1.07, 0.5], view: [56, 230],
  seats: [{ name: 'Driver', role: 'drive', shut: true, at: V(-0.5, 0.9, -2) }, { name: 'Back seat', role: 'ride', shut: true, at: V(-0.4, 0.9, 0.2) }, { name: 'Back seat', role: 'ride', shut: true, at: V(0.4, 0.9, 0.2) }, { name: 'Back seat', role: 'ride', shut: true, at: V(0, 0.9, 1) }],
};
// Operation Fjord's own (models in rigged.js): three German tanks, light, medium and heavy.
Object.assign(KINDS, {
  tigervi: { ...KINDS.tiger, id: 'tigervi', model: 'TigerVI', file: 'tigervi', name: 'Tiger', links: false, wide: 1.8, long: 3.05, ring: V(0, 1.56, 0.13), trunnion: V(-0.05, 0.58, -1.45), barrel: 3.86, coax: V(0.4, 0.04, -0.3), head: [1.15, 1.5, 1, 0.1], track: [1.41, 0.74],
    seats: [KINDS.tiger.seats[0], { ...KINDS.tiger.seats[1], at: V(-0.48, 0.1, 0.3), mount: V(-0.48, 1.42, 0.3) }] },
  panzer3: { ...KINDS.tiger, id: 'panzer3', model: 'Panzer3', file: 'panzer3', name: 'Panzer III', about: 'Medium tank', links: false, hp: 760, wide: 1.4, long: 2.7, tall: 1.75, road: 11.5, off: 9, back: 4.6, turn: 1.05, gain: 3.8, weight: 23, back_in: 50, ring: V(0, 1.64, -0.01), trunnion: V(-0.06, 0.32, -1.3), barrel: 2, coax: V(0.35, 0.02, -0.3), lay: 1.1, head: [0.9, 1.3, 0.85, 0.05], cannon: 'kwk39', track: [1.2, 0.4],
    seats: [KINDS.tiger.seats[0], { ...KINDS.tiger.seats[1], at: V(-0.3, -0.2, 0.4), mount: V(-0.3, 1.12, 0.4), orbit: 0.4 }] },
  leichttraktor: { ...KINDS.tiger, id: 'leichttraktor', model: 'Leichttraktor', file: 'leichttraktor', name: 'Leichttraktor', about: 'Light tank, small and quick', links: false, hp: 480, wide: 1.05, long: 2.1, tall: 1.6, road: 14.5, off: 11.5, back: 6, turn: 1.35, gain: 4.8, weight: 9, back_in: 38, ring: V(0, 1.45, 0.7), trunnion: V(-0.14, 0.5, -0.65), barrel: 1.15, coax: V(0.3, 0, -0.1), lay: 1.4, head: [0.75, 0.9, 0.8, 0.05], cannon: 'kwk37', track: [0.93, 0.28],
    seats: [{ name: 'Driver', role: 'drive', shut: true, at: V(-0.3, 0.6, -1) }, { name: 'Lookout', role: 'ride', shut: true, at: V(0.3, 0.6, 0.6) }] },
});
// Dustline's own (models in rigged.js): one main battle tank for both, and a carrier each. `wash`: this army's paint, laid over the model's colours.
const VICKERS = {
  ...KODIAK, model: 'Vickers', file: 'vickers', name: 'Vickers tank', hp: 1200, wide: 1.95, long: 3.45, tall: 1.5, road: 12, off: 9.4, gain: 3.9, weight: 54,
  ring: V(0, 1.2, 0.24), trunnion: V(0.05, 0.54, -1.65), barrel: 4.95, tip: [0, -0.04], coax: V(0.4, 0.05, -0.5), head: [1.25, 1.6, 1.15, 0.1], track: [1.65, 0.6],
  seats: [{ name: 'Driver', role: 'drive', shut: true, at: V(-0.5, 0.7, -1.6) }, { name: 'Roof gun', role: 'gun', turret: true, at: V(0.5, 0.1, 0.4), mount: V(0.5, 1.62, 0.4), orbit: 0.46, arm: 'hmg50', gun: 'Willys_Gun' }],
};
const BRADLEY = {
  ...LANCER, model: 'Bradley', file: 'bradley', name: 'Bradley', about: 'Carrier with guided missiles', hp: 800, wide: 1.6, long: 3.2, tall: 2, road: 14, off: 10.6, weight: 27,
  ring: V(0, 1.86, 0.81), trunnion: V(0.22, 0.4, -1.08), barrel: 2.05, coax: V(-1.25, 0.35, -0.4), head: [1.2, 1.4, 1.1, 0.1], coaxial: 'lance', track: [1.3, 0.54], view: [56, 230],
  seats: [{ name: 'Driver', role: 'drive', shut: true, at: V(-0.5, 0.9, -1.8) }, { name: 'Back seat', role: 'ride', shut: true, at: V(-0.4, 0.9, 1.4) }, { name: 'Back seat', role: 'ride', shut: true, at: V(0.4, 0.9, 1.4) }, { name: 'Back seat', role: 'ride', shut: true, at: V(0, 0.9, 2.2) }],
};
const BTR82 = {
  ...LANCER, model: 'Btr82', file: 'btr82', name: 'BTR-82', about: 'Fast carrier on eight wheels', hp: 700, wide: 1.45, long: 3.7, tall: 2.1, road: 18, off: 13, back: 7, turn: 1.25, gain: 5.4, weight: 15, back_in: 45,
  ring: V(0, 1.77, -1), trunnion: V(0.02, 0.64, 0.55), barrel: 2, coax: V(0.3, 0, -0.4), head: [0.5, 0.6, 0.85, 0.05], tilt: [-0.12, 0.7], track: [1.15, 0.36],
  seats: [{ name: 'Driver', role: 'drive', shut: true, at: V(-0.5, 0.9, -2.4) }, ...[[-0.5, 0.6], [0.5, 0.6], [-0.5, 1.6], [0.5, 1.6]].map(([x, z]) => ({ name: 'Back seat', role: 'ride', shut: true, at: V(x, 0.9, z) }))],
};
// The Drowned Town's own: the defenders' old Soviet tank. Low and round, tougher than it looks, slower to turn its turret than anything modern.
KINDS.t62 = {
  ...KODIAK, id: 't62', team: 0, model: 'T62', file: 't62', name: 'T-62', about: 'Old Soviet tank, low and tough', hp: 1150, wide: 1.85, long: 3.35, tall: 1.35, road: 11.5, off: 9.2, gain: 3.3, weight: 41,
  ring: V(0, 1.03, -0.64), trunnion: V(-0.08, 0.41, -0.81), barrel: 3.96, coax: V(0.35, 0.05, -0.5), lay: 0.8, head: [1.35, 1.33, 1.4, 0], track: [1.5, 0.6],
  seats: [{ name: 'Driver', role: 'drive', shut: true, at: V(-0.5, 0.6, -1.5) }, { name: 'Roof gun', role: 'gun', turret: true, at: V(0.5, -0.1, 0.4), mount: V(0.5, 1.4, 0.4), orbit: 0.42, arm: 'hmg50', gun: 'Willys_Gun' }],
};
Object.assign(KINDS, {
  vickers_0: { ...VICKERS, id: 'vickers_0', base: 'vickers', team: 0, wash: [0.32, 0.36, 0.66] }, vickers_1: { ...VICKERS, id: 'vickers_1', base: 'vickers', team: 1, wash: [0.95, 0.86, 1.05] },
  btr82: { ...BTR82, id: 'btr82', base: 'btr82', team: 0, wash: [1.15, 0.85, 1] }, bradley: { ...BRADLEY, id: 'bradley', base: 'bradley', team: 1, wash: [3.4, 2.5, 1.9] },
});
for (const [id, K] of [['kodiak', KODIAK], ['badger', BADGER], ['lancer', LANCER], ['ranger', RANGER], ['bastion', BASTION]]) for (const t of [0, 1]) KINDS[`${id}_${t}`] = { ...K, id: `${id}_${t}`, base: id, team: t, dye: t ? null : [0.1, 0.1, 0.095] };
const FLEET = MAP.fleet || (MODERN ? [['kodiak_0', 'kodiak_0', 'lancer_0', 'bastion_0', 'ranger_0', 'ranger_0'], ['kodiak_1', 'kodiak_1', 'lancer_1', 'bastion_1', 'ranger_1', 'ranger_1']] : [['tiger', 'tiger', 'kubel', 'kubel'], ['sherman', 'sherman', 'willys', 'willys']]), KEEP = 45;          // KEEP: seconds an empty one is left standing
/** Vehicles that are not cars: boats register here (boat.js), so the fleet can build them without this file knowing them. */
export const MAKERS = {};
/** Where a mounted gun sits: on its post, or on the ring of a hatch that turns with the gunner. */
export const post = (S, yaw, out) => { out.copy(S.mount); if (S.orbit) { out.x -= Math.sin(yaw) * S.orbit; out.z -= Math.cos(yaw) * S.orbit; } return out; };
const SLUMP = { track: 0.025, wheel: 0.07 }, TILT = [-0.42, 0.85], UP = V(0, 1, 0), a = V(), b = V(), c = V(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), m1 = new THREE.Matrix4();

/** A gun with a belt or a rack of shells. */
export class Arm {
  constructor(D, mine = null) { this.D = D; this.mag = D.mag || 1; this.mine = mine; this.fill(); }
  fill() { this.ammo = this.mag; this.left = this.D.carry ?? 999; this.load = this.cool = 0; }
  get ready() { return this.ammo > 0 && this.load <= 0 && this.cool <= 0; }
  update(dt) { this.cool -= dt; if (this.load > 0 && (this.load -= dt) <= 0) { const n = Math.min(this.mag, this.left); this.ammo = n; this.left -= n; return true; } return false; }
  reload() { if (this.load <= 0 && this.ammo < this.mag && this.left > 0) this.load = this.D.load || 2.6; }
  shot() { this.ammo--; this.cool = 60 / (this.D.rpm || 60); if (this.ammo <= 0) this.reload(); }
}

/** How much of a bullet's damage armour lets through. */
const bite = (D) => (ARMS[D.id] ? 0.05 : /barrett/.test(D.id) ? 0.15 : /^sniper|kar98|enfield/.test(D.id) ? 0.05 : /^(pistol|smg|sg)_|mp40|thompson|walther/.test(D.id) ? 0.01 : 0.02);

export class Motor {
  constructor(fleet, K, i) {
    Object.assign(this, { fleet, K, i, M: fleet.match, map: fleet.map, home: K.team }); this.crew = K.seats.map(() => null); this.pos = V(); this.vel = V(); this.slip = V(); this.q = new THREE.Quaternion(); this.hull = new THREE.Matrix4(); this.top = new THREE.Matrix4(); this.barrel = new THREE.Matrix4(); this.aim = V(); this.I = { mx: 0, mz: 0, fire: false, mg: false, fix: false, face: null };
    this.rock = new Spring(62, 7.5); this.sway = new Spring(70, 8); this.slide = new Spring(95, 17); this.state = 'gone'; this.t = 0; this.seen = [-99, -99]; this.mounts = K.seats.map((s) => (s.mount ? { yaw: 0, pitch: 0, at: V(), fire: false, p: V(), d: V(0, 0, -1) } : { at: V(), fire: false, p: V(), d: V(0, 0, -1) }));
    this.cannon = K.cannon ? new Arm(ARMS[K.cannon]) : null; this.coax = K.coaxial ? new Arm(ARMS[K.coaxial]) : null; this.arms = K.seats.map((s) => (s.arm ? new Arm(ARMS[s.arm]) : null)); this.mortar = K.tank && K.mortar ? new Arm(ARMS[K.mortar.arm]) : null; this.tossed = K.tank ? new Arm(TOSS) : null; this.brain = new Crew(this); this.parts = new Parts(this);
    const box = (hw, hd, h) => ({ x: 0, z: 0, hw, hd, h, y: 0, c: 1, s: 0, r: Math.hypot(hw, hd), m: 0, on: false, soft: true, tag: 'vehicle', vehicle: this }); this.box = box(K.wide, K.long, K.tall); this.boxes = [this.box]; if (K.tank) this.boxes.push((this.lid = box(K.head[0], K.head[1], K.head[2]))); fleet.map.solids.movers.push(...this.boxes);
    const r = K.wide * 0.98, l = K.long - r; this.discs = K.tank ? [-l, 0, l] : [-l, -l / 3, l / 3, l]; this.r = r;
  }
  get live() { return this.state === 'ready'; }
  /** Smoke launchers: two salvos, a ring of smoke that nobody can see or aim through. */
  veil() { if (!this.K.tank || !this.live || this.puffs <= 0 || this.M.now < this.puffAt) return false; this.puffs--; this.puffAt = this.M.now + 16; this.flareT = this.M.now + 4; this.fleet.on.veil?.(this); return true; }
  /** Flares (V). Today they burn beside the tank and a missile goes after them; in 1944 one goes up over the pointer and shows who is there. */
  toss() { const F = this.tossed; if (!F?.ready || !this.live) return false; F.shot(); if (MODERN) this.flareT = this.M.now + 2.6; this.fleet.on.flares?.(this); return true; }
  /** Either the hands are on the tools or on the guns, never both. */
  get mending() { return !!this.I.fix && !this.sound && Math.abs(this.v) < 0.5; }
  get driver() { return this.crew[0]; }
  get people() { return this.crew.filter(Boolean); }
  /** The army whose people are in it, or null when it is empty. */
  get side() { for (const s of this.crew) if (s) return s.team; return null; }
  get health() { return clamp01(this.hp / this.K.hp); }
  /** Nothing to repair: whole, and every part works. */
  get sound() { return this.hp >= this.K.hp && !this.parts.worn; }
  get burning() { return this.K.tank ? this.health < 0.2 : this.health < 0.3; }
  get parked() { return this.pad && !this.side && this.side !== 0 && Math.hypot(this.pos.x - this.pad.x, this.pos.z - this.pad.z) < 9; }
  get chest() { return this.mid.set(this.pos.x, this.pos.y + (this.K.tank ? 1.5 : 0.8), this.pos.z); }
  get far() { return this.M.away(this.pos) > 150; }

  /** A new one, standing at headquarters. */
  arrive() {
    const p = this.pad; this.state = 'ready'; this.hp = this.K.hp; this.parts.reset(); this.pos.set(p.x, 0, p.z); this.yaw = p.yaw; this.v = this.spin = this.ty = this.tp = this.pitch = this.roll = 0; this.rev = false; this.vel.set(0, 0, 0); this.slip.set(0, 0, 0); this.idle = 0; this.by = null; this.fired = -9; this.hot = -9; this.went = 0; this.kick = 0; this.puffs = 2; this.puffAt = -9; this.gunT = -9; this.mortarAt = this.tube_ = this.bomb = null; if (this.K.tank) { this.mortar?.fill(); this.tossed.fill(); } for (const s of [this.rock, this.sway, this.slide]) s.x = s.v = 0;
    this.cannon?.fill(); this.coax?.fill(); for (const g of this.arms) g?.fill(); for (const m of this.mounts) { m.yaw = m.pitch = 0; m.fire = false; } this.I.mx = this.I.mz = 0; this.I.fire = this.I.mg = this.I.fix = this.I.fwd = false; this.I.face = null; this.brain.start(); this.settle(1); this.place(); for (const b of this.boxes) b.on = true; this.fleet.on.arrive?.(this);
  }
  go() { this.state = 'gone'; for (const b of this.boxes) b.on = false; this.fleet.on.gone?.(this); }

  // --- people ------------------------------------------------------------------------------------------------------------
  /** Is there a place for this soldier? A person may take the wheel from a bot. */
  room(s) { const T = this.side; if (!this.live || (T !== null && T !== s.team)) return false; return this.crew.some((o) => !o || (s.human && !o.human)); }
  board(s, seat = -1) {
    if (!this.room(s) || s.ride || !s.alive) return false; let i = seat; if (i < 0 || this.crew[i]) i = this.crew.indexOf(null); if (s.human && !this.crew[0]?.human) { const was = this.crew[0]; if (was) { const k = this.crew.indexOf(null); if (k > 0) { this.crew[0] = null; this.crew[k] = was; was.seat = k; this.reset(k); } else this.out(was); } i = 0; } else if (i < 0) { i = this.crew.findIndex((o) => !o.human); this.out(this.crew[i]); }
    if (s.f && !s.human) this.M.on.free?.(s); this.crew[i] = s; s.ride = this; s.seat = i; s.foe = null; s.lift = { v: this, x: this.pos.x, z: this.pos.z }; this.idle = 0; this.reset(i); this.carry(); this.fleet.on.ride?.(s, this, true); return true;
  }
  reset(i) { const m = this.mounts[i]; m.fire = false; if (i === 0) { this.I.hand = this.I.stop = false; this.I.gas = this.I.wheel = this.helm = 0; this.I.mx = this.I.mz = 0; this.I.fire = this.I.mg = this.I.fix = this.I.fwd = false; this.I.face = null; } }
  swap(s, i) { if (i < 0 || i >= this.crew.length || i === s.seat) return false; const o = this.crew[i]; if (o?.human) return false; this.crew[s.seat] = o || null; if (o) o.seat = s.seat; this.reset(s.seat); this.crew[i] = s; s.seat = i; this.reset(i); return true; }
  /** Out of the vehicle, onto solid ground next to it. */
  out(s) {
    const i = this.crew.indexOf(s); if (i < 0) return; const dry = this.map.field.open(this.pos.x, this.pos.z, this.K.long + 4); if (this.afloat && this.live && !this.M.over && !dry && !s.human) return;      // bots do not climb out into deep water; you swim
    this.brought(s, i); this.crew[i] = null; this.reset(i); s.ride = null; const F = this.map.field; let best = null; for (const [x, z] of [[-1, 0.2], [1, 0.2], [-1, -0.5], [1, -0.5], [0, 1], [0, -1]]) { const p = this.point(a.set(x * (this.K.wide + 0.75), 0, z * (this.K.long + 0.9))), o = F.open(p.x, p.z, 1.6); if (o && !this.inside(o.x, o.z, 0.3)) { best = o; break; } } best ||= ((this.afloat || this.K.boat) && !dry ? this.point(a.set(this.K.wide + 1.6, 0, 0.2)) : F.open(this.pos.x, this.pos.z, 12)) || this.pos;
    s.pos.set(best.x, this.map.land.at(best.x, best.z), best.z); s.vel.set(0, 0, 0); s.yaw = this.yaw; s.got = this.M.now; this.fleet.on.ride?.(s, this, false); if (s.human && !this.crew.some((o) => o?.human)) for (const o of this.people) if (o.squad === s.squad) this.out(o);
  }
  /** Whoever drove somebody at least 100 m and lets them out near a flag brought them to the front. When the driver gets out first, the others follow at once. */
  brought(s, i) {
    if (i === 0 && s.human) { this.took = s; this.tookAt = this.M.now; } const d = this.crew[0]?.human ? this.crew[0] : this.M.now - (this.tookAt ?? -9) < 2 ? this.took : null, L = s.lift; s.lift = null; if (!d || d === s || L?.v !== this || !this.live || !s.alive) return;
    if (Math.hypot(this.pos.x - L.x, this.pos.z - L.z) > 100 && this.M.flags.some((f) => Math.hypot(f.x - this.pos.x, f.z - this.pos.z) < 90)) this.M.did?.(d, 'lift');
  }
  /** Gone without a trace: killed, or the round is over. */
  drop(s) { this.crew.forEach((o, i) => { if (o === s) { this.crew[i] = null; this.reset(i); } }); s.ride = null; }
  carry() { for (let i = 0; i < this.crew.length; i++) { const s = this.crew[i], S = this.K.seats[i]; if (!s) continue; s.pos.copy(S.at).applyMatrix4(this.frame(S)); s.vel.copy(this.vel); const m = this.mounts[i]; s.yaw = S.role === 'drive' ? this.yaw + (this.K.tank ? this.ty : 0) : Math.atan2(-m.d.x, -m.d.z); } }

  /** An amphibious carrier that has no ground under its wheels any more. */
  get afloat() { return !!this.K.swim && WATER - terrain.at(this.pos.x, this.pos.z) > 1.1; }

  /** What a seat hangs on, and where whoever sits there is. */
  frame(S) { return S.turret ? this.top : this.hull; }
  perch(S) { return this.frame(S); }

  // --- where things are ------------------------------------------------------------------------------------------------------
  point(p) { return p.applyMatrix4(this.hull); }
  inside(x, z, pad = 0) { const dx = x - this.pos.x, dz = z - this.pos.z, B = this.box; return Math.abs(dx * B.c - dz * B.s) < this.K.wide + pad && Math.abs(dx * B.s + dz * B.c) < this.K.long + pad; }
  /** Metres from a point on the ground to the hull. */
  reach(p) { const dx = p.x - this.pos.x, dz = p.z - this.pos.z, B = this.box; return Math.hypot(Math.max(0, Math.abs(dx * B.c - dz * B.s) - this.K.wide), Math.max(0, Math.abs(dx * B.s + dz * B.c) - this.K.long)); }
  place() {
    this.q.setFromEuler(e.set(this.pitch + this.rock.x, this.yaw, this.roll + this.sway.x - (this.parts.go?.out ? this.parts.lame * (SLUMP[this.parts.go.D.id] || 0) : 0))); this.hull.compose(this.pos, this.q, c.set(1, 1, 1)); if (this.K.tank) { this.top.multiplyMatrices(this.hull, m1.compose(this.K.ring, q.setFromAxisAngle(UP, this.ty), c)); this.barrel.multiplyMatrices(this.top, m1.compose(this.K.trunnion, q.setFromAxisAngle(a.set(1, 0, 0), this.tp), c)); } else this.top.copy(this.hull);
    const B = this.box; B.x = this.pos.x; B.z = this.pos.z; B.y = this.pos.y; B.c = Math.cos(this.yaw); B.s = Math.sin(this.yaw); if (this.lid) { const L = this.lid, p = a.set(0, 0, this.K.head[3]).applyMatrix4(this.top); L.x = p.x; L.z = p.z; L.y = p.y + 0.45; L.h = this.K.head[2] - 0.45; L.c = Math.cos(this.yaw + this.ty); L.s = Math.sin(this.yaw + this.ty); }
  }
  get muzzle() { const T = this.K.tip; return (T ? V(T[0] * (T[2] && this.cannon.ammo % 2 ? -1 : 1), T[1], -this.K.barrel) : V(0, 0, -this.K.barrel)).applyMatrix4(this.barrel); }      // `tip`: how far the end of the barrel sits off the line through its hinge; two barrels fire in turn
  get pointing() { return V(0, 0, -1).transformDirection(this.barrel); }

  // --- driving ---------------------------------------------------------------------------------------------------------------
  drive(dt) {
    const K = this.K, I = this.I, on = this.driver?.alive, p = this.pos, road = this.map.road(p.x, p.z) < 0.6, deep = WATER - terrain.at(p.x, p.z), m = on ? Math.hypot(I.mx, I.mz) : 0, P = this.parts, lame = P.go?.out && !this.afloat, weak = P.engine?.out, hurt = (this.health < 0.3 ? 0.72 : 1) * (lame ? 0.45 : 1) * (weak ? 0.55 : 1);
    const wet = this.afloat; let top = wet ? K.swim * hurt : (road ? K.road : K.off) * hurt * (deep > 0.15 ? (K.tank ? 0.55 : 0.4) : 1) * (this.map.snow ? this.map.snow.drag(p.x, p.z, K.tank ? 'tracks' : 'wheels') : 1), want = 0, turn = 0;
    if (I.hand && on) {
      // Your own hands: W is forward for the vehicle, whatever way it faces on the screen. A and D steer, the wheel takes a moment to turn.
      const v = this.v, q = Math.abs(v), gas = I.gas; this.helm = damp(this.helm || 0, I.wheel, Math.abs(I.wheel) > Math.abs(this.helm || 0) ? 7 : 15, dt); want = I.stop ? 0 : gas > 0 ? top : gas < 0 ? (v > 1 ? 0 : -K.back) : 0; this.rev = v < -0.2;
      turn = K.tank ? this.helm * K.turn * (gas ? 1.1 - 0.35 * clamp01(q / K.road) : 1) : this.helm * Math.min(K.turn, q / 3.4, (I.stop ? 17 : 11.5) / Math.max(1, q)) * (v < -0.2 ? -1 : 1);
    } else if (m > 0.1) {
      let w = wrap(Math.atan2(-I.mx, -I.mz) - this.yaw); if (Math.abs(w) > 2.25 && !I.fwd) this.rev = true; else if (I.fwd) this.rev = false; else if (Math.abs(w) < 1.75) this.rev = false; const back = this.rev; if (back) w = wrap(w + Math.PI); const k = Math.cos(w), side = clamp(w * 2.8, -1, 1);
      want = (back ? -K.back : top) * m * (K.tank ? clamp01((k - 0.25) / 0.7) : Math.max(0.3, k)); turn = K.tank ? side * K.turn * (1 - 0.35 * clamp01(Math.abs(this.v) / K.road)) : side * Math.min(K.turn, Math.abs(this.v) / 4.2, 8.5 / Math.max(1, Math.abs(this.v)));
    } else if (on && I.face && K.tank) turn = clamp(wrap(Math.atan2(-(I.face.x - p.x), -(I.face.z - p.z)) - this.yaw) * 2, -1, 1) * K.turn * 0.8;
    if (lame) turn = turn * 0.6 - P.lame * 0.22 * K.turn * clamp(this.v / 3, -1, 1);
    want *= 1 - clamp(Math.sin(this.pitch) * Math.sign(want || 1), -0.15, 0.6) * (K.tank ? 1 : 1.2); const was = this.v, rate = Math.abs(want) > Math.abs(this.v) && want * this.v >= 0 ? K.gain * (weak ? 0.5 : 1) * (1 - 0.45 * clamp01(Math.abs(this.v) / Math.abs(want || 1))) : I.hand && !want && !I.stop && I.gas >= 0 ? (K.tank ? 3.2 : 4) : K.tank ? 6.5 : on ? (this.map.snow && !K.boat ? 7.5 : 11) : 4;
    this.v += clamp(want - this.v, -rate * dt, rate * dt); this.spin = damp(this.spin, turn, K.tank ? 5 : 8, dt); this.yaw = wrap(this.yaw + this.spin * dt); this.rock.v += ((this.v - was) / Math.max(dt, 1e-3)) * (K.tank ? 0.02 : 0.013) * dt * 9; if (!K.tank) this.sway.v += this.spin * this.v * 0.02 * dt * 9;
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw); p.x += (fx * this.v + this.slip.x) * dt; p.z += (fz * this.v + this.slip.z) * dt; this.slip.multiplyScalar(Math.exp(-4 * dt)); this.vel.set(fx * this.v + this.slip.x, 0, fz * this.v + this.slip.z); this.went += Math.abs(this.v) * dt; if (!K.swim && (this.map.deep?.(p.x, p.z) || this.map.moat?.(p.x, p.z))) { if (this.dry) { p.x = this.dry.x; p.z = this.dry.z; } this.v *= -0.15; } else if (this.dry) { this.dry.x = p.x; this.dry.z = p.z; } else this.dry = { x: p.x, z: p.z }; this.bump(dt); p.x = clamp(p.x, 9 - HX, HX - 9); p.z = clamp(p.z, 9 - HZ, HZ - 9);
  }
  /** Houses and other vehicles push back. Fences, crates and small trees do not stop a tank, and a jeep goes through straw and bushes. */
  bump(dt) {
    const K = this.K, S = this.map.solids, p = this.pos, fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), quick = Math.abs(this.v), limit = K.tank ? 2.6 : quick > 4 ? 0.75 : 0.3; let px = 0, pz = 0, tq = 0, n = 0;
    for (const b of S.near(p.x, p.z, K.long + 1.5)) {
      if (b.vehicle === this || b === b.vehicle?.lid || (K.boat && b.vehicle?.K.boat)) continue;      // boats meet boats hull to hull, in boat.js if (p.y + 0.3 > b.y + b.h && !b.vehicle) continue;
      for (const o of this.discs) {
        const x = p.x - fx * o, z = p.z - fz * o, rx = x - b.x, rz = z - b.z; if (rx * rx + rz * rz > (b.r + this.r) ** 2) continue; const lx = rx * b.c - rz * b.s, lz = rx * b.s + rz * b.c, cx = clamp(lx, -b.hw, b.hw), cz = clamp(lz, -b.hd, b.hd), ex = lx - cx, ez = lz - cz, d = Math.hypot(ex, ez); if (d >= this.r) continue;
        const Pp = b.prop; if (Pp && Pp.hp < limit && (!Pp.mob || (K.tank && Pp.mass < 0.3)) && !/Barricade/.test(Pp.name)) { this.crush(Pp); break; } let nx, nz, deep; if (d > 1e-4) { nx = ex / d; nz = ez / d; deep = this.r - d; } else { const ax = b.hw - Math.abs(lx), az = b.hd - Math.abs(lz); if (ax < az) { nx = Math.sign(lx || 1); nz = 0; deep = ax + this.r; } else { nx = 0; nz = Math.sign(lz || 1); deep = az + this.r; } }
        let gx = nx * b.c + nz * b.s, gz = -nx * b.s + nz * b.c; if (Pp?.mob) { this.ram(Pp, gx, gz, deep, x - gx * this.r, z - gz * this.r); continue; } const V2 = b.vehicle; let share = 1; if (V2) { share = V2.live ? V2.K.weight / (V2.K.weight + K.weight) : 0.8; if (V2.live) { const k = (1 - share) * deep * 7; V2.slip.x -= gx * k; V2.slip.z -= gz * k; } }
        gx *= deep * share; gz *= deep * share; px += gx; pz += gz; tq += (-fx * o * gz + fz * o * gx); n++;
        const into = -(this.vel.x * nx * b.c + this.vel.z * nz * b.c + this.vel.x * nz * b.s - this.vel.z * nx * b.s); if (into > 6 && !K.tank && !V2) { this.hurt((into - 5) * 9, null, { id: K.id }); this.fleet.on.knock?.(this, into); } if (V2?.live && K.tank && !V2.K.tank && quick > 3) V2.hurt(quick * 60 * dt, this.driver, { id: K.id });
      }
    }
    if (n) { p.x += (px / n) * 0.9; p.z += (pz / n) * 0.9; this.yaw = wrap(this.yaw - clamp((tq / n) * 0.16, -0.05, 0.05)); const l = Math.hypot(px, pz) || 1, head = Math.abs((px * fx + pz * fz) / l); this.v *= 1 - clamp01(head * 10 * dt); }
    if ((this.mow = (this.mow || 0) - dt) < 0 && quick > 1) { this.mow = 0.12; this.map.props.near(p.x, p.z, K.long, (P) => { if (!P.b && P.hp < limit && /Wire|Bush|Wood$/.test(P.name) && (K.tank || /Bush/.test(P.name)) && this.inside(P.x, P.z, 0.5)) this.crush(P); }); this.trample(); }
  }
  /** Into something that can be pushed: the two share the blow by weight, so a jeep nudges a car along, slams it away at full
   *  speed and bounces off a bus, while a tank hardly feels any of it. A car hit hard enough goes up. */
  ram(P, gx, gz, deep, cx, cz) {
    const F = this.map.props, mv = this.K.weight, mp = P.mass, k = mp / (mv + mp); F.nudge(P, -gx * deep * (1 - k), -gz * deep * (1 - k)); this.pos.x += gx * deep * k; this.pos.z += gz * deep * k;
    const u = -(this.vel.x * gx + this.vel.z * gz) + (P.vx * gx + P.vz * gz); if (u <= 0.02) return;
    const J = (1.25 * u * mv * mp) / (mv + mp), dp = J / mp, dv = J / mv, rx = cx - P.x, rz = cz - P.z, w = clamp((rx * gz - rz * gx) * dp * 0.2, -3.5, 3.5), boom = P.car && !P.burnt && dp > 18.5;
    if (boom) F.char(P); F.kick(P, -gx * dp, -gz * dp, w, this.driver); this.v += (gx * -Math.sin(this.yaw) + gz * -Math.cos(this.yaw)) * dv; this.rock.v += Math.min(0.5, dv * 0.06);
    if (dp > 2.5 && this.M.now - (P.hitT ?? -9) > 0.35) { P.hitT = this.M.now; this.fleet.on.crush?.(this, P, F.kinds[P.name], boom ? 'boom' : 'ram', dp); }
    const into = u * k; if (into > 6 && !this.K.tank) { this.hurt((into - 5) * 9, null, { id: this.K.id }); this.fleet.on.knock?.(this, into); }
  }
  crush(P) { const fx = -Math.sin(this.yaw) * Math.sign(this.v || 1), fz = -Math.cos(this.yaw) * Math.sign(this.v || 1), K = this.map.props.flatten(P, fx, fz); if (!K) return; this.v *= P.tree ? 0.82 : P.hp > 1 ? 0.85 : 0.95; this.rock.v += P.b ? rand(0.1, 0.3) : 0; this.fleet.on.crush?.(this, P, K); }
  /** Whoever stands in the way. Friends are pushed aside. */
  trample() {
    const K = this.K, quick = Math.abs(this.v), T = this.side; for (const s of this.M.all) {
      if (!s.alive || s.ride) continue; const dx = s.pos.x - this.pos.x, dz = s.pos.z - this.pos.z; if (dx * dx + dz * dz > 18 || !this.inside(s.pos.x, s.pos.z, s.f ? 0.42 : 0.2)) continue; const way = (dx * this.vel.x + dz * this.vel.z) > 0; if (T !== null && s.team !== T && quick > 2.4 && way) { this.fleet.on.run?.(s, this, quick); continue; }
      if (!s.f) { const B = this.box, lx = dx * B.c - dz * B.s, k = Math.sign(lx || 1) * (K.wide + 0.5) - lx; s.pos.x += k * B.c; s.pos.z -= k * B.s; }
    }
  }

  /** The hull lies on the ground under its four corners. */
  settle(dt) {
    const K = this.K, p = this.pos, S = Math.sin(this.yaw), C = Math.cos(this.yaw), W = K.wide * 0.82, L = K.long * 0.72, t = clock(), float = K.swim && this.live ? WATER - 1.15 : -99, at = (x, z) => { const X = p.x + x * C + z * S, Z = p.z - x * S + z * C, g = terrain.at(X, Z); return g > float ? g : Math.max(g, float + swell(X, Z, t) * calm(g, WATER) * 0.9); }, fl = at(-W, -L), fr = at(W, -L), bl = at(-W, L), br = at(W, L), y = Math.max((fl + fr + bl + br) / 4, at(0, 0) - 0.12), k = dt >= 1 ? 1 : 1 - Math.exp(-(K.tank ? 8 : 13) * dt);
    this.pitch += (Math.atan2(fl + fr - bl - br, 4 * L) - this.pitch) * k; this.roll += (Math.atan2(fr + br - fl - bl, 4 * W) - this.roll) * k; p.y = dt >= 1 ? y : damp(p.y, y, K.tank ? 12 : 16, dt); this.rock.update(dt); this.sway.update(dt); this.slide.update(dt);
  }

  // --- guns --------------------------------------------------------------------------------------------------------------------
  lay(dt) {
    const K = this.K; if (!K.tank) return; const s = this.driver, w = a.copy(this.aim).sub(b.copy(K.ring).add(c.set(0, K.trunnion.y, 0)).applyMatrix4(this.hull)).applyQuaternion(q.copy(this.q).invert()), on = !!s?.alive && w.lengthSq() > 4; this.off = on ? wrap(Math.atan2(-w.x, -w.z) - this.ty) : 9;
    const lay = K.lay * (this.parts.turret?.out ? 0.35 : 1), want = on ? clamp(this.off * 7, -lay, lay) : 0; this.whirl = damp(this.whirl || 0, want, 14, dt); this.ty = wrap(this.ty + this.whirl * dt); const up = on ? clamp(Math.atan2(w.y, Math.hypot(w.x, w.z)), K.tilt[0], K.tilt[1]) : 0; this.tp += clamp(up - this.tp, -(K.elev || 0.55) * dt, (K.elev || 0.55) * dt); this.aimed = on && Math.abs(this.off) < 0.03 && Math.abs(up - this.tp) < 0.03;
  }
  /** A big ship's turret: it turns at its own speed (`lay`, radians a second) and only fires when it points at the target (`sure`), never within
   *  its blind arc over the ship's own bridge. */
  train(S, w, d, dt) {
    const a = Math.atan2(-w.d.x, -w.d.z), off = wrap(Math.atan2(-d.x, -d.z) - a), yaw = a + clamp(off, -S.lay * dt, S.lay * dt), y = w.d.y + clamp(d.y - w.d.y, -0.25 * dt, 0.25 * dt), r = Math.sqrt(1 - y * y);
    w.sure = Math.abs(off) < 0.02 && Math.abs(d.y - y) < 0.01 && Math.abs(wrap(yaw - this.yaw - (S.face || 0))) < S.arc; w.d.set(-Math.sin(yaw) * r, y, -Math.cos(yaw) * r);
  }
  shoot(dt) {
    const K = this.K, I = this.I, s = this.driver, on = this.fleet.on; if (this.cannon) {
      this.tossed?.update(dt); if (this.mending) I.fire = I.mg = false; else if (I.fire || I.mg) this.gunT = this.M.now;
      const R = this.mortar; if (R && K.tank) { R.update(dt); this.still = Math.abs(this.v) < 0.8; const T = this.mortarAt; if (T && (!s?.alive || !this.still || this.mending)) this.mortarAt = null; else if (T && R.ready) { this.mortarAt = null; this.lob(s, R, T); this.rock.v += 0.35; } }
      const G = this.cannon, full = G.update(this.parts.turret?.out ? dt * 0.6 : dt); if (full) on.loaded?.(this); if (I.fire && s?.alive && G.ready) { G.shot(); const d = this.pointing, from = this.muzzle, k = G.D.kick, l = d.clone().applyQuaternion(q.copy(this.q).invert()); this.fired = s.fired = this.M.now; this.slide.x = 0.42; this.rock.v += -l.z * 0.75 * k; this.sway.v += l.x * 0.6 * k; this.slip.addScaledVector(d, -0.5 * k); on.cannon?.(this, s, from, d, G.D, this.aim); }
      const M = this.coax; M.update(dt); if (M.D.salvo) this.salvo(I, s, on); else if (M.D.guided) this.lance(I, s); else if (I.mg && s?.alive && M.ready) { M.shot(); const d = this.pointing, from = K.coax.clone().applyMatrix4(this.barrel); this.fired = s.fired = this.M.now; on.round?.(this, s, from, d, M.D, this.aim); }
    }
    for (let i = K.seats[0].role === 'drive' ? 1 : 0; i < this.crew.length; i++) {
      const S = K.seats[i], w = this.mounts[i], g = this.crew[i]; (S.mount ? post(S, w.yaw, w.p) : w.p.copy(S.at).setY(S.at.y + 1.02)).applyMatrix4(this.frame(S)); if (!g) { if (S.mount) { w.d.set(-Math.sin(w.yaw), 0, -Math.cos(w.yaw)).transformDirection(this.frame(S)); } continue; }
      let G = this.arms[i]; if (!G || (S.role === 'ride' && G.mine !== g.gun.id)) G = this.arms[i] = new Arm({ ...g.gun, carry: 240, load: 2.6 }, g.gun.id); G.update(dt); const d = b.copy(w.at).sub(w.p), l = d.length(); if (l > 0.5) { d.divideScalar(l); d.y = clamp(d.y, ...(S.tilt || TILT)); const k = 1 - Math.exp(-(S.role === 'ride' ? 12 : 9) * dt); if (S.lay) this.train(S, w, d.normalize(), dt); else w.d.lerp(d, k).normalize(); }
      if (S.mount) { const h = c.copy(w.d).applyQuaternion(q.copy(this.q).invert()); w.yaw = wrap(Math.atan2(-h.x, -h.z) - (S.turret ? this.ty : 0)); w.pitch = Math.asin(clamp(h.y, -1, 1)); } if (w.fire && g.alive && G.ready && l > 1.2 && (!S.lay || w.sure)) { G.shot(); this.fired = g.fired = this.M.now; w.kick = 1; const from = c.copy(w.p).addScaledVector(S.flat ? a.set(w.d.x, 0, w.d.z).normalize() : w.d, S.reach || (S.mount ? 0.85 : 0.5)).clone(), way = w.d.clone(); if (S.rise) { from.addScaledVector(a.set(0, 1, 0).applyQuaternion(this.q), S.rise); if (l > 4) way.copy(w.at).sub(from).normalize(); } on.round?.(this, g, from, way, G.D, w.at); }      // `rise`: the barrel lies above the hinge, `flat`: a turret whose barrels do not lift
      w.kick = Math.max(0, (w.kick || 0) - dt * 14); if (G.D.mode === 'semi') w.fire = false;
    }
  }

  /** One bomb, high: just enough powder for the distance, and the steep one of the two arcs that land on the pointer. */
  lob(s, R, T) {
    const D = R.D, from = a.set(...this.K.mortar.at).applyMatrix4(this.hull).clone(), g = 9.8; let hx = T.x - from.x, hz = T.z - from.z; let l = Math.hypot(hx, hz) || 1; hx /= l; hz /= l; if (this.K.tank) { from.x += hx * 0.55; from.z += hz * 0.55; from.y += 1.2; l = Math.max(1, l - 0.55); }      // on a tank it leaves at the end of the barrel
    const x = clamp(l, ...D.range), v = charge(x), y = Math.max(WATER, this.map.land.at(T.x, T.z)) - from.y, disc = v ** 4 - g * (g * x * x + 2 * y * v * v), up = disc > 0 ? Math.atan((v * v + Math.sqrt(disc)) / (g * x)) : Math.PI / 4;
    R.shot(); this.gunT = this.M.now; this.tube_ = { yaw: wrap(Math.atan2(-hx, -hz) - this.yaw), pitch: up }; this.fired = s.fired = this.M.now; this.fleet.on.round?.(this, s, from, V(hx * Math.cos(up), Math.sin(up), hz * Math.cos(up)), D, V(T.x, 0, T.z)); this.bomb = { x: T.x, z: T.z, t: this.M.now, T: x / (v * Math.cos(up)) };
  }
  /** The Bastion's launchers: one press empties both, left and right in turn, guided at an aircraft in front of the guns,
   *  straight at the cross otherwise. */
  salvo(I, s, on) {
    const M = this.coax; if (!s?.alive) { this.volley = false; return; } if (I.mg && !this.volley && M.ammo === M.mag && M.load <= 0) { this.volley = true; this.lock = this.sight(s.team); }
    if (!this.volley || !M.ready) return; const i = M.mag - M.ammo, side = i % 2 ? 1 : -1, row = i >> 1, T = this.lock?.shown ? this.lock : null, P = this.pod || V(1.3, 0.5, 0); M.shot(); if (!M.ammo) this.volley = false;
    const from = V(side * P.x + (row === 1 ? 0 : 0.09 * (row - 1)), P.y + (row === 1 ? 0.13 : -0.13), P.z - 0.75).applyMatrix4(this.top), d = T ? this.pointing.addScaledVector(V(1, 0, 0).transformDirection(this.top), side * 0.12).add(V(0, 0.18, 0)).normalize() : a.copy(this.aim).sub(from).normalize().clone();
    this.fired = s.fired = this.M.now; this.rock.v += 0.08; on.heavy?.(this, s, from, d, T ? M.D : ARMS.sam_r, this.aim);
  }
  /** The Badger's missiles: up out of the box beside the gun, then down onto what it was locked on, over any wall in between. */
  lance(I, s) {
    const M = this.coax; if (!I.mg) { this.held = false; return; } if (!s?.alive || !M.ready || (this.held && s.human)) return; this.held = true; const side = M.ammo % 2 ? 1 : -1, from = V(side * 0.7, 0.64, -1).applyMatrix4(this.top), d = V(0, 0.75, -1).normalize().transformDirection(this.top), X = this.fleet.missiles; M.shot(); this.rock.v += 0.12; X.launch(this, s, from, d, M.D, X.find(s.team, this.aim, this.pos, M.D, 14, I.mark), this.aim, 0.45);
  }
  /** An enemy aircraft in front of the guns, the closest to where they point. */
  sight(team) { const f = this.pointing; let best = null, bs = 0.5; for (const o of this.fleet.list) { if (!o.K.air || !o.shown || o.side !== 1 - team) continue; a.copy(o.pos).sub(this.muzzle); const l = a.length(); if (l > 650 || l < 15) continue; const k = Math.acos(clamp(a.dot(f) / l, -1, 1)); if (k < bs) { bs = k; best = o; } } return best; }

  // --- damage --------------------------------------------------------------------------------------------------------------------
  /** Which side a hit from direction `d` lands on: 0 front, 1 side, 2 back. */
  facing(d) { const k = -(d.x * -Math.sin(this.yaw) + d.z * -Math.cos(this.yaw)) / (Math.hypot(d.x, d.z) || 1); return k > 0.72 ? 0 : k < -0.62 ? 2 : 1; }
  /** Something hits the hull: a shell or rocket, or a bullet that only leaves a mark on a tank. Returns the damage done. */
  struck(d, D, by) { if (!this.live) return 0; this.hitFace = this.facing(d); if (D.blast) { const n = D.dmg * this.K.face[this.facing(d)] * rand(0.92, 1.08) * (this.K.tank ? 1 : 3); this.rock.v += 0.35 * (Math.random() < 0.5 ? -1 : 1); this.hurt(n, by, { id: D.id }); return n; } if (this.K.tank) return this.peck(d, D, by); const n = D.dmg * (this.K.boat && D.hull ? D.hull : 0.22); this.hurt(n, by, { id: D.id }); return n; }
  /** Bullets on armour: a little gets through, more from behind and more on a light vehicle. They wear it down but never finish it: below a fifth only rockets, shells and bombs count. */
  peck(d, D, by) {
    this.hot = Math.max(this.hot, this.M.now - 5); let n = D.dmg * bite(D) * (this.facing(d) === 2 ? 1.6 : 1) * (this.K.hp < 900 ? 1.4 : 1) * (by?.human ? 1 : 0.4); if (by && this.crew.some((s) => s?.human)) n *= 0.75;
    n = Math.min(n, this.hp - this.K.hp * 0.2); if (n <= 0) return 0; this.hp -= n; return n;
  }
  hurt(n, by, cause) { if (!this.live) return; const face = this.hitFace; this.hitFace = null; if (by && this.crew.some((s) => s?.human)) n *= 0.75; if (by?.human && this.side === 1 - by.team) this.M.did?.(by, 'dent', Math.max(0, Math.min(n, this.hp)) / this.K.hp, cause); this.hp -= n; this.hot = this.M.now; if (by) { this.by = by; this.cause = cause; } this.fleet.on.dent?.(this, n, by); const lost = this.hp > 0 && this.parts.hit(n, face, by); if (lost) { if (by && this.side === 1 - by.team) by.score += 25; this.fleet.on.snapped?.(this, lost, by); } if (this.hp <= 0) this.wreck(by || this.by, cause || this.cause || { id: this.K.id }); }
  wreck(by, cause) {
    if (!this.live) return; this.state = 'wreck'; this.hp = 0; this.t = 0; this.v = 0; this.I.mx = this.I.mz = 0; const men = this.people, foe = by && men.some((s) => s.team !== by.team); if (foe) { this.M.did?.(by, 'wreck', 1, cause); if (this.K.tank || this.K.boat) this.M.did?.(by, this.K.boat ? 'ship' : 'tank'); by.score += this.K.tank ? 300 : 100; by.tanks = (by.tanks || 0) + (this.K.tank ? 1 : 0); }
    this.fleet.on.wreck?.(this, by, cause, foe); for (const s of men) { this.drop(s); s.hp = -100; this.M.kill(s, by, { ...cause, zone: 'blast', crew: this.K.id }); } if (this.lid) this.lid.on = false;
  }
  stock() { this.puffs = 2; if (this.K.tank) { this.mortar?.fill(); this.tossed.fill(); } this.cannon?.fill(); this.coax?.fill(); for (const g of this.arms) g?.fill(); }

  update(dt) {
    if (this.state === 'gone') return; this.t += dt; if (this.state === 'wreck') { this.settle(dt); this.place(); return; }
    this.brain.update(dt); this.drive(dt); this.settle(dt); this.place(); this.lay(dt); this.place(); this.shoot(dt); this.carry();
    const B = this.M.bases[this.side ?? this.home], slow = Math.abs(this.v) < 0.5, base = (!!B && Math.hypot(this.pos.x - B.x, this.pos.z - B.z) < 34) || !!this.M.yard?.(this); this.fixing = false; if (!this.sound) { if (slow && base && this.M.now - (this.gunT ?? -9) > 1.5) this.mend(60 * dt); else if (slow && this.I.fix && this.driver?.alive) { if (this.M.now - (this.gunT ?? -9) > 1.5) { this.mend((this.K.boat ? this.K.hp * 0.034 : this.K.tank ? 42 : 24) * dt); this.fixing = true; } } else if (this.burning && this.M.now - this.hot > 1.2) { this.hp -= (this.K.tank ? 11 : 8) * dt; if (this.hp <= 0) { this.hp = 1; this.hurt(5, this.by, this.cause); } } }
    if (base && slow && (this.store = (this.store || 0) - dt) < 0) { this.store = 4; if ((this.cannon && this.cannon.left < this.cannon.D.carry) || this.arms.some((g) => g && g.left < g.D.carry) || (this.K.tank && (this.puffs < 2 || (this.mortar && this.mortar.left < this.mortar.D.carry)))) { this.stock(); this.fleet.on.stock?.(this); } }
  }
  /** Somebody with tools works on it from outside: support is quicker than a medic. Says whether there was anything to do. */
  hurtFor(s) { return this.live && !this.K.air && !this.sound && ((this.side ?? this.home) === s.team || (this.stray && this.side === null)) && Math.abs(this.v) < 1.2; }
  tend(s, dt) { if (!this.hurtFor(s)) return false; const had = this.hp; this.mend((this.K.tank ? 36 : 22) * (s.cls === 'support' ? 1 : 0.65) * dt); if (s.human) this.M.did?.(s, 'mend', (this.hp - had) / this.K.hp); this.tended = this.M.now; s.wrench = (s.wrench || 0) + dt; if (s.wrench > 3) { s.wrench = 0; s.score += 30; } return true; }
  mend(n) { const back = this.parts.mend(n); if (back) this.fleet.on.whole?.(this, back); this.hp = Math.min(this.K.hp, this.hp + n); if (this.hp >= this.K.hp) this.by = null; }
}
Object.defineProperty(Motor.prototype, 'mid', { get() { return (this._mid ||= V()); } });

/** All the vehicles of both armies: where they stand, who gets in, and when the next one comes. */
/** For testing on this computer only: ?try calls the giants (AC-130, Bismarck) at once and keeps their seats free. */
export const TRY = /^(localhost|127\.)/.test(globalThis.location?.hostname || '') && /[?&]try\b/.test(location.search);
/** One battle tank of each army carries a mortar behind the turret: the last of the big ones in its row. */
const heavy = (K) => K.tank && !K.aa && K.hp >= 700 && K.cannon && ARMS[K.cannon].mode !== 'auto';
const tubed = (K) => ({ ...K, name: `${K.name} with mortar`, mortar: { arm: 'mortar12', at: [0, K.tall + 0.35, K.long * 0.8] } });
export class Fleet {
  constructor(match, map, on = {}, sky = null, more = null) { Object.assign(this, { match, map, on }); match.fleet = this; this.missiles = new Missiles(this); this.list = FLEET.flatMap((row) => { const L = row.filter((k) => KINDS[k]), n = L.findLastIndex((k) => heavy(KINDS[k])); return L.map((k, i) => new (MAKERS[KINDS[k].make] || Motor)(this, i === n ? tubed(KINDS[k]) : KINDS[k], i)); }); this.beat = 0; this.chutes = []; this.pads(); if (sky) this.list.push(...sky(this)); if (more) this.list.push(...more(this)); }
  /** Parking places: flat and free, close to headquarters and to a road. */
  pads() {
    const F = this.map.field; F.broad(this.map); for (const t of [0, 1]) {
      const B = BASES[t], used = [], spots = []; for (let d = 9; d < 58; d += 2) for (let a = 0; a < 6.28; a += 2.4 / d) { const x = B.x + Math.cos(a) * d, z = B.z + Math.sin(a) * d; if (Math.abs(x) > HX - 14) continue; const r = this.map.road(x, z); if (r < 3.4 || r > 22) continue; spots.push({ x, z, s: Math.abs(d - 24) * 0.3 + Math.abs(r - 5) * 0.8 + (x * (t ? 1 : -1) < B.x * (t ? 1 : -1) ? 0 : 6) }); }
      spots.sort((a, b) => a.s - b.s); const harbour = MAP.harbours?.[t] || []; let n = 0; for (const v of this.list.filter((o) => o.home === t)) { if (v.K.boat) { const h = harbour[n++ % Math.max(1, harbour.length)] || [B.x, B.z + 80, 0]; v.pad = { x: h[0], z: h[1], yaw: h[2] }; continue; } const gap = v.K.long + 1.6, p = spots.find((o) => !used.some((u) => Math.hypot(u.x - o.x, u.z - o.z) < gap + u.gap) && this.clearing(o.x, o.z, v.K.long + 0.7)) || { x: B.x + used.length * 8, z: B.z + 12 }; p.gap = gap; used.push(p); const to = this.match.flags[2]; v.pad = { x: p.x, z: p.z, yaw: Math.atan2(-(to.x - p.x), -(to.z - p.z)) }; }
    }
  }
  clearing(x, z, r) { return !this.map.solids.near(x, z, r).some((b) => !b.vehicle && Math.hypot(Math.max(0, Math.abs((x - b.x) * b.c - (z - b.z) * b.s) - b.hw), Math.max(0, Math.abs((x - b.x) * b.s + (z - b.z) * b.c) - b.hd)) < r) && Math.abs(this.map.land.at(x + 2, z) - this.map.land.at(x - 2, z)) + Math.abs(this.map.land.at(x, z + 2) - this.map.land.at(x, z - 2)) < 1; }
  /** Wide roads to every flag and home: worked out once. */
  scout() { const F = this.map.field; for (const g of this.match.flags) { g.wide = {}; for (const k of ['tank', 'jeep']) { const o = F.roomy(g.px ?? g.x, g.pz ?? g.z, F.wide[k]); g.wide[k] = F.flow(o.x, o.z, 65000, F.wide[k]); } } }
  /** An army lost a flag. After so many (`event` of the kind), and behind on points, its battleship comes, once a round and for one army only. Says which ship set sail. */
  lost(t) { const v = this.list.find((o) => o.K.event && o.home === t); if (!v || this.list.some((o) => o.called)) return null; v.losses = (v.losses || 0) + 1; const P = this.match.points; if (v.losses < v.K.event || P[t] >= P[1 - t]) return null; v.called = true; v.arrive(); return v; }
  reset() { this.missiles.clear(); for (const v of this.list) if (v.K.event) { v.called = false; v.losses = 0; } for (const c of this.chutes) { for (const s of c.people) c.drop(s); c.up = false; } for (const v of this.list) { for (const s of v.people) v.drop(s); if (v.state !== 'gone') v.go(); v.arrive(); } if (TRY) for (const v of this.list) if (v.K.event) { v.called = true; v.arrive(); } this.early = this.match.now; }
  get ready() { return this.list.filter((v) => v.live); }
  near(p, r, s) { let best = null, bd = r; for (const v of this.list) { if ((v.K.air && !v.down) || !v.room(s)) continue; const d = v.reach(p) - (v.K.boat ? 1.6 : v.K.heli ? 0.8 : 0); if (d < bd && Math.abs(v.pos.y - p.y) < 2.5) { bd = d; best = v; } } return best; }

  update(dt) {
    this.torps?.update(dt); this.missiles.update(dt); for (const v of this.list) { v.update(dt); if (TRY && v.K.event && v.state === 'gone' && v.t > 99) v.t = 12; if (v.state === 'wreck' && v.t > 34) { v.go(); v.t = v.K.back_in - 34; } else if (v.state === 'gone') { v.t -= dt * (this.match.quick?.(v) || 1) * (this.match.rules?.swift(v) || 1); if (v.t < 0 && !(v.pad && this.list.some((o) => o !== v && o.state !== 'gone' && !o.K.air && Math.hypot(o.pos.x - v.pad.x, o.pos.z - v.pad.z) < 6))) v.arrive(); } } for (const c of this.chutes) c.update(dt);
    if ((this.beat -= dt) < 0) { this.beat = 0.5; this.watch(); }
  }
  /** Twice a second: who sees whom, which vehicles need people, which were left behind. */
  watch() {
    const M = this.match, S = this.map.solids; for (const v of this.list) { if (v.K.pit) continue;
      if (!v.live) continue; if (v.K.rails) { v.watch(); continue; } const T = v.side; if (v.down && v.empty) { v.lone += 0.5; if (v.lone > 75 && !M.all.some((s) => s.human && s.alive && Math.hypot(s.pos.x - v.pos.x, s.pos.z - v.pos.z) < 70)) { v.go(); v.t = 4; } continue; } if (v.K.air) { this.squadron(v, T); continue; } if (v.K.still && this.man(v, T)) continue; if (T !== null) { v.idle = 0; for (const s of M.armies[1 - T]) { if (!s.alive) continue; const d = Math.hypot(s.pos.x - v.pos.x, s.pos.z - v.pos.z); if (d > 70) continue; S.skip = v; S.skip2 = s.ride; const ok = d < 12 || S.clear(s.chest, v.chest, true); S.skip = S.skip2 = null; if (!ok) continue; v.seen[1 - T] = M.now;
        if (s.rockets > 0 && !v.K.still && !s.f && !s.ride && !s.human && d < 44 && d > 6 && Math.random() < 0.09) { s.rockets--; s.fired = M.now; if (v.far) { if (Math.random() < 0.34 + s.skill * 0.3) v.struck(a.copy(v.pos).sub(s.pos), launcherOf(s).arm, s); } else this.on.rocket?.(s, v); } } continue; }
      if (v.stray) { v.watch(); continue; } v.idle += 0.5; if (M.over) continue; const person = M.all.some((s) => s.human && s.alive && Math.hypot(s.pos.x - v.pos.x, s.pos.z - v.pos.z) < 45), mine = M.all.some((s) => s.human && s.team === v.home && !s.ride);
      if (v.parked && v.K.boat && v.idle > 10 + v.i * 4 && v.muster()) continue;
      if (v.parked) { if (v.idle > (v.K.boat && MAP.desert ? 9 + v.i * 2 : v.K.event ? 2 : v.K.tank ? (v.i === 0 ? 5 : mine ? 70 : 18) : v.i === 2 ? 8 : mine ? 60 : 26)) this.enlist(v); } else if (v.idle > KEEP && !person) { v.go(); v.t = 2; } else if (!person && v.idle > 6 && v.health > 0.5) { const s = M.all.find((o) => o.alive && !o.human && !o.ride && !o.f && !o.squad.leader && M.now - (o.got ?? -99) > 20 && v.reach(o.pos) < 7); if (s) v.board(s); }
    }
  }
  /** Who flies next. Never the whole air force at once, and people find a plane when they want one. */
  squadron(v, T) {
    const M = this.match; if (T !== null) { v.idle = 0; if (v.shown && M.armies[1 - T].some((s) => s.alive && Math.hypot(s.pos.x - v.pos.x, s.pos.z - v.pos.z) < 140)) v.seen[1 - T] = M.now; return; } v.idle += 0.5; if (v.K.event) { if (v.up && !v.off && !M.over) this.enlist(v); return; } if (M.over || M.rules?.grounded || M.owned(1 - v.home).length === M.flags.length) return;
    const up = this.list.filter((o) => o.K.air && o.home === v.home && o.shown), foe = this.list.filter((o) => o.K.air && o.home !== v.home && o.shown), job = v.K.job; if (up.length >= 3 || up.some((o) => o.K === v.K)) return; if (v.idle > { fighter: foe.length > up.length ? 6 : 14, attack: 24, bomber: 42 }[job] + v.i * 4) this.enlist(v);
  }
  /** Anti-aircraft guns: the ones at headquarters always have somebody, the others when planes come. */
  man(v, T) {
    const M = this.match, plane = (t) => this.list.some((o) => o.K.air && o.shown && o.side !== t && Math.hypot(o.pos.x - v.pos.x, o.pos.z - v.pos.z) < 230); if (T !== null) { v.idle = 0; const s = v.crew[0]; v.quiet = plane(T) ? 0 : (v.quiet || 0) + 0.5; if (v.home < 0 && !s.human && (v.quiet > 16 || (M.now - s.hot < 1 && s.hp < 40))) { v.out(s); s.got = M.now; } return false; }
    v.idle += 0.5; v.quiet = 0; if (M.over) return true; if (v.home >= 0) { if (v.idle > 7) this.enlist(v); return true; } const s = M.all.find((o) => o.alive && !o.human && !o.ride && !o.squad.leader && M.now - (o.got ?? -99) > 25 && v.reach(o.pos) < (o.f ? 4 : 26) && (o.f || v.far) && plane(o.team)); if (s) v.board(s); return true;
  }
  /** Bots who are waiting to come back take a vehicle from headquarters. */
  enlist(v, n = v.crew.length) { if ((TRY && v.K.event) || this.match.rules?.back({ team: v.home }) === false) return; const M = this.match, wait = M.armies[v.home].filter((s) => s.state === 'dead' && !s.human && !s.steve && !s.squad.leader && (s.t < 9 || v.K.air)).sort((a, b) => a.squad.i - b.squad.i || a.t - b.t); if (wait.length < Math.min(2, n)) return; const i = wait.findIndex((s, k) => wait[k + 1]?.squad === s.squad), men = wait.slice(Math.max(0, i), Math.max(0, i) + (v.K.hands || n)); for (const s of men) { s.cls = M.pickClass(s); s.roll(); M.spawn(s, { kind: 'ride', g: v, name: v.K.name, x: v.pos.x, z: v.pos.z }); } }
}
