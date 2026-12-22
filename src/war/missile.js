import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { V, clamp, clamp01, rand, pick } from '../math.js';
import { terrain } from '../ground.js';
import { HX, HZ, WATER } from './land.js';

// Guided weapons: missiles that leave a ship or a carrier, skim the waves or the roofs and dive onto what they were locked on, and the
// shells of the modern ship mortar, which steer themselves in on the last stretch. The rules are up here and run anywhere on the map,
// seen or not; `Trails` at the end draws them. What can stop one: the automatic guns of a big ship, a tank's smoke, a plane's flares.

const a = V(), b = V(), ground = (x, z) => Math.max(WATER, terrain.at(clamp(x, 2 - HX, HX - 2), clamp(z, 2 - HZ, HZ - 2)));
/** Can it be locked on? Not what is under water, on the ground waiting for a pilot, or a stealth bomber that is still far. */
export const locks = (o, team, from) => o.live && !o.K.chute && o.side === 1 - team && !o.hidden && (!o.K.air || o.shown) && !(o.K.stealth && from && Math.hypot(o.pos.x - from.x, o.pos.z - from.z) > 130);

/** Seconds a shell is in the air over `l` metres. */
export const flight = (l, D) => (D.heads ? clamp(4 + l / 110, 5.5, 15) : clamp(1.8 + l / (D.smart ? 125 : 70), 2.6, 11));

/** How far beside its target a missile will go, if it goes wrong at all: more often against what is small, fast, turning or far away. */
export function stray(T, from, range = 400) {
  const K = T.K, sp = Math.hypot(T.vel.x, T.vel.z), l = Math.hypot(T.pos.x - from.x, T.pos.z - from.z), p = (K.air ? 0.26 + 0.16 * clamp01(sp / 60) + 0.2 * clamp01(Math.abs(T.spin || 0) / 1.2) : K.boat ? 0.12 + 0.2 * clamp01(sp / 14) : 0.16 + 0.32 * clamp01(sp / 12)) + 0.16 * clamp01(l / range);
  if (Math.random() > p) return null; const r = (K.air ? 7 : K.wide + 5) + rand(0, 9), a = rand(0, 6.283); return K.boat ? V(Math.cos(T.yaw) * r, 0, -Math.sin(T.yaw) * r).multiplyScalar(Math.random() < 0.5 ? -1 : 1) : V(Math.cos(a) * r, K.air ? rand(-3, 5) : 0, Math.sin(a) * r);
}

