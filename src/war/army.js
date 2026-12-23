import { V, clamp, clamp01, lerp, rand, pick } from '../math.js';
import { ARMIES, CLASSES, ORDER, SQUADS, SIZE, TEAM, NAMES, gunOfId } from './guns.js';
import { MODERN } from './era.js';
import { MAP } from './maps/index.js';

// The battle itself: two armies of 32, their squads, the flags, the points and the clock. Nothing in this file draws anything,
// so a server can run it one day. Soldiers far from the camera only exist here; the ones close to it borrow a real body.

export const VOTE = 36, ROUND = 20 * 60, GRACE = 30, BLEED = 16, LAST = 6;      // a round in seconds; time to take a flag back once you have none; time lying wounded
const PACE = MAP.pace || [0.77, 1.22], EDGE = [1.05, 1];                                     // the east is easier to hold, so the west gets its reserves sooner
const REACH = 17, NEAR = 54, FAR = 68;                       // size of a flag's zone; where a soldier gets a body, and loses it

export class Soldier {
  constructor(match, team, squad, slot, id) {
    Object.assign(this, { match, team, squad, slot, id }); this.name = NAMES[team][id % NAMES[team].length]; this.cls = ORDER[[0, 1, 2, 3, 0][slot % 5]]; this.pos = V(); this.vel = V(); this.eye = V(); this.yaw = 0; this.human = false; this.f = null; this.ride = null; this.seat = 0; this.rockets = 0; this.hp = 100; this.state = 'dead'; this.t = rand(0.5, 4); this.kills = this.deaths = this.score = 0;
    this.roll(); this.tick = rand(0.3); this.look = rand(0.5); this.aim = null; this.burst = 0; this.cool = 0; this.seen = 0; this.calls = 0;
  }
  /** Who this one is: pushers have nerve, others do not; some shoot well, some love grenades. */
  roll() { const c = this.cls; this.nerve = clamp(rand(0.25, 1.05) + { assault: 0.22, medic: 0, support: -0.05, scout: -0.3 }[c], 0.05, 1.15); this.skill = clamp(rand(0.25, 0.9) + (c === 'scout' ? 0.15 : 0), 0, 1); this.bomber = rand(); if (this.steve) { this.skill = 1; this.nerve = 0.8; this.bomber = 0.9; } this.frags = CLASSES[c].frags; this.smokes = CLASSES[c].smokes; }
  get gun() { return gunOfId(CLASSES[this.cls].gun[this.team]); }
  get alive() { return this.state === 'alive'; }
  get dead() { return this.state !== 'alive'; }
  get person() { return this.human; }
  /** Inside, behind steel: cannot be seen or hit. */
  get hidden() { return !!this.ride && !!this.ride.K.seats[this.seat].shut; }
  get chest() { if (this.ride) return this.eye.set(this.pos.x, this.pos.y + (this.ride.K.seats[this.seat].sit ? 0.78 : 1.3), this.pos.z); return this.f && !this.f.dead ? this.f.chest : this.eye.set(this.pos.x, this.pos.y + 1.2, this.pos.z); }
  get flash() { return this.match.now - this.fired < 1.6; }
}

export class Squad {
  constructor(match, team, i) { Object.assign(this, { match, team, i, name: SQUADS[i], men: [], goal: null, via: null, style: 'push', t: rand(2), order: null }); }
  get leader() { const L = this.men.filter((s) => s.human && !s.ride?.K.air); return L.find((s) => s.alive) || L[0] || null; }
  get alive() { return this.men.filter((s) => s.alive); }
}

