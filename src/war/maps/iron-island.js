// Iron Island, today: a storm has thrown an aircraft carrier onto the sand of a small harbour, her bow to the open sea and her side
// against the quay. The operation of the same name is fought here (../island.js); how one stands on her is worked out in ../carrier.js.
// West of her a beach with wrecks, east of her the container port, south of both the town.

const H = Math.PI / 2, smooth = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); }, lerp = (a, b, k) => a + (b - a) * k;
/** The carrier: her middle, and how high the flight deck lies. */
export const SHIP = { x: 0, z: -10, y: 15 };
/** The lifts at her starboard side: they come down to the quay. `w` across the ship, `d` along it. */
export const LIFTS = [{ x: 33.8, z: -16.7, w: 12.8, d: 19.6 }, { x: 33.8, z: 89.7, w: 12.8, d: 19.6 }], QUAY = 1.7;
/** Ways aboard: from [x, z, height] to [x, z, height], `w` wide. */
export const RAMPS = [
  { kind: 'crane', w: 6.4, a: [86, -62, 1.6], b: [25.5, -62, 15] }, { kind: 'road', w: 7, a: [0, 214, 1.2], b: [0, 153.5, 15] },
  { kind: 'pier', w: 6.4, a: [-98, 24, -0.1], b: [-34.8, 24, 15] }, { kind: 'pier', w: 6.4, a: [-80, -98, -0.7], b: [-14.5, -98, 15] },
];
export const CATAPULTS = [[-9, -96], [7, -88]], CONTROL = [50, 37], FLAK = [[-28, 62], [14, 104]], ZONE = [0, 70];
const S = 196, Q = 25, N = -150;
/** Metres to the edge of the water: above 0 on land. */
const dry = (x, z, noise) => {
  const west = -120 + 11 * noise(z / 46, 3, 5) + 4 * noise(z / 15, 1, 6) - Math.max(0, -130 - z) * 0.9, east = z > N ? Q : Q + (N - z) * 1.5 + 13 * noise(z / 30, 7, 4) * smooth((N - z) / 20), south = S + (x < -70 ? 9 * noise(x / 30, 2, 8) : 0); return Math.max(west - x, x - east, z - south);
};
const harbour = {
  dry,
  /** How the ground lies: `h` is what the hills would make of it. */
  mould(x, z, h, noise) {
    const d = dry(x, z, noise), quay = x > -70 && z > N - 6; if (d < 0) { const deep = Math.max(0, -214 - z) * 0.05 + Math.max(0, -222 - z) * 0.06, bed = -1.42 + 0.18 * noise(x / 13, z / 13, 5) - deep; return quay && (x > 0 ? -d < 40 && Q - x < 40 : true) && z > N ? bed : Math.max(bed, -0.62 + d * 0.055); }
    if (quay) { const in_ = Math.max(x - 176, z - 236, N + 8 - z); return lerp(QUAY, Math.max(h, 2), smooth(in_ / 50)); }
    return lerp(-0.62 + d * 0.07, Math.max(h, 1.4), smooth(d / 60));
  },
};
const JETS = [[-26, -34, 0.5], [-28, -12, 0.42], [-27, 98, 0.5], [30, 118, 2.3], [18, 74, 2.8], [16, -44, 2.7], [-25, 34, 0.45], [6, 14, 0.2]];
const COLOURS = ['Blue', 'orange', 'white', 'red', 'green'], hash = (a, b) => { const s = Math.sin(a * 12.9 + b * 78.2) * 43758.5; return s - Math.floor(s); };
const put = (x, z, name, yaw = 0, w = {}) => ({ do: 'piece', by: 'S', at: [x - SHIP.x, z - SHIP.z], name, yaw, with: { solid: true, hp: 99, ...w } });
const box = (x, z, yaw, up = 0, y = QUAY, more = {}) => put(x, z, `Cargo_Shipping_${COLOURS[Math.floor(hash(x + up * 3, z) * 5)]}`, yaw, { at: y + up * 2.62, ...more });
/** Rows of containers between two roads: stacks up to three high, with lanes to walk through and holes to climb out of a fight. */
const yard = (x0, x1, z0, z1) => { const out = []; for (let x = x0; x <= x1; x += x % 2 ? 2.75 : 6.6) for (let z = z0; z <= z1; z += 6.4) { const k = hash(x, z * 1.7); if (k < 0.26 || Math.abs(z - (z0 + z1) / 2) < 3.4) continue; for (let u = 0; u < (k < 0.55 ? 1 : k < 0.86 ? 2 : 3); u++) out.push(box(x, z + (hash(z, x) - 0.5) * 0.7, 0, u)); } return out; };
const port = () => [
  ...yard(75, 118, -48, 20), ...yard(75, 118, 52, 128), ...yard(142, 170, 48, 60),
  put(48, 134, 'Crane_Docks', 0), put(48, -112, 'Crane_Docks', 0), put(48, 172, 'Crane_Docks', 0), put(48, -141, 'Lighthouse', 0),
  ...[[158, -30, H], [158, -6, H], [158, 84, H], [158, 108, H], [158, 132, H]].map(([x, z, y]) => put(x, z, 'Building_Warehouse', y)), put(100, 168, 'Building_Port_Sea', 0), put(100, -104, 'Building_Warehouse', 0), put(100, -122, 'Building_Warehouse', 0), put(160, -100, 'Industry_Building', 0),
  ...[[56, 12, 0.2], [70, 66, 0.05], [122, -20, 0], [123, 80, 0.1], [90, 32, H], [150, 26, H + 0.1], [70, -96, 0.3], [57, 104, 3.1]].map(([x, z, y]) => put(x, z, 'Car_Truck_Cargo', y, { hp: 4, car: true })),
  ...[[45, 58], [45, 8], [45, -36], [45, 104], [69, 30], [69, -30], [70, 142], [124, 124], [124, -50]].map(([x, z], i) => put(x, z, 'Lamp_Road_Double', i % 2 ? 0 : H, { solid: [0.5, 8, 0.5], hp: 2 })),
  // Cover on the open edge between the switch and the lifts.
  ...[[46, 24, 0.3], [44, 50, -0.2], [52, 62, H], [46, 72, 0.1], [54, -8, H], [48, 2, 0.4], [54, -30, 0], [34, 44, H], [32, 28, H + 0.2]].map(([x, z, y]) => box(x, z, y)), ...[[49, 32], [55, 44], [57, 28], [50, 88], [48, -20], [56, 78]].map(([x, z], i) => put(x, z, 'Barrier_Concrete', i, { hp: 5 })),
];
/** The deck: aircraft nobody could save, containers that slid across it, sandbags and barriers of the defenders. */
const deck = () => [
  ...JETS.map(([x, z, y], i) => put(x, z, 'Deck_Jet', y, { solid: [15, 3.4, 3.2], hp: 3.4, car: true, tint: i % 3 ? null : [0.8, 0.8, 0.82] })),
  ...[[-14, -60, 0.2], [-10, -63, 1.2], [20, 4, 0.9], [14, 58, 0.1], [-14, 66, H], [-20, 10, 0.3], [4, 128, 0.2], [-6, 104, H], [22, -26, 0.1], [-8, -26, H], [2, -46, 0.5]].map(([x, z, y]) => box(x, z, y, 0, SHIP.y)), box(-14, -60, 0.2, 1, SHIP.y), box(14, 58, 0.1, 1, SHIP.y),
  ...[[-13, -84, 0], [11, -78, 0], [-12, -108, 0], [10.5, -104, 0], [0, -76, H], [-12, 48, 0.4], [2, 26, H], [12, 32, 0.5], [-4, 54, H], [-33, 58, 0], [-23, 70, H], [8, 100, 0], [18, 110, H], [-16, 86, 0.3], [6, 78, H], [20, 44, 0], [-20, -2, H], [10, -10, 0.3], [-4, 2, H], [-30, -48, 0.4]].map(([x, z, y]) => put(x, z, 'Sandbags_Straight', y, { hp: 3 })),
  ...[[-1, -112, H], [-1, -98, H], [-14, 24, 0.2], [8, 48, H], [-10, 36, 0.7], [-2, 90, H], [24, 92, 0], [22, -6, 0], [-16, -40, H]].map(([x, z, y]) => put(x, z, 'Barrier_Concrete', y, { hp: 5 })), put(6, -58, 'Helicopter_Broken_Apocalypse', 1.1, { hp: 5 }), put(-22, 112, 'Helicopter_Broken_Apocalypse', 2.2, { hp: 5 }),
  { do: 'scatter', by: 'S', n: 46, box: [-34, -90, 60, 230], names: ['Crate_Box', 'Crate_Army_A', 'Barrel_Old', 'Crate_Supply'], hp: 1, gap: 1 },
];
/** The beach: boats the storm threw up, containers washed ashore and in the shallows, on the way to the two gangways. */
const beach = () => [
  ...[[-139, -34, 0.5], [-134, 74, -0.6], [-150, 132, 1.3], [-126, -84, 2.4]].map(([x, z, y]) => put(x, z, 'Boat_Fishing', y, { y: -0.7, hp: 20 })), ...[[-128, 6, 0.4], [-124, 44, 1.2], [-131, 104, 0.2], [-136, -62, 1.7], [-112, -112, 0.3]].map(([x, z, y]) => put(x, z, 'Boat_Speed', y, { y: -0.3, hp: 4 })),
  ...[[-133, 20, 0.3], [-121, 27, 1.4], [-116, 12, 0.8], [-108, 30, 0.1], [-128, -50, 1.2], [-118, -96, 0.5], [-100, -88, 1.3], [-104, -106, 0.2], [-140, 50, 0.6], [-96, 10, 0.4], [-88, 36, 1.1], [-92, -110, 0.9]].map(([x, z, y]) => box(x, z, y, 0, 0, { at: undefined, y: -0.5 })), put(-147, 16, 'Helicopter_Broken_Apocalypse', 0.7, { hp: 6 }),
  { do: 'scatter', by: 'S', n: 40, box: [-176, -110, 50, 230], names: ['Rock_Large', 'Barricade_Tank', 'Log', 'Crate_Box', 'Sandbags_Straight', 'Dock_Wood'], hp: 2, gap: 1 },
];
/** Four camps: tents, crates and a wall towards the enemy. */
const camp = (by, face) => [...[[-14, -14, 0.2], [-15, 6, H], [12, -16, 0]].map(([x, z, yaw]) => ({ do: 'piece', by, at: [x * face, z], name: 'Military_Tent', yaw, with: { solid: true, hp: 3 } })), { do: 'scatter', by, n: 34, ring: [9, 34], names: ['Sandbags_Straight', 'Barrier_Concrete', 'Crate_Army_A', 'Crate_Supply', 'Barrel_Old', 'Sandbags_Straight', 'Car_Broken_Apocalypse'], hp: 2, gap: 1 }];

