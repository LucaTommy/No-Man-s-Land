import * as THREE from 'three';
import { terrain } from '../ground.js';
import { V, clamp, clamp01, lerp, damp, rand, smooth, wrap } from '../math.js';
import { THROWABLES } from '../combat.js';
import { PITCH, FOV, TO_CAM, RIGHT, UPWARD } from '../player.js';
import { HX, HZ } from './land.js';
import { MAP } from './maps/index.js';
import { H as HIT } from './field.js';      // (not H: that is the height of the screen in here)
import { lead } from './pilot.js';
import { Hands, WAIT } from './hands.js';
import { Coach, Guide, GRIP, gripOf } from '../pad.js';
import { rock, sight } from './canyon.js';

/** How close and how far the camera can be: it depends on what you hold or drive. A scope sees furthest. */
const lensOf = (d, v) => (MAP.city ? lens(d, v).map((x) => x * (v ? 1.2 : 1.1)) : lens(d, v));          // in a city the camera stands back further: the streets are deep and the houses tall
const lens = (d, v) => (v ? (v.K.view ? v.K.view : v.K.chute ? [56, 112] : v.K.heli ? [92, 290] : v.K.jet ? [120, 400] : v.K.air ? (v.K.job === 'bomber' ? [120, 262] : [100, 240]) : v.K.still || v.K.aa ? [85, 210] : v.K.tank ? [46, 190] : v.K.boat ? (v.K.long > 18 ? [120, 520] : v.K.long > 10 ? [84, 260] : [56, 120]) : [44, 88]) : d.arm?.seek ? [62, 124] : d.scope ? [44, 104] : [44, 92]);      // on foot: the same wide view with every gun, further still with a scope, and the homing launcher looks into the sky
const START = 0.62;
const GUN_Y = 1.3;
export { WAIT };

/** You: mouse and keys to intentions, and the camera. The buttons do what they do in the Depot. */
export class WarPlayer extends Hands {
  constructor(world, fighter, camera) {
    super(world, fighter); this.camera = camera; fighter.isPlayer = true; this.shakeMul = 1; this.focus = V(); this.look = V(); this.ray = new THREE.Raycaster(); this.ndc = new THREE.Vector2(); this.up = 0; const z = parseFloat(localStorage.getItem('war.scroll')); this.zoom = z >= 0 && z <= 1 ? z : START; this.off = 60; this.guide = new Guide(); this.coach = new Coach(); this.lens();
  }
  lens() { const c = this.camera; c.fov = FOV; c.near = 14; c.far = 420; c.updateProjectionMatrix(); }
  enter(s, guns) { super.enter(s, guns); this.focus.copy(this.f.pos); this.look.set(0, 0, 0); this.up = 1; }

