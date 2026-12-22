"""Operation Fjord: Norway in the winter of 1944. Writes src/war/maps/fjord.json.

The sea lies to the south and an arm of it, the fjord, reaches up into the middle of the map. At its head stands a small wooden town. A
railway crosses the north between two stations, a coast battery stands on the western headland over the water, a fishing harbour on the
eastern shore, and a pass in the snow leads behind the town. A high bridge crosses the fjord; ships pass under it. Each army has a harbour
in its corner. When an army has lost five flags the Bismarck drops anchor off the coast for it.

python tools/make_fjord.py      (the railway pieces come from public/models/rail.glb, made by tools/make_rail.py)
"""
import json, math, os

PI = math.pi; H = PI / 2; HERE = os.path.dirname(os.path.abspath(__file__))
A, B, C, D, E, F = (-205, 178), (-270, -196), (0, -112), (270, -196), (212, 176), (0, -340)
AT = dict(zip('ABCDEF', (A, B, C, D, E, F)))
cape = json.load(open(os.path.join(HERE, '..', 'src', 'war', 'maps', 'cape-anvil.json')))      # the light and weather of the other winter map, a little changed below

def pier(x, z0, z1, y0=.5, y1=None, w=3.2, **k):
    """A pier or a stretch of bridge north-south, z0 the land end. (Its first end lies south.)"""
    y1 = y0 if y1 is None else y1; lo, hi = (y0, y1) if z0 > z1 else (y1, y0)
    return {'x': x, 'z': (z0 + z1) / 2, 'len': abs(z1 - z0), 'w': w, 'yaw': H, 'y0': lo, 'y1': hi, **k}
def bridge(x0, x1, z, h=12.4, ramp=46, w=6):
    part = lambda a, b, ya, yb, **k: {'x': (a + b) / 2, 'z': z, 'len': b - a, 'w': w, 'yaw': 0, 'y0': ya, 'y1': yb, 'rail': True, **k}
    return [part(x0, x0 + ramp, 1.6, h), part(x0 + ramp, x1 - ramp, h, h, span=True), part(x1 - ramp, x1, h, 1.6)]

# The land, seen from above: the south shore from west to east with the fjord cut into it.
west = [(-900, 236), (-576, 236), (-500, 240), (-440, 246), (-380, 242), (-330, 226), (-285, 232), (-245, 246), (-205, 252), (-165, 244), (-128, 220), (-104, 184), (-88, 140), (-78, 92), (-74, 44), (-66, 0), (-48, -34), (-20, -52)]
shore = west + [(-x, z + (3 if i % 2 else -3)) for i, (x, z) in reversed(list(enumerate(west)))]
def rag(p):
    out = []
    for (x0, z0), (x1, z1) in zip(p, p[1:]):
        for k in range(3): t = k / 3; x = x0 + (x1 - x0) * t; z = z0 + (z1 - z0) * t; out.append([round(x + (math.sin(z * .13) * 2.2 if k else 0), 1), round(z + (math.sin(x * .11) * 2.2 + math.sin(x * .043 + 1) * 2.6 if k else 0), 1)])
    return out + [list(p[-1])]
COAST = rag(shore) + [[900, -900], [-900, -900]]
LIGHT = (-168, 226)

places = [
    {'id': 'A', 'name': 'Coast Battery', 'x': A[0], 'z': A[1], 'r': 40, 'up': 8, 'kind': 'bunker', 'bare': True, 'shore': [-205, 300]},
    {'id': 'B', 'name': 'West Station', 'x': B[0], 'z': B[1], 'r': 42, 'up': 0, 'kind': 'village', 'bare': True},
    {'id': 'C', 'name': 'Skarvik', 'x': C[0], 'z': C[1], 'r': 46, 'up': .6, 'kind': 'village', 'shore': [0, 0]},
    {'id': 'D', 'name': 'East Station', 'x': D[0], 'z': D[1], 'r': 42, 'up': 0, 'kind': 'village', 'bare': True},
    {'id': 'E', 'name': 'Fish Harbour', 'x': E[0], 'z': E[1], 'r': 42, 'up': 0, 'kind': 'village', 'bare': True, 'shore': [212, 300]},
    {'id': 'F', 'name': 'The Pass', 'x': F[0], 'z': F[1], 'r': 36, 'up': 7, 'kind': 'bunker', 'bare': True},
]
bases = [{'x': -485, 'z': 20, 'r': 34, 'up': 1.5, 'name': 'German headquarters'}, {'x': 485, 'z': 20, 'r': 34, 'up': 1.5, 'name': 'American headquarters'}]
piers = [pier(s * x, 226, 342) for s in (-1, 1) for x in (470, 410)] + [pier(E[0] + dx, 222, 286) for dx in (-22, 14)] + [pier(14, -66, -18)] + bridge(-122, 122, 112)
# In the order of the fleet's boats: destroyer, submarine, two landing boats, and where the battleship drops anchor. Bows to the open sea.
harbour = lambda s: [[s * 463.4, 318, PI], [s * 416, 318, PI], [s * 477, 300, PI], [s * 404.6, 300, PI], [s * 130, 372, s * H]]

