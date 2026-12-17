import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V, clamp, clamp01, lerp, smooth } from '../math.js';
import { staticLook } from '../look.js';
import { CROP, Green, Wires, dress, pools } from './dressing.js';
import { TO_CAM } from '../player.js';
import { terrain } from '../ground.js';
import { Land, river, noise, hash, seeded, HX, HZ, WATER, GRID } from './land.js';
import { WarSolids, Field } from './field.js';

// What stands where on the war map. Everything is worked out from the lists below with fixed random numbers, so the map is the
// same for everybody, every time. x runs east, z runs south, in metres from the middle.

export const PLACES = [
  { id: 'A', name: 'The Farm', x: -285, z: -152, r: 34, up: 0.4, kind: 'farm' },
  { id: 'B', name: 'The Windmill', x: -238, z: 162, r: 30, up: 8, kind: 'mill' },
  { id: 'C', name: 'Old Town', x: -20, z: -40, r: 82, up: 0, kind: 'town' },
  { id: 'D', name: 'The Bridge', x: 46, z: 196, r: 34, up: -1, kind: 'bridge' },
  { id: 'E', name: 'Bunker Hill', x: 238, z: -205, r: 38, up: 10, kind: 'bunker' },
  { id: 'F', name: 'The Village', x: 290, z: 112, r: 46, up: 1.5, kind: 'village' },
];
export const BASES = [{ x: -486, z: 4, r: 34, up: 1, name: 'German headquarters' }, { x: 486, z: 4, r: 34, up: 1, name: 'American headquarters' }];
const ROADS = [
  { w: 3.1, p: [[-640, -20], [-486, -14], [-400, -66], [-300, -128], [-170, -95], [-76, -45], [-20, -22], [38, -45], [124, -60], [190, -92], [262, -160], [330, -90], [400, -34], [486, -14], [640, 10]] },
  { w: 2.6, p: [[-486, -14], [-392, 70], [-305, 140], [-222, 184], [-130, 196], [-30, 204], [30, 213], [100, 215], [190, 178], [290, 132], [380, 60], [486, -14]] },
  { w: 2.4, p: [[-20, -22], [-35, 60], [-10, 140], [30, 213], [40, 330], [10, 480]] },
  { w: 2.4, p: [[-20, -22], [-10, -150], [-60, -280], [-30, -480]] },
  { w: 2.2, p: [[262, -160], [306, -20], [290, 132]] }, { w: 2.2, p: [[-300, -128], [-334, 0], [-305, 140]] },
  { w: 2.6, paved: true, p: [[-76, -98], [-8, -98], [38, -92], [38, -45], [42, 18], [-28, 18], [-80, 14], [-76, -45], [-76, -98]] },
];
const COURSE = [[170, -480, 8], [152, -340, 8], [118, -220, 9], [130, -120, 8], [124, -60, 7], [114, 20, 8], [88, 90, 9], [94, 160, 8], [100, 215, 7], [78, 300, 9], [110, 400, 8], [90, 480, 9]];
const TRENCHES = [
  [[-196, -196], [-190, -168], [-199, -140], [-188, -118]], [[-186, -74], [-196, -48], [-186, -20], [-197, 8], [-187, 38], [-197, 68], [-188, 98], [-196, 126]],
  [[-112, -190], [-104, -160], [-113, -132], [-104, -104]], [[-106, -32], [-114, -6], [-105, 22], [-115, 50], [-106, 80], [-114, 110], [-106, 140]],
  [[196, -232], [204, -210], [197, -186], [212, -168], [228, -172]], [[248, -246], [226, -242], [210, -246]], [[262, -226], [272, -206], [264, -186]],
  [[226, 40], [218, 64], [228, 88], [220, 112], [229, 138]], [[0, 226], [6, 244], [28, 250], [52, 244]],
];
export const DEPTH = 1.15;
/** Where the shelling has been worst: [x, z, radius x, radius z, craters]. */
const WASTE = [[-151, -20, 50, 190, 120], [216, -212, 44, 46, 34], [70, 236, 34, 30, 14], [-52, 30, 40, 34, 10], [250, 60, 34, 60, 14]];

