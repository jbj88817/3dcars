"""Street, roof, transport and life pieces. Origin at the foot, front +Z unless noted."""
import math, random
import numpy as np
from core import G, v3, unit
import facades as fa
from facades import ac, rail, plant, vending

pi = math.pi


def ring(r, n, y, a0=0.0): return [(r * math.sin(a0 + 2 * pi * i / n), y, r * math.cos(a0 + 2 * pi * i / n)) for i in range(n)]


# ── lanterns and street lamps ──
def lantern(g, x, y, z, s, q, seed=0, tag=True):
    g.push((x, y, z), s=s); n = 12 if q == 0 else 6
    pr = [(.30, -.62), (.44, -.52), (.52, -.3), (.54, 0), (.52, .3), (.44, .52), (.30, .62)] if q == 0 else [(.3, -.62), (.54, 0), (.3, .62)]
    g.lathe(pr, n, 'lantern', p1=seed, uv=1)
    for yy, d in ((-.62, -1), (.62, 1)): g.lathe([(.31, yy - .05), (.33, yy), (.31, yy + .06)], n, 'black', smooth=False); g.face(ring(.31, n, yy + .06 if d > 0 else yy - .05)[::1 if d > 0 else -1], 'black')
    if tag and q == 0: g.tube([(0, -.66, 0), (0, -.95, 0)], .02, 'gold', 4); g.lathe([(.07, -1.35), (.09, -1.0), (.03, -.93)], 6, 'cloth', p1=5)
    g.pop()


def lantern_string(q, n=9, span=26.0, sag=1.5, seed=1):
    """Cable across the street, origin in the middle at the hooks' height; lanterns hang below."""
    r = random.Random(seed); g = G(); f = lambda t: -sag * 4 * t * (1 - t)
    g.tube([(span * (i / 12 - .5), f(i / 12), 0) for i in range(13)], .025, 'black', 4 if q == 0 else 3)
    for i in range(n): t = (i + .5) / n; s = r.choice([.8, .9, 1.0, 1.15]); lantern(g, span * (t - .5), f(t) - .7 * s - .1, 0, s, q, r.randrange(256))
    return g


def cables(q, seed, span=26.0):
    r = random.Random(seed); g = G()
    for k in range(5):
        a, b, z, z2 = r.uniform(-1.2, 1.2), r.uniform(-1.2, 1.2), r.uniform(-1, 1), r.uniform(-1, 1); s = r.uniform(.8, 2.4)
        g.tube([(span * (t / 12 - .5), a + (b - a) * t / 12 - s * 4 * (t / 12) * (1 - t / 12), z + (z2 - z) * t / 12) for t in range(13)], r.choice([.025, .035, .05]), 'black', 4 if q == 0 else 3)
    if q == 0:
        for _ in range(3): x = r.uniform(-9, 9); g.box(x, -1.9, -.2, x + .3, -1.4, .2, 'black')
    return g


def lamp_post(q):
    """Twin sodium street light, 9 m, arm reaching over the road in +Z."""
    g = G(); n = 8 if q == 0 else 5
    g.lathe([(.26, 0), (.26, .5), (.16, .7), (.11, 1.2), (.08, 8.2)], n, 'metal'); g.tube([(0, 8.0, 0), (0, 8.8, .4), (0, 9.0, 1.2), (0, 9.05, 2.9)], .07, 'metal', 6 if q == 0 else 4)
    g.push((0, 9.02, 2.7), rx=.06); g.box(-.22, -.08, -.8, .22, .12, .8, 'metal', b=.04 if q == 0 else 0); g.face([(-.16, -.085, -.7), (.16, -.085, -.7), (.16, -.085, .7), (-.16, -.085, .7)], 'lamp'); g.pop()
    if q == 0: g.box(-.2, 1.5, .06, .2, 2.1, .2, 'metal', 'z'); g.box(-.35, 5.3, -.04, .35, 5.36, .04, 'metal'); g.tube([(.3, 5.3, 0), (.3, 4.4, 0)], .02, 'black', 4); g.box(-.42, 4.2, -.03, -.05, 5.25, .03, 'cloth', p1=9); g.box(.05, 4.2, -.03, .42, 5.25, .03, 'cloth', p1=70)
    return g


def wall_lamp(q):
    g = G(); g.tube([(0, 0, 0), (0, .25, .5), (0, .2, 1.0)], .035, 'metal', 5 if q == 0 else 3); g.push((0, .1, 1.05)); g.lathe([(.34, -.05), (.22, .12), (.06, .2)], 10 if q == 0 else 6, 'metal'); g.face(ring(.3, 10 if q == 0 else 6, -.04)[::-1], 'lamp'); g.pop(); return g


# ── signs: unit size, scaled per instance ──
def sign_blade(q):
    """Double faced, hangs off a wall: x 0..1 away from the wall, y -0.5..0.5, thin in z."""
    g = G(); d = .5; uv = [(0, 0), (1, 0), (1, 1), (0, 1)]
    g.face([(.0, -.5, d), (1, -.5, d), (1, .5, d), (0, .5, d)], 'sign', uv); g.face([(1, -.5, -d), (0, -.5, -d), (0, .5, -d), (1, .5, -d)], 'sign', uv)
    g.box(0, -.5, -d, 1, .5, d, 'metal', 'zZ'); return g


