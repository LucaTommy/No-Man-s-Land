"""The aircraft carrier of Iron Island (SIpriv, CC BY 4.0): one ship without her parked jets, hull number and wires, bow to -Z, real size, the
deck at height 0; the jet as a piece of its own with flat colours; and the outline of the deck for src/war/carrier_deck.json.

blender -b --factory-startup --disable-autoexec -P tools/export_carrier.py -- "<Uss nimitz.glb>" <folder for pictures>
"""
import bpy, bmesh, sys, os, json, math
from mathutils import Matrix, Vector
SRC, PRE = sys.argv[sys.argv.index('--') + 1:][:2]; ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
K, DECK, MID = 24.65, 17.5, -56.0
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
bpy.ops.import_scene.gltf(filepath=SRC); bpy.context.view_layer.update(); M = [o for o in bpy.data.objects if o.type == 'MESH']
mat = lambda o: o.material_slots[0].material.name
jets = [o for o in M if mat(o) == 'material_3']; keep = [o for o in M if o not in jets and mat(o) not in ('material_14', 'material_15')]
def bake(obs, name, to):
    out = []
    for o in obs: c = o.copy(); c.data = o.data.copy(); c.data.transform(to @ o.matrix_world); c.parent = None; c.matrix_world = Matrix(); bpy.context.scene.collection.objects.link(c); out.append(c)
    bpy.ops.object.select_all(action='DESELECT'); [c.select_set(True) for c in out]; bpy.context.view_layer.objects.active = out[0]
    if len(out) > 1: bpy.ops.object.join()
    out[0].name = name; return out[0]
ship = bake(keep, 'Carrier', Matrix.Translation((0, -MID, -DECK)) @ Matrix.Scale(K, 4))
# the thinnest details (anchors, dishes) in fewer triangles
j = jets[0]; P = [K * (j.matrix_world @ v.co) for v in j.data.vertices]; c = [(min(p[i] for p in P) + max(p[i] for p in P)) / 2 for i in range(3)]; low = min(p.z for p in P)
jet = bake([j], 'P_Deck_Jet', Matrix.Translation((-c[0], -c[1], -low)) @ Matrix.Scale(K, 4))
bpy.context.view_layer.objects.active = jet; bm = bmesh.new(); bm.from_mesh(jet.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.002); bm.to_mesh(jet.data); bm.free()
d = jet.modifiers.new('d', 'DECIMATE'); d.ratio = .3; bpy.ops.object.modifier_apply(modifier='d')
# flat colours for the jet, read from its picture
img = next(n.image for n in jet.material_slots[0].material.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image); w, h = img.size; px = list(img.pixels); uv = jet.data.uv_layers[0].data; tones = {}
def tone(p):
    u = sum(uv[i].uv.x for i in p.loop_indices) / len(p.loop_indices) % 1; v = sum(uv[i].uv.y for i in p.loop_indices) / len(p.loop_indices) % 1; k = (int(v * h) % h * w + int(u * w) % w) * 4; return px[k:k + 3]
cs = [tone(p) for p in jet.data.polygons]; q = [min(4, int((c[0] + c[1] + c[2]) / 3 * 7)) for c in cs]; jet.data.materials.clear()
for n in range(5):
    L = [c for c, k in zip(cs, q) if k == n] or [[.3, .3, .3]]; m = bpy.data.materials.new(f'jet{n}'); m.use_nodes = True; m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = [*[(sum(c[i] for c in L) / len(L)) ** 2.2 for i in range(3)], 1]; jet.data.materials.append(m)
for p, k in zip(jet.data.polygons, q): p.material_index = k
# the outline: how far the deck reaches to each side, every two metres from the bow back; and what stands on it higher than a step
bm = bmesh.new(); bm.from_mesh(ship.data); from mathutils.bvhtree import BVHTree; T = BVHTree.FromBMesh(bm); L, R, top = [], [], []; y1 = 166; W = 44
for i in range(0, 167):
    y = y1 - i * 2 - 1; row = []
    for a in range(-W, W + 1):
        z, o = None, Vector((a, y, 60)); h = T.ray_cast(o, Vector((0, 0, -1)), 62.5); row.append(None if h[0] is None else round(h[0].z, 1))
    on = [a - W for a, z in enumerate(row) if z is not None and z > -.6]; L.append(min(on) if on else 0); R.append(max(on) if on else 0); top.append([z if z is not None and z > 1.6 else 0 for z in row])
# walls: boxes [x, z, w, d, h] in the ship's own metres (z to the stern)
used = set(); walls = []; band = lambda z: 0 if not z else 1 + int(z // 7)
for i in range(len(top)):
    for a in range(len(top[0])):
        if (i, a) in used or not top[i][a]: continue
        b = band(top[i][a]); e = a
        while e + 1 < len(top[0]) and (i, e + 1) not in used and band(top[i][e + 1]) == b: e += 1
        f = i
        while f + 1 < len(top) and all((f + 1, x) not in used and band(top[f + 1][x]) == b for x in range(a, e + 1)): f += 1
        hi = max(top[r][x] for r in range(i, f + 1) for x in range(a, e + 1)); [used.add((r, x)) for r in range(i, f + 1) for x in range(a, e + 1)]
        walls.append([(a + e) / 2 - W, -(y1 - (i + f) - 1), e - a + 1, (f - i + 1) * 2, round(hi, 1)])
json.dump({'from': -y1, 'step': 2, 'left': L, 'right': R, 'walls': walls}, open(os.path.join(ROOT, 'src', 'war', 'carrier_deck.json'), 'w'))
print('OUT rows', len(L), 'walls', len(walls), 'tris', sum(len(p.vertices) - 2 for p in ship.data.polygons), 'jet', sum(len(p.vertices) - 2 for p in jet.data.polygons), 'jetsize', [round(v, 1) for v in jet.dimensions], 'jets', [[round(K * sum((o.matrix_world @ Vector(b))[i] for b in o.bound_box) / 8 - (0, MID)[i], 1) for i in (0, 1)] for o in jets])
for o, f in ((ship, 'ships/carrier.glb'), (jet, 'deck.glb')):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.ops.export_scene.gltf(filepath=os.path.join(ROOT, 'public', 'models', f), use_selection=True, export_apply=True, export_image_format='AUTO', export_yup=True)
# a picture from above with a ruler
for o in bpy.data.objects:
    if o not in (ship, jet): o.hide_render = True
jet.location = (120, 0, 0); s = bpy.context.scene; s.render.engine = 'BLENDER_WORKBENCH'; s.display.shading.color_type = 'TEXTURE'; s.display.shading.light = 'FLAT'; s.render.resolution_x, s.render.resolution_y = 1700, 460
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); s.collection.objects.link(cam); s.camera = cam; cam.data.type = 'ORTHO'; cam.data.ortho_scale = 340; cam.location = (0, 0, 300); cam.rotation_euler = (0, 0, math.pi / 2); cam.data.clip_end = 900; s.render.filepath = os.path.join(PRE, 'deck_top.png'); bpy.ops.render.render(write_still=True)
