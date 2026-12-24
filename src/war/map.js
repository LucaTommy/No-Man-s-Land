import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V, clamp, clamp01, lerp, smooth } from '../math.js';
import { staticLook } from '../look.js';
import { CROP, Green, Wires, dress, pools } from './dressing.js';
import { TO_CAM } from '../player.js';
import { terrain } from '../ground.js';
import { weld, coarse } from '../weld.js';
import { MAP, check } from './maps/index.js';
import { buildCity } from './city.js';
import { decks, hulkModel } from './ship.js';
import { Beacon, coat, topping, twin } from './winter.js';
import { Desert, bodies, cover as sandCover, dressDesert, dunes, grounded } from './desert.js';
import { HIGH, Land, floors, lake, river, sea, noise, hash, seeded, HX, HZ, WATER, GRID } from './land.js';
import { WarSolids, Field } from './field.js';
import { CANYON, arches, core, heap } from './canyon.js';
import { bare, deck, free as shipshape, rims } from './carrier.js';

// Builds a battlefield from its map file. Everything is worked out from those lists with fixed random numbers, so the map is the
// same for everybody, every time. x runs east, z runs south, in metres from the middle.

export const PLACES = MAP.places, BASES = MAP.bases;
const { roads: ROADS, river: COURSE, trenches: TRENCHES, waste: WASTE } = MAP;      // waste: where the shelling has been worst, [x, z, radius x, radius z, craters]
export const DEPTH = 1.15;

