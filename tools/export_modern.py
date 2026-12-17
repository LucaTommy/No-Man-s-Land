"""The vehicles of the modern war, taken from the library and cut into the parts the game moves.

blender -b --python tools/export_modern.py -- <Vehicles folder> <output dir> [check]

Same layout as export_vehicles.py: x is right, y is forward, z is up, in metres, the middle of the wheels at x = y = 0, the
ground at z = 0. A vehicle is <Name>_Hull, <Name>_Turret (pivot in the turret ring), <Name>_Gun (pivot where it tilts), a gun on a
roof is <Name>_Top, and wheels <Name>_W... that share one mesh, the pivot on the axle. The library paints with pictures; here every
face gets the colour of the picture under it, so the game can paint it like everything else. Street cars come out whole: P_<Name>.
`check` also writes a picture of each vehicle with its parts in plain colours.
"""
import bpy, bmesh, math, os, sys
from mathutils import Vector, Matrix

src, out = sys.argv[sys.argv.index('--') + 1:][:2]; CHECK = 'check' in sys.argv

# name in the game: (library file, object, turn so the front is +y, parts) where a part says which faces go where, in the turned frame.
TANK = dict(file='Military', obj='Military_001', turn=math.pi / 2,
            turret=lambda c: c.z > 1.62 and -2.3 < c.y < 1.45, gun=lambda c: c.z > 1.62 and c.y >= 1.45 and abs(c.x) < .45,
            ring=(0, -.45, 1.58), trunnion=(0, 1.42, 1.98))
IFV = dict(file='Military', obj='Military_002', turn=math.pi / 2,
           turret=lambda c: c.z > 2.2 and -1.9 < c.y < 1.0 and abs(c.x) < 1.05, gun=lambda c: c.z > 2.3 and c.y >= 1.05 and abs(c.x) < .3,
           ring=(0, -.6, 2.2), trunnion=(0, .9, 2.55), strict=True)
SUV = dict(file='Military', obj='Military_006', turn=math.pi / 2, top=lambda c: c.z > 2.05 and abs(c.x) < .62, top_at='post')   # the pivot is found under the gun: the post it turns on
CARS = ['Car_019', 'Car_024', 'Car_029', 'Car_040']
VEHICLES = {'Kodiak': TANK, 'Lancer': IFV, 'Ranger': SUV}
# Aircraft: the nose is +x in the library; the middle of the box goes to the origin. A helicopter's rotor is cut off to spin.
AIR = {'Viper': dict(obj='Aircraft_015', fix=90), 'Krait': dict(obj='Aircraft_031'), 'Hornet': dict(obj='Aircraft_020', rotor=.35, fix=180),
       'Falcon': dict(obj='Aircraft_010'), 'Wraith': dict(obj='Aircraft_018', fix=-60), 'Wasp': dict(obj='Aircraft_030', rotor=.3, fix=180, blades=(1.15, 6.4), hub=(0, 1.25))}     # the Wasp's tail fin is as high as its hub: the hub is given   # fix: what the search above gets wrong, checked by eye

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
def load(file, names):
    with bpy.data.libraries.load(os.path.join(src, file + '.blend'), link=False) as (a, b): b.objects = [n for n in a.objects if any(n == x or n.startswith(x + '_') for x in names)]
    for o in b.objects: scene.collection.objects.link(o)
    return {o.name: o for o in b.objects}
objs = {}; objs.update(load('Military', [v['obj'] for v in VEHICLES.values()])); objs.update(load('Cars', CARS)); objs.update(load('Aircraft', [v['obj'] for v in AIR.values()])); RED = [False]; bpy.context.view_layer.update()

# --- colours ---------------------------------------------------------------------------------------------------------------
PIX = {}
def picture(m):
    """The picture that gives a material its colour: the one wired into Base Color, else any."""
    if not m or not m.node_tree: return None
    pr = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None); seen = []
    def up(sock):
        for l in sock.links:
            n = l.from_node
            if n.type == 'TEX_IMAGE' and n.image: return n.image
            for i in n.inputs:
                r = up(i)
                if r: return r
    img = up(pr.inputs['Base Color']) if pr else None
    img = img or next((n.image for n in m.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image), None)
    if img and img.name not in PIX: PIX[img.name] = (img.size[0], img.size[1], list(img.pixels[:]))
    return img
lin = lambda c: c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
MATS = {}
def colour_mat(rgb):
    key = tuple(round(lin(c) * 40) / 40 for c in rgb)
    if key not in MATS:
        m = bpy.data.materials.new('c_%02d%02d%02d' % tuple(int(k * 40) for k in key)); m.diffuse_color = (*key, 1)
        m.use_nodes = True; p = m.node_tree.nodes.get('Principled BSDF'); p.inputs['Base Color'].default_value = (*key, 1); MATS[key] = m
    return MATS[key]
