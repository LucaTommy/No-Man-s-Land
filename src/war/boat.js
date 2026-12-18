import { V, clamp, clamp01, damp, rand, wrap } from '../math.js';
import { Motor, KINDS, MAKERS, Arm } from './motor.js';
import { Crew } from './crew.js';
import { ARMS } from './arms.js';
import { HX, HZ, WATER } from './land.js';
import { MAP } from './maps/index.js';
import { swell, calm, clock } from './waves.js';

// Boats: a torpedo boat, a submarine and a landing boat for each army. They float on the same swell the water shows: four points along
// the hull find the surface, the hull heaves, pitches and rolls towards them on springs, so a small boat bounces and a big one wallows.
// Fast boats lift their bow, lean into a turn and slide out of it; they stop dead on a beach or a rock, and a landing boat runs up onto
// the sand on purpose and drops its ramp. Torpedoes run straight along the surface and sink what they hit.

const a = V(), b = V(), TUBE = { id: 'torpedo', name: 'Torpedo', dmg: 1500 };

/** The torpedo boat: fast, light, two torpedoes, a 20 mm gun at each end. Built on the pack's destroyer, at a quarter of its size. */
const torpedo = (t) => ({
  id: `torpedo_${t}`, make: 'boat', boat: true, model: 'destroyer', size: [0.22, 0.22, 0.22], name: 'Torpedo boat', team: t, tank: false, hp: 950, wide: 1.35, long: 12.6, tall: 1.7, road: 21, off: 21, back: 4, turn: 0.52, gain: 3.4, weight: 7, face: [0.55, 0.55, 0.55], back_in: 45,
  draft: 0.9, bob: [7, 2.6], lift: 0.1, lean: 0.16, torps: { n: 2, load: 11, speed: 27, range: 480, from: [[-0.9, 0.4, -1.3], [0.9, 0.4, 5.7]] }, smoke: ['Smoke_01', 'Smoke_02'],
  seats: [
    { name: 'Helm', role: 'drive', shut: true, at: V(0, 1.4, 0.4) },
    { name: 'Bow gun', role: 'gun', shut: true, at: V(0, 1.45, -9.7), mount: V(0, 1.62, -9.94), arm: 'flak38', bone: ['Turret_A_Yaw', 'Guns_A_Pitch'], tilt: [-0.25, 1.25], reach: 1.3 },
    { name: 'Stern gun', role: 'gun', shut: true, at: V(0, 1.4, 9.3), mount: V(0, 1.56, 9.5), arm: 'flak38', bone: ['Turret_Y_Yaw', 'Guns_Y_Pitch'], face: Math.PI, tilt: [-0.25, 1.25], reach: 1.3 },
  ],
});
/** The submarine: slow, four torpedoes, dives out of sight (C). The deck gun only works on the surface. */
const submarine = (t) => ({
  id: `sub_${t}`, make: 'boat', boat: true, model: 'submarine', size: [0.33, 0.33, 0.33], name: 'Submarine', team: t, tank: false, hp: 1150, wide: 1.7, long: 12.6, tall: 1.4, road: 10.5, off: 10.5, back: 3, turn: 0.36, gain: 1.6, weight: 11, face: [0.5, 0.5, 0.5], back_in: 60,
  draft: 1.6, bob: [4, 2], lift: 0.03, lean: 0.05, dive: 3.4, under: 7.5, torps: { n: 4, load: 14, speed: 24, range: 560, from: [[-0.33, -0.25, -12.4], [0.33, -0.25, -12.4]] },
  seats: [
    { name: 'Captain', role: 'drive', shut: true, at: V(0, 1.6, 0) },
    { name: 'Deck gun', role: 'gun', shut: true, at: V(0, 0.8, -4.3), mount: V(0, 0.81, -4.51), arm: 'flak38', bone: ['DeckGun_Yaw', 'DeckGun_Pitch'], tilt: [-0.2, 1.1], reach: 1.1, dry: true },
  ],
});
/** The landing boat: a machine gun on the bow, room for six who jump out when the ramp goes down on a beach. */
const lander = (t) => ({
  id: `lander_${t}`, make: 'boat', boat: true, model: 'landing_transport', size: [0.12, 0.2, 0.2], name: 'Landing boat', team: t, tank: false, hp: 700, wide: 1.85, long: 8.1, tall: 1.4, road: 9.5, off: 9.5, back: 3.5, turn: 0.62, gain: 2.6, weight: 4, face: [0.7, 0.7, 0.7], back_in: 30,
  draft: 0.55, bob: [9, 3], lift: 0.05, lean: 0.08, beach: true, smoke: ['Funnel_01_Smoke'],
  seats: [
    { name: 'Coxswain', role: 'drive', shut: true, at: V(0, 1.2, 6.2) },
    { name: 'Bow gun', role: 'gun', at: V(0, 0.93, -5.6), mount: V(0, 2.0, -5.0), arm: t ? 'browning_30' : 'mg34', gun: t ? 'Willys_Gun' : 'Kubel_Gun', tilt: [-0.45, 0.85] },
    ...[[-0.8, -3.4], [0.8, -3.4], [-0.8, -1.6], [0.8, -1.6], [-0.8, 0.2], [0.8, 0.2]].map(([x, z], i) => ({ name: `Squad ${i + 1}`, role: 'ride', at: V(x, 0.93, z) })),
  ],
});
for (const t of [0, 1]) for (const K of [torpedo(t), submarine(t), lander(t)]) KINDS[K.id] = K;

