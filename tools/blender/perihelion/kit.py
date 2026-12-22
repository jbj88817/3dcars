"""Station kit: 30-odd pieces that everything around the circuit is built from.
Usage: .venv/bin/python tools/blender/perihelion/kit.py [piece ...]   (no names = all, in parallel; always repacks kit.glb)
Road pieces stand on the road centre line: X right, Y forward, Z up."""
import sys, os, subprocess
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kernel as K
from kernel import *
A = {}
def piece(f): A[f.__name__] = f; return f


# ───────────── structure ─────────────
@piece
def truss_bay():
    """24 m of 10 m box truss with cable trays and pipes. Runs along +Y from y = 0."""
    L, S = 24, 10; q = [truss((0, 0, 0), (0, L, 0), S, 2, .30, m=HULL, seg=8, chord=.42, far=9, diag=.8)]
    for x in (-S / 2, S / 2):
        for z in (-S / 2, S / 2):
            for y in (0, L / 2): q += [cbox(1.5, 1.8, 1.5, .18, GRAPH).at(x, y, z), cbox(1.7, .35, 1.7, .08, EMBER if y == 0 and x < 0 else METAL).at(x, y + 1.0, z)]
    q += [pipe([(-2.2, 0, -S / 2 + .9), (-2.2, L, -S / 2 + .9)], .34, 10, GOLD), pipe([(-1.2, 0, -S / 2 + .8), (-1.2, L, -S / 2 + .8)], .22, 8, METAL), pipe([(-.6, 0, -S / 2 + .75), (-.6, 9, -S / 2 + .75), (.3, 10, -S / 2 + .75), (.3, L, -S / 2 + .75)], .16, 8, GRAPH)]
    q += [box(2.0, L, .18, .04, GRAPH).at(2.6, L / 2, -S / 2 + .5)] + [box(1.7, .5, .25, .04, METAL).at(2.6, 1 + i * 2.75, -S / 2 + .68) for i in range(9)]
    q += [box(2.6, 4.2, 2.0, .15, HULL).at(-S / 2, 6, S / 2 + .5), greeble(2.2, 3.8, 6, .7, 3, smin=.4, smax=1.4, pipes=1).at(-S / 2, 6, S / 2 + 2.5), box(1.2, 2.6, 1.2, .1, GOLD).at(S / 2, 18, S / 2 + .5), cyl(.16, .5, 8, .02, RED).at(S / 2, 0, S / 2 + .9)]
    q += [beam((-S / 2, 0, S / 2 + .52), (-S / 2, 0, S / 2 + .95), .3, .3, .03, GRAPH)]
    return dict(P=merge(q), sub=7, ao=8, lod=2.6)

@piece
def mega_bay():
    """60 m of 34 m truss whose chords are trusses themselves."""
    L, S = 60, 34; q = []
    C = [(-S / 2, -S / 2), (S / 2, -S / 2), (S / 2, S / 2), (-S / 2, S / 2)]
    for i, (x, z) in enumerate(C):
        q += [truss((x, 0, z), (x, L, z), 4.2, 7, .24, m=HULL if i % 2 else METAL, seg=6, far=12), box(5.6, 7, 5.6, .6, HULL).at(x, 0, z - 2.8), box(6.0, 1.0, 6.0, .3, EMBER if i in (2, 3) else GRAPH).at(x, 4.2, z - 3)]
        x2, z2 = C[(i + 1) % 4]; q += [truss((x, 0, z), (x2, 0, z2), 2.6, 7, .18, m=METAL, seg=5, up=(0, 1, 0), far=9), truss((x, 0, z), (x2, L, z2), 2.2, 11, .17, m=METAL, seg=5, up=(0, 1, 0), tri=True, far=9)]
    q += [pipe([(S * .2, 0, -S / 2 + 2), (S * .2, L, -S / 2 + 2)], 1.1, 14, GOLD), pipe([(S * .2 - 2.6, 0, -S / 2 + 2), (S * .2 - 2.6, L, -S / 2 + 2)], .7, 12, METAL)] + [cyl(1.45, .8, 14, .1, GRAPH).rot('x', -90).at(S * .2, 6 + i * 12, -S / 2 + 2) for i in range(5)]
    q += [box(7, 13, 5, .5, HULL).at(-S * .3, 22, -S / 2 + 1.5), windows(11, 1.2, .3, .15, GRAPH, .6).rot('z', 90).at(-S * .3 + 3.55, 22, -S / 2 + 3.6), greeble(6, 11, 14, 1.4, 5, smax=3).at(-S * .3, 22, -S / 2 + 6.5)]
    return dict(P=merge(q), sub=14, ao=24, lod=4.5)

@piece
def hab_cyl():
    """Pressure module, 30 m long, 12 m across. Along +Y, centred."""
    R = 6; q = [lathe([(0, -15), (2.2, -15), (2.4, -14.6), (4.4, -13.4), (R, -12), (R, -6.4), (R - .35, -6.2), (R - .35, -5.4), (R, -5.2), (R, 5.2), (R - .35, 5.4), (R - .35, 6.2), (R, 6.4), (R, 12), (4.4, 13.4), (2.4, 14.6), (2.2, 15), (0, 15)], 32, HULL, crease=30, mats=[GRAPH, METAL, GOLD, GOLD, HULL, GRAPH, GRAPH, GRAPH, HULL, GRAPH, GRAPH, GRAPH, HULL, GOLD, GOLD, METAL, GRAPH]).rot('x', -90)]
    q += [lathe([(R + .02, a), (R + .45, a + .15), (R + .45, a + .75), (R + .02, a + .9)], 32, m).rot('x', -90) for a, m in ((-12.4, GRAPH), (11.5, GRAPH), (-.45, EMBER))]
    for s in (0, 180):
        for y0 in (-9.2, 2.8, -2.9): q.append(windows(4.6 if y0 != -2.9 else 3.4, 1.5, .5, .2, GRAPH, .65, 3).rot('z', 90).at(R + .12, y0 + 0, -.4).rot('y', 0).rot('z', s))
    for k in range(5): a = 40 + k * 25; q.append(windows(8.4, .9, .4, .15, GRAPH, .4).rot('z', 90).at(R + .05, 0, -.45).rot('y', -a).at(0, 9.2 - 0 if k % 2 else -9.2, 0))
    for a in range(0, 360, 60): q += [pipe([(R + .28, -11.5, 0), (R + .28, 11.5, 0)], .09, 6, METAL).rot('y', a + 14)] + [box(.5, .22, .34, .03, METAL).at(R + .14, y, 0).rot('y', a + 14) for y in (-11, -4, 4, 11)]
    q += [box(3.4, 6.4, 1.6, .2, GRAPH).at(0, -2, R - .3), greeble(3, 6, 12, 1.0, 11, smax=1.8).at(0, -2, R + 1.3), greeble(4, 9, 10, .8, 12, smax=2).at(0, 0, 0).rot('y', 180).at(0, 0, -R + .15)]
    q += [cyl(2.7, .9, 24, .1, METAL).rot('x', -90).at(0, 15, 0), cyl(2.7, .9, 24, .1, METAL).rot('x', 90).at(0, -15, 0), pipe([(1.2, 8, R), (1.2, 8, R + 5)], .08, 6, METAL), sphere(.35, 8, RED).at(1.2, 8, R + 5.1)]
    return dict(P=merge(q), sub=5, ao=9, lod=2.8)

def _facade(w, h, seed, floors=None, lit=.55):
    """Outer wall of a block, in the xz plane facing -Y: piers, floor slabs, window bands of different widths, service bays."""
    g = np.random.default_rng(seed); q = []; z = 1.2; n = 0
    while z < h - 3:
        fh = g.choice([3.4, 3.4, 4.2, 6.0]); 
        if z + fh > h - 1: break
        k = g.random(); x = -w / 2 + 1.4
        if k < .16: q += [box(w - 2, .5, fh - .8, .12, GRAPH).at(0, -.1, z)] + [box(.35, .55, fh - 1.2, .06, METAL).at(-w / 2 + 2 + i * 1.5, -.35, z + .2) for i in range(int((w - 4) / 1.5))]
        else:
            while x < w / 2 - 3:
                b = min(g.choice([4, 6, 9, 13]), w / 2 - 1.4 - x)
                if g.random() < .72: q.append(windows(b - .8, fh - 1.5, .5, .2, GRAPH, lit * g.uniform(.5, 1.4), max(1, int(b / 2.2))).at(x + b / 2, -.12, z + .4))
                elif g.random() < .5: q += [box(b - 1, .7, fh - 1.4, .12, HULL if g.random() < .6 else GOLD).at(x + b / 2, -.2, z + .3)]
                x += b
        if g.random() < .5: q.append(box(w, .7, .35, .08, HULL).at(0, -.2, z + fh - .5))
        z += fh; n += 1
    q += [pipe([(w / 2 - .7, -.35, .5), (w / 2 - .7, -.35, h - 1)], .22, 7, METAL), pipe([(w / 2 - 1.25, -.3, .5), (w / 2 - 1.25, -.3, h * .6), (w / 2 - 1.25, .3, h * .6 + .6)], .14, 6, GOLD)]
    return merge(q)

