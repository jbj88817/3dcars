"""Near-field pieces: arches, sickle ribs, lamps, stands, gantry, piers, portal, tunnel ring."""
import base as B
from base import *

P = {}


def piece(name, lods=(1.0, .4), reach=6.0, ground=.5, floor=None):
    def d(f):
        P[name] = dict(fn=f, lods=lods, reach=reach, ground=ground, floor=floor)
        return f
    return d


def radial(p, c):
    u = np.asarray(p) - np.asarray(c, float)
    u[:, 1] = 0
    return unit(u)


def strip(p, off, w=.05, d=.03, up=None, mat=LAMP, tag=0):
    """Thin light line that follows a rib, `off` metres along -up."""
    return rib(p - up * np.reshape(off, (-1, 1)), w, d, up=up, mat=mat, tag=tag, n=5, caps=False)


@piece('arch_a')
def arch_a():
    """Slender asymmetric bone arch over the road. Feet reach below the deck."""
    p = bez((-12.6, 0, -4.5), (-18.8, 0, 3.5), (-13.5, 1.2, 17.5), (4.5, 1.6, 20.5), (17.5, .6, 14), (18.2, 0, 2.5), (12.6, 0, -4.5), n=44)
    t = np.linspace(0, 1, len(p))
    up = radial(p, (0, 0, 2))
    w = curve([(0, 1.9), (.12, 1.35), (.4, .62), (.62, .52), (.88, 1.15), (1, 1.6)])(t)
    d = curve([(0, 1.0), (.12, .82), (.4, .40), (.62, .34), (.88, .72), (1, .9)])(t)
    m = [rib(p, w, d, up=up, n=14, sharp=.55)]
    a, b = int(len(p) * .10), int(len(p) * .92)
    m.append(strip(p[a:b], d[a:b] + .0, .07, .04, up[a:b]))
    # vertebrae: brass collars where the bone thins
    for f in (.2, .8):
        i = int(f * (len(p) - 1))
        q = p[max(0, i - 1):i + 2]
        m.append(rib(q, w[i] * 1.05, d[i] * 1.08, up=up[max(0, i - 1):i + 2], mat=BRASS, n=14, sharp=.55))
    return join(m)


@piece('arch_b')
def arch_b():
    """Fishbone arch: two ribs that lean on each other, tied by small struts."""
    m = []
    n = 40
    base = lambda s: bez((-12.8, 4.2 * s, -4.5), (-18.5, 3.9 * s, 6), (-11, 1.0 * s, 19), (0, .55 * s, 19.6), (11, 1.0 * s, 19), (18.5, 3.9 * s, 6), (12.8, 4.2 * s, -4.5), n=n)
    A, B = base(1), base(-1)
    t = np.linspace(0, 1, len(A))
    w = curve([(0, .62), (.5, .26), (1, .62)])(t)
    d = curve([(0, .95), (.5, .42), (1, .95)])(t)
    for p in (A, B):
        up = radial(p, (0, 0, 2))
        m.append(rib(p, w, d, up=up, n=12, sharp=.4))
    k = sg(26, 12)
    for i in range(2, k - 1):
        f = i / k
        a, b = [np.array([np.interp(f, t, p[:, q]) for q in range(3)]) for p in (A, B)]
        mid = (a + b) / 2 + unit((a + b) / 2 * [1, 0, 1] - [0, 0, 2]) * .12 * np.linalg.norm(a - b)
        r = .13 + .05 * abs(f - .5)
        m.append(rib(bez(a, mid, b, n=6), [r * 1.5 - .0] * 1, r, mat=IVORY, n=6, caps=False))
    up = radial(A, (0, 0, 2))
    i0, i1 = int(len(A) * .3), int(len(A) * .72)
    mid = (A + B) / 2
    m.append(strip(mid[i0:i1], d[i0:i1] + .25, .09, .05, up[i0:i1]))
    return join(m)


