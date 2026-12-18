"""Writes src/war/maps/port-meridian.json: the city of the modern war. Run it again after changing the plan below.

python tools/make_city.py

The plan, after New York. A river runs north to south through the middle, crossed by three bridges.
West of it, the island: a grid of long blocks (avenues far apart, cross streets close together) around a big park,
Broadway cutting across it on a bend with a square where it crosses, an old quarter of crooked lanes round a market,
the financial district at the south end with the tallest towers and the crooked streets of the first town, the docks
and a rail yard. East of it, Eastbank: a grid of its own, turned, of row houses, with the hospital, the station,
a small downtown at the bridge, warehouses on the water and a second park. Suburbs at both ends, at the headquarters.
War didn't fall evenly: some blocks were bombed flat, the next street is untouched.
"""
import json, math, os, random

R = random.Random(11)
W, H = 1280, 960
HX, HZ = W / 2, H / 2
RIVER = [[40, -480, 13], [52, -330, 13], [86, -200, 14], [78, -60, 14], [66, 60, 14], [54, 180, 13], [84, 330, 13], [72, 480, 13]]
EDGE = 447

def river_x(z):
    for a, b in zip(RIVER, RIVER[1:]):
        if a[1] <= z <= b[1]: t = (z - a[1]) / (b[1] - a[1]); return a[0] + (b[0] - a[0]) * t
    return RIVER[-1][0] if z > 0 else RIVER[0][0]

def inside(r, x, z, m=0): return r[0] - m < x < r[2] + m and r[1] - m < z < r[3] + m
def length(pts): return sum(math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(pts, pts[1:]))

roads = []
def road(pts, w):
    if len(pts) > 1 and length(pts) > 30: roads.append({'w': w, 'paved': True, 'p': [[round(x, 1), round(z, 1)] for x, z in pts]})

def line(a, b, step=4):
    n = max(1, int(math.hypot(b[0] - a[0], b[1] - a[1]) / step)); return [[a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n] for i in range(n + 1)]

def bend(pts, step=4):
    out = []
    for a, b in zip(pts, pts[1:]): out += line(a, b, step)[(1 if out else 0):]
    return out

def clip(pts, ok, w, keep=5):
    """Keeps the runs of a densely sampled line that lie where `ok` says, and thins them out."""
    run = []
    def flush():
        if len(run) > 1: road([p for i, p in enumerate(run) if i % keep == 0 or i == len(run) - 1], w)
    for p in pts:
        if ok(*p): run.append(p)
        else: flush(); run = []
    flush()

# --- where things are ----------------------------------------------------------------------------------------------------
PARK = [-380, -440, -135, -236]            # the big park, x0 z0 x1 z1
EPARK = [398, 42, 492, 150]                 # Eastbank's park
OLD = [-600, -447, -392, -196]              # the old quarter
MARKET = (-478, -322)
FIDI = [-300, 258, -60, 447]                # the financial district and the first town
DOCKS = [-60, 290, 60, 447]
WYARD = [-600, 262, -302, 447]              # the west rail yard
EYARD = [360, 256, 505, 447]                # the east one, behind the station
HOSP = [244, -238, 352, -124]               # the hospital block
STAT = [268, 176, 372, 278]                 # the station block
SQUARE = (-215, 60)                         # Meridian Square, where Broadway crosses the avenue
STAGE = {'x': -206, 'z': 74, 'a': math.pi}  # the squad poses here while you choose, looking north up the avenue

def west(x, z): return -505 < x < river_x(z) - 30 and abs(z) < EDGE
def east(x, z): return river_x(z) + 30 < x < 505 and abs(z) < EDGE

# --- the island ----------------------------------------------------------------------------------------------------------
# Avenues north to south, far apart. Two stop at the park, the ones beside it run on to the north end.
for x, z0, z1, w in [(-470, -196, 255, 4.4), (-385, -447, 255, 4.6), (-300, -236, 255, 4.6), (-215, -236, 255, 5.2), (-130, -447, 255, 4.6), (-48, -447, 290, 4.4)]:
    road(bend([[x, z0], [x, z1]], 30), w)
# Cross streets, close together. North of the park they only run on its east side.
STREETS = [-194, -152, -110, -68, -26, 58, 100, 142, 184, 226]
for z in STREETS: clip(line([-470, z], [140, z]), lambda x, z: west(x, z) and x > -472, 3.2)
for z in [-278, -320, -362, -404]: clip(line([-130, z], [140, z]), lambda x, z: west(x, z), 3.2)
# Broadway: diagonal in the north, bending south, with Meridian Square where it crosses the avenue and a street.
broadway = bend([[-470, -236], [-440, -205], [-380, -132], [-300, -40], [-215, 60], [-186, 160], [-166, 262], [-152, 350], [-140, 447]])
clip(broadway, lambda x, z: abs(z) < EDGE, 4.6)
# The financial district: the avenues carry on south but wander, and old lanes cross them at odd angles.
for x in [-300, -215, -130]:
    pts, d = [[x, 255]], 0
    for z in range(285, 448, 30): d += R.uniform(-9, 9); pts.append([x + d, min(z, EDGE)])
    road(pts, 3.6)
