"""Mini CAD kernel for the AFTERGLOW cars.

Everything is a `Mesh`: numpy polygon soup with per-corner analytic normals that survive booleans, so cut bodies keep
the clean highlights of the surface they came from. Bodies are tensor cubic B-spline lofts skinned through named
longitudinal character lines; cuts, shut lines and unions go through Blender's Manifold solver.

Modelling space is Blender's: +Y forward, +X right, +Z up, metres. The packer converts to three.js (-Z forward).
"""
import math
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from scipy.interpolate import Akima1DInterpolator, PchipInterpolator

Q = 1.0  # tessellation quality; the build script lowers it for LODs


def set_quality(q):
    global Q
    Q = q


def unit(a, axis=-1):
    a = np.asarray(a, float)
    l = np.linalg.norm(a, axis=axis, keepdims=True)
    return a / np.where(l < 1e-12, 1, l)


# ───────────────────────── Mesh container ─────────────────────────
class Mesh:
    def __init__(self, v, fv, fs, n=None, uv=None, mat=0, tag=0):
        self.v = np.asarray(v, float).reshape(-1, 3)
        self.fv = np.asarray(fv, int).ravel()
        self.fs = np.asarray(fs, int).ravel()
        self.n = np.asarray(n, float).reshape(-1, 3) if n is not None else self.flat_normals()
        self.uv = np.asarray(uv, float).reshape(-1, 2) if uv is not None else np.zeros((len(self.fv), 2))
        F = len(self.fs)
        self.mat = np.full(F, mat, int) if np.isscalar(mat) else np.asarray(mat, int)
        self.tag = np.full(F, tag, int) if np.isscalar(tag) else np.asarray(tag, int)

    def copy(self):
        return Mesh(self.v.copy(), self.fv.copy(), self.fs.copy(), self.n.copy(), self.uv.copy(), self.mat.copy(), self.tag.copy())

    @property
    def ntris(self):
        return int((self.fs - 2).sum())

    def face_index(self):
        return np.repeat(np.arange(len(self.fs)), self.fs)

    def face_start(self):
        return np.concatenate([[0], np.cumsum(self.fs)[:-1]]) if len(self.fs) else np.zeros(0, int)

    def face_normals(self):
        """Newell normals, not normalised (length = 2*area)."""
        if not len(self.fs):
            return np.zeros((0, 3))
        st = self.face_start()
        p = self.v[self.fv]
        nxt = np.arange(len(self.fv)) + 1
        ends = st + self.fs - 1
        nxt[ends] = st
        q = p[nxt]
        c = np.cross(p, q)
        return np.add.reduceat(c, st, axis=0)

    def flat_normals(self):
        return np.repeat(unit(self.face_normals()), self.fs, axis=0)

    def flat(self):
        self.n = self.flat_normals()
        return self

    def smooth(self, angle=35):
        """Area-weighted corner normals, split above `angle` degrees."""
        fn = self.face_normals()
        fu = unit(fn)
        fi = self.face_index()
        cosA = math.cos(math.radians(angle))
        key = np.round(self.v / 1e-6).astype(np.int64)
        _, wid = np.unique(key, axis=0, return_inverse=True)
        wid = wid.ravel()[self.fv]
        order = np.argsort(wid, kind='stable')
        out = np.zeros((len(self.fv), 3))
        w = wid[order]
        cuts = np.flatnonzero(np.diff(w)) + 1
        for grp in np.split(order, cuts):
            f = fi[grp]
            U = fu[f]
            m = (U @ U.T) > cosA
            out[grp] = m @ fn[f]
        self.n = unit(out)
        return self

    def set(self, mat=None, tag=None):
        if mat is not None:
            self.mat[:] = mat
        if tag is not None:
            self.tag[:] = tag
        return self

    def select(self, mask):
        """Sub-mesh of the faces where mask is true."""
        mask = np.asarray(mask, bool)
        lm = np.repeat(mask, self.fs)
        fv = self.fv[lm]
        used, inv = np.unique(fv, return_inverse=True)
        return Mesh(self.v[used], inv, self.fs[mask], self.n[lm], self.uv[lm], self.mat[mask], self.tag[mask])

    def flip(self):
        """Reverse winding and normals."""
        st = self.face_start()
        idx = np.concatenate([np.arange(s + k - 1, s - 1, -1) for s, k in zip(st, self.fs)]) if len(st) else np.zeros(0, int)
        self.fv, self.n, self.uv = self.fv[idx], -self.n[idx], self.uv[idx]
        return self

    def xf(self, m):
        """Affine 4x4 (or 3x3)."""
        m = np.asarray(m, float)
        if m.shape == (3, 3):
            r, t = m, np.zeros(3)
        else:
            r, t = m[:3, :3], m[:3, 3]
        o = self.copy()
        o.v = o.v @ r.T + t
        o.n = unit(o.n @ np.linalg.inv(r))
        if np.linalg.det(r) < 0:
            n = o.n.copy()
            o.n = -n
            o.flip()
        return o

    def move(self, x=0, y=0, z=0):
        o = self.copy()
        o.v = o.v + np.array([x, y, z], float)
        return o

    def rot(self, axis, deg, about=(0, 0, 0)):
        c = np.asarray(about, float)
        r = rotm(axis, deg)
        o = self.copy()
        o.v = (o.v - c) @ r.T + c
        o.n = o.n @ r.T
        return o

    def scale(self, sx, sy=None, sz=None, about=(0, 0, 0)):
        sy = sx if sy is None else sy
        sz = sx if sz is None else sz
        c = np.asarray(about, float)
        m = np.eye(4)
        m[0, 0], m[1, 1], m[2, 2] = sx, sy, sz
        m[:3, 3] = c - np.array([sx, sy, sz]) * c
        return self.xf(m)

    def mirrored(self):
        return self.scale(-1, 1, 1)

    def sym(self):
        """Self plus its mirror image."""
        return join(self, self.mirrored())

    def weld(self, eps=1e-5):
        key = np.round(self.v / eps).astype(np.int64)
        _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
        inv = inv.ravel()
        fv = inv[self.fv]
        # drop repeated corners, then degenerate faces
        st = self.face_start()
        ends = st + self.fs - 1
        prv = np.arange(len(fv)) - 1
        prv[st] = ends
        keep = fv != fv[prv]
        fi = self.face_index()
        cnt = np.bincount(fi[keep], minlength=len(self.fs))
        good = cnt >= 3
        keep &= good[fi]
        return Mesh(self.v[first], fv[keep], cnt[good], self.n[keep], self.uv[keep], self.mat[good], self.tag[good])

    def bounds(self):
        return self.v.min(0), self.v.max(0)

    def tris(self):
        """Fan/ear triangulation: (T,3) corner indices and face index."""
        if len(self.fs) and self.fs.max() <= 4:
            st = self.face_start()
            t3 = st[self.fs == 3]
            q = st[self.fs == 4]
            # split quads on the shorter diagonal
            a, b, c, d = (self.v[self.fv[q + i]] for i in range(4)) if len(q) else (np.zeros((0, 3)),) * 4
            s = np.linalg.norm(a - c, axis=1) <= np.linalg.norm(b - d, axis=1)
            q1, q2 = q[s], q[~s]
            T = np.concatenate([
                np.stack([t3, t3 + 1, t3 + 2], 1),
                np.stack([q1, q1 + 1, q1 + 2], 1), np.stack([q1, q1 + 2, q1 + 3], 1),
                np.stack([q2, q2 + 1, q2 + 3], 1), np.stack([q2 + 1, q2 + 2, q2 + 3], 1)])
            return T, self.face_index()[T[:, 0]]
        ob = to_blender(self)
        me = ob.data
        me.calc_loop_triangles()
        T = np.zeros(len(me.loop_triangles) * 3, np.int32)
        me.loop_triangles.foreach_get('loops', T)
        F = np.zeros(len(me.loop_triangles), np.int32)
        me.loop_triangles.foreach_get('polygon_index', F)
        kill(ob)
        return T.reshape(-1, 3).astype(int), F.astype(int)

    def bvh(self):
        T, _ = self.tris()
        idx = self.fv[T]
        return BVHTree.FromPolygons([tuple(p) for p in self.v], [tuple(int(j) for j in t) for t in idx], all_triangles=True)