def _block(w, d, h, seed, lit=.55, m=HULL, b=.8):
    g = np.random.default_rng(seed); q = [box(w, d, h, b, m)]
    for i, (a, ww, dd) in enumerate(((0, w, d), (90, d, w), (180, w, d), (270, d, w))): q.append(_facade(ww - 1.6, h - .6, seed * 7 + i, lit=lit).at(0, -dd / 2, .3).rot('z', a))
    for sx in (-1, 1):
        for sy in (-1, 1): q.append(box(1.5, 1.5, h + 1.2, .25, GRAPH if seed % 2 else HULL).at(sx * (w / 2 - .2), sy * (d / 2 - .2), -.2))
    return merge(q)

@piece
def block_a():
    """Stepped city block: podium, tower, bridge, roof plant. 46 x 30 x 62 m."""
    q = [_block(46, 30, 17, 1), _block(30, 22, 25, 2).at(-5, 0, 17), _block(17, 17, 20, 3).at(-9, 0, 42), box(48, 32, 1.4, .4, GRAPH).at(0, 0, 16.4), box(31.6, 23.6, 1.2, .3, EMBER).at(-5, 0, 41.4)]
    q += [greeble(13, 26, 26, 3.4, 21, smax=5).at(15, 0, 17.8), greeble(9, 18, 14, 2.6, 22, smax=4).at(5.5, 0, 42.6), greeble(14, 14, 16, 3, 23, smax=4).at(-9, 0, 62), truss((-9, 0, 62), (-9, 0, 86), 1.6, 9, .11, tri=True), sphere(.5, 8, RED).at(-9, 0, 86.6), cyl(4.6, 1.1, 24, .2, HULL).at(17, -8, 17.6), lathe([(0, .9), (2.4, 1.3), (4.4, 2.8), (4.55, 2.7), (2.4, 1.0), (0, .6)], 28, HULL).rot('x', 35).at(17, -8, 19.6)]
    q += [box(1.0, 30.6, .35, .06, BLUE).at(23.1, 0, 12.6)]
    return dict(P=merge(q), sub=9, ao=20, lod=3.4)

@piece
def block_b():
    """Slab with a cut corner, terraces and a glazed atrium. 60 x 26 x 40 m."""
    q = [_block(60, 26, 13, 5, .6), _block(42, 22, 14, 6, .5).at(8, 0, 13), _block(22, 18, 12, 8, .7, GRAPH).at(16, 0, 27), box(62, 28, 1.2, .35, HULL).at(0, 0, 12.4), box(44, 24, 1.1, .3, HULL).at(8, 0, 26.4)]
    q += [lathe([(9.6, 0), (9.6, 1.0), (9.2, 1.0), (9.2, 1.3)], 28, GRAPH).at(-20, 0, 13.4), sphere(9.0, 28, GLASS, lo=0, hi=90, sq=.72).at(-20, 0, 14.4)] + [pipe([(9.15 * math.cos(t) , 0, 9.15 * .72 * math.sin(t)) for t in np.linspace(0, math.pi, 14)], .13, 5, METAL).rot('z', 30 * i).at(-20, 0, 14.4) for i in range(6)]
    q += [greeble(18, 20, 24, 3, 31, smax=5).at(-2, 0, 27.4), greeble(20, 15, 22, 3.2, 32, smax=5).at(16, 0, 39), pipe([(-8, -11.6, 13), (-8, -11.6, 25), (-4, -11.6, 29), (4, -11.6, 29)], .7, 10, GOLD, bend=2), sphere(.4, 8, RED).at(26.5, 8.4, 39.6)]
    return dict(P=merge(q), sub=9, ao=20, lod=3.4)

@piece
def tower():
    """Command spire, 150 m. Octagonal core with decks, radiators and a lantern."""
    q = [lathe([(0, 0), (15, 0), (15, 7), (12, 9), (12, 15), (9, 18), (8, 52), (8, 96), (11, 101), (13, 103), (13, 110), (11, 112), (6, 115), (5, 128), (2.2, 131), (1.2, 150), (0, 150)], 8, HULL, crease=20, mats=[GRAPH, HULL, GRAPH, HULL, HULL, HULL, HULL, HULL, GRAPH, HULL, GRAPH, HULL, HULL, HULL, METAL, METAL])]
    q = [q[0].rot('z', 22.5)]
    for i in range(8):
        a = i * 45; q += [windows(7.6, 3.2, .5, .25, GRAPH, .85, 4).at(0, -12.05, 104.6).rot('z', a), windows(4.6, 2.2, .4, .2, GRAPH, .6, 2).at(0, -11.2, 10.8).rot('z', a), beam((3.2, -8.0, 18), (3.05, -7.1, 97), .55, .7, .1, GRAPH).rot('z', a)]
        for k in range(6): q.append(windows(3.2, 5.6 if (k + i) % 3 else 1.6, .4, .15, METAL, .45 if (k * 3 + i) % 4 else .9, 2).at(-.6, -(7.9 - k * .06), 22 + k * 12.2).rot('z', a))
    for z, r in ((40, 12.5), (68, 11.5), (90, 10.5)):
        q += [lathe([(7.4, 0), (r, .8), (r, 1.9), (7.4, 2.4)], 24, HULL).at(0, 0, z), lathe([(r + .02, 1.1), (r + .15, 1.2), (r + .15, 1.5), (r + .02, 1.6)], 24, WARM if z != 68 else BLUE).at(0, 0, z)] + [beam((7.4, 0, -4), (r - .8, 0, .6), .35, .5, .06, METAL).rot('z', 45 * i).at(0, 0, z) for i in range(8)]
    for a in (0, 180): q += [box(.3, 14, 5.0, .08, RAD, p=k / 6).at(0, 16.6, 50 + k * 5.9).rot('z', a) for k in range(6)] + [box(.5, .5, 35, .06, HULL).at(0, 23.8, 50).rot('z', a), beam((0, 7, 52), (0, 9.6, 52), .5, .5, .05, METAL).rot('z', a), beam((0, 7, 80), (0, 9.6, 80), .5, .5, .05, METAL).rot('z', a), pipe([(.4, 9.2, 50), (.4, 9.2, 84)], .22, 6, GOLD).rot('z', a)]
    q += [greeble(16, 16, 22, 2.4, 41, smax=3).at(0, 0, 112.2), sphere(.7, 8, RED).at(0, 0, 150.6)] + [rod((0, 0, 118), (9 * math.cos(t), 9 * math.sin(t), 134), .12, 5) for t in np.arange(0, 6.2, 2.094)]
    return dict(P=merge(q), sub=10, ao=22, lod=3.5)

@piece
def tanks():
    """Four propellant spheres in a cradle, 30 x 30 x 18."""
    q = [truss((-13, y, 1), (13, y, 1), 2, 8, .14) for y in (-7, 7)] + [truss((x, -13, 1), (x, 13, 1), 2, 8, .14) for x in (-7, 7)]
    for i, (x, y) in enumerate(((-7, -7), (7, -7), (7, 7), (-7, 7))):
        m = GOLD if i in (0, 2) else HULL; q += [sphere(6.2, 30, m).at(x, y, 9.4), lathe([(6.22, -.5), (6.5, -.4), (6.5, .4), (6.22, .5)], 32, GRAPH if m == GOLD else EMBER).at(x, y, 9.4), cyl(1.4, .8, 16, .1, METAL).at(x, y, 15.4), pipe([(x, y, 15.6), (x, y, 17.4), (x * .3, y * .3, 17.4), (0, 0, 16)], .32, 9, METAL, bend=1)] + [beam((x + 4.6 * a, y + 4.6 * b, 1.5), (x + 3.9 * a, y + 3.9 * b, 5.6), .45, .45, .05, METAL) for a in (-1, 1) for b in (-1, 1)]
        for k in range(4): q.append(pipe([(x + 6.26 * math.cos(t), y, 9.4 + 6.26 * math.sin(t)) for t in np.linspace(-1.2, 1.2, 9)], .05, 4, METAL).at(-x, -y, 0).rot('z', 45 + 90 * k).at(x, y, 0))
    q += [cyl(2.0, 15, 18, .3, HULL).at(0, 0, 1), box(5, 5, 2.4, .2, GRAPH).at(0, 0, 0), greeble(4, 4, 8, 1, 51, smax=1.4).at(0, 0, 16)]
    return dict(P=merge(q), sub=5, ao=9, lod=2.6)

@piece
def radiator():
    """Radiator wing, 72 x 20 m, along +Y from a rotary joint at the origin, in the xy plane."""
    q = [cyl(1.6, 3, 20, .2, HULL).rot('x', -90), cyl(2.0, .7, 20, .1, EMBER).rot('x', -90).at(0, 2.4, 0), truss((0, 3, 0), (0, 74, 0), 1.6, 24, .11), pipe([(.5, 3, 1.1), (.5, 73, 1.1)], .24, 8, GOLD), pipe([(-.5, 3, 1.1), (-.5, 73, 1.1)], .24, 8, GOLD)]
    for i in range(12):
        for s in (-1, 1): y = 5.4 + i * 5.8; q += [box(9.0, 5.4, .22, .06, RAD, p=i / 12).at(s * 5.6, y + 2.6, -.1), beam((s * .8, y + 2.6, 0), (s * 10.2, y + 2.6, 0), .22, .4, .03, METAL), pipe([(s * 1.0, y + .3, .16), (s * 9.7, y + .3, .16), (s * 9.7, y + 5.0, .16), (s * 1.0, y + 5.0, .16)], .07, 5, METAL, bend=.5)]
    return dict(P=merge(q), sub=8, ao=6, lod=2.4)

