"""What fights on Amber Coast, and what lies there: the missile APC, a gunship and a stealth bomber; three warships; the
jumbo jet that came down on the beach, and the oil rig with its deck to stand on.

blender -b --python tools/export_gulf.py -- <Vehicles folder> <repo folder> [check] [folder for the pictures]

Writes public/models/gulf.glb (vehicles, cut like export_modern.py does it), public/models/ships/gulf.glb (ships and hulks, every
corner carries its colour, one material) and src/war/hulks.json (where you can stand on them and what is a wall).
Ships: the bow is +x in Blender and in the glTF, like the naval pack; a turret is <Name>_Yaw with <Name>_Pitch inside it.
The guided missile destroyer is not from any library: it is built here, plate by plate.
"""
import os, sys, json, statistics
HERE = os.path.dirname(os.path.abspath(__file__)); text = open(os.path.join(HERE, 'export_modern.py'), encoding='utf8').read()
argv = sys.argv[sys.argv.index('--') + 1:]; REPO = argv[1]; ONLY = next((a[5:].split(',') for a in argv if a.startswith('only=')), None); wants = lambda k: not ONLY or k in ONLY      # only=vehicles,ships,jumbo,rig: look at some of it, write nothing; with `write`, only=vehicles writes their file
exec(text.split('# name in the game:')[0])                                        # imports, src, out, CHECK
APC = dict(file='Military', obj='Military_003', turn=math.pi / 2, turret=lambda c: c.z > 2.1 and abs(c.x) < .5 and c.y < -.9, gun=lambda c: c.z > 2.22 and c.y < .3 and (abs(c.x) > .3 or c.z > 2.5),
           ring=(0, -1.42, 1.95), trunnion=(0, -1.42, 2.42))
VEHICLES = {'Badger': APC} if wants('vehicles') else {}; CARS = []
AIR = {}
if wants('vehicles'): AIR = {'Reaper': dict(obj='Aircraft_012', red=True, fix=180), 'Shade': dict(obj='Aircraft_016')}
PARTS_ = ('bpy.ops.wm' + text.split('\nbpy.ops.wm', 1)[1].split('# The anti-aircraft tank comes')[0]).split('for name, A in AIR.items():')
exec(PARTS_[0].replace('rgb = (.2, .2, .19)', 'rgb = (.31, .35, .21)'))                        # the gunship's red becomes the green that the game paints over
level_ = level; level = lambda vs: level_(vs) if len(vs) > 4000 else 0                # the gunship is banked in the library; the bomber is laid flat here:
if 'Shade' in AIR:
    import numpy as np
    o = objs['Aircraft_016']; P = np.array([v.co[:] for v in o.data.vertices]); w, E = np.linalg.eigh(np.cov((P - P.mean(0)).T)); up_, fore, span = E[:, 0], E[:, 1], E[:, 2]      # thin, then short, then wide
    up_ = up_ if up_[2] > 0 else -up_; span = np.cross(fore, up_); o.data.transform(Matrix((span.tolist(), fore.tolist(), up_.tolist())).to_4x4())
exec('for name, A in AIR.items():' + PARTS_[1])
if 'Reaper' in AIR:                                                                   # its rotor: everything above the mast, but not the tail
    o = next(o for o in DONE if o.name == 'Reaper_Hull'); ro = split(o.data, lambda c: c.z > .66 and c.y > -5.1); vs = [v.co for v in ro.vertices]; hub = Vector((.1, 1.2, .8))
    for i in range(6000): far = max(vs, key=lambda v: (v.x - hub.x) ** 2 + (v.y - hub.y) ** 2) if i < 300 else far; hub.x += (far.x - hub.x) / (i + 8) * (i < 300); hub.y += (far.y - hub.y) / (i + 8) * (i < 300)
    print('REAPER HUB', [round(q, 2) for q in hub], 'radius', round(max(math.hypot(v.x - hub.x, v.y - hub.y) for v in vs), 2)); xs = [v.co.x for v in o.data.vertices if -4 < v.co.y < -2]; cx = (min(xs) + max(xs)) / 2; print('REAPER OFF', round(cx, 2)); o.data.transform(Matrix.Translation((-cx, 0, 0))); ro.transform(Matrix.Translation((-cx, 0, 0))); put('Reaper_Rotor', ro, hub - Vector((cx, 0, 0)))
tri = lambda o: sum(len(p.vertices) - 2 for p in o.data.polygons)
for o in DONE: print('DONE', o.name, tri(o), [round(d, 2) for d in o.dimensions], [round(x, 2) for x in o.location])
for o in list(scene.collection.objects):
    if o not in DONE: bpy.data.objects.remove(o)
