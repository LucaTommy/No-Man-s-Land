import { V, clamp, pick, rand } from '../math.js';
import { HIGH, LOW, WATER } from './land.js';
import { CHANNEL, PATH, TOWERS, QUAY } from './maps/drowned-town.js';
import { FUSE, NEED, Operation, POINTS, SALVO, SAY } from './operation.js';
import { Lake } from './lake.js';
import { Waterworks } from './waterworks.js';

// The Drowned Town. The same day as in every operation (two of three, then the heart of the town until night), but other machines:
//  - the sluices: two wheels up on the dam. Shut both and the lake runs off, and streets come up; open one and the flood comes back.
//  - the barge: full of explosives. It goes wherever more attackers than defenders walk beside it, to the gate of the harbour.
//  - the watchtowers: three of them. Whoever flies the flag on more of them has the artillery.
// More for a guest in `S.op`: lv (where the water is going, 1 up, 0 down), y (how high it is now), w of the barge (how far it has come).

const flat = (p, q) => Math.hypot(p.x - q.x, p.z - q.z), RISE = 30, FALL = 24, WARN = 5, BACK = 0.45, STOPS = 17, BESIDE = 22;
Object.assign(POINTS, {
  sluice: [0, 1].map(() => ({ k: 'wheel', act: 'Shut the sluice', T: 7, back: 'Open the sluice', fix: 12, good: 'support', bad: 'support', still: true })),
  barge: [{ k: 'gate', act: 'Bring the barge here', T: 1, back: 'Repair the gate', fix: 11, good: 'support', bad: 'support', boom: 'act', still: true, walk: true }],
  tower: [0, 1, 2].map(() => ({ k: 'flag', act: 'Raise our flag', T: 3.5, back: 'Raise our flag', fix: 6, good: 'scout', bad: 'scout', still: true })),
});
Object.assign(NEED, { sluice: 2, barge: 1, tower: 3 });
Object.assign(SAY, {
  sluice: { hit: 'Shut the sluices', how: 'Hold E at both wheels up on the dam. Then the water runs off', mend: 'Open the sluices', fixed: 'The flood is coming back', fixing: 'A sluice is being opened', doing: 'A sluice is being shut', gone: ['The water stays low', 'The streets are open, tanks and all'], lost: ['The water is gone', 'They can walk through the streets now'], see: ['These wheels hold the water', 'Hold E at both. The lake runs off and the streets come up'], own: ['Our sluices', 'While they are open the town stays under water. Do not let them near the wheels'], hurt: 'The sluices are shut', some: ['One sluice is shut', 'Now the other wheel', 'They shut a sluice', 'Open it again before they get the other one'], guard: 'They will try to open them' },
  barge: { hit: 'Bring in the barge', how: 'Walk beside it. It moves while more of you than of them are there', mend: 'Repair the gate', fixed: 'The gate stands again', fixing: 'The gate is being repaired', doing: 'The barge is on its way', gone: ['The harbour is ours', 'You can start from there now'], lost: ['We lost the harbour', 'They start right beside the church now'], see: ['This barge is full of explosives', 'Stay beside it and it goes to the harbour gate'], own: ['They bring explosives', 'Get close to the barge. With more of you than of them it goes back'], hurt: 'The gate is blown open', guard: 'They will try to repair it' },
  tower: { hit: 'Take the watchtowers', how: 'Raise your flag on all three. Who has two of them has the artillery', mend: 'Take back a tower', fixed: 'They have a tower again', fixing: 'A flag is going up', doing: 'A flag is going up', gone: ['The towers are ours', 'So is the artillery, for the rest of the day'], lost: ['We lost the towers', 'Their artillery sees everything now'], see: ['A watchtower', 'Hold E to raise your flag. Who has two of the three has the artillery'], own: ['Our watchtower', 'Who has two of the three has the artillery. Keep our flag up there'], hurt: 'All three towers are taken', some: ['A tower is ours', 'Two of them bring us the artillery', 'They took a tower', 'With two of them they have the artillery'], guard: 'They only need one of them back' },
});
const TXT = {
  opens: 'One more and the way to the church opens', take: 'Now take the church', fall: 'Fall back to the church', ours: ['The church is ours', 'Hold it until night falls and the day is won'], theirs: ['They have the church', 'Take it back before night falls'], lost: ['We lost the church', 'Take it again'], again: ['The church is ours again', 'Hold it until evening'],
  coming: 'Hold until evening', early: 'They attack soon', hold: 'Hold the church', back: 'Take back the church', goal: 'Take the church', keep: 'Hold the church', tags: { sluice: 'Shut', barge: 'Bring in', tower: 'Take' },
  pick: 'The Coalition attacks. The Iron Pact holds the town until night.', title: ['Take the town out of the water', 'Keep the town under water'],
  steps: [['Shut the sluices, bring in the barge, take the watchtowers: do two of the three', 'Take the church on its island', 'Hold it until night falls'], ['Keep the sluices open, the barge away and our flags on the towers', 'What is lost can be won back for a short time', 'If two are gone, hold the church']],
  first: ['Shut the sluices, bring in the barge, take the watchtowers. Any two open the way to the church', 'Keep the sluices open, the barge away and our flags on the towers. If they get two of the three, the church is next'],
};

