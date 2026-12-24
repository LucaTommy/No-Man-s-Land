import { COAT, bare } from './coat.js';
import * as THREE from 'three';
import { clone as copyRig } from 'three/addons/utils/SkeletonUtils.js';
import { V, clamp, clamp01, damp, rand } from '../math.js';
import { WATER } from './land.js';
import { MAP } from './maps/index.js';
import { swell, calm } from './waves.js';
import { capped } from './winter.js';
import { hulks } from './desert.js';
import DECK from './ship_deck.json';
import { coat, shape } from './pieces.js';
import { carrierFloors } from './carrier.js';

// What floats: the anchored battleship (flag F of Cape Anvil, a deck to fight on), the piers, and how every boat looks: the WW2 naval
// pack by winyunq (CC BY 4.0, see public/models/ships/ATTRIBUTION.txt), repainted in our two armies' greys, with turrets that follow
// their gunners, smoke from the funnels, spray off the bow and a band of foam behind.

const SHIPS = {}, a = V(), b = V(), c = V(), q1 = new THREE.Quaternion(), m1 = new THREE.Matrix4(), e1 = new THREE.Euler(0, 0, 0, 'YXZ'), Y = V(0, 1, 0), Z = V(0, 0, 1), SMOKE = () => 5 + ((Math.random() * 3) | 0);
const WALK = 6.6, DECKY = 4.6;                         // over the water line: higher than WALK is a wall, the deck itself lies at DECKY
/** The army's paint: grey-blue for the first, warmer grey for the second, plain grey for the battleship nobody owns. */
const TINT = [[0.74, 0.8, 0.86], [0.92, 0.88, 0.78], [0.82, 0.83, 0.82]];
export const ships = (files) => Object.assign(SHIPS, files);
/** The airliner or the oil rig, as modelled. */
export const hulkModel = (name) => SHIPS.gulf.scene.getObjectByName(name);
/** A ship from public/models/rigged, turned the way the pack's ships lie (bow along +x) and given the marks a Vessel looks for: bow, stern, funnel. */
export function adapt(g) {
  const inner = new THREE.Group(), scene = new THREE.Group(), box = new THREE.Box3().setFromObject(g.scene), mark = (n, x, y, z) => { const o = new THREE.Object3D(); o.name = n; o.position.set(x, y, z); inner.add(o); }; for (const o of [...g.scene.children]) inner.add(o); inner.rotation.y = -Math.PI / 2; scene.add(inner);
  mark('Wake_Stern', 0, 0, box.max.z * 0.95); mark('Bow_Splash', 0, 0, box.min.z * 0.93); mark('Smoke_01', 0, box.max.y * 0.75, 0); return { scene, animations: [] };
}
/** A boat as the game holds it (bow ahead, along -z), for pictures. */
const hullOf = (K) => (K.root ? SHIPS[K.model].scene.getObjectByName(K.root) : SHIPS[K.model].scene);
export function boatModel(K) { const o = copyRig(hullOf(K)), g = new THREE.Group(); o.rotation.y = Math.PI / 2; o.scale.set(...K.size); repaint(o, TINT[K.team]); g.add(o); return g; }

