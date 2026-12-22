"""Puts the kit into the landscape: writes public/assets/boreal/sites.json and checks that nothing reaches into the road or the camera's way.

Every entry: piece, position, quaternion, scale xyz, tint (index), seed. Frames of the lap are used as `road` coordinates, the baked surface for the ground."""
import json, sys
import numpy as np
import bpy  # noqa: F401
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
from scipy.ndimage import map_coordinates
from scipy.spatial import cKDTree
from common import *
from check import inside

T = Track(); L = T.length; TREE = cKDTree(T.p); PLAN = cKDTree(T.p[:, [0, 2]]); SF = np.load(os.path.join(TMP, 'surface.npz')); S = SF['S']; X0 = CX - INNER_D * (INNER_N - 1) / 2; Z0 = CZ - INNER_D * (INNER_N - 1) / 2
KIT = np.load(os.path.join(TMP, 'kit.npz')); NAMES = sorted({k.split('.')[0] for k in KIT.files}); BOX = {n: (KIT[n + '.p'].min(0), KIT[n + '.p'].max(0)) for n in NAMES}
G_ = np.load(os.path.join(TMP, 'glacier.npz')); ICE = BVHTree.FromPolygons(G_['p'].tolist(), G_['i'].tolist(), all_triangles=True)
SIDE = np.cross(T.t, [0, 1, 0]); SIDE /= np.linalg.norm(SIDE, axis=1, keepdims=True); AHEAD = np.cross([0, 1, 0], SIDE)
rng = np.random.default_rng(11); OUT_ = []; SER = np.load(os.path.join(TMP, 'serac.npz')); INAMES = sorted({k.split('.')[0] for k in SER.files}); ICEP = []
Z = {z.get('tag') or z['kind']: (z['s0'], z['s1']) for z in T.features['zones']}

def ground(x, z): return float(map_coordinates(S, [[(z - Z0) / INNER_D], [(x - X0) / INNER_D]], order=1)[0])
def basis(z, up=(0, 1, 0)):
    """Rotation whose +Z looks along z, with the given up."""
    u = np.asarray(up, float); u = u / np.linalg.norm(u); z = np.asarray(z, float); z = z - u * (z @ u); z /= np.linalg.norm(z); return np.stack([np.cross(u, z), u, z], 1)
def turn(R, deg): a = math.radians(deg); return R @ np.array([[math.cos(a), 0, math.sin(a)], [0, 1, 0], [-math.sin(a), 0, math.cos(a)]])
def put(name, p, R=None, sc=1.0, tint=0, seed=None, check=True, low=1):
    R = np.eye(3) if R is None else R; sc = np.full(3, sc) if np.isscalar(sc) else np.asarray(sc, float); q = Matrix(R.tolist()).to_quaternion(); OUT_.append((name, np.asarray(p, float), (q.x, q.y, q.z, q.w), sc, tint, rng.random() if seed is None else seed, check, low, R))
def plan(x, z): return PLAN.query([x, z])[0]
def at(s, x, h=0.0):
    """Point beside the road in plan, h above the road edge."""
    i = T.idx(s); return T.p[i] + SIDE[i] * x + [0, h + T.r[i][1] * np.clip(x, -T.w[i] / 2, T.w[i] / 2), 0], i
def beside(name, s, x, face=None, h=None, deg=0, **k):
    """Stands at lateral offset x from the road's edge (sign = side) on the snow, facing the road, turned by deg towards oncoming cars."""
    i = T.idx(s); X = math.copysign(abs(x) + T.w[i] / 2, x); p, i = at(s, X); p[1] = (ground(p[0], p[2]) if h is None else p[1] + h); R = basis(-SIDE[i] * math.copysign(1, x)); put(name, p, turn(R, deg * math.copysign(1, x)), **k); return p
def across(name, s, h=0.0, **k): i = T.idx(s); put(name, T.p[i] + [0, h, 0], basis(-AHEAD[i]), **k)
def free(x, z, r): return plan(x, z) > r
def outdoors(s): s %= L; return not (Z['canyon'][0] - 40 < s < Z['bridge'][1] + 30 or Z['jump_'][0] - 20 < s < Z['jump_'][1] + 20 if 'jump_' in Z else Z['canyon'][0] - 40 < s < Z['bridge'][1] + 30)
GAP = Z['gap']; CAVE = Z['cave']; CAN = Z['canyon']; PIPE = Z['pipe']; GRAV = Z['grav']; BR = Z['bridge']; ST = T.startS
def rng_(a, b): return rng.uniform(a, b)

def crowd(p, R, n=1, w=5.8):
    for k in range(n): put(f'crowd{rng.integers(4)}', p + R[:, 0] * (k - (n - 1) / 2) * w, R, low=0 if k % 2 else 1)
