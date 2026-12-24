import { V, clamp, pick, rand } from '../math.js';
import { MAP } from './maps/index.js';
import { CATAPULTS, CONTROL, FLAK, QUAY, ZONE } from './maps/iron-island.js';
import { NEED, Operation, POINTS, SAY } from './operation.js';
import { height, lifts, near } from './carrier.js';
import { Shipworks } from './shipworks.js';

// Iron Island. The same day as in every operation (two of three, then the heart until night), fought round and on a stranded aircraft
// carrier, and the ship is a machine one can use:
//  - the lifts: once they run they carry whoever stands on them from the quay to the deck and back, tanks too.
//  - the catapults: whoever holds them has jets started from the deck, with you in the cockpit if you climb in there.
//  - the deck guns: they keep the sky over the ship shut. Without them the attackers jump onto the deck.
// More for a guest in `S.op`: run (seconds the lifts have been running, 0 when they stand still), jets (jets shot off each catapult).

const flat = (p, q) => Math.hypot(p.x - q.x, p.z - q.z), SKY = 230, ROUND = 32, PAUSE = 9, RISE = 7, S = MAP.carrier;
Object.assign(POINTS, {
  lifts: [{ k: 'switch', act: 'Start the lifts', T: 24, back: 'Stop the lifts', fix: 5, good: 'support', bad: 'support', still: true }],
  cats: [0, 1].map(() => ({ k: 'cat', act: 'Take this catapult', T: 15, back: 'Take it back', fix: 5, good: 'scout', bad: 'scout', still: true })),
  flak: [0, 1].map(() => ({ k: 'gun', act: 'Blow up this gun', T: 10, back: 'Repair this gun', fix: 7, good: 'assault', bad: 'support', boom: 'act' })),
});
Object.assign(NEED, { lifts: 1, cats: 2, flak: 2 });
const WORDS = {
  lifts: { hit: 'Start the lifts', how: 'Hold E at the switch on the quay. Then they carry you and your tanks up to the deck', mend: 'Stop the lifts', fixed: 'The lifts stand still again', fixing: 'Somebody is stopping the lifts', doing: 'Somebody is starting the lifts', gone: ['The lifts are ours', 'Our tanks can drive up onto the deck'], lost: ['We lost the lifts', 'Their tanks are coming up onto the deck'], see: ['This switch starts the lifts', 'Hold E. Then drive or walk onto a lift and it takes you up'], own: ['Our lifts', 'While they stand still no tank gets onto the ship. Do not let them near the switch'], hurt: 'The lifts are running', guard: 'They will try to stop them' },
  cats: { hit: 'Take the catapults', how: 'Raise your flag at both. Then your jets start from the ship', mend: 'Take back a catapult', fixed: 'They have a catapult again', fixing: 'A flag is going up', doing: 'A flag is going up', gone: ['The catapults are ours', 'Hold E at one and you sit in a jet'], lost: ['We lost the catapults', 'Their jets start from our ship now'], see: ['A catapult', 'Hold E to raise your flag. Whoever holds it can start a jet here'], own: ['Our catapult', 'Hold E and it shoots you off the ship in a jet'], hurt: 'Both catapults are taken', some: ['A catapult is ours', 'Now the other one', 'They took a catapult', 'Take it back before they get the other one'], guard: 'They only need one of them back' },
  flak: { hit: 'Blow up the deck guns', how: 'Hold E at each of the two guns on the deck', mend: 'Repair the deck guns', fixed: 'The deck guns are repaired', gone: ['The sky is open', 'You can jump onto the deck now'], lost: ['We lost the deck guns', 'Watch the sky, they will jump onto the deck'], see: ['These guns keep the sky shut', 'Hold E at each one to set a charge, then run'], own: ['Our deck guns', 'While one stands nobody can jump onto the ship'], hurt: 'Both guns are out', some: ['One gun is out', 'Now the other one', 'We lost a gun', 'Repair it before they get the other one'], guard: 'They will try to repair them' },
};
const TXT = {
  opens: 'One more and the way to the tower opens', take: 'Now take the tower', fall: 'Fall back to the tower', ours: ['The tower is ours', 'Hold it until night falls and the day is won'], theirs: ['They have the tower', 'Take it back before night falls'], lost: ['We lost the tower', 'Take it again'], again: ['The tower is ours again', 'Hold it until evening'],
  coming: 'Hold until evening', early: 'They attack soon', hold: 'Hold the tower', back: 'Take back the tower', goal: 'Take the tower', keep: 'Hold the tower', tags: { lifts: 'Start', cats: 'Take', flak: 'Blow up' },
  pick: 'The Coalition attacks. The Iron Pact holds the ship until night.', title: ['Take the ship', 'Hold the ship until evening'],
  steps: [['Start the lifts, take the catapults, blow up the deck guns: do two of the three', 'Take the tower on the deck', 'Hold it until night falls'], ['Keep the lifts still, the catapults and the deck guns', 'What is lost can be won back for a short time', 'If two are gone, hold the tower']],
  first: ['Start the lifts, take the catapults, blow up the deck guns. Any two open the way to the tower', 'The ship is a machine: a catapult puts you in a jet. Keep the lifts still, the catapults and the deck guns'],
};

