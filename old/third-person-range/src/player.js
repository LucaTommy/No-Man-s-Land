import * as THREE from 'three';
import { V, clamp, clamp01, lerp, smooth, damp, rand, kf, Spring } from './math.js';
import { RELOADS, CYCLES } from './weapons.js';
import { Hands } from './hands.js';

const UP = V(0, 1, 0), X = V(1, 0, 0), RAD = Math.PI / 180;
const euler = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
const TIP_FORWARD = new THREE.Quaternion().setFromAxisAngle(X, -Math.PI / 2);      // cartridges are modelled standing up

// Carry poses as [x, y, z, pitch, yaw, roll] on top of the aimed gun.
const POSE = {
  long: { relax: [0, -0.07, 0, -0.62, 0.42, 0.1], sprint: [0, -0.13, -0.08, 0.5, 0.95, -0.2], holster: [0.04, 0.22, 0.3, 1.75, 0.25, 0.2] },
  short: { relax: [0.03, -0.2, 0.14, -0.75, 0.35, 0], sprint: [0.03, -0.2, 0.2, 0.55, 0.25, -0.1], holster: [0.16, -0.46, 0.4, -1.35, 0, 0] },
  shoulder: { relax: [0, 0, 0, 0.16, 0.12, 0], sprint: [0, 0, 0, 0.22, 0.2, 0], holster: [0.05, 0.12, 0.35, 1.6, 0.2, 0] },
};

export class Player {
  constructor(char, guns, fx, audio, camera, world) {
    Object.assign(this, { char, guns, fx, audio, camera, world });
    this.pos = V(); this.vel = V(); this.vy = 0; this.grounded = true; this.crouching = false;
    this.yaw = this.lastYaw = 0.046; this.pitch = this.lastPitch = -0.058;       // starts with the crosshair on the target
    this.lag = { x: 0, y: 0 };
    this.kickP = 0; this.kickY = 0; this.kickPv = 0; this.kickYv = 0;
    this.ads = 0; this.relax = 1; this.sprintW = 0; this.holster = 0; this.calm = 9; this.bloom = 0; this.cool = 0; this.buffer = 0; this.trigger = 0; this.time = 0;
    this.back = new Spring(420, 27); this.up = new Spring(330, 24); this.side = new Spring(330, 22); this.roll = new Spring(300, 20); this.body = new Spring(190, 19);
    this.aimDist = 15; this.aimPoint = V(0, 1.2, -15); this.look = { yaw: 0, pitch: 0, on: false }; this.camH = 1.56; this.camPiv = V(0, 1.56, 0);
    this.stats = { shots: 0, hits: 0 }; this.ray = new THREE.Raycaster(); this.hands = new Hands(char);
    this.props = world.handProps; for (const k in this.props) { this.props[k].visible = false; world.scene.add(this.props[k]); }
    for (const g of guns) { g.group.visible = false; world.scene.add(g.group); }
    this.idx = 0; this.prev = 1; this.gun.group.visible = true; this.hands.gun = this.gun;
  }

  get gun() { return this.guns[this.idx]; }
  get def() { return this.gun.def; }
  get reloading() { return this.action?.kind === 'reload'; }

  equip(i) {
    i = (i + this.guns.length) % this.guns.length;
    const S = this.swap;
    if (!S && i === this.idx) return;
    this.action = null; this.cycle = null;
    if (S) {                                    // changed mind mid-swap: go back down from wherever the gun is
      S.to = i;
      if (S.done) { S.t = S.down * this.holster; S.done = false; }
      return;
    }
    this.swap = { to: i, t: 0, down: 0.26, upT: 0.36, done: false };
    this.audio.play('woosh', { vol: 0.12, rate: 1.4 });
  }

  reload() {
    const g = this.gun, D = this.def;
    if (this.action || this.swap || this.cycle || g.ammo >= D.mag) return;
    this.action = { kind: 'reload', phases: RELOADS[D.reload](D, g.ammo === 0), i: 0, t: 0, ev: 0 };
    this.calm = 0;
  }

