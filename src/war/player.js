import * as THREE from 'three';
import { terrain } from '../ground.js';
import { V, clamp, clamp01, lerp, damp, rand, smooth } from '../math.js';
import { THROWABLES } from '../combat.js';
import { PITCH, FOV, TO_CAM, RIGHT, UPWARD } from '../player.js';
import { CLASSES } from './guns.js';
import { HX, HZ, WATER } from './land.js';
import { H } from './field.js';
import { lead } from './pilot.js';
import { steer } from './ride.js';
import { Guide, GRIP, gripOf } from '../pad.js';

/** How close and how far the camera can be: it depends on what you hold or drive. A scope sees furthest. */
const lensOf = (d, v) => (v ? (v.K.chute ? [56, 112] : v.K.air ? (v.K.job === 'bomber' ? [105, 215] : [85, 190]) : v.K.still ? [85, 170] : v.K.tank ? [46, 98] : [44, 88]) : d.scope ? [38, 88] : d.bipod || /rifle/i.test(d.cls || '') ? [38, 76] : d.projectile ? [38, 72] : d.mode === 'auto' ? [36, 68] : [34, 62]); const START = 0.62;
const REACH = 20, GUN_Y = 1.3, KINDS = ['frag', 'smoke'];
export const WAIT = 24;                                       // seconds before you can put down more kit

/** You: mouse and keys to intentions, and the camera. The buttons do what they do in the Depot. */
export class WarPlayer {
  constructor(world, fighter, camera) {
    Object.assign(this, { world, f: fighter, camera, s: null }); fighter.isPlayer = true; fighter.hurtMul = 0.75; this.shakeMul = 1; this.focus = V(); this.look = V(); this.cursor = V(); this.ground = V(); this.ray = new THREE.Raycaster(); this.ndc = new THREE.Vector2(); this.bag = { frag: 0, smoke: 0 }; this.type = 0; this.up = 0; this.gear = 0; const z = parseFloat(localStorage.getItem('war.scroll')); this.zoom = z >= 0 && z <= 1 ? z : START; this.off = 60; this.guide = new Guide(); this.lens();
  }
  lens() { const c = this.camera; c.fov = FOV; c.near = 14; c.far = 260; c.updateProjectionMatrix(); }
  /** Into the fight as soldier `s`, with the guns of their class. */
  enter(s, guns) {
    const f = this.f; this.s = s; s.f = f; f.s = s; f.team = s.team; for (const g of f.guns) g.group.visible = false; f.guns = guns; f.idx = 0; f.prev = 1; f.reset(s.pos.x, s.pos.z, s.yaw); f.hands.gun = f.gun; f.relax = 0; this.crouch = this.holding = this.flat = false; this.jab = 0; this.fill(); this.gear = 0; this.target = this.blockedAt = null; this.focus.copy(f.pos); this.look.set(0, 0, 0); this.up = 1; this.help = 0;
  }
  fill() { for (const g of this.f.guns) g.reserve = g.def.spare ?? Infinity; const c = CLASSES[this.s.cls]; this.bag = { frag: c.frags, smoke: c.smokes }; }
  get full() { const c = CLASSES[this.s.cls]; return this.f.guns.every((g) => g.reserve >= (g.def.spare ?? 0)) && this.bag.frag >= c.frags && this.bag.smoke >= c.smokes; }
  /** Ammunition from a box, a bit at a time. */
  load(k) { for (const g of this.f.guns) if (g.def.spare) g.reserve = Math.min(g.def.spare, g.reserve + Math.ceil(g.def.spare * k)); const c = CLASSES[this.s.cls]; this.extra = (this.extra || 0) + k; if (this.extra > 0.5) { this.extra = 0; if (this.bag.frag < c.frags) this.bag.frag++; else if (this.bag.smoke < c.smokes) this.bag.smoke++; } }
  get throwable() { return KINDS[this.type]; }

