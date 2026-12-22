"""The hologram dancer: a body fused from lofted limbs (voxel remesh), 1.74 m, arms out, with two bone weights per vertex.
_MAT = bone a, bone b, weight a (255), part (0 body, 1 hair). Bones and rest joints are shared with src/tracks/shinkai/holo.ts."""
import bpy, json, math, os, subprocess, sys
import numpy as np
from mathutils import Vector
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(f'{HERE}/../../..'); TMP = f'{ROOT}/node_modules/.cache/afterglow-shinkai'
BONES = dict(pelvis=((0, .98, 0), (0, 1.10, 0)), spine=((0, 1.10, 0), (0, 1.27, 0)), chest=((0, 1.27, 0), (0, 1.47, 0)), head=((0, 1.47, 0), (0, 1.74, 0)),
             uaL=((.17, 1.42, 0), (.43, 1.30, 0)), faL=((.43, 1.30, 0), (.67, 1.19, 0)), haL=((.67, 1.19, 0), (.84, 1.11, 0)), uaR=((-.17, 1.42, 0), (-.43, 1.30, 0)), faR=((-.43, 1.30, 0), (-.67, 1.19, 0)), haR=((-.67, 1.19, 0), (-.84, 1.11, 0)),
             thL=((.09, .95, 0), (.11, .50, .01)), shL=((.11, .50, .01), (.11, .09, -.01)), ftL=((.11, .09, -.01), (.115, .0, .15)), thR=((-.09, .95, 0), (-.11, .50, .01)), shR=((-.11, .50, .01), (-.11, .09, -.01)), ftR=((-.11, .09, -.01), (-.115, .0, .15)))
V, F = [], []


def loft(path, n=16):
    """path: (centre, radius x, radius z-ish) with rings perpendicular to the path."""
    b = len(V); P = [np.array(p[0], float) for p in path]
    for i, (c, ra, rb) in enumerate(path):
        t = P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]; t /= np.linalg.norm(t); u = np.cross(t, (0, 0, 1) if abs(t[2]) < .9 else (0, 1, 0)); u /= np.linalg.norm(u); w = np.cross(u, t)
        for k in range(n): a = 2 * math.pi * k / n; V.append(tuple(P[i] + u * math.cos(a) * ra + w * math.sin(a) * rb))
    for i in range(len(path) - 1):
        for k in range(n): F.append((b + i * n + k, b + i * n + (k + 1) % n, b + (i + 1) * n + (k + 1) % n, b + (i + 1) * n + k))
    F.append(tuple(b + k for k in range(n))[::-1]); F.append(tuple(b + (len(path) - 1) * n + k for k in range(n)))


L = lambda a, b, t: tuple(np.array(a) * (1 - t) + np.array(b) * t)
loft([((0, .90, 0), .10, .085), ((0, .95, -.005), .155, .115), ((0, 1.0, -.01), .160, .118), ((0, 1.07, 0), .125, .092), ((0, 1.13, .005), .104, .078), ((0, 1.2, .01), .112, .086), ((0, 1.28, .015), .130, .105), ((0, 1.35, .01), .138, .098), ((0, 1.42, 0), .125, .078), ((0, 1.46, 0), .07, .055), ((0, 1.5, .003), .042, .045), ((0, 1.56, .008), .041, .045)], 24)
for s in (-1, 1):
    loft([((s * .055, 1.27, .05), .035, .03), ((s * .06, 1.30, .085), .05, .045), ((s * .06, 1.335, .07), .038, .035)], 12)
    a, b, c, d = (s * .13, 1.425, 0), (s * .43, 1.30, 0), (s * .67, 1.19, 0), (s * .85, 1.11, .0)
    loft([(a, .045, .05), (L(a, b, .14), .050, .052), (L(a, b, .5), .037, .038), (L(a, b, .92), .030, .031), (b, .029, .030), (L(b, c, .25), .032, .031), (L(b, c, .7), .022, .022), (c, .017, .018), (L(c, d, .25), .026, .015), (L(c, d, .55), .025, .011), (L(c, d, 1), .009, .006)], 12)
    h, k, n, t = (s * .085, .97, -.005), (s * .11, .50, .01), (s * .11, .09, -.01), (s * .115, .0, .15)
    loft([(h, .075, .085), (L(h, k, .12), .083, .088), (L(h, k, .45), .066, .070), (L(h, k, .85), .044, .048), (k, .042, .046), (L(k, n, .22), .044, .050), (L(k, n, .5), .036, .040), (L(k, n, .85), .023, .026), (n, .025, .030), (L(n, t, .4), .029, .024), (L(n, t, .8), .028, .015), (L(n, t, 1.05), .013, .008)], 14)
