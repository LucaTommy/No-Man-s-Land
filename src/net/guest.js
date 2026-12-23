import { finish } from '../mastery.js';
import { V, lerp, clamp, wrap } from '../math.js';
import { terrain } from '../ground.js';
import { ALL, LAUNCHERS } from '../war/guns.js';
import { ARMS, RACKS } from '../war/arms.js';
import { Arm, post } from '../war/motor.js';
import { MAP } from '../war/maps/index.js';
import { ERA } from '../war/era.js';
import { CHOICES } from '../war/vote.js';
import { onSea } from '../war/ride.js';
import { THROWABLES } from '../combat.js';
import { WarWorld } from '../war/world.js';
import { Read, unpack, vec, clean } from './wire.js';
import { checkedLevel, levelOf, total } from '../rank.js';
import { GRAIN, HIGH, TALK, STUNTS, ACTS, STATES, LIFE, CLS } from './host.js';

// A window that joined somebody else's war. Nothing is decided here: the other computer says what happens, this one shows it a tenth of a
// second later, so that everything between two messages can be drawn smoothly. Only your own soldier moves and shoots at once.

const DELAY = 0.1, turn = (a, b, k) => a + wrap(b - a) * k, SHOTS = {}; for (const D of [...ALL, ...LAUNCHERS.map((g) => g.arm), ...Object.values(ARMS), ...Object.values(RACKS)]) SHOTS[D.id] = D;

/** A body that does what its owner does somewhere else. */
/** Pointing at the sea means its surface, not the bottom: only here is there a camera to work that out. */
const afloat = (p, cam) => (onSea(p, cam), p);

export class Puppet {
  constructor(net) { this.net = net; this.s = this.f = null; this.sees = false; this.foe = null; }
  start(s, f) { this.s = s; this.f = f; this.act = this.stunt = 0; this.new = true; }
  stop() {}
  tell() {}
  update(dt) {
    const { s, f } = this, n = s.net; if (!n) return; const I = { mx: 0, mz: 0, slot: -1, sprint: n.sprint, crouch: n.crouch, prone: n.prone, aim: n.aim && !n.sprint, tend: STUNTS[n.stunt] === 'revive', at: V(n.ax, n.ay, n.az) }, sp = Math.hypot(n.vx, n.vz), yaw = sp > 0.4 ? Math.atan2(-n.vx, -n.vz) : n.yaw; if (sp > 0.35) { I.mx = n.vx / sp; I.mz = n.vz / sp; }
    if (n.gun !== undefined && !f.swap) { const id = ALL[n.gun]?.id || 'knife'; let i = f.guns.findIndex((g) => (id === 'knife' ? g.def.melee : g.def.id === id)); if (i < 0) { const g = this.net.coated(this.net.take(id), finish(this.net.world.looks(s), id, this.net.world.looks(s)?.gun)); g.group.visible = false; g.ammo = g.def.mag; f.guns.push(g); i = f.guns.length - 1; } if (i !== f.idx) { if (this.new) { f.gun.group.visible = false; f.idx = i; f.gun.group.visible = true; f.hands.gun = f.gun; } else I.slot = i; } }
    this.new = false; const g = f.gun; g.reserve = 999; if (g.ammo < 2 && !f.reloading) g.ammo = g.def.mag;
    if (n.stunt !== this.stunt) { this.stunt = n.stunt; const k = STUNTS[n.stunt], x = -Math.sin(yaw), z = -Math.cos(yaw); if (['roll', 'slide', 'vault'].includes(k) && f.perform(k, x, z) && k === 'vault') Object.assign(f.stunt, { a: f.pos.clone(), b: V(f.pos.x + x * 2.1, 0, f.pos.z + z * 2.1) }); }
    if (n.act !== this.act) { this.act = n.act; const k = ACTS[n.act]; if (k === 'reload' && !f.reloading) { g.ammo = Math.min(g.ammo, g.def.mag - 1); f.reload(); } else if (k === 'throw') f.toss('frag', () => {}); else if (k === 'melee' && f.def.melee) f.slash(); }
    f.speed = 1.06; f.update(dt, I); if (f.dead) return; const x = n.x - f.pos.x, z = n.z - f.pos.z, l = Math.hypot(x, z), k = l > 3 ? 1 : 1 - Math.exp(-(f.stunt?.b ? 2 : 9) * dt); f.pos.x += x * k; f.pos.z += z * k; f.hp = s.hp;
  }
}

