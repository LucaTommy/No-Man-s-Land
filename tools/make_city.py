"""Writes src/war/maps/port-meridian.json: the city of the modern war. Run it again after changing the plan below.

python tools/make_city.py

The plan: a huge modern port city on a coast. The sea comes in from the south and wraps the south-east, a river comes down
from the hills in the north and runs out through a marsh into the sea. Round it:
- the north-west: green hills, and under them a lagoon with the marina;
- the north: downtown, skyscrapers on a wide grid, the avenue, and Meridian Plaza with its screens;
- the middle: the big park, lawns, groves, two ponds, winding paths;
- the west: midtown, offices and malls between lower towers;
- the south-west: the container port on its quays; the south: a beach, the marsh, boats;
- across the river: the north-east power plant, Garden Heights with its tall flats round courtyards,
  and the waterfront: a peninsula of glass towers out into the sea;
- islands off the coast. The headquarters sit west and east, each behind its walls.
War didn't fall evenly: some blocks were bombed flat, the next street is untouched.
"""
import json, math, os, random

R = random.Random(23)
W, H = 1280, 960
HX, HZ = W / 2, H / 2

def inside(r, x, z, m=0): return r[0] - m < x < r[2] + m and r[1] - m < z < r[3] + m
def length(pts): return sum(math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(pts, pts[1:]))

def blob(cx, cz, rx, rz, n=28, rough=0.16, seed=1):
    """A rough round shape: a lake, an island."""
    q = random.Random(seed); ph = [q.uniform(0, 6.28) for _ in range(3)]
    return [[round(cx + math.cos(a) * rx * f, 1), round(cz + math.sin(a) * rz * f, 1)] for a, f in
            ((i * 2 * math.pi / n, 1 + rough * (0.6 * math.sin(3 * i * 2 * math.pi / n + ph[0]) + 0.4 * math.sin(5 * i * 2 * math.pi / n + ph[1])) + q.uniform(-rough, rough) * 0.4) for i in range(n))]

def wiggle(pts, step=14, amp=5, seed=3, keep=()):
    """A coast drawn by hand: points every `step` metres, nudged a little. Runs between two points listed in `keep` stay straight (quays)."""
    q = random.Random(seed); out = []
    for i, (a, b) in enumerate(zip(pts, pts[1:])):
        n = max(1, int(math.hypot(b[0] - a[0], b[1] - a[1]) / step)); straight = i in keep
        for k in range(n):
            t = k / n; x, z = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t
            if not straight and k: x += q.uniform(-amp, amp); z += q.uniform(-amp, amp)
            out.append([round(x, 1), round(z, 1)])
    out.append(pts[-1]); return out

def poly_in(P, x, z):
    c = False
    for (ax, az), (bx, bz) in zip(P, P[1:] + P[:1]):
        if (az > z) != (bz > z) and x < ax + (bx - ax) * (z - az) / (bz - az): c = not c
    return c

def poly_d(P, x, z):
    m = 1e9
    for (ax, az), (bx, bz) in zip(P, P[1:] + P[:1]):
        dx, dz = bx - ax, bz - az; l = dx * dx + dz * dz; t = 0 if l == 0 else max(0, min(1, ((x - ax) * dx + (z - az) * dz) / l))
        m = min(m, math.hypot(x - ax - dx * t, z - az - dz * t))
    return m

# --- the shape of the land ------------------------------------------------------------------------------------------------
# Land is inside. It runs past the map's edges where the land goes on (north, the north-west and the east), so only the sea is a shore.
COAST_PTS = [[-720, -560], [720, -560], [720, 96], [640, 128], [596, 160], [548, 158], [502, 182], [452, 176], [418, 204], [396, 250],
             [392, 318], [380, 384], [340, 428], [276, 446], [206, 440], [150, 414], [116, 370], [100, 318], [92, 274], [78, 256],
             [48, 258], [26, 282], [-12, 306], [-70, 322], [-140, 326], [-196, 312],
             [-214, 312], [-214, 404], [-428, 404], [-428, 330],                    # the container quays: straight
             [-470, 316], [-512, 284], [-556, 262], [-604, 270], [-650, 252], [-720, 244]]
