import * as THREE from 'three';
import { V, clamp, clamp01, lerp, smooth, damp, wrap, rand, kf, Spring } from './math.js';
import { RELOADS, CYCLES } from './weapons.js';
import { Hands } from './hands.js';
import { Ragdoll } from './ragdoll.js';

const UP = V(0, 1, 0), X = V(1, 0, 0), RAD = Math.PI / 180;
const euler = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
const TIP_FORWARD = new THREE.Quaternion().setFromAxisAngle(X, -Math.PI / 2);      // cartridges are modelled standing up
const Z6 = [0, 0, 0, 0, 0, 0];

// Carry poses as [x, y, z, pitch, yaw, roll] on top of the aimed gun.
const POSE = {
  long: { relax: [0, -0.07, 0, -0.6, 0.62, 0.1], sprint: [-0.05, -0.13, -0.11, 0.5, 0.95, -0.2], holster: [0.04, 0.22, 0.3, 1.75, 0.25, 0.2], tuck: [0.02, -0.12, 0.14, 0.95, 0.25, -0.1] },
  short: { relax: [0.03, -0.2, 0.14, -0.75, 0.35, 0], sprint: [0.03, -0.2, 0.2, 0.55, 0.25, -0.1], holster: [0.16, -0.46, 0.4, -1.35, 0, 0], tuck: [0.03, -0.1, 0.22, 0.8, 0.1, 0] },
  shoulder: { relax: [0, 0, 0, 0.16, 0.12, 0], sprint: [0, 0, 0, 0.22, 0.2, 0], holster: [0.05, 0.12, 0.35, 1.6, 0.2, 0], tuck: [0, 0, 0.1, 0.5, 0.1, 0] },
};
const THROW = {
  dur: 0.86, release: 0.45, propKind: null,
  lh: [[0, 'hg'], [0.13, 'pouch'], [0.17, 'pouch'], [0.36, 'cock'], [0.39, 'cock'], [0.47, 'toss'], [0.56, 'toss'], [0.84, 'hg']],
  prop: [[0.14, 1], [0.45, 0]],
  tilt: [[0, Z6], [0.22, [0.03, -0.1, 0.03, 0.25, -0.35, 0.2]], [0.55, [0.02, -0.1, 0, 0.1, 0.25, 0.1]], [0.86, Z6]],
};

/**
 * A body with guns. The player and the AI both drive it through the same small set of intentions, so neither can do
 * anything the other cannot: { mx, mz, sprint, crouch, aim, fire, pulled, reload, slot, at }.
 */
export class Fighter {
  constructor(world, char, guns, opt = {}) {
    Object.assign(this, { world, char, guns, fx: world.fx, audio: world.audio, team: 0, max: 100, turn: 30, speed: 1, hurtMul: 1, spreadMul: 1 }, opt);
    this.hands = new Hands(char); this.props = world.makeProps();
    for (const k in this.props) { this.props[k].visible = false; world.scene.add(this.props[k]); }
    for (const g of guns) { g.group.visible = false; world.scene.add(g.group); }
    this.pos = V(); this.vel = V(); this.aimPoint = V(); this.chest = V(); this.head = V(); this.stats = { shots: 0, hits: 0 };
    this.back = new Spring(420, 27); this.up = new Spring(330, 24); this.side = new Spring(330, 22); this.rollS = new Spring(300, 20); this.body = new Spring(190, 19);
    this.idx = 0; this.prev = Math.min(1, guns.length - 1);
    this.reset(0, 0, 0);
  }

