import * as THREE from 'three';
import { V, kf, clamp01 } from './math.js';

const m4 = new THREE.Matrix4();

/** One Arsenal gun: articulated parts by short name, sockets, and the poses the reload tracks refer to. */
export class Gun {
  constructor(def, gltf, anisotropy) {
    this.def = def; this.group = new THREE.Group(); const model = gltf.scene.clone(); this.group.add(model);
    this.parts = {}; this.sockets = {};
    const prefix = `gun_${def.id}_`;
    model.traverse((o) => {
      if (o.name.startsWith('Socket_')) this.sockets[o.name.slice(7)] = o.position.clone();
      else if (o.name.startsWith(prefix)) { const n = o.name.slice(prefix.length); if (!/_\d+$/.test(n) || !this.parts[n.replace(/_\d+$/, '')]) this.parts[n] = this.parts[n] || { node: o, pos: o.position.clone(), quat: o.quaternion.clone(), center: V() }; }
      if (o.isMesh) {
        o.castShadow = true; o.receiveShadow = true;
        for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap']) if (o.material[k]) o.material[k].anisotropy = anisotropy;
        o.material.envMapIntensity = 2.1;
        if (/glass/i.test(o.name + o.material.name)) { o.material.transparent = true; o.castShadow = false; }
      }
    });
    if (def.turned) this.parts[def.turned].node.scale.x = -1;      // its handle is on the left: over to the right hand
    this.group.updateMatrixWorld(true);
    for (const n in this.parts) new THREE.Box3().setFromObject(this.parts[n].node).getCenter(this.parts[n].center).sub(this.parts[n].pos);
    // Outline of everything behind the trigger plus the magazine, used to rest the gun against the body.
    const out = {}; this.rim = []; model.updateMatrixWorld(true);
    model.traverse((o) => {
      if (!o.isMesh) return; const pos = o.geometry.attributes.position, p = V(), step = Math.max(1, Math.floor(pos.count / 1500));
      for (let i = 0; i < pos.count; i += step) {
        p.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); const b = Math.round(p.z / 0.06);
        for (const [k, v] of [['t', p.y], ['b', -p.y], ['l', -p.x], ['r', p.x]]) if (!(out[b + k]?.v >= v)) out[b + k] = { v, p: p.clone() };
      }
    });
    for (const k in out) if (out[k].p.z > -0.12) this.rim.push(out[k].p);
    this.ammo = def.mag; this.slide = 0; this.sinceShot = 9; this.cyl = 0; this.cylTarget = 0; this.locked = false; this.loaded = true;
    this.heat = 0;
  }

  part(n) { return this.parts[n]; }

  offset(n, v) {
    const p = this.parts[n]; if (!p || !v) return;
    p.node.position.x += v[0]; p.node.position.y += v[1]; p.node.position.z += v[2];
    p.node.rotation.x += v[3]; p.node.rotation.y += v[4]; p.node.rotation.z += v[5];
  }

  /** Gun-space position of a point given relative to a (possibly moving) part. */
  partPoint(n, off, out = V()) {
    const p = this.parts[n]; out.set(off[0], off[1], off[2]);
    return p ? out.applyMatrix4(m4.compose(p.node.position, p.node.quaternion, p.node.scale)) : out;
  }

  /** Reset every part, then layer trigger / action / reload motion on top. `tracks` is a list of [track, time]. */
  pose(dt, trigger, tracks, pouchLocal) {
    const D = this.def;
    for (const n in this.parts) { const p = this.parts[n]; p.node.position.copy(p.pos); p.node.quaternion.copy(p.quat); }
    this.sinceShot += dt; this.heat = Math.max(0, this.heat - dt * 0.55);
    this.offset('Trigger', [0, 0, 0.003 * trigger, 0.28 * trigger, 0, 0]);

    // Reciprocating action: snaps back in ~20 ms, returns under spring.
    if (D.mech.part) {
      const t = this.sinceShot, back = t < 0.022 ? t / 0.022 : Math.max(0, 1 - (t - 0.022) / 0.065);
      const x = this.locked ? 1 : back; this.offset(D.mech.part, [0, 0, D.mech.travel * x, 0, 0, 0]);
    }
    if (D.hammer) { const t = this.sinceShot; this.offset('Hammer', [0, 0, 0, Math.abs(D.hammer) * (t < 0.2 ? Math.sin(clamp01(t / 0.2) * Math.PI) : 0), 0, 0]); }
    if (D.cylinder) { this.cyl += (this.cylTarget - this.cyl) * (1 - Math.exp(-28 * dt)); this.offset('Cylinder', [0, 0, 0, 0, 0, (this.cyl * Math.PI * 2) / D.cylinder]); }

    let ammoShow = this.ammo > 0 || D.cylinder ? 1 : 0, magShow = D.projectile ? (this.loaded ? 1 : 0) : D.clipOnly ? 0 : 1;
    for (const [k, t] of tracks) {
      if (k.parts) for (const n in k.parts) if (k.parts[n].length) this.offset(n, kf(k.parts[n], t));
      if (k.swing) {                                       // revolver crane: cylinder orbits the crane pivot
        const s = kf(k.swing, t) * 1.35, cr = this.parts.Crane, cy = this.parts.Cylinder;
        if (cr && cy) {
          cr.node.rotation.z += s;
          const r = V().copy(cy.pos).sub(cr.pos); const zc = r.z; r.z = 0; r.applyAxisAngle(V(0, 0, 1), s); r.z = zc; cy.node.position.copy(cr.pos).add(r);
        }
      }
      if (k.mag && D.magPart) this.magPose(k, t, pouchLocal);
      if (k.show) magShow = this.stepAt(k.show, t, magShow);
      if (k.ammoShow) ammoShow = this.stepAt(k.ammoShow, t, ammoShow);
    }
    if (D.magPart) this.parts[D.magPart].node.visible = !!magShow;
    const av = this.parts.Ammo_Visible; if (av) av.node.visible = !!ammoShow;
  }

  stepAt(keys, t, v) { for (const [k, x] of keys) if (t >= k) v = x; return v; }

  magPose(k, t, pouch) {
    const D = this.def, p = this.parts[D.magPart], keys = k.mag;
    const at = (n) => {
      if (n === 'seat') return { p: p.pos, r: 0 };
      if (n === 'pouch') return { p: pouch.clone().sub(p.center), r: 0.35 };
      const o = D.magOut || [0, 0, -0.42]; return { p: V(...o).add(p.pos), r: D.magOutRot ? D.magOutRot[0] : 0 };
    };
    let A = keys[0][1], B = A, s = 0;
    if (t >= keys[keys.length - 1][0]) { A = B = keys[keys.length - 1][1]; }
    else for (let i = 1; i < keys.length; i++) if (t >= keys[i - 1][0] && t < keys[i][0]) { A = keys[i - 1][1]; B = keys[i][1]; s = clamp01((t - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0])); s = s * s * (3 - 2 * s); break; }
    const x = at(A), y = at(B);
    p.node.position.lerpVectors(x.p, y.p, s); p.node.rotation.x += x.r + (y.r - x.r) * s;
  }
}
