import '@fontsource/barlow-condensed/500.css';
import '@fontsource/barlow-condensed/600.css';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { WEAPONS } from './weapons.js';
import { Character } from './character.js';
import { Gun } from './gun.js';
import { FX } from './fx.js';
import { Arena, FOCI } from './arena.js';
import { World, THROWABLES } from './combat.js';
import { Fighter } from './fighter.js';
import { Player, TO_CAM } from './player.js';
import { Squad, Bot, KITS } from './ai.js';
import { AudioBus } from './audio.js';
import { HUD, makeIcons } from './hud.js';
import { V, rand, damp, clamp } from './math.js';

const $ = (s) => document.querySelector(s), start = $('#start'), status = $('#status');
// Who comes in each wave; from the last one on the squad just gets deeper.
const WAVES = [['rifle', 'rifle', 'flanker'], ['rifle', 'rifle', 'flanker', 'breacher'], ['rifle', 'gunner', 'flanker', 'flanker'], ['rifle', 'rifle', 'sniper', 'flanker', 'breacher'], ['rifle', 'gunner', 'breacher', 'breacher', 'flanker', 'flanker'], ['rifle', 'rifle', 'rifle', 'gunner', 'sniper', 'flanker', 'breacher'], ['rifle', 'rifle', 'rifle', 'gunner', 'sniper', 'flanker', 'flanker', 'breacher']];
const KEYS = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus', 'Equal'];