  reset(x, z, yaw) {
    this.pos.set(x, 0, z); this.vel.set(0, 0, 0); this.yaw = this.lastYaw = yaw; this.lag = 0;
    this.hp = this.max; this.dead = false; this.ragdoll = null; this.lastHurt = -99; this.suppress = 0; this.stun = 0;
    this.ads = 0; this.relax = 1; this.push = 0; this.spin = 0; this.off = 0; this.fineP = 0; this.fineY = 0; this.heading = 0; this.steer = 0; this.ran = false; this.sprintW = 0; this.holster = 0; this.tuck = 0; this.calm = 9; this.bloom = 0; this.cool = 0; this.buffer = 0; this.trigger = 0; this.time = rand(9);
    this.crouching = this.sprinting = false; this.action = this.cycle = this.swap = null; this.gunPitch = 0;
    for (const s of [this.back, this.up, this.side, this.rollS, this.body]) s.x = s.v = 0;
    this.char.hips = yaw + Math.PI; this.char.root.visible = true;
    for (const g of this.guns) { g.group.visible = false; g.ammo = g.def.mag; g.loaded = true; g.locked = g.needCycle = false; g.heat = 0; }
    this.gun.group.visible = true; this.hands.gun = this.gun;
    this.aimPoint.set(x - Math.sin(yaw) * 6, 1.3, z - Math.cos(yaw) * 6); this.measure();
  }
  hide() { this.char.root.visible = false; for (const g of this.guns) g.group.visible = false; for (const k in this.props) this.props[k].visible = false; }

  get gun() { return this.guns[this.idx]; }
  get def() { return this.gun.def; }
  get reloading() { return this.action?.kind === 'reload'; }
  get throwing() { return this.action?.kind === 'throw'; }
  get ear() { return this.isPlayer ? null : this.pos; }          // the player's own sounds are not placed in the world

  equip(i) {
    i = (i + this.guns.length) % this.guns.length; const S = this.swap;
    if ((!S && i === this.idx) || this.dead) return;
    this.action = this.cycle = null;
    if (S) { S.to = i; if (S.done) { S.t = S.down * this.holster; S.done = false; } return; }
    this.swap = { to: i, t: 0, down: 0.22, upT: 0.3, done: false }; this.audio.play('weapon_swap', { at: this.ear });
  }

  reload() {
    const g = this.gun, D = this.def;
    if (this.action || this.swap || this.cycle || g.ammo >= D.mag || g.reserve === 0) return false;
    this.action = { kind: 'reload', phases: RELOADS[D.reload](D, g.ammo === 0), i: 0, t: 0, ev: 0 }; this.calm = 0; return true;
  }

  /** Left-handed throw; `onRelease(handPosition)` fires when the arm comes through. */
  toss(type, onRelease) {
    if (this.action || this.swap || this.dead || this.stun > 0) return false;
    this.cycle = null; this.action = { kind: 'throw', t: 0, type, onRelease, done: false }; this.calm = 0;
    this.audio.play('grenade_pin', { at: this.ear }); return true;
  }

  // --- firing ---------------------------------------------------------------------------------------
  canFire() { return !this.swap && !this.action && !this.cycle && this.cool <= 0 && this.sprintW < 0.3 && this.relax < 0.35 && this.tuck < 0.4 && this.stun <= 0 && Math.abs(this.off) < 0.35; }
  muzzle() { return this.gun.sockets.Muzzle.clone().applyMatrix4(this.gun.group.matrixWorld); }
  spreadDeg() {
    const D = this.def, base = D.scope ? lerp(D.hipSpread, D.spread, this.ads) : D.spread * (D.pellets ? lerp(1, 0.8, this.ads) : lerp(1.6, 0.5, this.ads));
    const move = clamp01(this.vel.length() / 4) * lerp(1.3, 0.5, this.ads);
    return (base + (D.pellets ? 0 : move + this.bloom * lerp(1, 0.6, this.ads))) * (this.crouching ? 0.75 : 1) * this.spreadMul;
  }

