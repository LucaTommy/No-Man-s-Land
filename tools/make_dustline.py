"""Dustline: the modern inland map, a dry steppe with no water at all. Writes src/war/maps/dustline.json.

An airbase in the middle with a runway jets can land on; a radar station on a hill to the north; a small town on the highway to the west, a
fuel depot whose tanks go up in a chain to the east; a quarry in the south-west and a boneyard of dead machines in the south-east. Rock
ridges stand between them, so tanks have to choose a side. Half as big again as Port Meridian: this is a map for tanks and aircraft.

python tools/make_dustline.py
"""
import json, math, os, random

PI = math.pi; H = PI / 2; R = random.Random(77)
A, B, C, D, E, F = (-40, -360), (-330, -130), (0, 70), (330, -120), (-330, 330), (330, 330)
AT = dict(zip('ABCDEF', (A, B, C, D, E, F)))
places = [
    {'id': 'A', 'name': 'Radar Hill', 'x': A[0], 'z': A[1], 'r': 42, 'up': 9, 'kind': 'bunker', 'bare': True, 'stand': [0, 10]},
    {'id': 'B', 'name': 'Highway Town', 'x': B[0], 'z': B[1], 'r': 48, 'up': 1, 'kind': 'town', 'bare': True},
    {'id': 'C', 'name': 'The Airbase', 'x': C[0], 'z': C[1], 'r': 54, 'up': .5, 'kind': 'bunker', 'bare': True},
    {'id': 'D', 'name': 'Fuel Depot', 'x': D[0], 'z': D[1], 'r': 48, 'up': 1, 'kind': 'bunker', 'bare': True},
    {'id': 'E', 'name': 'The Quarry', 'x': E[0], 'z': E[1], 'r': 46, 'up': -1.5, 'kind': 'bunker', 'bare': True},
    {'id': 'F', 'name': 'The Boneyard', 'x': F[0], 'z': F[1], 'r': 48, 'up': 0, 'kind': 'bunker', 'bare': True},
]
bases = [{'x': -640, 'z': 60, 'r': 40, 'up': 1, 'name': 'Iron Pact headquarters'}, {'x': 640, 'z': 60, 'r': 40, 'up': 1, 'name': 'Coalition headquarters'}]
RUN = {'x': 0, 'z': 130, 'len': 330, 'w': 28}

roads = [
    {'w': 4.8, 'paved': True, 'p': [[-768, -10], [-640, 0], [-520, -50], [-420, -112], [-330, -130], [-200, -110], [-90, -72], [0, -62], [90, -70], [200, -104], [330, -120], [420, -106], [520, -48], [640, 0], [768, -10]]},      # the highway
    {'w': 3.4, 'p': [[-640, 0], [-640, 60], [-630, 130], [-560, 220], [-450, 300], [-330, 330], [-200, 326], [-70, 300], [70, 300], [200, 326], [330, 330], [450, 300], [560, 220], [630, 130], [640, 60], [640, 0]]},      # the southern track
    {'w': 3, 'p': [[-520, -50], [-500, -190], [-400, -300], [-240, -372], [-40, -360], [180, -376], [380, -310], [500, -190], [520, -48]]},      # over the northern hills
    {'w': 3.2, 'p': [[0, -62], [0, 10], [0, 70]]}, {'w': 3, 'p': [[-90, -72], [-120, -200], [-80, -300], [-40, -346]]}, {'w': 3, 'p': [[90, -70], [96, -190], [30, -300], [-40, -346]]},
    {'w': 3, 'p': [[-560, 60], [-420, 70], [-300, 60], [-200, 66], [-100, 72], [0, 70], [100, 72], [200, 66], [300, 60], [420, 70], [560, 60]]}, {'w': 3, 'p': [[-640, 60], [-560, 60]]}, {'w': 3, 'p': [[640, 60], [560, 60]]},
    {'w': 2.8, 'p': [[-330, -130], [-340, -20], [-300, 60], [-326, 190], [-330, 330]]}, {'w': 2.8, 'p': [[330, -120], [340, -20], [300, 60], [326, 190], [330, 330]]},
    {'w': 2.8, 'p': [[-200, 66], [-205, 150], [-160, 230], [-70, 300]]}, {'w': 2.8, 'p': [[200, 66], [205, 150], [160, 230], [70, 300]]}, {'w': 2.4, 'p': [[-330, -170], [-330, -130], [-318, -90]]}, {'w': 2.4, 'p': [[-372, -150], [-330, -130], [-288, -140]]},
    {'w': 2.6, 'p': [[-330, 330], [-300, 430], [-120, 480], [0, 470], [120, 480], [300, 430], [330, 330]]},
]

