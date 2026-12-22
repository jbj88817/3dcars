"""Small mesh kit for the stage sets. Everything is in three.js axes (metres, y up, -z into the picture) and made of triangles.

Mesh: v (n,3), t (m,3) indices, mat (m,) material ids, uv (m,3,2) corner uvs, ang smoothing angle per triangle (degrees).
"""
import math
import numpy as np
import bpy  # noqa: F401  (makes mathutils importable)
from mathutils import Vector
from mathutils.geometry import tessellate_polygon

PI = math.pi


def unit(a, axis=-1):
    return a / np.maximum(np.linalg.norm(a, axis=axis, keepdims=True), 1e-12)


class Mesh:
    def __init__(s, v, t, mat=0, uv=None, ang=40.0):
        s.v = np.asarray(v, float).reshape(-1, 3)
        s.t = np.asarray(t, np.int64).reshape(-1, 3)
        m = len(s.t)
        s.mat = np.full(m, mat, np.int32) if np.isscalar(mat) else np.asarray(mat, np.int32)
        s.uv = np.zeros((m, 3, 2)) if uv is None else np.asarray(uv, float).reshape(m, 3, 2)
        s.ang = np.full(m, float(ang)) if np.isscalar(ang) else np.asarray(ang, float)

    def copy(s): return Mesh(s.v.copy(), s.t.copy(), s.mat.copy(), s.uv.copy(), s.ang.copy())
    def m(s, mat): s.mat[:] = mat; return s
    def smooth(s, a): s.ang[:] = a; return s
    def move(s, x=0, y=0, z=0): s.v = s.v + np.array([x, y, z], float); return s
    def scale(s, x, y=None, z=None):
        y = x if y is None else y; z = x if z is None else z
        s.v = s.v * np.array([x, y, z], float)
        if x * y * z < 0: s.flip()
        return s
    def flip(s): s.t = s.t[:, ::-1].copy(); s.uv = s.uv[:, ::-1].copy(); return s
    def rot(s, axis, deg):
        a = math.radians(deg); c, n = math.cos(a), math.sin(a)
        R = {'x': [[1, 0, 0], [0, c, -n], [0, n, c]], 'y': [[c, 0, n], [0, 1, 0], [-n, 0, c]], 'z': [[c, -n, 0], [n, c, 0], [0, 0, 1]]}[axis]
        s.v = s.v @ np.array(R).T
        return s
    def warp(s, f): s.v = np.asarray(f(s.v.copy()), float); return s
    def mirror_x(s): return s.copy().scale(-1, 1, 1)

    def tess(s, L):
        """Split edges longer than L (L may be a function of the edge midpoints), so per-vertex light has enough samples."""
        for _ in range(9):
            t = s.t; e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]); es = np.sort(e, 1)
            key = es[:, 0] * (len(s.v) + 1) + es[:, 1]
            uk, first, inv = np.unique(key, return_index=True, return_inverse=True); inv = inv.ravel()
            a, b = s.v[es[first, 0]], s.v[es[first, 1]]
            lim = L((a + b) / 2) if callable(L) else L
            cut = np.linalg.norm(a - b, axis=1) > lim
            if not cut.any(): break
            nid = np.full(len(uk), -1); nid[cut] = len(s.v) + np.arange(cut.sum())
            s.v = np.concatenate([s.v, ((a + b) / 2)[cut]])
            m = len(t); mid = nid[inv].reshape(3, m).T   # midpoint ids of edges 01, 12, 20
            n = (mid >= 0).sum(1); T, M, U, A = [], [], [], []
            uvm = (s.uv + np.roll(s.uv, -1, 1)) / 2
            def add(sel, vs, us): T.append(np.stack(vs, 1)); U.append(np.stack(us, 1)); M.append(s.mat[sel]); A.append(s.ang[sel])
            k = n == 0; add(k, [t[k, 0], t[k, 1], t[k, 2]], [s.uv[k, 0], s.uv[k, 1], s.uv[k, 2]])
            k = n == 3; a0, a1, a2 = t[k].T; m0, m1, m2 = mid[k].T; u, w = s.uv[k], uvm[k]
            add(k, [a0, m0, m2], [u[:, 0], w[:, 0], w[:, 2]]); add(k, [m0, a1, m1], [w[:, 0], u[:, 1], w[:, 1]])
            add(k, [m2, m1, a2], [w[:, 2], w[:, 1], u[:, 2]]); add(k, [m0, m1, m2], [w[:, 0], w[:, 1], w[:, 2]])
            for r in range(3):
                i, j, l = r, (r + 1) % 3, (r + 2) % 3
                k = (n == 1) & (mid[:, i] >= 0); c = mid[k, i]; u, w = s.uv[k], uvm[k]
                add(k, [t[k, i], c, t[k, l]], [u[:, i], w[:, i], u[:, l]]); add(k, [c, t[k, j], t[k, l]], [w[:, i], u[:, j], u[:, l]])
                k = (n == 2) & (mid[:, l] < 0); p, q = mid[k, i], mid[k, j]; u, w = s.uv[k], uvm[k]   # edges i (ij) and j (jl) cut
                add(k, [t[k, j], q, p], [u[:, j], w[:, j], w[:, i]]); add(k, [t[k, i], p, q], [u[:, i], w[:, i], w[:, j]]); add(k, [t[k, i], q, t[k, l]], [u[:, i], w[:, j], u[:, l]])
            s.t = np.concatenate(T); s.mat = np.concatenate(M); s.uv = np.concatenate(U); s.ang = np.concatenate(A)
        return s

    def weld(s, eps=1e-5):
        _, first, inv = np.unique(np.round(s.v / eps).astype(np.int64), axis=0, return_index=True, return_inverse=True)
        s.v = s.v[first]; s.t = inv.ravel()[s.t]
        ok = (s.t[:, 0] != s.t[:, 1]) & (s.t[:, 1] != s.t[:, 2]) & (s.t[:, 2] != s.t[:, 0])
        s.t, s.mat, s.uv, s.ang = s.t[ok], s.mat[ok], s.uv[ok], s.ang[ok]
        return s

    def corner_normals(s):
        """Area-weighted normals, split where faces meet at more than their smoothing angle. Big faces stay flat, bevels roll."""
        p = s.v[s.t]; fn = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]); un = unit(fn)
        m = len(s.t); idx = s.t.ravel(); face = np.repeat(np.arange(m), 3)
        order = np.argsort(idx, kind='stable'); idx_s = idx[order]; start = np.flatnonzero(np.r_[True, idx_s[1:] != idx_s[:-1]]); end = np.r_[start[1:], len(idx_s)]
        out = np.zeros((m * 3, 3)); cosa = np.cos(np.radians(s.ang))
        # group by valence so the loop is short
        val = end - start
        for k in np.unique(val):
            g = start[val == k]; c = order[g[:, None] + np.arange(k)]  # corners (g, k)
            f = face[c]; N = un[f]; W = fn[f]
            d = np.einsum('gik,gjk->gij', N, N); lim = np.minimum(cosa[f][:, :, None], cosa[f][:, None, :]) if False else np.maximum(cosa[f][:, :, None], cosa[f][:, None, :])
            keep = d >= lim - 1e-6
            out[c.ravel()] = np.einsum('gij,gjk->gik', keep.astype(float), W).reshape(-1, 3)
        return unit(out).reshape(m, 3, 3)


