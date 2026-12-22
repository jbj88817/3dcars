"""The glacier as one solid: rift canyon, frozen waterfall, ice cathedral, crevasse, river cliffs, half-pipe.

A signed distance function is evaluated on a voxel grid, fractured by planar Voronoi "chisels" (flat facets, sharp breaks), meshed
with surface nets, relaxed onto the exact surface, simplified (meshopt, simplify.mjs) and shaded per vertex (AO, thickness, inner light).
"""
import sys, time, subprocess
import numpy as np
from numba import njit, prange
from scipy.ndimage import distance_transform_edt, binary_dilation
from common import *

W = np.load(os.path.join(TMP, 'world.npz')); GX0 = CX - INNER_D * (INNER_N - 1) / 2; GZ0 = CZ - INNER_D * (INNER_N - 1) / 2
T = Track(); L = T.length
s_can0, s_can1 = T.zone('canyon'); s_cave0, s_cave1 = T.zone('cave'); s_pipe0, s_pipe1 = T.zone('pipe'); s_br0, s_br1 = T.zone('bridge')
FLOOR = 65.0                      # mirror-ice floor of the cathedral
# fields stacked for cheap sampling: 0 lat 1 dd 2 s 3 hw 4 ry 5 curl 6 ground 7 foot 8 top 9 river 10 chasm 11 chasm half width 12 dist 13 edge 14 yl
FI = np.stack([W[k] for k in ('lat', 'dd', 's', 'hw', 'ry', 'curl', 'ground', 'foot', 'top', 'rv', 'chasm', 'chw', 'dist', 'edge', 'yl')], -1).astype(np.float32)

# frames of the cave section, every 4 m
ci = np.arange(T.idx(s_cave0 - 60), T.idx(s_cave1 + 60), 2)
CF = np.concatenate([T.p[ci], T.r[ci], T.u[ci], T.w[ci][:, None], T.s[ci][:, None], T.t[ci]], 1).astype(np.float64)
wi = np.arange(T.idx(2175), T.idx(2575)); wp = T.p[wi]
# centre of the cavern: least-squares circle through the wall-ride
A = np.c_[2 * wp[:, 0], 2 * wp[:, 2], np.ones(len(wp))]; sol = np.linalg.lstsq(A, (wp[:, [0, 2]] ** 2).sum(1), rcond=None)[0]
CC = np.array([sol[0], sol[1]]); RC = math.sqrt(sol[2] + CC @ CC)
# radius of the road around the centre by angle, constant where there is no road
ai = np.arange(T.idx(2070), T.idx(2680)); ang = np.arctan2(T.p[ai, 2] - CC[1], T.p[ai, 0] - CC[0]); rad = np.hypot(T.p[ai, 0] - CC[0], T.p[ai, 2] - CC[1])
RT = np.full(360, RC * 0.93); wgt = np.zeros(360)
for a, r in zip(ang, rad):
    k = int((a + math.pi) / (2 * math.pi) * 360) % 360
    if r < RC * 1.10: RT[k] = r; wgt[k] = 1
RT = np.convolve(np.r_[RT[-8:], RT, RT[:8]], np.ones(17) / 17, 'valid')
print('cavern centre', CC.round(1), 'radius', round(RC, 1), 'road angles', wgt.sum())
# waterfall frame: origin at the gate, a = across (right), b = towards the viewer
gi = T.idx(s_cave0 + 6); GP = T.p[gi]; GA = T.r[gi]; GB = -T.t[gi]
rng = np.random.default_rng(5)
COLS = []   # frozen falls: across, out, radius, tip height above the road (0 = down to the floor), flare
for layer, (n, o0, o1, r0, r1) in enumerate(((20, 0, 5, 3.4, 6.0), (30, 6, 13, 1.9, 4.2), (22, 12, 18, 1.5, 2.8))):
    for k in range(n):
        a = -64 + 128 * (k + rng.uniform(.1, .9)) / n; inp = abs(a) < 17.0; e = max(0.0, 1 - (abs(a) / 17.0) ** 2.4) ** .42; tip = 14.6 * e + rng.uniform(.4, 7.5) + layer * 1.5
        if layer == 2 and not inp and rng.random() < .45: tip = rng.uniform(12, 34); inp = True
        COLS.append((a, rng.uniform(o0, o1), rng.uniform(r0, r1) * (.72 if inp else 1), tip if inp else 0.0, rng.uniform(.5, 1.5)))
COLS = np.array(COLS)
# columns inside the cathedral: x, z, radius
PIL = []
for a, rr, r0 in ((25, .60, 6.5), (58, .76, 8.5), (4, .82, 7.5), (82, .52, 4.5), (-20, .70, 5.0)):
    t = math.radians(a) + math.atan2((T.at(2030) + T.at(2720))[2] / 2 - CC[1], (T.at(2030) + T.at(2720))[0] / 2 - CC[0]) - math.radians(35)
    PIL.append((CC[0] + math.cos(t) * RC * rr, CC[1] + math.sin(t) * RC * rr, r0))