  /** Nearest hit on the dummy or the ground. */
  collide(o, d, far) {
    this.ray.set(o, d); this.ray.near = 0; this.ray.far = far;
    const hit = this.ray.intersectObjects(this.world.dummy.meshes, false)[0];
    let best = hit ? { distance: hit.distance, point: hit.point, object: hit.object, normal: hit.face.normal.clone().transformDirection(hit.object.matrixWorld), dummy: true } : null;
    if (d.y < -1e-4) {
      const t = -o.y / d.y;
      if (t > 0 && t < far && (!best || t < best.distance)) best = { distance: t, point: o.clone().addScaledVector(d, t).setY(0), normal: V(0, 1, 0), ground: true };
    }
    return best;
  }

  // --- firing ---------------------------------------------------------------------------------------
  canFire() { return !this.swap && !this.reloading && !this.cycle && this.cool <= 0 && this.sprintW < 0.3 && this.relax < 0.35; }
  muzzleWorld() { return this.gun.sockets.Muzzle.clone().applyMatrix4(this.gun.group.matrixWorld); }
  gunDir() { return V(0, 0, -1).applyQuaternion(this.gun.group.quaternion); }

  spreadDeg() {
    const D = this.def;
    const base = D.scope ? lerp(D.hipSpread, D.spread, this.ads) : D.spread * (D.pellets ? lerp(1, 0.8, this.ads) : lerp(1.6, 0.3, this.ads));
    const move = clamp01(this.vel.length() / 4) * lerp(1.1, 0.35, this.ads);
    const extra = D.pellets ? 0 : move + this.bloom * lerp(1, 0.5, this.ads);
    return (base + extra + (this.grounded ? 0 : 2.5)) * (this.crouching ? 0.7 : 1);
  }

  fire() {
    const D = this.def, g = this.gun, fx = this.fx;
    g.ammo--; g.sinceShot = 0; g.cylTarget++;
    g.heat = Math.min(1.5, g.heat + (D.mode === 'auto' ? 0.07 : 0.35));
    if (D.mech.lock && g.ammo === 0) g.locked = true;
    this.cool = Math.max(this.cool, -1 / 60) + 60 / D.rpm; this.calm = 0; this.stats.shots++;

    const muzzle = this.muzzleWorld(), fwd = this.gunDir();
    if (D.reload === 'break' && g.ammo === 0) muzzle.add(V(-0.03, 0, 0).applyQuaternion(g.group.quaternion));   // second barrel
    if (!this.scopedNow) fx.muzzle(muzzle, fwd, D, this.vel);
    this.audio.shot(D.id);

    const cam = this.camera.getWorldDirection(V()), right = V().crossVectors(cam, UP).normalize(), up = V().crossVectors(right, cam);
    const start = this.camera.position.clone().addScaledVector(cam, this.aimSkip);
    const n = D.pellets || 1, spread = Math.tan(this.spreadDeg() * RAD);
    for (let i = 0; i < n; i++) {
      const a = rand(Math.PI * 2), r = Math.sqrt(Math.random()) * spread;
      const d = cam.clone().addScaledVector(right, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r).normalize();
      const hit = this.collide(start, d, 260), end = hit ? hit.point.clone() : start.clone().addScaledVector(d, 160);
      const path = end.sub(muzzle), len = path.length(); path.divideScalar(len);
      if (D.projectile) { this.launch(muzzle, path); break; }
      // The bullet flies from the muzzle, so it can still clip something in front of the crosshair.
      const real = this.collide(muzzle, path, len + 0.05) || hit;
      const t = i > 5 ? 0 : fx.tracer(muzzle, real ? real.point : muzzle.clone().addScaledVector(path, len), D.pellets ? 0.55 : D.scope ? 1.5 : 1);
      if (real) this.impact(real, path, D, t);
    }

    const c = D.recoil, soft = lerp(1, 0.75, this.ads) * (this.crouching ? 0.8 : 1);
    this.back.v += c.back * 34 * soft; this.up.v += c.up * RAD * 30 * soft;
    this.side.v += rand(-1, 1) * c.side * RAD * 30; this.roll.v += rand(-1, 1) * c.side * RAD * 34;
    this.body.v += Math.min(0.12, c.back * 1.5) * 18;
    this.kickPv += c.cam * RAD * soft; this.kickYv += rand(-0.4, 0.4) * c.cam * RAD;
    fx.shake = Math.min(1, fx.shake + c.cam * 0.12); this.bloom = Math.min(2.2, this.bloom + D.bloom);

    if (D.cycle) { if (g.ammo > 0) this.cycle = { c: CYCLES[D.cycle], t: 0, ej: false, snd: 0 }; else g.needCycle = true; }   // last case stays in until the reload
    else if (D.shell) this.eject();
    if (D.projectile) { g.loaded = false; fx.backblast(V(0, 0.035, 0.7).applyMatrix4(g.group.matrixWorld), fwd.negate()); }
  }

