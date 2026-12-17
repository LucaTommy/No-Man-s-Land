"""Builds the vehicles of the war mode. The Willys jeep comes from Assets.blend; the Tiger, the Sherman, the Kuebelwagen, the two
machine guns and the bazooka are modelled here, in the same flat low-poly style, because the library only has modern ones.

blender -b <Assets.blend> --python tools/export_vehicles.py -- <output dir> [picture.png]

x is right, y is forward, z is up, in metres. Every vehicle is a few parts: <Name>_Hull, <Name>_Turret (pivot in the turret ring),
<Name>_Gun (pivot where it tilts), and wheels that share a mesh. Wheels are called <Name>_W..., the pivot is the axle.
"""
import bpy, bmesh, math, os, sys
from mathutils import Vector, Matrix
out, shot = (sys.argv[sys.argv.index('--') + 1:] + [None])[:2]
library = bpy.data.objects; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from shapes import *; from shapes import scene

def wheel(r, w, tyre, hub, rim=.82, bolts=6, n=16, dish=.35):
    p = Part(); p.tube((-w / 2, 0, 0), (w / 2, 0, 0), r, r, tyre, n, min(.03, w * .2))
    for e in (-1, 1): p.tube((e * w * .5, 0, 0), (e * (w * .5 + .02), 0, 0), r * rim, r * rim * .94, hub, n); p.tube((e * (w * .5 + .02), 0, 0), (e * (w * .5 + .06), 0, 0), r * dish, r * dish * .8, hub, 8)
    for i in range(bolts):
        a = i * math.tau / bolts
        for e in (-1, 1): p.box(e * (w * .5 + .022), math.cos(a) * r * .58, math.sin(a) * r * .58, .03, r * .1, r * .1, 'dark', 0, rx=a)
    return p
def sprocket(r, w, m, teeth=14):
    p = Part()
    for e in (-1, 1):
        p.tube((e * w * .32, 0, 0), (e * w * .5, 0, 0), r * .92, r * .88, m, 14); p.tube((e * w * .5, 0, 0), (e * (w * .5 + .07), 0, 0), r * .42, r * .3, m, 8)
        for i in range(teeth): a = i * math.tau / teeth; p.box(e * w * .41, math.cos(a) * r * .95, math.sin(a) * r * .95, w * .12, r * .16, r * .2, m, 0, rx=a)
    p.tube((-w * .32, 0, 0), (w * .32, 0, 0), r * .5, r * .5, 'dark', 10); return p

