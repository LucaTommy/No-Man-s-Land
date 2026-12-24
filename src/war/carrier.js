import * as THREE from 'three';

import { MAP } from './maps/index.js';
import DECK from './carrier_deck.json';
import { LIFTS, QUAY, RAMPS } from './maps/iron-island.js';

// The stranded aircraft carrier: a deck fifteen metres up that people walk and tanks drive on, two lifts in it that go down to the quay,
// and the ways aboard. For the land her deck is one more floor (land.js); a lift is a floor whose height changes.
// `carrier_deck.json` comes from tools/export_carrier.py: how far the deck reaches to each side, and what stands on it.

const S = MAP.carrier, NX = 90, NZ = 334;
export const lifts = LIFTS.map((l, i) => ({ ...l, i, y: S?.y ?? 0, floor: null }));
const on = (l, x, z, m = 0) => Math.abs(x - l.x) <= l.w / 2 + m && Math.abs(z - l.z) <= l.d / 2 + m;
/** Is there deck at this place, lifts included? */
export const deck = (x, z) => { const r = Math.floor((z - S.z - DECK.from) / DECK.step), u = x - S.x; return r >= 0 && r < DECK.left.length && u >= DECK.left[r] - 0.4 && u <= DECK.right[r] + 0.4; };
export const height = (l, y) => { l.y = y; l.floor.y0 = l.floor.y1 = y; };
const slope = (R) => { const [x0, z0, y0] = R.a, [x1, z1, y1] = R.b, yaw = Math.atan2(-(z1 - z0), x1 - x0), len = Math.hypot(x1 - x0, z1 - z0); return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, hw: len / 2, hd: R.w / 2, c: Math.cos(yaw), s: Math.sin(yaw), yaw, y0, y1, len }; };

/** Everything one can stand on, and her tower as walls. Called before anything else is built. */
export function carrierFloors(map) {
  const g = new Float32Array(NX * NZ).fill(-99); for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const x = S.x + i - NX / 2, z = S.z + j - NZ / 2; if (deck(x, z) && !lifts.some((l) => Math.abs(z - l.z) <= l.d / 2 - 0.4 && x >= l.x - l.w / 2 + 0.4)) g[j * NX + i] = 0; }
  for (const [x, z, w, d, h] of DECK.walls) { const b = map.solids.put(S.x + x, S.z + z, w, d, h + 0.3, 0, S.y - 0.3, 'ship'); b.steel = true; }
  return [{ grid: g, nx: NX, nz: NZ, step: 1, x: S.x, z: S.z, c: 1, s: 0, flip: 1, y: S.y }, ...lifts.map((l) => (l.floor = { x: l.x, z: l.z, hw: l.w / 2 + 0.6, hd: l.d / 2 + 0.6, c: 1, s: 0, y0: S.y, y1: S.y })), ...RAMPS.map(slope)];
}

/** For the maps: her outline from above, her tower, the lifts and the ways aboard. */
export const plan = () => ({ hull: [...DECK.right.map((r, i) => [S.x + r, S.z + DECK.from + i * DECK.step]), ...DECK.left.map((l, i) => [S.x + l, S.z + DECK.from + i * DECK.step]).reverse()], tower: DECK.walls.map(([x, z, w, d]) => [S.x + x - w / 2, S.z + z - d / 2, w, d]), lifts: lifts.map((l) => [l.x - l.w / 2, l.z - l.d / 2, l.w, l.d]), ways: RAMPS });
/** Nothing grows here: the ship, her berth and the quay of the port. */
export const bare = (x, z) => (x > 20 && x < 184 && z > -156 && z < 226) || deck(x, z) || RAMPS.some((R) => { const k = slope(R), dx = x - k.x, dz = z - k.z; return Math.abs(dx * k.c - dz * k.s) < k.hw + 4 && Math.abs(dx * k.s + dz * k.c) < k.hd + 1.5; });
/** May a thing be put here? Not on a lift, at the end of a way aboard, on a catapult, or at the edge. */
export const free = (x, z) => { if (lifts.some((l) => on(l, x, z, 5)) || RAMPS.some((R) => { const k = slope(R), dx = x - k.x, dz = z - k.z; return Math.abs(dx * k.c - dz * k.s) < k.hw + 9 && Math.abs(dx * k.s + dz * k.c) < k.hd + 2; })) return false; if (!deck(x, z)) return true; return !(z < -74 && [-5, 3.4].some((c) => Math.abs(x - c) < 2.6)) && [[3, 0], [-3, 0], [0, 3], [0, -3]].every(([a, b]) => deck(x + a, z + b)); };

