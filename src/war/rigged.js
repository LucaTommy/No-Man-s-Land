import * as THREE from 'three';
import { KINDS } from './motor.js';
import { MAP } from './maps/index.js';
import './train.js';
import './plane.js';                                   // (the aircraft must be in KINDS before RIGS is worked out)

// Vehicles that live in a file of their own (public/models/rigged/<file>.glb). Only the ones this map's armies use are loaded, and their
// parts get the names the garage and the hangar look for: tracks and whatever does not move join one piece with the hull or `_Bogies`.

/** The kinds on this map that need such a file. */
export const RIGS = [...new Set([...(MAP.fleet || []), ...(MAP.squadron || [])].flat())].map((k) => KINDS[k]).filter((K) => K?.file);

/** All meshes of `nodes` as one group called `name`, standing where the vehicle stands. */
function join(name, nodes) {
  const g = new THREE.Group(); g.name = name; for (const n of nodes) { n.updateWorldMatrix(true, true); n.traverse((o) => { if (!o.isMesh) return; const m = new THREE.Mesh(o.geometry, o.material); m.applyMatrix4(o.matrixWorld); g.add(m); }); } return g;
}

/** Loads them: one scene with the parts of all of them, or null when this map has none. */
export async function loadRigs(loader) {
  if (!RIGS.length) return null; const scene = new THREE.Group(), kinds = [...new Map(RIGS.map((K) => [K.file, K])).values()], files = await Promise.all(kinds.map((K) => loader.loadAsync(`models/rigged/${K.file}.glb`)));
  files.forEach((f, i) => {
    const K = kinds[i], n = K.model, at = (k) => f.scene.getObjectByName(`${n}_${k}`), has = (...a) => a.map(at).filter(Boolean), add = (o) => o && scene.add(o); if (K.rails) { for (const o of [...f.scene.children]) add(o); return; }
    add(join(`${n}_Hull`, K.air ? has('Hull', 'Stores', 'Gun', ...((K.jet && K.legs) || K.orbit ? [] : ['Gear'])) : has('Hull')));
    if (K.air) { const P = at('Prop0'); if (P) { const o = P.clone(); o.name = `${n}_Prop`; o.position.set(0, 0, 0); add(o); } for (const o of has('Rotor', 'Rotor2', 'TailRotor', 'Decals')) add(o); if (K.jet && K.legs) add(join(`${n}_Legs`, has('Gear'))); return; }
    for (const o of has('Turret', 'Gun')) add(o); const T = has('TrackL', 'TrackR'); if (T.length) add(join(`${n}_Bogies`, T));
    // Wheels: all of them share the shape of the first, so they are drawn in one go.
    const W = [...f.scene.children].filter((o) => o.name.startsWith(`${n}_W`)), one = W.find((o) => o.position.x > 0); for (const o of W) { const c = one.clone(); c.name = o.name; c.position.copy(o.position); if (o.position.x < 0) c.rotation.y = Math.PI; add(c); }
  }); return { scene };
}
