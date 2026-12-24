import { V, clamp, pick, rand } from '../math.js';
import { terrain } from '../ground.js';
import { HX, HZ, WATER } from './land.js';
import { MAP } from './maps/index.js';
import { MOODS } from '../mood.js';
import { RACKS } from './arms.js';
import { Stage, act, brief, goal } from './goals.js';
import { Operation } from './operation.js';
import { Drowned } from './drowned.js';
import { Hollow } from './hollow.js';
import { Island } from './island.js';

// What makes a round on one map different from a round on another: which places can be taken right now, who gets points for what, what the
// bots want, and one big event. MAP.rule names it: front (Old Town), sabotage (Amber Coast), zones (Port Meridian), landing (Cape Anvil).
// Every map also gets its own opening, jobs for your squad and a last two minutes. The host decides; everything a guest has to know is in
// `S`, plain numbers and words, sent along twice a second.

const flat = (p, q) => Math.hypot(p.x - q.x, p.z - q.z), NO = -60, clock = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;
const FUSE = 35, PLANT = 11, DEFUSE = 8, ZONE = 180, HALF = 360, MORE = 120, TICKETS = 160, EXTRA = 45, DROP = 75, EARLY = 300, JOB = 170, DAMAGE = 1100, WORK = 24;
const EVENT = { sabotage: ['sandwall', 90, 'Sandstorm', 'Aircraft turn back and nobody sees far. Move now'], landing: ['whiteout', 60, 'Whiteout', 'Nobody sees further than a few steps'], zones: ['blackout', 120, 'Blackout', 'The power is gone. Thermal sights and lasers matter now'] }[MAP.rule];
const SKY = { sabotage: ['sandwall', 'shamal', { label: 'Sandstorm' }, 2], landing: ['whiteout', 'blizzard', { label: 'Whiteout' }, 2.2], zones: ['blackout', 'blue', { label: 'Blackout', lamps: 0 }, 1] }[MAP.rule];

const OPEN = {
  grounded: ['No aircraft yet', 'The first five minutes belong to the ground'],
  steel: ['Steel first', 'Tanks and jeeps come back twice as fast for five minutes'],
  rush: ['Everybody forward', 'Soldiers come back much faster for five minutes'],
};

export class Rules {
  constructor({ match, fleet, world, map, fx, audio, mood, people, guest, sky, scene, ground }) { Object.assign(this, { match, fleet, world, map, fx, audio, mood, people, guest, sky }); this.kind = MAP.rule || 'plain'; this.by = Object.fromEntries(match.flags.map((f) => [f.id, f])); this.beat = 0; this.fire = []; this.last = null; this.rest = new Map(); this.jobs = new Map(); this.hurtB = new Map(); this.S = this.fresh(); this.skyIs = null; const L = SKY && MOODS[SKY[1]]; if (L) { MOODS[SKY[0]] = { ...L, ...SKY[2], bed: SKY[1], fog: [L.fog[0], L.fog[1] * SKY[3], L.fog[2], L.fog[3]] }; mood.envs[SKY[0]] = mood.envs[SKY[1]]; } this.stage = new Stage(scene, this, ground); if (this.kind === 'operation') this.op = new (MAP.carrier ? Island : MAP.lake ? Drowned : MAP.peak ? Hollow : Operation)(this, scene); }
  fresh() { return { k: this.kind, order: [], open: [], dead: {}, plant: {}, fuse: {}, defuse: {}, next: null, zoneT: 0, att: 0, half: 1, stage: 0, tickets: 0, got: [0, 0], start: null, startT: 0, sky: null, skyT: 0, late: false, shore: null, bridges: {}, jobs: {}, murk: 1 }; }
  tell(t, a, b, s = 3.5) { for (const p of this.people()) if (t === null || p.s?.team === t) p.hud.banner(a, b, s); }

