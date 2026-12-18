"""Exports what stands in the city of the modern war (Port Meridian), from Assets.blend: buildings whole and in ruins,
the floors of the towers that come down, and the street: lamps, lights, wrecks, rubble.

blender -b <Assets.blend> --python tools/export_city.py -- <output dir>
"""
import os, sys, bpy
from mathutils import Matrix
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'export_arena.py')).read().split("PIECES = '''")
exec(src[0]); exec('scene = ' + src[1].split('scene = ', 1)[1].split("SETS = ")[0])

WHOLE = '''Building_Office Building_Office_Balcony Building_Office_Big Building_Office_Rounded Building_Office_Pyramid Building_Office_Tall Building_Skyscraper
Building_Bank Building_Hotel Building_Hospital Building_Policestation Building_Firestation Building_Mall Building_Cinema Building_Post Building_School Building_Museum
Building_Train_Station Building_Warehouse Building_Restaurant Building_Cafe Building_Burger_Joint Building_Carwash Building_Tattoo Building_Casino
Building_Block_4floor_Front Building_Block_4floor_Corner Building_Block_4floor_Back Building_Block_4floor_Short Building_Block_5floor Building_Block_5floor_Front Building_Block_5floor_Corner Building_Block_5floor_Short
Building_House_Block Building_House_Block_Big Building_House_Block_Old Building_House_Middle Building_House_Big Building_House_Family_Large Building_House_Family_Small Building_House_Modern Building_House_Modern_Big
Industry_Building Building_Policestation_Garage'''.split()
RUINED = '''Building_Office_Tall_Apocalypse_A Building_Office_Tall_Apocalypse_B Building_Block_5floor_Front_Apocalypse Building_House_Block_Apocalypse Building_House_Block_Big_Apocalypse
Building_House_Block_Old_Apocalypse Building_House_Family_Large_Apocalypse Building_House_Family_Small_Apocalypse_A Building_House_Family_Small_Apocalypse_B Building_House_Modern_Apocalypse_A
Building_House_Modern_Apocalypse_B Building_Policestation_Apocalypse Building_Restaurant_Apocalypse Building_Cafe_Apocalypse Building_Burger_Joint_Apocalypse Building_Carwash_Apocalypse
Industry_Building_Apocalypse Industry_Factory_Apocalypse Industry_Factory_Hall_Apocalypse Industry_Factory_Old_Apocalypse'''.split()
TOWER = '''Skyscraper_Part_Bottom Skyscraper_Part_Middle Skyscraper_Part_Top Skyscraper2_Part_Bottom Skyscraper2_Part_Middle Skyscraper2_Part_Middle_Small Skyscraper2_Part_Shrinkage Skyscraper2_Part_Top'''.split()
STREET = '''Rubble_Apocalypse_A Rubble_Apocalypse_B Rubble_Apocalypse_C Rubble_Apocalypse_D Rubble_Apocalypse_E Rubble_Apocalypse_F Rubble_Big_Apocalypse
Rubble_Concrete_Apocalypse_A Rubble_Concrete_Apocalypse_B Rubble_Concrete_Apocalypse_C Rubble_Concrete_Apocalypse_D Rubble_Concrete_Apocalypse_E Rubble_Concrete_Apocalypse_F
Car_Destroyed_Apocalypse Car_Destroyed_Apocalypse_B Car_Broken_Apocalypse Car_Police_Broken_Apocalypse Bus_Passenger_Destroyed_Apocalypse Bus_Passenger_Apocalypse Bus_School_Apocalypse
Car_Truck_Tanker_Destroyed_Apocalypse Military_Truck_Apocalypse Helicopter_Broken_Apocalypse Lamp_City Lamp_City_Apocalypse_A Lamp_City_Apocalypse_B Lamp_City_Apocalypse_C
Lamp_Road_Double Lamp_Road_Double_Apocalypse_A Traffic_Lights Traffic_Lights_Broken Traffic_Lights_Apocalypse_A Traffic_Cone Barrier_Traffic Bus_Stop Bench_Modern Fire_Hydrant Trash_Can
Barrier_Concrete Barrier_Concrete_Demaged Cargo_Apocalypse_A Cargo_Apocalypse_B Cargo_Apocalypse_C Cargo_Apocalypse_D Cargo_Apocalypse_E Crane_Tower
Pole_Electric_Apocalypse_A Road_Sign_Green_Apocalypse Mainroad_Sign_Green_Apocalypse_A Container_Take Bench_Outside_Modern Tree_Lime Tree_Maple Bush_Medium
Water_Tower_Medium Car_Taxi Bus_Passenger Car_Truck_Cargo Firetruck Hot_Dog_Stand Fountain Scaffolding Scaffolding_Covered Crane_Port Crane_Docks Pier_Concrete
Freight_Train Train_Wagon_Cargo Train_Wagon_Oil Train_Wagon_Hopper Tile_Rail_Straight Chimney_Big Chimney_Big_Demaged Church_Western Fence_Steel Fence_Steel_Broken
Tree_Oak Tree_Torn_A Tree_Torn_B Tree_Dead Bush_Big Mainroad_Sign_Green Traffic_Sign_Stop Plastic_Barriers_20m Train_Speed_Derailment_Apocalypse'''.split()
COAST = '''Palm Palm_Angle Palm_Big Palm_High Palm_Round Palm_Small Palm_Bush_Big Bush_Small Bush_Medium_High Grass_Sea Grass_Sea_Long
Pirate_Hut_Platform Pirate_Hut_Platform_Small Pirate_Hut_Platform_Wood Pirate_Hut_Round Dock_Wood Bridge_Tribal_Tier2 Hut_Tribal_Tier2 Boat_Fishing Boat_Fishing_Apocalypse Boat_Speed
Power_Line_Pole Power_Line_Pole_Apocalypse_A Pole_Electric Cell_Tower_Basic Cooling_Tower Cooling_Tower_Apocalypse_A Cargo_Shipping_Blue Cargo_Shipping_green Cargo_Shipping_orange
Cargo_Shipping_red Cargo_Shipping_white Crane_Mobile_Stationary Building_Port_Sea Building_Stadium Car_Police Car_Pickup_Modern Car_Ambulance_Pickup Car_Van_Long Military_Gate
Military_Wall Military_Tower Military_Barracks Bunker_Medium Barrier_Concrete_Tank Barrier_Concrete_Glass Rock_Pillar Rock_Terrasse Rock_Large Rocks_Small Cabin_Beach Planks_Stack
Fence_Wire Water_Tower_Big'''.split()
PIECES = WHOLE + RUINED + TOWER + STREET + COAST

