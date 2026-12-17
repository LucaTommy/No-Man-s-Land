"""Builds everything that flies in the war mode, and the guns that shoot at it: three planes for each army, their bombs and rockets, the
parachute, and an anti-aircraft gun. Same flat low-poly style as tools/export_vehicles.py; the shapes come from tools/shapes.py.

blender -b --python tools/export_planes.py -- <output dir> [picture.png]

x is right, y is forward, z is up, in metres, the middle of the plane at 0. Parts: <Name>_Hull, <Name>_Prop (pivot in the hub, drawn at
every engine listed in src/war/plane.js), <Name>_Gun for the people with a machine gun. Bombers are a little smaller than the real ones.
"""
import bpy, bmesh, math, os, sys
from mathutils import Vector, Matrix
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from shapes import *; from shapes import scene
out, shot = (sys.argv[sys.argv.index('--') + 1:] + [None])[:2]

# 'lw' and 'od' are the two paints that get a camouflage pattern in the game (see `paint` in src/war/hangar.js): keep them in step.
COL.update({'lw': (.1, .128, .108), 'lwb': (.3, .38, .43), 'od': (.118, .112, .048), 'odb': (.24, .25, .26), 'metal': (.40, .41, .42), 'metal2': (.30, .31, .32), 'yellow': (.62, .40, .035), 'red': (.38, .035, .025), 'navy': (.022, .035, .09),
            'black': (.014, .014, .015), 'pane': (.055, .085, .11), 'frame': (.075, .09, .08), 'silk': (.62, .58, .48), 'silk2': (.5, .46, .37), 'cord': (.3, .28, .22), 'brass': (.4, .27, .09), 'sand': (.3, .25, .15)})
def sup(a, w, h, k): c, s = math.cos(a), math.sin(a); return (math.copysign(abs(c) ** (2 / k), c) * w, math.copysign(abs(s) ** (2 / k), s) * h)

def fus(p, rings, m, n=12, k=2.3, x=0.):
    """A body from nose to tail: (y, half width, half height, middle z)."""
    return p.loft([[(x + u, y, z + v) for u, v in (sup((i + .5) * math.tau / n, w, h, k) for i in range(n))] for y, w, h, z in rings], m)
def foil(y, c, z, t): return [(y, z), (y - c * .22, z + t * .5), (y - c * .62, z + t * .36), (y - c, z + .012), (y - c, z - .012), (y - c * .5, z - t * .36), (y - c * .18, z - t * .42)]
def wing(p, secs, m, sides=(-1, 1)):
    """(x, front edge y, depth, z, thickness) from the root to the tip."""
    for e in sides: p.loft([[(e * x, a, b) for a, b in foil(y, c, z, t)] for x, y, c, z, t in secs], m)
    return p
def fin(p, secs, m, x=0.):
    """(z, front edge y, depth, thickness) from the bottom up."""
    return p.loft([[(x + s * t * .5 * w, y - c * f, z) for f, w, s in ((0, 0, 1), (.25, 1, 1), (.7, .7, 1), (1, .1, 1), (.7, .7, -1), (.25, 1, -1))] for z, y, c, t in secs], m)
def on(secs, x, f=.4):
    """The skin of the wing at (x, a share of its depth): height and how much it tilts."""
    x = abs(x)
    for a, b in zip(secs, secs[1:]):
        if a[0] <= x <= b[0]:
            k = (x - a[0]) / (b[0] - a[0]); g = lambda i: a[i] + (b[i] - a[i]) * k
            return g(1) - g(2) * f, g(3) + g(4) * .47, math.atan2(b[3] + b[4] * .47 - a[3] - a[4] * .47, b[0] - a[0])
def decal(secs, x, f=.4, up=.02): y, z, r = on(secs, x, f); return Matrix.Translation((x, y, z + up)) @ Matrix.Rotation(-math.copysign(r, x), 4, 'Y')
def put_on(p, q, M): return p.take(q, M)
def cross(r):
    q = Part()
    for a in (0, math.pi / 2): q.box(0, 0, 0, r * 2, r * .62, .012, 'white', 0, rz=a); q.box(0, 0, .008, r * 2, r * .36, .012, 'black', 0, rz=a)
    return q
def badge(r):
    q = Part(); q.box(0, 0, -.004, r * 3.5, r * .62, .012, 'navy', 0); q.box(0, 0, 0, r * 3.3, r * .42, .012, 'white', 0); q.tube((0, 0, -.004), (0, 0, .01), r * 1.02, r * 1.02, 'navy', 18); q.star(0, 0, .012, r * .98, 'white'); return q
