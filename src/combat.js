import * as THREE from 'three';
import { bakeWalls } from './look.js';
import { terrain } from './ground.js';
import { V, clamp, clamp01, lerp, rand } from './math.js';

const G = 14;                         // throwables fall a little faster than life so lobs stay snappy
export const THROWABLES = {
  frag: { name: 'Frag', model: 'Grenade_Frag', carry: 3, fuse: 1.9, r: 6.5, dmg: 240 },
  smoke: { name: 'Smoke', model: 'Grenade_Smoke_Grey', carry: 2, fuse: 1.1, r: 7, time: 17 },
  stun: { name: 'Stun', model: 'Grenade_Stun', carry: 2, fuse: 1.2, r: 7.5 },
  molotov: { name: 'Molotov', model: 'Molotov', carry: 2, fuse: 9, r: 2.5, time: 7, dps: 22 },
};

/** Stuck on a wall, then set off from a distance. Opens a doorway and stuns whoever is behind it. */
export const CHARGE = { name: 'Breaching charge', model: 'Dynamite_Pack', carry: 2, reach: 1.45, fuse: 2.6, r: 5, dmg: 170, stun: 5.5 };
/** What an explosion does to walls: [metres it breaks, the most one blast can do]. One frag only cracks a wall, the second one opens it. */
const SHARDS = { frag: 46, barrel: 24, lnch_rpg7: 34, lnch_fim92_stinger: 24, kwk36: 44, m3: 38, lnch_panzerfaust_60: 18, lnch_bazooka: 18, tank: 30, kubel: 16, willys: 16, bk37: 12, hvar: 24, bomb: 70, mortar81: 90, mortar12: 50, mortar600: 140, bomb_small: 34, plane: 26 }, SHARD = { id: 'frag', dmg: 30 };           // fragments thrown by each, and what one does
/** How bad it is at `d` metres: 1 in the deadly core, then falling to nothing at `r`. */
export const blastAt = (d, r) => { const core = r * 0.38; return d <= core ? 1 : clamp01(1 - (d - core) / (r - core)) ** 1.4; };
const WRECK = { frag: [0.6, 0.7], barrel: [0.85, 1], lnch_rpg7: [1.35, 1], lnch_fim92_stinger: [1.25, 1], kwk36: [1.7, 1.25], m3: [1.55, 1.15], lnch_panzerfaust_60: [1.25, 1], lnch_bazooka: [1.25, 1], tank: [1.6, 1], kubel: [1, 0.8], willys: [1, 0.8], bk37: [0.9, 0.8], hvar: [1.4, 1.1], bomb: [2.6, 1.6], mortar81: [5, 2.4], mortar12: [2.8, 1.8], mortar600: [9, 3.4], bomb_small: [1.9, 1.3], plane: [1.6, 1], oil: [5.5, 2.4], spear: [2.8, 1.8], lance: [1.5, 1.25], mortar120: [3.6, 2.2], mirv: [4.4, 2.4], cruise: [5.4, 2.6], navy127: [2.2, 1.4], navy76: [1.5, 1.1], fuel: [1.2, 1],
  kodiak120: [1.8, 1.3], sam: [1.1, 0.9], sam_r: [1.3, 1], aam: [1.6, 1.15], hydra: [1.35, 1.05], pods: [1.25, 1], ac30: [0.85, 0.75], chin30: [0.6, 0.6], gau8: [0.6, 0.6] };   // today's war