  // --- a round begins ---------------------------------------------------------------------------------------------------------------
  start(half = false) {
    const M = this.match, S0 = this.S, S = (this.S = this.fresh()), own = (id, t) => { const f = this.by[id]; f.owner = t; f.hold = t < 0 ? 0 : t ? 1 : -1; }; this.fire = []; this.rest.clear(); this.jobs.clear(); this.jobT = 40; this.hurtB.clear(); this.walk = 0; this.wave = [rand(25, 45), rand(25, 45)]; for (const b of this.map.bridges || []) { b.was = null; this.span(b, true); }
    const odd = M.round % 2 === 1;
    if (this.kind === 'front') { S.order = odd ? ['A', 'B', 'C', 'D', 'F', 'E'] : ['B', 'A', 'D', 'C', 'E', 'F']; S.order.forEach((id, i) => own(id, i < 3 ? 0 : 1)); this.walk = 70; }
    else if (this.kind === 'sabotage') { for (const id of ['A', 'B', odd ? 'C' : 'F']) own(id, 0); for (const id of ['D', 'E', odd ? 'F' : 'C']) own(id, 1); S.mine = Object.fromEntries(M.flags.map((f) => [f.id, f.owner])); this.wave = [rand(90, 130), rand(90, 130)]; }
    else if (this.kind === 'zones') { own('A', 0); own('B', 0); own('E', 1); own('F', 1); S.open = ['C', 'D']; S.zoneT = ZONE; S.next = this.pair(S.open); }
    else if (this.kind === 'landing') { S.half = half ? 2 : 1; S.att = half ? 1 - S0.att : odd ? 0 : 1; S.got = half ? S0.got : [0, 0]; S.tickets = TICKETS; for (const f of M.flags) own(f.id, 1 - S.att); own('F', S.att); M.time = HALF; if (half) M.points = [...S.got]; }
    else if (this.op) this.op.start();
    this.when = rand(0.3, 0.6); if (!half && !this.op) { const L = Object.keys(OPEN).filter((k) => k !== this.last && !(k === 'grounded' && !this.fleet.list.some((v) => v.K.air))); S.start = this.last = pick(L); S.startT = EARLY; } this.full = M.time; this.dull = false; for (const q of M.squads.flat()) q.goal = q.via = null; this.gates(); if (this.kind === 'landing') this.beach();
  }
  /** Two places to fight over: one close to each side, or two in the middle, and never the same twice running. */
  pair(now) { const L = [['C', 'D'], ['B', 'F'], ['A', 'E'], ['C', 'E'], ['D', 'B'], ['A', 'F']].filter((p) => !p.some((id) => now.includes(id))); return pick(L.length ? L : [['A', 'E']]); }
  steps() { const S = this.S; return [[S.att ? 'E' : 'D'], ['C', 'A'], ['B']]; }
  /** Said to somebody the first time they are on the field in a round. */
  words(p) {
    const S = this.S, A = S.start && OPEN[S.start], we = p.s.team === S.att, say = (a, b, t) => p.hud.banner(a, b, t);
    if (this.op) this.op.words(p); else if (this.kind === 'front') say('The front line', 'Only the two places at the front can be taken. Push them back one by one', 7);
    else if (this.kind === 'sabotage') say('Sabotage', 'Blow up their three places before they blow up yours. Stand at one to plant a charge, stand at yours to defuse it', 8);
    else if (this.kind === 'zones') say('Hot zones', 'Only two places count at a time, and they move every three minutes', 7);
    else if (this.kind === 'landing') say(we ? 'You attack' : 'You defend', we ? `Take the beach, then the village and the battery, then the fort. ${S.tickets} soldiers, no more` : 'Hold them until the clock runs out or they have nobody left', 7);
    if (A && S.startT > 60 && S.half === 1) this.fx.after(this.kind === 'plain' ? 0 : 7.5, () => { if (this.S === S) say(...A, 4.5); });
  }

