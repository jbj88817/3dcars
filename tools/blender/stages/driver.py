"""The racing driver and the cup. Sculpted as distance fields, reduced to a game mesh, skinned to 25 bones that the runtime poses.
  .venv/bin/python tools/blender/stages/driver.py [--draft] [--preview out.png]
The driver faces +z, the left side is +x. Attributes in the GLB: _COL = occlusion, crease, part; _MAT = 4 bone indices / 255; _LIT = 4 weights.
Parts: 0 suit, 1 hard yoke, 2 glove, 3 boot, 4 helmet, 5 rubber (soles, neck). Colours and seams are drawn by the runtime from the bind position.
"""
import json, math, os, subprocess, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *  # noqa: F403
from bake import ROOT, TMP, OUT, HERE
from sdf import F, Limb, bump, capsule, decimate, ellipsoid, evaluate, extract, gradient, noise, norm, poly2, rbox as sbox, smax, smin, sstep

DRAFT = '--draft' in sys.argv; K = 1.6 if DRAFT else 1.0
bpy.ops.wm.read_factory_settings(use_empty=True)

# ───────────────────────── skeleton (bind pose: arms out and down, feet apart) ─────────────────────────
A35 = math.radians(33); SH = np.array([.203, 1.500, -.010]); EL = SH + .298 * np.array([math.cos(A35), -math.sin(A35), -.02]); WR = EL + .268 * unit(np.array([math.cos(A35 + .05), -math.sin(A35 + .05), .20]))
HX = unit(WR - EL); HZ = unit(np.array([0, 0, 1.]) - HX * HX[2]); HY = np.cross(HZ, HX)                       # hand frame: x along the fingers, y back of the hand, z towards the thumb
HIP, KNEE, ANK = np.array([.088, .968, .0]), np.array([.112, .535, .020]), np.array([.132, .098, -.022]); TOE = unit(np.array([.20, 0, 1.]))
def hand(x, y, z): return WR + HX * x + HY * y + HZ * z
BONES = [('hips', -1, (0, 1.00, 0)), ('spine', 0, (0, 1.11, -.005)), ('chest', 1, (0, 1.28, -.01)), ('neck', 2, (0, 1.555, -.012)), ('head', 3, (0, 1.65, .0))]
for s_, q in (('L', 1), ('R', -1)):
    b = len(BONES); m = lambda p: tuple(np.asarray(p) * [q, 1, 1])
    BONES += [('clav' + s_, 2, m((.035, 1.503, .0))), ('arm' + s_, b, m(SH)), ('fore' + s_, b + 1, m(EL)), ('hand' + s_, b + 2, m(WR)), ('fingA' + s_, b + 3, m(hand(.086, .002, 0))), ('fingB' + s_, b + 4, m(hand(.128, -.006, 0))), ('thumb' + s_, b + 3, m(hand(.026, -.004, .034)))]
for s_, q in (('L', 1), ('R', -1)):
    b = len(BONES); m = lambda p: tuple(np.asarray(p) * [q, 1, 1]); BONES += [('thigh' + s_, 0, m(HIP)), ('shin' + s_, b, m(KNEE)), ('foot' + s_, b + 1, m(ANK))]
BI = {b[0]: i for i, b in enumerate(BONES)}

