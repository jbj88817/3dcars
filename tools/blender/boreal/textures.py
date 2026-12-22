"""Tiling detail maps, made offline: wind-carved snow, fractured ice, dawn cloud sheet."""
import subprocess
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates
from PIL import Image
from common import *

def spec(n, lo, hi, beta, seed, stretch=1.0, ang=0.0):
    """Tiling noise with a power spectrum; frequencies in cycles per tile, optionally stretched along an angle."""
    r = np.random.default_rng(seed); k = np.fft.fftfreq(n) * n; KX, KZ = np.meshgrid(k, k); c, s = math.cos(ang), math.sin(ang); a, b = KX * c + KZ * s, -KX * s + KZ * c
    K = np.hypot(a * stretch, b / 1.0); K[0, 0] = 1; A = K ** (-beta / 2) * np.exp(-(lo / np.maximum(K, 1e-6)) ** 4) * np.exp(-(K / hi) ** 4)
    f = np.fft.ifft2(A * np.exp(2j * np.pi * r.random((n, n)))).real; f -= f.mean(); return f / f.std()

def warp(f, dx, dy):
    n = f.shape[0]; a, b = np.mgrid[0:n, 0:n].astype(float); return map_coordinates(f, [a + dy, b + dx], order=1, mode='grid-wrap')

def gradn(h, k):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * .5 * k; gz = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * .5 * k; return gx, gz

