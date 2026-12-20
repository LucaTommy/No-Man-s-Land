import * as THREE from 'three';
import { U, HEAD, share, worldPos } from '../look.js';
import { hash } from './land.js';

// The modern city's buildings: skyscrapers, offices, flats, malls, car parks and sheds, all made here from a few numbers. The shapes
// are plain (a ring of points pulled up, narrowed, turned, stacked); windows, rooms behind them, shop fronts and screens are painted by
// one shader, so a tower of 130 m costs no more than a cottage. A building between you and the camera is cut off above its ground
// floor, as on an architect's model, and you look down on its floor plan: the streets stay in sight however high the city is.

export const FLOOR = 3.6, GROUND = 5.4;                              // metres: an upper floor, and the tall ground floor with the shops
/** What the shader paints on a face. Walls count along in panes of 1.5 m, flat faces in metres. */
const K = { plain: 0, glass: 1, ribbon: 2, flats: 3, fins: 4, shop: 5, screen: 6, light: 7, roof: 8, pad: 9, garden: 10, louvre: 11, solar: 12, sheet: 13, deck: 14, rail: 15, pool: 16 };
const PANE = 1.5, TAU = Math.PI * 2;

// --- outlines: [x, z] round a middle ------------------------------------------------------------------------------------------------
const rect = (w, d) => [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
const chamfer = (w, d, c) => [[-w / 2 + c, -d / 2], [w / 2 - c, -d / 2], [w / 2, -d / 2 + c], [w / 2, d / 2 - c], [w / 2 - c, d / 2], [-w / 2 + c, d / 2], [-w / 2, d / 2 - c], [-w / 2, -d / 2 + c]];
const rounded = (w, d, r, n = 5) => [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]].flatMap(([a, b, q]) => [...Array(n + 1)].map((_, i) => { const t = ((q + i / n) * Math.PI) / 2; return [a * (w / 2 - r) + Math.cos(t) * r, b * (d / 2 - r) + Math.sin(t) * r]; }));
const oval = (w, d, n = 28) => [...Array(n)].map((_, i) => [(Math.cos((i / n) * TAU) * w) / 2, (Math.sin((i / n) * TAU) * d) / 2]);
const wedge = (w, d) => { const r = Math.min(w, d) * 0.16, t = Math.atan2(w / 2 - r, d - 2 * r), H = Math.PI / 2; return [[w / 2 - r, -d / 2 + r, -H, t], [0, d / 2 - r, t, Math.PI - t], [-w / 2 + r, -d / 2 + r, Math.PI - t, 3 * H]].flatMap(([x, z, a, b]) => [...Array(7)].map((_, k) => { const q = a + ((b - a) * k) / 6; return [x + Math.cos(q) * r, z + Math.sin(q) * r]; })); };
const size = (p, k, kz = k) => p.map(([x, z]) => [x * k, z * kz]), turn = (p, a) => { const c = Math.cos(a), s = Math.sin(a); return p.map(([x, z]) => [x * c - z * s, x * s + z * c]); }, shift = (p, x, z) => p.map(([a, b]) => [a + x, b + z]);

// --- one building -----------------------------------------------------------------------------------------------------------------------
class Part { constructor() { this.p = []; this.n = []; this.c = []; this.w = []; this.f = []; this.i = []; } }
class Shell {
  constructor(seed, cut = 1e9) { this.seed = seed; this.cut = cut; this.hurt = 0; this.part = [new Part(), new Part()]; }
  /** A four-sided face, seen from outside: a b at the foot, c d above b and a. Corners are [x, y, z]. */
  face(a, b, c, d, kind, col, uv) {
    const lo = Math.min(a[1], b[1]), hi = Math.max(c[1], d[1]), cut = this.cut;
    if (lo < cut - 0.01 && hi > cut + 0.01) { const mid = (p, q, u, v) => { const t = (cut - p[1]) / (q[1] - p[1] || 1); return [[p[0] + (q[0] - p[0]) * t, cut, p[2] + (q[2] - p[2]) * t], [u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t]]; }, [l, ul] = mid(a, d, uv[0], uv[3]), [r, ur] = mid(b, c, uv[1], uv[2]); this.push(0, [a, b, r, l], kind, col, [uv[0], uv[1], ur, ul]); this.push(1, [l, r, c, d], kind, col, [ul, ur, uv[2], uv[3]]); return; }
    this.push((lo + hi) / 2 > cut ? 1 : 0, [a, b, c, d], kind, col, uv);
  }
  push(k, P, kind, col, uv) {
    const o = this.part[k], s = o.p.length / 3, [a, b, c, d] = P, e = [(b[0] + c[0] - a[0] - d[0]), (b[1] + c[1] - a[1] - d[1]), (b[2] + c[2] - a[2] - d[2])], f = [(d[0] + c[0] - a[0] - b[0]), (d[1] + c[1] - a[1] - b[1]), (d[2] + c[2] - a[2] - b[2])], n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...n) || 1, off = k ? this.cut : 0;
    P.forEach((q, i) => { o.p.push(q[0], q[1] - off, q[2]); o.n.push(n[0] / l, n[1] / l, n[2] / l); o.c.push(col[0], col[1], col[2]); o.w.push(uv[i][0], uv[i][1], kind + 0.03 + this.hurt * 0.9, this.seed); o.f.push(q[1]); }); o.i.push(s, s + 1, s + 2, s, s + 2, s + 3);
  }
  /** Flat and level, facing up (or down). */
  flat(P, y, kind, col, down = false) {
    const k = y > this.cut ? 1 : 0, o = this.part[k], s = o.p.length / 3, off = k ? this.cut : 0; let A = 0; P.forEach(([x, z], i) => { const [X, Z] = P[(i + 1) % P.length]; A += x * Z - X * z; }); const flip = A > 0 !== down;
    for (const [x, z] of P) { o.p.push(x, (typeof y === 'function' ? y(x, z) : y) - off, z); o.n.push(0, down ? -1 : 1, 0); o.c.push(...col); o.w.push(x, z, kind + 0.03 + this.hurt * 0.9, this.seed); o.f.push(y); } for (let i = 1; i < P.length - 1; i++) flip ? o.i.push(s, s + i + 1, s + i) : o.i.push(s, s + i, s + i + 1);
  }
  /** An outline pulled up from y0 to y1, where it may have another size. `cap`: what lies on top. Closed below, so a cut shows its floor. */
  rise(P, y0, y1, kind, col, { to = P, cap = K.roof, capCol = [0.42, 0.42, 0.42], base = true } = {}) {
    const n = P.length, cx = P.reduce((m, p) => m + p[0], 0) / n, cz = P.reduce((m, p) => m + p[1], 0) / n; let u = 0;
    for (let i = 0; i < n; i++) {
      let j = (i + 1) % n, a = i, b = j; const [ax, az] = P[a], [bx, bz] = P[b]; if ((bz - az) * (ax - cx) - (bx - ax) * (az - cz) > 0) { a = j; b = i; }      // always left to right, seen from outside
      const l = Math.hypot(bx - ax, bz - az); if (l < 0.02) continue; const m = Math.max(1, Math.round(l / PANE)); this.face([P[a][0], y0, P[a][1]], [P[b][0], y0, P[b][1]], [to[b][0], y1, to[b][1]], [to[a][0], y1, to[a][1]], kind, col, [[u, y0], [u + m, y0], [u + m, y1], [u, y1]]); u += m;
    }
    if (cap !== null) this.flat(to, y1, cap, capCol); if (base) this.flat(P, y0 + (y0 ? 0.03 : 0.7), K.plain, [0.2, 0.2, 0.2], true); return this;
  }
  box(x, z, w, d, y0, y1, kind, col, o) { return this.rise(shift(rect(w, d), x, z), y0, y1, kind, col, o); }
  /** The low wall round a roof. */
  rim(P, y, h = 1.1, col = [0.6, 0.6, 0.6], t = 0.35, kind = K.plain) {
    const r = Math.max(...P.map(([x, z]) => Math.hypot(x, z))), Q = size(P, 1 - (t * 1.3) / r), n = P.length; this.rise(P, y, y + h, kind, col, { cap: null, base: false });
    let A = 0; P.forEach(([x, z], i) => { const [X, Z] = P[(i + 1) % n]; A += x * Z - X * z; }); for (let k = 0; k < n; k++) { const j = (k + 1) % n, [a, b] = A > 0 ? [j, k] : [k, j], up = (p) => [p[0], y + h, p[1]], dn = (p) => [p[0], y, p[1]]; this.push(y > this.cut ? 1 : 0, [up(P[b]), up(P[a]), up(Q[a]), up(Q[b])], K.plain, col, [[0, 0], [1, 0], [1, 1], [0, 1]]); this.push(y > this.cut ? 1 : 0, [dn(Q[a]), dn(Q[b]), up(Q[b]), up(Q[a])], K.plain, col, [[0, 0], [1, 0], [1, 1], [0, 1]]); }
  }
}

