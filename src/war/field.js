import { clamp } from '../math.js';
import { Solids } from '../nav.js';
import { terrain } from '../ground.js';
import { HX, HZ, WATER } from './land.js';
import { MAP } from './maps/index.js';

// Everything people bump into, hide behind and walk around on the big map. Thousands of things stand here, so they are kept in
// squares of 8 m and every question only looks at the squares it touches.

const N1 = { x: 0, y: 1, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }, normalize() { const l = Math.hypot(this.x, this.y, this.z) || 1; this.x /= l; this.y /= l; this.z /= l; return this; } };
const Q = 8, QX = (HX * 2) / Q, QZ = (HZ * 2) / Q, WX = HX * 2, WZ = HZ * 2, FX = HX, FZ = HZ, NONE = 65535, H = { t: 0, ax: 0, sg: 0 };

export class WarSolids extends Solids {
  constructor() { super(); this.cells = Array(QX * QZ); this.mark = 0; this.movers = []; this.skip = this.skip2 = null; }
  /** `y` is the height of the ground it stands on. */
  put(x, z, w, d, h, yaw, y, tag = null) {
    const b = this.add(x, z, w, d, h, yaw, tag); b.y = y; b.m = 0; const ex = Math.abs(b.c) * b.hw + Math.abs(b.s) * b.hd, ez = Math.abs(b.s) * b.hw + Math.abs(b.c) * b.hd;
    for (let j = this.q(z - ez, HZ, QZ); j <= this.q(z + ez, HZ, QZ); j++) for (let i = this.q(x - ex, HX, QX); i <= this.q(x + ex, HX, QX); i++) (this.cells[j * QX + i] ||= []).push(b); return b;
  }
  /** Moves a box somewhere else: out of the squares it was in, into the ones it is in now. */
  move(b, x, z, yaw, y) {
    const sq = (f) => { const ex = Math.abs(b.c) * b.hw + Math.abs(b.s) * b.hd, ez = Math.abs(b.s) * b.hw + Math.abs(b.c) * b.hd; for (let j = this.q(b.z - ez, HZ, QZ); j <= this.q(b.z + ez, HZ, QZ); j++) for (let i = this.q(b.x - ex, HX, QX); i <= this.q(b.x + ex, HX, QX); i++) f(j * QX + i); };
    sq((k) => { const L = this.cells[k], n = L?.indexOf(b) ?? -1; if (n >= 0) L.splice(n, 1); }); b.x = x; b.z = z; b.y = y; b.c = Math.cos(yaw); b.s = Math.sin(yaw); sq((k) => (this.cells[k] ||= []).push(b));
  }
  q(v, H, N) { return clamp(Math.floor((v + H) / Q), 0, N - 1); }
  near(x, z, r) {
    const out = [], m = ++this.mark;
    for (let j = this.q(z - r, HZ, QZ); j <= this.q(z + r, HZ, QZ); j++) for (let i = this.q(x - r, HX, QX); i <= this.q(x + r, HX, QX); i++) { const c = this.cells[j * QX + i]; if (c) for (const b of c) if (b.m !== m) { b.m = m; if (b.on && !b.high) out.push(b); } }
    for (const b of this.movers) if (b.on && b.vehicle !== this.skip && b.vehicle !== this.skip2 && Math.abs(b.x - x) < r + b.r && Math.abs(b.z - z) < r + b.r) out.push(b); return out;
  }
  /** Where a ray enters a box: writes the distance, the axis and the side of it into `H`. */
  pierce(b, ox, oy, oz, dx, dy, dz, far, pad = 0) {
    const rx = ox - b.x, rz = oz - b.z, lx = rx * b.c - rz * b.s, lz = rx * b.s + rz * b.c, ux = dx * b.c - dz * b.s, uz = dx * b.s + dz * b.c; let t0 = 0, t1 = far, ax = -1, sg = 0;
    for (let k = 0; k < 3; k++) {
      const o = k === 0 ? lx : k === 1 ? lz : oy - b.y, u = k === 0 ? ux : k === 1 ? uz : dy, lo = k === 0 ? -b.hw - pad : k === 1 ? -b.hd - pad : -0.5, hi = k === 0 ? b.hw + pad : k === 1 ? b.hd + pad : b.h;
      if (Math.abs(u) < 1e-9) { if (o < lo || o > hi) return false; continue; }
      let a = (lo - o) / u, c = (hi - o) / u, s = -1; if (a > c) { const q = a; a = c; c = q; s = 1; } if (a > t0) { t0 = a; ax = k === 0 ? 0 : k === 1 ? 2 : 1; sg = s; } if (c < t1) t1 = c; if (t0 > t1) return false;
    }
    if (ax < 0) { t0 = 0; ax = 1; sg = 1; } H.t = t0; H.ax = ax; H.sg = sg; return true;
  }
  ray(ox, oy, oz, dx, dy, dz, far, pad = 0) {
    let best = null, bt = far, t = 0, i = Math.floor((ox + HX) / Q), j = Math.floor((oz + HZ) / Q); const m = ++this.mark, si = dx > 0 ? 1 : -1, sj = dz > 0 ? 1 : -1, tx = dx ? Q / Math.abs(dx) : 1e9, tz = dz ? Q / Math.abs(dz) : 1e9;
    let nx = dx ? ((i + (dx > 0 ? 1 : 0)) * Q - HX - ox) / dx : 1e9, nz = dz ? ((j + (dz > 0 ? 1 : 0)) * Q - HZ - oz) / dz : 1e9;
    for (const b of this.movers) { if (!b.on || b.vehicle === this.skip || b.vehicle === this.skip2) continue; const rx = b.x - ox, rz = b.z - oz, along = rx * dx + rz * dz; if (along < -b.r - pad || along > bt + b.r + pad || Math.abs(rx * dz - rz * dx) > b.r + pad) continue; if (this.pierce(b, ox, oy, oz, dx, dy, dz, bt, pad) && H.t < bt) { bt = H.t; best = { b, ax: H.ax, sg: H.sg }; } }
    for (let n = 0; n < 90 && t <= bt; n++) {
      const list = i >= 0 && j >= 0 && i < QX && j < QZ ? this.cells[j * QX + i] : null;
      if (list) for (const b of list) {
        if (b.m === m || !b.on) continue; b.m = m; if (this.pierce(b, ox, oy, oz, dx, dy, dz, bt, pad) && H.t < bt) { bt = H.t; best = { b, ax: H.ax, sg: H.sg }; }
      }
      if (nx < nz) { t = nx; nx += tx; i += si; } else { t = nz; nz += tz; j += sj; }
    }
    if (!best) return null; const { b, ax, sg } = best, hx = ax === 0 ? sg : 0, hz = ax === 2 ? sg : 0; return { distance: bt, box: b, nx: hx * b.c + hz * b.s, ny: ax === 1 ? sg : 0, nz: -hx * b.s + hz * b.c };
  }
  collide(p, r) {
    for (const b of this.near(p.x, p.z, r + 0.5)) {
      if (p.y > b.y + b.h - 0.1) continue; const rx = p.x - b.x, rz = p.z - b.z; if (rx * rx + rz * rz > (b.r + r) ** 2) continue;
      const lx = rx * b.c - rz * b.s, lz = rx * b.s + rz * b.c, cx = clamp(lx, -b.hw, b.hw), cz = clamp(lz, -b.hd, b.hd), ex = lx - cx, ez = lz - cz, d = Math.hypot(ex, ez); let nx = lx, nz = lz; if (d >= r) continue;
      const P = b.prop; if (P?.mob && P.mass < 0.35 && this.kick && d > 1e-5) { const gx = (ex / d) * b.c + (ez / d) * b.s, gz = -(ex / d) * b.s + (ez / d) * b.c, have = -(P.vx * gx + P.vz * gz); if (have < 1.6) this.kick(P, -gx * (1.8 - Math.max(0, have)), -gz * (1.8 - Math.max(0, have))); }      // a bin or a bench gets kicked along
      if (d > 1e-5) { nx = cx + (ex / d) * r; nz = cz + (ez / d) * r; } else { const px = b.hw - Math.abs(lx), pz = b.hd - Math.abs(lz); if (px < pz) nx = Math.sign(lx || 1) * (b.hw + r); else nz = Math.sign(lz || 1) * (b.hd + r); }
      p.x = b.x + nx * b.c + nz * b.s; p.z = b.z - nx * b.s + nz * b.c;
    }
  }
}