def stripes(p, secs, x0, w, m=('white', 'black'), n=5):
    """Invasion stripes, following the skin of the wing."""
    for e in (-1, 1):
        for i in range(n):
            a, b = x0 + i * w, x0 + (i + 1) * w; V = []
            for x in (a, b):
                for s in (.04, .22, .62, .97):
                    for q, r in zip(secs, secs[1:]):
                        if q[0] <= x <= r[0]: k = (x - q[0]) / (r[0] - q[0]); y, c, z, t = (q[j] + (r[j] - q[j]) * k for j in (1, 2, 3, 4)); V.append((e * x, y - c * s, z + t * {.04: .16, .22: .5, .62: .36, .97: .06}[s] + .014)); break
            p.add(V + [(u, v, w2 - .012) for u, v, w2 in V], [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (0, 4, 12, 8), (3, 7, 15, 11), (8, 9, 13, 12), (9, 10, 14, 13), (10, 11, 15, 14)], m[i % 2])
def lines(p, secs, f, x0, x1, m='dark', w=.03):
    """Where the moving parts of the wing begin."""
    for e in (-1, 1):
        a, b = decal(secs, e * x0, f, .004).translation, decal(secs, e * x1, f, .004).translation; p.tube(a, b, w * .5, w * .5, m, 4)
def canopy(p, rings, bars, m='frame', n=8, k=2.6):
    """Glass over the cockpit, with the frames in front of it."""
    fus(p, rings, 'pane', n, k)
    for y, w, h, z in bars: fus(p, [(y + .03, w + .012, h + .012, z), (y - .03, w + .012, h + .012, z)], m, n, k)
def belly(p, main, low, z=-.42):
    """Lighter underneath."""
    if low not in p.mats: p.mats.append(low)
    i, j = p.mats.index(main), p.mats.index(low); p.bm.normal_update()
    for f in p.bm.faces:
        if f.material_index == i and f.normal.z < z: f.material_index = j
def prop(name, blades, r, spin, tip='yellow', hub=.2, deep=.42, blade='black', w=.2):
    p = Part(); p.tube((0, -.05, 0), (0, deep * .45, 0), hub, hub * .8, spin, 12); p.tube((0, deep * .45, 0), (0, deep, 0), hub * .8, .03, spin, 12)
    for i in range(blades):
        a = i * math.tau / blades; M = Matrix.Rotation(a, 4, 'Y')
        q = Part(); q.add([(-w * .4, -.02, hub * .6), (w * .4, .03, hub * .6), (w * .55, .03, r * .5), (w * .3, .01, r), (-w * .3, -.01, r), (-w * .55, -.03, r * .5)] + [(x, y - .03, z) for x, y, z in ((-w * .4, -.02, hub * .6), (w * .4, .03, hub * .6), (w * .55, .03, r * .5), (w * .3, .01, r), (-w * .3, -.01, r), (-w * .55, -.03, r * .5))],
              [(0, 1, 2, 3, 4, 5), (6, 7, 8, 9, 10, 11)] + [(i2, (i2 + 1) % 6, (i2 + 1) % 6 + 6, i2 + 6) for i2 in range(6)], blade); q.box(0, 0, r * .95, w * .66, .045, r * .1, tip, 0); p.take(q, M)
    put(name, p)
def pipes(p, x, y, z, n, gap=.2, r=.045):
    for e in (-1, 1):
        for i in range(n): p.tube((e * x, y - i * gap, z), (e * (x + .1), y - i * gap - .12, z + .02), r, r * .9, 'rust', 6)

# --- Germany -------------------------------------------------------------------------------------------------------------------------
def bf109():
    H = Part(); g = 'lw'; W = [(0, 1.15, 2.2, -.42, .34), (1.1, 1.12, 2.05, -.34, .3), (3.4, .9, 1.45, -.12, .2), (4.55, .75, 1.1, .0, .14), (4.92, .5, .62, .03, .07)]
    fus(H, [(3.28, .27, .3, .02), (2.9, .36, .42, .04), (2.2, .42, .52, .04), (1.2, .45, .58, .03), (.2, .45, .58, .02), (-1.2, .38, .48, .06), (-3.0, .22, .32, .14), (-4.35, .07, .2, .2)], g); wing(H, W, g)
    T = [(0, -3.55, 1.0, .42, .12), (1.45, -3.75, .62, .46, .07), (1.6, -3.85, .36, .46, .04)]; wing(H, T, g); fin(H, [(.2, -3.35, 1.2, .12), (.95, -3.72, .95, .1), (1.28, -3.95, .55, .06)], g); fin(H, [(.12, -4.3, .5, .07), (1.0, -4.42, .42, .06)], 'yellow')
    canopy(H, [(.42, .3, .1, .5), (.05, .3, .3, .62), (-.55, .3, .34, .64), (-1.0, .25, .18, .56)], [(.05, .3, .3, .62), (-.3, .3, .33, .63), (-.62, .3, .34, .64)])
    for e in (-1, 1):
        H.box(e * 1.55, -.5, -.42, .85, .75, .14, g, .03); H.tube((e * 2.0, 1.0, -.2), (e * 2.0, 1.5, -.2), .035, .03, 'steel', 6); H.box(e * 1.9, .62, -.1, .3, .8, .12, g, .04); H.tube((e * .14, 2.7, .47), (e * .14, 3.0, .45), .03, .03, 'dark', 6)
        put_on(H, cross(.46), decal(W, e * 3.3)); put_on(H, cross(.32), Matrix.Translation((e * .39, -1.6, .1)) @ SIDE[e]); H.digits('7', e * .43, -.95, .1, .5, 'yellow', SIDE[e])
    H.box(-.46, 1.5, .1, .16, .5, .22, g, .05); H.box(0, 2.4, -.5, .5, .7, .14, 'yellow', .04); pipes(H, .41, 2.5, .12, 6, .19); lines(H, W, .76, 1.2, 4.4); H.tube((0, -1.5, .5), (0, -1.5, 1.0), .015, .01, 'steel', 4); belly(H, g, 'lwb'); put('Bf109_Hull', H); prop('Bf109_Prop', 3, 1.5, 'grey2', hub=.28, deep=.62)

