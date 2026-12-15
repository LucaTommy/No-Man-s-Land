import * as THREE from 'three';
import { V, rand, pick, clamp01, lerp } from './math.js';

const SPR = { muzzle: [0, 1, 2, 3, 4], smoke: [5, 6, 7], fire: [8, 9], dirt: [10, 11, 12], burst: [13, 14, 15], star: 16, ring: 19, glow: 18, light: 17 };
const MAX = 1800;

/** Every sprite in one instanced draw. Premultiplied output lets additive and alpha sprites share it. */
class Particles {
  constructor(scene, atlas) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const at = (n) => { const b = new THREE.InstancedBufferAttribute(new Float32Array(MAX * n), n); b.setUsage(THREE.DynamicDrawUsage); return b; };
    this.A = { iPos: at(4), iCol: at(4), iAxis: at(4), iMisc: at(3) };
    for (const k in this.A) g.setAttribute(k, this.A[k]);
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation,
      uniforms: { map: { value: atlas } },
      vertexShader: `
        attribute vec4 iPos; attribute vec4 iCol; attribute vec4 iAxis; attribute vec3 iMisc;   // misc: rotation, sprite, additive
        varying vec2 vUv; varying vec4 vCol; varying float vAdd; varying vec2 vRaw;
        void main(){
          vCol=iCol; vAdd=iMisc.z; vRaw=position.xy+.5;
          float s=iMisc.y; vec2 cell=vec2(mod(s,5.),floor(s/5.+.001));
          vUv=(cell+vec2(vRaw.x,1.-vRaw.y))/vec2(5.,4.); vUv.y=1.-vUv.y;
          vec4 mv; 
          if(iAxis.w>0.){                                  // stretched along a world axis, turned to face the camera
            vec3 c=(modelViewMatrix*vec4(iPos.xyz,1.)).xyz, ax=mat3(modelViewMatrix)*iAxis.xyz;
            vec3 side=normalize(cross(ax,c)+vec3(1e-5));
            mv=vec4(c+side*position.x*iPos.w+ax*(position.y+.5)*iAxis.w,1.);
          } else {
            float a=iMisc.x, cs=cos(a), sn=sin(a); vec2 p=mat2(cs,sn,-sn,cs)*position.xy*iPos.w;
            mv=modelViewMatrix*vec4(iPos.xyz,1.); mv.xy+=p;
          }
          gl_Position=projectionMatrix*mv;
          if(vAdd<.5&&iAxis.w<=0.) vCol.a*=smoothstep(.7,3.4,-mv.z-iPos.w*.35);   // smoke thins out next to the lens
        }`,
      fragmentShader: `
        uniform sampler2D map; varying vec2 vUv; varying vec4 vCol; varying float vAdd; varying vec2 vRaw;
        void main(){
          float a = vAdd>1.5 ? smoothstep(0.,.35,vRaw.x)*smoothstep(1.,.65,vRaw.x)*smoothstep(0.,.8,vRaw.y) : texture2D(map,vUv).a;
          a*=vCol.a; if(a<.003) discard;
          gl_FragColor=vec4(vCol.rgb*a, a*(1.-min(vAdd,1.)));
        }`,
    });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 10; scene.add(this.mesh);
    this.list = [];
  }
  /** o: p, v, life, size [from,to], col, alpha, spr, add(0|1|2=line), rot, spin, drag, g, axis, len, fadeIn, floor */
  add(o) { if (this.list.length >= MAX) this.list.shift(); o.t = 0; o.v = o.v || V(); o.rot = o.rot ?? rand(6.28); this.list.push(o); return o; }
  update(dt, cam) {
    const L = this.list; let w = 0;
    for (let i = 0; i < L.length; i++) {
      const o = L[i];
      if (o.once) { if (o.seen) continue; o.seen = true; L[w++] = o; continue; }
      o.t += dt; if (o.t >= o.life) continue;
      if (o.drag) o.v.multiplyScalar(Math.exp(-o.drag * dt)); if (o.g) o.v.y -= o.g * dt;
      o.p.addScaledVector(o.v, dt);
      if (o.floor && o.p.y < 0.02) { o.p.y = 0.02; o.v.y *= -0.35; o.v.x *= 0.6; o.v.z *= 0.6; }
      L[w++] = o;
    }
    L.length = w;
    for (const o of L) o.d = o.p.distanceToSquared(cam);
    L.sort((x, y) => y.d - x.d);
    const { iPos, iCol, iAxis, iMisc } = this.A;
    L.forEach((o, i) => {
      const k = o.t / o.life, s = lerp(o.size[0], o.size[1], 1 - (1 - k) * (1 - k));
      const al = (o.alpha ?? 1) * (o.hold ? clamp01((1 - k) / (1 - o.hold)) : 1 - k) * (o.fadeIn ? clamp01(k / o.fadeIn) : 1);
      iPos.setXYZW(i, o.p.x, o.p.y, o.p.z, s); iCol.setXYZW(i, o.col[0], o.col[1], o.col[2], al);
      if (o.streak) { const l = Math.max(0.001, o.v.length()), q = o.streak * l; iAxis.setXYZW(i, o.v.x / l, o.v.y / l, o.v.z / l, q); }
      else if (o.axis) iAxis.setXYZW(i, o.axis.x, o.axis.y, o.axis.z, o.len); else iAxis.setXYZW(i, 0, 0, 0, 0);
      iMisc.setXYZ(i, o.rot + (o.spin || 0) * o.t, o.spr || 0, o.add || 0);
    });
    for (const k in this.A) { this.A[k].needsUpdate = true; }
    this.mesh.geometry.instanceCount = L.length;
  }
}