@piece
def solar_wing():
    """Solar array, 96 x 24 m, along +Y from a gimbal at the origin, in the xy plane."""
    q = [cyl(1.4, 3, 18, .2, HULL).rot('x', -90), box(4.4, 3, 2.2, .25, GRAPH).at(0, 4, -1.1), truss((0, 5, -.7), (0, 97, -.7), 1.1, 40, .08, tri=True)]
    for s in (-1, 1):
        for i in range(16):
            y = 7 + i * 5.6; q += [box(10.4, 5.35, .10, .03, CELL).at(s * 6.2, y + 2.7, 0), beam((s * .8, y, -.05), (s * 11.6, y, -.05), .16, .24, .03, METAL)]
        q += [beam((s * 11.5, 6.5, 0), (s * 11.5, 96.6, 0), .24, .3, .04, METAL), beam((s * .95, 6.5, 0), (s * .95, 96.6, 0), .16, .3, .04, METAL), cyl(.2, .5, 8, .03, RED).at(s * 11.5, 96.6, 0)]
    q += [beam((-11.8, 96.8, 0), (11.8, 96.8, 0), .5, .5, .06, GOLD)]
    return dict(P=merge(q), sub=8, ao=5, lod=2.4)

@piece
def dish():
    """Tracking dish, 26 m across, on an az-el mount."""
    q = [cyl(4.4, 2.4, 24, .3, HULL), cyl(3.2, 5, 20, .3, GRAPH).at(0, 0, 2.4), box(2.0, 3.4, 8.4, .3, HULL).at(-3.9, 0, 6), box(2.0, 3.4, 8.4, .3, HULL).at(3.9, 0, 6), cyl(1.5, 9.8, 18, .2, METAL).rot('y', 90).at(-4.9, 0, 12.6), box(2.2, 6, 3.2, .3, EMBER).at(-3.9, 4, 11), box(2.2, 6, 3.2, .3, EMBER).at(3.9, 4, 11)]
    pr = [(r, r * r / 26 + 2.0) for r in np.linspace(0, 13, 9)]; d = [lathe(pr[::-1] + [(0, 2.0)], 36, HULL, crease=60), lathe([(r, z - .35) for r, z in pr], 36, GRAPH, crease=60), lathe([(13, 8.15), (13.25, 8.3), (13.25, 8.6), (13, 8.5)], 36, METAL)]
    d += [beam((r0 * math.cos(t), r0 * math.sin(t), r0 * r0 / 26 + 1.4), (r1 * math.cos(t), r1 * math.sin(t), r1 * r1 / 26 + 1.5), .18, .6, .03, METAL) for t in np.arange(0, 6.28, math.pi / 8) for r0, r1 in ((1, 6.5), (6.5, 12.7))]
    d += [rod((8.4 * math.cos(t), 8.4 * math.sin(t), 4.7), (.6 * math.cos(t), .6 * math.sin(t), 13), .14, 6, METAL) for t in np.arange(.5, 6.2, 2.094)] + [cyl(.9, 1.8, 14, .15, GOLD).at(0, 0, 12.4), cyl(.4, 1, 10, .05, GRAPH).at(0, 0, 11.5), sphere(.25, 8, RED).at(0, 0, 14.4)]
    q.append(merge(d).rot('x', 52).at(0, 0, 12.6)); q += [greeble(5, 5, 9, 1, 61, smax=1.4).at(0, 0, 7.4)]
    return dict(P=merge(q), sub=5, ao=10, lod=2.4)

@piece
def masts():
    """Antenna farm on a 24 x 24 pad."""
    g = np.random.default_rng(7); q = [box(24, 24, 1.2, .3, GRAPH), greeble(22, 22, 36, 1.6, 71, smax=3).at(0, 0, 1.2)]
    for i in range(9):
        x, y = g.uniform(-9.5, 9.5, 2); h = g.uniform(12, 44); k = i % 3
        if k == 0: q += [truss((x, y, 1), (x, y, h), 1.1, int(h / 1.6), .07, tri=True)] + [rod((x - 2.5 + .5 * j, y, h * (.55 + .06 * j)), (x + 2.5 - .5 * j, y, h * (.55 + .06 * j)), .05, 5) for j in range(5)]
        elif k == 1: q += [rod((x, y, 1), (x, y, h * .6), .28, 8, HULL), rod((x, y, h * .6), (x, y, h), .10, 6), lathe([(0, 0), (2.4, .7), (2.5, .6), (0, -.2)], 18, HULL).rot('x', 60 + 20 * i).at(x, y, h * .6)]
        else: q += [rod((x, y, 1), (x, y, h), .16, 6, GOLD)] + [cyl(.7 - .06 * j, .16, 12, .03, METAL).at(x, y, h * .4 + j * 1.3) for j in range(7)]
        q.append(sphere(.28, 8, RED).at(x, y, h + .2))
    return dict(P=merge(q), sub=7, ao=8, lod=1.8)


# ───────────── at the road ─────────────
@piece
def frame_gate():
    """Road-spanning portal: tapered legs, cranked beam, light line on the inside edge. Clear 27 x 10 m."""
    pts = [(-15.2, -2.4), (-14.6, 6.6), (-10.6, 11.2), (10.6, 11.2), (14.6, 6.6), (15.2, -2.4)]; q = []
    for (x0, z0), (x1, z1) in zip(pts, pts[1:]): q += [beam((x0, 0, z0), (x1, 0, z1), 1.5, 1.15, .22, HULL, up=(0, 1, 0)), beam((x0, .85, z0), (x1, .85, z1), .30, .8, .06, GRAPH, up=(0, 1, 0)), beam((x0, -.85, z0), (x1, -.85, z1), .30, .8, .06, GRAPH, up=(0, 1, 0))]
    inn = [(-14.4, -.6), (-13.9, 6.3), (-10.3, 10.5), (10.3, 10.5), (13.9, 6.3), (14.4, -.6)]; q += [beam((x0, 0, z0), (x1, 0, z1), .30, .16, .03, BLUE, up=(0, 1, 0)) for (x0, z0), (x1, z1) in zip(inn, inn[1:])]
    for x, z in pts[1:-1]: q += [cyl(1.0, 2.1, 12, .15, GRAPH).rot('x', -90).at(x, -1.05, z), cyl(.5, 2.4, 10, .1, EMBER).rot('x', -90).at(x, -1.2, z)]
    q += [box(5.0, 2.2, 1.1, .15, GRAPH).at(0, 0, 11.6), greeble(16, 1.6, 12, .8, 81, smin=.3, smax=1.2, pipes=2).at(0, 0, 11.8), pipe([(-14.9, .2, -2), (-14.3, .2, 6.9), (-10.4, .2, 12.1), (-3, .2, 12.1)], .12, 6, GOLD)] + [beam((s * 15, 0, -2.2), (s * 11.4, 0, -4.2), .7, .7, .1, METAL) for s in (-1, 1)]
    q += [box(.5, .5, .4, .06, WHITE).at(s * 7, -.7, 10.3) for s in (-1, 1)]
    return dict(P=merge(q), sub=4, ao=7, lod=1.4)

@piece
def frame_ring():
    """Ring frame for tubes, loops and inverted road: radius 17 m around a point 8 m above the road."""
    R = 17; q = [lathe([(R, -1.1), (R + 1.5, -.8), (R + 1.5, .8), (R, 1.1), (R - .2, .4), (R - .2, -.4), (R, -1.1)], 48, HULL, crease=20, mats=[GRAPH, HULL, GRAPH, HULL, BLUE, HULL]).rot('x', -90)]
    for a in range(0, 360, 30): q += [box(2.2, 2.6, 2.1, .2, GRAPH if a % 60 else EMBER).at(0, 0, R + .1).rot('y', a), box(.8, 3.0, .9, .1, METAL).at(0, 0, R + 1.6).rot('y', a + 9)]
    q += [pipe([((R + 1.7) * math.cos(t), .5, (R + 1.7) * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 49)], .14, 6, GOLD)]
    return dict(P=merge(q).at(0, 0, 8), sub=4, ao=6, lod=1.8)

@piece
def lamp():
    """Road-edge light mast leaning over the road (right side, x = 0 is its foot)."""
    q = [box(.9, 1.3, .5, .1, GRAPH), beam((0, 0, .4), (.35, 0, 5.4), .42, .62, .1, HULL, up=(0, 1, 0)), beam((.35, 0, 5.3), (-2.4, 0, 7.4), .34, .5, .08, HULL, up=(0, 1, 0)), box(2.0, .7, .22, .06, GRAPH).rot('y', 14).at(-2.8, 0, 7.45), box(1.7, .46, .08, .02, WARM).rot('y', 14).at(-2.86, 0, 7.36), cyl(.34, .8, 10, .05, EMBER).rot('x', -90).at(.35, -.4, 5.4), beam((.26, -.3, 1.2), (.52, -.3, 4.8), .1, .06, .02, BLUE, up=(0, 1, 0))]
    return dict(P=merge(q), sub=3, ao=4, lod=.9)

@piece
def bollard():
    """Marshal post with a light, for the edge of the road."""
    q = [box(.7, .7, 1.4, .1, HULL), box(.78, .78, .2, .05, GRAPH).at(0, 0, .5), box(.56, .56, .3, .06, BLUE).at(0, 0, 1.38), box(.7, .7, .1, .03, GRAPH).at(0, 0, 1.66)]
    return dict(P=merge(q), sub=3, ao=2, lod=.5)