def camp(x, z, yaw, tents=3, people=2, fire=True, hut=False, cat=False):
    """Tents, crates and people round a fire. x, z is the fire."""
    y = ground(x, z); a0 = math.radians(yaw); c = np.array([x, y, z])
    if fire: put('fire', c); put('sledcamp', [x + 2.6 * math.cos(a0 + 2), ground(x + 2.6 * math.cos(a0 + 2), z + 2.6 * math.sin(a0 + 2)), z + 2.6 * math.sin(a0 + 2)], basis([math.cos(a0), 0, math.sin(a0)]))
    for k in range(people):
        a = a0 + math.pi * (.35 + 1.1 * (k + .5) / people) + math.pi; q = np.array([x + 3.4 * math.cos(a), 0, z + 3.4 * math.sin(a)]); q[1] = ground(q[0], q[2]); put(f'crowd{rng.integers(4)}', q, basis([x - q[0], 0, z - q[2]]), .98)
    for k in range(tents):
        a = a0 + math.pi * (k + .5) / tents; r = 9.5 + rng_(0, 2); q = [x + r * math.cos(a), 0, z + r * math.sin(a)]; q[1] = ground(q[0], q[2]); put('tent', q, basis([x - q[0], 0, z - q[2]]), rng_(.9, 1.15), tint=int(rng.integers(1, 6)))
    a = a0 + math.pi * 1.05; q = [x + 11 * math.cos(a), 0, z + 11 * math.sin(a)]; q[1] = ground(q[0], q[2]); put('crates', q, basis([math.cos(a), 0, math.sin(a)]))
    if hut: q = [x + 19 * math.cos(a0 + 1.4), 0, z + 19 * math.sin(a0 + 1.4)]; q[1] = ground(q[0], q[2]); put('hut', q, basis([x - q[0], 0, z - q[2]]))
    if cat: q = [x + 13 * math.cos(a0 - .35), 0, z + 13 * math.sin(a0 - .35)]; q[1] = ground(q[0], q[2]) + .05; put('cat', q, basis([math.cos(a0 + 1), 0, math.sin(a0 + 1)]))

# ── along the whole lap ──
n = round(L / 24)
for k in range(n):
    s = k * L / n; i = T.idx(s)
    if GAP[0] - 6 < s < GAP[1] + 6 or PIPE[0] - 25 < s < PIPE[1] + 25: continue
    for sd in (-1, 1):
        w = T.w[i] / 2 + 1.7; grav = CAVE[0] < s < CAVE[1] + 8; up = T.u[i] if grav else np.array([0, 1., 0]); p = T.p[i] + (T.r[i] * sd * w - T.u[i] * .55 if grav else T.r[i] * sd * T.w[i] / 2 + SIDE[i] * sd * 2.0 - [0, .5, 0])
        if grav and GRAV[0] < s < GRAV[1] and k % 2: continue
        put('lamp', p, basis(-T.r[i] * sd, up), low=1 if k % 2 == 0 else 0)
# light masts on the snow sections
for a, b, st, sd in ((7420, 8010, 56, -1), (6680, 7230, 62, 1), (3240, 3420, 60, 1), (3560, 4000, 70, -1), (6150, 6420, 64, -1), (560, 900, 60, 1)):
    for k, s in enumerate(np.arange(a, b, st)): beside('mast', s, sd * 3.2)
# marker poles on the outside of bends, fences to windward
for a, b, sd in ((400, 610, -1), (640, 930, 1), (3380, 3520, 1), (3640, 3960, -1), (4520, 4660, 1), (4680, 4880, -1), (4880, 5080, 1), (5090, 5240, -1), (5400, 5580, -1), (6440, 6640, 1), (7180, 7640, -1)):
    for s in np.arange(a, b, 11.0): beside('pole', s, sd * 4.4)
    for s in np.arange(a + 20, b - 10, 10.4): beside('fence', s, sd * (15 + 3 * math.sin(s * .02)), low=0)
for k, (s, sd) in enumerate(((300, 1), (340, 1), (560, -1), (585, -1), (760, 1), (788, 1), (3250, -1), (3282, -1), (3440, 1), (3466, 1), (3600, -1), (3800, -1), (3828, -1), (4080, 1), (4112, 1), (4585, 1), (4780, -1), (4806, -1), (4990, 1), (5160, -1), (5290, 1), (5322, 1), (5462, -1), (5490, -1),
                               (6190, 1), (6222, 1), (6540, 1), (6568, 1), (6700, -1), (6732, -1), (6900, 1), (6932, 1), (7100, -1), (7300, -1), (7330, -1), (7500, -1), (7530, -1), (7640, 1), (7672 - L, 1), (40, 1), (72, 1), (104, 1))):
    beside(f'board{(k * 5 + k // 6) % 6}', s, sd * 5.4, deg=-24)
for s in (120, 262, 640, 905, 1090, 3330, 3390, 3700, 4040, 4470, 4690, 4900, 5110, 5400, 6240, 6440, 6640, 7180, 7400, 7600):
    beside('panel', s, (1 if int(s) % 20 else -1) * 2.7, deg=-60)
# rock and drifts of boulders in the snowfields
for s in np.arange(420, L, 46):
    if CAN[0] - 60 < s < 3200 or PIPE[0] - 30 < s < PIPE[1] + 40: continue
    for sd in (-1, 1):
        if rng.random() < .42: continue
        X = sd * rng_(26, 85) ; p, i = at(s, X); r = rng.integers(3); sc = rng_(.55, 1.25)
        if free(p[0], p[2], 11 + BOX[f'rock{r}'][1][0] * sc + 6) and ground(p[0], p[2]) > LAKE_Y + 2: put(f'rock{r}', [p[0], ground(p[0], p[2]) - .5, p[2]], turn(np.eye(3), rng_(0, 360)), sc)

