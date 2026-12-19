import * as THREE from 'three';
import { clamp, damp } from '../math.js';
import { HX, HZ, WATER, hash } from './land.js';
import { atlas } from './atlas.js';
import { MAP } from './maps/index.js';
import { Chart, View, PAPER, INK } from './bigmap.js';

// The big map is a model on a table: the staff officer's sheet laid over the real hills, with every house and tree standing on it.
// The symbols are still drawn by bigmap.js on a canvas in front; `Solid` only tells them where things are on the screen.

const UP = 2.1, STEP = 8, FOV = 30, HOME = { yaw: 0, tilt: 0.92 }, v = new THREE.Vector3(), q = new THREE.Vector3();
const M4 = new THREE.Matrix4(), QT = new THREE.Quaternion(), AX = new THREE.Vector3(0, 1, 0);

export class Diorama {
  constructor(renderer, map) {
    this.r = renderer; this.map = map; this.scene = new THREE.Scene(); this.scene.background = new THREE.Color('#191614'); this.cam = new THREE.PerspectiveCamera(FOV, 1, 20, 6000); const S = this.scene;
    const nx = (HX * 2) / STEP + 1, nz = (HZ * 2) / STEP + 1; this.nx = nx; this.nz = nz; this.H = new Float32Array(nx * nz); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) this.H[j * nx + i] = Math.max(WATER, map.land.base(i * STEP - HX, j * STEP - HZ)) * UP;
    // The sheet, over the hills.
    const pic = atlas(map, 1.5, true), tex = new THREE.CanvasTexture(pic); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; const geo = this.skin(pic.width / pic.scale, pic.height / pic.scale), ground = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: tex })); ground.receiveShadow = ground.castShadow = true; S.add(ground);
    this.frontTex = null; this.frontGeo = this.skin(HX * 2, HZ * 2); this.front = new THREE.Mesh(this.frontGeo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, toneMapped: false })); this.front.renderOrder = 1; S.add(this.front);
    // Cut sides like a model, and the table it lies on.
    const P = [], N = [], I = [], wall = (pts, x, z) => { const s = P.length / 3; for (const [a, b] of pts) { P.push(a, this.h(a, b), b, a, -16, b); N.push(x, 0, z, x, 0, z); } for (let i = 0; i < pts.length - 1; i++) { const k = s + i * 2; I.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); } }, line = (n, f) => [...Array(n)].map((_, i) => f(i * STEP));
    wall(line(nx, (t) => [t - HX, HZ]), 0, 1); wall(line(nx, (t) => [t - HX, -HZ]), 0, -1); wall(line(nz, (t) => [HX, t - HZ]), 1, 0); wall(line(nz, (t) => [-HX, t - HZ]), -1, 0); const side = new THREE.BufferGeometry(); side.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); side.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); side.setIndex(I); S.add(new THREE.Mesh(side, new THREE.MeshLambertMaterial({ color: '#6d5138', side: THREE.DoubleSide })));
    const table = new THREE.Mesh(new THREE.BoxGeometry(HX * 2 + 60, 14, HZ * 2 + 60), new THREE.MeshLambertMaterial({ color: '#4a3424' })); table.position.y = -23; table.receiveShadow = true; S.add(table);
    // Trees and houses, a little bigger than life so they can be read from above.
    const many = (g, col, list, put, tint) => { if (!list.length) return; const m = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ color: '#fff', flatShading: true }), list.length), c = new THREE.Color(); list.forEach((b, i) => { m.setMatrixAt(i, put(b)); m.setColorAt(i, c.set(tint ? tint(b) : col)); }); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; S.add(m); };
    const trees = map.solids.list.filter((b) => b.tag === 'tree'), at = (b, y, sx, sy, sz, yaw = 0) => M4.compose(v.set(b.x, this.h(b.x, b.z) + y, b.z), QT.setFromAxisAngle(AX, yaw), q.set(sx, sy, sz)), R = (b, n) => hash(b.x, b.z, n);
    many(new THREE.CylinderGeometry(0.5, 0.7, 1, 5), '#5b4330', trees, (b) => at(b, 1.5, 1, 4, 1)); many(new THREE.IcosahedronGeometry(1, 0), '', trees, (b) => { const k = 3 + R(b, 1) * 1.5; return at(b, 5.2 + k * 0.5, k, k * 1.25, k, R(b, 2) * 6); }, (b) => (MAP.snow ? ['#5d7d74', '#e8eff5', '#4c6b62', '#cfdde4'] : ['#647a42', '#75874f', '#586d3c', '#7f8a4c'])[(R(b, 3) * 4) | 0]);
    const roof = new THREE.BufferGeometry(); roof.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, -1, 0, 1, 1, 0, 1, 1, 0, -1, -1, 1, 0, 1, 1, 0], 3)); roof.setIndex([1, 2, 5, 1, 5, 4, 3, 0, 4, 3, 4, 5, 0, 1, 4, 2, 3, 5]); const prism = roof.toNonIndexed(); prism.computeVertexNormals();
    const CITY = !!MAP.city, tall = (b) => clamp((b.h || 6) * (CITY ? 0.75 : 0.95), 4, CITY ? 96 : 18), long = (b) => b.hw >= b.hd; many(new THREE.BoxGeometry(2, 1, 2), '', map.houses, (b) => at(b, tall(b) * 0.5 - 1.5, b.hw * 1.12, tall(b) + 3, b.hd * 1.12, b.yaw ?? Math.atan2(b.s, b.c)), (b) => (CITY ? (b.h > 46 ? ['#3f6f96', '#4a8496', '#587a92', '#2f4a66'] : ['#b9bcbc', '#8e9ca6', '#cfcdc6', '#7d8c98']) : MAP.snow ? ['#8e3226', '#c08a3c', '#e2ded2', '#3f5f7c'] : ['#d9c7a2', '#cdb590', '#e0d2b4', '#b99f7d'])[(R(b, 4) * 4) | 0]);
    if (CITY) many(new THREE.BoxGeometry(2, 1, 2), '', map.houses, (b) => at(b, tall(b) + 0.4, b.hw * 1.02, 2, b.hd * 1.02, b.yaw ?? Math.atan2(b.s, b.c)), (b) => ['#dfe3e4', '#c6ccd0', '#aeb8be'][(R(b, 5) * 3) | 0]); else if (MAP.desert) many(new THREE.BoxGeometry(2, 1, 2), '', map.houses, (b) => at(b, tall(b) + 0.4, b.hw * 1.2, 1.3, b.hd * 1.2, b.yaw ?? Math.atan2(b.s, b.c)), (b) => (b.hw * b.hd > 260 ? '#c98f5a' : ['#f0e3c6', '#e6d5b2', '#d8c29a'][(R(b, 5) * 3) | 0]));      // flat roofs in the desert
    else many(prism, '', map.houses, (b) => at(b, tall(b), (long(b) ? b.hw : b.hd) * 1.25, Math.min(b.hw, b.hd) * 0.95, (long(b) ? b.hd : b.hw) * 1.3, (b.yaw ?? Math.atan2(b.s, b.c)) + (long(b) ? 0 : Math.PI / 2)), (b) => (MAP.snow ? '#f2f6fa' : b.hw * b.hd > 70 ? '#7a3b2c' : ['#8f4c38', '#9a5740', '#7f5a45'][(R(b, 5) * 3) | 0]));
    many(new THREE.BoxGeometry(2, 1, 2), '#8d7a66', map.ruins || [], (b) => at(b, 1, b.hw, 4, b.hd, b.yaw ?? Math.atan2(b.s, b.c)));
    // Evening light from the upper left. Nothing on the table moves, so the shadows are made once.
    S.add(new THREE.HemisphereLight('#e8ecf2', '#8a7458', 2.1)); const sun = new THREE.DirectionalLight('#ffe2b4', 3.1); sun.position.set(-900, 620, 260); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); Object.assign(sun.shadow.camera, { left: -860, right: 860, top: 620, bottom: -620, near: 100, far: 2400 }); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 2; sun.shadow.autoUpdate = false; sun.shadow.needsUpdate = true; S.add(sun);
  }
  /** The hills as a surface of their own, with a sheet of w × h metres laid over them. */
  skin(w, h) { const { nx, nz, H } = this, g = new THREE.BufferGeometry(), P = new Float32Array(nx * nz * 3), U = new Float32Array(nx * nz * 2), I = []; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i, x = i * STEP - HX, z = j * STEP - HZ; P.set([x, H[k], z], k * 3); U.set([0.5 + x / w, 0.5 - z / h], k * 2); if (i < nx - 1 && j < nz - 1) I.push(k, k + nx, k + 1, k + 1, k + nx, k + nx + 1); } g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g; }
  /** Height of the model. */
  h(x, z) { const a = clamp((x + HX) / STEP, 0, this.nx - 1.001), b = clamp((z + HZ) / STEP, 0, this.nz - 1.001), i = a | 0, j = b | 0, f = a - i, g = b - j, H = this.H, k = j * this.nx + i; return (H[k] * (1 - f) + H[k + 1] * f) * (1 - g) + (H[k + this.nx] * (1 - f) + H[k + this.nx + 1] * f) * g; }
  /** The colours of who holds what. */
  hold(front, on) { this.front.visible = !!on; if (!this.frontTex) { this.frontTex = new THREE.CanvasTexture(front.c); this.frontTex.colorSpace = THREE.SRGBColorSpace; this.front.material.map = this.frontTex; this.front.material.needsUpdate = true; } if (this.key !== front.key) { this.key = front.key; this.frontTex.needsUpdate = true; } }
  render() { this.r.render(this.scene, this.cam); }
}