  /** Where the mouse points: on an enemy, or at chest height above the ground there. */
  /** Planes are far away and quick: pointing near one is enough, and the guns aim ahead of it. */
  flyer(input, W, H) {
    const f = this.f, v = this.s?.ride, seat = v?.K.seats[this.s.seat]; this.pip = null; if (v?.K.tank && seat.role === 'drive') return false; const D = !v ? f.def.arm || f.def : seat.role === 'drive' ? v.gun?.D : v.arms[this.s.seat]?.D || f.def; if (!D || D.melee) return false;
    const from = v ? (seat.role === 'drive' ? v.pos : v.mounts[this.s.seat].p) : f.chest, far = v?.K.air && !v.K.chute ? 250 : v ? 190 : 120, near = (v?.K.air ? 105 : v ? 85 : 44) * (H / 810), L = V(); let best = null, bd = near; const px = (p) => { const q = L.copy(p).project(this.camera); return Math.hypot((q.x * 0.5 + 0.5) * W - input.x, (0.5 - q.y * 0.5) * H - input.y); };
    for (const m of this.world.planes || []) { if (!m.shown || m === v || m.side === f.team || m.side === null || from.distanceTo(m.pos) > far) continue; const at = lead(from, m, D.speed || 250, V()), d = Math.min(px(m.pos), px(at)) - (m === this.was_ ? 25 : 0); if (d < bd) { bd = d; best = { m, at }; } } this.was_ = best?.m; if (!best) return false; this.mark = best.m; this.pip = best.at; this.cursor.copy(best.at); return true;
  }
  aim(input, W, H) {
    const f = this.f; this.ndc.set((input.x / W) * 2 - 1, 1 - (input.y / H) * 2); this.camera.updateMatrixWorld(); this.ray.setFromCamera(this.ndc, this.camera); const W_ = this.s?.ride?.K.air; const { origin: o, direction: d } = this.ray.ray, on = (y, out) => out.copy(o).addScaledVector(d, (y - o.y) / d.y);
    on(f.pos.y, this.ground); for (let i = 0; i < 5; i++) on(0.05 + terrain.at(clamp(this.ground.x, 2 - HX, HX - 2), clamp(this.ground.z, 2 - HZ, HZ - 2)), this.ground); on(this.ground.y + 1.1, this.cursor); for (let i = 0; i < 2; i++) on(terrain.at(this.cursor.x, this.cursor.z) + 1.15, this.cursor); this.target = null;
    if (W_) on(this.s.ride.pos.y, (this.sky ||= V())); this.mark = null; if (this.flyer(input, W, H)) return;
    let best = W_ ? 2.4 : 0.7; const p = V(), q = V(), foes = []; for (const s of this.world.soldiers) if (s.alive && !s.hidden && s.team !== f.team && Math.hypot(s.pos.x - this.cursor.x, s.pos.z - this.cursor.z) < 40) foes.push(s);
    for (const s of foes) { const head = s.f ? s.f.head : s.ride ? s.chest.clone().setY(s.chest.y + 0.3) : V(s.pos.x, s.pos.y + 1.65, s.pos.z); this.ray.ray.closestPointToPoint(head, p); const hd = p.distanceTo(head); this.ray.ray.distanceSqToSegment(V(s.pos.x, s.pos.y + 0.1, s.pos.z), head, p, q); const bd = p.distanceTo(q); if (bd < best) { best = bd; this.target = s; if (hd < 0.3) this.cursor.copy(head); else this.cursor.copy(q).setY(clamp(q.y, s.pos.y + 0.4, s.chest.y + 0.1)); } }
    this.mark = null; if (!this.target) { let bt = 400; const S = this.world.solids; for (const m of this.world.motors || []) if (m.live && !m.K.air && this.world.foe(m, f) && Math.hypot(m.pos.x - this.cursor.x, m.pos.z - this.cursor.z) < 30) for (const b of m.boxes) if (S.pierce(b, o.x, o.y, o.z, d.x, d.y, d.z, bt, W_ ? 1 : 0.2) && H.t < bt) { bt = H.t; this.mark = m; } if (this.mark) { this.cursor.copy(o).addScaledVector(d, bt); this.cursor.y = clamp(this.cursor.y, this.mark.pos.y + 0.5, this.mark.pos.y + 2); } }
    if (this.target || this.mark) return; const ax = this.cursor.x - f.pos.x, az = this.cursor.z - f.pos.z, l = Math.hypot(ax, az) || 1; let near = 1e9;
    for (const s of foes) { const ex = s.pos.x - f.pos.x, ez = s.pos.z - f.pos.z, t = (ex * ax + ez * az) / l, k = Math.abs(ex * az - ez * ax) / l; if (t > 0.5 && k < 0.6 && t < near) { near = t; const g = GUN_Y + f.pos.y; this.cursor.y = g + ((s.chest.y - g) * l) / t; } }
  }

