import { clamp, clamp01, lerp, smooth } from '../math.js';
import { PITCH } from '../player.js';
import { HX, HZ, WATER, hash, noise } from './land.js';
import { MAP } from './maps/index.js';
import { rock } from './canyon.js';
import { plan } from './carrier.js';

// The battle map as a staff officer would have it: one sheet of paper, inked from the real ground. Hills, woods, fields, roads, every
// house and every trench stand where they really are. It lies the way you look at the world, so up on the paper is up on the screen.

const S = Math.SQRT1_2, Q = Math.sin(PITCH), EDGE = 26, INK = '#3a2d22';
const path = (x, pts) => { x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); };
/** Lines where a grid of numbers crosses `level`: [x0, z0, x1, z1] each, the higher side on the left. */
export function crossings(G, w, h, step, x0, z0, level) {
  const out = [], p = (a, b) => (level - a) / (b - a); for (let j = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++) {
    const k = j * w + i, a = G[k], b = G[k + 1], c = G[k + w + 1], d = G[k + w], n = (a > level ? 1 : 0) | (b > level ? 2 : 0) | (c > level ? 4 : 0) | (d > level ? 8 : 0); if (n === 0 || n === 15) continue;
    const t = [i + p(a, b), j], r = [i + 1, j + p(b, c)], u = [i + p(d, c), j + 1], l = [i, j + p(a, d)], add = (A, B) => out.push([x0 + A[0] * step, z0 + A[1] * step, x0 + B[0] * step, z0 + B[1] * step]);
    if (n === 1) add(t, l); else if (n === 14) add(l, t); else if (n === 2) add(r, t); else if (n === 13) add(t, r); else if (n === 4) add(u, r); else if (n === 11) add(r, u); else if (n === 8) add(l, u); else if (n === 7) add(u, l); else if (n === 3) add(r, l); else if (n === 12) add(l, r); else if (n === 6) add(u, t); else if (n === 9) add(t, u); else if (n === 5) { add(t, l); add(u, r); } else { add(r, t); add(l, u); }
  }
  return out;
}

