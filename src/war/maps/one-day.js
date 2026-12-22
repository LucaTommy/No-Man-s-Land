// The Loop, 1944: a town on a hill, and a river that runs round it on three sides. The operation One Day is fought here (../operation.js).
// `goals` stand in for the places of the map: three machines (`lock`), the heart of the town, and two camps on each side where soldiers
// start. The machines find a free spot close to where they are written down here.

const TOWN = [-60, 0], KEEP = [-64, -160], H = Math.PI / 2, STONE = { solid: true, hp: 60 };
/** What is left of the castle: a wall round a yard, higher in some places than in others, and a tower at one corner. */
const castle = () => {
  const out = [], put = (x, z, yaw, floors, name = 'Wall_Stone_3x3_B') => { for (let i = 0; i < floors; i++) out.push({ do: 'piece', by: 'K', at: [x, z], name: i === floors - 1 && floors > 1 ? 'Wall_Stone_End_3x3m_B' : i % 2 ? 'Wall_Stone_Window_3x3m_B' : name, yaw, with: { ...STONE, y: i * 3 - 0.3, solid: i === 0 } }); };
  // [how many floors stand], from one corner to the next; 0 is a gap you can walk through
  [2, 1, 1, 0, 2, 2, 1, 0].forEach((n, i) => put(-10.5 + i * 3, -9, 0, n)); [1, 0, 0, 1, 2, 1, 0, 1].forEach((n, i) => put(-10.5 + i * 3, 9, 0, n)); [2, 1, 0, 1, 1, 2].forEach((n, i) => put(-12, -7.5 + i * 3, H, n)); [0, 1, 1, 0, 0, 1].forEach((n, i) => put(12, -7.5 + i * 3, H, n));
  for (const [x, z, yaw] of [[-15, -12, 0], [-15, -9, 0], [-16.5, -10.5, H], [-13.5, -10.5, H]]) put(x, z, yaw, 4); return out;
};
const chalk = (n, r, hp, size) => Array.from({ length: n }, (_, i) => { const a = 1.75 + (i / (n - 1)) * 5.05, d = r + (i % 3) * 1.4; return { do: 'piece', by: 'Q', at: [Math.cos(a) * d, Math.sin(a) * d], name: i % 4 ? 'Rock_Large' : 'Rock_Sharp', yaw: i * 2.4, with: { solid: true, hp, s: size + (i % 5) * 0.13, tint: [2.3, 2.4, 2.35] } }; });