def join(ms):
    ms = [m for m in ms if m is not None and len(m.t)]
    o = 0; T = []
    for m in ms: T.append(m.t + o); o += len(m.v)
    return Mesh(np.concatenate([m.v for m in ms]), np.concatenate(T), np.concatenate([m.mat for m in ms]), np.concatenate([m.uv for m in ms]), np.concatenate([m.ang for m in ms]))


# ── primitives ──
def grid(P, mat=0, closed_u=False, ang=40, uv=None):
    """P (nu, nv, 3). Faces look along dP/du x dP/dv."""
    P = np.asarray(P, float); nu, nv = P.shape[:2]
    U = np.linspace(0, 1, nu + (1 if closed_u else 0)); W = np.linspace(0, 1, nv)
    i, j = np.meshgrid(np.arange(nu if closed_u else nu - 1), np.arange(nv - 1), indexing='ij'); i, j = i.ravel(), j.ravel()
    i1 = (i + 1) % nu
    a, b, c, d = i * nv + j, i1 * nv + j, i1 * nv + j + 1, i * nv + j + 1
    t = np.stack([np.stack([a, b, c], 1), np.stack([a, c, d], 1)], 1).reshape(-1, 3)
    uva, uvb, uvc, uvd = (np.stack(x, 1) for x in ((U[i], W[j]), (U[i + 1], W[j]), (U[i + 1], W[j + 1]), (U[i], W[j + 1])))
    uvs = np.stack([np.stack([uva, uvb, uvc], 1), np.stack([uva, uvc, uvd], 1)], 1).reshape(-1, 3, 2)
    return Mesh(P.reshape(-1, 3), t, mat, uvs, ang)