def stuka():
    H = Part(); g = 'lw'; W = [(0, 1.25, 2.7, -.62, .36), (1.75, 1.15, 2.4, -.98, .34), (4.4, .85, 1.7, -.42, .24), (6.3, .55, 1.15, -.02, .14), (6.75, .3, .7, .05, .07)]
    fus(H, [(3.95, .34, .38, .0), (3.5, .46, .56, -.06), (2.6, .52, .68, -.08), (1.3, .52, .68, -.04), (-.4, .5, .62, .0), (-2.4, .36, .46, .08), (-4.4, .2, .3, .16), (-5.6, .07, .18, .2)], g); wing(H, W, g)
    T = [(0, -4.5, 1.35, .36, .14), (2.3, -4.65, 1.05, .38, .1), (2.42, -4.75, .8, .38, .06)]; wing(H, T, g); fin(H, [(.2, -4.2, 1.7, .14), (1.15, -4.65, 1.3, .11), (1.42, -4.8, 1.05, .07)], g); fin(H, [(.16, -5.6, .42, .09), (1.38, -5.65, .34, .07)], 'yellow')
    canopy(H, [(.95, .34, .1, .6), (.55, .36, .36, .74), (-1.1, .36, .4, .76), (-1.9, .34, .34, .7), (-2.15, .3, .16, .6)], [(.55, .36, .36, .74), (.1, .36, .37, .75), (-.35, .36, .38, .75), (-.8, .36, .39, .76), (-1.25, .36, .4, .76)])
    for e in (-1, 1):
        a = Vector((e * 1.8, .7, -1.05)); H.box(e * 1.8, .35, -1.45, .24, .9, .95, g, .08, top=(.8, .8)); fus(H, [(1.1, .1, .12, -2.0), (.85, .2, .3, -1.98), (.3, .2, .32, -1.96), (-.45, .06, .1, -1.9)], g, 10, 2.2, a.x); H.tube((e * 1.8 - .07, .5, -2.12), (e * 1.8 + .07, .5, -2.12), .3, .3, 'rubber', 12)      # the trousers round its wheels
        H.tube((e * 2.75, .2, -.98), (e * 2.75, .55, -.98), .16, .16, g, 8); H.box(e * 2.75, .3, -1.02, .26, 1.1, .3, 'grey2', .05); H.tube((e * 2.75, .8, -1.02), (e * 2.75, 2.75, -1.02), .05, .038, 'steel', 8); H.tube((e * 2.75, 2.72, -1.02), (e * 2.75, 2.9, -1.02), .06, .06, 'dark', 8)        # the 37 mm cannons
        put_on(H, cross(.62), decal(W, e * 4.7)); put_on(H, cross(.4), Matrix.Translation((e * .41, -2.5, .12)) @ SIDE[e]); H.box(e * 2.2, -4.95, .12, .06, 1.0, .06, 'steel', 0); H.tube((e * 2.2, -4.7, .36), (e * .25, -4.8, -.02), .03, .03, 'steel', 5)
    lines(H, W, .8, 1.9, 6.1); pipes(H, .5, 3.1, .2, 6, .24, .055); H.box(0, 3.1, -.66, .62, 1.1, .4, g, .1); H.digits('3', 0, 1.7, .645, .4, 'yellow', Matrix.Rotation(math.pi, 4, 'Z')); belly(H, g, 'lwb'); put('Stuka_Hull', H); prop('Stuka_Prop', 3, 1.65, 'yellow', hub=.3, deep=.7, w=.26)

