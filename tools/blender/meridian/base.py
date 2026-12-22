"""Shared modelling helpers for the Meridian Bay kit. Space: X right, Y forward, Z up, metres; uv in metres.

Every piece is a kernel.Mesh. `mat` picks a surface of the uber shader (src/tracks/meridian/arch.ts), `tag` 0..255 is a free
parameter that ends up in the vertex data (thinness for ivory, seed for facades...).
"""
import math
import os
import sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '../cars'))
import kernel as K  # noqa: E402
from kernel import Mesh, join, unit, sweep, tube, lathe, prism, box, ellipse, curve, catmull, ring_loft, rotm  # noqa: E402,F401

IVORY, TRIM, GOLD, FACADE, STONE, GREEN, BRASS, LAMP, FABRIC, WATER, STEEL, WOOD, SCREEN, DARK, SAND, HULL, BARK, LEAF, FLOWER, ROCK, CORAL, SKIN, GLASS, BANNER = range(24)
PI, TAU = math.pi, math.tau
Q = 1.0


def setq(q):
    global Q
    Q = q
    K.set_quality(q)


def sg(n, lo=2):
    """Segment count scaled by the current quality."""
    return max(lo, int(round(n * Q)))


def lerp(a, b, t):
    return a + (b - a) * t


def ss(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def grid_normals(P, cu=False, cv=False):
    def d(a, ax, c):
        if c:
            return np.roll(a, -1, ax) - np.roll(a, 1, ax)
        return np.gradient(a, axis=ax)
    return unit(np.cross(d(P, 0, cu), d(P, 1, cv)))


def grid_uv(P):
    """Arc lengths in metres along both directions, averaged so that the lines stay straight."""
    a = np.linalg.norm(np.diff(P, axis=0), axis=-1).mean(1)
    b = np.linalg.norm(np.diff(P, axis=1), axis=-1).mean(0)
    u = np.concatenate([[0], np.cumsum(b)])
    v = np.concatenate([[0], np.cumsum(a)])
    return np.stack(np.meshgrid(u, v), -1)


def grid(P, N=None, uv=None, mat=IVORY, tag=0, cu=False, cv=False, flip=False, mask=None):
    """Mesh from a (m, n, 3) grid. cu / cv: closed along the first / second axis. Normals point along dP/du x dP/dv."""
    P = np.asarray(P, float)
    m, n = P.shape[:2]
    if N is None:
        N = grid_normals(P, cu, cv)
    if uv is None:
        uv = grid_uv(P)
    if cu:
        P, N = np.concatenate([P, P[:1]]), np.concatenate([N, N[:1]])
        e = np.linalg.norm(P[-1] - P[-2], axis=-1).mean()
        uv = np.concatenate([uv, uv[-1:] + [0, e]])
        m += 1
    if cv:
        P, N = np.concatenate([P, P[:, :1]], 1), np.concatenate([N, N[:, :1]], 1)
        e = np.linalg.norm(P[:, -1] - P[:, -2], axis=-1).mean()
        uv = np.concatenate([uv, uv[:, -1:] + [e, 0]], 1)
        n += 1
    i, j = np.meshgrid(np.arange(m - 1), np.arange(n - 1), indexing='ij')
    if mask is not None:
        k = np.asarray(mask, bool)[:m - 1, :n - 1]
        i, j = i[k], j[k]
    i, j = i.ravel(), j.ravel()
    f = np.stack([i * n + j, (i + 1) * n + j, (i + 1) * n + j + 1, i * n + j + 1], 1)
    if flip:
        f, N = f[:, ::-1], -N
    f = f.ravel()
    M = Mesh(P.reshape(-1, 3), f, np.full(len(f) // 4, 4), N.reshape(-1, 3)[f], uv.reshape(-1, 2)[f], mat, tag)
    return drop_flat(M)


def drop_flat(m):
    a = np.linalg.norm(m.face_normals(), axis=1)
    return m if (a > 1e-7).all() else m.select(a > 1e-7)


def shell(P, th=0.4, mat=IVORY, tag=0, inner=None, itag=None, flip=False, cv=False, rim=True):
    """A surface with thickness: outer skin, inner skin, rims."""
    P = np.asarray(P, float)
    N = grid_normals(P, False, cv) * (-1 if flip else 1)
    t = th if np.isscalar(th) else np.asarray(th)[..., None]
    I = P - N * t
    uv = grid_uv(P)
    parts = [grid(P, N if not flip else -N, uv, mat, tag, cv=cv, flip=flip), grid(I, N if not flip else -N, uv, mat if inner is None else inner, tag if itag is None else itag, cv=cv, flip=not flip)]
    if rim:
        edges = [(P[0], I[0]), (I[-1], P[-1])]
        if not cv:
            edges += [(I[:, 0], P[:, 0]), (P[:, -1], I[:, -1])]
        for a, b in edges:
            e = grid(np.stack([a, b]), mat=mat, tag=tag, flip=not flip)
            parts.append(e)
    return join(parts)


def path_len(p):
    return np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])


def rib(path, w, d, up=None, mat=IVORY, tag=0, n=10, power=2.0, sharp=0.0, closed=False, caps=True):
    """Bone: a superellipse section swept along a path; w = half width sideways, d = half depth along `up`, both may vary.
    sharp > 0 pulls the +up side into an edge (sickle)."""
    p = np.asarray(path, float)
    k = 4 if Q < .25 else max(5, sg(n, 5))
    t = np.linspace(0, TAU, k, endpoint=False) + PI / 2
    c, s = np.cos(t), np.sin(t)
    e = 2 / power
    sx, sy = np.sign(c) * np.abs(c) ** e, np.sign(s) * np.abs(s) ** e
    if sharp:
        sx = sx * (1 - sharp * ss(0.0, 1.0, sy))
        sy = np.where(sy > 0, sy * (1 + 0.6 * sharp), sy)
    ww = np.broadcast_to(np.asarray(w, float), (len(p),))
    dd = np.broadcast_to(np.asarray(d, float), (len(p),))
    m = sweep(p, np.stack([sx, sy], -1), up=up, scale=np.stack([ww, dd], -1), mat=mat, tag=tag, closed=closed, caps=caps, mitre=False)
    L = path_len(np.vstack([p, p[:1]]) if closed else p)[-1]
    per = TAU * math.sqrt((float(np.mean(ww)) ** 2 + float(np.mean(dd)) ** 2) / 2)
    m.uv = m.uv[:, ::-1] * [per, L]
    # true normals of a tapering sweep
    return m.smooth(50) if k <= 7 else m


def bez(*pts, n=24):
    """Bezier curve through control points of any order."""
    p = np.asarray(pts, float)
    t = np.linspace(0, 1, max(3, sg(n, 4)) + 1)[:, None]
    k = len(p) - 1
    return sum(math.comb(k, i) * t ** i * (1 - t) ** (k - i) * p[i] for i in range(k + 1))


def beam(a, b, w, d=None, mat=STEEL, tag=0, r=0.02):
    """Straight bar between two points."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    d = w if d is None else d
    L = np.linalg.norm(b - a)
    m = box((0, 0, L / 2), (w, d, L), r=min(r, w * .3, d * .3), mat=mat, tag=tag) if r else simple_box((0, 0, L / 2), (w, d, L), mat, tag)
    z = (b - a) / L
    x = unit(np.cross([0, 1, 0], z)) if abs(z[1]) < .95 else np.array([1., 0, 0])
    y = np.cross(z, x)
    f = np.eye(4)
    f[:3, 0], f[:3, 1], f[:3, 2], f[:3, 3] = x, y, z, a
    return m.xf(f)


def simple_box(c, s, mat=IVORY, tag=0, uvs=True):
    """Six quads, uv in metres."""
    c, h = np.asarray(c, float), np.asarray(s, float) / 2
    parts = []
    for ax in range(3):
        for sg_ in (-1, 1):
            u, v = [(1, 2), (0, 2), (0, 1)][ax]
            q = np.zeros((4, 3))
            for i, (a, b) in enumerate([(-1, -1), (1, -1), (1, 1), (-1, 1)]):
                q[i, ax], q[i, u], q[i, v] = sg_ * h[ax], a * h[u], b * h[v]
            m = Mesh(q + c, [0, 1, 2, 3], [4], uv=np.stack([q[:, u], q[:, v]], -1), mat=mat, tag=tag)
            nrm = np.zeros(3)
            nrm[ax] = sg_
            if m.face_normals()[0] @ nrm < 0:
                m.flip()
            m.n[:] = nrm
            parts.append(m)
    return join(parts)


def box_uv(m, k=1.0):
    """uv in metres from positions, by dominant normal axis (for prisms and boxes)."""
    p, n = m.v[m.fv], np.abs(m.n)
    ax = n.argmax(1)
    m.uv = np.where((ax == 0)[:, None], p[:, [1, 2]], np.where((ax == 1)[:, None], p[:, [0, 2]], p[:, [0, 1]])) * k
    return m


def revolve(profile, n=32, mat=IVORY, tag=0, a0=0.0, a1=360.0, angle=50):
    """Revolve [(r, z)] about Z, outward normals for a profile that runs upwards; uv in metres."""
    p = np.asarray(profile, float)
    full = abs(a1 - a0) > 359.9
    k = max(6, sg(n, 6))
    th = np.radians(np.linspace(a0, a1, k + 1))
    P = np.stack([p[:, None, 0] * np.cos(th), p[:, None, 0] * np.sin(th), np.repeat(p[:, None, 1], len(th), 1)], -1)
    d = np.diff(p, axis=0)
    nr = unit(np.stack([d[:, 1], -d[:, 0]], -1))
    rows, nor, uvv = [], [], []
    L = path_len(np.column_stack([p, np.zeros(len(p))]))
    parts = []
    rm = max(0.5, float(p[:, 0].max()))
    for i in range(len(d)):
        n0 = nr[i]
        n1 = nr[i]
        if i and nr[i] @ nr[i - 1] > math.cos(math.radians(angle)):
            n0 = unit(nr[i] + nr[i - 1])
        if i < len(d) - 1 and nr[i] @ nr[i + 1] > math.cos(math.radians(angle)):
            n1 = unit(nr[i] + nr[i + 1])
        N = np.stack([np.stack([q[0] * np.cos(th), q[0] * np.sin(th), np.full(len(th), q[1])], -1) for q in (n0, n1)])
        uv = np.stack([np.stack([th * rm, np.full(len(th), L[i + a])], -1) for a in (0, 1)])
        parts.append(grid(P[i:i + 2], -N, uv, mat, tag, flip=True))
    del rows, nor, uvv, full
    return join(parts)


def rnd(seed):
    return np.random.default_rng(seed)


# ───────────────────────── greenery ─────────────────────────
def leaf_blob(c, r, seed=0, n=26, card=0.9, mat=LEAF, tag=0, squash=0.7, up=0.35):
    """A bush: leaf cluster cards scattered over an ellipsoid. uv 0..1 per card, normals point out of the blob."""
    g = rnd(seed)
    c = np.asarray(c, float)
    r = np.broadcast_to(np.asarray(r, float), (3,)) * [1, 1, squash]
    lo = .15 if Q < .25 else .3
    k = max(4, int(n * max(Q, lo)))
    s = card / math.sqrt(max(Q, lo)) ** .8
    V, N, U = [], [], []
    for i in range(k):
        z = 1 - (i + .5) / k * 1.35
        a = i * 2.399963 + g.uniform(0, .6)
        q = math.sqrt(max(0, 1 - z * z))
        d = np.array([q * math.cos(a), q * math.sin(a), z])
        p = c + d * r * g.uniform(.72, 1.0)
        t = unit(np.cross(d, g.normal(size=3)))
        b = np.cross(d, t)
        t, b = t * s * g.uniform(.8, 1.25), b * s * g.uniform(.8, 1.25)
        tilt = d * s * g.uniform(-.35, .35)
        V += [p - t - b - tilt, p + t - b - tilt, p + t + b + tilt, p - t + b + tilt]
        nn = unit(d * [1, 1, .8] + [0, 0, up])
        N += [nn] * 4
        u0, v0 = g.integers(0, 2) * .5, 0.0
        U += [(u0, v0), (u0 + .5, v0), (u0 + .5, v0 + 1), (u0, v0 + 1)]
    m = Mesh(np.array(V), np.arange(len(V)), np.full(k, 4), np.array(N), np.array(U), mat, tag)
    return m
