"""Terrain meshes (adaptive right-triangulated grids), road shoulders, baked long shadows and AO maps, and the packed ice."""
import time, subprocess
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates, binary_erosion, zoom
from PIL import Image
from common import *
from glb import Glb, tiles

W = np.load(os.path.join(TMP, 'world.npz')); T = Track()
N, D = INNER_N, INNER_D; X0, Z0 = CX - D * (N - 1) / 2, CZ - D * (N - 1) / 2

@njit(cache=True)
def rtin_errors(H, tol):
    n = H.shape[0]; size = n - 1; E = np.zeros((n, n), np.float32); nt = size * size * 2 - 2; np_ = nt - size * size
    for i in range(nt - 1, -1, -1):
        k = i + 2; ax = ay = bx = by = cx = cy = 0
        if k & 1: bx = by = cx = size
        else: ax = ay = cy = size
        k >>= 1
        while k > 1:
            mx = (ax + bx) >> 1; my = (ay + by) >> 1
            if k & 1: bx, by, ax, ay = ax, ay, cx, cy
            else: ax, ay, bx, by = bx, by, cx, cy
            cx, cy = mx, my; k >>= 1
        mx = (ax + bx) >> 1; my = (ay + by) >> 1
        e = abs((H[ay, ax] + H[by, bx]) * .5 - H[my, mx]) / tol[my, mx]
        if e > E[my, mx]: E[my, mx] = e
        if i < np_:
            lx = (ax + cx) >> 1; ly = (ay + cy) >> 1; rx = (bx + cx) >> 1; ry = (by + cy) >> 1
            E[my, mx] = max(E[my, mx], E[ly, lx], E[ry, rx])
    return E

@njit(cache=True)
def rtin_mesh(E, drop):
    n = E.shape[0]; size = n - 1; out = []
    st = [(0, 0, size, size, size, 0), (size, size, 0, 0, 0, size)]
    while st:
        ax, ay, bx, by, cx, cy = st.pop(); mx = (ax + bx) >> 1; my = (ay + by) >> 1
        if abs(ax - cx) + abs(ay - cy) > 1 and E[my, mx] > 1:
            st.append((cx, cy, ax, ay, mx, my)); st.append((bx, by, cx, cy, mx, my))
        else:
            if drop[ay, ax] and drop[by, bx] and drop[cy, cx] and drop[my, mx]: continue
            out.append((ay * n + ax, by * n + bx, cy * n + cx))
    return out

@njit(parallel=True, cache=True)
def sunshadow(H, d, sun, B, bd, bx0, bz0, x0, z0, soft):
    """Penumbra shadow of heightfield H, continuing into the coarse field B."""
    nz, nx = H.shape; out = np.empty((nz, nx), np.float32); hl = math.hypot(sun[0], sun[2]); ux = sun[0] / hl; uz = sun[2] / hl; tan = sun[1] / hl
    for a in prange(nz):
        for b in range(nx):
            y = H[a, b] + 0.4; t = d * 1.5; lit = 1.0; x = x0 + b * d; z = z0 + a * d
            while t < 9000:
                px = x + ux * t; pz = z + uz * t; fx = (px - x0) / d; fz = (pz - z0) / d
                if 0 <= fx < nx - 1 and 0 <= fz < nz - 1: G = H; g = 1
                else:
                    fx = (px - bx0) / bd; fz = (pz - bz0) / bd; G = B
                    if not (0 <= fx < B.shape[1] - 1 and 0 <= fz < B.shape[0] - 1): break
                i = int(fx); j = int(fz); u = fx - i; v = fz - j
                h = (G[j, i] * (1 - u) + G[j, i + 1] * u) * (1 - v) + (G[j + 1, i] * (1 - u) + G[j + 1, i + 1] * u) * v
                e = y + tan * t - h; lit = min(lit, 0.5 + e / (soft * t + d * .5))
                if lit <= 0: break
                t += max(d, min(120.0, e * 1.6))
            out[a, b] = max(0.0, lit)
    return out

def ao_field(H, d, rad):
    ao = np.ones(H.shape, np.float32)
    for r, k in rad:
        ao *= np.clip(1 - np.clip(gaussian_filter(H, r / d) - H, 0, None) / r * k, .25, 1)
    return ao