loft([((0, 1.55, .02), .045, .05), ((0, 1.585, .028), .062, .072), ((0, 1.63, .014), .073, .086), ((0, 1.68, .002), .074, .090), ((0, 1.72, -.004), .055, .068), ((0, 1.742, -.006), .02, .025)], 20)
loft([((0, 1.70, -.085), .03, .03), ((0, 1.735, -.10), .05, .048), ((0, 1.775, -.105), .045, .044), ((0, 1.80, -.105), .018, .018)], 14)  # bun
bpy.ops.wm.read_factory_settings(use_empty=True); me = bpy.data.meshes.new('d'); me.from_pydata(V, [], F); ob = bpy.data.objects.new('d', me); bpy.context.scene.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob; ob.select_set(True)
m = ob.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = .0065; m = ob.modifiers.new('s', 'SMOOTH'); m.factor = .5; m.iterations = 7; m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = float(sys.argv[1]) if len(sys.argv) > 1 else .11; m = ob.modifiers.new('t', 'TRIANGULATE')
e = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); P = np.array([v.co[:] for v in e.vertices]); N = np.array([v.normal[:] for v in e.vertices]); T = np.array([p.vertices[:] for p in e.polygons])
if np.einsum('ij,ij->i', N, P - P.mean(0)).mean() < 0: N = -N; T = T[:, ::-1]
D = []
for a, b in BONES.values(): a, b = np.array(a), np.array(b); t = np.clip(((P - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1); D.append(np.linalg.norm(P - (a + t[:, None] * (b - a)), axis=1))
D = np.array(D); k = list(BONES)
for i, n in enumerate(k):     # keep left and right apart, keep arms off the ribs
    if n.endswith('L'): D[i][P[:, 0] < 0] += 1
    if n.endswith('R'): D[i][P[:, 0] > 0] += 1
    if n[:2] in ('ua',): D[i] += np.clip(.16 - np.abs(P[:, 0]), 0, 1) * 2
W = np.exp(-(D / .045) ** 1.0); o = np.argsort(-W, 0)[:2]; r = np.arange(len(P)); wa, wb = W[o[0], r], W[o[1], r]; w = wa / (wa + wb + 1e-9)
mat = np.stack([o[0], o[1], np.round(w * 255), ((P[:, 1] > 1.655) & (P[:, 2] < .045) | (P[:, 2] < -.06) & (P[:, 1] > 1.6)) * 1], 1).astype(np.uint8); uv = np.stack([np.arctan2(P[:, 0], P[:, 2]), P[:, 1]], 1)
blob = []; off = 0
def put(a): global off; b = a.tobytes(); b += b'\0' * (-len(b) % 4); blob.append(b); q = off; off += len(b); return q
man = dict(pieces=[dict(name='dancer.0', nv=len(P), ni=T.size, pos=put(P.astype(np.float32)), nor=put(N.astype(np.float32)), uv=put(uv.astype(np.float32)), mat=put(mat), idx=put(T.astype(np.uint32)))])
open(f'{TMP}/dancer.bin', 'wb').write(b''.join(blob)); json.dump(man, open(f'{TMP}/dancer.json', 'w')); subprocess.run(['node', f'{HERE}/pack.mjs', f'{TMP}/dancer', f'{ROOT}/public/assets/shinkai/dancer.glb'], check=True, cwd=ROOT); print(len(P), len(T), P.min(0), P.max(0))
