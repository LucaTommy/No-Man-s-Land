// The Drowned Town, today: a town in a lake behind a dam. The defenders opened the sluices and drowned it; whoever turns the wheels up on
// the dam decides how high the water stands. The operation of the same name is fought here (../drowned.js).
// At high water (`lake.high`) people walk on the dykes, wade through the gaps blown into them, or swim. At low water the streets are dry.

const CHURCH = [0, 10], DAM = -182, HIGH = 2.8, TOP = 3.08, H = Math.PI / 2, smooth = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); }, lerp = (a, b, k) => a + (b - a) * k;
/** The old ship channel: deep enough at low water too. The barge comes this way. */
export const CHANNEL = [[262, 130], [214, 136], [160, 124], [112, 94], [68, 66]];
/** The path along the channel, which people take beside the barge. */
export const PATH = [[268, 114], [212, 120], [164, 107], [118, 78], [80, 54], [58, 52]];
const DYKES = [
  { w: 4.4, p: [[262, 0], [200, -4], [137, 2], [80, 8], [30, 10]], gaps: [[137, 2]] }, { w: 4.4, p: [[-262, 0], [-190, 10], [-120, -4], [-70, 2], [-30, 8]] },
  { w: 4, p: [[2, -20], [10, -62], [8, -108], [4, -148]], gaps: [[10, -62]] }, { w: 3.6, p: [[190, -4], [160, -50], [120, -92], [62, -104], [8, -108]], gaps: [[88, -99]] },
  { w: 3.8, p: [[-22, 34], [-54, 78], [-98, 108], [-160, 100], [-236, 76]] }, { w: 3.6, p: [[-98, 108], [-70, 158], [-44, 224]] }, { w: 3.4, p: [[26, 34], [58, 52]] }, { w: 3.4, p: PATH },
];
/** Three watchtowers: where people stand, and the tower itself beside it. */
export const TOWERS = [[120, -92], [8, -108], [-98, 108]], POSTS = [[125, -95], [14, -105], [-103, 112]], QUAY = [58, 50];
const off = (pts, x, z) => { let best = 1e9; for (let i = 1; i < pts.length; i++) { const [a, b] = pts[i - 1], dx = pts[i][0] - a, dz = pts[i][1] - b, t = Math.min(1, Math.max(0, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz))); best = Math.min(best, Math.hypot(x - a - dx * t, z - b - dz * t)); } return best; };

const lake = {
  high: HIGH, dammed: 5.7, box: [-290, -200, 290, 240],
  /** Behind the dam: nobody goes there. */
  behind: (x, z) => z < DAM - 5.4 && Math.abs(x) < 236,
  /** Nothing is built in the channel. */
  free: (x, z) => off(CHANNEL, x, z) > 13,
  /** How the ground lies: `h` is what the hills would make of it. */
  mould(x, z, h, noise) {
    const r = Math.hypot(x / 258, (Math.max(z, -108) - 20) / 194) + 0.05 * noise(x / 46, z / 46, 5) + 0.02 * noise(x / 17, z / 17, 6); let y = lerp(0.12 + 0.28 * noise(x / 30, z / 30, 8), Math.max(h, 3.8), smooth((r - 0.84) / 0.2));
    const c = off(CHANNEL, x, z); if (c < 15) y = Math.min(y, lerp(-2.4, y, smooth((c - 4.6) / 9)));
    for (const D of DYKES) { const d = off(D.p, x, z); if (d > 24) continue; let top = TOP; for (const [a, b] of D.gaps || []) top = lerp(1.75, top, smooth((Math.hypot(x - a, z - b) - 8) / 5)); if (D.p[3]?.[1] === -148) top = lerp(top, 7, smooth((-146 - z) / 30)); y = Math.max(y, top - Math.max(0, d - D.w) * 0.55); }
    y = Math.max(y, 4.9 - Math.max(0, Math.hypot(x - CHURCH[0], z - CHURCH[1]) - 33) * 0.34, 3.3 - Math.max(0, Math.hypot(x - QUAY[0], z - QUAY[1]) - 12) * 0.5); for (const [a, b] of TOWERS) y = Math.max(y, 3.2 - Math.max(0, Math.hypot(x - a, z - b) - 9) * 0.5);
    if (z < DAM + 40) {      // the dam, and the water it holds back
      const X = Math.abs(x), side = Math.max(0, X - 196) * 0.1; if (z < DAM - 5) y = lerp(3.4, Math.max(h, 7.4), smooth((X - 178 + 34 * noise(x / 60, z / 60, 9) + 12 * noise(x / 21, z / 21, 4) + Math.max(0, DAM - 40 - z) * 0.24) / 44)); const s = z - DAM, wall = 7 - side - (s > 6.5 ? (s - 6.5) * lerp(8, 0.5, smooth((X - 170) / 40)) : s < -5 ? (-5 - s) * 1.5 : 0); y = Math.max(y, wall);
      const ramp = Math.abs(x - 4); if (s > 4 && ramp < 14) y = Math.max(y, lerp(7, TOP, smooth((s - 4) / 32)) - Math.max(0, ramp - 4) * 0.7);
    }
    return y;
  },
};

