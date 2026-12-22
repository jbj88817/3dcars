"""Boats, airship, maglev, trees, sea life. Vehicles point along +Y (three.js -Z)."""
import base as B
from base import *
from kit_road import piece


def hull(L, W, D, bow=2.6, flare=.25, sheer=1.0, stern=.72, free=2.2, mat=HULL, k=11, chine=.35):
    """Displacement hull: water line at z = 0. Returns (mesh, deck outline function)."""
    ys = np.linspace(-L / 2, L / 2, sg(34, 12) + 1)
    f = (ys + L / 2) / L
    half = W / 2 * np.where(f < .45, lerp(stern, 1, ss(0, .45, f)), np.clip(1 - ((f - .45) / .55) ** bow, 0, 1) ** .8 + .004)
    deck = free + sheer * ss(.45, 1, f) ** 1.5
    keel = -D * np.where(f < .8, 1, np.sqrt(np.clip(1 - ((f - .8) / .2) ** 2, 0, 1))) * (.55 + .45 * ss(0, .25, f))
    t = np.linspace(0, 1, sg(k, 6) + 1)
    rows = []
    for i, y in enumerate(ys):
        z = keel[i] + (deck[i] - keel[i]) * t
        w = half[i] * (t ** chine) * (1 - flare * (1 - t) * ss(.5, 1, f[i]))
        rake = 1.6 * ss(.86, 1, f[i]) * (t - .5) * L / 30
        rows.append(np.stack([w, np.full(len(t), y) + rake, z], -1))
    R = np.array(rows)
    m = [grid(R, mat=mat), grid(R * [-1, 1, 1], mat=mat, flip=True)]
    # transom
    a = np.concatenate([R[0], (R[0] * [-1, 1, 1])[::-1]])
    c = Mesh(a, np.arange(len(a)), [len(a)], mat=mat)
    m.append(c if c.face_normals()[0, 1] < 0 else c.flip())
    m[-1].n[:] = (0, -1, 0)
    # deck
    e = R[:, -1] - [0, 0, .25]
    m.append(grid(np.stack([e * [-1, 1, 1], e], 0), mat=WOOD))
    gun = R[:, -1]
    for s in (1, -1):
        m.append(rib(gun * [s, 1, 1], .07, .05, up=(0, 0, 1), n=6, mat=BRASS))
    return m, (ys, half, deck)


def loft_house(secs, mat=HULL, band=None, k=20, power=3.0):
    """Superstructure through cross sections [(y, half width, z0, z1)]."""
    a = np.linspace(0, PI, sg(k, 8) + 1)
    c, s = np.cos(a), np.sin(a)
    e = 2 / power
    G = []
    for y, w, z0, z1 in secs:
        G.append(np.stack([np.sign(c) * np.abs(c) ** e * w, np.full(len(a), y), z0 + np.abs(s) ** e * (z1 - z0)], -1))
    G = np.array(G)
    g = grid(G, mat=mat, flip=False)
    if g.n[:, 2].mean() < 0:
        g.flip()
    del band
    return g


@piece('yacht', reach=3, lods=(1.0, .35), ground=.3)
def yacht():
    """34 m motor yacht."""
    m, _ = hull(34, 7.4, 1.6, free=2.5, sheer=1.5)
    m.append(loft_house([(-12, .1, 2.1, 2.2), (-11.6, 2.9, 2.1, 4.6), (-4, 3.1, 2.1, 5.0), (3, 2.9, 2.2, 5.0), (8, 2.1, 2.5, 3.9), (11.4, .5, 2.8, 2.9)]))
    m.append(loft_house([(-9.5, 2.95, 2.9, 3.35), (-9.4, 3.05, 2.8, 4.3), (-3, 3.22, 2.8, 4.3), (3, 3.05, 2.9, 4.4), (7.3, 2.35, 3.0, 4.0), (10.2, 1.0, 3.0, 3.3)], mat=DARK, power=6))
    m.append(loft_house([(-9, .1, 4.8, 4.85), (-8.7, 2.3, 4.7, 6.8), (-3, 2.5, 4.7, 7.1), (1.5, 2.2, 4.7, 6.9), (4.6, .6, 4.8, 5.0)]))
    m.append(loft_house([(-5.4, 2.5, 5.4, 5.6), (-5.2, 2.56, 5.3, 6.5), (0, 2.45, 5.3, 6.5), (3.4, 1.5, 5.2, 5.7)], mat=DARK, power=6))
    m.append(rib(bez((0, -8.2, 6.8), (0, -6.6, 8.6), (0, -5.6, 8.9), n=8), [1.6] * len(bez((0, -8.2, 6.8), (0, -6.6, 8.6), (0, -5.6, 8.9), n=8)), .12, up=(0, 1, 1), n=8, mat=HULL))
    m.append(beam((0, -5.8, 8.8), (0, -6.6, 11.4), .10, mat=TRIM))
    return join(m)


