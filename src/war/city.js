import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V, clamp, clamp01, lerp, smooth, rand } from '../math.js';
import { terrain } from '../ground.js';
import { HX, HZ, seeded, noise } from './land.js';

// The city of the modern war. The map file says where the streets, the river and the districts are; this fills the blocks:
// houses face the street they stand on, a district is built of its own kind of house, and the more a district was fought
// over, the more of it lies in ruins. Towers stand on their own: they take the blasts that hit them and come down.

const H2 = Math.PI / 2;
/** What each kind of district is built of. A name with `!` is too big for a narrow plot and only goes where there is room. */
const ZONES = {
  tower: ['Building_Office_Balcony', 'Building_Hotel', 'Building_Bank', 'Building_Block_5floor', 'Building_Block_5floor_Front', 'Building_Mall', 'Building_Cinema', 'Building_Block_4floor_Front', 'Building_Cafe'],
  block: ['Building_Block_4floor_Front', 'Building_Block_4floor_Back', 'Building_Block_4floor_Short', 'Building_Block_5floor_Front', 'Building_Block_5floor_Short', 'Building_Block_5floor', 'Building_House_Block_Big', 'Building_House_Block', 'Building_House_Block_Old', 'Building_Cafe', 'Building_Restaurant', 'Building_Tattoo', 'Building_Post', 'Building_House_Middle', 'Building_House_Big'],
  industry: ['Building_Warehouse', 'Industry_Building', 'Building_Carwash', 'Building_Warehouse', 'Industry_Building', 'Building_Policestation_Garage'],
  civic: ['Building_School', 'Building_Museum', 'Building_Bank', 'Building_Post', 'Building_Block_4floor_Front', 'Building_Block_5floor_Front', 'Building_Cafe', 'Building_Restaurant'],
  station: ['Building_Mall', 'Building_Hotel', 'Building_Burger_Joint', 'Building_Cafe', 'Building_Block_5floor_Front', 'Building_Block_4floor_Front', 'Building_Casino', 'Building_Restaurant'],
  suburb: ['Building_House_Family_Large', 'Building_House_Family_Small', 'Building_House_Modern', 'Building_House_Modern_Big', 'Building_House_Middle', 'Building_House_Big', 'Building_House_Family_Small'],
  park: [],
};
/** The ruin of a house that has one; the rest become a heap of rubble when they are hit hard enough. */
const RUIN = {
  Building_Block_5floor_Front: ['Building_Block_5floor_Front_Apocalypse'], Building_Block_5floor: ['Building_Block_5floor_Front_Apocalypse'], Building_Block_5floor_Short: ['Building_Block_5floor_Front_Apocalypse'],
  Building_House_Block: ['Building_House_Block_Apocalypse'], Building_House_Block_Big: ['Building_House_Block_Big_Apocalypse'], Building_House_Block_Old: ['Building_House_Block_Old_Apocalypse'],
  Building_House_Family_Large: ['Building_House_Family_Large_Apocalypse'], Building_House_Family_Small: ['Building_House_Family_Small_Apocalypse_A', 'Building_House_Family_Small_Apocalypse_B'],
  Building_House_Modern: ['Building_House_Modern_Apocalypse_A', 'Building_House_Modern_Apocalypse_B'], Building_House_Modern_Big: ['Building_House_Modern_Apocalypse_A'],
  Building_Policestation: ['Building_Policestation_Apocalypse'], Building_Restaurant: ['Building_Restaurant_Apocalypse'], Building_Cafe: ['Building_Cafe_Apocalypse'], Building_Burger_Joint: ['Building_Burger_Joint_Apocalypse'],
  Building_Carwash: ['Building_Carwash_Apocalypse'], Industry_Building: ['Industry_Building_Apocalypse', 'Industry_Factory_Hall_Apocalypse'], Building_Warehouse: ['Industry_Factory_Hall_Apocalypse', 'Industry_Factory_Old_Apocalypse'],
  Building_Block_4floor_Front: ['Building_Block_5floor_Front_Apocalypse', 'Building_House_Block_Big_Apocalypse'], Building_Block_4floor_Back: ['Building_House_Block_Big_Apocalypse'],
};
/** Towers: one piece, or floors stacked. Scaled so the tallest stays below the camera. */
const TOWERS = [
  { parts: [['Building_Office', 1]], s: 0.98 }, { parts: [['Building_Office_Rounded', 1]], s: 1.05 }, { parts: [['Building_Office_Pyramid', 1]], s: 0.9 }, { parts: [['Building_Office_Tall', 1]], s: 0.82 },
  { parts: [['Building_Skyscraper', 1]], s: 0.56 }, { parts: [['Building_Office_Balcony', 1]], s: 1 },
  { parts: [['Skyscraper_Part_Bottom', 1], ['Skyscraper_Part_Middle', 2], ['Skyscraper_Part_Top', 1]], s: 0.56 },
  { parts: [['Skyscraper_Part_Bottom', 1], ['Skyscraper_Part_Middle', 1], ['Skyscraper_Part_Top', 1]], s: 0.62 },
  { parts: [['Skyscraper2_Part_Bottom', 1], ['Skyscraper2_Part_Middle', 2], ['Skyscraper2_Part_Shrinkage', 1], ['Skyscraper2_Part_Middle_Small', 1], ['Skyscraper2_Part_Top', 1]], s: 0.64 },
  { parts: [['Skyscraper2_Part_Bottom', 1], ['Skyscraper2_Part_Middle', 3], ['Skyscraper2_Part_Shrinkage', 1], ['Skyscraper2_Part_Top', 1]], s: 0.6 },
];
const GREY = [0.62, 0.6, 0.57], SOOT = [0.38, 0.35, 0.33];

