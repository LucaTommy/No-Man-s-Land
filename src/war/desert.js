import * as THREE from 'three';
import { V, clamp, clamp01, lerp, rand, pick, smooth } from '../math.js';
import { terrain } from '../ground.js';
import { U } from '../look.js';
import { HX, HZ, WATER, hash, noise, seeded } from './land.js';
import { MAP } from './maps/index.js';
import HULKS from './hulks.json';
import { rock } from './canyon.js';

// Everything the desert coast has that the green maps do not: dunes, oil pumps that nod, wells on fire with smoke you see from across the
// map, gas flares, tanks that blow up one after the other, the airliner on the beach, the oil rig at sea, and sand in the wind.

const D = MAP.desert, SMOKE = () => 5 + ((Math.random() * 3) | 0), TAU = Math.PI * 2;

// --- the lie of the land ------------------------------------------------------------------------------------------------------------
/** How high the sand is blown up here. A dune climbs slowly with the wind and drops steeply behind its crest. */
export function dunes(x, z) {
  let k = 0.12; for (const [a, b, rx, rz, h] of D.dunes) { const q = ((x - a) / rx) ** 2 + ((z - b) / rz) ** 2; if (q < 1) k = Math.max(k, h * smooth((1 - q) * 1.6)); }
  for (const [x0, z0, x1, z1] of D.flats) { const d = Math.max(x0 - x, x - x1, z0 - z, z - z1); k *= 0.06 + 0.94 * smooth(d / 24); } if (k < 0.05) return 0;
  const u = (x * 0.94 + z * 0.34) / 46 + noise(x / 70, z / 70, 61) * 0.9 + noise(x / 24, z / 24, 62) * 0.12, t = u - Math.floor(u), big = 0.55 + 0.45 * noise(x / 90 + 5, z / 90, 63); return k * (t < 0.74 ? smooth(t / 0.74) : 1 - smooth((t - 0.74) / 0.26)) * big;
}
const edge = (d, w) => smooth(1 - d / w), box = ([x, z, hw, hd], X, Z) => Math.max(Math.abs(X - x) - hw, Math.abs(Z - z) - hd);
/** What covers the ground, for one square metre: [track, asphalt, concrete, oil], 0..1. `d`: metres to the road, `paved`: what kind of road. */
export function cover(x, z, d, paved) {
  const on = smooth(1 - (d + 0.4) / 1.5), R = D.runway; let pad = 0, oil = 0, tar = paved ? on : 0; for (const p of D.pads) pad = Math.max(pad, edge(box(p, x, z) + noise(x / 5, z / 5, 71), 2)); let stone = 0; for (const [a, b, r] of D.plaza) stone = Math.max(stone, edge(Math.hypot(x - a, z - b) - r + noise(x / 4, z / 4, 72) * 2, 3));
  const r = box([R.x, R.z, R.len / 2, R.w / 2], x, z); tar = Math.max(tar, edge(r, 1)); for (const [a, b, q] of D.oil) { const l = Math.hypot(x - a, z - b) / q; if (l < 1) oil = Math.max(oil, smooth((1 - l) * 1.5) * clamp01(noise(x / 11, z / 11, 73) * 1.1 + noise(x / 4, z / 4, 74) * 0.4 + 0.25)); }
  return [paved ? 0 : on * (1 - Math.max(pad, stone) * 0.7), tar, Math.max(pad * 0.95, stone * 0.48), oil];
}
/** 0..1: how close to water that people can drink. */
export const oasis = (x, z) => D.oasis.reduce((m, [a, b, r]) => Math.max(m, smooth(1.35 - Math.hypot(x - a, z - b) / r)), 0);