# ───────────────────────── suit ─────────────────────────
TORSO = Limb([(0, .888, .0, .118, .118, .088, .100), (0, .945, .0, .150, .150, .098, .124), (0, 1.01, 0, .158, .158, .100, .124), (0, 1.085, .003, .143, .143, .096, .096), (0, 1.155, .004, .134, .134, .098, .086), (0, 1.245, .0, .152, .152, .110, .102), (0, 1.35, -.006, .186, .186, .130, .124), (0, 1.445, -.012, .194, .194, .118, .124), (0, 1.515, -.016, .150, .150, .084, .100), (0, 1.572, -.014, .078, .078, .066, .074), (0, 1.65, -.004, .064, .064, .060, .064)], n=2.5, k=60)
LEG = Limb([(*(HIP + [0, .02, 0]), .086, .074, .098, .108), (.098, .80, .012, .083, .076, .098, .094), (.106, .64, .022, .068, .064, .082, .070), (*KNEE, .060, .057, .072, .060), (.116, .455, .008, .057, .054, .058, .068), (.122, .35, -.008, .055, .051, .052, .072), (.128, .245, -.016, .048, .045, .048, .053), (.132, .12, -.02, .036, .036, .038, .040)], side=(1, 0, 0))
AX = unit(EL - SH); UP = unit(np.array([0, 1., 0]) - AX * AX[1])
def on(a, b, t, o=0, z=0): p = a + (b - a) * t; return tuple(p + UP * o + np.array([0, 0, z]))
ARM = Limb([(*on(SH, EL, -.18, -.006), .068, .082, .080, .082), (*on(SH, EL, .05, .002), .072, .084, .078, .080), (*on(SH, EL, .30, .002), .062, .062, .064, .066), (*on(SH, EL, .62), .050, .052, .053, .052), (*on(SH, EL, .92), .045, .045, .045, .049), (*on(EL, WR, .06), .045, .046, .046, .050), (*on(EL, WR, .28), .051, .049, .050, .050), (*on(EL, WR, .68), .042, .041, .043, .042), (*on(EL, WR, .98), .029, .028, .029, .029)], side=tuple(UP))


def ridges(x, k=.7): return np.abs(np.sin(np.pi * x)) ** k - .64     # round backs, sharp valleys: how thick cloth folds
def patch(p, f, seed): return sstep(-.55, .45, noise(p, f, seed))       # folds come and go, no fold runs all the way round


def arm_folds(t, a, p):
    s = np.sign(p[:, 0]); n = noise(p, 13., 1.) + .4 * s; n2 = noise(p, 7., 4.) - .5 * s; inner = np.clip(.42 + .58 * np.cos(a - np.pi * .72), 0, 1)     # crook of the elbow: below and in front
    e = .0125 * bump(t, .555, .10) * inner * ridges(t * 14 + 1.0 * n + .7 * np.sin(a + 1)) * (.35 + .65 * patch(p, 16., 2.))
    e += .0070 * bump(t, .33, .17) * ridges(t * 6 + a * .42 + 1.5 * n2) * patch(p, 9., 7.) + .0075 * bump(t, .82, .14) * ridges(t * 10 + 1.2 * n + .6 * np.sin(a + s)) * (.3 + .7 * patch(p, 14., 5.))
    return 1.3 * e + .009 * bump(t, .12, .10) * (.5 - .5 * np.cos(a)) * ridges(t * 11 + n) + .003 * bump(t, .84, .12)


def leg_folds(t, a, p):
    s = np.sign(p[:, 0]); n = noise(p, 10., 2.) + .5 * s; n2 = noise(p, 5.5, 6.) - .6 * s; back = .5 - .5 * np.sin(a)
    e = .0125 * bump(t, .515, .075) * (.10 + .90 * back) * ridges(t * 15 + 1.1 * n + .5 * np.sin(a)) * (.35 + .65 * patch(p, 12., 3.)) + .0070 * bump(t, .43, .08) * ridges(t * 13 + a * .8 + 1.2 * n) * (1 - back) * patch(p, 9., 1.)
    e += .0105 * bump(t, .80, .085) * ridges(t * 15 + 1.2 * n + .7 * np.sin(a + 1.5 * s)) * (.35 + .65 * patch(p, 13., 8.)) + .008 * bump(t, .78, .085)                # the leg bunches up above the boot
    return 1.25 * e + .0115 * bump(t, .20, .19) * ridges(t * 5.5 + a * .7 + 1.6 * n2) * patch(p, 6.5, 9.)


