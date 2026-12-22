import { terrain } from '../ground.js';
import { V } from '../math.js';
import { THROWABLES } from '../combat.js';
import { RIGHT, UPWARD } from '../player.js';
import { CLASSES, most } from './guns.js';
import { WATER } from './land.js';
import { steer } from './ride.js';

const REACH = 20, GUN_Y = 1.3, KINDS = ['frag', 'smoke'];
export const WAIT = 24;                                       // seconds before you can put down more kit

/** What a person does in the war: from keys and a place to aim at, to walking, shooting, throwing, helping and driving. No camera and no
 *  screen in here, so it works the same for whoever sits at this computer and for somebody far away. */
export class Hands {
  constructor(world, fighter) {
    Object.assign(this, { world, f: fighter, s: null }); fighter.human = true; fighter.hurtMul = 0.75; this.cursor = V(); this.ground = V(); this.sky = V(); this.target = this.mark = null; this.shoot = false; this.bag = { frag: 0, smoke: 0 }; this.type = 0; this.gear = 0;
  }
  /** Into the fight as soldier `s`, with the guns of their class. */
  enter(s, guns) {
    const f = this.f; this.s = s; s.f = f; f.s = s; f.team = s.team; for (const g of f.guns) g.group.visible = false; f.guns = guns; f.idx = 0; f.prev = 1; f.reset(s.pos.x, s.pos.z, s.yaw); f.hands.gun = f.gun; f.relax = 0; this.crouch = this.holding = this.flat = false; this.jab = 0; this.fill(); this.gear = 0; this.target = this.blockedAt = null; this.help = 0;
  }
  fill() { for (const g of this.f.guns) g.reserve = most(g, this.s); const c = CLASSES[this.s.cls]; this.bag = { frag: c.frags, smoke: c.smokes }; }
  get full() { const c = CLASSES[this.s.cls]; return this.f.guns.every((g) => g.reserve >= (g.def.spare ? most(g, this.s) : 0)) && this.bag.frag >= c.frags && this.bag.smoke >= c.smokes; }
  /** Ammunition from a box, a bit at a time. */
  load(k) { for (const g of this.f.guns) if (g.def.spare) g.reserve = Math.min(most(g, this.s), g.reserve + Math.ceil(g.def.spare * k)); const c = CLASSES[this.s.cls]; this.extra = (this.extra || 0) + k; if (this.extra > 0.5) { this.extra = 0; if (this.bag.frag < c.frags) this.bag.frag++; else if (this.bag.smoke < c.smokes) this.bag.smoke++; } }
  get throwable() { return KINDS[this.type]; }

  /** On board your body is put away; its place in the world moves with the vehicle. */
  sit() { const f = this.f, v = this.s.ride; if (!v) return; if (v.K.air) { f.pos.copy(v.K.chute ? this.s.pos : v.pos); f.vel.copy(v.vel); f.yaw = v.yaw; f.chest.copy(f.pos); f.head.copy(f.pos).setY(f.pos.y + 1); f.hp = Math.max(1, this.s.hp); f.ads = f.suppress = f.dazed = f.sprintW = 0; return; } f.pos.copy(v.pos); f.vel.copy(v.vel); f.yaw = v.K.tank ? v.yaw + v.ty : v.yaw; f.chest.copy(v.pos).setY(v.pos.y + (v.K.tank ? 2 : 1.2)); f.head.copy(v.pos).setY(v.pos.y + (v.K.tank ? 3 : 2)); f.hp = Math.max(1, this.s.hp); f.ads = f.suppress = f.dazed = 0; f.sprintW = 0; }

  /** The homing launcher on your shoulder: it looks for an enemy vehicle near the pointer, and after a moment it has it. */
  track(dt, war) {
    const f = this.f, D = f.def.arm; if (!D?.seek || f.dead || f.swap || !f.gun.ammo) { this.lock = f.lock = null; this.lockT = 0; return; }
    if ((this.peer = (this.peer || 0) - dt) < 0) { this.peer = 0.12; const S = this.world.solids; let T = war.fleet.missiles.find(this.s.team, this.cursor, f.pos, D, 12, this.mark); if (T) { S.skip = T; if (!S.clear(f.head, T.chest, true)) T = null; S.skip = null; } if (T !== this.lock) { this.lock = T; this.lockT = 0; } }
    if (this.lock) this.lockT += dt; f.lock = this.lock && this.lockT > D.lock ? this.lock : null;
  }

  /** Shown to whoever is throwing. */
  arc() {}

