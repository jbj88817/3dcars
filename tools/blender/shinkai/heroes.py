"""One-off landmarks, mid-distance towers and the far megastructures. Metres, origin at the foot, front +Z."""
import math, random
import numpy as np
from core import G, v3, unit
from props import lantern, ring, rail
import facades as fa

pi = math.pi


# ───────────────────────── the gate ─────────────────────────
def gate(q):
    """Colossal gate over the start straight: clear opening 46 x 34 m, about 74 m wide and 60 m tall."""
    g = G(); n = 12 if q == 0 else 8; b = .25 if q == 0 else 0
    for s in (-1, 1):
        x0, x1, H = s * 30.0, s * 27.4, 50.0
        # stone plinth in steps
        for k, (w, y0, y1) in enumerate(((8.5, -30, 1.2), (7.2, 1.2, 3.0), (6.0, 3.0, 5.4))): g.box(x0 - w / 1.25, y0, -w / 1.25, x0 + w / 1.25, y1, w / 1.25, 'stone', 'y', b=b, top='slab')
        ax = lambda y: x0 + (x1 - x0) * (y - 5) / (H - 5)
        # main shaft, leaning in, entasis, split by a recessed light seam
        for j in range(8 if q == 0 else 4):
            m = 8 if q == 0 else 4; ya, yb = 5.4 + (H - 5.4) * j / m, 5.4 + (H - 5.4) * (j + 1) / m; ra, rb = 3.3 - .9 * (j / m) ** 1.3, 3.3 - .9 * ((j + 1) / m) ** 1.3
            pa, pb = [(ax(ya) + ra * math.sin(2 * pi * i / n + pi / n), ya, ra * math.cos(2 * pi * i / n + pi / n)) for i in range(n)], [(ax(yb) + rb * math.sin(2 * pi * i / n + pi / n), yb, rb * math.cos(2 * pi * i / n + pi / n)) for i in range(n)]
            for i in range(n): k = (i + 1) % n; g.face([pa[i], pa[k], pb[k], pb[i]], 'lacquer', [(i, ya), (i + 1, ya), (i + 1, yb), (i, yb)])
        for y, h, e in ((6, 1.6, .55), (13.5, .5, .25), (21, .5, .25), (28.5, 1.4, .5), (39, .5, .25)):
            r = 3.3 - .9 * ((y - 5) / 45) ** 1.3 + e; g.push((ax(y), y, 0)); g.lathe([(r - e, 0), (r, .12), (r, h - .12), (r - e, h)], n, 'gold', a0=pi / n, a1=2 * pi + pi / n, smooth=False); g.pop()
        for z in (-3.6, 3.6):  # light seams up the inner face
            g.box(ax(8) - s * 2.0 - .16, 8, z - .1, ax(8) - s * 2.0 + .16, 8.1, z + .1, 'gold')
        g.tube([(ax(8) - s * 3.15, 8, 0), (ax(47) - s * 2.42, 47, 0)], .16, 'glow', 6, p1=0, p2=200)
        # buttress legs front and back
        for z in (-9.5, 9.5):
            g.box(x0 + s * 1 - 1.9, -30, z - 1.9, x0 + s * 1 + 1.9, 2.2, z + 1.9, 'stone', 'y', b=b, top='slab'); g.tube([(x0 + s, 2.2, z), (x0 + s * .6, 29, z * .92)], 1.15, 'lacquer', n, r2=.95); g.push((x0 + s * .6, 29, z * .92)); g.lathe([(0, 0), (1.5, 0), (1.7, .5), (1.2, 1.2), (0, 2.6)], n, 'gold', smooth=False); g.pop()
            for y in (10, 22): g.box(x0 + s * .75 - .55, y, min(0, z * .97), x0 + s * .75 + .55, y + 1.6, max(0, z * .97), 'lacquer', 'zZ', b=0); g.box(x0 + s * .75 - .8, y + .4, z * .97 + math.copysign(1.1, z) - .1, x0 + s * .75 + .8, y + 1.2, z * .97 + math.copysign(1.5, z), 'gold')
    # tie beam with fretwork and the two sweeping lintels
    g.box(-33.5, 34, -1.35, 33.5, 37, 1.35, 'lacquer', b=b); g.box(-34.2, 34.5, -.9, 34.2, 36.5, .9, 'gold', b=b)
    m = 28 if q == 0 else 12
    for i in range(m): x = -25 + 50 * (i + .5) / m; g.box(x - .22, 37, -.35, x + .22, 42.2, .35, 'lacquer', 'yY')
    g.box(-25.5, 39.4, -.45, 25.5, 39.9, .45, 'gold', 'xX')
    def beam(y0, h, d, W, lift, mat, nn=24 if q == 0 else 10, ov=0):
        c = lambda u: y0 + lift * abs(u) ** 2.6
        for i in range(nn):
            u0, u1 = -1 + 2 * i / nn, -1 + 2 * (i + 1) / nn; a, e = (u0 * W, c(u0)), (u1 * W, c(u1))
            g.face([(a[0], a[1], d), (e[0], e[1], d), (e[0], e[1] + h, d + ov), (a[0], a[1] + h, d + ov)], mat); g.face([(e[0], e[1], -d), (a[0], a[1], -d), (a[0], a[1] + h, -d - ov), (e[0], e[1] + h, -d - ov)], mat)
            g.face([(a[0], a[1], -d), (e[0], e[1], -d), (e[0], e[1], d), (a[0], a[1], d)], mat); g.face([(a[0], a[1] + h, d + ov), (e[0], e[1] + h, d + ov), (e[0], e[1] + h, -d - ov), (a[0], a[1] + h, -d - ov)], 'tile' if ov else mat)
        for s in (-1, 1): p = [(s * W, c(1), d), (s * W, c(1), -d), (s * W, c(1) + h, -d - ov), (s * W, c(1) + h, d + ov)]; g.face(p if s > 0 else p[::-1], 'gold')
        return c
    beam(42.2, 2.4, 2.2, 37.5, 2.6, 'lacquer'); beam(44.6, .45, 2.9, 39, 2.8, 'gold'); beam(45.05, 2.6, 2.5, 40, 3.2, 'lacquer'); c = beam(47.65, .9, 3.4, 42, 4.0, 'black', ov=.9)
    beam(48.55, 1.5, 2.2, 41.4, 4.2, 'tile', ov=-.9)
    if q == 0:  # rafters, eave bulbs
        for i in range(56): u = -1 + 2 * (i + .5) / 56; [g.box(u * 41 - .16, c(u) - .32, z - .8, u * 41 + .16, c(u) + .02, z + .8, 'gold', 'Y') for z in (-3.1, 3.1)]; [g.box(u * 41 - .14, c(u) - .62, z - .14, u * 41 + .14, c(u) - .34, z + .14, 'bulb') for z in (-3.7, 3.7)]
    # great medallion in the middle: ring, disc, hangers
    g.push((0, 40.6, 2.9), rx=pi / 2); g.lathe([(3.6, -.5), (4.6, -.4), (4.75, 0), (4.6, .4), (3.6, .5)], 40 if q == 0 else 16, 'gold'); g.lathe([(0, .1), (3.7, .1)], 40 if q == 0 else 16, 'glow', smooth=False, p1=3, p2=140); g.pop()
    g.push((0, 40.6, -2.9), rx=-pi / 2); g.lathe([(3.6, -.5), (4.6, -.4), (4.75, 0), (4.6, .4), (3.6, .5)], 40 if q == 0 else 16, 'gold'); g.lathe([(0, .1), (3.7, .1)], 40 if q == 0 else 16, 'glow', smooth=False, p1=3, p2=140); g.pop()
    # rope and paper streamers, lantern row
    r = random.Random(3); k = 24 if q == 0 else 10; f = lambda t: 34 - 4.2 * 4 * t * (1 - t) + .4
    g.tube([(-25 + 50 * i / k, f(i / k), 1.6) for i in range(k + 1)], .55, 'gold', 7 if q == 0 else 4)
    for i in range(9): t = (i + .5) / 9; x, y = -25 + 50 * t, f(t) - .4; [g.face([(x - .5 + w, y - 1.2 * (j + 1), 1.6 + .25 * (j % 2)), (x + .5 + w, y - 1.2 * (j + 1), 1.6 + .25 * (j % 2)), (x + .5 + w - .35, y - 1.2 * j, 1.6 + .25 * ((j + 1) % 2)), (x - .5 + w - .35, y - 1.2 * j, 1.6 + .25 * ((j + 1) % 2))], 'cloth', p1=253, p2=20 * j) for j, w in ((0, .35), (1, 0), (2, .35))]
    for x in (-20, -15, 15, 20): lantern(g, x, 28.6, -1.2, 2.6, q, 3); g.tube([(x, 34, -1.2), (x, 30.2, -1.2)], .06, 'black', 4)
    # service life: catwalk, ladder, beacons
    g.box(-24, 37, 1.35, 24, 37.12, 2.6, 'metal', 'xX', top='slab'); rail(g, -24, 24, 37.12, 2.55, 1.1, max(q, 1), 0, r)
    for s in (-1, 1): g.box(s * 41.4 - .25, 54.4, -.25, s * 41.4 + .25, 55.2, .25, 'beacon')
    return g


