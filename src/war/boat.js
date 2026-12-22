import * as THREE from 'three';
import { V, clamp, clamp01, damp, rand, wrap } from '../math.js';
import { Motor, KINDS, MAKERS, Arm } from './motor.js';
import { Crew } from './crew.js';
import { ARMS, charge } from './arms.js';
import { HX, HZ, WATER } from './land.js';
import { MAP } from './maps/index.js';
import { swell, calm, clock } from './waves.js';
import { Guard, locks } from './missile.js';
import { chart } from './sea.js';

// Boats: a torpedo boat, a submarine and a landing boat for each army. They float on the same swell the water shows: four points along
// the hull find the surface, the hull heaves, pitches and rolls towards them on springs, so a small boat bounces and a big one wallows.
// Fast boats lift their bow, lean into a turn and slide out of it; they stop dead on a beach or a rock, and a landing boat runs up onto
// the sand on purpose and drops its ramp. Torpedoes run straight along the surface and sink what they hit.

const a = V(), b = V(), c = V(), q = new THREE.Quaternion(), TUBE = { id: 'torpedo', name: 'Torpedo', dmg: 1500 };

/** The same boat, bigger: the hull and everything that is bolted to it. The people and the small guns stay as they are. */
const grow = (K, s) => ({ ...K, size: K.size.map((n) => n * s), wide: K.wide * s, long: K.long * s, tall: K.tall * s, draft: K.draft * s, ...(K.torps ? { torps: { ...K.torps, from: K.torps.from.map((p) => p.map((n) => n * s)) } } : {}), ...(K.mortar ? { mortar: { ...K.mortar, at: K.mortar.at.map((n) => n * s) } } : {}), ...(K.guards ? { guards: K.guards.map((G) => ({ ...G, at: G.at.map((n) => n * s) })) } : {}), seats: K.seats.map((S) => ({ ...S, at: S.at.clone().multiplyScalar(s), ...(S.mount ? { mount: S.mount.clone().multiplyScalar(s) } : {}), ...(S.reach ? { reach: S.reach * s } : {}) })) });

/** The destroyer: seventy metres of steel. Two 10.5 cm turrets fore and aft, two flak guns amidships, two torpedoes. Slow to answer the
 *  helm, slow to stop: it carries its way like a ship and not like a car. The measures below are for
 *  the pack's destroyer at 0.42 of its size; it sails 1.4 times as big, like the battleship, so men look like men beside it. */
const torpedo = (t) => grow({
  id: `torpedo_${t}`, make: 'boat', boat: true, model: 'destroyer', size: [0.42, 0.42, 0.42], name: 'Destroyer', team: t, tank: false, hp: 2600, wide: 2.6, long: 24, tall: 3.2, road: 15, off: 15, back: 3.5, turn: 0.2, gain: 0.75, weight: 40, face: [0.4, 0.4, 0.4], back_in: 60,
  draft: 1.7, bob: [2.4, 1.7], lift: 0.025, lean: 0.05, yawLag: 0.7, glide: 0.22, torps: { n: 2, load: 14, speed: 30, range: 760, from: [[-1.7, 0.8, -2.5], [1.7, 0.8, 10.9]] }, smoke: ['Smoke_01', 'Smoke_02'],
  mortar: { at: [0, 1.6, 4.5] },
  seats: [
    { name: 'Bridge', role: 'drive', shut: true, at: V(0, 2.67, 0.76) },
    { name: 'Fore turret', role: 'gun', shut: true, at: V(0, 2.77, -18.5), mount: V(0, 3.09, -18.98), arm: 'navy105', bone: ['Turret_A_Yaw', 'Guns_A_Pitch'], tilt: [-0.12, 0.5], reach: 3.4, range: 780 },
    { name: 'Aft turret', role: 'gun', shut: true, at: V(0, 2.67, 17.75), mount: V(0, 2.98, 18.14), arm: 'navy105', bone: ['Turret_Y_Yaw', 'Guns_Y_Pitch'], face: Math.PI, tilt: [-0.12, 0.5], reach: 3.4, range: 780 },
    { name: 'Flak, port', role: 'gun', at: V(-2.1, 2.6, 4), mount: V(-2.1, 3.67, 4), arm: 'flak38', gun: t ? 'Willys_Gun' : 'Kubel_Gun', tilt: [-0.3, 1.3] },
    { name: 'Flak, starboard', role: 'gun', at: V(2.1, 2.6, 4), mount: V(2.1, 3.67, 4), arm: 'flak38', gun: t ? 'Willys_Gun' : 'Kubel_Gun', tilt: [-0.3, 1.3] },
  ],
}, 1.4);
/** The submarine: fifty-six metres, slow, four torpedoes, dives out of sight (C). The 8.8 cm deck gun only works on the surface. */
const submarine = (t) => grow({
  id: `sub_${t}`, make: 'boat', boat: true, model: 'submarine', size: [0.55, 0.55, 0.55], name: 'Submarine', team: t, tank: false, hp: 2000, wide: 2.8, long: 21, tall: 2.3, road: 9, off: 9, back: 2.5, turn: 0.16, gain: 0.5, weight: 45, face: [0.4, 0.4, 0.4], back_in: 70,
  draft: 2, bob: [2, 1.6], lift: 0.01, lean: 0.03, yawLag: 0.55, glide: 0.18, dive: 3.6, under: 6.5, torps: { n: 4, load: 16, speed: 27, range: 800, from: [[-0.55, -0.42, -20.7], [0.55, -0.42, -20.7]] },
  seats: [
    { name: 'Captain', role: 'drive', shut: true, at: V(0, 2.67, 0) },
    { name: 'Deck gun', role: 'gun', shut: true, at: V(0, 1.33, -7.17), mount: V(0, 1.35, -7.52), arm: 'navy88', bone: ['DeckGun_Yaw', 'DeckGun_Pitch'], tilt: [-0.12, 0.6], reach: 2.4, range: 500, dry: true },
  ],
}, 1.3);
/** The landing boat: twenty-three metres of flat-bottomed steel, a machine gun on the bow, room for six who jump out when the ramp
 *  goes down on a beach. */