  impact(hit, dir, D, delay) {
    const dmg = D.dmg * rand(0.93, 1.07), power = clamp(dmg / 34, 0.4, 3), W = this.world;
    const local = hit.dummy ? hit.object.worldToLocal(hit.point.clone()) : null;
    if (hit.dummy) this.stats.hits += 1 / (D.pellets || 1);
    this.fx.after(delay, () => {
      if (!hit.dummy) {
        this.fx.hitGround(hit.point, dir, power);
        if (Math.random() < (D.pellets ? 0.25 : 1)) this.audio.play('impactGeneric_light', { vol: 0.35, rate: rand(0.7, 1), at: hit.point });
        return;
      }
      const p = hit.object.localToWorld(local), zone = W.dummy.zone({ object: hit.object, point: p });
      const amount = Math.round(dmg * { head: 2, bull: 1.5, body: 1, stand: 0.4 }[zone]);
      this.fx.hitDummy(p, hit.normal, dir, power, zone);
      W.dummy.impulse(p, dir, clamp(dmg * 0.02, 0.2, 2.6));
      this.audio.play(zone === 'stand' ? 'impactWood_medium' : 'impactSoft_medium', { vol: D.pellets ? 0.25 : 0.55, rate: rand(0.9, 1.2), at: p });
      if (zone !== 'stand' && !D.pellets) this.audio.play('impactPunch_medium', { vol: 0.35, rate: rand(0.9, 1.1), at: p });
      W.onHit(p, amount, zone, W.dummy.damage(amount, dir));
    });
  }

