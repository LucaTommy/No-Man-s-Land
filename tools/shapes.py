"""Flat low-poly shapes shared by the vehicle and the plane export: colours, boxes, tubes, lofts, stars and numbers."""
import bpy, bmesh, math, sys
from mathutils import Vector, Matrix
scene = bpy.data.scenes.new('Export'); bpy.context.window.scene = scene

COL = {'grey': (.098, .112, .125), 'grey2': (.07, .08, .092), 'grey3': (.145, .16, .172), 'olive': (.105, .108, .042), 'olive2': (.07, .074, .03), 'olive3': (.155, .155, .07), 'steel': (.05, .05, .052), 'track': (.075, .068, .06),
       'rubber': (.022, .022, .023), 'dark': (.012, .012, .013), 'wood': (.24, .125, .05), 'canvas': (.27, .225, .13), 'canvas2': (.17, .16, .11), 'leather': (.16, .075, .032), 'white': (.72, .7, .64), 'glass': (.12, .16, .19), 'lamp': (.75, .68, .5), 'rust': (.16, .07, .035), 'brass': (.5, .33, .09)}
MAT = {}
def mat(n):
    if n not in MAT:
        m = MAT[n] = bpy.data.materials.new('V_' + n); m.use_nodes = True; p = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'); p.inputs['Base Color'].default_value = (*COL[n], 1); m.diffuse_color = (*COL[n], 1)
    return MAT[n]

class Part:
    """One mesh under construction."""
    def __init__(s): s.bm = bmesh.new(); s.mats = []
    def add(s, verts, faces, m, bevel=0., at=None):
        if m not in s.mats: s.mats.append(m)
        t = bmesh.new(); vs = [t.verts.new(v) for v in verts]
        for f in faces: t.faces.new([vs[i] for i in f])
        bmesh.ops.recalc_face_normals(t, faces=t.faces[:])
        if bevel: bmesh.ops.bevel(t, geom=[e for e in t.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > .6], offset=bevel, segments=1, affect='EDGES', clamp_overlap=True)
        if at: bmesh.ops.transform(t, matrix=at, verts=t.verts[:])
        me = bpy.data.meshes.new('t'); k = s.mats.index(m)
        for f in t.faces: f.material_index = k
        t.to_mesh(me); t.free(); s.bm.from_mesh(me); bpy.data.meshes.remove(me); return s
    def box(s, x, y, z, w, l, h, m, bevel=.02, rx=0., ry=0., rz=0., top=(1, 1)):
        """Centre, size. `top` makes the upper side smaller."""
        a, b, c = w / 2, l / 2, h / 2; u, v = top
        V = [(-a, -b, -c), (a, -b, -c), (a, b, -c), (-a, b, -c), (-a * u, -b * v, c), (a * u, -b * v, c), (a * u, b * v, c), (-a * u, b * v, c)]
        return s.add(V, [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], m, min(bevel, w / 5, l / 5, h / 5), Matrix.Translation((x, y, z)) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Rotation(rx, 4, 'X') @ Matrix.Rotation(ry, 4, 'Y'))
    def slab(s, pts, x0, x1, m, bevel=.03):
        """A side view in (y, z), pulled out from x0 to x1."""
        n = len(pts); return s.add([(x0, *p) for p in pts] + [(x1, *p) for p in pts], [tuple(range(n)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)], m, bevel)
    def plan(s, pts, z0, z1, m, bevel=.03, k=1., dy=0.):
        """A top view in (x, y), from z0 up to z1; the top is `k` times as big."""
        n = len(pts); return s.add([(x, y, z0) for x, y in pts] + [(x * k, y * k + dy, z1) for x, y in pts], [tuple(range(n)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)], m, bevel)
    def loft(s, rings, m):
        n = len(rings[0]); V = [v for r in rings for v in r]; F = [tuple(range(n)), tuple(range(len(V) - n, len(V)))]
        for j in range(len(rings) - 1): F += [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for i in range(n)]
        return s.add(V, F, m)
    def tube(s, a, b, r0, r1, m, n=10, bevel=0.):
        a, b = Vector(a), Vector(b); d = b - a; q = d.to_track_quat('Z', 'Y').to_matrix().to_4x4(); l = d.length; V = [(math.cos(i * math.tau / n) * r, math.sin(i * math.tau / n) * r, z) for r, z in ((r0, 0), (r1, l)) for i in range(n)]
        return s.add(V, [tuple(range(n)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)], m, bevel, Matrix.Translation(a) @ q)
    def star(s, x, y, z, r, m, M=None):
        V = [(math.sin(i * math.tau / 10) * (r if i % 2 == 0 else r * .4), math.cos(i * math.tau / 10) * (r if i % 2 == 0 else r * .4), 0) for i in range(10)]; V = V + [(a, b, .006) for a, b, _ in V]
        return s.add(V, [tuple(range(10)), tuple(range(10, 20))] + [(i, (i + 1) % 10, (i + 1) % 10 + 10, i + 10) for i in range(10)], m, 0, Matrix.Translation((x, y, z)) @ (M or Matrix()))
    def digits(s, text, x, y, z, h, m, M=None):
        """Numbers from seven little bars."""
        seg = {'a': (0, .5, 1), 'b': (.25, .25, 0), 'c': (.25, -.25, 0), 'd': (0, -.5, 1), 'e': (-.25, -.25, 0), 'f': (-.25, .25, 0), 'g': (0, 0, 1)}; on = {'0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc', '5': 'afgcd', '6': 'afgedc', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg'}
        for i, c in enumerate(text):
            for q in on[c]:
                u, v, flat = seg[q]; p = Part(); p.box((i - (len(text) - 1) / 2) * h * .78 + u * h, v * h, 0, h * (.6 if flat else .12), h * (.12 if flat else .6), .008, m, 0); bmesh.ops.transform(p.bm, matrix=Matrix.Translation((x, y, z)) @ (M or Matrix()), verts=p.bm.verts[:]); s.take(p)
        return s
    def take(s, p, M=None):
        """Another part becomes a piece of this one."""
        ids = [];
        for m in p.mats:
            if m not in s.mats: s.mats.append(m)
            ids.append(s.mats.index(m))
        me = bpy.data.meshes.new('t'); p.bm.to_mesh(me)
        if M: me.transform(M)
        k = len(s.bm.faces); s.bm.from_mesh(me); s.bm.faces.ensure_lookup_table(); bpy.data.meshes.remove(me)
        for f in s.bm.faces[k:]: f.material_index = ids[f.material_index]
        return s
    def mesh(s, name):
        me = bpy.data.meshes.new(name); s.bm.to_mesh(me)
        for m in s.mats: me.materials.append(mat(m))
        return me
DONE = []
def put(name, part, at=(0, 0, 0)):
    o = bpy.data.objects.new(name, part if isinstance(part, bpy.types.Mesh) else part.mesh(name)); o.location = at; scene.collection.objects.link(o); DONE.append(o); return o
SIDE = {1: Matrix.Rotation(math.pi / 2, 4, 'Z') @ Matrix.Rotation(math.pi / 2, 4, 'X'), -1: Matrix.Rotation(-math.pi / 2, 4, 'Z') @ Matrix.Rotation(math.pi / 2, 4, 'X')}        # flat things on the right or left side of a hull