  /** Scrolling, or Y for close, middle and far. 0 is as close as it gets, 1 as far as what you hold allows. */
  scroll(input) { let z = this.zoom; if (input.hit('KeyY')) z = z < 0.35 ? START : z < 0.8 ? 1 : 0.1; z = clamp01(z + input.zoom); if (z !== this.zoom) { this.zoom = z; clearTimeout(this.save); this.save = setTimeout(() => localStorage.setItem('war.scroll', z.toFixed(3)), 400); } }
  /** On a touchpad the crosshair helps you. */
  assist(dt, input, W, H, war) {
    const f = this.f, s = this.s, v = s.ride, S = this.world.solids, list = [], eye = v ? V(v.pos.x, v.pos.y + 2.2, v.pos.z) : f.head; const wing = v?.K.air && !v.K.chute, reach = wing ? 190 : v?.K.still ? 170 : v?.K.tank ? 75 : f.def.scope && !v ? 80 : f.def.melee ? 12 : 52, gun = v && v.K.seats[s.seat].role !== 'drive', rocket = f.def.projectile && !v;
    for (const m of this.world.planes || []) if (m.shown && m.side === 1 - f.team && (wing || (gun && !v.K.chute))) list.push([m, m.pos]); for (const m of this.world.motors || []) if (m.live && !m.K.air && (m.side !== null || !m.K.still) && this.world.foe(m, f) && (wing || (v?.K.tank && !gun) || rocket || (gun && !m.K.tank))) list.push([m, m.chest]); if (!(rocket && list.length)) for (const e of this.world.soldiers) if (e.alive && !e.hidden && e.team !== f.team && Math.hypot(e.pos.x - f.pos.x, e.pos.z - f.pos.z) < reach) list.push([e, e.chest]);
    const clear = (e) => { if (wing || e.K?.air) return true; S.skip = v || null; S.skip2 = e.K ? e : e.ride || null; const ok = S.clear(eye, e.chest, true); S.skip = S.skip2 = null; return ok; }, r = (input.held('KeyD') || input.held('ArrowRight') ? 1 : 0) - (input.held('KeyA') || input.held('ArrowLeft') ? 1 : 0), u = (input.held('KeyW') || input.held('ArrowUp') ? 1 : 0) - (input.held('KeyS') || input.held('ArrowDown') ? 1 : 0); this.camera.updateMatrixWorld(); this.guide.update(dt, input, this.camera, W, H, f.pos, list, clear, reach, wing && !gun ? this.seen(v.yaw) : v && !gun ? (u ? this.seen(v.yaw + (u < 0 ? Math.PI : 0)) : null) : r || u ? [r, u] : null, v ? (wing || v.K.still ? GRIP.plane : gun ? GRIP.mounted : GRIP.cannon) : gripOf(f.def), this.holding || (wing && !gun && Math.abs(v.off || 0) > 0.2) || (!v && (input.held('ShiftLeft') || !!f.action || !!f.swap || this.low)));
    this.shoot = input.fire || (this.guide.shoot && !this.blockedAt);
  }