// --- the airliner and the oil rig ------------------------------------------------------------------------------------------------------
/** Walls you take cover behind, and the rig's deck as ground to stand on. Called with the piers, before anything is built. */
export function hulks(map) {
  const out = []; for (const H of MAP.hulks) {
    const J = HULKS[H.data], c = Math.cos(H.yaw), s = Math.sin(H.yaw), at = (u, v) => [H.x + u * c + v * s, H.z - u * s + v * c], put = ([u, v, w, d, y, h], tag) => { const [x, z] = at(u, v), b = map.solids.put(x, z, w, d, h, H.yaw, (H.y ?? 0) + y, tag); b.steel = true; return b; };
    if (J.deck) {
      const g = new Float32Array(J.nx * J.nz); for (let k = 0; k < g.length; k++) g[k] = J.deck[k] === '1' && ((k / J.nx) | 0) < 58 ? J.y : -99; out.push({ grid: g, nx: J.nx, nz: J.nz, step: J.step, x: H.x + (c + s) * J.step * 0.5, z: H.z + (c - s) * J.step * 0.5, c, s, flip: 1, y: H.y, bar: true });
      for (const r of J.rails) { if (H.gate && Math.abs(r[0] - H.gate[0]) < r[2] / 2 + H.gate[1] && Math.abs(r[1] - H.gate[2]) < 1) { const lo = r[0] - r[2] / 2, hi = H.gate[0] - H.gate[1]; if (hi - lo > 1) put([(lo + hi) / 2, r[1], hi - lo, r[3], r[4], r[5]], 'ship'); continue; } put(r, 'ship'); }
    } else H.y = null; H.walls = J.walls.length; if (J.deck) for (const w of J.walls) put(w, 'ship');
  } return out;
}
/** The wreck lies on the sand, so its walls wait until the ground is shaped. */
export function grounded(map) { for (const H of MAP.hulks) if (H.y == null) { H.y = map.land.at(H.x, H.z) + (H.lift || 0); const J = HULKS[H.data], c = Math.cos(H.yaw), s = Math.sin(H.yaw); for (const [u, v, w, d, y, h] of J.walls) map.solids.put(H.x + u * c + v * s, H.z - u * s + v * c, w, d, h, H.yaw, H.y + y, 'house').steel = true; } }
/** Their looks, in the same paint as the houses, so soldiers behind them stay visible. `model`: name to mesh. */
export function bodies(map, model) {
  for (const H of MAP.hulks) model(H.name).traverse((o) => {
    if (!o.isMesh) return; const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(), n = g.attributes.position.count, C = g.attributes.color, a = new Uint8Array(n * 3), f = new Float32Array(n); for (let i = 0; i < n; i++) { a[i * 3] = clamp(C.getX(i), 0, 1) * 255; a[i * 3 + 1] = clamp(C.getY(i), 0, 1) * 255; a[i * 3 + 2] = clamp(C.getZ(i), 0, 1) * 255; f[i] = Math.max(0, g.attributes.position.getY(i) - (H.data === 'rig' ? HULKS.rig.y : 0)); }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(Float32Array.from({ length: n * 3 }, (_, i) => g.attributes.position.getComponent((i / 3) | 0, i % 3)), 3)); G.setAttribute('color', new THREE.BufferAttribute(a, 3, true)); G.setAttribute('foot', new THREE.BufferAttribute(f, 1)); G.applyMatrix4(new THREE.Matrix4().compose(V(H.x, H.y, H.z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), H.yaw), V(1, 1, 1))); map.geo.push(G);
  });
}