def sample(img, uv):
    w, h, px = PIX[img.name]; x = int((uv[0] % 1) * w) % w; y = int((uv[1] % 1) * h) % h; i = (y * w + x) * 4; return px[i:i + 3]

def baked(o, M):
    """A copy of the mesh in the turned frame, every face in a plain colour."""
    me = o.data.copy(); me.transform(M @ o.matrix_world); uvl = me.uv_layers.active.data if me.uv_layers.active else None; slots = [s.material for s in o.material_slots]
    new = []; idx = {}; pick = []
    for p in me.polygons:
        img = picture(slots[p.material_index]) if slots else None
        if img and uvl:
            us = [uvl[li].uv for li in p.loop_indices]; cu = sum((Vector(u) for u in us), Vector((0, 0))) / len(us); pts = [cu] + [cu.lerp(Vector(u), .55) for u in us]
            cs = [sample(img, q) for q in pts]; rgb = [sum(c[k] for c in cs) / len(cs) for k in range(3)]
        else: rgb = (.3, .3, .3)
        if RED[0] and rgb[0] > rgb[1] * 1.6 and rgb[0] > rgb[2] * 1.6 and rgb[0] > .3: rgb = (.2, .2, .19)        # a red show paint becomes a war one
        if rgb[1] > rgb[0] * 1.08 and rgb[1] > rgb[2] * 1.08 and rgb[1] > .12: rgb = (.31, .35, .21)      # the library's grainy camouflage: one flat paint instead
        m = colour_mat(rgb)
        if m.name not in idx: idx[m.name] = len(new); new.append(m)
        pick.append(idx[m.name])
    me.materials.clear()
    for m in new: me.materials.append(m)
    me.polygons.foreach_set('material_index', pick); me.update(); return me

def split(me, test, strict=False):
    """Faces for which `test(centre)` holds, as a mesh of their own; the rest stay. `strict`: every corner must pass, so a big roof plate stays."""
    bm = bmesh.new(); bm.from_mesh(me); keep = bmesh.new(); keep.from_mesh(me)
    ok = (lambda f: all(test(v.co) for v in f.verts)) if strict else (lambda f: test(f.calc_center_median()))
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not ok(f)], context='FACES')
    bmesh.ops.delete(keep, geom=[f for f in keep.faces if ok(f)], context='FACES')
    a = bpy.data.meshes.new(me.name + '_part'); bm.to_mesh(a); bm.free(); keep.to_mesh(me); keep.free()
    for m in me.materials: a.materials.append(m)
    return a

DONE = []
def joined(a, b):
    """Mesh b added into mesh a (same materials, in order)."""
    bm = bmesh.new(); bm.from_mesh(a); n = len(a.materials); idx = {i: i for i in range(len(b.materials))}
    for i, m in enumerate(b.materials):
        if m.name in [x.name for x in a.materials]: idx[i] = [x.name for x in a.materials].index(m.name)
        else: a.materials.append(m); idx[i] = len(a.materials) - 1
    t = bmesh.new(); t.from_mesh(b)
    for f in t.faces: f.material_index = idx.get(f.material_index, 0)
    t.to_mesh(b); t.free(); bm.from_mesh(b); bm.to_mesh(a); bm.free(); return a

def put(name, me, at=(0, 0, 0)):
    me = me.copy(); me.transform(Matrix.Translation(-Vector(at))); o = bpy.data.objects.new(name, me); o.location = at; scene.collection.objects.link(o); DONE.append(o); return o

