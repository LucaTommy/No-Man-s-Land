import * as THREE from 'three';
import { terrain } from './ground.js';
import { V, clamp, rand, pick } from './math.js';

// Walls that break. Each one is a row of panels half a metre wide, in a lower and an upper layer. Both gone is a doorway,
// only the upper gone is something to shoot over. An unbroken wall is a single solid box, so it costs no more than before.

const COL = 0.5, LEDGE = 1.1, CHUNKS = 420, BRICKS = 280;       // panel width, height of the lower layer, pieces lying around
const LOOK = {
  house: { face: [0.708, 0.708, 0.701], rim: [0.716, 0.521, 0.323], core: [[0.33, 0.15, 0.09], [0.4, 0.2, 0.12], [0.44, 0.4, 0.35]] },
  stone: { face: [0.533, 0.503, 0.485], rim: [0.533, 0.503, 0.485], core: [[0.34, 0.32, 0.3], [0.42, 0.4, 0.37]] },
};
/** The same "random" number for the same place every time, so a wall keeps its shape when it is drawn again. */
const hash = (a, b, c = 0) => { const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return s - Math.floor(s); };

/** Pieces that fly, bounce and stay where they end up. The oldest make room for new ones. */
export class Rubble {
  constructor(scene, brick) {
    const rock = new THREE.IcosahedronGeometry(1, 0), p = rock.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.72 + 0.5 * hash(Math.round(x * 50), Math.round(y * 50), Math.round(z * 50)); p.setXYZ(i, x * k, y * k * 0.7, z * k * 0.85); } rock.computeVertexNormals();
    let b = null; brick.traverse((o) => { if (o.isMesh) b = o.geometry.clone(); }); b.computeBoundingBox(); b.translate(0, -b.boundingBox.max.y / 2, 0);
    const make = (g, max) => { const m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ roughness: 0.92, flatShading: true, envMapIntensity: 0.6 }), max); m.count = 0; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m); return { m, max, i: 0, all: [] }; };
    this.kinds = { rock: make(rock, CHUNKS), brick: make(b, BRICKS) }; this.live = []; this.o = new THREE.Object3D(); this.q = new THREE.Quaternion(); this.c = new THREE.Color(); this.clear();
  }
  add(kind, p, v, s, color) {
    const K = this.kinds[kind], i = K.i; K.i = (i + 1) % K.max; const b = (K.all[i] ||= { K, i, p: V(), v: V(), w: V(), q: new THREE.Quaternion() }); if (!b.on) this.live.push(b);
    Object.assign(b, { on: true, s, flat: kind === 'brick' ? 0.035 * s : s * 0.42 }); b.p.copy(p); b.v.copy(v); b.w.set(rand(-9, 9), rand(-9, 9), rand(-9, 9)); b.q.setFromEuler(new THREE.Euler(rand(6), rand(6), rand(6)));
    K.m.setColorAt(i, this.c.setRGB(...color)); K.m.instanceColor.needsUpdate = true; K.m.count = Math.max(K.m.count, i + 1);
  }
  update(dt) {
    if (!this.live.length) return; const moved = new Set();
    this.live = this.live.filter((b) => {
      b.v.y -= 13 * dt; b.p.addScaledVector(b.v, dt); const l = b.w.length(); if (l > 0.01) b.q.premultiply(this.q.setFromAxisAngle(b.w.clone().divideScalar(l), l * dt));
      const gy = terrain.at(b.p.x, b.p.z) + b.flat; if (b.p.y < gy && b.v.y < 0) { b.p.y = gy; b.v.y *= -0.25; b.v.x *= 0.5; b.v.z *= 0.5; b.w.multiplyScalar(0.4); if (b.v.length() < 0.6) { b.on = false; if (b.K === this.kinds.brick) b.q.setFromAxisAngle(V(0, 1, 0), rand(6.28)); } }
      this.o.position.copy(b.p); this.o.quaternion.copy(b.q); this.o.scale.setScalar(b.s); this.o.updateMatrix(); b.K.m.setMatrixAt(b.i, this.o.matrix); moved.add(b.K.m); return b.on;
    });
    for (const m of moved) m.instanceMatrix.needsUpdate = true;
  }
  /** Pieces lying where the ground just opened fall again. */
  unsettle(p, r) { for (const K of Object.values(this.kinds)) for (const b of K.all) if (b && !b.on && b.s && Math.hypot(b.p.x - p.x, b.p.z - p.z) < r) { b.on = true; b.v.set(rand(-1.5, 1.5), rand(1, 3), rand(-1.5, 1.5)); this.live.push(b); } }
  /** One piece of no size always stays, so the graphics card has them ready before the first blast. */
  clear() { this.live.length = 0; this.o.scale.setScalar(0); this.o.updateMatrix(); for (const K of Object.values(this.kinds)) { K.i = 0; K.m.count = 1; K.m.setMatrixAt(0, this.o.matrix); K.m.setColorAt(0, this.c.setRGB(0.3, 0.3, 0.3)); K.m.instanceMatrix.needsUpdate = K.m.instanceColor.needsUpdate = true; K.all.length = 0; } }
}