def tiger():
    H = Part(); g, d, l = 'grey', 'grey2', 'grey3'
    H.slab([(-2.85, .48), (2.35, .48), (3.02, .92), (2.98, 1.2), (2.3, 1.32), (2.3, 1.75), (-3.0, 1.75), (-3.06, 1.3)], -.96, .96, g)
    H.slab([(-3.0, 1.18), (2.42, 1.18), (2.3, 1.76), (-3.0, 1.76)], -1.78, 1.78, g, .035)                                                 # over the tracks
    for e in (-1, 1):
        H.box(e * 1.42, 2.78, 1.2, .74, .72, .035, d, .01, rx=-.16); H.box(e * 1.42, -3.06, 1.12, .74, .3, .035, d, .01, rx=.5)                 # mudguards
        H.box(e * .62, 2.34, 1.5, .42, .06, .16, 'dark', .01) if e < 0 else H.tube((.62, 2.28, 1.5), (.62, 2.42, 1.5), .15, .12, l, 10)
        H.tube((e * .45, -3.2, 1.0), (e * .45, -3.2, 1.72), .12, .12, 'rust', 10); H.box(e * .45, -3.22, 1.28, .36, .3, .62, d, .03); H.tube((e * .45, -3.2, 1.62), (e * .45, -3.28, 1.95), .085, .085, 'dark', 8)
        H.tube((e * .98, 2.1, 1.82), (e * .98, 2.25, 1.82), .09, .07, 'lamp', 10); H.box(e * 1.2, -1.95, 1.785, .9, .95, .05, d, .01)
        for i in range(6): H.box(e * 1.2, -2.32 + i * .15, 1.815, .78, .06, .03, 'dark', 0)                                                         # grilles
        H.tube((e * 1.55, -1.1, 1.8), (e * 1.55, 1.5, 1.8), .028, .028, 'steel', 6); H.box(e * 1.79, -.6, 1.5, .03, 1.2, .26, d, .005)
        H.tube((e * .62, 1.72, 1.77), (e * .62, 1.72, 1.8), .27, .25, l, 14)                                                                       # crew hatches
    H.box(0, -1.95, 1.785, 1.1, 1.05, .06, l, .015); H.box(0, -2.75, 1.78, 2.3, .3, .05, d, .01); H.box(0, -3.2, 1.2, .5, .22, .3, d, .02); H.box(-1.35, .2, 1.79, .16, 1.2, .04, 'wood', .01); H.box(1.32, .5, 1.8, .12, .9, .05, 'wood', .01); H.box(1.32, 1.02, 1.8, .24, .22, .03, 'steel', 0)
    for i in range(5): H.box(-.44 + i * .22, 2.86, 1.06, .2, .1, .34, 'track', .01, rx=-.95)                                                        # spare links on the nose
    H.digits('13', 0, -2.48, 1.79, .42, 'white', Matrix.Rotation(math.pi, 4, 'Z')); put('Tiger_Hull', H)

    T = Part(); sh = [(.98, 1.0), (1.06, .7), (1.08, -.1)] + [(math.cos(a) * 1.08, -.1 + math.sin(a) * 1.12) for a in [-i * math.pi / 9 for i in range(1, 9)]] + [(-1.08, -.1), (-1.06, .7), (-.98, 1.0)]
    T.plan(sh, -.02, .05, 'dark', 0); T.plan(sh, .05, .84, g, .04, .965); T.box(0, -1.36, .46, 1.35, .5, .48, d, .05); T.box(0, -1.36, .72, 1.4, .54, .05, g, .01)
    T.tube((-.48, -.42, .82), (-.48, -.42, 1.08), .4, .38, l, 14); T.tube((-.48, -.42, 1.08), (-.48, -.42, 1.12), .33, .31, d, 14); T.box(.48, -.1, .85, .55, .55, .05, l, .015); T.tube((.1, .5, .84), (.1, .5, .92), .12, .12, d, 8); T.tube((.52, -.72, .84), (.52, -.72, .95), .16, .15, d, 10)
    for i in range(5):
        a = -.48 + i * .24; T.box(-.48 + math.sin(a * 5) * .4, -.42 + math.cos(a * 5) * .4, 1.0, .12, .04, .07, 'dark', 0, rz=-a * 5)
    for e in (-1, 1):
        for i in range(3): T.box(e * 1.1, .74 - i * .24, .42, .08, .21, .44, 'track', .01)
        for i in range(3): T.tube((e * 1.06, .86 + i * .02, .5 + i * .13), (e * 1.2, 1.1, .58 + i * .13), .05, .05, d, 7)                                  # smoke throwers
        T.digits('113', e * 1.078, -.28, .47, .26, 'white', SIDE[e])
    T.digits('113', .1, -.86, .846, .3, 'white', Matrix.Rotation(math.pi, 4, 'Z')); put('Tiger_Turret', T, (0, .1, 1.78))

    G = Part(); G.box(0, .12, 0, 1.72, .26, .62, g, .05); G.tube((0, .2, 0), (0, .62, 0), .25, .19, l, 12, .02); G.tube((0, .6, 0), (0, 2.2, 0), .115, .1, g, 10); G.tube((0, 2.2, 0), (0, 3.95, 0), .088, .075, g, 10)
    G.tube((0, 3.95, 0), (0, 4.12, 0), .13, .14, d, 10); G.tube((0, 4.12, 0), (0, 4.2, 0), .08, .08, 'dark', 8); G.tube((0, 4.2, 0), (0, 4.42, 0), .14, .12, d, 10); G.tube((0, 4.41, 0), (0, 4.43, 0), .06, .06, 'dark', 8); G.tube((.52, .2, .04), (.52, .4, .04), .04, .035, 'dark', 8); G.tube((-.55, .22, .08), (-.55, .28, .08), .05, .05, 'dark', 8)
    put('Tiger_Gun', G, (0, 1.12, 2.22))
    a = wheel(.4, .3, 'grey3', g, .8, 8).mesh('Tiger_Wheel'); s = sprocket(.43, .56, 'steel').mesh('Tiger_Sprocket'); i = wheel(.32, .5, 'steel', g).mesh('Tiger_Idler')
    for e in (-1, 1):
        for k in range(8): put(f'Tiger_W{k}_{e}', a, (e * (1.3 if k % 2 else 1.56), 1.98 - k * .56, .46))
        put(f'Tiger_WS_{e}', s, (e * 1.42, 2.62, .76)); put(f'Tiger_WI_{e}', i, (e * 1.42, -2.56, .7))
    L = Part(); L.box(0, 0, 0, .72, .125, .05, 'track', .008); L.box(0, 0, -.04, .7, .03, .04, 'steel', 0); L.box(0, 0, .05, .07, .07, .08, 'steel', 0); put('Tiger_Link', L)

