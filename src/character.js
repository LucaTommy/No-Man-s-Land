import { bodyLook } from './look.js';
import { terrain } from './ground.js';
import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V, clamp, clamp01, lerp, smooth, damp, wrap, dampAngle, frameQuat, Spring } from './math.js';

const UP = V(0, 1, 0), DOWN = V(0, -1, 0);
const GRID = { x: -0.36, y: 0.7, s: 0.02, w: 37, h: 53 };      // torso height map, metres in the rest pose
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion();
const a = V(), b = V(), c = V(), d = V(), e = V(), sp = V(), ss = V();
// Where a bone is, as it was last worked out. three's own getWorldPosition works out every bone above it again, five thousand times a frame
// for fifteen soldiers. While a body is being posed that is never needed: whoever moves a bone brings everything below it up to date.
export const spot = (o, out) => out.setFromMatrixPosition(o.matrixWorld);
const faces = (o, out) => { o.matrixWorld.decompose(sp, out, ss); return out; };

// One step of one leg, as keys of the swing: [time, forward (-1 = where it left the ground, 1 = where it lands), ankle height, toes down].
const TOE = [0.19, 0.113], FLAT = 0.113, LEG_FRONT = 0.3;
const SWING = {
  walk: [[0, -1, 0.1, 0.8], [0.32, -0.45, 0.13, 0.65], [0.66, 0.5, 0.075, 0], [0.88, 1.02, 0.035, -0.28], [1, 1, 0, -0.2]],
  jog: [[0, -1, 0.11, 0.95], [0.3, -0.85, 0.27, 1.25], [0.6, 0.25, 0.19, 0.45], [0.86, 1.12, 0.06, -0.12], [1, 1, 0, -0.08]],
  run: [[0, -1, 0.12, 1.05], [0.3, -0.82, 0.43, 1.65], [0.58, 0.35, 0.34, 0.75], [0.84, 1.3, 0.11, -0.1], [1, 1, 0, -0.05]],
};
/** Smooth curve through the keys; writes [forward, height, pitch]. */
function swing(K, t, out) {
  let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++; const p = K[i], q = K[i + 1], o = K[Math.max(0, i - 1)], r = K[Math.min(K.length - 1, i + 2)], h = q[0] - p[0], u = (t - p[0]) / h, u2 = u * u, u3 = u2 * u;
  for (let k = 1; k < 4; k++) { const m = ((q[k] - o[k]) / (q[0] - o[0])) * h, n = ((r[k] - p[k]) / (r[0] - p[0])) * h; out[k - 1] = p[k] * (2 * u3 - 3 * u2 + 1) + m * (u3 - 2 * u2 + u) + q[k] * (3 * u2 - 2 * u3) + n * (u3 - u2); } return out;
}
const s1 = [0, 0, 0], s2 = [0, 0, 0], s3 = [0, 0, 0], step = { z: 0, y: 0, pitch: 0, down: false };

/** Every soldier comes as five meshes, one per colour. Sewn into one with the colours painted on, a full battle takes a fifth of the work. */
const sewn = new WeakSet();
function sew(scene) {
  if (sewn.has(scene)) return; sewn.add(scene); const nodes = []; scene.traverse((o) => { if (o.isGroup && o.children.filter((c) => c.isSkinnedMesh).length > 1) nodes.push(o); });
  for (const node of nodes) {
    const list = node.children.filter((c) => c.isSkinnedMesh), m0 = list[0].material, same = (m) => !m.map && !m.normalMap && !m.transparent && m.roughness === m0.roughness && m.metalness === m0.metalness && m.side === m0.side && m.emissive?.getHex() === 0;
    if (!list.every((o) => same(o.material) && o.bindMatrix.equals(list[0].bindMatrix) && o.skeleton.bones.every((x, i) => x === list[0].skeleton.bones[i]) && o.matrix.equals(list[0].matrix))) continue;
    const geo = mergeGeometries(list.map((o) => { const g = o.geometry.clone(), n = g.attributes.position.count, c = o.material.color, C = new Float32Array(n * 3); for (let i = 0; i < n; i++) C.set([c.r, c.g, c.b], i * 3); g.deleteAttribute('uv'); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); return g; })); if (!geo) continue;
    const mat = m0.clone(); mat.name = 'Uniform'; mat.color.set('#fff'); mat.vertexColors = true; const one = new THREE.SkinnedMesh(geo, mat); one.name = `${node.name}_All`; one.position.copy(list[0].position); one.quaternion.copy(list[0].quaternion); one.scale.copy(list[0].scale);
    if (list[0].morphTargetDictionary) { one.morphTargetDictionary = { ...list[0].morphTargetDictionary }; one.morphTargetInfluences = list[0].morphTargetInfluences.map(() => 0); } one.bind(list[0].skeleton, list[0].bindMatrix); for (const o of list) node.remove(o); node.add(one);
  }
}