def _person(seed, z=0):
    g = np.random.default_rng(seed); s = g.uniform(.92, 1.08); m = int(g.choice([HULL, EMBER, GRAPH, GOLD, METAL])); a = g.uniform(-.25, .5)
    return merge([box(.34, .24, .8, .06, GRAPH), box(.46, .28, .62, .09, m).at(0, 0, .8), sphere(.125, 8, METAL).at(0, 0, 1.56), beam((-.27, 0, 1.36), (-.36, a, .9 + a), .11, .11, .02, m), beam((.27, 0, 1.36), (.36, a * .5, .95 + a), .11, .11, .02, m)]).scale(s)

@piece
def stand():
    """Grandstand, 44 m long, faces -X (put it on the right-hand side; mirror by turning). Rows of spectators under a glass roof."""
    q = []; L = 44; n = 9
    for i in range(n): q += [box(1.25, L, .5 + i * .62, .05, GRAPH if i % 2 else HULL).at(1 + i * 1.2, 0, 0), quad((.75 + i * 1.2, L / 2 - .6, .52 + i * .62), (.75 + i * 1.2, -L / 2 + .6, .52 + i * .62), (1.35 + i * 1.2, -L / 2 + .6, 1.75 + i * .62), (1.35 + i * 1.2, L / 2 - .6, 1.75 + i * .62), CROWD, i / n)]
    q += [box(1.4, L + 1.5, 9.2, .3, HULL).at(12.6, 0, 0), box(13, 1.0, 6.6, .3, HULL, taper=(.62, 1), off=(2.4, 0)).at(6.0, L / 2 + .4, 0), box(13, 1.0, 6.6, .3, HULL, taper=(.62, 1), off=(2.4, 0)).at(6.0, -L / 2 - .4, 0), box(.35, L, 1.3, .08, GRAPH).at(.1, 0, .2), box(.12, L - .4, .16, .03, BLUE).at(-.12, 0, 1.2)]
    for y in np.linspace(-L / 2 + 2, L / 2 - 2, 6): q += [beam((12.4, y, 8.6), (1.0, y, 12.4), .5, .9, .1, HULL, up=(0, 1, 0)), beam((12.6, y, 4), (14.6, y, 0), .5, .7, .1, METAL, up=(0, 1, 0)), beam((10.4, y, 9.0), (10.4, y, 5.8), .25, .25, .04, METAL)]
    q += [quad((12.2, -L / 2, 9.4), (12.2, L / 2, 9.4), (.4, L / 2, 13.2), (.4, -L / 2, 13.2), GLASS), quad((.4, -L / 2, 13.1), (.4, L / 2, 13.1), (12.2, L / 2, 9.3), (12.2, -L / 2, 9.3), GLASS), beam((.4, -L / 2, 13.1), (.4, L / 2, 13.1), .4, .5, .08, HULL), beam((.3, -L / 2 + .5, 12.75), (.3, L / 2 - .5, 12.75), .2, .14, .03, WARM), windows(L - 6, 2.2, .4, .2, GRAPH, .9, 14).rot('z', -90).at(11.8, 0, 6.6), greeble(2.4, L - 6, 26, 1.4, 91, smax=2.2).at(14, 0, 0)]
    q += [rod((1, s * (L / 2 - 1), 12.9), (1, s * (L / 2 - 1), 18), .08, 6, METAL) for s in (-1, 1)]
    return dict(P=merge(q), sub=5, ao=8, lod=2.4)

@piece
def start_gate():
    """Start gantry: twin blades, a lens of light, five lamps, the circuit's name on both faces. Clear 28 x 12 m."""
    q = []
    for s in (-1, 1):
        blade = plate([(0, 0), (4.6, 0), (3.9, 9), (2.6, 19), (.8, 26), (0, 26), (.9, 16), (.4, 8)], 3.4, .25, HULL, side=HULL).rot('x', 90).at(0, 1.7, -3); core = plate([(1.0, 1), (3.6, 1), (3.0, 9), (2.0, 18), (1.2, 18), (1.7, 9)], 3.9, .1, GRAPH).rot('x', 90).at(0, 1.95, -3)
        line = merge([beam((.62, y, -1), (1.05, y, 5), .22, .1, .02, BLUE, up=(0, 1, 0)) for y in (-1.76, 1.76)] + [beam((1.05, y, 5), (1.45, y, 13), .22, .1, .02, BLUE, up=(0, 1, 0)) for y in (-1.76, 1.76)]); b = merge([blade, core, line, box(6.4, 5, 2.6, .5, GRAPH).at(2.2, 0, -4.6), box(3.8, 3.6, .5, .1, EMBER).at(2.0, 0, 4.6)]).at(14.4, 0, 0); q.append(b if s > 0 else b.scale(-1, 1, 1))
    q += [plate([(-16.6, 12.0), (16.6, 12.0), (15.8, 17.6), (9, 18.8), (-9, 18.8), (-15.8, 17.6)], 2.4, .2, HULL).rot('x', 90).at(0, 1.2, 0), plate([(-14.4, 12.7), (14.4, 12.7), (13.9, 16.9), (-13.9, 16.9)], 2.7, .08, GRAPH).rot('x', 90).at(0, 1.35, 0)]
    q += [quad((-13.6, -1.42, 13.0), (13.6, -1.42, 13.0), (13.6, -1.42, 16.6), (-13.6, -1.42, 16.6), SIGN, 0, [(0, .875), (1, .875), (1, 1), (0, 1)]), quad((13.6, 1.42, 13.0), (-13.6, 1.42, 13.0), (-13.6, 1.42, 16.6), (13.6, 1.42, 16.6), SIGN, 0, [(0, .875), (1, .875), (1, 1), (0, 1)])]
    q += [box(12.4, 1.8, .9, .2, GRAPH).at(0, 0, 11.1)] + [cyl(.44, .3, 14, .05, RED, 1.).rot('x', 90).at(-4.4 + 2.2 * i, -.9, 11.55) for i in range(5)] + [beam((-15.8, y, 11.95), (15.8, y, 11.95), .2, .14, .03, BLUE) for y in (-1.0, 1.0)]
    q += [lathe([(5.2, -.5), (5.9, -.7), (6.4, 0), (5.9, .7), (5.2, .5)], 48, GOLD).rot('x', 90).at(0, 0, 24.2), lathe([(4.9, -.12), (5.15, -.2), (5.15, .2), (4.9, .12)], 48, WARM).rot('x', 90).at(0, 0, 24.2), sphere(1.5, 20, WARM).at(3.7, 0, 24.2 + 2.6), beam((-5.6, 0, 18.6), (-4.4, 0, 20.4), .7, .8, .1, HULL, up=(0, 1, 0)), beam((5.6, 0, 18.6), (4.4, 0, 20.4), .7, .8, .1, HULL, up=(0, 1, 0))]
    q += [greeble(12, 1.8, 14, 1.0, 95, smax=1.6).at(0, 0, 18.8)]
    return dict(P=merge(q), sub=4, ao=9)

@piece
def control():
    """Race control: a glazed lens on two pylons with a timing screen, stands beside the deck, faces -X. 16 x 40 x 34 m."""
    q = [box(8, 8, 18, .8, HULL, taper=(.7, .8)).at(7, y, 0) for y in (-11, 11)] + [box(8.6, 2, 15, .3, GRAPH, taper=(.7, 1)).at(7, y, .5) for y in (-11, 11)]
    q += [lathe([(0, 0), (6, 0), (9.2, 2), (10, 4), (9.4, 4.2), (9.4, 7.4), (10, 7.6), (9, 9.6), (5, 11), (0, 11.4)], 40, HULL, crease=25, mats=[GRAPH, GRAPH, HULL, HULL, WIN, HULL, HULL, HULL, GRAPH]).scale(.8, 2.0, 1).at(7, 0, 17), lathe([(9.42, 0), (9.75, .1), (9.75, .35), (9.42, .45)], 40, WARM).scale(.8, 2.0, 1).at(7, 0, 20.75)]
    q += [box(.8, 17, 9, .2, GRAPH).at(1.2, 0, 5.6), quad((.78, 8, 6.1), (.78, -8, 6.1), (.78, -8, 14.1), (.78, 8, 14.1), SCREEN, 0, [(0, 0), (1, 0), (1, 1), (0, 1)]), beam((1.4, -8.6, 10), (6, -10, 10), .5, .5, .06, METAL), beam((1.4, 8.6, 10), (6, 10, 10), .5, .5, .06, METAL), greeble(7, 20, 22, 1.8, 97, smax=2.6).at(7, 0, 28.2), truss((7, 6, 28), (7, 6, 46), 1.3, 9, .08, tri=True), sphere(.4, 8, RED).at(7, 6, 46.4)]
    return dict(P=merge(q), sub=5, ao=10, lod=2.5)

@piece
def board():
    """Sponsor board, 15 x 4.4 m, facing -Y, on a truss foot. The picture is chosen per instance."""
    q = [box(15.6, .7, 5.0, .15, GRAPH).at(0, .4, 2.2), quad((-7.5, .03, 2.5), (7.5, .03, 2.5), (7.5, .03, 6.9), (-7.5, .03, 6.9), SIGN, 1., [(0, 0), (1, 0), (1, 1), (0, 1)]), beam((-7.8, 0, 7.3), (7.8, 0, 7.3), .24, .3, .05, HULL)] + [truss((x, .9, -1), (x, .9, 7), 1.0, 6, .09, tri=True) for x in (-5, 5)] + [beam((x, -.9, 7.7), (x, .3, 7.4), .1, .1, .02, METAL) for x in (-6, -2, 2, 6)] + [box(1.2, .3, .2, .04, WARM).at(x, -1, 7.6) for x in (-6, -2, 2, 6)]
    return dict(P=merge(q), sub=4, ao=4, lod=1.2)