class Input {
  constructor(dom) {
    this.keys = new Set(); this.pressed = new Set(); this.fire = this.aim = this.tap = false; this.button = 0; this.x = innerWidth / 2; this.y = innerHeight / 2; this.wheel = 0; this.slot = -1; this.active = false;
    addEventListener('keydown', (e) => { if (!this.active) return; if (['Space', 'Tab', 'AltLeft', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault(); this.keys.add(e.code); if (e.repeat) return; this.pressed.add(e.code); const i = KEYS.indexOf(e.code); if (i >= 0) this.slot = i; });
    addEventListener('keyup', (e) => this.keys.delete(e.code)); // While playing, the mouse is captured and the crosshair moves on its own, so it can never leave the window.
    const keep = (v, a, b) => Math.min(b, Math.max(a, v)), move = (e) => { if (this.locked) { this.x = keep(this.x + keep(e.movementX, -400, 400), 2, innerWidth - 2); this.y = keep(this.y + keep(e.movementY, -400, 400), 2, innerHeight - 2); } else { this.x = e.clientX; this.y = e.clientY; } };
    this.dom = dom; this.away = false; addEventListener('mousemove', (e) => { this.away = false; move(e); });
    document.documentElement.addEventListener('mouseleave', () => { if (!this.locked) { this.away = true; clearTimeout(this.retry); } });      // heading for the tabs: stop asking for the mouse
    dom.addEventListener('mousedown', (e) => { if (!this.active) return; this.away = false; if (!this.locked) { this.capture(); this.x = e.clientX; this.y = e.clientY; } this.tap = true; this.button = e.button; if (e.button === 0) this.fire = true; if (e.button === 2) this.aim = true; });
    addEventListener('mouseup', (e) => { if (e.button === 0) this.fire = false; if (e.button === 2) this.aim = false; });
    addEventListener('contextmenu', (e) => e.preventDefault()); addEventListener('wheel', (e) => { if (this.active) this.wheel = Math.sign(e.deltaY); }, { passive: true });
  }
  get locked() { return document.pointerLockElement === this.dom; }
  /** Only hold the mouse while the game is really in front of the player. */
  get present() { return this.active && !this.away && !document.hidden && document.hasFocus(); }
  /** Browsers refuse to capture again for about a second after Esc, so a refusal is retried, unless the player has moved on. */
  async capture(tries = 4) {
    clearTimeout(this.retry); if (this.locked || !this.present) return;
    try { await this.dom.requestPointerLock(); } catch { if (tries > 0) this.retry = setTimeout(() => this.capture(tries - 1), 450); }
    if (this.locked && !this.present) document.exitPointerLock();
  }
  letGo() { clearTimeout(this.retry); if (document.pointerLockElement) document.exitPointerLock(); }
  held(c) { return this.keys.has(c); }
  hit(c) { return this.pressed.has(c); }
  release() { this.keys.clear(); this.fire = this.aim = false; }
  flush() { this.pressed.clear(); this.wheel = 0; this.slot = -1; this.tap = false; }              // tap: a click shorter than one frame still counts
}

// One broken pixel (not-a-number) would be smeared into flashing blocks by the bloom, so none may reach it.
const Sanitize = { uniforms: { tDiffuse: { value: null } }, vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 u; uniform sampler2D tDiffuse; float f(float v){ return v>=0.?min(v,24.):0.; } void main(){ vec4 c=texture2D(tDiffuse,u); gl_FragColor=vec4(f(c.r),f(c.g),f(c.b),1.); }' };

/** The "what are they thinking" view: routes, chosen cover and the last place the player was seen. Also the marksman's laser. */
class Overlay {
  constructor(scene) {
    this.max = 600; this.geo = new THREE.BufferGeometry(); this.pos = new THREE.BufferAttribute(new Float32Array(this.max * 6), 3); this.col = new THREE.BufferAttribute(new Float32Array(this.max * 6), 3); this.geo.setAttribute('position', this.pos); this.geo.setAttribute('color', this.col);
    this.lines = new THREE.LineSegments(this.geo, new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true, toneMapped: false })); this.lines.frustumCulled = false; this.lines.renderOrder = 30; scene.add(this.lines);
    this.laser = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.25, 0.15), transparent: true, opacity: 0.7, depthWrite: false })); this.laser.visible = false; scene.add(this.laser);
  }
  seg(a, b, c, y = 0.12) { if (this.n >= this.max) return; const i = this.n++ * 2; this.pos.setXYZ(i, a.x, a.y || y, a.z); this.pos.setXYZ(i + 1, b.x, b.y || y, b.z); this.col.setXYZ(i, ...c); this.col.setXYZ(i + 1, ...c); }
  circle(p, r, c) { let a = null; for (let i = 0; i <= 18; i++) { const t = (i / 18) * 6.2832, b = { x: p.x + Math.cos(t) * r, z: p.z + Math.sin(t) * r }; if (a) this.seg(a, b, c); a = b; } }
  update(squad, on, world) {
    this.n = 0; this.laser.visible = false;
    for (const b of squad.bots) {
      if (b.f.dead) continue;
      if (b.laser > 0.02) { const m = b.f.muzzle(), d = b.f.aimPoint.clone().sub(m).normalize(), h = world.shoot(m, d, 40, b.f); this.laser.visible = true; this.laser.position.copy(m); this.laser.lookAt(h.point); const w = 0.012 + b.laser * 0.02; this.laser.scale.set(w, w, h.distance); }
      if (!on) continue; const c = { flank: [1, 0.72, 0.15], push: [1, 0.3, 0.2], retreat: [0.45, 0.8, 1], hold: [0.92, 0.9, 0.82] }[b.order] || [1, 1, 1]; let a = b.f.pos; for (const p of b.plan?.path || []) { this.seg(a, p, c); a = p; }
      if (b.spot) this.circle(b.spot, 0.35, c); if (b.sees) this.seg(b.f.head, squad.player.f.chest, [1, 0.2, 0.15]);
    }
    const T = squad.threat; if (on && T && squad.mode !== 'calm') { this.circle(T, 0.55, [1, 0.2, 0.15]); this.circle(T, 0.45, [1, 0.2, 0.15]); }
    this.geo.setDrawRange(0, this.n * 2); this.pos.needsUpdate = this.col.needsUpdate = true;
  }
}

