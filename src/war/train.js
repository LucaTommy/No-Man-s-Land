import * as THREE from 'three';
import { V, clamp, clamp01, damp, pick, rand } from '../math.js';
import { terrain } from '../ground.js';
import { HX } from './land.js';
import { Motor, KINDS, MAKERS, post } from './motor.js';
import { Crew } from './crew.js';
import { MAP } from './maps/index.js';
import { launcherOf } from './guns.js';

// The armoured train of Operation Fjord. It belongs to nobody: whoever boards it drives it, on one straight track from edge to edge
// (MAP.rails: z, and how far left and right). Six wagons, each with its own health and its own job; a broken wagon stops doing it until
// it is repaired. The train is never destroyed: when too little is left the crew has to get out and it stands still for a while.

const L = 7.95, N = 6, REST = 45, ABOVE = 0.3, SNOW = 30, a = V(), b = V(), c = V(1, 1, 1), q1 = new THREE.Quaternion(), e1 = new THREE.Euler(0, 0, 0, 'YXZ'), m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4();
/** Front to back. `hp`: what each can take. */
export const WAGONS = [
  { name: 'Front gun wagon', hull: 'Art', hp: 1700 }, { name: 'Infantry wagon', hull: 'Inf', hp: 1500 }, { name: 'Command wagon', hull: 'Com', hp: 1700 },
  { name: 'Workshop wagon', hull: 'Shop', hp: 1400 }, { name: 'Flak wagon', hull: 'Flak', hp: 1400 }, { name: 'Rear gun wagon', hull: 'Art', hp: 1700, back: true },
];
const GUN = 0, MEN = 1, HEAD = 2, SHOP = 3, mid = (i) => (i - (N - 1) / 2) * L;
if (MAP.rails) KINDS.train = {
  id: 'train', model: 'Train', file: 'train', make: 'train', name: 'Armoured train', about: 'Six wagons on rails', team: -1, rails: true, hp: WAGONS.reduce((s, w) => s + w.hp, 0), wide: 1.7, long: (L * N) / 2, tall: 2.7, road: 12, off: 12, back: 10, turn: 0, gain: 1.5, weight: 400, face: [1, 1, 1], back_in: REST, view: [74, 250],
  seats: [
    { name: 'Driver', role: 'drive', wagon: HEAD, at: V(0, 1.2, 0), shut: true },
    { name: 'Front gun', role: 'gun', wagon: GUN, at: V(0, 1.2, 0), mount: V(0, 2.73, 0), arm: 'kwk39', lay: 0.75, arc: 9, reach: 2.2, tilt: [-0.16, 0.4], range: 150, shut: true, top: ['Turret', 'Gun'] },
    { name: 'Machine gun', role: 'gun', wagon: MEN, at: V(0, 1.2, 0), mount: V(0, 2.95, 0), arm: 'mg34', reach: 1.2, range: 85, shut: true, top: ['Cupola'] },
    { name: 'Flak', role: 'gun', wagon: 4, sit: true, at: V(0, 2.66, 0.8), mount: V(0, 3.3, 0), arm: 'flak38', reach: 2.2, tilt: [-0.3, 0.97], range: 95, sky: 230, flak: true },
    { name: 'Rear gun', role: 'gun', wagon: 5, at: V(0, 1.2, 0), mount: V(0, 2.73, 0), arm: 'kwk39', lay: 0.75, arc: 9, face: Math.PI, reach: 2.2, tilt: [-0.16, 0.4], range: 150, shut: true, top: ['Turret', 'Gun'] },
  ],
};