PIL = np.array(PIL)
# natural arches over the canyon: s, height of the soffit above the road, thickness, length along the road
ARCH = np.array([(1392.0, 27.0, 12.0, 15.0), (1700.0, 31.0, 15.0, 21.0)])
SKY = np.array([(CC[0] + 34, CC[1] + 8, 13.0, 27.0, 0.6), (CC[0] - 46, CC[1] - 40, 8.0, 17.0, -0.5)])   # openings in the roof: x, z, half sizes, angle
ROOF = 62.0

@njit(cache=True, inline='always')
def ss(a, b, x):
    t = (x - a) / (b - a)
    t = 0.0 if t < 0 else 1.0 if t > 1 else t
    return t * t * (3 - 2 * t)

@njit(cache=True, inline='always')
def smin(a, b, k):
    h = max(k - abs(a - b), 0.0) / k
    return min(a, b) - h * h * k * 0.25

@njit(cache=True, inline='always')
def smax(a, b, k):
    return -smin(-a, -b, k)

@njit(cache=True)
def chisel(x, y, z, sc, ys, seed, tilt):
    """Planar facets: every Voronoi cell shears the surface with its own plane. About -0.5..0.5 in units of sc."""
    qx = x / sc; qy = y / (sc * ys); qz = z / sc; i = int(math.floor(qx)); j = int(math.floor(qy)); k = int(math.floor(qz)); best = 1e9; bi = 0; bj = 0; bk = 0; ox = oy = oz = 0.0
    for dk in range(-1, 2):
        for dj in range(-1, 2):
            for di in range(-1, 2):
                a = i + di; b = j + dj; c = k + dk
                cx = a + 0.5 + (h3(a, b, c, seed) - .5) * .9; cy = b + 0.5 + (h3(a, b, c, seed + 1) - .5) * .9; cz = c + 0.5 + (h3(a, b, c, seed + 2) - .5) * .9
                d = (qx - cx) ** 2 + (qy - cy) ** 2 + (qz - cz) ** 2
                if d < best: best = d; bi = a; bj = b; bk = c; ox = qx - cx; oy = qy - cy; oz = qz - cz
    n1 = h3(bi, bj, bk, seed + 3) * 6.2831853; e = (h3(bi, bj, bk, seed + 4) - .5) * 2 * tilt; o = h3(bi, bj, bk, seed + 5) - .5
    c = math.sqrt(max(0.0, 1 - e * e))
    return (ox * math.cos(n1) * c + oz * math.sin(n1) * c + oy * e) * 0.8 + o * 0.7

@njit(cache=True)
def fields(FI, x, z, out):
    fx = (x - GX0) / 2.0; fz = (z - GZ0) / 2.0; i = int(fx); j = int(fz)
    i = min(max(i, 0), FI.shape[1] - 2); j = min(max(j, 0), FI.shape[0] - 2); u = fx - i; v = fz - j
    # s, hw etc. may jump on the medial axis; far from the road it does not matter
    for q in range(FI.shape[2]):
        out[q] = (FI[j, i, q] * (1 - u) + FI[j, i + 1, q] * u) * (1 - v) + (FI[j + 1, i, q] * (1 - u) + FI[j + 1, i + 1, q] * u) * v
    out[2] = FI[j + (1 if v > .5 else 0), i + (1 if u > .5 else 0), 2]