/**
 * Rigged character. The pack only ships idle/walk/run, so those clips drive the legs and the rest is layered on:
 *   clips (arms only) -> hips and legs by a stride of our own + foot IK (strafing, crouch, slopes) -> spine aim twist -> head look -> arm IK on the gun
 * The rest pose faces +Z with the left side on +X.
 */
export class Character {
  constructor(gltf) {
    this.root = new THREE.Group();
    sew(gltf.scene); const body = clone(gltf.scene); this.root.add(body);
    this.skins = [];
    const bones = (this.bones = {});
    body.traverse((o) => {
      if (o.isBone) bones[o.name] = o;
      if (o.isSkinnedMesh) { o.material.flatShading = true; bodyLook(o.material); o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; }
    });
    // A multi-material character is imported as a Group of skinned meshes.
    for (const n of ['Soldier', 'Swat', 'Infantry', 'Operative', 'Pact', 'Coalition']) {
      const node = body.getObjectByName(n);
      if (node) { const meshes = []; node.traverse((o) => o.isSkinnedMesh && meshes.push(o)); this.skins.push({ name: n, node, meshes }); }
    }
    this.skins[0].meshes[0].skeleton.pose();
    this.root.updateMatrixWorld(true);

    // Rest pose measurements used by every IK solve.
    this.rest = {};
    for (const n in bones) {
      const r = { pos: V(), quat: new THREE.Quaternion(), local: bones[n].quaternion.clone(), lpos: bones[n].position.clone() };
      bones[n].matrixWorld.decompose(r.pos, r.quat, a);
      this.rest[n] = r;
    }
    this.chestInv = bones.Spine2.matrixWorld.clone().invert(); this.mapFronts();
    const limb = (names, pole, child) => names.map((n, i) => {
      const dir = this.rest[names[i + 1] || child].pos.clone().sub(this.rest[n].pos);
      return { bone: bones[n], len: dir.length(), k: frameQuat(dir, pole).invert().multiply(this.rest[n].quat) };
    });
    const hand = (n, x) => ({ bone: bones[n], k: frameQuat(V(x, 0, 0), DOWN).invert().multiply(this.rest[n].quat) });
    this.armL = [...limb(['LeftArm', 'LeftForeArm'], V(0, 0, -1), 'LeftHand'), hand('LeftHand', 1)];
    this.armR = [...limb(['RightArm', 'RightForeArm'], V(0, 0, -1), 'RightHand'), hand('RightHand', -1)];
    this.legL = limb(['LeftUpLeg', 'LeftLeg'], V(0, 0, 1), 'LeftFoot');
    this.legR = limb(['RightUpLeg', 'RightLeg'], V(0, 0, 1), 'RightFoot');

    this.mixer = new THREE.AnimationMixer(body);
    this.act = {};
    for (const clip of gltf.animations) {
      const ac = this.mixer.clipAction(clip); ac.play(); ac.setEffectiveWeight(clip.name === 'idle' ? 1 : 0);
      this.act[clip.name] = ac;
    }
    this.measureClips();

    this.clip = {}; this.phase = 0; this.hips = Math.PI; this.backward = false; this.wWalk = 0; this.wRun = 0; this.move = 0; this.residual = 0;
    this.crouch = 0; this.air = 0; this.sprint = 0; this.idleT = 0; this.turning = 0;
    this.land = new Spring(170, 17); this.lean = new Spring(70, 13); this.flinch = new Spring(220, 17); this.sway = new Spring(220, 17);
    this.contact = { L: false, R: false };
    this.chestW = new THREE.Matrix4(); this.chestL = new THREE.Matrix4(); this.chestF = V();
    this.free = { L: { pos: V(), quat: new THREE.Quaternion() }, R: { pos: V(), quat: new THREE.Quaternion() } };
    this.setSkin(0);
  }