export class Missiles {
  constructor(fleet) { this.fleet = fleet; this.list = []; }
  /** What somebody at `from` would lock on when pointing at `aim`: the enemy vehicle nearest that spot. */
  find(team, aim, from, D, pad = 26, mark = null) {
    if (mark && locks(mark, team, from) && Math.hypot(mark.pos.x - from.x, mark.pos.z - from.z) < D.range) return mark; let best = null, bd = pad;
    for (const o of this.fleet.list) { if (o.K.still || !locks(o, team, from) || Math.hypot(o.pos.x - from.x, o.pos.z - from.z) > D.range) continue; const d = o.K.air ? Math.hypot(o.pos.x - aim.x, o.pos.z - aim.z) * 0.8 : o.reach(aim); if (d < bd) { bd = d; best = o; } } return best;
  }
  /** One leaves its tube in direction `d`. Without a mark it flies to `at`, and while a person guides it, to wherever they point. */
  launch(v, s, from, d, D, mark, at, boost = 0.9, pilot = false) {
    const o = { kind: 'missile', p: from.clone(), d: d.clone().normalize(), v: 16, D, by: s, team: s.team, boat: v, mark, at: at.clone(), t: 0, boost, life: D.range / D.speed + 4, wire: !mark && s.human && !pilot }; if (pilot) o.pilot = { x: -Math.sin(v.yaw), z: -Math.cos(v.yaw), dive: false, mark: null }; this.list.push(o); v.fired = s.fired = this.fleet.match.now;
    if (mark) { mark.threat = this.fleet.match.now; this.fleet.on.warn?.(mark, o); } this.fleet.on.spear?.(v, s, o); return o;
  }
  /** A mortar shell, high up and down again. `mode`: 1 steers itself onto a vehicle, 2 flies plain, 3 bursts above the ground. */
  shell(v, s, from, at, D, mode, mark = null) {
    const l = Math.hypot(at.x - from.x, at.z - from.z), o = { kind: 'shell', p: from.clone(), from: from.clone(), to: V(at.x, ground(at.x, at.z), at.z), d: V(0, 1, 0), D, by: s, team: s.team, boat: v, mark, mode, t: 0, T: flight(l, D), H: D.heads ? 70 + l * 0.4 : 18 + l * 0.42 }; this.list.push(o); this.fleet.on.mortar?.(v, s, o); return o;
  }
  /** Everything hostile in the air within `r` of a point, for the automatic guns. */
  near(p, team, r) { let best = null, bd = r; for (const o of this.list) { if (o.team === team || o.dead || (o.core && o.t < o.T * 0.55) || (o.kind === 'shell' && o.t < o.T * 0.45)) continue; const l = o.p.distanceTo(p); if (l < bd) { bd = l; best = o; } } return best; }
  /** Shot down on its way. */
  kill(o) { if (o.dead) return; o.dead = o.shot = true; this.fleet.on.popped?.(o); }
  end(o, hit = null) {
    o.dead = true; const D = o.D; if (hit?.live && (hit.side ?? hit.home) !== o.team) { const n = hit.K.air ? D.air ?? D.dmg : D.dmg * (hit.K.tank ? hit.K.face[hit.facing(o.d)] : 1); hit.aim_?.(o.p); hit.hitFace = hit.K.air ? null : hit.facing(o.d); hit.hurt(n * rand(0.9, 1.1), o.by, { id: D.id }); } this.fleet.on.strike?.(o, hit);
  }
  update(dt) { for (const o of this.list) if (!o.dead) (o.kind === 'shell' ? this.fall(o, dt) : this.fly(o, dt)); let w = 0; for (const o of this.list) if (!o.dead) this.list[w++] = o; this.list.length = w; }
  clear() { this.list.length = 0; }

