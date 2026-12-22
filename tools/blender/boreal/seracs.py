"""Free-standing ice: seracs, wind fins, pressure ridges, blocks, icebergs and the natural arch over the road. Same pipeline and vertex data as the glacier (ice.py), instanced by place.py.

Origin on the ground, y up, metres. The base reaches 4 m below the ground so that pieces can stand on slopes."""
import sys, time, subprocess
import numpy as np
from numba import njit, prange
from common import *
from ice import chisel, surface_nets, shade, sphere, smin, smax, ss, tri
from glb import Glb

@njit(cache=True)
def block(x, y, z, cx, cz, w, d, h, yaw, tx, tz, taper):
    """Upright box, leaning by tx, tz, tapering towards the top."""
    x = x - cx - tx * y; z = z - cz - tz * y; c = math.cos(yaw); s = math.sin(yaw); u = x * c + z * s; v = -x * s + z * c; k = 1 - taper * max(0.0, y) / h
    a = abs(u) - w * k; b = abs(v) - d * k; e = y - h - .22 * u + .15 * v; return smax(smax(a, b, .8), e, .8)

@njit(cache=True)
def shape(kind, P, x, y, z, det):
    d = 1e9; q = 1.0
    if kind == 0 or kind == 4 or kind == 5:      # clusters of blocks
        for k in range(P.shape[0]): d = smin(d, block(x, y, z, P[k, 0], P[k, 1], P[k, 2], P[k, 3], P[k, 4], P[k, 5], P[k, 6], P[k, 7], P[k, 8]), .35)
        q = P[0, 9]
    elif kind == 1:                              # fin: a wave of ice cut by the wind
        u = x / 27.0; h = 17.5 * max(0.0, 1 - abs(u) ** 2.3) ** .8 * (1 + .18 * math.sin(x * .31 + 1) + .10 * math.sin(x * .83)); lean = .010 * y * y + .10 * y
        t = (6.2 * (1 - .82 * min(1.0, max(0.0, y) / max(h, .5))) + .4) * (1 - .55 * u * u); d = smax((abs(z - lean - 2.2 * math.sin(x * .13)) - t) * .85, (y - h) * .7, 1.2); d = max(d, abs(x) - 26.5); q = 1.0
        d += .8 * abs(((y + 1.5 * vn3(x / 14, 0, z / 14, 5)) / 3.6) % 1.0 - .5)
    elif kind == 2:                              # iceberg: table, tilted, undercut at the water
        X = x + .10 * y; Y = y - .10 * x - .05 * z; r = math.sqrt((X / 19.0) ** 2 + (z / 12.5) ** 2); an = math.atan2(z, X); R = 1 + .16 * math.sin(an * 3 + 1) + .10 * math.sin(an * 7); side = (r - R) * 12.0 + 2.6 * math.exp(-(y - .4) ** 2 / 1.6) - .12 * y
        d = smax(side, Y - 9.5 - 2.5 * vn3(x / 9, 0, z / 9, 3), 1.6); t = smax((math.sqrt((x + 15) ** 2 + (z - 6) ** 2) - 7 + .33 * y), y - 19, 1.0); d = smin(d, t, 1.5); q = 1.3
    elif kind == 3:                              # arch over the road, z along the road
        a = 25.0 + 1.2 * math.sin(y * .3); hi = 21.0; w = max(0.0, y) / hi; inner = (abs(x / a) ** 2.5 + abs(w) ** 2.5) ** .4; top = (abs((x + 3) / 47.0) ** 2.3 + (max(0.0, y) / (37.0 + 5 * math.sin(x * .09 + 1))) ** 2.3) ** (1 / 2.3)
        dep = 9.5 + 6.5 * min(1.0, (abs(x) / 44) ** 2) - .10 * max(0.0, y - 14) + 2.2 * vn3(x / 13, y / 12, 3.0, 9); d = smax(smax((1 - inner) * 21.0, (top - 1) * 34.0, 2.5), abs(z + 2.5 * math.sin(x * .07)) - dep, 3.0); q = 1.9
        d += 1.3 * abs(((y + 3 * vn3(x / 25, 0, z / 25, 5)) / 6.0) % 1.0 - .5)
        for k in range(P.shape[0]):              # icicles under the vault
            r = math.sqrt((x - P[k, 0]) ** 2 + (z - P[k, 1]) ** 2); lo = P[k, 2]; e = max((r - (.08 + .16 * max(0.0, y - lo)) * (1 + .12 * math.sin(y * 1.9 + k))) * .9, lo - y)
            if y < 26: d = smin(d, e, .7)
    if det > 0 and d < 6 * q and d > -6 * q:
        wx = 1.0 * vn3(x / 8, y / 8, z / 8, 81); d += det * q * (1.9 * chisel(x + wx, y, z - wx, 9.5 * q, 1.9, 83 + kind, .30) + .50 * chisel(x + wx, y + wx, z, 3.6 * q, 1.6, 93 + kind, .5) + .14 * chisel(x, y + wx, z, 1.4 * q, 1.2, 103 + kind, .7))
    return max(d, -4.0 - y)

