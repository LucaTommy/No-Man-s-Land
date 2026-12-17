import { V, clamp, clamp01, lerp, wrap, rand, pick } from './math.js';
import { THROWABLES, CHARGE } from './combat.js';

/** What each soldier carries and how they like to fight. `range` is [comfortable minimum, maximum] in metres. */
export const KITS = {
  rifle: { label: 'Rifleman', gun: 'rifle_ak47_akm', skin: 2, hp: 100, range: [8, 15], burst: [3, 5], pause: [0.25, 0.6], aim: 1, frag: 1 },
  flanker: { label: 'Flanker', gun: 'smg_hk_mp5a3', skin: 3, hp: 85, range: [4, 10], burst: [4, 8], pause: [0.2, 0.45], aim: 0.9, smoke: 1, stun: 1, speed: 1.06 },
  breacher: { label: 'Breacher', gun: 'sg_remington_870_tact', skin: 1, hp: 110, armour: 50, range: [2.5, 6.5], burst: [1, 1], pause: [0.05, 0.2], aim: 0.9, stun: 1, charge: 1, speed: 1.03 },
  gunner: { label: 'Gunner', gun: 'lmg_m249_saw', skin: 1, hp: 110, armour: 100, range: [9, 17], burst: [9, 16], pause: [0.4, 0.8], aim: 0.75, molotov: 1 },
  sniper: { label: 'Marksman', gun: 'sniper_ai_awm', skin: 2, hp: 75, range: [13, 25], burst: [1, 1], pause: [0.6, 1.1], aim: 1.5, smoke: 1 },
};
const EYE = 1.5, dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** Shared knowledge and orders: where the player was last seen, who flanks, who holds, who may shoot. */
export class Squad {
  constructor(world, player) { Object.assign(this, { world, player, nav: world.nav, bots: [] }); this.reset(); }
  reset() { this.contact = null; this.hint = null; this.mode = 'calm'; this.tokens = new Set(); this.orderT = 0; this.nadeT = 5; this.breachT = 6; this.smokeT = 0; this.sayT = 0; this.camp = { p: V(), t: 0 }; this.searched = []; this.since = this.world.time; for (const c of this.nav.cover) c.seenAt = -99; }
  /** calm: at their posts. search: going over the yard in pairs. fight: they know where you are. */
  go(mode) {
    this.mode = mode; this.since = this.world.time; if (mode === 'search') this.pair(); for (const b of this.alive) { b.post = null; if (b.plan && b.plan.kind !== 'evade' && (mode !== 'fight' || ['search', 'patrol'].includes(b.plan.kind))) b.drop(); }
  }
  /** Two by two, whoever is close together: one leads, the other stays behind and watches their back. */
  pair() {
    const left = [...this.alive]; for (const b of left) b.lead = null; while (left.length > 1) { const a = left.shift(); left.sort((p, q) => dist(p.f.pos, a.f.pos) - dist(q.f.pos, a.f.pos)); if (dist(left[0].f.pos, a.f.pos) < 16) left.shift().lead = a; }
  }
  /** Nothing found: everybody walks back to something worth guarding, and after a while they go looking again. */
  standDown() {
    this.contact = null; this.hint = null; this.go('calm'); pick(this.alive)?.say('He got away. Back to your posts!', true);
    const P = this.posts?.() || [], free = this.nav.cover.filter((c) => !c.user); if (!P.length) return;
    this.alive.forEach((b, i) => { const at = P[(i >> 1) % P.length]; let best = null, bd = 1e9; for (const c of free) { const d = Math.abs(dist(c, at) - 2.5) + (this.alive.some((o) => o.post && dist(o.post, c) < 2.5) ? 8 : 0); if (d < bd) { bd = d; best = c; } } b.post = best; });
  }
  get alive() { return this.bots.filter((b) => !b.f.dead); }

  /** Someone has eyes on the player (or was shot by them, which is less exact). */
  report(pos, vel, by, exact = true) {
    const fresh = !this.contact || this.world.time - this.contact.t > 4;
    this.contact = { pos: exact ? pos.clone() : pos.clone().add(V(rand(-1.5, 1.5), 0, rand(-1.5, 1.5))), vel: vel.clone(), t: this.world.time, by }; this.searched.length = 0;
    if (fresh) { this.go('fight'); this.orderT = 0; by?.say(exact ? 'Contact!' : 'Taking fire!', true); }
  }
  hear(pos, radius, isPlayer) {
    if (!isPlayer) return; let near = null, d = radius; for (const b of this.alive) { const q = dist(b.f.pos, pos); if (q < d) { d = q; near = b; } } if (!near) return;
    if (this.contact && this.world.time - this.contact.t < 1) return;
    const err = clamp(d * 0.16, 0.5, 4.5), p = pos.clone().add(V(rand(-err, err), 0, rand(-err, err)));
    if (this.contact) { this.contact.pos.copy(p); this.contact.vel.set(0, 0, 0); this.contact.t = Math.max(this.contact.t, this.world.time - 2.6); this.searched.length = 0; }
    else { this.hint = p; if (this.mode === 'calm') { near.say('What was that?', true); this.go('search'); } else this.since = this.world.time; }
  }
  /** Best guess of where the player is now. */
  get threat() { const c = this.contact; if (!c) return this.hint; const age = Math.min(0.7, this.world.time - c.t); return V(c.pos.x + c.vel.x * age, 0, c.pos.z + c.vel.z * age); }
  get age() { return this.contact ? this.world.time - this.contact.t : 99; }