def torso_folds(t, a, p):
    y = p[:, 1]; n = noise(p, 9.5, 3.); n2 = noise(p, 5.2, 5.); side = np.abs(np.cos(a))
    e = .0095 * bump(y, 1.140, .040) * ridges(y * 17 + 1.0 * n + .8 * np.cos(2 * a)) * (.3 + .7 * patch(p, 11., 4.)) + .007 * bump(y, 1.150, .045)          # blouses over the belt
    e += .0075 * bump(y, 1.255, .075) * ridges(y * 9 + a * .8 + 1.5 * n2) * (.3 + .7 * side) * patch(p, 8., 2.)
    e += .0085 * bump(y, .955, .06) * ridges((np.abs(p[:, 0]) * 6 + y * 9) + 1.0 * n) * patch(p, 9., 6.)                                     # fan out from the crotch
    return 1.25 * e + .008 * bump(y, 1.02, .07) * ridges(y * 8 - a * .9 + 1.4 * n2) * patch(p, 7., 11.) - .008 * bump(y, 1.070, .016)                                                                              # drawn in under the belt


def mir(p): q = p.copy(); q[:, 0] = np.abs(q[:, 0]); return q


def suit(p):
    q = mir(p); d = TORSO(p, torso_folds); gl = lambda t, a, pp: leg_folds(t, a, p); ga = lambda t, a, pp: arm_folds(t, a, p)
    # chest and shoulder blades
    d = smin(d, ellipsoid(q, (.084, 1.392, .076), (.090, .072, .056)), .05); d = smin(d, ellipsoid(q, (.088, 1.422, -.092), (.088, .098, .045)), .05); d = smin(d, ellipsoid(q, (.070, .965, -.060), (.080, .084, .062)), .05)
    d = smin(d, ARM(q, ga), .045); d = smin(d, LEG(q, gl), .028)
    belt = smax(TORSO(p) - .0085, np.abs(p[:, 1] - 1.070 + .006 * np.cos(p[:, 0] * 9)) - .0215, .004); d = np.minimum(d, belt)
    d = smin(d, sbox(p, (0, 1.066, .110), (.034, .024, .010), .005), .003); return smax(d, p[:, 1] - 1.588, .004)


# ───────────────────────── yoke ─────────────────────────
def yoke(p):
    """Head restraint worn on the shoulders: a rising collar with two lapels in front and a shield on the back."""
    q = mir(p); x, y, z = q.T; t = TORSO(q); t = smin(t, ellipsoid(q, (.080, 1.395, .070), (.100, .085, .064)), .08); t = smin(t, ellipsoid(q, (.080, 1.430, -.080), (.105, .115, .060)), .08); t = smin(t, ellipsoid(q, (.158, 1.488, -.010), (.104, .101, .096)), .07)
    front = poly2(x, y, [(.050, 1.62), (.196, 1.590), (.204, 1.492), (.172, 1.440), (.104, 1.352), (.036, 1.292), (.0125, 1.312), (.034, 1.410), (.066, 1.48)]); back = poly2(x, y, [(-.02, 1.62), (.196, 1.590), (.204, 1.484), (.170, 1.430), (.112, 1.335), (.062, 1.232), (.030, 1.200), (-.02, 1.196)])
    m = sstep(-.03, .03, z + .01); reg = back * (1 - m) + front * m; d = smax(np.abs(t - .010) - .0095, reg, .007)
    # sculpted step along the middle of each plate
    d = d + .0032 * sstep(-.030, -.024, reg) * 1.0 - .0032
    # collar
    r = np.sqrt((x / .108) ** 2 + ((z + .008) / .112) ** 2); top = 1.598 + .032 * sstep(.04, -.10, z); ring = (np.abs(r - 1.0 + (y - 1.575) * 1.1) * .108 - .0105); c = smax(ring, np.maximum(y - top, 1.510 - y), .008)
    return smin(d, c, .018)


# ───────────────────────── gloves ─────────────────────────
FI = [(.030, .088, (.040, .027, .021), .0112), (.0098, .092, (.045, .030, .022), .0115), (-.0106, .089, (.042, .028, .021), .0112), (-.0300, .081, (.033, .022, .019), .0102)]
def tolocal(p): o = p - WR.astype(F); return np.stack([o @ HX, o @ HY, o @ HZ], 1).astype(F)
def finger(z, x0, L, r):
    pts = [np.array([x0 - .012, .002, z])]; a = 0.
    for i, l in enumerate(L): a += (.30, .40, .34)[i]; pts.append(pts[-1] + (l + (.012 if i == 0 else 0)) * np.array([math.cos(a), -math.sin(a), z * .9]))
    return pts, r