async function boot() {
  const renderer = new THREE.WebGLRenderer({ canvas: $('#view'), powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(20, 1, 12, 120), loader = new GLTFLoader(), audio = new AudioBus(); await document.fonts.load('600 40px "Barlow Condensed"');

  let done = 0; const total = WEAPONS.length + 6, tick = (p) => p.then((r) => { status.textContent = `Loading ${Math.round((++done / total) * 100)}%`; return r; }), glb = (n) => tick(loader.loadAsync(`models/${n}.glb`));
  const [chars, props, pieces, itemFile, atlas, , ...gunFiles] = await Promise.all([glb('characters'), glb('props'), glb('arena'), glb('items'), tick(new THREE.TextureLoader().loadAsync('fx/atlas.png')), tick(audio.load()), ...WEAPONS.map((w) => glb(`guns/${w.id}`))]);

  const arena = new Arena(scene, renderer, pieces), items = {}; arena.camDir.value.copy(TO_CAM);
  itemFile.scene.traverse((o) => { if (o.isMesh) o.castShadow = true; if (o.name.startsWith('P_')) items[o.name.slice(2)] = o; }); for (const k in items) items[k].position.set(0, 0, 0);
  const aniso = renderer.capabilities.getMaxAnisotropy(), gunOf = (id) => { const i = WEAPONS.findIndex((w) => w.id === id); return new Gun(WEAPONS[i], gunFiles[i], aniso); };
  const guns = WEAPONS.map((w) => gunOf(w.id)), itemIcons = makeIcons(renderer, guns, items);

  // Cartridges: the blend's casings, with the brass made metallic. Ejected ones lose the bullet tip.
  const brass = new THREE.MeshStandardMaterial({ color: '#d9a441', metalness: 1, roughness: 0.28 });
  const round = (name, spent) => { const o = props.scene.getObjectByName(name).clone(); o.position.set(0, 0, 0); o.traverse((m) => { if (!m.isMesh) return; m.castShadow = true; if (/MI_12/.test(m.material.name)) m.material = brass; else if (spent && name === 'ShellBrass') m.visible = false; }); return o; };
  const group = (kids) => { const g = new THREE.Group(); for (const [o, x, y, z, s] of kids) { const h = new THREE.Group(); h.add(o); o.rotation.x = -Math.PI / 2; h.position.set(x, y, z); h.scale.setScalar(s); g.add(h); } return g; };
  const held = (k) => { const g = new THREE.Group(), o = items[THROWABLES[k].model].clone(), b = new THREE.Box3().setFromObject(o), c = b.getCenter(V()); o.position.sub(c); g.add(o); return g; };
  const makeProps = () => ({
    shotgun: group([[round('ShellShotgun'), 0, 0, 0.03, 1]]), brass: group([[round('ShellBrass'), 0, 0, 0.02, 0.9]]), pair: group([[round('ShellShotgun'), -0.014, 0, 0.03, 1], [round('ShellShotgun'), 0.014, 0, 0.03, 1]]),
    speed: group([...Array(6)].map((_, i) => [round('ShellBrass'), Math.cos(i * 1.047) * 0.013, Math.sin(i * 1.047) * 0.013, 0, 0.75])), ...Object.fromEntries(Object.keys(THROWABLES).map((k) => [k, held(k)])),
  });

  const fx = new FX(scene, atlas, { brass: round('ShellBrass', true), shotgun: round('ShellShotgun', true) }, audio), world = new World(scene, arena, fx, audio, items, makeProps);
  const newBody = (skin) => { const c = new Character(chars); c.setSkin(skin); scene.add(c.root); return c; };
  const me = new Fighter(world, newBody(0), guns), player = new Player(world, me, camera), squad = new Squad(world, player), hud = new HUD(guns), input = new Input(renderer.domElement), overlay = new Overlay(scene);
  hud.setItemIcons(itemIcons); hud.weapon(me); me.onWeapon = () => hud.weapon(me);

  // Enemy bodies are made once and reused every wave.
  const pool = {}, count = {}; for (const w of WAVES) { const n = {}; for (const k of w) n[k] = (n[k] || 0) + 1; for (const k in n) count[k] = Math.max(count[k] || 0, n[k]); }
  for (const k in count) pool[k] = [...Array(count[k])].map(() => { const f = new Fighter(world, newBody(KITS[k].skin), [gunOf(KITS[k].gun)]); f.hide(); return f; });

  const game = { wave: 0, kills: 0, queue: [], squad, think: false, state: 'menu', timer: 0 };
  me.onHurt = (n, dir) => { hud.hurt(dir, n); audio.play('hurt'); fx.shake = Math.min(0.9, fx.shake + n / 60); }; me.onStun = (s) => hud.stun(s);
  world.hooks = {
    hit: (p, n, zone, dead) => { hud.hit(p, n, zone, dead); audio.play(zone === 'head' ? 'headshot' : 'hit_marker'); },
    noise: (src, r) => squad.hear(src.pos, r, src.team === 0),
    death: (f, by) => {
      if (f.isPlayer) { game.state = 'dead'; game.timer = 1.4; hud.banner('You are down', `Wave ${game.wave}, ${game.kills} ${game.kills === 1 ? 'kill' : 'kills'}. Press R to try again`, 1e9); squad.mode = 'calm'; squad.contact = null; for (const b of squad.alive) b.drop(); return; }
      if (by?.isPlayer) game.kills++; f.ai?.drop(); squad.tokens.delete(f.ai); const r = Math.random(), low = me.hp < 55; if (r < (low ? 0.55 : 0.22)) world.dropPickup('medkit', f.pos); else if (r > 0.82) world.dropPickup('ammo', f.pos);
    },
    pickup: (kind) => { if (kind === 'medkit') { if (me.hp >= me.max) return false; me.hp = Math.min(me.max, me.hp + 45); audio.play('heal'); } else { player.refill(); audio.play('pickup'); } return true; },
  };

  const nextWave = () => {
    game.wave++; const list = WAVES[Math.min(game.wave, WAVES.length) - 1], used = {}; for (const f of world.fighters) if (!f.isPlayer) f.hide(); squad.bots = []; squad.reset(); world.fighters = [me]; for (const c of world.nav.cover) c.user = null;
    if (game.wave > 1) { me.hp = Math.min(me.max, me.hp + 40); player.refill(); }
    // Two gates per wave, never the one next to the player.
    const gates = [...arena.spawns].sort((a, b) => b.distanceTo(me.pos) - a.distanceTo(me.pos)).slice(0, 3).sort(() => Math.random() - 0.5).slice(0, 2);
    game.queue = list.map((kind, i) => ({ kind, f: pool[kind][(used[kind] = (used[kind] ?? -1) + 1)], gate: gates[i % 2], t: 0.6 + Math.floor(i / 2) * 0.9 })); game.state = 'fight'; hud.banner(`Wave ${game.wave}`, `${list.length} hostiles`); audio.play('wave_start');
    squad.hint = me.pos.clone().add(V(rand(-5, 5), 0, rand(-5, 5))); squad.mode = 'search';
  };
  const spawn = (q) => { const g = q.gate, yaw = Math.atan2(g.x, g.z); q.f.reset(g.x, g.z, yaw); const b = new Bot(squad, q.f, q.kind); b.aware = 0; squad.bots.push(b); world.fighters.push(q.f); };
  const restart = () => { world.clear(); fx.blood.clear(); fx.scorch.clear(); game.wave = 0; game.kills = 0; for (const f of world.fighters) if (!f.isPlayer) f.hide(); world.fighters = [me]; squad.bots = []; player.reset(16, 16); hud.weapon(me); game.state = 'break'; game.timer = 1; hud.banner('', '', 0); };
  restart(); game.state = 'menu';

  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
  composer.addPass(new RenderPass(scene, camera)); composer.addPass(new ShaderPass(Sanitize)); composer.addPass(new UnrealBloomPass(new THREE.Vector2(4, 4), 0.3, 0.5, 1.15)); composer.addPass(new OutputPass());
  // Sharpness follows the graphics card: capped on big screens, then stepped down (never back up, so it cannot pump) if frames run slow.
  let W = 0, H = 0, PR = 0, quality = 1, recent = [];
  const resize = () => { const w = innerWidth, h = innerHeight, pr = Math.min(devicePixelRatio, 1.75, Math.sqrt(2.6e6 / Math.max(1, w * h))) * quality; if (!w || !h || (w === W && h === H && pr === PR)) return; W = w; H = h; PR = pr; renderer.setPixelRatio(pr); renderer.setSize(w, h, false); composer.setPixelRatio(pr); composer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); };
  addEventListener('resize', resize); resize();

  let slow = false, scale = 1; const right = V(TO_CAM.z, 0, -TO_CAM.x).normalize(), cutW = Array(FOCI).fill(0), from = V();
  audio.listener.right = right;
  const update = (raw) => {
    if (input.hit('KeyB')) { slow = !slow; $('#slow').hidden = !slow; } if (input.hit('KeyK')) me.char.setSkin(me.char.skin + 1); if (input.hit('Tab')) { game.think = !game.think; $('#think').hidden = !game.think; }
    if (game.state === 'dead' && (game.timer -= raw) < 0 && (input.hit('KeyR') || input.hit('Enter'))) restart();
    scale = damp(scale, slow ? 0.2 : 1, 10, raw); const dt = raw * scale; audio.slow = scale; if (dt <= 0) return;
    if (game.state === 'break' && (game.timer -= dt) < 0) nextWave();
    for (const q of game.queue) if ((q.t -= dt) < 0) { q.in = true; spawn(q); } game.queue = game.queue.filter((q) => !q.in);
    if (game.state === 'fight' && !game.queue.length && !squad.alive.length) { game.state = 'break'; game.timer = 5; hud.banner('Wave cleared', 'Ammo and throwables refilled when the next wave arrives', 3); audio.play('wave_clear'); }
    player.update(dt, input, W, H); squad.update(dt); for (const b of squad.bots) { if (b.f.dead) b.f.update(dt, null); else b.update(dt); } world.update(dt);
    audio.listener.pos = me.pos; fx.update(dt, camera, (o, d, far) => world.rocketHit(o, d, far)); arena.follow(player.focus); overlay.update(squad, game.think, world);
    // Open the walls only for people who are actually behind one.
    for (let i = 0; i < FOCI; i++) { const f = world.fighters[i], F = arena.foci.value[i]; let on = 0; if (f && !(f.dead && !f.isPlayer)) { from.copy(f.chest); F.set(from.x, from.y, from.z, F.w); on = arena.solids.ray(from.x, 0.35, from.z, TO_CAM.x, TO_CAM.y, TO_CAM.z, 9, 0.3) || arena.solids.ray(from.x, from.y, from.z, TO_CAM.x, TO_CAM.y, TO_CAM.z, 9, 0.3) ? 1 : 0; } cutW[i] = damp(cutW[i], on, 10, dt); F.w = cutW[i]; }
    hud.update(raw, player, game, camera, W, H, input);
  };
  const render = () => composer.render();

  const begin = () => { audio.start(); input.active = true; input.tap = false; document.body.classList.add('playing'); start.hidden = true; start.blur(); input.away = false; input.capture(); if (game.state === 'menu') { game.state = 'break'; game.timer = 1.2; } };
  const pause = () => { input.letGo(); if (!input.active) return; input.active = false; input.release(); document.body.classList.remove('playing'); start.hidden = false; status.textContent = 'Paused'; $('#go').textContent = 'Click to resume'; };
  start.addEventListener('click', begin); addEventListener('keydown', (e) => { if (e.code === 'Escape') pause(); }); addEventListener('blur', pause); addEventListener('pagehide', pause); document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  setInterval(() => { if (input.locked && !input.present) pause(); }, 250);                     // whatever else happens, never keep the mouse of someone who left
  document.addEventListener('pointerlockchange', () => { if (!input.locked) pause(); else if (!input.present) pause(); });
  start.disabled = false; start.classList.add('ready'); status.textContent = 'Depot'; $('#go').textContent = 'Click to start';
  // Draw every enemy once behind the menu, so their models are on the graphics card before the first wave.
  const bodies = Object.values(pool).flat(); bodies.forEach((f, i) => f.reset(13 + (i % 3), 14 + Math.floor(i / 3), 0));
  player.updateCamera(0.001, input); render(); for (const f of bodies) f.hide(); update(1 / 60); input.flush();

  // The first frame can carry a timestamp from before loading finished, so a step is never allowed to be negative.
  let last = performance.now(), manual = false; const times = [];
  renderer.setAnimationLoop((now) => { resize(); const real = (now - last) / 1000, raw = clamp(real, 0, 0.05); last = now; if (manual) return; times.push(Math.max(0, real)); if (times.length > 120) times.shift(); if (input.active) { update(raw); input.flush(); recent.push(real); if (recent.length >= 60) { if (recent.sort((a, b) => a - b)[30] > 1 / 50 && quality > 0.55) quality *= 0.84; recent.length = 0; } } render(); });

  // Dev handle: lets tests step time deterministically even when the tab is in the background.
  window.game = { THREE, V, state: game, world, arena, player, me, squad, fx, input, camera, hud, audio, scene, renderer, WEAPONS, KITS, pool, begin, restart, nextWave, spawn, update, render, quality: () => quality, fps: () => times.length / times.reduce((a, b) => a + b, 0), manual: (v) => (manual = v), step: (t, dt = 1 / 60) => { for (let i = Math.round(t / dt); i > 0; i--) { update(dt); input.flush(); } resize(); render(); } };
  document.body.classList.add('loaded');
}
boot().catch((e) => { console.error(e); status.textContent = `Could not start: ${e.message}`; });