export class Island extends Operation {
  lure = { lifts: 1.1, cats: 0.8, flak: 2.6 };
  reserve = 720;
  lay() {
    Object.assign(SAY, WORDS); this.txt = TXT; const M = this.R.map, set = (f, i, x, z) => ({ ...POINTS[f.lock][i], id: f.id, i, x, z, at: [{ x, z }] }), A = this.lock('lifts'), C = this.lock('cats'), K = this.lock('flak');
    this.points = { [A.id]: [set(A, 0, ...CONTROL)], [C.id]: CATAPULTS.map(([x, z], i) => set(C, i, x, z)), [K.id]: FLAK.map(([x, z], i) => set(K, i, x, z)) }; for (const p of this.points[K.id]) this.box(p, 2.4, 2.4, 1.3); { const p = this.points[A.id][0]; this.box({ x: p.x - 1.5, z: p.z }, 1.2, 2.2, 1.9); } M.lifted = false;
  }
  front(f) { return { w: f, out: 0 }; }
  /** The ways for people and for wheels, once with the lifts standing still up in the deck and once with them running. */
  roads() {
    const R = this.R, M = R.map, F = M.field, W = R.match, box = [-130, -190, 110, 240], goals = [...W.flags, ...W.bases], doors = W.flags.filter((f) => f.camp === undefined).flatMap((f) => f.doors || []); this.walk = [...goals, ...doors, ...this.points[this.lock('cats').id], ...this.points[this.lock('flak').id]]; const rim = []; for (let z = box[1]; z < box[3]; z++) for (let x = box[0]; x < box[2]; x++) if (lifts.some((l) => near(l, { x: x + 0.5, z: z + 0.5 }, 1.5)) && M.solids.near(x + 0.5, z + 0.5, 0.4).length === 0) rim.push(F.idx(x + 0.5, z + 0.5));
    this.sides = [false, true].map((run) => { M.lifted = run; F.cost = F.cost.slice(); F.recost(M.pace, box); for (const k of rim) F.block[k] = F.cost[k] === 255 ? 1 : 0; F.broad(M); const flows = this.walk.map((g) => { const o = F.open(g.x, g.z, 12) || g; return F.flow(o.x, o.z); }), wide = W.flags.map((g) => Object.fromEntries(['tank', 'jeep'].map((k) => { const o = F.roomy(g.x, g.z, F.wide[k]); return [k, F.flow(o.x, o.z, 65000, F.wide[k])]; }))); return { cost: F.cost, broad: F.wide, flows, wide }; });
    for (const k of rim) F.block[k] = 0; M.lifted = false; this.use(0);
  }
  use(i) { if (this.side === i) return; const S = this.sides[i], F = this.R.map.field; this.side = i; F.cost = S.cost; F.wide = S.broad; F.two = null; this.walk.forEach((g, n) => (g.flow = S.flows[n])); this.R.match.flags.forEach((f, n) => (f.wide = S.wide[n])); }
  build(scene) { return new Shipworks(this, scene); }
  fresh() { return { ...super.fresh(), run: 0, jets: [0, 0] }; }
  start() { super.start(); this.burst = this.sent = 0; this.use(0); for (const l of lifts) height(l, S.y); this.next_ = 0; }
  cut(f, T) { const b = this.R.match.bases[T]; return this.R.map.field.far(f.wide.tank, b.x, b.z) > 5000; }
  mans() { return false; }
  swift() { return 1; }
  shoutFor(T) { return T.P.k === 'switch' ? (T.mend ? 'I am stopping them, cover me!' : 'I am starting the lifts, cover me!') : T.P.k === 'cat' ? 'Our flag goes up, watch my back!' : T.mend ? 'I will repair it, keep them away!' : 'I will set the charge, cover me!'; }