def glove(p):
    """Left hand, half closed: opens and closes with two finger bones."""
    h = tolocal(p); d = sbox(h, (.046, .000, -.001), (.050, .0185, .043), .0165); d = smin(d, ellipsoid(h, (.030, -.010, .024), (.032, .017, .020)), .014); d = smin(d, capsule(h, (-.050, 0, 0), (.016, 0, 0), .0475, .0335), .018); f = np.full(len(h), 1e3, F)
    for z, x0, L, r in FI:
        P, r = finger(z, x0, L, r); g = np.full(len(h), 1e3, F)
        for i in range(3): g = smin(g, capsule(h, P[i], P[i + 1], r * (1 - .07 * i), r * (.95 - .08 * i)), .003)
        f = np.minimum(f, g)
    d = smin(d, f, .009); th = [(.020, -.004, .030), (.050, -.012, .062), (.080, -.018, .073), (.104, -.026, .074)]
    for i in range(3): d = smin(d, capsule(h, th[i], th[i + 1], (.0165, .0138, .0122)[i], (.0138, .0122, .0105)[i]), .008 if i == 0 else .003)
    # knuckle guard: a hard plate
    d = smin(d, sbox(h, (.066, .0185, 0), (.020, .0055, .037), .0045), .002)
    # gauntlet
    t = h[:, 0]; r = np.sqrt(h[:, 1] ** 2 * 1.04 + h[:, 2] ** 2); R = .0415 + .016 * sstep(-.02, -.085, t); c = smax(np.abs(r - R + .004) - .0045, np.abs(t + .052) - .038, .004); return smin(d, np.minimum(c, smax(r - R + .006, np.abs(t + .030) - .012, .004)), .004)


# ───────────────────────── boots ─────────────────────────
FX = np.array([TOE[2], 0, -TOE[0]])     # to the outside of the left foot
def boot(p):
    o = p - np.array([ANK[0], 0, ANK[2]], F); x, y, z = o @ FX.astype(F), p[:, 1], o @ TOE.astype(F); h = np.stack([x, y, z], 1).astype(F)
    d = ellipsoid(h, (0, .052, -.020), (.041, .052, .052), 2.3); d = smin(d, ellipsoid(h, (.001, .055, .058), (.040, .050, .078), 2.2), .04); d = smin(d, ellipsoid(h, (.003, .036, .128), (.049, .038, .072), 2.3), .035); d = smin(d, capsule(h, (0, .07, -.006), (-.004, .16, .004), .046, .050), .03)
    sh = Limb([(.132, .10, -.020, .048, .046, .048, .050), (.129, .18, -.018, .054, .052, .054, .061), (.124, .285, -.012, .062, .060, .062, .076)], k=12)(p); d = smin(d, sh, .02); d = smax(d, y - (.262 + .16 * np.maximum(z, 0) + .03 * sstep(-.02, .05, z)), .006)
    # shin plate and ankle strap
    pl = smax(sh - .0085, poly2(x, y, [(-.034, .330), (.034, .330), (.029, .17), (.013, .128), (-.013, .128), (-.029, .17)]), .006); pl = np.maximum(pl, -z - .0); d = smin(d, pl, .003)
    st = smax(d - .0065, np.abs(y - .112 + z * .35) - .0125, .003); d = np.minimum(d, st)
    w = .0445 + .0075 * bump(z, .115, .055) - .004 * bump(z, .03, .04); w = np.where(z > .115, w, w); out = np.maximum(np.abs(x - .002 * (z > .05)) - w, 0); ends = np.where(z > .125, np.sqrt(np.maximum(x / w, -9) ** 2 + ((z - .125) / .083) ** 2) - 1, np.where(z < -.030, np.sqrt((x / w) ** 2 + ((z + .030) / .046) ** 2) - 1, np.abs(x) / w - 1)) * .045
    sole = smax(ends, np.abs(y - .0125 - .010 * sstep(.13, .21, z) - .004 * sstep(-.04, -.08, z)) - .0125, .004); return np.minimum(d, sole)