  fall(o, dt) {
    o.t += dt; const k = Math.min(1, o.t / o.T), M = o.mark; if (M && o.mode === 1 && k > 0.35) { if (!M.live || M.hidden || (M.flareT > this.fleet.match.now && Math.random() < dt * 2)) o.mark = null; else { const left = o.T - o.t, dx = M.pos.x + M.vel.x * left - o.to.x, dz = M.pos.z + M.vel.z * left - o.to.z, l = Math.hypot(dx, dz), go = Math.min(l, 30 * dt); if (l > 0.01) { o.to.x += (dx / l) * go; o.to.z += (dz / l) * go; } o.to.y = ground(o.to.x, o.to.z); } }
    let ex = o.to.x, ez = o.to.z; if (o.core) { const s = clamp01((k - 0.5) / 0.5); ex = o.core.x + (ex - o.core.x) * s; ez = o.core.z + (ez - o.core.z) * s; if (k >= 0.5 && o.lead && !o.open) { o.open = true; this.fleet.on.split?.(o); } }      // one missile until the top, then nine
    const x = o.from.x + (ex - o.from.x) * k, z = o.from.z + (ez - o.from.z) * k, y = o.from.y + (o.to.y - o.from.y) * k + 4 * o.H * k * (1 - k); a.set(x - o.p.x, y - o.p.y, z - o.p.z); if (a.lengthSq() > 1e-6) o.d.copy(a).normalize(); o.p.set(x, y, z);
    if (o.mode === 3 && k > 0.5 && y < o.to.y + 9) { o.p.y = o.to.y + 8; this.end(o); return; } if (k < 1) return; let hit = null; for (const m of this.fleet.list) if (m.live && !m.K.air && !m.hidden && m.reach(o.p) < 1.2) { hit = m; break; } this.end(o, hit);
  }
  /** Somebody flies this one (mortar.js): it goes where they point, low over the ground, until they send it down or it reaches what they point at. */
  steer(o, dt) {
    const p = o.p, I = o.pilot, M = I.mark?.live && p.distanceTo(I.mark.pos) < 130 ? I.mark : null; if (M) { M.threat = this.fleet.match.now; a.copy(M.pos).addScaledVector(M.vel, p.distanceTo(M.pos) / o.D.speed); if (!M.K.air) a.y += Math.min(2.5, M.K.tall * 0.4); a.sub(p).normalize(); } else if (I.dive) a.copy(o.at).sub(p).normalize();
    else { let g = WATER; for (const q of [0, 14, 30, 48]) g = Math.max(g, ground(p.x + I.x * q, p.z + I.z * q)); a.set(I.x, clamp((g + 12 - p.y) / 18, -0.8, 0.9), I.z).normalize(); }
    const ang = Math.acos(clamp(o.d.dot(a), -1, 1)); if (ang > 1e-4) { if (ang > 3) o.d.x += 0.05; o.d.lerp(a, Math.min(1, (o.D.agile * (M || I.dive ? 1.8 : 1) * dt) / ang)).normalize(); }
  }
  fly(o, dt) {
    o.t += dt; const D = o.D, M = o.mark, now = this.fleet.match.now, p = o.p; o.v += (D.speed - o.v) * Math.min(1, dt * 2.4); if (o.t > o.life) return this.end(o);
    if (o.pilot && o.t > o.boost) this.steer(o, dt);
    else if (o.t > o.boost) {
      if (M) { if (!locks(M, o.team)) o.mark = null; else { if (M.flareT > now && o.fooled !== M.flareT) { o.fooled = M.flareT; if (Math.random() < 0.7) { o.mark = null; o.at.set(M.pos.x + rand(-40, 40), 0, M.pos.z + rand(-40, 40)); } } if (o.mark) { M.threat = now; if (o.off === undefined) o.off = stray(M, p, D.range); o.at.copy(M.pos).addScaledVector(M.vel, Math.min(1.6, p.distanceTo(M.pos) / D.speed)); if (o.off) { o.at.add(o.off); if (p.distanceTo(o.at) < 5 || (p.distanceTo(M.pos) < 30 && a.copy(o.at).sub(p).dot(o.d) < 0)) { o.mark = null; o.lost = true; o.boost = 1e9; } } } } }
      else if (o.wire) { if (o.boat.live && o.by.ride === o.boat && o.by.alive) { const A = o.boat.aim; if (Number.isFinite(A.x + A.z)) o.at.copy(A); const near = this.find(o.team, o.at, p, D, 12); if (D.beam) { o.sees = near && near.K.air ? near : null; if (near) { o.at.copy(near.pos).addScaledVector(near.vel, Math.min(1, p.distanceTo(near.pos) / D.speed)); if (!near.K.air) o.at.y += Math.min(3, near.K.tall * 0.5); near.threat = now; } } else if (near && Math.hypot(near.pos.x - p.x, near.pos.z - p.z) < 160) { o.mark = near; this.fleet.on.warn?.(near, o); } } else o.wire = false; }
      const air = (o.mark || o.sees)?.K.air, dx = o.at.x - p.x, dz = o.at.z - p.z, l = Math.hypot(dx, dz) || 1; if (air) a.copy(o.at).sub(p).normalize();
      else { const to = o.mark ? o.mark.pos.y + Math.min(3, o.mark.K.tall * 0.5) : ground(o.at.x, o.at.z) + 0.3; if (l < 55) a.set(dx, to - p.y, dz).normalize(); else { let g = WATER; for (const q of [0, 14, 30, 48]) g = Math.max(g, ground(p.x + (dx / l) * q, p.z + (dz / l) * q)); const high = g > WATER + 0.4 ? g + 15 : WATER + 5; a.set(dx / l, clamp((high - p.y) / 16, -0.8, 0.9), dz / l).normalize(); } }
      const ang = Math.acos(clamp(o.d.dot(a), -1, 1)); if (ang > 1e-4) { if (ang > 3) o.d.x += 0.05; o.d.lerp(a, Math.min(1, (D.agile * (l < 55 ? 1.8 : 1) * dt) / ang)).normalize(); }
    }
    const go = o.v * dt, S = this.fleet.map.solids; if (o.t > o.boost + 0.2) { S.skip = o.boat; const h = S.ray(p.x, p.y, p.z, o.d.x, o.d.y, o.d.z, go); S.skip = null; if (h) { p.addScaledVector(o.d, h.distance ?? go); let hit = h.box?.vehicle?.live ? h.box.vehicle : null; if (!hit) for (const m of this.fleet.list) if (m.live && m !== o.boat && (m.K.air ? m.shown && m.pos.distanceTo(p) < 6 : m.reach(p) < 1.5)) { hit = m; break; } return this.end(o, hit); } }
    p.addScaledVector(o.d, go); if (o.t < o.boost && !o.lost) return;
    for (const m of this.fleet.list) { if (m === o.boat || !m.live || m.hidden || (m.side ?? m.home) === o.team) continue; if (m.K.air ? m.shown && m.pos.distanceTo(p) < 4.5 : m.reach(p) < 0.8 && p.y < m.pos.y + m.K.tall + 2.5) return this.end(o, m); }
    if (p.y < ground(p.x, p.z) + 0.1 || Math.abs(p.x) > HX + 30 || Math.abs(p.z) > HZ + 30) this.end(o);
  }
}

