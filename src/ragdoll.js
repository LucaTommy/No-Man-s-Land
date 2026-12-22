import * as THREE from 'three';
import { terrain } from './ground.js';
import { V, rand, frameQuat } from './math.js';

const JOINTS = { H: 'Hips', N: 'Neck', LS: 'LeftArm', LE: 'LeftForeArm', LW: 'LeftHand', RS: 'RightArm', RE: 'RightForeArm', RW: 'RightHand', LH: 'LeftUpLeg', LK: 'LeftLeg', LF: 'LeftFoot', RH: 'RightUpLeg', RK: 'RightLeg', RF: 'RightFoot' };
const STICKS = ['H N', 'N LS', 'N RS', 'LS RS', 'H LH', 'H RH', 'LH RH', 'LS LH', 'RS RH', 'LS RH', 'RS LH', 'H LS', 'H RS', 'N T', 'LS LE', 'LE LW', 'RS RE', 'RE RW', 'LH LK', 'LK LF', 'RH RK', 'RK RF'].map((s) => s.split(' '));
const APART = [['T', 'LS', 0.2], ['T', 'RS', 0.2], ['T', 'H', 0.55], ['LS', 'LW', 0.2], ['RS', 'RW', 0.2], ['LH', 'LF', 0.42], ['RH', 'RF', 0.42], ['LK', 'RK', 0.12], ['LF', 'RF', 0.12], ['LK', 'N', 0.35], ['RK', 'N', 0.35]];
const RAD = { H: 0.12, N: 0.1, T: 0.1, LS: 0.09, RS: 0.09 };
const d = V(), up1 = V(), q = new THREE.Quaternion(), STEP = 1 / 90;

/** Verlet body that takes over the skeleton on death: joints are points, bones are sticks. */
export class Ragdoll {
  constructor(char, solids, vel) {
    this.char = char; this.solids = solids; this.p = {}; this.t = 0; this.acc = 0; this.still = 0;
    const B = char.bones; char.root.updateMatrixWorld(true);
    for (const k in JOINTS) this.p[k] = { x: B[JOINTS[k]].getWorldPosition(V()) };
    this.p.T = { x: B.Head.getWorldPosition(V()).add(V(0, 0.14, 0).applyQuaternion(B.Head.getWorldQuaternion(q).multiply(char.rest.Head.quat.clone().invert()))) };
    for (const k in this.p) { const j = this.p[k]; j.r = RAD[k] || 0.055; j.o = j.x.clone().addScaledVector(vel, -STEP); }
    this.len = STICKS.map(([a, b]) => this.p[a].x.distanceTo(this.p[b].x));
    const k = (n) => frameQuat(V(0, 1, 0), V(1, 0, 0)).invert().multiply(char.rest[n].quat);
    this.k = { Hips: k('Hips'), Spine2: k('Spine2'), Head: k('Head') };
  }

  /** Shove the body: everything moves a little, the joints near `at` a lot. */
  push(at, dir, speed) {
    for (const k in this.p) { const j = this.p[k], w = at ? Math.exp(-j.x.distanceToSquared(at) * 7) : 1; j.o.addScaledVector(dir, -speed * STEP * (0.3 + 0.7 * w)); }
  }
  blast(at, speed) {
    for (const k in this.p) { const j = this.p[k]; d.subVectors(j.x, at); const l = d.length(); d.y += 0.7; d.normalize(); j.o.addScaledVector(d, (-speed * STEP * rand(0.8, 1.2)) / (0.6 + l * 0.5)); }
    this.still = 0;
  }