def pick(obs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
if not ONLY or 'write' in argv: pick(DONE); bpy.ops.export_scene.gltf(filepath=os.path.join(REPO, 'public/models/gulf.glb'), export_format='GLB', use_selection=True, export_yup=True, export_apply=False, export_materials='EXPORT')

# --- ships -------------------------------------------------------------------------------------------------------------------
LAND = DONE[:]; AFLOAT = []; _hues = {}
def hue(r, g, b):
    """A colour as you see it on the screen."""
    k = (r, g, b)
    if k not in _hues: m = _hues[k] = bpy.data.materials.new('h'); m.diffuse_color = (*[(c / 12.92 if c < .04045 else ((c + .055) / 1.055) ** 2.4) for c in k], 1)
    return _hues[k]
PAINT = bpy.data.materials.new('Ship'); PAINT.use_nodes = True; _n = PAINT.node_tree; _p = _n.nodes['Principled BSDF']; _p.inputs['Roughness'].default_value = .62; _a = _n.nodes.new('ShaderNodeVertexColor'); _a.layer_name = 'Col'; _n.links.new(_a.outputs[0], _p.inputs['Base Color'])
def painted(me):
    """The plain colour of every face goes into its corners, so a ship is one drawing."""
    C = me.color_attributes.get('Col') or me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER'); cols = [m.diffuse_color[:] for m in me.materials]
    for p in me.polygons:
        for li in p.loop_indices: C.data[li].color = cols[min(p.material_index, len(cols) - 1)]
        p.use_smooth = False
    me.polygons.foreach_set('material_index', [0] * len(me.polygons)); me.materials.clear(); me.materials.append(PAINT); me.color_attributes.active_color = C; return me
def node(name, at=(0, 0, 0), parent=None, me=None):
    o = bpy.data.objects.new(name, painted(me) if me else None); o.location = at; scene.collection.objects.link(o); o.parent = parent; AFLOAT.append(o); return o
def moved(me, at): me.transform(Matrix.Translation(-Vector(at))); return me

class Yard:
    """Plates welded into one mesh."""
    def __init__(self): self.v, self.f, self.c = [], [], []
    def face(self, pts, col): n = len(self.v); self.v += [tuple(p) for p in pts]; self.f.append(list(range(n, n + len(pts)))); self.c.append(col)
    def hexa(self, lo, hi, col, top=None, sides=None):
        """Four corners below, four above, counter-clockwise from above."""
        self.face(hi, top or col); self.face(lo[::-1], col)
        for i in range(4): self.face([lo[i], lo[(i + 1) % 4], hi[(i + 1) % 4], hi[i]], (sides or {}).get(i, col))
    def block(self, x0, x1, w, z0, z1, col, top=None, front=0, back=0, side=0, y=0, sides=None):
        """A deckhouse whose walls lean in: `front`, `back`, `side` metres at the top. Sides: 0 starboard, 1 front, 2 port, 3 back."""
        lo = [(x0, y - w, z0), (x1, y - w, z0), (x1, y + w, z0), (x0, y + w, z0)]; hi = [(x0 + back, y - w + side, z1), (x1 - front, y - w + side, z1), (x1 - front, y + w - side, z1), (x0 + back, y + w - side, z1)]; self.hexa(lo, hi, col, top, sides)
    def tube(self, a, b, r, col, r2=None, n=10, cap=None):
        a, b = Vector(a), Vector(b); d = (b - a).normalized(); u = d.orthogonal().normalized(); w = d.cross(u); r2 = r if r2 is None else r2; T = [i * math.tau / n for i in range(n)]
        A = [a + (u * math.cos(t) + w * math.sin(t)) * r for t in T]; B = [b + (u * math.cos(t) + w * math.sin(t)) * r2 for t in T]
        for i in range(n): j = (i + 1) % n; self.face([A[i], A[j], B[j], B[i]], col)
        self.face(B, cap or col); self.face(A[::-1], cap or col)
    def dome(self, c, r, col, n=10, m=4):
        P = lambda i, j: (c[0] + r * math.cos(i * math.tau / n) * math.cos(j * math.pi / 2 / m), c[1] + r * math.sin(i * math.tau / n) * math.cos(j * math.pi / 2 / m), c[2] + r * math.sin(j * math.pi / 2 / m))
        for j in range(m):
            for i in range(n): self.face([P(i, j), P(i + 1, j), P(i + 1, j + 1)] + ([P(i, j + 1)] if j < m - 1 else []), col)
    def mesh(self, name):
        me = bpy.data.meshes.new(name); me.from_pydata(self.v, [], self.f); mats = []
        for c in self.c:
            if c not in mats: mats.append(c)
        for c in mats: me.materials.append(c)
        me.polygons.foreach_set('material_index', [mats.index(c) for c in self.c]); me.update(); return me

G, GD, GL, DECK, BOOT, KEEL, DARK, GLASS, WHITE, YEL = hue(.5, .54, .57), hue(.4, .44, .47), hue(.6, .64, .66), hue(.25, .27, .29), hue(.08, .08, .09), hue(.36, .13, .1), hue(.12, .13, .14), hue(.06, .1, .14), hue(.82, .84, .84), hue(.8, .6, .12)
def sovereign():
    """The guided missile destroyer: 116 metres, walls that lean in to hide from radar, missiles under the deck, a mortar turret amidships."""
    # stations from the stern: x, half width at the deck, at the water, below it, at the keel; heights of the deck and the keel
    Y = Yard(); S = [(-57, 6.3, 6.0, 5.6, 3.2, 4.2, -1.0), (-50, 6.9, 6.7, 6.4, 4.4, 4.2, -2.6), (-20, 7.5, 7.3, 7.0, 5.2, 4.2, -3.2), (14, 7.6, 7.3, 7.0, 5.0, 4.35, -3.2), (30, 7.0, 6.2, 5.8, 3.6, 4.8, -3.2), (42, 5.4, 4.0, 3.5, 1.7, 5.5, -3.2), (51, 3.0, 1.6, 1.2, .4, 6.2, -2.6), (59, .2, .15, .1, .05, 7.1, 0)]
    for (xa, *a), (xb, *b) in zip(S, S[1:]):
        za, zb = [a[4], .45, -.15, a[5]], [b[4], .45 if xb < 58 else 1.2, -.15 if xb < 58 else .6, b[5]]
        for s in (-1, 1):
            turn = lambda q: q if s > 0 else q[::-1]
            for k, col in ((0, G), (1, BOOT), (2, KEEL)): Y.face(turn([(xa, s * a[k], za[k]), (xb, s * b[k], zb[k]), (xb, s * b[k + 1], zb[k + 1]), (xa, s * a[k + 1], za[k + 1])]), col)
            if xa >= 30: q = turn([(xa, s * (a[0] + .12), za[0] + .9), (xb, s * (b[0] + .12), zb[0] + .9), (xb, s * b[0], zb[0]), (xa, s * a[0], za[0])]); Y.face(q, GL); Y.face(q[::-1], GD)      # a low wall round the fore deck
        Y.face([(xa, -a[0], za[0]), (xb, -b[0], zb[0]), (xb, b[0], zb[0]), (xa, a[0], za[0])], DECK); Y.face([(xa, a[3], za[3]), (xb, b[3], zb[3]), (xb, -b[3], zb[3]), (xa, -a[3], za[3])], KEEL)
    Y.face([(-57, -6.3, 4.2), (-57, 6.3, 4.2), (-57, 6.0, .45), (-57, -6.0, .45)], G); Y.face([(-57, -6.0, .45), (-57, 6.0, .45), (-57, 3.2, -1), (-57, -3.2, -1)], KEEL)
    # helicopter deck
    for i in range(24): t, u = i * math.tau / 24, (i + 1) * math.tau / 24; Y.face([(-46 + r * math.cos(q), r * math.sin(q), 4.24) for r, q in ((4.4, t), (4.9, t), (4.9, u), (4.4, u))], WHITE)
    for x0, x1, y0, y1 in ((-47.9, -44.1, -1.7, -1.1), (-47.9, -44.1, 1.1, 1.7), (-46.3, -45.7, -1.1, 1.1)): Y.face([(x0, y0, 4.25), (x1, y0, 4.25), (x1, y1, 4.25), (x0, y1, 4.25)], WHITE)
    for s in (-1, 1): Y.face([(-56, s * 5.6 - .08, 4.24), (-36, s * 6.4 - .08, 4.24), (-36, s * 6.4 + .08, 4.24), (-56, s * 5.6 + .08, 4.24)], YEL)
    # hangar, the main house, the funnel, the bridge, the mast
    Y.block(-35, -19, 6.1, 4.2, 9.8, G, DECK, front=.6, back=.5, side=1.0); Y.block(-35.15, -34.5, 3.6, 4.3, 8.4, DARK, side=.1, back=.3)
    Y.block(-9.5, 23, 6.9, 4.3, 10.2, G, DECK, front=3.2, back=.8, side=1.25)
    Y.block(-8.4, 1, 3.9, 10.2, 15.4, GL, DARK, front=1.6, back=1.6, side=1.1); Y.block(-6.4, -.9, 2.4, 15.4, 16.1, DARK, side=.2)
    Y.block(3, 19.4, 5.5, 10.2, 11.7, G, DECK, front=.5, back=.2, side=.25); Y.block(3.2, 18.9, 5.25, 11.7, 12.9, GLASS, front=.5, back=.2, side=.22); Y.block(3.4, 18.4, 5.03, 12.9, 14.2, G, DECK, front=.5, back=.2, side=.3)
    Y.block(4.2, 13.2, 3.7, 14.2, 23.2, GL, GD, front=2.8, back=2.2, side=2.35)
    for s in (-1, 1):                                                                  # radar faces let into the mast
        lo = [(6.8, 2.88, 16.1), (10.6, 2.88, 16.1), (10.6, 3.28, 16.1), (6.8, 3.28, 16.1)]; hi = [(7.2, 1.9, 19.9), (10.2, 1.9, 19.9), (10.2, 2.3, 19.9), (7.2, 2.3, 19.9)]; flip = lambda q: q if s > 0 else [(x, -y, z) for x, y, z in (q[3], q[2], q[1], q[0])]; Y.hexa(flip(lo), flip(hi), GD)
    Y.hexa([(12.3, -1.7, 16.1), (12.75, -1.7, 16.1), (12.75, 1.7, 16.1), (12.3, 1.7, 16.1)], [(11.2, -1.2, 19.9), (11.6, -1.2, 19.9), (11.6, 1.2, 19.9), (11.2, 1.2, 19.9)], GD)
    Y.tube((8.6, 0, 23.2), (8.6, 0, 25), .5, GD, .35); Y.tube((8.6, 0, 25), (8.6, 0, 30), .12, GD, .05, 6); Y.block(7.9, 9.3, 4.4, 22.3, 22.7, GD, side=.1)
    for s in (-1, 1): Y.tube((8.6, s * 4, 22.6), (8.6, s * 4, 25.4), .07, GD, .04, 5); Y.dome((-3.5, s * 4.9, 10.2), .95, WHITE); Y.dome((4.4, s * 3.9, 14.2), .8, WHITE); Y.dome((-22, s * 3.8, 9.8), 1.0, WHITE)
    # missiles in the deck: hatches in rows, ahead of the bridge and on the hangar
    def cells(x0, x1, w, z, nx, ny):
        Y.block(x0, x1, w, z - .6, z, GD, DARK, side=.15, front=.15, back=.15); lx, ly = (x1 - x0 - .5) / nx, (2 * w - .5) / ny
        for i in range(nx):
            for j in range(ny): a0 = x0 + .25 + i * lx + .1; Y.block(a0, a0 + lx - .2, (ly - .2) / 2, z, z + .07, GL, y=-w + .25 + (j + .5) * ly)
    cells(25, 34, 3.6, 5.5, 6, 4); cells(-33.5, -25.5, 3.2, 10.3, 5, 4)
    # missiles against ships in slanted tubes amidships, life rafts, windows along the house
    for k in range(2):
        for j in range(2): Y.tube((-12.6 + j * .95, -1.2, 4.75 + k * .95), (-12.6 + j * .95, 6.0, 6.2 + k * .95), .42, GL, n=8, cap=DARK)
    for s in (-1, 1):
        for x in (-29, -27.2, -8, -6.2, 20.4): Y.tube((x, s * 6.6, 4.9), (x + 1.4, s * 6.6, 4.9), .42, WHITE, n=8)
        for x in range(0, 17, 2): w = lambda z: 6.9 - 1.25 * (z - 4.3) / 5.9; q = [(x, s * (w(7.4) + .03), 7.4), (x + 1, s * (w(7.4) + .03), 7.4), (x + 1, s * (w(8.2) + .03), 8.2), (x, s * (w(8.2) + .03), 8.2)]; Y.face(q if s < 0 else q[::-1], GLASS)
    Y.tube((52, 0, 6.2), (52, 0, 6.9), .35, DARK); Y.block(49, 50.4, .8, 6.1, 6.5, GD)
    side = lambda x, z: (7.0 + (5.4 - 7.0) * (x - 30) / 12) * (z - .45) / (5 - .45) + (6.2 + (4.0 - 6.2) * (x - 30) / 12) * (1 - (z - .45) / (5 - .45))      # the hull there: the number on the bow
    for s in (-1, 1):
        for x, w in ((33.4, .45), (34.8, 1.3), (37.2, .45)): q = [(a, s * (side(a, z) + .22), z) for a, z in ((x, 1.9), (x + w, 1.9), (x + w, 3.8), (x, 3.8))]; Y.face(q if s < 0 else q[::-1], WHITE)
    root = node('sovereign'); node('Sovereign_Hull', parent=root, me=Y.mesh('sov'))
    # 127 mm gun in a faceted turret
    T = Yard(); T.tube((0, 0, -.3), (0, 0, .35), 2.1, GD, n=14); T.block(-3.1, 2.5, 1.9, .3, 2.7, G, GL, front=1.9, back=.7, side=.75); yaw = node('Main_Yaw', (41.5, 0, 5.45), root, T.mesh('my'))
    P = Yard(); P.tube((-.2, 0, 0), (2.4, 0, 0), .34, GD, .3); P.tube((2.4, 0, 0), (7.6, 0, 0), .17, GD, .14); P.tube((7.4, 0, 0), (7.9, 0, 0), .2, DARK); node('Main_Pitch', (1.1, 0, 1.35), yaw, P.mesh('mp'))
    # two automatic guns: a white dome over six barrels
    for nm, at in (('CiwsA', (19.0, 0, 14.2)), ('CiwsB', (-22.5, 0, 9.8))):
        T = Yard(); T.tube((0, 0, 0), (0, 0, .5), 1.1, GD, .95, 12); [T.hexa([(-.5, s * .62 - .14, .5), (.5, s * .62 - .14, .5), (.5, s * .62 + .14, .5), (-.5, s * .62 + .14, .5)], [(-.3, s * .62 - .14, 1.9), (.3, s * .62 - .14, 1.9), (.3, s * .62 + .14, 1.9), (-.3, s * .62 + .14, 1.9)], GL) for s in (-1, 1)]; yaw = node(f'{nm}_Yaw', (17.2, 0, 14.2) if nm == 'CiwsA' else at, root, T.mesh(nm))
        P = Yard(); P.tube((-.4, 0, .1), (-.4, 0, 1.35), .48, WHITE, n=12); P.dome((-.4, 0, 1.35), .48, WHITE, 12, 3); P.block(-.75, .55, .4, -.35, .3, GD, side=.05)
        for k in range(6): t = k * math.tau / 6; P.tube((.5, .12 * math.cos(t), -.05 + .12 * math.sin(t)), (2.1, .12 * math.cos(t), -.05 + .12 * math.sin(t)), .045, DARK, n=5)
        P.tube((1.2, 0, -.05), (1.3, 0, -.05), .2, DARK); node(f'{nm}_Pitch', (0, 0, 1.45), yaw, P.mesh(nm + 'p'))
    # the twin mortar, and the radar bar that turns
    T = Yard(); T.tube((0, 0, -.1), (0, 0, .4), 1.9, GD, n=14); T.block(-2.1, 2.1, 1.7, .35, 1.9, G, GL, front=1.1, back=.4, side=.5); yaw = node('Mortar_Yaw', (-16.0, 0, 4.25), root, T.mesh('mo'))
    P = Yard()
    for s in (-1, 1): P.tube((-.2, s * .5, 0), (3.2, s * .5, 0), .24, GD, .2); P.tube((3.1, s * .5, 0), (3.4, s * .5, 0), .27, DARK)
    node('Mortar_Pitch', (.1, 0, 1.4), yaw, P.mesh('mop'))
    R = Yard(); R.block(-.25, .25, 2.6, 0, .9, GL); R.tube((0, 0, -1.4), (0, 0, 0), .2, GD); node('Radar', (13.6, 0, 15.6), root, R.mesh('ra'))
    for n, at in (('Wake_Stern', (-57, 0, 0)), ('Bow_Splash', (56, 0, 0)), ('Smoke_01', (-4.6, 0, 16.3)), ('Smoke_02', (-2.6, 0, 16.3))): node(n + '_sov', at, root)

def library(name): o = load('Ships & Boats', [name])[name]; bpy.context.view_layer.update(); return o
def corner(o): pts = [o.matrix_world @ v.co for v in o.data.vertices]; return Vector([min(p[k] for p in pts) for k in range(3)]), Vector([max(p[k] for p in pts) for k in range(3)])
def corvette():
    """The patrol ship of the library, 74 metres: a twin gun forward, two smaller ones aft."""
    o = library('Ship_001'); lo, _ = corner(o); WL = 3.3
    R = Matrix.Rotation(math.radians(.8), 4, 'Z'); me = baked(o, R @ Matrix.Translation(-(lo + Vector((36.9, 14.28, WL))))); at = lambda x, y, z: R @ Vector((x - 36.9, y - 14.28, z - WL))
    split(me, lambda c: abs(c.y) > 8.5)                                              # crumbs beside the model
    root = node('corvette')
    for nm, c, zp, turn in (('Fore', (55.4, 14.0, 8.66), 10.4, 0), ('AftP', (15.23, 16.66, 10.97), 11.75, 120), ('AftS', (15.17, 12.38, 10.97), 11.75, -122)):
        C = at(*c); big = nm == 'Fore'; b = C.z + .02
        g = split(me, (lambda p: b < p.z < b + 3.6 and abs(p.y - C.y) < 2.2 and -3 < p.x - C.x < 6.5 and not (p.z < b + .95 and p.x > C.x + 2.3)) if big else (lambda p: b < p.z < b + 2 and (p.x - C.x) ** 2 + (p.y - C.y) ** 2 < 2.9 ** 2 and p.x < C.x + 2.2))
        far = 3 if big else 2.4; skirt = {f.index for f in me.polygons if (lambda V: all(math.hypot(v.x - C.x, v.y - C.y) < far for v in V) and max(v.z for v in V) > C.z + .05 and C.z - 1.5 < min(v.z for v in V) < C.z)([me.vertices[i].co for i in f.vertices])}      # the mount's skirt reaches down into the deck: by its middle it looked like hull
        mid = {tuple(round(q, 4) for q in me.polygons[i].center) for i in skirt}; g = joined(g, split(me, lambda p: tuple(round(q, 4) for q in p) in mid)) if mid else g; print('SKIRT', nm, len(skirt))
        g.transform(Matrix.Rotation(math.radians(-turn), 4, 'Z') @ Matrix.Translation(-C));
        if not big:                                                                   # the barrel says which way it really points
            f = max((v.co for v in g.vertices), key=lambda q: math.hypot(q.x, q.y)); g.transform(Matrix.Rotation(-math.atan2(f.y, f.x), 4, 'Z'))
        bar = split(g, lambda p: p.x > (-.28 if big else .04) and p.z > zp - c[2] and abs(p.y) < (1.1 if big else .5)); pv = (.2, 0, 2.28) if big else (.12, 0, 1.0)
        print('TURRET', nm, len(g.polygons), len(bar.polygons), 'at', [round(q, 2) for q in C], 'barrel', [[round(f_(v.co[i] for v in bar.vertices), 2) for i in range(3)] for f_ in (min, max)])
        yaw = node(f'{nm}_Yaw', C, root, g); node(f'{nm}_Pitch', pv, yaw, moved(bar, pv))
    node('Corvette_Hull', parent=root, me=me); Y = Yard()
    for k in range(2):                                                                # four missiles in slanted tubes on the after deck, then the mortar
        for j in range(2): Y.tube((-27.9 + j, -3.4, 4.75 + k * .95), (-27.9 + j, 3.6, 6.2 + k * .95), .42, GL, n=8, cap=DARK)
    node('Corvette_Boxes', parent=root, me=Y.mesh('box'))
    T = Yard(); T.tube((0, 0, -.2), (0, 0, .35), 1.5, GD, n=14); T.block(-1.6, 1.6, 1.3, .3, 1.5, G, GL, front=.9, back=.3, side=.4); yaw = node('Mortar_Yaw', (-31.6, 0, 4.6), root, T.mesh('cmo')); P = Yard(); P.tube((-.2, 0, 0), (2.9, 0, 0), .24, GD, .2); P.tube((2.8, 0, 0), (3.1, 0, 0), .27, DARK); node('Mortar_Pitch', (.1, 0, 1.1), yaw, P.mesh('cmop'))
    for n, p in (('Wake_Stern', (-36, 0, 0)), ('Bow_Splash', (33, 0, 0)), ('Smoke_01', (-1.5, 0, 16)), ('Smoke_02', (-4, 0, 13))): node(n + '_cor', p, root)
def typhoon():
    """The missile submarine, 63 metres."""
    K = 2.5; o = library('Ship_006'); lo, hi = corner(o); mid = (lo + hi) / 2
    me = baked(o, Matrix.Scale(K, 4) @ Matrix.Translation(-Vector((mid.x, mid.y, lo.z + 1.62)))); root = node('typhoon'); node('Typhoon_Hull', parent=root, me=me); Y = Yard(); D, L = hue(.16, .17, .18), hue(.3, .32, .34)
    for i in range(6):
        for s in (-1, 1): Y.tube((8.5 + i * 2.3, s * 1.25, 2.0), (8.5 + i * 2.3, s * 1.25, 2.32), .85, L, .8, 12, D)      # hatches of the missile tubes ahead of the sail
    node('Typhoon_Hatches', parent=root, me=Y.mesh('hat'))
    for n, p in (('Wake_Stern', (-30, 0, 0)), ('Bow_Splash', (29, 0, 0))): node(n + '_typ', p, root)
if wants('ships'): sovereign(); corvette(); typhoon()

# --- hulks: things so big that people fight on them ------------------------------------------------------------------------------
STEP = .8; HULKS = {}
class Grid:
    """What you meet looking straight down on a thing, every 80 cm. x is its bow, and the rows run from port to starboard, as in the game."""
    def __init__(self, o, look):
        bpy.context.view_layer.update(); ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = ev.data; hx = max(abs(v.co.x) for v in me.vertices) + .4; hy = max(abs(v.co.y) for v in me.vertices) + .4
        self.nx, self.nz = int(2 * hx / STEP) + 1, int(2 * hy / STEP) + 1; self.cells = [(i, j) for j in range(self.nz) for i in range(self.nx)]; self.H = {}; self.kind = {}
        for i, j in self.cells:
            x, y, z = (i - (self.nx - 1) / 2) * STEP, -(j - (self.nz - 1) / 2) * STEP, 99; self.kind[i, j] = 0
            for _ in range(6):                                                         # railings, cables and the like: look past what is thin
                ok, loc, nor, f = ev.ray_cast(Vector((x, y, z)), Vector((0, 0, -1)))
                if not ok: break
                w = look(loc, nor)
                if w is None: z = loc.z - .05; continue
                self.H[i, j] = loc.z; self.kind[i, j] = w; break
    def boxes(self, test, same, low, high):
        """As few boxes as it takes to cover the squares that pass: [x, z, length, width, foot, height]."""
        used = set(); out_ = []; ok = lambda i, j: i < self.nx and j < self.nz and (i, j) not in used and test(i, j)
        for i, j in self.cells:
            if not ok(i, j): continue
            k = same(i, j); i1, j1 = i, j
            while ok(i1 + 1, j) and same(i1 + 1, j) == k: i1 += 1
            while all(ok(a, j1 + 1) and same(a, j1 + 1) == k for a in range(i, i1 + 1)): j1 += 1
            cs = [(a, b) for a in range(i, i1 + 1) for b in range(j, j1 + 1)]; used.update(cs); lo = min(low(*c) for c in cs); hi = max(high(*c) for c in cs)
            out_.append([round(q, 2) for q in (((i + i1) / 2 - (self.nx - 1) / 2) * STEP, ((j + j1) / 2 - (self.nz - 1) / 2) * STEP, (i1 - i + 1) * STEP, (j1 - j + 1) * STEP, lo, hi - lo)])
        return out_
    def show(self):
        if CHECK:
            for j in range(0, self.nz, 2): print(''.join(' #.'[(0, 2, 1)[self.kind[i, j]]] for i in range(self.nx)))

# The jumbo jet that came down on the beach: broken in three, the cabin open to the sky, a wing torn off. Forward is +x; the sand is z = 0.
def jumbo():
    J = 1.3; o = load('Aircraft', ['Aircraft_001'])['Aircraft_001']; vs = [v.co.copy() for v in o.data.vertices]; M = Matrix.Rotation(straight(vs), 4, 'Z'); vs = [M @ v for v in vs]; mid = Vector([(min(v[k] for v in vs) + max(v[k] for v in vs)) / 2 for k in range(3)])
    me = baked(o, Matrix.Rotation(-math.pi / 2, 4, 'Z') @ Matrix.Translation(-mid) @ M @ o.matrix_world.inverted()); me.transform(Matrix.Scale(J, 4) @ Matrix.Translation((0, 0, 4.5))); SOOT, SEAT, SEAT2, FLOOR, RIB, INSIDE = hue(.1, .095, .09), hue(.16, .27, .46), hue(.12, .2, .36), hue(.34, .33, .32), hue(.42, .44, .45), hue(.5, .49, .46)
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.002); bm.faces.ensure_lookup_table(); seen = set(); isles = []
    for f in bm.faces:
        if f.index in seen: continue
        isle, todo = [], [f]; seen.add(f.index)
        while todo:
            g = todo.pop(); isle.append(g)
            for e in g.edges:
                for h in e.link_faces:
                    if h.index not in seen: seen.add(h.index); todo.append(h)
        isles.append(isle)
    def take(test):
        """The loose pieces whose box passes the test, as a mesh of their own."""
        ids = set()
        for isle in isles:
            p = [v.co for g in isle for v in g.verts]; lo = [min(q[k] for q in p) for k in range(3)]; hi = [max(q[k] for q in p) for k in range(3)]
            if test(lo, hi): ids.update(g.index for g in isle)
        b = bm.copy(); b.faces.ensure_lookup_table(); bmesh.ops.delete(b, geom=[f for f in b.faces if f.index not in ids], context='FACES'); m = bpy.data.meshes.new('j'); b.to_mesh(m); b.free(); [m.materials.append(x) for x in me.materials]; return m
    def slice_(m, co, no, keep):
        """The half of a mesh on one side of a plane."""
        b = bmesh.new(); b.from_mesh(m); bmesh.ops.bisect_plane(b, geom=b.verts[:] + b.edges[:] + b.faces[:], plane_co=co, plane_no=no, clear_outer=keep < 0, clear_inner=keep > 0); r = bpy.data.meshes.new('j'); b.to_mesh(r); b.free(); [r.materials.append(x) for x in m.materials]; return r
    def lined(m):
        """The same skin again a little further in, seen from inside."""
        b = bmesh.new(); b.from_mesh(m)
        for v in b.verts: v.co.y *= .965; v.co.z = 1.9 + (v.co.z - 1.9) * .965
        bmesh.ops.reverse_faces(b, faces=b.faces[:]); r = bpy.data.meshes.new('j'); b.to_mesh(r); b.free(); r.materials.append(INSIDE); r.polygons.foreach_set('material_index', [0] * len(r.polygons)); return r
    PARTS = []; inner = Vector((1, 0, 0))
    def add(m, T=Matrix.Identity(4), burns=(), reach=5):
        """Burnt black round the breaks, then laid where it came to rest."""
        painted(m); C = m.color_attributes['Col'].data
        if burns:
            for l in m.loops:
                q = m.vertices[l.vertex_index].co; d = min((q - Vector(b)).length for b in burns) if burns else 99; k = max(0, 1 - d / reach) * .88; c = C[l.index].color; C[l.index].color = [c[i] * (1 - k) + (.012, .011, .01)[i] * k for i in range(3)] + [1]
        m.transform(T); o = bpy.data.objects.new('jp', m); scene.collection.objects.link(o); PARTS.append(o); return o
    up = lambda m: slice_(m, (0, 0, -.5), (0, 0, 1), 1)                                  # what lies in the sand is not there
    fus = take(lambda lo, hi: hi[0] - lo[0] > 60 or (hi[0] - lo[0] < 1.2 and hi[2] > 0 and abs(hi[1]) < 4.2 and lo[2] > 1))      # the body and its windows
    fin = take(lambda lo, hi: hi[0] < -22 and hi[2] > 4 and hi[0] - lo[0] < 22); wings = take(lambda lo, hi: hi[1] - lo[1] > 60); A, B = -14.0, 14.5; S = Vector((1, .1, .16)).normalized(); S2 = Vector((1, -.12, -.2)).normalized()
    Rz, Rx, Ry = (lambda d: Matrix.Rotation(math.radians(d), 4, 'Z')), (lambda d: Matrix.Rotation(math.radians(d), 4, 'X')), (lambda d: Matrix.Rotation(math.radians(d), 4, 'Y')); T_ = lambda *p: Matrix.Translation(p); about = lambda p, R: T_(*p) @ R @ T_(*[-q for q in p])
    # nose: whole, swung to one side and rolled
    nose = up(slice_(fus, (B, 0, 2), S2, 1)); NT = T_(12, -2.5, -.1) @ about((B, 0, 0), Rz(13) @ Rx(7)); ring = [(B, 3.6 * math.cos(t), 1.9 + 3.6 * math.sin(t)) for t in [k * .63 for k in range(10)]]; add(nose, NT, ring, 6); add(lined(slice_(nose.copy(), (B + 9, 0, 0), inner, -1)), NT)
    Y = Yard(); Y.face([(B + 8, -3.7, -.5), (B + 8, 3.7, -.5), (B + 8, 3.2, 5), (B + 8, 1.5, 6.3), (B + 8, -1.5, 6.3), (B + 8, -3.2, 5)], SOOT); Y.f[-1].reverse(); Y.face([(B + .5, -3.4, .05), (B + 8, -3.4, .05), (B + 8, 3.4, .05), (B + .5, 3.4, .05)], FLOOR); add(Y.mesh('jb'), NT)
    # tail: whole, its fin standing over the surf
    tail = joined(up(slice_(fus, (A, 0, 2), S, -1)), fin); TT = T_(-11, 3, -.7) @ about((A, 0, 0), Rz(-15) @ Rx(-9) @ Ry(2)); ring = [(A, y, z) for _, y, z in ring]; add(tail, TT, ring, 7); add(lined(slice_(slice_(fus, (A, 0, 2), S, -1), (A - 9, 0, 0), inner, 1)), TT)
    Y = Yard(); Y.face([(A - 8, -3.7, -.5), (A - 8, 3.7, -.5), (A - 8, 3.0, 4.6), (A - 8, 1.2, 5.7), (A - 8, -1.2, 5.7), (A - 8, -3.0, 4.6)], SOOT); Y.face([(A - 8, -3.4, .05), (A - .5, -3.4, .05), (A - .5, 3.4, .05), (A - 8, 3.4, .05)], FLOOR); add(Y.mesh('jb'), TT)
    # the middle: walls only, torn at a different height every few metres
    body = up(slice_(slice_(fus, (A, 0, 2), S, 1), (B, 0, 2), S2, -1)); tears = [(2.5, .1), (1.7, -.25), (2.9, .2), (2.2, -.1), (1.5, .3), (2.7, -.3), (2.0, .15), (3.0, -.1)]; w = (B - A + 6) / len(tears)
    for k, (h, lean) in enumerate(tears):
        x0 = A - 3 + k * w
        for s in (-1, 1): q = slice_(slice_(slice_(body, (x0, 0, 0), inner, 1), (x0 + w, 0, 0), inner, -1), (0, 0, 0), (0, s, 0), 1); q = slice_(q, (x0 + w / 2, 0, h if s > 0 else tears[(k * 3 + 2) % 8][0]), Vector((lean * s, 0, 1)).normalized(), -1); fire = [(x0 + w * f, s * 3.6, 3.6) for f in (0, .5, 1)]; add(lined(q)); add(q, burns=fire, reach=2.6)
    Y = Yard(); Y.face([(A + .5, -3.45, .05), (B - .5, -3.45, .05), (B - .5, 3.45, .05), (A + .5, 3.45, .05)], FLOOR); Y.face([(A + 1, -1.1, .07), (B - 1, -1.1, .07), (B - 1, 1.1, .07), (A + 1, 1.1, .07)], hue(.3, .17, .14))
    def seat(Y, x, y, a=0, n=3, down=False):
        for k in range(n):
            yy = y + (k - (n - 1) / 2) * .62; c, s = math.cos(a), math.sin(a); P = lambda u, v, z: (x + u * c - v * s, yy + u * s + v * c, z)
            def box(u0, u1, v0, v1, z0, z1, col, tip=0): Y.hexa([P(u0, v0, z0), P(u1, v0, z0), P(u1, v1, z0), P(u0, v1, z0)], [P(u0 - tip, v0, z1), P(u1 - tip, v0, z1), P(u1 - tip, v1, z1), P(u0 - tip, v1, z1)], col)
            box(-.25, .3, -.28, .28, .3, .5, SEAT); box(-.38, -.22, -.28, .28, .3, .62 if down else 1.15, SEAT2, .12); box(-.2, .2, -.24, .24, .05, .3, DARK)
    rows = [x * 1.75 + A + 2.2 for x in range(15)]
    for i, x in enumerate(rows):
        for s in (-1, 1):
            if (i * 7 + (s > 0) * 3) % 11 in (2, 6, 9): continue                        # some rows were torn out
            seat(Y, x, s * 2.35, down=(i * 5 + s) % 4 == 0)
    solid = len(PARTS); add(Y.mesh('js'))
    # wings: one still on, flat in the sand; the other lies where it stopped
    port = slice_(wings, (0, 3.5, 0), (0, 1, 0), 1); star = slice_(wings, (0, -3.5, 0), (0, 1, 0), -1); add(up(moved_(port, about((0, 3.5, -1.1), Rx(-6.5)) @ T_(0, 0, .75))), burns=[(x, 3.6, 0) for x in (-10, -5, 0, 5, 10)], reach=7)
    add(up(moved_(star, T_(-10, -9, .7) @ about((0, -3.5, -1.1), Rz(-34) @ Rx(6.5)))), burns=[(-12, -12, 0), (-4, -10, 0), (4, -11, 0)], reach=8)
    engines = [take(lambda lo, hi, k=k: 7 < hi[0] - lo[0] < 9.5 and 3.4 < hi[1] - lo[1] < 5 and lo[1] * 1 < k < hi[1]) for k in (-23, -13.6, 13.6, 23)]
    for e, (x, y, a) in zip(engines, ((24, -15, 40), (6, -31, -75), (21, 13, 160), (-19, 22, 15))):
        if not e.vertices: print('NO ENGINE'); continue
        c = sum((v.co for v in e.vertices), Vector()) / len(e.vertices); add(up(moved_(e, T_(x, y, 1.35) @ Rz(a) @ Rx(20) @ T_(*-c))), burns=[(x, y, 3)], reach=3.5)
    Y = Yard()                                                                          # thrown out: plates, seats, suitcases
    for i in range(34):
        r = lambda k: (math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1; x, y = -22 + 52 * r(1), (6 + 17 * r(2)) * (1 if r(3) > .5 else -1); a = r(4) * 6.3; c, s = math.cos(a), math.sin(a); P = lambda u, v, z: (x + u * c - v * s, y + u * s + v * c, z)
        if i % 3 == 0: l, b, h = .9 + 1.6 * r(5), .5 + 1.1 * r(6), .05 + .4 * r(7); Y.hexa([P(-l, -b, 0), P(l, -b, 0), P(l * .7, b, 0), P(-l, b * .8, 0)], [P(-l, -b, .06), P(l, -b, .06 + h), P(l * .7, b, .06 + h), P(-l, b * .8, .06)], WHITE if i % 2 else GD)
        elif i % 3 == 1 and i < 26: seat(Y, x, y, a, 1 + i % 3, i % 2 == 0)
        else: col = [hue(.55, .2, .16), hue(.2, .3, .24), hue(.62, .5, .3), hue(.18, .2, .3)][i % 4]; Y.hexa([P(-.38, -.25, 0), P(.38, -.25, 0), P(.38, .25, 0), P(-.38, .25, 0)], [P(-.38, -.25, .28), P(.38, -.25, .28), P(.38, .25, .28), P(-.38, .25, .28)], col)
    add(Y.mesh('jd')); bare = len(PARTS)
    Y = Yard()                                                                          # ribs of the cabin still standing
    for x, a0, a1 in ((A + 1.2, -.3, 2.2), (A + 6.6, .9, 3.5), (A + 10.3, -.3, 3.45), (A + 17.5, -.3, 1.9), (A + 21, 1.3, 3.5), (B - 1.6, -.3, 3.0)):
        n = 9; pt = lambda t: (x, 3.55 * math.cos(t), 1.9 + 3.7 * math.sin(t)); [Y.tube(pt(a0 + (a1 - a0) * k / n), pt(a0 + (a1 - a0) * (k + 1) / n), .085, RIB, n=5) for k in range(n)]
    ribs = add(Y.mesh('jr'))
    def weld_(obs, name): pick(obs); bpy.ops.object.join(); o = obs[0]; o.name = name; return o
    body = weld_([p for p in PARTS if p != ribs], 'Jumbo'); g = Grid(body, lambda l, n: None if l.z < .02 else 1 if l.z < .55 else 2); top = lambda i, j: g.H[i, j]
    HULKS['jumbo'] = {'walls': g.boxes(lambda i, j: g.kind[i, j] == 2, lambda i, j: round(min(top(i, j), 9) / 1.1), lambda i, j: -1, top)}; g.show(); print('JUMBO walls', len(HULKS['jumbo']['walls'])); body = weld_([body, ribs], 'Jumbo'); AFLOAT.append(body); print('JUMBO tris', tri(body), [round(d) for d in body.dimensions]); bm.free(); return body
def moved_(m, T): m.transform(T); return m
if wants('jumbo'): jumbo()

def oil_rig():
    global g, DZ
    with bpy.data.libraries.load(os.path.join(os.path.dirname(src.rstrip('/\\')), 'Assets.blend')) as (a, b): b.objects = ['Sea_Refinery']
    rig = b.objects[0]; scene.collection.objects.link(rig); bpy.context.view_layer.update(); lo, hi = corner(rig); K = 1.7
    def plain(o, M):
        """The big library paints with materials, not pictures."""
        me = o.data.copy(); me.transform(M @ o.matrix_world); new = []
        for m in me.materials:
            t = m.node_tree.nodes if m and m.node_tree else []; rgb = next((n.outputs[0].default_value[:] for n in t if n.type == 'RGB'), None); pr = next((n for n in t if n.type == 'BSDF_PRINCIPLED'), None); c = rgb or (pr and pr.inputs['Base Color'].default_value[:]) or m.diffuse_color[:]
            q = bpy.data.materials.new('r_' + m.name); q.diffuse_color = (*c[:3], 1); new.append(q)
        for i, q in enumerate(new): me.materials[i] = q
        return me
    R = node('Rig', me=plain(rig, Matrix.Scale(K, 4) @ Matrix.Translation(-Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z))))); zs = {}
    for p in R.data.polygons:
        if p.normal.z > .95: z = round(p.center.z, 1); zs[z] = zs.get(z, 0) + p.area
    zs = sorted(zs.items(), key=lambda q: -q[1])[:6]; print('RIG LEVELS', [(z, round(a)) for z, a in zs]); DZ = zs[0][0]
    g = Grid(R, lambda l, n: 1 if n.z > .9 and abs(l.z - DZ) < .35 else None if DZ < l.z < DZ + .75 or n.z < .3 else 2 if l.z > DZ else 0); on = lambda i, j: g.kind.get((i, j), 0) > 0      # every deck square you can stand on, what is higher is wall, and a rail round the edge
    edge = lambda i, j: g.kind[i, j] == 1 and any(not on(i + a, j + b) for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1)))
    HULKS['rig'] = {'step': STEP, 'nx': g.nx, 'nz': g.nz, 'y': DZ, 'deck': ''.join('1' if on(*c) else '0' for c in g.cells), 'walls': g.boxes(lambda i, j: g.kind[i, j] == 2, lambda i, j: math.ceil((g.H[i, j] - DZ) / 2.5), lambda i, j: DZ - .3, lambda i, j: g.H[i, j]), 'rails': g.boxes(edge, lambda i, j: 0, lambda i, j: DZ - .3, lambda i, j: DZ + 1.1)}; g.show(); print('RIG walls', len(HULKS['rig']['walls']), 'rails', len(HULKS['rig']['rails']), 'grid', g.nx, g.nz)
    print('LEGS', sorted({(round(v.co.x / 3) * 3, round(v.co.y / 3) * 3) for v in R.data.vertices if v.co.z < DZ - 4}))
