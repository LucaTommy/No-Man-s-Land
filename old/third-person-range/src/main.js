import '@fontsource/barlow-condensed/500.css';
import '@fontsource/barlow-condensed/600.css';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { WEAPONS } from './weapons.js';
import { Character } from './character.js';
import { Gun } from './gun.js';
import { FX } from './fx.js';
import { Dummy } from './target.js';
import { AudioBus } from './audio.js';
import { Player } from './player.js';
import { HUD, makeIcons } from './hud.js';
import { buildWorld } from './world.js';
import { V, pick, rand } from './math.js';

const $ = (s) => document.querySelector(s), start = $('#start'), status = $('#status');
const RANGES = [10, 20, 35, 60];

class Input {
  constructor(dom) {
    this.keys = new Set(); this.pressed = new Set(); this.fire = false; this.aim = false; this.dx = this.dy = 0; this.wheel = 0; this.slot = -1; this.active = false; this.locked = false;
    addEventListener('keydown', (e) => {
      if (!this.active) return; if (['Space', 'Tab', 'AltLeft'].includes(e.code)) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code); this.keys.add(e.code);
      const i = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus', 'Equal'].indexOf(e.code); if (i >= 0 && !e.repeat) this.slot = i;
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code)); addEventListener('blur', () => this.release());
    // With pointer lock the mouse looks directly; where a browser refuses it, plain mouse movement over the page still does.
    addEventListener('mousemove', (e) => { if (this.active) { this.dx += e.movementX; this.dy += e.movementY; } });
    dom.addEventListener('mousedown', (e) => { if (!this.active) return; if (e.button === 0) this.fire = this.tap = true; if (e.button === 2) this.aim = true; });
    addEventListener('mouseup', (e) => { if (e.button === 0) this.fire = false; if (e.button === 2) this.aim = false; });
    addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('wheel', (e) => { if (this.active) this.wheel = Math.sign(e.deltaY); }, { passive: true });
  }
  held(c) { return this.keys.has(c); }
  hit(c) { return this.pressed.has(c); }
  release() { this.keys.clear(); this.fire = this.aim = false; }
  flush() { this.pressed.clear(); this.dx = this.dy = 0; this.wheel = 0; this.slot = -1; this.tap = false; }    // tap: a click shorter than one frame still counts
}

