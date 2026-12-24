import * as THREE from 'three';
import { levelOf, rankOf, total } from './rank.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// The camp's menu: Deploy, War room, Vehicles, Records, Missions, Settings, Battlefield news. Each is a station of the camp (lobby.js) with a page here.
// Deploying is one click: it goes to the battlefield you chose last.

const h = (spec, text, ...kids) => { const [tag, ...cls] = spec.split('.'), e = document.createElement(tag); if (cls.length) e.className = cls.join(' '); if (text != null) e.textContent = text; for (const k of kids) if (k) e.append(k); return e; };
export const NAMES = { old: '1944', modern: 'Today' };
export const MAPS = [
  { id: 'old-town', era: 'old', name: 'Old Town', url: 'war.html', text: 'Farms, a windmill and a river town. Tanks and planes' },
  { id: 'cape-anvil', era: 'old', name: 'Cape Anvil', url: 'war.html?map=cape-anvil', text: 'Snowy islands, warships and a battleship in the ice' },
  { id: 'fjord', era: 'old', name: 'Operation Fjord', url: 'war.html?map=fjord', text: 'Norway in winter: a town, a railway and a coast battery. Lose too much and the Bismarck comes' },
  { id: 'one-day', era: 'old', op: true, name: 'One Day', url: 'war.html?map=one-day', text: 'An operation in a hill town with the river all round it. One side attacks from dawn to dusk, the other holds on' },
  { id: 'port-meridian', era: 'modern', name: 'Port Meridian', url: 'war.html?era=modern', text: 'A harbour city. Jets, helicopters and tanks' },
  { id: 'amber-coast', era: 'modern', name: 'Amber Coast', url: 'war.html?map=amber-coast', text: 'Desert, burning oil wells and the sea. Missile ships, bombers and tanks' },
  { id: 'hollow-mountain', era: 'old', op: true, name: 'The Hollow Mountain', url: 'war.html?map=hollow-mountain', text: 'An operation up a mountain with tunnels inside. Go in at a gate down in the valley and come out in the snow' },
  { id: 'drowned-town', era: 'modern', op: true, name: 'The Drowned Town', url: 'war.html?map=drowned-town', text: 'An operation on a lake with a town in it. Who turns the wheels on the dam decides how high the water stands' },
  { id: 'iron-island', era: 'modern', op: true, name: 'Iron Island', url: 'war.html?map=iron-island', text: 'An operation on a stranded aircraft carrier. Ride its lifts, and let its catapults shoot you into the air' },
  { id: 'dustline', era: 'modern', name: 'Dustline', url: 'war.html?map=dustline', text: 'An airbase on the dry steppe, far from any sea. Tanks, tank hunters and helicopters' },
];
const KEY = 'nml-map', get = (k) => { try { return localStorage.getItem(k); } catch { return null; } }, put = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private window */ } };
export const chosen = () => MAPS.find((m) => m.id === get(KEY)) || MAPS[0];
export const choose = (m) => { put(KEY, m.id); put('nml-era', m.era); };
export const records = () => { try { return JSON.parse(get('war-records')) || {}; } catch { return {}; } };

