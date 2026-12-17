"""Turns the knife collection into models the game can hold: real metres, blade towards -Z, edge down, grip at the origin.

blender -b --python tools/export_knives.py -- <lowpoly_knifes.glb> <output dir>
"Low Poly Knife Collection" by BUttERflY_Bee, CC-BY-4.0, https://sketchfab.com/3d-models/low-poly-knife-collection-000c0c7c9ee740a28469e3c393ae133d
"""
import bpy, os, sys
from mathutils import Matrix
src, out = sys.argv[-2:]
# name in the file: (name in the game, length in metres, where the hand goes: 0 = tip, 1 = end of the handle)
KNIVES = {'Bayonet': ('bayonet', .34, .80), 'Butterfly': ('butterfly', .28, .68), 'Combat': ('combat', .33, .83), 'Krambit': ('karambit', .25, .66), 'Nomad': ('nomad', .29, .76), 'Skeleton': ('skeleton', .28, .78), 'T-handle': ('dagger', .25, .90)}
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src)
done = []
for o in [o for o in bpy.data.objects if o.type == 'MESH']:
    name, length, grip = next(v for k, v in KNIVES.items() if o.name.startswith(k))
    o.data.transform(o.matrix_world); o.parent = None; o.matrix_world = Matrix.Identity(4); vs = o.data.vertices
    lo, hi = min(v.co.x for v in vs), max(v.co.x for v in vs); s = length / (hi - lo); gx = lo + (hi - lo) * grip
    near = [v.co for v in vs if abs(v.co.x - gx) < (hi - lo) * .1]; gy = (min(c.y for c in near) + max(c.y for c in near)) / 2; gz = (min(c.z for c in near) + max(c.z for c in near)) / 2
    for v in vs: x, y, z = v.co.x - gx, v.co.y - gy, v.co.z - gz; v.co = (-z * s, -x * s, y * s)
    o.name = 'Knife_' + name; o.data.name = o.name
    while len(o.data.uv_layers) > 1: o.data.uv_layers.remove(o.data.uv_layers[-1])
    done.append(o)
for im in bpy.data.images:
    if im.size[0] > 512: im.scale(512, 512)
bpy.ops.object.select_all(action='DESELECT')
for o in done: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=os.path.join(out, 'knives.glb'), export_format='GLB', use_selection=True, export_yup=True, export_animations=False, export_image_format='JPEG', export_jpeg_quality=82)
