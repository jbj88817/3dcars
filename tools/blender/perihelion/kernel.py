"""Hard-surface modelling kernel for the station kit.

A `Part` is a soup of triangles with corner normals, uvs in metres, a material id and a free parameter. Edges are chamfered and
shaded with the normals of the big faces next to them (weighted normals), so a few triangles read as machined metal.
Modelling space is Blender's: X right, Y forward, Z up, metres. AO is ray cast with Blender's BVH and stored per vertex."""
import math, os, json, subprocess
import numpy as np
import bpy  # noqa: F401  (makes mathutils importable)
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import tessellate_polygon

HULL, GRAPH, GOLD, METAL, EMBER, WIN, BLUE, WARM, CELL, RAD, RED, GLASS, GREEN, SIGN, CROWD, ROCK, WHITE, HAZ, SOIL, SCREEN = range(20)
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../..'))
TMP = os.path.join(ROOT, 'node_modules/.cache/afterglow-perihelion'); os.makedirs(TMP, exist_ok=True)
rng = np.random.default_rng(1)


def unit(a):
    a = np.asarray(a, float); return a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-12)


class Part:
    """v positions, n normals, uv metres, m material, p parameter 0..1, t triangles, k size of the primitive each vertex came from."""
    def __init__(s, v=None, n=None, uv=None, m=0, p=0., t=None):
        c = 0 if v is None else len(v)
        s.v = np.zeros((0, 3)) if v is None else np.asarray(v, float).reshape(-1, 3); s.n = np.zeros((0, 3)) if n is None else unit(n).reshape(-1, 3)
        s.uv = np.zeros((c, 2)) if uv is None else np.asarray(uv, float).reshape(-1, 2)
        s.m = np.full(c, m, int) if np.isscalar(m) else np.asarray(m, int); s.p = np.full(c, p, float) if np.isscalar(p) else np.asarray(p, float)
        s.t = np.zeros((0, 3), int) if t is None else np.asarray(t, int).reshape(-1, 3)
        s.k = np.full(c, np.linalg.norm(np.ptp(s.v, axis=0)) if c else 0.)

    def add(s, *o):
        o = [q for q in o if q is not None and len(q.v)]
        for q in o:
            s.t = np.concatenate([s.t, q.t + len(s.v)]); s.v = np.concatenate([s.v, q.v]); s.n = np.concatenate([s.n, q.n]); s.uv = np.concatenate([s.uv, q.uv]); s.m = np.concatenate([s.m, q.m]); s.p = np.concatenate([s.p, q.p]); s.k = np.concatenate([s.k, q.k])
        return s

    def copy(s):
        q = Part(); q.v, q.n, q.uv, q.m, q.p, q.t, q.k = s.v.copy(), s.n.copy(), s.uv.copy(), s.m.copy(), s.p.copy(), s.t.copy(), s.k.copy(); return q

    def at(s, x=0, y=0, z=0): q = s.copy(); q.v += (x, y, z); return q

    def rot(s, axis, deg):
        a = math.radians(deg); c, d = math.cos(a), math.sin(a); R = {'x': [[1, 0, 0], [0, c, -d], [0, d, c]], 'y': [[c, 0, d], [0, 1, 0], [-d, 0, c]], 'z': [[c, -d, 0], [d, c, 0], [0, 0, 1]]}[axis]
        q = s.copy(); R = np.array(R).T; q.v = q.v @ R; q.n = q.n @ R; return q

    def frame(s, o, x, y, z): q = s.copy(); R = np.array([x, y, z], float); q.v = q.v @ R + np.asarray(o, float); q.n = q.n @ R; return q

    def scale(s, x, y=None, z=None):
        y = x if y is None else y; z = x if z is None else z; q = s.copy(); q.v *= (x, y, z); q.n = unit(q.n / np.array([x, y, z], float)); q.k *= (abs(x * y * z)) ** (1 / 3)
        if x * y * z < 0: q.t = q.t[:, ::-1]
        return q

    def mirror(s, ax='x'): return s.scale(*[-1 if a == ax else 1 for a in 'xyz'])

    def mat(s, m, p=None):
        q = s.copy(); q.m[:] = m
        if p is not None: q.p[:] = p
        return q