export class Match {
  /** `map` gives heights, ways and cover; `on` is told what happens: { kill, down, revive, flag, over, start, radio, spawn }. */
  constructor(map, places, bases, on = {}) {
    Object.assign(this, { map, field: map.field, on }); this.now = 0; this.eyes = [V()]; this.humans = []; this.round = 0;
    this.flags = places.map((p) => ({ ...p, owner: -1, hold: 0, near: [0, 0], flow: null, doors: [] })); this.bases = bases.map((b, i) => ({ ...b, id: i ? 'US' : 'GE', owner: i, base: true }));
    this.squads = [0, 1].map((t) => SQUADS.map((_, i) => new Squad(this, t, i))); this.armies = [0, 1].map((t) => [...Array(SIZE)].map((_, i) => { const q = this.squads[t][Math.floor(i / TEAM)], s = new Soldier(this, t, q, i % TEAM, i); q.men.push(s); return s; })); this.all = this.armies.flat();
  }
  /** Works out the quickest way to every flag, and to a few spots beside it for going round. */
  scout() { for (const g of [...this.flags, ...this.bases]) { const o = this.field.open(g.x, g.z, 12); g.flow = this.field.flow(o.x, o.z); if (g.base) continue; const a0 = rand(6.28); for (let i = 0; i < 3; i++) { const a = a0 + i * 2.094, q = this.field.open(g.x + Math.cos(a) * 46, g.z + Math.sin(a) * 46, 12); if (q && this.field.far(g.flow, q.x, q.z) < 200) g.doors.push({ ...q, flow: this.field.flow(q.x, q.z) }); } } }

  /** `half`: the same round goes on with the sides swapped. */
  start(half) {
    this.round++; this.time = ROUND; this.points = [0, 0]; this.lost = [0, 0]; this.over = null; this.opened = [false, false]; this.beat = 0;
    for (const f of this.flags) { f.owner = -1; f.hold = 0; f.near = [0, 0]; } for (const q of this.squads.flat()) { q.goal = q.via = q.order = null; q.t = rand(0.4); }
    for (const s of this.all) { if (s.f && !s.human) this.on.free?.(s); s.state = 'dead'; s.hp = 100; s.kills = s.deaths = s.score = 0; s.t = s.human ? 0 : rand(0.2, 5); s.helper = null; if (!s.human) s.roll(); } this.on.start?.(this.round); this.fleet?.reset(); this.friend(); this.rules?.start(half === true);
  }

  // --- people --------------------------------------------------------------------------------------------------------
  people(team) { return this.armies[team].filter((s) => s.human).length; }
  full(team) { return this.people(team) >= SIZE; }
  /** A person takes the place of a bot. If their army has no place left they get the other one. */
  join(team, squad = null, name = 'You') {
    const walker = (L) => L.find((m) => !m.human && !m.ride && !m.steve) || L.find((m) => !m.human); if (this.full(team)) team = 1 - team; let s = squad !== null && walker(this.squads[team][squad].men); s ||= walker(this.armies[team]); if (!s) return null;
    if (s.ride) s.ride.drop(s); if (s.f) this.on.free?.(s); s.human = true; s.bot = s.steve ? s.real : s.name; s.name = name; s.level = 0; s.state = 'dead'; s.t = 0; s.kills = s.deaths = s.score = 0; s.helper = null; s.squad.order = null; s.steve = false; if (this.people(0) + this.people(1) === 1) this.friend(); return s;
  }
  /** Steve: the body, gun and health of anybody, and a much better head (see `steve` in brain.js). Every round he turns up somewhere else: in your squad, elsewhere in your army, or against you. */
  friend() {
    const me = this.all.find((m) => m.human), old = this.steve, k = rand(3), ok = (m) => !m.human && !m.ride && m !== old; if (old && !old.human) { old.steve = false; old.name = old.real; old.roll(); }
    const L = this.all.filter(ok), side = !me ? L : L.filter((m) => (k < 1 ? m.squad === me.squad : k < 2 ? m.team === me.team && m.squad !== me.squad : m.team !== me.team)), m = pick(side.length ? side : L); if (!m) return; m.real = m.name; m.name = 'Steve'; m.steve = true; this.steve = m; m.roll();
  }
  leave(s) { if (s.ride) s.ride.drop(s); s.human = false; s.level = 0; s.name = s.bot; s.state = 'dead'; s.t = 3; s.f = null; s.roll(); s.squad.order = null; }