  token(b) { if (this.tokens.has(b)) return true; const max = this.alive.length > 5 ? 3 : 2; if (this.tokens.size >= max) return false; this.tokens.add(b); return true; }

  update(dt) {
    const alive = this.alive, t = this.world.time, e = this.player.f;
    if (e.exposed > 0 && !e.dead) { const R = e.def.noise || 45; let near = null, d = R; for (const b of alive) { const q = dist(b.f.pos, e.pos); if (q < d) { d = q; near = b; } } if (near) this.report(e.pos, e.vel, near); }       // a loud shot gives you away, like it does them
    const T = this.threat; this.nadeT -= dt; this.breachT -= dt; this.smokeT -= dt; this.sayT -= dt; for (const b of this.tokens) if (b.f.dead || !b.wantsFire) this.tokens.delete(b);
    if (T) this.nav.expose(T);
    if (this.mode === 'fight' && this.age > 7) { pick(alive)?.say('Lost him. Search in pairs!', true); this.go('search'); }
    if (this.mode === 'search' && t - this.since > 40 && alive.length) this.standDown();
    if (this.mode === 'calm' && t - this.since > 20 && alive.length && !e.dead) { const r = () => rand(-9, 9); this.hint = V(clamp(e.pos.x + r(), -22, 22), 0, clamp(e.pos.z + r(), -22, 22)); pick(alive).say('Sweep the yard again!', true); this.go('search'); }
    if (this.contact) { if (dist(this.contact.pos, this.camp.p) > 2.6) { this.camp.p.copy(this.contact.pos); this.camp.t = t; } }
    if ((this.orderT -= dt) > 0 || this.mode !== 'fight' || !T) return; this.orderT = 1.3;

    // Split into a base of fire and a flanking element. Fast, short-range soldiers go round; the rest keep the player busy.
    const fit = alive.filter((b) => b.f.hp > 40), want = fit.length < 2 ? 0 : Math.ceil(fit.length / 3), score = (b) => (b.order === 'flank' ? 3 : 0) + { flanker: 4, breacher: 3, rifle: 1, gunner: -3, sniper: -5 }[b.kind] - dist(b.f.pos, T) * 0.05;
    const flank = new Set([...fit].sort((a, b) => score(b) - score(a)).slice(0, want).filter((b) => b.kind !== 'sniper')), camping = t - this.camp.t > 6, weak = this.player.f.reloading || this.player.f.stun > 0;
    for (const b of alive) {
      let o = flank.has(b) ? 'flank' : 'hold'; if (b.kind === 'breacher' && (weak || camping || dist(b.f.pos, T) < 8)) o = 'push'; if (alive.length === 1 && b.f.hp > 50 && camping && b.kind !== 'sniper') o = 'push'; if (b.f.hp < 35 && !b.healed) o = 'retreat';
      if (o !== b.order) { b.order = o; if (o === 'push' || o === 'retreat' || (o === 'flank' && b.plan?.kind === 'cover' && !b.sees)) b.plan = null; if (o === 'flank') b.say('Flanking!'); if (o === 'push') b.say('Moving in!'); if (o === 'retreat') b.say("I'm hit!"); }
    }
    this.mid = alive.filter((b) => !flank.has(b)).reduce((a, b) => a.add(b.f.pos), V()).divideScalar(Math.max(1, alive.length - flank.size));
  }

