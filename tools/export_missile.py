"""Takes one missile out of a vehicle model (the Falken's), sets it nose to +Z, 3.75 m long like the old coded one, and saves public/models/missile.glb.

blender -b --python tools/export_missile.py -- <model.glb> <object name> <output.glb>
"""
import bpy, sys
from mathutils import Vector

src, name, out = sys.argv[sys.argv.index('--') + 1:][:3]
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src)
o = next(x for x in bpy.data.objects if x.name == name or x.name.startswith(name + '.'))
for x in list(bpy.data.objects):
    if x is not o: bpy.data.objects.remove(x, do_unlink=True)
o.parent = None; me = o.data; me.transform(o.matrix_world); o.matrix_world.identity()
P = [v.co.copy() for v in me.vertices]; mn = Vector((min(p[k] for p in P) for k in range(3))); mx = Vector((max(p[k] for p in P) for k in range(3))); d = mx - mn
L = max(range(3), key=lambda k: d[k]); lo, hi = mn[L], mx[L]
def width(a, b): s = [p for p in P if a <= (p[L] - lo) / (hi - lo) <= b]; return sum(max(abs(p[k] - (mn[k] + mx[k]) / 2) for k in range(3) if k != L) for p in s) / max(1, len(s))
nose = 1 if width(0.8, 1.0) < width(0.0, 0.2) else -1       # the narrow end is the nose
axis = Vector((0, 0, 0)); axis[L] = nose
me.transform(axis.rotation_difference(Vector((0, -1, 0))).to_matrix().to_4x4())          # Blender's -Y is the game's +Z
k = 3.75 / d[L]; c = (mn + mx) / 2
for v in me.vertices: v.co = (v.co - Vector((0, 0, 0))) * k
P = [v.co.copy() for v in me.vertices]; mid = Vector(((max(p[i] for p in P) + min(p[i] for p in P)) / 2 for i in range(3)))
for v in me.vertices: v.co -= mid
print('MISSILE length', 3.75, 'tris', len(me.polygons), 'nose', nose, 'axis', L)
bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
bpy.ops.export_scene.gltf(filepath=out, use_selection=True, export_format='GLB', export_image_format='WEBP' if False else 'AUTO')