# ── station terrace ──
across('gantry', ST + 4, -.02)
FACE_W = basis([-1, 0, 0]); FACE_E = basis([1, 0, 0])
def pad(x, z): return ground(x, z)
put('hall', [62, pad(56, -40) - .1, -40], FACE_W); put('hall', [66, pad(60, 30) - .1, 34], turn(FACE_W, -8), .92)
put('control', [54, pad(54, -88) - .2, -88], FACE_W)
STACKS = [(112, -58, 1.15), (124, -18, 1.3), (112, 24, 1.1), (134, 58, .95)]
for x, z, k in STACKS: put('stack', [x, pad(x, z) - .3, z], turn(FACE_W, 180 if x < 120 else 60), k)
for x, z, k in ((92, 74, 1.0), (104, 92, .8), (90, 96, .7)): put('tank', [x, pad(x, z), z], np.eye(3), k)
put('dome', [92, pad(92, -140), -140], turn(FACE_W, 15)); put('dome', [128, pad(128, -178), -178], turn(FACE_W, -20), .62)
for k in range(9): x, z = 146 + k * 0.6, 40 - k * 24.5 * .5 - 0 * k; put('pipeline', [150, pad(150, 60 - k * 12) + .1, 60 - k * 12], FACE_E)
for k in range(5): put('pipeline', [156 + k * 12, pad(156 + k * 12, -52) + .1, -52], np.eye(3))
for k in range(15):      # grandstands on the left, lit by the sun
    s = ST - 86 + k * 12.15
    if k in (7,): continue
    i = T.idx(s); p, _ = at(s, -(T.w[i] / 2 + 5.0)); R = basis(SIDE[i]); y = T.p[i][1] + .15; put('stand', [p[0], y, p[2]], R)
    for r in range(6):
        for h in (-1, 1):
            if rng.random() < .93: put(f'crowd{rng.integers(4)}', np.array([p[0], y + 1.36 + r * .52, p[2]]) + R[:, 0] * h * 2.95 - R[:, 2] * (r * 1.0 - .1), R, low=r % 2)
s7 = ST - 86 + 7 * 12.15; i = T.idx(s7); p, _ = at(s7, -(T.w[i] / 2 + 7.5)); put('tower', [p[0], T.p[i][1], p[2]], turn(basis(SIDE[i]), 38))
beside('tower', ST + 150, 7.5, deg=-38)
for k in range(5):       # small stand and paddock on the right
    s = ST + 24 + k * 12.15; i = T.idx(s); p, _ = at(s, T.w[i] / 2 + 5.0); R = basis(-SIDE[i]); y = T.p[i][1] + .15; put('stand', [p[0], y, p[2]], R)
    for r in range(6):
        for h in (-1, 1):
            if rng.random() < .9: put(f'crowd{rng.integers(4)}', np.array([p[0], y + 1.36 + r * .52, p[2]]) + R[:, 0] * h * 2.95 - R[:, 2] * (r * 1.0 - .1), R, low=r % 2)
for k in range(12): beside('flagpole', ST - 170 + k * 11, 3.6); 
FLAGS = []
for k in range(12): s = ST - 170 + k * 11; i = T.idx(s); p, _ = at(s, T.w[i] / 2 + 3.6); y = ground(p[0], p[2]); put('flag', [p[0], y + 7.35, p[2]], basis(-AHEAD[i]), tint=1 + k % 5, check=False)
for x, z, yaw, t, pe in ((34, 20, 20, 0, 3), (32, -96, 200, 0, 3), (36, 96, 90, 2, 2)): camp(x, z, yaw, t, pe)
put('cat', [36, pad(36, -20), -20], turn(FACE_W, 70)); put('cat', [40, pad(40, 60), 60], turn(FACE_W, 20)); put('crates', [30, pad(30, 46), 46], FACE_W); put('crates', [34, pad(34, -62), -62], FACE_E)
for x, z in ((26, 118), (190, 40), (178, 120), (100, 170)): put('sensor', [x, pad(x, z), z])
for k in range(7): a = math.radians(-60 + k * 30); x, z = 104 + math.cos(a) * 70, 118 + math.sin(a) * 34; 
# outside of the last corner: stands follow the bend
for k in range(9):
    s = 7318 + k * 15.5; i = T.idx(s); p, _ = at(s, -(T.w[i] / 2 + 9.0)); R = basis(SIDE[i]); y = max(ground(p[0], p[2]), T.p[i][1] - T.r[i][1] * T.w[i] / 2) - .3; put('stand', [p[0], y, p[2]], R)
    for r in range(6):
        for h in (-1, 1):
            if rng.random() < .75: put(f'crowd{rng.integers(4)}', np.array([p[0], y + 1.36 + r * .52, p[2]]) + R[:, 0] * h * 2.95 - R[:, 2] * (r * 1.0 - .1), R, low=r % 2)

# ── valley ──
camp(-28, -520, 200, 3, 2, cat=True); camp(150, -560, 30, 3, 3, hut=True); camp(300, -700, 180, 2, 2); camp(120, -780, 60, 3, 2, cat=True)
across('arch', 1036, sc=(1.14, 1.28, 1.1))
# ── the rift ──
def wall(s, sd, h):
    """Distance from the centre line to the ice at height h."""
    i = T.idx(s); o = T.p[i] + [0, h, 0]; q = ICE.ray_cast(Vector(o), Vector(SIDE[i] * sd), 90); return q[3] if q[0] is not None else None
import importlib.util
from common import lamps
for l in lamps(T):
    i = TREE.query(l[:3])[1]; sd = math.copysign(1, (l[:3] - T.p[i]) @ SIDE[i]); d = SIDE[i] * sd * .8 + T.t[i] * .35
    if l[5]: put('flood', l[:3] - [0, 1.15, 0], basis(d), 1.0 if l[4] < 14 else 1.7)
for s, h in ((1296, 26), (1588, 30), (1772, 24)):
    a, b = wall(s, 1, h), wall(s, -1, h); i = T.idx(s)
    if a and b and a + b < 90: put('footbridge', T.p[i] + SIDE[i] * (a - b) / 2 + [0, h, 0], basis(T.t[i]), ((a + b + 3) / 46, 1, 1)); R = basis(-T.t[i]); crowd(T.p[i] + SIDE[i] * (a - b) / 2 + [0, h, 0] - T.t[i] * .5, R, 3, 7.5)