  // --- flags and points ------------------------------------------------------------------------------------------------
  /** How many more flags this army has than the other. The tide turns by itself: holding a lot takes people, and a cornered army gets its reserves faster. */
  lead(team) { return this.owned(team).length - this.owned(1 - team).length; }
  owned(team) { return this.flags.filter((f) => f.owner === team); }
  /** Places this soldier may start from: [{ g, name, x, z, kind, ok }]. */
  spawns(s) {
    const foe = 1 - s.team, out = [], B = this.bases[s.team], shut = this.owned(foe).length === this.flags.length; out.push({ kind: 'base', g: B, name: 'Headquarters', x: B.x, z: B.z, ok: !shut });
    for (const f of this.flags) out.push({ kind: 'flag', g: f, name: f.name, x: f.x, z: f.z, ok: f.owner === s.team && f.near[foe] <= f.near[s.team] + 2 }); if (!shut) for (const m of s.squad.men) if (m !== s && m.alive) out.push({ kind: 'mate', g: m, name: m.name, x: m.pos.x, z: m.pos.z, ok: this.now - (m.hot ?? -9) > 4 }); for (const v of this.fleet?.list || []) if (v.home === s.team && !shut && !v.K.still) out.push({ kind: 'ride', g: v, name: v.K.name, x: v.pos.x, z: v.pos.z, ok: v.room(s) && (v.side !== null || v.parked || v.idle > 3) }); const R = this.fleet?.train; if (R && R.side === s.team && !shut) out.push({ kind: 'ride', g: R, name: R.K.name, x: R.pos.x, z: R.pos.z, ok: R.room(s) }, { ...R.door, name: 'Infantry wagon' }); const U = this.rules; if (U) { if (U.op) for (let i = out.length; i--;) if (U.op.shuts(out[i], s.team)) out.splice(i, 1); out.push(...U.drops(s)); const no = !U.back(s); for (const p of out) if (no || (p.kind === 'ride' && p.g.K.air && !p.g.K.event && p.g.side === null && U.grounded)) p.ok = false; } return out;
  }
  /** Solid ground near a starting place, out of sight of the enemy if possible. */
  landing(at, s) {
    if (at.kind === 'exact' || at.kind === 'ride' || at.kind === 'drop') return at;
    const foes = this.armies[1 - s.team].filter((e) => e.alive), r = at.kind === 'wagon' || at.kind === 'gate' ? [2, 9] : at.kind === 'rear' ? [38, 48] : at.kind === 'mate' ? [2, 6] : at.kind === 'flag' ? [9, 26] : [6, 26], flow = at.g.flow || this.flags[0].flow; let best = null, bs = -1e9;
    for (let i = 0; i < 16; i++) { const a = rand(6.28), d = rand(...r), q = this.field.open(at.x + Math.cos(a) * d, at.z + Math.sin(a) * d, 3); if (!q || this.field.far(flow, q.x, q.z) > 400) continue; let sc = rand(); for (const e of foes) { const l = Math.hypot(e.pos.x - q.x, e.pos.z - q.z); if (l < 40) sc -= (40 - l) / 6; } if (sc > bs) { bs = sc; best = q; } } return best || this.field.open(at.x, at.z, 20) || at;
  }
  spawn(s, at) { const q = this.landing(at, s), g = this.flags.find((f) => f.owner !== s.team) || this.flags[2]; s.pos.set(q.x, this.map.land.at(q.x, q.z), q.z); s.yaw = Math.atan2(-(g.x - q.x), -(g.z - q.z)); s.vel.set(0, 0, 0); s.hp = 100; s.state = 'alive'; s.frags = CLASSES[s.cls].frags; s.smokes = CLASSES[s.cls].smokes; s.helper = s.foe = null; s.fired = s.hot = -9; s.born = this.now; s.giving = 0; s.revived = false; s.job = null; s.rockets = s.cls === 'assault' ? 2 : Math.random() < (MODERN ? { support: 0.6, scout: 0.35, medic: 0.15 }[s.cls] : 0.2) ? 1 : 0; for (const v of [...(this.fleet?.list || []), ...(this.fleet?.chutes || [])]) v.drop(s); this.on.spawn?.(s); if (at.kind === 'ride' ? !at.g.board(s) : at.kind === 'drop' && !this.rules?.jump(s, at.g)) { const B = this.bases[s.team], o = this.landing({ kind: 'base', g: B, x: B.x, z: B.z }, s); s.pos.set(o.x, this.map.land.at(o.x, o.z), o.z); } if (s.human && !s.ride?.K.air) this.follow(s); }
  /** The squad comes in together with the person in it: whoever is dead or far from a fight joins them. */
  follow(s) { s.squad.men.forEach((m, i) => { if (m.human) return; const gone = Math.hypot(m.pos.x - s.pos.x, m.pos.z - s.pos.z) > 75; if (gone && m.ride && !m.ride.K.air && !m.ride.crew.some((o) => o?.human)) m.ride.drop(m); if (gone && m.f) this.on.free?.(m); if (m.f || m.ride || (m.state === 'down' && !gone)) return; if (m.alive && Math.hypot(m.pos.x - s.pos.x, m.pos.z - s.pos.z) < 60) return; const flow = this.flags[0].flow; for (let k = 0; k < 10; k++) { const a = i * 1.3 + rand(0.8), d = rand(3, 8), q = this.field.open(s.pos.x + Math.cos(a) * d, s.pos.z + Math.sin(a) * d, 2); if (!q || this.field.far(flow, q.x, q.z) > 5000) continue; m.cls = m.alive ? m.cls : this.pickClass(m); this.spawn(m, { kind: 'exact', ...q }); m.yaw = s.yaw; break; } }); }

