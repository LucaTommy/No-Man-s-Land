import { U } from '../look.js';
import { MAP } from './maps/index.js';

// The swell: three long waves running across the sea, the same here and in the water's shader, so a boat rides the very wave you
// see. Deep water waves: the longer they are, the faster they run. Close to the shore they die down (`calm`, 0 on the beach, 1 out at sea).

const G = 9.81, TAU = Math.PI * 2;
/** [direction x, direction z, length in metres, height in metres] */
const RAW = [[0.8, 0.6, 52, 0.42], [-0.35, 0.94, 27, 0.2], [0.97, -0.26, 13, 0.07]];
export const SWELL = RAW.map(([x, z, L, A]) => { const l = Math.hypot(x, z), k = TAU / L; return { x: x / l, z: z / l, k, w: Math.sqrt(G * k), A: MAP.lake ? A * 0.22 : A }; });      // hardly any on a lake

/** Seconds on the same clock as the shader. */
export const clock = () => U.time.value;
/** How strong the swell is over ground this high: flat in the shallows, full a few metres down. */
export const calm = (ground, water) => Math.min(1, Math.max(0, (water - ground - 0.5) / 2.6));
/** Height of the swell above still water. */
export function swell(x, z, t = clock()) { let h = 0; for (const W of SWELL) h += W.A * Math.sin(W.k * (W.x * x + W.z * z) - W.w * t); return h; }
/** Rise of the swell per metre, along x and z. */
export function slope(x, z, t = clock(), out = { x: 0, z: 0 }) { out.x = out.z = 0; for (const W of SWELL) { const c = W.A * W.k * Math.cos(W.k * (W.x * x + W.z * z) - W.w * t); out.x += c * W.x; out.z += c * W.z; } return out; }

/** The same, for a shader: `float swell(vec2 p, float t)` and `vec2 slope(vec2 p, float t)`. */
export const SWELL_GLSL = `
float swell(vec2 p, float t){ float h=0.;${SWELL.map((W) => ` h+=${W.A.toFixed(4)}*sin(${W.k.toFixed(5)}*dot(vec2(${W.x.toFixed(5)},${W.z.toFixed(5)}),p)-${W.w.toFixed(5)}*t);`).join('')} return h; }
vec2 slope(vec2 p, float t){ vec2 s=vec2(0.);${SWELL.map((W) => ` s+=${(W.A * W.k).toFixed(5)}*cos(${W.k.toFixed(5)}*dot(vec2(${W.x.toFixed(5)},${W.z.toFixed(5)}),p)-${W.w.toFixed(5)}*t)*vec2(${W.x.toFixed(5)},${W.z.toFixed(5)});`).join('')} return s; }
`;
