import * as THREE from 'three';
import { V, clamp, clamp01, damp, rand, wrap } from '../math.js';
import { Motor, KINDS, MAKERS, Arm } from './motor.js';
import { Crew } from './crew.js';
import { ARMS, charge } from './arms.js';
import { HX, HZ, WATER } from './land.js';
import { MAP } from './maps/index.js';
import { swell, calm, clock } from './waves.js';

// Boats: a torpedo boat, a submarine and a landing boat for each army. They float on the same swell the water shows: four points along
// the hull find the surface, the hull heaves, pitches and rolls towards them on springs, so a small boat bounces and a big one wallows.
// Fast boats lift their bow, lean into a turn and slide out of it; they stop dead on a beach or a rock, and a landing boat runs up onto
// the sand on purpose and drops its ramp. Torpedoes run straight along the surface and sink what they hit.

const a = V(), b = V(), c = V(), q = new THREE.Quaternion(), TUBE = { id: 'torpedo', name: 'Torpedo', dmg: 1500 };

/** The same boat, bigger: the hull and everything that is bolted to it. The people and the small guns stay as they are. */
const grow = (K, s) => ({ ...K, size: K.size.map((n) => n * s), wide: K.wide * s, long: K.long * s, tall: K.tall * s, draft: K.draft * s, torps: { ...K.torps, from: K.torps.from.map((p) => p.map((n) => n * s)) }, ...(K.mortar ? { mortar: { at: K.mortar.at.map((n) => n * s) } } : {}), seats: K.seats.map((S) => ({ ...S, at: S.at.clone().multiplyScalar(s), ...(S.mount ? { mount: S.mount.clone().multiplyScalar(s) } : {}), ...(S.reach ? { reach: S.reach * s } : {}) })) });

/** The destroyer: seventy metres of steel. Two 10.5 cm turrets fore and aft, two flak guns amidships, two torpedoes. Slow to answer the
 *  helm, slow to stop: it carries its way like a ship and not like a car. The measures below are for
 *  the pack's destroyer at 0.42 of its size; it sails 1.4 times as big, like the battleship, so men look like men beside it. */
