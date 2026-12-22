"""Mid and far architecture: terraces, towers, sails, the spire, lighthouse, villas, pavilion."""
import base as B
from base import *
from kit_road import piece


def superlobe(th, r, lobes=0, amp=0.0, ph=0.0, sq=1.0, power=2.0):
    """Plan curve: superellipse with soft lobes."""
    c, s = np.cos(th), np.sin(th)
    e = 2 / power
    k = r * (1 + amp * np.cos(lobes * th + ph))
    return np.stack([np.sign(c) * np.abs(c) ** e * k, np.sign(s) * np.abs(s) ** e * k * sq], -1)


def plan_grid(planfn, zs, k, mat, tag=0, flip=True):
    """Wall through plan curves planfn(i, th) at heights zs."""
    th = np.linspace(0, TAU, k, endpoint=False)
    G = np.stack([np.column_stack([planfn(i, th), np.full(k, z)]) for i, z in enumerate(zs)])
    return grid(G, mat=mat, tag=tag, cv=True, flip=flip)


def slab(outer, z, th=.55, lip=.16, mat=IVORY, soffit=None, inset=None, tag=0):
    """Floor slab with a rounded nose. outer: (k,2) closed plan. Top and soffit reach in by `inset`."""
    k = len(outer)
    c = outer.mean(0)
    n2 = K.inset2d(outer, 1.0) - outer
    ins = 3.2 if inset is None else inset
    rows = [(ins, 0), (.10, 0), (0, -.10), (0, -th + .16), (.28, -th), (ins, -th)]
    if B.Q < .25:  # skyline version: top, nose, soffit
        rows = [(ins, 0), (0, -.05), (.12, -th), (ins, -th)]
        G = np.stack([np.column_stack([outer + n2 * i, np.full(k, z + dz)]) for i, dz in rows])
        return join([grid(G[i:i + 2], mat=(STONE, mat, soffit or mat)[i], tag=tag, cv=True, flip=False) for i in range(3)])
    G = np.stack([np.column_stack([outer + n2 * i, np.full(k, z + dz)]) for i, dz in rows])
    m = [grid(G[i:i + 2] if i != 2 else G[2:4], mat=(STONE if i == 0 else mat if i < 4 else (soffit or mat)), tag=tag, cv=True, flip=False) for i in range(5)]
    del c, lip
    return join(m)


def cap(outer, z, mat=STONE, down=False):
    k = len(outer)
    p = np.column_stack([outer, np.full(k, z)])
    c = Mesh(np.vstack([p, [[*outer.mean(0), z]]]), np.stack([np.arange(k), (np.arange(k) + 1) % k, np.full(k, k)], 1).ravel(), np.full(k, 3), mat=mat)
    c.uv = c.v[c.fv][:, :2].copy()
    if (c.face_normals()[0, 2] < 0) != down:
        c.flip()
    c.n[:] = (0, 0, -1 if down else 1)
    return c


def hedge(path2, z, h=.8, w=.7, seed=0, dens=1.0, hang=1.4, mat=LEAF):
    """Planting along a balcony edge: small bushes and trailing curtains. path2: (n, 2) polyline."""
    g = rnd(seed)
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path2, axis=0), axis=1))])
    m = []
    tiny = B.Q < .25
    n = max(1, int(L[-1] / 2.3 * dens * (.2 if tiny else max(B.Q, .45))))
    V, N, U = [], [], []
    for i in range(n):
        s = (i + g.uniform(.2, .8)) / n * L[-1]
        p = np.array([np.interp(s, L, path2[:, 0]), np.interp(s, L, path2[:, 1])])
        q = np.array([np.interp(s + .3, L, path2[:, 0]), np.interp(s + .3, L, path2[:, 1])])
        t = unit(q - p) if np.linalg.norm(q - p) > 1e-6 else np.array([1., 0])
        o = np.array([t[1], -t[0]])
        sc = g.uniform(.7, 1.3) * (2.0 if tiny else max(B.Q, .45) ** -.6)
        for j in range(3 if B.Q > .6 else 1 if tiny else 2):
            c3 = np.array([*(p - o * g.uniform(-.1, .5)), z + h * .45 * sc])
            a = g.uniform(-.8, .8)
            d = np.array([o[0] * math.cos(a) - o[1] * math.sin(a), o[0] * math.sin(a) + o[1] * math.cos(a), .5])
            tt = unit(np.array([-d[1], d[0], g.uniform(-.3, .3)]))
            b = unit(np.cross(d, tt))
            s1 = sc * g.uniform(.55, .95) * h * 1.25
            V += [c3 - tt * s1 - b * s1, c3 + tt * s1 - b * s1, c3 + tt * s1 + b * s1, c3 - tt * s1 + b * s1]
            N += [unit(d)] * 4
            u0 = g.integers(0, 2) * .5
            U += [(u0, 0), (u0 + .5, 0), (u0 + .5, 1), (u0, 1)]
        if hang and g.random() < .62:
            hh = hang * g.uniform(.6, 1.5)
            ww = g.uniform(.7, 1.3) * (2.2 if tiny else max(B.Q, .45) ** -.5)
            c = p + o * .12
            a, b = c - t * ww, c + t * ww
            V += [(*a, z - hh), (*b, z - hh), (*(b + o * .06), z + .15), (*(a + o * .06), z + .15)]
            N += [unit([o[0], o[1], .35])] * 4
            u0 = g.integers(0, 2) * .5
            U += [(u0, 1.0), (u0 + .5, 1.0), (u0 + .5, 2.0), (u0, 2.0)]  # v 1..2 = hanging row of the atlas
    k = len(V) // 4
    m = Mesh(np.array(V), np.arange(len(V)), np.full(k, 4), np.array(N), np.array(U), mat, int(g.integers(0, 255)))
    return m


