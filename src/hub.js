// The camp's menu: Deploy, War room, Vehicles, Records, Missions, Settings, Battlefield news. Each is a station of the camp (lobby.js) with a page here.
// Deploying is one click: it goes to the battlefield you chose last.

const h = (spec, text, ...kids) => { const [tag, ...cls] = spec.split('.'), e = document.createElement(tag); if (cls.length) e.className = cls.join(' '); if (text != null) e.textContent = text; for (const k of kids) if (k) e.append(k); return e; };
const NAMES = { old: '1944', modern: 'Today' };
export const MAPS = [
  { id: 'old-town', era: 'old', name: 'Old Town', url: 'war.html', text: 'Farms, a windmill and a river town. Tanks and planes' },
  { id: 'cape-anvil', era: 'old', name: 'Cape Anvil', url: 'war.html?map=cape-anvil', text: 'Snowy islands, warships and a battleship in the ice' },
  { id: 'port-meridian', era: 'modern', name: 'Port Meridian', url: 'war.html?era=modern', text: 'A harbour city. Jets, helicopters and tanks' },
  { id: 'amber-coast', era: 'modern', name: 'Amber Coast', url: 'war.html?map=amber-coast', text: 'Desert, burning oil wells and the sea. Missile ships, bombers and tanks' },
];
const KEY = 'nml-map', get = (k) => { try { return localStorage.getItem(k); } catch { return null; } }, put = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private window */ } };
export const chosen = () => MAPS.find((m) => m.id === get(KEY)) || MAPS[0];
export const choose = (m) => { put(KEY, m.id); put('nml-era', m.era); };
export const records = () => { try { return JSON.parse(get('war-records')) || {}; } catch { return {}; } };

// Everything that drives, flies or sails in a war. kind: T tank, C car, P plane, J jet, H helicopter, B ship, S gun.
const KINDS = { T: 'Tanks', C: 'Cars', P: 'Planes', J: 'Jets', H: 'Helicopters', B: 'Ships', S: 'Guns against aircraft' }, BLURB = { T: 'Armoured, with a cannon and a machine gun', C: 'Fast and light, carries a few', P: 'Propeller aircraft', J: 'Fast, high, hard to hit', H: 'Hovers over the fight', B: 'Fights at sea and shells the coast', S: 'Fixed anti-aircraft gun' };
// id, name, era, kind, health, km/h, seats, weapons, about
const V = [
  ['tiger', 'Tiger', 'old', 'T', 1150, 31, 2, 'Tiger cannon, MG 34', 'Heavy and slow. Its cannon is the biggest on the 1944 field'],
  ['sherman', 'Sherman', 'old', 'T', 1000, 35, 2, 'Sherman cannon, Browning .30, Browning .50', 'Lighter and quicker than the Tiger, with a roof gun'],
  ['kubel', 'Kübelwagen', 'old', 'C', 320, 68, 3, 'MG 34', ''], ['willys', 'Willys jeep', 'old', 'C', 320, 70, 3, 'Browning .30', ''],
  ['bf109', 'Bf 109', 'old', 'P', 330, 191, 1, '', 'Fighter'], ['mustang', 'P-51 Mustang', 'old', 'P', 330, 198, 1, '', 'Fighter'], ['thunderbolt', 'P-47 Thunderbolt', 'old', 'P', 560, 173, 1, '', 'Ground attack'],
  ['stuka', 'Stuka', 'old', 'P', 520, 158, 2, 'MG 81', 'Tank hunter'], ['heinkel', 'He 111', 'old', 'P', 900, 137, 3, 'MG 81', 'Bomber'], ['mitchell', 'B-25 Mitchell', 'old', 'P', 900, 140, 3, 'Browning .50', 'Bomber'],
  ['flak', 'Flak 38', 'old', 'S', 420, 0, 1, 'Flak 38', 'Anti-aircraft gun'], ['bofors', 'Twin 20 mm', 'old', 'S', 420, 0, 1, 'Twin 20 mm', 'Anti-aircraft gun'],
  ['torpedo', 'Destroyer', 'old', 'B', 2600, 0, 5, '10.5 cm naval gun, Flak 38', 'Torpedoes and a big gun'], ['sub', 'Submarine', 'old', 'B', 2000, 0, 2, '8.8 cm deck gun', 'Dives out of sight'], ['lander', 'Landing boat', 'old', 'B', 1300, 0, 8, 'MG 34', 'Carries eight to the beach'],
  ['kodiak', 'Kodiak tank', 'modern', 'T', 1250, 40, 2, '120 mm cannon, coaxial gun, heavy machine gun', 'The main battle tank of today'],
  ['badger', 'Badger', 'modern', 'T', 700, 65, 4, '40 mm cannon, guided missiles', 'Missile carrier. Swims'], ['lancer', 'Lancer carrier', 'modern', 'T', 760, 54, 4, '30 mm autocannon, heavy machine gun', 'Carries four'], ['bastion', 'Bastion', 'modern', 'T', 820, 43, 2, 'Twin 35 mm, missiles', 'Anti-aircraft tank'],
  ['ranger', 'Ranger', 'modern', 'C', 420, 76, 3, 'Heavy machine gun', ''],
  ['krait', 'Krait', 'modern', 'J', 420, 259, 1, 'Bombs', 'Jet with bombs'], ['viper', 'Viper', 'modern', 'J', 450, 259, 1, 'Bombs', 'Jet with bombs'], ['falcon', 'Falcon', 'modern', 'J', 460, 245, 1, '', 'Strike jet'],
  ['wraith', 'Wraith', 'modern', 'J', 470, 238, 1, '', 'Stealth attack jet'], ['shade', 'Shade', 'modern', 'J', 620, 194, 1, 'Bombs', 'Stealth bomber'],
  ['hornet', 'Hornet', 'modern', 'H', 480, 86, 2, '', 'Attack helicopter'], ['wasp', 'Wasp', 'modern', 'H', 300, 112, 3, '', 'Scout helicopter, room for two'], ['reaper', 'Reaper', 'modern', 'H', 620, 83, 2, '', 'Heavy attack helicopter'],
  ['sovereign', 'Sovereign', 'modern', 'B', 5200, 0, 2, '127 mm gun, guided missiles', 'Flagship'], ['corvette', 'Corvette', 'modern', 'B', 2700, 0, 3, '76 mm gun, twin 30 mm', 'Fast missile ship'], ['typhoon', 'Typhoon', 'modern', 'B', 2900, 0, 1, '', 'Doomsday submarine'],
];
const NEWS = [
  ['20 Dec', 'Swim, and climb back aboard', 'Leave a ship at sea and you swim. Press E at the hull to get back on. The sky also moves on halfway through every round, and smoke screens are much bigger.'],
  ['20 Dec', 'Armour and blasts', 'Bullets now wear tanks down a little, and a bomb on top of a low wall reaches both sides. Tanks look and shoot further.'],
  ['19 Dec', 'Pick the next battlefield', 'After every round the players vote for the next map. Homing launchers, landing helicopters and jets that land on the Amber Coast runway.'],
  ['Soon', 'Operations', 'One side attacks, the other defends, and the battle moves from sector to sector.'],
  ['Soon', 'The AC-130', 'A gunship that circles over the fight and shoots what you aim at.'],
];