def sign_flat(q):
    g = G(); g.face([(-.5, -.5, 1), (.5, -.5, 1), (.5, .5, 1), (-.5, .5, 1)], 'sign', [(0, 0), (1, 0), (1, 1), (0, 1)]); g.box(-.5, -.5, 0, .5, .5, 1, 'metal', 'zZ'); return g


def screen_flat(q):
    g = G(); g.face([(-.5, -.5, 1), (.5, -.5, 1), (.5, .5, 1), (-.5, .5, 1)], 'screen', [(0, 0), (1, 0), (1, 1), (0, 1)], p2=3); g.box(-.5, -.5, 0, .5, .5, 1, 'metal', 'zZ'); return g


def billboard_frame(q):
    """Lattice carrying a 16 x 8 m board, board plane at z = 0.6, stands on a roof."""
    g = G()
    for x in (-6, -2, 2, 6):
        g.tube([(x, 0, 0), (x, 11, 0)], .11, 'metal', 5 if q == 0 else 3)
        if q == 0: g.tube([(x, 9.5, 0), (x, 0, -4)], .08, 'metal', 4); g.tube([(x, 5, 0), (x, 5, -1.9)], .05, 'metal', 4)
    for y in (3, 6.8, 10.6): g.box(-8, y, -.1, 8, y + .14, .1, 'metal')
    if q == 0:
        for i in range(8): x = -8 + 2 * i; g.tube([(x, 3, .05), (x + 2, 6.8, .05)], .04, 'metal', 4)
        g.box(-8, 2.3, .5, 8, 2.38, 1.6, 'metal', top='slab'); rail(g, -8, 8, 2.38, 1.55, 1, 1, 0, random.Random(1))
        for x in (-6, -2, 2, 6): g.tube([(x, 2.4, 1.5), (x, 2.7, 2.4)], .03, 'metal', 4); g.box(x - .3, 2.65, 2.3, x + .3, 2.8, 2.5, 'lamp')
    return g


# ── roofs ──
def water_tower(q):
    g = G(); n = 18 if q == 0 else 8
    for a in range(4): c, s = math.cos(a * pi / 2 + pi / 4), math.sin(a * pi / 2 + pi / 4); g.tube([(c * 1.7, 0, s * 1.7), (c * 1.4, 3.6, s * 1.4)], .1, 'metal', 5 if q == 0 else 3)
    if q == 0:
        for a in range(4):
            p = lambda k, t: (math.cos(k * pi / 2 + pi / 4) * (1.7 - .3 * t), 3.6 * t, math.sin(k * pi / 2 + pi / 4) * (1.7 - .3 * t)); g.tube([p(a, .05), p(a + 1, .95)], .04, 'metal', 4); g.tube([p(a + 1, .05), p(a, .95)], .04, 'metal', 4)
    g.lathe([(0, 3.55), (2.0, 3.6), (2.0, 3.75), (1.85, 3.8), (1.85, 6.6), (2.0, 6.65), (1.5, 7.3), (.2, 7.9), (0, 7.9)], n, 'gold', smooth=False)
    for y in (4.3, 5.2, 6.1): g.lathe([(1.88, y), (1.9, y + .05), (1.88, y + .1)], n, 'metal', smooth=False)
    if q < 2: g.tube([(2.0, 0, 0), (2.0, 6.6, 0)], .04, 'metal', 4); g.tube([(0, 0, 0), (0, 3.6, 0)], .14, 'metal', 6); g.box(-.05, 7.9, -.05, .05, 8.6, .05, 'metal'); g.box(-.1, 8.6, -.1, .1, 8.8, .1, 'beacon')
    return g


def roof_ac(q, seed=3):
    r = random.Random(seed); g = G()
    g.box(-3, .35, -1.6, 3, .5, 1.6, 'metal')
    for i in range(3):
        x = -2.9 + i * 2; g.box(x, .5, -1.4, x + 1.8, 2.3, 1.4, 'plastic', b=.05 if q == 0 else 0, p1=20); n = 12 if q == 0 else 6; pt = [(x + .9 + .7 * math.cos(2 * pi * k / n), 2.31, .7 * math.sin(2 * pi * k / n)) for k in range(n)][::-1]
        g.face(pt, 'fan', [(math.cos(2 * pi * k / n), math.sin(2 * pi * k / n)) for k in range(n)][::-1], p1=i * 60)
        if q == 0: [g.box(x + .15, .8 + k * .2, 1.4, x + 1.65, .86 + k * .2, 1.44, 'metal', 'z') for k in range(6)]
    g.tube([(3, 1.2, 0), (4.4, 1.2, 0), (4.8, .8, 0), (4.8, 0, 0)], .22, 'metal', 7 if q == 0 else 4); g.tube([(3, 1.8, .8), (5.6, 1.8, .8), (5.6, 0, .8)], .12, 'paint', 6 if q == 0 else 3); return g


