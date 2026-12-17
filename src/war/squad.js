import { V, clamp, rand, pick, wrap } from '../math.js';
import { terrain } from '../ground.js';
import { WATER } from './land.js';

// What the four people in your squad do while you do your own thing. They stay in touch with you, but each of them has a job:
// somebody walks ahead, somebody goes wide, somebody finds a place to cover you from, two of them go round the enemy, or they
// take the flag you are not looking at. A job is { kind, x, z, until, face, low, g, mate }. "On me" calls everybody back.

const LINES = {
  point: ['I will go ahead.', 'Taking point.', 'I will have a look in front.'], watch: ['I can see a lot from here. Covering you.', 'I have you covered.', 'Setting up here, go on.'], flank: ['Going round them!', 'Flanking, keep them busy!', 'We go wide!'],
  raid: ['We take {f}, join us when you can!', 'Moving on {f}!', 'They left {f} open. We go!'], look: ['Checking over there.', 'I will look around.'], done: ['{f} is ours!', 'We have {f}!'], push: ['I am going in, cover me!', 'Pushing up!'], back: ['Coming back to you.', 'Right, back with you.'],
};
const apart = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);

export class Tactics {
  constructor(war, squad) { Object.assign(this, { war, q: squad, t: 0, dir: null, still: 0, at: V(), spoke: -9, side: pick([-1, 1]), tight: 0 }); }
  get now() { return this.war.match.now; }
  say(s, kind, f) { if (this.now - this.spoke < 7 || !s) return; this.spoke = this.now; this.war.say(s, pick(LINES[kind]).replace('{f}', f?.name || '')); }
  /** Everybody close to you, for a while. */
  gather() { this.tight = this.now + 45; for (const s of this.q.men) s.job = null; this.t = 0; }

  update(dt) {
    const L = this.q.leader; if (!L?.alive || this.q.order) { if (this.on) for (const s of this.q.men) s.job = null; this.on = false; return; } if (!this.on) { this.on = true; this.at.copy(L.pos); this.still = 0; this.dir = L.yaw; }
    if (apart(L.pos, this.at) > 5) { this.at.copy(L.pos); this.still = 0; } else this.still += dt; const v = Math.hypot(L.vel.x, L.vel.z); if (v > 1.5) { const want = Math.atan2(-L.vel.x, -L.vel.z); this.dir = wrap(this.dir + wrap(want - this.dir) * (1 - Math.exp(-1.2 * dt))); }
    if ((this.t -= dt) < 0) { this.t = 0.7; this.plan(L); }
  }

  /** A place to stand near (x, z): dry, open, and really reachable. */
  spot(x, z, r = 5) { const F = this.war.map.field, o = F.open(x, z, r); return o && terrain.at(o.x, o.z) > WATER && F.far(this.war.match.flags[0].flow, o.x, o.z) < 5000 ? o : null; }
  ahead(k, side = 0) { const L = this.q.leader.pos, f = [-Math.sin(this.dir), -Math.cos(this.dir)]; return { x: L.x + f[0] * k - f[1] * side, z: L.z + f[1] * k + f[0] * side }; }
  give(s, kind, p, time, more = {}) { if (!p) return null; s.job = { kind, x: p.x, z: p.z, born: this.now, until: this.now + time, ...more }; return s.job; }

  /** Where the trouble is: the middle of what the squad knows about. */
  threat(L) { let x = 0, z = 0, n = 0; const M = this.war.match; for (const e of M.armies[1 - this.q.team]) if (e.alive && this.war.known(e) && apart(e.pos, L.pos) < 62) { x += e.pos.x; z += e.pos.z; n++; } return n ? { x: x / n, z: z / n, n } : null; }