for s, sd, h in ((1230, 1, 9.5), (1365, -1, 11), (1476, 1, 12), (1668, -1, 10), (1846, 1, 9.0), (1872, -1, 10.5)):
    a = wall(s, sd, h); i = T.idx(s)
    if a and a > T.w[i] / 2 + 4: k = min(1.0, (a - T.w[i] / 2 - 1.0) / 10.5); p = T.p[i] + SIDE[i] * sd * (a + .6) + [0, h, 0]; R = basis(-SIDE[i] * sd); put('lookout', p, R, (1, 1, k)); crowd(p + R[:, 2] * 7.6 * k, R, 1); put('lamp', p + R[:, 2] * 5 * k + R[:, 0] * 3.4, R); put('lamp', p + R[:, 2] * 5 * k - R[:, 0] * 3.4, R)
for s in (1995, 2020, 2046, 2694, 2720, 2746): i = T.idx(s); put('hoop', T.p[i], basis(-T.t[i], T.u[i]), (T.w[i] / 2 + 4.4) / 15.6)
# ── cathedral floor: a research camp on the mirror ice ──
cc = np.array([-250.3, 65.0, -1941.7]); 
def cav(name, a, r, yaw=None, sc=1.0, dy=0.0, **k): q = cc + [math.cos(math.radians(a)) * r, dy, math.sin(math.radians(a)) * r]; put(name, q, basis([cc[0] - q[0], 0, cc[2] - q[2]] if yaw is None else [math.cos(math.radians(yaw)), 0, math.sin(math.radians(yaw))]), sc, **k)
cav('dome', 200, 14, 150, .95)
for a, r, k in ((120, 34, 1.1), (142, 39, .95), (160, 44, 1.05), (262, 36, 1), (284, 42, 1.1)): cav('tent', a, r, sc=k, tint=int(rng.integers(1, 6)))
for a, r in ((60, 24), (20, 40), (310, 30), (100, 52)): cav('fire', a, r); cav(f'crowd{rng.integers(4)}', a + 7, r + 1.5); cav('sledcamp', a - 7, r)
for a, r, y in ((40, 36, 90), (325, 52, 200), (180, 52, 10)): cav('cat', a, r, y)
# the wall-ride looks down on the rim of the floor: people, tents and fires close below the road all the way round
for k, sq in enumerate(np.arange(2105, 2660, 21.0)):
    q = T.at(sq) - cc; a = math.degrees(math.atan2(q[2], q[0])); R0 = math.hypot(q[0], q[2]) - 13.5; m = k % 4
    if m == 0: cav('fire', a, R0 - 5); cav(f'crowd{rng.integers(4)}', a + 1.6, R0 - 3.2); cav(f'crowd{rng.integers(4)}', a - 1.9, R0 - 8.0); cav('sledcamp', a - 1.9, R0 - 4)
    if m == 1: [cav('tent', a + (j - 1) * 3.6, R0 - 7 - 5 * (j == 1), sc=rng_(1.0, 1.3), tint=int(rng.integers(1, 6))) for j in range(3)]; cav(f'crowd{rng.integers(4)}', a, R0 - 4, a + 180)
    if m == 2: cav('cat', a, R0 - 8, a * 2.3); cav('crates', a + 3, R0 - 6); cav(f'crowd{rng.integers(4)}', a - 3, R0 - 3, a + 180)
    if m == 3: cav('hut', a, R0 - 15); cav(f'crowd{rng.integers(4)}', a + 1, R0 - 6, a + 180); cav('fire', a - 3.4, R0 - 9)
    cav('lamp', a + 2, R0 - 1.5, sc=1.5); cav('lamp', a - 3.4, R0 - 1.5, sc=1.5)
for a, r in ((80, 40), (240, 30), (350, 28)): cav('crates', a, r)
for a in (100, 220, 330): cav('flood', a, 48, a, 2.0)

# ── crevasse bridge ──
for s in np.arange(BR[0] - 4, BR[1] + 6, 8.0): i = T.idx(s); put('deckrib', T.p[i], basis(-T.t[i]), (T.w[i] / 18.0 * .985, 1, 1), check=False)
for s in (2852, 2956):
    i = T.idx(s); put('stayed', T.p[i], basis(-AHEAD[i]))
    for k in range(1, 9):
        for dr in (-1, 1):
            for sd in (-1, 1):
                q = s + dr * (6 + k * 6.0)
                if not BR[0] - 8 < q < BR[1] + 10: continue
                j = T.idx(q); y = 18 + k * 3.2; w = 6.2 - (y - 30) / 16 * 5.2 if y > 30 else 13.0 - (y - 12) / 18 * 6.8; A = T.p[i] + SIDE[i] * sd * (w - .2) + [0, y, 0]; B = T.p[j] + SIDE[j] * sd * (T.w[j] / 2 + 4.4) + [0, -1.4, 0]; d = B - A; put('rodunit', A, basis(d / np.linalg.norm(d), np.cross(d, SIDE[i]) / np.linalg.norm(np.cross(d, SIDE[i])) if True else None), (.055, .055, np.linalg.norm(d)))
# landing and the hard left
camp(392, -1370, 120, 3, 3, cat=True); camp(565, -1500, 300, 2, 2); camp(560, -1800, 250, 3, 2, hut=True)
for k in range(5):
    s = 3372 + k * 14; i = T.idx(s); p, _ = at(s, T.w[i] / 2 + 8.5); R = basis(-SIDE[i]); y = max(ground(p[0], p[2]), T.p[i][1]) - .4; put('stand', [p[0], y, p[2]], R)
    for r in range(6):
        for h in (-1, 1):
            if rng.random() < .8: put(f'crowd{rng.integers(4)}', np.array([p[0], y + 1.36 + r * .52, p[2]]) + R[:, 0] * h * 2.95 - R[:, 2] * (r * 1.0 - .1), R, low=r % 2)