@njit(cache=True)
def sdf(FI, CF, RT, COLS, PIL, ARCH, SKY, f, x, y, z, detail):
    """> 0 air, < 0 ice. `f` holds the plan fields at (x, z)."""
    lat = f[0]; dd = f[1]; s = f[2]; hw = f[3]; ry = f[4]; curl = f[5]; g = f[6]; foot = f[7]; top = f[8]; rv = f[9]; ch = f[10]; chw = f[11]; edge = f[13]; yl = f[14]
    # ground and glacier body; the front leans back and bulges
    lean = foot + 0.13 * (y - g) + 5.0 * vn3(x / 31, y / 24, z / 31, 7) + 2.0 * vn3(x / 11, y / 9, z / 11, 8)
    # horizontal ledges in the front: old melt lines
    lean += 1.6 * abs(((y + 3.0 * vn3(x / 60, 0, z / 60, 9)) / 11.0) % 1.0 - 0.5)
    dg = (y - g) * 0.85; di = smax((y - top) * 0.8, lean * 0.92, 5.0); rim = top - y
    d = smin(dg, di, 2.0); amp = ss(0.0, 7.0, rim) * ss(0.4, 5.0, y - g); smo = 0.0
    if foot > 6: amp = 0.0
    can = ss(s_can0 - 80, s_can0 - 10, s) * (1 - ss(s_cave0 - 4, s_cave0 + 10, s)); y_ = y - ry; v = 1e9
    if can > 0 and dd < 120:
        sd = 1.0 if lat > 0 else -1.0
        w = hw + 6.5 + 7.5 * vn2(s / 58.0, sd * 7.3, 21) + 4.5 * vn2(s / 23.0, sd * 3.1, 22)
        w += max(0.0, y_) * (0.10 + 0.16 * (0.5 + 0.5 * vn2(s / 90.0, sd * 1.7, 23)))
        # undercut and overhanging shoulders
        w += 4.2 * math.sin((y_ + 14 * vn2(s / 75.0, sd * 5.0, 24)) * 0.115) * ss(6.0, 18.0, y_)
        w += 2.4 * abs(((y_ + 5 * vn2(s / 50.0, sd, 26)) / 10.5) % 1.0 - 0.5) * ss(5.0, 14.0, y_)
        # plunge basin in front of the falls, wide mouth
        w += 34 * ss(s_cave0 - 135, s_cave0 - 40, s) + 22 * (1 - ss(s_can0 - 30, s_can0 + 80, s))
        v = dd - w
        floor = -0.55 + 0.26 * max(0.0, dd - hw - 3.0) + 1.3 * ss(2.0, 7.0, dd - hw) * (0.5 + 0.5 * vn2(x / 7, z / 7, 27))
        v = smax(v, floor - (y - yl), 2.5)
        for q in range(ARCH.shape[0]):   # natural bridges
            a = ARCH[q]; e = abs(s - a[0] - 0.14 * lat) - a[3] * (0.55 + 0.45 * (dd / 28) ** 2) - 3 * vn3(x / 9, y / 9, z / 9, 31)
            lo = a[1] - 0.012 * lat * lat - y_ + 3 * vn3(x / 13, 0, z / 13, 33); hi = y_ - a[1] - a[2] - 0.018 * lat * lat
            v = max(v, -smax(e, smax(lo, hi, 6.0), 6.0))
        if s > s_cave0 - 4: v = max(v, s - s_cave0 + 4)
        d = smax(d, -v, 3.0)
    # cathedral
    way = 1e9; ax = x - CC[0]; az = z - CC[1]; pr = math.sqrt(ax * ax + az * az)
    if pr < 330 and s_cave0 - 60 < s < s_cave1 + 200:
        an = (math.atan2(az, ax) + math.pi) / 6.2831853 * 360; k0 = int(an) % 360; ft = an - math.floor(an); R = RT[k0] * (1 - ft) + RT[(k0 + 1) % 360] * ft + 1.2
        ys = y - 88.0
        if ys > 0: cav = math.sqrt(pr * pr + (ys * R / ROOF) ** 2 * (1.0 if ys < ROOF else 1.0)) - R; cav *= 0.8
        else: cav = pr - R + 0.55 * min(0.0, ys + 10)
        cav += 6 * vn3(x / 42, y / 30, z / 42, 41) + 2.5 * vn3(x / 15, y / 12, z / 15, 42)
        cav = max(cav, FLOOR - 1.5 - y)
        # road tube: nearest frame
        bd = 1e18; bi = 0
        for q in range(CF.shape[0]):
            t = (x - CF[q, 0]) ** 2 + (y - CF[q, 1]) ** 2 + (z - CF[q, 2]) ** 2
            if t < bd: bd = t; bi = q
        px = x - CF[bi, 0]; py = y - CF[bi, 1]; pz = z - CF[bi, 2]
        lx = px * CF[bi, 3] + py * CF[bi, 4] + pz * CF[bi, 5]; lh = px * CF[bi, 6] + py * CF[bi, 7] + pz * CF[bi, 8]; lt = px * CF[bi, 11] + py * CF[bi, 12] + pz * CF[bi, 13]; cw = CF[bi, 9] / 2; cs = CF[bi, 10]
        r = cw + 7.0 + 3 * vn2(cs / 30, 0.0, 43) + 2 * vn2(cs / 11, 5.0, 44)
        # arched profile for the way in and out
        tube = math.sqrt(lx * lx + (max(0.0, lh) * r / 21.0) ** 2) - r + 1.5 * vn3(x / 8, y / 8, z / 8, 45); tube = smax(tube, -1.3 - lh, 1.5); tube = max(tube, abs(lt) - 6)
        lat2 = abs(lx) - cw - 2.2
        ledge = max(max(lat2, -1.6 - lh), lh - 26.0)
        v2 = smin(cav, min(tube, ledge), 5.0)
        # sky lights
        for q in range(SKY.shape[0]):
            a = SKY[q]; c = math.cos(a[4]); sn = math.sin(a[4]); u1 = (x - a[0]) * c + (z - a[1]) * sn; v1 = -(x - a[0]) * sn + (z - a[1]) * c; gr = 1 + 0.012 * (y - 130)
            sh = (math.sqrt((u1 / a[2]) ** 2 + (v1 / a[3]) ** 2) - gr) * a[2] * 0.8 + 2.4 * vn3(x / 9, y / 14, z / 9, 46); v2 = smin(v2, max(sh, 118 - y), 6.0)
        d = smax(d, -v2, 2.0); amp = max(amp * ss(0, 9, abs(v2) + 1), ss(12.0, 0.0, abs(v2)) * ss(0.3, 4.0, y - FLOOR) * 0.8)
        # hanging ice
        if pr < R and y > 96:
            gx = math.floor(x / 11.0); gz = math.floor(z / 11.0)
            for a in (-1, 0, 1):
                for b in (-1, 0, 1):
                    i = int(gx) + a; j = int(gz) + b; h = h2(i, j, 51)
                    if h < 0.55: continue
                    cx = (i + .2 + .6 * h2(i, j, 52)) * 11; cz = (j + .2 + .6 * h2(i, j, 53)) * 11; rr = math.sqrt((cx - CC[0]) ** 2 + (cz - CC[1]) ** 2) / R
                    if rr > .97: continue
                    ceil = 88 + ROOF * math.sqrt(1 - rr * rr); ln = (9 + 78 * (h - .55) ** 1.4) * (1.15 - .5 * rr); tip = ceil - ln
                    if y < tip - 3: continue
                    q_ = math.sqrt((x - cx) ** 2 + (z - cz) ** 2); th = math.atan2(z - cz, x - cx); rad = (0.45 + (y - tip) * 0.115 + 0.0042 * max(0.0, y - tip) ** 2) * (1 + .15 * math.sin(th * 5 + i) + .08 * math.sin(th * 9 + y * .3)) * (1 + .10 * math.sin(y * .7 + i * 2))
                    d = smin(d, max((q_ - rad) * .9, tip - y), 2.2)
        for q in range(PIL.shape[0]):
            q_ = math.sqrt((x - PIL[q, 0]) ** 2 + (z - PIL[q, 1]) ** 2); th = math.atan2(z - PIL[q, 1], x - PIL[q, 0]); h = (y - 100) / 40.0
            rad = PIL[q, 2] * (1 + 1.5 * h * h) * (1 + .13 * math.sin(th * 7 + q + y * .02) + .08 * math.sin(th * 13 + q * 3)) * (0.9 + 0.12 * math.sin(y * .33 + q * 2))
            e = (q_ - rad) * .8
            if e < 8: d = smin(d, e, 5.0); amp *= ss(-1.0, 6.0, e)
        # way through is always clear
        way = max(((abs(lx) / (cw + 5.0)) ** 2.6 + (max(0.0, lh) / 18.0) ** 2.6) ** .3846 * 15 - 15, max(-1.7 - lh, abs(lx) - cw - 2.2 if lh < 1.5 else -99.0)); d = max(d, -way)
    # frozen falls over the gate
    qx = x - GP[0]; qz = z - GP[2]; ga = qx * GA[0] + qz * GA[2]; gb = qx * GB[0] + qz * GB[2]
    if abs(ga) < 78 and -14 < gb < 34 and y < top + 4:
        yy = y - GP[1]; Hh = top - GP[1]; e = 1e9
        for q in range(COLS.shape[0]):
            c = COLS[q]
            if abs(ga - c[0]) > 14: continue
            u = min(max(yy / Hh, 0.0), 1.0); out = c[1] + 5.5 * (1 - u) ** 2 + (3 if c[3] == 0 else 0) * (1 - u) + 1.2 * math.sin(yy * .16 + q)
            th = math.atan2(gb - out, ga - c[0]); r = c[2] * (1 + .15 * math.sin(th * 5 + q) + .08 * math.sin(th * 11 + q * 2)) * (0.92 + 0.13 * math.sin(yy * .42 + q * 1.7))
            if c[3] == 0: r *= 1 + c[4] * max(0.0, 1 - yy / 16) ** 2
            else: r = min(r, .12 + (yy - c[3]) * 0.15)
            t = math.sqrt((ga - c[0]) ** 2 + (gb - out) ** 2) - r
            if c[3] > 0: t = max(t, c[3] - yy)
            e = smin(e, t * .85, 1.7)
        e = max(e, y - top - 1.5)
        d = smin(d, e, 2.0); w = ss(6.0, 0.0, e); amp *= 1 - 0.95 * w
        d = max(d, -max(((abs(ga) / (hw + 5.2)) ** 2.6 + (max(0.0, yy) / 15.2) ** 2.6) ** .3846 * 14 - 14, -0.8 - yy))
    # crevasse under the bridge: the slot narrows with depth
    if ch < 40 and s_cave1 - 120 < s < s_br1 + 400:
        dep = max(0.0, yl - y); bot = -14.0; w = ch + 0.16 * dep + 9 * vn3(x / 30, y / 26, z / 30, 61) + 4 * vn3(x / 11, y / 12, z / 11, 62) + 2.2 * abs((y / 13.0 + 0.6 * vn3(x / 40, 0, z / 40, 63)) % 1.0 - .5)
        w = w * .85; w = smax(w, bot - y, 6.0); d = smax(d, -w, 2.0); amp = max(amp, ss(1.0, 6.0, yl - y) * ss(9.0, 0.0, abs(w)))
    # river gorge
    if rv < 40 and y < g + 60:
        w = rv + 0.10 * max(0.0, 62 - y) * 0 + 4 * vn3(x / 22, y / 14, z / 22, 65) + 1.8 * vn3(x / 8, y / 8, z / 8, 66) - 0.18 * (y - LAKE_Y)
        w = smax(w * .9, LAKE_Y - 5 - y, 3.0); d = smax(d, -w, 1.5); amp = max(amp, ss(1.0, 6.0, yl - y) * ss(9.0, 0.0, abs(w)) * .8)
    # half-pipe trench
    pz_ = ss(s_pipe0 - 30, s_pipe0 + 25, s) * (1 - ss(s_pipe1 - 25, s_pipe1 + 30, s))
    if pz_ > 0 and dd < 60:
        c = max(abs(curl), 1e-5); u = min(dd, edge); yr = (1 - math.sqrt(max(0.0, 1 - (c * u) ** 2))) / c if c > 1e-4 else 0.0
        w = max(dd - edge - 1.6 - 0.22 * max(0.0, y_ - yr) - 1.5 * vn2(s / 17, 1.0 if lat > 0 else -1.0, 71) - 1.6 * math.sin((y_ - yr) * .5 + 3 * vn2(s / 40, lat * .01, 72)) * ss(1., 4., y_ - yr), yr - 0.75 - y_)
        d = smax(d, -w, 0.8); amp = max(amp * ss(0., 3., w), pz_ * ss(1.2, 4.5, y_ - yr) * ss(6., 0., abs(w)) * .55)
    if detail > 0 and amp > 0.01 and abs(d) < 9:
        a = amp * detail
        wx = 2.2 * vn3(x / 19, y / 19, z / 19, 81); wz = 2.2 * vn3(x / 19, y / 19, z / 19, 82)
        big = chisel(x + wx, y, z + wz, 24.0, 1.7, 83, .35); mid = chisel(x + wx, y + wz * .5, z + wz, 8.5, 1.5, 93, .55)
        d += a * (3.6 * big + 1.9 * mid)
        if abs(d) < 3.5: d += a * (0.95 * chisel(x + wx * .5, y, z + wz * .5, 3.1, 1.35, 103, .7))
    d = max(d, -way)
    # hard guarantee: a clear way for cars and camera
    if dd < 40 and (s < s_cave0 - 2 or s > s_cave1 + 5):
        c = abs(curl); h = 13.0 if can > 0 else 9.0
        if c > 1e-4:
            u = min(dd, edge); yr = (1 - math.sqrt(max(0.0, 1 - (c * u) ** 2))) / c; d = max(d, -max(dd - edge - 1.0, max(yr - 0.7 - y_, y_ - 14)))
        else: d = max(d, -max(dd - hw - 2.4, max(yl - 0.8 - y, y_ - h)))
    return d

