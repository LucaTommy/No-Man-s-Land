import * as THREE from 'three';
import { World, blastAt } from '../combat.js';
import { Rubble } from '../walls.js';
import { terrain } from '../ground.js';
import { V, clamp, clamp01, rand, pick } from '../math.js';
import { HX, HZ, WATER } from './land.js';
import { MAP } from './maps/index.js';
import { THROWABLES } from '../combat.js';
import { ARMIES } from './guns.js';
import { H } from './field.js';
import { stray } from './missile.js';

const DROP = 9.8, ZONE = { head: 2.1, body: 1, legs: 0.7 }, a = V(), u = V(); const N0 = V();

/** The rules of the fight on the big map: bullets that take time to arrive, things that can be blown away, kit lying on the ground. */
export class WarWorld extends World {
  /** Bare earth or grass underfoot, not a road. */
  soft(p) { const i = (Math.floor(p.z + HZ) * HX * 2 + Math.floor(p.x + HX)) * 4, S = this.map.splat; return !(S[i] > 90 || S[i + 1] > 60); }
  /** Deep snow slows you down; a path that was trodden or driven does not. */
  drag(p) { return this.map.snow ? this.map.snow.drag(p.x, p.z) : 1; }
  constructor(scene, map, fx, audio, items, makeProps) {
    const rubble = new Rubble(scene, map.src.Brick || map.src.Crate_Box);
    const walls = { list: [], rubble, shot() {}, breach() {}, update: (dt) => rubble.update(dt), reset: () => { rubble.clear(); return false; }, blast: (p, r, k) => { map.props.blast(p.x, p.z, r * 2.6, k * 1.9, (P, K) => this.shatter(P, K, p)); return true; } };
    const nav = { cover: [], bake() {}, walkable: (x, z) => map.field.walkable(x, z), findCover: (o) => { if (!o) return; const x = (o.x0 + o.x1) / 2, z = (o.z0 + o.z1) / 2; if (map.field.walkable(x, z) && terrain.at(x, z) < terrain.base(x, z) - 0.3) this.extra.push(map.field.nook({ x, z, nx: 0, nz: 0, low: true, any: true })); } };
    super(scene, { solids: map.solids, nav, walls, barrels: [], mow: (c) => map.mow(c), lamps: map.lamps, shadow: 74 }, fx, audio, items, makeProps);
    this.map = map; this.bullets = []; this.bombs = []; this.eyes = [V()]; this.kit = []; this.extra = []; this.flares = []; this.soldiers = [];
    this.flareLight = new THREE.PointLight('#ff9a6a', 0, 70, 1.3); scene.add(this.flareLight);
  }

  foes(f) { return this.fighters.filter((o) => !o.dead && o.team !== f.team); }
  /** The level of the sea: anybody on foot who is deeper than a metre or so swims. */
  get sea() { return WATER; }
  contain(f) {
    const p = f.pos; this.solids.collide(p, 0.34); p.x = clamp(p.x, 7 - HX, HX - 7); p.z = clamp(p.z, 7 - HZ, HZ - 7);
    if (!f.swims && this.map.deep?.(p.x, p.z) && (p.y < 1 || MAP.lake)) { if (f.dry) { p.x = f.dry.x; p.z = f.dry.z; } } else if (f.dry) { f.dry.x = p.x; f.dry.z = p.z; } else f.dry = { x: p.x, z: p.z };      // out of your depth: no further
    // Rock too steep to climb: no way up, and whoever steps over the edge slides down to the next ledge.
    if (MAP.carrier && f.brain && !f.dead) { const L = this.map.land, w = f.dry, was = (f.foot ||= { x: p.x, z: p.z }); if (Math.hypot(was.x - p.x, was.z - p.z) < 3 && L.at(p.x, p.z) < L.at(was.x, was.z) - 1.6) { p.x = w.x = was.x; p.z = w.z = was.z; } }      // bots do not walk off the deck
    if (this.map.cliff && !f.dead) { const L = this.map.land, w = f.dry, was = (f.foot ||= { x: p.x, z: p.z }); if (Math.hypot(was.x - p.x, was.z - p.z) < 3 && this.map.cliff(p.x, p.z)) { if (L.at(p.x, p.z) > L.at(was.x, was.z) + 0.004) { p.x = was.x; p.z = was.z; } L.normal(p.x, p.z, N0); const l = Math.hypot(N0.x, N0.z) || 1; p.x += (N0.x / l) * 0.075; p.z += (N0.z / l) * 0.075; w.x = p.x; w.z = p.z; } was.x = p.x; was.z = p.z; }
    for (const o of this.fighters) { if (o === f || o.dead) continue; const dx = p.x - o.pos.x, dz = p.z - o.pos.z; if (dx > 0.62 || dx < -0.62 || dz > 0.62 || dz < -0.62) continue; const d = Math.hypot(dx, dz); if (d < 0.62 && d > 1e-4) { const k = (0.62 - d) * 0.5; p.x += (dx / d) * k; p.z += (dz / d) * k; } }
  }
  /** Bridges hold. */
  firm(p) { return this.map.bridges.some((b) => Math.hypot(b.x - p.x, b.z - p.z) < b.l + 5) ? 0 : 1; }

  /** As in the Depot, and soldiers without a body can be hit as well. */
  shoot(o, d, far, by) {
    const hit = super.shoot(o, d, far, by); if (hit.box?.vehicle) { hit.kind = 'motor'; hit.motor = hit.box.vehicle; } for (const m of this.planes || []) { if (!m.shown || m === this.solids.skip || (by && m.side === by.team) || m.rolling) continue; const cx = m.pos.x - o.x, cy = m.pos.y - o.y, cz = m.pos.z - o.z, k = cx * d.x + cy * d.y + cz * d.z; if (k < -9 || k > hit.distance + 9 || cx * cx + cy * cy + cz * cz - k * k > 90) continue; for (const b of m.boxes) if (this.solids.pierce(b, o.x, o.y, o.z, d.x, d.y, d.z, hit.distance, by?.person ? 0.55 : 0.2)) { hit.kind = 'motor'; hit.motor = m; hit.box = b; hit.fighter = null; hit.distance = H.t; hit.point = o.clone().addScaledVector(d, H.t); hit.normal = d.clone().negate(); } } let t = hit.distance, who = null;
    for (const s of this.soldiers) {
      if ((s.f && !s.ride) || s.state !== 'alive' || (by && s.team === by.team) || s.hidden) continue; const tall = s.ride?.K.seats[s.seat].sit ? 1.1 : 1.8, cx = s.pos.x - o.x, cz = s.pos.z - o.z, k = cx * d.x + cz * d.z; if (k < -0.5 || k > t + 0.5 || Math.abs(cx * d.z - cz * d.x) > 0.34) continue; const y = o.y + (d.y * k) / Math.max(0.2, d.x * d.x + d.z * d.z) - s.pos.y; if (y < 0 || y > tall) continue; t = Math.max(0, k); who = s; hit.zone = y > tall - 0.22 ? 'head' : y > tall - 1 ? 'body' : 'legs';
    }
    if (who) { hit.kind = 'soldier'; hit.soldier = who; hit.fighter = hit.motor = null; hit.distance = t; hit.point = o.clone().addScaledVector(d, t); hit.normal = d.clone().negate(); } return hit;
  }