# ── ridge ──
for s, x, k in ((4060, 34, 1.0), (4150, 44, 1.25), (4262, 36, 1.05)): i = T.idx(s); p, _ = at(s, -(T.w[i] / 2 + x)); put('dish', [p[0], ground(p[0], p[2]) - .5, p[2]], basis([.4, 0, -.9]), k)
for s, x, a in ((4100, 19, 20), (4210, 21, 200), (4320, 19, 60)): i = T.idx(s); p, _ = at(s, T.w[i] / 2 + x); camp(p[0], p[2], a, 2, 3)
for k in range(9): s = 4030 + k * 26; i = T.idx(s); p, _ = at(s, T.w[i] / 2 + 3.2); y = ground(p[0], p[2]); put('flagpole', [p[0], y, p[2]]); put('flag', [p[0], y + 7.35, p[2]], basis(-AHEAD[i]), tint=1 + (k * 2) % 5, check=False)
for s in (4180, 4440): i = T.idx(s); p, _ = at(s, -(T.w[i] / 2 + 22)); put('hut', [p[0], ground(p[0], p[2]) + .2, p[2]], turn(basis(SIDE[i]), 14))
across('arch', 4506, sc=(1.18, 1.3, 1.1)); beside('sensor', 4350, -9)
# ── slalom: turbines and the cable car ──
TURB = [(1075, -1255, 1.0), (1208, -1240, 1.12), (1150, -1072, .95), (1322, -1108, 1.1), (1370, -962, 1.2), (1196, -905, 1.0), (1510, -880, 1.15), (1310, -742, 1.0), (1562, -700, 1.1), (1400, -560, .95), (1590, -500, 1.15), (1010, -1090, .9), (1660, -960, 1.3), (1480, -1130, 1.3), (1340, -1330, 1.3), (1720, -760, 1.35)]
WIND = basis([-.55, 0, -.83])
for x, z, k in TURB:
    if not free(x, z, 21): print('turbine too close', x, z, round(plan(x, z), 1))
    y = ground(x, z) - .6; R = turn(WIND, rng_(-7, 7)); put('turbine', [x, y, z], R, k); put('rotor', np.array([x, y + 46 * k, z]) + R[:, 2] * 3.0 * k, R, k, check=False)
A, B = np.array([985., -800.]), np.array([1640., -1052.]); NP = 7; d = (B - A) / np.linalg.norm(B - A); PY = []
CR = float((np.array([1267.9, -909.9]) - A) @ d); LEN = float(np.linalg.norm(B - A))
for u in (0, CR * .36, CR * .70, CR - 25, CR + 25, CR + (LEN - CR) * .38, CR + (LEN - CR) * .69, LEN):
    q = A + d * u; sc = .70 if abs(u - CR) < 30 else .95
    if not free(q[0], q[1], 17): q = q + d * 24
    if not free(q[0], q[1], 17): print('pylon too close', q, plan(*q))
    y = ground(*q) - .3; put('pylon', [q[0], y, q[1]], basis([d[0], 0, d[1]]), sc); PY.append([round(float(v), 2) for v in (q[0], y + 30.05 * sc, q[1])])
    if sc < .8: put('flood', [q[0] + 3.5, ground(q[0] + 3.5, q[1] + 3) - .05, q[1] + 3], basis([-d[0], 0, -d[1]]), 1.1)
q = A + d * (CR - 58) + np.array([d[1], -d[0]]) * 16; put('hall', [q[0], ground(*q) - .2, q[1]], basis([d[0], 0, d[1]]), .72)      # lower station of the line
camp(1225, -770, 100, 3, 3, hut=True); camp(1255, -1150, 300, 2, 2); camp(1552, -640, 200, 3, 2, cat=True); camp(1530, -440, 180, 2, 3, hut=True)
# ── after the pipe, back straight ──
across('arch', 6236, sc=(1.24, 1.32, 1.1)); camp(640, -520, 100, 3, 2, hut=True); camp(430, -510, 60, 3, 3, cat=True); camp(330, -330, 170, 2, 2); camp(410, -60, 0, 3, 3, hut=True)
for k in range(13): s = 6700 + k * 40; i = T.idx(s); p, _ = at(s, -(T.w[i] / 2 + 24)); a = AHEAD[i]; put('pipeline', [p[0], ground(p[0], p[2]) + .15, p[2]], basis(SIDE[i])) ; q = p + a * 12; put('pipeline', [q[0], ground(q[0], q[2]) + .15, q[2]], basis(SIDE[i])); q = p + a * 24; put('pipeline', [q[0], ground(q[0], q[2]) + .15, q[2]], basis(SIDE[i]))