@piece
def crew():
    """A few people in suits with a tool cart."""
    q = [_person(i).rot('z', 70 * i).at(x, y, 0) for i, (x, y) in enumerate(((0, 0), (1.3, .5), (-1.1, 1.0), (.3, 2.1)))] + [box(1.1, 2.0, .7, .08, EMBER).at(2.8, .4, .35), box(.9, .8, .5, .05, GRAPH).at(2.8, .7, 1.05)] + [cyl(.28, .2, 10, .03, GRAPH).rot('y', 90).at(2.8 + s * .6 - .1, .4 + t * .7, .28) for s in (-1, 1) for t in (-1, 1)]
    return dict(P=merge(q), sub=2, ao=2, lod=.6)


# ───────────── ships ─────────────
def _engine(r=2.4): return merge([lathe([(0, 2.6), (r * .55, 2.6), (r * .6, 1.8), (r * .8, .9), (r, 0), (r * .94, 0), (r * .5, 2.0), (0, 2.0)], 22, GRAPH, crease=40, mats=[METAL, GRAPH, GRAPH, GRAPH, METAL, GRAPH, WARM]), cyl(r * .7, 1.8, 18, .2, HULL).at(0, 0, 2.4)] + [pipe([(r * .6 * math.cos(t), r * .6 * math.sin(t), 3.4), (r * .85 * math.cos(t), r * .85 * math.sin(t), 1.0)], .1 * r / 2.4, 5, GOLD) for t in np.arange(0, 6.2, 1.047)])

@piece
def freighter():
    """Bulk freighter, 190 m, along +Y (bow at +Y). Spine, bridge head, rows of containers, tanks, engine block."""
    q = [truss((0, -62, 0), (0, 58, 0), 7, 17, .34, m=HULL, chord=.5), pipe([(1.5, -62, -2.6), (1.5, 58, -2.6)], .7, 10, GOLD), pipe([(-1.2, -62, -2.6), (-1.2, 58, -2.6)], .5, 10, METAL)]
    q += [plate([(-9, 0), (9, 0), (11, 8), (10, 22), (5.5, 34), (-5.5, 34), (-10, 22), (-11, 8)], 9, 1.2, HULL).at(0, 58, -4.5), plate([(-7, 0), (7, 0), (8.2, 6), (6, 17), (-6, 17), (-8.2, 6)], 4.6, .9, HULL).at(0, 62, 4.5), windows(9.6, 1.4, .5, .25, GRAPH, .95, 6).rot('z', 180).at(0, 79.2, 6.2), box(20.6, 3, 9.6, .4, EMBER).at(0, 66, -4.8), greeble(13, 13, 18, 1.8, 101, smax=3).at(0, 68, 9.1), truss((3, 66, 9), (3, 66, 20), 1, 8, .07, tri=True), sphere(.4, 8, RED).at(3, 66, 20.3)]
    for s in (-1, 1): q += [windows(17, 1.1, .4, .2, GRAPH, .6, 8).rot('z', 90 * s).at(s * 10.9, 71, 1.2), windows(12, .9, .4, .2, GRAPH, .4, 5).rot('z', 90 * s).at(s * 10.9, 71, -2.2)]
    g = np.random.default_rng(3); cm = [HULL, EMBER, GRAPH, HULL, METAL, GOLD, HULL, EMBER]
    for i in range(8):
        y = -52 + i * 13.4
        for a in range(4):
            m = int(g.choice(cm)); c = [box(7.4, 12.2, 6.2, .35, m), box(7.7, .7, 6.5, .12, GRAPH).at(0, -4.6, -.15), box(7.7, .7, 6.5, .12, GRAPH).at(0, 4.6, -.15)] + [box(7.55, .22, 6.3, .04, m).at(0, -3.2 + 1.28 * k, -.02) for k in range(6)]
            for e in c[1:]: e.k[:] = 3
            if g.random() < .9: q.append(merge(c).at(0, y, 4.4).rot('y', 90 * a + 0))
    q += [box(17, 20, 15, 1.4, HULL, taper=(.86, 1)).at(0, -73, -7.5), box(19, 5, 13, .8, GRAPH).at(0, -70, -6.5), greeble(12, 16, 26, 2.6, 103, smax=4).at(0, -73, 7.5)] + [sphere(5.2, 22, GOLD).at(s * 11.5, -61, 0) for s in (-1, 1)] + [_engine(3.6).rot('x', -90).at(x, -88.5, z) for x in (-4.6, 4.6) for z in (-4, 4)]
    q += [box(.3, 16, 13, .08, RAD).rot('y', 90 * s).at(s * 9, -76, 0).rot('y', 0) for s in (-1, 1)]
    return dict(P=merge(q), sub=9, ao=14, lod=6.5)

@piece
def shuttle():
    """Crew shuttle, 26 m, bow at +Y."""
    pr = [(0, 13), (1.0, 12.6), (2.1, 11), (3.0, 7.6), (3.4, 3), (3.4, -6), (2.8, -9.5), (2.2, -10.5), (0, -10.5)]
    q = [lathe(pr[::-1], 28, HULL, crease=30).rot('x', -90).scale(1.15, 1, .82), box(6.9, 9, 1.4, .3, GRAPH).at(0, -3, -3.1), plate([(-2.9, -8.5), (2.9, -8.5), (11.5, -9.5), (11.5, -6.5), (3.4, 3), (-3.4, 3), (-11.5, -6.5), (-11.5, -9.5)], .5, .12, HULL).at(0, 0, -1.6), quad((-1.6, 9.9, 1.35), (1.6, 9.9, 1.35), (1.75, 7.4, 2.35), (-1.75, 7.4, 2.35), GLASS), box(5.2, .8, 3.2, .1, EMBER).at(0, 4.6, -.4)]
    for s in (-1, 1): q += [plate([(0, 0), (4, 0), (1.4, 4.2), (.2, 4.2)], .35, .08, HULL).rot('x', 90).rot('z', 90).at(s * 11.3, -9.6, -1.5), windows(6.4, .6, .2, .1, GRAPH, .9, 5).rot('z', 90 * s).at(s * 3.8, 1.2, .5), beam((s * 11.45, -9.4, -1.3), (s * 11.45, -6.8, -1.3), .1, .1, .02, BLUE), _engine(1.15).rot('x', -90).at(s * 2.0, -12.6, .4)]
    q += [_engine(1.15).rot('x', -90).at(0, -12.6, -1.4), greeble(3.4, 7, 14, .7, 111, smin=.3, smax=1.4).at(0, -4, 2.4), sphere(.18, 6, RED).at(0, -8, 3.5)]
    return dict(P=merge(q), sub=3.5, ao=5, lod=1.4)

@piece
def tug():
    """Work pod with two arms, 7 m."""
    q = [sphere(2.0, 20, HULL).scale(1, 1.1, 1), sphere(1.75, 18, GLASS, lo=-10, hi=88).rot('x', -72).at(0, .55, .12), lathe([(2.02, -.3), (2.3, -.2), (2.3, .2), (2.02, .3)], 22, EMBER).rot('x', 90).at(0, -.5, 0), box(2.8, 1.8, 2.6, .25, GRAPH).at(0, -2.2, -1.3), box(.5, .3, .3, .05, WHITE).at(-1.4, 1.5, 1.2), box(.5, .3, .3, .05, WHITE).at(1.4, 1.5, 1.2)] + [_engine(.55).rot('x', -90).at(x, -3.9, z) for x in (-.8, .8) for z in (-.7, .7)]
    for s in (-1, 1): q += [pipe([(s * 1.9, .2, -.8), (s * 3.0, 1.6, -1.2), (s * 1.9, 4.2, -.7)], .18, 8, METAL, bend=.2), box(.5, .9, .4, .06, HAZ).at(s * 1.9, 4.4, -.9), sphere(.3, 8, GRAPH).at(s * 3.0, 1.6, -1.2)]
    return dict(P=merge(q), sub=2, ao=3, lod=.8)


# ───────────── mining ─────────────
@piece
def rig():
    """Drill rig standing on rock, 26 m high; the drill string is at x = 0, y = 6."""
    q = [box(12, 14, 2.2, .4, GRAPH).at(0, -2, 1.5), box(7, 6, 4.2, .4, HULL).at(-1.5, -5, 3.7), windows(5, 1.3, .35, .15, GRAPH, .95, 3).at(-1.5, -8.05, 5.6), truss((0, 6, 0), (0, 6, 25), 2.8, 10, .15, m=EMBER), cyl(.5, 25, 12, .05, METAL).at(0, 6, -2), box(3.4, 3.4, 2.6, .25, GOLD).at(0, 6, 14), beam((0, 0, 3), (0, 5, 16), .5, .7, .08, HULL), greeble(9, 8, 20, 2, 121, smax=2.6).at(1, -1, 3.7), pipe([(3, 4, 14), (4.4, 1, 10), (4, -3, 5), (3, -5, 4)], .28, 8, GRAPH, bend=2)]
    for x in (-1, 1):
        for y in (-1, 1): q += [beam((x * 5, -2 + y * 6, 2.4), (x * 8.4, -2 + y * 9, .2), .6, .8, .1, METAL), cyl(1.3, .5, 12, .1, METAL).at(x * 8.6, -2 + y * 9.2, -.4)]
    q += [box(1.4, .5, .9, .1, WHITE).rot('x', -30).at(x, 5, 21) for x in (-2.2, 2.2)] + [box(3.5, .3, .8, .05, HAZ).at(0, 4.4, 8), sphere(.35, 8, RED).at(0, 6, 25.4)]
    return dict(P=merge(q), sub=4, ao=7, lod=1.6)

