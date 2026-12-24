import { V, clamp, rand, wrap } from '../math.js';
import { terrain } from '../ground.js';
import { MODERN } from './era.js';

// The bots inside a vehicle. The driver picks a flag, finds a road wide enough, keeps some distance and works the cannon; everyone
// else has a gun. They only use what a person can use: direction, aim, fire. Far from the camera hits are decided by dice.

const eye = V(), at = V(), dir = V();
const flat = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);

export class Crew {
  constructor(m) { this.m = m; this.to = { x: 0, z: 0 }; this.err = V(); this.guns = m.K.seats.map(() => ({ foe: null, look: 0, rest: 0, pull: 0, err: V(), errT: 0, beat: 0 })); this.start(); }
  start() { Object.assign(this, { goal: null, age: 0, think: rand(0.5), foe: null, since: 0, shots: 0, wait: 1, stuck: 0, back: 0, beat: 0, mend: false, pause: 0, there: 0, errT: 0, pull: 0, rest: 0 }); this.mark = { x: this.m.pos.x, z: this.m.pos.z }; for (const g of this.guns) g.foe = null; }
  get now() { return this.m.M.now; }
  get kind() { return this.m.K.tank ? 'tank' : 'jeep'; }

  update(dt) {
    const m = this.m, d = m.driver; if (d?.alive && !d.human) this.drive(d, dt); else if (!d) { m.I.mx = m.I.mz = 0; m.I.fire = m.I.mg = m.I.fix = false; }
    for (let i = 1; i < m.crew.length; i++) { const s = m.crew[i]; if (s?.alive && !s.human) this.gun(s, i, dt); }
  }
  /** Free view from this vehicle to a point, or to another vehicle. */
  sees(p, other = null) { const S = this.m.map.solids; S.skip = this.m; S.skip2 = other; const ok = S.clear(eye.copy(this.m.chest).setY(this.m.pos.y + (this.m.K.tank ? 2.3 : 1.6)), p, true); S.skip = S.skip2 = null; return ok; }

  /** Would the crew notice it? They look where the turret and the hull point; behind them only what is close, what fires, or what they already fight. */
  get hitter() { const b = this.m.by; return b?.ride || b; }
  notice(o, l) {
    const m = this.m, men = (o.K ? o.people : [o]).filter((s) => s.human); if (men.length && !m.K.air && !o.K?.air && !men.some((s) => m.M.fair(m.pos, s))) return false;
    if (m.far || o === this.foe || l < 20 || m.K.air || this.now - o.fired < 2 || (o === this.hitter && this.now - m.hot < 6) || (o.K && this.now - o.seen[m.side] < 1.5) || (!o.K && l < 90 && m.M.squads[m.side]?.some((q) => this.now - (q.facts?.get(o)?.t ?? -9) < 3))) return true; const a = Math.atan2(-(o.pos.x - m.pos.x), -(o.pos.z - m.pos.z)); return Math.abs(wrap(a - m.yaw)) < 1.1 || (m.K.tank && Math.abs(wrap(a - m.yaw - m.ty)) < 0.9);
  }

