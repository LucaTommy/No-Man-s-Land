"""Amber Coast: the modern desert map, half sea and half land. Writes src/war/maps/amber-coast.json.

The sea fills the north, the desert the south, with one long winding shore between them. On land: an oil field with burning wells, an
old walled town with a mosque on a headland, an airstrip, a refinery whose tanks blow up one after the other, and a jumbo jet that broke
apart on the beach. Out at sea stands an oil rig, joined to the land by a long sloping causeway. Each army has a naval harbour in its
corner: a destroyer, two corvettes and a missile submarine, bows to the open sea.

python tools/make_amber.py
"""
import json, math, os, random

PI = math.pi; R = random.Random(308)

# The shore from west to east; the land lies south of it (z grows to the south).
SHORE = [(-760, 34), (-640, 30), (-585, 24), (-540, 30), (-490, 44), (-440, 66), (-390, 80), (-345, 82), (-312, 66), (-288, 30), (-272, -8), (-250, -32), (-222, -42), (-192, -36), (-168, -12), (-152, 26), (-128, 62), (-92, 84), (-52, 86),
         (-14, 66), (14, 56), (46, 60), (84, 74), (128, 76), (170, 60), (205, 42), (240, 34), (272, 32), (304, 36), (336, 50), (368, 72), (404, 80), (446, 66), (492, 44), (540, 30), (585, 24), (640, 30), (760, 34)]
def rag(p):      # a ragged line: small capes between the points
    out = []
    for (x0, z0), (x1, z1) in zip(p, p[1:]):
        for k in range(3):
            t = k / 3; x = x0 + (x1 - x0) * t; z = z0 + (z1 - z0) * t; out.append([round(x, 1), round(z + (math.sin(x * .11) * 2.2 + math.sin(x * .043 + 1) * 3 if k else 0), 1)])
    return out + [list(p[-1])]
COAST = rag(SHORE) + [[760, 760], [-760, 760]]

def blob(cx, cz, rx, rz, seed, n=18, rough=.16): return [[round(cx + math.cos(i / n * 2 * PI) * rx * (1 + rough * math.sin(i / n * 6 * PI + seed)), 1), round(cz + math.sin(i / n * 2 * PI) * rz * (1 + rough * math.sin(i / n * 4 * PI + seed * 2)), 1)] for i in range(n)]
def pier_z(x, z0, z1, y0=.5, y1=None, w=3.2, **k):
    """A pier running out to sea from z0 (land, south) to z1 (north); y0 at the land end."""
    return {'x': x, 'z': (z0 + z1) / 2, 'len': abs(z1 - z0), 'w': w, 'yaw': PI / 2, 'y0': y0, 'y1': y0 if y1 is None else y1, **k}

RIG = (0, -140); WAY = RIG[0] + 15.4      # the causeway meets the gap in the rig's south rail
JET = (268, 62)
A, B, C, D, E, F = (-300, 330), (-212, 46), (0, 340), (286, 300), JET, RIG

places = [
    {'id': 'A', 'name': 'Oil Field', 'x': A[0], 'z': A[1], 'r': 48, 'up': 1, 'kind': 'bunker', 'bare': True, 'shore': [-330, -20]},
    {'id': 'B', 'name': 'Old Town', 'x': B[0], 'z': B[1], 'r': 46, 'up': 3, 'kind': 'town', 'bare': True, 'shore': [-215, -100]},
    {'id': 'C', 'name': 'Airstrip', 'x': C[0], 'z': C[1], 'r': 52, 'up': .5, 'kind': 'bunker', 'bare': True, 'stand': [0, -22], 'shore': [-70, -20]},
    {'id': 'D', 'name': 'Refinery', 'x': D[0], 'z': D[1], 'r': 50, 'up': 1, 'kind': 'bunker', 'bare': True, 'stand': [0, 4], 'shore': [370, -20]},
    {'id': 'E', 'name': 'Flight 308', 'x': E[0], 'z': E[1], 'r': 52, 'up': -2.4, 'kind': 'bunker', 'bare': True, 'stand': [0, 20], 'shore': [268, -60]},
    {'id': 'F', 'name': 'Platform Seven', 'x': F[0], 'z': F[1], 'r': 34, 'up': 0, 'kind': 'ship', 'bare': True, 'afloat': True, 'stand': [2, 6], 'shore': [0, -215]},
]
bases = [{'x': -520, 'z': 132, 'r': 36, 'up': 1, 'name': 'Iron Pact headquarters'}, {'x': 520, 'z': 132, 'r': 36, 'up': 1, 'name': 'Coalition headquarters'}]