def colossal_lantern(q):
    """9 m lantern, hangs from its top at y = 0."""
    g = G(); n = 32 if q == 0 else 14; R = 4.4; H = 10.5
    pr = []; m = 14 if q == 0 else 6
    for i in range(m + 1): t = i / m; bulge = math.sin(pi * (.12 + .76 * t)) ** .55; pr += [(R * bulge * (1.0 if i % 2 == 0 else 1.03), -1.4 - H * (1 - t))]
    g.lathe(pr, n, 'lantern', p1=250, uv=1)
    for y0, y1, r in ((-H - 2.6, -H - 1.3, 2.9), (-1.5, -.2, 2.9)): g.lathe([(r - .3, y0), (r, y0 + .2), (r, y1 - .2), (r - .3, y1)], n, 'lacquer', smooth=False); g.lathe([(r + .02, (y0 + y1) / 2 - .16), (r + .08, (y0 + y1) / 2), (r + .02, (y0 + y1) / 2 + .16)], n, 'gold', smooth=False)
    g.face(ring(2.6, n, -.2), 'black'); g.face(ring(2.6, n, -H - 2.6)[::-1], 'glow', p1=0, p2=200)
    for a in range(12): c, s = math.sin(a * pi / 6), math.cos(a * pi / 6); g.tube([(2.7 * c, -H - 2.6, 2.7 * s), (2.7 * c, -H - 6.2, 2.7 * s)], .13, 'cloth', 4, p1=5)
    g.tube([(0, -.2, 0), (0, 14, 0)], .14, 'black', 6); return g


# ───────────────────────── the shrine ─────────────────────────
def eave_roof(g, y, w, d, h, lift, q, over=1.0, top=(.0, .0), bulbs=True):
    """Hipped roof with a concave slope and upturned corners. w, d: half sizes at the eave, top: half sizes at the ridge."""
    nu, nv = (18, 7) if q == 0 else (8, 3)
    for k in range(4):
        W, D, tw, td = (w, d, top[0], top[1]) if k % 2 == 0 else (d, w, top[1], top[0])
        def f(u, v):
            a = 2 * u - 1; hw = W + (tw - W) * v; z = D + (td - D) * v; e = (1 - v) ** 2
            return (a * hw + math.copysign(abs(a) ** 6, a) * .35 * e, y + h * v ** 1.55 + lift * abs(a) ** 3.2 * e, z + abs(a) ** 6 * .35 * e)
        def lo(u, v): p = f(u, v * .3); return (p[0] * .985, p[1] - .32 - .05 * h * v, p[2] - .05)
        g.push(ry=k * pi / 2); g.grid(f, nu, nv, 'tile', lambda u, v: ((2 * u - 1) * W, v * math.hypot(D, h))); g.grid(lambda u, v: lo(1 - u, v), nu, 1, 'lacquer')
        g.grid(lambda u, v: v3(*lo(u, 0)) * (1 - v) + v3(*f(u, 0)) * v, nu, 1, 'gold')
        if q == 0:
            for i in range(int(W * 2 / .8)): u = (i + .5) / int(W * 2 / .8); p, e = lo(u, 0), lo(u, 1); g.box(p[0] - .07, p[1] - .16, e[2] - 1, p[0] + .07, p[1] + .04, p[2] - .1, 'gold', 'Yz')
            for s in (0, 1): g.tube([v3(*f(s, t / 8)) + v3(0, .12, 0) for t in range(9)], .16, 'tile', 5)
            if bulbs: [g.box(*(v3(*lo(u, 0)) + v3(-.09, -.34, -.12)), *(v3(*lo(u, 0)) + v3(.09, -.16, .06)), 'bulb') for u in np.linspace(.03, .97, int(W * 1.6))]
        g.pop()


