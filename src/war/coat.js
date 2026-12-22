import * as THREE from 'three';
import { DecalGeometry } from 'three/addons/geometries/DecalGeometry.js';
import { finish } from '../mastery.js';

// The paint of the things from the crates (src/crates.js): on guns, vehicles, ships and your soldier. The model keeps its shapes, its dirt and its
// dark and white details; only the painted parts take the new colour, lighter and darker where they were. No fine grain anywhere.

const PATTERN = { plain: 0, bands: 1, patches: 2, wash: 3, stripes: 4, nose: 5, tail: 6, split: 7, dazzle: 8, stock: 9, wrap: 10, line: 11, band: 12, metal: 13 };
/** What a material needs for it: put in before the shader is made. on: { colours, x on, y pattern, z how bright the old paint is, w half its length }. */
export const bare = () => ({ cA: { value: new THREE.Color() }, cB: { value: new THREE.Color() }, cK: { value: new THREE.Vector4(0, 0, 0.1, 1) }, cT: { value: new THREE.Vector4(0.03, 0.055, 0.62, 0.8) }, cF: { value: 0 } });
export const COAT = `uniform vec3 cA,cB; uniform vec4 cK,cT; uniform float cF;
  float kh(vec3 p){ return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5); }
  float kn(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(kh(i),kh(i+vec3(1,0,0)),f.x),mix(kh(i+vec3(0,1,0)),kh(i+vec3(1,1,0)),f.x),f.y),mix(mix(kh(i+vec3(0,0,1)),kh(i+vec3(1,0,1)),f.x),mix(kh(i+vec3(0,1,1)),kh(i+vec3(1,1,1)),f.x),f.y),f.z); }
  vec3 coated(vec3 c, vec3 p){ if(cK.x<.5) return c; float m=max(c.r,max(c.g,c.b)), l=dot(c,vec3(.3,.59,.11)), paint=smoothstep(cT.x,cT.y,m)*(1.-smoothstep(cT.z,cT.w,m)), t=0., k=cK.y; vec3 q=p/cK.w, B=cB;
    if(k<.5) t=0.; else if(k<1.5) t=smoothstep(.2,.3,sin(q.z*7.5+q.y*5.+sin(q.x*5.+q.z*3.)*1.2)); else if(k<2.5) t=smoothstep(.52,.55,kn(q*vec3(3.4,2.2,3.4)+4.)); else if(k<3.5) t=smoothstep(.36,.46,kn(q*4.5+2.)*.62+kn(q*13.)*.38);
    else if(k<4.5){ float u=(q.z-.18)/.44; if(u>0.&&u<1.){ t=1.; B=mod(floor(u*5.),2.)<.5?vec3(.62):cB; } } else if(k<5.5) t=1.-smoothstep(-.5,-.49,q.z); else if(k<6.5) t=smoothstep(.55,.56,q.z); else if(k<7.5) t=smoothstep(.22,.225,q.y);
    else if(k<8.5) t=step(0.,sin(q.z*13.+q.y*9.+step(0.,q.z)*q.y*-34.)); else if(k<9.5) t=max(smoothstep(.0,.006,p.z),smoothstep(-.33,-.325,p.z)*(1.-smoothstep(-.12,-.115,p.z))*(1.-smoothstep(.012,.018,p.y)));
    else if(k<10.5) t=p.z<-.06?smoothstep(.42,.45,abs(fract(p.z*7.)-.5)*2.):0.; else if(k<11.5) t=smoothstep(.3,.305,q.z)*(1.-smoothstep(.42,.425,q.z)); else if(k>12.5) t=smoothstep(1.7,2.2,c.r/max(c.b,.002))*smoothstep(.012,.03,c.r); else t=smoothstep(1.765,1.768,p.y)*(1.-smoothstep(1.8,1.803,p.y));
    vec3 o=mix(cA,B,t)*clamp(l/cK.z,.62,1.5); if(cF>.5){ float w=kn(p*(cK.w>1.5?1.7:14.))*.65+kn(p*(cK.w>1.5?5.:40.))*.35; o=mix(o*.86,vec3(.2,.19,.18),smoothstep(.6,.72,w)*.75); } return mix(c,o,paint); }`;