  // --- where to ------------------------------------------------------------------------------------------------------------
  choose(d) {
    const m = this.m, M = m.M, F = m.map.field, T = d.team, foe = 1 - T, mine = M.owned(T).length; let best = null, bs = -1e9;
    for (const f of M.flags) {
      if (M.rules?.op?.cut(f, T)) continue;                  // no bridge yet
      const busy = m.fleet.list.filter((o) => o !== m && o.side === T && o.brain.goal === f).length, want = f.owner !== T ? 2.6 : f.near[foe] ? 2.3 : -1.5 + Math.max(0, mine - 3) * 0.8;
      const s = want - F.far(f.wide[this.kind], m.pos.x, m.pos.z) / (m.K.tank ? 130 : 220) - busy * 1.3 + (M.humans.some((h) => h.alive && flat(f, h.pos) < 150) ? 1.1 : 0) + rand(0.8) + (f === this.goal ? 0.7 : 0) + (M.rules?.worth(f, T) || 0); if (s > bs) { bs = s; best = f; }
    } if (best !== this.goal) { this.goal = best; this.there = 0; } this.age = 0;
  }
  plan(d) {
    const m = this.m, M = m.M, K = m.K, g = this.goal; this.age += 0.7; if (!g || g.shut || this.age > 70 || (g.owner === d.team && !g.near[1 - d.team] && Math.abs(g.hold) >= 1 && this.there > (K.tank ? 8 : 3))) this.choose(d);
    if (!M.over && m.health < (K.tank ? 0.13 : 0.22) && M.now - m.hot < 2 && Math.random() < 0.3) { for (const s of m.people) if (!s.human) m.out(s); return; }
    // Repairs: at once when it is bad, and also for smaller damage when nobody is about. Never while somebody is shooting at them.
    const quiet = M.now - m.hot > 7 && !this.foe; if (!K.still && !K.air) { if (m.health < (K.tank ? 0.34 : 0.3) || (quiet && (m.health < 0.72 || m.parts.worn))) this.mend = true; else if (m.health > (quiet ? 0.97 : 0.82)) this.mend = false; }
    this.look(d);
  }
  /** Tanks first, then people on foot. */
  look(d) {
    const m = this.m, M = m.M, T = d.team; let best = null, bs = 1e9; if (!m.K.tank) return;
    for (const v of m.fleet.list) { if (v === m || !v.live || v.K.air || v.side !== 1 - T) continue; const l = flat(v.pos, m.pos) / (M.murk || 1), s = l * (v.K.tank ? 0.5 : 0.75) - (v === this.foe ? 12 : 0); if (l < 190 && s < bs && (!M.mist || l < M.dim(m.pos, v.pos, 190)) && this.notice(v, l) && (m.far || this.sees(v.chest, v))) { bs = s; best = v; } }
    const near = []; for (const e of M.armies[1 - T]) { if (!e.alive || e.hidden) continue; const l = flat(e.pos, m.pos) / (M.murk || 1); if (l < (e.human ? 100 : 120) && (!M.mist || l < M.dim(m.pos, e.pos, 120)) && this.notice(e, l)) near.push([l - (e === this.foe ? 10 : 0) - (e.cls === 'assault' ? 5 : 0), e]); }
    near.sort((a, b) => a[0] - b[0]); for (let i = 0, n = 0; i < near.length && n < 4; i++, n++) { if (near[i][0] >= bs) break; const e = near[i][1]; if (m.far || this.sees(e.chest, e.ride)) { best = e; break; } }
    if (best !== this.foe) { this.foe = best; this.since = this.now; this.shots = 0; this.wait = rand(0.6, 1.5) * (best?.human ? 1.5 : 1); this.errT = 0; }
  }

