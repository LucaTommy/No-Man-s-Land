import * as THREE from 'three';
import { terrain } from './ground.js';
import { V, clamp, lerp, damp, rand } from './math.js';
import { THROWABLES, CHARGE } from './combat.js';
import { Guide, gripOf } from './pad.js';

// Classic isometric framing: turned 45 degrees, long lens from far away so verticals stay nearly parallel.
/** How close and how far you can scroll: a scope sees further. */
const lensOf = (d) => (d.scope ? [34, 74] : [34, 66]);
export const PITCH = 0.87, FOV = 20; const S = Math.SQRT1_2;
export const TO_CAM = V(Math.cos(PITCH) * S, Math.sin(PITCH), Math.cos(PITCH) * S);
export const RIGHT = V(S, 0, -S), UPWARD = V(-S, 0, -S); const REACH = 17, GUN_Y = 1.3;
const TYPES = Object.keys(THROWABLES), SPARE = 3;             // plates carried besides the ones in the vest

/** Keyboard and mouse to intentions, plus the camera. */
export class Player {
  constructor(world, fighter, camera) {
    Object.assign(this, { world, f: fighter, camera }); fighter.isPlayer = true; fighter.hurtMul = 0.42; fighter.team = 0;
    this.fov = FOV; this.carry = Object.fromEntries(TYPES.map((t) => [t, THROWABLES[t].carry])); this.shakeMul = 1; this.lens();
    const z = parseFloat(localStorage.getItem('depot.scroll')); this.zoom = z >= 0 && z <= 1 ? z : 0.5; this.dist = 38; this.guide = new Guide(); this.focus = V(); this.ray = new THREE.Raycaster(); this.ndc = new THREE.Vector2(); this.cursor = V(); this.ground = V(); this.reset(16, 16);
  }
  /** The game's long lens, with a tight depth range so nothing far away fights over depth. */
  lens() { const c = this.camera; c.fov = FOV; c.near = 12; c.far = 120; c.updateProjectionMatrix(); }
  sight() { return TO_CAM.clone().negate(); }
  reset(x, z) {
    this.f.reset(x, z, Math.atan2(x, z)); this.jab = 0; this.f.relax = 0; this.crouch = false; this.holding = this.sticking = false; this.refill(); this.type = Math.max(0, TYPES.findIndex((t) => this.bag[t])); this.focus.set(x, 0, z); this.look = V(); this.blockedAt = null; this.target = null;
  }
  refill() { this.bag = { ...this.carry }; this.charges = CHARGE.carry; for (const g of this.f.guns) g.reserve = g.def.spare ?? Infinity; const f = this.f; f.plates = f.slots ? SPARE : 0; f.armour = f.armourMax; }
  /** Is there anything left to take? */
  get full() { return this.charges >= CHARGE.carry && this.f.guns.every((g) => g.reserve >= (g.def.spare ?? 0)) && TYPES.every((t) => this.bag[t] >= this.carry[t]); }
  gainPlate() { const f = this.f; if (!f.slots || f.plates >= SPARE) return false; f.plates++; return true; }
  /** What a fallen enemy had on them: some rounds for every gun, and one throwable if there is room. */
  gain() {
    if (this.full) return false; for (const g of this.f.guns) if (g.def.spare) g.reserve = Math.min(g.def.spare, g.reserve + Math.ceil(g.def.spare * 0.3)); const t = TYPES.filter((k) => this.bag[k] < this.carry[k]); if (t.length) this.bag[t[Math.floor(Math.random() * t.length)]]++; return true;
  }
  get throwable() { return TYPES[this.type]; }

  /** Where the mouse points: on an enemy, or level with the gun. */
  aim(input, W, H) {
    const f = this.f; this.ndc.set((input.x / W) * 2 - 1, 1 - (input.y / H) * 2); this.camera.updateMatrixWorld(); this.ray.setFromCamera(this.ndc, this.camera);
    const { origin: o, direction: d } = this.ray.ray, on = (y, out) => out.copy(o).addScaledVector(d, (y - o.y) / d.y); on(0.05, this.ground); for (let i = 0; i < 3 && terrain.pits.length; i++) on(0.05 + terrain.at(this.ground.x, this.ground.z), this.ground); on(Math.max(0.5, GUN_Y + Math.min(0, f.pos.y)), this.cursor); this.target = null;
    let best = 0.5; const p = V(), q = V(), foes = this.world.foes(f).filter((e) => e.shown);           // no help with people you cannot see
    for (const e of foes) {
      this.ray.ray.closestPointToPoint(e.head, p); const hd = p.distanceTo(e.head); this.ray.ray.distanceSqToSegment(V(e.pos.x, e.pos.y + 0.1, e.pos.z), e.head, p, q); const bd = p.distanceTo(q);
      if (bd < best) { best = bd; this.target = e; if (hd < 0.24) this.cursor.copy(e.head); else { this.cursor.copy(q).setY(clamp(q.y, e.pos.y + 0.35, e.chest.y + 0.1)); } }
    }
    if (this.target) return;
    // Not on anyone: the mouse still decides the direction, the height follows whoever stands on that line.
    const ax = this.cursor.x - f.pos.x, az = this.cursor.z - f.pos.z, l = Math.hypot(ax, az) || 1; let near = 1e9;
    for (const e of foes) { const ex = e.pos.x - f.pos.x, ez = e.pos.z - f.pos.z, t = (ex * ax + ez * az) / l, s = Math.abs(ex * az - ez * ax) / l; if (t > 0.5 && s < 0.55 && t < near) { near = t; const g = GUN_Y + f.pos.y; this.cursor.y = g + ((e.chest.y - g) * l) / t; } }
    this.cursor.y = clamp(this.cursor.y, terrain.pits.length ? -0.8 : 0.5, 1.5);
  }