const lander = (t) => ({
  id: `lander_${t}`, make: 'boat', boat: true, model: 'landing_transport', size: [0.17, 0.27, 0.27], name: 'Landing boat', team: t, tank: false, hp: 1300, wide: 2.5, long: 11.5, tall: 1.9, road: 8, off: 8, back: 2.5, turn: 0.26, gain: 0.9, weight: 18, face: [0.55, 0.55, 0.55], back_in: 40,
  draft: 0.8, bob: [3.2, 1.9], lift: 0.02, lean: 0.04, yawLag: 1, glide: 0.3, beach: true, smoke: ['Funnel_01_Smoke'],
  mortar: { at: [0, 1.1, 2.6] },
  seats: [
    { name: 'Coxswain', role: 'drive', shut: true, at: V(0, 1.62, 8.79) },
    { name: 'Bow gun', role: 'gun', at: V(0, 1.26, -7.94), mount: V(0, 2.33, -7.1), arm: t ? 'browning_50' : 'mg34', gun: t ? 'Willys_Gun' : 'Kubel_Gun', tilt: [-0.45, 0.85] },
    ...[[-1.08, -4.8], [1.08, -4.8], [-1.08, -2.3], [1.08, -2.3], [-1.08, 0.3], [1.08, 0.3]].map(([x, z], i) => ({ name: `Squad ${i + 1}`, role: 'ride', at: V(x, 1.26, z) })),
  ],
});
// Today's fleet (Amber Coast). root: the ship inside gulf.glb. guards: guns that fire by themselves at whatever flies at her. vls: missiles that
// steer themselves. The Sovereign carries everything, the corvette is quick and has the rapid gun, the Typhoon comes up, fires and is gone.
const today = { make: 'boat', boat: true, model: 'gulf', size: [1, 1, 1], tank: false, face: [0.4, 0.4, 0.4] };
const sovereign = (t) => ({
  ...today, id: `sovereign_${t}`, root: 'sovereign', tail: '_sov', name: 'Sovereign', about: 'Flagship', team: t, hp: 5200, wide: 7.2, long: 57, tall: 5, road: 13, off: 13, back: 3, turn: 0.13, gain: 0.5, weight: 120, back_in: 100, stand: 520, view: [130, 640],
  draft: 2.9, bob: [1.6, 1.5], lift: 0.008, lean: 0.03, yawLag: 0.45, glide: 0.14, smoke: ['Smoke_01_sov', 'Smoke_02_sov'], radar: 'Radar',
  vls: { n: 8, load: 26, pilot: true, from: [[-1.5, 6, -26], [1.5, 6, -26], [-1.5, 6, -29], [1.5, 6, -29], [-1.5, 10.6, 27], [1.5, 10.6, 27], [-1.5, 10.6, 31], [1.5, 10.6, 31]] }, mortar: { arm: 'mortar120', at: [0, 6.6, 16], bone: ['Mortar_Yaw', 'Mortar_Pitch'] },
  guards: [{ at: [0, 15.65, -17.2], bone: ['CiwsA_Yaw', 'CiwsA_Pitch'] }, { at: [0, 11.25, 22.5], bone: ['CiwsB_Yaw', 'CiwsB_Pitch'] }],
  seats: [{ name: 'Bridge', role: 'drive', shut: true, at: V(0, 10, -12) }, { name: 'Main gun', role: 'gun', shut: true, at: V(0, 6, -41), mount: V(0, 6.8, -42.6), arm: 'navy127', bone: ['Main_Yaw', 'Main_Pitch'], tilt: [-0.12, 0.6], reach: 8, range: 900 }],
});
const corvette = (t) => ({
  ...today, id: `corvette_${t}`, root: 'corvette', tail: '_cor', name: 'Corvette', about: 'Fast missile ship', team: t, hp: 2700, wide: 5.6, long: 36, tall: 5, road: 19, off: 19, back: 4, turn: 0.23, gain: 1, weight: 55, back_in: 60, stand: 340, view: [110, 600],
  draft: 2.6, bob: [2.2, 1.7], lift: 0.02, lean: 0.05, yawLag: 0.75, glide: 0.22, smoke: ['Smoke_01_cor', 'Smoke_02_cor'],
  vls: { n: 4, load: 22, tilt: 1, from: [[-2.4, 6.4, 27.4], [2.4, 6.4, 27.4], [-2.4, 5.4, 27.4], [2.4, 5.4, 27.4]] }, mortar: { arm: 'mortar120', at: [0, 6.6, 31.6], bone: ['Mortar_Yaw001', 'Mortar_Pitch001'] },
  seats: [{ name: 'Bridge', role: 'drive', shut: true, at: V(0, 10, -6) }, { name: 'Fore gun', role: 'gun', shut: true, at: V(0, 6, -18), mount: V(0, 7.64, -18.7), arm: 'navy76', bone: ['Fore_Yaw', 'Fore_Pitch'], tilt: [-0.2, 0.8], reach: 6, range: 760 },
    { name: 'Aft guns', role: 'gun', shut: true, at: V(0, 8, 21), mount: V(0, 8.7, 21.6), arm: 'twin30', bone: ['AftP_Yaw', 'AftP_Pitch'], twin: ['AftS_Yaw', 'AftS_Pitch'], tilt: [-0.3, 1.35], reach: 3, range: 420, sky: 360 }],
});
const typhoon = (t) => ({
  ...today, id: `typhoon_${t}`, root: 'typhoon', tail: '_typ', name: 'Typhoon', about: 'Doomsday submarine', team: t, hp: 2900, wide: 5, long: 30, tall: 3.4, road: 15, off: 15, back: 4, turn: 0.24, gain: 1.1, view: [110, 620], weight: 70, back_in: 85, stand: 520,
  draft: 3.2, bob: [1.8, 1.6], lift: 0.008, lean: 0.03, yawLag: 0.55, glide: 0.18, dive: 4.2, under: 21, mortar: { arm: 'mirv', at: [0, 2.8, -13.5], label: 'Leviathan (G)' }, torps: { n: 6, load: 12, speed: 40, range: 1000, from: [[-1, -1, -30], [1, -1, -30]] },
  vls: { n: 12, load: 24, from: [[-1.2, 2.6, -9], [1.2, 2.6, -9], [-1.2, 2.6, -13.5], [1.2, 2.6, -13.5], [-1.2, 2.6, -18], [1.2, 2.6, -18]] }, seats: [{ name: 'Captain', role: 'drive', shut: true, at: V(0, 3, -2) }],
});
for (const t of [0, 1]) for (const K of MAP.desert ? [sovereign(t), corvette(t), typhoon(t)] : [torpedo(t), submarine(t), lander(t)]) KINDS[K.id] = K;

/** Torpedoes in the water: straight runs at the surface. */
class Torps {
  constructor(fleet) { this.fleet = fleet; this.list = []; }
  launch(v, from, d) { const T = v.K.torps; this.list.push({ p: from.clone().setY(WATER - 0.2), d: d.clone().setY(0).normalize(), v: T.speed, left: T.range, by: v.driver, team: v.side, boat: v, t: 0, foam: 0 }); this.fleet.on.launch?.(v, from, d); }
  update(dt) {
    const F = this.fleet, L = F.map.land; for (let i = this.list.length - 1; i >= 0; i--) {
      const o = this.list[i], step = o.v * dt; o.t += dt; o.p.addScaledVector(o.d, step); o.left -= step; o.p.y = WATER - 0.2 + swell(o.p.x, o.p.z, clock()) * 0.6; let hit = null, end = o.left < 0 || Math.abs(o.p.x) > HX - 2 || Math.abs(o.p.z) > HZ - 2;
      if (!end && L.keel(o.p.x, o.p.z) > WATER - 0.6) end = true;                     // the shore, a pier or the side of the battleship
      if (!end && o.t > 0.8) for (const v of F.list) { if (!v.K.boat || !v.live || v === o.boat || (v.K.dive && v.depth > 1.8) || v.reach(o.p) > 0.6) continue; hit = v; end = true; break; }
      if (!Number.isFinite(o.p.x + o.p.y + o.p.z)) { console.warn('torpedo lost', o); this.list.splice(i, 1); continue; } F.on.wake?.(o, dt); if (!end) continue; this.list.splice(i, 1); if (hit) hit.hurt(TUBE.dmg * rand(0.85, 1.1), o.by, { id: 'torpedo' }); F.on.torpedo?.(o, hit);
    }
  }
}

// Operation Fjord: the Type XXI, faster under water than on it, and the battleship that comes when an army is losing (Fleet.lost). She lies at
// anchor off the shore: her bots leave her there, but a person in fire control can sail her. Whoever sits in fire control aims all four turrets. `hands`: how many bots man her, `event`: flags lost before she comes.
const xxi = () => ({ ...submarine(0), id: 'xxi_0', model: 'typexxi', size: [0.8, 0.8, 0.8], name: 'Type XXI', about: 'Submarine, fastest under water', hp: 2100, wide: 3, long: 22, tall: 3, road: 9, off: 9, under: 11, draft: 1.3, dive: 5.4, torps: { n: 6, load: 13, speed: 29, range: 820, from: [[-0.7, -0.4, -21.5], [0.7, -0.4, -21.5]] },
  seats: [{ name: 'Captain', role: 'drive', shut: true, at: V(0, 4, 0) }, { name: 'Tower gun', role: 'gun', shut: true, at: V(0, 4.6, -3), mount: V(0, 5.2, -3.6), arm: 'flak38', tilt: [-0.3, 1.2], reach: 1.2, range: 300, dry: true }] });
