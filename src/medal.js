import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// Medals of metal, enamel and ribbon, built from a few numbers. The box in the letter shows them as they are; the small pictures of them
// everywhere else (public/medals.webp) were taken of the same models with tools/medals.html.

const T = Math.PI * 2, METAL = [['#8f5a34', 0.36], ['#c9ced2', 0.24], ['#e6b24a', 0.22]];
// id: [form, enamel, ribbon stripes [colour, width], sign]
const LOOK = {
  spear: ['star5', '#7d2018', [['#7d2018', 3], ['#e6dcc2', 1], ['#7d2018', 3]], 'arrow'], rock: ['shield', '#2c4a63', [['#2c4a63', 2], ['#b9a06a', 1], ['#2c4a63', 2]], 'tower'],
  row: ['burst', '#1d1b1a', [['#1d1b1a', 3], ['#a8321f', 1], ['#1d1b1a', 3]], 'flame'], long: ['round', '#3d4a2c', [['#3d4a2c', 2], ['#1d1b1a', 1], ['#3d4a2c', 2]], 'sight'],
  tank: ['cross', '#4a4433', [['#4a4433', 2], ['#c9892f', 1], ['#4a4433', 1], ['#c9892f', 1], ['#4a4433', 2]], 'tank'], air: ['star8', '#2f6186', [['#2f6186', 2], ['#e6e2d6', 2], ['#2f6186', 2]], 'plane'],
  ship: ['round', '#17324d', [['#17324d', 3], ['#e6e2d6', 1], ['#17324d', 1], ['#e6e2d6', 1], ['#17324d', 3]], 'anchor'], sap: ['hex', '#9a5a1c', [['#c9892f', 2], ['#1d1b1a', 1], ['#c9892f', 2]], 'bomb'],
  angel: ['cross', '#e9e3d3', [['#e9e3d3', 3], ['#a8321f', 2], ['#e9e3d3', 3]], 'aid'], oil: ['hex', '#38424a', [['#38424a', 2], ['#8b979f', 1], ['#38424a', 2]], 'wrench'],
  ferry: ['round', '#5d4a2c', [['#97794c', 2], ['#5d4a2c', 2], ['#97794c', 2]], 'wheel'], odds: ['burst', '#5c1f3a', [['#5c1f3a', 2], ['#d9b45a', 1], ['#5c1f3a', 2]], 'flag'],
  'old-town': ['cross', '#7d2018', [['#58663a', 2], ['#7d2018', 2], ['#58663a', 2]], 'church'], 'cape-anvil': ['star8', '#4a5a66', [['#e6e2d6', 2], ['#4a5a66', 2], ['#e6e2d6', 2]], 'anvil'],
  fjord: ['cross', '#28465c', [['#28465c', 2], ['#e6e2d6', 1], ['#8e2a20', 1], ['#e6e2d6', 1], ['#28465c', 2]], 'peaks'], 'port-meridian': ['star5', '#1f5f70', [['#1f5f70', 2], ['#d9b45a', 1], ['#1f5f70', 2]], 'towers'],
  'amber-coast': ['cross', '#b9741f', [['#b9741f', 2], ['#2b2723', 1], ['#b9741f', 2]], 'derrick'], dustline: ['star8', '#a5542c', [['#d8b98a', 2], ['#a5542c', 2], ['#d8b98a', 2]], 'arch'],
};
const poly = (P) => new THREE.Shape(P.map(([x, y]) => new THREE.Vector2(x, y))), ring = (n, f) => poly(Array.from({ length: n }, (_, i) => { const a = (i / n) * T + Math.PI / 2, r = f(i); return [Math.cos(a) * r, Math.sin(a) * r]; }));
const circle = (x, y, r) => { const s = new THREE.Shape(); s.absarc(x, y, r, 0, T); return s; }, hoop = (x, y, r, q) => { const s = circle(x, y, r), h = new THREE.Path(); h.absarc(x, y, q, 0, T, true); s.holes.push(h); return s; }, bar = (x, y, w, h, a = 0) => { const c = Math.cos(a), s = Math.sin(a); return poly([[-w, -h], [w, -h], [w, h], [-w, h]].map(([p, q]) => [x + (p * c - q * s) / 2, y + (p * s + q * c) / 2])); };
const FORM = {
  round: (r) => circle(0, 0, r * 0.94), hex: (r) => ring(6, () => r), star5: (r) => ring(10, (i) => (i % 2 ? r * 0.56 : r * 1.12)), star8: (r) => ring(16, (i) => (i % 2 ? r * 0.7 : r * 1.06)), burst: (r) => ring(48, (i) => (i % 2 ? r * 0.84 : r * (i % 4 ? 0.98 : 1.06))),
  shield: (r) => poly([[-0.86, 0.9], [0, 1.02], [0.86, 0.9], [0.84, 0], [0.55, -0.62], [0, -1.08], [-0.55, -0.62], [-0.84, 0]].map(([x, y]) => [x * r, y * r])),
  cross: (r) => poly([0, 1, 2, 3].flatMap((k) => [[-0.24, 0.24], [-0.5, 1.04], [0, 0.93], [0.5, 1.04]].map(([x, y]) => { const a = (-k * Math.PI) / 2; return [(x * Math.cos(a) - y * Math.sin(a)) * r, (x * Math.sin(a) + y * Math.cos(a)) * r]; }))),
};
// Signs, drawn between -1 and 1.
const SIGN = {
  arrow: [poly([[0, 1], [0.72, 0.1], [0.28, 0.1], [0.28, -0.9], [-0.28, -0.9], [-0.28, 0.1], [-0.72, 0.1]])], tower: [poly([[-0.62, -0.9], [0.62, -0.9], [0.5, 0.35], [0.72, 0.35], [0.72, 0.9], [0.4, 0.9], [0.4, 0.62], [0.16, 0.62], [0.16, 0.9], [-0.16, 0.9], [-0.16, 0.62], [-0.4, 0.62], [-0.4, 0.9], [-0.72, 0.9], [-0.72, 0.35], [-0.5, 0.35]])],
  flame: [poly([[0, 1], [0.3, 0.45], [0.42, 0.62], [0.68, 0], [0.55, -0.55], [0.2, -0.9], [-0.2, -0.9], [-0.58, -0.55], [-0.66, -0.05], [-0.4, 0.3], [-0.3, 0.08], [-0.12, 0.5]])], sight: [hoop(0, 0, 0.72, 0.54), bar(0, 0.72, 0.13, 0.62), bar(0, -0.72, 0.13, 0.62), bar(0.72, 0, 0.62, 0.13), bar(-0.72, 0, 0.62, 0.13), circle(0, 0, 0.12)],
  tank: [poly([[-0.95, -0.28], [-0.72, -0.6], [0.72, -0.6], [0.95, -0.28], [0.8, 0.02], [-0.8, 0.02]]), poly([[-0.48, 0.08], [0.32, 0.08], [0.24, 0.46], [-0.36, 0.46]]), bar(0.62, 0.3, 0.76, 0.12, 0.1)], plane: [poly([[0, 1], [0.15, 0.62], [0.16, 0.24], [0.98, -0.1], [0.98, -0.32], [0.16, -0.18], [0.11, -0.62], [0.4, -0.82], [0.4, -0.96], [0, -0.88], [-0.4, -0.96], [-0.4, -0.82], [-0.11, -0.62], [-0.16, -0.18], [-0.98, -0.32], [-0.98, -0.1], [-0.16, 0.24], [-0.15, 0.62]])],
  anchor: [hoop(0, 0.76, 0.22, 0.1), bar(0, -0.1, 0.17, 1.4), bar(0, 0.36, 0.84, 0.15), poly([[-0.86, -0.22], [-0.6, -0.3], [-0.42, -0.62], [0, -0.8], [0.42, -0.62], [0.6, -0.3], [0.86, -0.22], [0.66, -0.7], [0.3, -0.96], [0, -1.04], [-0.3, -0.96], [-0.66, -0.7]])], bomb: [circle(-0.1, -0.22, 0.62), bar(0.4, 0.4, 0.3, 0.26, -0.75), bar(0.62, 0.72, 0.1, 0.42, -0.6), ring(8, (i) => (i % 2 ? 0.1 : 0.24)).clone()],
  aid: [bar(0, 0, 0.46, 1.5), bar(-0.5, 0, 0.5, 0.46), bar(0.5, 0, 0.5, 0.46)], wrench: [bar(0, -0.1, 0.26, 1.2, -0.7), poly([[0.3, 0.42], [0.66, 0.24], [0.98, 0.44], [0.7, 0.58], [0.72, 0.76], [0.94, 0.88], [0.62, 1], [0.3, 0.76]]), hoop(-0.5, -0.68, 0.3, 0.13)],
  wheel: [hoop(0, 0, 0.9, 0.66), circle(0, 0, 0.2), ...[0, 1, 2, 3, 4, 5].map((i) => bar(Math.cos((i / 6) * T) * 0.42, Math.sin((i / 6) * T) * 0.42, 0.54, 0.13, (i / 6) * T))], flag: [bar(-0.5, 0, 0.14, 1.9), poly([[-0.4, 0.92], [0.1, 0.78], [0.42, 0.92], [0.85, 0.74], [0.85, 0.02], [0.42, 0.2], [0.1, 0.06], [-0.4, 0.2]])],
  church: [poly([[-0.24, -0.9], [0.24, -0.9], [0.24, 0.24], [0, 1], [-0.24, 0.24]]), poly([[0.3, -0.9], [0.88, -0.9], [0.88, -0.3], [0.6, 0], [0.3, -0.3]]), poly([[-0.3, -0.9], [-0.88, -0.9], [-0.88, -0.3], [-0.6, 0], [-0.3, -0.3]])], anvil: [poly([[-0.98, 0.42], [-0.5, 0.52], [0.8, 0.52], [0.8, 0.16], [0.42, 0], [0.26, -0.3], [0.58, -0.6], [0.58, -0.8], [-0.58, -0.8], [-0.58, -0.6], [-0.24, -0.3], [-0.36, 0.02], [-0.7, 0.14]])],
  peaks: [poly([[-1, -0.7], [-0.34, 0.72], [-0.02, 0.1], [0.3, 0.44], [0.98, -0.7]])], towers: [poly([[-0.9, -0.8], [-0.4, -0.8], [-0.4, 0.22], [-0.9, 0.05]]), poly([[-0.3, -0.8], [0.24, -0.8], [0.24, 0.8], [-0.03, 1], [-0.3, 0.8]]), poly([[0.34, -0.8], [0.86, -0.8], [0.86, 0.32], [0.34, 0.5]])],
  derrick: [bar(-0.34, -0.05, 0.13, 1.8, -0.22), bar(0.34, -0.05, 0.13, 1.8, 0.22), bar(0, -0.42, 0.84, 0.12), bar(0, 0.16, 0.5, 0.12), bar(0, 0.86, 0.5, 0.16), bar(0, -0.86, 1.3, 0.13)], arch: [poly([[-0.98, -0.72], [-0.98, 0.2], [-0.6, 0.56], [0, 0.72], [0.6, 0.56], [0.98, 0.2], [0.98, -0.72], [0.5, -0.72], [0.46, -0.12], [0.24, 0.18], [0, 0.26], [-0.24, 0.18], [-0.46, -0.12], [-0.5, -0.72]])],
};
SIGN.bomb[3] = poly(SIGN.bomb[3].getPoints().map((p) => [p.x + 0.8, p.y + 0.94]));
const env = new WeakMap(), light = (r) => { let e = env.get(r); if (!e) { const g = new THREE.PMREMGenerator(r), room = new RoomEnvironment(); e = g.fromScene(room, 0.03).texture; env.set(r, e); g.dispose(); } return e; };
const cloth = (S) => { const c = document.createElement('canvas'); c.width = 128; c.height = 128; const g = c.getContext('2d'), n = S.reduce((a, s) => a + s[1], 0); let x = 0; for (const [col, w] of S) { g.fillStyle = col; g.fillRect((x / n) * 128, 0, (w / n) * 128 + 1, 128); x += w; } g.fillStyle = 'rgba(0,0,0,.10)'; for (let y = 0; y < 128; y += 4) g.fillRect(0, y, 128, 1.6); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

/** One medal, about 1.2 high, its middle at 0. `g`: 1 bronze, 2 silver, 3 gold. */
export function makeMedal(renderer, id, g = 1) {
  const [form, enamel, stripes, sign] = LOOK[id], [tone, rough] = METAL[g - 1], envMap = light(renderer), out = new THREE.Group(), body = new THREE.Group(), R = 0.33;
  const metal = new THREE.MeshStandardMaterial({ color: tone, metalness: 1, roughness: rough, envMap, envMapIntensity: 1.15 }), glaze = new THREE.MeshStandardMaterial({ color: enamel, metalness: 0.15, roughness: 0.2, envMap, envMapIntensity: 0.7 }), ribbon = new THREE.MeshStandardMaterial({ map: cloth(stripes), roughness: 0.95, side: THREE.DoubleSide, envMap, envMapIntensity: 0.55 });
  const press = (shape, depth, bevel, m, z) => { const o = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 28 }), m); o.position.z = z; body.add(o); return o; }, F = FORM[form];
  press(F(R * 0.94), 0.03, 0.014, metal, 0); press(F(R * 0.82), 0.006, 0.004, glaze, 0.044); const inner = form === 'cross' || form === 'star5' || form === 'star8' || form === 'burst'; if (inner) { press(circle(0, 0, R * 0.6), 0.012, 0.008, metal, 0.05); press(circle(0, 0, R * 0.52), 0.004, 0.002, glaze, 0.071); }
  const s = R * (inner ? 0.36 : 0.52), mark = press(SIGN[sign], 0.07, 0.035, metal, inner ? 0.076 : 0.054); mark.scale.set(s, s, s * 0.5);
  body.position.y = -0.24; out.add(body); const loop = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.013, 8, 20), metal); loop.position.set(0, 0.135, 0.02); out.add(loop);
  // The ribbon: folded to a point below, hanging from a clasp.
  const w = 0.2, H = [[-w, 0.54], [w, 0.54], [w, 0.26], [0.05, 0.15], [-0.05, 0.15], [-w, 0.26]], G = new THREE.ShapeGeometry(poly(H)), P = G.attributes.position, uv = G.attributes.uv; for (let i = 0; i < P.count; i++) uv.setXY(i, P.getX(i) / (w * 2) + 0.5, P.getY(i) * 1.6); const r = new THREE.Mesh(G, ribbon); r.position.z = 0.012; out.add(r);
  const clasp = new THREE.Mesh(new THREE.ExtrudeGeometry(bar(0, 0, 0.44, 0.05), { depth: 0.02, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2 }), metal); clasp.position.set(0, 0.55, 0); out.add(clasp); return out;
}
export const dropMedal = (o) => o.traverse((m) => { m.geometry?.dispose(); if (m.material) { m.material.map?.dispose(); m.material.dispose(); } });