def sailcloth(p0, p1, p2, belly, flip=False, tag=128, n=9):
    """Triangular sail p0 tack, p1 head, p2 clew."""
    p0, p1, p2 = map(lambda q: np.asarray(q, float), (p0, p1, p2))
    u, v = np.linspace(0, 1, sg(n, 5) + 1), np.linspace(0, 1, sg(7, 3) + 1)
    U, V = np.meshgrid(u, v, indexing='ij')
    lu = p0 + (p1 - p0) * U[..., None]
    G = lu + (p2 - p0) * ((1 - U) * V)[..., None]
    G[..., 0] += belly * np.sin(PI * V) * (1 - U) ** .7 * np.sin(PI * np.clip(U + .15, 0, 1)) ** .5
    G[..., 1] += .6 * np.sin(PI * U) * V
    return grid(G, uv=np.stack([V, U], -1), mat=FABRIC, tag=tag, flip=flip)


@piece('sailboat', reach=3, lods=(1.0, .35), ground=.3)
def sailboat():
    """Classic 19 m sloop under full sail, heeled a little."""
    m, _ = hull(19, 4.4, 1.4, free=1.2, sheer=.7, stern=.6)
    m.append(loft_house([(-3.8, .1, 1.0, 1.05), (-3.6, 1.1, 1.0, 1.75), (1, 1.2, 1.0, 1.9), (3.8, .5, 1.1, 1.3)]))
    m.append(rib(np.array([(0, 1.6, .9), (0, 1.5, 12), (0, 1.3, 25)]), [.13, .11, .05], [.17, .13, .06], up=(0, 1, 0), n=7, mat=TRIM))
    m.append(rib(np.array([(0, 1.4, 2.4), (.5, -7.2, 2.5)]), .09, .12, up=(0, 0, 1), n=7, mat=TRIM))
    m.append(sailcloth((0, 1.3, 2.8), (0, 1.2, 24.4), (.5, -7.0, 2.8), 1.1))
    m.append(sailcloth((0, 9.4, 2.2), (0, 1.7, 22.0), (.8, 1.0, 2.3), 1.2, tag=30))
    return join(m).rot('y', 9)


@piece('hydrofoil', reach=3, lods=(1.0, .35), ground=.2)
def hydrofoil():
    """Racing-white hydrofoil ferry riding 2 m over the water."""
    m = []
    secs = []
    for y, w, z0, z1 in ((-15, 2.6, 3.0, 5.6), (-13, 3.3, 2.5, 6.6), (-4, 3.5, 2.2, 7.0), (6, 3.0, 2.2, 6.6), (12, 1.9, 2.6, 5.0), (16, .5, 3.4, 4.0), (17.6, .05, 3.7, 3.75)):
        secs.append((y, w, z0, z1))
    a = np.linspace(0, TAU, sg(26, 12), endpoint=False)
    G = np.array([np.stack([np.sign(np.cos(a)) * np.abs(np.cos(a)) ** .7 * w, np.full(len(a), y), (z0 + z1) / 2 + np.sign(np.sin(a)) * np.abs(np.sin(a)) ** .8 * (z1 - z0) / 2], -1) for y, w, z0, z1 in secs])
    g = grid(G, mat=HULL, cv=True)
    c = g.v[g.fv] - [0, 0, 4.5]
    m.append(g if (g.n * c * [1, 0, 1]).sum() > 0 else g.flip())
    e = G[0]
    cap_ = Mesh(e, np.arange(len(e)), [len(e)], mat=DARK)
    m.append(cap_ if cap_.face_normals()[0, 1] < 0 else cap_.flip())
    m[-1].n[:] = (0, -1, 0)
    m.append(loft_house([(-11, 3.42, 4.6, 4.8), (-10.6, 3.46, 4.5, 6.3), (-2, 3.60, 4.4, 6.5), (6, 3.1, 4.4, 6.1), (11.4, 2.0, 4.3, 4.9)], mat=DARK, power=5))
    for y, w in ((9, 4.6), (-10, 5.6)):
        for s in (-1, 1):
            m.append(rib(bez((1.6 * s, y, 3), (3.4 * s, y - .4, 1.4), (w * s, y - .6, -.8), n=7), .10, .7, up=(0, 1, 0), n=7, mat=BRASS))
        m.append(rib(np.array([(-w, y - .6, -.8), (0, y - .3, -1.0), (w, y - .6, -.8)]), .8, .08, up=(0, 0, 1), n=7, mat=BRASS))
    m.append(rib(np.array([(-3.4, -13.4, 6.0), (0, -14.6, 9.0), (3.4, -13.4, 6.0)]), .8, .10, up=(0, 0, 1), n=8, mat=HULL))
    return join(m)