/** Where her sides are too high to climb, and where only boots can go. The edge of a lift is open while the lift is level with it. */
export function rims(map) {
  const L = map.land, X0 = -130, Z0 = -190, W = 240, D = 430, M = new Uint8Array(W * D), K = RAMPS.map(slope); lifts.forEach((l) => height(l, S.y));
  for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) {
    const x = X0 + i + 0.5, z = Z0 + j + 0.5, h = L.at(x, z); let m = 0; for (const [a, b] of [[0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8], [0.6, 0.6], [-0.6, 0.6], [0.6, -0.6], [-0.6, -0.6]]) m = Math.max(m, Math.abs(L.at(x + a, z + b) - h)); const high = Math.max(h, L.at(x + 0.8, z), L.at(x - 0.8, z), L.at(x, z + 0.8), L.at(x, z - 0.8)) > 2.6;
    if (m > 1.1 && high) M[j * W + i] = 1; else if (K.some((k) => { const dx = x - k.x, dz = z - k.z; return Math.abs(dx * k.c - dz * k.s) < k.hw && Math.abs(dx * k.s + dz * k.c) < k.hd + 0.5; }) && h > 0.6) M[j * W + i] = 2;
    for (const l of lifts) if (on(l, x, z, 1.4) && !on(l, x, z, -1.4)) M[j * W + i] = (x > l.x + l.w / 2 - 1.4 ? 3 : 5) + l.i;      // 3, 4: the side to the quay; 5, 6: the three sides to the deck
  }
  const at = (x, z) => { const i = Math.floor(x - X0), j = Math.floor(z - Z0); return i < 0 || j < 0 || i >= W || j >= D ? 0 : M[j * W + i]; }, shut = (m) => (m === 1 ? true : m < 3 || map.lifted ? false : m < 5 ? lifts[m - 3].y > QUAY + 0.9 : lifts[m - 5].y < S.y - 0.9);
  /** Somebody at `p` on the way to `to` has to wait for a lift: it is on the way, or they stand on one that moves. */
  map.waits = (p, to) => { for (const l of lifts) { const a = on(l, p.x, p.z), b = on(l, to.x, to.z); if (a && l.moves) return true; if (a === b || (!a && !on(l, p.x, p.z, 14))) continue; const q = a ? to : p; if (q.x > l.x + l.w / 2 ? l.y > QUAY + 0.6 : l.y < S.y - 0.6) return true; } return false; };
  map.cliff = (x, z) => shut(at(x, z)); map.moat = (x, z) => { const m = at(x, z); return m === 2 || shut(m) || (!m && !map.deep(x, z) && L.at(x, z) < -1.15); };
}

