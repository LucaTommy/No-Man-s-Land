import { COAT, bare } from './coat.js';
import { trainBody } from './train.js';
import * as THREE from 'three';
import { V, clamp, clamp01, damp, rand, pick } from '../math.js';
import { terrain } from '../ground.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HX, HZ, WATER } from './land.js';
import { MAP } from './maps/index.js';
import { Body, paint, dyed } from './garage.js';
import { post } from './motor.js';
import { warm } from './optics.js';
import { Vessel } from './ship.js';

// How everything in the sky looks: planes with their propellers, smoke and gunfire, parachutes, bombs on their way down, the guns that
// shoot at them, and the soldiers you see from up there. Everything here follows what plane.js says.

const X = V(1, 0, 0), Z = V(0, 0, 1), a = V(), b = V(), c = V(), q1 = new THREE.Quaternion(), m1 = new THREE.Matrix4(), e1 = new THREE.Euler(0, 0, 0, 'YXZ'), SMOKE = () => 5 + ((Math.random() * 3) | 0);
const set = (m, M) => { m.matrix.copy(M); m.matrixWorldNeedsUpdate = true; };

/** Plane paint: a pattern of two greens on the upper side, dirt behind the engines, and see-through when it would cover the whole screen. */
function skin(U) {
  for (const [k, u] of Object.entries(bare())) U[k] ||= u; U.scar ||= { value: 0 };
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.18, flatShading: true, envMapIntensity: 0.85, side: THREE.DoubleSide });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 hPos;').replace('#include <begin_vertex>', '#include <begin_vertex>\nhPos=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
    varying vec3 hPos; ${COAT}
    uniform float burn,veil,grime,scar; float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5); } float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
    { if(veil>.01 && fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))<veil) discard;
      vec3 base=diffuseColor.rgb; float n=n2(hPos.xz*2.7+hPos.y*3.)*.6+n2(hPos.xz*9.)*.4, p=n2(hPos.xz*.42+7.3)*.7+n2(hPos.xz*.95)*.3, cut=smoothstep(.49,.53,p);
      float lw=1.-smoothstep(.0,.02,distance(base,vec3(.1,.128,.108))), od=1.-smoothstep(.0,.02,distance(base,vec3(.118,.112,.048))); if(cK.x>.5) lw=od=0.; diffuseColor.rgb=coated(diffuseColor.rgb,hPos);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.048,.062,.05),cut*lw); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.06,.075,.032),cut*od);
      diffuseColor.rgb*=mix(1.28,.9,grime)+.3*(n-.5);
      if(grime>0.){ float sp=n2(hPos.xz*19.+hPos.y*13.)*.55+n2(hPos.xz*47.+hPos.y*31.)*.45, streak=n2(vec2(hPos.x*9.,hPos.z*.9+hPos.y*3.)), soot=smoothstep(.2,.9,hPos.z/9.)*smoothstep(.4,.8,n2(hPos.xz*1.3+4.)), chip=smoothstep(.84,.9,n2(hPos.xz*40.+hPos.y*29.+3.));
        diffuseColor.rgb*=1.-(smoothstep(.4,.95,sp)*.28+streak*.2+soot*.45); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.14,.11),smoothstep(.55,.85,n2(hPos.xz*2.2+9.))*.3); diffuseColor.rgb+=chip*.04; } diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.02,.018,.016),scar*.88*smoothstep(1.-scar*.62,1.12-scar*.62,n2(hPos.xz*1.35+hPos.y*1.1+3.7)*.72+n2(hPos.xz*7.)*.28)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.012,.011,.01)+vec3(.045,.022,.01)*n,burn*(.72+.28*n));
      diffuseColor.rgb*=min(1.,.36/max(max(diffuseColor.r,diffuseColor.g),max(diffuseColor.b,.001))); }`);
  }; mat.customProgramCacheKey = () => 'hangar'; return mat;      // (no paint is whiter than light grey: in the desert sun a white jet was one glowing blob)
}
/** A propeller at full speed is a shimmer. */
/** A jet's flame: a cone out of the nozzle, a bright core turning orange, rings in it on full power, and it flickers. */
const CONE = new THREE.CylinderGeometry(1, 0.12, 1, 18, 8, true).rotateX(Math.PI / 2).translate(0, 0, 0.5);
const flame = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { burn: { value: 0 }, time: { value: 0 } },
  vertexShader: 'varying float t; varying vec3 n, w; void main(){ t=position.z; vec4 p=modelViewMatrix*vec4(position,1.0); n=normalize(normalMatrix*normal); w=normalize(-p.xyz); gl_Position=projectionMatrix*p; }',
  fragmentShader: `uniform float burn, time; varying float t; varying vec3 n, w;
    float h(float x){ return fract(sin(x*91.7)*43758.5); }
    void main(){ float edge=pow(abs(dot(n,w)),1.4), fl=0.82+0.18*h(floor(time*30.0)+t*7.0), rings=burn*0.9*pow(max(0.0,sin(t*26.0-1.2)),6.0)*(1.0-t);
      vec3 core=vec3(1.5,1.45,1.7), hot=vec3(2.3,1.0,0.3), cool=vec3(1.1,0.35,0.08); vec3 c=mix(core,hot,smoothstep(0.02,0.35,t)); c=mix(c,cool,smoothstep(0.45,1.0,t));
      float a=pow(1.0-t,1.6)*edge*fl*(0.35+0.65*burn)+rings; gl_FragColor=vec4(c*(1.0+rings*1.5),a*0.85); }` });
/** Landing gear: a strut and a pair of wheels under the nose and under each wing. Origin at the wheels' lowest point. */
const gearOf = (K) => {
  const parts = [], put = (g, x, y, z, c) => { g = g.index ? g.toNonIndexed() : g; g.translate(x, y, z); const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); parts.push(g); }, steel = [0.42, 0.43, 0.44], rubber = [0.025, 0.025, 0.028], top = K.feet - 0.45, w = Math.min(1.7, K.span * 0.3);
  for (const [x, z, r] of [[0, -K.long * 0.62, 0.3], [-w, K.long * 0.16, 0.4], [w, K.long * 0.16, 0.4]]) { put(new THREE.CylinderGeometry(0.09, 0.07, top - r, 8), x, (top + r) / 2, z, steel); put(new THREE.BoxGeometry(0.07, 0.07, top * 0.7).rotateX(-0.8), x, top * 0.6, z + top * 0.22, steel); for (const s of [-1, 1]) { put(new THREE.CylinderGeometry(r, r, 0.2, 16).rotateZ(Math.PI / 2), x + s * 0.19, r, z, rubber); put(new THREE.CylinderGeometry(r * 0.45, r * 0.45, 0.22, 10).rotateZ(Math.PI / 2), x + s * 0.19, r, z, steel); } }
  return mergeGeometries(parts);
};
const disc = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { spin: { value: 0 } }, vertexShader: 'varying vec2 q; void main(){ q=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 q; uniform float spin; void main(){ float r=length(q), a=atan(q.y,q.x), s=pow(.5+.5*cos(a*3.+spin),6.)*.22+pow(.5+.5*cos(a*2.-spin*.37),10.)*.12; float e=smoothstep(1.,.97,r)*smoothstep(.1,.16,r); vec3 c=mix(vec3(.05),vec3(.5,.34,.05),smoothstep(.9,.93,r)); gl_FragColor=vec4(c,e*(.13+s)); }' });

/** The tail rotor of a helicopter. In some models it is part of the body: the loose pieces round the hub are taken out, so that they can turn.
 *  A model that has none gets two plain blades. */
const tails = new WeakMap();
function tailOf(hull, hub) {
  if (tails.has(hull)) return tails.get(hull); const P = hull.attributes.position, n = P.count, key = new Map(), up = [], at = []; const top = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let i = 0; i < n; i++) { const k = [P.getX(i), P.getY(i), P.getZ(i)].map((q) => Math.round(q * 200)).join(); if (!key.has(k)) { key.set(k, up.length); up.push(up.length); } at.push(key.get(k)); }
  for (let i = 0; i < n; i += 3) { up[top(at[i + 1])] = top(at[i]); up[top(at[i + 2])] = top(at[i]); } const out = new Set(); for (let i = 0; i < n; i++) if (Math.abs(P.getX(i) - hub.x) > 0.13 || Math.hypot(P.getY(i) - hub.y, P.getZ(i) - hub.z) > 1.4) out.add(top(at[i]));
  const split = (want) => { const g = new THREE.BufferGeometry(); for (const [k, A] of Object.entries(hull.attributes)) { const v = [], s = A.itemSize; for (let i = 0; i < n; i++) if (out.has(top(at[i])) !== want) for (let j = 0; j < s; j++) v.push(A.getComponent(i, j)); g.setAttribute(k, new THREE.Float32BufferAttribute(v, s)); } return g; };
  let blades = split(true), body = split(false); if (blades.attributes.position.count > 60 && hull.index === null) blades.translate(-hub.x, -hub.y, -hub.z);
  else { body = hull; blades = mergeGeometries([new THREE.BoxGeometry(0.05, 2, 0.17), new THREE.BoxGeometry(0.05, 0.17, 2), new THREE.CylinderGeometry(0.1, 0.1, 0.4, 8).rotateZ(Math.PI / 2).translate(-0.1, 0, 0)].map((g) => g.toNonIndexed())); const c = new Float32Array(blades.attributes.position.count * 3).fill(0.035); for (const k of Object.keys(blades.attributes)) if (!hull.attributes[k]) blades.deleteAttribute(k); blades.setAttribute('color', new THREE.BufferAttribute(c, 3)); }
  const R = { body, blades }; tails.set(hull, R); return R;
}

export class Flyer {
  constructor(garage, v) {
    Object.assign(this, { garage, v }); const K = v.K, F = K.dye ? dyed(garage, K.dye) : garage.parts; this.U = { burn: { value: 0 }, veil: { value: 0 }, grime: { value: K.jet || K.heli ? 1 : 0 } }; const mat = (this.mat = skin(this.U)); if (K.jet || K.heli) { mat.roughness = 0.82; mat.metalness = 0.08; } const mesh = (g) => { const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; m.frustumCulled = false; this.root.add(m); return m; };
    this.root = new THREE.Group(); this.root.visible = false; garage.scene.add(this.root); this.hull = mesh(F[`${K.model}_Hull`]); this.blur = disc(); const g = F[`${K.model}_Prop`], spinner = () => { const d = new THREE.Mesh(garage.ring, this.blur); d.matrixAutoUpdate = false; d.frustumCulled = false; d.renderOrder = 4; this.root.add(d); return d; }; if (g) g.computeBoundingBox(); this.props = g ? K.engines.map((p) => ({ p, m: mesh(g), d: spinner(), r: g.boundingBox.max.y })) : [];
    if (F[`${K.model}_Rotor`]) { this.rotor = mesh(F[`${K.model}_Rotor`]); this.disc = spinner(); }
    if (F[`${K.model}_Rotor2`]) { this.rotor2 = mesh(F[`${K.model}_Rotor2`]); this.disc2 = spinner(); } if (F[`${K.model}_TailRotor`]) this.tail = mesh(F[`${K.model}_TailRotor`]); else if (K.heli && K.tail) { const T = tailOf(F[`${K.model}_Hull`], K.tail); this.hull.geometry = T.body; this.tail = mesh(T.blades); }      // a second rotor turns the other way
    const S = garage.stick[K.model]; if (S) { this.stick = S.clone(); this.stick.traverse((o) => { o.frustumCulled = false; }); this.stick.matrixAutoUpdate = false; this.root.add(this.stick); }                             // painted pictures on the skin
    if (K.jet && !K.cold) this.flames = K.engines.map(() => { const m = new THREE.Mesh(CONE, flame()); m.matrixAutoUpdate = false; m.frustumCulled = false; m.renderOrder = 5; this.root.add(m); return m; });
    if (K.jet && MAP.desert?.runway) { this.gear = F[`${K.model}_Legs`] ? mesh(F[`${K.model}_Legs`]) : new THREE.Mesh(gearOf(K), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.2 })); this.gear.castShadow = true; this.gear.matrixAutoUpdate = false; this.gear.frustumCulled = false; this.root.add(this.gear); this.legs = 0; }
    this.guns = K.seats.map((s) => (s.gun ? mesh(F[s.gun]) : null)); this.domes = K.seats.map((s, i) => (s.gun && !/Belly|Tail|Rear/.test(s.name) ? mesh(F.Dome) : null)); this.bombs = K.bomb ? mesh(F[K.team ? 'Bomb_Us' : 'Bomb_Ge']) : null; this.spin = 0; this.fume = this.fire = 0; this.riders = [];
  }
  clean() { this.U.burn.value = this.U.scar.value = 0; }
  blow() { this.U.burn.value = 1; }
  hide() { if (this.root.visible) this.root.visible = false; }
  update(dt) {
    const v = this.v, K = v.K, G = this.garage, P = G.fx.P; if (!v.up && v.state !== 'wreck') { this.hide(); return; } this.root.visible = true; const H = v.hull, fall = v.state === 'fall', down = v.state === 'wreck'; set(this.hull, H); this.pace = down ? 0 : v.down && !v.driver ? Math.max(0, (this.pace ?? 1) - dt / 7) : Math.min(1, (this.pace ?? 1) + dt / 1.5); this.spin += dt * (down ? 0 : fall ? 9 : 31 * this.pace); this.blur.uniforms.spin.value = this.spin * 0.6;
    const D = v.parts, torn = v.live && D?.go?.out, choke = v.live && D?.engine?.out; this.U.scar.value = damp(this.U.scar.value, clamp01((0.9 - v.health) * 1.3), 3, dt);
    // Whatever flies between you and the ground must not hide the fight.
    const cam = G.camera, mine = G.mine?.() === v, d = cam ? cam.position.distanceTo(v.pos) : 99; let over = false; if (mine && K.orbit && cam) { const i = v.crew.findIndex((s) => s?.human), w = v.mounts[i]?.at; if (w) { const e = cam.position, x = w.x - e.x, y = w.y - e.y, z = w.z - e.z, n = x * x + y * y + z * z || 1, k = ((v.pos.x - e.x) * x + (v.pos.y - e.y) * y + (v.pos.z - e.z) * z) / n; over = Math.hypot(e.x + x * k - v.pos.x, e.y + y * k - v.pos.y, e.z + z * k - v.pos.z) < K.span + 4; } }      // on board you see her whole, and through her only where you aim
    this.U.veil.value = damp(this.U.veil.value, mine && K.orbit ? (over ? 0.8 : 0) : mine || down ? 0 : clamp01(1 - d / (K.span * 11)) * 0.9, 12, dt);
    for (const { p, m, d: D, r } of this.props) { m1.makeRotationZ(this.spin); m1.setPosition(p); set(m, m1.premultiply(H)); const on = !fall && !down; D.visible = on; if (on) { m1.makeScale(r, r, r); m1.setPosition(p.x, p.y, p.z - 0.2); set(D, m1.premultiply(H)); } }
    if (this.rotor) { const on = !down && this.pace > 0.45, s = (this.spin * (fall ? 0.5 : 0.3)) % (Math.PI * 2); m1.makeRotationY(-s); m1.setPosition(K.rotor); set(this.rotor, m1.premultiply(H)); this.disc.visible = on; if (on) { m1.compose(a.copy(K.rotor).setY(K.rotor.y + 0.05), q1.setFromAxisAngle(X, -Math.PI / 2), c.setScalar(K.blade)); set(this.disc, m1.premultiply(H)); } }
    if (this.rotor2) { const on = !down && this.pace > 0.45, s = (this.spin * (fall ? 0.5 : 0.3)) % (Math.PI * 2); m1.makeRotationY(s); m1.setPosition(K.rotor2); set(this.rotor2, m1.premultiply(H)); this.disc2.visible = on; if (on) { m1.compose(a.copy(K.rotor2).setY(K.rotor2.y + 0.05), q1.setFromAxisAngle(X, -Math.PI / 2), c.setScalar(K.blade)); set(this.disc2, m1.premultiply(H)); } }
    if (this.tail) { m1.makeRotationX(this.spin); m1.setPosition(K.tail); set(this.tail, m1.premultiply(H)); } if (this.stick) { this.stick.visible = !down; set(this.stick, H); }
    if (this.gear) { this.legs = clamp01(this.legs + (v.gear ? dt : -dt) / 1.1); this.gear.visible = this.legs > 0.02 && !fall && !down; if (this.gear.visible) { if (K.legs) m1.makeTranslation(0, 1.1 * (1 - this.legs), 0); else { m1.makeScale(1, this.legs, 1); m1.setPosition(0, -K.feet * this.legs, 0); } set(this.gear, m1.premultiply(H)); } }
    this.guns.forEach((g, i) => { if (!g) return; const S = K.seats[i], w = v.mounts[i]; q1.setFromEuler(e1.set(w.pitch, w.yaw, 0)); m1.compose(post(S, w.yaw, b).addScaledVector(a.set(0, 0, 1).applyQuaternion(q1), (w.kick || 0) * 0.04), q1, c.set(1, 1, 1)); set(g, m1.premultiply(H)); const O = this.domes[i]; if (O) { m1.compose(b.set(S.mount.x, S.mount.y - 0.18, S.mount.z), q1.setFromAxisAngle(a.set(0, 1, 0), w.yaw), c.set(1, 1, 1)); set(O, m1.premultiply(H)); } });
    if (this.bombs) { this.bombs.visible = !down && v.bay.left > 0; m1.makeTranslation(0, -0.98, -0.2); set(this.bombs, m1.premultiply(H)); }
    // Close to the ground the blades blow the dust away to all sides.
    if (K.heli && v.live && this.pace > 0.5 && v.high < 9 && d < 260 && Math.random() < dt * 34 * (1 - v.high / 9)) { const q = rand(6.28), r = rand(1.5, 4.5), x = v.pos.x + Math.cos(q) * r, z = v.pos.z + Math.sin(q) * r, w = rand(5, 10), wet = terrain.at(x, z) < WATER, c = wet ? [0.85, 0.89, 0.9] : G.fx.powder || [0.5, 0.45, 0.38]; P.add({ p: V(x, Math.max(WATER, terrain.at(x, z)) + 0.3, z), v: V(Math.cos(q) * w, rand(0.4, 1.4), Math.sin(q) * w), life: rand(0.7, 1.5), size: [0.5, rand(1.6, 3)], col: c, alpha: 0.2, spr: SMOKE(), drag: 2.2, spin: rand(-1, 1), fadeIn: 0.1 }); }
    // Wing tips draw lines in the air in a hard turn. Engines smoke when hurt, burn when lost.
    const hard = Math.abs(v.spin) / K.turn; if (v.live && hard > 0.72 && K.job !== 'bomber' && !K.heli) for (const s of [-1, 1]) { const p = a.set(s * K.span, 0.05, 0.6).applyMatrix4(H).clone(), o = (this.tip ||= [])[s + 1]; if (o && o.distanceTo(p) < 5) P.add({ p: o, life: 0.75, size: [0.05, 0.16], col: [0.9, 0.93, 0.97], alpha: 0.24 * clamp01((hard - 0.72) * 5), add: 3, axis: b.copy(p).sub(o).normalize().clone(), len: o.distanceTo(p) }); this.tip[s + 1] = p; } else this.tip = null;
    const at = (z = 0) => { const E = pick(K.engines); return V(E.x + rand(-0.3, 0.3), E.y + rand(0, 0.5), E.z + 1.4 + z).applyMatrix4(H); }, hurt = v.health, smoke = down ? clamp01((30 - v.t) / 10) * 0.8 : fall ? 1 : Math.max(choke ? 0.75 : 0, hurt < 0.55 ? (0.6 - hurt) * 1.5 : 0), fire = fall ? 1 : down ? clamp01((24 - v.t) / 8) : v.burning ? 0.6 : 0;
    this.fume += dt * smoke * (down ? 14 : 46); while (this.fume > 1) { this.fume--; const k = v.burning || choke || fall || down ? 0.06 : 0.34, p = at(down ? rand(-1, 2) : 0); P.add({ p, v: down ? V(rand(0.1, 0.6), rand(1.2, 2.6), rand(-0.2, 0.3)) : a.copy(v.vel).multiplyScalar(0.12).add(b.set(rand(-0.7, 0.7), rand(-0.4, 0.9), rand(-0.7, 0.7))).clone(), life: down ? rand(1.8, 4.5) : rand(1.3, 3.2), size: [0.45, rand(1.4, down ? 4 : 3)], col: [k, k * 0.95, k * 0.9], alpha: 0.2 + 0.24 * Math.min(1, smoke), spr: SMOKE(), drag: 0.8, spin: rand(-0.6, 0.6), fadeIn: 0.05 }); }
    if (fire && Math.random() < dt * 60 * fire) { const p = at(down ? rand(-1, 2) : rand(0, 1.5)); P.add({ p, v: down ? V(rand(-0.2, 0.3), rand(1, 2.2), rand(-0.2, 0.2)) : v.vel.clone().multiplyScalar(0.55), life: rand(0.25, 0.6), size: [rand(0.9, 1.6), 0.3], col: pick([[2.2, 0.7, 0.08], [2.8, 1.2, 0.2], [1.3, 0.25, 0.03]]), spr: 8 + (Math.random() < 0.5 ? 1 : 0), add: 0.35, alpha: 0.95, spin: rand(-3, 3) }); }
    // A torn wing trails fuel and scraps; a hurt rotor throws sparks.
    if (torn && Math.random() < dt * 40) { const s = D.lame, p = (K.heli ? V(rand(-0.4, 0.4), K.rotor?.y ?? 1, K.rotor?.z ?? 0) : V(s * K.span * rand(0.45, 0.75), 0.05, rand(0.2, 1))).applyMatrix4(H); if (K.heli) P.add({ p, v: V(rand(-5, 5), rand(-1, 3), rand(-5, 5)), life: rand(0.2, 0.6), size: [0.05, 0.02], col: [6, 2.8, 0.7], add: 1, spr: 18, g: 8 }); else P.add({ p, v: v.vel.clone().multiplyScalar(0.1), life: rand(0.7, 1.5), size: [0.12, rand(0.5, 0.9)], col: [0.72, 0.74, 0.76], alpha: 0.32, spr: SMOKE(), drag: 0.9 }); }
    if (this.flames) { const on = v.live && !fall && !down && !(choke && Math.random() < 0.5), gas = on && v.I.gas > 0 ? 1 : 0, idle = v.down && v.I.gas <= 0 ? 0.25 : 1; this.burn = damp(this.burn || 0, gas, 5, dt); const L = idle * (1.6 + this.burn * 6) * (0.9 + Math.random() * 0.2), r = (K.nozzle || 0.55) * (0.8 + this.burn * 0.45);
      this.flames.forEach((f, i) => { f.visible = on && this.pace > 0.3; if (!f.visible) return; const E = K.engines[i]; m1.compose(a.set(E.x, E.y, E.z - 0.15), q1.identity(), c.set(r, r, L)); set(f, m1.premultiply(H)); f.material.uniforms.burn.value = this.burn; f.material.uniforms.time.value += dt; }); }
    if (K.jet && !K.cold && v.live && !fall && v.driver && v.I.gas > 0) for (const E of K.engines) P.add({ p: a.set(E.x, E.y, E.z + 0.3).applyMatrix4(H).clone(), v: v.vel.clone().multiplyScalar(0.85), life: 0.05, size: [0.6, 0.25], col: [2.4, 1.3, 0.55], alpha: 0.6, add: 1, spr: 18 });
    if (v.live && v.I.gas > 0 && Math.random() < dt * 9) P.add({ p: at(), v: v.vel.clone().multiplyScalar(0.3), life: 0.5, size: [0.15, 0.5], col: [0.3, 0.3, 0.3], alpha: 0.13, spr: SMOKE() });
  }
}

/** The guns on the ground: the same paint as the tanks, a turning top, and the gunner you can see. */
export class Emplacement extends Body {
  constructor(garage, v) { super(garage, v, true); const F = garage.parts, n = v.K.model; this.turret = new THREE.Mesh(F[`${n}_Turret`], this.mat); this.turret.castShadow = this.turret.receiveShadow = true; this.turret.matrixAutoUpdate = false; this.turret.frustumCulled = false; this.root.add(this.turret); this.out = 0; }
  blow() { this.U.burn.value = 1; }
  update(dt) {
    const v = this.v, P = this.garage.fx.P; this.root.visible = true; this.U.floorY.value = v.pos.y; set(this.hull, v.hull); set(this.turret, v.top); const g = this.guns[0], S = v.K.seats[0], w = v.mounts[0]; q1.setFromEuler(e1.set(w.pitch, 0, 0)); m1.compose(b.copy(S.mount).addScaledVector(a.set(0, 0, 1).applyQuaternion(q1), (w.kick || 0) * 0.11), q1, c.set(1, 1, 1)); set(g, m1.premultiply(v.top)); (v.gunQ ||= new THREE.Quaternion()).setFromRotationMatrix(g.matrix); this.people(dt);
    const down = v.state === 'wreck', bad = down ? clamp01((26 - v.t) / 10) : v.health < 0.4 ? 0.4 : 0; if (bad && Math.random() < dt * 14 * bad) P.add({ p: V(v.pos.x + rand(-0.4, 0.4), v.pos.y + 0.8, v.pos.z + rand(-0.4, 0.4)), v: V(rand(0.1, 0.6), rand(1.2, 2.4), rand(-0.2, 0.3)), life: rand(1.5, 3.5), size: [0.3, rand(1.2, 2.6)], col: [0.09, 0.085, 0.08], alpha: 0.35, spr: SMOKE(), fadeIn: 0.12, drag: 0.4 });
  }
}
/** Somebody at a howitzer. The gun itself stands in works.js. */
class Pit extends Body {
  constructor(garage, v) { super(garage, v, true); this.hull.visible = false; }
  blow() {}
  update(dt) { this.root.visible = true; (this.v.gunQ ||= new THREE.Quaternion()).setFromRotationMatrix(this.v.hull); this.people(dt); }
}
const Rails = trainBody(Body, paint);
/** What stands in for each kind of vehicle. */
export const bodyOf = (garage, v) => { const b = v.K.rails ? new Rails(garage, v) : v.K.boat ? new Vessel(garage, v) : v.K.air ? new Flyer(garage, v) : v.K.pit ? new Pit(garage, v) : v.K.still ? new Emplacement(garage, v) : new Body(garage, v); warm(b.root); return b; };

/** Parachutes and falling bombs. */
const WHITE = new THREE.Color(1, 1, 1);
export class Sky {
  constructor({ scene, garage, fleet, world, match, map, body }) {
    Object.assign(this, { scene, garage, fleet, world, match, map }); const F = garage.parts, mat = paint({ burn: { value: 0 }, floorY: { value: -999 } }), many = (g, n, m = mat) => { const o = new THREE.InstancedMesh(g, m, n); o.castShadow = true; o.frustumCulled = false; o.count = 0; scene.add(o); return o; };
    const silk = paint({ burn: { value: 0 }, floorY: { value: -999 } }); silk.color.set('#8d8a80'); silk.roughness = 1; this.silk = many(F.Chute, 12, silk); this.ge = many(F.Bomb_Ge, 48); this.us = many(F.Bomb_Us, 48); this.riders = new Map(); this.body = body; for (let i = 0; i < 12; i++) this.silk.setColorAt(i, WHITE); const c = silk.color; this.cloth = (s) => { const k = s?.human && garage.looks?.(s)?.silk; if (!k) return WHITE; if (!k.tint) { k.tint = new THREE.Color(k.look.a); k.tint.setRGB(k.tint.r / c.r, k.tint.g / c.g, k.tint.b / c.b); } return k.tint; };
  }
  update(dt, at, reach) {
    const C = this.fleet.chutes; let n = 0; for (const o of C) if (o.up) { const k = clamp01((o.t - 0.3) / 0.55), w = 0.25 + 0.75 * k * k * (3 - 2 * k) + Math.sin(o.t * 5) * 0.02 * (1 - clamp01(o.t / 3)); m1.makeScale(w, 1.25 - 0.25 * k, w); m1.setPosition(0, 4.4, 0); this.silk.setMatrixAt(n++, m1.premultiply(o.hull)); this.silk.setColorAt(n - 1, this.cloth(o.crew[0])); } this.silk.count = n; if (n) this.silk.instanceMatrix.needsUpdate = this.silk.instanceColor.needsUpdate = true;
    // People under a parachute.
    for (const o of C) { const s = o.up && o.crew[0], far = Math.hypot(o.pos.x - at.x, o.pos.z - at.z) > reach + 20; let r = this.riders.get(o); if (r && (!s || far || r.s !== s)) { r.char.root.visible = false; if (r.gun) { r.gun.group.visible = false; this.garage.give(r.gun); r.gun = null; } r.s = null; this.garage.riders.push(r); this.riders.delete(o); r = null; } if (s && !far && !r && (r = this.garage.riders.pop())) { r.s = s; r.gun = this.garage.take(s.gun.id); this.riders.set(o, r); } if (r) r.pose(dt, o, 0, s, r.gun); }
    let g = 0, u = 0; for (const o of this.world.bombs) { const m = o.D.us ? this.us : this.ge, i = o.D.us ? u++ : g++; if (i >= 48) continue; q1.setFromUnitVectors(a.set(0, 0, -1), b.copy(o.v).normalize()); const s = o.D.big > 1 ? o.D.big : o.D.big ? 1.5 : 1; m.setMatrixAt(i, m1.compose(o.p, q1, c.set(s, s, s))); } this.ge.count = Math.min(48, g); this.us.count = Math.min(48, u); this.ge.instanceMatrix.needsUpdate = this.us.instanceMatrix.needsUpdate = true;
  }
}