def merge(parts): return Part().add(*_flat(parts))
def _flat(a):
    for x in a:
        if isinstance(x, Part): yield x
        elif x is not None: yield from _flat(x)
def ring(part, n, axis='z', start=0., span=360.): return merge([part.rot(axis, start + span * i / n) for i in range(n)])
def row(part, n, dx=0, dy=0, dz=0): return merge([part.at(dx * i, dy * i, dz * i) for i in range(n)])


def box(x, y, z, b=None, m=HULL, p=0., taper=(1, 1), shear=0., off=(0, 0)):
    """Chamfered box centred on x, y and standing on z = 0. `taper` scales the top, `off` moves it."""
    b = min(x, y, z) * .12 if b is None else b; b = min(b, x * .45, y * .45, z * .45); v, n, t, uv, idx = [], [], [], [], {}
    o = rng.random(2) * 16
    for ax in range(3):
        for sg in (-1, 1):
            q = []
            for a in (-1, 1):
                for c in (-1, 1):
                    s = [0, 0, 0]; s[ax] = sg; s[(ax + 1) % 3] = a; s[(ax + 2) % 3] = c
                    e = [s[i] * ((x, y, z)[i] / 2 - (0 if i == ax else b)) for i in range(3)]; idx[(tuple(s), ax)] = len(v); q.append(len(v)); v.append(e); nn = [0, 0, 0]; nn[ax] = sg; n.append(nn)
                    uv.append((e[(ax + 1) % 3] if ax == 2 else (e[1] if ax == 0 else e[0]), e[2] if ax < 2 else e[1]) if ax < 2 else (e[0], e[1]))
            t += [(q[0], q[2], q[3]), (q[0], q[3], q[1])] if sg > 0 else [(q[0], q[3], q[2]), (q[0], q[1], q[3])]
    for ax in range(3):                                                                    # edges along ax
        i, j = (ax + 1) % 3, (ax + 2) % 3
        for a in (-1, 1):
            for c in (-1, 1):
                def K(e, f): s = [0, 0, 0]; s[ax] = e; s[i] = a; s[j] = c; return idx[(tuple(s), f)]
                q = (K(-1, i), K(1, i), K(1, j), K(-1, j)); t += [(q[0], q[1], q[2]), (q[0], q[2], q[3])] if a * c > 0 else [(q[0], q[2], q[1]), (q[0], q[3], q[2])]
    for a in (-1, 1):
        for c in (-1, 1):
            for d in (-1, 1): q = [idx[((a, c, d), f)] for f in range(3)]; t.append(q if a * c * d > 0 else q[::-1])
    v = np.array(v, float); h = v[:, 2] / z + .5; s = np.stack([1 + (taper[0] - 1) * h, 1 + (taper[1] - 1) * h], 1); v[:, :2] = v[:, :2] * s + np.outer(h, off); v[:, 2] += z / 2
    P = Part(v, n, np.array(uv) + o, m, p, t)
    if taper != (1, 1) or off != (0, 0):                                                    # face normals of the slanted sides
        for f in range(6): i = np.arange(f * 4, f * 4 + 4); g = unit(np.cross(v[i[2]] - v[i[0]], v[i[1]] - v[i[0]])); P.n[i] = g if g @ P.n[i[0]] > 0 else -g
    return P


def cbox(x, y, z, b=None, m=HULL, p=0.): return box(x, y, z, b, m, p).at(0, 0, -z / 2)