  fire() {
    const D = this.def, g = this.gun, fx = this.fx, W = this.world;
    g.ammo--; g.sinceShot = 0; g.cylTarget++; g.heat = Math.min(1.5, g.heat + (D.mode === 'auto' ? 0.07 : 0.35));
    if (D.mech.lock && g.ammo === 0) g.locked = true;
    this.cool = Math.max(this.cool, -1 / 60) + 60 / D.rpm; this.calm = 0; this.stats.shots++;
    const muzzle = this.muzzle(), fwd = V(0, 0, -1).applyQuaternion(g.group.quaternion);
    if (D.reload === 'break' && g.ammo === 0) muzzle.add(V(-0.03, 0, 0).applyQuaternion(g.group.quaternion));   // second barrel
    fx.muzzle(muzzle, fwd, D, this.vel); this.audio.shot(D.id, this.isPlayer ? null : muzzle); W.noise(this, D.scope ? 60 : 45);

    const aim = this.aimPoint.clone().sub(muzzle).normalize(), right = V().crossVectors(aim, UP).normalize(), up = V().crossVectors(right, aim);
    const n = D.pellets || 1, spread = Math.tan(this.spreadDeg() * RAD);
    // A barrel poked through a wall shoots the wall, not whatever is behind it.
    const stub = muzzle.clone().sub(this.chest), sl = stub.length();
    const from = W.solids.ray(this.chest.x, this.chest.y, this.chest.z, stub.x / sl, stub.y / sl, stub.z / sl, sl) ? this.chest.clone() : muzzle;
    let scored = false;
    for (let i = 0; i < n; i++) {
      const a = rand(Math.PI * 2), r = Math.sqrt(Math.random()) * spread;
      const d = aim.clone().addScaledVector(right, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r).normalize();
      if (D.projectile) { W.launch(this, from, d); break; }
      const hit = W.shoot(from, d, 70, this), t = i > 5 ? 0 : fx.tracer(muzzle, hit.point, D.pellets ? 0.55 : D.scope ? 1.6 : 1);
      W.bullet(this, from, d, hit, t, D); if (hit.fighter) scored = true;
    }
    if (scored) this.stats.hits++;

    const c = D.recoil, soft = lerp(1, 0.75, this.ads) * (this.crouching ? 0.8 : 1);
    this.back.v += c.back * 34 * soft; this.up.v += c.up * RAD * 30 * soft; this.body.v += Math.min(0.12, c.back * 1.5) * 18;
    this.side.v += rand(-1, 1) * c.side * RAD * 30; this.rollS.v += rand(-1, 1) * c.side * RAD * 34;
    this.bloom = Math.min(2.4, this.bloom + D.bloom * 1.3);
    if (this.isPlayer) fx.shake = Math.min(0.8, fx.shake + c.cam * 0.07);
    if (D.cycle) { if (g.ammo > 0) this.cycle = { c: CYCLES[D.cycle], t: 0, ej: false, snd: 0 }; else g.needCycle = true; }
    else if (D.shell) this.eject();
    if (D.projectile) { g.loaded = false; g.part('Warhead').node.visible = false; fx.backblast(V(0, 0.035, 0.7).applyMatrix4(g.group.matrixWorld), fwd.negate()); }
  }

  eject() {
    const g = this.gun, D = this.def, s = g.sockets.Eject; if (!D.shell || !s) return;
    const q = g.group.quaternion, top = D.cycle === 'lever';
    const v = V(top ? rand(0.3, 0.9) : rand(1.7, 2.8), top ? rand(2.4, 3) : rand(1.1, 2), rand(0.1, 0.9)).applyQuaternion(q).add(this.vel);
    this.fx.shell(D.shell[0], s.clone().applyMatrix4(g.group.matrixWorld), v, D.shell[1], q.clone().multiply(TIP_FORWARD));
  }