export class Visitor {
  /** `G`: { war, match, fleet, world, map, garage, hud, audio, fx, take, strip, buried, risen, mount, wear, ... } and what to show when: { begin, round, ready, lost }. */
  constructor(G, pipe) {
    Object.assign(this, G); this.pipe = pipe; this.W = { men: G.match.all, cars: [...G.fleet.list, ...G.fleet.chutes] }; this.buf = []; this.late = []; this.clock = null; this.life = -1; this.alive = false; this.n = 0; this.beat = 0; this.next = 0; this.kits = new Map(); this.bytes = 0; this.hush(); pipe.onclose = () => this.lost();
    const take = (m) => { try { this.hear(m); } catch (e) { console.error('from the host', e); } }; if (pipe.listen) pipe.listen(take); else pipe.onmessage = take; pipe.send({ k: 'hi', ver: TALK, name: G.name, wear: G.wears, level: levelOf(total()).level, map: `${ERA}/${MAP.id}`, ...(G.came?.squad >= 0 ? { t: G.came.team, q: G.came.squad } : {}) });
  }
  /** Everything in here that would decide something does nothing from now on. */
  hush() {
    const no = () => {}, M = this.match, w = this.world, war = this.war; w.ghost = this.fleet.ghost = true; for (const k of ['kill', 'hurt', 'revive', 'pass', 'friend', 'start', 'think', 'follow']) M[k] = no; M.own = (s) => s === this.me; M.update = (dt, eyes) => this.frame(dt, eyes); for (const v of this.W.cars) { for (const k of ['board', 'out', 'swap', 'hurt', 'tend', 'veil', 'toss', 'mend', 'wreck']) v[k] = k === 'board' || k === 'swap' ? () => false : no; v.struck = () => 0; if (v.vls) v.spear = (s, mark, pilot = false) => { this.say({ k: 'mor', v: this.W.cars.indexOf(v), x: v.aim.x, z: v.aim.z, mark: mark ? this.W.cars.indexOf(mark) : -1, spear: pilot ? 2 : 1 }); if (!pilot) return null; const p = v.pos.clone(); p.y += 12; return (this.flown = { p, at: v.aim.clone(), t: 0, life: 20, boost: 0.7, dead: false, shot: false, pilot: { x: -Math.sin(v.yaw), z: -Math.cos(v.yaw), dive: false, mark: null } }); }; } this.fleet.update = no; this.fleet.near = this.fleet.near.bind(this.fleet);
    for (const k of ['explode', 'put', 'loot', 'flare', 'throwItem']) w[k] = no; w.hooks = {}; war.known = (e) => !!e.net?.known;
    war.order = (i) => { war.calling = false; this.say({ k: 'order', i }); }; war.send = (p, f) => this.say({ k: 'send', p: p && [p.x, 0, p.z], f: f ? M.flags.indexOf(f) : -1 }); war.spot = () => { const h = war.hands; if (h.target || h.mark) { this.point(); this.say({ k: 'spot' }); } else war.mark(h.ground); };
  }
  say(m) { this.pipe.send(m); }
  get me() { return this.hud.me; }

