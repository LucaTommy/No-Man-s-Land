import math
"""Cape Anvil: the 1944 naval map, an archipelago. Writes src/war/maps/cape-anvil.json.

Mostly sea. A central island with a fort on its hill, a village and a creek, and the battleship moored at its quay; a north island with
a gun battery; a beach island to the south-west and a ridge island to the south-east. Each army holds an island at its end of the map
with a harbour pier (torpedo boat, submarine, two landing boats). Shallow reefs join the islands: soldiers and the tank wade across,
boats have to go round. Small rocks and islets give the boats cover. It is the winter map: snow that boots, tracks and shells tear up,
painted wooden houses, a lighthouse, ice along the shores, and its own four times of day.

python tools/make_cape.py
"""
import json, math, os

PI = math.pi

def blob(cx, cz, rx, rz, seed, n=36, rough=0.13):
    """An island outline: an ellipse with a ragged coast."""
    pts = []
    for i in range(n):
        a = i / n * 2 * PI
        k = 1 + rough * (math.sin(a * 3 + seed) * 0.6 + math.sin(a * 5 + seed * 2.3) * 0.3 + math.sin(a * 9 + seed * 0.7) * 0.25)
        pts.append((round(cx + math.cos(a) * rx * k, 1), round(cz + math.sin(a) * rz * k, 1)))
    return pts

def toward(cx, cz, tx, tz, d):
    l = math.hypot(tx - cx, tz - cz) or 1
    return [round(cx + (tx - cx) / l * d, 1), round(cz + (tz - cz) / l * d, 1)]

CENTRAL = blob(0, -20, 190, 128, 1.0)
ISLANDS = [
    blob(-492, -10, 68, 125, 2.1, 36, 0.07), blob(492, -10, 68, 125, 4.4, 36, 0.07),   # the two headquarters, with open sea behind them for the ships
    blob(0, -345, 118, 58, 3.3),                                                    # A, the north battery
    blob(-285, 225, 108, 70, 5.2), blob(285, 225, 108, 70, 6.1),                    # D the beach, E the ridge
    blob(-190, -250, 26, 18, 7, 16, 0.25), blob(200, -240, 30, 20, 8, 16, 0.25), blob(-120, 300, 22, 16, 9, 14, 0.3), blob(130, 330, 24, 15, 10, 14, 0.3),
    blob(-380, 40, 20, 26, 11, 14, 0.3), blob(380, 50, 22, 24, 12, 14, 0.3), blob(0, 390, 30, 14, 13, 14, 0.3), blob(-400, -330, 34, 22, 14, 16, 0.25), blob(400, -330, 32, 24, 15, 16, 0.25),
]
LIGHT = (84, 78)                  # the lighthouse, on the south shore of the main island: the village lies behind it, the battleship in front
SHIP = {'x': 0, 'z': 152, 'yaw': 0}

def pier_x(x0, x1, z, y=0.5, w=3.2):
    """A pier east-west from x0 (land) to x1."""
    return {'x': (x0 + x1) / 2, 'z': z, 'len': abs(x1 - x0), 'w': w, 'yaw': 0, 'y0': y, 'y1': y}

def bridge(a, b, h=12.4, ramp=58, w=6):
    """A road bridge from a to b: a ramp up off each island and a high span between them, high enough for a ship to pass under."""
    dx, dz = b[0] - a[0], b[1] - a[1]; L = math.hypot(dx, dz); ux, uz = dx / L, dz / L; yaw = math.atan2(-uz, ux)
    part = lambda t0, t1, y0, y1, **k: {'x': a[0] + ux * (t0 + t1) / 2, 'z': a[1] + uz * (t0 + t1) / 2, 'len': t1 - t0, 'w': w, 'yaw': yaw, 'y0': y0, 'y1': y1, 'rail': True, **k}
    return [part(0, ramp, 0.8, h), part(ramp, L - ramp, h, h, span=True), part(L - ramp, L, h, 0.8)]

def pier_z(x, z0, z1, y0=0.5, y1=None, w=3.2, rail=False):
    """A pier north-south from z0 (land) to z1; y0 at the land end. With yaw pi/2 the box's first end lies south."""
    y1 = y0 if y1 is None else y1
    lo, hi = (y0, y1) if z0 > z1 else (y1, y0)
    return {'x': x, 'z': (z0 + z1) / 2, 'len': abs(z1 - z0), 'w': w, 'yaw': PI / 2, 'y0': lo, 'y1': hi, **({'rail': True} if rail else {})}