def rotm(axis, deg):
    a = math.radians(deg)
    if isinstance(axis, str):
        axis = {'x': (1, 0, 0), 'y': (0, 1, 0), 'z': (0, 0, 1)}[axis]
    x, y, z = unit(np.asarray(axis, float))
    c, s = math.cos(a), math.sin(a)
    C = 1 - c
    return np.array([[c + x * x * C, x * y * C - z * s, x * z * C + y * s],
                     [y * x * C + z * s, c + y * y * C, y * z * C - x * s],
                     [z * x * C - y * s, z * y * C + x * s, c + z * z * C]])


def frame(origin, x=None, y=None, z=None):
    """4x4 with given axes; the missing one is completed."""
    m = np.eye(4)
    if z is None:
        x, y = unit(x), unit(np.asarray(y, float))
        z = unit(np.cross(x, y))
        y = np.cross(z, x)
    elif x is None:
        y, z = unit(y), unit(z)
        x = unit(np.cross(y, z))
        z = np.cross(x, y)
    else:
        x, z = unit(x), unit(z)
        y = unit(np.cross(z, x))
        x = np.cross(y, z)
    m[:3, 0], m[:3, 1], m[:3, 2], m[:3, 3] = x, y, z, origin
    return m


def join(*ms):
    ms = [m for m in flatten(ms) if m is not None and len(m.fs)]
    if not ms:
        return Mesh(np.zeros((0, 3)), [], [], np.zeros((0, 3)))
    off = np.cumsum([0] + [len(m.v) for m in ms[:-1]])
    return Mesh(np.concatenate([m.v for m in ms]), np.concatenate([m.fv + o for m, o in zip(ms, off)]),
                np.concatenate([m.fs for m in ms]), np.concatenate([m.n for m in ms]), np.concatenate([m.uv for m in ms]),
                np.concatenate([m.mat for m in ms]), np.concatenate([m.tag for m in ms]))


def flatten(x):
    for i in x:
        if isinstance(i, (list, tuple)):
            yield from flatten(i)
        else:
            yield i


# ───────────────────────── Blender bridge ─────────────────────────
def to_blender(m, name='tmp'):
    me = bpy.data.meshes.new(name)
    F, L = len(m.fs), len(m.fv)
    me.vertices.add(len(m.v))
    me.vertices.foreach_set('co', m.v.astype(np.float32).ravel())
    me.loops.add(L)
    me.loops.foreach_set('vertex_index', m.fv.astype(np.int32))
    me.polygons.add(F)
    me.polygons.foreach_set('loop_start', m.face_start().astype(np.int32))
    me.update(calc_edges=True)
    a = me.attributes.new('N0', 'FLOAT_VECTOR', 'CORNER')
    a.data.foreach_set('vector', m.n.astype(np.float32).ravel())
    a = me.attributes.new('U0', 'FLOAT_VECTOR', 'CORNER')
    a.data.foreach_set('vector', np.column_stack([m.uv, np.zeros(L)]).astype(np.float32).ravel())
    for k, arr in (('mt', m.mat), ('tg', m.tag)):
        a = me.attributes.new(k, 'INT', 'FACE')
        a.data.foreach_set('value', arr.astype(np.int32))
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def kill(ob):
    me = ob.data
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(me)


def from_blender_mesh(me):
    V, L, F = len(me.vertices), len(me.loops), len(me.polygons)
    v = np.zeros(V * 3, np.float32); me.vertices.foreach_get('co', v)
    fv = np.zeros(L, np.int32); me.loops.foreach_get('vertex_index', fv)
    fs = np.zeros(F, np.int32); me.polygons.foreach_get('loop_total', fs)
    n = np.zeros(L * 3, np.float32); me.attributes['N0'].data.foreach_get('vector', n)
    u = np.zeros(L * 3, np.float32); me.attributes['U0'].data.foreach_get('vector', u)
    mt = np.zeros(F, np.int32); me.attributes['mt'].data.foreach_get('value', mt)
    tg = np.zeros(F, np.int32); me.attributes['tg'].data.foreach_get('value', tg)
    return Mesh(v.reshape(-1, 3), fv, fs, unit(n.reshape(-1, 3)), u.reshape(-1, 3)[:, :2], mt, tg)


_B = 1 << 20
FALLBACK = False      # retry with the exact solver when the fast one refuses its inputs (cars built since selkie)


def boolean(a, b, op='DIFFERENCE', solver='MANIFOLD', mat=None, tag=None):
    """a op b. Faces that come from b keep b's material (or `mat`) and tag; normals are flipped for a difference."""
    b = b.copy()
    if mat is not None:
        b.mat[:] = mat
    if tag is not None:
        b.tag[:] = tag
    b.tag = b.tag + _B
    oa, ob = to_blender(a, 'a'), to_blender(b, 'b')
    md = oa.modifiers.new('b', 'BOOLEAN')
    md.solver, md.object, md.operation = solver, ob, op
    dg = bpy.context.evaluated_depsgraph_get()
    e = oa.evaluated_get(dg)
    me = e.to_mesh()
    r = from_blender_mesh(me)
    e.to_mesh_clear()
    kill(oa); kill(ob)
    if len(r.fs) == 0 and solver == 'MANIFOLD':
        return boolean(a, b, op, 'EXACT')
    if FALLBACK and solver == 'MANIFOLD' and len(r.fs) == len(a.fs) and not (r.tag >= _B).any():
        b.tag = b.tag - _B
        return boolean(a, b, op, 'EXACT')
    fb = r.tag >= _B
    r.tag[fb] -= _B
    if op == 'DIFFERENCE':
        r.n[np.repeat(fb, r.fs)] *= -1
    r._from_b = fb
    return r


def cut(a, b, mat=None, tag=None):
    return boolean(a, b, 'DIFFERENCE', mat=mat, tag=tag)


def union(a, *bs):
    for b in bs:
        a = boolean(a, b, 'UNION')
    return a


def intersect(a, b, **k):
    return boolean(a, b, 'INTERSECT', **k)


def skin_patch(body, cutter, inset=0.0):
    """The piece of `body` surface that lies inside `cutter`: a perfectly flush cover (lens, glass, mesh, sub-panel)."""
    r = boolean(body, cutter, 'INTERSECT')
    p = r.select(~r._from_b)
    if inset:
        vn = vertex_normals(p)
        p.v = p.v - vn * inset
    return p


def vertex_normals(m):
    vn = np.zeros_like(m.v)
    np.add.at(vn, m.fv, m.n)
    return unit(vn)


