"""The machines of an operation, things to blow up, and the radio, telephones and projector of the headquarters, in the game's plain style.

blender -b --factory-startup --disable-autoexec --python tools/export_works.py -- <Assets folder> <output .glb> [picture .png]

From Assets.blend: field gun, radio tower, bridge, planks, generator, drum, charges, ammunition. From "new models" (Sketchfab, CC BY 4.0, see
public/credits.html): radio by EricKos, field telephones by Basic Hsu, projector by Eternitale. Those three lose their pictures and most of
their triangles; every face keeps one of a few flat colours. Then: node tools/pack_stage.mjs works lobby
"""
import bpy, bmesh, math, os, sys
import numpy as np
from mathutils import Vector, Matrix
A, OUT, *PIC = sys.argv[sys.argv.index('--') + 1:]
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
sc = bpy.context.scene; lin = lambda h: tuple(((int(h[i:i + 2], 16) / 255 + .055) / 1.055) ** 2.4 for i in (1, 3, 5)); MATS = {}; DONE = []
def mat(c):
    c = tuple(round(x, 3) for x in c)
    if c not in MATS:
        m = MATS[c] = bpy.data.materials.new('W%d' % len(MATS)); m.use_nodes = True; next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Base Color'].default_value = (*c, 1); m.diffuse_color = (*c, 1)
    return MATS[c]
def put(name, faces, M=Matrix()):
    """faces: [(corners, colour)]"""
    bm = bmesh.new(); mats = []
    for P, c in faces:
        m = mat(c)
        if m not in mats: mats.append(m)
        try: bm.faces.new([bm.verts.new(M @ p) for p in P]).material_index = mats.index(m)
        except ValueError: pass
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for m in mats: me.materials.append(m)
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); DONE.append(o); print('PIECE', name, 'x'.join('%.2f' % v for v in o.dimensions), sum(len(p.vertices) - 2 for p in me.polygons)); return o
box = lambda F: (Vector([min(p[k] for P, _ in F for p in P) for k in range(3)]), Vector([max(p[k] for P, _ in F for p in P) for k in range(3)]))

# --- from Assets.blend --------------------------------------------------------------------------------------------------------------------
W = 'Cannon_Naval Cell_Tower_Triangle Bridge_Tribal_Tier1 Planks_Stack Planks_Stack_Unpacked Generator Barrel Dynamite_Pack Bomb Creates_Army_Stack Crate_Army_Rocket_Open Pier_Tile_Straight'.split()
with bpy.data.libraries.load(os.path.join(A, 'Assets.blend')) as (s, d): d.objects = [n for n in s.objects if n in W]
SRC = {o.name: o for o in d.objects}
PAINT = {'_10_': '#5f4a33', '_11_': '#76593a', '_12_': '#5f4a33', '_13_': '#a3845a', '_17_': '#2b2c2a', '_18_': '#3b3d3a', '_20_': '#6f736e', '_21_': '#8f938c', '_26_': '#8a2f1f', '_27_': '#a3341f', '_36_': '#5d6547'}        # the pack's colours by number
def islands(name, paint={}):
    """The loose pieces of an object: [[(corners, colour)]]. paint: other colours for its materials, by a part of their name."""
    me = SRC[name].data; p = list(range(len(me.vertices))); at = {}
    def f(i):
        while p[i] != i: p[i] = p[p[i]]; i = p[i]
        return i
    for v in me.vertices: p[f(v.index)] = f(at.setdefault(tuple(round(c, 3) for c in v.co), v.index))
    for e in me.edges: p[f(e.vertices[0])] = f(e.vertices[1])
    C = []; print('MATS', name, [m.name for m in me.materials])
    for m in me.materials:
        b = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None) if m.node_tree else None; c = tuple(b.inputs['Base Color'].default_value)[:3] if b else tuple(m.diffuse_color)[:3]; k = next((v for t in (paint, PAINT) for k, v in t.items() if k in m.name), None); C.append(lin(k) if k else c)
    G = {}
    for q in me.polygons: G.setdefault(f(q.vertices[0]), []).append(([me.vertices[i].co.copy() for i in q.vertices], C[q.material_index]))
    return list(G.values())
