import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { V, air } from '../stage/kit.js';

// The people of the headquarters. The pack has standing, walking and running; everything else is a pose made here by pointing arms and
// legs somewhere, with a little breath and a wandering look on top. x is their left, z is where they face.

const DYE = { Soldier: { MI_35_GreenMedium: '#66737c', MI_34_GreenDark: '#3c464e', MI_09_BrownDarkest: '#4a5157' }, Infantry: { MI_35_GreenMedium: '#5d4a2c', MI_37_GreenLight: '#97794c', MI_10_BrownDark: '#73603f' } }, SKIN = '#b98463';
const LIMBS = [['LU', 'LeftUpLeg', 'LeftLeg'], ['LL', 'LeftLeg', 'LeftFoot'], ['RU', 'RightUpLeg', 'RightLeg'], ['RL', 'RightLeg', 'RightFoot'], ['LA', 'LeftArm', 'LeftForeArm'], ['LF', 'LeftForeArm', 'LeftHand'], ['RA', 'RightArm', 'RightForeArm'], ['RF', 'RightForeArm', 'RightHand']];
const STAND = { LU: [0.07, -1, 0.02], LL: [0.02, -1, -0.03], RU: [-0.09, -1, 0.04], RL: [-0.03, -1, -0.04], LA: [0.22, -1, 0.02], LF: [0.1, -1, 0.25], RA: [-0.22, -1, 0.02], RF: [-0.1, -1, 0.25] };
export const POSES = {
  stand: {}, belt: { LA: [0.62, -0.8, -0.1], LF: [-0.75, -0.55, 0.35], RA: [-0.62, -0.8, -0.1], RF: [0.75, -0.55, 0.35] }, folded: { LA: [0.3, -0.85, 0.3], LF: [-0.92, 0.12, 0.35], RA: [-0.3, -0.85, 0.3], RF: [0.92, 0.05, 0.42] },
  lean: { bend: 0.5, LA: [0.35, -0.85, 0.5], LF: [-0.05, -0.8, 0.55], RA: [-0.35, -0.85, 0.45], RF: [0.05, -0.75, 0.62], nod: 0.15 }, point: { bend: 0.2, LA: [0.45, -0.85, 0], LF: [-0.6, -0.6, 0.4], RA: [-0.3, -0.45, 0.8], RF: [0.1, -0.35, 0.9], nod: 0.25 },
  sit: { down: 0.47, bend: 0.22, LU: [0.2, -0.12, 1], LL: [0.03, -1, 0.08], RU: [-0.2, -0.12, 1], RL: [-0.03, -1, 0.16], LA: [0.2, -0.8, 0.45], LF: [-0.3, -0.35, 0.9], RA: [-0.2, -0.8, 0.45], RF: [0.3, -0.35, 0.9] }, warm: { down: 0.47, bend: 0.3, LU: [0.2, -0.12, 1], LL: [0.03, -1, 0.08], RU: [-0.2, -0.12, 1], RL: [-0.03, -1, 0.16], LA: [0.15, -0.55, 0.75], LF: [-0.05, 0.05, 1], RA: [-0.15, -0.55, 0.75], RF: [0.05, 0.05, 1] },
  write: { down: 0.44, bend: 0.3, nod: 0.3, LU: [0.2, -0.1, 1], LL: [0.03, -1, 0.05], RU: [-0.2, -0.1, 1], RL: [-0.03, -1, 0.1], LA: [0.3, -0.75, 0.5], LF: [-0.45, -0.05, 0.9], RA: [-0.3, -0.75, 0.5], RF: [0.3, -0.05, 0.95] },
  glass: { bend: -0.05, LA: [0.55, 0.05, 0.75], LF: [-0.75, 0.55, -0.2], RA: [-0.55, 0.05, 0.75], RF: [0.75, 0.55, -0.2] }, fix: { down: 0.4, bend: 0.35, LU: [0.25, -0.25, 1], LL: [0, -1, -0.1], RU: [-0.12, -0.9, 0.2], RL: [0, -0.35, -1], LA: [0.2, -0.2, 0.9], LF: [-0.15, 0.25, 0.95], RA: [-0.2, -0.35, 0.9], RF: [0.1, 0.35, 0.9] },
  guard: { LA: [0.3, -0.75, 0.55], LF: [-0.75, 0.25, 0.6], RA: [-0.45, -0.85, 0.05], RF: [0.75, -0.2, 0.62] },
};