const hit = (x, z, x0, z0, x1, z1) => { const dx = x1 - x0, dz = z1 - z0, t = clamp01(((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz || 1)); return [Math.hypot(x - x0 - dx * t, z - z0 - dz * t), t]; };
/** A line through the points with its corners rounded off, one point every few metres. */
function curve(pts, step = 4) { const c = new THREE.CatmullRomCurve3(pts.map(([x, z]) => V(x, 0, z)), false, 'centripetal'), n = Math.max(2, Math.round(c.getLength() / step)); return c.getSpacedPoints(n).map((p) => [p.x, p.z]); }

/** A road that says itself how high it lies at some of its points ([x, z, y]): the heights in between, written into `S`. */
function graded(r, S) { let from = 0; const L = []; for (const [x, z, y] of r.p) { let b = from, bd = 1e9; for (let i = from; i < r.c.length; i++) { const d = Math.hypot(r.c[i][0] - x, r.c[i][1] - z); if (d < bd) { bd = d; b = i; } if (d > bd + 60) break; } from = b; L.push([b, y]); } for (let n = 1; n < L.length; n++) { const [a, p] = L[n - 1], [b, q] = L[n]; for (let i = a; i <= b; i++) { const k = (i - a) / Math.max(1, b - a); if (p !== undefined && q !== undefined) S[i] = lerp(p, q, k); else if (p !== undefined) S[i] = lerp(p, S[i], smooth(k * 1.5)); else if (q !== undefined) S[i] = lerp(S[i], q, smooth(k * 1.5 - 0.5)); } } }

const FOCI = 14;

/** Things that can be blown away, drawn many at a time: one drawing per kind and 64 m square. */
class Props {
  constructor(src, solids, field) { this.src = src; this.solids = solids; this.field = field; this.kinds = {}; this.all = []; this.groups = new Map(); this.grid = new Map(); this.cells = new Map(); this.heaps = []; this.high = false; }
  kind(name) {
    const src = this.src[name]; if (!src) throw new Error(`No piece called ${name}`); if (this.kinds[name]) return this.kinds[name]; src.updateWorldMatrix(true, true); const inv = src.matrixWorld.clone().invert(), parts = [];
    src.traverse((o) => {
      if (!o.isMesh) return; const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k); g.morphAttributes = {}; g.applyMatrix4(inv.clone().multiply(o.matrixWorld));
      const c = o.material.color.clone(), n = g.attributes.position.count; if (c.g > c.r * 2.4 && c.g > c.b * 2.4 && /^(Tree|Bush|Fence|Shrub|Corn|Sun)/.test(name)) c.setRGB(0.046, 0.142, 0.038); else if (/^Tree_(Fir|Spruce|Conifer)_Snow/.test(name) && c.r > 0.6) c.setRGB(0.03, 0.095, 0.045); else if (name === 'Corn_Plant' && c.r > 0.9) c.setRGB(0.42, 0.28, 0.05); const  a = new Uint8Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = clamp(c.r, 0, 1) * 255; a[i * 3 + 1] = clamp(c.g, 0, 1) * 255; a[i * 3 + 2] = clamp(c.b, 0, 1) * 255; } g.setAttribute('color', new THREE.BufferAttribute(a, 3, true)); parts.push(g);
    });
    const geo = mergeGeometries(parts); geo.computeBoundingBox(); const b = geo.boundingBox;
    // Some houses were modelled beside their own origin: put them in the middle, where their collision box is.
    if (/^(House|Building|Farm_House|Church|Bunker|Military_Tent|Tent)/.test(name)) { geo.translate(-(b.max.x + b.min.x) / 2, 0, -(b.max.z + b.min.z) / 2); geo.computeBoundingBox(); b.copy(geo.boundingBox); }
    return (this.kinds[name] = { name, geo, w: b.max.x - b.min.x, h: b.max.y, d: b.max.z - b.min.z });
  }
  /** `solid`: [w, h, d], true for its own size, or nothing. `hp`: how much of a blast it takes. */
  add(name, x, z, yaw = 0, o = {}) {
    if (MAP.snow) { [name, o] = twin(name, o); if (!name) return {}; }
    const K = this.kind(name), s = o.s || 1, sx = s * (o.wide || 1), sy = s * (o.tall || 1), y = (o.at ?? terrain.at(x, z)) + (o.y || 0), P = { name, x, y, z, yaw, sx, sy, hp: o.hp ?? 1, tint: o.tint, tree: !!o.tree, dust: o.dust, car: !!o.car, burnt: !!o.burnt, burnt0: !!o.burnt, hp0: o.hp ?? 1 };
    if (o.solid) { const S = o.solid === true ? [K.w * sx * 0.92, K.h * sy, K.d * sx * 0.92] : o.solid; P.b = this.solids.put(x, z, S[0], S[2], S[1], yaw, y, o.tag || 'prop'); P.b.soft = true; P.b.prop = P; const m = !o.y && !/Barricade/.test(name) && MASS.find(([re]) => re.test(name))?.[1]; if (m) Object.assign(P, { mob: true, mass: m, vx: 0, vz: 0, vy: 0, h: 0, w: 0 }); }
    this.all.push(P); const k = `${Math.floor(x / 64)},${Math.floor(z / 64)}`, g = `${k},${name}`; if (!this.groups.has(g)) this.groups.set(g, []); this.groups.get(g).push(P); if (!this.grid.has(k)) this.grid.set(k, []); this.grid.get(k).push(P); return P;
  }
  build(scene, mat) {
    const tint = new THREE.Color(), shared = {}; for (const list of this.groups.values()) {
      const m = new THREE.InstancedMesh((shared[list[0].name] ||= weld(this.kinds[list[0].name].geo)), mat, list.length); list.forEach((P, i) => { P.m = m; P.i = i; this.set(P); m.setColorAt(i, P.tint ? tint.setRGB(...P.tint) : tint.setRGB(1, 1, 1)); });
      m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); m.boundingSphere.radius += 8; m.name = list[0].name; if (/^Rubble/.test(m.name) && m.geometry.index.count > 900) { m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox; m.geometry.rough ||= coarse(m.geometry, Math.max(b.max.y - b.min.y, b.max.x - b.min.x) / 16); this.heaps.push({ m, fine: m.geometry, rough: m.geometry.rough }); } m.matrixAutoUpdate = false; const a = list[0], cx = Math.floor(a.x / 64), cz = Math.floor(a.z / 64), k = `${cx},${cz}`; let C = this.cells.get(k); if (!C) { C = { x: cx * 64 + 32, z: cz * 64 + 32, on: false, g: new THREE.Group() }; C.g.matrixAutoUpdate = false; this.cells.set(k, C); } C.g.add(m);
    }
    this.scene = scene;
    this.still = this.all.length; this.falling = []; this.fell = []; this.moving = []; this.on ||= {};              // fell: everything that came down this round, for whoever joins later
  }
  /** From high up rubble is drawn with a simpler shape: every stone in it is smaller than a dot on the screen. */
  above(d) { const high = d > (this.high ? 135 : 150); if (high === this.high) return; this.high = high; for (const L of this.heaps) L.m.geometry = high ? L.rough : L.fine; }
  /** Only the squares around the camera are part of the scene, brought in before you see them and kept a while after; with thousands of pieces, even skipping the rest takes time. */
  around(p, reach) { for (const C of this.cells.values()) { const on = Math.hypot(Math.max(0, Math.abs(p.x - C.x) - 32), Math.max(0, Math.abs(p.z - C.z) - 32)) < reach + (C.on ? 44 : 20); if (on !== C.on) { C.on = on; if (on) this.scene.add(C.g); else this.scene.remove(C.g); } } }
  set(P, lean = P.lean || 0, dir = P.dir || 0) {
    const q = Props.q.setFromAxisAngle(Props.up, P.yaw); if (lean) q.premultiply(Props.q2.setFromAxisAngle(Props.ax.set(Math.cos(dir), 0, -Math.sin(dir)), lean));
    Props.o.compose(Props.p.set(P.x, P.y + (P.lift || 0), P.z), q, Props.s.set(P.sx, P.sy, P.sx)); if (P.gone) Props.o.makeScale(0, 0, 0); P.m.setMatrixAt(P.i, Props.o); P.m.instanceMatrix.needsUpdate = true;
  }
  near(x, z, r, fn) { for (let j = Math.floor((z - r) / 64); j <= Math.floor((z + r) / 64); j++) for (let i = Math.floor((x - r) / 64); i <= Math.floor((x + r) / 64); i++) for (const P of this.grid.get(`${i},${j}`) || []) if (!P.gone && Math.hypot(P.x - x, P.z - z) < r) fn(P); }
  /** Trees topple away from a blast, everything else comes apart. */
  blast(x, z, r, power, shatter) {
    this.near(x, z, r + 2.5, (P) => {
      const K = this.kinds[P.name], d = Math.max(0, Math.hypot(P.x - x, P.z - z) - (P.tree ? 0.3 : Math.max(K.w, K.d) * P.sx * 0.4)); if (P.down || d > r) return; if (P.hp > power * (1 - (d / r) * 0.6)) { if (P.mob) { const l = Math.hypot(P.x - x, P.z - z) || 1, k = Math.min(10, (power / (P.mass * 40)) * (1 - d / r)); if (k > 0.5) this.kick(P, ((P.x - x) / l) * k, ((P.z - z) / l) * k); } return; }
      const away = () => { const l = Math.hypot(P.x - x, P.z - z) || 1, k = Math.min(14, (power / (P.mass * 30)) * (1 - d / r)); this.kick(P, ((P.x - x) / l) * k, ((P.z - z) / l) * k, (Math.random() - 0.5) * k * 0.4); };
      if (P.car) { this.char(P); away(); return; }                       // a car burns out and is thrown
      if (P.b) { P.b.on = false; this.field.stamp(P.b); P.b.on = false; } this.fell.push(this.all.indexOf(P)); if (P.tree) { P.down = true; this.falling.push({ P, t: 0, dir: Math.atan2(P.x - x, P.z - z) }); } else { P.gone = true; this.set(P); shatter?.(P, K); }
    });
  }
  // Things that move when hit: cars, barriers, bins, benches, crates. They have a weight in tonnes; what hits them shares its
  // momentum by weight, they slide to a stop on the ground, bounce off walls, knock into each other and hurt whoever is in the way.
  // Friends online are told in the same list as what fell: [i, 1] a car burnt out, [i, x, z, yaw] where something came to rest.
  paint(P, c) { P.m.setColorAt(P.i, Props.c.setRGB(...c)); P.m.instanceColor.needsUpdate = true; }
  char(P, tell = true) { if (P.burnt || P.gone) return; P.burnt = true; P.hp = Math.max(P.hp, 8); this.paint(P, [0.2, 0.18, 0.17]); if (tell) this.fell.push([this.all.indexOf(P), 1]); }
  /** A push: a change of speed in m/s, a spin, a hop when it is hard. */
  kick(P, dvx, dvz, w = 0, by = null) {
    if (P.gone || !P.mob) return; P.home ||= { x: P.x, z: P.z, yaw: P.yaw, y: P.y }; P.vx += dvx; P.vz += dvz; P.w = clamp(P.w + w, -5, 5); if (by) P.by = by;
    const q = Math.hypot(dvx, dvz); if (q > 9) P.vy = Math.max(P.vy, Math.min(3.5, (q - 9) * 0.28)); if (!P.moving) { P.moving = true; P.m.frustumCulled = false; this.moving.push(P); }
  }
  /** Moved over by `dx, dz` right now, so whatever pushes it does not sink into it. */
  nudge(P, dx, dz) { if (P.gone || !P.mob) return; P.home ||= { x: P.x, z: P.z, yaw: P.yaw, y: P.y }; P.x += dx; P.z += dz; this.set(P); this.box(P); }
  box(P) { const b = P.b; if (!b) return; b.on = false; this.field.stamp(b); this.solids.move(b, P.x, P.z, P.yaw, P.y); b.on = true; this.field.stamp(b); }
  place(P, x, z, yaw) { P.home ||= { x: P.x, z: P.z, yaw: P.yaw, y: P.y }; P.x = x; P.z = z; P.yaw = yaw; P.y = terrain.at(x, z); P.lean = P.lift = 0; this.set(P); this.box(P); }
  step(dt) {
    this.moving = this.moving.filter((P) => {
      if (P.gone) return (P.moving = false);
      let sp = Math.hypot(P.vx, P.vz);
      if (P.h > 0 || P.vy > 0) { P.vy -= 22 * dt; P.h += P.vy * dt; if (P.h <= 0) { P.h = 0; P.vy = P.vy < -4 ? -P.vy * 0.2 : 0; } }
      else if (sp > 0) { const k = Math.max(0, sp - (P.mass < 0.3 ? 5 : 7.5) * dt) / sp; P.vx *= k; P.vz *= k; sp *= k; }      // tyres and steel scraping on the street
      P.w *= Math.exp(-(P.h > 0 ? 0.3 : 3.5) * dt); let x = P.x + P.vx * dt, z = P.z + P.vz * dt; const me = P.b, r = Math.min(me.hw, me.hd) * 1.05;
      for (const b of this.solids.near(x, z, r + 1)) {
        if (b === me || b.vehicle || P.h > b.y + b.h) continue; const rx = x - b.x, rz = z - b.z; if (rx * rx + rz * rz > (b.r + r) ** 2) continue;
        const lx = rx * b.c - rz * b.s, lz = rx * b.s + rz * b.c, ex = lx - clamp(lx, -b.hw, b.hw), ez = lz - clamp(lz, -b.hd, b.hd), d = Math.hypot(ex, ez); if (d >= r) continue;
        let nx, nz, deep; if (d > 1e-4) { nx = ex / d; nz = ez / d; deep = r - d; } else { const ax = b.hw - Math.abs(lx), az = b.hd - Math.abs(lz); if (ax < az) { nx = Math.sign(lx || 1); nz = 0; deep = ax + r; } else { nx = 0; nz = Math.sign(lz || 1); deep = az + r; } }
        const gx = nx * b.c + nz * b.s, gz = -nx * b.s + nz * b.c, Q = b.prop;
        if (Q?.mob && !Q.gone) {                                    // into another car: it takes some of the speed along
          const u = -((P.vx - Q.vx) * gx + (P.vz - Q.vz) * gz); if (u > 0) { const J = (1.3 * u * P.mass * Q.mass) / (P.mass + Q.mass); P.vx += (gx * J) / P.mass; P.vz += (gz * J) / P.mass; this.kick(Q, (-gx * J) / Q.mass, (-gz * J) / Q.mass, 0, P.by); if (u > 3) this.on.bang?.(Q, u); }
          const k = Q.mass / (P.mass + Q.mass); x += gx * deep * k; z += gz * deep * k; this.nudge(Q, -gx * deep * (1 - k), -gz * deep * (1 - k)); continue;
        }
        if (Q && !Q.tree && !Q.mob && Q.hp < 2 && sp > 6 && P.mass > 0.5) { const K = this.flatten(Q, P.vx, P.vz); if (K) this.on.smash?.(Q, K, P); P.vx *= 0.85; P.vz *= 0.85; continue; }      // a lamp post goes down with it
        const into = P.vx * gx + P.vz * gz; if (into < 0) { P.vx -= 1.3 * into * gx; P.vz -= 1.3 * into * gz; P.vx *= 0.75; P.vz *= 0.75; P.w += into * 0.15; if (into < -3) this.on.bang?.(P, -into); } x += gx * deep; z += gz * deep;      // a wall: off it, slower
      }
      P.x = x; P.z = z; P.yaw += P.w * dt; P.y = terrain.at(x, z); P.lift = P.h; P.lean = Math.min(0.22, P.h * 0.15); P.dir = Math.atan2(P.vz, -P.vx); this.set(P); this.box(P);
      if (sp > 4 && P.mass > 0.3) this.on.hit?.(P, sp);
      if (sp < 0.05 && P.h === 0 && P.vy === 0 && Math.abs(P.w) < 0.05) { P.vx = P.vz = P.w = 0; P.lean = P.lift = 0; P.moving = false; this.set(P); this.fell.push([this.all.indexOf(P), Math.round(P.x * 10) / 10, Math.round(P.z * 10) / 10, Math.round(P.yaw * 100) / 100]); return false; }
      return true;
    });
  }
  /** Run over: a tree falls the way the vehicle goes, the rest is crushed. */
  flatten(P, fx, fz) { if (P.gone || P.down) return null; this.fell.push(this.all.indexOf(P)); if (P.b) { P.b.on = false; this.field.stamp(P.b); } if (P.tree) { P.down = true; this.falling.push({ P, t: 0.5, dir: Math.atan2(fx, fz) }); } else { P.gone = true; this.set(P); } return this.kinds[P.name]; }
  update(dt) { if (this.moving.length) this.step(dt); this.falling = this.falling.filter((f) => { f.t += dt; const u = Math.min(1, f.t / 1.5), lean = (Math.PI / 2 - 0.06) * u * u * u + (u >= 1 ? 0 : 0.06 * Math.sin(f.t * 9) * (1 - u)); this.set(f.P, lean, f.dir); return u < 1; }); }
  reset() {
    for (const P of this.all) if (P.mob && (P.home || P.burnt !== !!P.burnt0)) {      // back where they were, as they were
      if (P.home) { P.x = P.home.x; P.z = P.home.z; P.yaw = P.home.yaw; P.y = P.home.y; P.home = null; } P.vx = P.vz = P.vy = P.h = P.w = 0; P.lean = P.lift = 0; P.moving = false;
      if (P.burnt !== !!P.burnt0) { P.burnt = !!P.burnt0; P.hp = P.hp0; this.paint(P, P.burnt ? [0.5, 0.45, 0.42] : P.tint || [1, 1, 1]); } this.box(P); this.set(P);
    } this.moving.length = 0;
    this.fell = []; for (const P of this.all) if (P.wait) { if (!P.gone) { P.gone = true; this.set(P); if (P.b) { P.b.on = false; this.field.stamp(P.b); } } } else if (P.gone || P.down) { P.gone = P.down = false; if (P.b) { P.b.on = true; this.field.stamp(P.b); } this.set(P); } this.falling.length = 0; }
}
/** What a thing weighs, in tonnes, if it can be pushed at all. */
const MASS = [[/^Car_Truck_Tanker/, 12], [/^Car_Truck_Cargo|^Military_Truck/, 5], [/^Car_/, 1.3], [/^Bus_/, 11], [/^Firetruck/, 13], [/^Barrier_Concrete/, 2.4], [/^Barrier/, 0.15], [/^Trash_Can/, 0.05], [/^Bench/, 0.09], [/^Crate_Box/, 0.06], [/^Crate/, 0.14], [/^Barrel/, 0.12], [/^Hot_Dog/, 0.3]];
Props.c = new THREE.Color(); Props.q = new THREE.Quaternion(); Props.q2 = new THREE.Quaternion(); Props.up = V(0, 1, 0); Props.ax = V(); Props.o = new THREE.Matrix4(); Props.p = V(); Props.s = V();

