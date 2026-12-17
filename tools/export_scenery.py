"""Exports the scenery around the depot (trees, lamps, wrecks, grass) from Assets.blend.

blender -b <Assets.blend> --python tools/export_scenery.py -- <output dir>
"""
import os, sys
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'export_arena.py')).read().split("PIECES = '''")
exec(src[0]); exec('scene = ' + src[1].split('scene = ', 1)[1].split("SETS = ")[0])
PIECES = '''Lamp_Road Lamp_City Lantern_Camp Barrel_Empty Grass_Clumb Grass_Long Grass_Basic Grass_Tall Rocks_Small Rocks_Tiny Tire Tire_Pile Garbage_Pile Garbage_Bag
Cement_Bag_Pile Tumbleweed Canal_Cover Tree_Dead Tree_Dry Tree_Bare Tree_Dead_Torn_A Tree_Dead_Broken Stump_Torn Tree_Spruce Bush_Medium Rubble_Concrete_Apocalypse_B Rubble_Concrete_Apocalypse_C
Rubble_Concrete_Apocalypse_F Rubble_Big_Apocalypse Building_Warehouse Military_Tower Water_Tower_Western Power_Line_Pole Pole_Electric_Apocalypse_B Military_Tent Car_Broken_Apocalypse_Base
Car_Police_Broken_Apocalypse_Base Helicopter_Broken_Apocalypse Fence_Wire Trenches_Wire Stone_Flat Stone_Pointy Chimney_Big_Demaged Flag_Big Traffic_Sign_Stop Military_Truck_Apocalypse_Base Cell_Tower_Basic'''.split()
export(os.path.join(out, 'scenery.glb'), PIECES)
