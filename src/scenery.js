import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V } from './math.js';
import { grassLook } from './look.js';

const H = Math.PI / 2;
/** The camp in the south-east corner is kept clear, including its view of the depot. */
const inCamp = (x, z, far = 17) => { const a = x - 42, b = z - 42, r = (a - b) * Math.SQRT1_2, f = -(a + b) * Math.SQRT1_2; return Math.abs(r) < 12 && f > -14 && f < far; };
/** Same scenery every time you play: a small seeded random. */
const seeded = (s) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };

/** Lamps, fires and the land beyond the wall. Called while the arena is still collecting pieces. */
export function dress(arena) {
  const R = seeded(7), r = (a, b) => a + R() * (b - a), put = (n, x, z, yaw = 0, size = null, y = 0, solid = false) => arena.put(n, x, z, yaw, size, y, solid), E = 24;
  const scaled = (n, k) => { const b = new THREE.Box3().setFromObject(arena.src[n]).getSize(V()); return [b.x * k, b.y * k, b.z * k]; };
  arena.lamps = [];

  // --- street lamps: the post stands outside the wall, the arm reaches in -----------------------------------
  const arm = (() => { let post = 0, n = 0; arena.src.Lamp_Road.updateWorldMatrix(true, true); arena.src.Lamp_Road.traverse((o) => { if (!o.isMesh) return; const p = o.geometry.attributes.position, v = V(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); if (v.y < 1) { post += v.x; n++; } } }); return post / n; })(), K = 0.64;
  const road = (x, z, ix, iz, bad) => {
    const yaw = Math.atan2(-iz, ix) + (arm > 0 ? Math.PI : 0), reach = Math.abs(arm) * 2 * K, cx = x + ix * Math.abs(arm) * K, cz = z + iz * Math.abs(arm) * K; put('Lamp_Road', cx, cz, yaw, scaled('Lamp_Road', K));
    arena.lamps.push({ kind: 'lamp', x: x + ix * reach * 0.9, y: 9.46 * K - 0.42, z: z + iz * reach * 0.9, lean: [ix * 1.9, iz * 1.9], color: new THREE.Color('#ffc07a'), power: 88, reach: 18, glow: 0.1, bad });
  };
  road(-14.4, -E - 1.1, 0, 1); road(9.6, -E - 1.1, 0, 1, true); road(-E - 1.1, -12.6, 1, 0); road(-E - 1.1, 11.8, 1, 0, true); road(-12.4, E + 1.1, 0, -1); road(11.6, E + 1.1, 0, -1); road(E + 1.1, -13.4, -1, 0); road(E + 1.1, 11.4, -1, 0);
  for (const [x, z, lx, lz] of [[8.15, -6.2, -0.4, -1], [-8.3, 6.3, -1, 0.6], [10.4, 9.7, 0.4, -0.5], [-9.9, -11.4, 0.8, 1]]) {           // yard lamps
    put('Lamp_City', x, z, 0, scaled('Lamp_City', 0.66)); arena.solids.add(x, z, 0.34, 0.34, 3, 0); arena.lamps.push({ kind: 'lamp', x: x + lx * 0.3, y: 3.62, z: z + lz * 0.3, lean: [lx * 0.9, lz * 0.9], color: new THREE.Color('#ffd3a0'), power: 78, reach: 13, glow: 0.085, globe: [x, 4.14, z] });
  }

  // --- fires and lanterns -------------------------------------------------------------------------------------
  for (const [x, z] of [[-16.1, 11.7], [2.2, -18.6], [20.6, 8.6], [-9.2, -17.2], [-5.6, 16.4]]) { put('Barrel_Empty', x, z, r(0, 6), scaled('Barrel_Empty', 0.82)); arena.solids.add(x, z, 0.62, 0.62, 0.98, 0); arena.lamps.push({ kind: 'fire', x, y: 1.3, z, color: new THREE.Color('#ff9038'), power: 20, reach: 9, glow: 0.07 }); }
  for (const [x, y, z] of [[4.35, 1.15, -0.45], [-17.6, 1.2, -13.9], [8.3, 1.45, -18.4], [-5.7, 1.35, 3.6]]) {
    put('Lantern_Camp', x, z, r(0, 6), null, y); const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), new THREE.MeshStandardMaterial({ color: '#000', emissive: '#ffb45e' })); bulb.position.set(x, y + 0.16, z); arena.scene.add(bulb);
    arena.lamps.push({ kind: 'lantern', x, y: y + 0.45, z, color: new THREE.Color('#ffa653'), power: 9, reach: 7, glow: 0.035, bulb });
  }
  for (const p of arena.lamps) if (p.globe) { p.bulb = new THREE.Mesh(new THREE.SphereGeometry(0.31, 14, 10), new THREE.MeshStandardMaterial({ color: '#777', emissive: p.color.clone(), emissiveIntensity: 0 })); p.bulb.position.set(...p.globe); arena.scene.add(p.bulb); } else if (p.kind === 'lamp') { p.bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 6).scale(1.5, 0.45, 1.5), new THREE.MeshStandardMaterial({ color: '#000', emissive: p.color.clone(), emissiveIntensity: 0 })); p.bulb.position.set(p.x, p.y + 0.16, p.z); arena.scene.add(p.bulb); }

  // --- rubbish nobody cleared up, tucked against walls where it never blocks a path -------------------------------------
  for (const [n, x, z, yaw, k] of [['Garbage_Bag', -6.4, 1.8, 1, 1], ['Garbage_Bag', -6.2, 2.4, 3, 0.9], ['Cement_Bag_Pile', 6.5, 1.9, 0.2, 1], ['Garbage_Pile', -11.9, -17.2, 0.4, 0.8], ['Tire_Pile', -22.7, -8.6, 0, 1], ['Tire', -22.5, -9.8, 0.4, 1], ['Garbage_Pile', 22.9, -5.6, 1, 0.9], ['Tire', -11.4, 6.4, 2, 1], ['Garbage_Bag', 13.6, 12.2, 0, 1], ['Cement_Bag_Pile', 5.6, 14.6, 0, 1], ['Garbage_Bag', 22.8, 16.4, 2, 1], ['Garbage_Bag', 22.6, 17.1, 0, 1.1], ['Tire_Pile', 22.8, 22.8, 1, 1], ['Garbage_Pile', -22.6, 22.4, 2, 1], ['Tire', -7.2, 22.9, 1, 1], ['Cement_Bag_Pile', -12.1, -13.2, 1.2, 1], ['Canal_Cover', 3.4, 7.2, 0, 1], ['Canal_Cover', -13.2, 0.4, 0.4, 1], ['Tumbleweed', -22.4, 3.2, 1, 0.7], ['Tumbleweed', 15, 22.6, 2, 0.8]]) put(n, x, z, yaw, scaled(n, k));
  for (let i = 0; i < 46; i++) { const s = R() < 0.5, a = r(-22, 22), b = (R() < 0.5 ? -1 : 1) * r(21.4, 23.2); put(R() < 0.6 ? 'Rocks_Tiny' : 'Rocks_Small', s ? a : b, s ? b : a, r(0, 6), scaled('Rocks_Tiny', r(0.5, 1))); }

  // --- beyond the wall ---------------------------------------------------------------------------------------------------------
  const lane = (x, z) => Math.min(Math.abs(x + 2), Math.abs(z + 2)) < 4.2;
  put('Building_Warehouse', 14, -34.5, 0.04, scaled('Building_Warehouse', 1)); put('Water_Tower_Western', -10.5, -31.6, 0.5); put('Military_Tower', -32.4, -15.5, H); put('Military_Tent', -31, 9.4, H + 0.2); put('Military_Tent', -31.6, 15.2, H - 0.15); put('Military_Truck_Apocalypse_Base', -29.2, 22.6, 0.5); put('Power_Line_Pole', -23.5, -36, 0.7); put('Helicopter_Broken_Apocalypse', 31.4, -14.5, 0.9);
  put('Rubble_Big_Apocalypse', 1.2 + 30, -27.5, 0.6); put('Car_Police_Broken_Apocalypse_Base', 5.4, 29.2, 1.9); put('Car_Broken_Apocalypse_Base', 29.4, 4.6, 0.5); put('Pole_Electric_Apocalypse_B', -12.5, 31, 1.1); put('Tree_Dead_Broken', 16.5, 30.6, 1.2); put('Tree_Dead_Broken', 31, 15.5, 0.3); put('Trenches_Wire', -6.8, 28, 0.1); put('Trenches_Wire', 28, -6.6, H); put('Trenches_Wire', 3, -28, 0); put('Trenches_Wire', -28.2, 2.9, H);
  for (const [n, x, z, yaw] of [['B', 22, 29.5, 0.5], ['C', 29.6, 22.5, 2], ['F', -24, 30, 1], ['C', -20, -29.6, 0.3], ['F', 27.8, -21.6, 1.4], ['B', -30.4, -5.6 - 3, 2.2], ['C', 10, 33, 0.2], ['B', 34, 9.6, 1]]) put(`Rubble_Concrete_Apocalypse_${n}`, x, z, yaw);
  const trees = ['Tree_Dead', 'Tree_Dry', 'Tree_Dead_Torn_A', 'Tree_Spruce', 'Tree_Dead', 'Tree_Bare', 'Tree_Spruce'];
  for (let i = 0, n = 0; i < 400 && n < 62; i++) {                           // tall on the far sides; on the near sides only what cannot hide the yard
    const x = r(-44, 44), z = r(-44, 44), q = Math.max(Math.abs(x), Math.abs(z)); if (q < 27.2 || lane(x, z)) continue; const near = Math.max(x, z) - 25, t = trees[Math.floor(R() * trees.length)], b = scaled(t, 1), k = Math.min(r(0.75, 1.15), near > 0 ? (near * 1.15) / b[1] : 9); if (k < 0.3) continue;
    if ((x > 1 && x < 26 && z < -28) || (Math.hypot(x + 10.5, z + 31.6) < 4) || (x < -27 && Math.abs(z + 15.5) < 6) || (x < -27 && z > 5 && z < 26) || inCamp(x, z)) continue; put(t, x, z, r(0, 6.28), scaled(t, k)); n++;
  }
  for (let i = 0; i < 90; i++) { const x = r(-42, 42), z = r(-42, 42), q = Math.max(Math.abs(x), Math.abs(z)); if (q < 26.4 || lane(x, z) || inCamp(x, z, 12)) continue; const n = ['Stone_Flat', 'Stone_Pointy', 'Bush_Medium', 'Stump_Torn', 'Rocks_Small', 'Bush_Medium'][Math.floor(R() * 6)]; put(n, x, z, r(0, 6), scaled(n, r(0.4, 0.95))); }
}

