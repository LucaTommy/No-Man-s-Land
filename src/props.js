import * as THREE from 'three';
import { V } from './math.js';
import { THROWABLES } from './combat.js';

/** Cartridges, plates and grenades as they are held in a hand. `round` also makes the ones that fly out of a gun. */
export function makeRounds(file, items) {
  // Cartridges: the blend's casings, with the brass made metallic. Ejected ones lose the bullet tip.
  const brass = new THREE.MeshStandardMaterial({ color: '#d9a441', metalness: 1, roughness: 0.28 });
  const round = (name, spent) => { const o = file.scene.getObjectByName(name).clone(); o.position.set(0, 0, 0); o.traverse((m) => { if (!m.isMesh) return; m.castShadow = true; if (/MI_12/.test(m.material.name)) m.material = brass; else if (spent && name === 'ShellBrass') m.visible = false; }); return o; };
  const group = (kids) => { const g = new THREE.Group(); for (const [o, x, y, z, s] of kids) { const h = new THREE.Group(); h.add(o); o.rotation.x = -Math.PI / 2; h.position.set(x, y, z); h.scale.setScalar(s); g.add(h); } return g; };
  const held = (k) => { const g = new THREE.Group(), o = items[THROWABLES[k].model].clone(), b = new THREE.Box3().setFromObject(o), c = b.getCenter(V()); o.position.sub(c); g.add(o); return g; };
  const makeProps = () => ({
    shotgun: group([[round('ShellShotgun'), 0, 0, 0.03, 1]]), brass: group([[round('ShellBrass'), 0, 0, 0.02, 0.9]]), pair: group([[round('ShellShotgun'), -0.014, 0, 0.03, 1], [round('ShellShotgun'), 0.014, 0, 0.03, 1]]),
    speed: group([...Array(6)].map((_, i) => [round('ShellBrass'), Math.cos(i * 1.047) * 0.013, Math.sin(i * 1.047) * 0.013, 0, 0.75])), plate: group([[items.Plate.clone(), 0.02, 0.05, 0, 0.9]]), charge: items.Charge.clone(), ...Object.fromEntries(Object.keys(THROWABLES).map((k) => [k, held(k)])),
  });
  return { round, makeProps };
}
