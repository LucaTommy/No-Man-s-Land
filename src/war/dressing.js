import * as THREE from 'three';
import { lerp } from '../math.js';
import { terrain } from '../ground.js';
import { grassLook } from '../look.js';
import { HX, HZ, WATER, hash, noise, seeded } from './land.js';
import { MAP as FIELD } from './maps/index.js';
import { oasis } from './desert.js';
import { bare as ship } from './carrier.js';

// What makes the land look lived in: crops in rows, hedges, orchards, avenues with telegraph wires, ruins, wrecks, boats.
// Nothing here changes where the roads, flags and trenches are.

/** What grows on a field, as written into the ground picture. */
export const CROP = { wheat: 255, bare: 254, corn: 253, sun: 252, cabbage: 251 };
const HALF = Math.PI / 2;

/** Fills the country between the places. Called before the woods are planted, so they keep clear of it. */
export function dress(map, MAP) {
  const { places: PLACES, bases: BASES, waste: WASTE } = MAP;
  const R = seeded(MAP.seeds.country), r = (a, b) => a + R() * (b - a), of = (a) => a[Math.floor(R() * a.length)], P = map.props, A = (...a) => P.add(...a);
  const inside = (x, z, m = 8) => Math.abs(x) < HX - m && Math.abs(z) < HZ - m, waste = (x, z, k = 1) => WASTE.some(([a, b, c, d]) => ((x - a) / c) ** 2 + ((z - b) / d) ** 2 < k), place = (x, z, k = 0.8) => [...PLACES, ...BASES].some((p) => Math.hypot(p.x - x, p.z - z) < p.r * k);
  const ok = (x, z, road = 1.2, gap = 0.6, crop = false) => inside(x, z) && !(MAP.carrier && ship(x, z)) && map.road(x, z) > road && map.wetness(x, z) > 3 && map.near(x, z) > 3 && (crop || !map.crop(x, z)) && map.free(x, z, gap); const lie = (x, z) => noise(x / 300, z / 300, 8) * 1.6;
  map.hedges = []; map.poles = []; map.ruins = [];

  // Avenues of poplars, and telegraph poles along the bigger roads.
  for (const road of map.roads) {
    if (road.paved) continue; const C = road.c, side = R() < 0.5 ? 1 : -1; let run = 0, gone = 99, last = null, rows = 0, wait = r(40, 120);
    for (let i = 1; i < C.length; i++) {
      const [x0, z0] = C[i - 1], [x1, z1] = C[i], l = Math.hypot(x1 - x0, z1 - z0), nx = -(z1 - z0) / l, nz = (x1 - x0) / l, yaw = Math.atan2(x1 - x0, z1 - z0); gone += l; run += l; wait -= l;
      if (gone > 31 && road.w > 2) { const x = x1 + nx * side * (road.w + 1.7), z = z1 + nz * side * (road.w + 1.7); if (ok(x, z, 0.9, 0.7, true) && !place(x, z, 0.5)) { const p = A('Pole_Electric', x, z, yaw, { s: 0.82, solid: [0.4, 6, 0.4], tag: 'pole', tree: true, hp: 1, tint: [0.62, 0.55, 0.48] }); p.to = last && gone < 48 ? last : null; last = p; map.poles.push(p); gone = 0; } else if (gone > 46) last = null; }
      if (wait < 0) { rows = r(50, 95); wait = rows + r(70, 190); } if (rows > 0) { rows -= l; if (run > 8.5) { run = 0; for (const k of [-1, 1]) { const x = x1 + nx * k * (road.w + 3), z = z1 + nz * k * (road.w + 3); if (R() < 0.9 && ok(x, z, 2.4, 1.1) && !place(x, z, 0.9) && !waste(x, z)) { const c = r(0.8, 1.05); A('Tree_Poplar', x, z, r(0, 6.28), { s: r(0.95, 1.25), solid: [0.55, 4, 0.55], tree: true, tag: 'tree', hp: 0.95, tint: [c * 2.3, c * 1.35, c * 0.7] }); } } } }
    }
    for (const p of PLACES) { const i = C.findIndex(([x, z]) => Math.hypot(x - p.x, z - p.z) < p.r * 1.25); if (i < 1) continue; const [x0, z0] = C[i - 1], [x1, z1] = C[i], l = Math.hypot(x1 - x0, z1 - z0), x = x1 - ((z1 - z0) / l) * -side * (road.w + 1.1), z = z1 + ((x1 - x0) / l) * -side * (road.w + 1.1); if (ok(x, z, 0.6, 0.6)) A('Guidepost', x, z, Math.atan2(p.x - x, p.z - z) - HALF, { solid: [0.3, 2.4, 0.3], hp: 0.5, tint: [0.9, 0.82, 0.7] }); }
  }

  // Orchards and vineyards, close to where people live.
  for (const [cx, cz, nu, nv] of MAP.orchards) {
    const a = lie(cx, cz), c = Math.cos(a), s = Math.sin(a); for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const u = (i - (nu - 1) / 2) * 5.4 + r(-0.4, 0.4), v = (j - (nv - 1) / 2) * 5.4 + r(-0.4, 0.4), x = cx + u * c + v * s, z = cz - u * s + v * c; if (R() < 0.08 || !ok(x, z, 2, 1.4)) continue; const k = r(0.8, 1.05); A('Tree_Round_Apple', x, z, r(0, 6.28), { s: r(0.72, 0.9), solid: [0.45, 3, 0.45], tree: true, tag: 'tree', hp: 0.8, tint: [k * 1.7, k * 1.25, k * 0.8] }); if (R() < 0.14 && ok(x + 1.4, z + 1, 2, 0.6)) A(of(['Crate_Box', 'Barrel_Old', 'Wheelbarrow']), x + 1.4, z + 1, r(0, 6.28), { hp: 0.5, solid: true }); }
  }
  for (const f of map.fields) {
    const spot = (u, v) => [f.x + u * f.c + v * f.s, f.z - u * f.s + v * f.c];
    if (f.crop === 'vine') for (let v = -f.d + 2; v < f.d - 1; v += 3) for (let u = -f.w + 2.4, n = 0; u < f.w - 1; u += 3.05, n++) { if (n % 4 === 3 || R() < 0.06) continue; const [x, z] = spot(u, v); if (ok(x, z, 1, 0.4, true)) A('Fence_Vineyard', x, z, f.yaw, { s: 0.98, tall: 0.78, solid: [2.9, 1.35, 0.5], hp: 0.35, tint: [1.35, 0.86, 0.55] }); }
    if (f.crop === 'sheaves') for (let v = -f.d + 3; v < f.d - 2; v += 6) for (let u = -f.w + 3; u < f.w - 2; u += 5.4) { const [x, z] = spot(u + r(-0.6, 0.6), v + r(-0.6, 0.6)); if (R() < 0.85 && ok(x, z, 1, 0.5, true)) A('Hay_Sheaf', x, z, r(0, 6.28), { s: r(1.1, 1.4), solid: true, hp: 0.3 }); }
    if ((f.crop === 'wheat' || f.crop === 'corn') && R() < 0.5) { const [x, z] = spot(r(-0.5, 0.5) * f.w, r(-0.5, 0.5) * f.d); if (ok(x, z, 1, 0.6, true)) A('Scarecrow', x, z, r(0, 6.28), { solid: [0.4, 1.9, 0.4], hp: 0.3, tint: [0.75, 0.7, 0.62] }); }
  }

  // Ruins: what is left of farmhouses, burnt out weeks ago.
  const ruin = (x, z, yaw) => {
    const c = Math.cos(yaw), s = Math.sin(yaw), at = (u, v) => [x + u * c + v * s, z - u * s + v * c], wall = (u, v, a) => { if (R() < 0.2) return; const [X, Z] = at(u, v), t = r(0.4, 1) ** 1.2, n = of(['Wall_Stone_Window_3x3m_B', 'Wall_Stone_3x3_B', 'Wall_Stone_3x3_B', 'Wall_Stone_Door_3x3m_B']); if (map.road(X, Z) > 1) A(n, X, Z, yaw + a, { tall: t, solid: /Door/.test(n) ? null : [3, 3 * t, 0.4], hp: 2.4, tint: [2.1, 1.85, 1.5] }); };
    for (const u of [-3, 0, 3]) { wall(u, -3, 0); wall(u, 3, Math.PI); } for (const v of [-1.5, 1.5]) { wall(-4.5, v, HALF); wall(4.5, v, -HALF); } const [a, b] = at(-3.2, r(-1, 1)); A('Stone_Chimney', a, b, yaw, { tall: r(0.7, 1), solid: [1.1, 3.6, 1.2], hp: 3, tint: [1.7, 1.4, 1.15] });
    for (let i = 0; i < 4; i++) { const [X, Z] = at(r(-3.5, 4), r(-2.4, 2.4)); A(of(['Rubble_Concrete_Apocalypse_B', 'Rubble_Apocalypse_B', 'Rubble_Apocalypse_C']), X, Z, r(0, 6.28), { s: r(0.3, 0.5), hp: 9, tint: [0.62, 0.56, 0.5] }); } for (let i = 0; i < 3; i++) { const [X, Z] = at(r(-2.5, 3), r(-1.5, 1.5)); A('Tree_Dead_Log_A', X, Z, r(0, 6.28), { s: r(0.45, 0.7), y: 0.12, hp: 0.6, tint: [0.2, 0.17, 0.15] }); } map.ruins.push({ x, z, c, s, hw: 4.6, hd: 3.1 });
  };
  for (const [x, z] of MAP.ruins) for (let i = 0; i < 30; i++) { const X = x + r(-26, 26), Z = z + r(-26, 26); if (map.road(X, Z) < 8 || map.wetness(X, Z) < 12 || map.near(X, Z) < 10 || !map.free(X, Z, 7) || map.crop(X, Z) || map.crop(X + 5, Z) || map.crop(X - 5, Z) || place(X, Z, 1)) continue; ruin(X, Z, of([0, HALF]) + r(-0.5, 0.5)); break; }

  // Wrecks of the first attack.
  const wreck = (n, x, z, hw, hh, hd, o = {}) => { for (let i = 0; i < 24; i++) { const X = x + r(-14, 14), Z = z + r(-14, 14); if (!map.src[n] || map.road(X, Z) < 3 || map.near(X, Z) < 6 || map.wetness(X, Z) < 9 || !map.free(X, Z, 4.4)) continue; A(n, X, Z, r(0, 6.28), { y: -0.22, solid: [hw, hh, hd], hp: 99, tint: [0.34, 0.27, 0.22], tag: 'wreck', ...o }); if (o.burn) map.lamps.push({ kind: 'fire', x: X, y: terrain.at(X, Z) + 1.7, z: Z, color: new THREE.Color('#ff8a3c'), reach: 12, power: 30, glow: 0.5, lean: [0, 0] }); return; } };
  for (const [n, x, z, burn] of MAP.wrecks) wreck(`Wreck_${n}`, x, z, n === 'Tiger' ? 3.3 : 2.6, 2, n === 'Tiger' ? 6.2 : 5.6, { burn }); for (const [x, z] of MAP.cars) wreck('Car_Veteran_Base', x, z, 1.7, 1.3, 4.2, { y: -0.1, hp: 2 });

  // Hedges, with a tree here and there.
  for (let n = 0, i = 0; i < 1400 && n < MAP.hedges; i++) {
    let x = (R() - 0.5) * (HX * 2 - 60), z = (R() - 0.5) * (HZ * 2 - 60); if (!ok(x, z, 4, 2) || place(x, z, 1) || waste(x, z) || map.grove(x, z) > 0.35) continue; const a = lie(x, z) + (R() < 0.5 ? HALF : 0), dx = Math.cos(a), dz = -Math.sin(a), len = r(18, 52), line = []; let tree = r(3, 8), miss = 0;
    for (let d = 0; d < len; d += 1.25) { const X = x + dx * d + r(-0.22, 0.22), Z = z + dz * d + r(-0.22, 0.22); if (!ok(X, Z, 1.6, 0.7) || place(X, Z, 0.8)) { if (++miss > 3) break; continue; } line.push([X, Z]); if (R() < 0.06) { d += 2.2; continue; } const c = r(0.78, 1.05); A(R() < 0.25 ? 'Bush_Medium_High' : R() < 0.8 ? 'Bush_Medium' : 'Bush_Big', X, Z, r(0, 6.28), { s: r(0.78, 1.08), tall: r(0.8, 1.05), hp: 0.35, tint: [c * 1.9, c * 0.98, c * 0.6] }); if ((tree -= 1.25) < 0) { tree = r(8, 20); if (map.free(X, Z, 1)) { const k = r(0.78, 1.05); A(of(['Tree_Maple', 'Tree_Oak', 'Tree_Elipse', 'Tree_Torn_C']), X, Z, r(0, 6.28), { s: r(0.8, 1.05), solid: [0.55, 4, 0.55], tree: true, tag: 'tree', hp: 0.95, tint: [k * 2.1, k * 1.3, k * 0.75] }); } } }
    if (line.length > 6) { map.hedges.push(line); n++; }
  }

  // Small things lying about, so no meadow is empty.
  for (let i = 0; i < 1500; i++) { const x = (R() - 0.5) * (HX * 2 - 30), z = (R() - 0.5) * (HZ * 2 - 30), k = R(); if (!ok(x, z, 1, 0.8) || place(x, z, 0.5)) continue; if (k < 0.52) A('Rocks_Small', x, z, r(0, 6.28), { s: r(0.7, 1.5), hp: 2, tint: [0.56, 0.52, 0.46] }); else if (k < 0.7) A('Stone_Flat', x, z, r(0, 6.28), { s: r(0.35, 0.8), y: -0.1, hp: 4, tint: [0.5, 0.47, 0.42] }); else if (k < 0.86) A('Log', x, z, r(0, 6.28), { s: r(1, 2), hp: 0.5, tint: [0.8, 0.75, 0.62] }); else if (k < 0.95) A('Stump_Torn', x, z, r(0, 6.28), { s: r(0.7, 1), hp: 1, tint: [0.8, 0.74, 0.62] }); else A('Shrub_Flowers', x, z, r(0, 6.28), { s: r(0.8, 1.2), hp: 0.3, tint: [1.3, 0.85, 0.6] }); }

  // Gardens, flowers at the doors and rubble in the streets.
  for (const b of [...map.houses]) {
    const town = PLACES.some((q) => q.kind === 'town' && Math.hypot(b.x - q.x, b.z - q.z) < q.r + 13), p = PLACES.find((q) => Math.hypot(q.x - b.x, q.z - b.z) < q.r * 1.3); if (!p) continue; const at = (u, v) => [b.x + u * b.c + v * b.s, b.z - u * b.s + v * b.c], yaw = Math.atan2(b.s, b.c); for (const u of [-1, 1]) if (R() < (town ? 0.2 : 0.5)) { const [x, z] = at(u * (b.hw - 0.6), b.hd + 0.55); if (map.road(x, z) > 0.3 && map.free(x, z, 0.2)) A('Shrub_Flowers', x, z, r(0, 6.28), { s: r(0.6, 0.85), hp: 0.3, tint: [1.3, 0.85, 0.6] }); }
    if (p.kind === 'bunker' || b.h < 2 || p.bare) continue; if (town) { if (R() < 0.3) { const [x, z] = at(r(-1, 1) * b.hw, (b.hd + 1.2) * of([-1, 1])); A(of(['Rubble_Apocalypse_B', 'Rubble_Apocalypse_C']), x, z, r(0, 6.28), { s: r(0.28, 0.46), hp: 9, tint: [0.8, 0.68, 0.6] }); } continue; }
    const w = b.hw + 1, d = 6, side = of([-1, 1]); for (let t = -w + 1; t < w; t += 2.02) { const [x, z] = at(t, (b.hd + d) * side); if (R() < 0.85 && ok(x, z, 0.8, 0.4)) A(R() < 0.25 ? 'Fence_Picket_Broken' : 'Fence_Picket', x, z, yaw, { solid: [2, 0.95, 0.2], hp: 0.3, tint: [0.72, 0.68, 0.6] }); } for (let t = b.hd + 1; t < b.hd + d; t += 2.02) for (const u of [-w, w]) { const [x, z] = at(u, (t + 0.9) * side); if (R() < 0.8 && ok(x, z, 0.8, 0.4)) A('Fence_Picket', x, z, yaw + HALF, { solid: [2, 0.95, 0.2], hp: 0.3, tint: [0.72, 0.68, 0.6] }); } if (R() < 0.4) { const [x, z] = at(r(-0.6, 0.6) * w, (b.hd + 3) * side); if (ok(x, z, 0.8, 0.8)) A('Wheelbarrow', x, z, r(0, 6.28), { s: 1.3, solid: true, hp: 0.5, tint: [0.7, 0.6, 0.5] }); }
  }
  for (const p of PLACES.filter((q) => q.silo)) for (let i = 0; i < 40; i++) { const a = r(0, 6.28), d = r(20, 40), x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; if (map.fits(x, z, 4, 4, 0, 1.6)) { map.house('Farm_Silo', x, z, r(0, 6.28), { solid: [3.6, 9, 3.6], tint: [0.85, 0.8, 0.8] }); break; } }

  // The river: jetties with a boat, and stones in the shallows.
  const C = map.course; for (const u of [0.1, 0.3, 0.42, 0.63, 0.8, 0.92]) { const i = Math.round(u * (C.length - 1)), [x, z, w, nx, nz] = C[i], k = of([-1, 1]), X = x + nx * k * (w - 2.2), Z = z + nz * k * (w - 2.2); if (map.road(X, Z) < 6) continue; A('Dock_Wood', X, Z, Math.atan2(nx, nz), { at: WATER - 1.1, s: 0.95, hp: 1.4, tint: [0.75, 0.68, 0.58] }); A('Boat', X - nx * k * 2.4 - nz * 3.6, Z - nz * k * 2.4 + nx * 3.6, Math.atan2(-nz, nx) + r(-0.3, 0.3), { at: WATER - 0.22, s: 0.82, hp: 0.8, tint: [0.8, 0.74, 0.66] }); }
  for (let i = 0; i < 170; i++) { const q = C[Math.floor(R() * C.length)], k = of([-1, 1]) * r(0.82, 1.2), x = q[0] + q[3] * q[2] * k, z = q[1] + q[4] * q[2] * k; if (map.road(x, z) > 2 && inside(x, z)) A(of(['Rocks_Small', 'Stone_Flat', 'Stone_Flat']), x, z, r(0, 6.28), { s: r(0.5, 1.1), y: -0.06, hp: 4, tint: [0.42, 0.41, 0.37] }); }
}