for name, V in VEHICLES.items():
    body = objs[V['obj']]; wheels = [o for o in objs.values() if o.parent == body]
    turn = Matrix.Rotation(V['turn'], 4, 'Z'); centre = lambda o: sum((o.matrix_world @ Vector(c) for c in o.bound_box), Vector()) / 8; pts = [turn @ centre(o) for o in wheels]
    mid = Vector(((min(p.x for p in pts) + max(p.x for p in pts)) / 2, (min(p.y for p in pts) + max(p.y for p in pts)) / 2, 0)); M = Matrix.Translation(-mid) @ turn
    me = baked(body, M); print('VEHICLE', name, 'wheels at', sorted({(round((M @ centre(o)).y, 1)) for o in wheels}), 'colours', sorted({m.name for m in me.materials}))
    st = V.get('strict', False)
    if 'gun' in V: gun = split(me, V['gun']); put(f'{name}_Gun', gun, V['trunnion'])       # by the middle of each face: a long barrel face reaches back into the turret
    if 'turret' in V: tur = split(me, V['turret'], st); put(f'{name}_Turret', tur, V['ring'])
    if 'top' in V:
        top = split(me, V['top']); at = V['top_at']
        if at == 'post': lo = min(v.co.z for v in top.vertices); ps = [v.co for v in top.vertices if v.co.z < lo + .12]; at = (sum(p.x for p in ps) / len(ps), sum(p.y for p in ps) / len(ps), lo); print('TOP AT', [round(a, 2) for a in at])
        put(f'{name}_Top', top, at)
    put(f'{name}_Hull', me)
    w0 = min(wheels, key=lambda o: o.name); c0 = M @ centre(w0); wm = baked(w0, Matrix.Translation(-c0) @ M); r = max(v.co.z for v in wm.vertices)
    print('WHEEL', name, 'radius', round(r, 3))
    for i, o in enumerate(sorted(wheels, key=lambda o: o.name)):
        p = M @ centre(o); kind = 'W' if name == 'Kodiak' else 'WF' if p.y > .3 else 'WB'
        w = bpy.data.objects.new(f'{name}_{kind}{i}_{1 if p.x > 0 else -1}', wm); w.location = p
        if p.x < 0: w.rotation_euler.z = math.pi
        scene.collection.objects.link(w); DONE.append(w)