export function buildCity(map, MAP) {
  const C = MAP.city, R = seeded(MAP.seeds.places), r = (a, b) => a + R() * (b - a), of = (a) => a[Math.floor(R() * a.length)], P = map.props, A = (...a) => P.add(...a), L = map.land;
  const PLACES = MAP.places, BASES = MAP.bases, spot = [...PLACES, ...BASES];
  const district = (x, z) => { let best = null, b = 9; for (const D of C.districts) { const q = Math.hypot(x - D.x, z - D.z) / D.r; if (q < b) { b = q; best = D; } } return best || C.districts[0]; };
  const waste = (x, z) => MAP.waste.reduce((m, [a, b, c, d]) => Math.max(m, 1 - (((x - a) / c) ** 2 + ((z - b) / d) ** 2)), 0);
  const ruin = (x, z) => clamp01(district(x, z).ruin + 0.32 * noise(x / 70, z / 70, 31) + 0.3 * clamp01(waste(x, z)));
  const inPark = (x, z) => { const [px, pz, pw, pd] = C.park; return x > px && x < px + pw && z > pz && z < pz + pd; };
  const flag = (x, z, k = 0.45) => spot.some((p) => Math.hypot(p.x - x, p.z - z) < p.r * k), square = (x, z, m = 0) => MAP.squares.some(([a, b, e]) => Math.max(Math.abs(x - a), Math.abs(z - b)) < e + m);
  map.hedges = []; map.poles = []; map.ruins = []; map.towers = new Towers(map);

  // --- landmarks first, so the streets build round them ---------------------------------------------------------------------
  for (const l of C.landmarks) { const K = P.kind(l.name), crane = /Crane/.test(l.name), s = crane ? 0.62 : 1; map.house(l.name, l.at[0], l.at[1], l.yaw, crane ? { s, solid: [6, 40, 6] } : { s }); }

  // --- houses along every street -------------------------------------------------------------------------------------------
  const heap = (x, z, w, d, yaw, o = {}) => {                  // what is left of a house: rubble, a wall, a fire
    const c = Math.cos(yaw), s = Math.sin(yaw), at = (u, v) => [x + u * c + v * s, z - u * s + v * c], n = Math.max(2, Math.round((w * d) / 34));
    for (let i = 0; i < n; i++) { const [X, Z] = at(r(-0.4, 0.4) * w, r(-0.4, 0.4) * d), big = R() < 0.35; A(big ? 'Rubble_Big_Apocalypse' : of(['Rubble_Concrete_Apocalypse_A', 'Rubble_Concrete_Apocalypse_D', 'Rubble_Concrete_Apocalypse_F', 'Rubble_Apocalypse_A', 'Rubble_Apocalypse_D']), X, Z, r(0, 6.28), { s: big ? r(0.7, 1.1) : r(0.9, 1.6), solid: big ? [5, 2, 5] : null, hp: 99, tint: R() < 0.4 ? SOOT : GREY }); }
    if (R() < (o.fire ?? 0.25)) map.lamps.push({ kind: 'fire', x: x + r(-2, 2), y: terrain.at(x, z) + 1, z: z + r(-2, 2), color: new THREE.Color('#ff7a30'), reach: 12, power: 30, glow: 0.6, lean: [0, 0] });
  };
  const place = (n, x, z, yaw, o = {}) => { const K = P.kind(n), s = o.s || 1; if (square(x, z, Math.max(K.w, K.d) * s * 0.5 + 1) || !map.fits(x, z, K.w * s, K.d * s, yaw, o.gap ?? 1)) return null; return map.house(n, x, z, yaw, { s, tint: o.tint }) || true; };
  const lot = (x, z, nx, nz, road, D, R0) => {             // one plot by the street: a house, a ruin, a tower or nothing
    const zone = D.zone, wreck = R0 > 0.5 ? R() < R0 * 0.9 : R() < R0 * 0.35, yaw = Math.atan2(-nx, -nz);
    if (zone === 'park' || inPark(x, z)) return 0;
    if (zone === 'tower' && R() < 0.5 && !wreck) { const T = of(TOWERS), k = P.kind(T.parts[0][0]), w = k.w * T.s, d = k.d * T.s, off = road.w + 4.5 + d / 2, X = x + nx * off, Z = z + nz * off; if (map.fits(X, Z, w + 2, d + 2, yaw, 2) && !flag(X, Z, 0.3) && !square(X, Z, Math.max(w, d) / 2 + 2)) { map.towers.add(T, X, Z, yaw); return w + 3; } }
    let n = of(ZONES[zone]); const big = (n === 'Building_Mall' || n === 'Building_Hotel' || n === 'Building_Train_Station'); if (big && R() < 0.5) n = of(ZONES[zone]);
    if (wreck) { const ru = RUIN[n]; if (ru && R() < 0.75) n = of(ru); else { const K = P.kind(n), off = road.w + 3.6 + K.d / 2; if (!square(x + nx * off, z + nz * off, 6) && map.fits(x + nx * off, z + nz * off, K.w, K.d, yaw, 0.8)) { heap(x + nx * off, z + nz * off, K.w, K.d, yaw, { fire: 0.35 }); return K.w + 1; } return 0; } }
    const K = P.kind(n), off = road.w + 3.6 + K.d / 2 + r(0, 0.6), X = x + nx * off, Z = z + nz * off; if (flag(X, Z, 0.32)) return 0;
    const tint = wreck ? [0.78, 0.74, 0.7] : zone === 'suburb' ? null : [lerp(0.86, 1.05, R()), lerp(0.84, 1, R()), lerp(0.8, 0.98, R())];
    return place(n, X, Z, yaw, { gap: zone === 'suburb' ? 3 : 0.6, tint }) ? K.w + (zone === 'suburb' ? r(3, 7) : r(0.3, 1.4)) : 0;
  };
  for (const road of map.roads) for (const side of [-1, 1]) for (let i = 1, wait = r(0, 6); i < road.c.length; i++) {
    const [x0, z0] = road.c[i - 1], [x1, z1] = road.c[i], l = Math.hypot(x1 - x0, z1 - z0); wait -= l; if (wait > 0) continue;
    const tx = (x1 - x0) / l, tz = (z1 - z0) / l, nx = -tz * side, nz = tx * side, D = district(x1, z1); if (Math.abs(x1) > HX - 30 || Math.abs(z1) > HZ - 30) continue;
    const w = lot(x1, z1, nx, nz, road, D, ruin(x1, z1)); wait = w > 0 ? w : 4;
  }
  // The insides of the blocks: back houses, yards, heaps.
  for (let gz = -HZ + 40; gz < HZ - 40; gz += 13) for (let gx = -HX + 40; gx < HX - 40; gx += 13) {
    const x = gx + r(-4, 4), z = gz + r(-4, 4), D = district(x, z); if (D.zone === 'park' || inPark(x, z) || map.road(x, z) < 12 || map.wetness(x, z) < 14 || flag(x, z, 1) || D.zone === 'suburb' && R() < 0.6) continue;
    const R0 = ruin(x, z), yaw = of([0, H2, Math.PI, -H2]) + r(-0.04, 0.04);
    if (square(x, z, 8)) continue; if (R() < R0 * 0.8) { if (map.free(x, z, 6)) heap(x, z, r(8, 13), r(8, 13), yaw); continue; }
    const n = of(D.zone === 'industry' ? ZONES.industry : D.zone === 'suburb' ? ZONES.suburb : ['Building_Block_4floor_Back', 'Building_House_Block_Big', 'Building_House_Middle', 'Building_House_Block', 'Building_Block_4floor_Short', 'Industry_Building']);
    place(n, x, z, yaw, { gap: 1.2, tint: [lerp(0.8, 1, R()), lerp(0.78, 0.95, R()), lerp(0.74, 0.9, R())] });
  }

  // --- the docks: containers in stacks -------------------------------------------------------------------------------------
  for (const D of C.districts.filter((q) => q.zone === 'industry')) for (let i = 0; i < 60; i++) {
    const x = D.x + r(-0.8, 0.8) * D.r, z = D.z + r(-0.8, 0.8) * D.r, yaw = of([0, H2]) + r(-0.05, 0.05); if (!map.fits(x, z, 7, 3.4, yaw, 0.8) || flag(x, z, 0.25)) continue;
    const n = of(['Cargo_Apocalypse_B', 'Cargo_Apocalypse_C', 'Cargo_Apocalypse_D', 'Cargo_Apocalypse_E']), K = P.kind(n), tall = R() < 0.5 ? 2 : 1;
    for (let k = 0; k < tall; k++) A(n, x, z, yaw + r(-0.06, 0.06), { y: k * K.h, solid: k ? null : [K.w, K.h * tall, K.d], hp: 99, tint: [r(0.7, 1), r(0.7, 1), r(0.7, 1)] });
  }

  // --- the park ------------------------------------------------------------------------------------------------------------
  { const [px, pz, pw, pd] = C.park; for (let z = pz + 4; z < pz + pd - 3; z += 7) for (let x = px + 4; x < px + pw - 3; x += 7) { const X = x + r(-2.5, 2.5), Z = z + r(-2.5, 2.5); if (map.road(X, Z) < 3 || !map.free(X, Z, 1.6)) continue; const k = R(); if (k < 0.55) { const c = r(0.8, 1.1); A(of(['Tree_Lime', 'Tree_Maple', 'Tree_Oak', 'Tree_Beech']), X, Z, r(0, 6.28), { s: r(0.8, 1.15), solid: [0.6, 4, 0.6], tree: true, tag: 'tree', hp: 0.95, tint: [c * 2.1, c * 1.25, c * 0.72] }); } else if (k < 0.62) A('Bench_Outside_Modern', X, Z, r(0, 6.28), { solid: true, hp: 0.6 }); else if (k < 0.75) A('Bush_Medium', X, Z, r(0, 6.28), { s: r(0.8, 1.3), hp: 0.4, tint: [1.9, 0.98, 0.6] }); }
    A('Helicopter_Broken_Apocalypse', px + pw * 0.55, pz + pd * 0.45, 0.7, { solid: [5, 2.2, 6], hp: 99, tint: [0.45, 0.43, 0.4] }); map.lamps.push({ kind: 'fire', x: px + pw * 0.55, y: terrain.at(px + pw * 0.55, pz + pd * 0.45) + 1.4, z: pz + pd * 0.45, color: new THREE.Color('#ff7a30'), reach: 14, power: 34, glow: 0.7, lean: [0, 0] }); }

  // --- the street: lamps, lights, stops, wrecks, barricades, rubble -----------------------------------------------------------
  const cross = []; for (let a = 0; a < map.roads.length; a++) for (let b = a + 1; b < map.roads.length; b++) { const P1 = map.roads[a].c, P2 = map.roads[b].c; for (let i = 1; i < P1.length; i += 1) for (let j = 1; j < P2.length; j++) { const [ax, az] = P1[i - 1], [bx, bz] = P1[i], [cx, cz] = P2[j - 1], [dx, dz] = P2[j], q = (bx - ax) * (dz - cz) - (bz - az) * (dx - cx); if (Math.abs(q) < 1e-6) continue; const t = ((cx - ax) * (dz - cz) - (cz - az) * (dx - cx)) / q, u = ((cx - ax) * (bz - az) - (cz - az) * (bx - ax)) / q; if (t >= 0 && t <= 1 && u >= 0 && u <= 1) cross.push({ x: ax + (bx - ax) * t, z: az + (bz - az) * t, w: Math.max(map.roads[a].w, map.roads[b].w), yaw: Math.atan2(-(bz - az), bx - ax) }); } }
  for (const c of cross) { const R0 = ruin(c.x, c.z); for (const k of [-1, 1]) { const X = c.x + k * (c.w + 2.2), Z = c.z + k * (c.w + 2.2); if (R() < 0.7 && map.road(X, Z) > 0.4 && map.free(X, Z, 0.8)) A(R0 > 0.55 ? of(['Traffic_Lights_Apocalypse_A', 'Traffic_Lights_Broken']) : 'Traffic_Lights', X, Z, c.yaw + (k > 0 ? Math.PI : 0) + H2, { solid: [0.4, 6, 0.4], tag: 'pole', tree: true, hp: 1.2, tint: [0.5, 0.5, 0.5] }); } }
  for (const road of map.roads) for (const side of [-1, 1]) for (let i = 1, gone = r(0, 20), stop = r(80, 200); i < road.c.length; i++) {
    const [x0, z0] = road.c[i - 1], [x1, z1] = road.c[i], l = Math.hypot(x1 - x0, z1 - z0), tx = (x1 - x0) / l, tz = (z1 - z0) / l, nx = -tz * side, nz = tx * side, yaw = Math.atan2(tx, tz); gone += l; stop -= l; if (Math.abs(x1) > HX - 12 || Math.abs(z1) > HZ - 12 || map.wetness(x1, z1) < 6) continue;
    const R0 = ruin(x1, z1), curb = (k) => [x1 + nx * (road.w + k), z1 + nz * (road.w + k)];
    if (gone > 26) { gone = r(0, 4); const [X, Z] = curb(1.1); if (map.free(X, Z, 0.7) && map.road(X, Z) > 0.3) { if (R0 > 0.6 && R() < 0.4) A('Lamp_City_Apocalypse_B', X + nx * 1.5, Z + nz * 1.5, yaw + r(-0.4, 0.4), { hp: 99, tint: [0.45, 0.45, 0.45] }); else A(R0 > 0.5 ? of(['Lamp_City_Apocalypse_A', 'Lamp_City_Apocalypse_C', 'Lamp_City']) : 'Lamp_City', X, Z, yaw + H2 * side, { solid: [0.35, 6, 0.35], tag: 'pole', tree: true, hp: 1, tint: [0.55, 0.55, 0.55] }); } }
    if (stop < 0 && R0 < 0.5) { stop = r(120, 260); const [X, Z] = curb(1.8); if (map.free(X, Z, 3)) A('Bus_Stop', X, Z, yaw + (side > 0 ? -H2 : H2), { solid: true, hp: 1, tint: [0.7, 0.7, 0.7] }); }
    const k = R(); if (k < 0.012 && R0 < 0.6) { const [X, Z] = curb(1.4); if (map.free(X, Z, 0.6)) A(of(['Fire_Hydrant', 'Trash_Can', 'Bench_Modern']), X, Z, yaw, { solid: true, hp: 0.6 }); }
    if (k > 0.97 - R0 * 0.03) { const [X, Z] = curb(-1.6), car = R0 > 0.4 || R() < 0.4 ? of(['Car_Destroyed_Apocalypse', 'Car_Destroyed_Apocalypse_B', 'Car_Broken_Apocalypse', 'Car_Police_Broken_Apocalypse']) : of(['Car_City_019', 'Car_City_024', 'Car_City_029', 'Car_City_040']); if (map.src[car] && map.free(X, Z, 2.2) && !flag(X, Z, 0.25)) A(car, X, Z, yaw + r(-0.2, 0.2) + (R() < 0.5 ? Math.PI : 0), { solid: [2, 1.4, 4.6], hp: 99, tint: car.includes('Destroyed') ? [0.5, 0.45, 0.42] : null }); }
    if (R() < R0 * 0.05) { const [X, Z] = curb(r(-road.w, 3)); if (map.free(X, Z, 1.6)) A(of(['Rubble_Concrete_Apocalypse_B', 'Rubble_Concrete_Apocalypse_C', 'Rubble_Concrete_Apocalypse_E', 'Rubble_Apocalypse_B']), X, Z, r(0, 6.28), { s: r(0.6, 1.2), hp: 99, tint: GREY }); }
  }
  // Big wrecks in the streets of the front: buses across the road, a tanker, trucks.
  for (const [cx, cz, rx, rz] of C.front) for (let i = 0; i < 26; i++) { const x = cx + r(-rx, rx), z = cz + r(-rz, rz); if (map.road(x, z) > -1 || !map.free(x, z, 6) || flag(x, z, 0.3)) continue; const n = of(['Bus_Passenger_Destroyed_Apocalypse', 'Bus_Passenger_Apocalypse', 'Bus_School_Apocalypse', 'Car_Truck_Tanker_Destroyed_Apocalypse', 'Military_Truck_Apocalypse', 'Car_Destroyed_Apocalypse']), K = P.kind(n); A(n, x, z, r(0, 6.28), { solid: [K.w * 0.9, K.h * 0.85, K.d * 0.9], hp: 99, tint: n.includes('Destroyed') ? [0.42, 0.38, 0.35] : [0.8, 0.76, 0.72] }); if (R() < 0.3) map.lamps.push({ kind: 'fire', x, y: terrain.at(x, z) + 1.6, z, color: new THREE.Color('#ff7a30'), reach: 12, power: 30, glow: 0.6, lean: [0, 0] }); }
  // Barricades where each flag is held: concrete blocks, sandbags and hedgehogs across the streets.
  for (const p of PLACES) for (let i = 0; i < 46; i++) { const a = r(0, 6.28), d = r(p.r * 0.35, p.r * 0.95), x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; if (!map.free(x, z, 1.4) || map.wetness(x, z) < 3) continue; const n = of(['Barrier_Concrete', 'Barrier_Concrete', 'Barrier_Concrete_Demaged', 'Sandbags_Straight', 'Sandbags_Straight', 'Barricade_Tank', 'Barrier_Traffic', 'Traffic_Cone']); A(n, x, z, -a + H2 + r(-0.2, 0.2), { solid: n === 'Traffic_Cone' ? null : true, hp: n.startsWith('Barrier_Concrete') ? 3 : 1.4, tint: n.startsWith('Barrier') ? [0.85, 0.84, 0.8] : null }); }
  // The headquarters: a staging ground of containers, barriers and tents.
  BASES.forEach((b, i) => { const s = i ? -1 : 1; for (const [dx, dz, yaw, n] of [[-14, -16, 0.1, 'Military_Tent'], [-6, -19, 0, 'Military_Tent'], [-18, 14, H2, 'Military_Tent'], [-24, -4, 0.5, 'Tent_War']]) { const K = P.kind(n); if (map.fits(b.x + dx * s, b.z + dz, K.w, K.d, yaw * s, 0.6)) A(n, b.x + dx * s, b.z + dz, yaw * s, { solid: true, hp: 2 }); } for (let k = 0; k < 30; k++) { const x = b.x + r(-32, 32), z = b.z + r(-30, 30); if (map.free(x, z, 2) && map.road(x, z) > 1.5) A(of(['Cargo_Apocalypse_B', 'Cargo_Apocalypse_C', 'Barrier_Concrete', 'Barrier_Concrete', 'Sandbags_Straight', 'Crate_Army_A', 'Crate_Supply']), x, z, of([0, H2]) + r(-0.1, 0.1), { solid: true, hp: 3, tint: [r(0.8, 1), r(0.8, 1), r(0.8, 1)] }); } });
  map.towers.ready();
}