  // --- what arrives ---------------------------------------------------------------------------------------------------------------
  hear(m) {
    if (m instanceof ArrayBuffer) { this.bytes += m.byteLength; const s = this.read(new Read(m)); if (!this.buf.length || s.t > this.buf.at(-1).t) this.buf.push(s); if (this.buf.length > 40) this.buf.splice(0, 20); return; }
    const M = this.match, men = this.W.men; if (m.k === 'e') { m.e = m.e.filter((e) => { if (e[0] !== 'd' || men[e[1]] !== this.me) return true; this.happen(e, m.t); return false; }); this.late.push(m); return; }      // your own end does not wait
    if (m.k === 'm') { for (const a of m.mail) this.post(unpack(a, this.W)); return; }
    if (m.k === 'w') { for (const [i, name, kills, deaths, score, human, level] of m.rows) Object.assign(men[i], { name: men[i] === this.me ? 'You' : clean(name), kills, deaths, score, human: !!human, level: checkedLevel(level), steve: name === 'Steve' }); return; }
    if (m.k === 't') { M.round = m.round; M.lost = m.lost; M.over = m.over; M.rules?.take(m.rule); const war = this.war; war.vote.hear(m.vote); if (m.deeds) war.deeds = m.deeds; if (m.last) { war.lastBy = men[m.last[0]]; war.lastGun = m.last[1]; } const q = this.me?.squad; if (q) q.order = m.order === -1 ? null : { g: Array.isArray(m.order) ? { x: m.order[0], z: m.order[1] } : M.flags[m.order] }; this.fell(m.fell); return; }
    if (m.k === 'you') {
      const s = men[m.i]; if (this.me) this.me.human = false; s.human = true; s.name = 'You'; s.state = 'dead'; this.life = -1; this.alive = false; M.round = m.round; if (m.digs) { for (const d of m.digs) { const c = terrain.dig(...d, this.world.solids, []); if (c) this.map.mow(c); } this.fell(m.fell, true); for (const k of m.kit) this.happen(k); } if (this.came?.cls) { s.cls = this.came.cls; this.came = null; } this.ready(s, m); return;
    }
    if (m.k === 'life') { this.life = m.life; this.alive = true; const s = this.me; s.cls = m.cls; s.state = 'alive'; s.hp = 100; s.revived = false; s.ride = null; s.pos.set(...m.at); s.yaw = m.yaw; s.born = M.now; s.net = null; this.begin(m.name); return; }
    if (m.k === 'c') { for (const s of men) s.wear = null; for (const [i, w] of m.list) if (men[i]) men[i].wear = this.made(w); for (const s of men) this.dressed(s); return; } if (m.k === 'mis') { if (this.flown) Object.assign(this.flown, { net: m.id, life: m.life, boost: m.boost }); return; }
    if (m.k === 'next') { this.pipe.onclose = null; if (CHOICES.some((c) => c.q === m.q)) this.follow(m.q); return; } if (m.k === 'r') this.gauges(m); if (m.k === 'no') { this.war.wait = 1; this.hud.note('That place is under fire', 'Try again or choose another one', 3); } if (m.k === 'old') { this.pipe.onclose = null; this.lost('One of you has an older version of the game. Reload the page on both computers.'); } if (m.k === 'full') { this.pipe.onclose = null; this.lost('That war is full: eight people are in it already.'); }
  }
  /** Messages for your screen and speakers. */
  post([kind, name, ...a]) {
    if (kind === 'audio') { this.audio[name]?.(...a); return; } if (name === 'ride' || name === 'weapon') return; if (name === 'killed') { const d = a[0]; if (!d || this.life === -1) return; this.war.death = d; this.war.lastBy = d.foe; this.war.lastGun = d.gun; this.war.gone = 6; this.war.dead = 0; this.hud.ride(null); } if (name === 'hurt') this.fx.shake = Math.min(0.9, this.fx.shake + a[1] / 60); this.hud[name]?.(...a);
  }
  fell(list, still = false) { const P = this.map.props, T = this.map.towers; if (T) T.follow = true; for (const i of list) { if (Array.isArray(i)) { const p = P.all[i[0]]; if (p) { if (i.length > 2) P.place(p, i[1], i[2], i[3]); else if (i[1]) P.char(p, false); } continue; } if (i < 0) { T?.drop(-1 - i, still); continue; } const p = P.all[i]; if (!p || p.gone || p.down) continue; const K = P.flatten(p, Math.sin(i), Math.cos(i)); if (K && !p.tree && !still && Math.hypot(p.x - this.world.eyes[0].x, p.z - this.world.eyes[0].z) < 90) this.world.shatter(p, K, { x: p.x + 0.5, z: p.z }); } }

