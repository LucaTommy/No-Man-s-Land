import * as THREE from 'three';
import { V, clamp, clamp01, rand } from '../math.js';
import { U } from '../look.js';
import { terrain } from '../ground.js';
import { MAP } from './maps/index.js';
import { HX, HZ, WATER } from './land.js';

// The snow lies in one picture of the whole map: 0 is untouched, 1 is blown or worn away down to the ground. Boots, wheels, tracks, bodies
// and blasts are stamped into it on the graphics card, a handful of small rectangles a frame, and falling snow fills it up again tile
// by tile. The ground, the roofs and everything that stands about read the same picture. A coarse copy in memory, one number a metre,
// says how deep it still is, because wading through it is slow.

const GRID = [8, 6], MOST = 400, SLOW = { man: 0.14, wheels: 0.2, tracks: 0.06 };
const SMOKE = () => 5 + ((Math.random() * 3) | 0), WHITE = [0.86, 0.91, 0.97];
/** What the shaders look at. Without snow on the map it stays a single black dot. */
const blank = () => { const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); t.needsUpdate = true; return t; };
U.snowT = { value: blank() };

export class Snow {
  constructor(renderer, map, fx) {
    this.r = renderer; this.map = map; this.fx = fx; const big = renderer.capabilities.maxTextureSize, k = (this.k = big >= 8192 ? 5 : big >= 4096 ? 3 : 1), w = HX * 2 * k, h = HZ * 2 * k;
    this.rt = new THREE.WebGLRenderTarget(w, h, { format: THREE.RedFormat, type: THREE.UnsignedByteType, depthBuffer: false, stencilBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }); U.snowT.value = this.rt.texture; this.px = [1 / w, 1 / h];
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.A = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4); this.B = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 3), 3); g.setAttribute('a', this.A); g.setAttribute('b', this.B); this.g = g;
    const one = { depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor };
    this.stamps = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...one, blendEquation: THREE.MaxEquation, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 a; attribute vec3 b; varying vec2 q; varying vec2 s; void main(){ q=position.xy; s=b.yz; vec2 p=q*a.zw; float c=cos(b.x), n=sin(b.x); gl_Position=vec4((a.xy+vec2(p.x*c+p.y*n,-p.x*n+p.y*c))/vec2(${HX}.,${HZ}.),0.,1.); }`,
      fragmentShader: `varying vec2 q; varying vec2 s; void main(){ float k; if(s.y<.5) k=smoothstep(1.,.35,length(q)); else if(s.y<1.5) k=smoothstep(1.,.6,abs(q.x))*smoothstep(1.,.8,abs(q.y));
        else { float a=atan(q.y,q.x), e=.78+.1*sin(a*5.+s.y*7.)+.08*sin(a*11.+s.y*3.)+.05*sin(a*23.); k=smoothstep(e,e*.45,length(q)); } gl_FragColor=vec4(s.x*k); }` }));
    this.fall = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ ...one, blendEquation: THREE.ReverseSubtractEquation, uniforms: { by: { value: 0 } }, vertexShader: 'void main(){ gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: 'uniform float by; void main(){ gl_FragColor=vec4(by); }' }));
    for (const m of [this.stamps, this.fall]) m.frustumCulled = false; this.cam = new THREE.Camera(); this.sceneA = new THREE.Scene().add(this.stamps); this.sceneB = new THREE.Scene().add(this.fall);
    this.worn = new Uint8Array(HX * HZ * 4); this.n = 0; this.tile = 0; this.owed = new Float32Array(GRID[0] * GRID[1]); this.men = new WeakMap(); this.cars = new WeakMap(); fx.powder = WHITE; this.wipe = true;
  }
  /** A fresh fall for a new round. */
  clear() { this.n = 0; this.worn.fill(0); this.wipe = true; this.men = new WeakMap(); this.cars = new WeakMap(); }

  /** Presses a shape into the snow. `kind`: 0 round, 1 a straight piece of track, 2 and up a ragged blast. */
  press(x, z, hw, hl, yaw, deep, kind = 0) { if (this.n >= MOST) return; const i = this.n++; this.A.setXYZW(i, x, z, hw, hl); this.B.setXYZ(i, yaw, deep, kind); }
  wear(x, z, by) { const i = Math.floor(x + HX), j = Math.floor(z + HZ); if (i < 0 || j < 0 || i >= HX * 2 || j >= HZ * 2) return; const k = j * HX * 2 + i; this.worn[k] = Math.min(255, this.worn[k] + by); }
  /** Is there ground here that snow lies on? Not on piers, decks and water. */
  lies(x, z) { const y = terrain.at(x, z); return Math.abs(x) < HX && Math.abs(z) < HZ && y > WATER + 0.5 && y < this.map.land.ground(x, z) + 0.4; }
  /** 0..1: how deep it still is. On roads and squares it is already packed. */
  deep(x, z) {
    const i = Math.floor(x + HX), j = Math.floor(z + HZ); if (i < 0 || j < 0 || i >= HX * 2 || j >= HZ * 2) return 0; const k = j * HX * 2 + i, S = this.map.splat; if (S[k * 4] > 90 || S[k * 4 + 1] > 60 || !this.lies(x, z)) return 0;
    return 1 - this.worn[k] / 255;
  }
  /** What is left of your speed. */
  drag(x, z, who = 'man') { return 1 - SLOW[who] * this.deep(x, z); }

  /** An explosion throws it up and leaves bare ground; trees and roofs close by lose what lay on them. */
  blast(p, size = 1) {
    const y = terrain.at(p.x, p.z), r = 3.1 * Math.sqrt(size) * (size > 1 ? Math.sqrt(size) : 1), k = clamp01(1.3 - Math.max(0, p.y - y) / (3 * size)); if (y < WATER || k < 0.2) return; this.press(p.x, p.z, r * 1.45, r * 1.45, 0, k, 2 + Math.random() * 6);
    const R = Math.ceil(r); for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) if (i * i + j * j <= r * r) this.wear(p.x + i, p.z + j, 255 * k);
    const P = this.fx.P, s = Math.min(1.8, size); for (let i = 0; i < 16; i++) { const a = rand(6.28), v = rand(2, 6) * s; P.add({ p: V(p.x + Math.cos(a) * 0.6, y + 0.2, p.z + Math.sin(a) * 0.6), v: V(Math.cos(a) * v, rand(4, 10) * Math.sqrt(s), Math.sin(a) * v), life: rand(0.9, 1.9), size: [0.35 * s, rand(1.2, 2.6) * s], col: WHITE, alpha: 0.6, spr: SMOKE(), g: 8, drag: 0.9, spin: rand(-1, 1) }); }
    let n = 0; this.map.props.near(p.x, p.z, r * 3.2, (Q) => { if (!Q.tree || n++ > 7) return; this.shed(Q.x, Q.y + 3.4 * Q.sy, Q.z, 1.1, 3); }); for (const b of this.map.houses) { if (n > 12) break; if (Math.abs(b.x - p.x) < r * 2.4 + b.r && Math.abs(b.z - p.z) < r * 2.4 + b.r) { n += 3; for (let i = 0; i < 3; i++) this.shed(b.x + rand(-1, 1) * b.hw, b.y + b.h * 0.9, b.z + rand(-1, 1) * b.hd, 1.2, 3); } }
  }
  /** Snow sliding off something. */
  shed(x, y, z, wide, n) { for (let i = 0; i < n; i++) this.fx.P.add({ p: V(x + rand(-wide, wide), y + rand(-0.6, 0.6), z + rand(-wide, wide)), v: V(rand(-0.3, 0.3), rand(-1, 0), rand(-0.3, 0.3)), life: rand(0.9, 1.5), size: [0.3, rand(0.8, 1.5)], col: WHITE, alpha: 0.55, spr: SMOKE(), g: 4.5, drag: 0.8, spin: rand(-0.7, 0.7), fadeIn: 0.1 }); }

  /** `snowing` 0..1. Everybody who moved leaves a mark, near or far: one look a frame at where they are. */
  update(dt, men, cars, bodies, eye, snowing) {
    for (const s of men) {
      if (!s.alive || s.ride || s.hidden) { if (s.ride) this.men.delete(s); continue; } let m = this.men.get(s); const x = s.pos.x, z = s.pos.z; if (!m) { this.men.set(s, { x, z, side: 1 }); continue; } const dx = x - m.x, dz = z - m.z, d = Math.hypot(dx, dz), low = s.f?.prone; if (d < (low ? 0.4 : 0.66)) continue;
      m.x = x; m.z = z; if (d > 4) continue; if (!this.lies(x, z)) continue; const yaw = Math.atan2(dx, dz), depth = this.deep(x, z); m.side = -m.side; const ox = (dz / d) * 0.13 * m.side, oz = (-dx / d) * 0.13 * m.side;
      if (low) this.press(x, z, 0.42, 0.7, yaw, 0.55); else this.press(x + ox, z + oz, 0.17, 0.3, yaw, 0.66); this.wear(x, z, low ? 60 : 34);
      if (s.f?.sprinting && depth > 0.3 && Math.hypot(x - eye.x, z - eye.z) < 45) this.fx.P.add({ p: V(x + ox, s.pos.y + 0.08, z + oz), v: V(dx * 0.8 + rand(-0.3, 0.3), rand(0.7, 1.5), dz * 0.8 + rand(-0.3, 0.3)), life: rand(0.35, 0.7), size: [0.12, rand(0.35, 0.6)], col: WHITE, alpha: 0.42, spr: SMOKE(), g: 3, drag: 2 });
    }
    for (const v of cars) {
      const K = v.K; if (K.air || K.boat || K.still || v.state === 'gone') continue; let m = this.cars.get(v); const x = v.pos.x, z = v.pos.z; if (!m) { this.cars.set(v, { x, z, yaw: v.yaw }); continue; } const d = Math.hypot(x - m.x, z - m.z), turn = Math.abs(v.yaw - m.yaw); if (d < 0.5 && turn < 0.12) continue; m.x = x; m.z = z; m.yaw = v.yaw; if (d > 6) continue;
      const c = Math.cos(v.yaw), s = Math.sin(v.yaw), off = K.wide * (K.tank ? 0.76 : 0.84), hw = K.tank ? 0.42 : 0.2, hl = K.tank ? K.long * 0.62 : 0.75; for (const e of [-1, 1]) { const X = x + c * off * e, Z = z - s * off * e; if (!this.lies(X, Z)) continue; this.press(X, Z, hw, hl, v.yaw, K.tank ? 0.86 : 0.76, 1); for (const l of [-hl, 0, hl]) this.wear(X - s * l, Z - c * l, K.tank ? 150 : 90); }
    }
    for (const f of bodies) { if (!f.dead) { if (f.laid) f.laid = 0; continue; } if (f.laid >= 1.1) continue; f.laid = (f.laid || 0) + dt; if (f.laid >= 1.1) { const h = f.ragdoll?.p?.H?.x || f.pos; if (this.lies(h.x, h.z)) this.press(h.x, h.z, 0.6, 0.95, f.yaw, 0.6); } }
    this.fill(dt, snowing); this.flush();
  }
  /** One tile a frame gets back what fell since its last turn. */
  fill(dt, snowing) {
    for (let i = 0; i < this.owed.length; i++) this.owed[i] += dt * snowing * 2.4; const t = (this.tile = (this.tile + 1) % this.owed.length), by = Math.floor(this.owed[t]); this.give = null; if (by < 1) return; this.owed[t] -= by;
    const [a, b] = GRID, i = t % a, j = (t / a) | 0, W = HX * 2, w = W / a, h = (HZ * 2) / b; this.give = [i * w * this.k, j * h * this.k, w * this.k, h * this.k, by]; const S = this.worn; for (let z = j * h; z < (j + 1) * h; z++) for (let k = z * W + i * w, e = k + w; k < e; k++) if (S[k]) S[k] = S[k] > by ? S[k] - by : 0;
  }
  flush() {
    const R = this.r, G = this.give; if (!this.n && !G && !this.wipe) return; const was = R.getRenderTarget(), auto = R.autoClear, shadows = R.shadowMap.autoUpdate; R.autoClear = false; R.shadowMap.autoUpdate = false; const rt = this.rt;
    rt.scissorTest = false; R.setRenderTarget(rt); if (this.wipe) { this.wipe = false; const c = R.getClearColor(new THREE.Color()).clone(), a = R.getClearAlpha(); R.setClearColor(0, 0); R.clear(true, false, false); R.setClearColor(c, a); }
    if (G) { this.give = null; rt.scissor.set(G[0], G[1], G[2], G[3]); rt.scissorTest = true; R.setRenderTarget(rt); this.fall.material.uniforms.by.value = G[4] / 255; R.render(this.sceneB, this.cam); rt.scissorTest = false; R.setRenderTarget(rt); }
    if (this.n) { this.g.instanceCount = this.n; for (const a of [this.A, this.B]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = true; } R.render(this.sceneA, this.cam); this.n = 0; }
    R.setRenderTarget(was); R.autoClear = auto; R.shadowMap.autoUpdate = shadows;
  }
}
export const snowy = !!MAP.snow;