  /** Tumbling: the upper body goes over the hips. */
  spin(w, dir) { const H = this.p.H.x; for (const k in this.p) { const j = this.p[k]; d.copy(dir).multiplyScalar((j.x.y - H.y) * w); d.y -= (j.x.x - H.x) * dir.x * w + (j.x.z - H.z) * dir.z * w; j.o.addScaledVector(d, -STEP); } }
  /** Round its own axis, as when a shoulder is hit. */
  turn(w) { const H = this.p.H.x; for (const k in this.p) { const j = this.p[k], x = j.x.x - H.x, z = j.x.z - H.z; j.o.x -= z * w * STEP; j.o.z += x * w * STEP; } }
  /** The last step: for `T` seconds the legs still carry some of the weight, less and less. `mode`: 'clutch' hands go to the wound, 'burn' they
   *  beat about, 'drop' the knees just give way. `v`: how fast it staggers along `dir`. */
  hold(o) { const g = terrain.at(this.p.H.x.x, this.p.H.x.z); this.last = { ...o, t: 0, h: this.p.H.x.y - g, n: this.p.N.x.y - this.p.H.x.y, sway: rand(6), s: rand(-1, 1) }; }
  carry() {
    const L = this.last, P = this.p, k = 1 - (L.t += STEP) / L.T; if (k <= 0) { this.last = null; const a = rand(6.28), w = L.mode === 'drop' ? 0.7 : 1; for (const n of ['N', 'T', 'LS', 'RS']) P[n].o.addScaledVector(d.set(L.dir.x * w + Math.cos(a) * 0.7, 0.1, L.dir.z * w + Math.sin(a) * 0.7).normalize(), -3.3 * STEP); return; } const H = P.H, N = P.N, g = terrain.at(H.x.x, H.x.z), f = L.k * Math.min(1, k * 1.8), h = g + L.h * (L.mode === 'drop' ? 0.35 + 0.65 * k : 0.62 + 0.38 * k);
    const up = Math.max(0, h - H.x.y) * 0.16 * f, un = Math.max(0, h + L.n * (0.75 + 0.25 * k) - N.x.y) * 0.16 * f; for (const [j, u] of [[H, up], [N, un], [P.LH, up], [P.RH, up], [P.LS, un], [P.RS, un]]) { j.x.y += u; j.o.y += u * 0.96; }
    const s = Math.sin(L.t * 9 + L.sway) * 0.35, go = L.v * STEP * k, mx = (L.dir.x - L.dir.z * s) * go, mz = (L.dir.z + L.dir.x * s) * go; for (const j of [H, N, P.LH, P.RH, P.LS, P.RS, P.T]) { j.x.x += mx; j.x.z += mz; j.o.x += mx; j.o.z += mz; } const foot = Math.sin(L.t * 9 + L.sway) > 0 ? ['LF', 'LK'] : ['RF', 'RK']; for (const n of foot) { const j = P[n]; j.x.x += mx * 2; j.x.z += mz * 2; j.o.x += mx * 2; j.o.z += mz * 2; if (n[1] === 'F' && L.v) { j.x.y += 0.0025; j.o.y += 0.002; } }
    if (L.mode === 'clutch') { d.subVectors(P.LS.x, P.RS.x).cross(up1.subVectors(N.x, H.x)).normalize().multiplyScalar(0.2).add(H.x).lerp(N.x, 0.55); for (const [n, w] of [['LW', 0.05], ['RW', 0.035]]) { const j = P[n]; up1.subVectors(d, j.x).multiplyScalar(w * f); j.x.add(up1); j.o.addScaledVector(up1, 0.9); } }
    if (L.mode === 'burn') for (const n of ['LW', 'RW', 'LE', 'RE']) P[n].o.add(up1.set(rand(-1, 1), rand(-1.2, 0.6), rand(-1, 1)).multiplyScalar(0.012));
  }