  /** Scores hiding places for one soldier: safe from the threat, right distance, short walk, spread out, and at a new angle for flankers. */
  findCover(b, order) {
    const T = this.threat; if (!T) return null; const nav = this.nav, S = this.world.solids, P = b.f.pos, [r0, r1] = b.kit.range, press = b.press * 2.5;
    const ideal = order === 'retreat' ? 19 : order === 'flank' ? Math.max(4.5, r0 + 1.5) : Math.max(3.5, (r0 + r1) / 2 - press), reach = order === 'flank' ? 34 : order === 'retreat' ? 24 : 18, eye = V(T.x, EYE, T.z), list = [];
    const base = this.mid ? Math.atan2(this.mid.x - T.x, this.mid.z - T.z) : 0;
    for (const c of nav.cover) {
      if ((c.user && c.user !== b && !c.user.f.dead) || c === b.lastSpot) continue; const me = dist(P, c); if (me > reach) continue; const dx = T.x - c.x, dz = T.z - c.z, d = Math.hypot(dx, dz);
      if (d < 3 || (c.pit ? d < 6 : (dx * c.nx + dz * c.nz) / d > -0.25)) continue;                                     // the obstacle has to stand between us
      let s = -me * (order === 'flank' ? 0.1 : 0.4) - Math.abs(d - ideal) * 0.55 + rand(1);
      if (order === 'flank') s += Math.abs(wrap(Math.atan2(c.x - T.x, c.z - T.z) - base)) * 3.6;
      for (const o of this.bots) if (o !== b && !o.f.dead) { const q = dist(o.goal || o.f.pos, c); if (q < 3) s -= (3 - q) * 1.6; }
      if (this.world.inFire(c, 1)) s -= 20; list.push([s, c]);
    }
    list.sort((a, c) => c[0] - a[0]); let best = null, bs = -1e9, paths = 0;
    for (const [s0, c] of list.slice(0, 26)) {
      if (paths >= 4) break; if (s0 < bs) break; if (S.clear(eye, V(c.x, c.pit ? c.y + 0.75 : 0.7, c.z)) || (!c.low && S.clear(eye, V(c.x, 1.45, c.z)))) continue;
      const peek = this.peek(c, T); let s = s0 + (peek ? 0 : order === 'retreat' ? 2 : -6); if (order === 'retreat' && c.low) s -= 2; if (s < bs) continue;
      const path = nav.path(P.x, P.z, c.x, c.z, order === 'hold' ? 1 : 3.5); paths++; if (!path) continue; s -= (path.cost - dist(P, c)) * 0.12; if (s > bs) { bs = s; best = { spot: c, peek, path }; }
    }
    return best;
  }
  /** Where to lean out to see the threat: straight up behind low cover, or a side-step at a corner. */
  peek(c, T) {
    const S = this.world.solids, chest = V(T.x, 1.15, T.z); if (c.low && S.clear(V(c.x, (c.y || 0) + 1.42, c.z), chest)) return { x: c.x, z: c.z };
    for (const k of [0.7, -0.7, 1.1, -1.1, 1.5, -1.5]) { const x = c.x - c.nz * k + c.nx * 0.1, z = c.z + c.nx * k + c.nz * 0.1; if (this.nav.walkable(x, z) && S.clear(V(x, 1.38, z), chest)) return { x, z }; }
    return null;
  }
  /** Next hiding place nobody has looked into, fanning out from the last known position. */
  searchSpot(b) {
    const T = this.threat || V(), t = this.world.time; let best = null, bs = -1e9; const r = 8 + Math.min(18, (t - this.since) * 0.6);
    for (const c of this.nav.cover) { const d = dist(c, T); if (d > r) continue; let s = -d * 0.35 - dist(c, b.f.pos) * 0.12 + rand(2.5) - (t - c.seenAt < 18 ? 7 : 0); for (const q of this.searched) if (dist(q, c) < 3.5) s -= 6; if (s > bs) { bs = s; best = c; } }
    if (best) { this.searched.push(best); if (this.searched.length > 26) this.searched.splice(0, 13); } return best;
  }
  /** A wall between us and them that is worth going through: { at, spot, path, safe }, or null when the door is just as good. */
  breachSpot(b, T) {
    const W = this.world, S = W.solids, P = b.f.pos, list = [], direct = this.nav.path(P.x, P.z, T.x, T.z), camping = this.world.time - this.camp.t > 5;
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * 6.2832, dx = Math.cos(a), dz = Math.sin(a), h = S.ray(T.x, 0.9, T.z, dx, 0, dz, 7.5); if (!h || !h.box.wall?.tall || h.box.h < 2 || h.distance < 1.2) continue;
      const w = h.box.wall, at = W.spotOn(w, W.walls.local(w, { x: T.x + dx * h.distance, z: T.z + dz * h.distance }).u, -Math.sign(h.nx * w.s + h.nz * w.c) || 1), spot = { x: at.p.x + at.n.x * 0.58, z: at.p.z + at.n.z * 0.58 };
      if (!this.nav.walkable(spot.x, spot.z) || !this.nav.walkable(at.p.x - at.n.x * 1.1, at.p.z - at.n.z * 1.1) || list.some((o) => dist(o.spot, spot) < 1)) continue; list.push({ at, spot, d: dist(spot, P) + h.distance * 1.4 });
    }
    list.sort((p, q) => p.d - q.d);
    for (const o of list.slice(0, 3)) {
      const path = this.nav.path(P.x, P.z, o.spot.x, o.spot.z, 2.5); if (!path || path.cost > 26) continue; if (direct && direct.cost < path.cost + dist(o.spot, T) + (camping ? -4 : 5)) continue;
      const { w, u, side, n } = o.at; let safe = null, bs = 1e9; for (const k of [2.6, -2.6, 3.4, -3.4, 2, -2]) for (const out of [0.75, 1.6]) { const q = W.walls.point(w, u + k, 0, side * out); if (!this.nav.walkable(q.x, q.z) || !S.clear(V(o.spot.x, 0.9, o.spot.z), V(q.x, 0.9, q.z))) continue; const s = Math.abs(Math.abs(k) - 2.8) + out + (S.clear(V(T.x, EYE, T.z), V(q.x, 1, q.z)) ? 5 : 0); if (s < bs) { bs = s; safe = { x: q.x, z: q.z }; } }
      if (safe) return { ...o, path, safe, n };
    }
    return null;
  }
  /** A charge went off. Yours: whoever is near shouts. Theirs: everybody close goes through with the one who set it. */
  breached(g) {
    if (g.by.team !== 0) { for (const b of this.alive) if (b.f !== g.by && dist(b.f.pos, g.p) < 9 && b.kind !== 'sniper' && b.f.hp > 40 && b.plan?.kind !== 'push') { b.order = 'push'; b.drop(); break; } this.orderT = 2.5; return; }
    let near = null, d = 16; for (const b of this.alive) { const q = dist(b.f.pos, g.p); if (q < d) { d = q; near = b; } } near?.say('They blew the wall!', true);
  }
  /** Is throwing at `p` worth it, and safe for friends? */
  safeThrow(b, p, r) { return !this.alive.some((o) => dist(o.f.pos, p) < r) && this.world.arc(b.f.hands.target('toss', 'L').pos, p).ok; }
}