const tone = new THREE.Color();
/** Sets the paint on uniforms made by bare(). `null` takes it off. */
export function coat(U, it, ref = 0.1, long = 1) { if (!it?.look) { U.cK.value.x = 0; return; } const l = it.look; U.cA.value.set(l.a); U.cB.value.set(l.b || l.a); U.cK.value.set(1, PATTERN[l.p || 'plain'], ref, long); U.cF.value = it.fin === 'worn' ? 1 : 0; }
/** How bright the painted parts of a shape are. */
export function paler(g) { if (g.userData.paler) return g.userData.paler; const C = g.attributes.color; let s = 0, n = 0; if (C) for (let i = 0; i < C.count; i += 3) { const r = C.getX(i), k = C.getY(i), b = C.getZ(i), m = Math.max(r, k, b); if (m > 0.05 && m < 0.65) { s += r * 0.3 + k * 0.59 + b * 0.11; n++; } } return (g.userData.paler = n ? s / n : 0.1); }
/** Shine for a painted material; gives the old one back with null. */
export function shine(mat, it) { mat.userData.was ||= [mat.roughness, mat.metalness]; const [r, m] = mat.userData.was, l = it?.look, s = it?.fin === 'polished'; mat.roughness = Math.max(0.16, (l?.r ?? r) * (s ? 0.5 : it?.fin === 'worn' ? 1.15 : 1)); mat.metalness = Math.min(1, (l?.m ?? m) + (s ? 0.25 : 0)); }

// The first four steps of mastery: white rings around a barrel, as gunners painted them. They follow the thickness of the barrel.
const chalk = new THREE.MeshStandardMaterial({ color: '#ded8c8', roughness: 0.8 }), hoop = new THREE.CylinderGeometry(1, 1, 1, 18, 1, true).rotateX(Math.PI / 2), pt = new THREE.Vector3();
/** `P`: points along -z, `x0`, `y0`: the middle of the barrel, from `z0` back by `gap`. */
const ring = (P, n, x0, y0, z0, gap, wide, most) => { const g = new THREE.Group(); for (let i = 0; i < n; i++) { const z = z0 + i * gap; let r = 0; for (const p of P) if (Math.abs(p.z - z) < gap * 0.7 && Math.abs(p.y - y0) < most) r = Math.max(r, Math.abs(p.x - x0)); if (!r) { let d = 9; for (const p of P) if (Math.abs(p.x - x0) < most && Math.abs(p.y - y0) < most && Math.abs(p.z - z) < d) { d = Math.abs(p.z - z); r = Math.abs(p.x - x0); } } const m = new THREE.Mesh(hoop, chalk); r = Math.min(most, Math.max(most * 0.2, r)) * 1.06; m.scale.set(r, r, wide); m.position.set(x0, y0, z); g.add(m); } return g; };
/** On a gun, behind the muzzle. */
function hoops(gun, n) { const M = gun.sockets?.Muzzle; if (!M) return new THREE.Group(); const P = [], inv = new THREE.Matrix4(); gun.group.updateMatrixWorld(true); inv.copy(gun.group.matrixWorld).invert(); gun.group.traverse((o) => { if (!o.isMesh || o.geometry === hoop) return; const A = o.geometry.attributes.position; for (let i = 0; i < A.count; i++) { pt.fromBufferAttribute(A, i).applyMatrix4(o.matrixWorld).applyMatrix4(inv); if (pt.z < M.z + 0.2 && Math.abs(pt.x - M.x) < 0.05 && Math.abs(pt.y - M.y) < 0.05) P.push(pt.clone()); } }); return ring(P, n, M.x, M.y, M.z + 0.05, 0.022, 0.009, /^lnch/.test(gun.def.id) ? 0.05 : 0.024); }
/** On the barrel of a tank. */
export function bands(g, n) { const A = g.attributes.position, P = []; let far = 0; for (let i = 0; i < A.count; i++) { P.push(new THREE.Vector3().fromBufferAttribute(A, i)); far = Math.min(far, P[i].z); } const tip = P.filter((p) => p.z < far * 0.6), mid = (k) => (Math.min(...tip.map((p) => p[k])) + Math.max(...tip.map((p) => p[k]))) / 2; return ring(P, n, mid('x'), mid('y'), far * 0.72, 0.24, 0.1, 0.16); }

