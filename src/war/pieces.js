import * as THREE from 'three';
import { unpack } from '../stage/kit.js';

// Machines, planks, drums and charges in one small file (tools/export_works.py): shape and flat colour, no pictures.
let KIT = null; const GEO = {}; let MAT = null;
export const pieces = async () => { KIT ||= await unpack('models/stage/works.bin'); };
/** The shape of one piece, shared by everybody who uses it. */
export function shape(name) {
  if (GEO[name]) return GEO[name]; const p = KIT[name], g = (GEO[name] = new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(p.P, 3)); g.setAttribute('color', new THREE.BufferAttribute(p.C, 3)); g.setIndex(new THREE.BufferAttribute(p.I, 1)); g.computeVertexNormals(); return g;
}
export const coat = () => (MAT ||= new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.78, metalness: 0.08 }));
/** One piece, standing in `g`. s: size, a number or three. */
export function place(g, name, x = 0, y = 0, z = 0, s = 1, yaw = 0) { const o = new THREE.Mesh(shape(name), coat()); o.position.set(x, y, z); o.rotation.y = yaw; Array.isArray(s) ? o.scale.set(...s) : o.scale.setScalar(s); o.castShadow = o.receiveShadow = true; g.add(o); return o; }
