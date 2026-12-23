// The Hollow Mountain, 1944: a village in a green valley, a road that winds up three terraces of rock, and a fortress in the snow on top.
// The operation of the same name is fought here (../hollow.js). The mountain stands across the whole map: people climb it on the road, on
// steep paths or through the tunnels inside, tanks only on the road. The far side, where the defenders come from, is gentle.

const H = Math.PI / 2, smooth = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); }, lerp = (a, b, k) => a + (b - a) * k, clamp01 = (x) => Math.min(1, Math.max(0, x));
/** The four gates into the mountain: x, z, and which way they look. 0 is the defenders' own, on the far side; the others go up from 1 to 3. */
export const GATES = [
  { x: -222, z: 52, yaw: -H, name: 'The Back Gate' }, { x: 84, z: -58, yaw: H, name: 'The Low Gate' }, { x: 2, z: 98, yaw: H, name: 'The Middle Gate' }, { x: -64, z: -22, yaw: H, name: 'The High Gate' },
];
/** The gun in its hole in the rock, the two anti-aircraft guns, and where paratroopers come down. */
export const CAVE = { x: 0, z: 6, yaw: H }, FLAK = [[-36, -158], [-52, -186]], ZONE = [-46, 56], SUMMIT = [-132, 0];

const TOP = 62, crest = (z) => -132 + 16 * Math.sin(z / 120), tall = (z) => 1 - 0.42 * smooth((Math.abs(z) - 60) / 330);
// The terraces, from the top down: where the drop begins (metres from the crest), how wide it is, the height above it and below it.
const STEPS = [[42, 13, 62, 50.5], [106, 14, 48, 35.5], [184, 15, 33.5, 19.5], [264, 15, 17.5, 6]];
const PADS = [[SUMMIT[0], SUMMIT[1], 36, 62], [CAVE.x + 9, CAVE.z, 11, 34.5], [FLAK[0][0], FLAK[0][1], 13, 47], [FLAK[1][0], FLAK[1][1], 13, 46.5], [ZONE[0], ZONE[1], 12, 49.5], [GATES[0].x - 6, GATES[0].z, 8, 48], [GATES[1].x + 7, GATES[1].z, 8, 19], [GATES[2].x + 7, GATES[2].z, 8, 34.5], [GATES[3].x + 7, GATES[3].z, 8, 50]];

const peak = {
  snow: 47, wood: 33,
  /** How the ground lies: `h` is what the hills would make of it. */
  mould(x, z, h, noise) {
    const out = smooth((Math.abs(z) - 190) / 130), e = x - crest(z) + (7 + 15 * out) * noise(x / 64, z / 64, 31) + 3.5 * noise(x / 19, z / 19, 32), T = tall(z); let y;
    if (e < 0) y = lerp(TOP, h + 23, smooth((-e - 34) / 190)) * lerp(1, T, smooth(1 + e / 260)) + 2.2 * noise(x / 38, z / 38, 33) * smooth(-e / 60);
    else {
      y = TOP; for (const [at, wide, hi, lo] of STEPS) { const w = wide * (0.86 + 0.14 * noise(x / 90 + at, z / 34, 34)), d = e - at - (wide - w) / 2; if (d <= 0) { break; } y = lerp(hi, lo, clamp01(d / w)); }
      // Between two drops the ground falls a little, from `lo` of the one above to `hi` of the one below.
      for (let i = 0; i < STEPS.length - 1; i++) { const a = STEPS[i][0] + STEPS[i][1], b = STEPS[i + 1][0]; if (e > a && e < b) y = lerp(STEPS[i][3], STEPS[i + 1][2], (e - a) / (b - a)); }
      if (e < 42) y = TOP; const low = STEPS[3][0] + STEPS[3][1]; if (e > low) y = lerp(6, h, smooth((e - low) / 46)); else y = lerp(6, y, T) + 0.7 * noise(x / 17, z / 17, 35);
    }
    for (const [a, b, r, to] of PADS) { const d = Math.hypot(x - a, z - b); if (d < r + 7) y = lerp(to, y, smooth((d - r) / 7)); } return y;
  },
};