/** A bot at the controls: to the next station its side does not hold, and it waits there until the place is taken. */
class Engineer extends Crew {
  drive(d, dt) {
    const m = this.m, I = m.I; I.hand = true; I.stop = false; I.wheel = 0; if ((this.think -= dt) < 0 || !this.goal) { this.think = rand(1.5, 2.5); this.goal = this.station(d.team); }
    const x = this.goal ? this.goal.x : m.pos.x, off = x - m.pos.x, far = Math.abs(off), hold = far < 7 || (m.health < 0.4 && this.now - m.hot > 5); I.gas = hold ? 0 : Math.sign(off); if (far < (m.v * m.v) / 3 + 5) { I.gas = 0; I.stop = true; } if (hold) I.stop = true;
  }
  station(T) { const m = this.m; let best = null, bs = -1e9; for (const f of m.stations) { const s = (f.owner !== T ? 3 : f.near[1 - T] ? 2 : 0) - Math.abs(f.x - m.pos.x) / 260 + (f === this.goal ? 0.4 : 0); if (s > bs) { bs = s; best = f; } } return best; }
}

export class Train extends Motor {
  constructor(fleet, K, i) {
    super(fleet, K, i); const R = MAP.rails; this.R = R; this.brain = new Engineer(this); this.wagons = WAGONS.map((w, k) => ({ ...w, i: k, max: w.hp, broke: false, m: new THREE.Matrix4() })); this.pad = { x: R.x ?? 0, z: R.z, yaw: -Math.PI / 2 }; this.drifts = []; this.ko = 0; this.turn_ = new THREE.Matrix4();
    this.stations = fleet.match.flags.filter((f) => Math.abs(f.z - R.z) < 60); fleet.train = this; fleet.match.tug = (f) => this.tug(f);
  }
  /** The matrix a seat hangs on: that of its wagon. */
  frame(S) { return this.wagons[S.wagon].m; }
  /** Where the person in it sits: the flak gunner turns with the gun. */
  perch(S, i) { return S.flak ? this.turn_.makeRotationY(this.mounts[i].yaw).premultiply(this.frame(S)) : this.frame(S); }
  get parked() { return false; }
  get burning() { return false; }
  get chest() { return this.mid.set(this.pos.x, this.pos.y + 1.9, this.pos.z); }
  /** One line for the people on board. */
  get about() { const L_ = this.wagons.filter((w) => w.broke).map((w) => w.name.replace(' wagon', '').toLowerCase()); return L_.length ? `Broken: ${L_.join(', ')}` : this.fixing ? 'Repairing' : this.drifts.some((d) => Math.abs(d.x - this.pos.x) < this.K.long + d.half + 4) ? 'Snow on the track: push or shoot' : this.health < 0.6 ? 'Stop to let the workshop repair it' : ''; }
  works(i) { return !this.ko && !this.wagons[i].broke; }
  /** Where a wagon stands on the map. */
  spot(i) { return { x: this.pos.x - mid(i), z: this.pos.z }; }
  arrive() { for (const w of this.wagons || []) { w.hp = w.max; w.broke = false; } this.ko = 0; this.drifts = []; this.said = -99; super.arrive(); }
  settle() { this.pitch = this.roll = 0; this.yaw = -Math.PI / 2; this.pos.z = this.R.z; this.pos.y = terrain.base(this.pos.x, this.pos.z) + ABOVE; this.rock.x = this.sway.x = 0; }
  place() {
    this.q.setFromEuler(e1.set(0, this.yaw, 0)); this.hull.compose(this.pos, this.q, c); this.top.copy(this.hull); const p = this.pos, h = (x) => terrain.base(clamp(x, 2 - HX, HX - 2), p.z) + ABOVE;
    for (const w of this.wagons || []) { const x = p.x - mid(w.i), f = h(x + 2.3), r = h(x - 2.3); w.m.compose(a.set(x, (f + r) / 2, p.z), q1.setFromEuler(e1.set(Math.atan2(f - r, 4.6), this.yaw, 0)), c); }
    const B = this.box; B.x = p.x; B.z = p.z; B.y = p.y - 0.3; B.c = Math.cos(this.yaw); B.s = Math.sin(this.yaw);
  }