flat = lambda I: [f for i in I for f in i]
OLIVE, OLIVE2, IRON = '#5b6348', '#474d38', '#33352f'
g = islands('Cannon_Naval', {'Brown': OLIVE2, '_20_': OLIVE, '_18_': OLIVE2, 'Black': IRON}); tube = [i for i in g if box(i)[0].y < -3]; rest = [i for i in g if i not in tube and len(i) > 10 or box(i)[1].z < .8]
rest = [i for i in g if i not in tube]; B = box(flat(tube)); turn = Matrix.Rotation(math.pi, 4, 'Z'); P = np.array([p for q, _ in flat(tube) for p in q]); e = P[P[:, 1] < -3.4].mean(0); b = P[P[:, 1] > .9].mean(0); lean = math.atan2(e[2] - b[2], b[1] - e[1]); k = b[1] / (b[1] - e[1]); hub = Vector((0, 0, b[2] + (e[2] - b[2]) * k)); print('LEAN', math.degrees(lean), 'HUB', hub)
put('Gun_Base', flat(rest), turn); put('Gun_Barrel', flat(tube), Matrix.Rotation(-lean, 4, 'X') @ turn @ Matrix.Translation(-hub))
t = islands('Cell_Tower_Triangle', {'Red': '#59604f', 'BrownWhite': '#6d7362', 'White': '#6d7362', '_21_': '#59604f', '_20_': '#4b5145', '_18_': '#3b3f38'}); keep = []
for i in t:
    lo, hi = box(i); h = hi.z - lo.z; tall = h > 20; frame = hi.x - lo.x > 2.9 and lo.z > 15 and len(i) != 31 and len(i) != 47
    if tall or lo.z > 23 or (lo.z < .1 and hi.z < .2) or (frame and lo.z < 18): keep.append(i)
put('Mast', flat(keep))
r = islands('Bridge_Tribal_Tier1', {'BrownDark': '#6b543a', 'BrownLight': '#9b7c52'}); near = lambda i, x: abs((box(i)[0].x + box(i)[1].x) / 2 - x) < .7
posts = [i for i in r if near(i, 0) and box(i)[0].y > 1.2 and box(i)[1].x - box(i)[0].x < 2]; put('Bridge_Posts', flat(posts), Matrix.Translation((0, -1.5, -3.65)))
put('Bridge_Beam', [i for i in r if near(i, 0) and box(i)[1].y - box(i)[0].y > 4][0], Matrix.Translation((0, 0, -3.65))); put('Bridge_Rail', [i for i in r if box(i)[1].x > 4.9 and box(i)[0].y > 1.5][0], Matrix.Translation((0, -1.5, -3.65)))
deck = put('deck', [i for i in r if box(i)[1].x > 4.9 and box(i)[0].y < -1.4 and box(i)[1].y > 1.4][0], Matrix.Translation((0, 0, -3.65))); DONE.pop(); me = deck.data
for n in range(4):
    bm = bmesh.new(); bm.from_mesh(me); a, b = -5 + n * 2.5, -2.5 + n * 2.5
    for x, s in ((a, -1), (b, 1)):
        c = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(x, 0, 0), plane_no=(s, 0, 0), clear_outer=abs(x) < 4.9); bmesh.ops.holes_fill(bm, edges=[q for q in c['geom_cut'] if isinstance(q, bmesh.types.BMEdge) and q.is_valid])
    put('Bridge_Deck%d' % n, [([v.co.copy() for v in q.verts], tuple(me.materials[q.material_index].diffuse_color)[:3]) for q in bm.faces], Matrix.Translation((-(a + b) / 2, 0, 0))); bm.free()
bpy.data.objects.remove(deck)
put('Planks', flat(islands('Planks_Stack'))); put('Planks_Open', flat(islands('Planks_Stack_Unpacked'))); put('Power', flat(islands('Generator', {'Blue': OLIVE, '_17_': IRON})))
put('Drum', flat(islands('Barrel', {'Orange': '#a3301c', 'White': '#d9a227'}))); put('Dynamite', flat(islands('Dynamite_Pack'))); put('Clock_Bomb', flat(islands('Bomb'))); put('Ammo_Stack', flat(islands('Creates_Army_Stack', {'Green': OLIVE2}))); pier = flat(islands('Pier_Tile_Straight')); print('PIER', *box(pier)); put('Pier', pier); put('Rocket_Crate', flat(islands('Crate_Army_Rocket_Open', {'Green': OLIVE2})))

