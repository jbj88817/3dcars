"""Hard-surface kernel of the Boreal kit. Y up, metres, the front of a piece looks along +Z (towards the road).

A `Part` is triangles with a material per face. Solids are chamfered hulls, lathes, tubes and bmesh-bevelled prisms; `finish` shades them with
area-weighted normals (the big faces win, so a chamfer reads as a machined edge) and bakes AO with Blender's BVH."""
import math, os
import numpy as np
import bpy, bmesh  # noqa: F401  (makes mathutils importable)
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from scipy.spatial import ConvexHull
from common import *

rng = np.random.default_rng(3)
# name: linear rgb, roughness, metal, emission 0..1 (squared, x 24), kind
MATS = [
    ('CARBON', (.026, .030, .037), .40, 0, 0, 0), ('GRAPH', (.085, .095, .112), .55, 0, 0, 0), ('WHITE', (.66, .70, .74), .36, 0, 0, 0), ('ROSE', (.56, .105, .095), .42, 0, 0, 0),
    ('COPPER', (.74, .40, .25), .30, 1, 0, 0), ('STEEL', (.44, .47, .51), .36, 1, 0, 0), ('RUBBER', (.018, .019, .022), .80, 0, 0, 0), ('GLASS', (.012, .022, .034), .05, 0, 0, 4),
    ('WINDOW', (1.0, .56, .22), .12, 0, .30, 2), ('AMBER', (1.0, .50, .16), .5, 0, .72, 4), ('LIGHT', (1.0, .86, .72), .5, 0, .55, 4), ('CYAN', (.22, .80, 1.0), .5, 0, .40, 4), ('BEACON', (1.0, .20, .10), .5, 0, .9, 5),
    ('PIC', (1, 1, 1), .40, 0, 0, 3), ('TINT', (1, 1, 1), .55, 0, 0, 1), ('MEMB', (1.0, .60, .28), .6, 0, .22, 6), ('PERSON', (1, 1, 1), .8, 0, 0, 7), ('ROCK', (.075, .080, .098), .9, 0, 0, 8), ('SNOW', (.8, .84, .9), .9, 0, 0, 9), ('CLOTH', (1, 1, 1), .8, 0, 0, 10),
]
for i, m in enumerate(MATS): globals()[m[0]] = i


class Part:
    def __init__(s, v=(), t=(), m=0, uv=None, par=0.0):
        s.v = np.asarray(v, float).reshape(-1, 3); s.t = np.asarray(t, int).reshape(-1, 3); n = len(s.t); s.m = np.full(n, m) if np.isscalar(m) else np.asarray(m, int)
        s.uv = np.zeros((n, 3, 2)) if uv is None else np.asarray(uv, float); s.par = np.full(n, par, float) if np.isscalar(par) else np.asarray(par, float); s.g = np.zeros(n, int)
    def __add__(s, o):
        r = Part(); k = len(s.v); r.v = np.r_[s.v, o.v]; r.t = np.r_[s.t, o.t + k]; r.m = np.r_[s.m, o.m]; r.uv = np.r_[s.uv, o.uv]; r.par = np.r_[s.par, o.par]; r.g = np.r_[s.g, o.g + (s.g.max() + 1 if len(s.g) else 0)]; return r
    def cp(s, v): r = Part(); r.v = v; r.t, r.m, r.uv, r.par, r.g = s.t, s.m, s.uv, s.par, s.g; return r
    def at(s, x=0, y=0, z=0): return s.cp(s.v + (x, y, z))
    def rot(s, ax, deg):
        a = math.radians(deg); c, d = math.cos(a), math.sin(a); R = np.array({'x': [[1, 0, 0], [0, c, -d], [0, d, c]], 'y': [[c, 0, d], [0, 1, 0], [-d, 0, c]], 'z': [[c, -d, 0], [d, c, 0], [0, 0, 1]]}[ax]); return s.cp(s.v @ R.T)
    def scale(s, x, y=None, z=None):
        y, z = (x if y is None else y), (x if z is None else z); r = s.cp(s.v * (x, y, z))
        if x * y * z < 0: r.t = r.t[:, ::-1]; r.uv = r.uv[:, ::-1]
        return r
    def mirror(s, ax='x'): return s + s.scale(*[-1 if a == ax else 1 for a in 'xyz'])