def lathe(prof, seg=24, m=HULL, p=0., a0=0., a1=360., crease=35., mats=None):
    """Revolve [(r, z), ...] around z. Profile runs bottom to top with the outside on the right."""
    P = np.array(prof, float); d = np.diff(P, axis=0); L = np.hypot(d[:, 0], d[:, 1]); keep = L > 1e-6; nn = np.stack([d[:, 1], -d[:, 0]], 1) / np.maximum(L, 1e-9)[:, None]
    out = Part(); A = np.radians(np.linspace(a0, a1, seg + 1)); c, s = np.cos(A), np.sin(A); cum = np.concatenate([[0], np.cumsum(L)]); rm = max(P[:, 0].max(), .01); ou = rng.random(2) * 16
    for i in range(len(P) - 1):
        if not keep[i]: continue
        na = nn[i] + nn[i - 1] if i > 0 and keep[i - 1] and nn[i] @ nn[i - 1] > math.cos(math.radians(crease)) else nn[i]; nb = nn[i] + nn[i + 1] if i < len(P) - 2 and keep[i + 1] and nn[i] @ nn[i + 1] > math.cos(math.radians(crease)) else nn[i]
        na, nb = unit(na), unit(nb); v = np.concatenate([np.stack([P[j][0] * c, P[j][0] * s, np.full(seg + 1, P[j][1])], 1) for j in (i, i + 1)]); n = np.concatenate([np.stack([q[0] * c, q[0] * s, np.full(seg + 1, q[1])], 1) for q in (na, nb)])
        flat = abs(nn[i][1]) > .8; uv = v[:, :2] + ou if flat else np.concatenate([np.stack([A * rm, np.full(seg + 1, cum[j])], 1) for j in (i, i + 1)]) + ou
        w = seg + 1; k = np.arange(seg); t = np.concatenate([np.stack([k, k + 1, k + w + 1], 1), np.stack([k, k + w + 1, k + w], 1)])
        if P[i][0] < 1e-6: t = t[seg:]; 
        elif P[i + 1][0] < 1e-6: t = t[:seg]
        out.add(Part(v, n, uv, m if mats is None else mats[i], p, t))
    out.k[:] = np.linalg.norm(np.ptp(out.v, axis=0)); return out


def cyl(r, h, seg=16, b=None, m=HULL, p=0., r2=None, cap=True):
    r2 = r if r2 is None else r2; b = min(r, r2, h) * .12 if b is None else b
    pr = [(r - b, 0), (r, b), (r2, h - b), (r2 - b, h)]
    if cap: pr = [(0, 0)] + pr + [(0, h)]
    return lathe(pr, seg, m, p, crease=50 if b > 0 else 35)


def sphere(r, seg=20, m=HULL, p=0., lo=-90, hi=90, sq=1.): a = np.radians(np.linspace(lo, hi, max(4, int(seg * (hi - lo) / 360)) + 1)); return lathe([(max(r * math.cos(q), 0), r * math.sin(q) * sq) for q in a], seg, m, p, crease=60)


def basis(d):
    d = unit(d); a = np.array([0, 0, 1.]) if abs(d[2]) < .9 else np.array([1., 0, 0]); x = unit(np.cross(a, d)); return x, np.cross(d, x), d


def rod(a, b, r=.1, seg=8, m=METAL, p=0., collar=0.):
    a, b = np.asarray(a, float), np.asarray(b, float); L = np.linalg.norm(b - a); q = lathe([(r, 0), (r, L)], seg, m, p, crease=50)
    if collar: q.add(cyl(r * 1.7, collar, seg, None, m, p), cyl(r * 1.7, collar, seg, None, m, p).at(0, 0, L - collar))
    q.k[:] = max(r * 5, .01) if collar == 0 else r * 5; return q.frame(a, *basis(b - a))


def beam(a, b, w=.4, h=None, bev=None, m=METAL, p=0., up=(0, 0, 1)):
    a, b = np.asarray(a, float), np.asarray(b, float); d = b - a; L = np.linalg.norm(d); d = d / L; u = np.asarray(up, float); u = u - d * (u @ d)
    u = unit(u) if np.linalg.norm(u) > 1e-3 else basis(d)[1]; h = w if h is None else h; q = box(w, h, L, min(w, h) * .14 if bev is None else bev, m, p); q.k[:] = max(w, h) * 5; return q.frame(a, np.cross(u, d), u, d)


def fillet(pts, r, n=4):
    pts = [np.asarray(q, float) for q in pts]; out = [pts[0]]
    for i in range(1, len(pts) - 1):
        a, b, c = pts[i - 1], pts[i], pts[i + 1]; u, v = unit(a - b), unit(c - b); k = min(r, np.linalg.norm(a - b) * .48, np.linalg.norm(c - b) * .48)
        for j in range(n + 1): t = j / n; out.append((b + u * k) * (1 - t) ** 2 + b * 2 * t * (1 - t) + (b + v * k) * t * t)
    return out + [pts[-1]]