@piece('cage', reach=5)
def cage():
    """Ribcage module for the canyon: pointed rib pair plus a vertebra of the ridge, 9 m pitch."""
    m = []
    for s in (-1, 1):
        p = bez((13.4 * s, 0, -2.5), (17.4 * s, 0, 5), (12.0 * s, -.6, 13.5), (0, -1.6, 16.8), n=26)
        t = np.linspace(0, 1, len(p))
        up = radial(p, (0, 0, 3))
        w = curve([(0, .75), (.3, .52), (1, .34)])(t)
        d = curve([(0, 1.35), (.3, 1.0), (.75, .55), (1, .5)])(t)
        m.append(rib(p, w, d, up=up, n=12, sharp=.5))
        a, b = int(len(p) * .16), int(len(p) * .8)
        m.append(strip(p[a:b], d[a:b], .05, .03, up[a:b]))
    y = np.linspace(-3.4, .6, sg(12, 6) + 1)  # vertebra; the ridge itself is swept along the track
    z = 16.95 + 0 * y
    r = .30 + .42 * np.exp(-((y + 1.4) / .95) ** 2)
    m.append(rib(np.stack([y * 0, y, z], -1), r * .9, r, up=(0, 0, 1), n=10))
    # dorsal spike
    p = bez((0, -1.9, 17.2), (0, -2.4, 18.6), (0, -4.4, 20.2), n=8)
    m.append(rib(p, np.linspace(.22, .03, len(p)), np.linspace(.55, .05, len(p)), up=(0, 1, 0), n=7))
    return join(m)


@piece('sickle')
def sickle():
    """Single leaning rib, rises beside the road (x = 0) and reaches over it towards +X."""
    p = bez((0, 0, -1.2), (-3.6, 0, 3.8), (-3.0, 0, 11.5), (3.5, -.3, 15.5), (10.5, -.8, 14.6), n=30)
    t = np.linspace(0, 1, len(p))
    up = unit(np.stack([-np.gradient(p[:, 2]), 0 * t, np.gradient(p[:, 0])], -1))
    w = curve([(0, .62), (.35, .48), (.8, .22), (1, .05)])(t)
    d = curve([(0, 1.7), (.2, 1.35), (.6, .75), (1, .07)])(t)
    m = [rib(p, w, d, up=up, n=12, sharp=.45)]
    a, b = int(len(p) * .12), int(len(p) * .74)
    m.append(strip(p[a:b], d[a:b], .055, .035, up[a:b]))
    m.append(prism([(-2.0, -1.1), (1.6, -1.1), (1.9, 0), (1.6, 1.1), (-2.0, 1.1), (-2.4, 0)], 'z', -1.6, .35, r=.5, taper=.86, bevel=.08, mat=STONE))
    m[-1] = box_uv(m[-1])
    return join(m)


@piece('lamp', lods=(1.0, .45), reach=3)
def lamp():
    """Feather lamp: 9.6 m, head reaches towards +X."""
    p = bez((0, 0, 0), (-.9, 0, 4), (-.7, 0, 9.2), (3.4, 0, 9.7), n=20)
    t = np.linspace(0, 1, len(p))
    m = [rib(p, curve([(0, .17), (1, .05)])(t), curve([(0, .26), (.6, .12), (1, .05)])(t), n=8), revolve([(.62, 0), (.55, .12), (.26, .30), (.20, .7), (0, .72)], 12, STONE)]
    u = np.linspace(0, 1, sg(14, 6) + 1)
    v = np.linspace(-1, 1, sg(6, 3) * 2 + 1)
    U, V = np.meshgrid(u, v, indexing='ij')
    half = .62 * np.sin(PI * np.clip(U, .02, .995) ** .72) ** .8
    x = .6 + 3.5 * U
    z = 9.55 + .42 * np.sin(U * PI * .9) - .16 * V ** 2 * np.sin(U * PI) + .05
    top = np.stack([x, V * half, z], -1)
    m.append(shell(top, .07, IVORY, 200, inner=LAMP, flip=False))
    return join(m)


@piece('lamp_double', lods=(1.0, .45), reach=3)
def lamp_double():
    a = lamp()
    return join(a, a.xf(np.diag([-1., 1, 1])))


@piece('planter', reach=1.5, lods=(1.0, .35))
def planter():
    """Boat-shaped planter 7 x 1.7 m with flowering shrubs."""
    k = sg(28, 10)
    a = np.linspace(0, TAU, k, endpoint=False)
    out = lambda s, r: np.stack([np.sign(np.cos(a)) * np.abs(np.cos(a)) ** .75 * (3.5 * s), np.sin(a) * r], -1)
    rings = [(out(.93, .62), 0), (out(.97, .76), .25), (out(1, .85), .62), (out(1, .86), .72), (out(.97, .80), .76), (out(.94, .72), .72), (out(.93, .68), .55)]
    G = np.stack([np.column_stack([q, np.full(k, z)]) for q, z in rings])
    m = [grid(G, mat=IVORY, tag=0, cv=True, flip=True)]
    m[0].uv = m[0].uv
    m.append(box((0, 0, .55), (6.0, 1.1, .06), mat=DARK, r=.02))
    for i, x in enumerate((-2.3, -.9, .7, 2.2)):
        m.append(leaf_blob((x, 0, .82), (.95, .62, .62), i + 1, 26, .30, FLOWER if i in (1, 3) else LEAF, 60 * i))
    return join(m)


