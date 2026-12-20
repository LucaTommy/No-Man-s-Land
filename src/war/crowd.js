import * as THREE from 'three';
import { terrain } from '../ground.js';
import { U } from '../look.js';
import { V, clamp01, damp, dampAngle, lerp } from '../math.js';

/**
 * Soldiers too far away for a body of their own. Each side's uniform is run through one stride at the start and every moment of it is
 * written down; from then on the graphics card plays it back for the whole army in one go. They cost next to nothing, move on every
 * frame, and look like the real ones as long as you do not stand next to them.
 */
const STEPS = 10, ROWS = STEPS + 1, MOST = 72, STRIDE = 2.64, LIE = 2.6;      // moments in a stride, then one standing; metres per stride; seconds a fallen one stays
const m1 = new THREE.Matrix4(), q1 = new THREE.Quaternion(), e1 = new THREE.Euler(0, 0, 0, 'YXZ'), one = V(1, 1, 1), at1 = V();

const play = (s, poses) => {
  s.uniforms.poses = { value: poses }; s.uniforms.rim = U.rim;
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform highp sampler2D poses; attribute vec2 gait;').replace('#include <begin_vertex>', `
    float at=gait.x*${STEPS}.; int i=int(at)%${STEPS}; vec3 transformed=mix(texelFetch(poses,ivec2(gl_VertexID,${STEPS}),0).xyz,mix(texelFetch(poses,ivec2(gl_VertexID,i),0).xyz,texelFetch(poses,ivec2(gl_VertexID,(i+1)%${STEPS}),0).xyz,fract(at)),gait.y);`);
};

export class Crowd {
  /** `dress(team)`: a soldier of that side, ready to be moved about; `done` takes them back. */
  constructor(scene, match, dress, done) {
    this.match = match; this.on = false; this.walk = new Map();
    this.sides = [0, 1].map((team) => {
      const f = dress(team), shot = this.record(f); done(f); const n = shot.length / 3 / ROWS, tex = new THREE.DataTexture(new Float32Array(n * ROWS * 4), n, ROWS, THREE.RGBAFormat, THREE.FloatType); for (let i = 0; i < n * ROWS; i++) tex.image.data.set(shot.subarray(i * 3, i * 3 + 3), i * 4); tex.needsUpdate = true;
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(shot.slice(STEPS * n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.dye), 3)); const gait = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 2), 2); gait.setUsage(THREE.DynamicDrawUsage); g.setAttribute('gait', gait);
      const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, flatShading: true, side: THREE.DoubleSide }), deep = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); mat.onBeforeCompile = (s) => { play(s, tex); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 rim;').replace('#include <opaque_fragment>', 'outgoingLight+=rim*(diffuseColor.rgb+.12)*pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.2);\n#include <opaque_fragment>'); }; deep.onBeforeCompile = (s) => play(s, tex); mat.customProgramCacheKey = deep.customProgramCacheKey = () => 'crowd' + team;
      const m = new THREE.InstancedMesh(g, mat, MOST); m.customDepthMaterial = deep; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); return { m, gait };
    });
  }
  /** One full stride on the spot, then standing with the gun up. */
  record(f) {
    const x = f.pos.x, z = f.pos.z, yaw = f.yaw, dt = 1 / 120, fwd = V(-Math.sin(yaw), 0, -Math.cos(yaw)), at = V(), out = [], step = (k) => { f.pos.x = x; f.pos.z = z; at.set(x + fwd.x * 12, f.pos.y + 1.3, z + fwd.z * 12); f.update(dt, { mx: fwd.x * k, mz: fwd.z * k, slot: -1, at }); f.calm = 0; f.pos.x = x; f.pos.z = z; };
    const was = f.speed; f.speed = 1.15; for (let i = 0; i < 150; i++) step(1);
    for (let k = 0; k < STEPS; k++) { for (let i = 0; i < 200; i++) { const d = (((f.char.phase - k / STEPS) % 1) + 1) % 1; if (d < 0.03) break; step(1); } this.shoot(f, yaw, out); }
    for (let i = 0; i < 120; i++) step(0); this.shoot(f, yaw, out); f.speed = was; return new Float32Array(out);
  }
  shoot(f, yaw, out) {
    const p = V(), back = new THREE.Matrix4().makeRotationY(-yaw).multiply(new THREE.Matrix4().makeTranslation(-f.pos.x, -f.pos.y, -f.pos.z)); f.char.root.updateMatrixWorld(true); this.dye = [];
    for (const m of f.char.skins[f.char.skin].meshes) { const g = m.geometry, ix = g.index, C = g.attributes.color, c = m.material.color; for (let i = 0, n = ix ? ix.count : g.attributes.position.count; i < n; i++) { const j = ix ? ix.getX(i) : i; m.getVertexPosition(j, p).applyMatrix4(m.matrixWorld).applyMatrix4(back); out.push(p.x, p.y, p.z); this.dye.push(c.r * (C ? C.getX(j) : 1), c.g * (C ? C.getY(j) : 1), c.b * (C ? C.getZ(j) : 1)); } }
    // The gun is a barrel and a body: from here nobody sees more.
    const G = f.gun.group; G.updateMatrixWorld(true); const inv = G.matrixWorld.clone().invert(), B = new THREE.Box3(), b = new THREE.Box3(); G.traverse((o) => { if (!o.isMesh) return; o.geometry.computeBoundingBox(); B.union(b.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld.clone().premultiply(inv))); }); const l = B.max.z - B.min.z, y = (B.min.y + B.max.y) / 2;
    for (const [w, h, d, z] of [[0.035, 0.035, l, (B.min.z + B.max.z) / 2], [0.055, 0.1, l * 0.55, B.max.z - l * 0.3]]) { const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(); g.translate(0, Math.max(y, 0), z); const P = g.attributes.position; for (let i = 0; i < P.count; i++) { p.fromBufferAttribute(P, i).applyMatrix4(G.matrixWorld).applyMatrix4(back); out.push(p.x, p.y, p.z); this.dye.push(0.03, 0.027, 0.024); } }
  }
  update(dt, at, reach) {
    const n = [0, 0]; if (this.on) for (const s of this.match.all) {
      let w = this.walk.get(s); if (s.f || s.ride || (s.state === 'dead' && !w) || Math.hypot(s.pos.x - at.x, s.pos.z - at.z) > reach + 10) { if (w) this.walk.delete(s); continue; }
      const t = s.trail, k = t ? Math.min(1, s.tick / t.d) : 0, x = t ? lerp(t.ax, t.bx, k) : s.pos.x, z = t ? lerp(t.az, t.bz, k) : s.pos.z; if (!w) this.walk.set(s, (w = { x, z, yaw: s.yaw, go: 0, step: Math.random(), lie: s.state === 'alive' ? 0 : 1, t: 0 }));
      const down = s.state !== 'alive'; if (s.state === 'dead') { if ((w.t += dt) > LIE) { this.walk.delete(s); continue; } } else w.t = 0; const ox = w.x, oz = w.z; if (!down) { if (t || Math.hypot(x - ox, z - oz) > 6) { w.x = x; w.z = z; } else { w.x = damp(ox + s.vel.x * dt, x, 2.5, dt); w.z = damp(oz + s.vel.z * dt, z, 2.5, dt); } }
      const sp = Math.min(7, Math.hypot(w.x - ox, w.z - oz) / Math.max(dt, 1e-4)); w.go = damp(w.go, down ? 0 : clamp01(sp / 2.2), 8, dt); w.step = (w.step + (sp * dt) / STRIDE) % 1; w.yaw = dampAngle(w.yaw, s.yaw, 8, dt); w.lie = damp(w.lie, down ? 1 : 0, 7, dt);
      const S = this.sides[s.team], i = n[s.team]; if (i >= MOST) continue; n[s.team]++; at1.set(w.x, terrain.at(w.x, w.z) + 0.16 * w.lie, w.z); S.m.setMatrixAt(i, m1.compose(at1, q1.setFromEuler(e1.set(-1.5 * w.lie, w.yaw, 0)), one)); S.gait.setXY(i, w.step, w.go);
    }
    this.sides.forEach((S, k) => { S.m.count = n[k]; S.m.visible = n[k] > 0; if (n[k]) S.m.instanceMatrix.needsUpdate = S.gait.needsUpdate = true; });
  }
}
