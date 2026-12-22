import * as THREE from 'three';
import { V, rand } from '../math.js';
import { U } from '../look.js';
import { WATER } from './land.js';
import { POSTS } from './maps/drowned-town.js';
import { Poles } from './world.js';
import { place } from './pieces.js';

// How the machines of the drowned town look: the wheels on the dam and the water that shoots out under them, the barge with its drums, the
// harbour gate, the flags on the watchtowers, and the cover the defenders put up. Everything is read from `S.op`, so a guest sees the same.

const M = (color, roughness = 0.75, metalness = 0.15, more = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...more });
export class Waterworks {
  constructor(op, scene) {
    Object.assign(this, { op, scene, t: 0 }); const map = op.R.map, at = (x, z) => map.land.at(x, z), P = (k) => op.points[op.lock(k).id], group = (p, y = at(p.x, p.z)) => { const g = new THREE.Group(); g.position.set(p.x, y, p.z); scene.add(g); return g; };
    const paint = M('#ffffff', 0.85, 0.1, { vertexColors: true, flatShading: true, side: THREE.DoubleSide }), prop = (g, name, x, y, z, s = 1, yaw = 0, m = paint) => { const o = new THREE.Mesh(map.props.kind(name).geo, m); o.position.set(x, y, z); o.rotation.y = yaw; Array.isArray(s) ? o.scale.set(...s) : o.scale.setScalar(s); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
    // A wheel stands on the motor that lifts the gate, and faces the people who come up from the town.
    this.wheels = P('sluice').map((p) => { const g = group(p); place(g, 'Power', 0, 0, -0.1, 1.5, 0); const w = place(g, 'Reel_A', 0, 1.42, 0.34, [4.6, 4.6, 5]); w.material = M('#a3301c', 0.5, 0.35); w.rotation.order = 'YXZ'; return { g, w, a: 0, p }; });
    // Below each of them the water leaves the dam: a bent sheet with foam running down it.
    const jet = new THREE.PlaneGeometry(1, 1, 8, 14), J = jet.attributes.position; for (let i = 0; i < J.count; i++) { const u = J.getX(i), k = 0.5 - J.getY(i); J.setXYZ(i, u * (3.4 + k * 2.6), -k * k, k + Math.cos(u * 3) * 0.12 * k); } jet.computeVertexNormals();
    this.jets = P('sluice').map((p, i) => { const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { time: U.time, noiseT: U.noiseT, open: { value: 1 }, tint: { value: new THREE.Color('#dfeaea') } }, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `varying vec2 vUv; uniform float time, open; uniform sampler2D noiseT; uniform vec3 tint; void main(){ float k=1.-vUv.y, a=texture2D(noiseT,vec2(vUv.x*.55+${i}.3,k*.22-time*.75)).r, b=texture2D(noiseT,vec2(vUv.x*1.7,k*.5-time*1.2)).g, e=1.-pow(abs(vUv.x*2.-1.),4.); float f=smoothstep(.3,.72,a*.6+b*.5); gl_FragColor=vec4(tint*(.62+.5*f),open*e*mix(.62,.95,f)*(1.-.35*k)); }` }), o = new THREE.Mesh(jet, m); o.position.set(p.x, 5.1, p.z + 4.1); o.renderOrder = 2; scene.add(o); return { o, m, open: 1 }; });
    // The barge: an old fishing boat with its hold full of drums.
    const b = (this.boat = group(op.hull, 0)); prop(b, 'Boat_Fishing', 0, 0, 0, [0.68, 0.6, 0.62]); for (const [x, z, s] of [[-0.9, 3.6, 1.1], [0.1, 3.9, 1.1], [1, 3.4, 1.1], [-0.4, 2.6, 1.1], [0.7, 2.4, 1.1], [-0.7, -4.6, 1.1], [0.5, -4.8, 1.1]]) place(b, 'Drum', x, 1.65, z, s, x * 9); place(b, 'Dynamite', 0.2, 1.7, 1.7, 1.5); place(b, 'Clock_Bomb', -0.6, 1.7, 1.5, 1.6);
    // The gate: a wall of the harbour, across the end of the channel. Blown up it lies there in pieces.
    const q = op.gate, g = (this.whole = group(q)), d = (this.broken = group(q)); prop(g, 'Military_Gate', 0, 0, 1.6, 1.15); for (const s of [-1, 1]) prop(g, 'Military_Wall', s * 4.4, -0.3, 1.6, 1); prop(d, 'Rubble_Concrete_Apocalypse_F', -3.6, -0.2, 1.8, 0.8); prop(d, 'Rubble_Concrete_Apocalypse_A', 3.6, -0.2, 1.4, 0.7, 1); prop(d, 'Planks_Stack', 0.4, 0, 2, 0.8, 0.7);
    // Flags on the towers, the same as at every other place.
    this.staffs = POSTS.map(([x, z]) => ({ px: x, pz: z, hold: -1, owner: 0 })); this.poles = new Poles(scene, this.staffs, (x, z) => at(x, z) + 8.6);
    const pale = new THREE.MeshBasicMaterial({ color: '#fff3d0', transparent: true, opacity: 0.3, depthWrite: false }); this.spots = op.spots.map((s) => { const n = new THREE.Group(); n.position.set(s.x, s.y, s.z); n.rotation.y = s.yaw; const o = new THREE.Mesh(s.K.geo, paint), h = new THREE.Mesh(s.K.geo, pale); o.castShadow = o.receiveShadow = true; n.add(o, h); scene.add(n); return { q: s, o, h }; });
  }
  update(dt, S) {
    const op = this.op, R = op.R, P = R.fx.P, near = (p, r = 240) => R.match.away(p) < r, me = R.people()[0]?.s, t = (this.t += dt), Q = (k) => S.m[op.lock(k).id];
    const w = Q('sluice'); this.wheels.forEach((W, i) => { const want = (w.b[i] ? 1 - w.r[i] : w.w[i]) * 9; W.a += (want - W.a) * Math.min(1, dt * 5); W.w.rotation.set(0, 0, -W.a); });
    this.jets.forEach((J, i) => {
      const on = w.b[i] ? w.r[i] * 0.5 : 1 - w.w[i] * 0.5; J.open += (on - J.open) * Math.min(1, dt * 1.6); J.o.visible = J.open > 0.02; J.m.uniforms.open.value = Math.min(1, J.open * 1.3); const y = Math.max(WATER, R.map.land.at(J.o.position.x, J.o.position.z + 7)), fall = 5.1 - y; J.o.scale.set(0.7 + J.open * 0.9, fall, 4 + J.open * 7);
      if (J.open > 0.1 && near(J.o.position)) for (let n = 0; n < 2; n++) if (Math.random() < dt * 26 * J.open) { const a = V(J.o.position.x + rand(-2.6, 2.6), y + 0.1, J.o.position.z + J.o.scale.z + rand(-1.6, 1.2)); P.add({ p: a, v: V(rand(-1.6, 1.6), rand(1.4, 4.4), rand(-0.4, 2.6)), life: rand(0.7, 1.5), size: [0.7, rand(1.8, 3.4)], col: [0.86, 0.92, 0.93], alpha: 0.3, spr: 5 + ((Math.random() * 3) | 0), drag: 1.2, g: 3, fadeIn: 0.1 }); }
    });
    const b = Q('barge'), H = op.hull, float = Math.sin(t * 0.9) * 0.05; this.boat.visible = H.on; this.boat.position.set(H.x, H.y - 1.05 + float, H.z); this.boat.rotation.set(Math.sin(t * 0.7) * 0.012, H.yaw || 0, Math.sin(t * 1.1) * 0.018); this.whole.visible = !b.b[0] && b.s < 2; this.broken.visible = !this.whole.visible;
    const v = Math.hypot(H.x - (this.hx ?? H.x), H.z - (this.hz ?? H.z)) / Math.max(dt, 1e-3); this.hx = H.x; this.hz = H.z; if (H.on && v > 0.4 && v < 9 && near(H)) for (const s of [-1, 1]) if (Math.random() < dt * 9) { const x = H.x - H.s * -5 + H.c * s * 2, z = H.z + H.c * 5 - H.s * s * 2; P.add({ p: V(x, WATER + 0.08, z), v: V(rand(-0.6, 0.6), 0.2, rand(-0.6, 0.6)), life: rand(0.9, 1.8), size: [0.5, 1.9], col: [0.85, 0.9, 0.9], alpha: 0.25, spr: 5, drag: 1 }); }
    const T = Q('tower'); this.staffs.forEach((f, i) => { const own = T.s === 2 || T.b[i] ? 1 : 0, k = T.b[i] ? T.r[i] : T.w[i]; f.owner = own; f.hold = (own ? 1 : -1) * Math.max(0.05, 1 - k); }); this.poles.update(dt);
    for (const { q, o, h } of this.spots) { const k = S.sp[q.i], ghost = k < 1 && me?.team === op.def && Math.hypot(me.pos.x - q.x, me.pos.z - q.z) < 60; o.visible = k > 0.02; o.position.y = -(1 - k) * q.K.h; if ((h.visible = ghost)) h.material.opacity = 0.42 + 0.12 * Math.sin(t * 3); }
  }
}
