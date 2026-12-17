"""Lifts the attachments off guns in the Arsenal pack, so they can be put on others.

blender -b --python tools/export_attachments.py -- <Arsenal folder> <output dir>
Real metres, pointing to -Z. Origin: where the part touches the gun (the suppressor's back end, the foot of a sight, the top of a grip).
"""
import bpy, bmesh, glob, os, sys
from mathutils import Vector
root, out = sys.argv[-2:]
mid = lambda lo, hi: abs(lo.x + hi.x) / 2 < .006
# name: (donor, origin in Blender space, [(object suffix, test on the bounds of a loose piece)])
PARTS = {
    'suppressor': ('dmr_sr25_m110', (0, .285, .0175), [('', lambda lo, hi: lo.y > .27 and hi.z < .045 and lo.z > -.01 and abs(lo.x) < .022 and mid(lo, hi))]),
    'scope': ('bullpup_sa80_l85a2', (-.001, -.146, .078), [('', lambda lo, hi: lo.z >= .0775 and hi.y < -.05 and mid(lo, hi)), ('_Glass', None)]),
    'reddot': ('lnch_milkor_mgl', (0, -.0145, .0955), [('', lambda lo, hi: lo.z >= .094 and hi.y < .05 and lo.y > -.08)]),
    'grip': ('bullpup_steyr_aug', (.006, .137, .004), [('_Foregrip', None)]),
    'bipod': ('dmr_sr25_m110', (0, .155, -.018), [('_Bipod', None)]),
}
keep = []
bpy.ops.wm.read_factory_settings(use_empty=True)
for name, (donor, origin, picks) in PARTS.items():
    had = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=glob.glob(f'{root}/models/lod0/*/gun_{donor}_LOD0.gltf')[0]); bpy.context.view_layer.update()
    new = [o for o in bpy.data.objects if o not in had]; got = []
    for suffix, test in picks:
        o = next(o for o in new if o.type == 'MESH' and o.name.split('.')[0] == f'gun_{donor}{suffix}'); o.data.transform(o.matrix_world); o.parent = None; o.matrix_world.identity()
        if test:
            P = [v.co for v in o.data.vertices]; up = list(range(len(P)))
            def top(a):
                while up[a] != a: up[a] = up[up[a]]; a = up[a]
                return a
            seen = {}
            for i, p in enumerate(P):
                k = tuple(round(x, 4) for x in p)
                if k in seen: up[top(i)] = top(seen[k])
                else: seen[k] = i
            for e in o.data.edges: up[top(e.vertices[0])] = top(e.vertices[1])
            G = {}
            for i in range(len(P)): G.setdefault(top(i), []).append(i)
            gone = set()
            for g in G.values():
                q = [P[i] for i in g]
                if not test(Vector(map(min, *q)), Vector(map(max, *q))): gone.update(g)
            b = bmesh.new(); b.from_mesh(o.data); b.verts.ensure_lookup_table(); bmesh.ops.delete(b, geom=[b.verts[i] for i in gone], context='VERTS'); b.to_mesh(o.data); b.free()
        for v in o.data.vertices: v.co -= Vector(origin)
        got.append(o)
    bpy.ops.object.select_all(action='DESELECT')
    for o in got: o.select_set(True)
    bpy.context.view_layer.objects.active = got[0]
    if len(got) > 1: bpy.ops.object.join()
    o = got[0]; o.name = 'Att_' + name; o.data.name = o.name; keep.append(o)
    for x in new:
        try:
            if x != o: bpy.data.objects.remove(x)
        except ReferenceError: pass
    lo = [min(v.co[i] for v in o.data.vertices) for i in range(3)]; hi = [max(v.co[i] for v in o.data.vertices) for i in range(3)]; print('PART', name, len(o.data.polygons), [round(x, 3) for x in lo], [round(x, 3) for x in hi])
for im in bpy.data.images:
    if im.size[0] > 512: im.scale(512, 512)
bpy.ops.object.select_all(action='DESELECT')
for o in keep: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=os.path.join(out, 'attachments.glb'), export_format='GLB', use_selection=True, export_yup=True, export_animations=False, export_image_format='JPEG', export_jpeg_quality=80)
