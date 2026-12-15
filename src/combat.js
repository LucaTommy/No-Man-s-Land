import * as THREE from 'three';
import { V, clamp, clamp01, lerp, rand } from './math.js';

const G = 14;                         // throwables fall a little faster than life so lobs stay snappy
export const THROWABLES = {
  frag: { name: 'Frag', model: 'Grenade_Frag', carry: 3, fuse: 1.9, r: 5.2, dmg: 135 },
  smoke: { name: 'Smoke', model: 'Grenade_Smoke_Grey', carry: 2, fuse: 1.1, r: 3.4, time: 13 },
  stun: { name: 'Stun', model: 'Grenade_Stun', carry: 2, fuse: 1.2, r: 7.5 },
  molotov: { name: 'Molotov', model: 'Molotov', carry: 2, fuse: 9, r: 2.5, time: 7, dps: 22 },
};

/** Distance along a ray to a capsule a-b of radius r, or -1. */
function capsule(o, d, a, b, r) {
  const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z, wx = o.x - a.x, wy = o.y - a.y, wz = o.z - a.z;
  const B = d.x * ux + d.y * uy + d.z * uz, C = ux * ux + uy * uy + uz * uz, D = d.x * wx + d.y * wy + d.z * wz, E = ux * wx + uy * wy + uz * wz, den = C - B * B;
  const s = clamp01(C < 1e-6 ? 0 : den < 1e-6 ? E / C : (E - B * D) / den), t = Math.max(0, s * B - D);
  const px = wx + d.x * t - ux * s, py = wy + d.y * t - uy * s, pz = wz + d.z * t - uz * s, q = px * px + py * py + pz * pz;
  return q < r * r ? Math.max(0, t - Math.sqrt(r * r - q)) : -1;
}