RAIL = -232
SIDE = RAIL - 8
roads = [
    {'w': 3.4, 'p': [[-576, RAIL], [-400, RAIL], [-270, RAIL], [-120, RAIL], [0, RAIL], [120, RAIL], [270, RAIL], [400, RAIL], [576, RAIL]]},      # the railway's bed
    {'w': 2.6, 'p': [[-324, SIDE], [-270, SIDE], [-216, SIDE]]}, {'w': 2.6, 'p': [[216, SIDE], [270, SIDE], [324, SIDE]]},
    {'w': 3, 'p': [[-576, 10], [-485, 20], [-420, 30], [-330, 10], [-230, -40], [-130, -90], [0, -112], [130, -90], [230, -40], [330, 10], [420, 30], [485, 20], [576, 10]]},      # the coast road, round the head of the fjord
    {'w': 2.8, 'p': [[-485, 20], [-470, -90], [-400, -170], [-270, -196], [-150, -190], [-60, -150], [0, -112]]}, {'w': 2.8, 'p': [[485, 20], [470, -90], [400, -170], [270, -196], [150, -190], [60, -150], [0, -112]]},
    {'w': 2.8, 'p': [[-330, 10], [-310, 90], [-260, 150], [-205, 160], [-160, 124], [-122, 112]]}, {'w': 2.8, 'p': [[330, 10], [310, 90], [260, 146], [212, 160], [160, 124], [122, 112]]},      # to the bridge
    {'w': 2.6, 'p': [[0, -112], [-14, -190], [10, -270], [0, -340]]}, {'w': 2.6, 'p': [[-270, -196], [-250, -290], [-130, -350], [0, -340], [130, -350], [250, -290], [270, -196]]},
    {'w': 2.8, 'p': [[-485, 20], [-480, 120], [-470, 224]]}, {'w': 2.6, 'p': [[-478, 180], [-430, 200], [-410, 224]]}, {'w': 2.8, 'p': [[485, 20], [480, 120], [470, 224]]}, {'w': 2.6, 'p': [[478, 180], [430, 200], [410, 224]]},
    {'w': 2.2, 'p': [[212, 160], [200, 196], [190, 220]]},
]

build = []
def put(do, by, x, z, name, yaw=0, **w):
    c = AT[by]; build.append({'do': do, 'by': by, 'at': [round(x - c[0], 2), round(z - c[1], 2)], 'name': name, 'yaw': round(yaw, 3), **({'sure': True} if do == 'house' else {}), **({'with': w} if w else {})})
house = lambda *a, **w: put('house', *a, **w)
piece = lambda *a, **w: put('piece', *a, **w)
def scatter(by, n, names, hp=1.4, gap=1.1, **w): build.append({'do': 'scatter', 'by': by, 'names': names, 'n': n, 'hp': hp, 'gap': gap, **w})
RED, WHITE = [.34, .035, .022], [.62, .61, .57]