export class Walls {
  constructor(scene, solids, brick) { this.scene = scene; this.solids = solids; this.list = []; this.groups = new Map(); this.rubble = new Rubble(scene, brick); this.onChange = null; }

  /** A straight wall. `kind` is 'house' or 'stone'; stone ones are waist high and have only the lower layer. */
  add(x0, z0, x1, z1, h, kind, t) {
    const l = Math.hypot(x1 - x0, z1 - z0) + (kind === 'house' ? t : 0), yaw = -Math.atan2(z1 - z0, x1 - x0), n = Math.max(1, Math.round(l / COL)), tall = h > 1.5;
    const w = { x: (x0 + x1) / 2, z: (z0 + z1) / 2, l, h, t, yaw, c: Math.cos(yaw), s: Math.sin(yaw), n, cw: l / n, kind, tall, full: tall ? 2 : 1, ys: tall ? [0, 0.55, LEDGE, 1.55, 2.05, h] : [0, h * 0.5, h], state: Array(n).fill(tall ? 2 : 1), crack: [Array(n).fill(0), Array(n).fill(0)], boxes: [], id: this.list.length };
    this.list.push(w); this.solid(w); return w;
  }
  point(w, lx, y, lz = 0) { return V(w.x + lx * w.c + lz * w.s, y, w.z - lx * w.s + lz * w.c); }
  local(w, p) { const x = p.x - w.x, z = p.z - w.z; return { u: x * w.c - z * w.s, d: x * w.s + z * w.c }; }
  top(w, s) { return s === 0 ? 0 : s < w.full ? LEDGE : w.h; }
  middle(w, i) { return -w.l / 2 + (i + 0.5) * w.cw; }
  column(w, p) { return clamp(Math.floor((this.local(w, p).u + w.l / 2) / w.cw), 0, w.n - 1); }

  /** Neighbouring panels of the same height share one collision box. */
  solid(w) {
    const L = this.solids.list; for (const b of w.boxes) L.splice(L.indexOf(b), 1); w.boxes = [];
    for (let i = 0; i < w.n;) { let j = i; while (j < w.n && w.state[j] === w.state[i]) j++; if (w.state[i]) { const p = this.point(w, -w.l / 2 + ((i + j) / 2) * w.cw, 0), b = this.solids.add(p.x, p.z, (j - i) * w.cw, w.t, this.top(w, w.state[i]), w.yaw); b.wall = w; w.boxes.push(b); } i = j; }
  }