for z0 in [300, 352, 404]:
    t = math.tan(R.uniform(-0.18, 0.18)); pts = [[x, z0 + (x + 180) * t + R.uniform(-3, 3)] for x in range(-300, -59, 30)]; road(pts, 3.2)
road([[-60, 290], [-48, 290], [-20, 300]], 3.6)
# The old quarter: lanes from the market square out, and a crooked ring round it.
for k in range(6):
    a, r, pts, x, z = k * math.pi / 3 + 0.26 + R.uniform(-0.2, 0.2), 16, [], MARKET[0], MARKET[1]
    while r < 190:
        a += R.uniform(-0.12, 0.12); px, pz = MARKET[0] + math.cos(a) * r, MARKET[1] + math.sin(a) * r
        if not inside(OLD, px, pz, 8): break
        pts.append([px, pz]); r += 18
    road(pts, 2.8)
ring = [[MARKET[0] + math.cos(a) * (62 + R.uniform(-7, 7)), MARKET[1] + math.sin(a) * (58 + R.uniform(-7, 7))] for a in [i * math.pi / 7 for i in range(15)]]
clip(bend(ring), lambda x, z: inside(OLD, x, z), 2.8)
# Along the water, both banks.
for side in (-1, 1): road([[river_x(z) + side * 30, z] for z in range(-EDGE, EDGE + 1, 30)], 3.4)
# To the rail yard.
road([[-612, 262], [-300, 262]], 3.6)

# --- Eastbank: a grid of its own, turned ------------------------------------------------------------------------------------
TH, CX, CZ = -0.3, 300, 20
e1, e2 = (math.cos(TH), math.sin(TH)), (-math.sin(TH), math.cos(TH))
free_e = lambda x, z: east(x, z) and not any(inside(r, x, z, 2) for r in (EPARK, EYARD, HOSP, STAT))
for k in range(-5, 6):                     # avenues, roughly north to south
    o = (CX + e1[0] * k * 76, CZ + e1[1] * k * 76); clip(line([o[0] - e2[0] * 700, o[1] - e2[1] * 700], [o[0] + e2[0] * 700, o[1] + e2[1] * 700]), free_e, 4.2)
for k in range(-12, 13):                   # streets across
    o = (CX + e2[0] * k * 48, CZ + e2[1] * k * 48); clip(line([o[0] - e1[0] * 700, o[1] - e1[1] * 700], [o[0] + e1[0] * 700, o[1] + e1[1] * 700]), free_e, 3.3)
# Round the hospital and the station, so their squares have streets on all sides.
for r in (HOSP, STAT):
    x0, z0, x1, z1 = r[0] - 6, r[1] - 6, r[2] + 6, r[3] + 6; road(bend([[x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0]], 20), 3.4)

# --- across: the boulevard from one headquarters to the other, and two more bridges ---------------------------------------------
road([[-640, 26], [-560, 26], [-505, 20], [-470, 16], [-215, 16], [-48, 16], [10, 4], [40, 0], [130, 0], [260, -4], [400, -12], [505, -16], [560, -20], [640, -20]], 7)
road(bend([[-130, -230], [20, -230], [140, -232], [300, -240], [505, -250]], 20), 5)
road(bend([[-48, 240], [20, 240], [150, 244], [300, 250], [505, 256]], 20), 5)

# --- suburbs at the headquarters ---------------------------------------------------------------------------------------------
for s in (-1, 1):
    road([[s * 545, -440], [s * 548, -200], [s * 542, 0], [s * 546, 200], [s * 545, 440]], 3.4)
    road([[s * 612, -440], [s * 610, -220], [s * 614, 0], [s * 610, 220], [s * 612, 440]], 3.2)
    for z in [-372, -300, -228, -140, -70, 90, 160, 228, 330, 400]: road([[s * 612, z], [s * 545, z + R.uniform(-4, 4)], [s * 505, z + R.uniform(-6, 6)]], 3)