// --- the designs -------------------------------------------------------------------------------------------------------------------------
/** Glass, and the metal or stone round it. */
const GLASS = [[0.2, 0.42, 0.62], [0.16, 0.5, 0.56], [0.3, 0.42, 0.5], [0.1, 0.18, 0.28], [0.55, 0.42, 0.28], [0.36, 0.52, 0.6], [0.14, 0.34, 0.58], [0.28, 0.5, 0.46]];
const STONE = [[0.62, 0.61, 0.58], [0.52, 0.52, 0.52], [0.68, 0.67, 0.64], [0.5, 0.51, 0.53], [0.72, 0.66, 0.58], [0.3, 0.31, 0.33], [0.66, 0.5, 0.42]];
const NEON = [[0.2, 0.75, 1], [1, 0.25, 0.55], [1, 0.62, 0.15], [0.35, 1, 0.65], [0.65, 0.4, 1], [0.95, 0.95, 1]];
const WHITE = [0.66, 0.66, 0.64], DARK = [0.16, 0.17, 0.18], GREY = [0.5, 0.5, 0.5], up = (n) => GROUND + n * FLOOR;

function tools(R) { const r = (a, b) => a + R() * (b - a); return { r, of: (a) => a[Math.floor(R() * a.length)], n: (a, b) => Math.floor(r(a, b + 0.999)) }; }
/** The lower floors: shops on the street, a canopy with a line of light, a storey or two above, a garden or gravel on top. */
function podium(S, T, w, d, floors, { col, kind = K.ribbon, neon = null, garden = false } = {}) {
  const P = rect(w, d), y = up(floors); S.rise(P, 0, GROUND, K.shop, col, { cap: null }); S.rise(rect(w + 1.1, d + 1.1), GROUND - 0.3, GROUND, neon ? K.light : K.plain, neon || col, { cap: K.plain, capCol: col });
  if (floors) S.rise(P, GROUND, y, kind, kind === K.glass ? T.of(GLASS) : col, { cap: null }); S.flat(P, y, garden ? K.garden : K.roof, garden ? [0.3, 0.4, 0.2] : [0.46, 0.46, 0.45]); S.rim(P, y, 1.1, col); return y;
}
/** What stands on a roof: plant rooms, cooling units, panels, a landing pad, a mast with a red light. */
function plant(S, T, w, d, y, o = {}) {
  if (o.pad) { const e = Math.min(w, d) * 0.8, P = oval(e, e, 20); S.rise(P, y, y + 1.1, K.plain, GREY, { cap: K.pad, capCol: [e, 1, 1], base: false }); return y + 1.1; }
  const a = w * T.r(0.3, 0.5), b = d * T.r(0.3, 0.5), h = T.r(2.6, 4.2), x = T.r(-0.15, 0.15) * w, z = T.r(-0.15, 0.15) * d; S.box(x, z, a, b, y, y + h, K.louvre, GREY);
  for (let i = 0, n = T.n(2, 5); i < n; i++) { const s = T.r(1.4, 2.6), X = T.r(-0.4, 0.4) * w, Z = T.of([-1, 1]) * T.r(0.32, 0.4) * d; if (Math.abs(X - x) < a / 2 + s && Math.abs(Z - z) < b / 2 + s) continue; S.box(X, Z, s * 1.5, s, y, y + s * 0.8, K.louvre, [0.66, 0.67, 0.68]); }
  if (o.solar) for (let i = -2; i <= 2; i++) { const X = i * w * 0.16; if (Math.abs(X - x) > a / 2 + 1.2) S.box(X, 0, w * 0.1, d * 0.72, y + 0.5, y + 0.65, K.plain, GREY, { cap: K.solar, capCol: [0.05, 0.08, 0.16] }); }
  if (o.mast) { const m = o.mast, Q = rect(0.9, 0.9); S.rise(shift(Q, x, z), y + h, y + h + m, K.plain, WHITE, { to: shift(size(Q, 0.25), x, z), cap: null }); S.box(x, z, 0.5, 0.5, y + h + m, y + h + m + 0.6, K.light, [1, 0.06, 0.03], { cap: K.light, capCol: [1, 0.06, 0.03] }); }
  return y + h;
}
/** Screens on the street side: -z is the side a building turns to its street. */
function screen(S, T, w, z, y0, y1, x = 0) { S.box(x, z - 0.35, w + 0.5, 0.6, y0 - 0.25, y1 + 0.25, K.plain, DARK); const Z = z - 0.68; S.face([x + w / 2, y0, Z], [x - w / 2, y0, Z], [x - w / 2, y1, Z], [x + w / 2, y1, Z], K.screen, [T.r(0, 1), 1, 1], [[0, 0], [1, 0], [1, 1], [0, 1]]); }