COAST = wiggle(COAST_PTS, 14, 4.5, 3, keep=(25, 26, 27))
ISLANDS = [blob(486, 334, 52, 36, 26, 0.2, 5), blob(586, 420, 26, 20, 18, 0.25, 6), blob(-70, 432, 34, 22, 20, 0.22, 7), blob(-560, 396, 40, 30, 22, 0.2, 8), blob(268, 474, 22, 14, 16, 0.2, 9)]
LAGOON = blob(-452, -318, 118, 70, 30, 0.14, 11)                  # the mud water under the cliffs
PONDS = [LAGOON, blob(-158, 98, 34, 24, 22, 0.18, 12), blob(-44, -34, 24, 18, 20, 0.18, 13)]
MARSH = [[20, 292, 46], [-30, 300, 30], [118, 250, 22]]           # flats at the river mouth, half water
RISE = [[-570, -440, 170, 110, 17], [-380, -490, 150, 70, 14], [-640, -230, 70, 120, 12], [-300, -470, 80, 40, 7],    # the jungle hills and the cliff behind the village
        [610, -440, 110, 70, 10], [660, -120, 60, 120, 7]]

def land(x, z):
    """Signed: above 0 on land, metres from the shore."""
    on = poly_in(COAST, x, z) or any(poly_in(I, x, z) for I in ISLANDS)
    d = min([poly_d(COAST, x, z)] + [poly_d(I, x, z) for I in ISLANDS])
    if on and any(poly_in(P, x, z) for P in PONDS): on = False; d = min(poly_d(P, x, z) for P in PONDS)
    return d if on else -d

# The river: down from the hills, out through the marsh. [x, z, half width]
RIVER = [[212, -520, 11], [196, -420, 12], [168, -330, 12], [136, -240, 13], [108, -150, 13], [86, -60, 14], [72, 40, 14], [66, 140, 15], [62, 214, 17], [62, 262, 20]]

def river_d(x, z):
    m = 1e9
    for a, b in zip(RIVER, RIVER[1:]):
        dx, dz = b[0] - a[0], b[1] - a[1]; l = dx * dx + dz * dz; t = max(0, min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l))
        m = min(m, math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) - (a[2] + (b[2] - a[2]) * t))
    return m

# --- streets ---------------------------------------------------------------------------------------------------------------
roads = []
def road(pts, w, paved=True):
    if len(pts) > 1 and length(pts) > 24: roads.append({'w': w, 'paved': paved, 'p': [[round(x, 1), round(z, 1)] for x, z in pts]})

def line(a, b, step=4):
    n = max(1, int(math.hypot(b[0] - a[0], b[1] - a[1]) / step)); return [[a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n] for i in range(n + 1)]

def bend(pts, step=4):
    out = []
    for a, b in zip(pts, pts[1:]): out += line(a, b, step)[(1 if out else 0):]
    return out

def smoothen(pts, k=2):
    """Rounds the corners of a hand-drawn line."""
    for _ in range(k):
        out = [pts[0]]
        for a, b in zip(pts, pts[1:]): out += [[a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]]
        out.append(pts[-1]); pts = out
    return pts

def clip(pts, ok, w, keep=5, paved=True):
    """Keeps the runs of a densely sampled line that lie where `ok` says, and thins them out."""
    run = []
    def flush():
        if len(run) > 1: road([p for i, p in enumerate(run) if i % keep == 0 or i == len(run) - 1], w, paved)
    for p in pts:
        if ok(*p): run.append(p)
        else: flush(); run = []
    flush()

dry = lambda x, z, m=8: land(x, z) > m and abs(x) < HX - 10 and abs(z) < HZ - 10
BASE_W, BASE_E = (-548, 24), (552, 16)
# Districts, as boxes. x0 z0 x1 z1
JUNGLE = [-640, -480, -300, -176]
DOWNTOWN = [-292, -470, 150, -150]
PARK = [-238, -112, 22, 210]
PORT = [-428, 226, -214, 404]
BEACH = [-200, 236, 40, 330]
OLDTOWN = [-470, -150, -246, 214]
POWER = [190, -480, 640, -318]
FLATS = [138, -312, 504, 120]
WATERFRONT = [96, 146, 400, 450]
HQW, HQE = [-640, -80, -470, 150], [470, -110, 640, 128]

