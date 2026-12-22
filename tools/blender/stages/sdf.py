"""Sculpting with signed distance fields: smooth unions, limbs with free cross-sections, and a surface extractor.
Everything works on arrays of points (n, 3) in metres, y up."""
import numpy as np
import bpy

F = np.float32


def smin(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)


def smax(a, b, k): return -smin(-a, -b, k)
def sstep(a, b, x): x = np.clip((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x)
def bump(x, c, w): return np.exp(-((x - c) / w) ** 2)
def norm(v): return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def noise(p, f, seed=0.):
    """Cheap smooth noise, about -1..1."""
    x, y, z = (p * f).T; s = seed
    return (np.sin(x * 1.7 + 1.3 * np.sin(y * 1.1 + s) + s) + np.sin(y * 1.9 + 1.2 * np.sin(z * 1.3 + 2 * s) + 1.7 * s) + np.sin(z * 1.6 + 1.4 * np.sin(x * .9 + 3 * s) + 2.3 * s)) / 3


def ellipsoid(p, c, r, n=2.):
    q = np.abs(p - np.asarray(c, F)) / np.asarray(r, F); k = (q ** n).sum(-1) ** (1 / n); L = np.linalg.norm(p - np.asarray(c, F), axis=-1); return np.where(k > 1e-3, L * (1 - 1 / np.maximum(k, 1e-3)), -min(r))


def capsule(p, a, b, ra, rb):
    a, b = np.asarray(a, F), np.asarray(b, F); d = b - a; t = np.clip((p - a) @ d / (d @ d), 0, 1); return np.linalg.norm(p - a - t[:, None] * d, axis=1) - (ra + (rb - ra) * t)


def rbox(p, c, half, r):
    q = np.abs(p - np.asarray(c, F)) - (np.asarray(half, F) - r); return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - r


def poly2(x, y, pts):
    """Signed distance to a polygon in the plane."""
    P = np.asarray(pts, F); d = np.full(len(x), 1e9, F); s = np.ones(len(x), F)
    for i in range(len(P)):
        a, b = P[i], P[i - 1]; e = b - a; wx, wy = x - a[0], y - a[1]; t = np.clip((wx * e[0] + wy * e[1]) / (e @ e), 0, 1); d = np.minimum(d, (wx - e[0] * t) ** 2 + (wy - e[1] * t) ** 2)
        c = np.stack([y >= a[1], y < b[1], e[0] * wy > e[1] * wx]); s = np.where(c.all(0) | (~c).all(0), -s, s)
    return s * np.sqrt(d)


class Limb:
    """A curve with sections. radii per station: (+side, -side, front, back). side = reference direction for the first axis."""
    def __init__(s, stations, side=(1, 0, 0), front=(0, 0, 1), n=2.2, k=40):
        q = np.asarray(stations, float); t = np.linspace(0, len(q) - 1, k); i = np.minimum(t.astype(int), len(q) - 2); f = (t - i)[:, None]
        e = np.concatenate([2 * q[:1] - q[1:2], q, 2 * q[-1:] - q[-2:-1]]); a, b, c, d = e[i], e[i + 1], e[i + 2], e[i + 3]
        q = .5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f ** 2 + (3 * b - a - 3 * c + d) * f ** 3)
        s.p, s.r, s.n = q[:, :3].astype(F), q[:, 3:7].astype(F), n; L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(s.p, axis=0), axis=1))]; s.t = (L / L[-1]).astype(F); s.len = L[-1]; s.side = np.asarray(side, F)
        T = np.gradient(s.p, axis=0); T = norm(T); X = norm(s.side - T * (T @ s.side)[:, None]); Y = np.cross(T, X); s.T, s.X, s.Y = T, X, (Y if (Y @ np.asarray(front, F)).mean() > 0 else -Y)

    def coords(s, p):
        """t along, offsets (u to the side, v to the front, w past an end), radii."""
        best = np.full(len(p), 1e9, F); seg = np.zeros(len(p), int); tt = np.zeros(len(p), F)
        for i in range(len(s.p) - 1):
            a, d = s.p[i], s.p[i + 1] - s.p[i]; t = np.clip((p - a) @ d / (d @ d), 0, 1); q = p - a - t[:, None] * d; L = np.einsum('ij,ij->i', q, q); m = L < best; best[m] = L[m]; seg[m] = i; tt[m] = t[m]
        f = tt[:, None]; mix = lambda A: A[seg] * (1 - f) + A[seg + 1] * f
        o = p - mix(s.p); X, Y, T = mix(s.X), mix(s.Y), mix(s.T); r = mix(s.r); return mix(s.t[:, None])[:, 0], np.einsum('ij,ij->i', o, X), np.einsum('ij,ij->i', o, Y), np.einsum('ij,ij->i', o, T), r

    def __call__(s, p, more=None):
        t, u, v, w, r = s.coords(p); ru = np.where(u > 0, r[:, 0], r[:, 1]); rv = np.where(v > 0, r[:, 2], r[:, 3])
        if more is not None: g = more(t, np.arctan2(v, u), p); ru = ru + g; rv = rv + g
        q = ((np.abs(u) / ru) ** s.n + (np.abs(v) / rv) ** s.n + (np.abs(w) / np.minimum(ru, rv)) ** s.n) ** (1 / s.n); L = np.sqrt(u * u + v * v + w * w); return np.where(q > 1e-3, L * (1 - 1 / np.maximum(q, 1e-3)), -np.minimum(ru, rv))