// Everything that drives, flies or sails in a war. kind: T tank, C car, P plane, J jet, H helicopter, B ship, S gun.
export const KINDS = { T: 'Tanks', C: 'Cars', P: 'Planes', J: 'Jets', H: 'Helicopters', B: 'Ships', S: 'Guns against aircraft' }, BLURB = { T: 'Armoured, with a cannon and a machine gun', C: 'Fast and light, carries a few', P: 'Propeller aircraft', J: 'Fast, high, hard to hit', H: 'Hovers over the fight', B: 'Fights at sea and shells the coast', S: 'Fixed anti-aircraft gun' };
// id, name, era, kind, health, km/h, seats, weapons, about
export const V = [
  ['tiger', 'Tiger', 'old', 'T', 1150, 31, 2, 'Tiger cannon, MG 34', 'Heavy and slow. Its cannon is the biggest on the 1944 field'],
  ['sherman', 'Sherman', 'old', 'T', 1000, 35, 2, 'Sherman cannon, Browning .30, Browning .50', 'Lighter and quicker than the Tiger, with a roof gun'],
  ['tigervi', 'Tiger, Fjord', 'old', 'T', 1150, 31, 2, 'Tiger cannon, MG 34', 'The heavy tank of Operation Fjord'], ['panzer3', 'Panzer III', 'old', 'T', 760, 41, 2, '5 cm cannon, MG 34', 'Medium tank, quicker than the Tiger'], ['leichttraktor', 'Leichttraktor', 'old', 'T', 480, 52, 2, '3.7 cm cannon, MG 34', 'Light tank, small and quick'],
  ['kubel', 'Kübelwagen', 'old', 'C', 320, 68, 3, 'MG 34', ''], ['willys', 'Willys jeep', 'old', 'C', 320, 70, 3, 'Browning .30', ''],
  ['bf109', 'Bf 109', 'old', 'P', 330, 191, 1, '', 'Fighter'], ['mustang', 'P-51 Mustang', 'old', 'P', 330, 198, 1, '', 'Fighter'], ['thunderbolt', 'P-47 Thunderbolt', 'old', 'P', 560, 173, 1, '', 'Ground attack'],
  ['stuka', 'Stuka', 'old', 'P', 520, 158, 2, 'MG 81', 'Tank hunter'], ['heinkel', 'He 111', 'old', 'P', 900, 137, 3, 'MG 81', 'Bomber'], ['mitchell', 'B-25 Mitchell', 'old', 'P', 900, 140, 3, 'Browning .50', 'Bomber'],
  ['flak', 'Flak 38', 'old', 'S', 420, 0, 1, 'Flak 38', 'Anti-aircraft gun'], ['bofors', 'Twin 20 mm', 'old', 'S', 420, 0, 1, 'Twin 20 mm', 'Anti-aircraft gun'],
  ['bismarck', 'Bismarck', 'old', 'B', 9000, 0, 7, 'Eight 38 cm guns, Flak 38', 'Comes to Operation Fjord for the side that is losing'], ['xxi', 'Type XXI', 'old', 'B', 2100, 0, 2, 'Six torpedoes, Flak 38', 'Submarine, fastest under water'],
  ['torpedo', 'Destroyer', 'old', 'B', 2600, 0, 5, '10.5 cm naval gun, Flak 38', 'Torpedoes and a big gun'], ['sub', 'Submarine', 'old', 'B', 2000, 0, 2, '8.8 cm deck gun', 'Dives out of sight'], ['lander', 'Landing boat', 'old', 'B', 1300, 0, 8, 'MG 34', 'Carries eight to the beach'],
  ['kodiak', 'Kodiak tank', 'modern', 'T', 1250, 40, 2, '120 mm cannon, coaxial gun, heavy machine gun', 'The main battle tank of today'],
  ['badger', 'Badger', 'modern', 'T', 700, 65, 4, '40 mm cannon, guided missiles', 'Missile carrier. Swims'], ['lancer', 'Lancer carrier', 'modern', 'T', 760, 54, 4, '30 mm autocannon, heavy machine gun', 'Carries four'], ['bastion', 'Bastion', 'modern', 'T', 820, 43, 2, 'Twin 35 mm, missiles', 'Anti-aircraft tank'],
  ['ranger', 'Ranger', 'modern', 'C', 420, 76, 3, 'Heavy machine gun', ''],
  ['t62', 'T-62', 'modern', 'T', 1150, 41, 2, '115 mm cannon, coaxial gun, heavy machine gun', 'Old Soviet tank, only in operations'], ['vickers', 'Vickers tank', 'modern', 'T', 1200, 43, 2, '120 mm cannon, coaxial gun, heavy machine gun', 'Main battle tank of Dustline'], ['bradley', 'Bradley', 'modern', 'T', 800, 50, 4, '30 mm autocannon, guided missiles', 'Carrier that hunts tanks'], ['btr82', 'BTR-82', 'modern', 'T', 700, 65, 5, '30 mm autocannon, coaxial gun', 'Fast carrier on eight wheels'],
  ['su30', 'Su-30', 'modern', 'J', 480, 259, 1, 'Bombs', 'Heavy fighter'], ['warthog', 'A-10 Warthog', 'modern', 'J', 720, 187, 1, '30 mm rotary cannon, bombs', 'Tank hunter'],
  ['ka52', 'Ka-52', 'modern', 'H', 560, 86, 2, '', 'Attack helicopter with two rotors'], ['blackhawk', 'Black Hawk', 'modern', 'H', 640, 101, 5, '', 'Transport helicopter'],
  ['ac130', 'AC-130', 'modern', 'P', 2600, 119, 3, '25 mm, 40 mm and 105 mm cannons', 'Gunship that circles over Dustline for the side that is losing'],
  ['krait', 'Krait', 'modern', 'J', 420, 259, 1, 'Bombs', 'Jet with bombs'], ['viper', 'Viper', 'modern', 'J', 450, 259, 1, 'Bombs', 'Jet with bombs'], ['falcon', 'Falcon', 'modern', 'J', 460, 245, 1, '', 'Strike jet'],
  ['wraith', 'Wraith', 'modern', 'J', 470, 238, 1, '', 'Stealth attack jet'], ['shade', 'Shade', 'modern', 'J', 620, 194, 1, 'Bombs', 'Stealth bomber'],
  ['hornet', 'Hornet', 'modern', 'H', 480, 86, 2, '', 'Attack helicopter'], ['wasp', 'Wasp', 'modern', 'H', 300, 112, 3, '', 'Scout helicopter, room for two'], ['reaper', 'Reaper', 'modern', 'H', 620, 83, 2, '', 'Heavy attack helicopter'],
  ['sovereign', 'Sovereign', 'modern', 'B', 5200, 0, 2, '127 mm gun, guided missiles', 'Flagship'], ['corvette', 'Corvette', 'modern', 'B', 2700, 0, 3, '76 mm gun, twin 30 mm', 'Fast missile ship'], ['typhoon', 'Typhoon', 'modern', 'B', 2900, 0, 1, '', 'Doomsday submarine'],
];
export const NEWS = [
  ['24 Dec', 'Iron Island', 'The fourth operation, today. A storm has thrown an aircraft carrier onto the sand of a small harbour, and everything on it still works. Start its lifts, and they carry you and your tanks from the quay up to the deck. Take its catapults, and they shoot you off the bow in a jet. Blow up its guns, and you jump onto the deck from the sky. Two of the three open the way to the tower.'],
  ['24 Dec', 'The Hollow Mountain, built again', 'Real mountains now: three peaks with their ridges, two hidden valleys, and a road that finds its own way up. Four ways to attack, and every day the tunnels lead somewhere else and other slopes are loose.'],
  ['23 Dec', 'The Hollow Mountain', 'The third operation, 1944. A village in the valley, a fortress in the snow, and a mountain full of tunnels between them. A gun behind steel doors shells the road: hit it while the doors are open and tanks can drive up. Blow up the flak and paratroopers jump over the mountain. Take two gates and you walk through the rock. Whoever stands higher sees further, and loose rock comes down when something explodes on it.'],
  ['23 Dec', 'The Drowned Town', 'The second operation, and it is today. The defenders opened the dam and drowned a whole town. Shut the two sluices and the lake runs off: streets come up and tanks can follow. If they open one again, the flood comes back. Bring a barge full of explosives to the harbour gate, take the three watchtowers for the artillery. Two of the three open the way to the church.'],
  ['22 Dec', 'One Day has its own map', 'A town on a hill, a river round it on three sides, a castle and a white quarry. At dawn mist lies in the valley: nobody sees far down there, not even the enemy. Cross the river before it lifts. Tanks need the bridge, but on foot you can wade across at two shallow places.'],
  ['22 Dec', 'Operations: One Day', 'A new way to fight. The attackers have one day. Build the bridge, blow up two guns, silence the radio: do two of the three and the town square opens. Take it and hold it until night falls. The defenders put up cover at dawn and repair what breaks. Whoever has the guns can aim them. You find it in the War room, on the second page of the book.'],
  ['22 Dec', 'Vehicles break piece by piece', 'Where you hit a vehicle now matters. From the side a tank loses a track, from behind its engine, from the front its turret jams. You see the damage on it, and holding R brings each part back. A plane that is shot down can still be steered a little: jump, or take somebody with you.'],
  ['22 Dec', '80 new things in the crates', 'There are two crates now, one from 1944 and one from today, and you choose which one to open. Every level brings one. In them are block and splinter paint, titanium, wing tips, new signs, uniforms and smoke. In battle, your friends have their rank in front of their name.'],
  ['22 Dec', 'A room for you and your friends', 'Open a room under Friends and send the code or the link. Your friends stand in your headquarters with their names above them, everybody picks a side and says when they are ready, and you start the battle for all. Afterwards you meet in the same room again.'],
  ['22 Dec', 'Soldiers talk to each other', 'Your squad makes plans out loud, calls for help, talks to the wounded and says a few words about home when it is quiet. What they say fits what is happening, and they stop when the shooting starts.'],
  ['22 Dec', 'How soldiers fall', 'What hits somebody now decides how they go down: a last step with a hand on the wound, knees that give way, or thrown through the air by a blast. Blood stays on the ground and on the walls. Under Settings, Screen, you choose how much of it you see.'],
  ['22 Dec', 'Vehicles checked, one by one', 'Shots leave at the end of the barrel, tail rotors turn, and ship guns stand on the deck. The mortar on a tank is now part of the tank, in its paint, and it fires with a flash and a big cloud.'],
  ['22 Dec', 'Vehicles for whoever comes first', 'Jeeps stand at the roadside on every battlefield, away from the headquarters. They belong to nobody: get in and drive. Bots with a long way to go take them too, and bring their friends. One that is left behind or wrecked comes back somewhere else.'],
  ['22 Dec', 'Music and a living headquarters', 'Music in the headquarters, on the way to the battle and in the last minutes of a close round. The fire crackles, soldiers talk, trucks and planes pass by. Music has its own volume in the settings.'],
  ['22 Dec', 'New rifles on Dustline', 'Each army has a rifle of its own, medics carry a pump rifle, and scouts the heaviest rifle there is.'],
  ['22 Dec', 'Mastery', 'Every gun and every vehicle now has five steps, and so do the medic and the engineer. You climb them with the work each one is made for. Rings on the barrel show how far you are, and the last step is a gold version that no crate holds. You find them all in the arsenal.'],
  ['22 Dec', 'Playing with friends', 'There is a telephone in the headquarters now, under Friends. Open a battle and send your code, or type the code of a friend. Up to eight people fight in one war, and everybody sees what the others wear from their crates.'],
  ['22 Dec', 'Crates', 'Every new level can bring a crate, and so do three days of finished orders. It holds three things and you choose one: paint for guns, tanks, planes and ships, signs, uniforms, parachutes and coloured smoke. There are 80, they only change how things look, and nothing is for sale.'],
  ['22 Dec', 'A mortar on a tank', 'One tank on each side carries a mortar: stand still, press H and click where the bomb should land. Tanks throw flares with V, rockets no longer fly over a tank, and a tank that repairs itself cannot shoot.'],
  ['22 Dec', 'Orders of the day and medals', 'Three orders wait on the notice board every day, one of them for a certain battle. And there are 18 medals to earn, in bronze, silver and gold. The letter brings them in a case, and your service record keeps them.'],
  ['22 Dec', 'Playing on a laptop', 'The touchpad controls are new. Q aims at the nearest enemy, even while you walk, Space shoots and the arrow keys can aim too. Press P in a battle to switch them on or off.'],
  ['22 Dec', 'The new headquarters', 'The lobby is a real place now: choose the battle on the map table, read your orders on the notice board and look at the vehicles where they stand. Loading a battle shows you where you are going and what to do there.'],
  ['22 Dec', 'The gunship and the battleship', 'The AC-130 circles over Dustline and its crew shoots what they aim at. In Operation Fjord a player on the bridge can sail the Bismarck.'],
  ['22 Dec', 'Letters from headquarters', 'Everything you do for your side now earns experience. When a round ends a letter falls out of the sky and tells you what you earned, and you rise from Recruit to General. The game also speaks Italian, Spanish, French and German.'],
  ['22 Dec', 'Two new battlefields', 'Operation Fjord: Norway in winter, with a railway, new German tanks and the Bismarck, who comes for the side that is losing. Dustline: an inland air base with new tanks, jets and helicopters.'],
  ['20 Dec', 'Swim, and climb back aboard', 'Leave a ship at sea and you swim. Press E at the hull to get back on. The sky also moves on halfway through every round, and smoke screens are much bigger.'],
  ['20 Dec', 'Armour and blasts', 'Bullets now wear tanks down a little, and a bomb on top of a low wall reaches both sides. Tanks look and shoot further.'],
  ['19 Dec', 'Pick the next battlefield', 'After every round the players vote for the next map. Homing launchers, landing helicopters and jets that land on the Amber Coast runway.'],
  ['Soon', 'Operations', 'One side attacks, the other defends, and the battle moves from sector to sector.'],
];