/** Where a body can go, the quickest way to every flag from anywhere, short ways round things, and places to hide. */
export class Field {
  constructor(solids) {
    this.solids = solids; this.block = new Uint8Array(WX * WZ); this.cost = new Uint8Array(WX * WZ).fill(10); this.cover = []; this.nooks = Array(QX * QZ);
    this.g = new Float32Array(WX * WZ); this.f = new Float32Array(WX * WZ); this.from = new Int32Array(WX * WZ); this.run = new Uint32Array(WX * WZ); this.shut = new Uint32Array(WX * WZ); this.turn = 0;
  }
  idx(x, z) { const i = Math.floor(x + HX), j = Math.floor(z + HZ); return i < 0 || j < 0 || i >= WX || j >= WZ ? -1 : j * WX + i; }
  walkable(x, z) { const i = this.idx(x, z); return i >= 0 && !this.block[i]; }

  /** `pace(x, z)`: how hard a place is to cross, 10 = open ground, 0 = not at all. */
  bake(pace) {
    for (let j = 0; j < WZ; j++) for (let i = 0; i < WX; i++) { const x = i + 0.5 - HX, z = j + 0.5 - HZ, k = j * WX + i, c = Math.abs(x) > HX - 6 || Math.abs(z) > HZ - 6 ? 0 : pace(x, z); this.cost[k] = c || 255; this.block[k] = c ? 0 : 1; }
    for (const b of this.solids.list) this.stamp(b);
  }
  /** The water stands somewhere else now: how hard every place in the box [x0, z0, x1, z1] is to cross. */
  recost(pace, [x0, z0, x1, z1]) { for (let j = Math.floor(z0 + HZ); j < z1 + HZ; j++) for (let i = Math.floor(x0 + HX); i < x1 + HX; i++) this.cost[j * WX + i] = pace(i + 0.5 - HX, j + 0.5 - HZ) || 255; this.two = null; }
  /** Blocks the ground under a thing, or opens it again once the thing is gone. */
  stamp(b) {
    const R = 0.36, ex = Math.abs(b.c) * b.hw + Math.abs(b.s) * b.hd + R, ez = Math.abs(b.s) * b.hw + Math.abs(b.c) * b.hd + R;
    for (let j = Math.max(0, Math.floor(b.z - ez + HZ)); j <= Math.min(WZ - 1, Math.floor(b.z + ez + HZ)); j++) for (let i = Math.max(0, Math.floor(b.x - ex + HX)); i <= Math.min(WX - 1, Math.floor(b.x + ex + HX)); i++) {
      const x = i + 0.5 - HX - b.x, z = j + 0.5 - HZ - b.z; if (Math.hypot(Math.max(0, Math.abs(x * b.c - z * b.s) - b.hw), Math.max(0, Math.abs(x * b.s + z * b.c) - b.hd)) < R) this.block[j * WX + i] = b.on ? 1 : 0;
    }
  }

