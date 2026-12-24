import { V, clamp, pick, rand } from '../math.js';
import { MAP } from './maps/index.js';
import { CAVE, FLAK, GATES, ZONE } from './maps/hollow-mountain.js';
import { NEED, Operation, POINTS, SAY } from './operation.js';
import { Rockworks } from './rockworks.js';


// The Hollow Mountain. The same day as in every operation (two of three, then the heart until night), but the mountain itself is a machine:
//  - the gun: deep in the rock behind steel doors, and it shells the road. The doors only open to fire; only then can it be hit.
//  - the flak: two guns on the shoulder that keep the sky shut. Without them paratroopers can jump over the mountain.
//  - the gates: tunnels join them. Whoever holds two gates walks in at one and comes out at the other.
// More for a guest in `S.op`: door (how far the steel doors are open, 0 to 1), way (the order of the gates), loose (which slopes can come down).

const flat = (p, q) => Math.hypot(p.x - q.x, p.z - q.z), SHUT = 25, OPEN = 12, ROUNDS = [2.2, 5.2, 8.2], SKY = 230;
Object.assign(POINTS, {
  cave: [{ k: 'cave', act: 'Throw a charge through the doors', T: 9, back: 'Repair the gun', fix: 7, good: 'assault', bad: 'support', boom: 'act' }],
  flak: [0, 1].map(() => ({ k: 'gun', act: 'Blow up this gun', T: 12, back: 'Repair this gun', fix: 7, good: 'assault', bad: 'support', boom: 'act' })),
  gates: [0, 1, 2].map(() => ({ k: 'gate', act: 'Raise our flag', T: 5.5, back: 'Take the gate back', fix: 4.5, good: 'scout', bad: 'scout', still: true })),
});
Object.assign(NEED, { cave: 1, flak: 2, gates: 2 });
Object.assign(SAY, {
  cave: { hit: 'Destroy the gun', how: 'Its doors only open to fire. Then throw a charge inside, or shell it', mend: 'Repair the gun', fixed: 'The gun works again', gone: ['The road is free', 'Our tanks can drive up the mountain'], lost: ['We lost the gun', 'Their tanks are coming up the road'], see: ['The gun is behind these doors', 'Wait until they open, then hold E in front of them. Tank shells work too'], own: ['Our gun', 'It shells the road by itself. Keep them away while the doors are open'], hurt: 'The gun is out', guard: 'They will try to repair it' },
  flak: { hit: 'Blow up the flak', how: 'Hold E at each of the two guns up on the shoulder', mend: 'Repair the flak', fixed: 'The flak is repaired', gone: ['The sky is open', 'Paratroopers can jump over the mountain'], lost: ['We lost the flak', 'Watch the sky, they will jump over us'], see: ['These guns keep the sky shut', 'Hold E at each one to set a charge, then run'], own: ['Our flak', 'While it stands nobody can jump over the mountain'], hurt: 'Both guns are out', some: ['One gun is out', 'Now the other one', 'We lost a gun', 'Repair it before they get the other one'], guard: 'They will try to repair them' },
  gates: { hit: 'Take the gates', how: 'Raise your flag at two of the three. Then you can walk through the mountain', mend: 'Take back a gate', fixed: 'They have a gate again', fixing: 'A flag is going up', doing: 'A flag is going up', gone: ['The tunnels are ours', 'Go in at one gate and come out at another'], lost: ['We lost the tunnels', 'They come through the mountain now'], see: ['A gate into the mountain', 'Hold E to raise your flag. With two gates you can walk from one to the other'], own: ['Our gate', 'Hold E and walk through the mountain to the next one'], hurt: 'Two gates are taken', some: ['A gate is ours', 'One more and you can walk through the mountain', 'They took a gate', 'With two of them they can walk through the mountain'], guard: 'They only need one of them back' },
});
const TXT = {
  opens: 'One more and the way to the fortress opens', take: 'Now take the fortress', fall: 'Fall back to the fortress', ours: ['The fortress is ours', 'Hold it until night falls and the day is won'], theirs: ['They have the fortress', 'Take it back before night falls'], lost: ['We lost the fortress', 'Take it again'], again: ['The fortress is ours again', 'Hold it until evening'],
  coming: 'Hold until evening', early: 'They attack soon', hold: 'Hold the fortress', back: 'Take back the fortress', goal: 'Take the fortress', keep: 'Hold the fortress', tags: { cave: 'Destroy', flak: 'Blow up', gates: 'Take' },
  pick: 'The Coalition attacks. The Iron Pact holds the mountain until night.', title: ['Take the mountain', 'Hold the mountain until evening'],
  steps: [['Destroy the gun, blow up the flak, take the gates: do two of the three', 'Take the fortress on top', 'Hold it until night falls'], ['Keep the gun, the flak and the gates', 'What is lost can be won back for a short time', 'If two are gone, hold the fortress']],
  first: ['Destroy the gun, blow up the flak, take the gates. Any two open the way to the fortress', 'The mountain is hollow: hold E at a gate and you come out at another. Keep the gun, the flak and the gates'],
};