  launch(pos, dir) {
    const W = this.world, D = this.def, head = this.gun.part('Warhead').node;
    this.fx.rocket(head, pos, dir, (p, hit) => this.fx.explode(p, (at) => {
      this.audio.synth('boom', { vol: 1, rate: rand(0.95, 1.05), at });
      this.fx.shake = Math.min(1.6, this.fx.shake + 14 / (this.pos.distanceTo(at) + 6));
      const c = W.dummy.group.position.clone().setY(1), k = hit?.dummy ? 1 : clamp01(1 - (c.distanceTo(at) - 1) / 6);
      if (k <= 0) return;
      const push = c.clone().sub(at).setY(0); if (push.lengthSq() < 0.1) push.copy(dir).setY(0); push.normalize();
      const dmg = Math.round(D.dmg * (hit?.dummy ? 1.15 : k));
      this.stats.hits++; W.dummy.impulse(c.clone().setY(1.4), push, 3 * k); W.onHit(c, dmg, hit?.dummy ? 'direct' : 'blast', W.dummy.damage(dmg, push));
    }));
    head.visible = false;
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
    switch (name) {
      case 'fill': g.ammo = D.mag; g.loaded = true; break;
      case 'fillone': g.ammo++; break;
      case 'unlock': g.locked = false; break;
      case 'dropmag': this.fx.drop(g.part(D.magPart).node, V(0, -1.2, 0.1).applyQuaternion(q).add(this.vel), V(rand(-3, 3), rand(-2, 2), rand(-3, 3))); break;
      case 'dumpbrass': for (let i = 0; i < spent; i++) this.fx.shell('brass', g.partPoint('Cylinder', [rand(-0.012, 0.012), rand(-0.012, 0.012), 0.04]).applyMatrix4(M), V(rand(-0.25, 0.25), rand(-0.2, 0.2), rand(0.5, 1.1)).applyQuaternion(q).add(this.vel), 0.8, q.clone().multiply(TIP_FORWARD)); break;
      case 'dumpshells': for (let i = 0; i < spent; i++) this.fx.shell('shotgun', g.partPoint('Barrel_Hinge', [i ? 0.015 : -0.015, 0.035, 0.05]).applyMatrix4(M), V(rand(-0.4, 0.4), rand(1.2, 1.9), rand(1.5, 2.2)).applyQuaternion(q).add(this.vel), 1, q.clone().multiply(TIP_FORWARD)); break;
      case 'rackback': if (g.needCycle) { g.needCycle = false; this.eject(); } break;
    }
    this.audio.mech(name);
  }