  // --- driving ---------------------------------------------------------------------------------------------------------------
  drive(dt) {
    const K = this.K, I = this.I, p = this.pos, on = this.driver?.alive && !this.ko, gas = on ? clamp(I.gas || -Math.sign(I.wheel || 0), -1, 1) : 0, top = (gas < 0 ? K.back : K.road) * (this.wagons[HEAD].broke ? 0.45 : 1) * (0.6 + 0.4 * this.health), want = I.stop ? 0 : gas * top;
    const rate = !on || I.stop || want * this.v < 0 ? 3.4 : gas ? K.gain * (1 - 0.5 * clamp01(Math.abs(this.v) / top)) : 0.5; this.v += clamp(want - this.v, -rate * dt, rate * dt); I.mx = gas; I.mz = 0;
    let x = p.x + this.v * dt; const way = Math.sign(this.v || gas), nose = x + way * K.long, D = way && this.drifts.find((o) => (o.x - p.x) * way > 0 && (o.x - nose) * way < o.half + 1);
    if (D) { x = Math.min(way * x, way * p.x) * way; if (Math.abs(this.v) > 3) { this.fleet.on.knock?.(this, Math.abs(this.v)); D.n -= Math.abs(this.v) * 0.8; } this.v = way * Math.min(Math.abs(this.v), 0.4); if (gas) D.n -= dt; if (this.M.now - this.said > 12) { this.said = this.M.now; this.fleet.on.tell?.(this, 'Snow on the track', 'Keep pushing, or blow it away'); } if (D.n <= 0) this.free(D); }
    const end = this.R.end - K.long; if (Math.abs(x) > end) { x = Math.sign(x) * end; this.v = 0; } this.went += Math.abs(x - p.x); this.vel.set((x - p.x) / Math.max(dt, 1e-3), 0, 0); p.x = x; if (Math.abs(this.v) > 0.6) { this.clear(way); this.trample(); }
  }
  /** Vehicles on the track are shoved along and crushed; small things go under. */
  clear(way) {
    const K = this.K, p = this.pos, x = p.x + way * (K.long - 1), quick = Math.abs(this.v); for (const o of this.map.solids.near(x, p.z, 5)) {
      if (o.vehicle === this) continue; const near = Math.abs(o.x - p.x) < K.long + Math.min(o.hw, o.hd) && Math.abs(o.z - p.z) < K.wide + Math.min(o.hw, o.hd) * 0.8; if (!near) continue; const m = o.vehicle;
      if (m) { if (!m.live || m.K.air) continue; m.slip.x = way * (quick + 2.5); m.slip.z += Math.sign(m.pos.z - p.z || 1) * 1.2; if (this.M.now - (m.rammed ?? -9) > 0.5) { m.rammed = this.M.now; if (quick > 2) m.hurt(quick * (m.K.tank ? 26 : 70), this.driver, { id: K.id }); this.fleet.on.knock?.(this, quick); } } else if (o.prop) this.crush(o.prop);
    }
  }
  trample() {
    const T = this.side, quick = Math.abs(this.v), K = this.K; for (const s of this.M.all) { if (!s.alive || s.ride || Math.abs(s.pos.z - this.pos.z) > K.wide + 0.45 || Math.abs(s.pos.x - this.pos.x) > K.long + 0.6) continue; if (T !== null && s.team !== T && quick > 2.4 && (s.pos.x - this.pos.x) * this.v > 0) this.fleet.on.run?.(s, this, quick); else if (!s.f) s.pos.z = this.pos.z + Math.sign(s.pos.z - this.pos.z || 1) * (K.wide + 0.6); }
  }
  /** An avalanche came down over the track. */
  snow(x, half) {
    const old = this.drifts.find((d) => d.x === x); if (old) { old.n = SNOW; return; } if (Math.abs(x - this.pos.x) < this.K.long + half) { const i = clamp(Math.round((this.pos.x - x) / L + (N - 1) / 2), 0, N - 1); if (this.M.now - (this.buried ?? -99) > 8) { this.buried = this.M.now; this.at = i; this.hurt(500, null, { id: 'avalanche' }); this.v *= 0.2; } return; } this.drifts.push({ x, half, n: SNOW });
  }
  free(D) { this.drifts = this.drifts.filter((d) => d !== D); for (let x = -D.half; x <= D.half; x += 3) terrain.dig(D.x + x, this.R.z, 3, 1.2, this.map.solids); this.fleet.on.tell?.(this, 'The track is free', ''); }
  blast(p, o) { if (!(o.dmg >= 100) || Math.abs(p.z - this.R.z) > 9) return; for (const D of [...this.drifts]) if (Math.abs(p.x - D.x) < D.half + 3 && (D.n -= 9) <= 0) this.free(D); }