/** Draws the sheet once. `s`: pixels per metre. */
export function atlas(map, s = 2, flat = false) {
  // `flat`: seen straight from above, without the things that stand on it. The model on the table wears that one.
  const A0 = flat ? 1 : S, B0 = flat ? 0 : -S, C0 = flat ? 0 : S * Q, D0 = flat ? 1 : S * Q;
  const w = flat ? (HX + EDGE) * 2 * s : Math.ceil(((HX + HZ) * 2 * S + EDGE * 2.6) * s), h = flat ? (HZ + EDGE) * 2 * s : Math.ceil(((HX + HZ) * 2 * S * Q + EDGE * 2.6) * s), c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), L = map.land, R = (i, j = 0) => hash(i, j, 5);
  const world = () => x.setTransform(A0 * s, C0 * s, B0 * s, D0 * s, w / 2, h / 2); c.scale = s; c.world = (X, k = 1, ox = 0, oy = 0) => X.transform(S * s * k, S * Q * s * k, -S * s * k, S * Q * s * k, ox, oy);
  /** World to sheet and back. */
  c.at = (p) => [w / 2 + (p.x - p.z) * S * s, h / 2 + (p.x + p.z) * S * Q * s]; c.back = (a, b) => { const u = (a - w / 2) / (S * s), v = (b - h / 2) / (S * Q * s); return { x: (u + v) / 2, z: (v - u) / 2 }; };
  world();
  // The sheet with its white edge and its shadow on the table.
  x.save(); x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 16 * s; x.shadowOffsetY = 6 * s; x.fillStyle = '#e9dec0'; x.fillRect(-HX - EDGE, -HZ - EDGE, (HX + EDGE) * 2, (HZ + EDGE) * 2); x.restore();

  // Colour of the ground, one dot a metre: height, light from the upper left, fields, mud, woods.
  const W = HX * 2, H = HZ * 2, t = document.createElement('canvas'); t.width = W; t.height = H; const X = t.getContext('2d'), im = X.createImageData(W, H), D = im.data, hh = new Float32Array(W * H); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) hh[j * W + i] = L.base(i + 0.5 - HX, j + 0.5 - HZ);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i, q = k * 4, px = i - HX, pz = j - HZ, y = hh[k], dx = hh[j * W + Math.min(W - 1, i + 2)] - hh[j * W + Math.max(0, i - 2)], dz = hh[Math.min(H - 1, j + 2) * W + i] - hh[Math.max(0, j - 2) * W + i], lit = clamp((dx * 0.35 + dz) * 0.3, -0.24, 0.2), u = clamp01(y / 13), soft = (noise(px / 26, pz / 26, 41) * 0.5 + noise(px / 7, pz / 7, 42) * 0.25) * 5, grain = (R(i, j) - 0.5) * 7;
    let r = lerp(192, 232, u), g = lerp(194, 214, u), b = lerp(142, 168, u); const a = map.splat[q + 2], mud = map.splat[q + 3] / 255, wood = a ? 0 : map.grove(px, pz) * (1 - mud); if (a === 255) { r = 226; g = 190; b = 106; } else if (a === 253) { r = 178; g = 180; b = 102; } else if (a === 252) { r = 222; g = 186; b = 74; } else if (a === 251) { r = 168; g = 184; b = 122; } else if (a) { r = 201; g = 170; b = 126; } r = lerp(r, 148, wood * 0.75); g = lerp(g, 164, wood * 0.75); b = lerp(b, 108, wood * 0.75); r = lerp(r, 186, mud * 0.75); g = lerp(g, 162, mud * 0.75); b = lerp(b, 124, mud * 0.75);
    if (MAP.snow) { r = lerp(218, 240, u); g = lerp(226, 244, u); b = lerp(234, 248, u); if (a) { r = 214; g = 214; b = 212; } r = lerp(r, 176, wood * 0.7); g = lerp(g, 194, wood * 0.7); b = lerp(b, 196, wood * 0.7); r = lerp(r, 190, mud * 0.6); g = lerp(g, 188, mud * 0.6); b = lerp(b, 188, mud * 0.6); }
    if (MAP.peak) { const s = Math.hypot(dx, dz) / 4, rock = clamp01((s - 0.42) / 0.3), bare = clamp01((y - 24) / 14), white = clamp01((y - MAP.peak.snow + 3) / 6); r = lerp(r, 206, bare); g = lerp(g, 200, bare); b = lerp(b, 184, bare); r = lerp(r, 246, white); g = lerp(g, 246, white); b = lerp(b, 244, white); if (y > 7) { r = lerp(r, 138, rock); g = lerp(g, 128, rock); b = lerp(b, 116, rock); } }
    if (MAP.desert) { const tar = map.splat[q + 1] / 255; r = lerp(229, 243, u); g = lerp(203, 218, u); b = lerp(152, 172, u); if (a > 170) { r = 208; g = 198; b = 180; } else if (a > 60) { r = 224; g = 196; b = 150; } r = lerp(r, 122, tar * 0.8); g = lerp(g, 114, tar * 0.8); b = lerp(b, 106, tar * 0.8); r = lerp(r, 104, mud * 0.6); g = lerp(g, 84, mud * 0.6); b = lerp(b, 66, mud * 0.6); }
    if (MAP.desert?.canyon) { const up = clamp01(rock(px, pz) / 16); r = lerp(r, 226, 0.5); g = lerp(g, 160, 0.5); b = lerp(b, 108, 0.5); r = lerp(r, 172, up); g = lerp(g, 98, up); b = lerp(b, 62, up); }
    if (MAP.naval && y > WATER && y < WATER + 2.2) { const k = clamp01((WATER + 2.2 - y) / 1.4); const S = MAP.snow ? [150, 160, 170] : MAP.desert ? [244, 228, 184] : [226, 214, 176]; r = lerp(r, S[0], k); g = lerp(g, S[1], k); b = lerp(b, S[2], k); }      // pale sand along the shore
    if (y < WATER + 0.1) { const d = clamp01((WATER - y) / 3.6), e = clamp01((WATER + 0.1 - y) / 0.5); r = lerp(r, lerp(150, 92, d), e); g = lerp(g, lerp(184, 136, d), e); b = lerp(b, lerp(178, 150, d), e); if (MAP.desert) { r = lerp(r, lerp(128, 52, d), e); g = lerp(g, lerp(190, 124, d), e); b = lerp(b, lerp(178, 142, d), e); } if (MAP.snow) { r = lerp(r, lerp(128, 58, d), e); g = lerp(g, lerp(164, 96, d), e); b = lerp(b, lerp(182, 122, d), e); } }      // the sea, darker where deep
    const m = 1 - (y < WATER ? lit * 0.2 : lit); D[q] = r * m + soft + grain; D[q + 1] = g * m + soft + grain; D[q + 2] = b * m + soft * 0.6 + grain; D[q + 3] = 255;
  }
  X.putImageData(im, 0, 0); x.imageSmoothingQuality = 'high'; x.drawImage(t, -HX, -HZ); x.save(); x.beginPath(); x.rect(-HX, -HZ, W, H); x.clip();

  // Furrows and ears: thin strokes along every field, and a hedge round it.
  for (const f of map.fields) { x.save(); x.transform(f.c, -f.s, f.s, f.c, f.x, f.z); x.strokeStyle = f.wheat ? 'rgba(150,104,32,.5)' : 'rgba(112,78,48,.55)'; x.lineWidth = 0.55; x.beginPath(); for (let v = -f.d + 1.5; v < f.d; v += f.wheat ? 3.2 : 2.6) { x.moveTo(-f.w, v); x.lineTo(f.w, v); } if (f.wheat) x.setLineDash([2.2, 1.6]); x.stroke(); x.setLineDash([]); x.strokeStyle = 'rgba(78,84,44,.85)'; x.lineWidth = 1.1; x.strokeRect(-f.w, -f.d, f.w * 2, f.d * 2); x.restore(); }
  x.lineCap = 'round'; x.lineJoin = 'round'; for (const l of map.hedges) { path(x, l); x.strokeStyle = 'rgba(70,76,42,.75)'; x.lineWidth = 2.6; x.stroke(); x.strokeStyle = MAP.snow ? '#6f8076' : '#7d8c54'; x.lineWidth = 1.5; x.stroke(); } x.lineCap = 'butt'; x.lineJoin = 'miter';
  // Height lines every 2 m, every fifth one stronger.
  const st = 4, gw = W / st + 1, gh = H / st + 1, G = new Float32Array(gw * gh); for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) G[j * gw + i] = L.base(i * st - HX, j * st - HZ); for (const v of [WATER - 2.4, WATER - 0.9]) { x.beginPath(); for (const [a, b, e, d] of crossings(G, gw, gh, st, -HX, -HZ, v)) { x.moveTo(a, b); x.lineTo(e, d); } x.strokeStyle = 'rgba(60,96,110,.35)'; x.lineWidth = 0.7; x.stroke(); }
  { x.beginPath(); for (const [a, b, e, d] of crossings(G, gw, gh, st, -HX, -HZ, WATER)) { x.moveTo(a, b); x.lineTo(e, d); } x.strokeStyle = 'rgba(52,70,72,.8)'; x.lineWidth = 1.2; x.stroke(); }      // the shore, inked
  for (let v = 2; v < 22; v += 2) { x.beginPath(); for (const [a, b, e, d] of crossings(G, gw, gh, st, -HX, -HZ, v + 0.01)) { x.moveTo(a, b); x.lineTo(e, d); } x.strokeStyle = v % 10 ? 'rgba(128,84,44,.36)' : 'rgba(128,84,44,.72)'; x.lineWidth = v % 10 ? 0.7 : 1.1; x.stroke(); }
  // The river, with darker banks and a few lines of current.
  const C = map.course, side = (k) => C.map(([a, b, r, nx, nz]) => [a + nx * r * k, b + nz * r * k]); path(x, [...side(1), ...side(-1).reverse()]); x.closePath(); x.fillStyle = '#86a7ab'; x.fill(); x.strokeStyle = '#4c6a70'; x.lineWidth = 1.5; x.stroke(); x.lineWidth = 0.7; x.strokeStyle = 'rgba(236,240,226,.6)'; for (const [k, d] of [[-0.45, 9], [0.1, 14], [0.5, 7]]) { path(x, side(k)); x.setLineDash([d, d * 1.5]); x.stroke(); } x.setLineDash([]);
  // Craters and trenches.
  x.strokeStyle = 'rgba(70,48,32,.75)'; x.fillStyle = 'rgba(92,66,44,.42)'; x.lineWidth = 0.6; for (const p of map.holes) { x.beginPath(); x.arc(p.x, p.z, p.r * 1.15, 0, 7); x.fill(); x.stroke(); }
  for (const l of map.lines) { path(x, l); x.strokeStyle = 'rgba(240,228,198,.8)'; x.lineWidth = 4.6; x.stroke(); x.strokeStyle = INK; x.lineWidth = 1.8; x.stroke(); x.lineWidth = 0.9; x.beginPath(); for (let i = 2; i < l.length - 1; i += 3) { const [a, b] = l[i], [e, d] = l[i + 1], n = Math.hypot(e - a, d - b) || 1; x.moveTo(a, b); x.lineTo(a + (-(d - b) / n) * 3.4, b + ((e - a) / n) * 3.4); } x.stroke(); }
  // Roads: dark edges first, so crossings stay open.
  x.lineJoin = x.lineCap = 'round'; const roads = [...map.roads].sort((a, b) => a.w - b.w); for (const r of roads) { path(x, r.c); x.strokeStyle = '#6b543c'; x.lineWidth = r.w * 2 + 2.6; x.stroke(); } for (const r of roads) { path(x, r.c); x.strokeStyle = MAP.city && r.paved ? '#e9e6db' : MAP.snow ? '#c9bda8' : r.w > 2.3 || r.paved ? '#f6ecd0' : '#e6d5ac'; x.lineWidth = r.w * 2 + 0.4; x.stroke(); }
  for (const b of map.bridges) { x.save(); x.transform(Math.cos(b.yaw), -Math.sin(b.yaw), Math.sin(b.yaw), Math.cos(b.yaw), b.x, b.z); x.strokeStyle = INK; x.lineWidth = 1.7; for (const e of [-1, 1]) { x.beginPath(); x.moveTo(-b.l - 3.5, e * (b.w + 2.6)); x.lineTo(-b.l, e * (b.w + 0.9)); x.lineTo(b.l, e * (b.w + 0.9)); x.lineTo(b.l + 3.5, e * (b.w + 2.6)); x.stroke(); } x.restore(); }
  if (MAP.carrier) { const K = plan(); for (const { a, b, w } of K.ways) { path(x, [a, b]); x.strokeStyle = INK; x.lineWidth = w + 1.6; x.lineCap = 'butt'; x.stroke(); x.strokeStyle = '#e6d5ac'; x.lineWidth = w - 0.6; x.stroke(); } path(x, K.hull); x.closePath(); x.fillStyle = '#7f8a8b'; x.fill(); x.strokeStyle = INK; x.lineWidth = 1.8; x.stroke(); x.fillStyle = '#4a5356'; for (const r of K.tower) x.fillRect(...r); x.fillStyle = 'rgba(230,186,92,.4)'; x.strokeStyle = '#e6ba5c'; x.lineWidth = 1.4; for (const r of K.lifts) { x.fillRect(...r); x.strokeRect(...r); } x.setLineDash([5, 5]); x.strokeStyle = 'rgba(240,236,220,.75)'; x.lineWidth = 0.9; path(x, [[-22, 140], [-16, -40]]); x.stroke(); path(x, [[-5, -84], [-5, -172]]); x.stroke(); path(x, [[3.4, -84], [3.4, -172]]); x.stroke(); x.setLineDash([]); }
  x.restore();

  const foot = (b, g = 0) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => { const p = u * (b.hw + g), q = v * (b.hd + g); return c.at({ x: b.x + p * b.c + q * b.s, z: b.z - p * b.s + q * b.c }); });
  // Trees and houses stand up from the paper, so they are drawn upright, the far ones first.
  if (!flat) {
  x.setTransform(1, 0, 0, 1, 0, 0); const trees = map.solids.list.filter((b) => b.tag === 'tree').sort((a, b) => a.x + a.z - b.x - b.z); for (const b of trees) { const [a, d] = c.at(b), r = (2.1 + R(b.x, b.z) * 1.1) * s; x.fillStyle = 'rgba(58,52,30,.34)'; x.beginPath(); x.ellipse(a + r * 0.45, d + r * 0.35, r, r * 0.75, 0, 0, 7); x.fill(); x.fillStyle = MAP.snow ? (R(b.z, b.x) > 0.5 ? '#55706a' : '#456059') : R(b.z, b.x) > 0.5 ? '#75874f' : '#667a49'; x.beginPath(); x.arc(a, d - r * 0.2, r, 0, 7); x.fill(); x.fillStyle = MAP.snow ? 'rgba(248,252,255,.85)' : 'rgba(206,210,142,.4)'; x.beginPath(); x.arc(a - r * 0.3, d - r * 0.5, r * 0.45, 0, 7); x.fill(); }
  const homes = [...map.houses].sort((a, b) => a.x + a.z - b.x - b.z); for (const b of homes) { path(x, foot(b, 0.5).map(([a, d]) => [a + 1.6 * s, d + 1.3 * s])); x.closePath(); x.fillStyle = 'rgba(48,34,24,.38)'; x.fill(); }
  for (const b of homes) { const p = foot(b, 0.3); path(x, p); x.closePath(); const big = b.hw * b.hd > 70; x.fillStyle = MAP.city ? (b.h > 46 ? '#44708f' : '#8a979e') : big ? '#7a3b2c' : '#8f4c38'; x.fill(); if (MAP.city) { x.strokeStyle = '#26323a'; x.lineWidth = 0.65 * s; x.stroke(); path(x, foot(b, -1.4)); x.closePath(); x.fillStyle = 'rgba(255,255,255,.28)'; x.fill(); continue; } x.save(); x.clip(); const m = (i, j) => [(p[i][0] + p[j][0]) / 2, (p[i][1] + p[j][1]) / 2], ridge = b.hw > b.hd ? [m(0, 3), m(1, 2)] : [m(0, 1), m(3, 2)], far = b.hw > b.hd ? [p[0], p[1]] : [p[3], p[0]]; path(x, [...ridge, far[1], far[0]]); x.closePath(); x.fillStyle = 'rgba(255,214,170,.2)'; x.fill(); x.restore(); path(x, p); x.closePath(); x.strokeStyle = '#33221a'; x.lineWidth = 0.65 * s; x.stroke(); }

  }
  if (!flat) for (const b of map.ruins) { path(x, foot(b)); x.closePath(); x.fillStyle = 'rgba(120,96,78,.35)'; x.fill(); x.setLineDash([3 * s, 1.6 * s]); x.strokeStyle = '#4a352a'; x.lineWidth = 0.9 * s; x.stroke(); x.setLineDash([]); }
  if (flat) { c.tops = []; }
  // The frame, a light grid of 160 m, and the folds of a sheet that lived in a pocket.
  world(); x.strokeStyle = 'rgba(58,45,34,.2)'; x.lineWidth = 0.6; x.beginPath(); for (let i = -HX + 160; i < HX; i += 160) { x.moveTo(i, -HZ); x.lineTo(i, HZ); } for (let j = -HZ + 160; j < HZ; j += 160) { x.moveTo(-HX, j); x.lineTo(HX, j); } x.stroke(); x.strokeStyle = INK; x.lineWidth = 1.6; x.strokeRect(-HX, -HZ, W, H); x.lineWidth = 0.6; x.strokeRect(-HX - 5, -HZ - 5, W + 10, H + 10);
  for (const [a, b, e, d] of [[-HX / 3, 0, 0, 1], [HX / 3, 0, 0, 1], [0, 0, 1, 0]]) { const g = d ? x.createLinearGradient(a - 14, 0, a + 14, 0) : x.createLinearGradient(0, b - 14, 0, b + 14); g.addColorStop(0, 'rgba(70,50,30,0)'); g.addColorStop(0.46, 'rgba(70,50,30,.16)'); g.addColorStop(0.5, 'rgba(255,248,225,.4)'); g.addColorStop(0.56, 'rgba(70,50,30,.05)'); g.addColorStop(1, 'rgba(70,50,30,0)'); x.fillStyle = g; if (d) x.fillRect(a - 14, -HZ - EDGE, 28, H + EDGE * 2); else x.fillRect(-HX - EDGE, b - 14, W + EDGE * 2, 28); }
  x.setTransform(1, 0, 0, 1, 0, 0);
  // The tops of the hills.
  c.tops = []; for (let j = 4; j < gh - 4; j += 1) for (let i = 4; i < gw - 4; i += 1) { const v = G[j * gw + i]; if (v < 7.5) continue; let top = true; for (let a = -14; a <= 14 && top; a += 2) for (let b = -14; b <= 14; b += 2) { const o = G[clamp(j + a, 0, gh - 1) * gw + clamp(i + b, 0, gw - 1)]; if (o > v) { top = false; break; } } if (top && !c.tops.some((o) => Math.hypot(o.x - i * st + HX, o.z - j * st + HZ) < 90)) c.tops.push({ x: i * st - HX, z: j * st - HZ, h: Math.round(v) }); }
  return c;
}

