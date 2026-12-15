import * as THREE from 'three';
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const clamp01 = (x) => clamp(x, 0, 1);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const wrap = (a) => { a = (a + Math.PI) % (Math.PI * 2); return (a < 0 ? a + Math.PI * 2 : a) - Math.PI; };
export const dampAngle = (a, b, k, dt) => a + wrap(b - a) * (1 - Math.exp(-k * dt));
export const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
export const pick = (a) => a[(Math.random() * a.length) | 0];

/** Damped spring toward zero (or `target`), integrated in small steps so it is stable at any frame rate. */
export class Spring {
  constructor(stiffness, damping) { this.k = stiffness; this.c = damping; this.x = 0; this.v = 0; this.target = 0; }
  update(dt) {
    const n = Math.max(1, Math.ceil(dt / 0.004)), h = dt / n;
    for (let i = 0; i < n; i++) { this.v += (-(this.x - this.target) * this.k - this.v * this.c) * h; this.x += this.v * h; }
    return this.x;
  }
}

/** Smoothstepped keyframes: [[time, number | number[]], ...]. */
export function kf(keys, t) {
  if (!keys || !keys.length) return 0;
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    if (t < keys[i][0]) {
      const [t0, a] = keys[i - 1], [t1, b] = keys[i], s = smooth((t - t0) / (t1 - t0));
      return Array.isArray(a) ? a.map((x, j) => lerp(x, b[j], s)) : lerp(a, b, s);
    }
  }
  return keys[keys.length - 1][1];
}

const _x = V(), _y = V(), _z = V(), _m = new THREE.Matrix4();
/** Orientation whose X axis is `dir` and whose Y axis is as close to `pole` as possible. */
export function frameQuat(dir, pole, out = new THREE.Quaternion()) {
  _x.copy(dir).normalize();
  _y.copy(pole).addScaledVector(_x, -pole.dot(_x));
  if (_y.lengthSq() < 1e-8) _y.set(0, 1, 0).addScaledVector(_x, -_x.y);
  _y.normalize(); _z.crossVectors(_x, _y);
  return out.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
}