/** One soldier. Senses, picks a plan, then turns the plan into the same inputs the player has. */
export class Bot {
  constructor(squad, fighter, kind) { this.squad = squad; this.world = squad.world; this.setup(fighter, kind); }
  setup(f, kind) {
    const K = (this.kit = KITS[kind]); this.f = f; this.kind = kind; f.ai = this; f.max = f.hp = K.hp; f.armour = f.armourMax = K.armour || 0; f.speed = K.speed || 1; f.turn = 13; f.turnMax = 7.5; f.spreadMul = 0.8; f.team = 1;
    this.bag = { frag: K.frag || 0, smoke: K.smoke || 0, stun: K.stun || 0, molotov: K.molotov || 0 }; this.charges = K.charge || 0; this.planted = null;
    this.plan = null; this.goal = null; this.spot = null; this.lastSpot = null; this.order = 'hold'; this.sees = false; this.aware = 0; this.seenT = 0; this.senseT = rand(0.1); this.thinkT = rand(0.3); this.react = 0; this.healed = false; this.press = 0; this.wantsFire = false;
    this.aim = f.aimPoint.clone(); this.err = 1.6; this.phase = rand(9); this.lead = this.post = this.corner = null; this.burst = 0; this.pause = 0; this.charge = 0; this.stuck = 0; this.seenNade = new Map(); this.text = ''; this.textT = 0; this.strafe = pick([-1, 1]);
    f.onHurt = (n, dir, by) => { if (by?.isPlayer) { this.squad.report(by.pos, by.vel, this, this.sees); this.aware = 1; } this.err = Math.min(1.8, this.err + 0.5); if (this.plan?.kind === 'cover' && this.plan.step === 'peek') this.plan.t = Math.min(this.plan.t, 0.12); else if (!this.plan || ['search', 'patrol'].includes(this.plan.kind)) this.plan = null; };
    f.onNear = (by) => { if (by.isPlayer && this.squad.age > 1.5) this.squad.report(by.pos, by.vel, this, false); };
    f.onStun = () => { this.drop(); this.say('Agh!', true); };
  }
  /** Looks into every hiding place in view, and at anybody lying on the ground. */
  lookOver() {
    const f = this.f, S = this.world.solids, t = this.world.time, eye = f.head; this.corner = null; let near = 8;
    for (const c of this.squad.nav.cover) {
      const dx = c.x - f.pos.x, dz = c.z - f.pos.z, d = Math.hypot(dx, dz); if (d > 9 || t - c.seenAt < 12) continue; const off = Math.abs(wrap(Math.atan2(-dx, -dz) - f.yaw));
      if ((off < 0.85 || d < 1.5) && S.clear(eye, V(c.x, (c.y || 0) + 0.8, c.z), true)) { c.seenAt = t; continue; } if (d < near && d > 1.2 && this.way !== undefined && Math.abs(wrap(Math.atan2(-dx, -dz) - this.way)) < 1.7) { near = d; this.corner = c; }
    }
    for (const o of this.world.fighters) if (o.dead && o.team === f.team && !o.missed && o.ragdoll) { const p = o.ragdoll.p.H.x; if (dist(p, f.pos) < 11 && Math.abs(wrap(Math.atan2(-(p.x - f.pos.x), -(p.z - f.pos.z)) - f.yaw)) < 1.2 && S.clear(eye, V(p.x, p.y + 0.4, p.z), true)) { o.missed = true; this.squad.hint = V(p.x, 0, p.z); this.say('Man down! Look around!', true); this.squad.go('search'); return; } }
  }
  say(text, loud = false) { if (!loud && this.squad.sayT > 0) return; this.squad.sayT = 1.4; this.text = text; this.textT = 1.9; this.world.heard(this.f, 'voice', text); if (loud && /Contact/.test(text)) this.world.audio.play('enemy_alert', { at: this.f.pos }); }
  drop() { if (this.spot) this.spot.user = null; this.spot = null; this.plan = null; this.goal = null; this.wantsFire = false; }
  set(plan) { this.drop(); this.plan = plan; if (plan.spot) { this.spot = plan.spot; plan.spot.user = this; } this.goal = plan.spot || plan.to || null; }
  get label() { const p = this.plan; return this.f.stun > 0 ? 'Stunned' : !p ? 'Thinking' : { cover: { move: this.order === 'flank' ? 'Flanking' : 'Moving to cover', hide: this.f.reloading ? 'Reloading' : 'In cover', peek: 'Firing' }[p.step], push: 'Pushing', search: 'Searching', patrol: 'Patrolling', evade: 'Evading', breach: { move: 'Going for the wall', set: 'Setting a charge', back: 'Waiting for the blast' }[p.step], retreat: p.step === 'heal' ? 'Patching up' : 'Falling back' }[p.kind]; }

  sense(dt) {
    const f = this.f, e = this.squad.player.f; this.senseT -= dt; if (this.senseT > 0) { if (this.sees) this.seenT += dt; return; } this.senseT += 0.09;
    const d = dist(f.pos, e.pos), off = Math.abs(wrap(Math.atan2(-(e.pos.x - f.pos.x), -(e.pos.z - f.pos.z)) - f.yaw)), fov = this.squad.mode === 'fight' ? 1.75 : 1.05;
    const can = !e.dead && f.stun <= 0 && d < 34 && (off < fov || d < 2.5) && (this.world.solids.clear(f.head, e.head, true) || this.world.solids.clear(f.head, e.chest, true));
    if (can) {
      this.aware = Math.min(1, this.aware + 0.09 * (this.squad.mode === 'fight' ? 9 : lerp(6, 1.1, clamp01(d / 24)) * (e.crouching ? 0.55 : 1) * (e.sprinting ? 1.5 : 1)));
      if (this.aware >= 1) { if (!this.sees) { this.sees = true; this.seenT = 0; this.react = rand(0.22, 0.42); this.err = Math.max(this.err, 0.9 + d * 0.045); } this.squad.report(e.pos, e.vel, this); }
    } else { this.sees = false; this.aware = Math.max(0, this.aware - 0.09 * 0.35); }
  }

