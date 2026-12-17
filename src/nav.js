import { clamp } from './math.js';
import { terrain } from './ground.js';

const CELL = 0.5, R = 0.42;       // grid size and body radius

/** Solid obstacles: upright boxes that may be turned about Y. Everything that shoots, walks or looks asks this class. */
export class Solids {
  constructor() { this.list = []; this.smokes = []; }
  add(x, z, w, d, h, yaw = 0, tag = null) { const b = { x, z, hw: w / 2, hd: d / 2, h, c: Math.cos(yaw), s: Math.sin(yaw), tag, r: Math.hypot(w, d) / 2, on: true }; this.list.push(b); return b; }

  /** Nearest box hit along a ray, or null. Directions must be unit length. */
  ray(ox, oy, oz, dx, dy, dz, far, pad = 0) {
    let best = null, bt = far;
    for (const b of this.list) {
      if (!b.on) continue;
      const rx = ox - b.x, rz = oz - b.z, cr = rx * dz - rz * dx, along = -(rx * dx + rz * dz), br = b.r + pad; if (cr * cr > br * br * (dx * dx + dz * dz) || along < -br || along > bt + br) continue;
      const lx = rx * b.c - rz * b.s, lz = rx * b.s + rz * b.c, ux = dx * b.c - dz * b.s, uz = dx * b.s + dz * b.c;
      let t0 = 0, t1 = bt, ax = -1, sg = 0;
      const slab = (o, u, lo, hi, axis) => {
        if (Math.abs(u) < 1e-9) return o >= lo && o <= hi;
        let a = (lo - o) / u, c = (hi - o) / u, s = -1; if (a > c) { const q = a; a = c; c = q; s = 1; }
        if (a > t0) { t0 = a; ax = axis; sg = s; } if (c < t1) t1 = c; return t0 <= t1;
      };
      if (!slab(lx, ux, -b.hw - pad, b.hw + pad, 0) || !slab(lz, uz, -b.hd - pad, b.hd + pad, 2) || !slab(oy, dy, 0, b.h, 1)) continue;
      if (ax < 0) { t0 = 0; ax = 1; sg = 1; }
      if (t0 < bt) { bt = t0; best = { b, ax, sg }; }
    }
    if (!best) return null;
    const { b, ax, sg } = best, nx = ax === 0 ? sg : 0, nz = ax === 2 ? sg : 0;
    return { distance: bt, box: b, nx: nx * b.c + nz * b.s, ny: ax === 1 ? sg : 0, nz: -nx * b.s + nz * b.c };
  }

  /** True when nothing solid (or, optionally, no smoke) stands between two points. */
  clear(a, b, smoke = false) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = Math.hypot(dx, dy, dz); if (l < 1e-4) return true;
    if (this.ray(a.x, a.y, a.z, dx / l, dy / l, dz / l, l) || !terrain.clear(a, dx / l, dy / l, dz / l, l)) return false;
    if (smoke) for (const s of this.smokes) {                       // a thin edge can be seen through, the middle cannot
      const t = clamp(((s.x - a.x) * dx + (s.y - a.y) * dy + (s.z - a.z) * dz) / (l * l), 0, 1), px = a.x + dx * t - s.x, py = a.y + dy * t - s.y, pz = a.z + dz * t - s.z;
      if (px * px + py * py + pz * pz < s.r * s.r * 0.6) return false;
    }
    return true;
  }

  /** Pushes a circle out of every box it overlaps. */
  collide(p, r, y = 0) {
    for (let pass = 0; pass < 2; pass++) for (const b of this.list) {
      if (!b.on || y > b.h) continue;
      const rx = p.x - b.x, rz = p.z - b.z; if (rx * rx + rz * rz > (b.r + r) ** 2) continue;
      const lx = rx * b.c - rz * b.s, lz = rx * b.s + rz * b.c, cx = clamp(lx, -b.hw, b.hw), cz = clamp(lz, -b.hd, b.hd);
      let ex = lx - cx, ez = lz - cz, d = Math.hypot(ex, ez), nx = lx, nz = lz;
      if (d >= r) continue;
      if (d > 1e-5) { nx = cx + (ex / d) * r; nz = cz + (ez / d) * r; }
      else { const px = b.hw - Math.abs(lx), pz = b.hd - Math.abs(lz); if (px < pz) nx = Math.sign(lx || 1) * (b.hw + r); else nz = Math.sign(lz || 1) * (b.hd + r); }
      p.x = b.x + nx * b.c + nz * b.s; p.z = b.z - nx * b.s + nz * b.c;
    }
  }
}

