import * as THREE from 'three';
import { V, clamp, clamp01, lerp, smooth } from './math.js';

// The ground inside the wall. It starts flat, explosions push bowls into it, and everything that stands on it, rolls over
// it, shoots at it or looks across it asks here how high it is.

const CELL = 0.25, HALF = 24, N = (HALF * 2) / CELL + 1, TILE = 24, TILES = (N - 1) / TILE, FAR = 100;       // samples per side, cells per tile, tiles per side
export const DEEP = 1.15, RIM = 0.24;                        // the deepest a crater gets, the highest its edge gets
const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

class Ground {
  constructor() { this.h = new Float32Array(N * N); this.dirt = new Float32Array(N * N); this.soot = new Float32Array(N * N); this.pits = []; this.fine = new Uint8Array(TILES * TILES); this.loose = []; this.touched = false; }

  /** Below this height something might touch the ground. */
  get high() { return RIM + 0.02; }
  get uneven() { return this.pits.length > 0; }
  /** How high the ground is without craters. The war map has hills; this yard is flat. */
  base() { return 0; }
  /** Height at a point. Flat everywhere until something explodes. */
  at(x, z) {
    if (!this.pits.length) return 0; const u = (x + HALF) / CELL, v = (z + HALF) / CELL, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= N - 1 || j >= N - 1) return 0;
    const f = u - i, g = v - j, k = j * N + i, h = this.h; return (h[k] * (1 - f) + h[k + 1] * f) * (1 - g) + (h[k + N] * (1 - f) + h[k + N + 1] * f) * g;
  }
  normal(x, z, out = V()) { const e = 0.2; return this.pits.length ? out.set(this.at(x - e, z) - this.at(x + e, z), 2 * e, this.at(x, z - e) - this.at(x, z + e)).normalize() : out.set(0, 1, 0); }

  /** Distance along a ray (unit length) to the ground, or -1. With `flat` false only craters count, which is all that can hide anything. */
  ray(ox, oy, oz, dx, dy, dz, far, flat = true) {
    let best = -1; if (flat && dy < -1e-4 && oy > 0) { const t = -oy / dy; if (t <= far && this.at(ox + dx * t, oz + dz * t) > -0.01) { best = t; far = t; } }
    if (!this.pits.length || Math.min(oy, oy + dy * far) > RIM) return best; const A = dx * dx + dz * dz;
    for (const c of this.pits) {
      const rx = ox - c.x, rz = oz - c.z, B = rx * dx + rz * dz, C = rx * rx + rz * rz - c.r * c.r; let a = 0, b = far;
      if (A < 1e-8) { if (C > 0) continue; } else { const D = B * B - A * C; if (D <= 0) continue; const q = Math.sqrt(D); a = Math.max(0, (-B - q) / A); b = Math.min(far, (-B + q) / A); if (b <= a) continue; }
      if (Math.min(oy + dy * a, oy + dy * b) > RIM) continue;
      const n = Math.ceil((b - a) / 0.12); let last = a; for (let i = 0; i <= n; i++) {
        const t = a + ((b - a) * i) / n; if (oy + dy * t >= this.at(ox + dx * t, oz + dz * t)) { last = t; continue; }
        let lo = last, hi = t; for (let k = 0; k < 6; k++) { const m = (lo + hi) / 2; if (oy + dy * m < this.at(ox + dx * m, oz + dz * m)) hi = m; else lo = m; } best = lo; far = lo; break;
      }
    }
    return best;
  }
  /** True when no edge of a crater stands between two points `l` apart. */
  clear(a, dx, dy, dz, l) { return !this.pits.length || Math.min(a.y, a.y + dy * l) > RIM || this.ray(a.x, a.y, a.z, dx, dy, dz, l - 0.06, false) < 0; }

  /** Blows a bowl of radius `r` into the ground, deeper where there already is one. Nothing that stands on it loses its footing. Returns the bowl, or null when the ground held. */
  dig(x, z, r, depth, solids, walls) {
    const L = r * 1.75, near = (solids.near?.(x, z, L + 0.6) || solids.list).filter((b) => b.on && Math.hypot(b.x - x, b.z - z) < b.r + L + 0.6).concat(walls.filter((w) => Math.hypot(w.x - x, w.z - z) < w.l / 2 + L + 1).map((w) => ({ x: w.x, z: w.z, c: w.c, s: w.s, hw: w.l / 2, hd: w.t / 2 }))), loose = this.loose.filter((o) => Math.hypot(o.x - x, o.z - z) < o.r + L + 0.6);
    const firm = (px, pz) => {                                                 // 0 right at something that stands here, 1 from half a metre away
      let d = HALF - 0.15 - Math.max(Math.abs(px), Math.abs(pz)); for (const b of near) { const rx = px - b.x, rz = pz - b.z; d = Math.min(d, Math.hypot(Math.max(0, Math.abs(rx * b.c - rz * b.s) - b.hw), Math.max(0, Math.abs(rx * b.s + rz * b.c) - b.hd)) - 0.1); }
      for (const o of loose) d = Math.min(d, Math.hypot(px - o.x, pz - o.z) - o.r); return smooth(d / 0.7);
    };
    const turn = hash(x, z) * 6.28, soft = []; let low = 0;
    this.each(x, z, L, (k, px, pz, d) => {
      const a = Math.atan2(pz - z, px - x) + turn, R = r * (1 + 0.1 * Math.sin(a * 3) + 0.06 * Math.sin(a * 7 + 1)), q = d / R, m = firm(px, pz); if (q > 1.75) return; const lump = hash(px, pz) - 0.5;
      const bowl = q < 1 ? (1 - q * q) ** 1.15 : 0, rim = Math.exp(-(((q - 1.14) / 0.24) ** 2)) * Math.min(0.17, depth * 0.34), h = this.h[k];
      this.h[k] = clamp(h + m * (-(depth * bowl * (1 + lump * 0.16)) * (h < 0 ? Math.max(0, 1 + h / DEEP) : 1) + rim * (1 + lump * 0.7) * clamp01(1 + h * 3)), -DEEP, RIM - 0.02);
      this.dirt[k] = Math.max(this.dirt[k], m * smooth((1.5 - q) / 0.42) * clamp01(depth * 4)); if (m > 0) soft.push(k);
    });
    for (let pass = 0; pass < 2; pass++) {                                                       // loose earth slides: no slope stays steeper than about 50 degrees
      const next = soft.map((k) => { const h = this.h, a = (h[k - 1] + h[k + 1] + h[k - N] + h[k + N]) / 4, s = Math.max(Math.abs(h[k - 1] - h[k + 1]), Math.abs(h[k - N] - h[k + N])) / (2 * CELL); return lerp(h[k], a || 0, s > 1.1 ? 0.75 : 0.25); }); soft.forEach((k, i) => { this.h[k] = next[i]; });
    }
    for (const k of soft) low = Math.min(low, this.h[k]);
    this.burn(x, z, r * 2, 1); if (low > -0.06) return null;
    const old = this.pits.find((c) => Math.hypot(c.x - x, c.z - z) < r * 0.5), c = old || { x, z, r: 0, bowl: 0 }; c.r = Math.max(c.r, r * 1.75 + Math.hypot(c.x - x, c.z - z)); c.bowl = Math.max(c.bowl, r); c.deep = -low; if (!old) this.pits.push(c); return c;
  }
  /** Blackens the ground. */
  burn(x, z, r, k = 1) { this.each(x, z, r, (i, px, pz, d) => { const a = Math.atan2(pz - z, px - x), q = d / (r * (0.72 + 0.28 * Math.sin(a * 9 + x * 5) * Math.sin(a * 4 + z * 3))); if (q < 1) this.soot[i] = Math.max(this.soot[i], k * (1 - q) ** 0.8); }); }

  each(x, z, r, fn) {
    const lo = (v) => clamp(Math.floor((v - r + HALF) / CELL), 0, N - 1), hi = (v) => clamp(Math.ceil((v + r + HALF) / CELL), 0, N - 1), i0 = lo(x), i1 = hi(x), j0 = lo(z), j1 = hi(z);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const px = i * CELL - HALF, pz = j * CELL - HALF, d = Math.hypot(px - x, pz - z); if (d <= r) fn(j * N + i, px, pz, d); }
    for (let j = Math.floor(Math.max(0, j0 - 1) / TILE); j <= Math.min(TILES - 1, Math.floor(j1 / TILE)); j++) for (let i = Math.floor(Math.max(0, i0 - 1) / TILE); i <= Math.min(TILES - 1, Math.floor(i1 / TILE)); i++) if (!this.fine[j * TILES + i]) { this.fine[j * TILES + i] = 1; this.recut = true; }
    const R = this.rows || [N, 0]; this.rows = [Math.min(R[0], Math.max(0, j0 - 1)), Math.max(R[1], Math.min(N - 1, j1 + 1))]; this.touched = true;
  }
  /** Whole again, for a new run. */
  reset() {
    if (!this.touched) return false; this.h.fill(0); this.dirt.fill(0); this.soot.fill(0); this.fine.fill(0); this.pits.length = 0; this.touched = false; this.recut = true; this.rows = [0, N - 1]; return true;
  }

  // --- drawing -----------------------------------------------------------------------------------------------
  // One grid of points for the whole yard. An untouched tile is drawn as a simple fan over its edge points, a tile with a
  // crater with all of them; because the edge points are the same either way, no gap can open between the two.
  /** [geometry of all the ground, geometry of the yard for what is painted on it] */
  build() {
    const M = N * N + 8, pos = new Float32Array(M * 3), nor = new Float32Array(M * 3), uvA = new Float32Array(M * 2), uvB = new Float32Array(M * 2), put = (k, x, z) => { pos.set([x, 0, z], k * 3); nor.set([0, 1, 0], k * 3); uvA.set([x / 200 + 0.5, 0.5 - z / 200], k * 2); uvB.set([x / (HALF * 2) + 0.5, 0.5 - z / (HALF * 2)], k * 2); };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) put(j * N + i, i * CELL - HALF, j * CELL - HALF);
    [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]].forEach(([x, z], i) => put(N * N + i, x * FAR, z * FAR));
    const attr = (a, n) => { const b = new THREE.BufferAttribute(a, n); b.setUsage(THREE.DynamicDrawUsage); return b; }; this.A = { position: attr(pos, 3), normal: attr(nor, 3), dug: attr(new Float32Array(M * 2), 2) };
    this.geo = [uvA, uvB].map((uv) => { const g = new THREE.BufferGeometry(); for (const k in this.A) g.setAttribute(k, this.A[k]); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.boundingSphere = new THREE.Sphere(V(), 150); return g; });
    this.cut(); return this.geo;
  }
  cut() {
    const yard = [], T = TILE, id = (i, j) => j * N + i, tri = (a, b, c) => yard.push(a, b, c);
    for (let tj = 0; tj < TILES; tj++) for (let ti = 0; ti < TILES; ti++) {
      const i0 = ti * T, j0 = tj * T; if (this.fine[tj * TILES + ti]) { for (let j = j0; j < j0 + T; j++) for (let i = i0; i < i0 + T; i++) { const a = id(i, j), b = a + 1, c = a + N, d = c + 1; if ((i + j) & 1) { tri(a, c, b); tri(b, c, d); } else { tri(a, c, d); tri(a, d, b); } } continue; }
      const ring = []; for (let i = 0; i < T; i++) ring.push(id(i0 + i, j0)); for (let j = 0; j < T; j++) ring.push(id(i0 + T, j0 + j)); for (let i = T; i > 0; i--) ring.push(id(i0 + i, j0 + T)); for (let j = T; j > 0; j--) ring.push(id(i0, j0 + j));
      const mid = id(i0 + T / 2, j0 + T / 2); for (let k = 0; k < ring.length; k++) tri(mid, ring[(k + 1) % ring.length], ring[k]);
    }
    const all = yard.slice(), O = N * N, side = (pts, c0, m, c1) => { all.push(m, pts[0], c0, m, c1, pts[pts.length - 1]); for (let k = 0; k < pts.length - 1; k++) all.push(m, pts[k + 1], pts[k]); }, row = [...Array(N).keys()];
    side(row.map((i) => id(i, 0)), O, O + 1, O + 2); side(row.map((j) => id(N - 1, j)), O + 2, O + 3, O + 4); side(row.map((i) => id(N - 1 - i, N - 1)), O + 4, O + 5, O + 6); side(row.map((j) => id(0, N - 1 - j)), O + 6, O + 7, O);
    [all, yard].forEach((ix, i) => { const b = new THREE.BufferAttribute(new Uint32Array(ix), 1); this.geo[i].index ? (this.geo[i].dispose(), this.geo[i].setIndex(b)) : this.geo[i].setIndex(b); });
  }
  /** Hands what changed to the graphics card; once a frame. */
  update() {
    if (!this.rows || !this.geo) return; const [j0, j1] = this.rows, { position: P, normal: Q, dug: D } = this.A, h = this.h; this.rows = null;
    for (let j = j0; j <= j1; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i, l = i ? k - 1 : k, r = i < N - 1 ? k + 1 : k, u = j ? k - N : k, d = j < N - 1 ? k + N : k; P.array[k * 3 + 1] = h[k]; D.array[k * 2] = this.dirt[k]; D.array[k * 2 + 1] = this.soot[k];
      const x = (h[l] - h[r]) / (2 * CELL), z = (h[u] - h[d]) / (2 * CELL), s = 1 / Math.hypot(x, 1, z); Q.array[k * 3] = x * s; Q.array[k * 3 + 1] = s; Q.array[k * 3 + 2] = z * s;
    }
    for (const a of [P, Q, D]) { a.clearUpdateRanges(); a.addUpdateRange(j0 * N * a.itemSize, (j1 - j0 + 1) * N * a.itemSize); a.needsUpdate = true; }
    if (this.recut) { this.recut = false; this.cut(); }
  }
}
export const terrain = new Ground();