/** The crater each one leaves in open ground: [radius, depth]. */
const CRATER = { kodiak120: [2.3, 0.6], sam: [1.4, 0.4], sam_r: [1.6, 0.46], aam: [2.2, 0.62], hydra: [1.7, 0.5], pods: [1.6, 0.46], ac30: [0.9, 0.26], frag: [1.55, 0.52], barrel: [1.7, 0.48], lnch_rpg7: [2.1, 0.8], lnch_fim92_stinger: [1.6, 0.5], kwk36: [1.95, 0.64], m3: [1.8, 0.58], lnch_panzerfaust_60: [1.1, 0.35], lnch_bazooka: [1.1, 0.35], tank: [2.4, 0.5], kubel: [1.5, 0.3], willys: [1.5, 0.3], bk37: [0.9, 0.25], hvar: [1.5, 0.5], bomb: [3.1, 1.15], mortar81: [5.2, 1.6], mortar12: [2.7, 0.9], mortar600: [8.5, 2.6], cruise: [5.4, 1.7], bomb_small: [2.2, 0.78], plane: [2.3, 0.5] };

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
    Object.assign(this, { scene, arena, fx, audio, items, makeProps, solids: arena.solids, nav: arena.nav }); fx.solids = arena.solids;
    this.fighters = []; this.time = 0; this.live = []; this.clouds = []; this.fires = []; this.pickups = []; this.hooks = {};
    this.walls = arena.walls; this.walls.onChange = (area, holes) => this.opened(area, holes);
    this.frame = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, fog: false, side: THREE.DoubleSide, uniforms: { size: { value: new THREE.Vector2(1, 1) } }, vertexShader: 'varying vec2 q; void main(){ q=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 q; uniform vec2 size; void main(){ vec2 d=min(q,1.-q)*size; float e=min(d.x,d.y), corner=step(max(d.x,d.y),.42); gl_FragColor=vec4(1.,.95,.82,e<.045?mix(.35,.95,corner):.1); }' })); this.frame.visible = false; this.frame.renderOrder = 20; scene.add(this.frame);
    this.preview = new THREE.Group(); this.preview.visible = false; scene.add(this.preview);
    const dot = new THREE.MeshBasicMaterial({ color: '#fff2d6', transparent: true, opacity: 0.85, depthTest: false }), g = new THREE.SphereGeometry(0.045, 8, 6);
    this.dots = [...Array(22)].map(() => { const m = new THREE.Mesh(g, dot); m.renderOrder = 20; this.preview.add(m); return m; });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.982, 1, 64), dot.clone()); this.ring.rotation.x = -Math.PI / 2; this.ring.renderOrder = 20; this.preview.add(this.ring);
  }
  foes(f) { return this.fighters.filter((o) => !o.dead && o.team !== f.team); }

  contain(f) {
    if (f.free) return; const p = f.pos, L = 23.45;                                   // free: standing in the camp, outside the map
    this.solids.collide(p, 0.34);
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
    const gt = terrain.ray(o.x, o.y, o.z, d.x, d.y, d.z, t); if (gt >= 0) { t = gt; hit = { kind: 'ground', normal: terrain.normal(o.x + d.x * t, o.z + d.z * t) }; }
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
    const drop = this.fade(D, hit.distance);
    for (const f of this.foes(by)) {                                             // rounds snapping past make people duck
      const cx = f.chest.x - from.x, cz = f.chest.z - from.z, t = cx * d.x + cz * d.z; if (t < 1 || t > hit.distance + 0.8 || hit.fighter === f) continue;
      if (Math.abs(cx * d.z - cz * d.x) < 1) { f.suppress = Math.min(1.5, f.suppress + (D.pellets ? 0.05 : 0.17)); f.onNear?.(by); if (f.isPlayer && Math.random() < 0.5) this.audio.play('bullet_whiz'); }
    }
    this.fx.after(delay, () => this.land(by, d, hit, D, drop));
  }
  fade(D, far) { return D.falloff ? clamp(1 - (far - D.falloff) / (D.falloff * 1.6), 0.35, 1) : 1; }
  /** A bullet arrives. */
  land(by, d, hit, D, drop) {
      const power = clamp(D.dmg / 34, 0.4, 3); if (hit.kind === 'none') return;
      if (hit.kind === 'body') {
        const f = hit.fighter; if (f.dead) { this.fx.hitBody(hit.point, d, power * 0.6); return; }
        const n = D.dmg * rand(0.93, 1.07) * drop * { head: 2.1, body: 1, legs: 0.7 }[hit.zone]; const vest = f.armour > 0 && hit.zone !== 'head'; if (vest) this.fx.hitPlate(hit.point, d); else this.fx.hitBody(hit.point, d, power); this.audio.play(vest ? 'impact_armour' : 'impact_body', { at: f.ear, vol: D.pellets ? 0.4 : 1 });
        f.cause = { id: D.id, zone: hit.zone }; f.hurt(n, d, hit.point, by); if (by.person) this.hooks.hit?.(hit.point, n, hit.zone, f.dead, f.soaked > 0, by);
      } else if (hit.kind === 'ground') { this.fx.hitGround(hit.point, d, power, hit.normal); if (Math.random() < 0.5) this.audio.play('impact_concrete', { at: hit.point }); }
      else {
        const metal = hit.kind === 'barrel', wood = /tree|pole/.test(hit.box?.tag || '') && this.audio.mine?.impact_wood?.length; this.fx.hitWall(hit.point, hit.normal, d, power, metal); this.audio.play(metal ? 'impact_metal' : wood ? 'impact_wood' : 'impact_concrete', { at: hit.point, vol: D.pellets ? 0.5 : 1 });
        if (metal) this.hurtBarrel(hit.box.barrel, D.dmg * drop, by); else this.walls.shot(hit.box, hit.point, D.dmg * drop);
      }
  }
  /** Anything an enemy does that you might hear. */
  heard(f, kind, text) { if (!f.isPlayer) this.hooks.heard?.(f, kind, text); }
  hurtBarrel(b, n, by) {
    if (!b || b.gone) return; b.hp -= n; if (b.hp > 0) return; b.gone = true; b.s.on = false; b.o.visible = false;
    this.fx.after(0.05, () => { this.explode(V(b.x, 0.5, b.z), { r: 6, dmg: 200, by, id: 'barrel' }); this.ignite(b.x, b.z, by, 1.6, 4); this.nav.bake({ x0: b.x - 2, x1: b.x + 2, z0: b.z - 2, z1: b.z + 2 }); });
  }

  launch(by, from, dir) {
    this.rocketBy = by; this.fx.rocket(by.gun.part('Warhead').node, from, dir, (p) => this.explode(p.addScaledVector(dir, -0.25), { r: 7.5, dmg: 320, by, id: 'lnch_rpg7' }));
  }
  rocketHit(o, d, far) { const h = this.shoot(o, d, far, this.rocketBy); return h.kind === 'none' ? null : h; }

  // --- walls ------------------------------------------------------------------------------------------
  /** A piece of wall came down: new ways through, new lines of sight, new corners to hide at. */
  opened(area, holes) {
    const c = holes[0].c; this.nav.bake(area); this.nav.findCover(area); bakeWalls(this.solids, area); this.fx.crumble(holes); this.audio.play('wall_break', { at: c }); this.hooks.opened?.(c, holes);
  }
  /** The wall in reach of `f`, in the direction of `to` or else the closest one: { w, u, side, p, n }. */
  wallAt(f, to) {
    const o = f.pos, y = 0.9, a0 = Math.atan2(to.z - o.z, to.x - o.x); let best = null, bs = 1e9;
    for (let i = 0; i < 16; i++) {
      const a = a0 + (i / 16) * 6.2832, h = this.solids.ray(o.x, y, o.z, Math.cos(a), 0, Math.sin(a), CHARGE.reach); if (!h || !h.box.wall) continue; const w = h.box.wall, side = Math.sign(h.nx * w.s + h.nz * w.c); if (Math.abs(h.nx * w.s + h.nz * w.c) < 0.9) continue;
      const s = h.distance + Math.min(i, 16 - i) * 0.16; if (s >= bs) continue; bs = s; const at = V(o.x + Math.cos(a) * h.distance, 0, o.z + Math.sin(a) * h.distance); best = this.spotOn(w, this.walls.local(w, at).u, side);
    }
    return best;
  }
  spotOn(w, u, side) { u = clamp(u, -w.l / 2 + Math.min(w.l / 2, 0.8), w.l / 2 - Math.min(w.l / 2, 0.8)); return { w, u, side, p: this.walls.point(w, u, w.tall ? 1.12 : 0.7, side * (w.t / 2 + 0.07)), n: V(w.s * side, 0, w.c * side) }; }
  /** Draws where the opening would be. */
  showBreach(at) {
    this.frame.visible = !!at; if (!at) return; const { w } = at, wide = Math.min(w.l, w.cw * 3), u = clamp(at.u, -w.l / 2 + wide / 2, w.l / 2 - wide / 2);
    this.frame.position.copy(this.walls.point(w, u, w.h / 2, at.side * (w.t / 2 + 0.02))); this.frame.rotation.y = w.yaw + (at.side < 0 ? Math.PI : 0); this.frame.scale.set(wide, w.h, 1); this.frame.material.uniforms.size.value.set(wide, w.h);
  }
  /** Leaves a charge on the wall. Without a fuse it waits until `by` sets it off. */
  stick(by, at, fuse = Infinity) {
    const o = this.items.Charge.clone(), lamp = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 0.5, 0.25) })); lamp.position.set(0.06, 0.1, 0.13); o.add(lamp);
    o.position.copy(at.p); o.rotation.y = Math.atan2(at.n.x, at.n.z); this.scene.add(o); this.audio.play('charge_place', { at: by.ear });
    const g = { type: 'charge', T: CHARGE, o, lamp, p: at.p.clone(), v: V(), w: V(), t: fuse, by, land: at.p.clone(), at, rest: true, beep: 0 }; this.live.push(g); return g;
  }
  /** Sets off the charges of `by`. */
  detonate(by) { let n = 0; for (const g of this.live) if (g.type === 'charge' && g.by === by && g.t > 0.12) { g.t = 0.12; n++; } if (n) this.audio.play('charge_click', { at: by.ear }); return n; }

  /** Metres from a blast to somebody, and how much of it reaches them: all of it, or next to nothing behind cover. */
  away(f, p) { return Math.min(f.chest.distanceTo(p), Math.hypot(f.pos.x - p.x, f.pos.z - p.z, 0.4)); }
  bare(f, eye) { return this.solids.clear(eye, f.chest) || this.solids.clear(eye, f.head) ? 1 : 0.07; }
  explode(p, { r, dmg, by, id = 'frag', from = null }) {
    if (!Number.isFinite(p.x + p.y + p.z + r + dmg)) { console.warn('explosion with no place', id, p, r, dmg); return; }
    const W = WRECK[id]; if (W && !this.walls.blast(p, ...W)) this.audio.play('wall_crack', { at: p, vol: 0.7 });
    for (const g of this.live) if (g.type === 'charge' && g.t > 0.2 && g.p.distanceTo(p) < r * 0.5) g.t = rand(0.08, 0.2);
    const size = r / 6.5, pl = this.fighters.find((f) => f.isPlayer); this.fx.explode(p, size); this.boom(p, size); const dust = { x: p.x, y: terrain.at(p.x, p.z) + 0.9, z: p.z, r: 1.5 * size }; this.solids.smokes.push(dust); this.fx.after(1.5, () => { const i = this.solids.smokes.indexOf(dust); if (i >= 0) this.solids.smokes.splice(i, 1); });             // nobody sees through the dirt it throws up
    for (let i = 0; i < 22 * size; i++) { const a = rand(6.28), v = rand(2, 8) * size; this.walls.rubble.add('rock', V(p.x + Math.cos(a) * 0.3, dust.y - 0.75, p.z + Math.sin(a) * 0.3), V(Math.cos(a) * v, rand(3, 9), Math.sin(a) * v), rand(0.025, i % 6 ? 0.06 : 0.1), [0.2, 0.175, 0.15]); }
    this.noise({ pos: p, team: by?.team }, 60); const floor = terrain.at(p.x, p.z), eye = V(p.x, Math.max(floor + 0.5, p.y + 0.3), p.z);
    for (const f of this.fighters) {
      if (f.dead) { const h = f.ragdoll?.p.H.x; if (h && h.distanceTo(p) < r) f.ragdoll.blast(p, 9); continue; }
      const d = this.away(f, p); if (d > r) continue; const k = blastAt(d, r) * this.bare(f, eye) * (by && by.team === f.team && f !== by ? 0.5 : 1) * (from && (f.pos.x - p.x) * from.x + (f.pos.z - p.z) * from.z > 0 ? 0.3 : 1);             // a charge blows away from whoever put it there
      if (k <= 0.02) continue; const dir = f.chest.clone().sub(p).normalize(), n = dmg * k * (f.person ? 1.35 : 1) * (f.prone && d > 1.6 ? 0.6 : 1);      // lying flat, most of it flies over
      f.cause = { id, zone: 'blast' }; f.hurt(n, dir, f.chest.clone(), by, { at: p, power: 8 + 10 * k }); if (!f.dead) f.knock(dir, k); f.suppress = Math.max(f.suppress, Math.min(1.5, 0.4 + 1.6 * k)); if (by?.person && f !== by) this.hooks.hit?.(f.head.clone(), n, 'blast', f.dead, false, by);
    }
    for (const b of this.arena.barrels) if (!b.gone && Math.hypot(b.x - p.x, b.z - p.z) < r * 0.7) this.fx.after(rand(0.1, 0.3), () => this.hurtBarrel(b, 999, by));
    for (const g of this.live) if (g.type !== 'charge') { const d = g.p.distanceTo(p); if (d < r * 0.8) { g.rest = false; g.v.add(g.p.clone().sub(p).setY(0.6).normalize().multiplyScalar(7 * (1 - d / r))); } }
    this.shards(p, SHARDS[id] || 0, by, id);
    if (pl) { const d = pl.pos.distanceTo(p), k = blastAt(d, r * 1.7) * (this.solids.clear(eye, pl.head) ? 1 : 0.45); this.fx.shake = Math.min(1.7, this.fx.shake + (16 * size) / (d + 5)); if (k > 0.08 && !pl.dead) { pl.dazed = Math.max(pl.dazed, 4 * k); this.audio.daze(k); } }
    this.crater(p, id, floor);
  }
  /** Opens the ground under a blast. The higher above it the blast, the less; floors of buildings give way less than the yard. */
  firm(p) { return Math.abs(p.x) < 7.3 && Math.abs(p.z) < 5.3 ? 0.6 : 1; }
  crater(p, id, floor) {
    const C = CRATER[id], k = C ? clamp01(1.12 - (p.y - floor) / 1.6) * this.firm(p) : 0; if (k * (C?.[1] || 0) < 0.12) { terrain.burn(p.x, p.z, id === 'charge' ? 1.6 : 2.6); return; }
    const c = terrain.dig(p.x, p.z, C[0] * (0.6 + 0.4 * k), C[1] * k, this.solids, this.walls.list); if (!c) return; const area = { x0: c.x - c.r, x1: c.x + c.r, z0: c.z - c.r, z1: c.z + c.r };
    this.nav.findCover(area); this.fx.unsettle(p, c.r); this.walls.rubble.unsettle(p, c.r); this.arena.mow(c); for (const g of this.live) if (g.type !== 'charge' && Math.hypot(g.p.x - p.x, g.p.z - p.z) < c.r) g.rest = false;
    for (const f of this.fighters) if (f.dead && f.ragdoll && Math.hypot(f.ragdoll.p.H.x.x - p.x, f.ragdoll.p.H.x.z - p.z) < c.r) f.ragdoll.still = 0; this.hooks.opened?.(c);
  }
  /** The sound: the blast, a deep thump under it that carries further, and dirt raining down after. */
  boom(p, size) { this.audio.play('explosion', { at: p, rate: 1.04 - 0.12 * size, near: 0.4 }); this.audio.play('explosion_low', { at: p, vol: Math.min(1.3, size), near: 0.3 }); this.fx.after(0.45, () => this.audio.play('debris', { at: p })); }
  /** Fragments fly straight until they hit something. Cover stops them; distance does not. */
  shards(p, n, by, id) {
    const o = V(p.x, Math.max(terrain.at(p.x, p.z) + 0.22, p.y), p.z); for (let i = 0; i < n; i++) {
      const a = ((i + rand()) / n) * 6.2832, e = rand(-0.04, 0.42), d = V(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)), h = this.shoot(o, d, 15, null), t = i % 2 ? 0 : this.fx.tracer(o, h.point, 0.5);
      this.fx.after(t, () => {
        if (h.kind === 'body') { const f = h.fighter; if (f.dead) return; const m = SHARD.dmg * rand(0.7, 1.2) * (h.zone === 'head' ? 1.6 : h.zone === 'legs' ? 0.7 : 1) * (f.person ? 1.35 : 1) * (by && by.team === f.team && f !== by ? 0.5 : 1); this.fx.hitBody(h.point, d, 0.8); f.cause = { id, zone: 'blast' }; f.hurt(m, d, h.point, by); if (by?.isPlayer && f !== by) this.hooks.hit?.(h.point, m, 'blast', f.dead); }
        else if (h.kind === 'barrel') { this.fx.hitWall(h.point, h.normal, d, 0.5, true); this.hurtBarrel(h.box.barrel, 12, by); } else if (h.kind === 'wall' && i % 2 === 0) this.fx.hitWall(h.point, h.normal, d, 0.6);
      });
    }
  }

  /** Tells everyone in earshot that something happened. */
  noise(src, radius) { this.hooks.noise?.(src, radius); }
  onDeath(f, by) { this.hooks.death?.(f, by); }

  // --- throwables ------------------------------------------------------------------------------------
  /** Lowest lob from `a` to `b` that clears every wall: { v, t, ok, pts }. */
  arc(a, b) {
    const d = Math.hypot(b.x - a.x, b.z - a.z), end = V(b.x, 0.08 + terrain.at(b.x, b.z), b.z); let first = null;
    for (let t = clamp(d / 12.5, 0.42, 1.65); t < 2.2; t += 0.12) {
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
    this.dots.forEach((m, i) => { m.position.copy(arc.pts[i]); m.material.color.set(col); }); const e = arc.pts[arc.pts.length - 1]; this.ring.position.set(e.x, 0.05 + Math.max(0, e.y - 0.08), e.z); this.ring.scale.setScalar(r); this.ring.material.color.set(col);
  }

  throwItem(type, by, from, target) {
    const T = THROWABLES[type], a = this.arc(from, target), o = this.items[T.model].clone(); o.position.copy(from); this.scene.add(o);
    this.live.push({ type, T, o, p: from.clone(), v: a.v.clone().multiplyScalar(rand(0.985, 1.015)), w: V(rand(-9, 9), rand(-4, 4), rand(-9, 9)), t: T.fuse + (type === 'frag' ? Math.max(0, a.t - 0.5) : a.t * 0.55), by, land: a.pts[21].clone(), rest: false, seen: new Set() });
  }
  ignite(x, z, by, r = THROWABLES.molotov.r, time = THROWABLES.molotov.time) {
    const spots = [[x, z]], c = V(x, terrain.at(x, z) + 0.5, z); for (let i = 0; i < 26; i++) { const a = rand(6.28), d = Math.sqrt(Math.random()) * r, q = V(x + Math.cos(a) * d, 0, z + Math.sin(a) * d); q.y = terrain.at(q.x, q.z) + 0.5; if (this.solids.clear(c, q)) spots.push([q.x, q.z]); }
    this.fires.push({ x, z, r, spots, t: time, by, tick: 0 }); this.fx.burnMark(x, z);
  }
  inFire(p, pad = 0) { return this.fires.find((f) => Math.hypot(f.x - p.x, f.z - p.z) < f.r + pad && f.spots.some(([x, z]) => Math.hypot(x - p.x, z - p.z) < 0.75 + pad)); }

  burst(g) {
    const p = g.p.clone(); this.scene.remove(g.o);
    if (g.type === 'charge') {
      const { w, u, side, n } = g.at; this.walls.breach(w, u, side); this.explode(p, { r: g.T.r, dmg: g.T.dmg, by: g.by, id: 'charge', from: n }); const eye = p.clone().addScaledVector(n, -0.5);
      for (const f of this.fighters) { const d = f.pos.distanceTo(p); if (f.dead || d > g.T.stun || (f.pos.x - p.x) * n.x + (f.pos.z - p.z) * n.z > -0.1 || !this.solids.clear(eye, f.head, true)) continue; const s = lerp(2.4, 1, d / g.T.stun); f.stun = Math.max(f.stun, f.isPlayer ? s * 0.4 : s); f.action = null; f.onStun?.(s * 0.6); }
      this.hooks.breached?.(g);
    }
    if (g.type === 'frag') this.explode(p, { r: g.T.r, dmg: g.T.dmg, by: g.by });
    if (g.type === 'smoke') { this.audio.play('smoke_pop', { at: p }); const c = { x: p.x, y: terrain.at(p.x, p.z) + 1, z: p.z, r: 0.5, max: g.T.r, t: g.T.time, acc: 0, col: g.by?.smoke }; this.clouds.push(c); this.solids.smokes.push(c); }
    if (g.type === 'molotov') { this.audio.play('molotov_break', { at: p }); this.ignite(p.x, p.z, g.by); this.noise({ pos: p, team: g.by.team }, 14); }
    if (g.type === 'stun') {
      this.fx.stunFlash(p); this.audio.play('stun_bang', { at: p }); const eye = p.clone().setY(0.6 + terrain.at(p.x, p.z));
      for (const f of this.fighters) { if (f.dead) continue; const d = f.head.distanceTo(p); if (d > g.T.r || !this.solids.clear(eye, f.head, true)) continue; const look = Math.cos(f.yaw - Math.atan2(-(p.x - f.pos.x), -(p.z - f.pos.z))), s = lerp(3.4, 1.2, d / g.T.r) * (look > -0.2 ? 1 : 0.5); f.stun = Math.max(f.stun, f.isPlayer ? s * 0.45 : s); f.action = null; f.onStun?.(s); }
    }
  }

  update(dt) {
    this.time += dt; this.walls.update(dt);
    this.live = this.live.filter((g) => {
      g.t -= dt; if (g.t <= 0) { this.burst(g); return false; }
      if (g.type === 'charge') { g.beep -= dt; const fast = g.t < 99; if (g.beep <= 0) { g.beep = fast ? clamp(g.t * 0.22, 0.09, 0.5) : 1.1; g.lit = 0.07; this.audio.play('charge_beep', { at: g.p, vol: fast ? 1 : 0.45 }); if (fast) this.hooks.beep?.(g); } g.lit -= dt; g.lamp.visible = g.lit > 0; }
      if (g.rest) return true;
      g.v.y -= G * dt; const s = g.v.length() * dt, u = g.v.clone().normalize(), h = s > 1e-5 ? this.solids.ray(g.p.x, g.p.y, g.p.z, u.x, u.y, u.z, s + 0.05) : null;
      if (h) { if (g.type === 'molotov') { this.burst(g); return false; } const n = V(h.nx, h.ny, h.nz); g.v.addScaledVector(n, -1.45 * g.v.dot(n)).multiplyScalar(0.55); this.audio.play('grenade_bounce', { at: g.p, vol: 0.7 }); } else g.p.addScaledVector(g.v, dt);
      const gy = terrain.at(g.p.x, g.p.z) + 0.06; if (g.p.y < gy) {
        if (g.type === 'molotov') { g.p.y = gy; this.burst(g); return false; }
        const n = terrain.normal(g.p.x, g.p.z); if (n.y < 0.985) {                    // on a slope it rolls down
          const into = g.v.dot(n); g.p.y = gy; if (into < -1.2) { this.audio.play('grenade_bounce', { at: g.p, vol: 0.5 }); g.v.addScaledVector(n, -1.25 * into).multiplyScalar(0.7); } else if (into < 0) g.v.addScaledVector(n, -into); g.v.multiplyScalar(Math.exp(-1.6 * dt)); g.w.set(g.v.z * 9, 0, -g.v.x * 9);
        } else { g.p.y = gy; if (g.v.y < -1) this.audio.play('grenade_bounce', { at: g.p, vol: 0.6 }); g.v.y *= -0.32; g.v.x *= 0.42; g.v.z *= 0.42; g.w.multiplyScalar(0.5); if (g.v.length() < 0.5) g.rest = true; }
      }
      g.o.position.copy(g.p); g.o.rotation.x += g.w.x * dt; g.o.rotation.z += g.w.z * dt; return true;
    });
    this.clouds = this.clouds.filter((c) => {
      c.t -= dt; c.r = Math.min(c.max, c.r + dt * (c.max > 6 ? 4.6 : 3.2)); const k = clamp01(c.t / 2.5); c.acc += dt * 26 * (c.thick || 1); while (c.acc > 1) { c.acc -= 1; if (c.t > 1) this.fx.screen(c, k); }
      if (c.t <= 0.8 && !c.off) { c.off = true; this.solids.smokes.splice(this.solids.smokes.indexOf(c), 1); } return c.t > 0;
    });
    this.fires = this.fires.filter((f) => {
      f.t -= dt; const k = clamp01(f.t / 1.2); for (const [x, z] of f.spots) if (Math.random() < dt * 11 * k) this.fx.flame(x, z); f.tick -= dt;
      if (f.tick <= 0) { f.tick = 0.25; for (const o of this.fighters) if (!o.dead && f.spots.some(([x, z]) => Math.hypot(x - o.pos.x, z - o.pos.z) < 0.75)) { o.cause = { id: 'molotov', zone: 'fire' }; o.hurt((THROWABLES.molotov.dps / 4) * (o.person ? 1.6 : 1), V(rand(-1, 1), 0, rand(-1, 1)).normalize(), o.chest.clone(), f.by); if (f.by?.isPlayer && !o.isPlayer) this.hooks.hit?.(o.head.clone(), THROWABLES.molotov.dps / 4, 'fire', o.dead); } }
      return f.t > 0;
    });
    this.pickups = this.pickups.filter((p) => { p.t += dt; p.o.position.y = 0.12 + terrain.at(p.o.position.x, p.o.position.z) + Math.sin(p.t * 2.5) * 0.04; p.o.rotation.y += dt * 1.2; const pl = this.fighters.find((f) => f.isPlayer); if (pl && !pl.dead && Math.hypot(pl.pos.x - p.o.position.x, pl.pos.z - p.o.position.z) < 0.9 && this.hooks.pickup?.(p.kind)) { this.scene.remove(p.o); return false; } if (p.t > 45) { this.scene.remove(p.o); return false; } return true; });
  }
  dropPickup(kind, at) { const o = this.items[{ medkit: 'Medkit', plate: 'Plate' }[kind] || 'Ammo_Box_Bullets'].clone(); o.position.set(at.x, 0.12, at.z); o.scale.setScalar(1.35); this.scene.add(o); this.pickups.push({ kind, o, t: rand(3) }); }
  clear() { for (const g of this.live) this.scene.remove(g.o); for (const p of this.pickups) this.scene.remove(p.o); this.live = []; this.pickups = []; this.clouds = []; this.fires = []; this.solids.smokes.length = 0; for (const b of this.arena.barrels) { b.gone = false; b.hp = 60; b.s.on = true; b.o.visible = true; } this.showBreach(null); const broke = this.walls.reset(), dug = terrain.reset(); if (dug) this.arena.mow(null); this.nav.bake(); if (broke || dug) { this.nav.findCover(); if (broke) bakeWalls(this.solids, { x0: -24, x1: 24, z0: -24, z1: 24 }); this.hooks.opened?.(null); } this.fx.pits.clear(); }
}
