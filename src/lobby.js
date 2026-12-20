import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V, clamp, clamp01, lerp, smooth, damp, rand } from './math.js';
import { KNIVES } from './knives.js';
import { THROWABLES } from './combat.js';
import { dress } from './attachments.js';
import { Air, staticLook } from './look.js';
import { chosen, records } from './hub.js';

// The camp outside the depot: the main menu, but a place. It lies on the line from the game camera through the yard, so
// deploying is a single crane shot over the wall.
const S = Math.SQRT1_2, RIGHT = V(S, 0, -S), AHEAD = V(-S, 0, -S);       // ahead = towards the depot
export const CAMP = V(42, 0, 42);
/** Camp coordinates (right, ahead, up) to world. */
const at = (x, z, y = 0) => V(CAMP.x + RIGHT.x * x + AHEAD.x * z, y, CAMP.z + RIGHT.z * x + AHEAD.z * z);
const FACE = Math.PI / 4;                                                  // yaw that turns a piece's front to the camera
const MINI = 0.0145, FOV = 36;

const WALL = { x: -3.6, z: 4.4, yaw: 0.42 }, CRATE = { x: -2.55, z: -0.9 }, TABLE = { x: 3.35, z: 1.3, yaw: -0.3 }, RADIO = { x: 2.75, z: -1.75 }, BOARD = { x: 4.9, z: 4.9, yaw: -0.5 }, JEEP = { x: 2.6, z: 8.2, yaw: 0.35 }, FIRE = { x: 0.9, z: 3.3 };
const HERO = [0, -0.2], SPOTS = [[-1.15, 2.9], [1.75, 4.4], [2.25, 2.9]];
/** A point on a board that faces the camp: across, up, out. */
const onBoard = (B, u, y, n) => { const c = Math.cos(B.yaw), s = Math.sin(B.yaw); return at(B.x + c * u + s * n, B.z + s * u - c * n, y); };
// Where each gun hangs: [column, row].
const HANG = { rifle_m4a1_sopmod: [0, 0], rifle_ak47_akm: [0, 1], west_winchester_1873: [0, 2], smg_hk_mp5a3: [0, 3], sniper_ai_awm: [1, 0], lmg_m249_saw: [1, 1], sg_remington_870_tact: [1, 2], pistol_m1911a1: [2, 1], pistol_desert_eagle_50: [2, 2], rev_colt_python_357: [2, 3], sg_coach_sawed_off: [2, 0] };

// Camera places: where it stands and what it looks at, in camp coordinates [right, ahead, up].
const n = (B, u, y, d) => { const c = Math.cos(B.yaw), s = Math.sin(B.yaw); return [B.x + c * u + s * d, B.z + s * u - c * d, y]; };
const VIEWS = {
  home: { p: [0.35, -6.9, 1.85], l: [0.1, 1.5, 1.22] },
  guns: { p: [JEEP.x - 3.2, JEEP.z - 5.8, 1.5], l: [JEEP.x, JEEP.z, 0.9] },
  gun: { p: n(WALL, 0.3, 1.66, 4.3), l: n(WALL, 0.1, 1.55, 0) },
  squad: { p: [0.9, -4.4, 1.6], l: [0.25, 1.6, 1.02] },
  bombs: { p: [CRATE.x + 0.15, CRATE.z - 1.75, 1.5], l: [CRATE.x, CRATE.z, 0.6] },
  map: { p: [TABLE.x - 0.45, TABLE.z - 1.75, 2.15], l: [TABLE.x, TABLE.z, 0.92] },
  radio: { p: [RADIO.x - 0.25, RADIO.z - 1.8, 1.25], l: [RADIO.x, RADIO.z, 0.78] },
  board: { p: n(BOARD, 0, 1.6, 2.7), l: n(BOARD, 0, 1.55, 0) },
};

/** How wide each station is, as a share of the window height. The camera steps back until that fits beside the panel. */
const WIDE = { guns: 1.42, gun: 1.1, squad: 1.1, bombs: 1.3, map: 1.2, radio: 1.1, board: 1.3 };