def pipe(pts, r=.15, seg=8, m=METAL, p=0., bend=0.):
    P = np.array(fillet(pts, bend) if bend else pts, float); T = np.gradient(P, axis=0); T = unit(T); x, y, _ = basis(T[0]); A = np.linspace(0, 2 * math.pi, seg + 1); V, N, U = [], [], []; L = 0
    for i in range(len(P)):
        x = unit(x - T[i] * (x @ T[i])); y = np.cross(T[i], x); L += np.linalg.norm(P[i] - P[i - 1]) if i else 0; n = np.outer(np.cos(A), x) + np.outer(np.sin(A), y); V.append(P[i] + n * r); N.append(n); U.append(np.stack([A * r, np.full(seg + 1, L)], 1))
    w = seg + 1; t = [q for i in range(len(P) - 1) for j in range(seg) for q in ((i * w + j, i * w + j + 1, i * w + w + j + 1), (i * w + j, i * w + w + j + 1, i * w + w + j))]
    q = Part(np.concatenate(V), np.concatenate(N), np.concatenate(U), m, p, t); q.k[:] = max(r * 8, .01); return q


def plate(poly, h, b=.05, m=HULL, p=0., side=None):
    """Extrude a polygon (x, y), counter-clockwise, from z = 0 to h with a chamfer on top and bottom."""
    P = np.array(poly, float); n = len(P)
    if (np.roll(P, -1, 0)[:, 1] * P[:, 0] - np.roll(P, -1, 0)[:, 0] * P[:, 1]).sum() < 0: P = P[::-1]
    e = unit(np.roll(P, -1, 0) - P); en = np.stack([e[:, 1], -e[:, 0]], 1); pn = np.roll(en, 1, 0); bis = en + pn; I = P - bis / np.maximum((bis * en).sum(1), .25)[:, None] * b
    tri = np.array(tessellate_polygon([[Vector((q[0], q[1], 0)) for q in I]]), int); out = Part()
    for z, s in ((h, 1), (0, -1)):
        v = np.concatenate([I, np.full((n, 1), z)], 1); T = tri.copy(); a = v[T[:, 0]]; g = np.cross(v[T[:, 1]] - a, v[T[:, 2]] - a)[:, 2]; T[g * s < 0] = T[g * s < 0][:, ::-1]; out.add(Part(v, np.tile([0, 0, s], (n, 1)), I, m, p, T))
    sm = m if side is None else side
    for i in range(n):
        j = (i + 1) % n; nn = np.array([*en[i], 0]); up, dn = np.array([0, 0, 1.]), np.array([0, 0, -1.]); L = np.linalg.norm(P[j] - P[i])
        A = [(*P[i], b), (*P[j], b), (*P[j], h - b), (*P[i], h - b)]; out.add(Part(A, [nn] * 4, [(0, b), (L, b), (L, h - b), (0, h - b)], sm, p, [(0, 1, 2), (0, 2, 3)]))
        out.add(Part([(*P[i], h - b), (*P[j], h - b), (*I[j], h), (*I[i], h)], [nn, nn, up, up], None, m, p, [(0, 1, 2), (0, 2, 3)]), Part([(*I[i], 0), (*I[j], 0), (*P[j], b), (*P[i], b)], [dn, dn, nn, nn], None, m, p, [(0, 1, 2), (0, 2, 3)]))
    out.k[:] = np.linalg.norm(np.ptp(out.v, axis=0)); return out


def quad(a, b, c, d, m=HULL, p=0., uv=None):
    P = np.array([a, b, c, d], float); n = unit(np.cross(P[1] - P[0], P[3] - P[0])); w, h = np.linalg.norm(P[1] - P[0]), np.linalg.norm(P[3] - P[0]); return Part(P, [n] * 4, uv or [(0, 0), (w, 0), (w, h), (0, h)], m, p, [(0, 1, 2), (0, 2, 3)])