/** name: [least and most width, depth, storeys], and how it is built. */
const KINDS = {
  // Skyscrapers.
  slab: [[24, 34], [20, 28], [18, 30], (S, T, w, d, n) => { const y0 = podium(S, T, w, d, 2, { col: T.of(STONE), kind: K.glass, neon: T.of(NEON) }), g = T.of(GLASS), P = T.n(0, 1) ? rect(w - 4, d - 4) : chamfer(w - 3, d - 3, 3), m = Math.floor(n * 0.55); S.rise(P, y0, up(m), K.glass, g); S.rise(size(P, 0.97), up(m), up(m + 1), K.louvre, DARK); S.rise(P, up(m + 1), up(n), K.glass, g); S.rim(P, up(n), 3.4, g, 0.4, K.glass); plant(S, T, w - 5, d - 5, up(n), { mast: T.n(0, 1) * T.r(8, 16) }); }],
  taper: [[26, 34], [26, 34], [22, 34], (S, T, w, d, n) => { const y0 = podium(S, T, w, d, 1, { col: T.of(STONE), garden: true }), g = T.of(GLASS), P = chamfer(w - 4, d - 4, w * 0.2); let k = 1, y = y0; const N = 5; for (let i = 0; i < N; i++) { const y1 = up(Math.round(1 + ((n - 1) * (i + 1)) / N)), k1 = 1 - 0.42 * ((i + 1) / N) ** 1.6; S.rise(size(P, k), y, y1, K.glass, g, { to: size(P, k1), cap: i === N - 1 ? K.roof : null, base: !i }); k = k1; y = y1; } S.rim(size(P, k), y, 2.4, WHITE); plant(S, T, w * k * 0.7, d * k * 0.7, y, { mast: T.r(14, 24) }); }],
  twist: [[26, 32], [26, 32], [22, 32], (S, T, w, d, n) => { const y0 = podium(S, T, w, d, 1, { col: WHITE, neon: T.of(NEON), garden: true }), g = T.of(GLASS), e = Math.min(w, d) * 0.72, P = rounded(e, e, e * 0.18, 3), step = 2, a = T.of([-1, 1]) * T.r(0.045, 0.07); let y = y0, k = 0; for (let f = 1; f < n; f += step) { const y1 = up(Math.min(n, f + step)); S.rise(turn(P, k * a), y, y1, K.glass, g, { to: turn(P, (k + 1) * a), cap: y1 >= up(n) ? K.roof : null, base: !k }); y = y1; k++; } S.rim(turn(P, k * a), y, 2.2, WHITE); plant(S, T, e * 0.6, e * 0.6, y, { pad: T.n(0, 1) }); }],
  round: [[26, 34], [24, 32], [18, 30], (S, T, w, d, n) => { const y0 = podium(S, T, w, d, 1, { col: T.of(STONE), kind: K.glass }), g = T.of(GLASS), P = oval(w - 4, d - 4, 30), m = Math.floor(n * 0.5); S.rise(P, y0, up(m), K.glass, g, { cap: K.garden, capCol: [0.3, 0.4, 0.2] }); S.rise(size(P, 0.88), up(m), up(n), K.glass, g); S.rim(size(P, 0.88), up(n), 2.6, g, 0.4, K.glass); plant(S, T, w * 0.6, d * 0.6, up(n), { pad: T.n(0, 2) > 0 }); }],
  steps: [[28, 36], [26, 32], [20, 34], (S, T, w, d, n) => { const c = T.of(STONE), y0 = podium(S, T, w, d, 2, { col: c, kind: K.fins, neon: [1, 0.72, 0.4] }); let y = y0, k = 0.9; const N = 4; for (let i = 0; i < N; i++) { const y1 = up(Math.round(2 + (n - 2) * [0.4, 0.68, 0.88, 1][i])), P = rect(w * k, d * k); S.rise(P, y, y1, K.fins, c, { cap: i < 2 ? K.garden : K.roof, capCol: i < 2 ? [0.3, 0.4, 0.2] : GREY }); S.rim(P, y1, 1, c); y = y1; k *= 0.8; } plant(S, T, w * k, d * k, y, { mast: T.r(12, 26) }); }],
  stack: [[26, 34], [24, 30], [16, 26], (S, T, w, d, n) => { const g = T.of(GLASS); let y = podium(S, T, w, d, 1, { col: WHITE, garden: true }); const N = T.n(4, 5), e = [w * 0.8, d * 0.8]; for (let i = 0; i < N; i++) { const y1 = up(Math.round(1 + ((n - 1) * (i + 1)) / N)), o = [T.r(-0.08, 0.08) * w, T.r(-0.08, 0.08) * d], P = shift(rect(e[0] * T.r(0.88, 1.06), e[1] * T.r(0.88, 1.06)), ...o); S.rise(P, y, y1 - 0.5, i % 2 ? K.glass : K.fins, i % 2 ? g : WHITE, { cap: null }); S.rise(P.map(([x, z]) => [x + Math.sign(x - o[0]) * 0.35, z + Math.sign(z - o[1]) * 0.35]), y1 - 0.5, y1, K.plain, WHITE, { cap: i < N - 1 ? K.garden : K.roof, capCol: i < N - 1 ? [0.3, 0.4, 0.2] : GREY }); y = y1; } plant(S, T, w * 0.6, d * 0.6, y, { solar: true }); }],
  prow: [[28, 36], [26, 32], [20, 32], (S, T, w, d, n) => { const y0 = podium(S, T, w, d, 1, { col: T.of(STONE), kind: K.glass, neon: T.of(NEON) }), g = T.of(GLASS), P = wedge(w - 3, d - 3); S.rise(P, y0, up(n), K.glass, g); S.rim(P, up(n), 3.2, g, 0.4, K.glass); plant(S, T, w * 0.4, d * 0.4, up(n), { mast: T.r(6, 14) }); }],
  twins: [[38, 46], [22, 28], [18, 28], (S, T, w, d, n) => { const c = T.of(STONE), g = T.of(GLASS), y0 = podium(S, T, w, d, 2, { col: c, kind: K.glass, neon: T.of(NEON), garden: true }), e = w * 0.36, m = Math.floor(n * 0.6); for (const s of [-1, 1]) { const N = s > 0 ? n : n - 3, P = shift(chamfer(e, d - 5, 2.4), s * w * 0.29, 0); S.rise(P, y0, up(N), K.glass, g); S.rise(size(shift(P, -s * w * 0.29, 0), 0.8).map(([x, z]) => [x + s * w * 0.29, z]), up(N), up(N) + 3, K.louvre, GREY); } S.box(0, 0, w * 0.24, 6, up(m), up(m + 1), K.ribbon, WHITE); }],
  flats_tall: [[22, 28], [20, 24], [14, 24], (S, T, w, d, n) => { const c = T.of([WHITE, STONE[0], STONE[4], STONE[3]]), y0 = podium(S, T, w, d, 1, { col: c, garden: true }), W = w - 5, D = d - 6, P = rect(W, D); S.rise(P, y0, up(n), K.flats, c); balconies(S, W, D, 1, n, c); S.rim(P, up(n), 1.2, c); plant(S, T, W, D, up(n), T.n(0, 1) ? { solar: true } : {}); S.box(W * 0.3, 0, 5, 9, up(n) + 0.02, up(n) + 0.5, K.plain, WHITE, { cap: K.pool }); }],
  site: [[26, 32], [24, 30], [12, 22], (S, T, w, d, n) => { const W = w - 3, D = d - 3; S.rise(rect(6, 7), 0, up(n) + 4, K.plain, [0.5, 0.49, 0.47]); for (let f = 0; f <= n; f++) S.rise(rect(W, D), up(f) - 0.4, up(f), K.plain, [0.56, 0.55, 0.52], { cap: K.plain, capCol: [0.5, 0.49, 0.46] }); for (const a of [-1, -0.33, 0.33, 1]) for (const b of [-1, 0, 1]) for (let f = 0; f <= n; f++) if ((a * a > 0.9 || b) && (f < n || R0(f, a, b) > 0.5)) S.box(a * (W / 2 - 1), b * (D / 2 - 1), 0.8, 0.8, f ? up(f - 1) : 0, up(f) - 0.4, K.plain, [0.52, 0.51, 0.49], { cap: null, base: false }); for (let f = 1; f < n - 3; f++) S.rise(rect(W + 0.1, D + 0.1), up(f - 1), up(f) - 0.4, K.glass, GLASS[2], { cap: null, base: false }); }],
  // The lower city: four to nine storeys.
  office: [[18, 30], [16, 22], [4, 9], (S, T, w, d, n) => { const c = T.of(STONE), k = T.of([K.ribbon, K.ribbon, K.fins]), P = rect(w, d); S.rise(P, 0, GROUND, K.shop, c, { cap: null }); S.rise(rect(w + 0.9, d + 0.9), GROUND - 0.3, GROUND, K.plain, c, { cap: K.plain, capCol: c }); S.rise(P, GROUND, up(n), k, c); S.rim(P, up(n), 1.1, c); plant(S, T, w, d, up(n), { solar: T.n(0, 1) }); }],
  cube: [[20, 30], [18, 24], [5, 10], (S, T, w, d, n) => { const g = T.of(GLASS), c = T.of([WHITE, DARK, STONE[3]]), P = T.n(0, 1) ? rounded(w, d, 4, 4) : rect(w, d); S.rise(P, 0, GROUND, K.shop, c, { cap: null }); S.rise(P, GROUND, up(n), K.glass, g); S.rim(P, up(n), 1.4, g, 0.35, K.glass); plant(S, T, w, d, up(n), T.n(0, 2) ? {} : { pad: 1 }); if (T.n(0, 2) === 0) screen(S, T, Math.min(12.4, w - 6), -d / 2, GROUND + 1.6, GROUND + 8.6); }],
  flats: [[20, 30], [15, 19], [5, 9], (S, T, w, d, n) => { const c = T.of([WHITE, STONE[0], STONE[4], STONE[6], STONE[3]]), P = rect(w, d - 2.4); S.rise(P, 0, GROUND, K.shop, c, { cap: null }); S.rise(P, GROUND, up(n), K.flats, c, { cap: T.n(0, 1) ? K.garden : K.roof, capCol: [0.32, 0.4, 0.22] }); balconies(S, w, d - 2.4, 0, n, c); S.rim(P, up(n), 1.1, c); plant(S, T, w, d - 3, up(n), { solar: true }); }],
  terrace: [[24, 32], [20, 26], [5, 9], (S, T, w, d, n) => { const c = T.of([WHITE, STONE[0], STONE[2]]); let y = 0; for (let i = 0; i < 3; i++) { const y1 = up(Math.round((n * (i + 1)) / 3)), D = d * (1 - i * 0.24), P = shift(rect(w * (1 - i * 0.1), D), 0, (d - D) / 2); if (!i) { S.rise(P, 0, GROUND, K.shop, c, { cap: null }); y = GROUND; } S.rise(P, y, y1, i % 2 ? K.glass : K.ribbon, i % 2 ? GLASS[5] : c, { cap: K.garden, capCol: [0.3, 0.42, 0.2] }); y = y1; } }],
  mall: [[30, 40], [22, 30], [2, 3], (S, T, w, d, n) => { const c = T.of([WHITE, DARK, STONE[3]]), P = rect(w, d); S.rise(P, 0, GROUND, K.shop, c, { cap: null }); S.rise(rect(w + 1.6, d + 1.6), GROUND - 0.35, GROUND, K.light, T.of(NEON), { cap: K.plain, capCol: c }); S.rise(P, GROUND, up(n), K.plain, c); S.rim(P, up(n), 1.2, c); S.rise(oval(w * 0.4, d * 0.4, 20), up(n), up(n) + 2.4, K.glass, GLASS[5], { to: oval(w * 0.2, d * 0.2, 20), cap: K.glass, capCol: GLASS[5] }); plant(S, T, w, d, up(n)); const sw = Math.min(14, w * 0.4); for (const s of [-1, 1]) screen(S, T, sw, -d / 2, GROUND + 0.5, GROUND + 0.5 + sw * 0.5, s * w * 0.25); }],
  parking: [[24, 32], [20, 26], [3, 5], (S, T, w, d, n) => { const c = [0.6, 0.59, 0.56], P = rect(w, d); S.rise(P, 0, up(n) - 2.4, K.deck, c, { cap: K.roof, capCol: [0.3, 0.3, 0.31] }); S.rim(P, up(n) - 2.4, 1, c); S.box(w / 2 - 3, d / 2 - 3, 5, 5, up(n) - 2.4, up(n) + 0.6, K.plain, T.of(NEON).map((v) => v * 0.6 + 0.1)); }],
  shed: [[20, 30], [16, 24], [1, 2], (S, T, w, d, n) => { const c = T.of([[0.62, 0.65, 0.68], [0.32, 0.42, 0.5], [0.7, 0.68, 0.62], [0.5, 0.34, 0.28]]), y = 5 + n * 2, P = rect(w, d); S.rise(P, 0, y, K.sheet, c, { cap: K.roof, capCol: [0.52, 0.53, 0.54] }); S.rim(P, y, 0.7, c); for (let i = -1; i <= 1; i++) S.box(i * w * 0.28, 0, 2, d * 0.7, y, y + 0.7, K.plain, GREY, { cap: K.glass, capCol: GLASS[2] }); }],
};
const R0 = (a, b, c) => hash(a * 3.1 + 1, b * 7.7 + c * 5.3, 9);
function balconies(S, w, d, from, n, c) {
  const k = Math.max(2, Math.round(w / 7)), bw = (w / k) * 0.62; for (let f = from; f < n; f++) for (let i = 0; i < k; i++) for (const s of [-1, 1]) { const x = ((i + 0.5) / k - 0.5) * w, y = up(f), z = s * (d / 2 + 0.7); S.box(x, z, bw, 1.4, y - 0.12, y + 0.06, K.plain, c, { cap: K.plain, capCol: [0.5, 0.49, 0.47] }); const e = z + s * 0.68, a = [x - (bw / 2) * -s, y, e], b = [x + (bw / 2) * -s, y, e], q = (p) => [p[0], y + 1, p[2]]; S.face(a, b, q(b), q(a), K.rail, [0.6, 0.75, 0.8], [[0, 0], [1, 0], [1, 1], [0, 1]]); const g = (p) => [p[0], p[1], p[2] - s * 0.06]; S.face(g(b), g(a), g(q(a)), g(q(b)), K.rail, [0.6, 0.75, 0.8], [[0, 0], [1, 0], [1, 1], [0, 1]]); }
}
export const HIGH = ['slab', 'taper', 'twist', 'round', 'steps', 'stack', 'prow', 'twins', 'slab', 'prow'], LOW = ['office', 'cube', 'flats', 'terrace', 'mall', 'parking'];