const bismarck = (t) => grow({
  id: `bismarck_${t}`, make: 'boat', boat: true, model: 'bismarck', size: [1, 1, 1], name: t ? 'Captured Bismarck' : 'Bismarck', about: 'Battleship with four turrets', team: t, tank: false, hp: 16000, wide: 7.3, long: 48, tall: 7, road: 14, off: 14, back: 5, turn: 0.13, gain: 0.8, weight: 900, face: [0.4, 0.4, 0.4], back_in: 1e9, stand: 500, view: [190, 820],
  mortar: { arm: 'mortar600', at: [0, 5.2, 11.5], big: true }, guards: [[-4.6, 6, -2], [4.6, 6, -2], [-4.6, 6, 8], [4.6, 6, 8]].map((at) => ({ at, range: 250, flak: true })),
  draft: 3.2, bob: [1.1, 1.4], lift: 0.002, lean: 0.01, yawLag: 0.3, glide: 0.35, smoke: ['Smoke_01'], anchor: true, event: 5, hands: 3,
  seats: [{ name: 'Fire control', role: 'drive', shut: true, at: V(0, 10, -8) }, ...[-1, 1].map((s) => ({ name: s < 0 ? 'Flak, port' : 'Flak, starboard', role: 'gun', shut: true, at: V(s * 5, 4, 3), mount: V(s * 5.2, 6, 3), arm: 'flak38', tilt: [-0.3, 1.3], reach: 1.5, range: 320 })),
    ...[['A', 2.5, -25.32], ['B', 4, -18.5], ['C', 3.95, 18.88], ['D', 2.55, 25.82]].map(([n, y, z], i) => ({ name: `Turret ${n}`, role: 'gun', shut: true, at: V(0, y, z), mount: V(0, y, z), arm: 'navy380', bone: [`Bismarck_T${i}`], ...(i > 1 ? { face: Math.PI } : {}), tilt: [-0.12, 0.95], lay: 0.8, arc: 2.35, reach: 9, range: 950 })),
    ...[-1, 1].map((s) => ({ name: s < 0 ? '15 cm, port' : '15 cm, starboard', role: 'gun', shut: true, at: V(s * 5, 4, -4), mount: V(s * 5.6, 4.6, -4), arm: 'navy150', face: -s * Math.PI / 2, tilt: [-0.14, 0.95], lay: 1.1, arc: 1.45, reach: 2.5, range: 700 }))],
}, 1.5);
for (const K of [xxi(), bismarck(0), bismarck(1)]) if ((MAP.fleet || []).flat().includes(K.id)) KINDS[K.id] = K;
/** The nearest points of two segments, each a centre, a unit direction and a half-length: [s, t] along each. */
function near2(ax, az, ux, uz, A, bx, bz, vx, vz, B) {
  const rx = ax - bx, rz = az - bz, c = ux * vx + uz * vz, d = ux * rx + uz * rz, e = vx * rx + vz * rz, den = 1 - c * c; let s = den > 1e-6 ? clamp((c * e - d) / den, -A, A) : 0, t = clamp(e + c * s, -B, B); s = clamp(c * t - d, -A, A); return [s, t];
}

