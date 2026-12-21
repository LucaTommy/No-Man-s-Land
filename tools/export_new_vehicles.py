"""Turns the vehicles in Assets/New vehicles (SIpriv, CC BY 4.0; Tanks/*: CC0) into the game's format: <Name>_Hull, _Turret, _Gun, _Rotor, _Gear ... each
with its pivot where it turns, front to -Z, real size, flat colours, one mesh per part. Triangles are not reduced: that tore thin parts (rocket pods, fins) into spikes, and only a few vehicles are on the field at once.

blender -b --python tools/export_new_vehicles.py -- <folder> <preview folder> [Name ...]
"""
import bpy, bmesh, sys, os, math, colorsys
from mathutils import Vector, Matrix
A = sys.argv[sys.argv.index('--') + 1:]; SRC, PRE, ONLY = A[0], A[1], A[2:]
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'public', 'models', 'rigged'); os.makedirs(OUT, exist_ok=True)
side = lambda c, m: 'TrackR' if c.x > m.x else 'TrackL'
def main_guns(c, m): return ('T3' if c.z < 1.65 else 'T2') if c.y < -5 else ('T0' if c.z < 1.65 else 'T1')
# name: file, kind (g ground, a air, s sea), scale, triangles, {group: part}. The nearest named group above a piece decides; '-' drops it; a function
# keep / drop: see-through stickers that stay as pictures (part _Decals) or go (real insignia).
# A function gets the middle of each loose piece. Parts left out are the hull. hub: where a part turns, in the file's own metres.
V = {
    'Bradley': ('M3a3 Bradley.glb', 'g', 1.1, 15000, {'bone11_169': 'Turret', 'bone28_163': 'Gun', 'bone31_168': 'Gun', 'bone9_47': side, 'bone_23': side, 'bone52_278': '-', 'bone63_296': '-', 'bone61_298': '-'}, {}),
    'T62': ('T-62.glb', 'g', .84, 14000, {'bone37_130': 'Turret', 'bone39_95': 'Gun', 'bone38_91': 'Gun', 'bone46_135': 'Turret', 'bone48_140': 'Turret', 'bone47_138': 'Turret', 'bone52_154': 'Turret', 'bone_34': side}, {}),
    'Vickers': ('Vickers MBT Mk7.glb', 'g', .8, 14000, {'bone9_80': lambda c, m: 'Gun' if c.y > 3.5 else 'Turret', 'bone26_121': 'Turret', 'bone16_104': lambda c, m: 'Turret' if c.z > 1.95 else 'Hull', 'bone_22': side, 'bone5_44': side}, {'aim': 1}),
    'Btr82': ('BTR 82.glb', 'g', .68, 14000, {'bone27_180': 'Turret', 'bone28_172': 'Gun', **{b: 'Wheel' for b in ('bone43_233', 'bone44_235', 'bone45_238', 'bone46_241', 'bone47_244')}}, {}),
    'Warthog': ('A-10 Warthog.glb', 'a', .8, 11000, {'bone15_66': 'Gear', 'bone12_54': 'Gear', 'bone19_69': 'Gear', 'bone11_43': 'Gear', 'bone9_40': 'Gun', 'bone29_102': 'Stores', 'bone33_118': 'Stores', 'bone32_125': 'Stores', 'bone34_130': 'Stores'}, {'keep': ('Image_7', 'Image_8'), 'drop': ('Image_9',)}),
    'Su30': ('SU-30.glb', 'a', 4.32, 12000, {'group_13': 'Gear', 'group19_63': 'Gear', 'group22_68': 'Gear', 'bone15_83': 'Stores'}, {'drop': ('Image_8',)}),
    'Ac130': ('AC-130.glb', 'a', 2.08, 12000, {'Object_10': 'Gun', 'group19_25': 'Gear', 'group21_37': 'Gear', 'cylinder_selection2_44': 'Gear', 'cylinder_selection_35': 'Gear'}, {'props': 1}),
    'Blackhawk': ('UH-60 Black hawk.glb', 'a', 1.035, 13000, {'group2_21': 'Rotor', 'group3_30': 'TailRotor', 'group42_73': 'Stores', 'group29_54': 'Stores'}, {}),
    'Ka52': ('Ka-52.glb', 'a', 1.57, 13000, {'bone20_42': 'Rotor', 'bone24_47': 'Rotor2', 'bone40_22': 'Gear', 'bone34_28': 'Gear', 'bone37_32': 'Gear', 'Object_20': 'Gun', 'bone3_89': 'Stores'}, {'hub': {'Rotor': (0, -1.12), 'Rotor2': (0, -1.12)}, 'drop': ('Image_12',)}),
    'Wyvern': ('X-02 Strike wyvern.glb', 'a', 3.6, 9000, {'bone23_86': 'Gear', 'bone21_46': 'Stores', 'bone22_50': 'Stores'}, {}),
    'Bismarck': ('Kms Bismarck.glb', 's', 1.85, 20000, {'bone62_271': main_guns}, {}),
    'TypeXXI': ('Type XXI Submarine.glb', 's', 1.55, 7000, {'bone16_65': '-', 'bone18_68': '-', 'bone12_41': 'PropR', 'bone11_46': 'PropL', 'bone7_25': 'Mast'}, {}),
    'Leichttraktor': ('Tanks/Leichttraktor/Leichttraktor.blend', 'g', 1, 12000, {'Turret': 'Turret', 'TracksLeft': 'TrackR', 'TracksRight': 'TrackL'}, {'back': 1, 'long': 1}),
    'Panzer3': ('Tanks/Pz-III-J/Pz-III-J.blend', 'g', 1, 12000, {'Turret': 'Turret', 'TracksLeft': 'TrackR', 'TracksRight': 'TrackL'}, {'back': 1, 'long': 1}),
    'TigerVI': ('Tanks/Pz-VI-Tiger/Pz-VI Tiger.blend', 'g', 1, 12000, {'Turret': 'Turret', 'TracksLeft': 'TrackR', 'TracksRight': 'TrackL'}, {'back': 1, 'long': 1}),
}
PIX = {}


