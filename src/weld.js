import * as THREE from 'three';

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