def sherman():
    H = Part(); g, d, l = 'olive', 'olive2', 'olive3'
    H.slab([(-2.72, .5), (2.1, .42), (2.6, .62), (2.72, .95), (2.6, 1.2), (1.62, 1.92), (-1.2, 1.94), (-2.78, 1.74), (-2.85, 1.2)], -.86, .86, g)
    H.slab([(-2.86, 1.16), (2.52, 1.16), (2.5, 1.28), (1.6, 1.94), (-1.2, 1.96), (-2.82, 1.76)], -1.36, 1.36, g, .04); H.tube((-.86, 2.36, .86), (.86, 2.36, .86), .4, .4, l, 14, .03)
    for x in (-.5, .02, .52): H.box(x, 2.6, .86, .035, .3, .62, d, .01)
    for e in (-1, 1):
        H.box(e * 1.18, 2.42, 1.19, .48, .62, .03, d, .008, rx=-.18); H.box(e * .52, 1.55, 1.86, .5, .42, .26, l, .05); H.box(e * .52, 1.44, 2.0, .42, .34, .04, d, .01)
        H.tube((e * 1.0, 2.2, 1.55), (e * 1.0, 2.3, 1.55), .085, .07, 'lamp', 10); H.box(e * 1.37, -.3, 1.5, .02, 1.6, .22, d, 0); H.star(e * 1.367, .95, 1.55, .27, 'white', SIDE[e])
        H.box(e * .55, -2.1, 1.855, .7, .86, .05, d, .01, rx=.12)
        for i in range(6): H.box(e * .55, -2.44 + i * .14, 1.845 + i * .017, .6, .05, .03, 'dark', 0)
        H.tube((e * .5, -2.82, 1.32), (e * .5, -3.0, 1.26), .075, .075, 'rust', 8)
    H.tube((.55, 2.02, 1.6), (.55, 2.2, 1.56), .13, .1, l, 10); H.tube((.55, 2.15, 1.57), (.55, 2.42, 1.5), .025, .025, 'dark', 6)
    H.box(-.75, -2.5, 1.9, .5, .4, .26, 'canvas', .06); H.box(-.1, -2.55, 1.89, .7, .34, .24, 'canvas2', .07); H.box(.72, -2.5, 1.92, .46, .4, .3, 'wood', .02); H.tube((-1.1, -2.9, 1.62), (1.1, -2.9, 1.62), .13, .13, 'canvas2', 8, .02); H.box(1.2, .1, 1.97, .1, 1.3, .04, 'wood', .01); H.box(-1.2, -.2, 1.98, .28, .5, .18, 'olive3', .02)
    H.star(0, -1.5, 1.925, .3, 'white', Matrix.Rotation(.124, 4, 'X')); H.digits('44', 0, 2.12, 1.585, .2, 'white', Matrix.Rotation(-.64, 4, 'X') @ Matrix.Rotation(math.pi, 4, 'Z')); put('Sherman_Hull', H)

    T = Part(); n = 16; ring = lambda z, w, f, b, y=0: [(math.sin(i * math.tau / n) * w, y + math.cos(i * math.tau / n) * (f if math.cos(i * math.tau / n) > 0 else b), z) for i in range(n)]
    T.loft([ring(-.02, .9, .92, .95), ring(.06, 1.0, 1.0, 1.1), ring(.34, 1.08, 1.02, 1.34, -.02), ring(.62, .95, .84, 1.2, -.04), ring(.78, .62, .5, .82, -.06)], g); T.box(0, -1.22, .42, .95, .42, .36, d, .05)
    T.tube((.38, -.28, .7), (.38, -.28, .9), .38, .36, l, 14); T.tube((.38, -.28, .9), (.38, -.28, .95), .3, .27, d, 12); T.box(-.4, -.2, .76, .5, .42, .07, l, .02); T.tube((-.42, .42, .68), (-.42, .42, .82), .08, .08, d, 8); T.tube((-.62, -.85, .6), (-.62, -.85, 2.0), .012, .006, 'dark', 5)
    for e in (-1, 1): T.star(e * 1.075, -.2, .34, .19, 'white', SIDE[e])
    put('Sherman_Turret', T, (0, .22, 1.96))

    G = Part(); G.box(0, .1, 0, 1.06, .3, .58, l, .09); G.tube((0, .2, 0), (0, .52, 0), .2, .14, g, 12, .02); G.tube((0, .5, 0), (0, 2.5, 0), .085, .066, g, 10); G.tube((0, 2.49, 0), (0, 2.515, 0), .045, .045, 'dark', 8); G.tube((.36, .2, .03), (.36, .42, .03), .035, .03, 'dark', 7); put('Sherman_Gun', G, (0, 1.06, 2.34))
    w = wheel(.26, .34, 'rubber', g, .72, 6).mesh('Sherman_Wheel'); s = sprocket(.34, .4, 'steel').mesh('Sherman_Sprocket'); i = wheel(.3, .34, 'steel', g).mesh('Sherman_Idler'); r = wheel(.1, .3, 'rubber', g, .7, 0, 10).mesh('Sherman_Roller'); hull = DONE[-3]
    B = Part()
    for e in (-1, 1):
        for k, y in enumerate((1.5, .02, -1.46)):
            B.box(e * .98, y, .62, .22, .34, .42, d, .03, top=(1, .7)); B.box(e * 1.0, y, .42, .16, .8, .16, d, .03); put(f'Sherman_WR{k}_{e}', r, (e * 1.13, y, .95))
            for q in (-1, 1): put(f'Sherman_W{k}{q}_{e}', w, (e * 1.13, y + q * .36, .32))
        put(f'Sherman_WS_{e}', s, (e * 1.13, 2.3, .82)); put(f'Sherman_WI_{e}', i, (e * 1.13, -2.42, .64))
    put('Sherman_Bogies', B); L = Part(); L.box(0, 0, 0, .44, .14, .05, 'track', .01); L.box(0, 0, -.035, .42, .05, .03, 'rubber', 0); L.box(0, 0, .045, .05, .06, .07, 'steel', 0); put('Sherman_Link', L)