  /** Something happened over there. */
  happen(e, at = this.at) {
    const { world: w, fx, audio, fleet } = this, men = this.W.men, cars = this.W.cars, on = fleet.on;
    switch (e[0]) {
      case 'f': {
        const s = men[e[1]], D = SHOTS[e[2]], d = vec(e[4]); let from = vec(e[3]); if (!s || !D) return; s.fired = this.match.now; const f = s.f && !s.f.dead && !s.ride ? s.f : null; if (f) { const g = f.gun; if (g.def.id === D.id && !f.stunt) { const m = f.muzzle(); if (m.distanceTo(from) < 1.5) from = m; g.sinceShot = 0; g.cylTarget++; g.heat = Math.min(1.5, g.heat + (D.mode === 'auto' ? 0.07 : 0.35)); f.calm = 0; f.kick(); } }
        fx.muzzle(from, d, D, s.vel); audio.shot(D.id, from, D.quiet); w.fly(f || s, from, from, d, D, from.clone()); if (e[5] >= 0) Object.assign(w.bullets.at(-1), { seek: cars[e[5]], warned: true }); return;
      }
      case 'c': case 'r': case 'h': { const v = cars[e[1]], s = men[e[2]]; if (!s) return; s.fired = v.fired = this.match.now; if (e[0] === 'c') { v.slide.x = 0.42; v.rock.v += 0.5; } else if (e[0] === 'r') { const i = v.crew.indexOf(s); if (v.mounts[i]) v.mounts[i].kick = 1; } on[{ c: 'cannon', r: 'round', h: 'heavy' }[e[0]]](v, s, vec(e[3]), vec(e[4]), SHOTS[e[5]], vec(e[6])); return; }
      case 'b': on.bomb(cars[e[1]], men[e[2]], vec(e[3]), SHOTS[e[4]]); return; case 'v': on.veil(cars[e[1]]); return; case 'y': on.flares(cars[e[1]]); return; case 'o': on.roll(cars[e[1]]); return;
      case 'x': { const p = vec(e[1]), i = w.live.findIndex((g) => g.type === 'frag' && g.p.distanceTo(p) < 2.5); if (e[3] === 'frag' && i >= 0) w.scene.remove(w.live.splice(i, 1)[0].o); WarWorld.prototype.explode.call(w, p, { r: e[2], dmg: 0, by: null, id: e[3] }); return; }
      case 'd': { const s = men[e[1]], d = vec(e[2]), blast = e[4] && { at: vec(e[4][0]), power: e[4][1] }; s.gone = Math.max(at, this.at); this.hud.sheet.fight(s); if (s === this.me && (this.life === -1 || (s.state === 'dead' && !s.ride))) return; if (s === this.me && s.ride) { const v = s.ride; s.state = 'down'; s.ride = null; this.mount(s, v, false); return; } s.state = 'down'; if (s.f && !s.f.dead) { s.f.cause = { zone: e[5] || undefined }; s.f.die(d, s.f.chest.clone(), e[3], null, blast); } return; }
      case 'a': this.slides?.go(e[1]); return;
      case 'm': { const [, id, kind, c, man, D, p, d, core, T] = e, v = cars[c], o = { net: id, kind, p: vec(p), d: vec(d), D: SHOTS[D], T, t: 0, core: core ? V(...core) : null, lead: !!core?.[3] }; if (v && o.D) on[kind === 'shell' ? 'mortar' : 'spear']?.(v, null, o); return; }
      case 'z': { const o = { p: vec(e[2]), d: vec(e[3]) }; if (this.flown?.net === e[1]) this.flown.shot = true; on.popped?.(o); return; }
      case 's': on.split?.({ p: vec(e[1]) }); return;
      case 'j': { const [, kind, D, p, mode, hit, pilot, core] = e; if (SHOTS[D]) on.strike?.({ kind, D: SHOTS[D], p: vec(p), mode, pilot, core, by: null }, cars[hit] || null); return; }
      case 'q': { const v = cars[e[1]], C = v?.guards?.[e[2]]; if (!C) return; C.at.set(...C.K.at).applyMatrix4(v.hull); C.d.set(...e[3]); C.yaw = e[5]; C.pitch = e[6]; C.hot = this.match.now; on.ciws?.(v, C, e[4], e[7]); return; }
      case 'g': { const T = THROWABLES[e[1]], p = vec(e[2]), o = w.items[T.model].clone(); o.position.copy(p); w.scene.add(o); if (men[e[5]]) men[e[5]].smoke = w.dye(men[e[5]]); w.live.push({ type: e[1], T, o, p, v: vec(e[3]), w: V(5, 2, -6), t: e[4], by: men[e[5]] || null, land: p.clone(), rest: false, seen: new Set() }); return; }
      case 'k': { const [, id, kind, p, team, loot, r] = e, o = w.items[{ health: 'Medkit', nades: THROWABLES.frag.model, rounds: 'Ammo_Box_Bullets', ammo: 'Ammo_Box_Bullets' }[kind] || 'Medkit'].clone(); o.position.set(...p); o.rotation.set(...r); o.scale.setScalar(!loot ? 1.6 : kind === 'nades' ? 2 : 1.25); w.scene.add(o); const k = { kind, o, p: o.position, team, loot: !!loot, t: 999 }; w.kit.push(k); this.kits.set(id, k); if (!loot) audio.play('pickup', { at: o.position }); return; }
      case 'u': { const k = this.kits.get(e[1]); if (k) k.t = 0; this.kits.delete(e[1]); return; }
      case 'l': audio.play('rocket_flare', { at: vec(e[1]) }); w.flares.push({ p: vec(e[1]), team: e[2], t: 14, v: 30 }); return;
      case 'n': this.kits.clear(); this.life = -1; this.alive = false; this.match.round = e[1]; this.match.over = null; for (const s of men) { if (s.f && s !== this.me) this.strip(s); s.ride = null; s.state = 'dead'; s.net = null; s.gone = this.at; } for (const v of this.W.cars) v.crew.fill(null); this.round(e[1]); return;
      default:
    }
  }

