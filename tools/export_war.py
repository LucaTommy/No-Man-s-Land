"""Exports everything that stands on the battlefield of the war mode, from Assets.blend.

blender -b <Assets.blend> --python tools/export_war.py -- <output dir>
"""
import os, sys
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'export_arena.py')).read().split("PIECES = '''")
exec(src[0]); exec('scene = ' + src[1].split('scene = ', 1)[1].split("SETS = ")[0])
PIECES = '''House_Medieval_Small House_Medieval_Medium House_Medieval_Big House_Medieval_Large Church_Medieval Windmill_Base_Medieval Windmill_Propeller_Medieval Farm_House
House_Pirate_New House_Pirate_Medium Building_House_Block_Big_Apocalypse_Main Building_House_Block_Apocalypse_Main Building_House_Block_Big Building_House_Middle Building_House_Big Bunker_Medium.001 Bunker_Big Building_Forester_House
Trenches_Wood Trenches_Wire Sandbags_Straight Cannon_Pounder Cannon_Wagon Fence_Stone Fence Fence_Wood Barricade_Tank Military_Tent Tent_War Haystack Hay_Pile Hay_Cube Hay_Sheaf Logs Well Crate_Supply Crate_Box Crate_Army_A Barrel_Old
Wagon_Base Wagon_Wheels_Back Wagon_Wheels_front Rock_Large Rock_Sharp Rocks_Small_Brown Statue_Knight Fountain Bench_Wood Gravestone Gravestone_Round Cross_wood Bridge_Stone_Medieval
Tree_Oak Tree_Beech Tree_Birch Tree_Poplar Tree_Spruce Tree_Fir Tree_Dead Tree_Bare Tree_Dead_Torn_A Tree_Dead_Torn_B Tree_Torn_A Tree_Dead_Broken Stump_Torn Bush_Medium Bush_Big Fence_Shrub Wheat_Plant Grass_Clumb Grass_Long Grass_Tall Flower_Red Flower_Poppy
Pole_Electric Guidepost Scarecrow Corn_Plant Sunflower Shrub_Flowers Bush_Medium_High Fence_Picket Fence_Picket_Broken Fence_Vineyard Farm_Silo Car_Veteran_Base Rubble_Apocalypse_B Rubble_Apocalypse_C Rubble_Concrete_Apocalypse_B
Tree_Maple Tree_Tall Tree_Elipse Tree_Round_Apple Tree_Lime Log Dock_Wood Boat Carriage_Base Stone_Chimney Wall_Stone_Window_3x3m_B Wall_Stone_Door_3x3m_B Wall_Stone_End_3x3m_B Wall_Stone_3x3_B Rocks_Small Stone_Flat Tree_Dead_Log_A Tree_Torn_B Tree_Torn_C Wheelbarrow'''.split()
missing = [n for n in PIECES if n not in bpy.data.objects or bpy.data.objects[n].type != 'MESH']; print('MISSING', missing)
export(os.path.join(out, 'war.glb'), [n for n in PIECES if n not in missing])