def solidify(p, t):
    """Give an open patch thickness `t` inwards."""
    vn = vertex_normals(p)
    inner = p.copy()
    inner.v = inner.v - vn * t
    inner.flip()
    rims = []
    for loop in boundary_loops(p):
        k = len(loop)
        a = p.v[loop]
        b = inner.v[loop]
        n = k
        v = np.concatenate([a, b])
        i = np.arange(n)
        j = (i + 1) % n
        rims.append(Mesh(v, np.stack([j, i, i + n, j + n], 1), np.full(n, 4), mat=p.mat[0], tag=p.tag[0]).smooth(40))
    return join(p, inner, rims)


# ───────────────────────── Edge loops ─────────────────────────
def _chain(edges):
    """Directed edges [(a,b)] to vertex loops."""
    nxt = {}
    for a, b in edges:
        nxt.setdefault(int(a), []).append(int(b))
    loops = []
    while nxt:
        s = next(iter(nxt))
        loop = [s]
        c = s
        while True:
            ns = nxt.get(c)
            if not ns:
                break
            d = ns.pop()
            if not ns:
                del nxt[c]
            if d == s:
                loop.append(None)
                break
            loop.append(d)
            c = d
        loops.append(loop)
    return loops


def boundary_loops(m, sel=None):
    """Closed vertex loops around the open boundary of m (or of the face selection `sel`)."""
    mm = m
    st = m.face_start()
    ends = st + m.fs - 1
    nxt = np.arange(len(m.fv)) + 1
    nxt[ends] = st
    a, b = m.fv, m.fv[nxt]
    if sel is not None:
        lm = np.repeat(np.asarray(sel, bool), m.fs)
        a, b = a[lm], b[lm]
    V = len(m.v) + 1
    k = a * V + b
    r = b * V + a
    open_ = ~np.isin(k, r)
    loops = _chain(np.stack([a[open_], b[open_]], 1))
    return [l[:-1] for l in loops if l[-1] is None and len(l) > 3]


def cut_loops(m, tag):
    """Polylines (points, outward normals) where faces with `tag` meet everything else."""
    out = []
    sel = m.tag == tag
    if not sel.any():
        return out
    vn = np.zeros_like(m.v)
    lm = np.repeat(~sel, m.fs)
    np.add.at(vn, m.fv[lm], m.n[lm])
    vn = unit(vn)
    for l in boundary_loops(m, sel):
        out.append((m.v[l], vn[l]))
    return out


def resample(p, step, closed=True, extra=None, corner=28):
    """Even arc-length resampling that keeps corners sharper than `corner` degrees."""
    p = np.asarray(p, float)
    n = len(p)
    q = np.vstack([p, p[:1]]) if closed else p
    seg = np.linalg.norm(np.diff(q, axis=0), axis=1)
    ok = np.concatenate([[True], seg > 1e-6])
    if closed:
        ok[-1] = True
    q = q[ok]
    ex = None
    if extra is not None:
        ex = (np.vstack([extra, extra[:1]]) if closed else np.asarray(extra))[ok]
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))])
    L = s[-1]
    # corner detection with a window so that short boolean segments do not count as corners
    w = step * 0.6
    keep = [0.0, L]
    ts = np.linspace(0, L, max(8, int(L / (step * 0.25))) + 1)
    P = lambda t: np.stack([np.interp(t % L if closed else np.clip(t, 0, L), s, q[:, i]) for i in range(q.shape[1])], -1)
    a, b, c = P(ts - w), P(ts), P(ts + w)
    d1, d2 = unit(b - a), unit(c - b)
    ang = np.degrees(np.arccos(np.clip((d1 * d2).sum(-1), -1, 1)))
    for i in range(1, len(ts) - 1):
        if ang[i] > corner and ang[i] >= ang[i - 1] and ang[i] >= ang[i + 1]:
            j = np.argmin(np.abs(s - ts[i]))
            keep.append(s[j])
    keep = sorted(set(np.round(keep, 6)))
    out = []
    for a0, b0 in zip(keep[:-1], keep[1:]):
        k = max(1, int(math.ceil((b0 - a0) / step)))
        out.append(np.linspace(a0, b0, k, endpoint=False))
    t = np.concatenate(out + ([] if closed else [np.array([L])]))
    r = np.stack([np.interp(t, s, q[:, i]) for i in range(q.shape[1])], -1)
    if ex is not None:
        e = np.stack([np.interp(t, s, ex[:, i]) for i in range(ex.shape[1])], -1)
        return r, unit(e)
    return r


# ───────────────────────── Interpolation helpers ─────────────────────────
def curve(keys, kind='akima'):
    """1D interpolator through [(t, value), ...]; clamps outside."""
    k = np.array(sorted(keys, key=lambda a: a[0]), float)
    if len(k) == 1:
        return lambda t: np.full(np.shape(t), k[0, 1]) if np.ndim(t) else k[0, 1]
    if len(k) == 2:
        return lambda t: np.interp(t, k[:, 0], k[:, 1])
    f = PchipInterpolator(k[:, 0], k[:, 1]) if kind == 'pchip' else Akima1DInterpolator(k[:, 0], k[:, 1], method='makima')
    return lambda t: f(np.clip(t, k[0, 0], k[-1, 0]))


def catmull(pts, n=8, closed=False):
    """Smooth curve through points (centripetal-ish via cubic on chord length)."""
    p = np.asarray(pts, float)
    if closed:
        p = np.vstack([p[-2:], p, p[:3]])
    d = np.concatenate([[0], np.cumsum(np.maximum(np.linalg.norm(np.diff(p, axis=0), axis=1), 1e-9) ** 0.5)])
    from scipy.interpolate import CubicSpline
    f = CubicSpline(d, p, axis=0, bc_type='natural')
    lo, hi = (2, len(p) - 3) if closed else (0, len(p) - 1)
    out = []
    for i in range(lo, hi):
        out.append(f(np.linspace(d[i], d[i + 1], n, endpoint=False)))
    if not closed:
        out.append(f(d[hi:hi + 1]))
    return np.concatenate(out)


