import { HIGH, LOW, WATER, setWater } from './land.js';
import { MAP } from './maps/index.js';

// A lake that is let in and out changes where people can walk and tanks can drive. Both answers are worked out once while loading, and
// then only swapped: the ways for low water (0) and for high water (1).

const MID = (LOW + HIGH) / 2;
export class Lake {
  /** `spots`: more places people have to find the way to, besides the flags and the headquarters: { x, z }. They get a `flow` of their own. */
  constructor(R, spots) {
    const M = R.map, F = M.field, W = R.match; this.R = R; this.F = F; this.spots = spots; this.at = 1;
    // Only what stands less than a metre deep can be driven through.
    M.moat = (x, z) => !M.deep(x, z) && WATER - M.land.at(x, z) > 0.95;
    const goals = [...W.flags, ...W.bases], doors = W.flags.filter((f) => f.camp === undefined).flatMap((f) => f.doors); this.walk = [...goals, ...doors, ...spots];
    this.sides = [LOW, HIGH].map((y) => {
      setWater(y); F.cost = F.cost.slice(); F.recost(M.pace, MAP.lake.box); F.broad(M); const flows = this.walk.map((g) => { const o = F.open(g.x, g.z, 12) || g; return F.flow(o.x, o.z); });
      const wide = W.flags.map((g) => Object.fromEntries(['tank', 'jeep'].map((k) => { const o = F.roomy(g.x, g.z, F.wide[k]); return [k, F.flow(o.x, o.z, 65000, F.wide[k])]; }))); return { cost: F.cost, broad: F.wide, flows, wide };
    }); this.use(1); this.set(HIGH);
  }
  use(i) { const S = this.sides[i], F = this.F; this.at = i; F.cost = S.cost; F.wide = S.broad; F.two = null; this.walk.forEach((g, n) => (g.flow = S.flows[n])); this.R.match.flags.forEach((f, n) => (f.wide = S.wide[n])); }
  set(y) { setWater(y); const M = this.R.map; M.level = y; if (M.lake) M.lake.sheet.position.y = y; }
  /** `to`: where the water is going, 1 up or 0 down. When it comes everybody makes for the high ground at once; when it goes they wait until it is shallow. */
  follow(y, to) { if (y !== WATER) this.set(y); const i = to ? 1 : y < MID ? 0 : 1; if (i !== this.at) { this.use(i); return true; } return false; }
}