def shrine(q):
    """Three-tier pavilion on a stone terrace in front of a bronze moon ring. Footprint 44 x 34 m, 46 m tall."""
    g = G(); b = .12 if q == 0 else 0; r = random.Random(4)
    for k, (w, d, y0, y1) in enumerate(((22, 17, -40, .6), (17.5, 13, .6, 2.6), (13.5, 10, 2.6, 4.6))): g.box(-w, y0, -d, w, y1, d - 2 * k, 'stone', 'yz', b=b, top='slab')
    n = 14 if q == 0 else 5
    for i in range(n): y = .6 + 4.0 * i / n; z = 13 - 7.0 * i / n; g.box(-4.2, .3, 4, 4.2, y + 4.0 / n, z, 'stone', 'yzxX', top='slab')
    for s in (-1, 1): p = s * 4.6; g.box(p - .4, .6, 4, p + .4, 5.2, 13.6, 'stone', 'yz', b=b); g.push((p, 5.2, 12.8)); lantern_stone(g, q); g.pop()
    y = 4.6
    for k, (w, d, h, ow, od, rh) in enumerate(((8.5, 6.4, 5.6, 13.2, 11, 4.0), (6.4, 4.8, 4.4, 10.2, 8.6, 3.4), (4.4, 3.4, 3.8, 7.8, 6.8, 5.4))):
        c = 6 if k == 0 else 4
        g.box(-w + .5, y, -d + .5, w - .5, y + h, d - .5, 'glow', 'yYz', p1=4, p2=110)     # paper walls, lit from inside
        for i in range(c + 1):
            x = -w + 2 * w * i / c
            for z in (-d, d): g.push((x, y, z)); g.lathe([(.42, 0), (.42, .3), (.3, .4), (.28, h)], 10 if q == 0 else 5, 'lacquer'); g.pop()
            if q == 0 and i < c: x1 = -w + 2 * w * (i + 1) / c; [g.box(x + (x1 - x) * t - .035, y + .5, d - .52, x + (x1 - x) * t + .035, y + h, d - .44, 'black', 'zyY') for t in (.17, .33, .5, .67, .83)]; [g.box(x, y + e, d - .52, x1, y + e + .07, d - .43, 'black', 'zxX') for e in (1.4, 2.4, 3.4)]
        for i in range(1, 4): z = -d + 2 * d * i / 4; [(g.push((x, y, z)), g.lathe([(.36, 0), (.28, .4), (.28, h)], 8 if q == 0 else 4, 'lacquer'), g.pop()) for x in (-w, w)]
        g.box(-w - .5, y - .05, -d - .5, w + .5, y + .25, d + .5, 'lacquer', b=b, top='slab'); g.box(-w - .3, y + h - .7, -d - .3, w + .3, y + h, d + .3, 'lacquer', 'yY', b=b); g.box(-w - .34, y + h - .5, -d - .34, w + .34, y + h - .3, d + .34, 'gold', 'yY')
        if k: rail(g, -w - 1, w + 1, y + .2, d + 1.1, .9, max(q, 0 if q == 0 else 1), 0, r); g.box(-w - 1.2, y, -d - 1.2, w + 1.2, y + .2, d + 1.2, 'lacquer', top='slab')
        if q == 0:  # bracket sets under the eaves
            for i in range(c * 2 + 1): x = -w + 2 * w * i / (c * 2); [g.box(x - .5 + .12 * j, y + h + .28 * j, d + .2, x + .5 - .12 * j, y + h + .28 * j + .2, d + .8 + .45 * j, 'lacquer', 'z') for j in range(3)]
        y += h; eave_roof(g, y + .5, ow, od, rh, 1.5, q, top=((w * .62, d * .55) if k < 2 else (.3, .3))); y += rh * .62 + (.0 if k < 2 else 0)
    g.push((0, y + 2.2, 0)); g.lathe([(.7, 0), (.3, .8), (.5, 1.2), (.18, 1.8), (.45, 2.6), (.14, 3.3), (.34, 4.0), (.1, 4.8), (.22, 5.2), (0, 6.4)], 10 if q == 0 else 6, 'gold'); g.pop()
    # moon ring
    N = 56 if q == 0 else 24; R = 21; pr = [(R - 1.5, -.9), (R + 1.1, -.9), (R + 1.4, 0), (R + 1.1, .9), (R - 1.5, .9), (R - 1.8, 0), (R - 1.5, -.9)]; g.push((0, 22.5, -14.5), rx=pi / 2); g.lathe(pr, N, 'gold', smooth=False); g.lathe([(R - 1.9, .3), (R - 1.75, .55), (R - 1.9, .8)], N, 'glow', p1=5, p2=255, smooth=False); g.pop()
    for a in range(0, 360, 15): c, s = math.cos(math.radians(a)), math.sin(math.radians(a)); g.push((c * (R - .2), 22.5 + s * (R - .2), -13.5)); g.lathe([(0, 0), (.42, 0)], 8, 'gold', smooth=False); g.pop()
    for s in (-1, 1): g.box(s * 15 - 1.6, -5, -16.5, s * 15 + 1.6, 9.5, -12.8, 'stone', b=b)
    for s in (-1, 1):
        for k in range(3): g.push((s * (9 + k * 3.6), .6 if k else 2.6, 11.5 + k * .8 if k else 8)); lantern_stone(g, q); g.pop()
        lantern(g, s * 11.4, 7.2, 9.5, 1.5, q, 9)
    return g