def mast(q):
    g = G(); H = 16
    for a in range(3): c, s = math.cos(a * 2.094), math.sin(a * 2.094); g.tube([(c * .7, 0, s * .7), (c * .16, H, s * .16)], .05, 'metal', 4 if q == 0 else 3)
    if q == 0:
        for k in range(13):
            y0, y1 = H * k / 13, H * (k + 1) / 13; rr = lambda y: .7 - .54 * y / H
            for a in range(3): p = (math.cos(a * 2.094) * rr(y0), y0, math.sin(a * 2.094) * rr(y0)); s = (math.cos((a + 1) * 2.094) * rr(y1), y1, math.sin((a + 1) * 2.094) * rr(y1)); g.tube([p, s], .022, 'metal', 3)
    g.tube([(0, H, 0), (0, H + 5, 0)], .05, 'metal', 4)
    for y, w in ((6, .8), (9, .9), (12, .6)):
        g.push((0, y, .5), ry=y); g.lathe([(0, 0), (w * .6, .12), (w, .4)], 10 if q == 0 else 6, 'plastic', p1=20); g.pop()
    for y in (8, H, H + 4.9): g.box(-.14, y, -.14, .14, y + .28, .14, 'beacon')
    return g


def stair_head(q):
    r = random.Random(4); g = G(); g.box(-2.2, 0, -2.5, 2.2, 3.0, 2.0, 'wall', 'y', b=.04 if q == 0 else 0); g.box(-2.4, 3.0, -2.7, 2.4, 3.2, 2.6, 'trim', b=.04 if q == 0 else 0, top='slab'); g.box(-.5, 0, 2, .5, 2.2, 2.05, 'paint', p1=40); g.box(-.2, 2.5, 2, .2, 2.66, 2.2, 'lamp')
    if q < 2: g.tube([(1.6, 3.2, -1), (1.6, 5, -1)], .05, 'metal', 4); [g.tube([(1.6, 4.2 + k * .25, -1.6 + k * .15), (1.6, 4.2 + k * .25, -.4 - k * .15)], .02, 'metal', 3) for k in range(4)]; ac(g, -2.0, 3.2, -1, q, r); g.box(-1.2, 3.2, -1.6, 0, 4.4, -.4, 'metal')
    return g


def greenhouse(q):
    g = G(); n = 7 if q == 0 else 3; L = 9.0
    g.box(-L / 2, 0, -2.2, L / 2, .6, 2.2, 'trim', 'y', b=.04 if q == 0 else 0)
    pr = [(2.1, .6), (2.1, 2.2), (0, 3.3), (-2.1, 2.2), (-2.1, .6)]
    for i in range(4): (z0, y0), (z1, y1) = pr[i], pr[i + 1]; g.face([(-L / 2, y0, z0), (L / 2, y0, z0), (L / 2, y1, z1), (-L / 2, y1, z1)], 'glow', p1=1, p2=60)
    for s in (-1, 1): p = [(s * L / 2, y, z) for z, y in pr]; g.face(p[::-1] if s > 0 else p, 'glow', p1=1, p2=60)
    for k in range(n + 1):
        x = -L / 2 + L * k / n; g.tube([(x, y, z) for z, y in pr], .045, 'metal', 4)
    if q == 0:
        r = random.Random(8); [plant(g, r.uniform(-4, 4), .6, r.choice([-1.2, 1.2]), 0, r, 1.8) for _ in range(10)]
    return g


def tank_row(q):
    g = G()
    for i in range(3): g.push((-2.4 + i * 2.4, 0, 0)); g.lathe([(1.0, 0), (1.05, .1), (1.05, 2.5), (.9, 2.8), (0, 2.95)], 14 if q == 0 else 7, 'plastic', p1=20); g.pop()
    g.tube([(-3.6, .4, 1.3), (3.6, .4, 1.3), (3.9, .4, .6), (3.9, 0, .6)], .09, 'paint', 5 if q == 0 else 3); return g


def parapet(q):
    """12 m roof edge with rail."""
    g = G(); g.box(-6, 0, -.35, 6, .9, .12, 'wall', 'yxX', b=.03 if q == 0 else 0, top='slab'); rail(g, -6, 6, .9, -.1, .7, q, 0, random.Random(2)); return g


# ── bridges ──
def sky_bridge(q):
    """Enclosed crossing, 30 m long on x, underside at y = 0."""
    g = G(); L = 30; h = 4.2; d = 1.9
    g.box(-L / 2, 0, -d, L / 2, .5, d, 'trim', 'xX', b=.05 if q == 0 else 0); g.box(-L / 2, h - .4, -d - .1, L / 2, h, d + .1, 'trim', 'xX', b=.05 if q == 0 else 0, top='slab')
    for s in (1, -1):
        z = s * (d - .1); p = [(-L / 2, .5, z), (L / 2, .5, z), (L / 2, h - .4, z), (-L / 2, h - .4, z)]; g.face(p if s > 0 else p[::-1], 'glass', p1=7, p2=4)
        n = 12 if q < 2 else 4
        for i in range(n + 1): x = -L / 2 + L * i / n; g.box(x - .07, .5, z - .06, x + .07, h - .4, z + s * .12 + .06, 'metal', 'yY')
        if q == 0:
            for i in range(n): x0, x1 = -L / 2 + L * i / n, -L / 2 + L * (i + 1) / n; g.tube([(x0, .5, z + s * .1), (x1, h - .4, z + s * .1)] if i % 2 else [(x0, h - .4, z + s * .1), (x1, .5, z + s * .1)], .05, 'metal', 4)
    g.box(-L / 2, -.12, -.1, L / 2, 0, .1, 'lamp', 'YxX')
    if q < 2: g.tube([(-L / 2, -.35, d - .4), (L / 2, -.35, d - .4)], .16, 'metal', 6 if q == 0 else 3); g.tube([(-L / 2, -.3, -d + .5), (L / 2, -.3, -d + .5)], .1, 'paint', 5 if q == 0 else 3)
    return g