/** A chart in front of the model. Flags stand on poles, planes fly above their shadow. */
export class Solid extends Chart {
  constructor(canvas, model) { super(canvas); this.model = model; this.solid = true; }
  at(p, up = 0) { const m = this.model; v.set(p.x, m.h(p.x, p.z) + (up || (p.near && p.id ? 15 : 0)), p.z).project(m.cam); return [(v.x * 0.5 + 0.5) * this.w, (0.5 - v.y * 0.5) * this.h]; }
  back(a, b) { const m = this.model, o = m.cam.position; v.set((a / this.w) * 2 - 1, 1 - (b / this.h) * 2, 0.5).unproject(m.cam).sub(o).normalize(); if (v.y > -0.02) v.y = -0.02; let t = o.y / -v.y, y = 0; for (let i = 0; i < 6; i++) { t = (o.y - y) / -v.y; y = m.h(o.x + v.x * t, o.z + v.z * t); } return { x: clamp(o.x + v.x * t, -HX, HX), z: clamp(o.z + v.z * t, -HZ, HZ) }; }
  turn(yaw, p) { const [a, b] = this.at(p), [c, d] = this.at({ x: p.x - Math.sin(yaw) * 5, z: p.z - Math.cos(yaw) * 5 }); return Math.atan2(d - b, c - a); }
  wipe() { this.x.clearRect(0, 0, this.w, this.h); }
  sheet() {}
  border(front, on) { this.model.hold(front, on); if (!on) return; const x = this.x; x.lineCap = 'round'; const L = front.lines.map(([a, b, c, d]) => [this.at({ x: a, z: b }, 0), this.at({ x: c, z: d }, 0)]); for (const [k, col] of [[1, 'rgba(32,96,150,.95)'], [-1, 'rgba(178,44,22,.95)']]) { x.beginPath(); for (const [[a, b], [c, d]] of L) { const l = Math.hypot(c - a, d - b) || 1, nx = ((d - b) / l) * k * 1.7, ny = (-(c - a) / l) * k * 1.7; x.moveTo(a - nx, b - ny); x.lineTo(c - nx, d - ny); } x.strokeStyle = col; x.lineWidth = 3; x.stroke(); } }
  stem(p, up, col = PAPER) { const [a, b] = this.at({ x: p.x, z: p.z }), [c, d] = this.at(p, up), x = this.x; x.lineCap = 'round'; x.beginPath(); x.moveTo(a, b); x.lineTo(c, d); x.strokeStyle = INK; x.lineWidth = 4.5; x.stroke(); x.strokeStyle = col; x.lineWidth = 2; x.stroke(); x.beginPath(); x.ellipse(a, b, 4, 2.4, 0, 0, 7); x.fillStyle = INK; x.fill(); }
  flag(f, ...r) { this.stem(f, 15); super.flag(f, ...r); }
  motor(m, ...r) { if (m.K.air && m.pos.y > 4) this.stem(m.pos, this.lift(m), 'rgba(248,239,214,.55)'); super.motor(m, ...r); }
  lift(m) { return m.K.air ? Math.max(0.01, m.pos.y * 1.2) : 0; }
}

