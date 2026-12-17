"""Pulls the rigged characters, animation clips and props out of Assets.blend.

blender -b --python tools/export_characters.py -- <Assets.blend> <output dir> [war | modern]

The source hands have no finger bones, so a knuckle is cut into each finger block and
"GripL"/"GripR" shape keys curl it. The game drives those as morph targets.
"""
import bpy, bmesh, math, os, sys
from mathutils import Vector, Matrix

src, out = sys.argv[sys.argv.index('--') + 1:][:2]
CHARS = {'SKM_Man_Soldier_Ge': 'Soldier', 'SKM_Man_Soldier_Us': 'Infantry'} if 'war' in sys.argv else {'SKM_Man_Swat': 'Pact', 'SKM_Man_Soldier': 'Coalition'} if 'modern' in sys.argv else {'SKM_Man_Swat': 'Swat', 'SKM_Man_Soldier': 'Soldier', 'SKM_Man_Soldier_Us': 'Infantry', 'SKM_Woman_Scifi_Goggles': 'Operative'}
CLIPS = {'idle-standing': 'idle', 'walk-cycle': 'walk', 'run-cycle': 'run'}
PROPS = ['Training_Dummie_Empire', 'Shotgun_Bullet', 'Pistol_Bullet']

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 30
with bpy.data.libraries.load(src, link=False) as (a, b):
    b.objects = ['SKM_Armature'] + list(CHARS) + PROPS
    b.actions = list(CLIPS)
objs = {o.name: o for o in b.objects}
for o in objs.values():
    scene.collection.objects.link(o)
wanted = set(b.objects)
for o in list(bpy.data.objects):
    if o not in wanted:
        bpy.data.objects.remove(o)

# Materials in the pack are flat colours routed through leftover nodes: rebuild them cleanly.
for m in bpy.data.materials:
    if not m.node_tree:
        continue
    nodes = m.node_tree.nodes
    rgb = next((n.outputs[0].default_value[:] for n in nodes if n.type == 'RGB'), None)
    pr = next((n for n in nodes if n.type == 'BSDF_PRINCIPLED'), None)
    em = next((n for n in nodes if n.type == 'EMISSION'), None)
    col = rgb or (pr and pr.inputs['Base Color'].default_value[:]) or (em and em.inputs['Color'].default_value[:]) or (.5, .5, .5, 1)
    nodes.clear()
    p = nodes.new('ShaderNodeBsdfPrincipled'); o = nodes.new('ShaderNodeOutputMaterial')
    m.node_tree.links.new(p.outputs[0], o.inputs[0])
    p.inputs['Base Color'].default_value = (*col[:3], 1)
    p.inputs['Roughness'].default_value = .78
    p.inputs['Metallic'].default_value = 0
    if em:
        p.inputs['Emission Color'].default_value = (*col[:3], 1); p.inputs['Emission Strength'].default_value = 1.5
    print('MAT', m.name, [round(c, 3) for c in col[:3]])

arm = objs['SKM_Armature']
KNUCKLE, MID = .822, .864

def curl(co, s):
    """Curl a rest-pose hand vertex (s=+1 left, -1 right) toward the palm (-Z)."""
    p = Vector((co.x * s, co.y, co.z))
    if p.x < .775:
        return co.copy()
    if p.y < -.026 and p.x < .86:                       # thumb: swing under to oppose the fingers
        pivot = Vector((.78, -.03, 1.39))
        q = Matrix.Rotation(math.radians(28), 3, 'Y') @ (p - pivot)
        q = Matrix.Rotation(math.radians(-14), 3, 'Z') @ q
        p = q + pivot
    elif p.x > KNUCKLE - .002:
        k1 = Vector((KNUCKLE - .004, 0, 1.388)); k2 = Vector((MID, 0, 1.376))
        r1 = Matrix.Rotation(math.radians(62), 3, 'Y'); r2 = Matrix.Rotation(math.radians(78), 3, 'Y')
        y = p.y; p.y = 0
        if p.x > MID + .002:
            p = r2 @ (p - k2) + k2
        p = r1 @ (p - k1) + k1
        p.y = y
    return Vector((p.x * s, p.y, p.z))