# ───────────────────────── helmet ─────────────────────────
HC = np.array([0, 1.752, .014]); HS = .955      # centre and size of the helmet
def visor_d(h):
    """Distance to the edge of the eye port, positive inside. The runtime repeats this formula (stages/driver.ts)."""
    h = h / HS; az = np.degrees(np.arctan2(np.abs(h[:, 0]), h[:, 2])); k = az / 98.; lo = -.046 + .046 * k ** 2.2; hi = .050 - .004 * k ** 2; return np.minimum(np.minimum(h[:, 1] - lo, hi - h[:, 1]), (98. - az) * .0024) * HS


def helmet(p):
    h = (p - HC.astype(F)) / F(HS); x, y, z = h.T; ax = .1335 - .020 * sstep(-.02, -.15, y); f = z > 0
    az = np.where(f, .160 + .019 * bump(y, -.078, .040) - .010 * sstep(.05, .13, y), .168 + .016 * bump(y, .035, .07)); ay = np.where(y > 0, .153, .165)
    q = (np.abs(x / ax) ** 2.25 + np.abs(y / ay) ** 2.25 + np.abs(z / az) ** 2.25) ** (1 / 2.25); L = np.linalg.norm(h, axis=1); d = np.where(q > .05, L * (1 - 1 / np.maximum(q, .05)), -.13)
    d = smax(d, -(y + .128 - .10 * z - .018 * sstep(.03, .14, z)), .010)                                  # lower edge: higher at the nape
    v = visor_d(h * F(HS)); d = d + .0045 * bump(v, 0, .0030) + .0012 * sstep(0, .004, v)                              # groove round the visor
    # cheek line: the chin bar stands proud, with a crisp crease running back to the ear
    ch = y + .058 + .16 * np.maximum(-z, -.08) - .02; d = d - .0042 * sstep(.004, -.004, ch) * sstep(-.13, -.06, z) * (1 - sstep(-.002, .003, v))
    # ear dial
    r = np.sqrt((y - .004) ** 2 + (z + .030) ** 2); e = smax(np.maximum(np.abs(x) - .1375, r - .031), -(np.abs(x) - .10), .003); d = smin(d, e, .003); d = smax(d, -smax(r - .022, .1325 - np.abs(x), .002), .002)
    # two slots in the chin and three gills behind the cheek
    d = smax(d, -np.maximum(sbox(np.stack([np.abs(x) - .034, y + .092, z - .165], 1), (0, 0, 0), (.022, .0065, .03), .004), -1), .003)
    for i in range(3): d = smax(d, -sbox(np.stack([np.abs(x) - .118, y + .060 + .013 * i, z + .040 + .012 * i], 1), (0, 0, 0), (.024, .0034, .022), .002), .002)
    # keel along the crown, running out into a ducktail that wraps round the back
    zz = -z; back = sstep(100, 150, np.degrees(np.arctan2(np.abs(x), z))); lipy = .062 - .10 * np.abs(x) ** 1.2; out = .023 * back * np.where(y > lipy, np.clip(1 - (y - lipy) / .075, 0, 1) ** 1.5, sstep(-.024, .002, y - lipy)); d = (d - out) * .72
    top = .0095 * sstep(-.10, .02, zz) * (1 - sstep(.10, .17, zz)); keel = smax(d - top, np.abs(x) - (.0135 - .004 * sstep(-.05, .16, zz)), .004); keel = np.maximum(keel, .04 - y); return smin(d, keel, .004) * F(HS)


# ───────────────────────── neck ─────────────────────────
def neck(p): return smax(capsule(p, (0, 1.51, -.012), (0, 1.71, .0), .064, .062) - .0025 * np.sin(p[:, 1] * 420) * .5, np.maximum(p[:, 1] - 1.705, 1.52 - p[:, 1]), .004)