def atlas(name, H, d, lit, ao, rock, size):
    gz, gx = np.gradient(H, d); l = np.sqrt(gx * gx + gz * gz + 1); nx, nz = -gx / l, -gz / l
    q = [nx * .5 + .5, nz * .5 + .5, lit, ao]
    f = [np.asarray(Image.fromarray(np.asarray(a, np.float32)).resize((size, size), Image.BICUBIC, box=(0, 0, a.shape[1] - 1, a.shape[0] - 1))) for a in q]
    im = np.block([[f[0], f[1]], [f[2], f[3]]]); Image.fromarray((np.clip(im, 0, 1) * 255 + .5).astype(np.uint8)).save(os.path.join(TMP, name + '.png'))
    subprocess.run(['cwebp', '-quiet', '-q', '88', '-m', '6', os.path.join(TMP, name + '.png'), '-o', os.path.join(OUT, name + '.webp')], check=True)
    print(name, round(os.path.getsize(os.path.join(OUT, name + '.webp')) / 1e6, 2), 'MB')

def main():
    t0 = time.time(); G = W['ground']; foot = W['foot']; top = W['top']; dist = W['dist']; dd = W['dd']; hw = W['hw']
    outer = np.load(os.path.join(TMP, 'outer.npy')).astype(np.float64); od = OUTER_D / 2; on = outer.shape[0]; ox, oz = CX - OUTER_D * (OUTER_N - 1) / 2, CZ - OUTER_D * (OUTER_N - 1) / 2
    x = X0 + np.arange(N) * D; z = Z0 + np.arange(N) * D
    S = np.where(foot < 4, np.maximum(G, top * (1 - smooth(-6, 4, foot)) + G * smooth(-6, 4, foot)), G).astype(np.float64)
    # the outermost strip runs into the ranges of the outer field
    XX, ZZ = np.meshgrid(x, z); bd = np.minimum(D * (N - 1) / 2 - np.abs(XX - CX), D * (N - 1) / 2 - np.abs(ZZ - CZ)); kb = smooth(420, 30, bd); far_ = map_coordinates(outer, [(ZZ - oz) / od, (XX - ox) / od], order=3, mode='nearest') + 14; S = S * (1 - kb) + far_ * kb
    # the ice volumes replace the terrain in their columns
    M = np.zeros((N, N), bool); ice = {}
    for name in ('glacier', 'pipe'):
        q = np.load(os.path.join(TMP, name + '.npz')); ice[name] = q; b, h = q['box'], float(q['h']); m, tp = q['mask'], q['top']
        jj = np.flatnonzero((x > b[0] + 4) & (x < b[1] - 4)); ii = np.flatnonzero((z > b[4] + 4) & (z < b[5] - 4)); fx = np.clip(((x[jj] - b[0]) / h).round().astype(int), 0, m.shape[1] - 1); fz = np.clip(((z[ii] - b[4]) / h).round().astype(int), 0, m.shape[0] - 1)
        mm = m[np.ix_(fz, fx)]; hh = tp[np.ix_(fz, fx)]; sub = np.ix_(ii, jj); S[sub] = np.where(mm, hh, S[sub]); M[sub] |= mm
    Me = binary_erosion(M, iterations=2); low = gaussian_filter(M.astype(np.float32), 1.2)
    SM = S - 1.1 * np.where(M, low, 0) - 3.0 * binary_erosion(M, iterations=1)
    # room for the shoulder strips and the road slab
    sh = (~M) & (dd < hw + 12); SM = SM - 0.55 * sh * smooth(12, 9, dd - hw) * 1.0
    SM = np.where((~M) & (dd < hw + .5), np.minimum(SM, W['yl'] - 1.5), SM)
    rel = np.clip(dist, 0, 3000); tol = 0.06 + 0.0068 * rel; tol[(W['lake'] < -6)] = 3
    E = rtin_errors(SM, tol.astype(np.float64)); I = np.array(rtin_mesh(E, Me), np.int64); print('inner', len(I), 'tris', round(time.time() - t0, 1))
    P = np.stack([X0 + (I_ := np.arange(N * N)) % N * D, SM.ravel(), Z0 + I_ // N * D], 1)
    g = Glb()
    I = I[:, [0, 2, 1]] if np.cross(P[I[0, 1]] - P[I[0, 0]], P[I[0, 2]] - P[I[0, 0]])[1] < 0 else I
    for k, t in tiles(P, I, 340): g.add(f'in{k}', P, t, bits=16)
    Il = np.array(rtin_mesh(E / 9, Me), np.int64); Il = Il[:, [0, 2, 1]] if np.cross(P[Il[0, 1]] - P[Il[0, 0]], P[Il[0, 2]] - P[Il[0, 0]])[1] < 0 else Il; print('coarse inner', len(Il))
    for k, t in tiles(P, Il, 1100): g.add(f'lo{k}', P, t, bits=16)
    # outer ring, a skirt's depth under the inner field where they overlap
    OX, OZ = np.meshgrid(ox + np.arange(on) * od, oz + np.arange(on) * od); inn = (np.abs(OX - CX) < D * (N - 1) / 2 - 40) & (np.abs(OZ - CZ) < D * (N - 1) / 2 - 40)
    si = map_coordinates(S, [(OZ - Z0) / D, (OX - X0) / D], order=1, mode='nearest'); inb = (np.abs(OX - CX) <= D * (N - 1) / 2) & (np.abs(OZ - CZ) <= D * (N - 1) / 2)
    OH = np.where(inb, si, outer + 14); rr = np.hypot(OX - CX, OZ - CZ); OM = OH - 9 * (inb & (np.minimum(D * (N - 1) / 2 - np.abs(OX - CX), D * (N - 1) / 2 - np.abs(OZ - CZ)) > 4))
    # what blends between the two fields: the border of the inner one follows the outer (+14), so they meet
    tol = 3.0 + 0.0034 * np.clip(rr - 1500, 0, 9000); dropo = inn | (rr > 8350)
    E = rtin_errors(OM, tol); J = np.array(rtin_mesh(E, dropo), np.int64); Q = np.stack([ox + (I_ := np.arange(on * on)) % on * od, OM.ravel(), oz + I_ // on * od], 1)
    J = J[:, [0, 2, 1]] if np.cross(Q[J[0, 1]] - Q[J[0, 0]], Q[J[0, 2]] - Q[J[0, 0]])[1] < 0 else J
    print('outer', len(J), 'tris'); Jl = np.array(rtin_mesh(E / 4, dropo), np.int64); Jl = Jl[:, [0, 2, 1]] if np.cross(Q[Jl[0, 1]] - Q[Jl[0, 0]], Q[Jl[0, 2]] - Q[Jl[0, 0]])[1] < 0 else Jl; print('coarse outer', len(Jl))
    for k, t in tiles(Q, Jl, 4200): g.add(f'loo{k}', Q, t, bits=16)
    for k, t in tiles(Q, J, 3000): g.add(f'out{k}', Q, t, bits=16)
    # ── shoulders ──
    cols = np.array([.5, 1.0, 1.6, 2.3, 3.2, 4.4, 6.2, 9.0, 13.0]); step = 2; idx = np.arange(0, T.n, step); m = len(idx); side = np.cross(T.t, [0, 1, 0]); side /= np.linalg.norm(side, axis=1, keepdims=True)
    MS = lambda px, pz: map_coordinates(M.astype(np.float32), [(pz - Z0) / D, (px - X0) / D], order=1)
    seam = np.zeros(T.n, bool); seam |= (T.flags & 1) > 0
    for sd in (-1, 1):
        e = cols[None, :]; hwk = T.w[idx][:, None] / 2; pos = T.p[idx][:, None, :] + side[idx][:, None, :] * (sd * (hwk + e))[..., None]
        yl = (T.p[idx][:, 1] + T.r[idx][:, 1] * sd * T.w[idx] / 2)[:, None]
        px, pz = pos[..., 0], pos[..., 2]; bankh = 0.55 + 0.75 * smooth(-.3, .5, smp(NB, px, pz)); n1 = smp(NS, px, pz)
        st = T.zone('station'); q = np.mod(T.s[idx] - st[0], T.length); bankh = bankh * (1 - 0.55 * ((q < st[1] - st[0]))[:, None])
        prof = -0.55 + (0.58 + bankh) * smooth(.9, 3.4, e) * (1 - 0.62 * smooth(4.5, 11, e)) + (n1 * .35 + .22 * smp(ND, px, pz)) * smooth(1.6, 5, e)
        gr = map_coordinates(S, [(pz - Z0) / D, (px - X0) / D], order=1); y = yl + prof; k = smooth(5.0, 12.5, e); y = y * (1 - k) + (gr - .12) * k; y[:, -1] -= .5
        P2 = np.stack([px, y, pz], -1).reshape(-1, 3); bad = (MS(px, pz).max(1) > .3) | seam[idx]; nc = len(cols); tri = []
        for a in range(m):
            b = (a + 1) % m
            if bad[a] or bad[b]: continue
            for c in range(nc - 1):
                v = (a * nc + c, a * nc + c + 1, b * nc + c, b * nc + c + 1); tri += [(v[0], v[1], v[2]), (v[1], v[3], v[2])] if sd > 0 else [(v[0], v[2], v[1]), (v[1], v[2], v[3])]
        tri = np.array(tri); fl = np.cross(P2[tri[0, 1]] - P2[tri[0, 0]], P2[tri[0, 2]] - P2[tri[0, 0]])[1] < 0; tri = tri[:, [0, 2, 1]] if fl else tri
        for k, t in tiles(P2, tri, 340): g.add(f'sh{sd}_{k}', P2, t, bits=16)
    g.write('terrain.glb')
    # ── baked light ──
    lit = sunshadow(S, D, SUN, OH, od, ox, oz, X0, Z0, .018); lito = sunshadow(OH, od, SUN, OH, od, ox, oz, ox, oz, .02); print('shadows', round(time.time() - t0, 1), 'lit share', lit.mean())
    ti = T.idx(T.startS); print('sun on the road:', np.mean(map_coordinates(lit, [(T.p[:, 2] - Z0) / D, (T.p[:, 0] - X0) / D], order=1) > .5))
    atlas('land_in', S, D, lit, ao_field(S, D, ((6, 1.6), (24, 1.3), (90, .8))), None, 2048)
    atlas('land_out', OH, od, lito, ao_field(OH, od, ((30, .9), (160, .8), (500, .6))), None, 2048)
    np.savez(os.path.join(TMP, 'surface.npz'), S=S.astype(np.float32), M=M, lit=lit)
    im = hillshade(S, D) * (.35 + .65 * lit); save_img(im, os.path.join(SHOTS, '_lit.png'), 0, 1.2)
    # panorama check: elevation of the horizon seen from the start and from the ridge
    for nm, s in (('start', T.startS + 40), ('ridge', sum(T.zone('ridge')) / 2)):
        p = T.at(s) + [0, 3, 0]; row = []
        for az in range(0, 360, 15):
            a = math.radians(az); t = np.arange(300, 8200, 20.); px, pz = p[0] + np.sin(a) * t, p[2] - np.cos(a) * t; hh = map_coordinates(OH, [(pz - oz) / od, (px - ox) / od], order=1); row.append(round(math.degrees(np.max(np.arctan2(hh - p[1], t))), 1))
        print(nm, 'horizon every 15°:', row)
    # ── ice ──
    gi = Glb()
    for name, q in ice.items():
        c, c2 = ((np.clip(q[k], 0, 1) * 255 + .5).astype(np.uint8) for k in ('c', 'c2'))
        for k, t in tiles(q['p'].astype(np.float64), q['i'].astype(np.int64), 130 if name == 'glacier' else 170): gi.add(f'{name}{k}', q['p'], t, n=q['n'], u8={'_ICE': c, '_ICE2': c2})
    # what the road reflects of the ice: a coarse twin
    from scipy.spatial import cKDTree
    q = ice['glacier']; p = q['p'].astype(np.float64); u, inv = np.unique(np.round(p, 3), axis=0, return_inverse=True); b = os.path.join(TMP, 'icelow'); u.astype(np.float32).tofile(b + '.p'); inv.ravel()[q['i'].astype(np.int64)].astype(np.uint32).tofile(b + '.i'); np.full(len(u), 500, np.float32).tofile(b + '.d')
    subprocess.run(['node', os.path.join(HERE, 'simplify.mjs'), b, '1.1'], check=True); A = np.fromfile(b + '.op', np.float32).reshape(-1, 3).astype(np.float64); I2 = np.fromfile(b + '.oi', np.uint32).reshape(-1, 3).astype(np.int64)
    fn = np.cross(A[I2[:, 1]] - A[I2[:, 0]], A[I2[:, 2]] - A[I2[:, 0]]); ar = np.linalg.norm(fn, axis=1, keepdims=True); ok = ar[:, 0] > 1e-6; I2, fn = I2[ok], fn[ok]; PV, PN, IX = crease(A, I2, fn, fn / ar[ok], math.cos(math.radians(40))); near = cKDTree(p).query(PV)[1]; c, c2 = ((np.clip(q[k][near], 0, 1) * 255 + .5).astype(np.uint8) for k in ('c', 'c2'))
    for k, t in tiles(PV, IX, 130): gi.add(f'lowglacier{k}', PV, t, n=PN, u8={'_ICE': c, '_ICE2': c2})
    print('coarse ice', len(IX)); gi.write('ice.glb'); print('done', round(time.time() - t0, 1), 's')

def smp(A, px, pz): return map_coordinates(A, [(pz - Z0) / D, (px - X0) / D], order=1)

if __name__ == '__main__':
    NB = fbm_grid(X0, Z0, D, N, N, 1 / 48, 2, 83); NS = fbm_grid(X0, Z0, D, N, N, 1 / 26, 3, 81); ND = fbm_grid(X0, Z0, D, N, N, 1 / 7, 2, 85)
    main()