  setSkin(i) { this.skin = (i + this.skins.length) % this.skins.length; this.skins.forEach((s, j) => (s.node.visible = j === this.skin)); return this.skins[this.skin].name; }

  /**
   * How far the chest sticks out, per skin: a 2 cm height map of the torso seen from the front in the rest pose. It rides on
   * the upper spine, so guns and hands can be rested against the vest instead of sinking into it.
   */
  mapFronts() {
    if (Character.fronts) return;
    const W = GRID.w, H = GRID.h, v = [V(), V(), V()];
    Character.fronts = this.skins.map(({ meshes }) => {
      const map = new Float32Array(W * H).fill(-9);
      for (const m of meshes) {
        const g = m.geometry, ix = g.index, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, n = ix ? ix.count : g.attributes.position.count;
        const torso = (i) => { let w = -1, b = 0; for (let k = 0; k < 4; k++) { const x = sw.getComponent(i, k); if (x > w) { w = x; b = si.getComponent(i, k); } } return /Spine|Hips|Shoulder/.test(m.skeleton.bones[b].name); };
        for (let i = 0; i < n; i += 3) {
          const t = [0, 1, 2].map((k) => (ix ? ix.getX(i + k) : i + k)); if (t.filter(torso).length < 2) continue;
          t.forEach((j, k) => { m.getVertexPosition(j, v[k]); v[k].applyMatrix4(m.matrixWorld); });
          const [A, B, C] = v, det = (B.x - A.x) * (C.y - A.y) - (C.x - A.x) * (B.y - A.y); if (Math.abs(det) < 1e-9) continue;
          const span = (k, o, max) => [Math.max(0, Math.ceil((Math.min(A[k], B[k], C[k]) - o) / GRID.s)), Math.min(max - 1, Math.floor((Math.max(A[k], B[k], C[k]) - o) / GRID.s))];
          const [x0, x1] = span('x', GRID.x, W), [y0, y1] = span('y', GRID.y, H);
          for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
            const px = GRID.x + x * GRID.s - A.x, py = GRID.y + y * GRID.s - A.y;
            const u = (px * (C.y - A.y) - (C.x - A.x) * py) / det, w = ((B.x - A.x) * py - px * (B.y - A.y)) / det;
            if (u >= -0.01 && w >= -0.01 && u + w <= 1.01) map[y * W + x] = Math.max(map[y * W + x], A.z + (B.z - A.z) * u + (C.z - A.z) * w);
          }
        }
      }
      // Slope the outline away, so a stock sliding off the shoulder does not jump.
      for (let pass = 0; pass < 8; pass++) {
        const src = map.slice();
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (src[y * W + x] < -8) {
          let best = -9; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + a, Y = y + b; if (X >= 0 && Y >= 0 && X < W && Y < H) best = Math.max(best, src[Y * W + X]); }
          if (best > -8) map[y * W + x] = best - 0.03;
        }
      }
      return map;
    });
  }

  /** Call once per frame after the spine is posed: rest-pose space <-> world for whatever the chest is doing now. */
  chestFrame() { this.chestW.multiplyMatrices(this.bones.Spine2.matrixWorld, this.chestInv); this.chestL.copy(this.chestW).invert(); this.chestF.set(0, 0, 1).transformDirection(this.chestW); }

  /** Depth of a world point behind the front of the chest (0 when clear, or when it is round the back). */
  sink(p, pad = 0) {
    const q = a.copy(p).applyMatrix4(this.chestL), m = Character.fronts[this.skin], x = (q.x - GRID.x) / GRID.s, y = (q.y - GRID.y) / GRID.s, i = Math.floor(x), j = Math.floor(y);
    if (i < 0 || j < 0 || i >= GRID.w - 1 || j >= GRID.h - 1) return 0;
    const fx = x - i, fy = y - j, o = j * GRID.w + i, z = lerp(lerp(m[o], m[o + 1], fx), lerp(m[o + GRID.w], m[o + GRID.w + 1], fx), fy), s = z + pad - q.z;
    return s <= 0 ? 0 : s < 0.16 ? s : Math.max(0, 0.16 * (1 - (s - 0.16) / 0.2));      // fades out towards the back, so nothing pops
  }

  setGrip(l, r) {
    for (const m of this.skins[this.skin].meshes) {
      const t = m.morphTargetDictionary; if (!t) continue;
      m.morphTargetInfluences[t.GripL] = l; m.morphTargetInfluences[t.GripR] = r;
    }
  }

  /** Samples walk/run so both can be phase-matched on the left foot strike and played at true ground speed. */
  measureClips() {
    const N = 48;
    if (Character.clips) { for (const n in Character.clips) this.act[n].userData = Character.clips[n]; return; }
    for (const n of ['walk', 'run']) {
      for (const k in this.act) this.act[k].setEffectiveWeight(k === n ? 1 : 0);
      const ac = this.act[n], dur = ac.getClip().duration, z = [], y = [];
      for (let i = 0; i < N; i++) {
        ac.time = (i / N) * dur; this.mixer.update(0); this.root.updateMatrixWorld(true);
        this.bones.LeftFoot.getWorldPosition(a); z.push(a.z); y.push(a.y);
      }
      let front = 0; z.forEach((v, i) => { if (v > z[front]) front = i; });
      const lo = Math.min(...y); let dist = 0, cnt = 0;
      for (let i = 0; i < N; i++) { const j = (i + 1) % N, dz = z[j] - z[i]; if (dz < 0 && y[i] < lo + 0.05) { dist -= dz; cnt++; } }
      const speed = dist / ((cnt / N) * dur);
      ac.userData = { dur, offset: front / N, stride: speed * dur };
    }
    for (const k in this.act) this.act[k].setEffectiveWeight(k === 'idle' ? 1 : 0);
    Character.clips = { walk: this.act.walk.userData, run: this.act.run.userData };
  }

  setWorldQuat(bone, q) {
    faces(bone.parent, q3).invert();
    bone.quaternion.copy(q3.multiply(q)); bone.updateMatrixWorld(true);
  }

  /** Two-bone IK. `pole` is the world direction the joint should point. */
  limb(chain, target, pole) {
    const [u, l] = chain;
    spot(u.bone, a); b.subVectors(target, a);
    const dist = clamp(b.length(), Math.abs(u.len - l.len) + 0.02, (u.len + l.len) * 0.9985); b.normalize();
    const p = c.copy(pole).addScaledVector(b, -pole.dot(b)).normalize();
    const cos = (u.len * u.len + dist * dist - l.len * l.len) / (2 * u.len * dist), ang = Math.acos(clamp(cos, -1, 1));
    const end = d.copy(a).addScaledVector(b, dist);
    const mid = e.copy(a).addScaledVector(b, Math.cos(ang) * u.len).addScaledVector(p, Math.sin(ang) * u.len);
    const up = b.subVectors(mid, a).normalize(), lo = a.subVectors(end, mid).normalize();
    return { up: up.clone(), lo: lo.clone(), p: p.clone() };
  }

  solveArm(side, wrist, handQuat, pole) {
    const arm = side === 'L' ? this.armL : this.armR, sh = this.bones[side === 'L' ? 'LeftShoulder' : 'RightShoulder'];
    // Let the collarbone follow the reach a little so the shoulder is not a fixed hinge.
    const elbow = arm[0].bone;
    spot(sh, a); spot(elbow, b); c.subVectors(b, a).normalize(); d.subVectors(wrist, a).normalize();
    const far = a.distanceTo(wrist) / (a.distanceTo(b) + arm[0].len + arm[1].len);
    q1.setFromUnitVectors(c, d); q2.identity().slerp(q1, lerp(0.16, 0.42, smooth((far - 0.82) / 0.16)));
    faces(sh, q1); this.setWorldQuat(sh, q1.premultiply(q2));
    const s = this.limb(arm, wrist, pole);
    this.setWorldQuat(arm[0].bone, frameQuat(s.up, s.p, q1).multiply(arm[0].k));
    // Forearm takes half of the wrist's roll, otherwise the cuff collapses.
    const hq = q2.copy(handQuat), palm = b.set(0, 1, 0).applyQuaternion(hq), f = c.set(1, 0, 0).applyQuaternion(hq);
    const back = d.crossVectors(palm, f).multiplyScalar(side === 'L' ? -1 : 1);      // "away from the thumb"
    const roll = back.addScaledVector(s.p, 1.0);
    this.setWorldQuat(arm[1].bone, frameQuat(s.lo, roll, q1).multiply(arm[1].k));
    this.setWorldQuat(arm[2].bone, q1.copy(handQuat).multiply(arm[2].k));
  }

  /**
   * @param s.vel world velocity, s.aim heading of the aim, s.pitch, s.blade shoulder offset,
   *          s.sprinting, s.crouching, s.airborne, s.vy, s.ads 0..1, s.relax 0..1, s.recoil radians
   */
  locomote(dt, s) {
    const speed = Math.hypot(s.vel.x, s.vel.z), moving = speed > 0.25;
    this.crouch = damp(this.crouch, s.crouching ? 1 : 0, 11, dt);
    this.air = damp(this.air, s.airborne ? 1 : 0, s.airborne ? 14 : 20, dt);
    this.sprint = damp(this.sprint, s.sprinting ? 1 : 0, 8, dt);
    this.move = damp(this.move, moving ? 1 : 0, 11, dt);

    // Legs follow the direction of travel up to 48 degrees off the aim; the rest is done by bending the stride.
    let want, res = 0;
    const stand = s.aim - s.blade * 0.55;
    if (moving) {
      const rel = wrap(Math.atan2(s.vel.x, s.vel.z) - s.aim);
      if (s.sprinting) { this.backward = false; want = s.aim + rel; }
      else {
        if (Math.abs(rel) > 1.85) this.backward = true; else if (Math.abs(rel) < 1.6) this.backward = false;
        const r = this.backward ? wrap(rel + Math.PI) : rel, o = clamp(r, -0.84, 0.84) * 0.9;
        want = s.aim + o - s.blade * 0.25; res = wrap(r - o + s.blade * 0.25);
      }
      this.turning = 0;
    } else {
      // Feet stay planted until the torso has twisted far enough, then step round.
      const off = wrap(stand - this.hips);
      if (Math.abs(off) > 0.85) this.turning = 1; else if (Math.abs(off) < 0.06) this.turning = 0;
      want = this.turning ? stand : this.hips;
    }
    const before = this.hips;
    this.hips = dampAngle(this.hips, want, moving ? (s.sprinting ? 15 : 12) : 7, dt);
    const slack = wrap(stand - this.hips); if (Math.abs(slack) > 1.5) this.hips = stand - Math.sign(slack) * 1.5;
    this.residual = dampAngle(this.residual, res, 12, dt);
    const turnRate = Math.abs(wrap(this.hips - before)) / Math.max(dt, 1e-4);

    // How long a stride is at this speed, and how much of it each foot spends on the ground.
    const W = this.act.walk.userData, R = this.act.run.userData, run = smooth((speed - 2.3) / 1.5), step = Math.max(this.move, this.turning * 0.6 * clamp01(turnRate / 2)), back = this.backward;
    this.wRun = damp(this.wRun, run * this.move, 9, dt); this.wWalk = damp(this.wWalk, step * (1 - run), 9, dt); this.gait = damp(this.gait || 0, step, 13, dt);
    const L = Math.max(0.5, back ? 0.5 + 0.34 * speed : lerp(0.35 + 0.46 * speed, 0.75 + 0.42 * speed, run)) * (1 - 0.14 * this.crouch), duty = Math.min(0.6, 0.86 / L);
    this.L = moving ? L : damp(this.L || 0.5, 0.5, 8, dt); this.duty = damp(this.duty || duty, duty, 14, dt); this.fast = damp(this.fast || 0, moving ? speed : 0, 12, dt);
    const rate = moving ? speed / L : turnRate > 0.4 ? 1.5 : 0, old = this.phase;
    this.phase = (((this.phase + rate * dt * (back ? -1 : 1) * (1 - this.air * 0.8)) % 1) + 1) % 1;
    this.idleT += dt;
    this.act.walk.setEffectiveWeight(this.wWalk); this.act.run.setEffectiveWeight(this.wRun);
    this.act.idle.setEffectiveWeight(Math.max(0.0001, 1 - this.wWalk - this.wRun));
    this.act.walk.time = ((this.phase + W.offset) % 1) * W.dur; this.act.run.time = ((this.phase + R.offset) % 1) * R.dur;
    this.act.idle.time = this.idleT % this.act.idle.getClip().duration;
    // The mixer only writes values that changed, so last frame's IK has to be undone before it runs.
    for (const n in this.clip) { this.bones[n].position.copy(this.clip[n].p); this.bones[n].quaternion.copy(this.clip[n].q); }
    this.mixer.update(0);
    for (const n in this.bones) { const c = (this.clip[n] = this.clip[n] || { p: V(), q: new THREE.Quaternion() }); c.p.copy(this.bones[n].position); c.q.copy(this.bones[n].quaternion); }

    this.root.position.copy(s.pos); this.root.rotation.set(0, this.hips, 0);      // set all three: lying down leaves the body tilted otherwise
    this.poseLegs(dt, s);
    this.poseSpine(dt, s);

    // Footsteps: left strike at phase 0, right at 0.5.
    const crossed = (p) => (this.backward ? (old >= p && this.phase < p) || (old < 0.25 && this.phase > 0.75 && p === 0) : (old < p && this.phase >= p) || (old > 0.75 && this.phase < 0.25 && p === 0));
    this.stepped = rate > 0 && this.air < 0.3 && (moving || this.turning) ? (crossed(0) ? 'L' : crossed(0.5) ? 'R' : null) : null;
  }

  /** Where one ankle is: `u` 0..1, from the moment this foot lands to the next time it does. Into `step`. */
  stride(u) {
    const D = this.duty, E = Math.min(this.L * D, this.fast < 0.3 ? 0.04 : 9), F = Math.min(LEG_FRONT, E * 0.42), end = F - E;
    const jog = this.backward ? 0 : smooth((this.fast - 2.3) / 1.4) * (1 - 0.55 * clamp01(Math.abs(this.residual) / 0.8)), top = this.backward ? 0 : smooth((this.fast - 4.1) / 1.7), off = lerp(lerp(0.8, 0.95, jog), 1.05, top);
    const roll = (p, o) => { const q = Math.max(0, p), c = 1 - Math.cos(q), n = Math.sin(q); o.y = TOE[0] * n - TOE[1] * c; return TOE[0] * c + TOE[1] * n; };
    step.down = u < D;
    if (step.down) { const t = u / D, p = t < 0.2 ? lerp(-0.16, 0, smooth(t / 0.2)) : off * Math.pow(clamp01((t - 0.48) / 0.52), 1.6); step.pitch = p; step.z = F - E * t + roll(p, step); }
    else {
      const t = (u - D) / (1 - D); swing(SWING.walk, t, s1); swing(SWING.jog, t, s2); swing(SWING.run, t, s3); for (let i = 0; i < 3; i++) s1[i] = lerp(lerp(s1[i], s2[i], jog), s3[i], top);
      const z0 = end + roll(off, step), y0 = step.y, k = 1 - t, high = 1 - 0.35 * this.crouch; step.z = lerp(z0, F, (s1[0] + 1) / 2); step.y = Math.max(0, s1[1] * high + (y0 - lerp(lerp(0.1, 0.11, jog), 0.12, top) * high) * k * k); step.pitch = s1[2];
    }
    return step;
  }

  poseLegs(dt, s) {
    const B = this.bones, inv = this.root.matrixWorld, H = B.Hips, R = this.rest, g = this.gait, ph = this.phase * Math.PI * 2, top = smooth((this.fast - 2.4) / 3), calm = 1 - 0.55 * s.ads;
    // The hips: they turn with the leading leg, sink as a foot takes the weight, and lie over the standing leg.
    this.yawP = -lerp(0.1, 0.19, top) * Math.cos(ph) * g * (this.backward ? 0.5 : 1) * calm; const lift = Math.cos(2 * (ph - Math.PI * this.duty)) * g;
    H.position.copy(R.Hips.lpos); H.quaternion.copy(R.Hips.local).premultiply(q1.setFromAxisAngle(UP, this.yawP)).premultiply(q1.setFromAxisAngle(a.set(0, 0, 1), 0.05 * Math.sin(ph) * g));
    H.position.x += 0.022 * Math.sin(ph) * g * (1 - top); H.position.y -= g * lerp(0.05, 0.085, top) + lift * lerp(0.012, 0.032, top);
    this.root.updateMatrixWorld(true);
    const rq = this.root.quaternion, stance = 1 - g, dip = this.land.update(dt), foot = {}, cs = Math.cos(this.residual), sn = Math.sin(this.residual);
    for (const [k, n] of [['L', 'LeftFoot'], ['R', 'RightFoot']]) {
      const side = k === 'L' ? 1 : -1, r = R[n].pos, o = this.stride((this.phase + (k === 'L' ? 0 : 0.5)) % 1), w = stance * (1 - s.relax * 0.5);
      // Along the direction of travel; runners put their feet nearly on one line, a shooter keeps them apart.
      const wide = r.x * lerp(1, 0.55, top * Math.max(0, cs)) + side * (0.02 + 0.04 * this.crouch) * (1 - top), p = V(lerp(r.x, wide + o.z * sn, g), FLAT + o.y * g, lerp(r.z, o.z * cs - 0.02, g));
      // Feet apart and one in front when standing still.
      p.x += side * (0.075 + this.crouch * 0.05) * w; p.z += (k === 'L' ? 0.17 + this.crouch * 0.1 : -0.17 - this.crouch * 0.14) * w; let pitch = o.pitch * g;
      if (k === 'R') { p.y += this.crouch * 0.075 * stance; pitch += this.crouch * 0.6 * stance; }
      const up = s.vy > 0 ? 1 : 0.55; p.lerp(V(r.x, r.y + (k === 'L' ? 0.3 : 0.14) * up, r.z + (k === 'L' ? 0.16 : -0.2)), this.air * 0.85);
      const q = new THREE.Quaternion().setFromAxisAngle(UP, this.residual * 0.5 * g + (k === 'L' ? 0.12 : -0.6) * w).multiply(q1.setFromAxisAngle(a.set(1, 0, 0), pitch)); foot[k] = { p, q, pitch };
    }
    // Uneven ground: each foot finds its own height and lies on the slope, the hips go down with the lower one.
    let drop = 0; if (terrain.uneven) for (const k of ['L', 'R']) {
      const f = foot[k], w = f.p.clone().applyMatrix4(inv), up = clamp(terrain.at(w.x, w.z) - s.pos.y, -0.4, 0.4); if (Math.abs(up) < 1e-4) continue; const n = terrain.normal(w.x, w.z).applyQuaternion(q1.copy(rq).invert()), air = clamp01((f.p.y - FLAT) / 0.2);
      f.p.y += up; f.q.premultiply(q1.setFromUnitVectors(UP, n).slerp(q2.identity(), air * 0.8)); drop = Math.min(drop, up);
    }
    this.sink2 = damp(this.sink2 || 0, drop * 0.8 - 0.26 * (s.duck || 0) * this.crouch * (1 - this.move * 0.6), 14, dt);
    const breathe = Math.sin(this.idleT * 1.7) * 0.004 * (1 - this.move);
    H.position.y += -0.05 * stance * (1 - s.relax * 0.6) - this.crouch * lerp(0.36, 0.27, this.move) - Math.max(-0.02, dip) + breathe + this.sink2;
    H.position.z += -0.03 * this.crouch; H.updateMatrixWorld(true);
    for (const [k, chain, n, toe] of [['L', this.legL, 'LeftFoot', 'LeftToeBase'], ['R', this.legR, 'RightFoot', 'RightToeBase']]) {
      const side = k === 'L' ? 1 : -1, f = foot[k], t = f.p.applyMatrix4(inv), pole = V(side * (0.14 + 0.22 * this.crouch) * (1 - 0.5 * top), 0, 1).applyAxisAngle(UP, this.residual * 0.35 * g).applyQuaternion(rq), sol = this.limb(chain, t, pole);
      this.setWorldQuat(chain[0].bone, frameQuat(sol.up, sol.p, q1).multiply(chain[0].k));
      this.setWorldQuat(chain[1].bone, frameQuat(sol.lo, sol.p, q1).multiply(chain[1].k));
      this.setWorldQuat(B[n], f.q.premultiply(rq).multiply(R[n].quat)); if (B[toe]) { B[toe].quaternion.copy(R[toe].local); if (f.pitch > 0.05) { B[toe].updateMatrixWorld(true); faces(B[toe], q2); q2.premultiply(q1.setFromAxisAngle(a.set(1, 0, 0).applyQuaternion(rq), -0.5 * Math.min(f.pitch, 1))); this.setWorldQuat(B[toe], q2.clone()); } }
    }
  }

  poseSpine(dt, s) {
    const B = this.bones, aimYaw = q1.setFromAxisAngle(UP, s.aim).clone();
    const right = V(-1, 0, 0).applyQuaternion(aimYaw), fwd = V(0, 0, 1).applyQuaternion(aimYaw);
    const combat = 1 - this.sprint, chest = s.aim - s.blade * combat * (1 - s.relax * 0.35);
    const twist = clamp(wrap(chest - this.hips), -1.7, 1.7);
    const top = smooth((this.fast - 2.4) / 3) * (this.backward ? -0.3 : 1), lean = (-0.12 - 0.1 * s.ads + s.relax * 0.07 - this.crouch * 0.2 - 0.07 * top) * combat - 0.34 * this.sprint;
    // The shoulders turn against the hips when running; with the gun up they keep still.
    const counter = -this.yawP * (1 + (0.35 * top + 0.75 * this.sprint) * (1 - s.ads));
    const pitch = s.pitch * 0.62 * combat + lean + s.recoil + this.flinch.update(dt), roll = this.sway.update(dt) - (s.bank || 0);
    this.twist = damp(this.twist ?? twist, twist, 22, dt);
    const parts = ['Spine', 'Spine1', 'Spine2'];
    for (const n of parts) {
      const bone = B[n];
      bone.quaternion.slerp(this.rest[n].local, lerp(0.75, 0.35, this.sprint)); bone.updateMatrixWorld(true);
      faces(bone, q2);
      q2.premultiply(q1.setFromAxisAngle(UP, (this.twist + counter) / 3)).premultiply(q1.setFromAxisAngle(right, pitch / 3)).premultiply(q1.setFromAxisAngle(fwd, roll / 3));
      this.setWorldQuat(bone, q2.clone());
    }
    // Head looks where the gun points; cheek goes to the stock when aiming.
    const look = new THREE.Quaternion().setFromAxisAngle(fwd, s.cheek * s.ads).multiply(new THREE.Quaternion().setFromAxisAngle(right, s.pitch * 0.85 - 0.1 * s.ads)).multiply(aimYaw);
    for (const [n, w] of [['Neck', 0.45], ['Head', 1]]) {
      faces(B[n], q2); const t = look.clone().multiply(this.rest[n].quat);
      this.setWorldQuat(B[n], q2.clone().slerp(t, w * lerp(1, 0.7, this.sprint)));
    }
    this.chestFrame();
    for (const [k, n] of [['L', 'LeftHand'], ['R', 'RightHand']]) { spot(B[n], this.free[k].pos); faces(B[n], this.free[k].quat); }
  }
}