  /** Timed events fired by the reload tracks. */
  event(name) {
    const g = this.gun, D = this.def, q = g.group.quaternion, M = g.group.matrixWorld, spent = D.mag - g.ammo;
    const spill = (kind, scale, at, v) => { for (let i = 0; i < spent; i++) this.fx.shell(kind, at(i).applyMatrix4(M), v().applyQuaternion(q).add(this.vel), scale, q.clone().multiply(TIP_FORWARD)); };
    switch (name) {
      case 'fill': g.ammo = D.mag; if (g.reserve) g.reserve--; g.loaded = true; break;
      case 'fillone': g.ammo++; break;
      case 'unlock': g.locked = false; break;
      case 'dropmag': this.fx.drop(g.part(D.magPart).node, V(0, -1.2, 0.1).applyQuaternion(q).add(this.vel), V(rand(-3, 3), rand(-2, 2), rand(-3, 3))); break;
      case 'dumpbrass': spill('brass', 0.8, () => g.partPoint('Cylinder', [rand(-0.012, 0.012), rand(-0.012, 0.012), 0.04]), () => V(rand(-0.25, 0.25), rand(-0.2, 0.2), rand(0.5, 1.1))); break;
      case 'dumpshells': spill('shotgun', 1, (i) => g.partPoint('Barrel_Hinge', [i ? 0.015 : -0.015, 0.035, 0.05]), () => V(rand(-0.4, 0.4), rand(1.2, 1.9), rand(1.5, 2.2))); break;
      case 'rackback': if (g.needCycle) { g.needCycle = false; this.eject(); } break;
    }
    this.audio.mech(name, D.id, this.ear);
  }

  // --- damage ---------------------------------------------------------------------------------------
  hurt(n, dir, at, by, blast = null) {
    if (this.dead) return;
    n *= this.hurtMul; this.hp -= n; this.lastHurt = this.world.time; this.suppress = Math.min(1.5, this.suppress + 0.5);
    const l = dir.clone().applyAxisAngle(UP, -(this.yaw + Math.PI)), k = Math.min(1.4, n / 30);
    this.char.flinch.v += l.z * 3.4 * k; this.char.sway.v -= l.x * 3.4 * k; this.up.v += 1.2 * k; this.side.v += rand(-1.4, 1.4) * k;
    this.onHurt?.(n, dir, by); if (this.hp <= 0) this.die(dir, at, n, by, blast);
  }
  die(dir, at, n, by, blast) {
    this.hp = 0; this.dead = true; this.action = this.cycle = this.swap = null;
    for (const k in this.props) this.props[k].visible = false; this.char.setGrip(0.35, 0.35);
    this.ragdoll = new Ragdoll(this.char, this.world.solids, this.vel);
    if (blast) this.ragdoll.blast(blast.at, blast.power); else this.ragdoll.push(at, dir.clone().setY(dir.y + 0.15), clamp(1.6 + n / 26, 2, 6));
    this.fx.drop(this.gun.group, this.vel.clone().add(V(rand(-0.6, 0.6), rand(0.8, 1.6), rand(-0.6, 0.6))).addScaledVector(dir, 0.8), V(rand(-4, 4), rand(-5, 5), rand(-4, 4)), 0.035);
    this.gun.group.visible = false; this.audio.play('death', { at: this.ear }); this.world.onDeath(this, by);
  }

  // --- frame ----------------------------------------------------------------------------------------
  measure() { const B = this.char.bones; B.Head.getWorldPosition(this.head); this.head.y += 0.09; B.Spine2.getWorldPosition(this.chest); }