def post(p, x, y, z0, z1, m): p.tube((x, y, z0), (x, y, z1), .045, .035, m, 8); p.tube((x, y, z0), (x, y, z0 + .05), .13, .1, m, 8)
def guns():
    M = Part(); M.box(0, -.1, .03, .07, .44, .1, 'steel', .012); M.tube((0, .1, .03), (0, .72, .03), .038, .034, 'steel', 9); M.tube((0, .72, .03), (0, .8, .03), .03, .045, 'dark', 9); M.box(0, -.42, .02, .05, .26, .1, 'steel', .02, top=(1, .8)); M.box(0, -.16, -.06, .035, .05, .13, 'wood', .01); M.tube((-.07, -.02, .0), (-.2, -.02, .0), .085, .085, 'grey2', 10)
    for i in range(6): M.box(0, .18 + i * .09, .066, .03, .05, .012, 'dark', 0)
    put('Kubel_Gun', M, (0, -.42, 1.42))
    B = Part(); B.box(0, -.08, .03, .09, .4, .15, 'steel', .012); B.tube((0, .12, .03), (0, .72, .03), .045, .045, 'steel', 9); B.tube((0, .72, .03), (0, .84, .03), .02, .02, 'dark', 7); B.box(0, -.32, 0, .04, .06, .13, 'wood', .01); B.box(-.16, -.04, -.02, .17, .24, .17, 'olive3', .012); B.box(-.06, -.04, .07, .12, .08, .02, 'brass', 0)
    put('Willys_Gun', B, (0, -.62, 1.46))

