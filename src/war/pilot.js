import { V, clamp, rand, wrap, pick } from '../math.js';
import { Crew } from './crew.js';

// The bots in the sky. Fighters go for planes and shoot up the ground when there are none, attack planes look for tanks, bombers fly a
// straight line over a flag. They steer, aim and fire exactly like you: a direction, the throttle, the triggers.

const at = V(), u = V(), flat = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);
/** Where to aim so that a round of that speed meets a plane. */
export function lead(p, e, speed, out) { let t = p.distanceTo(e.pos) / speed; for (let i = 0; i < 2; i++) { out.copy(e.pos).addScaledVector(e.vel, t); t = p.distanceTo(out) / speed; } return out; }

export class Pilot extends Crew {
  start() { super.start(); Object.assign(this, { mode: 'patrol', foe: null, spot: null, t: 0, next: 0, dodge: 0, side: 1, dry: 0, errT: 0, calm: rand(0.3, 1), low: false, done: 0 }); }
  update(dt) {
    const m = this.m; for (let i = 1; i < m.crew.length; i++) { const s = m.crew[i]; if (s?.alive && !s.human) this.gun(s, i, dt); }
    const d = m.driver, I = m.I; if (!d) { I.way = m.yaw + 0.5; I.gas = I.wheel = 0; I.fire = I.mg = I.drop = I.low = false; for (const s of m.people) if (!s.human && Math.random() < dt * 0.4) m.swap(s, 0); return; } if (d.human || !d.alive) return;
    I.fire = I.mg = I.drop = I.flare = I.low = false; I.wheel = I.gas = 0; I.mx = I.mz = 0; if (m.M.over) { I.way = m.yaw + 0.4; return; } if ((this.next -= dt) < 0) { this.next = rand(0.3, 0.5); this.decide(d); } this.t += dt; this.calm -= dt; this[this.mode](d, dt); this.apart();
    if (m.flare?.ready && this.now - (m.threat ?? -9) > 0.4 && this.now - m.threat < 2.5 && this.now - (this.flared ?? -9) > 3) { this.flared = this.now; if (Math.random() < 0.45 + 0.45 * d.skill) I.flare = true; }      // a missile is coming
  }
  head(p) { this.m.I.way = Math.atan2(-(p.x - this.m.pos.x), -(p.z - this.m.pos.z)); }
  set(mode) { if (this.mode !== mode) { this.mode = mode; this.t = 0; } }
  /** Nobody flies into a friend. */
  apart() { const m = this.m; for (const o of m.fleet.list) if (o !== m && o.K.air && o.shown && o.side === m.side) { const d = flat(o.pos, m.pos); if (d < 17 && d > 0.1) { const a = wrap(Math.atan2(-(o.pos.x - m.pos.x), -(o.pos.z - m.pos.z)) - m.yaw); if (Math.abs(a) < 1.6) { m.I.wheel = a > 0 ? -0.7 : 0.7; return; } } } }
  error(d, l, e) { if (this.errT < this.now) { this.errT = this.now + rand(0.35, 0.8); const k = l * (0.016 + 0.042 * (1 - d.skill)) * (e?.human ? 1.5 : 1) + 0.3; this.err.set(rand(-k, k), rand(-k, k) * 0.35, rand(-k, k)); } return this.err; }

