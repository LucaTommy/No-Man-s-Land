"""Exports what only stands on a snowy map, from Assets.blend: wooden cabins, the lighthouse, the fishing boat, trees under snow.

blender -b <Assets.blend> --python tools/export_winter.py -- <output dir>
"""
import os, sys
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'export_arena.py')).read().split("PIECES = '''")
exec(src[0]); exec('scene = ' + src[1].split('scene = ', 1)[1].split("SETS = ")[0])
PIECES = '''Building_Cabin_Big Building_Cabin_Small Building_House_Family_Small Building_Warehouse Church_Western Lighthouse Cabin_Beach Crane_Wood Boat_Fishing Anchor Snowman
Tree_Fir_Snow Tree_Spruce_Snow Tree_Conifer_Snow Tree_Dead_Snow Stump_Snow Stone_Snow Fence_Classic_Snow'''.split()
missing = [n for n in PIECES if n not in bpy.data.objects or bpy.data.objects[n].type != 'MESH']; print('MISSING', missing)
export(os.path.join(out, 'winter.glb'), [n for n in PIECES if n not in missing])