@piece
def flood():
    """Floodlight mast, 14 m, lamps face -Y."""
    q = [box(2.6, 2.6, .6, .12, GRAPH), truss((0, 0, .4), (0, 0, 12), 1.0, 9, .07), box(5.4, .4, .4, .06, METAL).at(0, 0, 12)] + [merge([box(1.5, .9, 1.1, .12, GRAPH), quad((-.62, -.47, .14), (.62, -.47, .14), (.62, -.47, .96), (-.62, -.47, .96), WHITE)]).rot('x', 18).at(-1.8 + i * 1.8, -.2, 12.2 + 1.3 * j) for i in range(3) for j in range(2)] + [beam((x, y, .3), (0, 0, 6), .12, .12, .02, METAL) for x in (-2.4, 2.4) for y in (-2.4, 2.4)]
    return dict(P=merge(q), sub=3, ao=4, lod=.8)

@piece
def arm():
    """Robotic arm, about 34 m of reach, base at the origin."""
    q = [cyl(2.2, 2.4, 20, .3, GRAPH), cyl(1.7, 2, 18, .2, HULL).at(0, 0, 2.4), cyl(1.5, 3.8, 18, .2, EMBER).rot('y', 90).at(-1.9, 0, 5), cyl(1.0, 15, 16, .1, HULL).frame((0, 0, 5), *basis((.1, .55, .82))), cyl(1.3, 3.4, 16, .2, EMBER).rot('y', 90).at(-.3, 8.3, 17.4), cyl(.8, 17, 16, .1, HULL).frame((1.4, 8.3, 17.4), *basis((.05, .97, -.2))), cyl(1.0, 2.8, 14, .15, EMBER).rot('y', 90).at(.8, 24.7, 14), box(1.5, 3, 1.5, .2, GRAPH).at(2.2, 26.4, 13.0)] + [beam((2.2 + s * .8, 27.8, 13.4), (2.2 + s * 1.1, 30.4, 12.8), .3, .5, .06, METAL) for s in (-1, 1)]
    q += [pipe([(1.1, .5, 6), (1.8, 4.8, 12), (1.8, 7.6, 17), (2.4, 9.5, 18.6), (2.6, 16, 17.4), (2.6, 23, 15.6)], .16, 6, GOLD, bend=1), lathe([(1.02, 0), (1.06, .02), (1.06, .5), (1.02, .52)], 16, HAZ).frame((.7, 3.9, 10.7), *basis((.1, .55, .82)))]
    return dict(P=merge(q), sub=4, ao=6, lod=1.4)

@piece
def containers():
    """Stack of cargo pods, 26 x 14 x 11 m."""
    g = np.random.default_rng(12); q = []
    for x in range(2):
        for y in range(2):
            for z in range(3 if (x + y) % 2 == 0 else 2):
                m = int(g.choice([HULL, EMBER, GRAPH, GOLD, HULL, METAL])); q += [box(12, 6, 3.5, .18, m).at(-6.5 + 13 * x + g.uniform(-.3, .3), -3.4 + 6.8 * y, z * 3.65)] + [box(.35, 6.15, 3.6, .05, GRAPH).at(-6.5 + 13 * x + s, -3.4 + 6.8 * y, z * 3.65 - .04) for s in (-5.2, -1.8, 1.8, 5.2)] + [box(1.2, 6.2, .8, .05, HAZ if g.random() < .3 else SIGN if False else m).at(-6.5 + 13 * x, -3.4 + 6.8 * y, z * 3.65 + 1.2)]
    return dict(P=merge(q), sub=5, ao=6, lod=1.6)


# ───────────── habitat ring ─────────────
@piece
def ring_seg():
    """1/36 of the spinning habitat (radius 340 m to the floor). Axis = Y through the origin; this piece sits around -Z.
    Floor outside, terraces with gardens and houses, glass towards the hub, big side windows."""
    R, da = 340, 10.0; W = 34; q = []; N = 5
    def pol(x, y, h, a): t = math.radians(a); return (( (R - h) * math.sin(t) + 0 * x), y, -(R - h) * math.cos(t))
    sec = [(-W, 30), (-W, 6), (-W + 6, -3), (W - 6, -3), (W, 6), (W, 30)]                # hull trough: (y, height above floor)
    def strip(y0, h0, y1, h1, m, p=0., a0=-da / 2, a1=da / 2, n=N, uvs=1.):
        A_ = np.linspace(a0, a1, n + 1); V = [pol(0, y0, h0, a) for a in A_] + [pol(0, y1, h1, a) for a in A_]; d = np.array([y1 - y0, h1 - h0]); L = np.hypot(*d); ny, nh = -d[1] / L, d[0] / L
        nn = [(-nh * math.sin(math.radians(a)), ny, nh * math.cos(math.radians(a))) for a in A_] * 2; U = [((R) * math.radians(a), s) for s in (0, L) for a in A_]; w = n + 1
        q_ = Part(V, nn, U, m, p, [t for i in range(n) for t in ((i, i + 1, i + w + 1), (i, i + w + 1, i + w))]); return q_
    for (y0, h0), (y1, h1) in zip(sec, sec[1:]): q.append(strip(y1, h1, y0, h0, HULL))
    inner = [(-W + 1.2, 30), (-W + 1.2, 12), (-W + 14, 12), (-W + 14, 6), (-W + 24, 6), (-W + 24, 1), (W - 24, 1), (W - 24, 6), (W - 14, 6), (W - 14, 12), (W - 1.2, 12), (W - 1.2, 30)]
    im = [HULL, GREEN, HULL, GREEN, HULL, SOIL, HULL, GREEN, HULL, GREEN, HULL]
    for ((y0, h0), (y1, h1)), m in zip(zip(inner, inner[1:]), im): q.append(strip(y0, h0, y1, h1, m, 0 if m == GREEN else .5))
    for s in (-1, 1):                                                                       # outside faces of the side walls: tall glazing over plating
        q += [strip(s * (W + .06), 27 if s > 0 else 14, s * (W + .06), 14 if s > 0 else 27, WIN, .8, -da / 2 + .35, da / 2 - .35), strip(s * (W + .06), 11.5 if s > 0 else 8.6, s * (W + .06), 8.6 if s > 0 else 11.5, WIN, .45, -da / 2 + .5, da / 2 - .5)]
        q += [strip(s * (W + .5), 31.2 if s < 0 else 29.4, s * (W + .5), 29.4 if s < 0 else 31.2, HULL), strip(s * (W + .55), 29.9 if s > 0 else 30.7, s * (W + .55), 30.7 if s > 0 else 29.9, WARM, 0), strip(s * (W + .5), 31.2, s * (W - 1.6), 31.2, HULL) if s > 0 else strip(s * (W - 1.6), 31.2, s * (W + .5), 31.2, HULL)]
    def put(p, y, h, a): t = math.radians(a); return p.at(0, y, 0).frame((0, 0, 0), (math.cos(t), 0, math.sin(t)), (0, 1, 0), (-math.sin(t), 0, math.cos(t))).at((R - h) * math.sin(t), 0, -(R - h) * math.cos(t))
    # ribs and arched glass roof frames
    for a in (-da / 2, 0): 
        q += [put(box(1.6 if a else .9, W * 2 + 2.6, 1.5, .25, HULL if a else METAL), 0, -4.4 if a else -4, a)]
        for s in (-1, 1): q += [put(box(1.5 if a else .7, 1.5 if a else 1.1, 36 if a else 33, .2, HULL if a else GRAPH), s * (W + .7), -4, a)]
        arc_ = [(y, 31 + 13 * math.sqrt(max(0, 1 - (y / W) ** 2))) for y in np.linspace(-W, W, 13)]; q.append(merge([beam(pol(0, y0, h0, a), pol(0, y1, h1, a), .8 if a else .4, .9 if a else .5, .1, HULL if a else METAL, up=(1, 0, 0)) for (y0, h0), (y1, h1) in zip(arc_, arc_[1:])]))
    for y in (-24, -9, 9, 24): h = 31 + 13 * math.sqrt(1 - (y / W) ** 2); q.append(strip(y + .25, h, y - .25, h, METAL)); q.append(strip(y - .25, h, y + .25, h, METAL))
    q += [strip(2.4, 1.05, -2.4, 1.05, GLASS, .3) if False else strip(-3.4, 1.12, 3.4, 1.12, GLASS, .4)]                                # canal
    g = np.random.default_rng(5)
    def tree(h):
        r = h * g.uniform(.20, .30); return merge([cyl(.05 * h, h * .5, 5, .01, SOIL)] + [sphere(r * f, 6 if f > .7 else 5, GREEN, g.uniform(.2, 1), sq=.8).at(dx * r, dy * r, h * z) for f, dx, dy, z in ((1, 0, 0, .74), (.8, g.uniform(.5, .9), g.uniform(-.6, .6), .60), (.72, g.uniform(-.9, -.5), g.uniform(-.7, .7), .56), (.6, g.uniform(-.4, .4), g.uniform(-1, 1), .92))])
    for i in range(84):
        k = i % 4; s = 1 if g.random() < .5 else -1; a = g.uniform(-4.8, 4.8); y, h = [(s * g.uniform(21.0, 32), 12), (s * g.uniform(10.8, 19.4), 6), (s * g.uniform(4.6, 9.4), 1), (s * g.uniform(21.0, 32), 12)][k]; q.append(put(tree(g.uniform(2.2, 5.6)), y, h, a))
    for i in range(60): s = 1 if g.random() < .5 else -1; y, h = [(20.9, 12), (10.9, 6)][i % 2]; q.append(put(sphere(g.uniform(.4, .8), 5, GREEN, g.uniform(.2, 1), sq=.8), s * (y - .5 + g.uniform(0, .6)), h + .2, g.uniform(-4.9, 4.9)))     # hedges on the terrace edges
    for i, (y, h, a, w, d, ht) in enumerate(((26, 12, -3.1, 13, 8, 9), (-26, 12, 1.2, 16, 8, 12), (26, 12, 2.4, 10, 7, 14), (-15, 6, -2.6, 9, 6, 7), (15, 6, .4, 11, 6, 6))):
        b = [box(w, d, ht, .4, HULL), box(w + 1, d + 1, .5, .12, GRAPH if i != 1 else GOLD).at(0, 0, ht)] + [windows(w - 1.6, 1.9, .3, .15, GRAPH, .85, 4).rot('z', r).at(0, -d / 2 - .05 if r == 0 else d / 2 + .05, z) for r in (0, 180) for z in np.arange(.8, ht - 2.4, 3.3)]; q.append(put(merge(b), y, h, a))
    q += [put(merge([rod((0, 0, 0), (0, 0, 3.6), .07, 5), sphere(.34, 6, WARM).at(0, 0, 3.8)]), s * 9.4, 1, a) for s in (-1, 1) for a in (-4, -2, 0, 2, 4)]
    q += [put(greeble(34, 34, 16, 2.6, 131, smax=7, pipes=6).rot('y', 180), 0, -3, a) for a in (-2.6,)]
    q += [put(box(9, 14, 4, .6, GRAPH).at(0, 0, -4), 0, -3, 2.6), strip(-W + 8, -3.05, -W + 9, -3.05, BLUE)]
    return dict(P=merge(q), sub=14, ao=18, lod=5.5)

