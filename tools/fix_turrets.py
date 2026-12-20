"""Puts every piece of a turret where it belongs: run it after export_modern.py or export_gulf.py has written its file.

blender -b --python tools/fix_turrets.py -- public/models/modern.glb public/models/gulf.glb

The export cuts a vehicle by where its faces are. That tore the sides off the Lancer's turret, took roof plates with the Badger's
launcher, left the Bastion's hatch and aerials hanging in the air, and bits of the Ranger's roof gun on its roof. Here the three parts are put together again and sorted piece
by piece: what hangs together stays together. Running it twice changes nothing. x is right, y is forward, z is up.
"""
import bpy, bmesh, math, sys
from mathutils import Vector, Matrix

def lancer(a, b):
    if b.z > 2.55 and a.z > 2.3 and b.y > 1: return 'Gun'
    return 'Turret' if a.y > -2.3 and b.y < .6 and a.z > 2.1 and b.z > 2.24 and abs(a.x + b.x) < .1 and b.x - a.x > 1 or a.z > 2.3 else 'Hull'
def badger(a, b):
    if a.z > 2.2 and b.z > 2.45 and b.x - a.x < 2: return 'Turret' if a.y > -1.8 and b.y < -.8 and b.z - a.z < .01 else 'Gun'
    return 'Turret' if a.y < -1.7 and b.y < -.7 and a.y > -1.9 and -.55 < a.x and b.x < .55 else 'Hull'
def bastion(a, b):
    m = (a + b) / 2
    if part_of[0] == 'Gun' and abs(m.x) < .6 and m.y < -1: return 'Radar'
    return 'Turret' if part_of[0] == 'Hull' and a.z > 1.7 and m.y < 1.3 else part_of[0]
# ring: the middle of what turns. trunnion: the middle of what tilts. The same numbers stand in src/war/motor.js.
JOBS = {'Lancer': (lancer, (0, -.915, 2.2), (0, .9, 2.55)), 'Badger': (badger, (0, -1.295, 1.95), (0, -1.295, 2.59)), 'Bastion': (bastion, (-.032, .266, 1.169), None)}
part_of = ['']; TILT = math.radians(18)

def pieces(me):
    """Faces that touch each other, by where their corners are."""
    up = {}; key = lambda v: tuple(round(c, 3) for c in v.co)
    def root(k):
        while up.setdefault(k, k) != k: up[k] = up[up[k]]; k = up[k]
        return k
    for p in me.polygons:
        ks = [root(key(me.vertices[i])) for i in p.vertices]
        for k in ks[1:]: up[root(k)] = root(ks[0])
    out = {}
    for p in me.polygons: out.setdefault(root(key(me.vertices[p.vertices[0]])), []).append(p.index)
    return list(out.values())
def cut(me, faces):
    keep = set(faces); bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.index not in keep], context='FACES'); n = bpy.data.meshes.new('cut'); bm.to_mesh(n); bm.free()
    for m in me.materials: n.materials.append(m)
    return n
def join(list_):
    obs = [bpy.data.objects.new('j', m) for m in list_]; bpy.ops.object.select_all(action='DESELECT')
    for o in obs: bpy.context.scene.collection.objects.link(o); o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.join(); o = bpy.context.view_layer.objects.active; me = o.data; bpy.data.objects.remove(o); return me

for path in sys.argv[sys.argv.index('--') + 1:]:
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=path); bpy.context.view_layer.update()
    for name, (rule, ring, trunnion) in JOBS.items():
        if f'{name}_Hull' not in bpy.data.objects: continue
        O = {p: bpy.data.objects[f'{name}_{p}'] for p in ('Hull', 'Turret', 'Gun')}; world = {}
        for p, o in O.items(): world[p] = o.data.copy(); world[p].transform(o.matrix_world)
        sets = world.items() if name == 'Bastion' else [('All', join([m.copy() for m in world.values()]))]; got = {}
        if name == 'Bastion' and O['Gun'].location.y < 0: print(name, 'is done already'); continue
        for p, me in list(sets):
            part_of[0] = p; to = {}
            for f in pieces(me):
                v = [me.vertices[i].co for k in f for i in me.polygons[k].vertices]; a = Vector([min(q[i] for q in v) for i in range(3)]); b = Vector([max(q[i] for q in v) for i in range(3)]); to.setdefault(rule(a, b), []).extend(f)
            for t, f in to.items(): got.setdefault(t, []).append(cut(me, f))
        if name == 'Bastion':
            # The export levelled the guns round a point far in front of them, and the radar with them: the radar goes back up, the guns back down into their mounts.
            P = O['Gun'].location.copy(); R = Matrix.Translation(P) @ Matrix.Rotation(TILT, 4, 'X') @ Matrix.Translation(-P)
            for m in got.pop('Radar'): m.transform(R); got['Turret'].append(m)
            c = Vector((P.x, -.61, 2.395)); trunnion = R @ c
            for m in got['Gun']: m.transform(Matrix.Translation(trunnion - c))
        for p, at in (('Hull', (0, 0, 0)), ('Turret', ring), ('Gun', trunnion)):
            me = join(got[p]); me.transform(Matrix.Translation(-Vector(at))); o = O[p]; o.data = me; o.rotation_mode = 'XYZ'; o.matrix_world = Matrix.Translation(Vector(at)); print(name, p, len(me.polygons), 'faces at', [round(q, 3) for q in at])
        print(name, 'muzzle', round(max(v.co.y for v in O['Gun'].data.vertices), 2))
    if 'Ranger_Top' in bpy.data.objects:                                              # the roof gun's skirt reaches down to its ring and stayed on the roof
        h, t = bpy.data.objects['Ranger_Hull'], bpy.data.objects['Ranger_Top']; C = t.matrix_world.translation; w = h.data.copy(); w.transform(h.matrix_world); skirt = []
        for f in w.polygons:
            v = [w.vertices[i].co for i in f.vertices]
            if all(math.hypot(q.x - C.x, q.y - C.y) < .75 for q in v) and max(q.z for q in v) > C.z + .3 and min(q.z for q in v) < C.z + .1: skirt.append(f.index)
        if skirt:
            top = t.data.copy(); top.transform(t.matrix_world); a = join([top, cut(w, skirt)]); a.transform(Matrix.Translation(-C)); m = Matrix.Translation(C); rest = cut(w, set(range(len(w.polygons))) - set(skirt)); t.data = a; t.matrix_world = m; h.data = rest; h.matrix_world = Matrix(); print('Ranger skirt', len(skirt))
    bpy.ops.object.select_all(action='SELECT'); bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_apply=False, export_materials='EXPORT')