  decide(d) {
    const m = this.m, M = m.M, T = d.team, K = m.K, L = m.fleet.list; if (M.rules?.grounded) { this.foe = this.spot = null; if (this.mode !== 'home') this.set('home'); return; } if (this.mode === 'home') { if (m.health < 0.85 && this.t < 40) return; this.set('patrol'); } if (m.health < 0.34 && this.mode !== 'home') { this.set('home'); this.foe = this.spot = null; return; }
    const planes = L.filter((v) => v.K.air && v.shown && v.side === 1 - T); this.tail = planes.find((v) => v.K.job !== 'bomber' && flat(v.pos, m.pos) < 85 && Math.abs(wrap(Math.atan2(-(m.pos.x - v.pos.x), -(m.pos.z - v.pos.z)) - v.yaw)) < 0.3 && Math.abs(wrap(v.yaw - m.yaw)) < 1.3) || null;
    if (this.tail && this.dodge < this.now && K.job !== 'bomber' && Math.random() < 0.35 + 0.4 * d.skill) { this.dodge = this.now + rand(1, 2.1); this.side = Math.random() < 0.5 ? -1 : 1; this.again = this.dodge + rand(1.5, 4); if (K.load.roll && m.rack.ready && Math.random() < 0.6) this.flip = true; }
    if (this.mode === 'extend') { if (this.t < this.long) return; this.set('patrol'); }
    if (K.job === 'fighter') {
      if (this.foe?.shown && this.mode === 'hunt' && flat(this.foe.pos, m.pos) < 300 && Math.random() < 0.94) return; let best = null, bs = 420; for (const v of planes) { const s = flat(v.pos, m.pos) - (v.K.job === 'bomber' ? 60 : v.K.job === 'attack' ? 40 : 0) + L.filter((o) => o !== m && o.brain.foe === v).length * 90 - (v === this.foe ? 50 : 0); if (s < bs) { bs = s; best = v; } } if (best) { if (best !== this.foe) this.calm = rand(0.3, 1.1); this.foe = best; this.spot = null; this.set('hunt'); return; } this.foe = null;
    }
    if (K.job === 'bomber') { if (this.mode === 'bomb' && this.spot) return; const f = M.flags.map((g) => [g, g.near[1 - T] * 1.2 + (g.owner === 1 - T ? 2 : 0) - g.near[T] * 0.8 - flat(g, m.pos) / 260 + rand(1.5) - (g === this.old ? 2 : 0)]).sort((a, b) => b[1] - a[1])[0][0]; if (m.rack.left > 4 && flat(f, m.pos) > 90) { this.spot = f; this.old = f; this.set('bomb'); } return; }
    if (this.mode === 'strafe' && this.spot && (this.spot.K ? this.spot.live && this.spot.side !== null : this.spot.alive) && this.t < 16) return; const list = [];
    for (const v of L) if (!v.K.air && v.live && v.side === 1 - T) { const l = flat(v.pos, m.pos); if (l < 380) list.push([v, l / 60 - (v.K.tank ? (K.job === 'attack' ? 5 : -1) : v.K.still ? 1 : 2.2) + rand(2)]); } for (const e of M.armies[1 - T]) if (e.alive && !e.hidden && !e.ride) { const l = flat(e.pos, m.pos); if (l < 300) list.push([e, l / 60 + rand(3) + (K.job === 'attack' ? 1 : 0)]); }
    list.sort((a, b) => a[1] - b[1]); if (list.length) { this.spot = list[0][0]; this.low = Math.random() < 0.65; this.set('strafe'); } else this.spot = null;
  }
  away(t) { this.long = t; this.set('extend'); this.spot = null; }

  patrol(d) { const m = this.m, g = (this.goal ||= pick(m.M.flags)); this.head(g); if (flat(g, m.pos) < 45) this.goal = pick(m.M.flags.filter((f) => f !== g)); }
  home(d) { const m = this.m, B = m.M.bases[d.team], l = flat(B, m.pos); if (l > 75) this.head(B); else m.I.way = Math.atan2(-(B.x - m.pos.x), -(B.z - m.pos.z)) + 1.5; m.I.gas = l > 120 ? 1 : -1; }
  extend() { const I = this.m.I; I.way = this.m.yaw; I.gas = 1; }
  evade(d) { const m = this.m, I = m.I; I.wheel = this.side; I.gas = Math.sin(this.now * 2) > 0 ? -1 : 1; I.low = this.side > 0; if (this.flip) { I.mg = true; this.flip = false; } }