@piece('liner', reach=6, lods=(1.0, .4), ground=.2)
def liner():
    """Low 150 m canal liner with garden decks; passes under the harbour jump (top at 14 m)."""
    m, _ = hull(150, 22, 3.5, free=4.6, sheer=3.0, bow=3.4, k=9)
    for i, (y0, y1, w, z0, z1) in enumerate(((-66, 42, 10.2, 4.4, 7.7), (-60, 34, 9.2, 7.7, 10.8), (-52, 22, 7.6, 10.8, 13.6))):
        n = 7
        y = np.linspace(y0, y1, n)
        ww = w * np.array([.55, .92, 1, 1, .98, .82, .3])
        m.append(loft_house(list(zip(y, ww * .97, [z0] * n, [z1 - .3] * n)), mat=FACADE, power=9, k=24))
        m[-1].tag[:] = 60 + 50 * i
        k = sg(60, 20)
        th = np.linspace(0, TAU, k, endpoint=False)
        o = np.stack([w * 1.08 * np.sign(np.cos(th)) * np.abs(np.cos(th)) ** .5, (y0 + y1) / 2 + (y1 - y0 + 5) / 2 * np.sign(np.sin(th)) * np.abs(np.sin(th)) ** .8], -1)
        from kit_city import slab, hedge
        m.append(slab(o, z1, th=.45, inset=4.5, mat=HULL))
        m.append(hedge(np.vstack([K.inset2d(o, .8), K.inset2d(o, .8)[:1]]), z1, h=1.0, seed=i, dens=.35, hang=0))
    for y in (-30, 0):
        m.append(rib(bez((0, y - 8, 13.5), (0, y - 2, 15.6), (0, y + 5, 15.2), n=8), np.linspace(2.2, .6, len(bez((0, 0, 0), (0, 1, 1), (0, 2, 2), n=8))), .3, up=(0, 0, 1), n=8, mat=GOLD))
    return join(m)


@piece('windship', reach=8, lods=(1.0, .35), ground=.2)
def windship():
    """190 m cargo ship with four rigid wing sails, for the open sea."""
    m, _ = hull(190, 30, 6, free=9, sheer=5, bow=4, k=8)
    m.append(loft_house([(-86, 9, 9, 12), (-84, 12, 9, 26), (-72, 12, 9, 27), (-66, 8, 9, 14)], power=6))
    m.append(loft_house([(-83.6, 12.2, 20, 23), (-72, 12.2, 20, 23.5), (-69, 10, 20, 22)], mat=DARK, power=8))
    for i, y in enumerate((-46, -12, 22, 54)):
        z = np.linspace(11, 72 - 3 * i, sg(12, 5) + 1)
        G = []
        a = np.linspace(0, TAU, sg(18, 10), endpoint=False)
        for q in z:
            f = (q - 11) / 61
            c = 11.5 * (1 - .45 * f ** 2)
            G.append(np.stack([np.sin(a) * 1.4 * (1 - f * .5) + 3 * f * np.cos(a) * 0 + .1 * c * np.cos(a) ** 2, y + np.cos(a) * c, np.full(len(a), q)], -1))
        g = grid(np.array(G), mat=HULL if i % 2 else GOLD, cv=True, tag=40)
        cc = g.v[g.fv] - [0, y, 40]
        m.append(g if (g.n * cc * [1, 1, 0]).sum() > 0 else g.flip())
    for y in (-28, 6, 40):
        m.append(simple_box((0, y, 13), (22, 26, 9), HULL, 60))
    return join(m)


@piece('maglev', reach=2.5, lods=(1.0, .4), ground=0)
def maglev():
    """Nose car, 27 m, floats on a beam whose top is z = 0."""
    a = np.linspace(-.62 * PI, PI * 1.62, sg(30, 12) + 1)
    m = []
    y = np.concatenate([np.linspace(-13.5, 6, 5), 6 + 8.2 * np.sin(np.linspace(0, PI / 2, sg(10, 5)))[1:]])
    def sec(yy, k=1.0, z0=.3):
        f = np.clip((yy - 6) / 8.25, 0, 1)
        w = 1.62 * math.sqrt(max(1e-4, 1 - f ** 2.4)) * k
        h = 3.35 * (1 - .78 * f ** 1.7) * k
        t = np.linspace(0, TAU, sg(30, 12), endpoint=False)
        return np.stack([np.sign(np.cos(t)) * np.abs(np.cos(t)) ** .55 * w, np.full(len(t), yy), z0 + h / 2 + np.sign(np.sin(t)) * np.abs(np.sin(t)) ** .7 * h / 2], -1)
    g = grid(np.array([sec(q) for q in y]), mat=HULL, cv=True)
    c = g.v[g.fv] - [0, 0, 1.9]
    m.append(g if (g.n * c * [1, 0, 1]).sum() > 0 else g.flip())
    for s in (-1, 1):
        G = np.stack([np.stack([np.full(2, s * 1.632), [-12.9, 7.6], np.full(2, z)], -1) for z in (1.95, 2.85)])
        m.append(grid(G, mat=FACADE, tag=200, flip=s > 0))
        G = np.stack([np.stack([np.full(2, s * 1.634), [-13.4, 9.0], np.full(2, z)], -1) for z in (1.42, 1.56)])
        m.append(grid(G, mat=GOLD, flip=s > 0))
    m.append(loft_house([(7.4, 1.35, 2.5, 3.52), (9.5, 1.28, 2.1, 3.05), (12.2, .85, 1.5, 1.98)], mat=DARK, power=3))
    m.append(box((0, -3, .1), (1.9, 18, .5), r=.1, mat=DARK))
    del a
    return join(m)