  // --- bullets -----------------------------------------------------------------------------------------------------------
  /** A round leaves the barrel. It falls on the way, so it starts out a little high: it lands where the gun was pointed. */
  fly(by, muzzle, from, d, D, at = by.aimPoint || by.want, skip = null) {
    const v = D.speed || 200, l = at ? Math.min(D.reach || 160, at.distanceTo(from)) : 30; d = d.clone(); if (!D.lob) d.y += (0.5 * DROP * (D.rocket ? 0.6 : 1) * l) / (v * v); d.normalize();      // a mortar's arc is already worked out
    this.bullets.push({ p: from.clone(), v: d.multiplyScalar(v), by, D, t: 0, far: 0, from: muzzle.clone(), seek: D.seek && !skip && by.lock?.live ? by.lock : null, col: ARMIES[by.team].tracer, skip, w: D.blast ? (D.rocket ? 1.4 : 3.2) : D.scope ? 1.7 : D.cls === 'Pistol' ? 0.9 : 1.15 });
  }
  fly1(b, dt) {
    if (b.seek) { this.home(b, dt); const T = b.hit_; if (T) return this.arrive(b, u.copy(b.v).normalize().clone(), { motor: T, point: T.pos.clone(), normal: u.clone().negate() }); }
    const l = b.v.length() * dt; u.copy(b.v).normalize(); this.solids.skip = b.skip; const hit = this.shoot(b.p, u, l, b.by); this.solids.skip = null; const go = hit.distance, d = u.clone(), tail = Math.min(b.far + go, 1.6 + b.D.speed * 0.005), head = b.p.clone().addScaledVector(d, go);
    // What you see: a burning core with a faint line behind it that hangs in the air for a moment.
    const P = this.fx.P, c = b.col, p = head.clone().addScaledVector(d, -tail), s = b.far < 0.01 ? b.from.clone() : b.p.clone(), l1 = b.far < 0.01 ? b.from.distanceTo(head) : go;
    P.add({ p, once: true, life: 1, size: [0.075 * b.w, 0.075 * b.w], col: [c[0] * 0.8 + 1.2, c[1] * 0.8 + 1.2, c[2] * 0.8 + 1], alpha: 1, add: 2, axis: d, len: tail }); P.add({ p: p.clone(), once: true, life: 1, size: [0.24 * b.w, 0.24 * b.w], col: c, alpha: 0.07, add: 2, axis: d, len: tail });
    if (l1 > 0.05 && !b.D.arc && !b.D.lob) P.add({ p: s, life: 0.32, size: [0.06 * b.w, 0.13 * b.w], col: c, alpha: 0.07, add: 3, axis: d, len: l1 });
    for (const f of this.fighters) {                              // rounds snapping past make people duck
      if (f.dead || f.team === b.by.team || hit.fighter === f) continue; const cx = f.chest.x - b.p.x, cz = f.chest.z - b.p.z, k = cx * d.x + cz * d.z; if (k < 0 || k > go + 0.8 || b.far + k < 1 || Math.abs(cx * d.z - cz * d.x) > 1.3 || Math.abs(b.p.y + d.y * k - f.chest.y) > 1.6) continue;
      f.suppress = Math.min(1.5, f.suppress + (b.D.heavy ? 0.22 : 0.15)); f.onNear?.(b.by); this.hooks.near?.(f, b.by); if (f.isPlayer) this.audio.play('bullet_whiz', { at: a.copy(b.p).addScaledVector(d, k), near: 0.5 });
    }
    if (b.D.near && !hit.motor) { const h = this.graze(b, d, go); if (h) return this.arrive(b, d, h); }
    if (b.D.blast) this.trail(b, head, d, go); if (b.D.puff && this.fuse(b, head, d, go, hit)) return false;
    b.far += go; b.p.copy(head); b.v.y -= DROP * dt * (b.seek ? 0 : b.D.rocket ? 0.6 : 1); b.t += dt;
    if (hit.kind === 'none') return b.t < (b.D.life || (b.D.seek ? 6 : b.D.rocket ? 3 : 1.4)) && Math.abs(b.p.x) < HX + 20 && Math.abs(b.p.z) < HZ + 20;
    if (b.D.blast) return this.arrive(b, d, hit); const drop = this.fade(b.D, b.far); hit.distance = b.far; if (hit.motor) { this.clang(b, d, hit, drop); return false; }
    if (hit.kind === 'soldier') { const n = b.D.dmg * drop * ZONE[hit.zone]; this.fx.hitBody(hit.point, d, 1); this.hooks.struck?.(hit.soldier, n, b.by, { id: b.D.id, zone: hit.zone }); if (b.by.person) this.told(b.by, hit.point, n, hit.zone, hit.soldier.dead, false); } else { if (hit.fighter && b.by.stats) b.by.stats.hits++; if (hit.box?.tag === 'house') this.map.towers?.peck(hit.box, hit.point, b.D, b.by); this.land(b.by, d, hit, b.D, drop); }
    if (hit.kind === 'ground' && b.p.y < -0.5) this.splash(b.p); return false;
  }
  /** A missile turns after the plane it is locked on, as hard as it can. Flares fool it most of the time. */
  home(b, dt) {
    const T = b.seek, D = b.D, air = T.K.air; if (air ? !T.shown : !T.live) { b.seek = null; return; } if (T.flareT > T.M.now && b.seen !== T.flareT) { b.seen = T.flareT; if (Math.random() < 0.8) { b.seek = null; return; } }       // flares, or a tank's smoke
    const sp = b.v.length(), up = air ? 0 : 1.2; if (!air && !b.warned && b.p.distanceTo(T.pos) < 90) { b.warned = true; if (!T.driver?.human && Math.random() < 0.55) T.toss?.() || T.veil(); }
    if (b.off === undefined) b.off = stray(T, b.p, 330); a.copy(T.pos).addScaledVector(T.vel, Math.min(1.5, b.p.distanceTo(T.pos) / sp) * 0.7).sub(b.p); a.y += up; if (b.off) { a.add(b.off); if (a.length() < 5 || (b.p.distanceTo(T.pos) < 26 && a.dot(b.v) < 0)) { b.seek = null; return; } } const l = a.length(); if (!b.off && l < (air ? 4.5 : 3)) { b.hit_ = T; return; }
    a.divideScalar(l); u.copy(b.v).divideScalar(sp); const ang = Math.acos(clamp(u.dot(a), -1, 1)); if (ang > 1e-4) u.lerp(a, Math.min(1, (D.agile * dt) / ang)).normalize(); b.v.copy(u).multiplyScalar(sp);
  }
  /** Whose vehicle: the army sitting in it, or the one it was built for. */
  foe(m, by) { return (m.side ?? m.home) !== by.team; }
  /** A hit, for whoever fired. */
  told(by, p, n, zone, dead) { this.hooks.hit?.(p, n, zone, dead, false, by); }
  who(by) { return by.s || (by.match ? by : null); }
  /** What a shell or a rocket leaves in the air. */
  trail(b, p, d, go) {
    const P = this.fx.P, n = b.D.rocket ? 4 : 2; for (let i = 0; i < n; i++) { const q = p.clone().addScaledVector(d, -go * (i / n)); P.add({ p: q, v: V(rand(-0.3, 0.3), rand(0, 0.5), rand(-0.3, 0.3)), life: b.D.rocket ? rand(0.7, 1.6) : rand(0.25, 0.6), size: [0.12, b.D.rocket ? rand(0.5, 0.9) : 0.4], col: [0.7, 0.68, 0.65], alpha: b.D.rocket ? 0.3 : 0.12, spr: 5 + ((Math.random() * 3) | 0), drag: 1.5, spin: rand(-1, 1) }); } if (b.D.rocket) P.add({ p: p.clone(), life: 0.05, size: [0.5, 0.3], col: [6, 3, 1], spr: 18, add: 1 });
  }
  /** A shell arrives. Steel at a flat angle throws it off again. */
  arrive(b, d, hit) {
    const D = b.D, by = this.who(b.by), m = hit.motor, p = hit.point.clone().addScaledVector(d, -0.25), wet = p.y < WATER + 0.2 && !m; if (wet) { if (d.y < -0.05) p.addScaledVector(d, (WATER - p.y) / d.y); p.y = WATER; } if (m?.live && m.K.tank && !D.rocket && !b.bounced && hit.normal.dot(d) > -0.4) { b.bounced = true; b.v.addScaledVector(hit.normal, -2 * b.v.dot(hit.normal)).multiplyScalar(0.55); b.v.y = Math.abs(b.v.y) + 14; b.p.copy(p); this.fx.sparks(p, hit.normal, 40); this.audio.play('ricochet', { at: p, near: 0.4 }); if (by && this.foe(m, b.by)) m.hurt(D.dmg * 0.2, by, { id: D.id }); return true; }
    let n = 0; if (m && this.foe(m, b.by)) { m.aim_?.(hit.point); n = m.struck(d, D, by); this.fx.sparks(p, hit.normal, 30); this.audio.play('armour_hit', { at: p, near: 0.3 }); if (b.by.person) this.told(b.by, hit.point, n, m.facing(d) === 2 ? 'back' : 'motor', !m.live); }
    this.direct = m; this.explode(p, { r: D.blast[0], dmg: D.blast[1], by: b.by, id: D.id, steel: D.steel }); this.direct = null; if (wet) this.column(p, D.blast[0]); if (D.lob) { if (D.small) { if (wet) this.column(p, 8); else this.fount(p); } else if (wet) this.spout(p); else this.plume(p); this.lobbed?.(p, b); } else if (D.mighty && !m?.K.air) { if (wet) this.spout(p); else this.plume(p); } if (D.id === 'mortar600' && !wet) for (let i = 0; i < 7; i++) this.fx.after(0.12 + i * 0.09, () => { const k = rand(6.28), l = rand(7, 17); this.fx.explode(V(p.x + Math.cos(k) * l, p.y, p.z + Math.sin(k) * l), 1.6); }); return false;
  }
  /** A bullet against steel or sheet metal. */
  clang(b, d, hit, drop) { const m = hit.motor; this.fx.hitWall(hit.point, hit.normal, d, 0.7, true); this.audio.play(m.K.tank ? 'ricochet_small' : 'impact_metal', { at: hit.point, vol: 0.7 }); if (!this.foe(m, b.by)) return; m.aim_?.(hit.point); const n = m.struck(d, { ...b.D, dmg: b.D.dmg * drop }, this.who(b.by)); if (b.by.person && n) this.told(b.by, hit.point, n, 'motor', !m.live); }
  /** Shells of an anti-aircraft gun burst when they come close enough: a black cloud that hangs in the sky. */
  fuse(b, head, d, go, hit) {
    let near = hit.motor?.K.air ? hit.motor : null, k = near ? go : 0; if (!near) for (const m of this.planes || []) { if (!m.shown || m.side === b.by.team || m.rolling) continue; a.copy(m.pos).sub(b.p); const s = clamp(a.dot(d), 0, go), q = a.addScaledVector(d, -s).length(); if (q < 4.2 && s < go) { near = m; k = s; break; } } const old = b.t > (b.D.fuse || 0.62) && hit.kind === 'none' && b.p.y > terrain.base(clamp(b.p.x, 2 - HX, HX - 2), clamp(b.p.z, 2 - HZ, HZ - 2)) + 12; if (!near && !old) return false;
    const p = b.p.clone().addScaledVector(d, near ? k : go); if (near) { near.struck(d, near === hit.motor ? b.D : { ...b.D, air: b.D.air * 0.55 }, this.who(b.by)); if (b.by.person) this.told(b.by, p, b.D.air, 'motor', !near.live); } this.cloud(p); return true;
  }
  cloud(p) { const P = this.fx.P; P.add({ p: p.clone(), life: 0.09, size: [1.6, 2.4], col: [6, 3.2, 1.1], spr: 18, add: 1 }); for (let i = 0; i < 5; i++) P.add({ p: p.clone(), v: V(rand(-1.6, 1.6), rand(-1.2, 1.6), rand(-1.6, 1.6)), life: rand(1.6, 3.4), size: [0.5, rand(1.5, 2.6)], col: [0.07, 0.065, 0.06], alpha: 0.5, spr: 5 + ((Math.random() * 3) | 0), drag: 2.4, spin: rand(-0.5, 0.5) }); this.audio.play('flak_burst', { at: p, near: 0.35 }); }

