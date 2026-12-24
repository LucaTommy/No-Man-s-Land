// The Hollow Mountain, 1944: a village in a green valley, peaks and ridges with hidden valleys between them, and a fortress in the snow on
// the middle one. The operation of the same name is fought here (../hollow.js). People climb on the road, on steep paths up the valleys and
// along the ridges, or through the tunnels inside; tanks only on the road. The roads were found by a search that never climbs more than 17 in 100.

const H = Math.PI / 2, smooth = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); }, lerp = (a, b, k) => a + (b - a) * k, clamp01 = (x) => Math.min(1, Math.max(0, x));
/** The four gates into the mountain: x, z, and which way they look. 0 is the defenders' own, on the far side; 1 and 2 lie each at the end of a valley, 3 on the ridge. */
export const GATES = [
  { x: -206, z: -60, yaw: -H, name: 'The Back Gate' }, { x: 74, z: -92, yaw: H, name: 'The Low Gate' }, { x: 62, z: 120, yaw: H, name: 'The Middle Gate' }, { x: -56, z: -78, yaw: H, name: 'The High Gate' },
];
/** The gun in its hole at the tip of the spur, the two anti-aircraft guns on their own peak, and where paratroopers come down. */
export const CAVE = { x: 34, z: 20, yaw: H }, FLAK = [[14, -184], [-6, -208]], ZONE = [-50, 90], SUMMIT = [-118, -6];

// The ridges, as lines from top to top: x, z and how high. Between them lie the valleys.
const RIDGES = [
  [[-118, -6, 72], [-80, -70, 57], [-46, -130, 52], [4, -196, 70], [70, -250, 48], [120, -318, 58], [190, -400, 30]],
  [[-118, -6, 72], [-96, 70, 50], [-40, 140, 48], [20, 214, 70], [40, 300, 46], [-10, 380, 60], [-40, 490, 44]],
  [[-118, -6, 72], [-56, 8, 50], [8, 14, 48], [50, 26, 34], [100, 50, 12]],
  [[4, -196, 70], [70, -176, 44], [122, -150, 22]], [[20, 214, 70], [84, 196, 44], [132, 222, 26], [170, 250, 10]],
  [[-118, -6, 72], [-190, 30, 50], [-250, 96, 40], [-280, 190, 20]], [[4, -196, 70], [-70, -262, 48], [-170, -300, 58], [-240, -390, 34]],
  [[20, 214, 70], [-90, 262, 44], [-190, 330, 54], [-280, 410, 24]], [[120, -318, 58], [70, -400, 40], [60, -500, 52]],
];
// Level ground: x, z, how wide, how high.
const PADS = [[SUMMIT[0], SUMMIT[1], 39, 66], [4, -196, 21, 62], [ZONE[0], ZONE[1], 14, 42], [246, 122, 44, 6], [244, -168, 38, 6], [-334, -122, 38, 6], [-330, 134, 38, 6]];
/** A hole in the rock: level in front of it, a wall behind it. x, z, which way it looks along x, how high the floor lies, how wide the wall. */
const HOLES = [[CAVE.x, CAVE.z, 1, 37, 13], [GATES[0].x, GATES[0].z, -1, 33, 11], [GATES[1].x, GATES[1].z, 1, 16, 12], [GATES[2].x, GATES[2].z, 1, 19, 12], [GATES[3].x, GATES[3].z, 1, 47, 10]];
const QUIET = [[-510, 4, 74], [510, 4, 74], [246, 122, 56], [244, -168, 50], [-334, -122, 50], [-330, 134, 48]];