@piece
def ring_glass():
    """Curved glass roof between two ribs of the habitat ring (one 10 degree segment)."""
    R, W = 340, 34; Y = np.linspace(-W, W, 13); H = [31 + 13 * math.sqrt(max(0, 1 - (y / W) ** 2)) for y in Y]; A_ = np.radians(np.linspace(-5, 5, 4)); V, N, U = [], [], []
    for y, h in zip(Y, H):
        ny = y / W * .7
        for t in A_: V.append(((R - h) * math.sin(t), y, -(R - h) * math.cos(t))); N.append((-math.sin(t), ny, math.cos(t))); U.append((R * t, y))
    return dict(P=Part(V, N, U, GLASS, .6, [q for i in range(12) for j in range(3) for q in ((i * 4 + j, i * 4 + j + 1, i * 4 + j + 5), (i * 4 + j, i * 4 + j + 5, i * 4 + j + 4))]), sub=99, ao=1)


# ───────────── docking spindle and dock ─────────────
@piece
def drum_seg():
    """24 m of the rotating docking spindle: 12-sided drum, 46 m inside radius, seen from inside and outside. Axis +Y, from y = 0."""
    R = 46; L = 24; q = []; n = 12; hw = R * math.tan(math.pi / n)
    for i in range(n):
        s = []; k = i % 4
        s += [box(2.4, L, 2.2, .3, HULL).at(hw, L / 2, R - .5), box(hw * 2 - 2.4, 1.6, 2.6, .25, HULL).at(0, 0, R - .4), box(hw * 2 - 2, 1.0, 1.0, .15, GRAPH).at(0, L / 2, R - .2)]
        if k == 0:                                                                          # window bay: you see the planet or the station through it
            s += [beam((x, 1, R + .6), (x, L - 1, R + .6), .3, .5, .05, METAL) for x in (-7, -2.4, 2.4, 7)] + [box(.5, L - 2, .2, .04, BLUE).at(-hw + 1.7, L / 2, R - .75)]
        elif k == 1: s += [box(hw * 2 - 2.6, L - 2, 1.2, .3, HULL).at(0, L / 2, R + .4), windows(L - 5, 2.4, .5, .25, GRAPH, .8, 7).rot('x', -90).rot('z', 90).rot('y', 0).at(-5, L / 2, R + .35), windows(L - 5, 2.4, .5, .25, GRAPH, .6, 7).rot('x', -90).rot('z', 90).at(3.6, L / 2, R + .35), greeble(20, 20, 18, 2.2, 140 + i, smax=5).at(0, L / 2, R + 1.6)]
        elif k == 2: s += [box(hw * 2 - 2.6, L - 2, 1.0, .3, GRAPH).at(0, L / 2, R + .6), greeble(19, 19, 26, 2.0, 150 + i, smax=5).rot('x', 180).at(0, L / 2, R + .6), greeble(20, 20, 14, 2, 170 + i, smax=5).at(0, L / 2, R + 1.6), box(.6, L - 3, .25, .05, WARM).at(8.6, L / 2, R - .1)]
        else: s += [box(hw * 2 - 2.6, L - 2, 1.0, .3, GOLD).at(0, L / 2, R + .6), pipe([(-4, 0, R - .6), (-4, L, R - .6)], .8, 12, HULL), pipe([(-1.8, 0, R - .4), (-1.8, L, R - .4)], .5, 10, METAL), pipe([(4, 0, R - .4), (4, 9, R - .4), (6.5, 12, R - .4), (6.5, L, R - .4)], .6, 10, EMBER), windows(8, 3, .5, .25, GRAPH, .95, 3).rot('x', -90).at(0, L * .7, R + .3)]
        q.append(merge(s).rot('y', 360 / n * i))
    return dict(P=merge(q), sub=8, ao=16, lod=3)

@piece
def drum_cap():
    """Mouth of the spindle: bearing ring with running lights and six docking arms. Axis +Y, opening towards -Y."""
    q = [lathe([(40, 0), (42, -3), (52, -4), (56, -1), (57, 7), (54, 11), (46, 12), (46, 9), (41, 6), (40, 0)], 60, HULL, crease=25, mats=[HULL, GRAPH, HULL, HULL, GRAPH, HULL, HULL, HULL, WARM]).rot('x', -90), lathe([(44.4, -3.35), (44.9, -3.75), (45.6, -3.8), (45.4, -3.3)], 60, BLUE).rot('x', -90), lathe([(57, 2.4), (58.2, 2.7), (58.2, 5), (57, 5.3)], 60, EMBER).rot('x', -90)]
    for i in range(24): q += [box(3, 5.5, 2.6, .35, GRAPH if i % 2 else HULL).at(0, 3, 56).rot('y', 15 * i), box(.9, .5, .5, .08, WHITE if i % 4 == 0 else METAL).at(0, -4.2, 50).rot('y', 15 * i)]
    for i in range(6): q += [merge([truss((0, 4, 56), (0, 4, 92), 6, 6, .26, m=HULL), box(9, 9, 7, .8, HULL).at(0, 4, 90), windows(6, 1.4, .4, .2, GRAPH, .9, 3).at(0, -.6, 92.6), cyl(4.2, 6, 24, .4, GRAPH).at(0, 4, 97), cyl(3.4, 2, 24, .2, EMBER).at(0, 4, 103), lathe([(3.0, 0), (3.3, .1), (3.3, .5), (3.0, .6)], 24, BLUE).at(0, 4, 105), box(3, 3, 24, .3, GOLD).at(5, 4, 60)]).rot('y', 60 * i)]
    return dict(P=merge(q), sub=8, ao=18, lod=3)

@piece
def loop_ring():
    """Docking ring that carries the loop: a 76 m portal ring, axis along X, centred on the loop, with clamps, lights and arrows of light on the inside."""
    R = 74; q = [lathe([(R, -4), (R + 5, -5), (R + 9, -3), (R + 9, 3), (R + 5, 5), (R, 4), (R - 1.2, 2), (R - 1.2, -2), (R, -4)], 72, HULL, crease=20, mats=[HULL, HULL, GRAPH, HULL, HULL, GRAPH, BLUE, GRAPH]).rot('y', 90)]
    for i in range(36): a = i * 10; q += [box(2 if i % 3 else 11, 3 if i % 3 else 6, 3.4, .4, GRAPH if i % 3 else HULL).at(0, 0, R + 8.4).rot('x', a), box(10.6, 1.0, 1.1, .15, METAL).at(0, 0, R + 3).rot('x', a + 5)]
    for i in range(12): a = i * 30 + 15; q += [windows(11, 1.7, .5, .25, GRAPH, .8, 5).rot('z', 90 * s).at(s * 5.1, 0, R + 3.6).rot('x', a) for s in (-1, 1)] + [box(.6, 1.2, .6, .1, WHITE).at(0, 0, R - 1.7).rot('x', a)]
    q += [merge([box(14, 16, 12, 1, HULL).at(0, 0, R + 9), greeble(12, 14, 20, 2.6, 160, smax=4).at(0, 0, R + 21), windows(12, 2, .5, .25, GRAPH, .9, 5).rot('z', 90).at(7.1, 0, R + 14), windows(12, 2, .5, .25, GRAPH, .9, 5).rot('z', -90).at(-7.1, 0, R + 14)]).rot('x', a) for a in (0, 90, 270)]
    return dict(P=merge(q), sub=8, ao=14, lod=3)