  plan(L) {
    const { war, q, now } = this, M = war.match, men = q.men.filter((s) => s !== L && s.alive), has = (k) => men.filter((s) => s.job?.kind === k); const T = this.threat(L); if (T) this.hot = now; if (this.tight > now) { for (const s of men) if (s.job?.kind !== 'close') this.give(s, 'close', L.pos, 60); return; }
    // Nothing known about where you are heading yet: the closest flag that is not ours.
    const goal = M.flags.filter((f) => f.owner !== q.team || f.near[1 - q.team]).map((f) => [f, war.map.field.far(f.flow, L.pos.x, L.pos.z)]).sort((a, b) => a[1] - b[1])[0], here = M.flags.find((f) => apart(f, L.pos) < 20);
    if (this.still > 5 && goal) { const o = { x: 0, z: 0 }; if (war.map.field.ahead(goal[0].flow, L.pos, o, 14) && apart(o, L.pos) > 2) this.dir = Math.atan2(-(o.x - L.pos.x), -(o.z - L.pos.z)); }

    for (const s of men) { const J = s.job; if (!J) continue; const d = apart(s.pos, L.pos);
      if (J.kind === 'raid') { if (J.g.owner === q.team && !J.g.near[1 - q.team]) { this.say(s, 'done', J.g); s.job = null; } else if (now > J.until || apart(J.g, L.pos) > 230) s.job = null; continue; }
      if (now > J.until || d > 38 || (J.kind === 'watch' && d > 25) || (J.kind === 'guard' && !here) || (T && J.kind !== 'flank' && J.kind !== 'watch' && J.kind !== 'push' && J.kind !== 'close')) { s.job = null; continue; }
      // Jobs that move along with you.
      if (J.kind === 'point' || J.kind === 'wing' || J.kind === 'rear') { const p = J.kind === 'point' ? this.ahead(17 + (L.f?.sprinting ? 5 : 0), J.side * 4) : J.kind === 'rear' ? this.ahead(-9, J.side * 3) : this.ahead(4, J.side * 14); if (apart(p, J) > 4) { const o = this.spot(p.x, p.z, 6); if (o) Object.assign(J, o); } }
    }
    const free = men.filter((s) => !s.job && !s.errand); if (!free.length) return;

    if (T) {
      // Shooting: two go round, the gunner and the scout stay back, the medic stays near, the rest go in.
      const dx = T.x - L.pos.x, dz = T.z - L.pos.z, l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l; const round = free.filter((s) => s.cls === 'assault' || (s.cls !== 'medic' && s.nerve > 0.7));
      if (l > 13 && !has('flank').length && round.length && now - (this.went || -99) > 14) { for (const k of [this.side, -this.side]) { const w = clamp(l * 0.7, 12, 20), b = Math.max(5, l - 24), p = this.spot(T.x + nx * w * k - (dx / l) * b, T.z + nz * w * k - (dz / l) * b, 6); if (!p) continue; this.went = now; this.side = k; round.slice(0, 2).forEach((s, i) => this.give(s, 'flank', this.spot(p.x + rand(-2.5, 2.5), p.z + rand(-2.5, 2.5), 4) || p, 15, { face: T, run: true, mate: i })); this.say(round[0], 'flank'); break; } }
      for (const s of free) { if (s.job) continue; if ((s.cls === 'scout' || s.cls === 'support') && !has('watch').length && this.cover(s, L, T, rand(8, 13))) continue; if (s.cls === 'medic') this.give(s, 'close', L.pos, rand(8, 14)); else if (s.nerve > 0.6 && now - (this.in || -99) > 10) { this.in = now; this.give(s, 'push', this.spot(L.pos.x + dx * 0.6 + rand(-4, 4), L.pos.z + dz * 0.6 + rand(-4, 4)) || L.pos, 9, { face: T }); this.say(s, 'push'); } else this.give(s, 'close', L.pos, 8); }
      return;
    }
    // You are taking your time, or busy somewhere: two of them take the next flag.
    if (now - (this.hot || -99) > 8 && this.still > 16 && goal && !here && goal[1] < 150 && goal[1] > 25 && men.length >= 3 && !has('raid').length && now - (this.raid || -99) > 40) { this.raid = now; const two = free.filter((s) => s.cls !== 'medic' && !s.steve).sort((a, b) => b.nerve - a.nerve).slice(0, 2); for (const s of two) this.give(s, 'raid', goal[0], 100, { g: goal[0] }); this.say(two[0], 'raid', goal[0]); if (two.length) return; }
    for (const s of free) {
      if (s.job) continue; const n = (k) => has(k).length;
      if (here && this.still > 1) {                                           // at a flag: everybody takes a corner and looks out
        const i = men.indexOf(s), a = this.dir + 0.8 + i * 1.571 + rand(-0.3, 0.3), d = rand(8, 14), p = this.spot(here.x + Math.cos(a) * d, here.z + Math.sin(a) * d); const c = p && war.map.field.hide(V(p.x, terrain.at(p.x, p.z), p.z), V(here.x + Math.cos(a) * 45, terrain.at(p.x, p.z) + 1, here.z + Math.sin(a) * 45), 6); this.give(s, 'guard', c || p || L.pos, rand(14, 26), { face: { x: here.x + Math.cos(a) * 45, z: here.z + Math.sin(a) * 45 }, low: !!c }); continue;
      }
      if ((s.cls === 'scout' || s.cls === 'support') && n('watch') < 1 && now - (this.rested || -99) > 24 && this.cover(s, L, null, rand(9, 15))) { this.rested = now; continue; }
      if (!n('point') && s.cls !== 'medic') { this.give(s, 'point', this.spot(...Object.values(this.ahead(16))) || L.pos, rand(16, 30), { side: pick([-1, 0, 1]) }); if (Math.random() < 0.5) this.say(s, 'point'); continue; }
      if (this.still > 4 && s.cls !== 'medic' && Math.random() < 0.6) { const a = rand(6.28), d = rand(12, 24), p = this.spot(L.pos.x + Math.cos(a) * d, L.pos.z + Math.sin(a) * d); if (p) { this.give(s, 'look', p, rand(9, 16), { face: { x: L.pos.x + Math.cos(a) * 60, z: L.pos.z + Math.sin(a) * 60 }, low: Math.random() < 0.6 }); if (Math.random() < 0.3) this.say(s, 'look'); continue; } }
      if (n('wing') < 2) { const was = has('wing')[0]?.job.side, side = was ? -was : this.side, p = this.ahead(4, side * 14); this.give(s, 'wing', this.spot(p.x, p.z) || L.pos, rand(16, 28), { side }); continue; }
      if (s.cls !== 'medic' && !n('rear')) { const p = this.ahead(-9); this.give(s, 'rear', this.spot(p.x, p.z) || L.pos, rand(12, 20), { side: pick([-1, 1]) }); continue; } this.give(s, 'close', L.pos, rand(8, 16));
    }
  }
  /** A place to cover you from: behind something, high if possible, with a view of where you are going. */
  cover(s, L, T, time) {
    const { war } = this, F = war.map.field, f = T || this.ahead(38), to = V(f.x, terrain.at(clamp(f.x, -630, 630), clamp(f.z, -470, 470)) + 1.2, f.z), y = L.pos.y, c = F.hide(L.pos, to, 20, (c) => -(terrain.at(c.x, c.z) - y) * 2.2 + (c.trench ? -1 : 0) + Math.abs(Math.hypot(c.x - L.pos.x, c.z - L.pos.z) - 10) * 0.25 + (this.q.men.some((m) => m !== s && m.job && apart(m.job, c) < 2) ? 20 : 0)); if (!c) return null;
    this.give(s, 'watch', c, time, { face: f, low: c.low }); if (apart(c, L.pos) > 8) this.say(s, 'watch'); return s.job;
  }
}