# --- the places to take -------------------------------------------------------------------------------------------------------
places = [
    {'id': 'A', 'name': 'The Docks', 'x': -8, 'z': 372, 'r': 50, 'up': 0, 'kind': 'town', 'bare': True},
    {'id': 'B', 'name': 'Old Quarter', 'x': MARKET[0], 'z': MARKET[1], 'r': 54, 'up': 0, 'kind': 'town', 'bare': True},
    {'id': 'C', 'name': 'Meridian Square', 'x': SQUARE[0], 'z': SQUARE[1], 'r': 50, 'up': 0, 'kind': 'town', 'bare': True},
    {'id': 'D', 'name': 'Meridian Bridge', 'x': 78, 'z': 0, 'r': 30, 'up': 0, 'kind': 'bridge', 'bare': True},
    {'id': 'E', 'name': 'Civic Hospital', 'x': 298, 'z': -156, 'r': 48, 'up': 0, 'kind': 'town', 'bare': True},
    {'id': 'F', 'name': 'Central Station', 'x': 320, 'z': 196, 'r': 50, 'up': 0, 'kind': 'town', 'bare': True},
]
bases = [
    {'x': -560, 'z': 26, 'r': 34, 'up': 0, 'name': 'Iron Pact headquarters'},
    {'x': 560, 'z': -20, 'r': 34, 'up': 0, 'name': 'Coalition headquarters'},
]
# What is built where. The first box a point falls in wins; anything else is row houses.
zones = [
    ['suburb', -640, -480, -505, 480], ['suburb', 505, -480, 640, 480],
    ['old', *OLD], ['docks', *DOCKS], ['rail', *WYARD], ['rail', *EYARD], ['park', *PARK], ['park', *EPARK],
    ['tower', -300, 258, -60, 447],          # the financial district: the tallest towers
    ['tower', -385, -236, -130, -90],        # the towers along the park
    ['tower', 104, -96, 236, 96],            # Eastbank's downtown at the bridge
    ['midtown', -300, -90, -40, 258], ['midtown', -130, -447, 40, -236],
    ['civic', 230, -270, 380, -110], ['station', 250, 160, 400, 300],
    ['industry', 100, -447, 290, -262], ['industry', -60, -447, 60, -236],
]
# Where the bombs fell: a centre, a reach and how hard. Between them the city is standing.
hits = [[-160, 345, 95, 0.95], [-478, -322, 100, 0.7], [0, 10, 80, 0.75], [165, 0, 70, 0.6], [-215, 60, 55, 0.4], [-430, 360, 90, 0.5],
        [330, -170, 45, 0.45], [-8, 372, 55, 0.5]]
for _ in range(14):
    x, z = R.uniform(-470, 480), R.uniform(-420, 420)
    if not inside(PARK, x, z) and abs(x - 78) > 40: hits.append([round(x), round(z), round(R.uniform(20, 38)), round(R.uniform(0.7, 1), 2)])
plazas = [[SQUARE[0], SQUARE[1], 24], [MARKET[0], MARKET[1], 15], [298, -156, 17], [320, 196, 20], [-160, 345, 16]]
city = {
    'zones': zones, 'hits': hits, 'calm': 0.1,
    'parks': [PARK, EPARK],
    'plazas': plazas,
    'docks': [DOCKS], 'yards': [WYARD, EYARD],
    'landmarks': [
        {'name': 'Building_Train_Station', 'at': [320, 244], 'yaw': math.pi},
        {'name': 'Building_Hospital', 'at': [292, -200], 'yaw': 0},
        {'name': 'Building_Policestation', 'at': [334, -136], 'yaw': -math.pi / 2},
        {'name': 'Building_Firestation', 'at': [262, -136], 'yaw': math.pi / 2},
        {'name': 'Church_Western', 'at': [MARKET[0] + 24, MARKET[1] - 22], 'yaw': math.pi * 0.8},
        {'name': 'Fountain', 'at': [(PARK[0] + PARK[2]) / 2, (PARK[1] + PARK[3]) / 2], 'yaw': 0},
        {'name': 'Fountain', 'at': [-160, 345], 'yaw': 0.3},
    ],
    'cranes': [[46, 318, -math.pi / 2], [44, 366, -math.pi / 2], [42, 414, -math.pi / 2], [112, -330, math.pi / 2], [116, -390, math.pi / 2]],
    'chimneys': [[-560, 300], [-520, 420], [180, -420], [236, -300], [440, 300]],
    'front': [[-5, 0, 50, 200], [165, 0, 50, 150], [-215, 60, 46, 40], [-160, 345, 70, 60], [-478, -322, 60, 60]],
    'stage': STAGE,
}
waste = [[x, z, r * 0.8, r * 0.8, 40] for x, z, r, p in hits if p > 0.6]
M = {
    'id': 'port-meridian', 'name': 'Port Meridian', 'city': city, 'stage': STAGE,
    'size': [W, H], 'seeds': {'craters': 11, 'fields': 3, 'places': 21, 'country': 2031},
    'hills': {'base': 2.2, 'waves': [[260, 1.4, 3, 1, 1], [90, 0.3, 0, 0, 2]]},
    'places': places, 'bases': bases, 'roads': roads, 'cobbles': [], 'squares': [[p[0], p[1], p[2]] for p in plazas] + [[STAGE['x'], STAGE['z'], 12]],
    'river': RIVER, 'trenches': [], 'waste': waste, 'sets': {}, 'build': [], 'fires': [], 'fields': 0, 'hedges': 0, 'orchards': [],
    'ruins': [], 'wrecks': [], 'cars': [],
}
out = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'src', 'war', 'maps', 'port-meridian.json')
json.dump(M, open(out, 'w'), separators=(',', ':'))
print('wrote', out, len(roads), 'roads', sum(len(r['p']) for r in roads), 'points')