ARGS = (FI, CF, RT, COLS, PIL, ARCH, SKY)

@njit(parallel=True, cache=True)
def voxels(FI, CF, RT, COLS, PIL, ARCH, SKY, x0, y0, z0, h, nx, ny, nz):
    V = np.empty((nz, nx, ny), np.float32)
    for k in prange(nz):
        f = np.empty(15)
        for i in range(nx):
            fields(FI, x0 + i * h, z0 + k * h, f)
            for j in range(ny): V[k, i, j] = sdf(FI, CF, RT, COLS, PIL, ARCH, SKY, f, x0 + i * h, y0 + j * h, z0 + k * h, 1.0)
    return V

@njit(cache=True)
def surface_nets(V, M):
    """M: mask of columns to mesh. Returns vertices in voxel units (x, y, z) and quads (air side out)."""
    nz, nx, ny = V.shape; idx = np.full(V.shape, -1, np.int32); vs = []; q = []
    for k in range(nz - 1):
        for i in range(nx - 1):
            if not M[k, i]: continue
            for j in range(ny - 1):
                c = 0; sx = sy = sz = 0.0; neg = 0
                for a in range(8):
                    if V[k + (a >> 2), i + ((a >> 1) & 1), j + (a & 1)] < 0: neg += 1
                if neg == 0 or neg == 8: continue
                for a in range(8):
                    for b in (1, 2, 4):
                        if a & b: continue
                        e = a | b; p = V[k + (a >> 2), i + ((a >> 1) & 1), j + (a & 1)]; r = V[k + (e >> 2), i + ((e >> 1) & 1), j + (e & 1)]
                        if (p < 0) != (r < 0):
                            t = p / (p - r); c += 1
                            sz += (a >> 2) + (t if b == 4 else 0); sx += ((a >> 1) & 1) + (t if b == 2 else 0); sy += (a & 1) + (t if b == 1 else 0)
                idx[k, i, j] = len(vs); vs.append((i + sx / c, j + sy / c, k + sz / c))
    for k in range(1, nz - 1):
        for i in range(1, nx - 1):
            if not M[k, i]: continue
            for j in range(1, ny - 1):
                p = V[k, i, j] < 0
                if p != (V[k, i, j + 1] < 0):
                    a, b, c, d = idx[k - 1, i - 1, j], idx[k - 1, i, j], idx[k, i, j], idx[k, i - 1, j]
                    if min(a, b, c, d) >= 0: q.append((a, d, c, b) if p else (a, b, c, d))
                if p != (V[k, i + 1, j] < 0):
                    a, b, c, d = idx[k - 1, i, j - 1], idx[k, i, j - 1], idx[k, i, j], idx[k - 1, i, j]
                    if min(a, b, c, d) >= 0: q.append((a, d, c, b) if p else (a, b, c, d))
                if p != (V[k + 1, i, j] < 0):
                    a, b, c, d = idx[k, i - 1, j - 1], idx[k, i, j - 1], idx[k, i, j], idx[k, i - 1, j]
                    if min(a, b, c, d) >= 0: q.append((a, b, c, d) if p else (a, d, c, b))
    return vs, q