BRIDGES = [((-445, 62), (-150, 48)), ((445, 62), (150, 48)), ((0, -140), (0, -296)), ((-120, 70), (-240, 180)), ((120, 70), (240, 180))]      # island to island, high enough for the fleet
PIERS = [-90, -20, 25]            # three harbour piers on each headquarters island, running out to sea

def harbour(e):
    """Moorings, in the order of the fleet's boats: two destroyers, two submarines, two landing boats, each alongside a pier, bows out."""
    yaw = PI / 2 if e > 0 else -PI / 2; x = e * 350
    return [[x, PIERS[0] - 6.4, yaw], [x, PIERS[1] - 6.4, yaw], [x + e * 2, PIERS[0] + 6.9, yaw], [x + e * 2, PIERS[1] + 6.9, yaw], [e * 362, PIERS[2] - 5.3, yaw], [e * 362, PIERS[2] + 5.3, yaw]]

M = {
    'id': 'cape-anvil', 'name': 'Cape Anvil', 'size': [1280, 960], 'naval': True, 'swell': True,
    'snow': True, 'beacon': {'x': LIGHT[0], 'z': LIGHT[1], 'y': 21.5},
    # Paint for the wooden houses, linear: oxide red twice, ochre, white, sea blue, tarred wood.
    'paint': [[0.34, 0.035, 0.022], [0.3, 0.028, 0.02], [0.5, 0.25, 0.045], [0.58, 0.57, 0.53], [0.07, 0.15, 0.24], [0.11, 0.06, 0.035]],
    # Round 1: a low winter sun, gold light and long blue shadows on the snow. Then a snowstorm, a pink dusk with lamps in the windows, and a night under northern lights.
    'mood': {'label': 'Winter morning', 'az': 290, 'el': 20, 'sun': ['#ffd6a8', 4.6], 'sky': ['#9ab6e0', 1.95], 'ground': '#a3b0c6', 'env': ['#7f9cc8', '#ffe2c4', 0.6],
             'fog': ['#b4c6de', 0.008, 2.2, 0.85], 'dust': 0.0, 'dustCol': '#eef4ff', 'cloud': 0.25, 'wind': [0.9, 0.4], 'sat': 1.0, 'con': 1.06, 'vig': 0.32,
             'lift': '#d3dff4', 'gain': '#fff1df', 'smoke': 0.85, 'rim': 0.5, 'sky2': ['#4f7fc4', '#ffd09a', 0, 0.8], 'snow': 0.12, 'lamps': 0.12},
    'moods': {
        'blizzard': {'label': 'Snowstorm', 'az': 240, 'el': 58, 'sun': ['#ccd6e2', 1.5], 'sky': ['#a6b5c9', 2.0], 'ground': '#8b96a5', 'env': ['#8c9aab', '#b9c4d0', 0.5], 'fog': ['#b3bfcd', 0.06, 3.2, 1.3], 'cloud': 0.1, 'wind': [3.4, 1.3],
                     'sat': 0.78, 'con': 1.02, 'vig': 0.42, 'lift': '#c6d3e4', 'gain': '#f1f5fb', 'smoke': 0.7, 'rim': 1.0, 'sky2': ['#6e7d8e', '#aab6c4', 0, 1.6], 'snow': 1, 'lamps': 0.7},
        'bluehour': {'label': 'Pink dusk', 'az': 250, 'el': 13, 'sun': ['#ffa184', 4.4], 'sky': ['#8c9cc8', 1.9], 'ground': '#7f84a0', 'env': ['#68779f', '#ffb39c', 0.6], 'fog': ['#a99ab4', 0.014, 1.8, 0.95], 'cloud': 0.15, 'wind': [0.6, 0.2],
                     'sat': 0.94, 'con': 1.06, 'vig': 0.42, 'lift': '#ccd2ee', 'gain': '#ffece2', 'smoke': 0.8, 'rim': 0.9, 'sky2': ['#3a3f86', '#ff8a70', 0.15, 0.8], 'snow': 0.0, 'lamps': 0.85},
        'aurora': {'label': 'Northern lights', 'az': 52, 'el': 46, 'sun': ['#a9d6ff', 1.6], 'sky': ['#3fb894', 1.5], 'ground': '#2b4a66', 'env': ['#123244', '#3f9c86', 0.5], 'fog': ['#12303c', 0.02, 1.8, 1.0], 'cloud': 0.1, 'wind': [0.5, 0.2],
                   'sat': 1.08, 'con': 1.04, 'vig': 0.46, 'lift': '#aee6dc', 'gain': '#f2fff8', 'smoke': 0.3, 'rim': 3.2, 'sky2': ['#04121c', '#3fd6a0', 1, 0.5], 'snow': 0.05, 'lamps': 1, 'aurora': 1, 'far': 'guns'},
    },
    'rounds': ['field', 'blizzard', 'bluehour', 'aurora'],
    'seeds': {'craters': 17, 'fields': 23, 'places': 41, 'country': 1943},
    'hills': {'base': 2.4, 'waves': [[150, 3.2, 3, 7, 4], [64, 1.8, 0, 0, 5], [28, 0.7, 0, 0, 6]]},
    'coast': CENTRAL, 'islands': ISLANDS, 'ship': SHIP,
    'shoals': [],
    'rise': [[-55, -75, 70, 55, 9], [285, 215, 60, 40, 9], [0, -350, 50, 30, 5], [-505, -40, 36, 60, 6], [505, -40, 36, 60, 6]],
    'stage': {'x': 0, 'z': 124, 'a': 0},
    'places': [
        {'id': 'A', 'name': 'North Battery', 'x': 0, 'z': -350, 'r': 34, 'up': 2.5, 'kind': 'bunker', 'bare': True, 'shore': toward(0, -350, 0, 0, 52)},
        {'id': 'B', 'name': 'The Fort', 'x': -60, 'z': -72, 'r': 32, 'up': 8, 'kind': 'bunker', 'bare': True, 'shore': [-170, -40]},
        {'id': 'C', 'name': 'The Village', 'x': 70, 'z': 10, 'r': 46, 'up': 1, 'kind': 'village', 'shore': [150, 70]},
        {'id': 'D', 'name': 'Anvil Beach', 'x': -280, 'z': 215, 'r': 38, 'up': -0.6, 'kind': 'village', 'bare': True, 'shore': toward(-280, 215, 0, 0, 64)},
        {'id': 'E', 'name': 'The Ridge', 'x': 285, 'z': 218, 'r': 36, 'up': 7, 'kind': 'bunker', 'bare': True, 'shore': toward(285, 218, 0, 0, 66)},
        {'id': 'F', 'name': 'The Battleship', 'x': SHIP['x'], 'z': SHIP['z'], 'r': 60, 'up': 0, 'kind': 'ship', 'bare': True, 'afloat': True, 'stand': [11, 0], 'shore': [0, 176]},
    ],
    'bases': [{'x': -505, 'z': -14, 'r': 30, 'up': 1.5, 'name': 'German headquarters'}, {'x': 505, 'z': -14, 'r': 30, 'up': 1.5, 'name': 'American headquarters'}],
    'fleet': [['tiger'] + [k + '_0' for k in ('torpedo', 'torpedo', 'sub', 'sub', 'lander', 'lander')], ['sherman'] + [k + '_1' for k in ('torpedo', 'torpedo', 'sub', 'sub', 'lander', 'lander')]],
    'squadron': [['bf109', 'stuka'], ['mustang', 'thunderbolt']],
    'harbours': [harbour(-1), harbour(1)],
    'piers': [pier_x(e * 442, e * 330, z) for e in (-1, 1) for z in PIERS] + [ pier_z(0, 99.5, 130.4), pier_z(0, 130.4, 143.2, 0.5, 3.6, 2.8, True)] + [p for a, b in BRIDGES for p in bridge(a, b)],
    'roads': [
        {'w': 3, 'p': [[-520, -100], [-510, -60], [-505, -14], [-500, 40], [-490, 62], [-445, 62]]}, {'w': 3, 'p': [[520, -100], [510, -60], [505, -14], [500, 40], [490, 62], [445, 62]]},
        *[{'w': 3, 'p': [[e * 505, -14], [e * 442, z]]} for e in (-1, 1) for z in PIERS],
        {'w': 3, 'p': [[-180, -30], [-110, -10], [-20, 20], [70, 10], [150, 0], [180, -20]]},
        {'w': 2.6, 'p': [[70, 10], [30, 60], [0, 104]], 'paved': True},
        {'w': 2.4, 'p': [[-20, 20], [-40, -40], [-60, -72]]},
        {'w': 2.4, 'p': [[0, -20], [0, -140]]}, {'w': 2.4, 'p': [[-60, -330], [0, -350], [60, -340]]},
        {'w': 2.4, 'p': [[-330, 230], [-280, 215], [-230, 190]]}, {'w': 2.4, 'p': [[230, 190], [285, 218], [340, 230]]},
    ],
    'cobbles': [[70, 10, 40]], 'squares': [[70, 12, 13]],
    'river': [[-40, -110, 3], [-70, -50, 3.5], [-110, 0, 4], [-150, 20, 5], [-205, 26, 7]],
    'trenches': [
        [[-100, -120], [-80, -126], [-56, -120], [-32, -126], [-12, -118]],
        [[-330, 190], [-306, 182], [-282, 188], [-258, 180], [-236, 186]],
        [[244, 186], [266, 178], [290, 184], [314, 176], [334, 182]],
        [[-50, -315], [-26, -322], [0, -316], [26, -322], [50, -314]],
    ],
    'waste': [[-280, 220, 60, 30, 36], [285, 218, 56, 36, 28], [-60, -72, 46, 40, 20], [0, -345, 50, 26, 18], [70, 10, 40, 30, 10]],
    'sets': {
        'town': ['Building_House_Family_Small', 'Building_Cabin_Small', 'Building_Cabin_Big', 'Building_Cabin_Small'],
        'village': ['Building_Cabin_Small', 'Building_Cabin_Small', 'Building_House_Family_Small', 'Building_Cabin_Big', 'Farm_House'],
    },
    'build': [
        {'do': 'house', 'by': 'C', 'at': [-6, -26], 'name': 'Church_Western', 'yaw': 0, 'sure': True, 'with': {'s': 1.35, 'paint': [0.62, 0.61, 0.57]}},
        {'do': 'house', 'by': 'C', 'at': [LIGHT[0] - 70, LIGHT[1] - 10], 'name': 'Lighthouse', 'yaw': 0, 'sure': True, 'with': {'s': 1.5}},
        {'do': 'house', 'by': 'C', 'at': [-98, 66], 'name': 'Building_Warehouse', 'yaw': 0.15, 'with': {'paint': [0.34, 0.035, 0.022]}},
        {'do': 'piece', 'by': 'C', 'at': [-96, 104], 'name': 'Boat_Fishing', 'yaw': 1.2, 'with': {'at': -2.3, 's': 0.72, 'solid': [5, 5, 14], 'hp': 12}},
        {'do': 'piece', 'by': 'C', 'at': [-38, 102], 'name': 'Boat_Fishing', 'yaw': -1.35, 'with': {'at': -2.3, 's': 0.72, 'solid': [5, 5, 14], 'hp': 12}},
        {'do': 'piece', 'by': 'C', 'at': [13, -3], 'name': 'Snowman', 'yaw': 2.4, 'with': {'s': 0.8, 'solid': True, 'hp': 0.2}},
        {'do': 'piece', 'by': 'C', 'at': [8, 6], 'name': 'Well', 'yaw': 0, 'with': {'solid': True, 'hp': 3}},
        {'do': 'street', 'by': 'C', 'names': 'town', 'reach': 70, 'gap': 1.2, 'skip': 0.15, 'clear': 14},
        {'do': 'blocks', 'by': 'C', 'n': 80, 'ring': [22, 56], 'names': 'village', 'gap': 2.4},
        {'do': 'scatter', 'by': 'C', 'n': 110, 'ring': [8, 52], 'names': ['Crate_Box', 'Crate_Supply', 'Barrel_Old', 'Logs', 'Logs', 'Sandbags_Straight', 'Sandbags_Straight', 'Barricade_Tank', 'Boat', 'Crane_Wood', 'Anchor', 'Fence_Classic_Snow', 'Cabin_Beach'], 'hp': 0.8, 'gap': 1},
        {'do': 'ring', 'by': 'B', 'n': 32, 'r': 25, 'name': 'Wall_Stone_3x3_B', 'hp': 4, 'gap': 0.1, 'tint': [0.7, 0.66, 0.6]},
        {'do': 'house', 'by': 'B', 'at': [0, -4], 'name': 'Bunker_Big', 'yaw': PI, 'sure': True},
        {'do': 'house', 'by': 'B', 'at': [-14, 14], 'name': 'Bunker_Medium001', 'yaw': PI},
        {'do': 'house', 'by': 'B', 'at': [15, 13], 'name': 'Bunker_Medium001', 'yaw': PI},
        {'do': 'scatter', 'by': 'B', 'n': 60, 'ring': [5, 22], 'names': ['Sandbags_Straight', 'Sandbags_Straight', 'Crate_Army_A', 'Crate_Supply', 'Cannon_Pounder', 'Tent_War', 'Barrel_Old'], 'hp': 1.4, 'gap': 1.1},
        {'do': 'house', 'by': 'A', 'at': [0, -6], 'name': 'Bunker_Big', 'yaw': 0, 'sure': True},
        {'do': 'house', 'by': 'A', 'at': [-26, 8], 'name': 'Bunker_Medium001', 'yaw': 0},
        {'do': 'house', 'by': 'A', 'at': [26, 8], 'name': 'Bunker_Medium001', 'yaw': 0},
        {'do': 'scatter', 'by': 'A', 'n': 70, 'ring': [6, 38], 'names': ['Sandbags_Straight', 'Sandbags_Straight', 'Cannon_Pounder', 'Cannon_Pounder', 'Crate_Army_A', 'Barrel_Old', 'Rock_Large'], 'hp': 1.4, 'gap': 1.1},
        {'do': 'scatter', 'by': 'D', 'n': 60, 'box': [30, -20, 50, 24], 'names': ['Barricade_Tank', 'Barricade_Tank', 'Barricade_Tank', 'Trenches_Wire', 'Rock_Large', 'Rocks_Small'], 'hp': 2, 'gap': 1.6},
        {'do': 'house', 'by': 'D', 'at': [-30, 10], 'name': 'Bunker_Medium001', 'yaw': -2.4},
        {'do': 'house', 'by': 'D', 'at': [-6, 24], 'name': 'Bunker_Big', 'yaw': -2.4},
        {'do': 'street', 'by': 'D', 'names': ['Building_Cabin_Small', 'Building_Cabin_Small', 'Building_Cabin_Big'], 'reach': 46, 'gap': 2, 'skip': 0.35, 'clear': 20},
        {'do': 'scatter', 'by': 'D', 'n': 40, 'ring': [6, 36], 'names': ['Sandbags_Straight', 'Sandbags_Straight', 'Crate_Box', 'Boat', 'Logs', 'Barrel_Old', 'Crane_Wood', 'Cabin_Beach'], 'hp': 1.2, 'gap': 1.2},
        {'do': 'house', 'by': 'E', 'at': [10, -12], 'name': 'Bunker_Big', 'yaw': 2.4},
        {'do': 'house', 'by': 'E', 'at': [-18, 4], 'name': 'Bunker_Medium001', 'yaw': PI / 2},
        {'do': 'house', 'by': 'E', 'at': [12, 20], 'name': 'Bunker_Medium001', 'yaw': 0.2},
        {'do': 'scatter', 'by': 'E', 'n': 80, 'ring': [6, 40], 'names': ['Sandbags_Straight', 'Sandbags_Straight', 'Sandbags_Straight', 'Barricade_Tank', 'Crate_Supply', 'Crate_Army_A', 'Cannon_Pounder'], 'hp': 1.5, 'gap': 1.1},
    ],
    'fires': [[-50, -66], [72, 2], [0, -340], [-280, 210], [285, 210], [20, 90]],
    'fields': 4, 'hedges': 14,
    'orchards': [[120, -60, 4, 3]],
    'ruins': [[-130, -60], [130, 50], [-300, 250], [300, 250]],
    'wrecks': [['Sherman', -250, 200, 1], ['Tiger', 260, 190], ['Sherman', 100, -40], ['Tiger', -100, 30, 1]],
    'cars': [[40, 40], [-505, 40], [505, 40]],
}
out = os.path.join(os.path.dirname(__file__), '..', 'src', 'war', 'maps', 'cape-anvil.json')
json.dump(M, open(out, 'w'), indent=None, separators=(',', ':'))
print('wrote', out)
