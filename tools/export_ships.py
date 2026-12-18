"""Brings the ships of the WW2 naval pack (winyunq, CC BY 4.0) into the game, and measures the battleship's deck.

blender -b --python tools/export_ships.py -- <pack folder> <repo folder>

- copies the rigged destroyer, submarine and landing transport (their turrets turn on bones) and the battleship to public/models/ships/
- casts rays down on the battleship, every half metre at the size it has in the game, and writes how high the top is at each
  spot to src/war/ship_deck.json. The map builder makes the deck into ground soldiers walk on, and what stands higher into walls.
"""
import bpy, sys, os, json, shutil
from mathutils import Vector

pack, repo = sys.argv[sys.argv.index('--') + 1:][:2]
SCALE, STEP = 0.42, 0.5                            # the battleship is 250 m long in the pack: about 105 m here
out = os.path.join(repo, 'public', 'models', 'ships'); os.makedirs(out, exist_ok=True)
for n, f in [('destroyer', 'destroyer_rigged.glb'), ('submarine', 'submarine_rigged.glb'), ('landing_transport', 'landing_transport_rigged.glb'), ('battleship', 'battleship_LOD0.glb')]:
    shutil.copy(os.path.join(pack, 'models', n, f), os.path.join(out, n + '.glb'))
shutil.copy(os.path.join(pack, 'LICENSE.txt'), os.path.join(out, 'LICENSE.txt')); shutil.copy(os.path.join(pack, 'ATTRIBUTION.txt'), os.path.join(out, 'ATTRIBUTION.txt'))

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(pack, 'models', 'battleship', 'battleship_LOD0.glb'))
dg = bpy.context.evaluated_depsgraph_get(); sc = bpy.context.scene
# Blender after import: glTF +X (bow) stays +X, glTF up (+Y) is +Z, glTF +Z is -Y.
lo, hi = [1e9] * 3, [-1e9] * 3
for o in sc.objects:
    if o.type != 'MESH': continue
    for c in o.bound_box:
        w = o.matrix_world @ Vector(c)
        for i in range(3): lo[i] = min(lo[i], w[i]); hi[i] = max(hi[i], w[i])
nx, nz = int((hi[0] - lo[0]) * SCALE / STEP) + 1, int((hi[1] - lo[1]) * SCALE / STEP) + 1
top = []
for j in range(nz):                                  # rows across the ship (game z), columns along it (game x, bow at +x)
    for i in range(nx):
        x, y = lo[0] + i * STEP / SCALE, hi[1] - j * STEP / SCALE          # game z = -blender y
        hit, loc, *_ = sc.ray_cast(dg, Vector((x, y, hi[2] + 5)), Vector((0, 0, -1)))
        top.append(round(loc.z * SCALE, 2) if hit and loc.z > -1 else -99)
deck = {'scale': SCALE, 'step': STEP, 'nx': nx, 'nz': nz, 'x0': round(lo[0] * SCALE, 2), 'z0': round(-hi[1] * SCALE, 2), 'top': top, 'note': 'z rows run from game -z (port side, glTF -Z) to +z'}
json.dump(deck, open(os.path.join(repo, 'src', 'war', 'ship_deck.json'), 'w'), separators=(',', ':'))
print('DECK', nx, nz, 'length', round((hi[0] - lo[0]) * SCALE, 1), 'beam', round((hi[1] - lo[1]) * SCALE, 1), 'tallest', round(hi[2] * SCALE, 1))
