import { V, clamp, pick, rand } from '../math.js';
import { WATER } from './land.js';
import { MAP } from './maps/index.js';
import { Works } from './works.js';

// Operations: one side attacks, the other defends, and it is not flags that decide but machines. Three of them hold up the defence: the
// bridge that is gone, the guns, the radio. One rule for all of them: break it, then keep them from repairing it for fifty seconds, and
// it is gone for good. Two of the three, and the heart of the town opens. Take that and hold it through the evening, and the day is won.
//
// `S.op` is all a guest has to know, plain numbers: ph (dawn, day, dusk), res (soldiers the attackers have left), and for every machine
// s (0 works, 1 broken, 2 gone for good), t (seconds until then), and for each of its points w (work), b (broken), f (fuse), r (repair);
// sp: how far each piece of cover is built; shot: how often the guns have fired.

const flat = (p, q) => Math.hypot(p.x - q.x, p.z - q.z), secs = (t) => Math.max(0, Math.ceil(t)), NO = -60;
export const DAWN = 90, DAY = 900, DUSK = 90, HOLD = 50, RESERVE = 410, BONUS = 60, SPOT = 7, FUSE = 4, ARM = 3.3;
export const SALVO = 42;
const TOUGH = 900, LOB = 0.6;                // lobbed shells find a gun less well than a straight shot or a charge

/** What can be done at the points of each machine: seconds of work for one person to break it and to repair it, and who is good at it. */
export const POINTS = {
  bridge: [{ k: 'deck', act: 'Build the bridge', T: 40, back: 'Blow up the bridge', fix: 9, good: 'support', bad: 'assault', boom: 'back' }],
  guns: [{ k: 'gun', act: 'Blow up this gun', T: 9, back: 'Repair this gun', fix: 11, good: 'assault', bad: 'support', boom: 'act' }, { k: 'gun', act: 'Blow up this gun', T: 9, back: 'Repair this gun', fix: 11, good: 'assault', bad: 'support', boom: 'act' }],
  radio: [{ k: 'cable', act: 'Cut the cable', T: 10, back: 'Mend the cable', fix: 5, good: 'scout', bad: 'support' }, { k: 'power', act: 'Blow up the generator', T: 17, back: 'Repair the generator', fix: 13, good: 'assault', bad: 'support', boom: 'act' }],
};
export const NEED = { bridge: 1, guns: 2, radio: 1 };
/** Said to each side: over the machine, on the card, when it breaks, and the first time somebody comes close. */
export const SAY = {
  bridge: { hit: 'Build the bridge', how: 'Stand at either end and hold E', mend: 'Blow up the bridge', fixed: 'The bridge is blown up again', fixing: 'Blowing up the bridge', doing: 'Building the bridge', gone: ['The bridge stands', 'Our tanks can cross'], lost: ['They have a bridge', 'Their tanks can cross now'], see: ['The bridge is gone', 'You can wade, tanks cannot. Hold E at the posts to build it'], own: ['They want to cross here', 'Stop whoever tries to build the bridge'], hurt: 'The bridge is built', guard: 'They will try to blow it up' },
  guns: { hit: 'Blow up the guns', how: 'Hold E at each of the two guns. From far away it takes long, and they fire back', mend: 'Repair the guns', fixed: 'The guns are repaired', gone: ['The guns are ours', 'Press E at one to aim it yourself'], lost: ['We lost the guns', 'They have turned them round on us'], see: ['These guns shell us', 'Hold E at each one to set a charge, then run'], own: ['Our guns', 'They fire by themselves. Press E at one to aim it yourself'], hurt: 'Both guns are out', some: ['One gun is out', 'Now the other one', 'We lost a gun', 'Repair it before they get the other one'], guard: 'They will try to repair them' },
  radio: { hit: 'Silence the radio', how: 'Follow the lights on the ground: cut the cable or blow up the generator', mend: 'Give the radio power', fixed: 'The radio works again', gone: ['The radio is dead', 'Hardly any new tanks for them, and their guns fire blind'], lost: ['We lost the radio', 'Hardly any new tanks for us, and our guns fire blind'], see: ['This radio calls their tanks', 'It lives on the cable. Follow the lights to the generator'], own: ['Our radio', 'It calls our tanks and aims the guns. Watch the cable'], hurt: 'The radio is off', guard: 'They will try to mend it' },
};

