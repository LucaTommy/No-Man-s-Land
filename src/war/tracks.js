// How a track runs round its wheels. Used by the tanks of the war and by tools/pack_stage.mjs, for the tanks that only stand somewhere.

const lerp = (a, b, k) => a + (b - a) * k;
/** [z, y, r] of what the track runs round, how far apart its links are, how far from the middle it lies. */
export const LOOPS = {
  tiger: { loop: [[-2.62, 0.76, 0.46], [-1.98, 0.46, 0.43], [1.94, 0.46, 0.43], [2.56, 0.7, 0.35], [0, 0.5, 0.42]], pitch: 0.13, x: 1.42 },
  sherman: { loop: [[-2.3, 0.82, 0.37], [-1.86, 0.32, 0.29], [1.82, 0.32, 0.29], [2.42, 0.64, 0.33], [-1.5, 0.95, 0.17], [-0.02, 0.95, 0.17], [1.46, 0.95, 0.17]], pitch: 0.14, x: 1.13 },
};
/** The line the track follows: the tightest band round its wheels, cut into equal steps. */
export function band({ loop, pitch }) {
  const P = []; for (const [z, y, r] of loop) for (let i = 0; i < 24; i++) P.push([z + Math.cos((i / 24) * 6.2832) * r, y + Math.sin((i / 24) * 6.2832) * r]); P.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const turn = (o, p, q) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]), half = (L) => { const h = []; for (const p of L) { while (h.length > 1 && turn(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); } h.pop(); return h; }, H = [...half(P), ...half([...P].reverse())];
  const len = H.map((p, i) => Math.hypot(H[(i + 1) % H.length][0] - p[0], H[(i + 1) % H.length][1] - p[1])), all = len.reduce((s, l) => s + l, 0), n = Math.round(all / pitch), at = (s) => { s = ((s % all) + all) % all; let i = 0; while (s > len[i]) s -= len[i++]; const p = H[i], q = H[(i + 1) % H.length], k = s / len[i]; return [lerp(p[0], q[0], k), lerp(p[1], q[1], k)]; };
  const fine = 8, T = []; for (let i = 0; i < n * fine; i++) { const s = (i / (n * fine)) * all, p = at(s), u = at(s - pitch * 0.45), v = at(s + pitch * 0.45), g = Math.atan2(-(v[1] - u[1]), v[0] - u[0]); T.push([p[0], p[1], Math.cos(g), Math.sin(g)]); } return { n, fine, all, T };
}
