import { rand } from '../math.js';

// What can break on a vehicle before the whole of it is lost. Where a hit lands decides what it hurts: tracks from the side, the engine from
// behind, the turret from the front. A hard hit or two in the same place breaks it. Repairs bring it back: hold R, tools from outside, or home.

const TRACK = { id: 'track', name: 'Track', gone: 'Track broken', then: 'Slow, and it pulls to one side' }, WHEEL = { id: 'wheel', name: 'Front wheel', gone: 'Wheel broken', then: 'Slow, and it pulls to one side' };
const ENGINE = { id: 'engine', name: 'Engine', gone: 'Engine hit', then: 'Only half the speed' }, TURRET = { id: 'turret', name: 'Turret', gone: 'Turret damaged', then: 'It turns and loads slowly' };
const WING = { id: 'wing', name: 'Wing', gone: 'Wing hit', then: 'It pulls to one side and turns slowly' }, ROTOR = { id: 'rotor', name: 'Rotor', gone: 'Rotor hit', then: 'It shakes and turns slowly' };
const TOUGH = 3, GLASS = 1.8;                       // how much of a part goes with a share of the whole vehicle: a tank's, an aircraft's

export class Parts {
  constructor(v) {
    const K = v.K; this.v = v; this.lame = 1;          // lame: the side the broken track, wheel or wing is on. 1 is the right
    this.list = (K.boat || K.rails || K.still || K.orbit || K.chute ? [] : K.air ? [K.heli ? ROTOR : WING, ENGINE] : K.tank ? [TRACK, ENGINE, TURRET] : [WHEEL, ENGINE]).map((D) => ({ D, left: 1, out: false }));
    this.go = this.list[0] || null; this.engine = this.list[1] || null; this.turret = this.list[2] || null;
  }
  reset() { for (const p of this.list) { p.left = 1; p.out = false; } }
  get worn() { return this.list.some((p) => p.out); }
  /** Which one a hit from this side finds. face: 0 front, 1 side, 2 back, or nothing when it came from all around. */
  pick(face) {
    const [a, b, c] = this.list, r = Math.random(); if (this.v.K.air) return r < 0.5 ? a : b;
    if (face === 2) return r < 0.8 ? b : a; if (face === 0 && c) return r < 0.6 ? c : a; if (face === 1) return r < 0.72 ? a : b; return r < 0.6 ? a : c && r > 0.85 ? c : b;
  }
  /** `n` damage from that side. Says which part broke, or null. */
  hit(n, face, by) {
    const v = this.v, share = n / v.K.hp; if (!this.list.length || share <= 0 || (v.K.tank && share < 0.03)) return null; const p = this.pick(face); if (p.out) return null;
    p.left -= share * (v.K.air ? GLASS : TOUGH) * rand(0.8, 1.2); if (p.left > 0) return null; p.left = 0; p.out = true;
    if (p === this.go) { const q = by?.pos, s = q ? (q.x - v.pos.x) * Math.cos(v.yaw) - (q.z - v.pos.z) * Math.sin(v.yaw) : 0; this.lame = Math.abs(s) > 0.5 ? Math.sign(s) : Math.random() < 0.5 ? -1 : 1; } return p;
  }
  /** `n` of repair: the broken ones first, about three seconds each. Says which one works again. */
  mend(n) {
    const k = n / (this.v.K.hp * 0.18); let back = null; const p = this.list.find((q) => q.out); if (p) { if ((p.left += k) >= 1) { p.left = 1; p.out = false; back = p; } } else for (const q of this.list) q.left = Math.min(1, q.left + k * 0.5); return back;
  }
  /** For another computer: one bit for each broken part, and the side. */
  get bits() { return this.list.reduce((s, p, i) => s | (p.out ? 1 << i : 0), 0) | (this.lame > 0 ? 8 : 0); }
  set bits(b) { this.lame = b & 8 ? 1 : -1; this.list.forEach((p, i) => { const out = !!(b & (1 << i)); if (out !== p.out) { p.out = out; p.left = out ? 0 : 1; } }); }
}
