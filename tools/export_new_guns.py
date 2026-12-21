"""Turns TastyTony's skinned guns (Assets/New guns, CC BY 4.0) into the rigid format src/gun.js reads: named parts, sockets, muzzle to -Z,
trigger near the origin, real length, vertex colours in one material, few triangles.

blender -b --python tools/export_new_guns.py -- <folder with the guns> <preview folder> [id ...]
"""
import bpy, bmesh, sys, os, re, math
from mathutils import Vector
A = sys.argv[sys.argv.index('--') + 1:]; SRC, PRE, ONLY = A[0], A[1], A[2:]
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'public', 'models', 'guns')
# id: file, length in metres, then points read off a side picture 620 x 248 that is as wide as the gun: trigger, grip, left hand. belt: fed from a box.
# mag: that rectangle of loose pieces is the magazine (files without bones). flip: the muzzle points the other way.
G = {
    'lmg_chauchat': ('Chauchat.glb', 1.14, (197, 141), (172, 152), (242, 152), {}),
    'lmg_dp28': ('DP28.glb', 1.27, (165, 129), (115, 119), (365, 114), {}),
    'lmg_lewis': ('Lewis Gun.glb', 1.28, (184, 151), (157, 164), (350, 141), {'mag': (185, 92, 290, 114)}),
    'lmg_madsen': ('Madsen Machine gun.glb', 1.14, (192, 225), (140, 205), (330, 200), {}),
    'ww2_smle_mk3': ('SMLE Mk III.glb', 1.13, (190, 121), (135, 116), (350, 91), {}),
    'ww2_bren': ('bren gun.blend', 1.156, (205, 181), (175, 199), (460, 159), {'mag': (210, -8, 316, 140)}),
    'rifle_qbz192': ('QBZ-192.glb', 0.85, (257, 112), (192, 155), (450, 85), {}),
    'rifle_akb15': ('AKB-15.glb', 0.94, (207, 121), (163, 146), (420, 96), {}),
    'rifle_troy_par': ('Troy PAR.glb', 0.95, (215, 141), (168, 166), (440, 106), {}),
    'rifle_sks_bullpup': ('SKS Bullpup.glb', 0.86, (388, 140), (332, 173), (450, 183), {}),
    'sniper_ba50': ('Bushmaster BA-50.glb', 1.45, (183, 148), (155, 164), (375, 126), {}),
    'sniper_mrad': ('Barrett MRADELR.glb', 1.25, (148, 143), (122, 158), (340, 131), {}),
    'lmg_m240b': ('M240B.glb', 1.26, (192, 155), (148, 174), (410, 134), {'belt': 1}),
    'lmg_m60': ('M60.glb', 1.105, (193, 152), (168, 166), (320, 144), {'belt': 1}),
    'lmg_rpd': ('RPD.glb', 1.04, (200, 108), (163, 133), (360, 98), {'belt': 1}),
    'lmg_rpk': ('RPK.glb', 1.04, (180, 98), (147, 123), (350, 83), {}),
    'lmg_ultimax100': ('Ultimax 100 Mk II.glb', 1.02, (230, 138), (190, 166), (355, 146), {}),
    'mini_m134': ('M134 Minigun.glb', 0.9, (60, 52), (20, 92), (220, 160), {'flip': 1}),
    'lnch_panzerfaust3': ('Panzerfaust 3.glb', 1.3, (315, 137), (282, 155), (378, 160), {}),
}
TRIS = 7500


def part(bone, belt):
    b = bone.lower()
    if re.match(r'clip', b): return None
    if re.match(r'(bullet|b\d)', b) and 'guide' not in b and 'door' not in b: return 'Ammo_Visible' if belt or re.match(r'bullet_', b) else 'Magazine'
    if re.match(r'(drum|magbox|magazine|mag_|mag lid)', b): return 'Ammo_Box' if belt else 'Magazine'
    if re.match(r'(bolt[ +_]|cocking|rotate_|move_)', b): return 'Bolt'
    if b.startswith('charginghandle'): return 'Charging_Handle'
    if belt and re.match(r'(topcover|cover|dust cover)', b): return 'Top_Cover'
    if b.startswith(('selector', 'safety')): return 'Selector'
    return {'pump': 'Pump', 'warh': 'Warhead', 'barr': 'Barrels'}.get(b[:4], '')


def colour(m):
    if not m: return (0.2, 0.2, 0.2)
    n = m.node_tree and next((x for x in m.node_tree.nodes if x.type in ('BSDF_PRINCIPLED', 'BSDF_DIFFUSE') and any(o.is_linked for o in x.outputs)), None)
    return tuple(min(1, c * 1.25 + 0.012) for c in (n.inputs[0].default_value if n else m.diffuse_color)[:3])          # a little lighter: nearly black on the field otherwise


