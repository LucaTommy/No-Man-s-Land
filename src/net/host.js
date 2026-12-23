import { V } from '../math.js';
import { terrain } from '../ground.js';
import { ALL } from '../war/guns.js';
import { HX } from '../war/land.js';
import { MAP } from '../war/maps/index.js';
import { ERA } from '../war/era.js';
import { CHOICES, HERE } from '../war/vote.js';
import { Write, pack, xyz, dir, clean } from './wire.js';
import { checkedLevel, levelOf, total } from '../rank.js';

// The computer where the war really happens. It plays everybody who joined through `Guest` (war/people.js) with the keys they send, and
// tells each of them what is going on: a snapshot of the whole war twenty times a second, and everything that happens once, in order.

export const TALK = 6;                                          // goes up when messages change: two different versions of the game cannot play together
export const HIGH = 60;                                         // how finely the height of a missile travels: up to 540 m
export const RATE = 1 / 20, SHELLS = 40, GRAIN = 32000 / HX, STUNTS = ['', 'roll', 'slide', 'rise', 'drop', 'vault', 'revive'], ACTS = ['', 'reload', 'throw', 'melee'], STATES = ['gone', 'ready', 'wreck', 'fall'], LIFE = ['dead', 'down', 'alive'], CLS = ['assault', 'medic', 'support', 'scout'];
export const SEATS = 8;                                         // people in one war, you included
export const FAR = 190;                                        // whoever is further away than this does not hear of single shots

/** Where somebody landed, in words. */
const g_in = (me, q) => (!me || !q.g ? '' : q.g.s.squad === me.squad ? 'In your squad' : q.g.s.team === me.team ? `In ${q.g.s.squad.name} squad, on your side` : 'On the other side');

