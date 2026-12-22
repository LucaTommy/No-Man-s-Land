import * as THREE from 'three';
import { Pass } from 'three/addons/postprocessing/Pass.js';
import { V, clamp, clamp01 } from '../math.js';
import { terrain } from '../ground.js';
import { ARMIES } from './guns.js';

// Modern war only: the lasers on the guns and the thermal sight.
// A laser shows where a gun points, yours and everybody else's: it helps you aim and it gives you away. L turns yours off.
// The thermal sight paints the world grey and everything alive or running hot white. It sees through smoke, not through walls,
// and only so far; its battery lasts BATTERY seconds and fills again when it is off.

export const HOT = 3, BATTERY = 14, REFILL = 0.5;            // the layer of things that are warm; seconds of thermal; how fast it charges back
/** Puts a body, a vehicle or a plane among the warm things. */
export function warm(o, k = 1) { o.traverse((m) => { if (m.isMesh) { m.layers.enable(HOT); m.userData.heat = k; } }); return o; }

const MAX = 70, BEAMS = 40, a = V(), d = V(), FWD = V(0, 0, -1);
export class Lasers {
  constructor(scene, solids) {
    this.solids = solids; this.mine = true;
    const g = new THREE.BufferGeometry(); this.pos = new Float32Array(BEAMS * 6); this.col = new Float32Array(BEAMS * 6); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); this.lines.frustumCulled = false; this.lines.renderOrder = 5; scene.add(this.lines);
    const dot = new THREE.SphereGeometry(0.13, 8, 6); this.dots = new THREE.InstancedMesh(dot, new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), BEAMS); this.dots.frustumCulled = false; this.dots.count = 0; this.dots.renderOrder = 5; scene.add(this.dots);
    this.m = new THREE.Matrix4(); this.c = new THREE.Color();
  }
  /** Where a beam from `p` along `d` ends: a wall, a vehicle, the ground, or nowhere. */
  end(p, dir) {
    let far = MAX; const hit = this.solids.ray(p.x, p.y, p.z, dir.x, dir.y, dir.z, MAX); if (hit) far = Math.min(far, hit.distance);
    for (let t = 0.5; t < far; t += t < 8 ? 0.5 : 1.5) { a.copy(p).addScaledVector(dir, t); if (a.y < terrain.at(a.x, a.z)) { far = t; break; } } return far;
  }
  /** Every frame. `fighters`: bodies near the camera; `me` is yours. */
  update(fighters, me) {
    let n = 0; const P = this.pos, C = this.col;
    for (const f of fighters) {
      if (n >= BEAMS) break; const g = f.gun; if (!g?.def.laser || f.dead || f.ragdoll || !f.char.root.visible || !g.group.visible || (f === me && !this.mine)) continue;
      if (f.action || f.swap || f.sprintW > 0.5 || f.holster > 0.5 || f.tuck > 0.6 || f.relax > 0.6) continue;           // reloading, changing guns, running: the gun points at the ground
      const p = f.muzzle(); d.copy(FWD).applyQuaternion(g.group.quaternion).normalize(); const far = this.end(p, d), col = ARMIES[f.team]?.laser || [1, 0.1, 0.1], o = n * 6, k = f === me ? 1.6 : 1.1;
      P[o] = p.x; P[o + 1] = p.y; P[o + 2] = p.z; a.copy(p).addScaledVector(d, far); P[o + 3] = a.x; P[o + 4] = a.y; P[o + 5] = a.z;
      for (let i = 0; i < 3; i++) { C[o + i] = col[i] * k; C[o + 3 + i] = col[i] * k * 0.25; }
      if (far < MAX) { this.m.makeTranslation(a.x - d.x * 0.04, a.y - d.y * 0.04, a.z - d.z * 0.04); this.dots.setMatrixAt(n, this.m); this.dots.setColorAt(n, this.c.setRGB(col[0] * 7, col[1] * 7, col[2] * 7)); }
      else { this.m.makeScale(0, 0, 0); this.dots.setMatrixAt(n, this.m); }
      n++;
    }
    const G = this.lines.geometry; G.setDrawRange(0, n * 2); G.attributes.position.needsUpdate = G.attributes.color.needsUpdate = true; this.dots.count = n; this.dots.instanceMatrix.needsUpdate = true; if (this.dots.instanceColor) this.dots.instanceColor.needsUpdate = true;
  }
  set visible(v) { this.lines.visible = this.dots.visible = v; }
}

/** Draws the warm things a second time, very bright, over the picture the scene left. Hidden ones stay hidden: same depth. */
export class HeatPass extends Pass {
  constructor(scene, camera) {
    super(); this.scene = scene; this.camera = camera; this.needsSwap = false; this.enabled = false;
    this.mat = new THREE.MeshBasicMaterial({ depthWrite: false, depthFunc: THREE.LessEqualDepth, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, toneMapped: false }); this.mat.color.setScalar(9);
  }
  render(renderer, write, read) {
    const S = this.scene, C = this.camera, was = C.layers.mask, bg = S.background, auto = renderer.autoClear, shadows = renderer.shadowMap.autoUpdate;
    C.layers.set(HOT); S.overrideMaterial = this.mat; S.background = null; renderer.autoClear = false; renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(read); renderer.render(S, C);
    C.layers.mask = was; S.overrideMaterial = null; S.background = bg; renderer.autoClear = auto; renderer.shadowMap.autoUpdate = shadows;
  }
}

/** The thermal sight: on and off, the battery, and how much of it shows (it fades in and out). */
export class Thermal {
  constructor(pass, U) { this.pass = pass; this.U = U; this.on = false; this.charge = BATTERY; this.k = 0; }
  toggle() { if (!this.on && this.charge < 2) return 'empty'; this.on = !this.on; return this.on ? 'on' : 'off'; }
  off() { this.on = false; }
  update(dt) {
    if (this.U.heatFar) this.U.heatFar.value = this.free ? 4 : 1; if (this.on && this.free) this.charge = Math.max(this.charge, 3); else if (this.on) { this.charge -= dt; if (this.charge <= 0) { this.charge = 0; this.on = false; this.died = true; } } else this.charge = Math.min(BATTERY, this.charge + dt * REFILL);
    this.k = clamp01(this.k + (this.on ? 6 : -4) * dt); this.pass.enabled = this.k > 0.001; this.U.heat.value = this.k * this.k * (3 - 2 * this.k);
  }
  get left() { return clamp(this.charge / BATTERY, 0, 1); }
}