@piece('guideway', reach=4, lods=(1.0, .4), ground=0)
def guideway():
    """24 m of maglev beam on one bone pier; beam top at z = 0, pier foot at z = -26."""
    m = [box_uv(prism([(-.95, 0), (.95, 0), (1.15, -.35), (.55, -1.9), (-.55, -1.9), (-1.15, -.35)], 'y', -12.02, 12.02, r=.12, mat=IVORY))]
    for s in (-1, 1):
        p = bez((0, 0, -26), (0, 0, -9), (.3 * s, 2.4 * s, -4.5), (.4 * s, 5.6 * s, -1.7), n=12)
        t = np.linspace(0, 1, len(p))
        m.append(rib(p, curve([(0, .95), (.6, .7), (1, .3)])(t), curve([(0, .8), (.6, .6), (1, .25)])(t), up=(1, 0, 0), n=9))
    return join(m)


@piece('guideway_span', reach=4, lods=(1.0,), ground=0)
def guideway_span():
    """Beam without a pier, for the crossing over the road: a shallow arch below carries it."""
    m = [box_uv(prism([(-.95, 0), (.95, 0), (1.15, -.35), (.55, -1.9), (-.55, -1.9), (-1.15, -.35)], 'y', -12.02, 12.02, r=.12, mat=IVORY))]
    for s in (-1, 1):
        m.append(rib(np.array([(1.2 * s, -12, -1.2), (1.35 * s, 0, -1.0), (1.2 * s, 12, -1.2)]), .22, .5, up=(1, 0, 0), n=8))
    return join(m)


@piece('airship', reach=8, lods=(1.0, .35), ground=0)
def airship():
    """132 m airship: ribbed ivory envelope, golden keel gallery, tail fins."""
    m = []
    y = 66 * np.sin(np.linspace(-PI / 2, PI / 2, sg(44, 16) + 1))
    f = (y + 66) / 132
    r = 15.2 * np.clip(4 * f ** .82 * (1 - f) ** .62 * .53, 0, 1) ** .72 + .02
    n = sg(72, 24)
    th = np.linspace(0, TAU, n, endpoint=False)
    sc = 1 + .022 * np.abs(np.cos(th * 9))
    G = np.stack([np.stack([r[i] * np.cos(th) * sc * 1.12, np.full(n, y[i]), r[i] * np.sin(th) * sc * .9], -1) for i in range(len(y))])
    g = grid(G, mat=IVORY, tag=140, cv=True)
    c = g.v[g.fv] * [1, 0, 1]
    m.append(g if (g.n * c).sum() > 0 else g.flip())
    for q in (.16, .32, .5, .68, .84):
        i = int(q * (len(y) - 1))
        p = np.stack([r[i] * np.cos(th) * 1.14, np.full(n, y[i]), r[i] * np.sin(th) * .92], -1)
        m.append(rib(p, .35, .14, up=unit(p * [1, 0, 1]), n=6, closed=True, mat=BRASS))
    m.append(loft_house([(-22, .3, -14.0, -13.9), (-20, 3.0, -17.0, -12.4), (6, 3.6, -17.8, -12), (24, 2.4, -16.4, -12), (30, .2, -13.8, -13.6)], mat=HULL))
    m.append(box((0, 4, -15.6), (7.1, 40, 1.7), r=.5, mat=FACADE, tag=230))
    for a in (0, 90, 180, 270):
        pr = [(-62, 1), (-40, 7.5), (-44, 17), (-58, 21), (-68, 19)]
        fin = prism(pr, 'x', -.5, .5, r=1.8, bevel=.35, mat=GOLD if a % 180 else IVORY, tag=90).rot('y', a)
        m.append(fin)
    for s in (-1, 1):
        for yy in (-14, 18):
            m.append(revolve([(.6, -2.4), (1.5, -1.6), (1.7, 0), (1.3, 2.0), (.2, 3.0)], 16, BRASS).rot('x', -90).move(9.0 * s, yy, -11))
            m.append(beam((5.5 * s, yy, -9.5), (8.4 * s, yy, -10.7), .5, mat=IVORY))
    return join(m)


@piece('drone', reach=1.5, lods=(1.0,), ground=0)
def drone():
    """Air taxi, 6 m, twin rings."""
    m = [loft_house([(-2.4, .15, .3, .4), (-1.6, .8, -.1, 1.0), (.4, 1.0, -.25, 1.25), (2.0, .7, -.1, .8), (3.0, .1, .2, .3)], power=2.4)]
    m.append(loft_house([(-.6, .7, .7, 1.2), (.6, .86, .55, 1.3), (1.9, .62, .4, .85)], mat=DARK, power=2.4))
    for s in (-1, 1):
        a = np.linspace(0, TAU, sg(24, 12), endpoint=False)
        m.append(rib(np.stack([2.3 * s + 1.15 * np.cos(a), -.3 + 1.15 * np.sin(a), .55 + 0 * a], -1), .09, .16, up=(0, 0, 1), closed=True, n=6, mat=IVORY))
        m.append(beam((.6 * s, -.3, .5), (1.3 * s, -.3, .55), .16, mat=IVORY))
        m.append(revolve([(1.05, .5), (0, .52)], 14, LAMP, 200).move(2.3 * s, -.3, 0))
    return join(m)