/** Torpedoes in the water: straight runs at the surface. */
class Torps {
  constructor(fleet) { this.fleet = fleet; this.list = []; }
  launch(v, from, d) { const T = v.K.torps; this.list.push({ p: from.clone().setY(WATER - 0.2), d: d.clone().setY(0).normalize(), v: T.speed, left: T.range, by: v.driver, team: v.side, boat: v, t: 0, foam: 0 }); this.fleet.on.launch?.(v, from, d); }
  update(dt) {
    const F = this.fleet, L = F.map.land; for (let i = this.list.length - 1; i >= 0; i--) {
      const o = this.list[i], step = o.v * dt; o.t += dt; o.p.addScaledVector(o.d, step); o.left -= step; o.p.y = WATER - 0.2 + swell(o.p.x, o.p.z) * 0.6; let hit = null, end = o.left < 0 || Math.abs(o.p.x) > HX - 2 || Math.abs(o.p.z) > HZ - 2;
      if (!end && L.at(o.p.x, o.p.z) > WATER - 0.6) end = true;                     // the shore, a pier or the side of the battleship
      if (!end && o.t > 0.8) for (const v of F.list) { if (!v.K.boat || !v.live || v === o.boat || (v.K.dive && v.depth > 1.8) || v.reach(o.p) > 0.6) continue; hit = v; end = true; break; }
      F.on.wake?.(o, dt); if (!end) continue; this.list.splice(i, 1); if (hit) hit.hurt(TUBE.dmg * rand(0.85, 1.1), o.by, { id: 'torpedo' }); F.on.torpedo?.(o, hit);
    }
  }
}

export class Boat extends Motor {
  constructor(fleet, K, i) {
    super(fleet, K, i); this.brain = new Helm(this); this.torps = K.torps ? new Arm({ id: 'torpedo', mag: K.torps.n, carry: K.torps.n * 3, load: K.torps.load, rpm: 90 }) : null; this.depth = 0; this.ramp = 0; this.drift = 0; this.heave = { y: 0, v: 0, p: 0, pv: 0, r: 0, rv: 0 };
    fleet.torps ||= new Torps(fleet); this.discs = [-K.long * 0.62, -K.long * 0.2, K.long * 0.2, K.long * 0.62]; this.r = K.wide;
  }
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
  under(x, z) { return WATER - this.map.land.at(x, z); }