def smoothstep(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * t * (t * (t * 6 - 15) + 10)


# ───────────────────────── B-spline lofts ─────────────────────────
def _basis(t, n, pad):
    """Uniform cubic B-spline weights for n control points extended by `pad` phantoms each side."""
    t = np.asarray(t, float)
    i = np.clip(np.floor(t).astype(int), 1 - pad, n - 2 + pad - 1)
    f = t - i
    w = np.stack([(1 - f) ** 3, 3 * f ** 3 - 6 * f ** 2 + 4, -3 * f ** 3 + 3 * f ** 2 + 3 * f + 1, f ** 3], -1) / 6
    W = np.zeros((len(t), n + 2 * pad))
    r = np.arange(len(t))
    for k in range(4):
        np.add.at(W, (r, i - 1 + k + pad), w[:, k])
    return W


PAD = 3


def fair(t, y, passes=3):
    """Taubin fairing on an uneven grid: takes the ripple out of a character line without flattening it. Ends stay put."""
    y = np.array(y, float)
    if np.ndim(y) == 0 or len(y) < 5:
        return y
    a = np.abs(np.diff(t))
    w0 = a[1:] / (a[1:] + a[:-1])
    for _ in range(passes):
        for lam in (0.5, -0.53):
            d = w0 * y[:-2] + (1 - w0) * y[2:] - y[1:-1]
            y[1:-1] += lam * d
    return y


class Loft:
    """Body skinned through named half-lines running from the top centre round to the bottom centre.

    lines: list of dicts
      name  str
      x, z  [(y, value), ...]    where the line runs
      dy    [(y, value), ...]    optional shift along the car (sweeps the nose/tail in plan view)
      soft  None | number | keys 0.03 = crisp edge .. 1 = fully soft; None = a plain, very soft control line
    stations: y values of the control rings, front to back or back to front.
    deform: optional f(P (...,3)) -> P applied after the spline (bulges, arch flares).
    """

    def __init__(self, lines, stations, deform=None, fillet=(0.02, 0.02), fairing=3):
        self.lines = lines
        Y = np.asarray(sorted(stations, reverse=True), float)
        rings = []
        for L in lines:
            x, z = fair(Y, curve(L['x'])(Y), fairing), fair(Y, curve(L['z'])(Y), fairing)
            dy = fair(Y, curve(L['dy'])(Y), fairing) if 'dy' in L else 0
            rings.append(np.stack([x, Y + dy, z], -1))
        R = np.stack(rings, 1)  # (stations, lines, 3)
        R[:, 0, 0] = 0
        R[:, -1, 0] = 0
        # expand crease lines
        cols, self.uline = [], []
        n = len(lines)
        for i, L in enumerate(lines):
            s = L.get('soft')
            if s is None or i in (0, n - 1):
                self.uline.append(len(cols))
                cols.append(R[:, i])
                continue
            k = (curve(s)(Y) if isinstance(s, (list, tuple)) else np.full(len(Y), float(s)))[:, None] * 0.45
            cols.append(R[:, i] + (R[:, i - 1] - R[:, i]) * k)
            self.uline.append(len(cols))
            cols.append(R[:, i])
            cols.append(R[:, i] + (R[:, i + 1] - R[:, i]) * k)
        net = np.stack(cols, 1)
        # rounded ends: inset copies of the end ring
        for end, r in ((0, fillet[0]), (-1, fillet[1])):
            if not r:
                continue
            ring = net[end].copy()
            sgn = 1 if end == 0 else -1
            nrm = self._ring_normals(ring)
            extra = []
            for f in (0.30, 0.62, 0.90, 1.0):
                a = math.asin(min(1, f))
                extra.append(ring - nrm * r * (1 - math.cos(a)) * 1.0 + np.array([0, sgn * r * f, 0]))
            extra.append(ring - nrm * r * 1.25 + np.array([0, sgn * r * 1.0, 0]))
            for e in extra:
                e[0, 0] = e[-1, 0] = 0
                e[:, 0] = np.maximum(e[:, 0], 0)
            net = np.concatenate([np.array(extra[::-1]), net]) if end == 0 else np.concatenate([net, np.array(extra)])
        self.net = net
        self.deform = deform
        self.nv, self.nu = net.shape[:2]
        mir = lambda c: c * np.array([-1, 1, 1])
        e = np.concatenate([mir(net[:, PAD:0:-1]), net, mir(net[:, -2:-2 - PAD:-1])], 1)
        top = np.stack([2 * e[0] - e[k] for k in range(PAD, 0, -1)])
        bot = np.stack([2 * e[-1] - e[-1 - k] for k in range(1, PAD + 1)])
        self.ext = np.concatenate([top, e, bot])

    @staticmethod
    def _ring_normals(ring):
        p = ring[:, [0, 2]]
        ext = np.vstack([p[1] * [-1, 1], p, p[-2] * [-1, 1]])
        t = unit(ext[2:] - ext[:-2])
        n = np.stack([-t[:, 1], t[:, 0]], -1)  # going down the right side: outward = (+x)
        c = p.mean(0) * [0, 1]
        if ((p - c) * n).sum() < 0:
            n = -n
        return np.stack([n[:, 0], np.zeros(len(n)), n[:, 1]], -1)

    def section(self, y, n=90):
        """Half cross-section [(x, z)] from top centre to bottom centre at (about) y."""
        v = np.linspace(0, self.nv - 1, 400)
        yy = self.raw(np.array([self.nu * .5]), v)[:, 0, 1]
        vi = v[np.argmin(np.abs(yy - y))]
        P = self.raw(np.linspace(0, self.nu - 1, n), np.array([vi]))[0]
        return P[:, [0, 2]]

    def raw(self, u, v):
        P = np.einsum('ai,ijk,bj->abk', _basis(v, self.nv, PAD), self.ext, _basis(u, self.nu, PAD), optimize=True)
        return self.deform(P) if self.deform is not None else P

    def eval(self, u, v):
        e = 1e-4
        P = self.raw(u, v)
        du = self.raw(np.asarray(u) + e, v) - self.raw(np.asarray(u) - e, v)
        dv = self.raw(u, np.asarray(v) + e) - self.raw(u, np.asarray(v) - e)
        N = unit(np.cross(dv, du))
        return P, N

    def _samples(self, axis, ang, length, cap=10):
        n = self.nu if axis == 'u' else self.nv
        k = 4
        t = np.linspace(0, n - 1, (n - 1) * k + 1)
        other = np.linspace(0, (self.nv if axis == 'u' else self.nu) - 1, 60)
        P = self.raw(t, other) if axis == 'u' else self.raw(other, t).transpose(1, 0, 2)
        d = np.diff(P, axis=1)
        L = np.linalg.norm(d, axis=-1)
        T = d / np.maximum(L, 1e-9)[..., None]
        A = np.degrees(np.arccos(np.clip((T[:, 1:] * T[:, :-1]).sum(-1), -1, 1)))
        A = np.where((L[:, 1:] < 1e-5) | (L[:, :-1] < 1e-5), 0, A)
        out = [0.0]
        for i in range(n - 1):
            a = A[:, max(0, i * k - 1):i * k + k].sum(1)
            l = L[:, i * k:i * k + k].sum(1)
            m = int(np.clip(math.ceil(max(np.percentile(a, 92) / ang, l.max() / length)), 1, cap))
            out += list(i + np.arange(1, m + 1) / m)
        return np.array(out)

    def mesh(self, mat=0, tag=0, ang=8.0, length=0.065):
        q = max(Q, 0.12)
        u = self._samples('u', ang / q, length / q)
        v = self._samples('v', ang / q, length / q)
        P, N = self.eval(u, v)
        P[:, 0, 0] = 0
        P[:, -1, 0] = 0
        N[:, 0, 0] = N[:, -1, 0] = 0
        N = unit(N)
        un = np.interp(u, self.uline, np.linspace(0, 1, len(self.uline)))
        y = P[..., 1]
        nv, nu = P.shape[:2]
        i, j = np.meshgrid(np.arange(nv - 1), np.arange(nu - 1), indexing='ij')
        i, j = i.ravel(), j.ravel()
        ida = lambda a, b: a * nu + b
        f = np.stack([ida(i, j), ida(i, j + 1), ida(i + 1, j + 1), ida(i + 1, j)], 1)
        uvv = np.stack([np.broadcast_to(un, (nv, nu)), y], -1).reshape(-1, 2)
        half = Mesh(P.reshape(-1, 3), f.ravel(), np.full(len(f), 4), N.reshape(-1, 3)[f.ravel()], uvv[f.ravel()], mat, tag)
        fn = half.face_normals()
        if (fn * half.n[::4]).sum() < 0:
            half.fv = half.fv.reshape(-1, 4)[:, ::-1].ravel()
            half.n = half.n.reshape(-1, 4, 3)[:, ::-1].reshape(-1, 3)
            half.uv = half.uv.reshape(-1, 4, 2)[:, ::-1].reshape(-1, 2)
        body = join(half, half.mirrored())
        # end caps
        caps = []
        g = half.fv.reshape(-1, 4)
        g = np.concatenate([g[:nu - 1], g[-(nu - 1):]])
        kv = [tuple(a) for a in np.round(half.v * 5e5).astype(np.int64)]
        edges = {(kv[a], kv[b]) for f4 in g for a, b in zip(f4, np.roll(f4, -1))}
        for row, sgn in ((P[0], 1), (P[-1], -1)):
            r = np.vstack([row, (row * [-1, 1, 1])[-2:0:-1]])
            idx = np.arange(len(r))
            c = Mesh(r, idx, [len(r)], mat=mat, tag=tag)
            # a cap must run against the edge it closes; its own normal says little once the nose is swept in plan
            q = lambda a: tuple(np.round(a * 5e5).astype(np.int64))
            if (q(r[1]), q(r[2])) in edges:
                c = Mesh(r, idx[::-1], [len(r)], mat=mat, tag=tag)
            c.n[:] = [0, sgn, 0]
            c.uv[:] = np.stack([np.interp(r[idx, 2], [row[:, 2].min(), row[:, 2].max()], [1, 0]), r[:, 1]], -1)
            caps.append(c)
        return join(body, caps).weld(2e-6)


def halfspace(axis, a, b, size=4.0):
    """Big box spanning a..b on one axis."""
    i = 'xyz'.index(axis)
    lo, hi = np.full(3, -size), np.full(3, size)
    lo[i], hi[i] = min(a, b), max(a, b)
    c, s = (lo + hi) / 2, hi - lo
    return box(c, s, .0002, bevel=0)


def pocket(body, cutter, depth, mat=None, tag=None, floor=None):
    """Recess with an even depth whose floor follows the surface. Returns (new body, flush cover patch)."""
    core = offset(body, -depth)
    k = boolean(cutter, core, 'DIFFERENCE')
    if mat is not None:
        k.mat[:] = mat
        if floor is not None:
            k.mat[k._from_b] = floor
    cover = skin_patch(body, cutter)
    r = cut(body, k, tag=tag)
    return r, cover


def ring_loft(rings, normals=None, closed=True, caps=True, mat=0, tag=0, smooth=None, uv=None):
    """Loft through explicit rings (m, k, 3). Rings are closed polygons; caps are n-gons."""
    R = np.asarray(rings, float)
    m, k = R.shape[:2]
    kk = k if closed else k - 1
    i, j = np.meshgrid(np.arange(m - 1), np.arange(kk), indexing='ij')
    i, j = i.ravel(), j.ravel()
    j2 = (j + 1) % k
    f = np.stack([i * k + j, i * k + j2, (i + 1) * k + j2, (i + 1) * k + j], 1)
    UV = np.stack(np.meshgrid(np.linspace(0, 1, m), np.linspace(0, 1, k), indexing='ij'), -1).reshape(-1, 2)
    ncorn = None
    if normals is not None:
        ncorn = np.asarray(normals, float).reshape(-1, 3)[f.ravel()]
    M = Mesh(R.reshape(-1, 3), f.ravel(), np.full(len(f), 4), ncorn, UV[f.ravel()], mat, tag)
    # orientation: signed volume
    if closed:
        fn = M.face_normals()
        cen = R.reshape(-1, 3).mean(0)
        fc = (M.v[M.fv.reshape(-1, 4)].mean(1) - cen)
        if (fn * fc).sum() < 0:
            M.fv = M.fv.reshape(-1, 4)[:, ::-1].ravel()
            M.uv = M.uv.reshape(-1, 4, 2)[:, ::-1].reshape(-1, 2)
            M.n = M.n.reshape(-1, 4, 3)[:, ::-1].reshape(-1, 3)
            if normals is None:
                M.flat()
    parts = [M]
    if caps:
        for row, inner in ((R[0], R[1]), (R[-1], R[-2])):
            c = Mesh(row, np.arange(k), [k], mat=mat, tag=tag)
            d = row.mean(0) - inner.mean(0)
            if c.face_normals()[0] @ d < 0:
                c = Mesh(row, np.arange(k)[::-1], [k], mat=mat, tag=tag)
            parts.append(c)
    M = join(parts).weld(1e-6)
    if normals is None:
        M.smooth(35 if smooth is None else smooth)
    return M


# ───────────────────────── 2D outlines and prisms ─────────────────────────
def fillet_poly(pts, r=0.01, n=None):
    """Round the corners of a closed polygon. r may be a list. Returns points and outward normals (CCW)."""
    p = np.asarray(pts, float)
    a = 0.5 * np.sum(p[:, 0] * np.roll(p[:, 1], -1) - np.roll(p[:, 0], -1) * p[:, 1])
    rr = np.full(len(p), r, float) if np.isscalar(r) else np.asarray(r, float)
    if a < 0:
        p, rr = p[::-1], rr[::-1]
    out, nor = [], []
    k = len(p)
    for i in range(k):
        c, pr, nx = p[i], p[i - 1], p[(i + 1) % k]
        d1, d2 = unit(pr - c), unit(nx - c)
        cosang = np.clip(d1 @ d2, -1, 1)
        half = math.acos(cosang) / 2
        n1 = np.array([-d1[1], d1[0]])  # outward normal of incoming edge (CCW): rotate travel dir -90
        t1 = -d1
        n1 = np.array([t1[1], -t1[0]])
        n2 = np.array([d2[1], -d2[0]])
        if half > math.radians(89.5):
            out.append(c); nor.append(n1)
            continue
        ri = max(rr[i], 1e-4)
        tl = ri / math.tan(half)
        lim = 0.48 * min(np.linalg.norm(pr - c), np.linalg.norm(nx - c))
        if tl > lim:
            tl = lim
            ri = tl * math.tan(half)
        convex = (t1[0] * d2[1] - t1[1] * d2[0]) > 0
        turn = math.pi - 2 * half
        m = n or max(2, int(math.ceil(math.degrees(turn) / (22 / max(Q, .3)))))
        ctr = c + unit(d1 + d2) * (ri / math.sin(half))
        a1 = math.atan2(*(c + d1 * tl - ctr)[::-1])
        a2 = math.atan2(*(c + d2 * tl - ctr)[::-1])
        da = (a2 - a1 + math.pi) % (2 * math.pi) - math.pi
        for q in range(m + 1):
            th = a1 + da * q / m
            d = np.array([math.cos(th), math.sin(th)])
            out.append(ctr + d * ri)
            nor.append(d if convex else -d)
    return np.array(out), unit(np.array(nor))


AX = {'x': (np.array([0, 1, 0.]), np.array([0, 0, 1.]), np.array([1., 0, 0])),   # outline in (y,z), extrude +x
      'y': (np.array([1, 0, 0.]), np.array([0, 0, 1.]), np.array([0, 1., 0])),   # outline in (x,z), extrude +y
      'z': (np.array([1, 0, 0.]), np.array([0, 1, 0.]), np.array([0, 0, 1.]))}   # outline in (x,y), extrude +z


def prism(pts, axis, a, b, r=0.01, taper=1.0, bevel=0.0, mat=0, tag=0, m=None):
    """Extrude a rounded outline from a to b along an axis. `taper` scales the b end about the outline centre;
    `bevel` chamfers both ends. `m` = extra 4x4 applied after."""
    P, N = fillet_poly(pts, r)
    c = (P.min(0) + P.max(0)) / 2
    e1, e2, e3 = AX[axis]
    lv = [(a, 1.0, 0.0), (b, taper, 0.0)]
    if bevel:
        s = np.sign(b - a) * bevel
        lv = [(a, 1.0, bevel), (a + s, 1.0, 0.0), (b - s, taper, 0.0), (b, taper, bevel)]
    rings = []
    for t, sc, ins in lv:
        q = c + (P - c) * sc - N * ins
        rings.append(q[:, :1] * e1 + q[:, 1:] * e2 + t * e3)
    rings = np.array(rings)
    k = len(P)
    faces, nor = [], []
    n3 = N[:, :1] * e1 + N[:, 1:] * e2
    j = np.arange(k)
    j2 = (j + 1) % k
    V = rings.reshape(-1, 3)
    for i in range(len(rings) - 1):
        f = np.stack([i * k + j, i * k + j2, (i + 1) * k + j2, (i + 1) * k + j], 1)
        faces.append(f)
        # slope-aware normals
        ax = rings[i + 1] - rings[i]
        nn = n3 - ax * ((n3 * ax).sum(1, keepdims=True) / np.maximum((ax * ax).sum(1, keepdims=True), 1e-12))
        nn = unit(nn)
        nor.append(np.stack([nn[j], nn[j2], nn[j2], nn[j]], 1))
    F = np.concatenate(faces)
    M = Mesh(V, F.ravel(), np.full(len(F), 4), np.concatenate(nor).reshape(-1, 3), None, mat, tag)
    fn = M.face_normals()
    if (fn * M.n[::4]).sum() < 0:
        M.fv = M.fv.reshape(-1, 4)[:, ::-1].ravel()
        M.n = M.n.reshape(-1, 4, 3)[:, ::-1].reshape(-1, 3)
    caps = []
    for row, d in ((rings[0], rings[0].mean(0) - rings[-1].mean(0)), (rings[-1], rings[-1].mean(0) - rings[0].mean(0))):
        cc = Mesh(row, np.arange(k), [k], mat=mat, tag=tag)
        if cc.face_normals()[0] @ d < 0:
            cc = Mesh(row, np.arange(k)[::-1], [k], mat=mat, tag=tag)
        caps.append(cc)
    M = join(M, caps).weld(1e-6)
    return M.xf(m) if m is not None else M


def inset2d(p, d, closed=True):
    """Move a polyline sideways (positive = towards the inside of a CCW loop)."""
    p = np.asarray(p, float)
    if closed:
        t = unit(unit(np.roll(p, -1, 0) - p) + unit(p - np.roll(p, 1, 0)))
    else:
        e = unit(np.diff(p, axis=0))
        t = unit(np.vstack([e[:1], e[1:] + e[:-1], e[-1:]]))
    return p + np.stack([-t[:, 1], t[:, 0]], -1) * d


def even2d(p, step, closed=False):
    """Even spacing by arc length."""
    p = np.asarray(p, float)
    q = np.vstack([p, p[:1]]) if closed else p
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))])
    n = max(3, int(round(s[-1] / (step / max(K_Q(), .3)))))
    t = np.linspace(0, s[-1], n + 1)
    if closed:
        t = t[:-1]
    return np.stack([np.interp(t, s, q[:, i]) for i in range(q.shape[1])], -1)


