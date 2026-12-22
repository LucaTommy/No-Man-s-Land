import * as THREE from 'three';
import { V, clamp, lerp, smooth } from '../math.js';
import { TO_CAM } from '../player.js';
import { noise, hash, seeded } from './land.js';
import { MAP } from './maps/index.js';

// Red rock: massifs with sheer, stepped walls that the roads cut canyons through, and natural arches over those roads. The rock is part of
// the ground (land.js draws it and shells dig into it), with boxes inside so nobody walks or drives through. Where a wall would stand
// between you and the camera it is sliced off along your line of sight: the shader does it for the picture, `sight` for the mouse.

const K = MAP.desert?.canyon || null, HX = MAP.size[0] / 2, HZ = MAP.size[1] / 2, STEP = 2, MX = HX + 1, MZ = HZ + 1;      // the same as in land.js, which reads this file before it is done itself
export const CANYON = !!K;
export const cut = { value: new THREE.Vector4(0, 0, 0, 0) };              // the middle of what has to stay visible, and how far around it (0: nothing is sliced)
const TILT = TO_CAM.y / Math.hypot(TO_CAM.x, TO_CAM.z), FX = TO_CAM.x / Math.hypot(TO_CAM.x, TO_CAM.z), FZ = TO_CAM.z / Math.hypot(TO_CAM.x, TO_CAM.z);
let R = null;                                                             // how much rock lies on the ground, on the coarse grid

const seg = (x, z, [x0, z0, x1, z1]) => { const dx = x1 - x0, dz = z1 - z0, t = clamp(((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz || 1), 0, 1); return Math.hypot(x - x0 - dx * t, z - z0 - dz * t); };
/** Rubble at the foot, a cliff, a ledge, a second cliff, a cap. `d`: metres into the rock. */
const wall = (d, h) => (d < 0 ? 2 * smooth(1 + d / 9) : 2 + (h - 2) * (0.5 * smooth(d / 4) + 0.04 * clamp((d - 4) / 5, 0, 1) + 0.33 * smooth((d - 9) / 4) + 0.03 * clamp((d - 13) / 7, 0, 1) + 0.1 * smooth((d - 20) / 4)));

/** Heaps the rock onto the heights `M`. `road`: metres to the edge of the nearest road, on the same grid. */
export function heap(M, road) {
  if (!K) return; R = new Float32Array(MX * MZ); const deep = (heap.deep = new Float32Array(MX * MZ).fill(-99)), all = [...MAP.places.map((p) => [p.x, p.z, p.r + 16]), ...MAP.bases.map((p) => [p.x, p.z, 104])];
  for (let j = 0; j < MZ; j++) for (let i = 0; i < MX; i++) {
    const x = i * STEP - HX, z = j * STEP - HZ, k = j * MX + i, w = noise(x / 46, z / 46, 91), w2 = noise(x / 15, z / 15, 92), e = Math.min(HX - Math.abs(x), HZ - Math.abs(z)); let d = K.rim[0] - e + w * 16 + w2 * 5, h = K.rim[1];
    for (const m of K.mesas) { const q = m[4] - seg(x, z, m) + w * m[4] * 0.3 + w2 * 5; if (q > d) { d = q; h = m[5]; } } if (d < -10) continue;
    d = Math.min(d, road[k] - 7.5 - 2.5 * w2 - 3 * w); for (const [a, b, r] of all) d = Math.min(d, Math.hypot(x - a, z - b) - r + w2 * 4); for (const [x0, z0, x1, z1] of MAP.desert.flats) d = Math.min(d, Math.max(x0 - x, x - x1, z0 - z, z - z1) - 12 + w2 * 4); if (d < -9) continue;
    deep[k] = d; R[k] = wall(d + (d > 4 ? noise(x / 8, z / 8, 93) * 1.6 : 0), h) + (d > 12 ? noise(x / 13, z / 13, 94) * 1.3 : 0); M[k] += R[k];
  }
}
const grid = (A, x, z) => { const u = clamp((x + HX) / STEP, 0, MX - 1.001), v = clamp((z + HZ) / STEP, 0, MZ - 1.001), i = u | 0, j = v | 0, f = u - i, g = v - j, k = j * MX + i; return (A[k] * (1 - f) + A[k + 1] * f) * (1 - g) + (A[k + MX] * (1 - f) + A[k + MX + 1] * f) * g; };
/** How many metres of rock are under your feet here. */
export const rock = (x, z) => (R ? grid(R, x, z) : 0);

/** Boxes inside the rock, as few as fit: what soldiers, tanks and paths go round. */
export function core(map) {
  if (!K) return; const D = heap.deep, W = MX - 1, H = MZ - 1, kind = new Uint8Array(W * H), MOST = 24;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = j * MX + i, d = (D[k] + D[k + 1] + D[k + MX] + D[k + MX + 1]) / 4; kind[j * W + i] = d < 0.8 ? 0 : d < 6 ? 1 : 2; }
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const c = kind[j * W + i]; if (!c) continue; let w = 1, d = 1; while (w < MOST && i + w < W && kind[j * W + i + w] === c) w++;
    grow: while (d < MOST && j + d < H) { for (let q = 0; q < w; q++) if (kind[(j + d) * W + i + q] !== c) break grow; d++; }
    let lo = 1e9, top = 1e9; for (let b = 0; b <= d; b++) for (let a = 0; a <= w; a++) { const k = (j + b) * MX + i + a, y = map.land.at((i + a) * STEP - HX, (j + b) * STEP - HZ); if (b < d && a < w) kind[(j + b) * W + i + a] = 0; lo = Math.min(lo, y - R[k]); top = Math.min(top, y); }
    map.solids.put((i + w / 2) * STEP - HX, (j + d / 2) * STEP - HZ, w * STEP, d * STEP, Math.max(3, top - lo), 0, lo, 'rock');
  }
}