/** Paler and greyer than the pack's paint, in one of the armies' tints; burns black. */
export function repaint(root, tint) {
  const U = { tint: { value: new THREE.Color(...tint) }, burn: { value: 0 }, ...bare() }; U.cT.value.set(0.05, 0.1, 0.93, 1.1); const done = new Map();
  root.traverse((o) => {
    if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; o.frustumCulled = false; let m = done.get(o.material); if (!m) {
      m = o.material.clone(); m.envMapIntensity = 0.7; m.onBeforeCompile = (s) => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 kPos;').replace('#include <begin_vertex>', '#include <begin_vertex>\nkPos=vec3(position.z,position.y,-position.x);'); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 kPos; uniform vec3 tint; uniform float burn; ${COAT}`).replace('#include <map_fragment>', `#include <map_fragment>
        { float l=dot(diffuseColor.rgb,vec3(.3,.59,.11)); diffuseColor.rgb=mix(vec3(l),diffuseColor.rgb,.4)*tint*1.08; diffuseColor.rgb=coated(diffuseColor.rgb,kPos); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.03,.028,.025),burn); }`); };
      m.customProgramCacheKey = () => 'ship'; done.set(o.material, m);
    } o.material = m;
  }); return U;
}

// --- the battleship and the piers: ground to stand on ---------------------------------------------------------------------------
/** Decks and plank walks for the map's land, and the battleship's turrets and bridge as walls. Called before anything else is built. */
export function decks(map) {
  const list = [], S = MAP.ship; if (S) {
    const c0 = Math.cos(S.yaw || 0), s0 = Math.sin(S.yaw || 0), { nx, nz, step } = DECK, top = DECK.top, g = new Float32Array(nx * nz), wall = (k) => top[k] >= WALK;
    for (let k = 0; k < g.length; k++) g[k] = top[k] < -90 ? -99 : wall(k) ? DECKY : top[k];
    list.push({ grid: g, nx, nz, step, x: S.x, z: S.z, c: c0, s: s0, flip: 1, y: WATER });
    // Walls: rectangles of cells that stand higher than a man can step, in bands of height so cover is as tall as what you see.
    const used = new Uint8Array(nx * nz), band = (k) => Math.ceil((top[k] - WALK) / 2.5); let n = 0;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i; if (!wall(k) || used[k]) continue; const B = band(k); let i1 = i; while (i1 + 1 < nx && wall(j * nx + i1 + 1) && !used[j * nx + i1 + 1] && band(j * nx + i1 + 1) === B) i1++;
      let j1 = j; for (;;) { const r = j1 + 1; if (r >= nz) break; let ok = true; for (let x = i; x <= i1 && ok; x++) { const q = r * nx + x; ok = wall(q) && !used[q] && band(q) === B; } if (!ok) break; j1 = r; }
      let hi = 0; for (let r = j; r <= j1; r++) for (let x = i; x <= i1; x++) { used[r * nx + x] = 1; hi = Math.max(hi, top[r * nx + x]); }
      const u = ((i + i1) / 2) * step - (nx - 1) * step * 0.5, v = ((j + j1) / 2) * step - (nz - 1) * step * 0.5, x = S.x + u * c0 + v * s0, z = S.z - u * s0 + v * c0;
      const box = map.solids.put(x, z, (i1 - i + 1) * step, (j1 - j + 1) * step, hi - DECKY + 0.4, S.yaw || 0, WATER + DECKY - 0.4, 'ship'); box.steel = true; n++;
    }
    map.shipWalls = n;
  }
  if (MAP.hulks) list.push(...hulks(map)); if (MAP.carrier) list.push(...carrierFloors(map));
  for (const P of MAP.piers || []) { const yaw = P.yaw || 0; list.push({ x: P.x, z: P.z, hw: P.len / 2, hd: P.w / 2, c: Math.cos(yaw), s: Math.sin(yaw), y0: P.y0 ?? 0.45, y1: P.y1 ?? P.y0 ?? 0.45 }); }
  return list;
}

/** A flat pier: the same four metres of planks and posts again and again. */
let TILE = null; const PIER = 0.12;                                  // how high its boards lie
function jetty(scene, P, yaw, y0) {
  if (!TILE) { const g = shape('Pier').clone(), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) - PIER; p.setY(i, y < -1 ? y * 1.5 : y); } const m = coat().clone(); TILE = { g, m: capped(m, 0.85) }; }
  const n = Math.max(1, Math.round(P.len / 4)), l = P.len / n, M = new THREE.InstancedMesh(TILE.g, TILE.m, n), at = m2(P.x, P.z, yaw); for (let i = 0; i < n; i++) M.setMatrixAt(i, m1.compose(a.set(-P.len / 2 + (i + 0.5) * l, y0 - 0.02, 0), q1.identity(), b.set(l / 4, 1, P.w / 4)).premultiply(at)); M.castShadow = M.receiveShadow = true; M.computeBoundingSphere(); scene.add(M);
}
/** Wooden piers on posts, and the gangway up the battleship's side. Drawn once, as one mesh. */
export function piers(scene) {
  const parts = [], plank = new THREE.BoxGeometry(1, 1, 1);
  for (const P of MAP.piers || []) {
    const yaw = P.yaw || 0, y0 = P.y0 ?? 0.45, y1 = P.y1 ?? y0; if (y0 === y1 && !P.rail && !P.span) { jetty(scene, P, yaw, y0); continue; } const n = Math.ceil(P.len / 0.6), slope = Math.atan2(y1 - y0, P.len);
    for (let i = 0; i < n; i++) { const u = -P.len / 2 + (i + 0.5) * (P.len / n), y = y0 + (y1 - y0) * (u / P.len + 0.5); m1.compose(a.set(u, y - 0.08, 0), q1.setFromEuler(e1.set(0, 0, slope)), b.set(P.len / n - 0.06, 0.12, P.w * (0.96 + 0.08 * Math.sin(i * 7.1)))); parts.push(m1.clone().premultiply(m2(P.x, P.z, yaw))); }
    if (P.span) for (const s of [-1, 1]) { const y = (y0 + y1) / 2; m1.compose(a.set(0, y - 0.75, s * (P.w / 2 - 0.25)), q1.identity(), b.set(P.len, 1.3, 0.35)); parts.push(m1.clone().premultiply(m2(P.x, P.z, yaw))); }
    if (!P.span) for (let u = -P.len / 2 + 0.3; u <= P.len / 2; u += 3.2) for (const s of [-1, 1]) { const y = y0 + (y1 - y0) * (u / P.len + 0.5); m1.compose(a.set(u, (y - 4.4) / 2, s * (P.w / 2 - 0.15)), q1.identity(), b.set(0.28, y + 4.4, 0.28)); parts.push(m1.clone().premultiply(m2(P.x, P.z, yaw))); }
    if (P.rail) for (const s of [-1, 1]) { const y = (y0 + y1) / 2; m1.compose(a.set(0, y + 0.9, s * (P.w / 2 - 0.05)), q1.setFromEuler(e1.set(0, 0, slope)), b.set(P.len, 0.07, 0.07)); parts.push(m1.clone().premultiply(m2(P.x, P.z, yaw))); }
  }
  if (!parts.length) return null; const mat = capped(new THREE.MeshStandardMaterial({ color: MAP.desert ? '#85796a' : '#5b4a39', roughness: 0.9 }), 0.85), M = new THREE.InstancedMesh(plank, mat, parts.length); parts.forEach((m, i) => M.setMatrixAt(i, m)); M.castShadow = M.receiveShadow = true; M.frustumCulled = false; scene.add(M); return M;
}
const m2 = (x, z, yaw) => new THREE.Matrix4().compose(V(x, 0, z), new THREE.Quaternion().setFromAxisAngle(Y, yaw), V(1, 1, 1));

/** The battleship at anchor: heavy enough that the swell hardly moves it. Smoke from the funnel, chains down to the sea. */
export class Moored {
  constructor(scene) {
    const S = MAP.ship, G = SHIPS.battleship; this.S = S; this.root = G.scene.clone(true); repaint(this.root, TINT[2]); if (MAP.snow) { const done = new Map(); this.root.traverse((o) => { if (!o.isMesh) return; const one = (m) => { if (!done.has(m)) done.set(m, capped(m.clone(), 0.72)); return done.get(m); }; o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material); }); } this.root.scale.setScalar(DECK.scale); this.root.position.set(S.x, WATER, S.z); this.root.rotation.y = S.yaw || 0; scene.add(this.root);
    this.root.updateMatrixWorld(true); this.funnel = []; this.root.traverse((o) => { if (/Funnel.*Smoke/.test(o.name)) this.funnel.push(o.getWorldPosition(V())); }); this.t = 0; this.puff = 0;
  }
  update(dt, fx, near) { this.t += dt; this.root.rotation.z = Math.sin(this.t * 0.31) * 0.004; if (!near) return; this.puff += dt * 3; while (this.puff > 1) { this.puff--; for (const p of this.funnel) fx.P.add({ p: p.clone().add(V(rand(-0.6, 0.6), 0, rand(-0.6, 0.6))), v: V(rand(0.4, 1.2), rand(1.6, 2.6), rand(-0.3, 0.3)), life: rand(3, 6), size: [1.2, rand(4, 7)], col: [0.16, 0.155, 0.15], alpha: 0.22, spr: SMOKE(), drag: 0.3, spin: rand(-0.3, 0.3), fadeIn: 0.2 }); } }
}

// --- the boats --------------------------------------------------------------------------------------------------------------------
/** A band of foam behind a boat: points dropped as it goes, spreading and fading, riding the swell. */
class Wake {
  constructor(scene) {
    this.n = 48; this.pts = []; const g = new THREE.BufferGeometry(); this.pos = new Float32Array(this.n * 2 * 3); this.k = new Float32Array(this.n * 2 * 2); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('k', new THREE.BufferAttribute(this.k, 2));
    const ix = []; for (let i = 0; i < this.n - 1; i++) { const a0 = i * 2; ix.push(a0, a0 + 1, a0 + 2, a0 + 1, a0 + 3, a0 + 2); } g.setIndex(ix); this.g = g;
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { time: { value: 0 } }, vertexShader: 'attribute vec2 k; varying vec2 vk; varying vec2 wp; void main(){ vk=k; wp=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec2 vk; varying vec2 wp; uniform float time; float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5); } float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){ float e=abs(vk.x), f=n(wp*1.3+time*.2)*.6+n(wp*4.1-time*.3)*.4, edge=smoothstep(.55,1.,e+.25*(f-.5)), mid=1.-smoothstep(.0,.5,e), a=vk.y*(edge*.9+mid*.45)*smoothstep(.25,.65,f+vk.y*.3); gl_FragColor=vec4(vec3(.8,.83,.8),a*.85); }` });
    this.m = new THREE.Mesh(g, m); this.m.frustumCulled = false; this.m.renderOrder = 2; scene.add(this.m); this.t = 0;
  }
  update(dt, v, stern, w, map) {
    this.t += dt; this.m.material.uniforms.time.value = this.t; const q = Math.abs(v.v); this.drop = (this.drop || 0) - dt;
    if (this.drop < 0 && v.live && q > 0.8) { this.drop = 0.22; this.pts.unshift({ x: stern.x, z: stern.z, sx: -Math.cos(v.yaw), sz: Math.sin(v.yaw), w, t: 0, q: clamp01(q / 12) }); if (this.pts.length > this.n) this.pts.pop(); }
    for (const o of this.pts) o.t += dt; while (this.pts.length && this.pts[this.pts.length - 1].t > 9) this.pts.pop(); const P = this.pos, K = this.k, g = map.land;
    for (let i = 0; i < this.n; i++) { const o = this.pts[Math.min(i, this.pts.length - 1)]; if (!o) { K[i * 4 + 1] = K[i * 4 + 3] = 0; continue; } const half = o.w * (1 + o.t * 0.9), s = calm(g.ground(o.x, o.z), WATER), y = WATER + swell(o.x, o.z) * s + 0.06, fade = i >= this.pts.length ? 0 : (1 - o.t / 9) * o.q * Math.min(1, o.t * 4 + (i ? 0.4 : 0));
      for (const [j, side] of [[0, -1], [1, 1]]) { const k = (i * 2 + j) * 3; P[k] = o.x + o.sx * half * side; P[k + 1] = y; P[k + 2] = o.z + o.sz * half * side; K[(i * 2 + j) * 2] = side; K[(i * 2 + j) * 2 + 1] = fade; } }
    this.g.attributes.position.needsUpdate = this.g.attributes.k.needsUpdate = true; this.m.visible = this.pts.length > 1;
  }
}

