"""The atelier: a ribbed shell of light over the turntable, two workshop bays, and a long window onto the night city.
  .venv/bin/python tools/blender/stages/garage.py [--spp 256]
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
from props import *
from bake import Table, export

SPP = int(sys.argv[sys.argv.index('--spp') + 1]) if '--spp' in sys.argv else 256
M = Table(); A = M.add
A('cush', (.70, .685, .66), .66); A('slot', .75, .5); A('soffit', .055, .55, .2, pat=1); A('fin', .10, .5, .3)
A('shell', (.70, .69, .66), .30); A('graph', .040, .42, .5); A('graph2', .085, .4, .5); A('black', .010, .35); A('steel', .52, .28, .9); A('rubber', .014, .75)
A('walnut', (.23, .115, .055), .42, pat=2); A('bronze', (.42, .25, .13), .34, .85); A('accent', (.86, .22, .03), .35); A('glassy', .01, .06)
A('panel', .075, .38, .35, pat=3); A('pale', (.46, .45, .43), .36, .15); A('perf', .06, .45, .6, pat=4)
A('bandW', .75, .6); A('bandA', (.85, .42, .02), .6); A('bandR', (.72, .035, .02), .6); A('red', (.55, .03, .02), .3)
A('blade1', emi=1, group=0, power=11); A('blade2', emi=2, group=0, power=11); A('blade3', emi=3, group=0, power=11)
A('led', emi=4, group=1, power=14); A('screen', emi=5, group=2, power=1.2); A('screen2', emi=6, group=2, power=1.2); A('status', .02, .3, emi=7); A('line', emi=8, group=1, power=5)
A('cool', emi=9, group=2, power=5)
A('floor', .028, .2)
A('x_window', group=2, power=1.0, export=False); A('x_ring', group=3, power=8, export=False); A('x_front', group=0, power=.35, export=False)

ZB, ZF, Z0, X1, X2, YS = -16.0, 12.0, .4, 6.1, 11.6, 3.22
H = lambda z: lerp(3.42, 4.45, smooth01((np.asarray(z, float) + 16) / 18))
D = (1.15, 2.95, 4.85); SW = .10


def upath(d, v):
    """Keyhole line at distance d from the spine; v 0..1 runs from the window on the right, round the car, back on the left."""
    straight = Z0 - ZB; arc = PI * max(d, .9); L = 2 * straight + arc; s = np.asarray(v) * L; x = np.zeros_like(s); z = np.zeros_like(s)
    k = s < straight; x[k] = d; z[k] = ZB + s[k]
    k = (s >= straight) & (s <= straight + arc); a = (s[k] - straight) / arc * PI; x[k] = np.cos(a) * d; z[k] = Z0 + np.sin(a) * d
    k = s > straight + arc; x[k] = -d; z[k] = Z0 - (s[k] - straight - arc)
    return x, z


def vsteps(n1=34, n2=30):
    """Same parameter for every d: straight, arc, straight."""
    return n1, n2


def shell_strip(ds, ys, mat, ang=50):
    """Surface following the keyhole: ds distances, ys heights above H(z)."""
    P = []
    for d, y in zip(ds, ys):
        zs = np.linspace(ZB, Z0, 36); a = np.linspace(0, PI, 31)[1:-1]
        x = np.r_[np.full(36, d), np.cos(a) * d, np.full(36, -d)]; z = np.r_[zs, Z0 + np.sin(a) * d, zs[::-1]]
        P.append(np.stack([x, H(z) + y, z], 1))
    m = grid(np.array(P), mat, ang=ang).weld(1e-6); p = m.v[m.t]
    if np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])[:, 1].sum() > 0: m.flip()
    return m


def shell():
    o = []; cuts = [0] + [x for d in D for x in (d - SW, d + SW)] + [X1 - .02]
    def cushion(a, b, first=False, last=False):
        t = np.linspace(0 if first else -1, 1, 7 if first else 13); w = b - a; ds = a + (b - a) * (t if first else (t + 1) / 2)
        sag = -.25 * (1 - np.abs(t) ** 2.0)
        ds, ys = list(ds), list(sag)
        if not first: ds = [a - .004, a] + ds[1:]; ys = [.10, .0] + ys[1:]
        if not last: ds = ds[:-1] + [b, b + .004]; ys = ys[:-1] + [.0, .10]
        o.append(shell_strip(ds, ys, M['cush']))
    cushion(cuts[0], cuts[1], first=True); cushion(cuts[2], cuts[3]); cushion(cuts[4], cuts[5]); cushion(cuts[6], cuts[7], last=True)
    for i, d in enumerate(D):
        o.append(shell_strip([d - SW, d + SW], [.10, .10], M['slot'])); a = np.linspace(0, PI, 9); o.append(shell_strip(d - np.cos(a) * SW * .74, .05 - np.sin(a) * .075, M[f'blade{i + 1}'], 80))
    # the rim: a rolled fascia that drops to the soffit of the bays
    t = np.linspace(0, 1, 9); P = []
    for k in t:
        d = X1 - .02 + .22 * math.sin(k * PI / 2); zs = np.linspace(ZB, Z0, 36); a = np.linspace(0, PI, 31)[1:-1]
        x = np.r_[np.full(36, d), np.cos(a) * d, np.full(36, -d)]; z = np.r_[zs, Z0 + np.sin(a) * d, zs[::-1]]
        y = lerp(H(z), np.minimum(H(z) - .1, YS - .06), smooth01(k)); P.append(np.stack([x, y, z], 1))
    m = grid(np.array(P), M['cush'], ang=60).weld(1e-6); c = m.v[m.t].mean(1); p = m.v[m.t]; n = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
    if (n[:, 0] * -np.sign(c[:, 0])).sum() < 0: m.flip()
    back = m.copy().flip().move(0, .0, 0); back.v[:, 0] *= 1.012; back.v[:, 2] = np.where(back.v[:, 2] > Z0, Z0 + (back.v[:, 2] - Z0) * 1.012, back.v[:, 2]); back.mat[:] = M['soffit']
    o += [m, back]
    return join(o)


def soffits():
    o = []
    for s in (-1, 1):
        a, b = X1 + .16, X2
        o.append(rbox(b - a, .06, ZF - ZB, .005, M['soffit']).move(s * (a + b) / 2, YS + .03, (ZF + ZB) / 2))
        for z in np.arange(-10.6, 5, .52): o.append(rbox(b - a - .1, .20, .07, .012, M['fin']).move(s * (a + b) / 2, YS - .10, z))
        # a warm line in the soffit washes the back wall
        o.append(rbox(b - a - .6, .02, .05, .004, M['led']).move(s * (a + b) / 2, YS - .215, -10.42)); o.append(rbox(b - a - .5, .05, .12, .01, M['graph']).move(s * (a + b) / 2, YS - .18, -10.42))
    o.append(rbox(2 * X2, .06, ZF - Z0 - X1, .005, M['soffit']).move(0, YS + .2, (ZF + Z0 + X1) / 2 + .1))
    return join(o)


def pylon(s, z0):
    S = []; n = 32
    for t in np.linspace(0, 1, 26):
        w = .30 + 1.9 * t ** 4.2 + .42 * (1 - t) ** 3; d = .20 + .22 * t ** 5 + .16 * (1 - t) ** 3; x = X1 + .10 + .30 * math.sin(PI * min(1, t * .95)) * (1 - t * .55)
        q = sec(d, w, n, 2.7); S.append(np.c_[q[:, 0] + x, np.full(n, t * (YS + .05)), q[:, 1] + z0 - .35 * math.sin(PI * t)])
    m = loft(S, M['pale'], 60)
    # a hairline of light on the inner edge
    L = []
    for t in np.linspace(.05, .80, 30):
        d = .20 + .22 * t ** 5 + .16 * (1 - t) ** 3; x = X1 + .10 + .30 * math.sin(PI * min(1, t * .95)) * (1 - t * .55) - d / 2 - .001; L.append((x, t * (YS + .05), z0 - .35 * math.sin(PI * t)))
    L = np.array(L); o = [m, sweep(rrect(.012, .012, .004, 1), L, (0, 0, 1), M['cool'])]
    m = join(o)
    return m if s > 0 else m.mirror_x()


def rear():
    o = []; cy, W, Hh = 1.76, 11.3, 2.72
    inner = rrect(W, Hh, .62, 10); n = len(inner); outer = inner.copy(); outer[:, 0] = np.sign(inner[:, 0]) * np.where(np.abs(inner[:, 0]) > W / 2 - .7, 6.4, np.abs(inner[:, 0])); outer[:, 1] = np.where(inner[:, 1] > Hh / 2 - .63, 2.0, np.where(inner[:, 1] < -Hh / 2 + .63, -cy, inner[:, 1]))
    def ring(p, z): return np.c_[p[:, 0], p[:, 1] + cy, np.full(n, z)]
    e = lambda k: inner * np.array([(W + 2 * k) / W, (Hh + 2 * k) / Hh])
    P = np.stack([ring(outer, ZB + .10), ring(e(.10), ZB + .10), ring(e(.05), ZB + .085), ring(inner, ZB + .03), ring(inner, ZB - .55)], 0)
    m = grid(np.concatenate([P, P[:, :1]], 1), M['graph2'], ang=45).weld(1e-6); q = m.v[m.t]; nz = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0])[:, 2]
    if nz.sum() < 0: m.flip()
    o.append(m)
    li = np.concatenate([e(.16), e(.16)[:1]]); o.append(sweep(rrect(.014, .02, .004, 1), np.c_[li[:, 0], li[:, 1] + cy, np.full(n + 1, ZB + .108)], (0, 0, 1), M['cool']))
    for x in (-3.75, -1.25, 1.25, 3.75): o.append(rbox(.055, Hh + .05, .34, .02, M['graph']).move(x, cy, ZB - .25))
    o.append(rbox(W, .05, .5, .015, M['graph']).move(0, cy - Hh / 2 + .02, ZB - .25))
    # handrail outside
    o.append(tube([(-6, .98, ZB - 1.3), (0, .98, ZB - 1.3), (6, .98, ZB - 1.3)], .022, 8, M['steel'])); o.append(rbox(12, .02, .02, .004, M['line']).move(0, .60, ZB - 1.36))
    for x in np.arange(-5.6, 5.7, 1.4): o.append(rbox(.03, .98, .03, .006, M['graph']).move(x, .49, ZB - 1.3))
    # nave walls between the bays and the window
    for s in (-1, 1):
        for z in np.arange(-15.7, -11.2, .30): o.append(rbox(.05, YS - .02, .16, .014, M['bronze']).move(s * (X1 + .30), YS / 2, z))
        o.append(rbox(.06, YS, 5.0, .005, M['black']).move(s * (X1 + .42), YS / 2, -13.6))
    return join(o)


def tool_wall():
    """Left bay, facing +z at z = -11."""
    o = []; a, b = X1 + .25, X2; W = b - a; cx = (a + b) / 2; z = -11.0
    o.append(rbox(W, YS, .1, .01, M['black']).move(cx, YS / 2, z - .1))
    for x in np.arange(a + .06, b, .115): o.append(rbox(.082, YS - 1.06, .05, .012, M['walnut']).move(x, .98 + (YS - 1.06) / 2, z))
    # bench and drawers
    o.append(rbox(W - .1, .05, .72, .015, M['steel']).move(cx, .93, z + .34)); o.append(rbox(W - .2, .84, .60, .012, M['black']).move(cx, .46, z + .30))
    cols = 6; cw = (W - .2) / cols
    for i in range(cols):
        y = .10; hs = (.36, .22, .18) if i % 3 else (.18, .18, .20, .18)
        for h in hs: o += [rbox(cw - .016, h - .014, .03, .008, M['graph2']).move(a + .1 + cw * (i + .5), y + h / 2, z + .61), rbox(cw * .5, .012, .02, .004, M['bronze']).move(a + .1 + cw * (i + .5), y + h - .03, z + .632)]; y += h
    o.append(rbox(W - .3, .012, .03, .004, M['led']).move(cx, .895, z + .655))
    # shelves with light under their front edge
    for y in (1.62, 2.12, 2.62):
        o += [rbox(W - .4, .032, .34, .01, M['graph']).move(cx, y, z + .19), rbox(W - .5, .010, .022, .003, M['led']).move(cx, y - .021, z + .33)]
        for x in np.linspace(a + .5, b - .5, 5): o.append(rbox(.018, .10, .28, .005, M['bronze']).move(x, y - .06, z + .16))
    rng = np.random.default_rng(4); x = a + .42
    row = [('h', 'shell'), ('c', .52, .20), ('h', 'red'), ('c', .40, .26), ('b', 4), ('h', 'shell'), ('c', .62, .16), ('b', 3)]
    for y in (1.636, 2.136, 2.636):
        x = a + .38 + rng.random() * .2
        for it in (row if y != 2.136 else row[::-1]):
            if it[0] == 'h': o.append(helmet(M, it[1]).rot('y', float(rng.uniform(-35, 35))).move(x + .14, y, z + .18)); x += .40
            elif it[0] == 'c':
                if y > 2.5 and it[2] > .22: continue
                o.append(case(M, it[1], it[2], .24, 'graph2' if rng.random() < .6 else 'accent').move(x + it[1] / 2, y + it[2] / 2, z + .17)); x += it[1] + .12
            else:
                for k in range(it[1]): o.append(lathe([(0, 0), (.036, 0), (.036, .15), (.014, .18), (.014, .21), (0, .21)], 14, M['steel' if k % 2 else 'shell']).move(x + .04, y, z + .18)); x += .10
                x += .06
            if x > b - .6: break
    # tools on the back panel, in order of size
    for k in range(15): L = .16 + .013 * k; o.append(wrench(M, L).move(a + .5 + k * .115, 1.04, z + .04))
    for k in range(5): o.append(join([rbox(.17, .07, .06, .02, M['graph']).move(0, .13, 0), rbox(.05, .15, .05, .016, M['accent']).rot('z', 12).move(-.04, .05, 0), lathe([(0, 0), (.022, 0), (.014, .07), (0, .07)], 12, M['steel']).rot('z', -90).move(.085, .13, 0)]).move(a + 2.6 + k * .38, 1.10, z + .16))
    o.append(rbox(.5, .30, .30, .02, M['graph2']).move(b - .75, 1.11, z + .3)); o.append(lathe([(0, 0), (.09, 0), (.09, .012), (.012, .02), (.012, .34)], 20, M['graph']).move(b - 1.4, .955, z + .42))
    m = join(o); return m.scale(-1, 1, 1)


def tyre_wall():
    """Right bay: three rows of slicks under light."""
    o = []; a, b = X1 + .25, X2; W = b - a; cx = (a + b) / 2; z = -11.0
    o.append(rbox(W, YS, .1, .01, M['perf']).move(cx, YS / 2, z - .1))
    for r, (y, band) in enumerate(((.52, 'bandW'), (1.40, 'bandA'), (2.28, 'bandR'))):
        n = 6; xs = a + .48 + np.arange(n) * .825
        for i, x in enumerate(xs):
            if (r, i) in ((2, 4), (0, 1)): continue
            o.append(wheel(M, .365, .31, band).rot('z', i * 17 + r * 31).move(x, y, z + .22))
        for dz in (.10, .36): o.append(tube([(a + .06, y - .385, z + dz), (cx, y - .385, z + dz), (b - .06, y - .385, z + dz)], .020, 8, M['steel']))
        o += [rbox(W - .2, .05, .16, .012, M['graph']).move(cx, y + .455, z + .42), rbox(W - .3, .012, .05, .004, M['led']).move(cx, y + .425, z + .42)]
    for x in np.linspace(a + .05, b - .05, 4): o.append(rbox(.06, YS - .1, .42, .014, M['graph']).move(x, YS / 2, z + .2) if x in (a + .05, b - .05) else rbox(.04, YS - .1, .05, .01, M['graph']).move(x, YS / 2, z + .01))
    return join(o)


def props():
    o = [robot(M, (-5.0, 0, -5.9), 58, -38, 128, -62), robot(M, (5.0, 0, -6.1), -62, -30, 122, -70, 'gun')]
    o.append(robot(M, (-5.05, 0, -9.7), 70, -46, 136, -60)); o.append(robot(M, (5.05, 0, -9.7), -70, -46, 136, -60))
    o.append(cart(M).rot('y', 28).move(-6.95, 0, -9.2)); o.append(cart(M, .8, .46, .98).rot('y', -24).move(10.6, 0, -8.7))
    o.append(console(M).rot('y', -58).move(6.7, 0, -9.4))
    for k in range(3): o.append(wheel(M, .365, .31, 'bandA').rot('x', -90).rot('y', k * 40).move(-10.6, .17 + k * .33, -8.9))
    for k in range(2): o.append(wheel(M, .365, .31, 'bandR').rot('x', -90).rot('y', k * 40).move(10.7, .17 + k * .33, -4.6))
    # air lines drop from the soffit
    for s in (-1, 1): o.append(tube(curve([(s * 7.0, YS - .2, -5.0), (s * 7.02, 2.6, -5.02), (s * 6.9, 2.1, -5.1), (s * 7.05, 1.85, -5.0), (s * 7.0, 1.7, -4.95)], 22), .014, 8, M['rubber'])); 
    for s in (-1, 1): o.append(lathe([(0, 0), (.02, 0), (.025, .09), (.014, .14), (0, .14)], 12, M['accent']).move(s * 7.0, 1.57, -4.95))
    return join(o)


def walls():
    o = []
    for s in (-1, 1):
        for z in np.arange(-10.2, 12, 1.62): o.append(rbox(.08, YS, 1.60, .02, M['panel']).move(s * (X2 + .04), YS / 2, z))
    for x in np.arange(-X2 + 1, X2, 2.0): o.append(rbox(1.98, YS + .3, .08, .02, M['panel']).move(x, YS / 2 + .1, ZF + .04))
    return join(o)


def main():
    fl = grid(np.stack(np.meshgrid(np.linspace(-X2, X2, 60), [0.], np.linspace(ZB - 1.4, ZF, 76), indexing='ij'), -1)[:, 0], M['floor']); p = fl.v[fl.t]
    if np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])[:, 1].sum() < 0: fl.flip()
    room = join([shell(), soffits().tess(.8), rear().tess(.7), walls().tess(.9)]); L = lambda c: np.full(len(c), .6)
    parts = dict(room=room, pylons=join([pylon(s, z) for s in (-1, 1) for z in (-3.0, 3.9)] + [pylon(s, -11.1) for s in (-1, 1)]),
                 bays=join([tool_wall(), tyre_wall()]).tess(.7), props=props(), floor=fl)
    win = Mesh([[-5.6, .42, ZB - .6], [5.6, .42, ZB - .6], [5.6, 3.1, ZB - .6], [-5.6, 3.1, ZB - .6]], [[0, 1, 2], [0, 2, 3]], M['x_window'])
    ring = sweep(rrect(.05, .01, .002, 1), [(math.cos(a) * 3.35, .012, math.sin(a) * 3.35) for a in np.linspace(0, 2 * PI, 97)[:-1]], mat=M['x_ring'], closed_path=True)
    front = Mesh([[-6, .9, 11.6], [6, .9, 11.6], [6, 2.9, 11.6], [-6, 2.9, 11.6]], [[0, 2, 1], [0, 3, 2]], M['x_front'])
    export('garage', parts, M, [win, ring, front], SPP)


main()