  /** `eyes`: where people are looking. Whatever is close to one of them is worked out in full. */
  away(p) { let d = 1e9; for (const e of this.eyes) d = Math.min(d, Math.hypot(p.x - e.x, p.z - e.z)); return d; }
  update(dt, eyes) {
    this.now += dt; this.eyes = Array.isArray(eyes) ? eyes : [eyes]; this.humans = this.all.filter((s) => s.human); if (this.over) { this.over.t -= dt; if (this.over.t < 0) { if (this.on.next?.()) this.over.t = 9; else this.start(); } }
    else { this.time -= dt; this.hold(dt); this.judge(dt); }
    for (const q of this.squads.flat()) if ((q.t -= dt) < 0) { q.t = rand(1.4, 2.4); this.think(q); }
    for (const s of this.all) {
      if (s.state === 'down') { s.t -= dt; if (s.f?.ragdoll) s.pos.copy(s.f.ragdoll.p.H.x); if (s.t < 0) this.pass(s); else if (!s.f && !s.human && Math.random() < dt * 0.06) this.revive(s, null); continue; }
      if (s.state === 'dead') { if (s.human || this.over) continue; s.t -= dt; if (s.t < 0) { if (this.rules?.back(s) === false) s.t = 3; else this.back(s); } continue; }
      if (s.ride || s.f) s.trail = null; if (s.ride) { if (s.hp < 100 && this.now - (s.hot ?? -9) > 7) s.hp = Math.min(100, s.hp + 13 * dt); } else if (s.f) { s.pos.copy(s.f.pos); s.vel.copy(s.f.vel); s.yaw = s.f.yaw; s.hp = s.f.hp; if (s.hp < 100 && this.now - (s.hot ?? -9) > 7) s.f.hp = s.hp = Math.min(100, s.hp + 13 * dt); } else if (!s.human) this.distant(s, dt);
    }
    this.fleet?.update(dt); if ((this.beat -= dt) < 0) { this.beat = 0.2; this.lend(); }
  }