def evaluate(f, p, chunk=400000):
    p = np.asarray(p, F); return np.concatenate([f(p[i:i + chunk]) for i in range(0, len(p), chunk)]).astype(F) if len(p) else np.zeros(0, F)


def gradient(f, p, e=.0015):
    g = np.zeros_like(p, dtype=F)
    for a in range(3): d = np.zeros(3, F); d[a] = e; g[:, a] = evaluate(f, p + d) - evaluate(f, p - d)
    return norm(g)


def extract(f, lo, hi, h):
    """Naive surface nets on a sparse grid. Returns vertices and triangles, outward facing."""
    lo, hi = np.asarray(lo, float), np.asarray(hi, float); B = 4; n = np.ceil((hi - lo) / h / B).astype(int) * B; ax = [lo[i] + h * np.arange(n[i] + 1) for i in range(3)]
    c = [a[::B] for a in ax]; G = np.stack(np.meshgrid(*c, indexing='ij'), -1).reshape(-1, 3); C = evaluate(f, G).reshape([len(a) for a in c])
    D = np.repeat(np.repeat(np.repeat(C[:-1, :-1, :-1], B, 0), B, 1), B, 2); D = np.pad(D, ((0, 1),) * 3, mode='edge')
    near = np.zeros_like(C[:-1, :-1, :-1], bool)
    for i in (0, 1):
        for j in (0, 1):
            for k in (0, 1): near |= np.abs(C[i:C.shape[0] - 1 + i, j:C.shape[1] - 1 + j, k:C.shape[2] - 1 + k]) < h * B * 1.6
    M = np.repeat(np.repeat(np.repeat(near, B, 0), B, 1), B, 2); M = np.pad(M, ((0, 1),) * 3, mode='edge'); M[1:] |= M[:-1]; M[:, 1:] |= M[:, :-1]; M[:, :, 1:] |= M[:, :, :-1]
    I = np.argwhere(M); D[M] = evaluate(f, np.stack([ax[0][I[:, 0]], ax[1][I[:, 1]], ax[2][I[:, 2]]], 1)); S = D < 0
    cs = np.zeros([s - 1 for s in D.shape], np.int8)
    for i in (0, 1):
        for j in (0, 1):
            for k in (0, 1): cs += S[i:S.shape[0] - 1 + i, j:S.shape[1] - 1 + j, k:S.shape[2] - 1 + k]
    act = np.argwhere((cs > 0) & (cs < 8)); idx = np.full(cs.shape, -1); idx[tuple(act.T)] = np.arange(len(act)); acc = np.zeros((len(act), 3)); cnt = np.zeros(len(act))
    for a in range(3):
        b, c_ = (a + 1) % 3, (a + 2) % 3
        for j in (0, 1):
            for k in (0, 1):
                o = np.zeros(3, int); o[b], o[c_] = j, k; e = o.copy(); e[a] = 1; A, Bv = D[tuple((act + o).T)], D[tuple((act + e).T)]; m = (A < 0) != (Bv < 0); t = np.where(m, A / np.where(m, A - Bv, 1), 0); q = np.tile(o.astype(float), (len(act), 1)); q[:, a] = t; acc[m] += q[m]; cnt[m] += 1
    V = lo + (act + acc / cnt[:, None]) * h; T = []
    for a in range(3):
        b, c_ = (a + 1) % 3, (a + 2) % 3; s0 = [slice(None)] * 3; s1 = [slice(None)] * 3; s0[a] = slice(0, -1); s1[a] = slice(1, None); X = S[tuple(s0)] != S[tuple(s1)]; E = np.argwhere(X); E = E[(E[:, b] > 0) & (E[:, c_] > 0) & (E[:, b] < cs.shape[b]) & (E[:, c_] < cs.shape[c_])]
        ob, oc = np.zeros(3, int), np.zeros(3, int); ob[b], oc[c_] = 1, 1; q = np.stack([idx[tuple((E - ob - oc).T)], idx[tuple((E - oc).T)], idx[tuple(E.T)], idx[tuple((E - ob).T)]], 1); fl = ~S[tuple(E.T)]; q[fl] = q[fl][:, ::-1]; q = q[(q >= 0).all(1)]; T += [q[:, [0, 1, 2]], q[:, [0, 2, 3]]]
    T = np.concatenate(T)
    for _ in range(2): V = V - gradient(f, V.astype(F)) * evaluate(f, V)[:, None]
    return V, T


def decimate(V, T, tris, sym=False):
    """Blender's quadric collapse, then back on to the real surface by the caller."""
    me = bpy.data.meshes.new('d'); me.from_pydata(V.tolist(), [], T.tolist()); me.update(); ob = bpy.data.objects.new('d', me); bpy.context.collection.objects.link(ob); md = ob.modifiers.new('d', 'DECIMATE'); md.ratio = min(1, tris / len(T)); md.use_collapse_triangulate = True
    if sym: md.use_symmetry = True; md.symmetry_axis = 'X'
    dg = bpy.context.evaluated_depsgraph_get(); e = ob.evaluated_get(dg).to_mesh(); e.calc_loop_triangles(); v = np.zeros(len(e.vertices) * 3, F); e.vertices.foreach_get('co', v); t = np.zeros(len(e.loop_triangles) * 3, np.int32); e.loop_triangles.foreach_get('vertices', t); bpy.data.objects.remove(ob); return v.reshape(-1, 3).astype(float), t.reshape(-1, 3)