const q = new THREE.Quaternion(), pq = new THREE.Quaternion(), a = V(), b = V(), c = V();
/** Everything one body is made of, as a single skinned mesh with its colours in the corners. */
function weld(list) {
  const g = new THREE.BufferGeometry(), all = { position: [], normal: [], skinIndex: [], skinWeight: [], color: [] }, I = []; let base = 0, C = new THREE.Color();
  for (const o of list) { const G = o.geometry, n = G.attributes.position.count; for (const k of ['position', 'normal', 'skinIndex', 'skinWeight']) { const A = G.attributes[k], w = A.itemSize; for (let i = 0; i < n; i++) for (let e = 0; e < w; e++) all[k].push(A.getComponent(i, e)); } C.copy(o.material.color); if (/Skin/.test(o.material.name)) C.set(SKIN); const D = DYE[o.name.split('_')[0]] || DYE[o.parent.name]; if (D?.[o.material.name]) C.set(D[o.material.name]); if (/Orange/.test(o.material.name)) C.set('#6f5a44'); for (let i = 0; i < n; i++) all.color.push(C.r, C.g, C.b); for (let i = 0; i < G.index.count; i++) I.push(G.index.getX(i) + base); base += n; }
  for (const k in all) g.setAttribute(k, k === 'skinIndex' ? new THREE.Uint16BufferAttribute(all[k], 4) : new THREE.Float32BufferAttribute(all[k], k === 'skinWeight' ? 4 : 3)); g.setIndex(I); return g;
}

