import * as THREE from 'three';
import { V, clamp, lerp, damp, rand } from './math.js';
import { THROWABLES } from './combat.js';

// Classic isometric framing: turned 45 degrees, long lens from far away so verticals stay nearly parallel.
export const DIST = 38;
const PITCH = 0.87, FOV = 20, S = Math.SQRT1_2;
export const TO_CAM = V(Math.cos(PITCH) * S, Math.sin(PITCH), Math.cos(PITCH) * S);
const RIGHT = V(S, 0, -S), UPWARD = V(-S, 0, -S), REACH = 17, GUN_Y = 1.3;
const TYPES = Object.keys(THROWABLES);

/** Keyboard and mouse to intentions, plus the camera. */
export class Player {
  constructor(world, fighter, camera) {
    Object.assign(this, { world, f: fighter, camera }); fighter.isPlayer = true; fighter.hurtMul = 0.42; fighter.team = 0;
    camera.fov = FOV; camera.near = 12; camera.far = 120; camera.updateProjectionMatrix();       // tight depth range, so nothing far away fights over depth
    this.focus = V(); this.ray = new THREE.Raycaster(); this.ndc = new THREE.Vector2(); this.cursor = V(); this.ground = V(); this.reset(16, 16);
  }
  reset(x, z) {
    this.f.reset(x, z, Math.PI / 4); this.f.relax = 0; this.crouch = false; this.type = 0; this.holding = false; this.refill(); this.focus.set(x, 0, z); this.look = V(); this.blockedAt = null; this.target = null;
  }
  refill() { this.bag = Object.fromEntries(TYPES.map((t) => [t, THROWABLES[t].carry])); for (const g of this.f.guns) g.reserve = g.def.projectile ? 2 : Infinity; }
  get throwable() { return TYPES[this.type]; }

  /** Where the mouse points: on an enemy, or level with the gun. */
  aim(input, W, H) {
    const f = this.f; this.ndc.set((input.x / W) * 2 - 1, 1 - (input.y / H) * 2); this.camera.updateMatrixWorld(); this.ray.setFromCamera(this.ndc, this.camera);
    const { origin: o, direction: d } = this.ray.ray, on = (y, out) => out.copy(o).addScaledVector(d, (y - o.y) / d.y); on(0.05, this.ground); on(GUN_Y, this.cursor); this.target = null;
    let best = 0.5; const p = V(), q = V();
    for (const e of this.world.foes(f)) {
      this.ray.ray.closestPointToPoint(e.head, p); const hd = p.distanceTo(e.head); this.ray.ray.distanceSqToSegment(V(e.pos.x, 0.1, e.pos.z), e.head, p, q); const bd = p.distanceTo(q);
      if (bd < best) { best = bd; this.target = e; if (hd < 0.24) this.cursor.copy(e.head); else { this.cursor.copy(q).setY(clamp(q.y, 0.35, e.chest.y + 0.1)); } }
    }
    if (this.target) return;
    // Not on anyone: the mouse still decides the direction, the height follows whoever stands on that line.
    const ax = this.cursor.x - f.pos.x, az = this.cursor.z - f.pos.z, l = Math.hypot(ax, az) || 1; let near = 1e9;
    for (const e of this.world.foes(f)) { const ex = e.pos.x - f.pos.x, ez = e.pos.z - f.pos.z, t = (ex * ax + ez * az) / l, s = Math.abs(ex * az - ez * ax) / l; if (t > 0.5 && s < 0.55 && t < near) { near = t; this.cursor.y = GUN_Y + ((e.chest.y - GUN_Y) * l) / t; } }
    this.cursor.y = clamp(this.cursor.y, 0.5, 1.5);
  }