const eye = { value: new THREE.Vector4(0, 0, 0, 0) };
/** The ship opens where it would hide you: whatever lies between the lens and `eye` is left out, with a ragged edge. */
const opens = (m, cut = '') => { m.onBeforeCompile = (s) => { s.uniforms.shipEye = eye; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 cPos, wPos;').replace('#include <begin_vertex>', '#include <begin_vertex>\ncPos=position; wPos=(modelMatrix*vec4(position,1.)).xyz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 cPos, wPos; uniform vec4 shipEye;').replace('#include <map_fragment>', `${cut ? `if(${cut}) discard;` : ''} if(shipEye.w>0.&&wPos.y>shipEye.y+2.6){ vec3 q=shipEye.xyz-cameraPosition; float l=length(q); q/=l; float t=dot(wPos-cameraPosition,q); if(t<l&&length(wPos-cameraPosition-q*t)<shipEye.w-1.6*fract(sin(dot(floor(gl_FragCoord.xy/2.),vec2(12.98,78.23)))*43758.5)) discard; }\n#include <map_fragment>${cut ? '\ndiffuseColor.rgb=diffuseColor.rgb*.68+vec3(.105,.112,.116);' : ''}`); }; m.customProgramCacheKey = () => `carrier${cut ? 1 : 0}`; return m; };
const mat = (color, roughness = 0.7, metalness = 0.3) => opens(new THREE.MeshStandardMaterial({ color, roughness, metalness }));
/** How she looks. Where a lift is, her own deck is left out and the platform is drawn instead, with the shaft round it. */
export class Carrier {
  constructor(scene, file) {
    const root = (this.root = file.scene), cut = lifts.map((l) => `(abs(cPos.x-(${(l.x - S.x).toFixed(2)}))<${(l.w / 2).toFixed(2)}&&abs(cPos.z-(${(l.z - S.z).toFixed(2)}))<${(l.d / 2).toFixed(2)})`).join('||'), done = new Set(); root.position.set(S.x, S.y, S.z); scene.add(root);
    root.traverse((o) => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; for (const m of [o.material].flat()) { if (done.has(m)) continue; done.add(m); m.metalness = 0.1; m.roughness = 0.85; m.envMapIntensity = 0.7; opens(m, cut); } });
    const grey = mat('#2c3032', 0.9, 0.1), dark = mat('#1d2021', 0.95, 0.1), steel = mat('#5d6a6c'), yellow = mat('#b98a2e', 0.8, 0.1), rust = mat('#7a4a30', 0.85, 0.2), concrete = mat('#8a8880', 0.95, 0), box = (g, m, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
    this.plates = lifts.map((l) => {
      const h = S.y - QUAY; box(scene, dark, 0.3, h, l.d, l.x - l.w / 2 - 0.1, S.y - h / 2 - 0.05, l.z); for (const s of [-1, 1]) { box(scene, dark, l.w, 3.4, 0.3, l.x, S.y - 1.75, l.z + s * (l.d / 2 + 0.1)); box(scene, steel, 0.5, h, 0.5, l.x + l.w / 2 - 0.4, S.y - h / 2, l.z + s * (l.d / 2 - 0.1)); }
      const g = new THREE.Group(); scene.add(g); box(g, grey, l.w - 0.1, 0.7, l.d - 0.1, 0, -0.35, 0); for (const s of [-1, 1]) { box(g, yellow, l.w - 0.6, 0.04, 0.28, 0, 0.01, s * (l.d / 2 - 0.5)); box(g, yellow, 0.28, 0.04, l.d - 0.8, s * (l.w / 2 - 0.5), 0.01, 0); } for (const z of [-5, 0, 5]) box(g, steel, l.w - 1, 0.5, 0.4, 0, -0.9, z); g.position.set(l.x, l.y, l.z); return { l, g };
    });
    // The ways aboard: a crane that fell across her, a road on trestles over the mole, and two floating gangways.
    for (const R of RAMPS) {
      const k = slope(R), g = new THREE.Group(), rise = R.b[2] - R.a[2], len = Math.hypot(k.len, rise); g.position.set(k.x, (R.a[2] + R.b[2]) / 2, k.z); g.rotation.set(0, k.yaw, Math.atan2(rise, k.len), 'YXZ'); scene.add(g); const c = R.kind === 'crane' ? rust : R.kind === 'road' ? concrete : steel;
      box(g, R.kind === 'road' ? concrete : grey, len, 0.3, R.w - 0.2, 0, -0.17, 0); for (const s of [-1, 1]) { box(g, c, len, 0.5, 0.35, 0, -0.35, s * (R.w / 2 - 0.1)); box(g, c, len, 0.09, 0.09, 0, 1.05, s * (R.w / 2 - 0.05)); }
      const n = Math.round(len / 4), P = []; for (let i = 0; i <= n; i++) for (const s of [-1, 1]) P.push([-len / 2 + (i * len) / n, s]); for (const [x, s] of P) box(g, c, 0.1, 1.05, 0.1, x, 0.52, s * (R.w / 2 - 0.05));
      if (R.kind === 'crane') for (let i = 0; i < n; i++) for (const s of [-1, 1]) box(g, c, len / n + 0.9, 0.12, 0.12, -len / 2 + ((i + 0.5) * len) / n, -1.4, s * (R.w / 2 - 0.4), 0, 0, i % 2 ? 0.5 : -0.5); if (R.kind === 'crane') for (const s of [-1, 1]) box(g, c, len, 0.3, 0.3, 0, -2.4, s * (R.w / 2 - 0.4));
      if (R.kind !== 'crane') for (let q = 0.12; q < 0.95; q += 0.15) { const x = R.a[0] + (R.b[0] - R.a[0]) * q, z = R.a[1] + (R.b[1] - R.a[1]) * q, y = R.a[2] + rise * q; for (const s of [-1, 1]) box(scene, c, 0.5, y + 2.4, 0.5, x + Math.sin(k.yaw) * s * (R.w / 2 - 0.6), (y - 2.4) / 2 - 0.4, z + Math.cos(k.yaw) * s * (R.w / 2 - 0.6)); }
    }
  }
  update(p) { eye.value.set(p.x, p.y + 1, p.z, 8.5); for (const { l, g } of this.plates) g.position.y = l.y; }
}
export const near = (l, p, m = 0) => on(l, p.x, p.z, m);