// Where each vehicle's model lives: the file, and either the parts that make it up (by name prefix) or one named part. Models load when first looked at.
export const FILE = { old: 'vehicles', modern: 'modern', planes: 'planes', gulf: 'gulf' };
export const PARTS = { tiger: ['old', 'Tiger'], sherman: ['old', 'Sherman'], kubel: ['old', 'Kubel'], willys: ['old', 'Willys'], kodiak: ['modern', 'Kodiak'], lancer: ['modern', 'Lancer'], ranger: ['modern', 'Ranger'], bastion: ['modern', 'Bastion'], badger: ['gulf', 'Badger'],
  bismarck: ['rigged/bismarck', 'Bismarck'], ac130: ['rigged/ac130', 'Ac130', 1], xxi: ['rigged/typexxi', 'TypeXXI'], tigervi: ['rigged/tigervi', 'TigerVI'], t62: ['rigged/t62', 'T62'], panzer3: ['rigged/panzer3', 'Panzer3'], leichttraktor: ['rigged/leichttraktor', 'Leichttraktor'], vickers: ['rigged/vickers', 'Vickers'], bradley: ['rigged/bradley', 'Bradley'], btr82: ['rigged/btr82', 'Btr82'], su30: ['rigged/su30', 'Su30'], warthog: ['rigged/warthog', 'Warthog'], ka52: ['rigged/ka52', 'Ka52'], blackhawk: ['rigged/blackhawk', 'Blackhawk'],
  bf109: ['planes', 'Bf109', 1], stuka: ['planes', 'Stuka', 1], heinkel: ['planes', 'Heinkel', 1], mustang: ['planes', 'Mustang', 1], thunderbolt: ['planes', 'Thunderbolt', 1], mitchell: ['planes', 'Mitchell', 1], flak: ['planes', 'Flak'], bofors: ['planes', 'Bofors'],
  krait: ['modern', 'Krait', 1], viper: ['modern', 'Viper', 1], falcon: ['modern', 'Falcon', 1], wraith: ['modern', 'Wraith', 1], hornet: ['modern', 'Hornet', 1], wasp: ['modern', 'Wasp', 1], shade: ['gulf', 'Shade', 1], reaper: ['gulf', 'Reaper', 1] };