  hold(dt) {
    for (const f of this.flags) {
      f.near[0] = f.near[1] = 0; f.men = []; for (const s of this.all) if (s.alive && !s.ride?.K.air && Math.hypot(s.pos.x - f.x, s.pos.z - f.z) < REACH) { f.near[s.team]++; f.men.push(s); }
      if (f.owner >= 0 && f.near[1 - f.owner]) for (const s of f.men) if (s.human && s.team === f.owner) this.did?.(s, 'hold', dt);
      if (this.rules?.hold(f, dt)) continue; const d = clamp(f.near[1] - f.near[0] + (this.tug?.(f) || 0), -4, 4); f.pull = d; if (d) f.hold = clamp(f.hold + (Math.sign(d) * Math.abs(d) ** 0.6 * dt) / 13, -1, 1); else if (!f.near[0] && f.owner >= 0) f.hold = clamp(f.hold + (f.owner ? 1 : -1) * dt * 0.05, -1, 1);
      const was = f.owner; if (f.owner === 0 && f.hold >= 0) f.owner = -1; else if (f.owner === 1 && f.hold <= 0) f.owner = -1; if (f.hold <= -1) f.owner = 0; else if (f.hold >= 1) f.owner = 1;
      if (f.owner !== was) { const by = f.owner >= 0 ? f.owner : d > 0 ? 1 : 0; for (const s of f.men) if (s.team === by) { s.score += f.owner >= 0 ? 200 : 100; if (f.owner >= 0) this.did?.(s, 'take'); } if (f.owner >= 0) this.opened[f.owner] = true; this.on.flag?.(f, was, by); for (const q of this.squads.flat()) if (q.goal === f) q.t = Math.min(q.t, rand(1, 5)); }
    }
  }
  judge(dt) {
    if (this.rules?.judge(dt)) return; for (const t of [0, 1]) this.points[t] += this.owned(t).length * dt * 0.28 * (this.rules?.late || 1);
    for (const t of [0, 1]) { const none = this.owned(1 - t).length === this.flags.length; if (!none) { this.lost[t] = 0; continue; } if (!this.lost[t]) this.on.cornered?.(t); this.lost[t] += dt; if (this.lost[t] > GRACE || !this.armies[t].some((s) => s.alive || s.state === 'down')) return this.finish(1 - t, 'flags'); }
    if (this.time <= 0) { const [a, b] = this.points; this.finish(Math.abs(a - b) < 1 ? -1 : a > b ? 0 : 1, 'time'); }
  }
  finish(team, why) { this.over = { team, why, t: VOTE }; this.on.over?.(team, why); }

  // --- life and death ----------------------------------------------------------------------------------------------------
  /** `cause`: { id, zone }. Most people are only wounded; a head shot or a direct hit is final. */
  kill(s, by, cause = {}) {
    if (!s.alive) return; const final = s.revived || cause.zone === 'head' || cause.zone === 'back' || (cause.zone === 'blast' && s.hp < -90) || (!s.human && Math.random() < 0.35); s.state = 'down'; s.t = s.human ? BLEED : rand(9, BLEED); s.deaths++; s.helper = null; s.cause = cause; s.by = by; s.run = 0; if (s.ride) if (final && !s.human) s.ride.drop(s); else s.ride.out(s);
    if (by && by.team !== s.team) { by.kills++; by.score += 100; if (by.human) { this.did?.(by, 'kill', 1, cause); this.best?.(by, 'row', by.run = (by.run || 0) + 1); if (!by.ride && by.alive && cause.zone !== 'blast') this.best?.(by, 'far', Math.hypot(by.pos.x - s.pos.x, by.pos.z - s.pos.z)); if (this.flags.some((f) => f.owner === by.team && (f.men?.includes(by) || Math.hypot(f.x - s.pos.x, f.z - s.pos.z) < 40))) this.did?.(by, 'guard', 1, cause); } }
    if (s.harm) { for (const [h, t] of s.harm) if (h !== by && h.human && h.team !== s.team && this.now - t < 12) { this.did?.(h, 'assist'); h.score += 50; } s.harm = null; } this.on.kill?.(s, by, cause, final); if (final) this.pass(s);
  }
  /** Gone for this life. */
  pass(s) { s.state = 'dead'; s.t = s.human ? 0 : rand(4, 10) * (this.haste?.(s.team) || 1) * (this.rules?.hurry() || 1) * clamp(1 + 0.16 * this.lead(s.team), 0.35, 1.8) * PACE[s.team]; s.helper = null; this.rules?.passed(s); this.on.pass?.(s); }
  revive(s, by) { if (s.state !== 'down' || s.revived) return false; s.state = 'alive'; s.revived = true; s.hp = 55; s.helper = null; s.hot = this.now; if (by) { by.score += 100; this.did?.(by, 'revive'); } this.on.revive?.(s, by); return true; }
  hurt(s, n, by, cause) { if (!s.alive) return; if (by?.human) (s.harm ||= new Map()).set(by, this.now); s.hp -= n; s.hot = this.now; if (s.hp <= 0) this.kill(s, by, cause); }

