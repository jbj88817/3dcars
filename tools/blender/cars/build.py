"""Builds the car GLBs.

  .venv/bin/python tools/blender/cars/build.py [ids...] [--fast] [--lod 0,1,2]

For each LOD: model → cull faces nothing can see → bake AO into vertex colours → dump raw buffers → pack.mjs (meshopt GLB).
"""
import sys, os, json, time, importlib, subprocess, math
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import numpy as np
import kernel as K
from kernel import *
from mats import TABLE, M

ROOT = os.path.abspath(os.path.join(HERE, '../../..'))
TMP = os.path.join(ROOT, 'node_modules/.cache/afterglow-cars')
OUT = os.path.join(ROOT, 'public/assets/cars')
CARS = ['aurelle', 'hadrian', 'lancet', 'basalto', 'selkie', 'shrike']
LODQ = {0: 1.0, 1: .34, 2: .12}
MOVING = ('hub', 'spin', 'blades', 'armA', 'armB', 'wing', 'flap', 'petal', 'head', 'brakeflap', 'cover')
SEETHRU = {M['glass'], M['lens']}


def visible_faces(m, occ_tree, rays=80, seed=3):
    """True for faces from which at least one ray escapes."""
    D = cosine_dirs(rays)
    rng = np.random.default_rng(seed)
    D = D[rng.permutation(rays)]
    fn = unit(m.face_normals())
    st = m.face_start()
    cen = np.add.reduceat(m.v[m.fv], st, axis=0) / m.fs[:, None]
    a = np.where(np.abs(fn[:, 2:3]) < .9, np.array([[0, 0, 1.]]), np.array([[1., 0, 0]]))
    T = unit(np.cross(a, fn)); B = np.cross(fn, T)
    out = np.zeros(len(m.fs), bool)
    rc = occ_tree.ray_cast
    for i in range(len(m.fs)):
        W = D[:, :1] * T[i] + D[:, 1:2] * B[i] + D[:, 2:] * fn[i]
        pts = [cen[i]]
        if m.fs[i] >= 3:
            for q in range(min(3, m.fs[i])):
                pts.append(cen[i] * .25 + m.v[m.fv[st[i] + q]] * .75)
        for k, w in enumerate(W):
            o = Vector(pts[k % len(pts)] + fn[i] * .0015)
            if rc(o, Vector(w), 8.0)[0] is None:
                out[i] = True
                break
    # paint: also keep the neighbours of visible faces, their visible slivers slip between the sample points
    _, w = np.unique(np.round(m.v * 2e4).astype(np.int64), axis=0, return_inverse=True)
    w = w.ravel(); f = np.repeat(np.arange(len(m.fs)), m.fs); nxt = np.arange(len(m.fv)) + 1
    nxt[st + m.fs - 1] = st
    a_, b_ = w[m.fv], w[m.fv[nxt]]
    key = np.minimum(a_, b_) * (w.max() + 1) + np.maximum(a_, b_)
    seen = np.unique(key[out[f]])
    out[np.unique(f[np.isin(key, seen) & (m.mat[f] == M['paint'])])] = True
    out[m.tag == 99] = True      # 99 = keep whatever the rays say
    return out


def unbury(p, ao, tri):
    """Vertices swallowed by a neighbouring part would drag black spikes across the visible half of their triangles.
    Give them the shade of the visible vertices they are connected to instead."""
    _, k = np.unique(np.round(p * 2e4).astype(np.int64), axis=0, return_inverse=True)
    k = k.ravel(); a = np.zeros(k.max() + 1); c = np.zeros(len(a)); np.add.at(a, k, ao); np.add.at(c, k, 1); a /= np.maximum(c, 1)
    dead = a < .035
    if not dead.any():
        return ao
    t = k[tri]; e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]])
    for _ in range(3):
        ok = ~dead[e[:, 1]]; s = np.zeros(len(a)); w = np.zeros(len(a))
        np.add.at(s, e[ok, 0], a[e[ok, 1]]); np.add.at(w, e[ok, 0], 1)
        hit = dead & (w > 0)
        if not hit.any():
            break
        a[hit] = s[hit] / w[hit] * .8; dead = dead & ~hit
    out = ao.copy(); m = ao < .035; out[m] = a[k[m]]
    return out


