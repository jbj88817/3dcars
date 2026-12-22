"""Small modelling kernel for the SHINKAI-9 kit: quads and triangles with material ids, metre UVs, bevels and baked vertex AO.

Space is three.js: Y up, +Z towards the street, metres. `G` collects faces; `finish()` welds, computes normals and bakes AO
with Blender's BVH. Every vertex carries [material, ao, p1, p2] (0..255) which src/tracks/shinkai/city.ts understands.
"""
import math
import numpy as np
import bpy  # noqa: F401  (registers mathutils)
from mathutils import Vector
from mathutils.bvhtree import BVHTree

# material ids shared with src/tracks/shinkai/city.ts
MAT = dict(wall=0, trim=1, metal=2, paint=3, sheet=4, glass=5, lamp=6, lamp2=7, cloth=8, sign=9, leaf=10, black=11, tile=12, lacquer=13,
           screen=14, slab=15, fan=16, lantern=17, person=18, plastic=19, glow=20, grid=21, gold=22, bulb=23, concrete=24, train=25, frost=26, water=27, beacon=28, holo=29, stone=30, skin=31)


def v3(*a):
    return np.array(a, float)


def unit(a):
    a = np.asarray(a, float)
    return a / max(1e-12, np.linalg.norm(a))


class G:
    def __init__(self):
        self.P, self.U, self.M, self.F, self.N = [], [], [], [], []   # per corner arrays, faces as corner counts
        self.xf = np.eye(4)
        self.stack = []

    # ── transforms ──
    def push(self, t=(0, 0, 0), ry=0, rx=0, rz=0, s=1):
        self.stack.append(self.xf.copy())
        c, d = math.cos, math.sin
        Ry = np.array([[c(ry), 0, d(ry)], [0, 1, 0], [-d(ry), 0, c(ry)]])
        Rx = np.array([[1, 0, 0], [0, c(rx), -d(rx)], [0, d(rx), c(rx)]])
        Rz = np.array([[c(rz), -d(rz), 0], [d(rz), c(rz), 0], [0, 0, 1]])
        m = np.eye(4); m[:3, :3] = (Ry @ Rx @ Rz) @ np.diag(np.broadcast_to(np.asarray(s, float), 3)); m[:3, 3] = t
        self.xf = self.xf @ m
        return self

    def pop(self):
        self.xf = self.stack.pop(); return self

    # ── primitives ──
    def face(self, pts, mat, uv=None, p1=0, p2=0, n=None):
        """Planar polygon, counter-clockwise seen from outside."""
        pts = np.asarray(pts, float)
        m = MAT[mat] if isinstance(mat, str) else mat
        nl = np.cross(pts[1] - pts[0], pts[2] - pts[0]) if len(pts) == 3 else np.cross(pts[2] - pts[0], pts[3] - pts[1])
        if uv is None:
            a = np.abs(nl)
            if a[1] >= a[0] and a[1] >= a[2]: uv = pts[:, [0, 2]]
            elif a[0] > a[2]: uv = pts[:, [2, 1]]
            else: uv = pts[:, [0, 1]]
        R = self.xf[:3, :3]
        if np.linalg.det(R) < 0: pts, uv = pts[::-1], np.asarray(uv, float)[::-1]; n = None if n is None else np.asarray(n)[::-1]
        w = pts @ R.T + self.xf[:3, 3]
        self.P.append(w); self.U.append(np.asarray(uv, float)); self.F.append(len(pts))
        self.M.append(np.tile([m, 255, p1, p2], (len(pts), 1)))
        if n is None: self.N.append(np.full((len(pts), 3), np.nan))
        else:
            nn = np.asarray(n, float) @ np.linalg.inv(R); self.N.append(nn / np.maximum(1e-9, np.linalg.norm(nn, axis=1, keepdims=True)))
        return self

    def box(self, x0, y0, z0, x1, y1, z1, mat, skip='', b=0.0, p1=0, p2=0, top=None):
        """Axis box. skip: letters of faces to leave out (x X y Y z Z: low / high side). b: chamfer of the front (+Z) and vertical edges."""
        if x1 < x0: x0, x1 = x1, x0
        if y1 < y0: y0, y1 = y1, y0
        if z1 < z0: z0, z1 = z1, z0
        q = lambda pts, mt=mat: self.face(pts, mt, p1=p1, p2=p2)
        t = top or mat
        if b <= 0 or min(x1 - x0, y1 - y0, z1 - z0) < 2.2 * b:
            if 'Z' not in skip: q([(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)])
            if 'z' not in skip: q([(x1, y0, z0), (x0, y0, z0), (x0, y1, z0), (x1, y1, z0)])
            if 'X' not in skip: q([(x1, y0, z1), (x1, y0, z0), (x1, y1, z0), (x1, y1, z1)])
            if 'x' not in skip: q([(x0, y0, z0), (x0, y0, z1), (x0, y1, z1), (x0, y1, z0)])
            if 'Y' not in skip: q([(x0, y1, z1), (x1, y1, z1), (x1, y1, z0), (x0, y1, z0)], t)
            if 'y' not in skip: q([(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)])
            return self
        # chamfered: front face inset, four slopes around it, chamfered vertical back edges are not visible
        q([(x0 + b, y0 + b, z1), (x1 - b, y0 + b, z1), (x1 - b, y1 - b, z1), (x0 + b, y1 - b, z1)])
        zi = z1 - b
        q([(x0 + b, y1 - b, z1), (x1 - b, y1 - b, z1), (x1, y1, zi), (x0, y1, zi)], t)
        q([(x0, y0, zi), (x1, y0, zi), (x1 - b, y0 + b, z1), (x0 + b, y0 + b, z1)])
        q([(x1 - b, y0 + b, z1), (x1, y0, zi), (x1, y1, zi), (x1 - b, y1 - b, z1)])
        q([(x0, y0, zi), (x0 + b, y0 + b, z1), (x0 + b, y1 - b, z1), (x0, y1, zi)])
        if 'X' not in skip: q([(x1, y0, zi), (x1, y0, z0), (x1, y1, z0), (x1, y1, zi)])
        if 'x' not in skip: q([(x0, y0, z0), (x0, y0, zi), (x0, y1, zi), (x0, y1, z0)])
        if 'Y' not in skip: q([(x0, y1, zi), (x1, y1, zi), (x1, y1, z0), (x0, y1, z0)], t)
        if 'y' not in skip: q([(x0, y0, z0), (x1, y0, z0), (x1, y0, zi), (x0, y0, zi)])
        if 'z' not in skip: q([(x1, y0, z0), (x0, y0, z0), (x0, y1, z0), (x1, y1, z0)])
        return self

    def tube(self, pts, r, mat, n=6, caps=False, p1=0, p2=0, r2=None):
        """Round sweep along a polyline with mitred joints and smooth normals."""
        pts = [np.asarray(p, float) for p in pts]; k = len(pts); L = 0; rings = []
        up = v3(0, 1, 0) if abs(unit(pts[1] - pts[0])[1]) < 0.9 else v3(1, 0, 0)
        for i in range(k):
            a = unit(pts[i] - pts[i - 1]) if i else unit(pts[1] - pts[0]); b = unit(pts[i + 1] - pts[i]) if i < k - 1 else a
            t = unit(a + b); mit = 1 / max(0.35, float(np.dot(t, a)))
            s = unit(np.cross(up, t)); u = np.cross(t, s); up = u
            if i: L += np.linalg.norm(pts[i] - pts[i - 1])
            rr = r if r2 is None else r + (r2 - r) * i / (k - 1)
            ang = [2 * math.pi * j / n for j in range(n + 1)]
            nn = np.array([s * math.cos(q) + u * math.sin(q) for q in ang])
            rings.append((pts[i] + nn * rr * mit, nn, L, rr))
        for i in range(k - 1):
            (A, na, la, ra), (B, nb, lb, rb) = rings[i], rings[i + 1]
            for j in range(n):
                self.face([A[j], A[j + 1], B[j + 1], B[j]], mat, [(j / n * 6.283 * r, la), ((j + 1) / n * 6.283 * r, la), ((j + 1) / n * 6.283 * r, lb), (j / n * 6.283 * r, lb)], p1, p2, [na[j], na[j + 1], nb[j + 1], nb[j]])
        if caps:
            self.face(rings[0][0][:n][::-1], mat, p1=p1, p2=p2); self.face(rings[-1][0][:n], mat, p1=p1, p2=p2)
        return self

    def lathe(self, prof, n, mat, p1=0, p2=0, a0=0.0, a1=2 * math.pi, smooth=True, uv=None, sx=1, sz=1):
        """prof: [(radius, y)...] bottom to top, revolved around Y."""
        prof = np.asarray(prof, float); L = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(prof, axis=0).T))])
        d = np.gradient(prof, axis=0) if smooth else None; full = abs(a1 - a0 - 2 * math.pi) < 1e-6; rm = prof[:, 0].max()
        for i in range(len(prof) - 1):
            (r0, y0), (r1, y1) = prof[i], prof[i + 1]
            for j in range(n):
                q0, q1 = a0 + (a1 - a0) * j / n, a0 + (a1 - a0) * (j + 1) / n
                c0, s0, c1, s1 = math.sin(q0), math.cos(q0), math.sin(q1), math.cos(q1)
                pts = [(r0 * c0 * sx, y0, r0 * s0 * sz), (r0 * c1 * sx, y0, r0 * s1 * sz), (r1 * c1 * sx, y1, r1 * s1 * sz), (r1 * c0 * sx, y1, r1 * s0 * sz)]
                if smooth:
                    f = lambda k, c, s: unit((d[k][1] * c, -d[k][0], d[k][1] * s))
                    nn = [f(i, c0, s0), f(i, c1, s1), f(i + 1, c1, s1), f(i + 1, c0, s0)]
                else: nn = None
                u = [(q0 * rm, L[i]), (q1 * rm, L[i]), (q1 * rm, L[i + 1]), (q0 * rm, L[i + 1])] if uv is None else [(j / n, i / (len(prof) - 1)), ((j + 1) / n, i / (len(prof) - 1)), ((j + 1) / n, (i + 1) / (len(prof) - 1)), (j / n, (i + 1) / (len(prof) - 1))]
                if r0 < 1e-6: pts, u, nn = [pts[0], pts[2], pts[3]], [u[0], u[2], u[3]], nn and [nn[0], nn[2], nn[3]]
                elif r1 < 1e-6: pts, u, nn = pts[:3], u[:3], nn and nn[:3]
                self.face(pts, mat, u, p1, p2, nn)
        return self

    def grid(self, f, nu, nv, mat, uvf=None, p1=0, p2=0, both=False, p1f=None):
        """Smooth sheet from f(u, v) with u, v in 0..1."""
        P = np.array([[f(i / nu, j / nv) for i in range(nu + 1)] for j in range(nv + 1)], float)
        du = np.gradient(P, axis=1); dv = np.gradient(P, axis=0); N = np.cross(du, dv); N /= np.maximum(1e-9, np.linalg.norm(N, axis=2, keepdims=True))
        uv = lambda i, j: uvf(i / nu, j / nv) if uvf else (i / nu, j / nv)
        for j in range(nv):
            for i in range(nu):
                ix = [(j, i), (j, i + 1), (j + 1, i + 1), (j + 1, i)]; u = [uv(b, a) for a, b in ix]; q = p1 if p1f is None else int(p1f((i + .5) / nu, (j + .5) / nv))
                self.face([P[a] for a in ix], mat, u, q, p2, [N[a] for a in ix])
                if both: self.face([P[a] for a in ix[::-1]], mat, u[::-1], q, p2, [-N[a] for a in ix[::-1]])
        return self

    def add(self, o, t=(0, 0, 0), ry=0, s=1):
        """Merge another finished or raw G."""
        c, d = math.cos(ry), math.sin(ry); R = np.array([[c, 0, d], [0, 1, 0], [-d, 0, c]]); A = self.xf[:3, :3] @ R; T = self.xf[:3, :3] @ np.asarray(t, float) + self.xf[:3, 3]
        for P, U, M, F, N in zip(o.P, o.U, o.M, o.F, o.N):
            self.P.append((P * s) @ A.T + T); self.U.append(U); self.M.append(M.copy()); self.F.append(F); self.N.append(N @ A.T)
        return self

    # ── bake ──
    def finish(self, smooth=0, ao=True, rays=40, dist=2.6, extra=None, floor=None):
        F = np.array(self.F); st = np.concatenate([[0], np.cumsum(F)[:-1]])
        P = np.concatenate(self.P); U = np.concatenate(self.U); M = np.concatenate(self.M).astype(int); N = np.concatenate(self.N)
        fn = np.zeros((len(F), 3))
        for i, (s, k) in enumerate(zip(st, F)):
            p = P[s:s + k]; fn[i] = np.cross(p[1] - p[0], p[2] - p[0]) if k == 3 else sum(np.cross(p[j], p[(j + 1) % k]) for j in range(k))
        area = np.linalg.norm(fn, axis=1); good = area > 1e-9; fu = fn / np.maximum(area, 1e-12)[:, None]
        fi = np.repeat(np.arange(len(F)), F); flat = np.isnan(N[:, 0]); N[flat] = fu[fi[flat]]
        if smooth:  # weighted corner normals across soft edges
            _, w = np.unique(np.round(P * 2e3).astype(np.int64), axis=0, return_inverse=True); w = w.ravel(); order = np.argsort(w, kind='stable'); ca = math.cos(math.radians(smooth))
            for g in np.split(order, np.flatnonzero(np.diff(w[order])) + 1):
                g = g[flat[g]]
                if len(g) > 1: m = (fu[fi[g]] @ fu[fi[g]].T) > ca; q = m @ fn[fi[g]]; N[g] = q / np.maximum(1e-9, np.linalg.norm(q, axis=1, keepdims=True))
        tri = []; keep = []
        for i, (s, k) in enumerate(zip(st, F)):
            if good[i]: tri += [(s, s + j, s + j + 1) for j in range(1, k - 1)]
        tri = np.array(tri, int)
        if ao:
            tree_P = P if extra is None else np.concatenate([P, extra[0]]); tree_T = tri if extra is None else np.concatenate([tri, extra[1] + len(P)])
            if floor is not None:
                b = len(tree_P); tree_P = np.concatenate([tree_P, [(-99, floor, -99), (99, floor, -99), (99, floor, 99), (-99, floor, 99)]]); tree_T = np.concatenate([tree_T, [(b, b + 2, b + 1), (b, b + 3, b + 2)]])
            tree = BVHTree.FromPolygons([Vector(p) for p in tree_P], [tuple(int(q) for q in t) for t in tree_T], all_triangles=True)
            key = np.round(np.concatenate([P * 200, N * 8], 1)).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
            i = np.arange(rays) + .5; ph = i * 2.399963; r = np.sqrt(i / rays); D = np.stack([r * np.cos(ph), r * np.sin(ph), np.sqrt(1 - i / rays)], 1)
            cen = np.add.reduceat(P, st) / F[:, None]; res = np.ones(len(first)); emi = {MAT[k] for k in ('lamp', 'lamp2', 'glow', 'bulb', 'lantern', 'screen', 'holo', 'beacon')}
            for q, c in enumerate(first):
                if M[c, 0] in emi: continue
                n = N[c]; t = unit(np.cross((0, 0, 1) if abs(n[2]) < .9 else (1, 0, 0), n)); b = np.cross(n, t); o = P[c] * .985 + cen[fi[c]] * .015 + n * .012; hit = 0.
                for d in D:
                    h = tree.ray_cast(Vector(o), Vector(d[0] * t + d[1] * b + d[2] * n), dist)
                    if h[0] is not None: hit += 1 - .6 * h[3] / dist
                res[q] = 1 - hit / rays
            M[:, 1] = np.round(255 * np.clip(res[inv], 0, 1) ** .9).astype(int)
        # weld
        key = np.round(np.concatenate([P * 2e3, N * 100, U * 400, M], 1)).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
        self.out = dict(pos=P[first].astype(np.float32), nor=N[first].astype(np.float32), uv=U[first].astype(np.float32), mat=np.clip(M[first], 0, 255).astype(np.uint8), idx=inv[tri].astype(np.uint32).ravel())
        return self.out