  /** Which way on the screen something is heading. */
  seen(yaw) { const x = -Math.sin(yaw), z = -Math.cos(yaw); return [x * RIGHT.x + z * RIGHT.z, x * UPWARD.x + z * UPWARD.z]; }
  update(dt, input, W, H, war) {
    this.scroll(input); this.shoot = input.fire; if (!input.pad) this.guide.lock = 0; if (input.pad && !this.f.dead && (this.s.ride || this.s.f)) this.assist(dt, input, W, H, war);
    const V0 = this.s.ride; if (V0 || !this.s.f) { this.aim(input, W, H); this.near = this.door = this.blockedAt = null; this.help = 0; this.world.showArc(null); this.holding = false; if (V0) { steer(this, input, war); if (this.s.ride) this.sit(); } this.updateCamera(dt); return; }
    const f = this.f, w = this.world, s = this.s; this.aim(input, W, H); this.gear = Math.max(0, this.gear - dt); const I = { mx: 0, mz: 0, slot: -1, at: this.cursor }; this.near = null;
    if (!f.dead) {
      const r = (input.held('KeyD') || input.held('ArrowRight') ? 1 : 0) - (input.held('KeyA') || input.held('ArrowLeft') ? 1 : 0), u = (input.held('KeyW') || input.held('ArrowUp') ? 1 : 0) - (input.held('KeyS') || input.held('ArrowDown') ? 1 : 0), l = Math.hypot(r, u) || 1;
      I.mx = (RIGHT.x * r + UPWARD.x * u) / l; I.mz = (RIGHT.z * r + UPWARD.z * u) / l; I.sprint = input.held('ShiftLeft') || input.held('ShiftRight'); const low = input.hit('KeyC') || input.hit('Space'); const fx = I.mx || -Math.sin(f.yaw), fz = I.mz || -Math.cos(f.yaw);
      // Z lies down and gets up. Running into something low, or Space in front of it, goes over it. Running, rolling and C get you up too.
      if (input.hit('KeyZ') && !f.stunt && !this.holding) { this.flat = !this.flat; this.crouch = true; } else if (this.flat && !f.stunt && (low || (I.sprint && l > 0.5 && (r || u)))) { this.flat = false; this.crouch = low; }
      else if ((low || (f.sprinting && (r || u))) && f.vault(fx, fz)) this.crouch = false; else if (low && f.sprinting && f.perform('slide', I.mx, I.mz)) this.crouch = true; else if (low && !f.stunt) this.crouch = !this.crouch; I.prone = this.flat; if (input.hit('KeyB') && !this.holding && !f.prone) f.perform('roll', I.mx || -Math.sin(f.yaw), I.mz || -Math.cos(f.yaw)); if (I.sprint && (r || u) && !f.stunt && !low) this.crouch = false; I.crouch = this.crouch;
      if (input.pad && I.sprint && (r || u)) input.aim = false; if (input.hit('KeyF')) this.type = 1 - this.type; if (input.held('KeyG') && this.bag[this.throwable] && !f.action && !f.swap) this.holding = true;
      if (this.holding) {
        const to = this.ground.clone().sub(f.pos).setY(0), far = REACH * (f.prone ? 0.5 : f.crouching ? 0.8 : 1); if (to.length() > far) to.setLength(far); to.add(f.pos); w.showArc(w.arc(f.hands.target('toss', 'L').pos, to), THROWABLES[this.throwable].r); w.ring.visible = false; I.at = V(to.x, f.pos.y + GUN_Y, to.z);
        if (input.tap && input.button === 2) { this.holding = false; input.keys.delete('KeyG'); input.aim = false; } else if (!input.held('KeyG')) { const type = this.throwable; if (f.toss(type, (from) => w.throwItem(type, f, from, to))) { this.bag[type]--; this.throwAt = to; if (!this.bag[type]) this.type = this.bag[KINDS[1 - this.type]] ? 1 - this.type : this.type; } this.holding = false; }
      } else { w.showArc(null); I.fire = this.shoot || (input.tap && input.button === 0); I.pulled = (input.tap && input.button === 0) || (input.pad && this.shoot); I.aim = input.aim || (input.pad && (this.shoot || this.guide.lock > 0.3) && !I.sprint && Math.hypot(this.cursor.x - f.pos.x, this.cursor.z - f.pos.z) > 12); }
      if (f.throwing && this.throwAt && f.action.t < 0.5) I.at = V(this.throwAt.x, f.pos.y + GUN_Y, this.throwAt.z);
      // H: the bag, the box or the flare of your class.
      const kit = CLASSES[s.cls].gear; if (kit && input.hit('KeyH') && this.gear <= 0 && !f.dead) { this.gear = WAIT; if (kit === 'flare') w.flare(this.ground, s.team); else w.put(kit, V(f.pos.x - Math.sin(f.yaw) * 0.9, 0, f.pos.z - Math.cos(f.yaw) * 0.9), s.team); }
      // E: someone of your army is lying there.
      let bd = 1.9; for (const m of w.soldiers) if (m.state === 'down' && m.team === s.team && m !== s) { const d = Math.hypot(m.pos.x - f.pos.x, m.pos.z - f.pos.z); if (d < bd) { bd = d; this.near = m; } }
      this.door = this.near || f.action || this.holding ? null : war.fleet.near(f.pos, 2.4, s); if (this.door && input.hit('KeyE')) { const v = this.door; this.door = null; if (v.board(s)) { this.updateCamera(dt); return; } }
      if (this.near && input.held('KeyE')) { this.help += dt / (s.cls === 'medic' ? 1.1 : 2.4); this.near.helper = s; I.mx = I.mz = 0; I.crouch = I.tend = true; I.fire = I.pulled = I.aim = false; I.at = V(this.near.pos.x, f.pos.y + 0.3, this.near.pos.z); if (this.help >= 1) { war.match.revive(this.near, s); this.help = 0; } } else { if (this.help && this.near?.helper === s) this.near.helper = null; this.help = 0; }
      // Hold R next to a damaged vehicle of yours: support and medics carry tools. A short press still reloads.
      this.fix = null; if (!this.near && (s.cls === 'support' || s.cls === 'medic') && !f.action && !f.swap && !this.holding) { let b = 2.8; for (const v of war.fleet.list) { if (!v.hurtFor(s)) continue; const d = v.reach(f.pos); if (d < b) { b = d; this.fix = v; } } }
      const r0 = this.rHeld || 0; this.rHeld = input.held('KeyR') ? r0 + dt : 0; if (this.fix && this.rHeld > 0.25) { const v = this.fix; I.mx = I.mz = 0; I.crouch = I.tend = true; I.fire = I.pulled = I.aim = false; I.at = V(v.pos.x, f.pos.y + 0.6, v.pos.z); v.tend(s, dt); }
      I.reload = this.fix || this.late ? !this.rHeld && r0 > 0 && r0 <= 0.25 : input.hit('KeyR'); this.late = !!this.fix && this.rHeld > 0; I.slot = !war.calling && input.slot < f.guns.length ? input.slot : -1; if (input.hit('KeyQ')) I.slot = f.prev; if (f.def.melee) I.aim = false;
      const g = f.gun; if (I.pulled && !g.def.melee && g.ammo === 0 && g.reserve <= 0 && !f.swap) { const i = f.guns.findIndex((o) => !o.def.melee && (o.ammo || o.reserve > 0)); if (i >= 0) I.slot = i; }
      const k = f.guns.findIndex((o) => o.def.melee); if (I.slot >= 0) this.jab = 0; if (input.hit('KeyV') && k >= 0 && !this.holding && !f.swap && !f.throwing) { if (f.def.melee) I.fire = I.pulled = true; else { this.was = f.idx; this.jab = 1; f.equip(k, true); } }
      if (this.jab) { I.sprint = false; if (f.action?.kind === 'melee') this.jab = 2; else if (this.jab === 2) { this.jab = 0; f.equip(this.was, true); } else if (f.def.melee && !f.swap) I.pulled = true; } if (I.slot >= f.guns.length) I.slot = 0;
      f.speed = 1.06 * (terrain.at(f.pos.x, f.pos.z) < WATER - 0.15 ? 0.55 : 1);
    } else { w.showArc(null); this.holding = false; this.help = 0; }
    f.update(dt, I); this.blockedAt = null;
    if (!f.dead && !this.holding && !f.def.melee) { const c = f.chest, m = f.muzzle(), d = this.cursor.clone().sub(m), l = d.length(); d.divideScalar(l || 1); const n = m.clone().sub(c), sl = n.length(), b = w.solids.ray(c.x, c.y, c.z, n.x / sl, n.y / sl, n.z / sl, sl), h = b || w.solids.ray(m.x, m.y, m.z, d.x, d.y, d.z, l - 0.3), rim = h ? -1 : terrain.ray(m.x, m.y, m.z, d.x, d.y, d.z, l - 0.5, false); if (rim > 0) this.blockedAt = m.clone().addScaledVector(d, rim); if (h) this.blockedAt = b ? c.clone() : m.addScaledVector(d, h.distance); }
    this.updateCamera(dt);
  }