def save(name, chans, q=92):
    im = np.stack([np.clip(c, 0, 1) for c in chans], -1); Image.fromarray((im * 255 + .5).astype(np.uint8)).save(os.path.join(TMP, name + '.png'))
    subprocess.run(['cwebp', '-quiet', '-q', str(q), '-m', '6', '-sharp_yuv', os.path.join(TMP, name + '.png'), '-o', os.path.join(OUT, name + '.webp')], check=True); print(name, os.path.getsize(os.path.join(OUT, name + '.webp')) // 1024, 'KB')

def voronoi(n, cells, seed, aniso=1.0):
    """Tiling Voronoi: nearest id, offset to it, distance to the border."""
    from scipy.spatial import cKDTree
    r = np.random.default_rng(seed); p = r.random((cells, 2)); q = np.concatenate([p + [a, b] for a in (-1, 0, 1) for b in (-1, 0, 1)]); ids = np.tile(np.arange(cells), 9)
    g = (np.stack(np.meshgrid(np.arange(n), np.arange(n)), -1) + .5) / n; sc = np.array([1.0, aniso]); d, i = cKDTree(q * sc).query(g.reshape(-1, 2) * sc, k=2, workers=-1)
    a, b = q[i[:, 0]] * sc, q[i[:, 1]] * sc; m = (a + b) / 2; e = np.abs(((g.reshape(-1, 2) * sc - m) * (b - a)).sum(1)) / np.linalg.norm(b - a, axis=1)
    off = g.reshape(-1, 2) - q[i[:, 0]]; return ids[i[:, 0]].reshape(n, n), off.reshape(n, n, 2), e.reshape(n, n)

def snow():
    n = 1024                                            # 20 m tile, wind along +x
    big = spec(n, 2, 14, 2.6, 1, 0.45); mid = spec(n, 8, 60, 2.2, 2, 0.30); fine = spec(n, 40, 300, 1.6, 3, 0.55)
    h = warp(big, mid * 6, big * 14) * .55 + warp(mid, big * 10, mid * 4) * .30
    # sastrugi: steep noses upwind, tapering tails: shear the heights along the wind by their own value
    s = h.copy()
    for _ in range(5): s = warp(h, -s * 9, np.zeros_like(s))
    ridge = np.maximum(s, gaussian_filter(s, (1, 9), mode='wrap')); h = ridge * .8 + s * .2 + fine * .014
    h = np.where(h > .2, h, .2 + (h - .2) * .35)
    gx, gz = gradn(h, 22); shade = np.clip(.5 + (h - gaussian_filter(h, 14, mode='wrap')) * .8, 0, 1)
    save('snow', [gx * .5 + .5, gz * .5 + .5, shade])

def ice():
    n = 1024                                            # 14 m tile; u along the wall, v up
    H = np.zeros((n, n)); SX = np.zeros((n, n)); SY = np.zeros((n, n)); edge = np.zeros((n, n)); r = np.random.default_rng(3)
    wx = spec(n, 1, 6, 3, 11) * 9; wy = spec(n, 1, 6, 3, 12) * 9
    for cells, amp, an, seed in ((14, 1.0, .5, 21), (70, .5, .6, 22), (420, .16, .8, 23)):
        i, off, e = voronoi(n, cells, seed, an); a = r.random((cells, 3)) * 2 - 1; pl = (off[..., 0] * a[i, 0] + off[..., 1] * a[i, 1] * .7) * math.sqrt(cells) * amp + a[i, 2] * .35 * amp
        H += warp(pl, wx, wy); SX += warp(a[i, 0], wx, wy) * amp * .55; SY += warp(a[i, 1], wx, wy) * amp * .42; w = .0016 if cells < 100 else .0011; edge = np.maximum(edge, warp(np.exp(-(e / w) ** 1.2) * (a[i, 2] * .5 + .6), wx, wy) * (.8 if cells < 30 else .35 if cells < 100 else .06))
    H = gaussian_filter(H, .8, mode='wrap'); gx, gz = gradn(H, 3); gx += gaussian_filter(SX, .7, mode='wrap'); gz += gaussian_filter(SY, .7, mode='wrap')
    # hairline fractures: ridges of warped noise, few and long
    cr = np.zeros((n, n))
    for k in range(3):
        f = spec(n, 1, 5, 3.0, 40 + k, .5 + .3 * k, k * .63); f = warp(f, wx * (1 + k * .4), wy); m = smooth(.2, 1.4, spec(n, 1, 5, 3, 60 + k)); cr = np.maximum(cr, np.exp(-np.abs(f) * 60) * m * .7)
    crack = np.clip(np.maximum(edge * .85, cr), 0, 1)
    save('ice_n', [np.tanh(gx) * .5 + .5, np.tanh(gz) * .5 + .5, crack], 93)
    # body: cloudy bubble ice, strata with folds, sparse bubbles strings
    cloud = np.clip(.5 + .28 * warp(spec(n, 1, 90, 2.3, 71), wx * 3, wy * 3), 0, 1)
    v = (np.arange(n)[:, None] / n) * np.ones((1, n)); fold = spec(n, 1, 5, 3.2, 72, 3.0) * .035; r2 = np.random.default_rng(8); lv = r2.random(64); lv = np.convolve(np.r_[lv[-2:], lv, lv[:2]], [.2, .6, .2], 'same')[2:-2]
    q = ((v + fold) % 1) * 64; k0 = q.astype(int) % 64; ft = smooth(.35, .65, q - np.floor(q)); st = lv[k0] * (1 - ft) + lv[(k0 + 1) % 64] * ft; st = np.clip(st + .10 * spec(n, 4, 120, 1.8, 73, .12), 0, 1)
    bub = np.zeros((n, n)); a, b = np.mgrid[0:n, 0:n]
    for _ in range(1500):
        x, y = r2.integers(0, n, 2); s = r2.uniform(.6, 2.0) * (2 if r2.random() < .08 else 1); w = int(s * 3) + 2; yy = np.arange(y - w * 2, y + w * 2 + 1) % n; xx = np.arange(x - w, x + w + 1) % n
        dy = np.arange(-w * 2, w * 2 + 1)[:, None] / 1.9; dx = np.arange(-w, w + 1)[None]; bub[np.ix_(yy, xx)] = np.maximum(bub[np.ix_(yy, xx)], np.exp(-(dx ** 2 + dy ** 2) / s ** 2) * r2.uniform(.4, 1))
    save('ice_b', [cloud, st, bub], 90)

@njit(cache=True)
def cl_d(u, v, w, s):
    """One lens in its own frame (u across the view, v up, w along the view, all in radii): a stack of thin smooth plates with feathered lee edges."""
    u += .10 * vn3(u * 1.3, 0.0, w * 1.3, int(s * 10)); r = math.sqrt(u * u + w * w)
    if r > 1.15: return 0.0
    d = 0.0
    for k in range(4):
        kr = 1.0 - .20 * k * (.7 + .3 * math.sin(s * 1.7 + k)); kh = -.55 + .44 * k; ux = u - .10 * k * math.sin(s * .9 + 1.3 * k); q = (ux * ux + w * w) / (kr * kr)
        if q >= 1: continue
        dome = .42 * (1 - q) ** .8; vv = v - kh - .10 * (1 - q); th = .05 + .16 * (1 - q); e = 1 - abs(vv - dome * .4) / (th + dome * .5)
        if e > 0:
            tear = vn3(u * 2.3 + k, v * 5, w * 1.3, int(s * 10) + 5 + k) * .6 + vn3(u * 6.5 + k, v * 16, w * 3.0, int(s * 10) + 9 + k) * .4; d += min(1.0, e * 1.5) * max(0.0, min(1.0, (1 - q) * 1.7 + tear * .75 * q)) * (.62 + .6 * tear)
    return d

@njit(parallel=True, cache=True)
def cloud_march(W_, H_, sun, L):
    """L: azimuth, elevation, distance, half width, half height, half depth, seed. Each lens is marched in a frame turned to face the viewer."""
    out = np.zeros((H_, W_, 3), np.float32); n_ = L.shape[0]
    for b in prange(H_):
        dy = (b + .5) / H_ * .62; hh = math.sqrt(1 - dy * dy)
        for a in range(W_):
            az = ((a + .5) / W_ - .5) * 6.2831853; Tr = 1.0; lum = 0.0; wt = 0.0
            for q in range(n_):
                l = L[q]; da = az - l[0]
                if da > 3.14159: da -= 6.2831853
                if da < -3.14159: da += 6.2831853
                if abs(da) > .6: continue
                dx = math.sin(da) * hh; dz = math.cos(da) * hh; cy = l[2] * math.sin(l[1]); cz = l[2] * math.cos(l[1])
                ox, oy, oz = 0.0, -cy / l[4], -cz / l[5]; ex, ey, ez = dx / l[3], dy / l[4], dz / l[5]
                A = ex * ex + ey * ey + ez * ez; B = oy * ey + oz * ez; C = oy * oy + oz * oz - 2.2; D = B * B - A * C
                if D <= 0: continue
                t0 = (-B - math.sqrt(D)) / A; t1 = (-B + math.sqrt(D)) / A; sa = sun[3] - l[0]; sx, sy, sz = math.sin(sa) * sun[4], sun[1], math.cos(sa) * sun[4]; st = (t1 - t0) / 56
                for i in range(56):
                    t = t0 + (i + .5) * st; u, v, w = dx * t / l[3], (dy * t - cy) / l[4], (dz * t - cz) / l[5]; r = cl_d(u, v, w, l[6])
                    if r <= .002: continue
                    s = 0.0
                    for k in range(1, 6): kk = k * .13 * l[3]; s += cl_d(u + sx * kk / l[3], v + sy * kk / l[4], w + sz * kk / l[5], l[6])
                    li = math.exp(-s * .75) * .85 + .15 * math.exp(-s * .2); op = 1 - math.exp(-r * st / l[5] * 3.4); lum += Tr * op * li; wt += Tr * op; Tr *= 1 - op
                    if Tr < .01: break
            c = 1 - Tr; out[b, a, 0] = c; out[b, a, 1] = lum / max(wt, 1e-4); out[b, a, 2] = c * c
    return out

def clouds():
    W_, H_ = 4096, 1024; r = np.random.default_rng(12); L = []
    # azimuth in degrees from north, elevation, half width and half height in degrees: placed where the lap looks
    for az, el, wd, ht in ((-44, 13.5, 21, .75), (-36, 16.2, 13, 1.25), (-29, 18.6, 7, .45),
                           (70, 11.2, 26, .60), (82, 13.8, 10, .55), (61, 14.6, 15, .40),
                           (141, 19.5, 9, .55), (150, 16.6, 17, 1.5), (163, 13.6, 24, .55), (172, 18.0, 8, .35),
                           (212, 10.8, 28, .60), (222, 13.0, 12, .40),
                           (254, 20.5, 19, .60), (268, 16.8, 11, 1.05), (246, 17.6, 8, .35), (305, 11.6, 25, .65), (318, 14.2, 10, .42)):
        d = 26.0; L.append((math.radians((az + 180) % 360 - 180), math.radians(el), d, d * math.radians(wd), d * math.radians(ht), d * math.radians(wd) * r.uniform(.45, .7), r.uniform(0, 9)))
    sun = np.array([SUN[0], SUN[1] * .5, SUN[2], math.atan2(SUN[0], -SUN[2]), math.hypot(SUN[0], SUN[2])]); im = cloud_march(W_, H_, sun, np.array(L))
    im = gaussian_filter(im, (1.6, 4.5, 0)) * .55 + gaussian_filter(im, (.7, 1.6, 0)) * .45; save('clouds', [im[..., 0], im[..., 1], im[..., 2]], 90); c = im[::-1]; bg = np.array([.22, .27, .45]); lit = np.array([1.0, .62, .5]); sh = np.array([.32, .33, .5]); k = c[..., 1:2]
    pv = bg * (1 - c[..., :1]) + (sh * (1 - k) + lit * k) * c[..., :1]; Image.fromarray((np.clip(pv, 0, 1) * 255).astype(np.uint8)).resize((2048, 512)).save(os.path.join(SHOTS, '_clouds.png'))

if __name__ == '__main__':
    import sys
    if 'clouds' in sys.argv: clouds(); sys.exit()
    snow(); ice(); clouds()
    ims = [np.asarray(Image.open(os.path.join(TMP, f + '.png')).resize((700, 700))) for f in ('snow', 'ice_n', 'ice_b')]; Image.fromarray(np.concatenate(ims, 1)).save(os.path.join(SHOTS, '_tex.png'))