# Two boulevards from one headquarters to the other, one north of the park, one south, each over its own bridge.
NB = smoothen([[-640, 30], BASE_W, [-488, -36], [-404, -112], [-300, -150], [-160, -134], [-20, -130], [100, -138], [210, -118], [330, -64], [452, -6], BASE_E, [640, 20]])
SB = smoothen([BASE_W, [-470, 96], [-380, 166], [-262, 220], [-120, 230], [0, 232], [62, 234], [128, 214], [220, 170], [330, 110], [450, 52], BASE_E])
road(NB, 9.5); road(SB, 9.5)
# The waterfront: round the peninsula, and a street down its spine.
road(smoothen([[128, 214], [134, 300], [168, 380], [240, 420], [318, 404], [356, 330], [362, 240], [330, 110]]), 7.5)
road(smoothen([[150, 206], [230, 260], [270, 340], [246, 410]]), 6.5)
road(smoothen([[358, 230], [280, 250], [200, 300], [150, 330]]), 6.5)
# Downtown: a wide grid, turned a little, and the avenue straight through the middle to the plaza.
TH = 0.14; e1, e2 = (math.cos(TH), math.sin(TH)), (-math.sin(TH), math.cos(TH))
down = lambda x, z: inside(DOWNTOWN, x, z) and dry(x, z, 10) and river_d(x, z) > 24 and not inside(JUNGLE, x, z, 6)
for k in range(-5, 6):
    if k == 0: continue                                          # here runs the avenue
    o = (-18 + e1[0] * k * 94, -290 + e1[1] * k * 94); clip(bend([[o[0] - e2[0] * 400, o[1] - e2[1] * 400], [o[0] + e2[0] * 400, o[1] + e2[1] * 400]]), down, 8)
for k in (-2, -1, 1, 2):
    o = (-18 + e2[0] * k * 84, -290 + e2[1] * k * 84); clip(bend([[o[0] - e1[0] * 400, o[1] - e1[1] * 400], [o[0] + e1[0] * 400, o[1] + e1[1] * 400]]), down, 8)
AVENUE = bend([[-18 - e2[0] * t, -290 - e2[1] * t] for t in (-158, -60, 0, 70, 182)])
road(AVENUE, 11)
PLAZA = (-18, -290)                                               # Ground Zero: the plaza where the tower came down
STAGE = {'x': -29, 'z': -214, 'a': math.pi}                       # the squad poses on the avenue while you choose
# The bridges north: downtown to the power plant.
road(smoothen([[60, -330], [130, -344], [220, -352], [330, -340], [470, -330], [560, -290], BASE_E]), 7)
road(smoothen([[-20, -420], [90, -440], [180, -450], [300, -456], [420, -450]]), 6)
# The power plant: a yard of roads.
for x in (290, 420, 540): road(bend([[x, -470], [x + 10, -330]]), 4)
# The flats: big blocks round green courtyards, a grid turned a little.
TF = -0.12; f1, f2 = (math.cos(TF), math.sin(TF)), (-math.sin(TF), math.cos(TF))
flats = lambda x, z: inside(FLATS, x, z) and dry(x, z, 10) and river_d(x, z) > 20 and math.hypot(x - BASE_E[0], z - BASE_E[1]) > 70
for k in range(-3, 5):
    o = (320 + f1[0] * k * 98, -100 + f1[1] * k * 98); clip(bend([[o[0] - f2[0] * 400, o[1] - f2[1] * 400], [o[0] + f2[0] * 400, o[1] + f2[1] * 400]]), flats, 7.5)
for k in range(-4, 4):
    o = (320 + f2[0] * k * 84, -100 + f2[1] * k * 84); clip(bend([[o[0] - f1[0] * 400, o[1] - f1[1] * 400], [o[0] + f1[0] * 400, o[1] + f1[1] * 400]]), flats, 7.5)