  // --- the picture of the war ---------------------------------------------------------------------------------------------------------
  /** Takes a snapshot apart, in the order `paint` in host.js wrote it. */
  read(r) {
    const S = { t: r.f64(), time: r.f32(), points: [r.f32(), r.f32()], flags: this.match.flags.map(() => [r.u8() - 1, r.i8(100), r.u8(), r.u8()]), men: [], cars: [] };
    for (let i = 0; i < this.W.men.length; i++) {
      const b = r.u8(), n = { state: LIFE[b & 3], crouch: !!(b & 4), prone: !!(b & 8), sprint: !!(b & 16), aim: !!(b & 32), known: !!(b & 64), marked: !!(b & 128), ride: 255, stunt: 0, act: 0, vx: 0, vz: 0 }; S.men.push(n); if (n.state === 'dead') continue; const c = r.u8(); n.cls = CLS[c & 3]; n.act = (c >> 2) & 3; n.stunt = c >> 4; n.ride = r.u8(); const d = r.u8(); n.seat = d & 7; n.hot = !!(d & 8); n.hp = r.u8(); n.x = r.i16(GRAIN); n.z = r.i16(GRAIN);
      if (n.ride < 255 || n.state !== 'alive') continue; n.yaw = r.i16(5000); n.vx = r.i8(12); n.vz = r.i8(12); if (d & 16) { n.ax = r.i16(GRAIN); n.ay = r.i16(100); n.az = r.i16(GRAIN); n.gun = r.u8(); } else { n.ax = n.x - Math.sin(n.yaw) * 12; n.az = n.z - Math.cos(n.yaw) * 12; n.ay = null; }
    }
    for (const v of this.W.cars) {
      const b = r.u8(), n = { state: STATES[b & 3], up: !!(b & 4), roll_: !!(b & 8), seen: [!!(b & 16), !!(b & 32)], here: !!(b & 64), gear: !!(b & 128) }; S.cars.push(n); if (v.K.chute && !n.here) continue; n.t = r.u8(); if (!n.here) continue;
      n.x = r.i16(GRAIN); n.y = r.i16(100); n.z = r.i16(GRAIN); for (const k of ['yaw', 'pitch', 'roll', 'ty', 'tp']) n[k] = r.i16(5000); n.v = r.i16(100); n.spin = r.i16(1000); n.vy = r.i8(3); n.hp = r.u8() / 255; n.parts = r.u8(); n.mx = r.i8(100); n.mz = r.i8(100); n.gas = r.i8(); n.mounts = v.mounts.map(() => [r.i16(5000), r.i16(5000), r.i8(127), r.i8(127), r.i8(127)]); if (v.pack) n.more = v.constructor.unpack(r);
    }
    S.air = []; for (let n = r.u8(); n > 0; n--) { const o = { id: r.u16(), f: r.u8() }; o.x = r.i16(GRAIN); o.y = r.i16(HIGH); o.z = r.i16(GRAIN); o.dx = r.i8(127); o.dy = r.i8(127); o.dz = r.i8(127); S.air.push(o); }
    const b = {}; b.life = r.u8(); const f = r.u8(); Object.assign(b, { state: LIFE[f & 3], out: !!(f & 4), revived: !!(f & 8), busy: !!(f & 16), hp: r.f32(), pos: [r.f32(), r.f32(), r.f32()], yaw: r.f32(), t: r.u8(), helper: r.u8(), frag: r.u8(), smoke: r.u8(), gear: r.u8(), guns: [] }); for (let n = r.u8(); n > 0; n--) b.guns.push([r.u16(), r.u16()]); S.me = b; return S;
  }