const peak = {
  snow: 47, wood: 31,
  /** How the ground lies: `h` is what the hills would make of it. */
  mould(x, z, h, noise) {
    /** Noise on a grid turned another way every time, so that nothing lines up. */
    const n = (cell, seed) => { const a = seed * 1.7 + 0.6, c = Math.cos(a), s = Math.sin(a); return noise((x * c - z * s) / cell, (x * s + z * c) / cell, seed); };
    const far = QUIET.reduce((k, [a, b, r]) => Math.min(k, smooth((Math.hypot(x - a, z - b) - r) / 80)), 1), wx = x + 20 * n(95, 1) + 9 * n(38, 2), wz = z + 20 * n(95, 3) + 9 * n(38, 4);
    let y = h + 6 * smooth(1 - Math.abs(x + 60) / 300) + far * (10 * smooth(n(150, 40) * 1.6) + 6 * smooth(n(70, 41) * 1.5) + smooth((Math.abs(z) - 250) / 200) * 14 * smooth(0.5 + n(130, 42)));
    RIDGES.forEach((R, k) => { const steep = 0.62 + 0.2 * n(70, 20 + k); for (let i = 1; i < R.length; i++) { const [a, b, p] = R[i - 1], [c, d, q] = R[i], dx = c - a, dz = d - b, t = clamp01(((wx - a) * dx + (wz - b) * dz) / (dx * dx + dz * dz)), l = Math.hypot(wx - a - dx * t, wz - b - dz * t); if (l < 300) y = Math.max(y, p + (q - p) * t - steep * l + 0.0009 * l * l); } });
    // Rock faces: the slope breaks into steps, but nowhere the same ones.
    const wob = 9 * n(70, 12) + 4 * n(26, 18) + 0.09 * x * n(260, 17) + 0.07 * z, f = (y + wob) / 19, i = Math.floor(f), k = 0.8 * smooth((y - 13) / 10) * smooth(0.35 + 1.3 * n(60, 13)); y = lerp(y, (i + smooth((f - i - 0.28) / 0.44)) * 19 - wob, k) + smooth((y - 12) / 16) * (3 * n(24, 14) + 1.8 * n(13, 16) + 0.8 * n(8, 15));
    const edge = 1 + 0.2 * n(30, 50); for (const [a, b, r, to] of PADS) { const d = Math.hypot(x - a, z - b) * edge; if (d < r + 22) y = lerp(to, y, smooth((d - r) / 22)); }
    for (const [a, b, o, to, w] of HOLES) { const u = (x - a) * o, v = Math.abs(z - b), d = Math.hypot(u - 9, v * 0.8), r = v < 7 ? 0 : smooth((v - 7) / 8), g = 7 * n(19, 60) * r; if (d < 28) y = lerp(to, y, smooth((d - 10) / 18)); if (u < 12 && u > -46 && v < w + 30) y = Math.max(y, lerp(y, to + (12 + 5 * n(23, 61)) * smooth((3 - u - g) / (6 + 7 * r)) * smooth((u + 46) / 34), 1 - smooth((v + g - w * 0.7) / 24))); } return y;
  },
};

const STONE = { solid: true, hp: 90 }, piece = (by, x, z, name, yaw, more) => ({ do: 'piece', by, at: [x, z], name, yaw, with: { solid: true, hp: 1.6, ...more } });
/** The fortress: a round wall two floors high towards the valley, open where the roads and the path come in, a keep and three bunkers. */
const fort = () => {
  const out = [], put = (x, z, yaw, floors, from = 0) => { for (let i = from; i < floors; i++) out.push(piece('S', x, z, i % 2 ? 'Wall_Stone_Window_3x3m_B' : 'Wall_Stone_3x3_B', yaw, { ...STONE, y: i * 3 - 1.5, solid: i === 0 })); }, N = 58, R = 27.8;
  for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2, g = (((a * 180) / Math.PI) + 360) % 360, gap = [[7, 13], [334, 12], [65, 9], [311, 6], [182, 7], [238, 6]].some(([m, w]) => Math.abs(((g - m + 540) % 360) - 180) < w); if (!gap) put(Math.cos(a) * R, Math.sin(a) * R, -a + H, i % 11 === 4 ? 1 : 2); }
  for (const [x, z, yaw] of [[-13, -13, 0], [-10, -13, 0], [-13, -7, 0], [-10, -7, 0], [-14.5, -11.5, H], [-14.5, -8.5, H], [-8.5, -11.5, H], [-8.5, -8.5, H]]) put(x, z, yaw, 5);
  return [...out, { do: 'house', by: 'S', at: [-17, 7], name: 'Bunker_Big', yaw: 1.6, sure: true }, { do: 'house', by: 'S', at: [-3, 19], name: 'Bunker_Medium001', yaw: 3, sure: true }, { do: 'house', by: 'S', at: [7, -20], name: 'Bunker_Medium001', yaw: 0.3, sure: true }];
};
/** Sandbags in half a circle, open towards the mountain. */
const nest = (by, x, z, r, a0, n = 5, step = 0.62) => Array.from({ length: n }, (_, i) => { const a = a0 + (i - (n - 1) / 2) * step; return piece(by, x + Math.cos(a) * r, z + Math.sin(a) * r, 'Sandbags_Straight', -a + H); });

/** Sandbags beside something that stands somewhere else than the fortress. */
const guard = (x, z, ...more) => nest('S', x - SUMMIT[0], z - SUMMIT[1], ...more);