  // --- what everybody asks -----------------------------------------------------------------------------------------------------------
  /** Cannot be taken right now. */
  shut(f) { return !!f.shut; }
  gates() {
    if (this.op) { this.op.gates(); return; }
    const S = this.S, M = this.match; let on = null; if (this.kind === 'front') { const L = S.order.map((id) => this.by[id]); on = [L.find((f) => f.owner !== 0), [...L].reverse().find((f) => f.owner !== 1)].filter(Boolean).map((f) => f.id); if (M.over) on = []; S.open = on; }
    else if (this.kind === 'landing') on = S.open = this.steps()[S.stage] || []; else if (this.kind === 'zones') on = S.open; else if (this.kind === 'sabotage') on = M.flags.filter((f) => !S.dead[f.id]).map((f) => f.id);
    for (const f of M.flags) { f.shut = !!on && !on.includes(f.id); f.ruin = !!S.dead[f.id]; f.lit = S.fuse[f.id] > 0; }
  }
  /** How much more a squad of bots wants to go there than it would anyway. */
  worth(f, T) {
    if (this.op) return this.op.worth(f, T); if (f.shut) return NO; const S = this.S; if (this.kind === 'plain') return 0; if (this.kind !== 'sabotage') return this.kind === 'landing' && T !== S.att && f.owner === T ? 4 : f.owner === T ? 2.2 : 1.6;
    if (f.owner === T) return S.fuse[f.id] > 0 ? 7 : S.plant[f.id] > 0.1 ? 4 : 1; return S.fuse[f.id] > 0 ? 1.5 : 1;
  }
  /** Aircraft stay away: the opening, or the storm. */
  get grounded() { return (this.S.start === 'grounded' && this.S.startT > 0) || (this.kind === 'sabotage' && this.S.skyT > 0); }
  swift(v) { return this.op ? this.op.swift(v) : this.S.start === 'steel' && this.S.startT > 0 && !v.K.air && !v.K.boat ? 2 : 1; }
  hurry() { return this.S.start === 'rush' && this.S.startT > 0 ? 0.55 : 1; }
  /** More places to start from: a helicopter over the fight. */
  drops(s) {
    if (this.op) return this.op.drops?.(s, Math.ceil(DROP - (this.match.now - (this.rest.get(s.squad) ?? -999)))) || [];
    const L = this.S.shore; if (L && s.team === this.S.att) return L.map(([id, x, z]) => ({ kind: 'shore', g: this.by[id], name: `Landing craft, ${this.by[id].name}`, x, z, ok: true })); if (this.kind !== 'zones' && this.kind !== 'sabotage') return []; const left = Math.ceil(DROP - (this.match.now - (this.rest.get(s.squad) ?? -999))), sky = !(this.kind === 'sabotage' && this.S.skyT > 0);
    return this.match.flags.filter((f) => !f.shut && (this.kind === 'zones' || (f.id === 'F' && (f.owner !== s.team || this.S.fuse.F > 0)))).map((f) => ({ kind: 'drop', g: f, name: `Jump over ${f.name}`, x: f.x, z: f.z, ok: sky && left <= 0, wait: left }));
  }
  /** Out over the place under a parachute. */
  jump(s, f) { const C = this.fleet.chutes?.find((c) => !c.up); this.rest.set(s.squad, this.match.now - (s.human ? 0 : DROP - 8)); if (!C) return false; const a = rand(6.28), d = rand(6, 22), x = clamp(f.x + Math.cos(a) * d, 20 - HX, HX - 20), z = clamp(f.z + Math.sin(a) * d, 20 - HZ, HZ - 20); if (s.f && !s.human) this.match.on.free?.(s); C.open(s, { pos: V(x, Math.max(terrain.at(x, z), 0) + rand(62, 74), z), vel: V(), yaw: rand(6.28) }); this.fleet.on.ride?.(s, C, true); return true; }
  /** What to do at a place, and the card and the three steps that say it in words: see goals.js. */
  act(f, T) { return act(this, f, T); }
  goal(T, me) { return this.op ? this.op.goal(T, me) : goal(this, T); }
  brief(T) { return brief(this, T); }
  /** What else there is to know, under the card. */
  line(T, q) {
    if (this.op) return this.op.line(T); const S = this.S, out = []; if (S.skyT > 0 && EVENT) out.push(`${EVENT[2]}, ${clock(S.skyT)}`);
    if (this.kind === 'sabotage') { const n = (t) => Object.keys(S.dead).filter((id) => S.mine?.[id] === t).length; out.push(`Destroyed: ${n(1 - T)} of 3 of theirs, ${n(T)} of 3 of ours`); }
    if (S.late) out.push('Everything counts double'); const J = S.jobs[q]; if (J) out.push(`Squad job: ${J}`); return out;
  }
  /** The bar while you stand at a place, where it is not simply being taken. */
  panel(f, T) {
    if (this.op) return this.op.panel(f, T); const S = this.S; if (f.ruin) return { t: `${f.name} is destroyed`, n: '', k: 1, c: 'var(--red)' }; if (f.shut) return { t: f.name, n: this.kind === 'front' ? 'Behind the front, nobody can take it now' : 'Does not count right now', k: 1, c: f.owner === T ? 'var(--blue)' : 'var(--red)' }; if (this.kind !== 'sabotage') return null;
    const ours = f.owner === T, n = `${f.near[T]} of ours, ${f.near[1 - T]} of theirs`, t = S.fuse[f.id] || 0; if (t > 0) return ours ? { t: `Defusing, ${Math.ceil(t)} seconds left`, n, k: S.defuse[f.id] || 0, c: 'var(--blue)' } : { t: `It blows up in ${Math.ceil(t)}`, n: 'Keep them away from it', k: 1 - t / FUSE, c: 'var(--red)' };
    return ours && !(S.plant[f.id] > 0) ? null : { t: ours ? 'They are planting a charge' : 'Planting a charge', n, k: S.plant[f.id] || 0, c: ours ? 'var(--red)' : 'var(--blue)' };
  }