def pieces(n, polys):
    """Loose pieces: lists of polygon indices."""
    up = list(range(n))
    def f(i):
        while up[i] != i: up[i] = up[up[i]]; i = up[i]
        return i
    for p in polys:
        a = f(p[0])
        for q in p[1:]: up[f(q)] = a
    out = {}
    for i, p in enumerate(polys): out.setdefault(f(p[0]), []).append(i)
    return list(out.values())


def build(gid):
    name, length, trig, grip, hand, opt = G[gid]; f = os.path.join(SRC, name)
    if f.endswith('.glb'): bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f)
    else: bpy.ops.wm.open_mainfile(filepath=f)
    bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); bags = {}; allp = []; belt = opt.get('belt')
    for o in [x for x in bpy.data.objects if x.type == 'MESH' and not x.name.startswith('Icosphere')]:
        me = o.evaluated_get(dg).to_mesh(); W = o.matrix_world; g = [x.name for x in o.vertex_groups]; co = [W @ v.co for v in me.vertices]; allp += co
        same = len(me.vertices) == len(o.data.vertices); src = o.data.vertices; flipn = W.determinant() < 0
        mats = [colour(s.material) for s in o.material_slots] or [(0.2, 0.2, 0.2)]
        for p in me.polygons:
            v = src[p.vertices[0]] if same else None; b = g[max(v.groups, key=lambda q: q.weight).group] if v and v.groups else ''
            k = part(b, belt)
            if k is None: continue
            vs = [co[i] for i in p.vertices]; bags.setdefault(k, []).append((vs[::-1] if flipn else vs, mats[min(p.material_index, len(mats) - 1)]))
    lo = Vector([min(p[i] for p in allp) for i in range(3)]); hi = Vector([max(p[i] for p in allp) for i in range(3)]); L = hi.x - lo.x; k = length / L; zm = (lo.z + hi.z) / 2; s = -1 if opt.get('flip') else 1
    end = [p for p in allp if (p.x > hi.x - L * 0.012 if s > 0 else p.x < lo.x + L * 0.012)]; ax = (min(p.y for p in end) + max(p.y for p in end)) / 2
    def pic(c): return Vector((0, (c[0] / 620 - 0) * length, -(c[1] - 124) / 620 * length))             # picture to Blender space, before the origin moves
    def T(p): return Vector((-(p.y - ax) * k * s, ((p.x - lo.x) if s > 0 else (hi.x - p.x)) * k, (p.z - zm) * k))          # muzzle to +Y (the game's -Z)
    parts = {}
    for n, faces in bags.items():
        idx, V, F, C = {}, [], [], []
        for vs, c in faces:
            q = []
            for p in vs:
                t = T(p); key = (round(t.x, 5), round(t.y, 5), round(t.z, 5)); i = idx.get(key)
                if i is None: i = idx[key] = len(V); V.append(t)
                if i not in q: q.append(i)
            if len(q) > 2: F.append(q); C.append(c)
        parts[n] = (V, F, C)
    # The trigger and boneless magazines are loose pieces of the body.
    V, F, C = parts['']; tp = pic(trig); best = None; own = {}
    m = opt.get('mag'); m0, m1 = (pic((m[0], m[3])), pic((m[2], m[1]))) if m else (None, None)
    for pc in pieces(len(V), F):
        P = [V[i] for fi in pc for i in F[fi]]; a = Vector([min(p[i] for p in P) for i in range(3)]); b = Vector([max(p[i] for p in P) for i in range(3)]); c = (a + b) / 2
        if m and m0.y <= a.y and b.y <= m1.y and m0.z <= a.z and b.z <= m1.z: own.update({fi: 'Magazine' for fi in pc}); continue
        d = math.hypot(c.y - tp.y, c.z - tp.z)
        if d < (0.05 if belt else 0.032) and b.y - a.y < 0.035 and 0.008 < b.z - a.z < 0.05 and b.x - a.x < 0.016 and (best is None or d < best[0]): best = (d, pc, c)
    if best: own.update({fi: 'Trigger' for fi in best[1]}); tp = best[2]
    if own:
        sets = {}
        for i, f_ in enumerate(F): sets.setdefault(own.get(i, ''), []).append(i)
        for n, ids in sets.items(): parts[n] = (V, [F[i] for i in ids], [C[i] for i in ids]) if n not in parts or n == '' else parts[n]
    O = Vector((0, tp.y + 0.075, tp.z + 0.012)); total = sum(len(f_) - 2 for v in parts.values() for f_ in v[1])
    bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene
    mat = bpy.data.materials.new('gun'); mat.use_nodes = True; bs = mat.node_tree.nodes['Principled BSDF']; bs.inputs['Roughness'].default_value = 0.52; bs.inputs['Metallic'].default_value = 0.35
    at = mat.node_tree.nodes.new('ShaderNodeVertexColor'); at.layer_name = 'Color'; mat.node_tree.links.new(at.outputs['Color'], bs.inputs['Base Color'])
    obs = []; stat = []
    for n, (V, F, C) in parts.items():
        me = bpy.data.meshes.new(n or 'main'); used = {}; F2 = [[used.setdefault(i, len(used)) for i in q] for q in F]; pts = [V[i] - O for i in used]; me.from_pydata(pts, [], F2)
        pal = {c: i for i, c in enumerate(dict.fromkeys(C))}
        for c in pal: me.materials.append(bpy.data.materials.new('c'))
        for p, c in zip(me.polygons, C): p.material_index = pal[c]
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bmesh.ops.triangulate(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
        o = bpy.data.objects.new(f'gun_{gid}_{n}' if n else f'gun_{gid}', me); S.collection.objects.link(o)
        nt = len(me.polygons); want = TRIS / total
        if want < 1 and nt > 150:
            d = o.modifiers.new('d', 'DECIMATE'); d.ratio = max(want, 120 / nt); bpy.context.view_layer.update(); me2 = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.clear(); o.data = me = me2
        ca = me.color_attributes.new('Color', 'BYTE_COLOR', 'CORNER'); inv = list(pal)
        for p in me.polygons:
            c = inv[p.material_index]
            for li in p.loop_indices: ca.data[li].color = (*c, 1)
        me.color_attributes.active_color = ca; me.color_attributes.render_color_index = 0
        me.materials.clear(); me.materials.append(mat); me.polygons.foreach_set('material_index', [0] * len(me.polygons)); me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(32))
        if n:
            P = [v.co for v in me.vertices]; a = Vector([min(p[i] for p in P) for i in range(3)]); b = Vector([max(p[i] for p in P) for i in range(3)]); c = (a + b) / 2
            if n == 'Top_Cover': c = Vector((0, b.y, a.z))                         # hinged at the front
            elif n in ('Magazine', 'Ammo_Box'): c.z = b.z if c.z < 0.06 else a.z
            elif n == 'Bolt': c.x = 0; c.z = (T(Vector((0, ax, (min(p.z for p in end) + max(p.z for p in end)) / 2))) - O).z
            elif n == 'Trigger': c.z = b.z
            elif n == 'Ammo_Visible': c = Vector((0, 0, 0))
            for v in me.vertices: v.co -= c
            o.location = c
        obs.append(o); stat.append(f'{n or "body"}:{len(me.polygons)}')
    mz = (min(p.z for p in end) + max(p.z for p in end)) / 2; muzzle = Vector((0, length - O.y, (mz - zm) * k - O.z)); ej = parts.get('Ammo_Visible')
    socks = {'Muzzle': muzzle, 'Grip': pic(grip) - O, 'Handguard': pic(hand) - O, 'Eject': Vector((0.02, (sum(v.y for v in ej[0]) / len(ej[0]) - O.y) if ej else 0.03, muzzle.z))}
    for n, p in socks.items(): e = bpy.data.objects.new('Socket_' + n, None); e.location = p; e.empty_display_size = 0.02; S.collection.objects.link(e)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, gid + '.glb'), export_format='GLB', export_yup=True, export_animations=False, export_tangents=False, export_texcoords=False, export_vertex_color='ACTIVE' if 'export_vertex_color' in bpy.ops.export_scene.gltf.get_rna_type().properties else None)
    print('OK', gid, 'trigger', 'found' if best else 'NOT FOUND', 'muzzle', tuple(round(x, 3) for x in muzzle), ' '.join(stat), f'{os.path.getsize(os.path.join(OUT, gid + ".glb")) // 1024} KB')
    # Pictures: each part in its own colour, and as it will look.
    import colorsys
    for i, o in enumerate(obs): o.color = (*colorsys.hsv_to_rgb((i * 0.381) % 1, 0.8, 1), 1) if '_' in o.name[len('gun_' + gid):] else (0.45, 0.45, 0.45, 1)
    for n, p in socks.items():
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=1, radius=0.009); q = bpy.data.meshes.new('s'); bm.to_mesh(q); bm.free(); o = bpy.data.objects.new('dot', q); o.location = p + Vector((0.12, 0, 0)); o.color = (1, 0, 0, 1); S.collection.objects.link(o)
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); cam.data.type = 'ORTHO'; cam.data.ortho_scale = length * 1.03; cam.rotation_euler = (math.pi / 2, 0, math.pi / 2); cam.location = (3, length / 2 - O.y, -O.z); S.collection.objects.link(cam); S.camera = cam
    R = S.render; R.engine = 'BLENDER_WORKBENCH'; R.resolution_x, R.resolution_y = 800, 320; R.image_settings.file_format = 'PNG'; S.display.shading.light = 'STUDIO'; S.world = bpy.data.worlds.new('w'); S.world.color = (0.5, 0.55, 0.6); S.display.shading.background_type = 'WORLD'
    for t in ('OBJECT', 'VERTEX'): S.display.shading.color_type = t; R.filepath = f'{PRE}/{gid}_{t[0]}.png'; bpy.ops.render.render(write_still=True)


for gid in ONLY or G:
    try: build(gid)
    except Exception as e: import traceback; print('FAIL', gid, e, traceback.format_exc().splitlines()[-3])