def kubel():
    H = Part(); g, d, l = 'grey', 'grey2', 'grey3'
    H.slab([(1.62, .36), (1.84, .5), (1.86, .68), (.62, 1.0), (.5, 1.0), (.5, .36)], -.62, .62, g, .04); H.slab([(-1.1, .36), (-1.1, 1.0), (-1.7, .84), (-1.82, .62), (-1.7, .36)], -.66, .66, g, .04); H.box(0, -.3, .38, 1.34, 1.64, .08, d, .01)
    for e in (-1, 1):
        H.slab([(.62, .4), (.62, 1.02), (-1.14, 1.02), (-1.14, .4)], e * .64, e * .7, g, .015)
        for k in range(4): H.box(e * .715, .42 - k * .42, .7, .03, .05, .5, l, .008)
        for k in (.94, .74, .52): H.box(e * .712, -.26, k, .024, 1.7, .035, l, .006)
        H.slab([(1.75, .74), (1.5, .84), (1.0, .82), (.72, .56), (.72, .5), (1.04, .76), (1.46, .78), (1.72, .68)], e * .58, e * .82, d, .01); H.slab([(-.7, .52), (-.95, .8), (-1.42, .82), (-1.74, .62), (-1.72, .56), (-1.4, .76), (-.98, .74), (-.74, .48)], e * .6, e * .82, d, .01)
        H.tube((e * .5, 1.55, .88), (e * .5, 1.68, .86), .1, .085, 'lamp', 10); H.box(e * .34, .12, .6, .5, .5, .2, 'canvas2', .05); H.box(e * .34, -.14, .86, .5, .1, .46, 'canvas2', .04, rx=.16); H.box(e * .6, .47, 1.24, .03, .03, .44, d, 0)
        H.box(e * .3, .47, 1.25, .52, .012, .36, 'glass', 0)
    H.box(0, -.86, .62, 1.16, .44, .2, 'canvas2', .05); H.box(0, -1.07, .9, 1.16, .1, .42, 'canvas2', .04, rx=.16); H.box(0, .47, 1.45, 1.24, .04, .035, d, 0); H.box(0, .47, 1.05, 1.24, .04, .035, d, 0); H.box(0, .47, 1.25, .03, .03, .4, d, 0)
    H.tube((0, 1.12, .9), (0, 1.16, 1.03), .33, .33, 'rubber', 16, .03); H.tube((0, 1.16, 1.03), (0, 1.165, 1.05), .2, .18, l, 12); H.box(0, -1.22, 1.06, 1.3, .22, .14, 'canvas', .05); H.box(0, -1.6, .92, .5, .3, .18, 'wood', .02); H.tube((-.34, .4, .95), (-.34, .26, 1.0), .17, .17, 'dark', 12)
    H.box(0, 1.88, .42, 1.2, .05, .08, d, .01); H.digits('82', .33, 1.33, .835, .17, 'white', Matrix.Rotation(.25, 4, 'X')); post(H, 0, -.42, .42, 1.4, 'steel'); put('Kubel_Hull', H)
    w = wheel(.35, .18, 'rubber', l, .62, 5).mesh('Kubel_Wheel')
    for e in (-1, 1):
        for k, y in (('F', 1.22), ('B', -1.2)): put(f'Kubel_W{k}_{e}', w, (e * .7, y, .35))