  /** A bot comes back: next to a squad mate, at the flag closest to the fight, or at headquarters. */
  back(s) {
    const L = s.squad.leader; if (L?.alive && !s.squad.order && !L.ride) { s.cls = this.pickClass(s); s.roll(); this.spawn(s, { kind: 'rear', g: this.flags[0], x: L.pos.x, z: L.pos.z }); return; }
    const U = this.rules, g = s.squad.goal || this.flags[2], list = this.spawns(s).filter((p) => p.ok && (p.kind !== 'drop' || (U && U.op)) && !(p.kind === 'flag' && g.flow && this.field.far(g.flow, p.x, p.z) > 5000) && !(p.kind === 'ride' && !p.g.people.length) && this.away(p) > (p.kind === 'mate' ? 46 : 8)); if (!list.length) { s.t = 2; return; }
    const at = list.map((p) => ({ p, d: Math.hypot(p.x - g.x, p.z - g.z) * (p.kind === 'mate' ? 0.8 : 1) + rand(60) })).sort((a, b) => a.d - b.d)[0].p; s.cls = this.pickClass(s); s.roll(); this.spawn(s, at);
  }
  /** Squads stay mixed: whoever comes back fills the gap. */
  pickClass(s) {
    if (s.steve) { const L = s.squad.leader, tank = L && this.fleet?.list.some((v) => v.live && v.K.tank && v.side === 1 - s.team && Math.hypot(v.pos.x - L.pos.x, v.pos.z - L.pos.z) < 130); return tank ? 'assault' : s.squad.men.some((m) => m !== s && m.cls === 'medic') ? 'assault' : 'medic'; }
    const n = Object.fromEntries(ORDER.map((c) => [c, 0])); for (const m of s.squad.men) if (m !== s) n[m.cls]++; const want = { assault: 2, medic: 1, support: 1, scout: 1 }; return Math.random() < 0.2 ? pick(ORDER) : ORDER.map((c) => [c, want[c] - n[c] + rand(0.5)]).sort((a, b) => b[1] - a[1])[0][0]; }