def picture(m):
    n = m and m.node_tree and next((x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'), None)
    def up(s):
        for l in s.links:
            if l.from_node.type == 'TEX_IMAGE' and l.from_node.image: return l.from_node.image
            for i in l.from_node.inputs:
                r = up(i)
                if r: return r
    img = (up(n.inputs['Base Color']) if n else None) or (m and m.node_tree and next((x.image for x in m.node_tree.nodes if x.type == 'TEX_IMAGE' and x.image), None))
    if img and img.name not in PIX and img.size[0]: PIX[img.name] = (*img.size, list(img.pixels[:]))
    return (img, None) if img and img.name in PIX else (None, tuple(n.inputs['Base Color'].default_value[:3]) if n else (.2, .2, .2))
lin = lambda c: c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
srgb = lambda c: 12.92 * c if c <= .0031308 else 1.055 * c ** (1 / 2.4) - .055
def tone(img, us):
    w, h, px = PIX[img.name]; mid = [sum(u[k] for u in us) / len(us) for k in (0, 1)]; t = [0, 0, 0]; n = 0
    for u in [mid] + [[mid[k] + (u[k] - mid[k]) * f for k in (0, 1)] for u in us for f in (.35, .75)]:
        i = (int((u[1] % 1) * h) % h * w + int((u[0] % 1) * w) % w) * 4
        if px[i + 3] > .3: t = [t[k] + px[i + k] for k in range(3)]; n += 1
    return tuple(c / n for c in t) if n else None


def pieces(F, n):
    up = list(range(n))
    def f(i):
        while up[i] != i: up[i] = up[up[i]]; i = up[i]
        return i
    for p in F:
        a = f(p[0])
        for q in p[1:]: up[f(q)] = a
    d = {}
    for i, p in enumerate(F): d.setdefault(f(p[0]), []).append(i)
    return list(d.values())
box = lambda P: (Vector([min(p[k] for p in P) for k in range(3)]), Vector([max(p[k] for p in P) for k in range(3)]))


def build(name):
    f, kind, k, tris, rule, opt = V[name]; f = os.path.join(SRC, f); PIX.clear()
    if f.endswith('.glb'): bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f)
    else: bpy.ops.wm.open_mainfile(filepath=f)
    if bpy.context.scene.animation_data or bpy.data.actions: bpy.context.scene.frame_set(0)
    bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); bags = {}; R = Matrix.Rotation(math.pi, 4, 'Z') if opt.get('back') else Matrix()
    M = [o for o in bpy.data.objects if o.type == 'MESH' and o.data.vertices and not o.name.startswith('Icosphere')]
    decals = []
    def of(o):
        while o:
            for key in (o.name, o.name.split('.')[0]):
                if key in rule: return rule[key]
            o = o.parent
        return 'Hull'
    lo, hi = box([o.matrix_world @ v.co for o in M if of(o) != '-' for v in o.data.vertices]); mid = (lo + hi) / 2
    for o in M:
        r = of(o)
        if r == '-': continue
        me = o.evaluated_get(dg).to_mesh() or o.data; W = R @ o.matrix_world; flip = W.determinant() < 0; co = [W @ v.co for v in me.vertices]; uv = me.uv_layers.active.data if me.uv_layers.active else None; mats = [picture(s.material) for s in o.material_slots] or [(None, (.2, .2, .2))]
        key = {}; ids = [key.setdefault(tuple(round(x, 4) for x in c), len(key)) for c in co]; F = []; C = []; pts = list(key)
        for p in me.polygons:
            img, rgb = mats[min(p.material_index, len(mats) - 1)]
            if img and img.name in opt.get('drop', ()): continue
            if img and img.name in opt.get('keep', ()): decals.append((img.name, [(co[me.loops[li].vertex_index], tuple(uv[li].uv)) for li in p.loop_indices][::-1 if flip else 1])); continue
            if img: rgb = tone(img, [uv[li].uv for li in p.loop_indices]) if uv else (.3, .3, .3)
            else: rgb = tuple(srgb(c) for c in rgb)
            q = list(dict.fromkeys(ids[i] for i in p.vertices))
            if rgb is None or len(q) < 3: continue
            F.append(q[::-1] if flip else q); C.append(rgb)
        if callable(r) or r in ('Turret', 'Hull', 'Wheel'):
            for pc in pieces(F, len(pts)):
                P = [Vector(pts[i]) for fi in pc for i in F[fi]]; a, b = box(P); c = (a + b) / 2; n = r(c, mid) if callable(r) else r; d = b - a
                if n == 'Turret' and opt.get('long') and d.y > 1.0 and d.y > 3.2 * max(d.x, d.z): n = 'Gun'
                if n == 'Hull' and opt.get('props') and 2 < abs(c.x) < 6.5 and d.y < .7 and max(d.x, d.z) < 2.2 and c.y > .2 and c.z > 1: n = f'Prop{sorted(range(4), key=lambda i: abs((-5.5, -2.95, 2.95, 5.5)[i] - c.x))[0]}'
                if n == 'Wheel': n = f'W{round(c.y, 0):.0f}_{1 if c.x > mid.x else -1}'
                bags.setdefault(n, []).append((pts, [F[i] for i in pc], [C[i] for i in pc]))
        else: bags.setdefault(r, []).append((pts, F, C))
    parts = {}
    for n, L in bags.items():
        key, F, C = {}, [], []
        for pts, f_, c_ in L:
            for q, c in zip(f_, c_): F.append([key.setdefault(pts[i], len(key)) for i in q]); C.append(c)
        parts[n] = ([Vector(p) for p in key], F, C)
    # A turret that was left turned aside looks straight ahead.
    if opt.get('aim') and 'Gun' in parts:
        P = parts['Gun'][0]; t = max(p.y for p in P); s = min(p.y for p in P); av = lambda Q: sum(Q, Vector()) / len(Q); a, b = av([p for p in P if p.y > t - .3]), av([p for p in P if p.y < s + 1]); ang = math.atan2(b.x - a.x, a.y - b.y); hl, hh = box(parts['Hull'][0]); tl, th = box(parts['Turret'][0]); c = Vector(((hl.x + hh.x) / 2, (tl.y + th.y) / 2, 0)); T = Matrix.Translation(c) @ Matrix.Rotation(-ang, 4, 'Z') @ Matrix.Translation(-c); print('  turned', round(math.degrees(ang), 1))
        for n in ('Turret', 'Gun'): parts[n] = ([T @ p for p in parts[n][0]], *parts[n][1:])
    if kind == 'g': al, ah = box([p for n in parts if n[0] == 'W' or n.startswith('Track') for p in parts[n][0]]); O = Vector(((al.x + ah.x) / 2, (al.y + ah.y) / 2, al.z))
    else: al, ah = box(parts['Hull'][0]); O = (al + ah) / 2
    if kind == 's': O.z = 0
    if name in ('Bismarck', 'Warthog', 'Su30', 'Ac130', 'Blackhawk', 'Ka52', 'Wyvern', 'TypeXXI'): O.x = 0
    # Few flat colours: the most used ones stay, the rest go to the nearest.
    use = {}
    for P, F, C in parts.values():
        for q, c in zip(F, C):
            K = tuple(round(x * 14) / 14 for x in c); w = sum(((P[q[i]] - P[q[0]]).cross(P[q[i + 1]] - P[q[0]])).length for i in range(1, len(q) - 1)); u = use.setdefault(K, [0, 0, 0, 0]); u[0] += w; u[1] += w * c[0]; u[2] += w * c[1]; u[3] += w * c[2]
    pal = []; tones = [tuple(x / max(1e-9, u[0]) for x in u[1:]) for u in sorted(use.values(), key=lambda u: -u[0])]
    # Real insignia go: red, bright yellow and (on the old tanks) white patches take the main paint.
    mark = lambda c: (c[0] > .3 and c[0] > 1.9 * max(c[1], c[2])) or (c[0] > .4 and c[1] > .3 and c[2] < .35 * c[0]) or (opt.get('back') and min(c) > .42)
    if kind != 's': fix = lambda c: tones[0] if mark(c) else c; parts = {n: (P, F, [fix(c) for c in C]) for n, (P, F, C) in parts.items()}; tones = [c for c in tones if not mark(c)]
    if opt.get('back'):
        print('  tones', [tuple(round(x, 3) for x in c) for c in tones[:5]]); parts = {n: (P, F, [tones[0] if n in ('Hull', 'Turret') and max(c) < .75 * max(tones[0]) else c for c in C]) for n, (P, F, C) in parts.items()}       # the black of the crosses
    for c in tones:
        if len(pal) < 9 and all(math.dist(c, q) > .11 for q in pal): pal.append(c)
    pics = {}
    for n in {d[0] for d in decals}: im = bpy.data.images[n]; pics[n] = os.path.join(PRE, f'decal_{name}_{n}.png').replace('\\', '/'); im.filepath_raw = pics[n]; im.file_format = 'PNG'; im.save()
    bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; mats = []
    for c in pal:
        m = bpy.data.materials.new('c_' + ''.join('%02x' % int(x * 255) for x in c)); L = tuple(lin(x) for x in c); m.diffuse_color = (*L, 1); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*L, 1); b.inputs['Roughness'].default_value = .8; mats.append(m)
    obs = []; todo = []
    for n, (P, F, C) in parts.items():
        me = bpy.data.meshes.new(n); me.from_pydata([(p - O) * k for p in P], [], F)
        for m in mats: me.materials.append(m)
        me.polygons.foreach_set('material_index', [min(range(len(pal)), key=lambda i: math.dist(pal[i], c)) for c in C]) if len(me.polygons) == len(C) else None
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(2), use_dissolve_boundaries=False, verts=bm.verts, edges=bm.edges, delimit={'MATERIAL'}); bmesh.ops.triangulate(bm, faces=bm.faces); bm.to_mesh(me); bm.free(); todo.append((n, me))
    total = sum(len(m.polygons) for _, m in todo); stat = []
    for n, me in todo:
        t0 = len(me.polygons); o = bpy.data.objects.new(f'{name}_{n}', me); S.collection.objects.link(o)
        me.uv_layers.new(name='UVMap'); me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(30)); a, b = box([v.co for v in me.vertices]); c = (a + b) / 2; hub = opt.get('hub', {}).get(n)
        if n in ('Hull', 'Gear', 'Stores') or n.startswith('Track'): c = Vector()
        elif hub: c.x, c.y = (hub[0] - O.x) * k, (hub[1] - O.y) * k
        elif n == 'Turret': c.x = 0; c.z = a.z
        elif n == 'Gun' and kind == 'g': c.y = a.y
        elif n[0] == 'T' and n[1:].isdigit():                                       # a ship's turret turns round its house, not round house and barrels
            fore = n in ('T0', 'T1'); c.y = (a.y + 1.65 * k) if fore else (b.y - 1.65 * k); c.x = 0; c.z = a.z
        me.transform(Matrix.Translation(-c)); o.location = c
        if n[0] == 'W':
            y, s = n[1:].rsplit('_', 1); o.name = f'{name}_{"WF" if float(y) > 0 else "WB"}{abs(int(y))}_{s}'
            if s == '-1': me.transform(Matrix.Rotation(math.pi, 4, 'Z')); o.rotation_euler.z = math.pi
        obs.append(o); stat.append(f'{o.name[len(name) + 1:]}:{len(me.polygons)}@' + ','.join('%.2f' % x for x in c))
    if decals:
        me = bpy.data.meshes.new('Decals'); me.from_pydata([(c - O) * k for _, q in decals for c, _ in q], [], [list(range(a, a + len(d[1]))) for a, d in zip([sum(len(x[1]) for x in decals[:i]) for i in range(len(decals))], decals)]); ks = sorted(pics)
        u = me.uv_layers.new(name='UVMap'); u.data.foreach_set('uv', [x for _, q in decals for _, t in q for x in t])
        for n in ks:
            m = bpy.data.materials.new('decal_' + n); m.use_nodes = True; T = m.node_tree; b = T.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = .8; t = T.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(pics[n]); T.links.new(t.outputs['Color'], b.inputs['Base Color']); T.links.new(t.outputs['Alpha'], b.inputs['Alpha']); me.materials.append(m)
        me.polygons.foreach_set('material_index', [ks.index(d[0]) for d in decals]); o = bpy.data.objects.new(f'{name}_Decals', me); S.collection.objects.link(o); obs.append(o); stat.append(f'Decals:{len(decals)}')
    hl, hh = box([o.matrix_world @ v.co + (o.location if o.matrix_world.translation.length == 0 else Vector()) for o in obs for v in o.data.vertices]); p = os.path.join(OUT, name.lower() + '.glb')
    bpy.ops.export_scene.gltf(filepath=p, export_format='GLB', export_yup=True, export_animations=False)
    print('OK', name, 'size', ' x '.join('%.1f' % x for x in hh - hl), 'was', total, 'colours', len(pal), f'{os.path.getsize(p) // 1024} KB', ' '.join(stat))
    for i, o in enumerate(obs): o.color = (*colorsys.hsv_to_rgb((i * .381) % 1, .75, 1), 1) if not o.name.endswith('_Hull') else (.5, .5, .5, 1)
    L = max(hh - hl); mid = (hl + hh) / 2; cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); cam.data.type = 'ORTHO'; cam.data.ortho_scale = L * 1.02; cam.data.clip_end = L * 9; S.collection.objects.link(cam); S.camera = cam
    X = S.render; X.engine = 'BLENDER_WORKBENCH'; X.resolution_x, X.resolution_y = 700, 440; X.image_settings.file_format = 'PNG'; S.display.shading.light = 'STUDIO'; S.world = bpy.data.worlds.new('w'); S.world.color = (.5, .55, .6); S.display.shading.background_type = 'WORLD'; dv = Vector((1, 1, .7)).normalized(); cam.location = mid + dv * L * 3; cam.rotation_euler = (-dv).to_track_quat('-Z', 'Y').to_euler()
    for t in ('OBJECT', 'MATERIAL'): S.display.shading.color_type = t; X.filepath = f'{PRE}/{name}_{t[0]}.png'; bpy.ops.render.render(write_still=True)


for n in ONLY or V:
    try: build(n)
    except Exception as e: import traceback; print('FAIL', n, e, [l for l in traceback.format_exc().splitlines() if 'line' in l][-1])