export const SHIPS = { torpedo: ['ships/destroyer'], sub: ['ships/submarine'], lander: ['ships/landing_transport'], sovereign: ['ships/gulf', 'sovereign'], corvette: ['ships/gulf', 'corvette'], typhoon: ['ships/gulf', 'typhoon'] };

/** A turntable at the top of the Vehicles page. Its own small canvas, so the camp scene stays as it is. */
class Viewer {
  constructor() {
    this.root = h('div.hub-view'); this.note = h('small', ''); this.cv = document.createElement('canvas'); this.root.append(this.cv, this.note); this.files = {}; this.model = null; this.turn = 0.6; this.want = null;
    this.r = new THREE.WebGLRenderer({ canvas: this.cv, alpha: true, antialias: true }); this.r.setPixelRatio(Math.min(2, devicePixelRatio)); this.r.outputColorSpace = THREE.SRGBColorSpace; this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(30, 2, 0.1, 100);
    const sun = new THREE.DirectionalLight('#fff1dc', 2.6); sun.position.set(4, 6, 5); this.scene.add(sun, new THREE.HemisphereLight('#cfd8e6', '#6b5a44', 1.5));
    this.stage = new THREE.Group(); this.scene.add(this.stage); this.loader = new GLTFLoader(); this.last = 0; this.loop = this.loop.bind(this); requestAnimationFrame(this.loop);
  }
  file(name) { return (this.files[name] ||= this.loader.loadAsync(`models/${FILE[name] || name}.glb`)); }
  async show(id) {
    this.want = id; const spec = PARTS[id] || SHIPS[id]; this.stage.clear(); this.model = null; if (!spec) { this.note.textContent = 'No model yet'; return; } this.note.textContent = 'Loading…';
    let g; try { g = await this.file(spec[0]); } catch { this.note.textContent = 'Model did not load'; return; } if (this.want !== id) return;
    const grp = new THREE.Group(); if (spec[0].startsWith('ships/')) { grp.add((spec[1] ? g.scene.getObjectByName(spec[1]) : g.scene).clone()); } else { const P = spec[1] + '_'; for (const o of g.scene.children) if (o.name.startsWith(P) && !/Link|Rocket|Chute/.test(o.name) && (!spec[2] || /Hull$/.test(o.name))) grp.add(o.clone()); }
    if (!grp.children.length) { this.note.textContent = 'No model yet'; return; } grp.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
    const box = new THREE.Box3().setFromObject(grp), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3()), k = 3.4 / Math.max(size.x, size.z, size.y * 1.3); grp.position.set(-mid.x, -box.min.y, -mid.z); const pivot = new THREE.Group(); pivot.add(grp); pivot.scale.setScalar(k); this.stage.add(pivot); this.model = pivot; this.note.textContent = ''; this.size = size.clone().multiplyScalar(k);
  }
  loop(t) {
    requestAnimationFrame(this.loop); if (!this.cv.isConnected) { this.last = t; return; } const dt = Math.min(0.1, (t - this.last) / 1000 || 0); this.last = t;
    const w = this.cv.clientWidth, hh = this.cv.clientHeight; if (w && (this.cv.width !== Math.round(w * this.r.getPixelRatio()) || this.cv.height !== Math.round(hh * this.r.getPixelRatio()))) { this.r.setSize(w, hh, false); this.cam.aspect = w / hh; this.cam.updateProjectionMatrix(); }
    if (this.model) { this.model.rotation.y += dt * this.turn; const s = this.size, d = Math.max(s.x, s.z, 1.6) * 1.05 + 1; this.cam.position.set(d * 0.62, s.y * 0.9 + d * 0.3, d * 0.72); this.cam.lookAt(0, s.y * 0.42, 0); }
    this.r.render(this.scene, this.cam);
  }
}