  // --- what a squad is up to -----------------------------------------------------------------------------------------------
  think(q) {
    const alive = q.alive; if (q.order && (q.order.g?.owner === q.team || (q.order.t -= 2) < 0)) q.order = null; if (q.leader?.alive && !q.order) { q.goal = null; return; }
    if (q.order?.g) { q.goal = q.order.g; q.via = null; return; } if (!alive.length) return; let x = 0, z = 0; for (const s of alive) { x += s.pos.x / alive.length; z += s.pos.z / alive.length; }
    if (q.via && alive.filter((s) => Math.hypot(q.via.x - s.pos.x, q.via.z - s.pos.z) < 13).length * 2 >= alive.length) q.via = null; q.age = (q.age || 0) + 2; const g = q.goal, foe = 1 - q.team, mine = this.owned(q.team).length, worth = (f) => { const d = this.field.far(f.flow, x, z), hot = this.humans.some((h) => h.alive && Math.hypot(f.x - h.pos.x, f.z - h.pos.z) < 150) ? 1.9 : 0, busy = this.squads[q.team].filter((o) => o !== q && o.goal === f).length; return -d / 70 + (f.owner !== q.team ? 2.6 + (f.owner === foe ? 0.3 : 0) : f.near[foe] ? 2 + Math.min(3, f.near[foe]) * 0.5 : -1.8 + Math.max(0, mine - 2) * 1.05) - busy * (mine < 2 ? 0.5 : 1.15) - (this.perils?.near(f) ? 2 : 0) + hot + (f.value || 0) + (this.rules?.worth(f, q.team) || 0); };
    if (g && !g.shut && q.age < 60 && !(g.owner === q.team && !g.near[foe] && Math.abs(g.hold) >= 1)) return; const best = this.flags.map((f) => [f, worth(f) + rand(0.9) + (f === g ? 0.5 : 0)]).sort((a, b) => b[1] - a[1])[0][0]; q.age = 0; if (best === g) { if (g.owner === q.team) q.style = 'hold'; return; } q.goal = best; q.style = best.owner === q.team ? 'hold' : pick(['push', 'push', 'flank', 'flank', 'careful']); q.via = null;
    if (q.style === 'flank' && best.doors.length) q.via = best.doors.map((d) => [d, this.field.far(d.flow, x, z) * rand(0.7, 1.5)]).sort((a, b) => a[1] - b[1])[best.doors.length > 1 && Math.random() < 0.5 ? 1 : 0][0];
  }

  /** A person is only attacked from places they could see: on their screen, or right next to them. */
  /** How far you see from p to q, at most R: mist lies in the valley of some maps. */
  dim(p, q, R) { if (MAP.peak) return R * clamp(1 + (p.y - q.y) / 80, 0.74, 1); const k = this.mist; if (!k) return R; const S = MAP.mist, y = Math.min(p.y, q.y), w = k * Math.min(1, Math.max(0, (S.top - y) / 4)); return Math.min(R, S.sight + (1 - w) * R); }
  fair(p, e) { return this.on.sees?.(e, p) ?? true; }