/** One automatic gun of a warship: it finds, turns and fires by itself. Missiles first, then mortar shells, then aircraft. It shoots in
 *  bursts and gets hot, so a salvo still has a chance. */
export class Guard {
  constructor(boat, K) { Object.assign(this, { boat, K, yaw: 0, pitch: 0, heat: 0, rest: 0, look: 0, tick: 0, foe: null, at: V(), d: V(0, 0, -1), hot: -9 }); }
  update(dt) {
    const v = this.boat, F = v.fleet, M = F.match, T = v.side, R = this.K.range || 210; this.rest -= dt; this.heat = Math.max(0, this.heat - dt * 0.5); if (T === null || !v.live) { this.foe = null; return; } this.at.set(...this.K.at).applyMatrix4(v.hull);
    if ((this.look -= dt) < 0) { this.look = 0.15; let f = F.missiles.near(this.at, T, R); if (!f) { let bd = R * 1.1; for (const o of F.list) if (o.K.air && !o.K.chute && o.shown && o.side === 1 - T) { const l = o.pos.distanceTo(this.at); if (l < bd) { bd = l; f = o; } } } if (f !== this.foe) this.since = M.now; this.foe = f; }
    const f = this.foe, dead = f && (f.kind ? f.dead : !f.shown); if (!f || dead) { this.foe = null; this.pitch += (0.1 - this.pitch) * Math.min(1, dt * 2); return; } const q = f.kind ? f.p : f.pos; a.copy(q).sub(this.at); const l = a.length(); a.divideScalar(l || 1); this.d.copy(a); b.copy(a).applyQuaternion(this.qi(v));
    const want = Math.atan2(-b.x, -b.z); let off = want - this.yaw; off = Math.atan2(Math.sin(off), Math.cos(off)); this.yaw += clamp(off, -5 * dt, 5 * dt); this.pitch += clamp(Math.asin(clamp(b.y, -1, 1)) - this.pitch, -4 * dt, 4 * dt);
    if (Math.abs(off) > 0.1 || this.rest > 0 || l > R) return; this.hot = M.now; if ((this.heat += dt * 1.5) > 2.4) { this.heat = 0.6; this.rest = rand(1.3, 2.2); return; } F.on.ciws?.(v, this, l, dt);
    if ((this.tick -= dt) > 0) return; this.tick = 0.1; const k = 1 - 0.55 * (l / R); if (f.kind) { if (Math.random() < (f.kind === 'shell' ? 0.028 : f.pilot ? 0.018 : 0.045) * k) F.missiles.kill(f); } else if (Math.random() < 0.5 * k) f.hurt(rand(5, 11), v.driver || v.people[0] || null, { id: 'ciws' });
  }
  qi(v) { return (this.q ||= new THREE.Quaternion()).copy(v.q).invert(); }
}