// --- what grows and lies about --------------------------------------------------------------------------------------------------------
export function dressDesert(map) {
  const R = seeded(MAP.seeds.country), r = (a, b) => a + R() * (b - a), of = (a) => a[Math.floor(R() * a.length)], A = (...a) => map.props.add(...a), all = [...MAP.places, ...MAP.bases]; map.hedges = []; map.poles = []; map.ruins = [];
  const R0 = D.runway, strip = (x, z, m) => Math.abs(x - R0.x) < R0.len / 2 + m && Math.abs(z - R0.z) < R0.w / 2 + m, ok = (x, z, road = 1.6, gap = 0.8) => Math.abs(x) < HX - 8 && Math.abs(z) < HZ - 8 && map.road(x, z) > road && map.wetness(x, z) > 3 && map.near(x, z) > 3 && !strip(x, z, 2) && map.free(x, z, gap), place = (x, z, k = 0.8) => all.some((p) => !p.afloat && Math.hypot(p.x - x, p.z - z) < p.r * k);
  const palm = (x, z, s = 1) => { const c = r(0.85, 1.12); A(of(['Palm', 'Palm_High', 'Palm_Round', 'Palm_Angle', 'Palm_Big']), x, z, r(0, TAU), { s: s * r(0.8, 1.15), solid: [0.6, 5, 0.6], tree: true, tag: 'tree', hp: 1, tint: [c, c, c * 0.92] }); }, bush = (x, z, s = 1) => A(of(['Palm_Small', 'Palm_Bush_Big']), x, z, r(0, TAU), { s: s * r(0.6, 1), hp: 0.35 });
  // The town gate is open: only its two towers stop you.
  if (D.gate) for (const s of [-1, 1]) map.solids.put(D.gate[0] + s * D.gate[2], D.gate[1], D.gate[3], D.gate[4], 9, 0, terrain.at(D.gate[0], D.gate[1]), 'house');
  // Water in the desert: palms close together, smaller ones under them.
  for (const [x, z, q] of D.oasis) for (let i = 0; i < q * 2.6; i++) { const a = r(0, TAU), d = Math.sqrt(R()) * q * 1.05, X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d; if (ok(X, Z, 2, 1.5)) (R() < 0.62 ? palm : bush)(X, Z); }
  // The old town: palms between the houses. Along the coast road: wires, and palms here and there.
  if (!D.inland) for (let i = 0; i < 46; i++) { const a = r(0, TAU), d = r(14, 62), x = MAP.places[1].x + Math.cos(a) * d, z = MAP.places[1].z + Math.sin(a) * d; if (ok(x, z, 1.4, 1.2)) palm(x, z, 0.9); }
  for (const road of map.roads) { if (!road.paved) continue; const C = road.c; let gone = 99, last = null, run = 0; for (let i = 1; i < C.length; i++) { const [x0, z0] = C[i - 1], [x1, z1] = C[i], l = Math.hypot(x1 - x0, z1 - z0), nx = -(z1 - z0) / l, nz = (x1 - x0) / l; gone += l; run += l; if (gone > 33) { const x = x1 + nx * (road.w + 2.2), z = z1 + nz * (road.w + 2.2); if (ok(x, z, 1, 0.7)) { const p = A('Pole_Electric', x, z, Math.atan2(x1 - x0, z1 - z0), { s: 0.9, solid: [0.4, 6, 0.4], tag: 'pole', tree: true, hp: 1, tint: [0.8, 0.68, 0.55] }); p.to = last && gone < 50 ? last : null; last = p; map.poles.push(p); gone = 0; } else if (gone > 48) last = null; } if (run > 13 && R() < 0.5) { run = 0; const x = x1 - nx * (road.w + r(2.5, 4)), z = z1 - nz * (road.w + r(2.5, 4)); if (noise(x / 60, z / 60, 81) > 0 && ok(x, z, 2, 1.2)) palm(x, z); } } }
  // The battle that went over this road: burnt out cars, lorries, a bus.
  const WRECKS = [['Car_Destroyed_Apocalypse', 2], ['Car_Broken_Apocalypse', 2], ['Car_Truck_Tanker_Destroyed_Apocalypse', 9], ['Bus_Passenger_Destroyed_Apocalypse', 9], ['Military_Truck_Apocalypse', 5], ['Car_Pickup_Modern', 2]]; let n = 0;
  for (let i = 0; i < 400 && n < 34; i++) { const road = of(map.roads), [x0, z0] = of(road.c), x = x0 + r(-9, 9), z = z0 + r(-9, 9), [w, hp] = of(WRECKS); if (Math.abs(x) > HX - 30 || map.road(x, z) < 1.8 || !ok(x, z, 1.8, 4) || place(x, z, 0.45)) continue; A(w, x, z, r(0, TAU), { solid: true, hp }); n++; }
  // Dry bushes, stones, slabs of sandstone; more of them where nothing else is.
  for (let i = 0; i < (D.inland ? 3600 : 2300); i++) {
    const x = (R() - 0.5) * (HX * 2 - 24), z = D.inland ? (R() - 0.5) * (HZ * 2 - 24) : -30 + R() * (HZ + 20), k = R(), far = noise(x / 80, z / 80, 82); if (!ok(x, z, 1.4, 1) || place(x, z, 0.5)) continue;
    if (k < 0.4 + far * 0.2) A('Rocks_Small_orange', x, z, r(0, TAU), { s: r(0.4, 1.1), hp: 2, tint: [1.02, 0.9, 0.76] }); else if (k < 0.62) bush(x, z, 0.62); else if (k < 0.72) A('Tree_Dry', x, z, r(0, TAU), { s: r(0.6, 1), solid: [0.4, 3, 0.4], tree: true, tag: 'tree', hp: 0.7 }); else if (k < 0.78 && far > -0.1 && map.free(x, z, 5)) A('Rock_Large', x, z, r(0, TAU), { s: r(1, 1.7), y: -0.2, solid: true, hp: 50 }); else if (k < 0.83) A('Rock_Large', x, z, r(0, TAU), { s: r(0.6, 1.3), solid: true, hp: 4, tint: [1.15, 0.8, 0.5] }); else if (k < 0.845) A('Barrel_Old', x, z, r(0, TAU), { solid: true, hp: 0.6 });
  }
  // Boulders on top of the canyon walls and at their foot. They only show: nobody gets up there.
  if (D.canyon) for (let i = 0; i < 2600; i++) { const x = (R() - 0.5) * (HX * 2 - 24), z = (R() - 0.5) * (HZ * 2 - 24), h = rock(x, z); if (h < 0.5 || map.road(x, z) < 6 || (h > 3 && h < 13)) continue; A(R() < 0.6 ? 'Rock_Large' : 'Rocks_Small_orange', x, z, r(0, TAU), { s: h > 3 ? r(0.7, 2.4) : r(0.5, 1.3), y: -0.35, hp: 60, tint: [1.05, 0.56, 0.34] }); }
  // Needles of rock in the surf off the headland, and the islets' palms.
  for (const [x, z, s] of D.stacks || []) map.house('Rock_Pillar', x, z, r(0, TAU), { s, solid: true, y: -1 });
  for (const I of MAP.islands || []) { const cx = I.reduce((t, p) => t + p[0], 0) / I.length, cz = I.reduce((t, p) => t + p[1], 0) / I.length; for (let i = 0; i < 16; i++) { const x = cx + r(-18, 18), z = cz + r(-18, 18); if (map.wetness(x, z) > 2.5 && map.free(x, z, 1.4)) (R() < 0.6 ? palm : bush)(x, z); } }
}

