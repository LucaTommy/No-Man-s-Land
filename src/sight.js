import * as THREE from 'three';
import { V, clamp, clamp01, damp, dampAngle, wrap, rand } from './math.js';
import { terrain } from './ground.js';
import { U, Air } from './look.js';

// What you know. You only see what your soldier sees: a wide cone ahead, a small circle around you, and nothing through
// walls or smoke. Everyone else is hidden, and leaves an outline where you saw them last.
// Firing a loud gun gives anybody away for two seconds. The rest you have to hear: footsteps leave prints for a moment.

const RAYS = 720, TURNS = 4, FAR = 46, GHOSTS = 8, PRINTS = 72, WEAR = 3.2, LIT = 4;
export const REVEAL = 2;                                    // seconds a loud shot gives its shooter away
export const NEAR = 3.4;                                    // this close you notice someone behind you as well
/** How far each kind of noise carries, in metres. */
const STEP = { run: 1, walk: 1, sneak: 1 }, CARRY = { shot: 60, hush: 13, run: 17, walk: 8, sneak: 2.5, reload: 11, voice: 19 };

export class Sight {
  constructor(scene, world, me) {
    Object.assign(this, { scene, world, me }); this.data = new Float32Array(RAYS).fill(FAR); this.sounds = []; this.ghosts = []; this.on = 0; this.eye = V(); this.yaw = 0; this.half = 1.2; this.reach = 26;
    const t = (this.fan = new THREE.DataTexture(this.data, RAYS, 1, THREE.RedFormat, THREE.FloatType)); t.wrapS = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.NearestFilter; t.needsUpdate = true; Air.uniforms.fanT.value = t;
    this.prints = []; this.makePrints(); this.shapes = {};
    this.ghostMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: { a: { value: 1 } }, vertexShader: 'varying vec3 v; void main(){ vec4 p=modelViewMatrix*vec4(position,1.); v=p.xyz; gl_Position=projectionMatrix*p; }', fragmentShader: 'varying vec3 v; uniform float a; void main(){ vec3 n=normalize(cross(dFdx(v),dFdy(v))); float r=pow(1.-abs(dot(n,normalize(v))),1.6); gl_FragColor=vec4(vec3(3.4,.34,.16)*(.5+r),a*(.24+.7*r)); }' });
  }

  /** Boot prints on the ground where you hear somebody walk: small, pointing the way they go, gone in three seconds. */
  makePrints() {
    const g = new THREE.InstancedBufferGeometry(), at = (n) => { const b = new THREE.InstancedBufferAttribute(new Float32Array(PRINTS * n), n); b.setUsage(THREE.DynamicDrawUsage); return b; };
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3)); g.setIndex([0, 2, 1, 0, 3, 2]); g.setAttribute('iA', (this.A = at(4))); g.setAttribute('iB', (this.B = at(2))); g.instanceCount = 0;
    this.marks = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, fog: false, side: THREE.DoubleSide,
      vertexShader: 'attribute vec4 iA; attribute vec2 iB; varying vec2 q; varying float k; void main(){ q=position.xz; k=iA.w; vec2 p=vec2(q.x*.1,q.y*.2); float s=sin(iA.z), c=cos(iA.z); q.x*=iB.y; gl_Position=projectionMatrix*viewMatrix*vec4(iA.x+p.x*c+p.y*s,.04+iB.x,iA.y-p.x*s+p.y*c,1.); }',
      fragmentShader: 'varying vec2 q; varying float k; float pad(vec2 p,vec2 r){ return length(p/r)-1.; } void main(){ float s=min(pad(q-vec2(-.04,-.36),vec2(.8-.16*q.y,.58)),pad(q-vec2(.06,.64),vec2(.6,.32))); float w=fwidth(s); float a=smoothstep(w,-w,s)*(.72+.28*step(.35,fract(q.y*4.2))); gl_FragColor=vec4(vec3(2.3,2.15,1.85),a*k); }' }));
    this.marks.frustumCulled = false; this.marks.renderOrder = 7; this.scene.add(this.marks);
  }

  reset() { this.sounds.length = 0; for (const g of this.ghosts) this.scene.remove(g.mesh); this.ghosts.length = 0; this.prints.length = 0; this.marks.geometry.instanceCount = 0; this.on = 0; Air.uniforms.eye.value.w = Air.uniforms.press.value = 0; for (const v of Air.uniforms.lit.value) v.w = 0; }
  stop() { this.reset(); }

  /** Can you see this point? `soft` leaves out the cone, for things you would notice anyway. */
  clear(p, smoke = true) { return this.world.solids.clear(this.eye, p, smoke); }
  sees(f) {
    const dx = f.pos.x - this.eye.x, dz = f.pos.z - this.eye.z, d = Math.hypot(dx, dz); if (d > this.reach) return false;
    if (d > NEAR && Math.abs(wrap(Math.atan2(-dx, -dz) - this.yaw)) > this.half) return false;
    const body = f.dead && f.ragdoll ? f.ragdoll.p.H.x : f.chest; return this.clear(f.head) || this.clear(body);
  }

  /** Something made a noise. A loud shot shows you who fired it for two seconds; anything else only says roughly where, less exactly the further away it was. */
  hear(f, kind, text = '') {
    const m = this.me; if (m.dead) return; let r = CARRY[kind]; if (kind !== 'shot') r *= 1 - 0.45 * U.rain.value;
    const d = Math.hypot(f.pos.x - m.pos.x, f.pos.z - m.pos.z), t = this.world.time; if (d > r) return; if (kind === 'shot') f.reveal = REVEAL; if (f.shown) return;
    f.heardAt ||= {}; if (t - (f.heardAt[kind] ?? -9) < (STEP[kind] ? 0.16 : 0.5)) return; f.heardAt[kind] = t;
    f.drift = (f.drift ?? rand(6.28)) + rand(-0.12, 0.12); const err = kind === 'shot' ? 0 : d * 0.09, s = { x: f.pos.x + Math.cos(f.drift) * err, z: f.pos.z + Math.sin(f.drift) * err, kind, text, t: 0, life: kind === 'voice' ? 1.9 : 1.2, loud: clamp01(1.15 - d / r) };
    if (STEP[kind]) {
      if (!this.world.nav.walkable(s.x, s.z)) { s.x = f.pos.x; s.z = f.pos.z; } const a = Math.atan2(-f.vel.x, -f.vel.z), side = (f.foot = -(f.foot || 1)) * 0.1; this.prints.push({ x: s.x + Math.cos(a) * side, z: s.z - Math.sin(a) * side, a, side: Math.sign(side), t: 0, loud: 0.45 + 0.55 * s.loud }); if (this.prints.length > PRINTS) this.prints.shift();
      if (t - (f.heardAt.map ?? -9) < 0.5) return; f.heardAt.map = t;
    }
    this.sounds.push(s); if (this.sounds.length > 20) this.sounds.shift();
  }

  /** Freezes the body as it stood at the last moment you saw it. */
  ghost(f) {
    const C = f.char, skin = C.skins[C.skin], key = C.skin, p = V(); this.forget(f);
    const S = (this.shapes[key] ||= skin.meshes.reduce((a, m) => { const n = m.geometry.attributes.position.count, ix = m.geometry.index; for (let i = 0; i < (ix ? ix.count : n); i++) a.ix.push((ix ? ix.getX(i) : i) + a.n); a.n += n; return a; }, { ix: [], n: 0 }));
    const pos = new Float32Array(S.n * 3); let o = 0; C.root.updateMatrixWorld(true);
    for (const m of skin.meshes) for (let i = 0, n = m.geometry.attributes.position.count; i < n; i++) { m.getVertexPosition(i, p).applyMatrix4(m.matrixWorld); pos[o++] = p.x; pos[o++] = p.y; pos[o++] = p.z; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(S.ix); const mesh = new THREE.Mesh(g, this.ghostMat()); mesh.frustumCulled = false; mesh.renderOrder = 8; this.scene.add(mesh);
    this.ghosts.push({ f, mesh, at: f.pos.clone(), chest: f.chest.clone(), t: 8, rate: 1 }); if (this.ghosts.length > GHOSTS) this.drop(this.ghosts.shift());
  }
  drop(g) { this.scene.remove(g.mesh); g.mesh.geometry.dispose(); g.mesh.material.dispose(); }
  forget(f) { for (const g of this.ghosts) if (g.f === f) { g.t = Math.min(g.t, 0.25); g.gone = true; } }

  update(dt) {
    const m = this.me, W = this.world, A = Air.uniforms, D = m.def; A.press.value = damp(A.press.value, m.dead ? 0 : m.pressed, m.pressed > A.press.value ? 12 : 3, dt); this.on = damp(this.on, m.dead ? 0 : 1, m.dead ? 2 : 5, dt);
    this.eye.set(m.pos.x, Math.max(1.36, m.head.y), m.pos.z); this.yaw = dampAngle(this.yaw, m.yaw, 22, dt); this.half = damp(this.half, m.ads > 0.4 ? (D.scope ? 0.5 : D.aimHalf || 0.78) : m.sprinting ? 1.05 : 1.22, 9, dt); this.reach = damp(this.reach, m.ads > 0.4 ? (D.scope ? 44 : D.aimReach || 34) : 27, 6, dt);

    // One ring of rays, for the shade on the ground. A few turns are enough to refresh it.
    this.turn = ((this.turn || 0) + 1) % TURNS; const E = this.eye, d = this.data;
    for (let i = this.turn; i < RAYS; i += TURNS) {
      const a = (i / RAYS) * Math.PI * 2, x = Math.cos(a), z = Math.sin(a), h = W.solids.ray(E.x, E.y, E.z, x, 0, z, FAR); let l = h ? h.distance : FAR;
      for (const s of W.solids.smokes) { const sx = s.x - E.x, sz = s.z - E.z, b = sx * x + sz * z, q = sx * sx + sz * sz - b * b, r = s.r * 0.77; if (q < r * r && b > 0) l = Math.min(l, Math.max(0.6, b - Math.sqrt(r * r - q) + 0.9)); }
      d[i] = l;
    }
    this.fan.needsUpdate = true; A.eye.value.set(E.x, E.z, Math.atan2(-Math.cos(this.yaw), -Math.sin(this.yaw)), this.on); A.cone.value.set(this.half, this.reach, NEAR, 0);

    let li = 0; for (const f of W.fighters) {
      if (f === m) continue; const raw = m.dead || this.sees(f); f.spot = raw ? 0.22 : (f.spot || 0) - dt; f.reveal = f.dead ? 0 : Math.max(0, (f.reveal || 0) - dt);
      const was = f.shown, now = f.spot > 0 || f.reveal > 0 || (f.dead && f.found); f.given = f.reveal > 0 && f.spot <= 0; if (f.given && li < LIT) A.lit.value[li++].set(f.pos.x, f.pos.z, 1, clamp01(f.reveal * 3)); if (raw && f.dead) f.found = true;
      if (was && !now && !f.dead) this.ghost(f); if (now && !was) this.forget(f); if (f.dead && !f.buried) { f.buried = true; this.forget(f); }
      f.shown = now; f.char.root.visible = now; if (!f.dead) f.gun.group.visible = now; if (!now) for (const k in f.props) f.props[k].visible = false;
    }
    for (; li < LIT; li++) A.lit.value[li].w = 0;
    this.ghosts = this.ghosts.filter((g) => {
      if (!g.gone && g.t < 7.6 && this.clear(g.chest) && Math.hypot(g.at.x - E.x, g.at.z - E.z) < this.reach && Math.abs(wrap(Math.atan2(E.x - g.at.x, E.z - g.at.z) - this.yaw)) < this.half) g.rate = 7;     // you look, and nobody is there
      g.t -= dt * g.rate; g.mesh.material.uniforms.a.value = clamp01(g.t / 5) * 0.9 * clamp01(g.t * 4); if (g.t > 0) return true; this.drop(g); return false;
    });

    this.sounds = this.sounds.filter((s) => (s.t += dt) < s.life); this.prints = this.prints.filter((p) => (p.t += dt) < WEAR); let n = 0;
    for (const p of this.prints) { this.A.setXYZW(n, p.x, p.z, p.a, p.loud * clamp01(p.t * 12) * (1 - p.t / WEAR) ** 1.3 * 0.8); this.B.setXY(n++, terrain.at(p.x, p.z), p.side); } this.marks.geometry.instanceCount = n; this.A.needsUpdate = this.B.needsUpdate = true;
  }
}
