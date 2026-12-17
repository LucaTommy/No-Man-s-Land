import { V } from '../math.js';

// How things are written down to travel. A snapshot is numbers only, packed tight: about 2 KB for the whole war.

export class Write {
  constructor(n = 24576) { this.b = new ArrayBuffer(n); this.d = new DataView(this.b); this.o = 0; }
  u8(v) { this.d.setUint8(this.o, v); this.o += 1; } i8(v, k = 1) { this.d.setInt8(this.o, Math.max(-127, Math.min(127, Math.round(v * k)))); this.o += 1; } u16(v) { this.d.setUint16(this.o, Math.max(0, Math.min(65535, Math.round(v)))); this.o += 2; }
  i16(v, k = 1) { this.d.setInt16(this.o, Math.max(-32767, Math.min(32767, Math.round(v * k) || 0))); this.o += 2; } f32(v) { this.d.setFloat32(this.o, v); this.o += 4; } f64(v) { this.d.setFloat64(this.o, v); this.o += 8; }
  done() { const b = this.b.slice(0, this.o); this.o = 0; return b; }
}
export class Read {
  constructor(b) { this.d = new DataView(b); this.o = 0; }
  u8() { return this.d.getUint8(this.o++); } i8(k = 1) { return this.d.getInt8(this.o++) / k; } u16() { this.o += 2; return this.d.getUint16(this.o - 2); } i16(k = 1) { this.o += 2; return this.d.getInt16(this.o - 2) / k; } f32() { this.o += 4; return this.d.getFloat32(this.o - 4); } f64() { this.o += 8; return this.d.getFloat64(this.o - 8); }
}
/** A name somebody typed. */
export const clean = (n) => String(n ?? '').replace(/[^\p{L}\p{N} ._-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16);
const r2 = (v) => Math.round(v * 100) / 100;
export const xyz = (p) => [r2(p.x), r2(p.y), r2(p.z)], dir = (p) => [p.x, p.y, p.z].map((v) => Math.round(v * 1e4) / 1e4), vec = (a) => V(...a);

/** Words of a message: soldiers and vehicles become their numbers, places three figures. `W`: { men, cars }. */
export function pack(a, W, deep = 0) {
  if (a === null || a === undefined || typeof a === 'function') return null; if (typeof a === 'number') return Number.isInteger(a) ? a : Number.isFinite(a) ? Math.round(a * 1000) / 1000 : null; if (typeof a !== 'object') return a; if (a.isVector3) return { $p: [a.x, a.y, a.z].map((v) => Math.round(v * 1e3) / 1e3) };
  let i = W.men.indexOf(a); if (i >= 0) return { $s: i }; i = W.cars.indexOf(a); if (i >= 0) return { $v: i }; if (deep > 2) return null; if (Array.isArray(a)) return a.map((v) => pack(v, W, deep + 1)); const o = {}; for (const k in a) o[k] = pack(a[k], W, deep + 1); return o;
}
export function unpack(a, W) { if (a === null || typeof a !== 'object') return a ?? undefined; if (a.$p) return vec(a.$p); if (a.$s !== undefined) return W.men[a.$s]; if (a.$v !== undefined) return W.cars[a.$v]; if (Array.isArray(a)) return a.map((v) => unpack(v, W)); const o = {}; for (const k in a) o[k] = unpack(a[k], W); return o; }
