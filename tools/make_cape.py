"""Cape Anvil: the 1944 naval map. Writes src/war/maps/cape-anvil.json.

An island coast with the sea to the south. Six flags: a landing beach, a fort on a hill, a village, the docks with a long pier, a ridge
with trenches, and a battleship at anchor off the docks that you board along the pier or from a boat. Each army has a harbour pier at its
headquarters with a torpedo boat, a submarine and two landing boats; one tank and two planes each.

python tools/make_cape.py
"""
import json, math, os

PI = math.pi
# The south shore, west to east; the land runs north to beyond the map.
SHORE = [(-800, 170), (-640, 182), (-575, 200), (-520, 205), (-465, 210), (-425, 236), (-402, 262), (-375, 250), (-345, 226), (-310, 218), (-272, 222),
         (-238, 236), (-200, 250), (-168, 274), (-140, 284), (-112, 266), (-80, 248), (-30, 242), (0, 240), (100, 240), (140, 246), (182, 236), (235, 226),
         (290, 232), (345, 248), (392, 238), (440, 222), (480, 210), (520, 205), (575, 200), (640, 182), (800, 170)]
COAST = [(-800, -800), (800, -800)] + SHORE[::-1]
ISLANDS = [[(-178, 392), (-150, 382), (-126, 398), (-138, 420), (-168, 418)], [(268, 398), (296, 390), (318, 404), (300, 424), (274, 418)]]
SHIP = {'x': 40, 'z': 316, 'yaw': 0}

def pier(x, z0, z1, y0=0.5, y1=None, w=3.2, rail=False):
    """A pier north-south from z0 (land) to z1. y0 at the land end, y1 at the far end."""
    y1 = y0 if y1 is None else y1
    return {'x': x, 'z': (z0 + z1) / 2, 'len': abs(z1 - z0), 'w': w, 'yaw': PI / 2, 'y0': y1, 'y1': y0, **({'rail': True} if rail else {})}   # yaw pi/2: the box's first end lies south

def harbour(e):
    """Boats along a pier at x = e*520: torpedo boat and submarine further out, the landing boats nearer the shore. All face the sea."""
    x = e * 520; o = 1.6 + 0.9
    return [[x + e * (o + 1.35), 266, PI], [x - e * (o + 1.7), 266, PI], [x + e * (o + 1.85), 232, PI], [x - e * (o + 1.85), 232, PI]]