# ───────────────────────── plants ─────────────────────────
def frond(L, droop, w=.62, seg=8):
    """Palm leaf along +X: folded strip, leaflets are cut out in the shader. uv.x across -> 0..1, uv.y along."""
    t = np.linspace(0, 1, 3 if B.Q < .25 else sg(seg, 3) + 1)
    x = L * (t - .18 * t ** 3 * droop)
    z = L * (.30 * np.sin(t * PI * .62) - droop * .72 * t ** 2.3)
    wd = w * np.sin(np.clip(t * .93 + .07, 0, 1) * PI) ** .55 * (1 - .25 * t)
    G = np.stack([np.stack([x, s * wd, z - np.abs(s) * wd * (.38 + .5 * t)], -1) for s in (-1, 0, 1)], 1)
    UV = np.stack([np.tile([0., .5, 1.], (len(t), 1)), np.repeat(t[:, None] * L, 3, 1)], -1)
    N = np.repeat(np.array([[[0, 0, 1.]]]), len(t), 0).repeat(3, 1) + np.stack([np.zeros((len(t), 3)), np.tile([-.35, 0, .35], (len(t), 1)), np.zeros((len(t), 3))], -1)
    return grid(G, unit(N), UV, mat=LEAF, tag=0, flip=False)


def palm_(h, lean, n, L, seed, crown_shaft=False):
    g = rnd(seed)
    p = bez((0, 0, -.4), (lean * .1, 0, h * .35), (lean * .35, 0, h * .7), (lean, 0, h), n=9 if B.Q > .25 else 1)
    t = np.linspace(0, 1, len(p))
    m = [rib(p, curve([(0, .34), (.08, .22), (.9, .16), (1, .13)])(t), curve([(0, .34), (.08, .22), (.9, .16), (1, .13)])(t), n=7, mat=BARK)]
    top = p[-1]
    if crown_shaft:
        m.append(rib(np.array([top, top + [0, 0, 1.3]]), [.19, .10], [.19, .10], n=7, mat=GREEN))
        top = top + [0, 0, 1.1]
    k = max(7, int(n * (1 if B.Q > .6 else .62 if B.Q > .25 else .5)))
    for i in range(k):
        f = i / k
        el = lerp(62, -22, f ** .8) + g.uniform(-6, 6)
        fr = frond(L * g.uniform(.85, 1.1), lerp(.55, 1.25, f), .60 if B.Q > .6 else .85 if B.Q > .25 else 1.05, 8 if B.Q > .6 else 9)
        fr.tag[:] = int(g.integers(0, 100)) + 100  # tag >= 100: frond
        m.append(fr.rot('y', -el + 12).rot('z', i * 137.5 + g.uniform(-9, 9)).move(*top))
    return join(m)


@piece('palm_a', reach=1.5, lods=(1.0, .35, .15), ground=0)
def palm_a():
    """Royal palm, 11 m."""
    return palm_(10.6, .3, 17, 4.5, 3, True)


@piece('palm_b', reach=1.5, lods=(1.0, .35, .15), ground=0)
def palm_b():
    """Coconut palm, leaning."""
    return palm_(9.2, 3.2, 16, 4.9, 5)


@piece('tree', reach=2.5, lods=(1.0, .4, .15), ground=0)
def tree():
    """Flame tree: umbrella crown 13 m wide."""
    g = rnd(4)
    m = []
    tr = bez((0, 0, -.4), (.3, 0, 1.5), (-.2, .2, 3.2), n=6)
    m.append(rib(tr, np.linspace(.42, .26, len(tr)), np.linspace(.42, .26, len(tr)), n=7, mat=BARK))
    for i in range(6 if B.Q > .6 else 4 if B.Q > .25 else 0):
        a = i * TAU / 6 + g.uniform(-.2, .2)
        e = np.array([math.cos(a), math.sin(a), 0])
        q = bez(tr[-1], tr[-1] + e * 1.6 + [0, 0, 1.6], tr[-1] + e * (3.6 + g.uniform(0, 1.2)) + [0, 0, 2.3], n=5)
        m.append(rib(q, np.linspace(.18, .05, len(q)), np.linspace(.18, .05, len(q)), n=5, mat=BARK))
    for i in range(9):
        a = i * 2.4
        r = 4.6 * math.sqrt((i + .3) / 9)
        m.append(leaf_blob((r * math.cos(a), r * math.sin(a), 6.3 - .09 * r * r), (2.4, 2.4, 1.35), i, 20, .95, FLOWER if i % 3 != 1 else LEAF, int(g.integers(0, 90))))
    return join(m)


@piece('bush', reach=1, lods=(1.0, .4), ground=0)
def bush():
    return leaf_blob((0, 0, .5), (1.2, 1.2, 1.1), 2, 30, .5, LEAF, 40)


@piece('bush_f', reach=1, lods=(1.0, .4), ground=0)
def bush_f():
    return join(leaf_blob((0, 0, .5), (1.25, 1.25, 1.1), 9, 26, .5, FLOWER, 40), leaf_blob((0, 0, .35), (1.1, 1.1, 1.0), 12, 12, .5, LEAF, 60))