# ── one landmark per sector ──
# climb: a geothermal outpost, dome and plumes, straight ahead of the bend
for x, z, k in ((712, -1806, 1.55), (752, -1788, .8), (672, -1812, .62)): put('dome', [x, ground(x, z) - .4, z], basis([-.35, 0, 1]), k)
for x, z, k in ((742, -1838, .95), (690, -1846, .8), (782, -1822, .7)): STACKS.append((x, z, k)); put('stack', [x, ground(x, z) - .4, z], basis([-.3, 0, 1]), k)
for k in range(5): x, z = 690 + k * 12, -1782; put('pipeline', [x, ground(x, z) + .1, z], np.eye(3))
put('tank', [656, ground(656, -1794), -1794], np.eye(3), .7); put('cat', [700, ground(700, -1772), -1772], basis([.8, 0, .4])); camp(724, -1768, 80, 0, 3)
# ridge: the big ear, and an expedition camp at the rail
i = T.idx(4392); p, _ = at(4392, -(T.w[i] / 2 + 40)); put('dish', [p[0], ground(p[0], p[2]) - .8, p[2]], basis([.2, 0, -.98]), 2.1)
for s_, sd, x_ in ((4268, 1, 15), (4352, 1, 17), (5062, -1, 17), (5108, -1, 18), (5262, 1, 16), (3560, 1, 16), (3668, -1, 17), (6300, 1, 17), (6960, 1, 17), (640, -1, 17)):
    i = T.idx(s_); p, _ = at(s_, sd * (T.w[i] / 2 + x_)); camp(p[0], p[2], math.degrees(math.atan2(-SIDE[i][2] * sd, -SIDE[i][0] * sd)) + 40, 3, 4)
    if s_ in (4268, 5108, 6960): q, _ = at(s_ + 14, sd * (T.w[i] / 2 + x_ + 6)); put('cat', [q[0], ground(q[0], q[2]) + .05, q[2]], turn(basis(AHEAD[i]), 25 * sd))
    for k in (-2, -1, 1, 2): j = T.idx(s_ + k * 9); q, _ = at(s_ + k * 9, sd * (T.w[j] / 2 + 4.2)); y = ground(q[0], q[2]); put('flagpole', [q[0], y, q[2]]); put('flag', [q[0], y + 7.35, q[2]], basis(-AHEAD[j]), tint=1 + (k + 2) % 5, check=False)
# ── things right behind the rail, all the way round ──
def near(a, b, step):
    s = a
    while s < b:
        for sd in (-1, 1):
            if rng.random() < .22: continue
            q_ = s + rng_(-4, 4); i = T.idx(q_); X = sd * (T.w[i] / 2 + rng_(4.4, 9.0)); p, _ = at(q_, X); g = ground(p[0], p[2]); u = rng.random(); F = basis(-SIDE[i] * sd)
            if g < LAKE_Y + 2 or any((p[0] - e[1][0]) ** 2 + (p[2] - e[1][2]) ** 2 < 2.6 ** 2 for e in OUT_ if e[0] not in ('lamp',)): continue
            if u < .42: ice('block' if u < .24 else 'blocks', p[0], p[2], None, rng_(.28, .62), r=2, tilt=rng_(-8, 8))
            elif u < .54: put('rock%d' % rng.integers(3), [p[0], g - .2, p[2]], turn(np.eye(3), rng_(0, 360)), rng_(.16, .30))
            elif u < .64: put('crates', [p[0], g, p[2]], turn(F, rng_(-40, 40)), rng_(.8, 1.05), low=0)
            elif u < .74: put('fire', [p[0], g, p[2]]); q = p + SIDE[i] * sd * 2.4; put(f'crowd{rng.integers(4)}', [q[0], ground(q[0], q[2]), q[2]], F, .95)
            elif u < .82: put(f'crowd{rng.integers(4)}', [p[0], g, p[2]], F, .95, low=0)
            elif u < .90: put('sledcamp', [p[0], g, p[2]], turn(F, rng_(50, 120)), 1.0, low=0)
            else: put('sensor', [p[0], g, p[2]], F, rng_(.6, .9))
        s += step * rng_(.7, 1.3)

# ── free-standing ice ──
def ice(name, x, z, yaw=None, sc=1.0, y=None, tilt=0.0, low=1, r=None):
    R = turn(np.eye(3), rng_(0, 360) if yaw is None else yaw); a = math.radians(tilt); R = R @ np.array([[1, 0, 0], [0, math.cos(a), -math.sin(a)], [0, math.sin(a), math.cos(a)]]); e = SER[name + '.p']; rad = np.hypot(e[:, 0], e[:, 2]).max() * sc
    if not (r or free(x, z, 15 + rad)): return False
    if any((x - q[1][0]) ** 2 + (z - q[1][2]) ** 2 < (rad * .8 + q[6]) ** 2 for q in ICEP): return False
    if r == 2 and plan(x, z) < T.w[PLAN.query([x, z])[1]] / 2 + 2.4 + rad: return False
    for e_ in OUT_:
        if e_[0] in ('lamp', 'pole', 'fence', 'crowd0', 'crowd1', 'crowd2', 'crowd3', 'sledcamp', 'crates', 'flag', 'flagpole', 'panel', 'flood') and not name == 'berg': rr = 1.5
        else: rr = np.hypot(*np.maximum(np.abs(BOX[e_[0]][0]), np.abs(BOX[e_[0]][1]))[[0, 2]] * e_[3][[0, 2]]) * .8
        if e_[0] != 'rotor' and (x - e_[1][0]) ** 2 + (z - e_[1][2]) ** 2 < (rad * .85 + rr) ** 2 and r != 1: return False
    ICEP.append((name, np.array([x, ground(x, z) - .3 * sc if y is None else y, z]), R, sc, low, rng.random(), rad * .8)); return True
def field(a, b, side, x0, x1, step, kinds, k0=.8, k1=1.25, jit=.5):
    """Loose rows of ice along the road, thinning out with the distance."""
    s = a
    while s < b:
        i = T.idx(s); p, _ = at(s, side * (T.w[i] / 2 + x0 + (x1 - x0) * rng.random() ** 1.5)); n = kinds[rng.integers(len(kinds))]; w = math.degrees(math.atan2(AHEAD[i][0], AHEAD[i][2]))
        ice(n, p[0], p[2], w + 90 + rng_(-35, 35) if n in ('fin', 'ridge') else None, rng_(k0, k1), tilt=rng_(-5, 5)); s += step * rng_(1 - jit, 1 + jit)
