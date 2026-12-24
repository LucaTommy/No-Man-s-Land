import * as THREE from 'three';
import { V, clamp, clamp01, lerp, smooth } from '../math.js';
import { terrain } from '../ground.js';
import { MAP } from './maps/index.js';
import { U, HEAD, share, worldPos } from '../look.js';
import { SWELL_GLSL, calm } from './waves.js';
import { FLOES, GROUND } from './winter.js';
import { SAND, SHALLOW } from './desert.js';
import { CANYON, SLICE, cut, rock } from './canyon.js';

// The ground of the war map: hills, a river, trenches and craters. Heights are kept every half metre. A block
// of ground that nothing ever dug into is drawn with one point every two metres; blocks with a trench or a crater get them all.
// Because the in-between heights lie exactly on the coarse ones, no gap can open between the two.

export const HX = MAP.size[0] / 2, HZ = MAP.size[1] / 2, LOW = -0.62, HIGH = MAP.lake?.high ?? LOW;              // half the size of the map, height of the river; a lake that can be let in and out goes from LOW to HIGH
/** How high the water stands right now. Everybody who imports it sees it change. */
export let WATER = LOW;
export const setWater = (y) => { WATER = y; U.tide.value = y; };
const DEEP = 1.5, C = 0.5, NX = (HX * 2) / C + 1, NZ = (HZ * 2) / C + 1, G = 4, MX = (NX - 1) / G + 1, MZ = (NZ - 1) / G + 1, BLOCK = 32, T = BLOCK / C, BX = (HX * 2) / BLOCK, BZ = (HZ * 2) / BLOCK;
export const GRID = { MX, MZ, STEP: G * C, NX, NZ, C };
export const hash = (a, b, c = 0) => { const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return s - Math.floor(s); };
/** The same numbers every time, so the map never changes. */
export const seeded = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** Smooth hills, -1..1. */
export function noise(x, z, seed = 0) { const i = Math.floor(x), j = Math.floor(z), f = smooth(x - i), g = smooth(z - j); return (lerp(lerp(hash(i, j, seed), hash(i + 1, j, seed), f), lerp(hash(i, j + 1, seed), hash(i + 1, j + 1, seed), f), g) - 0.5) * 2; }

/** Where people can stand above the water: a ship's deck (heights every half metre) or a plank walk (a box, sloping from one end to the
 *  other). Gathered once; `x0..z1` holds them all, so the ground away from them costs one comparison. */
export function floors(list) { const F = { list, x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9 }; for (const f of list) { const r = f.grid ? Math.hypot(f.nx, f.nz) * f.step * 0.5 + 1 : Math.hypot(f.hw, f.hd); F.x0 = Math.min(F.x0, f.x - r); F.x1 = Math.max(F.x1, f.x + r); F.z0 = Math.min(F.z0, f.z - r); F.z1 = Math.max(F.z1, f.z + r); } return F; }
function floorAt(F, x, z, top = Infinity) {
  let best = -99; for (const f of F.list) { const dx = x - f.x, dz = z - f.z, u = dx * f.c - dz * f.s, v = dx * f.s + dz * f.c;
    if (f.grid) { const i = Math.round((u * f.flip + f.nx * f.step * 0.5) / f.step), j = Math.round((v * f.flip + f.nz * f.step * 0.5) / f.step); if (i < 0 || j < 0 || i >= f.nx || j >= f.nz) continue; const t = f.grid[j * f.nx + i]; if (t > best && (t + f.y <= top || (f.bar && top < 99))) best = t + f.y; }
    else if (Math.abs(u) <= f.hw && Math.abs(v) <= f.hd) { const y = f.y0 + (f.y1 - f.y0) * (u / f.hw + 1) * 0.5; if (y <= top) best = Math.max(best, y); } }
  return best;
}

export class Land {
  constructor() {
    this.h = new Float32Array(NX * NZ); this.h0 = null; this.dirt = new Uint8Array(NX * NZ); this.soot = new Uint8Array(NX * NZ); this.cut = new Uint8Array(NX * NZ);
    this.fine = new Uint8Array(BX * BZ); this.pits = []; this.blocks = new Map(); this.dirty = new Set();
  }

  /** Fills the map from heights every two metres. */
  raise(M) {
    for (let j = 0; j < NZ; j++) { const v = j / G, J = Math.min(MZ - 2, v | 0), g = v - J; for (let i = 0; i < NX; i++) { const u = i / G, I = Math.min(MX - 2, u | 0), f = u - I, k = J * MX + I; this.h[j * NX + i] = (M[k] * (1 - f) + M[k + 1] * f) * (1 - g) + (M[k + MX] * (1 - f) + M[k + MX + 1] * f) * g; } }
  }
  /** From here on this is what "untouched" means. */
  settle() { this.h0 = this.h.slice(); this.dirt0 = this.dirt.slice(); this.soot0 = this.soot.slice(); this.fine0 = this.fine.slice(); this.pits0 = this.pits.slice(); this.dirty.clear(); }