def rbox(w, h, d, r=.015, mat=0, seg=1):
    """Box centred on the origin with rolled edges."""
    r = min(r, w * .49, h * .49, d * .49)
    a = np.linspace(0, PI / 2, seg + 1)
    # a sphere patch grid pushed out to the corners: latitude/longitude with duplicated rings
    lat = np.concatenate([-PI / 2 + a, a]); sy = np.concatenate([-np.ones(seg + 1), np.ones(seg + 1)])
    lon = np.concatenate([a + PI / 2 * k for k in range(4)]); cx = np.array([1, -1, -1, 1]).repeat(seg + 1); cz = np.array([1, 1, -1, -1]).repeat(seg + 1)
    P = np.zeros((len(lon), len(lat), 3))
    P[:, :, 0] = cx[:, None] * (w / 2 - r) + r * np.cos(lon)[:, None] * np.cos(lat)[None]
    P[:, :, 1] = sy[None] * (h / 2 - r) + r * np.sin(lat)[None]
    P[:, :, 2] = cz[:, None] * (d / 2 - r) + r * np.sin(lon)[:, None] * np.cos(lat)[None]
    m = grid(P, mat, closed_u=True, ang=50).flip()
    n = len(lat); cap = []
    ring0 = np.arange(0, len(lon) * n, n); ring1 = ring0 + n - 1; k = len(ring0)
    for i in range(1, k - 1): cap += [[ring0[0], ring0[i], ring0[i + 1]], [ring1[0], ring1[i + 1], ring1[i]]]
    m = join([m, Mesh(m.v, cap, mat, None, 50)]).weld(1e-6)
    p = m.v[m.t]; N = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]); C = p.mean(1)
    bad = np.einsum('ij,ij->i', N, C) < 0; m.t[bad] = m.t[bad][:, ::-1]
    # planar uv, 0..1 over the box face
    a = np.abs(N); q = p / np.array([w, h, d]) + .5
    m.uv = np.where((a[:, 0] >= a[:, 1])[:, None, None] & (a[:, 0] >= a[:, 2])[:, None, None], q[:, :, [2, 1]], np.where((a[:, 1] >= a[:, 2])[:, None, None], q[:, :, [0, 2]], q[:, :, [0, 1]]))
    return m


def fill(poly, mat=0):
    """Triangulated flat polygon in 3D (list of points), facing by its winding."""
    P = [Vector(p) for p in poly]; T = tessellate_polygon([P])
    return Mesh(np.array(poly, float), np.array(T), mat, None, 30)


def prism(poly, depth, r=.01, mat=0, ang=35):
    """2D polygon (x, y; counter-clockwise) extruded along z from -depth/2 to depth/2 with chamfered rims."""
    p = np.asarray(poly, float); n = len(p)
    area = .5 * np.sum(p[:, 0] * np.roll(p[:, 1], -1) - np.roll(p[:, 0], -1) * p[:, 1])
    if area < 0: p = p[::-1]
    e0 = unit(p - np.roll(p, 1, 0)); e1 = unit(np.roll(p, -1, 0) - p)
    n0 = np.stack([e0[:, 1], -e0[:, 0]], 1); n1 = np.stack([e1[:, 1], -e1[:, 0]], 1)
    b = n0 + n1; b = b / np.maximum(np.einsum('ij,ij->i', b, n0)[:, None], .35)
    q = p - b * r; h = depth / 2
    rings = np.stack([np.c_[q, np.full(n, h)], np.c_[p, np.full(n, h - r)], np.c_[p, np.full(n, -h + r)], np.c_[q, np.full(n, -h)]], 1)
    side = grid(rings, mat, closed_u=True, ang=ang).flip()
    T = np.array(tessellate_polygon([[Vector((x, y, 0)) for x, y in q]]))
    a = np.cross(np.c_[q[T[:, 1]] - q[T[:, 0]], np.zeros(len(T))], np.c_[q[T[:, 2]] - q[T[:, 0]], np.zeros(len(T))])[:, 2]
    T[a < 0] = T[a < 0][:, ::-1]
    uv = (q - q.min(0)) / np.maximum(np.ptp(q, 0), 1e-6)
    front = Mesh(np.c_[q, np.full(n, h)], T, mat, uv[T], ang); back = Mesh(np.c_[q, np.full(n, -h)], T[:, ::-1], mat, uv[T[:, ::-1]], ang)
    m = join([side, front, back]).weld(1e-6)
    return orient(m)