def merge(*ps):
    ps = [q for p in ps for q in (p if isinstance(p, (list, tuple)) else [p])]; r = Part(); k = 0; g = 0; V, TR, M, U, A, G = [], [], [], [], [], []
    for p in ps: V.append(p.v); TR.append(p.t + k); M.append(p.m); U.append(p.uv); A.append(p.par); G.append(p.g + g); k += len(p.v); g += (p.g.max() + 1 if len(p.g) else 0)
    r.v, r.t, r.m, r.uv, r.par, r.g = np.concatenate(V), np.concatenate(TR), np.concatenate(M), np.concatenate(U), np.concatenate(A), np.concatenate(G); return r


def hull(pts, m=0, par=0.0):
    pts = np.unique(np.round(np.asarray(pts, float), 5), axis=0); h = ConvexHull(pts, qhull_options='QJ' if len(pts) < 9 else 'Qt'); t = h.simplices.copy(); c = pts.mean(0); a, b, d = pts[t[:, 0]], pts[t[:, 1]], pts[t[:, 2]]; f = (np.cross(b - a, d - a) * (a - c)).sum(1) < 0; t[f] = t[f][:, ::-1]
    return Part(pts, t, m, par=par)


def box(x, y, z, b=None, m=0, taper=(1, 1), par=0.0):
    """Chamfered box standing on y = 0. taper scales the top in x and z."""
    b = min(x, y, z) * .12 if b is None else min(b, x * .45, y * .45, z * .45); p = []
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                for k in range(3):
                    q = [sx * (x / 2 - (0 if k == 0 else b)), sy * (y / 2 - (0 if k == 1 else b)), sz * (z / 2 - (0 if k == 2 else b))]; h = q[1] / y + .5; p.append((q[0] * (1 + (taper[0] - 1) * h), q[1] + y / 2, q[2] * (1 + (taper[1] - 1) * h)))
    return hull(p, m, par)


def beam(a, b, w=.3, h=None, m=0, up=(0, 1, 0), bev=None):
    """Box from a to b, w wide, h high."""
    a, b = np.asarray(a, float), np.asarray(b, float); h = w if h is None else h; d = b - a; L = np.linalg.norm(d); d = d / L; u = np.asarray(up, float)
    if abs(d @ u) > .98: u = np.array([1., 0, 0])
    x = np.cross(u, d); x /= np.linalg.norm(x); u = np.cross(d, x); q = box(w, L, h, bev if bev is not None else min(w, h) * .15, m); v = q.v; return q.cp(a + np.outer(v[:, 0], x) + np.outer(v[:, 1], d) - np.outer(v[:, 2], u))


def lathe(prof, seg=16, m=0, mats=None, a0=0.0, span=360.0, par=0.0):
    """Revolves [(r, y), ...] around y. The profile runs bottom to top on the outside."""
    P = np.array(prof, float); n = len(P); full = span >= 360; k = seg if full else seg + 1; A = np.radians(a0 + span * np.arange(k) / seg); v = np.stack([np.outer(np.cos(A), P[:, 0]), np.tile(P[:, 1], (k, 1)), np.outer(np.sin(A), P[:, 0])], -1).reshape(-1, 3); t, mm, uv = [], [], []
    for a in range(seg):
        b = (a + 1) % k
        for i in range(n - 1):
            q = (a * n + i, a * n + i + 1, b * n + i + 1, b * n + i); mt = m if mats is None else mats[i]; U = [(a / seg, i / (n - 1)), (a / seg, (i + 1) / (n - 1)), ((a + 1) / seg, (i + 1) / (n - 1)), ((a + 1) / seg, i / (n - 1))]
            if P[i, 0] > 1e-6: t.append((q[0], q[1], q[3])); mm.append(mt); uv.append([U[0], U[1], U[3]])
            if P[i + 1, 0] > 1e-6: t.append((q[1], q[2], q[3])); mm.append(mt); uv.append([U[1], U[2], U[3]])
    # weld the axis
    r = Part(v, t, np.array(mm), np.array(uv), par); return weld(r)


def weld(p):
    _, f, inv = np.unique(np.round(p.v, 5), axis=0, return_index=True, return_inverse=True); r = p.cp(p.v[f]); r.t = inv.ravel()[p.t]; ok = (r.t[:, 0] != r.t[:, 1]) & (r.t[:, 1] != r.t[:, 2]) & (r.t[:, 0] != r.t[:, 2]); r.t, r.m, r.uv, r.par, r.g = r.t[ok], r.m[ok], r.uv[ok], r.par[ok], r.g[ok]; return r


