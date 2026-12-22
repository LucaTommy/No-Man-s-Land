import * as THREE from 'three';
import { terrain } from './ground.js';
import { V, rand, pick, clamp, clamp01 } from './math.js';
import { prefs } from './prefs.js';

// Blood, and what a heavy blast does to a body. How much of it is shown is a setting: 'off' (dust instead of blood), 'some' (blood on the
// ground, on walls and behind a wounded soldier) or 'full' (more of it, and a direct hit tears a body apart).

const LEVEL = { off: 0, some: 1, full: 2 }, RED = [0.3, 0.022, 0.018], DARK = [0.17, 0.012, 0.012], m4 = new THREE.Matrix4(), p3 = V(), i4 = new THREE.Vector4();
export const gore = () => LEVEL[prefs.gore] ?? 1;

/** The part of a skinned soldier that hangs on one bone, cut out as a solid piece in the space of that bone. Made once for each uniform. */
const cuts = new WeakMap();
function cut(mesh, bone) {
  let all = cuts.get(mesh.geometry); if (!all) cuts.set(mesh.geometry, (all = {})); if (all[bone.name]) return all[bone.name];
  const S = mesh.skeleton, G = mesh.geometry, A = G.attributes, I = G.index, n = I ? I.count : A.position.count, mine = new Set(); bone.traverse((b) => { const k = S.bones.indexOf(b); if (k >= 0) mine.add(k); });
  const to = m4.copy(S.boneInverses[S.bones.indexOf(bone)]).multiply(mesh.bindMatrix), at = (i) => (I ? I.getX(i) : i), on = (i) => { i4.fromBufferAttribute(A.skinWeight, i); let k = 0, w = -1; for (let j = 0; j < 4; j++) if (i4.getComponent(j) > w) { w = i4.getComponent(j); k = j; } return mine.has(A.skinIndex.getComponent(i, k)); };
  const P = [], C = []; for (let i = 0; i < n; i += 3) { const t = [at(i), at(i + 1), at(i + 2)]; if (t.filter(on).length < 2) continue; for (const k of t) { p3.fromBufferAttribute(A.position, k).applyMatrix4(to); P.push(p3.x, p3.y, p3.z); if (A.color) C.push(A.color.getX(k), A.color.getY(k), A.color.getZ(k)); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); if (C.length) g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.computeVertexNormals(); return (all[bone.name] = P.length ? g : null);
}

/** One limb comes off and flies. The bone it hung on shrinks to nothing, until `whole` gives it back. */
function sever(f, name, vel) {
  const B = f.char.bones[name], S = f.char.skins[f.char.skin]; if (!B || f.torn?.includes(name)) return; B.updateWorldMatrix(true, false); const at = B.getWorldPosition(V());
  for (const m of S.meshes) { const g = cut(m, B); if (!g) continue; const o = new THREE.Mesh(g, m.material); B.matrixWorld.decompose(o.position, o.quaternion, o.scale); o.castShadow = true; f.fx.limb(o, vel, V(rand(-11, 11), rand(-11, 11), rand(-11, 11))); }
  (f.torn ||= []).push(name); B.scale.setScalar(0.001); f.fx.gush(at, vel, 1);
}
/** Whole again, for the next one who wears this body. */
export function whole(f) { for (const n of f.torn || []) f.char.bones[n].scale.setScalar(1); f.torn = null; }

/** Called when it is certain that nobody will get up again. Only a heavy blast, or a very heavy bullet to the head, does more than kill. */
export function tear(f) {
  const b = f.blow; if (!b || b.torn || gore() < 2 || !f.char.root.visible) return; b.torn = true; const w = b.blast, up = () => V(rand(-1, 1), 0, rand(-1, 1));
  if (!w) { if (b.zone === 'head' && b.n > 150) { sever(f, 'Head', b.dir.clone().multiplyScalar(rand(2, 4)).add(V(0, rand(2, 3.5), 0))); } return; }
  if (b.n < 70) return; const near = f.chest.distanceTo(w.at), k = clamp01((b.n - 70) / 240) + clamp01(1 - near / 3) * 0.7, n = Math.min(4, Math.round(k * 3 + rand(-0.4, 0.8))); if (n < 1) return;
  const L = ['LeftLeg', 'RightLeg', 'LeftForeArm', 'RightForeArm', 'LeftArm', 'RightArm', 'LeftUpLeg', 'RightUpLeg'].slice(0, k > 1 ? 8 : 4).map((name) => ({ name, d: f.char.bones[name].getWorldPosition(V()).distanceTo(w.at) + rand(0, 0.6) })).sort((x, y) => x.d - y.d), side = new Set();
  for (const { name } of L) { const s = name.replace(/(Up|Fore)?(Leg|Arm)$/, '$2'); if (side.has(s)) continue; side.add(s); const at = f.char.bones[name].getWorldPosition(V()), d = at.sub(w.at).setY(0).normalize(); sever(f, name, d.multiplyScalar(rand(3, 8)).add(up()).add(V(0, rand(4, 8.5), 0))); if (side.size >= n) break; }
  if (k > 1.35 && Math.random() < 0.5) sever(f, 'Head', up().multiplyScalar(3).add(V(0, rand(5, 8), 0))); f.fx.burst(f.chest, k);
}

/** A soldier who is badly hurt leaves drops behind. */
export function drip(f, dt) {
  if (f.hp > f.max * 0.4 || !gore()) return; f.drops = (f.drops || 0) + Math.hypot(f.vel.x, f.vel.z) * dt + dt * 0.25; if (f.drops < 0.9) return; f.drops = rand(0, 0.35); const x = f.pos.x + rand(-0.18, 0.18), z = f.pos.z + rand(-0.18, 0.18); if (f.pos.y < terrain.at(x, z) + 0.3) f.fx.blood.add(V(x, terrain.at(x, z), z), terrain.normal(x, z), rand(0.08, 0.2));
}

/** What the effects need for blood; mixed into Fx. */
export const Blood = {
  /** A bullet goes in: a red mist, drops behind the body, and a splash on the ground or on the wall behind. */
  hitBody(p, dir, power = 1) {
    const G = gore(), k = Math.min(2, power), P = this.P; if (!G) { for (let i = 0; i < 4 * k; i++) P.add({ p: p.clone(), v: dir.clone().multiplyScalar(rand(0.4, 2)).add(V(rand(-0.6, 0.6), rand(0, 0.8), rand(-0.6, 0.6))), life: rand(0.25, 0.6), size: [0.07, rand(0.22, 0.4) * k], col: [0.5, 0.47, 0.42], alpha: 0.34, spr: pick([5, 6, 7]), drag: 5 }); return; }
    const m = G > 1 ? 1.6 : 1.15; for (let i = 0; i < 5 * k * m; i++) P.add({ p: p.clone(), v: dir.clone().multiplyScalar(rand(0.4, 3.2)).add(V(rand(-0.7, 0.7), rand(0, 0.9), rand(-0.7, 0.7))), life: rand(0.25, 0.65), size: [0.07, rand(0.24, 0.48) * k], col: RED, alpha: 0.5, spr: pick([5, 6, 7]), drag: 5, g: 1.5 });
    for (let i = 0; i < 10 * k * m; i++) P.add({ p: p.clone(), v: dir.clone().multiplyScalar(rand(1, 6.5)).add(V(rand(-1.5, 1.5), rand(0, 2.4), rand(-1.5, 1.5))), life: rand(0.35, 0.8), size: [rand(0.02, 0.04), 0.014], col: RED, spr: 18, hold: 0.8, streak: rand(0.02, 0.04), g: 10, drag: 1 });
    const flat = V(dir.x, 0, dir.z), l = flat.length() || 1; flat.divideScalar(l); const wall = this.solids?.ray(p.x, p.y, p.z, flat.x, 0, flat.z, 2.2);
    if (wall && wall.distance > 0.02 && Math.random() < 0.8) { for (let i = 0; i < (G > 1 ? 3 : 1); i++) { const y = p.y + rand(-0.3, 0.35), o = rand(-0.3, 0.3) * i, q = V(p.x + flat.x * wall.distance - wall.nz * o, y, p.z + flat.z * wall.distance + wall.nx * o); if (y > terrain.at(q.x, q.z) + 0.1) this.blood.add(q, V(wall.nx, 0, wall.nz), rand(0.3, 0.7) * Math.min(1.5, k)); } }
    else for (let i = 0; i < (G > 1 ? 3 : 1); i++) if (Math.random() < 0.7) this.splash(p.x + flat.x * rand(0.3, 1.2 + i * 0.6) + rand(-0.2, 0.2), p.z + flat.z * rand(0.3, 1.2 + i * 0.6) + rand(-0.2, 0.2), rand(0.25, 0.6) * k);
  },
  splash(x, z, size, secs = 0) { const y = terrain.at(x, z); this.blood.add(V(x, y, z), terrain.normal(x, z), size, secs); },
  /** Under somebody who does not move any more it spreads slowly. */
  pool(p, k = 1) { const G = gore(); if (!G || p.y > terrain.at(p.x, p.z) + 0.6) return; this.splash(p.x, p.z, rand(0.95, 1.35) * k * (G > 1 ? 1.35 : 1), 7); if (G > 1) for (let i = 0; i < 3; i++) this.splash(p.x + rand(-0.6, 0.6), p.z + rand(-0.6, 0.6), rand(0.2, 0.5) * k, 4); },
  gush(p, vel, k) { for (let i = 0; i < 14 * k; i++) this.P.add({ p: p.clone(), v: vel.clone().multiplyScalar(rand(0.1, 0.8)).add(V(rand(-1.6, 1.6), rand(0, 3), rand(-1.6, 1.6))), life: rand(0.4, 1), size: [rand(0.03, 0.06), 0.02], col: RED, spr: 18, hold: 0.8, streak: 0.03, g: 10, drag: 0.7 }); },
  /** Close to a big blast: a cloud of red that is gone in a second, and stains all round. */
  burst(p, k) {
    for (let i = 0; i < 16; i++) this.P.add({ p: p.clone(), v: V(rand(-4, 4), rand(0, 5), rand(-4, 4)), life: rand(0.4, 1), size: [0.25, rand(0.8, 1.6)], col: pick([RED, DARK]), alpha: 0.45, spr: pick([5, 6, 7]), drag: 4, g: 2, fadeIn: 0.03 });
    for (let i = 0; i < 30; i++) this.P.add({ p: p.clone(), v: V(rand(-7, 7), rand(2, 9), rand(-7, 7)), life: rand(0.6, 1.4), size: [rand(0.04, 0.09), 0.03], col: pick([RED, DARK]), spr: 18, hold: 0.8, streak: 0.02, g: 11, drag: 0.6 });
    for (let i = 0; i < 6 + 3 * k; i++) { const a = rand(6.28), q = rand(0.4, 3.2); this.after(rand(0.1, 0.7), () => this.splash(p.x + Math.cos(a) * q, p.z + Math.sin(a) * q, rand(0.2, 0.7))); }
  },
  /** A limb on its way through the air. It stays for a while, like the bodies. */
  limb(o, v, w) { const L = (this.limbs ||= []); if (L.length > 27) this.scene.remove(L.shift().o); this.scene.add(o); L.push({ o, v, w, r: 0.07, rest: false, t: 0, hits: 0, mag: true, drop: 0 }); },
  bleed(dt) {
    const L = this.limbs; if (!L?.length) return; for (const b of L) { this.stepBody(b, dt); b.age = (b.age || 0) + dt; if (b.rest) { if (!b.wet) { b.wet = true; this.splash(b.o.position.x, b.o.position.z, rand(0.35, 0.6), 3); } } else if ((b.drop -= dt) < 0) { b.drop = 0.035; this.P.add({ p: b.o.position.clone(), v: b.v.clone().multiplyScalar(0.25), life: rand(0.4, 0.8), size: [rand(0.03, 0.055), 0.02], col: RED, spr: 18, hold: 0.8, g: 9, streak: 0.02 }); } if (b.age > 14) b.o.position.y -= dt * 0.25; }
    this.limbs = L.filter((b) => { if (b.age < 16) return true; this.scene.remove(b.o); return false; });
  },
  sweepLimbs() { for (const b of this.limbs || []) this.scene.remove(b.o); this.limbs = []; },
};
/** How a body falls: what killed it decides. */
export function fall(f, dir, at, n, blast, zone) {
  const R = f.ragdoll, quick = Math.hypot(f.vel.x, f.vel.z), flat = V(dir.x, 0, dir.z).normalize(), low = f.prone || f.crouching;
  if (blast) { R.blast(blast.at, blast.power * rand(0.95, 1.25)); R.spin(rand(-1, 1) * clamp(blast.power * 0.35, 1.5, 6), flat); return 'thrown'; }
  if (zone === 'fire') { R.hold({ T: rand(1.1, 1.7), k: 1, mode: 'burn', dir: V(rand(-1, 1), 0, rand(-1, 1)).normalize(), v: 1.6 }); return 'burn'; }
  if (n > 85) { R.push(at, dir.clone().setY(dir.y + 0.22), clamp(3 + n / 26, 5, 8.5)); R.spin(rand(-2, 2), flat); return 'hurled'; }
  if (zone === 'head') { R.push(at, dir.clone().setY(0.1), 4.6); if (!low && quick < 3) R.hold({ T: rand(0.28, 0.45), k: 0.75, mode: 'drop', dir: flat, v: 0 }); return 'drop'; }
  R.push(at, dir.clone().setY(dir.y + 0.15), clamp(1.6 + n / 26, 2, 6)); if (low) return 'slump'; if (quick > 3.4) { R.spin(rand(-1.5, 1.5), flat); return 'tumble'; }
  const x = Math.random(); if (zone === 'back') R.hold({ T: 0.9, k: 0.9, mode: 'clutch', dir: flat, v: 0.35 }); else if (x < 0.5) R.hold({ T: rand(0.55, 1.05), k: 1, mode: 'clutch', dir: flat, v: rand(0.7, 1.5) }); else if (x < 0.72) { R.turn(rand(3, 5) * (Math.random() < 0.5 ? -1 : 1)); R.hold({ T: 0.4, k: 0.8, mode: 'drop', dir: flat, v: 0.8 }); } return 'stagger';
}
