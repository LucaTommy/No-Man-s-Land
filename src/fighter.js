import * as THREE from 'three';
import { terrain } from './ground.js';
import { V, clamp, clamp01, lerp, smooth, damp, wrap, rand, kf, Spring } from './math.js';
import { RELOADS, CYCLES } from './weapons.js';
import { Hands } from './hands.js';
import { spot } from './character.js';
import { Ragdoll } from './ragdoll.js';
import { drip, fall, tear, whole } from './gore.js';
import { MOVES, haveMoves, perform, hold, ease } from './moves.js';

const UP = V(0, 1, 0), X = V(1, 0, 0), RAD = Math.PI / 180;
const euler = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
const TIP_FORWARD = new THREE.Quaternion().setFromAxisAngle(X, -Math.PI / 2);      // cartridges are modelled standing up
const Z6 = [0, 0, 0, 0, 0, 0];

// Carry poses as [x, y, z, pitch, yaw, roll] on top of the aimed gun.
const POSE = {
  long: { relax: [0, -0.07, 0, -0.6, 0.62, 0.1], sprint: [-0.05, -0.2, -0.09, 0.12, 1.12, -0.25], holster: [0.04, 0.22, 0.3, 1.75, 0.25, 0.2], tuck: [0.02, -0.12, 0.14, 0.95, 0.25, -0.1] },
  short: { relax: [0.03, -0.2, 0.14, -0.75, 0.35, 0], sprint: [0.03, -0.2, 0.2, 0.55, 0.25, -0.1], holster: [0.16, -0.46, 0.4, -1.35, 0, 0], tuck: [0.03, -0.1, 0.22, 0.8, 0.1, 0] },
  blade: { base: [0, 0, 0, 0.3, 0.45, -0.25], relax: [0.06, -0.14, 0.14, -0.35, -0.1, 0], sprint: [0.06, 0.02, 0.22, 0.2, 0.2, -0.2], holster: [0.12, -0.36, 0.34, -1.5, 0, 0], tuck: Z6 },
  shoulder: { relax: [0, 0, 0, 0.16, 0.12, 0], sprint: [0, 0, 0, 0.22, 0.2, 0], holster: [0.05, 0.12, 0.35, 1.6, 0.2, 0], tuck: [0, 0, 0.1, 0.5, 0.1, 0] },
};
const THROW = {
  dur: 0.86, release: 0.45, propKind: null,
  lh: [[0, 'hg'], [0.13, 'pouch'], [0.17, 'pouch'], [0.36, 'cock'], [0.39, 'cock'], [0.47, 'toss'], [0.56, 'toss'], [0.84, 'hg']],
  prop: [[0.14, 1], [0.45, 0]],
  tilt: [[0, Z6], [0.22, [0.03, -0.1, 0.03, 0.25, -0.35, 0.2]], [0.55, [0.02, -0.1, 0, 0.1, 0.25, 0.1]], [0.86, Z6]],
};
const PLANT = {
  dur: 1.15, at: 0.72, propKind: 'charge',
  lh: [[0, 'hg'], [0.24, 'pouch'], [0.32, 'pouch'], [0.6, 'wall'], [0.86, 'wall'], [1.12, 'hg']],
  prop: [[0.28, 1], [0.72, 0]],
  tilt: [[0, Z6], [0.26, [0.04, -0.14, 0.06, 0.5, -0.5, 0.25]], [0.86, [0.05, -0.16, 0.1, 0.65, -0.6, 0.3]], [1.15, Z6]],
};
export const PLATE = 50;                                     // what one armour plate soaks up
const PLATING = {
  dur: 1.3, at: 0.86, propKind: 'plate',
  lh: [[0, 'hg'], [0.3, 'pouch'], [0.4, 'pouch'], [0.7, 'vest'], [0.98, 'vest'], [1.26, 'hg']],
  prop: [[0.34, 1], [0.86, 0]],
  tilt: [[0, Z6], [0.3, [0.05, -0.05, 0.04, 0.35, -0.2, 0.2]], [0.95, [0.05, -0.05, 0.04, 0.4, -0.25, 0.2]], [1.3, Z6]],
};
const SLASH = {
  slash: { dur: 0.44, hit: 0.15, tilt: [[0, Z6], [0.09, [0.16, 0.1, 0.1, -0.3, -0.95, -1.1]], [0.21, [-0.26, 0, -0.14, -0.75, 1.0, -1.3]], [0.28, [-0.28, -0.04, -0.06, -0.7, 1.2, -1.2]], [0.44, Z6]] },
  back: { dur: 0.44, hit: 0.15, tilt: [[0, Z6], [0.09, [-0.26, 0.08, 0.02, -0.4, 1.15, 1.2]], [0.21, [0.18, 0.02, -0.16, -0.75, -0.8, 1.3]], [0.28, [0.2, -0.02, -0.06, -0.7, -1.0, 1.2]], [0.44, Z6]] },
  stab: { dur: 0.5, hit: 0.16, tilt: [[0, Z6], [0.09, [0.04, 0.12, 0.22, -0.5, 0, 0]], [0.17, [-0.05, 0.1, -0.22, -0.8, 0.1, 0.2]], [0.28, [-0.05, 0.08, -0.2, -0.75, 0.1, 0.5]], [0.5, Z6]] },
};

/**
 * A body with guns. The player and the AI both drive it through the same small set of intentions, so neither can do
 * anything the other cannot: { mx, mz, sprint, crouch, aim, fire, pulled, reload, slot, at }.
 */
const qt = new THREE.Quaternion(), FLAT = new THREE.Quaternion();
export class Fighter {
  constructor(world, char, guns, opt = {}) {
    Object.assign(this, { world, char, guns, fx: world.fx, audio: world.audio, team: 0, max: 100, turn: 30, speed: 1, hurtMul: 1, spreadMul: 1, slots: 0, plates: 0, gear: 1, loud: 1 }, opt);
    this.hands = new Hands(char); this.props = world.makeProps();
    for (const k in this.props) { this.props[k].visible = false; world.scene.add(this.props[k]); }
    for (const g of guns) { g.group.visible = false; world.scene.add(g.group); }
    this.pos = V(); this.vel = V(); this.shove = V(); this.dazed = 0; this.aimPoint = V(); this.chest = V(); this.head = V(); this.stats = { shots: 0, hits: 0 };
    this.back = new Spring(420, 27); this.up = new Spring(330, 24); this.side = new Spring(330, 22); this.rollS = new Spring(300, 20); this.body = new Spring(190, 19);
    this.idx = 0; this.prev = Math.min(1, guns.length - 1); for (const g of guns) g.reserve ??= Infinity;
    this.reset(0, 0, 0);
  }