/** Draws up a building. `want.tall`: 0..1, how high for its kind. `want.slim`: 0..1, how wide. */
export function design(kind, R, want = {}) {
  const T = tools(R), [W, D, N] = KINDS[kind], s = want.slim ?? R(), w = Math.round(W[0] + (W[1] - W[0]) * s), d = Math.round(D[0] + (D[1] - D[0]) * s), n = Math.round(N[0] + (N[1] - N[0]) * (want.tall ?? R())); return { kind, w, d, n, h: kind === 'shed' ? 5 + n * 2 : kind === 'parking' ? up(n) - 2.4 : up(n), seed: Math.floor(R() * 900) + 1, high: HIGH.includes(kind) || kind === 'flats_tall' || kind === 'site' };
}
function raise(B, hurt, cut) { const S = new Shell(B.seed, cut); S.hurt = hurt; let k = B.seed * 7919; const R = () => { k = (k * 16807) % 2147483647; return k / 2147483647; }; R(); KINDS[B.kind][3](S, tools(R), B.w, B.d, B.n); return S.part; }
/** How far a footprint reaches towards the camera. */
const reach = (w, d, yaw) => { const c = Math.cos(yaw), s = Math.sin(yaw), q = Math.SQRT1_2; return (Math.abs(c * q - s * q) * w + Math.abs(s * q + c * q) * d) / 2; };