def arch(q):
    """Approach gate of the shrine: lacquered posts either side of the road (x = +-12.1), clear height 9 m, swept double lintel."""
    g = G(); n = 12 if q == 0 else 6; X = 12.1; m = 16 if q == 0 else 6
    for s in (-1, 1):
        g.push((s * X, 0, 0)); g.lathe([(.95, -1.5), (.95, .5), (.8, .62), (.8, 1.5), (.66, 1.62)], n, 'black', smooth=False); g.lathe([(.6, 1.6), (.52, 11.2)], n, 'lacquer'); g.lathe([(.56, 8.55), (.7, 8.6), (.7, 8.9), (.56, 8.95)], n, 'gold', smooth=False); g.pop()
        if q < 2:
            g.box(s * X - .18, 2.1, -.95, s * X + .18, 2.5, .95, 'lacquer'); g.push((s * X, 0, 0)); [(g.lathe([(.2, 0), (.2, 3)], 6, 'lacquer')) for _ in (0,)]; g.pop()
            lantern(g, s * (X - 1.55), 7.6, 0, 1.15, q, 40 + s); g.tube([(s * (X - 1.55), 9.1, 0), (s * (X - 1.55), 8.3, 0)], .03, 'black', 3)
    g.box(-X - 1.1, 9.05, -.3, X + 1.1, 9.85, .3, 'lacquer', b=.05 if q == 0 else 0); g.box(-X + .7, 8.98, -.16, X - .7, 9.05, .16, 'glow', 'Y', p1=0, p2=150)
    g.box(-.9, 9.85, -.22, .9, 11.4, .22, 'black'); g.box(-.7, 9.98, .22, .7, 11.28, .26, 'glow', 'z', p1=0, p2=200); g.box(-.7, 9.98, -.26, .7, 11.28, -.22, 'glow', 'Z', p1=0, p2=200)
    c = lambda u: 11.2 + 1.15 * abs(u) ** 2.4
    for W, y, h, d, mat, top in ((X + 2.1, 0, .85, .42, 'lacquer', 'lacquer'), (X + 2.7, .85, .42, .62, 'black', 'tile')):
        for i in range(m):
            u0, u1 = -1 + 2 * i / m, -1 + 2 * (i + 1) / m; a, e = (u0 * W, c(u0) + y), (u1 * W, c(u1) + y)
            g.face([(a[0], a[1], d), (e[0], e[1], d), (e[0], e[1] + h, d), (a[0], a[1] + h, d)], mat); g.face([(e[0], e[1], -d), (a[0], a[1], -d), (a[0], a[1] + h, -d), (e[0], e[1] + h, -d)], mat)
            g.face([(a[0], a[1], -d), (e[0], e[1], -d), (e[0], e[1], d), (a[0], a[1], d)], mat); g.face([(a[0], a[1] + h, d), (e[0], e[1] + h, d), (e[0], e[1] + h, -d), (a[0], a[1] + h, -d)], top)
        for s in (-1, 1): p = [(s * W, c(1) + y, d), (s * W, c(1) + y, -d), (s * W, c(1) + y + h, -d), (s * W, c(1) + y + h, d)]; g.face(p if s > 0 else p[::-1], 'gold')
    return g


def toro(q):
    """Tall stone lantern beside the shrine road, 4.4 m."""
    g = G(); g.push((0, 0, 0), s=1.3); lantern_stone(g, q); g.pop(); return g


def lantern_stone(g, q):
    n = 6; g.lathe([(.55, 0), (.5, .3), (.22, .45), (.2, 1.5), (.55, 1.75), (.55, 1.9)], n, 'stone', smooth=False); g.lathe([(.36, 1.9), (.36, 2.5)], n, 'glow', smooth=False, p1=0, p2=230); g.lathe([(.8, 2.5), (.75, 2.62), (.25, 3.0), (.14, 3.05), (0, 3.4)], n, 'stone', smooth=False); g.lathe([(.36, 2.5), (.8, 2.5)], n, 'stone', smooth=False)


def gantry(q):
    """Start gantry, clear width 31 m, underside 8.6 m."""
    g = G(); b = .08 if q == 0 else 0
    for s in (-1, 1):
        g.box(s * 16.6 - .7, -1.5, -1.1, s * 16.6 + .7, 8.6, 1.1, 'black', b=b); g.box(s * 16.6 - .74, .5, -.4, s * 16.6 + .74, 8.2, .4, 'glow', 'yYzZ', p1=0, p2=150); g.box(s * 16.6 - 1.1, -1.5, -1.5, s * 16.6 + 1.1, .4, 1.5, 'stone', b=b)
        g.face([(s * 16.6 - .55, 1.2, 1.12), (s * 16.6 + .55, 1.2, 1.12), (s * 16.6 + .55, 7.6, 1.12), (s * 16.6 - .55, 7.6, 1.12)], 'screen', [(0, 0), (.2, 0), (.2, 1), (0, 1)], p1=9, p2=4)
    g.box(-18.4, 8.6, -1.5, 18.4, 13.2, 1.5, 'black', b=.2 if q == 0 else 0)
    for z, s in ((1.52, 1), (-1.52, -1)): p = [(-13, 9.2, z), (13, 9.2, z), (13, 12.6, z), (-13, 12.6, z)]; g.face(p if s > 0 else p[::-1], 'sign', [(0, 0), (1, 0), (1, 1), (0, 1)] if s > 0 else [(0, 1), (1, 1), (1, 0), (0, 0)], p2=1)
    g.box(-18.5, 8.52, -1.0, 18.5, 8.62, -.8, 'glow', p1=0, p2=200); g.box(-18.5, 8.52, .8, 18.5, 8.62, 1.0, 'glow', p1=0, p2=200)
    for i in range(5): x = -4 + 2 * i; g.box(x - .6, 7.5, -.5, x + .6, 8.6, .5, 'black', b=b); [(g.push((x, 8.05, z), rx=(pi / 2 if z > 0 else -pi / 2)), g.lathe([(0, 0), (.38, 0)], 14 if q == 0 else 8, 'screen', smooth=False, p1=i, p2=6), g.pop()) for z in (.52, -.52)]
    if q == 0:
        for i in range(18): x = -17 + 2 * i; g.tube([(x, 13.2, 1), (x + 2, 14.6, 0), (x + 2, 13.2, -1)], .05, 'metal', 4)
        g.tube([(-18, 14.6, 0), (18, 14.6, 0)], .09, 'metal', 6)
    for x in (-15, -9, 9, 15): g.box(x - .5, 13.2, .6, x + .5, 13.9, 1.4, 'metal'); g.box(x - .4, 13.3, 1.4, x + .4, 13.8, 1.46, 'lamp', 'z')
    return g