# --- from Sketchfab: pictures become a few flat colours ----------------------------------------------------------------------------------
def shade(m, seen={}):
    if m.name in seen: return seen[m.name]
    im = None; s = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Base Color']; st = [l.from_node for l in s.links]
    while st:
        q = st.pop()
        if q.type == 'TEX_IMAGE': im = q.image; break
        st += [l.from_node for i in q.inputs for l in i.links]
    if im: c = im.copy(); c.scale(512, 512); seen[m.name] = np.array(c.pixels[:], dtype=np.float32).reshape(512, 512, 4)[:, :, :3]
    else: seen[m.name] = np.array([v ** (1 / 2.2) for v in s.default_value[:3]])
    return seen[m.name]
def bring(f):
    was = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=os.path.join(A, 'new models', f)); bpy.context.view_layer.update(); return [o for o in bpy.data.objects if o not in was and o.type == 'MESH']
mid = lambda o: sum((o.matrix_world @ Vector(c) for c in o.bound_box), Vector()) / 8
def plain(name, obs, tris, M, colours, tiny=.022, foot=True, home=None, rich=1.3, high=None):
    """One light piece out of many heavy ones. colours: how many, or a list of [from, to]: every face takes the nearest `from` and is painted `to`."""
    pts = [o.matrix_world @ Vector(c) for o in obs for c in o.bound_box]; L = max(max(p[k] for p in pts) - min(p[k] for p in pts) for k in range(3)); bm = bmesh.new(); C = []; lay = bm.faces.layers.int.new('g')
    for o in obs:
        me = o.data; uv = me.uv_layers.active; vs = [bm.verts.new((o.matrix_world @ v.co) / L) for v in me.vertices]
        for p in me.polygons:
            try: f = bm.faces.new([vs[i] for i in p.vertices])
            except ValueError: continue
            a = shade(me.materials[p.material_index])
            if a.ndim == 3: u = np.array([uv.data[i].uv[:] for i in p.loop_indices]); q = (np.mod(np.vstack([u.mean(0)[None], (u + u.mean(0)) / 2]), 1) * 511).astype(int); a = np.median(a[q[:, 1], q[:, 0]], 0)
            f[lay] = len(C); C.append(a)
    C = np.array(C); bm.faces.ensure_lookup_table(); area = np.array([f.calc_area() for f in bm.faces]) + 1e-9
    if isinstance(colours, int):
        rng = np.random.default_rng(2); K = C[rng.choice(len(C), colours, p=area / area.sum(), replace=False)]
        for _ in range(20): g = ((C[:, None] - K[None]) ** 2).sum(2).argmin(1); K = np.array([np.average(C[g == i], axis=0, weights=area[g == i]) if (g == i).any() else K[i] for i in range(len(K))])
        to = [tuple(float(min(1, (x.mean() + (x[k] - x.mean()) * rich) * 1.35)) ** 2.2 for k in range(3)) for x in K]
        print('COLOURS', name, [('#%02x%02x%02x' % tuple(int(v * 255) for v in x), round(float(area[g == i].sum() / area.sum()), 2)) for i, x in enumerate(K)])
    else: K = np.array([[int(a[i:i + 2], 16) / 255 for i in (1, 3, 5)] for a, _ in colours]); to = [lin(b) for _, b in colours]
    g = ((C[:, None] - K[None]) ** 2).sum(2).argmin(1)
    for f in bm.faces: f[lay] = int(g[f[lay]])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.0008); seen = set(); kill = []
    for f in bm.faces:
        if f in seen: continue
        st = [f]; I = []; seen.add(f)
        while st:
            q = st.pop(); I.append(q)
            for e in q.edges:
                for h in e.link_faces:
                    if h not in seen: seen.add(h); st.append(h)
        P = [v.co for q in I for v in q.verts]
        if max(max(p[k] for p in P) - min(p[k] for p in P) for k in range(3)) < tiny: kill += I; continue
        w = np.zeros(len(K))
        for q in I: w[q[lay]] += q.calc_area()
        if high and max(c.z for c in P) * L > high: w[:] = 0; w[-1] = 1        # the loose part that stands out on top takes the last colour
        for q in I:
            if w[q[lay]] < .12 * w.sum(): q[lay] = int(w.argmax())
    bmesh.ops.delete(bm, geom=kill, context='FACES'); bmesh.ops.triangulate(bm, faces=bm.faces[:])
    for f in bm.faces: f.material_index = f[lay]
    me = bpy.data.meshes.new('t'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('t', me); sc.collection.objects.link(o)
    for c in to: me.materials.append(mat(c))
    if len(me.polygons) > tris: d = o.modifiers.new('c', 'DECIMATE'); d.ratio = tris / len(me.polygons); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    F = [([M @ (me.vertices[i].co * L) for i in p.vertices], tuple(me.materials[p.material_index].diffuse_color)[:3]) for p in me.polygons]; lo, hi = box(F); s = home or Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z if foot else (lo.z + hi.z) / 2)); bpy.data.objects.remove(o); put(name, F, Matrix.Translation(-s)); return s
