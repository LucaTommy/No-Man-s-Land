import './lang.js';
import { terrain } from './ground.js';
import { Pace } from './fit.js';
import { Picture, Glow, sharpen } from './picture.js';
import '@fontsource/barlow-condensed/300.css';
import '@fontsource/barlow-condensed/400.css';
import '@fontsource/barlow-condensed/500.css';
import '@fontsource/barlow-condensed/600.css';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { WEAPONS } from './weapons.js';
import { KNIVES } from './knives.js';
import { Character } from './character.js';
import { Gun } from './gun.js';
import { FX } from './fx.js';
import { Mood, ORDER } from './mood.js';
import { U } from './look.js';
import { Input, AirPass } from './input.js';
import { Arena, FOCI } from './arena.js';
import { World } from './combat.js';
import { makeRounds } from './props.js';
import { Fighter } from './fighter.js';
import { Player, TO_CAM } from './player.js';
import { Squad, Bot, KITS } from './ai.js';
import { AudioBus } from './audio.js';
import { HUD, makeIcons } from './hud.js';
import { Sight } from './sight.js';
import { Lobby } from './lobby.js';
import { dress, options } from './attachments.js';
import { Menu, LEVELS, VESTS, loadSave } from './menu.js';
import { chosen } from './hub.js';
import { V, rand, damp, clamp, pick } from './math.js';

