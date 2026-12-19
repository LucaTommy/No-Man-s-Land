import { HX, HZ, WATER } from './land.js';

// Where a ship can go: the sea cut into squares of eight metres, each with the least water in it. From it a captain plans a course round
// capes, islets, piers and the oil rig before setting off, instead of feeling his way along the shore.

const S = 8, W = Math.ceil((HX * 2) / S), H = Math.ceil((HZ * 2) / S), N = W * H, G = new Float32Array(N), F = new Float32Array(N), FROM = new Int32Array(N), SEEN = new Int32Array(N); let turn = 0;
const DX = [1, -1, 0, 0, 1, 1, -1, -1], DZ = [0, 0, 1, -1, 1, -1, 1, -1];
const at = (x, z) => { const i = Math.floor((x + HX) / S), j = Math.floor((z + HZ) / S); return i < 0 || j < 0 || i >= W || j >= H ? -1 : j * W + i; }, mid = (k) => ({ x: ((k % W) + 0.5) * S - HX, z: (((k / W) | 0) + 0.5) * S - HZ });

export class Sea {
  constructor(map) {
    this.deep = new Float32Array(N); this.open = new Map(); for (let k = 0; k < N; k++) { const { x, z } = mid(k); let d = 99; for (const a of [-2, 2]) for (const b of [-2, 2]) { d = Math.min(d, WATER - map.land.keel(x + a, z + b)); if (d < 0) break; } this.deep[k] = Math.abs(x) > HX - 24 || Math.abs(z) > HZ - 24 ? -9 : d; }
  }
  /** The squares a hull this deep and this wide can use: 0 no, 1 close to something, 2 free water. */
  for(keel, wide) {
    const key = `${keel.toFixed(1)}|${Math.round(wide)}`; let m = this.open.get(key); if (m) return m; m = new Uint8Array(N); const r = Math.ceil((wide + 2) / S), far = r + 3; const bad = []; for (let k = 0; k < N; k++) if (this.deep[k] < keel) bad.push(k); m.fill(2);
    for (const k of bad) { const i = k % W, j = (k / W) | 0; for (let b = -far; b <= far; b++) for (let a = -far; a <= far; a++) { const x = i + a, z = j + b; if (x < 0 || z < 0 || x >= W || z >= H) continue; const q = z * W + x, d = Math.hypot(a, b); if (d <= r) m[q] = 0; else if (m[q] > 1 && d <= far) m[q] = 1; } } this.open.set(key, m); return m;
  }
  free(m, k) { if (k >= 0 && m[k]) return k; const i0 = k < 0 ? 0 : k % W, j0 = k < 0 ? 0 : (k / W) | 0; for (let r = 1; r < 26; r++) { let best = -1, bd = 1e9; for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue; const x = i0 + a, z = j0 + b; if (x < 0 || z < 0 || x >= W || z >= H) continue; const q = z * W + x, d = a * a + b * b; if (m[q] && d < bd) { bd = d; best = q; } } if (best >= 0) return best; } return -1; }
  /** Nothing in the way between two points. */
  clear(m, a, b) { const l = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(l / (S * 0.6)); for (let i = 0; i <= n; i++) { const k = at(a.x + ((b.x - a.x) * i) / (n || 1), a.z + ((b.z - a.z) * i) / (n || 1)); if (k < 0 || !m[k]) return false; } return true; }
  /** The way from `a` to `b` as a list of points, or null when there is none. */
  route(a, b, keel, wide) {
    const m = this.for(keel, wide), s = this.free(m, at(a.x, a.z)), e = this.free(m, at(b.x, b.z)); if (s < 0 || e < 0) return null; const ei = e % W, ej = (e / W) | 0, h = (k) => { const x = Math.abs((k % W) - ei), z = Math.abs(((k / W) | 0) - ej); return Math.max(x, z) + 0.414 * Math.min(x, z); };
    turn++; const heap = [s], up = (i) => { while (i) { const q = (i - 1) >> 1; if (F[heap[q]] <= F[heap[i]]) break; [heap[q], heap[i]] = [heap[i], heap[q]]; i = q; } }, down = () => { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && F[heap[c + 1]] < F[heap[c]]) c++; if (F[heap[c]] >= F[heap[i]]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } };
    G[s] = 0; F[s] = h(s); FROM[s] = -1; SEEN[s] = turn; let end = -1; for (let n = 0; heap.length && n < 60000; n++) {
      const k = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; down(); } if (k === e) { end = k; break; } const i = k % W, j = (k / W) | 0;
      for (let d = 0; d < 8; d++) { const x = i + DX[d], z = j + DZ[d]; if (x < 0 || z < 0 || x >= W || z >= H) continue; const q = z * W + x; if (!m[q]) continue; const g = G[k] + (d > 3 ? 1.414 : 1) * (m[q] === 1 ? 2.2 : 1); if (SEEN[q] === turn && G[q] <= g) continue; SEEN[q] = turn; G[q] = g; F[q] = g + h(q); FROM[q] = k; heap.push(q); up(heap.length - 1); }
    } if (end < 0) return null; const out = []; for (let k = end; k >= 0; k = FROM[k]) out.push(mid(k)); out.reverse(); return out;
  }
}
/** One chart for everybody, drawn the first time a captain asks. */
export const chart = (map) => (map.sea_ ||= new Sea(map));