def noise_blob(r, seed, amp=.35, freq=1.6, squash=(1, 1, 1), n=28, ridged=False, mat=ROCK, tag=0, zcut=None):
    """Displaced sphere."""
    from mathutils import noise, Vector
    u, v = np.linspace(.001, PI - .001, sg(n, 9) + 1), np.linspace(0, TAU, sg(n * 2, 14), endpoint=False)
    U, V = np.meshgrid(u, v, indexing='ij')
    D = np.stack([np.sin(U) * np.cos(V), np.sin(U) * np.sin(V), np.cos(U)], -1)
    off = Vector((seed * 7.1, seed * 3.3, seed * 1.7))
    h = np.zeros(U.shape)
    for i in range(U.shape[0]):
        for j in range(U.shape[1]):
            d = Vector(D[i, j]) * freq + off
            h[i, j] = noise.ridged_multi_fractal(d, 1.0, 2.1, 5, 1.0, 2.0) * .5 - .5 if ridged else noise.fractal(d, 1.0, 2.0, 5)
    G = D * (r * (1 + amp * h))[..., None] * squash
    if zcut is not None:
        G[..., 2] = np.maximum(G[..., 2], zcut)
    g = grid(G, mat=mat, tag=tag, cv=True)
    c = g.v[g.fv]
    return g if (g.n * c).sum() > 0 else g.flip()


@piece('rock', reach=2.5, lods=(1.0, .4), ground=.5)
def rock():
    return noise_blob(2.6, 2, .5, 1.1, (1.2, 1, .75), 20, True)


def karst_field(peaks, seed, ext, n):
    """Tower karst as a warped height field: vertical walls, bushy domes. peaks: [(x, y, radius, height)]."""
    from mathutils import noise, Vector
    nx, ny = sg(n, 20), sg(int(n * .62), 14)
    X, Y = np.meshgrid(np.linspace(-ext, ext, nx), np.linspace(-ext * .62, ext * .62, ny), indexing='ij')
    H = np.full(X.shape, -8.0)
    for i in range(nx):
        for j in range(ny):
            x, y = X[i, j], Y[i, j]
            w = Vector((x * .021 + seed, y * .021, seed * 2.0))
            wx, wy = noise.fractal(w, 1.0, 2.0, 4) * 26, noise.fractal(w + Vector((9, 4, 2)), 1.0, 2.0, 4) * 26
            top = noise.fractal(Vector((x * .05, y * .05, seed)), 1.0, 2.0, 4)
            for px, py, r, h in peaks:
                d = math.hypot(x + wx - px, (y + wy - py) * 1.15) / r
                wall = 1 - float(ss(.80, 1.10, d))
                step = 1 - float(ss(1.06, 1.42, d))
                z = h * (wall * (.80 + .20 * math.sqrt(max(0, 1 - min(d, 1) ** 2))) + (1 - wall) * step * .24) + top * 9 * wall
                H[i, j] = max(H[i, j], z - 5)
    g = grid(np.stack([X, Y, H], -1), mat=ROCK, tag=200, mask=np.maximum.reduce([H[:-1, :-1], H[1:, :-1], H[:-1, 1:], H[1:, 1:]]) > -4.5)
    return g if g.n[:, 2].mean() > 0 else g.flip()


@piece('karst', reach=30, lods=(1.0, .5), ground=.3)
def karst():
    """Limestone stacks for the horizon, up to 190 m tall, foot at z = 0, jungle on top."""
    return karst_field([(0, 0, 56, 188), (74, 22, 40, 122), (-78, -10, 36, 96), (140, -20, 24, 60), (30, -58, 30, 70)], 3, 215, 84)


@piece('karst_b', reach=30, lods=(1.0, .5), ground=.3)
def karst_b():
    """Long ridge with outliers."""
    return karst_field([(0, 0, 52, 112), (72, 8, 46, 148), (-70, 0, 44, 84), (128, -6, 30, 92), (-150, 14, 26, 52), (190, 10, 20, 66)], 8, 240, 90)


# ───────────────────────── under water ─────────────────────────
@piece('coral_branch', reach=1.5, lods=(1.0, .4), ground=.3)
def coral_branch():
    g = rnd(6)
    m = []
    def grow(p, d, r, L, k):
        q = p + d * L
        c = bez(p, p + d * L * .5 + g.normal(size=3) * L * .12, q, n=4)
        m.append(rib(c, np.linspace(r, r * .72, len(c)), np.linspace(r, r * .72, len(c)), n=6, mat=CORAL, caps=k == 0))
        if k:
            for _ in range(2 if g.random() < .6 else 3):
                grow(q, unit(d + g.normal(size=3) * [.62, .62, .28] + [0, 0, .15]), r * .7, L * g.uniform(.66, .86), k - 1)
    for i in range(3):
        a = i * TAU / 3
        grow(np.array([.2 * math.cos(a), .2 * math.sin(a), -.2]), unit(np.array([math.cos(a) * .5, math.sin(a) * .5, 1])), .15, .95, 3 if B.Q > .6 else 2)
    return join(m)