  // --- the clock and the points -------------------------------------------------------------------------------------------------------
  /** In place of the ordinary way to win. Says whether it took care of it. */
  judge(dt) {
    if (this.op) return this.op.judge(dt); const M = this.match, S = this.S; if (this.kind === 'plain' || this.kind === 'front') { this.end(); return false; }
    if (this.kind === 'zones') { this.end(); const k = 0.84 * (S.late ? 2 : 1); for (const id of S.open) { const f = this.by[id]; if (f.owner >= 0) M.points[f.owner] += dt * k; } if (M.time <= 0) { const [a, b] = M.points; M.finish(Math.abs(a - b) < 1 ? -1 : a > b ? 0 : 1, 'time'); } return true; }
    if (this.kind === 'sabotage') { const n = [0, 1].map((t) => Object.keys(S.dead).filter((id) => S.mine[id] === 1 - t).length); M.points = n.map((k) => k * 100); for (const t of [0, 1]) if (n[t] >= 3) { M.finish(t, 'sabotage'); return true; } if (M.time <= 0 && !Object.values(S.fuse).some((t) => t > 0)) M.finish(n[0] === n[1] ? -1 : n[0] > n[1] ? 0 : 1, 'time'); M.time = Math.max(0, M.time); return true; }
    const A = S.att, L = this.steps(), done = S.stage >= L.length, now = L.slice(0, S.stage).flat().length + (L[S.stage] || []).filter((id) => this.by[id].owner === A).length; S.got[A] = now * 100 + (done ? 100 + S.tickets : 0); M.points = [...S.got];
    if (S.half === 2 && S.got[A] > S.got[1 - A]) { M.finish(A, 'landing'); return true; }
    const spent = S.tickets <= 0 && !M.armies[A].some((s) => s.alive); if (!done && !spent && M.time > 0) return true;
    if (S.half === 2) { M.finish(S.got[0] === S.got[1] ? -1 : S.got[0] > S.got[1] ? 0 : 1, 'landing'); return true; }
    this.tell(null, done ? 'The cape has fallen' : 'The landing is over', 'Now the sides swap', 6); M.start(true); return true;
  }
  /** The last two minutes of a close round. */
  end() { const M = this.match, S = this.S, [a, b] = M.points; if (S.late || M.time > 120 || M.time <= 0 || this.dull) return; if (Math.abs(a - b) > Math.max(a, b) * 0.25) { this.dull = true; return; } S.late = true; this.tell(null, 'The last two minutes', 'Everything counts double', 5); for (const p of this.people()) p.audio.play('whistle'); }
  get late() { return this.S.late ? 2 : 1; }
  /** Somebody is gone for this life: the attackers have only so many. */
  passed(s) { if (this.op) { this.op.passed(s); return; } const S = this.S; if (this.kind === 'landing' && s.team === S.att && S.tickets > 0 && --S.tickets % 50 === 0 && S.tickets) this.tell(S.att, `${S.tickets} soldiers left`, '', 2.4); }
  /** May this soldier come back? */
  back(s) { return this.op ? this.op.back(s) : !(this.kind === 'landing' && s.team === this.S.att && this.S.tickets <= 0); }
  /** After the match has moved the flags: keeps shut places as they are, moves charges along. True: this place is dealt with. */
  hold(f, dt) {
    if (this.op) return this.op.hold(f); const S = this.S, M = this.match, id = f.id; if (this.kind === 'plain') return false; if (f.shut) { f.pull = 0; f.hold = f.owner < 0 ? 0 : f.owner ? 1 : -1; return true; } if (this.kind !== 'sabotage') return false;
    f.pull = 0; f.hold = f.owner ? 1 : -1; const T = f.owner, d = f.near[1 - T] - f.near[T], k = Math.min(4, Math.abs(d)) ** 0.6 * dt * (M.time < 120 ? 1.6 : 1);
    if (S.fuse[id] > 0) {
      const was = Math.ceil(S.fuse[id]); S.fuse[id] -= dt; if (d < 0) S.defuse[id] = (S.defuse[id] || 0) + k / DEFUSE; else S.defuse[id] = Math.max(0, (S.defuse[id] || 0) - dt / 6); if (Math.ceil(S.fuse[id]) !== was) this.audio.play('charge_beep', { at: V(f.px, f.y + 1, f.pz) });
      if (S.defuse[id] >= 1) { delete S.fuse[id]; delete S.defuse[id]; delete S.plant[id]; for (const s of f.men) if (s.team === T) { s.score += 200; M.did?.(s, 'charge'); } for (const p of this.people()) p.hud.banner(p.s.team === T ? `${f.name} is safe` : 'They defused it', '', 3); } else if (S.fuse[id] <= 0) this.blow(f); return true;
    }
    S.plant[id] = clamp((S.plant[id] || 0) + (d > 0 ? k / PLANT : -dt / 14), 0, 1); if (S.plant[id] >= 1) { S.plant[id] = 0; S.fuse[id] = FUSE; S.defuse[id] = 0; for (const s of f.men) if (s.team !== T) { s.score += 200; M.did?.(s, 'charge'); } this.audio.play('charge_place', { at: V(f.px, f.y + 1, f.pz) }); this.who = f.men.find((s) => s.team !== T) || null; for (const p of this.people()) { const we = p.s.team === T; p.hud.banner(we ? `Charge at ${f.name}` : `Charge planted at ${f.name}`, we ? `Defuse it within ${FUSE} seconds` : `Guard it for ${FUSE} seconds`, 4); p.audio.play(we ? 'flag_lost' : 'flag_ours'); } for (const q of M.squads.flat()) q.t = Math.min(q.t, rand(0.5, 2)); }
    return true;
  }
  blow(f) {
    const S = this.S, T = f.owner; delete S.fuse[f.id]; delete S.defuse[f.id]; S.dead[f.id] = 1; f.owner = -1; f.hold = 0; this.gates(); const by = this.who; for (let i = 0; i < 5; i++) this.fx.after(0.05 + i * 0.35, () => { const a = rand(6.28), d = i ? rand(3, 13) : 0, x = f.px + Math.cos(a) * d, z = f.pz + Math.sin(a) * d, p = V(x, Math.max(terrain.at(x, z), WATER) + 0.8, z); this.world.explode(p, { r: 9, dmg: 260, by, id: 'fuel', steel: 2 }); this.world.plume?.(p); });
    for (const p of this.people()) { const we = p.s.team === T; p.hud.banner(we ? `We lost ${f.name}` : `${f.name} is destroyed`, `${Object.keys(S.dead).filter((id) => S.mine[id] === T).length} of 3`, 5); p.audio.play(we ? 'flag_lost' : 'flag_ours'); } for (const q of this.match.squads.flat()) if (q.goal === f) { q.goal = null; q.t = 0.2; }
  }