def heinkel():
    k = .8; H = Part(); g = 'lw'; W = [(0, 2.2, 4.3, -.35, .7), (2.6, 2.05, 3.7, -.22, .62), (6.2, 1.15, 2.5, .12, .4), (9.8, .25, 1.4, .46, .2), (10.9, -.3, .75, .55, .09)]
    fus(H, [(6.5, .25, .3, .05), (6.2, .58, .62, .05), (5.4, .78, .84, .04), (4.2, .84, .92, .02), (1.5, .86, .95, .0), (-2.0, .78, .86, .06), (-5.6, .5, .58, .2), (-8.2, .24, .34, .32), (-9.4, .07, .18, .36)], g, 14); wing(H, W, g)
    T = [(0, -6.9, 2.1, .52, .22), (2.2, -7.2, 1.7, .56, .16), (3.4, -7.55, 1.0, .58, .08), (3.65, -7.8, .5, .58, .04)]; wing(H, T, g); fin(H, [(.4, -6.5, 2.5, .2), (1.8, -7.3, 1.7, .16), (2.5, -7.8, .95, .08)], g); fin(H, [(.35, -8.75, .55, .1), (2.2, -8.85, .4, .08)], 'yellow')
    fus(H, [(6.56, .2, .24, .05), (6.24, .59, .63, .05), (5.4, .8, .86, .04), (4.4, .85, .94, .02)], 'pane', 14)                            # the glass nose
    for y, w, h in ((6.24, .6, .64), (5.8, .72, .77), (5.35, .81, .87), (4.85, .85, .92), (4.42, .87, .96)): fus(H, [(y + .035, w + .012, h + .012, .04), (y - .035, w + .012, h + .012, .04)], 'frame', 14)
    for i in range(7): a = (i + .5) * math.tau / 14; u, v = sup(a, .83, .91, 2.3); u2, v2 = sup(a, .6, .64, 2.3); H.tube((u, 4.9, .03 + v), (u2, 6.24, .05 + v2), .022, .022, 'frame', 4)
    canopy(H, [(.2, .4, .12, .9), (-.1, .42, .4, .98), (-1.0, .4, .42, 1.0), (-1.3, .36, .16, .9)], [(-.1, .42, .4, .98), (-.55, .42, .42, .99)])
    for e in (-1, 1):
        x = e * 2.75; fus(H, [(4.35, .36, .4, -.18), (3.9, .5, .58, -.22), (2.6, .56, .7, -.26), (.6, .5, .62, -.28), (-1.6, .26, .34, -.2), (-2.7, .05, .08, -.1)], g, 12, 2.3, x); H.box(x, 3.0, -.86, .55, 1.2, .34, 'grey2', .08)
        for s in (-1, 1):
            for i in range(6): H.tube((x + s * .5, 3.75 - i * .26, -.02), (x + s * .62, 3.62 - i * .26, .0), .055, .05, 'rust', 6)
        put_on(H, cross(.95), decal(W, e * 7.4)); put_on(H, cross(.62), Matrix.Translation((e * .735, -3.4, .12)) @ SIDE[e]); H.box(x, 1.4, .32, .5, .9, .05, 'grey2', .01)
        for i, t in enumerate('13'): H.digits(t, e * .81, -1.5 - i * .0 + (.45 if i else 0) * e, .12, .7, 'white', SIDE[e]) if i == 0 else None
    for i in range(4): H.box(-.35 + .7 * (i % 2), 1.6 - (i // 2) * .9, .935, .5, .7, .03, 'lwb' if 0 else 'grey2', .01)
    lines(H, W, .8, 1.2, 10.2, w=.045); H.tube((0, -2.4, .9), (0, -2.4, 1.7), .025, .012, 'steel', 4); belly(H, g, 'lwb'); bmesh.ops.scale(H.bm, vec=(k, k, k), verts=H.bm.verts[:]); put('Heinkel_Hull', H); prop('Heinkel_Prop', 3, 1.45, 'lw', hub=.28, deep=.55, w=.24)

# --- United States ---------------------------------------------------------------------------------------------------------------------
def mustang():
    H = Part(); g = 'metal'; W = [(0, 1.75, 3.1, -.5, .4), (1.0, 1.35, 2.55, -.43, .34), (3.6, .85, 1.75, -.22, .22), (5.2, .55, 1.25, -.08, .13), (5.6, .4, .9, -.06, .07)]
    fus(H, [(3.45, .3, .32, .04), (3.0, .39, .45, .03), (2.0, .44, .55, .0), (.8, .46, .62, -.02), (-.6, .45, .62, -.02), (-2.2, .34, .46, .06), (-3.8, .18, .28, .14), (-4.7, .06, .16, .18)], g); wing(H, W, g); fus(H, [(.1, .28, .06, -.62), (-.3, .34, .3, -.72), (-1.4, .34, .3, -.68), (-2.6, .2, .1, -.4)], g, 10)
    T = [(0, -3.5, 1.35, .3, .14), (1.9, -3.8, .85, .33, .08), (2.05, -3.9, .6, .33, .05)]; wing(H, T, g); fin(H, [(.2, -3.0, 1.8, .13), (.7, -3.65, 1.25, .12), (1.45, -4.0, .8, .07)], g); fin(H, [(.16, -4.55, .5, .08), (1.4, -4.62, .34, .06)], 'red')
    fus(H, [(.45, .28, .08, .56), (.05, .32, .34, .68), (-.5, .33, .4, .72), (-1.1, .3, .32, .68), (-1.75, .16, .08, .52)], 'pane', 10, 2.2); fus(H, [(.08, .335, .35, .68), (.0, .335, .36, .68)], 'frame', 10, 2.2)
    for e in (-1, 1):
        for i in range(3): y, z, _ = on(W, 2.15 + i * .24, .0); H.tube((e * (2.15 + i * .24), y - .3, z - .14), (e * (2.15 + i * .24), y + .2, z - .14), .03, .026, 'dark', 6)
        put_on(H, badge(.42), decal(W, e * 4.45)); put_on(H, badge(.3), Matrix.Translation((e * .385, -1.95, .06)) @ SIDE[e]); H.digits('44', e * .455, -.75, .02, .5, 'black', SIDE[e])
    H.box(0, 2.3, .55, .5, 1.9, .06, 'od', .02); fus(H, [(3.46, .305, .325, .04), (3.1, .385, .44, .03)], 'red'); stripes(H, W, 2.75, .23); pipes(H, .42, 2.65, .16, 6, .19); lines(H, W, .78, 1.3, 5.1); belly(H, g, 'metal2'); put('Mustang_Hull', H); prop('Mustang_Prop', 4, 1.65, 'red', hub=.3, deep=.7, w=.25)

def thunderbolt():
    H = Part(); g = 'od'; W = [(0, 1.7, 2.9, -.45, .42), (1.5, 1.6, 2.75, -.36, .38), (3.8, 1.2, 2.2, -.16, .26), (5.5, .65, 1.4, .0, .15), (6.15, .15, .7, .06, .07)]
    fus(H, [(3.3, .62, .66, .0), (3.15, .72, .78, .0), (2.5, .76, .88, -.04), (1.6, .68, .86, -.06), (.2, .6, .84, -.06), (-1.6, .48, .66, .02), (-3.6, .26, .38, .16), (-5.0, .07, .2, .22)], g, 14); fus(H, [(3.34, .6, .64, .0), (3.22, .62, .66, .0)], 'dark', 14); fus(H, [(3.28, .74, .79, .0), (2.85, .775, .86, -.02)], 'white', 14); wing(H, W, g)
    for i in range(9): a = i * math.tau / 9; H.tube((math.cos(a) * .4, 3.3, math.sin(a) * .42), (math.cos(a) * .4, 3.42, math.sin(a) * .42), .13, .1, 'steel', 7)
    T = [(0, -3.75, 1.5, .3, .15), (2.2, -4.05, .95, .34, .09), (2.45, -4.25, .5, .34, .05)]; wing(H, T, g); fin(H, [(.25, -3.2, 1.9, .15), (.9, -3.9, 1.3, .13), (1.7, -4.3, .75, .07)], g); fin(H, [(.2, -4.95, .5, .09), (1.6, -4.98, .3, .06)], 'white')
    fus(H, [(.5, .3, .1, .7), (.1, .36, .36, .84), (-.5, .37, .42, .88), (-1.1, .33, .34, .84), (-1.7, .18, .1, .68)], 'pane', 10, 2.2); fus(H, [(.13, .375, .37, .84), (.05, .375, .38, .84)], 'frame', 10, 2.2)
    for e in (-1, 1):
        for i in range(4): y, z, _ = on(W, 2.0 + i * .2, .0); H.tube((e * (2.0 + i * .2), y - .3, z - .14), (e * (2.0 + i * .2), y + .32 - i * .05, z - .14), .032, .028, 'dark', 6)
        for i in range(4): x = 3.35 + i * .42; y, z, _ = on(W, x, .3); H.box(e * x, y, z - .42, .04, .5, .16, 'steel', 0)
        put_on(H, badge(.5), decal(W, e * 4.9)); put_on(H, badge(.36), Matrix.Translation((e * .5, -1.75, .06)) @ SIDE[e]); H.digits('26', e * .62, -.55, .0, .55, 'white', SIDE[e]); H.box(e * .62, 1.15, .1, .1, .6, .4, 'steel', .02)
    stripes(H, W, 2.75, .25); lines(H, W, .78, 1.6, 5.4); belly(H, g, 'odb'); put('Thunderbolt_Hull', H); prop('Thunderbolt_Prop', 4, 1.8, 'steel', hub=.2, deep=.5, w=.34)

def mitchell():
    k = .82; H = Part(); g = 'od'; W = [(0, 1.9, 3.6, .25, .6), (2.5, 1.85, 3.3, .5, .56), (6.0, 1.25, 2.3, .46, .36), (9.3, .65, 1.35, .4, .18), (10.1, .3, .75, .38, .08)]
    fus(H, [(6.5, .22, .28, -.12), (6.2, .52, .56, -.1), (5.3, .72, .86, -.04), (4.0, .78, 1.0, .06), (2.0, .78, 1.02, .08), (-1.8, .74, .96, .08), (-4.6, .56, .74, .2), (-7.4, .4, .5, .34), (-8.3, .3, .36, .38)], g, 14, 2.8); wing(H, W, g)
    fus(H, [(6.56, .18, .24, -.12), (6.24, .53, .57, -.1), (5.5, .7, .82, -.05)], 'pane', 14, 2.8)
    for y, w, h in ((6.24, .54, .58), (5.85, .63, .7), (5.46, .71, .84)): fus(H, [(y + .035, w + .012, h + .012, -.07), (y - .035, w + .012, h + .012, -.07)], 'frame', 14, 2.8)
    canopy(H, [(4.3, .5, .2, .9), (3.8, .62, .42, 1.0), (3.0, .62, .42, 1.02), (2.5, .5, .2, .95)], [(3.8, .62, .42, 1.0), (3.4, .62, .42, 1.01), (3.0, .62, .42, 1.02)]); fus(H, [(-8.1, .34, .42, .4), (-8.6, .34, .44, .42), (-8.95, .16, .2, .42)], 'pane', 10)
    T = [(0, -6.6, 1.9, .72, .2), (2.75, -6.75, 1.6, .74, .14)]; wing(H, T, g)
    for e in (-1, 1):
        fin(H, [(-.35, -6.75, 1.5, .08), (.3, -6.55, 1.9, .14), (1.5, -6.65, 1.75, .13), (2.05, -6.95, 1.15, .07)], g, e * 2.75); fin(H, [(-.2, -8.2, .45, .07), (1.8, -8.2, .35, .06)], 'white', e * 2.75)
        x = e * 2.75; fus(H, [(3.75, .56, .56, .16), (3.6, .66, .68, .16), (2.8, .7, .76, .14), (1.2, .62, .72, .1), (-1.4, .42, .5, .12), (-3.1, .08, .12, .2)], g, 12, 2.2, x); fus(H, [(3.78, .54, .54, .16), (3.66, .56, .56, .16)], 'dark', 12, 2.2, x)
        for i in range(9): a = i * math.tau / 9; H.tube((x + math.cos(a) * .36, 3.74, .16 + math.sin(a) * .36), (x + math.cos(a) * .36, 3.86, .16 + math.sin(a) * .36), .12, .1, 'steel', 7)
        for i in range(7): a = (i - 1) * math.pi / 6 + .1; H.tube((x + math.cos(a) * .68, 2.5, .14 + math.sin(a) * .72), (x + math.cos(a) * .78, 2.28, .14 + math.sin(a) * .8), .06, .06, 'rust', 6)
        put_on(H, badge(.72), decal(W, e * 7.7)); put_on(H, badge(.5), Matrix.Translation((e * .735, -2.9, .16)) @ SIDE[e]); H.digits('18', e * .795, 1.2, .2, .8, 'yellow', SIDE[e])
        for s in (.1, -.35): H.tube((e * .78, 4.4 + s * .2, s), (e * .95, 5.3, s), .07, .05, 'steel', 7); H.tube((e * .95, 5.2, s), (e * .95, 5.8, s), .035, .03, 'dark', 6)
    stripes(H, W, 4.35, .34); lines(H, W, .8, 1.2, 9.4, w=.045); belly(H, g, 'odb'); bmesh.ops.scale(H.bm, vec=(k, k, k), verts=H.bm.verts[:]); put('Mitchell_Hull', H); prop('Mitchell_Prop', 3, 1.5, 'steel', hub=.2, deep=.45, w=.3)

# --- what they carry, what shoots at them ---------------------------------------------------------------------------------------------------
def loads():
    """Turrets and guns of the crew, bombs, rockets, the parachute."""
    D = Part(); D.tube((0, 0, -.1), (0, 0, .12), .46, .46, 'od', 14); fus(D, [(.42, .16, .05, .12), (.3, .36, .26, .14), (-.1, .42, .36, .16), (-.38, .26, .2, .14)], 'pane', 10, 2.2); D.box(0, .02, .3, .1, .8, .06, 'frame', .01); put('Dome', D)
    G = Part()
    for e in (-1, 1): G.tube((e * .13, .2, 0), (e * .13, 1.35, 0), .035, .03, 'steel', 7); G.tube((e * .13, .2, 0), (e * .13, .75, 0), .055, .055, 'steel', 7)
    put('Twin_Gun', G); S = Part(); S.box(0, 0, 0, .09, .5, .12, 'steel', .01); S.tube((0, .2, .01), (0, 1.15, .01), .03, .022, 'steel', 7); S.tube((0, -.05, .1), (0, .12, .1), .09, .09, 'steel', 10); put('Single_Gun', S)
    for n, r, l, m, b in (('Bomb_Ge', .22, 1.5, 'grey2', 'yellow'), ('Bomb_Us', .21, 1.4, 'od', 'yellow')):
        B = Part(); fus(B, [(l * .5, .02, .02, 0), (l * .4, r * .7, r * .7, 0), (l * .2, r, r, 0), (-l * .15, r, r, 0), (-l * .4, r * .3, r * .3, 0)], m, 10, 2); fus(B, [(l * .3, r * .9, r * .9, 0), (l * .24, r * 1.01, r * 1.01, 0)], b, 10, 2)
        for i in range(4): a = i * math.pi / 2 + math.pi / 4; B.box(math.cos(a) * r * .7, -l * .42, math.sin(a) * r * .7, r * 1.4, l * .24, .02, m, 0, ry=-a)
        B.tube((0, -l * .54, 0), (0, -l * .42, 0), r * .95, r * .95, m, 8); put(n, B)
    R = Part(); R.tube((0, -.7, 0), (0, .45, 0), .06, .06, 'od', 8); R.tube((0, .45, 0), (0, .8, 0), .085, .03, 'yellow', 8)
    for i in range(4): a = i * math.pi / 2 + math.pi / 4; R.box(math.cos(a) * .13, -.6, math.sin(a) * .13, .2, .22, .014, 'steel', 0, ry=-a)
    put('Air_Rocket', R)
    C = Part(); n = 14; r = 2.7; V = [(0, 0, 1.5)]; F = []
    for j, (u, z) in enumerate(((.38, 1.36), (.72, .92), (.94, .35), (1.0, -.12))):
        for i in range(n * 2): a = i * math.pi / n; q = u * (1 if i % 2 == 0 else .955); V.append((math.cos(a) * r * q, math.sin(a) * r * q, z - (.07 if i % 2 else 0)))
    m = n * 2
    for k, mt in ((0, 'silk'), (1, 'silk2')):
        F = [(0, 1 + i, 1 + (i + 1) % m) for i in range(m) if (i // 2) % 2 == k] + [(1 + j * m + i, 1 + (j + 1) * m + i, 1 + (j + 1) * m + (i + 1) % m, 1 + j * m + (i + 1) % m) for j in range(3) for i in range(m) if (i // 2) % 2 == k]; C.add(V, F, mt)
    for i in range(0, m, 4): a = i * math.pi / n; C.tube((math.cos(a) * r, math.sin(a) * r, -.12), (math.cos(a) * .12, math.sin(a) * .12, -3.3), .012, .012, 'cord', 3)
    put('Chute', C)
def flak():
    """A light anti-aircraft gun on a cross of steel: the gunner sits behind it and turns with it. One paint for each army."""
    for tag, g, d, two in (('Flak', 'grey', 'grey2', False), ('Bofors', 'olive', 'olive2', True)):
        H = Part(); H.tube((0, 0, .05), (0, 0, .34), .62, .5, d, 14); H.tube((0, 0, .34), (0, 0, .5), .4, .4, g, 12)
        for i in range(3 if not two else 4): a = i * math.tau / (3 if not two else 4) + (math.pi / 2 if not two else math.pi / 4); q = Part(); q.box(0, .95, .14, .18, 1.1, .12, g, .02); q.tube((0, 1.45, .0), (0, 1.45, .2), .2, .16, d, 10); H.take(q, Matrix.Rotation(a, 4, 'Z'))
        put(f'{tag}_Hull', H); T = Part()
        for e in (-1, 1): T.slab([(-.5, .0), (.35, .0), (.2, .85), (-.12, .85)], e * .34, e * .42, g, .01); T.tube((e * .5, -.1, .55), (e * .58, -.1, .55), .17, .17, d, 12)
        T.box(0, -.1, .06, .95, 1.5, .08, d, .01); T.box(0, -.85, .42, .42, .38, .08, 'canvas2', .02); T.box(0, -1.05, .62, .42, .06, .36, 'canvas2', .02); T.box(0, -.8, .22, .1, .1, .34, d, 0)
        for e in (-1, 1): T.add([(e * .2, .75, .1), (e * .95, .62, .1), (e * .95, .45, 1.25), (e * .62, .5, 1.5), (e * .2, .55, 1.4)] + [(e * .2, .78, .1), (e * .95, .65, .1), (e * .95, .48, 1.25), (e * .62, .53, 1.5), (e * .2, .58, 1.4)], [(0, 1, 2, 3, 4), (5, 6, 7, 8, 9)] + [(i, (i + 1) % 5, (i + 1) % 5 + 5, i + 5) for i in range(5)], g)
        put(f'{tag}_Turret', T, (0, 0, .5)); G = Part()
        for x in ((-.13, .13) if two else (0,)): G.box(x, -.2, 0, .16, .95, .2, d, .02); G.tube((x, .25, 0), (x, 1.2, 0), .05, .045, 'steel', 8); G.tube((x, 1.2, 0), (x, 2.1, 0), .035, .03, 'steel', 8); G.tube((x, 2.08, 0), (x, 2.3, 0), .05, .065, 'dark', 8); G.box(x * 2 + (.12 if not two else 0), -.1, .16, .12, .34, .26, 'brass', .01)
        G.box(0, -.35, .3, .3, .04, .03, 'steel', 0); G.tube((0, .1, .34), (0, .12, .34), .14, .14, 'steel', 12); put(f'{tag}_Gun', G, (0, 0, 1.3))

bf109(); stuka(); heinkel(); mustang(); thunderbolt(); mitchell(); loads(); flak()
for o in DONE: print('PART', o.name, [round(v, 2) for v in o.dimensions], len(o.data.polygons))
bpy.ops.object.select_all(action='DESELECT')
for o in DONE: o.select_set(True)
bpy.context.view_layer.objects.active = DONE[0]
bpy.ops.export_scene.gltf(filepath=os.path.join(out, 'planes.glb'), export_format='GLB', use_selection=True, use_active_scene=True, export_yup=True, export_apply=False, export_animations=False)

if shot:                                                                  # a picture of everything, to look at the models without the game
    sc = scene; sc.render.engine = 'BLENDER_WORKBENCH'; sc.display.shading.light = 'STUDIO'; sc.display.shading.color_type = 'MATERIAL'; sc.display.shading.show_cavity = True; sc.display.shading.show_shadows = True; sc.render.resolution_x = 1800; sc.render.resolution_y = 1100; sc.view_settings.exposure = 1.5
    by = {o.name: o for o in DONE}; spot = {'Bf109': (-17, 6), 'Stuka': (-4, 6), 'Heinkel': (14, 6), 'Mustang': (-17, -8), 'Thunderbolt': (-4, -8), 'Mitchell': (14, -8)}; eng = {'Bf109': [(0, 3.3, .02)], 'Stuka': [(0, 3.95, 0)], 'Heinkel': [(2.2, 3.5, -.14), (-2.2, 3.5, -.14)], 'Mustang': [(0, 3.46, .04)], 'Thunderbolt': [(0, 3.4, 0)], 'Mitchell': [(2.25, 3.15, .13), (-2.25, 3.15, .13)]}
    for n, (x, y) in spot.items():
        by[n + '_Hull'].location = (x, y, 0)
        for i, (a, b, c) in enumerate(eng[n]): o = by[n + '_Prop'] if i == 0 else by[n + '_Prop'].copy(); o.location = (x + a, y + b, c); (None if i == 0 else scene.collection.objects.link(o))
    for i, n in enumerate(('Dome', 'Twin_Gun', 'Single_Gun', 'Bomb_Ge', 'Bomb_Us', 'Air_Rocket', 'Chute')): by[n].location = (-20 + i * 2.2, -16, 0)
    for i, t in enumerate(('Flak', 'Bofors')):
        for q in ('Hull', 'Turret', 'Gun'): by[f'{t}_{q}'].location.x += 2 + i * 5; by[f'{t}_{q}'].location.y = -16
    c = bpy.data.objects.new('c', bpy.data.cameras.new('c')); scene.collection.objects.link(c); sc.camera = c; c.data.type = 'ORTHO'; c.data.clip_end = 500
    for tag, d, s, at in (('top', Vector((-.55, -.55, 1.0)), 52, (0, -2, 0)), ('front', Vector((.5, 1, .55)), 52, (0, -2, 0)), ('small', Vector((.5, -1, .6)), 22, (-9, -16, 0))):
        c.data.ortho_scale = s; c.location = Vector(at) + d.normalized() * 90; c.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = shot.replace('.png', f'_{tag}.png'); bpy.ops.render.render(write_still=True)