def windows(w, h, depth=.35, frame=.22, m=GRAPH, p=.5, mull=0, rnd=None):
    """Window band in the xz plane facing -y, standing at z = 0, centred on x: glass on the wall behind a chamfered frame."""
    o = np.floor(rng.random(2) * 40) * 3.; y = -.05; g = quad((-w / 2, y, 0), (w / 2, y, 0), (w / 2, y, h), (-w / 2, y, h), WIN, p, [(o[0], o[1]), (o[0] + w, o[1]), (o[0] + w, o[1] + h), (o[0], o[1] + h)])
    d = -depth * .45; fr = [beam((-w / 2 - frame / 2, d, -frame), (-w / 2 - frame / 2, d, h + frame), depth, frame, None, m, up=(1, 0, 0)), beam((w / 2 + frame / 2, d, -frame), (w / 2 + frame / 2, d, h + frame), depth, frame, None, m, up=(1, 0, 0)),
          beam((-w / 2 - frame, d * 1.3, -frame / 2), (w / 2 + frame, d * 1.3, -frame / 2), depth * 1.4, frame, None, m), beam((-w / 2 - frame, d * 1.1, h + frame / 2), (w / 2 + frame, d * 1.1, h + frame / 2), depth * 1.15, frame, None, m)]
    for i in range(1, mull): x = -w / 2 + w * i / mull; fr.append(beam((x, -.10, 0), (x, -.10, h), .14, .10, 0.01, m, up=(1, 0, 0)))
    g.k[:] = 99; f = merge(fr); f.k[:] = min(1.5, np.hypot(w, h) * .4); return g.add(f)


def truss(a, b, s=2., bays=6, r=.12, up=(0, 0, 1), m=METAL, seg=6, tri=False, diag=.65, chord=None, far=0):
    """Lattice girder with square (or triangular) section between two points."""
    a, b = np.asarray(a, float), np.asarray(b, float); d = unit(b - a); u = np.asarray(up, float); u = u - d * (u @ d); u = unit(u) if np.linalg.norm(u) > 1e-3 else basis(d)[1]; x = np.cross(d, u); L = np.linalg.norm(b - a)
    c = [(-.5, -.5), (.5, -.5), (.5, .5), (-.5, .5)] if not tri else [(-.5, -.4), (.5, -.4), (0, .5)]; C = [(x * q[0] + u * q[1]) * s for q in c]; n = len(C); out = [rod(a + e, b + e, chord or r * 1.5, seg, m) for e in C]
    for i in range(bays + 1):
        o = a + d * L * i / bays
        for j in range(n):
            out.append(rod(o + C[j], o + C[(j + 1) % n], r * diag, 5, m))
            if i < bays: f = a + d * L * (i + 1) / bays; out.append(rod(o + C[j if (i + j) % 2 else (j + 1) % n], f + C[(j + 1) % n if (i + j) % 2 else j], r * diag, 5, m))
    if far:                                                                                # these members survive in the far version
        for q in out[:n]: q.k[:] = far
    return merge(out)


def greeble(w, d, n=20, hmax=1.2, seed=0, mats=(HULL, GRAPH, METAL, GOLD), smin=.4, smax=3., pipes=4):
    """Machinery scattered over a w x d patch at z = 0."""
    g = np.random.default_rng(seed); out, used = [], []
    for _ in range(n * 6):
        if len(used) >= n: break
        a, b = np.exp(g.uniform(np.log(smin), np.log(smax), 2)); a, b = min(a, w * .8), min(b, d * .8); x, y = g.uniform(-w / 2 + a / 2, w / 2 - a / 2), g.uniform(-d / 2 + b / 2, d / 2 - b / 2)
        if any(abs(x - q[0]) < (a + q[2]) / 2 + .08 and abs(y - q[1]) < (b + q[3]) / 2 + .08 for q in used): continue
        used.append((x, y, a, b)); h = g.uniform(.25, 1) * hmax * min(1, .35 + min(a, b) / smax); mt = int(g.choice(mats, p=None if len(mats) != 4 else [.44, .28, .20, .08])); k = g.random()
        if k < .50: q = [box(a, b, h, .05, mt), box(a * .7, b * .7, h * .22, .04, GRAPH if mt == HULL else HULL).at(0, 0, h)]
        elif k < .64: r = min(a, b) / 2; q = [cyl(r, h, 14, .05, mt), cyl(r * .55, h * .3, 10, .03, METAL).at(0, 0, h)]
        elif k < .76: r = min(a, b) * .32; L = max(a, b); q = [cyl(r, L, 12, r * .3, mt).rot('y' if a > b else 'x', 90).at(-L / 2 if a > b else 0, 0 if a > b else L / 2, r + .15), box(a * .9, b * .9, .15, .03, GRAPH)]
        elif k < .90: c = max(2, int(a / .35)); q = [box(a, b, h * .3, .04, GRAPH)] + [box(a / c * .55, b * .86, h * .55, .02, METAL).at(-a / 2 + a * (i + .5) / c, 0, h * .3) for i in range(c)]
        else: q = [box(a, b, h * .4, .05, mt), sphere(min(a, b) * .38, 14, HULL).at(0, 0, h * .4 + min(a, b) * .2)]
        out.append(merge(q).at(x, y, 0))
    for _ in range(pipes):
        y0, z0 = g.uniform(-d / 2, d / 2), g.uniform(.15, .5); x0, x1 = sorted(g.uniform(-w / 2, w / 2, 2)); y1 = np.clip(y0 + g.uniform(-3, 3), -d / 2, d / 2); out.append(pipe([(x0, y0, 0), (x0, y0, z0), ((x0 + x1) / 2, y0, z0), ((x0 + x1) / 2, y1, z0), (x1, y1, z0), (x1, y1, 0)], g.uniform(.05, .13), 6, int(g.choice([METAL, GRAPH, GOLD])), bend=.3))
    return merge(out)


