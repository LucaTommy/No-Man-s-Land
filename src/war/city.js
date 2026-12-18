import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V, clamp, clamp01, lerp, smooth, rand } from '../math.js';
import { terrain } from '../ground.js';
import { HX, HZ, WATER, seeded, noise } from './land.js';

// The city of the modern war. The map file says where the streets, the river and the districts are; this fills the blocks:
// houses face the street they stand on, a district is built of its own kind of house, and the more a district was fought
// over, the more of it lies in ruins. Towers stand on their own: they take the blasts that hit them and come down.

const H2 = Math.PI / 2;
/** What each kind of district is built of, along the street. */
const ZONES = {
  tower: ['Building_Hotel', 'Building_Bank', 'Building_Block_5floor_Front', 'Building_Mall', 'Building_Block_5floor', 'Building_Cinema'],
  midtown: ['Building_Hotel', 'Building_Bank', 'Building_Cinema', 'Building_Casino', 'Building_Mall', 'Building_Block_5floor_Front', 'Building_Block_5floor', 'Building_Block_5floor_Short', 'Building_Block_5floor_Front', 'Building_Restaurant', 'Building_Burger_Joint', 'Building_Cafe', 'Building_Post'],
  block: ['Building_Block_4floor_Front', 'Building_Block_4floor_Short', 'Building_Block_5floor_Front', 'Building_Block_5floor_Short', 'Building_House_Block_Big', 'Building_House_Block', 'Building_House_Block', 'Building_House_Block_Old', 'Building_House_Block_Big', 'Building_Block_4floor_Front', 'Building_Cafe', 'Building_Restaurant', 'Building_Tattoo', 'Building_School'],
  old: ['Building_House_Block_Old', 'Building_House_Block_Old', 'Building_House_Middle', 'Building_House_Big', 'Building_House_Block', 'Building_Cafe', 'Building_Restaurant', 'Building_Tattoo', 'Building_House_Block_Old'],
  industry: ['Building_Warehouse', 'Industry_Building', 'Building_Carwash', 'Building_Warehouse', 'Industry_Building', 'Building_Policestation_Garage'],
  docks: ['Building_Warehouse', 'Industry_Building', 'Building_Warehouse'],
  rail: ['Building_Warehouse', 'Industry_Building'],
  civic: ['Building_School', 'Building_Museum', 'Building_Bank', 'Building_Post', 'Building_Block_4floor_Front', 'Building_Block_5floor_Front', 'Building_Cafe', 'Building_Restaurant'],
  station: ['Building_Mall', 'Building_Hotel', 'Building_Burger_Joint', 'Building_Cafe', 'Building_Block_5floor_Front', 'Building_Block_4floor_Front', 'Building_Casino', 'Building_Restaurant'],
  suburb: ['Building_House_Family_Large', 'Building_House_Family_Small', 'Building_House_Modern', 'Building_House_Modern_Big', 'Building_House_Middle', 'Building_House_Big', 'Building_House_Family_Small'],
  flats: ['Building_Block_5floor_Front', 'Building_Block_4floor_Front', 'Building_Block_5floor', 'Building_Block_5floor_Front', 'Building_Block_4floor_Back', 'Building_House_Block_Big', 'Building_Cafe', 'Building_Post'],
  power: ['Building_Warehouse', 'Industry_Building', 'Building_Warehouse'],
  park: [], port: [], jungle: [], beach: [], base: [],
};
/** Where nothing stands along the street: it has a builder of its own. */
const OPEN = new Set(['park', 'docks', 'rail', 'port', 'jungle', 'beach', 'base']);
/** Narrow houses, for the plots the big ones don't fit. */
const NARROW = ['Building_Block_4floor_Short', 'Building_Block_5floor_Short', 'Building_House_Block', 'Building_House_Block_Old', 'Building_Tattoo'];
/** Inside the blocks, behind the street fronts. */
const BACK = {
  tower: ['Building_Block_5floor', 'Building_Hotel', 'Building_Block_5floor_Front'], midtown: ['Building_Block_5floor', 'Building_Block_4floor_Back', 'Building_Block_5floor_Short'],
  block: ['Building_Block_4floor_Back', 'Building_House_Block_Big', 'Building_House_Block', 'Building_Block_4floor_Short'], old: ['Building_House_Block_Old', 'Building_House_Middle', 'Building_House_Block'],
  industry: ['Building_Warehouse', 'Industry_Building'], power: ['Building_Warehouse', 'Industry_Building'], civic: ['Building_Block_4floor_Back', 'Building_School'], station: ['Building_Block_4floor_Back', 'Building_Block_5floor'], suburb: ZONES.suburb,
};
/** How often a plot by the street holds a tower, and how tall the towers there run. */
const TOWERY = { flats: [0.05, 0.8], tower: [0.62, 1.1], midtown: [0.12, 0.92], block: [0.025, 0.85], civic: [0.05, 0.85], station: [0.08, 0.9] };
/** Houses that carry a water tank on the roof, as they do in old cities. */
const TANKS = new Set(['Building_Block_4floor_Front', 'Building_Block_4floor_Back', 'Building_Block_4floor_Short', 'Building_Block_5floor_Front', 'Building_Block_5floor', 'Building_Block_5floor_Short', 'Building_House_Block_Big', 'Building_House_Block', 'Building_House_Block_Old', 'Building_Hotel', 'Building_Bank']);
/** The ruin of a house that has one; the rest become a heap of rubble when they are hit hard enough. */
const RUIN = {
  Building_Block_5floor_Front: ['Building_Block_5floor_Front_Apocalypse'], Building_Block_5floor: ['Building_Block_5floor_Front_Apocalypse'], Building_Block_5floor_Short: ['Building_Block_5floor_Front_Apocalypse'],
  Building_House_Block: ['Building_House_Block_Apocalypse'], Building_House_Block_Big: ['Building_House_Block_Big_Apocalypse'], Building_House_Block_Old: ['Building_House_Block_Old_Apocalypse'],
  Building_House_Family_Large: ['Building_House_Family_Large_Apocalypse'], Building_House_Family_Small: ['Building_House_Family_Small_Apocalypse_A', 'Building_House_Family_Small_Apocalypse_B'],
  Building_House_Modern: ['Building_House_Modern_Apocalypse_A', 'Building_House_Modern_Apocalypse_B'], Building_House_Modern_Big: ['Building_House_Modern_Apocalypse_A'],
  Building_Policestation: ['Building_Policestation_Apocalypse'], Building_Restaurant: ['Building_Restaurant_Apocalypse'], Building_Cafe: ['Building_Cafe_Apocalypse'], Building_Burger_Joint: ['Building_Burger_Joint_Apocalypse'],
  Building_Carwash: ['Building_Carwash_Apocalypse'], Industry_Building: ['Industry_Building_Apocalypse', 'Industry_Factory_Hall_Apocalypse'], Building_Warehouse: ['Industry_Factory_Hall_Apocalypse', 'Industry_Factory_Old_Apocalypse'],
  Building_Block_4floor_Front: ['Building_Block_5floor_Front_Apocalypse', 'Building_House_Block_Big_Apocalypse'], Building_Block_4floor_Back: ['Building_House_Block_Big_Apocalypse'], Building_Block_4floor_Short: ['Building_House_Block_Apocalypse'],
  Building_Hotel: ['Building_Office_Tall_Apocalypse_A'], Building_Bank: ['Building_Office_Tall_Apocalypse_B'],
};
/** Towers: one piece, or floors stacked. Scaled so the tallest stays below the camera. */
const TOWERS = [
  { parts: [['Building_Office', 1]], s: 0.98 }, { parts: [['Building_Office_Rounded', 1]], s: 1.05 }, { parts: [['Building_Office_Pyramid', 1]], s: 0.9 }, { parts: [['Building_Office_Tall', 1]], s: 0.82 },
  { parts: [['Building_Skyscraper', 1]], s: 0.56 }, { parts: [['Building_Office_Balcony', 1]], s: 1 }, { parts: [['Building_Office_Big', 1]], s: 0.9 },
  { parts: [['Skyscraper_Part_Bottom', 1], ['Skyscraper_Part_Middle', 2], ['Skyscraper_Part_Top', 1]], s: 0.56 },
  { parts: [['Skyscraper_Part_Bottom', 1], ['Skyscraper_Part_Middle', 1], ['Skyscraper_Part_Top', 1]], s: 0.62 },
  { parts: [['Skyscraper2_Part_Bottom', 1], ['Skyscraper2_Part_Middle', 2], ['Skyscraper2_Part_Shrinkage', 1], ['Skyscraper2_Part_Middle_Small', 1], ['Skyscraper2_Part_Top', 1]], s: 0.64 },
  { parts: [['Skyscraper2_Part_Bottom', 1], ['Skyscraper2_Part_Middle', 3], ['Skyscraper2_Part_Shrinkage', 1], ['Skyscraper2_Part_Top', 1]], s: 0.6 },
];
const GREY = [0.62, 0.6, 0.57], SOOT = [0.38, 0.35, 0.33], LEAF = (c) => [c * 2.1, c * 1.25, c * 0.72];