const hit = (x, z, x0, z0, x1, z1) => { const dx = x1 - x0, dz = z1 - z0, t = clamp01(((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz || 1)); return [Math.hypot(x - x0 - dx * t, z - z0 - dz * t), t]; };
/** A line through the points with its corners rounded off, one point every few metres. */
function curve(pts, step = 4) { const c = new THREE.CatmullRomCurve3(pts.map(([x, z]) => V(x, 0, z)), false, 'centripetal'), n = Math.max(2, Math.round(c.getLength() / step)); return c.getSpacedPoints(n).map((p) => [p.x, p.z]); }

const FOCI = 14;

/** Things that can be blown away, drawn many at a time: one drawing per kind and 64 m square. */
class Props {
  constructor(src, solids, field) { this.src = src; this.solids = solids; this.field = field; this.kinds = {}; this.all = []; this.groups = new Map(); this.grid = new Map(); }
  kind(name) {
    const src = this.src[name]; if (!src) throw new Error(`No piece called ${name}`); if (this.kinds[name]) return this.kinds[name]; src.updateWorldMatrix(true, true); const inv = src.matrixWorld.clone().invert(), parts = [];
    src.traverse((o) => {
      if (!o.isMesh) return; const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k); g.morphAttributes = {}; g.applyMatrix4(inv.clone().multiply(o.matrixWorld));
      const c = o.material.color.clone(), n = g.attributes.position.count; if (c.g > c.r * 2.4 && c.g > c.b * 2.4 && /^(Tree|Bush|Fence|Shrub|Corn|Sun)/.test(name)) c.setRGB(0.046, 0.142, 0.038); else if (name === 'Corn_Plant' && c.r > 0.9) c.setRGB(0.42, 0.28, 0.05); const  a = new Uint8Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = clamp(c.r, 0, 1) * 255; a[i * 3 + 1] = clamp(c.g, 0, 1) * 255; a[i * 3 + 2] = clamp(c.b, 0, 1) * 255; } g.setAttribute('color', new THREE.BufferAttribute(a, 3, true)); parts.push(g);
    });
    const geo = mergeGeometries(parts); geo.computeBoundingBox(); const b = geo.boundingBox; return (this.kinds[name] = { name, geo, w: b.max.x - b.min.x, h: b.max.y, d: b.max.z - b.min.z });
  }
  /** `solid`: [w, h, d], true for its own size, or nothing. `hp`: how much of a blast it takes. */
  add(name, x, z, yaw = 0, o = {}) {
    const K = this.kind(name), s = o.s || 1, sx = s * (o.wide || 1), sy = s * (o.tall || 1), y = (o.at ?? terrain.at(x, z)) + (o.y || 0), P = { name, x, y, z, yaw, sx, sy, hp: o.hp ?? 1, tint: o.tint, tree: !!o.tree, dust: o.dust };
    if (o.solid) { const S = o.solid === true ? [K.w * sx * 0.92, K.h * sy, K.d * sx * 0.92] : o.solid; P.b = this.solids.put(x, z, S[0], S[2], S[1], yaw, y, o.tag || 'prop'); P.b.soft = true; P.b.prop = P; }
    this.all.push(P); const k = `${Math.floor(x / 64)},${Math.floor(z / 64)}`, g = `${k},${name}`; if (!this.groups.has(g)) this.groups.set(g, []); this.groups.get(g).push(P); if (!this.grid.has(k)) this.grid.set(k, []); this.grid.get(k).push(P); return P;
  }
  build(scene, mat) {
    const tint = new THREE.Color(); for (const list of this.groups.values()) {
      const m = new THREE.InstancedMesh(this.kinds[list[0].name].geo, mat, list.length); list.forEach((P, i) => { P.m = m; P.i = i; this.set(P); m.setColorAt(i, P.tint ? tint.setRGB(...P.tint) : tint.setRGB(1, 1, 1)); });
      m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); m.boundingSphere.radius += 2; scene.add(m);
    }
    this.still = this.all.length; this.falling = [];
  }
  set(P, lean = 0, dir = 0) {
    const q = Props.q.setFromAxisAngle(Props.up, P.yaw); if (lean) q.premultiply(Props.q2.setFromAxisAngle(Props.ax.set(Math.cos(dir), 0, -Math.sin(dir)), lean));
    Props.o.compose(Props.p.set(P.x, P.y, P.z), q, Props.s.set(P.sx, P.sy, P.sx)); if (P.gone) Props.o.makeScale(0, 0, 0); P.m.setMatrixAt(P.i, Props.o); P.m.instanceMatrix.needsUpdate = true;
  }
  near(x, z, r, fn) { for (let j = Math.floor((z - r) / 64); j <= Math.floor((z + r) / 64); j++) for (let i = Math.floor((x - r) / 64); i <= Math.floor((x + r) / 64); i++) for (const P of this.grid.get(`${i},${j}`) || []) if (!P.gone && Math.hypot(P.x - x, P.z - z) < r) fn(P); }
  /** Trees topple away from a blast, everything else comes apart. */
  blast(x, z, r, power, shatter) {
    this.near(x, z, r + 2.5, (P) => {
      const K = this.kinds[P.name], d = Math.max(0, Math.hypot(P.x - x, P.z - z) - (P.tree ? 0.3 : Math.max(K.w, K.d) * P.sx * 0.4)); if (P.down || d > r || P.hp > power * (1 - (d / r) * 0.6)) return;
      if (P.b) { P.b.on = false; this.field.stamp(P.b); P.b.on = false; } if (P.tree) { P.down = true; this.falling.push({ P, t: 0, dir: Math.atan2(P.x - x, P.z - z) }); } else { P.gone = true; this.set(P); shatter?.(P, K); }
    });
  }
  /** Run over: a tree falls the way the vehicle goes, the rest is crushed. */
  flatten(P, fx, fz) { if (P.gone || P.down) return null; if (P.b) { P.b.on = false; this.field.stamp(P.b); } if (P.tree) { P.down = true; this.falling.push({ P, t: 0.5, dir: Math.atan2(fx, fz) }); } else { P.gone = true; this.set(P); } return this.kinds[P.name]; }
  update(dt) { this.falling = this.falling.filter((f) => { f.t += dt; const u = Math.min(1, f.t / 1.5), lean = (Math.PI / 2 - 0.06) * u * u * u + (u >= 1 ? 0 : 0.06 * Math.sin(f.t * 9) * (1 - u)); this.set(f.P, lean, f.dir); return u < 1; }); }
  reset() { for (const P of this.all) if (P.gone || P.down) { P.gone = P.down = false; if (P.b) { P.b.on = true; this.field.stamp(P.b); } this.set(P); } this.falling.length = 0; }
}
Props.q = new THREE.Quaternion(); Props.q2 = new THREE.Quaternion(); Props.up = V(0, 1, 0); Props.ax = V(); Props.o = new THREE.Matrix4(); Props.p = V(); Props.s = V();

export class WarMap {
  constructor(scene, file, cars = null) {
    this.scene = scene; this.src = {}; file.scene.traverse((o) => { if (o.name.startsWith('P_')) this.src[o.name.slice(2)] = o; }); if (cars) for (const n of ['Tiger', 'Sherman']) { const g = new THREE.Group(); cars.scene.traverse((o) => { if (!o.name.startsWith(n) || /_Link|Track/.test(o.name) || !o.isMesh && !o.children.some((c) => c.isMesh)) return; const c = o.clone(); g.add(c); if (/Turret|Gun/.test(o.name)) { c.rotation.y += 0.5; c.position.y -= 0.1; } }); this.src[`Wreck_${n}`] = g; }
    this.solids = new WarSolids(); this.field = new Field(this.solids); this.land = new Land(); this.barrels = []; this.lamps = []; this.shadow = 108; this.geo = []; this.houses = []; this.spin = [];
    this.roads = ROADS.map((r) => ({ ...r, c: curve(r.p) })); this.course = curve(COURSE, 5).map(([x, z], i, a) => { const p = a[Math.max(0, i - 1)], q = a[Math.min(a.length - 1, i + 1)], l = Math.hypot(q[0] - p[0], q[1] - p[1]), u = i / (a.length - 1) * (COURSE.length - 1), k = Math.min(COURSE.length - 2, u | 0); return [x, z, lerp(COURSE[k][2], COURSE[k + 1][2], u - k), -(q[1] - p[1]) / l, (q[0] - p[0]) / l]; });
    this.foci = { value: [...Array(FOCI)].map(() => new THREE.Vector4(0, -99, 0, 0)) }; this.props = new Props(this.src, this.solids, this.field);
    this.shape(); this.land.rule(); this.cut(); this.paint(); this.fill(); this.land.settle(); this.cover();
  }