  /** Called once, when the map is put together. Returns the meshes by the block of the map they stand in. */
  build(mat) {
    for (const w of this.list) { const k = `${Math.round(w.x / 13)},${Math.round(w.z / 13)}`; if (!this.groups.has(k)) { const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat); mesh.castShadow = mesh.receiveShadow = true; this.scene.add(mesh); this.groups.set(k, { mesh, walls: [] }); } w.group = this.groups.get(k); w.group.walls.push(w); }
    for (const g of this.groups.values()) this.shape(g); return [...this.groups].map(([k, g]) => [`${k},w`, g.mesh]);
  }
  shape(g) {
    const O = { p: [], n: [], c: [], k: [] }; for (const w of g.walls) this.draw(w, O); const G = g.mesh.geometry; G.dispose();
    for (const [name, a, size] of [['position', O.p, 3], ['normal', O.n, 3], ['color', O.c, 3], ['crack', O.k, 1]]) G.setAttribute(name, new THREE.Float32BufferAttribute(a, size)); G.computeBoundingBox(); G.computeBoundingSphere();
  }

  /** Front, back and every open edge of one wall. The corners inside it are moved about, so a hole has a ragged rim. */
  draw(w, O) {
    const L = LOOK[w.kind], NX = w.n * 2, NY = w.ys.length - 1, W1 = NX + 1, cell = w.l / NX, id = (i, j) => j * W1 + i, layer = (j) => (w.tall && j >= 2 ? 1 : 0), seed = w.id + 1, T = w.t / 2;
    const gone = (i, j) => i >= 0 && i < NX && j >= 0 && j < NY && layer(j) >= w.state[i >> 1];
    const xy = [], weak = []; for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) {
      xy.push([-w.l / 2 + i * cell + (i && i < NX ? (hash(i, j, seed) - 0.5) * 0.17 : 0), w.ys[j] + (j && j < NY ? (hash(i, j, seed + 50) - 0.5) * 0.24 : 0)]);
      let k = 0; for (const a of [i - 1, i]) for (const b of [j - 1, j]) if (a >= 0 && a < NX && b >= 0 && b < NY) k = Math.max(k, Math.min(1, w.crack[layer(b)][a >> 1])); weak.push(k);
    }
    const put = (x, y, z, n, c, k) => { const p = this.point(w, x, y, z); O.p.push(p.x, p.y, p.z); O.n.push(n[0] * w.c + n[2] * w.s, n[1], -n[0] * w.s + n[2] * w.c); O.c.push(...c); O.k.push(k); };
    const edges = new Map(), core = (i) => L.core[Math.floor(hash(i, 3, seed) * L.core.length)];
    const tri = (a, b, c) => {
      for (const v of [a, b, c]) put(...xy[v], T, [0, 0, 1], L.face, weak[v]); for (const v of [c, b, a]) put(...xy[v], -T, [0, 0, -1], L.face, weak[v]);
      for (const [p, q] of [[a, b], [b, c], [c, a]]) if (!edges.delete(`${q},${p}`)) edges.set(`${p},${q}`, [p, q]);
    };
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      if (gone(i, j)) continue; const a = id(i, j), b = id(i + 1, j), c = id(i + 1, j + 1), d = id(i, j + 1), l = gone(i - 1, j), r = gone(i + 1, j), t = gone(i, j + 1), h = hash(i, j, seed + 9);
      const cut = t && r ? c : t && l ? d : r && h < 0.5 ? (h < 0.3 || !j ? c : b) : l && h < 0.5 ? (h < 0.3 || !j ? d : a) : t && h < 0.45 ? (h < 0.22 ? c : d) : -1;                                   // a corner knocked off next to the hole
      if (cut === a) tri(b, c, d); else if (cut === b) tri(a, c, d); else if (cut === c) tri(a, b, d); else if (cut === d) tri(a, b, c); else { tri(a, b, c); tri(a, c, d); }
    }
    const row = (v) => Math.floor(v / W1), side = (v) => v % W1;
    for (const [p, q] of edges.values()) {
      if (!row(p) && !row(q)) continue; const [x0, y0] = xy[p], [x1, y1] = xy[q], e = Math.hypot(x1 - x0, y1 - y0) || 1, n = [(y1 - y0) / e, -(x1 - x0) / e, 0], rim = (row(p) === NY && row(q) === NY) || (!side(p) && !side(q)) || (side(p) === NX && side(q) === NX), col = rim ? L.rim : core(p + q);
      for (const [x, y, z] of [[x0, y0, T], [x0, y0, -T], [x1, y1, -T], [x0, y0, T], [x1, y1, -T], [x1, y1, T]]) put(x, y, z, n, col, 0);
    }
    // What is left of the foot of the wall where it is gone.
    const foot = (i) => 0.02 + 0.13 * hash(i, 7, seed);
    for (let i = 0; i < NX; i++) {
      if (w.state[i >> 1]) continue; const x0 = -w.l / 2 + i * cell, x1 = x0 + cell, a = foot(i), b = foot(i + 1), c = core(i), z = T * 0.92;
      for (const [v, n] of [[[[x0, 0, z], [x1, 0, z], [x1, b, z], [x0, a, z]], [0, 0, 1]], [[[x1, 0, -z], [x0, 0, -z], [x0, a, -z], [x1, b, -z]], [0, 0, -1]], [[[x0, a, z], [x1, b, z], [x1, b, -z], [x0, a, -z]], [0, 1, 0]]]) for (const k of [0, 1, 2, 0, 2, 3]) put(...v[k], n, c, 0);
    }
  }

  // --- damage -------------------------------------------------------------------------------------------------------
  /** An explosion at `p`. Panels within `r` metres break, those around them crack, and cracks add up. `cap` is the most one blast can do. */
  blast(p, r, cap = 1) {
    const out = []; let weak = false;
    for (const w of this.list) {
      const { u, d } = this.local(w, p), dz = Math.max(0, Math.abs(d) - w.t / 2), far = r * 2; if (dz > far || Math.abs(u) > w.l / 2 + far) continue;
      const near = this.point(w, clamp(u, -w.l / 2, w.l / 2), clamp(p.y, 0.3, w.h - 0.1), clamp(d, -w.t / 2, w.t / 2)), a = V(p.x, Math.max(0.3, p.y), p.z), q = near.clone().sub(a), ql = q.length();
      if (ql > 0.3) { q.divideScalar(ql); const h = this.solids.ray(a.x, a.y, a.z, q.x, q.y, q.z, ql - 0.12); if (h && h.box.wall !== w) continue; }                       // another wall is in between
      for (let i = 0; i < w.n; i++) for (let y = 0; y < w.state[i]; y++) {
        const dx = Math.max(0, Math.abs(u - this.middle(w, i)) - w.cw / 2), lo = y ? LEDGE : 0, hi = y ? w.h : w.tall ? LEDGE : w.h, dy = Math.max(0, lo - p.y, p.y - hi), e = Math.hypot(dx, dy, dz); if (e > far) continue;
        w.crack[y][i] += Math.min(cap, (r / Math.max(0.05, e)) ** 1.5) * (w.tall ? 1 : 1.2); weak = true; if (w.crack[y][i] >= 1) out.push([w, i, y]);
      }
    }
    return this.fall(out, p, weak, 1 + r * 1.6);
  }
  /** A charge on the wall: a clean doorway of three panels, pushed away from the side it was on. */
  breach(w, u, side) {
    const mid = clamp(Math.round((u + w.l / 2) / w.cw - 1.5), 0, Math.max(0, w.n - 3)), out = []; for (let i = mid - 1; i <= mid + 3; i++) { if (i < 0 || i >= w.n) continue; const in3 = i >= mid && i < mid + 3; for (let y = 0; y < 2; y++) w.crack[y][i] += in3 ? 1 : 0.6; if (in3) out.push([w, i, 0]); }
    return this.fall(out, this.point(w, u, 1, side * 0.4), true, 5);
  }
  /** Bullets only chip a sound wall, but they can finish off a badly cracked one. */
  shot(box, p, dmg) {
    const w = box?.wall; if (!w) return; const i = this.column(w, p), y = w.tall && p.y > LEDGE ? 1 : 0; if (w.state[i] <= y || w.crack[y][i] < 0.3) return;
    w.crack[y][i] += dmg / 560; if (w.crack[y][i] >= 1) this.fall([[w, i, y]], this.point(w, this.middle(w, i), p.y, Math.sign(this.local(w, p).d) * 0.4), true, 2);
  }

  /** Takes the panels away, with everything that rested on them, and tells the rest of the game. `at` is where the push came from. */
  fall(list, at, weak, push) {
    const hit = new Map(), low = (w, i, s) => { if (w.state[i] <= s) return; if (!hit.has(w)) hit.set(w, new Map()); if (!hit.get(w).has(i)) hit.get(w).set(i, w.state[i]); w.state[i] = s; };
    for (const [w, i, y] of list) low(w, i, y);
    for (const w of hit.keys()) for (let pass = 0; pass < 2; pass++) for (let i = 1; i < w.n - 1; i++) { const n = Math.max(w.state[i - 1], w.state[i + 1]); if (n < w.state[i]) low(w, i, n); }              // a panel standing on its own falls over
    const groups = new Set(); if (weak) for (const w of this.list) if (Math.hypot(w.x - at.x, w.z - at.z) < w.l / 2 + 5) groups.add(w.group); for (const w of hit.keys()) groups.add(w.group); for (const g of groups) this.shape(g);
    if (!hit.size) return null; const A = { x0: 99, x1: -99, z0: 99, z1: -99 }, holes = [];
    for (const [w, cols] of hit) {
      this.solid(w); for (const [i, was] of cols) {
        const now = w.state[i], y0 = this.top(w, now), y1 = this.top(w, was), c = this.point(w, this.middle(w, i), (y0 + y1) / 2); holes.push({ w, c, y0, y1 }); A.x0 = Math.min(A.x0, c.x); A.x1 = Math.max(A.x1, c.x); A.z0 = Math.min(A.z0, c.z); A.z1 = Math.max(A.z1, c.z);
        const side = -Math.sign(this.local(w, at).d) || 1, out = V(w.s * side, 0, w.c * side), L = LOOK[w.kind], n = Math.ceil((y1 - y0) * 5);
        for (let k = 0; k < n * 2; k++) {
          const p = this.point(w, this.middle(w, i) + rand(-0.5, 0.5) * w.cw, rand(y0, y1), rand(-0.5, 0.5) * w.t), v = out.clone().multiplyScalar(rand(-0.25, 1) * push).add(V(rand(-1, 1), rand(0, 2.6), rand(-1, 1))), brick = w.kind === 'house' && k % 2; const g = rand(0.75, 1);
          this.rubble.add(brick ? 'brick' : 'rock', p, v, brick ? rand(0.9, 1.15) : rand(0.04, k % 5 ? 0.11 : 0.2), (brick ? pick(L.core.slice(0, 2)) : L.face).map((x) => x * g * (brick ? 1 : 0.8)));
        }
      }
    }
    this.onChange?.({ x0: A.x0 - 1.6, x1: A.x1 + 1.6, z0: A.z0 - 1.6, z1: A.z1 + 1.6 }, holes); return holes;
  }

  /** Everything back up. Says whether anything had been broken. */
  reset() {
    this.rubble.clear(); let any = false; const groups = new Set();
    for (const w of this.list) { const broke = w.state.some((s) => s < w.full); if (!broke && !w.crack[0].some(Boolean) && !w.crack[1].some(Boolean)) continue; w.state.fill(w.full); w.crack[0].fill(0); w.crack[1].fill(0); groups.add(w.group); if (broke) { any = true; this.solid(w); } }
    for (const g of groups) this.shape(g); return any;
  }
  update(dt) { this.rubble.update(dt); }
}
