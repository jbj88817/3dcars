"""Shared bits for the Boreal Rift world build: track frames, noise, grids. World space is three.js (Y up, metres)."""
import json, math, os
import numpy as np
from numba import njit, prange

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '../../..'))
TMP = os.path.join(ROOT, 'node_modules/.cache/boreal')
OUT = os.path.join(ROOT, 'public/assets/boreal')
SHOTS = os.path.join(ROOT, 'shots/boreal')
for d in (TMP, OUT, SHOTS):
    os.makedirs(d, exist_ok=True)

# towards the sun: azimuth from -Z (north) to +X (east), elevation. Keep in step with look.ts.
SUN_AZ, SUN_EL = math.radians(26), math.radians(9.5)
SUN = np.array([math.sin(SUN_AZ) * math.cos(SUN_EL), math.sin(SUN_EL), -math.cos(SUN_AZ) * math.cos(SUN_EL)])

# inner heightfield: 2 m, outer: 16 m
CX, CZ = 576.0, -848.0
INNER_N, INNER_D = 2049, 2.0
OUTER_N, OUTER_D = 1025, 16.0
LAKE_Y = 47.0


class Track:
    def __init__(self):
        d = json.load(open(os.path.join(TMP, 'track.json')))
        F = d['frames']
        self.length = d['length']; self.startS = d['startS']; self.features = d['features']
        self.s = np.array([f['s'] for f in F]); self.p = np.array([f['pos'] for f in F]); self.t = np.array([f['t'] for f in F])
        self.r = np.array([f['r'] for f in F]); self.u = np.array([f['u'] for f in F]); self.w = np.array([f['width'] for f in F])
        self.curl = np.array([f['curl'] for f in F]); self.flags = np.array([f['flags'] for f in F]); self.n = len(F)

    def zone(self, tag):
        for z in self.features['zones']:
            if z.get('tag') == tag:
                return z['s0'], z['s1']
        raise KeyError(tag)

    def at(self, s):
        return self.p[int(round((s % self.length) / self.length * self.n)) % self.n]

    def idx(self, s):
        return int(round((s % self.length) / self.length * self.n)) % self.n


def lamps(T):
    """Warm flood lamps: x, y, z, strength, reach (m), 1 = stands as a prop. Baked into the ice (ice.py) and stood up as props (written to lamps.ts)."""
    out = []; side = np.cross(T.t, [0, 1, 0]); side /= np.linalg.norm(side, axis=1, keepdims=True)
    def put(s, x, h, k, r, prop=1): i = T.idx(s); out.append((*(T.p[i] + side[i] * x + [0, h, 0]), k, r, prop))
    c0, c1 = T.zone('canyon'); q0, q1 = T.zone('cave'); sd = 1
    for s in np.arange(c0 + 50, q0 - 60, 46): i = T.idx(s); put(s, sd * (T.w[i] / 2 + 4.6), 1.2, 1.35, 13); sd = -sd
    for d, x, k, r in ((40, 25, 2.2, 17), (22, 19, 2.0, 15)):
        for sg in (-1, 1): put(q0 - d, sg * x, 1.4, k, r)
    for s in (q0 + 26, q0 + 62, q1 - 70, q1 - 34):
        for sg in (-1, 1): put(s, sg * (T.w[T.idx(s)] / 2 + 3.2), .6, .8, 9, 0)
    # along the wall-ride, in the frame of the banked road: pools of warm light on the ice above and below it
    for k, s in enumerate(np.arange(q0 + 108, q1 - 108, 34)):
        i = T.idx(s)
        for sg in ((-1, 1) if k % 2 else (-1,)): out.append((*(T.p[i] + T.r[i] * sg * (T.w[i] / 2 + 2.6) + T.u[i] * .9), 1.5, 14, 0))
    return np.array(out)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


@njit(cache=True, inline='always')
def h2(i, j, seed):
    n = (i * 374761393 + j * 668265263 + seed * 1274126177) & 0xffffffff
    n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff
    return ((n ^ (n >> 16)) & 0xffffff) / 16777216.0


@njit(cache=True, inline='always')
def h3(i, j, k, seed):
    n = (i * 374761393 + j * 668265263 + k * 2147483647 + seed * 1274126177) & 0xffffffff
    n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff
    n = ((n ^ (n >> 15)) * 2246822519) & 0xffffffff
    return ((n ^ (n >> 16)) & 0xffffff) / 16777216.0


@njit(cache=True)
def vn2(x, y, seed):
    i = int(math.floor(x)); j = int(math.floor(y)); u = x - i; v = y - j
    u = u * u * u * (u * (u * 6 - 15) + 10); v = v * v * v * (v * (v * 6 - 15) + 10)
    a = h2(i, j, seed) * (1 - u) + h2(i + 1, j, seed) * u
    b = h2(i, j + 1, seed) * (1 - u) + h2(i + 1, j + 1, seed) * u
    return (a * (1 - v) + b * v) * 2 - 1