/** Builds the fixed parts. Runs while the arena still collects pieces, so most of it ends up in the same few draws. */
export function buildCamp(arena) {
  const modern = chosen().era === 'modern';                              // the camp follows the era of the battlefield you picked
  const put = (name, x, z, yaw = 0, size = null, y = 0, solid = false) => { const p = at(x, z); return arena.put(name, p.x, p.z, FACE + yaw, size, y, solid); };
  const dims = (name) => new THREE.Box3().setFromObject(arena.src[name]).getSize(V()), scaled = (name, k) => dims(name).multiplyScalar(k).toArray();
  /** A plain plank; the pack has no loose boards. */
  const plank = (p, yaw, w, h, d, y, color) => { const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(); g.deleteAttribute('uv'); g.applyMatrix4(new THREE.Matrix4().compose(V(p.x, y, p.z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), FACE + yaw), V(1, 1, 1))); const c = new THREE.Color(color), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); arena.geo.push(g); };
  const solo = {};
  /** Keeps a group of pieces as its own mesh, so it can light up under the mouse. */
  const keep = (id, build) => { const k = arena.geo.length; build(); const g = mergeGeometries(arena.geo.splice(k)); g.computeBoundingBox(); solo[id] = g; };

  // Gun wall: planks on posts.
  for (const u of [-2.15, 2.15]) plank(onBoard(WALL, u, 0, -0.08), WALL.yaw, 0.13, 2.95, 0.13, 1.475, '#4c3626');
  for (let i = 0; i < 9; i++) plank(onBoard(WALL, rand(-0.02, 0.02), 0, 0), WALL.yaw, 4.36 + (i % 3) * 0.05, 0.225, 0.045, 0.62 + i * 0.24, ['#6b4a31', '#5d402b', '#735238'][(i * 5) % 3]);
  plank(onBoard(WALL, 0, 0, 0.7), WALL.yaw, 0.07, 0.07, 1.6, 3.3, '#3a2b20'); plank(onBoard(WALL, 0, 0, -0.07), WALL.yaw, 0.1, 1.2, 0.1, 2.74, '#4c3626'); arena.solids.add(at(WALL.x, WALL.z).x, at(WALL.x, WALL.z).z, 4.4, 0.2, 2.7, FACE + WALL.yaw);
  put('Crate_Army_A', WALL.x - 0.7, WALL.z - 0.75, WALL.yaw, scaled('Crate_Army_A', 1.1), 0, true); put('Ammo_Box_Explosives', WALL.x - 0.5, WALL.z - 0.72, 0.9, scaled('Ammo_Box_Explosives', 1.2), 0.26); put('Ammo_Box_Bullets_Open', WALL.x + 1.05, WALL.z - 0.05, 0.2, scaled('Ammo_Box_Bullets_Open', 1.2));

  // Round the fire.
  put('Campfire_Cooker', FIRE.x, FIRE.z, 0.4, scaled('Campfire_Cooker', 0.62)); put('Log_Bench_Long', FIRE.x - 0.5, FIRE.z + 1.7, 0.15, null, 0, true); put('Log_Bench_Long', FIRE.x - 2.1, FIRE.z + 0.7, 1.2, null, 0, true); put('Log_Birch', FIRE.x + 0.75, FIRE.z + 0.85, 1.1); put('Axe', FIRE.x - 1.45, FIRE.z - 0.55, 0.7); put('Pot_Coffee_Full', FIRE.x + 0.62, FIRE.z - 0.6, 2, scaled('Pot_Coffee_Full', 1.2)); put('Cup_Small_Coffee', FIRE.x + 0.95, FIRE.z - 0.7, 1, scaled('Cup_Small_Coffee', 1.4)); put('Helmet_Us', FIRE.x - 0.2, FIRE.z + 1.7, 0.4, null, 0.44); put('Sleeping_Bag_Open', -4.6, 6.2, 1.3);

  // Throwables on a stack of crates.
  put('Crate_Army_B', CRATE.x, CRATE.z, 0.08, scaled('Crate_Army_B', 1.15), 0, true); put('Crate_Army_A', CRATE.x - 0.04, CRATE.z, -0.06, scaled('Crate_Army_A', 1.1), 0.276); put('Sandbag', CRATE.x - 1.05, CRATE.z + 0.5, 0.5, scaled('Sandbag', 0.6));

  // Map table, radio on its own crates, records board.
  put('Table_Wood', TABLE.x, TABLE.z, TABLE.yaw, [1.75, 0.86, 1.12], 0, true); put('Chair_Folding', TABLE.x + 1.35, TABLE.z - 0.2, -1.9); put('Cup_Small_Coffee', TABLE.x - 0.66, TABLE.z - 0.18, 0, scaled('Cup_Small_Coffee', 1.2), 0.86);
  put('Crate_Army_B', RADIO.x, RADIO.z, -0.35, scaled('Crate_Army_B', 1), 0, true); put('Crate_Army_B', RADIO.x, RADIO.z, -0.28, scaled('Crate_Army_B', 1), 0.24); put('Crate_Army_A', RADIO.x + 0.03, RADIO.z, -0.4, scaled('Crate_Army_A', 1), 0.48); if (modern) { put('Cell_Tower_Basic', RADIO.x + 1.5, RADIO.z - 1.3, 0.3, scaled('Cell_Tower_Basic', 0.45), 0, true); put('Lantern_Camp', RADIO.x + 0.42, RADIO.z - 0.16, 0.6, null, 0.72); } else put('Helmet_Us', RADIO.x + 0.42, RADIO.z - 0.16, 0.6, null, 0.72);
  keep('radio', () => put('Radio_Medium', RADIO.x - 0.06, RADIO.z - 0.02, -0.12, scaled('Radio_Medium', 2.5), 0.72));
  for (const u of [-0.95, 0.95]) plank(onBoard(BOARD, u, 0, -0.07), BOARD.yaw, 0.1, 2.35, 0.1, 1.175, '#4c3626'); plank(onBoard(BOARD, 0, 0, 0), BOARD.yaw, 2.05, 1.42, 0.06, 1.58, '#5d402b');

  // Transport and shelter.
  keep('jeep', () => modern ? put('Military_Truck_Apocalypse_Base', JEEP.x, JEEP.z, JEEP.yaw, scaled('Military_Truck_Apocalypse_Base', 0.55)) : put('Camp_Jeep', JEEP.x, JEEP.z, JEEP.yaw)); const j = at(JEEP.x, JEEP.z); arena.solids.add(j.x, j.z, 1.8, 4, 1.4, FACE + JEEP.yaw);
  put('Military_Tent', -5.4, 8.6, 0.5, null, 0, true); put('Camp_Truck', 9.6, 7.2, 1.15, null, 0, true); put('Military_Tent', 7.4, 14.5, -0.5, null, 0, true); put('Barrel_Empty', 6.9, 1.9, 0, scaled('Barrel_Empty', 0.8)); put('Garbage_Bag', 6.6, 2.6, 0); put('Sandbags_Straight', -1.2, 10.4, 0.1, null, 0, true); put(modern ? 'Barrier_Concrete' : 'Sandbags_Straight', -7.2, 1.4, 1.2, null, 0, true); if (modern) { put('Barrier_Concrete', -8.6, 3.4, 1.0, null, 0, true); put('Barrier_Concrete_Tank', 11.2, 3, 0.7, null, 0, true); } put('Crate_Supply', 5.7, 8.2, 0.3, null, 0, true); put('Books_Pile', -6.5, 6, 0.4, scaled('Books_Pile', 0.5)); put('Shovel', WALL.x - 2.3, WALL.z + 0.7, 0.3); put('Generator', 7.6, 3.6, -0.6, null, 0, true);
  keep('dog', () => put('Dog', -1.55, 0.75, 0.75));

  // Light of its own. The bulbs are added with the other lamps.
  const wl = onBoard(WALL, 0, 0, 1.45), back = onBoard(WALL, 0, 0, 0).sub(wl);
  arena.wallLamp = { dim: 1, kind: 'lamp', x: wl.x, y: 3.18, z: wl.z, lean: [back.x * 1.15, back.z * 1.15], color: new THREE.Color('#ffcf94'), power: 42, reach: 8, glow: 0.03, steady: true }; arena.lamps.push(arena.wallLamp);
  const tl = at(TABLE.x - 0.1, TABLE.z + 0.65); arena.lamps.push({ kind: 'lamp', x: tl.x, y: 2.7, z: tl.z, lean: [0.1, 0.1], color: new THREE.Color('#ffd3a0'), power: 9, reach: 7, glow: 0.025, steady: true }); plank(at(TABLE.x - 1.0, TABLE.z + 0.65), 0, 0.08, 2.9, 0.08, 1.45, '#4c3626'); plank(at(TABLE.x - 0.52, TABLE.z + 0.65), 0, 1.05, 0.06, 0.06, 2.82, '#4c3626');
  for (const p of arena.lamps.slice(-2)) {
    p.bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshStandardMaterial({ color: '#000', emissive: p.color.clone(), emissiveIntensity: 0 })); p.bulb.position.set(p.x, p.y + 0.03, p.z);
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.19, 0.14, 12, 1, true), new THREE.MeshStandardMaterial({ color: '#2f3a2c', roughness: 0.7, side: THREE.DoubleSide })); shade.position.set(p.x, p.y + 0.09, p.z); arena.scene.add(p.bulb, shade);
  }
  const f = at(FIRE.x, FIRE.z); arena.lamps.push({ kind: 'fire', x: f.x, y: 0.42, z: f.z, color: new THREE.Color('#ff8a38'), power: 26, reach: 11, glow: 0.05 });
  return solo;
}