// --- what moves and burns -------------------------------------------------------------------------------------------------------------
const K = 1.75, AX = V(1, 0, 0), UP = V(0, 1, 0), o = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), p = V(), one = V(1, 1, 1), bp = (x, y, z) => V(x * K, z * K, -y * K);
/** A pump's parts: where each turns, from the middle of its foot. */
const PART = { Frame: bp(0, -0.4, 0), Beam: bp(0, -1.25, 3.4), Crank: bp(0, 1.225, 1.49), Arms: bp(0, 0.7, 3.2), Rod: bp(0, -3.5, 4.5) };
const TOP = 1.95 * K, NOSE = 2.25 * K, SWING = 0.27;

export class Desert {
  constructor(map, scene) {
    Object.assign(this, { map, scene, t: 0, fx: null, storm: 0 }); this.pumps = D.pumps.map(([x, z, yaw], i) => ({ x, z, y: terrain.at(x, z), yaw, a: i * 1.7, w: 0.75 + hash(i, 3) * 0.35 })); const mat = map.look(true); this.parts = Object.keys(PART).map((n) => { const m = new THREE.InstancedMesh(map.props.kind(`Pumpjack_${n}`).geo, mat, this.pumps.length); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m); return [n, m]; });
    this.fires = [...D.wells.map(([x, z]) => ({ x, z, y: terrain.at(x, z) + 1.2, kind: 'well', on: 0 })), ...D.flares.map(([x, z]) => ({ x, z, y: terrain.at(x, z) + 28.2, kind: 'flare', on: 0 }))]; this.pools = []; this.turn(0);
  }
  /** Called by the map while it is being built, before the soldiers' paths are worked out. */
  static solids(map) { for (const [x, z, yaw] of D.pumps) map.solids.put(x, z, 2.2 * K, 5 * K, 4.4, yaw, terrain.at(x, z), 'house'); for (const [x, z] of D.wells) map.lamps.push({ kind: 'fire', x, y: terrain.at(x, z) + 7, z, color: new THREE.Color('#ff7a2c'), reach: 62, power: 900, glow: 0.2, lean: [0, 0] }); for (const [x, z] of D.flares) map.lamps.push({ kind: 'fire', x, y: terrain.at(x, z) + 27, z, color: new THREE.Color('#ff9a4c'), reach: 70, power: 700, glow: 0.2, lean: [0, 0] }); }
  /** The beam rocks, the crank goes round under it, the rod in front goes in and out of the ground. */
  turn(dt) {
    for (const [n, m] of this.parts) { this.pumps.forEach((P, i) => { if (n === 'Frame') P.a += dt * P.w; const tilt = SWING * Math.sin(P.a), B = PART[n]; q.setFromAxisAngle(UP, P.yaw); p.copy(B); if (n === 'Arms') p.y += TOP * Math.sin(tilt); if (n === 'Rod') p.y -= NOSE * Math.sin(tilt); p.applyQuaternion(q); p.x += P.x; p.y += P.y; p.z += P.z; if (n === 'Beam') q.multiply(q2.setFromAxisAngle(AX, tilt)); if (n === 'Crank') q.multiply(q2.setFromAxisAngle(AX, -P.a)); m.setMatrixAt(i, o.compose(p, q, one)); }); m.instanceMatrix.needsUpdate = true; }
  }
  update(dt, at, reach) {
    this.t += dt; const fx = this.fx; if (this.pumps.some((P) => Math.hypot(P.x - at.x, P.z - at.z) < reach + 20)) this.turn(dt); if (!fx) return; const P = fx.P, wind = U.wind.value, far = reach + 60;
    for (const F of this.fires) {
      if (Math.hypot(F.x - at.x, F.z - at.z) > far) continue; const well = F.kind === 'well', k = well ? 1 : 0.42; F.on += dt * (well ? 26 : 16); while (F.on > 1) { F.on--; const j = rand(0, 1) ** 2; P.add({ p: V(F.x + rand(-0.5, 0.5) * k, F.y + rand(0, 2) * k, F.z + rand(-0.5, 0.5) * k), v: V(wind.x * 0.5 + rand(-1.2, 1.2) * k, rand(9, 17) * (well ? 1 : 0.5), wind.y * 0.5 + rand(-1.2, 1.2) * k), life: rand(0.5, 1.05), size: [rand(1.8, 3) * k, rand(3.4, 5.6) * k], col: pick([[2.3, 0.8, 0.14], [1.6, 0.42, 0.06], [2.9, 1.3, 0.34]]), spr: 8 + (Math.random() < 0.5 ? 1 : 0), add: 0.85, alpha: 0.9, drag: 0.8, spin: rand(-1.6, 1.6), fadeIn: 0.06 }); if (well && j < 0.2) P.add({ p: V(F.x, F.y, F.z), v: V(rand(-5, 5), rand(10, 20), rand(-5, 5)), life: rand(1, 2.2), size: [0.16, 0.05], col: [6, 2.4, 0.5], spr: 18, add: 1, g: 9 }); }
      F.soot = (F.soot || 0) + dt * (well ? 5.5 : 0.8); while (F.soot > 1) { F.soot--; const d = rand(0.028, 0.06); P.add({ p: V(F.x + rand(-1, 1), F.y + (well ? rand(8, 12) : 5), F.z + rand(-1, 1)), v: V(wind.x * 2.4 + rand(-0.6, 0.6), rand(5.5, 8.5), wind.y * 2.4 + rand(-0.6, 0.6)), life: rand(6, 10) * (well ? 1 : 0.5), size: [3.4 * k, rand(13, 20) * k], col: [d, d * 0.93, d * 0.86], alpha: well ? 0.5 : 0.18, spr: SMOKE(), drag: 0.12, spin: rand(-0.3, 0.3), fadeIn: 0.18 }); }
    }
    // Burning oil where a tank stood.
    this.pools = this.pools.filter((F) => { F.t -= dt; if (F.lamp) F.lamp.power = 320 * clamp01(F.t / 6); if (Math.hypot(F.x - at.x, F.z - at.z) < far) { F.n = (F.n || 0) + dt * 15 * clamp01(F.t / 8); while (F.n > 1) { F.n--; const a = rand(0, TAU), d = Math.sqrt(Math.random()) * F.r, X = F.x + Math.cos(a) * d, Z = F.z + Math.sin(a) * d, y = terrain.at(X, Z); P.add({ p: V(X, y + 0.4, Z), v: V(wind.x * 0.4, rand(2, 5), wind.y * 0.4), life: rand(0.6, 1.2), size: [rand(1.4, 2.4), 0.7], col: pick([[1.9, 0.6, 0.1], [1.4, 0.36, 0.05], [2.4, 1, 0.24]]), spr: 8 + (Math.random() < 0.5 ? 1 : 0), add: 0.6, alpha: 0.9, spin: rand(-2, 2), fadeIn: 0.12 }); if (Math.random() < 0.3) P.add({ p: V(X, y + 3, Z), v: V(wind.x * 1.6, rand(3, 5.5), wind.y * 1.6), life: rand(3.5, 6), size: [2, rand(7, 11)], col: [0.05, 0.046, 0.042], alpha: 0.42, spr: SMOKE(), drag: 0.2, spin: rand(-0.3, 0.3), fadeIn: 0.2 }); } } if (F.t > 0) return true; const i = this.map.lamps.indexOf(F.lamp); if (i >= 0) this.map.lamps.splice(i, 1); return false; });
    // Sand: long veils that run over the ground in a storm, a wisp off a dune's crest on a fair day.
    this.storm = lerp(this.storm, this.mood?.() === 'shamal' ? 1 : 0, 1 - Math.exp(-dt * 0.5)); this.veil = (this.veil || 0) + dt * (1.5 + 26 * this.storm); while (this.veil > 1) { this.veil--; const w = reach * 0.9, x = at.x + rand(-w, w) - wind.x * 3, z = at.z + rand(-w, w); if (Math.abs(x) > HX - 4 || Math.abs(z) > HZ - 4) continue; const y = terrain.at(x, z); if (this.storm < 0.3 && (y < 4.5 || y < WATER)) continue; const c = rand(0.85, 1.1); P.add({ p: V(x, Math.max(y, WATER) + rand(0.3, 2.5), z), v: V(wind.x * rand(3, 5.5) + 2, rand(-0.1, 0.5), wind.y * rand(3, 5.5)), life: rand(2.2, 4), size: [rand(3, 6), rand(9, 17) * (0.5 + 0.5 * this.storm)], col: [0.74 * c, 0.53 * c, 0.31 * c], alpha: 0.05 + 0.12 * this.storm, spr: SMOKE(), drag: 0.02, spin: rand(-0.2, 0.2), fadeIn: 0.35 }); }
  }
  /** Anything full of fuel. It goes up a moment after it is hit, and takes its neighbours along. Says whether `P` was such a thing. */
  burst(P, world) {
    const big = P.name === 'Oil_Tank', tank = big || P.name === 'Oil_Tank_Small', lorry = P.name === 'Car_Truck_Tanker', pipe = P.name === 'Pipeline'; if (!tank && !lorry && !pipe) return false;
    const r = big ? 13 : tank ? 10.5 : lorry ? 9 : 5, at = V(P.x, P.y + 1.2, P.z); world.fx.after(rand(0.16, 0.5), () => {
      world.explode(at.clone(), { r, dmg: pipe ? 110 : 300, by: P.by || null, id: pipe ? 'fuel' : 'oil' }); if (!pipe) { world.plume(at); this.ball(at, r); } const lamp = { kind: 'fire', x: P.x, y: P.y + 4, z: P.z, color: new THREE.Color('#ff7a2c'), reach: 34, power: 320, glow: 0.3, lean: [0, 0] }; this.map.lamps.push(lamp); this.pools.push({ x: P.x, z: P.z, r: pipe ? 2 : r * 0.5, t: pipe ? 14 : 38, lamp });
    }); return true;
  }
  /** A ball of fire that rolls up into a black mushroom. */
  ball(at, r) { const P = this.fx?.P; if (!P) return; for (let i = 0; i < 60; i++) { const a = rand(0, TAU), k = Math.random(); P.add({ p: at.clone().add(V(Math.cos(a) * r * 0.2, k * 4, Math.sin(a) * r * 0.2)), v: V(Math.cos(a) * r * (0.9 - k * 0.4), rand(7, 24), Math.sin(a) * r * (0.9 - k * 0.4)), life: rand(1.3, 2.7), size: [4, rand(9, 15)], col: pick([[2.4, 0.85, 0.14], [1.6, 0.42, 0.05], [3, 1.5, 0.4]]), spr: pick([8, 9]), add: 0.85, drag: 1.5, g: -3, spin: rand(-1.4, 1.4) }); } for (let i = 0; i < 40; i++) { const a = rand(0, TAU); P.add({ p: at.clone().add(V(0, rand(4, 12), 0)), v: V(Math.cos(a) * rand(1, 7), rand(7, 15), Math.sin(a) * rand(1, 7)), life: rand(5, 10), size: [5, rand(13, 21)], col: [0.05, 0.045, 0.042], alpha: 0.62, spr: SMOKE(), drag: 0.6, spin: rand(-0.3, 0.3), fadeIn: 0.16 }); } }
  clear() { for (const F of this.pools) { const i = this.map.lamps.indexOf(F.lamp); if (i >= 0) this.map.lamps.splice(i, 1); } this.pools.length = 0; }
}