  // --- frame ----------------------------------------------------------------------------------------
  update(dt, I) {
    this.time += dt;
    // Look. Sensitivity follows the field of view so aiming feels the same at every zoom.
    const sens = 0.0022 * Math.tan((this.camera.fov * RAD) / 2) / Math.tan(31 * RAD), L = this.look;
    L.on = I.held('KeyV');
    if (L.on) { L.yaw -= I.dx * 0.004; L.pitch = clamp(L.pitch - I.dy * 0.003, -0.7, 0.9); }
    else { this.yaw -= I.dx * sens; this.pitch = clamp(this.pitch - I.dy * sens, -1.15, 1.2); L.yaw = damp(L.yaw, 0, 12, dt); L.pitch = damp(L.pitch, 0, 12, dt); }
    const e = 1 - Math.exp(-34 * dt), kp = this.kickPv * e, ky = this.kickYv * e;
    this.kickP += kp; this.kickPv -= kp; this.kickY += ky; this.kickYv -= ky;
    if (this.gun.sinceShot > 0.09) { const r = 1 - Math.exp(-7 * dt), p = this.kickP * r; this.kickP -= p; this.kickY *= 1 - r; this.pitch += p * 0.18; }   // a little of the climb stays
    const yaw = this.yaw + this.kickY, pitch = clamp(this.pitch + this.kickP, -1.2, 1.3);

    const trig = I.fire || I.tap, aimBtn = I.aim, pulled = trig && !this.lastTrig; this.lastTrig = trig;
    this.move(dt, I, trig, aimBtn);

    if (I.slot >= 0) this.equip(I.slot);
    if (I.wheel) this.equip((this.swap ? this.swap.to : this.idx) + I.wheel);
    if (I.hit('KeyQ')) this.equip(this.prev);
    if (I.hit('KeyR')) this.reload();

    this.cool -= dt; this.calm += dt; if (trig || aimBtn) this.calm = 0;
    this.buffer = pulled ? 0.22 : Math.max(0, this.buffer - dt);
    this.bloom = Math.max(0, this.bloom - dt * (this.gun.sinceShot > 0.12 ? 4.5 : 0.8));
    const aiming = aimBtn && !this.sprinting && !this.swap && !(this.reloading && this.def.scope), idle = this.calm > 3.5 && !this.reloading && !this.swap;
    this.ads = damp(this.ads, aiming ? (this.reloading ? 0.25 : 1) : 0, 13, dt);
    this.sprintW = damp(this.sprintW, this.sprinting ? 1 : 0, this.sprinting ? 9 : 14, dt);
    this.relax = damp(this.relax, idle ? 1 : 0, idle ? 4.5 : 17, dt);
    this.updateSwap(dt);

    const g = this.gun, D = this.def, kind = D.projectile ? 'shoulder' : D.hold.two ? 'short' : 'long', tracks = this.advance(dt, pulled);

    // Body.
    const turn = { x: this.yaw - this.lastYaw, y: this.pitch - this.lastPitch }; this.lastYaw = this.yaw; this.lastPitch = this.pitch;
    for (const s of [this.back, this.up, this.side, this.roll, this.body]) s.update(dt);
    const upW = 1 - Math.max(this.relax * 0.75, this.sprintW * 0.9);
    this.char.locomote(dt, {
      pos: this.pos, vel: this.vel, aim: yaw + Math.PI, pitch: pitch * upW, blade: D.hold.blade, sprinting: this.sprinting, crouching: this.crouching, airborne: !this.grounded, vy: this.vy,
      ads: this.ads, relax: this.relax, recoil: this.body.x, cheek: D.hold.two ? 0.05 : D.projectile ? 0 : 0.2,
    });
    if (this.char.stepped && this.grounded) this.audio.play('footstep_concrete', { vol: this.sprinting ? 0.42 : this.crouching ? 0.1 : 0.25, rate: rand(0.9, 1.1) });

    this.placeCamera(dt, yaw, pitch);
    this.placeGun(dt, yaw, pitch, upW, kind, tracks, turn);

    // Moving parts first, then the hands on top of them.
    this.trigger = damp(this.trigger, trig && !this.reloading && !this.sprinting ? 1 : 0, 40, dt);
    g.pose(dt, this.trigger, tracks, g.group.worldToLocal(this.hands.pouch())); g.group.updateMatrixWorld(true);
    this.placeHands(yaw, kind, tracks);

    // Fire last, so the flash leaves the barrel exactly where it is drawn this frame.
    if (D.mode === 'auto' ? trig || this.buffer > 0 : this.buffer > 0) {
      if (g.ammo > 0 && this.canFire()) { this.buffer = 0; this.fire(); }
      else if (g.ammo === 0 && !this.swap && !this.reloading && this.cool <= 0 && this.sprintW < 0.3) { if (pulled) this.audio.mech('dry'); this.buffer = 0; this.reload(); }
    }
    if (g.heat > 0.3 && g.sinceShot > 0.12 && g.sinceShot < 2.6 && Math.random() < dt * 16) this.fx.wisp(this.muzzleWorld(), Math.min(1, g.heat));
    this.char.root.visible = g.group.visible = !this.scopedNow;
    if (this.scopedNow) for (const k in this.props) this.props[k].visible = false;
  }

  move(dt, I, trig, aimBtn) {
    const ix = (I.held('KeyD') ? 1 : 0) - (I.held('KeyA') ? 1 : 0), iz = (I.held('KeyW') ? 1 : 0) - (I.held('KeyS') ? 1 : 0), any = ix || iz;
    if (I.hit('KeyC')) this.crouching = !this.crouching;
    this.sprinting = !!(iz > 0 && (I.held('ShiftLeft') || I.held('ShiftRight')) && !aimBtn && !trig && !this.reloading && this.grounded);
    if (this.sprinting) this.crouching = false;
    const speed = this.sprinting ? 6.3 : (this.crouching ? 1.75 : lerp(3.7, 2, this.ads)) * (iz < 0 ? 0.85 : 1);
    const wish = V(); if (any) wish.set(ix, 0, -iz).normalize().multiplyScalar(speed).applyAxisAngle(UP, this.yaw);
    const ac = this.grounded ? (any ? 11 : 13) : 2; this.vel.x = damp(this.vel.x, wish.x, ac, dt); this.vel.z = damp(this.vel.z, wish.z, ac, dt);
    if (I.hit('Space') && this.grounded) {
      if (this.crouching) this.crouching = false;
      else { this.vy = 4.5; this.grounded = false; this.audio.play('footstep_concrete', { vol: 0.35, rate: 0.85 }); }
    }
    this.vy -= 12.5 * dt; this.pos.addScaledVector(this.vel, dt); this.pos.y += this.vy * dt;
    if (this.pos.y <= 0) {
      if (!this.grounded) { this.char.land.v += Math.min(2.6, -this.vy * 0.42); this.audio.play('footstep_concrete', { vol: 0.5, rate: 0.8 }); }
      this.pos.y = 0; this.vy = 0; this.grounded = true;
    }
    const d = this.world.dummy.group.position, dx = this.pos.x - d.x, dz = this.pos.z - d.z, l = Math.hypot(dx, dz);
    if (l < 0.75) { this.pos.x = d.x + (dx / (l || 1)) * 0.75; this.pos.z = d.z + (dz / (l || 1)) * 0.75; }
    this.pos.x = clamp(this.pos.x, -90, 90); this.pos.z = clamp(this.pos.z, -90, 90);
  }