# --- what stands where ---
build = []
def put(do, by, x, z, name, yaw=0, **w):
    c = AT[by]; build.append({'do': do, 'by': by, 'at': [round(x - c[0], 2), round(z - c[1], 2)], 'name': name, 'yaw': round(yaw, 3), **({'sure': True} if do == 'house' else {}), **({'with': w} if w else {})})
house = lambda *a, **w: put('house', *a, **w)
piece = lambda *a, **w: put('piece', *a, **w)
def scatter(by, n, names, hp=1.5, gap=.9, **w): build.append({'do': 'scatter', 'by': by, 'names': names, 'n': n, 'hp': hp, 'gap': gap, **w})
COVER = ['Sandbags_Straight', 'Sandbags_Straight', 'Barrier_Concrete', 'Crate_Supply', 'Barrier_Concrete_Demaged']

# A, the radar station: masts, a command building, bunkers in a ring facing down the hill.
house('A', -40, -384, 'Military_Headquarters', 0, solid=[20, 10, 12]); house('A', -70, -372, 'Cell_Tower_Triangle', 0, solid=[4, 26, 4]); house('A', -8, -376, 'Cell_Tower_Triangle', .5, solid=[4, 26, 4]); house('A', -72, -340, 'Military_Tower', 0, solid=[5, 9, 5]); house('A', -4, -338, 'Military_Tower', 0, solid=[5, 9, 5])
house('A', -40, -322, 'Bunker_Medium001', PI)
for i in range(8): piece('A', -96 + (i % 4) * 4.2, -392 + (i // 4) * 4, 'Solar_Panel', PI, solid=[2.7, 1.5, 1.5], hp=.5)
scatter('A', 70, COVER + ['Crate_Army_A', 'Rock_Large'], ring=[8, 46])

# B, the town on the highway: low houses in lanes, a market, a water tower, trucks that never left.
house('B', -372, -176, 'Water_Tower_Medium', 0, solid=[6, 14, 6])
for i in range(8):
    a = i / 8 * 2 * PI + .2; piece('B', B[0] + math.cos(a) * 13, B[1] + math.sin(a) * 13, ('Marketplace_Stand_Simple', 'Stand_Egypt')[i % 2], -a + H, solid=[2.4, 1.1, 1.2], hp=.5)
build += [{'do': 'street', 'by': 'B', 'names': 'town', 'reach': 60, 'gap': 1.4, 'skip': .1, 'clear': 14}, {'do': 'blocks', 'by': 'B', 'names': 'town', 'n': 90, 'ring': [20, 56], 'gap': 1.6}]
scatter('B', 60, ['Crate_Box', 'Barrel_Old', 'Crate_Egypt', 'Sandbags_Straight', 'Sandbags_Straight', 'Barrier_Concrete'], hp=.8, gap=.6, ring=[8, 54])

# C, the airbase: hangars and the tower along the north edge of the runway, wrecks and fuel lorries on the concrete.
house('C', -118, 92, 'Airport_Hangar', 0, s=.62, solid=[31, 11, 25]); house('C', -72, 92, 'Airport_Hangar', 0, s=.62, solid=[31, 11, 25]); house('C', 84, 94, 'Airport_Hangar', 0, s=.52, solid=[26, 9, 21]); house('C', 122, 94, 'Airport_Hangar', 0, s=.52, solid=[26, 9, 21])
house('C', 42, 40, 'Airport_Control_Tower', 0, s=.82, solid=[6.2, 24, 6.2]); house('C', -46, 34, 'Military_Barracks', H, solid=[10.5, 4.6, 13.6]); house('C', 80, 30, 'Military_Barracks', H, solid=[10.5, 4.6, 13.6])
piece('C', -40, 108, 'Windsock', .4, solid=[.3, 5, .3], hp=1); piece('C', 150, 108, 'Windsock', .4, solid=[.3, 5, .3], hp=1)
piece('C', 40, 160, 'Helicopter_Broken_Apocalypse', .8, solid=[3, 2, 7], hp=9); piece('C', 22, 104, 'Car_Truck_Tanker', 1.3, solid=[2.5, 3, 10.2], hp=2.6); piece('C', -96, 158, 'Military_Truck_Apocalypse', 2.4, solid=[2.6, 2.6, 7.6], hp=6); piece('C', 100, 160, 'Car_Truck_Tanker', .4, solid=[2.5, 3, 10.2], hp=2.6)
scatter('C', 80, COVER + ['Crate_Army_A', 'Barrel_Old', 'Cargo_Shipping_white'], box=[-140, -56, 280, 88]); scatter('C', 34, COVER, box=[-150, 78, 300, 24])

# D, the fuel depot: tanks that blow up one after the other, three pumps that still nod.
for x, z in ((352, -150), (370, -148), (352, -168), (371, -167), (296, -156), (278, -154)): piece('D', x, z, 'Oil_Tank', 0, solid=[13.4, 7.4, 13.4], hp=2.4)
for x, z in ((300, -88), (312, -90), (300, -78)): piece('D', x, z, 'Oil_Tank_Small', 0, solid=[8.2, 6.2, 8.2], hp=1.9)
house('D', 366, -84, 'Industry_Refinery', H, s=1.1, solid=[23, 8, 15]); house('D', 268, -90, 'Silo', 0, s=1.3, solid=[5, 11, 5]); piece('D', 326, -96, 'Car_Truck_Tanker', 1.8, solid=[2.5, 3, 10.2], hp=2.6); piece('D', 316, -152, 'Car_Truck_Tanker', .3, solid=[2.5, 3, 10.2], hp=2.6)
flares = [[392, -136]]; house('D', 392, -136, 'Flare_Stack', 0, solid=[2.6, 26, 2.6])
scatter('D', 64, COVER + ['Barrel_Old', 'Pipe_Concrete_Stack', 'Cargo_Shipping_Blue', 'Cargo_Shipping_red'], ring=[8, 54])
pumps = [[430, -190, .2], [452, -168, -.3], [440, -214, 2.9]]

# E, the quarry: cut rock on three sides, a crane, heaps of stone.
for x, z, s, y in ((-392, 344, .8, .4), (-372, 392, .75, 2), (-318, 402, .7, 1.1), (-388, 288, .6, 3)): house('E', x, z, 'Mountain_Desert', y, s=s, y=-1.5, solid=[34 * s, 27 * s, 34 * s])
house('E', -296, 366, 'Crane_Mobile_Stationary', .6, solid=[5, 10, 5]); house('E', -352, 298, 'Silo', 0, s=1.2, solid=[5, 11, 5])
scatter('E', 90, COVER + ['Rock_Large', 'Rock_Large', 'Pipe_Concrete_Stack', 'Barrel_Old'], hp=3, ring=[8, 50])

# F, the boneyard: rows of dead helicopters, lorries and containers.
for i in range(4):
    for j in range(2): piece('F', 296 + i * 21, 296 + j * 62, 'Helicopter_Broken_Apocalypse' if (i + j) % 2 else 'Military_Truck_Apocalypse', H * .3 + R.uniform(-.2, .2), solid=[3, 2.2, 7], hp=9)
for i in range(16): piece('F', 290 + (i % 8) * 10.4, 316 + (i // 8) * 30, ('Cargo_Shipping_Blue', 'Cargo_Shipping_orange', 'Cargo_Shipping_white', 'Cargo_Shipping_red')[i % 4], (i % 3) * H, solid=[2.4, 2.5, 6], hp=4)
scatter('F', 60, COVER + ['Barrel_Old', 'Crate_Supply'], ring=[8, 52])

# The headquarters.
for s in (-1, 1):
    P = 'B' if s < 0 else 'D'; X = s * 640
    house(P, X + s * 34, 24, 'Military_Headquarters', 0, solid=[20, 10, 12]); house(P, X + s * 38, 96, 'Military_Barracks', 0, solid=[10.5, 4.6, 13.6]); piece(P, X + s * 64, 60, 'Scifi_Helipad', 0, hp=40); house(P, X - s * 40, 26, 'Military_Tower', 0, solid=[5, 9, 5]); house(P, X - s * 40, 98, 'Military_Tower', 0, solid=[5, 9, 5]); house(P, X + s * 78, 22, 'Cell_Tower_Triangle', 0, solid=[4, 26, 4])
    for i in range(7): piece(P, X + (i - 3) * 2.9, 112, ('Cargo_Shipping_Blue', 'Cargo_Shipping_orange', 'Cargo_Shipping_white', 'Cargo_Shipping_red')[i % 4], 0, solid=[2.4, 2.5, 6], hp=4)
# The canyons: massifs of red rock, [x, z, x, z, radius, height]. Every road that meets one cuts a canyon through it. The two halves of the map match.
mesas = []
for s in (-1, 1):
    mesas += [[s * a, b, s * c, d, r, h] for a, b, c, d, r, h in (
        (450, -215, 180, -250, 88, 32), (400, -20, 440, 10, 44, 26), (150, -10, 200, -20, 38, 24), (480, 170, 390, 205, 82, 32), (258, 190, 236, 250, 48, 28),
        (560, -430, 250, -470, 84, 42), (200, 400, 60, 392, 58, 30), (560, 420, 470, 500, 100, 42), (120, 236, 80, 246, 34, 24), (590, -190, 620, -260, 66, 34), (560, 250, 600, 300, 44, 30), (470, 300, 440, 390, 40, 28))]
mesas.append([-14, -185, 0, -240, 64, 30])
arches = 9      # natural bridges, where the walls of a canyon stand closest

M = {
    'id': 'dustline', 'name': 'Dustline', 'size': [1536, 1152], 'modern': True,
    'desert': {
        'inland': True, 'canyon': {'mesas': mesas, 'rim': [52, 46], 'arches': arches}, 'runway': RUN, 'pads': [[0, 100, 150, 14], [42, 46, 14, 14], [330, -120, 50, 44], [-640, 60, 44, 40], [640, 60, 44, 40], [-40, -362, 30, 24]], 'plaza': [[-330, -130, 16]],
        'oil': [[360, -158, 30], [288, -154, 20], [304, -84, 18], [440, -190, 22], [330, 330, 40]], 'oasis': [], 'pumps': pumps, 'wells': [[446, -240]], 'flares': flares,
        'flats': [[-210, 20, 210, 172], [270, -190, 400, -60]], 'dunes': [[-520, 330, 150, 130, 5], [520, 330, 150, 130, 5], [0, 420, 240, 70, 4], [-230, -260, 130, 80, 3], [230, -260, 130, 80, 3], [0, 230, 180, 40, 3]],
    },
    'hulks': [],
    'mood': {'label': 'Red noon', 'az': 200, 'el': 58, 'sun': ['#fff1d4', 6.2], 'sky': ['#8dbcf0', 1.9], 'ground': '#a8683f', 'env': ['#6ea6e4', '#f0b98c', 0.75], 'fog': ['#d9b698', 0.01, 2.6, 0.75], 'dust': 0.6, 'dustCol': '#f4dfb8', 'cloud': 0.18, 'wind': [1.8, 0.7], 'sat': 1.04, 'con': 1.08, 'vig': 0.3, 'lift': '#dbe6fa', 'gain': '#fff6e4', 'smoke': 0.9, 'rim': 0.4, 'sky2': ['#3a7ccc', '#e6dcc0', 0, 0.4], 'lamps': 0},
    'moods': {
        'shamal': {'label': 'Dust storm', 'az': 240, 'el': 48, 'sun': ['#f0c08a', 2.6], 'sky': ['#cda87a', 2.0], 'ground': '#97744c', 'env': ['#ab8a60', '#dcb888', 0.5], 'fog': ['#b8946a', 0.075, 4.2, 1.35], 'dust': 1, 'dustCol': '#f0c898', 'cloud': 0.35, 'wind': [4.2, 1.1], 'sat': 0.88, 'con': 1.0, 'vig': 0.46, 'lift': '#e4caa8', 'gain': '#fbe8cc', 'smoke': 0.85, 'rim': 0.7, 'sky2': ['#806040', '#d0a470', 0, 1.6], 'lamps': 0.6, 'sand': 1},
        'amber': {'label': 'Red evening', 'az': 286, 'el': 17, 'sun': ['#ff8848', 6.2], 'sky': ['#7f88c4', 1.5], 'ground': '#94614a', 'env': ['#5f70aa', '#ff9464', 0.7], 'fog': ['#d88460', 0.018, 2.0, 0.9], 'dust': 0.8, 'dustCol': '#ffa87a', 'cloud': 0.3, 'wind': [0.9, 0.3], 'sat': 1.1, 'con': 1.08, 'vig': 0.42, 'lift': '#cfd4f6', 'gain': '#ffe6d0', 'smoke': 0.85, 'rim': 0.7, 'sky2': ['#30386e', '#ff7c4a', 0.1, 0.8], 'lamps': 0.7},
        'inferno': {'label': 'Night raid', 'az': 40, 'el': 50, 'sun': ['#9ab4ff', 1.8], 'sky': ['#4d66a0', 1.4], 'ground': '#4a3a2c', 'env': ['#101c3a', '#4a3a30', 0.45], 'fog': ['#1e2238', 0.024, 1.8, 1.0], 'dust': 0.3, 'dustCol': '#c0b0a0', 'cloud': 0.15, 'wind': [0.8, 0.3], 'sat': 1.02, 'con': 1.04, 'vig': 0.48, 'lift': '#aebef4', 'gain': '#f4f0ea', 'smoke': 0.22, 'rim': 3.4, 'sky2': ['#050a1c', '#4a4050', 1, 0.45], 'lamps': 1, 'torch': True, 'far': 'guns'},
        'pearl': {'label': 'Cold dawn', 'az': 70, 'el': 22, 'sun': ['#ffd0a8', 4.6], 'sky': ['#a8bce4', 1.6], 'ground': '#9a8a76', 'env': ['#94acd8', '#ffd8bc', 0.7], 'fog': ['#ccc4bc', 0.05, 1.2, 1.0], 'dust': 0.3, 'dustCol': '#f4e8d8', 'cloud': 0.2, 'wind': [0.5, 0.2], 'sat': 0.98, 'con': 1.03, 'vig': 0.38, 'lift': '#d6dcfa', 'gain': '#fff2e4', 'smoke': 0.85, 'rim': 0.6, 'sky2': ['#5f84c8', '#ffc8a4', 0.05, 0.6], 'lamps': 0.3},
    },
    'rounds': ['field', 'amber', 'shamal', 'inferno', 'pearl'],
    'seeds': {'craters': 44, 'fields': 3, 'places': 19, 'country': 77}, 'hills': {'base': 4.6, 'waves': [[210, 4.2, 5, 2, 4], [84, 1.8, 0, 0, 5], [28, .4, 0, 0, 6]]},
    # All land: the shore lies far outside, so the map keeps its hills and its rim but has no sea.
    'coast': [[-2600, -2600], [2600, -2600], [2600, 2600], [-2600, 2600]], 'islands': [], 'ponds': [], 'shoals': [],
    'rise': [[-40, -390, 170, 120, 7], [-200, -245, 70, 50, 5], [200, -245, 70, 50, 5], [-465, 180, 60, 60, 5], [465, 180, 60, 60, 5]],
    'stage': {'x': 0, 'z': 60, 'a': 0}, 'places': places, 'powers': {'A': 'radar', 'B': 'men', 'C': 'air', 'D': 'fuel', 'E': 'guns', 'F': 'yard'}, 'bases': bases,
    'fleet': [['vickers_0', 'vickers_0', 'btr82', 'btr82', 'bastion_0', 'ranger_0', 'ranger_0'], ['vickers_1', 'vickers_1', 'bradley', 'bradley', 'bastion_1', 'ranger_1', 'ranger_1']],
    'squadron': [['su30', 'wraith', 'ka52', 'ac130_0'], ['viper', 'warthog', 'blackhawk', 'ac130_1']], 'harbours': [[], []],
    'roads': roads, 'cobbles': [], 'squares': [], 'river': [[-1700, 1400, 3], [-1720, 1420, 3]],
    'trenches': [[[-96, -312], [-70, -304], [-40, -310], [-10, -304], [16, -312]], [[-60, 186], [-30, 180], [0, 186], [34, 180], [64, 186]], [[-262, 296], [-256, 320], [-262, 346], [-256, 368]], [[262, 296], [256, 320], [262, 346], [256, 368]], [[-250, -170], [-244, -146], [-250, -124]], [[250, -170], [244, -146], [250, -124]]],
    'waste': [[0, 130, 130, 30, 26], [330, -120, 56, 46, 16], [330, 330, 56, 46, 26], [-330, 330, 50, 44, 16], [-40, -330, 60, 40, 22], [-150, -20, 60, 40, 14], [150, -20, 60, 40, 14]],
    'sets': {'town': ['House_Small_Egypt', 'House_Medium_Egypt', 'House_Big_Egypt', 'House_Small_Egypt', 'House_Medium_Egypt']},
    'build': build, 'fires': [[-344, -112], [15, 72], [340, -112], [-330, 320], [330, 320], [-40, -350], [-620, 80], [620, 80]], 'fields': 0, 'hedges': 0, 'orchards': [], 'ruins': [], 'wrecks': [], 'cars': [],
}
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'war', 'maps', 'dustline.json'); json.dump(M, open(out, 'w'), separators=(',', ':')); print('WROTE', os.path.getsize(out), 'bytes', len(build), 'steps')