def K_Q():
    return Q


def box(c, s, r=0.01, bevel=None, axis='z', mat=0, tag=0, taper=1.0):
    """Rounded box centred at c with size s."""
    c, s = np.asarray(c, float), np.asarray(s, float) / 2
    ia = {'x': (1, 2, 0), 'y': (0, 2, 1), 'z': (0, 1, 2)}[axis]
    p = [(-s[ia[0]], -s[ia[1]]), (s[ia[0]], -s[ia[1]]), (s[ia[0]], s[ia[1]]), (-s[ia[0]], s[ia[1]])]
    b = min(r, s[ia[2]] * 0.45) if bevel is None else bevel
    return prism(p, axis, -s[ia[2]], s[ia[2]], r, taper, b, mat, tag).move(*c)


def rrect(cx, cy, w, h, skew=0.0):
    return [(cx - w / 2 - skew / 2, cy - h / 2), (cx + w / 2 - skew / 2, cy - h / 2), (cx + w / 2 + skew / 2, cy + h / 2), (cx - w / 2 + skew / 2, cy + h / 2)]


# ───────────────────────── Lathe, sweep, wing ─────────────────────────
def segs(n, lo=6):
    return max(lo, int(round(n * min(1.25, max(Q, .15)) / 2) * 2))


def lathe(profile, seg=48, axis='x', mat=0, tag=0, closed=False, angle=40, arc=None, mats=None):
    """Revolve [(radius, height)] about an axis. `closed` joins the last profile point to the first.
    mats: optional material per profile segment."""
    p = np.asarray(profile, float)
    n = seg
    full = arc is None
    a0, a1 = (0, 2 * math.pi) if full else (math.radians(arc[0]), math.radians(arc[1]))
    th = np.linspace(a0, a1, n + 1)[:n if full else n + 1]
    m = len(p)
    c, s = np.cos(th), np.sin(th)
    V = np.stack([np.repeat(p[:, 1][None], len(th), 0), p[:, 0][None] * c[:, None], p[:, 0][None] * s[:, None]], -1)
    k = m if closed else m - 1
    na = n
    i, j = np.meshgrid(np.arange(na), np.arange(k), indexing='ij')
    i, j = i.ravel(), j.ravel()
    i2 = (i + 1) % len(th) if full else i + 1
    j2 = (j + 1) % m
    f = np.stack([i * m + j, i2 * m + j, i2 * m + j2, i * m + j2], 1)
    # profile normals per segment, smoothed below `angle`
    q = np.vstack([p, p[:1]]) if closed else p
    d = np.diff(q, axis=0)
    sn = unit(np.stack([d[:, 1], -d[:, 0]], -1))  # (radial, axial)
    cosA = math.cos(math.radians(angle))
    ns, ne = sn.copy(), sn.copy()
    for a in range(k):
        b = a - 1 if (a > 0 or closed) else None
        if b is not None and sn[a] @ sn[b] > cosA:
            ns[a] = unit(sn[a] + sn[b])
        b = (a + 1) % k if (a < k - 1 or closed) else None
        if b is not None and sn[a] @ sn[b] > cosA:
            ne[a] = unit(sn[a] + sn[b])
    def nn(ii, prof):
        return np.stack([prof[:, 1], prof[:, 0] * c[ii], prof[:, 0] * s[ii]], -1)
    N = np.stack([nn(i, ns[j]), nn(i2, ns[j]), nn(i2, ne[j]), nn(i, ne[j])], 1)
    uv = np.stack([np.stack([i / na, j / max(1, k)], -1), np.stack([(i + 1) / na, j / max(1, k)], -1),
                   np.stack([(i + 1) / na, (j + 1) / max(1, k)], -1), np.stack([i / na, (j + 1) / max(1, k)], -1)], 1)
    mt = np.asarray(mats)[j] if mats is not None else mat
    M = Mesh(V.reshape(-1, 3), f.ravel(), np.full(len(f), 4), N.reshape(-1, 3), uv.reshape(-1, 2), mt, tag)
    fn = M.face_normals()
    # make winding agree with normals; make both point away from the material side for closed solids via signed volume
    if (fn * M.n[::4]).sum() < 0:
        M.n *= -1
    if closed and full:
        vol = (np.cross(M.v[M.fv[0::4]], M.v[M.fv[1::4]]) * M.v[M.fv[2::4]]).sum() + \
              (np.cross(M.v[M.fv[0::4]], M.v[M.fv[2::4]]) * M.v[M.fv[3::4]]).sum()
        if vol < 0:
            M.flip()
    M = M.weld(1e-7)
    if axis == 'y':
        M = M.xf(np.array([[0, -1, 0], [1, 0, 0], [0, 0, 1.]]))
    elif axis == 'z':
        M = M.xf(np.array([[0, 0, -1], [0, 1, 0], [1, 0, 0.]]))
    return M