export class Host {
  /** `G`: { war, match, fleet, world, map, hud, invite, dismiss, land, lay, people }. */
  constructor(G) {
    Object.assign(this, G); this.all = []; this.name = ''; this.W = { men: G.match.all, cars: [...G.fleet.list, ...G.fleet.chutes] }; this.digs = []; this.w = new Write(); this.beat = this.slow = this.mid = 0; this.ids = this.shots = 1; this.worn = ''; this.kits = new Map(); this.told = 0; this.row = new Map();
    const after = (o, name, fn) => { const old = o[name]; o[name] = function (...a) { const r = old.apply(this, a); fn(a, r); return r; }; }, num = (s) => this.W.men.indexOf(s?.s || s), car = (v) => this.W.cars.indexOf(v), on = G.fleet.on, w = G.world;
    // The ground remembers: whoever comes later gets every crater so far.
    after(terrain, 'dig', (a) => { if (this.digs.length < 4000) this.digs.push(a.slice(0, 4).map((v) => Math.round(v * 1000) / 1000)); });
    if (G.slides) after(G.slides, 'go', ([i]) => { for (const q of this.all) q.out.push(['a', i]); });
    after(w, 'clear', () => { this.digs = []; this.told = 0; });
    after(w, 'fly', ([by, muzzle, from, , D, , skip]) => { if (!this.all.length || skip) return; const b = w.bullets.at(-1), d = b.v.clone().normalize(); this.near(muzzle, ['f', num(by), D.id, xyz(from), dir(d), b.seek ? car(b.seek) : -1], by.s || by); });
    after(w, 'explode', ([p, o]) => this.near(p, ['x', xyz(p), o.r, o.id || 'frag', o.steel || 0], null, 1e9));
    const fell = w.onDeath; w.onDeath = (f, by) => { const B = f.blow; if (f.s && B) this.near(f.pos, ['d', num(f.s), dir(B.dir), Math.round(B.n), B.blast ? [xyz(B.blast.at), B.blast.power] : null, B.zone || 0]); fell.call(w, f, by); };
    for (const [k, c] of [['cannon', 'c'], ['round', 'r'], ['heavy', 'h']]) { const old = on[k]; on[k] = (v, s, from, d, D, aim) => { this.near(from, [c, car(v), num(s), xyz(from), dir(d), D.id, xyz(aim)]); old(v, s, from, d, D, aim); }; }
    after(on, 'bomb', ([v, s, p, D]) => this.near(p, ['b', car(v), num(s), xyz(p), D.id])); after(on, 'veil', ([v]) => this.near(v.pos, ['v', car(v)])); after(on, 'flares', ([v]) => this.near(v.pos, ['y', car(v)])); after(on, 'roll', ([v]) => this.near(v.pos, ['o', car(v)]));
    // Guided weapons: how they leave, burst and are shot down. Where they are meanwhile is in the snapshot.
    const X = this.fleet.missiles, id = (o) => (o.net ||= this.shots = (this.shots % 65000) + 1), leave = ([v, s, o]) => this.near(o.p, ['m', id(o), o.kind, car(v), num(s), o.D.id, xyz(o.p), dir(o.d), o.core ? [...xyz(o.core), o.lead ? 1 : 0] : 0, o.T || 0], null, o.core ? 1e9 : 420);
    after(on, 'spear', leave); after(on, 'mortar', leave); after(on, 'popped', ([o]) => this.near(o.p, ['z', id(o), xyz(o.p), dir(o.d)], null, 1e9)); after(on, 'split', ([o]) => this.near(o.p, ['s', xyz(o.p)], null, 420)); after(on, 'strike', ([o, hit]) => this.near(o.p, ['j', o.kind, o.D.id, xyz(o.p), o.mode || 0, hit ? car(hit) : -1, o.pilot ? 1 : 0, o.core ? 1 : 0], null, 420));
    after(on, 'ciws', ([v, C, l, dt]) => { if ((C.told = (C.told || 0) + dt) < 0.12) return; this.near(C.at, ['q', car(v), v.guards.indexOf(C), dir(C.d), Math.round(l), +C.yaw.toFixed(2), +C.pitch.toFixed(2), +C.told.toFixed(2)], null, 330); C.told = 0; }); this.flying = () => X.list.filter((o) => !o.dead).slice(-SHELLS);
    after(G.match.on, 'start', ([n]) => { this.row.clear(); this.kits.clear(); for (const p of this.all) p.out.push(['n', n]); });
  }
  /** Something that happened: for everybody close enough to notice. `but`: whoever did it on foot has seen it already. */
  near(p, what, but = null, r = FAR) { for (const q of this.all) { if (but && q.g.s === but) continue; const v = q.g.out ? null : q.g.view; if (r > 1e8 || (v && Math.hypot(v.x - p.x, v.z - p.z) < r)) q.out.push(what); } }