/** Dry grass: pushes up where walls meet the ground, takes over outside. `dirt(x, z)` says how close a wall is. */
export function grow(arena, dirt) {
  const R = seeded(23), r = (a, b) => a + R() * (b - a), kinds = [['Grass_Clumb', 460, 0.75], ['Grass_Long', 560, 0.8], ['Grass_Basic', 340, 0.62], ['Grass_Tall', 340, 0.6]], o = new THREE.Object3D(), col = new THREE.Color(), S = arena.solids;
  const inside = (x, z) => S.list.some((b) => { const rx = x - b.x, rz = z - b.z; return Math.abs(rx * b.c - rz * b.s) < b.hw + 0.05 && Math.abs(rx * b.s + rz * b.c) < b.hd + 0.05; });
  for (const [name, count, size] of kinds) {
    const parts = []; arena.src[name].updateWorldMatrix(true, true); const inv = arena.src[name].matrixWorld.clone().invert(); arena.src[name].traverse((m) => { if (!m.isMesh) return; const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(inv.clone().multiply(m.matrixWorld)); for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); parts.push(g); });
    const mat = new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide, envMapIntensity: 0.4 }); grassLook(mat); const mesh = new THREE.InstancedMesh(mergeGeometries(parts), mat, count); let n = 0;
    for (let i = 0; i < 30000 && n < count; i++) {
      const out = n > count * 0.22, k = R() < 0.4 && out ? 1 : 0, x = k ? r(28, 56) : r(-40, 40), z = k ? r(28, 56) : r(-40, 40), q = Math.max(Math.abs(x), Math.abs(z)), d = dirt(x, z);
      if (out) { if (q < 25.6 || Math.min(Math.abs(x + 2), Math.abs(z + 2)) < 2.4 || Math.hypot(x - 42, z - 42) < 6.2 || (x + z > 84 && x + z < 106 && Math.abs(x - z) < 9)) continue; } else { if (q > 23.7 || (Math.abs(x) < 7.3 && Math.abs(z) < 5.3) || d < 0.55 || d > 0.985 || inside(x, z) || (q > 22 && Math.min(Math.abs(x + 2), Math.abs(z + 2)) < 2)) continue; }
      const s = size * r(0.55, 1.1) * (out ? 1.15 : 0.8); o.position.set(x, 0, z); o.rotation.set(0, r(0, 6.28), 0); o.scale.set(s, s * r(0.7, 1.15), s); o.updateMatrix(); mesh.setMatrixAt(n, o.matrix); col.setHSL(r(0.125, 0.185), r(0.22, 0.4), r(0.2, 0.34)); mesh.setColorAt(n, col); n++;
    }
    mesh.count = n; mesh.receiveShadow = true; mesh.frustumCulled = false; arena.scene.add(mesh); (arena.grass ||= []).push(mesh);
  }
}