export default {
  rule: 'operation', id: 'iron-island', name: 'Iron Island', modern: true, gulf: true, kits: ['city', 'winter', 'deck'], carrier: SHIP, harbour, coast: true, swell: true, rounds: ['dawn'], size: [1280, 960], pace: [1.03, 0.92],
  mood: { label: 'After the storm', az: 250, el: 42, sun: ['#fff0d8', 5], sky: ['#9dc0d6', 2], ground: '#66705c', env: ['#8fb2c4', '#e6e6d2', 0.85], fog: ['#b4c8c8', 0.0085, 2.3, 0.8], dust: 0.12, dustCol: '#e4ecec', cloud: 0.4, wind: [1.3, 0.5], sat: 1, con: 1.1, vig: 0.32, lift: '#cfe2e6', gain: '#fff2de', smoke: 0.8, rim: 0.5, sky2: ['#4c86ac', '#f0ead8', 0, 1.1] },
  moods: {
    dawn: { label: 'The end of the storm', az: 118, el: 30, sun: ['#c4d2dc', 2.7], sky: ['#9fb3c4', 3], ground: '#5c6466', env: ['#6d8090', '#a9bac5', 0.95], fog: ['#6b7983', 0.022, 2.2, 0.95], lamps: 0.8, wet: 1, rain: 1, dust: 0, cloud: 0.2, wind: [2.3, 0.9], sat: 0.88, con: 1.05, vig: 0.42, lift: '#bfd2e0', gain: '#f2f6ff', smoke: 0.5, rim: 1.2, sky2: ['#26313b', '#6c7c89', 0, 1.5], key: 17, far: 'thunder' },
    field: { label: 'After the storm', az: 214, el: 44, sun: ['#fff0d8', 4.2], sky: ['#9dbace', 2], ground: '#66705c', env: ['#8fb2c4', '#e2e4d6', 0.8], fog: ['#aebfc2', 0.0105, 2.3, 0.85], wet: 0.45, cloud: 0.55, wind: [1.5, 0.6], sat: 0.98, con: 1.1, vig: 0.32, lift: '#cfe2e6', gain: '#fff4e4', smoke: 0.8, rim: 0.5, sky2: ['#4f7f9f', '#e6e6dc', 0, 1.1] },
    dusk: { label: 'Low sun over the harbour', az: 262, el: 21, sun: ['#ffb46a', 7.6], sky: ['#a99ab4', 2.3], ground: '#7a6a56', env: ['#8090ac', '#f6c496', 1], fog: ['#d8a880', 0.0125, 2.1, 0.85], lamps: 0.7, dust: 0.1, cloud: 0.3, wind: [0.9, 0.3], sat: 1.06, con: 1.12, vig: 0.38, lift: '#cdbfd8', gain: '#ffe6c8', smoke: 0.7, rim: 1.1, sky2: ['#46587e', '#ffb878', 0, 1.2] },
  },
  seeds: { craters: 41, fields: 9, places: 88, country: 2031 }, hills: { base: 4, waves: [[180, 3, 6, 2, 5], [80, 1.5, 1, 4, 6], [34, 0.5, 3, 2, 7]] },
  places: [
    { id: 'S', name: 'The Carrier', x: SHIP.x, z: SHIP.z, r: 150, soft: true, up: 0, kind: 'bunker', bare: true }, { id: 'P', name: 'The Port', x: 106, z: 30, r: 90, soft: true, up: 0, kind: 'bunker', bare: true }, { id: 'T', name: 'Harbour Town', x: 10, z: 292, r: 74, soft: true, up: 0, kind: 'town' },
    { id: 'E', name: 'Container Yard', x: 262, z: -58, r: 44, up: 0, kind: 'village', bare: true }, { id: 'V', name: 'The Fish Market', x: 268, z: 190, r: 42, up: 0, kind: 'village' }, { id: 'W', name: 'The Beach Camp', x: -286, z: -52, r: 40, up: 0, kind: 'village', bare: true }, { id: 'F', name: 'The Boat Sheds', x: -262, z: 184, r: 40, up: 0, kind: 'farm' },
  ],
  bases: [{ x: -510, z: 60, r: 34, up: 1, name: 'Iron Pact headquarters' }, { x: 510, z: 60, r: 34, up: 1, name: 'Coalition headquarters' }],
  roads: [
    { w: 3.6, paved: true, p: [[-640, 70], [-510, 74], [-400, 120], [-300, 190], [-200, 246], [-90, 262], [10, 264], [110, 258], [200, 236], [300, 176], [400, 110], [510, 74], [640, 70]] },
    { w: 3.4, paved: true, p: [[60, -132], [62, -60], [62, 36], [62, 120], [64, 190], [66, 260]] }, { w: 3.2, paved: true, p: [[62, 36], [120, 34], [190, 20], [262, -20], [360, 10], [510, 48]] }, { w: 3, paved: true, p: [[62, -60], [130, -66], [200, -58], [262, -58]] }, { w: 3, paved: true, p: [[128, -66], [130, 34], [134, 140], [150, 246]] },
    { w: 2.8, p: [[262, -20], [268, 80], [268, 190]] }, { w: 2.6, p: [[-510, 60], [-400, 10], [-300, -50], [-200, -40], [-146, 0], [-138, 80], [-150, 180], [-200, 246]] }, { w: 2.6, p: [[-300, -50], [-290, 60], [-262, 184]] }, { w: 2.8, paved: true, p: [[-90, 262], [-70, 330], [10, 344], [90, 326], [110, 258]] }, { w: 3, paved: true, p: [[0, 262], [0, 224]] },
  ],
  cobbles: [], squares: [], river: [[-1700, 1400, 3], [-1720, 1420, 3]],
  trenches: [[[-150, -60], [-158, -36], [-150, -14]], [[-150, 40], [-158, 64], [-152, 90]], [[196, -110], [188, -90], [194, -70]], [[196, 60], [188, 84], [196, 108]]],
  waste: [[-150, 20, 26, 90, 26], [190, 0, 26, 100, 22], [0, 280, 90, 26, 26]],
  sets: { town: ['Building_House_Big', 'Building_House_Middle', 'Building_House_Block_Old_Apocalypse', 'House_Medieval_Large', 'Building_House_Block_Apocalypse', 'Building_House_Big'], cabins: ['Building_Cabin_Small', 'Building_Cabin_Big', 'Cabin_Beach', 'Building_Cabin_Small'] },
  build: [
    { do: 'street', by: 'T', names: 'town', reach: 96, gap: 1.4, skip: 0.2, clear: 6 }, { do: 'scatter', by: 'T', n: 160, ring: [6, 96], names: ['Car_Broken_Apocalypse', 'Car_Van_Long', 'Barrier_Concrete', 'Sandbags_Straight', 'Crate_Box', 'Barrel_Old', 'Rubble_Concrete_Apocalypse_A'], hp: 2, gap: 1.2 },
    ...port(), ...deck(), ...beach(), ...camp('E', 1), ...camp('V', 1), ...camp('W', -1), ...camp('F', -1), { do: 'blocks', by: 'V', names: 'cabins', n: 9, ring: [18, 44], gap: 2 }, { do: 'blocks', by: 'F', names: 'cabins', n: 9, ring: [18, 44], gap: 2 },
  ],
  fires: [[-140, 30], [90, 80], [262, -40], [-280, -40]], fields: 14, hedges: 40, orchards: [], ruins: [[380, 200], [-380, 220], [400, -160], [-400, -140]],
  wrecks: [], cars: [], fleet: [['t62', 't62', 'btr82', 'badger_0', 'ranger_0', 'ranger_0'], ['kodiak_1', 'kodiak_1', 'badger_1', 'badger_1', 'bradley', 'ranger_1', 'ranger_1']], squadron: [['krait', 'ka52'], ['viper', 'blackhawk']], harbours: [[], []],
  stage: { x: 0, z: 40, a: 2.4 },
  op: {
    att: 1, heart: '★', need: 2, goals: [
      { id: '1', name: 'The Lifts', x: 56, z: 37, r: 26, lock: 'lifts' }, { id: '2', name: 'The Catapults', x: 0, z: -92, r: 24, lock: 'cats' }, { id: '3', name: 'The Deck Guns', x: -6, z: 84, r: 30, lock: 'flak' }, { id: '★', name: 'The Tower', x: 4, z: 40, r: 26 },
      { id: 'E', name: 'Container Yard', x: 262, z: -58, r: 44, camp: 1 }, { id: 'V', name: 'The Fish Market', x: 268, z: 190, r: 42, camp: 1 }, { id: 'W', name: 'The Beach Camp', x: -286, z: -52, r: 40, camp: 0 }, { id: 'F', name: 'The Boat Sheds', x: -262, z: 184, r: 40, camp: 0 },
    ],
  },
};