  /** On board your body is put away; its place in the world moves with the vehicle. */
  sit() { const f = this.f, v = this.s.ride; if (!v) return; if (v.K.air) { f.pos.copy(v.K.chute ? this.s.pos : v.pos); f.vel.copy(v.vel); f.yaw = v.yaw; f.chest.copy(f.pos); f.head.copy(f.pos).setY(f.pos.y + 1); f.hp = Math.max(1, this.s.hp); f.ads = f.suppress = f.dazed = f.sprintW = 0; return; } f.pos.copy(v.pos); f.vel.copy(v.vel); f.yaw = v.K.tank ? v.yaw + v.ty : v.yaw; f.chest.copy(v.pos).setY(v.pos.y + (v.K.tank ? 2 : 1.2)); f.head.copy(v.pos).setY(v.pos.y + (v.K.tank ? 3 : 2)); f.hp = Math.max(1, this.s.hp); f.ads = f.suppress = f.dazed = 0; f.sprintW = 0; }

  /** Straight into the seat: the camera starts above the vehicle. */
  arrive() { this.sit(); this.focus.copy(this.f.pos); this.look.set(0, 0, 0); }

  /** Follows you, leans towards the mouse, and when you arrive it comes down from the sky. */
  updateCamera(dt) {
    const f = this.f, v = this.s.ride, half = this.off * Math.tan((FOV * Math.PI) / 360), k = f.dead || (!v && !this.s.f) ? 0 : v ? (v.K.tank ? 0.8 : v.K.air && !v.K.chute ? 0.36 : 0.55) : lerp(0.42, f.def.scope ? 2.6 : f.def.bipod ? 1.35 : 1.1, f.ads), want = V().addScaledVector(RIGHT, this.ndc.x * half * this.camera.aspect * k).addScaledVector(UPWARD, ((this.ndc.y * half) / Math.sin(PITCH)) * k);
    const wing = v?.K.air && !v.K.chute; if (v && !v.K.tank) { want.x += v.vel.x * (wing ? 0.45 : 0.55); want.z += v.vel.z * (wing ? 0.45 : 0.55); }
    this.look.lerp(want, 1 - Math.exp(-5.5 * dt)); const at = this.watch || (f.dead && f.ragdoll ? f.ragdoll.p.H.x : f.pos), quick = this.watch ? 2.4 : 14; this.focus.x = damp(this.focus.x, at.x, quick, dt); this.focus.z = damp(this.focus.z, at.z, quick, dt);      // watch: whoever got you, while you are dead
    const c = this.camera, p = c.position.copy(this.focus).add(this.look), y = terrain.base(clamp(p.x, 2 - HX, HX - 2), clamp(p.z, 2 - HZ, HZ - 2)); this.focus.y = damp(this.focus.y, wing ? at.y - 5 : lerp(at.y, y, 0.6), wing ? 7 : 4, dt); this.flying = !!wing || !!v?.K.still;
    const fx = this.world.fx; fx.shake = Math.max(0, fx.shake - dt * 2.6 * (0.3 + fx.shake)); const s = (fx.shake * fx.shake * 0.4 + (f.dead ? 0 : f.pressed) * 0.02) * this.shakeMul; this.up = Math.max(0, this.up - dt / 1.5); if (!f.def.melee || !this.jab) this.rim = lensOf(f.def, v); this.off = damp(this.off, lerp(...this.rim, this.zoom), v ? 4 : 7, dt); this.dist = this.off + 115 * (1 - smooth(1 - this.up)) ** 1.4; const far = wing || this.dist > 130 ? Math.ceil((this.dist + 190) / 40) * 40 : 260; if (c.far !== far) { c.far = far; c.updateProjectionMatrix(); }
    this.view = V(p.x, this.focus.y + 0.9, p.z); p.copy(this.view).addScaledVector(TO_CAM, this.dist); c.lookAt(p.x - TO_CAM.x, p.y - TO_CAM.y, p.z - TO_CAM.z); p.addScaledVector(RIGHT, rand(-s, s)).addScaledVector(UPWARD, rand(-s, s)); c.updateMatrixWorld();
  }
}