  /** Stow over the shoulder (or at the hip), switch, draw. */
  updateSwap(dt) {
    const S = this.swap; if (!S) return;
    S.t += dt; this.calm = 0;
    if (S.t >= S.down && !S.done) {
      S.done = true; this.gun.group.visible = false;
      if (S.to !== this.idx) { this.prev = this.idx; this.idx = S.to; this.hands.gun = this.gun; }
      this.gun.group.visible = true; this.audio.mech('raise'); this.world.onWeapon?.();
    }
    this.holster = S.t < S.down ? smooth(S.t / S.down) : 1 - smooth((S.t - S.down) / S.upT);
    if (S.t > S.down + S.upT) { this.swap = null; this.holster = 0; }
  }

  /** Advances the reload and the pump/lever/bolt cycle; returns the keyframe tracks active this frame. */
  advance(dt, pulled) {
    const g = this.gun, D = this.def, tracks = [], A = this.action;
    if (A) {
      A.t += dt; let ph = A.phases[A.i];
      if (ph.loop && pulled && g.ammo > 0) A.cancel = true;             // fire interrupts shell-by-shell loading
      while (ph) {
        while (A.ev < ph.ev.length && A.t >= ph.ev[A.ev][0]) this.event(ph.ev[A.ev++][1]);
        if (A.t < ph.dur) break;
        A.t -= ph.dur; A.ev = 0;
        if (!ph.loop || g.ammo >= D.mag || A.cancel) A.i++;
        ph = A.phases[A.i];
      }
      if (!ph) { this.action = null; g.locked = false; g.needCycle = false; }
      else { tracks.push([ph, A.t]); if (ph.chain) tracks.push([CYCLES[ph.chain], A.t - ph.chainAt]); }
    }
    const c = this.cycle;
    if (c) {
      c.t += dt;
      if (!c.ej && c.t >= c.c.eject) { c.ej = true; this.eject(); }
      if (c.snd < 2 && c.t >= D.cycleSnd[c.snd]) this.audio.mech(c.snd++ ? 'rackfwd' : 'rackback');
      if (c.t >= c.c.dur) this.cycle = null; else tracks.push([c.c, c.t]);
    }
    return tracks;
  }

