"""Exports what stands on the desert coast (Amber Coast), from Assets.blend: the old town, the oil field, the airstrip, palms, and a few
things the library has no model for: storage tanks, the flare stack, the pipeline and burst wellheads. The pumpjack comes in parts, so it can nod.

blender -b <Assets.blend> --python tools/export_desert.py -- <output dir>
"""
import math, os, sys, bpy, bmesh
from mathutils import Matrix, Vector
here = os.path.dirname(os.path.abspath(__file__)); src = open(os.path.join(here, 'export_arena.py')).read().split("PIECES = '''")
exec(src[0]); exec('scene = ' + src[1].split('scene = ', 1)[1].split("SETS = ")[0])
exec('def gather' + open(os.path.join(here, 'export_city.py')).read().split('def gather', 1)[1].split('names = []')[0])

PIECES = '''House_Small_Egypt House_Medium_Egypt House_Big_Egypt House_Huge_Egypt Mosque Mosque_Tower Wall_Egypt Wall_Demaged_Egypt Wall_Entrance_Egypt Wall_Corner_Egypt Gate_Egypt
Marketplace_Stand_Simple Market_Table_Egypt Stand_Egypt Amphora_Simple_Egypt_A Amphora_Simple_Egypt_C Amphora_Tall_Egypt Crate_Egypt Crate_Big_Egypt Bowl_Spice_Full_Egypt Carpet_Egypt Obelisk_Old_Broken_Egypt
Industry_Refinery Silo Airport_Hangar Airport_Control_Tower Mountain_Desert Solar_Panel Scifi_Helipad Military_Headquarters Cell_Tower_Triangle Water_Tower_Medium Tent_Bloemfontein_Big Pipe_Concrete_Stack Crane_Mobile_Stationary
Palm Palm_Big Palm_High Palm_Round Palm_Angle Palm_Small Palm_Bush_Big Tree_Dry Rocks_Small_orange Rock_Pillar Rock_Terrasse Grass_Sea
Cargo_Shipping_Blue Cargo_Shipping_orange Cargo_Shipping_white Cargo_Shipping_red Boat_Sail Boat_Fishing Boat_Speed Crane_Docks
Car_Truck_Tanker Car_Truck_Tanker_Destroyed_Apocalypse Car_Destroyed_Apocalypse Car_Broken_Apocalypse Car_Pickup_Modern Military_Truck_Apocalypse Helicopter_Broken_Apocalypse Bus_Passenger_Destroyed_Apocalypse
Barrier_Concrete Barrier_Concrete_Demaged Military_Gate Military_Wall Military_Tower Military_Barracks Fence_Wire Rubble_Concrete_Apocalypse_A Rubble_Concrete_Apocalypse_D Rubble_Big_Apocalypse Rubble_Apocalypse_D'''.split()

mats = {}
def mat(name, rgb):
    if name not in mats:
        m = mats[name] = bpy.data.materials.new('D_' + name); m.use_nodes = True; b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value = (*rgb, 1); b.inputs['Roughness'].default_value = 0.8
    return mats[name]
STEEL, WHITE, RUST, BLACK, YELLOW, RED, OIL = ((.2, .2, .2), (.62, .58, .5), (.24, .085, .03), (.035, .033, .032), (.62, .33, .03), (.45, .04, .025), (.012, .011, .011))