  reset(x, z, yaw) {
    const floor = terrain.at(x, z); this.pos.set(x, floor, z); this.vel.set(0, 0, 0); this.yaw = this.lastYaw = yaw; this.lag = 0;
    if (this.stunt?.tend) this.gun.group.visible = true; this.stunt = null; this.easing = 0; this.prone = this.crawls = false; this.creep = 0; this.char.root.rotation.set(0, 0, 0); this.rested = -9; this.hp = this.max; this.dead = false; this.shown = this.found = this.buried = false; this.spot = 0; this.heardAt = {}; this.cause = null; this.ragdoll = null; whole(this); this.blow = null; this.lastHurt = -99; this.suppress = 0; this.stun = this.dazed = 0; this.shove.set(0, 0, 0); this.exposed = this.reveal = 0; this.armour = this.armourMax = this.slots * PLATE; this.soaked = 0; this.broke = -9;
    this.ads = 0; this.relax = 1; this.push = 0; this.spin = 0; this.off = 0; this.fineP = 0; this.fineY = 0; this.heading = 0; this.steer = 0; this.ran = false; this.sprintW = 0; this.holster = 0; this.tuck = 0; this.calm = 9; this.bloom = 0; this.cool = 0; this.buffer = 0; this.trigger = 0; this.time = rand(9);
    this.crouching = this.sprinting = false; this.action = this.cycle = this.swap = null; this.gunPitch = 0;
    for (const s of [this.back, this.up, this.side, this.rollS, this.body]) s.x = s.v = 0;
    this.char.hips = yaw + Math.PI; this.char.root.visible = true;
    for (const g of this.guns) { g.group.visible = false; g.ammo = g.def.mag; g.loaded = true; g.locked = g.needCycle = false; g.heat = 0; }
    this.gun.group.visible = true; this.hands.gun = this.gun;
    this.aimPoint.set(x - Math.sin(yaw) * 6, floor + 1.3, z - Math.cos(yaw) * 6); this.char.root.updateMatrixWorld(true); this.measure();
  }
  hide() { this.char.root.visible = false; for (const g of this.guns) g.group.visible = false; for (const k in this.props) this.props[k].visible = false; }

  get gun() { return this.guns[this.idx]; }
  get def() { return this.gun.def; }
  get reloading() { return this.action?.kind === 'reload'; }
  get plating() { return this.action?.kind === 'plate'; }
  get planting() { return this.action?.kind === 'plant'; }
  get throwing() { return this.action?.kind === 'throw'; }
  /** Somebody real: whoever sits here, or a friend in another place. */
  get person() { return this.isPlayer || !!this.human; }
  get ear() { return this.isPlayer ? null : this.pos; }          // the player's own sounds are not placed in the world

  equip(i, quick = false) {
    i = (i + this.guns.length) % this.guns.length; const S = this.swap;
    if ((!S && i === this.idx) || this.dead) return;
    this.action = this.cycle = null;
    if (S) { S.to = i; if (S.done) { S.t = S.down * this.holster; S.done = false; } return; }
    this.swap = { to: i, t: 0, down: quick ? 0.09 : 0.22, upT: quick ? 0.12 : 0.3, done: false }; this.audio.play('weapon_swap', { at: this.ear });
  }

  reload() {
    const g = this.gun, D = this.def;
    if (this.action || this.swap || this.cycle || D.melee || g.ammo >= D.mag || g.reserve <= 0) return false;
    this.action = { kind: 'reload', phases: RELOADS[D.reload](D, g.ammo === 0), i: 0, t: 0, ev: 0, pace: D.reloadPace }; this.calm = 0; this.world.heard(this, 'reload'); return true;
  }

  /** Slides a fresh plate into the vest. Firing interrupts it. */
  plateUp() {
    if (this.action || this.swap || this.dead || this.stun > 0 || this.plates < 1 || this.armour >= this.armourMax - 1) return false;
    this.cycle = null; this.action = { kind: 'plate', t: 0, done: false }; this.calm = 0; this.audio.play('weapon_swap', { at: this.ear, vol: 0.6 }); return true;
  }

  /** Puts a charge on the wall at `at` (see World.wallAt). Walking away from the wall breaks it off. */
  plant(at, onSet) {
    if (this.action || this.swap || this.dead || this.stun > 0) return false; this.cycle = null; this.action = { kind: 'plant', t: 0, at, onSet, done: false }; this.hands.spot = at; this.calm = 0; this.audio.play('weapon_swap', { at: this.ear, vol: 0.6 }); return true;
  }

  /** Left-handed throw; `onRelease(handPosition)` fires when the arm comes through. */
  toss(type, onRelease) {
    if (this.action || this.swap || this.dead || this.stun > 0) return false;
    this.cycle = null; this.action = { kind: 'throw', t: 0, type, onRelease, done: false }; this.calm = 0;
    this.audio.play('grenade_pin', { at: this.ear }); return true;
  }