  /** Where the mouse points: on an enemy, or at chest height above the ground there. */
  /** Planes are far away and quick: pointing near one is enough, and the guns aim ahead of it. */
  flyer(input, W, H) {
    const f = this.f, v = this.s?.ride, seat = v?.K.seats[this.s.seat]; this.pip = null; if (v?.K.orbit) return false; if (v?.K.tank && !v.K.aa && seat.role === 'drive') return false; const D = !v ? f.def.arm || f.def : seat.role === 'drive' ? (v.gun || v.cannon || (v.K.anchor && v.arms.find((g) => g?.D.blast)))?.D : v.arms[this.s.seat]?.D || f.def; if (!D || D.melee || D.lob) return false;
    const from = v ? (seat.role === 'drive' ? v.pos : v.mounts[this.s.seat].p) : f.chest, far = v?.K.air && !v.K.chute ? 330 : v?.K.aa ? 480 : v?.K.boat ? (v.K.root || v.K.anchor ? 620 : 420) : v ? 190 : D.seek ? D.range : 120, near = (v?.K.air ? 105 : v ? 85 : D.seek ? 110 : 44) * (H / 810), L = V(); let best = null, bd = near; const px = (p) => { const q = L.copy(p).project(this.camera); return Math.hypot((q.x * 0.5 + 0.5) * W - input.x, (0.5 - q.y * 0.5) * H - input.y); };
    for (const m of this.world.planes || []) { if (!m.shown || m === v || m.side === f.team || m.side === null || from.distanceTo(m.pos) > far) continue; const at = lead(from, m, D.speed || 250, V()), d = Math.min(px(m.pos), px(at)) - (m === this.was_ ? 25 : 0); if (d < bd) { bd = d; best = { m, at }; } } this.was_ = best?.m; if (!best) return false; this.mark = best.m; this.pip = best.at; this.cursor.copy(best.at); return true;
  }
  aim(input, W, H) {
    const f = this.f; this.ndc.set((input.x / W) * 2 - 1, 1 - (input.y / H) * 2); this.camera.updateMatrixWorld(); this.ray.setFromCamera(this.ndc, this.camera); const W_ = this.s?.ride?.K.air; const { origin: o, direction: d } = this.ray.ray, on = (y, out) => out.copy(o).addScaledVector(d, (y - o.y) / d.y);
    on(f.pos.y, this.ground); for (let i = 0; i < 5; i++) on(0.05 + terrain.at(clamp(this.ground.x, 2 - HX, HX - 2), clamp(this.ground.z, 2 - HZ, HZ - 2)), this.ground); const hit = sight(this.world.map.land, o, d, this.ground); on(this.ground.y + 1.1, this.cursor); if (!hit) for (let i = 0; i < 2; i++) on(terrain.at(this.cursor.x, this.cursor.z) + 1.15, this.cursor); this.target = null;
    if (W_) on(this.s.ride.pos.y, (this.sky ||= V())); this.mark = null; if (this.flyer(input, W, H)) return;
    let best = W_ ? 2.4 : 0.7; const p = V(), q = V(), foes = []; for (const s of this.world.soldiers) if (s.alive && !s.hidden && s.team !== f.team && Math.hypot(s.pos.x - this.cursor.x, s.pos.z - this.cursor.z) < 40) foes.push(s);
    for (const s of foes) { const head = s.f ? s.f.head : s.ride ? s.chest.clone().setY(s.chest.y + 0.3) : V(s.pos.x, s.pos.y + 1.65, s.pos.z); this.ray.ray.closestPointToPoint(head, p); const hd = p.distanceTo(head); this.ray.ray.distanceSqToSegment(V(s.pos.x, s.pos.y + 0.1, s.pos.z), head, p, q); const bd = p.distanceTo(q); if (bd < best) { best = bd; this.target = s; if (hd < 0.3 && !(input.pad && this.guide.foe === s)) this.cursor.copy(head); else this.cursor.copy(q).setY(clamp(q.y, s.pos.y + 0.4, s.chest.y + 0.1)); } }
    this.mark = null; if (!this.target) { let bt = 900; const S = this.world.solids; for (const m of this.world.motors || []) if (m.live && !m.K.air && !m.hidden && !(m.stray && m.side === null) && this.world.foe(m, f) && Math.hypot(m.pos.x - this.cursor.x, m.pos.z - this.cursor.z) < 30 + m.K.long) for (const b of m.boxes) if (S.pierce(b, o.x, o.y, o.z, d.x, d.y, d.z, bt, W_ ? 1 : 0.2) && HIT.t < bt) { bt = HIT.t; this.mark = m; } if (this.mark) { this.cursor.copy(o).addScaledVector(d, bt); const K = this.mark.K, top = K.tank ? K.tall * 0.62 : K.boat || K.rails ? 2 : K.tall; this.cursor.y = clamp(this.cursor.y, this.mark.pos.y + 0.5, this.mark.pos.y + Math.min(2, top)); } }
    if (this.target || this.mark) return; const ax = this.cursor.x - f.pos.x, az = this.cursor.z - f.pos.z, l = Math.hypot(ax, az) || 1; let near = 1e9;
    for (const s of foes) { const ex = s.pos.x - f.pos.x, ez = s.pos.z - f.pos.z, t = (ex * ax + ez * az) / l, k = Math.abs(ex * az - ez * ax) / l; if (t > 0.5 && k < 0.6 && t < near) { near = t; const g = GUN_Y + f.pos.y; this.cursor.y = g + ((s.chest.y - g) * l) / t; } }
  }