/** Ring buffer of surface decals drawn as one instanced mesh; parent it to anything that moves. */
class Decals {
  constructor(parent, tex, max, offset) {
    const m = new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: offset, polygonOffsetUnits: offset });
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), m, max); this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.receiveShadow = true;
    this.max = max; this.i = 0; parent.add(this.mesh); this.o = new THREE.Object3D();
  }
  add(worldPos, worldNormal, size) {
    const par = this.mesh.parent; this.o.position.copy(par.worldToLocal(worldPos.clone()));
    const n = worldNormal.clone().applyQuaternion(par.getWorldQuaternion(new THREE.Quaternion()).invert());
    this.o.position.addScaledVector(n, 0.003 + Math.random() * 0.002);
    this.o.quaternion.setFromUnitVectors(V(0, 0, 1), n); this.o.rotateZ(rand(6.28)); this.o.scale.setScalar(size); this.o.updateMatrix();
    this.mesh.setMatrixAt(this.i, this.o.matrix); this.mesh.instanceMatrix.needsUpdate = true;
    this.i = (this.i + 1) % this.max; this.mesh.count = Math.min(this.max, Math.max(this.mesh.count, this.i || this.max));
  }
  clear() { this.mesh.count = 0; this.i = 0; }
}

function holeTexture(kind) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  const blob = (r, col, jag) => { x.fillStyle = col; x.beginPath(); for (let i = 0; i <= 40; i++) { const a = (i / 40) * 6.283, q = r * (1 - jag * Math.random()); x.lineTo(64 + Math.cos(a) * q, 64 + Math.sin(a) * q); } x.fill(); };
  if (kind === 'blood') { for (let i = 0; i < 16; i++) { const a = rand(6.28), r = rand(20, 56), q = rand(2, 8); x.fillStyle = 'rgba(84,12,10,.9)'; x.beginPath(); x.arc(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, q, 0, 7); x.fill(); } blob(30, 'rgba(84,12,10,.92)', 0.45); blob(20, 'rgba(62,7,7,.9)', 0.4); }
  if (kind === 'ground') { const g = x.createRadialGradient(64, 64, 4, 64, 64, 60); g.addColorStop(0, 'rgba(18,17,17,.95)'); g.addColorStop(0.3, 'rgba(40,38,38,.8)'); g.addColorStop(1, 'rgba(40,38,38,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); blob(18, 'rgba(10,10,10,1)', 0.3); }
  if (kind === 'scorch') { for (let i = 0; i < 130; i++) { const a = rand(6.28), r = rand(8, 60), w = rand(2, 7); x.strokeStyle = `rgba(14,12,11,${rand(0.1, 0.35)})`; x.lineWidth = w; x.beginPath(); x.moveTo(64, 64); x.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); x.stroke(); } const g = x.createRadialGradient(64, 64, 0, 64, 64, 46); g.addColorStop(0, 'rgba(10,9,8,.9)'); g.addColorStop(1, 'rgba(10,9,8,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export class FX {
  constructor(scene, atlas, shells, audio) {
    this.scene = scene; this.audio = audio; this.P = new Particles(scene, atlas); this.shake = 0;
    this.flashLight = new THREE.PointLight(0xffb066, 0, 6.5, 1.6); scene.add(this.flashLight);
    this.boomLight = new THREE.PointLight(0xff8a3c, 0, 45, 1.6); scene.add(this.boomLight);
    this.blood = new Decals(scene, holeTexture('blood'), 90, -3);
    this.pits = new Decals(scene, holeTexture('ground'), 160, -3);
    this.scorch = new Decals(scene, holeTexture('scorch'), 12, -2);
    this.tracers = []; this.rockets = []; this.delayed = [];
    this.shells = []; this.kinds = shells; this.debris = [];
  }

  after(t, fn) { this.delayed.push({ t, fn }); }

  muzzle(pos, dir, def, vel) {
    const s = def.flash, A = (o) => this.P.add(o), base = vel.clone();
    const hot = [9, 5.2, 2.2], mid = [5, 2.1, 0.55];
    A({ p: pos.clone().addScaledVector(dir, -0.02), v: base.clone(), life: 0.055, size: [0.2 * s, 0.26 * s], col: hot, spr: pick(SPR.muzzle), add: 1, axis: dir.clone(), len: rand(0.42, 0.62) * s });
    A({ p: pos.clone().addScaledVector(dir, 0.05), v: base.clone(), life: 0.05, size: [0.34 * s, 0.5 * s], col: mid, spr: pick(SPR.burst), add: 1 });
    A({ p: pos.clone().addScaledVector(dir, 0.04), v: base.clone(), life: 0.04, size: [0.5 * s, 0.3 * s], col: [3, 1.7, 0.8], spr: SPR.star, add: 1 });
    A({ p: pos.clone(), v: base.clone(), life: 0.07, size: [0.9 * s, 1.2 * s], col: [0.9, 0.36, 0.1], spr: SPR.glow, add: 1, alpha: 0.5 });
    const n = Math.round(2 * s + (def.pellets ? 5 : 0) + (def.smoke || 0) * 3);
    for (let i = 0; i < n; i++) A({ p: pos.clone().addScaledVector(dir, rand(0.05, 0.25)), v: dir.clone().multiplyScalar(rand(0.6, 3.2) * s).add(V(rand(-0.3, 0.3), rand(0, 0.4), rand(-0.3, 0.3))), life: rand(0.45, 1.1) * (def.smoke ? 1.6 : 1), size: [0.07 * s, rand(0.35, 0.75) * s], col: [0.62, 0.6, 0.58], alpha: def.smoke ? 0.3 : 0.16, spr: pick(SPR.smoke), drag: 3.5, g: -0.25, spin: rand(-1, 1), fadeIn: 0.08 });
    for (let i = 0; i < 3 + s * 3; i++) A({ p: pos.clone(), v: dir.clone().multiplyScalar(rand(6, 16)).add(V(rand(-2, 2), rand(-1.5, 2), rand(-2, 2))), life: rand(0.05, 0.16), size: [0.012, 0.006], col: [8, 4, 1.3], add: 2, streak: 0.025, drag: 4 });
    this.flashLight.position.copy(pos).addScaledVector(dir, 0.25); this.flashLight.intensity = Math.max(this.flashLight.intensity, 5.5 * s);
  }

  wisp(pos, heat) { this.P.add({ p: pos.clone(), v: V(rand(-0.05, 0.05), rand(0.25, 0.5), rand(-0.05, 0.05)), life: rand(0.9, 1.6), size: [0.02, rand(0.14, 0.26)], col: [0.7, 0.69, 0.68], alpha: 0.16 * heat, spr: pick(SPR.smoke), drag: 0.6, spin: rand(-1, 1), fadeIn: 0.2 }); }

  backblast(pos, dir) {
    for (let i = 0; i < 26; i++) this.P.add({ p: pos.clone(), v: dir.clone().multiplyScalar(rand(3, 13)).add(V(rand(-1.3, 1.3), rand(-0.6, 1.6), rand(-1.3, 1.3))), life: rand(0.5, 1.2), size: [0.15, rand(0.7, 1.4)], col: [0.72, 0.69, 0.65], alpha: 0.3, spr: pick(SPR.smoke), drag: 3.2, g: -0.15, spin: rand(-1, 1), fadeIn: 0.05 });
    this.P.add({ p: pos.clone(), life: 0.09, size: [0.4, 0.6], col: [7, 3, 0.9], spr: pick(SPR.muzzle), add: 1, axis: dir.clone(), len: 1.5 });
  }

  tracer(from, to, w = 1) {
    const d = to.clone().sub(from), len = d.length(); if (len < 1.2) return 0; d.normalize();
    const speed = 260; this.tracers.push({ from: from.clone(), d, len, x: rand(0, 1.5), speed, w }); return len / speed;
  }

  shell(kind, pos, vel, scale, quat) {
    const proto = this.kinds[kind]; if (!proto) return;
    let s = this.shells.length >= 70 ? this.shells.shift() : null; if (s) this.scene.remove(s.o);
    const o = proto.clone(); o.scale.setScalar(scale); o.position.copy(pos); if (quat) o.quaternion.copy(quat); this.scene.add(o);
    s = { o, v: vel, w: V(rand(-28, 28), rand(-18, 18), rand(-28, 28)), r: 0.011 * scale, rest: false, t: 0, kind, hits: 0 };
    this.shells.push(s);
  }

  drop(node, worldVel, spin, r = 0.03) {                // physical copy of a magazine
    const o = node.clone(); node.updateWorldMatrix(true, false); node.matrixWorld.decompose(o.position, o.quaternion, o.scale); o.visible = true;
    this.scene.add(o); if (this.debris.length > 16) this.scene.remove(this.debris.shift().o);
    this.debris.push({ o, v: worldVel, w: spin, r, rest: false, t: 0, mag: true, hits: 0 });
  }

  stepBody(b, dt) {
    if (b.rest) return; b.t += dt; b.v.y -= 9.8 * dt; b.o.position.addScaledVector(b.v, dt);
    const l = b.w.length(); if (l > 0.01) b.o.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(b.w.clone().divideScalar(l), l * dt));
    if (b.o.position.y < b.r && b.v.y < 0) {
      b.o.position.y = b.r; const hit = -b.v.y; b.v.y = hit > 0.5 ? hit * (b.mag ? 0.22 : 0.42) : 0; b.v.x *= 0.6; b.v.z *= 0.6; b.w.multiplyScalar(b.mag ? 0.3 : 0.55);
      if (hit > 0.7 && b.hits++ < (b.mag ? 2 : 1)) this.audio.play(b.mag ? 'mag_drop' : b.kind === 'shotgun' ? 'shotgun_shell_drop' : 'shell_drop', { vol: Math.min(1, hit / 2), at: b.o.position });
      if (hit < 0.55) {                                  // come to rest lying on its side
        b.rest = true; const long = V(0, b.mag ? 0 : 1, b.mag ? 1 : 0), ax = b.mag ? V(1, 0, 0) : long; const u = ax.applyQuaternion(b.o.quaternion);
        const want = b.mag ? V(0, Math.sign(u.y) || 1, 0) : V(u.x, 0, u.z).normalize(); if (want.lengthSq() > 0.1) b.o.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(u, want));
        if (b.mag) b.o.position.y = 0.014;
      }
    }
  }

  hitWall(p, n, dir, power = 1, metal = false) {
    const k = Math.min(1.8, power), out = n.clone().lerp(dir.clone().negate(), 0.3).normalize(); this.pits.add(p, n, 0.11 * k);
    this.sparks(p, out, (metal ? 9 : 4) * k); this.P.add({ p: p.clone().addScaledVector(n, 0.03), life: 0.05, size: [0.12, 0.26 * k], col: [3, 1.8, 0.8], spr: pick(SPR.burst), add: 1 });
    if (!metal) for (let i = 0; i < 4 * k; i++) this.P.add({ p: p.clone().addScaledVector(n, 0.05), v: out.clone().multiplyScalar(rand(0.5, 2)).add(V(rand(-0.4, 0.4), rand(0, 0.8), rand(-0.4, 0.4))), life: rand(0.35, 0.9), size: [0.08, rand(0.3, 0.6) * k], col: [0.64, 0.6, 0.55], alpha: 0.32, spr: pick(SPR.smoke), drag: 4, spin: rand(-1.5, 1.5) });
    for (let i = 0; i < 5 * k; i++) this.P.add({ p: p.clone(), v: out.clone().multiplyScalar(rand(1, 4)).add(V(rand(-1.4, 1.4), rand(0, 2.2), rand(-1.4, 1.4))), life: rand(0.4, 0.9), size: [rand(0.012, 0.024), 0.008], col: [0.42, 0.39, 0.36], add: 0, spr: SPR.glow, hold: 0.7, streak: 0.02, g: 9, drag: 1.2, floor: true });
  }

  hitBody(p, dir, power = 1) {
    const k = Math.min(2, power), red = [0.34, 0.035, 0.025];
    for (let i = 0; i < 4 * k; i++) this.P.add({ p: p.clone(), v: dir.clone().multiplyScalar(rand(0.4, 2.4)).add(V(rand(-0.7, 0.7), rand(0, 0.9), rand(-0.7, 0.7))), life: rand(0.2, 0.5), size: [0.07, rand(0.22, 0.42) * k], col: red, alpha: 0.5, spr: pick(SPR.smoke), drag: 5, g: 1.5 });
    for (let i = 0; i < 8 * k; i++) this.P.add({ p: p.clone(), v: dir.clone().multiplyScalar(rand(1, 5)).add(V(rand(-1.5, 1.5), rand(0, 2.2), rand(-1.5, 1.5))), life: rand(0.35, 0.8), size: [rand(0.018, 0.034), 0.012], col: red, spr: SPR.glow, hold: 0.8, streak: rand(0.02, 0.04), g: 10, drag: 1 });
    if (Math.random() < 0.6) this.blood.add(V(p.x + dir.x * rand(0.3, 1.3), 0, p.z + dir.z * rand(0.3, 1.3)), V(0, 1, 0), rand(0.25, 0.6) * k);
  }

  /** One puff of a standing smoke screen; called every few frames while the cloud lives. */
  screen(c, k) { const a = rand(6.28), r = Math.sqrt(Math.random()) * c.r * 0.8; this.P.add({ p: V(c.x + Math.cos(a) * r, rand(0.3, 1.9), c.z + Math.sin(a) * r), v: V(Math.cos(a) * 0.25, rand(0.02, 0.16), Math.sin(a) * 0.25), life: rand(2.2, 3.4), size: [1.1, rand(2.4, 3.4)], col: pick([[0.74, 0.74, 0.73], [0.66, 0.67, 0.67], [0.82, 0.81, 0.79]]), alpha: 0.5 * k, spr: pick(SPR.smoke), drag: 0.4, spin: rand(-0.25, 0.25), fadeIn: 0.25 }); }
  /** One tongue of a burning patch. */
  flame(x, z) {
    this.P.add({ p: V(x + rand(-0.3, 0.3), rand(0.15, 0.35), z + rand(-0.3, 0.3)), v: V(rand(-0.15, 0.15), rand(0.7, 1.7), rand(-0.15, 0.15)), life: rand(0.4, 0.8), size: [rand(0.75, 1.15), 0.3], col: pick([[1.5, 0.42, 0.05], [1.9, 0.8, 0.14], [1.15, 0.22, 0.03]]), spr: pick(SPR.fire), add: 0.25, alpha: 0.95, spin: rand(-2, 2), fadeIn: 0.15 });
    if (Math.random() < 0.16) this.P.add({ p: V(x, 0.9, z), v: V(rand(-0.2, 0.2), rand(0.8, 1.4), rand(-0.2, 0.2)), life: rand(0.9, 1.8), size: [0.4, rand(1, 1.6)], col: [0.16, 0.14, 0.13], alpha: 0.32, spr: pick(SPR.smoke), spin: rand(-1, 1), fadeIn: 0.2 });
  }
  burnMark(x, z) { this.scorch.add(V(x, 0, z), V(0, 1, 0), rand(1.6, 2.4)); }
  stunFlash(p) {
    this.P.add({ p: p.clone().setY(0.6), life: 0.16, size: [1, 3], col: [2, 2, 2.2], spr: SPR.glow, add: 1 }); this.P.add({ p: p.clone().setY(0.6), life: 0.35, size: [0.5, 9], col: [1, 1, 1.1], spr: SPR.ring, add: 1, alpha: 0.5 });
    this.sparks(p.clone().setY(0.3), V(0, 1, 0), 26); for (let i = 0; i < 10; i++) this.P.add({ p: p.clone().setY(0.3), v: V(rand(-1.6, 1.6), rand(0.2, 1), rand(-1.6, 1.6)), life: rand(0.7, 1.5), size: [0.3, rand(0.9, 1.4)], col: [0.8, 0.8, 0.8], alpha: 0.3, spr: pick(SPR.smoke), drag: 3 });
    this.boomLight.position.copy(p).setY(1.6); this.boomLight.color.set(0xdfe8ff); this.boomLight.intensity = 50;
  }

  sparks(p, n, count) { for (let i = 0; i < count; i++) this.P.add({ p: p.clone(), v: n.clone().multiplyScalar(rand(2, 7)).add(V(rand(-3, 3), rand(0, 4), rand(-3, 3))), life: rand(0.12, 0.4), size: [0.014, 0.004], col: [9, 4.6, 1.4], add: 2, streak: 0.028, g: 9, drag: 1.5, floor: true }); }

  hitGround(p, dir, power = 1) {
    const k = Math.min(2, power), n = V(0, 1, 0); this.pits.add(p, n, 0.12 * k);
    const ref = dir.clone(); ref.y = Math.abs(ref.y); this.sparks(p.clone().setY(0.03), n.clone().lerp(ref, 0.5), 4 + 3 * k);
    this.P.add({ p: p.clone().setY(0.0), life: 0.22, size: [0.1, 0.16 * k], col: [0.5, 0.48, 0.45], alpha: 0.6, spr: pick(SPR.dirt), axis: V(rand(-0.2, 0.2), 1, rand(-0.2, 0.2)).normalize(), len: 0.5 * k });
    for (let i = 0; i < 4 * k; i++) this.P.add({ p: p.clone().setY(0.05), v: V(rand(-0.6, 0.6), rand(0.6, 2.4) * k, rand(-0.6, 0.6)).addScaledVector(ref, 0.6), life: rand(0.4, 1), size: [0.08, rand(0.3, 0.65) * k], col: [0.58, 0.55, 0.51], alpha: 0.32, spr: pick(SPR.smoke), drag: 4, spin: rand(-1.5, 1.5) });
  }

  explode(p) {
    const at = p.clone(); at.y = Math.max(0.25, at.y); this.scorch.add(V(p.x, 0, p.z), V(0, 1, 0), rand(4.2, 5));
    const A = (o) => this.P.add(o);
    A({ p: at.clone(), life: 0.12, size: [1.6, 3.4], col: [2.2, 1.3, 0.6], spr: SPR.glow, add: 1 });
    A({ p: at.clone(), life: 0.16, size: [1.2, 4], col: [1.9, 0.8, 0.25], spr: 15, add: 1 });
    A({ p: at.clone(), life: 0.3, size: [0.6, 8.5], col: [1.6, 1.2, 0.8], spr: SPR.ring, add: 1, alpha: 0.5 });
    for (let i = 0; i < 26; i++) { const d = V(rand(-1, 1), rand(-0.2, 1.2), rand(-1, 1)).normalize(); A({ p: at.clone().addScaledVector(d, rand(0.4)), v: d.multiplyScalar(rand(2, 8)), life: rand(0.25, 0.7), size: [0.7, rand(1.4, 2.8)], col: pick([[1.15, 0.36, 0.06], [0.8, 0.2, 0.03], [1.5, 0.62, 0.14]]), spr: pick(SPR.fire), add: 1, drag: 5, spin: rand(-2, 2) }); }
    for (let i = 0; i < 34; i++) { const d = V(rand(-1, 1), rand(0, 1.1), rand(-1, 1)).normalize(); A({ p: at.clone().addScaledVector(d, rand(0.8)), v: d.multiplyScalar(rand(1.5, 6)).add(V(0, rand(0.5, 2), 0)), life: rand(1.4, 3.6), size: [0.8, rand(2.4, 4.6)], col: pick([[0.16, 0.145, 0.13], [0.24, 0.22, 0.2], [0.34, 0.31, 0.28]]), alpha: 0.5, spr: pick(SPR.smoke), drag: 2.6, g: -0.5, spin: rand(-0.6, 0.6), fadeIn: 0.1 }); }
    for (let i = 0; i < 22; i++) { const a = (i / 22) * 6.283; A({ p: V(at.x, 0.15, at.z), v: V(Math.cos(a), 0.06, Math.sin(a)).multiplyScalar(rand(7, 12)), life: rand(0.6, 1.3), size: [0.4, rand(1.4, 2.2)], col: [0.56, 0.52, 0.47], alpha: 0.35, spr: pick(SPR.smoke), drag: 4.2, spin: rand(-1, 1) }); }
    for (let i = 0; i < 60; i++) { const d = V(rand(-1, 1), rand(0.1, 1.3), rand(-1, 1)).normalize(); A({ p: at.clone(), v: d.multiplyScalar(rand(6, 20)), life: rand(0.4, 1.4), size: [0.03, 0.01], col: [9, 4, 1], add: 2, streak: 0.03, g: 11, drag: 1.1, floor: true }); }
    this.boomLight.position.copy(at).setY(at.y + 0.8); this.boomLight.color.set(0xff8a3c); this.boomLight.intensity = 55;
  }

  rocket(node, pos, dir, onBoom) { const o = node.clone(); o.visible = true; o.position.copy(pos); this.scene.add(o); this.rockets.push({ o, p: pos.clone(), d: dir.clone(), v: 14, t: 0, onBoom, acc: 0 }); }

  update(dt, cam, collide) {
    for (let i = this.delayed.length - 1; i >= 0; i--) { const d = this.delayed[i]; d.t -= dt; if (d.t <= 0) { this.delayed.splice(i, 1); d.fn(); } }
    this.flashLight.intensity *= Math.exp(-26 * dt); if (this.flashLight.intensity < 0.05) this.flashLight.intensity = 0;
    this.boomLight.intensity *= Math.exp(-7 * dt); if (this.boomLight.intensity < 0.05) this.boomLight.intensity = 0;
    this.tracers = this.tracers.filter((t) => {
      const tail = t.x, head = Math.min(t.len, t.x + 5.5); if (tail >= t.len) return false;
      this.P.add({ p: t.from.clone().addScaledVector(t.d, tail), once: true, life: 1, size: [0.034 * t.w, 0.034 * t.w], col: [7, 3.9, 1.5], alpha: 0.95, add: 2, axis: t.d, len: head - tail });
      t.x += t.speed * dt; return true;
    });
    for (const s of this.shells) { this.stepBody(s, dt); if (!s.rest && s.t < 0.35 && Math.random() < dt * 30) this.P.add({ p: s.o.position.clone(), v: V(0, 0.2, 0), life: 0.35, size: [0.012, 0.07], col: [0.7, 0.7, 0.7], alpha: 0.12, spr: 5 }); }
    for (const s of this.debris) this.stepBody(s, dt);
    this.rockets = this.rockets.filter((r) => {
      r.t += dt; r.v = Math.min(75, r.v + 130 * dt); const step = r.v * dt; r.d.y -= 0.02 * dt; r.d.normalize();
      const hit = collide(r.p, r.d, step + 0.3); const go = hit ? Math.max(0, hit.distance) : step; r.p.addScaledVector(r.d, go);
      r.o.position.copy(r.p); r.o.quaternion.setFromUnitVectors(V(0, 0, -1), r.d); r.o.rotateZ(r.t * 14);
      const tail = r.p.clone().addScaledVector(r.d, -0.05);
      this.P.add({ p: tail.clone(), life: 0.05, size: [0.28, 0.2], col: [8, 3.6, 1.1], spr: pick(SPR.muzzle), add: 1, axis: r.d.clone().negate(), len: rand(0.7, 1.2) });
      r.acc += go; while (r.acc > 0.3) { r.acc -= 0.3; this.P.add({ p: tail.clone().addScaledVector(r.d, -r.acc), v: V(rand(-0.4, 0.4), rand(-0.2, 0.5), rand(-0.4, 0.4)).addScaledVector(r.d, -1.5), life: rand(1.2, 2.6), size: [0.16, rand(0.7, 1.2)], col: [0.78, 0.76, 0.74], alpha: 0.34, spr: pick(SPR.smoke), drag: 1.5, g: -0.08, spin: rand(-1, 1) }); }
      if (hit || r.t > 4) { this.scene.remove(r.o); r.onBoom(r.p.clone(), hit); return false; }
      return true;
    });
    this.P.update(dt, cam.position);
  }
}
