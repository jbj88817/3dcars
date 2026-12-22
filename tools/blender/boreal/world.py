"""Inner world: heightfield around the track (2 m) and all plan fields the ice volume is carved from. Writes TMP/world.npz."""
import time
import numpy as np
from scipy.ndimage import gaussian_filter, distance_transform_edt, zoom, map_coordinates
from scipy.spatial import cKDTree
from common import *

N, D = INNER_N, INNER_D
X0, Z0 = CX - D * (N - 1) / 2, CZ - D * (N - 1) / 2
GLACIER = [(-1472, -1130), (-1000, -1010), (-640, -960), (-420, -900), (-260, -925), (-110, -893), (20, -925), (99, -945), (190, -965), (296, -1032), (334, -1150), (268, -1290), (214, -1400), (140, -1512),
           (66, -1640), (16, -1750), (0, -1846), (32, -1950), (150, -2070), (420, -2190), (700, -2420), (820, -2900), (-1472, -2900)]
LAKE = [(352, -1180), (330, -1060), (372, -900), (430, -770), (520, -668), (650, -640), (790, -690), (868, -800), (900, -930), (872, -1070), (790, -1180), (660, -1262), (520, -1290), (420, -1268)]
RIVER = [(640, -1960), (440, -1812), (300, -1688), (216, -1607), (158, -1520), (196, -1395), (290, -1300), (400, -1215)]
CHASM = [(-60, -1640, 0.0), (-20, -1672, 30.0), (30, -1716, 62.0), (80, -1761, 84.0), (150, -1828, 84.0), (240, -1905, 76.0), (360, -2010, 60.0), (520, -2150, 40.0)]


def poly_sd(pts, wx, wz):
    """Signed distance (negative inside) to a polygon, on the inner grid, with a domain warp."""
    from PIL import Image, ImageDraw
    k = 1; im = Image.new('L', (N, N), 0)
    ImageDraw.Draw(im).polygon([((x - X0) / D, (z - Z0) / D) for x, z in pts], fill=255)
    m = np.asarray(im) > 127
    sd = (distance_transform_edt(~m) - distance_transform_edt(m)) * D
    sd = gaussian_filter(sd.astype(np.float32), 4)
    a, b = np.mgrid[0:N, 0:N].astype(np.float32)
    return map_coordinates(sd, [a + wz / D, b + wx / D], order=1, mode='nearest').astype(np.float32)


def polyline(pts, X, Z):
    """Distance to a polyline and the interpolated third value."""
    best = np.full(X.shape, 1e9, np.float32); val = np.zeros(X.shape, np.float32)
    P = np.array([p if len(p) == 3 else (*p, 0) for p in pts], float)
    for (ax, az, av), (bx, bz, bv) in zip(P[:-1], P[1:]):
        vx, vz = bx - ax, bz - az; t = np.clip(((X - ax) * vx + (Z - az) * vz) / (vx * vx + vz * vz), 0, 1)
        d = np.hypot(X - ax - t * vx, Z - az - t * vz); m = d < best; best[m] = d[m]; val[m] = (av + t * (bv - av))[m]
    return best, val