  // --- coming and going ------------------------------------------------------------------------------------------------------
  add(pipe) {
    const q = { pipe, g: null, out: [], life: 0, seq: -1, net: null }; pipe.onclose = () => this.drop(q); const take = (m) => { try { this.hear(q, m); } catch (e) { console.error('from a guest', e); } }; if (pipe.listen) pipe.listen(take); else pipe.onmessage = take; return q;
  }
  /** Two people with one name would be confusing. */
  free(n) { const L = [this.name || 'Player 1', ...this.all.map((q) => q.name)]; if (n && !L.includes(n)) return n; for (let i = 2; ; i++) { const o = n ? `${n} ${i}` : `Player ${i}`; if (!L.includes(o)) return o; } }
  drop(q) { const i = this.all.indexOf(q); if (i < 0) return; this.all.splice(i, 1); this.dismiss(q.g); this.war.hud.note(`${q.name} has left`, '', 3); this.changed?.(); }
  enlist(q, team, squad, fresh) {
    if (q.g) this.dismiss(q.g); const g = this.invite(q.name, team, squad); if (!g) { q.pipe.send({ k: 'full' }); return; } q.g = g; g.s.wear = q.wear || null; g.s.level = q.level || 0; this.worn = ''; q.net = null; q.life++; g.feed = () => this.feed(q); g.settle = (dt) => this.settle(q, dt); if (!this.all.includes(q)) this.all.push(q);
    const you = { k: 'you', i: this.W.men.indexOf(g.s), life: q.life, round: this.match.round, t: this.match.now }; if (fresh) Object.assign(you, { digs: this.digs, fell: this.map.props.fell, kit: [...this.kits.values()].map((o) => o.what) }); q.pipe.send(you); this.roster([q]);
  }
  /** Everybody goes to another map: the same address as ours, and they find us there again. */
  move(to) { for (const q of this.all) { q.pipe.onclose = null; q.pipe.send({ k: 'next', q: to }); } }
  hear(q, m) {
    if (m.k === 'room') { q.pipe.send(this.all.length >= SEATS - 1 ? { k: 'full' } : { k: 'war', map: MAP.id }); return; }      // from the lobby, with the code of this war: it is on already
    if (m.k === 'hi') { if (q.g) return; if (m.ver !== TALK) { q.pipe.send({ k: 'old' }); return; } if (m.map && m.map !== `${ERA}/${MAP.id}` && HERE >= 0) { q.pipe.send({ k: 'next', q: CHOICES[HERE].q }); return; } if (this.all.length >= SEATS - 1) { q.pipe.send({ k: 'full' }); return; } const me = this.war.s, { match } = this; q.name = this.free(clean(m.name)); q.wear = this.made(m.wear); q.level = checkedLevel(m.level); const back = [0, 1].includes(m.t) && match.squads[m.t][m.q]; this.enlist(q, back ? m.t : me ? me.team : Math.random() < 0.5 ? 0 : 1, back ? m.q : me ? me.squad.i : 0, true); this.war.audio.play('lobby_phone_ring'); this.war.hud.note(`${q.name} has joined`, g_in(me, q), 4); this.changed?.(); return; }
    const g = q.g; if (!g) return; const { war, match } = this, s = g.s;
    if (m.k === 'i') { if (m.n <= q.seq) return; q.seq = m.n; q.net = m; const I = g.input; I.keys = new Set(m.keys); I.fire = !!m.fire; I.aim = !!m.aim; I.pulse = !!m.auto; g.aspect = m.asp; return; }
    if (m.k === 'p') { const I = g.input; for (const c of m.keys) I.press(c); if (m.tap) { I.tap = true; I.button = m.button; } if (m.slot >= 0) I.slot = m.slot; return; }
    if (m.k === 'bye') { q.pipe.end?.(); this.drop(q); return; } if (m.k === 'vote') { war.vote.cast(`p${this.W.men.indexOf(s)}`, q.name, s.team, m.i, true); return; } if (m.k === 'join') { this.enlist(q, m.t, m.q, false); return; }
    if (m.k === 'go') { if (s.state === 'alive' || match.over) return; s.cls = CLS.includes(m.cls) ? m.cls : s.cls; const at = match.spawns(s).find((p) => p.ok && war.hud.keyOf(p) === m.at); if (!at || (g.gone > 0 && g.dead < 5)) { q.pipe.send({ k: 'no' }); return; } if (s.state === 'down') match.pass(s); if (g.gone > 0) { this.lay(g); g.gone = 0; } q.life++; q.net = null; this.land(g, at); q.pipe.send({ k: 'life', life: q.life, at: xyz(s.pos), yaw: s.yaw, name: at.name, cls: s.cls }); return; }
    if (m.k === 'give') { if (s.ride) { s.ride.drop(s); s.state = 'dead'; s.deaths++; } else if (s.alive && s.f) { s.f.cause = {}; s.f.die(V(0, 0, 1), s.f.chest, 10, null); } if (s.state === 'down') match.pass(s); this.lay(g); g.gone = 0; g.out = true; g.wait = 4.5; return; }
    if (g.out || !s.alive) return; if (m.k === 'mor') { const v = s.ride, mark = this.W.cars[m.mark] || null; if (!v || v !== this.W.cars[m.v] || v.driver !== s || !Number.isFinite(m.x + m.z)) return; if (!m.spear) { if (v.mortar?.ready) v.mortarAt = { x: m.x, z: m.z, mode: m.mode, mark }; } else if (v.vls?.ready) { const own = m.spear === 2 && !!v.K.vls.pilot; v.aim.set(m.x, Math.max(0, terrain.at(m.x, m.z)), m.z); const o = v.spear(s, mark, own); if (own) { q.fly = o; q.pipe.send({ k: 'mis', id: o.net, life: o.life, boost: o.boost }); } } return; }
    if (m.k === 'fly') { const o = q.fly, I = o?.pilot; if (!I || o.dead || !Number.isFinite(m.x + m.z + m.at[0] + m.at[1] + m.at[2])) return; const l = Math.hypot(m.x, m.z); if (l > 0.01) { I.x = m.x / l; I.z = m.z / l; } if (m.dive) I.dive = true; const M = this.W.cars[m.mark]; I.mark = M && M.side === 1 - s.team ? M : null; o.at.set(...m.at); return; } this.feed(q); if (m.k === 'spot') war.spot(g); else if (m.k === 'order') war.order(m.i, g); else if (m.k === 'send') war.send(m.p && V(...m.p), m.f >= 0 ? match.flags[m.f] : null, g);
  }