  // --- bombs ---------------------------------------------------------------------------------------------------------------
  /** Let go of one: it keeps the speed of the plane and falls. */
  drop(by, p, vel, D, aim = null) { const o = { p: p.clone(), v: vel.clone(), D, by, t: 0 }; if (D.steer && aim) this.guide(o, aim); this.bombs.push(o); return o; }
  /** A bomb with fins picks its spot when it is let go: the pointer, or the enemy vehicle next to it, as far as the fins can carry it. */
  guide(o, aim) {
    const D = o.D, L = this.lands(o, u), T = this.who(o.by); let m = null, bd = 16; for (const q of this.motors || []) { if (!q.live || q.K.air || !T || !this.foe(q, T)) continue; const d = q.reach(aim); if (d < bd && Math.hypot(q.pos.x - L.x, q.pos.z - L.z) < D.steer + q.K.long) { bd = d; m = q; } }
    const at = m ? m.pos : aim, dx = at.x - L.x, dz = at.z - L.z, l = Math.hypot(dx, dz), k = m ? 1 : Math.min(1, D.steer / (l || 1)); o.to = { x: L.x + dx * k, z: L.z + dz * k, m };
  }
  /** Where it comes down if nothing steers it, and in how many seconds. */
  lands(o, out) { let t = 1, y = WATER; for (let i = 0; i < 3; i++) { const h = Math.max(0.5, o.p.y - y), v = o.v.y; t = (v + Math.sqrt(v * v + 2 * o.D.fall * h)) / o.D.fall; out.set(o.p.x + o.v.x * t, 0, o.p.z + o.v.z * t); y = Math.max(WATER, terrain.at(clamp(out.x, 2 - HX, HX - 2), clamp(out.z, 2 - HZ, HZ - 2))); } out.y = t; return out; }
  falling(o, dt) {
    o.t += dt; o.v.y -= o.D.fall * dt; if (o.to) { const g = o.to, t = Math.max(0.12, this.lands(o, u).y), m = g.m?.live ? g.m : null, x = m ? m.pos.x + m.vel.x * t : g.x, z = m ? m.pos.z + m.vel.z * t : g.z, k = Math.min(1, 5 * dt); o.v.x += ((x - o.p.x) / t - o.v.x) * k; o.v.z += ((z - o.p.z) / t - o.v.z) * k; } const l = o.v.length() * dt; u.copy(o.v).normalize(); const h = this.solids.ray(o.p.x, o.p.y, o.p.z, u.x, u.y, u.z, l); o.p.addScaledVector(u, h ? h.distance : l); const inside = Math.abs(o.p.x) < HX - 2 && Math.abs(o.p.z) < HZ - 2, bed = inside ? terrain.at(o.p.x, o.p.z) : -3, y = Math.max(bed, WATER), m = o.p.y < y + 7 ? (this.motors || []).find((q) => q.live && !q.K.air && !(q.depth > 2.5) && o.p.y < q.pos.y + (q.K.boat ? 5 : 2.4) && q.reach(o.p) < 0.6) : null; if (!h && !m && o.p.y > y && o.t < 14) return true; if (!inside) return false; const wet = !m && !h && bed < WATER - 0.1; if (m) o.p.y = m.pos.y + (m.K.boat ? 2.5 : 1);
    const D = o.D, p = o.p; p.y = Math.max(p.y, y + 0.25); if (wet && D.big > 2) for (const q of this.motors || []) if (q.live && q.depth > 2.5 && this.foe(q, this.who(o.by)) && q.reach(p) < 7) q.hurt(D.power * 0.4, this.who(o.by), { id: D.id });      // a big bomb works as a depth charge
    if (this.eyes.some((e) => Math.hypot(p.x - e.x, p.z - e.z) < 175)) { this.explode(p, { r: D.r, dmg: D.power, by: o.by, id: D.id, steel: D.steel }); if (m?.K.boat && m.live && this.foe(m, this.who(o.by))) m.hurt(D.power * 0.5, this.who(o.by), { id: D.id }); if (wet) { if (D.big > 2) this.spout(p); else this.column(p, D.r * 1.2); return false; } if (D.big > 2 && !m?.K.boat) this.plume(p); else for (let i = 0; i < (D.big ? 26 : 12); i++) this.fx.P.add({ p: V(p.x + rand(-1, 1), y + 0.3, p.z + rand(-1, 1)), v: V(rand(-3, 3), rand(6, D.big ? 19 : 13), rand(-3, 3)), life: rand(1, 2.2), size: [0.5, rand(1.2, 2.6)], col: [0.26, 0.21, 0.16], alpha: 0.5, spr: 5 + ((Math.random() * 3) | 0), drag: 1.1, g: 10, fadeIn: 0.04, spin: rand(-1, 1) }); return false; }
    const by = this.who(o.by); for (const s of this.soldiers) if (s.alive && !s.hidden && s.team !== by.team) { const d = this.away(s, p); if (d < D.r) this.hooks.struck?.(s, D.power * blastAt(d, D.r) * (s.ride ? 1 : this.bare(s, V(p.x, p.y + 0.3, p.z))) * rand(0.35, 0.9), by, { id: D.id, zone: 'blast' }); } for (const m of this.motors) if (m.live && !m.K.air && this.foe(m, by)) { const d = m.reach(p); if (d < D.r * 0.75) m.aim_?.(p), m.hurt(D.power * blastAt(d, D.r * 0.75) * (m.K.tank ? 0.39 * D.steel : 0.95), by, { id: D.id }); } return false;
  }
  /** A rocket leaves a shoulder. */
  launch(by, from, dir) { const D = by.def.arm, T = D.seek ? by.lock : null; this.fly(by, from, from, dir, D); if (T?.live) { T.threat = T.M.now; T.fleet.on.warn?.(T); } }
  /** A rocket from the ground that just misses an aircraft goes off beside it. */
  graze(b, d, go) {
    for (const m of this.planes || []) { if (!m.shown || m.side === b.by.team || m.rolling) continue; a.copy(m.pos).sub(b.p); const s = clamp(a.dot(d), 0, go); if (s < go && a.addScaledVector(d, -s).length() < b.D.near + 1.2) return { motor: m, point: b.p.clone().addScaledVector(d, s), normal: d.clone().negate() }; } return null;
  }
  /** A tank fires its mortar: a tongue of flame out of the barrel, a fat grey cloud that rises after the bomb and drifts off, and the dust that
   *  the blow shakes off the ground all round the tank. */
  thump(from, d) {
    const P = this.fx.P, y = terrain.at(from.x, from.z), S = () => 5 + ((Math.random() * 3) | 0), dust = this.fx.powder || [0.5, 0.45, 0.38];
    P.add({ p: from.clone().addScaledVector(d, 0.5), life: 0.14, size: [3.4, 5.4], col: [5, 2.5, 0.8], spr: 18, add: 1 }); P.add({ p: from.clone(), life: 0.13, size: [0.9, 1.3], col: [6, 3, 1], spr: 8, add: 1, axis: d.clone(), len: 2.6 });
    for (let i = 0; i < 34; i++) { const k = i / 34; P.add({ p: from.clone().addScaledVector(d, rand(0, 0.8)), v: d.clone().multiplyScalar(3 + 15 * k).add(V(rand(-1.3, 1.3), rand(-0.3, 1), rand(-1.3, 1.3))), life: rand(1.8, 4.2), size: [0.8, rand(2.6, 4.6)], col: pick([[0.36, 0.34, 0.32], [0.24, 0.23, 0.22], [0.15, 0.145, 0.14]]), alpha: 0.62, spr: S(), drag: 2.6, g: -0.25, spin: rand(-0.7, 0.7), fadeIn: 0.04 }); }
    for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.283 + rand(-0.1, 0.1), q = rand(5, 10); P.add({ p: V(from.x + Math.cos(a) * 1.8, y + 0.2, from.z + Math.sin(a) * 1.8), v: V(Math.cos(a) * q, rand(0.3, 1.2), Math.sin(a) * q), life: rand(1.2, 2.6), size: [0.8, rand(2.2, 3.8)], col: i % 2 ? dust : [0.33, 0.29, 0.23], alpha: 0.5, spr: S(), drag: 2.8, spin: rand(-0.6, 0.6), fadeIn: 0.06 }); }
    for (let i = 0; i < 12; i++) P.add({ p: from.clone(), v: d.clone().multiplyScalar(rand(9, 22)).add(V(rand(-2, 2), rand(-1, 2), rand(-2, 2))), life: rand(0.25, 0.6), size: [0.07, 0.03], col: [6, 2.8, 0.7], spr: 18, add: 1, g: 8, streak: 0.03 });
  }
  /** Where the bomb of a tank's mortar comes down: earth thrown up as high as a house, a ring of dust, and a dark cloud that hangs there. */
  fount(p) {
    const P = this.fx.P, y = terrain.at(p.x, p.z), S = () => 5 + ((Math.random() * 3) | 0), dust = this.fx.powder || [0.5, 0.45, 0.38], at = (r, h) => V(p.x + rand(-r, r), y + h, p.z + rand(-r, r));
    for (let i = 0; i < 30; i++) { const k = Math.random(); P.add({ p: at(1.2, 0.3), v: V(rand(-6, 6) * (1.15 - k), 7 + 13 * k, rand(-6, 6) * (1.15 - k)), life: rand(1.3, 2.3), size: [1, rand(2.4, 4.4)], col: [0.17 + 0.1 * k, 0.14 + 0.085 * k, 0.11 + 0.075 * k], alpha: 0.75, spr: S(), drag: 0.9, g: 11, spin: rand(-1, 1), fadeIn: 0.03 }); }
    for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.283, q = rand(13, 26); P.add({ p: V(p.x + Math.cos(a), y + 0.4, p.z + Math.sin(a)), v: V(Math.cos(a) * q, rand(0.3, 1.8), Math.sin(a) * q), life: rand(1.4, 2.8), size: [1, rand(3, 5.4)], col: i % 3 ? [0.3, 0.26, 0.21] : dust, alpha: 0.5, spr: S(), drag: 2.4, spin: rand(-0.8, 0.8), fadeIn: 0.04 }); }
    for (let i = 0; i < 18; i++) { const a = rand(6.28), q = rand(0.5, 6); P.add({ p: at(1.3, rand(0.6, 2.4)), v: V(Math.cos(a) * q, rand(3, 9), Math.sin(a) * q), life: rand(3, 6), size: [1.8, rand(4.5, 7.5)], col: pick([[0.1, 0.095, 0.09], [0.18, 0.165, 0.15], [0.27, 0.245, 0.215]]), alpha: 0.55, spr: S(), drag: 1.4, g: -0.5, spin: rand(-0.4, 0.4), fadeIn: 0.06 }); }
  }
  /** What a heavy bomb throws up on land: a fountain of earth higher than the houses, balls of fire, dust rolling out along the ground,
   *  burning pieces, and a dark cloud that stands there for a while. */
  plume(p) {
    const P = this.fx.P, y = terrain.at(p.x, p.z), S = () => 5 + ((Math.random() * 3) | 0), dust = this.fx.powder || [0.5, 0.45, 0.38], at = (r, h) => V(p.x + rand(-r, r), y + h, p.z + rand(-r, r));
    P.add({ p: V(p.x, y + 3, p.z), life: 0.16, size: [26, 46], col: [3.2, 2.5, 1.6], spr: 18, add: 1 }); P.add({ p: V(p.x, y + 4, p.z), life: 0.55, size: [14, 30], col: [2.2, 0.9, 0.25], spr: 15, add: 1 });
    for (let i = 0; i < 70; i++) { const k = Math.random(); P.add({ p: at(3, 0.4), v: V(rand(-13, 13) * (1.15 - k), 14 + 36 * k, rand(-13, 13) * (1.15 - k)), life: rand(2, 3.8), size: [2.4, rand(5.5, 10)], col: [0.16 + 0.1 * k, 0.13 + 0.085 * k, 0.1 + 0.075 * k], alpha: 0.82, spr: S(), drag: 0.8, g: 13, spin: rand(-1, 1), fadeIn: 0.03 }); }
    for (let i = 0; i < 40; i++) { const a = rand(6.28), q = rand(4, 30); P.add({ p: at(3.5, rand(0.5, 4)), v: V(Math.cos(a) * q, rand(5, 24), Math.sin(a) * q), life: rand(0.6, 1.5), size: [5, rand(9, 16)], col: pick([[2.2, 0.8, 0.14], [1.5, 0.42, 0.06], [2.8, 1.4, 0.4]]), spr: pick([8, 9]), add: 1, drag: 3, g: -2, spin: rand(-2, 2) }); }
    for (let i = 0; i < 64; i++) { const a = (i / 64) * 6.283, q = rand(34, 66); P.add({ p: V(p.x + Math.cos(a) * 3, y + 0.8, p.z + Math.sin(a) * 3), v: V(Math.cos(a) * q, rand(0.4, 3), Math.sin(a) * q), life: rand(2.2, 4.6), size: [2.5, rand(8, 14)], col: i % 3 ? [0.3, 0.26, 0.21] : dust, alpha: 0.62, spr: S(), drag: 2.2, spin: rand(-0.8, 0.8), fadeIn: 0.04 }); }
    for (let i = 0; i < 60; i++) { const a = rand(6.28), q = rand(2, 22); P.add({ p: at(3, rand(1, 6)), v: V(Math.cos(a) * q, rand(6, 26), Math.sin(a) * q), life: rand(3.5, 7.5), size: [5, rand(12, 20)], col: pick([[0.075, 0.07, 0.065], [0.14, 0.125, 0.11], [0.22, 0.19, 0.16]]), alpha: 0.7, spr: S(), drag: 1.5, g: -0.6, spin: rand(-0.4, 0.4), fadeIn: 0.05 }); }
    for (let i = 0; i < 34; i++) { const a = rand(6.28), q = rand(9, 32); P.add({ p: at(1, 1), v: V(Math.cos(a) * q, rand(16, 38), Math.sin(a) * q), life: rand(1.6, 3.4), size: [1.1, 0.3], col: [6, 2.6, 0.6], spr: 18, add: 1, g: 14, drag: 0.3, streak: 0.04, floor: true }); }
    for (let i = 0; i < 34; i++) this.fx.after(0.12 + i * 0.08, () => P.add({ p: at(4.5, rand(2, 7)), v: V(rand(-1.4, 1.4), rand(5, 13), rand(-1.4, 1.4)), life: rand(5, 9.5), size: [6, rand(13, 21)], col: pick([[0.07, 0.065, 0.06], [0.13, 0.12, 0.11], [0.2, 0.185, 0.17]]), alpha: 0.5, spr: S(), drag: 0.5, spin: rand(-0.3, 0.3), fadeIn: 0.1 }));
  }
  /** The same bomb in the sea: a tower of white water, a ring of spray, and mist that drifts off. */
  spout(p) {
    const P = this.fx.P, S = () => 5 + ((Math.random() * 3) | 0), at = (r, h) => V(p.x + rand(-r, r), WATER + h, p.z + rand(-r, r));
    for (let i = 0; i < 80; i++) { const k = Math.random(); P.add({ p: at(3.4, 0.3), v: V(rand(-10, 10) * (1.1 - k), 14 + 34 * k, rand(-10, 10) * (1.1 - k)), life: rand(2, 3.8), size: [2.6, rand(6, 10.5)], col: [0.84, 0.9, 0.93], alpha: 0.75, spr: S(), drag: 0.7, g: 13, spin: rand(-0.5, 0.5), fadeIn: 0.03 }); }
    for (let i = 0; i < 56; i++) { const a = (i / 56) * 6.283, q = rand(28, 50); P.add({ p: V(p.x + Math.cos(a) * 3, WATER + 0.6, p.z + Math.sin(a) * 3), v: V(Math.cos(a) * q, rand(1, 6), Math.sin(a) * q), life: rand(1.6, 3.2), size: [2, rand(6, 10)], col: [0.8, 0.87, 0.9], alpha: 0.5, spr: S(), drag: 2.2, fadeIn: 0.04 }); }
    for (let i = 0; i < 20; i++) this.fx.after(0.4 + i * 0.1, () => P.add({ p: at(6, rand(2, 9)), v: V(rand(-1, 1), rand(0.4, 2), rand(-1, 1)), life: rand(3, 6), size: [6, rand(12, 18)], col: [0.74, 0.8, 0.84], alpha: 0.28, spr: S(), drag: 0.6, fadeIn: 0.2 }));
  }
  /** A shell into the sea: a white column of water as tall as a house, and spray falling back. */
  column(p, r) { const P = this.fx.P, k = r / 6; for (let i = 0; i < 26; i++) P.add({ p: V(p.x + rand(-1, 1) * k, WATER + 0.2, p.z + rand(-1, 1) * k), v: V(rand(-1.6, 1.6) * k, rand(7, 16) * Math.sqrt(k), rand(-1.6, 1.6) * k), life: rand(1.3, 2.4), size: [rand(0.8, 1.4) * k, rand(2.4, 3.8) * k], col: [0.82, 0.88, 0.9], alpha: 0.62, spr: 5 + ((Math.random() * 3) | 0), g: 9, spin: rand(-0.4, 0.4) }); for (let i = 0; i < 10; i++) P.add({ p: V(p.x, WATER + 0.3, p.z), v: V(rand(-6, 6) * k, rand(1, 3), rand(-6, 6) * k), life: rand(1.4, 2.6), size: [1.4 * k, 3.6 * k], col: [0.78, 0.84, 0.86], alpha: 0.4, spr: 5, drag: 1.4 }); this.audio.play('splash', { at: p, near: 0.4 }); }
  splash(p) { for (let i = 0; i < 5; i++) this.fx.P.add({ p: V(p.x, -0.6, p.z), v: V(rand(-0.6, 0.6), rand(1.5, 4), rand(-0.6, 0.6)), life: rand(0.3, 0.6), size: [0.06, 0.16], col: [0.6, 0.66, 0.7], alpha: 0.5, spr: 5, g: 9 }); }

  /** Height counts: what goes off on a high roof hardly reaches the street. */
  away(f, p) { return Math.hypot(f.pos.x - p.x, f.pos.z - p.z, 0.4, Math.max(0, p.y - f.pos.y - 1.7, f.pos.y - p.y)); }
  /** A blast on top of a low wall comes over the edge, onto both sides. On the ground behind it the wall still protects you. */
  bare(f, eye) {
    const S = this.solids, c = f.chest.clone(), h = f.head?.clone() || V(f.pos.x, f.pos.y + 1.6, f.pos.z); if (S.clear(eye, c) || S.clear(eye, h)) return 1; if (eye.y - f.pos.y > 3.8) return 0.07;
    const dx = f.pos.x - eye.x, dz = f.pos.z - eye.z, l = Math.hypot(dx, dz) || 1; for (const far of [1.2, 2.2]) { const k = Math.min(far, l) / l, e = V(eye.x + dx * k, eye.y, eye.z + dz * k); if (S.clear(eye, e) && (S.clear(e, c) || S.clear(e, h))) return 0.7; } return 0.07;
  }
  explode(p, o) {
    super.explode(p, o); this.map.towers?.blast(p, o); this.slides?.blast(p, o); this.powers?.blast(p, o); this.perils?.blast(p, o); this.rules?.blast(p, o); const by = o.by && this.who(o.by), me = this.rider?.(); if (me) this.fx.shake = Math.min(1.2, this.fx.shake + (9 * o.r) / 6.5 / (Math.hypot(me.x - p.x, me.z - p.z) + 7)); for (const m of this.motors || []) { if (!m.live || m === this.direct) continue; const d = Math.hypot(m.reach(p), Math.max(0, p.y - m.pos.y - (m.K.tall || 2), m.pos.y - 1 - p.y)), R = o.r * 0.75; if (d > R || (m.K.air && !m.up)) continue; const n = o.dmg * blastAt(d, R) * (m.K.tank ? 0.15 * (o.steel ? o.steel * 2.6 : 1) : 0.95) * (!o.by || this.foe(m, o.by) ? 1 : 0.25); if (n > 3) { m.aim_?.(p); m.hurt(n, by, { id: o.id || 'frag', zone: 'blast' }); } } if (!this.ghost) this.train?.blast(p, o);
    for (const s of this.soldiers) { if (s.hidden || (s.f && !s.ride) || s.state !== 'alive' || (o.by && o.by.team === s.team)) continue; const d = this.away(s, p); if (d < o.r) this.hooks.struck?.(s, o.dmg * clamp01(1.15 - d / o.r) * (s.ride ? 0.45 : this.bare(s, V(p.x, Math.max(terrain.at(p.x, p.z) + 0.5, p.y + 0.3), p.z))), o.by, { id: o.id || 'frag', zone: 'blast' }); }
  }
  /** A tower falls: whoever stands under it or beside it is buried, whichever side they are on. The last to hit it is to blame. */
  /** Something heavy sliding along the street: whoever it runs into is hit, harder the faster it goes. */
  ran(P, sp) {
    const b = P.b, by = P.by || null; for (const s2 of this.soldiers) { if (s2.hidden || s2.state !== 'alive' || s2.ride || performance.now() - (s2.ranT || -1e4) < 600) continue; const dx = s2.pos.x - b.x, dz = s2.pos.z - b.z; if (Math.abs(dx) > b.r + 0.6 || Math.abs(dz) > b.r + 0.6) continue;
      if (Math.hypot(Math.max(0, Math.abs(dx * b.c - dz * b.s) - b.hw), Math.max(0, Math.abs(dx * b.s + dz * b.c) - b.hd)) < 0.55) { s2.ranT = performance.now(); this.hooks.struck?.(s2, sp * 7 * Math.min(1, P.mass), by, { id: 'collapse', zone: 'body' }); } }
  }
  crush(T) {
    const c = Math.cos(T.yaw), s = Math.sin(T.yaw), off = (x, z) => { const dx = x - T.x, dz = z - T.z; return Math.hypot(Math.max(0, Math.abs(dx * c - dz * s) - T.w / 2), Math.max(0, Math.abs(dx * s + dz * c) - T.d / 2)); }, by = T.by && this.who(T.by), info = { id: 'collapse', zone: 'blast' };
    for (const s2 of this.soldiers) { if (s2.hidden || s2.state !== 'alive') continue; const d = off(s2.pos.x, s2.pos.z); if (d < 7) this.hooks.struck?.(s2, d < 2 ? 900 : 900 * (1 - d / 7), T.by, info); }
    for (const m of this.motors || []) { if (!m.live || (m.K.air && m.up)) continue; const d = off(m.pos.x, m.pos.z); if (d < 6) m.hurt(d < 1.5 ? 4000 : 2500 * (1 - d / 6), by, info); }
  }
  /** Fences, crates and sandbags come apart. */
  shatter(P, K, from) {
    if (this.map.desert?.burst(P, this)) return;      // full of fuel: it does not fall apart, it goes up
    const wood = !/Stone|Rock|Sandbag|Well|Grave|Statue/.test(P.name), c = wood ? [0.3, 0.2, 0.12] : /Sandbag/.test(P.name) ? [0.45, 0.36, 0.24] : [0.4, 0.38, 0.35], n = clamp(Math.round(K.w * K.h * K.d * P.sx * 6), 4, 12), dx = P.x - from.x, dz = P.z - from.z, l = Math.hypot(dx, dz) || 1;
    for (let i = 0; i < n; i++) this.walls.rubble.add(wood ? 'brick' : 'rock', V(P.x + rand(-0.5, 0.5) * K.w * P.sx, P.y + rand(0.1, K.h * P.sy), P.z + rand(-0.5, 0.5) * K.d * P.sx), V((dx / l) * rand(2, 6) + rand(-2, 2), rand(2, 6), (dz / l) * rand(2, 6) + rand(-2, 2)), wood ? rand(0.5, 1.2) : rand(0.06, 0.16), c.map((v) => v * rand(0.8, 1.2)));
    for (let i = 0; i < 4; i++) this.fx.P.add({ p: V(P.x, P.y + 0.4, P.z), v: V(rand(-1, 1), rand(0.2, 1), rand(-1, 1)), life: rand(0.8, 1.8), size: [0.4, rand(1.2, 2)], col: [0.5, 0.45, 0.38], alpha: 0.35, spr: 5 + ((Math.random() * 3) | 0), drag: 2, fadeIn: 0.05, spin: rand(-0.5, 0.5) });
  }

  // --- kit on the ground ---------------------------------------------------------------------------------------------------
  /** A medical bag or a box of ammunition for anyone of the same army. */
  put(kind, p, team, by = null) { const o = this.items[kind === 'ammo' ? 'Ammo_Box_Bullets' : 'Medkit'].clone(); o.position.set(p.x, terrain.at(p.x, p.z) + 0.02, p.z); o.rotation.y = rand(6.28); o.scale.setScalar(1.6); this.scene.add(o); this.kit.push({ kind, o, p: o.position, team, by, t: 28 }); this.audio.play('pickup', { at: o.position }); }
  /** What a fallen soldier leaves behind, for whoever comes first: health, ammunition or grenades, by their class. */
  loot(s, p) {
    const kind = { medic: 'health', assault: 'nades' }[s.cls] || 'rounds', L = this.kit.filter((k) => k.loot); if (L.length >= 26) L.sort((a, b) => a.t - b.t)[0].t = 0;
    const o = this.items[{ health: 'Medkit', nades: THROWABLES.frag.model, rounds: 'Ammo_Box_Bullets' }[kind]].clone(), q = this.map.field.open(p.x + rand(-0.6, 0.6), p.z + rand(-0.6, 0.6), 2) || p; o.position.set(q.x, terrain.at(q.x, q.z) + (kind === 'nades' ? 0.08 : 0.02), q.z); o.rotation.set(kind === 'nades' ? 1.5 : 0, rand(6.28), 0); o.scale.setScalar(kind === 'nades' ? 2 : 1.25); this.scene.add(o); this.kit.push({ kind, o, p: o.position, team: -1, loot: true, t: 45 });
  }
  /** A signal flare: everything below it is seen while it burns. */
  flare(p, team) { this.audio.play('rocket_flare', { at: p }); this.flares.push({ p: V(p.x, terrain.at(p.x, p.z) + 2, p.z), team, t: 14, v: 30 }); }
  lit(s) { return this.flares.some((f) => f.team !== s.team && f.v <= 0 && Math.hypot(f.p.x - s.pos.x, f.p.z - s.pos.z) < 46); }

  update(dt) {
    const L = this.bullets; let w = 0; for (let i = 0; i < L.length; i++) if (this.fly1(L[i], dt)) L[w++] = L[i]; L.length = w; this.bombs = this.bombs.filter((o) => this.falling(o, dt)); super.update(dt);
    this.kit = this.kit.filter((k) => { k.t -= dt; if (k.t > 0) { this.hooks.kit?.(k, dt); return true; } this.scene.remove(k.o); return false; }); let lamp = null;
    this.flares = this.flares.filter((f) => {
      f.t -= dt; if (f.v > 0) { f.p.y += f.v * dt; f.v -= 22 * dt; } else { f.p.y -= 0.7 * dt; f.p.x += 0.5 * dt; } const col = ARMIES[f.team].tracer, k = clamp01(f.t / 2); lamp = f;
      this.fx.P.add({ p: f.p.clone(), life: 0.06, size: [1.3 * k, 0.9 * k], col: [7, 3.2, 2.2], spr: 18, add: 1 }); if (Math.random() < dt * 30) this.fx.P.add({ p: f.p.clone(), v: V(rand(-0.3, 0.3), rand(0.2, 0.8), rand(-0.3, 0.3)), life: rand(1.5, 3), size: [0.2, 1.4], col: [0.8, 0.66, 0.6], alpha: 0.22, spr: 6, fadeIn: 0.1 }); if (Math.random() < dt * 24) this.fx.P.add({ p: f.p.clone(), v: V(rand(-1, 1), rand(-2, 0), rand(-1, 1)), life: rand(0.4, 1), size: [0.07, 0.03], col, spr: 18, add: 1, g: 3 }); return f.t > 0;
    });
    if (lamp) { this.flareLight.position.copy(lamp.p); this.flareLight.intensity = 260 * clamp01(lamp.t / 2) * rand(0.85, 1.1); } else this.flareLight.intensity = 0;
  }
  clear() {
    for (const g of this.live) this.scene.remove(g.o); for (const k of this.kit) this.scene.remove(k.o); this.live = []; this.kit = []; this.clouds = []; this.fires = []; this.bullets.length = 0; this.bombs.length = 0; this.flares = []; this.solids.smokes.length = 0; this.walls.reset(); this.map.reset(); if (terrain.reset()) this.map.mow(null);
    for (const c of this.extra) { this.map.field.drop(c); } this.extra = []; this.fx.pits.clear(); this.fx.blood.clear(); this.fx.sweepLimbs();
  }
}

