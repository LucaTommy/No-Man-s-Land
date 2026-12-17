"""Exports arena pieces and throwables from Assets.blend, each re-centred with its base at the origin.

blender -b <Assets.blend> --python tools/export_arena.py -- <output dir> [arena] [items] [breach]
"""
import bpy, sys, os
from mathutils import Vector, Matrix
out = sys.argv[sys.argv.index('--') + 1]
PIECES = '''Military_Wall House_Wall_3x3m Fence_Stone Cargo_Simple Barrier_Concrete Barrier_Concrete_Demaged Barrier_Concrete_Tank
Sandbags_Straight Barrel Crate_Supply Crate_Box Creates_Army_Stack Pipe_Concrete_Stack Concrete_Ring_Long_Stack Brick_Concrete_Stack
Planks_Stack Car_Destroyed_Apocalypse Car_Broken Generator Blood_A Blood_D Blood_Spill'''.split()
PIECES += ['Cargo_Shipping_Base_' + c for c in ('orange', 'Blue', 'green', 'red')]
HELD = 'Grenade_Frag Grenade_Smoke_Grey Grenade_Stun Molotov Medkit Ammo_Box_Bullets'.split()

scene = bpy.data.scenes.new('Export'); bpy.context.window.scene = scene
mats = {}
def flat(m):
    """Materials are flat colours routed through leftover nodes: rebuild them cleanly."""
    if m is None: return None
    if m.name in mats: return mats[m.name]
    nodes = m.node_tree.nodes if m.node_tree else []
    rgb = next((n.outputs[0].default_value[:] for n in nodes if n.type == 'RGB'), None)
    pr = next((n for n in nodes if n.type == 'BSDF_PRINCIPLED'), None); em = next((n for n in nodes if n.type == 'EMISSION'), None)
    col = rgb or (pr and pr.inputs['Base Color'].default_value[:]) or (em and em.inputs['Color'].default_value[:]) or m.diffuse_color[:]
    n = bpy.data.materials.new('A_' + m.name); n.use_nodes = True
    p = next(x for x in n.node_tree.nodes if x.type == 'BSDF_PRINCIPLED')
    p.inputs['Base Color'].default_value = (*col[:3], 1); p.inputs['Roughness'].default_value = .8
    mats[m.name] = n; return n

def bring(name):
    src = bpy.data.objects[name]; dg = None
    me = src.data.copy(); s = src.matrix_world.to_3x3().to_4x4(); s = Matrix.Diagonal((*src.matrix_world.to_scale(), 1)); me.transform(s)
    xs = [v.co for v in me.vertices]; lo = Vector(map(min, zip(*xs))); hi = Vector(map(max, zip(*xs)))
    me.transform(Matrix.Translation(Vector((-(lo.x + hi.x) / 2, -(lo.y + hi.y) / 2, -lo.z))))
    for i, m in enumerate(me.materials): me.materials[i] = flat(m)
    o = bpy.data.objects.new('P_' + name, me); scene.collection.objects.link(o)
    d = hi - lo; print('PIECE', name, round(d.x, 2), round(d.z, 2), round(d.y, 2), len(me.polygons)); return o

def export(path, names):
    objs = [bring(n) for n in names]; bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, use_active_scene=True, export_yup=True, export_apply=False, export_animations=False)
SETS = {'arena': PIECES, 'items': HELD, 'breach': ['Dynamite_Pack', 'Brick_Plain']}
for n in sys.argv[sys.argv.index('--') + 2:] or SETS: export(os.path.join(out, n + '.glb'), SETS[n])