/** A line one can walk along: `at(k)` gives the point at k (0 to 1), `near(p)` how far along the closest point is. */
const rope = (pts) => {
  const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); const all = L[L.length - 1];
  const at = (k) => { const d = clamp(k, 0, 1) * all; let i = 1; while (i < L.length - 1 && L[i] < d) i++; const t = (d - L[i - 1]) / (L[i] - L[i - 1]), [a, b] = pts[i - 1], [c, e] = pts[i]; return { x: a + (c - a) * t, z: b + (e - b) * t, yaw: Math.atan2(c - a, e - b) }; };
  return { all, at, near: (p) => { let best = 0, bd = 1e9; for (let i = 0; i <= 60; i++) { const q = at(i / 60), d = flat(q, p); if (d < bd) { bd = d; best = i / 60; } } return best; } };
};
export const WAY = rope(CHANNEL), WALK = rope(PATH);

export class Drowned extends Operation {
  lure = { sluice: 1.4, barge: 0.8, tower: 1.2 };
  reserve = 620;
  lay(O) {
    this.txt = TXT; const M = this.R.map, put = (f, i, x, z) => { const o = this.seat(x, z, 1.4, 1.4, 12); return { ...POINTS[f.lock][i], id: f.id, i, x: o.x, z: o.z, at: [o] }; };
    const S = this.lock('sluice'), B = this.lock('barge'), T = this.lock('tower'); this.points = { [S.id]: O.wheels.map(([x, z], i) => ({ ...POINTS.sluice[i], id: S.id, i, x, z, at: [{ x, z: z - 1.1 }] })), [B.id]: [put(B, 0, QUAY[0] + 6, QUAY[1] + 6)], [T.id]: TOWERS.map(([x, z], i) => put(T, i, x, z)) };
    for (const p of this.points[S.id]) this.box(p, 0.9, 0.7, 1.2); this.gate = this.points[B.id][0];
    // The barge is a thing in the world: one can stand on it, hide behind it and ride along.
    this.hull = { x: 0, z: 0, hw: 2.5, hd: 6.2, h: 1.7, y: 0, c: 1, s: 0, r: 6.7, m: 0, on: true, soft: true, tag: 'prop' }; M.solids.movers.push(this.hull);
    this.stops = Array.from({ length: STOPS }, (_, i) => ({ ...WALK.at(i / (STOPS - 1)), k: i / (STOPS - 1) })); this.posts = TOWERS.map(([x, z], i) => ({ x, z, i, r: 6 }));
  }
  front(f) { return { w: f.lock === 'barge' ? this.gate : f, out: 0 }; }
  roads() { this.lake = new Lake(this.R, [...this.stops, ...this.posts]); }
  build(scene) { return new Waterworks(this, scene); }
  fresh() { return { ...super.fresh(), lv: 1, y: HIGH, hush: 0 }; }
  start() { super.start(); this.idle = 0; this.next = [SALVO * 0.5]; this.last = null; this.wet = new Map(); this.sent = 0; this.lake.use(1); this.lake.set(HIGH); this.tow(0); }
  cut(f, T) { const b = this.R.match.bases[T]; return this.R.map.field.far(f.wide.tank, b.x, b.z) > 5000; }
  mans() { return false; }
  swift() { return 1; }
  shoutFor(T) { return T.P.k === 'wheel' ? (T.mend ? 'I will open it again, cover me!' : 'I am shutting it, cover me!') : T.P.k === 'flag' ? 'Our flag goes up, watch my back!' : 'I will repair it, keep them away!'; }