  // --- the lifts ------------------------------------------------------------------------------------------------------------------------------
  get running() { const q = this.o && this.who(this.lock('lifts')); return !!q && (q.s === 2 || !!q.b[0]); }
  /** Where lift `i` should be: a while down at the quay, up, a while in the deck, down. The other one does the same half a round later. */
  level(i) { const t = this.o.run; if (!t) return S.y; const k = (t + (i * ROUND) / 2) % ROUND, up = k < PAUSE ? 0 : k < PAUSE + RISE ? (k - PAUSE) / RISE : k < 2 * PAUSE + RISE ? 1 : 1 - (k - 2 * PAUSE - RISE) / RISE; return QUAY + 0.05 + (S.y - QUAY - 0.05) * clamp(up, 0, 1); }
  carry(dt) { for (const l of lifts) { const y = l.y + clamp(this.level(l.i) - l.y, -2.4 * dt, 2.4 * dt); l.moves = Math.abs(y - l.y) > 1e-4; height(l, y); } this.use(this.running ? 1 : 0); }

  // --- the catapults --------------------------------------------------------------------------------------------------------------------------
  holds(i) { const q = this.who(this.lock('cats')); return q.s === 2 || q.b[i] ? this.att : this.def; }
  /** The next catapult of this side, for a jet that starts (plane.js), or none. */
  catapult(T) { if (!this.o) return null; const L = [0, 1].filter((i) => this.holds(i) === T); if (!L.length) return null; const i = L[this.next_++ % L.length], [x] = CATAPULTS[i]; this.o.jets[i]++; return { x: x + (i ? -3.6 : 4), z: -84, y: S.y, end: S.z - 168 }; }
  jet(s) { return this.R.fleet.list.find((v) => v.K.jet && v.home === s.team && v.parked && v.state === 'ready' && v.room(s)); }
  task(s, p, far, bot = false) {
    const T = super.task(s, p, far, bot); if (T || bot || !this.o || this.R.match.over || s.ride) return T; const i = CATAPULTS.findIndex(([x, z]) => Math.hypot(x - p.x, z - p.z) < 4.2); if (i < 0 || this.holds(i) !== s.team || !this.jet(s)) return null; return { key: `j${i}`, fly: i, x: CATAPULTS[i][0], z: CATAPULTS[i][1], text: 'Climb into a jet', k: this.seats?.get(s)?.k || 0 };
  }
  work(s, T, dt) {
    if (T?.fly === undefined) { super.work(s, T, dt); return; } if (this.R.guest()) return; const L = (this.seats ||= new Map()), W = L.get(s) || { k: 0 }; W.t = this.R.match.now; L.set(s, W); if (W.done) return; W.k += dt / 1.2; if (W.k < 1) return; W.done = true; W.k = 0; const v = this.jet(s); if (v) v.board(s, 0);
  }