/** The living half of the camp: people, guns on the wall, what is under the mouse, and the camera. */
export class Lobby {
  constructor({ scene, camera, arena, mood, fx, audio, player, stand, guns, items, save, dom }) {
    Object.assign(this, { scene, camera, arena, mood, fx, audio, player, stand, save, dom, me: player.f }); this.on = false; this.flying = 0; this.view = 'home'; this.focus = CAMP.clone(); this.group = new THREE.Group(); scene.add(this.group); this.t = 0;
    this.mouse = new THREE.Vector2(); this.ray = new THREE.Raycaster(); this.hits = []; this.hover = null; this.pos = V(); this.dir = V(); this.off = new THREE.Vector2(); this.key = { from: at(-3.0, -4.6, 3.3), to: at(HERO[0], HERO[1], 1.15), power: 0 }; this.emit = () => {};
    this.solo = {}; for (const k in arena.camp) { const m = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide, roughness: 0.75, emissive: '#ffae5c', emissiveIntensity: 0 }); staticLook(m); const o = new THREE.Mesh(arena.camp[k], m); o.castShadow = o.receiveShadow = true; this.group.add(o); this.solo[k] = o; }
    this.hangGuns(guns); this.layItems(items); this.makeModel(); this.makeBoard();

    const box = (id, p, yaw, w, h, d) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d)); o.position.copy(p); o.rotation.y = FACE + yaw; o.updateMatrixWorld(); o.userData = id; this.hits.push(o); return o; };
    box({ view: 'guns' }, onBoard(WALL, 0, 1.6, -0.05), WALL.yaw, 4.4, 2.3, 0.12); box({ view: 'map' }, at(TABLE.x, TABLE.z, 0.65), TABLE.yaw, 1.8, 1.3, 1.15); box({ view: 'bombs' }, at(CRATE.x, CRATE.z, 0.35), 0, 1.4, 0.72, 0.6); box({ view: 'radio', solo: 'radio' }, at(RADIO.x, RADIO.z, 0.53), -0.3, 1.25, 1.06, 0.6); box({ view: 'board' }, onBoard(BOARD, 0, 1.5, 0), BOARD.yaw, 2.1, 1.7, 0.15); box({ go: true, solo: 'jeep' }, at(JEEP.x, JEEP.z, 0.9), JEEP.yaw, 2, 1.9, 4.2); box({ dog: true, solo: 'dog' }, at(-1.55, 0.75, 0.35), 0.75, 0.5, 0.8, 1.1);
    for (const g of this.guns) { const b = new THREE.Vector3(); b.copy(g.size); g.hit = box({ gun: g }, g.home, WALL.yaw, b.z + 0.06, Math.max(0.26, b.y + 0.06), 0.22); }
    for (const t of this.bombs) box({ bomb: t.kind }, at(CRATE.x + t.u, CRATE.z, 0.68), 0, 0.27, 0.3, 0.42);
    this.hero = box({ person: -1 }, V(), 0, 0.7, 1.85, 0.7); this.mates = SPOTS.map((_, i) => box({ person: i }, V(), 0, 0.44, 1.85, 0.44));
    // Names that float over the things you can use.
    this.pins = [['guns', 'Vehicles', onBoard(WALL, 0, 2.95, 0)], ['squad', 'Settings', at(HERO[0], HERO[1], 2.02)], ['bombs', 'Missions', at(CRATE.x, CRATE.z, 1.0)], ['map', 'War room', at(TABLE.x - 0.25, TABLE.z, 1.12)], ['radio', 'Battlefield news', at(RADIO.x, RADIO.z, 1.22)], ['board', 'Records', onBoard(BOARD, 0, 2.5, 0)]].map(([id, text, p]) => ({ id, text, p }));
    this.listen();
  }

  hangGuns(guns) {
    this.guns = guns.map((g) => {
      const b = new THREE.Box3().setFromObject(g.group), c = b.getCenter(V()), size = b.getSize(V()), o = new THREE.Group(); g.group.position.copy(c).negate(); g.group.traverse((m) => { if (m.isMesh) m.castShadow = false; }); g.group.visible = true; o.add(g.group); this.group.add(o);
      const [col, row] = HANG[g.def.id] || [1, 3], k = g.def.melee ? KNIVES.findIndex((d) => d.id === g.def.id) : -1, home = k < 0 ? onBoard(WALL, (col - 1) * 1.36, 2.33 - row * 0.47, 0.09 + size.x * 0.3) : onBoard(WALL, (k - 3) * 0.58, 0.57, 0.05 + size.x), quat = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), FACE + WALL.yaw - Math.PI / 2);
      o.position.copy(home); o.quaternion.copy(quat); return { gun: g, def: g.def, o, home, quat, size, lift: 0, out: 0 };
    }); this.spin = { yaw: 0, pitch: 0, vy: 0, vp: 0 };
  }
  /** Shows other attachments on a gun, on the wall and in the hand. */
  redress(id, fit, models) {
    const e = this.guns.find((g) => g.def.id === id), G = e.gun.group; dress(e.gun, fit, models); e.def = e.gun.def; G.removeFromParent(); G.position.set(0, 0, 0); G.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(G); b.getSize(e.size); G.position.copy(b.getCenter(V())).negate(); G.traverse((m) => { if (m.isMesh) m.castShadow = false; }); e.o.add(G);
  }
  layItems(items) {
    this.bombs = Object.keys(THROWABLES).map((kind, i) => {
      const u = -0.49 + i * 0.325, src = items[THROWABLES[kind].model], all = [...Array(5)].map((_, j) => { const o = src.clone(); o.visible = false; const p = at(CRATE.x + u + (j % 2) * 0.12 - 0.06 + (j === 4 ? 0.06 : 0), CRATE.z - 0.13 + Math.floor(j / 2) * 0.12, 0.54); o.position.copy(p); o.rotation.y = rand(6); o.scale.setScalar(1.15); this.group.add(o); return o; });
      return { kind, u, all };
    }); this.showBag();
  }
  showBag() { for (const b of this.bombs) b.all.forEach((o, j) => (o.visible = j < this.save.bag[b.kind])); }

  /** The whole depot at 1:69 on the table: the same geometry, so it is always up to date. */
  makeModel() {
    const g = (this.model = new THREE.Group()); g.position.copy(at(TABLE.x, TABLE.z, 0.875)); g.rotation.y = TABLE.yaw * 0.6; g.scale.setScalar(MINI); this.group.add(g);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(66, 1.6, 66), new THREE.MeshStandardMaterial({ color: '#4a4331', roughness: 1 })); plate.position.y = -0.85; plate.receiveShadow = plate.castShadow = true; g.add(plate);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(48, 48), new THREE.MeshStandardMaterial({ color: '#8d877c', roughness: 1 })); floor.rotation.x = -Math.PI / 2; floor.position.y = 0.06; floor.receiveShadow = true; const art = new THREE.Mesh(floor.geometry, new THREE.MeshStandardMaterial({ map: this.arena.art, transparent: true, roughness: 1 })); art.rotation.x = -Math.PI / 2; art.position.y = 0.2; art.receiveShadow = true; g.add(floor, art);
    for (const [k, b] of this.arena.blocks) { const [i, j] = k.split(',').map(Number); if (Math.abs(i) > 2 || Math.abs(j) > 2) continue; const m = new THREE.Mesh(b.geometry, b.material); m.receiveShadow = true; g.add(m); }
    const pin = (x, z, color, h) => { const m = new THREE.Mesh(new THREE.ConeGeometry(1.15, h, 12).rotateX(Math.PI), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.7, roughness: 0.5 })); m.position.set(x, h / 2 + 0.3, z); g.add(m); return m; };
    this.marks = [pin(16, 16, '#f3ecdd', 6.5), ...this.arena.spawns.map((s) => pin(clamp(s.x, -26, 26), clamp(s.z, -26, 26), '#e2523b', 5))];
  }
  makeBoard() {
    const c = (this.cv = document.createElement('canvas')); c.width = 1024; c.height = 704; const t = (this.boardT = new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.86, 1.28), new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 })); m.position.copy(onBoard(BOARD, 0, 1.58, 0.04)); m.rotation.y = FACE + BOARD.yaw; m.receiveShadow = true; this.group.add(m); this.drawBoard();
  }
  drawBoard() {
    const x = this.cv.getContext('2d'), R = records(), f = (n, w = 600) => (x.font = `${w} ${n}px "Barlow Condensed"`); x.fillStyle = '#d9cdb2'; x.fillRect(0, 0, 1024, 704);
    x.fillStyle = 'rgba(70,52,36,.14)'; for (let i = 0; i < 60; i++) x.fillRect((i * 173) % 1024, (i * 97) % 704, 60, 2); x.fillStyle = '#2b2521'; f(70); x.fillText('War record', 56, 96); f(250); x.fillStyle = '#b8402e'; x.fillText(R.wins || '–', 50, 320); x.fillStyle = '#2b2521'; f(50); x.fillText(R.rounds ? `${R.wins === 1 ? 'Round' : 'Rounds'} won, of ${R.rounds} played` : 'No rounds yet', 56, 384);
    x.fillRect(56, 430, 912, 4); f(44, 500); const row = (a, b, i) => { x.fillText(a, 56, 496 + i * 60); x.textAlign = 'right'; x.fillText(b, 968, 496 + i * 60); x.textAlign = 'left'; }; row('Kills', String(R.kills || 0), 0); row('Deaths', String(R.deaths || 0), 1); row('Best round', R.bestKills ? `${R.bestKills} kills` : '–', 2); this.boardT.needsUpdate = true;
  }

  // --- people -------------------------------------------------------------------------------------------------------
  /** You in front, the other three by the fire. */
  muster() {
    const me = this.me, others = [0, 1, 2, 3].filter((s) => s !== this.save.skin); me.char.setSkin(this.save.skin); me.free = true; me.reset(...this.xz(HERO), FACE + Math.PI); this.goal = new Map([[me, HERO]]);
    this.stand.forEach((f, i) => { f.free = true; f.reset(...this.xz(SPOTS[i]), FACE + Math.PI); f.char.setSkin(others[i]); this.goal.set(f, SPOTS[i]); });
  }
  xz([x, z]) { const p = at(x, z); return [p.x, p.z]; }
  /** The chosen one walks to the front and the one who stood there takes the empty place. */
  choose(i) {
    const f = this.stand[i], me = this.me, skin = f.char.skin, old = me.char.skin, a = me.pos.clone(), b = f.pos.clone(), ya = me.yaw, yb = f.yaw; if (this.busy > 0) return; this.busy = 0.6;
    for (const [q, p, y, s] of [[me, b, yb, skin], [f, a, ya, old]]) { q.reset(p.x, p.z, y); q.char.setSkin(s); } this.save.skin = skin; this.audio.play('weapon_swap'); this.emit('person');
  }
  chooseSkin(s) { const i = this.stand.findIndex((f) => f.char.skin === s); if (i >= 0) { this.busy = 0; this.choose(i); } }
  people(dt) {
    const L = V(), cam = at(0, -7); this.busy = Math.max(0, (this.busy || 0) - dt);
    for (const [f, spot] of this.goal) {
      const g = at(...spot), dx = g.x - f.pos.x, dz = g.z - f.pos.z, d = Math.hypot(dx, dz), I = { mx: 0, mz: 0, slot: -1, at: L };
      if (d > 0.12) { const k = Math.min(1, d / 0.7) * 0.5; I.mx = (dx / d) * k; I.mz = (dz / d) * k; L.set(f.pos.x + dx / d * 5, 1.3, f.pos.z + dz / d * 5); }
      else if (f === this.me) L.copy(this.flying ? cam : this.pos).addScaledVector(RIGHT, this.mouse.x * 1.6 + 0.5).setY(1.25 + this.mouse.y * 0.4);
      else { const h = at(FIRE.x + 1.2, FIRE.z - 5); L.copy(h).setY(1.25); }
      f.update(dt, I);
    }
    this.hero.position.set(this.me.pos.x, 0.93, this.me.pos.z); this.hero.updateMatrixWorld(); this.stand.forEach((f, i) => { this.mates[i].position.set(f.pos.x, 0.93, f.pos.z); this.mates[i].updateMatrixWorld(); });
  }

  // --- in and out -----------------------------------------------------------------------------------------------------
  enter() {
    this.on = true; this.flying = 0; this.view = 'home'; this.picked = null; this.group.visible = true; this.muster(); this.showBag(); this.drawBoard(); this.hover = null; this.snap = true; this.camera.near = 0.2; this.camera.far = 260; for (const F of this.arena.foci.value) F.w = 0; this.mood.sky.visible = true; this.mood.go(this.save.mood || 'dusk', 0); this.audio.listener.pos = CAMP; this.emit('enter');
  }
  /** Moves the white pin on the model to where the next run begins. */
  setStart(p) { this.start = p.clone(); this.marks[0].position.set(p.x, this.marks[0].position.y, p.z); }
  /** Over the wall and into the yard. `ready` runs halfway, out of sight of the camp, to put the player on the start spot. */
  deploy(ready, done) { if (this.flying || !this.on) return; this.flying = 1e-6; this.ready = ready; this.done = done; this.picked = null; this.dom.style.cursor = ''; this.from = { pos: this.camera.position.clone(), dir: this.dir.clone(), fov: this.camera.fov, off: this.off.clone() }; this.emit('fly'); }
  leave() { this.on = false; this.flying = 0; this.group.visible = false; this.mood.sky.visible = false; Air.uniforms.home.value.z = 0; for (const f of this.stand) { f.free = false; f.hide(); } this.me.free = false; this.camera.clearViewOffset(); this.player.lens(); }

  // --- mouse ------------------------------------------------------------------------------------------------------------
  listen() {
    const D = this.dom; let down = null;
    addEventListener('pointermove', (e) => { if (!this.on) return; this.mouse.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2); if (down) { const dx = e.clientX - down.x, dy = e.clientY - down.y; down.far += Math.abs(dx) + Math.abs(dy); down.x = e.clientX; down.y = e.clientY; if (this.picked) { this.spin.vy = dx * 0.55; this.spin.vp = dy * 0.4; this.spin.yaw += dx * 0.009; this.spin.pitch = clamp(this.spin.pitch + dy * 0.007, -0.9, 0.9); } } this.over = e.target === D; });
    D.addEventListener('pointerdown', (e) => { if (this.on && !this.flying) down = { x: e.clientX, y: e.clientY, far: 0, b: e.button }; });
    addEventListener('pointerup', (e) => { const d = down; down = null; if (!d || !this.on || this.flying || e.target !== D || d.far > 7) return; this.mouse.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2); this.look(); this.click(d.b); });
    this.dragging = () => !!down && !!this.picked;
  }
  /** What is under the mouse. Close up, only the things on that station count. */
  look() {
    this.ray.setFromCamera(this.mouse, this.camera); let hit = null; for (const h of this.ray.intersectObjects(this.hits, false)) { const u = h.object.userData; if (u.person === -1 && this.view !== 'home') continue; if ((u.gun || u.bomb) && this.view === 'home') continue; hit = u; break; }
    if (this.picked && hit?.gun === this.picked) hit = null; this.hover = hit; return hit;
  }
  click(button) {
    const u = this.hover; if (!u) { return; } this.poke = u;
    if (button === 2) { if (u.bomb && this.view === 'bombs') this.emit('bomb', u.bomb, -1); return; } if (button) return;
    if (u.dog) { this.hop = 1; this.audio.play('footstep'); } else if (u.go) this.emit('deploy'); else if (u.gun) { if (this.view !== 'guns') this.go('guns'); this.pick(u.gun); } else if (u.bomb) { if (this.view !== 'bombs') this.go('bombs'); else this.emit('bomb', u.bomb, 1); }
    else if (u.person === -1) this.go('squad'); else if (u.person >= 0) { if (this.view !== 'squad') this.go('squad'); this.choose(u.person); } else if (u.view && u.view !== this.view) this.go(u.view);
  }
  go(view) { if (this.flying || !this.on) return; if (view !== this.view) this.audio.play('latch', { vol: 0.5 }); this.view = view; this.picked = null; this.emit('view', view); }
  /** Takes a gun off the wall and holds it up to the light. */
  pick(g) { this.picked = g; this.spin = { yaw: 0.35, pitch: 0.08, vy: 0, vp: 0 }; this.audio.play('weapon_swap', { vol: 0.7 }); this.emit('gun', g.def); }
  pickId(id) { this.pick(this.guns.find((g) => g.def.id === id)); }

  // --- every frame ------------------------------------------------------------------------------------------------------------
  update(dt, W, H, panel, input) {
    this.t += dt; this.hop = Math.max(0, (this.hop || 0) - dt * 2.4); const C = this.camera, aspect = W / H; if (!this.flying) { if (this.over === false) this.hover = null; else this.look(); this.people(dt); }
    const u = this.flying ? null : this.hover; for (const k in this.solo) { const m = this.solo[k].material; m.emissiveIntensity = damp(m.emissiveIntensity, u?.solo === k ? 0.1 : 0, 12, dt); } const dy = this.solo.dog; dy.position.y = Math.abs(Math.sin(this.hop * Math.PI * 2)) * 0.16 * this.hop; this.dom.style.cursor = this.dragging() ? 'grabbing' : u ? 'pointer' : this.picked ? 'grab' : '';
    this.model.position.y = damp(this.model.position.y, 0.875 + (u?.view === 'map' && this.view === 'home' ? 0.05 : 0), 10, dt); this.marks.forEach((m, i) => (m.position.y = 3.4 + Math.sin(this.t * 2.6 + i) * 0.5));
    for (const b of this.bombs) for (const o of b.all) o.position.y = damp(o.position.y, 0.54 + (u?.bomb === b.kind ? 0.045 : 0), 14, dt);

    // Camera: eased toward the station, with a little life in it. Small windows step back so nothing is cut off.
    const open = this.view !== 'home', sheet = panel.sheet, name = this.picked ? 'gun' : this.view, v = VIEWS[name], k = open ? Math.max(1, WIDE[name] / Math.max(0.3, (sheet ? W : W - panel.w) / H), sheet ? 0.82 / Math.max(0.3, 1 - panel.h / H) : 1) : Math.max(1, (1.62 / Math.max(0.3, aspect)) ** 0.95), l = at(v.l[0], v.l[1], v.l[2]), p = at(v.p[0], v.p[1], v.p[2]).sub(l).multiplyScalar(k).add(l);
    p.addScaledVector(RIGHT, this.mouse.x * (open ? 0.1 : 0.3) + Math.sin(this.t * 0.31) * 0.05); p.y += this.mouse.y * (open ? 0.05 : 0.14) + Math.sin(this.t * 0.43) * 0.025; p.y = Math.max(0.5, p.y); const aim = l.clone(), d = l.sub(p).normalize(), q = this.snap ? 1 : 1 - Math.exp(-5 * dt);
    if (!this.flying) { this.pos.lerp(p, q); this.dir.lerp(d, q).normalize(); this.off.lerp(new THREE.Vector2(open && !sheet ? panel.w / 2 : 0, open && sheet ? panel.h / 2 : 0), q); this.snap = false; this.frame(this.pos, this.dir, FOV, W, H); }
    this.inspect(dt, W, H, panel, open); this.arena.wallLamp.dim = this.picked ? 0.3 : 1; this.key.power = damp(this.key.power, this.flying ? 0 : 1, this.flying ? 6 : 3, dt); Air.uniforms.home.value.set(CAMP.x, CAMP.z, 1);
    // The key light walks along: over your left shoulder at every station, further off in the wide view.
    if (!this.flying) { const K = this.key, home = !open || this.view === 'squad', T = this.picked ? this.picked.o.position : aim, F = home ? at(-3.0, -4.6, 3.3) : this.pos.clone().addScaledVector(RIGHT, -1.1).setY(this.pos.y + 1); K.from.lerp(F, q); K.to.lerp(home ? at(HERO[0], HERO[1], 1.15) : T, q); K.dim = damp(K.dim ?? 1, home ? 1 : 0.5, 5, dt); }

    if (this.flying) {
      const was = this.flying; this.flying = Math.min(1, this.flying + dt / 2.7); const t = this.flying; if (was < 0.42 && t >= 0.42) { for (const f of this.stand) { f.free = false; f.hide(); } this.me.free = false; this.ready(); this.focus = this.player.focus; }
      if (t < 0.42) this.people(dt); else this.me.update(dt, { mx: 0, mz: 0, slot: -1, at: V(this.me.pos.x - 4, 1.3, this.me.pos.z - 4) });
      const P = this.player, keepF = C.fov; P.updateCamera(dt, input); const gp = C.position.clone(), gd = P.sight(), F = this.from, e = smooth(t), up = smooth(Math.min(1, t * 1.12)) ** 0.85; C.fov = keepF;
      if (t < 0.42) { gp.add(this.start.clone().sub(P.focus).setY(0)); } this.pos.lerpVectors(F.pos, gp, e); this.pos.y = lerp(F.pos.y, gp.y, up); this.dir.copy(F.dir).lerp(gd, smooth(clamp01(t * 1.35))).normalize(); this.off.copy(F.off).multiplyScalar(1 - smooth(Math.min(1, t * 2.5))); this.frame(this.pos, this.dir, FOV * (P.fov / FOV) ** e, W, H); Air.uniforms.home.value.z = 1 - smooth(clamp01((t - 0.15) / 0.75)); if (t >= 1) { this.leave(); this.focus = CAMP.clone(); this.done(); }
    }
    for (const p of this.pins) { const s = p.id === 'squad' ? V(this.me.pos.x, 2.02, this.me.pos.z) : p.p.clone(); s.project(C); p.x = (s.x * 0.5 + 0.5) * W; p.y = (0.5 - s.y * 0.5) * H; p.hot = u && (u.view === p.id || (p.id === 'squad' && u.person !== undefined)); }
  }
  frame(pos, dir, fov, W, H) { const C = this.camera; C.position.copy(pos); C.up.set(0, 1, 0); C.lookAt(pos.x + dir.x, pos.y + dir.y, pos.z + dir.z); C.fov = fov; C.aspect = W / H; C.near = 0.2; C.far = 260; C.setViewOffset(W, H, this.off.x, this.off.y, W, H); C.updateMatrixWorld(); }
  /** Guns slide from the wall to the hand-held spot in front of the camera and back. */
  inspect(dt, W, H, panel, open) {
    const C = this.camera, s = this.spin; if (!this.dragging()) { s.yaw += s.vy * dt; s.pitch = damp(s.pitch, 0.08, 0.6, dt); s.vy = damp(s.vy, 0.22, 2, dt); } const fr = open && !panel.sheet ? (W - panel.w) / H : W / H, half = Math.tan((C.fov * Math.PI) / 360);
    for (const g of this.guns) {
      g.out = damp(g.out, g === this.picked ? 1 : 0, 7, dt); g.lift = damp(g.lift, this.hover?.gun === g && g !== this.picked ? 1 : 0, 14, dt); const out = smooth(g.out), front = onBoard(WALL, 0, 0, 1).sub(onBoard(WALL, 0, 0, 0));
      const p = g.home.clone().addScaledVector(front, g.lift * 0.07), q = g.quat.clone(); if (out > 0.001) { const d = Math.max(0.55, (Math.max(g.size.z, g.size.y * 1.6) * 0.5) / (half * Math.min(fr, 1.9) * 0.72)), hold = C.position.clone().addScaledVector(this.dir, d).add(V(0, -0.02 * d, 0)), face = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(V(), this.dir.clone().setY(0), V(0, 1, 0))); q.slerp(face.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(s.pitch, s.yaw - Math.PI / 2, 0, 'XYZ'))), out); p.lerp(hold, out); }
      g.o.position.copy(p); g.o.quaternion.copy(q);
    }
  }
}
