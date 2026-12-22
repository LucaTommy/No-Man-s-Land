import { V, clamp, pick, rand } from '../math.js';
import { terrain } from '../ground.js';
import { HX, HZ } from './land.js';
import { MAP } from './maps/index.js';
import { RACKS } from './arms.js';

// Dustline: every place gives whoever holds it something of its own, so the question is what you need, not which flag is closest.
// MAP.powers says which place gives what. Only the host works with this; guests see what comes of it.

export const POWERS = {
  radar: { short: 'Radar', has: 'Enemy vehicles show on your map', value: 0.3 },
  air: { short: 'Aircraft twice as fast', has: 'Your aircraft come back twice as fast', value: 0.5 },
  fuel: { short: 'Vehicles twice as fast', has: 'Your tanks and jeeps come back twice as fast. It can be blown up', value: 0.6 },
  guns: { short: 'Artillery', has: 'Your squad can call artillery: T, then 6', value: 0.4 },
  yard: { short: 'Repairs', has: 'Vehicles that stop here are repaired', value: 0.1 },
  men: { short: 'Reinforcements', has: 'Your soldiers come back faster', value: 0.4 },
};
/** What a place gives, or null. */
export const powerOf = (f) => POWERS[MAP.powers?.[f.id]] || null;

const REST = 100, SHELLS = 9, WAIT = 3.2, BURN = 120, TANKS = 1500;
export class Powers {
  constructor({ match, fleet, world, fx, audio, people }) {
    Object.assign(this, { match, fleet, world, fx, audio, people }); this.beat = 0; this.at = {}; for (const f of match.flags) { const k = MAP.powers[f.id]; if (k) { this.at[k] = f; f.value = POWERS[k].value; } } this.clear();
    match.quick = (v) => (v.home >= 0 && this.has(v.K.air ? 'air' : 'fuel', v.home) ? 2 : 1); match.haste = (t) => (this.has('men', t) ? 0.7 : 1);
    match.yard = (v) => { const f = this.at.yard; return !!f && v.side !== null && f.owner === v.side && Math.hypot(v.pos.x - f.x, v.pos.z - f.z) < 44; };
  }
  clear() { this.rest = new Map(); this.fire = []; this.fumes = 0; this.leak = 0; this.bots = [rand(40, 90), rand(40, 90)]; }
  has(k, t) { const f = this.at[k]; return !!f && f.owner === t && !(k === 'fuel' && this.fumes > 0); }
  tell(t, a, b, s = 3) { for (const p of this.people()) if (t === null || p.s?.team === t) p.hud.banner(a, b, s); }
  /** Nine shells on one spot, after a warning. Says why not, or null when they are on their way. */
  call(s, at) {
    if (!this.has('guns', s.team)) return [`Hold ${this.at.guns.name} for artillery`, '']; const left = (this.rest.get(s.squad) ?? -999) + REST - this.match.now; if (left > 0) return ['The guns are loading', `${Math.ceil(left)} seconds`];
    this.rest.set(s.squad, this.match.now); this.salvo(s, at); return null;
  }
  salvo(s, at) {
    const p = V(clamp(at.x, 12 - HX, HX - 12), 0, clamp(at.z, 12 - HZ, HZ - 12)); p.y = terrain.at(p.x, p.z); this.fire.push({ s, p, t: WAIT, n: SHELLS }); this.audio.play('bomb_whistle', { at: p });
    for (const q of this.people()) if (q.s?.alive && Math.hypot(q.s.pos.x - p.x, q.s.pos.z - p.z) < 26) q.hud.banner('Artillery', 'Get away from here', 2.4);
  }
  /** Big explosions at the depot: once enough fuel has leaked it goes up, and is worth nothing for two minutes. */
  blast(p, o) {
    const f = this.at.fuel; if (!f || this.fumes > 0 || o.id === 'fuel' || !(o.dmg >= 150) || Math.hypot(p.x - f.x, p.z - f.z) > 26) return; this.leak += Math.min(400, o.dmg); if (this.leak < TANKS) return; this.leak = 0; this.fumes = BURN; this.tell(null, 'The fuel depot is burning', 'It is worth nothing for two minutes', 4);
    for (let i = 0; i < 4; i++) { const x = f.x + rand(-15, 15), z = f.z + rand(-15, 15); this.world.explode(V(x, terrain.at(x, z) + 0.6, z), { r: 8, dmg: 260, by: o.by, id: 'fuel', steel: 2 }); }
  }
  update(dt) {
    const M = this.match; if (M.over) return;
    for (const F of this.fire) {
      F.t -= dt; if (F.t > 0.4 && Math.random() < dt * 14) this.fx.P.add({ p: V(F.p.x + rand(-0.4, 0.4), F.p.y + 0.3, F.p.z + rand(-0.4, 0.4)), v: V(rand(-0.4, 0.4), rand(2, 4), rand(-0.4, 0.4)), life: rand(1.4, 2.4), size: [0.5, rand(1.6, 2.6)], col: [0.75, 0.2, 0.12], alpha: 0.6, spr: 6, drag: 0.7, fadeIn: 0.05 });
      if (F.t <= 0 && F.n > 0) { F.n--; F.t = rand(0.25, 0.6); const a = rand(6.28), r = Math.sqrt(Math.random()) * 13, x = F.p.x + Math.cos(a) * r, z = F.p.z + Math.sin(a) * r; this.world.drop(F.s, V(x - 18, F.p.y + 70, z), V(18 / 1.6, -32, 0), RACKS.barrage); }
    } this.fire = this.fire.filter((F) => F.n > 0);
    if (this.fumes > 0) { this.fumes -= dt; const f = this.at.fuel; if (Math.random() < dt * 9 && M.away(f) < 260) { const k = rand(0.04, 0.1); this.fx.P.add({ p: V(f.x + rand(-9, 9), terrain.at(f.x, f.z) + 1, f.z + rand(-9, 9)), v: V(rand(0.4, 1.6), rand(3, 6), rand(-0.4, 0.6)), life: rand(4, 7), size: [1.6, rand(6, 10)], col: [k, k, k], alpha: 0.5, spr: 5, drag: 0.3, fadeIn: 0.1, spin: rand(-0.3, 0.3) }); } if (this.fumes <= 0) this.tell(this.at.fuel.owner, 'The fuel depot works again', '', 2.6); }
    if ((this.beat -= dt) > 0) return; this.beat = 0.5;
    for (const t of [0, 1]) if (this.has('radar', t)) for (const v of this.fleet.list) if (v.live && v.side === 1 - t && !v.K.still) v.seen[t] = M.now;
    // An army without anybody at the keyboard calls its own artillery, onto a crowd of enemies where none of its own stand.
    for (const t of [0, 1]) {
      if (!this.has('guns', t) || (this.bots[t] -= 0.5) > 0) continue; let best = null, bn = 3; for (const f of M.flags) { const n = f.near[1 - t] - f.near[t] * 3; if (n >= bn) { bn = n; best = f; } } if (!best) { this.bots[t] = 6; continue; }
      const s = pick(M.armies[t].filter((q) => q.alive && !q.human)), e = pick((best.men || []).filter((q) => q.team !== t)); if (!s || !e) continue; this.bots[t] = rand(90, 130); this.salvo(s, e.pos);
    }
  }
}
