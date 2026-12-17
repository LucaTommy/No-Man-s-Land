import * as THREE from 'three';
import { V, lerp, smooth, frameQuat } from './math.js';

const UP = V(0, 1, 0);
const PALM_F = 0.085, PALM_P = 0.036;          // wrist -> centre of a closed hand
const R = (F, P, grip = 0.6) => ({ F, P, grip });

/** Turns anchor names used by the reload tracks ("mag", "charge", "pouch"...) into wrist targets. */
export class Hands {
  constructor(char) { this.char = char; this.gun = null; this.aim = 0; }

  /** Contact point and palm directions for a named anchor, in gun space. */
  contact(name) {
    const g = this.gun, D = g.def, at = (p, off, h) => ({ c: g.partPoint(p, off), ...h });
    const mag = D.magPart && g.part(D.magPart);
    switch (name) {
      case 'grip': return at(null, D.rhand.at, D.rhand);
      case 'mag': {
        const c = mag.center;
        if (D.reload === 'pistol') return at(D.magPart, [c.x, c.y - 0.035, c.z + 0.02], R([0.45, 0.35, -0.8], [0.15, 1, 0.2], 0.7));
        if (D.reload === 'belt') return at(D.magPart, [c.x - 0.01, -0.12, c.z], R([0.75, 0.05, -0.65], [0.05, 1, 0], 0.35));
        if (D.reload === 'rocket') return at(D.magPart, [0, -0.02, -0.06], R([0.6, 0.15, -0.75], [0.1, 1, 0], 0.8));
        return at(D.magPart, [c.x, c.y - 0.025, c.z + 0.008], R([0.2, 0.15, -0.95], [1, 0.1, 0.15], 0.95));
      }
      case 'charge': return at(D.chargePart, D.chargeHand.off, { ...D.chargeHand, grip: 0.8 });
      case 'slap': { const h = at(D.chargePart, D.chargeHand.off, { ...D.chargeHand, grip: 0.1 }); h.c.y += 0.13; h.c.x -= 0.03; return h; }
      case 'port': case 'portIn': {
        const out = name === 'port' ? 0.055 : 0.012, p = D.port;
        return p[0] > 0.01
          ? at(null, [p[0] + out, p[1] - 0.02, p[2]], R([0.75, 0.5, -0.4], [-0.6, 0.7, -0.2], 0.55))
          : at(null, [p[0], p[1] - out, p[2]], R([0.45, 0.45, -0.75], [0.1, 0.9, -0.35], 0.5));
      }
      case 'cyl': return at('Cylinder', [-0.012, -0.012, 0], R([0.35, 0.5, -0.8], [0.9, 0.2, 0.2], 0.6));
      case 'cylBack': return at('Cylinder', [-0.005, 0, 0.05], R([0.3, 0.85, -0.25], [0.15, 0.1, -1], 0.5));
      case 'breech': return at('Barrel_Hinge', [0, 0.045, 0.1], R([0.5, 0.55, -0.6], [0.1, 0.3, -1], 0.6));
      case 'breechIn': return at('Barrel_Hinge', [0, 0.04, 0.045], R([0.5, 0.55, -0.6], [0.1, 0.3, -1], 0.5));
      case 'cover': return at('Top_Cover', [-0.01, 0.045, 0.23], R([0.75, -0.1, -0.6], [0.1, -1, 0], 0.4));
      case 'feed': return at(null, [-0.02, 0.1, 0.05], R([0.8, -0.2, -0.55], [0.1, -1, 0], 0.3));
      case 'rcharge': return at('Charging_Handle', [0.025, 0, 0], R([-0.15, 0.1, -1], [-0.9, -0.3, 0.2], 0.7));
      case 'lever': return at('Lever', [0, -0.018, 0.11], { ...D.rhand, F: [-0.05, -0.2, -1] });
      case 'bolt': return at('Bolt', D.boltAt || [0.045, -0.032, -0.002], R([-0.35, 0.35, -0.85], [-0.75, -0.45, -0.35], 0.75));
      default: return at(D.lhand.part, D.lhand.at, D.lhand);       // "hg": the support hand's home
    }
  }

  /** World position of the ammo pouch on the belt (rockets come from the back). */
  pouch() {
    const far = this.gun.def.reload === 'rocket';
    return this.char.bones.Hips.getWorldPosition(V()).add(V(far ? 0.34 : 0.2, far ? 0.16 : 0.02, far ? 0.02 : 0.13).applyAxisAngle(UP, this.char.hips));
  }