export class Crew {
  constructor(file) {
    this.clips = file.animations; const bodies = new Map(); file.scene.updateMatrixWorld(true); file.scene.traverse((o) => { if (!o.isSkinnedMesh) return; const k = /^(Infantry|Soldier|Coalition|Pact)/.exec(o.name)?.[1] || o.parent.name; if (!bodies.has(k)) bodies.set(k, []); bodies.get(k).push(o); });
    this.mat = air(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })); this.kinds = [...bodies].map(([name, L]) => { const G = weld(L), first = L[0]; return { G, first, name }; }); this.file = file; this.men = [];
  }
  /** Somebody: which uniform, where, looking where, doing what. walk: [[x, z], ...] a round they walk for ever. */
  add(root, kind, p, yaw, pose = 'stand', { walk = null, high = 1.8, look = 0.35, still = false } = {}) {
    const K = this.kinds[kind % this.kinds.length], S = clone(this.file.scene); let sk = null; S.traverse((o) => { if (o.isSkinnedMesh) { sk ||= o; } }); const m = new THREE.SkinnedMesh(K.G, this.mat), drop = []; S.traverse((o) => { if (o.isSkinnedMesh) drop.push(o); }); const home = sk.parent; for (const o of drop) o.removeFromParent(); m.bind(sk.skeleton, sk.bindMatrix); m.frustumCulled = false; m.castShadow = true; m.receiveShadow = false; home.add(m);
    const B = {}; S.traverse((o) => { if (o.isBone) B[o.name] = o; }); const g = new THREE.Group(); g.add(S); g.position.copy(p); g.rotation.y = yaw; root.add(g); const man = { g, B, m, look, seed: this.men.length * 1.7 + 0.6, walk, d: 0, still }; g.updateMatrixWorld(true); this.men.push(man);
    if (walk) { man.mix = new THREE.AnimationMixer(S); man.mix.clipAction(this.clips.find((k) => k.name === 'walk')).play(); return man; } this.pose(man, POSES[pose]); return man;
  }
  aim(man, bone, child, dir) { const o = man.B[bone], e = man.B[child]; o.getWorldPosition(a); e.getWorldPosition(b); b.sub(a).normalize(); c.set(...dir).normalize().applyQuaternion(man.g.quaternion); q.setFromUnitVectors(b, c); o.getWorldQuaternion(pq); pq.premultiply(q); o.parent.getWorldQuaternion(q).invert(); o.quaternion.copy(q.multiply(pq)); o.updateWorldMatrix(false, true); }
  pose(man, P) {
    const X = { ...STAND, ...P }, B = man.B; if (P.down) B.Hips.position.y -= P.down * (B.Hips.position.y > 10 ? 100 : 1); for (const n of ['Spine', 'Spine1', 'Spine2']) B[n].rotateX((P.bend || 0) / 3); B.Neck.rotateX((P.nod || 0) - (P.bend || 0) * 0.3); man.g.updateMatrixWorld(true); for (const [k, n, e] of LIMBS) this.aim(man, n, e, X[k]); man.rest = Object.fromEntries(['Spine1', 'Head', 'Neck', 'LeftForeArm', 'RightForeArm'].map((n) => [n, B[n].quaternion.clone()]));
  }
  /** Puts something into a hand. */
  give(man, o, hand = 'RightHand') { man.B[hand].add(o); return o; }
  update(t, dt) {
    for (const n of this.men) {
      if (n.mix) { n.mix.update(dt); const W = n.walk, L = W.map((p, i) => { const r = W[(i + 1) % W.length]; return Math.hypot(r[0] - p[0], r[1] - p[1]); }), all = L.reduce((x, y) => x + y, 0); n.d = (n.d + dt * (n.pace || 1.25)) % all; let d = n.d, i = 0; while (d > L[i]) d -= L[i++]; const p = W[i], r = W[(i + 1) % W.length], k = d / L[i]; n.g.position.x = p[0] + (r[0] - p[0]) * k; n.g.position.z = p[1] + (r[1] - p[1]) * k; n.g.position.y = this.floor(n.g.position.x, n.g.position.z); const yaw = Math.atan2(r[0] - p[0], r[1] - p[1]); let e = ((yaw - n.g.rotation.y + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; n.g.rotation.y += e * Math.min(1, dt * 5); continue; }
      const s = n.seed, R = n.rest; n.B.Spine1.quaternion.copy(R.Spine1); n.B.Spine1.rotateX(Math.sin(t * 1.5 + s) * 0.014); n.B.Head.quaternion.copy(R.Head); n.B.Head.rotateY(Math.sin(t * 0.31 + s * 3) * Math.sin(t * 0.17 + s) * n.look); n.B.Head.rotateX(Math.sin(t * 0.43 + s) * 0.05); if (n.busy) for (const h of ['Left', 'Right']) { const f = n.B[`${h}ForeArm`]; f.quaternion.copy(R[`${h}ForeArm`]); f.rotateX(Math.max(0, Math.sin(t * n.busy + (h === 'Left' ? 0 : 2.2))) * Math.max(0, Math.sin(t * 0.7 + s)) * 0.09); }
    }
  }
  /** The uniform of an army: 0 Germany or the Pact, 1 the United States or the Coalition. */
  side(team) { return Math.max(0, this.kinds.findIndex((k) => (team ? /^(Infantry|Coalition)/ : /^(Soldier|Pact)/).test(k.name))); }
  /** Somebody goes away again. */
  remove(man) { const i = this.men.indexOf(man); if (i < 0) return; this.men.splice(i, 1); man.g.removeFromParent(); man.m.skeleton.dispose(); }
  clear() { for (const n of this.men) { n.g.removeFromParent(); n.mix?.stopAllAction(); n.m.skeleton.dispose(); } this.men = []; for (const k of this.kinds) k.G.dispose(); this.mat.dispose(); }
}
