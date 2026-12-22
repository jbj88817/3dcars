"""Workshop pieces shared by the sets."""
import numpy as np, math
from kit import *


class Rig:
    """Tiny transform chain for arms."""
    def __init__(s, o=(0, 0, 0)): s.M = np.eye(4); s.M[:3, 3] = o
    def t(s, x=0, y=0, z=0): m = np.eye(4); m[:3, 3] = (x, y, z); s.M = s.M @ m; return s
    def r(s, axis, deg):
        q = Mesh(np.eye(3), [[0, 1, 2]]).rot(axis, deg).v.T; m = np.eye(4); m[:3, :3] = q; s.M = s.M @ m; return s
    def put(s, m): m = m.copy(); m.v = m.v @ s.M[:3, :3].T + s.M[:3, 3]; return m


def sec(w, h, n=20, p=3.2):
    """Superellipse section."""
    a = np.linspace(0, 2 * PI, n, endpoint=False); c, s = np.cos(a), np.sin(a)
    return np.stack([np.sign(c) * np.abs(c) ** (2 / p) * w / 2, np.sign(s) * np.abs(s) ** (2 / p) * h / 2], 1)


def limb(L, a, b, M, waist=.82, n=20):
    """Arm link along +y, from section a=(w, d) to b."""
    S = []
    for t in np.linspace(0, 1, 11):
        k = 1 - (1 - waist) * math.sin(PI * t) ** 1.5; q = sec(lerp(a[0], b[0], t) * k, lerp(a[1], b[1], t) * k, n)
        S.append(np.c_[q[:, 0], np.full(n, t * L), q[:, 1]])
    return loft(S, M['shell'], 45)


def joint(r, w, M, accent=True):
    """Barrel joint with its axis along x."""
    o = [lathe([(0, -w / 2), (r * .62, -w / 2), (r * .7, -w / 2 + .012), (r * .94, -w / 2 + .012), (r, -w / 2 + .03), (r, w / 2 - .03), (r * .94, w / 2 - .012), (r * .7, w / 2 - .012), (r * .62, w / 2), (0, w / 2)], 28, M['graph'], 40, 'x')]
    if accent: o.append(lathe([(r * 1.012, -w * .18), (r * 1.012, w * .18)], 28, M['accent'], 40, 'x')); 
    return join(o)


def robot(M, base=(0, 0, 0), yaw=0, a1=-32, a2=118, a3=-58, tool='grip'):
    g = Rig(base); g.r('y', yaw); o = []
    o.append(g.put(lathe([(0, 0), (.40, 0), (.40, .05), (.37, .075), (.27, .085), (.27, .20), (.25, .23), (0, .23)], 36, M['graph'])))
    for k in range(8): q = Rig(base); q.r('y', yaw + k * 45); q.t(.335, .085, 0); o.append(q.put(lathe([(0, 0), (.018, 0), (.018, .02), (0, .02)], 8, M['steel'])))
    o.append(g.put(lathe([(.274, .125), (.276, .13), (.276, .15), (.274, .155)], 36, M['status'])))
    g.t(0, .23, 0)
    S = [];
    for t in np.linspace(0, 1, 8): q = sec(lerp(.46, .30, t ** .8), lerp(.46, .34, t), 24, 2.6 + t); S.append(np.c_[q[:, 0], np.full(24, t * .42), q[:, 1] + .06 * t])
    o.append(g.put(loft(S, M['shell'], 50)))
    g.t(0, .40, .06); o.append(g.put(joint(.19, .46, M)))
    g.r('x', a1); o.append(g.put(limb(1.02, (.24, .30), (.19, .22), M)))
    # hose along the back of the lower arm
    o.append(g.put(tube(curve([(.05, .05, -.17), (.07, .35, -.21), (.05, .7, -.19), (.04, 1.0, -.14)], 14), .018, 8, M['rubber'])))
    g.t(0, 1.02, 0); o.append(g.put(joint(.155, .38, M)))
    g.r('x', a2); g.t(0, 0, .02); o.append(g.put(limb(.34, (.24, .26), (.21, .22), M, .95))); g.t(0, .34, 0)
    o.append(g.put(lathe([(.112, 0), (.118, .012), (.118, .03), (.105, .04), (.105, .06)], 24, M['graph'])))
    g.t(0, .05, 0); o.append(g.put(limb(.62, (.19, .19), (.12, .13), M, .9))); g.t(0, .62, 0); o.append(g.put(joint(.085, .17, M, False)))
    g.r('x', a3); o.append(g.put(lathe([(0, 0), (.055, 0), (.06, .10), (.075, .115), (.075, .15), (.05, .16), (0, .16)], 20, M['graph']))); g.t(0, .16, 0)
    o.append(g.put(lathe([(.0765, -.03), (.0765, -.018)], 20, M['status'])))
    if tool == 'grip':
        for sgn in (-1, 1): q = prism([(0, 0), (.05 * sgn, .02), (.055 * sgn, .12), (.02 * sgn, .20), (.008 * sgn, .20), (.022 * sgn, .11), (0, .05)], .04, .005, M['steel']); o.append(g.put(q))
    else:
        o.append(g.put(lathe([(0, 0), (.035, 0), (.035, .10), (.06, .13), (.06, .22), (.03, .25), (0, .25)], 18, M['steel'])))
    return join(o)


