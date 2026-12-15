import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V } from './math.js';
import { Solids, Nav } from './nav.js';

const SUN = V(-0.62, 0.9, 0.3).normalize(), TOP = new THREE.Color('#8aa0ad'), LOW = new THREE.Color('#d8c4a6');
export const EDGE = 24;                                   // the perimeter wall runs along +-EDGE
export const FOCI = 10;                                   // characters the walls are cut away for
const H = Math.PI / 2;

const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

/** The depot: a walled yard with a blockhouse in the middle, containers to the north and wreckage to the south. */
export class Arena {
  constructor(scene, renderer, pieces) {
    this.scene = scene; this.solids = new Solids(); this.src = {}; this.geo = []; this.barrels = [];
    pieces.scene.traverse((o) => { if (o.name.startsWith('P_')) this.src[o.name.slice(2)] = o; });
    this.light(renderer); this.ground(); this.build(); this.mergeStatics();
    this.nav = new Nav(this.solids, 30, (x, z) => (Math.abs(x) < EDGE - 0.5 && Math.abs(z) < EDGE - 0.5) || Math.abs(x + 2) < 1.5 || Math.abs(z + 2) < 1.5);
    this.spawns = [V(-2, 0, -27.5), V(-27.5, 0, -2), V(27.5, 0, -2), V(-2, 0, 27.5)];
  }