@piece('coral_plate', reach=1.5, lods=(1.0, .4), ground=.3)
def coral_plate():
    """Table coral: ruffled tiers."""
    m = []
    for i, (r, z, x, y) in enumerate(((2.2, 1.5, 0, 0), (1.5, 2.3, .7, .5), (1.2, .8, -1.5, .9), (1.0, 2.9, -.2, -.3))):
        u, v = np.linspace(.06, 1, sg(6, 3) + 1), np.linspace(0, TAU, sg(34, 14), endpoint=False)
        U, V = np.meshgrid(u, v, indexing='ij')
        rr = r * U * (1 + .10 * np.cos(V * 5 + i) + .05 * np.cos(V * 11))
        G = np.stack([x + rr * np.cos(V), y + rr * np.sin(V), z - .75 * (1 - U) ** 2 * r * .8 + .10 * U ** 2 * np.cos(V * 7 + i * 2)], -1)
        m.append(shell(G, .09, CORAL, 90 + 40 * i, cv=True, rim=False))
        m.append(revolve([(.22, -.3), (.13, z * .55), (.34, z - .55 * r * .8)], 9, CORAL, 60).move(x, y, 0))
    return join(m)


@piece('coral_brain', reach=1.5, lods=(1.0, .4), ground=.4)
def coral_brain():
    return join(noise_blob(1.5, 4, .16, 3.2, (1.15, 1, .8), 22, True, CORAL, 200), noise_blob(.9, 7, .16, 3.0, (1, 1.1, .85), 16, True, CORAL, 230).move(1.7, .6, -.2))


@piece('coral_fan', reach=1.5, lods=(1.0, .4), ground=.3)
def coral_fan():
    """Sea fan: a flat lace, holes are cut in the shader (tag 255)."""
    m = []
    for i, (a, s) in enumerate(((8, 1.0), (52, .7), (-38, .8))):
        u, v = np.linspace(0, 1, sg(9, 4) + 1), np.linspace(-1, 1, sg(12, 5) + 1)
        U, V = np.meshgrid(u, v, indexing='ij')
        ang = V * 1.15
        r = 2.6 * U * (1 - .16 * np.abs(V) ** 3) * (1 + .05 * np.cos(V * 9))
        G = np.stack([r * np.sin(ang) * s, .22 * np.sin(V * 3 + i) * U, r * np.cos(ang) * s - .1], -1)
        m.append(grid(G, uv=np.stack([V * U, U], -1), mat=CORAL, tag=255).rot('z', a).move(.5 * i, .3 * i, 0))
    return join(m)


@piece('kelp', reach=1.5, lods=(1.0, .4), ground=0)
def kelp():
    """Ribbon plants, 9 m; the shader sways them by height."""
    g = rnd(9)
    m = []
    for i in range(9 if B.Q > .6 else 5):
        z = np.linspace(0, g.uniform(5.5, 9.5), sg(9, 4) + 1)
        a = g.uniform(0, TAU)
        w = g.uniform(.18, .34) / max(B.Q, .5) * np.sin(np.clip(z / z[-1] * .92 + .08, 0, 1) * PI) ** .5
        c = np.stack([g.uniform(-1.2, 1.2) + .35 * np.sin(z * .7 + a), g.uniform(-1.2, 1.2) + .35 * np.cos(z * .6 + a), z], -1)
        e = np.array([math.cos(a), math.sin(a), 0])
        G = np.stack([c - e * w[:, None], c + e * w[:, None]], 1)
        m.append(grid(G, mat=GREEN, tag=int(g.integers(120, 200))))
    return join(m)


def fish_body(L, H, W, tail=.26, n=10, mat=SKIN, tag=0, fork=.6):
    """Side-swimming body along +Y, nose at +L/2."""
    f = np.linspace(0, 1, sg(n, 6) + 1)
    prof = np.sin(np.clip(f, 0, 1) ** .72 * PI) ** .8 * (1 - .15 * f)
    prof = np.maximum(prof, .10 * (f > .5) + .012)
    a = np.linspace(0, TAU, sg(10, 6), endpoint=False)
    y = L / 2 - f * L * (1 - tail)
    G = np.stack([np.stack([np.cos(a) * W / 2 * prof[i], np.full(len(a), y[i]), np.sin(a) * H / 2 * prof[i]], -1) for i in range(len(f))])
    g = grid(G, mat=mat, tag=tag, cv=True)
    c = g.v[g.fv] * [1, 0, 1]
    m = [g if (g.n * c).sum() > 0 else g.flip()]
    y0, y1 = y[-1] + .01 * L, -L / 2
    for s in (1, -1):
        q = Mesh([(0, y0, 0), (0, y1, s * H * .52), (0, y1 + L * tail * fork * .5, s * H * .10)], [0, 1, 2], [3], uv=[(0, 0)] * 3, mat=mat, tag=tag)
        m += [q, q.copy().flip()]
    q = Mesh([(0, L * .18, H * .40), (0, -L * .16, H * .30), (0, -L * .10, H * .74)], [0, 1, 2], [3], uv=[(0, 0)] * 3, mat=mat, tag=tag)
    m += [q, q.copy().flip()]
    return join(m)


@piece('fish', reach=.5, lods=(1.0, .5), ground=0)
def fish():
    return fish_body(1.0, .42, .17)