  // --- time goes by --------------------------------------------------------------------------------------------------------------------
  update(dt) {
    this.show(dt); this.stage.update(dt); if (this.guest()) return; const M = this.match, S = this.S; if (M.over || !M.round) return; for (const p of this.people()) if (p.s?.alive && p.met !== M.round) { p.met = M.round; this.fx.after(1.8, () => { if (this.S === S && p.s?.alive) this.words(p); }); }
    if (S.startT > 0) S.startT -= dt; this.gates(); if (this.op) { this.op.update(dt); this.shells(dt); return; }
    // The big event, once, somewhere in the middle.
    if (EVENT && S.skyT <= 0 && this.when > 0 && 1 - M.time / this.full > this.when) { this.when = 0; S.sky = EVENT[0]; S.skyT = EVENT[1]; this.tell(null, EVENT[2], EVENT[3], 5); } if (S.skyT > 0 && (S.skyT -= dt) <= 0) { S.sky = null; S.skyT = 0; this.tell(null, `${EVENT[2]} over`, '', 2.6); } S.murk = S.skyT > 0 ? (this.kind === 'zones' ? 0.68 : 0.5) : 1;
    if (this.kind === 'front') this.creep(dt); if (this.kind === 'zones') this.move(dt); if (this.kind === 'landing') this.climb(); if (this.kind === 'zones' || this.kind === 'sabotage') this.airborne(dt); this.shells(dt); this.rebuild(dt);
    if ((this.beat -= dt) < 0) { this.beat = 0.5; this.orders(0.5); }
  }
  /** Where the boats of the attackers put them ashore: a good run away from what they are after, on their side of it. */
  beach() {
    const S = this.S, B = this.match.bases[S.att], F = this.map.field; S.shore = S.open.map((id) => { const f = this.by[id]; let best = null, bs = 1e9; for (let a = 0; a < 6.28; a += 0.2) for (const r of [75, 95, 115]) { const q = F.open(f.x + Math.cos(a) * r, f.z + Math.sin(a) * r, 4); if (!q || Math.abs(q.x) > HX - 25 || Math.abs(q.z) > HZ - 25) continue; const far = F.far(f.flow, q.x, q.z); if (far < 75 || far > 190) continue; const wet = this.map.wetness?.(q.x, q.z) ?? 9, sc = flat(q, B) * 0.35 + Math.abs(far - 115) + Math.min(60, Math.max(0, wet)); if (sc < bs) { bs = sc; best = q; } } return best && [id, Math.round(best.x), Math.round(best.z)]; }).filter(Boolean);
  }
  climb() {
    const S = this.S, M = this.match, L = this.steps(); if (S.stage >= L.length || !L[S.stage].every((id) => this.by[id].owner === S.att)) return; S.stage++; if (S.stage >= L.length) return; M.time += MORE; S.tickets += EXTRA; this.gates(); this.beach(); const n = S.open.map((id) => this.by[id].name).join(' and ');
    for (const p of this.people()) { const we = p.s.team === S.att; p.hud.banner(we ? 'We are through' : 'They broke through', we ? `Next: ${n}. More time and ${EXTRA} more soldiers` : `Fall back to ${n}`, 6); } for (const q of M.squads.flat()) { q.goal = null; q.t = rand(0.2, 1.5); }
  }
  move(dt) {
    const S = this.S, M = this.match, was = S.zoneT; S.zoneT -= dt; const n = S.next?.map((id) => this.by[id].name).join(' and '); if (was > 25 && S.zoneT <= 25) { this.tell(null, 'The fight moves on soon', `Next: ${n}`, 4.5); for (const T of [0, 1]) M.squads[T].filter((q) => !q.leader?.alive).slice(0, 3).forEach((q, i) => { q.order = { g: this.by[S.next[i % 2]], t: 24 }; q.t = 0; }); }
    if (S.zoneT > 0) return; S.open = S.next; S.next = this.pair(S.open); S.zoneT = ZONE; this.gates(); for (const id of S.open) { const f = this.by[id]; f.owner = -1; f.hold = 0; } this.tell(null, 'New hot zones', S.open.map((id) => this.by[id].name).join(' and '), 5); for (const p of this.people()) p.audio.play('whistle'); for (const q of M.squads.flat()) { if (q.order?.g?.shut) q.order = null; q.goal = null; q.t = rand(0.1, 1); } this.wave = [2, 2];
  }
  /** Bots who wait to come back jump in together, four at a time. */
  airborne(dt) {
    const M = this.match, S = this.S; if (this.kind === 'sabotage' && S.skyT > 0) return; for (const T of [0, 1]) { if ((this.wave[T] -= dt) > 0) continue; this.wave[T] = rand(38, 60); const L = this.kind === 'zones' ? M.flags.filter((f) => !f.shut && f.owner !== T) : [this.by.F].filter((f) => !f.ruin && (f.owner !== T || S.fuse.F > 0)); if (!L.length) continue; const f = pick(L), men = M.armies[T].filter((s) => s.state === 'dead' && !s.human && !s.squad.leader && !s.steve).slice(0, 4); if (men.length < 2) { this.wave[T] = 4; continue; } for (const s of men) { s.cls = M.pickClass(s); s.roll(); M.spawn(s, { kind: 'drop', g: f, x: f.x, z: f.z, name: '' }); } }
  }