  light(renderer) {
    const { scene } = this; scene.background = new THREE.Color('#6f675d');
    const env = new THREE.Scene(), dome = new THREE.Mesh(new THREE.SphereGeometry(50, 24, 12), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { a: { value: LOW }, b: { value: TOP } }, vertexShader: 'varying vec3 d; void main(){ d=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec3 d; uniform vec3 a,b; void main(){ gl_FragColor=vec4(mix(a,b,smoothstep(-.1,.8,normalize(d).y)),1.); }' })); env.add(dome);
    const box = (c, i, p, s) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(...s), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(...p); m.lookAt(0, 0, 0); env.add(m); };
    box('#ffe2b8', 6, [-16, 16, 8], [12, 10]); box('#bcd6ec', 3, [14, 12, 10], [10, 14]); box('#8f8272', 1, [0, -14, 0], [80, 80]);
    scene.environment = new THREE.PMREMGenerator(renderer).fromScene(env, 0.02).texture; scene.environmentIntensity = 0.75;
    const sun = (this.sun = new THREE.DirectionalLight('#ffe0b8', 3.3)); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096);
    const c = sun.shadow.camera; c.left = c.bottom = -24; c.right = c.top = 24; c.near = 1; c.far = 90; sun.shadow.bias = -0.0012; sun.shadow.normalBias = 0.04;
    scene.add(sun, sun.target, new THREE.HemisphereLight('#b4c9da', '#a08b70', 1.15));
    // Axes of the shadow map, used to move it in whole texels so shadow edges never crawl.
    this.sx = V().crossVectors(V(0, 1, 0), SUN).normalize(); this.sy = V().crossVectors(SUN, this.sx).normalize();
  }
  follow(p) {
    const tex = 48 / 4096, a = Math.round(p.dot(this.sx) / tex) * tex, b = Math.round(p.dot(this.sy) / tex) * tex, d = p.dot(SUN);
    this.sun.target.position.copy(this.sx).multiplyScalar(a).addScaledVector(this.sy, b).addScaledVector(SUN, d);
    this.sun.position.copy(this.sun.target.position).addScaledVector(SUN, 45);
  }

  ground() {
    const noise = canvas(512, 512, (x, w, h) => {
      x.fillStyle = '#8a857c'; x.fillRect(0, 0, w, h); const im = x.getImageData(0, 0, w, h), d = im.data;
      for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * 16 + (Math.random() < 0.015 ? 18 : 0) - (Math.random() < 0.012 ? 22 : 0); d[i] += n; d[i + 1] += n; d[i + 2] += n; } x.putImageData(im, 0, 0);
      for (let i = 0; i < 30; i++) { const X = Math.random() * w, Y = Math.random() * h, r = 30 + Math.random() * 100; for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) { const g = x.createRadialGradient(X + ox, Y + oy, 0, X + ox, Y + oy, r); g.addColorStop(0, i % 2 ? 'rgba(58,52,46,.1)' : 'rgba(214,200,178,.08)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); } }
    });
    noise.wrapS = noise.wrapT = THREE.RepeatWrapping; noise.repeat.set(28, 28);
    const g = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ map: noise, roughness: 0.95, envMapIntensity: 0.5 })); g.rotation.x = -H; g.receiveShadow = true; this.scene.add(g);
    // Everything painted on the ground is one texture on one plane, so no two layers can fight over depth.
    const S = 2048, M = EDGE * 2, px = (v) => ((v + EDGE) / M) * S, L = (v) => (v / M) * S;
    const art = canvas(S, S, (x) => {
      const dirt = (cx, cz, r, c) => { for (let i = 0; i < 26; i++) { const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * r, q = r * (0.2 + Math.random() * 0.4), X = px(cx + Math.cos(a) * d), Y = px(cz + Math.sin(a) * d), g2 = x.createRadialGradient(X, Y, 0, X, Y, L(q)); g2.addColorStop(0, c); g2.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g2; x.fillRect(X - L(q), Y - L(q), L(q) * 2, L(q) * 2); } };
      dirt(-14, 13, 8, 'rgba(126,96,62,.2)'); dirt(12, 15, 6, 'rgba(126,96,62,.17)'); dirt(0, -17, 7, 'rgba(60,54,48,.15)'); dirt(17, -13, 6, 'rgba(50,45,42,.16)');
      for (let i = 0; i < 9; i++) dirt(Math.random() * 40 - 20, Math.random() * 40 - 20, 1.4, 'rgba(34,30,28,.12)');
      x.fillStyle = '#a39a8b'; x.fillRect(px(-7), px(-5), L(14), L(10));                     // blockhouse slab
      x.strokeStyle = 'rgba(70,62,54,.5)'; x.lineWidth = 2; for (let i = -7; i <= 7; i += 2) { x.beginPath(); x.moveTo(px(i), px(-5)); x.lineTo(px(i), px(5)); x.stroke(); } for (let i = -5; i <= 5; i += 2) { x.beginPath(); x.moveTo(px(-7), px(i)); x.lineTo(px(7), px(i)); x.stroke(); }
      x.strokeStyle = 'rgba(48,44,40,.4)'; x.lineWidth = 2.5; for (let i = -18; i <= 18; i += 6) { x.beginPath(); x.moveTo(px(i), 0); x.lineTo(px(i), S); x.moveTo(0, px(i)); x.lineTo(S, px(i)); x.globalAlpha = 0.6; x.stroke(); x.globalAlpha = 1; }
      x.fillStyle = 'rgba(236,228,210,.75)'; const dash = (x0, z0, w, d) => x.fillRect(px(x0), px(z0), L(w), L(d));
      for (let i = -22; i < 22; i += 2.4) { if (Math.abs(i + 0.6) > 8.2) dash(i, 9.1, 1.2, 0.14); dash(-10.2, i, 0.14, 1.2); }
      x.save(); x.translate(px(13), px(-9.2)); for (let i = 0; i < 9; i++) { x.fillStyle = 'rgba(226,178,62,.75)'; x.beginPath(); x.moveTo(L(i * 0.8), 0); x.lineTo(L(i * 0.8 + 0.4), 0); x.lineTo(L(i * 0.8 + 0.1), L(0.5)); x.lineTo(L(i * 0.8 - 0.3), L(0.5)); x.fill(); } x.restore();
      x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 9000; i++) { x.fillStyle = `rgba(0,0,0,${Math.random() * 0.35})`; const s = Math.random() * 3 + 0.5; x.fillRect(Math.random() * S, Math.random() * S, s, s); }
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(M, M), new THREE.MeshStandardMaterial({ map: art, transparent: true, roughness: 0.9, depthWrite: false, envMapIntensity: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.rotation.x = -H; m.position.y = 0.004; m.receiveShadow = true; m.renderOrder = 1; this.scene.add(m);
  }

  /** Adds a piece to the merged mesh. `size` stretches it to exact metres [w, h, d]; `solid` false skips collision. */
  put(name, x, z, yaw = 0, size = null, y = 0, solid = true, shrink = 0.94) {
    const src = this.src[name]; src.updateWorldMatrix(true, true); const box = new THREE.Box3().setFromObject(src).getSize(V()), s = size ? V(size[0] / box.x, size[1] / box.y, size[2] / box.z) : V(1, 1, 1);
    const m = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), yaw), s), inv = src.matrixWorld.clone().invert();
    src.traverse((o) => {
      if (!o.isMesh) return; const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(m, inv.clone().multiply(o.matrixWorld))); const c = o.material.color, n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.morphAttributes = {}; this.geo.push(g);
    });
    if (solid) { const w = size ? size[0] : box.x, h = (size ? size[1] : box.y) + y, d = size ? size[2] : box.z; return this.solids.add(x, z, w > 1 ? w * (size ? 1 : shrink) : w, d > 1 ? d * (size ? 1 : shrink) : d, h, yaw); }
  }
  /** Straight wall between two points. */
  wall(x0, z0, x1, z1, h = 2.5, name = 'House_Wall_3x3m', t = 0.26) { const l = Math.hypot(x1 - x0, z1 - z0) + (name === 'House_Wall_3x3m' ? t : 0); this.put(name, (x0 + x1) / 2, (z0 + z1) / 2, -Math.atan2(z1 - z0, x1 - x0), [l, h, t]); }
  barrel(x, z) { const o = this.src.Barrel.clone(); o.position.set(x, 0, z); o.rotation.y = Math.random() * 6; o.scale.setScalar(0.88); o.traverse((m) => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; m.material.flatShading = true; } }); this.scene.add(o); const s = this.solids.add(x, z, 0.62, 0.62, 1.05, 0, 'barrel'); const b = { o, s, x, z, hp: 60 }; s.barrel = b; this.barrels.push(b); }

  build() {
    const E = EDGE, box = (n, x, z, yaw, size, y) => this.put(n, x, z, yaw, size, y);
    // Perimeter, with one gate per side that only the enemy uses.
    for (let i = -E + 2; i < E; i += 4) {
      if (i === -2) continue;
      for (const [x, z, yaw] of [[i, -E - 0.45, 0], [i, E + 0.45, Math.PI], [-E - 0.45, i, H], [E + 0.45, i, -H]]) this.put('Military_Wall', x, z, yaw, [4, 2.9, 0.9]);
    }
    // Blockhouse.
    const W = (a, b, c, d) => this.wall(a, b, c, d), low = (a, b, c, d) => this.wall(a, b, c, d, 1.15, 'Fence_Stone', 0.4);
    W(-7, -5, -1.6, -5); W(1.2, -5, 7, -5); W(-7, 5, -3.4, 5); low(-3.4, 5, -0.6, 5); W(-0.6, 5, 2.2, 5); W(4.8, 5, 7, 5);
    W(-7, -5, -7, -1.4); W(-7, 1.2, -7, 5); W(7, -5, 7, -1.8); low(7, -1.8, 7, 1.2); W(7, 1.2, 7, 2.2); W(7, 4.6, 7, 5);
    W(0, -2.2, 0, 1.6); W(0, 1.6, -2.6, 1.6);
    box('Creates_Army_Stack', -5.7, 3.7, 0); box('Crate_Box', -5.9, -3.9, 0.1, [1.1, 1.1, 1.1]); box('Crate_Box', 4.2, -0.6, 0.25, [1.15, 1.15, 1.15]); box('Generator', 1.1, -4.2, 0); box('Crate_Supply', 5.6, 3.4, 0);
    // Container yard, north and north-east.
    box('Cargo_Shipping_Base_orange', 11.5, -15.5, 0); box('Cargo_Shipping_Base_Blue', 17.5, -17.5, H); box('Cargo_Shipping_Base_green', 18.4, -10.5, 0); box('Cargo_Shipping_Base_red', 5.2, -13.2, H); box('Cargo_Simple', -4.6, -18.4, H);
    box('Barrier_Concrete', 0.6, -9.6, 0); box('Barrier_Concrete', 2.8, -9.6, 0); box('Barrier_Concrete_Demaged', 14.4, -8.6, 0.2); box('Crate_Supply', 8.2, -18.6, 0.2); box('Brick_Concrete_Stack', 14.6, -20.4, 0, [1.2, 1.2, 1.5]); box('Sandbags_Straight', 0.2, -15.2, 0);
    // Ruined walls, north-west.
    W(-19, -18.5, -19, -12.5); W(-19, -12.5, -15.6, -12.5); W(-13, -12.5, -11.4, -12.5); W(-11.4, -12.5, -11.4, -16); low(-11.4, -16, -11.4, -18.5); W(-19, -18.5, -15, -18.5); low(-15, -18.5, -12.6, -18.5);
    box('Crate_Box', -17.6, -13.9, 0.3, [1.2, 1.2, 1.2]); box('Brick_Concrete_Stack', -13.6, -15.4, 0.1, [1.3, 1.1, 1.5]); box('Barrier_Concrete', -14.6, -8.4, 0); box('Barrier_Concrete_Demaged', -18.2, -6.6, H); box('Planks_Stack', -21.4, -4.2, 0);
    // Trench line and wrecks, south-west.
    box('Car_Destroyed_Apocalypse', -13.5, 4.4, 0.5); box('Sandbags_Straight', -17.6, 9.2, 0); box('Sandbags_Straight', -14.3, 9.2, 0); box('Sandbags_Straight', -12.1, 11.2, H); box('Pipe_Concrete_Stack', -20.6, 15.2, H, [3.68, 2.6, 2]); box('Barrier_Concrete_Tank', -15.8, 14.2, 0.4, [1.2, 1.1, 1.2]); box('Car_Broken', -8.2, 17.2, 1.2); box('Barrier_Concrete', -14.4, 19.2, 0); box('Crate_Supply', -19.6, 20.6, 0);
    // Wall maze and stores, south-east.
    W(5, 11, 5, 15.2); W(5, 11, 8.4, 11); W(11.4, 11, 14.2, 11); W(14.2, 11, 14.2, 13.2); low(14.2, 13.2, 14.2, 16); W(9.2, 15.4, 9.2, 19.2); low(9.2, 19.2, 6, 19.2); W(17.8, 6.2, 21.6, 6.2); W(17.8, 6.2, 17.8, 3);
    box('Concrete_Ring_Long_Stack', 19.6, 11.6, H, [3.97, 2.1, 1.23]); box('Crate_Supply', 11.6, 13.2, 0.1); box('Planks_Stack', 16.2, 20.4, H); box('Barrier_Concrete', -1.2, 10.4, 0); box('Barrier_Concrete', 1.1, 10.4, 0); box('Sandbags_Straight', 0.4, 16.6, 0); box('Barrier_Concrete_Demaged', 11.6, 2.4, H); box('Barrier_Concrete', 11.6, -2.6, H); box('Crate_Box', 20.2, -2.8, 0.2, [1.2, 1.2, 1.2]); box('Crate_Box', 20.4, 1.2, 0, [1.2, 1.2, 1.2]); box('Crate_Box', -10.8, -1.6, 0.15, [1.2, 1.2, 1.2]); box('Barrier_Concrete', -10.9, 8.2, 0.1);
    for (const [x, z] of [[8.6, -9.4], [15.2, -12.6], [-9.6, -9.6], [-17.4, 5.8], [7.6, 13.6], [16.9, 8.4], [-5, 12.4], [5.8, -3.8], [-21.4, -15], [2.4, 20.6]]) this.barrel(x, z);
  }

  mergeStatics() {
    const g = mergeGeometries(this.geo); this.geo.length = 0;
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide, roughness: 0.82, flatShading: true, envMapIntensity: 0.7 });
    // Cut away whatever stands between the camera and a fighter, with a clean dark edge (a dithered one shimmers).
    this.foci = { value: [...Array(FOCI)].map(() => new THREE.Vector4(0, -99, 0, 0)) }; this.camDir = { value: V(0, 1, 0) };
    mat.onBeforeCompile = (s) => {
      s.uniforms.foci = this.foci; s.uniforms.camDir = this.camDir;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wPos;').replace('#include <begin_vertex>', '#include <begin_vertex>\nwPos=(modelMatrix*vec4(position,1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 wPos; uniform vec4 foci[${FOCI}]; uniform vec3 camDir;`)
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        float cut=0.; for(int i=0;i<${FOCI};i++){ vec3 r=wPos-foci[i].xyz; float t=dot(r,camDir); float d=length(r-camDir*t); cut=max(cut,foci[i].w*smoothstep(.35,.75,t)*(1.-smoothstep(.95,1.5,d))); }
        cut*=smoothstep(.45,.8,wPos.y); if(cut>.5) discard;`)
        .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.rgb*=1.-.6*smoothstep(.28,.5,cut);');
    };
    this.mesh = new THREE.Mesh(g, mat); this.mesh.castShadow = this.mesh.receiveShadow = true; this.scene.add(this.mesh);
  }
}