export class Boat extends Motor {
  constructor(fleet, K, i) {
    super(fleet, K, i); this.brain = new Helm(this); this.torps = K.torps ? new Arm({ id: 'torpedo', mag: K.torps.n, carry: K.torps.n * 3, load: K.torps.load, rpm: 90 }) : null; this.mortar = K.mortar ? new Arm(ARMS[K.mortar.arm || 'mortar81']) : null; this.vls = K.vls ? new Arm({ ...ARMS.spear, mag: K.vls.n, carry: K.vls.n * 6, load: K.vls.load }) : null; this.guards = K.guards?.map((G) => new Guard(this, G)); this.queue = []; this.still = true; this.depth = 0; this.ramp = 0; this.drift = 0; this.heave = { y: 0, v: 0, p: 0, pv: 0, r: 0, rv: 0 };
    fleet.torps ||= new Torps(fleet); this.r = K.wide; const n = Math.max(4, Math.ceil((K.long * 1.7) / (K.wide * 1.4))); this.discs = [...Array(n)].map((_, i) => (i / (n - 1) - 0.5) * K.long * 1.7);      // circles all along the hull, so no pier slips between them
  }
  /** The bridge sees further than a man: whatever happens within this of somebody's view really happens, shot by shot. */
  get far() { return !this.K.event && this.M.away(this.pos) > 300; }
  get dived() { return this.depth > 1.2; }
  get hidden() { return this.dived; }
  get chest() { return this.mid.set(this.pos.x, this.pos.y + 1.2, this.pos.z); }
  /** The battleship comes in from the side of the map and drops anchor at her place. */
  steam(dt) { const P = this.pad, p = this.pos, fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw), left = (P.x - p.x) * fx + (P.z - p.z) * fz; this.v = damp(this.v, clamp(left * 0.14, 0, this.K.road), 0.6, dt); this.yaw = P.yaw; this.spin = this.drift = 0; p.x += fx * this.v * dt; p.z += fz * this.v * dt; this.vel.set(fx * this.v, 0, fz * this.v); this.slip.set(0, 0, 0); this.went += this.v * dt; const x = p.x, z = p.z; this.hulls(dt); p.x = x; p.z = z; }
  arrive() { if (this.K.event && !this.called) { this.state = 'gone'; for (const b of this.boxes) b.on = false; this.t = 1e9; return; } this.order = null; this.free = false; this.sail(); if (this.K.anchor) { this.pos.x += Math.sin(this.pad.yaw) * 170; this.pos.z += Math.cos(this.pad.yaw) * 170; this.yaw = this.pad.yaw; this.place(); } }
  sail() { this.depth = this.ramp = this.drift = 0; this.I.dive = false; Object.assign(this.heave, { y: 0, v: 0, p: 0, pv: 0, r: 0, rv: 0 }); super.arrive(); this.torps?.fill(); this.vls?.fill(); this.mortar?.fill(); this.queue.length = 0; this.mortarAt = null; }
  stock() { super.stock(); this.torps?.fill(); this.vls?.fill(); if (this.mortar) this.mortar.left = this.mortar.D.carry; }
  /** Over headquarters' range a ship is never restocked by the trucks, so her own harbour does it. */
  get home_() { const P = this.pad; return !!P && Math.hypot(this.pos.x - P.x, this.pos.z - P.z) < 45; }
  /** Bullets do not reach a submarine under water, but the cannon of an aircraft still does, at less than half its strength. */
  struck(d, D, by) { if (this.dived) { if (!D.hull) return 0; D = { ...D, hull: D.hull * 0.45 }; } return super.struck(d, D, by); }
  /** Out onto a pier, a deck or a beach within reach; out at sea you swim, and press E at the hull to climb back. */
  out(s) {
    const F = this.map.field, i = this.crew.indexOf(s); if (i < 0) return; const near = F.open(this.pos.x, this.pos.z, this.K.long + 9);
    if (!near && this.live && !this.M.over && (!s.human || this.dived)) { if (s.human) this.fleet.on.stay?.(s, this); return; } super.out(s);       // a bot stays aboard at sea, you can dive in and swim; not out of a submarine under water
  }
  /** A crew from the soldiers about the harbour, who have nothing better to do than go to sea. Says whether anybody came. */
  muster() {
    const P = this.pad, M = this.M, men = M.armies[this.home].filter((s) => s.alive && !s.human && !s.ride && !s.steve && !s.squad.leader && M.now - (s.got ?? -99) > 15 && Math.hypot(s.pos.x - P.x, s.pos.z - P.z) < 110).slice(0, this.crew.length); if (men.length < Math.min(2, this.crew.length)) return false;
    for (const s of men) this.board(s); return true;
  }
  /** Water under the hull: how much there is below the surface at a point. */
  under(x, z) { return WATER - this.map.land.keel(x, z); }

  drive(dt) {
    if (this.K.anchor) { const man = this.driver?.human && this.driver.alive; if (man && (this.I.gas || this.I.wheel)) this.free = true; if (!this.free) { this.steam(dt); return; } if (!man) { this.I.gas = this.I.wheel = 0; this.I.stop = true; } }      // once somebody weighed the anchor she stays wherever they leave her
    const K = this.K, I = this.I, p = this.pos, on = !!this.driver?.alive, hurt = this.health < 0.3 ? 0.7 : 1, sub = !!K.dive;
    if (sub) { this.depth = damp(this.depth, I.dive && on ? K.dive : 0, 0.45, dt); }
    const top = (sub && this.dived ? K.under : K.road) * hurt, gas = on ? I.gas || 0 : 0; this.helm = damp(this.helm || 0, on ? I.wheel || 0 : 0, 1.4, dt);      // the rudder takes its time to come over
    const want = I.stop ? 0 : gas > 0 ? top * gas : gas < 0 ? -K.back : this.v * 0.97, rate = gas ? K.gain * (1 - 0.5 * clamp01(Math.abs(this.v) / top)) : I.stop ? K.gain * 1.4 : K.glide || 0.6;
    this.v += clamp(want - this.v, -rate * dt, rate * dt);
    // A rudder needs water running past it. Fast, a boat answers less sharply; it also slides sideways out of a hard turn.
    const q = Math.abs(this.v), bite = clamp01(q / (K.road * 0.3)) * (1 - 0.35 * clamp01(q / K.road)) + 0.08 + 0.3 * Math.abs(gas), turn = this.helm * K.turn * bite * Math.sign(this.v || 1);
    const oyaw = this.yaw; this.spin = damp(this.spin, turn, K.yawLag || 2.2, dt); this.yaw = wrap(this.yaw + this.spin * dt); this.drift = damp(this.drift, -this.spin * q * 0.55, 1.6, dt);
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = -fz, rz = fx, ox = p.x, oz = p.z;
    p.x += (fx * this.v + rx * this.drift + this.slip.x) * dt; p.z += (fz * this.v + rz * this.drift + this.slip.z) * dt; this.slip.multiplyScalar(Math.exp(-1.2 * dt));
    // The shore: the bow touches bottom. A landing boat slides up the sand and stays; anything else bounces off, hurt if it was fast.
    const bx = p.x + fx * K.long * 0.85, bz = p.z + fz * K.long * 0.85, sx = p.x - fx * K.long * 0.85, sz = p.z - fz * K.long * 0.85, keel = K.draft + (sub ? this.depth : 0), bow = this.under(bx, bz), stern = this.under(sx, sz); this.beached = false;
    if (bow < keel && this.v > 0 || stern < keel && this.v < 0 || this.under(p.x, p.z) < keel * 0.7) {
      const deck = this.map.land.at(bx, bz) > WATER + 0.25 && this.map.land.ground(bx, bz) < WATER - 1;            // a pier or the battleship's side, not sand
      if (K.beach && !deck && this.v > 0 && this.under(p.x, p.z) > 0.05) { this.beached = true; this.v *= Math.exp(-3.5 * dt); if (bow < 0.1) { p.x = ox; p.z = oz; this.v = 0; } }
      else { p.x = ox; p.z = oz; if (q > 2) { this.yaw = oyaw; this.spin *= 0.3; } const e = this.v >= 0 ? 1 : -1, lx = p.x + e * fx * K.long * 0.8 - fz * K.wide * 2, lz = p.z + e * fz * K.long * 0.8 + fx * K.wide * 2, gx = p.x + e * fx * K.long * 0.8 + fz * K.wide * 2, gz = p.z + e * fz * K.long * 0.8 - fx * K.wide * 2, k = Math.sign(this.under(gx, gz) - this.under(lx, lz)); p.x += fz * k * 1.8 * dt; p.z -= fx * k * 1.8 * dt; if (q > 6 && !this.knocked) { this.knocked = true; this.hurt((q - 5) * 22, null, { id: K.id }); this.fleet.on.knock?.(this, q); this.heave.pv += 0.6 * Math.sign(this.v); } this.v *= -0.25; this.drift *= 0.3; }
    } else this.knocked = false;
    this.vel.set(fx * this.v + rx * this.drift + this.slip.x, 0, fz * this.v + rz * this.drift + this.slip.z); this.went += q * dt;
    this.hulls(dt); this.bump(dt); const rim = K.anchor ? 40 : 8; p.x = clamp(p.x, rim - HX, HX - rim); p.z = clamp(p.z, rim - HZ, HZ - rim);
    if (K.beach) this.ramp = damp(this.ramp, this.beached && q < 1.5 ? 1 : 0, 2.2, dt);
    if (this.torps) { this.torps.update(dt); if (I.fire && on && this.torps.ready && !(sub && this.depth > K.dive + 0.5)) this.launch(); }
  }
  /** Hull against hull: each boat is a long capsule. Two that touch are pushed apart by weight, the way into the other is taken off,
   *  and a ram at speed hurts both. Never more than a nudge a frame, so two ships cannot lock together. */
  hulls(dt) {
    const K = this.K, p = this.pos, fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), L = K.long * 0.85 - K.wide;
    for (const o of this.fleet.list) {
      if (o === this || !o.K.boat || o.state === 'gone' || Math.abs(o.pos.x - p.x) > K.long + o.K.long || Math.abs(o.pos.z - p.z) > K.long + o.K.long) continue;
      const gx = -Math.sin(o.yaw), gz = -Math.cos(o.yaw), M = o.K.long * 0.85 - o.K.wide, [s, t] = near2(p.x, p.z, fx, fz, L, o.pos.x, o.pos.z, gx, gz, M);
      const ax = p.x + fx * s, az = p.z + fz * s, bx = o.pos.x + gx * t, bz = o.pos.z + gz * t, R = K.wide + o.K.wide; let nx = ax - bx, nz = az - bz; const d = Math.hypot(nx, nz); if (d >= R) continue;
      if (d > 1e-3) { nx /= d; nz /= d; } else { nx = -fz; nz = fx; } const me = this.driver?.human && !o.driver?.human && o.side !== 1 - this.side, deep = Math.min(R - d, 1.5), share = me ? 0.12 : o.driver?.human && !this.driver?.human && this.side !== 1 - o.side ? 0.88 : o.live ? o.K.weight / (o.K.weight + K.weight) : 0.2;
      p.x += nx * deep * share; p.z += nz * deep * share; o.pos.x -= nx * deep * (1 - share); o.pos.z -= nz * deep * (1 - share);
      const into = -((fx * this.v - gx * o.v) * nx + (fz * this.v - gz * o.v) * nz); if (into > 0) { const f = Math.abs(fx * nx + fz * nz); this.v -= Math.sign(this.v) * Math.min(Math.abs(this.v), into * f * share); this.spin += (fx * nz - fz * nx) * into * 0.004; }
      if (into > 5 && !this.rammed) { this.rammed = 1.5; const n = (into - 4) * 18 * K.weight / 30; o.hurt(n * (1 - share) * 2, this.driver, { id: 'ram' }); this.hurt(n * share, o.driver, { id: 'ram' }); this.fleet.on.knock?.(this, into); }
    }
    if (this.rammed > 0) this.rammed -= dt;
  }
  /** One torpedo out of the next tube, along the hull. */
  launch() {
    const T = this.K.torps, k = this.torps.mag - this.torps.ammo, f = T.from[k % T.from.length]; this.torps.shot(); const from = a.set(...f).applyMatrix4(this.hull).clone(), d = b.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).clone();
    this.fired = this.driver.fired = this.M.now; this.fleet.torps.launch(this, from, d); this.heave.pv -= 0.04;
  }

  /** Afloat: the surface under the bow, stern and both sides pulls the hull on springs. A sinking boat fills and goes down by the stern. */
  settle(dt) {
    const K = this.K, p = this.pos, H = this.heave, t = clock(), S = Math.sin(this.yaw), C = Math.cos(this.yaw), L = K.long * 0.7, W = K.wide * 0.9, g = calm(this.map.land.ground(p.x, p.z), WATER);
    const at = (x, z) => WATER + swell(p.x + x * C + z * S, p.z - x * S + z * C, t) * g, f = at(0, -L), r = at(0, L), l = at(-W, 0), s = at(W, 0), sink = this.state === 'wreck' ? Math.min(K.tall * 2.4 + 2, this.t * 0.22) : 0;
    const q = Math.abs(this.v), plane = clamp01(q / K.road), y = (f + r + l + s) / 4 - (K.dive ? this.depth : 0) - sink + plane * K.lift * 2.2;
    const pitch = (K.dive && this.dived ? 0 : Math.atan2(f - r, 2 * L) * 0.85) + plane * plane * K.lift + (sink ? -Math.min(0.35, sink * 0.06) : 0), roll = (K.dive && this.dived ? 0 : Math.atan2(s - l, 2 * W) * 0.7) + clamp(this.spin * q * K.lean * 0.12, -0.32, 0.32) + (sink ? Math.min(0.5, sink * 0.08) : 0);
    if (dt >= 1) { p.y = y; this.pitch = pitch; this.roll = roll; H.v = H.pv = H.rv = 0; } else {
      const [k, d] = K.bob; H.v += ((y - p.y) * k - H.v * d) * dt; p.y += H.v * dt; H.pv += ((pitch - this.pitch) * k * 1.4 - H.pv * d * 1.2) * dt; this.pitch += H.pv * dt; H.rv += ((roll - this.roll) * k - H.rv * d) * dt; this.roll += H.rv * dt;
    }
    this.rock.update(dt); this.sway.update(dt); this.slide.update(dt);
  }
  update(dt) {
    super.update(dt); if (!this.live) return; const P = this.pad; if (P && !this.K.event && this.hp < this.K.hp && Math.abs(this.v) < 1 && this.home_) this.mend(Math.max(40, this.K.hp * 0.03) * dt); if (this.home_ && this.vls && Math.abs(this.v) < 2 && (this.dock = (this.dock || 0) - dt) < 0) { this.dock = 8; if (this.vls.left < this.vls.D.carry) this.stock(); }
    if (this.guards) for (const G of this.guards) G.update(dt); if (this.vls) { this.vls.update(dt); const s = this.driver; if (!this.I.missile) this.held = false; else if (s?.alive && this.vls.ready && !(s.human && this.held)) { this.held = true; this.spear(s, this.I.mark); } }
  }
  /** The belt of the battleship: a torpedo does less than half of what it does to anything else. */
  hurt(n, by, cause) { if (this.K.anchor && cause?.id === 'torpedo') { n *= 0.42; if (this.live && this.M.now > (this.told_ || 0)) { this.told_ = this.M.now + 9; this.fleet.on.holed?.(this, by); } } super.hurt(n, by, cause); }
  /** The deck gun of a submarine is under water when it dives. */
  shoot(dt) {
    const D0 = this.driver, O = this.K.event && !D0?.human && D0?.alive && this.order; if (O) { O.t += dt; this.aim.set(O.x, O.y, O.z); this.I.guns = O.t > 2 && O.t < 14; if (O.t > 17) this.order = null; }      // her bots give all turrets one target, wait until they point there, then fire
    const cap = (D0?.human || O) && D0.alive && Number.isFinite(this.aim.x + this.aim.y + this.aim.z) ? this.K.seats.map((S, i) => i > 0 && S.role === 'gun' && !(this.crew[i]?.human && this.crew[i] !== D0) && (ARMS[S.arm]?.heavy || !this.crew[i]) ? this.crew[i] || null : undefined) : [], lent = [];
    // A human captain commands the main battery: every heavy gun, and any empty one, trains on the pointer and fires on the left button.
    cap.forEach((g, i) => { if (g === undefined) return; const m = this.mounts[i]; m.at.copy(this.aim); m.fire = !!this.I.guns; lent.push([i, g]); this.crew[i] = D0; });
    if (this.K.dive && this.depth > 0.6) for (const m of this.mounts) m.fire = false; const was = this.mounts.map((m) => m.kick || 0); super.shoot(dt); for (const [i, g] of lent) this.crew[i] = g;
    // A turret firing heels the whole ship away from the guns, a little, and the water round her shivers.
    this.mounts.forEach((m, i) => { if ((m.kick || 0) > was[i] + 0.3 && this.arms[i]?.D.heavy) { const h = c.copy(m.d).applyQuaternion(q.copy(this.q).invert()), k = Math.min(1, 90 / this.K.weight); this.heave.rv -= h.x * 0.09 * k; this.heave.pv += h.z * 0.03 * k; this.heave.v -= 0.12 * k; } });
    // The mortar on the after deck fires only while the ship lies still: a rolling, moving deck throws the bomb anywhere.
    const R = this.mortar; if (R?.D.smart) { R.update(dt); const T = this.mortarAt; this.still = true; if (T && !D0?.alive) this.mortarAt = null; else if (T && R.ready && !this.queue.length) { this.mortarAt = null; this.smart(D0, R, T); } if (this.queue.length) { const w = this.queue[0]; if (!D0?.alive) this.queue.length = 0; else if ((w.t -= dt) <= 0 && R.ammo > 0) { this.queue.shift(); this.throw(D0, R, w); } else if (R.ammo <= 0) this.queue.length = 0; } }
    else if (R) { R.update(dt); this.still = Math.abs(this.v) < 0.8; const T = this.mortarAt; if (T && (!D0?.alive || !this.still)) this.mortarAt = null; else if (T && R.ready) { this.mortarAt = null; this.lob(D0, R, T); } }
  }
  /** The modern mortar: it fires under way, and its shells think. 1: one shell that steers itself onto a vehicle near the spot. 2: every shell
   *  loaded, in a line across the spot. 3: one that bursts above the ground, for people in the open. */
  smart(s, R, T) {
    const X = this.fleet.missiles, p = V(T.x, 0, T.z); if (R.D.heads) {      // the Leviathan: as many warheads on enemy vehicles as there are near the spot, the rest all round it
      const D = R.D, foes = this.fleet.list.filter((o) => locks(o, s.team, this.pos) && !o.K.air && o.reach(p) < D.spreadOut).sort((u, v) => u.reach(p) - v.reach(p)), from = V(...this.K.mortar.at).applyMatrix4(this.hull); from.y = Math.max(from.y, WATER + 0.5); R.shot(); this.fired = s.fired = this.M.now; this.heave.v -= 0.5; this.heave.pv += 0.05; let T0 = 0;
      for (let i = 0; i < D.heads; i++) { const o = foes[i % Math.max(1, foes.length)], an = (i / (D.heads - 1)) * 6.283 + 0.4, r = i ? D.spreadOut * (i % 2 ? 0.75 : 0.45) : 0, mine = o && i < foes.length * 2 ? o : null, w = mine ? { x: mine.pos.x, z: mine.pos.z } : { x: p.x + Math.cos(an) * r, z: p.z + Math.sin(an) * r }, q = X.shell(this, s, from, w, D, 1, mine); q.core = p.clone(); q.lead = !i; q.T += i * 0.11; T0 = Math.max(T0, q.T); }
      this.bomb = { x: p.x, z: p.z, t: this.M.now, T: T0 }; return;
    } if (T.mode === 2) { const n = R.ammo, dx = T.x - this.pos.x, dz = T.z - this.pos.z, l = Math.hypot(dx, dz) || 1; for (let i = 0; i < n; i++) { const k = (i - (n - 1) / 2) * 11; this.queue.push({ x: T.x - (dz / l) * k + rand(-2, 2), z: T.z + (dx / l) * k + rand(-2, 2), mode: 2, t: i ? 0.32 : 0 }); } return; }
    this.throw(s, R, { x: T.x, z: T.z, mode: T.mode || 1, mark: T.mode === 3 ? null : X.find(s.team, p, this.pos, R.D, 24, T.mark) });
  }
  throw(s, R, w) { const from = V(...this.K.mortar.at).applyMatrix4(this.hull), dx = w.x - from.x, dz = w.z - from.z; R.shot(); this.fired = s.fired = this.M.now; this.tube_ = { yaw: wrap(Math.atan2(-dx, -dz) - this.yaw), pitch: 1.1 }; const o = this.fleet.missiles.shell(this, s, from, w, R.D, w.mode, w.mark?.K.air ? null : w.mark); this.bomb = { x: w.x, z: w.z, t: this.M.now, T: o.T }; this.heave.v -= 0.15; }
  /** One guided missile out of the next tube: straight up from a cell, aslant out of a box. */
  spear(s, mark, pilot = false) {
    const S = this.K.vls, f = S.from[(this.vls.mag - this.vls.ammo) % S.from.length], side = Math.sign(f[0]) || 1, from = V(...f).applyMatrix4(this.hull), d = V(S.tilt ? side * 0.8 : 0, 1, S.tilt ? -0.3 : 0).normalize().transformDirection(this.hull); if (from.y < WATER) from.y = WATER + 0.5; this.vls.shot(); if (mark && !locks(mark, s.team, this.pos)) mark = null; this.heave.v -= 0.08; return this.fleet.missiles.launch(this, s, from, d, pilot ? ARMS.cruise : this.vls.D, mark, this.aim, pilot ? 0.7 : S.tilt ? 0.6 : 0.95, pilot);
  }
  /** One bomb, high: just enough powder for the distance, and the steep one of the two arcs that land on the pointer. */
  lob(s, R, T) {
    const D = R.D, from = a.set(...this.K.mortar.at).applyMatrix4(this.hull).clone(), g = 9.8; let hx = T.x - from.x, hz = T.z - from.z; const l = Math.hypot(hx, hz) || 1; hx /= l; hz /= l;
    const x = clamp(l, ...D.range), v = charge(x), y = Math.max(WATER, this.map.land.at(T.x, T.z)) - from.y, disc = v ** 4 - g * (g * x * x + 2 * y * v * v), up = disc > 0 ? Math.atan((v * v + Math.sqrt(disc)) / (g * x)) : Math.PI / 4;
    R.shot(); this.tube_ = { yaw: wrap(Math.atan2(-hx, -hz) - this.yaw), pitch: up }; this.fired = s.fired = this.M.now; this.fleet.on.round?.(this, s, from, V(hx * Math.cos(up), Math.sin(up), hz * Math.cos(up)), D, V(T.x, 0, T.z)); this.bomb = { x: T.x, z: T.z, t: this.M.now, T: x / (v * Math.cos(up)) };
  }
}
MAKERS.boat = Boat;