/** Signed distance to the shore, on the grid: [with the lagoon and the ponds as water, the open sea only]. Above 0 is land. Worked out every
 * 8 m and smoothed down to the grid: a shore is smooth enough for that. */
function shore(MX, MZ, STEP) {
  const C = 8, cx = Math.round((HX * 2) / C) + 1, cz = Math.round((HZ * 2) / C) + 1, s = new Float32Array(cx * cz), o = new Float32Array(cx * cz), land = [MAP.coast, ...(MAP.islands || [])], ponds = MAP.ponds || [];
  const inn = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [ax, az] = P[i], [bx, bz] = P[j]; if (az > z !== bz > z && x < ax + ((bx - ax) * (z - az)) / (bz - az)) c = !c; } return c; };
  const dist = (P, x, z) => { let m = 1e9; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [ax, az] = P[j], [bx, bz] = P[i], dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz, t = l ? clamp(((x - ax) * dx + (z - az) * dz) / l, 0, 1) : 0; m = Math.min(m, Math.hypot(x - ax - dx * t, z - az - dz * t)); } return m; };
  for (let j = 0; j < cz; j++) for (let i = 0; i < cx; i++) {
    const x = i * C - HX, z = j * C - HZ, k = j * cx + i, on = land.some((P) => inn(P, x, z)), d = Math.min(...land.map((P) => dist(P, x, z))), pd = ponds.length ? Math.min(...ponds.map((P) => dist(P, x, z))) : 1e9;
    o[k] = on ? d : -d; s[k] = !on ? -d : ponds.some((P) => inn(P, x, z)) ? -pd : Math.min(d, pd);
  }
  const S = new Float32Array(MX * MZ), O = new Float32Array(MX * MZ), up = (A, x, z) => { const u = clamp((x + HX) / C, 0, cx - 1.001), v = clamp((z + HZ) / C, 0, cz - 1.001), i = u | 0, j = v | 0, f = u - i, g = v - j, k = j * cx + i; return (A[k] * (1 - f) + A[k + 1] * f) * (1 - g) + (A[k + cx] * (1 - f) + A[k + cx + 1] * f) * g; };
  for (let j = 0; j < MZ; j++) for (let i = 0; i < MX; i++) { const x = i * STEP - HX, z = j * STEP - HZ; S[j * MX + i] = up(s, x, z); O[j * MX + i] = up(o, x, z); }
  return [S, O];
}

/** Whatever stood under water carries it: dark, green and slimy up to a line that runs through the whole town at one height. */
function soaked(mat, instanced) {
  const first = mat.onBeforeCompile; mat.onBeforeCompile = (s) => {
    first(s); s.vertexShader = s.vertexShader.replace('varying float vFt;', 'varying float vFt, vHigh;').replace('vFt=', 'vHigh=wPos.y; vFt='); s.fragmentShader = s.fragmentShader.replace('varying float vFt;', 'varying float vFt, vHigh;')
      .replace('#include <roughnessmap_fragment>', `{ float a=texture2D(noiseT,wPos.xz*.11).g, b=texture2D(noiseT,vec2(wPos.x+wPos.z,vHigh)*.45).r, k=smoothstep(${(HIGH + 0.25).toFixed(2)},${(HIGH - 0.2).toFixed(2)},vHigh+(a-.5)*.35); vec3 c=diffuseColor.rgb; float low=1.-clamp(vHigh/${HIGH.toFixed(2)},0.,1.); c=mix(c,vec3(dot(c,vec3(.33)))*vec3(.5,.47,.36),k*.82); c=mix(c,vec3(.085,.09,.05)*(.75+.5*b),k*smoothstep(.1,1.,low+(b-.5)*.35)*.8); c=mix(c,vec3(.42,.4,.32),(1.-smoothstep(.0,.16,abs(vHigh-${(HIGH + 0.12).toFixed(2)}+(a-.5)*.25)))*.35); diffuseColor.rgb=c; }\n#include <roughnessmap_fragment>`);
  };
}

export class WarMap {
  constructor(scene, file, cars = null) {
    this.scene = scene; this.src = {}; file.scene.traverse((o) => { if (o.name.startsWith('P_')) this.src[o.name.slice(2)] = o; }); if (cars) for (const n of ['Tiger', 'Sherman']) { const g = new THREE.Group(); cars.scene.traverse((o) => { if (!o.name.startsWith(n) || /_Link|Track/.test(o.name) || !o.isMesh && !o.children.some((c) => c.isMesh)) return; const c = o.clone(); g.add(c); if (/Turret|Gun/.test(o.name)) { c.rotation.y += 0.5; c.position.y -= 0.1; } }); this.src[`Wreck_${n}`] = g; }
    check(MAP, this.src); this.solids = new WarSolids(); this.field = new Field(this.solids); this.land = new Land(); if (MAP.ship || MAP.piers || MAP.hulks || MAP.carrier) this.land.floors = floors(decks(this)); this.barrels = []; this.lamps = []; this.shadow = 108; this.geo = []; this.houses = []; this.spin = [];
    this.roads = ROADS.map((r) => ({ ...r, c: curve(r.p) })); this.course = curve(COURSE, 5).map(([x, z], i, a) => { const p = a[Math.max(0, i - 1)], q = a[Math.min(a.length - 1, i + 1)], l = Math.hypot(q[0] - p[0], q[1] - p[1]), u = i / (a.length - 1) * (COURSE.length - 1), k = Math.min(COURSE.length - 2, u | 0); return [x, z, lerp(COURSE[k][2], COURSE[k + 1][2], u - k), -(q[1] - p[1]) / l, (q[0] - p[0]) / l]; });
    this.foci = { value: [...Array(FOCI)].map(() => new THREE.Vector4(0, -99, 0, 0)) }; this.props = new Props(this.src, this.solids, this.field);
    this.shape(); this.land.rule(); this.cut(); this.paint(); this.fill(); this.land.settle(); this.cover();
  }