  drive(d, dt) {
    const m = this.m, K = m.K, I = m.I, M = m.M, F = m.map.field, p = m.pos; if ((this.think -= dt) < 0) { this.think = rand(0.5, 0.9); this.plan(d); if (!m.driver) return; } I.mx = I.mz = 0; I.fire = I.mg = I.fix = false; I.face = null; I.fwd = true; if (M.over) return;
    const G = this.goal, foe = this.foe, l = foe ? flat(foe.pos, p) : 999, calm = this.now - m.hot > 3.5, off = G ? flat(G, p) : 999; let go = !!G, push = 1;
    // Shells are coming down here: drive off, whatever else there is to do. Hit by somebody they cannot see: thick steel towards them.
    const P = M.perils?.near(p), H = this.hitter; if (P && !(go && off > 20 && !this.mend)) { const k = 1 / (flat(P, p) || 1); I.mx = (p.x - P.x) * k || 1; I.mz = (p.z - P.z) * k; go = false; }
    else if (K.tank && !foe && !this.mend && H?.pos && this.now - m.hot < 2.5 && flat(H.pos, p) < 130) { I.face = H.pos; go = false; }
    else if (M.now - (m.tended ?? -9) < 0.6 && calm && !(foe?.K?.tank)) go = false;
    else if (m.coming && calm && !foe) go = false;          // the others are still running to the door
    else if (this.mend) { if (calm && !(foe && l < 45 && this.sees(foe.chest, foe.K ? foe : foe.ride))) { go = false; I.fix = true; } else if (foe) { I.fwd = false; const k = 1 / (l || 1); I.mx = (p.x - foe.pos.x) * k; I.mz = (p.z - foe.pos.z) * k; go = false; } }
    else if (K.tank && foe?.K?.tank && l < 110) { this.pause += dt; go = this.pause > 7; if (this.pause > 10) this.pause = 0; if (!go) I.face = foe.pos; }        // tank against tank: stand, show the front, move on now and then
    else if (K.tank && foe && l < 24) { go = false; I.face = foe.pos; }
    if (m.mortar && K.tank && !this.mend && this.pound(d, dt, foe ? l : 999)) go = false;
    if (go && off < (K.tank ? 15 : 8)) { go = false; this.there += dt; if (K.tank && foe) I.face = foe.pos; if (!K.tank) this.arrive(d); } else if (go && K.tank && foe && l < 45) push = 0.55;
    if (this.back > 0) { this.back -= dt; I.fwd = false; const a = m.yaw + this.turn; I.mx = Math.sin(a); I.mz = Math.cos(a); }
    else if (go && m.map.waits?.(p, this.to)) go = false;      // a lift that is not here yet, or one we are riding
    else if (go && F.track(G.wide[this.kind], F.wide[this.kind], p, this.to, 10)) {
      let dx = this.to.x - p.x, dz = this.to.z - p.z; const r = Math.hypot(dx, dz) || 1; dx /= r; dz /= r; const fx = -Math.sin(m.yaw), fz = -Math.cos(m.yaw);
      for (const o of m.fleet.list) { if (o === m || o.state === 'gone' || o.K.air) continue; const x = o.pos.x - p.x, z = o.pos.z - p.z, ahead = x * fx + z * fz, side = x * -fz + z * fx; if (ahead > 0 && ahead < K.long + o.K.long + 4 && Math.abs(side) < K.wide + o.K.wide + 0.8) { const a = side >= 0 ? 0.8 : -0.8, c = Math.cos(a), s = Math.sin(a), q = dx; dx = q * c + dz * s; dz = -q * s + dz * c; push = Math.min(push, 0.6); break; } }
      for (const me of M.humans) if (me.alive && !me.ride && me.team === d.team) { const x = me.pos.x - p.x, z = me.pos.z - p.z, ahead = x * fx + z * fz; if (ahead > 0 && ahead < 9 && Math.abs(x * -fz + z * fx) < K.wide + 0.7) push = 0.12; }
      I.mx = dx * push; I.mz = dz * push;
    }
    // The engine roars and nothing moves.
    if ((this.beat += dt) > 1.3) { this.beat = 0; const gone = flat(this.mark, p); this.mark.x = p.x; this.mark.z = p.z; if (go && push > 0.3 && this.back <= 0 && gone < 0.7) { this.stuck++; this.back = rand(1.2, 2.2); this.turn = rand(-0.75, 0.75); if (this.stuck > 4 && M.away(p) > 110) { const o = F.roomy(this.to.x, this.to.z, F.wide[this.kind]); p.x = o.x; p.z = o.z; this.stuck = 0; this.back = 0; } } else if (gone > 4) this.stuck = 0; }
    if (K.tank) { if (this.now - (m.threat ?? -9) < 1.2 && Math.random() < dt * 1.6) m.toss() || m.veil(); if (!MODERN && !foe && H?.pos && this.now - m.hot < 2.5 && flat(H.pos, p) < 110 && Math.random() < dt * 0.35) { m.aim.copy(H.pos); m.toss(); } if (M.now - m.hot < 1.5 && m.health < 0.5 && Math.random() < dt * 0.6) m.veil(); this.shoot(d, dt, l); }
  }
  /** The tank with the mortar: with nobody close, it stops now and then and drops a bomb on a crowd round a place, or on a vehicle that stands still. */
  pound(d, dt, l) {
    const m = this.m, M = m.M, R = m.mortar, T = d.team; if (l < 55 || this.now - m.hot < 1.5) { this.bed = null; return false; }
    if (this.bed) { const w = this.bed; w.t -= dt; if (w.t < 0) { this.bed = null; return false; } if (Math.abs(m.v) < 0.5 && R.ready) { this.bed = null; const from = V(...m.K.mortar.at).applyMatrix4(m.hull), y = Math.atan2(-(w.x - from.x), -(w.z - from.z)); m.tube_ = { yaw: wrap(y - m.yaw), pitch: 1.1 }; R.shot(); m.fired = d.fired = this.now; m.fleet.missiles.shell(m, d, from, w, R.D, 2); this.poundT = rand(16, 30) * (1.5 - d.skill * 0.5); } return true; }
    if ((this.poundT = (this.poundT ?? rand(12, 25)) - dt) > 0) return false; this.poundT = rand(3, 6); if (!R.ready) return false; const [a, b] = R.D.range, ok = (q) => { const k = flat(q, m.pos); return k > a + 10 && k < b * 0.95 && !M.armies[T].some((s) => s.alive && flat(s.pos, q) < 16); }; let best = null, bs = 1.4;
    for (const f of M.flags) { const n = f.near[1 - T]; if (n < 2) continue; const men = M.armies[1 - T].filter((s) => s.alive && !s.hidden && !s.ride && flat(s.pos, f) < 26); if (!men.length) continue; const q = men[(Math.random() * men.length) | 0].pos, s = n * 0.6 + rand(0.8); if (s > bs && ok(q)) { bs = s; best = q; } }
    for (const o of m.fleet.list) if (o.live && !o.K.air && o.side === 1 - T && !o.hidden && Math.abs(o.v) < 1 && this.now - (o.seen?.[T] ?? -99) < 12 && ok(o.pos)) { const s = 1.6 + rand(0.8); if (s > bs) { bs = s; best = o.pos; } }
    if (best) { const k = flat(best, m.pos) * (0.015 + 0.03 * (1 - d.skill)); this.bed = { x: best.x + rand(-k, k), z: best.z + rand(-k, k), t: 8 }; } return !!best;
  }
  /** A jeep is there: whoever has no gun to stay with gets out. */
  arrive(d) {
    const m = this.m, M = m.M, T = d.team; for (let i = 2; i < m.crew.length; i++) if (m.crew[i] && !m.crew[i].human) m.out(m.crew[i]); const g = this.goal; if (this.there > 20 && g.near[1 - T] && !m.crew.some((s) => s?.human)) for (const s of m.people) m.out(s); else if (this.there > 2 && Math.random() < 0.004 && !m.crew[1]?.human) { for (const s of m.people) if (!s.human) m.out(s); }
    if (M.now - m.hot < 1 && m.health < 0.4 && Math.random() < 0.03) for (const s of m.people) if (!s.human) m.out(s);
  }

