"""The mined asteroid the road runs through, plus three loose rocks. Signed distance field on a grid → surface nets → raw buffers for pack.mjs.
Needs shots/tracks/perihelion.json (node tools/track.mjs json perihelion --step 2). Also writes src/tracks/perihelion/anchors.json: floor and wall points for the mining kit.
Usage: .venv/bin/python tools/blender/perihelion/rock.py [voxel metres]"""
import sys, os, json, math
import numpy as np
from scipy.spatial import cKDTree
from scipy.ndimage import map_coordinates, gaussian_filter
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..')); TMP = os.path.join(ROOT, 'node_modules/.cache/perihelion')
SUN = np.array([math.sin(math.radians(87)) * math.cos(math.radians(12.5)), math.sin(math.radians(12.5)), -math.cos(math.radians(87)) * math.cos(math.radians(12.5))])
MARK = {'rockA': 4055, 'rockM': 4324, 'rockB': 4415}


def lattice(seed, n=32): g = np.random.default_rng(seed); return g.random((n, n, n)).astype('f4') * 2 - 1
def noise(P, f, seed, n=32):
    q = (P * f) % n; return map_coordinates(lattice(seed, n), [q[..., 0], q[..., 1], q[..., 2]], order=3, mode='grid-wrap', prefilter=True).astype('f4') * 1.4
def smin(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)
def smax(a, b, k): return -smin(-a, -b, k)


def nets(D, org, h):
    """Naive surface nets. D < 0 is solid. Returns vertices, normals (outwards), triangles."""
    S = D < 0; nx, ny, nz = D.shape; c = np.zeros((nx - 1, ny - 1, nz - 1), 'u1')
    for i in (0, 1):
        for j in (0, 1):
            for k in (0, 1): c += S[i:nx - 1 + i, j:ny - 1 + j, k:nz - 1 + k]
    act = (c > 0) & (c < 8); idx = np.full(act.shape, -1, 'i8'); I = np.argwhere(act); idx[act] = np.arange(len(I)); acc = np.zeros((len(I), 3)); cnt = np.zeros(len(I))
    co = [(i, j, k) for i in (0, 1) for j in (0, 1) for k in (0, 1)]
    val = {o: D[I[:, 0] + o[0], I[:, 1] + o[1], I[:, 2] + o[2]] for o in co}
    for a in co:
        for ax in range(3):
            if a[ax]: continue
            b = list(a); b[ax] = 1; b = tuple(b); va, vb = val[a], val[b]; x = (va < 0) != (vb < 0); t = np.where(x, va / np.where(x, va - vb, 1), 0); p = np.array(a, float)[None].repeat(len(I), 0); p[:, ax] += t; acc[x] += p[x]; cnt[x] += 1
    V = (I + acc / cnt[:, None]) * h + org; T = []
    for ax in range(3):
        u, v = (ax + 1) % 3, (ax + 2) % 3; sl0 = [slice(1, -1)] * 3; sl0[ax] = slice(0, -1); sl1 = list(sl0); sl1[ax] = slice(1, None); A, B = S[tuple(sl0)], S[tuple(sl1)]
        for flip, M in ((False, A & ~B), (True, ~A & B)):
            e = np.argwhere(M); e[:, u] += 1; e[:, v] += 1; q = []
            for du, dv in ((-1, -1), (0, -1), (0, 0), (-1, 0)): f = e.copy(); f[:, u] += du; f[:, v] += dv; q.append(idx[f[:, 0], f[:, 1], f[:, 2]])
            q = np.stack(q, 1); q = q[:, ::-1] if flip else q; T.append(q[:, [0, 1, 2]]); T.append(q[:, [0, 2, 3]])
    T = np.concatenate(T); T = T[(T >= 0).all(1)]; G = np.stack(np.gradient(gaussian_filter(D, .7)), -1); q = ((V - org) / h).T; N = np.stack([map_coordinates(G[..., i], q, order=1) for i in range(3)], 1); N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9); return V, N, T


def occlusion(D, org, h, V, N, steps=(1.5, 4, 9, 18, 32)):
    a = np.zeros(len(V)); w = 0
    for i, d in enumerate(steps): q = ((V + N * d - org) / h).T; s = map_coordinates(D, q, order=1, mode='nearest'); k = .75 ** i; a += k * np.clip(s / d, 0, 1); w += k
    return np.clip(a / w, 0, 1) ** .8


def write(name, V, N, T, ao, vein, simp):
    U = V[:, [0, 2]] / 10; col = np.stack([ao, np.full(len(ao), 15 / 255.), vein, np.zeros(len(ao))], 1)
    b = b''.join([V.astype('<f4').tobytes(), N.astype('<f4').tobytes(), U.astype('<f4').tobytes(), (np.clip(col, 0, 1) * 255 + .5).astype('u1').tobytes(), T.astype('<u4').tobytes()])
    open(os.path.join(TMP, name + '.bin'), 'wb').write(b); json.dump({'name': name, 'lods': [{'nv': len(V), 'nt': len(T), 'off': 0}], 'simplify': simp}, open(os.path.join(TMP, name + '.json'), 'w')); return name