@njit(parallel=True, cache=True)
def relax(FI, CF, RT, COLS, PIL, ARCH, SKY, P, it, lim):
    for n in prange(P.shape[0]):
        f = np.empty(15); x, y, z = P[n]; ox, oy, oz = x, y, z
        for q in range(it):
            fields(FI, x, z, f); e = 0.15
            d = sdf(FI, CF, RT, COLS, PIL, ARCH, SKY, f, x, y, z, 1.0)
            gy = sdf(FI, CF, RT, COLS, PIL, ARCH, SKY, f, x, y + e, z, 1.0) - d
            fields(FI, x + e, z, f); gx = sdf(FI, CF, RT, COLS, PIL, ARCH, SKY, f, x + e, y, z, 1.0) - d
            fields(FI, x, z + e, f); gz = sdf(FI, CF, RT, COLS, PIL, ARCH, SKY, f, x, y, z + e, 1.0) - d
            g = (gx * gx + gy * gy + gz * gz) / (e * e)
            if g < 0.05 or g > 9: break
            t = d / g / e; x -= gx * t; y -= gy * t; z -= gz * t
        m = math.sqrt((x - ox) ** 2 + (y - oy) ** 2 + (z - oz) ** 2)
        if m > lim: x = ox + (x - ox) * lim / m; y = oy + (y - oy) * lim / m; z = oz + (z - oz) * lim / m
        P[n, 0] = x; P[n, 1] = y; P[n, 2] = z