/** Walkable grid with A*, plus the list of places worth hiding. */
export class Nav {
  constructor(solids, half, open) {
    this.open = open; this.solids = solids; this.half = half; this.n = Math.round((half * 2) / CELL); const N = this.n * this.n;
    this.block = new Uint8Array(N); this.near = new Uint8Array(N); this.danger = new Float32Array(N); this.seen = new Float32Array(N);
    this.g = new Float32Array(N); this.from = new Int32Array(N); this.mark = new Uint32Array(N); this.done = new Uint32Array(N); this.run = 0; this.heap = []; this.hf = new Float32Array(N);
    this.bake(); this.findCover();
  }
  idx(x, z) { const i = Math.floor((x + this.half) / CELL), j = Math.floor((z + this.half) / CELL); return i < 0 || j < 0 || i >= this.n || j >= this.n ? -1 : j * this.n + i; }
  px(i) { return ((i % this.n) + 0.5) * CELL - this.half; }
  pz(i) { return (Math.floor(i / this.n) + 0.5) * CELL - this.half; }
  walkable(x, z) { const i = this.idx(x, z); return i >= 0 && !this.block[i]; }

  /** Works out where a body fits; with an `area` { x0, x1, z0, z1 } only there. */
  bake(area = null) {
    const p = { x: 0, z: 0 };
    for (let i = 0; i < this.block.length; i++) {
      p.x = this.px(i); p.z = this.pz(i); const x = p.x, z = p.z; if (area && (x < area.x0 || x > area.x1 || z < area.z0 || z > area.z1)) continue; let b = this.open(x, z) ? 0 : 1, nr = 0;
      for (const s of this.solids.list) {
        if (!s.on) continue;
        const rx = x - s.x, rz = z - s.z, lx = Math.abs(rx * s.c - rz * s.s) - s.hw, lz = Math.abs(rx * s.s + rz * s.c) - s.hd, d = Math.hypot(Math.max(0, lx), Math.max(0, lz));
        if (d < R) { b = 1; break; } if (d < R + 0.35) nr = 1;
      }
      this.block[i] = b; this.near[i] = nr;
    }
  }