  grid(a, x, z) { const u = clamp((x + HX) / C, 0, NX - 1.001), v = clamp((z + HZ) / C, 0, NZ - 1.001), i = u | 0, j = v | 0, f = u - i, g = v - j, k = j * NX + i; return (a[k] * (1 - f) + a[k + 1] * f) * (1 - g) + (a[k + NX] * (1 - f) + a[k + NX + 1] * f) * g; }
  at(x, z) { const h = this.grid(this.h, x, z), F = this.floors; if (!F || x < F.x0 || x > F.x1 || z < F.z0 || z > F.z1) return h; const f = floorAt(F, x, z); return f > h ? f : h; }
  /** A wooden bridge that was built during the battle, or none: something to walk and drive on, with the river still under it. */
  plank(b) { this.still ??= this.floors?.list || []; const L = b ? [...this.still, { x: b.x, z: b.z, hw: b.l + 2, hd: b.w, c: Math.cos(b.yaw), s: Math.sin(b.yaw), y0: b.y, y1: b.y }] : this.still; this.floors = L.length ? floors(L) : null; }
  /** The ground itself, under any deck or pier. */
  ground(x, z) { return this.grid(this.h, x, z); }
  /** What a keel meets: the ground, piers and decks low on the water, but not a bridge high enough to sail under. */
  keel(x, z) { const h = this.grid(this.h, x, z), F = this.floors; if (!F || x < F.x0 || x > F.x1 || z < F.z0 || z > F.z1) return h; const f = floorAt(F, x, z, WATER + 7); return f > h ? f : h; }
  base(x, z) { return this.grid(this.h0 || this.h, x, z); }
  normal(x, z, out = V()) { const e = 0.3; return out.set(this.at(x - e, z) - this.at(x + e, z), 2 * e, this.at(x, z - e) - this.at(x, z + e)).normalize(); }
  /** Distance along a ray (unit length) to the ground, or -1. Takes long steps high up and short ones close to it. */
  ray(ox, oy, oz, dx, dy, dz, far) {
    let t = 0, last = 0, h = oy - this.at(ox, oz); if (h < 0) return h > -0.06 && dy > 0 ? -1 : 0;
    while (t < far) {
      last = t; t = Math.min(far, t + Math.max(0.22, h * 0.62)); h = oy + dy * t - this.at(ox + dx * t, oz + dz * t);
      if (h < 0) { let lo = last, hi = t; for (let k = 0; k < 7; k++) { const m = (lo + hi) / 2; if (oy + dy * m < this.at(ox + dx * m, oz + dz * m)) hi = m; else lo = m; } return lo; }
    }
    return -1;
  }
  clear(a, dx, dy, dz, l) { return this.ray(a.x, a.y, a.z, dx, dy, dz, l - 0.06) < 0; }