  /** Scrolling, or Y for close, middle and far. 0 is as close as it gets, 1 as far as what you hold allows. */
  scroll(input) { if (this.spy) { this.spy.zoom = clamp01(this.spy.zoom + input.zoom); return; } let z = this.zoom; if (input.hit('KeyY')) z = z < 0.35 ? START : z < 0.8 ? 1 : 0.1; z = clamp01(z + input.zoom); if (z !== this.zoom) { this.zoom = z; clearTimeout(this.save); this.save = setTimeout(() => localStorage.setItem('war.scroll', z.toFixed(3)), 400); } }
  /** On a touchpad the crosshair helps you: who it may hold on to with what you have in your hands, see pad.js. */
  assist(dt, input, W, H, war) {
    const f = this.f, s = this.s, v = s.ride, K = v?.K, S = this.world.solids, list = [], gun = v && K.seats[s.seat].role !== 'drive', orbit = K?.orbit, air = K?.air && !K.chute, wing = air && !orbit, plane = wing && !K.heli && !gun, boat = K?.boat, tank = K?.tank && !gun, rocket = f.def.projectile && !v;
    const eye = air ? v.pos : v ? V(v.pos.x, v.pos.y + 2.2, v.pos.z) : f.head, from = v ? v.pos : f.pos, reach = orbit || boat ? 420 : wing ? 190 : K?.still ? 170 : tank ? 130 : f.def.scope && !v ? 80 : f.def.melee ? 12 : 52, ahead = (p, most) => !plane || Math.abs(wrap(Math.atan2(-(p.x - from.x), -(p.z - from.z)) - v.yaw)) < most;
    for (const m of this.world.planes || []) if (m.shown && m !== v && m.side === 1 - f.team && (wing || K?.aa || rocket || (gun && !K.chute)) && ahead(m.pos, 2.4)) list.push([m, m.pos]);
    for (const m of this.world.motors || []) if (m.live && m !== v && !m.K.air && !m.hidden && (m.side !== null || !(m.K.still || m.stray)) && this.world.foe(m, f) && (air || tank || boat || rocket || (gun && !m.K.tank)) && ahead(m.pos, 0.9)) list.push([m, m.chest]);
    if (!(rocket && list.length)) for (const e of this.world.soldiers) if (e.alive && !e.hidden && e.team !== f.team && Math.hypot(e.pos.x - from.x, e.pos.z - from.z) < reach && ahead(e.pos, 0.8)) list.push([e, e.chest]);
    // No help with anybody behind a wall, in smoke, or lying low in the corn where you cannot see them either.
    const clear = (e) => { if (e.K?.air) return true; const M = war.match; if (M?.mist && !air && Math.hypot(e.pos.x - from.x, e.pos.z - from.z) > M.dim(from, e.pos, 420) * 1.3) return false; if (!e.K) { const z = this.world.map.veil(e.pos.x, e.pos.z); if ((z === 2 || (z && e.f?.crouching)) && !war.known(e)) return false; } S.skip = v || null; S.skip2 = e.K ? e : e.ride || null; const ok = S.clear(eye, e.chest, true); S.skip = S.skip2 = null; return ok; };
    const r = (input.held('KeyD') ? 1 : 0) - (input.held('KeyA') ? 1 : 0), u = (input.held('KeyW') ? 1 : 0) - (input.held('KeyS') ? 1 : 0), go = r || u, run = !v && !!go && (input.held('ShiftLeft') || input.held('ShiftRight')), G = this.guide, foe = G.foe; this.camera.updateMatrixWorld();
    G.update(dt, input, this.camera, W, H, { from, list, clear, reach, run, ride: !!v, ground: air && !K.heli && !orbit ? null : this.ground, hold: tank || boat ? 5 : 3, nose: plane ? this.seen(v.yaw) : null, walk: plane || orbit ? null : v && !K.heli ? (u && !gun && !boat ? this.seen(v.yaw + (u < 0 ? Math.PI : 0)) : null) : go ? [r, u] : null,
      grip: orbit ? GRIP.gunship : wing || K?.still ? GRIP.plane : gun ? GRIP.mounted : tank && foe && !foe.K && v.coax && !v.coax.D.guided && !v.coax.D.salvo ? GRIP.coax : v ? GRIP.cannon : gripOf(f.def), busy: this.holding || (plane && Math.abs(v.off || 0) > 0.2) || (!v && (run || !!f.action || !!f.swap || this.low)) });
    const auto = G.shoot && !this.blockedAt; this.burst = !!tank && auto && Math.abs(v.off || 0) < 0.08; this.shoot = input.fire || (auto && !tank && !boat); this.raise = this.shoot || (G.raise && !(f.def.scope && go));
    // What you should hear about now, one thing at a time.
    const hand = !v && !this.holding; this.stuck = hand && go && !G.foe && list.length ? (this.stuck || 0) + dt : 0; this.coach.update(dt, war.hud, [G.on > 0.3 && 'hold', this.holding && 'throw', G.on > 0.8 && !G.grip.settle && !f.def.melee && !orbit && 'space', this.stuck > 1.5 && 'find', this.guide.now > 60 && G.foe && 'arrows']);
  }
  /** A grenade needs a finger on G and one on the touchpad, and pressing G stops the touchpad. So G takes it out and it stays out: Space or a tap throws, G again puts it away. Holding G and letting go still works. */
  pocket(dt, input) {
    const f = this.f, A = this.arm; if (this.s.ride || !this.s.f || f.dead) { if (A) input.keys.delete('KeyG'); this.arm = null; return; } if (!A) { if (input.hit('KeyG') && this.bag[this.throwable] && !f.action && !f.swap) this.arm = { t: 0, kept: false }; return; } A.t += dt;
    if (input.hit('KeyG')) { input.keys.delete('KeyG'); input.pressed.delete('KeyG'); input.tap = true; input.button = 2; this.arm = null; } else if (input.tap && input.button === 2) this.arm = null; else if (input.tap && input.button === 0) { input.keys.delete('KeyG'); input.tap = input.fire = false; this.arm = null; } else if (!input.held('KeyG')) { if (!A.kept && A.t > 0.45) { this.arm = null; return; } A.kept = true; input.keys.add('KeyG'); }
  }
  /** A plane keeps the direction you gave it: A and D turn it, pointing somewhere sends it there, and it follows whoever you hold. The crosshair is free to help meanwhile. */
  heading(input, v) {
    const p = v.pos, G = this.guide, way = (q) => Math.atan2(-(q.x - p.x), -(q.z - p.z)), far = Math.hypot(this.sky.x - p.x, this.sky.z - p.z) > 11; if (this.way === undefined || this.wing !== v || v.edge || input.held('KeyA') || input.held('KeyD')) { this.wing = v; this.way = v.yaw + v.spin * 0.25; } else if (G.foe && !G.lost) this.way = way(this.mark ? this.cursor : G.spot); else if (!G.foe && G.idle < 0.05 && far) this.way = way(this.sky);
    this.sky.set(p.x - Math.sin(this.way) * 90, p.y, p.z - Math.cos(this.way) * 90);
  }