  /** In place of working out the war: one moment of it, from what the other computer told us. */
  frame(dt, eyes) {
    const M = this.match, B = this.buf; M.eyes = Array.isArray(eyes) ? eyes : [eyes]; if (!B.length) return; const last = B.at(-1), want = last.t - DELAY; if (this.clock === null || Math.abs(want - this.clock) > 0.6) this.clock = want; else this.clock += dt + (want - this.clock) * Math.min(1, dt * 3); const t = (this.at = this.clock); M.now = t;
    while (B.length > 2 && B[1].t <= t) B.shift(); const a = B[0], b = B[1] || a, k = b === a ? 0 : clamp((t - a.t) / (b.t - a.t), 0, 1);
    M.time = last.time; M.points = last.points; last.flags.forEach(([o, h, x, y], i) => { const f = M.flags[i]; f.owner = o; f.hold = h; f.near[0] = x; f.near[1] = y; }); M.humans = M.all.filter((s) => s.human);
    this.cars(a, b, k, dt); for (const m of this.late) if (m.t <= b.t + 0.001) m.e = m.e.filter((e) => e[0] !== 'd' || this.happen(e, m.t));      // how somebody died comes before the news that they are down
    this.men(a, b, k); while (this.late.length && this.late[0].t <= t) for (const e of this.late.shift().e) this.happen(e); this.shots(a, b, k, dt); this.myself(last); if ((this.beat -= dt) < 0) { this.beat = 0.2; M.lend(); }
  }
  men(a, b, k) {
    const M = this.match, all = this.W.men, cars = this.W.cars, me = this.me; for (const v of cars) v.crew.fill(null);
    for (let i = 0; i < all.length; i++) {
      const s = all[i], n = b.men[i], o = a.men[i]; if (n.ride < 255) { const v = cars[n.ride]; if (s.f && s !== me) this.strip(s); if (v.crew[n.seat] === null) v.crew[n.seat] = s; }
      if (s === me) { this.seat(s, this.alive && n.state === 'alive' && (s.gone ?? -9) < b.t && this.buf.at(-1).me.life === (this.life & 255) ? n : null); continue; } if ((s.gone ?? -9) >= b.t && n.state === 'alive') continue;
      if (n.cls) s.cls = n.cls; s.hot = n.hot ? M.now : -9; if (n.marked) this.war.spotted.set(s, M.now + 0.3); else this.war.spotted.delete(s);
      const jump = o.x === undefined || n.x === undefined || Math.hypot(o.x - n.x, o.z - n.z) > 8, p = n.x === undefined ? null : jump ? n : { x: lerp(o.x, n.x, k), z: lerp(o.z, n.z, k) };
      if (n.state !== s.state) {
        const was = s.state; s.state = n.state; if (n.state === 'alive') { if (s.f?.dead) { const f = s.f; f.reset(n.x, n.z, n.yaw ?? f.yaw); f.relax = 0; f.perform('rise'); } else if (was === 'dead') s.born = M.now; } else if (s.f && !s.f.dead) { s.f.die(V(Math.sin(s.yaw), 0, Math.cos(s.yaw)), s.f.chest.clone(), 20, null); } if (n.state === 'dead' && s.f) this.buried(s);
      }
      s.hp = n.hp ?? 0; const v = n.ride < 255 ? cars[n.ride] : null; if (v !== s.ride) { s.ride = v; if (v && this.began && !v.far && !v.K.chute) this.audio.play('vehicle_in', { at: v.pos }); } s.seat = n.seat || 0; if (!p || v) continue;
      const N = (s.net ||= {}); Object.assign(N, n, p); if (n.ax !== undefined && o.ax !== undefined && !jump) { N.ax = lerp(o.ax, n.ax, k); N.az = lerp(o.az, n.az, k); N.ay = n.ay === null || o.ay === null ? null : lerp(o.ay, n.ay, k); N.yaw = turn(o.yaw ?? n.yaw, n.yaw, k); } N.ay ??= terrain.at(p.x, p.z) + 1.3; s.vel.set(n.vx, 0, n.vz); if (n.yaw !== undefined) s.yaw = N.yaw; const q = s.f && !s.f.dead ? s.f.pos : null; if (q) s.pos.copy(q); else s.pos.set(p.x, terrain.at(p.x, p.z), p.z);
    }
    for (const v of cars) if (v.up || v.state === 'ready' || v.state === 'fall') v.carry();
  }
  /** You, in and out of vehicles. */
  seat(s, n) { if (!n) return; const v = n.ride < 255 ? this.W.cars[n.ride] : null; s.seat = n.seat || 0; if (v === s.ride) return; const was = s.ride; if (was) { s.ride = null; if (!v || v.K.chute) { const p = this.buf.at(-1).me.pos; s.pos.set(...p); } this.mount(s, was, false); } if (v) { s.ride = v; this.mount(s, v, true); } }