  // --- the lie of the land ---------------------------------------------------------------------------------------------
  shape() {
    const { MX, MZ, STEP } = GRID, M = new Float32Array(MX * MZ), P = [...PLACES, ...BASES], wild = (x, z) => 4.6 + 5.2 * noise(x / 185 + 9, z / 185 + 4, 1) + 2.6 * noise(x / 84, z / 84, 2) + 0.9 * noise(x / 37, z / 37, 3);
    for (const p of P) p.h = clamp(wild(p.x, p.z) * 0.35 + 2.6 + p.up, 1, 14);
    const D = (this.water = new Float32Array(MX * MZ).fill(99)), near = (pts, r, fn) => { for (let i = 1; i < pts.length; i++) { const [x0, z0] = pts[i - 1], [x1, z1] = pts[i]; for (let j = Math.max(0, Math.floor((Math.min(z0, z1) - r + HZ) / STEP)); j <= Math.min(MZ - 1, Math.ceil((Math.max(z0, z1) + r + HZ) / STEP)); j++) for (let k = Math.max(0, Math.floor((Math.min(x0, x1) - r + HX) / STEP)); k <= Math.min(MX - 1, Math.ceil((Math.max(x0, x1) + r + HX) / STEP)); k++) { const [d, t] = hit(k * STEP - HX, j * STEP - HZ, x0, z0, x1, z1); if (d < r) fn(j * MX + k, d, i - 1 + t); } } };
    near(this.course, 64, (k, d, t) => { const w = this.course[Math.round(t)][2]; D[k] = Math.min(D[k], d - w); });
    for (let j = 0; j < MZ; j++) for (let i = 0; i < MX; i++) {
      const x = i * STEP - HX, z = j * STEP - HZ, k = j * MX + i; let h = Math.max(wild(x, z), 0.4 + 0.12 * wild(x, z));
      for (const p of P) { const d = Math.hypot(x - p.x, z - p.z), flat = p.r * 1.05; if (d < flat + 62) h = lerp(h, p.h + 0.25 * noise(x / 22, z / 22, 5), 1 - smooth((d - flat * 0.8) / (flat * 0.2 + 60))); }
      const w = D[k]; if (w < 60) { h = lerp(Math.min(h, 0.5), h, smooth((w - 5) / 50)); h = lerp(-1.3, h, smooth((w + 4.5) / 7.5)); } M[k] = h;
    }
    // Roads take the bumps out of the ground and cross the river on bridges.
    const at = (x, z) => { const u = clamp((x + HX) / STEP, 0, MX - 1.01), v = clamp((z + HZ) / STEP, 0, MZ - 1.01), i = u | 0, j = v | 0, f = u - i, g = v - j, k = j * MX + i; return (M[k] * (1 - f) + M[k + 1] * f) * (1 - g) + (M[k + MX] * (1 - f) + M[k + MX + 1] * f) * g; };
    this.bridges = []; for (const r of this.roads) {
      const H = r.c.map(([x, z]) => Math.max(0.35, at(x, z))), S = H.map((_, i) => { let s = 0, n = 0; for (let k = -5; k <= 5; k++) if (H[i + k] !== undefined) { s += H[i + k]; n++; } return s / n; }), best = new Float32Array(MX * MZ).fill(99), to = new Float32Array(MX * MZ);
      near(r.c, r.w + 9, (k, d, t) => { if (d < best[k]) { best[k] = d; const i = t | 0; to[k] = lerp(S[i], S[Math.min(S.length - 1, i + 1)], t - i); } });
      for (let k = 0; k < best.length; k++) if (best[k] < 99 && D[k] > 4) M[k] = lerp(to[k], M[k], smooth((best[k] - r.w) / 8));
      for (let i = 1; i < r.c.length; i++) for (let j = 1; j < this.course.length; j++) { const [ax, az] = r.c[i - 1], [bx, bz] = r.c[i], [cx, cz] = this.course[j - 1], [dx, dz] = this.course[j], q = (bx - ax) * (dz - cz) - (bz - az) * (dx - cx); if (Math.abs(q) < 1e-6) continue; const t = ((cx - ax) * (dz - cz) - (cz - az) * (dx - cx)) / q, u = ((cx - ax) * (bz - az) - (cz - az) * (bx - ax)) / q; if (t >= 0 && t < 1 && u >= 0 && u < 1) this.bridges.push({ x: ax + (bx - ax) * t, z: az + (bz - az) * t, yaw: Math.atan2(-(bz - az), bx - ax), w: r.w + 0.9, l: this.course[j][2] + 5 }); }
    }
    this.land.raise(M); this.land.flat = this.land.h; this.wild = wild;
  }
  /** Distance to the river bank; below 0 is in the water. */
  wetness(x, z) { const { MX, STEP } = GRID; return this.water[clamp(Math.round((z + HZ) / STEP), 0, GRID.MZ - 1) * MX + clamp(Math.round((x + HX) / STEP), 0, MX - 1)]; }

  /** Bridges, trenches and the craters of the weeks before. */
  cut() {
    const L = this.land; for (const b of this.bridges) { const c = Math.cos(b.yaw), s = Math.sin(b.yaw), top = Math.max(L.at(b.x + c * b.l * 1.25, b.z - s * b.l * 1.25), L.at(b.x - c * b.l * 1.25, b.z + s * b.l * 1.25), 0.45) + 0.25; b.y = top; L.each(b.x, b.z, b.l + 7, (k, x, z) => { const dx = x - b.x, dz = z - b.z, u = dx * c - dz * s, v = dx * s + dz * c; if (Math.abs(v) <= b.w + 0.26) L.h[k] = lerp(top, L.h[k], smooth((Math.abs(u) - b.l) / 5.5)); }); }
    L.flat = L.h.slice(); L.base = (x, z) => L.grid(L.flat, x, z); terrain.base = L.base; this.lines = TRENCHES.map((t) => curve(t, 1.6)); const road = (x, z) => this.road(x, z);
    this.dug = []; for (const line of this.lines) line.forEach(([x, z], i) => { if (road(x, z) < 1.8) return; this.dug.push({ x, z, i, line }); });
    for (const { x, z } of this.dug) L.each(x, z, 3.1, (k, px, pz, d) => { const deep = -DEPTH * smooth((1.75 - d) / 0.85), was = L.h[k] - L.flat[k]; if (d < 1.75 && deep < was) { L.h[k] = L.flat[k] + deep; L.cut[k] = Math.max(L.cut[k], 210 * smooth((1.9 - d) / 0.4)); } else if (d >= 1.75 && was >= 0) { L.h[k] = L.flat[k] + Math.max(was, 0.16 * Math.sin(((d - 1.75) / 1.35) * Math.PI)); L.cut[k] = Math.max(L.cut[k], 110 * (1 - (d - 1.75) / 1.35)); } });
    L.h0 = L.flat; const R = seeded(41); this.holes = [];
    for (const [cx, cz, rx, rz, n] of WASTE) for (let i = 0, m = 0; i < n * 6 && m < n; i++) { const a = R() * 6.28, q = Math.sqrt(R()), x = cx + Math.cos(a) * q * rx, z = cz + Math.sin(a) * q * rz, r = lerp(1.2, 3.2, R() ** 1.6); if (road(x, z) < r + 1 || this.wetness(x, z) < r + 3 || PLACES.some((p) => Math.hypot(p.x - x, p.z - z) < 11) || this.dug.some((t) => Math.hypot(t.x - x, t.z - z) < r + 3)) continue; L.dig(x, z, r, r * 0.36, null); this.holes.push({ x, z, r }); m++; }
    for (let k = 0; k < L.soot.length; k++) L.soot[k] *= 0.4; L.h0 = null;
  }
  /** Metres to the edge of the nearest road. */
  road(x, z) { const i = Math.floor(x + HX), j = Math.floor(z + HZ); if (!this.roadD) this.measure(); return i < 0 || j < 0 || i >= HX * 2 || j >= HZ * 2 ? 99 : this.roadD[j * HX * 2 + i]; }
  measure() {
    const D = (this.roadD = new Float32Array(HX * HZ * 4).fill(99)), B = (this.pave = new Uint8Array(HX * HZ * 4)), W = HX * 2;
    for (const r of this.roads) for (let i = 1; i < r.c.length; i++) { const [x0, z0] = r.c[i - 1], [x1, z1] = r.c[i], R = 16; for (let j = Math.max(0, Math.floor(Math.min(z0, z1) - R + HZ)); j <= Math.min(HZ * 2 - 1, Math.max(z0, z1) + R + HZ); j++) for (let k = Math.max(0, Math.floor(Math.min(x0, x1) - R + HX)); k <= Math.min(W - 1, Math.max(x0, x1) + R + HX); k++) { const d = hit(k + 0.5 - HX, j + 0.5 - HZ, x0, z0, x1, z1)[0] - r.w, q = j * W + k; if (d < D[q]) { D[q] = d; B[q] = r.paved || Math.hypot(k + 0.5 - HX + 20, j + 0.5 - HZ + 40) < 84 ? 1 : 0; } } }
  }