  drive(dt) {
    const K = this.K, I = this.I, p = this.pos, on = !!this.driver?.alive, hurt = this.health < 0.3 ? 0.7 : 1, sub = !!K.dive;
    if (sub) { this.depth = damp(this.depth, I.dive && on ? K.dive : 0, 0.45, dt); }
    const top = (sub && this.dived ? K.under : K.road) * hurt, gas = on ? I.gas || 0 : 0; this.helm = damp(this.helm || 0, on ? I.wheel || 0 : 0, 3, dt);
    const want = I.stop ? 0 : gas > 0 ? top * gas : gas < 0 ? -K.back : this.v * 0.97, rate = gas ? K.gain * (1 - 0.5 * clamp01(Math.abs(this.v) / top)) : I.stop ? K.gain * 1.4 : 0.6;
    this.v += clamp(want - this.v, -rate * dt, rate * dt);
    // A rudder needs water running past it. Fast, a boat answers less sharply; it also slides sideways out of a hard turn.
    const q = Math.abs(this.v), bite = clamp01(q / (K.road * 0.3)) * (1 - 0.35 * clamp01(q / K.road)) + 0.08, turn = this.helm * K.turn * bite * Math.sign(this.v || 1);
    const oyaw = this.yaw; this.spin = damp(this.spin, turn, 2.2, dt); this.yaw = wrap(this.yaw + this.spin * dt); this.drift = damp(this.drift, -this.spin * q * 0.55, 1.6, dt);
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
    this.bump(dt); p.x = clamp(p.x, 8 - HX, HX - 8); p.z = clamp(p.z, 8 - HZ, HZ - 8);
    if (K.beach) this.ramp = damp(this.ramp, this.beached && q < 1.5 ? 1 : 0, 2.2, dt);
    if (this.torps) { this.torps.update(dt); if (I.fire && on && this.torps.ready && !(sub && this.depth > K.dive + 0.5)) this.launch(); }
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
  shoot(dt) { if (this.K.dive && this.depth > 0.6) for (const m of this.mounts) m.fire = false; super.shoot(dt); }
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
  look(d) { const m = this.m; this.foe = null; for (const v of m.fleet.list) { if (v === m || !v.live || v.side !== 1 - d.team || v.hidden) continue; if (Math.hypot(v.pos.x - m.pos.x, v.pos.z - m.pos.z) < 160) { this.foe = v; return; } } }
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
      const f = this.prey; if (f) { const l = Math.hypot(f.pos.x - p.x, f.pos.z - p.z), lead = l / (K.torps?.speed || 25); to = { x: f.pos.x + f.vel.x * lead, z: f.pos.z + f.vel.z * lead }; const off = Math.abs(wrap(Math.atan2(-(to.x - p.x), -(to.z - p.z)) - m.yaw)); if (l < K.torps.range * 0.55 && off < 0.07 && m.torps.ready && this.now - (this.shot || -9) > 2.5) { I.fire = true; this.shot = this.now; } if (l < 60) gas = 0.4; if (K.dive) I.dive = l < 260 && l > 90; }
      else { const g = this.goal; if (!g) return; const r = 55 + (m.i % 2) * 30, a2 = this.now * (8 / r) + m.i * 2; to = { x: g.shore[0] + Math.cos(a2) * r, z: g.shore[1] + 85 + Math.sin(a2) * r * 0.4 }; gas = 0.6; if (K.dive) I.dive = false; }
    }
    const keel = K.draft + (K.dive ? m.depth : 0) + 0.5; if ((this.wayT = (this.wayT || 0) - dt) < 0) { this.wayT = 0.3; this.way = this.steer(to, keel, near); } const off = wrap(this.way - m.yaw);
    // Stuck on something: back off, turned the other way.
    if (Math.abs(m.v) < 0.7 && !m.beached) this.stuck += dt; else this.stuck = Math.max(0, this.stuck - dt); if (this.stuck > 3) { this.back = 2.6; this.stuck = 0; } if (this.back > 0) { this.back -= dt; I.gas = -1; I.wheel = -Math.sign(off || 1); return; }
    I.wheel = clamp(off * 2.2, -1, 1); I.gas = gas * (Math.abs(off) > 1.6 ? 0.35 : 1);
  }
}