// --- the ground and the sea, for the shaders --------------------------------------------------------------------------------------------
const f = (v) => v.toFixed(2), R = D?.runway;
/** Sand with ripples, hard tracks, asphalt with sand blown over it, concrete, old paving, oil. Takes the colour `c` worked out so far and replaces it. */
export const SAND = !D ? '' : `
        { float oas=0.; ${D.oasis.map(([x, z, r]) => `oas=max(oas,smoothstep(1.35,.55,distance(gp,vec2(${f(x)},${f(z)}))/${f(r)}));`).join(' ')}
          vec3 sand=mix(${D.canyon ? 'vec3(.42,.155,.055),vec3(.56,.25,.105)' : 'vec3(.47,.315,.165),vec3(.585,.425,.245)'},smoothstep(.25,.75,n0.r*.6+n1.g*.4))*(.8+.32*n3.g); sand=mix(sand,vec3(.43,.25,.125)*(.75+.5*n3.r),smoothstep(.62,.8,n1.r+(n2.g-.5)*.3)*.5);
          float rip=sin(dot(gp,vec2(2.5,.9))*2.1+n2.r*5.+n1.b*9.); ripple=(1.-smoothstep(.2,.5,max(max(sp.r,sp.g),sp.b)))*(1.-steep)*smoothstep(.35,.6,n1.g+n0.b*.3)*(1.-oas); sand*=1.+.075*rip*ripple; groove=vec2(.94,.34)*cos(dot(gp,vec2(2.5,.9))*2.1+n2.r*5.+n1.b*9.)*.11*ripple;
          vec3 rock=mix(${D.canyon ? 'vec3(.2,.066,.036),vec3(.42,.165,.078)' : 'vec3(.4,.2,.095),vec3(.55,.33,.175)'},smoothstep(.3,.7,sin(wPos.y*${D.canyon ? '1.25+n1.r*5.+n2.g*2.' : '2.6+n1.r*3.'})*.5+.5))*(.6+.7*n3.b); ${D.canyon ? 'rock*=1.-.5*smoothstep(.8,.9,sin(wPos.y*2.9+n1.g*7.+n0.b*9.)*.5+.5)*smoothstep(.3,.6,n2.b); rock*=.62+.6*n2.r; float cap=smoothstep(12.,20.,wPos.y); sand=mix(sand,rock*1.12,cap*smoothstep(.36,.6,n1.b*.6+n2.r*.4)*.85); sand=mix(sand,vec3(.3,.25,.1)*(.6+.6*n2.b),smoothstep(.6,.75,n1.g*.55+n0.r*.45+(n2.r-.5)*.3)*.4);' : D.inland ? 'sand=mix(sand,vec3(.4,.355,.25)*(.75+.4*n3.g),.45); sand=mix(sand,mix(vec3(.31,.285,.13),vec3(.4,.35,.18),n3.r)*(.6+.6*n2.b),smoothstep(.46,.66,n1.g*.55+n0.r*.45+(n2.r-.5)*.3)*.75);' : ''} c=mix(sand,rock,smoothstep(.35,.9,steep));
          c=mix(c,mix(vec3(.13,.17,.05),vec3(.24,.24,.09),n1.g)*(.6+.75*n3.g),oas*smoothstep(.2,.6,n2.r+oas*.5-.2)*.85);
          vec3 track=mix(vec3(.4,.27,.15),vec3(.33,.215,.115),n1.r)*(.75+.45*n3.r); float rt=exp(-pow((off-.95+(n2.r-.5)*.2)/.26,2.)); track*=1.-.3*rt; c=mix(c,track,rd*.9);
          float conc=smoothstep(.6,.8,sp.b+(n2.b-.5)*.18), slab=smoothstep(.28,.42,sp.b+(n2.b-.5)*.2)*(1.-conc);
          if(conc>.01){ vec2 q=gp/4.; vec2 fq=abs(fract(q)-.5); vec3 k=mix(vec3(.46,.41,.34),vec3(.36,.32,.27),n1.r)*(.75+.4*n3.g); k*=1.-.35*smoothstep(.485,.5,max(fq.x,fq.y)); k=mix(k,sand,smoothstep(.5,.72,n1.b*.6+n2.g*.5)*.8); c=mix(c,k,conc); }
          if(slab>.01){ vec2 q=gp*vec2(.9,1.35); q.x+=.5*mod(floor(q.y),2.); vec2 id=floor(q), fq=abs(fract(q)-.5); vec3 k=mix(vec3(.5,.37,.225),vec3(.62,.49,.32),texture2D(noiseT,(id+.5)/256.*7.).r)*(.78+.4*n3.g); k*=1.-.4*smoothstep(.44,.5,max(fq.x,fq.y)); k=mix(k,sand,smoothstep(.55,.75,n1.b*.6+n2.g*.5)*.7); c=mix(c,k,slab); }
          float tar=smoothstep(.35,.6,sp.g+(n2.g-.5)*.22); if(tar>.01){ vec3 asp=mix(vec3(.105,.1,.1),vec3(.15,.14,.13),n1.r)*(.75+.5*n3.r); asp=mix(asp,vec3(.065),smoothstep(.62,.7,n3.b)*.5);
            vec2 rw=abs(gp-vec2(${f(R.x)},${f(R.z)})); float run=step(rw.x,${f(R.len / 2)})*step(rw.y,${f(R.w / 2)}), worn=smoothstep(.2,.45,n2.r+n3.b*.3);
            float mid=step(rw.y,.35)*step(.5,fract(gp.x/14.))*step(rw.x,${f(R.len / 2 - 26)}), side=step(abs(rw.y-${f(R.w / 2 - 1.2)}),.22), keys=step(abs(rw.x-${f(R.len / 2 - 12)}),7.)*step(.5,fract(gp.y/2.6))*step(rw.y,${f(R.w / 2 - 2)}); asp=mix(asp,vec3(.62,.6,.55),run*max(max(mid,side),keys)*worn*.85); asp*=1.-run*.45*exp(-pow((rw.y-4.)/2.2,2.))*smoothstep(${f(R.len / 2)},${f(R.len / 2 - 60)},rw.x)*step(.35,n1.g);
            float road=(1.-run)*smoothstep(.2,.45,n2.r+n3.b*.3); asp=mix(asp,vec3(.6,.47,.14),road*exp(-pow((off-.12)/.09,2.))*.8); asp=mix(asp,vec3(.5,.48,.44),road*exp(-pow((off-3.9)/.1,2.))*.6); asp=mix(asp,sand*.9,smoothstep(.52,.78,n1.b*.5+n2.g*.35+n0.g*.25)*.85); c=mix(c,asp,tar); }
          float oil=smoothstep(.3,.6,sp.a+(n2.r-.5)*.35); c=mix(c,mix(vec3(.05,.036,.024),vec3(.14,.09,.05),n3.r),oil*.86); slick=smoothstep(.75,.95,sp.a+(n2.b-.5)*.3); rut=0.; mud=0.; }`;
export const SHALLOW = 'vec3 deep=vec3(.008,.075,.115), mid=vec3(.022,.215,.245), shoal=vec3(.23,.43,.37);';