@piece('balustrade', reach=1.5, lods=(1.0, .4))
def balustrade():
    """6 m of quay railing: bone balusters under a brass hand rail."""
    m = [box_uv(box((0, 0, .09), (6.02, .42, .18), r=.03, mat=STONE))]
    for i in range(6):
        x = -2.5 + i
        p = bez((x, .10, .16), (x, -.12, .5), (x + .02, .02, 1.0), n=6)
        m.append(rib(p, np.linspace(.10, .05, len(p)), np.linspace(.16, .06, len(p)), up=(0, 1, 0), n=7))
    m.append(rib(np.array([(-3.01, .02, 1.05), (0, .02, 1.05), (3.01, .02, 1.05)]), .07, .045, up=(0, 0, 1), mat=BRASS, n=8, caps=False))
    m.append(beam((-3, .05, .62), (3, .05, .62), .025, mat=BRASS, r=0))
    return join(m)


ROWS, RISE, TREAD, SEAT0 = 9, .52, 1.0, 1.9


@piece('stand', reach=7, lods=(1.0, .45), ground=.35)
def stand():
    """Grandstand bay, 18 m wide. Faces +X (the road); rows climb towards -X. Crowd positions are computed in TS from the same numbers."""
    m = []
    hw = 9.0
    # raked terrace, stepped
    prof = [(1.2, 0), (1.2, SEAT0 - .3), (.9, SEAT0 - .3)]
    x = .9
    for i in range(ROWS):
        z = SEAT0 - .3 + i * RISE
        prof += [(x, z), (x - TREAD, z)]
        prof += [(x - TREAD, z + RISE)]
        x -= TREAD
    prof += [(x - 1.6, prof[-1][1]), (x - 1.6, prof[-1][1] - .5)]
    pr = np.array(prof)
    G = np.stack([np.stack([pr[:, 0], np.full(len(pr), y), pr[:, 1]], -1) for y in (-hw, hw)], 1)
    for i in range(len(pr) - 1):
        s = grid(G[i:i + 2], mat=STONE, flip=True)
        m.append(s)
    # closed side walls
    for y, fl in ((-hw + .01, False), (hw - .01, True)):
        for i in range(ROWS):
            x0, x1, z1 = .9 - i * TREAD, .9 - (i + 1) * TREAD, SEAT0 - .3 + i * RISE
            q = Mesh([(x1, y, 0), (x0, y, 0), (x0, y, z1), (x1, y, z1)], [0, 1, 2, 3], [4], uv=[(x1, 0), (x0, 0), (x0, z1), (x1, z1)], mat=IVORY)
            m.append(q.flip() if fl else q)
    # seats: continuous sculpted benches
    for i in range(ROWS):
        bx, bz = .9 - i * TREAD - .62, SEAT0 - .3 + i * RISE
        m.append(box_uv(simple_box((bx, 0, bz + .22), (.46, hw * 2 - 1.8, .10), WOOD, 40)))
        m.append(simple_box((bx - .25, 0, bz + .42), (.05, hw * 2 - 1.8, .34), IVORY, 0))
    # front parapet with the board band
    m.append(box((1.36, 0, 1.0), (.28, hw * 2, 2.0), r=.08, mat=IVORY))
    q = Mesh([(1.505, -hw + .3, .55), (1.505, hw - .3, .55), (1.505, hw - .3, 1.75), (1.505, -hw + .3, 1.75)], [0, 1, 2, 3], [4], uv=[(0, 0), (1, 0), (1, 1), (0, 1)], mat=BANNER)
    q.n[:] = (1, 0, 0)
    m.append(q)
    # back wall ribs and canopy
    bx = x - 1.2
    top = 13.2
    for y in (-hw + .02, -hw / 3, hw / 3, hw - .02):
        p = bez((bx - .8, y, 0), (bx - 3.4, y, 6), (bx - 2.4, y, 13.8), (bx + 6, y, top + 1.4), (3.4, y, top - 1.2), n=22)
        t = np.linspace(0, 1, len(p))
        up = unit(np.stack([-np.gradient(p[:, 2]), 0 * t, np.gradient(p[:, 0])], -1))
        m.append(rib(p, curve([(0, .32), (.6, .2), (1, .06)])(t), curve([(0, .9), (.45, .62), (1, .08)])(t), up=up, n=10, sharp=.3))
    u, v = np.linspace(0, 1, sg(16, 6) + 1), np.linspace(-1, 1, sg(18, 6) + 1)
    U, V = np.meshgrid(u, v, indexing='ij')
    b = bez((bx - 2.3, 0, 9.8), (bx - 1.6, 0, 14.2), (bx + 6, 0, top + 1.8), (4.6, 0, top - .9), n=16)
    b = np.stack([np.interp(u, np.linspace(0, 1, len(b)), b[:, i]) for i in range(3)], -1)
    scal = .34 * np.abs(np.cos(V * 1.5 * PI)) ** .6
    can = np.stack([b[:, None, 0] - scal * 1.4 * U ** 3, V * (hw - .04), b[:, None, 2] + scal * .8 - .2], -1)
    m.append(shell(can, .12, IVORY, 170, flip=True))
    # glazed hospitality box under the roof
    m.append(simple_box((bx + .2, 0, 8.4), (2.6, hw * 2 - .8, 2.7), FACADE, 90))
    m.append(box((bx + .2, 0, 9.9), (3.1, hw * 2 - .2, .28), r=.1, mat=IVORY))
    m.append(box((bx + .2, 0, 6.95), (3.1, hw * 2 - .2, .28), r=.1, mat=IVORY))
    m.append(simple_box((bx - .6, 0, 3.4), (.3, hw * 2, 6.8), STONE))
    return join(m)