export class Hollow extends Operation {
  lure = { cave: 1.6, flak: 1.4, gates: 1.4 };
  reserve = 620;
  lay(O) {
    this.txt = TXT; const M = this.R.map, L = M.land, C = this.lock('cave'), K = this.lock('flak'), T = this.lock('gates');
    // A gate stands where the rock begins: from the flat ground in front of it into the slope until that rises.
    const wall = (g) => { const o = Math.sign(Math.sin(g.yaw)), x0 = g.x + 7 * o, y = L.at(x0, g.z); let d = 0; while (d < 20 && L.at(x0 - d * o, g.z) < y + 1.3) d += 0.5; return { x: x0 - (d - 0.6) * o, z: g.z, y, yaw: g.yaw, o }; };
    this.cave = wall(CAVE); this.gates_ = GATES.map((g, i) => { const w = wall(g); return { ...w, i, name: g.name, r: 6, out: { x: w.x + 4.2 * w.o, z: w.z } }; });
    const post = (g, side) => { const o = this.seat(g.out.x + g.o * 1.2, g.z + side, 1.2, 1.2, 8); return { x: o.x, z: o.z }; };
    this.points = { [C.id]: [{ ...POINTS.cave[0], id: C.id, i: 0, x: this.cave.x + 1.5, z: this.cave.z, at: [{ x: this.cave.x + 4.6, z: this.cave.z }] }], [K.id]: FLAK.map(([x, z], i) => { const o = this.seat(x, z, 4, 4); return { ...POINTS.flak[i], id: K.id, i, x: o.x, z: o.z, at: [o] }; }), [T.id]: this.gates_.slice(1).map((g, i) => { const p = post(g, 4.4); return { ...POINTS.gates[i], id: T.id, i, ...p, at: [p] }; }) };
    for (const p of this.points[K.id]) this.box(p, 2.4, 2.4, 1.3);
    const block = (g, u, w, d, h) => { const b = M.solids.put(g.x + g.o * 0.4, g.z + u, d, w, h, 0, g.y, 'prop'); M.field.stamp(b); }; for (const g of this.gates_) { for (const s of [-1, 1]) block(g, s * 2.5, 1.2, 2.4, 4); block({ ...g, x: g.x - g.o * 1.4 }, 0, 4, 1, 4); } for (const s of [-1, 1]) block(this.cave, s * 5, 1.6, 3, 5.6); block({ ...this.cave, x: this.cave.x - 1.4 }, 0, 9, 1.2, 5.6);
  }
  front(f) { return { w: f.lock === 'cave' ? { x: this.cave.x + 6, z: this.cave.z } : f, out: 0 }; }
  roads() { const R = this.R, F = R.map.field; F.broad(R.map); R.fleet.scout(); for (const g of this.gates_) { const o = F.open(g.out.x, g.out.z, 12) || g.out; g.flow = F.flow(o.x, o.z); } }
  build(scene) { return new Rockworks(this, scene); }
  /** Every round the tunnels join the gates in another order, and other slopes are loose. */
  fresh() { const mix = (L) => L.map((v) => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map((e) => e[1]); return { ...super.fresh(), door: 0, way: mix([1, 2, 3]), loose: mix(MAP.slides.map((_, i) => i)).slice(0, 4) }; }
  start() { super.start(); this.clock = -SHUT * 0.4; this.sent = 0; this.walks = new Map(); this.burst = 0; this.told = new Set(); }
  /** The defenders come out of the rock, not out of thin air: at the gates they still hold, or from behind the mountain. Once the way to the top is open only from behind it. */
  shuts(p, T) { return super.shuts(p, T) || (T === this.def && p.kind === 'flag' && !!p.g.lock); }
  mans() { return false; }
  swift() { return 1; }
  /** The attackers' tanks stay in the valleys; the road up lies under the gun. */
  cut(f, T) { return T === this.att && this.who(this.lock('cave')).s !== 2 && f.camp === undefined && f.lock !== 'gates'; }
  shoutFor(T) { return T.P.k === 'gate' ? 'Our flag goes up, watch my back!' : T.mend ? 'I will repair it, keep them away!' : 'I will set the charge, cover me!'; }

  // --- the way through the mountain ----------------------------------------------------------------------------------------------------------
  /** The gates this side can use, in the order the tunnels join them this round. */
  ways(T) { const o = this.o, q = o && this.who(this.lock('gates')); if (!q) return []; const has = (i) => (i === 0 ? T === this.def && q.s !== 2 : (q.s === 2 || q.b[i - 1] ? this.att : this.def) === T); return (T === this.att ? o.way : [0, ...o.way]).filter(has); }
  next_(i, T) { const L = this.ways(T), k = L.indexOf(i); return k < 0 || L.length < 2 ? null : this.gates_[L[(k + 1) % L.length]]; }
  task(s, p, far, bot = false) {
    const T = super.task(s, p, far, bot); if (T || bot || !this.o || this.R.match.over) return T; const g = this.gates_.find((q) => flat(q.out, p) < 3.4), to = g && this.next_(g.i, s.team); if (!to) return null; return { key: `w${g.i}`, way: g, to, x: g.x, z: g.z, text: `Walk to ${to.name}`, k: this.walks?.get(s)?.k || 0 };
  }
  work(s, T, dt) {
    if (!T?.way) { super.work(s, T, dt); return; } if (this.R.guest()) return; const W = this.walks.get(s) || { k: 0 }; W.t = this.R.match.now; this.walks.set(s, W); if (W.done) return; W.k += dt / 1.1; if (W.k < 1) return; W.done = true; W.k = 0;      // let go of E before the next walk
    this.pass([s, ...s.squad.men.filter((m) => m !== s && !m.human && m.alive && !m.ride && flat(m.pos, s.pos) < 34)], T.way, T.to);
  }
  /** In at one gate, out at the other. */
  pass(men, from, to) {
    const F = this.R.map.field, L = this.R.map.land; men.forEach((s, i) => { const a = (i % 5) * 1.25, q = i ? F.open(to.out.x + to.o * (1.5 + Math.cos(a) * 2.5), to.out.z + Math.sin(a) * 3.5, 3) || to.out : to.out, y = L.at(q.x, q.z); if (s.f && !s.human) this.R.match.on.free?.(s); s.pos.set(q.x, y, q.z); s.trail = s.to = null; s.foe = null; s.yaw = to.o > 0 ? -Math.PI / 2 : Math.PI / 2; s.born = s.hop = this.R.match.now; if (s.f) { const f = s.f; f.pos.set(q.x, y, q.z); f.vel.set(0, 0, 0); f.dry = f.foot = null; f.yaw = f.lastYaw = s.yaw; } });
    for (const p of [from, to]) this.R.audio.play('impact_metal', { at: V(p.x, p.y + 1.5, p.z), vol: 0.6 }); if (men[0]?.human) this.R.match.did?.(men[0], 'mend', 0.02);
  }
  /** Bots take the way through the rock when it is really shorter. */
  send() {
    const F = this.R.map.field, M = this.R.match; for (const T of [0, 1]) { const W = this.ways(T).map((i) => this.gates_[i]); for (const q of M.squads[T]) {
      const mine = this.gates_.includes(q.via); if (W.length < 2 || q.order || !q.goal?.flow || !q.alive.length || q.leader?.alive) { if (mine) q.via = null; continue; } const s = q.alive.find((m) => !m.ride && !m.human); if (!s) continue; const all = F.far(q.goal.flow, s.pos.x, s.pos.z); if (q.via && !mine) continue;
      let best = null, bd = all - 60; for (const a of W) { const d = F.far(a.flow, s.pos.x, s.pos.z); if (d > bd) continue; for (const b of W) { if (a === b) continue; const n = d + 25 + F.far(q.goal.flow, b.out.x, b.out.z); if (n < bd) { bd = n; best = [a, b]; } } }
      if (!best) { if (mine) q.via = null; continue; } if (flat(s.pos, best[0].out) > 9) { q.via = best[0]; continue; } q.via = null; this.pass(q.alive.filter((m) => !m.human && !m.ride && flat(m.pos, s.pos) < 45), ...best);
    } }
  }
  /** Where one can start besides the usual places: at a gate of ours, and out of a plane once the sky is open. */
  drops(s, left) {
    const o = this.o; if (!o) return []; const T = s.team, M = this.R.match, out = []; if (T === this.def ? !this.open : this.who(this.lock('gates')).s === 2) for (const i of this.ways(T)) { const g = this.gates_[i], foe = M.armies[1 - T].some((e) => e.alive && flat(e.pos, g.out) < 20); out.push({ kind: 'gate', g, name: g.name, x: g.out.x, z: g.out.z, ok: !foe }); }
    if (T === this.att && this.who(this.lock('flak')).s === 2) out.push({ kind: 'drop', g: (this.zone ||= { id: 'zone', x: ZONE[0], z: ZONE[1], name: 'the mountain' }), name: 'Jump over the mountain', x: ZONE[0], z: ZONE[1], ok: left <= 0, wait: left }); return out;
  }

  // --- the gun and the flak ------------------------------------------------------------------------------------------------------------------
  update(dt) { super.update(dt); if (!this.o) return; if ((this.sent -= dt) <= 0) { this.sent = 1; this.send(); } for (const [s, W] of this.walks) if (this.R.match.now - W.t > 0.3) this.walks.delete(s); }
  fire(dt) {
    const o = this.o, R = this.R, M = R.match, q = this.who(this.lock('cave')), out = !!q.b[0] || q.s === 2; if (o.ph === 'dawn') return; const c = (this.clock = out ? -SHUT * 0.5 : this.clock + dt), open = out ? 0.45 : c > 0 && c < OPEN ? 1 : 0; o.door = clamp(o.door + clamp(open - o.door, -dt / 1.6, dt / 1.6), 0, 1);
    if (!out) { if (c >= OPEN) this.clock = -SHUT * rand(0.85, 1.15); else if (ROUNDS.some((t) => c - dt < t && c >= t)) this.shell(); } this.sky(dt);
  }
  /** Tanks on the road first, then where people stand together. */
  shell() {
    const o = this.o, R = this.R, M = R.match, cars = R.fleet.list.filter((v) => v.live && !v.K.air && !v.K.still && v.side === this.att && v.people.length && v.pos.y > 8 && v.pos.x < 235 && v.pos.x > this.cave.x + 14), v = cars.length ? pick(cars) : null, at = v ? v.pos : this.crowd(this.att), s = pick(M.armies[this.def].filter((m) => !m.human)); o.shot[0]++; if (!at || !s) return;
    if (v) for (const m of v.people) if (m.human && this.clock < 3) this.of(m)?.hud.banner('The gun in the rock has found you', 'Keep moving until its doors shut', 3); const k = v ? 5 : 8, lead = v ? 3.2 : 0; R.salvo(s, { x: at.x + (v ? v.vel.x * lead : 0) + rand(-k, k), z: at.z + (v ? v.vel.z * lead : 0) + rand(-k, k) }, v ? 2 : 3);
  }
  /** Planes of the attackers over the mountain get the flak, as long as a gun stands. */
  sky(dt) {
    const f = this.lock('flak'), q = this.who(f), n = q.s === 2 ? 0 : 2 - q.b.filter(Boolean).length; if (!n || (this.burst -= dt) > 0) return; this.burst = rand(1.6, 2.6) / n; const R = this.R, P = this.points[f.id][0]; const v = R.fleet.list.filter((o) => o.K.air && !o.K.still && !o.K.chute && o.live && o.up && !o.down && o.side === this.att && flat(o.pos, P) < SKY).sort((a, b) => flat(a.pos, P) - flat(b.pos, P))[0]; if (!v) return;
    this.o.shot[1]++; const p = v.pos.clone().add(V(rand(-9, 9), rand(-4, 5), rand(-9, 9))); R.world.cloud?.(p); R.audio.play('explosion_far', { at: p, vol: 0.5 }); if (Math.random() < 0.45) v.hurt(v.K.hp * rand(0.05, 0.11), pick(R.match.armies[this.def].filter((m) => !m.human)) || null, { id: 'flak38' });
  }

  /** For a guest: the host has taken me through the mountain, and there I am. Only from one gate to another, never anywhere else. */
  hop(f, at) { const by = (p) => this.gates_.some((g) => flat(g.out, p) < 12), q = { x: at[0], z: at[2] }; if (flat(f.pos, q) > 25 && by(f.pos) && by(q)) { f.pos.set(...at); f.vel.set(0, 0, 0); f.dry = f.foot = null; } }

  // --- in words -------------------------------------------------------------------------------------------------------------------------------
  line(T) { const L = super.line(T), o = this.o; if (o && this.who(this.lock('cave')).s < 2 && !this.who(this.lock('cave')).b[0]) L.push(o.door > 0.5 ? 'The gun doors are open' : 'The gun doors are shut'); return L; }
  hints(s) { const L = super.hints(s); if (this.o && s.alive && !s.ride) for (const i of this.ways(s.team)) { const g = this.gates_[i], d = flat(g.out, s.pos), to = this.next_(i, s.team); if (to && d < 44 && d > 3) L.push({ id: `way${i}`, p: V(g.x, g.y + 4.8, g.z), txt: `To ${to.name}` }); } return L; }
  show(dt) {
    const o = this.o; if (!o) return; const P = this.points[this.lock('cave').id][0]; P.shut = P.still = o.door < 0.5; super.show(dt);
    // Whoever walks through the mountain sees nothing for a moment.
    const p = this.R.people()[0], s = p?.s, a = s?.alive && !s.ride && s.f ? s.pos : null; if (a && this.was && flat(a, this.was) > 25) { const g = this.gates_.find((q) => flat(q.out, a) < 9); if (g) { this.dark = 1.5; p.player?.focus?.copy(a); p.hud.banner(g.name, 'Through the mountain', 2.4); } } this.was = a ? { x: a.x, z: a.z } : null; this.dark = Math.max(0, (this.dark || 0) - dt);
  }
  take(o) { if (!o) return; for (const q of this.spots) this.raise(q, o.sp[q.i] >= 1); }
}