def terrace(planfn, floors, fh=3.9, back=1.9, k=72, ribs=14, seed=1, base=True, green=1.0, crown=True, shrink=None):
    """Hanging-garden building. planfn(f, th) gives the balcony outline of floor f (0..1 up the building)."""
    m = []
    far = B.Q < .25  # seen from half a kilometre and more: slab edges, recessed floors, main ribs
    th = np.linspace(0, TAU, 15 if far else sg(k, 20), endpoint=False)
    g = rnd(seed)
    outs = []
    for i in range(floors + 1):
        f = i / floors
        o = planfn(f, th)
        outs.append(o)
        z = 5.2 + (i - 1) * fh if i else .9
        if i == 0:
            m.append(plan_grid(lambda j, t: o * 1.0, (-3.0, z), len(th), STONE))
        if far:
            m.append(grid(np.stack([np.column_stack([o, np.full(len(th), a)]) for a in (z - .75, z + .5)]), mat=IVORY, tag=20, cv=True, flip=True))
            m.append(cap(o, z + .3, STONE))
        else:
            m.append(slab(o, z, th=.55 if i else .4, tag=20, inset=back + 1.2))
        if i and not far:
            m.append(cap(K.inset2d(o, 1.4), z + .02, STONE))
        if i < floors:
            zt = 5.2 + i * fh
            nxt = planfn((i + 1) / floors, th)
            gl = K.inset2d(np.minimum(np.abs(o), np.abs(nxt)) * np.sign(o), back)
            w = np.stack([np.column_stack([gl, np.full(len(th), a)]) for a in (z, zt - .55)])
            m.append(grid(w, mat=FACADE, tag=int(g.integers(30, 220)), cv=True, flip=True))
            # glass parapet with brass rail
            if i and not far:
                e = K.inset2d(o, .14)
                if B.Q > .6:
                    m.append(rib(np.column_stack([e, np.full(len(th), z + 1.05)]), .035, .035, up=(0, 0, 1), mat=BRASS, n=5, closed=True))
                m.append(grid(np.stack([np.column_stack([e, np.full(len(th), a)]) for a in (z, z + 1.05)]), mat=GLASS, cv=True, flip=True))
        if green and i:
            j0 = 0
            while j0 < len(th):
                run = int(g.integers(3, 9) * max(B.Q, .3) + 2)
                if g.random() < .62 * green:
                    seg = np.take(K.inset2d(o, .35), np.arange(j0, j0 + run + 1), axis=0, mode='wrap')
                    m.append(hedge(seg, z, seed=seed * 991 + i * 31 + j0, mat=FLOWER if g.random() < .16 else LEAF))
                j0 += run + int(g.integers(1, 4))
    # continuous ribs over all floors
    kr = max(5, int(ribs * (1 if B.Q > .6 else .6)))
    for j in range(kr):
        a = TAU * (j + .5) / kr
        t2 = np.linspace(0, 1, floors + 1)
        if far:
            keep = sorted({0, 1, *range(1, floors + 1, max(2, floors // 4)), floors})
        pts = np.array([[*planfn(f, np.array([a]))[0], 5.2 + (i - 1) * fh if i else -2.0] for i, f in enumerate(t2)])
        cen = np.array([[*planfn(f, th).mean(0), 0] for f in t2])
        out = unit((pts - cen) * [1, 1, 0])
        pts = pts + out * .28
        if far:
            pts, out = pts[keep], out[keep]
        tip = pts[-1] + np.array([0, 0, 4.2]) - out[-1] * 2.6
        pth = catmull(np.vstack([pts, tip]), max(1, sg(2, 1)))
        s = np.linspace(0, 1, len(pth))
        upv = np.repeat(out.mean(0)[None], len(pth), 0)
        m.append(rib(pth, curve([(0, .42), (.8, .24), (1, .03)])(s), curve([(0, .95), (.8, .5), (1, .05)])(s), up=upv, n=8, sharp=.35))
    if crown:
        o = K.inset2d(outs[-1], 2.6)
        zt = 5.2 + (floors - 1) * fh
        pav = K.inset2d(outs[-1], 5.2)
        m.append(grid(np.stack([np.column_stack([pav, np.full(len(th), a)]) for a in (zt, zt + 3.4)]), mat=FACADE, tag=140, cv=True, flip=True))
        dome = np.stack([np.column_stack([outs[-1].mean(0) + (o - outs[-1].mean(0)) * s_, np.full(len(th), zt + 3.3 + hh)]) for s_, hh in ((1.0, 0), (1.02, .35), (.93, .9), (.6, 1.9), (.25, 2.3), (.03, 2.35))])
        m.append(grid(dome, mat=IVORY, tag=60, cv=True, flip=True))
        m.append(cap(o, zt + 3.3, IVORY, True))
        for j in range(int(9 * (.25 if B.Q < .25 else max(B.Q, .4)))):
            i0 = int(g.integers(0, len(th)))
            p = K.inset2d(outs[-1], 1.6)[i0]
            m.append(leaf_blob((*p, zt + 1.1), (1.7, 1.7, 1.5), seed * 7 + j, 22, .75, LEAF, int(g.integers(0, 255))))
    return join(m)


@piece('terrace_a', reach=7, lods=(1.0, .4, .16), ground=.5)
def terrace_a():
    """Oval garden block, 7 floors, 46 x 30 m."""
    return terrace(lambda f, t: superlobe(t, 23 * (1 - .34 * f ** 1.4), 5, .045, f * 1.7, .66, 2.5) + [0, 3.2 * f], 7, seed=3, ribs=16)


@piece('terrace_b', reach=7, lods=(1.0, .4, .16), ground=.5)
def terrace_b():
    """Crescent block, 9 floors, 74 m wide, concave side towards -Y."""
    def plan(f, t):
        p = superlobe(t, 1.0, 0, 0, 0, 1, 2.8)
        a = p[:, 0] * (.86 - .13 * f)
        r = 46 + (8.2 - 2.6 * f) * p[:, 1] + 3.0 * f + 1.2 * np.sin(a * 9 + f * 2.2)
        return np.stack([r * np.sin(a), r * np.cos(a) * 1.0 - 46], -1) * [1, -1] * [1, -1]
    return terrace(plan, 9, seed=5, ribs=22, k=96, crown=False)


@piece('terrace_c', reach=7, lods=(1.0, .4, .16), ground=.5)
def terrace_c():
    """Twisting garden tower, 17 floors."""
    return terrace(lambda f, t: superlobe(t + 0 * f, 14.5 * (1 - .22 * f + .12 * math.sin(f * 5)), 3, .10, f * 3.0, .92, 2.2), 17, fh=3.8, back=1.6, seed=8, ribs=12, k=54, green=.8)


@piece('terrace_d', reach=7, lods=(1.0, .4, .16), ground=.5)
def terrace_d():
    """Low stepped waterfront house, 4 floors, 34 x 20 m."""
    return terrace(lambda f, t: superlobe(t, 17 * (1 - .42 * f ** 1.2), 2, .06, 1 + f, .62, 3.0) + [4.0 * f, 1.5 * f], 4, fh=4.2, seed=13, ribs=11, k=56)


def tower(h, prof, lobes, amp, twist, ribs, rk=.5, sq=1.0, k=60, rows=40, bands=0, tag=100, glass=GOLD, crown=10, seed=1, counter=False, gardens=()):
    """Skyline tower: glass body with a twisting plan, spiral ivory ribs that outgrow the roof."""
    m = []
    zs = np.linspace(0, h, sg(rows, 10) + 1)
    R = curve(prof)
    tw = math.radians(twist)
    pl = lambda z, th, extra=0.0: superlobe(th, 1.0, lobes, amp, 0, sq, 2.0) * (R(z / h) + extra)
    def at(z, th, extra=0.0):
        a = tw * (z / h)
        p = pl(z, th, extra)
        return np.stack([p[:, 0] * math.cos(a) - p[:, 1] * math.sin(a), p[:, 0] * math.sin(a) + p[:, 1] * math.cos(a)], -1)
    th = np.linspace(0, TAU, sg(k, 14), endpoint=False)
    zz = np.concatenate([[-6], zs])
    G = np.stack([np.column_stack([at(max(0, z), th, 0.0), np.full(len(th), z)]) for z in zz])
    body = grid(G, mat=glass, tag=tag, cv=True, flip=True)
    m.append(body)
    m.append(cap(at(h, th), h, STONE))
    for dir_ in ((1, -1) if counter else (1,)):
        tiny = B.Q < .25
        nr = max(4, int(round(ribs * (1 if B.Q > .6 else .55 if tiny else .7))))
        for j in range(nr):
            zp = np.concatenate([[-4], zs[::2] if tiny and not counter else zs, h + crown * np.linspace(.3 if tiny else .25, 1, 2 if tiny else 4)])
            pts = []
            for z in zp:
                q = min(1.0, max(0.0, z / h))
                e = max(0.0, (z - h) / max(1e-3, crown))
                a = TAU * j / nr + (0 if dir_ > 0 else -2 * tw * q + .2)
                p = at(min(max(z, 0), h), np.array([a]), .35 * rk + (.7 if tiny else 0) + (1.6 * e - 3.4 * e * e) * R(1.0) * .28)[0]
                pts.append((*p, z))
            pts = np.array(pts)
            out = unit(pts * [1, 1, 0])
            s = np.linspace(0, 1, len(pts))
            sc = (1 if dir_ > 0 else .55) * rk * (1.35 if tiny else 1)
            m.append(rib(pts, curve([(0, .95 * sc), (.75, .6 * sc), (1, .04)])(s), curve([(0, 1.35 * sc), (.75, .8 * sc), (1, .06)])(s), up=out, n=8, sharp=.4))
    for i in range(bands):
        z = h * (i + 1) / (bands + 1)
        o = at(z, th, .9 * rk)
        m.append(slab(o, z, th=.8, inset=1.5 * rk + .6, tag=30))
    for f in gardens:
        z = h * f
        o = at(z, th, 2.0 * rk)
        m.append(slab(o, z, th=.9, inset=2.6 * rk + .6, tag=30))
        m.append(hedge(np.vstack([K.inset2d(o, .5), K.inset2d(o, .5)[:1]]), z, h=1.7, seed=seed * 17 + int(z), dens=.8, hang=2.6))
    return join(m)


@piece('tower_a', reach=9, lods=(1.0, .35, .14), ground=0)
def tower_a():
    return tower(168, [(0, 19), (.25, 15.5), (.62, 16.5), (1, 9)], 3, .10, 110, 9, rk=1.0, gardens=(.18, .40, .63, .84), crown=16, seed=2)


@piece('tower_b', reach=9, lods=(1.0, .35, .14), ground=0)
def tower_b():
    """Slim bundle with long straight fins."""
    return tower(214, [(0, 15), (.3, 13), (.75, 12), (1, 6.5)], 6, .06, 34, 12, rk=.8, bands=9, crown=26, seed=4, tag=160)


@piece('tower_c', reach=9, lods=(1.0, .35, .14), ground=0)
def tower_c():
    """Bulb: wide shoulders, waist, lattice."""
    return tower(118, [(0, 13), (.22, 11), (.68, 19.5), (.9, 15), (1, 9)], 0, 0, 150, 10, rk=.75, counter=True, crown=9, seed=6, tag=60, gardens=(.3, .92))


@piece('tower_d', reach=9, lods=(1.0, .35, .14), ground=0)
def tower_d():
    """Broad shell slab."""
    return tower(92, [(0, 24), (.4, 22), (.8, 17), (1, 10)], 2, .04, 26, 14, rk=.8, sq=.42, bands=5, crown=8, seed=9, tag=200)


def sail(h, chord, belly, rake, flip=1, tag=100, floors=True, nrib=13):
    """Sail tower: a golden glass spinnaker held by a curved mast."""
    m = []
    u, v = np.linspace(0, 1, sg(48, 14) + 1), np.linspace(0, 1, sg(22, 8) + 1)
    mast = lambda f: np.stack([rake * (f ** 1.8) * 1.0 - 6 * np.sin(f * PI), 0 * f, h * f], -1)
    ch = lambda f: chord * np.clip(1 - f ** 1.9, 0, 1) ** .62 * (.80 + .35 * np.sin(np.clip(f * 1.4, 0, 1) * PI))
    def surf(f, q, off=0.0):
        a = mast(f)
        c = ch(f)
        d = belly * np.sin(PI * q ** .82) * (c / chord) ** .8
        w = np.radians(24 * f + 6)
        x, y = c * q, d
        return a + np.stack([x * np.cos(w) + 0 * y, (x * np.sin(w) - y - off) * flip * 1.0, 0 * x], -1)
    F, V = np.meshgrid(u, v, indexing='ij')
    front = np.stack([surf(F[i], V[i]) for i in range(len(u))])
    back = np.stack([surf(F[i], V[i], -np.minimum(8.0, ch(F[i]) * .26) * np.sin(PI * np.clip(V[i], 0, 1)) ** .6) for i in range(len(u))])
    m.append(grid(front, mat=GOLD, tag=tag, flip=flip > 0))
    m.append(grid(back, mat=GOLD, tag=tag, flip=flip < 0))
    # mast
    f = np.linspace(-.02, 1.05, sg(40, 14))
    p = mast(np.clip(f, 0, 2))
    p[:, 2] = f * h
    m.append(rib(p, np.interp(f, [0, 1.05], [2.6, .12]), np.interp(f, [0, 1.05], [3.0, .12]), up=(1, 0, 0), n=12, sharp=.3))
    # leech (free edge)
    e = surf(np.linspace(0, .995, sg(40, 14)), np.ones(sg(40, 14)))
    m.append(rib(e, np.linspace(1.0, .2, len(e)), np.linspace(1.3, .25, len(e)), up=(1, 0, 0), n=9))
    # battens wrap both skins
    for i in range(nrib):
        fi = .03 + .93 * (i / nrib) ** .94
        q = np.linspace(0, 1, sg(18, 7))
        for off, s in ((0, 1), (1, -1)):
            pp = surf(np.full(len(q), fi), q, 0 if not off else 0)
            if off:
                pp = surf(np.full(len(q), fi), q, -np.minimum(8.0, ch(np.full(len(q), fi)) * .26) * np.sin(PI * q) ** .6)
            nn = unit(np.stack([0 * q, np.full(len(q), -s * flip * 1.0), 0 * q], -1))
            m.append(rib(pp + nn * .25, .24, .85, up=nn, n=6, sharp=.3))
    return join(m)


@piece('sail_a', reach=9, lods=(1.0, .35, .14), ground=0)
def sail_a():
    return sail(196, 46, 15, 34, 1)


@piece('sail_b', reach=9, lods=(1.0, .35, .14), ground=0)
def sail_b():
    return sail(148, 38, 13, -14, -1, tag=150, nrib=10)


@piece('sail_base', reach=8, lods=(1.0, .4), ground=0)
def sail_base():
    """Island podium for the sail towers: shell terraces over a pontoon."""
    m = [revolve([(30, -8), (30, 2.4), (29.2, 3.0), (27, 3.1)], 48, STONE), revolve([(27.01, 3.1), (0, 3.4)], 48, STONE)]
    for i in range(5):
        a = i * 72 + 20
        P2 = shell_leaf(17, 11, 8.5)
        m.append(P2.move(9, 0, 3).rot('z', a))
    for i in range(12):
        a = math.radians(i * 30 + 8)
        m.append(leaf_blob((23.5 * math.cos(a), 23.5 * math.sin(a), 4.0), (2.6, 2.6, 2.0), i, 26, .95, FLOWER if i % 4 == 0 else LEAF, i * 20))
    return join(m)


def shell_leaf(L, W, H, n=9, tag=170):
    """One scalloped shell roof opening towards +X, with a glass front."""
    u, v = np.linspace(0, 1, sg(18, 8) + 1), np.linspace(-1, 1, sg(28, 10) + 1)
    U, V = np.meshgrid(u, v, indexing='ij')
    w = W * np.sin(np.clip(U, 0, 1) * PI * .56) ** .75
    hh = H * np.sin(np.clip(U, 0, 1) * PI * .62) ** .8
    sc = .05 * np.abs(np.cos(V * n * PI / 2)) ** .5
    A = V * PI / 2
    G = np.stack([-L * .35 + L * U + 2.6 * U ** 3 * np.cos(A), w * np.sin(A) * (1 - sc), hh * np.cos(A) ** .85 * (1 - sc)], -1)
    m = [shell(G, .28, IVORY, tag, flip=True)]
    fr = G[int(len(u) * .86)]
    k = len(fr)
    q = np.stack([fr * [1, .96, .95], fr * [1, .96, 0]])
    m.append(grid(q, mat=FACADE, tag=120, flip=True))
    m.append(rib(G[-1], .16, .22, up=(1, 0, 0), n=7, mat=BRASS))
    del k
    return join(m)


@piece('pavilion', reach=8, lods=(1.0, .4))
def pavilion():
    """Nautilus pavilion: four nested shells."""
    m = []
    for i, (s, a, x, y) in enumerate(((1.0, 0, 6, 0), (.80, 34, -6, 9), (.64, -38, -7, -9), (.5, 80, -16, 15))):
        m.append(shell_leaf(26 * s, 15 * s, 15 * s, 11).move(0, 0, 0).rot('z', a).move(x, y, 0))
    m.append(box_uv(revolve([(27, -1.5), (27, .25), (26.4, .4), (0, .45)], 44, STONE)))
    for i in range(14):
        a = math.radians(i * 26 + 5)
        m.append(leaf_blob((24 * math.cos(a), 24 * math.sin(a), 1.2), (2.0, 2.0, 1.6), i + 60, 24, .8, FLOWER if i % 5 == 0 else LEAF, i * 17))
    return join(m)


@piece('villa', reach=5, lods=(1.0, .4))
def villa():
    """Overwater villa: shell roof, teak deck on stilts, plunge pool. Deck at z = 0, front +X."""
    m = [shell_leaf(13, 6.4, 6.2, 9).move(-1.5, 0, .05)]
    o = superlobe(np.linspace(0, TAU, sg(36, 14), endpoint=False), 9.6, 2, .05, 0, .82, 2.8)
    m.append(slab(o, 0, th=.35, inset=8.5, mat=WOOD))
    m.append(cap(o, -.01, WOOD))
    m.append(cap(o, -.36, DARK, True))
    m.append(box((6.6, 2.2, .1), (3.6, 2.4, .3), r=.1, mat=IVORY))
    m.append(box((6.6, 2.2, .16), (3.1, 1.9, .22), r=.05, mat=WATER))
    for a in np.radians(np.arange(0, 360, 45) + 12):
        x, y = 7.2 * math.cos(a), 6.0 * math.sin(a)
        m.append(revolve([(.22, -6), (.2, -.3)], 8, IVORY).move(x, y, 0))
    for i, (x, y) in enumerate(((-6.4, 4.4), (-7, -3.6), (2.2, -6.4), (7.6, -2.6))):
        m.append(leaf_blob((x, y, .8), (1.2, 1.2, 1.1), i + 31, 20, .55, FLOWER if i == 1 else LEAF, i * 50))
    return join(m)


@piece('lighthouse', reach=6, lods=(1.0, .4), ground=.3)
def lighthouse():
    """52 m spiral lighthouse."""
    m = []
    prof = [(7.2, -6), (7.0, 1.0), (5.0, 4), (3.7, 14), (3.0, 28), (2.9, 38), (3.3, 40.5)]
    m.append(revolve(prof, 36, IVORY))
    for j in range(5):
        z = np.linspace(1.5, 41, sg(60, 24))
        r = np.interp(z, [p[1] for p in prof], [p[0] for p in prof]) + .22
        a = j * TAU / 5 + z * .115
        p = np.stack([r * np.cos(a), r * np.sin(a), z], -1)
        m.append(rib(p, .34, .5, up=unit(p * [1, 1, 0]), n=8, sharp=.5))
    m.append(revolve([(3.3, 40.4), (5.4, 41.6), (5.6, 41.9), (5.4, 42.1), (2.6, 42.1)], 36, IVORY))
    m.append(revolve([(5.3, 42.1), (5.3, 43.2)], 36, GLASS))
    m.append(revolve([(2.3, 42.1), (2.3, 46.3)], 24, GLASS))
    m.append(revolve([(.2, 42.3), (.95, 43.3), (1.15, 44.2), (.95, 45.1), (.2, 46.1)], 18, LAMP, 250))
    for j in range(10):
        a = j * TAU / 10
        d = np.array([math.cos(a), math.sin(a), 0])
        m.append(rib(bez(d * 2.55 + [0, 0, 42], d * 3.3 + [0, 0, 45.5], d * 2.2 + [0, 0, 48.2], d * .1 + [0, 0, 51.4], n=12), .10, .2, up=d, n=6))
    m.append(revolve([(2.9, 46.3), (2.7, 46.8), (1.4, 48.6), (.25, 50.4), (.06, 53.5), (0, 53.6)], 24, BRASS))
    return join(m)


@piece('spire', reach=14, lods=(1.0, .42, .16), ground=.2)
def spire():
    """The Meridian Spire: 318 m. A golden bud of glass held by twelve twisting bones, open crown. The helix road (r = 86, +25..+59 m) circles it."""
    m = []
    h = 268.0
    R = curve([(0, 34), (.06, 27), (.16, 21.5), (.34, 19), (.58, 24.5), (.74, 22.5), (.9, 14), (1, 8.0)])
    tw = math.radians(150)
    zs = np.linspace(0, h, sg(84, 22) + 1)
    k = sg(96, 24)
    th = np.linspace(0, TAU, k, endpoint=False)
    def ring_(z, th, extra=0.0):
        f = min(1.0, max(0.0, z / h))
        a = th + tw * f
        r = R(f) * (1 + .05 * np.cos(6 * th)) + extra
        return np.stack([r * np.cos(a), r * np.sin(a)], -1)
    # glass body, with recessed sky gardens
    gz = [.10, .27, .45, .66, .84]
    edges = [0.0]
    for g in gz:
        edges += [g * h - 5.5, g * h + 5.5]
    edges.append(h)
    for a, b in zip(edges[0::2], edges[1::2]):
        zz = np.linspace(a, b, max(2, int((b - a) / h * sg(84, 22))) + 1)
        m.append(grid(np.stack([np.column_stack([ring_(z, th), np.full(k, z)]) for z in zz]), mat=GOLD, tag=110, cv=True, flip=True))
    for i, g in enumerate(gz):
        z = g * h
        m.append(grid(np.stack([np.column_stack([ring_(q, th, -5.0), np.full(k, q)]) for q in (z - 5.5, z + 5.5)]), mat=FACADE, tag=150, cv=True, flip=True))
        lo, hi = ring_(z - 5.5, th, 2.6), ring_(z + 5.5, th, .6)
        m.append(slab(lo, z - 5.2, th=1.1, inset=8.2, tag=30))
        m.append(slab(hi, z + 6.1, th=1.0, inset=6.2, tag=30))
        m.append(hedge(np.vstack([K.inset2d(lo, .7), K.inset2d(lo, .7)[:1]]), z - 5.2, h=2.3, seed=i + 40, dens=.9, hang=4.0))
        g_ = rnd(i + 5)
        for j in range(int(8 * max(B.Q, .5))):
            q = K.inset2d(lo, 3.6)[int(g_.integers(0, k))]
            m.append(leaf_blob((*q, z - 2.6), (2.2, 2.2, 2.4), i * 20 + j, 24, 1.0, LEAF, int(g_.integers(0, 255))))
    # the bones
    for dir_, nr, sc in ((1, 12, 1.0), (-1, 12, .42)):
        for j in range(nr):
            zp = np.concatenate([np.linspace(-6, h, sg(90, 30)), h + 50 * np.linspace(.12, 1, sg(8, 5))])
            f = np.clip(zp / h, 0, 1)
            e = np.clip((zp - h) / 50, 0, 1)
            if dir_ < 0 and True:
                e = e * 0
                zp = np.minimum(zp, h)
            a0 = j * TAU / nr + (0 if dir_ > 0 else .26)
            a = a0 + tw * f * (1 if dir_ > 0 else -1.0) + e * .7
            tht = a - tw * f
            r = R(f) * (1 + .05 * np.cos(6 * tht)) + 1.0 * sc + e * 13.5 * (1 - e * .93)
            foot = np.exp(-np.clip(zp + 6, 0, 99) / 9.0) * 9.0 * (1 if dir_ > 0 else 0)
            r = r + foot
            p = np.stack([r * np.cos(a), r * np.sin(a), zp], -1)
            if dir_ < 0:
                keep = np.concatenate([[True], np.diff(zp) > 1e-3])
                p, f = p[keep], f[keep]
                e = e[keep]
            s = f
            w = (curve([(0, 2.1), (.2, 1.35), (.8, .95), (1, .75)])(s) * (1 - e * .93)) * sc
            d = (curve([(0, 3.0), (.2, 1.9), (.8, 1.35), (1, 1.1)])(s) * (1 - e * .93)) * sc
            m.append(rib(p, w, d, up=unit(p * [1, 1, 0]), n=12 if dir_ > 0 else 7, sharp=.45 if dir_ > 0 else 0))
    # beacon inside the crown
    m.append(revolve([(8.0, h), (8.4, h + .8), (5.4, h + 4), (1.6, h + 12), (.5, h + 26), (.05, h + 40)], 24, IVORY))
    m.append(revolve([(.2, h + 14), (1.9, h + 16.5), (2.3, h + 18.5), (1.9, h + 20.5), (.2, h + 23)], 20, LAMP, 250))
    return join(m)


@piece('spire_base', reach=12, lods=(1.0, .4), ground=0)
def spire_base():
    """Island of the spire: stepped lagoon terraces and pools."""
    m = []
    prof = [(66, -9), (65.5, 1.8), (64.6, 2.6), (60.5, 2.7), (60.2, 4.6), (59.6, 5.0), (50.5, 5.1), (50.2, 7.6), (49.6, 8.0), (31, 8.2), (2, 8.4)]
    m.append(revolve(prof, 84, STONE, angle=30))
    g = rnd(77)
    for r, z, n in ((62.5, 2.7, 26), (55, 5.1, 26), (44, 8.0, 20)):
        for i in range(n):
            a = TAU * (i + g.uniform(0, .6)) / n
            m.append(leaf_blob((r * math.cos(a), r * math.sin(a), z + 1.0), (2.6, 2.6, 2.0), int(r) * 40 + i, 24, 1.0, FLOWER if g.random() < .2 else LEAF, int(g.integers(0, 255))))
    for i in range(6):
        a0 = i * 60 + 8
        G = np.stack([np.stack([r * np.cos(np.radians(np.linspace(a0, a0 + 34, sg(12, 5)))), r * np.sin(np.radians(np.linspace(a0, a0 + 34, sg(12, 5)))), np.full(sg(12, 5), 5.16)], -1) for r in (51.5, 57.5)])
        m.append(grid(G, mat=WATER))
    return join(m)


@piece('strut', reach=6, lods=(1.0, .45), ground=0)
def strut():
    """Bone from the spire (x = 0) out to the helix deck (x = 60): fork at the road."""
    m = []
    for s in (-1, 1):
        p = bez((-4, 0, -26), (22, 0, -15), (40, 2 * s, -4), (62, 7.5 * s, -1.5), n=22)
        t = np.linspace(0, 1, len(p))
        m.append(rib(p, curve([(0, 1.5), (.6, .75), (1, .3)])(t), curve([(0, 2.1), (.6, 1.0), (1, .35)])(t), up=(0, 0, 1), n=10))
    m.append(rib(np.array([(62, -8, -1.5), (62.6, 0, -1.5), (62, 8, -1.5)]), .4, .34, up=(0, 0, 1), n=8))
    m.append(rib(np.array([(62, 0, -1.55), (84, 0, -1.9)]), 1.6, .24, up=(0, 0, 1), n=8, power=4))
    return join(m)


@piece('tide', reach=5, lods=(1.0, .4), ground=.3)
def tide():
    """Fountain sculpture in the hairpin: three interlaced ribbons, 21 m tall."""
    m = []
    for j in range(3):
        t = np.linspace(0, TAU, sg(90, 36), endpoint=False)
        a = t + j * TAU / 3
        r = 9.5 + 4.0 * np.cos(2 * t + j)
        p = np.stack([r * np.cos(a), r * np.sin(a), 11 + 8.6 * np.sin(t + j * 2.1)], -1)
        up = unit(np.stack([np.cos(a) * np.cos(t * 1.5), np.sin(a) * np.cos(t * 1.5), np.sin(t * 1.5) + .001], -1))
        m.append(rib(p, .95, .16, up=up, n=12, power=3, closed=True, mat=BRASS if j == 1 else IVORY))
    m.append(revolve([(24, -2), (24, 1.0), (23.4, 1.25), (22.8, 1.0), (22.7, .5)], 64, STONE))
    m.append(revolve([(22.7, .62), (0, .62)], 48, WATER))
    m.append(revolve([(7, .4), (6.6, 1.4), (6.0, 1.6), (5.4, 1.4), (5.4, .9), (0, .9)], 32, IVORY))
    return join(m)


@piece('garden_wall', reach=6, lods=(1.0, .4), ground=.5)
def garden_wall():
    """Canyon wall module, 18 m long, faces +X, three planted ledges and a niche; 17 m tall."""
    m = []
    y = np.linspace(-9.05, 9.05, sg(26, 8) + 1)
    z = np.concatenate([np.linspace(-6, 0, 2)[:-1], np.linspace(0, 17, sg(30, 10) + 1)])
    Y, Z = np.meshgrid(y, z, indexing='xy')
    h = np.clip(Z / 17, 0, 1)
    ledge = sum(s * ss(a - .4, a + .4, Z) for a, s in ((4.6, 2.5), (9.4, 2.5), (13.6, 2.3)))
    und = .75 * np.sin(Y / 18.1 * TAU + Z * .16) + .35 * np.cos(Y / 9.05 * TAU - Z * .35) + .25 * np.cos(Z * 1.5)
    X = -ledge + und * (.4 + .6 * h) + .5 * np.exp(-Z / 1.5)
    und0 = lambda yy: .75 * np.sin(yy / 18.1 * TAU) + .35 * np.cos(yy / 9.05 * TAU)
    del und0
    m.append(grid(np.stack([X, Y, Z], -1), mat=IVORY, tag=0, flip=True))
    m.append(grid(np.stack([np.stack([X[-1], y, 0 * y + 17], -1), np.stack([X[-1] - 9, y, 0 * y + 17.2], -1)]), mat=STONE, flip=True))
    g = rnd(12)
    for a, s in ((4.95, 1.1), (9.75, 1.25), (13.95, 1.1), (17.0, 1.7)):
        i = np.argmin(np.abs(z - a - .5))
        path = np.stack([X[i] + (1.7 if a < 17 else .2), y], -1)
        m.append(hedge(path[::-1], a, h=.86 * s, seed=int(a * 10), dens=3.0, hang=3.2, mat=LEAF))
        for j in range(3):
            yy = g.uniform(-8, 8)
            m.append(leaf_blob((np.interp(yy, y, X[i]) + 1.0, yy, a + .7), (1.2, 1.5, 1.2), int(a * 100) + j, 22, .62, FLOWER if j == 0 else LEAF, int(g.integers(0, 255))))
    m.append(strip_line(y, X[1] + .03, z[1] + .45))
    # slender ribs carry the first ledge
    for yy in np.arange(-8.05, 9, 2.3 if B.Q > .6 else 4.6):
        zz = np.linspace(-1.2, 4.4, sg(10, 4) + 1)
        i = [int(np.argmin(np.abs(z - min(q, 3.4)))) for q in zz]
        xx = np.array([np.interp(yy, y, X[k]) for k in i]) + np.interp(zz, [-1, .4, 3.0, 4.4], [.50, .28, .30, 1.05])
        m.append(rib(np.stack([xx, np.full(len(zz), yy), zz], -1), curve([(0, .30), (.35, .15), (.8, .10), (1, .02)])(np.linspace(0, 1, len(zz))), curve([(0, .55), (.35, .30), (.8, .2), (1, .03)])(np.linspace(0, 1, len(zz))), up=(1, 0, 0), n=8, sharp=.3))
    return join(m)


def strip_line(y, x, z):
    p = np.stack([x + .02, y, np.full(len(y), z)], -1)
    return rib(p, .05, .05, up=(0, 0, 1), n=5, mat=LAMP, caps=False)