@piece('gantry', reach=8, lods=(1.0,), ground=.4)
def gantry():
    """Start gantry: a manta-like double shell on four sickle legs, boards underneath, for a 24 m road."""
    m = []
    u, v = np.linspace(-1, 1, sg(56, 20) + 1), np.linspace(-1, 1, sg(18, 8) + 1)
    U, V = np.meshgrid(u, v, indexing='ij')
    au = np.abs(U)
    chord = 6.4 - 3.9 * au ** 1.7 + 1.4 * np.exp(-((au - .0) / .22) ** 2)
    z = 14.6 - 2.6 * au ** 2.2 - 4.8 * ss(.72, 1, au) ** 2 + 1.0 * np.exp(-(U / .3) ** 2)
    x = 18.8 * U
    y = V * chord - 1.6 * (1 - au ** 2) + 2.2 * au ** 3
    belly = 1.0 * (1 - V ** 2) * (1 - au ** 3)
    rk = .13 * np.cos(U * 34 * PI / 2) * (1 - V ** 2)
    m.append(grid(np.stack([x, y, z + belly * .8 + rk], -1), mat=IVORY, tag=150))
    m.append(grid(np.stack([x, y, z - belly * .55], -1), mat=IVORY, tag=60, flip=True))
    for e in (-1, 1):  # leading and trailing edge in brass
        i = 0 if e < 0 else -1
        ed = np.stack([x[:, i], y[:, i], z[:, i]], -1)
        m.append(rib(ed, .09, .09, up=(0, 0, 1), mat=BRASS, n=7))
    for s in (-1, 1):
        for y0, y1, lean in ((-4.6, 1.2, -1), (5.6, 3.8, 1)):
            p = bez((14.2 * s, y0, -1.6), (18.6 * s, y0 + lean * .3, 2.5), (20.6 * s, y1, 9), (18.2 * s, y1 * .9, 12.0), (13.5 * s, y1 * .7, 14.2), n=24)
            t = np.linspace(0, 1, len(p))
            m.append(rib(p, curve([(0, .62), (.5, .42), (1, .12)])(t), curve([(0, 1.25), (.5, .8), (1, .15)])(t), up=radial(p, (0, 0, 5)), n=12, sharp=.5))
            m.append(box_uv(prism([(14.2 * s - 1.5, y0 - 1), (14.2 * s + 1.5, y0 - 1), (14.2 * s + 1.5, y0 + 1), (14.2 * s - 1.5, y0 + 1)], 'z', -1.8, .3, r=.4, bevel=.07, mat=STONE)))
    # hanging timing board, front (-Y faces the grid) and back
    def screen(cx, cz, w, h, y, tag, front=True):
        q = Mesh([(cx - w / 2, y, cz - h / 2), (cx + w / 2, y, cz - h / 2), (cx + w / 2, y, cz + h / 2), (cx - w / 2, y, cz + h / 2)], [0, 1, 2, 3], [4], uv=[(0, 0), (1, 0), (1, 1), (0, 1)], mat=SCREEN, tag=tag)
        q.n[:] = (0, -1, 0)
        return q
    m.append(box((0, -2.0, 11.0), (17.0, .7, 2.5), r=.22, bevel=.06, mat=DARK))
    m.append(screen(0, 11.0, 16.4, 2.05, -2.36, 1))
    b = screen(0, 11.0, 16.4, 2.05, 1.64, 1).rot('z', 180)
    m.append(b)
    for x0 in (-6.5, -2.2, 2.2, 6.5):
        m.append(beam((x0, -2.0, 12.0), (x0 * .96, -1.8, 14.4), .12, mat=BRASS, r=.03))
    # five start lamps
    for i in range(5):
        cx = (i - 2) * 1.5
        m.append(box((cx, -2.1, 9.25), (.86, .5, .86), r=.2, bevel=.06, mat=DARK))
        m.append(revolve([(.30, 0), (.27, .05), (0, .08)], 16, LAMP, 220 + i).rot('x', 90).move(cx, -2.36, 9.25))
    m.append(beam((-3.6, -2.0, 9.72), (3.6, -2.0, 9.72), .1, mat=BRASS, r=.02))
    return join(m)