# The harbours: two piers each, bows to the open sea. In the order of the fleet's boats: destroyer, corvette, corvette, submarine.
harbour = lambda s: [[s * 468.6, -75, 0], [s * 488.6, -62, 0], [s * 424.2, -28, 0], [s * 408.2, -22, 0]]
piers = [p for s in (-1, 1) for p in (pier_z(s * 480, 62, -126), pier_z(s * 416, 86, -62))] + [pier_z(WAY, 70, RIG[1] + 14.2, .9, 6.5, w=4.4, rail=True)]

roads = [
    {'w': 4.6, 'paved': True, 'p': [[-640, 150], [-520, 138], [-440, 148], [-340, 160], [-215, 148], [-100, 130], [0, 128], [110, 138], [200, 154], [330, 168], [440, 148], [520, 138], [640, 150]]},   # the coast highway
    {'w': 3, 'p': [[-480, 140], [-480, 100], [-480, 64]]}, {'w': 3, 'p': [[-440, 148], [-420, 116], [-416, 88]]}, {'w': 3, 'p': [[480, 140], [480, 100], [480, 64]]}, {'w': 3, 'p': [[440, 148], [420, 116], [416, 88]]},
    {'w': 3.4, 'p': [[0, 128], [12, 100], [WAY, 68]]},
    {'w': 3, 'p': [[-215, 148], [-212, 100], [-212, 46], [-212, 22]]}, {'w': 2.2, 'p': [[-330, 158], [-290, 110], [-262, 62], [-212, 46], [-174, 52], [-140, 90], [-100, 130]]}, {'w': 2, 'p': [[-240, 12], [-232, 42], [-240, 74], [-212, 92]]}, {'w': 2, 'p': [[-190, 10], [-186, 46], [-192, 76], [-212, 92]]},
    {'w': 3, 'p': [[-440, 148], [-428, 240], [-376, 306], [-300, 330], [-210, 338], [-118, 340]]}, {'w': 2.6, 'p': [[-215, 148], [-226, 236], [-262, 296], [-300, 330]]}, {'w': 2.6, 'p': [[-100, 130], [-112, 200], [-60, 262], [-30, 306]]},
    {'w': 3, 'p': [[0, 128], [30, 210], [20, 290], [0, 318]]}, {'w': 3, 'p': [[118, 340], [190, 330], [286, 304]]}, {'w': 3, 'p': [[286, 304], [336, 236], [330, 168]]}, {'w': 2.6, 'p': [[200, 154], [226, 226], [286, 304]]},
    {'w': 2.4, 'p': [[330, 168], [300, 140], [268, 122]]}, {'w': 2.4, 'p': [[200, 154], [222, 112], [236, 70]]},
    {'w': 2.8, 'p': [[-520, 138], [-546, 250], [-490, 372], [-390, 424], [-210, 436], [-20, 430], [180, 432], [370, 422], [480, 372], [546, 250], [520, 138]]}, {'w': 2.6, 'p': [[-300, 330], [-330, 384], [-390, 424]]}, {'w': 2.6, 'p': [[286, 304], [330, 372], [370, 422]]},
]

# --- what stands where ---
build = []; add = lambda do, by, off, name=None, yaw=0, sure=False, names=None, **w: build.append({'do': do, 'by': by, **({'at': [round(off[0], 2), round(off[1], 2)]} if off else {}), **({'name': name} if name else {}), **({'names': names} if names else {}), 'yaw': round(yaw, 3), **({'sure': True} if sure else {}), **({'with': w} if w else {})})
def house(by, x, z, name, yaw=0, **w): c = dict(zip('ABCDEF', (A, B, C, D, E, F)))[by]; add('house', by, (x - c[0], z - c[1]), name, yaw, True, **w)
def piece(by, x, z, name, yaw=0, **w): c = dict(zip('ABCDEF', (A, B, C, D, E, F)))[by]; add('piece', by, (x - c[0], z - c[1]), name, yaw, **w)
H = PI / 2; MUD = ([1, .95, .86], [1.12, 1.05, .95], [.9, .82, .72], [1.2, 1.16, 1.08])