  // --- the machines ------------------------------------------------------------------------------------------------------------------------
  update(dt) { super.update(dt); if (!this.o) return; this.tide(dt); this.bring(dt); if ((this.sent -= dt) <= 0) { this.sent = 1; this.send(); } }
  /** Both sluices shut: down. One open: up again, after a short warning. */
  tide(dt) {
    const o = this.o, q = this.who(this.lock('sluice')), to = q.s === 2 || q.b.every(Boolean) ? 0 : 1, M = this.R.match;
    if (to !== o.lv) { o.lv = to; o.hush = to ? WARN : 1.5; this.shout(null, to ? 'The flood is coming' : 'The water is running off', to ? 'Get to high ground, and tanks out of the streets' : 'The streets come up. Tanks can follow', to ? 'The flood is coming' : 'The water is running off', to ? 'Get to high ground, and tanks out of the streets' : 'Open one of the wheels on the dam and it comes back', !to, 4.5); for (const s of M.squads.flat()) s.t = Math.min(s.t, rand(1, 4)); }
    if ((o.hush = Math.max(0, o.hush - dt)) <= 0) o.y = clamp(o.y + ((to ? 1 / RISE : -1 / FALL) * dt * (HIGH - LOW)), LOW, HIGH);
    // Whatever cannot swim and stands too deep is lost. The crew gets out in time, if they are quick.
    for (const v of this.R.fleet.list) {
      if (!v.live || v.K.air || v.K.boat || v.K.swim) continue; const deep = WATER - this.R.map.land.at(v.pos.x, v.pos.z); if (deep < 1.6) { this.wet.delete(v); continue; } const t = (this.wet.get(v) || 0) + dt; this.wet.set(v, t);
      for (const s of [...v.people]) { if (s.human) { if (t - dt === 0) this.of(s)?.hud.banner('Water in the engine', 'Get out before it goes down', 3.5); } else if (t > 1.5) v.out(s); } if (t > 6) { this.wet.delete(v); v.wreck(null, { id: 'water' }); }
    }
  }
  /** More attackers than defenders beside it: it goes on. The other way round it goes back. */
  bring(dt) {
    const o = this.o, f = this.lock('barge'), q = o.m[f.id], A = this.att; if (q.s === 2 || q.b[0] || q.f[0] > 0) { this.pace = 0; this.tow(1); return; } if (o.ph === 'dawn') { this.tow(q.w[0]); return; }
    f.near = [0, 0]; f.men = this.R.match.all.filter((s) => s.alive && !s.ride?.K.air && Math.min(flat(s.pos, f), flat(s.pos, this.hull)) < BESIDE); for (const s of f.men) f.near[s.team]++; const n = f.near[A], m = f.near[1 - A], v = n > m ? 0.95 + 0.22 * Math.min(5, n - m) : m > n ? -1 - 0.2 * Math.min(3, m - n) : n ? 0 : (this.idle += dt) > 25 ? -0.35 : 0; if (n || m) this.idle = 0;
    this.pace = (this.pace || 0) + (v - (this.pace || 0)) * Math.min(1, dt); q.w[0] = clamp(q.w[0] + (this.pace * dt) / WAY.all, 0, 1); if (n > m) for (const s of f.men) if (s.team === A) s.score += dt * 4; this.tow(q.w[0]);
    if (q.w[0] >= 1) { q.f[0] = FUSE; this.by = f.men.find((s) => s.team === A) || null; for (const s of f.men) if (s.team === A) { s.score += 150; this.R.match.did?.(s, 'charge'); } this.R.audio.play('charge_place', { at: V(this.gate.x, WATER + 1, this.gate.z) }); this.shout(f, 'The barge is there', 'Get away from it', 'The barge is at the gate', 'Get away from it', true, 3); }
  }
  /** Puts the barge and its flag where they belong. The flag is on the path beside it, that is where people walk. */
  tow(k) {
    const f = this.lock('barge'), b = WAY.at(k), w = WALK.at(WALK.near(b)), gone = this.who(f).s === 2; f.x = gone ? QUAY[0] : w.x; f.z = gone ? QUAY[1] : w.z; f.px = gone ? QUAY[0] : b.x; f.pz = gone ? QUAY[1] : b.z;
    Object.assign(this.hull, { x: b.x, z: b.z, y: WATER - 0.55, c: Math.cos(b.yaw), s: Math.sin(b.yaw), yaw: b.yaw }); this.hull.on = !gone && !this.who(f).b[0]; const kw = WALK.near(b), s = this.stops.reduce((a, c) => (Math.abs(c.k - kw) < Math.abs(a.k - kw) ? c : a)); f.flow = s.flow;
  }
  flip(f, i) { super.flip(f, i); if (f.lock === 'barge' && !this.who(f).b[0]) { this.who(f).w[0] = BACK; this.tow(BACK); } }
  lose(f) { super.lose(f); if (f.lock === 'barge') this.tow(1); }
  /** Who has the artillery: the side with more towers. */
  get eyes() { const q = this.who(this.lock('tower')), n = q.s === 2 ? 3 : q.b.filter(Boolean).length; return n >= 2 ? this.att : this.def; }
  fire(dt) {
    const o = this.o, R = this.R, own = this.eyes, q = this.who(this.lock('tower')), n = q.s === 2 ? 3 : q.b.filter(Boolean).length, all = n === 3 || n === 0; if (o.ph === 'dawn') return;
    if (this.last !== null && own !== this.last) { this.next[0] = 12; const we = own === this.att; this.shout(null, we ? 'The artillery is ours' : 'We lost the artillery', we ? 'Two towers fly our flag' : 'They have two towers again', we ? 'They have the artillery' : 'The artillery is ours again', we ? 'Keep apart, and take back a tower' : 'Two towers fly our flag', we, 3.5); } this.last = own;
    if ((this.next[0] -= dt) > 0) return; this.next[0] = SALVO * (all ? 0.75 : 1.05) * (own === this.att ? 1.15 : 1) * rand(0.9, 1.15); const at = this.crowd(1 - own), s = pick(R.match.armies[own].filter((m) => !m.human)), k = all ? 7 : 12; if (!at || !s) return; o.shot[0]++; R.salvo(s, { x: at.x + rand(-k, k), z: at.z + rand(-k, k) }, 4);
  }
  /** Three towers are one goal: every squad goes to the one that is worth it. */
  send() {
    const f = this.lock('tower'), q = this.who(f), F = this.R.map.field; if (q.s === 2) return;
    for (const T of [0, 1]) { const used = [0, 0, 0]; for (const sq of this.R.match.squads[T]) { if (sq.goal !== f || sq.order || !sq.alive.length || sq.leader?.alive) continue; const p = sq.alive[0].pos, open = this.posts.filter((o) => !!q.b[o.i] !== (T === this.att)), L = open.length ? open : this.posts, best = L.map((o) => [o, F.far(o.flow, p.x, p.z) + used[o.i] * 90]).sort((a, b) => a[1] - b[1])[0][0]; used[best.i]++; const there = flat(p, best) < 15; if (!there && (!sq.via || this.posts.includes(sq.via) || flat(sq.via, best) > 60)) sq.via = best; else if (there && !open.length) sq.via = best; } }
  }

  // --- in words -------------------------------------------------------------------------------------------------------------------------------
  line(T) { const L = super.line(T), o = this.o; if (o) L.push(o.lv ? (o.y > HIGH - 0.2 ? 'High water' : 'The water is rising') : o.y < LOW + 0.2 ? 'Low water' : 'The water is running off'); return L; }
  hints(s) { const f = this.lock('barge'); return super.hints(s).filter((h) => h.id !== `op${f.id}0` || this.who(f).b[0]); }
  show(dt) {
    const o = this.o; if (!o) return; const y = Math.abs(o.y - WATER) > 1.2 ? o.y : WATER + clamp(o.y - WATER, -dt * 0.4, dt * 0.4); this.lake.follow(y, o.lv); if (this.R.guest()) { const f = this.lock('barge'), q = this.who(f), k = q.b[0] || q.f[0] > 0 ? 1 : q.w[0]; this.seen = Math.abs(k - (this.seen ?? k)) > 0.1 ? k : (this.seen ?? k) + (k - (this.seen ?? k)) * Math.min(1, dt * 3); this.tow(this.seen); }
    super.show(dt);
  }
  take(o) { if (!o) return; for (const q of this.spots) this.raise(q, o.sp[q.i] >= 1); }
}