def _frames(path, up, closed):
    p = np.asarray(path, float)
    if closed:
        t = unit(np.roll(p, -1, 0) - p) + unit(p - np.roll(p, 1, 0))
        t = unit(t)
    else:
        d = unit(np.diff(p, axis=0))
        t = unit(np.vstack([d[:1], d[1:] + d[:-1], d[-1:]]))
    if up is not None:
        u = np.asarray(up, float)
        u = np.broadcast_to(u, p.shape)
        u = unit(u - t * (u * t).sum(-1, keepdims=True))
    else:
        u = np.zeros_like(p)
        a = np.array([0, 0, 1.]) if abs(t[0, 2]) < 0.9 else np.array([1., 0, 0])
        u[0] = unit(a - t[0] * (a @ t[0]))
        for i in range(1, len(p)):
            u[i] = unit(u[i - 1] - t[i] * (u[i - 1] @ t[i]))
    s = np.cross(t, u)
    return t, u, s


def sweep(path, section, up=None, closed=False, scale=None, mat=0, tag=0, caps=True, normals=None, mitre=True):
    """Sweep a closed 2D section [(side, up)] along a path."""
    p = np.asarray(path, float)
    t, u, s = _frames(p, up, closed)
    sec = np.asarray(section, float)
    a = 0.5 * np.sum(sec[:, 0] * np.roll(sec[:, 1], -1) - np.roll(sec[:, 0], -1) * sec[:, 1])
    if a < 0:
        sec = sec[::-1]
        normals = None if normals is None else np.asarray(normals)[::-1]
    if normals is None:
        d1 = unit(sec - np.roll(sec, 1, 0)); d2 = unit(np.roll(sec, -1, 0) - sec)
        t2 = unit(d1 + d2)
        normals = np.stack([t2[:, 1], -t2[:, 0]], -1)
        hard = (d1 * d2).sum(-1) < math.cos(math.radians(40))
    else:
        hard = np.zeros(len(sec), bool)
    sc = np.ones((len(p), 2)) if scale is None else np.asarray(scale, float)
    if sc.ndim == 1:
        sc = np.stack([sc, sc], -1)
    k = len(sec)
    n = len(p)
    # mitre: widen at corners
    mit = np.ones(n)
    if mitre:
        if closed:
            d0, d1_ = unit(p - np.roll(p, 1, 0)), unit(np.roll(p, -1, 0) - p)
        else:
            d = unit(np.diff(p, axis=0)); d0 = np.vstack([d[:1], d]); d1_ = np.vstack([d, d[-1:]])
        mit = 1 / np.clip(np.sqrt(np.maximum(0, 1 + (d0 * d1_).sum(-1)) / 2), 0.6, 1)
    V = p[:, None] + s[:, None] * (sec[None, :, :1] * sc[:, None, :1] * mit[:, None, None]) + u[:, None] * (sec[None, :, 1:] * sc[:, None, 1:])
    N = s[:, None] * normals[None, :, :1] + u[:, None] * normals[None, :, 1:]
    nn = n if closed else n - 1
    i, j = np.meshgrid(np.arange(nn), np.arange(k), indexing='ij')
    i, j = i.ravel(), j.ravel()
    i2, j2 = (i + 1) % n, (j + 1) % k
    f = np.stack([i * k + j, i * k + j2, i2 * k + j2, i2 * k + j], 1)
    Nf = N.reshape(-1, 3)
    if hard.any():
        e = np.roll(sec, -1, 0) - sec
        en = unit(np.stack([e[:, 1], -e[:, 0]], -1))
        def cn(ii, jj, seg):
            base = Nf[ii * k + jj]
            alt = s[ii] * en[seg][:, :1] + u[ii] * en[seg][:, 1:]
            return np.where(hard[jj][:, None], alt, base)
        nc = np.stack([cn(i, j, j), cn(i, j2, j), cn(i2, j2, j), cn(i2, j, j)], 1)
    else:
        nc = Nf[f]
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(np.vstack([p, p[:1]]) if closed else p, axis=0), axis=1))])
    ut = L / L[-1]
    uv = np.stack([np.stack([ut[i], j / k], -1), np.stack([ut[i], (j + 1) / k], -1), np.stack([ut[i + 1], (j + 1) / k], -1), np.stack([ut[i + 1], j / k], -1)], 1)
    M = Mesh(V.reshape(-1, 3), f.ravel(), np.full(len(f), 4), unit(nc.reshape(-1, 3)), uv.reshape(-1, 2), mat, tag)
    fn = M.face_normals()
    if (fn * M.n[::4]).sum() < 0:
        M.fv = M.fv.reshape(-1, 4)[:, ::-1].ravel()
        M.n = M.n.reshape(-1, 4, 3)[:, ::-1].reshape(-1, 3)
        M.uv = M.uv.reshape(-1, 4, 2)[:, ::-1].reshape(-1, 2)
    if caps and not closed:
        for row, d in ((V[0], -t[0]), (V[-1], t[-1])):
            c = Mesh(row, np.arange(k), [k], mat=mat, tag=tag)
            if c.face_normals()[0] @ d < 0:
                c = Mesh(row, np.arange(k)[::-1], [k], mat=mat, tag=tag)
            M = join(M, c)
    return M.weld(1e-7)