@piece
def berth():
    """Berthing hub in the middle of the loop: a short axle along X with grapples, 22 m across."""
    q = [cyl(7, 30, 28, 1, HULL).rot('y', 90).at(-15, 0, 0), lathe([(7.02, 0), (8.6, .4), (8.6, 3), (7.02, 3.4)], 32, EMBER).rot('y', 90).at(-1.7, 0, 0)] + [lathe([(7.05, 0), (7.7, .2), (7.7, .9), (7.05, 1.1)], 28, m).rot('y', 90).at(x, 0, 0) for x, m in ((-11, GRAPH), (10, GRAPH), (-8, BLUE), (7.4, BLUE))] + [cyl(4.6, 3, 24, .3, GRAPH).rot('y', 90 * s).at(s * 15, 0, 0) for s in (-1, 1)]
    for i in range(6): q += [windows(4.2, 1.3, .4, .2, GRAPH, .9, 3).rot('z', 0).at(x, -7.0, -.6).rot('x', i * 60) for x in (-5, 5)] + [greeble(5, 3, 6, 1, 180 + i, smax=1.6).at(x, 0, 7).rot('x', i * 60 + 30) for x in (-5.5, 5.5)]
    return dict(P=merge(q), sub=4, ao=8, lod=1.6)

@piece
def pipe_seg():
    """12 m of the coolant main the road rides on. Radius 11.0 below the surface point; axis along +Y through (0, y, -11.5)."""
    R = 10.9; q = [lathe([(R, 0), (R, 12)], 40, HULL).rot('x', -90), lathe([(R + .02, 0), (R + .28, .1), (R + .28, .9), (R + .02, 1.0)], 40, GRAPH, a0=108, a1=432).rot('x', -90), lathe([(R + .05, 5.6), (R + .22, 5.7), (R + .22, 6.3), (R + .05, 6.4)], 40, EMBER, a0=128, a1=412).rot('x', -90)]
    q += [merge([box(1.6, 12, .9, .15, METAL).at(0, 6, R + .1), pipe([(1.6, 0, R + .5), (1.6, 12, R + .5)], .3, 8, GOLD), pipe([(-1.7, 0, R + .4), (-1.7, 12, R + .4)], .22, 8, GRAPH)]).rot('y', a) for a in (112, 180, 248)] + [windows(5, 1.1, .4, .15, GRAPH, .9, 3).rot('z', 90).at(R + .1, 9, 0).rot('y', 14)]
    return dict(P=merge(q).at(0, 0, -11.5), sub=6, ao=5, lod=1.8)

@piece
def sail_hub():
    """Mast foot of a solar sail with winches; the four booms are drawn separately. Faces -Y."""
    q = [cyl(6, 9, 24, .8, HULL).rot('x', -90).at(0, -4, 0), lathe([(6.05, 0), (7, .3), (7, 1.6), (6.05, 1.9)], 28, GOLD).rot('x', -90).at(0, 1, 0), cyl(3.4, 16, 20, .4, GRAPH).rot('x', -90).at(0, 5, 0), sphere(3.6, 22, GLASS).at(0, -4.6, 0), greeble(8, 8, 18, 2, 190, smax=2.4).rot('x', 90).at(0, -3.9, 0), box(6, 10, 5, .6, HULL).at(0, 16, -2.5), windows(5, 1.4, .4, .2, GRAPH, .9, 3).rot('z', 90).at(3.05, 16, .2)] + [merge([box(3.4, 3.4, 6, .4, HULL).at(0, 0, 5), cyl(1.3, 4.4, 14, .2, EMBER).rot('y', 90).at(-2.2, 0, 9)]).rot('y', 45 + 90 * i) for i in range(4)]
    return dict(P=merge(q), sub=5, ao=8)

@piece
def boom():
    """20 m of sail boom along +Z: slim triangular truss."""
    return dict(P=truss((0, 0, 0), (0, 0, 20), 1.5, 10, .09, m=GOLD, tri=True, up=(0, 1, 0)), sub=20, ao=3, lod=.5)

@piece
def apron():
    """24 x 26 m of flat deck beside the road: x 0..26, y 0..24, top at z = 0. Rail and lights on the far edge."""
    q = [cbox(26, 24, 1.3, .12, HULL).at(13, 12, -1.3), box(25.2, 1.0, 1.8, .15, GRAPH).at(13, 6, -3.0), box(25.2, 1.0, 1.8, .15, GRAPH).at(13, 18, -3.0), box(1.2, 24, 2.2, .2, GRAPH).at(25.4, 12, -2.4), box(1.2, 24, 1.6, .15, METAL).at(4, 12, -2.8)]
    q += [box(1.1, 24, .03, 0, HAZ).at(1.0, 12, 0), box(.22, 24, .03, 0, EMBER).at(2.2, 12, 0), box(.10, 23.4, .05, .01, BLUE).at(25.0, 12, .02), box(23, .16, .03, 0, GOLD).at(13, 1.2, 0)]
    q += [box(.12, .12, 1.15, .02, METAL).at(25.6, y, 0) for y in np.arange(1, 24, 2.2)] + [rod((25.6, 0, z), (25.6, 24, z), .045, 5, GOLD if z > 1 else METAL) for z in (.55, 1.12)]
    for x, y, w, l in ((7, 7, 3.4, 5), (18, 16, 5, 3.6), (9.5, 18.5, 2.6, 2.6), (20.5, 5.5, 3, 4.4)): q += [box(w, l, .16, .05, GRAPH).at(x, y, 0), box(w - .7, l - .7, .1, .04, HULL if w > 3 else EMBER).at(x, y, .16)]
    q += [greeble(4, 5, 7, .8, 201, smin=.4, smax=1.3).at(14, 11, 0), pipe([(5.4, 0, .18), (5.4, 24, .18)], .14, 6, METAL), pipe([(5.9, 0, .18), (5.9, 11, .18), (8.2, 13, .18), (8.2, 24, .18)], .11, 6, EMBER)]
    return dict(P=merge(q), sub=5, ao=6, lod=1.0)

@piece
def chevron():
    """Corner marker 4.4 x 2.2 m, centred, arrows of light pointing to +X, faces -Y. Turn it about its forward axis for the other direction."""
    q = [cbox(4.6, .3, 2.3, .12, GRAPH), cbox(4.9, .16, 2.6, .1, HULL).at(0, .16, 0)]
    for x in (-1.25, 0, 1.25): q += [beam((x - .42, -.19, s * .82), (x + .42, -.19, 0), .10, .34, .02, WARM, up=(0, 1, 0)) for s in (-1, 1)]
    q += [beam((x, .4, 0), (x, 1.1, -2.2), .2, .2, .03, METAL) for x in (-1.4, 1.4)]
    return dict(P=merge(q), sub=4, ao=3, lod=.4)

@piece
def buoy():
    """Free-floating emitter that holds the road of light: a gold spindle with three fins and a blue core. 5 m tall, centred."""
    q = [lathe([(0, -2.6), (.14, -2.5), (.55, -.9), (.62, -.5), (.34, -.35), (.34, .35), (.62, .5), (.5, 1.0), (.12, 2.4), (0, 2.5)], 14, GOLD, crease=30, mats=[METAL, GOLD, GRAPH, GRAPH, BLUE, GRAPH, GRAPH, HULL, METAL])]
    q += [merge([plate([(.5, -.9), (1.7, -1.5), (1.7, -.9), (.62, .1)], .08, .02, HULL).rot('x', 90), box(.3, .16, .16, .03, WARM).at(1.72, 0, -1.2)]).rot('z', a) for a in (90, 210, 330)]
    return dict(P=merge(q), sub=4, ao=2, lod=.3)

@piece
def tether():
    """100 m of energy line along +Y."""
    return dict(P=merge([rod((0, 0, 0), (0, 100, 0), .16, 6, BLUE)]), sub=200, ao=1, lod=0)

@piece
def cable():
    """100 m of braided tether along +Y with a clamp every 25 m."""
    return dict(P=merge([rod((-.35, 0, 0), (-.35, 100, 0), .16, 6, METAL), rod((.35, 0, 0), (.35, 100, 0), .16, 6, GOLD)] + [cbox(1.5, .8, .7, .08, GRAPH).at(0, y, 0) for y in (0, 25, 50, 75)]), sub=200, ao=1, lod=.2)


def build(n):
    K.rng = np.random.default_rng(sum(map(ord, n))); d = A[n](); finish(n, **d); return n

if __name__ == '__main__':
    if '--one' in sys.argv: build(sys.argv[-1]); sys.exit()
    want = [a for a in sys.argv[1:] if not a.startswith('-')] or list(A)                       # bpy does not survive multiprocessing: plain processes instead
    run = lambda n: subprocess.run([sys.executable, os.path.abspath(__file__), '--one', n], capture_output=True, text=True)
    with ThreadPoolExecutor(8) as ex:
        for n, r in zip(want, ex.map(run, want)): print(r.stdout.strip() if r.returncode == 0 else f'{n} FAILED\n' + '\n'.join(r.stderr.strip().splitlines()[-6:]), flush=True)
    pack([n for n in A if os.path.exists(os.path.join(TMP, n + '.json'))], os.path.join(ROOT, 'public/assets/perihelion/kit.glb'))