  update(dt, input, W, H) {
    const f = this.f, w = this.world; this.aim(input, W, H); const I = { mx: 0, mz: 0, slot: -1, at: this.cursor };
    if (!f.dead) {
      const r = (input.held('KeyD') || input.held('ArrowRight') ? 1 : 0) - (input.held('KeyA') || input.held('ArrowLeft') ? 1 : 0), u = (input.held('KeyW') || input.held('ArrowUp') ? 1 : 0) - (input.held('KeyS') || input.held('ArrowDown') ? 1 : 0), l = Math.hypot(r, u) || 1;
      I.mx = (RIGHT.x * r + UPWARD.x * u) / l; I.mz = (RIGHT.z * r + UPWARD.z * u) / l; I.sprint = input.held('ShiftLeft') || input.held('ShiftRight');
      if (input.hit('KeyC') || input.hit('Space')) this.crouch = !this.crouch; if (I.sprint && (r || u)) this.crouch = false; I.crouch = this.crouch;
      if (input.hit('KeyF')) { for (let i = 0; i < 4; i++) { this.type = (this.type + 1) % 4; if (this.bag[this.throwable]) break; } }
      if (input.held('KeyG') && this.bag[this.throwable] && !f.action && !f.swap) this.holding = true;
      const T = THROWABLES[this.throwable];
      if (this.holding) {
        const to = this.ground.clone().sub(f.pos).setY(0); if (to.length() > REACH) to.setLength(REACH); to.add(f.pos); to.x = clamp(to.x, -23, 23); to.z = clamp(to.z, -23, 23);
        w.showArc(w.arc(f.hands.target('toss', 'L').pos, to), T.r); I.at = V(to.x, GUN_Y, to.z);
        if (input.tap && input.button === 2) { this.holding = false; input.keys.delete('KeyG'); input.aim = false; }                // right click cancels
        else if (!input.held('KeyG')) { const type = this.throwable; if (f.toss(type, (from) => w.throwItem(type, f, from, to))) { this.bag[type]--; this.throwAt = to; } this.holding = false; }
      } else { w.showArc(null); I.fire = input.fire || (input.tap && input.button === 0); I.pulled = input.tap && input.button === 0; I.aim = input.aim; }
      if (f.throwing && this.throwAt && f.action.t < 0.5) I.at = V(this.throwAt.x, GUN_Y, this.throwAt.z);
      I.reload = input.hit('KeyR'); I.slot = input.slot; if (input.hit('KeyQ')) I.slot = f.prev; if (input.wheel) I.slot = (f.swap ? f.swap.to : f.idx) + input.wheel;
      if (I.slot < 0 && input.wheel) I.slot = f.guns.length - 1; if (I.slot >= f.guns.length) I.slot = 0;
    } else w.showArc(null);
    f.update(dt, I);

    // Where the shot would really land, if something is in the way of the mouse.
    this.blockedAt = null;
    if (!f.dead && !this.holding) { const c = f.chest, m = f.muzzle(), d = this.cursor.clone().sub(m), l = d.length(); d.divideScalar(l || 1); const s = m.clone().sub(c), sl = s.length(), b = w.solids.ray(c.x, c.y, c.z, s.x / sl, s.y / sl, s.z / sl, sl), h = b || w.solids.ray(m.x, m.y, m.z, d.x, d.y, d.z, l - 0.3); if (h && f.ads + f.calm < 99) this.blockedAt = b ? c.clone().addScaledVector(s.divideScalar(sl), b.distance) : m.addScaledVector(d, h.distance); }
    this.updateCamera(dt, input);
  }

  updateCamera(dt, input) {
    // Lean toward the mouse. Worked out from the screen position, not the world point, so it cannot feed back on itself.
    const f = this.f, half = DIST * Math.tan((FOV * Math.PI) / 360), k = f.dead ? 0 : lerp(0.24, f.def.scope ? 1.05 : 0.5, f.ads);
    const want = V().addScaledVector(RIGHT, this.ndc.x * half * this.camera.aspect * k).addScaledVector(UPWARD, ((this.ndc.y * half) / Math.sin(PITCH)) * k);
    this.look.lerp(want, 1 - Math.exp(-6 * dt)); const at = f.dead && f.ragdoll ? f.ragdoll.p.H.x : f.pos;
    this.focus.x = damp(this.focus.x, at.x, 14, dt); this.focus.z = damp(this.focus.z, at.z, 14, dt);
    const fx = this.world.fx; fx.shake = Math.max(0, fx.shake - dt * 2.6 * (0.3 + fx.shake)); const s = fx.shake * fx.shake * 0.22;
    this.camera.position.copy(this.focus).add(this.look).setY(0.9).addScaledVector(TO_CAM, DIST); this.camera.lookAt(this.camera.position.x - TO_CAM.x, this.camera.position.y - TO_CAM.y, this.camera.position.z - TO_CAM.z);
    this.camera.position.addScaledVector(RIGHT, rand(-s, s)).addScaledVector(UPWARD, rand(-s, s)); this.camera.updateMatrixWorld();
  }
}