  // --- Old Town: a barrage that walks ahead of the attackers --------------------------------------------------------------------------------
  creep(dt) {
    const M = this.match, S = this.S; if ((this.walk -= dt) > 0 || M.over) return; this.walk = rand(130, 170); const [a, b] = [M.owned(0).length, M.owned(1).length], T = a === b ? (this.turn = 1 - (this.turn ?? 1)) : a < b ? 0 : 1, id = T ? S.open[1] ?? S.open[0] : S.open[0], f = this.by[id]; if (!f || f.owner === T) return;
    const B = M.bases[T], l = flat(B, f) || 1, ux = (f.x - B.x) / l, uz = (f.z - B.z) / l, s = pick(M.armies[T].filter((q) => !q.human)); if (!s) return; const n = 7; for (let i = 0; i < n; i++) { const k = 78 - i * 13, x = f.x - ux * k, z = f.z - uz * k; for (const w of [-17, 0, 17]) this.fire.push({ s, p: V(x - uz * w, terrain.at(clamp(x - uz * w, 2 - HX, HX - 2), clamp(z + ux * w, 2 - HZ, HZ - 2)), z + ux * w), t: 7 + i * 5 + rand(-0.6, 0.6), n: 2 }); }
    for (const p of this.people()) { const we = p.s.team === T; p.hud.banner(we ? 'Our barrage begins' : 'Artillery', we ? `It walks towards ${f.name}. Stay close behind it` : `It walks towards ${f.name}, and they come behind it`, 5); } for (const q of M.squads[T].filter((o) => !o.leader?.alive).slice(0, 5)) { q.goal = f; q.via = null; q.style = 'push'; q.age = 0; }
  }
  salvo(s, at, n = 9) { for (let i = 0; i < n; i++) { const a = rand(6.28), r = Math.sqrt(Math.random()) * 13; this.fire.push({ s, p: V(at.x + Math.cos(a) * r, terrain.at(at.x, at.z), at.z + Math.sin(a) * r), t: 3.2 + i * 0.4, n: 1 }); } }
  shells(dt) { for (const F of this.fire) if ((F.t -= dt) <= 0 && F.n > 0) { F.n--; F.t = rand(0.5, 1.4); const x = clamp(F.p.x + (F.n ? rand(-6, 6) : 0), 4 - HX, HX - 4), z = clamp(F.p.z + (F.n ? rand(-6, 6) : 0), 4 - HZ, HZ - 4); this.world.drop(F.s, V(x - 18, F.p.y + 70, z), V(18 / 1.6, -32, 0), RACKS.barrage); } if (this.fire.length) this.fire = this.fire.filter((F) => F.n > 0); }
  /** What can be heard coming, for peril.js: the shells of the next moments. */
  get coming() { return this.fire.filter((F) => F.t < 3.4); }