def ellipse(rx, ry=None, n=12, power=2.0, rot=0.0):
    """Superellipse section, CCW."""
    ry = rx if ry is None else ry
    n = max(5, segs(n, 5))
    t = np.linspace(0, 2 * math.pi, n, endpoint=False) + rot
    c, s = np.cos(t), np.sin(t)
    e = 2 / power
    return np.stack([rx * np.sign(c) * np.abs(c) ** e, ry * np.sign(s) * np.abs(s) ** e], -1)


def tube(path, r, n=10, closed=False, mat=0, tag=0, up=None, scale=None):
    return sweep(path, ellipse(r, r, n), up=up, closed=closed, scale=scale, mat=mat, tag=tag)


def airfoil(chord=1.0, thick=0.12, camber=0.04, n=14):
    """Closed section in (x along chord 0..1, z), leading edge at 0. Inverted camber is the caller's business."""
    k = max(5, int(n * min(1.2, max(Q, .35))))
    b = (1 - np.cos(np.linspace(0, math.pi, k))) / 2
    yt = 5 * thick * (0.2969 * np.sqrt(b) - 0.1260 * b - 0.3516 * b ** 2 + 0.2843 * b ** 3 - 0.1036 * b ** 4)
    yt[-1] = max(yt[-1], 0.0035)
    p = 0.42
    yc = np.where(b < p, camber / p ** 2 * (2 * p * b - b ** 2), camber / (1 - p) ** 2 * ((1 - 2 * p) + 2 * p * b - b ** 2))
    up = np.stack([b, yc + yt], -1)
    lo = np.stack([b, yc - yt], -1)
    return np.vstack([up[::-1], lo[1:]]) * chord  # TE upper → LE → TE lower