  hunt(d, dt) {
    const m = this.m, I = m.I, e = this.foe; if (this.dodge > this.now) return this.evade(d); if (!e?.shown) { this.foe = null; return this.patrol(d); }
    const l = flat(e.pos, m.pos), D = m.gun.D; lead(m.pos, e, D.speed, at); this.head(at); I.gas = l > 75 ? 1 : l < 26 ? -1 : 0; m.aim.copy(at).add(this.error(d, l, e)); if (l < 9) { this.away(1.6); return; }
    const on = Math.abs(wrap(I.way - m.yaw)) < 0.15; this.dry = on && l < 120 ? 0 : this.dry + dt; if (m.rack.D.seek && on && l > 40 && l < 240 && m.rack.ready && Math.random() < dt * (0.2 + 0.35 * d.skill)) I.mg = true; if (this.dry > 8) { this.dry = 0; this.away(rand(1.6, 2.8)); return; } if (on && l < 115 && this.calm < 0) { if (this.burst(dt)) this.fire(d, e, dt); }
  }
  burst(dt) { if ((this.pull = (this.pull || 0) - dt) > 0) return true; if (this.pull < -rand(0.25, 0.8)) this.pull = rand(0.5, 1.3); return false; }
  fire(d, e, dt) { const m = this.m; m.I.fire = true; if (!m.far || (this.dice_ = (this.dice_ || 0) - dt) > 0) return; this.dice_ = m.K.heli ? 0.8 : 0.35; if (Math.random() > 0.2 + 0.35 * d.skill) return; if (e.K) e.K.tank ? 0 : e.hurt(e.K.air ? rand(16, 40) : rand(15, 35), d, { id: m.K.guns }); else m.M.hurt(e, rand(30, 80), d, { id: m.K.guns, zone: 'body' }); }

  strafe(d, dt) {
    const m = this.m, I = m.I, e = this.spot, K = m.K, R = m.rack; if (this.dodge > this.now) return this.evade(d); if (!e) return this.patrol(d); const l = flat(e.pos, m.pos); this.head(e.pos); const off = Math.abs(wrap(I.way - m.yaw)); I.low = this.low && l < 190 && l > 40;
    if ((l < 34 && off < 1) || (l < 60 && off > 1.1)) { this.away(rand(2.6, 4.2)); return; } m.aim.copy(e.pos).addScaledVector(e.vel || u.set(0, 0, 0), l / 260).add(this.error(d, l, e)); m.aim.y = e.pos.y + 0.8; if (K.siren && I.low) I.gas = 1;
    if (off < 0.2 && l < 135 && this.calm < 0 && this.burst(dt) && !e.K?.tank) this.fire(d, e, dt); const D = K.load;
    if (!D.roll && !D.bomb && off < 0.07 && l < 125 && l > 45 && R.ready && (e.K || D.rocket) && (this.beat -= dt) < 0) { this.beat = rand(0, 0.5); I.mg = true; if (m.far && e.K && Math.random() < 0.3 + 0.3 * d.skill) e.struck(u.copy(e.pos).sub(m.pos).normalize(), D, d); }
    if (m.bay?.ready && (e.K?.boat ? e.reach(m.sight) < 3 : flat(m.sight, e.pos) < 7 + 4 * (1 - d.skill))) I.drop = true;
  }
  bomb(d) {
    const m = this.m, I = m.I, g = this.spot; if (!g) return this.patrol(d); const l = flat(g, m.pos); this.head(g); const off = Math.abs(wrap(I.way - m.yaw)); if (l < 60 && off > 1.2) { this.away(6); return; }
    if (this.going || (flat(m.sight, g) < 24 && off < 0.5)) { this.going = true; I.way = m.yaw; I.mg = true; if (!m.rack.left || m.rack.left <= m.rack.D.n - 8) { this.going = false; this.away(8); } }
  }
}

