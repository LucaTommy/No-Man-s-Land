"""Exports the camp used as the main menu from Assets.blend. Vehicles come with their wheels on.

blender -b <Assets.blend> --python tools/export_camp.py -- <output dir>
"""
import os, sys
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'export_arena.py')).read().split("PIECES = '''")
exec(src[0]); exec('scene = ' + src[1].split('scene = ', 1)[1].split("export(os.path.join")[0])
PIECES = '''Campfire_Cooker Log_Bench_Long Log_Birch Table_Wood Crate_Army_A Crate_Army_B Crate_Army_AK47_Open Sandbag Sleeping_Bag_Open Bag Helmet_Us Chair_Folding Radio_Medium
Map Dog Cup_Small_Coffee Pot_Coffee_Full Pinboard Spotlight_Base Axe Shovel Ammo_Box_Bullets_Open Ammo_Box_Explosives Paper_Old Military_Barracks Books_Pile Wooden_Fence_Wall_3x3m_Empire Flag_Big_Medieval Trophy_Gold'''.split()
def weld(name, parts):
    """Several objects that stand together in the pack become one piece."""
    me = bpy.data.meshes.new(name); import bmesh; bm = bmesh.new(); mats_ = []
    for n in parts:
        o = bpy.data.objects[n]; m = o.data.copy(); m.transform(o.matrix_world); base = len(bm.faces); bm.from_mesh(m); bm.faces.ensure_lookup_table()
        ids = [];
        for x in m.materials:
            if x not in mats_: mats_.append(x)
            ids.append(mats_.index(x))
        for f in bm.faces[base:]: f.material_index = ids[f.material_index] if ids else 0
    bm.to_mesh(me); bm.free()
    for x in mats_: me.materials.append(x)
    o = bpy.data.objects.new(name, me); scene.collection.objects.link(o)
weld('Camp_Jeep', ['Jeep_Open_Base'] + ['Jeep_Open_Wheel_' + w for w in ('BL', 'BR', 'FL', 'FR')])
weld('Camp_Truck', ['Military_Truck_Cover_Base', 'Military_Truck_Cover_Cover'] + ['Military_Truck_Cover_Wheel_' + w for w in ('BR1', 'BR2', 'FL', 'FR', 'LR1', 'LR2')])
export(os.path.join(out, 'camp.glb'), PIECES + ['Camp_Jeep', 'Camp_Truck'])