  update(dt, I) {
    if (this.dead) { this.ragdoll.update(dt); return; }
    this.time += dt; this.stun = Math.max(0, this.stun - dt); this.suppress = Math.max(0, this.suppress - dt * 0.45);
    const trig = !!I.fire && this.stun <= 0, aimBtn = I.aim, pulled = !!I.pulled, any = I.mx || I.mz;
    this.crouching = !!I.crouch && !I.sprint && !((trig || aimBtn) && this.lowCover());
    this.sprinting = !!(I.sprint && any && !aimBtn && !trig && !this.throwing);
    const sp = (this.sprinting ? (this.reloading ? 4.6 : 6) : this.crouching ? 1.9 : lerp(3.9, 2.3, this.ads)) * this.speed * (this.stun > 0 ? 0.35 : 1) * (this.def.heavy ? 0.84 : 1);
    let gx = I.mx || 0, gz = I.mz || 0; const n = Math.max(1, Math.ceil(dt / 0.006)), h = dt / n;
    if (this.sprinting) {
      // Keys only know eight directions, so a run steers: the heading swings round on a spring and the path bends with it.
      const want = Math.atan2(-gx, -gz), pace = Math.hypot(this.vel.x, this.vel.z), w = this.isPlayer ? 14 : 19;
      if (!this.ran) { this.heading = pace > 1 ? Math.atan2(-this.vel.x, -this.vel.z) : want; this.steer = 0; }
      for (let i = 0; i < n; i++) { this.steer += (wrap(want - this.heading) * w * w - this.steer * 2 * w) * h; this.heading += this.steer * h; }
      const m = Math.hypot(gx, gz) * lerp(0.4, 1, smooth((Math.cos(want - this.heading) + 0.25) / 1.15));                 // sharp turns cost speed
      gx = -Math.sin(this.heading) * m; gz = -Math.cos(this.heading) * m;
    } else this.steer = damp(this.steer, 0, 10, dt);
    this.ran = this.sprinting;
    this.vel.x = damp(this.vel.x, gx * sp, any ? 11 : 14, dt); this.vel.z = damp(this.vel.z, gz * sp, any ? 11 : 14, dt);
    this.pos.addScaledVector(this.vel, dt); this.world.contain(this);

    // Running turns the whole body to where it is going; anything else faces the aim. The turn has a top speed and eases in.
    this.aimPoint.copy(I.at); if (this.sprinting) this.aimPoint.set(this.pos.x - Math.sin(this.heading) * 8, 1.3, this.pos.z - Math.cos(this.heading) * 8);
    const ax = this.aimPoint.x - this.pos.x, az = this.aimPoint.z - this.pos.z, far = Math.hypot(ax, az);
    this.off = far > 0.25 ? wrap(Math.atan2(-ax, -az) - this.yaw) : 0; const max = this.turnMax || 17, w = this.sprinting ? 21 : this.turn * 1.1 * (1 - 0.45 * this.sprintW);
    for (let i = 0; i < n; i++) { this.spin = clamp(this.spin + (this.off * w * w - this.spin * 2 * w) * h, -max, max); this.off -= this.spin * h; this.yaw += this.spin * h; }
    if (far < 1.4) { this.aimPoint.x = this.pos.x - Math.sin(this.yaw) * 1.4; this.aimPoint.z = this.pos.z - Math.cos(this.yaw) * 1.4; }

    if (I.slot >= 0) this.equip(I.slot); if (I.reload) this.reload();
    this.cool -= dt; this.calm += dt; if (trig || aimBtn || this.alert) this.calm = 0;
    this.buffer = pulled ? 0.22 : Math.max(0, this.buffer - dt); this.bloom = Math.max(0, this.bloom - dt * (this.gun.sinceShot > 0.12 ? 4.5 : 0.8));
    const aiming = aimBtn && !this.sprinting && !this.swap, idle = this.calm > 4 && !this.action && !this.swap, run = this.sprinting && !this.reloading;
    this.ads = damp(this.ads, aiming ? (this.reloading ? 0.25 : 1) : 0, 13, dt); this.sprintW = damp(this.sprintW, run ? 1 : 0, run ? 8 : this.reloading ? 8 : 14, dt);
    this.relax = damp(this.relax, idle ? 1 : 0, idle ? 4.5 : 17, dt); this.tuck = damp(this.tuck, this.crowded() * (this.reloading ? 0.2 : 1), 12, dt); this.updateSwap(dt);

    const g = this.gun, D = this.def, kind = D.projectile ? 'shoulder' : D.hold.two ? 'short' : 'long', tracks = this.advance(dt, pulled), turn = wrap(this.yaw - this.lastYaw); this.lastYaw = this.yaw;
    for (const s of [this.back, this.up, this.side, this.rollS, this.body]) s.update(dt);
    const upW = 1 - Math.max(this.relax * 0.75, this.sprintW * 0.9);
    this.gunPitch = damp(this.gunPitch, clamp(Math.atan2(this.aimPoint.y - (this.crouching ? 1.02 : 1.36), Math.max(1, far)), -0.9, 0.9), 18, dt);
    this.char.locomote(dt, {
      pos: this.pos, vel: this.vel, aim: this.yaw + Math.PI, pitch: this.gunPitch * upW, blade: D.hold.blade, sprinting: this.sprinting, crouching: this.crouching, airborne: false, vy: 0,
      ads: this.ads, relax: this.relax, recoil: this.body.x, bank: clamp(this.steer * 0.045, -0.3, 0.3), cheek: D.hold.two ? 0.05 : D.projectile ? 0 : 0.2,
    });
    if (this.char.stepped) { this.audio.play('footstep', { vol: this.sprinting ? 0.42 : this.crouching ? 0.08 : 0.22, at: this.ear }); if (this.sprinting) this.world.noise(this, 9); }
    this.placeGun(dt, upW, kind, tracks, turn); this.measure(); this.hands.aim = this.yaw + Math.PI;

    // Moving parts first, then the hands on top of them; fire last, so the flash leaves the barrel where it is drawn.
    this.trigger = damp(this.trigger, trig && !this.action && !this.sprinting ? 1 : 0, 40, dt);
    g.pose(dt, this.trigger, tracks, g.group.worldToLocal(this.hands.pouch())); g.group.updateMatrixWorld(true); this.placeHands(kind, tracks);
    if (D.mode === 'auto' ? trig || this.buffer > 0 : this.buffer > 0) {
      if (g.ammo > 0 && this.canFire()) { this.buffer = 0; this.fire(); }
      else if (g.ammo === 0 && !this.swap && !this.action && this.cool <= 0) { if (pulled) this.audio.mech('dry', D.id, this.ear); this.buffer = 0; this.reload(); }
    }
    if (g.heat > 0.3 && g.sinceShot > 0.12 && g.sinceShot < 2.6 && Math.random() < dt * 12) this.fx.wisp(this.muzzle(), Math.min(1, g.heat));
  }