M = {
    'id': 'cape-anvil', 'name': 'Cape Anvil', 'size': [1280, 960], 'naval': True, 'swell': True,
    'seeds': {'craters': 17, 'fields': 23, 'places': 41, 'country': 1943},
    'hills': {'base': 3.2, 'waves': [[170, 4.6, 3, 7, 4], [76, 2.2, 0, 0, 5], [33, 0.8, 0, 0, 6]]},
    'coast': COAST, 'islands': ISLANDS, 'ship': SHIP,
    'rise': [[-190, -150, 130, 95, 12], [235, -175, 150, 85, 15], [0, -400, 520, 120, 12], [-150, 250, 46, 34, 6], [-410, 238, 26, 20, 4]],
    'places': [
        {'id': 'A', 'name': 'Anvil Beach', 'x': -312, 'z': 176, 'r': 38, 'up': -1.2, 'kind': 'village', 'bare': True, 'shore': [-312, 226]},
        {'id': 'B', 'name': 'The Fort', 'x': -190, 'z': -150, 'r': 34, 'up': 11, 'kind': 'bunker', 'bare': True},
        {'id': 'C', 'name': 'The Village', 'x': 0, 'z': -40, 'r': 52, 'up': 1.5, 'kind': 'village'},
        {'id': 'D', 'name': 'The Docks', 'x': 56, 'z': 200, 'r': 36, 'up': -1, 'kind': 'town', 'bare': True, 'shore': [118, 244]},
        {'id': 'E', 'name': 'The Ridge', 'x': 232, 'z': -172, 'r': 38, 'up': 13, 'kind': 'bunker', 'bare': True},
        {'id': 'F', 'name': 'The Battleship', 'x': SHIP['x'], 'z': SHIP['z'], 'r': 46, 'up': 0, 'kind': 'ship', 'bare': True, 'afloat': True, 'stand': [8, 0], 'shore': [40, 334]},
    ],
    'bases': [{'x': -520, 'z': 112, 'r': 34, 'up': 1, 'name': 'German headquarters'}, {'x': 520, 'z': 112, 'r': 34, 'up': 1, 'name': 'American headquarters'}],
    'fleet': [['tiger', 'torpedo_0', 'sub_0', 'lander_0', 'lander_0'], ['sherman', 'torpedo_1', 'sub_1', 'lander_1', 'lander_1']],
    'squadron': [['bf109', 'stuka'], ['mustang', 'thunderbolt']],
    'harbours': [harbour(-1), harbour(1)],
    'piers': [pier(-520, 198, 292), pier(520, 198, 292), pier(40, 236, 296), pier(40, 296, 309, 0.5, 2.45, 2.6, True)],
    'roads': [
        {'w': 3.1, 'p': [[-640, 96], [-520, 108], [-420, 118], [-312, 104], [-200, 62], [-100, 22], [0, -18], [100, 12], [200, 60], [300, 92], [420, 118], [520, 108], [640, 96]]},
        {'w': 2.4, 'p': [[-312, 104], [-318, 150], [-312, 196]]},
        {'w': 3, 'p': [[0, -18], [18, 90], [40, 170], [40, 236]], 'paved': True},
        {'w': 2.4, 'p': [[-200, 62], [-214, -30], [-192, -120]]},
        {'w': 2.4, 'p': [[100, 12], [176, -80], [226, -150]]},
        {'w': 2.4, 'p': [[0, -18], [-22, -160], [16, -300], [0, -480]]},
        {'w': 3, 'p': [[-520, 108], [-520, 198]]}, {'w': 3, 'p': [[520, 108], [520, 198]]},
        {'w': 2.4, 'p': [[40, 170], [140, 200], [236, 196], [300, 92]]},
    ],
    'cobbles': [[0, -40, 54], [56, 200, 30]], 'squares': [[0, -38, 15]],
    'river': [[-92, -480, 5], [-80, -400, 5], [-66, -320, 5.5], [-48, -240, 6], [-52, -160, 6], [-76, -80, 6.5], [-96, 0, 7], [-112, 80, 7.5], [-120, 150, 8], [-118, 210, 9], [-112, 262, 11]],
    'trenches': [
        [[-372, 140], [-350, 132], [-326, 138], [-300, 132], [-276, 138], [-252, 130]],
        [[-236, -100], [-212, -94], [-188, -100], [-164, -94], [-142, -102]],
        [[186, -120], [208, -128], [232, -120], [256, -128], [280, -118]], [[190, -214], [214, -222], [240, -216], [266, -224]],
        [[10, 150], [30, 144], [52, 150], [74, 144], [96, 150]],
    ],
    'waste': [[-312, 196, 64, 34, 46], [232, -172, 70, 54, 30], [-190, -150, 56, 50, 22], [56, 196, 40, 26, 16], [-100, 40, 50, 60, 12]],
    'sets': {
        'town': ['House_Medieval_Medium', 'House_Medieval_Big', 'House_Pirate_Medium', 'Building_House_Middle', 'House_Pirate_New', 'Building_House_Block_Apocalypse_Main'],
        'village': ['House_Medieval_Small', 'House_Medieval_Medium', 'House_Pirate_New', 'House_Pirate_Medium', 'Farm_House'],
    },
    'build': [
        # The village: a church, a well, houses along the roads, gardens behind.
        {'do': 'house', 'by': 'C', 'at': [-4, -30], 'name': 'Church_Medieval', 'yaw': 0, 'sure': True},
        {'do': 'piece', 'by': 'C', 'at': [8, 6], 'name': 'Well', 'yaw': 0, 'with': {'solid': True, 'hp': 3}},
        {'do': 'street', 'by': 'C', 'names': 'village', 'reach': 70, 'gap': 1.2, 'skip': 0.15, 'clear': 14},
        {'do': 'blocks', 'by': 'C', 'n': 110, 'ring': [26, 64], 'names': 'village', 'gap': 2.4},
        {'do': 'scatter', 'by': 'C', 'n': 120, 'ring': [8, 56], 'names': ['Crate_Box', 'Barrel_Old', 'Wagon_Base', 'Bench_Wood', 'Hay_Pile', 'Logs', 'Sandbags_Straight', 'Sandbags_Straight', 'Barricade_Tank'], 'hp': 0.8, 'gap': 1},
        # The fort: a ring of stone walls on the hill, a big bunker in the middle, guns looking out to sea.
        {'do': 'ring', 'by': 'B', 'n': 34, 'r': 26, 'name': 'Wall_Stone_3x3_B', 'hp': 4, 'gap': 0.1, 'tint': [0.7, 0.66, 0.6]},
        {'do': 'house', 'by': 'B', 'at': [0, -4], 'name': 'Bunker_Big', 'yaw': PI, 'sure': True},
        {'do': 'house', 'by': 'B', 'at': [-14, 14], 'name': 'Bunker_Medium001', 'yaw': PI},
        {'do': 'house', 'by': 'B', 'at': [15, 13], 'name': 'Bunker_Medium001', 'yaw': PI},
        {'do': 'scatter', 'by': 'B', 'n': 70, 'ring': [5, 23], 'names': ['Sandbags_Straight', 'Sandbags_Straight', 'Crate_Army_A', 'Crate_Supply', 'Cannon_Pounder', 'Tent_War', 'Barrel_Old'], 'hp': 1.4, 'gap': 1.1},
        # The beach: hedgehogs and wire on the sand, bunkers above it, a few fishermen's huts.
        {'do': 'scatter', 'by': 'A', 'n': 60, 'box': [0, 34, 70, 14], 'names': ['Barricade_Tank', 'Barricade_Tank', 'Barricade_Tank', 'Trenches_Wire', 'Rock_Large', 'Rocks_Small'], 'hp': 2, 'gap': 1.6},
        {'do': 'house', 'by': 'A', 'at': [-34, -30], 'name': 'Bunker_Medium001', 'yaw': PI},
        {'do': 'house', 'by': 'A', 'at': [30, -34], 'name': 'Bunker_Medium001', 'yaw': PI},
        {'do': 'house', 'by': 'A', 'at': [0, -48], 'name': 'Bunker_Big', 'yaw': PI},
        {'do': 'street', 'by': 'A', 'names': ['House_Pirate_Medium', 'House_Pirate_New'], 'reach': 46, 'gap': 3, 'skip': 0.5, 'clear': 22},
        {'do': 'scatter', 'by': 'A', 'n': 50, 'ring': [6, 40], 'names': ['Sandbags_Straight', 'Sandbags_Straight', 'Crate_Box', 'Boat', 'Logs', 'Barrel_Old'], 'hp': 1.2, 'gap': 1.2},
        # The docks: warehouses and houses on the quay, crates everywhere, the pier out to the ship.
        {'do': 'street', 'by': 'D', 'names': 'town', 'reach': 52, 'gap': 1.4, 'skip': 0.2, 'clear': 16},
        {'do': 'scatter', 'by': 'D', 'n': 110, 'ring': [6, 40], 'names': ['Crate_Box', 'Crate_Supply', 'Crate_Army_A', 'Barrel_Old', 'Barrel_Old', 'Wagon_Base', 'Sandbags_Straight', 'Logs', 'Boat'], 'hp': 0.9, 'gap': 1},
        # The ridge: bunkers dug into the top, guns, sandbags.
        {'do': 'house', 'by': 'E', 'at': [10, -12], 'name': 'Bunker_Big', 'yaw': -2.4},
        {'do': 'house', 'by': 'E', 'at': [-18, 4], 'name': 'Bunker_Medium001', 'yaw': -PI / 2},
        {'do': 'house', 'by': 'E', 'at': [12, 20], 'name': 'Bunker_Medium001', 'yaw': 0.2},
        {'do': 'scatter', 'by': 'E', 'n': 90, 'ring': [6, 44], 'names': ['Sandbags_Straight', 'Sandbags_Straight', 'Sandbags_Straight', 'Barricade_Tank', 'Crate_Supply', 'Crate_Army_A', 'Cannon_Pounder'], 'hp': 1.5, 'gap': 1.1},
    ],
    'fires': [[-300, 160], [-180, -140], [8, -20], [60, 190], [236, -160], [-40, 80], [150, 40]],
    'fields': 26, 'hedges': 70,
    'orchards': [[-300, -60, 6, 5], [120, -60, 6, 5], [-420, -40, 5, 6], [380, -40, 6, 5], [-140, -300, 6, 5], [160, -320, 5, 5]],
    'ruins': [[-240, 20], [-60, 120], [140, 120], [320, -40], [-400, -120], [80, -200], [-360, 60]],
    'wrecks': [['Sherman', -290, 150, 1], ['Tiger', 210, -140], ['Sherman', 80, 120], ['Tiger', -150, -110, 1], ['Sherman', 330, 60]],
    'cars': [[-60, -100], [140, 60], [-250, 60], [300, 140]],
}
out = os.path.join(os.path.dirname(__file__), '..', 'src', 'war', 'maps', 'cape-anvil.json')
json.dump(M, open(out, 'w'), indent=None, separators=(',', ':'))
print('wrote', out)