  // --- bridges: blown up by big explosions, built again by whoever stands there ---------------------------------------------------------------
  blast(p, o) {
    if (this.op) { this.op.blast(p, o); return; } if (this.guest() || this.kind !== 'front' || !(o.dmg >= 100)) return; for (const b of this.map.bridges) { const k = `${Math.round(b.x)}`; if (this.S.bridges[k] || flat(b, p) > b.l * 0.8 + 2) continue; const n = (this.hurtB.get(k) || 0) + Math.min(o.dmg, 320); this.hurtB.set(k, n); if (n < DAMAGE) continue; this.hurtB.set(k, 0); this.S.bridges[k] = 0.001; { const w = o.by && (o.by.s || (o.by.match ? o.by : null)); if (w) this.match.did?.(w, 'bridge'); } this.span(b, false); for (const q of this.people()) if (q.s && flat(q.s.pos, b) < 220) q.hud.banner('The bridge is gone', 'Stand beside it to build it again, support is quickest. Or go through the water', 4.5); return; }
  }
  rebuild(dt) {
    const S = this.S; for (const b of this.map.bridges || []) { const k = `${Math.round(b.x)}`; if (!S.bridges[k]) continue; let n = 0; for (const s of this.match.all) if (s.alive && !s.ride && flat(s.pos, b) < b.l + 9) n += s.cls === 'support' ? 1 : 0.35; if (n) { S.bridges[k] = Math.min(1, S.bridges[k] + (Math.min(3, n) * dt) / WORK); if (Math.random() < dt * 1.5) this.audio.play('impact_wood', { at: V(b.x, b.y, b.z) }); } if (S.bridges[k] >= 1) { delete S.bridges[k]; this.span(b, true); for (const q of this.people()) if (q.s && flat(q.s.pos, b) < 120) q.hud.note('The bridge stands again', '', 2.4); } }
  }
  /** Puts the deck up or takes it away: the ground under your feet, the walls and what you see. */
  span(b, up, quiet = false) {
    if (!!b.down === !up) return; const L = this.map.land; if (!b.mesh) return; b.down = !up; b.mesh.visible = up && !b.wood; for (const o of b.walls || []) o.on = up && !b.wood; if (b.wood) L.plank(up ? b : null); if (b.wood && up && b.was) return;
    if (!up) { const c = Math.cos(b.yaw), s = Math.sin(b.yaw); if (!b.was) { b.was = []; L.each(b.x, b.z, b.l + 7, (i, x, z) => { const u = Math.abs((x - b.x) * c - (z - b.z) * s), v = Math.abs((x - b.x) * s + (z - b.z) * c); if (v > b.w + 1 || u > b.l + 2) return; const k = clamp((b.l + 2 - u) / 5, 0, 1), to = L.h[i] + (WATER - 0.75 - L.h[i]) * k * k * (3 - 2 * k); b.was.push([i, L.h[i]]); if (to < L.h[i]) L.h[i] = to; }); } if (quiet) return; const p = V(b.x, b.y, b.z); this.world.plume?.(p); this.audio.play('tower_collapse', { at: p, vol: 0.7 }); for (let i = 0; i < 40; i++) this.fx.P.add({ p: V(b.x + rand(-b.l, b.l) * c, b.y + rand(0, 1), b.z - rand(-b.l, b.l) * s), v: V(rand(-4, 4), rand(4, 11), rand(-4, 4)), life: rand(1, 2.4), size: [0.4, rand(0.6, 1.6)], col: [0.3, 0.27, 0.23], alpha: 0.7, spr: 5 + ((Math.random() * 3) | 0), drag: 0.9, g: 10 }); }
    else if (b.was) { for (const [i, h] of b.was) L.h[i] = h; b.was = null; L.each(b.x, b.z, b.l + 7, () => {}); }
  }