def willys():
    """The jeep from the library, turned to face forward, in olive, with a star and a gun on a post."""
    turn = Matrix.Rotation(math.pi, 4, 'Z') @ Matrix.Translation((-85, 225, 0)); dye = {'MI_36_Green': 'olive', 'MI_17_GreyDarkest': 'rubber', 'MI_11_BrownMedium': 'canvas2', 'MI_64_Glass': 'glass', 'MI_59_WhiteEmission': 'lamp', 'MI_26_RedDark': 'rust'}
    def take(o, M): me = o.data.copy(); me.transform(M @ o.matrix_world); [me.materials.__setitem__(i, mat(dye.get(m.name, 'olive2'))) for i, m in enumerate(me.materials)]; return me
    me = take(library['Jeep_Willys_Base'], turn); E = Part(); E.star(0, .96, 1.075, .3, 'white', Matrix.Rotation(-.07, 4, 'X')); post(E, 0, -.62, .5, 1.44, 'steel'); E.box(.5, -1.25, .95, .36, .4, .3, 'olive3', .02); E.box(-.42, -1.3, .92, .5, .3, .24, 'canvas', .06)
    o = put('Willys_Hull', me); x = put('Willys_Extra', E); bpy.context.view_layer.objects.active = o; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); x.select_set(True); bpy.ops.object.join(); DONE.remove(x)
    W = library['Willys_Wheel_FL']; w = take(W, Matrix.Translation(-(W.matrix_world.translation)))
    for e in (-1, 1):
        for k, y in (('F', 1.262), ('B', -1.199)): put(f'Willys_W{k}_{e}', w, (e * .696, y, .411))

def bazooka():
    """The American answer to the Panzerfaust. Same layout as the guns of the Arsenal: -z is forward there, so +y here."""
    p = Part(); p.tube((0, -.72, 0), (0, .66, 0), .036, .036, 'olive2', 12); p.tube((0, .64, 0), (0, .68, 0), .05, .036, 'olive', 12); p.tube((0, -.74, 0), (0, -.6, 0), .05, .04, 'olive', 12); p.box(0, .06, -.075, .03, .05, .12, 'wood', .01); p.box(0, .2, -.07, .035, .09, .1, 'wood', .01); p.box(0, -.24, -.08, .035, .3, .11, 'wood', .015, top=(1, .8)); p.box(-.045, .34, .04, .014, .16, .05, 'steel', 0)
    put('Bazooka', p); r = Part(); r.tube((0, -.1, 0), (0, .06, 0), .03, .03, 'olive3', 10); r.tube((0, .06, 0), (0, .16, 0), .03, .006, 'olive3', 10)
    for i in range(4): r.box(math.cos(i * 1.571 + .785) * .035, -.14, math.sin(i * 1.571 + .785) * .035, .05, .1, .004, 'steel', 0, ry=-i * 1.571 - .785)
    put('Rocket', r, (0, .6, 0))

tiger(); sherman(); kubel(); willys(); guns(); bazooka()
for o in DONE: print('PART', o.name, [round(v, 2) for v in o.dimensions], len(o.data.polygons))
bpy.ops.object.select_all(action='DESELECT')
for o in DONE: o.select_set(True)
bpy.context.view_layer.objects.active = DONE[0]
bpy.ops.export_scene.gltf(filepath=os.path.join(out, 'vehicles.glb'), export_format='GLB', use_selection=True, use_active_scene=True, export_yup=True, export_apply=False, export_animations=False)

if shot:                                                                  # a family picture, to look at the models without the game
    sc = scene; sc.render.engine = 'BLENDER_WORKBENCH'; sc.display.shading.light = 'STUDIO'; sc.display.shading.color_type = 'MATERIAL'; sc.display.shading.show_cavity = True; sc.display.shading.show_shadows = True; sc.render.resolution_x = 1600; sc.render.resolution_y = 1000
    sc.view_settings.exposure = 1.6; off = {'Tiger': -5.2, 'Sherman': 0, 'Kubel': 4, 'Willys': 7, 'Bazooka': 9.5, 'Rocket': 10}
    for o in DONE: o.location.x += off[o.name.split('_')[0]]
    c = bpy.data.objects.new('c', bpy.data.cameras.new('c')); scene.collection.objects.link(c); sc.camera = c; c.data.type = 'ORTHO'
    for tag, d, s in (('front', Vector((.75, 1, .75)), 15), ('back', Vector((-.8, -1, 1)), 15), ('side', Vector((1, 0, .12)), 10)):
        c.data.ortho_scale = s; c.location = Vector((1.8, 0, 1)) + d.normalized() * 40; c.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = shot.replace('.png', f'_{tag}.png'); bpy.ops.render.render(write_still=True)