  // --- the deck guns --------------------------------------------------------------------------------------------------------------------------
  drops(s, left) { const T = s.team; return this.o && T === this.att && this.who(this.lock('flak')).s === 2 ? [{ kind: 'drop', g: (this.zone ||= { id: 'zone', x: ZONE[0], z: ZONE[1], name: 'the ship' }), name: 'Jump onto the ship', x: ZONE[0], z: ZONE[1], ok: left <= 0, wait: left }] : []; }
  fire(dt) {
    const f = this.lock('flak'), q = this.who(f), n = q.s === 2 ? 0 : 2 - q.b.filter(Boolean).length; if (this.o.ph === 'dawn' || !n || (this.burst -= dt) > 0) return; this.burst = rand(1.6, 2.6) / n; const R = this.R, P = this.points[f.id][0], v = R.fleet.list.filter((o) => o.K.air && !o.K.still && !o.K.chute && o.live && o.up && !o.down && !o.cat && o.side === this.att && flat(o.pos, P) < SKY).sort((a, b) => flat(a.pos, P) - flat(b.pos, P))[0]; if (!v) return;
    this.o.shot[1]++; const p = v.pos.clone().add(V(rand(-9, 9), rand(-4, 5), rand(-9, 9))); R.world.cloud?.(p); R.audio.play('explosion_far', { at: p, vol: 0.5 }); if (Math.random() < 0.4) v.hurt(v.K.hp * rand(0.05, 0.1), pick(R.match.armies[this.def].filter((m) => !m.human)) || null, { id: 'flak38' });
  }
  /** Two catapults, two guns: every squad goes to the one that is worth it. */
  send() {
    const F = this.R.map.field; for (const k of ['cats', 'flak']) { const f = this.lock(k), q = this.who(f), P = this.points[f.id]; if (q.s === 2) continue; for (const T of [0, 1]) { const used = [0, 0]; for (const sq of this.R.match.squads[T]) { if (sq.goal !== f || sq.order || !sq.alive.length || sq.leader?.alive) { if (P.includes(sq.via)) sq.via = null; continue; } const p = sq.alive[0].pos, L = P.filter((o) => !!q.b[o.i] !== (T === this.att)), best = (L.length ? L : P).map((o) => [o, F.far(o.flow, p.x, p.z) + used[o.i] * 90]).sort((a, b) => a[1] - b[1])[0][0]; used[best.i]++; if (sq.via !== best && (!sq.via || P.includes(sq.via))) sq.via = best; } } }
  }

  update(dt) { super.update(dt); const o = this.o; if (!o) return; o.run = this.running ? o.run + dt || dt : 0; if ((this.sent -= dt) <= 0) { this.sent = 1; this.send(); } if (this.seats) for (const [s, W] of this.seats) if (this.R.match.now - W.t > 0.3) this.seats.delete(s); this.carry(dt); }

  // --- in words -------------------------------------------------------------------------------------------------------------------------------
  line(T) { const L = super.line(T); if (this.running) L.push('The lifts are running'); return L; }
  hints(s) { const L = super.hints(s); if (this.o && s.alive && !s.ride) CATAPULTS.forEach(([x, z], i) => { const d = Math.hypot(x - s.pos.x, z - s.pos.z); if (this.holds(i) === s.team && d < 44 && d > 4 && this.jet(s)) L.push({ id: `jet${i}`, p: V(x, S.y + 3.4, z), txt: 'A jet is ready' }); }); return L; }
  show(dt) { if (!this.o) return; if (this.R.guest()) this.carry(dt); super.show(dt); }
  take(o) { if (!o) return; for (const q of this.spots) this.raise(q, o.sp[q.i] >= 1); }
}