def cyl(r, h, seg=14, b=None, m=0, r2=None): r2 = r if r2 is None else r2; b = min(r, r2, h) * .14 if b is None else b; return lathe([(0, 0), (r - b, 0), (r, b), (r2, h - b), (r2 - b, h), (0, h)], seg, m)
def ball(r, seg=14, m=0, lo=-90, hi=90): return lathe([(max(0, r * math.cos(math.radians(a))), r * math.sin(math.radians(a))) for a in np.linspace(lo, hi, max(4, round(seg * (hi - lo) / 360)) + 1)], seg, m)


def tube(path, r, seg=8, m=0, closed=False, caps=True):
    P = np.asarray(path, float); n = len(P); T_ = np.gradient(P, axis=0) if not closed else np.roll(P, -1, 0) - np.roll(P, 1, 0); T_ /= np.linalg.norm(T_, axis=1, keepdims=True); R = np.full(n, r) if np.isscalar(r) else np.asarray(r, float); u = np.array([0, 1., 0]) if abs(T_[0][1]) < .9 else np.array([1., 0, 0]); v = []
    for i in range(n): u = u - T_[i] * (u @ T_[i]); u /= np.linalg.norm(u); w = np.cross(T_[i], u); A = 2 * np.pi * np.arange(seg) / seg; v.append(P[i] + R[i] * (np.outer(np.cos(A), u) + np.outer(np.sin(A), w)))
    v = np.concatenate(v); t = []
    for i in range(n if closed else n - 1):
        j = (i + 1) % n
        for a in range(seg): b = (a + 1) % seg; q = (i * seg + a, i * seg + b, j * seg + b, j * seg + a); t += [(q[0], q[1], q[2]), (q[0], q[2], q[3])]
    if not closed and caps:
        for i, fl in ((0, 1), (n - 1, 0)):
            c = len(v); v = np.r_[v, P[i][None]]; t += [((c, i * seg + (a + 1) % seg, i * seg + a) if fl else (c, i * seg + a, i * seg + (a + 1) % seg)) for a in range(seg)]
    return Part(v, t, m)


def rod(a, b, r=.06, seg=6, m=0): return tube([a, b], r, seg, m)


def prism(poly, depth, b=.05, m=0):
    """Any simple polygon in xy, extruded along z and centred, edges bevelled by Blender."""
    bm = bmesh.new(); vs = [bm.verts.new((x, y, -depth / 2)) for x, y in poly]; f = bm.faces.new(vs); r = bmesh.ops.extrude_face_region(bm, geom=[f]); bmesh.ops.translate(bm, vec=(0, 0, depth), verts=[g for g in r['geom'] if isinstance(g, bmesh.types.BMVert)])
    if b > 0: bmesh.ops.bevel(bm, geom=list(bm.edges), offset=b, segments=1, affect='EDGES', clamp_overlap=True)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces)); bmesh.ops.triangulate(bm, faces=list(bm.faces)); bm.verts.index_update(); p = Part([tuple(v.co) for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces], m)
    a, bb, c = p.v[p.t[:, 0]], p.v[p.t[:, 1]], p.v[p.t[:, 2]]
    if (np.cross(bb, c) * a).sum() < 0: p.t = p.t[:, ::-1]
    bm.free(); return p


def loft(secs, m=0, caps=True):
    """Skins closed sections (each k x 3, same winding)."""
    S = [np.asarray(q, float) for q in secs]; k = len(S[0]); v = np.concatenate(S); t = []
    for i in range(len(S) - 1):
        for a in range(k): b = (a + 1) % k; q = (i * k + a, i * k + b, (i + 1) * k + b, (i + 1) * k + a); t += [(q[0], q[1], q[2]), (q[0], q[2], q[3])]
    if caps:
        for a in range(1, k - 1): t.append((0, a + 1, a)); o = (len(S) - 1) * k; t.append((o, o + a, o + a + 1))
    p = Part(v, t, m); a, b, c = p.v[p.t[:, 0]], p.v[p.t[:, 1]], p.v[p.t[:, 2]]; o = v.mean(0)
    if (np.cross(b - o, c - o) * (a - o)).sum() < 0: p.t = p.t[:, ::-1]
    return p


