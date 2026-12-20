import { loadMoves } from '../moves.js';
import '@fontsource/barlow-condensed/300.css';
import '@fontsource/barlow-condensed/400.css';
import '@fontsource/barlow-condensed/500.css';
import '@fontsource/barlow-condensed/600.css';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { terrain } from '../ground.js';
import { KNIVES } from '../knives.js';
import { Character } from '../character.js';
import { Gun } from '../gun.js';
import { FX } from '../fx.js';
import { Mood, MOODS, ORDER as SKIES } from '../mood.js';
import { Air, U } from '../look.js';
import { Input, AirPass } from '../input.js';
import { Pace } from '../fit.js';
import { Picture, Glow, sharpen } from '../picture.js';
import { Fighter } from '../fighter.js';
import { TO_CAM } from '../player.js';
import { AudioBus } from '../audio.js';
import { makeIcons } from '../hud.js';
import { makeRounds } from '../props.js';
import { V, rand, damp, clamp, lerp, pick } from '../math.js';
import { GUNS, ALL, CLASSES, ARMIES, gunOfId, launcherOf, most } from './guns.js';
import { WarMap, PLACES, BASES } from './map.js';
import { MAP } from './maps/index.js';
import { Vote, CHOICES, HERE, leave, note } from './vote.js';
import { HX, HZ } from './land.js';
import { WarWorld, Poles } from './world.js';
import { LAST, Match } from './army.js';
import { Brain } from './brain.js';
import { Tactics } from './squad.js';
import { Fleet, KINDS, armName } from './motor.js';
import { Garage } from './garage.js';
import { bodyOf, Sky } from './hangar.js';
import { sky } from './plane.js';
import { events, engines } from './ride.js';
import { WarPlayer } from './player.js';
import { Guest } from './people.js';
import { WarHUD, ORDERS } from './hud.js';
import { atlas as drawMap } from './atlas.js';
import { BigMap, marker, follow } from './bigmap.js';
import { Diorama, Solid, Hand } from './diorama.js';
import { Host } from '../net/host.js';
import { Visitor, Puppet } from '../net/guest.js';
import { host as openDoor, join as knock, windows, ticker } from '../net/rtc.js';
import { Invite, invited, enter } from '../net/invite.js';
import { MODERN } from './era.js';
import { MortarSight } from './mortar.js';
import { Snow } from './snow.js';
import './boat.js';
import { Trails } from './missile.js';
import { Crowd } from './crowd.js';
import { ships, Moored, piers, boatModel } from './ship.js';
import { Lasers, HeatPass, Thermal, warm, BATTERY } from './optics.js';

const $ = (s) => document.querySelector(s), status = $('#status'), BODIES = 22, MORE = 12;      // bodies for the soldiers around you, and how many more for every guest
// A hazy summer afternoon, for the war only. The Depot keeps its own four.
MOODS.field = { label: 'Afternoon', az: 300, el: 44, sun: ['#ffe2b4', 5.2], sky: ['#9fb6dc', 1.75], ground: '#80704f', env: ['#8aa3c6', '#f5d9a8', 0.75], fog: ['#c9b48f', 0.012, 2.2, 0.8], lamps: 0, wet: 0, rain: 0, dust: 0.5, dustCol: '#ffe0b0', cloud: 0.3, wind: [1.1, 0.4], sat: 1.05, con: 1.05, vig: 0.36, lift: '#dfe6f4', gain: '#fff4e0', smoke: 0.9, rim: 0.4, sky2: ['#5f86bd', '#ffd9a0', 0, 1.1], key: 8 }; SKIES.push('field');
// Today's war under today's light: a clear, cold, high sun, crisp air, cool shadows and warm highlights, none of the old war's sepia.
const TODAY = { label: 'Clear morning', az: 228, el: 52, sun: ['#fff6ea', 5.6], sky: ['#8fb4e6', 1.9], ground: '#6e7372', env: ['#86a6cf', '#e8eef5', 0.8], fog: ['#b9c9da', 0.007, 2.3, 0.8], dust: 0.25, dustCol: '#e6eef7', cloud: 0.25, wind: [1.2, 0.45], sat: 0.98, con: 1.12, vig: 0.3, lift: '#cfe0f5', gain: '#fff1de', smoke: 0.8, rim: 0.55, sky2: ['#3f6fb0', '#f4efe6', 0, 1.2] };
if (MAP.mood) Object.assign(MOODS.field, MAP.mood); else if (MODERN) Object.assign(MOODS.field, TODAY);
for (const [k, m] of Object.entries(MAP.moods || {})) { MOODS[k] = { ...MOODS.field, ...m }; SKIES.push(k); }      // a map can bring its own weather and times of day, one per round
const ROUNDS = MAP.rounds || ['field', 'dusk', 'storm', 'dawn'];