const STONE = { solid: true, hp: 90 }, piece = (by, x, z, name, yaw, more) => ({ do: 'piece', by, at: [x, z], name, yaw, with: { solid: true, hp: 1.6, ...more } });
/** The fortress: a round wall two floors high towards the valley, open where the roads and the path come in, a keep and three bunkers. */
const fort = () => {
  const out = [], put = (x, z, yaw, floors, from = 0) => { for (let i = from; i < floors; i++) out.push(piece('S', x, z, i % 2 ? 'Wall_Stone_Window_3x3m_B' : 'Wall_Stone_3x3_B', yaw, { ...STONE, y: i * 3 - 1.5, solid: i === 0 })); }, N = 58, R = 27.8;
  for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2, g = (((a * 180) / Math.PI) + 360) % 360, gap = [[66, 13], [196, 13], [305, 9], [140, 7], [252, 7], [18, 6]].some(([m, w]) => Math.abs(((g - m + 540) % 360) - 180) < w); if (!gap) put(Math.cos(a) * R, Math.sin(a) * R, -a + H, i % 11 === 4 ? 1 : 2); }
  for (const [x, z, yaw] of [[-13, -13, 0], [-10, -13, 0], [-13, -7, 0], [-10, -7, 0], [-14.5, -11.5, H], [-14.5, -8.5, H], [-8.5, -11.5, H], [-8.5, -8.5, H]]) put(x, z, yaw, 5);
  return [...out, { do: 'house', by: 'S', at: [17, -10], name: 'Bunker_Big', yaw: 1.9, sure: true }, { do: 'house', by: 'S', at: [-15, 13], name: 'Bunker_Medium001', yaw: 2.4, sure: true }, { do: 'house', by: 'S', at: [20, 8], name: 'Bunker_Medium001', yaw: H, sure: true }];
};
/** Sandbags in half a circle, open towards the mountain. */
const nest = (by, x, z, r, a0, n = 5, step = 0.62) => Array.from({ length: n }, (_, i) => { const a = a0 + (i - (n - 1) / 2) * step; return piece(by, x + Math.cos(a) * r, z + Math.sin(a) * r, 'Sandbags_Straight', -a + H); });