  cars(a, b, k, dt) {
    this.W.cars.forEach((v, i) => {
      const n = b.cars[i], o = a.cars[i], K = v.K, was = v.state; v.seen[0] = n.seen[0] ? this.match.now : -99; v.seen[1] = n.seen[1] ? this.match.now : -99; if (K.chute) { if (n.here && !v.up) v.t = 0; v.up = n.here; if (!n.here) return; }
      if (!K.chute && n.state !== was) { if (n.state === 'ready') v.arrive(); else if (n.state === 'gone') v.go(); else { v.state = n.state; v.t = 0; if (this.began) { const on = this.fleet.on; if (K.air && !K.still) { if (n.state === 'fall') on.down(v, null, null, false); else on.crash(v); } else on.wreck(v, null, null, false); } else if (n.state === 'wreck') this.garage.of(v)?.blow(); } v.state = n.state; }
      if (n.t !== undefined && Math.abs(v.t - n.t) > 1.2) v.t = n.t; else v.t += dt * (n.state === 'gone' ? -1 : 1); v.idle = v.side === null ? 9 : 0; if (!n.here) { v.up = false; if (K.air && n.state === 'ready') v.pos.y = 400; return; }
      const near = o.here && Math.hypot(o.x - n.x, o.z - n.z) < 12, L = (q) => (near ? lerp(o[q], n[q], k) : n[q]), T = (q) => (near ? turn(o[q], n[q], k) : n[q]); if (K.air && !K.chute) v.up = n.up; v.pos.set(L('x'), L('y'), L('z')); if (K.heli) { const on = v.up && n.state === 'ready' && Math.abs(n.vy) < 0.3 && v.high < 2.6; if (on !== !!v.down) v.stand(on); } if (v.K.jet) { v.gear = n.gear; const on = !!v.stand && n.gear && n.state === 'ready' && n.up && Math.abs(n.vy) < 0.3 && v.high < K.feet + 0.35; if (v.stand && on !== !!v.down) v.stand(on); } v.yaw = T('yaw'); v.pitch = T('pitch'); v.roll = T('roll'); v.ty = T('ty'); v.tp = T('tp'); v.v = L('v'); v.spin = L('spin'); v.vy = L('vy'); v.trick = n.roll_ ? 0.5 : 0; v.hp = n.hp * K.hp; if (v.parts && !K.chute) { const L = v.parts.list, had = L.map((p) => p.out); v.parts.bits = n.parts; if (this.began && n.state === 'ready') L.forEach((p, j) => { if (p.out && !had[j]) this.fleet.on.snapped?.(v, p, null); }); }
      if (v.mortar) v.still = !!v.mortar.D.smart || Math.abs(v.v) < 0.8; v.vel.set(-Math.sin(v.yaw) * v.v, K.air ? v.vy : 0, -Math.cos(v.yaw) * v.v); v.went += Math.abs(v.v) * dt; const own = v === this.me?.ride && this.me.seat === 0; if (!own) { v.I.mx = n.mx; v.I.mz = n.mz; v.I.gas = n.gas; } n.mounts.forEach((m, j) => { const w = v.mounts[j], p = near ? o.mounts[j] : m; if (w.yaw !== undefined) { w.yaw = turn(p[0], m[0], k); w.pitch = lerp(p[1], m[1], k); } w.d.set(lerp(p[2], m[2], k), lerp(p[3], m[3], k), lerp(p[4], m[4], k)).normalize(); w.kick = Math.max(0, (w.kick || 0) - dt * 14); });
      for (const s of [v.rock, v.sway, v.slide]) s.update(dt); v.place(); K.seats.forEach((S, j) => { const w = v.mounts[j]; if (j || K.seats[0].role !== 'drive') (S.mount ? post(S, w.yaw, w.p) : w.p.copy(S.at).setY(S.at.y + 1.02)).applyMatrix4(v.frame(S)); }); v.take?.(n.more);
    }); this.began = true;
  }
  /** Missiles and mortar shells on their way. The one you fly yourself is the same thing, seen from inside. */
  shots(a, b, k, dt) {
    const was = this.air || new Map(), now = (this.air = new Map()); for (const n of b.air) {
      const o = a.air.find((q) => q.id === n.id) || n, f = n.f, m = was.get(n.id) || { net: n.id, p: V(), d: V(0, 1, 0), D: { id: f & 8 ? 'lance' : '' }, kind: f & 1 ? 'shell' : 'missile', core: f & 2 ? V() : null, T: 1, pilot: f & 16 ? {} : null, lead: !!(f & 32), team: f & 64 ? 1 : 0, dead: false };
      m.t = f & 4 ? 0 : 1; m.p.set(lerp(o.x, n.x, k), lerp(o.y, n.y, k), lerp(o.z, n.z, k)); m.d.set(lerp(o.dx, n.dx, k), lerp(o.dy, n.dy, k), lerp(o.dz, n.dz, k)); if (m.d.lengthSq() < 1e-4) m.d.set(0, 1, 0); m.d.normalize(); now.set(n.id, m);
    } this.fleet.missiles.list = [...now.values()]; const F = this.flown; if (!F) return; F.t += dt; const m = F.net && now.get(F.net); if (m) { F.p.copy(m.p); F.seen = true; } else if (F.seen || F.t > 3) { F.dead = true; this.flown = null; }
  }
  /** Your own life, as the other computer sees it. */
  myself(S) {
    const b = S.me, s = this.me, war = this.war, f = war.f, h = war.hands; if (!s || !this.alive || b.life !== (this.life & 255) || (s.gone ?? -9) >= S.t) return; s.hp = b.hp; s.t = b.t; s.revived = b.revived; s.helper = b.helper < 255 ? this.W.men[b.helper] : null;
    if (b.state !== 'alive' && s.ride) { const v = s.ride; s.state = b.state; s.ride = null; this.mount(s, v, false); }
    if (b.state === 'alive' && f.dead && s.f) { s.state = 'alive'; s.pos.set(...b.pos); this.risen(s, null, true); } else if (b.state !== 'alive') { if (s.state === 'alive' && s.f && !f.dead) f.die(V(0, 0, 1), f.chest.clone(), 10, null); s.state = b.state; if (b.state === 'dead') this.alive = false; }
    if (f.dead) return; f.hp = Math.max(1, b.hp); if (!s.ride) { this.match.rules?.op?.hop?.(f, b.pos); s.pos.copy(f.pos); s.yaw = f.yaw; s.vel.copy(f.vel); } if (!f.throwing && !h.holding) { h.bag.frag = b.frag; h.bag.smoke = b.smoke; } if (Math.abs(h.gear - b.gear) > 1.5) h.gear = b.gear;
    if (!b.busy && !f.reloading && !s.ride) b.guns.forEach(([ammo, spare], i) => { const g = f.guns[i]; if (!g) return; if (i !== f.idx || (g.sinceShot ?? 9) > 0.8) { if (g.ammo !== ammo) { g.ammo = ammo; if (ammo > 0) g.loaded = true; } } g.reserve = spare === 65535 ? Infinity : spare; });
  }
  gauges(m) {
    const v = this.W.cars[m.v], s = this.me, A = (g, a) => { if (g && a) { g.ammo = a[0]; g.left = a[1] < 0 ? Infinity : a[1]; g.load = a[2]; } }, R = (r, a) => { if (r && a) { r.left = a[0]; r.wait = a[1]; } }; if (!s || s.ride !== v) return; A(v.cannon, m.cannon); A(v.coax, m.coax); if (m.arm && !v.arms[s.seat]) v.arms[s.seat] = new Arm({ ...s.gun, carry: 240, load: 2.6 }, s.gun.id); A(v.arms[s.seat], m.arm); A(v.gun, m.gun); R(v.rack, m.rack); R(v.bay, m.bay); A(v.tossed, m.toss); A(v.mortar, m.mor); v.puffs = m.puffs; m.parts?.forEach((n, i) => { const p = v.parts?.list[i]; if (p) p.left = n; }); v.fixing = m.fix; v.edge = m.edge; v.off = m.off; if (m.nose) v.nose.copy(v.pos).add(V(...m.nose)); if (m.sight && v.sight?.set) v.sight.set(...m.sight); A(v.vls, m.vls); v.bomb = m.bomb ? { x: m.bomb[0], z: m.bomb[1], t: m.bomb[2], T: m.bomb[3] } : v.bomb && this.match.now - v.bomb.t < v.bomb.T + 1 ? v.bomb : null;
  }