// --- how it looks ---------------------------------------------------------------------------------------------------------------------
const SMOKE = () => 5 + ((Math.random() * 3) | 0), MAX = 48, o4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), Z = V(0, 0, 1), one = V(1, 1, 1);
export class Trails {
  constructor(scene, fleet, fx) {
    Object.assign(this, { fleet, fx }); const tint = (g, c) => { const n = g.attributes.position.count, C = new Float32Array(n * 3); for (let i = 0; i < n; i++) C.set(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); return g; }, fin = (r) => new THREE.BoxGeometry(1.25, 0.05, 0.5).rotateZ(r).translate(0, 0, -1.35);
    const G = mergeGeometries([tint(new THREE.CylinderGeometry(0.24, 0.24, 3, 10).rotateX(Math.PI / 2), [0.62, 0.63, 0.62]), tint(new THREE.ConeGeometry(0.24, 0.75, 10).rotateX(Math.PI / 2).translate(0, 0, 1.87), [0.3, 0.05, 0.03]), tint(fin(Math.PI / 4), [0.2, 0.2, 0.2]), tint(fin(-Math.PI / 4), [0.2, 0.2, 0.2])]);
    this.m = new THREE.InstancedMesh(G, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.2 }), MAX); this.m.castShadow = true; this.m.frustumCulled = false; this.m.count = 0; scene.add(this.m);
    new GLTFLoader().load('models/missile.glb', (g) => { const k = []; g.scene.traverse((o) => { if (o.isMesh) k.push(o); }); if (!k[0]) return; const old = this.m.geometry, mat = k[0].material; mat.metalness = Math.min(mat.metalness ?? 0, 0.35); this.m.geometry = k[0].geometry; this.m.material = mat; old.dispose(); }, undefined, () => {});      // a real missile model; the coded one stays if it cannot load
  }
  update(dt, at, view) {
    const P = this.fx.P; let n = 0; for (const o of this.fleet.missiles.list) {
      const whole = o.core && o.t < o.T * 0.5; if (whole && !o.lead) continue;
      if (n < MAX) { one.setScalar(whole ? 3.4 : o.core ? 1.3 : o.kind === 'shell' ? 0.62 : o.D.id === 'lance' || o.D.beam ? 0.6 : o.pilot ? 1.7 : 1.15); this.m.setMatrixAt(n++, o4.compose(o.p, q4.setFromUnitVectors(Z, o.d), one)); } if (Math.hypot(o.p.x - at.x, o.p.z - at.z) > view + 90) { o.last = null; continue; }
      const last = (o.last ||= o.p.clone()), l = last.distanceTo(o.p); if (o.core) { const K = whole ? 3 : 1, N = Math.min(whole ? 10 : 5, Math.ceil(l / (whole ? 1.6 : 2.2))); P.add({ p: o.p.clone().addScaledVector(o.d, whole ? -6 : -2), life: 0.05, size: [2.6 * K, 1.4 * K], col: whole ? [8, 4.4, 1.6] : [9, 3.2, 0.8], spr: 18, add: 1 }); for (let i = 0; i < N; i++) { const w = whole ? rand(0.6, 0.85) : rand(0.16, 0.3); P.add({ p: last.clone().lerp(o.p, i / N).addScaledVector(o.d, whole ? -6 : -2), v: V(rand(-0.6, 0.6), rand(-0.3, 0.6), rand(-0.6, 0.6)), life: rand(1.5, whole ? 5 : 2.6), size: [0.7 * K, rand(1.8, 2.6) * K], col: [w, w * 0.97, w * 0.93], alpha: 0.42, spr: SMOKE(), drag: 1, spin: rand(-0.5, 0.5), fadeIn: 0.03 }); } last.copy(o.p); continue; }
      if (o.kind === 'shell') { if (l > 2.5) { P.add({ p: o.p.clone(), v: V(rand(-0.3, 0.3), rand(-0.2, 0.4), rand(-0.3, 0.3)), life: rand(0.6, 1.2), size: [0.3, 0.9], col: [0.8, 0.79, 0.76], alpha: 0.28, spr: SMOKE(), drag: 1 }); last.copy(o.p); } continue; }
      const k = o.D.id === 'lance' || o.D.beam ? 0.6 : 1; P.add({ p: o.p.clone().addScaledVector(o.d, -2.4 * k), life: 0.05, size: [1.5 * k, 0.8 * k], col: [7, 3.6, 1.2], spr: 18, add: 1 }); const c = Math.min(8, Math.floor(l / 0.9)); for (let i = 0; i < c; i++) { const w = rand(0.6, 0.85); P.add({ p: last.clone().lerp(o.p, i / c).addScaledVector(o.d, -2 * k), v: V(rand(-0.4, 0.4), rand(0, 0.6), rand(-0.4, 0.4)).addScaledVector(o.d, -3), life: rand(1.4, 3.4), size: [0.5 * k, rand(1.6, 2.8) * k], col: [w, w * 0.985, w * 0.96], alpha: 0.36, spr: SMOKE(), drag: 1.1, spin: rand(-0.6, 0.6), fadeIn: 0.03 }); } if (c) last.copy(o.p);
    } this.m.count = n; this.m.instanceMatrix.needsUpdate = true; this.m.visible = n > 0;
  }
}