  // --- knife ----------------------------------------------------------------------------------------
  /** Right to left, then back again. A stab when someone is close and has their back to you. */
  slash() {
    const foe = this.inReach(2.9), back = foe && this.behind(foe); this.hand = -(this.hand || -1); this.action = { kind: 'melee', t: 0, style: back ? 'stab' : this.hand > 0 ? 'slash' : 'back', done: false }; this.calm = 0; this.cool = 0;
    if (foe && !this.crouching) { const d = foe.pos.clone().sub(this.pos).setY(0), l = d.length(); if (l > 1.1) this.vel.addScaledVector(d.divideScalar(l), Math.min(7, (l - 0.8) * 5)); }                       // step in
    this.fx.swipe(this, back ? 0 : -this.hand); this.audio.play('knife_swing', { at: this.ear }); this.world.noise(this, 3);
  }
  inReach(r) {
    let best = null, bd = r; for (const o of this.world.foes(this)) { const dx = o.pos.x - this.pos.x, dz = o.pos.z - this.pos.z, d = Math.hypot(dx, dz); if (d < bd && (d < 0.7 || Math.abs(wrap(Math.atan2(-dx, -dz) - this.yaw)) < 1) && this.world.solids.clear(this.chest, o.chest)) { bd = d; best = o; } } return best;
  }
  /** Their back is turned, they are stunned, or they have no idea you are there. */
  behind(o) { const a = Math.atan2(-(o.pos.x - this.pos.x), -(o.pos.z - this.pos.z)); return Math.abs(wrap(o.yaw - a)) < 1.1 || o.stun > 0 || (!!o.ai && !o.ai.sees && o.ai.aware < 0.5); }
  strike() {
    const o = this.inReach(1.95); if (!o) return; const back = this.behind(o), d = o.pos.clone().sub(this.pos).setY(0).normalize(), at = o.chest.clone().addScaledVector(d, -0.18), n = back ? 999 : this.def.dmg * rand(0.95, 1.05);
    o.cause = { id: this.def.id, zone: back ? 'back' : 'body', quiet: true }; this.fx.hitBody(at, d, back ? 1.6 : 1); this.audio.play('knife_hit', { at: this.ear }); o.hurt(n, d, at, this); if (this.isPlayer) this.fx.shake = Math.min(0.8, this.fx.shake + 0.22); if (this.person) this.world.hooks.hit?.(at, back ? o.max : n, back ? 'back' : 'body', o.dead, false, this);
  }

  // --- firing ---------------------------------------------------------------------------------------
  /** 0..1: how much the rounds flying past get to you. */
  get pressed() { return Math.max(clamp01((this.suppress - 0.3) / 0.9), clamp01(this.dazed / 2.5)); }
  canFire() { return !this.swap && !this.action && !this.cycle && this.cool <= 0 && this.sprintW < 0.3 && this.relax < 0.35 && this.tuck < 0.4 && this.stun <= 0 && Math.abs(this.off) < 0.35; }
  muzzle() { return this.gun.sockets.Muzzle.clone().applyMatrix4(this.gun.group.matrixWorld); }
  spreadDeg() {
    const D = this.def, base = D.scope ? lerp(D.hipSpread, D.spread, this.ads) : D.spread * (D.pellets ? lerp(1, 0.8, this.ads) : lerp(1.6, 0.5, this.ads));
    const move = clamp01(this.vel.length() / 4) * lerp(1.3, 0.5, this.ads);
    return (base + (D.pellets ? 0 : move + this.bloom * lerp(1, 0.6, this.ads))) * (this.prone ? 0.55 : this.crouching ? 0.75 : 1) * (this.person ? 1 + this.pressed * 1.1 : 1) * lerp(1, D.aimed || 1, this.ads) * (this.braced ? 0.45 : 1) * this.spreadMul;
  }