# B, the old town: the mosque and its minaret on the point, a market on the square, lanes of mud-brick houses, the wall and the gate to the south.
house('B', -212, -6, 'Mosque', 0, solid=[17, 12, 19]); house('B', -232, 6, 'Mosque_Tower', 0, s=1.15, solid=[3.6, 24, 3.6]); house('B', -192, -14, 'Mosque_Tower', 0, s=.95, solid=[3, 20, 3])
house('B', -212, 97, 'Gate_Egypt', 0, s=.72, solid=False)
for sx in (-1, 1):
    for i in range(5):
        a = i * .2; piece('B', -212 + sx * (10.6 + i * 6.1), 97 - i * i * 1.25, 'Wall_Demaged_Egypt' if i in (1, 3) else 'Wall_Egypt', -sx * a * .95, s=.62, tall=.5 if i != 3 else .36, solid=[6.2, 3.1 if i != 3 else 2.2, 1.4], hp=7, dust=True)
for i in range(16):
    a = i / 16 * 2 * PI + .2; d = 11.5 + (i % 3) * 1.6; piece('B', -212 + math.cos(a) * d, 46 + math.sin(a) * d, ('Marketplace_Stand_Simple', 'Stand_Egypt', 'Marketplace_Stand_Simple', 'Market_Table_Egypt')[i % 4], -a + H, s=1.05, solid=[2.4, 1.1, 1.2], hp=.5)
build.append({'do': 'scatter', 'by': 'B', 'names': ['Amphora_Simple_Egypt_A', 'Amphora_Simple_Egypt_C', 'Amphora_Tall_Egypt', 'Crate_Egypt', 'Crate_Big_Egypt', 'Bowl_Spice_Full_Egypt', 'Crate_Box'], 'n': 70, 'ring': [9, 44], 'hp': .3, 'gap': .2, 'size': {'Amphora': [1, 1.5], 'Crate_E': [1.2, 1.7], 'Crate_B': [1.1, 1.5]}})
build.append({'do': 'street', 'by': 'B', 'names': 'town', 'reach': 50, 'gap': 1, 'skip': .07, 'clear': 15.5})
build.append({'do': 'blocks', 'by': 'B', 'names': 'town', 'n': 120, 'ring': [19, 47], 'gap': 1.1})

# A, the oil field: nodding pumps (desert.js draws the moving parts), burning wells, crew huts, trucks.
pumps = [[-338, 318, .2], [-322, 352, -.3], [-282, 356, 2.9], [-262, 326, 3.4], [-352, 290, .4], [-244, 300, 2.7], [-312, 296, -.1], [-276, 292, 3.2], [-366, 340, .1], [-232, 356, 3], [-400, 262, .5], [-386, 372, .3], [-180, 372, 2.8]]
wells = [[-330, 338], [-268, 342], [-296, 306], [-362, 314], [-236, 326], [176, 250]]
for x, z in wells: piece('A', x, z, 'Well_Burst', R.uniform(0, 6), solid=[1.6, 1.8, 1.6], hp=30)
house('A', -318, 372, 'Military_Barracks', .1, solid=[10.5, 4.6, 13.6]); house('A', -276, 378, 'Water_Tower_Medium', 0, solid=[6, 14, 6]); piece('A', -292, 372, 'Car_Truck_Tanker', .7, solid=[2.5, 3, 10.2], hp=2.6); piece('A', -344, 366, 'Car_Truck_Tanker_Destroyed_Apocalypse', 2.1, solid=[2.6, 2.4, 11], hp=9)
build.append({'do': 'scatter', 'by': 'A', 'names': ['Barrel_Old', 'Barrel_Old', 'Pipe_Concrete_Stack', 'Crate_Supply', 'Cargo_Shipping_orange', 'Sandbags_Straight', 'Sandbags_Straight', 'Barrier_Concrete'], 'n': 60, 'ring': [10, 56], 'hp': 1.6, 'gap': .9})