/** What it looks and sounds like, for the events of ride.js. */
export function guided(G, { mine, as, quake, ours }) {
  const { world, fx, audio } = G, P = fx.P, close = (p, r = 300) => world.eyes?.some((e) => Math.hypot(e.x - p.x, e.z - p.z) < r);
  return {
    spear: (v, s, o) => { if (v.driver === s) ours(v, (p) => o.pilot ? p.hud.note('You fly the missile', p.hud.input?.pad ? 'It goes where you point. Space: dive onto the pointer. Two-finger tap: let go of it' : 'It goes where you point. Click: dive onto the pointer. Right button: let go of it', 3.5) : p.hud.note(o.mark ? `Locked on ${o.mark.K.name}` : 'Missile away', o.mark ? 'The missile follows it' : o.D.beam ? 'It follows your pointer until it hits' : 'It flies to where you point', 1.8)); if (!close(o.p)) return; audio.play('missile_launch', { at: mine(v) ? null : o.p }); fx.muzzle?.(o.p, o.d, { heavy: true, flash: 2.2 }, v.vel); quake(o.p, 0.35); for (let i = 0; i < 30; i++) { const w = rand(0.55, 0.8), an = rand(0, 6.28), q = rand(1.5, 8); P.add({ p: o.p.clone().add(V(rand(-0.5, 0.5), rand(-0.5, 0.8), rand(-0.5, 0.5))), v: V(Math.cos(an) * q, rand(0, 3), Math.sin(an) * q).addScaledVector(o.d, -rand(0, 4)), life: rand(1.6, 3.8), size: [1, rand(3, 5.5)], col: [w, w * 0.98, w * 0.95], alpha: 0.5, spr: SMOKE(), drag: 2, spin: rand(-0.5, 0.5), fadeIn: 0.04 }); } },
    warn: (T, o) => ours(T, (p) => { p.hud.note('Missile coming', T.K.air ? `Press ${T.K.bomb || T.K.load?.bomb ? 'V' : 'G'} for flares` : T.K.tank ? 'Press V for flares or G for smoke' : T.guards ? 'Your automatic guns fire at it' : 'Turn away', 2.4); p.audio.play('missle_locked_on'); }),
    split: (o) => { audio.play('flak_burst', { at: o.p, near: 0.3 }); P.add({ p: o.p.clone(), life: 0.3, size: [16, 30], col: [7, 4.4, 1.6], spr: 18, add: 1 }); for (let i = 0; i < 40; i++) P.add({ p: o.p.clone(), v: V(rand(-16, 16), rand(-8, 12), rand(-16, 16)), life: rand(1.5, 3.6), size: [1.6, rand(5, 9)], col: [0.7, 0.68, 0.64], alpha: 0.45, spr: SMOKE(), drag: 1.5 }); },
    mortar: (v, s, o) => {
      if (o.core) {      // the Leviathan leaves: one launch for all nine, and everybody near the spot hears it coming
        if (!o.lead) return; for (const T of world.fleet?.list || v.fleet.list) if (T.live && T.side === 1 - v.side && T.reach(o.core) < 80) ours(T, (p) => { p.hud.note('Leviathan coming', 'Nine warheads are falling here. Get away!', 4); p.audio.play('missle_locked_on'); }); if (!close(o.p, 420)) return; audio.play('leviathan', { at: mine(v) ? null : o.p }); fx.muzzle(o.p, V(0, 1, 0), { heavy: true, flash: 6 }, v.vel); quake(o.p, 1.4); world.spout?.(o.p);
        for (let i = 0; i < 70; i++) { const an = rand(0, 6.28), q = rand(3, 20), w = rand(0.6, 0.9); P.add({ p: o.p.clone().add(V(rand(-1, 1), rand(0, 2), rand(-1, 1))), v: V(Math.cos(an) * q, rand(0, 7), Math.sin(an) * q), life: rand(2.5, 6), size: [2, rand(6, 11)], col: [w, w * 0.98, w * 0.96], alpha: 0.5, spr: SMOKE(), drag: 1.8, spin: rand(-0.4, 0.4), fadeIn: 0.05 }); } return;
      }
      if (!close(o.p)) return; audio.shot(o.D.id, mine(v) ? null : o.p); fx.muzzle(o.p, V(0, 1, 0), o.D, v.vel); quake(o.p, mine(v) ? 0.7 : 0.3); for (let i = 0; i < 12; i++) P.add({ p: o.p.clone(), v: V(rand(-2, 2), rand(3, 11), rand(-2, 2)), life: rand(1.2, 2.6), size: [0.8, rand(2.4, 4)], col: [0.5, 0.49, 0.47], alpha: 0.4, spr: SMOKE(), drag: 1.8, spin: rand(-0.4, 0.4) }); },
    ciws: (v, C, l, dt) => { if (!close(C.at, 330)) return; C.shots = (C.shots || 0) + dt * 46; const d = C.d; while (C.shots > 1) { C.shots--; const e = d.clone().add(V(rand(-0.014, 0.014), rand(-0.012, 0.012), rand(-0.014, 0.014))); P.add({ p: C.at.clone().addScaledVector(e, 2.4 + rand(0, 4)), v: e.multiplyScalar(330), life: Math.min(1, (l * 1.15) / 330), size: [0.16, 0.12], col: [7, 4.2, 1.3], spr: 18, add: 1, streak: 0.03 }); } P.add({ p: C.at.clone().addScaledVector(d, 2.3), life: 0.04, size: [1.1, 0.5], col: [6, 3.4, 1.1], spr: 18, add: 1 }); },
    popped: (o) => { if (!close(o.p)) return; audio.play('flak_burst', { at: o.p, near: 0.4 }); P.add({ p: o.p.clone(), life: 0.16, size: [5, 8], col: [5, 3, 1.1], spr: 18, add: 1 }); for (let i = 0; i < 22; i++) P.add({ p: o.p.clone(), v: V(rand(-9, 9), rand(-5, 9), rand(-9, 9)).addScaledVector(o.d, 14), life: rand(0.5, 1.4), size: [rand(0.5, 1.4), 2.6], col: pick([[2.2, 0.9, 0.2], [0.1, 0.1, 0.1], [0.2, 0.19, 0.18]]), alpha: 0.6, spr: SMOKE(), drag: 1.6 }); },
    strike: (o, hit) => {
      const D = o.D, p = o.p.clone(), y = ground(p.x, p.z), air = o.mode === 3 || hit?.K.air, wet = y <= WATER + 0.05 && !hit; if (!air) p.y = Math.max(p.y, y + 0.2); const [r, n] = air && o.mode === 3 ? [17, 190] : D.blast; world.direct = hit; world.explode(p, { r, dmg: n, by: as(o.by), id: D.id, steel: hit ? 1 : D.steel }); world.direct = null;
      if (!hit && o.off && o.by?.human) G.of(o.by)?.hud.note('Missile missed', '', 1.6); if (hit && o.by?.human && (hit.side ?? hit.home) !== o.team) { const q = G.of(o.by); q?.hud.note(`${o.core ? 'Leviathan' : o.kind === 'shell' ? 'Mortar' : 'Missile'} hit: ${hit.K.name}`, '', 2); q?.hud.hit?.('head', !hit.live); } if (!close(p)) return; quake(p, o.pilot ? 2.2 : o.kind === 'shell' ? 1.5 : 1.1); if (o.pilot) { audio.play('explosion_low', { at: p, vol: 1.3 }); if (wet) world.spout(p); else if (!air && !hit?.K.boat) world.plume(p); }
      if (o.mode === 3) { for (let i = 0; i < 46; i++) { const an = rand(0, 6.28), q = rand(8, 26); P.add({ p: p.clone(), v: V(Math.cos(an) * q, -rand(8, 20), Math.sin(an) * q), life: rand(0.35, 0.8), size: [0.3, 0.12], col: [7, 3.4, 0.9], spr: 18, add: 1, streak: 0.05 }); } for (let i = 0; i < 14; i++) P.add({ p: p.clone(), v: V(rand(-5, 5), rand(-2, 4), rand(-5, 5)), life: rand(2, 4), size: [2, rand(5, 8)], col: [0.1, 0.095, 0.09], alpha: 0.6, spr: SMOKE(), drag: 1.4 }); }
      else if (wet) { world.column(V(p.x, WATER, p.z), r); if (o.kind === 'shell') world.spout(p); } else if (o.kind === 'shell' && !hit?.K.boat) world.plume(p); if (o.kind === 'shell') world.lobbed?.(p, o);
    },
  };
}