/** The flags: a pole, and cloth that moves in the wind and climbs as an army takes the place. */
export class Poles {
  constructor(scene, flags, ground) {
    this.time = { value: 0 }; const paint = (fn) => { const c = document.createElement('canvas'); c.width = 192; c.height = 120; fn(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }; this.cloth = [0, 1, 2].map((i) => paint((x) => flagOn(x, i, 192, 120)));
    const pole = new THREE.CylinderGeometry(0.05, 0.09, 9, 8).translate(0, 4.5, 0), foot = new THREE.CylinderGeometry(0.5, 0.7, 0.45, 8).translate(0, 0.2, 0), wood = new THREE.MeshStandardMaterial({ color: '#c9bda4', roughness: 0.7 }), stone = new THREE.MeshStandardMaterial({ color: '#7d756a', roughness: 0.95, flatShading: true }), geo = new THREE.PlaneGeometry(3, 1.85, 18, 8).translate(1.5, 0, 0);
    this.list = flags.map((f) => {
      const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ map: this.cloth[2], side: THREE.DoubleSide, roughness: 0.85, envMapIntensity: 0.6 }), seed = rand(9);
      m.onBeforeCompile = (s) => { s.uniforms.time = this.time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float time; varying float vFold;').replace('#include <begin_vertex>', `#include <begin_vertex>\n{ float k=position.x/3., w=time*5.+${seed.toFixed(2)}-position.x*2.3+position.y*.5; transformed.z+=sin(w)*.3*k+sin(w*1.7+1.)*.1*k; transformed.y-=k*k*.28; vFold=cos(w)*k; }`); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFold;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb*=.82+.3*vFold;'); }; m.customProgramCacheKey = () => `flag${seed.toFixed(2)}`;
      const a = new THREE.Mesh(pole, wood), b = new THREE.Mesh(foot, stone), c = new THREE.Mesh(geo, m); a.castShadow = b.castShadow = c.castShadow = b.receiveShadow = true; c.frustumCulled = false; c.rotation.y = -0.5; g.add(a, b, c); g.position.set(f.px, ground(f.px, f.pz), f.pz); scene.add(g); return { f, c, m, g, h: 1 };
    });
  }
  update(dt) {
    this.time.value += dt; for (const q of this.list) { const f = q.f, side = f.hold < -0.02 ? 0 : f.hold > 0.02 ? 1 : 2, want = side === 2 ? 2 : Math.abs(f.hold) * (f.owner === side ? 1 : 0.8) * 5.6 + 2.2; q.h += (want - q.h) * (1 - Math.exp(-3 * dt)); q.c.position.y = q.h; if (q.side !== side) { q.side = side; q.m.map = this.cloth[side]; } }
  }
}
/** Draws the flag of army `i`: three stripes, the Stars and Stripes, or plain cloth for anything else. */
export function flagOn(x, i, w, h) {
  if (Array.isArray(ARMIES[i]?.flag)) ARMIES[i].flag.forEach((c, k) => { x.fillStyle = c; x.fillRect(0, (h / 3) * k, w, h / 3 + 1); });
  else if (ARMIES[i]?.flag === 'us') { for (let k = 0; k < 13; k++) { x.fillStyle = k % 2 ? '#e9e3d6' : '#a82430'; x.fillRect(0, (h / 13) * k, w, h / 13 + 1); } x.fillStyle = '#25345f'; x.fillRect(0, 0, w * 0.42, (h / 13) * 7); x.fillStyle = '#efeadd'; for (let r = 0; r < 5; r++) for (let c = 0; c < 6; c++) x.fillRect(w * (0.035 + c * 0.064), h * (0.05 + r * 0.1), Math.max(1, w * 0.018), Math.max(1, w * 0.018)); }
  else { x.fillStyle = '#b9b2a2'; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(60,54,46,.18)'; for (let k = 0; k < 9; k++) x.fillRect(Math.random() * w, Math.random() * h, w * 0.2, 2); }
}