# Midtown, between the west headquarters and the park: a straight grid.
mid = lambda x, z: inside(OLDTOWN, x, z) and dry(x, z, 12) and not inside(HQW, x, z, 6)
for z0 in (-92, -18, 56, 130): clip(bend([[-472, z0], [-236, z0]]), mid, 7.5)
for x0 in (-432, -340, -250): clip(bend([[x0, -150], [x0, 212]]), mid, 7.5)
# The port: along the quays and down the middle.
road(bend([[-436, 236], [-206, 236]]), 5); road(bend([[-320, 236], [-320, 392]]), 4.6); road(bend([[-262, 220], [-262, 236]]), 4); road(bend([[-380, 166], [-400, 236]]), 4.4)
# The jungle: dirt tracks to the village.
road(smoothen([[-488, -36], [-500, -120], [-470, -200], [-420, -246]]), 3, False)
road(smoothen([[-300, -150], [-318, -214], [-350, -250], [-380, -262]]), 3, False)
# The park: paths that wind round the ponds, and the promenade along the beach.
def winding(a, b, seed):
    q = random.Random(seed); pts = [a]; n = int(math.hypot(b[0] - a[0], b[1] - a[1]) / 18)
    for i in range(1, n): t = i / n; pts.append([a[0] + (b[0] - a[0]) * t + q.uniform(-14, 14), a[1] + (b[1] - a[1]) * t + q.uniform(-14, 14)])
    return smoothen(pts + [b], 3)
wet = lambda x, z: land(x, z) > 3
ring = [[-96 + math.cos(a) * 82 * (1 + 0.12 * math.sin(3 * a)), 46 + math.sin(a) * 112 * (1 + 0.1 * math.cos(2 * a))] for a in [i * math.pi / 10 for i in range(21)]]
clip(smoothen(ring, 2), wet, 1.8, 1, False)                                      # a loop round the lawns
for i, (a, b) in enumerate([[(-236, -60), (-170, -10)], [(-60, -112), (-80, -66)], [(20, 100), (-16, 60)], [(-150, 210), (-140, 150)], [(-236, 150), (-176, 120)], [(-20, 210), (-34, 140)], [(-170, -10), (-40, 120)]]):
    clip(winding(a, b, 40 + i), wet, 1.8, 1, False)
road(bend([[22, 62], [90, 52], [150, 40]]), 4)                                  # the park bridge
road(smoothen([[-196, 292], [-120, 300], [-50, 296], [0, 276]]), 3)

# --- the places to take -------------------------------------------------------------------------------------------------------
places = [
    {'id': 'A', 'name': 'Lagoon Marina', 'x': -418, 'z': -282, 'r': 50, 'up': 0, 'kind': 'town', 'bare': True},
    {'id': 'B', 'name': 'Container Port', 'x': -318, 'z': 318, 'r': 52, 'up': 0, 'kind': 'town', 'bare': True},
    {'id': 'C', 'name': 'Central Park', 'x': -86, 'z': 48, 'r': 54, 'up': 0, 'kind': 'town', 'bare': True},
    {'id': 'D', 'name': 'Meridian Plaza', 'x': PLAZA[0], 'z': PLAZA[1], 'r': 50, 'up': 0, 'kind': 'town', 'bare': True},
    {'id': 'E', 'name': 'Glass Harbour', 'x': 250, 'z': 318, 'r': 52, 'up': 0, 'kind': 'town', 'bare': True},
    {'id': 'F', 'name': 'Garden Heights', 'x': 322, 'z': -112, 'r': 52, 'up': 0, 'kind': 'town', 'bare': True},
]
bases = [
    {'x': BASE_W[0], 'z': BASE_W[1], 'r': 34, 'up': 0, 'name': 'Iron Pact headquarters'},
    {'x': BASE_E[0], 'z': BASE_E[1], 'r': 34, 'up': 0, 'name': 'Coalition headquarters'},
]
# What is built where. The first box a point falls in wins; anything else is midtown.
zones = [
    ['base', *HQW], ['base', *HQE], ['jungle', *JUNGLE], ['port', *PORT], ['beach', *BEACH], ['park', *PARK], ['power', *POWER],
    ['tower', *WATERFRONT], ['flats', *FLATS],
    ['square', PLAZA[0] - 62, PLAZA[1] - 58, PLAZA[0] + 62, PLAZA[1] + 58],      # round the plaza: malls and screens
    ['tower', *DOWNTOWN], ['midtown', *OLDTOWN],
]
# Where the bombs fell: a centre, a reach and how hard. Between them the city is standing.
hits = [[PLAZA[0] + 40, PLAZA[1] + 30, 60, 0.6], [-180, -400, 60, 0.55], [-330, 300, 50, 0.4], [-400, 40, 40, 0.4], [300, -170, 36, 0.35], [120, -340, 44, 0.45]]
for _ in range(5):
    x, z = R.uniform(-460, 480), R.uniform(-440, 260)
    if not inside(PARK, x, z) and not inside(WATERFRONT, x, z) and land(x, z) > 20: hits.append([round(x), round(z), round(R.uniform(18, 34)), round(R.uniform(0.6, 0.95), 2)])