@njit(parallel=True, cache=True)
def grid(kind, P, x0, y0, z0, h, nx, ny, nz):
    V = np.empty((nz, nx, ny), np.float32)
    for k in prange(nz):
        for i in range(nx):
            for j in range(ny): V[k, i, j] = shape(kind, P, x0 + i * h, y0 + j * h, z0 + k * h, 1.0)
    return V

@njit(parallel=True, cache=True)
def relax(kind, P, V, h):
    for n in prange(V.shape[0]):
        x, y, z = V[n]; e = .06
        if y < -3.6: continue
        for _ in range(2):
            d = shape(kind, P, x, y, z, 1.0); g = np.array([shape(kind, P, x + e, y, z, 1.0) - d, shape(kind, P, x, y + e, z, 1.0) - d, shape(kind, P, x, y, z + e, 1.0) - d]) / e; l = (g * g).sum()
            if l < .05 or l > 9: break
            s = d / l; s = max(-h * .6, min(h * .6, s)); x -= g[0] * s; y -= g[1] * s; z -= g[2] * s
        V[n, 0] = x; V[n, 1] = y; V[n, 2] = z

@njit(parallel=True, cache=True)
def plain(kind, P, V, N, D, org, h):
    out = np.zeros((V.shape[0], 4), np.float32); e = .7
    for n in prange(V.shape[0]):
        x, y, z = V[n]; g = np.array([shape(kind, P, x + e, y, z, 0.) - shape(kind, P, x - e, y, z, 0.), shape(kind, P, x, y + e, z, 0.) - shape(kind, P, x, y - e, z, 0.), shape(kind, P, x, y, z + e, 0.) - shape(kind, P, x, y, z - e, 0.)]); g /= math.sqrt((g * g).sum()) + 1e-9
        i, j, k = (x - org[0]) / h, (y - org[1]) / h, (z - org[2]) / h; r = 1.7; m = (tri(D, i + r, j, k) + tri(D, i - r, j, k) + tri(D, i, j + r, k) + tri(D, i, j - r, k) + tri(D, i, j, k + r) + tri(D, i, j, k - r)) / 6 - tri(D, i, j, k)
        out[n, 0] = (g[1] * .6 + N[n, 1] * .4) * .5 + .5; out[n, 1] = min(1., max(0., .5 + m / h * 1.1))
    return out

rng = np.random.default_rng(4)
def cluster(n, r, w, h, lean, taper, scale):
    o = []
    for k in range(n):
        a = k * 2.4 + rng.uniform(-.4, .4); q = r * math.sqrt((k + .2) / n); o.append((q * math.cos(a), q * math.sin(a) * .7, w * rng.uniform(.6, 1.2), w * rng.uniform(.5, .95), h * (1 - .62 * (k / n)) * rng.uniform(.8, 1.1), rng.uniform(0, 3), rng.uniform(-lean, lean), rng.uniform(-lean, lean), taper * rng.uniform(.6, 1.2), scale))
    return np.array(o)
