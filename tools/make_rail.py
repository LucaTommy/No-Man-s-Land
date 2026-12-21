import bpy, sys
src, out = sys.argv[sys.argv.index('--')+1:]
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src)
keep = ('P_Freight_Train', 'P_Train_Wagon_Cargo', 'P_Train_Wagon_Hopper', 'P_Train_Wagon_Oil')
for o in list(bpy.data.objects):
    r = o
    while r.parent: r = r.parent
    if r.name not in keep and o.name not in keep: bpy.data.objects.remove(o)
def mat(n, c):
    m = bpy.data.materials.new(n); m.use_nodes = True; m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*c, 1); return m
# One length of track, six metres: a bed of stones, sleepers, two rails.
M = [mat('rail_bed', (.13, .125, .12)), mat('rail_wood', (.1, .06, .035)), mat('rail_steel', (.2, .19, .19))]
V, F, I = [], [], []
def box(x0, x1, y0, y1, z0, z1, m, top=0):
    n = len(V); V.extend([(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0+top, y0, z1), (x1-top, y0, z1), (x1-top, y1, z1), (x0+top, y1, z1)])
    for f in ((0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)): F.append([n+i for i in f]); I.append(m)
box(-1.7, 1.7, -3.02, 3.02, -.7, .14, 0, .35)
for i in range(8): box(-1.25, 1.25, -2.75+i*.75, -2.5+i*.75, .1, .22, 1)
for s in (-1, 1): box(s*.78-.05, s*.78+.05, -3.02, 3.02, .2, .36, 2)
me = bpy.data.meshes.new('P_Rail_Track'); me.from_pydata(V, [], F); [me.materials.append(m) for m in M]; me.polygons.foreach_set('material_index', I); o = bpy.data.objects.new('P_Rail_Track', me); bpy.context.collection.objects.link(o)
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB'); print('KEPT', [o.name for o in bpy.data.objects])