  /** Which way on the screen something is heading. */
  seen(yaw) { const x = -Math.sin(yaw), z = -Math.cos(yaw); return [x * RIGHT.x + z * RIGHT.z, x * UPWARD.x + z * UPWARD.z]; }
  update(dt, input, W, H, war) {
    if (this.spy?.ship && this.s?.ride !== this.spy.ship) this.spy = null; this.scroll(input); this.shoot = input.fire; this.burst = this.raise = false; const pad = input.pad && !this.f.dead && !!(this.s.ride || this.s.f), help = pad && (!this.spy || !!this.spy.ship), v = this.s.ride; if (!input.pad) this.guide.lock = 0; if (help) { this.pocket(dt, input); this.assist(dt, input, W, H, war); } else if (pad) { input.arrow = null; input.glide(dt); }
    this.aim(input, W, H); if (help && v?.K.air && !v.K.chute && !v.K.orbit && !v.K.heli && v.K.seats[this.s.seat].role === 'drive') this.heading(input, v); this.act(dt, input, war, war.calling); this.updateCamera(dt); this.guide.draw(help);
  }
  /** The curve a throw would take, and how far it reaches. */
  arc(to) { const w = this.world; if (!to) { w.showArc(null); return; } w.showArc(w.arc(this.f.hands.target('toss', 'L').pos, to), THROWABLES[this.throwable].r); w.ring.visible = false; }

  /** Straight into the seat: the camera starts above the vehicle. */
  arrive() { this.sit(); this.focus.copy(this.f.pos); this.look.set(0, 0, 0); }