  /** Things that beat any plan: live grenades and fire. */
  hazard() {
    const f = this.f, W = this.world; if (this.plan?.kind === 'evade' && this.plan.path.length) return true; let from = null, r = 0;
    for (const g of W.live) {
      const R = g.type === 'frag' ? g.T.r + 0.6 : g.type === 'molotov' ? 3 : 0; if (!R || dist(g.land, f.pos) > R) continue;
      if (!this.seenNade.has(g)) this.seenNade.set(g, W.time + rand(0.25, 0.5)); if (W.time > this.seenNade.get(g)) { from = g.type === 'frag' && g.rest ? g.p : g.land; r = R; }
    }
    if (!from && this.plan?.kind !== 'breach') for (const g of W.live) {                                     // a charge on this side of the wall: not a place to stand
      if (g.type !== 'charge' || g.by === f || dist(g.p, f.pos) > 3.2 || !W.solids.clear(f.head, g.p.clone().addScaledVector(g.at.n, 0.15))) continue; if (!this.seenNade.has(g)) this.seenNade.set(g, W.time + rand(0.3, 0.7)); if (W.time > this.seenNade.get(g)) { from = g.land; r = 3.6; }
    }
    const fire = W.inFire(f.pos, 0.35); if (fire) { from = fire; r = fire.r + 0.8; } if (!from) return false;
    let best = null, bs = -1e9; const eye = V(from.x, 0.4, from.z);
    for (let i = 0; i < 26; i++) { const a = rand(6.28), d = rand(1.5, r + 2.5), x = f.pos.x + Math.cos(a) * d, z = f.pos.z + Math.sin(a) * d; if (!this.squad.nav.walkable(x, z) || W.inFire({ x, z }, 0.4)) continue; const q = Math.hypot(x - from.x, z - from.z), hid = !W.solids.clear(eye, V(x, 0.9, z)), s = Math.min(q, r + 1) * 1.4 + (hid ? 5 : 0) - d * 0.7; if (s > bs) { bs = s; best = { x, z }; } }
    const path = best && this.squad.nav.path(f.pos.x, f.pos.z, best.x, best.z); if (!path) return false; this.set({ kind: 'evade', path, to: best, t: 1.6 }); this.say(fire ? 'Fire! Move!' : 'Grenade!', true); return true;
  }

  think() {
    const f = this.f, Q = this.squad, T = Q.threat, p = this.plan; if (f.stun > 0) return; if (this.hazard()) return;
    if (p && p.kind === 'evade' && p.path.length) return;
    if (Q.mode !== 'fight') {
      this.lookOver(); if (p && !(p.kind === 'search' && p.tail && p.t < 0.2)) return; const L = this.lead;
      if (Q.mode === 'search' && L && !L.f.dead) {                          // second of a pair: a few steps behind, facing the other way
        const y = L.f.yaw, s = this.strafe * 0.8; for (const [k, side] of [[1.9, s], [1.9, -s], [1.3, 0], [0, 1.2], [0, -1.2]]) { const x = L.f.pos.x + Math.sin(y) * k + Math.cos(y) * side, z = L.f.pos.z + Math.cos(y) * k - Math.sin(y) * side; if (!Q.nav.walkable(x, z)) continue; const path = dist(f.pos, { x, z }) > 0.7 ? Q.nav.path(f.pos.x, f.pos.z, x, z) : []; if (path) { this.set({ kind: 'search', tail: L, path, to: { x, z }, t: rand(0.9, 1.3) }); return; } }
      }
      if (p) return; if (Q.mode === 'calm' && this.post) { const o = { x: this.post.x + rand(-2.5, 2.5), z: this.post.z + rand(-2.5, 2.5) }, c = Q.nav.walkable(o.x, o.z) ? o : this.post, path = Q.nav.path(f.pos.x, f.pos.z, c.x, c.z); if (path) this.set({ kind: 'patrol', path, to: c, t: 22, look: rand(2.5, 5) }); return; }
      if (Q.mode === 'calm') { const c = pick(Q.nav.cover), path = Q.nav.path(f.pos.x, f.pos.z, c.x, c.z); if (path) this.set({ kind: 'patrol', path, to: c, t: 25 }); return; }
      const c = Q.searchSpot(this), path = c && Q.nav.path(f.pos.x, f.pos.z, c.x, c.z); if (path) this.set({ kind: 'search', path, to: c, t: 16 }); return;
    }
    if (!T) return; const d = dist(f.pos, T);
    if (p?.kind === 'breach') return;
    if (this.charges && Q.breachT <= 0 && Q.age < 9 && !this.sees && !f.action && !f.swap && f.hp > 35 && d < 20) { Q.breachT = 1.5; const o = Q.breachSpot(this, T); if (o) { Q.breachT = 14; this.set({ kind: 'breach', step: 'move', t: 11, to: o.spot, ...o, spot: null }); this.goal = o.spot; this.say('Going through the wall!', true); return; } }
    if (!f.action && !f.swap && this.useThrowable(T, d)) return;
    if (p?.kind === 'cover' && p.step !== 'move') {                       // is this position still any good?
      const open = Q.age < 1.2 && p.step === 'hide' && this.world.solids.clear(V(T.x, EYE, T.z), V(f.pos.x, f.pos.y + 0.7, f.pos.z)); p.bad = open ? (p.bad || 0) + 1 : 0;
      if (p.bad > 1) { this.say('They see me!'); this.lastSpot = p.spot; this.plan = null; } else if (p.peeks >= 3 || p.blind >= 2) { if (p.blind >= 2) this.press = Math.min(3, this.press + 1); this.lastSpot = p.spot; this.plan = null; }
    }
    if (this.order === 'push' && p?.kind !== 'push' && !f.reloading) { const path = Q.nav.path(f.pos.x, f.pos.z, T.x, T.z, 1.2); if (path) { this.set({ kind: 'push', path, to: T.clone(), t: 7, re: 0.6 }); return; } }
    if (this.plan) return;
    const order = this.order === 'push' ? 'hold' : this.order, c = Q.findCover(this, order);
    if (c) { if (order === 'retreat') this.set({ kind: 'retreat', step: 'move', t: 9, ...c }); else { this.set({ kind: 'cover', step: 'move', t: 10, peeks: 0, blind: 0, ...c }); if (order === 'flank') this.screen(c.path, T); } return; }
    const path = Q.nav.path(f.pos.x, f.pos.z, T.x, T.z, 2); if (path) this.set({ kind: 'push', path, to: T.clone(), t: 4, re: 0.6 });
  }