# ───────────────────────── skinning ─────────────────────────
def seg_d(p, a, b): return capsule(p, np.asarray(a, F), np.asarray(b, F), 0, 0)
def skin(p, part, T):
    n = len(p); W = np.zeros((n, len(BONES))); s = np.where(p[:, 0] >= 0, 1, -1); q = mir(p.astype(F))
    if part in ('helmet',): W[:, BI['head']] = 1; return W
    if part == 'yoke': W[:, BI['chest']] = 1; return W
    if part == 'neck': k = sstep(1.55, 1.65, p[:, 1]); W[:, BI['neck']] = 1 - k; W[:, BI['head']] = k; return W
    if part == 'glove':
        h = tolocal(q); x = h[:, 0]; R = lambda b: BI[b + 'L']; W[:, R('hand')] = 1; th = (h[:, 2] > .036 + .25 * np.maximum(x - .02, 0) * 0) & (x > .02) & (capsule(h, (.020, -.004, .030), (.050, -.012, .062), 0, 0) < .034) | (capsule(h, (.050, -.012, .062), (.104, -.026, .074), 0, 0) < .018)
        k = sstep(.020, .052, h[:, 2] - .010) * th; W[:, R('thumb')] = k; W[:, R('hand')] = 1 - k; a = sstep(.076, .098, x) * (1 - th); b = sstep(.120, .137, x) * (1 - th); W[:, R('hand')] *= 1 - a; W[:, R('fingA')] = a * (1 - b); W[:, R('fingB')] = a * b
        c = sstep(-.004, -.034, x); W *= (1 - c)[:, None]; W[:, R('fore')] += c; return W
    if part == 'boot': k = sstep(.085, .155, q[:, 1]); W[:, BI['footL']] = 1 - k; W[:, BI['shinL']] = k; return W
    L = [('hips', (-.05, 1.0, 0), (.05, 1.0, 0), .15), ('spine', (-.03, 1.12, 0), (.03, 1.21, 0), .145), ('chest', (.05, 1.30, 0), (.080, 1.46, 0), .15), ('clav', (.05, 1.515, 0), (.165, 1.508, 0), .085), ('arm', SH + (EL - SH) * .10, EL, .062), ('fore', EL, WR, .052), ('thigh', HIP + (KNEE - HIP) * .10, KNEE, .092), ('shin', KNEE, ANK, .068)]
    for b, a, c, r in L:
        w = np.exp(-3.2 * (seg_d(q, a, c) / r) ** 2)
        if b in ('hips', 'spine', 'chest'): W[:, BI[b]] = w
        else: W[s > 0, BI[b + 'L']] = w[s > 0]; W[s < 0, BI[b + 'R']] = w[s < 0]
    W /= np.maximum(W.sum(1), 1e-12)[:, None]; E = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); E = np.concatenate([E, E[:, ::-1]])
    for _ in range(6): S = np.zeros_like(W); np.add.at(S, E[:, 0], W[E[:, 1]]); c = np.zeros(n); np.add.at(c, E[:, 0], 1); W = W * .4 + S / np.maximum(c, 1)[:, None] * .6
    return W