export class Hub {
  constructor(menu) { this.menu = menu; this.era = this.loaded = chosen().era; this.show = 'all'; }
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
    const tabs = h('div.hub-tabs'); for (const [k, t] of [['all', 'All'], ['old', '1944'], ['modern', 'Today']]) { const b = h('button', t); b.className = k === this.show ? 'on' : ''; b.onclick = () => { this.show = k; this.menu.draw(); }; tabs.append(b); }
    const out = [h('p', 'Everything you can drive, fly or sail. Climb in with E. Skins and variants will come with missions.'), tabs];
    for (const [k, title] of Object.entries(KINDS)) { const rows = V.filter((v) => v[3] === k && (this.show === 'all' || v[2] === this.show)); if (!rows.length) continue; out.push(h('h3', title)); for (const [, name, era, , hp, speed, seats, guns, about] of rows) out.push(h('div.hub-vehicle', null, h('b', name, h('em', NAMES[era])), h('small', about || BLURB[k]), h('span', [`Health ${hp}`, speed ? `${speed} km/h` : '', `${seats} ${seats > 1 ? 'seats' : 'seat'}`].filter(Boolean).join(' · ')), guns ? h('span', guns) : null)); }
    return ['Vehicles', out];
  }
  records() {
    const R = records(), D = this.menu.save.records, row = (a, b) => h('div.fact', null, h('span', a), h('b', String(b)));
    const out = R.rounds ? [h('h3', 'War'), row('Rounds played', R.rounds), row('Rounds won', R.wins), row('Kills', R.kills), row('Deaths', R.deaths), row('Most kills in a round', R.bestKills), row('Best score in a round', R.bestScore)] : [h('p', 'Nothing yet. Finish a round of war and it is written here.')];
    if (D?.runs) out.push(h('h3', 'Depot (the old mode)'), row('Best wave', D.wave), row('Runs', D.runs), row('Kills in total', D.allKills));
    return ['Records', out];
  }
  missions() { return ['Missions', [h('p', 'Challenges, special scenarios and rewards are on their way: levels, experience, and skins for your guns and vehicles.'), h('h3', 'Planned'), h('p', 'Daily challenges, such as sink a ship or hold a flag for five minutes.'), h('p', 'Experience and levels for every round you play.'), h('p', 'Crates with skins, earned by playing, not bought.')]]; }
  news() { return ['Battlefield news', NEWS.flatMap(([d, t, x]) => [h('h3', `${d}: ${t}`), h('p', x)])]; }
}
