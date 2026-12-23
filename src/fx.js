import * as THREE from 'three';
import { Air } from './look.js';
import { terrain } from './ground.js';
import { V, rand, pick, clamp01 } from './math.js';
import { Blood } from './gore.js';

const SPR = { muzzle: [0, 1, 2, 3, 4], smoke: [5, 6, 7], fire: [8, 9], dirt: [10, 11, 12], burst: [13, 14, 15], star: 16, ring: 19, glow: 18, light: 17 };
const MAX = 4200, HOT = [7, 3.4, 1.1];

/** One instanced draw of sprites. Premultiplied output lets additive and alpha sprites share it. `soft`: drawn into the small smoke picture, which has no depth of its own. */
const sprites = (atlas, ambient, max, soft) => {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const at = (n) => { const b = new THREE.InstancedBufferAttribute(new Float32Array(max * n), n); b.setUsage(THREE.DynamicDrawUsage); return b; };
  const A = { iPos: at(4), iCol: at(4), iAxis: at(4), iMisc: at(3) }; for (const k in A) g.setAttribute(k, A[k]);
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: !soft, fog: false, defines: soft ? { SOFT: 1 } : {},
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation,
    uniforms: { map: { value: atlas }, ambient, sceneD: { value: null }, texel: { value: new THREE.Vector2() }, lens: { value: new THREE.Vector2() } },
    vertexShader: `
        attribute vec4 iPos; attribute vec4 iCol; attribute vec4 iAxis; attribute vec3 iMisc;   // misc: rotation, sprite, additive
        uniform vec3 ambient; varying vec2 vUv; varying vec4 vCol; varying float vAdd; varying vec2 vRaw;
        void main(){
          vCol=iCol; vCol.rgb*=mix(ambient,vec3(1.),min(1.,iMisc.z*5.));             // smoke and dust are only as bright as the air around them
          vAdd=iMisc.z; vRaw=position.xy+.5;
          float s=iMisc.y; vec2 cell=vec2(mod(s,5.),floor(s/5.+.001));
          vUv=(cell+vec2(vRaw.x,1.-vRaw.y))/vec2(5.,4.); vUv.y=1.-vUv.y;
          vec4 mv;
          if(iAxis.w>0.){                                  // stretched along a world axis, turned to face the camera
            vec3 c=(modelViewMatrix*vec4(iPos.xyz,1.)).xyz, ax=mat3(modelViewMatrix)*iAxis.xyz;
            vec3 side=normalize(cross(c,ax)+vec3(1e-5));          // this way round it faces the lens
            mv=vec4(c+side*position.x*iPos.w+ax*(position.y+.5)*iAxis.w,1.);
          } else {
            float a=iMisc.x, cs=cos(a), sn=sin(a); vec2 p=mat2(cs,sn,-sn,cs)*position.xy*iPos.w;
            mv=modelViewMatrix*vec4(iPos.xyz,1.); mv.xy+=p;
          }
          gl_Position=projectionMatrix*mv;
          if(iAxis.w<=0.){ vec4 q=projectionMatrix*vec4(0.,0.,mv.z+min(iPos.w*.55,vAdd>.5?6.:1.6),1.); gl_Position.z=q.z/q.w*gl_Position.w; }   // pulled towards the lens, so a cloud is not sliced off by the ground
          if(vAdd<.5&&iAxis.w<=0.) vCol.a*=smoothstep(.7,3.4,-mv.z-iPos.w*.35);   // smoke thins out next to the lens
        }`,
    fragmentShader: `
        uniform sampler2D map, sceneD; uniform vec2 texel, lens; varying vec2 vUv; varying vec4 vCol; varying float vAdd; varying vec2 vRaw;
        void main(){
          float a=vCol.a;
          #ifdef SOFT
            float d=lens.y/(texture2D(sceneD,gl_FragCoord.xy*texel).r*2.-1.+lens.x)-lens.y/(gl_FragCoord.z*2.-1.+lens.x);      // metres from here to what is behind it
            if(d<=0.) discard; a*=min(1.,d*2.5);                                    // thins out where it touches something, so the small picture shows no steps
          #endif
          a *= vAdd>2.5 ? smoothstep(0.,.5,vRaw.x)*smoothstep(1.,.5,vRaw.x) : vAdd>1.5 ? smoothstep(0.,.35,vRaw.x)*smoothstep(1.,.65,vRaw.x)*smoothstep(0.,.8,vRaw.y) : texture2D(map,vUv).a;
          if(a<.003) discard;
          gl_FragColor=vec4(vCol.rgb*a, a*(1.-min(vAdd,1.)));
        }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 10; g.instanceCount = 0; return { mesh, A };
};

const near = new THREE.Frustum(), eyeM = new THREE.Matrix4(), ball = new THREE.Sphere(), lap = new THREE.Vector2(), was = new THREE.Color();

/** One sprite. All of them hold the same fields in the same order, whoever made them: the computer goes through thousands of these every frame, and that is several times faster than guessing what each one has. */
class Puff {
  constructor(o) {
    this.p = o.p; this.v = o.v || V(); this.t = 0; this.life = o.life; this.s0 = o.size[0]; this.s1 = o.size[1] - o.size[0]; const c = o.col; this.r = c[0]; this.g = c[1]; this.b = c[2]; this.alpha = o.alpha ?? 1; this.spr = o.spr || 0; this.add = o.add || 0; this.rot = o.rot ?? rand(6.28); this.spin = o.spin || 0;
    this.drag = o.drag || 0; this.fall = o.g || 0; this.axis = o.axis || null; this.len = o.len || 0; this.fadeIn = o.fadeIn || 0; this.hold = o.hold || 0; this.streak = o.streak || 0; this.floor = !!o.floor; this.once = !!o.once; this.seen = false; this.sharp = o.sharp; this.d = 0;
  }
}

/**
 * Everything that flies about. Bullets and sparks are thin and stay sharp: they are drawn with the scene. Smoke, dust and fire are blurred
 * anyway, and dozens of them lie on top of each other: they go into a picture of half the size (a quarter of the work), which the air pass
 * lays over the scene.
 */
class Particles {
  constructor(scene, atlas) {
    this.ambient = { value: new THREE.Color(1, 1, 1) }; this.fine = sprites(atlas, this.ambient, MAX, false); this.soft = sprites(atlas, this.ambient, MAX, true); scene.add(this.fine.mesh);
    this.cloud = new THREE.Scene(); this.cloud.add(this.soft.mesh); this.half = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }); this.list = []; this.many = 0;
    Air.smoke = (renderer, camera, depth) => this.paint(renderer, camera, depth);
  }
  /**
   * o: p, v, life, size [from,to], col, alpha, spr, add(0|1|2=line), rot, spin, drag, g, axis, len, fadeIn, floor, keep.
   * The more smoke there already is, the less another puff shows: then some are left out. `keep`: never, somebody hides behind it.
   */
  add(o) {
    const big = Math.max(o.size[0], o.size[1]), n = this.list.length; o.sharp = o.add >= 2 || !!o.streak || (o.add >= 1 && big < 0.6);
    if (!o.keep && !o.sharp && !o.add && this.many > 700 && Math.random() < Math.min(0.65, (this.many - 700) / 1800)) return o;
    if (n >= MAX) { if (!o.keep) return o; this.list.shift(); }
    this.list.push(new Puff(o)); return o;
  }
  update(dt, cam) {
    const L = this.list, C = cam.position; let w = 0, many = 0;
    for (let i = 0; i < L.length; i++) {
      const o = L[i], p = o.p, v = o.v;
      if (o.once) { if (o.seen) continue; o.seen = true; }
      else {
        o.t += dt; if (o.t >= o.life) continue; if (o.drag) v.multiplyScalar(Math.exp(-o.drag * dt)); if (o.fall) v.y -= o.fall * dt; p.x += v.x * dt; p.y += v.y * dt; p.z += v.z * dt;
        if (o.floor && p.y < terrain.high) { const gy = terrain.at(p.x, p.z) + 0.02; if (p.y < gy) { p.y = gy; v.y *= -0.35; v.x *= 0.6; v.z *= 0.6; } }
        if (!o.sharp) many++;
      }
      const x = p.x - C.x, y = p.y - C.y, z = p.z - C.z; o.d = x * x + y * y + z * z; L[w++] = o;
    }
    L.length = w; this.many = many; if ((this.beat = !this.beat)) L.sort((x, y) => y.d - x.d);                 // the far ones first; the order hardly changes from one frame to the next
    // Only what the lens can see is sent to the graphics card, with some room because the camera still moves after this.
    cam.updateMatrixWorld(); near.setFromProjectionMatrix(eyeM.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); let a = 0, b = 0; const F = this.fine.A, S = this.soft.A;
    for (let i = 0; i < w; i++) {
      const o = L[i], k = o.t / o.life, s = o.s0 + o.s1 * (1 - (1 - k) * (1 - k)); ball.center.copy(o.p); ball.radius = s * 0.75 + o.len + 2.5; if (!near.intersectsSphere(ball)) continue;
      const T = o.sharp ? F : S, n = o.sharp ? a++ : b++, j = n * 4, P = T.iPos.array, c = T.iCol.array, X = T.iAxis.array, M = T.iMisc.array;
      P[j] = o.p.x; P[j + 1] = o.p.y; P[j + 2] = o.p.z; P[j + 3] = s; c[j] = o.r; c[j + 1] = o.g; c[j + 2] = o.b; c[j + 3] = o.alpha * (o.hold ? clamp01((1 - k) / (1 - o.hold)) : 1 - k) * (o.fadeIn ? clamp01(k / o.fadeIn) : 1);
      if (o.streak) { const v = o.v, l = Math.max(0.001, v.length()); X[j] = v.x / l; X[j + 1] = v.y / l; X[j + 2] = v.z / l; X[j + 3] = o.streak * l; }
      else if (o.axis) { X[j] = o.axis.x; X[j + 1] = o.axis.y; X[j + 2] = o.axis.z; X[j + 3] = o.len; } else X[j + 3] = 0;
      M[n * 3] = o.rot + o.spin * o.t; M[n * 3 + 1] = o.spr; M[n * 3 + 2] = o.add;
    }
    this.send(this.fine, a); this.send(this.soft, b);
  }
  send(D, n) { D.mesh.geometry.instanceCount = n; if (n) for (const k in D.A) { const t = D.A[k]; t.clearUpdateRanges(); t.addUpdateRange(0, n * t.itemSize); t.needsUpdate = true; } }
  /** The small picture of all the smoke, or null when there is none. `depth`: how far away the scene is, pixel by pixel. */
  paint(renderer, camera, depth) {
    const M = this.soft.mesh, n = M.geometry.instanceCount; if ((!n && this.ready) || !depth) return null; this.ready = true;
    renderer.getDrawingBufferSize(lap); const w = Math.max(1, lap.x >> 1), h = Math.max(1, lap.y >> 1), H = this.half; if (H.width !== w || H.height !== h) H.setSize(w, h);
    const u = M.material.uniforms, E = camera.projectionMatrix.elements; u.sceneD.value = depth; u.texel.value.set(1 / w, 1 / h); u.lens.value.set(E[10], E[14]);
    const auto = renderer.autoClear, shade = renderer.shadowMap.autoUpdate, alpha = renderer.getClearAlpha(); renderer.getClearColor(was); renderer.autoClear = false; renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(H); renderer.setClearColor(0, 0); renderer.clear(true, false, false);
    renderer.render(this.cloud, camera); renderer.setClearColor(was, alpha); renderer.autoClear = auto; renderer.shadowMap.autoUpdate = shade; return H.texture;
  }
}

/** Ring buffer of surface decals drawn as one instanced mesh; parent it to anything that moves. */
class Decals {
  constructor(parent, tex, max, offset) {
    const m = new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: offset, polygonOffsetUnits: offset });
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), m, max); this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.receiveShadow = true;
    this.max = max; this.i = 0; parent.add(this.mesh); this.o = new THREE.Object3D();
  }
  /** `secs`: it spreads to its full size over this time. */
  add(worldPos, worldNormal, size, secs = 0) {
    const par = this.mesh.parent; this.o.position.copy(par.worldToLocal(worldPos.clone()));
    const n = worldNormal.clone().applyQuaternion(par.getWorldQuaternion(new THREE.Quaternion()).invert());
    this.o.position.addScaledVector(n, 0.003 + Math.random() * 0.002);
    this.o.quaternion.setFromUnitVectors(V(0, 0, 1), n); this.o.rotateZ(rand(6.28)); if (this.grow?.length) this.grow = this.grow.filter((g) => g.i !== this.i); if (secs) (this.grow ||= []).push({ i: this.i, size, t: 0, secs, p: this.o.position.clone(), q: this.o.quaternion.clone() }); this.o.scale.setScalar(secs ? size * 0.2 : size); this.o.updateMatrix();
    this.mesh.setMatrixAt(this.i, this.o.matrix); this.mesh.instanceMatrix.needsUpdate = true;
    this.i = (this.i + 1) % this.max; this.mesh.count = Math.min(this.max, Math.max(this.mesh.count, this.i || this.max));
  }
  spread(dt) { if (!this.grow?.length) return; for (const g of this.grow) { g.t += dt; const k = Math.min(1, g.t / g.secs); this.o.position.copy(g.p); this.o.quaternion.copy(g.q); this.o.scale.setScalar(g.size * (0.2 + 0.8 * (1 - (1 - k) ** 2.4))); this.o.updateMatrix(); this.mesh.setMatrixAt(g.i, this.o.matrix); } this.grow = this.grow.filter((g) => g.t < g.secs); this.mesh.instanceMatrix.needsUpdate = true; }
  clear() { this.mesh.count = 0; this.i = 0; this.grow = null; }
  /** Removes the marks on something that is no longer there. */
  wipe(gone) { if (this.grow) this.grow = this.grow.filter((g) => !gone(g.p.x, g.p.y, g.p.z)); const a = this.mesh.instanceMatrix.array; for (let i = 0; i < this.mesh.count; i++) if (gone(a[i * 16 + 12], a[i * 16 + 13], a[i * 16 + 14])) for (let k = 0; k < 12; k++) a[i * 16 + k] = 0; this.mesh.instanceMatrix.needsUpdate = true; }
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
    this.blood = new Decals(scene, holeTexture('blood'), 260, -3);
    this.pits = new Decals(scene, holeTexture('ground'), 160, -3);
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

  /** Dust where a wall just came down: thick at first, then hanging in the gap. */
  crumble(holes) {
    const k = Math.min(1, 9 / holes.length); for (const { c, y0, y1, w } of holes) {
      for (let i = 0; i < 7 * k; i++) this.P.add({ p: V(c.x + rand(-0.3, 0.3), rand(y0, y1), c.z + rand(-0.3, 0.3)), v: V(rand(-1.6, 1.6), rand(-0.2, 1.1), rand(-1.6, 1.6)), life: rand(1.2, 3.4), size: [0.5, rand(1.5, 2.8)], col: w.kind === 'house' ? [0.6, 0.55, 0.48] : [0.5, 0.48, 0.45], alpha: 0.42, spr: pick(SPR.smoke), drag: 2.2, g: 0.12, spin: rand(-0.6, 0.6), fadeIn: 0.06 });
      for (let i = 0; i < 8 * k; i++) this.P.add({ p: V(c.x, rand(y0, y1), c.z), v: V(rand(-4, 4), rand(0, 4), rand(-4, 4)), life: rand(0.5, 1.1), size: [rand(0.02, 0.05), 0.02], col: [0.5, 0.45, 0.4], spr: SPR.glow, hold: 0.7, streak: 0.02, g: 11, drag: 0.8, floor: true });
    }
    this.pits.wipe((x, y, z) => holes.some((h) => y > h.y0 - 0.05 && Math.hypot(x - h.c.x, z - h.c.z) < 0.42));
  }

  backblast(pos, dir) {
    for (let i = 0; i < 26; i++) this.P.add({ p: pos.clone(), v: dir.clone().multiplyScalar(rand(3, 13)).add(V(rand(-1.3, 1.3), rand(-0.6, 1.6), rand(-1.3, 1.3))), life: rand(0.5, 1.2), size: [0.15, rand(0.7, 1.4)], col: [0.72, 0.69, 0.65], alpha: 0.3, spr: pick(SPR.smoke), drag: 3.2, g: -0.15, spin: rand(-1, 1), fadeIn: 0.05 });
    this.P.add({ p: pos.clone(), life: 0.09, size: [0.4, 0.6], col: [7, 3, 0.9], spr: pick(SPR.muzzle), add: 1, axis: dir.clone(), len: 1.5 });
  }

  tracer(from, to, w = 1) {
    const d = to.clone().sub(from), len = d.length(); if (len < 1.2) return 0; d.normalize();
    const speed = 260; this.tracers.push({ from: from.clone(), d, len, x: rand(0, 1.5), speed, w }); return len / speed;
  }

  /** A glowing bullet: a white-hot core inside a wider soft one. `p` is its tail. Drawn for one frame. */
  streak(p, d, len, w = 1, col = HOT) {
    this.P.add({ p, once: true, life: 1, size: [0.042 * w, 0.042 * w], col: [col[0] * 1.7 + 1.5, col[1] * 1.7 + 1.5, col[2] * 1.7 + 1.2], alpha: 1, add: 2, axis: d, len });
    this.P.add({ p: p.clone().addScaledVector(d, len * 0.12), once: true, life: 1, size: [0.17 * w, 0.17 * w], col, alpha: 0.2, add: 2, axis: d, len: len * 0.88 });
  }
  /** What it leaves in the air for a moment, so you can see where it came from. */
  trail(p, d, len, w = 1, col = HOT) { if (len > 0.05) this.P.add({ p, life: 0.26, size: [0.05 * w, 0.09 * w], col, alpha: 0.085, add: 3, axis: d, len }); }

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
    const gy = terrain.at(b.o.position.x, b.o.position.z); if (b.o.position.y < gy + b.r && b.v.y < 0) {
      b.o.position.y = gy + b.r; const hit = -b.v.y; b.v.y = hit > 0.5 ? hit * (b.mag ? 0.22 : 0.42) : 0; b.v.x *= 0.6; b.v.z *= 0.6; b.w.multiplyScalar(b.mag ? 0.3 : 0.55);
      if (hit > 0.7 && b.hits++ < (b.mag ? 2 : 1)) this.audio.play(b.mag ? 'mag_drop' : b.kind === 'shotgun' ? 'shotgun_shell_drop' : 'shell_drop', { vol: Math.min(1, hit / 2), at: b.o.position });
      if (hit < 0.55) {                                  // come to rest lying on its side
        b.rest = true; const long = V(0, b.mag ? 0 : 1, b.mag ? 1 : 0), ax = b.mag ? V(1, 0, 0) : long; const u = ax.applyQuaternion(b.o.quaternion);
        const want = b.mag ? V(0, Math.sign(u.y) || 1, 0) : V(u.x, 0, u.z).normalize(); if (want.lengthSq() > 0.1) b.o.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(u, want));
        if (b.mag) b.o.position.y = gy + 0.014;
      }
    }
  }

  /** The ground under these is gone: they fall again, and marks on it go with it. */
  unsettle(p, r) {
    for (const b of [...this.shells, ...this.debris]) if (Math.hypot(b.o.position.x - p.x, b.o.position.z - p.z) < r) { b.rest = false; b.v.set(rand(-1, 1), rand(0.5, 2), rand(-1, 1)); b.hits = 9; }
    for (const D of [this.pits, this.blood]) D.wipe((x, y, z) => y < terrain.base(x, z) + 0.3 && Math.hypot(x - p.x, z - p.z) < r);
  }

  hitWall(p, n, dir, power = 1, metal = false) {
    const k = Math.min(1.8, power), out = n.clone().lerp(dir.clone().negate(), 0.3).normalize(); this.pits.add(p, n, 0.11 * k);
    this.sparks(p, out, (metal ? 9 : 4) * k); this.P.add({ p: p.clone().addScaledVector(n, 0.03), life: 0.05, size: [0.12, 0.26 * k], col: [3, 1.8, 0.8], spr: pick(SPR.burst), add: 1 });
    if (!metal) for (let i = 0; i < 4 * k; i++) this.P.add({ p: p.clone().addScaledVector(n, 0.05), v: out.clone().multiplyScalar(rand(0.5, 2)).add(V(rand(-0.4, 0.4), rand(0, 0.8), rand(-0.4, 0.4))), life: rand(0.35, 0.9), size: [0.08, rand(0.3, 0.6) * k], col: [0.64, 0.6, 0.55], alpha: 0.32, spr: pick(SPR.smoke), drag: 4, spin: rand(-1.5, 1.5) });
    for (let i = 0; i < 5 * k; i++) this.P.add({ p: p.clone(), v: out.clone().multiplyScalar(rand(1, 4)).add(V(rand(-1.4, 1.4), rand(0, 2.2), rand(-1.4, 1.4))), life: rand(0.4, 0.9), size: [rand(0.012, 0.024), 0.008], col: [0.42, 0.39, 0.36], add: 0, spr: SPR.glow, hold: 0.7, streak: 0.02, g: 9, drag: 1.2, floor: true });
  }

  /** A round stopped by an armour plate: dust and a few sparks, no blood. */
  hitPlate(p, dir) { const back = dir.clone().negate(); this.sparks(p, back, 7); for (let i = 0; i < 3; i++) this.P.add({ p: p.clone(), v: back.clone().multiplyScalar(rand(0.3, 1.6)).add(V(rand(-0.6, 0.6), rand(0, 0.8), rand(-0.6, 0.6))), life: rand(0.25, 0.5), size: [0.06, rand(0.2, 0.34)], col: [0.62, 0.66, 0.7], alpha: 0.4, spr: pick(SPR.smoke), drag: 5 }); }

  /** One puff of a standing smoke screen; called every few frames while the cloud lives. */
  screen(c, k) { const S = Math.max(1, c.max / 4), up = c.rise || 1, a = rand(6.28), r = Math.sqrt(Math.random()) * c.r * 0.8; this.P.add({ p: V(c.x + Math.cos(a) * r, c.y - 1 + rand(0.3, 1.9) * Math.min(S, 1.9) * up, c.z + Math.sin(a) * r), v: V(Math.cos(a) * 0.25, rand(0.02, 0.16), Math.sin(a) * 0.25), life: rand(2.2, 3.4) * (1 + (S - 1) * 0.3), size: [1.1 * S, rand(2.4, 3.4) * S], col: c.col ? c.col.map((n) => n * rand(0.92, 1.08)) : pick([[0.74, 0.74, 0.73], [0.66, 0.67, 0.67], [0.82, 0.81, 0.79]]), alpha: (c.thick > 1 ? 0.62 : 0.5) * k, spr: pick(SPR.smoke), drag: 0.4, spin: rand(-0.25, 0.25), fadeIn: 0.25, keep: true }); }
  /** One tongue of a burning patch. */
  flame(x, z) {
    this.P.add({ p: V(x + rand(-0.3, 0.3), terrain.at(x, z) + rand(0.15, 0.35), z + rand(-0.3, 0.3)), v: V(rand(-0.15, 0.15), rand(0.7, 1.7), rand(-0.15, 0.15)), life: rand(0.4, 0.8), size: [rand(0.75, 1.15), 0.3], col: pick([[1.5, 0.42, 0.05], [1.9, 0.8, 0.14], [1.15, 0.22, 0.03]]), spr: pick(SPR.fire), add: 0.25, alpha: 0.95, spin: rand(-2, 2), fadeIn: 0.15 });
    if (Math.random() < 0.16) this.P.add({ p: V(x, terrain.at(x, z) + 0.9, z), v: V(rand(-0.2, 0.2), rand(0.8, 1.4), rand(-0.2, 0.2)), life: rand(0.9, 1.8), size: [0.4, rand(1, 1.6)], col: [0.16, 0.14, 0.13], alpha: 0.32, spr: pick(SPR.smoke), spin: rand(-1, 1), fadeIn: 0.2 });
  }
  /** Flames, sparks and smoke of a fire that always burns (a barrel). */
  brazier(x, y, z, wind) {
    this.P.add({ p: V(x + rand(-0.14, 0.14), y, z + rand(-0.14, 0.14)), v: V(rand(-0.1, 0.1) + wind.x * 0.2, rand(0.7, 1.5), rand(-0.1, 0.1) + wind.y * 0.2), life: rand(0.35, 0.7), size: [rand(0.55, 0.85), 0.16], col: pick([[1.9, 0.55, 0.07], [2.3, 1, 0.18], [1.4, 0.3, 0.04]]), spr: pick(SPR.fire), add: 0.3, alpha: 0.95, spin: rand(-2, 2), fadeIn: 0.15 });
    if (Math.random() < 0.3) this.P.add({ p: V(x, y + 0.3, z), v: V(rand(-0.5, 0.5) + wind.x * 0.5, rand(1.2, 2.6), rand(-0.5, 0.5) + wind.y * 0.5), life: rand(0.7, 1.7), size: [0.022, 0.008], col: [7, 2.6, 0.6], add: 1, spr: SPR.glow, drag: 0.5 });
    if (Math.random() < 0.22) this.P.add({ p: V(x, y + 0.7, z), v: V(wind.x * 0.6, rand(0.8, 1.3), wind.y * 0.6), life: rand(1.4, 2.6), size: [0.35, rand(1, 1.7)], col: [0.2, 0.18, 0.17], alpha: 0.2, spr: pick(SPR.smoke), spin: rand(-1, 1), fadeIn: 0.25 });
  }
  burnMark(x, z) { terrain.burn(x, z, rand(1.4, 2), 0.8); }
  stunFlash(p) {
    const fl = terrain.at(p.x, p.z); this.P.add({ p: p.clone().setY(fl + 0.6), life: 0.16, size: [1, 3], col: [2, 2, 2.2], spr: SPR.glow, add: 1 }); this.P.add({ p: p.clone().setY(fl + 0.6), life: 0.35, size: [0.5, 9], col: [1, 1, 1.1], spr: SPR.ring, add: 1, alpha: 0.5 });
    this.sparks(p.clone().setY(fl + 0.3), V(0, 1, 0), 26); for (let i = 0; i < 10; i++) this.P.add({ p: p.clone().setY(fl + 0.3), v: V(rand(-1.6, 1.6), rand(0.2, 1), rand(-1.6, 1.6)), life: rand(0.7, 1.5), size: [0.3, rand(0.9, 1.4)], col: [0.8, 0.8, 0.8], alpha: 0.3, spr: pick(SPR.smoke), drag: 3 });
    this.boomLight.position.copy(p).setY(fl + 1.6); this.boomLight.color.set(0xdfe8ff); this.boomLight.intensity = 50;
  }

  sparks(p, n, count) { for (let i = 0; i < count; i++) this.P.add({ p: p.clone(), v: n.clone().multiplyScalar(rand(2, 7)).add(V(rand(-3, 3), rand(0, 4), rand(-3, 3))), life: rand(0.12, 0.4), size: [0.014, 0.004], col: [9, 4.6, 1.4], add: 2, streak: 0.028, g: 9, drag: 1.5, floor: true }); }

  hitGround(p, dir, power = 1, n = V(0, 1, 0)) {
    const k = Math.min(2, power); this.pits.add(p, n, 0.12 * k);
    const ref = dir.clone(); ref.y = Math.abs(ref.y); this.sparks(p.clone().setY(p.y + 0.03), n.clone().lerp(ref, 0.5), 4 + 3 * k);
    this.P.add({ p: p.clone(), life: 0.22, size: [0.1, 0.16 * k], col: this.powder || [0.5, 0.48, 0.45], alpha: 0.6, spr: pick(SPR.dirt), axis: V(rand(-0.2, 0.2), 1, rand(-0.2, 0.2)).normalize(), len: 0.5 * k });
    for (let i = 0; i < 4 * k; i++) this.P.add({ p: p.clone().setY(p.y + 0.05), v: V(rand(-0.6, 0.6), rand(0.6, 2.4) * k, rand(-0.6, 0.6)).addScaledVector(ref, 0.6), life: rand(0.4, 1), size: [0.08, rand(0.3, 0.65) * k], col: this.powder || [0.58, 0.55, 0.51], alpha: this.powder ? 0.5 : 0.32, spr: pick(SPR.smoke), drag: 4, spin: rand(-1.5, 1.5) });
  }

  /** `size` 1 is a hand grenade. A white flash, a ball of fire that turns to smoke, a fountain of dirt, a wave of dust along the ground. */
  explode(p, size = 1) {
    const S = size, at = p.clone(); const fl = terrain.at(p.x, p.z); at.y = Math.max(fl + 0.25, at.y);
    const A = (o) => this.P.add(o), up = (lo, hi) => V(rand(-1, 1), rand(lo, hi), rand(-1, 1)).normalize();
    A({ p: at.clone(), life: 0.07, size: [5 * S, 7 * S], col: [3.4, 3, 2.4], spr: SPR.glow, add: 1 });
    A({ p: at.clone(), life: 0.2, size: [2 * S, 6 * S], col: [2.6, 1.2, 0.4], spr: SPR.glow, add: 1 });
    A({ p: at.clone(), life: 0.2, size: [1.6 * S, 5.4 * S], col: [2.4, 1.05, 0.32], spr: 15, add: 1 });
    A({ p: at.clone(), life: 0.28, size: [0.8, 12 * S], col: [1.5, 1.3, 1], spr: SPR.ring, add: 1, alpha: 0.35 });
    for (let i = 0; i < 34 * S; i++) { const d = up(-0.1, 1.5); A({ p: at.clone().addScaledVector(d, rand(0.5)), v: d.multiplyScalar(rand(3, 12) * S), life: rand(0.3, 0.95), size: [0.9 * S, rand(1.8, 3.6) * S], col: pick([[1.5, 0.46, 0.07], [0.95, 0.24, 0.03], [2.1, 0.9, 0.2]]), spr: pick(SPR.fire), add: 1, drag: 5.5, g: -1.5, spin: rand(-2, 2) }); }
    for (let i = 0; i < 9; i++) { const d = V(rand(-0.55, 0.55), 1, rand(-0.55, 0.55)).normalize(); A({ p: V(at.x, fl, at.z), life: rand(0.45, 0.8), size: [0.7 * S, rand(1.1, 1.9) * S], col: pick([[0.2, 0.165, 0.13], [0.28, 0.235, 0.19]]), alpha: 0.95, spr: pick(SPR.dirt), axis: d, len: rand(2.4, 4.6) * S, hold: 0.5 }); }
    for (let i = 0; i < 46 * S; i++) { const d = up(0, 1.3); A({ p: at.clone().addScaledVector(d, rand(1)), v: d.multiplyScalar(rand(2, 8) * S).add(V(0, rand(0.5, 2.6), 0)), life: rand(1.8, 5.2), size: [1 * S, rand(2.8, 5.4) * S], col: pick([[0.1, 0.09, 0.08], [0.17, 0.15, 0.135], [0.3, 0.27, 0.235]]), alpha: 0.6, spr: pick(SPR.smoke), drag: 2.7, g: -0.35, spin: rand(-0.6, 0.6), fadeIn: 0.07 }); }
    for (let i = 0; i < 34; i++) { const a = (i / 34) * 6.283; A({ p: V(at.x, fl + 0.15, at.z), v: V(Math.cos(a), 0.05, Math.sin(a)).multiplyScalar(rand(12, 21) * S), life: rand(0.7, 1.6), size: [0.5, rand(1.6, 2.7) * S], col: this.powder || [0.5, 0.45, 0.39], alpha: 0.42, spr: pick(SPR.smoke), drag: 4.4, spin: rand(-1, 1) }); }
    for (let i = 0; i < 80 * S; i++) A({ p: at.clone(), v: up(0.05, 1.3).multiplyScalar(rand(8, 28)), life: rand(0.4, 1.6), size: [0.034, 0.01], col: [9, 4, 1], add: 2, streak: 0.03, g: 12, drag: 1.1, floor: true });
    for (let i = 0; i < 16; i++) this.after(0.5 + i * 0.22, () => A({ p: V(p.x + rand(-0.7, 0.7), terrain.at(p.x, p.z) + 0.15, p.z + rand(-0.7, 0.7)), v: V(rand(-0.15, 0.15), rand(0.5, 1.1), rand(-0.15, 0.15)), life: rand(1.4, 2.8), size: [0.4, rand(1.2, 2)], col: [0.16, 0.145, 0.13], alpha: 0.3 * (1 - i / 18), spr: pick(SPR.smoke), spin: rand(-0.6, 0.6), fadeIn: 0.25 }));                // the spot goes on smoking
    this.boomLight.position.copy(at).setY(at.y + 1.2); this.boomLight.color.set(0xff9a4c); this.boomLight.intensity = 190 * S; this.wave = { p: V(p.x, fl, p.z), r: 0.5, k: Math.min(1.3, S) }; this.blaze = { p: V(p.x, 0, p.z), r: 8 * S, k: 1 };
  }

  /** The trail a blade leaves in the air. `side` is the way it goes, 0 for a stab. */
  swipe(f, side) {
    let s = this.swipes?.find((o) => !o.mesh.visible); if (!s) {
      const m = new THREE.Mesh(new THREE.RingGeometry(0.5, 1.3, 28, 1, Math.PI / 2 - 1.15, 2.3).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, uniforms: { k: { value: 0 }, d: { value: 1 } }, vertexShader: 'varying vec2 q; void main(){ q=vec2(atan(position.x,-position.z),length(position.xz)); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: 'varying vec2 q; uniform float k,d; void main(){ float h=d==0.?smoothstep(.16,0.,abs(q.x))*smoothstep(.5,1.2,q.y):0., e=mix(-1.2,1.2,min(1.,k*1.9)), b=(e-q.x*d)/1.5; float a=d==0.?h:step(0.,b)*pow(max(0.,1.-b),2.)*smoothstep(.88,1.22,q.y)*smoothstep(1.3,1.24,q.y); gl_FragColor=vec4(vec3(1.5,1.46,1.36),a*.5*(1.-k)); }' })); m.frustumCulled = false; m.renderOrder = 7; this.scene.add(m); (this.swipes ||= []).push((s = { mesh: m }));
    }
    s.f = f; s.t = -0.07; s.mesh.material.uniforms.d.value = side; s.mesh.visible = true;
  }
  rocket(node, pos, dir, onBoom) { const o = node.clone(); o.visible = true; o.position.copy(pos); this.scene.add(o); this.rockets.push({ o, p: pos.clone(), d: dir.clone(), v: 14, t: 0, onBoom, acc: 0 }); }

  update(dt, cam, collide) {
    const A = Air.uniforms, w = this.wave; if (w) { w.r += dt * 34; w.k *= Math.exp(-5.5 * dt); if (w.k < 0.1) this.wave = null; const q = V(w.p.x, w.p.y + 0.5, w.p.z).project(cam); A.waveAt.value.set(q.x * 0.5 + 0.5, q.y * 0.5 + 0.5); A.wave.value.set(w.p.x, w.p.z, w.r, this.wave ? w.k * 0.05 : 0); }
    const b = this.blaze; if (b) { b.k -= dt / 1.1; if (b.k <= 0) this.blaze = null; A.blaze.value.set(b.p.x, b.p.z, b.r, Math.max(0, Math.min(1, b.k * 2))); }
    for (const s of this.swipes || []) if (s.mesh.visible) { s.t += dt; const k = s.t / 0.26; s.mesh.material.uniforms.k.value = Math.max(0, k); s.mesh.position.set(s.f.pos.x, s.f.pos.y + (s.f.crouching ? 0.8 : 1.12), s.f.pos.z); s.mesh.rotation.y = s.f.yaw; if (k >= 1 || s.f.dead) s.mesh.visible = false; }
    for (let i = this.delayed.length - 1; i >= 0; i--) { const d = this.delayed[i]; d.t -= dt; if (d.t <= 0) { this.delayed.splice(i, 1); d.fn(); } }
    this.flashLight.intensity *= Math.exp(-26 * dt); if (this.flashLight.intensity < 0.05) this.flashLight.intensity = 0;
    this.boomLight.intensity *= Math.exp(-7 * dt); if (this.boomLight.intensity < 0.05) this.boomLight.intensity = 0;
    this.tracers = this.tracers.filter((t) => {
      const tail = t.x, head = Math.min(t.len, t.x + 5.5); if (tail >= t.len) return false;
      this.streak(t.from.clone().addScaledVector(t.d, tail), t.d, head - tail, t.w); const x = t.x; t.x += t.speed * dt; this.trail(t.from.clone().addScaledVector(t.d, x), t.d, Math.min(t.len, t.x) - x, t.w); return true;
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
    this.blood.spread(dt); this.bleed(dt); terrain.update(); this.P.update(dt, cam);
  }
}
Object.assign(FX.prototype, Blood);