@njit(cache=True, inline='always')
def tri(V, x, y, z):
    i = int(x); j = int(y); k = int(z)
    if i < 0 or j < 0 or k < 0 or i >= V.shape[1] - 1 or j >= V.shape[2] - 1 or k >= V.shape[0] - 1: return 1.0 if j > 5 else -1.0
    u = x - i; v = y - j; w = z - k
    a = (V[k, i, j] * (1 - v) + V[k, i, j + 1] * v) * (1 - u) + (V[k, i + 1, j] * (1 - v) + V[k, i + 1, j + 1] * v) * u
    b = (V[k + 1, i, j] * (1 - v) + V[k + 1, i, j + 1] * v) * (1 - u) + (V[k + 1, i + 1, j] * (1 - v) + V[k + 1, i + 1, j + 1] * v) * u
    return a * (1 - w) + b * w

@njit(parallel=True, cache=True)
def shade(V, h, P, N, dirs, sun):
    """AO (cosine sky visibility), thickness of the ice behind the surface, light that arrives inside the ice, sun."""
    out = np.empty((P.shape[0], 4), np.float32); nd = dirs.shape[0]
    for n in prange(P.shape[0]):
        x, y, z = P[n] / h; nx, ny, nz = N[n]; ao = 0.0; aw = 0.0; th = 0.0; tw = 0.0; glow = 0.0
        for q in range(nd):
            dx, dy, dz = dirs[q]; c = dx * nx + dy * ny + dz * nz
            if c > 0.05:      # outside: open sky?
                t = 1.2; hit = 0.0
                while t < 70:
                    v = tri(V, x + nx * .8 + dx * t, y + ny * .8 + dy * t, z + nz * .8 + dz * t)
                    if v < 0: hit = 1.0; break
                    t += max(0.8, min(6.0, v / h * .8))
                occ = 1 - hit * (1 - (t / 70) ** 1.0 * .75)
                ao += c * occ * (0.55 + 0.45 * max(0.0, dy)); aw += c * (0.55 + 0.45 * max(0.0, dy))
            else:
                t = 0.8; air = -1.0
                while t < 26:
                    if tri(V, x - nx * .6 + dx * t, y - ny * .6 + dy * t, z - nz * .6 + dz * t) > 0: air = t; break
                    t += 0.7
                m = t * h; w = -c + .1; th += w * m; tw += w
                if air > 0: glow += w * math.exp(-m / 9.0) * (0.35 + 0.65 * max(0.0, dy * .5 + .5) + 1.6 * max(0.0, dx * sun[0] + dy * sun[1] + dz * sun[2]) ** 3)
        t = 1.0; lit = 1.0
        while t < 260:
            v = tri(V, x + nx * 1.0 + sun[0] * t, y + ny * 1.0 + sun[1] * t, z + nz * 1.0 + sun[2] * t); lit = min(lit, 0.5 + 9 * v / h / t)
            if lit <= 0: break
            t += max(0.7, min(7.0, v / h * .8))
        out[n, 0] = ao / max(aw, 1e-3); out[n, 1] = min(1.0, th / max(tw, 1e-3) / 14.0); out[n, 2] = min(1.0, glow / max(tw, 1e-3) * 1.5); out[n, 3] = max(0.0, lit)
    return out