def big(h):
    F = json.load(open(os.path.join(ROOT, 'shots/tracks/perihelion.json')))['frames']; s = np.array([f['s'] for f in F]); m = (s > MARK['rockA'] - 60) & (s < MARK['rockB'] + 90); F = [f for f, k in zip(F, m) if k]; s = s[m]
    pos, r, u, w = (np.array([f[k] for f in F], float) for k in ('pos', 'r', 'u', 'width')); C = np.array([-116, 118, -296.]); ax = np.array([196, 104, 138.]); org = C - ax * 1.22; n = np.ceil(ax * 2.44 / h).astype(int)
    P = np.stack(np.meshgrid(*[np.arange(k) * h for k in n], indexing='ij'), -1).astype('f4') + org.astype('f4'); q = (P - C) / ax; R = np.linalg.norm(q, axis=-1)
    warp = np.stack([noise(P, 1 / 95, i) for i in (1, 2, 3)], -1) * 22; Rw = np.linalg.norm((P + warp - C) / ax, axis=-1); out = (Rw - 1) * 112 + noise(P, 1 / 44, 4) * 8.5 + noise(P, 1 / 17, 5) * 2.6 + np.abs(noise(P, 1 / 27, 6)) * 4 - 4
    g = np.random.default_rng(5)
    for i in range(26):                                                                    # craters
        d = g.normal(size=3); d /= np.linalg.norm(d); c = C + d * ax * 1.02; rr = g.uniform(9, 34); L = np.linalg.norm(P - c, axis=-1); out = smax(out, rr - L, 4); out = out - np.exp(-((L - rr * 1.08) / (rr * .16)) ** 2) * rr * .07
    near = cKDTree(pos); dist, k = near.query(P.reshape(-1, 3), workers=-1); d = P.reshape(-1, 3) - pos[k]; x = (d * r[k]).sum(1).reshape(R.shape); y = (d * u[k]).sum(1).reshape(R.shape); al = np.linalg.norm(d - r[k] * (d * r[k]).sum(1)[:, None] - u[k] * (d * u[k]).sum(1)[:, None], axis=1).reshape(R.shape); hw = w[k].reshape(R.shape) / 2; sk = s[k].reshape(R.shape)
    rough = np.abs(noise(P, 1 / 13, 8)) * 3.2 + np.abs(noise(P, 1 / 30, 9)) * 7 + np.abs(noise(P, 1 / 5.5, 10)) * .8
    def blocks(c, seed):                                                                    # quarry faces: every block was cut to its own depth
        i = [np.floor(P[..., a] / c[a] + .35 * np.floor(P[..., (a + 1) % 3] / c[(a + 1) % 3]) * (a != 1)).astype(int) % 64 for a in range(3)]; return np.random.default_rng(seed).random((64, 64, 64)).astype('f4')[i[0], i[1], i[2]]
    rough = blocks((17, 10.5, 15), 31) ** 1.6 * 7.5 + blocks((6.2, 4.4, 5.4), 32) ** 2 * 3.2 + np.abs(noise(P, 1 / 30, 9)) * 3.5 + noise(P, 1 / 4.2, 10) * .45 + .4
    mouth = np.exp(-((sk - 4085) / 26) ** 2) * 9 + np.exp(-((sk - 4425) / 34) ** 2) * 13       # flared mouths
    bx, by = np.abs(x) - (hw + 5.5 + mouth), np.abs(y - 4.8) - (8.8 + mouth * .6); box = np.hypot(np.maximum(bx + 5, 0), np.maximum(by + 5, 0)) + np.minimum(np.maximum(bx + 5, by + 5), 0) - 5; tun = np.hypot(np.maximum(box, 0), al) + np.minimum(box, 0) - rough * np.clip((y + 6) / 8, .15, 1)
    # the pit: a terraced cavern on the inside of the chicane, and shafts towards the star
    i0 = np.argmin(abs(s - 4262)); c0 = pos[i0]; cav = c0 + r[i0] * 6 + np.array([0, 13, 0]); e = (P - cav) / np.array([74, 34, 50.]); terr = np.abs(((P[..., 1] / 7.) % 1) - .5) * 5.5; pit = (np.linalg.norm(e, axis=-1) - 1) * 36 + terr - 1.2 - rough * .5; pit = smax(pit, (c0[1] - 7.5) - P[..., 1] + noise(P, 1 / 9, 12) * .7, 1.5)
    carve = smin(tun, pit, 5)
    for a, rr in ((cav + np.array([20, 12, -26]), 11), (cav + np.array([12, 16, 22]), 14.5), (pos[np.argmin(abs(s - 4150))] + np.array([0, 9, 0]), 9.5)):
        v = P - a; t = np.maximum((v * SUN).sum(-1), -6); carve = smin(carve, np.linalg.norm(v - t[..., None] * SUN, axis=-1) - rr - noise(P, 1 / 11, 13) * 1.6, 4)
    D = smax(out, -carve, 1.6).astype('f4'); V, N, T = nets(D, org, h); print('rock', D.shape, len(V), len(T)); ao = occlusion(D, org, h, V, N)
    # only the largest shell: no floating crumbs
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    lab = connected_components(coo_matrix((np.ones(len(T) * 2), (np.r_[T[:, 0], T[:, 1]], np.r_[T[:, 1], T[:, 2]])), (len(V), len(V))), False)[1]; keep = lab == np.bincount(lab).argmax(); print('crumbs', (~keep).sum()); T = T[keep[T[:, 0]]]
    ip = ((V - org) / h).T; vein = np.clip(1 - map_coordinates(carve, ip, order=1) / 3, 0, 1); names = []
    cell = np.floor((V[T].mean(1) - org) / (ax * 2.44) * np.array([5, 1, 3]) - 1e-6).astype(int); key = cell[:, 0] * 3 + cell[:, 2]; inner = vein[T].mean(1) > .5; key = key * 2 + inner
    for kk in np.unique(key):
        t = T[key == kk]; uq, inv = np.unique(t, return_inverse=True); a = V[uq]
        if len(t) > 50: names.append(write(f'rock_{kk}', a, N[uq], inv.reshape(-1, 3), ao[uq], vein[uq], [[.5 if kk % 2 else .12, .16 if kk % 2 else .6], [.03, 2.2]]))
    # anchors for the mining kit: floor and wall points in track space
    def sd(p): return map_coordinates(D, ((np.asarray(p) - org) / h).reshape(-1, 1), order=1, mode='nearest')[0]
    def march(p, v, L=70):
        p = np.array(p, float); t = 0
        while t < L:
            d0 = sd(p + v * t)
            if d0 < .05: break
            t += max(d0 * .7, .25)
        return None if t >= L else p + v * t
    A = []
    for q in np.arange(4085, 4420, 9.):
        i = np.argmin(abs(s - q)); up = np.array([0, 1., 0])
        for sd_ in (-1, 1):
            side = r[i] * sd_; hx = w[i] / 2; wall = march(pos[i] + up * 4 + side * (hx + .5), side); far = None if wall is None else float(np.linalg.norm(wall - pos[i] - up * 4)); fl = [None if (f := march(pos[i] + side * (hx + o) + up * 3, -up, 30)) is None else [round(float(z), 2) for z in f] for o in (4, 9, 16, 26)]; roof = march(pos[i] + up * 4 + side * hx * .6, up); A.append({'s': float(q), 'side': sd_, 'wall': None if far is None else round(far, 2), 'floor': fl, 'roof': None if roof is None else round(float(roof[1] - pos[i][1]), 2)})
    json.dump(A, open(os.path.join(ROOT, 'src/tracks/perihelion/anchors.json'), 'w'), separators=(',', ':')); return names


