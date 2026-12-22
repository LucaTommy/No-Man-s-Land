"""The armoured train of Operation Fjord: three wagons of the SSP draisine (Sketchfab, CC BY 4.0, see CREDITS.md) become the parts of six.
Flat colours like the other vehicles (the middle tone of every face, so crosses and lettering vanish), rivets smaller than 6 cm dropped, front to -Z, wheels on y 0.

blender -b --python tools/export_train.py -- <folder with Train_1..3.glb> <preview.png>
"""
import bpy, bmesh, sys, os, math
from mathutils import Vector, Matrix
SRC, PRE = sys.argv[sys.argv.index('--') + 1:]; K = 1.15
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'public', 'models', 'rigged', 'train.glb')
lin = lambda c: c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
W = [(.1, .1, .8), (.1, .8, .1), (.8, .1, .1), (.34, .33, .33), (.6, .2, .2), (.2, .6, .2), (.2, .2, .6), (.45, .45, .1), (.1, .45, .45)]
def tex(m):
    n = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'); L = n.inputs['Base Color'].links
    while L:
        f = L[0].from_node
        if f.type == 'TEX_IMAGE': return f.image
        L = next((i.links for i in f.inputs if i.links), None)
def load(i):
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, f'Train_{i}.glb')); bpy.context.view_layer.update(); R = Matrix.Rotation(math.pi, 4, 'Z'); out = []; px = {}
    for o in [o for o in bpy.data.objects if o.type == 'MESH' and not o.name.startswith('Icosphere')]:
        im = tex(o.data.materials[0])
        if im.name not in px:
            if im.size[0] > 1024: im.scale(1024, 1024)
            px[im.name] = (*im.size, im.pixels[:])
        w, h, P = px[im.name]; M = R @ o.matrix_world; bm = bmesh.new(); bm.from_mesh(o.data); uv = bm.loops.layers.uv.active; bmesh.ops.triangulate(bm, faces=bm.faces)
        F = []
        for f in bm.faces:
            u = [l[uv].uv for l in f.loops]; T = []
            for a in W:
                x, y = (sum(a[k] * u[k][j] for k in range(3)) for j in (0, 1)); q = (int(y % 1 * h) % h * w + int(x % 1 * w) % w) * 4; T.append(P[q:q + 3])
            T.sort(key=sum); F.append(([tuple(M @ v.co) for v in f.verts], tuple(T[4])))
        bm.free(); out.append((o.name, F))
    return out
def solid(F, small=.06):
    """Loose pieces under `small` metres go."""
    key = {}; ids = [[key.setdefault(tuple(round(x, 4) for x in p), len(key)) for p in f] for f, _ in F]; up = list(range(len(key)))
    def r(i):
        while up[i] != i: up[i] = up[up[i]]; i = up[i]
        return i
    for t in ids: a = r(t[0]); up[r(t[1])] = a; up[r(t[2])] = a
    lo, hi = {}, {}
    for p, i in key.items(): j = r(i); lo[j] = [min(a, b) for a, b in zip(lo.get(j, p), p)]; hi[j] = [max(a, b) for a, b in zip(hi.get(j, p), p)]
    return [f for f, t in zip(F, ids) if math.dist(lo[r(t[0])], hi[r(t[0])]) > small]
G = {i: load(i) for i in (1, 2, 3)}; pick = lambda i, fn: solid([f for n, F in G[i] if fn(n.lower()) for f in F])
top = lambda n: 'turret_' in n or 'turret' in n.split('_')[1]
P = {'Art': pick(1, lambda n: n.startswith('art2')), 'Turret': pick(1, lambda n: n.startswith('art1') and 'mantlet' not in n and 'art1_gun' not in n), 'Gun': pick(1, lambda n: 'mantlet' in n or n.startswith('art1_gun')),
     'Inf': pick(2, lambda n: '_hull' in n and 'antenna' not in n), 'Cupola': pick(2, lambda n: '_turret' in n and 'jack' not in n), 'Com': pick(3, lambda n: n.startswith('kom2')), 'Dome': pick(3, lambda n: n.startswith('kom1') and 'jack' not in n)}
use = {}
for F in P.values():
    for v, c in F:
        q = tuple(round(x * 14) for x in c); A = ((Vector(v[1]) - Vector(v[0])).cross(Vector(v[2]) - Vector(v[0]))).length; u = use.setdefault(q, [0, 0, 0, 0]); u[0] += A
        for k in range(3): u[k + 1] += A * c[k]
pal = []
for u in sorted(use.values(), key=lambda u: -u[0]):
    c = tuple(x / max(1e-9, u[0]) for x in u[1:])
    if len(pal) < 9 and all(math.dist(c, q) > .09 for q in pal): pal.append(c)