async function boot() {
  const renderer = new THREE.WebGLRenderer({ canvas: $('#view'), powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 1, 0.05, 900), loader = new GLTFLoader(), audio = new AudioBus();
  await document.fonts.load('600 40px "Barlow Condensed"');

  let done = 0; const total = WEAPONS.length + 4, tick = (p) => p.then((r) => { status.textContent = `Loading ${Math.round((++done / total) * 100)}%`; return r; });
  const [chars, props, atlas, , ...gunFiles] = await Promise.all([
    tick(loader.loadAsync('models/characters.glb')), tick(loader.loadAsync('models/props.glb')), tick(new THREE.TextureLoader().loadAsync('fx/atlas.png')), tick(audio.load()),
    ...WEAPONS.map((w) => tick(loader.loadAsync(`models/guns/${w.id}.glb`))),
  ]);
  const ws = buildWorld(scene, renderer);
  const guns = WEAPONS.map((w, i) => new Gun(w, gunFiles[i], renderer.capabilities.getMaxAnisotropy()));
  makeIcons(renderer, guns);

  // Cartridges: the blend's casings, with the brass made metallic. Ejected ones lose the bullet tip.
  const brass = new THREE.MeshStandardMaterial({ color: '#d9a441', metalness: 1, roughness: 0.28 });
  const round = (name, spent) => { const o = props.scene.getObjectByName(name).clone(); o.position.set(0, 0, 0); o.traverse((m) => { if (!m.isMesh) return; m.castShadow = true; if (/MI_12/.test(m.material.name)) m.material = brass; else if (spent && name === 'ShellBrass') m.visible = false; }); return o; };
  const group = (kids) => { const g = new THREE.Group(); for (const [o, x, y, z, s] of kids) { const h = new THREE.Group(); h.add(o); o.rotation.x = -Math.PI / 2; h.position.set(x, y, z); h.scale.setScalar(s); g.add(h); } return g; };
  const handProps = {
    shotgun: group([[round('ShellShotgun'), 0, 0, 0.03, 1]]), brass: group([[round('ShellBrass'), 0, 0, 0.02, 0.9]]),
    pair: group([[round('ShellShotgun'), -0.014, 0, 0.03, 1], [round('ShellShotgun'), 0.014, 0, 0.03, 1]]),
    speed: group([...Array(6)].map((_, i) => [round('ShellBrass'), Math.cos(i * 1.047) * 0.013, Math.sin(i * 1.047) * 0.013, 0, 0.75])),
  };

  const dummy = new Dummy(scene, props.scene); dummy.place(-RANGES[0]);
  const fx = new FX(scene, atlas, { brass: round('ShellBrass', true), shotgun: round('ShellShotgun', true) }, dummy.pivot, audio);
  const char = new Character(chars); scene.add(char.root);
  const world = { scene, dummy, handProps, onWeapon: () => hud.weapon(player), onHit: (p, n, zone, floored) => { hud.hit(p, n, zone, floored); audio.synth(zone === 'head' || zone === 'bull' || zone === 'direct' ? 'tickCrit' : 'tick', { vol: 0.28 }); } };
  const player = new Player(char, guns, fx, audio, camera, world), hud = new HUD(guns), input = new Input(renderer.domElement);
  hud.weapon(player);

  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, rt), bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.42, 0.55, 1.05);
  composer.addPass(new RenderPass(scene, camera)); composer.addPass(bloom); composer.addPass(new OutputPass());
  let W = 0, H = 0;
  const resize = () => { const w = innerWidth, h = innerHeight; if (!w || !h || (w === W && h === H)) return; W = w; H = h; const pr = Math.min(devicePixelRatio, 1.75); renderer.setPixelRatio(pr); renderer.setSize(w, h, false); composer.setPixelRatio(pr); composer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); };
  addEventListener('resize', resize); resize();

  let slow = false, scale = 1, range = 0;
  const right = V();
  const update = (raw) => {
    if (input.hit('KeyB')) { slow = !slow; $('#slow').style.display = slow ? 'block' : 'none'; }
    if (input.hit('KeyT')) { range = (range + 1) % RANGES.length; dummy.moveTo(-RANGES[range]); audio.mech('slap'); }
    if (input.hit('KeyG')) char.setSkin(char.skin + 1);
    scale += ((slow ? 0.15 : 1) - scale) * Math.min(1, raw * 10); const dt = raw * scale; audio.slow = scale;
    player.update(dt, input); input.flush();
    dummy.update(dt, (v, n) => { audio.play('impactPlank_medium', { vol: 0.7 / (n + 1), rate: 0.7, at: dummy.group.position }); for (let i = 0; i < 12 / (n + 1); i++) fx.P.add({ p: dummy.pivot.localToWorld(V(rand(-0.4, 0.4), rand(0.3, 1.7), 0)).setY(0.06), v: V(rand(-1.4, 1.4), rand(0.1, 0.5), rand(-1.4, 1.4)), life: rand(0.6, 1.3), size: [0.2, rand(0.7, 1.2)], col: [0.6, 0.55, 0.48], alpha: 0.3, spr: pick([5, 6, 7]), drag: 4 }); }, () => { fx.holes.clear(); audio.play('impactWood_medium', { vol: 0.5, rate: 1.1, at: dummy.group.position }); });
    camera.updateMatrixWorld(); right.setFromMatrixColumn(camera.matrixWorld, 0); audio.listener.pos = camera.position; audio.listener.right = right;
    fx.update(dt, camera, (o, d, far) => player.collide(o, d, far)); ws.follow(player.pos); hud.update(raw, player, camera, W, H);
  };
  const render = () => composer.render();

  const begin = async () => {
    audio.start(WEAPONS); input.active = true; document.body.classList.add('playing'); start.hidden = true;
    try { await renderer.domElement.requestPointerLock({ unadjustedMovement: true }); } catch { try { await renderer.domElement.requestPointerLock(); } catch { /* mouse still steers without the lock */ } }
  };
  start.addEventListener('click', begin); start.disabled = false; start.classList.add('ready'); status.textContent = 'Click to start';
  document.addEventListener('pointerlockchange', () => {
    const on = document.pointerLockElement === renderer.domElement; if (on) { input.locked = true; return; }
    if (input.locked) { input.locked = false; input.active = false; input.release(); document.body.classList.remove('playing'); start.hidden = false; status.textContent = 'Click to resume'; }
  });

  let last = performance.now(), manual = false; const times = [];
  renderer.setAnimationLoop((now) => { resize(); const raw = Math.min(0.05, (now - last) / 1000); last = now; if (manual) return; times.push(raw); if (times.length > 120) times.shift(); update(raw); render(); });

  // Dev handle: lets tests step time deterministically even when the tab is in the background.
  window.game = { THREE, player, char, guns, fx, dummy, input, camera, hud, audio, scene, renderer, WEAPONS, begin, fps: () => 1 / (times.reduce((a, b) => a + b, 0) / times.length), manual: (v) => (manual = v), step: (t, dt = 1 / 60) => { for (let i = Math.round(t / dt); i > 0; i--) update(dt); resize(); render(); } };
  /** Render the current frame from an arbitrary point, relative to the player. */
  window.game.shot = (from, at = [0, 1.2, 0], fov = 35) => { camera.position.set(...from).add(player.pos); camera.lookAt(V(...at).add(player.pos)); camera.fov = fov; camera.updateProjectionMatrix(); render(); };
  document.body.classList.add('loaded');
}
boot().catch((e) => { console.error(e); status.textContent = `Could not start: ${e.message}`; });