def clear(obs):
    for o in obs: bpy.data.objects.remove(o)
R = lambda a: Matrix.Rotation(math.radians(a), 4, 'Z')
o = bring('a7b_ussr_military_radio_set.glb'); plain('Radio_Set', o, 2600, R(180) @ Matrix.Scale(.016, 4), 8, rich=1.05); clear(o)
o = bring('ww2_german_field_telephone_equipment.glb'); BAKE = [['#101010', '#6b4a2f'], ['#3a3a3a', '#6b4a2f'], ['#808080', '#8d877a'], ['#c8c8c8', '#b9b3a2'], ['#ff00ff', '#1b1a19']]; plain('Telephone', [q for q in o if mid(q).x > .54], 2600, R(90), BAKE, high=.3); plain('Switchboard', [q for q in o if mid(q).x < .54], 3400, R(0), 7, rich=.85); clear(o)
o = [q for q in bring('vintage_film_projector_inspired_by_revue_super_8.glb') if mid(q).y < -1.2]; big = lambda q: len(q.data.polygons) > 3500 and (q.dimensions.z > .4 or max(q.dimensions) > .4) and q.name.split('.')[0] not in ('Object_74',); reels = [q for q in o if big(q) or q.name.startswith('Object_107')]; S = Matrix.Scale(.5, 4); T = R(-90) @ S
for q in o: print('PROJ', q.name, len(q.data.polygons), tuple(round(v, 2) for v in mid(q))) if big(q) else None
home = plain('Projector', [q for q in o if q not in reels and not q.name.startswith('Object_74')], 3600, T, [['#0c0c0c', '#2b2e2c'], ['#2c2c2c', '#3a3f3a'], ['#707070', '#6b7066'], ['#b0b0b0', '#8f9488'], ['#802020', '#3a3f3a']], .03)
for n, s in (('A', -1), ('B', 1)):
    q = [x for x in reels if (mid(x).y + 1.9) * s > 0]; c = sum((T @ mid(x) for x in q), Vector()) / len(q); plain('Reel_' + n, q, 420, T, [['#101010', '#1f1d1b'], ['#909090', '#a7aaa2']], .03, home=c); print('REEL', n, tuple(round(v, 3) for v in c - home))

for x in list(bpy.data.objects):
    if x not in DONE: bpy.data.objects.remove(x)
bpy.ops.object.select_all(action='DESELECT')
for x in DONE: x.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_normals=False, export_texcoords=False, export_animations=False)
if PIC:
    sc.render.engine = 'BLENDER_WORKBENCH'; s = sc.display.shading; s.light = 'STUDIO'; s.color_type = 'MATERIAL'; s.background_type = 'VIEWPORT'; s.background_color = (.5, .53, .55); sc.view_settings.view_transform = 'Standard'; cols = 6; rows = -(-len(DONE) // cols); sc.render.resolution_x = 1800; sc.render.resolution_y = 300 * rows
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); cam.data.type = 'ORTHO'; sc.collection.objects.link(cam); sc.camera = cam; q = (Matrix.Rotation(math.radians(float(os.environ.get('SIDE', 30))), 3, 'Z') @ Matrix.Rotation(math.radians(65), 3, 'X')).transposed().to_4x4()
    for i, x in enumerate(DONE):
        p = [q @ Vector(c) for c in x.bound_box]; lo = Vector([min(v[k] for v in p) for k in range(3)]); hi = Vector([max(v[k] for v in p) for k in range(3)]); x.matrix_world = Matrix.Translation(((i % cols) * 2, -(i // cols) * 2, 0)) @ Matrix.Scale(1.75 / max(hi.x - lo.x, hi.y - lo.y), 4) @ Matrix.Translation(-(lo + hi) / 2) @ q
    cam.location = (cols - 1, -(rows - 1), 50); cam.data.ortho_scale = 2 * max(cols, rows); sc.render.filepath = PIC[0]; bpy.ops.render.render(write_still=True)