export function buildCity(map, MAP) {
  const C = MAP.city, R = seeded(MAP.seeds.places), r = (a, b) => a + R() * (b - a), of = (a) => a[Math.floor(R() * a.length)], P = map.props, A = (...a) => P.add(...a);
  const PLACES = MAP.places, BASES = MAP.bases, spot = [...PLACES, ...BASES], ST = MAP.stage;
  const box = (b, x, z, m = 0) => x > b[0] - m && x < b[2] + m && z > b[1] - m && z < b[3] + m, zone = (x, z) => C.zones.find((q) => box(q.slice(1), x, z))?.[0] || 'block';
  const ruin = (x, z) => clamp01(C.calm + 0.22 * (noise(x / 55, z / 55, 31) - 0.5) + C.hits.reduce((m, [a, b, q, p]) => Math.max(m, p * smooth(1 - Math.hypot(x - a, z - b) / q)), 0));
  const inPark = (x, z, m = 0) => C.parks.some((b) => box(b, x, z, m)), staged = (x, z, m = 0) => ST && Math.hypot(x - ST.x, z - ST.z) < 13 + m;
  const flag = (x, z, k = 0.45) => spot.some((p) => Math.hypot(p.x - x, p.z - z) < p.r * k), square = (x, z, m = 0) => staged(x, z, m) || MAP.squares.some(([a, b, e]) => Math.max(Math.abs(x - a), Math.abs(z - b)) < e + m);
  const fire = (x, z, y = 1, big = 1) => map.lamps.push({ kind: 'fire', x, y: terrain.at(x, z) + y, z, color: new THREE.Color('#ff7a30'), reach: 12 * big, power: 30 * big, glow: 0.6, lean: [0, 0] });
  const tree = (n, x, z, s, o = {}) => A(n, x, z, r(0, 6.28), { s, solid: [0.6, 4, 0.6], tree: true, tag: 'tree', hp: 0.95, tint: LEAF(r(0.8, 1.1)), ...o });
  map.hedges = []; map.poles = []; map.ruins = []; map.towers = new Towers(map);

  // --- landmarks first, so the streets build round them ---------------------------------------------------------------------
  for (const l of C.landmarks) map.house(l.name, l.at[0], l.at[1], l.yaw, l.name === 'Fountain' ? { s: 1.4, solid: [7.6, 1.6, 7.6] } : {});
  for (const [x, z, yaw] of C.cranes) map.house('Crane_Docks', x, z, yaw, { s: 1, solid: [9, 30, 7], tint: [1, 0.86, 0.6] });
  if (C.pylons && map.src.Power_Line_Pole) pylons(map, C, { A, R, ruin });
  for (const [x, z] of C.chimneys) map.house(R() < 0.4 ? 'Chimney_Big_Demaged' : 'Chimney_Big', x, z, r(0, 6), { s: r(1, 1.4), solid: [3, 20, 3] });

  // --- houses along every street -------------------------------------------------------------------------------------------
  const heap = (x, z, w, d, yaw, o = {}) => {                  // what is left of a house: rubble, a wall, a fire
    const c = Math.cos(yaw), s = Math.sin(yaw), at = (u, v) => [x + u * c + v * s, z - u * s + v * c], n = Math.max(2, Math.round((w * d) / 34));
    for (let i = 0; i < n; i++) { const [X, Z] = at(r(-0.4, 0.4) * w, r(-0.4, 0.4) * d), big = R() < 0.35; A(big ? 'Rubble_Big_Apocalypse' : of(['Rubble_Concrete_Apocalypse_A', 'Rubble_Concrete_Apocalypse_D', 'Rubble_Concrete_Apocalypse_F', 'Rubble_Apocalypse_A', 'Rubble_Apocalypse_D']), X, Z, r(0, 6.28), { s: big ? r(0.7, 1.1) : r(0.9, 1.6), solid: big ? [5, 2, 5] : null, hp: 99, tint: R() < 0.4 ? SOOT : GREY }); }
    if (R() < (o.fire ?? 0.25)) fire(x + r(-2, 2), z + r(-2, 2));
  };
  const place = (n, x, z, yaw, o = {}) => {
    const K = P.kind(n), s = o.s || 1; if (square(x, z, Math.max(K.w, K.d) * s * 0.5 + 1) || inPark(x, z, Math.max(K.w, K.d) * s * 0.5) || !map.fits(x, z, K.w * s, K.d * s, yaw, o.gap ?? 1)) return null;
    const b = map.house(n, x, z, yaw, { s, tint: o.tint });
    if (b && TANKS.has(n) && !o.ruined && R() < 0.38) { const c = Math.cos(yaw), q = Math.sin(yaw), u = r(-0.3, 0.3) * K.w * s, v = r(0.05, 0.3) * K.d * s; A('Water_Tower_Medium', x + u * c + v * q, z - u * q + v * c, yaw + r(-0.3, 0.3), { s: r(0.26, 0.32), at: b.y + K.h * s - 0.2, hp: 99, tint: [0.75, 0.62, 0.5] }); }   // a water tank on the roof
    return b || true;
  };
  const lot = (x, z, nx, nz, road, Z0, R0, first) => {             // one plot by the street: a house, a ruin, a tower or nothing
    const wreck = R0 > 0.5 ? R() < R0 * 0.95 : R() < R0 * 0.3, yaw = Math.atan2(-nx, -nz), [odds, tall] = TOWERY[Z0] || [0, 1];
    if (OPEN.has(Z0) || inPark(x, z)) return 0;
    if (!wreck && R() < odds * (first ? 0.8 : 0.15)) { const T = { ...of(TOWERS) }; T.s *= tall * r(0.94, 1.04); const k = P.kind(T.parts[0][0]), w = k.w * T.s, d = k.d * T.s, off = road.w + 4.5 + d / 2, X = x + nx * off, Z = z + nz * off; if (map.fits(X, Z, w + 2, d + 2, yaw, 2) && !flag(X, Z, 0.3) && !square(X, Z, Math.max(w, d) / 2 + 2)) { map.towers.add(T, X, Z, yaw); return w + 3; } if (first) return 0; }
    if (first) return 0;
    let n = of(ZONES[Z0] || ZONES.block); const huge = n === 'Building_Mall' || n === 'Building_Hotel'; if (huge && R() < 0.5) n = of(ZONES[Z0] || ZONES.block);
    if (wreck) { const ru = RUIN[n]; if (ru && R() < 0.75) n = of(ru); else { const K = P.kind(n), off = road.w + 3.6 + K.d / 2; if (!square(x + nx * off, z + nz * off, 6) && map.fits(x + nx * off, z + nz * off, K.w, K.d, yaw, 0.8)) { heap(x + nx * off, z + nz * off, K.w, K.d, yaw, { fire: 0.35 }); return K.w + 1; } return 0; } }
    const tight = Z0 === 'block' || Z0 === 'old' || Z0 === 'midtown' || Z0 === 'tower' || Z0 === 'civic' || Z0 === 'station', tint = wreck ? [0.78, 0.74, 0.7] : Z0 === 'suburb' ? null : Z0 === 'old' || Z0 === 'block' ? [lerp(0.95, 1.12, R()), lerp(0.78, 0.98, R()), lerp(0.66, 0.9, R())] : [lerp(0.86, 1.05, R()), lerp(0.84, 1, R()), lerp(0.8, 0.98, R())];
    for (const m of [n, ...(tight && !wreck ? [of(NARROW), 'Building_House_Block'] : [])]) {      // a plot too tight for one house takes a narrower one: a city has no gaps
      const K = P.kind(m), off = road.w + 3.6 + K.d / 2 + (tight ? 0 : r(0, 0.6)), X = x + nx * off, Z = z + nz * off; if (flag(X, Z, 0.32)) return 0;
      if (place(m, X, Z, yaw, { gap: Z0 === 'suburb' ? 3 : tight ? 0.15 : 0.6, tint, ruined: wreck })) return K.w + (Z0 === 'suburb' ? r(3, 7) : tight ? r(0, 0.3) : r(0.3, 1.4));
    }
    return 0;
  };
  for (const first of [true, false]) for (const road of map.roads) for (const side of [-1, 1]) for (let i = 1, wait = r(0, 6); i < road.c.length; i++) {      // towers pick their plots first
    const [x0, z0] = road.c[i - 1], [x1, z1] = road.c[i], l = Math.hypot(x1 - x0, z1 - z0); wait -= l; if (wait > 0) continue;
    const tx = (x1 - x0) / l, tz = (z1 - z0) / l, nx = -tz * side, nz = tx * side, X = x1 + nx * (road.w + 8), Z = z1 + nz * (road.w + 8); if (Math.abs(x1) > HX - 30 || Math.abs(z1) > HZ - 30) continue;
    const w = lot(x1, z1, nx, nz, road, zone(X, Z), ruin(X, Z), first); wait = w > 0 ? w : first ? 16 : 4;
  }
  // The insides of the blocks: back houses, more towers where the towers are, yards, heaps.
  for (let gz = -HZ + 40; gz < HZ - 40; gz += 9) for (let gx = -HX + 40; gx < HX - 40; gx += 9) {
    const x = gx + r(-3, 3), z = gz + r(-3, 3), Z0 = zone(x, z); if (!BACK[Z0] || Z0 === 'power' && R() < 0.75 || inPark(x, z, 4) || map.road(x, z) < 8 || map.wetness(x, z) < 14 || flag(x, z, 1) || square(x, z, 8) || Z0 === 'suburb' && R() < 0.6) continue;
    const R0 = ruin(x, z), yaw = of([0, H2, Math.PI, -H2]) + r(-0.03, 0.03);
    if (R() < R0 * 0.85) { if (map.free(x, z, 6)) heap(x, z, r(8, 13), r(8, 13), yaw); continue; }
    if (Z0 === 'tower' && R() < 0.4) { const T = { ...of(TOWERS) }; T.s *= 1.1 * r(0.9, 1.04); const k = P.kind(T.parts[0][0]); if (map.fits(x, z, k.w * T.s + 2, k.d * T.s + 2, yaw, 2)) { map.towers.add(T, x, z, yaw); continue; } }
    const n = of(BACK[Z0]); if (!place(n, x, z, yaw, { gap: 0.5, tint: [lerp(0.8, 1, R()), lerp(0.78, 0.95, R()), lerp(0.74, 0.9, R())] }) && Z0 !== 'suburb' && Z0 !== 'industry') place(of(NARROW), x, z, yaw, { gap: 0.5, tint: [lerp(0.8, 1, R()), lerp(0.78, 0.95, R()), lerp(0.74, 0.9, R())] });
  }

  // --- the docks: containers in stacks, warehouses on the quay ------------------------------------------------------------------
  const BOX = [[1.5, 0.62, 0.45], [0.55, 0.85, 1.4], [1.35, 1.15, 0.6], [0.65, 1.05, 0.7], [1.35, 1.35, 1.3], [1.2, 0.6, 0.8]];
  for (const D of C.docks) for (let z = D[1] + 8; z < D[3] - 6; z += 2.75) for (let x = D[0] + 8; x < D[2] - 8; x += 6.3) {          // blocks of stacks with lanes between them
    if ((Math.floor((z - D[1] - 8) / 2.75) % 6) >= 4 || (Math.floor((x - D[0] - 8) / 6.3) % 5) === 4 || R() < 0.1) continue; if (!map.fits(x, z, 7, 3, H2, 0.2) || flag(x, z, 0.22)) continue;
    const fresh = map.src.Cargo_Shipping_Blue && R() < 0.75, n = fresh ? of(['Cargo_Shipping_Blue', 'Cargo_Shipping_green', 'Cargo_Shipping_orange', 'Cargo_Shipping_red', 'Cargo_Shipping_white', 'Cargo_Shipping_Blue']) : of(['Cargo_Apocalypse_B', 'Cargo_Apocalypse_C', 'Cargo_Apocalypse_D', 'Cargo_Apocalypse_E']), K = P.kind(n), R0 = ruin(x, z), tall = 1 + Math.floor(R() * (R0 > 0.5 ? 2 : 3.6)), y0 = terrain.at(x, z);
    for (let k = 0; k < tall; k++) { const off = R0 > 0.5 && k === tall - 1 && R() < 0.4; A(n, x + (off ? r(-1, 1) : 0), z, H2 + (off ? r(-0.4, 0.4) : r(-0.015, 0.015)), { at: y0, y: k * K.h, solid: k ? null : [K.w, K.h * tall, K.d], hp: 6, tint: R0 > 0.6 && R() < 0.3 ? SOOT : fresh ? [0.85, 0.85, 0.85] : BOX[(Math.floor(x * 7 + z * 13 + k * 5) & 0x7fffffff) % BOX.length] }); }
  }
  // --- the rail yards: trains on their tracks, some thrown off them --------------------------------------------------------------
  for (const D of C.yards) {
    for (let z = D[1] + 12; z < D[3] - 10; z += 9) for (let x = D[0] + 10 + r(0, 20); x < D[2] - 16; ) {
      const n = R() < 0.12 ? 'Freight_Train' : of(['Train_Wagon_Cargo', 'Train_Wagon_Oil', 'Train_Wagon_Hopper', 'Train_Wagon_Oil']), K = P.kind(n), R0 = ruin(x, z);
      if (R() < 0.25) { x += r(10, 30); continue; } if (!map.fits(x, z, K.d, K.w, H2, 0.3) || flag(x, z, 0.25)) { x += 8; continue; }
      const off = R0 > 0.5 && R() < 0.4; A(n, x, z + (off ? r(-2, 2) : 0), H2 + (off ? r(-0.5, 0.5) : 0), { solid: [K.w, K.h, K.d], hp: 20, tint: off ? [0.45, 0.4, 0.37] : [r(0.7, 1), r(0.7, 0.95), r(0.7, 0.9)] }); if (off && R() < 0.3) fire(x, z, 1.5);
      x += K.d + r(0.6, 1.2);
    }
    const x = (D[0] + D[2]) / 2, z = (D[1] + D[3]) / 2; if (map.fits(x, z, 34, 48, 0.4, 0.5)) A('Train_Speed_Derailment_Apocalypse', x, z, 0.4, { solid: [20, 4, 40], hp: 99, tint: [0.6, 0.56, 0.52] });
  }

  // --- the parks: trees, lawns, benches; where the shells fell, burnt stumps ----------------------------------------------------
  for (const [x0, z0, x1, z1] of C.parks) {
    for (let z = z0 + 5; z < z1 - 4; z += 7) for (let x = x0 + 5; x < x1 - 4; x += 7) {
      const X = x + r(-2.5, 2.5), Z = z + r(-2.5, 2.5), R0 = ruin(X, Z); if (map.road(X, Z) < 3 || !map.free(X, Z, 1.6)) continue;
      const k = R(), lawn = noise(X / 40, Z / 40, 55) > 0.62;                   // open lawns between the groves
      if (k < (lawn ? 0.08 : 0.7)) { if (R() < R0 * 0.4) A(of(['Tree_Torn_A', 'Tree_Torn_B', 'Tree_Dead']), X, Z, r(0, 6.28), { s: r(0.8, 1.1), solid: [0.6, 4, 0.6], tree: true, tag: 'tree', hp: 0.95, tint: [0.5, 0.45, 0.4] }); else tree(of(['Tree_Lime', 'Tree_Maple', 'Tree_Oak', 'Tree_Oak']), X, Z, r(0.8, 1.2)); }
      else if (k < 0.66) A('Bench_Outside_Modern', X, Z, r(0, 6.28), { solid: true, hp: 0.6 });
      else if (k < 0.8 && !lawn) A(of(['Bush_Medium', 'Bush_Big']), X, Z, r(0, 6.28), { s: r(0.8, 1.3), hp: 0.4, tint: [1.9, 0.98, 0.6] });
    }
    for (let i = 0; i < 4; i++) { const x = r(x0 + 4, x1 - 4), z = of([z0 + 3.5, z1 - 3.5]); if (map.free(x, z, 1.8)) A('Hot_Dog_Stand', x, z, r(0, 6.28), { solid: true, hp: 1 }); }
  }
  { const [x0, z0, x1, z1] = C.parks[0], x = lerp(x0, x1, 0.62), z = lerp(z0, z1, 0.4); A('Helicopter_Broken_Apocalypse', x, z, 0.7, { solid: [5, 2.2, 6], hp: 99, tint: [0.45, 0.43, 0.4] }); fire(x, z, 1.4, 1.15); }
  // Squares: hot dog stands and benches round the edge.
  for (const [a, b, e] of C.plazas) for (let i = 0; i < 5; i++) { const x = a + r(-e, e) * 0.85, z = b + of([-1, 1]) * e * 0.85; if (!staged(x, z) && map.free(x, z, 2)) A(of(['Hot_Dog_Stand', 'Bench_Modern', 'Bench_Modern', 'Trash_Can']), x, z, r(0, 6.28), { solid: true, hp: 0.8 }); }

  // --- the street: lamps, lights, stops, wrecks, barricades, rubble -----------------------------------------------------------
  const cross = [], big = map.roads.filter((q) => q.paved && q.w >= 3); for (let a = 0; a < big.length; a++) for (let b = a + 1; b < big.length; b++) { const P1 = big[a].c, P2 = big[b].c; for (let i = 1; i < P1.length; i += 1) for (let j = 1; j < P2.length; j++) { const [ax, az] = P1[i - 1], [bx, bz] = P1[i], [cx, cz] = P2[j - 1], [dx, dz] = P2[j], q = (bx - ax) * (dz - cz) - (bz - az) * (dx - cx); if (Math.abs(q) < 1e-6) continue; const t = ((cx - ax) * (dz - cz) - (cz - az) * (dx - cx)) / q, u = ((cx - ax) * (bz - az) - (cz - az) * (bx - ax)) / q; if (t >= 0 && t <= 1 && u >= 0 && u <= 1) cross.push({ x: ax + (bx - ax) * t, z: az + (bz - az) * t, w: Math.max(big[a].w, big[b].w), yaw: Math.atan2(-(bz - az), bx - ax) }); } }
  for (const c of cross) { const R0 = ruin(c.x, c.z); for (const k of [-1, 1]) { const X = c.x + k * (c.w + 2.2), Z = c.z + k * (c.w + 2.2); if (R() < 0.7 && map.road(X, Z) > 0.4 && map.free(X, Z, 0.8)) A(R0 > 0.55 ? of(['Traffic_Lights_Apocalypse_A', 'Traffic_Lights_Broken']) : 'Traffic_Lights', X, Z, c.yaw + (k > 0 ? Math.PI : 0) + H2, { solid: [0.4, 6, 0.4], tag: 'pole', tree: true, hp: 1.2, tint: [0.5, 0.5, 0.5] }); } }
  for (const road of map.roads) if (road.paved) for (const side of [-1, 1]) for (let i = 1, gone = r(0, 20), stop = r(80, 200), leaf = r(0, 10); i < road.c.length; i++) {
    const [x0, z0] = road.c[i - 1], [x1, z1] = road.c[i], l = Math.hypot(x1 - x0, z1 - z0), tx = (x1 - x0) / l, tz = (z1 - z0) / l, nx = -tz * side, nz = tx * side, yaw = Math.atan2(tx, tz); gone += l; stop -= l; leaf += l; if (Math.abs(x1) > HX - 12 || Math.abs(z1) > HZ - 12 || map.wetness(x1, z1) < 6) continue;
    const R0 = ruin(x1, z1), curb = (k) => [x1 + nx * (road.w + k), z1 + nz * (road.w + k)];
    if (gone > 26) { gone = r(0, 4); const [X, Z] = curb(1.1); if (map.free(X, Z, 0.7) && map.road(X, Z) > 0.3) { if (R0 > 0.6 && R() < 0.4) A('Lamp_City_Apocalypse_B', X + nx * 1.5, Z + nz * 1.5, yaw + r(-0.4, 0.4), { hp: 99, tint: [0.45, 0.45, 0.45] }); else A(R0 > 0.5 ? of(['Lamp_City_Apocalypse_A', 'Lamp_City_Apocalypse_C', 'Lamp_City']) : 'Lamp_City', X, Z, yaw + H2 * side, { solid: [0.35, 6, 0.35], tag: 'pole', tree: true, hp: 1, tint: [0.55, 0.55, 0.55] }); } }
    if (stop < 0 && R0 < 0.5) { stop = r(120, 260); const [X, Z] = curb(1.8); if (map.free(X, Z, 3)) { A('Bus_Stop', X, Z, yaw + (side > 0 ? -H2 : H2), { solid: true, hp: 1, tint: [0.7, 0.7, 0.7] }); const [U, W] = curb(-2.2); if (R() < 0.35 && map.free(U, W, 4)) A('Bus_Passenger', U, W, yaw + (R() < 0.5 ? Math.PI : 0), { solid: [2.7, 3, 10.5], hp: 99 }); } }
    if (leaf > 9) { leaf = r(0, 3); const Z0 = zone(...curb(6)); if (!['industry', 'power', 'port', 'docks', 'rail', 'base', 'jungle'].includes(Z0) && R() < (Z0 === 'midtown' || Z0 === 'tower' ? 0.55 : 0.85)) { const [X, Z] = curb(1.6); if (map.free(X, Z, 1.4) && map.road(X, Z) > 0.5) { if (R0 > 0.75) A(of(['Tree_Torn_A', 'Tree_Dead']), X, Z, r(0, 6.28), { s: r(0.6, 0.8), solid: [0.5, 4, 0.5], tree: true, tag: 'tree', hp: 0.95, tint: [0.5, 0.45, 0.4] }); else tree(of(['Tree_Lime', 'Tree_Maple']), X, Z, r(0.62, 0.8)); } } }   // trees along the pavement where people live
    const k = R(); if (k < 0.02 && R0 < 0.6) { const [X, Z] = curb(1.4); if (map.free(X, Z, 0.6)) A(of(['Fire_Hydrant', 'Trash_Can', 'Bench_Modern']), X, Z, yaw, { solid: true, hp: 0.6 }); }
    if (R() < R0 * 0.05) { const [X, Z] = curb(r(-road.w, 3)); if (map.free(X, Z, 1.6)) A(of(['Rubble_Concrete_Apocalypse_B', 'Rubble_Concrete_Apocalypse_C', 'Rubble_Concrete_Apocalypse_E', 'Rubble_Apocalypse_B']), X, Z, r(0, 6.28), { s: r(0.6, 1.2), hp: 99, tint: GREY }); }
  }
  // Cars parked nose to tail along the kerb, as every city street has them; burnt out where the war passed, left in the lanes where people ran.
  const PARKED = ['Car_City_019', 'Car_City_024', 'Car_City_029', 'Car_City_040', 'Car_Taxi', 'Car_Taxi', 'Car_Taxi', 'Car_Truck_Cargo', 'Car_Pickup_Modern', 'Car_Van_Long', 'Car_Police', 'Car_City_024'].filter((n) => map.src[n]), BURNT = ['Car_Destroyed_Apocalypse', 'Car_Destroyed_Apocalypse_B', 'Car_Broken_Apocalypse'];
  const car = (X, Z, yaw, R0) => { const burnt = R() < R0 * 1.1, n = burnt ? of(BURNT) : of(PARKED); const K = P.kind(n); A(n, X, Z, yaw + (burnt ? r(-0.3, 0.3) : r(-0.03, 0.03)), { solid: n === 'Car_Truck_Cargo' ? [2.8, 3, 8] : /Van|Pickup/.test(n) ? [K.w * 0.9, K.h * 0.85, K.d * 0.92] : [2, 1.4, 4.6], hp: burnt ? 8 : 1.2, tint: burnt ? [0.5, 0.45, 0.42] : null, car: true, burnt }); };
  for (const road of map.roads) { if (road.w > 6 || !road.paved || road.w < 3) continue; for (const side of [-1, 1]) for (let i = 1, s = r(0, 6); i < road.c.length; i++) {
    const [x0, z0] = road.c[i - 1], [x1, z1] = road.c[i], l = Math.hypot(x1 - x0, z1 - z0), tx = (x1 - x0) / l, tz = (z1 - z0) / l, nx = -tz * side, nz = tx * side, yaw = Math.atan2(-tx, -tz) + (side > 0 ? 0 : Math.PI);
    for (; s < l; s += r(6.5, 16)) {
      const px = x0 + tx * s, pz = z0 + tz * s, X = px + nx * (road.w - 1.3), Z = pz + nz * (road.w - 1.3), Z0 = zone(px + nx * 12, pz + nz * 12), R0 = ruin(X, Z), jam = C.front.some(([cx, cz, rx, rz]) => Math.abs(px - cx) < rx && Math.abs(pz - cz) < rz);
      if (Math.abs(X) > HX - 14 || Math.abs(Z) > HZ - 14 || map.wetness(X, Z) < 6 || flag(X, Z, 0.3) || square(X, Z, 2) || Z0 === 'park' && R() < 0.7) continue;
      if (R() < (Z0 === 'suburb' || Z0 === 'industry' || Z0 === 'docks' || Z0 === 'rail' ? 0.06 : 0.2) && map.free(X, Z, 1.6)) car(X, Z, yaw, R0);
      if (jam && R() < 0.12) { const U = px + nx * road.w * 0.3, W = pz + nz * road.w * 0.3; if (map.free(U, W, 2)) car(U, W, yaw + r(-0.5, 0.5), Math.max(R0, 0.4)); }
    }
    s -= l;
  } }
  // Big wrecks in the streets of the front: buses across the road, a tanker, trucks.
  for (const [cx, cz, rx, rz] of C.front) for (let i = 0; i < 26; i++) { const x = cx + r(-rx, rx), z = cz + r(-rz, rz); if (map.road(x, z) > -1 || !map.free(x, z, 6) || flag(x, z, 0.3)) continue; const n = of(['Bus_Passenger_Destroyed_Apocalypse', 'Bus_Passenger_Apocalypse', 'Bus_School_Apocalypse', 'Car_Truck_Tanker_Destroyed_Apocalypse', 'Military_Truck_Apocalypse', 'Car_Destroyed_Apocalypse', 'Car_Taxi', 'Firetruck']), K = P.kind(n); A(n, x, z, r(0, 6.28), { push: true, mass: 3, solid: [K.w * 0.9, K.h * 0.85, K.d * 0.9], hp: 10, tint: n.includes('Destroyed') || n === 'Car_Taxi' ? [0.42, 0.38, 0.35] : [0.8, 0.76, 0.72] }); if (R() < 0.3) map.lamps.push({ kind: 'fire', x, y: terrain.at(x, z) + 1.6, z, color: new THREE.Color('#ff7a30'), reach: 12, power: 30, glow: 0.6, lean: [0, 0] }); }
  // Barricades where each flag is held: concrete blocks, sandbags and hedgehogs across the streets.
  for (const p of PLACES) for (let i = 0; i < 46; i++) { const a = r(0, 6.28), d = r(p.r * 0.35, p.r * 0.95), x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; if (staged(x, z) || !map.free(x, z, 1.4) || map.wetness(x, z) < 3) continue; const n = of(['Barrier_Concrete', 'Barrier_Concrete', 'Barrier_Concrete_Demaged', 'Sandbags_Straight', 'Sandbags_Straight', 'Barricade_Tank', 'Barrier_Traffic', 'Traffic_Cone']); A(n, x, z, -a + H2 + r(-0.2, 0.2), { solid: n === 'Traffic_Cone' ? null : true, hp: n.startsWith('Barrier_Concrete') ? 3 : 1.4, tint: n.startsWith('Barrier') ? [0.85, 0.84, 0.8] : null, push: n.startsWith('Barrier'), mass: 1.6 }); }
  // The headquarters: a staging ground of containers, barriers and tents.
  BASES.forEach((b, i) => { const s = i ? -1 : 1; for (const [dx, dz, yaw, n] of [[-14, -16, 0.1, 'Military_Tent'], [-6, -19, 0, 'Military_Tent'], [-18, 14, H2, 'Military_Tent'], [-24, -4, 0.5, 'Tent_War']]) { const K = P.kind(n); if (map.fits(b.x + dx * s, b.z + dz, K.w, K.d, yaw * s, 0.6)) A(n, b.x + dx * s, b.z + dz, yaw * s, { solid: true, hp: 2 }); } for (let k = 0; k < 30; k++) { const x = b.x + r(-32, 32), z = b.z + r(-30, 30); if (map.free(x, z, 2) && map.road(x, z) > 1.5) A(of(['Cargo_Apocalypse_B', 'Cargo_Apocalypse_C', 'Barrier_Concrete', 'Barrier_Concrete', 'Sandbags_Straight', 'Crate_Army_A', 'Crate_Supply']), x, z, of([0, H2]) + r(-0.1, 0.1), { solid: true, hp: 3, tint: [r(0.8, 1), r(0.8, 1), r(0.8, 1)], push: true, mass: 1.8 }); } });
  coastal(map, MAP, { A, R, r, of, flag, fire, staged, square, ruin, zone, H2 });
  map.towers.ready();
}