def foot_bridge(q):
    """Open truss crossing with washing, lamps and planks."""
    r = random.Random(5); g = G(); L = 30
    g.box(-L / 2, 0, -1.1, L / 2, .15, 1.1, 'metal', 'xX', top='slab')
    for s in (-1, 1):
        for y in (.15, 1.25): g.tube([(-L / 2, y, s * 1.1), (L / 2, y, s * 1.1)], .05, 'metal', 4)
        for i in range(24 if q == 0 else 8): x = -L / 2 + L * i / (24 if q == 0 else 8); g.tube([(x, .1, s * 1.1), (x, 1.25, s * 1.1)], .03, 'metal', 3)
    for i in range(5): x = -12 + 6 * i; g.box(x - .3, -.1, -.15, x + .3, 0, .15, 'lamp', 'Y')
    if q < 2: fa.laundry(g, -9, 2, 2.2, .6, q, r); g.tube([(-9.1, .1, .6), (-9.1, 2.25, .6)], .03, 'metal', 3); g.tube([(2.1, .1, .6), (2.1, 2.25, .6)], .03, 'metal', 3)
    return g


# ── trains ──
def train(q, nose=False):
    """19.5 m car, origin at rail level in the middle, runs along x."""
    g = G(); L, n = 19.5, 1; hw = 1.55
    prof = [(1.42, .55), (1.55, .8), (1.58, 1.9), (1.55, 2.9), (1.38, 3.5), (.9, 3.85), (0, 3.95)]
    def shell(x0, x1, k0=1, k1=1, dy0=0, dy1=0):
        for s in (1, -1):
            for i in range(len(prof) - 1):
                (z0, y0), (z1, y1) = prof[i], prof[i + 1]; p = [(x0, y0 * k0 + dy0, s * z0 * k0), (x1, y0 * k1 + dy1, s * z0 * k1), (x1, y1 * k1 + dy1, s * z1 * k1), (x0, y1 * k0 + dy0, s * z1 * k0)]
                g.face(p if s > 0 else p[::-1], 'train', [(a[0], a[1]) for a in (p if s > 0 else p[::-1])], p1=1 if nose else 0)
    shell(-L / 2, L / 2 - (3.2 if nose else 0))
    if nose:
        k = [(0, 1, 0), (1.2, .97, .02), (2.2, .86, .1), (2.9, .66, .3), (3.2, .42, .6)]
        for a, b in zip(k, k[1:]): shell(L / 2 - 3.2 + a[0], L / 2 - 3.2 + b[0], a[1], b[1], a[2], b[2])
        g.box(L / 2 - .5, 1.1, -.75, L / 2 - .12, 1.25, .75, 'lamp2')
    for x, s in ((-L / 2, -1),) + (() if nose else ((L / 2, 1),)):
        p = [(x, y, z) for z, y in prof] + [(x, y, -z) for z, y in prof[::-1][1:]]; g.face(p[::-1] if s > 0 else p, 'black')
    g.box(-L / 2 + .3, .15, -1.2, L / 2 - 2, .6, 1.2, 'black')
    for x in (-6.5, 6): g.box(x - 1.3, 0, -1.25, x + 1.3, .45, 1.25, 'metal')
    if q == 0: g.box(-3, 3.9, -.7, 3, 4.25, .7, 'plastic', b=.05, p1=20); g.box(5, 3.9, -.6, 7, 4.15, .6, 'plastic', p1=20)
    return g