def main():
    t0 = time.time(); P = {}
    body = lambda p: np.minimum.reduce([suit(p), yoke(p), helmet(p), glove(mir(p)), boot(mir(p)), neck(p)])
    plan = [('suit', suit, (-.86, .10, -.20), (.86, 1.60, .22), .0048, 17000, 0, False), ('yoke', yoke, (-.24, 1.17, -.18), (.24, 1.66, .18), .0040, 5200, 1, False), ('glove', glove, WR - [.13, .20, .11], WR + [.23, .10, .14], .0026, 3600, 2, True), ('boot', boot, (.04, -.01, -.13), (.24, .36, .24), .0034, 3000, 3, True), ('helmet', helmet, HC - [.15, .17, .22], HC + [.15, .19, .20], .0026, 9000, 4, False), ('neck', neck, (-.08, 1.50, -.10), (.08, 1.73, .08), .006, 500, 5, False)]
    for name, f, lo, hi, h, tris, part, twin in plan:
        V, T = extract(f, lo, hi, h * K); n0 = len(T); V, T = decimate(V, T, tris)
        for _ in range(2): V = V - gradient(f, V.astype(F), .001) * evaluate(f, V)[:, None]
        N = gradient(f, V.astype(F), .0022 if name in ('suit', 'neck') else .0014); fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); bad = np.einsum('ij,ij->i', fn, N[T].sum(1)) < 0; print(f'  {name}: {n0} -> {len(T)} tris, {bad.sum()} flipped, {time.time() - t0:.0f}s', flush=True)
        W = skin(V, name, T); ao = np.zeros(len(V))
        for r, w in ((.008, .14), (.02, .22), (.045, .26), (.09, .22), (.16, .16)): ao += w * np.clip(evaluate(body, V + N * (r + .002)) / r, 0, 1)
        e = .007 if name == 'suit' else .004; cr = np.clip(.5 + (evaluate(f, V + N * e) + evaluate(f, V - N * e)) / e * .9, 0, 1)      # > .5 on ridges, < .5 in valleys
        pt = np.full(len(V), part); 
        for q in ((1, -1) if twin else (1,)):
            v, n, t, w = V * [q, 1, 1], N * [q, 1, 1], T if q > 0 else T[:, ::-1], W.copy()
            if q < 0:
                for b in ('fore', 'hand', 'fingA', 'fingB', 'thumb', 'shin', 'foot'): w[:, [BI[b + 'L'], BI[b + 'R']]] = w[:, [BI[b + 'R'], BI[b + 'L']]]
            P.setdefault('driver', []).append((v, n, t, w, ao, cr, pt))
    from cup import cup_mesh
    blob = bytearray(); man = dict(parts=[], meta=dict(bones=[[b[0], b[1], [round(float(x), 5) for x in b[2]]] for b in BONES], hand=[[float(x) for x in v] for v in (HX, HY, HZ)], head=HC.tolist(), headSize=HS))
    def put(name, v, n, t, uv, col, mat, lit):
        e = dict(name=name, ni=t.size, nv=len(v))
        for k, a in dict(idx=t.ravel().astype(np.uint32), pos=v.astype(np.float32), nor=n.astype(np.float32), uv=uv.astype(np.float32), col=np.round(np.clip(col, 0, 1) * 255).astype(np.uint8), mat=mat.astype(np.uint8), lit=lit).items(): e[k] = len(blob); blob.extend(a.tobytes()); blob.extend(b'\0' * (-len(blob) % 4))
        man['parts'].append(e); print(f'  {name}: {t.size // 3} tris {len(v)} verts', flush=True)
    o = 0; A = []
    for v, n, t, w, ao, cr, pt in P['driver']: A.append((v, n, t + o, w, ao, cr, pt)); o += len(v)
    v, n, t, w, ao, cr, pt = (np.concatenate([a[i] for a in A]) for i in range(7)); j = np.argsort(-w, 1)[:, :4]; ww = np.take_along_axis(w, j, 1); ww[ww < .02] = 0; ww /= ww.sum(1)[:, None]; j[ww == 0] = 0
    put('driver', v, n, t, np.zeros((len(v), 2)), np.column_stack([ao, cr, pt / 255, 0 * ao]), j, (np.round(ww * 1023).astype(np.uint16) << 6))
    c = cup_mesh(); from bake import build_verts; b = build_verts(c); m = b['mat']; put('cup', b['p'], b['n'], b['tri'], b['uv'], np.column_stack([np.ones(len(m)), m * 0, m / 255, m * 0]), np.zeros((len(m), 4)), np.zeros((len(m), 4), np.uint16))
    os.makedirs(TMP, exist_ok=True); open(f'{TMP}/driver.bin', 'wb').write(blob); json.dump(man, open(f'{TMP}/driver.json', 'w')); subprocess.check_call(['node', os.path.join(HERE, 'pack.mjs'), f'{TMP}/driver', f'{OUT}/driver.glb'], cwd=ROOT); print(f'driver: {time.time() - t0:.0f}s')
    if '--preview' in sys.argv: from clay import preview; preview(sys.argv[sys.argv.index('--preview') + 1], v, n, t, pt, ao, cr, b)


main()