/** The hand that moves the model: drag, zoom to the pointer, turn and tilt. */
export class Hand extends View {
  constructor() { super(); this.yaw = this.wantYaw = HOME.yaw; this.tilt = this.wantTilt = HOME.tilt; this.box = ''; }
  home() { super.home(); this.yaw = this.wantYaw = HOME.yaw; this.tilt = this.wantTilt = HOME.tilt; this.hold = null; if (!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { this.z = 1.7; this.tilt = 0.55; } }
  place(C, x0, y0, w, h) { const c = C.model.cam, d = this.far / this.z, k = Math.cos(this.tilt) * d, y = C.model.h(this.p.x, this.p.z); c.aspect = C.w / C.h; c.position.set(this.p.x + Math.sin(this.yaw) * k, y + Math.sin(this.tilt) * d, this.p.z + Math.cos(this.yaw) * k); c.lookAt(this.p.x, y, this.p.z); c.setViewOffset(C.w, C.h, C.w / 2 - (x0 + w / 2), C.h / 2 - (y0 + h / 2), C.w, C.h); c.updateMatrixWorld(); C.k = C.h / (2 * d * Math.tan((FOV * Math.PI) / 360)); }
  /** As far away as it takes to see all four corners between the panels. */
  fit(C, x0, y0, w, h) { const key = [C.w, C.h, x0, y0, w, h].join(); if (key === this.box) return; this.box = key; const s = [this.z, this.yaw, this.tilt, this.p]; this.z = 1; this.yaw = HOME.yaw; this.tilt = HOME.tilt; this.p = { x: 0, z: 0 }; for (this.far = 700; this.far < 5200; this.far *= 1.04) { this.place(C, x0, y0, w, h); if ([[-1, -1], [1, -1], [1, 1], [-1, 1]].every(([a, b]) => { const [X, Y] = C.at({ x: a * HX, z: b * HZ }); return X > x0 && X < x0 + w && Y > y0 && Y < y0 + h; })) break; } this.far *= 0.84; [this.z, this.yaw, this.tilt, this.p] = s; }
  frame(C, pic, x0, y0, w, h, dt) {
    C.pic = pic; this.fit(C, x0, y0, w, h); this.z = damp(this.z, this.want, 11, dt); this.yaw = damp(this.yaw, this.wantYaw, 16, dt); this.tilt = damp(this.tilt, this.wantTilt, 9, dt);
    if (this.hold) { const [a, b, g] = this.hold; this.place(C, x0, y0, w, h); const n = C.back(a, b); this.p.x += g.x - n.x; this.p.z += g.z - n.z; if (Math.abs(this.z - this.want) < 0.004) this.hold = null; } this.keep(); this.place(C, x0, y0, w, h);
  }
  zoom(C, a, b, d) { if (!d) return; this.hold = [a, b, C.back(a, b)]; this.want = clamp(this.want * Math.exp(-d * 3), 1, 9); }
  drag(C, dx, dy, a, b) { const f = C.back(a - dx, b - dy), t = C.back(a, b), l = Math.hypot(f.x - t.x, f.z - t.z), k = l > 160 ? 160 / l : 1; this.p.x += (f.x - t.x) * k; this.p.z += (f.z - t.z) * k; this.hold = null; this.keep(); }
  spin(dx, dy) { this.wantYaw -= dx * 0.006; this.wantTilt = clamp(this.wantTilt + dy * 0.005, 0.42, 1.45); this.hold = null; }
}