plazas = [[PLAZA[0], PLAZA[1], 26], [322, -112, 16], [250, 318, 18], [-86, 48, 14]]
city = {
    'peaks': [[-40, -300, 230], [250, 310, 190], [320, -110, 170]],        # where the skyline is highest: x, z, how far it falls off
    'zones': zones, 'hits': hits, 'calm': 0.03, 'paved': [DOWNTOWN, OLDTOWN, WATERFRONT, PORT, POWER, HQW, HQE],
    'parks': [PARK], 'green': [JUNGLE, BEACH, [-640, -480, 640, -440], [-640, -480, -600, 480]], 'courts': [FLATS],
    'plazas': plazas, 'docks': [[-420, 250, -224, 396]], 'yards': [],
    'landmarks': [
        {'name': 'Building_Port_Sea', 'at': [-240, 384], 'yaw': math.pi},
        {'name': 'Building_Stadium', 'at': [440, -230], 'yaw': -0.18},
        {'name': 'Building_Hospital', 'at': [196, -200], 'yaw': math.pi / 2 - 0.18},
        {'name': 'Building_Museum', 'at': [-120, 18], 'yaw': 0.3},
        {'name': 'Fountain', 'at': [-86, 70], 'yaw': 0},
        {'name': 'Building_Firestation', 'at': [-386, 92], 'yaw': 0},
    ],
    'cranes': [[-232, 270, math.pi / 2], [-232, 330, math.pi / 2], [-418, 360, -math.pi / 2]],
    'mobile': [[-300, 352, 0.4], [-380, 262, 2]],
    'cooling': [[300, -420, 1], [372, -410, 0.92], [520, -420, 1]],
    'chimneys': [[460, -360], [600, -380], [250, -360]],
    'lagoon': LAGOON, 'village': [places[0]['x'], places[0]['z']],
    'pylons': smoothen([[600, -470], [460, -470], [230, -440], [100, -400], [-60, -440], [-200, -460], [-320, -420], [-440, -400], [-560, -330], [-610, -200]], 1),
    'checkpoints': [[-33, -178, -0.14], [-6, -372, -0.14], [100, -138, 1.45], [-300, -150, 1.2]],
    'islands': ISLANDS, 'marsh': MARSH,
    'front': [[PLAZA[0], PLAZA[1], 40, 120], [-86, 48, 70, 60], [250, 318, 60, 60], [322, -112, 60, 50], [62, 234, 40, 20]],
    'stage': STAGE,
}
# The light, one per round: noon on glass, a golden evening, a wet night full of neon, a pale hazy morning, the blue hour.
MOOD = {'label': 'High noon', 'az': 214, 'el': 58, 'sun': ['#fff4e2', 3.7], 'sky': ['#8fb6ea', 1.45], 'ground': '#7d858c', 'env': ['#7fb0e8', '#e6f0fa', 0.95], 'fog': ['#b4d0ea', 0.0055, 2.6, 0.7], 'lamps': 0, 'wet': 0, 'rain': 0,
        'dust': 0.15, 'dustCol': '#eef4ff', 'cloud': 0.2, 'wind': [1.3, 0.5], 'sat': 1.08, 'con': 1.1, 'vig': 0.26, 'lift': '#d3e4fa', 'gain': '#fff6e8', 'smoke': 0.85, 'rim': 0.55, 'sky2': ['#2f78cf', '#f2f6fa', 0, 0.9]}