/** The power line across the north, before the houses take the ground. Some pylons are down. */
function pylons(map, C, { A, R, ruin }) {
  const land = (x, z) => map.wetness(x, z);
  if (C.pylons) { let last = null, carry = 0; const L = C.pylons; for (let i = 1; i < L.length; i++) {
    const [x0, z0] = L[i - 1], [x1, z1] = L[i], l = Math.hypot(x1 - x0, z1 - z0), tx = (x1 - x0) / l, tz = (z1 - z0) / l; for (let u = carry; u < l; u += 64) {
      const x = x0 + tx * u, z = z0 + tz * u, yaw = Math.atan2(tx, tz); carry = u + 64 - l; if (land(x, z) < 4 || map.road(x, z) < 6 || !map.fits(x, z, 4, 4, yaw, 0.5)) { u -= 52; carry = u + 64 - l; continue; }      // no room: a little further on
      if (ruin(x, z) > 0.6 && R() < 0.5) { A('Power_Line_Pole_Apocalypse_A', x, z, yaw, { solid: [3, 12, 3], hp: 99, tint: [0.6, 0.58, 0.55] }); last = null; continue; }
      const p = A('Power_Line_Pole', x, z, yaw, { solid: [3, 14, 3], tag: 'pole', tree: true, hp: 6, tint: [0.7, 0.7, 0.72] }); p.top = 13.4; p.arm = 5.6; p.to = last; last = p; map.poles.push(p);
    } } }
}