# ───────────────────────── underpass ─────────────────────────
def tunnel(q):
    """6 m of flooded underpass, runs along z, road surface at y = 0, 13.6 m from the middle to the wall."""
    g = G(); L = 3.02; b = .1 if q == 0 else 0; W, H = 13.6, 9.2
    pr = [(W + .3, -1.6), (W, .6), (W, 4.6), (W - 1.6, 7.6), (W - 4.6, H), (0, H + .5)]
    for s in (-1, 1):
        for (x0, y0), (x1, y1) in zip(pr, pr[1:]): p = [(s * x0, y0, L), (s * x0, y0, -L), (s * x1, y1, -L), (s * x1, y1, L)]; m = 'tile' if y0 < 4 else 'concrete'; g.face(p if s < 0 else p[::-1], m, [(L, y0), (-L, y0), (-L, y0 + math.hypot(x1 - x0, y1 - y0)), (L, y0 + math.hypot(x1 - x0, y1 - y0))])
        for (x0, y0), (x1, y1) in zip(pr, pr[1:]):  # rib
            t = .7; n = unit(v3(-(y1 - y0), x1 - x0, 0) * (1)); k = v3(-abs(n[0]) if n[0] > 0 else n[0], n[1], 0); off = v3(-.65, 0, 0) if x0 == x1 else unit(v3(-(y1 - y0), (x1 - x0), 0)) * .65
            a, e = v3(s * x0, y0, 0), v3(s * x1, y1, 0); o = v3(s * off[0], off[1], 0); q0 = [a + o + v3(0, 0, t), a + o - v3(0, 0, t), e + o - v3(0, 0, t), e + o + v3(0, 0, t)]; g.face(q0 if s < 0 else q0[::-1], 'concrete')
            for z in (t, -t): f = [a + v3(0, 0, z), a + o + v3(0, 0, z), e + o + v3(0, 0, z), e + v3(0, 0, z)]; g.face(f if (z > 0) == (s < 0) else f[::-1], 'concrete')
        g.box(s * (W - .02) - .5, 4.7, -L, s * (W - .02) + .5, 4.95, L, 'metal', 'zZ', top='black'); [g.tube([(s * (W - .3 + .0), 5.1 + k * .24, -L), (s * (W - .3), 5.1 + k * .24, L)], .08, ('black', 'paint', 'metal')[k], 5 if q == 0 else 3) for k in range(3)]
        g.tube([(s * (W - 2.6), 7.3, -L), (s * (W - 2.6), 7.3, L)], .38, 'metal', 9 if q == 0 else 5)
        g.box(s * (W - .62) - .12, 3.0, -1.9, s * (W - .62) + .12, 3.32, 1.9, 'metal'); g.box(s * (W - .78) - .06, 3.05, -1.8, s * (W - .78) + .06, 3.27, 1.8, 'glow', p1=2, p2=255)
        g.box(s * (W - .1) - .06, 1.2, -L, s * (W - .1) + .06, 1.55, L, 'paint', 'zZ', p1=5)
    g.box(-.5, H - .3, -2.4, .5, H + .1, 2.4, 'metal', 'Y', b=b); g.box(-.34, H - .34, -2.2, .34, H - .3, 2.2, 'lamp', 'Y')
    if q == 0:
        for x in (-6.5, 6.5): g.push((x, H - 1.0, 0), rx=pi / 2); g.lathe([(.55, -1.4), (.62, -1.3), (.62, 1.3), (.55, 1.4)], 14, 'metal'); g.lathe([(0, 1.1), (.55, 1.1)], 14, 'fan', smooth=False); g.pop()
    return g


def portal(q):
    """Mouth of the underpass, faces +Z, road at y = 0."""
    g = G(); b = .2 if q == 0 else 0; W = 13.6
    for s in (-1, 1): g.box(s * W, -4, -2.5, s * (W + 9), 16, 0, 'concrete', b=b); g.box(s * (W + .2), -2, 0, s * (W + 2.2), 12, 1.8, 'stone', b=b); g.box(s * (W + .9), 1.2, 1.8, s * (W + 1.5), 10.8, 1.95, 'glow', p1=0, p2=170)
    g.box(-W - 9, 9.6, -2.5, W + 9, 16, 0, 'concrete', b=b); g.box(-W - 2.4, 9.4, 0, W + 2.4, 12, 2.0, 'stone', b=b); g.box(-W - 9.6, 16, -3, W + 9.6, 17, .8, 'trim', b=b, top='slab')
    p = [(-9, 12.6, .05), (9, 12.6, .05), (9, 15.3, .05), (-9, 15.3, .05)]; g.face(p, 'sign', [(0, 0), (1, 0), (1, 1), (0, 1)])
    for i in range(9): x = -12 + 3 * i; g.box(x - .3, 9.25, .6, x + .3, 9.4, 1.4, 'lamp', 'Y')
    rail(g, -W - 9, W + 9, 17, .6, 1.1, max(q, 1), 0, random.Random(1)); return g


def bracket(q):
    """Carries the wall-ride: from the tower face (z = 0) out to the road beam at z = 3."""
    g = G(); b = .08 if q == 0 else 0
    for y in (-7.5, 7.5): g.box(-.5, y - .7, 0, .5, y + .7, 2.6, 'metal', 'z', b=b); g.tube([(0, y - 4.2, 0), (0, y - .3, 2.3)], .3, 'metal', 7 if q == 0 else 4); g.box(-.9, y - 5.2, 0, .9, y + 1.2, .25, 'metal', 'z', b=b); g.box(-.3, y - .5, 2.55, .3, y + .5, 2.7, 'glow', p1=0, p2=120)
    return g