/** Who holds what: a soft colour over the sheet and the line where the armies meet. Made again when a flag changes hands. */
export class Front {
  constructor() { this.key = ''; this.st = 16; this.w = (HX * 2) / 16 + 1; this.h = (HZ * 2) / 16 + 1; this.G = new Float32Array(this.w * this.h); this.c = document.createElement('canvas'); this.c.width = this.w * 2; this.c.height = this.h * 2; this.lines = []; }
  update(match, team, bases) {
    const key = match.flags.map((f) => f.owner).join() + team; if (key === this.key) return; this.key = key; const { w, h, st, G } = this, P = [...match.flags.filter((f) => f.owner >= 0).map((f) => [f.x, f.z, f.owner === team]), ...bases.map((b, i) => [b.x, b.z, i === team])];
    const val = (x, z) => { let a = 9e9, b = 9e9; for (const [px, pz, o] of P) { const d = Math.hypot(px - x, pz - z); if (o) a = Math.min(a, d); else b = Math.min(b, d); } return clamp(b - a + 26 * noise(x / 90, z / 90, 51), -900, 900); };
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) G[j * w + i] = val(i * st - HX, j * st - HZ); this.lines = crossings(G, w, h, st, -HX, -HZ, 0);
    const X = this.c.getContext('2d'), W = this.c.width, H = this.c.height, im = X.createImageData(W, H); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const v = val((i + 0.5) * (st / 2) - HX, (j + 0.5) * (st / 2) - HZ), q = (j * W + i) * 4, d = Math.abs(v), a = 0.1 + 0.3 * smooth(1 - d / 150); im.data.set(v > 0 ? [38, 104, 160] : [184, 44, 24], q); im.data[q + 3] = a * 255; } X.putImageData(im, 0, 0);
  }
}