/** Every building of the city, and the paint they share. */
export class Skyline {
  constructor(map) { this.map = map; this.blocks = new Map(); this.me = { value: new THREE.Vector4(0, 0, 0, 0) }; this.mat = paint(this.me); }
  /** One that stays: merged with its neighbours. */
  stand(B, x, y, z, yaw, hurt = 0) {
    const key = `${Math.round(x / 72)},${Math.round(z / 72)}`, o = this.blocks.get(key) || { p: [], n: [], c: [], w: [], f: [], i: [], m: [] }; this.blocks.set(key, o); const [g] = raise(B, hurt, 1e9), c = Math.cos(yaw), s = Math.sin(yaw), k = o.p.length / 3, e = reach(B.w, B.d, yaw);
    for (let i = 0; i < g.p.length; i += 3) { o.p.push(x + g.p[i] * c + g.p[i + 2] * s, y + g.p[i + 1], z - g.p[i] * s + g.p[i + 2] * c); o.n.push(g.n[i] * c + g.n[i + 2] * s, g.n[i + 1], -g.n[i] * s + g.n[i + 2] * c); o.m.push(x, z, e, yaw); } for (const q of ['c', 'w', 'f']) for (const v of g[q]) o[q].push(v); for (const v of g.i) o.i.push(v + k);
  }
  /** One that can fall: the lower floors and the upper ones apart. */
  halves(B, x, z, yaw, hurt, cut) { const e = reach(B.w, B.d, yaw); return raise(B, hurt, cut).map((g) => { const m = []; for (let i = 0; i < g.p.length; i += 3) m.push(x, z, e, yaw); return solid({ ...g, m }); }); }
  build(scene) { for (const o of this.blocks.values()) { const m = new THREE.Mesh(solid(o), this.mat); m.castShadow = m.receiveShadow = true; scene.add(m); } this.blocks.clear(); }
  /** Where the cut opens: the player, how high they are above the ground, and how much street in front of them stays free. 0: nothing is cut. */
  open(x, up_, z, room) { this.me.value.set(x, up_, z, room); }
}
function solid(o) { const g = new THREE.BufferGeometry(), A = (n, a, k) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), k)); A('position', o.p, 3); A('normal', o.n, 3); A('color', o.c, 3); A('wall', o.w, 4); A('foot', o.f, 1); A('mid', o.m, 4); g.setIndex(o.i); g.computeBoundingSphere(); return g; }

