"""Bakes whole-body moves out of Mixamo FBX files, as turns away from the T-pose, so any body with the same joints can play them.

blender -b --python tools/export_moves.py -- <Animations dir> <output json>
"""
import bpy, json, os, sys
from mathutils import Quaternion

src, out = sys.argv[sys.argv.index('--') + 1:][:2]
MOVES = {'roll': ('roll', 2), 'slide': ('slide', 2), 'revive': ('reviving', 5), 'rise': ('prone/prone_to_crouch', 3), 'drop': ('prone/couch_to_prone', 3), 'prone': ('prone/prone_firing_rifle', 10), 'crawl': ('prone/prone_forward', 3), 'vault': ('jump_over', 3), 'swim': ('swim', 2), 'float': ('swim_idle', 3)}
BONES = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase']
R = {}
for name, (file, every) in MOVES.items():
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=os.path.join(src, file + '.fbx'))
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); act = bpy.data.actions[0]; a, b = map(int, act.frame_range); scene = bpy.context.scene
    W = arm.matrix_world.copy(); rest = {n: (W @ arm.data.bones['mixamorig:' + n].matrix_local) for n in BONES}; tall = rest['Hips'].translation.z; q, hip = [], []; last = {}
    for f in range(a, b + 1, every):
        scene.frame_set(f); dg = arm.evaluated_get(bpy.context.evaluated_depsgraph_get()); row = []
        for n in BONES:
            d = (W @ dg.pose.bones['mixamorig:' + n].matrix).to_quaternion() @ rest[n].to_quaternion().inverted(); d.normalize()
            if n in last and last[n].dot(d) < 0: d.negate()
            last[n] = d; row += [round(v, 3) for v in (d.x, d.z, -d.y, d.w)]          # Blender's up to the game's up
        p = (W @ dg.pose.bones['mixamorig:Hips'].matrix).translation; q.append(row); hip.append([round(v / tall, 3) for v in (p.x, p.z, -p.y)])
    R[name] = {'fps': 30 / every, 'q': q, 'hip': hip}; print('MOVE', name, len(q), [h[1:] for h in hip][:: max(1, len(q) // 18)])
json.dump({'bones': BONES, 'moves': R}, open(out, 'w'), separators=(',', ':')); print('SIZE', os.path.getsize(out))