async function boot() {
  const renderer = new THREE.WebGLRenderer({ canvas: $('#view'), powerPreference: 'high-performance' }); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95;
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#2b2622'); const camera = new THREE.PerspectiveCamera(20, 1, 24, 250), loader = new GLTFLoader(), audio = new AudioBus(); await Promise.all([300, 400, 500, 600].map((w) => document.fonts.load(`${w} 40px "Barlow Condensed"`)));
  let done = 0; const tick = (p) => p.then((r) => { status.textContent = `Loading ${Math.round((++done / (GUNS.length + 10)) * 100)}%`; return r; }), glb = (n) => tick(loader.loadAsync(`models/${n}.glb`));
  const winterLoad = MAP.snow ? loader.loadAsync('models/winter.glb') : null, cityLoad = MAP.city ? glb('city') : Promise.resolve(null), desertLoad = MAP.desert ? loader.loadAsync('models/desert.glb') : null, gulfLoad = MAP.desert ? loader.loadAsync('models/gulf.glb') : null, fleetLoad = MAP.naval ? Promise.all((MAP.desert ? ['gulf'] : ['destroyer', 'submarine', 'landing_transport', 'battleship']).map((n) => loader.loadAsync(`models/ships/${n}.glb`).then((g) => [n, g]))) : Promise.resolve([]);
  const [men, pieces, shells, itemFile, knifeFile, cars, today, air, atlas, , ...gunFiles] = await Promise.all([glb(MODERN ? 'soldiers_modern' : 'soldiers'), glb('war'), glb('props'), glb('items'), glb('knives'), glb('vehicles'), MODERN ? glb('modern') : glb('planes'), glb('planes'), tick(new THREE.TextureLoader().loadAsync('fx/atlas.png')), tick(Promise.all([audio.load(), loadMoves()])), ...ALL.filter((g) => g.id !== 'lnch_bazooka').map((g) => glb(`guns/${g.id}`))]);
  status.textContent = 'Building the battlefield'; await new Promise((r) => setTimeout(r, 30));

  // Two uniforms nobody can mix up: field grey and khaki.
  const CLOTH = { Soldier: { MI_35_GreenMedium: '#66737c', MI_34_GreenDark: '#3c464e', MI_09_BrownDarkest: '#4a5157' }, Infantry: { MI_35_GreenMedium: '#5d4a2c', MI_37_GreenLight: '#97794c', MI_10_BrownDark: '#73603f' } };
  men.scene.traverse((o) => { if (!o.isMesh) return; const dye = CLOTH[o.name.split('_')[0]] || CLOTH[o.parent.name]; if (!dye) return; const c = dye[o.material.name]; if (c) { o.material = o.material.clone(); o.material.color.set(c); } });
  if (MAP.snow) for (const o of [...(await winterLoad).scene.children]) pieces.scene.add(o); const gulf = await gulfLoad; if (MAP.desert) for (const o of [...(await desertLoad).scene.children]) pieces.scene.add(o);
  const city = await cityLoad; if (city) { for (const o of [...city.scene.children]) pieces.scene.add(o); const street = []; today.scene.traverse((o) => { if (o.name.startsWith('P_Car_City')) street.push(o); }); for (const o of street) pieces.scene.add(o.clone()); }
  ships(Object.fromEntries(await fleetLoad)); const map = new WarMap(scene, pieces, cars); const moored = MAP.ship ? new Moored(scene) : null; piers(scene); map.src.Brick = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.1)); map.build();
  const items = {}; itemFile.scene.traverse((o) => { if (o.isMesh) o.castShadow = true; if (o.name.startsWith('P_')) items[o.name.slice(2)] = o; }); for (const k in items) items[k].position.set(0, 0, 0); items.Plate = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.3, 0.025)); items.Charge = items.Grenade_Frag;
  const aniso = renderer.capabilities.getMaxAnisotropy(), part = (n) => (cars.scene.getObjectByName(n) || today.scene.getObjectByName(n) || gulf?.scene.getObjectByName(n)).clone(), gunOf = (id) => { const i = ALL.findIndex((g) => g.id === id); return new Gun(ALL[i], gunFiles[i], aniso); };
  // The bazooka is modelled together with the vehicles: the same parts and sockets as the other guns.
  { const g = new THREE.Group(), tube = part('Bazooka'), shot = part('Rocket'), tip = new THREE.Object3D(); tube.name = 'gun_lnch_bazooka'; shot.name = 'gun_lnch_bazooka_Warhead'; shot.position.set(0, 0, -0.6); tip.name = 'Socket_Muzzle'; tip.position.z = -0.7; g.add(tube, shot, tip); gunFiles.push({ scene: g }); }
  const blade = (D) => { const g = new THREE.Group(), o = knifeFile.scene.getObjectByName(D.id.replace('knife_', 'Knife_')).clone(), tip = new THREE.Object3D(); tip.name = 'Socket_Muzzle'; tip.position.z = D.tip * 1.25; o.scale.setScalar(1.25); g.add(o, tip); return new Gun(D, { scene: g }, aniso); };
  const mine = Object.fromEntries(ALL.map((g) => [g.id, gunOf(g.id)])), knife = blade(KNIVES[0]), armoury = [...Object.values(mine), knife], { items: icons, icon } = makeIcons(renderer, armoury, items), url = { ...icons }; for (const g of armoury) { url[g.def.id] = g.icon.toDataURL(); scene.add(g.group); g.group.visible = false; }

  const fleet0 = Object.values(KINDS).filter((k) => k.air || k.still); for (const [id, ...n] of (MODERN ? [...(gulf ? [['badger', 'Badger_Hull', 'Badger_Turret', 'Badger_Gun']] : []), ['kodiak', 'Kodiak_Hull', 'Kodiak_Turret', 'Kodiak_Gun'], ['bastion', 'Bastion_Hull', 'Bastion_Turret', 'Bastion_Gun'], ['lancer', 'Lancer_Hull', 'Lancer_Turret', 'Lancer_Gun'], ['ranger', 'Ranger_Hull', 'Ranger_Top'], ['hmg50', 'Willys_Gun']] : [['tiger', 'Tiger_Hull', 'Tiger_Turret', 'Tiger_Gun'], ['sherman', 'Sherman_Hull', 'Sherman_Turret', 'Sherman_Gun'], ['kubel', 'Kubel_Hull'], ['willys', 'Willys_Hull'], ['mg34', 'Kubel_Gun'], ['browning_50', 'Willys_Gun']])) {
    const g = { group: new THREE.Group() }, small = n[0].endsWith('_Gun'); for (const k of small ? n : [...n, ...[...cars.scene.children, ...(MODERN ? today.scene.children : []), ...(gulf ? gulf.scene.children : [])].map((o) => o.name).filter((k) => k.startsWith(n[0].replace('Hull', 'W')))]) { const o = part(k); if (small) o.position.set(0, 0, 0); g.group.add(o); } icon(g); url[id] = g.icon.toDataURL();
  } for (const v of fleet0) { const g = { group: new THREE.Group() }, take1 = (n, p) => { const o = (air.scene.getObjectByName(n) || today.scene.getObjectByName(n) || gulf?.scene.getObjectByName(n))?.clone(); if (!o) return; o.position.copy(p); g.group.add(o); }; take1(`${v.model}_Hull`, V()); if (v.still) { take1(`${v.model}_Turret`, v.ring); take1(`${v.model}_Gun`, V(0, 1.3, 0)); } else { for (const p of v.jet || v.heli ? [] : v.engines) take1(`${v.model}_Prop`, p); if (v.rotor) take1(`${v.model}_Rotor`, v.rotor); } icon(g); url[v.id] = g.icon.toDataURL(); if (v.guns) url[v.guns] = url[v.id]; else url[v.seats[0].arm] = url[v.id]; }
  for (const K of Object.values(KINDS)) if (K.boat && MAP.naval && !!K.root === !!MAP.desert) { const g = { group: boatModel(K) }; icon(g); url[K.id] = g.icon.toDataURL(); url.torpedo ||= url[K.id]; }
  if (MODERN) { for (const t of [0, 1]) for (const k of ['kodiak', 'lancer', 'ranger', 'bastion', 'badger']) url[`${k}_${t}`] = url[k]; Object.assign(url, { kodiak120: url.kodiak, ac30: url.lancer, twin35: url.bastion, coax762: url.hmg50, mini: url.wasp_0, chin30: url.hornet_0, gau25: url.viper, spear: url.sovereign_0, cruise: url.sovereign_0, navy127: url.sovereign_0, ciws: url.sovereign_0, navy76: url.corvette_0, mirv: url.typhoon_0, twin30: url.corvette_0, mortar120: url.corvette_0, lance: url.badger, ac40: url.badger, pike: url.reaper_0 }); }
  Object.assign(url, { bk37: url.stuka, hvar: url.thunderbolt, mg81: url.heinkel, kwk36: url.tiger, m3: url.sherman, browning_30: url.browning_50 });
  const { round, makeProps } = makeRounds(shells, items), fx = new FX(scene, atlas, { brass: round('ShellBrass', true), shotgun: round('ShellShotgun', true) }, audio), world = new WarWorld(scene, map, fx, audio, items, makeProps), mood = new Mood(scene, renderer, world.arena, fx, audio);
  if (map.towers) {                                                     // towers: chips and dust when hit, smoke when hurt, and the fall
    const P = fx.P, SM = () => 5 + ((Math.random() * 3) | 0), edge = (T, out = 0) => { const a = rand(0, 6.28), c = Math.cos(T.yaw), s = Math.sin(T.yaw), u = Math.cos(a) * (T.w / 2 + out), v = Math.sin(a) * (T.d / 2 + out); return V(T.x + u * c + v * s, T.y, T.z - u * s + v * c); };
    audio.city = true; map.towers.on = {
      peck: (T, p) => { if (Math.random() < 0.3) world.walls.rubble.add('rock', p.clone(), V(rand(-2, 2), rand(0, 3), rand(-2, 2)), rand(0.03, 0.09), [0.5, 0.66, 0.74]); if (Math.random() < 0.04) audio.play('glass_break', { at: p, vol: 0.45 }); },
      chip: (T, p, n) => { if (n > 25) { audio.play('glass_break', { at: p, vol: Math.min(1, 0.4 + n / 300) }); for (let i = 0; i < Math.min(16, n / 12); i++) world.walls.rubble.add('rock', p.clone(), V(rand(-5, 5), rand(1, 6), rand(-5, 5)), rand(0.04, 0.12), [0.5, 0.66, 0.74]); } const dx = p.x - T.x, dz = p.z - T.z, l = Math.hypot(dx, dz) || 1; for (let i = 0; i < Math.min(14, 3 + n / 30); i++) world.walls.rubble.add('rock', p.clone(), V((dx / l) * rand(2, 7) + rand(-2, 2), rand(0, 5), (dz / l) * rand(2, 7) + rand(-2, 2)), rand(0.06, 0.22), [0.32, 0.31, 0.29]); for (let i = 0; i < 5; i++) P.add({ p: p.clone(), v: V(rand(-2, 2), rand(-0.5, 1.5), rand(-2, 2)), life: rand(1.5, 3), size: [1, rand(3, 5)], col: [0.55, 0.52, 0.48], alpha: 0.35, spr: SM(), drag: 1.6, fadeIn: 0.05, spin: rand(-0.5, 0.5) }); },
      smoke: (T) => { const p = edge(T, 0.3); p.y += rand(0.35, 0.85) * T.h; P.add({ p, v: V(rand(-0.4, 0.4), rand(1.2, 2.4), rand(-0.4, 0.4)), life: rand(5, 9), size: [2, rand(6, 10)], col: [0.16, 0.15, 0.15], alpha: 0.3, spr: SM(), drag: 0.4, fadeIn: 0.4, spin: rand(-0.3, 0.3) }); if (T.hp < T.max * 0.3 && Math.random() < 0.3) P.add({ p: p.clone(), life: 0.4, size: [1.6, 2.6], col: [4, 1.8, 0.5], spr: 18, add: 1 }); },
      start: (T) => { audio.play('tower_collapse', { at: V(T.x, T.y + 10, T.z) }); const me = world.eyes[0]; fx.shake = Math.min(1.4, fx.shake + 220 / (Math.hypot(me.x - T.x, me.z - T.z) + 60)); },
      dust: (T, t, dt) => {
        const top = Math.max(2, T.h * (1 - Math.min(1, t / 6.5))); let n = dt * (t < 7 ? 34 : 0); while (n-- > Math.random()) { const p = edge(T, rand(-1, 2)); p.y += rand(0, 4); const o = V(p.x - T.x, 0, p.z - T.z).normalize(); P.add({ p, v: o.multiplyScalar(rand(4, 13)).add(V(0, rand(0.5, 3.5), 0)), life: rand(5, 10), size: [rand(3, 6), rand(11, 20)], col: [0.52, 0.5, 0.46], alpha: 0.42, spr: SM(), drag: 0.85, fadeIn: 0.25, spin: rand(-0.3, 0.3) }); }
        if (t < 5.5) { let k = dt * 12; while (k-- > Math.random()) { const p = edge(T, 0.5); p.y += rand(0.2, 1) * top; world.walls.rubble.add('rock', p, V(rand(-3, 3), rand(-2, 1), rand(-3, 3)), rand(0.08, 0.26), [0.27, 0.26, 0.24]); } if (Math.random() < dt * 8) { const p = V(T.x + rand(-T.w, T.w) * 0.4, T.y + top, T.z + rand(-T.d, T.d) * 0.4); P.add({ p, v: V(rand(-2, 2), rand(1, 4), rand(-2, 2)), life: rand(4, 8), size: [4, rand(10, 16)], col: [0.5, 0.48, 0.44], alpha: 0.38, spr: SM(), drag: 0.7, fadeIn: 0.2 }); } }
      },
      crush: (T) => world.crush(T),
    };
  }
  // Pushed things: whoever stands where a car comes sliding gets hit, a lamp post it takes down breaks, metal on metal is heard.
  map.solids.kick = (P, x, z) => map.props.kick(P, x, z);
  Object.assign(map.props.on, { hit: (P, sp) => world.ran(P, sp), smash: (Q, K, P) => world.shatter(Q, K, V(P.x, P.y, P.z)), bang: (P, k) => audio.play('impact_metal', { at: P, vol: Math.min(1, 0.2 + k / 12) }) });
  for (const s of mood.spots) s.l.visible = s.l.castShadow = false; mood.flashlight.visible = mood.flashlight.castShadow = false;                     // nobody carries a torch here, and every lamp costs time
  if (MAP.snow) { map.snow = new Snow(renderer, map, fx); scene.add(mood.weather.flurry()); const boom = fx.explode.bind(fx); fx.explode = (p, size) => { boom(p, size); map.snow.blast(p, size); }; }
  if (map.desert) { map.desert.fx = fx; map.desert.mood = () => mood.name; }
  const A = Air.uniforms; A.land.value.set(HX, HZ); A.eye.value.w = 0; for (const l of A.lit.value) l.w = 0; mood.go('field', 0);
  const body = (skin) => { const c = new Character(men); c.setSkin(skin); scene.add(c.root); warm(c.root); return c; };

  // `net` is set when this window joined somebody else's war (src/net/guest.js).
  // Bodies are few and the war is big: whoever is close to you gets one. Guns are handed out the same way.
  const rack = {}, take = (id) => { const g = (rack[id] ||= []).pop(); if (g) return g; const n = id === 'knife' || id === KNIVES[0].id ? blade(KNIVES[0]) : gunOf(id); scene.add(n.group); n.group.visible = false; return n; }, spare = take(GUNS[0].id), nobody = () => { const f = new Fighter(world, body(0), [spare]); f.hide(); return f; }, bot = () => { const f = nobody(); f.brain = net ? new Puppet(net) : new Brain(null); made++; return f; }; let made = 0, net = null; const pool = [...Array(BODIES)].map(bot), guests = [], rest = [];
  const me = new Fighter(world, body(1), [mine[GUNS[0].id]]), player = new WarPlayer(world, me, camera); me.hide(); let corpses = [], garage = null;
  const seat = V(), match = new Match(map, PLACES, BASES, {
    /** Is this place on your screen? Whoever you cannot possibly see does not shoot at you either. */
    onScreen: (p, pad = 1.02) => { const q = seat.copy(p).project(camera); return Math.abs(q.x) < pad && Math.abs(q.y) < pad; },
    clear: (s, e) => map.solids.clear(s.chest, e.chest, true), sees: (e, p) => { const g = of(e); return !g || (g === war ? Math.hypot(p.x - world.eyes[0].x, p.z - world.eyes[0].z) < 16 || match.on.onScreen(p) : g.sees(p)); }, homeward: (s, p) => war.homeward(s, p), free: (s) => strip(s), body: (s) => lend(s), pass: (s) => buried(s), revive: (s, by) => risen(s, by),
    spawn: (s) => { const p = of(s); if (p) p.hands.enter(s, arms(p, s)); },
    shot: (s, e, D) => { const from = V().copy(s.chest), to = e.chest.clone(), l = from.distanceTo(to), k = (0.022 + 0.04 * (1 - s.skill)) * l * (e.human ? 1.5 : 1) + 0.1; from.x += (to.x - from.x) / l * 0.6; from.z += (to.z - from.z) / l * 0.6; s.want = to.add(V(rand(-k, k), rand(-k, k) * 0.45, rand(-k, k))); const d = to.clone().sub(from).normalize(); world.fly(s, from, from, d, D); fx.muzzle(from, d, D, s.vel); audio.shot(D.id, from); },
    kill: (s, by, cause) => { if (s.f && s.f.pos.distanceTo(me.pos) < 30) audio.play('prone_drop', { at: s === hud.me ? null : s.f.pos }); hud.sheet.fight(s); for (const p of people()) p.hud.feed(by, s, cause); const P = of(by), Q = of(s); if (P && s !== by) { (P.tally[s.id + s.team * 99] ||= [0, 0])[0]++; P.hud.note(`${s.name} down`, `${{ head: 'Headshot', back: 'Silent kill', blast: 'Explosion' }[cause.zone] || 'Killed'}, ${Math.round(Math.hypot(s.pos.x - by.pos.x, s.pos.z - by.pos.z))} m`); } if (Q) { Q.lastBy = by && by !== s ? by : null; Q.lastGun = gunOfId(cause.id)?.name || armName(cause.id) || (cause.zone === 'blast' ? 'grenade' : 'knife'); Q.calling = false; const foe = Q.lastBy, T = foe && (Q.tally[foe.id + foe.team * 99] ||= [0, 0]); if (T) T[1]++; Q.death = { foe, own: by === s, cause, gun: Q.lastGun, far: foe ? Math.hypot(s.pos.x - foe.pos.x, s.pos.z - foe.pos.z) : 0, tally: T, kills: Math.max(0, s.kills - (s.k0 || 0)), score: Math.max(0, s.score - (s.p0 || 0)), time: match.now - s.born }; } else if (s.state === 'down' && s.squad.men.some((m) => m.human)) war.say(s, pick(['I am hit!', 'Medic!', 'Help me, over here!'])); },
    flag: (f, was, by) => { for (const p of people()) { const T = p.s.team; if (f.owner === T) { p.hud.banner(`${f.name} is ours`, '', 2.6); p.audio.play('flag_ours'); if (f.men.includes(p.s)) p.hud.note('Flag taken', '+200'); } else if (f.owner === 1 - T) { p.hud.banner(`We lost ${f.name}`, '', 2.6); p.audio.play('flag_lost'); } } },
    cornered: (t) => { for (const p of people()) { const we = t === p.s.team; p.hud.banner(we ? 'We hold nothing' : 'They hold nothing', we ? 'Take a flag back within 30 seconds' : 'Keep every flag for 30 seconds to win', 4); p.audio.play('whistle'); } if (!hud.me) audio.play('whistle'); },
    /** The round is over and the votes are in: true when it goes on somewhere else. */
    next: () => { if (vote.won === null || vote.won === HERE) return false; if (!vote.gone) { vote.gone = true; const c = CHOICES[vote.won], s = hud.me; server.move(c.q); pause(); leave({ ...ticket(s), round: match.round, host: box?.door ? { code: box.code, key: box.key } : null }); $('#load').hidden = false; status.textContent = `Going to ${c.name}`; setTimeout(() => go(c.q), server.all.length ? 700 : 60); } return true; },
    over: (team) => { vote.open(); for (const p of people()) p.audio.play(team === p.s.team ? 'flag_ours' : 'flag_lost'); },
    start: (n) => { vote.close(); for (const c of corpses) home(c.f); corpses = []; for (const p of people()) if (p.s.f) lay(p); for (const g of guests) { g.tally = {}; g.gone = g.wait = 0; g.death = g.lastBy = null; g.out = true; } world.clear(); garage?.clear(); if (n > 1) { mood.go(ROUNDS[(n - 1) % ROUNDS.length], 2); audio.play('whistle'); } if (mode === 'play') toMap(0); war.wait = 0; war.lastBy = null; war.tally = {}; },
  });
  for (const f of match.flags) { const o = map.field.open(f.x + (f.stand?.[0] || 0), f.z + (f.stand?.[1] || 0), 14) || f; f.px = o.x; f.pz = o.z; f.y = terrain.at(o.x, o.z); } const poles = new Poles(scene, match.flags, (x, z) => terrain.at(x, z)); world.soldiers = match.all; match.scout(); const fleet = new Fleet(match, map, {}, sky); fleet.scout(); world.motors = fleet.list; world.planes = fleet.list.filter((v) => v.K.air); world.rider = () => hud.me?.ride?.pos;
  garage = new Garage({ scene, files: gulf ? [cars, today, air, gulf] : MODERN ? [cars, today, air] : [cars, air], make: bodyOf, camera, mine: () => hud.me?.ride, fleet, map, fx, audio, body: () => body(0), take: (id) => take(id), give: (g) => { g.group.visible = false; (rack[g.def.id] ||= []).push(g); } }); const over = new Sky({ scene, garage, fleet, world, match, map }), trails = new Trails(scene, fleet, fx);
  const picture = drawMap(map, 2), input = new Input(renderer.domElement), hud = new WarHUD(match, { url, items: icons }, input);
  const FLAG = 'W full ahead, S astern, A and D the rudder. Left button: the guns. Right button: a guided missile, it locks onto the vehicle you point at. ', TOLD = { sovereign: FLAG + 'G: the target view from high above: pick an enemy, 1 missile, 2 a missile you fly yourself with the pointer, 3 and 4 mortar. The two round turrets shoot down missiles and planes by themselves', corvette: FLAG + 'G: the target view from high above: pick an enemy, 1 missile, 2 to 4 mortar. The aft guns are good against planes', typhoon: 'G: the target view. 1 missiles, 2 the Leviathan, one giant missile that splits into nine warheads. C dives, and under water you are faster and nobody sees you. Right button: a missile. F: a torpedo' };
  const FLY = { carpet: 'A stealth bomber: missiles cannot lock on until you are close. Hold the right button or G for heavy bombs: they steer to your pointer, onto tanks and ships too, when the cross is near it. V throws flares', bombs: 'It flies to your pointer. Left button: cannon, right button: a missile that follows what it is locked on, G drops a bomb on the cross, V throws flares, Space dives', reaper: 'W, A, S and D fly it, it turns to your pointer. Left button: chin gun, right button: a guided missile, point near a tank or a ship. Space flies low, G throws flares, L lands it', heli: 'W, A, S and D fly it, it turns to your pointer. Left button: chin gun, right button: rockets, Space flies low, G throws flares, L lands it', jet: 'It flies to your pointer. Left button: cannon, right button: a missile that follows the plane in front of you, Space dives, G throws flares', fighter: 'It flies to your pointer. Left button shoots, right button rolls out of a hail of bullets, G drops its bomb, Space dives', attack: 'It flies to your pointer. Left button shoots, right button fires the heavy weapon, G drops the bomb on the cross', bomber: 'It flies to your pointer. Hold the right button to drop bombs on the cross. 2 and 3 are the gunners' };
  const lesson = (v) => { if (v.K.air || v.K.still) { const k = v.K.chute ? 'chute' : v.K.stealth ? 'carpet' : v.K.jet && v.K.bomb ? 'bombs' : /reaper/.test(v.K.id) ? 'reaper' : v.K.heli ? 'heli' : v.K.jet ? 'jet' : v.K.job || 'flak', t = (war.taught ||= {}); hud.banner(v.K.name, t[k] ? '' : v.K.chute ? 'W, A, S and D steer it. You can shoot on the way down' : v.K.still ? 'Point near a plane, the gun aims ahead of it' : FLY[k], t[k] ? 1.6 : 6); t[k] = true; return; } if (v.K.boat) { const t = (war.taught ||= {}), k = v.K.root || v.K.model, how = TOLD[v.K.root] || 'W full ahead, S astern, A and D the rudder, Space stops her. ' + (v.K.beach ? 'Run her up a beach: the ramp drops and the squad jumps out. Left button fires the bow gun when nobody mans it' : v.K.dive ? 'Left button: the deck gun at the pointer. Right button or F: torpedo. C dives; under water only torpedoes reach you' : 'Left button: both turrets fire at the pointer. Right button or F: a torpedo straight ahead. Stop and press G: the mortar'); hud.banner(v.K.name, t[k] ? '' : how, t[k] ? 1.8 : 7); t[k] = true; return; } const k = v.coax?.D.guided ? 'badger' : v.K.tank ? 'tank' : 'jeep', seen = (war.taught ||= {}); hud.banner(v.K.name, seen[k] ? '' : k === 'badger' ? 'W drives forward, A and D turn. Left button: the 40 mm gun. Right button: a guided missile, it follows the vehicle or aircraft you point at. It swims: drive straight into the sea. G: smoke' : v.K.aa ? 'W drives, A and D turn. Point near a helicopter or a jet: the guns aim ahead of it. Left button fires' : v.K.tank ? 'W drives forward, A and D turn, the mouse moves the turret. Left button fires the cannon, right button the machine gun' : 'W drives forward, A and D steer, S goes back. Press 2 for the machine gun, E to get out', seen[k] ? 1.8 : 6); seen[k] = true; };
  // In and out of a vehicle: your body is put away while you are on board and comes back with the same ammunition.
  const mount = (s, v, on) => {
    const p = of(s); if (!p) return; const me = p.f; if (on) { me.kept = me.guns.map((g) => g.ammo); lay(p); p.hud.ride(v); p.hands.sit(); if (p === war && mode === 'play') lesson(v); return; }
    p.hud.ride(null); me.reset(s.pos.x, s.pos.z, s.yaw); me.guns.forEach((g, i) => { g.ammo = me.kept[i]; if (g.def.projectile) g.loaded = g.ammo > 0; }); me.hp = Math.max(1, s.hp); me.relax = 0; me.vel.copy(v.vel).multiplyScalar(0.3); s.f = me; if (!world.fighters.includes(me)) world.fighters.push(me); p.hud.weapon(p === war ? me : me.def.id); if (!s.alive) { me.cause = s.cause || {}; me.die(V(0, 0, 1), me.chest, 10, null); }
  }; fleet.on = events({ match, world, fx, audio, hud, me, garage, mount, of: (s) => of(s), people: () => people() });

  // --- bodies ------------------------------------------------------------------------------------------------------------
  const home = (f) => { f.hide(); if (f.gun !== spare) { for (const g of f.guns) { g.group.visible = false; (rack[g.def.id] ||= []).push(g); } f.guns = [spare]; f.idx = 0; f.hands.gun = spare; } f.s = null; world.fighters = world.fighters.filter((o) => o !== f); pool.push(f); };
  const wear = (f, s) => { f.char.setSkin(s.team); const g = take(CLASSES[s.cls].gun[s.team]); f.guns = s.rockets > 0 ? [g, take(launcherOf(s).id)] : [g]; for (const o of f.guns) o.group.visible = false; f.idx = f.prev = 0; f.team = s.team; f.s = s; g.reserve = g.def.spare * 3; f.hands.gun = g; f.reset(s.pos.x, s.pos.z, s.yaw); g.ammo = Math.ceil(g.def.mag * rand(0.4, 1)); if (f.guns[1]) f.guns[1].reserve = s.rockets - 1; f.hp = s.hp; f.relax = 0; f.vel.copy(s.vel); f.spreadMul = 0.8; f.calm = 0; f.hurtMul = 1; };
  const lend = (s) => { if (war.quiet) return false; if (!pool.length && corpses.length) { corpses.sort((a, b) => a.t - b.t); home(corpses.shift().f); } const f = pool.pop() || (made < BODIES + MORE * guests.length && bot()); if (!f) return false; wear(f, s); s.f = f; world.fighters.push(f); f.brain.war = war; f.brain.start(s, f); brains.push(f.brain); return true; };
  const strip = (s) => { const f = s.f; if (!f || f.human) return; s.pos.copy(f.pos); s.hp = f.hp; f.brain.stop(); brains.splice(brains.indexOf(f.brain), 1); s.f = null; home(f); };
  const buried = (s) => { const f = s.f; if (f && !s.ride) world.loot(s, f.ragdoll?.p.H.x || f.pos); const p = of(s); if (p) { p.gone = LAST; p.dead = 0; p.hud.ride(null); p.hud.killed(p.death); return; } if (!f) return; f.brain.stop(); const i = brains.indexOf(f.brain); if (i >= 0) brains.splice(i, 1); s.f = null; f.s = null; corpses.push({ f, t: 14 }); };
  const risen = (s, by, quiet = false) => {
    const f = s.f, q = of(s); of(by)?.hud.note(`${s.name} is back on their feet`, '+100'); if (q && !quiet) { q.hud.note(by ? `${by.name} got you back up` : 'Back on your feet', 'Only once per life', 3.5); q.audio.play('heal'); } if (!f) return; const p = f.ragdoll ? f.ragdoll.p.H.x : s.pos, keep = f.guns.map((g) => [g.ammo, g.reserve]), yaw = f.yaw, at = map.field.open(p.x, p.z, 4) || p; f.reset(at.x, at.z, yaw); f.guns.forEach((g, i) => { g.ammo = keep[i][0]; g.reserve = keep[i][1]; }); f.hp = s.hp; f.relax = 0; f.char.crouch = 1; f.perform('rise'); audio.play('revive', { at: s === hud.me ? null : f.pos }); s.pos.copy(f.pos); if (q) q.hands.crouch = true; else f.brain.start(s, f);
  };
  const brains = [];

  // --- people ------------------------------------------------------------------------------------------------------------
  // You are the first of them: `war` holds what belongs to you. The others are guests (people.js), with the same fields.
  const people = () => (hud.me ? [war, ...guests] : guests), of = (s) => (s?.human ? people().find((p) => p.s === s) : null), lay = (p) => { p.f.hide(); world.fighters = world.fighters.filter((f) => f !== p.f); p.s.f = null; };
  const shelve = (f) => { for (const g of f.guns) if (g !== spare && g !== f.knife) { g.group.visible = false; (rack[g.def.id] ||= []).push(g); } f.guns = [spare]; f.idx = 0; f.hands.gun = spare; };
  /** The guns of a class. Yours are always the same ones, a guest gets theirs from the rack. */
  const arms = (p, s) => { const ids = [CLASSES[s.cls].gun[s.team], ARMIES[s.team].side, launcherOf(s).id]; if (p === war) return [...ids.map((id) => mine[id]), knife]; const f = p.f; shelve(f); if (!f.knife) { f.knife = blade(KNIVES[0]); scene.add(f.knife.group); } return [...ids.map(take), f.knife]; };
  /** Into the war at a place from `match.spawns`. */
  const land = (p, at) => { const { s, f } = p; world.fighters = world.fighters.filter((o) => o !== f); f.char.setSkin(s.team); world.fighters.push(f); match.spawn(s, at); s.k0 = s.kills; s.p0 = s.score; p.out = false; };
  /** Somebody new takes over a bot. They choose where to start with `land(guest, place)`. */
  const invite = (name, team, squad = null) => { const s = match.join(team, squad, name); if (!s) return null; const g = new Guest(world, name, rest.pop() || nobody()); g.s = s; g.out = true; guests.push(g); return g; };
  const dismiss = (g) => { const i = guests.indexOf(g); if (i < 0) return; const s = g.s; if (s.ride) s.ride.drop(s); lay(g); shelve(g.f); g.f.s = null; guests.splice(i, 1); rest.push(g.f); match.leave(s); };
  const guestFrame = (g, dt) => {
    const s = g.s, I = g.input; g.wait -= dt; if (g.out) { I.flush(); return; } g.update(dt, war); if (s.state === 'down') { if (I.held('Space') && (g.quit = (g.quit || 0) + dt) > 0.7) match.pass(s); } else g.quit = 0; I.flush();
    if (g.gone > 0) { g.dead += dt; if ((g.gone -= dt) <= 0 && !match.over) { lay(g); g.out = true; g.wait = Math.max(0, 6.3 - g.dead); } }
  };

  // --- what everybody can ask for ----------------------------------------------------------------------------------------
  const war = { tally: {}, dead: 0, gone: 0, f: me, hands: player, hud, audio, guests, of, get s() { return hud.me; },
    match, world, map, fleet, player, input, camera, picture, brains, way: null, spotted: new Map(), voices: [], seen: new Set(), budget: 0, mercy: 1.1, wait: 0, calling: false, quiet: true, lastBy: null, lastGun: '', W: 0, H: 0,
    /** The way to a person: worked out around them, and by way of the nearest flag from further off. */
    homeward(s, p) { let h = s.home; if (!h || (match.now - h.t > 1.5 && Math.hypot(h.x - s.pos.x, h.z - s.pos.z) > 5)) { const o = map.field.open(s.pos.x, s.pos.z, 6); if (o) h = s.home = { x: o.x, z: o.z, t: match.now, flow: map.field.flow(o.x, o.z, 800) }; } if (!h) return null; if (map.field.far(h.flow, p.x, p.z) < 5000) return h.flow; let b = null, bd = 1e9; for (const f of match.flags) { const d = map.field.far(f.flow, s.pos.x, s.pos.z); if (d < bd) { bd = d; b = f; } } return b.flow; },
    say(s, words) { for (const g of guests) if (g.s.squad === s.squad) g.hud.say(s.name, words, s.team); if (!hud.me || s.team !== hud.me.team) return; const near = Math.hypot(s.pos.x - me.pos.x, s.pos.z - me.pos.z) < 24; if (s.squad === hud.me.squad) hud.say(s.name, words, s.team); if (near) { const v = this.voices.find((q) => q.s === s); if (v) Object.assign(v, { text: words, t: 2.4 }); else this.voices.push({ s, text: words, t: 2.4 }); } },
    give(s, kind, to) { world.put(kind, V((to.pos.x + s.pos.x) / 2, 0, (to.pos.z + s.pos.z) / 2), s.team); },
    known(e) { return this.spotted.get(e) > match.now || this.seen.has(e) || world.lit(e) || (match.now - e.fired < 1.4 && people().some((p) => p.s.team !== e.team && Math.hypot(e.pos.x - p.f.pos.x, e.pos.z - p.f.pos.z) < 95)); },
    /** A marker of your own, or none. */
    mark(p) { const old = this.way; this.way = null; if (p && !(old && Math.hypot(old.x - p.x, old.z - p.z) < 14)) { this.way = marker(this, p); if (this.way) audio.play('latch'); } },
    /** Points out whoever you aim at, so your whole army knows; on empty ground it sets a marker. */
    spot(u = this) { const { s, hands, hud } = u, e = hands.target, v = hands.mark; if (e && e.alive) { this.spotted.set(e, match.now + 9); for (const b of this.brains) if (b.s?.squad === s.squad) b.tell(e.pos, rand(0.2, 0.5)); s.score += 10; hud.note('Enemy pointed out', '+10', 1.4); const m = pick(s.squad.alive.filter((o) => o !== s)); if (m) this.say(m, pick(['I see him!', 'Got him.', 'Where? Yes, I see him!'])); } else if (v?.live) { v.seen[s.team] = match.now + 9; hud.note(`${v.K.name} pointed out`, '+10', 1.4); s.score += 10; } else if (u === this) this.mark(hands.ground); },
    /** Your squad goes to a flag, or to any spot. */
    send(p, f, u = this) {
      const { s, hud } = u, q = s.squad, m = pick(q.alive.filter((o) => o !== s)); if (f && f.owner !== s.team) { q.order = { g: f, t: 150 }; q.goal = f; q.via = null; q.style = 'push'; hud.note(`Squad, take ${f.name}`); if (m) this.say(m, pick([`Moving on ${f.name}!`, 'On our way!', 'Let us go!'])); return; }
      const o = map.field.open(...(f ? [f.x, f.z] : [p.x, p.z]), 12); if (!o) { hud.note('Nobody can get there', '', 1.4); return; } q.order = { g: f || { x: o.x, z: o.z, flow: map.field.flow(o.x, o.z) }, t: 180 }; q.goal = q.order.g; q.via = null; q.style = 'hold'; hud.note(f ? `Squad, hold ${f.name}` : 'Squad, go there'); if (m) this.say(m, pick(['Going there now.', 'On our way!', 'Understood.']));
    },
    /** T, then a number. */
    order(i, u = this) {
      const { s, hud, f: me } = u, q = s.squad, kind = ORDERS[i][1]; u.calling = false; const mate = () => pick(q.alive.filter((m) => m !== s)), G = u.hands.ground;
      if (kind === 'attack') { const f = match.flags.filter((o) => o.owner !== s.team).sort((a, b) => Math.hypot(a.x - G.x, a.z - G.z) - Math.hypot(b.x - G.x, b.z - G.z))[0]; if (f) this.send(null, f, u); }
      else if (kind === 'hold') { const o = map.field.open(me.pos.x, me.pos.z, 6) || me.pos; q.order = { g: { x: o.x, z: o.z, flow: map.field.flow(o.x, o.z) }, t: 180 }; q.goal = q.order.g; q.via = null; q.style = 'hold'; hud.note('Squad, hold here'); const m = mate(); if (m) this.say(m, pick(['Holding here.', 'We will not move.', 'Digging in.'])); }
      else if (kind === 'follow') { q.order = q.goal = q.via = null; tactics(q).gather(); hud.note('Squad, on me'); const m = mate(); if (m) this.say(m, pick(['Right behind you.', 'With you!', 'Lead on.'])); }
      else { const cls = kind === 'medic' ? 'medic' : 'support', near = (m) => Math.hypot(m.pos.x - me.pos.x, m.pos.z - me.pos.z), m = [...q.alive.filter((o) => o.cls === cls), ...match.armies[s.team].filter((o) => o.alive && o.cls === cls && near(o) < 55)].filter((o) => o !== s && o.f).sort((a, b) => near(a) - near(b))[0]; hud.note(kind === 'medic' ? 'You called for a medic' : 'You called for ammunition'); if (!m) { hud.say('Nobody', kind === 'medic' ? 'No medic close by.' : 'No support soldier close by.', s.team); return; } m.errand = { who: s, kind: kind === 'medic' ? 'bandages' : 'ammo', until: match.now + 25 }; this.say(m, pick(['Coming to you!', 'On my way!', 'One moment!'])); }
    },
  };
  /** Bots around a person move with them; every squad with people in it has its own plan. */
  const tactics = (q) => (q.tactics ||= new Tactics(war, q));
  world.hooks = {
    hit: (p, n, zone, dead, soaked, by) => { const q = of(by?.s || by); if (!q) return; q.hud.hit(zone, dead); q.audio.play(zone === 'head' || zone === 'back' ? 'headshot' : 'hit_marker'); if (q === war && world.hitBy !== match.now) world.hitBy = match.now; },
    death: (f, by) => { if (f.s) match.kill(f.s, by?.s || (by?.match ? by : null), f.cause || {}); },
    struck: (s, n, by, cause) => match.hurt(s, n, by?.s || (by?.match ? by : null), cause),
    kit: (k, dt) => {
      if (k.loot) {
        for (const f of world.fighters) {
          if (f.dead || !f.s || k.t <= 0 || Math.hypot(f.pos.x - k.p.x, f.pos.z - k.p.z) > 1.5) continue; const you = of(f.s), s = f.s, c = CLASSES[s.cls];
          if (k.kind === 'health') { if (f.hp > f.max - 8) continue; f.hp = Math.min(f.max, f.hp + 45); s.hp = f.hp; if (you) { you.hud.note('Bandages', '+45 health', 1.4); you.audio.play('heal'); } }
          else if (k.kind === 'nades') { if (you ? you.hands.bag.frag >= c.frags + 1 : s.frags >= c.frags) continue; if (you) { you.hands.bag.frag++; you.hud.note('Grenade', '+1', 1.4); you.audio.play('pickup'); } else s.frags++; }
          else if (you) { if (f.guns.every((g) => g.reserve >= most(g, s))) continue; for (const g of f.guns) if (g.def.spare) g.reserve = Math.min(most(g, s), g.reserve + Math.ceil(g.def.spare * 0.35)); you.hud.note('Ammunition', '', 1.4); you.audio.play('pickup'); }
          else { if (f.gun.reserve > f.def.spare) continue; f.gun.reserve = f.def.spare * 3; }
          k.t = 0; return;
        } return;
      }
      for (const f of world.fighters) { if (f.dead || f.team !== k.team || Math.hypot(f.pos.x - k.p.x, f.pos.z - k.p.z) > 3.4) continue; if (k.kind === 'bandages') { if (f.hp < f.max) { f.hp = Math.min(f.max, f.hp + 24 * dt); if (f.human && Math.random() < dt * 2) of(f.s)?.audio.play('heal', { vol: 0.6 }); } } else if (f.human) { const p = of(f.s), N = p.nextFill ?? 0; if (N < match.now && !p.hands.full) { p.nextFill = match.now + 1; p.hands.load(0.2); p.audio.play('mag_in'); p.hud.note('Filling up', '', 1); } } else f.gun.reserve = f.def.spare * 3; } },
  };
  me.onHurt = (n, dir, by) => { hud.hurt(dir, n); audio.play('hurt'); fx.shake = Math.min(0.9, fx.shake + n / 60); if (hud.me) hud.me.hot = match.now; };

  // --- the picture ---------------------------------------------------------------------------------------------------------
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(4, 4) })); composer.addPass(new RenderPass(scene, camera)); const heat = new HeatPass(scene, camera), thermal = new Thermal(heat, A), lasers = new Lasers(scene, map.solids); if (MODERN) composer.addPass(heat); lasers.visible = MODERN; const model = new Diorama(renderer, map), table = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 })); table.addPass(new RenderPass(model.scene, model.cam)); table.addPass(new OutputPass()); composer.addPass(new AirPass(camera)); composer.addPass(new Glow(new THREE.Vector2(4, 4), 0.45, 0.42, 1.05)); composer.addPass(new OutputPass());
  composer.renderTarget1.samples = 0; composer.renderTarget1.depthTexture = null; composer.renderTarget1.depthBuffer = false; let PR = 0; const pace = new Pace(), gfx = new Picture(renderer), look = () => { const L = gfx.level; sharpen(composer, L.samples); mood.detail(L.shadow, L.every); pace.value = 1; pace.times.length = 0; war.W = 0; }; const resize = () => { const w = innerWidth, h = innerHeight, pr = Math.min(devicePixelRatio, 1.75, Math.sqrt(gfx.level.pixels / Math.max(1, w * h))) * pace.value; if (!w || !h || (w === war.W && h === war.H && pr === PR)) return; war.W = w; war.H = h; PR = pr; renderer.setPixelRatio(pr); renderer.setSize(w, h, false); { const c = renderer.domElement; composer.setPixelRatio(1); composer.setSize(c.width, c.height); } table.setPixelRatio(pr); table.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); }; addEventListener('resize', resize); gfx.changed = look; look(); resize(); $('#picture').replaceChildren(...gfx.rows());
  // How far from the middle of the screen the corners are, on the ground. Everything that comes and goes does so outside of that.
  // `mid` is the point on the ground in the middle of the screen: from a plane that is far ahead of the plane itself.
  const corner = V(), mid = V(), seen = (at) => { const gy = Math.min(at.y - 0.9, Math.max(0, terrain.at(at.x, at.z))); mid.copy(at).sub(camera.position).normalize(); mid.multiplyScalar(mid.y < -0.2 ? (at.y - 0.9 - gy) / -mid.y : 0).add(at); let far = 0; for (const x of [-1, 1]) for (const y of [-1, 1]) { corner.set(x, y, 0.5).unproject(camera).sub(camera.position).normalize(); if (corner.y > -0.12) return 400; const t = (gy - 2 - camera.position.y) / corner.y; far = Math.max(far, Math.hypot(camera.position.x + corner.x * t - mid.x, camera.position.z + corner.z * t - mid.z)); } return Math.min(400, far); }, SUNS = [74, 100, 140, 200, 280, 380, 500]; let sunK = 0;
  const shade = (far) => { while (sunK < SUNS.length - 1 && SUNS[sunK] < far * 2) sunK++; while (sunK > 0 && SUNS[sunK - 1] * 0.85 > far * 2) sunK--; mood.widen(SUNS[sunK]); };
  audio.listener.right = V(TO_CAM.z, 0, -TO_CAM.x).normalize();
  // What stands between your ears and a sound: houses and high walls, not trees, not vehicles. From the air you hear everything.
  audio.blocked = (p) => { const r = hud.me?.ride, a = me.pos, S = map.solids; if (mode !== 'play' || r?.K.air) return false; const dx = p.x - a.x, dy = (p.y || 0) + 1 - a.y - 2.2, dz = p.z - a.z, l = Math.hypot(dx, dy, dz); if (l < 3) return false; S.skip = r || null; const h = S.ray(a.x, a.y + 2.2, a.z, dx / l, dy / l, dz / l, l - 1.2); S.skip = null; return !!h && !h.box.vehicle && h.box.tag !== 'tree'; };
  let earT = 0; const ears = (dt) => { if ((earT -= dt) > 0) return; earT = 0.3; let n = 0; const p = me.pos; if (mode === 'play' && !hud.me?.ride) for (let i = 0; i < 8; i++) { const h = map.solids.ray(p.x, p.y + 2, p.z, Math.cos(i * 0.785), 0, Math.sin(i * 0.785), 9); if (h && !h.box.vehicle && h.box.tag !== 'tree') n++; } audio.indoors(n >= 6); };

  /** Houses and trees open up in front of whoever is behind them. */
  const SEE = MAP.city ? 80 : 16;                                       // how far up towards the camera a wall can hide you: a tower is taller than a cottage
  const cut = map.foci.value.map(() => ({ f: null, w: 0 })), openUp = (dt) => {
    const at = player.view || player.focus, want = [...world.fighters, ...(hud.me?.ride ? [me] : [])].filter((f) => !f.dead || f === me).map((f) => [f, f === me ? -99 : Math.hypot(f.pos.x - at.x, f.pos.z - at.z) - (f.s?.squad === hud.me?.squad ? 30 : 0)]).sort((a, b) => a[1] - b[1]).slice(0, cut.length).map((q) => q[0]);
    for (const c of cut) if (c.f && !want.includes(c.f)) { c.w = damp(c.w, 0, 12, dt); if (c.w < 0.03) c.f = null; } for (const f of want) if (!cut.some((c) => c.f === f)) { const c = cut.find((q) => !q.f); if (c) { c.f = f; c.w = 0; } }
    cut.forEach((c, i) => { const F = map.foci.value[i]; if (!c.f) { F.w = 0; return; } const p = c.f.chest; if (want.includes(c.f)) { const tree = map.solids.near(p.x + TO_CAM.x * 3, p.z + TO_CAM.z * 3, 2.6).some((b) => b.tag === 'tree' && b.h > 2), on = tree || map.solids.ray(p.x, p.y - 0.6, p.z, TO_CAM.x, TO_CAM.y, TO_CAM.z, SEE, 0.3) || map.solids.ray(p.x, p.y, p.z, TO_CAM.x, TO_CAM.y, TO_CAM.z, SEE, 0.3) ? 1 : 0; c.w = damp(c.w, on, 9, dt); } F.set(p.x, p.y, p.z, c.w); });
  };

  // --- the squad in front of the ruins ---------------------------------------------------------------------------------------
  // Where the squad poses while you choose: each map can pick an open square for it.
  const STAGE = MAP.stage || { x: -25, z: -29, a: 2.62 }, stage = { men: [], k: 0, t: 0 }, show = (cls) => document.body.classList.toggle('playing', cls === 'play');
  const line = (team, squad) => {
    stage.side = squad === null ? 0 : -1.4; const gap = squad === null ? 1.15 : 0.92;
    for (const f of stage.men) home(f); stage.men = []; const men = squad === null ? match.squads[team][0].men : match.squads[team][squad].men, o = STAGE, rx = Math.cos(o.a), rz = -Math.sin(o.a), fx_ = -Math.sin(o.a), fz = -Math.cos(o.a);
    men.forEach((s, i) => { const f = pool.pop() || null; if (!f) return; const side = (i - (men.length - 1) / 2) * gap, back = Math.abs(side) * 0.28 + (i % 2) * 0.35; wear(f, { ...s, team, cls: s.cls, pos: V(o.x + rx * side - fx_ * back, 0, o.z + rz * side - fz * back), yaw: o.a + rand(-0.35, 0.35), hp: 100, vel: V() }); f.calm = 9; f.relax = 1; f.s = null; f.look = V().copy(f.aimPoint); stage.men.push(f); }); stage.k = 1;
  };
  const stageFrame = (dt) => {
    const o = STAGE, fx_ = -Math.sin(o.a), fz = -Math.cos(o.a), y = terrain.at(o.x, o.z); stage.t += dt; for (const f of stage.men) f.update(dt, { mx: 0, mz: 0, slot: -1, at: f.look }); stage.off = damp(stage.off || 0, stage.side || 0, 5, dt); const ox = -Math.cos(o.a) * stage.off, oz = Math.sin(o.a) * stage.off, a = o.a + Math.sin(stage.t * 0.13) * 0.07 + (input.x / war.W - 0.5) * -0.12; camera.fov = 34; camera.near = 0.5; camera.far = 420;
    camera.position.set(o.x + ox - Math.sin(a) * 6.6, y + 1.25, o.z + oz - Math.cos(a) * 6.6); camera.lookAt(o.x + ox - fx_, y + 1.5, o.z + oz - fz); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    for (const [u, v, r] of [[-5.5, -6, 1.2], [4.5, -9, 1.5], [8, -5, 0.8]]) { const x = o.x + Math.cos(o.a) * u - fx_ * -v, z = o.z - Math.sin(o.a) * u - fz * -v; for (let i = 0; i < 3; i++) if (Math.random() < dt * 26) fx.flame(x + rand(-r, r), z + rand(-r, r)); if (Math.random() < dt * 5) fx.P.add({ p: V(x, y + 1.5, z), v: V(0.5, rand(1, 1.8), 0.2), life: rand(3, 6), size: [1, rand(4, 6)], col: [0.16, 0.14, 0.13], alpha: 0.4, spr: 5 + ((Math.random() * 3) | 0), fadeIn: 0.2, spin: rand(-0.3, 0.3) }); if (Math.random() < dt * 14) fx.P.add({ p: V(x + rand(-1, 1), y + 1, z + rand(-1, 1)), v: V(rand(0.3, 1.4), rand(1, 3), rand(-0.4, 0.4)), life: rand(1.5, 3.5), size: [0.035, 0.015], col: [7, 2.8, 0.8], spr: 18, add: 1 }); }
    fx.boomLight.position.set(o.x - fx_ * -5, y + 2, o.z - fz * -5); fx.boomLight.intensity = Math.max(fx.boomLight.intensity, 14 * rand(0.8, 1.1));
  };

  // --- from one screen to the next ----------------------------------------------------------------------------------------------
  // pick: country and squad. land: the map you deploy from. play. pause.
  let mode = 'load', was = 'play', team = 0; const free = () => { input.active = false; input.release(); input.letGo(); show(''); }, grab = () => { audio.start(); input.active = true; input.release(); input.flush(); input.away = false; input.x = war.W / 2; input.y = war.H / 2; input.capture(); };
  const vote = new Vote(match, (i) => { audio.play('pickup'); if (net) net.say({ k: 'vote', i }); else if (hud.me) vote.cast('me', server.name || 'You', hud.me.team, i, true); }); war.vote = vote; let box = null;
  /** Who you are, for the next page; and the way there. Friends keep the code of the link in the address. */
  const ticket = (s) => (s ? { team: s.team, squad: s.squad.i, cls: s.cls } : {}), go = (q) => { location.href = `${location.pathname}${q}${/[?&]join/.test(location.search) ? (q ? '&join' : '?join') : ''}${location.hash}`; }, came = note();
  const choose = () => { mode = 'pick'; free(); war.quiet = !guests.length; if (war.quiet) for (const s of match.all) if (s.f) strip(s); mood.sky.visible = true; mood.sky.position.set(STAGE.x, 0, STAGE.z); A.home.value.set(STAGE.x, STAGE.z, 1); line(team, null); hud.table(false); hud.countries({ look: (t) => { if (t !== team || stage.men.length < match.squads[team][0].men.length) { team = t; line(t, null); } }, pick: (t) => { team = t; hud.squads(t, { look: (q) => line(t, q), pick: (q) => { leavePick(); if (net) { net.join(t, q); return; } if (hud.me) match.leave(hud.me); const s = match.join(t, q); if (!s) { choose(); return; } hud.me = s; toMap(0); }, back: choose }); }, back: () => { if (hud.me) { leavePick(); toMap(war.wait); } else location.href = './'; } }); };
  const leavePick = () => { for (const f of stage.men) home(f); stage.men = []; mood.sky.visible = false; A.home.value.z = 0; war.quiet = false; player.lens(); fx.boomLight.intensity = 0; };
  hud.big = new Solid($('#chart'), model); hud.view = new Hand();
  const mortar = new MortarSight(player, hud, audio), big = new BigMap(war, hud, { mark: (p) => war.mark(p), clear: () => war.mark(null), send: (p, f) => war.send(p, f) }, new Solid($('#sheet'), model), new Hand()), toMap = (wait) => { mode = 'land'; war.gone = 0; war.death = player.watch = null; hud.killed(null); big.show(false, input); free(); war.wait = wait; war.calling = false; hud.table(false); hud.open({ deploy: drop, change: () => choose(), cls: (c) => { hud.me.cls = c; } }); };
  world.lobbed = (p) => mortar.landed(p);
  const drop = (p) => { const s = hud.me; if (s.f) return; if (net) { net.deploy(p); return; } land(war, p); settled(p.name); };
  /** You are in: the sky comes down. */
  const settled = (name) => { const s = hud.me; hud.weapon(me); if (s.ride) player.arrive(); hud.show(''); mode = 'play'; show('play'); grab(); pace.times.length = 0; map.land.near(me.pos, 60, true); map.grass.update(me.pos, true); audio.play('pickup'); const st = match.steve; if (st && !net && st.squad === s.squad && war.met !== match.round) { war.met = match.round; setTimeout(() => st.alive && war.say(st, pick(['I am with you. Like old times.', 'Ready when you are!', 'Good to see you. Let us win this one.'])), 2500); } if (s.ride) lesson(s.ride); else if (!war.told) { war.told = true; hud.banner(name, 'The gold pin is you. T talks to your squad, scrolling moves the camera, Esc shows every key', 4.5); } else hud.banner(name, '', 1.8); };
  const pause = () => { if (mode !== 'play') return; was = mode; mode = 'pause'; audio.sweep(true); free(); menu(true); }, resume = () => { if (mode !== 'pause') return; $('#pause').hidden = true; mode = was; show('play'); const { x, y } = input; grab(); input.x = x; input.y = y; };
  // The same screen is the pause in a fight and the menu on the deploy screen; only what makes sense is offered.
  const menu = (open) => { const fight = mode === 'pause'; $('#pause').hidden = !open; $('#pause-h').textContent = fight ? 'Paused' : 'Menu'; $('#resume').textContent = fight ? 'Resume' : 'Back to the map'; $('#redeploy').hidden = !fight; $('#change').hidden = fight; };
  $('#menu').onclick = () => menu(true); $('#resume').onclick = () => (mode === 'pause' ? resume() : menu(false)); $('#change').onclick = () => { menu(false); choose(); }; $('#leave').onclick = () => { location.href = './'; }; $('#redeploy').onclick = () => { $('#pause').hidden = true; mode = 'play'; const s = hud.me; if (net) { net.give(); hud.ride(null); s.ride = null; s.state = 'dead'; } else if (s.ride) { s.ride.drop(s); s.state = 'dead'; s.deaths++; hud.ride(null); } else if (s.alive) { s.f.cause = {}; me.die(V(0, 0, 1), me.chest, 10, null); } if (s.state === 'down') match.pass(s); lay(war); war.gone = 0; toMap(5); };

  const update = (raw) => {
    const dt = raw, s = hud.me; if (!net) vote.run(dt); if (mode === 'play') vote.play(input); vote.draw(dt, mode === 'play' || mode === 'land', s?.team); if (guests.length) war.quiet = false; war.budget = 3 + guests.length * 2; world.time += 0;
    if (mode === 'play') {
      if (input.hit('KeyT') && !me.dead) war.calling = !war.calling; if (war.calling && !vote.on && input.slot >= 0 && input.slot < ORDERS.length) war.order(input.slot); if (input.hit('KeyM')) big.show(!big.open, input); const ship = s.ride;
      // The ship's mortar: stop her, press G, and the camera goes up until you see as far as the bomb flies. Then fifteen seconds to load the next.
      if (input.hit('KeyG') && ship?.mortar && ship.driver === s && !big.open) mortar.toggle(ship);
      if (input.hit('KeyN')) hud.zoom = (hud.zoom + 1) % 3; if (input.hit('KeyX') && !big.open && s.alive) war.spot(); hud.sheet.tick(dt); if (war.way && (war.way.t -= dt) < 0) { war.way.t = 0.5; follow(war.way, war, me.pos); if (Math.hypot(war.way.x - me.pos.x, war.way.z - me.pos.z) < 7 && s.alive) { war.way = null; hud.note('You are there', '', 1.2); } }
      if (s.alive && !s.ride) { const v = map.veil(me.pos.x, me.pos.z), hid = v === 2 || (v && me.crouching); player.low = hid && me.pos && match.now - (s.fired ?? -9) > 2; if (hid && !war.hid && (war.hidN = (war.hidN || 0) + 1) < 4) hud.note('Hard to see in here', 'Until you shoot or they come close', 2); war.hid = hid; }
      if (MODERN && !s?.ride && input.hit('KeyL')) { lasers.mine = !lasers.mine; hud.note(lasers.mine ? 'Laser on' : 'Laser off', lasers.mine ? 'Everybody can see where you aim' : 'Harder to spot, harder to aim', 2); audio.play('latch'); }
      if (MODERN && input.hit('KeyK')) { const t = thermal.toggle(); hud.note(t === 'empty' ? 'Thermal battery empty' : t === 'on' ? 'Thermal sight' : 'Thermal off', t === 'on' ? `${Math.round(thermal.charge)} seconds of battery` : t === 'empty' ? 'It charges again while it is off' : '', 1.6); audio.play(t === 'empty' ? 'dry_fire' : 'latch'); }
      if (big.open) big.update(dt, input); player.update(dt, input, war.W, war.H, war); mortar.update(input, s, big.open, war.W, war.H); net?.press(); big.after(input); if (s.state === 'down' && war.ask && input.held('Space') && (war.quit = (war.quit || 0) + dt) > 0.7) match.pass(s); if (!input.held('Space')) war.quit = 0; war.ask = s.state === 'down' && (war.ask || !input.held('Space'));
    }
    const at = mode === 'pick' ? V(STAGE.x, terrain.at(STAGE.x, STAGE.z), STAGE.z) : mode === 'play' ? player.view : player.focus; for (const g of [...guests]) guestFrame(g, dt); world.eyes = [at, ...(player.spy ? [me.pos] : []), ...guests.filter((g) => !g.out).map((g) => g.view)];
    for (const b of [...brains]) if (!b.f.dead) b.update(dt); for (const b of [...brains]) if (b.door) { const v = b.door; b.door = null; if (b.s.alive && b.s.f) v.board(b.s); } for (const f of world.fighters) if (f.dead && !f.human) f.update(dt, null); corpses = corpses.filter((c) => { c.t -= dt; if (c.t > 0) return true; home(c.f); return false; });
    if (!net) for (const q of new Set(match.humans.map((h) => h.squad))) tactics(q).update(dt); match.update(dt, world.eyes); world.update(dt); poles.update(dt); war.voices = war.voices.filter((v) => (v.t -= dt) > 0); war.wait -= dt; if ((war.look = (war.look || 0) - dt) < 0 && s) { war.look = 0.25; war.seen = new Set(brains.filter((b) => b.sees).map((b) => b.foe)); }
    const high = mode === 'play' && (player.flying || !!hud.me?.ride?.K.boat), up = high && player.dist > 270, far = mode === 'play' ? seen(at) : 40, mark = mode === 'play' ? mid : at, view = Math.max(52, far + 14); mood.reach = mode === 'play' ? view : 60; shade(far); crowd.on = mode === 'play'; if (mode === 'pick') stageFrame(dt); audio.listener.pos = mode === 'play' ? player.spy?.eye || me.pos : at; map.props.above(mode === 'play' ? player.dist : 0); map.update(dt, mark, mode === 'pick' ? 190 : view, mode === 'play' && player.dist > 196); garage.update(dt, at, view + Math.hypot(mark.x - at.x, mark.z - at.z)); over.update(dt, mark, view); crowd.update(dt, mark, view); trails.update(dt, mark, view); moored?.update(dt, fx, Math.hypot(at.x - MAP.ship.x, at.z - MAP.ship.z) < view + 80); ears(dt); engines(fleet, audio, at, mode === 'play' ? player : null); fx.update(dt, camera, () => null); map.snow?.update(dt, match.all, fleet.list, world.fighters, at, U.snow.value); if (mood.weather.span) mood.weather.span.value = up ? Math.max(260, player.dist * 0.62) : high ? 130 : player.dist > 80 ? 95 : 70; mood.update(dt, mark, null, null, at); if (MODERN) { if (mode !== 'play' || !s?.alive) thermal.off(); thermal.update(dt); if (thermal.died) { thermal.died = false; hud.note('Thermal battery empty', 'It charges again while it is off', 2); } lasers.update(world.fighters, me); } war.grey = mode === 'play' && s && !s.alive ? damp(war.grey || 0, s.state === 'down' ? 0.5 : 0.9, 2.6, dt) : 0; A.sat.value = mood.cur.sat * (1 - war.grey);
    if (map.skyline) { const p = me.pos, c = player.view || p, on = mode === 'play', k = me.dead ? 1 : 0.35; map.skyline.open(lerp(p.x, c.x, k), me.dead ? 1 : Math.max(0, p.y - terrain.at(p.x, p.z)), lerp(p.z, c.z, k), on ? 5 + (player.dist || 60) * 0.06 : 0); }
    if (mode === 'play') { openUp(dt); hud.update(raw, war); const O = match.over, tab = input.held('Tab'); if (tab || O) { if ((war.tab = (war.tab || 0) - dt) < 0) { war.tab = 0.4; hud.table(true, O ? (O.team === s.team ? 'Victory' : O.team < 0 ? 'A draw' : 'Defeat') : '', O ? `${O.why === 'flags' ? 'Every flag was taken' : 'Time is up'}.` : ''); } } else if (war.tab !== undefined) { war.tab = undefined; hud.table(false); } if (war.gone > 0) { war.dead += dt; const D = war.death, foe = D?.foe; player.watch = war.dead > 1.1 && foe?.alive && D.far < 120 ? foe.pos : null; if (war.dead > 0.9 && (input.hit('Space') || (input.pad && input.tap))) war.gone = dt / 2; } if (war.gone > 0 && (war.gone -= dt) <= 0 && !O) { lay(war); toMap(Math.max(0, 6.3 - war.dead)); } }
    else if (mode === 'land') hud.deployFrame(raw, war);
  };
  addEventListener('keydown', (e) => { if (e.code === 'Escape') { if (mode === 'land') menu($('#pause').hidden); else pause(); } if (e.code === 'Enter' && mode === 'land' && $('#pause').hidden) hud.go(); if (mode === 'land' && vote.on && !e.repeat && /^Digit[1-4]$/.test(e.code) && e.target.tagName !== 'INPUT') vote.choose(e.code[5] - 1); }); addEventListener('blur', pause); addEventListener('pagehide', () => { pause(); net?.say({ k: 'bye' }); }); document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => audio.start(), { once: true }); setInterval(() => { if (input.locked && !input.present) pause(); }, 250); document.addEventListener('pointerlockchange', () => { if (!input.locked || !input.present) pause(); });

  // --- online -----------------------------------------------------------------------------------------------------------------------
  // This window is the host of its war: others come in through `server.add(pipe)`. Or it looks at the war of somebody else: `visit(pipe)`.
  const server = new Host({ war, match, fleet, world, map, invite, dismiss, land, lay }), lost = (why = 'The connection is gone.') => { if (mode === 'lost') return; mode = 'lost'; free(); big.show(false, input); show(''); hud.show(''); $('#pause').hidden = true; status.textContent = why; const b = document.createElement('button'); b.textContent = 'Back to the lobby'; b.style.marginTop = '24px'; b.onclick = () => { location.href = './'; }; status.after(b); $('#load').hidden = false; };
  const begin = (name) => { const s = hud.me; war.gone = 0; war.death = null; hud.killed(null); lay(war); me.char.setSkin(s.team); world.fighters.push(me); s.k0 = s.kills; s.p0 = s.score; player.enter(s, arms(war, s)); settled(name); };
  const visit = (pipe, name = '') => {
    if (mode === 'pick') leavePick(); for (const s of match.all) if (s.f) strip(s); for (const c of corpses) home(c.f); corpses = []; world.clear(); hud.me = null; mode = 'wait'; show('');
    net = new Visitor({ name, war, match, fleet, world, map, garage, hud, audio, fx, take, strip, buried, risen, mount, begin, lost, round: (n) => match.on.start(n), follow: (q) => { leave({ ...ticket(hud.me), guest: true, name }); mode = 'lost'; free(); show(''); hud.show(''); $('#pause').hidden = true; $('#load').hidden = false; status.textContent = 'Following your friend to the next map'; go(q); }, came, ready: (s) => { if (mode === 'pick') leavePick(); if (hud.me) lay(war); hud.me = s; $('#load').hidden = true; toMap(0); } }, pipe); for (const f of pool) f.brain = new Puppet(net); war.quiet = false; return net;
  };

  // The battle has been going on for a while when you arrive.
  match.start(); match.update(0.01, V(0, 0, 999)); const called = invited(), joining = !!called || /[?&]join/.test(globalThis.location?.search || ''), early = joining || came ? 0 : rand(150, 330); for (let t = 0; t < early; t += 0.1) match.update(0.1, V(0, 0, 9999)); const render = () => (mode === 'land' || big.open ? table : composer).render(), advance = (raw) => { if (mode === 'lost') return; if (mode !== 'pause' || guests.length || net) update(raw); server.tick(raw); net?.hold(raw, mode === 'play' && !big.open); input.flush(); };
  const crowd = new Crowd(scene, match, (team) => { const f = pool.pop(); wear(f, { ...match.all.find((s) => s.team === team), cls: 'assault', rockets: 0, pos: V(STAGE.x, 0, STAGE.z), yaw: 0.4, hp: 100, vel: V() }); return f; }, home);
  // Everybody is drawn once behind the loading screen, so nothing has to be sent to the graphics card in the middle of a fight.
  for (const D of ALL) { const g = take(D.id); g.group.visible = true; g.group.position.set(STAGE.x, terrain.at(STAGE.x, STAGE.z) + 1, STAGE.z); stage.warm = [...(stage.warm || []), g]; } choose(); garage.warm(V(STAGE.x, terrain.at(STAGE.x, STAGE.z), STAGE.z)); map.land.near(V(STAGE.x, 0, STAGE.z), 190, true); map.grass.update(V(STAGE.x, 0, STAGE.z), true); advance(1 / 60); render(); for (const g of stage.warm) { g.group.visible = false; rack[g.def.id].push(g); }
  let last = performance.now(), drawn = last, manual = false; const times = []; renderer.setAnimationLoop((now) => { drawn = performance.now(); if (!manual && !gfx.due(now, mode === 'pause' && !guests.length && !net ? 12 : mode === 'play' ? undefined : 60)) return; resize(); const real = (now - last) / 1000, raw = clamp(real, 0, 0.05); last = now; if (manual) return; times.push(Math.max(0, real)); if (times.length > 120) times.shift(); advance(raw); if (mode === 'play') pace.note(real, gfx.step); render(); });
  window.game = { composer, gfx, pace, crowd, seen, server, visit, net: () => net, guests, invite, dismiss, land, model, THREE, V, war, big, match, fleet, garage, world, map, mood, player, me, hud, input, fx, audio, scene, camera, renderer, pool, brains, terrain, STAGE, line, choose, toMap, drop, pause, resume, mode: () => mode, corpses: () => corpses, quality: () => pace.value, fps: () => times.length / times.reduce((a, b) => a + b, 0), render, tick: advance, manual: (v) => (manual = v), join: (t, q = 0) => { if (mode === 'pick') leavePick(); if (hud.me) match.leave(hud.me); hud.me = match.join(t, q); toMap(0); }, step: (t, dt = 1 / 60) => { for (let i = Math.round(t / dt); i > 0; i--) advance(dt); resize(); render(); } };
  if (called) { const { pipe, name } = await enter(called, status, came?.guest ? came.name ?? '' : null); visit(pipe, name); }
  else if (joining) { status.textContent = 'Looking for the battle. Keep the other window open and in sight.'; visit(await knock(windows), came?.name || ''); }
  else {
    if (came?.squad >= 0) { leavePick(); hud.me = match.join(came.team, came.squad); if (hud.me) { hud.me.cls = came.cls; toMap(0); } else choose(); } $('#load').hidden = true; let awake = false;
    // Browsers stop drawing a window nobody sees, but the others are still in this war: a clock of its own keeps it going.
    const come = (pipe) => { server.add(pipe); if (!awake) { awake = true; ticker(() => { if (guests.length && !manual && performance.now() - drawn > 250) { const now = performance.now(), dt = clamp((now - last) / 1000, 0, 0.05); last = now; advance(dt); } }); } }; if (globalThis.RTCPeerConnection) openDoor(windows(), come);
    box = new Invite(come, (n) => { server.name = n; }, () => server.all.map((q) => q.name)); server.changed = () => box.who(); if (came?.host) box.back(came.host.code, came.host.key);
  }
}
boot().catch((e) => { console.error(e); status.textContent = `Could not start: ${e.message}`; });