  each(x, z, r, fn) {
    const lo = (v, H) => Math.max(0, Math.floor((v - r + H) / C)), hi = (v, H, N) => Math.min(N - 1, Math.ceil((v + r + H) / C)), i0 = lo(x, HX), i1 = hi(x, HX, NX), j0 = lo(z, HZ), j1 = hi(z, HZ, NZ);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const px = i * C - HX, pz = j * C - HZ, d = Math.hypot(px - x, pz - z); if (d <= r) fn(j * NX + i, px, pz, d); }
    for (let j = Math.floor(Math.max(0, j0 - 1) / T); j <= Math.min(BZ - 1, Math.floor((j1 + 1) / T)); j++) for (let i = Math.floor(Math.max(0, i0 - 1) / T); i <= Math.min(BX - 1, Math.floor((i1 + 1) / T)); i++) { const k = j * BX + i; this.fine[k] = 1; this.dirty.add(k); }
  }
  /** Blows a bowl into the ground, deeper where there already is one. Nothing solid that stands on it loses its footing. */
  dig(x, z, r, depth, solids) {
    if (depth < 0) { this.each(x, z, r, (k, px, pz, d) => { const top = Math.max(this.h[k], this.h0[k] + 1.5 * (0.85 + 0.3 * hash(px, pz))), q = 1 - (d / r) ** 2; this.h[k] = Math.min(top, this.h[k] - depth * q * q); }); return null; }      // the other way round: snow heaped on top
    const L = r * 1.75, near = solids?.near(x, z, L + 0.6).filter((b) => !b.soft) || [], turn = hash(x, z) * 6.28, touched = [], h = this.h; let low = 0;
    const firm = (px, pz) => { let d = 9; for (const b of near) { const rx = px - b.x, rz = pz - b.z; d = Math.min(d, Math.hypot(Math.max(0, Math.abs(rx * b.c - rz * b.s) - b.hw), Math.max(0, Math.abs(rx * b.s + rz * b.c) - b.hd)) - 0.1); } return smooth(d / 0.8); };
    this.each(x, z, L, (k, px, pz, d) => {
      const a = Math.atan2(pz - z, px - x) + turn, R = r * (1 + 0.1 * Math.sin(a * 3) + 0.06 * Math.sin(a * 7 + 1)), q = d / R, m = q > 1.75 ? 0 : firm(px, pz); if (m <= 0) return; const lump = hash(px, pz) - 0.5, was = this.h0 ? h[k] - this.h0[k] : 0;
      const bowl = q < 1 ? (1 - q * q) ** 1.15 : 0, rim = Math.exp(-(((q - 1.14) / 0.26) ** 2)) * Math.min(0.3, depth * 0.34); let to = was + m * (-(depth * bowl * (1 + lump * 0.16)) * (was < 0 ? Math.max(0, 1 + was / DEEP) : 1) + rim * (1 + lump * 0.7) * clamp01(1 + was * 3)); to = clamp(to, -Math.max(DEEP, depth), 0.34);
      h[k] += to - was; low = Math.min(low, to); this.dirt[k] = Math.max(this.dirt[k], 255 * m * smooth((1.5 - q) / 0.42) * clamp01(depth * 4)); touched.push(k);
    });
    const at = (k) => h[k] ?? 0, next = touched.map((k) => { const s = Math.max(Math.abs(at(k - 1) - at(k + 1)), Math.abs(at(k - NX) - at(k + NX))) / (2 * C); return lerp(h[k], (at(k - 1) + at(k + 1) + at(k - NX) + at(k + NX)) / 4, s > 1.1 ? 0.6 : 0.12); }); touched.forEach((k, i) => { h[k] = next[i]; });
    this.burn(x, z, r * 2, 1); if (low > -0.06) return null;
    const old = this.pits.find((c) => Math.hypot(c.x - x, c.z - z) < r * 0.5), c = old ? { ...old } : { x, z, r: 0, bowl: 0, deep: 0 }; if (old) this.pits.splice(this.pits.indexOf(old), 1);
    c.r = Math.max(c.r, r * 1.75); c.bowl = Math.max(c.bowl, r); c.deep = Math.max(c.deep, -low); this.pits.push(c); return c;
  }
  burn(x, z, r, k = 1) { this.each(x, z, r, (i, px, pz, d) => { const a = Math.atan2(pz - z, px - x), q = d / (r * (0.72 + 0.28 * Math.sin(a * 9 + x * 5) * Math.sin(a * 4 + z * 3))); if (q < 1) this.soot[i] = Math.max(this.soot[i], 255 * k * (1 - q) ** 0.8); }); }
  /** Whole again, for a new round. */
  reset() {
    if (!this.h0) return false; this.h.set(this.h0); this.dirt.set(this.dirt0); this.soot.set(this.soot0); this.pits.length = 0; this.pits.push(...this.pits0);
    for (const [k, b] of [...this.blocks]) if (b.fine && !this.fine0[k]) this.drop(k); else if (b.touched) this.dirty.add(k); this.fine.set(this.fine0); return true;
  }

  // --- drawing -------------------------------------------------------------------------------------------------------
  /** `splat`: what covers the ground (R road, G paving, B field, A mud); `shade`: how close something stands. One pixel a metre. */
  start(scene, splat, shade) {
    this.scene = scene; U.wallT.value = shade;
    const index = (n) => { const ix = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; if ((i + j) & 1) ix.push(a, c, b, b, c, d); else ix.push(a, c, d, a, d, b); } return new THREE.BufferAttribute(new Uint16Array(ix), 1); };
    this.index = [index(T / G), index(T)]; this.mat = new THREE.MeshStandardMaterial({ roughness: 0.95, envMapIntensity: 0.5 }); warGround(this.mat, splat);
    // Under deep water the sea lets a sixteenth of the bottom through: plain mud does, the full ground is the most expensive thing there is.
    this.deep = MAP.swell ? new THREE.MeshLambertMaterial({ color: new THREE.Color().setRGB(...(MAP.snow ? [0.055, 0.056, 0.06] : MAP.desert ? [0.28, 0.22, 0.135] : [0.16, 0.145, 0.11])) }) : this.mat;
  }
  build(k) {
    const bi = k % BX, bj = (k / BX) | 0, fine = !!this.fine[k], st = fine ? 1 : G, n = T / st + 1, i0 = bi * T, j0 = bj * T; let b = this.blocks.get(k); if (b && b.fine !== fine) { this.drop(k); b = null; }
    if (b) b.touched = true; else {
      const g = new THREE.BufferGeometry(), at = (s) => new THREE.BufferAttribute(new Float32Array(n * n * s), s); g.setAttribute('position', at(3)); g.setAttribute('normal', at(3)); g.setAttribute('dug', at(2)); if (CANYON) g.setAttribute('rise', at(1)); g.setIndex(this.index[fine ? 1 : 0]);
      const m = new THREE.Mesh(g, this.mat); m.receiveShadow = true; m.matrixAutoUpdate = false; this.scene.add(m); this.blocks.set(k, (b = { m, g, fine, touched: fine && !this.fine0?.[k] }));
    }
    const P = b.g.attributes.position, N = b.g.attributes.normal, D = b.g.attributes.dug, h = this.h; let lo = 1e9, hi = -1e9;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const I = i0 + i * st, J = j0 + j * st, q = J * NX + I, o = j * n + i, y = h[q]; lo = Math.min(lo, y); hi = Math.max(hi, y); P.array[o * 3] = I * C - HX; P.array[o * 3 + 1] = y; P.array[o * 3 + 2] = J * C - HZ;
      // Gentle slopes are shaded from far apart points, so both kinds of block look the same; edges of holes from close ones.
      const e = this.cut[q] || this.dirt[q] > 8 ? 1 : G, l = Math.max(0, I - e), r = Math.min(NX - 1, I + e), u = Math.max(0, J - e), d = Math.min(NZ - 1, J + e), x = (h[J * NX + l] - h[J * NX + r]) / ((r - l) * C), z = (h[u * NX + I] - h[d * NX + I]) / ((d - u) * C), s = 1 / Math.hypot(x, 1, z);
      N.array[o * 3] = x * s; N.array[o * 3 + 1] = s; N.array[o * 3 + 2] = z * s; D.array[o * 2] = Math.max(this.dirt[q], this.cut[q]) / 255; D.array[o * 2 + 1] = this.soot[q] / 255; if (MAP.slides && this.h0) { const up = y - this.h0[q]; if (up > 0.35) D.array[o * 2 + 1] = -Math.min(1, up); } if (CANYON) { const up = rock(I * C - HX, J * C - HZ); b.g.attributes.rise.array[o] = up; if (up > 6) b.m.castShadow = true; }
    } if (MAP.peak && hi - lo > 5) b.m.castShadow = true;
    if (CANYON) b.g.attributes.rise.needsUpdate = true; P.needsUpdate = N.needsUpdate = D.needsUpdate = true; b.g.boundingSphere = new THREE.Sphere(V((bi + 0.5) * BLOCK - HX, (lo + hi) / 2, (bj + 0.5) * BLOCK - HZ), Math.hypot(BLOCK * 0.7072, (hi - lo) / 2) + 0.5); b.m.material = hi < WATER - 2 ? this.deep : this.mat; return b;
  }
  drop(k) { const b = this.blocks.get(k); if (!b) return; this.scene.remove(b.m); b.g.setIndex(null); b.g.dispose(); this.blocks.delete(k); }
  /** All of the ground is always there: a block is small, and the graphics card skips what is off the screen. What is missing after a dig is made again, what is close to `p` first. */
  near(p, r, all = false) {
    if (this.blocks.size === BX * BZ) return; const miss = []; for (let k = 0; k < BX * BZ; k++) if (!this.blocks.has(k)) miss.push([k, Math.hypot(((k % BX) + 0.5) * BLOCK - HX - p.x, (((k / BX) | 0) + 0.5) * BLOCK - HZ - p.z)]); if (!all) miss.sort((a, b) => a[1] - b[1]); miss.forEach(([k, d], i) => { if (all || i < 4 || d < r) this.build(k); });
  }
  update() { for (const k of this.dirty) if (this.blocks.has(k)) this.build(k); this.dirty.clear(); }
  /** Makes this the ground everybody in the shared code walks on. */
  rule() {
    for (const k of ['at', 'base', 'normal', 'ray', 'clear', 'dig', 'burn', 'reset', 'update', 'each']) terrain[k] = this[k].bind(this);
    terrain.pits = this.pits; Object.defineProperty(terrain, 'high', { value: Infinity }); Object.defineProperty(terrain, 'uneven', { value: true });
  }
}