/** The crew of a boat. The man at the wheel steers round the land by feeling ahead; the rest are gunners like in any vehicle. A landing
 *  boat makes for the beach below a flag and puts its squad ashore; a torpedo boat or a submarine hunts the enemy's boats. */
const flat = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);
export class Helm extends Crew {
  start() { super.start(); this.path = this.end = this.prey = this.fish = this.lay_ = this.aim_ = null; this.run = this.patch = false; this.next_ = 0; this.more = 0; this.morT = this.mslT = undefined; }
  get kind() { return 'boat'; }
  plan(d) {
    const m = this.m, M = m.M, K = m.K, T = d.team, now = this.now; this.age += 0.7; this.look(d); const shores = M.flags.filter((f) => f.shore);
    if (K.beach) { if (!this.goal || this.age > 90 || (this.goal.owner === T && !this.goal.near[1 - T])) { let best = null, bs = -1e9; for (const f of shores) { const s = (f.owner !== T ? 2 : f.near[1 - T] ? 1.5 : -2) - Math.hypot(f.shore[0] - m.pos.x, f.shore[1] - m.pos.z) / 260 + rand(0.8); if (s > bs) { bs = s; best = f; } } this.goal = best; this.age = 0; } return; }
    // The nearest enemy ship, rather one that is already hurt, and not the one everybody else is after.
    let foe = null, bs = 800; for (const v of m.fleet.list) { if (!v.K.boat || !v.live || v.side !== 1 - T || v.hidden) continue; const l = flat(v.pos, m.pos), s = l - (1 - v.health) * 160 - (v === this.prey ? 60 : 0) + m.fleet.list.filter((o) => o !== m && o.K.boat && o.side === T && o.brain.prey === v).length * 90; if (l < 800 && s < bs) { bs = s; foe = v; } } this.prey = foe;
    if (!this.goal || this.age > 45) { let best = null, gs = -1e9; for (const f of shores) { const s = (f.owner !== T ? 1.4 : 0) + (f.near[1 - T] ? 1.2 : 0) - flat({ x: f.shore[0], z: f.shore[1] }, m.pos) / 420 + rand(1); if (s > gs) { gs = s; best = f; } } this.goal = best; this.age = 0; }
    // Badly hurt: home to the yard. Hurt and alone: stop where she is and mend the holes. Back out once she is whole.
    const alone = now - m.hot > 9 && (!foe || flat(foe.pos, m.pos) > 330); if (m.health < 0.32) this.run = true; else if (m.health > 0.9) this.run = false; if (m.health > 0.93 || !alone) this.patch = false; else if (alone && m.health < (this.run ? 0.9 : 0.7)) this.patch = true;
    // What is coming at her through the water, and how long until it is here.
    this.fish = null; for (const o of m.fleet.torps?.list || []) { if (o.team === T) continue; const dx = m.pos.x - o.p.x, dz = m.pos.z - o.p.z, k = dx * o.d.x + dz * o.d.z; if (k > 0 && k < 190 && Math.abs(dx * o.d.z - dz * o.d.x) < K.long + 14) { this.fish = o; break; } }
    this.course(this.where(T), K);
  }
  /** Where she wants to be: beside her prey at the distance her weapons like, or off the beach that is fought over. */
  where(T) {
    const m = this.m, K = m.K, p = m.pos, f = this.prey, P = m.pad; if (this.run && P) return { x: P.x, z: P.z };
    if (f) { const want = K.stand || (K.dive ? 190 : 170), l = flat(f.pos, p) || 1, ux = (p.x - f.pos.x) / l, uz = (p.z - f.pos.z) / l, k = (this.hand ||= m.i % 2 ? 1 : -1), a0 = l > want * 1.5 ? 0.15 : 0.55, c = Math.cos(a0 * k), s = Math.sin(a0 * k); return { x: clamp(f.pos.x + (ux * c - uz * s) * want, 50 - HX, HX - 50), z: clamp(f.pos.z + (uz * c + ux * s) * want, 50 - HZ, HZ - 50) }; }
    const g = this.goal; if (!g) return { x: p.x, z: p.z }; const r = 60 + (m.i % 3) * 45, w = this.now * (5 / r) * (m.i % 2 ? 1 : -1) + m.i * 2.1; return { x: g.shore[0] + Math.cos(w) * r * 1.5, z: g.shore[1] + (MAP.offing ? MAP.offing - (K.stand || 0) * 0.15 : 85) + Math.sin(w) * r * 0.4 };
  }
  /** A course on the chart, worked out anew every few seconds or when the target has moved. */
  course(to, K) { const now = this.now, m = this.m; if (this.path && now < this.next_ && Math.hypot(to.x - this.end.x, to.z - this.end.z) < 45) return; this.next_ = now + rand(4, 7); this.end = to; const C = chart(m.map); this.keel_ = K.draft + (K.dive ? K.dive * 0.6 : 0) + 0.4; this.path = C.route(m.pos, to, this.keel_, K.wide) || C.route(m.pos, to, K.draft + 0.3, K.wide * 0.6); this.leg = 0; }
  /** The furthest point of the course she can steer for in a straight line. */
  ahead() { const m = this.m, L = this.path, C = chart(m.map), q = C.for(this.keel_, m.K.wide); if (!L?.length) return this.end; let i = Math.min(this.leg, L.length - 1); while (i + 1 < L.length && (flat(L[i], m.pos) < m.K.long * 0.8 || (flat(L[i + 1], m.pos) < 200 && C.clear(q, m.pos, L[i + 1])))) i++; this.leg = i; return L[i]; }