def orient(m):
    """Flip everything if the solid is inside out."""
    p = m.v[m.t]; c = m.v.mean(0)
    vol = np.einsum('ij,ij->i', p[:, 0] - c, np.cross(p[:, 1] - c, p[:, 2] - c)).sum()
    return m.flip() if vol < 0 else m


def lathe(prof, n=32, mat=0, ang=40, axis='y'):
    """Profile [(radius, height)...], revolved."""
    pr = np.asarray(prof, float); a = np.linspace(0, 2 * PI, n, endpoint=False)
    P = np.stack([pr[None, :, 0] * np.cos(a)[:, None], np.broadcast_to(pr[None, :, 1], (n, len(pr))), pr[None, :, 0] * np.sin(a)[:, None]], -1)
    m = grid(P, mat, closed_u=True, ang=ang).weld(1e-6)
    m = orient(m)
    if axis == 'z': m.rot('x', 90)
    if axis == 'x': m.rot('z', -90)
    return m


def frames(path, up=(0, 1, 0), closed=False):
    p = np.asarray(path, float)
    t = unit((np.roll(p, -1, 0) - np.roll(p, 1, 0)) if closed else np.gradient(p, axis=0))
    up = np.broadcast_to(np.asarray(up, float), p.shape)
    s = unit(np.cross(t, up)); u = np.cross(s, t)
    return p, t, s, u


def sweep(prof, path, up=(0, 1, 0), mat=0, closed_prof=True, closed_path=False, caps=True, ang=40, scale=None):
    """2D profile (side, up) carried along a path."""
    p, t, s, u = frames(path, up, closed_path); q = np.asarray(prof, float)
    k = np.ones(len(p)) if scale is None else np.asarray(scale, float)
    if closed_prof: q = np.concatenate([q, q[:1]])
    P = p[:, None] + (s[:, None] * q[None, :, :1] + u[:, None] * q[None, :, 1:2]) * k[:, None, None]
    m = grid(P, mat, closed_u=closed_path, ang=ang)
    if closed_prof:
        if caps and not closed_path:
            for e in (0, -1): m = join([m, fill(P[e, :-1] if e == 0 else P[e, :-1][::-1], mat)])
        m = m.weld(1e-6); m = orient(m)
    return m


def circ(r, n=12, ry=None):
    a = np.linspace(0, 2 * PI, n, endpoint=False); return np.stack([np.cos(a) * r, np.sin(a) * (r if ry is None else ry)], 1)


def rrect(w, h, r, n=4):
    out = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for a in np.radians(np.linspace(a0, a0 + 90, n + 1)): out.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return np.array(out)


def tube(path, r, n=8, mat=0, up=(0, 1, 0.001)):
    return sweep(circ(r, n), path, up, mat, ang=60)


def curve(pts, n=24):
    """Catmull-Rom through points."""
    p = np.asarray(pts, float); p = np.concatenate([2 * p[:1] - p[1:2], p, 2 * p[-1:] - p[-2:-1]]); k = len(p) - 3
    x = np.linspace(0, k, n); i = np.minimum(x.astype(int), k - 1); f = (x - i)[:, None]
    a, b, c, d = p[i], p[i + 1], p[i + 2], p[i + 3]
    return .5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f ** 2 + (3 * b - a - 3 * c + d) * f ** 3)


def loft(secs, mat=0, ang=40, caps=True):
    """Stack of closed sections (k, n, 3)."""
    P = np.asarray(secs, float); P = np.concatenate([P, P[:, :1]], 1); m = grid(P, mat, ang=ang)
    if caps: m = join([m, fill(P[0, :-1], mat), fill(P[-1, :-1][::-1], mat)])
    return orient(m.weld(1e-6))


def smooth01(x): x = np.clip(x, 0, 1); return x * x * (3 - 2 * x)
def lerp(a, b, t): return a + (b - a) * t