def wheel(M, r=.36, w=.32, band='bandW', n=44):
    """Slick on a bladed rim, axis along z, front towards +z."""
    h = w / 2; R = r
    tyre = lathe([(R * .66, h * .80), (R * .70, h * .96), (R * .80, h * 1.0), (R * .91, h * .95), (R * .975, h * .80), (R, h * .60), (R, -h * .60), (R * .975, -h * .8), (R * .9, -h * .95), (R * .7, -h * .9)], n, M['rubber'], 50, 'z')
    b = lathe([(R * .795, h * 1.004), (R * .845, h * .996)], n, M[band], 50, 'z')
    rim = lathe([(R * .66, h * .80), (R * .645, h * .86), (R * .615, h * .84), (R * .60, h * .55), (R * .58, h * .1), (0, h * .02)], n, M['graph'], 40, 'z')
    o = [tyre, b, rim]
    for k in range(9):
        q = prism([(.045, -.014), (R * .60, -.034), (R * .60, .006), (.045, .016)], .05, .008, M['steel']).rot('y', 0).move(0, 0, h * .60); q.rot('z', k * 40); o.append(q)
    o.append(lathe([(0, h * .82), (.035, h * .82), (.052, h * .72), (.056, h * .5)], 18, M['accent'], 40, 'z'))
    return join(o)


def helmet(M, mat='shell'):
    a = np.linspace(0, 2 * PI, 28, endpoint=False); P = []
    for t in np.linspace(.02, .86, 14):
        ph = t * PI; r = math.sin(ph); y = math.cos(ph); P.append(np.stack([np.cos(a) * r * .125, np.full(28, y * .14 + .14), np.sin(a) * r * .155 + .01 * (1 - y)], 1))
    m = grid(np.array(P), M[mat], ang=60); P2 = np.concatenate([np.array(P), np.array(P)[:, :1]], 1); m = orient(grid(P2, M[mat], ang=60).weld(1e-6))
    c = m.v[m.t].mean(1); m.mat[(c[:, 2] > .055) & (c[:, 1] > .115) & (c[:, 1] < .20)] = M['glassy']
    return m


def wrench(M, L=.3):
    p = [(-.018, 0), (.018, 0), (.014, L * .7), (.034, L * .8), (.036, L * .93), (.016, L), (.013, L * .9), (-.013, L * .9), (-.016, L), (-.036, L * .93), (-.034, L * .8), (-.014, L * .7)]
    return prism(p, .012, .003, M['steel'])


def case(M, w, h, d, mat='graph'):
    o = [rbox(w, h, d, .02, M[mat])]; o.append(rbox(w * 1.004, .012, d * 1.004, .003, M['black']).move(0, h * .18, 0))
    for s in (-1, 1): o.append(rbox(.045, .06, .02, .005, M['steel']).move(s * w * .28, h * .18, d / 2))
    o.append(rbox(w * .3, .018, .03, .006, M['black']).move(0, 0, d / 2 + .012))
    return join(o)


def cart(M, w=.9, d=.5, h=.86):
    """Rolling tool chest."""
    o = [rbox(w, h - .16, d, .025, M['graph']).move(0, .12 + (h - .16) / 2, 0), rbox(w + .03, .035, d + .03, .012, M['steel']).move(0, h - .02, 0)]
    y = .15
    for k, f in enumerate((.20, .15, .12, .09, .07)):
        o += [rbox(w - .05, f - .012, .02, .006, M['shell' if k == 4 else 'graph2']).move(0, y + f / 2, d / 2 + .004), rbox(w - .16, .012, .022, .004, M['steel']).move(0, y + f - .022, d / 2 + .012)]; y += f
    for sx in (-1, 1):
        for sz in (-1, 1): o.append(lathe([(0, -.02), (.045, -.02), (.05, -.012), (.05, .012), (.045, .02), (0, .02)], 16, M['rubber'], 40, 'x').move(sx * (w / 2 - .09), .055, sz * (d / 2 - .08)))
    o.append(tube(curve([(w / 2 + .01, h - .06, -d * .35), (w / 2 + .06, h - .05, -d * .3), (w / 2 + .06, h - .05, d * .3), (w / 2 + .01, h - .06, d * .35)], 12), .012, 8, M['steel']))
    return join(o)


def console(M, w=1.15):
    """Engineer's standing desk with two thin displays, facing +z."""
    o = [rbox(w, .035, .5, .012, M['graph']).move(0, 1.02, 0), rbox(.10, 1.0, .16, .03, M['shell']).move(0, .5, -.05), lathe([(0, 0), (.30, 0), (.30, .015), (.26, .03), (0, .03)], 32, M['graph'])]
    for s in (-1, 1):
        q = [rbox(.56, .33, .016, .006, M['black']), Mesh([[-.27, -.155, .0095], [.27, -.155, .0095], [.27, .155, .0095], [-.27, .155, .0095]], [[0, 1, 2], [0, 2, 3]], M['screen' if s < 0 else 'screen2'], [[[0, 0], [1, 0], [1, 1]], [[0, 0], [1, 1], [0, 1]]])]
        o.append(join(q).rot('y', -s * 14).move(s * .29, 1.33, -.06))
    o.append(rbox(.03, .28, .03, .008, M['graph']).move(0, 1.16, -.12)); o.append(rbox(.44, .012, .15, .004, M['graph2']).move(-.12, 1.045, .1))
    return join(o)