GATE = 6452; i = T.idx(GATE); ice('gate', T.p[i][0], T.p[i][2], math.degrees(math.atan2(-AHEAD[i][0], -AHEAD[i][2])), 1.0, y=T.p[i][1] - .6, r=1)
for sx in (-1, 1): q = T.p[i] + SIDE[i] * sx * 21.0 - AHEAD[i] * 10.5; put('flood', [q[0], ground(q[0], q[2]) - .1, q[2]], basis(SIDE[i] * sx + AHEAD[i] * .8), 1.2)
# the old arch before the pipe, broken by the wind
G2 = 5312; i = T.idx(G2); ice('gate', T.p[i][0], T.p[i][2], math.degrees(math.atan2(AHEAD[i][0], AHEAD[i][2])), .93, y=T.p[i][1] - .6, r=1)
for sx in (-1, 1): q = T.p[i] + SIDE[i] * sx * 19.5 + AHEAD[i] * 9.8; put('flood', [q[0], ground(q[0], q[2]) - .1, q[2]], basis(SIDE[i] * sx - AHEAD[i] * .8), 1.2)
# broken front of the glacier on both sides of the road into the rift
for sd in (-1, 1): field(850, 1085, sd, 16, 120, 9, ('tower', 'spire', 'blocks', 'ridge', 'block', 'tower'), .6, 1.25)
field(470, 860, 1, 45, 170, 34, ('ridge', 'fin', 'tower', 'blocks'), .7, 1.2); field(300, 860, -1, 40, 200, 36, ('ridge', 'fin', 'blocks', 'tower', 'spire'), .7, 1.25)
# banks of the river, landing, climb
for sd in (-1, 1): field(3172, 3330, sd, 9, 70, 13, ('blocks', 'block', 'ridge', 'tower'), .6, 1.15)
field(3340, 3720, 1, 24, 130, 27, ('ridge', 'fin', 'tower', 'spire'), .7, 1.3); field(3420, 4010, -1, 18, 120, 24, ('fin', 'ridge', 'spire', 'blocks', 'tower'), .7, 1.3); field(3740, 4010, 1, 22, 110, 26, ('spire', 'fin', 'ridge', 'blocks'), .8, 1.3)
# ridge and slalom
field(4040, 4500, 1, 34, 120, 40, ('fin', 'spire', 'ridge'), .8, 1.35); field(4040, 4500, -1, 24, 90, 48, ('fin', 'ridge', 'blocks'), .7, 1.1)
for sd in (-1, 1): field(4540, 5560, sd, 20, 140, 27, ('fin', 'ridge', 'tower', 'spire', 'blocks'), .65, 1.3)
# after the pipe, back straight, last bend
for sd in (-1, 1): field(6160, 6680, sd, 17, 130, 24, ('spire', 'tower', 'fin', 'ridge', 'blocks'), .7, 1.35)
field(6700, 7260, -1, 40, 150, 30, ('fin', 'spire', 'ridge', 'tower'), .7, 1.3); field(6690, 7200, 1, 22, 120, 34, ('ridge', 'fin', 'blocks', 'tower'), .6, 1.15); field(7240, 7560, -1, 36, 130, 32, ('fin', 'ridge', 'spire'), .8, 1.3)
for a, b in ((420, 1060), (3190, 3520), (3560, 4015), (4030, 4500), (4530, 5560), (6170, 6680), (6700, 7250), (7560, 7640)): near(a, b, 12.5)
# icebergs in the lake and the river
for x, z, k in ((430, -1180, .9), (520, -1105, 1.25), (470, -930, .8), (600, -1010, 1.6), (690, -1120, 1.0), (560, -800, .75), (720, -900, 1.2), (800, -1010, .8), (640, -760, .6), (790, -800, .9), (400, -1040, .7), (250, -1590, .55), (300, -1680, .7), (180, -1520, .5)):
    ice('berg', x, z, None, k, y=LAKE_Y - .1 * k)