def viaduct(q, pier=True):
    """24 m span of the railway: twin track deck, origin under the deck centre at rail level; runs along x. Pier hangs down 60 m."""
    g = G(); L = 24
    g.box(-L / 2, -1.6, -4.6, L / 2, -.35, 4.6, 'concrete', 'xX', b=.1 if q == 0 else 0, top='slab')
    g.face([(-L / 2, -1.6, -4.6), (L / 2, -1.6, -4.6), (L / 2, -2.8, -2.2), (-L / 2, -2.8, -2.2)], 'concrete'); g.face([(-L / 2, -2.8, 2.2), (L / 2, -2.8, 2.2), (L / 2, -1.6, 4.6), (-L / 2, -1.6, 4.6)], 'concrete'); g.face([(-L / 2, -2.8, -2.2), (L / 2, -2.8, -2.2), (L / 2, -2.8, 2.2), (-L / 2, -2.8, 2.2)], 'concrete')
    for z in (-4.5, 4.3): g.box(-L / 2, -.35, z, L / 2, .75, z + .2, 'concrete', 'xX', top='slab')
    for c in (-2.1, 2.1):
        for z in (c - .72, c + .72): g.box(-L / 2, -.35, z - .05, L / 2, 0, z + .05, 'metal', 'xX')
        if q == 0:
            for i in range(24): g.box(-L / 2 + i + .3, -.35, c - 1.1, -L / 2 + i + .55, -.22, c + 1.1, 'concrete')
    if pier: g.box(-1.3, -7, -4.2, 1.3, -2.8, 4.2, 'concrete', b=.12 if q == 0 else 0); g.box(-1.2, -60, -1.7, 1.2, -6.9, 1.7, 'concrete', b=.12 if q == 0 else 0)
    for z in (-4.7, 4.7): g.box(-.12, -.3, z - .12, .12, 6.8, z + .12, 'metal')
    g.box(-.1, 6.4, -4.8, .1, 6.6, 4.8, 'metal'); [g.tube([(-L / 2, 5.9, c), (0, 6.2, c), (L / 2, 5.9, c)], .025, 'black', 3) for c in (-2.1, 2.1)]
    for x in (-8, 0, 8): g.box(x - .5, .2, 4.5, x + .5, .32, 4.56, 'lamp2', 'z'); g.box(x - .5, .2, -4.56, x + .5, .32, -4.5, 'lamp2', 'Z')
    return g


# ── flying traffic ──
def skiff(q, kind=0):
    """Flying car, 5 m, nose +x. Lights are part of the shader (lamp front, beacon rear)."""
    g = G(); n = 10 if q == 0 else 6; L = [5.0, 7.5, 4.2][kind]; W, H = [1.0, 1.25, .8][kind], [.62, 1.1, .5][kind]
    st = [(-.5, .55, .5, .25), (-.42, .85, .8, .1), (-.1, 1, 1, 0), (.2, .95, .9, 0), (.4, .7, .5, -.05), (.5, .3, .22, -.12)] if kind != 1 else [(-.5, .8, .9, 0), (-.46, 1, 1, 0), (.3, 1, 1, 0), (.42, .9, .75, -.1), (.5, .6, .4, -.25)]
    rs = []
    for u, kw, kh, dy in st: rs.append([(u * L, dy + H * kh * (max(-.55, math.sin(2 * pi * i / n)) + .25), W * kw * math.copysign(abs(math.cos(2 * pi * i / n)) ** .7, math.cos(2 * pi * i / n))) for i in range(n)])
    for a in range(len(rs) - 1):
        for i in range(n): j = (i + 1) % n; g.face([rs[a][j], rs[a + 1][j], rs[a + 1][i], rs[a][i]], 'plastic', p1=200)
    g.face(rs[0], 'black'); g.face(rs[-1][::-1], 'black'); y = 0
    for s in (-1, 1): g.box(L * .44, -.12, s * W * .5 - .16, L * .5, .02, s * W * .5 + .16, 'lamp2'); g.box(-L * .505, .05, s * W * .5 - .3, -L * .49, .2, s * W * .5 + .3, 'beacon'); g.box(-L * .42, -.3, s * W * .95, -L * .1, -.05, s * (W + .55), 'metal', b=0); g.box(-L * .4, -.34, s * W * 1.0, -L * .12, -.29, s * (W + .45), 'glow', p1=2, p2=90)
    if kind == 0: g.push((0, H * 1.0, 0)); g.box(-1.0, 0, -.62, .9, .34, .62, 'glass', b=.12, p1=3); g.pop()
    return g


def drone(q):
    g = G(); g.box(-.35, -.1, -.25, .35, .12, .25, 'plastic', b=.04, p1=20)
    for sx in (-1, 1):
        for sz in (-1, 1): g.tube([(0, 0, 0), (sx * .7, .12, sz * .6)], .04, 'metal', 4); g.push((sx * .7, .2, sz * .6)); g.face(ring(.38, 8, 0), 'fan', [(math.sin(2 * pi * i / 8), math.cos(2 * pi * i / 8)) for i in range(8)], p1=40); g.pop()
    g.box(-.1, -.2, .2, .1, -.1, .3, 'beacon'); return g