const torpedo = (t) => grow({
  id: `torpedo_${t}`, make: 'boat', boat: true, model: 'destroyer', size: [0.42, 0.42, 0.42], name: 'Destroyer', team: t, tank: false, hp: 2600, wide: 2.6, long: 24, tall: 3.2, road: 15, off: 15, back: 3.5, turn: 0.2, gain: 0.75, weight: 40, face: [0.4, 0.4, 0.4], back_in: 60,
  draft: 1.7, bob: [2.4, 1.7], lift: 0.025, lean: 0.05, yawLag: 0.7, glide: 0.22, torps: { n: 2, load: 14, speed: 30, range: 760, from: [[-1.7, 0.8, -2.5], [1.7, 0.8, 10.9]] }, smoke: ['Smoke_01', 'Smoke_02'],
  mortar: { at: [0, 1.6, 4.5] },
  seats: [
    { name: 'Bridge', role: 'drive', shut: true, at: V(0, 2.67, 0.76) },
    { name: 'Fore turret', role: 'gun', shut: true, at: V(0, 2.77, -18.5), mount: V(0, 3.09, -18.98), arm: 'navy105', bone: ['Turret_A_Yaw', 'Guns_A_Pitch'], tilt: [-0.12, 0.5], reach: 3.4, range: 560 },
    { name: 'Aft turret', role: 'gun', shut: true, at: V(0, 2.67, 17.75), mount: V(0, 2.98, 18.14), arm: 'navy105', bone: ['Turret_Y_Yaw', 'Guns_Y_Pitch'], face: Math.PI, tilt: [-0.12, 0.5], reach: 3.4, range: 560 },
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
for (const t of [0, 1]) for (const K of [torpedo(t), submarine(t), lander(t)]) KINDS[K.id] = K;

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

/** The nearest points of two segments, each a centre, a unit direction and a half-length: [s, t] along each. */
function near2(ax, az, ux, uz, A, bx, bz, vx, vz, B) {
  const rx = ax - bx, rz = az - bz, c = ux * vx + uz * vz, d = ux * rx + uz * rz, e = vx * rx + vz * rz, den = 1 - c * c; let s = den > 1e-6 ? clamp((c * e - d) / den, -A, A) : 0, t = clamp(e + c * s, -B, B); s = clamp(c * t - d, -A, A); return [s, t];
}

export class Boat extends Motor {
  constructor(fleet, K, i) {
    super(fleet, K, i); this.brain = new Helm(this); this.torps = K.torps ? new Arm({ id: 'torpedo', mag: K.torps.n, carry: K.torps.n * 3, load: K.torps.load, rpm: 90 }) : null; this.mortar = K.mortar ? new Arm(ARMS.mortar81) : null; this.still = true; this.depth = 0; this.ramp = 0; this.drift = 0; this.heave = { y: 0, v: 0, p: 0, pv: 0, r: 0, rv: 0 };
    fleet.torps ||= new Torps(fleet); this.r = K.wide; const n = Math.max(4, Math.ceil((K.long * 1.7) / (K.wide * 1.4))); this.discs = [...Array(n)].map((_, i) => (i / (n - 1) - 0.5) * K.long * 1.7);      // circles all along the hull, so no pier slips between them
  }
  /** The bridge sees further than a man: whatever happens within this of somebody's view really happens, shot by shot. */
  get far() { return this.M.away(this.pos) > 300; }
  get dived() { return this.depth > 1.2; }
  get hidden() { return this.dived; }
  get chest() { return this.mid.set(this.pos.x, this.pos.y + 1.2, this.pos.z); }
  arrive() { this.depth = this.ramp = this.drift = 0; this.I.dive = false; Object.assign(this.heave, { y: 0, v: 0, p: 0, pv: 0, r: 0, rv: 0 }); super.arrive(); this.torps?.fill(); }
  stock() { super.stock(); this.torps?.fill(); }
  /** Bullets do not reach a submarine under water. */
  struck(d, D, by) { if (this.dived) return 0; return super.struck(d, D, by); }
  /** Out onto a pier, a deck or a beach within reach; out at sea nobody leaves a boat that floats. */
  out(s) {
    const F = this.map.field, i = this.crew.indexOf(s); if (i < 0) return; const near = F.open(this.pos.x, this.pos.z, this.K.long + 9);
    if (!near && this.live && !this.M.over) { if (s.human) this.fleet.on.stay?.(s, this); return; } super.out(s);
  }
  /** A crew from the soldiers about the harbour, who have nothing better to do than go to sea. Says whether anybody came. */
  muster() {
    const P = this.pad, M = this.M, men = M.armies[this.home].filter((s) => s.alive && !s.human && !s.ride && !s.steve && !s.squad.leader && M.now - (s.got ?? -99) > 15 && Math.hypot(s.pos.x - P.x, s.pos.z - P.z) < 110).slice(0, this.crew.length); if (men.length < Math.min(2, this.crew.length)) return false;
    for (const s of men) this.board(s); return true;
  }
  /** Water under the hull: how much there is below the surface at a point. */
  under(x, z) { return WATER - this.map.land.keel(x, z); }

  drive(dt) {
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
    this.hulls(dt); this.bump(dt); p.x = clamp(p.x, 8 - HX, HX - 8); p.z = clamp(p.z, 8 - HZ, HZ - 8);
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
      if (d > 1e-3) { nx /= d; nz /= d; } else { nx = -fz; nz = fx; } const deep = Math.min(R - d, 1.5), share = o.live ? o.K.weight / (o.K.weight + K.weight) : 0.2;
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
    super.update(dt); if (!this.live) return; const P = this.pad; if (P && this.hp < this.K.hp && Math.abs(this.v) < 1 && Math.hypot(this.pos.x - P.x, this.pos.z - P.z) < 30) this.mend(40 * dt);
  }
  /** The deck gun of a submarine is under water when it dives. */
  shoot(dt) {
    const D0 = this.driver, cap = D0?.human && D0.alive && Number.isFinite(this.aim.x + this.aim.y + this.aim.z) ? this.K.seats.map((S, i) => i > 0 && S.role === 'gun' && (ARMS[S.arm]?.heavy || !this.crew[i]) ? this.crew[i] || null : undefined) : [], lent = [];
    // A human captain commands the main battery: every heavy gun, and any empty one, trains on the pointer and fires on the left button.
    cap.forEach((g, i) => { if (g === undefined) return; const m = this.mounts[i]; m.at.copy(this.aim); m.fire = !!this.I.guns; lent.push([i, g]); this.crew[i] = D0; });
    if (this.K.dive && this.depth > 0.6) for (const m of this.mounts) m.fire = false; const was = this.mounts.map((m) => m.kick || 0); super.shoot(dt); for (const [i, g] of lent) this.crew[i] = g;
    // A turret firing heels the whole ship away from the guns, a little, and the water round her shivers.
    this.mounts.forEach((m, i) => { if ((m.kick || 0) > was[i] + 0.3 && this.arms[i]?.D.heavy) { const h = c.copy(m.d).applyQuaternion(q.copy(this.q).invert()); this.heave.rv -= h.x * 0.09; this.heave.pv += h.z * 0.03; this.heave.v -= 0.12; } });
    // The mortar on the after deck fires only while the ship lies still: a rolling, moving deck throws the bomb anywhere.
    const R = this.mortar; if (R) { R.update(dt); this.still = Math.abs(this.v) < 0.8; const T = this.mortarAt; if (T && (!D0?.alive || !this.still)) this.mortarAt = null; else if (T && R.ready) { this.mortarAt = null; this.lob(D0, R, T); } }
  }
  /** One bomb, high: just enough powder for the distance, and the steep one of the two arcs that land on the pointer. */
  lob(s, R, T) {
    const D = R.D, from = a.set(...this.K.mortar.at).applyMatrix4(this.hull).clone(), g = 9.8; let hx = T.x - from.x, hz = T.z - from.z; const l = Math.hypot(hx, hz) || 1; hx /= l; hz /= l;
    const x = clamp(l, ...D.range), v = charge(x), y = Math.max(WATER, this.map.land.at(T.x, T.z)) - from.y, disc = v ** 4 - g * (g * x * x + 2 * y * v * v), up = disc > 0 ? Math.atan((v * v + Math.sqrt(disc)) / (g * x)) : Math.PI / 4;
    R.shot(); this.fired = s.fired = this.M.now; this.fleet.on.round?.(this, s, from, V(hx * Math.cos(up), Math.sin(up), hz * Math.cos(up)), D, V(T.x, 0, T.z)); this.bomb = { x: T.x, z: T.z, t: this.M.now, T: x / (v * Math.cos(up)) };
  }
}
MAKERS.boat = Boat;

/** The crew of a boat. The man at the wheel steers round the land by feeling ahead; the rest are gunners like in any vehicle. A landing
 *  boat makes for the beach below a flag and puts its squad ashore; a torpedo boat or a submarine hunts the enemy's boats. */
export class Helm extends Crew {
  get kind() { return 'boat'; }
  plan(d) {
    const m = this.m, M = m.M, K = m.K, T = d.team; this.age += 0.7; this.look(d); const shores = M.flags.filter((f) => f.shore);
    if (K.beach) { if (!this.goal || this.age > 90 || (this.goal.owner === T && !this.goal.near[1 - T])) { let best = null, bs = -1e9; for (const f of shores) { const s = (f.owner !== T ? 2 : f.near[1 - T] ? 1.5 : -2) - Math.hypot(f.shore[0] - m.pos.x, f.shore[1] - m.pos.z) / 260 + rand(0.8); if (s > bs) { bs = s; best = f; } } this.goal = best; this.age = 0; } return; }
    let foe = null, fd = 650; for (const v of m.fleet.list) { if (!v.K.boat || !v.live || v.side !== 1 - T || v.hidden) continue; const l = Math.hypot(v.pos.x - m.pos.x, v.pos.z - m.pos.z); if (l < fd) { fd = l; foe = v; } } this.prey = foe;
    if (!foe && (!this.goal || this.age > 40)) { const list = shores.filter((f) => f.owner !== T || f.near[1 - T]); this.goal = list[(Math.random() * list.length) | 0] || shores[0] || null; this.age = 0; }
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
  drive(d, dt) {
    const m = this.m, K = m.K, I = m.I, M = m.M, p = m.pos; if ((this.think -= dt) < 0) { this.think = rand(0.5, 0.9); this.plan(d); }
    I.hand = true; I.gas = 0; I.wheel = 0; I.fire = I.stop = false; if (M.over) return; let to = null, gas = 1, near = false;
    if (K.beach) {
      const g = this.goal; if (!g) return; to = { x: g.shore[0], z: g.shore[1] }; const l = Math.hypot(to.x - p.x, to.z - p.z); near = l < 70; gas = l < 30 ? 0.55 : 1;
      if (m.ramp > 0.8 || (l < 14 && Math.abs(m.v) < 0.6)) { this.ashore = (this.ashore || 0) + dt; I.gas = 0.15; if (this.ashore > 0.6) for (const s of m.people) if (!s.human && s !== d) m.out(s); if (this.ashore > 3 && m.people.every((s) => s === d || s.human)) m.out(d); return; } this.ashore = 0;
    } else {
      const f = this.prey; if (f) { const l = Math.hypot(f.pos.x - p.x, f.pos.z - p.z), lead = l / (K.torps?.speed || 25); to = { x: f.pos.x + f.vel.x * lead, z: f.pos.z + f.vel.z * lead }; const off = Math.abs(wrap(Math.atan2(-(to.x - p.x), -(to.z - p.z)) - m.yaw)); if (l < K.torps.range * 0.55 && off < 0.07 && m.torps.ready && this.now - (this.shot || -9) > 2.5) { I.fire = true; this.shot = this.now; } if (l < 230 && !(m.torps?.ready && l < K.torps.range * 0.5 && off < 0.5)) { const sx = p.x - f.pos.x, sz = p.z - f.pos.z, k = (m.i % 2 ? 1 : -1) / (Math.hypot(sx, sz) || 1); to = { x: f.pos.x + (sx * 0.6 - sz * k * 160) * (sx ? 1 : 1) * (150 / Math.max(1, Math.hypot(sx * 0.6 - sz * k * 160, sz * 0.6 + sx * k * 160))), z: f.pos.z + (sz * 0.6 + sx * k * 160) * (150 / Math.max(1, Math.hypot(sx * 0.6 - sz * k * 160, sz * 0.6 + sx * k * 160))) }; } if (K.dive) I.dive = l < 260 && l > 90; }      // in gun range: circle the enemy at 150 m, guns on the beam
      else { const g = this.goal; if (!g) return; const r = 55 + (m.i % 2) * 30, a2 = this.now * (8 / r) + m.i * 2; to = { x: g.shore[0] + Math.cos(a2) * r, z: g.shore[1] + 85 + Math.sin(a2) * r * 0.4 }; gas = 0.6; if (K.dive) I.dive = false; }
    }
    const keel = K.draft + (K.dive ? m.depth : 0) + 0.5; if ((this.wayT = (this.wayT || 0) - dt) < 0) { this.wayT = 0.3; this.way = this.steer(to, keel, near); } const off = wrap(this.way - m.yaw);
    // Stuck on something: back off, turned the other way.
    if (Math.abs(m.v) < 0.7 && !m.beached) this.stuck += dt; else this.stuck = Math.max(0, this.stuck - dt); if (this.stuck > 3 + K.weight * 0.12) { this.back = 3 + K.weight * 0.15; this.stuck = 0; } if (this.back > 0) { this.back -= dt; I.gas = -1; I.wheel = -Math.sign(off || 1); return; }
    I.wheel = clamp(off * 2.2, -1, 1); I.gas = gas * (Math.abs(off) > 1.6 && K.weight < 20 ? 0.35 : 1);      // a big ship turns under way, not by slowing down
  }
}