/** Natural bridges from one wall of a canyon to the other, where the walls stand closest, `K.arches` of them well apart. */
export function arches(map) {
  map.arches = []; if (!K) return; const rnd = seeded(7), BAND = [[0.5, 0.2, 0.1], [0.36, 0.13, 0.065], [0.56, 0.27, 0.14], [0.42, 0.165, 0.08]];
  const reach = (x, z, nx, nz) => { for (let d = 6; d < 40; d++) if (rock(x + nx * d, z + nz * d) > 13) return d + 5; return 0; }, spots = [];
  map.roads.forEach(({ c: C }, r) => { for (let n = 2; n < C.length - 2; n++) { const tx = C[n + 1][0] - C[n - 1][0], tz = C[n + 1][1] - C[n - 1][1], l = Math.hypot(tx, tz), a = reach(...C[n], tz / l, -tx / l), b = reach(...C[n], -tz / l, tx / l); if (a && b && Math.abs(C[n][0]) < HX - 60) spots.push([a + b, r, n, C[n]]); } }); spots.sort((p, q) => p[0] - q[0]); const picked = []; for (const s of spots) if (picked.length < K.arches && picked.every((p) => Math.hypot(p[3][0] - s[3][0], p[3][1] - s[3][1]) > 120)) picked.push(s);
  for (const [, r, n, [x, z]] of picked) {
    const C = map.roads[r].c, tx = C[n + 1][0] - C[n - 1][0], tz = C[n + 1][1] - C[n - 1][1], l = Math.hypot(tx, tz), nx = -tz / l, nz = tx / l, y = map.land.at(x, z);
    const a = reach(x, z, -nx, -nz), b = reach(x, z, nx, nz);
    const N = 26, M = 11, P = [], foot = [], col = [], ring = (i) => { const t = i / N, d = -a + (a + b) * t, up = Math.sin(t * Math.PI) ** 0.7, thick = lerp(6.5, 2.5, up) + noise(i / 4, r, 95) * 0.6, wide = lerp(6, 3.6, up) + noise(i / 5, r + 9, 96) * 0.8, mid = y + 9.5 + 6.5 * up; return Array.from({ length: M }, (_, k) => { const q = (k / M) * Math.PI * 2, o = 1 + noise(i / 2.2 + 40, k * 1.3 + r, 97) * 0.16; return V(x + nx * d + (tx / l) * Math.cos(q) * wide * o, mid + Math.sin(q) * thick * o, z + nz * d + (tz / l) * Math.cos(q) * wide * o); }); };
    const G = Array.from({ length: N + 1 }, (_, i) => ring(i)), tri = (...v) => { const m = (v[0].y + v[1].y + v[2].y) / 3, c = BAND[Math.abs(Math.floor(m / 1.7 + hash(Math.floor(m / 1.7), 3))) % 4], s = 0.85 + rnd() * 0.3; for (const p of v) { P.push(p.x, p.y, p.z); foot.push(p.y - y); col.push(...c.map((q) => clamp(q * s, 0, 1) * 255)); } };
    for (let i = 0; i < N; i++) for (let k = 0; k < M; k++) { const e = (k + 1) % M; tri(G[i][k], G[i + 1][k], G[i][e]); tri(G[i][e], G[i + 1][k], G[i + 1][e]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(col), 3, true)); g.setAttribute('foot', new THREE.Float32BufferAttribute(foot, 1)); map.geo.push(g);
    for (let i = 1; i < N; i += 2) { const L = G[i], cx = L.reduce((t, p) => t + p.x, 0) / M, cz = L.reduce((t, p) => t + p.z, 0) / M, lo = Math.min(...L.map((p) => p.y)), hi = Math.max(...L.map((p) => p.y)); const B = map.solids.put(cx, cz, ((a + b) / N) * 2, 6.5, hi - lo - 0.8, Math.atan2(-nz, nx), lo + 0.9, 'rock'); B.high = true; map.solids.list.splice(map.solids.list.indexOf(B), 1); }      // stops shells and nothing else: people pass below
    map.arches.push({ x, z, r: Math.max(a, b), top: y + 20 });
  }
}