/** How bright a picture is on average. */
const light = (t) => { if (!t?.image) return 0.05; if (t.userData.light) return t.userData.light; try { const c = document.createElement('canvas'); c.width = c.height = 24; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(t.image, 0, 0, 24, 24); const d = x.getImageData(0, 0, 24, 24).data; let s = 0, n = 0; for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 128 || d[i] + d[i + 1] + d[i + 2] < 24) continue; tone.setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255, THREE.SRGBColorSpace); s += tone.r * 0.3 + tone.g * 0.59 + tone.b * 0.11; n++; } return (t.userData.light = n ? Math.max(0.01, s / n) : 0.05); } catch { return 0.05; } };
/** Paints one gun (../gun.js). Cartridges, glass and rockets keep their colours. */
export function gunCoat(gun, it) {
  if (!it) return; if (it.rings) gun.group.add((gun.rings = hoops(gun, it.rings))); if (!it.look) return; const done = new Map(); gun.group.traverse((o) => {
    if (!o.isMesh || o.geometry === hoop || /ammo|glass|warhead|brass|copper/i.test(o.name + o.material.name)) return; if (!done.has(o.material)) {
      const m = o.material.clone(), U = bare(); coat(U, it, m.map ? light(m.map) * 0.9 : o.geometry.attributes.color ? paler(o.geometry) : Math.max(0.03, m.color.r * 0.3 + m.color.g * 0.59 + m.color.b * 0.11), 1); U.cT.value.set(-1, -0.5, 2, 3); shine(m, it); if (it.look.m > 0.7) { m.metalnessMap = null; m.roughnessMap = null; }
      m.onBeforeCompile = (s) => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 kPos;').replace('#include <begin_vertex>', '#include <begin_vertex>\nkPos=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 kPos;\n${COAT}`).replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb=coated(diffuseColor.rgb,kPos);'); }; m.customProgramCacheKey = () => 'gun-coat'; done.set(o.material, m);
    } o.userData.raw ||= o.material; o.material = done.get(o.material);
  });
}
/** Takes the paint of gunCoat or manCoat off again: bodies and guns go from one person to the next. */
const strip = (root) => root.traverse((o) => { if (o.userData.raw) { o.material.dispose(); o.material = o.userData.raw; o.userData.raw = null; } });
/** Dresses a soldier, or gives him the normal uniform back with null. */
export function suit(root, look) { if ((root.userData.look || null) === (look || null)) return; strip(root); root.userData.look = look || null; if (look) manCoat(root, look.cloth, look.helmet); }
export function rack(gun, it) { if ((gun.coat || null) === (it || null)) return gun; strip(gun.group); if (gun.rings) { gun.rings.removeFromParent(); gun.rings = null; } gun.coat = it || null; gunCoat(gun, it); return gun; }
/** Your own soldier: the uniform, and what is on the head. Skin, boots and belts stay. */
/* In battle the soldier is one mesh with painted colours: skin (bright) and boots, belts and hair (nearly black) stay as they are. */
export function manCoat(root, cloth, helmet) {
  if (!cloth && !helmet) return; root.traverse((o) => {
    if (!o.isMesh || /Skin|Orange/.test(o.material.name)) return; const one = !!o.geometry.attributes.color, m = o.material.clone(), H = bare(), dark = /Grey|Black/.test(m.name), l = m.color.r * 0.3 + m.color.g * 0.59 + m.color.b * 0.11, U = { mA: { value: cloth && !dark ? new THREE.Color(cloth.look.a).multiplyScalar(/Darkest|GreenDark|MI_10/.test(m.name) ? 0.6 : 1) : m.color.clone() } }; coat(H, helmet, l, 1); H.cT.value.set(-1, -0.5, 2, 3); U.cM = { value: cloth ? 1 : 0 }; Object.assign(U, H);
    m.onBeforeCompile = (s) => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 kPos;').replace('#include <begin_vertex>', '#include <begin_vertex>\nkPos=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 kPos; uniform vec3 mA; uniform float cM;\n${COAT}`).replace('#include <color_fragment>', `#include <color_fragment>\n{ vec3 was=diffuseColor.rgb; bool top=kPos.y>1.655; ${one ? 'float hi=max(was.r,max(was.g,was.b)); bool skin=was.r>.5&&was.r>was.g*1.9; if(!skin&&(hi>.045||(kPos.y>1.735&&hi>.015))) diffuseColor.rgb=top?(cK.x>.5?coated(was,kPos):was):(cM>.5?mA*mix(.55,1.,smoothstep(.09,.16,hi)):was);' : 'diffuseColor.rgb=top?(cK.x>.5?coated(was,kPos):was):mA;'} }`); }; m.customProgramCacheKey = () => (one ? 'man-coat-one' : 'man-coat'); o.userData.raw ||= o.material; o.material = m;
  });
}