/** The dam in concrete: two rows of slabs against its face, a low wall along the edge, open where the way comes up from the town. */
const dam = () => {
  const out = [], put = (x, z, name, yaw, at, more = {}) => out.push({ do: 'piece', by: 'D', at: [x, z - DAM], name, yaw, with: { solid: true, hp: 99, at, ...more } });
  for (let x = -176; x <= 176; x += 3.96) { if (Math.abs(x - 4) < 9) continue; put(x, DAM + 7.6, 'Military_Wall', 0, 3.55); put(x, DAM + 7.65, 'Military_Wall', 0, 0); put(x, DAM - 5.6, 'Military_Wall', 0, 3.6); }
  for (let x = -174; x <= 174; x += 2.6) { if (Math.abs(x - 4) > 7 && Math.abs(Math.abs(x) - 60) > 3) put(x, DAM + 6.1, 'Barrier_Concrete', 0, 6.85, { hp: 9 }); put(x, DAM - 5, 'Barrier_Concrete', 0, 6.9, { hp: 9 }); } return out;
};
const at = (by, list, more = {}) => list.map(([x, z, name, yaw = 0, w = {}]) => ({ do: 'piece', by, at: [x, z], name, yaw, with: { solid: true, hp: 6, ...more, ...w } }));

export default {
  rule: 'operation', id: 'drowned-town', name: 'The Drowned Town', modern: true, gulf: true, kits: ['city', 'winter'], lake, rounds: ['dawn'], size: [1280, 960], pace: [0.98, 1.02],
  mood: { label: 'After the flood', az: 236, el: 40, sun: ['#fff0d8', 5], sky: ['#9dc0d6', 2], ground: '#66705c', env: ['#8fb2c4', '#e6e6d2', 0.85], fog: ['#b4c8c8', 0.0085, 2.3, 0.8], dust: 0.12, dustCol: '#e4ecec', cloud: 0.4, wind: [1.3, 0.5], sat: 1, con: 1.1, vig: 0.32, lift: '#cfe2e6', gain: '#fff2de', smoke: 0.8, rim: 0.5, sky2: ['#4c86ac', '#f0ead8', 0, 1.1] },
  seeds: { craters: 77, fields: 12, places: 64, country: 2026 }, hills: { base: 6, waves: [[180, 3.4, 6, 2, 5], [80, 1.7, 1, 4, 6], [34, 0.6, 3, 2, 7]] },
  places: [
    { id: 'C', name: 'The Church', x: CHURCH[0], z: CHURCH[1], r: 34, soft: true, up: 0, kind: 'town', bare: true }, { id: 'L', name: 'The Drowned Town', x: 0, z: 20, r: 214, soft: true, up: 0, kind: 'town', bare: true }, { id: 'D', name: 'The Dam', x: 0, z: DAM, r: 26, soft: true, up: 0, kind: 'bunker', bare: true },
    { id: 'V', name: 'The Campsite', x: 330, z: -128, r: 40, up: 4.5, kind: 'village' }, { id: 'E', name: 'The Boatyard', x: 318, z: 140, r: 40, lay: 4.6, kind: 'village', bare: true }, { id: 'F', name: 'The Farm', x: -340, z: -118, r: 38, up: 4.5, kind: 'farm', silo: true }, { id: 'W', name: 'The Sawmill', x: -322, z: 136, r: 38, up: 3.5, kind: 'farm' },
  ],
  bases: [{ x: -510, z: 6, r: 34, up: 4.5, name: 'Iron Pact headquarters' }, { x: 510, z: 6, r: 34, up: 4.5, name: 'Coalition headquarters' }],
  roads: [
    { w: 3.1, p: [[640, 4], [510, -8], [390, -16], [300, -4], [262, 0], [200, -4], [137, 2], [80, 8], [30, 10]] }, { w: 3.1, p: [[-640, 4], [-510, -8], [-390, -14], [-300, -2], [-262, 0], [-190, 10], [-120, -4], [-70, 2], [-30, 8]] },
    { w: 2.6, p: [[2, -20], [10, -62], [8, -108], [4, -148], [4, -181]] }, { w: 2.4, p: [[190, -4], [160, -50], [120, -92], [62, -104], [8, -108]] }, { w: 2.5, p: [[-22, 34], [-54, 78], [-98, 108], [-160, 100], [-236, 76], [-322, 136]] }, { w: 2.3, p: [[-98, 108], [-70, 158], [-44, 224], [-10, 290]] },
    { w: 2.1, p: [[318, 140], [268, 114], [212, 120], [164, 107], [118, 78], [80, 54], [58, 52], [26, 34]] }, { w: 3, p: [[-330, -118], [-260, -170], [-206, -182], [-100, -182], [0, -182], [100, -182], [206, -182], [260, -172], [330, -128]] },
    { w: 2.5, p: [[510, -8], [430, -90], [330, -128], [310, -60], [300, -4], [306, 70], [318, 140], [430, 90], [510, -8]] }, { w: 2.5, p: [[-510, -8], [-430, -90], [-340, -118], [-318, -60], [-300, -2], [-312, 70], [-322, 136], [-430, 90], [-510, -8]] },
    // the streets under the water
    { w: 3, paved: true, p: [[-206, -40], [-150, -52], [-90, -56], [-40, -60], [10, -62], [60, -58], [104, -50], [150, -46]] }, { w: 3, paved: true, p: [[-74, -156], [-78, -100], [-86, -56], [-88, 0], [-80, 44], [-54, 78], [-20, 116], [6, 150], [20, 196]] }, { w: 2.8, paved: true, p: [[66, -150], [70, -104], [72, -56], [80, 8], [84, 50]] },
    { w: 2.6, paved: true, p: [[-150, 156], [-90, 150], [-30, 150], [6, 150], [60, 146], [110, 150], [160, 160]] }, { w: 2.6, paved: true, p: [[-150, -52], [-148, 0], [-150, 50], [-160, 100]] },
  ],
  cobbles: [[CHURCH[0], CHURCH[1], 34]], squares: [[0, 10, 18]], river: [[-1700, 1400, 3], [-1720, 1420, 3]],
  trenches: [[[296, -60], [286, -44], [292, -26]], [[290, 26], [284, 48], [292, 70]], [[-284, -60], [-276, -40], [-284, -22]], [[-282, 24], [-276, 46], [-284, 64]], [[238, -196], [248, -182], [244, -164]], [[-238, -196], [-248, -182], [-244, -164]]],
  waste: [[300, 0, 30, 90, 46], [-296, 0, 28, 80, 30], [250, -178, 34, 26, 18], [-250, -178, 34, 26, 14]],
  sets: { town: ['House_Medieval_Medium', 'House_Medieval_Big', 'House_Medieval_Large', 'Building_House_Big', 'Building_House_Middle', 'Building_House_Block_Old_Apocalypse', 'House_Medieval_Large', 'Building_House_Block_Apocalypse', 'House_Pirate_Medium', 'House_Medieval_Big'], cabins: ['Building_Cabin_Small', 'Building_Cabin_Big', 'Cabin_Beach', 'Building_Cabin_Small'] },
  build: [
    { do: 'house', by: 'C', at: [-14, -16], name: 'Church_Medieval', yaw: H, sure: true }, { do: 'piece', by: 'C', at: [9, 14], name: 'Statue_Knight', yaw: -0.8, with: { solid: [1.5, 5, 1.4], hp: 3 } }, ...dam(),
    ...POSTS.map(([x, z], i) => ({ do: 'piece', by: 'L', at: [x, z - 20], name: 'Military_Tower', yaw: [0.4, -H, 2.6][i], with: { solid: [5, 9, 6], hp: 99 } })),
    { do: 'street', by: 'L', names: 'town', reach: 205, gap: 1.1, skip: 0.16, clear: 46 }, { do: 'blocks', by: 'L', n: 460, ring: [48, 178], names: 'town', gap: 2.4 },
    { do: 'street', by: 'C', names: ['House_Medieval_Large', 'House_Medieval_Big', 'Building_House_Big'], reach: 40, gap: 1.4, skip: 0.2, clear: 22 },
    ...at('L', [[-150, -90, 'Water_Tower_Medium', 0.4, { hp: 99 }], [150, 34, 'Water_Tower_Medium', 1.2, { hp: 99 }], [30, 186, 'Industry_Factory_Old_Apocalypse', 0.2, { hp: 99 }], [-150, 34, 'Industry_Factory_Hall_Apocalypse', H, { hp: 99 }]]),
    ...at('L', [[-40, -78, 'Bus_Passenger_Destroyed_Apocalypse', 1.4], [96, -78, 'Bus_School_Apocalypse', 0.3], [-108, 34, 'Car_Truck_Tanker_Destroyed_Apocalypse', 0.9], [44, 126, 'Bus_Passenger_Apocalypse', 1.8], [-36, 132, 'Military_Truck_Apocalypse', 2.2]], { hp: 12 }),
    { do: 'scatter', by: 'L', n: 420, ring: [40, 196], names: ['Car_Broken_Apocalypse', 'Car_Destroyed_Apocalypse', 'Car_Destroyed_Apocalypse_B', 'Rubble_Apocalypse_A', 'Rubble_Apocalypse_D', 'Rubble_Concrete_Apocalypse_A', 'Rubble_Concrete_Apocalypse_B', 'Rubble_Concrete_Apocalypse_F', 'Tree_Dead', 'Tree_Dead_Log_A', 'Crate_Box', 'Barrel_Old', 'Lamp_City_Apocalypse_B', 'Rock_Large', 'Barrier_Concrete'], hp: 3, gap: 1.2 },
    { do: 'scatter', by: 'L', n: 150, ring: [60, 200], names: ['Power_Line_Pole_Apocalypse_A', 'Tree_Dead', 'Tree_Torn_A', 'Tree_Dead'], hp: 6, gap: 2 },
    ...[[-13, 20, 0.2], [-9.6, 20.6, 0.2], [14, -2, H], [14, 1.4, H], [16, 24, 2.4], [-24, 6, H], [4, 32, 0], [7.4, 32, 0], [22, 16, H], [2, -26, 0]].map(([x, z, yaw]) => ({ do: 'piece', by: 'C', at: [x, z], name: 'Sandbags_Straight', yaw, with: { solid: true, hp: 1.4 } })),
    { do: 'scatter', by: 'C', n: 90, ring: [7, 40], names: ['Sandbags_Straight', 'Sandbags_Straight', 'Barrier_Concrete', 'Crate_Supply', 'Crate_Army_A', 'Barrel_Old', 'Bench_Wood', 'Gravestone', 'Gravestone_Round', 'Barricade_Tank'], hp: 1.2, gap: 1.1 },
    { do: 'scatter', by: 'D', n: 60, ring: [16, 150], names: ['Sandbags_Straight', 'Barrier_Concrete', 'Crate_Supply', 'Barrel_Old'], hp: 1.4, gap: 1 },
    ...at('E', [[-22, 14, 'Boat_Fishing', 2.2, { hp: 99 }], [18, -20, 'Boat_Fishing_Apocalypse', 0.6, { hp: 99 }], [26, 22, 'Boat_Speed', 1.1], [-34, -12, 'Crane_Port', H, { hp: 99 }]]), { do: 'house', by: 'E', at: [6, 20], name: 'Building_Warehouse', yaw: 0.1 },
    { do: 'scatter', by: 'E', n: 110, ring: [7, 44], names: ['Cargo_Shipping_Blue', 'Cargo_Shipping_orange', 'Cargo_Shipping_white', 'Crate_Supply', 'Crate_Box', 'Barrel_Old', 'Planks_Stack', 'Sandbags_Straight', 'Sandbags_Straight', 'Barrier_Concrete', 'Boat'], hp: 1.6, gap: 1.2 },
    { do: 'street', by: 'V', names: 'cabins', reach: 48, gap: 3, skip: 0.3, clear: 13 }, { do: 'scatter', by: 'V', n: 110, ring: [6, 44], names: ['Military_Tent', 'Bench_Wood', 'Crate_Box', 'Crate_Supply', 'Barrel_Old', 'Logs', 'Sandbags_Straight', 'Sandbags_Straight', 'Car_Van_Long', 'Car_Pickup_Modern'], hp: 1.2, gap: 1.3 },
    { do: 'house', by: 'F', at: [-17, -8], name: 'Farm_House', yaw: 0.3 }, { do: 'house', by: 'F', at: [14, -18], name: 'Farm_House', yaw: -1.2 }, { do: 'scatter', by: 'F', n: 100, ring: [6, 40], names: ['Haystack', 'Hay_Pile', 'Hay_Cube', 'Wagon_Base', 'Crate_Box', 'Crate_Supply', 'Barrel_Old', 'Logs', 'Sandbags_Straight', 'Barrier_Concrete'], hp: 0.9, gap: 1.1, size: { Hay: [1, 1.3] } },
    { do: 'house', by: 'W', at: [-14, -10], name: 'Building_Warehouse', yaw: 0.5 }, { do: 'street', by: 'W', names: 'cabins', reach: 42, gap: 3, skip: 0.4, clear: 14 }, { do: 'scatter', by: 'W', n: 120, ring: [6, 42], names: ['Logs', 'Logs', 'Log', 'Planks_Stack', 'Planks_Stack', 'Crate_Box', 'Barrel_Old', 'Wheelbarrow', 'Sandbags_Straight', 'Barrier_Concrete'], hp: 1.1, gap: 1.1 },
  ],
  fires: [[-6, 24], [16, 4], [320, -112], [300, 152], [-326, -132], [-306, 120]], fields: 26, hedges: 60,
  orchards: [[400, 170, 5, 5], [-410, -170, 6, 5], [-420, 190, 5, 5], [420, -190, 5, 4]], ruins: [[380, 60], [-380, 60], [400, -260], [-400, 260], [150, 330], [-160, 340]],
  wrecks: [], cars: [], fleet: [['t62', 't62', 'btr82', 'badger_0', 'ranger_0', 'ranger_0'], ['kodiak_1', 'kodiak_1', 'badger_1', 'badger_1', 'bradley', 'ranger_1', 'ranger_1']], squadron: [['ka52'], ['blackhawk']], harbours: [[], []],
  stage: { x: 6, z: 16, a: 2.4 },
  op: {
    att: 1, heart: '★', need: 2, wheels: [[-17, DAM + 3.9], [25, DAM + 3.9]], goals: [
      { id: '1', name: 'The Sluices', x: 4, z: DAM, r: 28, lock: 'sluice' }, { id: '2', name: 'The Barge', x: PATH[0][0], z: PATH[0][1], r: 15, lock: 'barge' }, { id: '3', name: 'The Watchtowers', x: TOWERS[1][0], z: TOWERS[1][1], r: 14, lock: 'tower' }, { id: '★', name: 'The Church', x: CHURCH[0], z: CHURCH[1], r: 33, stand: [2, -2] },
      { id: 'V', name: 'The Campsite', x: 330, z: -128, r: 42, camp: 1 }, { id: 'E', name: 'The Boatyard', x: 318, z: 140, r: 42, camp: 1 }, { id: 'F', name: 'The Farm', x: -340, z: -118, r: 38, camp: 0 }, { id: 'W', name: 'The Sawmill', x: -322, z: 136, r: 38, camp: 0 },
    ],
  },
};