# ───────────── finishing ─────────────
def subdivide(P, L):
    """Split long edges at their middle until none is longer than L (keeps the mesh watertight)."""
    for _ in range(9):
        E = np.sort(np.concatenate([P.t[:, [0, 1]], P.t[:, [1, 2]], P.t[:, [2, 0]]]), 1); ln = np.linalg.norm(P.v[E[:, 0]] - P.v[E[:, 1]], axis=1); long = ln > L
        if not long.any(): return P
        U, inv = np.unique(E[long], axis=0, return_inverse=True); mid = np.full(len(E), -1); mid[long] = len(P.v) + inv.ravel(); a, b = U[:, 0], U[:, 1]
        P.v = np.concatenate([P.v, (P.v[a] + P.v[b]) / 2]); P.n = np.concatenate([P.n, unit(P.n[a] + P.n[b])]); P.uv = np.concatenate([P.uv, (P.uv[a] + P.uv[b]) / 2]); P.m = np.concatenate([P.m, P.m[a]]); P.p = np.concatenate([P.p, P.p[a]]); P.k = np.concatenate([P.k, P.k[a]])
        F = len(P.t); m0, m1, m2 = mid[:F], mid[F:2 * F], mid[2 * F:]; t = P.t; new = [t[(m0 < 0) & (m1 < 0) & (m2 < 0)]]
        for i in range(3):                                                                 # rotate so that the split edges come first
            r = np.roll(t, -i, 1); a_, b_, c_ = [(m0, m1, m2)[(i + q) % 3] for q in range(3)]
            s = (a_ >= 0) & (b_ < 0) & (c_ < 0); new += [np.stack([r[s, 0], a_[s], r[s, 2]], 1), np.stack([a_[s], r[s, 1], r[s, 2]], 1)]
            s = (a_ >= 0) & (b_ >= 0) & (c_ < 0); new += [np.stack([a_[s], r[s, 1], b_[s]], 1), np.stack([r[s, 0], a_[s], b_[s]], 1), np.stack([r[s, 0], b_[s], r[s, 2]], 1)]
        s = (m0 >= 0) & (m1 >= 0) & (m2 >= 0); new += [np.stack([t[s, 0], m0[s], m2[s]], 1), np.stack([m0[s], t[s, 1], m1[s]], 1), np.stack([m2[s], m1[s], t[s, 2]], 1), np.stack([m0[s], m1[s], m2[s]], 1)]
        P.t = np.concatenate(new)
    return P


def weld(P):
    key = np.concatenate([np.round(P.v * 500), np.round(P.n * 60), np.round(P.uv * 200), P.m[:, None], np.round(P.p[:, None] * 100)], 1); _, i, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
    q = Part(); q.v, q.n, q.uv, q.m, q.p, q.k = P.v[i], P.n[i], P.uv[i], P.m[i], P.p[i], P.k[i]; t = inv[P.t]; q.t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]; return q