def straight(vs):
    """The turn that puts the plane's line of symmetry on y, nose forward: mirror it and see where it fits itself best."""
    from mathutils import kdtree
    c = sum(vs, Vector()) / len(vs); P = [Vector((v.x - c.x, v.y - c.y, v.z)) for v in vs]; T = kdtree.KDTree(len(P))
    for i, p in enumerate(P): T.insert(p, i)
    T.balance(); few = P[::max(1, len(P) // 500)]
    def miss(a):
        u = Vector((math.cos(a), math.sin(a), 0)); return sum(T.find(2 * p.dot(u) * u - p + Vector((0, 0, 2 * p.z)) * 0 + Vector((0, 0, 0)) if False else Vector((2 * p.dot(u) * u.x - p.x, 2 * p.dot(u) * u.y - p.y, p.z)))[2] for p in few)
    best = min((math.radians(d) for d in range(0, 180)), key=miss); best = min((best + math.radians(d / 10) for d in range(-10, 11)), key=miss)
    u = Vector((math.cos(best), math.sin(best), 0)); ends = sorted(P, key=lambda p: p.dot(u)); lo, hi = ends[0].dot(u), ends[-1].dot(u)
    width = lambda e: max(abs(p.x * -u.y + p.y * u.x) for p in P if abs(p.dot(u) - e) < 1.2)
    if width(lo) < width(hi): best += math.pi                                                    # the narrow end is the nose
    return math.pi / 2 - best

def level(vs):
    """Some are banked in the library: the roll that makes left and right mirror each other."""
    from mathutils import kdtree
    c = sum(vs, Vector()) / len(vs); best = (1e9, 0)
    for d in range(-40, 41):
        r = Matrix.Rotation(math.radians(d / 1), 3, 'Y'); P = [r @ (v - c) for v in vs]; T = kdtree.KDTree(len(P))
        for i, p in enumerate(P): T.insert(p, i)
        T.balance(); m = sum(T.find(Vector((-p.x, p.y, p.z)))[2] for p in P[::max(1, len(P) // 400)]); best = min(best, (m, math.radians(d)))
    return best[1]

for name, A in AIR.items():
    o = objs[A['obj']]; vs = [v.co.copy() for v in o.data.vertices]; q = straight(vs) + math.radians(A.get('fix', 0)); R = Matrix.Rotation(q, 4, 'Z'); vs = [R @ v for v in vs]
    lv = level(vs); R = Matrix.Rotation(lv, 4, 'Y') @ R; vs = [Matrix.Rotation(lv, 4, 'Y') @ v for v in vs]; print('AIR LEVEL', name, round(math.degrees(lv), 1))
    mid = Vector([(min(v[k] for v in vs) + max(v[k] for v in vs)) / 2 for k in range(3)]); print('AIR TURN', name, round(math.degrees(q), 1))
    M = Matrix.Translation(-mid) @ R @ o.matrix_world.inverted()       # the plane's own frame, nose to +y
    RED[0] = A.get('red', False); me = baked(o, M); RED[0] = False; print('AIR', name, [round(max(v.co[k] for v in me.vertices) - min(v.co[k] for v in me.vertices), 1) for k in range(3)])
    if 'rotor' in A:
        top = max(v.co.z for v in me.vertices); H = A.get('hub'); ro = split(me, lambda c: c.z > top - A['rotor'] and (not H or math.hypot(c.x - H[0], c.y - H[1]) < 1.2), True); vs = [v.co for v in ro.vertices]
        c = Vector(((min(v.x for v in vs) + max(v.x for v in vs)) / 2, (min(v.y for v in vs) + max(v.y for v in vs)) / 2, 0))
        for i in range(4000):                                     # the blade tips sit on one circle: its middle is the hub, not the middle of the box
            far = max(vs, key=lambda v: (v.x - c.x) ** 2 + (v.y - c.y) ** 2); c.x += (far.x - c.x) / (i + 2); c.y += (far.y - c.y) / (i + 2)
        print('ROTOR BOX', name, [round((min(v.x for v in vs) + max(v.x for v in vs)) / 2, 2), round((min(v.y for v in vs) + max(v.y for v in vs)) / 2, 2)])
        hub = (H[0], H[1], min(v.z for v in vs)) if H else (c.x, c.y, min(v.z for v in vs)); print('ROTOR', name, [round(h, 2) for h in hub], 'radius', round(max(Vector((v.x - hub[0], v.y - hub[1])).length for v in vs), 2))
        if 'blades' in A:                                          # the blades sit lower than the cap: take them too, but nothing past their reach (the tail fin)
            zb, rb = A['blades']; fin = lambda c: abs(c.x - hub[0]) < 1.9 and abs(c.y - hub[1]) > 3.6       # straight back along the boom: the tail fin, not a blade
            bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table(); seen = set(); pick = set()
            for f in bm.faces:                                           # whole pieces: a blade is one piece, high up, reaching far from the hub
                if f.index in seen: continue
                isle, todo = [], [f]; seen.add(f.index)
                while todo:
                    g = todo.pop(); isle.append(g)
                    for e in g.edges:
                        for h in e.link_faces:
                            if h.index not in seen: seen.add(h.index); todo.append(h)
                vz = [v.co.z for g in isle for v in g.verts]; dd = [math.hypot(v.co.x - hub[0], v.co.y - hub[1]) for g in isle for v in g.verts]
                c = sum((g.calc_center_median() for g in isle), Vector()) / len(isle)
                if min(vz) > zb and max(dd) > 2.5 and max(dd) < rb and not fin(c): pick.update(g.index for g in isle)
            bm.free(); keyset = pick; pos = {}
            for p in me.polygons: pos[tuple(round(x, 5) for x in p.center)] = p.index in keyset
            bl = split(me, lambda c: pos.get(tuple(round(x, 5) for x in c), False), False); ro = joined(ro, bl)
            ro2 = split(ro, lambda c: fin(c), False); me = joined(me, ro2); vs = [v.co for v in ro.vertices]; print('BLADES', name, len(ro.polygons), 'radius', round(max(math.hypot(v.x - hub[0], v.y - hub[1]) for v in vs), 2))
        put(f'{name}_Rotor', ro, hub)
    put(f'{name}_Hull', me)

# The anti-aircraft tank comes from its own file (the user's, outside the library): a rigged glTF, its parts hang from bones.
AA = os.path.join(os.path.dirname(os.path.dirname(src.rstrip('/\\'))), 'low-poly-flakpanzer-gepard', 'source', 'model.gltf')
if os.path.exists(AA):
    before = set(scene.objects); bpy.ops.import_scene.gltf(filepath=AA); new = [o for o in scene.objects if o not in before]; bpy.context.view_layer.update()
    chain = lambda o: [o.name] + (chain(o.parent) if o.parent else []); bone = {o.name: o for o in new}
    def group(o):
        c = chain(o)
        if 'bone10' in c or 'bone11' in c: return 'Gun'
        if 'bone9' in c or any(n in c for n in ('bone2', 'bone3', 'bone4')): return 'Turret'
        return 'Hull'
    meshes = [o for o in new if o.type == 'MESH']; pts = [o.matrix_world @ Vector(c) for o in meshes for c in o.bound_box]
    mid = Vector(((min(p.x for p in pts) + max(p.x for p in pts)) / 2, (min(p.y for p in pts) + max(p.y for p in pts)) / 2, min(p.z for p in pts)))
    M = Matrix.Scale(0.85, 4) @ Matrix.Translation(-mid); box = lambda obs: [M @ (o.matrix_world @ Vector(c)) for o in obs for c in o.bound_box]
    tp = box([o for o in meshes if group(o) == 'Turret']); ring = Vector(((min(p.x for p in tp) + max(p.x for p in tp)) / 2, (min(p.y for p in tp) + max(p.y for p in tp)) / 2, min(p.z for p in tp)))
    gm = [o for o in meshes if group(o) == 'Gun']; pods = box([o for o in gm if o.dimensions.y < 2.5 and o.dimensions.z > 0.8]); tr = Vector(((min(p.x for p in pods) + max(p.x for p in pods)) / 2, (min(p.y for p in pods) + max(p.y for p in pods)) / 2, (min(p.z for p in pods) + max(p.z for p in pods)) / 2)); bar = max(gm, key=lambda o: o.dimensions.length * (o.matrix_world @ Vector(o.bound_box[6])).y)
    pv = [M @ (bar.matrix_world @ v.co) for v in bar.data.vertices]; far = max(pv, key=lambda p: p.y); near_ = min(pv, key=lambda p: p.y); tilt = math.atan2(far.z - near_.z, far.y - near_.y); print('AA ring', [round(v, 2) for v in ring], 'trunnion', [round(v, 2) for v in tr], 'gun raised', round(math.degrees(tilt), 1))
    for part in ('Hull', 'Turret', 'Gun'):
        obs = []
        for o in meshes:
            if group(o) != part: continue
            me = baked(o, M)
            if part == 'Gun': me.transform(Matrix.Translation(tr) @ Matrix.Rotation(-tilt, 4, 'X') @ Matrix.Translation(-tr))      # level the guns: the game raises them
            t = bpy.data.objects.new('tmp', me); scene.collection.objects.link(t); obs.append(t)
        bpy.ops.object.select_all(action='DESELECT')
        for t in obs: t.select_set(True)
        bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.join(); j = bpy.context.view_layer.objects.active; at = {'Hull': Vector(), 'Turret': ring, 'Gun': tr}[part]
        j.data.transform(Matrix.Translation(-at)); j.location = at; j.name = f'Bastion_{part}'; DONE.append(j)
    gun = next(o for o in DONE if o.name == 'Bastion_Gun'); print('AA gun reach', round(max(v.co.y for v in gun.data.vertices), 2), 'size', [round(d, 2) for d in next(o for o in DONE if o.name == 'Bastion_Hull').dimensions])

for n in CARS:
    body = objs[n]; turn = Matrix.Rotation(math.pi / 2, 4, 'Z'); parts = [body] + [o for o in objs.values() if o.parent == body]
    mn = [min((turn @ (o.matrix_world @ Vector(c)))[k] for o in parts for c in o.bound_box) for k in range(3)]; mx = [max((turn @ (o.matrix_world @ Vector(c)))[k] for o in parts for c in o.bound_box) for k in range(3)]
    M = Matrix.Translation(Vector((-(mn[0] + mx[0]) / 2, -(mn[1] + mx[1]) / 2, -mn[2]))) @ turn
    obs = []
    for o in parts: t = bpy.data.objects.new('tmp', baked(o, M)); scene.collection.objects.link(t); obs.append(t)
    bpy.ops.object.select_all(action='DESELECT')
    for t in obs: t.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.join(); j = bpy.context.view_layer.objects.active; j.name = 'P_' + n.replace('Car_', 'Car_City_'); DONE.append(j)

for o in list(scene.collection.objects):
    if o not in DONE: bpy.data.objects.remove(o)

if CHECK:
    scene.render.engine = 'BLENDER_WORKBENCH'; scene.display.shading.light = 'STUDIO'; scene.display.shading.color_type = 'MATERIAL'; scene.render.resolution_x = 1600; scene.render.resolution_y = 700
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); cam.data.type = 'ORTHO'; cam.data.ortho_scale = 46; scene.collection.objects.link(cam); scene.camera = cam
    x = -18
    for name in VEHICLES:
        for o in DONE:
            if o.name.startswith(name + '_'): o.location.x += x
        x += 11
    cars = [o for o in DONE if o.name.startswith('P_')]
    for i, o in enumerate(cars): o.location = (-18 + i * 7, 9, 0)
    cam.location = (-6, -38, 26); cam.rotation_euler = (math.radians(58), 0, 0); scene.render.filepath = os.path.join(out, 'modern_check.png'); bpy.ops.render.render(write_still=True)
    sys.exit()

bpy.ops.object.select_all(action='DESELECT')
for o in DONE: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=os.path.join(out, 'modern.glb'), export_format='GLB', use_selection=True, export_yup=True, export_apply=False, export_materials='EXPORT')
print('WROTE', len(DONE), 'objects')