  /** How far every place is from here, in steps of two metres: worked out once, then anybody can just walk downhill. */
  flow(x, z, limit = 65000, costs = null) {
    if (!costs && !this.two) { const W = (this.two = new Uint8Array(FX * FZ)); for (let j = 0; j < FZ; j++) for (let i = 0; i < FX; i++) { const k = j * 2 * WX + i * 2, B = this.block; W[j * FX + i] = B[k] + B[k + 1] + B[k + WX] + B[k + WX + 1] > 1 ? 0 : clamp(Math.min(this.cost[k], this.cost[k + WX + 1]), 1, 80); } }
    const D = new Uint16Array(FX * FZ).fill(NONE), W = costs || this.two, B = [...Array(256)].map(() => []), s = Math.floor((z + HZ) / 2) * FX + Math.floor((x + HX) / 2), DI = [1, -1, 0, 0, 1, 1, -1, -1], DJ = [0, 0, 1, -1, 1, -1, 1, -1]; D[s] = 0; B[0].push(s); let left = 1, d = 0;
    while (left > 0 && d <= limit) {
      const b = B[d & 255];
      for (let n = 0; n < b.length; n++) {
        const k = b[n]; left--; if (D[k] !== d) continue; const i = k % FX, j = (k / FX) | 0;
        for (let q = 0; q < 8; q++) { const a = i + DI[q], c = j + DJ[q]; if (a < 0 || c < 0 || a >= FX || c >= FZ) continue; const m = c * FX + a, w = W[m]; if (!w || (q > 3 && (!W[j * FX + a] || !W[c * FX + i]))) continue; const e = d + ((q > 3 ? w * 1.41 : w) | 0); if (e < D[m] && e < 65000) { D[m] = e; B[e & 255].push(m); left++; } }
      }
      b.length = 0; d++;
    }
    return D;
  }
  /** Where vehicles can drive, in squares of two metres: { tank, jeep }. A tank flattens fences and trees and only goes round what is really solid. */
  broad(map) {
    const make = (wide, limit, trench, ford) => {
      const W = new Uint8Array(FX * FZ); for (let j = 0; j < FZ; j++) for (let i = 0; i < FX; i++) { const x = i * 2 + 1 - HX, z = j * 2 + 1 - HZ, w = map.wetness(x, z), n = terrain.normal(x, z, N1).y, h = map.land.at(x, z) - map.land.base(x, z); W[j * FX + i] = Math.abs(x) > HX - 12 || Math.abs(z) > HZ - 12 || (MAP.lake || MAP.peak || MAP.carrier ? map.moat?.(x, z) || map.deep(x, z) : map.land.at(x, z) < -1.6) ? 0 : MAP.lake && map.land.at(x, z) < WATER - 0.15 ? ford : w < 0.5 && map.land.at(x, z) < WATER - 0.1 ? ford : clamp(Math.round((map.road(x, z) < 0 ? 6 : 12) + (1 - n) * 60 + (h < -0.45 ? trench : 0)), 5, 80); }
      for (const b of this.solids.list) {
        const P = b.prop, soft = P && P.hp < limit && !/Barricade/.test(P.name), R = wide, ex = Math.abs(b.c) * b.hw + Math.abs(b.s) * b.hd + R, ez = Math.abs(b.s) * b.hw + Math.abs(b.c) * b.hd + R;
        for (let j = Math.max(0, Math.floor((b.z - ez + HZ) / 2)); j <= Math.min(FZ - 1, Math.floor((b.z + ez + HZ) / 2)); j++) for (let i = Math.max(0, Math.floor((b.x - ex + HX) / 2)); i <= Math.min(FX - 1, Math.floor((b.x + ex + HX) / 2)); i++) {
          const x = i * 2 + 1 - HX - b.x, z = j * 2 + 1 - HZ - b.z, k = j * FX + i; if (!W[k] || Math.hypot(Math.max(0, Math.abs(x * b.c - z * b.s) - b.hw), Math.max(0, Math.abs(x * b.s + z * b.c) - b.hd)) > R) continue; W[k] = soft ? Math.min(80, W[k] + (P.tree ? 9 : 4)) : 0;
        }
      } return W;
    };
    this.wide = { tank: make(1.95, 2.6, 16, 40), jeep: make(1.25, 0.36, 46, 60) };
  }
  /** The closest square a vehicle can stand on. */
  roomy(x, z, W) { const I = clamp(Math.floor((x + HX) / 2), 0, FX - 1), J = clamp(Math.floor((z + HZ) / 2), 0, FZ - 1); for (let r = 0; r < 14; r++) for (let a = -r; a <= r; a++) for (let c = -r; c <= r; c++) { if (Math.max(Math.abs(a), Math.abs(c)) !== r) continue; const i = I + a, j = J + c; if (i > 0 && j > 0 && i < FX - 1 && j < FZ - 1 && W[j * FX + i]) return { x: i * 2 + 1 - HX, z: j * 2 + 1 - HZ }; } return { x, z }; }
  /** Nothing in the way of a vehicle between two points. */
  lane(W, x0, z0, x1, z1) { const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 1.4); for (let i = 1; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n, z = z0 + ((z1 - z0) * i) / n, a = Math.floor((x + HX) / 2), b = Math.floor((z + HZ) / 2); if (a < 0 || b < 0 || a >= FX || b >= FZ || !W[b * FX + a]) return false; } return true; }
  /** Like `ahead`, for something that needs room. */
  track(D, W, p, out, steps = 9) {
    let i = clamp(Math.floor((p.x + HX) / 2), 1, FX - 2), j = clamp(Math.floor((p.z + HZ) / 2), 1, FZ - 2), ok = false; if (D[j * FX + i] === NONE) { let bd = 9e9, b = null; for (let a = -4; a <= 4; a++) for (let c = -4; c <= 4; c++) { const I = i + a, J = j + c; if (I < 0 || J < 0 || I >= FX || J >= FZ || D[J * FX + I] === NONE) continue; const d = a * a + c * c; if (d < bd) { bd = d; b = [I, J]; } } if (!b) return false; out.x = b[0] * 2 + 1 - HX; out.z = b[1] * 2 + 1 - HZ; return true; }
    for (let n = 0; n < steps; n++) {
      let bi = i, bj = j, bd = D[j * FX + i]; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const a = i + di, c = j + dj; if (a < 0 || c < 0 || a >= FX || c >= FZ) continue; const d = D[c * FX + a]; if (d < bd && !(di && dj && (D[j * FX + a] === NONE || D[c * FX + i] === NONE))) { bd = d; bi = a; bj = c; } }
      if (bi === i && bj === j) break; i = bi; j = bj; const x = i * 2 + 1 - HX, z = j * 2 + 1 - HZ; if (n > 1 && !this.lane(W, p.x, p.z, x, z)) break; out.x = x; out.z = z; ok = true;
    }
    return ok;
  }
  far(D, x, z) {                                                // about metres; next to a wall the closest open square counts
    const i = clamp(Math.floor((x + HX) / 2), 2, FX - 3), j = clamp(Math.floor((z + HZ) / 2), 2, FZ - 3); let d = D[j * FX + i]; if (d !== NONE) return d / 5;
    for (let r = 1; r < 3 && d === NONE; r++) for (let a = -r; a <= r; a++) for (let c = -r; c <= r; c++) d = Math.min(d, D[(j + c) * FX + i + a]); return d === NONE ? 9999 : d / 5;
  }
  /** A point some way along the quickest route, reachable in a straight line. Writes into `out`. */
  ahead(D, p, out, steps = 7) {
    let i = clamp(Math.floor((p.x + HX) / 2), 0, FX - 1), j = clamp(Math.floor((p.z + HZ) / 2), 0, FZ - 1), ok = false; out.x = p.x; out.z = p.z;
    if (D[j * FX + i] === NONE) { let b = null, bd = 1e9;
      // Half blocked square: on to the best open one that can be reached, not back to the closest, or people walk in circles here.
      for (let a = -3; a <= 3; a++) for (let c = -3; c <= 3; c++) { const I = i + a, J = j + c; if (I < 0 || J < 0 || I >= FX || J >= FZ || D[J * FX + I] === NONE) continue; const d = Math.hypot(a, c) * 1.5 + D[J * FX + I] / 5 + (this.straight(p.x, p.z, I * 2 + 1 - HX, J * 2 + 1 - HZ) ? 0 : 40); if (d < bd) { bd = d; b = [I, J]; } } if (!b) return false; out.x = b[0] * 2 + 1 - HX; out.z = b[1] * 2 + 1 - HZ; return true; }
    for (let n = 0; n < steps; n++) {
      let bi = i, bj = j, bd = D[j * FX + i];
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const a = i + di, c = j + dj; if (a < 0 || c < 0 || a >= FX || c >= FZ) continue; const d = D[c * FX + a]; if (d < bd && !(di && dj && (D[j * FX + a] === NONE || D[c * FX + i] === NONE))) { bd = d; bi = a; bj = c; } }
      if (bi === i && bj === j) break; i = bi; j = bj; const x = i * 2 + 1 - HX, z = j * 2 + 1 - HZ; if (n > 0 && !this.straight(p.x, p.z, x, z)) break; out.x = x; out.z = z; ok = true;
    }
    return ok;
  }
  straight(x0, z0, x1, z1) { const l = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(l / 0.45); for (let i = 1; i <= n; i++) if (!this.walkable(x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n)) return false; return true; }
  open(x, z, r = 6) { if (this.walkable(x, z)) return { x, z }; for (let d = 0.7; d < r; d += 0.7) for (let a = 0; a < 12; a++) { const X = x + Math.cos(a * 0.5236) * d, Z = z + Math.sin(a * 0.5236) * d; if (this.walkable(X, Z)) return { x: X, z: Z }; } return null; }

  /** A short way round things, up to about 40 m: [{ x, z }] or null. */
  path(ax, az, bx, bz) {
    const A = this.open(ax, az), E = this.open(bx, bz); if (!A || !E) return null; if (this.straight(A.x, A.z, E.x, E.z)) return [E];
    const s = this.idx(A.x, A.z), e = this.idx(E.x, E.z), run = ++this.turn, ex = e % WX, ey = (e / WX) | 0, R = 14 + Math.max(Math.abs(ax - bx), Math.abs(az - bz)), mx = (ax + bx) / 2 + HX, mz = (az + bz) / 2 + HZ, heap = [], F = this.f;
    const H = (i) => { const dx = Math.abs((i % WX) - ex), dy = Math.abs(((i / WX) | 0) - ey); return Math.max(dx, dy) + 0.414 * Math.min(dx, dy); };
    const push = (i) => { heap.push(i); let c = heap.length - 1; while (c) { const p = (c - 1) >> 1; if (F[heap[p]] <= F[heap[c]]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; } };
    const pop = () => { const top = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let p = 0; for (;;) { let c = p * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && F[heap[c + 1]] < F[heap[c]]) c++; if (F[heap[p]] <= F[heap[c]]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; p = c; } } return top; };
    this.run[s] = run; this.g[s] = 0; this.from[s] = -1; F[s] = H(s); push(s); let ok = false, n = 0;
    while (heap.length && n++ < 2600) {
      const c = pop(); if (this.shut[c] === run) continue; this.shut[c] = run; if (c === e) { ok = true; break; } const ci = c % WX, cj = (c / WX) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue; const i = ci + di, j = cj + dj; if (i < 0 || j < 0 || i >= WX || j >= WZ || Math.abs(i - mx) > R || Math.abs(j - mz) > R) continue;
        const k = j * WX + i; if (this.block[k] || this.shut[k] === run || (di && dj && (this.block[cj * WX + i] || this.block[j * WX + ci]))) continue;
        const g = this.g[c] + (di && dj ? 1.414 : 1) * (0.6 + this.cost[k] * 0.04); if (this.run[k] !== run || g < this.g[k]) { this.run[k] = run; this.g[k] = g; this.from[k] = c; F[k] = g + H(k); push(k); }
      }
    }
    if (!ok) return null; const cells = []; for (let c = e; c >= 0; c = this.from[c]) cells.push({ x: (c % WX) + 0.5 - HX, z: ((c / WX) | 0) + 0.5 - HZ }); cells.reverse(); cells[cells.length - 1] = E;
    const out = []; let a = 0; while (a < cells.length - 1) { let b = Math.min(cells.length - 1, a + 20); while (b > a + 1 && !this.straight(cells[a].x, cells[a].z, cells[b].x, cells[b].z)) b--; out.push(cells[b]); a = b; } return out.length ? out : [E];
  }

  // --- places to hide ------------------------------------------------------------------------------------------------
  nook(c) { c.user = null; this.cover.push(c); (this.nooks[this.solids.q(c.z, HZ, QZ) * QX + this.solids.q(c.x, HX, QX)] ||= []).push(c); return c; }
  findCover() {
    const D = 0.6;
    for (const b of this.solids.list) {
      if (b.h < 0.75 || b.r > 14) continue; const side = (len, f) => { const n = Math.max(1, Math.round(len / 1.6)); for (let i = 0; i < n; i++) f(-len / 2 + (len * (i + 0.5)) / n); };
      const put = (lx, lz, nx, nz) => { const x = b.x + lx * b.c + lz * b.s, z = b.z - lx * b.s + lz * b.c; if (this.walkable(x, z) && terrain.at(x, z) > WATER) this.nook({ x, z, nx: nx * b.c + nz * b.s, nz: -nx * b.s + nz * b.c, low: b.h < 1.5, b }); };
      if (b.r < 0.6) { put(0, b.hd + D, 0, 1); put(0, -b.hd - D, 0, -1); put(b.hw + D, 0, 1, 0); put(-b.hw - D, 0, -1, 0); continue; }
      side(b.hw * 2, (t) => { put(t, b.hd + D, 0, 1); put(t, -b.hd - D, 0, -1); }); side(b.hd * 2, (t) => { put(b.hw + D, t, 1, 0); put(-b.hw - D, t, -1, 0); });
    }
  }
  drop(c) { for (const L of [this.cover, this.nooks[this.solids.q(c.z, HZ, QZ) * QX + this.solids.q(c.x, HX, QX)]]) { const i = L?.lastIndexOf(c) ?? -1; if (i >= 0) L.splice(i, 1); } }
  /** The best place to hide from something at `from`, near `p`. `want(c, d, l)` adds its own taste; lower is better. */
  hide(p, from, r, want = null) {
    let best = null, bs = 1e9; const S = this.solids;
    for (let j = S.q(p.z - r, HZ, QZ); j <= S.q(p.z + r, HZ, QZ); j++) for (let i = S.q(p.x - r, HX, QX); i <= S.q(p.x + r, HX, QX); i++) for (const c of this.nooks[j * QX + i] || []) {
      if (c.user || (c.b && !c.b.on) || (MAP.lake && terrain.at(c.x, c.z) < WATER - 0.6)) continue; const d = Math.hypot(c.x - p.x, c.z - p.z); if (d > r) continue; const fx = from.x - c.x, fz = from.z - c.z, l = Math.hypot(fx, fz) || 1; if (l < 5) continue;
      if (!c.any && (c.nx * fx + c.nz * fz) / l > -0.45) continue; const s = d + (c.any ? -2 : 0) + (want ? want(c, d, l) : 0) + Math.random() * 2; if (s < bs) { bs = s; best = c; }
    }
    return best;
  }
}
export { H };