  /** One moment of this person's life. `input` answers like a keyboard, `calling` means the number keys are giving orders. */
  act(dt, input, war, calling = false) {
    const V0 = this.s.ride; if (V0) { input.latched = false; this.lock = this.f.lock = null; } this.aimed = input.sights; if (V0 || !this.s.f) { this.task = this.near = this.door = this.blockedAt = null; this.help = 0; this.arc(null); this.holding = false; if (V0) { steer(this, input, war, calling); if (this.s.ride) this.sit(); } return; }
    const f = this.f, w = this.world, s = this.s; this.gear = Math.max(0, this.gear - dt); const I = { mx: 0, mz: 0, slot: -1, at: this.cursor }; this.near = null;
    if (!f.dead) {
      const r = (input.held('KeyD') || input.held('ArrowRight') ? 1 : 0) - (input.held('KeyA') || input.held('ArrowLeft') ? 1 : 0), u = (input.held('KeyW') || input.held('ArrowUp') ? 1 : 0) - (input.held('KeyS') || input.held('ArrowDown') ? 1 : 0), l = Math.hypot(r, u) || 1;
      I.mx = (RIGHT.x * r + UPWARD.x * u) / l; I.mz = (RIGHT.z * r + UPWARD.z * u) / l; I.sprint = input.held('ShiftLeft') || input.held('ShiftRight'); const low = input.hit('KeyC') || input.hit('Space'); const fx = I.mx || -Math.sin(f.yaw), fz = I.mz || -Math.cos(f.yaw);
      // Z lies down and gets up. Running into something low, or Space in front of it, goes over it. Running, rolling and C get you up too.
      if (input.hit('KeyZ') && !f.stunt && !this.holding) { this.flat = !this.flat; this.crouch = true; } else if (this.flat && !f.stunt && (low || (I.sprint && l > 0.5 && (r || u)))) { this.flat = false; this.crouch = low; }
      else if ((low || (f.sprinting && (r || u))) && f.vault(fx, fz)) this.crouch = false; else if (low && f.sprinting && f.perform('slide', I.mx, I.mz)) this.crouch = true; else if (low && !f.stunt) this.crouch = !this.crouch; I.prone = this.flat; if (input.hit('KeyB') && !this.holding && !f.prone) f.perform('roll', I.mx || -Math.sin(f.yaw), I.mz || -Math.cos(f.yaw)); if (I.sprint && (r || u) && !f.stunt && !low) this.crouch = false; I.crouch = this.crouch;
      if (I.sprint && (r || u)) { input.latched = false; if (input.pad) input.aim = false; } if (input.hit('KeyF')) this.type = 1 - this.type; if (input.held('KeyG') && this.bag[this.throwable] && !f.action && !f.swap) this.holding = true;
      if (this.holding) {
        const to = this.ground.clone().sub(f.pos).setY(0), far = REACH * (f.prone ? 0.5 : f.crouching ? 0.8 : 1); if (to.length() > far) to.setLength(far); to.add(f.pos); this.arc(to); I.at = V(to.x, f.pos.y + GUN_Y, to.z);
        if (input.tap && input.button === 2) { this.holding = false; input.keys.delete('KeyG'); input.aim = input.latched = false; } else if (!input.held('KeyG')) { const type = this.throwable; if (f.toss(type, (from) => w.throwItem(type, f, from, to))) { this.bag[type]--; this.throwAt = to; if (!this.bag[type]) this.type = this.bag[KINDS[1 - this.type]] ? 1 - this.type : this.type; } this.holding = false; }
      } else { this.arc(null); I.fire = this.shoot || (input.tap && input.button === 0); I.pulled = (input.tap && input.button === 0) || ((input.pad || input.pulse) && this.shoot); this.aimed = I.aim = input.sights || (input.pad && this.raise && !I.sprint && Math.hypot(this.cursor.x - f.pos.x, this.cursor.z - f.pos.z) > 12); }
      if (f.throwing && this.throwAt && f.action.t < 0.5) I.at = V(this.throwAt.x, f.pos.y + GUN_Y, this.throwAt.z);
      // H: the bag, the box or the flare of your class.
      const kit = CLASSES[s.cls].gear; if (kit && input.hit('KeyH') && this.gear <= 0 && !f.dead) { this.gear = WAIT; if (kit === 'flare') w.flare(this.ground, s.team); else w.put(kit, V(f.pos.x - Math.sin(f.yaw) * 0.9, 0, f.pos.z - Math.cos(f.yaw) * 0.9), s.team); }
      // E: someone of your army is lying there.
      let bd = 1.9; for (const m of w.soldiers) if (m.state === 'down' && m.team === s.team && m !== s) { const d = Math.hypot(m.pos.x - f.pos.x, m.pos.z - f.pos.z); if (d < bd) { bd = d; this.near = m; } }
      this.door = this.near || f.action || this.holding ? null : war.fleet.near(f.pos, 2.4, s); if (war.match.rules?.op?.task(s, f.pos)) this.door = null; if (this.door && input.hit('KeyE')) { const v = this.door; this.door = null; if (v.board(s)) return; }
      // Hold E at a machine or an outline: build, break, repair (operation.js).
      this.task = this.near || f.action || f.swap || this.holding ? null : war.match.rules?.op?.task(s, f.pos) || null; if (this.task) this.door = null; const busy = this.task && input.held('KeyE') && war.match.now - (s.fired ?? -9) > 0.6; if (busy) { const t = this.task; I.mx = I.mz = 0; I.crouch = I.tend = true; I.fire = I.pulled = I.aim = false; I.at = V(t.x, f.pos.y + 0.6, t.z); war.match.rules.op.work(s, t, dt); } this.busy = busy;
      if (this.near && input.held('KeyE')) { this.help += dt / (s.cls === 'medic' ? 1.1 : 2.4); this.near.helper = s; I.mx = I.mz = 0; I.crouch = I.tend = true; I.fire = I.pulled = I.aim = false; I.at = V(this.near.pos.x, f.pos.y + 0.3, this.near.pos.z); if (this.help >= 1) { war.match.revive(this.near, s); this.help = 0; } } else { if (this.help && this.near?.helper === s) this.near.helper = null; this.help = 0; }
      // Hold R next to a damaged vehicle of yours: support and medics carry tools. A short press still reloads.
      this.fix = null; if (!this.near && (s.cls === 'support' || s.cls === 'medic') && !f.action && !f.swap && !this.holding) { let b = 2.8; for (const v of war.fleet.list) { if (!v.hurtFor(s)) continue; const d = v.reach(f.pos); if (d < b) { b = d; this.fix = v; } } }
      const r0 = this.rHeld || 0; this.rHeld = input.held('KeyR') ? r0 + dt : 0; if (this.fix && this.rHeld > 0.25 && war.match.now - (s.fired ?? -9) > 1) { const v = this.fix; I.mx = I.mz = 0; I.crouch = I.tend = true; I.fire = I.pulled = I.aim = false; I.at = V(v.pos.x, f.pos.y + 0.6, v.pos.z); v.tend(s, dt); }
      I.reload = this.fix || this.late ? !this.rHeld && r0 > 0 && r0 <= 0.25 : input.hit('KeyR'); this.late = !!this.fix && this.rHeld > 0; I.slot = !calling && input.slot < f.guns.length ? input.slot : -1; if (input.hit('KeyQ')) I.slot = f.prev; if (f.def.melee) I.aim = false;
      const g = f.gun; if (I.pulled && !g.def.melee && g.ammo === 0 && g.reserve <= 0 && !f.swap) { const i = f.guns.findIndex((o) => !o.def.melee && (o.ammo || o.reserve > 0)); if (i >= 0) I.slot = i; }
      const k = f.guns.findIndex((o) => o.def.melee); if (I.slot >= 0) this.jab = 0; if (input.hit('KeyV') && k >= 0 && !this.holding && !f.swap && !f.throwing) { if (f.def.melee) I.fire = I.pulled = true; else { this.was = f.idx; this.jab = 1; f.equip(k, true); } }
      if (this.jab) { I.sprint = false; if (f.action?.kind === 'melee') this.jab = 2; else if (this.jab === 2) { this.jab = 0; f.equip(this.was, true); } else if (f.def.melee && !f.swap) I.pulled = true; } if (I.slot >= f.guns.length) I.slot = 0;
      f.speed = 1.06 * (terrain.at(f.pos.x, f.pos.z) < WATER - 0.15 ? 0.55 : 1);
    } else { this.arc(null); this.holding = false; this.help = 0; }
    this.track(dt, war); f.update(dt, I); this.blockedAt = null;
    if (!f.dead && !this.holding && !f.def.melee) { const c = f.chest, m = f.muzzle(), d = this.cursor.clone().sub(m), l = d.length(); d.divideScalar(l || 1); const n = m.clone().sub(c), sl = n.length(), b = w.solids.ray(c.x, c.y, c.z, n.x / sl, n.y / sl, n.z / sl, sl), h = b || w.solids.ray(m.x, m.y, m.z, d.x, d.y, d.z, l - 0.3), rim = h ? -1 : terrain.ray(m.x, m.y, m.z, d.x, d.y, d.z, l - 0.5, false); if (rim > 0) this.blockedAt = m.clone().addScaledVector(d, rim); if (h) this.blockedAt = b ? c.clone() : m.addScaledVector(d, h.distance); }
  }
}