@njit(parallel=True, cache=True)
def shade2(FI, CF, RT, COLS, PIL, ARCH, SKY, V, h, P, N, org, LP, gate):
    """x snow cover (slope of the undetailed form), y convexity, z lamp light, w frozen falls."""
    out = np.empty((P.shape[0], 4), np.float32); no = COLS[:0]
    for n in prange(P.shape[0]):
        f = np.empty(15); x, y, z = P[n]; e = 1.1; g = np.zeros(3)
        for q in range(3):
            for sg in (-1.0, 1.0):
                a = x + (e * sg if q == 0 else 0); b = y + (e * sg if q == 1 else 0); c = z + (e * sg if q == 2 else 0); fields(FI, a, c, f); g[q] += sg * sdf(FI, CF, RT, COLS, PIL, ARCH, SKY, f, a, b, c, 0.0)
        l = math.sqrt(g[0] ** 2 + g[1] ** 2 + g[2] ** 2) + 1e-9; ny = g[1] / l * .62 + N[n, 1] * .38
        i, j, k = (x - org[0]) / h, (y - org[1]) / h, (z - org[2]) / h; r = 1.7; m = (tri(V, i + r, j, k) + tri(V, i - r, j, k) + tri(V, i, j + r, k) + tri(V, i, j - r, k) + tri(V, i, j, k + r) + tri(V, i, j, k - r)) / 6 - tri(V, i, j, k)
        w = 0.0
        for q in range(LP.shape[0]):
            dx, dy, dz = LP[q, 0] - x, LP[q, 1] - y, LP[q, 2] - z; d = math.sqrt(dx * dx + dy * dy + dz * dz); R = LP[q, 4]
            if d > R * 4.5: continue
            c = (dx * N[n, 0] + dy * N[n, 1] + dz * N[n, 2]) / max(d, .1); t = 1.5; vis = 1.0
            while t < d / h - 2:
                if tri(V, i + dx / d * t + N[n, 0], j + dy / d * t + N[n, 1], k + dz / d * t + N[n, 2]) < 0: vis = .12; break
                t += 1.2
            w += LP[q, 3] * (max(0.0, c) * .8 + .2) * vis / (1 + (d / R * 1.9) ** 2) ** 1.4 * max(0.0, 1 - d / (R * 4.5))
        dx = x - gate[0]; dz = z - gate[2]; ga = abs(dx * gate[3] + dz * gate[4]); gb = dx * gate[5] + dz * gate[6]
        fl = ss(76.0, 60.0, ga) * ss(-3.0, 1.0, gb) * ss(40.0, 30.0, gb) * ss(gate[1] - 1.0, gate[1] + 3.0, y)
        out[n, 0] = ny * .5 + .5; out[n, 1] = min(1.0, max(0.0, .5 + m / h * 1.1)); out[n, 2] = min(1.0, w * .8); out[n, 3] = fl
    return out

def sphere(n):
    i = np.arange(n) + .5; ph = np.arccos(1 - 2 * i / n); th = math.pi * (1 + 5 ** .5) * i
    return np.stack([np.cos(th) * np.sin(ph), np.cos(ph), np.sin(th) * np.sin(ph)], 1)

