"""Things that rush past the rail: deck ribs, shade sails, spectator pods, hanging vines, louvres; and the Halo out in the bay."""
import base as B
from base import *
from kit_road import piece, strip, radial
from kit_city import hedge


def bone(p, w, d, n=9, sharp=.45, tag=0):
    """Rib in the XZ plane whose edge points against the curl."""
    up = unit(np.stack([-np.gradient(p[:, 2]), 0 * p[:, 0], np.gradient(p[:, 0])], -1))
    return rib(p, w, d, up=up, n=n, sharp=sharp, tag=tag), up


@piece('fin', reach=2, lods=(1.0, .4, .16), ground=0)
def fin():
    """Deck rib, 8.6 m: grows from the flank of the deck (x = 0), leans out and curls back over the rail (+X)."""
    p = bez((.55, 0, -1.7), (-1.9, 0, .6), (-2.1, 0, 6.2), (-.2, 0, 8.7), (2.3, 0, 8.5), n=18)
    t = np.linspace(0, 1, len(p))
    d = curve([(0, .62), (.25, .50), (.65, .30), (1, .04)])(t)
    r, up = bone(p, curve([(0, .20), (.4, .15), (1, .03)])(t), d)
    m = [r]
    a, b = int(len(p) * .25), int(len(p) * .8)
    if B.Q > .3:
        m.append(strip(p[a:b], d[a:b], .035, .025, up[a:b]))
        q = p[2:4]
        m.append(rib(q, .23, .56, up=up[2:4], mat=BRASS, n=8, sharp=.45))
    return join(m)


@piece('shade', reach=3, lods=(1.0, .4, .16), ground=0)
def shade():
    """Two tall deck ribs with a taut sail between them, 11 m along the road."""
    m = []
    P = []
    for s, h in ((-1, 1.0), (1, 1.22)):
        p = bez((.55, 5.2 * s, -1.7), (-2.4, 5.2 * s, 1.2 * h), (-2.8, 5.4 * s, 7.4 * h), (-.4, 5.5 * s, 10.4 * h), (2.6, 5.4 * s, 10.0 * h), n=18)
        t = np.linspace(0, 1, len(p))
        r, up = bone(p, curve([(0, .24), (.4, .17), (1, .035)])(t), curve([(0, .74), (.25, .58), (.65, .34), (1, .05)])(t))
        m.append(r)
        P.append(p)
    u = np.linspace(0, 1, sg(9, 3) + 1)
    v = np.linspace(0, 1, sg(10, 3) + 1)
    pick = lambda p, f: np.stack([np.interp(f, np.linspace(0, 1, len(p)), p[:, i]) for i in range(3)], -1)
    a0, a1 = pick(P[0], .36 + .60 * v), pick(P[1], .42 + .56 * v)
    U = u[:, None, None]
    G = a0[None] * (1 - U) + a1[None] * U
    sag = 4 * u * (1 - u)
    G[..., 2] -= sag[:, None] * (.55 + .9 * (1 - v))
    G[..., 0] += sag[:, None] * .55
    UV = np.stack(np.meshgrid(v, u), -1) * [0.0, 1.0] + [0, 0]
    UV[..., 1] = v[None] * .98
    m.append(grid(G, uv=UV, mat=FABRIC, tag=0))
    return join(m)


@piece('pod', reach=3, lods=(1.0, .4, .16), ground=0)
def pod():
    """Spectator balcony on the flank of the deck: half-round shell 11 x 4 m, floor at 0.35, parapet, wing roof. Opens to +X."""
    k = sg(22, 6) + 1
    a = np.linspace(-PI / 2, PI / 2, k)
    ring = lambda rx, ry, z: np.stack([-rx * np.cos(a), ry * np.sin(a), np.full(k, z)], -1)
    prof = [(.6, 1.2, -3.0), (2.6, 3.4, -1.7), (3.9, 5.2, -.35), (4.15, 5.5, .15), (4.05, 5.4, .42), (3.9, 5.25, .35), (.01, 5.0, .35)]
    m = [grid(np.stack([ring(*q) for q in prof[:6]]), mat=IVORY, tag=10, flip=True), grid(np.stack([ring(*q) for q in prof[5:]]), mat=WOOD, flip=False)]
    m.append(grid(np.stack([ring(3.88, 5.2, 1.36), ring(4.0, 5.32, 1.40), ring(3.98, 5.3, 1.48), ring(3.84, 5.16, 1.45)]), mat=BRASS, flip=False))
    m.append(grid(np.stack([ring(3.96, 5.28, -.62), ring(4.02, 5.36, -.52)]), mat=LAMP, flip=False))
    for q in np.linspace(-.42, .42, 5 if B.Q > .3 else 3) * PI:
        c, s = -3.92 * math.cos(q), 5.24 * math.sin(q)
        m.append(beam((c, s, .35), (c, s, 1.44), .06, mat=IVORY, r=0))
    # wing roof on two bones
    for s in (-1, 1):
        p = bez((-3.6, 2.7 * s, .3), (-4.9, 2.9 * s, 2.0), (-4.2, 2.6 * s, 3.9), (.6, 2.2 * s, 4.5), n=12)
        t = np.linspace(0, 1, len(p))
        m.append(bone(p, curve([(0, .15), (1, .05)])(t), curve([(0, .30), (1, .07)])(t), n=7)[0])
    u, v = np.linspace(0, 1, sg(8, 3) + 1), np.linspace(-1, 1, sg(12, 4) + 1)
    U, V = np.meshgrid(u, v, indexing='ij')
    half = 5.4 * np.sin(PI * np.clip(.14 + U * .74, 0, 1)) ** .7
    X = -4.7 + 5.6 * U
    Z = 3.75 + 1.0 * np.sin(U * 1.9) - .55 * V ** 2 + .10 * np.cos(V * 9) * (1 - U)
    m.append(shell(np.stack([X, V * half, Z], -1), .09, IVORY, 170, flip=False))
    return join(m)