const $ = (s) => document.querySelector(s), status = $('#status');
// Who comes in each wave; from the last one on the squad just gets deeper.
const WAVES = [['rifle', 'rifle', 'flanker'], ['rifle', 'rifle', 'flanker', 'breacher'], ['rifle', 'gunner', 'flanker', 'flanker'], ['rifle', 'rifle', 'sniper', 'flanker', 'breacher'], ['rifle', 'gunner', 'breacher', 'breacher', 'flanker', 'flanker'], ['rifle', 'rifle', 'rifle', 'gunner', 'sniper', 'flanker', 'breacher'], ['rifle', 'rifle', 'rifle', 'gunner', 'sniper', 'flanker', 'flanker', 'breacher']];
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
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(20, 1, 12, 120), loader = new GLTFLoader(), audio = new AudioBus(); await Promise.all([300, 400, 500, 600].map((w) => document.fonts.load(`${w} 40px "Barlow Condensed"`)));

  let done = 0; const total = WEAPONS.length + 11, tick = (p) => p.then((r) => { status.textContent = `Loading ${Math.round((++done / total) * 100)}%`; return r; }), glb = (n) => tick(loader.loadAsync(`models/${n}.glb`));
  const [chars, props, pieces, scenery, camp, itemFile, knifeFile, partFile, breachFile, atlas, , ...gunFiles] = await Promise.all([glb(chosen().era === 'modern' ? 'soldiers_modern' : 'soldiers'), glb('props'), glb('arena'), glb('scenery'), glb('camp'), glb('items'), glb('knives'), glb('attachments'), glb('breach'), tick(new THREE.TextureLoader().loadAsync('fx/atlas.png')), tick(audio.load()), ...WEAPONS.map((w) => glb(`guns/${w.id}`))]);

  const arena = new Arena(scene, pieces, scenery, camp, breachFile), items = {}; arena.camDir.value.copy(TO_CAM);
  itemFile.scene.traverse((o) => { if (o.isMesh) o.castShadow = true; if (o.name.startsWith('P_')) items[o.name.slice(2)] = o; }); for (const k in items) items[k].position.set(0, 0, 0);
  { const g = new THREE.Group(), o = arena.src.Dynamite_Pack.clone(); o.position.set(0, -0.25 * 0.62, 0); o.scale.setScalar(0.62); o.traverse((m) => { if (m.isMesh) m.castShadow = true; }); g.add(o); items.Charge = g; }
  const aniso = renderer.capabilities.getMaxAnisotropy(), gunOf = (id) => { const i = WEAPONS.findIndex((w) => w.id === id); return new Gun(WEAPONS[i], gunFiles[i], aniso); };
  const blade = (D) => { const g = new THREE.Group(), o = knifeFile.scene.getObjectByName(D.id.replace('knife_', 'Knife_')).clone(), tip = new THREE.Object3D(); tip.name = 'Socket_Muzzle'; tip.position.z = D.tip * 1.25; o.scale.setScalar(1.25); g.add(o, tip); return new Gun(D, { scene: g }, aniso); };
  const guns = WEAPONS.map((w) => gunOf(w.id)), knives = KNIVES.map(blade), armoury = [...guns, ...knives], { items: itemIcons, icon } = makeIcons(renderer, armoury, items);
  const addons = {}; for (const o of partFile.scene.children) { const k = o.name.replace('Att_', ''), tint = { suppressor: [0.25, 0.3, 0.42], grip: [0.38, 0.33, 0.45] }[k]; addons[k] = o; if (tint) o.traverse((m) => { if (m.isMesh) { m.material = m.material.clone(); m.material.color.setRGB(...tint); } }); }                      // gunmetal, whatever gun it was lifted from

  const steel = new THREE.MeshStandardMaterial({ color: '#59626b', roughness: 0.55, metalness: 0.6 }); items.Plate = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.3, 0.025), steel); items.Plate.castShadow = true; const { round, makeProps } = makeRounds(props, items);

  const fx = new FX(scene, atlas, { brass: round('ShellBrass', true), shotgun: round('ShellShotgun', true) }, audio), world = new World(scene, arena, fx, audio, items, makeProps);
  const mood = new Mood(scene, renderer, arena, fx, audio); const newBody = (skin) => { const c = new Character(chars); c.setSkin(skin); scene.add(c.root); return c; };
  const save = loadSave(WEAPONS.map((w) => w.id), KNIVES.map((k) => k.id)), me = new Fighter(world, newBody(save.skin), [...guns, knives[0]]), player = new Player(world, me, camera), squad = new Squad(world, player), hud = new HUD(guns), input = new Input(renderer.domElement), overlay = new Overlay(scene);
  const sight = new Sight(scene, world, me); hud.setMap(arena); hud.setItemIcons(itemIcons, armoury); hud.weapon(me); me.onWeapon = () => hud.weapon(me);

  // Enemy bodies are made once and reused every wave.
  const pool = {}, count = {}; for (const w of WAVES) { const n = {}; for (const k of w) n[k] = (n[k] || 0) + 1; for (const k in n) count[k] = Math.max(count[k] || 0, n[k]); }
  for (const k in count) pool[k] = [...Array(count[k])].map(() => { const f = new Fighter(world, newBody(KITS[k].skin), [gunOf(KITS[k].gun)]); f.hide(); return f; });

  const game = { wave: 0, kills: 0, queue: [], squad, think: false, state: 'menu', timer: 0, shift: 0, time: 0, heads: 0, filed: true, world, sight, gates: arena.spawns.map((p, i) => ({ p: V(Math.sign(p.x + 2) * (Math.abs(p.x) > 5 ? 24.5 : 0) - (Math.abs(p.x) > 5 ? 0 : 2), 0, Math.abs(p.z) > 5 ? Math.sign(p.z) * 24.5 : -2), name: 'ADBC'[i], hot: false })), supply: null, near: false, use: 0, size: 0, goal: '', start: V(16, 0, 16) };
  // Where a run can begin: corners and quiet spots, never next to a gate.
  const STARTS = [[16, 16], [-19, 17.4], [20.6, -20.4], [-21, -20.6], [-9.4, 13.6], [20, 3.8], [-9, -20.6], [9.4, 6.8]].filter(([x, z]) => world.nav.walkable(x, z)).map(([x, z]) => V(x, 0, z)), CRATES = [[5.6, 3.4], [8.2, -18.6], [-19.6, 20.6], [11.6, 13.2]].map(([x, z]) => V(x, 0, z));
  const newStart = () => { game.start = pick(STARTS.filter((s) => s !== game.start)); };
  /** One supply crate works at a time, and the next one is always a walk away. */
  const newSupply = () => { const far = CRATES.filter((c) => c !== game.supply?.at).sort((a, b) => b.distanceTo(me.pos) - a.distanceTo(me.pos)).slice(0, 2); game.supply = { at: pick(far), used: false }; game.use = 0; };
  const resupply = (dt) => {
    const s = game.supply; game.near = !!s && !s.used && !me.dead && Math.hypot(me.pos.x - s.at.x, me.pos.z - s.at.z) < 2.3; game.use = game.near && input.held('KeyE') ? game.use + dt / 1.1 : 0;
    if (game.use >= 1) { s.used = true; game.near = false; game.use = 0; player.refill(); me.hp = me.max; audio.play('pickup'); audio.play('mag_in'); hud.note('Resupplied', me.slots ? 'Full ammo, explosives, plates and health' : 'Full ammo, explosives and health'); }
  };
  me.onHurt = (n, dir) => { hud.hurt(dir, n); audio.play('hurt'); fx.shake = Math.min(0.9, fx.shake + n / 60); }; me.onStun = (s) => hud.stun(s);
  world.hooks = {
    hit: (p, n, zone, dead, plate) => { if (zone === 'head') game.heads++; if (zone === 'back') zone = 'head'; hud.hit(p, n, zone, dead, plate); audio.play(zone === 'head' ? 'headshot' : 'hit_marker'); },
    noise: (src, r) => squad.hear(src.pos, r < 15 ? r * (1 - 0.45 * U.rain.value) : r, src.team === 0),                  // rain hides footsteps, yours as well as theirs
    heard: (f, kind, text) => sight.hear(f, kind, text),
    opened: () => hud.map.paint(arena), breached: (g) => squad.breached(g),
    death: (f, by) => {
      if (f.isPlayer) { game.state = 'dead'; game.timer = 1.4; hud.feed(by && by !== f ? by.ai?.kit.label : '', 'You', f.cause, true); hud.banner('You are down', '', 1e9); squad.mode = 'calm'; squad.contact = null; for (const b of squad.alive) b.drop(); return; }
      const C = f.cause, who = f.ai?.kit.label || 'Enemy', mine = !!by?.isPlayer; hud.feed(mine ? 'You' : by && by !== f ? by.ai?.kit.label : '', who, C, mine); if (mine) hud.note(`${who} down`, `${{ head: 'Headshot', back: 'Silent kill', blast: f.cause?.id === 'charge' ? 'Through the wall' : 'Explosion', fire: 'Burned' }[C?.zone] || 'Killed'}, ${Math.round(f.pos.distanceTo(me.pos))} m`);
      if (by?.isPlayer) game.kills++; f.ai?.drop(); squad.tokens.delete(f.ai); const r = Math.random(), low = me.hp < 55; if (f.armourMax && me.slots && r < 0.6) world.dropPickup('plate', f.pos); else if (r < (low ? 0.55 : 0.22)) world.dropPickup('medkit', f.pos); else if (r > 0.55) world.dropPickup('ammo', f.pos);
    },
    pickup: (kind) => { if (kind === 'medkit') { if (me.hp >= me.max) return false; me.hp = Math.min(me.max, me.hp + 45); audio.play('heal'); } else if (kind === 'plate') { if (!player.gainPlate()) return false; audio.play('pickup'); } else { if (!player.gain()) return false; audio.play('pickup'); } return true; },
  };

  const nextWave = () => {
    game.wave++; const list = WAVES[Math.min(game.wave, WAVES.length) - 1], used = {}; for (const f of world.fighters) if (!f.isPlayer) f.hide(); squad.bots = []; squad.reset(); world.fighters = [me]; for (const c of world.nav.cover) c.user = null;
    if (game.wave > 1) { me.hp = Math.min(me.max, me.hp + 40); }
    // Two gates per wave, never the one next to the player.
    const gates = [...arena.spawns].sort((a, b) => b.distanceTo(me.pos) - a.distanceTo(me.pos)).slice(0, 3).sort(() => Math.random() - 0.5).slice(0, 2);
    for (const g of game.gates) g.hot = gates.some((p) => arena.spawns.indexOf(p) === game.gates.indexOf(g)); game.size = list.length; const names = game.gates.filter((g) => g.hot).map((g) => g.name).sort(); game.goal = `Wave ${game.wave}`; game.gateT = 9;
    game.queue = list.map((kind, i) => ({ kind, f: pool[kind][(used[kind] = (used[kind] ?? -1) + 1)], gate: gates[i % 2], t: 0.6 + Math.floor(i / 2) * 0.9 })); game.state = 'fight'; hud.banner(`Wave ${game.wave}`, `${list.length} hostiles coming through gates ${names.join(' and ')}`, 3.2); audio.play('wave_start');
    if (!save.mood) mood.go(ORDER[Math.floor((game.wave - 1) / 2 + game.shift) % ORDER.length]);        // the day moves on every second wave, unless you chose one
    squad.hint = me.pos.clone().add(V(rand(-5, 5), 0, rand(-5, 5))); squad.go('search');
  };
  squad.posts = () => [game.supply && !game.supply.used ? game.supply.at : V(), ...game.gates.filter((g, i) => i % 2 === game.wave % 2).map((g) => g.p.clone().multiplyScalar(0.8))];         // what they guard when they have lost you
  const spawn = (q) => { const g = q.gate, yaw = Math.atan2(g.x, g.z); q.f.char.setSkin(KITS[q.kind].skin); q.f.reset(g.x, g.z, yaw); const b = new Bot(squad, q.f, q.kind); q.f.spreadMul *= LEVELS[save.level].spread; b.aware = 0; q.f.missed = false; const pal = squad.bots.find((o) => !o.f.dead && !o.lead && !squad.bots.some((x) => x.lead === o)); if (pal) b.lead = pal; if (!q.f.armourMax && game.wave >= 4 && Math.random() < Math.min(0.75, 0.15 * game.wave - 0.3)) q.f.armour = q.f.armourMax = 50; squad.bots.push(b); world.fighters.push(q.f); };
  const restart = () => {
    world.clear(); world.showArc(null); sight.reset(); fx.blood.clear(); Object.assign(game, { wave: 0, kills: 0, heads: 0, time: 0, shift: 0, queue: [], filed: false, state: 'break', timer: 3, size: 0, supply: null, goal: 'Get ready' }); for (const g of game.gates) g.hot = false; me.stats.shots = me.stats.hits = 0; for (const f of world.fighters) if (!f.isPlayer) f.hide(); world.fighters = [me]; squad.bots = []; squad.reset(); player.reset(game.start.x, game.start.z); newSupply(); hud.weapon(me); hud.banner('', '', 0);
  };
  /** Writes the run on the records board, once, however it ended. Says whether it was the best so far. */
  const file = () => {
    if (game.filed || !game.wave) return false; game.filed = true; const R = save.records, S = me.stats, best = game.kills > 0 && (game.wave > R.wave || (game.wave === R.wave && game.kills > R.kills));
    if (best) { R.wave = game.wave; R.kills = game.kills; } R.runs++; R.allKills += game.kills; R.shots += S.shots; R.hits += S.hits; menu.store(); return best;
  };
  restart(); game.state = 'menu'; game.filed = true;

  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(4, 4) }));
  composer.addPass(new RenderPass(scene, camera)); composer.addPass(new AirPass(camera)); composer.addPass(new Glow(new THREE.Vector2(4, 4), 0.42, 0.42, 1.05)); composer.addPass(new OutputPass());
  // Sharpness follows the graphics card: capped on big screens, then stepped down (never back up, so it cannot pump) if frames run slow.
  composer.renderTarget1.samples = 0; composer.renderTarget1.depthTexture = null; composer.renderTarget1.depthBuffer = false; const pace = new Pace(0.55, 0.88); let W = 0, H = 0, PR = 0; const picture = new Picture(renderer), look = () => { const L = picture.level; sharpen(composer, L.samples); mood.detail(L.shadow, L.every); pace.value = 1; pace.times.length = 0; W = 0; }; picture.changed = look; look();
  const resize = () => { const w = innerWidth, h = innerHeight, pr = Math.min(devicePixelRatio, 1.75, Math.sqrt(picture.level.pixels / Math.max(1, w * h))) * pace.value; if (!w || !h || (w === W && h === H && pr === PR)) return; W = w; H = h; PR = pr; renderer.setPixelRatio(pr); renderer.setSize(w, h, false); { const c = renderer.domElement; composer.setPixelRatio(1); composer.setSize(c.width, c.height); } camera.aspect = w / h; camera.updateProjectionMatrix(); };
  addEventListener('resize', resize); resize();

  let slow = false, scale = 1; const right = V(TO_CAM.z, 0, -TO_CAM.x).normalize(), cutW = Array(FOCI).fill(0), from = V();
  audio.listener.right = right; audio.blocked = (p) => { const a = me.pos, dx = p.x - a.x, dz = p.z - a.z, l = Math.hypot(dx, dz); return l > 3 && !!arena.solids.ray(a.x, a.y + 2.2, a.z, dx / l, 0, dz / l, l - 1.2); };
  const update = (raw) => {
    if (input.hit('KeyB')) { slow = !slow; $('#slow').hidden = !slow; } if (input.hit('KeyL')) { const n = ORDER[(ORDER.indexOf(mood.name) + 1) % ORDER.length]; game.shift++; mood.go(n, 3); hud.banner(mood.label, '', 1.6); } if (input.hit('KeyT')) { mood.torch = !(mood.torch ?? mood.beam > 0.5); audio.play('latch'); }
    if (input.hit('Tab')) { game.think = !game.think; $('#think').hidden = !game.think; }
    if (game.state === 'dead') { if (mode === 'play' && (game.timer -= raw) < 0) finish(); } else game.time += raw;
    scale = damp(scale, slow ? 0.2 : 1, 10, raw); const dt = raw * scale; audio.slow = scale; if (dt <= 0) return;
    if (game.state === 'break' && (game.timer -= dt) < 0) nextWave();
    if (game.state === 'break') { if (input.hit('Enter')) game.timer = Math.min(game.timer, 0.05); game.goal = game.wave ? `Next wave in ${Math.max(1, Math.ceil(game.timer))}, Enter to start now` : 'Get ready'; } if (game.gateT > 0 && (game.gateT -= dt) <= 0) for (const g of game.gates) g.hot = false; resupply(dt);
    for (const q of game.queue) if ((q.t -= dt) < 0) { q.in = true; spawn(q); } game.queue = game.queue.filter((q) => !q.in);
    if (game.state === 'fight' && !game.queue.length && !squad.alive.length) { game.state = 'break'; game.timer = 16; if (game.supply.used) newSupply(); for (const g of game.gates) g.hot = false; hud.banner('Wave cleared', 'Fill up at the supply crate', 3); audio.play('wave_clear'); }
    player.update(dt, input, W, H); squad.update(dt); for (const b of squad.bots) { if (b.f.dead) b.f.update(dt, null); else b.update(dt); } world.update(dt); sight.update(dt);
    audio.listener.pos = me.pos; fx.update(dt, camera, (o, d, far) => world.rocketHit(o, d, far)); mood.update(dt, player.focus, me); overlay.update(squad, game.think, world);
    openWalls(dt); hud.update(raw, player, game, camera, W, H, input);
  };
  /** Cuts the walls open, but only for people who are actually behind one. */
  const openWalls = (dt) => {
    for (let i = 0; i < FOCI; i++) { const f = world.fighters[i], F = arena.foci.value[i]; let on = 0; if (f && !(f.dead && !f.isPlayer)) { from.copy(f.chest); F.set(from.x, from.y, from.z, F.w); on = arena.solids.ray(from.x, 0.35, from.z, TO_CAM.x, TO_CAM.y, TO_CAM.z, 9, 0.3) || arena.solids.ray(from.x, from.y, from.z, TO_CAM.x, TO_CAM.y, TO_CAM.z, 9, 0.3) ? 1 : 0; } cutW[i] = damp(cutW[i], on, 10, dt); F.w = cutW[i]; }
  };
  const render = () => composer.render();

  // --- from the camp to the yard and back ---------------------------------------------------------------------------
  // camp: the menu. fly: the camera is on its way over the wall. play. pause. over: the end of a run, with the world still going.
  let mode = 'camp', paused = 'play'; const show = (cls) => { for (const c of ['playing', 'flying']) document.body.classList.toggle(c, c === cls); };
  const stand = [pool.rifle[0], pool.gunner[0], pool.flanker[0]], lobby = new Lobby({ scene, camera, arena, mood, fx, audio, player, stand, guns: [...WEAPONS.map((w) => gunOf(w.id)), ...KNIVES.map(blade)], items, save, dom: renderer.domElement });
  /** Screws the chosen attachments on: your own guns and the ones on the wall. */
  const fitOut = () => {
    let any = false; for (const g of guns) { const id = g.def.id, f = save.fit[id] || {}, key = JSON.stringify(f); if ((g.fitKey ?? '{}') === key) continue; g.fitKey = key; any = true; dress(g, f, addons); icon(g); hud.setIcon(g); g.ammo = Math.min(g.ammo, g.def.mag); lobby.redress(id, f, addons); } return any;
  };
  /** Puts the chosen guns in your hands. */
  const kit = () => {
    const fresh = fitOut();
    const want = [...(save.all ? guns : save.guns.map((id) => guns.find((g) => g.def.id === id))), knives.find((g) => g.def.id === save.knife)]; player.carry = { ...save.bag }; if (!fresh && want.length === me.guns.length && want.every((g, i) => g === me.guns[i])) return;
    for (const g of armoury) g.group.visible = false; me.guns = want; me.idx = 0; me.prev = 1; me.swap = me.action = me.cycle = null; me.holster = 0; me.hands.gun = me.gun; me.gun.group.visible = true; hud.setGuns(want); hud.weapon(me);
  };
  const apply = () => {
    const S = save.set; audio.level(S.volume, S.ambience); input.speed = S.mouse; player.shakeMul = S.shake; hud.numbers = S.numbers; me.hurtMul = 0.5 * LEVELS[save.level].hurt; { const v = VESTS[save.vest]; me.gear = v.gear; me.loud = v.loud; if (mode === 'camp') me.slots = v.slots; } if (mode === 'camp') kit();
  };
  const grab = () => { audio.start(); input.active = true; input.release(); input.flush(); input.away = false; input.x = W / 2; input.y = H / 2; input.capture(); };
  const play = () => { mode = 'play'; show('playing'); input.flush(); pace.times.length = 0; };
  const free = () => { input.active = false; input.release(); input.letGo(); show(''); };
  const deploy = () => { if (mode !== 'camp' || !lobby.on) return; mode = 'fly'; show('flying'); grab(); audio.play('pickup'); lobby.deploy(restart, play); };
  const pause = () => { if (mode !== 'play' && mode !== 'fly') return; paused = mode; mode = 'pause'; free(); menu.pause(true); };
  const resume = () => { if (mode !== 'pause') return; menu.pause(false); mode = paused; show(mode === 'play' ? 'playing' : 'flying'); const { x, y } = input; grab(); if (mode === 'play') { input.x = x; input.y = y; } };
  const finish = () => { mode = 'over'; free(); hud.banner('', '', 0); const best = file(); menu.over({ ...game, shots: me.stats.shots, hits: me.stats.hits, best }); };
  const again = () => { if (mode !== 'pause' && mode !== 'over') return; if (lobby.on) lobby.leave(); file(); menu.pause(false); menu.over(null); newStart(); restart(); grab(); play(); };
  const enter = () => { file(); newStart(); lobby.setStart(game.start); restart(); sight.reset(); game.state = 'menu'; game.filed = true; overlay.update(squad, false, world); slow = false; scale = 1; audio.slow = 1; $('#slow').hidden = true; mood.torch = null; mode = 'camp'; menu.pause(false); menu.over(null); apply(); lobby.enter(); };
  const toCamp = () => { if (mode !== 'pause' && mode !== 'over') return; mode = 'leaving'; $('#veil').classList.add('on'); setTimeout(() => { enter(); $('#veil').classList.remove('on'); }, 260); };
  addEventListener('prefs', apply); addEventListener('pad', () => hud.note(input.pad ? 'Touchpad controls' : 'Mouse controls', input.pad ? 'Point near an enemy and hold still' : '', 3)); addEventListener('amouse', () => hud.note('You are using a mouse', 'Touchpad help is off', 5)); addEventListener('maybepad', () => hud.note('Playing on a touchpad?', 'Press P for easy controls', 6));
  const menu = new Menu({ save, guns: armoury, lobby, icons: itemIcons, act: { input, picture, deploy, resume, again, camp: toCamp, apply } });

  addEventListener('keydown', (e) => { if (e.code === 'Escape') pause(); }); addEventListener('blur', pause); addEventListener('pagehide', pause); document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => audio.start(), { once: true });                   // browsers only allow sound after the first click or key
  setInterval(() => { if (input.locked && !input.present) pause(); }, 250);                     // whatever else happens, never keep the mouse of someone who left
  document.addEventListener('pointerlockchange', () => { if (!input.locked || !input.present) pause(); });
  // Draw every enemy once behind the menu, so their models are on the graphics card before the first wave.
  const bodies = Object.values(pool).flat(); bodies.forEach((f, i) => f.reset(13 + (i % 3), 14 + Math.floor(i / 3), 0));
  player.updateCamera(0.001, input); render(); for (const f of bodies) f.hide(); update(1 / 60); input.flush(); enter();

  // The first frame can carry a timestamp from before loading finished, so a step is never allowed to be negative.
  const advance = (raw) => {
    if (mode === 'play') { update(raw); input.flush(); return; }
    if (mode === 'over') { update(raw); return; }
    if (lobby.on && mode !== 'pause') { lobby.update(raw, W, H, menu.panel, input); if (lobby.on) { menu.frame(W, H); mood.update(raw, lobby.focus, null, lobby.key); } else mood.update(raw, player.focus, me); if (mode === 'fly') openWalls(raw); fx.update(raw, camera, () => null); return; }
    mood.update(raw, lobby.on ? lobby.focus : player.focus, lobby.on ? null : me, lobby.on ? lobby.key : null); fx.update(raw, camera, () => null);
  };
  let last = performance.now(), manual = false; const times = [];
  renderer.setAnimationLoop((now) => { if (!manual && !picture.due(now, mode === 'pause' ? 30 : undefined)) return; resize(); const real = (now - last) / 1000, raw = clamp(real, 0, 0.05); last = now; if (manual) return; times.push(Math.max(0, real)); if (times.length > 120) times.shift(); advance(raw); if (mode === 'play' || mode === 'camp') pace.note(real, picture.step); render(); });

  // Dev handle: lets tests step time deterministically even when the tab is in the background.
  window.game = { THREE, V, terrain, mood, composer, state: game, world, arena, player, me, squad, fx, input, camera, hud, sight, audio, scene, renderer, WEAPONS, KITS, options, pool, save, lobby, menu, deploy, pause, resume, again, toCamp, enter, finish, mode: () => mode, begin: () => { lobby.leave(); $('#lobby').hidden = true; restart(); input.active = true; play(); }, restart, nextWave, spawn, update, render, quality: () => pace.value, fps: () => times.length / times.reduce((a, b) => a + b, 0), manual: (v) => (manual = v), step: (t, dt = 1 / 60) => { for (let i = Math.round(t / dt); i > 0; i--) advance(dt); resize(); render(); } };
  $('#load').hidden = true; document.body.classList.add('loaded');
}
boot().catch((e) => { console.error(e); status.textContent = `Could not start: ${e.message}`; });

// The War button opens a choice of era and battlefield; the last era picked is remembered.
{ const btn = document.getElementById('war'), pick = document.getElementById('pick');
  if (btn && pick) {
    const era = (e) => { for (const b of pick.querySelectorAll('.eras button')) b.setAttribute('aria-selected', String(b.dataset.era === e)); for (const m of pick.querySelectorAll('.maps')) m.hidden = m.dataset.era !== e; try { localStorage.setItem('nml-era', e); } catch { /* private mode */ } };
    btn.addEventListener('click', () => { pick.hidden = !pick.hidden; btn.setAttribute('aria-expanded', String(!pick.hidden)); });
    for (const b of pick.querySelectorAll('.eras button')) b.addEventListener('click', () => era(b.dataset.era));
    let last = null; try { last = localStorage.getItem('nml-era'); } catch { /* private mode */ } era(last === 'modern' ? 'modern' : 'old');
  } }