/** The wires between the poles. They fall with the pole that held them. */
export class Wires {
  constructor(map, scene) {
    this.spans = map.poles.filter((p) => p.to).map((p) => ({ a: p, b: p.to, up: true })); this.n = 8; const g = new THREE.BufferGeometry(); this.p = new Float32Array(this.spans.length * 2 * this.n * 6); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); this.spans.forEach((s, i) => this.hang(s, i)); this.m = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#15130f', transparent: true, opacity: 0.75 })); this.m.frustumCulled = false; scene.add(this.m); this.t = 0;
  }
  hang(s, i) {
    const { p, n } = this, A = s.a, B = s.b, end = (P, k) => [P.x + Math.cos(P.yaw) * k * (P.arm || 0.85), P.y + (P.top || 6.45), P.z - Math.sin(P.yaw) * k * (P.arm || 0.85)], sag = 2.4 * Math.max(1, Math.hypot(A.x - B.x, A.z - B.z) / 40); let o = i * 2 * n * 6; for (const k of [-1, 1]) { const a = end(A, k), b = end(B, k); for (let j = 0; j < n; j++) for (const u of [j / n, (j + 1) / n]) { p[o++] = s.up ? lerp(a[0], b[0], u) : 0; p[o++] = s.up ? lerp(a[1], b[1], u) - sag * u * (1 - u) : -50; p[o++] = s.up ? lerp(a[2], b[2], u) : 0; } }
  }
  update(dt) { if ((this.t -= dt) > 0) return; this.t = 0.2; let on = false; this.spans.forEach((s, i) => { const up = !(s.a.down || s.a.gone || s.b.down || s.b.gone); if (up !== s.up) { s.up = up; this.hang(s, i); on = true; } }); if (on) this.m.geometry.attributes.position.needsUpdate = true; }
}

