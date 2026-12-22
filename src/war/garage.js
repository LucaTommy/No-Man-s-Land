import { COAT, bare, dress, suit } from './coat.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V, clamp, clamp01, lerp, damp, rand, pick, wrap, frameQuat } from '../math.js';
import { terrain } from '../ground.js';
import { WATER } from './land.js';
import { post } from './motor.js';
import { snowy } from './snow.js';

// How tanks and jeeps look: hull, turret and gun, wheels that turn, tracks made of real links, the people on board, dust, exhaust,
// marks on the ground, smoke when hurt and fire when lost. Everything here follows what motor.js says.

const UP = V(0, 1, 0), X = V(1, 0, 0), a = V(), b = V(), c = V(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), m1 = new THREE.Matrix4(), m3 = new THREE.Matrix4(), m4 = new THREE.Matrix4(), e1 = new THREE.Euler(0, 0, 0, 'YXZ');
const SMOKE = () => 5 + ((Math.random() * 3) | 0);
/** Wheels and tracks, measured from the model: [z, y, r] of what the track runs round, how far apart the links are. */
const RUN = {
  tiger: { loop: [[-2.62, 0.76, 0.46], [-1.98, 0.46, 0.43], [1.94, 0.46, 0.43], [2.56, 0.7, 0.35], [0, 0.5, 0.42]], pitch: 0.13, x: 1.42, r: { WS: 0.43, WI: 0.32, W: 0.4 }, pipes: [[-0.45, 1.75, 2.95], [0.45, 1.75, 2.95]] },
  sherman: { loop: [[-2.3, 0.82, 0.37], [-1.86, 0.32, 0.29], [1.82, 0.32, 0.29], [2.42, 0.64, 0.33], [-1.5, 0.95, 0.17], [-0.02, 0.95, 0.17], [1.46, 0.95, 0.17]], pitch: 0.14, x: 1.13, r: { WS: 0.34, WI: 0.3, WR: 0.14, W: 0.26 }, pipes: [[-0.4, 1.1, 2.85], [0.4, 1.1, 2.85]] },
  kodiak: { x: 1.59, r: { W: 0.405 }, pipes: [[-0.6, 1.2, 4.6], [0.6, 1.2, 4.6]] }, badger: { x: 1.07, r: { WF: 0.714, WB: 0.714 }, pipes: [[1.1, 1.9, 1]] }, bastion: { x: 1.6, r: {}, pipes: [[0.6, 1.1, 3.4]] }, lancer: { x: 1.37, r: { WF: 0.56, WB: 0.56 }, pipes: [[0.8, 1.5, 3.4]] }, tigervi: { x: 1.41, r: {}, pipes: [[-0.45, 1.7, 3.1], [0.45, 1.7, 3.1]] }, panzer3: { x: 1.2, r: {}, pipes: [[-0.5, 1.2, 2.7], [0.5, 1.2, 2.7]] }, leichttraktor: { x: 0.93, r: {}, pipes: [[0.4, 1.2, 1.6]] }, vickers: { x: 1.65, r: {}, pipes: [[1.2, 1.2, 3.4]] }, bradley: { x: 1.3, r: {}, pipes: [[1.2, 1.7, -0.6]] }, btr82: { x: 1.15, r: { WF: 0.56, WB: 0.56 }, pipes: [[-1.4, 1.6, 2.6], [1.4, 1.6, 2.6]] }, ranger: { r: { WF: 0.457, WB: 0.457 }, pipes: [[0.5, 0.4, 2.5]] },
  kubel: { r: { W: 0.35 }, pipes: [[0.5, 0.35, 1.8]] }, willys: { r: { W: 0.411 }, pipes: [[0.45, 0.35, 1.7]] },
};