  // --- guns and people -------------------------------------------------------------------------------------------------------
  shoot(dt) { this.K.seats.forEach((S, i) => { if (i && !this.works(S.wagon)) this.mounts[i].fire = false; }); super.shoot(dt); }
  room(s) { return !this.ko && super.room(s); }
  /** Out through the door of your own wagon. */
  out(s) {
    const i = this.crew.indexOf(s); if (i < 0) return; const w = this.spot(this.K.seats[i].wagon), F = this.map.field; let o = null; for (const [x, z] of [[0, 3], [0, -3], [3, 3.4], [-3, -3.4], [0, 6], [0, -6]]) { const p = F.open(w.x + x, w.z + z, 1.8); if (p && !this.inside(p.x, p.z, 0.4)) { o = p; break; } } o ||= F.open(w.x, w.z + 8, 14) || { x: w.x, z: w.z + 4 };
    this.crew[i] = null; this.reset(i); s.ride = null; s.pos.set(o.x, this.map.land.at(o.x, o.z), o.z); s.vel.set(0, 0, 0); s.yaw = this.yaw; s.got = this.M.now; this.fleet.on.ride?.(s, this, false); if (s.human && !this.crew.some((q) => q?.human)) for (const q of this.people) if (q.squad === s.squad) this.out(q);
  }

  // --- damage ----------------------------------------------------------------------------------------------------------------
  /** `at` is set by whoever hits it: which wagon. Without it, any of them. */
  aim_(p) { this.at = clamp(Math.round((this.pos.x - p.x) / L + (N - 1) / 2), 0, N - 1); }
  struck(d, D, by) { if (!this.live || this.ko) return 0; const n = D.blast ? D.dmg * rand(0.92, 1.08) : D.dmg * 0.04 * (by?.human ? 1 : 0.4); this.hurt(n, by, { id: D.id }); return n; }
  hurt(n, by, cause) {
    let i = this.at ?? Math.floor(rand(N)); this.at = null; if (!this.live || this.ko || (this.side === null && cause?.id !== 'avalanche')) return; if (by && this.crew.some((s) => s?.human)) n *= 0.65; let w = this.wagons[i]; if (w.broke) { n *= 0.5; w = this.wagons.filter((o) => !o.broke).sort((p, q) => Math.abs(p.i - i) - Math.abs(q.i - i))[0]; if (!w) return; }
    if (by?.human && by.team === 1 - this.side) this.M.did?.(by, 'dent', Math.min(n, w.hp) / this.K.hp, cause); w.hp = Math.max(0, w.hp - n); this.hot = this.M.now; if (by) this.by = by; this.fleet.on.dent?.(this, n, by); if (w.hp <= 0) { w.broke = true; if (by && by.team !== this.side) by.score += 100; this.fleet.on.broke?.(this, w, by); } this.sum(); if (this.hp < this.K.hp * 0.2) this.stop(by);
  }
  sum() { this.hp = this.wagons.reduce((s, w) => s + w.hp, 0); }
  /** Too little left: everybody out, and it stands still for a while. After that it is whole again and belongs to whoever comes first. */
  stop(by) { if (this.ko) return; const T = this.side; if (by && by.team !== T) { by.score += 300; if (T !== null) this.M.did?.(by, 'wreck'); } for (const s of this.people) this.out(s); this.ko = REST; this.v = 0; this.idle = 0; this.fleet.on.halted?.(this, T, by); }
  wreck() { this.stop(null); }
  mend(n) { const w = this.wagons.filter((o) => o.hp < o.max).sort((p, q) => p.hp / p.max - q.hp / q.max)[0]; if (!w) return; w.hp = Math.min(w.max, w.hp + n); if (w.broke && w.hp > w.max * 0.4) { w.broke = false; this.fleet.on.tell?.(this, `${w.name} repaired`, 'It works again'); } this.sum(); }