def run(name, box, h, steep, err, keep):
    t0 = time.time(); x0, x1, y0, y1, z0, z1 = box; nx, ny, nz = int((x1 - x0) / h) + 1, int((y1 - y0) / h) + 1, int((z1 - z0) / h) + 1
    V = voxels(*ARGS, x0, y0, z0, h, nx, ny, nz); print(name, V.shape, 'voxels', round(time.time() - t0, 1), 's')
    # crumbs that the clearance cut loose
    from scipy.ndimage import label as lab_
    lb, nl = lab_(V < 0); cnt = np.bincount(lb.ravel()); main = np.argmax(np.r_[0, cnt[1:]]); V[(lb > 0) & (lb != main)] = h * .5; print('  loose pieces removed', nl - 1); del lb
    # columns to mesh: anything steep or with more than one surface, plus a margin; the terrain mesh covers the rest
    neg = V < 0; flips = (neg[:, :, 1:] != neg[:, :, :-1]).sum(2); hs = np.where(neg.any(2), (ny - 1 - np.argmax(neg[:, :, ::-1], axis=2)), 0).astype(np.float32) * h
    gz, gx = np.gradient(hs, h); m = (flips > 1) | (np.hypot(gx, gz) > steep)
    from scipy.ndimage import binary_opening, binary_closing, label
    m = binary_closing(m, iterations=int(6 / h)); m = keep(m, x0, z0, h); m = binary_dilation(m, iterations=int(7 / h)); m[0] = m[-1] = 0; m[:, 0] = m[:, -1] = 0
    vs, q = surface_nets(V, m); P = np.array(vs, np.float64); Q = np.array(q, np.int32); print('  net', len(P), len(Q))
    P = P * h + [x0, y0, z0]; relax(*ARGS, P, 2, h * .7)
    # drop floating crumbs
    tri_ = np.concatenate([Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]])
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    e = np.concatenate([Q[:, [0, 1]], Q[:, [1, 2]], Q[:, [2, 3]]]); _, lab = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (len(P),) * 2), directed=False)
    big = np.bincount(lab) > 260; tri_ = tri_[big[lab[tri_[:, 0]]]]
    # weld-free simplification with borders locked
    base = os.path.join(TMP, name); P.astype(np.float32).tofile(base + '.p'); tri_.astype(np.uint32).tofile(base + '.i')
    # distance to the road decides how much detail survives
    f = FI[np.clip(((P[:, 2] - GZ0) / 2).round().astype(int), 0, INNER_N - 1), np.clip(((P[:, 0] - GX0) / 2).round().astype(int), 0, INNER_N - 1)]
    f[:, 12].astype(np.float32).tofile(base + '.d')
    subprocess.run(['node', os.path.join(HERE, 'simplify.mjs'), base, str(err)], check=True)
    P = np.fromfile(base + '.op', np.float32).reshape(-1, 3).astype(np.float64); I = np.fromfile(base + '.oi', np.uint32).reshape(-1, 3); print('  simplified to', len(I), 'tris', round(time.time() - t0, 1), 's')
    # corner normals with a crease angle, split where facets meet
    a, b, c = P[I[:, 0]], P[I[:, 1]], P[I[:, 2]]; fn = np.cross(b - a, c - a); ar = np.linalg.norm(fn, axis=1, keepdims=True); fu = fn / np.maximum(ar, 1e-9); good = ar[:, 0] > 1e-5; I, fn, fu = I[good], fn[good], fu[good]
    PV, PN, IDX = crease(P, I.astype(np.int64), fn, fu, math.cos(math.radians(27)))
    col = shade(V, h, PV - [x0, y0, z0], PN, sphere(110), SUN); LP = lamps(T); col2 = shade2(*ARGS, V, h, PV, PN, np.array([x0, y0, z0], float), LP, np.array([*GP, GA[0], GA[2], GB[0], GB[2]], float)); print('  shaded', len(PV), 'verts', round(time.time() - t0, 1), 's')
    np.savez(base + '.npz', p=PV.astype(np.float32), n=PN.astype(np.float32), c=col, c2=col2, i=IDX.astype(np.uint32), mask=m, box=np.array(box), h=h, top=hs + y0)
    return V

if __name__ == '__main__':
    h = float(sys.argv[1]) if len(sys.argv) > 1 else 1.5; only = sys.argv[2] if len(sys.argv) > 2 else ''
    def keep_g(m, x0, z0, h):
        nz, nx = m.shape; x = x0 + np.arange(nx) * h; z = z0 + np.arange(nz) * h; f = FI[np.clip(((z - GZ0) / 2).round().astype(int), 0, INNER_N - 1)][:, np.clip(((x - GX0) / 2).round().astype(int), 0, INNER_N - 1)]
        X, Zz = np.meshgrid(x, z)
        cav = np.hypot(X - CC[0], Zz - CC[1]) < RC + 22
        near = (np.abs(f[..., 7]) < 26) | (f[..., 1] < 66) | ((f[..., 1] < 112) & (f[..., 2] > s_cave0 - 190) & (f[..., 2] < s_cave0 + 30)) | (f[..., 10] < 14) | (f[..., 9] < 14)
        return (m & near) | cav | (f[..., 10] < 3) | (f[..., 9] < 5) | ((f[..., 1] < 62 + 46 * ((f[..., 2] > s_cave0 - 170) & (f[..., 2] < s_cave0 + 20))) & (f[..., 2] > s_can0 - 30) & (f[..., 2] < s_cave0 + 20) & (f[..., 7] < 6))
    if only in ('', 'glacier'): run('glacier', (-690, 420, -16, 214, -2130, -872), h, .85, .24, keep_g)
    def keep_p(m, x0, z0, h):
        nz, nx = m.shape; x = x0 + np.arange(nx) * h; z = z0 + np.arange(nz) * h; f = FI[np.clip(((z - GZ0) / 2).round().astype(int), 0, INNER_N - 1)][:, np.clip(((x - GX0) / 2).round().astype(int), 0, INNER_N - 1)]
        return (f[..., 1] < 30) & (f[..., 2] > s_pipe0 - 40) & (f[..., 2] < s_pipe1 + 40)
    LPS = lamps(T); open(os.path.join(ROOT, 'src/tracks/boreal/lamps.ts'), 'w').write('/** Flood lamps, written by tools/blender/boreal/ice.py (their light is baked into the ice): x, y, z, strength, reach. */\nexport const LAMPS: readonly (readonly number[])[] = ' + json.dumps([[round(float(v), 2) for v in l] for l in LPS]) + ';\n')
    if only in ('', 'pipe'): run('pipe', (840, 1470, 66, 118, -500, -336), h * .7, .85, .10, keep_p)