  /** Smoke off a flanking run that has to cross open ground. */
  screen(path, T) {
    const Q = this.squad; if (Q.smokeT > 0) return; let bad = 0, mid = null, a = this.f.pos; for (const b of path) { const n = Math.ceil(dist(a, b)); for (let i = 1; i <= n; i++) { const x = lerp(a.x, b.x, i / n), z = lerp(a.z, b.z, i / n), k = Q.nav.idx(x, z); if (k >= 0 && Q.nav.seen[k]) { bad++; if (!mid && bad > 1) mid = V(x, 0, z); } } a = b; }
    if (bad < 4 || !mid) return; const w = Q.alive.find((b) => b.bag.smoke && !b.f.action && !b.f.swap && dist(b.f.pos, mid) < 16); if (!w) return; mid.lerp(T, 0.22); Q.smokeT = 16; w.bag.smoke--; w.say('Smoke out!', true); w.throwAt('smoke', mid);
  }
  useThrowable(T, d) {
    const Q = this.squad, f = this.f; if (Q.nadeT > 0 || d < 6 || d > 17 || Q.age > 6 || this.plan?.kind === 'evade') return false; if (d < 8 && !this.bag.stun && !this.bag.molotov) return false; const still = this.world.time - Q.camp.t, hidden = !this.sees && Q.age > 0.8;
    const type = this.bag.stun && (this.order === 'push' || this.order === 'flank') && d < 11 ? 'stun' : this.bag.molotov && still > 4 ? 'molotov' : this.bag.frag && (still > 3 || hidden) ? 'frag' : null;
    if (!type || (this.plan?.step === 'peek' && this.sees) || !Q.safeThrow(this, T, THROWABLES[type].r * (type === 'stun' ? 0.5 : 1) + 1)) return false;
    this.bag[type]--; Q.nadeT = rand(8, 12); this.say({ frag: 'Frag out!', stun: 'Stun out!', molotov: 'Burn him out!' }[type], true); this.throwAt(type, T.clone().add(V(rand(-0.7, 0.7), 0, rand(-0.7, 0.7)))); return true;
  }
  throwAt(type, p) { this.face = p.clone().setY(1.3); this.f.toss(type, (from) => {
    const P = this.f.pos, r = type === 'stun' ? 3 : type === 'smoke' ? 0 : THROWABLES[type].r + 1.4, d = dist(P, p); if (d < r) { const k = d > 0.1 ? r / d : 1; p.x = P.x + (p.x - P.x) * k; p.z = P.z + (p.z - P.z) * k; }       // came closer while the pin was out: throw it further
    this.world.throwItem(type, this.f, from, p);
  }); }

  follow(path, dt) {
    const f = this.f; while (path.length && dist(path[0], f.pos) < (path.length > 1 ? 0.4 : 0.18)) path.shift(); if (!path.length) return null;
    let x = path[0].x - f.pos.x, z = path[0].z - f.pos.z, l = Math.hypot(x, z); x /= l; z /= l;
    for (const o of this.squad.bots) if (o !== this && !o.f.dead) { const ox = f.pos.x - o.f.pos.x, oz = f.pos.z - o.f.pos.z, q = Math.hypot(ox, oz); if (q < 1.1 && q > 0.01) { x += (ox / q) * (1.1 - q) * 0.9; z += (oz / q) * (1.1 - q) * 0.9; } }
    this.stuck = f.vel.length() < 0.5 ? this.stuck + dt : 0; if (this.stuck > 0.7) { this.stuck = 0; const e = path[path.length - 1], n = this.squad.nav.path(f.pos.x, f.pos.z, e.x, e.z); if (n) path.splice(0, path.length, ...n); else this.plan = null; }
    l = Math.hypot(x, z) || 1; const slow = path.length === 1 ? clamp(dist(path[0], f.pos) * 2.2, 0.3, 1) : 1; return { x: (x / l) * slow, z: (z / l) * slow };
  }

