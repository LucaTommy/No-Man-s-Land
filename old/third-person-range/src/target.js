import * as THREE from 'three';
import { V, Spring, clamp } from './math.js';

const PIVOT = 0.2;

/** The training dummy: a body on a springy post that reacts to where it is hit, and can be floored. */
export class Dummy {
  constructor(scene, props) {
    this.group = new THREE.Group(); this.pivot = new THREE.Group(); this.pivot.position.y = PIVOT;
    const base = props.getObjectByName('DummyBase'), body = props.getObjectByName('DummyBody');
    body.position.set(0, -PIVOT, 0); base.position.set(0, 0, 0); this.pivot.add(body); this.group.add(base, this.pivot); scene.add(this.group);
    this.meshes = []; this.group.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; this.meshes.push(o); } });
    // The painted bullseye is the red/white faces on the chest: measure it rather than hard-coding it.
    body.traverse((o) => { if (o.isMesh && /_Red$/.test(o.material.name)) { o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox; this.bull = b.getCenter(V()); this.bullR = (b.max.x - b.min.x) / 2; } });
    this.tx = new Spring(95, 4.2); this.tz = new Spring(95, 4.2); this.ty = new Spring(70, 3.6);
    this.max = 700; this.hp = this.max; this.state = 'up'; this.t = 0; this.fall = 0; this.fv = 0; this.fallDir = V(0, 0, 1);
    this.baseMeshes = new Set(); base.traverse((o) => this.baseMeshes.add(o)); this.slide = null;
  }
  place(z) { this.group.position.set(0, 0, z); this.group.updateMatrixWorld(true); }
  /** Glide to a new range instead of popping. */
  moveTo(z) { this.slide = z; }

  zone(hit) {
    if (this.baseMeshes.has(hit.object)) return 'stand';
    const l = this.pivot.worldToLocal(hit.point.clone()); l.y += PIVOT;
    if (l.y > 1.53) return 'head';
    if (l.y < 0.62) return 'stand';
    return l.z > 0.02 && Math.hypot(l.x - this.bull.x, l.y - this.bull.y) < this.bullR ? 'bull' : 'body';
  }

  impulse(point, dir, power) {
    const l = this.pivot.worldToLocal(point.clone()), arm = clamp(l.y, 0.1, 1.8);
    const d = dir.clone().applyQuaternion(this.group.getWorldQuaternion(new THREE.Quaternion()).invert());
    this.tx.v += d.z * arm * power; this.tz.v -= d.x * arm * power; this.ty.v += clamp(l.x * d.z * -9 * power, -9, 9) * -1;
  }
  damage(n, dir) { if (this.state !== 'up') return false; this.hp -= n; if (this.hp <= 0) { this.floor(dir); return true; } return false; }
  floor(dir) { this.state = 'falling'; this.t = 0; this.fallDir.set(dir.x, 0, dir.z).normalize(); this.fall = Math.max(0.05, Math.abs(this.tx.x) * 0.5); this.fv = 2.6; this.bounced = 0; }

  update(dt, onThud, onUp) {
    if (this.slide !== null) { const z = this.group.position.z, d = this.slide - z, s = Math.sign(d) * Math.min(Math.abs(d), 22 * dt); this.group.position.z += s; this.tx.v += Math.sign(d) * -2.2 * dt; if (Math.abs(d) < 0.01) { this.group.position.z = this.slide; this.slide = null; } }
    const lim = 0.6; for (const s of [this.tx, this.tz, this.ty]) { s.update(dt); if (Math.abs(s.x) > lim) { s.x = Math.sign(s.x) * lim; s.v *= -0.25; } }
    this.t += dt; const FLAT = 1.46;
    if (this.state === 'falling') {
      this.fv += Math.sin(Math.max(0.12, this.fall)) * 9.5 * dt; this.fall += this.fv * dt;
      if (this.fall >= FLAT) { this.fall = FLAT; if (this.fv > 0.8) { onThud(this.fv, this.bounced++); this.fv *= -0.28; } else { this.fv = 0; this.state = 'down'; this.t = 0; } }
    } else if (this.state === 'down' && this.t > 1.5) { this.state = 'rising'; this.t = 0; }
    else if (this.state === 'rising') {
      const k = Math.min(1, this.t / 0.55), e = 1 - Math.pow(1 - k, 3); this.fall = FLAT * (1 - e);
      if (k >= 1) { this.state = 'up'; this.fall = 0; this.hp = this.max; const f = this.fallDir; this.tx.v -= f.z * 3.2; this.tz.v += f.x * 3.2; onUp(); }
    }
    const q = new THREE.Quaternion().setFromAxisAngle(V(this.fallDir.z, 0, -this.fallDir.x), this.fall);
    this.pivot.quaternion.setFromEuler(new THREE.Euler(this.tx.x, this.ty.x, this.tz.x)).premultiply(q);
    this.group.updateMatrixWorld(true);
  }
}