// --- everything that grows -----------------------------------------------------------------------------------------------
/** A tuft of thin leaves, dark at the foot. `head`: ears, petals or a reed's club on top: [colour, size, kind]. */
function tuft(n, h, w, wide, bend, seed, head = null, stem = [1, 1, 1]) {
  const R = seeded(seed), P = [], C = [], S = [], side = (...v) => { for (const p of v) S.push(p[0], p[1]); }, tri = (a, b, c, ka, kb, kc, col) => { P.push(...a, ...b, ...c); for (const k of [ka, kb, kc]) C.push(col[0] * k, col[1] * k, col[2] * k); };
  for (let i = 0; i < n; i++) {
    const a = R() * 6.28, d = Math.sqrt(R()) * wide, x = Math.cos(a) * d, z = Math.sin(a) * d, t = R() * 6.28, l = h * (0.65 + R() * 0.5), bx = Math.cos(a) * bend * (0.5 + R()), bz = Math.sin(a) * bend * (0.5 + R()), cx = Math.cos(t) * w, cz = Math.sin(t) * w, m = [x + bx * 0.35, l * 0.58, z + bz * 0.35], e = [x + bx, l, z + bz];
    const L0 = [x - cx, 0, z - cz], R0 = [x + cx, 0, z + cz], L1 = [m[0] - cx * 0.8, m[1], m[2] - cz * 0.8], R1 = [m[0] + cx * 0.8, m[1], m[2] + cz * 0.8]; tri(L0, R0, R1, 0.42, 0.42, 0.85, stem); tri(L0, R1, L1, 0.42, 0.85, 0.85, stem); tri(L1, R1, e, 0.85, 0.85, 1.2, stem); const o = [Math.cos(t), Math.sin(t)], u = [-o[0], -o[1]]; side(u, o, o, u, o, u, u, o, [0, 0]);
    if (head) { const [col, s, kind] = head, q = (u, v, y = 0) => [e[0] + u, e[1] + y, e[2] + v]; if (kind === 'petal') for (let k = 0; k < 5; k++) { const a0 = (k / 5) * 6.28, a1 = ((k + 1) / 5) * 6.28; side([0, 0], [Math.cos(a0), Math.sin(a0)], [Math.cos(a1), Math.sin(a1)]); tri(q(0, 0, -s * 0.25), q(Math.cos(a0) * s, Math.sin(a0) * s), q(Math.cos(a1) * s, Math.sin(a1) * s), 0.55, 1, 1, col); } else for (const [u, v] of [[s, 0], [0, s]]) { const H = s * (kind === 'ear' ? 4.5 : 6), o = [u / s, v / s], n = [-o[0], -o[1]]; side(n, o, [0, 0], n, o, [0, 0]); tri(q(-u, -v), q(u, v), q(bx * 0.3, bz * 0.3, H), 0.8, 0.8, 1.1, col); tri(q(-u, -v), q(u, v), q(0, 0, -s * 1.4), 0.8, 0.8, 0.6, col); } }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('side', new THREE.Float32BufferAttribute(S, 2)); return g;
}
/** Kinds, how many fit on a square at most, and whether the picture is made for you by `plant`. */
const KINDS = ['short', 'long', 'weed', 'wheat', 'flower', 'reed', 'corn', 'sun', 'cabbage'];

/** Grass, flowers, reeds and crops, only where the camera is. Squares of 6 m are refilled as you walk. */
export class Green {
  constructor(map) {
    this.map = map; this.n = 17; this.s = 6; this.eye = { value: new THREE.Vector3() }; const N = this.n * this.n; this.tiles = Array(N).fill(null); this.lists = Array.from({ length: N }, () => null); this.o = new THREE.Object3D(); this.c = new THREE.Color(); this.flat = new Uint8Array(HX * HZ * 4); this.again = new Set();
    const own = (name, s, tint) => { const g = map.props.kind(name).geo.clone(), a = g.attributes.color, f = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) { const k = 0.6 + 0.5 * Math.min(1, g.attributes.position.getY(i) * 0.6); f[i * 3] = a.getX(i) * tint[0] * k; f[i * 3 + 1] = a.getY(i) * tint[1] * k; f[i * 3 + 2] = a.getZ(i) * tint[2] * k; } g.setAttribute('color', new THREE.BufferAttribute(f, 3)); g.scale(s, s, s); return g; };
    const head = new THREE.IcosahedronGeometry(0.24, 1).toNonIndexed(); head.scale(1, 0.72, 1); head.translate(0, 0.14, 0); { const p = head.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const k = (0.5 + p.getY(i) * 2.2) * (0.8 + 0.4 * hash((i / 3) | 0, 3)); c.set([0.2 * k, 0.3 * k, 0.12 * k], i * 3); } head.setAttribute('color', new THREE.BufferAttribute(c, 3)); }
    const geo = { short: tuft(9, 0.36, 0.042, 0.32, 0.2, 1), long: tuft(9, 0.64, 0.044, 0.28, 0.28, 2), weed: tuft(6, 0.34, 0.075, 0.14, 0.26, 3), wheat: tuft(8, 0.92, 0.022, 0.3, 0.13, 4, [[0.92, 0.78, 0.5], 0.035, 'ear'], [0.8, 0.82, 0.62]), flower: tuft(5, 0.36, 0.014, 0.3, 0.08, 5, [[1, 1, 1], 0.085, 'petal'], [0.11, 0.16, 0.05]), reed: tuft(8, 1.55, 0.03, 0.3, 0.2, 6, null), corn: own('Corn_Plant', 0.92, [2.5, 1.5, 1]), sun: own('Sunflower', 0.95, [1.1, 1.15, 0.8]), cabbage: head };
    this.mesh = KINDS.map((k) => { const g = geo[k], most = { short: 46, long: 40, weed: 12, wheat: 74, flower: 26, reed: 30, corn: 40, sun: 34, cabbage: 40 }[k] * N, solid = k === 'cabbage'; for (const a of Object.keys(g.attributes)) if (!['position', 'color', 'side'].includes(a)) g.deleteAttribute(a); if (solid) g.computeVertexNormals(); else g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
      const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide, envMapIntensity: 0.4 }); if (!solid) { grassLook(mat); const bend = mat.onBeforeCompile; const thin = !!g.attributes.side; mat.onBeforeCompile = (s) => {
          bend(s); if (!thin) s.vertexShader = s.vertexShader.replace('h=position.y;', 'h=position.y*.45;');      // tall plants nod, they do not shake
          s.uniforms.eye = this.eye; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
          uniform vec3 eye; ${thin ? 'attribute vec2 side;' : ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>
          { vec3 at=(instanceMatrix*vec4(0.,0.,0.,1.)).xyz; float far=distance(cameraPosition,at), up=distance(cameraPosition,eye), luck=fract(sin(dot(at.xz,vec2(12.9898,78.233)))*43758.5453), edge=mix(41.,21.+20.*luck,smoothstep(85.,125.,up)), grow=(1.-smoothstep(edge,edge+7.,max(abs(at.x-eye.x),abs(at.z-eye.z))))*(1.-smoothstep(150.,195.,up+30.*luck));
            ${thin ? 'transformed.xz+=side*clamp((far*.00021-.011),0.,.03);' : ''} transformed*=grow; }`)
            // Crops take shade from trees and houses, not from each other: leaves that sway through their own shadow flicker.
            .replace('#include <shadowmap_vertex>', 'worldPosition.y+=2.6;\n#include <shadowmap_vertex>'); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);'); }; mat.customProgramCacheKey = () => `wargreen${thin}`; }
      const m = new THREE.InstancedMesh(g, mat, most); m.setColorAt(0, this.c); m.count = 0; m.frustumCulled = false; m.receiveShadow = true; m.castShadow = k === 'corn' || k === 'sun'; map.scene.add(m); return m; });
  }
  show(on) { if (on === this.shown) return; this.shown = on; for (const m of this.mesh) m.visible = on && m.count > 0; }
  update(p, all = false) {
    this.eye.value.copy(p);
    const I = Math.floor(p.x / this.s), J = Math.floor(p.z / this.s), h = this.n >> 1; let left = all ? 1e9 : 5, on = false; for (const t of this.again) { if (left-- <= 0) break; this.again.delete(t); if (!this.tiles[t]) continue; const [i, j] = this.tiles[t].split(',').map(Number); this.fill(t, i, j); on = true; }
    for (let j = J - h; j <= J + h && left > 0; j++) for (let i = I - h; i <= I + h; i++) { const t = (((j % this.n) + this.n) % this.n) * this.n + (((i % this.n) + this.n) % this.n), k = `${i},${j}`; if (this.tiles[t] === k) continue; if (left-- <= 0) break; this.tiles[t] = k; this.fill(t, i, j); on = true; } if (on) this.pack();
  }
  /** Puts the squares one behind the other, so only what really stands there is drawn. */
  pack() { this.mesh.forEach((m, q) => { let n = 0; const M = m.instanceMatrix.array, C = m.instanceColor.array, most = M.length / 16; for (const L of this.lists) { const l = L?.[q]; if (!l) continue; const k = Math.min(l.m.length / 16, most - n); M.set(k * 16 === l.m.length ? l.m : l.m.subarray(0, k * 16), n * 16); C.set(k * 3 === l.c.length ? l.c : l.c.subarray(0, k * 3), n * 3); n += k; } m.count = n; m.visible = n > 0 && this.shown !== false; for (const a of [m.instanceMatrix, m.instanceColor]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; } }); }
  fill(t, I, J) {
    const M = this.map, L = M.land, W = HX * 2, { o, c, s: size } = this, out = KINDS.map(() => ({ m: [], c: [] })), put = (q, x, y, z, s, tall, turn) => { o.position.set(x, y, z); o.rotation.set(0, turn, 0); o.scale.set(s, s * tall, s); o.updateMatrix(); out[q].m.push(...o.matrix.elements); out[q].c.push(c.r, c.g, c.b); };
    const bare = (x, z) => M.solids.near(x, z, 0.1).every((b) => b.tag === 'tree' || b.tag === 'pole' || Math.hypot(Math.max(0, Math.abs((x - b.x) * b.c - (z - b.z) * b.s) - b.hw), Math.max(0, Math.abs((x - b.x) * b.s + (z - b.z) * b.c) - b.hd)) > 0.1);
    const at = (x, z) => { if (Math.abs(x) >= HX - 1 || Math.abs(z) >= HZ - 1) return null; const i = Math.floor(z + HZ) * W + Math.floor(x + HX), S = M.splat, y = L.at(x, z), raw = L.grid(L.dirt, x, z) + L.grid(L.cut, x, z) + L.grid(L.soot, x, z) * 0.6; return { i, y, raw, S: i * 4, crop: S[i * 4 + 2], road: S[i * 4], pave: S[i * 4 + 1], mud: S[i * 4 + 3] }; };
    const cx = (I + 0.5) * size, cz = (J + 0.5) * size, f = M.fields.find((q) => q.crop !== 'vine' && q.crop !== 'sheaves' && q.crop !== 'bare' && Math.abs((cx - q.x) * q.c - (cz - q.z) * q.s) < q.w + 5 && Math.abs((cx - q.x) * q.s + (cz - q.z) * q.c) < q.d + 5);
    if (f) { // crops stand in rows that follow their field
      const [du, dv, q, j0] = { wheat: [0.62, 0.8, 3, 0.2], corn: [0.9, 1.2, 6, 0.1], sun: [0.95, 1.3, 7, 0.12], cabbage: [0.8, 1.25, 8, 0.08] }[f.crop], u0 = (cx - f.x) * f.c - (cz - f.z) * f.s, v0 = (cx - f.x) * f.s + (cz - f.z) * f.c;
      for (let a = Math.ceil((v0 - 4.4) / dv); a <= (v0 + 4.4) / dv; a++) for (let b = Math.ceil((u0 - 4.4) / du); b <= (u0 + 4.4) / du; b++) {
        const h1 = hash(a, b, 1), h2 = hash(a, b, 2), h3 = hash(a, b, 3), u = b * du + (h1 - 0.5) * j0 * 2 + (a % 2 ? du / 2 : 0), v = a * dv + (h2 - 0.5) * j0, x = f.x + u * f.c + v * f.s, z = f.z - u * f.s + v * f.c; if (Math.abs(u) > f.w - 0.5 || Math.abs(v) > f.d - 0.5 || Math.floor(x / size) !== I || Math.floor(z / size) !== J || h3 < 0.04) continue; const g = at(x, z); if (!g || g.raw > 60 || g.road > 60 || g.pave > 60 || !bare(x, z)) continue; const low = this.flat[g.i] ? 0.16 : 1; if (low < 1 && h3 < 0.5) continue;
        if (q === 3) c.setRGB(0.46 + h3 * 0.12, 0.33 + h3 * 0.09, 0.105 + h1 * 0.03); else c.setScalar(0.8 + h3 * 0.35); put(q, x, g.y - 0.03, z, 0.9 + h3 * 0.28, low * (0.88 + h2 * 0.26), h1 * 40);
      }
    }
    for (let k = 0; k < 84; k++) {
      const h1 = hash(I * 3.1 + k, J * 1.7, 1), h2 = hash(I * 2.3 + k, J * 4.9, 2), h3 = hash(I + k * 1.3, J, 3), h4 = hash(I * 1.9, J + k * 2.1, 4), x = (I + h1) * size, z = (J + h2) * size, g = at(x, z); if (!g || g.crop || g.raw > 60 || g.pave > 60 || g.road > 90 || g.y < WATER - 0.5 || (FIELD.carrier && ship(x, z))) continue; if (FIELD.peak && g.y > 9 && (M.moat(x, z) || h2 * 14 > FIELD.peak.snow - 4 - g.y)) continue; const wet = M.wetness(x, z), thick = (noise(x / 15, z / 15, 31) * 0.5 + 0.5 - g.mud / 330) * (FIELD.snow ? 0.34 : 1), lush = noise(x / 60, z / 60, 32) * 0.5 + 0.5;
      if (FIELD.desert) {                                      // a lawn round the water, elsewhere a dry tuft here and there
        const o2 = oasis(x, z); if (wet < 3.2) { if (o2 > 0.6 && g.y < WATER + 0.6 && h3 < 0.8) { c.setHSL(0.2 + 0.04 * h4, 0.42, 0.17 + 0.08 * h3); put(5, x, g.y - 0.1, z, 0.8 + h4 * 0.5, 0.8 + h3 * 0.5, h1 * 40); } continue; }
        if (o2 > 0.15) { if (h3 > o2 * 1.1 || !bare(x, z)) continue; c.setHSL(0.19 + 0.05 * h1, 0.45, 0.15 + 0.08 * h4); put(h4 > 0.9 ? 2 : h4 > 0.4 ? 1 : 0, x, g.y - 0.02, z, 0.8 + 0.4 * h2, 0.8 + h4 * 0.4, h3 * 40); continue; }
        if (g.y < WATER + 1.6 || noise(x / 17, z / 17, 31) + noise(x / 60, z / 60, 32) * 0.6 < 0.34 || h3 > 0.3 || !bare(x, z)) continue; c.setHSL(0.115 + 0.02 * h1, 0.42, 0.26 + 0.1 * h4); put(h4 > 0.7 ? 2 : 1, x, g.y - 0.03, z, 0.75 + 0.5 * h2, 0.8 + h4 * 0.5, h3 * 40); continue;
      }
      if (wet < 3.2) { if (g.y < WATER + 0.55 && M.road(x, z) > 2.5 && noise(x / 11, z / 11, 35) > -0.12 && h3 < 0.8) { c.setHSL(FIELD.snow ? 0.12 : 0.19 + 0.04 * h4, 0.36, 0.16 + 0.07 * h3); put(5, x, g.y - 0.1, z, 0.8 + h4 * 0.5, 0.75 + h3 * 0.5, h1 * 40); } continue; }
      if (g.y < WATER + 0.12 || h3 > thick * 1.25 + 0.05 || !bare(x, z)) continue; if (FIELD.snow) { if (thick < 0.17 || h1 + h4 > 1.05) continue; c.setHSL(0.115 + 0.02 * h1, 0.3, 0.2 + 0.1 * h4); put(h4 > 0.8 ? 2 : 1, x, g.y - 0.04, z, 0.7 + 0.4 * h2, 0.75 + h4 * 0.4, h3 * 40); continue; }      // dry stalks that stick out of the snow
      const deep = Math.min(1, thick * 1.3); c.setHSL(0.145 + 0.09 * lush + 0.018 * h1, 0.34 + 0.14 * h2, 0.15 + 0.085 * h4 + 0.04 * (1 - lush)); const tall = noise(x / 9, z / 9, 33), q = h4 > 0.94 ? 2 : tall > 0.12 ? 1 : 0; put(q, x, g.y - 0.02, z, (q === 1 ? 0.85 : 0.95) * (0.75 + 0.5 * deep) * (0.85 + 0.35 * h2), 0.85 + h4 * 0.4, h3 * 40);
      const patch = noise(x / 19, z / 19, 34); if (patch > 0.3 && h2 < 0.18 + (patch - 0.3) * 1.3 && out[4].m.length < 26 * 16) { const kind = noise(x / 70, z / 70, 36) + (h4 - 0.5) * 0.35; if (kind < -0.2) c.setRGB(0.75, 0.06, 0.03); else if (kind < 0.08) c.setRGB(0.85, 0.82, 0.74); else if (kind < 0.3) c.setRGB(0.9, 0.58, 0.05); else c.setRGB(0.22, 0.24, 0.78); put(4, x + h3 * 0.6 - 0.3, g.y - 0.02, z + h4 * 0.6 - 0.3, 0.85 + h1 * 0.4, 0.9 + h2 * 0.3, h3 * 40); }
    }
    this.lists[t] = out.map((l) => (l.m.length ? { m: new Float32Array(l.m), c: new Float32Array(l.c) } : null));
  }
  stale(x, z) { const n = this.n, i = Math.floor(x / this.s), j = Math.floor(z / this.s), t = (((j % n) + n) % n) * n + (((i % n) + n) % n); if (this.tiles[t] === `${i},${j}`) this.again.add(t); }
  /** A vehicle drove over it: what stood there lies down. */
  press(x, z, r) { const W = HX * 2; for (let j = Math.floor(z - r + HZ); j <= z + r + HZ; j++) for (let i = Math.floor(x - r + HX); i <= x + r + HX; i++) { if (i < 0 || j < 0 || i >= W || j >= HZ * 2) continue; const k = j * W + i; if (this.flat[k] || this.map.splat[k * 4 + 2] < 251 || this.map.splat[k * 4 + 2] === CROP.bare) continue; this.flat[k] = 1; this.stale(i + 0.5 - HX, j + 0.5 - HZ); } }
  /** A crater opened: the squares it touches are grown again, without the grass it took. */
  mow(c) { const r = c ? c.bowl * 1.4 : 1e9; if (!c) this.flat.fill(0); this.tiles.forEach((k, t) => { if (!k) return; const [i, j] = k.split(',').map(Number), x = (i + 0.5) * this.s, z = (j + 0.5) * this.s; if (!c || (Math.abs(x - c.x) < r + 3 && Math.abs(z - c.z) < r + 3)) this.again.add(t); }); }
}

/** Water that has gathered in the bigger holes of the old shelling. */
export function pools(map, scene, mat) {
  if (FIELD.desert) return null; const list = map.holes.filter((h, i) => h.r > 2 && hash(i, 7) < 0.62); if (!list.length) return null; const g = new THREE.CircleGeometry(1, 18); g.rotateX(-HALF); g.deleteAttribute('uv'); g.setAttribute('bank', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).map((_, i) => (i ? 1 : 0)), 1)); const m = new THREE.InstancedMesh(g, mat.clone(), list.length), o = new THREE.Object3D();
  list.forEach((h, i) => { const y = map.land.at(h.x, h.z), s = h.r * 0.92; o.position.set(h.x, y + h.r * 0.17, h.z); o.scale.set(s, 1, s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.frustumCulled = false; m.receiveShadow = true; m.renderOrder = 1; scene.add(m); return { m, list, o };
}