/** For the shader: this much above the water, wherever that stands. */
const tide = (d) => (MAP.lake ? `(tide+${d.toFixed(2)})` : (LOW + d).toFixed(2));
/** Grass, roads, cobbles, ploughed fields, mud and blown-up earth, all from one small picture of the map and the shared noise. */
function warGround(mat, splat) {
  mat.onBeforeCompile = (s) => {
    share(s, { splatT: { value: splat }, glow: U.glow, ...(MAP.lake ? { tide: U.tide } : {}), ...(MAP.snow ? { snowT: U.snowT, falling: U.snow } : {}) }); worldPos(s); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 dug; varying vec2 vDug; varying vec3 vUp;' + (CANYON ? SLICE : '')).replace('#include <begin_vertex>', '#include <begin_vertex>\nvDug=dug; vUp=normal;' + (CANYON ? ' transformed.y-=slice(position);' : '')); if (CANYON) s.uniforms.cutA = cut;;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 wPos, vUp; varying vec2 vDug; ${HEAD} uniform float glow${MAP.lake ? ', tide' : ''}; uniform sampler2D splatT${MAP.snow ? ', snowT; uniform float falling' : ''}; float pud, damp, open, snowy=0., tread=0., ripple=0., slick=0.; vec2 groove=vec2(0.);`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec2 gp=wPos.xz, mp=gp/vec2(${HX * 2}.,${HZ * 2}.)+.5; vec4 n0=texture2D(noiseT,gp*.0043), n1=texture2D(noiseT,gp*.031), n2=texture2D(noiseT,vec2(gp.x*.94+gp.y*.34,gp.y*.94-gp.x*.34)*.137+.37), n3=texture2D(noiseT,vec2(gp.x*.89+gp.y*.45,gp.y*.89-gp.x*.45)*.53)*.5+texture2D(noiseT,vec2(gp.x*.8-gp.y*.6,gp.x*.6+gp.y*.8)*.197+.2)*.5; n3=clamp((n3-.5)*1.35+.5,0.,1.); float near_=1.-smoothstep(70.,190.,distance(cameraPosition,wPos)); n3=mix(vec4(.5),n3,near_); n2=mix(vec4(.5),n2,.45+.55*near_);      // from a plane the small pattern would show as stripes
        vec4 sp=texture2D(splatT,mp${MAP.city ? '' : '+(n2.rg-.5)*vec2(.0011,.0014)'}); vec4 wx=texture2D(wallT,mp); vec2 wl=wx.rg; float steep=1.-smoothstep(.72,.93,normalize(vUp).y);
        ${MAP.city ? 'vec3 dirt=vec3(.2,.19,.18)*(.62+.75*n3.r), lush=mix(vec3(.08,.13,.06),vec3(.13,.17,.08),n1.g), dry=mix(vec3(.19,.19,.14),vec3(.24,.23,.17),n2.r);' : MAP.naval ? 'vec3 dirt=vec3(.2,.19,.175)*(.62+.75*n3.r), lush=mix(vec3(.09,.14,.065),vec3(.14,.18,.08),n1.g), dry=mix(vec3(.22,.22,.13),vec3(.27,.25,.16),n2.r);' : 'vec3 dirt=vec3(.225,.165,.105)*(.62+.75*n3.r), lush=mix(vec3(.105,.135,.042),vec3(.155,.165,.06),n1.g), dry=mix(vec3(.235,.21,.095),vec3(.3,.25,.12),n2.r);'}      // islands: cold heath, grey granite
        vec3 c=mix(lush,dry,smoothstep(.34,.72,n0.r*.62+n1.b*.38))*(.6+.75*n3.g); c=mix(c,dirt,smoothstep(.66,.78,n1.r+(n2.g-.5)*.35)*.55); vec3 g0=c;
        float fy=(wx.a*255.-128.)/40.; float row=gp.x*sin(fy)+gp.y*cos(fy); float fur=.5+.5*sin(row*3.4+(n2.g-.5)*1.4); vec3 field=mix(vec3(.2,.135,.075),vec3(.31,.235,.12),fur)*(.7+.55*n3.r); c=mix(c,field,smoothstep(.35,.6,sp.b));
        c=mix(c,dirt*vec3(.86,.8,.74),steep*.85);
        float mud=smoothstep(.22,.62,sp.a+(n2.r-.5)*.5); c=mix(c,vec3(.165,.12,.08)*(.5+.5*n3.r+.45*n2.b),mud);
${MAP.chalk ? `        { float d=length(wPos.xz-vec2(${MAP.chalk[0].toFixed(1)},${MAP.chalk[1].toFixed(1)})), k=smoothstep(${(MAP.chalk[2] + 3).toFixed(1)},${(MAP.chalk[2] - 7).toFixed(1)},d+(n2.r-.5)*14.); vec3 white=mix(vec3(.62,.6,.54),vec3(.46,.44,.385),smoothstep(.35,.7,n2.g))*(.72+.4*n3.r); white*=1.-.3*steep*smoothstep(.4,.6,fract(wPos.y*.55+n2.b*.6)); c=mix(c,white,k); }
` : ''}${MAP.peak ? `        float peakS=0.; { // A mountain: grey rock where it is steep and high up, thin grass between, and snow on what is flat near the top.
          float up=wPos.y+(n0.g-.5)*9.+(n2.r-.5)*4., bare=smoothstep(22.,40.,up+(n1.r-.5)*16.), cliff=smoothstep(.9,.74,normalize(vUp).y+(n2.g-.5)*.12), band=wPos.y*.42+n1.g*1.6+n2.b*.5, lay=fract(band), id=floor(band);
          vec3 stone=mix(vec3(.36,.335,.295),vec3(.56,.525,.465),texture2D(noiseT,vec2(id*.137,gp.y*.004+gp.x*.004)).r)*(.62+.42*n3.r+.38*n2.g); stone*=1.-.42*smoothstep(.12,.0,lay)*cliff; stone*=1.-.35*smoothstep(.62,.75,n2.b)*cliff; vec3 scree=mix(vec3(.27,.26,.235),vec3(.33,.32,.3),n1.b)*(.6+.75*n3.r); scree=mix(scree,vec3(.15,.155,.07)*(.7+.6*n3.g),smoothstep(.5,.64,n1.g+(n3.g-.5)*.3)*(1.-smoothstep(38.,50.,up)));
          c=mix(c,scree,bare*(1.-cliff)*step(.002,wPos.y-8.)); c=mix(c,stone,cliff*smoothstep(4.,8.,wPos.y));
          float white=smoothstep(${(MAP.peak.snow - 4).toFixed(1)},${(MAP.peak.snow + 5).toFixed(1)},up)*smoothstep(.72,.9,normalize(vUp).y+(n2.b-.5)*.1)*(.6+.4*smoothstep(.3,.5,n1.r+n2.g*.3)); peakS=white; c=mix(c,mix(vec3(.5,.54,.61),vec3(.63,.655,.7),n2.r)*(.86+.2*n3.g),white); snowy=white; }
` : ''}        float rd=smoothstep(.3,.62,sp.r+(n2.g-.5)*.34); vec3 road=mix(vec3(.31,.245,.165),vec3(.23,.175,.115),n1.r)*(.68+.55*n3.r); 
        float off=abs(wx.b*255.-128.)/16., rut=exp(-pow((off-.86+(n2.r-.5)*.16)/.21,2.))*rd, green=rd*smoothstep(.5,.12,off+(n3.g-.5)*.75+(n2.b-.5)*.3); road*=1.-.42*rut; road=mix(road,vec3(.36,.31,.24)*(.6+.8*n3.b),smoothstep(.66,.74,n3.r)*.5); c=mix(c,road,rd); c=mix(c,mix(lush,dry,.45)*(.6+.75*n3.g),green*.72);${MAP.peak ? ' c=mix(c,vec3(.55,.58,.64)*(.85+.2*n3.g),peakS*rd*(1.-rut)*smoothstep(.3,.62,n1.g*.6+n2.r*.5)*.8);' : ''}
        float pv=smoothstep(.42,.58,sp.g+(n2.b-.5)*.16); if(pv>.01){ vec2 q=gp*2.6; q.x+=.5*mod(floor(q.y),2.); vec2 id=floor(q), f=fract(q)-.5; float st=texture2D(noiseT,(id+.5)/256.*7.).r, gap=smoothstep(.5,.36,max(abs(f.x),abs(f.y))); vec3 stone=mix(vec3(.16,.15,.14),vec3(.33,.3,.265),st)*(.78+.4*n2.r)*(.75+.35*n3.g); stone*=1.-.22*exp(-pow((off-.9)/.28,2.))*step(.01,rd+sp.g); ${MAP.carrier ? `vec2 sq=gp/4.2, fq=abs(fract(sq)-.5); float seam=smoothstep(.485,.497,max(fq.x,fq.y)); stone=mix(vec3(.33,.335,.33),vec3(.24,.245,.245),texture2D(noiseT,floor(sq)/256.*5.).r)*(.72+.42*n3.g)*(.8+.3*n1.r); stone*=1.-.35*seam; stone=mix(stone,vec3(.17,.12,.08),smoothstep(.6,.85,n2.r*.7+n2.b*.4)*.5); gap=1.;` : ''} c=mix(c,mix(vec3(.1,.085,.065),stone,gap),pv); }
${MAP.city ? `{ float lot=smoothstep(.25,.55,sp.g), walk=smoothstep(.8,.95,sp.g);                       // the city: cracked concrete lots, pavement slabs, asphalt
          vec3 conc=mix(vec3(.35,.345,.335),vec3(.27,.27,.265),n1.r)*(.76+.42*n3.g); conc=mix(conc,dirt*.8,smoothstep(.62,.82,n2.r+(n3.b-.5)*.5)*.4); vec3 cc=mix(g0,conc,lot);
          vec2 sq=gp/1.6; vec2 fq=abs(fract(sq)-.5); float seam=smoothstep(.45,.5,max(fq.x,fq.y)); vec3 slab=mix(vec3(.41,.41,.4),vec3(.34,.34,.345),texture2D(noiseT,floor(sq)/256.*5.).r)*(.8+.3*n3.g); slab*=1.-.3*seam; cc=mix(cc,slab,walk);
          float asf=smoothstep(.44,.5,sp.r); cc=mix(cc,vec3(.47,.47,.46)*(.8+.3*n3.g),smoothstep(.12,.18,sp.r)*walk); vec3 asp=mix(vec3(.105,.107,.113),vec3(.14,.14,.142),n1.r)*(.86+.28*n3.r); asp=mix(asp,vec3(.085,.086,.09),smoothstep(.5,.8,n2.b)*.5);
          float mk=wx.a*255., sd=(wx.b*255.-128.)/16., av=step(100.,mk)*step(mk,200.), zebra=step(208.,mk), pw=max(fwidth(gp.x),.02), worn=.55+.45*smoothstep(.2,.5,n3.r+n2.r*.5); float mid=(1.-smoothstep(.07,.07+pw,abs(off-.17)))*av, dash=(1.-smoothstep(.07,.07+pw,off))*step(32.,mk)*step(mk,96.)+((1.-smoothstep(.07,.07+pw,abs(off-3.5)))+(1.-smoothstep(.07,.07+pw,abs(off-7.1))))*step(144.,mk)*av; asp=mix(asp,vec3(.58,.43,.11),mid*worn); asp=mix(asp,vec3(.58),clamp(dash+zebra*(1.-smoothstep(.27,.27+pw*1.2,abs(fract(sd/1.15)-.5)*1.15)),0.,1.)*worn); cc=mix(cc,asp,asf);
          cc=mix(cc,vec3(.16,.14,.12)*(.5+.6*n3.r+.4*n2.b),mud*.85); c=cc; rut=0.; }` : ''}
        c=mix(c,dirt*.9,smoothstep(.45,.95,wl.g+(n2.r-.5)*.5)*.7);
${MAP.snow ? GROUND : SAND}
${MAP.slides ? '        c=mix(c,vec3(' + (MAP.peak ? '.3,.285,.26' : '.6,.65,.73') + ')*(.8+.3*n2.r),smoothstep(.02,.4,-vDug.y));' : ''}
        open=0.; if(vDug.x+vDug.y>.004){                                                                           // dug out or blown open: raw earth and soot
          float rag=(n3.r-.5)*.5+(n2.b-.5)*.35; open=smoothstep(.36,.5,vDug.x+rag*vDug.x); float lip=smoothstep(.16,.4,vDug.x+rag*vDug.x)*(1.-open); vec4 n4=texture2D(noiseT,vec2(gp.x*.89+gp.y*.45,gp.y*.89-gp.x*.45)*1.1)*.5+texture2D(noiseT,vec2(gp.x*.6-gp.y*.8,gp.x*.8+gp.y*.6)*.43)*.5;
          vec3 earth=mix(vec3(.205,.14,.085),vec3(.12,.084,.056),smoothstep(.25,.75,n2.g))*(.55+.5*n3.g+.5*n4.r); earth=mix(earth,vec3(.3,.27,.235)*(.7+.5*n4.g),smoothstep(.64,.72,n4.b)*.6); ${MAP.snow ? 'float fresh=smoothstep(.6,.95,tread); open*=mix(.22+.5*smoothstep(.5,.7,n2.b),1.,fresh);' : MAP.desert ? 'earth=earth*1.55+vec3(.05,.025,.005);' : ''} c=mix(c,earth,open); c*=1.-.35*lip;
          float so=smoothstep(.06,.75,vDug.y+(n2.g-.5)*.4*step(.02,vDug.y)+(n3.b-.5)*.25*step(.02,vDug.y)); c=mix(c,vec3(.022,.019,.017),so*${MAP.snow ? 'mix(.16,.78,fresh)' : '.78'}); }
        float shore=smoothstep(${tide(MAP.snow ? 0.5 : 0.75)},${tide(0.02)},wPos.y+(n2.r-.5)*.5); c=mix(c,vec3(.19,.155,.11)*(.6+.6*n3.r),shore*.9);${MAP.naval ? ` float sand=smoothstep(${(WATER + (MAP.snow ? 1.15 : 1.7)).toFixed(2)},${(WATER + (MAP.snow ? 0.55 : 0.6)).toFixed(2)},wPos.y+(n2.g-.5)*.8)*(1.-steep*.8); c=mix(c,${MAP.snow ? 'mix(vec3(.085,.088,.095),vec3(.16,.16,.165),n3.r)' : MAP.desert ? 'mix(vec3(.6,.49,.32),vec3(.47,.36,.215),n3.r)' : 'mix(vec3(.36,.33,.25),vec3(.27,.25,.19),n3.r)'},sand*.85); snowy*=1.-sand; c=mix(c,vec3(.27,.26,.24)*(.55+.7*n3.b),steep*smoothstep(.3,.7,n1.r)*${MAP.snow ? '.45' : MAP.desert ? '0.' : '.9'});` : ''} c*=1.-.45*smoothstep(${tide(0.08)},${tide(-0.05)},wPos.y);${MAP.lake ? ' { float bed=smoothstep(' + (HIGH + 0.25).toFixed(2) + ',' + (HIGH - 0.6).toFixed(2) + ',wPos.y+(n2.r-.5)*.5); vec3 slime=mix(vec3(.13,.115,.075),vec3(.085,.105,.05),smoothstep(.45,.62,n2.b))*(.62+.7*n3.r); c=mix(c,slime,bed*.8*(1.-.45*rd)*(1.-.55*pv)); slick=max(slick,bed*smoothstep(.35,.62,n1.b*.6+n2.g*.4)*.8); }' : ''}
        float level=texture2D(noiseT,gp*.026,2.5).b*.8+texture2D(noiseT,gp*.11,2.).g*.2+rd*.1+mud*.12; pud=smoothstep(0.,.012,level-mix(1.04,.6,wet))*step(.01,wet)*(1.-steep)*smoothstep(.96,.985,normalize(vUp).y);
        pud=max(pud,rut*smoothstep(.6,.66,n1.b*.6+n2.g*.4)*(1.-open)*smoothstep(.97,.99,normalize(vUp).y)); damp=wet*(.65+.35*smoothstep(.2,.7,n2.r)); c*=1.-.45*max(damp,pud); c*=wl.r; diffuseColor.rgb=c;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>${MAP.city ? '\ntotalEmissiveRadiance+=(diffuseColor.rgb+.015)*vec3(1.,.74,.46)*sp.b*glow*2.6;' : ''}`)      // the light of the street lamps and the shop windows
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(mix(roughnessFactor,.62,damp),.17,max(smoothstep(.55,1.,pud),slick*.8));')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec2 b=(texture2D(noiseT,vec2(gp.x*.8+gp.y*.6,gp.y*.8-gp.x*.6)*.9).rg*.6+texture2D(noiseT,vec2(gp.x*.45-gp.y*.89,gp.x*.89+gp.y*.45)*.57).gr*.4-.5)*near_*(.28+.6*smoothstep(.3,.6,vDug.x))*(1.-.6*snowy)+groove*${MAP.desert ? '1.' : 'snowy*.75'}; vec2 q=(texture2D(noiseT,gp*.23+vec2(time*.021,time*.013)).rg-.5)*.06; vec3 nw=normalize(mix(normalize(vUp)+vec3(b.x,0.,b.y),vec3(q.x,1.,q.y),pud)); normal=normalize((viewMatrix*vec4(nw,0.)).xyz); }`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n{ vec3 q=reflectedLight.directSpecular; reflectedLight.directSpecular=q*min(1.,.9/max(max(q.r,max(q.g,q.b)),1e-4)); }');
  };
}

