import { V, clamp01, rand } from '../math.js';
import { terrain } from '../ground.js';
import { hash } from './land.js';
import { MAP } from './maps/index.js';

// Loose snow above the roads of the fjord. Enough explosions on a slope and it lets go: a crack, a rumble, then a wall of snow runs down
// and buries whoever is below, friend or enemy, and leaves deep heaps on the road until the round is over. MAP.slides: where it breaks
// off (x, z), which way it runs (dx, dz), how wide and how long. The host decides when; everybody runs the same slide from there.

const ROCK = !!MAP.peak, NEED = 420, SPEED = 23, CRACK = 1.4, REST = 150, SPR = () => 5 + ((Math.random() * 3) | 0);
export class Slides {
  constructor({ world, fx, audio, people, guest }) { Object.assign(this, { world, fx, audio, people, guest }); this.list = MAP.slides.map((z, i) => ({ ...z, i, load: 0, t: -1, rest: 0, by: null, far: 0 })); this.clear(); }
  clear() { for (const z of this.list) Object.assign(z, { load: 0, t: -1, rest: 0, by: null, far: 0, hit: new Set() }); }
  /** An operation can say which slopes are loose this round. */
  loose(z) { const L = this.world.rules?.S?.op?.loose; return !L || L.includes(z.i); }
  /** Metres down the slope and to the side of its middle. */
  rel(z, p) { const x = p.x - z.x, q = p.z - z.z; return [x * z.dx + q * z.dz, x * z.dz - q * z.dx]; }
  /** The slope under a point that is ready to go, or null. */
  at(p) { return this.list.find((z) => { if (z.t >= 0 || z.rest > 0 || !this.loose(z)) return false; const [a, s] = this.rel(z, p); return a > -16 && a < z.len * 0.55 && Math.abs(s) < z.w / 2 + 4; }) || null; }
  blast(p, o) { if (this.guest() || !(o.dmg > 40)) return; const z = this.at(p); if (!z || p.y > terrain.at(p.x, p.z) + 6) return; z.load += Math.min(300, o.dmg); if (o.by) z.by = o.by; if (z.load >= NEED) this.go(z.i); }
  go(i) {
    const z = this.list[i]; z.t = 0; z.load = 0; z.far = -6; z.hit = new Set(); const at = V(z.x, terrain.at(z.x, z.z), z.z); this.audio.play(this.audio.mine.avalanche?.length ? 'avalanche' : 'tower_collapse', { at }); this.audio.play('explosion_low', { at });
    for (const p of this.people()) { const q = p.s?.ride?.pos || p.s?.pos; if (!q || !p.s.alive) continue; const [a, s] = this.rel(z, q), below = a > -10 && a < z.len + 14 && Math.abs(s) < z.w / 2 + 12; if (below) p.hud.banner(ROCK ? 'Rockslide' : 'Avalanche', 'Get off the slope, to the side', 3); else if (Math.hypot(q.x - z.x, q.z - z.z) < 260) p.hud.note(ROCK ? 'Rockslide' : 'Avalanche', p.s === (z.by?.s || z.by) ? 'You set it off' : ROCK ? 'The rocks came down' : 'The snow came down', 2.6); }
  }
  /** A place on the slope: `a` metres down it, `s` to the side. */
  spot(z, a, s) { const x = z.x + z.dx * a + z.dz * s, q = z.z + z.dz * a - z.dx * s; return V(x, terrain.at(x, q), q); }
  update(dt) {
    for (const z of this.list) {
      if (z.rest > 0) z.rest -= dt; if (z.t < 0) { z.load = Math.max(0, z.load - 6 * dt); continue; }
      z.t += dt; const run = Math.max(0, z.t - CRACK), was = z.far, a = (z.far = run ? Math.min(z.len, SPEED * run * Math.min(1, 0.35 + run * 0.4)) : -6), end = a >= z.len, eye = this.world.eyes?.[0], near = eye && Math.hypot(eye.x - z.x, eye.z - z.z) < 330;
      if (near) this.show(z, a, run, dt, end); if (run && !end) { this.sweep(z, a); const step = 5; if (Math.floor(a / step) !== Math.floor(was / step)) this.lay(z, a); const R = this.world.train; if (R && !this.guest() && (z.z + z.dz * was - R.R.z) * (z.z + z.dz * a - R.R.z) <= 0 && z.dz) R.snow(z.x, z.w * 0.4); }
      if (near && run && !end) this.fx.shake = Math.max(this.fx.shake, 0.5 * clamp01(1.3 - Math.hypot(eye.x - z.x - z.dx * a, eye.z - z.z - z.dz * a) / 130)); if (z.t > z.len / SPEED + CRACK + 6) { z.t = -1; z.rest = REST; z.by = null; }
    }
  }
  /** Whoever the front reaches is swept away. */
  sweep(z, a) {
    if (this.guest()) return; const W = this.world, by = z.by, hit = (p) => { const [d, s] = this.rel(z, p); return d < a + 2 && d > a - 13 && Math.abs(s) < z.w / 2 * (0.8 + 0.2 * (a / z.len)) + 2; }, info = { id: 'avalanche', zone: 'blast' };
    for (const s of W.soldiers) if (!s.hidden && s.state === 'alive' && !s.ride && !z.hit.has(s) && hit(s.pos)) { z.hit.add(s); W.hooks.struck?.(s, 400, by, info); }
    for (const m of W.motors || []) if (m.live && !m.K.rails && !z.hit.has(m) && !(m.K.air && m.pos.y > terrain.at(m.pos.x, m.pos.z) + 5) && hit(m.pos)) { z.hit.add(m); m.hurt(m.K.tank ? m.K.hp * 0.6 : m.K.hp * 1.2, by && W.who(by), info); if (m.slip) { m.slip.x += z.dx * 9; m.slip.z += z.dz * 9; } }
  }
  /** Snow left behind: deeper the further down, and trees go with it. */
  lay(z, a) {
    const k = a / z.len; for (let s = -z.w / 2; s < z.w / 2; s += 7) { const p = this.spot(z, a, s + (hash(a | 0, s) - 0.5) * 6); if (!this.guest()) this.world.walls.blast(p, 2.2, 1.2); if (k > 0.45) terrain.dig(p.x, p.z, 5 + 3 * hash(s, a | 0), -(0.35 + 0.75 * k), this.world.solids); }
  }
  show(z, a, run, dt, end) {
    const P = this.fx.P, puff = (p, v, life, s0, s1, al = 0.55) => { const w = rand(0.5, 0.98); P.add({ p, v, life, size: [s0, s1], col: ROCK ? [w * 0.42, w * 0.385, w * 0.33] : [w * 0.95, w * 0.98, w * 1.04], alpha: al, spr: SPR(), drag: 0.9, fadeIn: 0.08, spin: rand(-0.4, 0.4) }); }; let n = dt * (run ? (end ? 26 : 190) : 40);
    while (n-- > Math.random()) {
      const s = (Math.random() - 0.5) * z.w; if (!run) { puff(this.spot(z, rand(-5, 3), s).add(V(0, 0.4, 0)), V(z.dx * 2, rand(0.5, 2), z.dz * 2), rand(0.8, 1.6), 0.8, rand(2, 3.5), 0.4); continue; } if (end) { puff(this.spot(z, z.len - rand(0, 16), s).add(V(0, 1, 0)), V(z.dx * rand(1, 6), rand(0.3, 1.6), z.dz * rand(1, 6)), rand(2, 4.5), 3, rand(7, 12), 0.3); continue; }
      if (ROCK && Math.random() < 0.5) { const q = this.spot(z, a + rand(-4, 2), s), c = rand(0.1, 0.26); P.add({ p: q.add(V(0, 0.5, 0)), v: V(z.dx * rand(12, 22), rand(2, 8), z.dz * rand(12, 22) + rand(-2, 2)), life: rand(0.7, 1.6), size: [rand(0.3, 1), 0.25], col: [c, c * 0.95, c * 0.86], g: 13, spin: rand(-6, 6) }); continue; }
      const p = this.spot(z, a - 5 * (s / z.w * 2) ** 2 - rand(0, 3), s), big = Math.random() < 0.6; puff(p.add(V(0, big ? rand(0.6, 3.4) : 0.4, 0)), V(z.dx * rand(12, 24), rand(0, big ? 4 : 7), z.dz * rand(12, 24)), big ? rand(1.4, 3.4) : rand(0.6, 1.2), big ? 3.4 : 0.8, big ? rand(8, 13) : 1.7, big ? 0.78 : 0.95);
    }
  }
}