export default {
  rule: 'operation', id: 'hollow-mountain', name: 'The Hollow Mountain', peak, rounds: ['dawn'], size: [1280, 960], pace: [0.8, 1.04],
  seeds: { craters: 41, fields: 8, places: 19, country: 1917 }, hills: { base: 4.6, waves: [[170, 2.4, 2, 5, 5], [76, 1.2, 4, 1, 6], [33, 0.5, 1, 3, 7]] },
  places: [
    { id: 'S', name: 'The Fortress', x: SUMMIT[0], z: SUMMIT[1], r: 34, soft: true, up: 0, kind: 'bunker', bare: true }, { id: 'V', name: 'The Village', x: 246, z: 122, r: 46, up: 1, kind: 'village' }, { id: 'E', name: 'The Sawmill', x: 244, z: -168, r: 38, up: 1, kind: 'farm' },
    { id: 'F', name: 'The Barracks', x: -334, z: -122, r: 38, up: 1, kind: 'farm', bare: true }, { id: 'W', name: 'The Alpine Huts', x: -330, z: 134, r: 36, up: 1, kind: 'farm' },
  ],
  bases: [{ x: -510, z: 4, r: 34, up: 1, name: 'German headquarters' }, { x: 510, z: 4, r: 34, up: 1, name: 'American headquarters' }],
  // A third number at a point of a road says how high it lies there: the road is cut into the slope.
  roads: [
    { w: 2.4, p: [[312, -24], [290, 50], [246, 122], [360, 96], [510, -10]] }, { w: 2.4, p: [[312, -24], [288, -92], [244, -168], [360, -126], [510, -10]] },
    { w: 2.4, p: [[-304, -24, 14], [-316, -70], [-334, -122], [-420, -80], [-510, -8]] }, { w: 2.4, p: [[-304, -24, 14], [-306, 60], [-330, 134], [-420, 90], [-510, -8]] }, { w: 2, p: [[-304, -24, 14], [-277, -56, 20.3], [-250, -68, 25.4], [-238, -68, 27.6], [-216, -56, 32]] },
    // Paths for boots only: up the two valleys, along the ridges and round the flanks.
    { w: 1.3, foot: true, p: [[232, -160, 6], [186, -136, 5.3], [160, -120, 6.4], [131, -107, 10.1], [112, -104, 11.8], [88, -96, 16]] },
    { w: 1.3, foot: true, p: [[232, 120, 6], [168, 120, 7.4], [128, 120, 18.9], [112, 120, 21.5], [80, 120, 19]] },
    { w: 1.3, foot: true, p: [[88, -96, 16], [80, -104, 17.6], [64, -120, 26.1], [32, -152, 49.6], [16, -176, 63]] },
    { w: 1.3, foot: true, p: [[8, -176, 62], [0, -165, 59], [-16, -136, 47.6], [-24, -122, 44.2], [-40, -96, 45.9], [-52, -64, 48.2], [-59, -56, 51.7], [-88, -32, 67]] },
    { w: 1.3, foot: true, p: [[72, 128, 19], [56, 141, 20.7], [48, 144, 20.7], [24, 144, 17.5], [13, 141, 18.7], [-13, 128, 27.8], [-24, 120, 32.8], [-40, 96, 43]] },
    { w: 1.3, foot: true, p: [[-48, 80, 42], [-56, 67, 42], [-64, 56, 44.2], [-104, 24, 66]] },
    { w: 1.3, foot: true, p: [[80, -72, 16], [72, -56, 13.7], [64, -40, 16.2], [53, -5, 29.4], [48, 8, 36]] },
    { w: 1.3, foot: true, p: [[80, 112, 19], [80, 96, 20.9], [80, 80, 20.6], [77, 69, 22.6], [71, 56, 27.3], [61, 43, 32.7], [48, 32, 37]] },
    { w: 1.3, foot: true, p: [[240, -192, 6], [168, -192, 3.5], [152, -192, 6.6], [112, -192, 25.3], [80, -184, 40.1], [56, -184, 50.3], [46, -187, 55], [34, -192, 59.2], [24, -200, 61.5], [16, -208, 62]] },
    { w: 1.3, foot: true, p: [[240, 152, 6], [216, 160, 6.1], [184, 176, 8.3], [171, 181, 10.8], [138, 190, 17.9], [106, 198, 31.8], [66, 206, 51.2], [56, 208, 54.9], [40, 208, 58.3], [18, 200, 60.2], [-6, 184, 59.8], [-16, 173, 56.4], [-24, 160, 51], [-34, 134, 42.8], [-38, 122, 40.5], [-40, 112, 40.3], [-40, 104, 42]] },
    { w: 1.3, foot: true, p: [[-296, 120, 6], [-295, 104, 11.4], [-290, 96, 16.2], [-282, 91, 21.8], [-272, 89, 26.8], [-264, 91, 30.9], [-254, 96, 33.1], [-242, 103, 32.8], [-232, 106, 31.2], [-224, 103, 30.8], [-216, 96, 32.9], [-203, 74, 39.2], [-200, 64, 40.4], [-200, 48, 40.8], [-192, 24, 44]] },
    { w: 1.3, foot: true, p: [[-296, -120, 6], [-272, -120, 6.4], [-261, -123, 7.3], [-187, -157, 10.7], [-160, -160, 11], [-128, -168, 11], [-104, -168, 12.4], [-93, -165, 15.8], [-80, -159, 21.6], [-67, -150, 28.9], [-58, -138, 35.7], [-54, -126, 40.8], [-54, -114, 44.5], [-56, -96, 48.7], [-56, -88, 48]] },
    // The road up the mountain, last: whatever crosses it gives way.
    { w: 3.3, p: [[640, 0], [510, -10], [400, -18], [312, -24, 10], [280, -24, 9.6], [240, -16, 4.2], [200, -16, 3], [187, -13, 2.9], [184, 0, 2.7], [184, 16, 4.1], [176, 40, 8], [160, 66, 12.6], [150, 77, 15], [138, 84, 17.4], [126, 84, 19.6], [114, 77, 22.1], [67, 45, 32], [58, 36, 34.4], [50, 30, 36.6], [26, 36, 41.1], [14, 36, 42.4], [-24, 24, 45.9], [-48, 24, 49.1], [-85, 37, 55.2], [-104, 40, 58.1], [-114, 36, 59.8], [-125, 29, 62], [-132, 18, 64.2], [-132, 6, 65.5], [-125, -5, 65.9], [-114, -12, 66], [-102, -12, 65.9], [-80, 0, 65], [-116, -3, 66], [-96, -16, 66], [-120, -32, 63.6], [-134, -36, 61.6], [-146, -36, 59.4], [-158, -28, 56.9], [-167, -16, 54.1], [-184, 24, 46.9], [-203, 53, 41], [-216, 63, 38.1], [-230, 68, 35.6], [-242, 68, 33.4], [-253, 61, 31], [-275, 26, 23.9], [-295, 0, 18.1], [-304, -24, 14], [-400, -14], [-510, -8], [-640, 0]] },
  ],
  cobbles: [], squares: [], // Slopes that can come down. Every round only four of them are loose, and nobody knows which before looking.
  slides: [{ x: -72, z: 20, dx: 0.92, dz: 0.38, w: 32, len: 60 }, { x: 118, z: 12, dx: 1, dz: 0, w: 30, len: 46 }, { x: 64, z: -140, dx: 0.71, dz: 0.71, w: 34, len: 60 }, { x: -56, z: 104, dx: 0.92, dz: 0.38, w: 30, len: 60 }, { x: 56, z: -204, dx: 0.92, dz: 0.38, w: 34, len: 60 }, { x: -74, z: -76, dx: -1, dz: 0, w: 30, len: 60 }],
  river: [[-1700, 1400, 3], [-1720, 1420, 3]], trenches: [], waste: [], sets: { village: ['House_Medieval_Small', 'House_Medieval_Medium', 'House_Medieval_Small', 'Farm_House', 'House_Medieval_Big'] },
  build: [
    ...fort(), piece('S', -2, -20, 'Cross_wood', 0.4, { hp: 3, s: 1.6 }), ...nest('S', 21, 13, 3.4, 0.5), ...nest('S', 14, -3, 3.2, 0), ...nest('S', -4, 4, 3.2, 2.6, 4), { do: 'scatter', by: 'S', n: 46, ring: [5, 25], names: ['Crate_Supply', 'Crate_Army_A', 'Sandbags_Straight', 'Sandbags_Straight', 'Barrel_Old', 'Barricade_Tank', 'Rock_Large'], hp: 1.4, gap: 1.2 },
    // Round the machines: cover for whoever attacks and for whoever holds them.
    ...guard(CAVE.x + 13, CAVE.z + 13, 3, 0.2), ...guard(CAVE.x + 13, CAVE.z - 13, 3, -0.2), ...FLAK.flatMap(([x, z]) => guard(x, z, 6, 0.3, 6, 0.5)), ...GATES.slice(1).flatMap((g) => guard(g.x + 16, g.z - 9, 3, 0)), ...guard(GATES[0].x - 16, GATES[0].z - 9, 3, Math.PI),
    // Rocks to hide behind, on every slope and in the valleys.
    { do: 'scatter', by: 'S', n: 470, ring: [46, 330], names: ['Rock_Large', 'Rock_Large', 'Rock_Sharp', 'Rock_Large', 'Tree_Dead_Log_A', 'Sandbags_Straight', 'Barricade_Tank'], hp: 6, gap: 1.6 },
    { do: 'house', by: 'V', at: [-13, 17], name: 'Church_Medieval', yaw: -0.5 }, { do: 'street', by: 'V', names: 'village', reach: 58, gap: 1.6, skip: 0.16, clear: 15 }, { do: 'blocks', by: 'V', n: 46, ring: [20, 46], names: 'village', gap: 3 },
    { do: 'scatter', by: 'V', n: 130, ring: [7, 50], names: ['Fence', 'Fence', 'Fence_Stone', 'Hay_Pile', 'Crate_Box', 'Barrel_Old', 'Wagon_Base', 'Well', 'Sandbags_Straight', 'Sandbags_Straight', 'Logs', 'Haystack', 'Bench_Wood'], hp: 0.9, gap: 1 },
    { do: 'house', by: 'E', at: [-15, -11], name: 'Farm_House', yaw: 0.4 }, { do: 'house', by: 'E', at: [17, 13], name: 'House_Medieval_Small', yaw: -0.8 }, { do: 'scatter', by: 'E', n: 130, ring: [6, 42], names: ['Logs', 'Logs', 'Logs', 'Log', 'Tree_Dead_Log_A', 'Wagon_Base', 'Wheelbarrow', 'Crate_Box', 'Barrel_Old', 'Sandbags_Straight', 'Sandbags_Straight'], hp: 1.1, gap: 1.1 },
    { do: 'house', by: 'F', at: [-15, -14], name: 'Bunker_Medium001', yaw: 0.3 }, { do: 'house', by: 'F', at: [15, 14], name: 'Bunker_Big', yaw: 2.2 }, { do: 'scatter', by: 'F', n: 90, ring: [7, 38], names: ['Military_Tent', 'Tent_War', 'Tent_War', 'Crate_Army_A', 'Crate_Supply', 'Barrel_Old', 'Sandbags_Straight', 'Sandbags_Straight', 'Barricade_Tank'], hp: 1.3, gap: 1.3 },
    { do: 'street', by: 'W', names: ['House_Medieval_Small', 'Farm_House'], reach: 42, gap: 3, skip: 0.4, clear: 14 }, { do: 'scatter', by: 'W', n: 90, ring: [7, 38], names: ['Hay_Pile', 'Haystack', 'Fence', 'Logs', 'Crate_Box', 'Barrel_Old', 'Wagon_Base', 'Sandbags_Straight', 'Sandbags_Straight'], hp: 0.9, gap: 1.1 },
  ],
  fires: [[-112, 8], [-128, -16], [252, 108], [10, -200]], fields: 14, hedges: 40, orchards: [[330, 180, 5, 5], [330, -220, 5, 4], [-410, 190, 5, 4]], ruins: [[190, 60], [196, -110], [400, 40]],
  wrecks: [['Sherman', 104, 44, 1], ['Sherman', 200, -14], ['Tiger', -30, 34], ['Sherman', 150, 0, 1]], cars: [[232, 100], [-320, -60]], stage: { x: 92, z: 96, a: 2.4 },
  op: {
    att: 1, heart: '★', need: 2, goals: [
      { id: '1', name: 'The Gun', x: CAVE.x + 8, z: CAVE.z, r: 26, lock: 'cave' }, { id: '2', name: 'The Flak', x: FLAK[0][0] - 6, z: FLAK[0][1] - 13, r: 26, lock: 'flak' }, { id: '3', name: 'The Gates', x: GATES[1].x + 6, z: GATES[1].z, r: 18, lock: 'gates' }, { id: '★', name: 'The Fortress', x: SUMMIT[0], z: SUMMIT[1], r: 34, stand: [4, 10] },
      { id: 'V', name: 'The Village', x: 246, z: 122, r: 44, camp: 1 }, { id: 'E', name: 'The Sawmill', x: 244, z: -168, r: 40, camp: 1 }, { id: 'F', name: 'The Barracks', x: -334, z: -122, r: 38, camp: 0 }, { id: 'W', name: 'The Alpine Huts', x: -330, z: 134, r: 38, camp: 0 },
    ],
  },
};