  update(dt, input, W, H) {
    const f = this.f, w = this.world; const zoom = clamp(this.zoom + input.zoom, 0, 1); if (zoom !== this.zoom) { this.zoom = zoom; clearTimeout(this.save); this.save = setTimeout(() => localStorage.setItem('depot.scroll', zoom.toFixed(3)), 400); }
    if (input.pad && !f.dead) { const r = input.held('KeyD') - input.held('KeyA'), u = input.held('KeyW') - input.held('KeyS'); this.camera.updateMatrixWorld(); this.guide.update(dt, input, this.camera, W, H, { from: f.pos, list: w.foes(f).filter((e) => e.shown).map((e) => [e, e.chest]), clear: (e) => w.solids.clear(f.head, e.chest, true), reach: f.def.melee ? 10 : 45, ground: this.ground, walk: r || u ? [r, u] : null, run: !!(r || u) && input.held('ShiftLeft'), grip: gripOf(f.def), busy: this.holding || this.sticking || !!f.action || !!f.swap }); } this.padOn = input.pad; const shoot = input.fire || (input.pad && this.guide.shoot && !this.blockedAt);
    this.aim(input, W, H); const I = { mx: 0, mz: 0, slot: -1, at: this.cursor };
    if (!f.dead) {
      const r = (input.held('KeyD') || input.held('ArrowRight') ? 1 : 0) - (input.held('KeyA') || input.held('ArrowLeft') ? 1 : 0), u = (input.held('KeyW') || input.held('ArrowUp') ? 1 : 0) - (input.held('KeyS') || input.held('ArrowDown') ? 1 : 0), l = Math.hypot(r, u) || 1;
      I.mx = (RIGHT.x * r + UPWARD.x * u) / l; I.mz = (RIGHT.z * r + UPWARD.z * u) / l; I.sprint = input.held('ShiftLeft') || input.held('ShiftRight');
      if (input.hit('KeyC') || input.hit('Space')) this.crouch = !this.crouch; if (I.sprint && (r || u)) this.crouch = false; I.crouch = this.crouch;
      if (input.hit('KeyF')) { for (let i = 0; i < 4; i++) { this.type = (this.type + 1) % 4; if (this.bag[this.throwable]) break; } }
      if (input.held('KeyG') && this.bag[this.throwable] && !f.action && !f.swap) this.holding = true;
      // H: hold to see where the doorway would be, let go to put the charge there, press again to set it off.
      if (input.hit('KeyH') && !w.detonate(f) && this.charges && !f.action && !f.swap && !this.holding) this.sticking = true;
      if (this.sticking) {
        const at = w.wallAt(f, this.ground); w.showBreach(at); if (input.tap && input.button === 2) { this.sticking = false; input.aim = input.latched = false; } else if (!input.held('KeyH')) { this.sticking = false; if (!at) this.noWall = 1.6; else if (f.plant(at, () => { this.charges--; w.stick(f, at); })) this.jab = 0; }
        if (!this.sticking) w.showBreach(null);
      }
      this.noWall = Math.max(0, (this.noWall || 0) - dt); const T = THROWABLES[this.throwable];
      if (this.holding) {
        const to = this.ground.clone().sub(f.pos).setY(0); if (to.length() > REACH) to.setLength(REACH); to.add(f.pos); to.x = clamp(to.x, -23, 23); to.z = clamp(to.z, -23, 23);
        w.showArc(w.arc(f.hands.target('toss', 'L').pos, to), T.r); I.at = V(to.x, GUN_Y, to.z);
        if (input.tap && input.button === 2) { this.holding = false; input.keys.delete('KeyG'); input.aim = input.latched = false; }                // right click cancels
        else if (!input.held('KeyG')) { const type = this.throwable; if (f.toss(type, (from) => w.throwItem(type, f, from, to))) { this.bag[type]--; this.throwAt = to; } this.holding = false; }
      } else { w.showArc(null); I.fire = shoot || (input.tap && input.button === 0); I.pulled = (input.tap && input.button === 0) || (input.pad && shoot); if (I.sprint && (r || u)) { input.latched = false; if (input.pad) input.aim = false; } I.aim = input.sights || (input.pad && (shoot || this.guide.raise) && !I.sprint && Math.hypot(this.cursor.x - f.pos.x, this.cursor.z - f.pos.z) > 8); }
      if (f.planting && f.action.t < 0.9) I.at = f.action.at.p.clone();
      if (f.throwing && this.throwAt && f.action.t < 0.5) I.at = V(this.throwAt.x, GUN_Y, this.throwAt.z);
      if (input.hit('KeyX') && !this.holding) f.plateUp();
      I.reload = input.hit('KeyR'); I.slot = input.slot < f.guns.length ? input.slot : -1; if (input.hit('KeyQ')) I.slot = f.prev;
      if (f.def.melee) I.aim = false;
      const g = f.gun; if (I.pulled && !g.def.melee && g.ammo === 0 && g.reserve <= 0 && !f.swap) { const i = f.guns.findIndex((o) => !o.def.melee && (o.ammo || o.reserve > 0)); if (i >= 0) I.slot = i; }
      // V: knife out, one cut, and back to the gun you had.
      const k = f.guns.findIndex((o) => o.def.melee); if (I.slot >= 0) this.jab = 0;
      if (input.hit('KeyV') && k >= 0 && !this.holding && !f.swap && !f.throwing) { if (f.def.melee) I.fire = I.pulled = true; else { this.was = f.idx; this.jab = 1; f.equip(k, true); } }
      if (this.jab) { I.sprint = false; if (f.action?.kind === 'melee') this.jab = 2; else if (this.jab === 2) { this.jab = 0; f.equip(this.was, true); } else if (f.def.melee && !f.swap) I.pulled = true; }
      if (I.slot >= f.guns.length) I.slot = 0;
    } else { w.showArc(null); w.showBreach(null); this.sticking = false; }
    f.update(dt, I);

    // Where the shot would really land, if something is in the way of the mouse.
    this.blockedAt = null;
    if (!f.dead && !this.holding) { if (f.def.melee) { this.updateCamera(dt, input); return; } const c = f.chest, m = f.muzzle(), d = this.cursor.clone().sub(m), l = d.length(); d.divideScalar(l || 1); const s = m.clone().sub(c), sl = s.length(), b = w.solids.ray(c.x, c.y, c.z, s.x / sl, s.y / sl, s.z / sl, sl), h = b || w.solids.ray(m.x, m.y, m.z, d.x, d.y, d.z, l - 0.3), rim = h || !terrain.pits.length ? -1 : terrain.ray(m.x, m.y, m.z, d.x, d.y, d.z, l - 0.3, false); if (rim > 0) this.blockedAt = m.clone().addScaledVector(d, rim); if (h && f.ads + f.calm < 99) this.blockedAt = b ? c.clone().addScaledVector(s.divideScalar(sl), b.distance) : m.addScaledVector(d, h.distance); }
    this.updateCamera(dt, input); this.guide.draw(input.pad && !f.dead);
  }