  /** Waist-high cover directly ahead: firing over it means standing up. */
  lowCover() { const h = this.world.solids.ray(this.pos.x, 0.75, this.pos.z, -Math.sin(this.yaw), 0, -Math.cos(this.yaw), 1.5); return !!h && h.box.h < 1.34; }
  /** 0..1: how much something tall right in front of the barrel forces the gun in. Gradual, so it never flaps. */
  crowded() {
    const long = this.def.hold.two ? 0.7 : 0.95, hit = this.world.solids.ray(this.pos.x, this.crouching ? 1 : 1.36, this.pos.z, -Math.sin(this.yaw), 0, -Math.cos(this.yaw), long);
    return hit ? smooth((long - hit.distance) / 0.28) : 0;
  }

  /** Stow over the shoulder (or at the hip), switch, draw. */
  updateSwap(dt) {
    const S = this.swap; if (!S) return; S.t += dt; this.calm = 0;
    if (S.t >= S.down && !S.done) {
      S.done = true; this.gun.group.visible = false;
      if (S.to !== this.idx) { this.prev = this.idx; this.idx = S.to; this.hands.gun = this.gun; }
      this.gun.group.visible = true; this.onWeapon?.();
    }
    this.holster = S.t < S.down ? smooth(S.t / S.down) : 1 - smooth((S.t - S.down) / S.upT);
    if (S.t > S.down + S.upT) { this.swap = null; this.holster = 0; }
  }