# ── people ──
def person(q, kind=0):
    """1.72 m. kind 0 umbrella up, 1 coat and hands in pockets, 2 arm raised, 3 leaning on a rail."""
    g = G(); n = 8 if q == 0 else 5; lean = .22 if kind == 3 else 0
    for s in (-1, 1): g.tube([(s * .09, 0, .02 * s), (s * .1, .48, .03), (s * .085, .9, 0)], .07, 'person', 5 if q == 0 else 3, p1=10); g.box(s * .09 - .045, 0, -.06, s * .09 + .045, .07, .17, 'black', 'y')
    g.push((0, .82, 0), rx=lean); g.lathe([(.17, -.35), (.21, -.1), (.17, .16), (.22, .5), (.17, .62), (.06, .68)], n, 'person', p1=120, sz=.72)
    g.tube([(0, .64, 0), (0, .74, .01)], .055, 'skin', 5, p1=1); g.push((0, .85, .02)); g.lathe([(0, -.13), (.085, -.08), (.105, .02), (.08, .11), (0, .14)], n, 'skin', p1=1); g.lathe([(.112, -.02), (.118, .06), (.085, .14), (0, .165)], n, 'black', a0=pi * .45, a1=pi * 1.55); g.pop()
    if kind == 0:
        g.tube([(.2, .52, 0), (.3, .28, .06), (.2, .42, .2)], .05, 'person', 4, p1=120); g.tube([(-.2, .52, 0), (-.28, .24, 0), (-.24, .0, .05)], .05, 'person', 4, p1=120)
        g.tube([(.2, .38, .2), (.12, 1.32, .1)], .012, 'metal', 3); m = 8; g.push((.12, 1.3, .1), rx=.08)
        for i in range(m):
            a, b = 2 * pi * i / m, 2 * pi * (i + 1) / m; R, y = .62, -.2; pt = [(R * math.sin(a), y, R * math.cos(a)), (R * math.sin(b), y, R * math.cos(b)), (.32 * math.sin(b), -.035, .32 * math.cos(b)), (.32 * math.sin(a), -.035, .32 * math.cos(a))]; g.face(pt, 'cloth', p1=180); g.face([pt[3], pt[2], (0, .03, 0)], 'cloth', p1=180); g.face(pt[::-1], 'black')
        g.pop()
    elif kind == 1:
        for s in (-1, 1): g.tube([(s * .2, .52, 0), (s * .3, .25, -.04), (s * .19, .1, .1)], .052, 'person', 4, p1=120)
        g.lathe([(.2, .5), (.15, .66), (.13, .8), (.05, .96)], n, 'person', a0=pi * .4, a1=pi * 1.6, p1=120)
    elif kind == 2: g.tube([(.2, .52, 0), (.34, .75, .05), (.26, 1.05, .1)], .05, 'person', 4, p1=120); g.tube([(-.2, .52, 0), (-.33, .74, .05), (-.3, 1.02, .12)], .05, 'person', 4, p1=120)
    else: [g.tube([(s * .2, .5, 0), (s * .27, .26, .12), (s * .12, .2, .36)], .05, 'person', 4, p1=120) for s in (-1, 1)]
    g.pop(); return g


# ── street furniture ──
def tree(q, seed=2, blossom=True):
    """Twisted street tree with cloud-pruned foliage, 5.5 m."""
    r = random.Random(seed); g = G(); g.box(-.9, 0, -.9, .9, .5, .9, 'trim', 'y', b=.05 if q == 0 else 0, top='black'); tips = []
    def grow(p, d, l, rad, k):
        q1 = p + d * l; m = (p + q1) / 2 + v3(r.uniform(-1, 1), 0, r.uniform(-1, 1)) * l * .16; g.tube([p, m, q1], rad, 'gold', 6 if q == 0 else 3, p1=1, r2=rad * .62)
        if k == 0: tips.append(q1); return
        for _ in range(2 if k < 2 else 3): e = unit(d + v3(r.uniform(-1, 1), r.uniform(-.1, .5), r.uniform(-1, 1)) * .95); grow(q1, e, l * r.uniform(.62, .85), rad * .6, k - 1)
    grow(v3(0, .4, 0), unit(v3(.18, 1, .05)), 1.9, .2, 2)
    for t in tips:
        s = r.uniform(.8, 1.3); m = 46 if q == 0 else (14 if q == 1 else 5)
        for _ in range(m):
            o = unit(v3(r.gauss(0, 1), r.gauss(0, .5), r.gauss(0, 1))) * r.uniform(.5, 1) * s; o[1] *= .55; w = r.uniform(.14, .24) * (1 if q == 0 else 1.9 if q == 1 else 3.4); a = unit(v3(r.gauss(0, 1), r.gauss(0, 1), r.gauss(0, 1))); b = unit(np.cross(a, o + v3(.01, .02, 0))); c = t + o
            g.face([c - a * w, c - b * w * .7, c + a * w, c + b * w * .7], 'leaf', p1=255 if blossom else r.randrange(200), p2=1, n=[unit(o + v3(0, .5, 0))] * 4)
    return g