  /** The picture that says what covers the ground: road, cobbles, ploughed field, mud. */
  paint() {
    const W = HX * 2, H = HZ * 2, S = (this.splat = new Uint8Array(W * H * 4)); this.fields = [];
    const R = seeded(7); for (let i = 0; i < 900 && this.fields.length < 46; i++) { const x = (R() - 0.5) * 1140, z = (R() - 0.5) * 840, w = 16 + R() * 26, d = 14 + R() * 20, yaw = noise(x / 300, z / 300, 8) * 1.6, wheat = R() < 0.55; if (this.road(x, z) < Math.max(w, d) * 0.8 || this.wetness(x, z) < 40 || this.grove(x, z) > 0.05 || [...PLACES, ...BASES].some((p) => Math.hypot(p.x - x, p.z - z) < p.r * 0.7 + w) || WASTE.some(([a, b, c, e]) => ((x - a) / (c + w)) ** 2 + ((z - b) / (e + w)) ** 2 < 1) || this.fields.some((f) => Math.hypot(f.x - x, f.z - z) < f.w + w + 2)) continue; this.fields.push({ x, z, w, d, c: Math.cos(yaw), s: Math.sin(yaw), yaw, wheat, crop: wheat ? ['wheat', 'wheat', 'wheat', 'corn', 'corn', 'sun'][this.fields.length % 6] : ['bare', 'cabbage', 'sheaves', 'vine'][this.fields.length % 4] }); }
    const C = PLACES[2]; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const x = i + 0.5 - HX, z = j + 0.5 - HZ, o = (j * W + i) * 4, d = this.roadD[j * W + i], on = smooth(1 - (d + 0.4) / 1.5), sq = Math.max(Math.abs(x - C.x), Math.abs(z - C.z - 2)), p = Math.max(this.pave[j * W + i] ? on : 0, smooth((17.5 - sq) / 1.5)); S[o + 1] = p * 255; S[o] = this.pave[j * W + i] ? 0 : on * 255; let mud = 0;
      for (const [a, b, c, e] of WASTE) { const q = ((x - a) / c) ** 2 + ((z - b) / e) ** 2; if (q < 1.4) mud = Math.max(mud, smooth((1.4 - q) / 0.9)); } for (const b of BASES) mud = Math.max(mud, 0.75 * smooth(1 - Math.hypot(x - b.x, z - b.z) / 40)); for (const b of PLACES) if (b.kind !== 'town') mud = Math.max(mud, 0.62 * smooth(1 - Math.hypot(x - b.x, z - b.z) / 24)); S[o + 3] = mud * 255;
    }
    for (const f of this.fields) { const r = Math.ceil(Math.hypot(f.w, f.d)); for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const u = i * f.c - j * f.s, v = i * f.s + j * f.c; if (Math.abs(u) > f.w || Math.abs(v) > f.d) continue; const X = Math.floor(f.x + i + HX), Z = Math.floor(f.z + j + HZ); if (X < 0 || Z < 0 || X >= W || Z >= H) continue; S[(Z * W + X) * 4 + 2] = CROP[f.crop] || CROP.bare; } }
  }
  /** What grows here: one of CROP, or 0. */
  crop(x, z) { const i = Math.floor(x + HX), j = Math.floor(z + HZ); return i < 0 || j < 0 || i >= HX * 2 || j >= HZ * 2 ? 0 : this.splat[(j * HX * 2 + i) * 4 + 2]; }
  /** Can somebody hide in what grows here? 2: standing up, 1: only crouching. Not where a tank went through. */
  veil(x, z) { const c = this.crop(x, z); if (c < 252 || c === CROP.bare) return 0; const k = Math.floor(z + HZ) * HX * 2 + Math.floor(x + HX); return this.grass?.flat[k] ? 0 : c === CROP.wheat ? 1 : 2; }
  /** 0..1: how thick the woods are here. */
  grove(x, z) { const n = noise(x / 120 + 3, z / 120 + 7, 11) * 0.75 + noise(x / 46, z / 46, 12) * 0.35 + 0.35 * smooth((Math.max(Math.abs(x) - 520, Math.abs(z) - 330) + 40) / 110); return smooth((n - 0.2) / 0.28); }

  // --- building --------------------------------------------------------------------------------------------------------
  /** A house or anything else that stays put: merged into one big mesh per 64 m square. */
  house(name, x, z, yaw, o = {}) {
    const K = this.props.kind(name), s = o.s || 1, w = K.w * s, h = K.h * s, d = K.d * s, c = Math.cos(yaw), q = Math.sin(yaw), T = this.land; let lo = 1e9; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]]) lo = Math.min(lo, T.at(x + (a * w * c + b * d * q) / 2, z + (-a * w * q + b * d * c) / 2));
    const y = lo + (o.y || 0), g = K.geo.clone(), dye = name === 'Fountain' ? g.attributes.color.array.forEach((v, i, a) => { if (i % 3) return; const [r, q, b] = [a[i], a[i + 1], a[i + 2]], wet = b > r * 1.6 && b > 40, l = (r + q + b) / 3; a[i] = wet ? l * 0.42 : l * 0.95; a[i + 1] = wet ? l * 0.6 : l * 0.88; a[i + 2] = wet ? l * 0.56 : l * 0.78; }) : o.tint && g.attributes.color.array.forEach((v, i, a) => (a[i] = v * o.tint[i % 3])), m = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), yaw), V(s, s, s)), n = g.attributes.position.count, foot = new Float32Array(n), p = g.attributes.position; for (let i = 0; i < n; i++) foot[i] = p.getY(i) * s; g.setAttribute('foot', new THREE.BufferAttribute(foot, 1)); g.applyMatrix4(m); this.geo.push(g);
    if (o.solid !== false) { const S = o.solid || [w * 0.96, h * 0.86, d * 0.96], b = this.solids.put(x, z, S[0], S[2], S[1], yaw, y, 'house'); if (!o.small) this.houses.push(b); return b; }
  }
  free(x, z, r) { return !this.solids.near(x, z, r).some((b) => { const rx = x - b.x, rz = z - b.z; return Math.hypot(Math.max(0, Math.abs(rx * b.c - rz * b.s) - b.hw), Math.max(0, Math.abs(rx * b.s + rz * b.c) - b.hd)) < r; }); }
  /** Can a footprint of w x d stand here without touching a road, a trench, water or another house? */
  fits(x, z, w, d, yaw, gap = 1.2) {
    const c = Math.cos(yaw), s = Math.sin(yaw); for (const [a, b] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1], [0, 0]]) { const X = x + (a * w * c + b * d * s) / 2, Z = z + (-a * w * s + b * d * c) / 2; if (this.road(X, Z) < 0.9 || this.wetness(X, Z) < 4 || !this.free(X, Z, gap) || this.near(X, Z) < 3.2) return false; } return this.free(x, z, Math.min(w, d) / 2 + gap);
  }
  /** Metres to the nearest trench. */
  near(x, z) { if (!this.tg) { this.tg = new Map(); for (const t of this.dug) { const k = `${Math.floor(t.x / 16)},${Math.floor(t.z / 16)}`; if (!this.tg.has(k)) this.tg.set(k, []); this.tg.get(k).push(t); } } let b = 99; const i = Math.floor(x / 16), j = Math.floor(z / 16); for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) for (const t of this.tg.get(`${i + a},${j + c}`) || []) b = Math.min(b, Math.hypot(t.x - x, t.z - z)); return b; }

  fill() {
    const R = seeded(77), r = (a, b) => a + R() * (b - a), of = (a) => a[Math.floor(R() * a.length)], A = (...a) => this.props.add(...a), P = Object.fromEntries(PLACES.map((p) => [p.id, p])), H = Math.PI / 2;
    const thing = (name, x, z, yaw, o = {}) => { const K = this.props.kind(name), s = o.s || 1; return this.fits(x, z, K.w * s, K.d * s, yaw, o.gap ?? 0.5) ? A(name, x, z, yaw, { solid: true, ...(name[0] === 'R' ? { tint: [0.5, 0.48, 0.45] } : {}), ...o }) : null; };
    const build = (name, x, z, yaw, o = {}) => { const K = this.props.kind(name); return this.fits(x, z, K.w, K.d, yaw, o.gap ?? 1.4) && this.house(name, x, z, yaw, o); };
    // The bridges: a stone deck with low walls you can duck behind.
    for (const b of this.bridges) {
      const c = Math.cos(b.yaw), s = Math.sin(b.yaw), box = (u, v, w, h, d, y, col, solid) => { const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(); g.deleteAttribute('uv'); g.deleteAttribute('normal'); const n = g.attributes.position.count, a = new Uint8Array(n * 3), f = new Float32Array(n).fill(1.4), x = b.x + u * c + v * s, z = b.z - u * s + v * c; for (let i = 0; i < n; i++) a.set(col, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3, true)); g.setAttribute('foot', new THREE.BufferAttribute(f, 1)); g.applyMatrix4(new THREE.Matrix4().compose(V(x, y + h / 2, z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), b.yaw), V(1, 1, 1))); this.geo.push(g); if (solid) this.solids.put(x, z, w, d, y + h - b.y, b.yaw, b.y, 'house'); };
      const L = b.l + 2; box(0, 0, L * 2, 0.12, b.w * 2 + 0.5, b.y - 0.07, [78, 70, 60]); for (const e of [-1, 1]) { box(0, e * (b.w + 0.4), L * 2 + 0.5, 3.4, 0.5, b.y - 3.4, [80, 73, 64]); for (let i = -3; i <= 3; i++) box((i * L) / 3.2, e * (b.w + 0.4), L / 3.6, 0.95, 0.46, b.y - 0.05, i % 2 ? [100, 92, 80] : [88, 80, 70], true); for (const i of [-1, 0, 1]) box(i * L * 0.42, e * (b.w + 0.66), L * 0.27, 1.5, 0.06, WATER - 0.9, [24, 24, 24]); }
    }
    // C, the old town: church, market square with a fountain, houses shoulder to shoulder along the streets.
    const C = P.C; this.house('Church_Medieval', C.x + 1, C.z - 35, 0); this.house('Fountain', C.x + 7, C.z + 9, 0, { solid: [5.6, 1.1, 5.6], small: true }); A('Statue_Knight', C.x - 10, C.z + 10, 0.6, { solid: [1.5, 5, 1.4], hp: 3 });
    const TOWN = ['House_Medieval_Medium', 'House_Medieval_Big', 'House_Medieval_Large', 'House_Pirate_Medium', 'Building_House_Block_Big', 'Building_House_Middle', 'Building_House_Big', 'House_Medieval_Small', 'Building_House_Block_Big_Apocalypse_Main', 'Building_House_Block_Apocalypse_Main'], VILLAGE = ['House_Medieval_Small', 'House_Medieval_Medium', 'House_Medieval_Big', 'Farm_House', 'House_Pirate_New'];
    const line = (p, names, reach, gap, skip, clear) => {
      for (const road of this.roads) for (const side of [-1, 1]) for (let i = 1, wait = 0; i < road.c.length; i++) {
        const [x0, z0] = road.c[i - 1], [x1, z1] = road.c[i], l = Math.hypot(x1 - x0, z1 - z0); wait -= l; if (wait > 0 || Math.hypot(x1 - p.x, z1 - p.z) > reach) continue; if (R() < skip) { wait = 7; continue; }
        const n = of(names), K = this.props.kind(n), tx = (x1 - x0) / l, tz = (z1 - z0) / l, nx = -tz * side, nz = tx * side, off = road.w + 1.3 + K.d / 2 + r(0, 0.8), x = x1 + nx * off, z = z1 + nz * off; if (Math.hypot(x - p.x, z - p.z) < clear) continue; if (build(n, x, z, Math.atan2(-nx, -nz), { gap })) wait = K.w + gap + r(0, 1.6); }
    };
    line(C, TOWN, 92, 0.9, 0.1, 18); line(P.F, VILLAGE, 52, 1.6, 0.2, 15); line(P.D, VILLAGE, 34, 2.4, 0.45, 14); line(P.A, ['Farm_House', 'House_Medieval_Small'], 40, 3, 0.6, 16);
    for (let i = 0; i < 260; i++) { const a = r(0, 6.28), d = r(30, 78); build(of(TOWN), C.x + Math.cos(a) * d, C.z + Math.sin(a) * d, of([0, H, Math.PI, -H]) + r(-0.06, 0.06), { gap: 2.2 }); }
    for (const [dx, dz, yaw] of [[-13, -12, 0], [-9.6, -12, 0], [13, -8, H], [13, -4.6, H], [-13, 13, 0], [3, 15, 0], [6.4, 15, 0], [-15, 3, H]]) A('Sandbags_Straight', C.x + dx, C.z + dz, yaw, { solid: true, hp: 1.4 });
    for (let i = 0; i < 260; i++) { const a = r(0, 6.28), d = r(8, 82), n = of(['Crate_Box', 'Crate_Supply', 'Barrel_Old', 'Barrel_Old', 'Wagon_Base', 'Bench_Wood', 'Hay_Pile', 'Logs', 'Well', 'Barricade_Tank', 'Sandbags_Straight', 'Sandbags_Straight']); thing(n, C.x + Math.cos(a) * d, C.z + Math.sin(a) * d, r(0, 6.28), { hp: n === 'Well' ? 3 : 0.7, gap: 0.9 }); }
    for (let i = 0; i < 26; i++) { const x = C.x + 12 + r(0, 13), z = C.z - 44 + r(0, 22); thing(of(['Gravestone', 'Gravestone_Round', 'Cross_wood']), x, z, r(-0.15, 0.15), { hp: 0.8, gap: 0.4 }); }
    // A, the farm.
    const F = P.A; build('Farm_House', F.x - 17, F.z - 8, 0.3, {}); build('Farm_House', F.x + 14, F.z - 16, -1.2, {}); build('House_Pirate_New', F.x - 4, F.z + 46, 0.2, {}); for (let i = 0; i < 90; i++) { const a = r(0, 6.28), d = r(6, 38), n = of(['Haystack', 'Haystack', 'Hay_Pile', 'Hay_Cube', 'Hay_Sheaf', 'Wagon_Base', 'Crate_Box', 'Barrel_Old', 'Logs', 'Well']); thing(n, F.x + Math.cos(a) * d, F.z + Math.sin(a) * d, r(0, 6.28), { hp: 0.6, s: n[0] === 'H' ? r(1, 1.35) : 1, gap: 1 }); }
    // B, the windmill on its hill.
    const B = P.B, mill = (x, z, yaw) => { if (!this.house('Windmill_Base_Medieval', x, z, yaw)) return; const K = this.props.kind('Windmill_Propeller_Medieval'), m = new THREE.Mesh(K.geo.clone(), null); m.geometry.setAttribute('foot', new THREE.BufferAttribute(new Float32Array(m.geometry.attributes.position.count).fill(5), 1)); m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox; m.geometry.translate(-(b.min.x + b.max.x) / 2, -(b.min.y + b.max.y) / 2, 0); m.position.set(x + Math.sin(yaw) * 3.5, this.land.at(x, z) + 8.6, z + Math.cos(yaw) * 3.5); m.rotation.order = 'YXZ'; m.rotation.y = yaw; this.spin.push(m); };
    mill(B.x - 11, B.z - 9, 0.7); mill(F.x + 60, F.z - 52, 0.9); build('House_Medieval_Small', B.x + 14, B.z - 12, -0.6); build('House_Medieval_Small', B.x - 14, B.z + 13, 2.2); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.28 + 0.2, d = 19 + (i % 3); thing('Fence_Stone', B.x + Math.cos(a) * d, B.z + Math.sin(a) * d, -a + H, { hp: 1.5, gap: 0.2, tint: [0.62, 0.57, 0.5] }); } for (let i = 0; i < 54; i++) { const a = r(0, 6.28), d = r(5, 30); thing(of(['Hay_Pile', 'Crate_Box', 'Barrel_Old', 'Sandbags_Straight', 'Sandbags_Straight', 'Rock_Large']), B.x + Math.cos(a) * d, B.z + Math.sin(a) * d, r(0, 6.28), { hp: 1, gap: 1.1 }); }
    // D, the bridge.
    const D = P.D; for (let i = 0; i < 70; i++) { const a = r(0, 6.28), d = r(5, 32); thing(of(['Sandbags_Straight', 'Sandbags_Straight', 'Barricade_Tank', 'Crate_Supply', 'Crate_Box', 'Cannon_Pounder', 'Barrel_Old', 'Wagon_Base']), D.x + Math.cos(a) * d, D.z + Math.sin(a) * d, r(0, 6.28), { hp: 1.2, gap: 1.1 }); }
    // E, bunkers behind trenches and wire.
    const E = P.E; build('Bunker_Big', E.x + 12, E.z - 12, -2.2); build('Bunker_Medium001', E.x - 16, E.z + 2, -H); build('Bunker_Medium001', E.x + 8, E.z + 18, 0.1); for (let i = 0; i < 90; i++) { const a = r(0, 6.28), d = r(6, 44); thing(of(['Sandbags_Straight', 'Sandbags_Straight', 'Sandbags_Straight', 'Barricade_Tank', 'Crate_Supply', 'Crate_Army_A', 'Cannon_Pounder']), E.x + Math.cos(a) * d, E.z + Math.sin(a) * d, r(0, 6.28), { hp: 1.5, gap: 1.1 }); }
    // F, the village.
    const G = P.F; for (let i = 0; i < 130; i++) { const a = r(0, 6.28), d = r(7, 48); thing(of(['Fence', 'Fence', 'Hay_Pile', 'Crate_Box', 'Barrel_Old', 'Wagon_Base', 'Well', 'Sandbags_Straight', 'Sandbags_Straight', 'Logs', 'Haystack']), G.x + Math.cos(a) * d, G.z + Math.sin(a) * d, r(0, 6.28), { hp: 0.8, gap: 0.9 }); }
    // The headquarters.
    BASES.forEach((b, i) => { const s = i ? -1 : 1; for (const [dx, dz, yaw, n] of [[-14, -16, 0.1, 'Military_Tent'], [-6, -19, 0, 'Military_Tent'], [4, -20, -0.1, 'Tent_War'], [-18, 14, H, 'Military_Tent'], [-16, 22, H, 'Tent_War'], [-24, -4, 0.5, 'Tent_War']]) thing(n, b.x + dx * s, b.z + dz, yaw * s, { hp: 2, gap: 0.6 }); for (let k = 0; k < 26; k++) thing(of(['Crate_Supply', 'Crate_Box', 'Crate_Army_A', 'Barrel_Old', 'Wagon_Base', 'Cannon_Wagon', 'Sandbags_Straight', 'Sandbags_Straight']), b.x + r(-30, 30), b.z + r(-28, 28), r(0, 6.28), { hp: 1.2, gap: 1.4 }); this.fire(b.x + 4 * s, b.z + 4); });
    for (const [x, z] of [[-52, -70], [22, 4], [-58, 34], [8, -78], [300, 88], [262, 130], [-268, -168], [224, -190], [60, 180], [-150, 20], [-146, -120]]) this.fire(x, z);

    // The trenches get wooden walls, a few crates, and wire in front.
    for (const L of this.lines) for (let i = 2; i < L.length - 2; i += 2) { const [x, z] = L[i], [a, b] = L[i - 1], [c, e] = L[i + 1], l = Math.hypot(c - a, e - b), nx = -(e - b) / l, nz = (c - a) / l, yaw = Math.atan2(-(e - b), c - a); if (this.near(x, z) > 0.3 || this.road(x, z) < 3.5) continue; for (const s of [-1, 1]) if (R() < 0.8) A('Trenches_Wood', x + nx * s * 1.2, z + nz * s * 1.2, yaw + (s > 0 ? Math.PI : 0), { at: terrain.base(x, z) - DEPTH - 0.1, s: 0.8, tall: 0.98, hp: 1.6 }); const w = r(9, 13) * (i % 4 ? 1 : -1); const X = x + nx * w, Z = z + nz * w; if (this.road(X, Z) > 3 && this.free(X, Z, 1.4) && this.near(X, Z) > 5 && R() < 0.8) A('Trenches_Wire', X, Z, yaw + r(-0.2, 0.2), { hp: 0.5 }); if (R() < 0.07) A('Crate_Army_A', x + nx * 0.5, z + nz * 0.5, r(0, 6), { hp: 0.5 }); }
    for (const [cx, cz, rx, rz, n] of WASTE) for (let i = 0; i < n * 0.8; i++) { const a = r(0, 6.28), q = Math.sqrt(R()), x = cx + Math.cos(a) * q * rx, z = cz + Math.sin(a) * q * rz, k = of(['Tree_Dead_Torn_A', 'Tree_Dead_Torn_B', 'Tree_Torn_A', 'Stump_Torn', 'Barricade_Tank', 'Barricade_Tank', 'Trenches_Wire', 'Sandbags_Straight', 'Rock_Large', 'Tree_Dead_Broken']); if (this.road(x, z) < 2 || !this.free(x, z, 1.6) || this.near(x, z) < 3.6 || PLACES.some((p) => Math.hypot(p.x - x, p.z - z) < 10)) continue; const tree = /^Tree_(?!Dead_Broken)/.test(k); A(k, x, z, r(0, 6.28), { solid: tree ? [0.6, 3.2, 0.6] : k === 'Trenches_Wire' ? null : k === 'Tree_Dead_Broken' ? [0.6, 0.6, 5] : true, hp: 1, tree, tag: tree ? 'tree' : 'prop' }); }

    // Fences round the fields, walls along the roads.
    for (const f of this.fields) { const stone = R() < 0.35, n = stone ? 'Fence_Stone' : R() < 0.5 ? 'Fence' : 'Fence_Shrub', K = this.props.kind(n); for (const [u, v, l, a] of [[0, -f.d - 1, f.w, 0], [0, f.d + 1, f.w, 0], [-f.w - 1, 0, f.d, H], [f.w + 1, 0, f.d, H]]) for (let t = -l + K.w / 2; t < l; t += K.w * 1.02) { if (R() < 0.16) continue; const lu = u + (a ? 0 : t), lv = v + (a ? t : 0), x = f.x + lu * f.c + lv * f.s, z = f.z - lu * f.s + lv * f.c; if (Math.abs(x) > HX - 8 || Math.abs(z) > HZ - 8 || this.road(x, z) < 1 || !this.free(x, z, 0.5) || this.near(x, z) < 3) continue; A(n, x, z, f.yaw + a, { solid: [K.w, stone ? 1.15 : K.h * 0.9, Math.max(0.3, K.d)], tall: stone ? 0.78 : 1, hp: stone ? 1.5 : 0.35, tint: stone ? [0.62, 0.57, 0.5] : null }); } }

    dress(this, PLACES, BASES, WASTE);

    // Woods, single trees, bushes and rocks.
    const trees = [['Tree_Oak', 0.8, 1.1], ['Tree_Beech', 0.9, 1.3], ['Tree_Birch', 0.8, 1.15], ['Tree_Spruce', 1.2, 1.9], ['Tree_Fir', 1.2, 1.8], ['Tree_Poplar', 0.9, 1.4]], keep = [...PLACES, ...BASES];
    for (let gz = -HZ + 4; gz < HZ; gz += 6.4) for (let gx = -HX + 4; gx < HX; gx += 6.4) {
      const x = gx + r(-2.6, 2.6), z = gz + r(-2.6, 2.6), g = this.grove(x, z), i = clamp(Math.floor(z + HZ), 0, HZ * 2 - 1) * HX * 2 + clamp(Math.floor(x + HX), 0, HX * 2 - 1), on = R(), big = R(), pickT = R(); if (Math.abs(x) > HX - 3 || Math.abs(z) > HZ - 3 || this.splat[i * 4 + 2] || this.splat[i * 4 + 1] > 90 || this.splat[i * 4 + 3] > 120 || this.roadD[i] < 1.6 || this.wetness(x, z) < 2.4 || this.near(x, z) < 4) continue; const place = keep.some((p) => Math.hypot(p.x - x, p.z - z) < Math.min(p.r * 0.55, 24));
      if (!place && on < g * 0.8 + 0.03 && this.free(x, z, 1.5)) { const w = this.wetness(x, z) < 16, T = w ? trees[pickT < 0.6 ? 5 : 2] : trees[clamp(Math.floor((noise(x / 90, z / 90, 21) * 0.5 + 0.5) * 5 + pickT * 1.6 - 0.8), 0, 4)], c = r(0.78, 1.12); A(T[0], x, z, r(0, 6.28), { s: lerp(T[1], T[2], big), solid: [0.55, 4, 0.55], tree: true, tag: 'tree', hp: 0.95, tint: [c * r(1.9, 2.6), c * 1.25, c * 0.72] }); }
      else if (on > 0.9 - g * 0.2 && this.free(x, z, 1)) { const n = pickT < 0.6 ? 'Bush_Medium' : pickT < 0.84 ? 'Bush_Big' : pickT < 0.93 ? 'Rock_Large' : 'Rock_Sharp', rock = n[0] === 'R'; if (rock && place) continue; A(n, x, z, r(0, 6.28), { s: rock ? r(0.45, 0.9) : r(0.7, 1.15), solid: rock ? true : null, hp: rock ? 4 : 0.4, tint: rock ? [0.5, 0.48, 0.45] : [1.9, 0.98, 0.6] }); }
    }
  }
  /** A fire in an old oil drum: light, smoke and a place to look at. */
  fire(x, z) { if (!this.free(x, z, 0.8)) { x += 3; z += 2; } const y = terrain.at(x, z); this.props.add('Barrel_Old', x, z, 0, { solid: true, hp: 3, tint: [0.4, 0.34, 0.3] }); this.lamps.push({ kind: 'fire', x, y: y + 1.35, z, color: new THREE.Color('#ff8a3c'), reach: 11, power: 34, glow: 0.5, lean: [0, 0] }); }

  /** Places to hide, and how hard every spot is to cross. */
  cover() {
    const L = this.land, n = V(); this.field.bake((x, z) => {
      const w = this.wetness(x, z), slope = L.normal(x, z, n).y, road = this.road(x, z), h = L.at(x, z) - L.base(x, z), deep = L.at(x, z) < WATER - 0.1; if (w < -1 && deep) return 46; return clamp(Math.round((road < 0.2 ? 7 : 10) + (1 - slope) * 26 + (h < -0.6 ? 3 : 0)), 5, 60);
    });
    this.field.findCover(); for (const t of this.dug) if (t.i % 2 === 0) this.field.nook({ x: t.x, z: t.z, nx: 0, nz: 0, any: true, low: true, trench: true }); for (const h of this.holes) if (h.r > 1.5) this.field.nook({ x: h.x, z: h.z, nx: 0, nz: 0, any: true, low: true });
  }

  // --- drawing -----------------------------------------------------------------------------------------------------------
  /** Grime and rain like everywhere else, and a hole wherever something stands between the camera and a soldier. */
  look(instanced) {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide, roughness: 0.86, flatShading: true, envMapIntensity: 0.6 }); staticLook(mat); const first = mat.onBeforeCompile;
    mat.onBeforeCompile = (s) => {
      first(s); s.uniforms.foci = this.foci; s.uniforms.camDir = { value: TO_CAM };
      s.vertexShader = s.vertexShader.replace('varying vec3 wPos;', `varying vec3 wPos; varying float vFt; ${instanced ? '' : 'attribute float foot;'}`).replace('wPos=(modelMatrix*vec4(position,1.)).xyz;', instanced ? 'wPos=(instanceMatrix*vec4(position,1.)).xyz; vFt=position.y*length(instanceMatrix[1].xyz);' : 'wPos=(modelMatrix*vec4(position,1.)).xyz; vFt=foot;');
      s.fragmentShader = s.fragmentShader.replaceAll('wPos.y', 'vFt').replace('varying vec3 wPos;', `varying vec3 wPos; varying float vFt; uniform vec4 foci[${FOCI}]; uniform vec3 camDir;`)
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        float cut=0.; for(int i=0;i<${FOCI};i++){ vec3 r=wPos-foci[i].xyz; float t=dot(r,camDir), d=length(r-camDir*t); cut=max(cut,foci[i].w*smoothstep(.5,1.1,t)*(1.-smoothstep(1.5,2.2,d))); }
        cut*=smoothstep(.45,.9,vFt); if(cut>.5) discard;`).replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.rgb*=1.-.6*smoothstep(.28,.5,cut);');
    };
    mat.customProgramCacheKey = () => `war${instanced}`; return mat;
  }
  /** For the ground: how far left or right of the middle of the road, and which way the furrows of a field run. */
  across(T) {
    const W = HX * 2, H = HZ * 2, best = new Float32Array(W * H).fill(99); for (let i = 0; i < W * H; i++) T[i * 4 + 2] = 128;
    for (const r of this.roads) for (let i = 1; i < r.c.length; i++) { const [x0, z0] = r.c[i - 1], [x1, z1] = r.c[i], l = Math.hypot(x1 - x0, z1 - z0), R = r.w + 3; for (let j = Math.max(0, Math.floor(Math.min(z0, z1) - R + HZ)); j <= Math.min(H - 1, Math.max(z0, z1) + R + HZ); j++) for (let k = Math.max(0, Math.floor(Math.min(x0, x1) - R + HX)); k <= Math.min(W - 1, Math.max(x0, x1) + R + HX); k++) { const x = k + 0.5 - HX, z = j + 0.5 - HZ, d = hit(x, z, x0, z0, x1, z1)[0], q = j * W + k; if (d >= best[q] || d > R) continue; best[q] = d; T[q * 4 + 2] = clamp(128 + (((x - x0) * (z1 - z0) - (z - z0) * (x1 - x0)) / l) * 16, 1, 255); } }
    for (const f of this.fields) { const r = Math.ceil(Math.hypot(f.w, f.d)) + 2; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const u = i * f.c - j * f.s, v = i * f.s + j * f.c, X = Math.floor(f.x + i + HX), Z = Math.floor(f.z + j + HZ); if (Math.abs(u) < f.w + 2 && Math.abs(v) < f.d + 2 && X >= 0 && Z >= 0 && X < W && Z < H) T[(Z * W + X) * 4 + 3] = 128 + f.yaw * 40; } }
  }
  build() {
    const W = HX * 2, H = HZ * 2, shade = new Uint8Array(W * H * 4).fill(255); for (let i = 1; i < shade.length; i += 4) shade[i] = 0; this.across(shade);
    for (const b of this.solids.list) { const tall = Math.min(1, b.h / 1.4), thin = b.tag === 'tree', R = thin ? 2 : 3.2, e = b.r + R; for (let j = Math.max(0, Math.floor(b.z - e + HZ)); j <= Math.min(H - 1, b.z + e + HZ); j++) for (let i = Math.max(0, Math.floor(b.x - e + HX)); i <= Math.min(W - 1, b.x + e + HX); i++) { const x = i + 0.5 - HX - b.x, z = j + 0.5 - HZ - b.z, q = Math.hypot(Math.max(0, Math.abs(x * b.c - z * b.s) - b.hw), Math.max(0, Math.abs(x * b.s + z * b.c) - b.hd)), o = (j * W + i) * 4; shade[o] *= 1 - (thin ? 0.3 : 0.5) * tall * Math.exp(-q / (0.4 + 0.12 * Math.min(8, b.h))); shade[o + 1] = Math.max(shade[o + 1], 255 * (thin ? 0.6 : 0.95) * Math.exp(-q / 1.1)); } }
    const tex = (d) => { const t = new THREE.DataTexture(d, W, H); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; }; this.land.start(this.scene, tex(this.splat), tex(shade));
    const blocks = new Map(); for (const g of this.geo) { g.computeBoundingBox(); const c = g.boundingBox.getCenter(V()), k = `${Math.round(c.x / 48)},${Math.round(c.z / 48)}`; if (!blocks.has(k)) blocks.set(k, []); blocks.get(k).push(g); } this.geo.length = 0; const mat = this.look(false);
    for (const list of blocks.values()) { const m = new THREE.Mesh(mergeGeometries(list), mat); m.castShadow = m.receiveShadow = true; this.scene.add(m); } for (const m of this.spin) { m.material = mat; m.castShadow = true; this.scene.add(m); }
    this.props.build(this.scene, this.look(true)); this.river = river(this.scene, this.course); this.pools = pools(this, this.scene, this.river.material); this.wires = new Wires(this, this.scene); this.grass = new Green(this);
  }
  update(dt, focus, reach) { this.land.near(focus, reach); this.grass.update(focus); this.props.update(dt); this.wires.update(dt); for (const m of this.spin) m.rotation.z += dt * 0.55; }
  mow(c) { this.grass.mow(c); }
  reset() { this.props.reset(); }
}