  // --- jobs for the squad of a person ------------------------------------------------------------------------------------------------------
  orders(dt) {
    const M = this.match, S = this.S, now = M.now, squads = new Set(M.humans.map((h) => h.squad)); for (const k of Object.keys(S.jobs)) S.jobs[k] = null; this.jobT -= dt;
    for (const q of squads) {
      const id = q.team * 10 + q.i, J = this.jobs.get(q), men = q.men, say = (a, b, t = 4) => { for (const p of this.people()) if (p.s?.squad === q) p.hud.banner(a, b, t); }; if (!J) { if (this.jobT <= 0 && q.leader?.alive) { const n = this.task(q); if (n) { this.jobs.set(q, n); say('Job for your squad', `${n.text()}. Reward: ${n.prize[0]}`, 5); } } continue; }
      if (J.rest) { if ((J.rest -= dt) <= 0) this.jobs.delete(q); continue; } J.t -= dt; const ok = J.done(dt); if (ok) { for (const s of men) { s.score += 150; M.did?.(s, 'job'); } say('Well done', J.prize[1], 4); for (const p of this.people()) if (p.s?.squad === q) p.audio.play('flag_ours'); this.reward(q, J.prize[2]); this.jobs.set(q, { rest: 50 }); } else if (J.t <= 0 || J.off?.()) this.jobs.set(q, { rest: 25 }); else S.jobs[id] = `${J.text()} (${clock(J.t)})`;
    }
  }
  task(q) {
    const M = this.match, T = q.team, L = q.leader.pos, prize = pick([['supplies', 'Ammunition, grenades and rockets for all of you', 'kit'], ['eyes', 'You see every enemy close by for 30 seconds', 'eyes'], ['reserves', 'Your whole squad is back on its feet', 'men'], ['artillery', 'The guns fire at the enemy closest to you', 'guns']]), t = JOB, list = [], near = (fn) => M.flags.filter((f) => !f.shut && fn(f) && flat(f, L) < 420 && this.map.field.far(f.flow, L.x, L.z) < 5000).sort((a, b) => flat(a, L) - flat(b, L))[0], here = (f) => q.men.some((s) => s.alive && flat(s.pos, f) < 17);
    const a = near((f) => f.owner !== T), b = near((f) => f.owner === T); if (a) list.push(this.kind === 'sabotage' ? { t, prize, text: () => `Plant a charge at ${a.name}`, done: () => this.S.fuse[a.id] > 0 && here(a), off: () => a.shut } : { t, prize, text: () => `Take ${a.name}`, done: () => a.owner === T && here(a), off: () => a.shut });
    if (b) { let k = 0; list.push({ t, prize, text: () => `Stay at ${b.name} for ${Math.ceil(45 - k)} s`, done: (dt) => { if (here(b) && b.owner === T) k += dt; return k >= 45; }, off: () => b.shut || b.owner === 1 - T }); }
    if (this.fleet.list.some((v) => v.K.tank && v.live && v.side === 1 - T)) { const dead = new Set(this.fleet.list.filter((v) => !v.live)); list.push({ t, prize, text: () => 'Destroy an enemy vehicle', done: () => { for (const v of this.fleet.list) { if (v.live) { dead.delete(v); continue; } if (dead.has(v)) continue; dead.add(v); if (v.home === 1 - T && (v.by?.squad === q || v.by?.driver?.squad === q)) return true; } return false; } }); }
    const R = this.fleet.train; if (R && R.stations?.length && flat(R.pos, L) < 330) list.push({ t, prize, text: () => 'Drive the armoured train into a station', done: () => R.people.some((s) => s.squad === q) && Math.abs(R.v) < 2 && R.stations.some((f) => Math.abs(f.x - R.pos.x) < 34) });
    return pick(list);
  }
  reward(q, k) {
    const M = this.match, L = q.leader?.pos; if (k === 'kit') { for (const s of q.men) if (s.alive) { s.frags = Math.max(s.frags, 3); s.smokes = Math.max(s.smokes, 2); if (!s.human) s.rockets = Math.max(s.rockets, 1); } for (const p of this.people()) if (p.s?.squad === q && p.s.alive && !p.s.ride) p.hands.load?.(1); }
    else if (k === 'eyes') this.eyes = { q, t: 30 }; else if (k === 'men') { for (const s of q.men) if (s.state === 'down' && !s.revived) M.revive(s, null); else if (s.state === 'dead' && !s.human) s.t = 0; }
    else if (L) { const e = M.armies[1 - q.team].filter((s) => s.alive && flat(s.pos, L) > 30 && !M.armies[q.team].some((o) => o.alive && flat(o.pos, s.pos) < 22)).sort((a, b) => flat(a.pos, L) - flat(b.pos, L))[0]; if (e) this.salvo(q.leader, e.pos); }
  }

  // --- what everybody sees, guests too ------------------------------------------------------------------------------------------------------
  show(dt) {
    this.op?.show(dt);
    const S = this.S, M = this.match; M.murk = S.murk; M.mist = MAP.peak ? 1 : this.op?.mist || 0; if (S.sky !== this.skyIs) { this.skyIs = S.sky; if (S.sky && MOODS[S.sky]) this.mood.go(S.sky, this.kind === 'zones' ? 0.7 : 9); else this.mood.go(this.sky(), 7); }
    const E = this.eyes; if (E && (E.t -= dt) > 0) { if ((E.b = (E.b || 0) - dt) < 0 && E.q.leader) { E.b = 0.5; for (const s of M.armies[1 - E.q.team]) if (s.alive && !s.ride && flat(s.pos, E.q.leader.pos) < 130) this.fleet.on.seen?.(s); } }
    for (const id in S.dead) { const f = this.by[id]; if (Math.random() > dt * 11 || M.away(f) > 420) continue; const k = rand(0.02, 0.07); this.fx.P.add({ p: V(f.px + rand(-5, 5), Math.max(f.y, WATER) + 1.5, f.pz + rand(-5, 5)), v: V(rand(0.6, 2), rand(4, 8), rand(-0.4, 0.8)), life: rand(5, 9), size: [2, rand(8, 14)], col: [k, k, k], alpha: 0.62, spr: 5 + ((Math.random() * 3) | 0), drag: 0.22, fadeIn: 0.08, spin: rand(-0.3, 0.3) }); if (Math.random() < 0.5) this.fx.P.add({ p: V(f.px + rand(-4, 4), Math.max(f.y, WATER) + 0.6, f.pz + rand(-4, 4)), v: V(0, rand(1.5, 4), 0), life: rand(0.5, 1), size: [1.8, 0.5], col: [2.6, 1, 0.12], spr: 8, add: 0.4, alpha: 0.9 }); }
  }
  take(d) { if (!d) return; this.S = d; this.op?.take(d.op); if (this.kind === 'front') for (const b of this.map.bridges) this.span(b, !d.bridges[`${Math.round(b.x)}`]); this.gates(); }
}