export default {
  rule: 'operation', id: 'hollow-mountain', name: 'The Hollow Mountain', peak, rounds: ['dawn'], size: [1280, 960], pace: [1.42, 0.66],
  seeds: { craters: 41, fields: 8, places: 19, country: 1917 }, hills: { base: 4.6, waves: [[170, 2.4, 2, 5, 5], [76, 1.2, 4, 1, 6], [33, 0.5, 1, 3, 7]] },
  places: [
    { id: 'S', name: 'The Fortress', x: SUMMIT[0], z: SUMMIT[1], r: 34, soft: true, up: 0, kind: 'bunker', bare: true }, { id: 'V', name: 'The Village', x: 246, z: 122, r: 46, up: 1, kind: 'village' }, { id: 'E', name: 'The Sawmill', x: 244, z: -168, r: 38, up: 1, kind: 'farm' },
    { id: 'F', name: 'The Barracks', x: -334, z: -122, r: 38, up: 1, kind: 'farm', bare: true }, { id: 'W', name: 'The Alpine Huts', x: -330, z: 134, r: 36, up: 1, kind: 'farm' },
  ],
  bases: [{ x: -510, z: 4, r: 34, up: 1, name: 'German headquarters' }, { x: 510, z: 4, r: 34, up: 1, name: 'American headquarters' }],
  // A third number at a point of a road says how high it lies there: the road is cut into the slope.
  roads: [
    { w: 3.3, p: [[640, 0], [510, -10], [400, -18], [300, -24], [214, -36, 6], [178, -66, 8.5], [156, -108, 14], [138, -132, 17.4], [116, -128, 18.6], [106, -92, 19], [102, -40, 19.2], [96, 10, 19.6], [84, 62, 25], [68, 104, 30.5], [48, 128, 33.8], [28, 116, 34.2], [22, 74, 34.6], [22, 10, 34.8], [18, -44, 35.4], [2, -88, 41], [-16, -122, 46.4], [-34, -130, 48], [-48, -98, 49.4], [-50, -40, 50], [-54, 16, 50.6], [-70, 58, 56], [-96, 60, 61], [-116, 34, 62], [-130, 6, 62], [-168, -12, 61], [-226, -22, 52], [-300, -20, 34], [-400, -14], [-510, -8], [-640, 0]] },
    { w: 2.4, p: [[300, -24], [290, 50], [246, 122], [360, 96], [510, -10]] }, { w: 2.4, p: [[300, -24], [288, -92], [244, -168], [360, -126], [510, -10]] }, { w: 2.2, p: [[214, -36, 6], [208, 40], [246, 122]] }, { w: 2.2, p: [[214, -36, 6], [214, -100], [244, -168]] },
    { w: 2.4, p: [[-300, -20], [-316, -70], [-334, -122], [-420, -80], [-510, -8]] }, { w: 2.4, p: [[-300, -20], [-306, 60], [-330, 134], [-420, 90], [-510, -8]] }, { w: 2, p: [[-306, 60], [-266, 62, 41], [-230, 52, 48]] },
    // Paths straight up the rock: for boots only.
    { w: 1.3, foot: true, p: [[172, 40, 6], [160, 40, 8], [138, 42, 17], [112, 34, 18.6]] }, { w: 1.3, foot: true, p: [[80, -110, 19], [70, -108, 21], [48, -106, 33], [34, -96, 34.6]] }, { w: 1.3, foot: true, p: [[8, 40, 34.8], [-4, 42, 37], [-26, 44, 48.5], [-40, 52, 49.4]] }, { w: 1.3, foot: true, p: [[-60, -76, 50], [-72, -72, 52], [-92, -60, 61], [-108, -34, 62]] },
    // And more of them out on the flanks.
    { w: 1.3, foot: true, p: [[210, -168], [160, -172], [104, -168], [80, -160], [20, -148], [4, -150], [-26, -156]] }, { w: 1.3, foot: true, p: [[212, 112], [176, 108], [128, 98], [98, 74]] }, { w: 1.3, foot: true, p: [[30, 136], [14, 150], [-30, 152], [-48, 122], [-60, 112], [-104, 104], [-118, 60]] },
  ],
  cobbles: [], squares: [], slides: [{ x: 52, z: 34, dx: 1, dz: 0, w: 38, len: 58 }, { x: 121, z: -62, dx: 1, dz: 0, w: 34, len: 62 }, { x: -22, z: 68, dx: 1, dz: 0, w: 26, len: 50 }],
  river: [[-1700, 1400, 3], [-1720, 1420, 3]], trenches: [], waste: [], sets: { village: ['House_Medieval_Small', 'House_Medieval_Medium', 'House_Medieval_Small', 'Farm_House', 'House_Medieval_Big'] },
  build: [
    ...fort(), piece('S', -2, -20, 'Cross_wood', 0.4, { hp: 3, s: 1.6 }), ...nest('S', 9, 20, 3.4, 0.9), ...nest('S', 6, -2, 3.2, 0), ...nest('S', -4, 4, 3.2, 2.6, 4), { do: 'scatter', by: 'S', n: 46, ring: [5, 25], names: ['Crate_Supply', 'Crate_Army_A', 'Sandbags_Straight', 'Sandbags_Straight', 'Barrel_Old', 'Barricade_Tank', 'Rock_Large'], hp: 1.4, gap: 1.2 },
    // Round the machines: cover for whoever attacks and for whoever holds them.
    ...nest('S', CAVE.x + 146, CAVE.z + 14, 3, 0.2), ...nest('S', CAVE.x + 146, CAVE.z - 13, 3, -0.2), ...FLAK.flatMap(([x, z]) => nest('S', x + 132, z, 6, 0.3, 6, 0.5)), ...GATES.slice(1).flatMap((g) => nest('S', g.x + 148, g.z - 9, 3, 0)), ...nest('S', GATES[0].x + 116, GATES[0].z - 9, 3, Math.PI),
    // Rocks to hide behind on every terrace.
    { do: 'scatter', by: 'S', n: 330, ring: [44, 250], names: ['Rock_Large', 'Rock_Large', 'Rock_Sharp', 'Rock_Large', 'Tree_Dead_Log_A', 'Sandbags_Straight', 'Barricade_Tank'], hp: 6, gap: 1.6 },
    { do: 'house', by: 'V', at: [-13, 17], name: 'Church_Medieval', yaw: -0.5 }, { do: 'street', by: 'V', names: 'village', reach: 58, gap: 1.6, skip: 0.16, clear: 15 }, { do: 'blocks', by: 'V', n: 46, ring: [20, 46], names: 'village', gap: 3 },
    { do: 'scatter', by: 'V', n: 130, ring: [7, 50], names: ['Fence', 'Fence', 'Fence_Stone', 'Hay_Pile', 'Crate_Box', 'Barrel_Old', 'Wagon_Base', 'Well', 'Sandbags_Straight', 'Sandbags_Straight', 'Logs', 'Haystack', 'Bench_Wood'], hp: 0.9, gap: 1 },
    { do: 'house', by: 'E', at: [-15, -11], name: 'Farm_House', yaw: 0.4 }, { do: 'house', by: 'E', at: [17, 13], name: 'House_Medieval_Small', yaw: -0.8 }, { do: 'scatter', by: 'E', n: 130, ring: [6, 42], names: ['Logs', 'Logs', 'Logs', 'Log', 'Tree_Dead_Log_A', 'Wagon_Base', 'Wheelbarrow', 'Crate_Box', 'Barrel_Old', 'Sandbags_Straight', 'Sandbags_Straight'], hp: 1.1, gap: 1.1 },
    { do: 'house', by: 'F', at: [-15, -14], name: 'Bunker_Medium001', yaw: 0.3 }, { do: 'house', by: 'F', at: [15, 14], name: 'Bunker_Big', yaw: 2.2 }, { do: 'scatter', by: 'F', n: 90, ring: [7, 38], names: ['Military_Tent', 'Tent_War', 'Tent_War', 'Crate_Army_A', 'Crate_Supply', 'Barrel_Old', 'Sandbags_Straight', 'Sandbags_Straight', 'Barricade_Tank'], hp: 1.3, gap: 1.3 },
    { do: 'street', by: 'W', names: ['House_Medieval_Small', 'Farm_House'], reach: 42, gap: 3, skip: 0.4, clear: 14 }, { do: 'scatter', by: 'W', n: 90, ring: [7, 38], names: ['Hay_Pile', 'Haystack', 'Fence', 'Logs', 'Crate_Box', 'Barrel_Old', 'Wagon_Base', 'Sandbags_Straight', 'Sandbags_Straight'], hp: 0.9, gap: 1.1 },
  ],
  fires: [[-126, 14], [-140, -8], [252, 108], [-34, -170]], fields: 14, hedges: 40, orchards: [[330, 180, 5, 5], [330, -220, 5, 4], [-410, 190, 5, 4]], ruins: [[180, 170], [190, -230], [400, 30]],
  wrecks: [['Sherman', 104, -60, 1], ['Sherman', 200, -20], ['Tiger', -46, -70], ['Sherman', 28, 40, 1]], cars: [[232, 100], [-320, -60]], stage: { x: 24, z: 60, a: 2.4 },
  op: {
    att: 1, heart: '★', need: 2, goals: [
      { id: '1', name: 'The Gun', x: CAVE.x + 8, z: CAVE.z, r: 26, lock: 'cave' }, { id: '2', name: 'The Flak', x: FLAK[0][0] - 6, z: FLAK[0][1] - 13, r: 26, lock: 'flak' }, { id: '3', name: 'The Gates', x: GATES[1].x + 6, z: GATES[1].z, r: 18, lock: 'gates' }, { id: '★', name: 'The Fortress', x: SUMMIT[0], z: SUMMIT[1], r: 34, stand: [4, 10] },
      { id: 'V', name: 'The Village', x: 246, z: 122, r: 44, camp: 1 }, { id: 'E', name: 'The Sawmill', x: 244, z: -168, r: 40, camp: 1 }, { id: 'F', name: 'The Barracks', x: -334, z: -122, r: 38, camp: 0 }, { id: 'W', name: 'The Alpine Huts', x: -330, z: 134, r: 38, camp: 0 },
    ],
  },
};