  /** Follows you, leans towards the mouse, and when you arrive it comes down from the sky. */
  updateCamera(dt) {
    const f = this.f, v = this.s.ride, half = this.off * Math.tan((FOV * Math.PI) / 360), k = f.dead || (!v && !this.s.f) ? 0 : v ? (v.K.tank ? 0.8 : v.K.air && !v.K.chute ? 0.36 : v.K.boat ? 0.85 : 0.55) : lerp(0.42, f.def.scope ? 2.6 : f.def.bipod ? 1.35 : 1.1, f.ads), want = V().addScaledVector(RIGHT, this.ndc.x * half * this.camera.aspect * k).addScaledVector(UPWARD, ((this.ndc.y * half) / Math.sin(PITCH)) * k);
    // Looking for a place to send a bomb (mortar.js): the edge of the screen is the edge of its range, however far up you are.
    const spy = this.spy; if (spy) want.set(0, 0, 0).addScaledVector(RIGHT, this.ndc.x * Math.max(0, spy.reach - half * this.camera.aspect)).addScaledVector(UPWARD, this.ndc.y * Math.max(0, spy.reach - half / Math.sin(PITCH)));
    if (spy?.eye) want.copy(RIGHT).multiplyScalar(this.ndc.x * half * this.camera.aspect * 0.4).addScaledVector(UPWARD, ((this.ndc.y * half) / Math.sin(PITCH)) * 0.4);      // you fly a missile: the camera goes with it
    const wing = v?.K.air && !v.K.chute; if (v && !v.K.tank && !spy?.eye) { want.x += v.vel.x * (wing ? 0.45 : 0.55); want.z += v.vel.z * (wing ? 0.45 : 0.55); }
    if (spy?.reach) { want.x = clamp(want.x, 30 - HX - this.focus.x, HX - 30 - this.focus.x); want.z = clamp(want.z, 30 - HZ - this.focus.z, HZ - 30 - this.focus.z); }      // the target view stays over the map
    this.look.lerp(want, 1 - Math.exp(-5.5 * dt)); const at = this.watch || spy?.eye || (f.dead && f.ragdoll ? f.ragdoll.p.H.x : f.pos), quick = this.watch ? 2.4 : 14; this.focus.x = damp(this.focus.x, at.x, quick, dt); this.focus.z = damp(this.focus.z, at.z, quick, dt);      // watch: whoever got you, while you are dead
    const c = this.camera, p = c.position.copy(this.focus).add(this.look), y = terrain.base(clamp(p.x, 2 - HX, HX - 2), clamp(p.z, 2 - HZ, HZ - 2)) - (wing ? 0 : rock(p.x, p.z)); this.focus.y = damp(this.focus.y, wing ? at.y - 5 : v?.K.chute ? lerp(at.y, y, 0.6) : Math.max(at.y - 3, lerp(at.y, y, 0.6)), wing ? 7 : 4, dt); this.flying = !!wing || !!v?.K.still;
    const fx = this.world.fx; fx.shake = Math.max(0, fx.shake - dt * 2.6 * (0.3 + fx.shake)); const s = (fx.shake * fx.shake * 0.4 + (f.dead ? 0 : f.pressed) * 0.02) * this.shakeMul; this.up = Math.max(0, this.up - dt / 1.5); if (!f.def.melee || !this.jab) this.rim = spy ? spy.rim : lensOf(f.def, v); const last = f.dead && f.ragdoll && !v && !spy && !this.watch; this.off = damp(this.off, lerp(...this.rim, spy ? spy.zoom : this.zoom) * (last ? 0.62 : 1), last ? 2 : v ? 4 : 7, dt);      // dead: it comes closer and stays with you for a moment
    this.dist = this.off + 115 * (1 - smooth(1 - this.up)) ** 1.4; const far = wing || this.dist > 130 ? Math.ceil((this.dist * 1.2 + 90 + 1.6 * Math.max(0, this.focus.y)) / 40) * 40 : 260; if (c.far !== far) { c.far = far; c.updateProjectionMatrix(); }
    this.view = V(p.x, this.focus.y + 0.9, p.z); p.copy(this.view).addScaledVector(TO_CAM, this.dist); c.lookAt(p.x - TO_CAM.x, p.y - TO_CAM.y, p.z - TO_CAM.z); p.addScaledVector(RIGHT, rand(-s, s)).addScaledVector(UPWARD, rand(-s, s)); c.updateMatrixWorld();
  }
}