def stall(q, seed=1):
    """Market barrow with canopy, goods and hanging bulbs, 3 m wide."""
    r = random.Random(seed); g = G(); g.box(-1.5, .75, -.6, 1.5, .85, .6, 'gold', b=.02 if q == 0 else 0); g.box(-1.4, .1, -.5, 1.4, .75, .5, 'paint', 'y', p1=seed * 60)
    for x in (-1.45, 1.45):
        for z in (-.55, .55): g.tube([(x, 0, z), (x, 2.5 - (.3 if z > 0 else 0), z)], .03, 'metal', 4)
    n = 6 if q == 0 else 1
    for i in range(n): a, b = -1.7 + 3.4 * i / n, -1.7 + 3.4 * (i + 1) / n; c = 5 if i % 2 else 240; g.face([(a, 2.15, 1.0), (b, 2.15, 1.0), (b, 2.6, -.75), (a, 2.6, -.75)], 'cloth', p1=c); g.face([(a, 2.57, -.75), (b, 2.57, -.75), (b, 2.12, 1.0), (a, 2.12, 1.0)], 'cloth', p1=c); g.face([(a, 1.95, 1.02), (b, 1.95, 1.02), (b, 2.15, 1.0), (a, 2.15, 1.0)], 'cloth', p1=c, p2=30)
    for i in range(12 if q == 0 else 4): x, z = r.uniform(-1.3, 1.2), r.uniform(-.45, .35); s = r.uniform(.12, .26); g.box(x, .85, z, x + s, .85 + s * r.uniform(.5, 1.2), z + s, r.choice(['paint', 'plastic', 'leaf', 'lacquer']), 'y', p1=r.randrange(256))
    for x in (-.9, 0, .9): g.tube([(x, 2.35, .3), (x, 1.95, .3)], .008, 'black', 3); g.box(x - .06, 1.83, .24, x + .06, 1.95, .36, 'bulb')
    return g


def clutter(q, seed=1):
    r = random.Random(seed); g = G()
    for _ in range(7 if q == 0 else 3):
        x, z, s = r.uniform(-2, 2), r.uniform(-.5, .5), r.uniform(.35, .7); k = r.random(); g.push((x, 0, z), ry=r.uniform(-.5, .5))
        if k < .5: g.box(-s, 0, -s * .7, s, s * 1.1, s * .7, r.choice(['paint', 'gold', 'plastic']), 'y', b=.02 if q == 0 else 0, p1=r.randrange(256))
        elif k < .8: g.lathe([(0, 0), (s * .6, .05), (s * .75, s * .5), (s * .3, s * .95), (s * .1, s * 1.05), (s * .16, s * 1.2)], 8 if q == 0 else 5, 'black')
        else: g.lathe([(.28, 0), (.3, .02), (.3, .85), (.27, .88), (0, .88)], 10 if q == 0 else 6, 'paint', p1=r.randrange(256))
        g.pop()
    return g


def scooter(q):
    g = G()
    for z in (-.55, .55): g.push((0, .26, z), rz=pi / 2); g.lathe([(.12, -.05), (.25, -.055), (.26, 0), (.25, .055), (.12, .05)], 10 if q == 0 else 6, 'black'); g.pop()
    g.box(-.16, .3, -.75, .16, .62, .1, 'plastic', b=.06, p1=230); g.box(-.14, .62, -.72, .14, .74, -.05, 'black', b=.04); g.box(-.13, .25, .0, .13, .32, .5, 'black'); g.push((0, .3, .5), rx=-.2); g.box(-.17, 0, 0, .17, .68, .1, 'plastic', b=.04, p1=230); g.tube([(0, .6, .05), (0, .85, 0)], .03, 'metal', 4); g.tube([(-.28, .85, -.04), (.28, .85, -.04)], .02, 'black', 4); g.box(-.07, .55, .1, .07, .68, .15, 'lamp2'); g.pop(); return g


def hydro(q):
    """Steam vent stack at the kerb."""
    g = G(); g.lathe([(.5, 0), (.5, .25), (.36, .35), (.36, 2.4), (.5, 2.5), (.5, 2.75), (.42, 2.8), (.3, 2.5), (.3, 2)], 14 if q == 0 else 7, 'paint', p1=2); [g.lathe([(.365, y), (.37, y + .12)], 14 if q == 0 else 7, 'plastic', p1=20) for y in (.9, 1.5)]; return g


# ── circuit furniture ──
def stand(q, seed=3):
    """Covered stand, 16 m wide, 7 rows, faces +Z."""
    r = random.Random(seed); g = G(); W = 16; n = 7
    for i in range(n): y, z = 1.2 + i * .55, -i * .95; g.box(-W / 2, y - .55 if i else 0, z - .95, W / 2, y, z, 'concrete', 'zxX', top='slab'); q < 2 and g.box(-W / 2 + .2, y, z - .75, W / 2 - .2, y + .38, z - .35, 'plastic', 'y', p1=20)
    for x in (-W / 2, W / 2): p = [(x, 0, 0), (x, 1.2, 0)] + sum([[(x, 1.2 + i * .55, -i * .95 - .95), (x, 1.2 + (i + 1) * .55, -i * .95 - .95)] for i in range(n - 1)], []) + [(x, 1.2 + (n - 1) * .55, -n * .95), (x, 0, -n * .95)]; g.box(x - .12, 0, -n * .95, x + .12, 1.2, 0, 'concrete'); g.box(x - .12, 1.2, -n * .95, x + .12, 1.2 + n * .55, -n * .95 + 1, 'concrete')
    for x in (-W / 2, -W / 6, W / 6, W / 2): g.tube([(x, 0, -n * .95), (x, 7.4, -n * .95), (x, 8.6, -4), (x, 8.9, .6)], .14, 'metal', 6 if q == 0 else 4)
    g.grid(lambda u, v: (-W / 2 - .5 + (W + 1) * u, 7.5 + 1.5 * math.sin(v * pi * .62), -n * .95 - .4 + (n * .95 + 1.4) * v), 4, 6 if q == 0 else 2, 'frost', both=True)
    g.box(-W / 2 - .4, 8.62, .85, W / 2 + .4, 8.9, 1.05, 'glow', p1=0, p2=120); g.box(-W / 2 + 1, 8.35, -.6, W / 2 - 1, 8.45, -.45, 'lamp', 'Y')
    return g