def process(car, lod, fast, bones):
    parts = [(b, m) for b, m in car.parts]
    static_occ = []
    allm = []
    for b, m in parts:
        m = m.weld(1e-6)
        mv = b.startswith(MOVING)
        keep_occ = ~np.isin(m.mat, list(SEETHRU))
        if not mv:
            static_occ.append(m.select(keep_occ))
        allm.append([b, m, mv])
    stree = join(static_occ).bvh()
    t = time.time()
    if not fast:
        n0 = sum(m.ntris for _, m, _ in allm)
        for e in allm:
            if e[2]:
                continue
            vis = visible_faces(e[1], stree, 72 if lod == 0 else 40)
            e[1] = e[1].select(vis)
        print(f'  cull {n0} -> {sum(m.ntris for _, m, _ in allm)}  {time.time() - t:.1f}s')
    # occluders for AO: everything at rest, minus glass
    # (drift flaps left out: the pockets they cover get to be seen)
    full = join([m.select(~np.isin(m.mat, list(SEETHRU))) for b, m, _ in allm if not b.startswith(('flap', 'cover'))]).bvh()
    wheel_trees = {}
    rays = 14 if fast else (72 if lod == 0 else 48)
    P, N, U, C, A, BI, I = [], [], [], [], [], [], []
    base = 0
    t = time.time()
    for b, m, mv in allm:
        if not len(m.fs):
            continue
        T, F = m.tris()
        cor = T.ravel()
        pos, nor, uv = m.v[m.fv[cor]], m.n[cor], np.clip(m.uv[cor], 0, 1)
        mt = m.mat[F].repeat(3)
        key = np.column_stack([np.round(pos * 2e5), np.round(nor * 2000), np.round(uv * 4000), mt]).astype(np.int64)
        _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
        inv = inv.ravel()
        p, n, u, mm = pos[first], nor[first], uv[first], mt[first]
        # AO on unique position+normal
        k2 = np.column_stack([np.round(p * 1e5), np.round(n * 60)]).astype(np.int64)
        _, f2, i2 = np.unique(k2, axis=0, return_index=True, return_inverse=True)
        if b.startswith(('spin', 'blades')):
            tag = b.split('_')[1]
            if tag not in wheel_trees:
                wheel_trees[tag] = join([q for bb, q, _ in allm if bb == f'spin_{tag}']).bvh()
            ao = bake_ao(p[f2], n[f2], wheel_trees[tag], rays, .25, 0) * .92
        else:
            ao = bake_ao(p[f2], n[f2], full, rays, 1.0 if not b.startswith('head') else .3, .35)
            if b.startswith(('flap', 'cover')):
                ao = np.maximum(ao, .55)
        ao = ao[i2.ravel()]
        if not b.startswith(('spin', 'blades')):
            ao = unbury(p, ao, inv.reshape(-1, 3))
        P.append(p); N.append(n); U.append(u); C.append(mm); A.append(ao); BI.append(np.full(len(p), bones.index(b)))
        I.append(inv + base); base += len(p)
    print(f'  ao {base} verts {time.time() - t:.1f}s')
    P, N, U, C, A, BI, I = (np.concatenate(x) for x in (P, N, U, C, A, BI, I))
    # three.js space: x, z, -y
    P3 = np.stack([P[:, 0], P[:, 2], -P[:, 1]], -1)
    N3 = np.stack([N[:, 0], N[:, 2], -N[:, 1]], -1)
    tb = TABLE
    rgb = np.array([t['rgb'] for t in tb])[C]
    col = np.column_stack([np.sqrt(np.clip(rgb, 0, 1)), np.clip(A, 0, 1)])
    mat = np.column_stack([np.array([t['rough'] for t in tb])[C], np.array([t['metal'] for t in tb])[C],
                           np.array([t['emi'] for t in tb])[C] / 255, np.array([t['pat'] for t in tb])[C] / 255])
    cls = np.where(C == M['paint'], 0, np.where(np.isin(C, list(SEETHRU)), 2, 1))
    mat[C == M['lens'], 2] = 1 / 255     # lens flag for the glass shader
    tri = I.reshape(-1, 3)
    tcls = cls[tri[:, 0]]
    prims = []
    for k in range(3):
        t3 = tri[tcls == k]
        if not len(t3):
            continue
        used, inv = np.unique(t3, return_inverse=True)
        prims.append(dict(cls=k, idx=inv.ravel().astype(np.uint32), pos=P3[used].astype(np.float32), nor=N3[used].astype(np.float32),
                          uv=U[used].astype(np.float32), col=np.round(col[used] * 255).astype(np.uint8), mat=np.round(mat[used] * 255).astype(np.uint8),
                          bone=BI[used].astype(np.uint8)))
    return prims


def main():
    args = sys.argv[1:]
    fast = '--fast' in args
    lods = [0, 1, 2]
    if '--lod' in args:
        i = args.index('--lod')
        lods = [int(x) for x in args[i + 1].split(',')]
        del args[i:i + 2]
    ids = [a for a in args if not a.startswith('--')] or CARS
    os.makedirs(TMP, exist_ok=True)
    os.makedirs(OUT, exist_ok=True)
    for id in ids:
        man = dict(id=id, lods=[])
        blob = bytearray()
        for lod in lods:
            t = time.time()
            bpy.ops.wm.read_factory_settings(use_empty=True)
            K.set_quality(LODQ[lod])
            K.FALLBACK = False
            mod = importlib.import_module(id)
            car = mod.build()
            if lod == lods[0]:
                man['bones'] = [dict(b, p=[b['p'][0], b['p'][2], -b['p'][1]]) for b in car.bones]
                man['meta'] = car.meta
            prims = process(car, lod, fast, [b['name'] for b in man['bones']])
            L = []
            for p in prims:
                e = dict(cls=p['cls'], ni=len(p['idx']), nv=len(p['pos']))
                for k in ('idx', 'pos', 'nor', 'uv', 'col', 'mat', 'bone'):
                    e[k] = len(blob)
                    blob += p[k].tobytes()
                    blob += b'\0' * (-len(blob) % 4)
                L.append(e)
            man['lods'].append(L)
            print(f'{id} lod{lod}: {sum(e["ni"] for e in L) // 3} tris {[e["ni"] // 3 for e in L]}  {time.time() - t:.1f}s')
        open(f'{TMP}/{id}.bin', 'wb').write(blob)
        json.dump(man, open(f'{TMP}/{id}.json', 'w'))
        subprocess.check_call(['node', os.path.join(HERE, 'pack.mjs'), f'{TMP}/{id}', f'{OUT}/{id}.glb'], cwd=ROOT)


main()