  // --- their hands ------------------------------------------------------------------------------------------------------------
  /** Before they act: where they point. They saw the others a moment ago, so a hit on somebody is kept as a place on that body. */
  feed(q) {
    const m = q.net, g = q.g, h = g.hands; if (!m || m.life !== q.life) return; h.cursor.set(...m.at); h.ground.set(...m.ground); h.sky.set(...(m.sky || m.ground)); h.target = h.mark = null; if (m.see >= 0) { const e = this.W.men[m.see]; if (e?.alive) { h.target = e; h.cursor.copy(e.pos).add(V(...m.off)); } } else if (m.mark >= 0) { const e = this.W.cars[m.mark]; if (e) { h.mark = e; h.cursor.copy(e.pos).add(V(...m.off)); } }
  }
  /** After they acted: their own computer decides where they stand, so walking never feels late. */
  settle(q, dt) {
    const m = q.net, g = q.g, f = g.f, s = g.s; if (!m || m.life !== q.life) return; if (m.view) { g.view.set(m.view[0], 0, m.view[1]); g.off = m.far; } if (!m.pos || s.ride || !s.f || f.dead) return; const x = m.pos[0] + m.vel[0] * 0.03 - f.pos.x, z = m.pos[1] + m.vel[1] * 0.03 - f.pos.z, l = Math.hypot(x, z), k = l > 2.5 ? 1 : 1 - Math.exp(-14 * dt); if (l > 20 && s.hop > this.match.now - 2.5) return; f.pos.x += x * k; f.pos.z += z * k;
  }

