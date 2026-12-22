import { V, clamp, rand, pick, wrap } from '../math.js';
import { terrain } from '../ground.js';
import { WATER } from './land.js';
import { CLASSES, launcherOf } from './guns.js';

// What a soldier with a body thinks. It only ever uses the same buttons as the player: walk, run, crouch, aim, fire, throw.
// Nothing here cares who is on a squad or where the flags are; that comes from the match. Later the same head can sit in a tank.

// Nobody opens fire from far outside the picture, except a scout, and their scope gives them away.
const IDEAL = { assault: 8, medic: 17, support: 23, scout: 40 }, SIGHT = { assault: 40, medic: 40, support: 43, scout: 64 };
const eye = V(), g1 = V();

export class Brain {
  constructor(war) { this.war = war; this.I = { mx: 0, mz: 0, slot: -1, at: V() }; this.to = { x: 0, z: 0 }; this.err = V(); this.last = V(); this.want = V(); }
  /** Takes over the body `f` for soldier `s`. */
  start(s, f) {
    Object.assign(this, { s, f, foe: null, seen: -99, since: 0, spot: null, peek: null, up: 0, down: 0, look: rand(0.25), plan: 'march', planT: 0, path: null, goal: null, pathT: 0, stuck: 0, trigger: 0, rest: 0, errT: 0, nade: rand(3, 9), side: pick([-1, 1]), help: 0, hold: 0, sees: false, react: 0, prey: null, steady: 0, again: 0, door: null, heard: null, news: null, checked: -99, hitBy: null, hitAt: -99, told: 0, rear: 0, fixing: null, find_: null, rested: 0 }); this.leave();
    this.at = f.pos.clone(); this.atT = 0; f.onNear = (by) => this.shotAt(by); f.onHurt = (n, d, by) => { this.s.hot = this.war.match.now; if (by) this.shotAt(by, true); }; f.ai = null; this.I.at.copy(f.aimPoint); this.last.copy(f.aimPoint);
  }
  leave() { if (this.spot?.user === this) this.spot.user = null; this.spot = this.peek = null; }
  stop() { this.leave(); if (this.saving?.helper === this.s) this.saving.helper = null; this.saving = null; }
  /** Somebody is shooting at me: look there. */
  shotAt(by, hit = false) {
    const q = by.s || by, f = this.f; if (!q?.pos || q.team === this.s.team) return; if (hit) { this.hitBy = q; this.hitAt = this.now; this.hitFar = Math.hypot(q.pos.x - f.pos.x, q.pos.z - f.pos.z); } if (this.foe && !hit && this.now - this.seen < 2) return;
    // Where the round came from, roughly. From another side than the cover faces: this place is no good any more.
    const d = Math.hypot(q.pos.x - f.pos.x, q.pos.z - f.pos.z), side = Math.abs(wrap(Math.atan2(q.pos.x - f.pos.x, q.pos.z - f.pos.z) - Math.atan2(this.last.x - f.pos.x, this.last.z - f.pos.z))), k = d * (hit ? 0.05 : 0.1);
    this.last.set(q.pos.x + rand(-k, k), q.pos.y + 1.2, q.pos.z + rand(-k, k)); this.seen = Math.max(this.seen, this.now - (hit ? 1 : 2)); if (hit) { this.look = Math.min(this.look, 0.12); if (this.spot && (side > 0.8 || Math.random() < 0.5)) { if (side > 0.8) this.leave(); this.hold = 0; } if (this.plan === 'march') this.planT = 0; }
  }
  /** Somebody calls out an enemy. It takes a moment to sink in, and it is only roughly right. */
  tell(p, wait = rand(0.35, 0.9)) { if (this.sees || this.now - this.seen < 2.5 || this.news) return; const k = 1 + Math.hypot(p.x - this.f.pos.x, p.z - this.f.pos.z) * 0.05; this.news = { x: p.x + rand(-k, k), y: p.y, z: p.z + rand(-k, k), at: this.now + wait }; }
  /** The eyes found somebody: squad mates in earshot hear about it, and whoever stands right here. */
  warn(e) {
    if (this.told > this.now) return; this.told = this.now + rand(1.6, 2.6); const { s, f, war } = this, q = s.squad; let n = 0; for (const b of war.brains) { if (b === this || b.s.team !== s.team) continue; const d = Math.hypot(b.f.pos.x - f.pos.x, b.f.pos.z - f.pos.z); if (d < (b.s.squad === q ? 30 : 12)) { b.tell(e.pos); n++; } }
    if ((n || q.leader) && !((q.called || -99) > this.now - 9) && Math.random() < 0.5) { q.called = this.now; const a = Math.round(Math.atan2(e.pos.x - f.pos.x, -(e.pos.z - f.pos.z)) / 0.7854 + 8) % 8, way = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][a]; war.say(s, pick([`Enemy, ${way}!`, `Contact ${way}!`, `I see them, ${way}!`])); }
  }
  /** A friend falls close by. Whoever saw it knows roughly where it came from, and that this is a bad spot. */
  witness(m, by, cause = {}) {
    const { s, f, now } = this, q = s.squad; if (m === s || m.team !== s.team || Math.hypot(m.pos.x - f.pos.x, m.pos.z - f.pos.z) > 24) return; const G = (q.graves ||= []); if (!G.some((g) => g.m === m && now - g.t < 3)) { G.push({ m, x: m.pos.x, z: m.pos.z, t: now }); if (G.length > 5) G.shift(); }
    if (!by || by.team === s.team || cause.zone === 'blast' || by.ride?.K.air || this.sees || now - this.seen < 1.5) return; const d = Math.hypot(by.pos.x - m.pos.x, by.pos.z - m.pos.z), k = 1 + d * 0.13; this.last.set(by.pos.x + rand(-k, k), by.pos.y + 1.2, by.pos.z + rand(-k, k)); this.seen = now - 2; this.planT = Math.min(this.planT, rand(0.15, 0.4));
    if (!((q.called || -99) > now - 5)) { q.called = now; const w = this.way(by.pos); this.war.say(s, d > 42 ? pick([`Sniper, ${w}! Stay low!`, `Long shot from the ${w}!`]) : pick([`Man down! They are ${w} of us!`, `They got ${m.name}! Look ${w}!`])); }
  }
  way(p) { const f = this.f; return ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(Math.atan2(p.x - f.pos.x, -(p.z - f.pos.z)) / 0.7854 + 8) % 8]; }
  /** Something heavy is coming right at them: which way to step out of its path. */
  traffic() {
    const f = this.f; this.aside = null; for (const v of this.war.fleet.list) { if (!v.live || v.K.air || v.K.still || v.K.boat) continue; const sp = Math.hypot(v.vel.x, v.vel.z); if (sp < 3.5) continue; const dx = f.pos.x - v.pos.x, dz = f.pos.z - v.pos.z, ux = v.vel.x / sp, uz = v.vel.z / sp, a = dx * ux + dz * uz, b = dx * -uz + dz * ux; if (a < 0 || a > v.K.long + sp * 1.5 || Math.abs(b) > v.K.wide + 1.4) continue;
      let k = b >= 0 ? 1 : -1; const F = this.war.map.field, free = (k) => F.straight(f.pos.x, f.pos.z, f.pos.x - uz * k * 2.5, f.pos.z + ux * k * 2.5); if (!free(k) && free(-k)) k = -k; this.aside = { x: -uz * k, z: ux * k, t: this.now + 0.6 }; return; }
  }
  /** No enemy in view: shots carry far, running feet a few metres. Whoever creeps or lies still is not heard. */
  listen() {
    const { f, s } = this; let best = null, bd = 1e9; for (const e of this.war.match.armies[1 - s.team]) {
      if (!e.alive) continue; const d = Math.hypot(e.pos.x - f.pos.x, e.pos.z - f.pos.z); if (d > 72 || d >= bd) continue; const v = e.ride ? 0 : Math.hypot(e.vel.x, e.vel.z), ear = s.steve ? 1.3 : 1, loud = this.now - e.fired < 0.9 ? Math.min(70, (e.gun.noise || 70) * 0.75) : e.f?.prone || e.f?.crouching ? 0 : v > 5 ? 13 : v > 2 ? 6.5 : 0;
      if (d < loud * ear) { bd = d; best = e; }
    }
    // An engine is heard further than any footstep. It turns heads, and whoever has a rocket gets ready.
    if (!best) { const q = s.squad; for (const v of this.war.fleet.list) { if (!v.live || !v.K.tank || v.side !== 1 - s.team || Math.abs(v.v) < 1.5) continue; const d = Math.hypot(v.pos.x - f.pos.x, v.pos.z - f.pos.z); if (d > 62) continue; const k = d * 0.15; this.heard = { x: v.pos.x + rand(-k, k), z: v.pos.z + rand(-k, k), d, engine: true, steps: false, t: this.now }; if (!((q.engine || -99) > this.now - 20)) { q.engine = this.now; this.war.say(s, pick([`I hear a tank, ${this.way(v.pos)}!`, `Engine noise, ${this.way(v.pos)}!`])); } return; } }
    if (!best) return; const H = this.heard, k = bd * (s.steve ? 0.04 : 0.12), steps = this.now - best.fired >= 0.9; if (H && H.t > this.now - 1.2 && H.d < bd) return; this.heard = { x: best.pos.x + rand(-k, k), z: best.pos.z + rand(-k, k), d: bd, steps, t: this.now };
  }

  get now() { return this.war.match.now; }

  // --- eyes --------------------------------------------------------------------------------------------------------------
  sense() {
    const { f, s, war } = this, M = war.match; let best = null, bs = 1e9; const R = SIGHT[s.cls] * (M.murk || 1), mist = M.mist;
    for (const e of M.armies[1 - s.team]) {
      if (!e.alive || e.hidden) continue; const dx = e.pos.x - f.pos.x, dz = e.pos.z - f.pos.z, d = Math.hypot(dx, dz); if (e.human && !M.fair(f.pos, e)) continue; if (d > (e.human ? Math.min(R, (s.cls === 'scout' ? 42 : 25) + (e.flash ? 7 : 0)) : R)) continue; if (mist && d > 20 && d > M.dim(f.pos, e.pos, R) * (e.flash ? 1.5 : 1)) continue; const off = Math.abs(wrap(Math.atan2(-dx, -dz) - f.yaw)); const hitter = e === this.hitBy && this.now - this.hitAt < 4; if (off > (s.steve ? 1.6 : 1.25) && d > 3.5 && e !== this.foe && !hitter) continue; if (d > 11 && !e.flash && !e.ride && e !== this.foe) { const veil = war.map.veil(e.pos.x, e.pos.z); if (veil === 2 || (veil && (e.f ? e.f.crouching : d > 30))) continue; }
      let sc = d + off * 5 - (e === this.foe ? 14 : 0) - (e.flash ? 6 : 0) - (hitter ? 10 : 0) - (s.steve && (e.foe?.human || e.foe === s) ? 12 : 0) - (e.human && d < 30 ? 3 : 0) + (e.f?.crouching ? 5 : 0); for (const b of war.brains) if (b !== this && b.foe === e && b.s.team === s.team) sc += 4; if (sc >= bs) continue;
      const solid = war.map.solids; if (!solid.clear(f.head, e.chest, true) && !(e.f && solid.clear(f.head, e.f.head, true))) continue; bs = sc; best = e;
    }
    // Steel: whoever has a rocket goes for it, the others get out of its way.
    this.prey = null; let pd = 52; const S = war.map.solids; for (const v of war.fleet.list) { if (!v.live || (v.K.air && !v.down) || v.side !== 1 - s.team) continue; const d = Math.hypot(v.pos.x - f.pos.x, v.pos.z - f.pos.z); if (d > pd) continue; S.skip = v; const ok = S.clear(f.head, v.chest, true); S.skip = null; if (ok) { pd = d; this.prey = v; } }
    // A homing launcher reaches into the sky, but one army does not empty all of them at the same aircraft.
    if (!this.prey && s.rockets > 0 && f.guns[1]?.def.arm?.seek) { let ad = 120; for (const v of war.world.planes || []) { if (!v.shown || v.K.chute || v.side !== 1 - s.team || this.now - (v.hunted ?? -99) < 15) continue; const d = Math.hypot(v.pos.x - f.pos.x, v.pos.z - f.pos.z); if (d < ad && S.clear(f.head, v.chest, true)) { ad = d; this.prey = v; } } }
    this.sees = !!best; if (!best && this.prey?.K.tank && pd < 34) { if (this.now - this.seen > 4) this.planT = 0; this.seen = this.now - 1.6; this.last.copy(this.prey.chest); } const N = this.news; if (N && this.now > N.at) { this.news = null; if (!best && this.now - this.seen > 2.5) { this.last.set(N.x, N.y + 1.2, N.z); this.seen = this.now - 2; this.planT = 0; } } if (!best) { if (this.now - this.seen > 2.5) this.listen(); return; } this.heard = null; (s.squad.facts ||= new Map()).set(best, { x: best.pos.x, y: best.pos.y, z: best.pos.z, t: this.now }); this.warn(best); if (best !== this.foe) { if (!this.foe || this.now - this.seen > 3) { this.react = rand(0.16, 0.5) * (1.35 - s.skill * 0.6) * (s.steve ? 0.5 : 1); this.planT = 0; } this.foe = best; this.since = this.now; this.errT = 0; } this.seen = this.now; this.last.copy(best.chest);
  }

  // --- choosing ------------------------------------------------------------------------------------------------------------
  decide() {
    const { f, s, war } = this, M = war.match, q = s.squad; this.planT = rand(0.35, 0.8); const before = this.plan;
    let P = M.perils?.near(f.pos, 2); if (!P) this.wake = 0; else if (!this.wake) this.wake = this.now + rand(1, 5.5) * (1.35 - s.skill) * (s.steve ? 0.6 : 1); if (P && this.now < this.wake) { P = null; this.planT = 0.25; } if (P) { if (before !== 'flee' && !((q.ducked || -99) > this.now - 9)) { q.ducked = this.now; war.say(s, pick(['Incoming! Get out of here!', 'Shells! Move, move!', 'Artillery, run!'])); } this.plan = 'flee'; this.peril = P; this.planT = 0.5; this.leave(); return; } this.out = null;
    // Hit from far away in the open: smoke between us and them.
    if (this.hitFar > 28 && this.now - this.hitAt < 1.6 && !this.spot && s.smokes > 0 && !f.action && !f.swap && !f.throwing) { const l = Math.hypot(this.last.x - f.pos.x, this.last.z - f.pos.z) || 1, to = V(f.pos.x + ((this.last.x - f.pos.x) / l) * 8, 0, f.pos.z + ((this.last.z - f.pos.z) / l) * 8); this.hitFar = 0; if (Math.random() < 0.6 && f.toss('smoke', (from) => war.world.throwItem('smoke', f, from, to))) { s.smokes--; this.throwTo = to; if (Math.random() < 0.5) war.say(s, pick(['Smoke out!', 'Smoke, cross now!'])); } }
    if (war.world.live.some((g) => g.type === 'frag' && g.t < 2.2 && Math.hypot(g.p.x - f.pos.x, g.p.z - f.pos.z) < 6.2)) { if (before !== 'dodge' && !((q.nade || -99) > this.now - 6)) { q.nade = this.now; war.say(s, pick(['Grenade!', 'Grenade, get away!'])); } this.plan = 'dodge'; this.planT = 0.5; this.leave(); return; }
    // Somebody is lying there. Medics go for anyone, the others for their own squad.
    if (this.saving && (this.saving.state !== 'down' || this.saving.helper !== s)) this.saving = null;
    if (!this.saving) { let bd = s.steve ? 52 : s.cls === 'medic' ? 44 : 20; for (const m of M.armies[s.team]) { if (m.state !== 'down' || m.revived || !m.f || (m.helper && m.helper !== s) || (s.cls !== 'medic' && m.squad !== q && !m.human)) continue; const d = Math.hypot(m.pos.x - f.pos.x, m.pos.z - f.pos.z) - (m.human && m.squad === q ? 14 : 0); if (d < bd && (s.cls === 'medic' || m.human || s.steve || this.now - this.seen > 2 || s.nerve > 0.8)) { bd = d; this.saving = m; } } if (this.saving) { this.saving.helper = s; this.help = 0; if (this.saving.human) war.say(s, pick(['Hold on, I am coming!', 'Stay with me!', 'I have you, keep still!'])); } }
    if (this.saving) { this.plan = 'revive'; this.leave(); return; }
    const calm = this.now - this.seen > 5 && this.now - s.hot > 4;
    // A damaged vehicle of ours standing close by, and nobody shooting: support and medics see to it.
    if (calm && (s.cls === 'support' || s.cls === 'medic')) { const keep = this.fixing; this.fixing = null; let b = keep ? 30 : 22; for (const v of war.fleet.list) { if (!v.hurtFor(s) || (v !== keep && v.health > 0.75 && !v.parts.worn) || war.match.now - v.hot < 3) continue; const d = v.reach(f.pos); if (d < b) { b = d; this.fixing = v; } } if (this.fixing) { if (keep !== this.fixing && Math.random() < 0.5) war.say(s, pick(['I will patch that up!', 'Let me fix that.', 'Hold still, I am repairing you!'])); this.plan = 'repair'; this.leave(); return; } } else this.fixing = null;
    // Operations: a machine to break, build or repair. In the squad of a person they lend a hand where that person is.
    const op = M.rules?.op; this.task = null; if (op) { const L = q.leader, own = L?.alive && !q.order, T = op.task(s, f.pos, 34, true); if (T && !(own && Math.hypot(L.pos.x - T.x, L.pos.z - T.z) > 42)) { const keen = !T.spot && op.keen(T.key, s), free = !this.sees && (calm || (this.now - this.seen > 2 && s.nerve > 0.55)); if (free || (keen && this.gap > 12 && this.now - s.hot > 0.8 && f.hp > 35)) { this.brave = keen; this.task = T; op.claim(T.key, s); if (keen && before !== 'work' && !((q.toil || -99) > this.now - 16)) { q.toil = this.now; war.say(s, op.shoutFor(T)); } this.plan = 'work'; this.leave(); return; } } }
    // Something useful lies close by, left by somebody who does not need it any more.
    this.find_ = null; if (calm || (f.hp < 45 && !this.sees)) { let b = s.steve ? 18 : 9; for (const k of war.world.kit) { if (!k.loot || k.t < 1 || !(k.kind === 'health' ? f.hp < 60 : k.kind === 'nades' ? s.frags < CLASSES[s.cls].frags : f.gun.reserve < f.def.spare)) continue; const d = Math.hypot(k.p.x - f.pos.x, k.p.z - f.pos.z); if (d < b) { b = d; this.find_ = k; } } if (this.find_) { this.plan = 'loot'; this.leave(); return; } }
    if (s.errand) { if (this.now > s.errand.until || s.errand.done) s.errand = null; else { this.plan = 'errand'; this.leave(); return; } }
    if (this.prey && s.rockets > 0 && f.guns.length > 1 && this.now > this.again && f.suppress < 1.2) { const d = Math.hypot(this.prey.pos.x - f.pos.x, this.prey.pos.z - f.pos.z); if (d > 8 && !(this.sees && Math.hypot(this.last.x - f.pos.x, this.last.z - f.pos.z) < 11)) { if (before !== 'rocket') { this.steady = 0; this.leave(); if (Math.random() < 0.4) war.say(s, pick(this.prey.K.air ? ['Aircraft! I have a missile!', 'I will bring that one down!'] : this.prey.K.tank ? ['Tank! I have a rocket!', 'I will take that tank!', 'Rocket going out!'] : ['I will stop that car!'])); } this.plan = 'rocket'; return; } }
    const J = s.job, lead = q.leader; this.plan = this.now - this.seen < (s.nerve > 0.75 ? 3 : 6) ? 'fight' : 'march';
    // Going round them: no stopping for a chat on the way, unless somebody is right here. And nobody wanders off on their own because of one enemy.
    if (this.plan === 'fight' && lead?.alive && !q.order && J) { const d = Math.hypot(this.last.x - f.pos.x, this.last.z - f.pos.z), off = Math.hypot(J.x - f.pos.x, J.z - f.pos.z); if (d > 15 && f.hp > 60 && ((J.kind === 'flank' && off > 3) || (J.kind === 'watch' && off > 1.5) || (J.kind === 'close' && Math.hypot(lead.pos.x - f.pos.x, lead.pos.z - f.pos.z) > 20))) this.plan = 'march'; } if (this.plan !== before) { this.leave(); this.hold = 0; }
  }
  /** Steve counts: who is here on both sides, who is hurt, who has no round in the gun. Above 0 it is a good moment to go, below 0 to stay put. */
  odds() { const { f, s, war } = this, P = this.last; let n = 0; for (const b of war.brains) if (b.s.alive && Math.hypot(b.f.pos.x - f.pos.x, b.f.pos.z - f.pos.z) < 26) { if (b.s.team === s.team) n += 0.5; else if (b.s === this.foe || this.now - b.s.fired < 4) n -= Math.hypot(b.f.pos.x - P.x, b.f.pos.z - P.z) < 12 ? 0.8 : 0.5; } if (this.foe?.f?.reloading) n += 1; if (this.foe?.foe && this.foe.foe !== s) n += 0.4; return n + (f.hp - 70) / 45 - f.suppress * 0.5 + (f.gun.ammo / f.def.mag - 0.5) * 0.8; }
  /** Somewhere to fight from. */
  find() {
    const { f, s, war } = this, d = Math.hypot(this.last.x - f.pos.x, this.last.z - f.pos.z), push = s.steve ? clamp(0.5 + this.odds() * 0.35, 0, 1.1) : s.nerve + (s.squad.style === 'push' ? 0.25 : s.squad.style === 'careful' ? -0.25 : 0) + (f.hp > 60 ? 0.1 : -0.35) - f.suppress * 0.35, ideal = Math.min(IDEAL[s.cls] + (push < 0.4 ? 12 : 0), d + 8); this.leave();
    // Other enemies the squad knows of count too, a spot where somebody just fell is no good, and it has to be really between us and them.
    const q = s.squad, also = [...(q.facts || [])].filter(([e, k]) => { const old = this.now - k.t > 7 || !e.alive; if (old) q.facts.delete(e); return !old && Math.hypot(k.x - this.last.x, k.z - this.last.z) > 7; }).map((k) => k[1]).slice(0, 4), graves = (q.graves || []).filter((g) => this.now - g.t < 25), bad = new Set(), S = war.map.solids;
    const open = (c) => !c.any && !c.trench && S.clear(eye.set(c.x, terrain.at(c.x, c.z) + (c.low ? 0.6 : 1.1), c.z), this.last); let c = null, first = null;
    for (let i = 0; i < 3; i++) { c = war.map.field.hide(f.pos, this.last, push > 0.75 ? 20 : 15, (c, w, l) => (bad.has(c) ? 60 : 0) + also.reduce((n, k) => { const x = k.x - c.x, z = k.z - c.z, r = Math.hypot(x, z) || 1; return n + (r < 60 && !c.any && (c.nx * x + c.nz * z) / r > -0.2 ? 6 : 0); }, 0) + (graves.some((g) => Math.hypot(g.x - c.x, g.z - c.z) < 3.5) ? 7 : 0) + Math.abs(l - ideal) * 0.45 + (push > 0.6 ? (l - d) * 0.7 : 0) + (l > d + 6 && push > 0.3 ? 8 : 0) + (c.trench ? -3 : 0)); first ||= c; if (!c || !open(c)) break; bad.add(c); if (i === 2) c = first; } if (c && bad.has(c)) c = first; this.hold = this.now + rand(3, 8) * (1.5 - Math.min(1, push) * 0.9) * (s.cls === 'support' || s.cls === 'scout' ? 1.7 : 1);
    if (c) { c.user = this; this.spot = c; this.up = 0; this.down = rand(0.1, 0.6); this.peek = undefined; } else this.hold = this.now + rand(1, 2);
  }
  /** From behind something tall you have to lean out: a step to the side from which the enemy can be seen. */
  lean() {
    const c = this.spot, S = this.war.map.solids, F = this.war.map.field; this.peek = null; if (!c || c.low) return; const tx = -c.nz, tz = c.nx, a = this.side; for (const k of [0.8, 1.4, 2, 2.8]) for (const q of [a, -a]) { const x = c.x + tx * k * q, z = c.z + tz * k * q; if (F.walkable(x, z) && S.clear(eye.set(x, terrain.at(x, z) + 1.4, z), this.last)) { this.peek = { x, z }; this.side = q; return; } } this.hold = Math.min(this.hold, this.now + 0.3);
  }

  // --- legs ----------------------------------------------------------------------------------------------------------------
  /** Walks to a point. Says how far it still is. */
  go(x, z, run) { this.dest = { x: x, z: z };
    const { f, I, war } = this, F = war.map.field, d = Math.hypot(x - f.pos.x, z - f.pos.z); if (d < 0.35) return d; if (!this.goal || Math.hypot(this.goal.x - x, this.goal.z - z) > 1 || (this.pathT < this.now && d > 2)) { this.goal = { x, z }; this.pathT = this.now + rand(1.6, 3); this.path = d > 60 ? null : F.straight(f.pos.x, f.pos.z, x, z) ? [this.goal] : war.budget-- > 0 ? F.path(f.pos.x, f.pos.z, x, z) : this.path; }
    const P = this.path; if (!P?.length) { this.steer(x, z, run); return d; } while (P.length > 1 && Math.hypot(P[0].x - f.pos.x, P[0].z - f.pos.z) < 0.7) P.shift(); this.steer(P[0].x, P[0].z, run); return d;
  }
  /** Something was heard a moment ago: that is where the eyes go. */
  get alert() { const H = this.heard; return H && this.now - H.t < (H.d < 30 ? 3.2 : 1.8) ? H : null; }
  steer(x, z, run) { const { f, I } = this, H = this.sees ? null : this.alert; if (H && H.d < 34) run = false; const dx = x - f.pos.x, dz = z - f.pos.z, l = Math.hypot(dx, dz) || 1; I.mx = dx / l; I.mz = dz / l; I.sprint = run; if (this.stuck > 0) { const a = this.side * 1.2, c = Math.cos(a), q = Math.sin(a), m = I.mx; I.mx = m * c - I.mz * q; I.mz = m * q + I.mz * c; } if (this.sees) return; if (H && !run) { this.gaze(H.x, H.z); return; }
    // The last two of a squad look over their shoulder now and then.
    if (!run && this.s.slot > 2 && this.rear < this.now) this.rear = this.now + rand(5, 10); const back = !run && this.rear - this.now > 0 && this.rear - this.now < 0.8 ? -1 : 1; this.gaze(f.pos.x + I.mx * 12 * back, f.pos.z + I.mz * 12 * back); }
  gaze(x, z) { this.want.set(x, terrain.at(x, z) + 1.3, z); }
  /** Along the quickest route to something far away. */
  travel(flow, run) { const { f, war, s } = this; if (!flow || !war.map.field.ahead(flow, f.pos, this.to, 7)) return false; const dx = this.to.x - f.pos.x, dz = this.to.z - f.pos.z, l = Math.hypot(dx, dz) || 1, o = (s.slot - 2) * 1.3, x = this.to.x - (dz / l) * o, z = this.to.z + (dx / l) * o; if (l > 4 && war.map.field.walkable(x, z) && war.map.field.straight(f.pos.x, f.pos.z, x, z)) this.steer(x, z, run); else this.steer(this.to.x, this.to.z, run); return true; }

  march() {
    const { f, s, war } = this, M = war.match, q = s.squad, lead = q.leader, calm = this.now - this.seen > 8; s.foe = null; this.I.crouch = false;
    const C = s.call; if (C) { if (C.t > M.now && !s.ride && C.v.room(s) && !lead?.alive) { if (C.v.reach(f.pos) < 1.3) { this.door = C.v; s.call = null; } else this.go(C.v.pos.x, C.v.pos.z, true); return; } s.call = null; }      // a vehicle nobody owns stands close by
    const H = this.alert; if (H?.engine) { this.gaze(H.x, H.z); if (H.d < 30 && !s.rockets && !lead?.alive) this.I.crouch = true; } else if (H && H.d < 34 && !(lead?.alive && H.d > 16)) {
      // Close by: stop and turn round. The bold ones go and look, the others get down and wait for it.
      if (s.nerve > 0.6 && this.now - this.checked > 14) this.checked = this.now; const bold = this.now - this.checked < 5; this.gaze(H.x, H.z); if (bold && H.d > 4) { this.go(H.x, H.z, false); this.gaze(H.x, H.z); this.I.crouch = H.d < 12 && H.steps; return; }
      if (this.now - H.t < 1.4 && H.d < 22) { this.I.mx = this.I.mz = 0; this.I.crouch = s.nerve < 0.75; this.I.aim = true; return; }
    }
    if (lead?.alive && !q.order) return this.job(lead);
    const g = q.via || q.goal; if (!g) { this.watch(); return; } const far = war.map.field.far(g.flow, f.pos.x, f.pos.z); if (q.via ? far > 5 : far > 15) { this.travel(g.flow, calm || s.nerve > 0.6); return; } if (q.via) { this.watch(); return; }
    // At the flag: spread out, take cover, look outwards.
    if (!this.post || this.post.g !== g || this.now > this.post.t) { const a = rand(6.28), d = rand(3, 13), p = war.map.field.open(g.x + Math.cos(a) * d, g.z + Math.sin(a) * d, 4) || g; this.post = { g, x: p.x, z: p.z, t: this.now + rand(6, 14) }; } if (this.go(this.post.x, this.post.z, false) < 0.9) { this.I.mx = this.I.mz = 0; this.watch(); }
  }
  /** In the squad of a person: each has something to do, see squad.js. */
  job(lead) {
    const R = lead.ride; if (R && R.room(this.s) && this.s.cls !== 'scout' && R.reach(this.f.pos) < 24) { if (R.reach(this.f.pos) < 1.3) this.door = R; else this.go(R.pos.x, R.pos.z, true); return; }
    const { f, s, I, war } = this, L = lead.pos, J = s.job, d = Math.hypot(L.x - f.pos.x, L.z - f.pos.z), F = war.map.field; if (J?.kind === 'raid') { if (F.far(J.g.flow, f.pos.x, f.pos.z) > 13) this.travel(J.g.flow, !this.sees); else { if (!this.post || this.post.g !== J.g || this.now > this.post.t) { const a = rand(6.28), p = F.open(J.g.x + Math.cos(a) * 8, J.g.z + Math.sin(a) * 8, 4) || J.g; this.post = { g: J.g, x: p.x, z: p.z, t: this.now + rand(6, 14) }; } if (this.go(this.post.x, this.post.z, false) < 0.9) this.watch(); } return; }
    if (d > 40 || (!J && d > 26)) { if (!this.travel(war.homeward(lead, f.pos), true)) this.go(L.x, L.z, true); return; }
    if (!J || J.kind === 'close') { const a = (s.slot * 1.257 + s.id) % 6.283, r = 4.2 + (s.slot % 3) * 1.6, x = L.x + Math.cos(a) * r, z = L.z + Math.sin(a) * r; if (this.resting ? d > 10.5 : true) this.resting = this.go(x, z, d > 12 || lead.f?.sprinting) < 1.2 && lead.vel.length() < 1; if (this.resting) this.watch(); return; }
    const off = Math.hypot(J.x - f.pos.x, J.z - f.pos.z), pace = J.kind === 'point' || J.kind === 'wing' || J.kind === 'rear'; if (off > (this.there === J ? 3 : 1)) { this.there = null; this.go(J.x, J.z, (J.run && !this.sees) || off > 11 || (pace && lead.f?.sprinting && off > 3)); if (this.sees && !I.sprint) this.shoot(this.dt, Math.hypot(this.last.x - f.pos.x, this.last.z - f.pos.z)); return; }
    this.there = J; if (J.kind === 'flank' || J.kind === 'push') { s.job = null; return; } this.watch(J.face); if (J.face) I.crouch = !!J.low;
  }
  /** Standing about, looking around, filling the gun. */
  watch(face = null) { const { f, s } = this, H = this.alert; if (H) { this.gaze(H.x, H.z); this.glance = this.now + 0.8; } else if (!(this.glance > this.now)) { this.glance = this.now + rand(1.2, 3.5); const e = face || this.war.match.bases[1 - s.team], a = Math.atan2(e.z - f.pos.z, e.x - f.pos.x) + rand(-1.3, 1.3) * (face ? 0.45 : 1); this.gaze(f.pos.x + Math.cos(a) * 14, f.pos.z + Math.sin(a) * 14); } this.I.crouch = s.id % 3 !== 0; if ((s.cls === 'scout' || s.cls === 'support') && s.id % 2 && !this.I.mx && !this.I.mz && f.vel.length() < 0.6 && !s.squad.leader) this.I.prone = true; }

  fight(dt) {
    const { f, s, I, war } = this, d = Math.hypot(this.last.x - f.pos.x, this.last.z - f.pos.z), D = f.def, age = this.now - this.seen, low = f.gun.ammo === 0 || f.reloading; s.foe = this.foe; I.crouch = false; this.want.copy(this.last);
    if (this.foe && !this.foe.alive) { this.foe = null; this.seen -= 2.5; }
    // Someone is right there: go for them, or get back if you carry a long gun.
    if (this.sees && d < 10 && s.nerve > 0.45 && !low) { this.leave(); if (d < 2.4 && s.cls !== 'scout') { const a = this.side; I.mx = (-(this.last.z - f.pos.z) / d) * a; I.mz = ((this.last.x - f.pos.x) / d) * a; } else if (s.cls === 'assault' || s.nerve > 0.9) this.go(this.last.x, this.last.z, false); else this.strafe(d); return this.shoot(dt, d); }
    if (this.now > this.hold || (this.spot && Math.hypot(this.last.x - this.spot.x, this.last.z - this.spot.z) < 5)) this.find(); const c = this.spot;
    if (!c) { if (age > 1.5 && s.nerve > 0.5) this.go(this.last.x, this.last.z, age > 2.5); else this.strafe(d); I.crouch = !low && s.nerve < 0.5 && d > 18; this.lie(d, low); return this.shoot(dt, d); }
    const off = Math.hypot(c.x - f.pos.x, c.z - f.pos.z); if (off > 0.8 && !this.peek) { const run = off > 3 && (!this.sees || off > 7 || f.suppress > 0.5); this.go(c.x, c.z, run); if (!run) this.shoot(dt, d); else this.calmTrigger(); return; }
    // Steve knows when to wait: badly hurt, he stays down until he is better; with half a magazine and his head down, he fills it.
    if (s.steve && d > 9) { if (f.hp < 38 && this.now > this.rested) { this.rested = this.now + 16; this.up = 0; this.down = 9; } if (this.down > 2 && f.hp > 75) this.down = 0.2; if (this.up <= 0 && f.gun.ammo < f.def.mag * 0.4 && !f.reloading && !f.action) f.reload(); }
    // Behind cover: up to shoot, down to breathe.
    if (low) { I.crouch = true; if (this.peek && off > 0.5) this.go(c.x, c.z, false); this.calmTrigger(); if (!f.reloading) f.reload(); return; }
    if (this.up > 0) {
      this.up -= dt; if (this.peek === undefined) this.lean(); if (this.peek && Math.hypot(this.peek.x - f.pos.x, this.peek.z - f.pos.z) > 0.3) this.go(this.peek.x, this.peek.z, false); I.crouch = !c.low && f.suppress > 0.4; if (!c.low && !I.mx && !I.mz) this.lie(d, false); this.shoot(dt, d); if (f.suppress > 0.9 + s.nerve * 0.5 || this.up <= 0) { this.up = 0; this.down = rand(0.4, 1.5) * (1.4 - s.nerve * 0.6) + f.suppress * 0.6; }
    } else { this.down -= dt; I.crouch = true; this.calmTrigger(); if (this.peek && off > 0.4) this.go(c.x, c.z, false); if (this.down <= 0) { this.up = rand(1.3, 3.2) * (s.cls === 'support' ? 1.6 : 1); this.side = this.peek ? this.side : pick([-1, 1]); if (this.peek === null && !c.low) this.hold = 0; } }
    this.bomb(d, age);
  }
  /** Far from the enemy and nothing to hide behind: snipers, machine gunners and the frightened lie down, for a while. */
  lie(d, low) {
    const { f, s, I } = this, want = d > 17 && (s.cls === 'scout' || s.cls === 'support' || f.suppress > 0.4 || s.nerve < 0.4 || low); if (want && !(this.flatT > this.now) && !(this.upT > this.now)) { if (Math.random() < 0.5) this.flatT = this.now + rand(4, 9); this.upT = (this.flatT > this.now ? this.flatT : this.now) + rand(3, 8); }
    if (this.flatT > this.now && d > 12) { I.prone = I.crouch = true; I.mx = I.mz = 0; I.sprint = false; }
  }
  strafe(d) { const { f, I } = this, x = this.last.x - f.pos.x, z = this.last.z - f.pos.z, l = d || 1, fwd = clamp((d - IDEAL[this.s.cls]) / 12, -0.7, 0.7) * this.s.nerve; if (!(this.sideT > this.now)) { this.sideT = this.now + rand(0.6, 1.7); this.side *= -1; } I.mx = (-z / l) * this.side * 0.8 + (x / l) * fwd; I.mz = (x / l) * this.side * 0.8 + (z / l) * fwd; const X = f.pos.x + I.mx * 1.2, Z = f.pos.z + I.mz * 1.2; if (!this.war.map.field.walkable(X, Z) || terrain.at(X, Z) < WATER) { this.side *= -1; I.mx = I.mz = 0; } }
  calmTrigger() { this.trigger = 0; this.rest = Math.max(this.rest, 0.15); }

  // --- hands ---------------------------------------------------------------------------------------------------------------
  shoot(dt, d) {
    const { f, s, I, foe } = this, D = f.def, age = this.now - this.seen; if ((this.react -= dt) > 0) return;
    // Out of sight for a moment: a machine gunner keeps the place under fire, the others wait for a better look.
    const blind = !this.sees; if (blind && !(s.cls === 'support' && age < 3.2) && age > 0.5) { I.aim = s.cls === 'scout'; return; } I.aim = d > 7 || s.cls === 'scout';
    if ((this.errT -= dt) < 0) { this.errT = rand(0.25, 0.5); const k = (0.012 + 0.03 * (1 - s.skill)) * d * (1 + f.suppress * 0.9) * (1 + (s.steve ? 0.7 : 1.6) * Math.exp(-(this.now - this.since) * 0.9)) * (blind ? 2 : 1) * (D.scope ? 0.5 : 1) * (s.steve ? 0.5 : 1) * (foe?.human ? this.war.mercy * (d > 24 ? 1.5 : 1) : 1) + 0.05; this.err.set(rand(-k, k), rand(-k, k) * 0.45, rand(-k, k)); }
    const T = foe && !blind ? foe : null; if (T) { const lead = d / (D.speed || 200); this.want.copy(T.chest).addScaledVector(T.vel, lead * 0.9); if (s.cls === 'scout' && s.skill > 0.7 && T.f) this.want.y = T.f.head.y - 0.04; } this.want.add(this.err);
    if (s.frown !== foe) { s.frown = foe; } if (Math.abs(f.off) > 0.22) return;
    if (this.trigger > 0) { this.trigger -= dt; I.fire = true; if (D.mode === 'semi') { this.beat = (this.beat || 0) - dt; if (this.beat < 0) { I.pulled = true; this.beat = (60 / D.rpm) * rand(1.05, 1.55); } I.fire = I.pulled; } if (this.trigger <= 0) this.rest = (D.scope ? rand(0.3, 0.9) : D.mode === 'semi' ? rand(0.3, 0.9) : rand(0.25, 0.75)) * (1.3 - s.skill * 0.4) * (s.steve ? 0.75 : 1); s.fired = this.now; }
    else if ((this.rest -= dt) <= 0 && (f.ads > 0.75 || !I.aim)) this.trigger = D.scope ? 0.06 : D.mode === 'semi' ? rand(0.6, 1.6) : d < 12 ? rand(0.5, 1) : s.cls === 'support' ? rand(0.5, 1.3) : rand(0.2, 0.55);
  }
  /** A grenade for someone who will not come out; smoke to cross open ground. */
  bomb(d, age) {
    const { f, s, war } = this; if ((this.nade -= 1 / 60) > 0 || f.action || f.swap || age > 7 || d < 8 || d > (f.prone ? 10 : 20)) return; this.nade = rand(0.5, 1.5); if (age < (s.bomber > 0.7 ? 0.2 : 1.2) || s.frags < 1) return; const P = this.last; for (const m of war.match.armies[s.team]) if (m.alive && Math.hypot(m.pos.x - P.x, m.pos.z - P.z) < 6.5) return;
    const to = V(P.x + rand(-1.2, 1.2), 0, P.z + rand(-1.2, 1.2)); if (f.toss('frag', (from) => war.world.throwItem('frag', f, from, to))) { s.frags--; this.nade = rand(9, 22); this.throwTo = to; if (s.squad.leader || Math.random() < 0.3) war.say(s, pick(['Grenade out!', 'Throwing a grenade!', 'Frag, get down!'])); }
  }
  /** Out with the launcher, kneel, lead it a little, fire. */
  rocket(dt) {
    const { f, s, I, war } = this, v = this.prey; if (!v?.live || s.rockets < 1 || (v.K.air && !v.shown)) { this.planT = 0; return; } if (f.idx !== 1) { if (!f.swap && !f.action) I.slot = 1; } const D = launcherOf(s).arm, sky = v.K.air && !v.down, d = Math.hypot(v.pos.x - f.pos.x, v.pos.z - f.pos.z); if (f.idx === 1 && !f.gun.ammo) { if (!f.action) I.reload = true; I.crouch = true; return; }
    if (d > (sky ? 130 : D.seek ? 60 : 36)) { this.go(v.pos.x, v.pos.z, false); this.steady = 0; } else I.crouch = d > 12; I.aim = true; this.want.copy(v.chest).addScaledVector(v.vel, (d / D.speed) * 0.85).add(this.err); if ((this.errT -= dt) < 0) { this.errT = 0.7; const k = d * (0.012 + 0.028 * (1 - s.skill)) * (v.driver?.human ? 1.25 : 1); this.err.set(rand(-k, k), rand(-k, k) * 0.3, rand(-k, k)); }
    if (f.idx === 1 && !f.swap && f.ads > 0.7 && Math.abs(f.off) < 0.08) this.steady += dt; if (this.steady > 0.75 + (1 - s.skill) * 0.7) { if (!sky && war.match.armies[s.team].some((m) => m !== s && m.alive && m.ride !== v && Math.hypot(m.pos.x - v.pos.x, m.pos.z - v.pos.z) < 4.5)) { this.steady = 0.3; return; } f.lock = D.seek ? v : null; I.fire = I.pulled = true; if (!f.gun.ammo || f.gun.sinceShot < 0.1) { if (sky) v.hunted = this.now; s.rockets--; s.fired = this.now; this.steady = 0; this.again = this.now + (s.rockets ? 3.4 : 0); } }
  }
  /** Out of the place where the shells come down, by the shortest way there is. */
  flee() {
    const { f, war } = this, P = this.peril, F = war.map.field; if (!P) { this.planT = 0; return; } if (!this.out || Math.hypot(this.out.x - P.x, this.out.z - P.z) < P.r) { const a0 = Math.atan2(f.pos.z - P.z, f.pos.x - P.x); this.out = null; for (const o of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, -2.4, 3.1]) { const a = a0 + o, r = P.r + 4, q = F.open(P.x + Math.cos(a) * r, P.z + Math.sin(a) * r, 3); if (q && F.far(war.match.flags[0].flow, q.x, q.z) < 5000 && terrain.at(q.x, q.z) > WATER - 0.3) { this.out = q; break; } } if (!this.out) { this.I.prone = this.I.crouch = true; return; } }
    this.I.crouch = false; if (this.go(this.out.x, this.out.z, true) < 1) { this.I.crouch = true; this.I.mx = this.I.mz = 0; }
  }
  dodge() { const { f, war } = this; let n = null, bd = 9; for (const g of war.world.live) if (g.type === 'frag') { const d = Math.hypot(g.p.x - f.pos.x, g.p.z - f.pos.z); if (d < bd) { bd = d; n = g; } } if (!n) { this.planT = 0; return; } const dx = f.pos.x - n.p.x + 0.01, dz = f.pos.z - n.p.z, l = Math.hypot(dx, dz); let a = Math.atan2(dz, dx); for (const o of [0, 0.6, -0.6, 1.2, -1.2]) if (war.map.field.straight(f.pos.x, f.pos.z, f.pos.x + Math.cos(a + o) * 3, f.pos.z + Math.sin(a + o) * 3)) { a += o; break; } this.I.crouch = false; this.I.mx = Math.cos(a); this.I.mz = Math.sin(a); this.I.sprint = true; if (l < 4.5) f.perform('roll', this.I.mx, this.I.mz); if (l > 7.5) this.planT = 0; }
  revive(dt) {
    const { f, s, war, saving: m } = this; if (!m) { this.planT = 0; return; } const d = Math.hypot(m.pos.x - f.pos.x, m.pos.z - f.pos.z); this.I.crouch = false;
    if (d < 16 && d > 5 && s.smokes > 0 && (this.now - this.seen < 5 || (s.steve && this.now - m.hot < 12)) && !f.action && !f.swap && f.toss('smoke', (from) => war.world.throwItem('smoke', f, from, V(m.pos.x, 0, m.pos.z)))) s.smokes--; if (d > 1.15) { this.go(m.pos.x, m.pos.z, d > 2.5); this.help = 0; return; }
    this.I.crouch = this.I.tend = true; this.gaze(m.pos.x, m.pos.z); this.want.y -= 0.9; this.help += dt; m.helped = this.help / 2.3; if (this.help > 2.3) { war.match.revive(m, s); this.saving = null; this.planT = 0.1; }
  }
  /** Beside the vehicle, on the knees, tools out. */
  repair(dt) { const { f, s, I } = this, v = this.fixing; if (!v?.hurtFor(s) || this.sees || this.now - s.hot < 1) { this.fixing = null; this.planT = 0; return; } this.planT = Math.max(this.planT, 0.2); v.tended = v.reach(f.pos) < 9 ? this.now : v.tended; if (v.reach(f.pos) > 1.7) { this.go(v.pos.x, v.pos.z, v.reach(f.pos) > 6); return; } I.crouch = I.tend = true; this.gaze(v.pos.x, v.pos.z); v.tend(s, dt); }
  /** Hands on a machine. */
  /** How far away the enemy is that they see. */
  get gap() { return this.sees ? Math.hypot(this.last.x - this.f.pos.x, this.last.z - this.f.pos.z) : 99; }
  /** Two at each machine keep at it while the others shoot: only somebody close, or a hit, makes them stop. */
  work() { const { f, s, I } = this, T = this.task; if (!T || (this.brave ? this.gap < 12 : this.sees) || this.now - s.hot < (this.brave ? 0.3 : 0.5)) { this.task = null; this.planT = 0; return; } const d = Math.hypot(T.x - f.pos.x, T.z - f.pos.z); if (d > 2.5) { this.go(T.x, T.z, d > 5); return; } I.crouch = I.tend = true; this.gaze(T.x, T.z); this.war.match.rules.op.work(s, T, this.dt); }
  /** The person in the squad asked for something: bring it. */
  errand() { const { f, s, war } = this, E = s.errand, P = E.who.pos, d = Math.hypot(P.x - f.pos.x, P.z - f.pos.z); this.I.crouch = false; if (d > 3.2) { if (d > 26) this.travel(war.homeward(E.who, f.pos), true); else this.go(P.x, P.z, true); return; } E.done = true; s.errand = null; war.give(s, E.kind, E.who); war.say(s, E.kind === 'ammo' ? pick(['Ammunition, take it!', 'Here, fill up!']) : pick(['Here, patch yourself up!', 'Bandages, quick!'])); this.planT = 0; }

  update(dt) {
    this.dt = dt; const { f, s, I, war } = this; I.mx = I.mz = 0; I.sprint = I.fire = I.pulled = I.aim = I.reload = I.tend = I.prone = false; this.dest = null; I.slot = -1;
    if (f.stun > 0) { I.crouch = true; f.update(dt, I); return; } if ((this.look -= dt) < 0) { this.look = s.steve ? rand(0.08, 0.13) : rand(0.14, 0.28); this.sense(); this.traffic(); } if ((this.planT -= dt) < 0) this.decide();
    if (this.plan !== 'rocket' && f.idx !== 0 && !f.swap) I.slot = 0; if (this.plan === 'fight') this.fight(dt); else if (this.plan === 'rocket') this.rocket(dt); else if (this.plan === 'dodge') this.dodge(); else if (this.plan === 'flee') this.flee(); else if (this.plan === 'revive') this.revive(dt); else if (this.plan === 'errand') this.errand(); else if (this.plan === 'repair') this.repair(dt); else if (this.plan === 'work') this.work(); else if (this.plan === 'loot') { const k = this.find_; if (k && k.t > 0 && this.go(k.p.x, k.p.z, false) > 0.5) this.planT = Math.max(this.planT, 0.1); else this.planT = 0; } else { this.march(); if (f.gun.ammo < f.def.mag * 0.5 && !f.action) I.reload = true; }
    if (this.aside && this.aside.t > this.now) { I.mx = this.aside.x; I.mz = this.aside.z; I.sprint = true; I.crouch = I.prone = false; } if (this.sees && this.plan !== 'fight' && this.plan !== 'flee' && this.plan !== 'dodge' && this.plan !== 'rocket' && this.plan !== 'revive') this.planT = Math.min(this.planT, 0.1); if (this.saving && this.sees && this.plan === 'revive' && this.help <= 0 && s.nerve > 0.5) { const d = Math.hypot(this.last.x - f.pos.x, this.last.z - f.pos.z); if (d < 24 && !I.sprint) this.shoot(dt, d); }
    // Eyes and gun follow at a human speed.
    const k = 1 - Math.exp(-(this.sees ? 9 + s.skill * 6 : 5) * dt); if (f.throwing && this.throwTo) g1.set(this.throwTo.x, f.pos.y + 1.3, this.throwTo.z); else g1.copy(this.want); I.at.lerp(g1, k); const ax = I.at.x - f.pos.x, az = I.at.z - f.pos.z; if (Math.hypot(ax, az) < 1) I.at.copy(g1);
    // Going nowhere although the legs are moving: try round the side.
    // Why walk round a fence when you can jump it: only towards where they are going anyway.
    if ((I.mx || I.mz) && !f.prone && (this.leap = (this.leap || 0) - dt) < 0) { this.leap = 0.2; const t = this.dest || s.squad.via || s.squad.goal; if (t) { const dx = t.x - f.pos.x, dz = t.z - f.pos.z, l = Math.hypot(dx, dz); if (l > 4) for (const [x, z] of [[dx / l, dz / l], [I.mx, I.mz]]) if ((x * dx + z * dz) / l > 0.5 && f.vault(x, z)) { this.pathT = 0; break; } } }
    if ((this.atT += dt) > 0.7) { this.atT = 0; const moved = this.at.distanceTo(f.pos); this.at.copy(f.pos); if ((I.mx || I.mz) && moved < 0.35) { if (f.vault(I.mx, I.mz)) return; this.stuck = 0.8; this.side *= -1; this.pathT = 0; this.goal = null; } } this.stuck -= dt; f.speed = this.pace * (terrain.at(f.pos.x, f.pos.z) < WATER - 0.15 ? 0.55 : 1); f.update(dt, I);
  }
}
Brain.prototype.pace = 1;