  nearest(x, z) {
    const c = this.idx(x, z); if (c >= 0 && !this.block[c]) return c;
    const ci = Math.floor((x + this.half) / CELL), cj = Math.floor((z + this.half) / CELL);
    for (let r = 1; r < 12; r++) { let best = -1, bd = 1e9; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue; const a = ci + i, b = cj + j; if (a < 0 || b < 0 || a >= this.n || b >= this.n) continue; const k = b * this.n + a; if (!this.block[k] && i * i + j * j < bd) { bd = i * i + j * j; best = k; } } if (best >= 0) return best; }
    return -1;
  }

  /** Marks which cells a threat can see, so routes can be planned out of its sight. */
  expose(eye) {
    const a = { x: eye.x, y: 1.5, z: eye.z }, b = { x: 0, y: 1.2, z: 0 };
    // A sixteenth of the cells per call keeps this cheap enough to run every frame.
    this.phase = ((this.phase || 0) + 5) % 16;
    for (let i = this.phase; i < this.block.length; i += 16) { if (this.block[i]) { this.seen[i] = 0; continue; } b.x = this.px(i); b.z = this.pz(i); const d = Math.hypot(b.x - a.x, b.z - a.z); this.seen[i] = d < 30 && this.solids.clear(a, b, true) ? 1 : 0; }
  }

  push(i, f) { const h = this.heap; this.hf[i] = f; h.push(i); let c = h.length - 1; while (c > 0) { const p = (c - 1) >> 1; if (this.hf[h[p]] <= this.hf[h[c]]) break; [h[p], h[c]] = [h[c], h[p]]; c = p; } }
  pop() { const h = this.heap, top = h[0], last = h.pop(); if (h.length) { h[0] = last; let p = 0; for (;;) { let c = p * 2 + 1; if (c >= h.length) break; if (c + 1 < h.length && this.hf[h[c + 1]] < this.hf[h[c]]) c++; if (this.hf[h[p]] <= this.hf[h[c]]) break; [h[p], h[c]] = [h[c], h[p]]; p = c; } } return top; }

  /** A* path as [{x, z}], or null. `stealth` prices cells the threat can see; `avoid(x, z)` adds any extra cost. */
  path(ax, az, bx, bz, stealth = 0, avoid = null) {
    const s = this.nearest(ax, az), e = this.nearest(bx, bz); if (s < 0 || e < 0) return null;
    const n = this.n, run = ++this.run, ex = e % n, ey = (e / n) | 0; this.heap.length = 0; this.mark[s] = run; this.g[s] = 0; this.from[s] = -1;
    const H = (i) => { const dx = Math.abs((i % n) - ex), dy = Math.abs(((i / n) | 0) - ey); return Math.max(dx, dy) + 0.414 * Math.min(dx, dy); };
    this.push(s, H(s)); let ok = false;
    while (this.heap.length) {
      const c = this.pop(); if (this.done[c] === run) continue; this.done[c] = run; if (c === e) { ok = true; break; }
      const ci = c % n, cj = (c / n) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue; const i = ci + di, j = cj + dj; if (i < 0 || j < 0 || i >= n || j >= n) continue;
        const k = j * n + i; if (this.block[k] || this.done[k] === run) continue;
        if (di && dj && (this.block[cj * n + i] || this.block[j * n + ci])) continue;
        const step = di && dj ? 1.414 : 1, g = this.g[c] + step * (1 + this.near[k] * 0.5 + stealth * this.seen[k] + (avoid ? avoid(this.px(k), this.pz(k)) : 0));
        if (this.mark[k] !== run || g < this.g[k]) { this.mark[k] = run; this.g[k] = g; this.from[k] = c; this.push(k, g + H(k)); }
      }
    }
    if (!ok) return null;
    const cells = []; for (let c = e; c >= 0; c = this.from[c]) cells.push(c); cells.reverse();
    // String-pull: keep a corner only when the straight walk past it is blocked or would leave the hidden route.
    const out = []; let a = 0;
    while (a < cells.length - 1) { let b = Math.min(cells.length - 1, a + 24); while (b > a + 1 && !this.straight(cells[a], cells[b], stealth > 0)) b--; out.push({ x: this.px(cells[b]), z: this.pz(cells[b]) }); a = b; }
    if (!out.length) out.push({ x: this.px(e), z: this.pz(e) });
    if (this.walkable(bx, bz)) { out[out.length - 1].x = bx; out[out.length - 1].z = bz; }
    out.cost = this.g[e] * CELL; return out;
  }
  straight(a, b, hidden) {
    const x0 = this.px(a), z0 = this.pz(a), x1 = this.px(b), z1 = this.pz(b), l = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(l / 0.2);
    for (let i = 1; i < n; i++) { const k = this.idx(x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n); if (k < 0 || this.block[k] || (hidden && this.seen[k] && !this.seen[a] && !this.seen[b])) return false; }
    return true;
  }

  /** Samples the edge of every obstacle for standable spots. Low ones protect a crouching body, high ones a standing one. */
  findCover(area = null) {
    const D = 0.56, inside = (x, z, e = 0) => !area || (x > area.x0 - e && x < area.x1 + e && z > area.z0 - e && z < area.z1 + e), old = area ? this.cover.filter((c) => inside(c.x, c.z)) : []; this.cover = area ? this.cover.filter((c) => !inside(c.x, c.z)) : [];
    for (const b of this.solids.list) {
      if (!b.on || b.h < 0.8 || b.tag === 'barrel' || !inside(b.x, b.z, b.r)) continue;
      const side = (len, f) => { const n = Math.max(1, Math.round(len / 0.8)); for (let i = 0; i < n; i++) f(-len / 2 + (len * (i + 0.5)) / n); };
      const put = (lx, lz, nx, nz) => {
        const x = b.x + lx * b.c + lz * b.s, z = b.z - lx * b.s + lz * b.c;
        if (!inside(x, z) || Math.abs(x) > 22.6 || Math.abs(z) > 22.6 || !this.walkable(x, z)) return;
        if (this.cover.some((c) => (c.x - x) ** 2 + (c.z - z) ** 2 < 0.3)) return;
        const same = old.find((c) => (c.x - x) ** 2 + (c.z - z) ** 2 < 0.04) || { user: null, seenAt: -99 }; this.cover.push(Object.assign(same, { x, z, nx: nx * b.c + nz * b.s, nz: -nx * b.s + nz * b.c, low: b.h < 1.45, h: b.h }));
      };
      side(b.hw * 2, (t) => { put(t, b.hd + D, 0, 1); put(t, -b.hd - D, 0, -1); }); side(b.hd * 2, (t) => { put(b.hw + D, t, 1, 0); put(-b.hw - D, t, -1, 0); });
    }
    for (const c of terrain.pits) {                                           // a crater covers you from every side, as long as you stay down
      if (c.deep < 0.6 || !inside(c.x, c.z) || !this.walkable(c.x, c.z)) continue; this.cover = this.cover.filter((o) => o.user || Math.hypot(o.x - c.x, o.z - c.z) > 0.7);
      this.cover.push(Object.assign(old.find((o) => o.pit === c) || { user: null, seenAt: -99 }, { x: c.x, z: c.z, nx: 0, nz: 0, low: true, h: c.deep, y: -c.deep, pit: c }));
    }
  }
}