@piece('timing_tower', reach=5, lods=(1.0, .4))
def timing_tower():
    """26 m blade with a vertical results screen facing -Y."""
    m = []
    z = np.linspace(-1, 26, sg(24, 8) + 1)
    t = (z + 1) / 27
    a = np.linspace(0, TAU, sg(22, 10), endpoint=False)
    w, d = 2.5 - 1.4 * t ** 1.6, 1.3 - .8 * t
    x0 = 1.6 * t ** 2
    G = np.stack([np.stack([x0[i] + np.sign(np.cos(a)) * np.abs(np.cos(a)) ** .6 * w[i], np.sin(a) * d[i], np.full(len(a), z[i])], -1) for i in range(len(z))])
    m.append(grid(G, mat=IVORY, cv=True, flip=True))
    p = np.stack([x0 + w + .25, 0 * z, z], -1)
    m.append(rib(p[:-1], .16, .5, up=(1, 0, 0), n=8, sharp=.6))
    m.append(rib(np.stack([x0 - w - .02, -.0 * z, z], -1)[1:-1], .07, .05, up=(1, 0, 0), mat=LAMP, n=5))
    q = Mesh([(-1.35, -1.36, 5), (1.45, -1.36, 5), (1.95, -1.0, 21), (-.55, -1.0, 21)], [0, 1, 2, 3], [4], uv=[(0, 0), (1, 0), (1, 1), (0, 1)], mat=SCREEN, tag=2)
    m.append(q if q.n[0, 1] < 0 else q.flip())
    m.append(box_uv(box((0, 0, -.4), (7, 3.6, 1.0), r=.6, mat=STONE)))
    return join(m)


@piece('board', reach=2, lods=(1.0,))
def board():
    """Trackside advertising board 9.6 x 1.5 m facing +X."""
    m = [box((-.12, 0, 1.05), (.18, 9.7, 1.66), r=.06, bevel=.02, mat=DARK)]
    q = Mesh([(0, -4.75, .3), (0, 4.75, .3), (0, 4.75, 1.8), (0, -4.75, 1.8)], [0, 1, 2, 3], [4], uv=[(0, 0), (1, 0), (1, 1), (0, 1)], mat=BANNER)
    q.n[:] = (1, 0, 0)
    m.append(q)
    for y in (-3.6, 0, 3.6):
        m.append(beam((-.9, y, 0), (-.2, y, 1.6), .1, mat=IVORY))
    return join(m)


@piece('flag', reach=2, lods=(1.0,))
def flag():
    """Tall blade flag, cloth towards +Y; the shader waves it by uv.x."""
    p = bez((0, 0, 0), (0, 0, 5), (0, .1, 8.2), (0, 1.5, 9.4), n=14)
    m = [rib(p, np.linspace(.07, .03, len(p)), np.linspace(.07, .03, len(p)), up=(1, 0, 0), n=6, mat=TRIM)]
    zz, yy = np.linspace(0, 1, 9), np.linspace(0, 1, 5)
    Z, Y = np.meshgrid(zz, yy, indexing='ij')
    top = 9.2
    G = np.stack([0 * Z, .1 + Y * (1.7 - .5 * (1 - Z)) + .12 * Z ** 6, 2.2 + Z * (top - 2.2) * (1 - .06 * Y * Z)], -1)
    UV = np.stack([Y, Z], -1)
    m.append(grid(G, uv=UV, mat=FABRIC, tag=128))
    m.append(revolve([(.5, 0), (.42, .15), (.1, .25)], 10, STONE))
    return join(m)