  /** Anchored to the shoulder and aimed at whatever is under the crosshair, plus pose, sway and recoil layers. */
  placeGun(dt, yaw, pitch, upW, kind, tracks, turn) {
    const D = this.def, G = this.gun.group, view = V(0, 0, -1).applyQuaternion(euler(pitch, yaw, 0));
    const from = this.aimEye.clone().addScaledVector(view, this.aimSkip), hit = this.collide(from, view, 140);
    this.aimDist = damp(this.aimDist, clamp((hit ? hit.distance : 60) + this.aimSkip, this.aimSkip + 3, 90), 12, dt);
    this.aimPoint.copy(this.aimEye).addScaledVector(view, this.aimDist);

    const off = D.hold.hip.map((h, i) => lerp(h, D.hold.ads[i], this.ads));
    const anchor = this.char.bones.RightArm.getWorldPosition(V()).add(V(...off).applyQuaternion(euler(pitch * upW, yaw, 0)));
    const to = this.aimPoint.clone().sub(anchor).add(V(0, -0.05, 0)).normalize();
    const Q = euler(Math.asin(clamp(to.y, -1, 1)) * upW, Math.atan2(-to.x, -to.z), 0);

    const p = [0, 0, 0, 0, 0, 0], PS = POSE[kind], steady = lerp(1, 0.3, this.ads);
    const add = (v, w) => { if (v && w) for (let i = 0; i < 6; i++) p[i] += v[i] * w; };
    add(PS.relax, this.relax * (1 - this.sprintW) * (1 - this.holster)); add(PS.sprint, this.sprintW * (1 - this.holster)); add(PS.holster, this.holster);
    for (const [k, t] of tracks) if (k.tilt) add(kf(k.tilt, t), 1);
    const mv = clamp01(this.vel.length() / 4) * (this.grounded ? 1 : 0.2), ph = this.char.phase * Math.PI * 2;
    add([Math.sin(ph) * 0.012, Math.abs(Math.cos(ph)) * -0.012, 0, Math.sin(ph * 2) * 0.012, Math.sin(ph) * 0.025, Math.sin(ph) * 0.02], mv * steady * (1 + this.sprintW * 2.2));
    add([0, Math.sin(this.time * 1.7) * 0.003, 0, Math.sin(this.time * 1.3) * 0.004, Math.cos(this.time * 0.9) * 0.004, 0], steady);
    const rate = 0.012 / Math.max(dt, 1e-3);
    this.lag.x = damp(this.lag.x, clamp(turn.x * rate, -0.12, 0.12), 12, dt); this.lag.y = damp(this.lag.y, clamp(turn.y * rate, -0.1, 0.1), 12, dt);
    add([0, 0, 0, -this.lag.y, -this.lag.x, this.lag.x * 0.5], steady);
    add([0, this.back.x * 0.15, this.back.x, this.up.x, this.side.x, this.roll.x], 1);

    G.quaternion.copy(Q).multiply(euler(p[3], p[4], p[5]));
    G.position.copy(anchor).add(V(p[0], p[1], p[2]).applyQuaternion(Q)).sub(V(...D.hold.ref).applyQuaternion(G.quaternion));
    G.updateMatrixWorld(true);
  }

  placeHands(yaw, kind, tracks) {
    const H = this.hands, D = this.def; let L = H.target('hg', 'L'), Rt = H.target('grip', 'R'), prop = null;
    for (const [k, t] of tracks) {
      if (k.lh) L = H.track(k.lh, t, 'L');
      if (k.rh) Rt = H.track(k.rh, t, 'R');
      if (k.prop) { let on = 0; for (const [a, b] of k.prop) if (t >= a) on = b; if (on) prop = k.propKind; }
    }
    const loose = Math.max(this.holster, kind === 'short' ? this.sprintW : 0);      // support hand lets go while stowing / one-handed sprint
    if (loose > 0.001) L = H.mix(L, H.target('free', 'L'), smooth(loose));
    const flat = euler(0, yaw, 0);
    this.char.solveArm('R', Rt.pos, Rt.quat, V(D.rhand.grip < 1 ? 1.2 : 1, -0.75, 0.25).applyQuaternion(flat));
    this.char.solveArm('L', L.pos, L.quat, V(-0.5, -0.9, 0.15).applyQuaternion(flat));
    this.char.setGrip(L.grip, Rt.grip);
    for (const k in this.props) this.props[k].visible = k === prop;
    if (prop) {
      const o = this.props[prop];
      o.position.copy(L.pos).addScaledVector(X.clone().applyQuaternion(L.quat), 0.1).addScaledVector(UP.clone().applyQuaternion(L.quat), 0.03);
      o.quaternion.copy(this.gun.group.quaternion);
    }
    // How far each wrist ended up from where the gun needs it (0 = perfect contact).
    this.handError = { L: this.char.bones.LeftHand.getWorldPosition(V()).distanceTo(L.pos), R: this.char.bones.RightHand.getWorldPosition(V()).distanceTo(Rt.pos) };
  }