/** A helicopter crew: it stands off from what it hunts, circles, shoots in bursts and keeps its rockets for vehicles. */
export class Rotor extends Pilot {
  decide(d) {
    const m = this.m, T = d.team, M = m.M; if (m.health < 0.35 && this.mode !== 'home') { this.set('home'); this.spot = null; return; } if (this.mode === 'home') { if (m.health < 0.9 && this.t < 45) return; this.set('patrol'); }
    if (this.spot && this.mode === 'attack' && (this.spot.K ? this.spot.live && this.spot.side !== null : this.spot.alive) && this.t < 25) return; let best = null, bs = 1e9;
    for (const v of m.fleet.list) if (!v.K.air && v.live && v.side === 1 - T) { const s = flat(v.pos, m.pos) - (v.K.tank ? 80 : 30) + rand(30); if (s < bs && s < 300) { bs = s; best = v; } }
    for (const e of M.armies[1 - T]) if (e.alive && !e.hidden && !e.ride) { const s = flat(e.pos, m.pos) + rand(40); if (s < bs && s < 230) { bs = s; best = e; } }
    if (best) { if (best !== this.spot) { this.orbit = Math.random() < 0.5 ? -1 : 1; this.calm = rand(0.4, 1.2); } this.spot = best; this.set('attack'); } else { this.spot = null; this.set('patrol'); }
  }
  move(x, z, k) { const l = Math.hypot(x, z) || 1; this.m.I.mx = (x / l) * k; this.m.I.mz = (z / l) * k; }
  patrol(d) { const m = this.m, g = (this.goal ||= pick(m.M.flags)); this.head(g); const l = flat(g, m.pos); if (l > 50) this.move(g.x - m.pos.x, g.z - m.pos.z, 1); else this.goal = pick(m.M.flags.filter((f) => f !== g)); }
  home(d) { const m = this.m, B = m.M.bases[d.team], l = flat(B, m.pos); this.head(B); if (l > 40) this.move(B.x - m.pos.x, B.z - m.pos.z, 1); }
  attack(d, dt) {
    const m = this.m, I = m.I, e = this.spot; if (!e || (e.K ? !e.live : !e.alive)) { this.spot = null; return this.patrol(d); } const l = flat(e.pos, m.pos), want = e.K?.tank ? 100 : 75, dx = e.pos.x - m.pos.x, dz = e.pos.z - m.pos.z;
    this.head(e.pos); const k = l > want + 15 ? 1 : l < want - 25 ? -0.7 : 0; I.mx = (dx / l) * k - (dz / l) * this.orbit * 0.5; I.mz = (dz / l) * k + (dx / l) * this.orbit * 0.5; I.low = !e.K && l < 140;
    if ((this.flip_ = (this.flip_ ?? rand(3, 7)) - dt) < 0) { this.flip_ = rand(3, 7); this.orbit = -this.orbit; }
    m.aim.copy(e.pos).addScaledVector(e.vel || u.set(0, 0, 0), l / 330).addScaledVector(this.error(d, l, e), 1.8); m.aim.y = e.pos.y + 0.8; const off = Math.abs(wrap(I.way - m.yaw));
    if (off < 0.45 && l < 150 && this.calm < 0 && this.burst(dt) && !e.K?.tank) this.fire(d, e, dt);
    if (e.K && off < 0.1 && l < 170 && l > 30 && m.rack.ready && (this.beat -= dt) < 0) { this.beat = rand(0.2, 0.9); I.mg = true; if (m.far && Math.random() < 0.3 + 0.3 * d.skill) e.struck(u.copy(e.pos).sub(m.pos).normalize(), m.K.load, d); }
  }
}

/** Who mans an anti-aircraft gun. Planes first, then whoever is stupid enough to stand in front of it. */
export class Gunner extends Crew { update(dt) { const s = this.m.crew[0]; if (s?.alive && !s.human) this.gun(s, 0, dt); } }