RIDGE = np.array([(-14 + 4.1 * k + rng.uniform(-1, 1), rng.uniform(-1.6, 1.6), rng.uniform(2.0, 3.6), rng.uniform(.55, .95), rng.uniform(3.4, 7.6) * (1 - abs(k - 3.4) * .08), rng.uniform(-.5, .5), rng.uniform(-.25, .25), rng.uniform(.25, .7) * (1 if k % 3 else -1), .12, .42) for k in range(8)])
ICICLE = np.array([(x, rng.uniform(-6, 6), 21.0 * max(0.0, 1 - (abs(x) / 25) ** 2.5) ** .4 - rng.uniform(1.2, 4.2) * (1 - .4 * abs(x) / 20)) for x in np.linspace(-19, 19, 34)])
PIECES = {   # kind, parameters, box, voxel, error, crease
    'spire': (0, cluster(6, 8.5, 4.2, 27, .16, .42, 1.0), (-19, 19, -4.8, 33, -17, 17), .48, .34),
    'tower': (0, cluster(3, 4.0, 4.6, 19, .22, .30, .9), (-14, 14, -4.8, 26, -13, 13), .42, .30),
    'fin': (1, np.zeros((1, 10)), (-30, 30, -4.8, 24, -13, 17), .48, .32),
    'ridge': (4, RIDGE, (-21, 21, -4.8, 11, -9, 9), .30, .19),
    'berg': (2, np.zeros((1, 10)), (-28, 28, -4.8, 23, -20, 20), .5, .36),
    'block': (5, cluster(1, 0, 2.2, 3.6, .1, .15, .40), (-5, 5, -4.8, 6.5, -5, 5), .22, .13),
    'blocks': (5, cluster(4, 3.6, 1.7, 3.6, .3, .15, .36), (-7.5, 7.5, -4.8, 6.5, -6.5, 6.5), .22, .15),
    'gate': (3, ICICLE, (-54, 54, -4.8, 46, -21, 21), .62, .33),
}

if __name__ == '__main__':
    g = Glb(); keep = {}
    for name, (kind, P, box, h, err) in PIECES.items():
        x0, x1, y0, y1, z0, z1 = box; nx, ny, nz = int((x1 - x0) / h) + 1, int((y1 - y0) / h) + 1, int((z1 - z0) / h) + 1; V = grid(kind, P, x0, y0, z0, h, nx, ny, nz)
        from scipy.ndimage import label; lb, nl = label(V < 0); cnt = np.bincount(lb.ravel()); cnt[0] = 0; V[(lb > 0) & (cnt[lb] < 400)] = h * .5
        vs, q = surface_nets(V, np.ones((nz, nx), bool)); A = np.array(vs) * h + [x0, y0, z0]; Q = np.array(q, np.int64); T_ = np.concatenate([Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]]); relax(kind, P, A, h)
        T_ = T_[A[T_][:, :, 1].max(1) > -3.7]; b = os.path.join(TMP, 'serac_' + name); A.astype(np.float32).tofile(b + '.p'); T_.astype(np.uint32).tofile(b + '.i'); np.zeros(len(A), np.float32).tofile(b + '.d')
        subprocess.run(['node', os.path.join(HERE, 'simplify.mjs'), b, str(err)], check=True, stdout=subprocess.DEVNULL)
        A = np.fromfile(b + '.op', np.float32).reshape(-1, 3).astype(np.float64); I = np.fromfile(b + '.oi', np.uint32).reshape(-1, 3).astype(np.int64); fn = np.cross(A[I[:, 1]] - A[I[:, 0]], A[I[:, 2]] - A[I[:, 0]]); ar = np.linalg.norm(fn, axis=1, keepdims=True); ok = ar[:, 0] > 1e-6; I, fn = I[ok], fn[ok]; PV, PN, IX = crease(A, I, fn, fn / ar[ok], math.cos(math.radians(27)))
        yy = y0 + np.arange(ny) * h; G = np.minimum(V, yy[None, None, :]).astype(np.float32); c = shade(G, h, PV - [x0, y0, z0], PN, sphere(140), np.array([0., 1., 0.])); c[:, 3] = 1; c[:, 0] *= np.clip((PV[:, 1] + 1.2) / 1.6, .1, 1); c2 = plain(kind, P, PV, PN, V, np.array([x0, y0, z0], float), h)
        if kind != 2: c2[:, 3] = np.clip(1 - (PV[:, 1] - .2) / (2.6 if kind in (0, 1, 3) else 1.1), 0, 1)     # snow drifted against the foot
        if kind == 3:    # two flood lamps at the feet
            for sx in (-1, 1):
                L_ = np.array([sx * 21.0, 1.4, 10.5]); v = L_ - PV; D = np.linalg.norm(v, axis=1); c2[:, 2] += np.clip((v * PN).sum(1) / D * .8 + .2, 0, 1) / (1 + (D / 8.5) ** 2) ** 1.4 * 1.5
        u8 = lambda a: (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8); g.add(name, PV, IX, n=PN, u8={'_ICE': u8(c), '_ICE2': u8(c2)}); keep[name + '.p'] = PV; keep[name + '.i'] = IX; print(name, len(IX), 'tris', len(PV), 'verts', 'box', PV.min(0).round(1), PV.max(0).round(1), 'ao', c[:, 0].mean().round(2), 'thick', c[:, 1].mean().round(2))
    np.savez(os.path.join(TMP, 'serac.npz'), **keep); g.write('serac.glb')