# The railway: track from edge to edge, a goods train at each station, single wagons in between.
for i in range(192): piece('B' if i < 96 else 'D', -573 + i * 6, RAIL, 'Rail_Track', H, solid=False, hp=60)
for by, s in (('B', -1), ('D', 1)):
    x = s * 270; k = -s
    for i in range(16): piece(by, x - 45 + i * 6, SIDE, 'Rail_Track', H, solid=False, hp=60)      # a siding: the main track stays free for the armoured train
    for j, (n, l) in enumerate((('Freight_Train', 14.6), ('Train_Wagon_Cargo', 14.2), ('Train_Wagon_Oil', 11.4), ('Train_Wagon_Hopper', 10.2), ('Train_Wagon_Cargo', 14.2))):
        piece(by, x + (j - 2) * 15 * k * -1, SIDE, n, H, y=.3, solid=[3.2, {'Freight_Train': 4.6, 'Train_Wagon_Cargo': 1.4}.get(n, 3.5), l], hp=14)
    house(by, x, -208, 'Building_Warehouse', 0, paint=RED); house(by, x + s * 34, -176, 'Building_Warehouse', H, paint=[.3, .028, .02])
    build.append({'do': 'blocks', 'by': by, 'n': 26, 'ring': [18, 46], 'names': 'village', 'gap': 2.4})
    scatter(by, 70, ['Crate_Box', 'Crate_Supply', 'Barrel_Old', 'Logs', 'Logs', 'Sandbags_Straight', 'Sandbags_Straight', 'Barricade_Tank'], ring=[7, 44], hp=1)

# A, the battery: two big bunkers looking out to sea, guns between sandbags, the lighthouse below.
house('A', -222, 206, 'Bunker_Big', PI); house('A', -186, 206, 'Bunker_Big', PI); house('A', -238, 168, 'Bunker_Medium001', -2.2); house('A', -172, 164, 'Bunker_Medium001', 2.2); house('A', *LIGHT, 'Lighthouse', 0, s=1.4)
scatter('A', 80, ['Sandbags_Straight', 'Sandbags_Straight', 'Cannon_Pounder', 'Cannon_Pounder', 'Crate_Army_A', 'Barrel_Old', 'Rock_Large'], ring=[6, 38])
# C, the town at the head of the fjord.
house('C', -30, -150, 'Church_Western', 0, s=1.35, paint=WHITE); piece('C', -17, -101, 'Well', 0, solid=True, hp=3); piece('C', 9, -120, 'Snowman', 2.4, s=.8, solid=True, hp=.2)
build += [{'do': 'street', 'by': 'C', 'names': 'town', 'reach': 74, 'gap': 1.2, 'skip': .1, 'clear': 13}, {'do': 'blocks', 'by': 'C', 'n': 90, 'ring': [20, 58], 'names': 'village', 'gap': 2.2}]
scatter('C', 90, ['Crate_Box', 'Crate_Supply', 'Barrel_Old', 'Logs', 'Sandbags_Straight', 'Sandbags_Straight', 'Barricade_Tank', 'Boat', 'Fence_Classic_Snow'], ring=[8, 50], hp=.8, gap=1)
piece('C', 24, -34, 'Boat_Fishing', .1, at=-2.3, s=.6, solid=[4.4, 5, 12], hp=12)
# E, the fishing harbour: boat sheds, cranes, boats at the piers.
house('E', 180, 196, 'Building_Warehouse', .1, paint=RED); house('E', 250, 190, 'Building_Warehouse', -.1, paint=[.5, .25, .045])
for x, z, y in ((198, 258, 0), (218, 268, PI)): piece('E', x, z, 'Boat_Fishing', y, at=-2.3, s=.7, solid=[5, 5, 14], hp=12)
build += [{'do': 'blocks', 'by': 'E', 'n': 40, 'ring': [16, 46], 'names': 'village', 'gap': 2.2}]
scatter('E', 80, ['Crate_Box', 'Boat', 'Logs', 'Barrel_Old', 'Crane_Wood', 'Anchor', 'Cabin_Beach', 'Sandbags_Straight', 'Sandbags_Straight', 'Barricade_Tank'], ring=[7, 42], hp=1.1)
# F, the pass: a dug-in strongpoint among rocks.
house('F', 0, -362, 'Bunker_Big', 0); house('F', -26, -326, 'Bunker_Medium001', PI); house('F', 26, -326, 'Bunker_Medium001', PI)
scatter('F', 80, ['Sandbags_Straight', 'Sandbags_Straight', 'Rock_Large', 'Rock_Large', 'Crate_Army_A', 'Barricade_Tank', 'Tent_War'], ring=[6, 36], hp=1.6)