  update(dt) {
    const f = this.f, Q = this.squad, e = Q.player.f, I = { mx: 0, mz: 0, slot: -1, at: this.aim }; this.textT -= dt; if (f.dead) return;
    f.alert = Q.mode !== 'calm'; this.sense(dt); this.thinkT -= dt; if (this.thinkT <= 0) { this.thinkT = rand(0.14, 0.24); this.think(); }
    // Nobody stands around: stuck on one job for too long, go and look.
    const T = Q.threat; this.idle = f.vel.length() < 0.25 && !this.sees && !f.action && f.stun <= 0 ? (this.idle || 0) + dt : 0;
    if (this.idle > 6 && Q.mode === 'fight' && T) { this.idle = 0; const n = Q.nav.path(f.pos.x, f.pos.z, T.x, T.z, 1.2), s = this.spot; if (n) { this.set({ kind: 'push', path: n, to: T.clone(), t: 6, re: 0.6 }); this.lastSpot = s; } else this.drop(); }
    const p = this.plan; let mv = null, wantFire = false, sprint = false, crouch = false, walk = 1; this.react -= dt; if (p) p.t -= dt;

    if (p && f.stun <= 0) switch (p.kind) {
      case 'patrol': case 'search': {
        mv = this.follow(p.path, dt); walk = p.kind === 'patrol' ? 0.42 : 0.62; if (p.tail && !p.path.length) walk = 0; if (p.tail && mv && dist(f.pos, p.tail.f.pos) > 4) walk = 0.95; if (!mv && !p.tail) { p.look = (p.look ?? 1.6) - dt; if (p.look <= 0) this.plan = null; } if (p.t < 0) this.plan = null; if (this.sees) this.plan = null; break;
      }
      case 'evade': mv = this.follow(p.path, dt); sprint = true; if (!mv || p.t < 0) this.plan = null; break;
      case 'breach': {
        if (p.step === 'move') {
          mv = this.follow(p.path, dt); sprint = dist(f.pos, p.to) > 1.5; if (this.sees && T && dist(f.pos, T) < this.kit.range[1]) { this.plan = null; break; }
          if (!mv) { if (!f.action && f.plant(p.at, () => { this.charges--; this.planted = this.world.stick(f, p.at, CHARGE.fuse); p.step = 'back'; p.t = CHARGE.fuse + 1.5; p.path = [p.safe]; this.say('Charge set!', true); })) { p.step = 'set'; p.t = 2; } } else if (p.t < 0 || (T && dist(T, p.at.p) > 11)) this.plan = null;
        } else if (p.step === 'set') { if (!f.planting) this.plan = null; }
        else { if (!f.planting) { mv = this.follow(p.path, dt); sprint = !!mv; crouch = !mv; } if (!this.world.live.includes(this.planted)) { this.planted = null; this.order = 'push'; const n = T && Q.nav.path(f.pos.x, f.pos.z, T.x, T.z); this.say('Go, go, go!', true); if (n) this.set({ kind: 'push', path: n, to: T.clone(), t: 7, re: 0.6 }); else this.plan = null; } else if (p.t < 0) this.plan = null; } break;
      }
      case 'push': {
        const d = T ? dist(f.pos, T) : 0; p.re -= dt; if (p.re < 0 && T) { p.re = 0.6; const n = Q.nav.path(f.pos.x, f.pos.z, T.x, T.z, 1.2); if (n) p.path = n; }
        if (this.sees && d < this.kit.range[1]) { wantFire = true; if (d > this.kit.range[0]) { mv = this.follow(p.path, dt); walk = 0.8; } else { const a = f.yaw + (Math.PI / 2) * this.strafe; mv = { x: -Math.sin(a), z: -Math.cos(a) }; walk = 0.6; if (Math.random() < dt * 0.8 || !Q.nav.walkable(f.pos.x + mv.x * 0.6, f.pos.z + mv.z * 0.6)) this.strafe *= -1; } }
        else { mv = this.follow(p.path, dt); sprint = d > 6; } if (p.t < 0 || f.gun.ammo === 0 || f.suppress > 1.1 || !mv) this.plan = null; break;
      }
      case 'retreat': {
        if (p.step === 'move') { mv = this.follow(p.path, dt); sprint = true; if (!mv) { p.step = 'heal'; p.t = 2.8; this.say('Patching up!'); } else if (p.t < 0) this.plan = null; }
        else { crouch = true; if (this.sees && Q.age < 0.3) wantFire = true; if (p.t < 0) { f.hp = Math.min(f.max, f.hp + 45); this.healed = true; this.order = 'hold'; this.world.audio.play('heal', { at: f.pos }); this.plan = null; } } break;
      }
      case 'cover': {
        if (p.step === 'move') {
          const left = p.path.length ? dist(f.pos, p.spot) : 0; mv = this.follow(p.path, dt); wantFire = this.sees && left < 6 && f.suppress < 0.7 && this.seenT > 0.2; sprint = !wantFire && left > 2.2;
          if (!mv) { p.step = 'hide'; p.t = rand(0.35, 0.9); } else if (p.t < 0) this.plan = null;
        } else if (p.step === 'hide') {
          crouch = true; if (dist(f.pos, p.spot) > 0.22) { mv = this.follow([{ x: p.spot.x, z: p.spot.z }], dt); crouch = p.spot.low; }
          if (!f.action && (f.gun.ammo < f.def.mag * 0.35 || (Q.age > 2.5 && f.gun.ammo < f.def.mag * 0.8))) { I.reload = true; if (f.def.mag > 5) this.say('Reloading!'); }
          if (p.t - f.suppress * 0.6 < 0 && !f.action) { if (!p.peek) { p.blind++; p.t = 0.8; p.peek = Q.peek(p.spot, T); } else if (Q.token(this)) { p.step = 'peek'; p.t = rand(1.1, 2.3) + (this.kind === 'gunner' ? 1.2 : 0) + (this.kind === 'sniper' ? 1.6 : 0); p.saw = false; p.peek = Q.peek(p.spot, T) || p.peek; this.burst = 0; } else p.t = 0.25; }
        } else {
          if (dist(f.pos, p.peek) > 0.16) mv = this.follow([{ x: p.peek.x, z: p.peek.z }], dt); if (this.sees) p.saw = true; wantFire = this.sees || (Q.age < 2.6 && Q.age > 0.25 && this.kind !== 'sniper' && f.gun.ammo > f.def.mag * 0.3);
          if (p.t < 0 || f.suppress > 1.05 || f.gun.ammo === 0 || f.action) { if (p.saw) { p.peeks++; p.blind = 0; this.press = Math.max(0, this.press - 1); } else p.blind++; p.step = 'hide'; p.t = rand(0.5, 1.2); this.wantsFire = false; }
        } break;
      }
    }
    if (mv && sprint && this.sees && p.kind === 'cover' && Q.age < 0.2 && f.gun.ammo > 0 && this.seenT > 1.2 && dist(f.pos, e.pos) < 7) { sprint = false; wantFire = true; }     // too close to just run
    this.wantsFire = wantFire || (p?.kind === 'cover' && p.step === 'peek');

    // Where to look: the player if visible, else the last known position, else the way ahead.
    let look; const t = this.world.time, d = dist(f.pos, e.pos);
    if (f.throwing && this.face) look = this.face; else if (p?.kind === 'breach' && p.step !== 'move') look = f.planting || p.step === 'set' ? p.at.p.clone() : V(p.at.p.x, 1.2, p.at.p.z);
    else if (this.sees) {
      const lead = clamp(d / 60, 0, 0.3); look = V(e.pos.x + e.vel.x * lead, lerp(e.chest.y, e.head.y, this.kind === 'sniper' ? 0.5 : 0.12), e.pos.z + e.vel.z * lead);
      const floor = (0.1 + d * 0.014 + e.vel.length() * 0.045 + f.suppress * 0.35 + f.vel.length() * 0.06) / this.kit.aim; this.err = Math.max(floor, this.err - dt * 1.5 * this.kit.aim); const k = t * 1.9 + this.phase; look.x += Math.sin(k) * this.err; look.z += Math.cos(k * 1.27) * this.err; look.y += Math.sin(k * 0.8) * this.err * 0.35;
    } else if (p?.tail && Q.mode === 'search') { const a = p.tail.f.yaw + Math.PI * 0.8 * this.strafe + Math.sin(t * 1.1 + this.phase) * 0.6; look = V(f.pos.x - Math.sin(a) * 6, 1.3, f.pos.z - Math.cos(a) * 6); }        // watching their back
    else if (Q.mode === 'search' && mv && this.corner) look = V(this.corner.x, 1.1, this.corner.z);                          // slicing the next corner
    else if (mv && (sprint || Q.age > 4 || !T)) look = V(f.pos.x + mv.x * 6, 1.3, f.pos.z + mv.z * 6);
    else if (T && Q.mode === 'fight') look = V(T.x, 1.3, T.z);
    else { const a = (this.sweep ??= f.yaw) + Math.sin(t * 1.5 + this.phase) * 1.1; look = V(f.pos.x - Math.sin(a) * 6, 1.3, f.pos.z - Math.cos(a) * 6); } if (mv) this.sweep = this.way = Math.atan2(-mv.x, -mv.z);
    this.aim.lerp(look, 1 - Math.exp(-(this.sees ? 10 : 7) * dt)); I.at = this.aim;

    // Trigger discipline: reaction time, bursts, and never through a friend.
    this.pause -= dt; let fire = wantFire && this.react <= 0 && !f.action && f.gun.ammo > 0 && Math.abs(wrap(Math.atan2(-(this.aim.x - f.pos.x), -(this.aim.z - f.pos.z)) - f.yaw)) < 0.16 && d < this.kit.range[1] + 10;
    if (fire && this.squad.bots.some((o) => { if (o === this || o.f.dead) return false; const ox = o.f.pos.x - f.pos.x, oz = o.f.pos.z - f.pos.z, s = -Math.sin(f.yaw), c = -Math.cos(f.yaw), a = ox * s + oz * c; return a > 0.3 && a < d && Math.abs(ox * c - oz * s) < 0.55; })) fire = false;
    this.laser = 0;
    if (this.kind === 'sniper') { I.aim = wantFire; if (fire && f.canFire()) { this.charge += dt; this.laser = clamp01(this.charge / 1.05); if (this.charge > 1.05) { this.charge = 0; I.pulled = I.fire = true; } } else this.charge = Math.max(0, this.charge - dt * 2); }
    else if (fire && this.pause <= 0) {
      if (this.burst <= 0) { this.burst = Math.round(rand(...this.kit.burst)); this.shots0 = f.stats.shots; } I.aim = d > 6 && !sprint; I.fire = true; if (f.def.mode !== 'auto') I.pulled = f.canFire();
      if (f.stats.shots - this.shots0 >= this.burst) { this.burst = 0; this.pause = rand(...this.kit.pause); I.fire = false; }
    } else I.aim = wantFire && d > 6;
    if (mv) { I.mx = mv.x * walk; I.mz = mv.z * walk; } I.sprint = sprint && !!mv; I.crouch = crouch; f.update(dt, I);
  }
}
