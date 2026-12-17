"""Writes src/war/maps/port-meridian.json: the city of the modern war. Run it again after changing the plan below.

python tools/make_city.py

The plan: a river runs north to south through the middle, crossed by three bridges. Avenues run east to west, streets
north to south, neither of them quite straight. The west was fought over first and lies in ruins, the middle is the front,
the east is still mostly standing. Suburbs at both ends, where the headquarters are.
"""
import json, math, os, random

R = random.Random(7)
W, H = 1280, 960
RIVER = [[40, -480, 12], [52, -330, 12], [86, -200, 13], [78, -60, 13], [66, 60, 13], [54, 180, 12], [84, 330, 12], [72, 480, 12]]

def river_x(z):
    for a, b in zip(RIVER, RIVER[1:]):
        if a[1] <= z <= b[1]: t = (z - a[1]) / (b[1] - a[1]); return a[0] + (b[0] - a[0]) * t
    return RIVER[-1][0]

def wobble(pts, amp=3.0):
    return [[round(x + (R.uniform(-amp, amp) if 0 < i < len(pts) - 1 else 0), 1), round(z + (R.uniform(-amp, amp) if 0 < i < len(pts) - 1 else 0), 1)] for i, (x, z) in enumerate(pts)]

roads = []
# The boulevard from one headquarters to the other, over the middle bridge.
roads.append({'w': 7, 'paved': True, 'p': [[-640, 26], [-560, 26], [-480, 14], [-360, 4], [-200, -2], [-60, 0], [20, 0], [130, 0], [260, -4], [400, -12], [480, -18], [560, -20], [640, -20]]})
# Avenues east to west. Two more cross the river on bridges; the rest stop at the quay.
for z, bridge, w in [(-340, False, 4.2), (-212, True, 5), (-104, False, 4.2), (118, False, 4.2), (232, True, 5), (346, False, 4.2)]:
    xs = list(range(-470, 471, 40))
    pts = [[x, z + 6 * math.sin(x / 140 + z)] for x in xs]
    if bridge: roads.append({'w': w, 'paved': True, 'p': wobble(pts)})
    else:
        rx = river_x(z); west = [p for p in pts if p[0] < rx - 22] + [[rx - 20, z]]; east = [[rx + 20, z]] + [p for p in pts if p[0] > rx + 22]
        roads.append({'w': w, 'paved': True, 'p': wobble(west)}); roads.append({'w': w, 'paved': True, 'p': wobble(east)})
# Streets north to south, some of them cut short.
for x, z0, z1 in [(-440, -380, 380), (-352, -380, 380), (-262, -380, 300), (-172, -340, 380), (-86, -380, 380), (0, -380, 380), (150, -380, 380), (238, -340, 380), (326, -380, 380), (420, -380, 300)]:
    pts = [[x + 5 * math.sin(z / 120 + x), z] for z in range(z0, z1 + 1, 40)]
    roads.append({'w': 3.6 if abs(x) > 300 else 4, 'paved': True, 'p': wobble(pts)})
# Quays along both banks.
for side in (-1, 1):
    pts = [[river_x(z) + side * 30, z] for z in range(-380, 381, 40)]
    roads.append({'w': 3.2, 'paved': True, 'p': wobble(pts, 1.5)})
# Out to the suburbs and the headquarters.
roads.append({'w': 3.4, 'paved': True, 'p': [[-560, 26], [-560, -180], [-500, -300], [-440, -340]]})
roads.append({'w': 3.4, 'paved': True, 'p': [[-560, 26], [-556, 200], [-500, 320], [-440, 346]]})
roads.append({'w': 3.4, 'paved': True, 'p': [[560, -20], [556, -200], [500, -320], [420, -380]]})
roads.append({'w': 3.4, 'paved': True, 'p': [[560, -20], [560, 180], [500, 300], [420, 346]]})

