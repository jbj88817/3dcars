"""Outer mountains: stream-power fluvial erosion (implicit, Braun & Willett) with uplift, then hillslope limit and snow fill. 16 m grid."""
import sys, time
import numpy as np
from scipy.ndimage import gaussian_filter, zoom
from common import *


@njit(cache=True)
def receivers(h, d, rec, dist, base, it):
    nz, nx = h.shape
    for a in range(nz):
        for b in range(nx):
            i = a * nx + b; rec[i] = i; dist[i] = 1.0
            if base[a, b]:
                continue
            best = 0.0
            for da in (-1, 0, 1):
                for db in (-1, 0, 1):
                    if da == 0 and db == 0:
                        continue
                    aa = a + da; bb = b + db
                    if aa < 0 or bb < 0 or aa >= nz or bb >= nx:
                        continue
                    L = d * (1.41421356 if da and db else 1.0); s = (h[a, b] - h[aa, bb]) / L * (0.72 + 0.56 * h3(aa, bb, it, 5))
                    if s > best:
                        best = s; rec[i] = aa * nx + bb; dist[i] = L


@njit(cache=True)
def stack_order(rec, n):
    nd = np.zeros(n + 1, np.int64)
    for i in range(n):
        if rec[i] != i:
            nd[rec[i] + 1] += 1
    for i in range(n):
        nd[i + 1] += nd[i]
    fill = nd[:-1].copy(); don = np.empty(n, np.int64)
    for i in range(n):
        if rec[i] != i:
            don[fill[rec[i]]] = i; fill[rec[i]] += 1
    st = np.empty(n, np.int64); q = 0; tmp = np.empty(n, np.int64)
    for i in range(n):
        if rec[i] == i:
            top = 0; tmp[0] = i; top = 1
            while top:
                top -= 1; c = tmp[top]; st[q] = c; q += 1
                for k in range(nd[c], nd[c + 1]):
                    tmp[top] = don[k]; top += 1
    return st