# ───────────────────────── mid-distance towers: grid material does the windows ─────────────────────────
def prism(g, poly, y0, y1, mat, st=0, br=128, cap='slab', under=False):
    """Vertical extrusion of a counter-clockwise (seen from above, x right z down is clockwise in screen) footprint."""
    n = len(poly); L = 0
    for i in range(n):
        a, b = poly[i], poly[(i + 1) % n]; l = math.hypot(b[0] - a[0], b[1] - a[1]); g.face([(a[0], y0, a[1]), (b[0], y0, b[1]), (b[0], y1, b[1]), (a[0], y1, a[1])], mat, [(L, y0), (L + l, y0), (L + l, y1), (L, y1)], st, br); L += l + 7.3
    if cap: g.face([(p[0], y1, p[1]) for p in poly], cap)
    if under: g.face([(p[0], y0, p[1]) for p in poly][::-1], 'trim')


rect = lambda x0, z0, x1, z1: [(x0, z1), (x1, z1), (x1, z0), (x0, z0)]
def ngon(r, n, a0=0, cx=0, cz=0): return [(cx + r * math.sin(a0 + 2 * pi * i / n), cz + r * math.cos(a0 + 2 * pi * i / n)) for i in range(n)]


def roof_junk(g, x0, z0, x1, z1, y, q, seed):
    r = random.Random(seed)
    for _ in range(5 if q < 2 else 2): w, d, h = r.uniform(2, 6), r.uniform(2, 6), r.uniform(1.5, 5); x, z = r.uniform(x0, max(x0 + .1, x1 - w)), r.uniform(z0, max(z0 + .1, z1 - d)); g.box(x, y, z, x + w, y + h, z + d, r.choice(['trim', 'metal', 'wall']), 'y')
    x, z = (x0 + x1) / 2, (z0 + z1) / 2; h = r.uniform(8, 20); g.tube([(x, y, z), (x, y + h, z)], .22, 'metal', 4, r2=.08); g.box(x - .35, y + h, z - .35, x + .35, y + h + .7, z + .35, 'beacon')


def tower(k, q):
    r = random.Random(500 + k); g = G(); fl = 3.3; st = 1 if q == 0 else 3
    if k == 0:  # balcony hive
        W, D, H = 15, 9, 99; prism(g, rect(-W, -D, W, D), -60, H, 'grid', 0, 150)
        for f in range(-6, 30, st):
            y = f * fl
            for z, s in ((D, 1), (-D, -1)): g.box(-W, y - .25, z, W, y + (.9 if q else .75), z + s * 1.5, 'trim', 'z' if s > 0 else 'Z', top='slab')
        for x in (-W, -5, 5, W - .6): [g.box(x, -60, z, x + .6, H + 2, z + s * 1.9, 'wall', 'yz' if s > 0 else 'yZ') for z, s in ((D, 1), (-D, -1))]
        g.box(-2.5, -60, -D - 3.5, 2.5, H + 7, -D, 'grid', 'Zy', p1=3, p2=200); roof_junk(g, -W, -D, W, D, H, q, k)
    elif k == 1:  # stacked and shifted trays
        y = -60; i = 0
        while y < 118: h = r.choice([13.2, 16.5, 19.8, 9.9]); ox, oz = r.uniform(-3.5, 3.5), r.uniform(-3.5, 3.5); w, d = r.uniform(9, 13), r.uniform(9, 13); prism(g, rect(ox - w, oz - d, ox + w, oz + d), y, y + h - 1.2, 'grid', r.choice([0, 1, 1, 2]), r.randrange(90, 220), under=True); prism(g, rect(-7, -7, 7, 7), y + h - 1.2, y + h, 'metal', cap=None); y += h; i += 1
        roof_junk(g, -7, -7, 7, 7, y - 1.2, q, k)
    elif k == 2:  # octagon with ring decks
        H = 132; prism(g, ngon(12, 8, pi / 8), -60, H, 'grid', 1, 140)
        for f in range(-5, 11): y = f * 13.2; prism(g, ngon(14.6, 8, pi / 8), y - .9, y + .6, 'trim', under=True); q == 0 and prism(g, ngon(14.7, 8, pi / 8), y - .25, y + .05, 'glow', 0, 60, cap=None)
        prism(g, ngon(8, 8, pi / 8), H, H + 12, 'grid', 3, 200); g.lathe([(9, H + 12), (10.5, H + 13), (3, H + 17), (1, H + 30), (0, H + 44)], 8, 'metal', smooth=False); g.box(-.5, H + 44, -.5, .5, H + 45, .5, 'beacon')
    elif k == 3:  # twins with bridges
        for x, H in ((-15, 126), (15, 105)): prism(g, rect(x - 7.5, -8, x + 7.5, 8), -60, H, 'grid', 2 if x < 0 else 0, 150); [g.box(x + s * 7.5 - .5, -60, -8.7, x + s * 7.5 + .5, H + 3, 8.7, 'trim', 'y') for s in (-1, 1)]; roof_junk(g, x - 7, -7, x + 7, 7, H, q, k + int(x))
        for y in (-20, 24, 63, 92): g.box(-7.5, y, -3.4, 7.5, y + 6.6, 3.4, 'grid', 'xX', p1=1, p2=230); g.box(-7.5, y - .7, -3.8, 7.5, y, 3.8, 'trim', 'xX'); g.box(-7.5, y - .8, -.2, 7.5, y - .7, .2, 'glow', 'xX', p1=0, p2=170)
    elif k == 4:  # terraces
        w, d, y = 17, 14, -60; hs = [66, 23, 23, 20, 17, 13]
        for i, h in enumerate(hs):
            prism(g, rect(-w, -d, w, d), y, y + h, 'grid', (0, 2, 0, 1, 2, 3)[i], 150); y += h; g.box(-w - .3, y - .5, -d - .3, w + .3, y + 1.0, d + .3, 'trim', 'yY')
            if q == 0 and i: rr = random.Random(i); [fa.plant(g, rr.uniform(-w + .6, w - .6), y, d - .7 - rr.random(), 0, rr, 3.5) for _ in range(5)]
            w -= r.uniform(1.6, 3.2); d -= r.uniform(1.2, 2.6)
        roof_junk(g, -w, -d, w, d, y, q, k)
    elif k == 5:  # megablock with a void
        W, D, H = 24, 11, 112
        for x0, x1, y0, y1, s in ((-W, W, -60, 28, 0), (-W, -9, 28, 72, 0), (12, W, 28, 72, 2), (-W, W, 72, H, 1)): prism(g, rect(x0, -D, x1, D), y0, y1, 'grid', s, 150, under=y0 > 0)
        for x in (-9, 0, 12): g.tube([(x, 28, D - 2), (x + 3, 72, D - 2)], .9, 'concrete', 7 if q == 0 else 4); g.tube([(x, 28, -D + 2), (x + 3, 72, -D + 2)], .9, 'concrete', 7 if q == 0 else 4)
        g.box(-9, 27.5, -D, 12, 29, D, 'slab'); [g.box(-W - .5, y, -D - .6, W + .5, y + 1.2, D + .6, 'trim', 'y') for y in (28, 71, H)]; g.box(-8, 70.5, -8, 11, 70.9, 8, 'glow', 'Y', p1=0, p2=120); roof_junk(g, -W, -D, W, D, H, q, k)
    elif k == 6:  # finned needle
        H = 165; prism(g, ngon(8.5, 6), -60, H, 'grid', 1, 170)
        for i in range(6): a = 2 * pi * i / 6; c, s = math.sin(a), math.cos(a); p = [(c * 8.4, -60, s * 8.4), (c * 12.5, -60, s * 12.5), (c * 11, H + 10, s * 11), (c * 8.4, H + 2, s * 8.4)]; g.face(p, 'metal'); g.face(p[::-1], 'metal'); g.tube([(c * 12.5, -60, s * 12.5), (c * 11, H + 10, s * 11)], .18, 'glow', 4, p1=6, p2=120)
        roof_junk(g, -4, -4, 4, 4, H, q, k)
    else:  # drum with a helical deck
        n = 20 if q == 0 else 10; H = 105; prism(g, ngon(12.5, n), -60, H, 'grid', 2, 150); m = 90 if q == 0 else 40
        for i in range(m):
            t0, t1 = i / m, (i + 1) / m; f = lambda t, rr, dy: (rr * math.sin(t * 5 * 2 * pi), -40 + 140 * t + dy, rr * math.cos(t * 5 * 2 * pi)); g.face([f(t0, 15.5, 0), f(t1, 15.5, 0), f(t1, 12.4, 0), f(t0, 12.4, 0)], 'slab'); g.face([f(t0, 15.5, -.6), f(t1, 15.5, -.6), f(t1, 15.5, 1.0), f(t0, 15.5, 1.0)], 'trim'); g.face([f(t0, 12.4, -.6), f(t1, 12.4, -.6), f(t1, 15.5, -.6), f(t0, 15.5, -.6)], 'glow', p1=0, p2=26)
        roof_junk(g, -6, -6, 6, 6, H, q, k)
    return g