/** Towers that come down. Each is two meshes, the lower floors and the upper ones, so the top can lean as it falls. */
export class Towers {
  constructor(map) { this.map = map; this.list = []; this.lid = { value: V(0, -999, 0) }; this.follow = false; this.on = {}; }
  add(T, x, z, yaw) {
    const P = this.map.props, parts = []; let y = 0;
    for (const [n, k] of T.parts) for (let i = 0; i < k; i++) { const K = P.kind(n), g = K.geo.clone(); g.scale(T.s, T.s, T.s); g.translate(0, y, 0); parts.push(g); y += K.h * T.s; }
    const K0 = P.kind(T.parts[0][0]), w = K0.w * T.s, d = K0.d * T.s, h = y, base = Math.min(...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => terrain.at(x + (a * w * Math.cos(yaw) + b * d * Math.sin(yaw)) / 2, z + (-a * w * Math.sin(yaw) + b * d * Math.cos(yaw)) / 2)));
    const all = mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g))), cut = h * 0.42, [lo, hi] = split(all, cut);
    const b = this.map.solids.put(x, z, w * 0.96, d * 0.96, h * 0.9, yaw, base, 'house'); this.map.houses.push(b);
    const hp = 1000 + h * 50, rub = [];                         // the heap it leaves, made now and kept out of sight until then
    for (let i = 0; i < Math.round((w * d) / 30) + 4; i++) { const big = i < 4 + (w * d) / 120, a = rand(0, 6.28), q = Math.sqrt(Math.random()) * Math.max(w, d) * 0.62, X = x + Math.cos(a) * q, Z = z + Math.sin(a) * q; const p = P.add(big ? 'Rubble_Big_Apocalypse' : `Rubble_Concrete_Apocalypse_${'ADF'[i % 3]}`, X, Z, rand(0, 6.28), { s: big ? rand(1.3, 2.1) : rand(1.2, 2), solid: big ? [6, 3, 6] : null, hp: 999, tint: Math.random() < 0.5 ? SOOT : GREY }); p.gone = true; p.wait = true; if (p.b) p.b.on = false; rub.push(p); }
    this.list.push({ x, z, yaw, w, d, h, y: base, cut, lo, hi, b, hp, max: hp, rub, fall: null, smoke: 0, hit: V(x, base + h / 2, z), by: null });
  }
  /** After the map is built: meshes, and the heaps out of sight. */
  ready() {
    const M = this.map, mat = M.look(false), first = mat.onBeforeCompile; this.mat = mat;
    mat.onBeforeCompile = (s) => { first(s); s.uniforms.lid = this.lid; s.fragmentShader = s.fragmentShader.replace('uniform vec3 camDir;', 'uniform vec3 camDir; uniform vec3 lid;').replace('if(cut>.5) discard;', `if(cut>.5) discard;
        { vec3 q=wPos-lid; float t=dot(q,camDir), d=length(q-camDir*t); if(t>3. && d<9.+t*.42 && vFt>3.) discard; }`); };   // walls between the camera and you are not drawn
    mat.customProgramCacheKey = () => 'wartower';
    for (const T of this.list) { T.mlo = new THREE.Mesh(T.lo, mat); T.mhi = new THREE.Mesh(T.hi, mat); for (const m of [T.mlo, T.mhi]) { m.castShadow = m.receiveShadow = true; M.scene.add(m); } this.place(T, 0, 0, 0); }
  }
  place(T, sink, lean, shake) {
    const q = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), T.yaw), j = shake ? V(rand(-shake, shake), 0, rand(-shake, shake)) : V();
    T.mlo.position.set(T.x + j.x, T.y - sink, T.z + j.z); T.mlo.quaternion.copy(q);
    const tilt = new THREE.Quaternion().setFromAxisAngle(V(Math.cos(T.dir || 0), 0, -Math.sin(T.dir || 0)), lean);         // the upper floors turn on their own foot
    T.mhi.position.set(T.x + j.x, T.y + T.cut - sink * 1.25, T.z + j.z); T.mhi.quaternion.copy(tilt).multiply(q);
  }
  /** A blast. Anything strong enough wears a tower down; when nothing is left of it, it falls. */
  blast(p, o) {
    for (const T of this.list) {
      if (T.fall) continue; const dx = p.x - T.x, dz = p.z - T.z, c = Math.cos(T.yaw), s = Math.sin(T.yaw), u = Math.abs(dx * c - dz * s) - T.w / 2, v = Math.abs(dx * s + dz * c) - T.d / 2, d = Math.hypot(Math.max(0, u), Math.max(0, v)), R = (o.r || 3) + 2.5;
      if (d > R || p.y > T.y + T.h + 3) continue; const n = (o.dmg || 100) * (1 - d / R) * (o.steel ? 1.6 : 1); T.hp -= n; T.hit.copy(p); T.by = o.by || T.by; this.on.chip?.(T, p, n);
      if (T.hp <= 0 && !this.follow) this.drop(this.list.indexOf(T));
    }
  }
  /** Comes down: now, or already down when you join (`still`). */
  drop(i, still = false) {
    const T = this.list[i]; if (!T || T.fall) return; T.fall = { t: still ? 99 : 0, hurt: still }; T.dir = Math.atan2(T.hit.x - T.x, T.hit.z - T.z) + Math.PI; this.map.props.fell.push(-1 - i);
    T.b.on = false; this.map.field.stamp(T.b); if (!still) this.on.start?.(T);
  }
  update(dt, focus) {
    if (focus) this.lid.value.copy(focus);
    for (const T of this.list) {
      if (!T.fall) { if (T.hp < T.max * 0.55) { T.smoke += dt * (T.hp < T.max * 0.3 ? 5 : 2); while (T.smoke > 1) { T.smoke--; this.on.smoke?.(T); } } continue; }
      const F = T.fall; if (F.t > 9) { if (!F.done) this.settle(T); continue; } F.t += dt; const u = clamp01(F.t / 6.5), e = u * u * (3 - 2 * u) * 0.35 + u * u * 0.65;
      this.place(T, T.h * 1.05 * e, 0.42 * Math.pow(u, 1.4), F.t < 1.4 ? 0.25 * (1.4 - F.t) : 0.05); this.on.dust?.(T, F.t, dt);
      if (!F.hurt && F.t > 1.8) { F.hurt = true; this.on.crush?.(T); }
      if (F.t > 7.5 && !F.done) this.settle(T);
    }
  }
  settle(T) {
    const F = T.fall; F.done = true; F.t = 99; T.mlo.visible = T.mhi.visible = false; const P = this.map.props;
    for (const p of T.rub) { p.gone = false; P.set(p); if (p.b) { p.b.on = true; this.map.field.stamp(p.b); } }
  }
  reset() {
    const P = this.map.props; for (const T of this.list) { T.hp = T.max; T.fall = null; T.smoke = 0; T.mlo.visible = T.mhi.visible = true; this.place(T, 0, 0, 0); T.b.on = true; this.map.field.stamp(T.b); for (const p of T.rub) { p.gone = true; P.set(p); if (p.b) { p.b.on = false; this.map.field.stamp(p.b); } } }
  }
}

/** Cuts a mesh in two at a height; each triangle goes with its middle. Both keep the `foot` height above the ground. */
function split(g, at) {
  const p = g.attributes.position, c = g.attributes.color, n = p.count / 3, out = [[], []], cols = [[], []];
  for (let t = 0; t < n; t++) { const y = (p.getY(t * 3) + p.getY(t * 3 + 1) + p.getY(t * 3 + 2)) / 3, k = y > at ? 1 : 0; for (let v = t * 3; v < t * 3 + 3; v++) { out[k].push(p.getX(v), p.getY(v) - (k ? at : 0), p.getZ(v)); cols[k].push(c.getX(v), c.getY(v), c.getZ(v)); } }
  return out.map((a, k) => { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); q.setAttribute('color', new THREE.Float32BufferAttribute(cols[k], 3)); const f = new Float32Array(a.length / 3); for (let i = 0; i < f.length; i++) f[i] = a[i * 3 + 1] + (k ? at : 0); q.setAttribute('foot', new THREE.BufferAttribute(f, 1)); q.computeVertexNormals(); return q; });
}