/** The coast and what the city kept of the country: the lagoon village, the jungle, the beach, the islands, the marsh, the power line,
 * the power plant, the checkpoints, the green courtyards and the walls round the headquarters. Only where the map file asks for them. */
function coastal(map, MAP, { A, R, r, of, flag, fire, staged, square, ruin, zone, H2 }) {
  const C = MAP.city, P = map.props, has = (n) => !!map.src[n], land = (x, z) => map.wetness(x, z), y0 = (x, z) => terrain.at(x, z), BASES = MAP.bases;
  const palm = (x, z, s = 1) => A(of(['Palm', 'Palm_Angle', 'Palm_Big', 'Palm_High', 'Palm_Round', 'Palm_Big', 'Palm']), x, z, r(0, 6.28), { s: s * r(0.8, 1.15), solid: [0.5, 5, 0.5], tree: true, tag: 'tree', hp: 0.95 });
  const bush = (x, z) => A(of(['Palm_Bush_Big', 'Palm_Small', 'Bush_Medium', 'Bush_Big', 'Bush_Small', 'Palm_Bush_Big']), x, z, r(0, 6.28), { s: r(0.8, 1.4), hp: 0.4 });
  if (!has('Palm')) return;
  // --- landmarks of the coast -------------------------------------------------------------------------------------------------
  for (const [x, z, s] of C.cooling || []) map.house(R() < 0.35 ? 'Cooling_Tower_Apocalypse_A' : 'Cooling_Tower', x, z, r(0, 6), { s, solid: [21 * s, 34 * s, 21 * s] });
  for (const [x, z, yaw] of C.mobile || []) map.house('Crane_Mobile_Stationary', x, z, yaw, { s: 0.8, solid: [4.5, 30, 9], tint: [1, 0.9, 0.65] });
  // --- the lagoon village: huts on stilts over the mud water, plank walks between them, boats ---------------------------------------
  if (C.village) {
    const [vx, vz] = C.village, huts = [];
    for (let i = 0, k = 0; i < 160 && huts.length < 16; i++) {
      const a = r(0, 6.28), d = r(8, 78), x = vx + Math.cos(a) * d, z = vz + Math.sin(a) * d * 0.75, w = land(x, z); if (w > 6 || w < -40 || huts.some((h) => Math.hypot(h.x - x, h.z - z) < 13) || !map.free(x, z, 4)) continue;
      const n = of(['Pirate_Hut_Platform', 'Pirate_Hut_Platform_Small', 'Pirate_Hut_Platform_Wood', 'Pirate_Hut_Round']), K = P.kind(n); huts.push(A(n, x, z, r(0, 6.28), { at: Math.min(y0(x, z), WATER + 0.2), solid: [K.w * 0.8, K.h, K.d * 0.8], hp: 2.5, tint: [r(0.85, 1), r(0.8, 0.95), r(0.75, 0.9)] })); k++;
    }
    for (let i = 1; i < huts.length; i++) { const a = huts[i], b = huts.reduce((m, h, j) => (j < i && Math.hypot(h.x - a.x, h.z - a.z) < Math.hypot(m.x - a.x, m.z - a.z) ? h : m), huts[0]), l = Math.hypot(b.x - a.x, b.z - a.z); if (l > 34) continue;      // plank walks to the nearest hut
      const yaw = Math.atan2(b.x - a.x, b.z - a.z); for (let u = 4; u < l - 4; u += 7.6) A('Dock_Wood', a.x + ((b.x - a.x) * u) / l, a.z + ((b.z - a.z) * u) / l, yaw, { at: WATER - 0.35, hp: 1.5, tint: [0.8, 0.72, 0.62] }); }
    for (let i = 0; i < 5; i++) { const a = r(0, 6.28), d = r(30, 90), x = vx + Math.cos(a) * d, z = vz + Math.sin(a) * d * 0.7; if (land(x, z) < -6 && map.free(x, z, 6)) A(of(['Boat_Fishing_Apocalypse', 'Boat_Speed', 'Boat_Fishing']), x, z, r(0, 6.28), { s: 0.55, at: WATER - 0.45, solid: [3, 3, 9], hp: 4 }); }
    for (let i = 0; i < 40; i++) { const a = r(0, 6.28), d = r(40, 130), x = vx + Math.cos(a) * d, z = vz + Math.sin(a) * d * 0.8, w = land(x, z); if (w > 3 && w < 26 && map.road(x, z) > 4 && map.free(x, z, 5) && !flag(x, z, 0.2)) { A('Hut_Tribal_Tier2', x, z, r(0, 6.28), { s: r(0.8, 1), solid: true, hp: 2.5 }); i += 3; } }
  }
  // --- palms, scrub and rock wherever the map is green ---------------------------------------------------------------------------
  const isle = (x, z) => (MAP.islands || []).some((I) => { let c = false; for (let i = 0, j = I.length - 1; i < I.length; j = i++) { const [ax, az] = I[i], [bx, bz] = I[j]; if (az > z !== bz > z && x < ax + ((bx - ax) * (z - az)) / (bz - az)) c = !c; } return c; });
  const green = (x, z) => (C.green || []).some((b) => x > b[0] && x < b[2] && z > b[1] && z < b[3]);
  for (let gz = -HZ + 10; gz < HZ - 6; gz += 6) for (let gx = -HX + 10; gx < HX - 6; gx += 6) {
    const x = gx + r(-2.5, 2.5), z = gz + r(-2.5, 2.5), w = land(x, z); if (!green(x, z) && !isle(x, z) || BASES.some((b) => Math.hypot(b.x - x, b.z - z) < 72)) continue;
    if (w < 1.5 || map.road(x, z) < 3 || flag(x, z, 0.25) || staged(x, z, 4) || !map.free(x, z, 1.8)) continue; const h = y0(x, z), thick = noise(x / 50, z / 50, 61), k = R();
    if (h > 9 && k < 0.18) A(of(['Rock_Terrasse', 'Rock_Large', 'Rock_Pillar', 'Rock_Large']), x, z, r(0, 6.28), { s: r(1.2, 2.4), solid: true, hp: 99, tint: [0.75, 0.72, 0.68] });
    else if (k < 0.2 + thick * 0.45) palm(x, z, w < 14 ? 0.9 : 1); else if (k < 0.32 + thick * 0.5) bush(x, z); else if (k < 0.34 && w < 10) A('Rocks_Small', x, z, r(0, 6.28), { s: r(1, 2) });
  }
  // --- the beach: cabins, a stack of planks, boats pulled up at the water ------------------------------------------------------------
  for (const b of (C.zones || []).filter((q) => q[0] === 'beach')) for (let i = 0; i < 30; i++) { const x = r(b[1], b[3]), z = r(b[2], b[4]), w = land(x, z); if (w > 2 && w < 18 && map.free(x, z, 3) && map.road(x, z) > 3) A(of(['Cabin_Beach', 'Planks_Stack', 'Cabin_Beach', 'Bench_Outside_Modern']), x, z, r(0, 6.28), { solid: true, hp: 1 }); else if (w < -3 && w > -16 && map.free(x, z, 5) && R() < 0.4) A(of(['Boat_Speed', 'Boat_Fishing_Apocalypse']), x, z, r(0, 6.28), { s: of([1, 0.5]), at: WATER - 0.4, solid: [2.6, 2.5, 8], hp: 4 }); }
  // --- the marsh: reeds in the shallows -----------------------------------------------------------------------------------------
  for (const [a, b, q] of C.marsh || []) for (let i = 0; i < q * 3; i++) { const d = Math.sqrt(R()) * q, t = r(0, 6.28), x = a + Math.cos(t) * d, z = b + Math.sin(t) * d, h = y0(x, z); if (h > WATER - 0.5 && h < WATER + 0.6 && map.road(x, z) > 3) A(of(['Grass_Sea', 'Grass_Sea_Long']), x, z, r(0, 6.28), { s: r(1.2, 2.2), hp: 0.2, tint: [0.9, 1, 0.75] }); }
  // --- checkpoints across the avenues: wire, concrete in a chicane, hedgehogs, a police car, a watchtower ------------------------------
  for (const [cx, cz, yaw] of C.checkpoints || []) {
    const fx = Math.sin(yaw), fz = Math.cos(yaw), sx = Math.cos(yaw), sz = -Math.sin(yaw), at = (u, v) => [cx + sx * u + fx * v, cz + sz * u + fz * v];
    for (const u of [-14.5, -10.3, -6.1, 6.1, 10.3, 14.5]) { const [x, z] = at(u, 0); if (map.free(x, z, 1.2)) A(R() < 0.25 && has('Fence_Steel_Broken') ? 'Fence_Steel_Broken' : 'Fence_Wire', x, z, yaw, { solid: [4, 2.6, 0.4], hp: 1.2, tint: [0.7, 0.7, 0.7] }); }
    for (const [u, v] of [[-3.2, -7], [3.2, -13], [-3.2, -19], [3.2, 7], [-3.2, 13]]) { const [x, z] = at(u, v); if (map.free(x, z, 1.2)) A(of(['Barrier_Concrete', 'Barrier_Concrete_Glass', 'Barrier_Concrete']), x, z, yaw + r(-0.1, 0.1), { solid: true, hp: 3, tint: of([[0.85, 0.84, 0.8], [0.95, 0.75, 0.3], [0.7, 0.3, 0.25], [0.85, 0.84, 0.8]]) }); }
    for (let i = 0; i < 6; i++) { const [x, z] = at(r(-16, 16), r(-24, 24)); if (map.free(x, z, 1.4) && Math.abs(x - cx) + Math.abs(z - cz) > 5) A(of(['Barricade_Tank', 'Barrier_Concrete_Tank', 'Sandbags_Straight']), x, z, r(0, 6.28), { solid: true, hp: 3 }); }
    for (const [n, u, v, t] of [['Car_Police', 9, -9, 0.4], ['Car_Police_Broken_Apocalypse', -10, 10, 2.6], ['Military_Truck', 11, 14, 0.1]]) { const [x, z] = at(u, v); if (has(n) && map.free(x, z, 3)) { const K = P.kind(n); A(n, x, z, yaw + t, { solid: [K.w * 0.9, K.h * 0.85, K.d * 0.92], hp: n.includes('Broken') ? 8 : 1.2, car: true, burnt: n.includes('Broken') }); } }
    const [tx, tz] = at(19, 4); if (map.fits(tx, tz, 7, 8, yaw, 0.3)) map.house('Military_Tower', tx, tz, yaw, { s: 0.9 });
  }
  // --- the courtyards of the flats: lawn, trees, benches, a few cars ----------------------------------------------------------------
  for (const b of C.courts || []) for (let z = b[1] + 4; z < b[3] - 4; z += 6) for (let x = b[0] + 4; x < b[2] - 4; x += 6) {
    const X = x + r(-2, 2), Z = z + r(-2, 2); if (zone(X, Z) !== 'flats' || map.road(X, Z) < 9 || land(X, Z) < 4 || flag(X, Z, 0.3) || !map.free(X, Z, 3.5)) continue; const k = R(), R0 = ruin(X, Z);
    if (k < 0.45) { if (R() < R0 * 0.5) A(of(['Tree_Torn_A', 'Tree_Dead']), X, Z, r(0, 6.28), { s: r(0.8, 1), solid: [0.6, 4, 0.6], tree: true, tag: 'tree', hp: 0.95, tint: [0.5, 0.45, 0.4] }); else A(of(['Tree_Lime', 'Tree_Maple', 'Tree_Oak']), X, Z, r(0, 6.28), { s: r(0.8, 1.1), solid: [0.6, 4, 0.6], tree: true, tag: 'tree', hp: 0.95, tint: [r(1.7, 2.2), r(1.1, 1.35), r(0.6, 0.8)] }); }
    else if (k < 0.5) A(of(['Bench_Outside_Modern', 'Bench_Modern']), X, Z, r(0, 6.28), { solid: true, hp: 0.6 }); else if (k < 0.68) A(of(['Bush_Medium', 'Bush_Big']), X, Z, r(0, 6.28), { s: r(0.8, 1.2), hp: 0.4, tint: [1.9, 0.98, 0.6] });
  }
  // --- the headquarters behind walls: towers at the corners, gaps where the roads go out, barracks and bunkers inside ----------------
  if (has('Military_Wall')) for (const [bi, B] of BASES.entries()) {
    const hw = 58, hd = 52, s = bi ? -1 : 1, K = P.kind('Military_Wall');
    for (const [x0, z0, x1, z1] of [[-hw, -hd, hw, -hd], [hw, -hd, hw, hd], [hw, hd, -hw, hd], [-hw, hd, -hw, -hd]]) { const l = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(x1 - x0, z1 - z0) + H2; for (let u = K.w / 2; u < l; u += K.w) { const x = B.x + x0 + ((x1 - x0) * u) / l, z = B.z + z0 + ((z1 - z0) * u) / l; if (map.road(x, z) < 9 || land(x, z) < 2 || Math.abs(x) > HX - 8 || Math.abs(z) > HZ - 8 || !map.free(x, z, 1)) continue; A(R() < 0.12 ? 'Military_Gate' : 'Military_Wall', x, z, yaw, { solid: true, hp: 9, tint: [0.85, 0.83, 0.78] }); } }
    for (const [a, b] of [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]]) { const x = B.x + a + Math.sign(a) * 2, z = B.z + b + Math.sign(b) * 2; if (Math.abs(x) < HX - 12 && land(x, z) > 4 && map.fits(x, z, 7, 8, 0, 0.3)) map.house('Military_Tower', x, z, a * b > 0 ? 0 : H2, { s: 0.9 }); }
    for (const [dx, dz, yaw, n] of [[30, -36, 0, 'Military_Barracks'], [30, 36, 0, 'Military_Barracks'], [-36, -30, H2, 'Bunker_Medium'], [-36, 30, H2, 'Bunker_Medium']]) { const x = B.x + dx * s, z = B.z + dz, K2 = P.kind(n); if (has(n) && map.fits(x, z, K2.w, K2.d, yaw, 0.6) && map.road(x, z) > 6) map.house(n, x, z, yaw); }
  }
}

/** Towers that come down. Each is two meshes, the lower floors and the upper ones, so the top can lean as it falls. */
export class Towers {
  constructor(map) { this.map = map; this.list = []; this.follow = false; this.on = {}; }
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
    const M = this.map, mat = M.look(false); this.mat = mat;          // the houses' own look: walls between you and the camera open up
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