  /** Advances reload, throw and pump/lever/bolt cycle; returns the keyframe tracks active this frame. */
  advance(dt, pulled) {
    const g = this.gun, D = this.def, tracks = [], A = this.action, c = this.cycle;
    if (A?.kind === 'throw') {
      A.t += dt; tracks.push([THROW, A.t]);
      if (A.t >= THROW.release && !A.done) { A.done = true; A.onRelease(this.hands.target('toss', 'L').pos); this.audio.play('throw', { at: this.ear }); }
      if (A.t >= THROW.dur) this.action = null;
    } else if (A) {
      A.t += dt; let ph = A.phases[A.i]; if (ph.loop && pulled && g.ammo > 0) A.cancel = true;             // fire interrupts shell-by-shell loading
      while (ph) {
        while (A.ev < ph.ev.length && A.t >= ph.ev[A.ev][0]) this.event(ph.ev[A.ev++][1]);
        if (A.t < ph.dur) break;
        A.t -= ph.dur; A.ev = 0; if (!ph.loop || g.ammo >= D.mag || A.cancel) A.i++; ph = A.phases[A.i];
      }
      if (!ph) { this.action = null; g.locked = g.needCycle = false; }
      else { tracks.push([ph, A.t]); if (ph.chain) tracks.push([CYCLES[ph.chain], A.t - ph.chainAt]); }
    }
    if (c) {
      c.t += dt; if (!c.ej && c.t >= c.c.eject) { c.ej = true; this.eject(); }
      if (c.snd < 2 && c.t >= D.cycleSnd[c.snd]) this.audio.mech(c.snd++ ? 'rackfwd' : 'rackback', D.id, this.ear);
      if (c.t >= c.c.dur) this.cycle = null; else tracks.push([c.c, c.t]);
    }
    return tracks;
  }

  /** Anchored to the shoulder and aimed at the target point, plus pose, sway and recoil layers. */
  placeGun(dt, upW, kind, tracks, turn) {
    const D = this.def, G = this.gun.group, off = D.hold.hip.map((h, i) => lerp(h, D.hold.ads[i], this.ads));
    const anchor = this.char.bones.RightArm.getWorldPosition(V()).add(V(...off).applyQuaternion(euler(this.gunPitch * upW, this.yaw, 0))), to = this.aimPoint.clone().sub(anchor).normalize();
    // Fine correction from "body faces it" to "barrel points at it"; eased, so a new target swings the gun instead of snapping it.
    const near = smooth(1 - Math.abs(this.off) / 0.8);
    this.fineP = damp(this.fineP, Math.asin(clamp(to.y, -1, 1)), 26, dt); this.fineY = damp(this.fineY, clamp(wrap(Math.atan2(-to.x, -to.z) - this.yaw), -0.5, 0.5) * near, 26, dt);
    const Q = euler(this.fineP * upW, this.yaw + this.fineY, 0);
    const p = [0, 0, 0, 0, 0, 0], PS = POSE[kind], steady = lerp(1, 0.3, this.ads), h = 1 - this.holster;
    const add = (v, w) => { if (v && w) for (let i = 0; i < 6; i++) p[i] += v[i] * w; };
    add(PS.relax, this.relax * (1 - this.sprintW) * h * (1 - this.tuck)); add(PS.sprint, this.sprintW * h); add(PS.holster, this.holster);
    add(PS.tuck, this.tuck * h * (1 - this.sprintW));
    for (const [k, t] of tracks) if (k.tilt) add(kf(k.tilt, t), k === THROW && kind === 'shoulder' ? 0.25 : 1);
    const mv = clamp01(this.vel.length() / 4), ph = this.char.phase * Math.PI * 2, T = this.time;
    add([Math.sin(ph) * 0.012, Math.abs(Math.cos(ph)) * -0.012, 0, Math.sin(ph * 2) * 0.012, Math.sin(ph) * 0.025, Math.sin(ph) * 0.02], mv * steady * (1 + this.sprintW * 2.2));
    add([0, Math.sin(T * 1.7) * 0.003, 0, Math.sin(T * 1.3) * 0.004, Math.cos(T * 0.9) * 0.004, 0], steady);
    this.lag = damp(this.lag, clamp((turn * 0.012) / Math.max(dt, 1e-3), -0.12, 0.12), 12, dt); add([0, 0, 0, 0, -this.lag, this.lag * 0.5], steady);
    if (this.stun > 0) add([0, -0.05, 0, -0.4 + Math.sin(T * 9) * 0.12, Math.sin(T * 6) * 0.25, 0.2], Math.min(1, this.stun));
    add([0, this.back.x * 0.15, this.back.x, this.up.x, this.side.x, this.rollS.x], 1);
    G.quaternion.copy(Q).multiply(euler(p[3], p[4], p[5]));
    G.position.copy(anchor).add(V(p[0], p[1], p[2]).applyQuaternion(Q)).sub(V(...D.hold.ref).applyQuaternion(G.quaternion)); G.updateMatrixWorld(true);
    // Rest it against the vest: whatever is inside the chest pushes the whole gun out, along the barrel when it points away.
    if (kind !== 'shoulder') {
      const f = V(0, 0, -1).applyQuaternion(G.quaternion), k = smooth((f.dot(this.char.chestF) - 0.45) / 0.3), w = V(), at = V(); f.lerp(this.char.chestF, 1 - k).normalize();
      const slope = Math.max(0.5, f.dot(this.char.chestF)); let out = 0;
      for (let i = 0; i < 2; i++) { let deep = 0; for (const r of this.gun.rim) deep = Math.max(deep, this.char.sink(at.copy(r).applyMatrix4(G.matrixWorld).add(w), 0.006)); out += deep / slope; w.copy(f).multiplyScalar(out); if (!deep) break; }
      this.push = damp(this.push, out * h, out * h > this.push ? 60 : 18, dt);
      G.position.addScaledVector(f, this.push); G.updateMatrixWorld(true);
    }
  }