# ── clearance ──
if __name__ == '__main__':
    bad = {}; far = []
    for e in OUT_:
        name, p, q, sc, tint, seed, chk, low, R = e
        if not chk: continue
        lo, hi = BOX[name]; rad = np.linalg.norm(np.maximum(np.abs(lo), np.abs(hi)) * sc)
        if TREE.query(p)[0] > rad + 25: continue
        t = KIT[name + '.p'][KIT[name + '.i'].astype(int)]; V = np.concatenate([t.reshape(-1, 3), t.mean(1), (t[:, 0] + t[:, 1]) / 2, (t[:, 1] + t[:, 2]) / 2, (t[:, 0] + t[:, 2]) / 2]) * sc; V = V @ R.T + p; h, at_ = inside(T, TREE, V, side=1.0, h0=.0, h1=8.4)
        if h.any(): bad.setdefault(name, set()).add(int(at_[h][0]))
        # the camera swings a little beyond the rail
        if name not in ('lamp', 'pole', 'panel'):
            h, at_ = inside(T, TREE, V, side=1.9, h0=1.6, h1=6.5)
            if h.any(): far.append((name, int(at_[h][0])))
    print(len(OUT_), 'instances;', 'in the way:', {k: sorted(v) for k, v in bad.items()} or 'nothing'); print('close to the camera:', sorted(set(far)))
    hot = {}
    for name, p, R, sc, low, seed, rad in ICEP:
        t = SER[name + '.p'][SER[name + '.i'].astype(int)] * sc @ R.T + p; V = np.concatenate([t.reshape(-1, 3), t.mean(1)]); h, at_ = inside(T, TREE, V, side=2.2, h0=.0, h1=9.0)
        if h.any(): hot.setdefault(name, []).append(int(at_[h][0]))
    print(len(ICEP), 'pieces of ice; in the way:', hot or 'nothing', {n: sum(e[0] == n for e in ICEP) for n in INAMES}, sum(len(SER[e[0] + '.i']) for e in ICEP), 'tris')
    icd = [v for name, p, R, sc, low, seed, rad in ICEP for v in (INAMES.index(name), *np.round(p, 2).tolist(), *np.round(np.array(Matrix(R.tolist()).to_quaternion())[[1, 2, 3, 0]], 4).tolist(), round(float(sc), 3))]
    cnt = {n: sum(e[0] == n for e in OUT_) for n in NAMES}; tri = sum(cnt[n] * len(KIT[n + '.i']) for n in NAMES); print({k: v for k, v in cnt.items() if v}, tri, 'tris')
    names = [n for n in NAMES if cnt[n]]; D = [[names.index(e[0]), *np.round(e[1], 3).tolist(), *np.round(e[2], 4).tolist(), *np.round(e[3], 3).tolist(), int(e[4]), round(float(e[5]), 3), int(e[7])] for e in OUT_]
    # light volumes: x, y, z, reach, strength, kind (0 steady, 1 fire, 2 white, halo only)
    GL = {'lamp': [(0, 1.1, 0, 4.4, 1, 0)], 'flood': [(0, 1.2, .3, 12, 1.1, 0)], 'fire': [(0, .95, 0, 11, 1.5, 1)], 'tent': [(0, 1.0, .5, 5.5, .5, 0)], 'dome': [(0, 6, 4, 26, .9, 0)], 'hall': [(x, 3.5, 10.5, 15, .8, 0) for x in (-16, -5, 6, 17)], 'hut': [(0, 2.6, 5.5, 9, .8, 0)], 'mast': [(0, 10.0, 3.2, 9, .8, 2)],
          'stand': [(-3, 6.4, -1.4, 7.5, .7, 0), (3, 6.4, -1.4, 7.5, .7, 0)], 'footbridge': [(x, -3.7, 0, 6, .9, 0) for x in (-15, -5, 5, 15)], 'cat': [(0, 1.6, 4.6, 7, .7, 2)], 'control': [(0, 25, 0, 14, .8, 0), (0, 2, 5, 8, .7, 0)], 'sledcamp': [(.4, 1.0, 0, 4, .5, 0)], 'pole': [(0, 3.05, 0, 2.2, .5, 0)], 'gantry': [(-10.5, 11.5, 1.6, 8, .8, 2), (10.5, 11.5, 1.6, 8, .8, 2)], 'hoop': [(-14.5, 3, 0, 9, .8, 0), (14.5, 3, 0, 9, .8, 0), (0, 14.4, 0, 8, .5, 0)], 'tower': [(0, 3, 2.4, 6, .5, 0)]}
    glow = [np.round([*(e[1] + e[8] @ (np.array(g[:3]) * e[3])), g[3] * e[3].min() ** .5, g[4], g[5]], 2).tolist() for e in OUT_ for g in GL.get(e[0], [])]
    glow += [[*np.round(l[:3], 2).tolist(), 15.0, .85, 0] for l in lamps(T) if not l[5]]
    # spindrift: where the wind (0.55, 0.83) leaves an edge; x, y, z, length, height
    drift = []
    for s in np.arange(CAN[0] + 30, CAN[1] - 20, 27):
        for sd in (-1, 1):
            i = T.idx(s); best = None
            for x in np.arange(16, 90, 2.0):
                p = T.p[i] + SIDE[i] * sd * x; y = ground(p[0], p[2])
                if y > T.p[i][1] + 34: best = (p[0], y, p[2]); break
            if best: drift.append([*best, rng_(38, 66), rng_(9, 17)])
    for s in np.arange(4030, 4520, 34): i = T.idx(s); p, _ = at(s, -(T.w[i] / 2 + rng_(6, 20))); drift.append([p[0], ground(p[0], p[2]), p[2], rng_(40, 70), rng_(5, 10)])
    for s in np.arange(4560, 5400, 60): i = T.idx(s); p, _ = at(s, -(T.w[i] / 2 + rng_(10, 40))); drift.append([p[0], ground(p[0], p[2]), p[2], rng_(40, 70), rng_(4, 8)])
    for s in np.arange(5600, 6130, 30): i = T.idx(s); p, _ = at(s, -27); drift.append([p[0], ground(p[0], p[2]) - .5, p[2], rng_(26, 40), rng_(4, 7)])
    # low streams that cross the road with the wind
    for a, b, st in ((430, 1000, 62), (3240, 3520, 54), (3600, 4020, 40), (4040, 4500, 44), (4560, 5560, 38), (6190, 6680, 54), (6720, 7230, 58)):
        for s in np.arange(a, b, st): i = T.idx(s); p, _ = at(s, rng_(-8, 8)); ln = rng_(46, 74); drift.append([p[0] - .55 * ln * .45, T.p[i][1] - .4, p[2] - .83 * ln * .45, ln, rng_(1.5, 2.8)])
    drift = [np.round(v, 1).tolist() for v in drift]; chim = [np.round(e[1] + e[8] @ (np.array([1.2, 7.2, -2]) * e[3]), 2).tolist() for e in OUT_ if e[0] == 'hut' and np.hypot(e[1][0] + 250.3, e[1][2] + 1941.7) > 130]
    fires = [np.round(e[1], 2).tolist() for e in OUT_ if e[0] == 'fire']; vents = [np.round([x, pad(x, z) + 17 * k, z, 3.0 * k], 2).tolist() for x, z, k in STACKS]
    json.dump({'iceNames': INAMES, 'ice': icd, 'names': names, 'd': [v for r in D for v in r], 'cable': PY, 'fires': fires, 'vents': vents, 'glow': glow, 'drift': drift, 'chimneys': chim}, open(os.path.join(OUT, 'sites.json'), 'w'), separators=(',', ':')); print('sites.json', os.path.getsize(os.path.join(OUT, 'sites.json')) // 1024, 'KB')