@njit(cache=True)
def erode(h, U, K, d, m, dt, iters, base, maxslope):
    nz, nx = h.shape; n = nz * nx; rec = np.empty(n, np.int64); dist = np.empty(n); H = h.ravel().copy(); Uf = U.ravel(); Kf = K.ravel(); Bf = base.ravel()
    A = np.empty(n)
    for it in range(iters):
        receivers(H.reshape(nz, nx), d, rec, dist, base, it)
        st = stack_order(rec, n)
        A[:] = d * d
        for q in range(n - 1, -1, -1):
            i = st[q]
            if rec[i] != i:
                A[rec[i]] += A[i]
        for q in range(n):
            i = st[q]; r = rec[i]
            if Bf[i]:
                continue
            H[i] += Uf[i] * dt
            if r != i:
                f = Kf[i] * dt * A[i] ** m / dist[i]
                H[i] = (H[i] + f * H[r]) / (1 + f)
                lim = H[r] + maxslope * dist[i] * (0.62 + 0.76 * h2(i // nx, i % nx, 9))
                if H[i] > lim:
                    H[i] = lim
    return H.reshape(nz, nx)


@njit(cache=True)
def thermal(h, d, tan, iters):
    nz, nx = h.shape
    for it in range(iters):
        g = h.copy()
        for a in range(1, nz - 1):
            for b in range(1, nx - 1):
                for da, db in ((0, 1), (1, 0), (0, -1), (-1, 0)):
                    s = h[a, b] - h[a + da, b + db] - tan * d
                    if s > 0:
                        g[a, b] -= s * 0.12; g[a + da, b + db] += s * 0.12
        h = g
    return h


def build():
    N, D = OUTER_N, OUTER_D; X0, Z0 = CX - D * (N - 1) / 2, CZ - D * (N - 1) / 2
    x = X0 + np.arange(N) * D; z = Z0 + np.arange(N) * D; X, Z = np.meshgrid(x, z)
    wx = fbm_grid(X0, Z0, D, N, N, 1 / 2600, 3, 11) * 900; wz = fbm_grid(X0, Z0, D, N, N, 1 / 2600, 3, 23) * 900
    # the basin that holds the circuit, open towards the sun
    dx, dz = X - CX, Z - CZ; R = np.hypot(dx * 1.0 + wx, dz * 1.05 + wz)
    az = np.arctan2(dx, -dz); da = np.angle(np.exp(1j * (az - SUN_AZ)))
    gate = np.exp(-(da / 0.34) ** 2)
    rin = 1750 + 900 * gate + 300 * np.sin(az * 3 + 1.0)
    ring = smooth(rin, rin + 1900, R)
    # uplift: strong in the ranges, two massifs that carry the panorama, a low saddle under the sun
    U = ring * (0.30 + 0.95 * smooth(-0.45, 0.6, fbm_grid(X0, Z0, D, N, N, 1 / 2300, 3, 5)))
    def massif(azd, dist, rad, k):
        a = math.radians(azd); px, pz = CX + math.sin(a) * dist, CZ - math.cos(a) * dist
        return k * np.exp(-(((X - px + wx * .6) ** 2 + (Z - pz + wz * .6) ** 2) / rad ** 2))
    U += massif(-14, 5300, 1200, 1.0) + massif(-42, 4700, 1300, 0.7) + massif(62, 5200, 1400, 0.85) + massif(150, 5000, 1500, 0.8) + massif(205, 4600, 1300, 0.75) + massif(105, 5600, 1300, 0.55) + massif(-95, 4300, 1500, 0.9) + massif(248, 5400, 1200, .5)
    U *= (1 - 0.60 * gate)
    U = np.clip(U, 0, None)
    K = 0.20 * (1 + 0.5 * fbm_grid(X0, Z0, D, N, N, 1 / 900, 3, 77))
    base = (ring < 0.015) | (np.hypot(dx, dz) > 8150)
    h = 60 + 8 * fbm_grid(X0, Z0, D, N, N, 1 / 500, 5, 3).astype(np.float64) + ring * 40
    t = time.time()
    # coarse start, then finer grids: 64 → 16 → 8 m
    c = 4; hc = h[::c, ::c].copy(); hc = erode(hc, U[::c, ::c] * 22, K[::c, ::c], D * c, 0.42, 1.0, 160, base[::c, ::c], 1.15)
    h = zoom(hc, (N / hc.shape[0],) * 2, order=1)[:N, :N] + 9 * fbm_grid(X0, Z0, D, N, N, 1 / 120, 3, 9) * smooth(0, .3, ring)
    h = erode(h, U * 22, K, D, 0.42, 1.0, 90, base, 1.3)
    D2, N2 = D / 2, 2 * N - 1
    up = lambda a: zoom(a, (N2 / N,) * 2, order=1, grid_mode=False)
    gy, gx = np.gradient(gaussian_filter(h, 2), D); slope = np.hypot(gx, gy)
    # rock ribs and gullies on the steep faces, then a last pass of water to carve them in
    h2_ = zoom(h, (N2 / N,) * 2, order=3); st = up(smooth(.35, .95, slope))
    h2_ += st * (30 * fbm_grid(X0, Z0, D2, N2, N2, 1 / 210, 5, 31, ridged=1) - 9)
    h = erode(h2_, up(U) * 22, up(K), D2, 0.42, 1.0, 14, up(base.astype(float)) > .5, 1.7)
    h = thermal(h, D2, 1.25, 6); D = D2; N = N2; ring = up(ring)
    print('erosion', time.time() - t, 's  max', h.max())
    # snow fills the concavities and rounds the low ground; crests stay sharp
    g = gaussian_filter(h, 3.5); conc = np.clip((g - h) / 12, 0, 1); h = h + (g - h) * 0.6 * conc
    low = 1 - smooth(140, 420, h); h = h * (1 - low * .8) + gaussian_filter(h, 12) * low * .8
    # keep the ranges under the sun: they may rise to about 3.5° below it as seen from the circuit
    x = X0 + np.arange(N) * D; z = Z0 + np.arange(N) * D; X, Z = np.meshgrid(x, z); u = (X - CX) * math.sin(SUN_AZ) - (Z - CZ) * math.cos(SUN_AZ); v = (X - CX) * math.cos(SUN_AZ) + (Z - CZ) * math.sin(SUN_AZ)
    cap = 70 + 0.104 * np.clip(u - 700, 0, None); wv = (1 - smooth(1500, 3000, np.abs(v))) * smooth(0, 800, u); over = np.clip(h - cap, 0, None)
    h = h - wv * (over - 90 * (1 - np.exp(-over / 420)))
    np.save(os.path.join(TMP, 'outer.npy'), h.astype(np.float32))
    np.save(os.path.join(TMP, 'outer_ring.npy'), ring.astype(np.float32))
    return h


if __name__ == '__main__':
    h = build()
    save_img(hillshade(h, OUTER_D / 2), os.path.join(SHOTS, '_outer.png'), 0, 1.4)