/** The river: a strip that follows its banks, with ripples and a hint of the sky. `course`: [x, z, half width, side x, side z]. */
export function river(scene, course) {
  const pos = [], bank = [], ix = []; course.forEach(([x, z, w, nx, nz], i) => { pos.push(x - nx * w, WATER, z - nz * w, x, WATER, z, x + nx * w, WATER, z + nz * w); bank.push(-1, 0, 1); if (i) { const a = i * 3 - 3; ix.push(a, a + 3, a + 1, a + 1, a + 3, a + 4, a + 1, a + 4, a + 2, a + 2, a + 4, a + 5); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute('bank', new THREE.Float32BufferAttribute(bank, 1)); g.setIndex(ix);
  const m = new THREE.MeshStandardMaterial({ color: '#3d5652', roughness: 0.16, transparent: true, opacity: 0.8, envMapIntensity: 1.25, depthWrite: false, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    share(s); worldPos(s); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float bank; varying float vBank;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBank=bank;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 wPos; varying float vBank; ${HEAD}`).replace('#include <map_fragment>', `#include <map_fragment>
        { vec2 p=wPos.xz; float e=abs(vBank), a=texture2D(noiseT,p*.05+vec2(0.,time*.012)).g, b=texture2D(noiseT,p*.31+vec2(time*.02,-time*.03)).r, f=texture2D(noiseT,p*.9+vec2(-time*.03,time*.05)).b; vec3 c=mix(vec3(.05,.085,.072),vec3(.15,.145,.08),smoothstep(.3,1.,e+(a-.5)*.4)); c*=.7+.7*b; ${MAP.snow ? 'float frozen=smoothstep(.34,.46,e+(a-.5)*.9+(b-.5)*.25); c=mix(c*.6,vec3(.46,.56,.65)*(.8+.35*b),frozen);' : ''}
          float foam=smoothstep(.9,.99,e+(b-.5)*.22)*smoothstep(.42,.62,f); c=mix(c,vec3(.42,.44,.38),foam*.55); diffuseColor.rgb=c; }`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec2 p=wPos.xz; vec2 q=(texture2D(noiseT,p*.06+vec2(time*.004,time*.022)).rg-texture2D(noiseT,p*.13+vec2(-time*.008,time*.03)).gr)*.16; normal=normalize((viewMatrix*vec4(normalize(vec3(q.x,1.,q.y)),0.)).xyz); diffuseColor.a=mix(.93,.6,smoothstep(.6,1.,abs(vBank)))-.1+.2*texture2D(noiseT,p*.05+vec2(0.,time*.02)).r; }`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n{ vec3 q=reflectedLight.directSpecular; reflectedLight.directSpecular=q*min(1.,1.6/max(max(q.r,max(q.g,q.b)),1e-4)); }');
  };
  const w = new THREE.Mesh(g, m); w.receiveShadow = true; w.renderOrder = 1; scene.add(w); return w;
}

/** Sea water that moves: the swell lifts the surface (the boats ride the same waves), crests break white, a band of surf runs along the
 *  beach, and the shallows are clear enough to show the sand. One material for the whole sheet, all of it in the shader. */
function waves(moves = false) {
  const m = new THREE.MeshStandardMaterial({ color: '#2f4a4c', roughness: 0.2, transparent: true, envMapIntensity: 1.2, depthWrite: false, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    share(s, moves ? { tide: U.tide } : {}); worldPos(s); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${moves ? 'uniform float tide;' : ''} attribute float calm; varying float vCalm, vCrest, vDepth; varying vec2 vSlope; uniform float time; ${SWELL_GLSL}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n{ vec2 p=(modelMatrix*vec4(position,1.)).xz; float deep=calm'+(moves?'+tide':'')+', k=clamp((deep-.5)/2.6,0.,1.), h=swell(p,time); transformed.y+=h*k; vSlope=slope(p,time)*k; vCalm=k; vCrest=h*k; vDepth=deep; }');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 wPos; varying float vCalm, vCrest, vDepth; varying vec2 vSlope; float plate=0.; ${HEAD}`).replace('#include <map_fragment>', `#include <map_fragment>
        { vec2 p=wPos.xz; float a=texture2D(noiseT,p*.021+vec2(time*.006,time*.011)).g, b=texture2D(noiseT,p*.17+vec2(time*.03,-time*.02)).r, f=texture2D(noiseT,p*.55+vec2(-time*.05,time*.07)).b;
          ${MAP.snow ? 'vec3 deep=vec3(.011,.03,.048), mid=vec3(.026,.072,.092), shoal=vec3(.085,.14,.15);' : MAP.desert ? SHALLOW : MAP.naval ? 'vec3 deep=vec3(.025,.06,.09), mid=vec3(.05,.13,.15), shoal=vec3(.17,.27,.25);' : 'vec3 deep=vec3(.035,.075,.085), mid=vec3(.07,.13,.12), shoal=vec3(.2,.21,.15);'} vec3 c=mix(shoal,mid,smoothstep(.2,1.6,vDepth)); c=mix(c,deep,smoothstep(.45,1.,vCalm)*(.75+.5*a)); c*=.8+.45*b;${MAP.snow ? FLOES : ''}
          float cap=smoothstep(.5,.64,vCrest+(f-.5)*.12)*smoothstep(.72,.9,b*.6+f*.6);
          float run=fract(vDepth*.9-time*.11+a*.5), surf=smoothstep(.15,.5,vDepth)*(1.-smoothstep(1.,2.2,vDepth))*smoothstep(.72,.97,run+f*.25)*smoothstep(.3,.65,b)*.55;
          float edge=smoothstep(-.05,.06,vDepth)*(1.-smoothstep(.12,.3,vDepth+(f-.5)*.12)); float foam=clamp(cap*.7+surf+edge*smoothstep(.3,.7,f),0.,1.);
          diffuseColor.rgb=mix(c,vec3(.7,.72,.68),foam*.75); diffuseColor.a=mix(.38,.94,smoothstep(.1,1.4,vDepth))*smoothstep(-.05,.05,vDepth)+foam*.25;${MAP.snow ? ' diffuseColor.a=mix(diffuseColor.a,.97,ice); plate=ice;' : ''} }`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec2 p=wPos.xz; vec2 q=(texture2D(noiseT,p*.07+vec2(time*.01,time*.03)).rg-texture2D(noiseT,p*.19+vec2(-time*.02,time*.04)).gr)*.13; q*=1.-.85*plate; vec3 n=normalize(vec3(-vSlope.x+q.x,1.,-vSlope.y+q.y)); normal=normalize((viewMatrix*vec4(n,0.)).xyz); }`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n{ vec3 q=reflectedLight.directSpecular; reflectedLight.directSpecular=(1.-.8*plate)*q*min(1.,1.8/max(max(q.r,max(q.g,q.b)),1e-4)); }');
  }; m.customProgramCacheKey = () => `waves${moves}`; return m;
}

/** The open sea, the lagoon, the ponds and the marsh: one sheet of the river's water, in squares, wherever the ground dips under it.
 * Past the edge of the map it carries on to the horizon on the sea side. The river keeps its own strip, so the two never lie on each other. */
export function sea(scene, map, mat) {
  const pos = [], ix = [], wet = (x, z) => map.land.ground(clamp(x, 1 - HX, HX - 1), clamp(z, 1 - HZ, HZ - 1)) < WATER + 0.25;
  const still = [], strong = (x, z) => { const o = Math.max(Math.abs(x) - HX, Math.abs(z) - HZ); return o > 0 ? 3.1 * Math.max(0, 1 - o / 160) : WATER - map.land.ground(clamp(x, 1 - HX, HX - 1), clamp(z, 1 - HZ, HZ - 1)); };
  const quad = (x0, z0, x1, z1) => { const a = pos.length / 3; pos.push(x0, WATER, z0, x1, WATER, z0, x1, WATER, z1, x0, WATER, z1); still.push(strong(x0, z0), strong(x1, z0), strong(x1, z1), strong(x0, z1)); ix.push(a, a + 2, a + 1, a, a + 3, a + 2); };
  const river = (x, z) => map.riverD[Math.round((z + HZ) / GRID.STEP) * GRID.MX + Math.round((x + HX) / GRID.STEP)] < 2 && map.sea[Math.round((z + HZ) / GRID.STEP) * GRID.MX + Math.round((x + HX) / GRID.STEP)] > -1;
  const Q = 4; for (let z = -HZ; z < HZ; z += Q) for (let x = -HX; x < HX; x += Q) { if (!(wet(x, z) || wet(x + Q, z) || wet(x, z + Q) || wet(x + Q, z + Q)) || river(x + Q / 2, z + Q / 2)) continue; quad(x, z, x + Q, z + Q); }
  const F = 40, out = 1400; for (let z = -HZ - out; z < HZ + out; z += F) for (let x = -HX - out; x < HX + out; x += F) {      // beyond the map: sea where the shore at the edge is sea
    if (x >= -HX && x + F <= HX && z >= -HZ && z + F <= HZ) continue; const cx = clamp(x + F / 2, 6 - HX, HX - 6), cz = clamp(z + F / 2, 6 - HZ, HZ - 6);
    if (map.sea[Math.round((cz + HZ) / GRID.STEP) * GRID.MX + Math.round((cx + HX) / GRID.STEP)] > 6) continue; quad(x, z, x + F, z + F);
  }
  if (!pos.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute('bank', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3), 1)); g.setIndex(ix);
  if (MAP.swell) { g.setAttribute('calm', new THREE.Float32BufferAttribute(still, 1)); mat = waves(); } const w = new THREE.Mesh(g, mat); w.receiveShadow = true; w.renderOrder = 1; w.frustumCulled = false; scene.add(w); return w;
}

/** A lake whose water comes and goes: one sheet that is moved up and down, as wide as the lake is when it is full. `calm` holds how high the
 *  bottom lies, the shader does the rest. Behind the dam a second sheet stays where it is. */
export function lake(scene, map) {
  const L = MAP.lake, sheet = (level, inside, moves) => {
    const pos = [], still = [], ix = [], Q = 4, g = (x, z) => map.land.ground(clamp(x, 1 - HX, HX - 1), clamp(z, 1 - HZ, HZ - 1)), put = (x, z) => { pos.push(x, 0, z); still.push(moves ? -g(x, z) : level - g(x, z)); };
    for (let z = -HZ - (moves ? 0 : 200); z < HZ; z += Q) for (let x = -HX; x < HX; x += Q) { if (!inside(x + 2, z + 2) || Math.min(g(x, z), g(x + Q, z), g(x, z + Q), g(x + Q, z + Q)) > level + 0.2) continue; const a = pos.length / 3; put(x, z); put(x + Q, z); put(x + Q, z + Q); put(x, z + Q); ix.push(a, a + 2, a + 1, a, a + 3, a + 2); }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); G.setAttribute('calm', new THREE.Float32BufferAttribute(still, 1)); G.setIndex(ix);
    const m = new THREE.Mesh(G, waves(moves)); m.position.y = level; m.receiveShadow = true; m.renderOrder = 1; m.frustumCulled = false; scene.add(m); return m;
  };
  return { sheet: sheet(HIGH, (x, z) => !L.behind(x, z), true), behind: sheet(L.dammed, L.behind, false) };
}