  fire() {
    const D = this.def, g = this.gun, fx = this.fx, W = this.world; if (D.melee) { this.slash(); return; }
    g.ammo--; g.sinceShot = 0; g.cylTarget++; g.heat = Math.min(1.5, g.heat + (D.mode === 'auto' ? 0.07 : 0.35));
    if (D.mech.lock && g.ammo === 0) g.locked = true;
    this.cool = Math.max(this.cool, -1 / 60) + 60 / D.rpm; this.calm = 0; this.stats.shots++;
    const muzzle = this.muzzle(), fwd = V(0, 0, -1).applyQuaternion(g.group.quaternion);
    if (D.reload === 'break' && g.ammo === 0) muzzle.add(V(-0.03, 0, 0).applyQuaternion(g.group.quaternion));   // second barrel
    fx.muzzle(muzzle, fwd, D, this.vel); this.audio.shot(D.id, this.isPlayer ? null : muzzle, D.quiet); W.noise(this, D.noise || 45); W.heard(this, D.quiet ? 'hush' : 'shot'); if (!D.quiet) this.exposed = 2;

    const aim = this.aimPoint.clone().sub(muzzle).normalize(), right = V().crossVectors(aim, UP).normalize(), up = V().crossVectors(right, aim);
    const n = D.pellets || 1, spread = Math.tan(this.spreadDeg() * RAD);
    // A barrel poked through a wall shoots the wall, not whatever is behind it.
    const stub = muzzle.clone().sub(this.chest), sl = stub.length();
    const from = W.solids.ray(this.chest.x, this.chest.y, this.chest.z, stub.x / sl, stub.y / sl, stub.z / sl, sl) ? this.chest.clone() : muzzle;
    let scored = false;
    for (let i = 0; i < n; i++) {
      const a = rand(Math.PI * 2), r = Math.sqrt(Math.random()) * spread;
      const d = aim.clone().addScaledVector(right, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r).normalize();
      if (D.projectile) { W.launch(this, from, d); break; } if (W.fly) { W.fly(this, muzzle, from, d, D); continue; }                                  // the war mode: bullets that really travel
      const hit = W.shoot(from, d, 70, this), t = i > 5 ? 0 : fx.tracer(muzzle, hit.point, D.pellets ? 0.55 : D.scope ? 1.6 : 1);
      W.bullet(this, from, d, hit, t, D); if (hit.fighter) scored = true;
    }
    if (scored) this.stats.hits++;

    this.kick();
  }
  /** What a shot does to the body and the gun. */
  kick() {
    const D = this.def, g = this.gun, fx = this.fx, c = D.recoil, soft = lerp(1, 0.75, this.ads) * (this.prone ? 0.55 : this.crouching ? 0.8 : 1) * (this.braced ? 0.35 : 1);
    this.back.v += c.back * 34 * soft; this.up.v += c.up * RAD * 30 * soft; this.body.v += Math.min(0.12, c.back * 1.5) * 18;
    this.side.v += rand(-1, 1) * c.side * RAD * 30; this.rollS.v += rand(-1, 1) * c.side * RAD * 34;
    this.bloom = Math.min(2.4, this.bloom + D.bloom * 1.3);
    if (this.isPlayer) fx.shake = Math.min(0.8, fx.shake + c.cam * 0.07);
    if (D.cycle) { if (g.ammo > 0) this.cycle = { c: CYCLES[D.cycle], t: 0, ej: false, snd: 0 }; else g.needCycle = true; }
    else if (D.shell) this.eject();
    if (D.projectile) { g.loaded = false; g.part(D.magPart).node.visible = false; fx.backblast(V(0, 0.035, 0.7).applyMatrix4(g.group.matrixWorld), V(0, 0, 1).applyQuaternion(g.group.quaternion)); }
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
      case 'fill': { const n = Math.min(D.mag - g.ammo, g.reserve); g.ammo += n; g.reserve -= n; g.loaded = true; } break;
      case 'fillone': if (g.reserve > 0) { g.ammo++; g.reserve--; } break;
      case 'unlock': g.locked = false; break;
      case 'dropmag': this.fx.drop(g.part(D.magPart).node, V(0, -1.2, 0.1).applyQuaternion(q).add(this.vel), V(rand(-3, 3), rand(-2, 2), rand(-3, 3))); break;
      case 'popclip': this.fx.drop(g.part(D.magPart).node, V(0.6, 2.2, 0.3).applyQuaternion(q).add(this.vel), V(rand(-9, 9), rand(-9, 9), rand(-9, 9))); this.audio.play('clip_ping', { at: this.ear }); break;
      case 'dumpbrass': spill('brass', 0.8, () => g.partPoint('Cylinder', [rand(-0.012, 0.012), rand(-0.012, 0.012), 0.04]), () => V(rand(-0.25, 0.25), rand(-0.2, 0.2), rand(0.5, 1.1))); break;
      case 'dumpshells': spill('shotgun', 1, (i) => g.partPoint('Barrel_Hinge', [i ? 0.015 : -0.015, 0.035, 0.05]), () => V(rand(-0.4, 0.4), rand(1.2, 1.9), rand(1.5, 2.2))); break;
      case 'rackback': if (g.needCycle) { g.needCycle = false; this.eject(); } break;
    }
    this.audio.mech(name, D.id, this.ear);
  }

  // --- damage ---------------------------------------------------------------------------------------
  hurt(n, dir, at, by, blast = null) {
    if (this.dead || this.world.ghost) return;                  // ghost: the war is worked out on another computer, this one only shows it
    n *= this.hurtMul; this.soaked = 0;
    if (this.armour > 0 && !['head', 'fire', 'back'].includes(this.cause?.zone)) {                       // plates take most of a bullet but only a third of a blast, one after the other; heads and fire go past them
      const a = Math.min(this.armour, n * (this.cause?.zone === 'blast' ? 0.35 : 0.75)), was = Math.ceil(this.armour / PLATE); this.armour -= a; n -= a; this.soaked = a; if (this.armour < 0.5) this.armour = 0; if (Math.ceil(this.armour / PLATE) < was) { this.broke = this.world.time; this.audio.play('plate_break', { at: this.ear }); }
    }
    const from = by?.s || by; if (from?.human && this.s?.match) (this.s.harm ||= new Map()).set(from, this.s.match.now);      // remembered for assists
    this.hp -= n; this.lastHurt = this.world.time; this.suppress = Math.min(1.5, this.suppress + 0.5);
    const l = dir.clone().applyAxisAngle(UP, -(this.yaw + Math.PI)), k = Math.min(1.4, n / 30);
    this.char.flinch.v += l.z * 3.4 * k; this.char.sway.v -= l.x * 3.4 * k; this.up.v += 1.2 * k; this.side.v += rand(-1.4, 1.4) * k;
    if (!(this.hp <= 0 && this.cause?.quiet)) this.onHurt?.(n, dir, by); if (this.hp <= 0) this.die(dir, at, n, by, blast);
  }
  /** A blast wave: thrown back, gun knocked aside, and a while before your head is clear. `k` 0..1. */
  knock(dir, k) {
    if (!(k >= 0.05) || !Number.isFinite(dir.x + dir.z)) return; this.shove.addScaledVector(V(dir.x, 0, dir.z).normalize(), 10 * k); if (this.shove.length() > 12) this.shove.setLength(12); this.up.v += 5 * k; this.side.v += rand(-6, 6) * k; this.rollS.v += rand(-5, 5) * k;
    if (k > 0.18) { this.stun = Math.max(this.stun, this.person ? 0.2 + 0.8 * k : 0.7 + 1.9 * k); this.action = this.cycle = null; if (!this.person) this.onStun?.(); }
  }
  die(dir, at, n, by, blast) {
    const zone = this.cause?.zone; this.blow = { dir: dir.clone(), n, blast, zone, id: this.cause?.id }; this.measure();
    if (this.stunt?.tend) this.gun.group.visible = true; this.stunt = null; this.easing = 0;
    this.hp = 0; this.dead = true; this.action = this.cycle = this.swap = null;
    for (const k in this.props) this.props[k].visible = false; this.char.setGrip(0.35, 0.35);
    this.ragdoll = new Ragdoll(this.char, this.world.solids, this.vel);
    this.blow.how = fall(this, dir, at, n, blast, zone);
    this.fx.drop(this.gun.group, this.vel.clone().add(V(rand(-0.6, 0.6), rand(0.8, 1.6), rand(-0.6, 0.6))).addScaledVector(dir, 0.8), V(rand(-4, 4), rand(-5, 5), rand(-4, 4)), 0.035);
    this.gun.group.visible = false; this.audio.play('death', { at: this.ear }); this.world.onDeath(this, by); if (!this.s) tear(this);
  }

  // --- frame ----------------------------------------------------------------------------------------
  measure() { const B = this.char.bones; spot(B.Head, this.head); this.head.y += 0.09; spot(B.Spine2, this.chest); }

  update(dt, I) {
    if (this.dead) {
      const R = this.ragdoll, b = this.blow; R.update(dt); if (!b) return;
      if (R.thud > 1.6 && !b.down) { b.down = true; this.audio.play('prone_drop', { at: this.ear, vol: clamp(R.thud / 6, 0.35, 1) }); if (R.thud > 3.5) for (let i = 0; i < 8; i++) this.fx.P.add({ p: R.p.H.x.clone(), v: V(rand(-1.6, 1.6), rand(0.1, 0.6), rand(-1.6, 1.6)), life: rand(0.5, 1.1), size: [0.2, rand(0.6, 1.1)], col: this.fx.powder || [0.5, 0.45, 0.38], alpha: 0.24, spr: 5 + (i % 3), drag: 3, fadeIn: 0.08 }); } R.thud = 0;
      if (!b.pool && b.zone !== 'fire' && b.zone && (R.still > 0.15 || R.t > 2.6)) { b.pool = true; this.fx.pool(b.zone === 'head' ? R.p.T.x : R.p.H.x.clone().lerp(R.p.N.x, 0.5), this.torn ? 1.4 : 1); }
      return;
    }
    drip(this, dt);
    this.dazed = Math.max(0, this.dazed - dt); this.shove.multiplyScalar(Math.exp(-5 * dt)); this.time += dt; this.stun = Math.max(0, this.stun - dt); this.suppress = Math.max(0, this.suppress - dt * 0.45); this.exposed = Math.max(0, this.exposed - dt);
    if (haveMoves() && this.wet()) { this.swim(dt, I); return; }
    if (!this.stunt && !!I.prone !== this.prone && this.perform(I.prone ? 'drop' : 'rise')) this.prone = !!I.prone;
    if (I.tend && !this.stunt) this.perform('revive'); if (this.stunt && this.moving(dt, I)) return;
    const trig = !!I.fire && this.stun <= 0, aimBtn = I.aim, pulled = !!I.pulled, any = I.mx || I.mz;
    this.crouching = this.prone || (!!I.crouch && !I.sprint && !((trig || aimBtn) && this.lowCover()));
    this.sprinting = !!(!this.prone && I.sprint && any && !aimBtn && !trig && !this.throwing && !this.planting);
    const sp = (this.prone ? 1.15 : this.sprinting ? (this.reloading || this.plating ? 4.6 : 6) : this.crouching ? 1.9 : lerp(3.9, 2.3, this.ads)) * this.speed * (this.stun > 0 ? 0.35 : 1) * (this.planting ? 0.35 : 1) * (this.def.move || 1) * this.gear * (this.world.drag?.(this.pos) ?? 1);
    let gx = I.mx || 0, gz = I.mz || 0; if (any && terrain.uneven) { const up = terrain.normal(this.pos.x, this.pos.z), climb = -(up.x * gx + up.z * gz); gx *= 1 - clamp(climb, 0, 0.5) * 0.7; gz *= 1 - clamp(climb, 0, 0.5) * 0.7; }          // uphill is slower
    const n = Math.max(1, Math.ceil(dt / 0.006)), h = dt / n;
    if (this.sprinting) {
      // Keys only know eight directions, so a run steers: the heading swings round on a spring and the path bends with it.
      const want = Math.atan2(-gx, -gz), pace = Math.hypot(this.vel.x, this.vel.z), w = this.person ? 14 : 19;
      if (!this.ran) { this.heading = pace > 1 ? Math.atan2(-this.vel.x, -this.vel.z) : want; this.steer = 0; }
      for (let i = 0; i < n; i++) { this.steer += (wrap(want - this.heading) * w * w - this.steer * 2 * w) * h; this.heading += this.steer * h; }
      const m = Math.hypot(gx, gz) * lerp(0.4, 1, smooth((Math.cos(want - this.heading) + 0.25) / 1.15));                 // sharp turns cost speed
      gx = -Math.sin(this.heading) * m; gz = -Math.cos(this.heading) * m;
    } else this.steer = damp(this.steer, 0, 10, dt);
    this.ran = this.sprinting;
    this.vel.x = damp(this.vel.x, gx * sp, any ? 11 : 14, dt); this.vel.z = damp(this.vel.z, gz * sp, any ? 11 : 14, dt);
    this.pos.addScaledVector(this.vel, dt).addScaledVector(this.shove, dt); this.world.contain(this); this.pos.y = damp(this.pos.y, terrain.at(this.pos.x, this.pos.z), 22, dt); const foot = this.pos.y, pit = clamp01((terrain.base(this.pos.x, this.pos.z) - foot - 0.25) / 0.35);

    // Running turns the whole body to where it is going; anything else faces the aim. The turn has a top speed and eases in.
    if (Number.isFinite(I.at.x + I.at.y + I.at.z)) this.aimPoint.copy(I.at); else if (!Number.isFinite(this.aimPoint.x + this.aimPoint.y + this.aimPoint.z)) this.aimPoint.set(this.pos.x - Math.sin(this.yaw) * 6, foot + 1.3, this.pos.z - Math.cos(this.yaw) * 6);      // one bad frame of aim must not poison the eased values for good
    for (const k of ['gunPitch', 'fineP', 'fineY', 'push']) if (!Number.isFinite(this[k])) this[k] = 0;
    if (this.sprinting) this.aimPoint.set(this.pos.x - Math.sin(this.heading) * 8, foot + 1.3, this.pos.z - Math.cos(this.heading) * 8);
    const ax = this.aimPoint.x - this.pos.x, az = this.aimPoint.z - this.pos.z, far = Math.hypot(ax, az);
    this.off = far > 0.25 ? wrap(Math.atan2(-ax, -az) - this.yaw) : 0; const max = this.prone ? 3.6 : this.turnMax || 17, w = this.sprinting ? 21 : this.turn * 1.1 * (1 - 0.45 * this.sprintW);
    for (let i = 0; i < n; i++) { this.spin = clamp(this.spin + (this.off * w * w - this.spin * 2 * w) * h, -max, max); this.off -= this.spin * h; this.yaw += this.spin * h; }
    if (far < 1.4) { this.aimPoint.x = this.pos.x - Math.sin(this.yaw) * 1.4; this.aimPoint.z = this.pos.z - Math.cos(this.yaw) * 1.4; }

    if (I.slot >= 0) this.equip(I.slot); if (I.reload) this.reload();
    this.cool -= dt; this.calm += dt; if (trig || aimBtn || this.alert) this.calm = 0;
    this.buffer = pulled ? 0.22 : Math.max(0, this.buffer - dt); this.bloom = Math.max(0, this.bloom - dt * (this.gun.sinceShot > 0.12 ? 4.5 : 0.8));
    const aiming = aimBtn && !this.sprinting && !this.swap, idle = this.calm > 4 && !this.prone && !this.action && !this.swap, run = this.sprinting && !this.reloading && !this.plating;
    this.ads = damp(this.ads, aiming ? (this.reloading ? 0.25 : 1) : 0, 13 * (this.def.quick || 1) * (this.def.slowAim || 1), dt); this.braced = !!this.def.bipod && !!I.crouch && !any; this.sprintW = damp(this.sprintW, run ? 1 : 0, run ? 8 : this.reloading ? 8 : 14, dt);
    this.relax = damp(this.relax, idle ? 1 : 0, idle ? 4.5 : 17, dt); this.tuck = damp(this.tuck, this.crowded() * (this.reloading ? 0.2 : 1), 12, dt); this.updateSwap(dt);

    const g = this.gun, D = this.def, kind = D.melee ? 'blade' : D.projectile ? 'shoulder' : D.hold.two ? 'short' : 'long', tracks = this.advance(dt, pulled), turn = wrap(this.yaw - this.lastYaw); this.lastYaw = this.yaw;
    for (const s of [this.back, this.up, this.side, this.rollS, this.body]) s.update(dt);
    const upW = 1 - Math.max(this.relax * 0.75, this.sprintW * 0.9);
    this.gunPitch = damp(this.gunPitch, clamp(Math.atan2(this.aimPoint.y - foot - (this.prone ? 0.32 : this.crouching ? 1.02 : 1.36), Math.max(1, far)), -0.9, 0.9), 18, dt);
    if (this.prone) this.crawl(dt); else this.char.locomote(dt, {
      pos: this.pos, vel: this.vel, aim: this.yaw + Math.PI, pitch: this.gunPitch * upW, blade: D.hold.blade, sprinting: this.sprinting, crouching: this.crouching, duck: pit, airborne: false, vy: 0,
      ads: this.ads, relax: this.relax, recoil: this.body.x, bank: clamp(this.steer * 0.045, -0.3, 0.3), cheek: D.hold.two ? 0.05 : D.projectile ? 0 : 0.2,
    });
    if (this.char.stepped) { this.audio.play(this.world.drag?.(this.pos) < 0.96 ? 'footstep_snow' : this.world.soft?.(this.pos) ? 'footstep_dirt' : 'footstep', { vol: this.sprinting ? 0.42 : this.crouching ? 0.08 : 0.22, at: this.ear }); this.world.heard(this, this.sprinting ? 'run' : this.crouching ? 'sneak' : 'walk'); if (this.sprinting) this.world.noise(this, 11 * this.loud); }
    this.placeGun(dt, upW, kind, tracks, turn); this.measure(); this.hands.aim = this.yaw + Math.PI;

    // Moving parts first, then the hands on top of them; fire last, so the flash leaves the barrel where it is drawn.
    this.trigger = damp(this.trigger, trig && !this.action && !this.sprinting ? 1 : 0, 40, dt);
    g.pose(dt, this.trigger, tracks, g.group.worldToLocal(this.hands.pouch())); g.group.updateMatrixWorld(true); this.placeHands(kind, tracks);
    if (this.easing > 0) { this.easing -= dt / 0.18; if (this.easing > 0) ease(this.char, 1 - this.easing); }
    if (D.mode === 'auto' ? trig || this.buffer > 0 : this.buffer > 0) {
      if (g.ammo > 0 && this.canFire()) { this.buffer = 0; this.fire(); }
      else if (g.ammo === 0 && !this.swap && !this.action && this.cool <= 0) { if (pulled) this.audio.mech('dry', D.id, this.ear); this.buffer = 0; this.reload(); }
    }
    if (g.heat > 0.3 && g.sinceShot > 0.12 && g.sinceShot < 2.6 && Math.random() < dt * 12) this.fx.wisp(this.muzzle(), Math.min(1, g.heat));
  }

  /** A move of the whole body: roll, slide, get up, tend to somebody. dx, dz is where it goes. */
  perform(name, dx = 0, dz = 0) {
    if (!haveMoves() || this.dead || this.stunt || this.swap || this.throwing || this.planting || this.action?.kind === 'melee' || (MOVES[name].travel && this.time < (this.rested ?? -9)) || (this.stun > 0 && name !== 'rise')) return false; const D = MOVES[name], l = Math.hypot(dx, dz), G = this.gun.group; if (D.travel && l < 0.1) return false;
    const yaw = l > 0.1 ? Math.atan2(-dx, -dz) : this.yaw, H = this.char.bones.RightHand; hold(this.char); G.updateMatrixWorld(true); this.stunt = { name, D, t: 0, yaw, tend: name === 'revive', grip: H.matrixWorld.clone().invert().multiply(G.matrixWorld) }; if (name === 'revive') G.visible = false; if (name !== 'rise') this.audio.play(name === 'drop' ? 'prone_drop' : name, { at: this.ear }); if (D.travel) this.world.noise?.(this, 7); return true;
  }
  moving(dt, I) {
    const S = this.stunt, D = S.D, span = D.to - D.from, G = this.gun.group; S.t += dt * D.rate; if (S.tend ? !I.tend : S.t >= span) {
      hold(this.char); this.easing = 1; this.stunt = null; this.rested = this.time + D.wait; if (S.tend) G.visible = true; this.yaw = this.lastYaw = S.yaw; this.spin = 0; return false;
    }
    const k = Math.min(1, S.t / span); if (S.tend && I.at) S.yaw = Math.atan2(-(I.at.x - this.pos.x), -(I.at.z - this.pos.z)); this.yaw = this.lastYaw = S.yaw; this.spin = 0; this.sprinting = this.ran = false; this.crouching = true; this.ads = this.sprintW = 0; this.cool = Math.max(this.cool, 0.05); this.calm = 0;
    const v = D.speed ? lerp(D.speed[0], D.speed[1], k) * this.speed : 0; this.vel.set(-Math.sin(S.yaw) * v, 0, -Math.cos(S.yaw) * v); 
    if (S.b) { const q = clamp01((S.t - 0.1) / (span - 0.5)), x = this.pos.x, z = this.pos.z; this.pos.x = lerp(S.a.x, S.b.x, q); this.pos.z = lerp(S.a.z, S.b.z, q); this.vel.set((this.pos.x - x) / Math.max(dt, 1e-3), 0, (this.pos.z - z) / Math.max(dt, 1e-3)); this.crouching = false; } else { this.pos.addScaledVector(this.vel, dt).addScaledVector(this.shove, dt); this.world.contain(this); }
    this.pos.y = damp(this.pos.y, terrain.at(this.pos.x, this.pos.z), 22, dt); const lie = S.name === 'drop' ? k : S.name === 'rise' ? 1 - k : 0;
    perform(this.char, S.name, D.from + (D.loop ? S.t % span : S.t), this.pos, S.yaw + Math.PI, lie ? this.slope(lie) : null); const real = S.t / D.rate; if (real < 0.14) ease(this.char, real / 0.14); this.char.stepped = null; this.char.chestFrame();
    if (!S.tend) { const M = this.char.bones.RightHand.matrixWorld.clone().multiply(S.grip); M.decompose(G.position, G.quaternion, G.scale); G.updateMatrixWorld(true); } this.measure(); return true;
  }

  /** How the ground lies here, as a turn: a body that lies down follows it. */
  slope(k = 1) { return qt.setFromUnitVectors(UP, terrain.normal(this.pos.x, this.pos.z)).slerp(FLAT, 1 - k); }
  /** Flat on the ground: lying still, or pulling yourself along. The hands go on the gun as always. */
  /** Deeper than a metre: you swim, and the gun stays on your back. Only where the world has a sea. */
  wet() {
    const sea = this.world.sea, d = sea == null || this.stunt || this.dead ? 0 : sea - terrain.at(this.pos.x, this.pos.z); const deep = this.swims ? d > 0.85 : d > 1.25;
    if (deep && !this.swims) { this.swims = true; this.prone = this.crawls = false; this.gun.group.visible = false; this.swimT = 0; hold(this.char); this.easing = 1; this.stroke = null; }
    else if (!deep && this.swims) { this.swims = false; if (!this.dead) this.gun.group.visible = true; hold(this.char); this.easing = 1; this.char.root.rotation.set(0, 0, 0); }
    return this.swims;
  }
  swim(dt, I) {
    const sea = this.world.sea, gx = I.mx || 0, gz = I.mz || 0, want = I.sprint ? 3.2 : 2.3, go = Math.hypot(gx, gz) > 0.1; this.crouching = this.sprinting = false;
    this.vel.x = damp(this.vel.x, gx * want, 4, dt); this.vel.z = damp(this.vel.z, gz * want, 4, dt); this.pos.addScaledVector(this.vel, dt); this.world.contain(this);
    const v = Math.hypot(this.vel.x, this.vel.z), moving = v > 0.35; if (go) this.yaw += wrap(Math.atan2(-gx, -gz) - this.yaw) * (1 - Math.exp(-7 * dt)); this.lastYaw = this.yaw;
    this.pos.y = damp(this.pos.y, sea - (moving ? 0.55 : 1.2), 6, dt); if (moving !== this.stroke) { this.stroke = moving; hold(this.char); this.easing = 1; }
    this.swimT += dt * (moving ? clamp(v / 2.3, 0.6, 1.5) : 1); const D = MOVES[moving ? 'swim' : 'float'], t = this.swimT % D.to;
    if (moving && Math.floor((this.swimT - dt) / 1.1) !== Math.floor(this.swimT / 1.1)) this.world.splash?.(this.pos);
    perform(this.char, moving ? 'swim' : 'float', t, this.pos, this.yaw + Math.PI, null); if (this.easing > 0) { this.easing -= dt / 0.25; if (this.easing > 0) ease(this.char, 1 - this.easing); } this.char.stepped = null; this.char.chestFrame();
    this.aimPoint.set(this.pos.x - Math.sin(this.yaw) * 4, this.pos.y + 1, this.pos.z - Math.cos(this.yaw) * 4);
  }
  crawl(dt) {
    const v = Math.hypot(this.vel.x, this.vel.z), go = v > 0.22, back = this.vel.x * -Math.sin(this.yaw) + this.vel.z * -Math.cos(this.yaw) < -0.1; if (go !== this.crawls) { hold(this.char); this.easing = 1; this.crawls = go; }
    const was = this.creep; this.creep += dt * (go ? (v / 0.75) * (back ? -1 : 1) : 0); const span = MOVES.crawl.to, t = ((this.creep % span) + span) % span; if (go && Math.floor(was / 1.15) !== Math.floor(this.creep / 1.15)) this.audio.play('prone_crawl', { at: this.ear, vol: 0.8 });
    perform(this.char, go ? 'crawl' : 'prone', go ? t : 0.1, this.pos, this.yaw + Math.PI, this.slope()); this.char.stepped = null; this.char.chestFrame();
  }
  /** Something low right ahead in this direction, with room to land behind it? Then over it. */
  vault(dx, dz) {
    const l = Math.hypot(dx, dz), S = this.world.solids, p = this.pos; if (l < 0.1 || !haveMoves() || this.stunt || this.prone || this.dead || this.time < this.rested) return false; dx /= l; dz /= l; const y = terrain.at(p.x, p.z), low = S.ray(p.x, y + 0.4, p.z, dx, 0, dz, 1.15); if (!low || /tree|pole|vehicle/.test(low.box.tag || '')) return false;
    const top = low.box.h + (low.box.y || 0) - y; if (top < 0.35 || top > 1.35 || S.ray(p.x, y + 1.55, p.z, dx, 0, dz, 3.4)) return false;
    for (let d = low.distance + 0.5; d < low.distance + 2.7; d += 0.15) { const x = p.x + dx * d, z = p.z + dz * d; if (Math.abs(terrain.at(x, z) - y) > 0.9) return false; if (!this.free(x, z)) continue; if (!this.perform('vault', dx, dz)) return false; Object.assign(this.stunt, { a: p.clone(), b: V(x + dx * 0.15, 0, z + dz * 0.15) }); return true; } return false;
  }
  free(x, z) { const S = this.world.solids; return (S.near?.(x, z, 0.5) || S.list).every((b) => !b.on || Math.hypot(Math.max(0, Math.abs((x - b.x) * b.c - (z - b.z) * b.s) - b.hw), Math.max(0, Math.abs((x - b.x) * b.s + (z - b.z) * b.c) - b.hd)) > 0.36); }

  /** Waist-high cover directly ahead: firing over it means standing up. */
  lowCover() {
    const s = -Math.sin(this.yaw), c = -Math.cos(this.yaw); const floor = terrain.base(this.pos.x, this.pos.z); if (this.pos.y < floor - 0.25 && terrain.ray(this.pos.x, this.pos.y + 0.8, this.pos.z, s, 0, c, 3, false) >= 0) return true;                    // in a crater, same thing: up to shoot
    const h = this.world.solids.ray(this.pos.x, floor + 0.75, this.pos.z, -Math.sin(this.yaw), 0, -Math.cos(this.yaw), 1.5); return !!h && h.box.h + (h.box.y || 0) - floor < 1.34;
  }
  /** 0..1: how much something tall right in front of the barrel forces the gun in. Gradual, so it never flaps. */
  crowded() {
    if (this.def.melee) return 0; if (this.prone) return 0; const long = (this.def.hold.two ? 0.7 : 0.95) + (this.gun.longer || 0) * 0.6, hit = this.world.solids.ray(this.pos.x, this.pos.y + (this.crouching ? 1 : 1.36), this.pos.z, -Math.sin(this.yaw), 0, -Math.cos(this.yaw), long);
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
    } else if (A?.kind === 'plate') {
      A.t += dt; tracks.push([PLATING, A.t]); if (A.t >= PLATING.at && !A.done) { A.done = true; this.plates--; this.armour = Math.min(this.armourMax, this.armour + PLATE); this.audio.play('plate_in', { at: this.ear }); }
      if (A.t >= PLATING.dur || (pulled && !A.done)) this.action = null;
    } else if (A?.kind === 'plant') {
      A.t += dt; tracks.push([PLANT, A.t]); if (A.t >= PLANT.at && !A.done) { A.done = true; A.onSet(); } if (A.t >= PLANT.dur || (!A.done && Math.hypot(this.pos.x - A.at.p.x, this.pos.z - A.at.p.z) > 1.9)) this.action = null;
    } else if (A?.kind === 'melee') {
      A.t += dt; const S = SLASH[A.style]; tracks.push([S, A.t]); if (A.t >= S.hit && !A.done) { A.done = true; this.strike(); } if (A.t >= S.dur) this.action = null;
    } else if (A) {
      A.t += dt * (A.pace || 1); let ph = A.phases[A.i]; if (ph.loop && pulled && g.ammo > 0) A.cancel = true;             // fire interrupts shell-by-shell loading
      while (ph) {
        while (A.ev < ph.ev.length && A.t >= ph.ev[A.ev][0]) this.event(ph.ev[A.ev++][1]);
        if (A.t < ph.dur) break;
        A.t -= ph.dur; A.ev = 0; if (!ph.loop || g.ammo >= D.mag || g.reserve <= 0 || A.cancel) A.i++; ph = A.phases[A.i];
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
    const D = this.def, G = this.gun.group, off = D.hold.hip.map((h, i) => lerp(h, D.hold.ads[i], this.prone ? Math.max(this.ads, 0.85) : this.ads));
    const anchor = spot(this.char.bones.RightArm, V()).add(V(...off).applyQuaternion(euler(this.gunPitch * upW, this.yaw, 0))); if (this.prone) anchor.y = Math.max(anchor.y, terrain.at(anchor.x, anchor.z) + 0.3); const to = this.aimPoint.clone().sub(anchor).normalize();
    // Fine correction from "body faces it" to "barrel points at it"; eased, so a new target swings the gun instead of snapping it.
    const near = smooth(1 - Math.abs(this.off) / 0.8);
    this.fineP = damp(this.fineP, Math.asin(clamp(to.y, -1, 1)), 26, dt); this.fineY = damp(this.fineY, clamp(wrap(Math.atan2(-to.x, -to.z) - this.yaw), -0.5, 0.5) * near, 26, dt);
    const Q = euler(this.fineP * upW, this.yaw + this.fineY, 0);
    const p = [0, 0, 0, 0, 0, 0], PS = POSE[kind], steady = lerp(1, 0.3, this.ads), h = 1 - this.holster;
    const add = (v, w) => { if (v && w) for (let i = 0; i < 6; i++) p[i] += v[i] * w; };
    add(PS.base, 1); add(PS.relax, this.relax * (1 - this.sprintW) * h * (1 - this.tuck)); add(PS.sprint, this.sprintW * h); add(PS.holster, this.holster);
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
    if (D.melee) {                                                          // never further out than the arm reaches
      const s = spot(this.char.bones.RightArm, V()), o = G.position.clone().sub(s), l = o.length(); if (l > 0.56) G.position.copy(s).addScaledVector(o, 0.56 / l); G.updateMatrixWorld(true); return;
    }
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
    if (D.melee && !tracks.some(([k]) => k === THROW)) L = H.target('guard', 'L');
    const loose = Math.max(this.holster, kind === 'short' ? this.sprintW : 0);      // support hand lets go while stowing / one-handed sprint
    if (loose > 0.001) L = H.mix(L, H.target('free', 'L'), smooth(loose));
    const flat = euler(0, this.yaw, 0);
    for (const T of [L, Rt]) { const s = this.char.sink(T.pos, 0.05); if (s) T.pos.addScaledVector(this.char.chestF, s); }       // palms on the vest, not in it
    this.char.solveArm('R', Rt.pos, Rt.quat, V(D.rhand.grip < 1 ? 0.9 : 1, this.prone ? -0.35 : -1, 0.15).applyQuaternion(flat));
    this.char.solveArm('L', L.pos, L.quat, V(D.heavy || (this.reloading && D.reload === 'break') ? -1.3 : -0.5, this.prone ? -0.3 : -0.9, 0.15).applyQuaternion(flat)); this.char.setGrip(L.grip, Rt.grip);
    for (const k in this.props) this.props[k].visible = k === prop;
    if (prop) {
      const o = this.props[prop]; o.position.copy(L.pos).addScaledVector(X.clone().applyQuaternion(L.quat), 0.1).addScaledVector(UP.clone().applyQuaternion(L.quat), 0.03);
      o.quaternion.copy(this.throwing ? L.quat : this.gun.group.quaternion);
    }
  }
}