def quad(w, h, m=0, uv=(0, 0, 1, 1), par=0.0, two=False):
    """Upright rectangle facing +Z, centred in x, standing on y = 0."""
    v = [(-w / 2, 0, 0), (w / 2, 0, 0), (w / 2, h, 0), (-w / 2, h, 0)]; a, b, c, d = uv; U = [(a, b), (c, b), (c, d), (a, d)]; t = [(0, 1, 2), (0, 2, 3)]; p = Part(v, t, m, [[U[i] for i in q] for q in t], par)
    return p + p.rot('y', 180).at(0, 0, -.02) if two else p


def ring(p, n, start=0.0, span=360.0): return merge([p.rot('y', start + span * i / n) for i in range(n)])
def row(p, n, dx=0, dy=0, dz=0): return merge([p.at(dx * i, dy * i, dz * i) for i in range(n)])


def finish(p, ground=True, ao_len=None, crease_deg=52, rays=72):
    """→ dict of vertex arrays: p, n, c (rgb, emission), a (ao, rough, metal, kind), u (uv or window metres), i."""
    ga = 0; PV, PN, UV, MT, PR, I = [], [], [], [], [], []
    for g in np.unique(p.g):
        s = p.g == g; t = p.t[s]; used, inv = np.unique(t, return_inverse=True); q = p.v[used]; t = inv.reshape(-1, 3); _, f, iv = np.unique(np.round(q, 4), axis=0, return_index=True, return_inverse=True); q = q[f]; t = iv.ravel()[t]
        a, b, c = q[t[:, 0]], q[t[:, 1]], q[t[:, 2]]; fn = np.cross(b - a, c - a); L = np.linalg.norm(fn, axis=1, keepdims=True); ok = L[:, 0] > 1e-9; t, fn, L = t[ok], fn[ok], L[ok]; uv, mt, pr = p.uv[s][ok], p.m[s][ok], p.par[s][ok]
        if not len(t): continue
        pv, pn, ix = crease(q, t.astype(np.int64), fn, fn / L, math.cos(math.radians(crease_deg)))
        key = np.c_[ix.ravel(), np.repeat(mt, 3), np.round(uv.reshape(-1, 2) * 4096), np.round(np.repeat(pr, 3) * 255)]; _, f, iv = np.unique(key, axis=0, return_index=True, return_inverse=True); src = ix.ravel()[f]
        PV.append(pv[src]); PN.append(pn[src]); UV.append(uv.reshape(-1, 2)[f]); MT.append(np.repeat(mt, 3)[f]); PR.append(np.repeat(pr, 3)[f]); I.append(iv.reshape(-1, 3) + ga); ga += len(f)
    V, N, U, M, R, I = np.concatenate(PV), np.concatenate(PN), np.concatenate(UV), np.concatenate(MT), np.concatenate(PR), np.concatenate(I)
    size = np.linalg.norm(np.ptp(V, axis=0)); far = ao_len or min(6.0, max(.6, size * .35)); vs = [tuple(x) for x in V]; ts = [tuple(int(k) for k in x) for x in I]
    if ground: k = len(vs); e = size * 2 + 5; y = V[:, 1].min(); vs += [(-e, y, -e), (e, y, -e), (e, y, e), (-e, y, e)]; ts += [(k, k + 2, k + 1), (k, k + 3, k + 2)]
    bvh = BVHTree.FromPolygons(vs, ts, all_triangles=True); D = sphere_dirs(rays); ao = np.ones(len(V))
    for i in range(len(V)):
        c = D @ N[i]; h = 0.0; w = 0.0; o = Vector(V[i] + N[i] * .012 * max(1, size * .05))
        for d, k in zip(D, c):
            if k <= .05: continue
            hit = bvh.ray_cast(o, Vector(d), far); w += k
            if hit[0] is None: h += k
            else: h += k * (hit[3] / far) * .55
        ao[i] = h / max(w, 1e-6)
    pal = np.array([m[1] for m in MATS]); C = np.c_[np.sqrt(pal[M]), [MATS[m][4] for m in M]]; A = np.c_[ao, [MATS[m][2] for m in M], np.where([MATS[m][3] for m in M], 1.0, 0) if False else R, np.array([MATS[m][5] for m in M]) / 255 + np.array([MATS[m][3] for m in M]) * .5]
    return dict(p=V, n=N, c=np.clip(C, 0, 1), a=np.clip(A, 0, 1), u=U, i=I)


def sphere_dirs(n):
    i = np.arange(n) + .5; ph = np.arccos(1 - 2 * i / n); th = math.pi * (1 + 5 ** .5) * i; return np.stack([np.cos(th) * np.sin(ph), np.cos(ph), np.sin(th) * np.sin(ph)], 1)