/** The same on a material that has a shader already (the lobby's). `ship`: the model lies along x. */
export function paintOver(mat, it, ref, long, ship = false) {
  if (!it) return; const U = bare(), was = mat.onBeforeCompile, key = mat.customProgramCacheKey?.() || ''; coat(U, it, ref, long); if (ship) U.cT.value.set(0.05, 0.1, 0.93, 1.1);
  mat.onBeforeCompile = (s, r) => { was?.call(mat, s, r); Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 kPos;').replace('#include <begin_vertex>', `#include <begin_vertex>\nkPos=${ship ? 'vec3(position.z,position.y,-position.x)' : 'position'};`); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 kPos;\n${COAT}`).replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb=coated(diffuseColor.rgb,kPos);'); }; mat.customProgramCacheKey = () => `${key}-over${ship ? 's' : ''}`;
}

// --- signs ----------------------------------------------------------------------------------------------------------------------------------
/** A sign as it is painted on a vehicle: white with a dark edge, 256 wide. */
export function signPic(t) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), P = (pts, fill) => { g.fillStyle = fill; g.beginPath(); pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.closePath(); g.fill(); }, W = '#e9e4d4', R = '#a82c1e', D = '#17181a', edge = (draw) => { g.save(); g.shadowColor = D; g.shadowBlur = 0; for (const [x, y] of [[-5, 0], [5, 0], [0, -5], [0, 5], [-4, -4], [4, 4], [-4, 4], [4, -4]]) { g.shadowOffsetX = x; g.shadowOffsetY = y; draw(); } g.restore(); draw(); }, disc = (x, y, r, fill) => { g.fillStyle = fill; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  const draw = { chevron: () => P([[128, 40], [232, 150], [232, 214], [128, 106], [24, 214], [24, 150]], W), bolt: () => P([[150, 14], [50, 146], [116, 146], [92, 242], [206, 98], [138, 98], [186, 14]], R), clover: () => { for (const [x, y] of [[128, 70], [128, 160], [82, 115], [174, 115]]) disc(x, y, 43, '#4f8a4a'); P([[122, 130], [134, 130], [164, 238], [146, 244]], '#4f8a4a'); }, shoe: () => { g.strokeStyle = W; g.lineWidth = 40; g.beginPath(); g.arc(128, 116, 72, Math.PI * 0.86, Math.PI * 2.14); g.stroke(); P([[42, 140], [82, 128], [100, 220], [60, 228]], W); P([[214, 140], [174, 128], [156, 220], [196, 228]], W); },
    spade: () => { g.fillStyle = W; g.fillRect(48, 14, 160, 228); g.fillStyle = D; g.beginPath(); g.moveTo(128, 48); g.bezierCurveTo(144, 92, 196, 112, 190, 152); g.bezierCurveTo(184, 184, 148, 182, 136, 162); g.lineTo(150, 208); g.lineTo(106, 208); g.lineTo(120, 162); g.bezierCurveTo(108, 182, 72, 184, 66, 152); g.bezierCurveTo(60, 112, 112, 92, 128, 48); g.fill(); }, swallow: () => { P([[16, 104], [92, 96], [128, 60], [240, 24], [176, 104], [150, 140], [232, 214], [140, 172], [120, 236], [104, 160], [60, 128]], '#dfe6ec'); P([[16, 104], [92, 96], [60, 128]], R); },
    compass: () => { for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, r = i % 2 ? 66 : 116, x = Math.sin(a), y = -Math.cos(a), w = i % 2 ? 15 : 24; P([[128, 128], [128 + y * -w * 0.8 + x * 26, 128 + x * w * 0.8 + y * 26], [128 + x * r, 128 + y * r]], W); P([[128, 128], [128 + y * w * 0.8 + x * 26, 128 - x * w * 0.8 + y * 26], [128 + x * r, 128 + y * r]], i % 2 ? '#8f8a7a' : '#c69a45'); } disc(128, 128, 11, D); },
    shark: () => { P([[6, 96], [120, 118], [250, 70], [214, 158], [110, 196], [28, 162]], R); for (let i = 0; i < 6; i++) { const x = 20 + i * 36, y = 99 + i * (i < 3 ? 6 : 1) - Math.max(0, i - 2) * 11; P([[x, y], [x + 34, y + (i < 3 ? 7 : -12)], [x + 17, y + 34]], W); if (i && i < 6) P([[x, 164 + Math.sin(i) * 12], [x + 30, 172 - i * 5], [x + 14, 138]], W); } disc(150, 50, 25, W); disc(144, 52, 11, D); } }[t];
  if (t[0] === '|') { for (let i = 0; i < +t[1]; i++) edge(() => { g.fillStyle = W; g.fillRect(34 + i * 52, 62, 28, 132); }); return c; }      // one bar for each step of mastery
  if (draw) edge(draw); else { g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${t.length > 2 ? 150 : 224}px "Barlow Condensed", "Arial Narrow", sans-serif`; g.lineJoin = 'round'; g.lineWidth = 14; g.strokeStyle = D; g.strokeText(t, 128, 136); g.fillStyle = W; g.fillText(t, 128, 136); } return c;
}
const pics = new Map(), ray = new THREE.Raycaster(), look = new THREE.Object3D(), v = new THREE.Vector3();
const film = (t) => { if (!pics.has(t)) { const x = new THREE.CanvasTexture(signPic(t)); x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = 8; pics.set(t, new THREE.MeshStandardMaterial({ map: x, transparent: true, roughness: 0.75, side: THREE.DoubleSide, flatShading: true, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, depthWrite: false })); } return pics.get(t); };
/** Lays a sign on a mesh, seen from `from` towards `to`, so that it follows the shape. */
function stick(mesh, t, from, to, size, turn = 0) {
  const all = new THREE.Mesh(mesh.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); ray.set(from, v.copy(to).sub(from).normalize().clone()); ray.near = 0; ray.far = from.distanceTo(to); const h = ray.intersectObject(all, false)[0]; if (!h) return null;
  // Only the faces near it, which is much quicker than the whole vehicle.
  const g = mesh.geometry, P = g.attributes.position, I = g.index, n = I ? I.count : P.count, out = [], R = size * 0.9, X = (i) => (I ? I.getX(i) : i); for (let i = 0; i < n; i += 3) { const a = [X(i), X(i + 1), X(i + 2)], x = a.map((k) => P.getX(k)), y = a.map((k) => P.getY(k)), z = a.map((k) => P.getZ(k)); if (Math.max(...x) < h.point.x - R || Math.min(...x) > h.point.x + R || Math.max(...y) < h.point.y - R || Math.min(...y) > h.point.y + R || Math.max(...z) < h.point.z - R || Math.min(...z) > h.point.z + R) continue; for (let k = 0; k < 3; k++) out.push(x[k], y[k], z[k]); }
  const s = new THREE.BufferGeometry(); s.setAttribute('position', new THREE.Float32BufferAttribute(out, 3)); const part = new THREE.Mesh(s); look.position.copy(h.point); look.up.set(Math.sin(turn), Math.abs(ray.ray.direction.y) > 0.9 ? 0 : 1, Math.abs(ray.ray.direction.y) > 0.9 ? -Math.cos(turn) : 0); look.lookAt(v.copy(h.point).sub(ray.ray.direction)); const d = new DecalGeometry(part, h.point, look.rotation, new THREE.Vector3(size, size, size * 0.55)); s.dispose(); if (!d.attributes.position.count) return null; const m = new THREE.Mesh(d, film(t)); m.receiveShadow = true; m.renderOrder = 1; mesh.add(m); return m;
}
/** The sign on both sides of a vehicle, and on a plane also from above. Gives the meshes. */
export function signs(mesh, t, { air = false, back = 0 } = {}) {
  const g = mesh.geometry; g.boundingBox || g.computeBoundingBox(); const b = g.boundingBox, c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3()), shark = t === 'shark' && air, z = (shark ? b.min.z + s.z * 0.13 : air ? b.min.z + s.z * 0.33 : c.z) + back * s.z * (air ? 0.13 : 0.24), size = air ? Math.min(1.7, s.y * (shark ? 0.5 : 0.42), s.z * 0.13) : Math.min(0.95, s.y * 0.8, s.z * 0.32) * (back ? 0.6 : 1), y = b.min.y + s.y * (air ? 0.44 : 0.56), out = [];
  for (const k of [1, -1]) for (const q of [y, b.min.y + s.y * 0.4, b.min.y + s.y * 0.68]) { const m = stick(mesh, t, new THREE.Vector3(c.x + k * (s.x + 1), q, z), new THREE.Vector3(c.x, q, z), size); if (m) { out.push(m); break; } }
  const top = air && !shark && !back ? [c.x - s.x * 0.17, c.z] : null; if (top) for (const dz of [0, s.z * 0.06, -s.z * 0.06, s.z * 0.12]) { const m = stick(mesh, t, new THREE.Vector3(top[0], b.max.y + 1, top[1] + dz), new THREE.Vector3(top[0], b.min.y, top[1] + dz), size * 1.15); if (m) { out.push(m); break; } } return out;
}

/** Paints a vehicle's body (garage.js, hangar.js, ship.js) with what you wear; `null` gives it its own paint back. */
export function dress(B, wear) {
  for (const m of B.signs || []) { m.removeFromParent(); m.geometry.dispose(); } B.signs = null; B.dressed = !!wear; const K = B.v.K, ship = !!B.wake, air = !!K.air && !ship, it = finish(wear, K.id, wear?.[ship ? 'ship' : air ? 'plane' : 'tank']); if (B.rings) { B.rings.removeFromParent(); B.rings = null; } if (!B.U?.cK) return;
  coat(B.U, it, ship ? 0.3 : B.hull ? paler(B.hull.geometry) : 0.1, K.long || 3); const mat = B.mat || (B.hull && B.hull.material); if (mat && !ship) shine(mat, it); if (!wear || ship || !B.hull) return;
  const t = wear.sign?.look.t || (it?.fin === 'numbered' ? String(11 + ((it.id.length * 37 + it.id.charCodeAt(2) * 7 + it.id.charCodeAt(3)) % 88)) : null); if (t) B.signs = signs(B.turret || B.hull, t, { air }); if (!it?.rings) return;
  if (B.barrel) B.barrel.add((B.rings = bands(B.barrel.geometry, it.rings))); else (B.signs ||= []).push(...signs(B.hull, `|${it.rings}`, { air, back: 1 }));
}