export class Hub {
  constructor(menu) { this.menu = menu; this.era = this.loaded = chosen().era; this.show = 'all'; this.viewer = null; this.pick = null; }
  /** The label under Deploy. */
  where() { const m = chosen(); return `${m.name}, ${NAMES[m.era]}`; }
  deploy() { location.href = chosen().url; }
  page(view) { return { map: () => this.war(), guns: () => this.vehicles(), board: () => this.records(), bombs: () => this.missions(), squad: () => ['Settings', this.menu.settings()], radio: () => this.news() }[view]?.() || ['', []]; }

  war() {
    const now = chosen(), redraw = () => this.menu.draw(); const tabs = h('div.hub-tabs'); for (const e of ['old', 'modern']) { const b = h('button', NAMES[e]); b.className = e === this.era ? 'on' : ''; b.onclick = () => { this.era = e; redraw(); }; tabs.append(b); }
    const list = MAPS.filter((m) => m.era === this.era).map((m) => { const b = h('button.hub-card', null, h('b', m.name), h('small', m.text)); if (m.id === now.id) b.classList.add('on'); b.onclick = () => { choose(m); if (m.era !== this.loaded) { location.reload(); return; } redraw(); this.menu.summary(); }; return b; });
    const go = h('button.hub-go', `Deploy: ${now.name}`); go.onclick = () => this.deploy();
    return ['War room', [h('p', 'Pick the era and the battlefield. Thirty-two against thirty-two; the players vote for the next map after every round. Changing the era rebuilds the camp.'), tabs, ...list, go]];
  }
  vehicles() {
    const view = (this.viewer ||= new Viewer()), rows = V.filter((v) => this.show === 'all' || v[2] === this.show); if (!rows.some((v) => v[0] === this.pick)) { this.pick = rows[0]?.[0]; view.show(this.pick); } else if (view.want !== this.pick) view.show(this.pick);
    const tabs = h('div.hub-tabs'); for (const [k, t] of [['all', 'All'], ['old', '1944'], ['modern', 'Today']]) { const b = h('button', t); b.className = k === this.show ? 'on' : ''; b.onclick = () => { this.show = k; this.menu.draw(); }; tabs.append(b); }
    const out = [view.root, h('p', 'Everything you can drive, fly or sail. Climb in with E. Pick one to turn it around. Skins and variants will come with missions.'), tabs];
    for (const [k, title] of Object.entries(KINDS)) {
      const list = rows.filter((v) => v[3] === k); if (!list.length) continue; out.push(h('h3', title));
      for (const [id, name, era, , hp, speed, seats, guns, about] of list) { const b = h('button.hub-vehicle', null, h('b', name, h('em', NAMES[era])), h('small', about || BLURB[k]), h('span', [`Health ${hp}`, speed ? `${speed} km/h` : '', `${seats} ${seats > 1 ? 'seats' : 'seat'}`].filter(Boolean).join(' · ')), guns ? h('span', guns) : null); if (id === this.pick) b.classList.add('on'); b.onclick = () => { this.pick = id; view.show(id); for (const o of b.parentNode.querySelectorAll('.hub-vehicle')) o.classList.toggle('on', o === b); view.root.scrollIntoView({ block: 'nearest' }); }; out.push(b); }
    }
    return ['Vehicles', out];
  }
  records() {
    const R = records(), D = this.menu.save.records, row = (a, b) => h('div.fact', null, h('span', a), h('b', String(b)));
    const out = R.rounds ? [h('h3', 'War'), row('Rounds played', R.rounds), row('Rounds won', R.wins), row('Kills', R.kills), row('Deaths', R.deaths), row('Most kills in a round', R.bestKills), row('Best score in a round', R.bestScore)] : [h('p', 'Nothing yet. Finish a round of war and it is written here.')];
    if (D?.runs) out.push(h('h3', 'Depot (the old mode)'), row('Best wave', D.wave), row('Runs', D.runs), row('Kills in total', D.allKills));
    const xp = total(), L = levelOf(xp); out.unshift(h('h3', 'Rank'), h('p.rank', null, h('b', rankOf(L.level)), h('span', `Level ${L.level}`)), Object.assign(h('div.rank-bar'), { style: `--k:${L.need ? L.have / L.need : 1}` }), h('p', L.need ? `${L.need - L.have} more for level ${L.level + 1}` : 'The highest rank there is')); return ['Records', out];
  }
  missions() { return ['Missions', [h('p', 'Every round brings experience, whatever you do for your side: taking and defending places, healing, repairing, bringing soldiers to the front. A letter tells you what you earned.'), h('h3', 'Planned'), h('p', 'Three daily orders, such as sink a ship or drive the train into a station.'), h('p', 'Crates: three things inside, and you choose one. Earned by playing, not bought.'), h('p', 'Mastery for every gun and vehicle, by what you contribute with it.')]]; }
  news() { return ['Battlefield news', NEWS.flatMap(([d, t, x]) => [h('h3', `${d}: ${t}`), h('p', x)])]; }
}