  placeCamera(dt, yaw, pitch) {
    const D = this.def, C = this.camera, ads = this.ads, L = this.look;
    const scope = (this.scopedNow = !!D.scope && ads > 0.82 && !this.swap && !this.action);
    this.camH = damp(this.camH, 1.56 - this.char.crouch * 0.36, 12, dt);
    this.camPiv.set(this.pos.x, damp(this.camPiv.y, this.pos.y + this.camH, 18, dt), this.pos.z);
    const dist = lerp(2.45 + this.sprintW * 0.45, 1.25, ads), q = euler(pitch, yaw, 0);
    const at = this.camPiv.clone().add(V(lerp(0.56, 0.47, ads), lerp(0.16, 0.1, ads), 0).applyAxisAngle(UP, yaw)).add(V(0, 0, dist).applyQuaternion(q));
    this.aimSkip = dist + 0.2;
    if (scope !== !!this.wasScoped) {                                        // the scope sits elsewhere than the shoulder camera: turn so the same point stays centred
      this.wasScoped = scope; const eye = scope ? this.camPiv.clone().add(V(0.08, 0.06, 0).applyAxisAngle(UP, yaw)) : at, d = this.aimPoint.clone().sub(eye).normalize();
      const ny = Math.atan2(-d.x, -d.z), np = Math.asin(d.y), turn = Math.atan2(Math.sin(ny - yaw), Math.cos(ny - yaw));
      this.yaw += turn; this.lastYaw += turn; this.pitch += np - pitch; this.lastPitch += np - pitch; yaw += turn; pitch = np; q.copy(euler(pitch, yaw, 0));
      if (!scope) at.copy(this.camPiv).add(V(lerp(0.56, 0.47, ads), lerp(0.16, 0.1, ads), 0).applyAxisAngle(UP, yaw)).add(V(0, 0, dist).applyQuaternion(q));
    }
    if (scope) { at.copy(this.camPiv).add(V(0.08, 0.06, 0).applyAxisAngle(UP, yaw)); this.aimSkip = 0.4; }
    at.y = Math.max(0.18, at.y); this.aimEye = at.clone();
    if (L.on || Math.abs(L.yaw) > 0.002) {                                   // V: orbit the character without moving the aim
      const o = euler(clamp(pitch * 0.3 + L.pitch, -1.2, 0.5), yaw + L.yaw, 0), k = clamp01(Math.abs(L.yaw) * 2);
      at.lerp(this.camPiv.clone().add(V(0, -0.25, 0)).add(V(0, 0, 2.1).applyQuaternion(o)), k); at.y = Math.max(0.18, at.y); q.slerp(o, k);
    }
    this.fx.shake = Math.max(0, this.fx.shake - dt * 2.6);
    const s = this.fx.shake * this.fx.shake * 0.035, T = this.time;
    q.multiply(euler(Math.sin(T * 71) * s, Math.sin(T * 83 + 1) * s, Math.sin(T * 67 + 2) * s * 1.4));
    C.position.copy(at); C.quaternion.copy(q);
    const fov = scope ? 11 : lerp(62 + this.sprintW * 6, D.scope ? 34 : 45, smooth(ads));
    C.fov = scope || C.fov < 20 ? fov : damp(C.fov, fov, 16, dt); C.updateProjectionMatrix(); C.updateMatrixWorld(true);
  }
}