def wing(sections, mat=0, tag=0, n=14, spanwise=None):
    """sections: [(x, y_le, z_le, chord, twist_deg, thick, camber)] from left to right; chord points backwards (-Y).
    Positive twist raises the trailing edge. Camber > 0 makes a downforce (belly-down) section."""
    S = np.asarray(sections, float)
    if spanwise:
        t = np.linspace(0, 1, len(S))
        tt = np.linspace(0, 1, max(2, int(spanwise * max(Q, .3))))
        S = np.stack([curve(list(zip(t, S[:, i])))(tt) for i in range(S.shape[1])], -1)
    rings = []
    for x, y, z, c, tw, th, cam in S:
        a = airfoil(1.0, th, cam, n)
        a = a * [1, -1] * c
        q = math.radians(tw)
        cy = a[:, 0] * math.cos(q) - a[:, 1] * math.sin(q)
        cz = a[:, 0] * math.sin(q) + a[:, 1] * math.cos(q)
        rings.append(np.stack([np.full(len(a), x), y - cy, z + cz], -1))
    return ring_loft(rings, mat=mat, tag=tag, smooth=50)


# ───────────────────────── Things that sit on a surface ─────────────────────────
class Skin:
    """Raycast helper: drops 2D curves on a body."""

    def __init__(self, mesh):
        T, F = mesh.tris()
        self.m = mesh
        self.T = T
        self.vi = mesh.fv[T]
        self.t = BVHTree.FromPolygons([tuple(p) for p in mesh.v], [tuple(int(j) for j in t) for t in self.vi], all_triangles=True)

    def hit(self, o, d):
        loc, nrm, i, dist = self.t.ray_cast(Vector(o), Vector(d))
        if loc is None:
            return None, None
        c = self.T[i]
        a, b, cc = self.m.v[self.m.fv[c]]
        p = np.array(loc)
        # barycentric normal
        v0, v1, v2 = b - a, cc - a, p - a
        d00, d01, d11, d20, d21 = v0 @ v0, v0 @ v1, v1 @ v1, v2 @ v0, v2 @ v1
        den = d00 * d11 - d01 * d01
        if abs(den) < 1e-16:
            return p, np.array(nrm)
        w1 = (d11 * d20 - d01 * d21) / den
        w2 = (d00 * d21 - d01 * d20) / den
        n = unit(self.m.n[c[0]] * (1 - w1 - w2) + self.m.n[c[1]] * w1 + self.m.n[c[2]] * w2)
        return p, n

    def nearest(self, p):
        loc, nrm, i, d = self.t.find_nearest(Vector(p))
        return np.array(loc), np.array(nrm)

    def drop(self, pts, view):
        """pts 2D: view 'right' (y,z from +x), 'left', 'top' (x,y), 'rear' (x,z), 'front' (x,z)."""
        P, N = [], []
        for a, b in np.asarray(pts, float):
            o, d = {'right': ((3, a, b), (-1, 0, 0)), 'left': ((-3, a, b), (1, 0, 0)), 'top': ((a, b, 4), (0, 0, -1)),
                    'bottom': ((a, b, -2), (0, 0, 1)),
                    'rear': ((a, -5, b), (0, 1, 0)), 'front': ((a, 5, b), (0, -1, 0))}[view]
            p, n = self.hit(o, d)
            if p is not None:
                P.append(p); N.append(n)
        return np.array(P), np.array(N)


def dense2d(pts, step=0.03, closed=False, r=0.0):
    """Polyline densified; corners optionally filleted first."""
    p = np.asarray(pts, float)
    if r:
        if closed:
            p, _ = fillet_poly(p, r)
        else:
            q = [p[0]]
            for i in range(1, len(p) - 1):
                c = p[i]
                d1, d2 = unit(p[i - 1] - c), unit(p[i + 1] - c)
                l = min(r, 0.45 * np.linalg.norm(p[i - 1] - c), 0.45 * np.linalg.norm(p[i + 1] - c))
                a, b = c + d1 * l, c + d2 * l
                for t in np.linspace(0, 1, 6):
                    q.append((1 - t) ** 2 * a + 2 * t * (1 - t) * c + t * t * b)
            q.append(p[-1])
            p = np.array(q)
    q = np.vstack([p, p[:1]]) if closed else p
    out = []
    st = step / max(Q, .3)
    for a, b in zip(q[:-1], q[1:]):
        k = max(1, int(math.ceil(np.linalg.norm(b - a) / st)))
        out += [a + (b - a) * i / k for i in range(k)]
    if not closed:
        out.append(q[-1])
    return np.array(out)


def groove_cutter(P, N, width=0.008, depth=0.014, closed=False, proud=0.02):
    sec = [(-width / 2, -depth), (width / 2, -depth), (width / 2, proud), (-width / 2, proud)]
    return sweep(P, sec, up=N, closed=closed, mitre=True)


def bead(P, N, r=0.006, closed=True, mat=0, tag=0, n=6, lift=0.0, flat=1.0):
    """Rolled edge along a cut."""
    sec = ellipse(r, r * flat, n)
    return sweep(P + N * lift, sec, up=N, closed=closed, mat=mat, tag=tag)


def offset(m, d):
    o = m.copy()
    o.v = o.v + vertex_normals(m) * d
    return o


# ───────────────────────── Ambient occlusion ─────────────────────────
def cosine_dirs(n, seed=1):
    i = np.arange(n) + 0.5
    r = np.sqrt(i / n)
    th = math.pi * (1 + 5 ** 0.5) * i
    return np.stack([r * np.cos(th), r * np.sin(th), np.sqrt(np.maximum(0, 1 - r * r))], -1)


def bake_ao(points, normals, tree, rays=48, reach=1.1, ground=0.5, floor_z=0.0, bias=0.004):
    """Hemisphere AO with distance falloff; `ground` = how much the road occludes."""
    D = cosine_dirs(rays)
    P = np.asarray(points, float)
    N = unit(normals)
    a = np.where(np.abs(N[:, 2:3]) < 0.9, np.array([[0, 0, 1.]]), np.array([[1., 0, 0]]))
    T = unit(np.cross(a, N))
    B = np.cross(N, T)
    occ = np.zeros(len(P))
    rc = tree.ray_cast
    O = P + N * bias
    for i in range(len(P)):
        W = D[:, :1] * T[i] + D[:, 1:2] * B[i] + D[:, 2:] * N[i]
        o = Vector(O[i])
        s = 0.0
        for w in W:
            h = rc(o, Vector(w), reach)
            if h[0] is not None:
                q = h[3] / reach
                s += 1 - q * q
            elif ground and w[2] < -0.02:
                g = (O[i, 2] - floor_z) / -w[2]
                if g < reach * 2:
                    s += ground * (1 - (g / (reach * 2)) ** 2)
        occ[i] = s / rays
    return 1 - occ