  // --- telling ------------------------------------------------------------------------------------------------------------------
  tick(dt) {
    if (!this.all.length) { this.keep(false); return; } this.keep(true); const now = this.match.now;
    for (const q of this.all) { const mail = q.g.mail.splice(0); if (mail.length) q.pipe.send({ k: 'm', mail: mail.map((m) => pack(m, this.W)) }); if (q.out.length) { q.pipe.send({ k: 'e', t: Math.round(now * 1000) / 1000, e: q.out }); q.out = []; } }
    if ((this.mid -= dt) < 0) { this.mid = 0.1; for (const q of this.all) if (q.g.s.ride) q.pipe.send(this.cockpit(q.g.s), false); }
    if ((this.slow -= dt) < 0) { this.slow = 0.5; const F = this.map.props.fell; if (this.told > F.length) this.told = 0; const fell = F.slice(this.told); this.told = F.length; const O = this.match.over; for (const q of this.all) { const g = q.g, o = g.s.squad.order?.g; q.pipe.send({ k: 't', round: this.match.round, over: O && { team: O.team, why: O.why, t: O.t }, vote: this.war.vote.pack(), lost: this.match.lost, deeds: g.deeds, rule: this.match.rules?.S, last: g.lastBy ? [this.W.men.indexOf(g.lastBy), g.lastGun] : null, order: o ? (o.id ? this.match.flags.indexOf(o) : [o.x, o.z]) : -1, fell }); } this.roster(this.all); this.colours(); }
    if ((this.beat -= dt) < 0) { this.beat = Math.max(0, this.beat + RATE); const w = this.w; this.paint(w); const o = w.o; for (const q of this.all) { w.o = o; this.self(w, q); q.pipe.send(w.b.slice(0, w.o), false); } w.o = 0; }
  }
  /** Bags, boxes, flares and grenades: whatever is new or gone since the last look. */
  keep(tell) {
    const w = this.world, seen = new Set(), say = (e) => { if (tell) for (const q of this.all) q.out.push(e); };
    for (const k of w.kit) { if (!k.net) { k.net = this.ids++; const what = ['k', k.net, k.kind, xyz(k.p), k.team, k.loot ? 1 : 0, dir(k.o.rotation)]; this.kits.set(k.net, { what }); say(what); } seen.add(k.net); } for (const id of this.kits.keys()) if (!seen.has(id)) { this.kits.delete(id); say(['u', id]); }
    for (const f of w.flares) if (!f.net) { f.net = 1; say(['l', xyz(f.p), f.team]); } for (const g of w.live) if (!g.net) { g.net = 1; say(['g', g.type, xyz(g.p), xyz(g.v), Math.round(g.t * 100) / 100, this.W.men.indexOf(g.by?.s)]); }
  }
  /** What everybody took out of their crates and wears: again whenever something changed. */
  colours() {
    const L = []; this.W.men.forEach((s, i) => { const k = s === this.war.s ? this.kit : s.human ? s.wear : null; if (k && Object.keys(k).length) L.push([i, this.label(k)]); }); const now = JSON.stringify(L); if (now === this.worn) return; this.worn = now; for (const q of this.all) q.pipe.send({ k: 'c', list: L });
  }
  roster(to) {
    const rows = []; this.W.men.forEach((s, i) => { const n = s === this.war.s && s.name === 'You' ? this.name || 'Player 1' : s.name, r = [i, n, s.kills, s.deaths, s.score, s.human ? 1 : 0, s === this.war.s ? levelOf(total()).level : s.human ? s.level || 0 : 0], key = r.join(); if (to === this.all && this.row.get(i) === key) return; this.row.set(i, key); rows.push(r); }); if (rows.length) for (const q of to) q.pipe.send({ k: 'w', rows });
  }
  /** What the gauges of their seat show. */
  cockpit(s) {
    const v = s.ride, A = (g) => g && [g.ammo, g.left === Infinity ? -1 : g.left, +g.load.toFixed(2)], R = (r) => r && [r.left, +r.wait.toFixed(2)]; return { k: 'r', v: this.W.cars.indexOf(v), cannon: A(v.cannon), coax: A(v.coax), arm: A(v.arms[s.seat]), gun: A(v.gun), rack: R(v.rack), bay: R(v.bay), toss: A(v.tossed), mor: A(v.mortar), vls: A(v.vls), bomb: v.bomb && this.match.now - v.bomb.t < v.bomb.T ? [v.bomb.x, v.bomb.z, v.bomb.t, v.bomb.T] : null, puffs: v.puffs, parts: v.parts?.list.map((p) => +p.left.toFixed(2)), fix: !!v.fixing, edge: !!v.edge, off: v.off || 0, nose: v.nose && xyz(v.nose.clone().sub(v.pos)), sight: v.sight?.isVector3 ? xyz(v.sight) : undefined };
  }