@piece('vine', reach=1.5, lods=(1.0, .5), ground=0)
def vine():
    """Curtain of green that spills over a wall top, 5.4 m wide, 2 - 3 m long, hangs in front of x = 0 (+X is the open side)."""
    g = rnd(31)
    y = np.linspace(-2.7, 2.7, 8)
    path = np.stack([np.full(8, -.15), y], -1)
    m = [hedge(path[::-1], 0, h=.55, seed=4, dens=3.2, hang=3.0, mat=LEAF)]
    for j in range(5):
        yy = -2.2 + j * 1.1
        m.append(leaf_blob((.15 + g.uniform(0, .25), yy, .25 - g.uniform(0, .5)), (.7, .9, .8), 40 + j, 18, .5, FLOWER if j % 2 == 0 else LEAF, int(g.integers(0, 255))))
    return join(m)


@piece('louvre', reach=5, lods=(1.0, .4, .16), ground=0)
def louvre():
    """Pergola across the trench: two flat bones and a field of blades, 30 m wide, 7 m along the road, crown at 11.5 m above the road."""
    m = []
    n = 26
    L = []
    for s in (-1, 1):
        p = bez((-15.4, 2.6 * s, 3.2), (-13.6, 2.9 * s, 10.2), (0, 3.5 * s, 13.4), (13.6, 2.9 * s, 10.2), (15.4, 2.6 * s, 3.2), n=n)
        t = np.linspace(0, 1, len(p))
        w = curve([(0, .34), (.5, .20), (1, .34)])(t)
        d = curve([(0, .80), (.5, .42), (1, .80)])(t)
        m.append(rib(p, w, d, up=radial(p, (0, 0, 0)), n=9, sharp=.4))
        L.append(p)
        if B.Q > .3:
            m.append(strip(p[4:-4], d[4:-4], .05, .03, radial(p, (0, 0, 0))[4:-4]))
    k = 17 if B.Q > .3 else 9
    for f in np.linspace(.17, .83, k):
        a, b = [np.array([np.interp(f, np.linspace(0, 1, len(p)), p[:, i]) for i in range(3)]) for p in L]
        e = np.array([0, .75, 0])
        c = (a + b) / 2
        r = unit(c * [1, 0, 1])
        T = np.array([-r[2], 0, r[0]]) * -1
        tilt = unit(T * .82 + r * .57)
        ends = [a - e, c + r * .22, b + e]
        w = [.10, .46, .10] if B.Q > .3 else [.12, .5, .12]
        G = np.stack([np.stack([q - tilt * ww, q + tilt * ww]) for q, ww in zip(ends, w)])
        m.append(shell(G, .07, WOOD if B.Q > .9 else WOOD, 0, rim=B.Q > .3))
    return join(m)


@piece('halo', reach=20, lods=(1.0, .5), ground=0)
def halo():
    """The Halo: a leaning ring of golden glass 300 m tall that stands in the sea, gardens in its lower arc. Faces +-Y."""
    m = []
    n = sg(96, 40)
    a = np.linspace(0, TAU, n, endpoint=False)
    R = 142.0
    c = np.array([0, 0, 150.0])
    e = np.stack([np.sin(a), 0 * a, -np.cos(a)], -1)  # starts at the foot
    p = c + e * R
    fat = .5 + .5 * np.cos(a)  # 1 at the foot
    w = 9.0 + 14.0 * fat ** 1.6
    d = 9.0 + 9.0 * fat ** 1.4
    k = max(8, sg(16, 8))
    q = np.linspace(0, TAU, k, endpoint=False)
    twist = .55 * np.sin(a)
    sx, sy = np.sign(np.cos(q)) * np.abs(np.cos(q)) ** .8, np.sin(q)
    ca, sa = np.cos(twist)[:, None], np.sin(twist)[:, None]
    U, W = d[:, None] * sy[None], w[:, None] * sx[None]
    U, W = U * ca - W * sa, U * sa + W * ca
    G = p[:, None] + e[:, None] * U[..., None] + np.array([0, 1., 0]) * W[..., None]
    uv = np.stack(np.meshgrid(q * 10.5, a * R), -1)
    m.append(grid(G, uv=uv, mat=GOLD, tag=40, cu=True, cv=True, flip=False))
    # two ivory bones run round the ring
    for s in (-1, 1):
        u = s * (w * .98)
        pp = p + np.stack([0 * a, u * np.cos(twist), 0 * a], -1) + e * (u * -np.sin(twist))[:, None]
        m.append(rib(np.vstack([pp, pp[:1]]), 1.5, 2.2, up=np.vstack([e, e[:1]]), n=8))
    # sky lobbies: bands of light
    for f in (.26, .5, .74):
        i = int(f * n)
        j = [(i + o) % n for o in range(-1, 2)]
        s2 = 1.02
        H = p[j][:, None] + (G[j] - p[j][:, None]) * s2
        m.append(grid(H, mat=IVORY, tag=60, cv=True))
    # terraces at the foot
    m.append(revolve([(64, -4), (62, 3), (58, 4), (58, 4.2), (46, 4.4), (45, 9), (42, 10), (30, 10.4), (29, 15), (26, 16), (.1, 16.5)], 40, IVORY))
    for r, z, s0 in ((52, 5.5, 1), (36, 11.5, 2)):
        for i in range(18):
            q0 = i / 18 * TAU
            m.append(leaf_blob((r * math.cos(q0), r * math.sin(q0), z), (8, 8, 7), i + s0 * 50, 16, 5.0, LEAF, i * 9))
    return join(m)