  // --- the lie of the land ---------------------------------------------------------------------------------------------
  shape() {
    const { MX, MZ, STEP } = GRID, M = new Float32Array(MX * MZ), P = [...PLACES, ...BASES], wild = (x, z) => { let h = MAP.hills.base; for (const [wide, high, a, b, n] of MAP.hills.waves) h += high * noise(x / wide + a, z / wide + b, n); return h; };
    for (const p of P) p.h = p.lay ?? clamp(wild(p.x, p.z) * 0.35 + 2.6 + p.up, 1, 14);
    const D = (this.water = new Float32Array(MX * MZ).fill(99)), near = (pts, r, fn) => { for (let i = 1; i < pts.length; i++) { const [x0, z0] = pts[i - 1], [x1, z1] = pts[i]; for (let j = Math.max(0, Math.floor((Math.min(z0, z1) - r + HZ) / STEP)); j <= Math.min(MZ - 1, Math.ceil((Math.max(z0, z1) + r + HZ) / STEP)); j++) for (let k = Math.max(0, Math.floor((Math.min(x0, x1) - r + HX) / STEP)); k <= Math.min(MX - 1, Math.ceil((Math.max(x0, x1) + r + HX) / STEP)); k++) { const [d, t] = hit(k * STEP - HX, j * STEP - HZ, x0, z0, x1, z1); if (d < r) fn(j * MX + k, d, i - 1 + t); } } };
    near(this.course, 64, (k, d, t) => { const w = this.course[Math.round(t)][2]; D[k] = Math.min(D[k], d - w); });
    this.riverD = D.slice(); let O = null; if (MAP.coast) { const [S2, O2] = MAP.harbour ? [0, 1].map(() => Float32Array.from({ length: MX * MZ }, (_, k) => MAP.harbour.dry((k % MX) * STEP - HX, Math.floor(k / MX) * STEP - HZ, noise))) : shore(MX, MZ, STEP); this.sea = S2; O = O2; for (let k = 0; k < D.length; k++) D[k] = Math.min(D[k], S2[k]); }   // the sea, the lagoon and the ponds
    for (let j = 0; j < MZ; j++) for (let i = 0; i < MX; i++) {
      const x = i * STEP - HX, z = j * STEP - HZ, k = j * MX + i; let h = Math.max(wild(x, z), 0.4 + 0.12 * wild(x, z)); if (MAP.desert) h += dunes(x, z);
      if (O) { for (const [a, b, rx, rz, q] of MAP.rise || []) { const t = ((x - a) / rx) ** 2 + ((z - b) / rz) ** 2; if (t < 1) h += q * smooth(1 - t) * (0.75 + 0.5 * noise(x / 34, z / 34, 9)); }      // hills, and a ridge where the land runs off the map
        const e = Math.min(HX - Math.abs(x), HZ - Math.abs(z)); if (e < 70 && O[k] > 30) h += 11 * smooth(1 - e / 70) * smooth((O[k] - 30) / 40) * (0.7 + 0.6 * noise(x / 40, z / 40, 19)); }
      for (const [a, b, rx, rz, q] of MAP.lift || []) { const t = ((x - a) / rx) ** 2 + ((z - b) / rz) ** 2; if (t < 1) h += q * smooth((1 - t) * 1.5); }
      for (const p of P) { if (p.afloat || p.soft) continue; const d = Math.hypot(x - p.x, z - p.z), flat = p.r * 1.05; if (d < flat + 62) h = lerp(h, p.h + 0.25 * noise(x / 22, z / 22, 5), 1 - smooth((d - flat * 0.8) / (flat * 0.2 + 60))); }
      for (const [a, b, r] of MAP.marsh || []) { const d = Math.hypot(x - a, z - b); if (d < r) h = lerp(h, WATER + 0.1 + 0.6 * (noise(x / 9, z / 9, 17) - 0.5), smooth(1.2 - (d / r) * 1.2)); }      // flats at the river mouth, half water
      const w = D[k]; if (w < 60) { h = lerp(Math.min(h, 0.5), h, smooth((w - 5) / 50)); h = lerp(-1.3, h, smooth((w + 4.5) / 7.5)); } if (O && O[k] < -6) h = Math.min(h, lerp(-1.3, MAP.naval ? -8.5 : -4.6, smooth((-O[k] - 6) / (MAP.naval ? 60 : 36))));
      for (const [a0, b0, a1, b1, sw] of MAP.shoals || []) { const dx = a1 - a0, dz = b1 - b0, t = clamp(((x - a0) * dx + (z - b0) * dz) / (dx * dx + dz * dz), 0, 1), d = Math.hypot(x - a0 - dx * t, z - b0 - dz * t); if (d < sw) h = Math.max(h, lerp(WATER + 0.55 + 0.12 * noise(x / 14, z / 14, 23), h, smooth((d - sw * 0.38) / (sw * 0.62)))); }      // causeways: dry sand and rock between the islands, boats go round
      for (const [a, b, r] of MAP.fords || []) { const d = Math.hypot(x - a, z - b); if (d < r) h = Math.max(h, lerp(-0.96, h, smooth((d / r - 0.55) / 0.45))); }      // shallow enough to run through, too deep for anything with an engine
      M[k] = h;
    }
    if (MAP.lake) for (let j = 0; j < MZ; j++) for (let i = 0; i < MX; i++) { const k = j * MX + i; M[k] = MAP.lake.mould(i * STEP - HX, j * STEP - HZ, M[k], noise); }      // the bed of the lake, the dams and the islands
    if (MAP.peak) for (let j = 0; j < MZ; j++) for (let i = 0; i < MX; i++) { const k = j * MX + i; M[k] = MAP.peak.mould(i * STEP - HX, j * STEP - HZ, M[k], noise); }      // a mountain
    if (MAP.harbour) for (let j = 0; j < MZ; j++) for (let i = 0; i < MX; i++) { const k = j * MX + i, x = i * STEP - HX, z = j * STEP - HZ; M[k] = MAP.harbour.mould(x, z, M[k], noise); if (deck(x, z)) D[k] = 99; }      // a harbour, and a ship's deck over it, where it is dry
    // Roads take the bumps out of the ground and cross the river on bridges.
    const at = (x, z) => { const u = clamp((x + HX) / STEP, 0, MX - 1.01), v = clamp((z + HZ) / STEP, 0, MZ - 1.01), i = u | 0, j = v | 0, f = u - i, g = v - j, k = j * MX + i; return (M[k] * (1 - f) + M[k + 1] * f) * (1 - g) + (M[k + MX] * (1 - f) + M[k + MX + 1] * f) * g; };
    this.bridges = []; for (const r of this.roads) {
      const H = r.c.map(([x, z]) => Math.max(MAP.lake ? 0.05 : 0.35, at(x, z))), S = H.map((_, i) => { let s = 0, n = 0; for (let k = -5; k <= 5; k++) if (H[i + k] !== undefined) { s += H[i + k]; n++; } return s / n; }); if (r.p.some((p) => p.length > 2)) graded(r, S); const best = new Float32Array(MX * MZ).fill(99), to = new Float32Array(MX * MZ);
      near(r.c, r.w + 9, (k, d, t) => { if (d < best[k]) { best[k] = d; const i = t | 0; to[k] = lerp(S[i], S[Math.min(S.length - 1, i + 1)], t - i); } });
      for (let k = 0; k < best.length; k++) if (best[k] < 99 && D[k] > 4) M[k] = lerp(to[k], M[k], smooth((best[k] - r.w) / 8));
      for (let i = 1; i < r.c.length; i++) for (let j = 1; j < this.course.length; j++) { const [ax, az] = r.c[i - 1], [bx, bz] = r.c[i], [cx, cz] = this.course[j - 1], [dx, dz] = this.course[j], q = (bx - ax) * (dz - cz) - (bz - az) * (dx - cx); if (Math.abs(q) < 1e-6) continue; const t = ((cx - ax) * (dz - cz) - (cz - az) * (dx - cx)) / q, u = ((cx - ax) * (bz - az) - (cz - az) * (bx - ax)) / q; if (t >= 0 && t < 1 && u >= 0 && u < 1) this.bridges.push({ x: ax + (bx - ax) * t, z: az + (bz - az) * t, yaw: Math.atan2(-(bz - az), bx - ax), w: r.w + 0.9, l: this.course[j][2] + 5 }); }
    }
    if (MAP.pit) { const { x: a, z: b, r, h, open } = MAP.pit; for (let j = 0; j < MZ; j++) for (let i = 0; i < MX; i++) { const x = i * STEP - HX, z = j * STEP - HZ, d = Math.hypot(x - a, z - b), k = j * MX + i; if (d > r + 34) continue; const off = Math.abs(((Math.atan2(z - b, x - a) - open + 9.42478) % 6.28319) - 3.14159), wall = smooth((off - 0.42) / 0.3); M[k] = Math.min(M[k], lerp(lerp(h, M[k], smooth((d - r) / 34)), lerp(h, M[k], smooth((d - r) / 7)), wall)); } }      // a quarry: a flat floor, steep walls, open to one side
    if (CANYON) { const near_ = new Float32Array(MX * MZ).fill(99); for (const r of this.roads) near(r.c, r.w + 60, (k, d) => { near_[k] = Math.min(near_[k], d - r.w); }); heap(M, near_); }
    if (MAP.peak) this.sheer(M); this.land.raise(M); this.land.flat = this.land.h; this.wild = wild; if (MAP.carrier) rims(this);
  }
  /** A mountain: which squares of the grid are too steep, 1 for anything on wheels or tracks, 2 for people too. Worked out before anything digs into it. */
  sheer(M) {
    const { MX, MZ, STEP } = GRID, S = (this.steep = new Uint8Array(MX * MZ)); for (let j = 1; j < MZ - 1; j++) for (let i = 1; i < MX - 1; i++) { const k = j * MX + i, g = Math.hypot(M[k + 1] - M[k - 1], M[k + MX] - M[k - MX]) / (2 * STEP); S[k] = g > 0.92 ? 2 : g > 0.44 ? 1 : 0; }
    const drive = new Uint8Array(MX * MZ); for (const r of this.roads) if (!r.foot) for (const [x, z] of r.c) for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) drive[(Math.round((z + HZ) / STEP) + b) * MX + Math.round((x + HX) / STEP) + a] = 1;
    for (const r of this.roads) if (r.foot) for (const [x, z] of r.c) for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) { const i = Math.round((x + HX) / STEP) + a, j = Math.round((z + HZ) / STEP) + b, k = j * MX + i, g = Math.hypot(M[k + 1] - M[k - 1], M[k + MX] - M[k - MX]) / (2 * STEP); if (g > 0.2 && !S[k] && !drive[k]) S[k] = 1; }      // paths are for boots
    const at = (x, z) => S[clamp(Math.round((z + HZ) / STEP), 0, MZ - 1) * MX + clamp(Math.round((x + HX) / STEP), 0, MX - 1)]; this.cliff = (x, z) => at(x, z) === 2; this.moat = (x, z) => at(x, z) > 0;
  }
  /** Distance to the river bank; below 0 is in the water. */
  /** Out at sea, too deep to wade: soldiers and vehicles turn back. */
  deep(x, z) { return MAP.lake ? MAP.lake.behind(x, z) : this.land.at(x, z) < -1.75; }
  wetness(x, z) { const { MX, STEP } = GRID; return this.water[clamp(Math.round((z + HZ) / STEP), 0, GRID.MZ - 1) * MX + clamp(Math.round((x + HX) / STEP), 0, MX - 1)]; }

  /** Bridges, trenches and the craters of the weeks before. */
  cut() {
    const L = this.land; for (const b of this.bridges) { const c = Math.cos(b.yaw), s = Math.sin(b.yaw), top = Math.max(L.at(b.x + c * b.l * 1.25, b.z - s * b.l * 1.25), L.at(b.x - c * b.l * 1.25, b.z + s * b.l * 1.25), 0.45) + 0.25; b.y = top; L.each(b.x, b.z, b.l + 7, (k, x, z) => { const dx = x - b.x, dz = z - b.z, u = dx * c - dz * s, v = dx * s + dz * c; if (Math.abs(v) <= b.w + 0.26) L.h[k] = lerp(top, L.h[k], smooth((Math.abs(u) - b.l) / 5.5)); }); }
    L.flat = L.h.slice(); L.base = (x, z) => L.grid(L.flat, x, z); terrain.base = L.base; this.lines = TRENCHES.map((t) => curve(t, 1.6)); const road = (x, z) => this.road(x, z);
    this.dug = []; for (const line of this.lines) line.forEach(([x, z], i) => { if (road(x, z) < 1.8) return; this.dug.push({ x, z, i, line }); });
    for (const { x, z } of this.dug) L.each(x, z, 3.1, (k, px, pz, d) => { const deep = -DEPTH * smooth((1.75 - d) / 0.85), was = L.h[k] - L.flat[k]; if (d < 1.75 && deep < was) { L.h[k] = L.flat[k] + deep; L.cut[k] = Math.max(L.cut[k], 210 * smooth((1.9 - d) / 0.4)); } else if (d >= 1.75 && was >= 0) { L.h[k] = L.flat[k] + Math.max(was, 0.16 * Math.sin(((d - 1.75) / 1.35) * Math.PI)); L.cut[k] = Math.max(L.cut[k], 110 * (1 - (d - 1.75) / 1.35)); } });
    L.h0 = L.flat; const R = seeded(MAP.seeds.craters); this.holes = [];
    for (const [cx, cz, rx, rz, n] of WASTE) for (let i = 0, m = 0; i < n * 6 && m < n; i++) { const a = R() * 6.28, q = Math.sqrt(R()), x = cx + Math.cos(a) * q * rx, z = cz + Math.sin(a) * q * rz, r = lerp(1.2, 3.2, R() ** 1.6); if ((road(x, z) < r + 1 && !(MAP.city && R() < 0.45)) || this.strip(x, z, r + 1) || this.wetness(x, z) < r + 3 || PLACES.some((p) => Math.hypot(p.x - x, p.z - z) < 11) || this.dug.some((t) => Math.hypot(t.x - x, t.z - z) < r + 3)) continue; L.dig(x, z, r, r * 0.36, null); this.holes.push({ x, z, r }); m++; }
    for (let k = 0; k < L.soot.length; k++) L.soot[k] *= 0.4; L.h0 = null;
  }
  /** Metres to the edge of the nearest road. */
  road(x, z) { const i = Math.floor(x + HX), j = Math.floor(z + HZ); if (!this.roadD) this.measure(); return i < 0 || j < 0 || i >= HX * 2 || j >= HZ * 2 ? 99 : this.roadD[j * HX * 2 + i]; }
  measure() {
    const D = (this.roadD = new Float32Array(HX * HZ * 4).fill(99)), B = (this.pave = new Uint8Array(HX * HZ * 4)), W = HX * 2;
    for (const r of this.roads) for (let i = 1; i < r.c.length; i++) { const [x0, z0] = r.c[i - 1], [x1, z1] = r.c[i], R = 16; for (let j = Math.max(0, Math.floor(Math.min(z0, z1) - R + HZ)); j <= Math.min(HZ * 2 - 1, Math.max(z0, z1) + R + HZ); j++) for (let k = Math.max(0, Math.floor(Math.min(x0, x1) - R + HX)); k <= Math.min(W - 1, Math.max(x0, x1) + R + HX); k++) { const d = hit(k + 0.5 - HX, j + 0.5 - HZ, x0, z0, x1, z1)[0] - r.w, q = j * W + k; if (d < D[q]) { D[q] = d; B[q] = r.paved || MAP.cobbles.some(([a, b, e]) => Math.hypot(k + 0.5 - HX - a, j + 0.5 - HZ - b) < e) ? 1 : 0; } } }
  }

  /** The picture that says what covers the ground: road, cobbles, ploughed field, mud. */
  paint() {
    const W = HX * 2, H = HZ * 2, S = (this.splat = new Uint8Array(W * H * 4)); this.fields = [];
    const R = seeded(MAP.seeds.fields); for (let i = 0; i < 900 && this.fields.length < MAP.fields; i++) { const x = (R() - 0.5) * (HX * 2 - 140), z = (R() - 0.5) * (HZ * 2 - 120), w = 16 + R() * 26, d = 14 + R() * 20, yaw = noise(x / 300, z / 300, 8) * 1.6, wheat = R() < 0.55; if (this.road(x, z) < Math.max(w, d) * 0.8 || this.wetness(x, z) < 40 || this.grove(x, z) > 0.05 || [...PLACES, ...BASES].some((p) => Math.hypot(p.x - x, p.z - z) < p.r * 0.7 + w) || WASTE.some(([a, b, c, e]) => ((x - a) / (c + w)) ** 2 + ((z - b) / (e + w)) ** 2 < 1) || this.wetness(x, z) < w + 8 || this.fields.some((f) => Math.hypot(f.x - x, f.z - z) < f.w + w + 2)) continue; this.fields.push({ x, z, w, d, c: Math.cos(yaw), s: Math.sin(yaw), yaw, wheat, crop: MAP.snow ? ['bare', 'sheaves'][this.fields.length % 2] : wheat ? ['wheat', 'wheat', 'wheat', 'corn', 'corn', 'sun'][this.fields.length % 6] : ['bare', 'cabbage', 'sheaves', 'vine'][this.fields.length % 4] }); }
    if (MAP.city) {                                           // a city: asphalt, pavements along it, squares, a park, and bare lots between the houses
      const box = (r, x, z) => x > r[0] && x < r[2] && z > r[1] && z < r[3]; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        const x = i + 0.5 - HX, z = j + 0.5 - HZ, o = (j * W + i) * 4, d = this.roadD[j * W + i], on = smooth(1 - (d + 0.4) / 1.5), walk = d > -0.3 && d < 3.4, sq = MAP.squares.some(([a, b, e]) => Math.max(Math.abs(x - a), Math.abs(z - b)) < e), park = MAP.city.parks.some((r) => box(r, x, z)) || MAP.city.green?.some((r) => box(r, x, z)), yard = MAP.city.yards.some((r) => box(r, x, z));
        S[o] = on * 255; S[o + 1] = walk || sq ? 255 : park ? 0 : !MAP.city.paved || MAP.city.paved.some((r) => box(r, x, z)) || noise(x / 14, z / 14, 47) > 0.72 ? 120 : 0;      // outside downtown, the port and the plant the lots are grass S[o + 2] = 0; let mud = yard && !walk ? 0.45 + 0.3 * noise(x / 6, z / 6, 43) : 0; for (const [a, b, c, e] of WASTE) { const q = ((x - a) / c) ** 2 + ((z - b) / e) ** 2; if (q < 1.2) mud = Math.max(mud, 0.7 * smooth((1.2 - q) / 0.9) * clamp01(noise(x / 9, z / 9, 41) + 0.4)); } S[o + 3] = mud * 255;
      } return;
    }
    if (MAP.desert) { for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < W; i++, k++) { const c = sandCover(i + 0.5 - HX, j + 0.5 - HZ, this.roadD[k], this.pave[k]); for (let n = 0; n < 4; n++) S[k * 4 + n] = Math.min(n === 2 ? 245 : 255, c[n] * 255); } return; }
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const x = i + 0.5 - HX, z = j + 0.5 - HZ, o = (j * W + i) * 4, d = this.roadD[j * W + i], on = smooth(1 - (d + 0.4) / 1.5), p = MAP.squares.reduce((m, [a, b, e]) => Math.max(m, smooth((e - Math.max(Math.abs(x - a), Math.abs(z - b))) / 1.5)), MAP.carrier && x > 24 && bare(x, z) ? 1 : this.pave[j * W + i] ? on : 0); S[o + 1] = p * 255; S[o] = this.pave[j * W + i] ? 0 : on * 255; let mud = 0;
      for (const [a, b, c, e] of WASTE) { const q = ((x - a) / c) ** 2 + ((z - b) / e) ** 2; if (q < 1.4) mud = Math.max(mud, smooth((1.4 - q) / 0.9)); } for (const b of BASES) mud = Math.max(mud, 0.75 * smooth(1 - Math.hypot(x - b.x, z - b.z) / 40)); for (const b of PLACES) if (b.kind !== 'town' && !b.soft) mud = Math.max(mud, 0.62 * smooth(1 - Math.hypot(x - b.x, z - b.z) / 24)); if (MAP.pit && Math.hypot(x - MAP.pit.x, z - MAP.pit.z) < MAP.pit.r + 3) mud = 1; if (MAP.lake) mud = MAP.lake.behind(x, z) || z < -HZ + 292 && Math.abs(x) < 232 ? 1 : Math.max(mud, smooth((HIGH + 0.5 - this.land.at(x, z)) / 0.7)); S[o + 3] = mud * 255;
    }
    for (const f of this.fields) { const r = Math.ceil(Math.hypot(f.w, f.d)); for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const u = i * f.c - j * f.s, v = i * f.s + j * f.c; if (Math.abs(u) > f.w || Math.abs(v) > f.d) continue; const X = Math.floor(f.x + i + HX), Z = Math.floor(f.z + j + HZ); if (X < 0 || Z < 0 || X >= W || Z >= H) continue; S[(Z * W + X) * 4 + 2] = CROP[f.crop] || CROP.bare; } }
  }
  /** What grows here: one of CROP, or 0. */
  crop(x, z) { const i = Math.floor(x + HX), j = Math.floor(z + HZ); return i < 0 || j < 0 || i >= HX * 2 || j >= HZ * 2 ? 0 : this.splat[(j * HX * 2 + i) * 4 + 2]; }
  /** Can somebody hide in what grows here? 2: standing up, 1: only crouching. Not where a tank went through. */
  veil(x, z) { const c = this.crop(x, z); if (c < 252 || c === CROP.bare) return 0; const k = Math.floor(z + HZ) * HX * 2 + Math.floor(x + HX); return this.grass?.flat[k] ? 0 : c === CROP.wheat ? 1 : 2; }
  /** 0..1: how thick the woods are here. */
  grove(x, z) { const P = MAP.peak; if (P) { const y = this.land.base(x, z), k = smooth((P.wood + 5 * noise(x / 30, z / 30, 13) - y) / 9); if (!k || this.moat?.(x, z)) return 0; const n = noise(x / 90 + 3, z / 90 + 7, 11) * 0.7 + noise(x / 36, z / 36, 12) * 0.4; return smooth((n + 0.12) / 0.3) * k * (y > 14 ? 0.6 : 1); } const n = noise(x / 120 + 3, z / 120 + 7, 11) * 0.75 + noise(x / 46, z / 46, 12) * 0.35 + 0.35 * smooth((Math.max(Math.abs(x) - (HX - 120), Math.abs(z) - (HZ - 150)) + 40) / 110); return smooth((n - 0.2) / 0.28); }

  // --- building --------------------------------------------------------------------------------------------------------
  /** A house or anything else that stays put: merged into one big mesh per 64 m square. */
  house(name, x, z, yaw, o = {}) {
    const K = this.props.kind(name), s = o.s || 1, w = K.w * s, h = K.h * s, d = K.d * s, c = Math.cos(yaw), q = Math.sin(yaw), T = this.land; let lo = 1e9; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]]) lo = Math.min(lo, T.at(x + (a * w * c + b * d * q) / 2, z + (-a * w * q + b * d * c) / 2));
    const y = lo + (o.y || 0), g = K.geo.clone(), dye = name === 'Fountain' ? g.attributes.color.array.forEach((v, i, a) => { if (i % 3) return; const [r, q, b] = [a[i], a[i + 1], a[i + 2]], wet = b > r * 1.6 && b > 40, l = (r + q + b) / 3; a[i] = wet ? l * 0.42 : l * 0.95; a[i + 1] = wet ? l * 0.6 : l * 0.88; a[i + 2] = wet ? l * 0.56 : l * 0.78; }) : o.tint && g.attributes.color.array.forEach((v, i, a) => (a[i] = v * o.tint[i % 3])), m = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), yaw), V(s, s, s)), n = g.attributes.position.count, foot = new Float32Array(n), p = g.attributes.position; if (MAP.snow) coat(g, o.paint);
    for (let i = 0; i < n; i++) foot[i] = p.getY(i) * s; g.setAttribute('foot', new THREE.BufferAttribute(foot, 1)); g.applyMatrix4(m); this.geo.push(g);
    if (o.solid !== false) { const S = o.solid || [w * 0.96, h * 0.86, d * 0.96], b = this.solids.put(x, z, S[0], S[2], S[1], yaw, y, 'house'); if (!o.small) this.houses.push(b); return b; }
  }
  free(x, z, r) { return !this.solids.near(x, z, r).some((b) => { const rx = x - b.x, rz = z - b.z; return Math.hypot(Math.max(0, Math.abs(rx * b.c - rz * b.s) - b.hw), Math.max(0, Math.abs(rx * b.s + rz * b.c) - b.hd)) < r; }); }
  /** Can a footprint of w x d stand here without touching a road, a trench, water or another house? */
  /** On a runway, or closer to it than m metres: nothing lies there. */
  strip(x, z, m) { const S = MAP.desert?.runway; return !!S && Math.abs(x - S.x) < S.len / 2 + m && Math.abs(z - S.z) < S.w / 2 + m; }
  fits(x, z, w, d, yaw, gap = 1.2) {
    if (MAP.lake && !MAP.lake.free(x, z)) return false;
    if (this.strip(x, z, Math.max(w, d) / 2 + 1.5) || (MAP.carrier && !shipshape(x, z))) return false;
    const c = Math.cos(yaw), s = Math.sin(yaw); for (const [a, b] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1], [0, 0]]) { const X = x + (a * w * c + b * d * s) / 2, Z = z + (-a * w * s + b * d * c) / 2; if (this.road(X, Z) < 0.9 || this.wetness(X, Z) < 4 || !this.free(X, Z, gap) || this.near(X, Z) < 3.2) return false; } return this.free(x, z, Math.min(w, d) / 2 + gap);
  }
  /** Metres to the nearest trench. */
  near(x, z) { if (!this.tg) { this.tg = new Map(); for (const t of this.dug) { const k = `${Math.floor(t.x / 16)},${Math.floor(t.z / 16)}`; if (!this.tg.has(k)) this.tg.set(k, []); this.tg.get(k).push(t); } } let b = 99; const i = Math.floor(x / 16), j = Math.floor(z / 16); for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) for (const t of this.tg.get(`${i + a},${j + c}`) || []) b = Math.min(b, Math.hypot(t.x - x, t.z - z)); return b; }

  fill() {
    const R = seeded(MAP.seeds.places), r = (a, b) => a + R() * (b - a), of = (a) => a[Math.floor(R() * a.length)], A = (...a) => this.props.add(...a), P = Object.fromEntries(PLACES.map((p) => [p.id, p])), H = Math.PI / 2;
    const thing = (name, x, z, yaw, o = {}) => { const K = this.props.kind(name), s = o.s || 1; return this.fits(x, z, K.w * s, K.d * s, yaw, o.gap ?? 0.5) ? A(name, x, z, yaw, { solid: true, ...(name[0] === 'R' ? { tint: [0.5, 0.48, 0.45] } : {}), ...o }) : null; };
    const build = (name, x, z, yaw, o = {}) => { const K = this.props.kind(name); return this.fits(x, z, K.w, K.d, yaw, o.gap ?? 1.4) && this.house(name, x, z, yaw, MAP.paint ? { paint: MAP.paint[Math.floor(hash(x, z, 77) * MAP.paint.length)], ...o } : o); };
    // The bridges: a stone deck with low walls you can duck behind.
    for (const b of this.bridges) {
      const c = Math.cos(b.yaw), s = Math.sin(b.yaw), box = (u, v, w, h, d, y, col, solid) => { const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(); g.deleteAttribute('uv'); g.deleteAttribute('normal'); const n = g.attributes.position.count, a = new Uint8Array(n * 3), f = new Float32Array(n).fill(1.4), x = b.x + u * c + v * s, z = b.z - u * s + v * c; for (let i = 0; i < n; i++) a.set(col, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3, true)); g.setAttribute('foot', new THREE.BufferAttribute(f, 1)); g.applyMatrix4(new THREE.Matrix4().compose(V(x, y + h / 2, z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), b.yaw), V(1, 1, 1))); (MAP.rule === 'front' || MAP.op ? (b.geo ||= []) : this.geo).push(g); if (solid) (b.walls ||= []).push(this.solids.put(x, z, w, d, y + h - b.y, b.yaw, b.y, 'house')); };
      const L = b.l + 2; box(0, 0, L * 2, 0.12, b.w * 2 + 0.5, b.y - 0.07, [78, 70, 60]); for (const e of [-1, 1]) { box(0, e * (b.w + 0.4), L * 2 + 0.5, 3.4, 0.5, b.y - 3.4, [80, 73, 64]); for (let i = -3; i <= 3; i++) box((i * L) / 3.2, e * (b.w + 0.4), L / 3.6, 0.95, 0.46, b.y - 0.05, i % 2 ? [100, 92, 80] : [88, 80, 70], true); for (const i of [-1, 0, 1]) box(i * L * 0.42, e * (b.w + 0.66), L * 0.27, 1.5, 0.06, WATER - 0.9, [24, 24, 24]); }
    }
    if (MAP.city) { buildCity(this, MAP); return; } if (MAP.hulks) { grounded(this); bodies(this, hulkModel); } core(this); arches(this); if (MAP.desert) Desert.solids(this);
    // The places, in the order the map file lists them.
    const street = (p, names, { reach, gap, skip, clear }) => {
      for (const road of this.roads) for (const side of [-1, 1]) for (let i = 1, wait = 0; i < road.c.length; i++) {
        const [x0, z0] = road.c[i - 1], [x1, z1] = road.c[i], l = Math.hypot(x1 - x0, z1 - z0); wait -= l; if (wait > 0 || Math.hypot(x1 - p.x, z1 - p.z) > reach) continue; if (R() < skip) { wait = 7; continue; }
        const n = of(names), K = this.props.kind(n), tx = (x1 - x0) / l, tz = (z1 - z0) / l, nx = -tz * side, nz = tx * side, off = road.w + 1.3 + K.d / 2 + r(0, 0.8), x = x1 + nx * off, z = z1 + nz * off; if (Math.hypot(x - p.x, z - p.z) < clear) continue; if (build(n, x, z, Math.atan2(-nx, -nz), { gap })) wait = K.w + gap + r(0, 1.6);
      }
    };
    const mill = (x, z, yaw) => { if (!this.house('Windmill_Base_Medieval', x, z, yaw)) return; const K = this.props.kind('Windmill_Propeller_Medieval'), m = new THREE.Mesh(K.geo.clone(), null); m.geometry.setAttribute('foot', new THREE.BufferAttribute(new Float32Array(m.geometry.attributes.position.count).fill(5), 1)); m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox; m.geometry.translate(-(b.min.x + b.max.x) / 2, -(b.min.y + b.max.y) / 2, 0); m.position.set(x + Math.sin(yaw) * 3.5, this.land.at(x, z) + 8.6, z + Math.cos(yaw) * 3.5); m.rotation.order = 'YXZ'; m.rotation.y = yaw; this.spin.push(m); };
    for (const s of MAP.build) {
      const p = P[s.by], names = typeof s.names === 'string' ? MAP.sets[s.names] : s.names, x0 = p.x + (s.at?.[0] || 0), z0 = p.z + (s.at?.[1] || 0);
      if (s.do === 'house') (s.sure ? (...a) => this.house(...a) : build)(s.name, x0, z0, s.yaw, { ...s.with });
      else if (s.do === 'piece') A(s.name, x0, z0, s.yaw, { ...s.with });
      else if (s.do === 'mill') mill(x0, z0, s.yaw);
      else if (s.do === 'street') street(p, names, s);
      else if (s.do === 'blocks') for (let i = 0; i < s.n; i++) { const a = r(0, 6.28), d = r(...s.ring); build(of(names), p.x + Math.cos(a) * d, p.z + Math.sin(a) * d, of([0, H, Math.PI, -H]) + r(-0.06, 0.06), { gap: s.gap }); }
      else if (s.do === 'ring') for (let i = 0; i < s.n; i++) { const a = (i / s.n) * 6.28 + 0.2, d = s.r + (i % 3); thing(s.name, p.x + Math.cos(a) * d, p.z + Math.sin(a) * d, -a + H, { hp: s.hp, gap: s.gap, tint: s.tint }); }
      else if (s.do === 'scatter') for (let i = 0; i < s.n; i++) {
        let x, z; if (s.box) { x = p.x + s.box[0] + r(0, s.box[2]); z = p.z + s.box[1] + r(0, s.box[3]); } else { const a = r(0, 6.28), d = r(...s.ring); x = p.x + Math.cos(a) * d; z = p.z + Math.sin(a) * d; }
        if (MAP.stage && Math.hypot(x - MAP.stage.x, z - MAP.stage.z) < 10) continue;      // nothing in front of the opening picture
        const n = of(names), yaw = s.lean ? r(-s.lean, s.lean) : r(0, 6.28), big = Object.entries(s.size || {}).find(([k]) => n.startsWith(k)); thing(n, x, z, yaw, { hp: s.tough?.[n] ?? s.hp, gap: s.gap, s: big ? r(...big[1]) : 1 });
      }
    }
    // The headquarters.
    BASES.forEach((b, i) => { const s = i ? -1 : 1; for (const [dx, dz, yaw, n] of [[-14, -16, 0.1, 'Military_Tent'], [-6, -19, 0, 'Military_Tent'], [4, -20, -0.1, 'Tent_War'], [-18, 14, H, 'Military_Tent'], [-16, 22, H, 'Tent_War'], [-24, -4, 0.5, 'Tent_War']]) thing(n, b.x + dx * s, b.z + dz, yaw * s, { hp: 2, gap: 0.6 }); for (let k = 0; k < 26; k++) thing(of(['Crate_Supply', 'Crate_Box', 'Crate_Army_A', 'Barrel_Old', ...(MAP.desert ? ['Barrier_Concrete', 'Cargo_Shipping_white'] : ['Wagon_Base', 'Cannon_Wagon']), 'Sandbags_Straight', 'Sandbags_Straight']), b.x + r(-30, 30), b.z + r(-28, 28), r(0, 6.28), { hp: 1.2, gap: 1.4 }); this.fire(b.x + 4 * s, b.z + 4); });
    for (const [x, z] of MAP.fires) this.fire(x, z);

    // The trenches get wooden walls, a few crates, and wire in front.
    for (const L of this.lines) for (let i = 2; i < L.length - 2; i += 2) { const [x, z] = L[i], [a, b] = L[i - 1], [c, e] = L[i + 1], l = Math.hypot(c - a, e - b), nx = -(e - b) / l, nz = (c - a) / l, yaw = Math.atan2(-(e - b), c - a); if (this.near(x, z) > 0.3 || this.road(x, z) < 3.5) continue; for (const s of [-1, 1]) if (R() < 0.8) A('Trenches_Wood', x + nx * s * 1.2, z + nz * s * 1.2, yaw + (s > 0 ? Math.PI : 0), { at: terrain.base(x, z) - DEPTH - 0.1, s: 0.8, tall: 0.98, hp: 1.6 }); const w = r(9, 13) * (i % 4 ? 1 : -1); const X = x + nx * w, Z = z + nz * w; if (this.road(X, Z) > 3 && this.free(X, Z, 1.4) && this.near(X, Z) > 5 && R() < 0.8) A('Trenches_Wire', X, Z, yaw + r(-0.2, 0.2), { hp: 0.5 }); if (R() < 0.07) A('Crate_Army_A', x + nx * 0.5, z + nz * 0.5, r(0, 6), { hp: 0.5 }); }
    for (const [cx, cz, rx, rz, n] of WASTE) for (let i = 0; i < n * 0.8; i++) { const a = r(0, 6.28), q = Math.sqrt(R()), x = cx + Math.cos(a) * q * rx, z = cz + Math.sin(a) * q * rz, k = of(MAP.desert ? ['Barricade_Tank', 'Barricade_Tank', 'Trenches_Wire', 'Sandbags_Straight', 'Sandbags_Straight', 'Rock_Large', 'Barrier_Concrete', 'Barrier_Concrete_Demaged'] : ['Tree_Dead_Torn_A', 'Tree_Dead_Torn_B', 'Tree_Torn_A', 'Stump_Torn', 'Barricade_Tank', 'Barricade_Tank', 'Trenches_Wire', 'Sandbags_Straight', 'Rock_Large', 'Tree_Dead_Broken']); if (this.road(x, z) < 2 || this.strip(x, z, 3) || !this.free(x, z, 1.6) || this.near(x, z) < 3.6 || PLACES.some((p) => Math.hypot(p.x - x, p.z - z) < 10)) continue; const tree = /^Tree_(?!Dead_Broken)/.test(k); A(k, x, z, r(0, 6.28), { solid: tree ? [0.6, 3.2, 0.6] : k === 'Trenches_Wire' ? null : k === 'Tree_Dead_Broken' ? [0.6, 0.6, 5] : true, hp: 1, tree, tag: tree ? 'tree' : 'prop' }); }

    if (MAP.desert) { dressDesert(this); return; }
    // Fences round the fields, walls along the roads.
    for (const f of this.fields) { const stone = R() < 0.35, n = stone ? 'Fence_Stone' : R() < 0.5 ? 'Fence' : 'Fence_Shrub', K = this.props.kind(n); for (const [u, v, l, a] of [[0, -f.d - 1, f.w, 0], [0, f.d + 1, f.w, 0], [-f.w - 1, 0, f.d, H], [f.w + 1, 0, f.d, H]]) for (let t = -l + K.w / 2; t < l; t += K.w * 1.02) { if (R() < 0.16) continue; const lu = u + (a ? 0 : t), lv = v + (a ? t : 0), x = f.x + lu * f.c + lv * f.s, z = f.z - lu * f.s + lv * f.c; if (Math.abs(x) > HX - 8 || Math.abs(z) > HZ - 8 || this.road(x, z) < 1 || !this.free(x, z, 0.5) || this.near(x, z) < 3) continue; A(n, x, z, f.yaw + a, { solid: [K.w, stone ? 1.15 : K.h * 0.9, Math.max(0.3, K.d)], tall: stone ? 0.78 : 1, hp: stone ? 1.5 : 0.35, tint: stone ? [0.62, 0.57, 0.5] : null }); } }

    dress(this, MAP);

    // Woods, single trees, bushes and rocks.
    const trees = [['Tree_Oak', 0.8, 1.1], ['Tree_Beech', 0.9, 1.3], ['Tree_Birch', 0.8, 1.15], ['Tree_Spruce', 1.2, 1.9], ['Tree_Fir', 1.2, 1.8], ['Tree_Poplar', 0.9, 1.4]], keep = [...PLACES, ...BASES], L0 = this.land;
    for (let gz = -HZ + 4; gz < HZ; gz += 6.4) for (let gx = -HX + 4; gx < HX; gx += 6.4) {
      const x = gx + r(-2.6, 2.6), z = gz + r(-2.6, 2.6), g = this.grove(x, z), i = clamp(Math.floor(z + HZ), 0, HZ * 2 - 1) * HX * 2 + clamp(Math.floor(x + HX), 0, HX * 2 - 1), on = R(), big = R(), pickT = R(); if (Math.abs(x) > HX - 3 || Math.abs(z) > HZ - 3 || this.splat[i * 4 + 2] || this.splat[i * 4 + 1] > 90 || this.splat[i * 4 + 3] > 120 || this.roadD[i] < 1.6 || this.wetness(x, z) < 2.4 || this.near(x, z) < 4 || (MAP.carrier && bare(x, z))) continue; const place = keep.some((p) => Math.hypot(p.x - x, p.z - z) < Math.min(p.r * 0.55, 24));
      const alp = MAP.peak && L0.base(x, z) > 13; if (alp && this.moat(x, z)) continue; if (alp && L0.base(x, z) > MAP.peak.wood) { if (on < 0.055 && !place && this.free(x, z, 1.8)) A(pickT < 0.6 ? 'Rock_Large' : 'Rock_Sharp', x, z, r(0, 6.28), { s: r(0.5, 1.15), solid: true, hp: 4, tint: [0.62, 0.62, 0.62] }); continue; }      // above the trees: boulders
      if (!place && on < g * 0.8 + (alp ? 0 : 0.03) && this.free(x, z, 1.5)) { const w = this.wetness(x, z) < 16, T = alp ? trees[pickT < 0.7 ? 3 : 4] : w ? trees[pickT < 0.6 ? 5 : 2] : trees[clamp(Math.floor((noise(x / 90, z / 90, 21) * 0.5 + 0.5) * 5 + pickT * 1.6 - 0.8), 0, 4)], c = r(0.78, 1.12); A(T[0], x, z, r(0, 6.28), { s: lerp(T[1], T[2], big), solid: [0.55, 4, 0.55], tree: true, tag: 'tree', hp: 0.95, tint: [c * r(1.9, 2.6), c * 1.25, c * 0.72] }); }
      else if (on > 0.9 - g * 0.2 && this.free(x, z, 1)) { const n = pickT < 0.6 ? 'Bush_Medium' : pickT < 0.84 ? 'Bush_Big' : pickT < 0.93 ? 'Rock_Large' : 'Rock_Sharp', rock = n[0] === 'R'; if (rock && place) continue; A(n, x, z, r(0, 6.28), { s: rock ? r(0.45, 0.9) : r(0.7, 1.15), solid: rock ? true : null, hp: rock ? 4 : 0.4, tint: rock ? [0.5, 0.48, 0.45] : [1.9, 0.98, 0.6] }); }
    }
  }
  /** A fire in an old oil drum: light, smoke and a place to look at. */
  fire(x, z) { if (!this.free(x, z, 0.8)) { x += 3; z += 2; } const y = terrain.at(x, z); this.props.add('Barrel_Old', x, z, 0, { solid: true, hp: 3, tint: [0.4, 0.34, 0.3] }); this.lamps.push({ kind: 'fire', x, y: y + 1.35, z, color: new THREE.Color('#ff8a3c'), reach: 11, power: 34, glow: 0.5, lean: [0, 0] }); }

  /** Places to hide, and how hard every spot is to cross. */
  cover() {
    const L = this.land, n = V(); this.pace = (x, z) => {
      const under = MAP.lake ? WATER - L.at(x, z) : 0; if (MAP.lake) { if (this.deep(x, z)) return 0; if (under > 1.15) return 62; if (under > 0.15) return 12 + Math.round(under * 14); }      // in a lake people swim, but only when they must
      if (this.cliff?.(x, z)) return 0;                      // rock too steep to climb
      const w = this.wetness(x, z), slope = L.normal(x, z, n).y, road = this.road(x, z), h = L.at(x, z) - L.base(x, z), deep = L.at(x, z) < WATER - 0.1; if (L.at(x, z) < -1.75) return 0; if (w < -1 && deep) return L.at(x, z) > -1.02 ? 15 : 46; return clamp(Math.round((road < 0.2 ? 7 : 10) + (1 - slope) * 26 + (h < -0.6 ? 3 : 0)), 5, 60);
    }; this.field.bake(this.pace);
    this.field.findCover(); for (const t of this.dug) if (t.i % 2 === 0) this.field.nook({ x: t.x, z: t.z, nx: 0, nz: 0, any: true, low: true, trench: true }); for (const h of this.holes) if (h.r > 1.5) this.field.nook({ x: h.x, z: h.z, nx: 0, nz: 0, any: true, low: true });
  }

  // --- drawing -----------------------------------------------------------------------------------------------------------
  /** Grime and rain like everywhere else, and a hole wherever something stands between the camera and a soldier. */
  look(instanced) {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide, roughness: 0.86, flatShading: true, envMapIntensity: 0.6 }); staticLook(mat); const first = mat.onBeforeCompile;
    mat.onBeforeCompile = (s) => {
      first(s); if (MAP.snow) topping(s, !instanced); s.uniforms.foci = this.foci; s.uniforms.camDir = { value: TO_CAM };
      s.vertexShader = s.vertexShader.replace('varying vec3 wPos;', `varying vec3 wPos; varying float vFt; ${instanced ? '' : 'attribute float foot;'}`).replace('wPos=(modelMatrix*vec4(position,1.)).xyz;', instanced ? 'wPos=(instanceMatrix*vec4(position,1.)).xyz; vFt=position.y*length(instanceMatrix[1].xyz);' : 'wPos=(modelMatrix*vec4(position,1.)).xyz; vFt=foot;');
      s.fragmentShader = s.fragmentShader.replaceAll('wPos.y', 'vFt').replace('varying vec3 wPos;', `varying vec3 wPos; varying float vFt; uniform vec4 foci[${FOCI}]; uniform vec3 camDir;`)
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        float cut=0.; for(int i=0;i<${FOCI};i++){ vec3 r=wPos-foci[i].xyz; float t=dot(r,camDir), d=length(r-camDir*t), rr=${MAP.city ? '2.6+.2*max(t,0.)' : '2.2'}; cut=max(cut,foci[i].w*smoothstep(.5,1.1,t)*(1.-smoothstep(rr-.7,rr,d))); }   // in a city the opening widens towards the camera: the walls are tall
        cut*=smoothstep(.45,.9,vFt); if(cut>.5) discard;`).replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.rgb*=1.-.6*smoothstep(.28,.5,cut);');
    };
    mat.customProgramCacheKey = () => `war${instanced}`; if (MAP.lake) soaked(mat, instanced); return mat;
  }
  /** For the ground: how far left or right of the middle of the road, and which way the furrows of a field run. */
  across(T) {
    const W = HX * 2, H = HZ * 2, best = new Float32Array(W * H).fill(99); for (let i = 0; i < W * H; i++) T[i * 4 + 2] = 128;
    for (const r of this.roads) for (let i = 1; i < r.c.length; i++) { const [x0, z0] = r.c[i - 1], [x1, z1] = r.c[i], l = Math.hypot(x1 - x0, z1 - z0), R = r.w + 3; for (let j = Math.max(0, Math.floor(Math.min(z0, z1) - R + HZ)); j <= Math.min(H - 1, Math.max(z0, z1) + R + HZ); j++) for (let k = Math.max(0, Math.floor(Math.min(x0, x1) - R + HX)); k <= Math.min(W - 1, Math.max(x0, x1) + R + HX); k++) { const x = k + 0.5 - HX, z = j + 0.5 - HZ, d = hit(x, z, x0, z0, x1, z1)[0], q = j * W + k; if (d >= best[q] || d > R) continue; best[q] = d; T[q * 4 + 2] = clamp(128 + (((x - x0) * (z1 - z0) - (z - z0) * (x1 - x0)) / l) * 16, 1, 255); } }
    if (MAP.city) {                                           // what is painted on the asphalt: 0 nothing, 64 a dash in the middle, 128 an avenue, 160 an avenue's dashes, 255 a zebra crossing
      for (let i = 0; i < W * H; i++) T[i * 4 + 3] = 0; best.fill(99); for (const r of this.roads) { if (!r.paved || r.w < 3) continue; const wide = r.w > 6, X = (this.cross || []).filter((c) => c.r.includes(r)).map((c) => [c.x, c.z, c.r.find((q) => q !== r)?.w || 4]); let run = 0;
        for (let i = 1; i < r.c.length; i++) { const [x0, z0] = r.c[i - 1], [x1, z1] = r.c[i], l = Math.hypot(x1 - x0, z1 - z0), R = r.w + 0.6, tx = (x1 - x0) / l, tz = (z1 - z0) / l; for (let j = Math.max(0, Math.floor(Math.min(z0, z1) - R + HZ)); j <= Math.min(H - 1, Math.max(z0, z1) + R + HZ); j++) for (let k = Math.max(0, Math.floor(Math.min(x0, x1) - R + HX)); k <= Math.min(W - 1, Math.max(x0, x1) + R + HX); k++) {
          const x = k + 0.5 - HX, z = j + 0.5 - HZ, d = hit(x, z, x0, z0, x1, z1)[0], q = j * W + k; if (d >= best[q] || d > R) continue; best[q] = d; const s = (x - x0) * tx + (z - z0) * tz, px = x0 + tx * s, pz = z0 + tz * s, dash = (run + s) % 9 < 4; let v = wide ? (dash ? 160 : 128) : dash ? 64 : 0; for (const [a, b, o] of X) { const e = Math.hypot(px - a, pz - b); if (e < o + 1.2) v = 0; else if (e < o + 4.6) v = 255; } T[q * 4 + 3] = v; } run += l; } }
      return;
    }
    for (const f of this.fields) { const r = Math.ceil(Math.hypot(f.w, f.d)) + 2; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const u = i * f.c - j * f.s, v = i * f.s + j * f.c, X = Math.floor(f.x + i + HX), Z = Math.floor(f.z + j + HZ); if (Math.abs(u) < f.w + 2 && Math.abs(v) < f.d + 2 && X >= 0 && Z >= 0 && X < W && Z < H) T[(Z * W + X) * 4 + 3] = 128 + f.yaw * 40; } }
  }
  build() {
    const W = HX * 2, H = HZ * 2, shade = new Uint8Array(W * H * 4).fill(255); for (let i = 1; i < shade.length; i += 4) shade[i] = 0; this.across(shade);
    for (const b of this.solids.list) { if (b.tag === 'rock') continue; const tall = Math.min(1, b.h / 1.4), thin = b.tag === 'tree', R = thin ? 2 : 3.2, e = b.r + R; for (let j = Math.max(0, Math.floor(b.z - e + HZ)); j <= Math.min(H - 1, b.z + e + HZ); j++) for (let i = Math.max(0, Math.floor(b.x - e + HX)); i <= Math.min(W - 1, b.x + e + HX); i++) { const x = i + 0.5 - HX - b.x, z = j + 0.5 - HZ - b.z, q = Math.hypot(Math.max(0, Math.abs(x * b.c - z * b.s) - b.hw), Math.max(0, Math.abs(x * b.s + z * b.c) - b.hd)), o = (j * W + i) * 4; shade[o] *= 1 - (thin ? 0.3 : 0.5) * tall * Math.exp(-q / (0.4 + 0.12 * Math.min(8, b.h))); shade[o + 1] = Math.max(shade[o + 1], 255 * (thin ? 0.6 : 0.95) * Math.exp(-q / 1.1)); } }
    if (MAP.city) { const S = this.splat, shine = (x0, z0, r, f) => { for (let j = Math.max(0, Math.floor(z0 - r + HZ)); j <= Math.min(H - 1, z0 + r + HZ); j++) for (let i = Math.max(0, Math.floor(x0 - r + HX)); i <= Math.min(W - 1, x0 + r + HX); i++) { const o = (j * W + i) * 4 + 2; S[o] = Math.min(220, Math.max(S[o], 220 * f(i + 0.5 - HX - x0, j + 0.5 - HZ - z0))); } };      // pools of light under the lamps and in front of the windows
      for (const p of this.lamps) if (p.kind === 'street') shine(p.x, p.z, 11, (x, z) => Math.max(0, 1 - Math.hypot(x, z) / 11) ** 1.5); for (const b of this.houses) shine(b.x, b.z, b.r + 6, (x, z) => { const q = Math.hypot(Math.max(0, Math.abs(x * b.c - z * b.s) - b.hw), Math.max(0, Math.abs(x * b.s + z * b.c) - b.hd)); return 0.75 * Math.max(0, 1 - q / 6) ** 2; }); }
    const tex = (d) => { const t = new THREE.DataTexture(d, W, H); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; }; this.land.start(this.scene, tex(this.splat), tex(shade));
    const blocks = new Map(); for (const g of this.geo) { g.computeBoundingBox(); const c = g.boundingBox.getCenter(V()), k = `${Math.round(c.x / 48)},${Math.round(c.z / 48)}`; if (!blocks.has(k)) blocks.set(k, []); blocks.get(k).push(g); } this.geo.length = 0; const mat = this.look(false);
    for (const list of blocks.values()) { const m = new THREE.Mesh(weld(mergeGeometries(list)), mat); m.castShadow = m.receiveShadow = true; this.scene.add(m); } for (const b of this.bridges) if (b.geo) { b.mesh = new THREE.Mesh(weld(mergeGeometries(b.geo)), mat); b.mesh.castShadow = b.mesh.receiveShadow = true; this.scene.add(b.mesh); b.geo = null; } for (const m of this.spin) { m.material = mat; m.castShadow = true; this.scene.add(m); }
    this.skyline?.build(this.scene); this.props.build(this.scene, this.look(true)); this.river = river(this.scene, this.course); if (MAP.coast) this.ocean = sea(this.scene, this, this.river.material); if (MAP.lake) this.lake = lake(this.scene, this); this.pools = pools(this, this.scene, this.river.material); this.wires = new Wires(this, this.scene); this.grass = new Green(this); if (MAP.desert) this.desert = new Desert(this, this.scene); if (MAP.beacon) this.beacon = new Beacon(this.scene, this);
  }
  /** `off`: so high up that no blade of grass can be seen. */
  update(dt, focus, reach, off = false) { this.beacon?.update(dt, focus); this.desert?.update(dt, focus, reach); this.towers?.update(dt, focus); this.land.near(focus, reach); this.grass.show(!off); if (!off) this.grass.update(focus); this.props.around(focus, reach); this.props.update(dt); this.wires.update(dt); for (const m of this.spin) m.rotation.z += dt * 0.55; }
  mow(c) { this.grass.mow(c); }
  reset() { this.props.reset(); this.towers?.reset(); this.desert?.clear(); this.snow?.clear(); }
}