  /** The whole war in numbers; `read` in guest.js takes it apart in the same order. */
  paint(w) {
    const M = this.match; w.o = 0; w.f64(M.now); w.f32(M.time); w.f32(M.points[0]); w.f32(M.points[1]); for (const f of M.flags) { w.u8(f.owner + 1); w.i8(f.hold, 100); w.u8(f.near[0]); w.u8(f.near[1]); }
    for (const s of M.all) {
      const f = s.f && !s.ride ? s.f : null, up = s.alive; w.u8(LIFE.indexOf(s.state) | (f?.crouching ? 4 : 0) | (f?.prone ? 8 : 0) | (f?.sprinting ? 16 : 0) | (f && f.ads > 0.5 ? 32 : 0) | (this.war.known(s) ? 64 : 0) | (this.war.spotted.get(s) > M.now ? 128 : 0)); if (s.state === 'dead') continue;
      w.u8(CLS.indexOf(s.cls) | (Math.max(0, ACTS.indexOf(f?.action?.kind || '')) << 2) | (Math.max(0, STUNTS.indexOf(f?.stunt?.name || '')) << 4)); const r = s.ride ? this.W.cars.indexOf(s.ride) : 255; w.u8(r); w.u8(s.seat | (M.now - (s.hot ?? -9) < 4 ? 8 : 0) | (f ? 16 : 0)); w.u8(Math.max(0, Math.min(255, s.hp))); w.i16(s.pos.x, GRAIN); w.i16(s.pos.z, GRAIN); if (r < 255 || !up) continue;
      w.i16(s.yaw % 6.2832, 5000); w.i8(s.vel.x, 12); w.i8(s.vel.z, 12); if (f) { w.i16(f.aimPoint.x, GRAIN); w.i16(f.aimPoint.y, 100); w.i16(f.aimPoint.z, GRAIN); const i = ALL.findIndex((g) => g.id === f.def.id); w.u8(i < 0 ? 255 : i); }
    }
    for (const v of this.W.cars) {
      const K = v.K, here = K.chute ? v.up : v.state !== 'gone' && !(K.air && v.state === 'ready' && !v.up); w.u8(STATES.indexOf(v.state) | (v.up ? 4 : 0) | (v.trick > 0 ? 8 : 0) | (M.now - v.seen[0] < 2.5 ? 16 : 0) | (M.now - v.seen[1] < 2.5 ? 32 : 0) | (here ? 64 : 0) | (v.gear ? 128 : 0)); if (K.chute && !here) continue; w.u8(Math.max(0, Math.min(255, v.t))); if (!here) continue;
      w.i16(v.pos.x, GRAIN); w.i16(v.pos.y, 100); w.i16(v.pos.z, GRAIN); for (const a of [v.yaw, v.pitch, v.roll, v.ty, v.tp]) w.i16(a % 6.2832, 5000); w.i16(v.v, 100); w.i16(v.spin, 1000); w.i8(v.vy || 0, 3); w.u8(v.health * 255); w.u8(v.parts?.bits || 0); w.i8(v.I.mx, 100); w.i8(v.I.mz, 100); w.i8(v.I.gas || 0); for (const m of v.mounts) { w.i16((m.yaw || 0) % 6.2832, 5000); w.i16(m.pitch || 0, 5000); w.i8(m.d.x, 127); w.i8(m.d.y, 127); w.i8(m.d.z, 127); } v.pack?.(w);
    }
    const A = this.flying(); w.u8(A.length); for (const o of A) { w.u16(o.net || 0); w.u8((o.kind === 'shell' ? 1 : 0) | (o.core ? 2 : 0) | (o.core && o.t < o.T * 0.5 ? 4 : 0) | (o.D.id === 'lance' || o.D.beam ? 8 : 0) | (o.pilot ? 16 : 0) | (o.lead ? 32 : 0) | (o.team ? 64 : 0)); w.i16(o.p.x, GRAIN); w.i16(o.p.y, HIGH); w.i16(o.p.z, GRAIN); w.i8(o.d.x, 127); w.i8(o.d.y, 127); w.i8(o.d.z, 127); }
  }
  self(w, q) {
    const g = q.g, s = g.s, f = g.f, h = g.hands; w.u8(q.life & 255); w.u8(LIFE.indexOf(s.state) | (g.out ? 4 : 0) | (s.revived ? 8 : 0) | (f.reloading ? 16 : 0)); w.f32(s.ride ? s.hp : f.dead ? 0 : f.hp); w.f32(s.pos.x); w.f32(s.pos.y); w.f32(s.pos.z); w.f32(s.yaw); w.u8(Math.max(0, s.t)); w.u8(s.helper ? this.W.men.indexOf(s.helper) : 255); w.u8(h.bag.frag); w.u8(h.bag.smoke); w.u8(h.gear); w.u8(f.guns.length); for (const o of f.guns) { w.u16(o.ammo); w.u16(o.reserve === Infinity ? 65535 : o.reserve); }
  }
}