@njit(cache=True)
def grad2(x, y, seed):
    """Gradient noise, -1..1."""
    i = int(math.floor(x)); j = int(math.floor(y)); fx = x - i; fy = y - j
    u = fx * fx * fx * (fx * (fx * 6 - 15) + 10); v = fy * fy * fy * (fy * (fy * 6 - 15) + 10)
    r = 0.0
    for dj in range(2):
        for di in range(2):
            a = h2(i + di, j + dj, seed) * 6.2831853
            g = math.cos(a) * (fx - di) + math.sin(a) * (fy - dj)
            r += g * (u if di else 1 - u) * (v if dj else 1 - v)
    return r * 1.5


@njit(cache=True)
def vn3(x, y, z, seed):
    i = int(math.floor(x)); j = int(math.floor(y)); k = int(math.floor(z)); u = x - i; v = y - j; w = z - k
    u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w)
    r = 0.0
    for dk in range(2):
        for dj in range(2):
            for di in range(2):
                r += h3(i + di, j + dj, k + dk, seed) * (u if di else 1 - u) * (v if dj else 1 - v) * (w if dk else 1 - w)
    return r * 2 - 1


@njit(parallel=True, cache=True)
def fbm_grid(X0, Z0, d, nx, nz, freq, octs, seed, lac=2.03, gain=0.5, ridged=0):
    out = np.empty((nz, nx), np.float32)
    for a in prange(nz):
        for b in range(nx):
            x = (X0 + b * d) * freq; z = (Z0 + a * d) * freq; s = 0.0; amp = 1.0; tot = 0.0
            for o in range(octs):
                n = grad2(x, z, seed + o)
                if ridged:
                    n = 1 - abs(n) * 2
                s += n * amp; tot += amp; amp *= gain
                x, z = (x * 0.8 - z * 0.6) * lac + 13.7, (x * 0.6 + z * 0.8) * lac - 7.1
            out[a, b] = s / tot
    return out


def sample(H, X0, Z0, d, x, z, order=1):
    from scipy.ndimage import map_coordinates
    return map_coordinates(H, [(np.asarray(z) - Z0) / d, (np.asarray(x) - X0) / d], order=order, mode='nearest')


def hillshade(H, d, sun=SUN, amb=0.35):
    gz, gx = np.gradient(H, d)
    n = np.stack([-gx, np.ones_like(gx), -gz], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return np.clip(n @ sun, 0, 1) * (1 - amb) * 2.2 + amb * n[..., 1]


def save_img(a, path, lo=None, hi=None):
    from PIL import Image
    a = np.asarray(a, float); lo = a.min() if lo is None else lo; hi = a.max() if hi is None else hi
    Image.fromarray((np.clip((a - lo) / (hi - lo + 1e-9), 0, 1) * 255).astype(np.uint8)).save(path)


@njit(cache=True)
def crease(P, I, fn, fu, ca):
    n = P.shape[0]; cnt = np.zeros(n + 1, np.int64)
    for t in range(I.shape[0]):
        for k in range(3): cnt[I[t, k] + 1] += 1
    for a in range(n): cnt[a + 1] += cnt[a]
    fill = cnt[:-1].copy(); inc = np.empty(I.shape[0] * 3, np.int64)
    for t in range(I.shape[0]):
        for k in range(3): inc[fill[I[t, k]]] = t * 3 + k; fill[I[t, k]] += 1
    out = np.empty(I.shape, np.int64); pv = []; pn = []
    for v in range(n):
        a = cnt[v]; b = cnt[v + 1]; first = len(pv)
        for q in range(a, b):
            t = inc[q] // 3; nx = ny = nz = 0.0
            for r in range(a, b):
                u = inc[r] // 3
                if fu[t, 0] * fu[u, 0] + fu[t, 1] * fu[u, 1] + fu[t, 2] * fu[u, 2] > ca: nx += fn[u, 0]; ny += fn[u, 1]; nz += fn[u, 2]
            l = math.sqrt(nx * nx + ny * ny + nz * nz) + 1e-12; nx /= l; ny /= l; nz /= l; hit = -1
            for w in range(first, len(pv)):
                if pn[w][0] * nx + pn[w][1] * ny + pn[w][2] * nz > .9995: hit = w; break
            if hit < 0: hit = len(pv); pv.append((P[v, 0], P[v, 1], P[v, 2])); pn.append((nx, ny, nz))
            out[t, inc[q] % 3] = hit
    A = np.empty((len(pv), 3)); B = np.empty((len(pv), 3))
    for k in range(len(pv)):
        for q in range(3): A[k, q] = pv[k][q]; B[k, q] = pn[k][q]
    return A, B, out