  // --- the cannon ------------------------------------------------------------------------------------------------------------
  shoot(d, dt, l) {
    const m = this.m, I = m.I, M = m.M, foe = this.foe, G = m.cannon; if (m.K.aa && this.sky(d, dt)) return; if (!foe || (foe.K ? !foe.live : !foe.alive || foe.hidden)) { this.foe = null; const b = this.hitter, hit = b?.pos && this.now - m.hot < 5, a = hit ? Math.atan2(-(b.pos.x - m.pos.x), -(b.pos.z - m.pos.z)) : m.yaw + Math.sin(this.now * 0.35 + m.i) * 0.9; m.aim.set(m.pos.x - Math.sin(a) * 40, m.pos.y + 1.8, m.pos.z - Math.cos(a) * 40); return; }
    this.wait -= dt; if (m.K.aa && this.sky(d, dt)) return; if (m.far) { this.dice(d, foe, G, l); return; }
    const tank = !!foe.K, man = !tank && foe.human, full = G.ready; if ((this.errT -= dt) < 0) { this.errT = rand(0.9, 1.7); const k = l * (0.014 + 0.026 * (1 - d.skill)) * (this.shots ? 1 : 1.7) * (man || (tank && foe.driver?.human) ? 1.35 : 1) + 0.15; this.err.set(rand(-k, k), rand(-k, k) * 0.16, rand(-k, k)); }
    at.copy(foe.pos).setY(foe.pos.y + (tank ? 1.15 : full ? 0.35 : 1.1)).addScaledVector(foe.vel, l / (full ? G.D.speed : 270)).addScaledVector(this.err, full ? 1 : 0.6); m.aim.copy(at);
    if (m.aimed && full && this.wait < 0 && l > 7) { if (M.armies[d.team].some((s) => s.alive && s.ride !== m && flat(s.pos, at) < 6.5)) { this.wait = rand(0.4, 0.9); } else if (this.sees(at.setY(at.y + 0.5), tank ? foe : foe.ride)) { I.fire = true; this.shots++; this.wait = rand(0.2, 0.8); this.errT = 0; } else this.wait = 0.5; }
    if (tank && m.coax?.D.guided && l > 30 && l < 560 && m.coax.ready && Math.random() < dt * (foe.K.tank || foe.K.boat ? 0.45 : 0.1)) { I.mg = true; I.mark = foe; }
    if (tank && m.coax?.D.salvo && m.aimed && l > 25 && l < 220 && m.coax.ammo === m.coax.mag && m.coax.load <= 0 && Math.random() < dt * 0.4) I.mg = true;
    if (!tank && !m.coax?.D.salvo && !m.coax?.D.guided && !full && Math.abs(m.off) < 0.05 && this.now - this.since > 0.8) { if (this.pull > 0) { this.pull -= dt; I.mg = true; if (this.pull <= 0) this.rest = rand(0.4, 1.1); } else if ((this.rest -= dt) < 0) this.pull = rand(0.4, 1); }
  }
  /** An anti-aircraft tank looks up first: the nearest enemy aircraft, aimed ahead of it, fired at in bursts. */
  sky(d, dt) {
    const m = this.m, I = m.I, G = m.cannon; if ((this.look_ = (this.look_ || 0) - dt) < 0) { this.look_ = 0.5; this.air = null; let bs = 480; for (const o of m.fleet.list) if (o.K.air && o.shown && o.side === 1 - d.team) { const l = m.pos.distanceTo(o.pos); if (l < bs) { bs = l; this.air = o; } } }
    const e = this.air; if (!e?.shown) return false; const l = m.pos.distanceTo(e.pos); let t = l / G.D.speed; for (let i = 0; i < 2; i++) { at.copy(e.pos).addScaledVector(e.vel, t); t = m.pos.distanceTo(at) / G.D.speed; }
    if ((this.errT -= dt) < 0) { this.errT = rand(0.6, 1.2); const k = l * (0.01 + 0.022 * (1 - d.skill)) + 1; this.err.set(rand(-k, k), rand(-k, k) * 0.5, rand(-k, k)); } m.aim.copy(at).add(this.err);
    const P = m.coax; if (P?.D.salvo && P.ammo === P.mag && P.load <= 0 && Math.abs(m.off) < 0.2 && l > 60 && l < 520 && Math.random() < dt * (0.3 + 0.4 * d.skill)) I.mg = true;      // the missiles, now and then
    if (Math.abs(m.off) < 0.08 && l < 460 && G.ready) { if (this.pull > 0) { this.pull -= dt; I.fire = true; if (this.pull <= 0) this.rest = rand(0.4, 1.2); } else if ((this.rest -= dt) < 0) this.pull = rand(0.8, 1.8); } return true;
  }
  /** Nobody is watching: no shells in the air, only what they would have done. */
  dice(d, foe, G, l) {
    const m = this.m, M = m.M; if (this.wait > 0 || !G.ready) return; G.shot(); this.wait = rand(0.3, 1.4); this.shots++; d.fired = this.now; m.seen[1 - d.team] = this.now; dir.copy(foe.pos).sub(m.pos).normalize();
    if (foe.K) { if (Math.random() < 0.3 + 0.35 * d.skill) foe.struck(dir, G.D, d); } else for (const e of [...M.armies[1 - d.team]]) if (e.alive && !e.hidden && flat(e.pos, foe.pos) < 4.5 && Math.random() < 0.36) M.hurt(e, rand(60, 170), d, { id: G.D.id, zone: 'blast' });
  }