  placeHands(kind, tracks) {
    const H = this.hands, D = this.def; let L = H.target('hg', 'L'), Rt = H.target('grip', 'R'), prop = null;
    for (const [k, t] of tracks) {
      if (k.lh) L = H.track(k.lh, t, 'L'); if (k.rh) Rt = H.track(k.rh, t, 'R');
      if (k.prop) { let on = 0; for (const [a, b] of k.prop) if (t >= a) on = b; if (on) prop = k.propKind || this.action?.type; }
    }
    const loose = Math.max(this.holster, kind === 'short' ? this.sprintW : 0);      // support hand lets go while stowing / one-handed sprint
    if (loose > 0.001) L = H.mix(L, H.target('free', 'L'), smooth(loose));
    const flat = euler(0, this.yaw, 0);
    for (const T of [L, Rt]) { const s = this.char.sink(T.pos, 0.05); if (s) T.pos.addScaledVector(this.char.chestF, s); }       // palms on the vest, not in it
    this.char.solveArm('R', Rt.pos, Rt.quat, V(D.rhand.grip < 1 ? 0.9 : 1, -1, 0.15).applyQuaternion(flat));
    this.char.solveArm('L', L.pos, L.quat, V(D.heavy || (this.reloading && D.reload === 'break') ? -1.3 : -0.5, -0.9, 0.15).applyQuaternion(flat)); this.char.setGrip(L.grip, Rt.grip);
    for (const k in this.props) this.props[k].visible = k === prop;
    if (prop) {
      const o = this.props[prop]; o.position.copy(L.pos).addScaledVector(X.clone().applyQuaternion(L.quat), 0.1).addScaledVector(UP.clone().applyQuaternion(L.quat), 0.03);
      o.quaternion.copy(this.throwing ? L.quat : this.gun.group.quaternion);
    }
  }
}