@piece('pier_top', reach=6, ground=0)
def pier_top():
    """Branching bone under the deck: origin at the road surface, trunk leaves at z = -14."""
    m = []
    for s in (-1, 1):
        for yy in (-1, 1):
            p = bez((.35 * s, 0, -14.2), (.8 * s, .1 * yy, -8.5), (2.6 * s, .9 * yy, -4.2), (8.0 * s, 2.8 * yy, -1.45), n=16)
            t = np.linspace(0, 1, len(p))
            m.append(rib(p, curve([(0, 1.0), (.5, .7), (1, .28)])(t), curve([(0, 1.05), (.5, .75), (1, .34)])(t), up=(0, 1, 0), n=11))
    m.append(rib(np.array([(-9.4, 0, -1.55), (0, 0, -1.75), (9.4, 0, -1.55)]), 3.2, .22, up=(0, 0, 1), n=10, power=5))
    m.append(revolve([(1.62, -14.6), (1.72, -14.2), (1.62, -13.8)], 20, BRASS))
    return join(m)


@piece('pier_shaft', reach=4, ground=0, lods=(1.0, .4))
def pier_shaft():
    """One metre of trunk, scaled in Z. Top at z = 0."""
    a = np.linspace(0, TAU, sg(20, 8), endpoint=False)
    G = np.stack([np.stack([1.45 * np.cos(a), 1.2 * np.sin(a), np.full(len(a), z)], -1) for z in (-1, -.5, 0)])
    return grid(G, mat=IVORY, cv=True, flip=True)


@piece('pier_foot', reach=6, ground=0, lods=(1.0, .4))
def pier_foot():
    """Flared foot with a fender collar, sea level at z = 0."""
    return join(revolve([(4.6, -9), (4.2, -1.2), (4.2, .55), (3.9, .95), (2.8, 1.25), (2.0, 2.4), (1.6, 4.4), (1.42, 7.5)], 28, IVORY),
                revolve([(4.25, .1), (4.42, .25), (4.42, .5), (4.25, .62)], 28, BRASS))


@piece('portal', reach=10, lods=(1.0, .45), ground=.4)
def portal():
    """Conch-shaped tunnel mouth for a 21 m road: nested sickle arches with membranes, opening towards -Y. Tube radius 13.4, centre 2.6 m above the road."""
    m = []
    n = 7
    R0, zc = 13.6, 2.6
    an = np.radians(np.linspace(-38, 218, sg(48, 18) + 1))
    prev = None
    for i in range(n):
        f = i / (n - 1)
        r = R0 + 9.5 * f ** 1.35
        lift = 2.4 * f
        y = 1.0 - 19.0 * f ** .9
        lean = -7.0 * f * np.clip(np.sin(an), 0, 1) ** 1.4
        peak = 1 + .20 * f * np.clip(np.sin(an), 0, 1) ** 3
        c = np.stack([r * 1.02 * np.cos(an), y + lean, zc + lift * np.clip(np.sin(an), 0, 1) + r * np.sin(an) * peak], -1)
        t = np.linspace(-1, 1, len(an))
        k = 1 - .55 * np.abs(t) ** 4
        up = unit(np.stack([np.cos(an), 0 * an, np.sin(an)], -1))
        m.append(rib(c, (.34 + .30 * f) * k, (.8 + .75 * f) * k, up=up, n=12, sharp=.5))
        m.append(strip(c[4:-4], (.8 + .75 * f) * k[4:-4], .06, .04, up[4:-4]))
        if prev is not None:
            s = np.linspace(0, 1, 5)[:, None, None]
            g = prev[None] * (1 - s) + c[None] * s
            g = g - up[None] * (.55 * np.sin(s * PI)) * (1 + f)
            m.append(shell(g, .16, IVORY, 190, flip=False))
        prev = c
    return join(m)