# C, the airstrip: runway east-west, two hangars, the tower, parked wrecks, sandbags.
house('C', -58, 296, 'Airport_Hangar', 0, s=.62, solid=[31, 11, 25]); house('C', 74, 298, 'Airport_Hangar', 0, s=.52, solid=[26, 9, 21]); house('C', 34, 294, 'Airport_Control_Tower', 0, s=.82, solid=[6.2, 24, 6.2])
piece('C', -108, 322, 'Windsock', .4, solid=[.3, 5, .3], hp=1); piece('C', 108, 322, 'Windsock', .4, solid=[.3, 5, .3], hp=1)
piece('C', -34, 362, 'Helicopter_Broken_Apocalypse', .8, solid=[3, 2, 7], hp=9); piece('C', 56, 320.5, 'Car_Truck_Tanker', 1.3, solid=[2.5, 3, 10.2], hp=2.6); piece('C', -92, 361, 'Military_Truck_Apocalypse', 2.4, solid=[2.6, 2.6, 7.6], hp=6)
for i in range(18): piece('C', 112 + (i % 6) * 4.2, 274 + (i // 6) * 4, 'Solar_Panel', PI, solid=[2.7, 1.5, 1.5], hp=.5)
build.append({'do': 'scatter', 'by': 'C', 'names': ['Sandbags_Straight', 'Barrier_Concrete', 'Crate_Supply', 'Crate_Army_A', 'Barrel_Old', 'Cargo_Shipping_white', 'Sandbags_Straight', 'Barrier_Concrete_Demaged'], 'n': 120, 'box': [-104, -24, 208, 52], 'hp': 1.5, 'gap': .9})

# D, the refinery: towers and pipes, four big tanks and four small ones that go up in a chain, the flare stacks.
house('D', 286, 266, 'Industry_Refinery', 0, s=1.5, solid=[31, 10, 20]); house('D', 246, 262, 'Silo', 0, s=1.3, solid=[5, 11, 5]); house('D', 238, 266, 'Silo', 0, s=1.3, solid=[5, 11, 5])
for x, z in ((322, 290), (341, 293), (321, 310), (340, 313)): piece('D', x, z, 'Oil_Tank', 0, solid=[13.4, 7.4, 13.4], hp=2.4)
for x, z in ((250, 318), (262, 322), (249, 332), (262, 336)): piece('D', x, z, 'Oil_Tank_Small', 0, solid=[8.2, 6.2, 8.2], hp=1.9)
flares = [[302, 342], [226, 282]]
for x, z in flares: house('D', x, z, 'Flare_Stack', 0, solid=[2.6, 26, 2.6])
piece('D', 276, 332, 'Car_Truck_Tanker', 1.8, solid=[2.5, 3, 10.2], hp=2.6); piece('D', 306, 326, 'Car_Truck_Tanker', .3, solid=[2.5, 3, 10.2], hp=2.6)
build.append({'do': 'scatter', 'by': 'D', 'names': ['Barrel_Old', 'Barrier_Concrete', 'Pipe_Concrete_Stack', 'Cargo_Shipping_Blue', 'Cargo_Shipping_red', 'Sandbags_Straight', 'Sandbags_Straight', 'Crate_Supply', 'Barrier_Concrete_Demaged'], 'n': 66, 'ring': [8, 58], 'hp': 1.6, 'gap': .9})
# The pipeline from the oil field to the refinery, and one down to the sea, with gaps where roads cross and where it was blown up.
line = [(x, 384 + 5 * math.sin(x / 70)) for x in range(-216, 250, 1)]; k = 0
for i in range(0, len(line) - 8, 8):
    (x0, z0), (x1, z1) = line[i], line[i + 8]; k += 1
    if k in (9, 10, 21, 33, 34, 47) or k % 13 == 0: continue
    piece('C', (x0 + x1) / 2, (z0 + z1) / 2, 'Pipeline', -math.atan2(z1 - z0, x1 - x0), solid=[8, 1.5, 1.9], hp=1.6)

# E, the jumbo: the plane itself is a hulk (hulks.json); around it what it left on the sand.
for i in range(46):
    a = R.uniform(0, 2 * PI); d = R.uniform(9, 50); x, z = JET[0] + math.cos(a) * d * .9, JET[1] + math.sin(a) * d
    if z < 44: continue
    piece('E', x, z, R.choice(['Rubble_Apocalypse_C', 'Crate_Box', 'Cargo_Shipping_white', 'Crate_Supply', 'Rubble_Apocalypse_B', 'Sandbags_Straight', 'Sandbags_Straight']) if d > 16 else 'Crate_Box', R.uniform(0, 6), solid=True, hp=1.4)
for dx, dz, y in ((-34, 34, .5), (34, 40, -.4), (-40, 4, 1.1), (42, 10, 2)): piece('E', JET[0] + dx, JET[1] + dz, 'Tent_Bloemfontein_Big', y, s=.6, solid=[5.6, 2, 3.6], hp=1)

# By the water: fishing boats, a yacht nobody came back for, jetties below the town.
for x, z, y, n, w in ((-120, 40, .6, 'Boat_Fishing', {'at': -2.3, 's': .7, 'solid': [5, 5, 14], 'hp': 12}), (-84, 62, -.5, 'Boat_Fishing', {'at': -2.2, 's': .6, 'solid': [4.4, 5, 12], 'hp': 12}), (120, 46, .3, 'Boat_Sail', {'at': -1.1, 's': .75, 'solid': [4.6, 6, 14], 'hp': 12}), (-318, 44, 2.4, 'Boat_Fishing', {'at': -2.2, 's': .65, 'solid': [4.6, 5, 12.6], 'hp': 12}), (388, 60, -.3, 'Boat_Sail', {'at': -1.1, 's': .62, 'solid': [4, 6, 12], 'hp': 12}), (-150, 2, 1.2, 'Boat_Speed', {'at': -.95, 'solid': [2.8, 2, 9], 'hp': 3})): piece('B', x, z, n, y, **w)

# The headquarters: a command building, towers, a helipad, containers.
for s in (-1, 1):
    P = 'A' if s < 0 else 'D'; X = s * 520
    house(P, X + s * 30, 106, 'Military_Headquarters', 0, solid=[20, 10, 12]); house(P, X + s * 34, 162, 'Military_Barracks', 0, solid=[10.5, 4.6, 13.6]); piece(P, X + s * 60, 130, 'Scifi_Helipad', 0, hp=40); house(P, X - s * 36, 102, 'Military_Tower', 0, solid=[5, 9, 5]); house(P, X - s * 30, 176, 'Military_Tower', 0, solid=[5, 9, 5]); house(P, X + s * 74, 92, 'Cell_Tower_Triangle', 0, solid=[4, 26, 4])
    for i in range(7): piece(P, X - s * 2 + (i - 3) * 2.9, 84, ('Cargo_Shipping_Blue', 'Cargo_Shipping_orange', 'Cargo_Shipping_white', 'Cargo_Shipping_red')[i % 4], 0, solid=[2.4, 2.5, 6], hp=4)
    house(P, s * 448, 92, 'Crane_Docks', 0, s=.5, solid=[7, 14, 11])
# Mesas: in the corners, and one in the middle of the desert.
for x, z, s, y in ((-596, 436, 1.5, .4), (-500, 462, 1.1, 2), (596, 430, 1.6, 1.2), (494, 462, 1.1, 2.6), (-150, 262, .8, .9), (140, 466, 1.2, 4), (-120, 470, 1.15, 1), (410, 300, .95, 3.2), (-470, 250, .75, 5)): house('C', x, z, 'Mountain_Desert', y, s=s, y=-1.2, solid=[34 * s, 27 * s, 34 * s])

M = {
    'id': 'amber-coast', 'name': 'Amber Coast', 'size': [1280, 960], 'modern': True, 'naval': True, 'swell': True, 'offing': -60,
    'desert': {
        'runway': {'x': 0, 'z': 340, 'len': 236, 'w': 26}, 'pads': [[-58, 318, 20, 10], [74, 316, 18, 9], [34, 304, 9, 9], [286, 282, 44, 42], [-514, 128, 44, 36], [514, 128, 44, 36], [-448, 92, 46, 10], [448, 92, 46, 10]], 'plaza': [[-212, 46, 17], [-212, -2, 22], [-212, 78, 7]],
        'oil': [[-300, 332, 44], [-362, 314, 14], [-236, 326, 14], [176, 250, 16], [330, 302, 26], [256, 328, 16], [268, 70, 30]], 'oasis': [[-84, 208, 46], [-212, 46, 10], [120, 232, 16]],
        'pumps': pumps, 'wells': wells, 'flares': flares, 'flats': [[-230, 366, 270, 402], [-125, 280, 160, 372]],
        'gate': [-212, 97, 5.2, 3.4, 5.6], 'stacks': [[-258, -52, .8], [-176, -44, 1], [-234, -66, .55], [112, 34, .6], [322, 6, .7]],
        'dunes': [[-520, 330, 130, 120, 6.5], [-160, 210, 150, 70, 3], [160, 220, 110, 60, 4], [470, 300, 130, 110, 6.5], [0, 440, 420, 40, 3.5], [-390, 210, 70, 60, 4.5], [400, 220, 60, 60, 4]],
    },
    'hulks': [{'name': 'Jumbo', 'data': 'jumbo', 'x': JET[0], 'z': JET[1], 'yaw': -PI / 2, 'lift': -.12}, {'name': 'Rig', 'data': 'rig', 'x': RIG[0], 'z': RIG[1], 'yaw': 0, 'y': -15.9, 'gate': [15.4, 2.2, 14]}],
    'mood': {'label': 'Desert morning', 'az': 292, 'el': 40, 'sun': ['#ffe7bd', 6.4], 'sky': ['#8fb9e6', 1.75], 'ground': '#b08a58', 'env': ['#7fb0de', '#ffe3b4', 0.75], 'fog': ['#dcc39a', 0.012, 2.4, 0.8], 'dust': 0.7, 'dustCol': '#ffe2b0', 'cloud': 0.12, 'wind': [1.3, 0.5], 'sat': 1.08, 'con': 1.08, 'vig': 0.32, 'lift': '#dbe6fa', 'gain': '#fff1d6', 'smoke': 0.9, 'rim': 0.4, 'sky2': ['#3f7fc8', '#ffe0a8', 0, 0.35], 'lamps': 0},
    'moods': {
        'shamal': {'label': 'Sandstorm', 'az': 262, 'el': 48, 'sun': ['#ffbd74', 2.6], 'sky': ['#d9a268', 2.0], 'ground': '#a5713f', 'env': ['#b98650', '#e6b078', 0.5], 'fog': ['#c08a4e', 0.085, 4.2, 1.35], 'dust': 1, 'dustCol': '#ffc98a', 'cloud': 0.35, 'wind': [4.2, 1.1], 'sat': 0.92, 'con': 1.0, 'vig': 0.46, 'lift': '#ecc9a0', 'gain': '#ffe6c4', 'smoke': 0.85, 'rim': 0.7, 'sky2': ['#8a5a30', '#e0a060', 0, 1.6], 'lamps': 0.6, 'sand': 1},
        'amber': {'label': 'Amber evening', 'az': 286, 'el': 17, 'sun': ['#ff9440', 6.6], 'sky': ['#7f8fc8', 1.5], 'ground': '#9a6440', 'env': ['#5f74b0', '#ff9c58', 0.7], 'fog': ['#e08c52', 0.02, 2.0, 0.9], 'dust': 0.9, 'dustCol': '#ffb066', 'cloud': 0.2, 'wind': [0.9, 0.3], 'sat': 1.12, 'con': 1.08, 'vig': 0.42, 'lift': '#cfd6f6', 'gain': '#ffe8c8', 'smoke': 0.85, 'rim': 0.7, 'sky2': ['#33417f', '#ff8a40', 0.1, 0.7], 'lamps': 0.7},
        'inferno': {'label': 'Burning night', 'az': 40, 'el': 46, 'sun': ['#8fa6ff', 1.7], 'sky': ['#4d62a0', 1.35], 'ground': '#5a3622', 'env': ['#101a38', '#6a3a20', 0.45], 'fog': ['#2a2038', 0.03, 1.8, 1.0], 'dust': 0.4, 'dustCol': '#ff9a50', 'cloud': 0.2, 'wind': [0.8, 0.3], 'sat': 1.04, 'con': 1.04, 'vig': 0.48, 'lift': '#aebcf4', 'gain': '#ffeeda', 'smoke': 0.22, 'rim': 3.4, 'sky2': ['#050818', '#8a4a28', 1, 0.5], 'lamps': 1, 'torch': True, 'far': 'guns'},
        'pearl': {'label': 'Pearl dawn', 'az': 70, 'el': 22, 'sun': ['#ffc0a0', 4.4], 'sky': ['#b4b6e0', 1.5], 'ground': '#a88678', 'env': ['#9aa6d6', '#ffcbb8', 0.7], 'fog': ['#e0bdb6', 0.06, 1.2, 1.0], 'dust': 0.35, 'dustCol': '#ffe4d6', 'cloud': 0.15, 'wind': [0.5, 0.2], 'sat': 0.98, 'con': 1.02, 'vig': 0.38, 'lift': '#dad6fa', 'gain': '#fff0e4', 'smoke': 0.85, 'rim': 0.6, 'sky2': ['#6a80c8', '#ffb8a0', 0.05, 0.6], 'lamps': 0.3},
    },
    'rounds': ['field', 'amber', 'shamal', 'inferno', 'pearl'],
    'seeds': {'craters': 71, 'fields': 3, 'places': 88, 'country': 308}, 'hills': {'base': 2.6, 'waves': [[170, 2.6, 5, 2, 4], [72, 1.4, 0, 0, 5], [26, .4, 0, 0, 6]]},
    'coast': COAST, 'islands': [blob(-330, -330, 26, 18, 1), blob(340, -340, 24, 20, 3), blob(-560, -300, 20, 26, 5), blob(566, -320, 22, 20, 2), blob(-132, -318, 13, 10, 6), blob(140, -420, 18, 12, 4)], 'ponds': [blob(-84, 208, 24, 13, 2)],
    'shoals': [], 'rise': [[-212, -10, 34, 26, 2], [-600, 420, 120, 90, 9], [600, 420, 120, 90, 9], [-330, -330, 18, 12, 5], [340, -340, 16, 14, 5]],
    'stage': {'x': -212, 'z': 62, 'a': 0}, 'places': places, 'bases': bases,
    'fleet': [[f'{k}_{t}' for k in ('kodiak', 'kodiak', 'lancer', 'badger', 'badger', 'ranger', 'sovereign', 'corvette', 'corvette', 'typhoon')] for t in (0, 1)],
    'squadron': [['krait', 'shade_0', 'reaper_0', 'wasp_0'], ['viper', 'shade_1', 'reaper_1', 'wasp_1']], 'harbours': [harbour(-1), harbour(1)], 'piers': piers,
    'roads': roads, 'cobbles': [], 'squares': [], 'river': [[-1400, 1200, 3], [-1420, 1220, 3]],
    'trenches': [[[-352, 268], [-330, 262], [-304, 268], [-280, 262], [-258, 268]], [[-60, 382], [-30, 376], [0, 382], [34, 376], [64, 382]], [[232, 236], [254, 230], [278, 236], [302, 230]], [[226, 128], [244, 134], [262, 130], [284, 136], [304, 130]], [[-170, 122], [-150, 116], [-128, 112]], [[60, 100], [84, 106], [110, 100], [134, 104]]],
    'waste': [[-300, 330, 60, 44, 30], [0, 360, 90, 26, 22], [286, 300, 56, 46, 18], [268, 84, 46, 36, 22], [60, 150, 60, 30, 14], [-120, 160, 60, 30, 12]],
    'sets': {'town': ['House_Small_Egypt', 'House_Medium_Egypt', 'House_Big_Egypt', 'House_Huge_Egypt', 'House_Big_Egypt', 'House_Small_Egypt']},
    'build': build, 'fires': [[-226, 60], [-196, 34], [0, 322], [282, 316], [256, 88], [-306, 316], [-500, 150], [500, 150]], 'fields': 0, 'hedges': 0, 'orchards': [], 'ruins': [], 'wrecks': [], 'cars': [],
}
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'war', 'maps', 'amber-coast.json'); json.dump(M, open(out, 'w'), separators=(',', ':')); print('WROTE', os.path.getsize(out), 'bytes', len(build), 'steps')