  /** Wrist target { pos, quat, grip } in world space. */
  target(name, side) {
    const G = this.gun.group;
    if (name === 'free') {                       // whatever the body animation is doing
      const f = this.char.free[side], k = (side === 'L' ? this.char.armL : this.char.armR)[2].k;
      return { pos: f.pos.clone(), quat: f.quat.clone().multiply(k.clone().invert()), grip: 0.35 };
    }
    if (name === 'cock' || name === 'toss') {    // arm back behind the ear, then thrown through
      const q = new THREE.Quaternion().setFromAxisAngle(UP, this.aim), back = name === 'cock', at = (a) => V(...a).applyQuaternion(q);
      const pos = this.char.bones.LeftArm.getWorldPosition(V()).add(at(back ? [0.16, 0.24, -0.2] : [-0.1, 0.16, 0.46]));
      return { pos, quat: frameQuat(at(back ? [0.05, 0.9, -0.4] : [0, 0.1, 1]), at(back ? [0, 0.4, 0.9] : [0, -1, 0.1])), grip: back ? 0.9 : 0.1 };
    }
    if (name === 'guard') {                      // free hand up in front of the chest, next to a knife
      const q = new THREE.Quaternion().setFromAxisAngle(UP, this.aim), at = (a) => V(...a).applyQuaternion(q);
      return { pos: this.char.bones.LeftArm.getWorldPosition(V()).add(at([-0.06, -0.17, 0.3])), quat: frameQuat(at([-0.55, 0.62, 0.55]), at([-0.6, -0.5, -0.1])), grip: 0.55 };
    }
    if (name === 'wall') {                       // palm on the charge, on the wall
      const { p, n } = this.spot, F = V(0, 1, 0), P = n.clone().negate(), s = this.char.bones.LeftArm.getWorldPosition(V()), to = p.clone().addScaledVector(n, 0.12).setY(p.y - 0.06).sub(s), l = to.length(); if (l > 0.56) to.multiplyScalar(0.56 / l);
      return { pos: s.add(to), quat: frameQuat(F, P), grip: 0.35 };
    }
    if (name === 'vest') {                       // flat hand on the front of the chest
      const q = new THREE.Quaternion().setFromAxisAngle(UP, this.aim), at = (a) => V(...a).applyQuaternion(q);
      return { pos: this.char.bones.Spine2.getWorldPosition(V()).add(at([0.1, -0.08, 0.24])), quat: frameQuat(at([-0.8, 0.25, -0.1]), at([0, 0, -1])), grip: 0.3 };
    }
    if (name === 'pouch') {
      const q = new THREE.Quaternion().setFromAxisAngle(UP, this.char.hips), far = this.gun.def.reload === 'rocket';
      const F = V(0.1, -0.8, far ? -0.3 : 0.45).applyQuaternion(q), P = V(-1, 0, 0).applyQuaternion(q);
      return { pos: this.pouch().addScaledVector(F, -0.07), quat: frameQuat(F, P), grip: 0.7 };
    }
    const h = this.contact(name), F = V(...h.F).normalize(), P = V(...h.P);
    P.addScaledVector(F, -P.dot(F)).normalize();
    const pos = h.c.addScaledVector(F, -PALM_F).addScaledVector(P, -PALM_P).applyMatrix4(G.matrixWorld);
    if (name === 'hg') {                         // long gun, short arm: hold it a little further back rather than float off it
      const arm = this.char.armL, d = pos.clone().sub(arm[0].bone.getWorldPosition(V())), z = V(0, 0, 1).applyQuaternion(G.quaternion), R = arm[0].len + arm[1].len + 0.005, b = d.dot(z), q = d.lengthSq() - R * R;
      if (q > 0 && b < 0) pos.addScaledVector(z, Math.min(0.2, b * b > q ? -b - Math.sqrt(b * b - q) : -b));
    }
    return { pos, quat: frameQuat(F, P).premultiply(G.quaternion), grip: h.grip };
  }

  mix(a, b, s) {
    if (s <= 0) return a; if (s >= 1) return b;
    return { pos: a.pos.lerp(b.pos, s), quat: a.quat.slerp(b.quat, s), grip: lerp(a.grip, b.grip, s) };
  }

  track(keys, t, side) {
    if (t <= keys[0][0]) return this.target(keys[0][1], side);
    for (let i = 1; i < keys.length; i++) {
      if (t >= keys[i][0]) continue;
      const [t0, a] = keys[i - 1], [t1, b] = keys[i];
      if (a === b) return this.target(a, side);
      const s = smooth((t - t0) / (t1 - t0)), h = this.mix(this.target(a, side), this.target(b, side), s);
      // Travel round the gun instead of through it.
      h.pos.addScaledVector(V(side === 'L' ? -1 : 1, -0.4, 0).applyQuaternion(this.gun.group.quaternion), Math.sin(s * Math.PI) * 0.035);
      return h;
    }
    return this.target(keys[keys.length - 1][1], side);
  }
}