  // --- what she fires ----------------------------------------------------------------------------------------------------------------
  /** Guided missiles at ships first, then tanks and aircraft, two at a time at anything with automatic guns. */
  missiles(d, dt) {
    const m = this.m, I = m.I, A = m.vls; I.missile = false; if (!A || (this.mslT = (this.mslT ?? rand(6, 14)) - dt) > 0) return; if (!A.ready) { this.mslT = 0.6; return; } if (this.more > 0 && this.aim_ && locks(this.aim_, d.team, m.pos)) { this.more--; this.mslT = this.more ? 0.9 : rand(7, 15) * (1.6 - d.skill * 0.6); I.mark = this.aim_; I.missile = true; return; }
    let best = null, bs = 0.6; for (const o of m.fleet.list) { if (o === m || o.K.still || !locks(o, d.team, m.pos)) continue; const l = flat(o.pos, m.pos); if (l < 60 || l > 880) continue; const man = o.people.some((s) => s.human), coming = m.fleet.missiles.list.filter((q) => q.mark === o && q.team === d.team).length, s = (o.K.boat ? 3 : o.K.air ? 1.1 : o.K.tank ? 1.7 : 0.7) + (o === this.prey ? 1 : 0) - l / 420 - coming * 1.1 - (man ? (this.now - (this.hu ?? -99) < 22 ? 9 : 0.4) : 0) + rand(0.9); if (s > bs) { bs = s; best = o; } }
    if (!best) { this.mslT = rand(2, 5); return; } if (best.people.some((s) => s.human)) this.hu = this.now; this.aim_ = best; this.more = best.guards ? 3 : best.K.boat ? 2 : 1; this.mslT = 0.05;
  }
  /** The mortar, at a crowd round a flag, a ship that lies still, or a tank that has stopped. An old one needs the ship to stop first. */
  bombs(d, dt) {
    const m = this.m, I = m.I, M = m.M, R = m.mortar, T = d.team; if (!R) return; const smart = R.D.smart; if (this.lay_) { const w = this.lay_; if (!smart) { I.gas = 0; I.stop = true; } w.t -= dt; if (w.t < 0 || this.now - m.hot < 1.2 && !smart) { this.lay_ = null; return; } if ((smart || Math.abs(m.v) < 0.8) && R.ready) { this.lay_ = null; if (smart) m.mortarAt = { x: w.x, z: w.z, mode: w.mode, mark: w.mark }; else { const from = V(...m.K.mortar.at).applyMatrix4(m.hull); R.shot(); m.fired = d.fired = this.now; m.fleet.missiles.shell(m, d, from, w, R.D, 2); } this.morT = rand(14, 26) * (1.5 - d.skill * 0.5); } return; }
    if ((this.morT = (this.morT ?? rand(10, 22)) - dt) > 0) return; this.morT = rand(3, 6); if (!R.ready || (!smart && (m.hidden || (this.prey && flat(this.prey.pos, m.pos) < 230)))) return; const near = (q, r) => M.armies[T].some((s) => s.alive && Math.hypot(s.pos.x - q.x, s.pos.z - q.z) < r), far = (q) => { const l = flat(q, m.pos); return l > R.D.range[0] + 20 && l < R.D.range[1] * 0.92; }, err = (l) => l * (0.012 + 0.03 * (1 - d.skill)); let best = null, bs = 1.1;
    for (const f of M.flags) { const n = f.near[1 - T]; if (n < 2 || !far(f)) continue; const men = M.armies[1 - T].filter((s) => s.alive && !s.hidden && !s.ride && Math.hypot(s.pos.x - f.x, s.pos.z - f.z) < 26); if (!men.length) continue; const q = men[(Math.random() * men.length) | 0].pos, s = n * 0.6 + rand(0.8); if (s > bs && !near(q, R.D.heads ? 78 : smart ? 24 : 32)) { bs = s; best = { x: q.x, z: q.z, mode: n > 3 && Math.random() < 0.45 ? 2 : 3 }; } }
    for (const o of m.fleet.list) { if (!locks(o, T, m.pos) || o.K.air || o.K.still || !far(o.pos)) continue; const s = (o.K.boat ? 2.2 : o.K.tank ? 1.6 : 0.4) - Math.abs(o.v) * (smart ? 0.05 : 0.5) + rand(0.8); if (s > bs && !near(o.pos, R.D.heads ? 78 : 22)) { bs = s; best = { x: o.pos.x, z: o.pos.z, mode: o.K.boat && Math.random() < 0.4 ? 2 : 1, mark: o }; } }
    if (best) { const k = err(flat(best, m.pos)); best.x += rand(-k, k); best.z += rand(-k, k); best.t = smart ? 2 : 14; this.lay_ = best; }
  }
  /** Turrets look for boats first, then people on the shore within reach. */
  look(d) { const m = this.m; this.foe = null; for (const v of m.fleet.list) { if (v === m || !v.live || v.side !== 1 - d.team || v.hidden) continue; if (Math.hypot(v.pos.x - m.pos.x, v.pos.z - m.pos.z) < 240) { this.foe = v; return; } } }
  /** Which way is water: straight at the target if that is clear, otherwise the nearest heading that is. */
  steer(to, keel, near) {
    const m = this.m, p = m.pos, want = Math.atan2(-(to.x - p.x), -(to.z - p.z)), far = Math.max(20, Math.abs(m.v) * 3.4) + m.K.long, w = m.K.wide + 1.2;
    // Clear water every few metres along the way, under both sides of the hull: a narrow pier must not slip between two looks.
    const ok = (yaw) => { const fx = -Math.sin(yaw), fz = -Math.cos(yaw); for (let l = m.K.long * 0.4; l <= far; l += 3) for (const s of [-w, 0, w]) { const x = p.x + fx * l - fz * s, z = p.z + fz * l + fx * s; if (Math.abs(x) > HX - 20 || Math.abs(z) > HZ - 20 || m.under(x, z) < keel) return false; } return true; };
    for (const k of [0, 0.3, -0.3, 0.6, -0.6, 0.95, -0.95, 1.35, -1.35, 1.9, -1.9, 2.6, -2.6]) { const y = want + k * (this.side || 1); if (near || ok(y)) { if (k) this.side = Math.sign(k) * (this.side || 1); return y; } } return want + Math.PI;
  }
  /** No friend between her and where the torpedo goes. */
  lane(q) { const m = this.m, p = m.pos, dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz) || 1; return !m.fleet.list.some((o) => { if (o === m || !o.K.boat || !o.live || o.side !== m.side) return false; const x = o.pos.x - p.x, z = o.pos.z - p.z, k = (x * dx + z * dz) / l; return k > 0 && k < l + 60 && Math.abs(x * dz - z * dx) / l < o.K.long * 0.9 + 4; }); }
  /** Fire control of the battleship: where most enemies are and no friends, or an enemy ship or tank. */
  target(d) {
    const m = this.m, M = m.M, T = d.team, near = (q) => M.armies[T].some((s) => s.alive && Math.hypot(s.pos.x - q.x, s.pos.z - q.z) < 26); let best = null, bs = 0.5; const say = (q, s) => { if (s > bs && flat(q, m.pos) < 900 && !near(q)) { bs = s; best = q; } };
    for (const f of M.flags) say(f, (f.near[1 - T] - f.near[T]) * 0.5 + (f.owner === 1 - T ? 0.4 : 0) + rand(0.7)); for (const v of m.fleet.list) if (v.live && !v.K.air && v.side === 1 - T && !v.hidden) say(v.pos, (v.K.boat ? 1.8 : v.K.tank ? 1.2 : 0.3) + rand(0.9));
    if (best) { const x = best.x + rand(-9, 9), z = best.z + rand(-9, 9); m.order = { x, z, y: Math.max(WATER, m.map.land.at(x, z)), t: 0 }; }
  }
  drive(d, dt) {
    const m = this.m, K = m.K, I = m.I, M = m.M, p = m.pos; if (K.anchor) { I.gas = I.wheel = 0; if (!M.over && !m.order && Math.abs(m.v) < 3 && (this.think -= dt) < 0) { this.think = rand(1, 3); this.target(d); } return; }
    if ((this.think -= dt) < 0) { this.think = rand(0.5, 0.9); this.plan(d); }
    I.hand = true; I.gas = 0; I.wheel = 0; I.fire = I.stop = I.fix = I.missile = false; if (M.over) return; let to = null, gas = 1, near = false;
    if (K.beach) {
      const g = this.goal; if (!g) return; to = { x: g.shore[0], z: g.shore[1] }; const l = Math.hypot(to.x - p.x, to.z - p.z); near = l < 70; gas = l < 30 ? 0.55 : 1;
      if (m.ramp > 0.8 || (l < 14 && Math.abs(m.v) < 0.6)) { this.ashore = (this.ashore || 0) + dt; I.gas = 0.15; if (this.ashore > 0.6) for (const s of m.people) if (!s.human && s !== d) m.out(s); if (this.ashore > 3 && m.people.every((s) => s === d || s.human)) m.out(d); return; } this.ashore = 0;
    } else {
      to = this.end ? this.ahead() : { x: p.x, z: p.z }; const f = this.prey, l = f ? flat(f.pos, p) : 999, fin = this.end ? flat(this.end, p) : 0; near = false; gas = this.run ? 1 : f ? (l < (K.stand || 170) * 0.7 ? 0.7 : 1) : 0.6;
      // Torpedoes run straight: when the prey is in reach and nothing else is urgent she points her bow where it will be.
      if (f && m.torps && !this.run && !this.patch) { const T = K.torps, t = l / T.speed, q = { x: f.pos.x + f.vel.x * t, z: f.pos.z + f.vel.z * t }, way = Math.atan2(-(q.x - p.x), -(q.z - p.z)), off = Math.abs(wrap(way - m.yaw)), hit = Math.atan2(f.K.long * 0.7, l); if (m.torps.ready && l < T.range * 0.6 && l > 35) { if (l < T.range * 0.45 && (off < 1.1 || m.torps.ammo > 1)) to = q; if (off < Math.min(0.12, hit) && this.now - (this.shot || -9) > 2.5 && this.lane(q)) { I.fire = true; this.shot = this.now; } } }
      if (K.dive) I.dive = !!((this.fish && m.depth < 1) || (f && l < 280 && l > 45) || (this.now - m.hot < 5 && m.health < 0.8) || (K.vls && m.vls.load > 6 && f && l < 480));
      // A torpedo: turn along its track, whichever way is shorter, and go.
      if (this.fish) { const e = Math.atan2(-this.fish.d.x, -this.fish.d.z), a1 = Math.abs(wrap(e - m.yaw)) < Math.PI / 2 ? e : e + Math.PI; to = { x: p.x - Math.sin(a1) * 90, z: p.z - Math.cos(a1) * 90 }; gas = 1; this.wayT = 0; }
      else if (this.patch && !(K.dive && m.depth > 1)) { I.fix = I.stop = true; if (Math.abs(m.v) < 1.5) { this.stuck = 0; this.missiles(d, dt); return; } gas = 0; }
      else if (this.run && fin < 34) { I.stop = true; this.stuck = 0; this.missiles(d, dt); return; } else if (fin < 26 && !f) gas = 0.35;
      this.missiles(d, dt); this.bombs(d, dt); if (I.stop) { this.stuck = 0; if (this.lay_) return; }
    }
    const keel = K.draft + (K.dive ? m.depth : 0) + 0.5; if ((this.wayT = (this.wayT || 0) - dt) < 0) { this.wayT = 0.3; this.way = this.steer(to, keel, near); } const off = wrap(this.way - m.yaw);
    // Stuck on something: back off, turned the other way.
    if (Math.abs(m.v) < 0.7 && !m.beached) this.stuck += dt; else this.stuck = Math.max(0, this.stuck - dt); if (this.stuck > 3 + K.weight * 0.12) { this.back = 3 + K.weight * 0.15; this.stuck = 0; } if (this.back > 0) { this.back -= dt; I.gas = -1; I.wheel = -Math.sign(off || 1); return; }
    let helm = off * 2.2; for (const o of m.fleet.list) { if (o === m || !o.K.boat || o.state === 'gone') continue; const x = o.pos.x - p.x, z = o.pos.z - p.z, R = K.long + o.K.long + 18; if (x * x + z * z > R * R) continue; const fx = -Math.sin(m.yaw), fz = -Math.cos(m.yaw), k = x * fx + z * fz, side = x * -fz + z * fx; if (k > -5 && Math.abs(side) < K.wide + o.K.wide + 16) { helm += side >= 0 ? 1.3 : -1.3; gas *= 0.65; } }      // another ship close ahead: give way to the side that is free
    I.wheel = clamp(helm, -1, 1); I.gas = gas * (Math.abs(off) > 1.6 && K.weight < 20 ? 0.35 : 1);      // a big ship turns under way, not by slowing down
  }
}