MOODS = {
    'gold': {'label': 'Golden hour', 'az': 292, 'el': 24, 'sun': ['#ffb066', 7.2], 'sky': ['#b0a6cc', 1.9], 'ground': '#8a6a58', 'env': ['#6f84c8', '#ffb374', 0.95], 'fog': ['#f0a878', 0.013, 2.4, 0.8], 'lamps': 0.45, 'dust': 0.5, 'dustCol': '#ffc890', 'cloud': 0.15,
             'sat': 1.12, 'con': 1.08, 'vig': 0.36, 'lift': '#cfd2fa', 'gain': '#ffeacd', 'smoke': 0.9, 'rim': 0.8, 'sky2': ['#4460b4', '#ff9a4c', 0, 0.8]},
    'neon': {'label': 'Neon rain', 'az': 40, 'el': 52, 'sun': ['#bccaff', 2.3], 'sky': ['#8f93c4', 2.5], 'ground': '#5c5068', 'env': ['#1a2350', '#5a3a78', 0.7], 'fog': ['#2c2a52', 0.02, 2.2, 1.0], 'lamps': 1, 'wet': 0.95, 'rain': 0.75, 'dust': 0, 'cloud': 0.5, 'wind': [1.6, 0.7],
             'sat': 1.06, 'con': 1.02, 'vig': 0.36, 'lift': '#ccccf2', 'gain': '#fff0f4', 'smoke': 0.35, 'rim': 2.6, 'sky2': ['#0a0e2a', '#5a3480', 0.1, 1.6], 'torch': True, 'far': 'guns'},
    'haze': {'label': 'Pale morning', 'az': 80, 'el': 34, 'sun': ['#ffe9d6', 4.0], 'sky': ['#b9c6e0', 1.7], 'ground': '#8d8c90', 'env': ['#a9bcdc', '#f6e6dc', 0.85], 'fog': ['#d6d8de', 0.045, 1.5, 1.0], 'lamps': 0.15, 'dust': 0.2, 'cloud': 0.3,
             'sat': 0.94, 'con': 1.05, 'vig': 0.3, 'lift': '#dde2f2', 'gain': '#fff4ea', 'smoke': 0.85, 'rim': 0.6, 'sky2': ['#8aa6d0', '#ffe6d4', 0, 1.2]},
    'blue': {'label': 'Blue hour', 'az': 250, 'el': 40, 'sun': ['#d2d0f6', 2.7], 'sky': ['#a2a8dc', 2.4], 'ground': '#6c6474', 'env': ['#33468c', '#e08a6a', 0.75], 'fog': ['#5a6aa8', 0.014, 2.2, 0.9], 'lamps': 1, 'wet': 0.25, 'dust': 0.1, 'cloud': 0.25,
             'sat': 1.02, 'con': 1.03, 'vig': 0.34, 'lift': '#d4d6f4', 'gain': '#fff0e0', 'smoke': 0.5, 'rim': 1.8, 'sky2': ['#1c2e78', '#ff8a5c', 0.4, 0.7]},
}
waste = [[x, z, r * 0.8, r * 0.8, 40] for x, z, r, p in hits if p > 0.6]
M = {
    'id': 'port-meridian', 'name': 'Port Meridian', 'city': city, 'stage': STAGE,
    'size': [W, H], 'seeds': {'craters': 11, 'fields': 3, 'places': 21, 'country': 2031},
    'hills': {'base': 2.2, 'waves': [[260, 1.4, 3, 1, 1], [90, 0.3, 0, 0, 2]]},
    'coast': COAST, 'islands': ISLANDS, 'ponds': PONDS, 'marsh': MARSH, 'rise': RISE,
    'places': places, 'bases': bases, 'roads': roads, 'cobbles': [], 'squares': [[p[0], p[1], p[2]] for p in plazas] + [[STAGE['x'], STAGE['z'], 12]],
    'mood': MOOD, 'moods': MOODS, 'rounds': ['field', 'gold', 'neon', 'haze', 'blue'],
    'river': RIVER, 'trenches': [], 'waste': waste, 'sets': {}, 'build': [], 'fires': [], 'fields': 0, 'hedges': 0, 'orchards': [],
    'ruins': [], 'wrecks': [], 'cars': [],
}
for p in places + bases:
    if land(p['x'], p['z']) < 0 and p['id' if 'id' in p else 'name'] != 'A': print('IN THE WATER:', p.get('name'))
out = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'src', 'war', 'maps', 'port-meridian.json')
json.dump(M, open(out, 'w'), separators=(',', ':'))
print('wrote', out, len(roads), 'roads', sum(len(r['p']) for r in roads), 'points')