def loose(i, h=.62):
    g = np.random.default_rng(40 + i); ax = np.array([[10, 7.4, 8.2], [10, 5.2, 6.4], [9, 8.4, 10]][i]); n = np.ceil(ax * 2.7 / h).astype(int); org = -n * h / 2; P = np.stack(np.meshgrid(*[np.arange(k) * h for k in n], indexing='ij'), -1).astype('f4') + org.astype('f4') + 1e-4
    W = P + np.stack([noise(P + 50 * i, 1 / 8, j) for j in (21, 22, 23)], -1) * 2.0; D = (np.linalg.norm(W / ax, axis=-1) - 1) * ax.min() + noise(P + 9 * i, 1 / 3.4, 24) * .9 + np.abs(noise(P, 1 / 1.7, 25)) * .5
    for j in range(16): d = g.normal(size=3); d /= np.linalg.norm(d); D = smax(D, d @ (0, 0, 0) + (P @ d) - np.linalg.norm(d * ax) * g.uniform(.66, .98), .25)            # broken faces
    for j in range(7): d = g.normal(size=3); d /= np.linalg.norm(d); rr = g.uniform(1.2, 3.4); D = smax(D, rr - np.linalg.norm(P - d * ax * 1.02, axis=-1), .5)
    V, N, T = nets(D.astype('f4'), org, h); return write(f'loose_{i}', V, N, T, occlusion(D, org, h, V, N, (.6, 1.5, 3)), np.full(len(V), .5), [[.35, .10], [.05, .6]])


if __name__ == '__main__':
    os.makedirs(TMP, exist_ok=True); h = float(sys.argv[1]) if len(sys.argv) > 1 else 1.8
    for f in os.listdir(TMP):
        if f.startswith(('rock_', 'loose_')): os.remove(os.path.join(TMP, f))
    names = big(h) + [loose(i) for i in range(3)]
    import subprocess; subprocess.check_call(['node', os.path.join(ROOT, 'tools/blender/perihelion/pack.mjs'), os.path.join(ROOT, 'public/assets/perihelion/rock.glb')] + [os.path.join(TMP, n) for n in names], cwd=ROOT)