def gather(name):
    """A piece made of several objects (a bus and its wheels) becomes one mesh, in the frame of its top object."""
    o = bpy.data.objects[name]
    if o.type == 'MESH': return name
    parts = [c for c in o.children_recursive if c.type == 'MESH']
    if not parts: return None
    inv = o.matrix_world.inverted(); me = bpy.data.meshes.new(name + '_all'); import bmesh; bm = bmesh.new(); mats = []
    for c in parts:
        m = c.data.copy(); m.transform(inv @ c.matrix_world); base = len(mats)
        for x in m.materials: mats.append(x)
        for p in m.polygons: p.material_index += base
        bm.from_mesh(m)
    bm.to_mesh(me); bm.free()
    for x in mats: me.materials.append(x)
    j = bpy.data.objects.new(name + '_J', me); j.matrix_world = Matrix.Diagonal((*o.matrix_world.to_scale(), 1)); return j.name

names = []
for n in PIECES:
    if n not in bpy.data.objects: print('MISSING', n); continue
    g = gather(n)
    if not g: print('EMPTY', n); continue
    if g != n: bpy.data.objects[g].name = n + '_J'; names.append((n, n + '_J'))
    else: names.append((n, n))
objs = []
for want, have in names:
    o = bring(have); o.name = 'P_' + want; objs.append(o)
    while o.data.uv_layers: o.data.uv_layers.remove(o.data.uv_layers[0])          # the game keeps only where the corners are and their colour
bpy.ops.object.select_all(action='DESELECT')
for o in objs: o.select_set(True)
bpy.context.view_layer.objects.active = objs[0]
bpy.ops.export_scene.gltf(filepath=os.path.join(out, 'city.glb'), export_format='GLB', use_selection=True, use_active_scene=True, export_yup=True, export_apply=False, export_animations=False, export_normals=False, export_texcoords=False)
print('WROTE', len(objs))