for name, nice in CHARS.items():
    o = objs[name]
    o.data = o.data.copy()
    mw = o.matrix_world.copy()
    o.data.transform(arm.matrix_world.inverted() @ mw); o.parent = arm; o.matrix_parent_inverse = Matrix(); o.matrix_basis = Matrix()
    bm = bmesh.new(); bm.from_mesh(o.data)
    for s in (1, -1):
        faces = [f for f in bm.faces if all(v.co.x * s > .79 for v in f.verts)]
        geom = set(faces) | {e for f in faces for e in f.edges} | {v for f in faces for v in f.verts}
        bmesh.ops.bisect_plane(bm, geom=list(geom), plane_co=(MID * s, 0, 0), plane_no=(s, 0, 0), dist=1e-5)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    bm.to_mesh(o.data); bm.free(); o.data.validate()
    o.shape_key_add(name='Basis')
    for key, s in (('GripL', 1), ('GripR', -1)):
        sk = o.shape_key_add(name=key, from_mix=False)
        for i, v in enumerate(o.data.vertices):
            if v.co.x * s > .7:
                sk.data[i].co = curl(v.co, s)
    o.name = nice; o.data.name = nice

for act in list(bpy.data.actions):
    base = act.name
    if base in CLIPS: act.name = CLIPS[base]
    else: bpy.data.actions.remove(act)
arm.name = 'Rig'
arm.animation_data_create()
arm.data.pose_position = 'POSE'
for pb in arm.pose.bones: pb.matrix_basis = Matrix()

def export(path, sel, **kw):
    bpy.ops.object.select_all(action='DESELECT')
    for o in sel: o.hide_set(False); o.hide_viewport = False; o.select_set(True)
    bpy.context.view_layer.objects.active = sel[0]
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_apply=False, **kw)

export(os.path.join(out, 'soldiers.glb' if 'war' in sys.argv else 'soldiers_modern.glb' if 'modern' in sys.argv else 'characters.glb'), [arm] + [objs[n] for n in CHARS], export_animations=True, export_animation_mode='ACTIONS',
       export_morph=True, export_morph_normal=True, export_skins=True, export_influence_nb=4, export_optimize_animation_size=False, export_frame_range=False, export_anim_slide_to_zero=True)

if 'war' in sys.argv or 'modern' in sys.argv: sys.exit()

# Props. The dummy is split so the body can rock on its stand.
d = objs['Training_Dummie_Empire']
d.parent = None; d.data = d.data.copy(); d.data.transform(Matrix.Translation(-d.matrix_world.translation) @ d.matrix_world); d.matrix_world = Matrix()
bm = bmesh.new(); bm.from_mesh(d.data); bm.verts.ensure_lookup_table()
seen = set(); islands = []
for v in bm.verts:
    if v in seen: continue
    st = [v]; isl = []
    seen.add(v)
    while st:
        x = st.pop(); isl.append(x)
        for e in x.link_edges:
            w = e.other_vert(x)
            if w not in seen: seen.add(w); st.append(w)
    islands.append(isl)
low = []
for isl in islands:
    zs = [v.co.z for v in isl]; print('ISLAND', len(isl), round(min(zs), 3), round(max(zs), 3), [round(min(v.co.x for v in isl), 2), round(max(v.co.x for v in isl), 2)])
    if max(zs) < .4: low += isl
lowset = set(low)
b2 = bm.copy(); b2.verts.ensure_lookup_table(); idx = {v.index for v in low}
bmesh.ops.delete(bm, geom=low, context='VERTS')
bmesh.ops.delete(b2, geom=[v for v in b2.verts if v.index not in idx], context='VERTS')
base = bpy.data.objects.new('DummyBase', d.data.copy()); scene.collection.objects.link(base)
b2.to_mesh(base.data); bm.to_mesh(d.data); d.name = 'DummyBody'
print('MATS', [m.name for m in d.data.materials])
for n, nice in (('Shotgun_Bullet', 'ShellShotgun'), ('Pistol_Bullet', 'ShellBrass')):
    o = objs[n]; o.parent = None; o.data = o.data.copy(); sc = o.matrix_world.to_scale(); o.matrix_world = Matrix.Diagonal((*sc, 1)); o.name = nice
export(os.path.join(out, 'props.glb'), [d, base, objs['Shotgun_Bullet'], objs['Pistol_Bullet']], export_animations=False)