  updateCamera(dt, input) {
    // Lean toward the mouse. Worked out from the screen position, not the world point, so it cannot feed back on itself.
    if (!this.jab || !this.rim) this.rim = lensOf(this.f.def); this.dist = damp(this.dist, lerp(...this.rim, this.zoom), 7, dt); const f = this.f, half = this.dist * Math.tan((FOV * Math.PI) / 360), k = f.dead ? 0 : lerp(0.24, f.def.scope ? 1.05 : f.def.lean || 0.5, f.ads);
    const want = V().addScaledVector(RIGHT, this.ndc.x * half * this.camera.aspect * k).addScaledVector(UPWARD, ((this.ndc.y * half) / Math.sin(PITCH)) * k);
    this.look.lerp(want, 1 - Math.exp(-6 * dt)); const at = f.dead && f.ragdoll ? f.ragdoll.p.H.x : f.pos;
    this.focus.x = damp(this.focus.x, at.x, 14, dt); this.focus.z = damp(this.focus.z, at.z, 14, dt);
    const fx = this.world.fx; fx.shake = Math.max(0, fx.shake - dt * 2.6 * (0.3 + fx.shake)); const s = (fx.shake * fx.shake * 0.22 + (f.dead ? 0 : f.pressed) * 0.012) * this.shakeMul;
    this.camera.position.copy(this.focus).add(this.look).setY(0.9).addScaledVector(TO_CAM, this.dist); this.camera.lookAt(this.camera.position.x - TO_CAM.x, this.camera.position.y - TO_CAM.y, this.camera.position.z - TO_CAM.z);
    this.camera.position.addScaledVector(RIGHT, rand(-s, s)).addScaledVector(UPWARD, rand(-s, s)); this.camera.updateMatrixWorld();
  }
}