/** Shared rules of the fight: who is hit by what, explosions, smoke, fire and noise. */
export class World {
  constructor(scene, arena, fx, audio, items, makeProps) {
    Object.assign(this, { scene, arena, fx, audio, items, makeProps, solids: arena.solids, nav: arena.nav });
    this.fighters = []; this.time = 0; this.live = []; this.clouds = []; this.fires = []; this.pickups = []; this.hooks = {};
    this.preview = new THREE.Group(); this.preview.visible = false; scene.add(this.preview);
    const dot = new THREE.MeshBasicMaterial({ color: '#fff2d6', transparent: true, opacity: 0.85, depthTest: false }), g = new THREE.SphereGeometry(0.045, 8, 6);
    this.dots = [...Array(22)].map(() => { const m = new THREE.Mesh(g, dot); m.renderOrder = 20; this.preview.add(m); return m; });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.982, 1, 64), dot.clone()); this.ring.rotation.x = -Math.PI / 2; this.ring.renderOrder = 20; this.preview.add(this.ring);
  }
  foes(f) { return this.fighters.filter((o) => !o.dead && o.team !== f.team); }

  contain(f) {
    const p = f.pos, L = 23.45; this.solids.collide(p, 0.34);
    if (!f.isPlayer && Math.abs(p.z) > L && Math.abs(p.x + 2) < 3) p.x = clamp(p.x, -3.5, -0.5);            // enemies may use the gates
    else if (!f.isPlayer && Math.abs(p.x) > L && Math.abs(p.z + 2) < 3) p.z = clamp(p.z, -3.5, -0.5);
    else { p.x = clamp(p.x, -L, L); p.z = clamp(p.z, -L, L); }
    for (const o of this.fighters) {                    // nobody stands inside anybody
      if (o === f || o.dead) continue; const dx = f.pos.x - o.pos.x, dz = f.pos.z - o.pos.z, d = Math.hypot(dx, dz);
      if (d < 0.62 && d > 1e-4) { const k = (0.62 - d) * 0.5; f.pos.x += (dx / d) * k; f.pos.z += (dz / d) * k; }
    }
  }

  /** First thing along a ray: wall, barrel, ground or an enemy of the shooter. */
  shoot(o, d, far, by) {
    const w = this.solids.ray(o.x, o.y, o.z, d.x, d.y, d.z, far); let t = w ? w.distance : far, hit = w ? { kind: w.box.tag === 'barrel' ? 'barrel' : 'wall', box: w.box, normal: V(w.nx, w.ny, w.nz) } : { kind: 'none', normal: V(0, 1, 0) };
    if (d.y < -1e-4 && -o.y / d.y < t) { t = -o.y / d.y; hit = { kind: 'ground', normal: V(0, 1, 0) }; }
    for (const f of this.fighters) {
      if (f.dead || f === by || (by && f.team === by.team)) continue;
      const cx = f.pos.x - o.x, cz = f.pos.z - o.z, cr = cx * d.z - cz * d.x; if (cr * cr > 0.8 * (d.x * d.x + d.z * d.z) && cx * cx + cz * cz > 1) continue;
      const B = f.char.bones, at = (n) => B[n].getWorldPosition(V()), hips = at('Hips');
      for (const [zone, a, b, r] of [['head', f.head, f.head, 0.17], ['body', hips, at('Neck'), 0.25], ['legs', hips, at('LeftFoot'), 0.13], ['legs', hips, at('RightFoot'), 0.13]]) {
        const s = capsule(o, d, a, b, r); if (s >= 0 && s < t) { t = s; hit = { kind: 'body', fighter: f, zone, normal: d.clone().negate() }; }
      }
    }
    hit.distance = t; hit.point = o.clone().addScaledVector(d, t); return hit;
  }

  /** Applies one bullet's result when its tracer arrives. */
  bullet(by, from, d, hit, delay, D) {
    const drop = D.falloff ? clamp(1 - (hit.distance - D.falloff) / (D.falloff * 1.6), 0.35, 1) : 1, power = clamp(D.dmg / 34, 0.4, 3);
    for (const f of this.foes(by)) {                                             // rounds snapping past make people duck
      const cx = f.chest.x - from.x, cz = f.chest.z - from.z, t = cx * d.x + cz * d.z; if (t < 1 || t > hit.distance + 0.8 || hit.fighter === f) continue;
      if (Math.abs(cx * d.z - cz * d.x) < 1) { f.suppress = Math.min(1.5, f.suppress + (D.pellets ? 0.05 : 0.17)); f.onNear?.(by); if (f.isPlayer && Math.random() < 0.5) this.audio.play('bullet_whiz'); }
    }
    this.fx.after(delay, () => {
      if (hit.kind === 'none') return;
      if (hit.kind === 'body') {
        const f = hit.fighter; if (f.dead) { this.fx.hitBody(hit.point, d, power * 0.6); return; }
        const n = D.dmg * rand(0.93, 1.07) * drop * { head: 2.1, body: 1, legs: 0.7 }[hit.zone]; this.fx.hitBody(hit.point, d, power); this.audio.play('impact_body', { at: f.ear, vol: D.pellets ? 0.4 : 1 });
        f.hurt(n, d, hit.point, by); if (by.isPlayer) this.hooks.hit?.(hit.point, n, hit.zone, f.dead);
      } else if (hit.kind === 'ground') { this.fx.hitGround(hit.point, d, power); if (Math.random() < 0.5) this.audio.play('impact_concrete', { at: hit.point }); }
      else {
        const metal = hit.kind === 'barrel'; this.fx.hitWall(hit.point, hit.normal, d, power, metal); this.audio.play(metal ? 'impact_metal' : 'impact_concrete', { at: hit.point, vol: D.pellets ? 0.5 : 1 });
        if (metal) this.hurtBarrel(hit.box.barrel, D.dmg * drop, by);
      }
    });
  }
  hurtBarrel(b, n, by) {
    if (!b || b.gone) return; b.hp -= n; if (b.hp > 0) return; b.gone = true; b.s.on = false; b.o.visible = false;
    this.fx.after(0.05, () => { this.explode(V(b.x, 0.5, b.z), { r: 4.6, dmg: 120, by }); this.ignite(b.x, b.z, by, 1.6, 4); this.nav.bake(); });
  }

  launch(by, from, dir) {
    this.rocketBy = by; this.fx.rocket(by.gun.part('Warhead').node, from, dir, (p) => this.explode(p.addScaledVector(dir, -0.25), { r: 6.2, dmg: 210, by }));
  }
  rocketHit(o, d, far) { const h = this.shoot(o, d, far, this.rocketBy); return h.kind === 'none' ? null : h; }

  explode(p, { r, dmg, by }) {
    this.fx.explode(p); this.audio.play('explosion', { at: p }); this.noise({ pos: p, team: by?.team }, 60); const eye = V(p.x, Math.max(0.5, p.y + 0.3), p.z);
    for (const f of this.fighters) {
      if (f.dead) { const h = f.ragdoll?.p.H.x; if (h && h.distanceTo(p) < r) f.ragdoll.blast(p, 5); continue; }
      const d = f.chest.distanceTo(p); if (d > r + 1) continue; const open = this.solids.clear(eye, f.chest) || this.solids.clear(eye, f.head), k = clamp01(1 - (d - 1) / r) * (open ? 1 : 0.12) * (by && by.team === f.team && f !== by ? 0.5 : 1);
      if (k <= 0.02) continue; const dir = f.chest.clone().sub(p).normalize(), n = dmg * k * (f.isPlayer ? 1.35 : 1);
      f.hurt(n, dir, f.chest.clone(), by, { at: p, power: 4 + 6 * k }); f.suppress = 1.5; if (by?.isPlayer && f !== by) this.hooks.hit?.(f.head.clone(), n, 'blast', f.dead);
    }
    for (const b of this.arena.barrels) if (!b.gone && Math.hypot(b.x - p.x, b.z - p.z) < r * 0.7) this.fx.after(rand(0.1, 0.3), () => this.hurtBarrel(b, 999, by));
    const pl = this.fighters.find((f) => f.isPlayer); if (pl) this.fx.shake = Math.min(1.2, this.fx.shake + 7 / (pl.pos.distanceTo(p) + 5));
  }

  /** Tells everyone in earshot that something happened. */
  noise(src, radius) { this.hooks.noise?.(src, radius); }
  onDeath(f, by) { this.hooks.death?.(f, by); }

  // --- throwables ------------------------------------------------------------------------------------
  /** Lowest lob from `a` to `b` that clears every wall: { v, t, ok, pts }. */
  arc(a, b) {
    const d = Math.hypot(b.x - a.x, b.z - a.z), end = V(b.x, 0.08, b.z); let first = null;
    for (let t = clamp(d / 12, 0.42, 1.2); t < 1.75; t += 0.12) {
      const v = end.clone().sub(a).divideScalar(t); v.y += 0.5 * G * t; const pts = []; let ok = true, p = a.clone();
      for (let i = 1; i <= 22; i++) {
        const s = (i / 22) * t, q = V(a.x + v.x * s, a.y + v.y * s - 0.5 * G * s * s, a.z + v.z * s), l = q.distanceTo(p), u = q.clone().sub(p).divideScalar(l || 1);
        if (ok && this.solids.ray(p.x, p.y, p.z, u.x, u.y, u.z, l, 0.06)) ok = false; pts.push(q); p = q;
      }
      first = first || { v, t, ok, pts }; if (ok) return { v, t, ok, pts };
    }
    return first;
  }
  showArc(arc, r) {
    this.preview.visible = !!arc; if (!arc) return; const col = arc.ok ? '#fff2d6' : '#ff6a4a';
    this.dots.forEach((m, i) => { m.position.copy(arc.pts[i]); m.material.color.set(col); }); const e = arc.pts[arc.pts.length - 1]; this.ring.position.set(e.x, 0.05, e.z); this.ring.scale.setScalar(r); this.ring.material.color.set(col);
  }

  throwItem(type, by, from, target) {
    const T = THROWABLES[type], a = this.arc(from, target), o = this.items[T.model].clone(); o.position.copy(from); this.scene.add(o);
    this.live.push({ type, T, o, p: from.clone(), v: a.v.clone().multiplyScalar(rand(0.985, 1.015)), w: V(rand(-9, 9), rand(-4, 4), rand(-9, 9)), t: T.fuse + (type === 'frag' ? Math.max(0, a.t - 0.5) : a.t * 0.55), by, land: a.pts[21].clone(), rest: false, seen: new Set() });
  }
  ignite(x, z, by, r = THROWABLES.molotov.r, time = THROWABLES.molotov.time) {
    const spots = [[x, z]], c = V(x, 0.5, z); for (let i = 0; i < 26; i++) { const a = rand(6.28), d = Math.sqrt(Math.random()) * r, q = V(x + Math.cos(a) * d, 0.5, z + Math.sin(a) * d); if (this.solids.clear(c, q)) spots.push([q.x, q.z]); }
    this.fires.push({ x, z, r, spots, t: time, by, tick: 0 }); this.fx.burnMark(x, z);
  }
  inFire(p, pad = 0) { return this.fires.find((f) => Math.hypot(f.x - p.x, f.z - p.z) < f.r + pad && f.spots.some(([x, z]) => Math.hypot(x - p.x, z - p.z) < 0.75 + pad)); }

  burst(g) {
    const p = g.p.clone(); this.scene.remove(g.o);
    if (g.type === 'frag') this.explode(p, { r: g.T.r, dmg: g.T.dmg, by: g.by });
    if (g.type === 'smoke') { this.audio.play('smoke_pop', { at: p }); const c = { x: p.x, y: 1, z: p.z, r: 0.5, max: g.T.r, t: g.T.time, acc: 0 }; this.clouds.push(c); this.solids.smokes.push(c); }
    if (g.type === 'molotov') { this.audio.play('molotov_break', { at: p }); this.ignite(p.x, p.z, g.by); this.noise({ pos: p, team: g.by.team }, 14); }
    if (g.type === 'stun') {
      this.fx.stunFlash(p); this.audio.play('stun_bang', { at: p }); const eye = p.clone().setY(0.6);
      for (const f of this.fighters) { if (f.dead) continue; const d = f.head.distanceTo(p); if (d > g.T.r || !this.solids.clear(eye, f.head, true)) continue; const look = Math.cos(f.yaw - Math.atan2(-(p.x - f.pos.x), -(p.z - f.pos.z))), s = lerp(3.4, 1.2, d / g.T.r) * (look > -0.2 ? 1 : 0.5); f.stun = Math.max(f.stun, f.isPlayer ? s * 0.45 : s); f.action = null; f.onStun?.(s); }
    }
  }

  update(dt) {
    this.time += dt;
    this.live = this.live.filter((g) => {
      g.t -= dt; if (g.t <= 0) { this.burst(g); return false; }
      if (g.rest) return true;
      g.v.y -= G * dt; const s = g.v.length() * dt, u = g.v.clone().normalize(), h = s > 1e-5 ? this.solids.ray(g.p.x, g.p.y, g.p.z, u.x, u.y, u.z, s + 0.05) : null;
      if (h) { if (g.type === 'molotov') { this.burst(g); return false; } const n = V(h.nx, h.ny, h.nz); g.v.addScaledVector(n, -1.45 * g.v.dot(n)).multiplyScalar(0.55); this.audio.play('grenade_bounce', { at: g.p, vol: 0.7 }); } else g.p.addScaledVector(g.v, dt);
      if (g.p.y < 0.06) {
        if (g.type === 'molotov') { g.p.y = 0.06; this.burst(g); return false; }
        g.p.y = 0.06; if (g.v.y < -1) this.audio.play('grenade_bounce', { at: g.p, vol: 0.6 }); g.v.y *= -0.32; g.v.x *= 0.42; g.v.z *= 0.42; g.w.multiplyScalar(0.5); if (g.v.length() < 0.5) g.rest = true;
      }
      g.o.position.copy(g.p); g.o.rotation.x += g.w.x * dt; g.o.rotation.z += g.w.z * dt; return true;
    });
    this.clouds = this.clouds.filter((c) => {
      c.t -= dt; c.r = Math.min(c.max, c.r + dt * 3.2); const k = clamp01(c.t / 2.5); c.acc += dt * 26; while (c.acc > 1) { c.acc -= 1; if (c.t > 1) this.fx.screen(c, k); }
      if (c.t <= 0.8 && !c.off) { c.off = true; this.solids.smokes.splice(this.solids.smokes.indexOf(c), 1); } return c.t > 0;
    });
    this.fires = this.fires.filter((f) => {
      f.t -= dt; const k = clamp01(f.t / 1.2); for (const [x, z] of f.spots) if (Math.random() < dt * 11 * k) this.fx.flame(x, z); f.tick -= dt;
      if (f.tick <= 0) { f.tick = 0.25; for (const o of this.fighters) if (!o.dead && f.spots.some(([x, z]) => Math.hypot(x - o.pos.x, z - o.pos.z) < 0.75)) { o.hurt((THROWABLES.molotov.dps / 4) * (o.isPlayer ? 1.6 : 1), V(rand(-1, 1), 0, rand(-1, 1)).normalize(), o.chest.clone(), f.by); if (f.by?.isPlayer && !o.isPlayer) this.hooks.hit?.(o.head.clone(), THROWABLES.molotov.dps / 4, 'fire', o.dead); } }
      return f.t > 0;
    });
    this.pickups = this.pickups.filter((p) => { p.t += dt; p.o.position.y = 0.12 + Math.sin(p.t * 2.5) * 0.04; p.o.rotation.y += dt * 1.2; const pl = this.fighters.find((f) => f.isPlayer); if (pl && !pl.dead && Math.hypot(pl.pos.x - p.o.position.x, pl.pos.z - p.o.position.z) < 0.9 && this.hooks.pickup?.(p.kind)) { this.scene.remove(p.o); return false; } if (p.t > 45) { this.scene.remove(p.o); return false; } return true; });
  }
  dropPickup(kind, at) { const o = this.items[kind === 'medkit' ? 'Medkit' : 'Ammo_Box_Bullets'].clone(); o.position.set(at.x, 0.12, at.z); o.scale.setScalar(1.35); this.scene.add(o); this.pickups.push({ kind, o, t: rand(3) }); }
  clear() { for (const g of this.live) this.scene.remove(g.o); for (const p of this.pickups) this.scene.remove(p.o); this.live = []; this.pickups = []; this.clouds = []; this.fires = []; this.solids.smokes.length = 0; for (const b of this.arena.barrels) { b.gone = false; b.hp = 60; b.s.on = true; b.o.visible = true; } this.nav.bake(); }
}