  // --- what you do ----------------------------------------------------------------------------------------------------------------------
  point(playing = true) {
    const { war } = this, h = war.hands, s = this.me, f = war.f, I = war.input, p3 = (p) => [p.x, p.y, p.z].map((v) => Math.round(v * 1000) / 1000), e = h.target, v = e ? null : h.mark, on = e || v; const walk = s.f && !s.ride && !f.dead;
    this.say_ = { k: 'i', n: ++this.n, life: this.life, keys: [...I.keys, ...(h.burst ? ['KeyF'] : [])].filter((c) => !['Tab', 'KeyM', 'KeyN', 'KeyP', 'KeyY', 'KeyT', 'KeyX'].includes(c)), fire: playing && h.shoot && !this.above ? 1 : 0, aim: playing && h.aimed && !this.above ? 1 : 0, auto: I.pad ? 1 : 0, at: p3(s.ride && !v ? afloat(h.cursor.clone(), h.camera) : h.cursor), ground: p3(h.ground), sky: s.ride?.K.air ? p3(h.sky) : null, see: e ? this.W.men.indexOf(e) : -1, mark: v ? this.W.cars.indexOf(v) : -1, off: on ? p3(h.cursor.clone().sub(on.pos)) : null, pos: walk ? [f.pos.x, f.pos.z].map((q) => Math.round(q * 1000) / 1000) : null, vel: walk ? [f.vel.x, f.vel.z].map((q) => Math.round(q * 100) / 100) : null, view: h.view ? [h.view.x, h.view.z].map(Math.round) : null, far: Math.round(h.off || 60), asp: +(war.W / war.H).toFixed(2) };
    this.pipe.send(this.say_, false);
  }
  /** What you pressed goes at once, what you hold thirty times a second. */
  /** Aiming a mortar from above: the clicks belong to it, not to the guns. */
  get above() { const S = this.war.hands.spy; return !!S && !S.ship; }
  press() {
    const { war } = this, I = war.input; if (!this.me || !this.alive) return; const keys = [...I.pressed].filter((c) => !['Tab', 'Escape', 'KeyM', 'KeyN', 'KeyP', 'KeyY', 'KeyT', 'KeyX'].includes(c)), slot = this.calling || war.calling || this.above ? -1 : I.slot, tap = I.tap && !this.above; if (keys.length || tap || slot >= 0) this.say({ k: 'p', keys, tap: tap ? 1 : 0, button: I.button, slot }); this.calling = war.calling;
  }
  hold(dt, playing) { if (!this.me || !this.alive) return; const v = this.me.ride, T = v?.mortarAt; if (T) { v.mortarAt = null; this.say({ k: 'mor', v: this.W.cars.indexOf(v), x: T.x, z: T.z, mode: T.mode, mark: T.mark ? this.W.cars.indexOf(T.mark) : -1 }); } if ((this.next -= dt) > 0) return; this.next = Math.max(0, this.next + 1 / 30); this.point(playing); const F = this.flown, P = F?.pilot; if (P) { this.pipe.send({ k: 'fly', x: P.x, z: P.z, dive: P.dive ? 1 : 0, mark: P.mark ? this.W.cars.indexOf(P.mark) : -1, at: [F.at.x, F.at.y, F.at.z] }, !!P.dive !== !!F.told); F.told = P.dive; }
  }
  deploy(p) { this.say({ k: 'go', at: this.hud.keyOf(p), cls: this.me.cls }); }
  join(t, q) { this.say({ k: 'join', t, q }); }
  give() { this.life = -1; this.alive = false; this.say({ k: 'give' }); }
}