  // --- machine guns ------------------------------------------------------------------------------------------------------------
  gun(s, i, dt) {
    const m = this.m, M = m.M, g = this.guns[i], w = m.mounts[i], S = m.K.seats[i], R = S.range || (S.role === 'ride' ? 38 : 56); w.fire = false; if (M.over) return;
    if ((g.look -= dt) < 0) {
      g.look = rand(0.3, 0.55); let best = null, bd = R; for (const e of M.armies[1 - s.team]) { if (!e.alive || e.hidden) continue; const l = flat(e.pos, m.pos) * (e === g.foe ? 0.8 : 1) + (e.human ? 4 : 0); if (l < bd && l > 2 && (!M.mist || m.K.air || l < M.dim(m.pos, e.pos, bd)) && (!e.human || m.K.air || e.ride?.K.air || M.fair(m.pos, e)) && (m.far || this.sees(e.chest, e.ride))) { bd = l; best = e; } } const A = S.sky || m.K.still ? S.sky || 165 : m.K.air ? 105 : 78; for (const v of m.fleet.list) { if (!v.K.air || !v.shown || v.side !== 1 - s.team) continue; const l = flat(v.pos, m.pos); if (l < A && (m.K.still || l < bd + 25) && (m.K.air || m.far || this.sees(v.pos))) { const k = (m.K.still ? l * 0.2 : l) - (v === g.foe ? 8 : 0); if (k < bd) { bd = k; best = v; } } } if (best !== g.foe) { g.rest = rand(0.3, 0.8); g.errT = 0; } g.foe = best; s.foe = best;
      if (best && m.far) { s.fired = this.now; if (best.K) { if (Math.random() < 0.1 + 0.2 * s.skill) best.hurt(rand(12, m.K.still ? 46 : 24), s, { id: m.arms[i]?.D.id || s.gun.id }); } else if (Math.random() < 0.06 + s.skill * 0.07) M.hurt(best, rand(25, 60), s, { id: (S.arm && m.arms[i].D.id) || s.gun.id, zone: 'body' }); }
    }
    const e = g.foe; if (!e?.alive) { const a = m.yaw + Math.sin(this.now * 0.5 + i * 2) * 1.3 + (i === 2 ? -0.6 : 0); w.at.set(w.p.x - Math.sin(a) * 20, w.p.y, w.p.z - Math.cos(a) * 20); return; } if (m.far) return;
    const l = flat(e.pos, w.p), D = m.arms[i]?.D || s.gun; if ((g.errT -= dt) < 0) { g.errT = rand(0.3, 0.6); const k = l * (0.02 + 0.035 * (1 - s.skill)) * (1 + Math.min(1, Math.abs(m.v) / 8)) * (e.human ? 1.3 : 1) * (e.K ? 1.25 : 1) + 0.08; g.err.set(rand(-k, k), rand(-k, k) * 0.4, rand(-k, k)); }
    w.at.copy(e.chest).addScaledVector(e.vel, ((e.K ? w.p.distanceTo(e.chest) : l) / (D.speed || 250)) * (e.K ? 1.04 : 0.9)).add(g.err); if (g.pull > 0) { g.pull -= dt; if (D.mode === 'semi') { if ((g.beat -= dt) < 0) { g.beat = (60 / D.rpm) * rand(1.2, 2); w.fire = true; } } else w.fire = true; if (g.pull <= 0) g.rest = rand(0.35, 0.9); } else if ((g.rest -= dt) < 0) g.pull = rand(0.4, 1.1);
  }
}