  update(dt) {
    if (this.state === 'gone') return; this.t += dt; if (this.ko > 0 && (this.ko -= dt) <= 0) { this.ko = 0; for (const w of this.wagons) { w.hp = w.max; w.broke = false; } this.sum(); this.stock(); this.idle = 0; this.fleet.on.rolls?.(this); }
    this.brain.update(dt); this.drive(dt); this.settle(); this.place(); this.shoot(dt); this.carry(); this.fixing = false; if (this.side === null || this.ko) return;
    // Into a station: it has to come from somewhere else, and to stop there.
    if (Math.abs(this.v) < 2) { const f = this.stations.find((q) => Math.abs(q.x - this.pos.x) < 34); if (f && this.halt !== f) { for (const s of this.people) if (s.human) this.M.did?.(s, 'station'); this.halt = f; } } else if (this.halt && Math.abs(this.halt.x - this.pos.x) > 60) this.halt = null;
    if (this.hp < this.K.hp) { const still = Math.abs(this.v) < 1, own = this.works(SHOP) && this.M.now - this.hot > 4, hand = still && this.I.fix && this.driver?.alive; if (own || hand) { this.mend((own ? (still ? 45 : 14) : 0) * dt + (hand ? 30 : 0) * dt); this.fixing = true; } }
    if ((this.help = (this.help || 0) - dt) < 0) { this.help = 0.5; this.serve(); }
  }
  /** Twice a second: the workshop wagon mends people and vehicles beside it, the command wagon points out enemies. */
  serve() {
    const T = this.side, M = this.M, W = this.spot(SHOP), H = this.spot(HEAD), near = (p, q, r) => Math.hypot(p.x - q.x, p.z - q.z) < r; if (this.works(SHOP)) {
      const fill = (this.beat = ((this.beat || 0) + 1) % 8) === 0; for (const s of M.armies[T]) if (s.alive && !s.ride && near(s.pos, W, 16)) { if (s.f) s.f.hp = s.hp = Math.min(100, s.f.hp + 6); else s.hp = Math.min(100, s.hp + 6); if (fill) this.fleet.on.supply?.(s); }
      for (const v of this.fleet.list) if (v !== this && v.live && v.side === T && !v.K.air && Math.abs(v.v) < 1 && near(v.pos, W, 22)) { v.mend(24); if (fill) v.stock?.(); }
    }
    if (this.works(HEAD)) for (const s of M.armies[1 - T]) if (s.alive && !s.ride && near(s.pos, H, 85)) this.fleet.on.seen?.(s); if (this.works(HEAD)) for (const v of this.fleet.list) if (v.live && v.side === 1 - T && near(v.pos, H, 130)) v.seen[T] = M.now;
  }
  /** Its side takes a station faster while it stands there. */
  tug(f) { const T = this.side; return T !== null && !this.ko && Math.abs(this.v) < 3 && this.stations.includes(f) && Math.abs(f.x - this.pos.x) < 34 ? (T ? 3 : -3) : 0; }
  /** Twice a second, from the fleet: everybody hears and sees a train. Who gets on, and who fires rockets at it. */
  watch() {
    const M = this.M, T = this.side; this.seen[0] = this.seen[1] = M.now; if (this.ko || M.over) return; if (T !== null) {
      this.idle = 0; for (const s of M.armies[1 - T]) { if (!s.alive || !(s.rockets > 0) || s.f || s.ride || s.human) continue; const w = pick(this.wagons), p = this.spot(w.i), d = Math.hypot(s.pos.x - p.x, s.pos.z - p.z); if (d > 48 || d < 6 || Math.random() > 0.06) continue; s.rockets--; s.fired = M.now; if (this.far) { if (Math.random() < 0.4 + s.skill * 0.3) { this.at = w.i; this.struck(a.copy(this.pos).sub(s.pos), launcherOf(s).arm, s); } } else this.fleet.on.rocket?.(s, this); }
    } else this.idle += 0.5;
    if (!this.crew.includes(null)) return; const s = M.all.find((o) => o.alive && !o.human && !o.ride && !o.steve && !o.squad.leader && (T === null || o.team === T) && M.now - (o.got ?? -99) > 25 && this.reach(o.pos) < (o.f ? 7 : 40)); if (s) { this.board(s); return; }
    // Nobody around: the side that holds the nearest station sends a crew, and fills empty places while the infantry wagon stands.
    if ((this.call = (this.call ?? 14) - 0.5) > 0) return; this.call = 12; const f = [...this.stations].sort((p, q) => Math.abs(p.x - this.pos.x) - Math.abs(q.x - this.pos.x))[0], t = T ?? f?.owner ?? -1; if (t < 0 || (T !== null && !this.works(MEN)) || (T === null && this.idle < (M.all.some((o) => o.human && o.alive && Math.hypot(o.pos.x - this.pos.x, o.pos.z - this.pos.z) < 70) ? 60 : 20))) return; this.home = t; this.fleet.enlist(this, this.crew.filter((q) => !q).length); this.home = -1;
  }
  /** The infantry wagon is a place to come back to. */
  get door() { const p = this.spot(MEN); return { kind: 'wagon', g: this, name: this.K.name, x: p.x, z: p.z + 3, ok: this.works(MEN) }; }
  hurtFor(s) { return !this.ko && this.hp < this.K.hp && this.side === s.team && Math.abs(this.v) < 1.2; }
  /** For friends online. */
  pack(w) { w.u8(this.ko); for (const o of this.wagons) w.u8((o.hp / o.max) * 127 + (o.broke ? 128 : 0)); }
  static unpack(r) { return [r.u8(), ...WAGONS.map(() => r.u8())]; }
  take(n) { if (!n) return; const was = this.wagons.map((w) => w.broke); this.ko = n[0]; this.wagons.forEach((w, i) => { w.hp = ((n[i + 1] & 127) / 127) * w.max; w.broke = n[i + 1] > 127; if (w.broke && !was[i]) this.fleet.on.broke?.(this, w, null); }); }
}
MAKERS.train = Train;

