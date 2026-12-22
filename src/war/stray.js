import { pick } from '../math.js';
import { HX, HZ } from './land.js';
import { MAP } from './maps/index.js';
import { MODERN } from './era.js';
import { BASES } from './map.js';
import { KINDS, Motor } from './motor.js';

// Vehicles that belong to nobody. They stand at the side of a road, a short walk from a place, and whoever gets in first drives.
// Left behind or wrecked, one comes back after a while, somewhere else.

const KINDS_ = MODERN ? ['ranger_0', 'ranger_1', 'ranger_0', 'ranger_1'] : ['kubel', 'willys', 'willys', 'kubel'], LEFT = 60, ALONE = 14, WALK = 32, FAR = 150;      // LEFT: seconds before an abandoned one is gone. ALONE: seconds before bots may take one
const flat = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);

/** Good places to stand: next to a road, flat and free, not at a headquarters and not in the middle of a fight. Best first. */
export function spots(fleet) {
  const map = fleet.map, F = map.field, L = [], G = fleet.match.flags, road = (x, z) => map.road(x, z), R = MAP.rails; for (let x = 20 - HX; x < HX - 20; x += 4) for (let z = 20 - HZ; z < HZ - 20; z += 4) {
    const r = road(x, z); if (r < 1.5 || r > 3.6 || (R && Math.abs(z - R.z) < 9) || map.strip(x, z, 6) || BASES.some((b) => Math.hypot(x - b.x, z - b.z) < 110)) continue; const d = Math.min(...G.map((g) => Math.hypot(g.x - x, g.z - z))); if (d < 38 || d > 150) continue;
    if (map.wetness(x, z) < 5 || !F.walkable(x, z) || !fleet.clearing(x, z, 3.1)) continue; const o = F.roomy(x, z, F.wide.jeep); if (Math.hypot(o.x - x, o.z - z) > 3 || fleet.list.some((v) => v.pad && flat(v.pad, { x, z }) < 14)) continue;
    const gx = road(x + 2, z) - road(x - 2, z), gz = road(x, z + 2) - road(x, z - 2); if (Math.hypot(gx, gz) < 0.5) continue; L.push({ x, z, yaw: Math.atan2(-gz, gx), s: Math.abs(d - 65) * 0.02 + Math.abs(r - 2.2) * 0.3 });      // along the road, not across it
  }
  L.sort((a, b) => a.s - b.s); const out = []; for (const p of L) if (out.length < 14 && !out.some((q) => flat(p, q) < 80) && out.filter((q) => q.x < 0 === p.x < 0).length < 7) out.push(p); return out;
}

export class Stray extends Motor {
  constructor(fleet, K, i) { super(fleet, { ...K, back_in: 80 }, i); this.home = -1; this.stray = true; }
  get parked() { return false; }
  /** Bots who are on their way to it. */
  get coming() { return this.M.all.some((s) => s.alive && !s.ride && s.call?.v === this && s.call.t > this.M.now); }
  arrive() {
    const F = this.fleet, M = this.M; if (F.ghost) { this.pad = F.spots[0]; super.arrive(); return; }      // in a friend's window the host says where
    const free = F.spots.filter((p) => !F.list.some((o) => o !== this && o.state !== 'gone' && !o.K.air && (flat(o.pos, p) < 9 || (o.stray && o.pad && flat(o.pad, p) < 60))) && !M.humans.some((s) => s.alive && flat(s.pos, p) < 90)), half = free.filter((p) => p.x < 0 === !(this.i % 2)); if (!free.length) { this.state = 'gone'; this.t = 6; return; }
    this.pad = pick(half.length ? half : free); super.arrive();
  }
  go() { super.go(); this.pad = null; }
  /** Twice a second while it is empty. */
  watch() {
    const M = this.M; this.idle += 0.5; if (M.over || this.coming || M.humans.some((s) => s.alive && flat(s.pos, this.pos) < 45)) return; const moved = !this.pad || flat(this.pos, this.pad) > 9;
    if ((moved && this.idle > LEFT) || this.health < 0.4) { this.go(); this.t = 12; return; } if (this.idle < ALONE || Math.random() > 0.3) return;
    const F = this.map.field, free = (s) => s.alive && !s.human && !s.ride && !s.steve && !s.foe && !s.helper && !s.squad.leader && M.now - (s.got ?? -99) > 30 && this.reach(s.pos) < WALK && s.squad.goal?.flow, first = M.all.find((s) => { if (!free(s)) return false; const d = F.far(s.squad.goal.flow, s.pos.x, s.pos.z); return d > FAR && d < 5000; }); if (!first) return;
    const men = [first, ...first.squad.men.filter((s) => s !== first && free(s))].slice(0, this.crew.length); for (const s of men) if (s.f) s.call = { v: this, t: M.now + 14 }; else this.board(s);
  }
}

export function strays(fleet) { fleet.spots = spots(fleet); return fleet.spots.length < 4 ? [] : KINDS_.filter((k) => KINDS[k]).map((k, i) => new Stray(fleet, KINDS[k], i)); }