/** The same parts with the olive paint swapped for another army's colour; the dark details stay. */
export function dyed(garage, dye) {
  const key = dye.join(); if (garage.dyes?.[key]) return garage.dyes[key]; const out = {}, seen = new Map(); for (const [n, g] of Object.entries(garage.parts)) {
    if (!seen.has(g)) { const h = g.clone(), C = h.attributes.color; for (let i = 0; i < C.count; i++) { const r = C.getX(i), gr = C.getY(i), b = C.getZ(i); if (gr > r * 1.08 && gr > b * 1.08 && gr > 0.02) { const k = (r + gr + b) / 3 / 0.11; C.setXYZ(i, dye[0] * k, dye[1] * k, dye[2] * k); } } seen.set(g, h); }
    out[n] = seen.get(g);
  } return ((garage.dyes ||= {})[key] = out);
}
/** One colour over a whole piece, for parts built here that wear the paint of the vehicle they sit on. */
const tint = (g, c) => { g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); const n = g.attributes.position.count, C = new Float32Array(n * 3); for (let i = 0; i < n; i++) C.set(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); return g; };
/** The colour most of a hull is painted in, leaving out black rubber and white markings. */
function coatOf(g) {
  const C = g.attributes.color, P = g.attributes.position, seen = new Map(), I = g.index, n = I ? I.count : P.count, at = (i) => (I ? I.getX(i) : i), p = [V(), V(), V()]; for (let i = 0; i < n; i += 3) { for (let k = 0; k < 3; k++) p[k].fromBufferAttribute(P, at(i + k)); const s = p[1].sub(p[0]).cross(p[2].sub(p[0])).length(), j = at(i), c = [C.getX(j), C.getY(j), C.getZ(j)], m = Math.max(...c); if (m < 0.04 || m > 0.7) continue; const k = c.map((q) => Math.round(q * 60)).join(), o = seen.get(k) || { s: 0, c }; o.s += s; seen.set(k, o); }
  return [...seen.values()].sort((u, w) => w.s - u.s)[0]?.c || [0.1, 0.105, 0.08];
}
/** One vehicle's parts with an army's paint over all of its colours; black rubber and white markings stay. */
export function washed(garage, K) {
  const all = (garage.washes ||= {}); if (all[K.id]) return all[K.id]; const out = { ...garage.parts }, seen = new Map(), w = K.wash; for (const n of Object.keys(out)) {
    if (!n.startsWith(`${K.model}_`)) continue; const g = out[n]; if (!seen.has(g)) { const h = g.clone(), C = h.attributes.color; for (let i = 0; i < C.count; i++) { const r = C.getX(i), gr = C.getY(i), b = C.getZ(i), m = Math.max(r, gr, b); if (m > 0.045 && m < 0.7) C.setXYZ(i, Math.min(0.75, r * w[0]), Math.min(0.75, gr * w[1]), Math.min(0.75, b * w[2])); } seen.set(g, h); } out[n] = seen.get(g);
  } return (all[K.id] = out);
}
/** One piece with its colours baked in. */
function bake(node) {
  node.updateWorldMatrix(true, true); const inv = node.matrixWorld.clone().invert(), parts = []; node.traverse((o) => {
    if (!o.isMesh) return; const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k); g.morphAttributes = {}; g.applyMatrix4(m1.multiplyMatrices(inv, o.matrixWorld));
    const k = o.material.color, n = g.attributes.position.count, C = new Float32Array(n * 3); for (let i = 0; i < n; i++) { C[i * 3] = k.r; C[i * 3 + 1] = k.g; C[i * 3 + 2] = k.b; } g.setAttribute('color', new THREE.BufferAttribute(C, 3)); parts.push(g);
  }); const g = mergeGeometries(parts); g.computeVertexNormals(); return g;
}
/** Paint with mud on the lower half. `burn` 1 is a burnt-out wreck. */
export function paint(U) {
  for (const [k, u] of Object.entries(bare())) U[k] ||= u; U.scar ||= { value: 0 };      // scar: how much of the paint is burnt black by hits
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.12, flatShading: true, envMapIntensity: 0.75, side: THREE.DoubleSide });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 mPos, kPos; uniform float floorY;').replace('#include <begin_vertex>', `#include <begin_vertex>
    kPos=position;
    { vec4 w=vec4(position,1.);
    #ifdef USE_INSTANCING
      w=instanceMatrix*w;
    #endif
    mPos=vec3(position.xz,(modelMatrix*w).y-floorY); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
    varying vec3 mPos, kPos; ${COAT}
    uniform float burn, grime, scar; float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5); } float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
    { diffuseColor.rgb=coated(diffuseColor.rgb,kPos); float n=n2(mPos.xy*3.1+mPos.z*2.3)*.6+n2(mPos.xy*9.+mPos.z*7.)*.4, mud=smoothstep(1.15,.1,mPos.z+n*.5)*.75+smoothstep(.62,.95,n)*.16; diffuseColor.rgb=mix(diffuseColor.rgb*1.35,vec3(.17,.125,.075),clamp(mud,0.,.82));
    if(grime>0.){ float sp=n2(mPos.xy*23.+mPos.z*17.)*.55+n2(mPos.xy*57.+mPos.z*41.)*.45, streak=n2(vec2((mPos.x+mPos.y)*8.,mPos.z*1.1)), dust=smoothstep(.45,.85,n2(mPos.xy*2.6+mPos.z*1.9+7.)), chip=smoothstep(.83,.9,n2(mPos.xy*44.+mPos.z*37.+3.));
      diffuseColor.rgb*=1.-grime*(smoothstep(.4,.95,sp)*.3+streak*.22); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.2,.17,.12),grime*dust*.4); diffuseColor.rgb+=grime*chip*.05; } diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.02,.018,.016),scar*.88*smoothstep(1.-scar*.62,1.12-scar*.62,n2(mPos.xy*1.35+mPos.z*1.1+3.7)*.72+n2(mPos.xy*7.)*.28)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.012,.011,.01)+vec3(.045,.022,.01)*n,burn*(.75+.25*n)); }`);
  }; mat.customProgramCacheKey = () => 'motor'; return mat;
}
/** The line the track follows: the tightest band round its wheels, cut into equal steps. */
function band({ loop, pitch }) {
  const P = []; for (const [z, y, r] of loop) for (let i = 0; i < 24; i++) P.push([z + Math.cos((i / 24) * 6.2832) * r, y + Math.sin((i / 24) * 6.2832) * r]); P.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const turn = (o, p, q) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]), half = (L) => { const h = []; for (const p of L) { while (h.length > 1 && turn(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); } h.pop(); return h; }, H = [...half(P), ...half([...P].reverse())];
  const len = H.map((p, i) => Math.hypot(H[(i + 1) % H.length][0] - p[0], H[(i + 1) % H.length][1] - p[1])), all = len.reduce((s, l) => s + l, 0), n = Math.round(all / pitch), at = (s) => { s = ((s % all) + all) % all; let i = 0; while (s > len[i]) s -= len[i++]; const p = H[i], q = H[(i + 1) % H.length], k = s / len[i]; return [lerp(p[0], q[0], k), lerp(p[1], q[1], k)]; };
  const fine = 8, T = []; for (let i = 0; i < n * fine; i++) { const s = (i / (n * fine)) * all, p = at(s), u = at(s - pitch * 0.45), v = at(s + pitch * 0.45), g = Math.atan2(-(v[1] - u[1]), v[0] - u[0]); T.push([p[0], p[1], Math.cos(g), Math.sin(g)]); } return { n, fine, all, T };
}

/** Someone sitting or standing on a vehicle. The body is posed directly: no walking, only holding on and aiming. */
class Rider {
  constructor(char) { this.char = char; char.root.visible = false; this.s = null; this.look = 0; this.bob = rand(6); }
  hand(side, p, F, P, pole) { this.char.solveArm(side, c.copy(p).addScaledVector(F, -0.085).addScaledVector(P, -0.036).clone(), frameQuat(F, P), pole); }
  pose(dt, v, i, s, gun) {
    const C = this.char, S = v.K.seats[i], w = v.mounts[i], B = C.bones, R = C.rest, M = v.perch(S, i); this.bob += dt; suit(C.root, Rider.looks?.(s)); if (C.skin !== s.team) C.setSkin(s.team); C.root.visible = true; for (const n in R) if (B[n] && R[n].lpos) { B[n].position.copy(R[n].lpos); B[n].quaternion.copy(R[n].local); }
    const Q = q2.setFromRotationMatrix(M).clone(), inv = Q.clone().invert(), drive = S.role === 'drive', D = a.copy(drive ? b.set(-Math.sin(v.yaw - clamp(v.spin, -1, 1) * -0.3), 0, -Math.cos(v.yaw - clamp(v.spin, -1, 1) * -0.3)) : w.d).applyQuaternion(inv), aim = Math.atan2(-D.x, -D.z), pitch = Math.asin(clamp(D.y, -1, 1)), body = S.sit ? clamp(aim, -0.5, 0.5) * 0.4 : aim;
    C.hips = body + Math.PI; C.root.quaternion.copy(Q).multiply(q1.setFromAxisAngle(UP, body + Math.PI)); C.root.position.copy(S.at); if (!S.sit && S.mount) { const R0 = S.orbit ? 0 : 0.62; C.root.position.x = S.mount.x + Math.sin(aim) * R0; C.root.position.z = S.mount.z + Math.cos(aim) * R0; } C.root.position.applyMatrix4(M); const jolt = clamp(v.rock.v * 0.02, -0.03, 0.03) + Math.sin(this.bob * 11) * 0.004 * Math.min(1, Math.abs(v.v) / 5);
    const H = B.Hips; if (S.sit) H.position.y = 0.2 + jolt; else H.position.y -= 0.06 - jolt; C.root.updateMatrixWorld(true); const rq = C.root.quaternion;
    const ends = S.sit ? [[0.12, 0.02, 0.62], [-0.12, 0.02, 0.6]] : v.K.tank ? [[0.09, 0.113, 0.3], [-0.09, 0.113, 0.22]] : [[0.17, 0.113, 0.12], [-0.17, 0.113, -0.14]];
    [['L', C.legL, 'LeftFoot'], ['R', C.legR, 'RightFoot']].forEach(([k, chain, n], j) => { const t = V(...ends[j]).applyMatrix4(C.root.matrixWorld), pole = V(j ? -0.25 : 0.25, S.sit ? 1 : 0, S.sit ? 0.2 : 1).applyQuaternion(rq), sol = C.limb(chain, t, pole); C.setWorldQuat(chain[0].bone, frameQuat(sol.up, sol.p, q1).multiply(chain[0].k)); C.setWorldQuat(chain[1].bone, frameQuat(sol.lo, sol.p, q1).multiply(chain[1].k)); C.setWorldQuat(B[n], q1.setFromAxisAngle(a.set(1, 0, 0), S.sit ? -0.5 : 0).premultiply(rq).clone().multiply(R[n].quat)); });
    // Back, neck and head.
    const twist = wrap(aim - body), lean = S.sit ? (drive ? -0.06 : 0.02) : 0.16; for (const n of ['Spine', 'Spine1', 'Spine2']) { B[n].getWorldQuaternion(q2); const up = a.set(0, 1, 0).applyQuaternion(Q).clone(), right = b.set(-1, 0, 0).applyQuaternion(rq).clone(); q2.premultiply(q1.setFromAxisAngle(up, clamp(twist, -1.5, 1.5) / 3)).premultiply(q1.setFromAxisAngle(right, -lean / 3)); C.setWorldQuat(B[n], q2.clone()); }
    this.look = damp(this.look, drive ? Math.sin(this.bob * 0.4) * 0.35 + v.spin * 0.5 : 0, 5, dt); const head = Q.clone().multiply(q1.setFromAxisAngle(UP, aim + Math.PI + this.look)).multiply(q2.setFromAxisAngle(X, -pitch * 0.7)); for (const [n, k] of [['Neck', 0.4], ['Head', 1]]) { B[n].getWorldQuaternion(q2); C.setWorldQuat(B[n], q2.clone().slerp(head.clone().multiply(R[n].quat), k)); } C.chestFrame();
    const down = V(0, -1, 0).applyQuaternion(Q), out = (k) => V(k * 0.8, -0.7, -0.1).applyQuaternion(rq);
    if (drive) { const W = S.wheel, t = clamp(-v.spin * 0.7, -0.8, 0.8); for (const [k, x] of [['L', -1], ['R', 1]]) { const g = t, p = V(W.x + Math.cos(g) * x * 0.17, W.y + Math.sin(g) * x * 0.14 * -1, W.z - Math.sin(g) * x * 0.06).applyMatrix4(v.hull); this.hand(k, p, V(-x * 0.35, 0.5, -0.8).normalize().applyQuaternion(Q), V(-x * 0.5, -0.6, -0.5).normalize().applyQuaternion(Q), out(x < 0 ? 1 : -1)); } C.setGrip(0.9, 0.9); }
    else if (S.mount) { const G = v.gunQ; for (const [k, x] of [['L', -1], ['R', 1]]) { const p = V(x * 0.06, 0.0, 0.3).applyQuaternion(G).add(w.p), F = V(0, 0.15, -1).applyQuaternion(G), P = V(-x, 0, 0).applyQuaternion(G); this.hand(k, p, F, P, out(x < 0 ? 1 : -1)); } C.setGrip(0.95, 0.95); }
    else if (gun) {
      const D = gun.def, G = gun.group; G.visible = true; const fwd = w.d, qg = frameQuat(b.copy(fwd).negate(), UP).multiply(q1.setFromAxisAngle(UP, -Math.PI / 2)); G.quaternion.copy(qg); G.position.copy(B.Spine2.getWorldPosition(V())).addScaledVector(fwd, 0.32 - (w.kick || 0) * 0.02).add(V(0, 0.1, 0)).add(V(-1, 0, 0).applyQuaternion(rq).multiplyScalar(0.1)); gun.update?.(dt); G.updateMatrixWorld(true);
      for (const [k, h] of [['R', D.rhand], ['L', D.lhand]]) { const p = V(...h.at).applyQuaternion(G.quaternion).add(G.position), F = V(...h.F).normalize().applyQuaternion(G.quaternion), P = V(...h.P).normalize().applyQuaternion(G.quaternion); this.hand(k, p, F, P, out(k === 'L' ? 1 : -1)); } C.setGrip(0.8, 0.9);
    }
    void down;
  }
}

/** Two lines of pressed earth behind every vehicle. */
class Marks {
  constructor(scene, max = 2400) {
    const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, uniforms: { ink: { value: snowy ? new THREE.Vector3(0.17, 0.2, 0.26) : new THREE.Vector3(0.055, 0.042, 0.03) } }, vertexShader: 'attribute float dark; varying vec2 q; varying float d; void main(){ q=uv; d=dark; gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.); }', fragmentShader: 'uniform vec3 ink; varying vec2 q; varying float d; void main(){ float e=smoothstep(0.,.14,q.x)*smoothstep(1.,.86,q.x), bar=.55+.45*step(.5,fract(q.y*3.)); gl_FragColor=vec4(ink,e*bar*d); }' });
    this.dark = new THREE.InstancedBufferAttribute(new Float32Array(max), 1); g.setAttribute('dark', this.dark); this.mesh = new THREE.InstancedMesh(g, mat, max); this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; scene.add(this.mesh); this.i = 0; this.max = max;
  }
  add(x, z, fx, fz, wide, long, dark) {
    const n = terrain.normal(x, z, a), f = b.set(fx, 0, fz); f.addScaledVector(n, -f.dot(n)).normalize(); const r = c.crossVectors(f, n); m1.makeBasis(r.multiplyScalar(wide), n, f.clone().multiplyScalar(-long)); m1.setPosition(x, terrain.at(x, z) + 0.035, z); this.mesh.setMatrixAt(this.i, m1); this.dark.setX(this.i, dark); this.dark.needsUpdate = this.mesh.instanceMatrix.needsUpdate = true; this.i = (this.i + 1) % this.max; this.mesh.count = Math.max(this.mesh.count, this.i);
  }
  clear() { this.mesh.count = this.i = 0; }
}

export class Body {
  constructor(garage, v, still = false) {
    Object.assign(this, { garage, v }); const K = v.K, name = K.model; let F = garage.parts; this.U = { burn: { value: 0 }, floorY: { value: 0 }, grime: { value: K.base ? 1 : 0 } }; const mat = (this.mat = paint(this.U)), mesh = (g) => { const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; m.frustumCulled = false; this.root.add(m); return m; };
    this.root = new THREE.Group(); this.root.visible = false; garage.scene.add(this.root); if (K.dye) F = dyed(garage, K.dye); if (K.wash) F = washed(garage, K); this.hull = mesh(F[`${name}_Hull`]); if (F[`${name}_Bogies`]) this.bogies = mesh(F[`${name}_Bogies`]); if (K.tank) { this.turret = mesh(F[`${name}_Turret`]); this.barrel = mesh(F[`${name}_Gun`]); if (v.coax?.D.salvo) this.pods(); if (v.mortar) this.tube(); } this.guns = K.seats.map((s) => (s.gun ? mesh(F[s.gun]) : null)); if (K.tank) this.ringUp(); if (K.id.startsWith('badger')) this.quick();
    this.riders = K.seats.map(() => null); this.fly = null; if (still) return; this.run = RUN[K.base || K.id]; this.wheels = []; const by = new Map(); for (const [n, p] of Object.entries(garage.spots)) { if (!n.startsWith(`${name}_W`)) continue; const kind = n.split('_')[1].replace(/[\d-]+$/, ''), w = { x: p.x, y: p.y, z: p.z, r: this.run.r[kind] ?? this.run.r[kind[0]], front: kind === 'WF', side: Math.sign(p.x) }, g = F[n]; if (!by.has(g)) by.set(g, []); by.get(g).push(w); }
    for (const [g, list] of by) { const m = new THREE.InstancedMesh(g, mat, list.length); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.matrixAutoUpdate = false; this.root.add(m); this.wheels.push({ m, list }); }
    if (K.tank && K.links !== false) { this.band = garage.bands[K.id] ||= band(this.run); const n = this.band.n * 2, m = (this.links = new THREE.InstancedMesh(F[`${name}_Link`], mat, n)); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.matrixAutoUpdate = false; this.root.add(m); }
    this.way = [0, 0]; this.steer = 0; this.last = [0, 0]; this.puff = this.dust = this.fire = 0;
  }
  clean() { this.U.burn.value = this.U.scar.value = 0; this.fly = null; this.laid = null; this.last = [0, 0]; }
  /** Two launcher boxes on the turret's roof, three tubes each; the missiles leave from where the tubes are. */
  pods() {
    const { x, y, z } = (this.v.pod = this.v.K.pod.clone());
    const box = new THREE.MeshStandardMaterial({ color: '#4a4c3c', roughness: 0.85 }), hole = new THREE.MeshStandardMaterial({ color: '#141412', roughness: 1 });
    for (const sx of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.62, 1.4), box); p.position.set(sx * x, y, z); p.castShadow = true; this.turret.add(p); for (let r = 0; r < 3; r++) { const t = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.05, 10), hole); t.rotation.x = Math.PI / 2; t.position.set(sx * x + (r === 1 ? 0 : 0.09 * (r - 1)), y + (r === 1 ? 0.13 : -0.13), z - 0.71); this.turret.add(t); } }
  }
  /** The gun on a turret's roof runs round the hatch on a ring, on a post that stands on it. */
  ringUp() {
    const G = this.garage, R = new THREE.Raycaster(); this.v.K.seats.forEach((S, i) => {
      if (!S.turret || !S.gun || !S.mount) return; const o = new THREE.Mesh(this.turret.geometry, G.probe ||= new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), r = S.orbit || 0; let y = -9; for (let k = 0; k < 8; k++) { R.set(V(S.mount.x + Math.sin(k * 0.785) * r, 6, S.mount.z + Math.cos(k * 0.785) * r), V(0, -1, 0)); const h = R.intersectObject(o)[0]; if (h) y = Math.max(y, h.point.y); } const l = S.mount.y - y; if (y < -8 || l < 0.05) return;
      const dark = [0.045, 0.045, 0.042], post = new THREE.Mesh(tint(new THREE.CylinderGeometry(0.03, 0.05, l, 8).translate(0, -l / 2, 0), dark), this.mat); post.castShadow = true; this.guns[i].add(post);
      if (r > 0.1) { const t = new THREE.Mesh(tint(new THREE.TorusGeometry(r, 0.035, 6, 24).rotateX(Math.PI / 2).translate(S.mount.x, y + 0.02, S.mount.z), dark), this.mat); t.castShadow = true; this.turret.add(t); }
    });
  }
  /** The Badger's quick gun, between its two boxes of missiles. */
  quick() { const C = [0.05, 0.05, 0.047], put = (r, l, z) => { const m = new THREE.Mesh(tint(new THREE.CylinderGeometry(r, r, l, 10).rotateX(Math.PI / 2).translate(0, 0, z), C), this.mat); m.castShadow = true; this.barrel.add(m); }; put(0.13, 0.9, -0.35); put(0.05, 1.7, -1.45); put(0.075, 0.22, -2.24); }
  /** The mortar on the back, built as a part of the tank and in its paint: an eight-sided armoured base on the engine deck, a turning plate with
   *  two cheeks and a split shield, and a short thick barrel with its two dampers. */
  tube() {
    const K = this.v.K, [x, y, z] = K.mortar.at, G = this.garage, R = new THREE.Raycaster(), deckOf = new THREE.Mesh(this.hull.geometry, G.probe ||= new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), t = (this.turn_ = new THREE.Group()), b = (this.tip_ = new THREE.Group()), C = coatOf(this.hull.geometry), D = C.map((n) => n * 0.62);
    let deck = 9; for (const [u, w] of [[0, 0], [0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]]) { R.set(V(x + u, 8, z + w), V(0, -1, 0)); const h = R.intersectObject(deckOf)[0]; if (h) deck = Math.min(deck, h.point.y); } if (deck > y - 0.4) deck = y - 0.5; const h = y - 0.28 - deck + 0.04;
    const put = (g, col, X, Y, Z, to, rx = 0, ry = 0) => { const o = new THREE.Mesh(tint(g, col), this.mat); o.position.set(X, Y, Z); o.rotation.set(rx, ry, 0, 'YXZ'); o.castShadow = o.receiveShadow = true; to.add(o); return o; };
    put(new THREE.CylinderGeometry(0.6, 0.72, h, 8).rotateY(Math.PI / 8), C, x, deck - 0.04 + h / 2, z, this.hull); t.position.set(x, y, z); b.position.y = 0.1; b.rotation.x = 1; t.add(b); this.hull.add(t); put(new THREE.CylinderGeometry(0.54, 0.54, 0.08, 20), D, 0, -0.25, 0, t);
    const S = new THREE.Shape([[-0.4, -0.24], [0.36, -0.24], [0.2, 0.3], [-0.14, 0.3]].map(([p, q]) => new THREE.Vector2(p, q))); for (const s of [-1, 1]) { put(new THREE.ExtrudeGeometry(S, { depth: 0.08, bevelEnabled: false }).translate(0, 0, -0.04).rotateY(-Math.PI / 2), C, s * 0.29, 0, 0, t); put(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 10).rotateZ(Math.PI / 2), D, s * 0.35, 0.1, 0, t); put(new THREE.BoxGeometry(0.32, 0.52, 0.05), C, s * 0.4, 0.03, -0.36, t, 0.3, -s * 0.3); }
    put(new THREE.BoxGeometry(0.62, 0.2, 0.2), C, 0, -0.12, 0.42, t);
    const pipe = (r0, r1, l, Z, col, X = 0, Y = 0, g = 14) => put(new THREE.CylinderGeometry(r0, r1, l, g).rotateX(-Math.PI / 2), col, X, Y, Z, b); pipe(0.2, 0.17, 0.42, 0.06, C); pipe(0.15, 0.18, 1.05, -0.66, C); pipe(0.185, 0.185, 0.14, -1.2, D); pipe(0.12, 0.12, 0.02, -1.275, [0.004, 0.004, 0.004]); for (const s of [-1, 1]) pipe(0.04, 0.04, 0.62, -0.42, D, s * 0.13, 0.16, 8);
  }
  /** The turret goes up with the ammunition. */
  blow() { this.U.burn.value = 1; if (!this.turret) return; this.fly = { p: V().setFromMatrixPosition(this.v.top), q: new THREE.Quaternion().setFromRotationMatrix(this.v.top), v: V(rand(-2.5, 2.5), rand(7, 10), rand(-2.5, 2.5)), w: V(rand(-1.4, 1.4), rand(-1, 1), rand(-1.6, 1.6)), on: true, g: this.v.barrel.clone() }; this.fly.rel = m1.copy(this.v.top).invert().multiply(this.v.barrel).clone(); }
  /** The track comes off: what ran over the top of the wheels stays behind on the ground. */
  shed() { const v = this.v; this.laid = this.band ? { M: v.hull.clone(), n: 0 } : null; }
  hide() { if (this.root.visible) this.root.visible = false; this.riders.forEach((r, i) => r && this.release(i)); }
  release(i) { const r = this.riders[i]; if (!r) return; r.char.root.visible = false; if (r.gun) { r.gun.group.visible = false; this.garage.give(r.gun); r.gun = null; } r.s = null; this.garage.riders.push(r); this.riders[i] = null; }

  update(dt) {
    const v = this.v, K = v.K, live = v.live, G = this.garage, fx = G.fx, set = (m, M) => { m.matrix.copy(M); m.matrixWorldNeedsUpdate = true; }; this.root.visible = true; this.U.floorY.value = v.pos.y; set(this.hull, v.hull); if (this.bogies) set(this.bogies, v.hull); this.U.scar.value = damp(this.U.scar.value, live ? clamp01((0.9 - v.health) * 1.25) : 0.8, 3, dt);
    const D = v.parts, off = D?.go?.out ? (D.lame > 0 ? 1 : 0) : -1; this.droop = damp(this.droop || 0, D?.turret?.out ? 0.055 : 0, 6, dt); if (off < 0) this.laid = null;
    if (K.tank) {
      const f = this.fly; if (f) { if (f.on) { f.v.y -= 11 * dt; f.p.addScaledVector(f.v, dt); f.q.premultiply(q1.setFromEuler(e1.set(f.w.x * dt, f.w.y * dt, f.w.z * dt))); const y = terrain.at(f.p.x, f.p.z) + 0.25; if (f.p.y < y && f.v.y < 0) { f.p.y = y; f.v.multiplyScalar(0.3); f.v.y = Math.abs(f.v.y); f.w.multiplyScalar(0.3); if (f.v.length() < 1) f.on = false; G.audio.play('impact_metal', { at: f.p, near: 0.5 }); } } m1.compose(f.p, f.q, a.set(1, 1, 1)); set(this.turret, m1); set(this.barrel, m1.multiply(f.rel)); }
      else { set(this.turret, v.top); m1.makeRotationX(-this.droop); m1.setPosition(0, 0, v.slide.x); set(this.barrel, m1.premultiply(v.barrel)); }
    }
    this.guns.forEach((g, i) => { if (!g) return; const S = K.seats[i], w = v.mounts[i]; g.visible = !this.fly && !(v.state === 'wreck' && K.tank); q1.setFromEuler(e1.set(w.pitch, w.yaw, 0)); m1.compose(post(S, w.yaw, b).addScaledVector(a.set(0, 0, 1).applyQuaternion(q1), (w.kick || 0) * 0.04), q1, c.set(1, 1, 1)); set(g, m1.premultiply(S.turret ? v.top : v.hull)); (v.gunQ ||= new THREE.Quaternion()).setFromRotationMatrix(g.matrix); });
    if (this.turn_) { const T = v.tube_ || { yaw: 0, pitch: 0.95 }, k = Math.min(1, dt * 4), R = this.turn_.rotation; R.y += Math.atan2(Math.sin(T.yaw - R.y), Math.cos(T.yaw - R.y)) * k; this.tip_.rotation.x += (T.pitch - this.tip_.rotation.x) * k; }      // it wears the hull's paint, so it burns out with it
    // Wheels and tracks, each side at its own speed.
    const wide = this.run.x || 0.7; for (const s of [0, 1]) if (s !== off) this.way[s] += (v.v + v.spin * (s ? 1 : -1) * wide * (K.tank ? 1 : 0)) * dt; this.steer = damp(this.steer, K.tank ? 0 : clamp((v.spin * 2.4) / Math.max(1.5, Math.abs(v.v)) * Math.sign(v.v || 1), -0.55, 0.55), 12, dt);
    for (const { m, list } of this.wheels) { list.forEach((w, i) => { q1.setFromAxisAngle(X, -this.way[w.side > 0 ? 1 : 0] / w.r); if (w.front) q1.premultiply(q2.setFromAxisAngle(UP, this.steer)); if (!K.tank && w.front && off >= 0 && (w.side > 0) === (off > 0)) q1.premultiply(q2.setFromAxisAngle(b.set(0, 0, 1), w.side * 0.42)); if (w.side < 0) q1.multiply(q2.setFromAxisAngle(UP, Math.PI)); m.setMatrixAt(i, m1.compose(a.set(w.x, w.y, w.z), q1, b.set(1, 1, 1))); }); m.instanceMatrix.needsUpdate = true; set(m, v.hull); }
    if (this.links) { const { n, fine, all, T } = this.band, M = this.links.instanceMatrix.array, step = all / (n * fine), mid = (this.band.mid ??= T.reduce((q, t) => q + t[1], 0) / T.length); for (const s of [0, 1]) { const x = s ? this.run.x : -this.run.x, turn = Math.round((((this.way[s] % all) + all) % all) / step); let j = 0; for (let i = 0; i < n; i++) { const t = T[(i * fine + turn) % T.length], k = (s * n + i) * 16; if (s === off && t[1] > mid) { this.lay(M, k, x, j++); continue; } M[k] = 1; M[k + 1] = M[k + 2] = M[k + 4] = M[k + 8] = M[k + 3] = M[k + 7] = M[k + 11] = 0; M[k + 5] = t[2]; M[k + 6] = t[3]; M[k + 9] = -t[3]; M[k + 10] = t[2]; M[k + 12] = x; M[k + 13] = t[1]; M[k + 14] = t[0]; M[k + 15] = 1; } } this.links.instanceMatrix.needsUpdate = true; set(this.links, v.hull); }
    this.people(dt);
    this.air(dt, fx, v, K, live);
  }
  /** One link of a track that came off: flat on the ground where it happened, in a loose line behind. */
  lay(M, k, x, j) {
    M.fill(0, k, k + 16); M[k + 15] = 1; if (!this.laid || j > 26) return; const w = this.laid.M.elements, z = this.v.K.long * 0.3 + j * this.run.pitch * 1.02, u = x * (1 + 0.1 * Math.sin(j * 0.33)), X = w[0] * u + w[8] * z + w[12], Z = w[2] * u + w[10] * z + w[14], y = terrain.at(X, Z) + 0.05;
    m3.copy(this.laid.M); m3.setPosition(X, y, Z); m3.premultiply(m4.copy(this.v.hull).invert()); m3.toArray(M, k);
  }
  /** People you can see. */
  people(dt) {
    const v = this.v, K = v.K, live = v.live, G = this.garage;
    for (let i = 0; i < K.seats.length; i++) { const s = v.crew[i], S = K.seats[i], want = live && s?.alive && !S.shut; let r = this.riders[i]; if (r && (!want || r.s !== s)) { this.release(i); r = null; } if (want && !r && (r = G.riders.pop())) { r.s = s; this.riders[i] = r; if (S.role === 'ride') r.gun = G.take(s.gun.id); } if (r) r.pose(dt, v, i, s, r.gun); }
  }
  air(dt, fx, v, K, live) {
    const P = fx.P, quick = Math.abs(v.v), wet = terrain.at(v.pos.x, v.pos.z) < WATER + 0.05, fxd = -Math.sin(v.yaw), fzd = -Math.cos(v.yaw), T = this.run.pipes, size = K.tank ? 1 : 0.55, at = (p) => V(...p).applyMatrix4(v.hull), on = live && v.driver?.alive;
    const R = K.tank ? this.run.x : 0.7, L = K.long * 0.8 * (v.v < 0 ? -1 : 1); if (live && quick > 0.6 && !wet) { const way = (this.way[0] + this.way[1]) / 2, gap = K.tank ? 0.42 : 0.6; if (Math.abs(way - this.last[0]) > gap) { this.last[0] = way; const road = this.garage.map.road(v.pos.x, v.pos.z) < 0; for (const s of [-1, 1]) { const p = at([s * R, 0, K.tank ? L * 0.9 : K.long * 0.62]); this.garage.marks.add(p.x, p.z, fxd, fzd, K.tank ? K.track[1] * 0.9 : 0.16, gap * 1.15, (road ? 0.2 : 0.42) * (K.tank ? 1 : 0.8)); } } }
    if (v.afloat) {      // swimming: a bow wave, two lines of foam and the water the propellers throw up behind
      this.foam = (this.foam || 0) + dt * Math.min(quick, 13) * 5; while (this.foam > 1) { this.foam--; const s = Math.random() < 0.5 ? -1 : 1, back = Math.random() < 0.55, p = at([s * (back ? rand(0, 0.8) : 1.2), 1.1, back ? 3.4 : -2.6]); p.y = Math.max(p.y, WATER + 0.1); P.add({ p, v: V(rand(-0.5, 0.5) + (back ? -fxd : s * -fzd) * rand(0.5, 2), rand(0.3, back ? 2.2 : 1.2), rand(-0.5, 0.5) + (back ? -fzd : s * fxd) * rand(0.5, 2)), life: rand(0.6, 1.5), size: [0.5, rand(1.3, 2.4)], col: [0.86, 0.92, 0.94], alpha: 0.42, spr: 5 + ((Math.random() * 3) | 0), drag: 1.5, g: 4 }); } return;
    }
    const deep = this.garage.map.snow?.deep(v.pos.x, v.pos.z) > 0.15; this.dust += dt * Math.min(quick, 14) * (K.tank ? 3 : 1.5); while (this.dust > 1) { this.dust--; if (!live || quick < 1) continue; const s = Math.random() < 0.5 ? -1 : 1, p = at([s * R + rand(-0.25, 0.25), 0.15, L + rand(-0.4, 0.4)]); if (wet) { P.add({ p: p.setY(WATER + 0.1), v: V(rand(-1, 1), rand(0.8, 2.6), rand(-1, 1)), life: rand(0.4, 0.8), size: [0.15, rand(0.5, 0.9)], col: [0.62, 0.67, 0.7], alpha: 0.35, spr: SMOKE(), g: 5 }); continue; } P.add({ p, v: V(-fxd * quick * 0.12 + rand(-0.5, 0.5), rand(0.3, 1), -fzd * quick * 0.12 + rand(-0.5, 0.5)), life: rand(1.1, 2.6), size: [0.35 * size, rand(1.5, 2.6) * size], col: deep ? [0.86, 0.91, 0.97] : [0.47, 0.41, 0.33], alpha: (deep ? 0.42 : 0.2) * clamp01(quick / 5), spr: SMOKE(), drag: 1.6, spin: rand(-0.6, 0.6), fadeIn: 0.12 }); if (K.tank && Math.random() < 0.35) P.add({ p: p.clone(), v: V(-fxd * rand(1, 3) + rand(-0.7, 0.7), rand(1.5, 3.2), -fzd * rand(1, 3) + rand(-0.7, 0.7)), life: rand(0.4, 0.8), size: [0.07, 0.05], col: deep ? [0.8, 0.85, 0.92] : [0.13, 0.1, 0.07], spr: 18, hold: 0.8, g: 9, floor: true }); }
    const work = on ? clamp01(Math.abs(v.spin) * 0.5 + (Math.hypot(v.I.mx, v.I.mz) > 0.1 ? 0.75 : 0.12)) : 0; this.puff += dt * work * (K.tank ? 22 : 7); while (this.puff > 1) { this.puff--; const p = at(pick(T)); P.add({ p, v: V(-fxd * 0.8 + rand(-0.2, 0.2), rand(0.5, 1.4), -fzd * 0.8 + rand(-0.2, 0.2)), life: rand(0.6, 1.5), size: [0.14, rand(0.5, 1.1) * size], col: [0.2, 0.19, 0.18], alpha: 0.26 * work, spr: SMOKE(), drag: 1.2, fadeIn: 0.08, spin: rand(-0.5, 0.5) }); }
    // Broken parts: black smoke from the engine, thin smoke round a jammed turret, sparks from a bare wheel or a track that is gone.
    const D = v.parts; if (live && D?.worn) {
      this.ache = (this.ache || 0) + dt; const s = D.lame; if (D.engine?.out && Math.random() < dt * 15) P.add({ p: at([rand(-0.4, 0.4) * K.wide, K.tall * (K.tank ? 0.9 : 0.7), K.long * (K.tank ? rand(0.55, 0.85) : -0.6)]), v: V(rand(-0.1, 0.5), rand(1.4, 2.8), rand(-0.2, 0.3)), life: rand(1.3, 2.6), size: [0.35, rand(1.3, 2.3) * (K.tank ? 1 : 0.75)], col: [0.05, 0.048, 0.045], alpha: 0.42, spr: SMOKE(), fadeIn: 0.12, spin: rand(-0.5, 0.5), drag: 0.4 });
      if (D.engine?.out && Math.random() < dt * 5) P.add({ p: at([rand(-0.4, 0.4) * K.wide, K.tall * (K.tank ? 0.9 : 0.7), K.long * (K.tank ? 0.7 : -0.6)]), v: V(0, rand(0.8, 1.5), 0), life: rand(0.25, 0.5), size: [rand(0.5, 0.8), 0.2], col: [1.7, 0.6, 0.08], spr: 8 + (Math.random() < 0.5 ? 1 : 0), add: 0.3, alpha: 0.9 });
      if (D.turret?.out) { const q = rand(6.28), p = V(Math.cos(q) * K.wide * 0.6, 0.1, Math.sin(q) * K.wide * 0.6).applyMatrix4(v.top); if (Math.random() < dt * 7) P.add({ p, v: V(rand(-0.2, 0.3), rand(0.5, 1.2), rand(-0.2, 0.2)), life: rand(0.9, 1.7), size: [0.18, rand(0.7, 1.2)], col: [0.4, 0.39, 0.38], alpha: 0.3, spr: SMOKE(), fadeIn: 0.15, drag: 0.6 }); if (Math.random() < dt * 2.5) for (let i = 0; i < 5; i++) P.add({ p: p.clone(), v: V(rand(-2, 2), rand(1, 3), rand(-2, 2)), life: rand(0.2, 0.5), size: [0.04, 0.02], col: [6, 3, 1], add: 1, spr: 18, g: 9 }); }
      if (D.go?.out && quick > 1 && !wet && Math.random() < dt * 30 * clamp01(quick / 5)) { const p = at([s * R, 0.12, (K.tank ? rand(-0.8, 0.8) : -0.6) * K.long]); P.add({ p, v: V(-fxd * quick * 0.4 + rand(-1, 1), rand(0.6, 2.4), -fzd * quick * 0.4 + rand(-1, 1)), life: rand(0.2, 0.55), size: [0.045, 0.02], col: [6, 2.8, 0.7], add: 1, spr: 18, g: 9, floor: true }); }
    }
    // Hurt: grey smoke, then black smoke and flames. A wreck burns for a while.
    const wreck = v.state === 'wreck', bad = wreck ? clamp01((34 - v.t) / 10) : v.health < 0.5 ? (0.5 - v.health) * 1.5 : 0, flames = wreck ? clamp01((26 - v.t) / 8) : v.burning ? 0.5 : 0, deck = () => at([rand(-0.7, 0.7) * K.wide * 0.8, K.tall * (K.tank ? 0.95 : 0.75), K.long * (K.tank ? rand(0.2, 0.75) : rand(-0.6, 0.6))]);
    this.fire += dt * (bad * 16 + 2 * +wreck); while (this.fire > 1) { this.fire--; if (bad <= 0) continue; const dark = wreck || v.burning ? 0.07 : 0.3; P.add({ p: deck(), v: V(rand(0.1, 0.6), rand(1.2, 2.6), rand(-0.2, 0.3)), life: rand(1.6, wreck ? 5 : 3), size: [0.4, rand(1.6, wreck ? 4 : 2.4)], col: [dark, dark * 0.95, dark * 0.9], alpha: 0.16 + 0.3 * bad, spr: SMOKE(), fadeIn: 0.15, spin: rand(-0.4, 0.4), drag: 0.35 }); }
    if (flames > 0 && Math.random() < dt * 26 * flames * (K.tank ? 1.5 : 1)) { const p = deck(); P.add({ p, v: V(rand(-0.15, 0.25), rand(1, 2.2), rand(-0.15, 0.15)), life: rand(0.4, 0.85), size: [rand(0.8, 1.4), 0.3], col: pick([[1.5, 0.42, 0.05], [1.9, 0.8, 0.14], [1.15, 0.22, 0.03]]), spr: 8 + (Math.random() < 0.5 ? 1 : 0), add: 0.3, alpha: 0.95, spin: rand(-2, 2), fadeIn: 0.15 }); if (Math.random() < 0.4) P.add({ p: p.clone(), v: V(rand(-0.6, 0.9), rand(2, 4), rand(-0.6, 0.6)), life: rand(0.8, 2), size: [0.03, 0.01], col: [7, 2.6, 0.6], add: 1, spr: 18 }); }
  }
}

export class Garage {
  /** `body()` makes a Character; take / give: guns from the rack. */
  constructor({ scene, files, fleet, map, fx, audio, body, take, give, make, camera, mine, me, wear, looks, riders = 12 }) {
    Object.assign(this, { scene, fleet, map, fx, audio, take, give, camera, mine, me, wear, looks }); Rider.looks = looks; this.ring = new THREE.CircleGeometry(1, 40); this.parts = {}; this.spots = {}; this.bands = {}; this.stick = {}; const seen = new Map();
    for (const file of files) file.scene.updateWorldMatrix(true, true); for (const o of files.flatMap((f) => f.scene.children)) { const g = o.geometry || o.children[0]?.geometry; if (!seen.has(g)) seen.set(g, bake(o)); this.parts[o.name] = seen.get(g); this.spots[o.name] = o.position.clone(); if (o.name.endsWith('_Decals')) this.stick[o.name.slice(0, -7)] = o; }
    this.marks = new Marks(scene); this.riders = [...Array(riders)].map(() => new Rider(body())); this.list = fleet.list.map((v) => make(this, v));
  }
  of(v) { return this.list[this.fleet.list.indexOf(v)]; }
  /** The vehicle a person drives wears their colours, until it is gone or somebody else's. */
  colours() { for (const o of this.list) { const v = o.v; if (v.state === 'gone') { if (o.dressed) { dress(o, null); o.look = null; } continue; } const k = !v.K.rails && v.driver?.human && this.looks?.(v.driver); if (k && o.look !== k) { dress(o, k); o.look = k; } } }
  update(dt, at, reach) { this.colours(); for (const B of this.list) { const v = B.v; if (v.live && !v.K.air && Math.abs(v.v) > 0.8) this.map.grass.press(v.pos.x, v.pos.z, v.K.tank ? 1.5 : 0.8); if (v.state === 'gone' || Math.hypot(v.pos.x - at.x, v.pos.z - at.z) > reach + (v.K.air ? 45 : v.K.rails ? 26 : 9)) B.hide(); else B.update(dt); } }
  /** Drawn once behind the loading screen. */
  warm(p) { for (const B of this.list) { B.root.visible = true; B.root.traverse((o) => { if (o.isMesh && o.matrix) o.matrix.setPosition(p); }); } }
  clear() { this.marks.clear(); for (const B of this.list) { B.clean(); if (B.dressed) dress(B, null); B.look = null; } }
}