# ───────────────────────── far megastructures ─────────────────────────
def mega(k, q):
    g = G(); r = random.Random(900 + k)
    if k == 0:  # leaning A-frame arcology
        for s in (-1, 1):
            m = 10
            for i in range(m): t0, t1 = i / m, (i + 1) / m; X = lambda t: s * (150 - 128 * t ** .8); y0, y1 = 640 * t0, 640 * t1; w0, w1 = 34 - 12 * t0, 34 - 12 * t1; P = [(X(t0) - w0, y0, 40), (X(t0) + w0, y0, 40), (X(t1) + w1, y1, 34), (X(t1) - w1, y1, 34)]; g.face(P, 'grid', [(p[0], p[1]) for p in P], 8, 150); B = [(a, b, -c) for a, b, c in P][::-1]; g.face(B, 'grid', [(p[0], p[1]) for p in B], 8, 150); S = [(P[1][0], y0, 40), (P[1][0], y0, -40), (P[2][0], y1, -34), (P[2][0], y1, 34)]; g.face(S, 'grid', [(p[2], p[1]) for p in S], 8, 150); S = [(P[0][0], y0, -40), (P[0][0], y0, 40), (P[3][0], y1, 34), (P[3][0], y1, -34)]; g.face(S, 'grid', [(p[2], p[1]) for p in S], 8, 150)
        for y in (150, 300, 430): w = 150 - 128 * (y / 640) ** .8; g.box(-w, y, -26, w, y + 34, 26, 'grid', 'xX', p1=8, p2=190); g.box(-w, y - 3, -28, w, y, 28, 'glow', 'xXY', p1=0, p2=60)
        g.box(-26, 620, -30, 26, 690, 30, 'grid', p1=8, p2=120); g.tube([(0, 690, 0), (0, 860, 0)], 4, 'metal', 5, r2=1); g.box(-4, 858, -4, 4, 866, 4, 'beacon')
    elif k == 1:  # slab with a round void
        W, H, D, R, cy = 130, 520, 30, 84, 330; n = 32
        for z, s in ((D, 1), (-D, -1)):
            for i in range(n):
                a0, a1 = 2 * pi * i / n, 2 * pi * (i + 1) / n; e = lambda a: (W * max(-1, min(1, 1.42 * math.cos(a))), cy + (H - cy if math.sin(a) > 0 else cy * .55) * max(-1, min(1, 1.42 * math.sin(a)))); P = [(R * math.cos(a0), cy + R * math.sin(a0), z), (*e(a0), z), (*e(a1), z), (R * math.cos(a1), cy + R * math.sin(a1), z)]; P = P if s > 0 else P[::-1]; g.face(P, 'grid', [(p[0], p[1]) for p in P], 8, 140)
        for i in range(n): a0, a1 = 2 * pi * i / n, 2 * pi * (i + 1) / n; g.face([(R * math.cos(a1), cy + R * math.sin(a1), D), (R * math.cos(a1), cy + R * math.sin(a1), -D), (R * math.cos(a0), cy + R * math.sin(a0), -D), (R * math.cos(a0), cy + R * math.sin(a0), D)], 'metal')
        y0 = cy - cy * .55; g.box(-W, -50, -D, W, y0, D, 'grid', p1=8, p2=150); g.box(-W, y0, -D, -W + .1, H, D, 'grid', p1=8, p2=150); g.box(W - .1, y0, -D, W, H, D, 'grid', p1=8, p2=150); g.box(-W, H, -D, W, H + 5, D, 'trim')
        g.push((0, cy, 0), rx=pi / 2); g.lathe([(R - 3, D + 1), (R + 1, D + 2.5), (R + 1, D)], 48, 'glow', p1=5, p2=120, smooth=False); g.lathe([(R + 1, -D), (R + 1, -D - 2.5), (R - 3, -D - 1)], 48, 'glow', p1=5, p2=120, smooth=False); g.pop(); [g.box(x - 3, H, -3, x + 3, H + 60, 3, 'metal') or g.box(x - 3, H + 60, -3, x + 3, H + 66, 3, 'beacon') for x in (-90, 70)]
    elif k == 2:  # bundle of stems
        for i in range(7): a = 2 * pi * i / 6; cx, cz = (0, 0) if i == 6 else (52 * math.sin(a), 52 * math.cos(a)); H = 700 if i == 6 else r.uniform(330, 560); prism(g, ngon(27, 8, .39, cx, cz), -40, H, 'grid', 8, r.randrange(110, 190)); g.tube([(cx, H, cz), (cx, H + r.uniform(30, 90), cz)], 2.5, 'metal', 4, r2=.6); g.box(cx - 3, H + 20, cz - 3, cx + 3, H + 26, cz + 3, 'beacon')
        for y in (120, 260, 390): prism(g, ngon(84, 12), y, y + 14, 'grid', 9, 220, under=True); prism(g, ngon(85.5, 12), y - 3, y, 'glow', 0, 60, cap=None)
    elif k == 3:  # ribbed ziggurat
        w, d, y = 190, 130, -40
        for i, h in enumerate((150, 90, 85, 80, 70, 60)):
            prism(g, rect(-w, -d, w, d), y, y + h, 'grid', 8, 150); [g.box(-w + 2 * w * j / 7 - 4, y, d, -w + 2 * w * j / 7 + 4, y + h + 6, d + 9, 'concrete', 'yz') for j in range(8)]; y += h; w -= r.uniform(20, 34); d -= r.uniform(14, 20)
            g.box(-w - 20, y - 2, d + 12, w + 20, y, d + 14, 'glow', p1=0, p2=50)
        g.lathe([(26, y), (30, y + 20), (12, y + 60), (5, y + 150), (0, y + 210)], 8, 'grid', smooth=False, p1=8, p2=120); g.box(-4, y + 208, -4, 4, y + 216, 4, 'beacon')
    elif k == 4:  # mushroom decks
        g.lathe([(46, -40), (30, 80), (26, 300), (30, 470)], 14, 'grid', p1=8, p2=150, smooth=False)
        for y, R in ((170, 90), (300, 120), (430, 150)): g.lathe([(30, y - 44), (R * .8, y - 9), (R, y - 4)], 24, 'metal', smooth=False); g.lathe([(R, y - 4), (R, y + 12)], 24, 'grid', p1=9, p2=240, smooth=False); g.lathe([(R, y + 12), (R * .6, y + 20), (20, y + 24)], 24, 'slab', smooth=False)
        for i in range(12): a = 2 * pi * i / 12 + r.random() * .3; R = r.uniform(30, 120); h = r.uniform(20, 95); prism(g, rect(R * math.sin(a) - 9, R * math.cos(a) - 9, R * math.sin(a) + 9, R * math.cos(a) + 9), 440, 440 + h, 'grid', 8, r.randrange(100, 220))
        g.tube([(0, 450, 0), (0, 660, 0)], 5, 'metal', 5, r2=1); g.box(-4, 655, -4, 4, 663, 4, 'beacon')
    else:  # plain city block cluster, used many times between the big ones
        for i in range(9): w, d = r.uniform(16, 30), r.uniform(16, 30); x, z = (i % 3 - 1) * 56 + r.uniform(-8, 8), (i // 3 - 1) * 56 + r.uniform(-8, 8); H = r.uniform(90, 330 + 120 * (k - 5)); prism(g, rect(x - w, z - d, x + w, z + d), -40, H, 'grid', 8, r.randrange(90, 220)); r.random() < .5 and prism(g, rect(x - w * .6, z - d * .6, x + w * .6, z + d * .6), H, H + r.uniform(15, 60), 'grid', 8, 150); r.random() < .4 and (g.tube([(x, H, z), (x, H + 70, z)], 1.4, 'metal', 4), g.box(x - 2.2, H + 70, z - 2.2, x + 2.2, H + 74.4, z + 2.2, 'beacon'))
    return g


def unit_box(q):
    """1 m cube, foot at y = 0: building masses. The shader scales the facade pattern to metres."""
    g = G(); prism(g, rect(-.5, -.5, .5, .5), 0, 1, 'grid', 20, 150); return g
def ledge(q):
    g = G(); g.box(-.5, 0, -.5, .5, 1, .5, 'trim', top='slab', b=0); return g
def light_bar(q):
    g = G(); g.box(-.5, -.5, -.5, .5, .5, .5, 'glow', p1=0, p2=255); return g


HEROES = dict(gate=(gate,), arch=(arch,), toro=(toro,), colossal_lantern=(colossal_lantern,), shrine=(shrine,), gantry=(gantry,), tunnel=(tunnel,), portal=(portal,), bracket=(bracket,), box=(unit_box,), ledge=(ledge,), light_bar=(light_bar,))
TOWERS = {f'tower{i}': (tower, i) for i in range(8)}
MEGAS = {f'mega{i}': (mega, i) for i in range(7)}
