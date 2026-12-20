import * as THREE from 'three';
import { clamp } from './math.js';

/** Whole-body moves (public/models/moves.json). `from`..`to` is the useful part in seconds, `rate` how fast it plays, `speed` metres a second from start to end. */
export const MOVES = {
  roll: { from: 0.4, to: 2.15, rate: 2.1, speed: [6.6, 3.6], travel: true, wait: 1.1 },
  slide: { from: 0.1, to: 1.5, rate: 1.45, speed: [8, 2.6], travel: true, wait: 1.6 },
  rise: { from: 0, to: 1.75, rate: 1.5, speed: [0, 0], wait: 0 },
  drop: { from: 0.25, to: 1.45, rate: 1.9, speed: [1.6, 0], wait: 0 },
  vault: { from: 0.75, to: 2.95, rate: 2.3, speed: [0, 0], travel: true, wait: 0.5 },
  prone: { from: 0, to: 0.3, rate: 1, loop: true, wait: 0 },
  crawl: { from: 0, to: 2.3, rate: 1, loop: true, wait: 0 },
  revive: { from: 0, to: 8.4, rate: 1, loop: true, wait: 0 },
  swim: { from: 0, to: 4.5, rate: 1, loop: true, wait: 0 },
  float: { from: 0, to: 3, rate: 1, loop: true, wait: 0 },
};
let data = null; const q = new THREE.Quaternion(), p = new THREE.Quaternion(), w = new THREE.Quaternion(), v = new THREE.Vector3();
export const loadMoves = () => fetch('models/moves.json').then((r) => r.json()).then((d) => { data = d; }).catch(() => {});
export const haveMoves = () => !!data;

/** Puts the whole body into move `name` at second `t`, standing at `pos` and facing `face`. */
export function perform(char, name, t, pos, face, tilt = null) {
  const M = data.moves[name], f = clamp(t * M.fps, 0, M.q.length - 1.001), i = f | 0, k = f - i, A = M.q[i], B = M.q[i + 1], h = M.hip[i], g = M.hip[i + 1], tall = char.rest.Hips.pos.y, go = MOVES[name].travel;
  char.root.position.copy(pos); char.root.rotation.set(0, face, 0); if (tilt) char.root.quaternion.premultiply(tilt); char.root.updateMatrixWorld(true); char.hips = face; char.root.getWorldQuaternion(w);
  v.set(go ? 0 : h[0] + (g[0] - h[0]) * k, h[1] + (g[1] - h[1]) * k, go ? 0 : h[2] + (g[2] - h[2]) * k).multiplyScalar(tall).applyQuaternion(w).add(pos); const H = char.bones.Hips; H.parent.worldToLocal(v); H.position.copy(v); H.updateMatrixWorld(true);
  data.bones.forEach((n, j) => { const b = char.bones[n], o = j * 4; if (!b) return; q.fromArray(A, o); p.fromArray(B, o); q.slerp(p, k).normalize().premultiply(w).multiply(char.rest[n].quat); char.setWorldQuat(b, q); });
}
/** Remembers how the body stands now, and eases out of that into whatever it does next. */
export function hold(char) { const S = (char.held ||= { p: new THREE.Vector3(), y: 0, q: {} }); S.p.copy(char.bones.Hips.position); for (const n of data.bones) if (char.bones[n]) (S.q[n] ||= new THREE.Quaternion()).copy(char.bones[n].quaternion); }
export function ease(char, k) { const S = char.held; if (!S) return; k = k * k * (3 - 2 * k); char.bones.Hips.position.lerp(S.p, 1 - k); for (const n in S.q) char.bones[n].quaternion.slerp(S.q[n], 1 - k); char.root.updateMatrixWorld(true); }