export class Vessel {
  constructor(garage, v) {
    Object.assign(this, { garage, v }); const K = v.K, G = SHIPS[K.model]; this.root = copyRig(hullOf(K)); this.U = repaint(this.root, TINT[K.team]); this.root.matrixAutoUpdate = false; garage.scene.add(this.root); this.root.visible = false;
    const node = (n) => this.root.getObjectByName(n); this.bones = K.seats.map((S) => (S.bone ? S.bone.map(node) : null)); this.wakeAt = node(`Wake_Stern${K.tail || ''}`); this.bowAt = node(`Bow_Splash${K.tail || ''}`); this.twins = K.seats.map((S) => S.twin?.map(node)); this.watch = (K.guards || []).map((q) => (q.bone || []).map(node)); this.tube = K.mortar?.bone?.map(node); this.radar = K.radar && node(K.radar); this.smoke = (K.smoke || []).map(node).filter(Boolean); this.sight = node('Periscopes_Raise');
    const clip = G.animations?.find((o) => /Equipment/.test(o.name)); if (clip) { this.mixer = new THREE.AnimationMixer(this.root); this.ramp = this.mixer.clipAction(clip); this.ramp.play(); this.ramp.paused = true; }
    this.guns = K.seats.map((S) => { if (!S.gun) return null; const m = new THREE.Mesh(garage.parts[S.gun], garage.mat || (garage.mat = new THREE.MeshStandardMaterial({ color: '#3a3a36', roughness: 0.6, metalness: 0.3 }))); m.matrixAutoUpdate = false; m.castShadow = true; m.frustumCulled = false; garage.scene.add(m); return m; });
    if (K.mortar?.big) {      // the great mortar of the battleship: a turntable, two cheeks and a barrel as wide as a man is tall
      const mat = new THREE.MeshStandardMaterial({ color: '#4d5358', roughness: 0.55, metalness: 0.45 }), dark = new THREE.MeshStandardMaterial({ color: '#15171a', roughness: 0.8 }), part = (g, m, x, y, z, to) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; to.add(o); return o; };
      const g = (this.big = new THREE.Group()), t = (this.bigYaw = new THREE.Group()), b = (this.bigTube = new THREE.Group()); g.matrixAutoUpdate = false; g.add(t); t.add(b); b.position.y = 1.7; part(new THREE.CylinderGeometry(3, 3.3, 0.8, 18), mat, 0, 0, 0, t); for (const s of [-1, 1]) part(new THREE.BoxGeometry(0.5, 2.6, 2.6), mat, s * 1.75, 1.3, 0, t);
      const tube = (r0, r1, l, z, m) => { const o = part(new THREE.CylinderGeometry(r0, r1, l, 18), m, 0, 0, z, b); o.rotation.x = -Math.PI / 2; }; tube(1.25, 1.5, 3.2, 0, mat); tube(1.1, 1.2, 3.4, -3.1, mat); tube(1.35, 1.35, 0.5, -4.8, mat); tube(0.95, 0.95, 0.1, -5.06, dark); garage.scene.add(g);
    }
    this.scale = V(...K.size); this.fix = new THREE.Matrix4().compose(V(), new THREE.Quaternion().setFromAxisAngle(Y, Math.PI / 2), this.scale); this.stands(); this.riders = K.seats.map(() => null); this.wake = new Wake(garage.scene); this.spray = this.fume = this.fire = 0;
  }
  /** Every gun that does not belong to the ship's model stands on a post that reaches down to the deck below it. */
  stands() {
    this.posts = []; const { K } = this.v; if (!this.guns.some(Boolean)) return; this.root.matrix.copy(this.fix); this.root.updateMatrixWorld(true); const R = new THREE.Raycaster();
    this.guns.forEach((g, i) => { if (!g) return; const p = K.seats[i].mount; R.set(p, V(0, -1, 0)); const h = R.intersectObject(this.root, true)[0]?.distance; if (!(h > 0.15 && h < 5)) return; const o = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.15, h, 10).translate(0, -h / 2, 0), this.garage.mat), f = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.4, 0.08, 12).translate(0, 0.04 - h, 0), this.garage.mat); o.add(f); o.matrixAutoUpdate = false; o.castShadow = f.castShadow = true; o.at = p; this.garage.scene.add(o); this.posts.push(o); o.visible = false; });
  }
  clean() { this.U.burn.value = 0; }
  blow() { this.U.burn.value = 1; }
  hide() { if (this.root.visible) { this.root.visible = false; for (const o of this.posts) o.visible = false; if (this.big) this.big.visible = false; for (const g of this.guns) if (g) g.visible = false; this.wake.m.visible = false; } this.riders.forEach((r, i) => r && this.release(i)); }
  release(i) { const r = this.riders[i]; if (!r) return; r.char.root.visible = false; if (r.gun) { r.gun.group.visible = false; this.garage.give(r.gun); r.gun = null; } r.s = null; this.garage.riders.push(r); this.riders[i] = null; }
  update(dt) {
    const v = this.v, K = v.K, G = this.garage, P = G.fx.P, live = v.live, wreck = v.state === 'wreck'; this.root.visible = true; if (this.big) { this.big.visible = true; const T = v.tube_ || { yaw: 0, pitch: 0.9 }, k = Math.min(1, dt * 1.6), A = this.big; A.matrix.makeTranslation(K.mortar.at[0], K.mortar.at[1] - 1.7, K.mortar.at[2]).premultiply(v.hull); A.matrixWorldNeedsUpdate = true; this.bigYaw.rotation.y += Math.atan2(Math.sin(T.yaw - this.bigYaw.rotation.y), Math.cos(T.yaw - this.bigYaw.rotation.y)) * k; this.bigTube.rotation.x += (T.pitch - this.bigTube.rotation.x) * k; } this.root.matrix.multiplyMatrices(v.hull, this.fix); this.root.matrixWorldNeedsUpdate = true; if (wreck) this.U.burn.value = Math.max(this.U.burn.value, 0.7);
    // Turrets follow their gunners; the yaw bones turn about the model's up, the pitch bones about its side.
    K.seats.forEach((S, i) => { const B = this.bones[i]; if (!B) return; const w = v.mounts[i]; B[0]?.quaternion.setFromAxisAngle(Y, (w.yaw || 0) - (S.face || 0)); B[1]?.quaternion.setFromAxisAngle(Z, (w.pitch || 0) * (S.face ? -1 : 1)); });      // the after turret's hinge looks the other way
    this.twins.forEach((B, i) => { if (!B) return; const w = v.mounts[i]; B[0]?.quaternion.setFromAxisAngle(Y, w.yaw || 0); B[1]?.quaternion.setFromAxisAngle(Z, w.pitch || 0); }); this.watch.forEach((B, i) => { const C = v.guards[i]; B[0]?.quaternion.setFromAxisAngle(Y, C.yaw); B[1]?.quaternion.setFromAxisAngle(Z, C.pitch); }); if (this.radar && live) this.radar.rotation.y += dt * 1.6;
    if (this.tube) { const T = v.tube_ || { yaw: 0, pitch: 0.9 }; this.ty = damp(this.ty || 0, T.yaw, 4, dt); this.tp = damp(this.tp ?? 0.9, T.pitch, 4, dt); this.tube[0]?.quaternion.setFromAxisAngle(Y, this.ty); this.tube[1]?.quaternion.setFromAxisAngle(Z, this.tp); }
    if (this.sight) this.sight.position.y = 5.6 + clamp01(v.depth / 2) * 3;
    if (this.ramp) { this.ramp.time = clamp01(v.ramp) * this.ramp.getClip().duration * 0.999; this.mixer.update(0); }
    for (const o of this.posts) { o.visible = !wreck; o.matrix.makeTranslation(o.at.x, o.at.y, o.at.z).premultiply(v.hull); o.matrixWorldNeedsUpdate = true; }
    this.guns.forEach((g, i) => { if (!g) return; const S = K.seats[i], w = v.mounts[i]; g.visible = !wreck; q1.setFromEuler(e1.set(w.pitch, w.yaw, 0)); m1.compose(a.copy(S.mount).addScaledVector(b.set(0, 0, 1).applyQuaternion(q1), (w.kick || 0) * 0.04), q1, c.set(1, 1, 1)); g.matrix.copy(m1.premultiply(v.hull)); g.matrixWorldNeedsUpdate = true; (v.gunQ ||= new THREE.Quaternion()).setFromRotationMatrix(g.matrix); });
    this.root.updateMatrixWorld(true); const q = Math.abs(v.v), stern = this.wakeAt.getWorldPosition(a).clone(), bow = this.bowAt.getWorldPosition(b).clone(), under = K.dive && v.depth > 1.2;
    this.wake.update(dt, v, stern, K.wide * (under ? 0.6 : 1), G.map);
    // Spray off the bow, more when it slams into a wave; foam churned up at the stern.
    const slam = Math.max(0, -v.heave.pv) * 6 + Math.max(0, -v.heave.v) * 1.5; this.spray += dt * (live && q > 3 && !under ? (q * 1.6 + slam * 22) : 0); while (this.spray > 1) { this.spray--; const s = Math.random() < 0.5 ? -1 : 1, side = V(-Math.cos(v.yaw) * s, 0, Math.sin(v.yaw) * s), p = bow.clone().addScaledVector(side, K.wide * 0.5); p.y = Math.max(p.y, WATER) + 0.15; P.add({ p, v: side.multiplyScalar(rand(1.5, 4) + q * 0.18).add(V(v.vel.x * 0.5, rand(1.5, 3.5) + slam * 2, v.vel.z * 0.5)), life: rand(0.6, 1.2), size: [0.25, rand(0.9, 1.8)], col: [0.82, 0.86, 0.86], alpha: 0.3, spr: SMOKE(), g: 6, drag: 0.8, fadeIn: 0.04 }); }
    if (live && q > 1 && Math.random() < dt * q * 1.2) P.add({ p: stern.clone().setY(WATER + 0.25).add(V(rand(-0.6, 0.6), 0, rand(-0.6, 0.6))), v: V(rand(-0.6, 0.6), rand(0.4, 1.4), rand(-0.6, 0.6)), life: rand(0.8, 1.5), size: [0.4, rand(1.2, 2.2)], col: [0.78, 0.82, 0.8], alpha: 0.22, spr: SMOKE(), drag: 1.5, g: 1.5 });
    // Funnel smoke at work; hurt it smokes black, a wreck burns and steams as it goes down.
    this.fume += dt * (live && !under ? 2 + q * 0.4 : 0); while (this.fume > 1 && this.smoke.length) { this.fume--; const p = this.smoke[(Math.random() * this.smoke.length) | 0].getWorldPosition(V()); P.add({ p, v: V(-v.vel.x * 0.4 + rand(-0.3, 0.3), rand(1, 2), -v.vel.z * 0.4 + rand(-0.3, 0.3)), life: rand(1.6, 3.2), size: [0.5, rand(2, 3.4)], col: [0.2, 0.19, 0.18], alpha: 0.2, spr: SMOKE(), drag: 0.6, fadeIn: 0.1 }); }
    const bad = wreck ? clamp01((34 - v.t) / 12) : v.health < 0.5 ? (0.5 - v.health) * 1.6 : 0; this.fire += dt * bad * 14; while (this.fire > 1) { this.fire--; const p = a.set(rand(-0.6, 0.6) * K.wide, K.tall, rand(-0.6, 0.6) * K.long).applyMatrix4(v.hull).clone(); if (p.y < WATER) { p.y = WATER + 0.2; P.add({ p, v: V(rand(-0.5, 0.5), rand(1, 2.5), rand(-0.5, 0.5)), life: rand(1, 2), size: [0.5, 2.2], col: [0.75, 0.77, 0.76], alpha: 0.25, spr: SMOKE(), drag: 1 }); continue; } P.add({ p, v: V(rand(0.1, 0.5), rand(1.2, 2.4), rand(-0.2, 0.3)), life: rand(1.6, 4.5), size: [0.5, rand(2, 4)], col: [0.07, 0.066, 0.06], alpha: 0.2 + 0.3 * bad, spr: SMOKE(), fadeIn: 0.15, spin: rand(-0.4, 0.4), drag: 0.35 }); if (wreck || v.burning) P.add({ p: p.clone(), v: V(rand(-0.15, 0.25), rand(1, 2), rand(-0.15, 0.15)), life: rand(0.4, 0.8), size: [rand(0.9, 1.5), 0.3], col: [1.6, 0.5, 0.08], spr: 8 + (Math.random() < 0.5 ? 1 : 0), add: 0.3, alpha: 0.9 }); }
    for (let i = 0; i < K.seats.length; i++) { const s = v.crew[i], S = K.seats[i], want = live && s?.alive && !S.shut && !under; let r = this.riders[i]; if (r && (!want || r.s !== s)) { this.release(i); r = null; } if (want && !r && (r = G.riders.pop())) { r.s = s; this.riders[i] = r; if (S.role === 'ride') r.gun = G.take(s.gun.id); } if (r) r.pose(dt, v, i, s, r.gun); }
  }
}