/** What the day is about, in the words of this town. */
export const TOWN = {
  opens: 'One more and the town square opens', take: 'Now take the town square', fall: 'Fall back to the town square', ours: ['The square is ours', 'Hold it until night falls and the day is won'], theirs: ['They have the square', 'Take it back before night falls'], lost: ['We lost the square', 'Take it again'], again: ['The square is ours again', 'Hold it until evening'],
  coming: 'Our guns fire now. Hold until evening', early: 'Our guns are not ready yet', hold: 'Hold the square', back: 'Take back the square', goal: 'Take the town square', keep: 'Hold the town square',
  tags: { bridge: 'Build', guns: 'Blow up', radio: 'Silence' }, pick: 'The Coalition attacks. The Iron Pact holds the town until night.', title: ['Take the town in one day', 'Hold the town until evening'],
  steps: [['Build the bridge, blow up the guns, silence the radio: do two of the three', 'Take the town square', 'Hold it until night falls'], ['Keep the bridge down, the guns and the radio working', 'What breaks can be repaired for a short time', 'If two are gone, hold the town square']],
  first: ['Build the bridge, blow up the guns, silence the radio. Any two open the way into town', 'Keep the bridge down and the guns and the radio working. If they get two of the three, the town is open'],
};

export class Operation {
  constructor(R, scene) {
    const O = MAP.op, F = R.match.flags; Object.assign(this, { R, att: O.att, def: 1 - O.att, need: O.need, heart: F.find((f) => f.id === O.heart), locks: F.filter((f) => f.lock), camps: F.filter((f) => f.camp !== undefined) }); this.load = new Map(); this.claims = new Map(); this.hurt = new Map(); this.learned = new Map(); this.next = [0, 0]; this.focus = null; this.txt = TOWN; this.points = {}; this.pits = []; this.lay(MAP.op); this.cover(); this.roads(); this.works = this.build(scene); document.body.classList.add('operation');
  }
  /** Where everything stands. */
  lay(O) {
    const R = this.R, M = R.map, bs = M.bridges, b = (this.span = [...bs].sort((p, q) => flat(p, this.lock('bridge')) - flat(q, this.lock('bridge')))[0]), c = Math.cos(b.yaw), s = Math.sin(b.yaw), wood = (b.wood = true), end = (k) => ({ x: b.x + k * (b.l + 3.4) * c + b.w * 0.55 * s, z: b.z - k * (b.l + 3.4) * s + b.w * 0.55 * c }), E = [end(1), end(-1)].sort((p, q) => q.x - p.x);
    // Where everything stands. `at`: places to work from, the attackers' end of the bridge first.
    const P = (this.points = {}), put = (f, i, x, z, w, d, more = {}) => { const o = this.seat(x, z, w, d); return { ...POINTS[f.lock][i], id: f.id, i, x: o.x, z: o.z, at: [o], ...more }; }; this.pits = R.fleet.list.filter((v) => v.K.pit);
    for (const f of this.locks) {
      if (f.lock === 'bridge') P[f.id] = [{ ...POINTS.bridge[0], id: f.id, i: 0, x: b.x, z: b.z, at: E }];
      else if (f.lock === 'guns') { const a = put(f, 0, f.x, f.z - 8, 5, 5); this.box(a, 2.9, 1.9, 1.1); P[f.id] = [a, put(f, 1, f.x, f.z + 8, 5, 5)]; this.box(P[f.id][1], 2.9, 1.9, 1.1); this.pits.forEach((v, i) => { v.pad = { x: P[f.id][i].x, z: P[f.id][i].z, yaw: -Math.PI / 2 }; }); }
      else { const m = this.seat(O.mast?.[0] ?? f.x - 6, O.mast?.[1] ?? f.z, 4, 4), g = put(f, 1, O.gen?.[0] ?? f.x + 14, O.gen?.[1] ?? f.z + 16, 4, 3); this.box(m, 1.4, 1.4, 9); this.box(g, 2.3, 1.4, 1.5); P[f.id] = [put(f, 0, (m.x + g.x) / 2 + 3, (m.z + g.z) / 2 - 3, 1.6, 1.6), g]; this.mast = m; }
    }
  }
  /** Where a line of cover for this machine is put, and what the defenders' side of it is. */
  front(f) { return f.lock === 'bridge' ? { w: this.points[f.id][0].at[1], out: 24 } : { w: f, out: 0 }; }
  cover() {
    const M = this.R.map;
    // Cover the defenders can put up: in front of every machine and the square, facing the river.
    this.spots = []; for (const f of [...this.locks, this.heart]) { const { w, out } = this.front(f), r = f === this.heart ? 24 : 13; [-1.05, -0.35, 0.35, 1.05].forEach((a, i) => { const name = i === 2 ? 'Barricade_Tank' : 'Sandbags_Straight', K = M.props.kind(name), x = w.x + Math.cos(a) * r - out, z = w.z + Math.sin(a) * r, yaw = Math.PI / 2 - a, o = this.seat(x, z, K.d, K.w, 9); if (!o.ok || this.spots.some((q) => flat(q, o) < 4)) return; const q = { i: this.spots.length, f, name, K, x: o.x, z: o.z, yaw, y: M.land.at(o.x, o.z) }; q.b = M.solids.put(o.x, o.z, K.w * 0.95, K.d * 0.9, K.h, yaw, q.y, 'prop'); q.b.on = false; for (const k of [-1, 1]) { const nx = Math.sin(yaw) * k, nz = Math.cos(yaw) * k, d = K.d / 2 + 0.6; M.field.nook({ x: o.x + nx * d, z: o.z + nz * d, nx, nz, low: K.h < 1.5, b: q.b }); } this.spots.push(q); }); }
  }
  roads() {
    const R = this.R, M = R.map, bs = M.bridges, b = this.span;
    // For anything on wheels or tracks the river is a wall, until the bridge stands.
    M.moat = (x, z) => M.wetness(x, z) < 0.5 && M.land.at(x, z) < WATER - 0.3; const L = M.field; L.broad(M); const W = MAP.size[0] / 2, H = MAP.size[1] / 2; for (const k of ['tank', 'jeep']) for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = i * 2 + 1 - W, z = j * 2 + 1 - H; if (M.moat(x, z) || bs.some((o) => o !== b && flat(o, { x, z }) < o.l + 1)) L.wide[k][j * W + i] = 0; } R.fleet.scout();
  }
  build(scene) { return new Works(this, scene); }
  /** 1: the valley is full of mist. It lies there at dawn and is gone about four minutes after the attack began. Worked out from the clock, so everybody sees the same. */
  get mist() { const o = this.o; if (!MAP.mist || !o || o.ph === 'dusk') return 0; const t = o.ph === 'dawn' ? 0 : DAY - this.R.match.time; return 1 - clamp((t - 50) / 200, 0, 1); }
  veiled(p) { const k = this.mist; return k * clamp((MAP.mist?.top - (p.y ?? this.R.map.land.at(p.x, p.z))) / 4, 0, 1) > 0.45; }
  lock(kind) { return this.locks.find((f) => f.lock === kind); }
  /** The closest flat and free spot. The same on every computer: nothing here is left to chance. */
  seat(x, z, w, d, far = 26) {
    const M = this.R.map, ok = (a, b) => M.fits(a, b, w, d, 0, 0.7) && Math.max(...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => M.land.at(a + (u * w) / 2, b + (v * d) / 2))) - M.land.at(a, b) < 0.55; if (ok(x, z)) return { x, z, ok: true };
    for (let r = 1.5; r < far; r += 1.5) for (let i = 0; i < 16; i++) { const a = x + Math.cos(i * 0.3927) * r, b = z + Math.sin(i * 0.3927) * r; if (ok(a, b)) return { x: a, z: b, ok: true }; } return { x, z, ok: false };
  }
  box(p, w, d, h) { const M = this.R.map, b = M.solids.put(p.x, p.z, w, d, h, 0, M.land.at(p.x, p.z), 'prop'); M.field.stamp(b); return b; }
  get o() { return this.R.S.op; }
  who(f) { return this.o.m[f.id]; }

  // --- a day begins -----------------------------------------------------------------------------------------------------------------
  fresh() { const m = {}; for (const f of this.locks) { const n = POINTS[f.lock].length, z = () => Array(n).fill(0); m[f.id] = { s: 0, t: 0, w: z(), b: z(), f: z(), r: z() }; } return { ph: 'dawn', res: this.reserve ?? RESERVE, m, sp: Array(this.spots.length).fill(0), shot: [0, 0] }; }
  start() {
    const R = this.R, M = R.match, own = (f, t) => { f.owner = t; f.hold = t ? 1 : -1; }; R.S.op = this.fresh(); for (const f of M.flags) own(f, this.def); for (const f of this.camps) own(f, f.camp); for (const b of R.map.bridges) R.span(b, false, true); for (const q of this.spots) this.raise(q, false);
    this.prey = null; this.toil = new Map(); this.load.clear(); this.claims.clear(); this.hurt.clear(); this.learned.clear(); this.next = [SALVO * 0.4, SALVO * 0.9]; this.focus = null; this.turn = 0; M.time = DAWN; this.gates();
  }
  gates() { const o = this.o; if (!o) return; for (const f of this.camps) f.shut = true; for (const f of this.locks) { const q = o.m[f.id]; f.shut = q.s === 2; f.lit = q.s === 1 || q.f.some((t) => t > 0); } this.heart.shut = !this.open; }
  get done() { return this.locks.filter((f) => this.who(f).s === 2).length; }
  get open() { return this.done >= this.need; }
  works_(kind) { const q = this.who(this.lock(kind)); return q.b.filter(Boolean).length < NEED[kind]; }
  /** Can this place be reached on wheels by this side? */
  cut(f, T) { return T === this.att && this.works_('bridge') && f.x < this.span.x - 4; }

  // --- hands on a machine ---------------------------------------------------------------------------------------------------------------
  /** What this soldier could do here: { key, text, k, x, z }. */
  task(s, p, far = ARM, bot = false) {
    const o = this.o; if (!o || this.R.match.over) return null; let best = null, bd = far; const see = (key, x, z, make) => { const d = Math.hypot(x - p.x, z - p.z); if (d < bd && !(bot && this.busy(key, s))) { bd = d; best = { key, x, z, ...make }; } };
    for (const f of this.locks) { const q = o.m[f.id]; if (q.s === 2) continue; this.points[f.id].forEach((P, i) => { if (q.f[i] > 0 || !!q.b[i] === (s.team === this.att)) return; const mend = !!q.b[i]; if ((P.walk || P.shut) && !mend) return; P.at.forEach((a, n) => { if (bot && P.at.length > 1 && n !== (s.team === this.att ? 0 : 1)) return; see(`${f.id}${i}`, a.x, a.z, { P, f, i, mend, text: mend ? P.back : P.act, k: mend ? q.r[i] : q.w[i] }); }); }); }
    if (s.team === this.def) for (const q of this.spots) if (o.sp[q.i] < 1) see(`s${q.i}`, q.x, q.z, { spot: q, text: q.K.h > 1.2 && /Barr/.test(q.name) ? 'Put up a tank trap' : 'Put up sandbags', k: o.sp[q.i] }); return best;
  }
  busy(key, s) { const C = this.claims.get(key), now = this.R.match.now; if (!C) return false; for (const [m, t] of C) if (now - t > 1.5 || !m.alive) C.delete(m); return !C.has(s) && C.size >= (key[0] === 's' ? 1 : 2); }
  claim(key, s) { let C = this.claims.get(key); if (!C) this.claims.set(key, (C = new Map())); C.set(s, this.R.match.now); }
  /** At most two of each side at each machine are the ones who do the work, whatever happens around them. */
  keen(key, s) { const now = this.R.match.now, k = key + s.team, L = (this.toil.get(k) || []).filter(([m, t]) => m.alive && now - t < 3), me = L.find(([m]) => m === s); if (me) me[1] = now; else if (L.length < 2) L.push([s, now]); this.toil.set(k, L); return !!me || L.some(([m]) => m === s); }
  shoutFor(T) { return T.P.k === 'deck' ? (T.mend ? 'I will set the charge, cover me!' : 'I am building, cover me!') : T.mend ? 'I will repair it, keep them away!' : T.P.k === 'cable' ? 'I will cut it, watch my back!' : 'I will set the charge, cover me!'; }
  /** May this side sit down at gun `i`? The defenders while it works, the attackers once both are theirs. */
  mans(i, T) { const o = this.o; if (!o || o.ph === 'dawn') return false; const q = this.who(this.lock('guns')); return q.s === 2 ? T === this.att : T === this.def && !q.b[i]; }
  /** One moment of work. Friends make it faster, up to a point. */
  work(s, T, dt) { if (this.R.guest() || !T) return; const good = T.spot ? 'support' : T.mend ? T.P.bad : T.P.good; const L = this.load.get(T.key) || { n: 0, T, s }; L.n += dt * (s.human ? 1.6 : 0.7) * (s.cls === good ? 1.6 : 1); L.T = T; if (s.human || !L.s?.alive) L.s = s; this.load.set(T.key, L); this.claim(T.key, s); if (s.human) this.R.match.did?.(s, 'mend', dt / 60); }
  /** Soldiers nobody is looking at do the same, a little slower. */
  far(s, dt) { if (s.foe || s.ride || this.R.match.over) return; const T = this.task(s, s.pos, 24, true); if (T) this.work(s, T, dt * 0.7); }

  hands(dt) {
    const o = this.o; for (const [key, { n, T, s }] of this.load) {
      const k = Math.min(n, dt * 2.4); if (T.spot) { const i = T.spot.i, was = o.sp[i]; if (was >= 1) continue; o.sp[i] = Math.min(1, was + k / SPOT); this.knock(T, 'impact_wood', dt); if (o.sp[i] >= 1) { this.raise(T.spot, true); s.score += 40; if (s.human) this.of(s)?.hud.note('Built', '+40', 1.4); } continue; }
      const q = o.m[T.f.id], i = T.i; if (q.s === 2 || q.f[i] > 0 || !!q.b[i] !== T.mend) continue; const L = T.mend ? q.r : q.w; L[i] = Math.min(1, L[i] + k / (T.mend ? T.P.fix : T.P.T)); this.knock(T, T.f.lock === 'bridge' ? 'impact_wood' : 'impact_metal', dt); if (L[i] < 1) continue;
      s.score += 200; this.R.match.did?.(s, 'charge'); L[i] = 0; if (T.P.boom === (T.mend ? 'back' : 'act')) { q.f[i] = FUSE; this.R.audio.play('charge_place', { at: V(T.x, this.R.map.land.at(T.x, T.z) + 0.6, T.z) }); for (const p of this.R.people()) if (p.s?.alive && flat(p.s.pos, T.P) < 16) p.hud.banner('Charge set', 'Get away from it', 2.4); } else this.flip(T.f, i, s); this.by = s;
    }
    // Work nobody goes on with is lost again, slowly.
    for (const f of this.locks) { const q = o.m[f.id]; if (!this.points[f.id][0].walk) for (let i = 0; i < q.w.length; i++) { if (!this.load.has(`${f.id}${i}`)) { q.w[i] = Math.max(0, q.w[i] - dt / 45); q.r[i] = Math.max(0, q.r[i] - dt / 30); } } } this.load.clear();
  }
  knock(T, id, dt) { if (Math.random() < dt * 2.2) this.R.audio.play(id, { at: V(T.x, this.R.map.land.at(T.x, T.z) + 0.6, T.z), vol: 0.5 }); }
  of(s) { return this.R.people().find((p) => p.s === s); }
  /** A point breaks, or works again. */
  flip(f, i) {
    const o = this.o, q = o.m[f.id], W = SAY[f.lock], R = this.R; q.b[i] = q.b[i] ? 0 : 1; q.w[i] = q.r[i] = 0; this.hurt.delete(`${f.id}${i}`); if (f.lock === 'bridge') R.span(this.span, !!q.b[0]);
    const n = q.b.filter(Boolean).length, off = n >= NEED[f.lock]; if (off && q.s === 0) { q.s = 1; q.t = HOLD; const early = o.ph === 'dawn'; this.shout(f, W.hurt, `${early ? 'Hold it until the attack begins' : `Hold for ${HOLD} seconds`}. ${W.guard}`, W.hurt, early ? `${W.mend} before the attack begins` : `${W.mend} within ${HOLD} seconds`, true); } else if (!off && q.s === 1) { q.s = 0; q.t = 0; this.shout(f, W.fixed, 'Break it again', W.fixed, 'Now keep them away from it', false); }
    else if (q.b[i] && W.some) this.shout(f, ...W.some, true); this.wake(f);
  }
  shout(f, a, b, c, d, good, t = 4) { for (const p of this.R.people()) { const we = p.s.team === this.att; p.hud.banner(we ? a : c, we ? b : d, t); p.audio.play(we === good ? 'flag_ours' : 'flag_lost'); } }
  wake(f) { for (const q of this.R.match.squads.flat()) { if (q.goal === f || Math.random() < 0.35) q.t = Math.min(q.t, rand(0.3, 2)); q.age = 99; } }

  // --- time goes by ------------------------------------------------------------------------------------------------------------------------
  update(dt) {
    const o = this.o, R = this.R, M = R.match; if (!o) return; const fog = this.mist > 0.4; if (MAP.mist && fog !== this.fog) { if (this.fog && o.ph === 'day' && M.time < DAY - 60) this.shout(null, 'The mist is lifting', 'From the hill they can see you now', 'The mist is lifting', 'Now you can see them down in the valley', false, 4); this.fog = fog; } R.S.sky = o.ph === 'dawn' ? 'dawn' : o.ph === 'dusk' || M.time < 150 ? 'dusk' : 'field'; this.hands(dt); this.gates();
    for (const f of this.locks) {
      const q = o.m[f.id]; for (let i = 0; i < q.f.length; i++) if (q.f[i] > 0) { const was = secs(q.f[i]); q.f[i] = Math.max(0, q.f[i] - dt); const P = this.points[f.id][i], at = V(P.x, R.map.land.at(P.x, P.z) + 0.8, P.z); if (secs(q.f[i]) !== was) R.audio.play('charge_beep', { at }); if (!q.f[i]) { if (P.k === 'deck') at.y = this.span.y + 0.5; R.world.explode(at, { r: 6.5, dmg: 170, by: this.by || null, id: 'fuel', steel: 1 }); R.world.plume?.(at); if (P.boom === 'act' ? !q.b[i] : q.b[i]) this.flip(f, i); } }
      if (q.s === 1 && o.ph !== 'dawn' && (q.t -= dt) <= 0) this.lose(f);      // before the attack begins nothing is lost for good
    }
    this.fire(dt);
    if ((this.turn -= dt) <= 0) { this.turn = rand(70, 110); const L = this.locks.filter((f) => this.who(f).s < 2 && f !== this.focus); this.focus = pick(L.length ? L : this.locks); }
    for (const p of R.people()) if (p.s?.alive && !p.s.ride) this.teach(p);
  }
  fire(dt) {
    const o = this.o, R = this.R, M = R.match;
    // The guns: every working one fires where the attackers stand together. Without the radio nobody tells them where that is.
    if (o.ph !== 'dawn') this.points[this.lock('guns').id].forEach((P, i) => { const q = this.who(this.lock('guns')), gone = q.s === 2, own = gone ? this.att : this.def; if ((q.b[i] && !gone) || this.pits[i]?.crew[0]) { this.next[i] = SALVO * 0.5; return; } if ((this.next[i] -= dt) > 0) return; this.next[i] = SALVO * (gone ? 1.8 : 1) * rand(0.9, 1.15);
      const H = this.prey, hunt = !gone && H && M.now - H.t < 15 && H.s.alive ? H.s : null, at = hunt ? hunt.pos : this.crowd(1 - own), s = pick(M.armies[own].filter((m) => !m.human)); if (!at || !s) return; if (hunt) this.of(hunt)?.hud.banner('Their guns have found you', 'Move!', 3); const k = (gone || this.works_('radio')) && !this.veiled(at) ? 7 : 24, y = Math.atan2(-(at.x - P.x), -(at.z - P.z)); if (this.pits[i]) this.pits[i].yaw = y; o.shot[i]++; R.salvo(s, { x: at.x + rand(-k, k), z: at.z + rand(-k, k) }, 4); });
  }
  crowd(T) { const L = this.R.match.armies[T].filter((s) => s.alive && !s.ride), foes = this.R.match.armies[1 - T]; let best = null, bn = 1; for (const s of L) { const n = L.filter((m) => flat(m.pos, s.pos) < 13).length; if (n > bn && !foes.some((e) => e.alive && flat(e.pos, s.pos) < 17)) { bn = n; best = s.pos; } } return best; }
  /** Nobody repaired it in time. */
  lose(f) {
    const o = this.o, q = o.m[f.id], W = SAY[f.lock], M = this.R.match, was = this.open; q.s = 2; q.t = 0; f.owner = this.att; f.hold = this.att ? 1 : -1; o.res += BONUS; for (const s of f.men || []) if (s.team === this.att) { s.score += 200; M.did?.(s, 'take'); } this.gates(); const n = this.need - this.done, more = this.open ? (was ? '' : this.txt.take) : this.txt.opens;
    this.shout(f, W.gone[0], `${W.gone[1]}. ${more}`, W.lost[0], `${W.lost[1]}. ${this.open ? (was ? '' : this.txt.fall) : ''}`, true, 6); this.wake(f); if (this.open && !was) for (const s of M.squads.flat()) { s.goal = null; s.t = rand(0.2, 1.5); }
  }
  judge() {
    const o = this.o, M = this.R.match, H = this.heart, A = this.att; M.points[A] = this.done * 100 + (o.ph === 'dusk' ? 100 : 0); M.points[this.def] = 100;
    if (o.ph === 'dawn') { if (M.time <= 0) { o.ph = 'day'; M.time = DAY; this.shout(null, 'The attack begins', `${o.res} soldiers. From now on every one counts`, 'They are coming', this.txt.coming, true); for (const p of this.R.people()) p.audio.play('whistle'); } return true; }
    if (o.ph === 'day' && this.open && H.owner === A) { o.ph = 'dusk'; this.left = Math.max(60, M.time); M.time = DUSK; this.shout(null, ...this.txt.ours, ...this.txt.theirs, true, 6); this.wake(H); }
    else if (o.ph === 'dusk' && H.owner !== A) { o.ph = 'day'; M.time = this.left; this.shout(null, ...this.txt.lost, ...this.txt.again, false, 5); }
    if (o.ph === 'dusk') { if (M.time <= 0) M.finish(A, 'operation'); return true; }
    if (M.time <= 0 && H.near[A] > H.near[this.def] && this.open) { M.time = 0; return true; }      // still fighting for it: the evening waits
    if (M.time <= 0 || (o.res <= 0 && !M.armies[A].some((s) => s.alive))) M.finish(this.def, 'operation'); return true;
  }
  /** Nobody starts on the square itself, or it could never be taken. */
  shuts(p, T) { return p.kind === 'flag' && (p.g === this.heart || p.g.owner !== T); }
  passed(s) { const o = this.o; if (o && s.team === this.att && o.ph !== 'dawn' && o.res > 0 && --o.res % 50 === 0 && o.res) this.R.tell(this.att, `${o.res} soldiers left`, '', 2.4); }
  back(s) { return !(s.team === this.att && this.o?.res <= 0); }
  hold(f) { if (f === this.heart && !f.shut) return false; f.pull = 0; f.hold = f.owner ? 1 : -1; return true; }
  swift(v) { return v.home === this.def && !this.works_('radio') ? 0.2 : 1; }

  /** Big explosions count too: a tank can shell a gun, a bomb can bring down the new bridge. */
  blast(p, w) {
    const o = this.o; if (!o || this.R.guest() || !(w.dmg >= 90) || w.id === 'fuel') return; const by = w.by && this.R.world.who(w.by), hit = (key, x, z, r, most) => { if (Math.hypot(p.x - x, p.z - z) > r + w.r * 0.45) return false; const n = (this.hurt.get(key) || 0) + Math.min(w.dmg, 320) * (/mortar|field/.test(w.id) ? LOB : 1); this.hurt.set(key, n); return n >= most; };
    for (const f of this.locks) { const q = o.m[f.id]; if (q.s === 2) continue; this.points[f.id].forEach((P, i) => { if (P.still || P.k === 'cable' || (P.k === 'deck' ? !q.b[i] || by?.team === this.att : q.b[i] || by?.team !== this.att)) return; if (hit(`${f.id}${i}`, P.x, P.z, P.k === 'deck' ? 7 : 1.5, TOUGH)) { q.f[i] = 0; this.flip(f, i); } else if (P.k === 'gun' && this.hurt.has(`${f.id}${i}`) && by && Math.hypot(p.x - P.x, p.z - P.z) < 1.5 + w.r * 0.45) { const now = this.R.match.now; if (!this.prey || now - this.prey.t > 15) { this.next = this.next.map((n) => Math.min(n, rand(2, 5))); this.wake(f); } this.prey = { s: by, t: now }; } }); }
    for (const q of this.spots) if (o.sp[q.i] >= 1 && hit(`s${q.i}`, q.x, q.z, 1, 260)) { o.sp[q.i] = 0; this.hurt.delete(`s${q.i}`); this.raise(q, false); }
  }
  raise(q, up) { if (q.b.on === up) return; q.b.on = up; this.R.map.field.stamp(q.b); if (up) { const w = this.R.world, all = [...w.soldiers.map((s) => s.pos), ...w.fighters.map((f) => f.pos)]; for (const p of all) if (flat(p, q) < 2.6) w.solids.collide(p, 0.4); } }

  /** Bots like some machines more than others. */
  lure = { guns: 2.8 };
  // --- bots -----------------------------------------------------------------------------------------------------------------------------------
  worth(f, T) {
    if (f.shut) return NO; const A = T === this.att, H = this.heart; if (f === H) return A ? 5 : this.o.ph === 'dusk' ? 7 : 4.6; const q = this.who(f); if (this.open) return A ? -3 : -1.5;
    if (A) return q.s === 1 ? 2.6 : (f === this.focus ? 2.2 : 0.6) + (this.lure[f.lock] || 0) + Math.max(...q.w) * 2 + (q.b.some(Boolean) ? 1 : 0); return q.s === 1 ? 8 : 3.2 + (q.b.some(Boolean) ? 3 : 0) + Math.max(...q.w) * 3;
  }

  // --- in words -------------------------------------------------------------------------------------------------------------------------------
  act(f, T) { const A = T === this.att; if (f === this.heart) return f.shut ? 'closed' : f.owner === T ? 'hold' : 'take'; if (!f.lock || !this.o) return 'closed'; const q = this.who(f); return q.s === 2 ? 'closed' : q.s === 1 ? (A ? 'cover' : 'mend') : A ? 'break' : 'guard'; }
  /** The one word on the map. */
  tag(f, k) { return k === 'break' ? this.txt.tags[f.lock] : ''; }
  /** Over the place itself. */
  word(f, T) { const k = this.act(f, T); if (k === 'closed') return ''; if (f === this.heart) return k === 'hold' ? 'Hold' : 'Take'; const W = SAY[f.lock], t = secs(this.who(f).t); return k === 'break' ? W.hit : k === 'cover' ? `Guard ${t}` : k === 'mend' ? `${W.mend}: ${t}` : 'Protect'; }
  /** The card says one thing at a time, and it is the one that matters where you are. */
  goal(T, me) {
    const o = this.o, A = T === this.att, M = this.R.match, H = this.heart, t = secs(M.time), p = me?.pos, near = (L) => [...L].sort((a, b) => (p ? flat(a, p) - flat(b, p) : 0))[0]; if (!o) return { act: 'take', head: '', how: '' };
    if (o.ph === 'dusk') return A ? { act: 'cover', head: `${this.txt.hold}: ${t}`, how: 'Until night falls. Then the day is won' } : { act: 'mend', head: `${this.txt.back}: ${t}`, how: 'Have more soldiers there than they do' };
    const hot = near(this.locks.filter((f) => this.who(f).s === 1)); if (hot && (!this.open || (p && flat(hot, p) < 60))) { const W = SAY[hot.lock], n = secs(this.who(hot).t); return A ? { act: 'cover', head: `Guard ${hot.name}: ${n}`, how: W.guard } : { act: 'mend', head: `${W.mend}: ${n}`, how: 'Hold E there. After that it is lost for good' }; }
    if (this.open) return A ? { act: 'take', head: this.txt.goal, how: 'Have more soldiers there than they do' } : { act: 'hold', head: this.txt.keep, how: 'If they have not taken it by evening, we win' };
    const left = this.locks.filter((f) => this.who(f).s === 0), order = me?.squad.order?.g; if (A) { const f = left.includes(order) ? order : near(left), W = SAY[f.lock]; return { act: 'break', head: W.hit, how: W.how }; }
    const bad = near(left.filter((f) => this.who(f).b.some(Boolean) || Math.max(...this.who(f).w) > 0.08)); if (bad) { const n = this.who(bad).b.some(Boolean); return { act: n ? 'mend' : 'defuse', head: n ? SAY[bad.lock].mend : `Stop them at ${bad.name}`, how: n ? 'Hold E at the broken one' : 'Somebody is working on it right now' }; }
    if (o.ph === 'dawn') return { act: 'guard', head: 'Put up cover', how: 'Hold E at a white outline. They come in a moment' }; const f = near(left); return { act: 'guard', head: `Protect ${f.name}`, how: SAY[f.lock].own[1] };
  }
  brief(T) { const i = T === this.att ? 0 : 1; return { title: this.txt.title[i], steps: this.txt.steps[i] }; }
  line(T) { const o = this.o; if (!o) return []; const out = []; if (o.ph === 'dawn') out.push(T === this.att ? 'Losses do not count yet' : this.txt.early); else out.push(T === this.att ? `${o.res} soldiers left` : `They have ${o.res} soldiers left`); if (this.mist > 0.4) out.push(T === this.att ? 'The mist hides you' : 'Mist in the valley'); if (!this.open) out.push(`Done: ${this.done} of ${this.need}`); return out; }
  panel(f, T) {
    if (f === this.heart) return f.shut ? { t: f.name, n: 'Closed until two of the three are done', k: 1, c: f.owner === T ? 'var(--blue)' : 'var(--red)' } : null; if (!f.lock) return { t: f.name, n: '', k: 1, c: f.owner === T ? 'var(--blue)' : 'var(--red)' };
    const q = this.who(f), A = T === this.att, W = SAY[f.lock], good = (y) => (y ? 'var(--blue)' : 'var(--red)'); if (q.s === 2) return { t: A ? W.gone[0] : W.lost[0], n: '', k: 1, c: good(A) }; const r = Math.max(...q.r); if (q.s === 1) return r > 0.02 ? { t: SAY[f.lock].fixing || 'Being repaired', n: `${secs(q.t)} seconds left`, k: r, c: good(!A) } : { t: W.hurt, n: `Gone for good in ${secs(q.t)}`, k: 1 - q.t / HOLD, c: good(A) };
    const w = Math.max(...q.w); return w > 0.02 ? { t: SAY[f.lock].doing || 'Being broken', n: `${f.near[T]} of ours, ${f.near[1 - T]} of theirs`, k: w, c: good(A) } : null;
  }
  words(p) { const we = p.s.team === this.att; p.hud.banner(we ? 'You attack' : 'You defend', this.txt.first[we ? 0 : 1], 7); }
  /** The first time somebody comes close to a machine they hear what it is for. */
  teach(p) { const G = p.learned?.o === this.o ? p.learned : (p.learned = { o: this.o, on: new Set() }); for (const f of this.locks) if (!G.on.has(f.id) && this.who(f).s === 0 && flat(p.s.pos, f) < 44 && this.R.match.now - p.s.born > 5) { G.on.add(f.id); const W = SAY[f.lock]; p.hud.banner(...(p.s.team === this.att ? W.see : W.own), 5.5); return; } }
  /** Small signs at everything you could put your hands on, for whoever is close. */
  hints(s) { const o = this.o, out = []; if (!o || !s.alive || s.ride) return out; const T = s.team; for (const f of this.locks) { const q = o.m[f.id]; if (q.s === 2) continue; this.points[f.id].forEach((P, i) => { if (!!q.b[i] === (T === this.att) || q.f[i] > 0 || (P.shut && !q.b[i])) return; const a = [...P.at].sort((u, v) => flat(u, s.pos) - flat(v, s.pos))[0], d = flat(a, s.pos); if (d < 48 && d > 2.5) out.push({ id: `op${f.id}${i}`, p: V(a.x, this.R.map.land.at(a.x, a.z) + 2.4, a.z), txt: q.b[i] ? P.back : P.act }); }); } return out; }
  show(dt) { const S = this.R.S; if (S.op) this.works.update(dt, S.op); }
  /** A guest hears how things stand. */
  take(o) { if (!o) return; for (const b of this.R.map.bridges) this.R.span(b, b === this.span && !!o.m[this.lock('bridge').id].b[0]); for (const q of this.spots) this.raise(q, o.sp[q.i] >= 1); }
}