  update(dt) {
    if (this.still > 0.7) return;
    this.acc += Math.min(dt, 0.05); this.t += dt;
    const P = this.p; let moved = 0, n = 0;
    while (this.acc >= STEP) {
      this.acc -= STEP; n++; if (this.last) this.carry();
      for (const k in P) {
        const j = P[k]; d.subVectors(j.x, j.o).multiplyScalar(0.994); if (d.length() > 0.16) d.setLength(0.16);
        j.o.copy(j.x); j.x.add(d); j.x.y -= 9.8 * STEP * STEP; moved += d.length();
      }
      for (let it = 0; it < 6; it++) {
        STICKS.forEach(([a, b], i) => { const A = P[a].x, C = P[b].x; d.subVectors(C, A); const l = d.length() || 1e-4; d.multiplyScalar(((l - this.len[i]) / l) * 0.5); A.add(d); C.sub(d); });
        for (const [a, b, m] of APART) { const A = P[a].x, C = P[b].x; d.subVectors(C, A); const l = d.length() || 1e-4; if (l < m) { d.multiplyScalar(((l - m) / l) * 0.5); A.add(d); C.sub(d); } }
        for (const k in P) this.hit(P[k]);
      }
    }
    if (n) this.still = moved / n / 15 < 0.0016 && this.t > 0.6 ? this.still + dt : 0;
    this.pose();
  }

  hit(j) {
    const gy = terrain.at(j.x.x, j.x.z) + j.r; if (j.x.y < gy) { if (j === this.p.H || j === this.p.N || j === this.p.T) this.thud = Math.max(this.thud || 0, (j.o.y - j.x.y) / STEP); j.x.y = gy; j.o.x += (j.x.x - j.o.x) * 0.12; j.o.z += (j.x.z - j.o.z) * 0.12; }
    for (const b of this.solids.near?.(j.x.x, j.x.z, j.r) || this.solids.list) {
      const top = b.h + (b.y || 0); if (!b.on || j.x.y > top + j.r) continue;
      const rx = j.x.x - b.x, rz = j.x.z - b.z; if (rx * rx + rz * rz > (b.r + j.r) ** 2) continue;
      const lx = rx * b.c - rz * b.s, lz = rx * b.s + rz * b.c, px = b.hw + j.r - Math.abs(lx), pz = b.hd + j.r - Math.abs(lz), py = top + j.r - j.x.y;
      if (px <= 0 || pz <= 0) continue;
      if (py < px && py < pz) { j.x.y += py; continue; }
      const mx = px < pz ? Math.sign(lx || 1) * px : 0, mz = px < pz ? 0 : Math.sign(lz || 1) * pz;
      j.x.x += mx * b.c + mz * b.s; j.x.z += -mx * b.s + mz * b.c;
    }
  }

  pose() {
    const c = this.char, B = c.bones, P = this.p, at = (k) => P[k].x, sub = (a, b) => at(a).clone().sub(at(b));
    const up = sub('N', 'H'), wide = sub('LS', 'RS'), low = sub('LH', 'RH');
    for (const n of ['Spine', 'Spine1', 'Neck', 'LeftShoulder', 'RightShoulder', 'LeftHand', 'RightHand', 'LeftFoot', 'RightFoot']) B[n].quaternion.copy(c.rest[n].local);
    c.setWorldQuat(B.Hips, frameQuat(up, low).multiply(this.k.Hips));
    B.Hips.position.copy(B.Hips.parent.worldToLocal(at('H').clone())); B.Hips.updateMatrixWorld(true);
    c.setWorldQuat(B.Spine2, frameQuat(up, wide).multiply(this.k.Spine2));
    c.setWorldQuat(B.Head, frameQuat(sub('T', 'N'), wide).multiply(this.k.Head));
    const fwd = wide.clone().cross(up).normalize();                       // out of the chest
    for (const [chain, a, m, e, s] of [[c.armL, 'LS', 'LE', 'LW', -1], [c.armR, 'RS', 'RE', 'RW', -1], [c.legL, 'LH', 'LK', 'LF', 1], [c.legR, 'RH', 'RK', 'RF', 1]]) {
      const ax = sub(e, a).normalize(), bend = sub(m, a); bend.addScaledVector(ax, -bend.dot(ax));
      const pole = bend.multiplyScalar(6).addScaledVector(fwd, s * 0.25);
      c.setWorldQuat(chain[0].bone, frameQuat(sub(m, a), pole).multiply(chain[0].k));
      c.setWorldQuat(chain[1].bone, frameQuat(sub(e, m), pole).multiply(chain[1].k));
    }
  }
}