if wants('rig'): oil_rig()
if not ONLY: json.dump(HULKS, open(os.path.join(REPO, 'src/war/hulks.json'), 'w'), separators=(',', ':'))

def tree(o): return [o] + [k for c in o.children for k in tree(c)]
if not ONLY: pick(AFLOAT); bpy.ops.export_scene.gltf(filepath=os.path.join(REPO, 'public/models/ships/gulf.glb'), export_format='GLB', use_selection=True, export_yup=True, export_apply=False, export_materials='EXPORT', export_vertex_color='MATERIAL', export_texcoords=False)
print('SHIPS', [(o.name, tri(o)) for o in AFLOAT if o.data])

if CHECK:
    scene.render.engine = 'BLENDER_WORKBENCH'; scene.display.shading.light = 'STUDIO'; scene.display.shading.color_type = 'VERTEX'; scene.display.shading.show_shadows = True; scene.display.shading.show_cavity = True; scene.view_settings.view_transform = 'Standard'; scene.view_settings.exposure = .6
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); cam.data.type = 'ORTHO'; cam.data.clip_end = 900; scene.collection.objects.link(cam); scene.camera = cam; every = LAND + AFLOAT; out = argv[-1] if os.path.isdir(argv[-1]) else REPO
    for o in list(scene.collection.objects):
        if o not in every and o != cam: o.hide_render = True
    if wants('jumbo'): q = bpy.data.objects['Jumbo'].data; w = sorted(((q.vertices[l.vertex_index].co - Vector((26.5, -2.5, 5.5))).length, [round(c, 3) for c in q.color_attributes[0].data[l.index].color]) for l in q.loops)[:8]; print('NEAR', w)
    def shot(show, file, size, at=(0, 0, 4), pitch=58, yaw=28, w=1500, h=800):
        for o in every: o.hide_render = o not in show
        q = Matrix.Rotation(math.radians(yaw), 4, 'Z') @ Matrix.Rotation(math.radians(pitch), 4, 'X'); cam.matrix_world = Matrix.Translation(Vector(at)) @ q @ Matrix.Translation((0, 0, 300)); cam.data.ortho_scale = size; scene.render.resolution_x = w; scene.render.resolution_y = h; scene.render.filepath = os.path.join(out, file); bpy.ops.render.render(write_still=True)
    for r in ('sovereign', 'corvette', 'typhoon'):
        if wants('ships'): shot(tree(bpy.data.objects[r]), f'{r}.png', {'sovereign': 122, 'corvette': 80, 'typhoon': 70}[r])
    if wants('ships'): shot(tree(bpy.data.objects['sovereign']), 'sovereign2.png', 70, (15, 0, 8), 72, 60)
    for n, size in (('Jumbo', 125), ('Rig', 90)):
        if wants(n.lower()): shot([bpy.data.objects[n]], n + '.png', size, pitch=50)
    scene.display.shading.color_type = 'TEXTURE'
    for n in ('Badger', 'Reaper', 'Shade'):
        if wants('vehicles'): shot([o for o in LAND if o.name.startswith(n)], n + '.png', 22 if n != 'Badger' else 10, (0, 0, 1))
