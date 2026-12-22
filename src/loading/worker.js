import * as THREE from 'three';
import { AIR, V, dome, paint, rain, unpack } from '../stage/kit.js';
import { SCENES } from './scenes.js';

// Draws the small scene of the loading screen on a thread of its own: building a battle keeps the page busy for seconds at a time, and here nobody notices.
onmessage = async ({ data }) => {
  if (data.size) { fit?.(data.size); return; } try {
    const lib = await unpack(data.pack); postMessage('here'); const r = new THREE.WebGLRenderer({ canvas: data.canvas, antialias: true, powerPreference: 'high-performance' }); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; const S = new THREE.Scene(), P = SCENES[data.id](lib, S); paint(P.look); S.add(dome());
    const d = P.lit ? V(...P.lit) : AIR.sun.value.clone(); d.y = Math.max(d.y, 0.26); d.normalize(); const key = new THREE.DirectionalLight(...P.key); key.position.copy(d).multiplyScalar(60); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -20, right: 20, top: 14, bottom: -10, near: 10, far: 120 }); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.03; key.shadow.autoUpdate = false; key.shadow.needsUpdate = true; S.add(key, new THREE.HemisphereLight(...P.fill)); if (P.snow) S.add(rain(620, { snow: true, box: 22, color: '#eef4fa', alpha: 0.8 })); if (P.rain) S.add(rain(500, { box: 18 }));
    const E = P.eye, cam = new THREE.PerspectiveCamera(E.fov, 1, 0.1, 700), right = V(); fit = ([w, h, k]) => { r.setPixelRatio(1); r.setSize(Math.round(w * k), Math.round(h * k), false); cam.aspect = w / h; cam.fov = w < h ? Math.min(70, E.fov * 1.35) : E.fov; cam.updateProjectionMatrix(); }; fit(data.at);
    // The subject stands right of the middle; the words are on the left.
    const look = (t) => { const a = E.from + (data.still ? 0 : Math.sin(Math.min(t, 140) * E.turn) * 0.9), q = E.r - (data.still ? 0 : Math.min(t, 60) * 0.022); cam.position.set(E.to.x + Math.sin(a) * q, E.high, E.to.z + Math.cos(a) * q); cam.lookAt(E.to); if (cam.aspect > 1) { right.set(1, 0, 0).applyQuaternion(cam.quaternion); cam.position.addScaledVector(right, -q * 0.17); } AIR.time.value = data.still ? 7 : t + 7; P.update(data.still ? 7 : t + 7); r.render(S, cam); };
    await r.compileAsync(S, cam); look(0); postMessage('ready'); if (data.still) return; const t0 = performance.now(); let was = 0; const loop = (now) => { requestAnimationFrame(loop); if (now - was < 30) return; was = now; look((performance.now() - t0) / 1000); }; requestAnimationFrame(loop);
  } catch (e) { postMessage(`bad ${e.message}`); }
};
let fit = null;