print('PAL', [tuple(round(x, 2) for x in c) for c in pal]); bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; mats = []
def mat(c): m = bpy.data.materials.new('c%d' % len(mats)); L = (*(lin(x) for x in c), 1); m.diffuse_color = L; m.use_nodes = True; m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = L; mats.append(m); return len(mats) - 1
for c in pal: mat(c)
WOOD, RED, DARK = mat((.42, .3, .18)), mat((.45, .13, .09)), mat((.16, .17, .18))
def crate(F, x, y, z, a, b, c, m):
    C = [(x + i * a / 2, y + j * b / 2, z + k * c) for k in (0, 1) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    for q in ((0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)): F.append(([C[q[0]], C[q[1]], C[q[2]]], m)); F.append(([C[q[0]], C[q[2]], C[q[3]]], m))
# The workshop: no turret, crates, fuel and spare rails on the roof. The flak wagon: a platform with low walls for the gun.
Z = 2.05; P['Shop'] = list(P['Inf']); P['Flak'] = list(P['Inf'])
for x, y, a, b, c, m in ((-.5, .9, .8, .9, .55, WOOD), (.42, 1.0, .7, .7, .42, WOOD), (-.45, -.9, .9, .8, .4, RED), (.5, -.8, .55, 1.0, .62, WOOD), (.05, 0, .16, 3.0, .12, DARK), (.3, 0, .16, 3.0, .12, DARK)): crate(P['Shop'], x, y, Z, a, b, c, m)
crate(P['Flak'], 0, 0, Z, 2.3, 2.9, .12, DARK)
for x, y, a, b in ((-1.15, 0, .07, 2.9), (1.15, 0, .07, 2.9), (0, -1.45, 2.3, .07), (0, 1.45, 2.3, .07)): crate(P['Flak'], x, y, Z, a, b, .55, 0)
O = {'Turret': (0, -.03, 2.06), 'Gun': (0, .84, 2.37), 'Cupola': (0, 0, 2.06), 'Dome': (0, 0, 2.06)}; obs = {}
for n, F in P.items():
    o0 = Vector(O.get(n, (0, 0, 0))); key = {}; q = []; mi = []
    for v, c in F: t = [key.setdefault(tuple(round(x, 4) for x in p), len(key)) for p in v]; (q.append(t), mi.append(c if isinstance(c, int) else min(range(len(pal)), key=lambda i: math.dist(pal[i], c)))) if len(set(t)) == 3 else 0
    me = bpy.data.meshes.new(n); me.from_pydata([(Vector(p) - o0) * K for p in key], [], q); [me.materials.append(m) for m in mats]; me.polygons.foreach_set('material_index', mi)
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(3), use_dissolve_boundaries=False, verts=bm.verts, edges=bm.edges, delimit={'MATERIAL'}); bmesh.ops.triangulate(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(f'Train_{n}', me); S.collection.objects.link(o); o.location = o0 * K; obs[n] = o; B = [tuple(round(f(v.co[k] for v in me.vertices), 2) for k in range(3)) for f in (min, max)]; print('PART', n, len(me.polygons), B, [round(x, 2) for x in o.location])
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True, export_texcoords=False, export_normals=False, export_animations=False); print('OUT', os.path.getsize(OUT))
# A picture of the whole train.
for o in obs.values(): o.hide_render = True
def show(n, y, back=False, h=0):
    o = bpy.data.objects.new('x', obs[n].data); S.collection.objects.link(o); l = obs[n].location; s = -1 if back else 1; o.location = (l.x * s, y + l.y * s, l.z); o.rotation_euler.z = math.pi if back else 0
L = 7.95
for i, A in enumerate((('Art', 'Turret', 'Gun'), ('Inf', 'Cupola'), ('Com', 'Dome'), ('Shop',), ('Flak',), ('Art', 'Turret', 'Gun'))):
    for n in A: show(n, (2.5 - i) * L, i == 5)
S.render.engine = 'BLENDER_WORKBENCH'; sh = S.display.shading; sh.light = 'STUDIO'; sh.color_type = 'MATERIAL'; sh.show_cavity = True; S.world = bpy.data.worlds.new('w'); S.world.color = (.6, .65, .7); S.view_settings.view_transform = 'Standard'
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); S.collection.objects.link(cam); S.camera = cam; cam.data.type = 'ORTHO'; cam.data.clip_end = 500; cam.data.ortho_scale = 44; v = Vector((1, .45, .6)).normalized(); cam.location = v * 100; cam.rotation_euler = (-v).to_track_quat('-Z', 'Y').to_euler()
S.render.resolution_x = 1900; S.render.resolution_y = 900; S.render.filepath = PRE; bpy.ops.render.render(write_still=True)