def build():
    t0 = time.time(); T = Track()
    x = X0 + np.arange(N) * D; z = Z0 + np.arange(N) * D; X, Z = np.meshgrid(x.astype(np.float32), z.astype(np.float32))
    f = lambda freq, o, seed, **k: fbm_grid(X0, Z0, D, N, N, freq, o, seed, **k)
    # nearest point of the lap in plan
    tree = cKDTree(T.p[:, [0, 2]]); dist, i = tree.query(np.stack([X.ravel(), Z.ravel()], 1), workers=-1)
    dist = dist.reshape(N, N).astype(np.float32); i = i.reshape(N, N)
    rh = T.r[:, [0, 2]]; rl = np.linalg.norm(rh, axis=1, keepdims=True); rn = rh / np.maximum(rl, .2)
    # sideways direction from the plan tangent, so it also works on the wall-ride
    th = T.t[:, [0, 2]]; th = th / np.linalg.norm(th, axis=1, keepdims=True); side = np.stack([-th[:, 1], th[:, 0]], 1)
    lat = (X - T.p[i, 0]) * side[i, 0] + (Z - T.p[i, 2]) * side[i, 1]
    s = T.s[i].astype(np.float32); hw = (T.w[i] / 2).astype(np.float32); ry = T.p[i, 1].astype(np.float32); curl = T.curl[i].astype(np.float32)
    bankslope = (T.r[:, 1] / np.maximum(rl[:, 0], .2))[i].astype(np.float32)
    dd = np.abs(lat); dd = np.where(dist > dd + 6, dist, dd)   # beyond the ends of bends use the true distance

    def zone(tag, a=60, b=60):
        s0, s1 = T.zone(tag); L = T.length; q = np.mod(s - (s0 - a), L)
        return (smooth(0, 2 * a, q) * (1 - smooth(s1 - s0 + a - b, s1 - s0 + a + b, q))).astype(np.float32)

    # ── ground: a smooth surface through the road heights, natural relief away from it, the eroded ranges beyond ──
    sub = np.arange(0, T.n, 8); q = 16
    Xs, Zs = X[::q, ::q], Z[::q, ::q]; num = np.zeros(Xs.shape); den = np.zeros(Xs.shape)
    for k in sub:
        w = 1 / ((Xs - T.p[k, 0]) ** 2 + (Zs - T.p[k, 2]) ** 2 + 55 ** 2) ** 1.6; num += w * T.p[k, 1]; den += w
    C = map_coordinates(num / den, np.mgrid[0:N, 0:N].astype(np.float32) / q, order=3, mode='nearest').astype(np.float32)

    def broad(tag, a=40, b=40):
        """Zone weight that fades smoothly between passes of the lap (inverse-distance average of membership)."""
        s0, s1 = T.zone(tag); L = T.length; qk = np.mod(T.s[sub] - (s0 - a), L); m = smooth(0, 2 * a, qk) * (1 - smooth(s1 - s0 + a - b, s1 - s0 + a + b, qk)); n = np.zeros(Xs.shape)
        for k, mk in zip(sub, m):
            if mk > 0: n += mk / ((Xs - T.p[k, 0]) ** 2 + (Zs - T.p[k, 2]) ** 2 + 30 ** 2) ** 2
        dn = np.zeros(Xs.shape)
        for k in sub: dn += 1 / ((Xs - T.p[k, 0]) ** 2 + (Zs - T.p[k, 2]) ** 2 + 30 ** 2) ** 2
        return map_coordinates(n / dn, np.mgrid[0:N, 0:N].astype(np.float32) / q, order=2, mode='nearest').astype(np.float32)
    outer = np.load(os.path.join(TMP, 'outer.npy')); od = OUTER_D / 2; ox, oz = CX - OUTER_D * (OUTER_N - 1) / 2, CZ - OUTER_D * (OUTER_N - 1) / 2
    O = map_coordinates(outer, [(Z - oz) / od, (X - ox) / od], order=3, mode='nearest').astype(np.float32)
    roll = f(1 / 420, 4, 41) * 26 + f(1 / 120, 4, 47) * 6
    ground = C + roll * smooth(40, 260, dd) - 10 * smooth(60, 400, dd)
    far = smooth(420, 1300, dist); ground = ground * (1 - far) + (O + 14) * far

    # the ridge falls away on both sides; the slalom runs down an open flank
    zr = broad('ridge', 120, 90); drop = np.clip(dist - 20, 0, 230); ground -= zr * (0.50 * drop - 0.00108 * drop ** 2)
    zs = broad('slalom'); ground -= zs * 0.10 * np.clip(dist - 25, 0, 120)

    # lake and its shore
    wx = f(1 / 170, 4, 61) * 38; wz = f(1 / 170, 4, 67) * 38
    lake = poly_sd(LAKE, wx, wz)
    rv, _ = polyline(RIVER, X + wx * .5, Z + wz * .5); rv = rv - (25 + 7 * f(1 / 90, 2, 71))
    water = np.minimum(lake, rv)
    shore = LAKE_Y - 1.2 + np.where(lake > 0, 0.05 * lake + 0.0016 * np.clip(lake, 0, 400) ** 2, 0.10 * lake)
    ground = np.where(lake < 330, np.minimum(ground, shore + 14 * smooth(120, 330, lake)), ground)
    ground = np.maximum(ground, LAKE_Y - 9)

    # ── the road's own strip: flush with the shoulder, then a ploughed bank, then back to the ground ──
    edge = np.where(np.abs(curl) > 1e-4, np.sin(np.clip(np.abs(curl) * hw, 0, 1.5)) / np.maximum(np.abs(curl), 1e-4), hw)
    yl = ry + bankslope * np.clip(lat, -edge, edge)
    n1 = f(1 / 26, 3, 81); bank = 0.55 + 0.75 * smooth(-.3, .5, f(1 / 48, 2, 83)); bank *= 1 - 0.55 * zone('station', 60, 60)
    e = dd - hw; prof = -0.62 + (0.62 + bank) * smooth(1.0, 3.6, e) * (1 - 0.62 * smooth(4.5, 11, e)) + n1 * 0.35 * smooth(2.5, 7, e)
    k = smooth(9, 64, e); strip = yl + prof
    # keep the cut gentle where the ground is much higher or lower
    G = strip * (1 - k) + ground * k

    # levees of the half-pipe
    zp = zone('pipe', 45, 45); crest = 11.5 + 4.5 * f(1 / 60, 3, 87); lev = ry + crest * np.exp(-((dd - 27) / 19) ** 2) * (1 + .25 * f(1 / 18, 2, 91)) + 0.0 * dd
    pk = smooth(12, 17, dd); G = G * (1 - zp * pk * (1 - smooth(50, 90, dd))) + lev * zp * pk * (1 - smooth(50, 90, dd))

    # ── glacier ──
    wx = f(1 / 120, 4, 101) * 34 + f(1 / 34, 3, 103) * 7; wz = f(1 / 120, 4, 107) * 34 + f(1 / 34, 3, 109) * 7
    foot = poly_sd(GLACIER, wx, wz)
    inside = np.clip(-foot, 0, 900)
    cave = (-250.0, -1942.0)
    top = 128 + 34 * smooth(0, 260, inside) + 0.10 * np.clip(inside - 200, 0, 900) + 30 * np.exp(-(((X - cave[0]) ** 2 + (Z - cave[1]) ** 2) / 230 ** 2)) + 12 * f(1 / 260, 3, 113)
    # crevasse bands across the flow, seracs along the front
    flow = (X * 0.55 - Z * 0.83 + 95 * f(1 / 260, 4, 127)) / 36
    cre = np.abs(np.sin(flow * math.pi)) ** 0.35
    top -= (1 - cre) * 20 * smooth(.0, .45, f(1 / 160, 3, 131) + .12) * smooth(12, 60, dd - 24)
    top += 5 * f(1 / 40, 3, 137)
    foot_d = foot
    chasm, chw = polyline(CHASM, X + wx * .55, Z + wz * .55)
    np.savez(os.path.join(TMP, 'world.npz'), lat=lat, dd=dd, dist=dist, s=s, hw=hw, ry=ry, curl=curl, edge=edge.astype(np.float32), yl=yl.astype(np.float32), ground=G.astype(np.float32), foot=foot_d, top=top.astype(np.float32),
             rv=rv.astype(np.float32), lake=lake, chasm=(chasm - chw).astype(np.float32), chw=chw)
    print('world', time.time() - t0, 's')
    im = hillshade(np.where((foot < 0), np.maximum(top, G), G), D)
    im[(lake < 0) | (rv < 0)] = .3; im[dd < hw] = 1.3; im[(chasm < chw)] *= .4
    save_img(im, os.path.join(SHOTS, '_inner.png'), 0, 1.3)


if __name__ == '__main__':
    build()
