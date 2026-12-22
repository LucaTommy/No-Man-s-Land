import * as THREE from 'three';

// What the lobby and the loading screens are built with: small packs of low-poly pieces (tools/pack_stage.mjs), one mesh for everything
// that stands still, air that glows towards the sun, a sky, water, and smoke that moves by itself on the graphics card.
// Nothing here touches the page: the loading screens use it in a worker.

export const TAU = Math.PI * 2, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, k) => a + (b - a) * k, step = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
/** The same luck every time, so a place looks the same on every visit. */
export const luck = (seed) => { let s = seed; return (a = 1, b) => { s = (s * 16807 + 11) % 2147483647; const r = s / 2147483647; return b === undefined ? r * a : a + r * (b - a); }; };
const spot = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
/** Soft hills between 0 and 1. */
export const hills = (x, z) => { const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return mix(mix(spot(i, j), spot(i + 1, j), u), mix(spot(i, j + 1), spot(i + 1, j + 1), u), v); };

// --- pieces ------------------------------------------------------------------------------------------------------------------------------
/** Reads a pack: { name: { P, C, I, lo, size, at } }, colours as light, not as numbers for a screen. `tell(k)`: how far the download is. */
export async function unpack(url, tell) {
  const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`); let b; const all = +r.headers.get('content-length');
  if (tell && all && r.body) { const L = [], R = r.body.getReader(); let n = 0; for (;;) { const { done, value } = await R.read(); if (done) break; L.push(value); n += value.length; tell(Math.min(1, n / all)); } b = new Uint8Array(n); let o = 0; for (const c of L) { b.set(c, o); o += c.length; } b = b.buffer; } else b = await r.arrayBuffer();
  const n = new DataView(b).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), from = 4 + n, out = {};
  for (const p of H.pieces) { const A = new Uint16Array(b, from + p.off, p.v * 4), P = new Float32Array(p.v * 3), C = new Float32Array(p.v * 3); for (let i = 0; i < p.v; i++) { for (let k = 0; k < 3; k++) P[i * 3 + k] = p.lo[k] + (A[i * 4 + k] / 65535) * p.size[k]; C.set(H.pal[A[i * 4 + 3]], i * 3); } let o = p.off + p.v * 8; out[p.name] = { P, C, I: new Uint16Array(b, from + o, p.i), lo: p.lo, size: p.size, at: p.at }; } return out;
}
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), S3 = V(), P3 = V(), col = new THREE.Color();
const BOX = (() => { const g = new THREE.BoxGeometry(1, 1, 1); return { P: g.attributes.position.array, I: g.index.array, lo: [-0.5, -0.5, -0.5], size: [1, 1, 1] }; })();

/** Collects things that stand still and makes one mesh of them. `ground(x, z)`: how high the earth is there. */
export class Heap {
  constructor(lib, ground = () => 0) { this.lib = lib; this.ground = ground; this.list = []; this.feet = []; }
  /** A piece from the pack. s: size (a number or three), y: above the ground, tint: colour on top, dark: how much its foot is in shade. */
  put(name, x, z, yaw = 0, { s = 1, y = 0, tint = null, pitch = 0, roll = 0, dark = 0.5, flat = false, foot = 1 } = {}) {
    const p = this.lib[name]; if (!p) throw new Error(`no piece called ${name}`); const g = flat ? 0 : this.ground(x, z), k = Array.isArray(s) ? s : [s, s, s]; this.list.push({ p, m: new THREE.Matrix4().compose(V(x, g + y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ')), V(...k)), tint, base: g, dark });
    if (y < 0.4 && foot) this.feet.push([x, z, Math.max(p.size[0] * k[0], p.size[2] * k[2]) * 0.55 * foot]); return this;
  }
  /** A plank, a post, a slab. */
  box(w, h, d, x, y, z, color, { yaw = 0, pitch = 0, roll = 0, dark = 0 } = {}) { col.set(color); this.list.push({ p: BOX, m: new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ')), V(w, h, d)), tint: [col.r, col.g, col.b], base: this.ground(x, z), dark }); return this; }
  /** A rope or a wire that hangs a little. */
  wire(a, b, sag = 0.4, color = '#1c1917', r = 0.012) { let was = a; for (let i = 1; i <= 7; i++) { const t = i / 7, p = V(mix(a.x, b.x, t), mix(a.y, b.y, t) - Math.sin(t * Math.PI) * sag, mix(a.z, b.z, t)), l = p.distanceTo(was), m = new THREE.Matrix4().compose(p.clone().add(was).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), p.clone().sub(was).normalize()), V(r, r, l)); col.set(color); this.list.push({ p: BOX, m, tint: [col.r, col.g, col.b], base: -99, dark: 0 }); was = p; } return this; }
  /** Everything as one shape. */
  geometry() {
    let v = 0, n = 0; for (const { p } of this.list) { v += p.P.length / 3; n += p.I.length; } const P = new Float32Array(v * 3), C = new Uint16Array(v * 4), N = new Int8Array(v * 4), I = new Uint32Array(n); let a = 0, b = 0;
    for (const { p, m, tint, base, dark } of this.list) {
      const e = m.elements, flip = m.determinant() < 0; for (let i = 0; i < p.P.length / 3; i++) {
        const x = p.P[i * 3], y = p.P[i * 3 + 1], z = p.P[i * 3 + 2], o = a + i, Y = e[1] * x + e[5] * y + e[9] * z + e[13]; P[o * 3] = e[0] * x + e[4] * y + e[8] * z + e[12]; P[o * 3 + 1] = Y; P[o * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; const k = 1 - dark * (1 - step(0, 0.9, Y - base));
        for (let c = 0; c < 3; c++) C[o * 4 + c] = clamp((p.C ? p.C[i * 3 + c] : 1) * (tint ? tint[c] : 1) * k, 0, 1) * 65535; C[o * 4 + 3] = 65535; N[o * 4 + 1] = 127;
      }
      for (let i = 0; i < p.I.length; i += 3) { I[b + i] = a + p.I[i]; I[b + i + 1] = a + p.I[i + (flip ? 2 : 1)]; I[b + i + 2] = a + p.I[i + (flip ? 1 : 2)]; } a += p.P.length / 3; b += p.I.length;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 4, true)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setIndex(new THREE.BufferAttribute(I, 1)); this.list.length = 0; return g;
  }
  mesh(mat, cast = true) { const m = new THREE.Mesh(this.geometry(), mat); m.castShadow = cast; m.receiveShadow = true; m.matrixAutoUpdate = false; return m; }
}
/** One piece as a mesh of its own, for what moves. */
export const single = (lib, name, mat, tint = null) => { const h = new Heap(lib); h.put(name, 0, 0, 0, { tint, dark: 0 }); const m = h.mesh(mat); m.matrixAutoUpdate = true; return m; };

// --- air and sky ----------------------------------------------------------------------------------------------------------------------------
/** Shared by everything: change a value and the whole place follows. */
export const AIR = { sun: { value: V(0, 0.1, -1) }, low: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, high: { value: new THREE.Color() }, glow: { value: new THREE.Color() }, dense: { value: 0.01 }, fall: { value: 0.04 }, near: { value: 6 }, time: { value: 0 }, cloud: { value: 0.6 }, flash: { value: 0 }, soul: { value: 0.82 } };
const SKY = `uniform vec3 sun,low,mid,high,glow; uniform float dense,fall,near,time,cloud,flash,soul;
vec3 skyAt(vec3 d){ float h=max(d.y,0.), s=max(dot(d,sun),0.), f=max(dot(normalize(vec3(d.x,0.,d.z)+1e-5),normalize(vec3(sun.x,0.,sun.z))),0.);
  vec3 c=mix(low,mid,smoothstep(0.,.2,h)); c=mix(c,high,smoothstep(.1,.62,h)); c+=glow*(pow(f,5.)*exp(-h*7.)*.55+pow(s,14.)*.28+pow(s,160.)*.9); return c*(1.+flash*exp(-h*6.)*.5); }
vec3 hazed(vec3 c, vec3 way, float up){ float l=length(way); vec3 d=way/max(l,.001); float f=1.-exp(-max(0.,l-near)*dense*(.35+.65*exp(-max(0.,up)*fall))); return mix(c,skyAt(normalize(vec3(d.x,abs(d.y)*.35+.015,d.z))),clamp(f,0.,1.)); }`;
/** Puts the air between a surface and the eye. `hi` lights it up when you point at it. */
export function air(mat, hi = null) {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, AIR, { hi: hi || { value: 0 } }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWay;').replace('#include <project_vertex>', '#include <project_vertex>\nvWay=mvPosition.xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWay; uniform float hi; ${SKY}`).replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb=mix(vec3(dot(diffuseColor.rgb,vec3(.3,.59,.11))),diffuseColor.rgb,soul);')
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n{ vec3 way=(vec4(vWay,0.)*viewMatrix).xyz; gl_FragColor.rgb+=(diffuseColor.rgb*.9+vec3(.05,.035,.015))*hi; gl_FragColor.rgb=hazed(gl_FragColor.rgb,way,cameraPosition.y+way.y); }');
  }; mat.customProgramCacheKey = () => 'air'; return mat;
}
export const solid = (o = {}, hi) => air(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide, ...o }), hi);
const NOISE = `float h21(vec2 p){ uvec2 q=uvec2(ivec2(p))*uvec2(1597334673u,3812015801u); return float(((q.x^q.y)*1597334673u)>>8)/16777216.; }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }`;
export function dome() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 20, 0, TAU, 0, Math.PI * 0.56), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: AIR, vertexShader: 'varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww; }',
    fragmentShader: `varying vec3 d; ${SKY} ${NOISE}
      void main(){ vec3 n=normalize(d), c=skyAt(n); float h=max(n.y,0.); vec2 q=n.xz/(h+.14); q*=vec2(1.,1.5); q+=vec2(time*.006,time*.002);
        float a=vn(q*1.1)*.5+vn(q*2.4+7.)*.28+vn(q*5.1+3.)*.15+vn(q*10.3)*.07; float k=smoothstep(.62-cloud*.34,.86-cloud*.2,a)*smoothstep(.0,.1,h);
        float s=max(dot(n,sun),0.); vec3 lit=mix(mid*.5+low*.12,low+glow*.8,pow(s,3.)*.8+.08); c=mix(c,lit*(1.-.45*smoothstep(.55,.85,a)),k*.72);
        gl_FragColor=vec4(c,1.); #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`.replace('gl_FragColor=vec4(c,1.); #', 'gl_FragColor=vec4(c,1.);\n#') })); m.frustumCulled = false; m.renderOrder = -10; return m;
}
/** Standing water: puddles in the mud, or the sea. It mirrors the sky. */
export function water(w, d, { x = 0, z = 0, y = 0, deep = '#14120f', wave = 0.02, size = 1.3 } = {}) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: { ...AIR, deep: { value: new THREE.Color(deep) }, wave: { value: wave }, size: { value: size } }, vertexShader: 'varying vec3 p; void main(){ p=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }',
    fragmentShader: `varying vec3 p; uniform vec3 deep; uniform float wave,size; ${SKY} ${NOISE}
      void main(){ vec3 way=p-cameraPosition, d=normalize(way); float l=length(way), w=wave/(1.+l*.02); vec2 q=p.xz*size; vec2 g=vec2(vn(q+time*.7)-vn(q*1.7-time*.5+9.),vn(q.yx-time*.6+4.)-vn(q.yx*1.6+time*.4))*w*4.;
        vec3 r=reflect(d,normalize(vec3(g.x,1.,g.y))); r.y=abs(r.y); float f=.05+.95*pow(1.-max(-d.y,0.),4.); vec3 c=mix(deep,skyAt(r),clamp(f+.12,0.,1.)); gl_FragColor=vec4(hazed(c,way,p.y),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })); m.position.set(x, y, z); return m;
}

// --- smoke, mist, sparks, lights in the air ---------------------------------------------------------------------------------------------------
let puffT = null;
const puff = () => { if (puffT) return puffT; const n = 96, d = new Uint8Array(n * n * 4); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i + 0.5) / n * 2 - 1, y = (j + 0.5) / n * 2 - 1, r = Math.hypot(x, y), k = hills(i * 0.09, j * 0.09) * 0.6 + hills(i * 0.2 + 9, j * 0.2) * 0.4, a = step(1, 0.05, r + (k - 0.5) * 0.7) * step(1, 0.8, r), o = (j * n + i) * 4; d[o] = 255 * a; d[o + 1] = 255 * step(1, 0, r) ** 2; d[o + 2] = 0; d[o + 3] = 255; } puffT = new THREE.DataTexture(d, n, n); puffT.magFilter = THREE.LinearFilter; puffT.minFilter = THREE.LinearMipmapLinearFilter; puffT.generateMipmaps = true; puffT.needsUpdate = true; return puffT; };
/**
 * Many soft pictures in one go, each on a course of its own that starts again when it is over.
 * list: { p, v, life, phase, size: [a, b], alpha, color, kind }. kind 0: smoke, 1: light that stays, 2: spark, 3: a flash now and then.
 */
export function soft(list, add = false) {
  const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute('position', q.attributes.position); const n = list.length, A = [0, 1, 2, 3].map(() => new Float32Array(n * 4));
  list.forEach((o, i) => { col.set(o.color || '#fff'); const k = o.power ?? 1; A[0].set([o.p.x, o.p.y, o.p.z, o.phase ?? Math.random()], i * 4); A[1].set([o.v?.x || 0, o.v?.y || 0, o.v?.z || 0, o.life || 10], i * 4); A[2].set([o.size[0], o.size[1] ?? o.size[0], o.alpha ?? 1, o.kind || 0], i * 4); A[3].set([col.r * k, col.g * k, col.b * k, o.wide || 1], i * 4); }); A.forEach((a, i) => g.setAttribute(`a${i}`, new THREE.InstancedBufferAttribute(a, 4))); g.instanceCount = n;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...AIR, map: { value: puff() } }, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, vertexShader: `attribute vec4 a0,a1,a2,a3; uniform float time; varying vec2 uvv; varying vec4 c; varying float kind; varying vec3 way; varying float up;
      void main(){ kind=a2.w; float t=fract(time/a1.w+a0.w), s=mix(a2.x,a2.y,kind<.5?sqrt(t):t); vec3 p=a0.xyz+a1.xyz*t*a1.w; float al=a2.z;
        if(kind<.5) al*=smoothstep(0.,.18,t)*(1.-smoothstep(.45,1.,t)); else if(kind<1.5) al*=.9+.1*sin(time*9.+a0.w*40.)*sin(time*5.3+a0.w*17.); else if(kind<2.5){ p+=vec3(sin(time*1.7+a0.w*50.),0.,cos(time*1.3+a0.w*31.))*.25*t; al*=smoothstep(0.,.1,t)*(1.-t); } else { float k=t*a1.w; al*=step(k,.5)*(exp(-k*9.)+.7*exp(-abs(k-.22)*26.)); }
        float r=a0.w*6.283+(kind<.5?t*(a0.w-.5)*2.4:0.); vec2 q=position.xy*vec2(a3.w,1.); q=kind<.5?vec2(q.x*cos(r)-q.y*sin(r),q.x*sin(r)+q.y*cos(r)):q; if(al<.002) s=0.; vec4 e=viewMatrix*vec4(p,1.); e.xy+=q*s; gl_Position=projectionMatrix*e; uvv=position.xy+.5; c=vec4(a3.rgb,al); way=p-cameraPosition; up=p.y; }`,
    fragmentShader: `varying vec2 uvv; varying vec4 c; varying float kind; varying vec3 way; varying float up; uniform sampler2D map; ${SKY}
      void main(){ vec4 t=texture2D(map,uvv); float a=c.a*(kind<.5?t.r:t.g); if(a<.003) discard; ${add ? 'gl_FragColor=vec4(c.rgb*a,1.);' : 'gl_FragColor=vec4(hazed(c.rgb*(low*.5+mid*.5+glow*.12),way,up),a);'}
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })); m.frustumCulled = false; m.renderOrder = add ? 6 : 5; return m;
}
/** A column of smoke that leans with the wind. */
export const column = (x, y, z, { n = 14, h = 26, wide = 9, wind = 5, color = '#2a2522', alpha = 0.5, life = 26, start = 1.6 } = {}) => Array.from({ length: n }, (_, i) => ({ p: V(x, y, z), v: V((wind / life) * (1 + (i % 3) * 0.3), h / life, 0), life, phase: i / n + (i % 2) * 0.013, size: [start, wide * (0.8 + (i % 4) * 0.12)], alpha, color }));
/** Rain, or snow with `snow`: all the drops in one go, always round the eye. */
export function rain(n = 700, { snow = false, box = 16, color = '#b9c6d4', alpha = 0.3 } = {}) {
  const P = new Float32Array(n * 6), K = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const p = [Math.random(), Math.random(), Math.random()]; P.set([...p, ...p], i * 6); K[i * 2 + 1] = 1; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('end', new THREE.BufferAttribute(K, 1));
  const mat = new THREE.ShaderMaterial({ uniforms: { ...AIR, col: { value: new THREE.Color(color) }, al: { value: alpha }, box: { value: box } }, transparent: true, depthWrite: false, vertexShader: `attribute float end; uniform float time,box; varying float f; void main(){ float v=.8+fract(position.x*91.)*.5; vec3 q=position*vec3(box*1.8,box,box*1.8); vec3 w=${snow ? 'vec3(.9,-1.6,.3)' : 'vec3(1.6,-13.,.8)'}*v; q+=w*time${snow ? '+vec3(sin(time*1.3+position.y*40.),0.,cos(time+position.x*30.))*.5' : ''}; vec3 o=cameraPosition-vec3(box*.9,box*.5,box*.9); q=o+mod(q-o,vec3(box*1.8,box,box*1.8)); ${snow ? '' : 'q-=w*end*.035;'} vec4 e=viewMatrix*vec4(q,1.); f=smoothstep(box,2.,-e.z)*smoothstep(.4,1.6,-e.z); gl_Position=projectionMatrix*e; ${snow ? 'gl_PointSize=clamp(38./-e.z,1.5,7.);' : ''} }`,
    fragmentShader: `varying float f; uniform vec3 col; uniform float al; void main(){ float a=al*f; ${snow ? 'float r=length(gl_PointCoord-.5); a*=smoothstep(.5,.1,r);' : ''} gl_FragColor=vec4(col,a); #include <colorspace_fragment>
 }`.replace('; #include', ';\n#include') }); const m = snow ? new THREE.Points(g, mat) : new THREE.LineSegments(g, mat); m.frustumCulled = false; m.renderOrder = 8; return m;
}
/** The beam of a searchlight. Turn the mesh to aim it. */
export function beam(len = 90, wide = 5, color = '#cfdcf2', power = 0.16) {
  const g = new THREE.PlaneGeometry(1, 1, 4, 24).translate(0, 0.5, 0), m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { c: { value: new THREE.Color(color).multiplyScalar(power) }, L: { value: V(len, wide) } }, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'uniform vec3 L; varying vec2 q; void main(){ vec3 a=(modelViewMatrix*vec4(0.,0.,0.,1.)).xyz, u=normalize((modelViewMatrix*vec4(0.,1.,0.,0.)).xyz), p=a+u*uv.y*L.x, s=normalize(cross(u,p)); q=vec2(position.x*2.,uv.y); p+=s*position.x*mix(.5,L.y,uv.y); gl_Position=projectionMatrix*vec4(p,1.); }', fragmentShader: 'uniform vec3 c; varying vec2 q; void main(){ float a=pow(1.-abs(q.x),1.6)*(1.-q.y)*(1.-q.y)*smoothstep(0.,.02,q.y); gl_FragColor=vec4(c*a,1.); #include <colorspace_fragment>\n }'.replace('; #', ';\n#') })); m.frustumCulled = false; m.renderOrder = 4; return m;
}
export const paint = (o) => { for (const k in o) if (AIR[k]) { if (AIR[k].value.isColor) AIR[k].value.set(o[k][0]).multiplyScalar(o[k][1] ?? 1); else if (AIR[k].value.isVector3) AIR[k].value.set(...o[k]).normalize(); else AIR[k].value = o[k]; } };
/** Gives everything under `root` back to the graphics card. */
export const free = (root) => root.traverse((o) => { o.geometry?.dispose(); for (const m of [o.material].flat()) if (m) { m.map?.dispose?.(); m.dispose?.(); } o.skeleton?.dispose?.(); o.shadow?.dispose?.(); });