base = {**cape['mood'], 'label': 'Winter dawn', 'az': 110, 'el': 16, 'sun': ['#ffc49a', 4.8], 'fog': ['#bcc8dc', 0.012, 2.0, 0.9], 'sky2': ['#5a80c4', '#ffc08e', 0, 0.8]}
M = {
    'id': 'fjord', 'name': 'Operation Fjord', 'size': [1152, 896], 'naval': True, 'swell': True, 'snow': True, 'kits': ['rail'], 'beacon': {'x': LIGHT[0], 'z': LIGHT[1], 'y': 25}, 'paint': cape['paint'],
    'mood': base, 'moods': cape['moods'], 'rounds': ['field', 'blizzard', 'bluehour', 'aurora'],
    'seeds': {'craters': 31, 'fields': 9, 'places': 52, 'country': 1944}, 'hills': {'base': 3.4, 'waves': [[160, 3.6, 7, 3, 4], [66, 1.9, 0, 0, 5], [28, .7, 0, 0, 6]]},
    'coast': COAST, 'islands': [], 'shoals': [],
    # The walls of the fjord, the headland, mountains in the north.
    'rise': [[-150, 30, 52, 62, 21], [150, 30, 52, 62, 21], [-390, 130, 60, 44, 8], [390, 130, 60, 44, 8], [-400, -350, 120, 84, 28], [400, -350, 120, 84, 28], [-150, -404, 84, 52, 25], [150, -404, 84, 52, 25], [-120, -285, 60, 30, 8], [120, -285, 60, 30, 8], [-390, -80, 50, 44, 7], [390, -80, 50, 44, 7]],
    # Loose snow above the roads: where it breaks off, which way it runs, how wide, how far.
    'slides': [{'x': s * a, 'z': b, 'dx': 0, 'dz': 1, 'w': w, 'len': l} for s in (-1, 1) for a, b, w, l in ((150, -398, 84, 66), (400, -335, 96, 116), (152, 34, 62, 96))],
    'stage': {'x': 0, 'z': -96, 'a': 0}, 'places': places, 'bases': bases,
    'fleet': [['tigervi', 'panzer3', 'panzer3', 'leichttraktor', 'kubel', 'torpedo_0', 'xxi_0', 'lander_0', 'lander_0', 'bismarck_0'], ['sherman', 'sherman', 'sherman', 'willys', 'willys', 'torpedo_1', 'sub_1', 'lander_1', 'lander_1', 'bismarck_1'], ['train']],
    'rails': {'z': RAIL, 'end': 566, 'x': 0},
    'squadron': [['bf109', 'stuka'], ['mustang', 'thunderbolt']], 'harbours': [harbour(-1), harbour(1)], 'piers': piers,
    'roads': roads, 'cobbles': [[0, -112, 38]], 'squares': [[0, -110, 12]], 'river': [[-1300, 1000, 3], [-1320, 1020, 3]],
    'trenches': [[[-250, 140], [-228, 134], [-204, 140], [-180, 134]], [[-44, -306], [-20, -300], [0, -306], [22, -300], [44, -306]], [[-210, -226], [-204, -200], [-210, -176]], [[210, -226], [204, -200], [210, -176]], [[176, 142], [200, 136], [224, 142], [248, 136]]],
    'waste': [[-205, 176, 50, 36, 24], [0, -336, 46, 32, 22], [-270, -190, 50, 34, 18], [270, -190, 50, 34, 18], [0, -108, 46, 32, 10], [212, 172, 44, 28, 14]],
    'sets': cape['sets'], 'build': build, 'fires': [[-10, -118], [-262, -190], [262, -190], [205, 170], [-200, 170], [0, -334]], 'fields': 4, 'hedges': 10, 'orchards': [], 'ruins': [[-380, -20], [380, -20]],
    'wrecks': [['Sherman', -150, -60, 1], ['Tiger', 160, -70], ['Sherman', 340, 60], ['Tiger', -340, 60, 1]], 'cars': [[-20, -128], [-470, 50], [470, 50]],
}
out = os.path.join(HERE, '..', 'src', 'war', 'maps', 'fjord.json'); json.dump(M, open(out, 'w'), separators=(',', ':')); print('WROTE', os.path.getsize(out), 'bytes', len(build), 'steps')