  // --- soldiers nobody is looking at ------------------------------------------------------------------------------------------
  distant(s, dt) {
    s.tick += dt; if (s.burst > 0) this.burst(s, dt); if (s.tick < 0.2) return; const d = s.tick; s.tick = 0; const p = s.pos, q = s.squad, lead = q.leader, F = this.field;
    if ((s.look -= d) < 0) {
      s.look = rand(0.35, 0.8); const reach = (s.cls === 'scout' ? 64 : 42) * (this.murk || 1), close = this.away(p) < 125; let best = null, bd = reach; for (const e of this.armies[1 - s.team]) { if (!e.alive || e.hidden || this.now - (e.born || 0) < 1.5 || (e.human && !this.fair(p, e))) continue; const l = Math.hypot(e.pos.x - p.x, e.pos.z - p.z) * (e === s.foe ? 0.8 : 1); if (l < bd && (!this.mist || l < this.dim(p, e.pos, bd))) { bd = l; best = e; } }
      if (best && close && !this.on.clear(s, best)) best = null; s.foe = best; if (best) { s.yaw = Math.atan2(-(best.pos.x - p.x), -(best.pos.z - p.z)); if (close) { if (s.burst <= 0) { s.burst = s.gun.mode === 'auto' ? 3 + ((rand(6) | 0)) : 1; s.cool = rand(0.2); } } else { s.fired = this.now; if (Math.random() < (0.09 + s.skill * 0.09) * { assault: 1.25, medic: 1.15, support: 1.35, scout: 0.36 }[s.cls] * EDGE[s.team]) this.hurt(best, rand(25, 70) * (s.cls === 'scout' ? 1.6 : 1), s, { id: s.gun.id, zone: Math.random() < 0.12 ? 'head' : 'body' }); } }
    }
    this.rules?.op?.far(s, d); const T = this.trace(s, d); const g = lead?.alive && !q.order && s.job?.kind === 'raid' ? s.job.g : lead?.alive && !q.order ? { x: lead.pos.x, z: lead.pos.z, flow: this.on.homeward?.(lead, p), r: 6 } : q.via || q.goal; if (!g?.flow) { T.bx = p.x; T.bz = p.z; return; } const far = F.far(g.flow, p.x, p.z), stop = q.via === g ? 4 : 5 + s.slot * 2.2; let sp = s.foe ? (s.nerve > 0.7 ? 2.4 : 0.6) : 4.5;
    if (far < stop || far > 5000) sp = 0; if (sp && F.ahead(g.flow, p, (s.to ||= { x: 0, z: 0 }), 5)) { const dx = s.to.x - p.x, dz = s.to.z - p.z, l = Math.hypot(dx, dz) || 1, m = Math.min(l, sp * d); p.x += (dx / l) * m; p.z += (dz / l) * m; s.vel.set((dx / l) * sp, 0, (dz / l) * sp); if (!s.foe) s.yaw = Math.atan2(-dx, -dz); } else s.vel.set(0, 0, 0); p.y = MAP.lake ? Math.max(this.map.land.at(p.x, p.z), (this.map.level ?? -9) - 1.2) : this.map.land.at(p.x, p.z); T.bx = p.x; T.bz = p.z;
  }
  /** They think five times a second but are drawn on every frame: the way between two thoughts, for crowd.js. */
  trace(s, d) { const p = s.pos, T = (s.trail ||= { ax: p.x, az: p.z, bx: p.x, bz: p.z, d: 0.2 }); const k = Math.min(1, d / T.d); T.ax += (T.bx - T.ax) * k; T.az += (T.bz - T.az) * k; T.d = d; if (Math.hypot(T.ax - p.x, T.az - p.z) > 3) { T.ax = p.x; T.az = p.z; } return T; }
  /** Close enough for you to hear and see the rounds coming: real bullets. */
  burst(s, dt) { if ((s.cool -= dt) > 0) return; const e = s.foe, D = s.gun; if (!e?.alive) { s.burst = 0; return; } s.burst--; s.cool = 60 / D.rpm; s.fired = this.now; this.on.shot?.(s, e, D); }

  // --- bodies --------------------------------------------------------------------------------------------------------------
  /** The soldiers closest to somebody's camera get the real bodies. */
  /** Who brings their own body: everybody who plays. In a window that joined a war that is only you, the others are shown like bots. */
  own(s) { return s.human; }
  lend() {
    const want = []; for (const s of this.all) { if (this.own(s) || s.ride) continue; const d = this.away(s.pos); s.d = d; if (s.f && s.alive && d > FAR) this.on.free?.(s); else if (s.alive && !s.f && d < NEAR) want.push(s); }
    want.sort((a, b) => a.d - b.d); for (const s of want) { const T = s.trail; if (T) { const k = Math.min(1, s.tick / T.d); s.pos.x = T.ax + (T.bx - T.ax) * k; s.pos.z = T.az + (T.bz - T.az) * k; s.trail = null; } }
    for (const s of want) if (!this.on.body?.(s)) { const worst = this.all.filter((o) => o.f && o.alive && !this.own(o) && o.d > s.d + 14).sort((a, b) => b.d - a.d)[0]; if (!worst) break; this.on.free?.(worst); this.on.body?.(s); }
  }
  /** Best first, for the list on the Tab key. */
  board(team) { return [...this.armies[team]].sort((a, b) => b.score - a.score); }
}