def dummy(g, x, y, z, ry, kind, col):
    """About 45 triangles: only ever seen in a crowd."""
    g.push((x, y, z), ry=ry); g.lathe([(.16, 0), (.2, .75), (.21, 1.3), (.06, 1.46)], 4, 'person', p1=col, sz=.7); g.lathe([(0, 1.46), (.1, 1.58), (0, 1.74)], 4, 'skin', p1=1)
    if kind == 0: g.lathe([(.55, 1.95), (0, 2.18)], 6, 'cloth', p1=col); g.lathe([(0, 2.14), (.55, 1.93)], 6, 'black')
    elif kind == 2: g.box(-.3, 1.2, 0, -.2, 1.95, .1, 'person', 'yY', p1=col); g.box(.2, 1.2, 0, .3, 1.95, .1, 'person', 'yY', p1=col)
    g.pop()


def crowd(q, seed=5):
    """People for one stand, same frame."""
    r = random.Random(seed); g = G()
    for i in range(7):
        x = -7.5
        while x < 7.5:
            if r.random() < .82: dummy(g, x, 1.2 + i * .55, -i * .95 - .3 - r.random() * .15, r.uniform(-.3, .3), r.choice([0, 1, 2, 2, 1]), r.randrange(256))
            x += r.uniform(.5, .8)
    return g


def timing_tower(q):
    g = G(); g.box(-1.6, 0, -1.6, 1.6, 26, 1.6, 'black', b=.15 if q == 0 else 0)
    for s in range(4):
        g.push((0, 0, 0), ry=s * pi / 2); g.face([(-1.3, 5, 1.62), (1.3, 5, 1.62), (1.3, 23.5, 1.62), (-1.3, 23.5, 1.62)], 'screen', [(0, 0), (1, 0), (1, 1), (0, 1)], p1=9, p2=4); g.box(-1.7, 24, 1.5, 1.7, 24.2, 1.8, 'glow', p1=0, p2=160); g.pop()
    g.box(-1.9, 26, -1.9, 1.9, 26.6, 1.9, 'metal', b=.1 if q == 0 else 0); g.tube([(0, 26.6, 0), (0, 31, 0)], .06, 'metal', 4); g.box(-.15, 31, -.15, .15, 31.3, .15, 'beacon'); return g


def marshal(q):
    g = G(); g.box(-.08, 0, -.08, .08, 2.6, .08, 'metal'); g.box(-.42, 2.2, -.12, .42, 3.1, .12, 'black', b=.03 if q == 0 else 0); g.face([(-.34, 2.28, .125), (.34, 2.28, .125), (.34, 3.02, .125), (-.34, 3.02, .125)], 'screen', [(0, 0), (1, 0), (1, 1), (0, 1)], p1=3, p2=5); return g


PROPS = dict(lantern_string=(lantern_string,), lantern_string2=(lambda q: lantern_string(q, 6, 26, 2.2, 7),), cables0=(lambda q: cables(q, 1),), cables1=(lambda q: cables(q, 5),), lamp_post=(lamp_post,), wall_lamp=(wall_lamp,),
             big_lantern=(lambda q: (lambda g: (lantern(g, 0, -1.4, 0, 2.0, 0 if q < 2 else 1, 3), g)[1])(G()),), sign_blade=(sign_blade,), sign_flat=(sign_flat,), screen_flat=(screen_flat,), billboard=(billboard_frame,),
             water_tower=(water_tower,), roof_ac=(roof_ac,), mast=(mast,), stair_head=(stair_head,), greenhouse=(greenhouse,), tank_row=(tank_row,), parapet=(parapet,), sky_bridge=(sky_bridge,), foot_bridge=(foot_bridge,),
             train=(train,), train_nose=(lambda q: train(q, True),), viaduct=(viaduct,), viaduct_deck=(lambda q: viaduct(q, False),), skiff0=(lambda q: skiff(q, 0),), skiff1=(lambda q: skiff(q, 1),), skiff2=(lambda q: skiff(q, 2),), drone=(drone,),
             person0=(lambda q: person(q, 0),), person1=(lambda q: person(q, 1),), person2=(lambda q: person(q, 2),), person3=(lambda q: person(q, 3),), tree=(tree,), tree_green=(lambda q: tree(q, 6, False),),
             stall0=(lambda q: stall(q, 1),), stall1=(lambda q: stall(q, 3),), clutter0=(lambda q: clutter(q, 1),), clutter1=(lambda q: clutter(q, 4),), scooter=(scooter,), hydro=(hydro,), stand=(stand,), crowd=(crowd,), timing_tower=(timing_tower,), marshal=(marshal,))