places = [
    {'id': 'A', 'name': 'The Docks', 'x': -330, 'z': -282, 'r': 54, 'up': 0, 'kind': 'town', 'bare': True},
    {'id': 'B', 'name': 'Old Quarter', 'x': -300, 'z': 178, 'r': 56, 'up': 0, 'kind': 'town', 'bare': True},
    {'id': 'C', 'name': 'Downtown', 'x': -44, 'z': -52, 'r': 58, 'up': 0, 'kind': 'town', 'bare': True},
    {'id': 'D', 'name': 'Meridian Bridge', 'x': 78, 'z': 0, 'r': 30, 'up': 0, 'kind': 'bridge', 'bare': True},
    {'id': 'E', 'name': 'Civic Hospital', 'x': 282, 'z': -160, 'r': 50, 'up': 0, 'kind': 'town', 'bare': True},
    {'id': 'F', 'name': 'Central Station', 'x': 284, 'z': 176, 'r': 56, 'up': 0, 'kind': 'town', 'bare': True},
]
bases = [
    {'x': -560, 'z': 26, 'r': 34, 'up': 0, 'name': 'Iron Pact headquarters'},
    {'x': 560, 'z': -20, 'r': 34, 'up': 0, 'name': 'Coalition headquarters'},
]
# Districts: what is built where, and how much of it is still standing (ruin 0: all of it, 1: nothing).
districts = [
    {'x': -340, 'z': -270, 'r': 150, 'zone': 'industry', 'ruin': 0.55},
    {'x': -290, 'z': 170, 'r': 170, 'zone': 'block', 'ruin': 0.8},
    {'x': -300, 'z': -60, 'r': 120, 'zone': 'block', 'ruin': 0.6},
    {'x': -40, 'z': -60, 'r': 120, 'zone': 'tower', 'ruin': 0.35},
    {'x': -40, 'z': 200, 'r': 130, 'zone': 'block', 'ruin': 0.5},
    {'x': 0, 'z': -300, 'r': 110, 'zone': 'block', 'ruin': 0.45},
    {'x': 200, 'z': -60, 'r': 70, 'zone': 'park', 'ruin': 0.2},
    {'x': 284, 'z': -180, 'r': 120, 'zone': 'civic', 'ruin': 0.2},
    {'x': 290, 'z': 180, 'r': 130, 'zone': 'station', 'ruin': 0.15},
    {'x': 220, 'z': 330, 'r': 110, 'zone': 'block', 'ruin': 0.15},
    {'x': 200, 'z': -330, 'r': 110, 'zone': 'tower', 'ruin': 0.1},
    {'x': -520, 'z': 0, 'r': 200, 'zone': 'suburb', 'ruin': 0.3},
    {'x': 520, 'z': 0, 'r': 200, 'zone': 'suburb', 'ruin': 0.05},
]
city = {
    'districts': districts,
    'park': [150, -96, 92, 78],                # a park: x, z of its corner, width, depth
    'plazas': [[-44, -52, 22], [284, 150, 20], [282, -150, 16]],
    'landmarks': [
        {'name': 'Building_Train_Station', 'at': [292, 196], 'yaw': 3.14159},
        {'name': 'Building_Hospital', 'at': [268, -186], 'yaw': 0},
        {'name': 'Building_Policestation', 'at': [312, -128], 'yaw': -1.5708},
        {'name': 'Building_Firestation', 'at': [250, -128], 'yaw': 1.5708},
        {'name': 'Crane_Tower', 'at': [-394, -300], 'yaw': 0.4},
        {'name': 'Crane_Tower', 'at': [-292, -248], 'yaw': 2.2},
    ],
    'front': [[-150, 0, 70, 420], [120, 0, 60, 420]],   # where the fighting is now: more craters, wrecks and barricades
}
waste = [[-150, 0, 60, 380, 90], [-300, 170, 120, 110, 70], [-330, -270, 90, 70, 40], [120, 30, 40, 330, 40], [-44, -52, 60, 60, 24]]
M = {
    'id': 'port-meridian', 'name': 'Port Meridian', 'city': city,
    'size': [W, H], 'seeds': {'craters': 11, 'fields': 3, 'places': 21, 'country': 2031},
    'hills': {'base': 2.2, 'waves': [[260, 1.4, 3, 1, 1], [90, 0.3, 0, 0, 2]]},
    'places': places, 'bases': bases, 'roads': roads, 'cobbles': [], 'squares': [[p[0], p[1], p[2]] for p in city['plazas']],
    'river': RIVER, 'trenches': [], 'waste': waste, 'sets': {}, 'build': [], 'fires': [], 'fields': 0, 'hedges': 0, 'orchards': [],
    'ruins': [], 'wrecks': [], 'cars': [],
}
out = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'src', 'war', 'maps', 'port-meridian.json')
json.dump(M, open(out, 'w'), separators=(',', ':'))
print('wrote', out, len(roads), 'roads')
