// What everybody on the ground can hear or see coming: whistling bombs and shells, red smoke, places where one shell after another
// comes down. Bots run from it, the same way a person would. It says nothing about where enemies are.

const flat = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);

export class Perils {
  constructor(match, world, fires = () => []) { Object.assign(this, { match, world, fires, hits: [], soon: [], beat: 0 }); }
  clear() { this.hits = []; this.soon = []; }
  /** Something big went off. Once is bad luck; twice in the same place means more is coming. */
  blast(p, o) { if (!(o.r >= 5)) return; const now = this.match.now, h = this.hits.find((q) => flat(q, p) < 15); if (h) { h.n++; h.x += (p.x - h.x) * 0.4; h.z += (p.z - h.z) * 0.4; h.until = now + 3.5; } else this.hits.push({ x: p.x, z: p.z, r: o.r + 7, n: 1, until: now + 3.5 }); }
  update(dt) {
    if ((this.beat -= dt) > 0) return; this.beat = 0.25; const now = this.match.now, W = this.world; this.hits = this.hits.filter((h) => h.until > now); this.soon = this.hits.filter((h) => h.n > 1);
    for (const F of this.fires()) this.soon.push({ x: F.p.x, z: F.p.z, r: 22 });
    for (const o of W.bombs) { const q = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } }; W.lands(o, q); if (q.y < 1.7) this.soon.push({ x: q.x, z: q.z, r: o.D.r + 3 }); }
    for (const o of this.match.fleet?.missiles?.list || []) if (o.kind === 'shell' && !o.dead && o.T - o.t < 1.9) this.soon.push({ x: o.to.x, z: o.to.z, r: 14 });
  }
  /** The danger this place lies in, or null. */
  near(p, pad = 0) { let best = null, bs = 1; for (const q of this.soon) { const k = flat(p, q) / (q.r + pad); if (k < bs) { bs = k; best = q; } } return best; }
}
