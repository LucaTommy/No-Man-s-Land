import * as THREE from 'three';
import { terrain } from './ground.js';
import { V, rand, frameQuat } from './math.js';

const JOINTS = { H: 'Hips', N: 'Neck', LS: 'LeftArm', LE: 'LeftForeArm', LW: 'LeftHand', RS: 'RightArm', RE: 'RightForeArm', RW: 'RightHand', LH: 'LeftUpLeg', LK: 'LeftLeg', LF: 'LeftFoot', RH: 'RightUpLeg', RK: 'RightLeg', RF: 'RightFoot' };
const STICKS = ['H N', 'N LS', 'N RS', 'LS RS', 'H LH', 'H RH', 'LH RH', 'LS LH', 'RS RH', 'LS RH', 'RS LH', 'H LS', 'H RS', 'N T', 'LS LE', 'LE LW', 'RS RE', 'RE RW', 'LH LK', 'LK LF', 'RH RK', 'RK RF'].map((s) => s.split(' '));
const APART = [['T', 'LS', 0.2], ['T', 'RS', 0.2], ['T', 'H', 0.55], ['LS', 'LW', 0.2], ['RS', 'RW', 0.2], ['LH', 'LF', 0.42], ['RH', 'RF', 0.42], ['LK', 'RK', 0.12], ['LF', 'RF', 0.12], ['LK', 'N', 0.35], ['RK', 'N', 0.35]];
const RAD = { H: 0.12, N: 0.1, T: 0.1, LS: 0.09, RS: 0.09 };
const d = V(), q = new THREE.Quaternion(), STEP = 1 / 90;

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

  update(dt) {
    if (this.still > 0.7) return;
    this.acc += Math.min(dt, 0.05); this.t += dt;
    const P = this.p; let moved = 0, n = 0;
    while (this.acc >= STEP) {
      this.acc -= STEP; n++;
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
    const gy = terrain.at(j.x.x, j.x.z) + j.r; if (j.x.y < gy) { j.x.y = gy; j.o.x += (j.x.x - j.o.x) * 0.12; j.o.z += (j.x.z - j.o.z) * 0.12; }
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
