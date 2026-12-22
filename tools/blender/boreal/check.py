"""Clearance along the whole lap: nothing of the sculpted ice may reach into the space of cars and camera. Usage: check.py [name...]"""
import sys
import numpy as np
from scipy.spatial import cKDTree
from common import *

def inside(T, tree, P, side=1.2, h0=-.25, h1=7.0):
    """Points in track space that are above the road, by brute nearest frames (several candidates, the road may fold over)."""
    hit = np.zeros(len(P), bool); at = np.zeros(len(P)); _, I = tree.query(P, k=6, distance_upper_bound=60, workers=-1)
    for k in range(I.shape[1]):
        i = I[:, k]; ok = i < T.n; i = np.where(ok, i, 0); d = P - T.p[i]; lt = (d * T.t[i]).sum(1); lx = (d * T.r[i]).sum(1); lh = (d * T.u[i]).sum(1); c = np.abs(T.curl[i]); e = T.w[i] / 2
        yr = np.where(c > 1e-4, (1 - np.sqrt(np.clip(1 - (c * np.minimum(np.abs(lx), 1 / np.maximum(c, 1e-4) * .98)) ** 2, 0, 1))) / np.maximum(c, 1e-4), 0)
        h = ok & (np.abs(lt) < 2.2) & (np.abs(lx) < e * np.where(c > 1e-4, .93, 1) + np.where(c > 1e-4, 0, side)) & (lh - yr > h0) & (lh < h1) & ((T.flags[i] & 1) == 0); at[h & ~hit] = T.s[i][h & ~hit]; hit |= h
    return hit, at

if __name__ == '__main__':
    T = Track(); tree = cKDTree(T.p); bad = 0
    for name in sys.argv[1:] or ('glacier', 'pipe'):
        q = np.load(os.path.join(TMP, name + '.npz')); p, t = q['p'].astype(float), q['i'].astype(int); a, b, c = p[t[:, 0]], p[t[:, 1]], p[t[:, 2]]; S = []; own = []
        for u in np.linspace(0, 1, 5):
            for v in np.linspace(0, 1 - u, max(1, round((1 - u) * 4) + 1)): S.append(a + (b - a) * u + (c - a) * v); own.append(np.arange(len(t)))
        S = np.concatenate(S); own = np.concatenate(own); near = tree.query(S, distance_upper_bound=30, workers=-1)[0] < 30; S, own = S[near], own[near]; h, at = inside(T, tree, S); tr = np.unique(own[h]); bad += len(tr)
        print(name, len(tr), 'triangles in the way', 'at s =', sorted(set((at[h] // 10 * 10).astype(int)))[:60])
    sys.exit(bad > 0)