// The shadow of a wagon comes from this plain shape: the real one has 16,000 triangles, and nobody can tell from its shadow.
const SHADE = (() => { const g = new THREE.CylinderGeometry(0.8, 1.35, 1, 4, 1).rotateY(Math.PI / 4).scale(1, 1.7, 3.45 / 0.95).translate(0, 1.45, 0); g.computeBoundingSphere(); return g; })(), DARK = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
/** What you see of it: six hulls, turning tops, smoke from what is broken. `mesh`, `riders` and the rest are the ones of any vehicle. */
export const trainBody = (Body, paint) => class extends Body {
  constructor(garage, v) {
    super(garage, v, true); const F = garage.parts; this.hull.visible = false; this.cars = v.wagons.map((w) => { const U = { burn: { value: 0 }, floorY: { value: 0 }, grime: { value: 0 } }, mat = paint(U), mesh = (n) => { const m = new THREE.Mesh(F[n], mat); m.receiveShadow = true; m.matrixAutoUpdate = false; this.root.add(m); return m; }, shade = () => { const m = new THREE.Mesh(SHADE, DARK); m.castShadow = true; m.matrixAutoUpdate = false; this.root.add(m); return m; }, S = v.K.seats.findIndex((s) => s.wagon === w.i && (s.top || s.flak)); return { w, U, shade: shade(), hull: mesh(`Train_${w.hull}`), S, tops: S < 0 ? (w.i === HEAD ? [mesh('Train_Dome')] : []) : (v.K.seats[S].top || []).map((n) => mesh(`Train_${n}`)), flak: S >= 0 && v.K.seats[S].flak ? ['Hull', 'Turret', 'Gun'].map((n) => mesh(`Flak_${n}`)) : null }; }); this.gap = 0;
  }
  blow() {}
  clean() { super.clean(); for (const o of this.cars || []) o.U.burn.value = 0; }
  update(dt) {
    const v = this.v, P = this.garage.fx.P, set = (m, M) => { m.matrix.copy(M); m.matrixWorldNeedsUpdate = true; }; this.root.visible = true;
    for (const o of this.cars) {
      const w = o.w, S = o.S < 0 ? null : v.K.seats[o.S], g = o.S < 0 ? null : v.mounts[o.S]; o.U.floorY.value = v.pos.y; o.U.burn.value = damp(o.U.burn.value, w.broke || v.ko ? 0.75 : 0, 2, dt); if (w.back) set(o.hull, m1.makeRotationY(Math.PI).premultiply(w.m)); else set(o.hull, w.m); set(o.shade, w.m);
      if (!S) { for (const t of o.tops) set(t, m1.makeTranslation(0, 2.37, 0).premultiply(w.m)); }
      else if (o.flak) { const up = 2.5; set(o.flak[0], m1.makeTranslation(0, up, 0).premultiply(w.m)); m1.compose(a.set(0, up + 0.5, 0), q1.setFromAxisAngle(b.set(0, 1, 0), g.yaw), c).premultiply(w.m); set(o.flak[1], m1); m1.compose(post(S, g.yaw, a), q1.setFromEuler(e1.set(g.pitch, g.yaw, 0)), c).premultiply(w.m); set(o.flak[2], m1); (v.gunQ ||= new THREE.Quaternion()).setFromRotationMatrix(m1); }
      else { m1.compose(a.set(0, 2.37, 0), q1.setFromAxisAngle(b.set(0, 1, 0), g.yaw), c).premultiply(w.m); set(o.tops[0], m1); if (o.tops[1]) set(o.tops[1], m2.compose(a.set(0, 0.36, -0.97 + (g.kick || 0) * 0.3), q1.setFromAxisAngle(b.set(1, 0, 0), g.pitch), c).premultiply(m1)); }
      if ((w.broke || w.hp < w.max * 0.45 || v.ko) && Math.random() < dt * (w.broke ? 9 : 4)) { const k = rand(0.05, 0.14), p = a.set(rand(-0.9, 0.9), 2.4, rand(-2.4, 2.4)).applyMatrix4(w.m).clone(); P.add({ p, v: V(rand(-0.2, 0.5), rand(1.4, 3), rand(-0.3, 0.3)), life: rand(1.6, 3.4), size: [0.5, rand(1.8, 3.2)], col: [k, k, k], alpha: 0.45, spr: 5 + ((Math.random() * 3) | 0), drag: 0.6, fadeIn: 0.1, spin: rand(-0.4, 0.4) }); if (w.broke && Math.random() < 0.4) P.add({ p: p.clone(), v: V(0, rand(1, 2), 0), life: rand(0.3, 0.6), size: [0.7, 0.2], col: [2.4, 0.9, 0.1], spr: 8, add: 0.4, alpha: 0.9 }); }
    }
    if (v.driver && !v.ko && Math.random() < dt * (3 + Math.abs(v.v))) P.add({ p: a.set(0.9, 2.5, 3).applyMatrix4(v.wagons[HEAD].m).clone(), v: V(v.v * 0.5, rand(1, 2), rand(-0.2, 0.2)), life: rand(0.9, 1.8), size: [0.25, rand(0.9, 1.5)], col: [0.2, 0.2, 0.2], alpha: 0.25, spr: 5 + ((Math.random() * 3) | 0), drag: 1, fadeIn: 0.1 });
    if (Math.abs(v.v) > 3 && Math.random() < dt * 26) { const way = Math.sign(v.v), w = rand(0.75, 0.98); P.add({ p: V(v.pos.x + way * v.K.long + rand(-1, 1), v.pos.y + 0.2, v.pos.z + rand(-1.6, 1.6)), v: V(v.v * 0.6, rand(1, 3.4), rand(-3.5, 3.5)), life: rand(0.5, 1.1), size: [0.4, rand(1, 1.9)], col: [w, w, w * 1.05], alpha: 0.5, spr: 5 + ((Math.random() * 3) | 0), drag: 1.4, fadeIn: 0.06 }); }
    this.people(dt);
  }
};