def bake_ao(P, dist=14., rays=36, extra=None):
    """Hemisphere visibility with distance falloff, one value per vertex. `extra` = occluders that are not exported."""
    v, t = (P.v, P.t) if extra is None else (np.concatenate([P.v, extra.v]), np.concatenate([P.t, extra.t + len(P.v)])); tree = BVHTree.FromPolygons(v.tolist(), t.tolist())
    i = np.arange(rays); z = np.sqrt((i + .5) / rays); r = np.sqrt(1 - z * z); f = i * 2.399963; D = np.stack([r * np.cos(f), r * np.sin(f), z], 1); n = P.n; a = np.where(np.abs(n[:, 2:3]) < .9, [[0, 0, 1.]], [[1., 0, 0]]); X = unit(np.cross(a, n)); Y = np.cross(n, X); ao = np.zeros(len(n)); rc = tree.ray_cast
    # nudge the origin into the face so corner vertices are not buried in their neighbours
    cen = np.zeros((len(P.v), 3)); cnt = np.zeros(len(P.v)); c = P.v[P.t].mean(1)
    for q in range(3): np.add.at(cen, P.t[:, q], c); np.add.at(cnt, P.t[:, q], 1)
    cen /= np.maximum(cnt, 1)[:, None]; O = P.v + unit(cen - P.v) * np.minimum(.06, np.linalg.norm(cen - P.v, axis=1) * .3)[:, None] + n * .015
    for k in range(len(n)):
        W = D[:, :1] * X[k] + D[:, 1:2] * Y[k] + D[:, 2:] * n[k]; o = Vector(O[k]); s = 0.
        for w in W:
            h = rc(o, Vector(w), dist)[3]; s += 1. if h is None else (h / dist) ** .8 * .8
        ao[k] = s / rays
    return ao


def finish(name, P, sub=6., ao=14., lod=None, extra=None):
    """Write raw buffers for pack.mjs. `lod` = drop primitives smaller than this many metres for the far version."""
    P.p = np.clip(P.p, 0, 1); g = np.cross(P.v[P.t[:, 1]] - P.v[P.t[:, 0]], P.v[P.t[:, 2]] - P.v[P.t[:, 0]]); bad = (g * P.n[P.t].sum(1)).sum(1) < 0; P.t[bad] = P.t[bad][:, ::-1]; levels = [P] if lod is None else [P, _drop(P, lod), _drop(P, lod * 2.4, 1.2)]; meta = []; blob = b''
    for li, L in enumerate(levels):
        q = weld(subdivide(L.copy(), sub * (3.5 if li else 1))); a = bake_ao(q, ao, extra=extra); col = np.stack([a, q.m / 255., q.p, np.zeros(len(a))], 1)
        # to three.js axes: (x, z, -y)
        V = np.stack([q.v[:, 0], q.v[:, 2], -q.v[:, 1]], 1).astype('<f4'); N = np.stack([q.n[:, 0], q.n[:, 2], -q.n[:, 1]], 1).astype('<f4')
        parts = [V.tobytes(), N.tobytes(), q.uv.astype('<f4').tobytes(), (np.clip(col, 0, 1) * 255 + .5).astype(np.uint8).tobytes(), q.t.astype('<u4').tobytes()]; meta.append({'nv': len(q.v), 'nt': len(q.t), 'off': len(blob)}); blob += b''.join(parts)
    open(os.path.join(TMP, name + '.bin'), 'wb').write(blob); json.dump({'name': name, 'lods': meta}, open(os.path.join(TMP, name + '.json'), 'w')); print(f"{name:14s}", *[f"{m['nt']} tris" for m in meta], flush=True)


def _drop(P, size, lit=.5):
    keep = (P.k >= size)[P.t].all(1) | np.isin(P.m[P.t[:, 0]], (WIN, BLUE, WARM)) & (P.k >= size * lit)[P.t].all(1); q = P.copy(); q.t = P.t[keep]; u, inv = np.unique(q.t, return_inverse=True)
    q.v, q.n, q.uv, q.m, q.p, q.k = P.v[u], P.n[u], P.uv[u], P.m[u], P.p[u], P.k[u]; q.t = inv.reshape(-1, 3); return q


def pack(names, out): subprocess.check_call(['node', os.path.join(ROOT, 'tools/blender/perihelion/pack.mjs'), out] + [os.path.join(TMP, n) for n in names], cwd=ROOT)