@piece('ring', reach=4, ground=0, lods=(1.0, .5))
def ring():
    """Tunnel rib: ivory I-section ring, radius 13.2 round (0, 2.6), open under the road, with a light line inside."""
    an = np.radians(np.linspace(-52, 232, sg(60, 24) + 1))
    c = np.stack([13.25 * np.cos(an), 0 * an, 2.6 + 13.25 * np.sin(an)], -1)
    up = unit(np.stack([np.cos(an), 0 * an, np.sin(an)], -1))
    t = np.abs(np.linspace(-1, 1, len(an)))
    d = .34 + .5 * t ** 3
    m = [rib(c, .16, d, up=up, n=10, power=3.2), strip(c, d + .02, .045, .03, up)]
    m.append(rib(c + up * .36, .42, .07, up=up, n=8, power=4))
    return join(m)


@piece('pylon', reach=10, lods=(1.0, .4), ground=0)
def pylon():
    """Leaning needle for the downhill viaduct: 92 m tall, stands outside the deck at x = 17, bends over it."""
    m = []
    for s in (-1, 1):
        p = bez((17.5 * s, 0, -46), (23.5 * s, 0, -10), (19.0 * s, 0, 22), (4.0 * s, 0, 40), (.6 * s, 0, 62), n=40)
        t = np.linspace(0, 1, len(p))
        m.append(rib(p, curve([(0, 2.6), (.4, 1.9), (.75, 1.0), (1, .22)])(t), curve([(0, 2.2), (.4, 1.6), (.75, .95), (1, .25)])(t), up=radial(p, (0, 0, 0)), n=14, sharp=.35))
        a, b = int(len(p) * .42), int(len(p) * .97)
        m.append(strip(p[a:b], curve([(0, 2.2), (.4, 1.6), (.75, .95), (1, .25)])(t)[a:b], .10, .06, radial(p, (0, 0, 0))[a:b]))
    for z, w in ((-6, 20.5), (30, 13.2), (38, 5.0)):
        m.append(rib(np.array([(-w, 0, z), (0, 0, z + 1.0), (w, 0, z)]), .9, .5, up=(0, 0, 1), n=10))
    m.append(rib(bez((0, 0, 58), (0, 0, 66), (0, -.8, 74), n=10), np.linspace(.35, .04, len(bez((0, 0, 58), (0, 0, 66), (0, -.8, 74), n=10))), np.linspace(.35, .04, len(bez((0, 0, 58), (0, 0, 66), (0, -.8, 74), n=10))), n=8, mat=BRASS))
    return join(m)


@piece('tusk', reach=8, lods=(1.0, .4), ground=0)
def tusk():
    """Pair of tusks that frame the harbour jump."""
    m = []
    for s in (-1, 1):
        p = bez((15.5 * s, -2, -20), (21 * s, -1, -4), (24 * s, 2, 14), (15 * s, 7, 30), (9.5 * s, 11, 33), n=34)
        t = np.linspace(0, 1, len(p))
        d = curve([(0, 2.6), (.4, 2.0), (.8, .9), (1, .06)])(t)
        m.append(rib(p, curve([(0, 1.8), (.4, 1.3), (.8, .5), (1, .05)])(t), d, up=radial(p, (0, 0, 2)), n=14, sharp=.4))
        m.append(strip(p[12:-5], d[12:-5], .10, .06, radial(p, (0, 0, 2))[12:-5]))
        for f in (.34, .40, .46):
            i = int(f * (len(p) - 1))
            q = p[i:i + 2]
            m.append(rib(q, np.interp(f, t, curve([(0, 1.8), (.4, 1.3), (.8, .5), (1, .05)])(t)) * 1.06, np.interp(f, t, d) * 1.06, up=radial(q, (0, 0, 2)), n=14, sharp=.4, mat=BRASS))
    return join(m)


@piece('amphi', reach=9, lods=(1.0, .4), ground=.3)
def amphi():
    return amphi_(False)


@piece('amphi_low', reach=6, lods=(1.0, .4), ground=.3)
def amphi_low():
    """Open terrace for the sunny side: no roof, slim fins that stripe the road with shadow."""
    return amphi_(True)