export default {
  rule: 'operation', id: 'one-day', name: 'One Day', rounds: ['dawn'], size: [1280, 960], pace: [0.79, 1.2],
  seeds: { craters: 58, fields: 23, places: 31, country: 1907 }, hills: { base: 4.2, waves: [[190, 3.6, 3, 8, 5], [84, 1.8, 2, 1, 6], [37, 0.7, 4, 0, 7]] },
  // Mist lies in the valley at dawn, below `top` metres. In it nobody sees much further than `sight`.
  mist: { top: 9, sight: 32 }, lift: [[8, 146, 92, 84, 11], [-330, 20, 150, 150, 3]], pit: { x: 12, z: 160, r: 27, h: 2.6, open: 0.75 }, fords: [[119, -139, 17], [119, 163, 17]], chalk: [12, 160, 40],
  places: [
    { id: 'C', name: 'Loop Town', x: TOWN[0], z: TOWN[1], r: 76, lay: 15, kind: 'town', stand: [7, 6] }, { id: 'K', name: 'The Castle', x: KEEP[0], z: KEEP[1], r: 23, lay: 18.5, kind: 'bunker', bare: true },
    { id: 'Q', name: 'The Quarry', x: 12, z: 160, r: 22, soft: true, up: 0, kind: 'bridge', bare: true }, { id: 'B', name: 'The Bridge', x: 172, z: -8, r: 20, up: -1, kind: 'bridge', bare: true }, { id: 'M', name: 'The Watermill', x: 34, z: -188, r: 9, soft: true, up: 0, kind: 'mill', bare: true },
    { id: 'V', name: 'The Village', x: 305, z: 130, r: 46, up: 1.5, kind: 'village', silo: true }, { id: 'E', name: 'The Orchard', x: 285, z: -190, r: 36, up: 3, kind: 'farm' }, { id: 'F', name: 'The Farm', x: -345, z: -92, r: 34, up: 1, kind: 'farm', silo: true }, { id: 'W', name: 'The Windmill', x: -330, z: 140, r: 30, up: 7, kind: 'mill' },
  ],
  bases: [{ x: -486, z: 4, r: 34, up: 1, name: 'German headquarters' }, { x: 486, z: 4, r: 34, up: 1, name: 'American headquarters' }],
  roads: [
    { w: 3.1, p: [[-640, 14], [-486, -6], [-400, -30], [-290, -46], [-200, -18], [-130, -6], [-60, 0], [-14, -14], [24, -44], [62, -34], [98, -14], [146, -8], [200, -10], [300, -28], [400, -8], [486, 0], [640, -8]] },
    { w: 2.4, p: [[-60, 0], [-72, 52], [-64, 92], [-24, 112], [30, 108], [66, 128], [62, 172], [38, 178], [14, 162]] }, { w: 2.4, p: [[-60, 0], [-46, -56], [-66, -100], [-52, -130], [-60, -158]] }, { w: 2.2, p: [[-52, -130], [-16, -146], [8, -168], [30, -180]] },
    { w: 2.3, p: [[98, -14], [106, 40], [94, 92], [66, 128]] }, { w: 2.3, p: [[98, -14], [96, -70], [62, -118], [20, -140], [-16, -146]] }, { w: 2.4, p: [[-290, -46], [-286, 40], [-326, 128], [-410, 90], [-486, -6]] }, { w: 2.2, p: [[-326, 128], [-200, 116], [-110, 92], [-64, 92]] },
    { w: 2.4, p: [[300, -28], [286, -100], [284, -180], [380, -120], [486, 0]] }, { w: 2.4, p: [[300, -28], [318, 50], [305, 130], [400, 80], [486, 0]] }, { w: 2.2, p: [[200, -10], [196, 80], [190, 170], [240, 180], [305, 130]] }, { w: 2.2, p: [[200, -10], [192, -100], [170, -160], [230, -200], [284, -180]] },
    { w: 2.6, paved: true, p: [[-112, -40], [-62, -58], [-18, -50], [0, -8], [-12, 42], [-62, 56], [-112, 40], [-122, 0], [-112, -40]] },
  ],
  cobbles: [[TOWN[0], TOWN[1], 78]], squares: [[TOWN[0], 0, 17.5]],
  river: [[-440, -480, 9], [-350, -345, 8], [-205, -262, 9], [-60, -246, 8], [62, -200, 8], [134, -100, 7.5], [146, -8, 6.5], [138, 96, 8], [82, 214, 9], [-40, 256, 8], [-190, 254, 9], [-335, 338, 9], [-430, 480, 9]],
  trenches: [[[118, -72], [112, -52], [119, -34]], [[122, 12], [114, 34], [121, 58], [112, 78]], [[62, -164], [76, -152], [88, -136]], [[56, 196], [40, 208], [18, 212]], [[82, -24], [76, -4], [84, 18]], [[176, -62], [184, -40], [177, -26]], [[178, 12], [186, 36], [178, 60]], [[-176, -70], [-186, -44], [-178, -30]], [[-176, 20], [-186, 46], [-176, 70]]],
  waste: [[186, 0, 38, 130, 70], [104, 4, 24, 96, 40], [150, -170, 40, 36, 22], [140, 190, 40, 40, 22], [30, 60, 34, 24, 10], [40, 226, 50, 14, 10]],
  sets: { town: ['House_Medieval_Medium', 'House_Medieval_Big', 'House_Medieval_Large', 'House_Pirate_Medium', 'House_Medieval_Small', 'House_Medieval_Medium', 'Building_House_Big', 'Building_House_Block_Apocalypse_Main'], village: ['House_Medieval_Small', 'House_Medieval_Medium', 'House_Medieval_Big', 'Farm_House', 'House_Pirate_New'] },
  build: [
    { do: 'house', by: 'C', at: [-30, -4], name: 'Church_Medieval', yaw: H, sure: true }, { do: 'house', by: 'C', at: [6, 9], name: 'Fountain', yaw: 0, sure: true, with: { solid: [5.6, 1.1, 5.6], small: true } }, { do: 'piece', by: 'C', at: [-10, 10], name: 'Statue_Knight', yaw: 0.6, with: { solid: [1.5, 5, 1.4], hp: 3 } },
    ...castle(), ...chalk(34, 29.5, 30, 1.5), ...chalk(22, 35, 30, 1.1),
    { do: 'house', by: 'M', at: [3, -10], name: 'House_Medieval_Medium', yaw: 0.35, sure: true }, { do: 'piece', by: 'M', at: [0.9, -15.4], name: 'Wagon_Wheels_Back', yaw: 1.92, with: { solid: true, hp: 20, s: 3.6, y: -0.8 } }, { do: 'house', by: 'M', at: [18, 2], name: 'House_Medieval_Small', yaw: -0.9 }, { do: 'scatter', by: 'M', n: 26, ring: [5, 24], names: ['Logs', 'Crate_Box', 'Barrel_Old', 'Wheelbarrow', 'Wagon_Base', 'Hay_Pile'], hp: 0.7, gap: 1 },
    { do: 'street', by: 'C', names: 'town', reach: 84, gap: 0.9, skip: 0.1, clear: 18 }, { do: 'street', by: 'V', names: 'village', reach: 52, gap: 1.6, skip: 0.2, clear: 15 }, { do: 'street', by: 'F', names: ['Farm_House', 'House_Medieval_Small'], reach: 40, gap: 3, skip: 0.6, clear: 16 },
    { do: 'blocks', by: 'C', n: 260, ring: [28, 76], names: 'town', gap: 2.2 },
    // Vineyard walls run round the hill, one above the other.
    ...[[92, 62], [106, 72], [121, 82]].map(([r, n]) => ({ do: 'ring', by: 'C', n, r, name: 'Fence_Stone', hp: 1.5, gap: 0.2, tint: [0.62, 0.57, 0.5] })),
    ...[[-13, -12, 0], [-9.6, -12, 0], [13, -8, H], [13, -4.6, H], [-13, 13, 0], [3, 15, 0], [6.4, 15, 0], [-15, 3, H]].map(([x, z, yaw]) => ({ do: 'piece', by: 'C', at: [x, z], name: 'Sandbags_Straight', yaw, with: { solid: true, hp: 1.4 } })),
    { do: 'scatter', by: 'C', n: 220, ring: [8, 78], names: ['Crate_Box', 'Crate_Supply', 'Barrel_Old', 'Barrel_Old', 'Wagon_Base', 'Bench_Wood', 'Hay_Pile', 'Logs', 'Well', 'Barricade_Tank', 'Sandbags_Straight', 'Sandbags_Straight'], hp: 0.7, gap: 0.9, tough: { Well: 3 } },
    { do: 'scatter', by: 'C', n: 160, ring: [86, 132], names: ['Fence_Vineyard', 'Fence_Vineyard', 'Fence_Vineyard', 'Bush_Medium', 'Rock_Large'], hp: 0.6, gap: 0.8 },
    { do: 'scatter', by: 'K', n: 40, ring: [5, 34], names: ['Rubble_Concrete_Apocalypse_B', 'Rock_Large', 'Sandbags_Straight', 'Sandbags_Straight', 'Crate_Supply', 'Crate_Army_A', 'Stone_Flat'], hp: 1.6, gap: 1.4 },
    { do: 'scatter', by: 'Q', n: 46, ring: [6, 25], names: ['Crate_Supply', 'Sandbags_Straight', 'Sandbags_Straight', 'Barrel_Old', 'Wheelbarrow', 'Logs', 'Wagon_Base'], hp: 1.2, gap: 1.4 },
    { do: 'scatter', by: 'B', n: 54, ring: [6, 34], names: ['Sandbags_Straight', 'Sandbags_Straight', 'Barricade_Tank', 'Crate_Supply', 'Crate_Box', 'Barrel_Old', 'Wagon_Base'], hp: 1.2, gap: 1.1 },
    { do: 'house', by: 'F', at: [-17, -8], name: 'Farm_House', yaw: 0.3 }, { do: 'house', by: 'F', at: [14, -18], name: 'Farm_House', yaw: -1.2 }, { do: 'scatter', by: 'F', n: 90, ring: [6, 38], names: ['Haystack', 'Haystack', 'Hay_Pile', 'Hay_Cube', 'Hay_Sheaf', 'Wagon_Base', 'Crate_Box', 'Barrel_Old', 'Logs', 'Well'], hp: 0.6, gap: 1, size: { Hay: [1, 1.35] } },
    { do: 'mill', by: 'W', at: [-11, -9], yaw: 0.7 }, { do: 'house', by: 'W', at: [14, -12], name: 'House_Medieval_Small', yaw: -0.6 }, { do: 'ring', by: 'W', n: 12, r: 19, name: 'Fence_Stone', hp: 1.5, gap: 0.2, tint: [0.62, 0.57, 0.5] }, { do: 'scatter', by: 'W', n: 54, ring: [5, 30], names: ['Hay_Pile', 'Crate_Box', 'Barrel_Old', 'Sandbags_Straight', 'Sandbags_Straight', 'Rock_Large'], hp: 1, gap: 1.1 },
    { do: 'house', by: 'E', at: [-16, 8], name: 'Farm_House', yaw: 1.1 }, { do: 'house', by: 'E', at: [15, -14], name: 'House_Medieval_Small', yaw: -0.5 }, { do: 'scatter', by: 'E', n: 80, ring: [6, 40], names: ['Fence_Picket', 'Hay_Pile', 'Crate_Box', 'Barrel_Old', 'Wagon_Base', 'Sandbags_Straight', 'Sandbags_Straight', 'Logs'], hp: 0.9, gap: 1.1 },
    { do: 'scatter', by: 'V', n: 130, ring: [7, 48], names: ['Fence', 'Fence', 'Hay_Pile', 'Crate_Box', 'Barrel_Old', 'Wagon_Base', 'Well', 'Sandbags_Straight', 'Sandbags_Straight', 'Logs', 'Haystack'], hp: 0.8, gap: 0.9 },
  ],
  fires: [[-92, -30], [-26, 26], [-58, 62], [-34, 132], [-98, -140], [310, 106], [-327, -106], [176, 18], [104, -46], [288, -170], [98, 70]], fields: 52, hedges: 90,
  orchards: [[262, -224, 7, 6], [318, -214, 6, 6], [262, -160, 5, 4], [350, 160, 6, 5], [-410, -160, 6, 6], [-210, 170, 5, 5], [380, 60, 6, 6], [-150, 180, 6, 5]],
  ruins: [[-178, -200], [-110, 190], [220, 240], [210, -260], [-400, 160], [400, -260], [-420, -180], [240, 60], [-210, 60], [420, 200], [360, -90]],
  wrecks: [['Sherman', 176, 26, 1], ['Sherman', 190, -46], ['Tiger', 88, 40, 1], ['Tiger', 60, -96], ['Sherman', 200, 140, 1], ['Sherman', 230, -120], ['Tiger', -170, 30], ['Sherman', 340, 20]], cars: [[-98, 66], [230, 20], [-210, -40], [320, 70], [-250, 90], [250, -150]],
  stage: { x: -52, z: 9, a: 2.62 },
  op: {
    att: 1, heart: '★', need: 2, gen: [16, -186], mast: [-62, -158], goals: [
      { id: '1', name: 'The Bridge', x: 146, z: -8, r: 26, stand: [15, 6], lock: 'bridge' }, { id: '2', name: 'The Guns', x: 12, z: 160, r: 28, lock: 'guns' }, { id: '★', name: 'Town Square', x: -60, z: 0, r: 34, stand: [7, 6] }, { id: '3', name: 'The Radio', x: -12, z: -174, r: 34, lock: 'radio' },
      { id: 'V', name: 'The Village', x: 305, z: 130, r: 46, camp: 1 }, { id: 'E', name: 'The Orchard', x: 285, z: -190, r: 38, camp: 1 }, { id: 'F', name: 'The Farm', x: -345, z: -92, r: 34, camp: 0 }, { id: 'W', name: 'The Windmill', x: -330, z: 140, r: 30, camp: 0 },
    ],
  },
};