class Maker:
    """Collects simple shapes into one mesh with flat colours."""
    def __init__(self): self.bm = bmesh.new(); self.m = []
    def paint(self, faces, name, rgb):
        k = mat(name, rgb)
        if k not in self.m: self.m.append(k)
        for f in faces: f.material_index = self.m.index(k)
    def tube(self, a, b, r, name, rgb, n=8, r2=None, caps=True):
        a, b = Vector(a), Vector(b); d = b - a; before = set(self.bm.faces)
        M = Matrix.Translation((a + b) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
        bmesh.ops.create_cone(self.bm, cap_ends=caps, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=d.length, matrix=M); self.paint(set(self.bm.faces) - before, name, rgb)
    def box(self, c, s, name, rgb, yaw=0):
        before = set(self.bm.faces); bmesh.ops.create_cube(self.bm, size=1, matrix=Matrix.Translation(c) @ Matrix.Rotation(yaw, 4, 'Z') @ Matrix.Diagonal((*s, 1))); self.paint(set(self.bm.faces) - before, name, rgb)
    def done(self, name):
        me = bpy.data.meshes.new(name); self.bm.normal_update(); self.bm.to_mesh(me); self.bm.free()
        for m in self.m: me.materials.append(m)
        o = bpy.data.objects.new('P_' + name, me); scene.collection.objects.link(o); print('PIECE', name, len(me.polygons)); return o

def tank(name, r, h, stripe):
    k = Maker(); n = 18; k.tube((0, 0, 0), (0, 0, h), r, 'white', WHITE, n, caps=False); k.tube((0, 0, h), (0, 0, h + r * .16), r * 1.015, 'roof', (.42, .4, .36), n, r * .12)
    for z in (h * .28, h * .52): k.tube((0, 0, z - .07), (0, 0, z + .07), r * 1.02, 'steel', STEEL, n, caps=False)
    k.tube((0, 0, h * .72), (0, 0, h * .86), r * 1.012, 'stripe' + name, stripe, n, caps=False); k.tube((0, 0, 0), (0, 0, .3), r * 1.06, 'base', (.3, .28, .25), n)
    k.tube((0, 0, h + r * .14), (0, 0, h + r * .14 + .7), .35, 'steel', STEEL)
    steps = int(h / .42); a0 = -1.9                                            # the stairs wind up the side that faces the camera
    for i in range(steps):
        a = a0 + i * .42 / r * 1.25; k.box((math.cos(a) * (r + .5), math.sin(a) * (r + .5), (i + 1) * h / steps), (1., .5, .08), 'rust', RUST, a)
        if i % 3 == 0: k.tube((math.cos(a) * (r + .95), math.sin(a) * (r + .95), (i + 1) * h / steps), (math.cos(a) * (r + .95), math.sin(a) * (r + .95), (i + 1) * h / steps + 1.), .035, 'yellow', YELLOW, 4)
    for i in range(n):                                                         # a rail round the roof
        a, b = i / n * math.tau, (i + 1) / n * math.tau; k.tube((math.cos(a) * r * .98, math.sin(a) * r * .98, h + .95), (math.cos(b) * r * .98, math.sin(b) * r * .98, h + .95), .04, 'yellow', YELLOW, 4)
        if i % 2 == 0: k.tube((math.cos(a) * r * .98, math.sin(a) * r * .98, h), (math.cos(a) * r * .98, math.sin(a) * r * .98, h + .95), .04, 'yellow', YELLOW, 4)
    k.tube((r * .6, -r * 1.35, .55), (r * .6, -r * .6, .55), .28, 'rust', RUST); k.box((r * .6, -r * 1.3, .55), (.75, .3, .75), 'red', RED); return k.done(name)

def flare():
    k = Maker(); H = 27; k.box((0, 0, .25), (4.4, 4.4, .5), 'base', (.3, .28, .25)); k.tube((0, 0, 0), (0, 0, H), .34, 'steel', STEEL, 10); k.tube((0, 0, H), (0, 0, H + 1.5), .5, 'black', BLACK, 10, .62, caps=False)
    P = [(1.7, 1.7), (-1.7, 1.7), (-1.7, -1.7), (1.7, -1.7)]; at = lambda p, t: (p[0] * (1 - t * .72), p[1] * (1 - t * .72), t * (H - 1)); N = 7
    for i, p in enumerate(P):
        for s in range(N):
            q = P[(i + 1) % 4]; col = (('red', RED) if s % 2 else ('white', WHITE)); k.tube(at(p, s / N), at(p, (s + 1) / N), .11, *col, 5); k.tube(at(p, s / N), at(q, (s + 1) / N), .05, *col, 4); k.tube(at(p, (s + 1) / N), at(q, (s + 1) / N), .06, *col, 4)
    k.tube((0, 0, .8), (5.5, 0, .8), .3, 'rust', RUST); return k.done('Flare_Stack')

def pipeline():
    k = Maker()
    for y, r, n, c in ((-.5, .42, 'rust', RUST), (.5, .3, 'white', WHITE)):
        k.tube((-4, y, 1.05), (4, y, 1.05), r, n, c, 10)
        for x in (-3.95, 3.95): k.tube((x - .1, y, 1.05), (x + .1, y, 1.05), r * 1.28, 'steel', STEEL, 10)
    for x in (-2.4, 2.4):
        k.box((x, 0, .3), (.5, 2.1, .6), 'base', (.3, .28, .25))
        for y in (-.95, .95): k.box((x, y, .85), (.22, .16, 1.1), 'steel', STEEL)
    return k.done('Pipeline')

def wellhead():
    k = Maker(); k.box((0, 0, .18), (3.2, 3.2, .36), 'black', BLACK); k.tube((0, 0, 0), (0, 0, 1.5), .34, 'burnt', (.09, .05, .035), 10); k.tube((0, 0, 1.5), (0, 0, 1.75), .55, 'rust', RUST, 10, caps=False); k.tube((-1.1, 0, 1), (1.1, 0, 1), .18, 'burnt', (.09, .05, .035))
    for x in (-1.1, 1.1): k.tube((x - .08, 0, 1), (x + .08, 0, 1), .42, 'rust', RUST, 8)
    for a in range(5): k.tube((math.cos(a * 1.3) * 1.3, math.sin(a * 1.3) * 1.3, .1), (math.cos(a * 1.3 + .4) * 3.1, math.sin(a * 1.3 + .4) * 3.1, .35), .11, 'burnt', (.09, .05, .035), 5)
    return k.done('Well_Burst')

def mast():
    """A striped windsock for the airstrip."""
    k = Maker(); k.tube((0, 0, 0), (0, 0, 6), .09, 'white', WHITE, 6)
    for i in range(5): k.tube((.1 + i * .55, 0, 5.7 - i * .06), (.1 + (i + 1) * .55, 0, 5.7 - (i + 1) * .06), .42 - i * .05, 'orange' if i % 2 == 0 else 'white', (.75, .16, .02) if i % 2 == 0 else WHITE, 8, .37 - i * .05, caps=False)
    return k.done('Windsock')

def pumpjack():
    """Frame, walking beam (turns at the top of the frame), crank weights (turn on the gearbox), the arms between them and the rod in the well."""
    o = bpy.data.objects['Pumpjack']; s = o.matrix_world.to_scale(); S = 1.75; bm = bmesh.new(); bm.from_mesh(o.data); bm.transform(Matrix.Diagonal((*s, 1))); bm.faces.ensure_lookup_table(); seen = set(); isl = []
    for f in bm.faces:
        if f.index in seen: continue
        st = [f]; seen.add(f.index); got = []
        while st:
            g = st.pop(); got.append(g.index)
            for v in g.verts:
                for h in v.link_faces:
                    if h.index not in seen: seen.add(h.index); st.append(h)
        isl.append(got)
    bm.free(); made = []
    for name, ids, at in (('Pumpjack_Frame', (0, 5, 8, 10), (0, -.4, 0)), ('Pumpjack_Beam', (1,), (0, -1.25, 3.4)), ('Pumpjack_Crank', (3, 4, 6, 7), (0, 1.225, 1.49)), ('Pumpjack_Arms', (2,), (0, .7, 3.2)), ('Pumpjack_Rod', (9, 11), (0, -3.5, 4.5))):
        b = bmesh.new(); b.from_mesh(o.data); b.faces.ensure_lookup_table(); keep = {i for k in ids for i in isl[k]}; bmesh.ops.delete(b, geom=[f for f in b.faces if f.index not in keep], context='FACES'); b.transform(Matrix.Scale(S, 4) @ Matrix.Translation(-Vector(at)) @ Matrix.Diagonal((*s, 1)))
        if name == 'Pumpjack_Frame': bmesh.ops.bisect_plane(b, geom=b.verts[:] + b.edges[:] + b.faces[:], plane_co=(0, 0, -.4), plane_no=(0, 0, -1), clear_outer=True)
        me = bpy.data.meshes.new(name); b.to_mesh(me); b.free()
        for m in o.data.materials: me.materials.append(flat(m))
        q = bpy.data.objects.new('P_' + name, me); scene.collection.objects.link(q); made.append(q); print('PIECE', name, len(me.polygons))
    return made

objs = [tank('Oil_Tank', 7.5, 7.2, (.5, .05, .03)), tank('Oil_Tank_Small', 4.6, 6, (.03, .13, .3)), flare(), pipeline(), wellhead(), mast(), *pumpjack()]
for n in PIECES:
    if n not in bpy.data.objects: print('MISSING', n); continue
    g = gather(n)
    if not g: print('EMPTY', n); continue
    o = bring(g); o.name = 'P_' + n; objs.append(o)
for o in objs:
    while o.data.uv_layers: o.data.uv_layers.remove(o.data.uv_layers[0])
bpy.ops.object.select_all(action='DESELECT')
for o in objs: o.select_set(True)
bpy.context.view_layer.objects.active = objs[0]
bpy.ops.export_scene.gltf(filepath=os.path.join(out, 'desert.glb'), export_format='GLB', use_selection=True, use_active_scene=True, export_yup=True, export_apply=False, export_animations=False, export_normals=False, export_texcoords=False)
print('WROTE', len(objs))