// --- adverts and shop signs ---------------------------------------------------------------------------------------------------------------
const ADS = [['MERIDIAN BANK', 'Your money, above the clouds', '#0b2a4a', '#4fc3ff'], ['NOVA COLA', 'Taste the light', '#c3122f', '#fff'], ['SKYLINE AIR', '42 cities. One hub.', '#e9eef4', '#1463b8'], ['PULSE', 'Music without end', '#ff2d78', '#120416'], ['HALO PHONE', 'See everything', '#101014', '#e8e8f0'], ['VOLTA', 'Electric. Finally fast.', '#0f3d2e', '#7dffb2'], ['PORT LIVE', 'Finals tonight 20:00', '#3a0ca3', '#ffd60a'], ['NORI', 'Sushi all night', '#111', '#ff6b35'], ['ATLAS HOTEL', 'Sleep at 300 metres', '#2b1d0e', '#f2c879'], ['ZEPHYR', 'Run the city', '#00b4d8', '#03045e'], ['MERIDIAN TV', 'Always on', '#f72585', '#fff'], ['ORBIT', 'Next stop: space', '#05060f', '#9db4ff'], ['CAFE SOL', 'Open since sunrise', '#ffb703', '#3d1c00'], ['KITE', 'Games for grown ups', '#2ec4b6', '#011627'], ['AURA', 'The new scent', '#f1e3ff', '#6a2fb5'], ['METRO CARD', 'Tap. Ride. Go.', '#e63946', '#f1faee']];
const SHOPS = ['CAFE SOL', 'NORI SUSHI', 'PHARMACY', 'BOOKS', '24H MARKET', 'ATLAS BANK', 'GYM', 'FLOWERS', 'NOODLE BAR', 'BARBER', 'OPTICS', 'PIZZA', 'ARCADE', 'HOTEL', 'RECORDS', 'BAKERY', 'DENTIST', 'SNEAKERS', 'BISTRO', 'LAUNDRY', 'GALLERY', 'TAPAS', 'MOBILE', 'TEA HOUSE', 'JEWELS', 'BIKES', 'RAMEN', 'TOYS', 'CINEMA', 'WINE BAR', 'TAILOR', 'JUICE'];
function pictures() {
  const c = document.createElement('canvas'); c.width = c.height = 2048; const x = c.getContext('2d'), F = '"Barlow Condensed", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  ADS.forEach(([a, b, bg, fg], i) => { const X = (i % 4) * 512, Y = Math.floor(i / 4) * 256; x.save(); x.beginPath(); x.rect(X, Y, 512, 256); x.clip(); x.fillStyle = bg; x.fillRect(X, Y, 512, 256); x.globalAlpha = 0.22; x.fillStyle = fg; const s = i % 4; if (s === 0) for (let k = 0; k < 9; k++) x.fillRect(X + 20 + k * 56, Y + 256 - (40 + ((k * 37 + i * 13) % 130)), 36, 200); else if (s === 1) { x.beginPath(); x.arc(X + 420, Y + 60, 150, 0, 7); x.fill(); } else if (s === 2) for (let k = -2; k < 8; k++) { x.beginPath(); x.moveTo(X + k * 90, Y + 256); x.lineTo(X + k * 90 + 120, Y); x.lineTo(X + k * 90 + 150, Y); x.lineTo(X + k * 90 + 30, Y + 256); x.fill(); } else for (let k = 1; k < 6; k++) { x.beginPath(); x.arc(X + 90, Y + 210, k * 46, 0, 7); x.lineWidth = 12; x.strokeStyle = fg; x.stroke(); } x.globalAlpha = 1; x.fillStyle = fg; x.font = `600 ${a.length > 10 ? 78 : 104}px ${F}`; x.fillText(a, X + 256, Y + 110, 480); x.font = `500 38px ${F}`; x.fillText(b, X + 256, Y + 190, 470); x.restore(); });
  SHOPS.forEach((s, i) => { const X = (i % 4) * 512, Y = 1024 + Math.floor(i / 4) * 128, h = (i * 47) % 360; x.fillStyle = i % 3 === 0 ? `hsl(${h} 70% 30%)` : i % 3 === 1 ? '#14161a' : '#eceae4'; x.fillRect(X, Y, 512, 128); x.fillStyle = i % 3 === 2 ? `hsl(${h} 80% 32%)` : i % 3 ? `hsl(${h} 95% 66%)` : '#fff'; x.font = `600 92px ${F}`; x.fillText(s, X + 256, Y + 70, 470); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 8; return t;
}

// --- the paint ------------------------------------------------------------------------------------------------------------------------------
function paint(me) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, shadowSide: THREE.BackSide, roughness: 0.8, metalness: 0, envMapIntensity: 0.7 }), ads = { value: null };
  mat.onBeforeCompile = (s) => {
    ads.value ||= pictures(); share(s, { me, adsT: ads, glow: U.glow, zenith: U.zenith, haze: U.haze }); worldPos(s);
    s.vertexShader = s.vertexShader.replace('varying vec3 wPos;', 'varying vec3 wPos; attribute vec4 wall, mid; attribute float foot; uniform vec4 me; varying vec4 vW, vM; varying vec3 vN; varying float vFt, vCut;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vW=wall; vM=mid; vFt=foot; vN=mat3(modelMatrix)*normal;
      { float q=dot(mid.xy-me.xz,vec2(.70711)), k=smoothstep(-.06,.34,q/max(mid.z,1.)); vCut=me.w<=0.||k<=0. ? 1e5 : me.y+4.3+1.19*max(0.,q-mid.z-me.w)+170.*pow(1.-k,2.2); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 wPos, vN; varying vec4 vW, vM; varying float vFt, vCut; ${HEAD} uniform sampler2D adsT; uniform float glow; uniform vec3 zenith, haze; vec3 emit=vec3(0.); float rough=.85, capped=0.;
      float rnd(vec2 c){ vec3 p=fract(vec3(c.xyx)*vec3(.1031,.1030,.0973)+vW.w*.0137); p+=dot(p,p.yzx+33.33); return fract((p.x+p.y)*p.z); }
      float bar(float x,float w){ float a=max(fwidth(x),1e-4), d=.5-abs(fract(x)-.5); return mix(1.-smoothstep(w-a*.5,w+a*.5,d),2.*w,smoothstep(.4,1.,a)); }      // a line every metre of x, w to each side, soft from far
      /** The room behind a window: floor, back wall, side walls, as the eye meets them. */
      vec3 room(vec2 p,vec2 z,vec3 v,float id,float on){
        float tf=p.y/max(-v.y,.02), ts=(v.x>0.?z.x-p.x:p.x)/max(abs(v.x),.02), tb=6./max(v.z,.02), t=min(tf,min(ts,tb)); vec3 h=vec3(p,0.)+v*t, c;
        vec3 wal=mix(vec3(.62,.6,.56),vec3(.5,.56,.62),step(.5,fract(id*7.))); float desk=step(.5,fract(h.x*.42+id*3.))*step(.35,fract(h.z*.36+.2));
        if(t==tf) c=mix(mix(vec3(.2,.21,.24),vec3(.34,.25,.17),step(.6,fract(id*13.))),vec3(.55,.5,.44),desk*.75); else c=wal*(t==tb?.95:.75);
        return c*(.55+.45*exp(-h.z*.2))*mix(.1,1.,on); }
      vec3 sky(vec3 v,vec3 n,vec2 q){ vec3 r=reflect(v,n); float y=abs(r.y), k=texture2D(noiseT,q*.012+r.xz*.18).r; return mix(haze,zenith,smoothstep(.1,.95,y+(k-.5)*.5))*(.62+.85*smoothstep(.35,.8,k)); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { if(vFt>vCut) discard; float kind=floor(vW.z), hurt=(fract(vW.z)-.03)/.9, night=clamp(glow,0.,1.); vec3 col=diffuseColor.rgb, N=normalize(vN), V=normalize(wPos-cameraPosition), T=normalize(vec3(N.z,0.,-N.x)+vec3(1e-5,0.,0.)), tv=vec3(dot(V,T),V.y,-dot(V,N)); vec2 uv=vW.xy; float al=dot(wPos.xz,T.xz);
        float n1=texture2D(noiseT,vec2(al*.05,wPos.y*.03)+wPos.xz*.004).r, n2=texture2D(noiseT,wPos.xz*.21+wPos.y*.17).g, n3=texture2D(noiseT,wPos.xz*.7+wPos.y*.53).b; { float nr=1.-smoothstep(70.,190.,distance(cameraPosition,wPos)); n3=mix(.5,n3,nr); n2=mix(.5,n2,nr); }
        if(!gl_FrontFacing && kind!=15.){                                                            // inside: the floor plan of a building that was cut, or a dark hole
          vec3 p=wPos-V*((vFt-vCut)/V.y); vec2 l=p.xz-vM.xy; float c=cos(vM.w), q=sin(vM.w); l=vec2(l.x*c-l.y*q,l.x*q+l.y*c); capped=1.-step(1e4,vCut);
          vec2 g=l/7.2, id=floor(g), f=fract(g); float h=rnd(id+3.), wl=max(bar(g.x,.018),bar(g.y,.018))*step(.22,rnd(id+floor(f*2.)*3.)), core=step(max(abs(l.x),abs(l.y)),4.2);
          vec3 fl=mix(vec3(.4,.4,.41),mix(vec3(.46,.36,.26),vec3(.3,.34,.38),step(.5,fract(h*5.))),step(.4,h)); vec2 d=fract(l*.42+h)-.5; fl=mix(fl,mix(vec3(.75,.73,.7),vec3(.3,.25,.2),step(.5,fract(h*9.))),step(max(abs(d.x)*1.2,abs(d.y)*2.),.3)*step(.35,h)); fl*=.82+.3*n2; fl=mix(fl,vec3(.82),wl); fl=mix(fl,vec3(.2,.2,.21)*(1.+bar(l.x*.4,.05)),core);
          col=mix(vec3(.03),fl,capped); emit=col*(.12+night*.55)*vec3(1.,.88,.7)*mix(.45,1.,step(.3,h))*capped; rough=.9; }
        else if(vFt>vCut-.22){ col=vec3(.74,.73,.71); rough=.8; }                                        // the edge of the cut: the slab
        else if(kind==1.||kind==2.||kind==3.||kind==4.){
          float fl=(uv.y-1.8)/3.6, fy=fract(fl), px=uv.x; vec2 bay=kind==3.?vec2(2.,1.):vec2(2.,1.), cell=vec2(floor(px/bay.x),floor(fl)); float id=rnd(cell), id1=rnd(vec2(floor(px),floor(fl))+51.), day=step(.72,rnd(cell+9.)), on=max(day*.35,step(1.-mix(.12,.62,night),rnd(cell+21.))*mix(.5,1.,night));
          vec3 frame=kind==1.?vec3(.5,.52,.54):col, tint=kind==1.?col:mix(vec3(.2,.32,.4),vec3(.3,.34,.36),rnd(vec2(1.))); float win;
          if(kind==1.) win=(1.-bar(px,.035))*(1.-bar(fl,.012)); else if(kind==2.) win=smoothstep(.3,.31,fy)*(1.-smoothstep(.9,.91,fy))*(1.-bar(px*.5,.025)); else if(kind==3.){ float x=fract(px*.5); win=smoothstep(.16,.17,x)*(1.-smoothstep(.83,.84,x))*smoothstep(.1,.11,fy)*(1.-smoothstep(.76,.77,fy))*(1.-.7*bar(px,.02)); } else win=(1.-bar(px,.15))*smoothstep(.05,.06,fy);
          float band=kind==1.?1.-smoothstep(.2,.21,fy):0.;                                                  // the opaque strip in front of each floor slab
          vec3 jn=normalize(N+(vec3(id1,rnd(vec2(id1,3.)),id)-.5)*.035); float c=clamp(-dot(V,N),0.,1.), fr=.3+.7*pow(1.-c,2.2); vec3 rf=sky(V,jn,vec2(al,wPos.y)); float city=step(uv.y,14.+46.*rnd(vec2(floor(al/11.),7.))); rf*=mix(1.,.5,city*.8);      // the towers opposite, in the glass
          vec3 lamp=mix(vec3(1.,.8,.55),vec3(.82,.92,1.),step(.55,rnd(cell+33.))), in_=room(vec2(fract(px/bay.x)*bay.x*1.5,max(fy,.02)*3.6),vec2(bay.x*1.5,3.6),tv,id,on)*lamp*(mix(.2,.16,night)+on*mix(.1,1.05,night)); float blind=kind==3.?step(.62,rnd(cell+5.)):step(.84,rnd(cell+5.)); in_=mix(in_,vec3(.5,.48,.44)*(.16+on*night*.5)*(.8+.2*step(.5,fract(uv.y*6.))),blind*smoothstep(.25,.3,fy));
          float gone=step(1.-hurt*.85,rnd(vec2(floor(px),floor(fl))+77.)), soot=hurt*smoothstep(.35,.75,n1+hurt*.25);
          vec3 gl=in_*(1.-fr)*mix(tint*1.7,vec3(.8),night*.55)+rf*fr*mix(vec3(.6),tint*2.1,.72)*(kind==1.?1.:.62); gl=mix(gl,rf*tint*.62+tint*.04,band); gl=mix(gl,vec3(.008),gone); gl*=1.-.85*soot;
          vec3 wallc=frame*(.74+.3*n1+.16*(n3-.5)); if(kind==4.) wallc*=.82+.32*smoothstep(.0,.15,abs(fract(px+.5)-.5)); wallc*=1.-.25*smoothstep(.5,.8,n2)*smoothstep(.3,.0,fy); wallc=mix(wallc,vec3(.03),soot*.9); col=mix(wallc,vec3(.015),win); emit=gl*win; rough=mix(.7,.12+.25*soot,win); }
        else if(kind==5.){                                                                           // the street: shop windows, doors, lit signs
          float cell=floor(uv.x/6.), x=fract(uv.x/6.), y=uv.y, h=rnd(vec2(cell,2.)), shut=step(.82,h); vec3 lamp=mix(vec3(1.,.82,.58),vec3(.9,.95,1.),step(.5,fract(h*7.)));
          float post=1.-smoothstep(.02,.026,min(x,1.-x)), win=step(.35,y)*step(y,3.7)*(1.-post)*(1.-bar(uv.x*.5,.02)), sign=step(4.02,y)*step(y,4.98)*step(.14,x)*step(x,.86); float door=step(abs(x-.5),.11)*step(y,2.9);
          vec3 in_=room(vec2(x*9.,max(y,.02)),vec2(9.,4.),tv,h,1.)*lamp*(.34+night*1.15); in_*=.75+.5*step(.5,fract(uv.x*.7))*step(y,1.6); float c=clamp(-dot(V,N),0.,1.), fr=.16+.6*pow(1.-c,3.); vec3 gl=in_*(1.-fr)+sky(V,N,vec2(al,y))*fr*.55; gl=mix(gl,vec3(.22,.23,.24)*(.6+.4*step(.5,fract(y*4.)))*.5,shut); gl=mix(gl,vec3(.01),hurt*step(1.-hurt,rnd(vec2(floor(uv.x),4.))));
          vec3 wallc=col*(.72+.3*n1+.15*(n3-.5))*(1.-.3*smoothstep(.8,.0,y)); wallc=mix(wallc,vec3(.05),door*(1.-win)); col=mix(wallc,vec3(.02),win); emit=gl*win; rough=mix(.75,.1,win);
          if(sign>.5){ float id=floor(rnd(vec2(cell,8.))*32.); vec2 q=vec2((x-.14)/.72,1.-(y-4.02)/.96); vec3 a=texture2D(adsT,vec2((mod(id,4.)+clamp(q.x,.01,.99))/4.,.5+(floor(id/4.)+clamp(q.y,.02,.98))/16.)).rgb; a*=1.-hurt; col=a*.4; emit=a*(.22+night*1.9); rough=.4; } }
        else if(kind==6.){ float t=time*.13+col.r*16., id=floor(t), f=fract(t), id2=floor(fract(sin(id*12.9898+col.r*78.)*43758.5)*16.), id1=floor(fract(sin((id-1.)*12.9898+col.r*78.)*43758.5)*16.), w=smoothstep(0.,.07,f); vec2 q=vec2(uv.x,1.-uv.y), a=q+vec2(1.-w,0.); float k=step(1.,a.x); float i=mix(id1,id2,step(1.-w,q.x)); vec2 z=vec2(q.x<1.-w?q.x+w:q.x-(1.-w),q.y); z=clamp(z,.006,.994);
          vec3 p=texture2D(adsT,vec2((mod(i,4.)+z.x)/4.,(floor(i/4.)+z.y)/8.)).rgb; p*=.85+.15*sin(time*3.+q.y*9.); float dead=step(1.-hurt,rnd(floor(uv*vec2(8.,4.)))); p*=1.-dead; vec2 px=fract(uv*vec2(160.,80.))-.5; p*=mix(1.,.72+.5*smoothstep(.5,.2,length(px)),smoothstep(.8,.3,fwidth(uv.x)*160.)); col=p*.1; emit=p*(.75+night*1.2); rough=.3; }
        else if(kind==7.){ float b=col.r>.95&&col.g<.1?step(.5,fract(time*.6)):1.; emit=col*(.22+night*3.4)*b; col*=.7; rough=.4; }
        else if(kind==9.){ vec2 q=uv; float r=length(q), R=diffuseColor.r*.5, w=.18; col=vec3(.2,.21,.22)*(.8+.4*n2); float a=1.-smoothstep(w,w+.06,abs(r-R*.82)), H=step(abs(abs(q.x)-1.5),.3)*step(abs(q.y),2.2)+step(abs(q.y),.3)*step(abs(q.x),1.5); col=mix(col,vec3(.85),clamp(a+H,0.,1.)*(.75+.3*n3)); float ring=1.-smoothstep(.1,.16,length(vec2(abs(r-R*.94),fract(atan(q.y,q.x)*1.91)*R*.5-.3))); emit=vec3(.2,1.,.4)*ring*night*2.; rough=.85; }
        else if(kind==8.){ col*=(.66+.5*n1+.25*(n3-.5)); col*=1.-.16*max(bar(uv.x/4.,.008),bar(uv.y/6.,.006)); col=mix(col,vec3(.12),smoothstep(.62,.8,n2)*.3); rough=.92; }
        else if(kind==10.){ float g=smoothstep(.42,.5,texture2D(noiseT,uv*.045+vW.w*.1).r), p=max(bar(uv.x/7.,.1),bar(uv.y/8.,.09)); col=mix(mix(vec3(.11,.19,.06),vec3(.2,.28,.09),n2),vec3(.05,.11,.035)*(1.+n3),g)*(.7+.7*n3); col=mix(col,vec3(.5,.45,.38)*(.8+.3*n2),p); rough=.95; }
        else if(kind==11.){ float y=uv.y*3.; col*=(.55+.5*smoothstep(.1,.5,abs(fract(y)-.5)))*(.8+.35*n1); rough=.6; }
        else if(kind==12.){ col=mix(vec3(.02,.035,.085),vec3(.5,.52,.55),max(bar(uv.x,.02),bar(uv.y*.6,.02))); emit=mix(haze,zenith,.6)*.12; rough=.15; }
        else if(kind==13.){ float r=abs(fract(uv.x*3.)-.5); col*=(.7+.45*r)*(.75+.4*n1); float d=step(.3,fract(uv.x/5.))*step(fract(uv.x/5.),.8)*step(uv.y,4.); col=mix(col,vec3(.42,.43,.44)*(.7+.4*step(.5,fract(uv.y*2.))),d); rough=.55; }
        else if(kind==14.){ float y=uv.y/3., fy=fract(y), open=step(.38,fy)*step(fy,.92)*(1.-bar(uv.x/5.,.05)); col*=.75+.35*n1; col=mix(col,vec3(.03),open); emit=open*room(vec2(fract(uv.x/5.)*7.5,fy*3.),vec2(7.5,3.),tv,rnd(vec2(floor(uv.x/5.),floor(y))),1.)*vec3(.8,.95,1.)*(.06+night*.5); }
        else if(kind==15.){ col=mix(col*.3,vec3(.6),step(.92,uv.y)); emit=mix(haze,zenith,.4)*.22; rough=.15; }
        else if(kind==16.){ float w=texture2D(noiseT,uv*.2+time*.02).r+texture2D(noiseT,uv*.17-time*.017).g; col=mix(vec3(.03,.32,.42),vec3(.2,.68,.74),smoothstep(.8,1.3,w)); emit=vec3(.05,.5,.6)*night*.8; rough=.08; }
        else { col*=(.72+.34*n1+.22*(n3-.5)); float run=smoothstep(.5,.85,texture2D(noiseT,vec2(al*.4,wPos.y*.02)).g)*(1.-step(.6,abs(N.y))); col*=1.-.22*run; col=mix(col,vec3(.03),hurt*smoothstep(.4,.8,n2)*.8); }
        if(gl_FrontFacing) col*=1.-.32*smoothstep(.9,.0,vFt)*(1.-step(.6,abs(N.y))); col*=1.-.3*wet*step(.6,N.y); rough=mix(rough,min(rough,.3),wet*step(.6,N.y)); diffuseColor.rgb=col; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=rough;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif(!gl_FrontFacing) normal=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=emit;');
  };
  mat.customProgramCacheKey = () => 'skyline'; return mat;
}
