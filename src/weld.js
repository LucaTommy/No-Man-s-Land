import * as THREE from 'three';

/** A simpler shape for things far away: every corner moves to the middle of the corners near it (`cell` metres), and triangles that close up that way are left out. Takes a welded shape. */
export function coarse(geo, cell) {
  const P = geo.attributes.position, C = geo.attributes.color, I = geo.index, n = P.count, at = new Uint32Array(n), keys = new Map(), sum = [];
  for (let i = 0; i < n; i++) {
    // The colour is part of the key: leaves never melt into the trunk.
    const k = `${Math.round(P.getX(i) / cell)},${Math.round(P.getY(i) / cell)},${Math.round(P.getZ(i) / cell)},${C.getX(i).toFixed(2)},${C.getY(i).toFixed(2)},${C.getZ(i).toFixed(2)}`; let j = keys.get(k); if (j === undefined) { keys.set(k, (j = sum.length)); sum.push([0, 0, 0, 0, i]); }
    const s = sum[j]; s[0] += P.getX(i); s[1] += P.getY(i); s[2] += P.getZ(i); s[3]++; at[i] = j;
  }
  const pos = new Float32Array(sum.length * 3), col = new Uint8Array(sum.length * 3), idx = [], seen = new Set(); sum.forEach((s, j) => { pos.set([s[0] / s[3], s[1] / s[3], s[2] / s[3]], j * 3); col.set([C.getX(s[4]) * 255, C.getY(s[4]) * 255, C.getZ(s[4]) * 255], j * 3); });
  for (let t = 0; t < I.count; t += 3) { const a = at[I.getX(t)], b = at[I.getX(t + 1)], c = at[I.getX(t + 2)]; if (a === b || b === c || a === c) continue; const m = Math.min(a, b, c), k = m === a ? `${a},${b},${c}` : m === b ? `${b},${c},${a}` : `${c},${a},${b}`; if (seen.has(k)) continue; seen.add(k); idx.push(a, b, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3, true)); g.setIndex(idx); g.computeBoundingSphere(); return g;
}

/** Corners that are exactly the same are stored once and shared. Looks identical, but the graphics card works out far fewer of them. */
export function weld(geo) {
  if (geo.index) return geo; const names = Object.keys(geo.attributes), A = names.map((k) => geo.attributes[k]), n = geo.attributes.position.count;
  const bits = A.map((a) => { const s = a.array.BYTES_PER_ELEMENT, w = a.itemSize; return { w, v: s === 4 ? new Uint32Array(a.array.buffer, a.array.byteOffset, n * w) : a.array }; });
  let size = 16; while (size < n * 2) size *= 2; const table = new Int32Array(size).fill(-1), index = new Uint32Array(n), first = new Uint32Array(n); let m = 0;
  for (let i = 0; i < n; i++) {
    let h = 2166136261; for (const { w, v } of bits) for (let j = 0; j < w; j++) { h = Math.imul(h ^ v[i * w + j], 16777619); h ^= h >>> 15; } h &= size - 1;
    for (;;) { const k = table[h]; if (k < 0) { table[h] = m; first[m] = i; index[i] = m++; break; } const o = first[k]; let same = true; for (const { w, v } of bits) { for (let j = 0; j < w; j++) if (v[o * w + j] !== v[i * w + j]) { same = false; break; } if (!same) break; } if (same) { index[i] = k; break; } h = (h + 1) & (size - 1); }
  }
  const out = new THREE.BufferGeometry(); names.forEach((k, q) => { const a = A[q], w = a.itemSize, arr = new a.array.constructor(m * w); for (let i = 0; i < m; i++) for (let j = 0; j < w; j++) arr[i * w + j] = a.array[first[i] * w + j]; out.setAttribute(k, new THREE.BufferAttribute(arr, w, a.normalized)); });
  out.setIndex(new THREE.BufferAttribute(m < 65536 ? new Uint16Array(index) : index, 1)); return out;
}
