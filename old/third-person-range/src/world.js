import * as THREE from 'three';
import { V } from './math.js';

const HORIZON = new THREE.Color('#d9c3a5'), ZENITH = new THREE.Color('#5f7f96'), SUN = V(0.55, 0.5, 0.42).normalize();

const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };

/** An empty apron at golden hour: nothing but tarmac, painted range marks and haze. */
export function buildWorld(scene, renderer) {
  const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { a: { value: HORIZON }, b: { value: ZENITH }, s: { value: SUN } },
    vertexShader: 'varying vec3 d; void main(){ d=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 d; uniform vec3 a,b,s; void main(){ vec3 n=normalize(d); float h=max(0.,n.y); vec3 c=mix(a,b,pow(smoothstep(0.,.75,h),.62));
      float g=max(0.,dot(n,s)); c+=vec3(1.,.72,.42)*(pow(g,6.)*.16+pow(g,60.)*.35); gl_FragColor=vec4(c,1.); }`,
  }));
  scene.add(sky); scene.fog = new THREE.Fog(HORIZON, 45, 210); scene.background = HORIZON;

  // Reflections: same sky plus two softboxes, so dark gunmetal gets readable edges.
  const env = new THREE.Scene(); env.add(sky.clone());
  const box = (c, i, p, s) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(...s), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(...p); m.lookAt(0, 0, 0); env.add(m); };
  box('#ffe2b8', 9, [16, 13, 12], [12, 8]); box('#bcd6ec', 3.5, [-18, 9, 4], [9, 14]); box('#a5957f', 1.1, [0, -14, 0], [80, 80]);
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(env, 0.02).texture; scene.environmentIntensity = 0.95;

  const sun = new THREE.DirectionalLight('#ffdcb0', 3.1); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera; sc.left = sc.bottom = -13; sc.right = sc.top = 13; sc.near = 1; sc.far = 80; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.025; sun.shadow.radius = 3;
  scene.add(sun, sun.target, new THREE.HemisphereLight('#a9c3d8', '#b59c80', 1.25));

  const noise = canvas(512, 512, (x, w, h) => {
    x.fillStyle = '#8b8781'; x.fillRect(0, 0, w, h); const im = x.getImageData(0, 0, w, h), d = im.data;
    for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * 30 + (Math.random() < 0.025 ? 26 : 0) - (Math.random() < 0.02 ? 30 : 0); d[i] += n; d[i + 1] += n; d[i + 2] += n; }
    x.putImageData(im, 0, 0);
    for (let i = 0; i < 26; i++) { const X = Math.random() * w, Y = Math.random() * h, r = 30 + Math.random() * 90; for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) { const g = x.createRadialGradient(X + ox, Y + oy, 0, X + ox, Y + oy, r); g.addColorStop(0, i % 2 ? 'rgba(60,56,52,.045)' : 'rgba(200,190,175,.04)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); } }
  });
  noise.wrapS = noise.wrapT = THREE.RepeatWrapping; noise.repeat.set(150, 150); noise.anisotropy = 16;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshStandardMaterial({ map: noise, roughness: 0.95, envMapIntensity: 0.4 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

  // Painted slab joints and distance marks down the lane.
  const paint = (tex, w, h, x, z, alpha = 1) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, transparent: true, opacity: alpha, roughness: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, 0.002, z); m.receiveShadow = true; m.renderOrder = 1; scene.add(m); return m;
  };
  const wear = (x, w, h, n) => { x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < n; i++) { x.fillStyle = `rgba(0,0,0,${Math.random() * 0.55})`; const s = Math.random() * 3 + 0.6; x.fillRect(Math.random() * w, Math.random() * h, s, s); } x.globalCompositeOperation = 'source-over'; };
  const bar = canvas(512, 16, (x, w, h) => { x.fillStyle = '#efe9dc'; x.fillRect(0, 0, w, h); wear(x, w, h, 420); });
  const joint = canvas(4, 64, (x, w, h) => { x.fillStyle = '#3d3a37'; x.fillRect(0, 0, w, h); });
  for (let i = -8; i <= 8; i++) { paint(joint, 0.03, 180, i * 10 + 5, 0, 0.5); paint(joint, 180, 0.03, 0, i * 10 + 5, 0.5); }
  const line = paint(bar, 62, 0.09, 0, -31); line.rotation.z = Math.PI / 2; line.position.x = -2.6; const l2 = line.clone(); l2.position.x = 2.6; scene.add(l2);
  paint(bar, 5.2, 0.14, 0, -0.6);
  for (let d = 5; d <= 60; d += 5) {
    paint(bar, d % 10 ? 0.9 : 5.2, 0.07, d % 10 ? -2.15 : 0, -d, 0.9);
    if (d % 10 === 0) { const t = canvas(256, 256, (x, w, h) => { x.fillStyle = '#efe9dc'; x.font = '600 230px "Barlow Condensed", "Arial Narrow", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(d), w / 2, h / 2 + 12); wear(x, w, h, 1900); }); t.anisotropy = 8; paint(t, 1.15, 1.7, 3.5, -d + 0.2, 0.95); }
  }

  return {
    sun,
    follow(p) { sun.target.position.set(p.x, 0, p.z); sun.position.copy(sun.target.position).addScaledVector(SUN, 34); sky.position.set(p.x, 0, p.z); },
  };
}