@piece('whale', reach=4, lods=(1.0,), ground=0)
def whale():
    """Humpback, 19 m, nose at +Y. The shader bends it along y."""
    m = []
    f = np.linspace(0, 1, sg(46, 20) + 1)
    y = 9.5 - 17.6 * f
    H = curve([(0, .10), (.04, 1.0), (.14, 1.75), (.30, 2.35), (.46, 2.35), (.65, 1.45), (.82, .66), (.95, .34), (1, .22)])(f)
    W = curve([(0, .12), (.04, 1.1), (.14, 1.85), (.30, 2.35), (.46, 2.2), (.65, 1.25), (.82, .50), (.95, .24), (1, .16)])(f)
    zc = curve([(0, .1), (.14, .0), (.4, 0), (.7, .35), (1, .5)])(f)
    k = sg(40, 18)
    a = np.linspace(0, TAU, k, endpoint=False)
    G = []
    for i in range(len(f)):
        gro = .045 * np.cos(a * 34) * ss(-.15, -.6, np.sin(a)) * ss(.62, .45, f[i]) * ss(.02, .08, f[i])
        sq = np.where(np.sin(a) < 0, .92, 1.0)
        G.append(np.stack([np.cos(a) * W[i] * (1 + gro), np.full(k, y[i]), zc[i] + np.sin(a) * H[i] * sq * (1 + gro)], -1))
    g = grid(np.array(G), mat=SKIN, tag=200, cv=True)
    c = (g.v[g.fv] - [0, 0, .1]) * [1, 0, 1]
    m.append(g if (g.n * c).sum() > 0 else g.flip())
    def foil(pts, ch, th, tag=200):
        p = np.asarray(pts, float)
        return rib(p, ch, th, up=(0, 0, 1), n=10, mat=SKIN, tag=tag)
    for s in (-1, 1):
        p = bez((1.6 * s, 4.6, -1.0), (3.6 * s, 4.0, -1.9), (5.4 * s, 2.0, -2.6), (6.9 * s, -.6, -2.7), n=14)
        t = np.linspace(0, 1, len(p))
        m.append(foil(p, curve([(0, .62), (.3, .78), (.8, .5), (1, .05)])(t), curve([(0, .22), (1, .03)])(t)))
        p = bez((.05 * s, -7.7, .5), (1.4 * s, -8.0, .5), (2.7 * s, -8.9, .55), (3.3 * s, -9.9, .6), n=12)
        t = np.linspace(0, 1, len(p))
        m.append(foil(p, curve([(0, .55), (.4, .8), (.85, .35), (1, .03)])(t), curve([(0, .16), (1, .02)])(t)))
    p = bez((0, -1.2, 2.2), (0, -2.0, 2.75), (0, -2.9, 2.6), n=7)
    m.append(rib(p, np.linspace(.10, .02, len(p)), np.linspace(.4, .1, len(p)), up=(0, 1, 0), n=7, mat=SKIN, tag=200))
    return join(m)


@piece('manta', reach=2, lods=(1.0, .5), ground=0)
def manta():
    """Manta ray, span 6 m, nose at +Y; wings flap in the shader."""
    u, v = np.linspace(-1, 1, sg(28, 10) + 1), np.linspace(0, 1, sg(10, 5) + 1)
    U, V = np.meshgrid(u, v, indexing='ij')
    au = np.abs(U)
    le = 1.5 - 1.7 * au ** 1.6 + .25 * np.exp(-((au - .16) / .07) ** 2)
    te = -1.3 + .55 * np.sin(au * PI) * 1.0 - .9 * au ** 2.2 * 0
    y = le + (te - le) * V
    th = .34 * np.exp(-(U / .34) ** 2) * np.sin(PI * V ** .7) + .02
    m = []
    for s in (1, -1):
        g = grid(np.stack([U * 3, y, s * th], -1), mat=SKIN, tag=30 if s > 0 else 250)
        m.append(g if g.n[:, 2].mean() * s > 0 else g.flip())
    p = np.array([(0, -1.2, 0), (0, -2.6, .05), (0, -4.0, .1)])
    m.append(rib(p, [.05, .03, .01], [.05, .03, .01], n=5, mat=SKIN, tag=30))
    return join(m)


@piece('gull', reach=.5, lods=(1.0,), ground=0)
def gull():
    """Gull, span 1.5 m, nose +Y, wings flap in the shader."""
    m = [fish_body(.62, .15, .15, .22, 7, HULL, 0, 0)]
    for s in (-1, 1):
        G = np.array([[(.05 * s, .10, .03), (.05 * s, -.08, .03)], [(.40 * s, .16, .07), (.40 * s, -.06, .06)], [(.78 * s, .02, .05), (.76 * s, -.06, .05)]])
        for fl in (False, True):
            m.append(grid(G, mat=HULL, tag=100, flip=fl))
    return join(m)


@piece('person', reach=.6, lods=(1.0,), ground=.3)
def person():
    """Spectator, 1.7 m, faces +Y. Arms up; the shader bobs and colours them (tag = body part)."""
    m = [revolve([(.13, 0), (.15, .45), (.17, .85)], 6, SKIN, 10), revolve([(.17, .85), (.21, 1.15), (.19, 1.38), (.07, 1.46)], 6, SKIN, 20), revolve([(.02, 1.45), (.10, 1.50), (.115, 1.60), (.09, 1.70), (0, 1.74)], 6, SKIN, 30)]
    for s in (-1, 1):
        p = np.array([(.19 * s, 0, 1.36), (.32 * s, .10, 1.52), (.27 * s, .16, 1.86)])
        m.append(rib(p, .045, .045, n=5, mat=SKIN, tag=40))
    return join(m)