// --- seeing into a canyon ------------------------------------------------------------------------------------------------------------
/** How high the ground may be here before it hides something. The same sum as in the shader. */
const limit = (x, z) => { const c = cut.value, dx = x - c.x, dz = z - c.z, a = dx * FX + dz * FZ, s = Math.abs(dx * FZ - dz * FX); return c.y + 1.2 + TILT * Math.max(0, a - c.w) + 60 * smooth((s - c.w) / (4 + c.w * 0.7)) + 60 * smooth((-a - 3) / 9); };
export const SLICE = `uniform vec4 cutA; attribute float rise; float slice(vec3 p){ if(cutA.w<.1||rise<.5) return 0.; vec2 d=p.xz-cutA.xz; float a=dot(d,vec2(${FX.toFixed(5)},${FZ.toFixed(5)})), s=abs(d.x*${FZ.toFixed(5)}-d.y*${FX.toFixed(5)});
  float l=cutA.y+1.2+${TILT.toFixed(5)}*max(0.,a-cutA.w)+60.*smoothstep(cutA.w,cutA.w*1.7+4.,s)+60.*smoothstep(3.,12.,-a); return clamp(p.y-l,0.,rise); }`;
/** The ground as you see it: where the mouse ray `o` + `d` meets it, sliced rock left out. Writes into `out`, says whether it did. */
export function sight(land, o, d, out) {
  if (!K || d.y > -0.1) return false; let t = Math.max(0, (60 - o.y) / d.y), last = t; const over = (t) => { const x = o.x + d.x * t, z = o.z + d.z * t, y = o.y + d.y * t, g = land.at(x, z), r = cut.value.w ? rock(x, z) : 0; return y - (g - (r > 0.5 ? clamp(g - limit(x, z), 0, r) : 0)); };
  for (let n = 0; n < 400 && t < 700; n++) { const h = over(t); if (h < 0) { let lo = last, hi = t; for (let k = 0; k < 8; k++) { const m = (lo + hi) / 2; if (over(m) < 0) hi = m; else lo = m; } out.copy(o).addScaledVector(d, lo); return true; } last = t; t += Math.max(0.4, h * 0.45); }
  return false;
}
/** Where the slice has to be this frame. `off`: nobody is down there. */
export function open(x, y, z, r) { cut.value.set(x, y, z, r); }