def amphi_(low):
    """Amphitheatre sector: 11.25 degrees, seats from r = 78 to 101 round the Z axis, ribbed colonnade behind. Facing the centre."""
    m = []
    a = np.radians(np.linspace(-5.625, 5.625, sg(6, 3) + 1))
    prof = [(76.6, -2.5), (76.6, 1.9), (77.4, 2.1), (77.8, 1.9)]
    r, z = 78.0, 1.9
    prof += [(r, z)]
    for i in range(16):
        prof += [(r + .05, z + .42), (r + 1.25, z + .42)]
        r += 1.25
        z += .42 + .012 * i
        if i == 7:
            prof += [(r + 1.6, z)]
            r += 1.6
    prof += [(r + 4.5, z), (r + 4.5, z - .6)]
    pr = np.array(prof)
    for i in range(len(pr) - 1):
        R_, Z_ = pr[i:i + 2, 0], pr[i:i + 2, 1]
        G = np.stack([np.stack([R_[k] * np.cos(a), R_[k] * np.sin(a), np.full(len(a), Z_[k])], -1) for k in (0, 1)])
        s = grid(G, mat=STONE if abs(Z_[1] - Z_[0]) < .2 or i < 3 else IVORY, tag=0)
        m.append(s)
    top_r, top_z = r + 1.4, z
    if low:
        for dg in (-3.75, 0, 3.75):
            q = math.radians(dg)
            e = np.array([math.cos(q), math.sin(q), 0])
            P2 = bez((top_r + 4.2, 0, -3), (top_r + 5.2, 0, 4), (top_r + 4.6, 0, top_z + 3.5), (top_r + 1.2, 0, top_z + 8.6), n=18)
            p = e[None] * P2[:, :1] + np.array([0, 0, 1.]) * P2[:, 2:]
            t = np.linspace(0, 1, len(p))
            m.append(rib(p, curve([(0, .5), (.6, .26), (1, .04)])(t), curve([(0, 1.2), (.5, .7), (1, .06)])(t), up=-e, n=9, sharp=.4))
        G = np.stack([np.stack([(top_r + rr) * np.cos(a), (top_r + rr) * np.sin(a), np.full(len(a), zz)], -1) for rr, zz in ((3.2, top_z - .1), (3.2, top_z + 1.05), (3.6, top_z + 1.15), (3.6, -3))])
        m.append(grid(G, mat=IVORY, flip=False))
        return join(m)
    for k, dg in enumerate((-3.75, 0, 3.75)):
        q = math.radians(dg)
        e = np.array([math.cos(q), math.sin(q), 0])
        P2 = bez((top_r + 6, 0, -3), (top_r + 10, 0, 6), (top_r + 9.5, 0, top_z + 11), (top_r + 1.0, 0, top_z + 15.5), (top_r - 7.5, 0, top_z + 12.6), n=22)
        p = e[None] * P2[:, :1] + np.array([0, 0, 1.]) * P2[:, 2:]
        t = np.linspace(0, 1, len(p))
        up = unit(np.stack([-np.gradient(P2[:, 2]), 0 * t, np.gradient(P2[:, 0])], -1))
        up = e[None] * -up[:, :1] * -1 + np.array([0, 0, 1.]) * up[:, 2:]
        m.append(rib(p, curve([(0, .55), (.6, .3), (1, .05)])(t), curve([(0, 1.5), (.5, .95), (1, .1)])(t), up=-up, n=10, sharp=.4))
    # shade membrane between the ribs
    u = np.linspace(.42, .98, sg(8, 4) + 1)
    B = bez((top_r + 6, 0, -3), (top_r + 10, 0, 6), (top_r + 9.5, 0, top_z + 11), (top_r + 1.0, 0, top_z + 15.5), (top_r - 7.5, 0, top_z + 12.6), n=40)
    tt = np.linspace(0, 1, len(B))
    b = np.stack([np.interp(u, tt, B[:, i]) for i in range(3)], -1)
    ph = np.degrees(a) / 3.75
    sag = .55 * np.abs(np.cos(ph * PI / 2 + PI / 2)) ** .8
    G = np.stack([np.stack([b[i, 0] * np.cos(a), b[i, 0] * np.sin(a), b[i, 2] - sag * .9 + .25], -1) for i in range(len(b))])
    m.append(shell(G, .10, IVORY, 185, flip=False))
    # colonnade wall with arched dark openings
    G = np.stack([np.stack([(top_r + 3.2) * np.cos(a), (top_r + 3.2) * np.sin(a), np.full(len(a), zz)], -1) for zz in (top_z, top_z + 6.4)])
    m.append(grid(G, mat=FACADE, tag=70))
    G = np.stack([np.stack([(top_r + rr) * np.cos(a), (top_r + rr) * np.sin(a), np.full(len(a), zz)], -1) for rr, zz in ((3.4, top_z + 6.2), (1.9, top_z + 6.3), (1.7, top_z + 6.6), (1.9, top_z + 6.95), (4.4, top_z + 7.1))])
    m.append(grid(G, mat=IVORY, flip=False))
    return join(m)
