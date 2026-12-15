import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { V, clamp, clamp01, lerp, smooth, damp, wrap, dampAngle, frameQuat, Spring } from './math.js';

const UP = V(0, 1, 0), DOWN = V(0, -1, 0);
const GRID = { x: -0.36, y: 0.7, s: 0.02, w: 37, h: 53 };      // torso height map, metres in the rest pose
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion();
const a = V(), b = V(), c = V(), d = V(), e = V();

/**
 * Rigged character. The pack only ships idle/walk/run, so those clips drive the legs and the rest is layered on:
 *   clips -> hips + foot IK (stance, strafing, crouch, jump) -> spine aim twist -> head look -> arm IK on the gun
 * The rest pose faces +Z with the left side on +X.
 */
export class Character {
  constructor(gltf) {
    this.root = new THREE.Group();
    const body = clone(gltf.scene); this.root.add(body);
    this.skins = [];
    const bones = (this.bones = {});
    body.traverse((o) => {
      if (o.isBone) bones[o.name] = o;
      if (o.isSkinnedMesh) { o.material.flatShading = true; o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; }
    });
    // A multi-material character is imported as a Group of skinned meshes.
    for (const n of ['Soldier', 'Swat', 'Infantry', 'Operative']) {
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
    bone.parent.getWorldQuaternion(q3).invert();
    bone.quaternion.copy(q3.multiply(q)); bone.updateMatrixWorld(true);
  }

  /** Two-bone IK. `pole` is the world direction the joint should point. */
  limb(chain, target, pole) {
    const [u, l] = chain;
    u.bone.getWorldPosition(a); b.subVectors(target, a);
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
    sh.getWorldPosition(a); elbow.getWorldPosition(b); c.subVectors(b, a).normalize(); d.subVectors(wrist, a).normalize();
    const far = a.distanceTo(wrist) / (a.distanceTo(b) + arm[0].len + arm[1].len);
    q1.setFromUnitVectors(c, d); q2.identity().slerp(q1, lerp(0.16, 0.42, smooth((far - 0.82) / 0.16)));
    sh.getWorldQuaternion(q1); this.setWorldQuat(sh, q1.premultiply(q2));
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

    // Phase-locked walk/run blend.
    const W = this.act.walk.userData, R = this.act.run.userData;
    const run = smooth((speed - 2.1) / 2.2), step = Math.max(this.move, this.turning * 0.5 * clamp01(turnRate / 2));
    this.wRun = damp(this.wRun, run * this.move, 9, dt); this.wWalk = damp(this.wWalk, step * (1 - run), 9, dt);
    // Faster than the clip's natural pace: lengthen the stride as well as the cadence, so legs never blur.
    const stride = lerp(W.stride, R.stride, run), natural = stride / lerp(W.dur, R.dur, run);
    this.stretch = damp(this.stretch ?? 1, moving ? clamp(Math.sqrt(speed / natural), 0.75, 1.36) : 1, 10, dt);
    const rate = moving ? speed / (stride * this.stretch) : turnRate > 0.4 ? 1.25 : 0;
    const old = this.phase;
    this.phase = (((this.phase + rate * dt * (this.backward ? -1 : 1) * (1 - this.air * 0.8)) % 1) + 1) % 1;
    this.idleT += dt;
    this.act.walk.setEffectiveWeight(this.wWalk); this.act.run.setEffectiveWeight(this.wRun);
    this.act.idle.setEffectiveWeight(Math.max(0.0001, 1 - this.wWalk - this.wRun));
    this.act.walk.time = ((this.phase + W.offset) % 1) * W.dur; this.act.run.time = ((this.phase + R.offset) % 1) * R.dur;
    this.act.idle.time = this.idleT % this.act.idle.getClip().duration;
    // The mixer only writes values that changed, so last frame's IK has to be undone before it runs.
    for (const n in this.clip) { this.bones[n].position.copy(this.clip[n].p); this.bones[n].quaternion.copy(this.clip[n].q); }
    this.mixer.update(0);
    for (const n in this.bones) { const c = (this.clip[n] = this.clip[n] || { p: V(), q: new THREE.Quaternion() }); c.p.copy(this.bones[n].position); c.q.copy(this.bones[n].quaternion); }

    this.root.position.copy(s.pos); this.root.rotation.y = this.hips;
    this.poseLegs(dt, s);
    this.poseSpine(dt, s);

    // Footsteps: left strike at phase 0, right at 0.5.
    const crossed = (p) => (this.backward ? (old >= p && this.phase < p) || (old < 0.25 && this.phase > 0.75 && p === 0) : (old < p && this.phase >= p) || (old > 0.75 && this.phase < 0.25 && p === 0));
    this.stepped = rate > 0 && this.air < 0.3 && (moving || this.turning) ? (crossed(0) ? 'L' : crossed(0.5) ? 'R' : null) : null;
  }

  poseLegs(dt, s) {
    const B = this.bones, inv = this.root.matrixWorld;
    this.root.updateMatrixWorld(true);
    const toLocal = new THREE.Matrix4().copy(inv).invert(), rq = this.root.quaternion;
    const stance = (1 - this.move) * (1 - this.turning * 0.6);
    const dip = this.land.update(dt), foot = {};
    for (const [k, n] of [['L', 'LeftFoot'], ['R', 'RightFoot']]) {
      const side = k === 'L' ? 1 : -1, r = this.rest[n].pos;
      const p = B[n].getWorldPosition(V()).applyMatrix4(toLocal), q = B[n].getWorldQuaternion(new THREE.Quaternion());
      // Bend the stride toward the direction of travel.
      const dx = p.x - r.x, dz = (p.z - r.z) * this.stretch, cs = Math.cos(this.residual), sn = Math.sin(this.residual);
      p.x = r.x + dx * cs + dz * sn; p.z = r.z + dz * cs - dx * sn;
      // Wide, staggered shooting stance when standing still.
      const w = stance * (1 - s.relax * 0.45);
      p.x += side * (0.055 + this.crouch * 0.05) * w + side * 0.03 * this.crouch * this.move; p.z += (k === 'L' ? 0.15 + this.crouch * 0.1 : -0.15 - this.crouch * 0.14) * w;
      if (k === 'R') p.y += this.crouch * 0.05 * stance;
      // Airborne tuck.
      const up = s.vy > 0 ? 1 : 0.55;
      p.lerp(V(r.x, r.y + (k === 'L' ? 0.3 : 0.14) * up, r.z + (k === 'L' ? 0.16 : -0.2)), this.air * 0.85);
      q.premultiply(q1.setFromAxisAngle(UP, this.residual * 0.45 + (k === 'L' ? 0.12 : -0.55) * w));
      foot[k] = { p, q };
    }
    const breathe = Math.sin(this.idleT * 1.7) * 0.004 * (1 - this.move);
    B.Hips.position.y += -0.035 * stance - this.crouch * lerp(0.36, 0.3, this.move) - Math.max(-0.02, dip) + breathe;
    B.Hips.position.z += -0.03 * this.crouch;
    B.Hips.updateMatrixWorld(true);
    for (const [k, chain, n] of [['L', this.legL, 'LeftFoot'], ['R', this.legR, 'RightFoot']]) {
      const side = k === 'L' ? 1 : -1, t = foot[k].p.applyMatrix4(inv);
      const pole = V(side * (0.14 + 0.22 * this.crouch), 0, 1).applyQuaternion(rq);
      const sol = this.limb(chain, t, pole);
      this.setWorldQuat(chain[0].bone, frameQuat(sol.up, sol.p, q1).multiply(chain[0].k));
      this.setWorldQuat(chain[1].bone, frameQuat(sol.lo, sol.p, q1).multiply(chain[1].k));
      this.setWorldQuat(B[n], foot[k].q);
    }
  }

  poseSpine(dt, s) {
    const B = this.bones, aimYaw = q1.setFromAxisAngle(UP, s.aim).clone();
    const right = V(-1, 0, 0).applyQuaternion(aimYaw), fwd = V(0, 0, 1).applyQuaternion(aimYaw);
    const combat = 1 - this.sprint, chest = s.aim - s.blade * combat * (1 - s.relax * 0.35);
    const twist = clamp(wrap(chest - this.hips), -1.7, 1.7);
    const lean = (-0.1 - 0.1 * s.ads + s.relax * 0.07 - this.crouch * 0.2) * combat - 0.1 * this.sprint;
    const pitch = s.pitch * 0.62 * combat + lean + s.recoil + this.flinch.update(dt), roll = this.sway.update(dt) - (s.bank || 0);
    this.twist = damp(this.twist ?? twist, twist, 22, dt);
    const parts = ['Spine', 'Spine1', 'Spine2'];
    for (const n of parts) {
      const bone = B[n];
      bone.quaternion.slerp(this.rest[n].local, lerp(0.75, 0.35, this.sprint)); bone.updateMatrixWorld(true);
      bone.getWorldQuaternion(q2);
      q2.premultiply(q1.setFromAxisAngle(UP, this.twist / 3)).premultiply(q1.setFromAxisAngle(right, pitch / 3)).premultiply(q1.setFromAxisAngle(fwd, roll / 3));
      this.setWorldQuat(bone, q2.clone());
    }
    // Head looks where the gun points; cheek goes to the stock when aiming.
    const look = new THREE.Quaternion().setFromAxisAngle(fwd, s.cheek * s.ads).multiply(new THREE.Quaternion().setFromAxisAngle(right, s.pitch * 0.85 - 0.1 * s.ads)).multiply(aimYaw);
    for (const [n, w] of [['Neck', 0.45], ['Head', 1]]) {
      B[n].getWorldQuaternion(q2); const t = look.clone().multiply(this.rest[n].quat);
      this.setWorldQuat(B[n], q2.clone().slerp(t, w * lerp(1, 0.7, this.sprint)));
    }
    this.chestFrame();
    for (const [k, n] of [['L', 'LeftHand'], ['R', 'RightHand']]) { B[n].getWorldPosition(this.free[k].pos); B[n].getWorldQuaternion(this.free[k].quat); }
  }
}
