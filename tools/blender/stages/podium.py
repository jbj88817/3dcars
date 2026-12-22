"""The podium: a round sky deck above the clouds, three drums of light, the ring with its afterglow, two banks of stands and the cup.
  .venv/bin/python tools/blender/stages/podium.py [--spp 256]
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
from props import *
from bake import Table, export

SPP = int(sys.argv[sys.argv.index('--spp') + 1]) if '--spp' in sys.argv else 256
M = Table(); A = M.add
# light groups: 0 key floods, 1 the ring, 2 sky, stand ribbons and city, 3 edge light of the drums (livery colours)
A('graph', .040, .42, .5); A('graph2', .085, .4, .5); A('black', .010, .30); A('steel', .52, .28, .9); A('pale', (.50, .49, .47), .34, .15); A('panel', .060, .38, .35); A('fin', .10, .5, .3)
A('gold', (1.0, .66, .26), .20, 1., pat=8); A('goldS', (.95, .60, .22), .34, 1., pat=8); A('onyx', .012, .08); A('seat', (.030, .036, .050), .6); A('conc', .11, .7)
A('halo', pat=6, emi=1, group=1, power=16); A('trail', pat=7, emi=2, group=1, power=7); A('flood', emi=3, group=0, power=60); A('ribbon', emi=4, group=2, power=5); A('rib', emi=9, group=2, power=9); A('gline', emi=2, group=-1); A('line', emi=8, group=2, power=3)
A('edge1', emi=5, group=3, power=10); A('edge2', emi=6, group=3, power=10); A('edge3', emi=7, group=3, power=10)
A('floor', .022, .2)
A('x_key', group=0, power=26, export=False); A('x_sky', group=2, power=.35, export=False)

DRUMS = ((0, 0, 2.75, .92), (-4.6, -4.0, 2.62, .62), (4.6, -4.0, 2.62, .48))
RING_C, RING_R, RING_Z = 3.75, 3.30, -8.0
R0, ROWS, DR, DY = 12.6, 7, .92, .46


def drum(i):
    x, z, R, h = DRUMS[i]; o = []; n = 96; e = M[f'edge{i + 1}']
    o.append(lathe([(R + .34, 0), (R + .34, .075), (R + .325, .09), (R + .05, .09)], n, M['graph2'], 35))          # plinth foot
    o.append(lathe([(R + .02, .09), (R + .02, .125)], n, e, 40))                                                   # slot of light
    o.append(lathe([(R + .02, .125), (R + .06, .130), (R + .065, .145), (R + .065, h - .115), (R + .055, h - .10), (R + .01, h - .098)], n, M['black'], 35))
    o.append(lathe([(R + .012, h - .098), (R + .012, h - .072)], n, e, 40))
    o.append(lathe([(R + .012, h - .072), (R + .07, h - .070), (R + .085, h - .055), (R + .085, h - .012), (R + .072, h), (R - .10, h), (R - .11, h - .006), (R - .14, h - .006), (R - .15, h), (0, h)], n, M['steel'], 30))
    o[-1].mat[np.linalg.norm(o[-1].v[o[-1].t].mean(1)[:, [0, 2]], axis=1) < R - .12] = M['graph2']
    m = join(o); m.uv[:, :, 0] *= 1.0
    # fins behind the LED face
    f = []
    for a in np.arange(62, 299, 4.5): f.append(rbox(.035, h - .27, .05, .008, M['fin']).move(0, (h - .27) / 2 + .14, R + .075).rot('y', a))
    return join([m] + (f if h > .5 else [])).move(x, 0, z)


def ring():
    """The O of the word mark: a wheel standing on the deck, and behind it the light it left in the air."""
    o = []; a = np.linspace(0, 2 * PI, 145)[:-1]; P = np.stack([np.cos(a), np.sin(a), 0 * a], 1); up = P.copy()
    def hoop(prof, r, mat, z=0., ang=35): return sweep(prof, P * r + [0, 0, z], up, mat, closed_path=True, ang=ang)
    o.append(hoop(rrect(.62, .34, .06, 3), RING_R, M['graph'])); o.append(hoop(rrect(.70, .05, .02, 2), RING_R + .17, M['steel'])); o.append(hoop(rrect(.30, .10, .04, 2), RING_R - .19, M['black']))
    m = hoop(rrect(.17, .05, .02, 2), RING_R - .235, M['halo'], .0, 60); th = np.arctan2(m.v[m.t][:, :, 1], m.v[m.t][:, :, 0]) / (2 * PI); th = th % 1; w = np.ptp(th, 1) > .5; th[w] = np.where(th[w] < .5, th[w] + 1, th[w]); m.uv[:, :, 0] = th; m.uv[:, :, 1] = .5; o.append(m)
    f = hoop(rrect(.02, .10, .008, 1), RING_R - .02, M['halo'], .315, 60); th = np.arctan2(f.v[f.t][:, :, 1], f.v[f.t][:, :, 0]) / (2 * PI) % 1; w = np.ptp(th, 1) > .5; th[w] = np.where(th[w] < .5, th[w] + 1, th[w]); f.uv[:, :, 0] = th; f.uv[:, :, 1] = .5; o.append(f)
    for k in range(48):   # blades across the rim
        o.append(rbox(.05, .22, .40, .012, M['steel']).move(0, RING_R + .02, 0).rot('z', k * 7.5 + 3.75))
    # afterglow: arcs that leave the rim, each a little wider and shorter
    for k in range(6):
        r = RING_R + .42 + k * .20; a0, a1 = np.radians(90 - k * 6), np.radians(258 - k * 19); t = np.linspace(0, 1, 60); an = lerp(a0, a1, t); rr = r + .40 * t ** 2 * (1 + k * .30)
        p = np.stack([np.cos(an) * rr, np.sin(an) * rr, -.25 - .16 * k - t * .6], 1); keep = p[:, 1] > -RING_C + .15; p, t = p[keep], t[keep]
        w = .036 * (1 - t) ** .7 + .004; m = sweep(circ(1, 6), p, unit(np.stack([np.cos(an[keep]), np.sin(an[keep]), 0 * t], 1)), M['trail'], ang=60, scale=w)
        q = m.v[m.t]; d = np.linalg.norm(q[:, :, None, :] - p[None, None], axis=-1).argmin(-1); m.uv[:, :, 0] = t[d]; m.uv[:, :, 1] = k / 6; o.append(m)
    m = join(o).move(0, RING_C, RING_Z)
    # cradle
    q = [prism([(-1.7, 0), (1.7, 0), (1.25, .50), (-1.25, .50)], 1.3, .05, M['graph2']), rbox(2.3, .03, 1.34, .01, M['line']).move(0, .06, 0)]
    for s in (-1, 1): q.append(loft([np.c_[sec(.22 - .1 * t, .30 - .12 * t, 16, 2.8)[:, 0] + s * lerp(4.6, 2.62, smooth01(t)), np.full(16, 0.0 + t * 3.0), sec(.22, .30 - .12 * t, 16, 2.8)[:, 1] - 1.1 * (1 - t) - .2] for t in np.linspace(0, 1, 14)], M['pale'], 60))
    return join([m, join(q).move(0, 0, RING_Z)])


def stands():
    """Two banks of steps either side of the ring. Angles count from -z."""
    o = []
    for s in (-1, 1):
        an = np.radians(np.linspace(27, 100, 40)); D = np.stack([np.sin(an) * s, 0 * an, -np.cos(an)], 1)
        prof = [(R0 - .55, 0), (R0 - .55, .98), (R0 - .50, 1.02), (R0 - .42, 1.02), (R0 - .40, .30)]
        prof += [(R0, .30)]
        for i in range(ROWS): r, y = R0 + i * DR, .30 + i * DY; prof += [(r, y + .001), (r + DR - .05, y + .001), (r + DR - .05, y + DY)]
        top = .30 + ROWS * DY; prof += [(R0 + ROWS * DR + .5, top), (R0 + ROWS * DR + .5, top + 1.0), (R0 + ROWS * DR + .6, top + 1.0), (R0 + ROWS * DR + 1.3, 0)]
        p = np.asarray(prof); G = D[None] * p[:, None, :1] + np.array([0, 1, 0]) * p[:, None, 1:]
        m = grid(G, M['conc'], ang=25); q = m.v[m.t]; nn = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]);
        if nn[:, 1].sum() < 0: m.flip()
        c = m.v[m.t].mean(1); rc = np.linalg.norm(c[:, [0, 2]], axis=1); m.mat[rc < R0 - .38] = M['panel']; o.append(m)
        # end walls
        for j in (0, -1):
            e = [D[j] * r + np.array([0, y, 0]) for r, y in prof]; f = fill(e, M['panel']); o += [f, f.copy().flip()]
        def band(r, y0, y1, mat, eps=.012, face=-1):
            G = np.stack([D * (r + face * eps) + [0, y0, 0], D * (r + face * eps) + [0, y1, 0]], 0); b = grid(G, mat, ang=60); q = b.v[b.t]; nn = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]); c = q.mean(1)
            if ((nn * c)[:, [0, 2]].sum() > 0) == (face < 0): b.flip()
            return b
        o.append(band(R0 - .55, .52, .80, M['ribbon'])); o.append(band(R0 - .55, .05, .08, M['line']))
        for i in range(1, ROWS): o.append(band(R0 + i * DR - .05, .30 + i * DY - .075, .30 + i * DY - .045, M['line']))
        o.append(band(R0 + ROWS * DR + .5, top + .70, top + .80, M['ribbon']))
        # seats: one long rolled shell per row
        for i in range(ROWS):
            r, y = R0 + i * DR + .52, .30 + i * DY; o.append(sweep([(-.20, .36), (.18, .34), (.26, .72), (.30, .72), (.24, .28), (-.20, .30)], D * r + [0, y, 0], (0, 1, 0), M['seat'], ang=40) if s > 0 else sweep([(.20, .36), (-.18, .34), (-.26, .72), (-.30, .72), (-.24, .28), (.20, .30)], D * r + [0, y, 0], (0, 1, 0), M['seat'], ang=40))
    return join(o)


def ribs():
    """Six blades that lean in over the stage and carry the floods."""
    o = []
    for s in (-1, 1):
        for k, a in enumerate((31, 61, 91)):
            an = math.radians(a); d = np.array([math.sin(an) * s, 0, -math.cos(an)]); S = []; L = []; F = []
            t = np.linspace(0, 1, 26); r = 20.6 + 1.4 * np.sin(PI * t * .9) - 6.6 * t ** 2.4; y = 13.4 * t ** .92
            path = d[None] * r[:, None] + np.array([0, 1, 0]) * y[:, None]; w = .30 + .55 * (1 - t) ** 1.6
            side = np.cross(d, [0, 1, 0]); m = sweep(rrect(.55, 1.0, .16, 3), path, np.broadcast_to(-d, path.shape), M['pale'], ang=60, scale=w); o.append(m)
            tt, _, _ = frames(path, -d)[1:]; inn = unit(-d[None] - tt * np.einsum('ij,j->i', tt, -d)[:, None]); o.append(sweep(rrect(.09, .03, .01, 1), path + inn * (w * .51)[:, None], inn, M['rib'], ang=60))
            tip = path[-1]; look = unit(np.array([0, 1.0, -1.0]) - tip)
            # lamp head: a plate with twelve lenses
            zx = look; xx = unit(np.cross([0, 1, 0], zx)); yy = np.cross(zx, xx); R = np.stack([xx, yy, zx], 1)
            h = [rbox(2.5, .62, .16, .05, M['graph'])] + [lathe([(0, .0), (.165, .0), (.185, .02), (.185, .10), (.17, .10)], 18, M['graph2'], 40, 'z').move(-1.0 + .4 * i, .15 - .30 * j, .09) for i in range(6) for j in range(2)] + [lathe([(0, .055), (.14, .050), (.158, .03)], 18, M['flood'], 60, 'z').move(-1.0 + .4 * i, .15 - .30 * j, .10) for i in range(6) for j in range(2)]
            h = join(h); h.v = h.v @ R.T + tip + look * .25; o.append(h)
    return join(o)


def cup():
    """Two blades that spiral up and hold a ring."""
    o = [lathe([(.31, 0), (.31, .30), (.305, .31), (0, .31)], 48, M['onyx'], 30), lathe([(.313, .03), (.313, .045)], 48, M['line'], 40), lathe([(.24, .31), (.24, .335), (.20, .35), (.11, .375), (.075, .42), (0, .42)], 48, M['gold'], 40)]
    for s in range(5):
        S = []
        for t in np.linspace(0, 1, 34):
            a = s * 2 * PI / 5 + t * 1.5; r = .040 + .195 * t ** 1.9; w, d = .030 + .062 * math.sin(PI * min(1, t * .82 + .10)), .010 + .010 * (1 - t); c, n = math.cos(a), math.sin(a); q = sec(w * 2, d * 2, 18, 2.6); ta = a + PI / 2 + .25
            S.append(np.c_[c * r + q[:, 0] * math.cos(ta) + q[:, 1] * math.cos(ta - PI / 2), np.full(18, .40 + .64 * t), n * r + q[:, 0] * math.sin(ta) + q[:, 1] * math.sin(ta - PI / 2)])
        o.append(loft(S, M['gold' if s % 2 else 'goldS'], 60))
    a = np.linspace(0, 2 * PI, 73)[:-1]; P = np.stack([np.cos(a) * .245, 0 * a + 1.06, np.sin(a) * .245], 1)
    o.append(sweep(rrect(.030, .10, .012, 3), P, (0, 1, 0), M['gold'], closed_path=True, ang=50)); o.append(sweep(rrect(.012, .014, .004, 1), P * [.93, 1, .93], (0, 1, 0), M['gline'], closed_path=True, ang=50))
    o.append(lathe([(0, .98), (.10, 1.0), (.18, 1.06), (.21, 1.10), (.20, 1.10), (.09, 1.03), (0, 1.02)], 48, M['goldS'], 60))
    return join(o)


def fence():
    """Front rail between the stage and the pit, and the rim of the deck."""
    o = []; a = np.radians(np.linspace(-46, 46, 41)); D = np.stack([np.sin(a), 0 * a, np.cos(a)], 1)
    o.append(sweep(rrect(.10, .06, .02, 2), D * 12.4 + [0, 1.02, 0], mat=M['steel'], ang=50)); o.append(sweep(rrect(.05, .70, .01, 1), D * 12.4 + [0, .50, 0], mat=M['graph'], ang=50)); o.append(sweep(rrect(.02, .02, .004, 1), D * 12.34 + [0, .90, 0], mat=M['line'], ang=50))
    b = np.linspace(0, 2 * PI, 129)[:-1]; C = np.stack([np.sin(b), 0 * b, np.cos(b)], 1); o.append(sweep(rrect(.8, .5, .12, 3), C * 23.2 + [0, -.16, 0], mat=M['graph2'], closed_path=True, ang=50)); o.append(sweep(rrect(.05, .03, .01, 1), C * 22.9 + [0, .10, 0], mat=M['line'], closed_path=True, ang=50))
    # glass rail in the gap behind the ring
    g = np.radians(np.linspace(-25, 25, 15)); E = np.stack([np.sin(g), 0 * g, -np.cos(g)], 1); o.append(tube(E * 21.5 + [0, 1.05, 0], .03, 8, M['steel']))
    for p in E: o.append(rbox(.05, 1.05, .05, .01, M['graph']).move(*(p * 21.5 + [0, .52, 0])))
    return join(o)


def frames_led():
    """Frames of the two tall name boards."""
    o = []
    for x in (-6.9, 6.9): o += [rbox(1.94, 5.9, .16, .04, M['graph']).move(x, 3.05, -9.4), rbox(2.3, .14, .8, .03, M['graph2']).move(x, .07, -9.4), rbox(.12, 5.6, .30, .03, M['graph2']).move(x, 2.8, -9.56)]
    return join(o)


def main():
    r = np.r_[np.linspace(0, 13.5, 50), np.linspace(13.9, 23, 20)]; a = np.linspace(0, 2 * PI, 121)[:-1]
    fl = grid(np.stack([np.cos(a)[:, None] * r[None], np.zeros((120, len(r))), np.sin(a)[:, None] * r[None]], -1), M['floor'], closed_u=True).weld(1e-6); p = fl.v[fl.t]
    if np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])[:, 1].sum() < 0: fl.flip()
    parts = dict(drums=join([drum(i) for i in range(3)]).tess(.45), ring=ring(), stands=stands().tess(1.1), ribs=ribs(), fence=fence(), boards=frames_led(), cup=cup().scale(1.06).move(2.42, 0, 5.3), floor=fl)
    # key light comes from the front, high on both sides; it is stronger in the bake than the visible lamp heads
    ex = []
    for s, x, y, z in ((-1, -8.5, 8.5, 9), (1, 8.5, 9.5, 8)):
        d = unit(np.array([0, .8, -1.2]) - np.array([x, y, z])); xx = unit(np.cross([0, 1, 0], d)); yy = np.cross(d, xx); c = np.array([x, y, z]); q = [c + xx * u * 1.1 + yy * v * .45 for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; ex.append(Mesh(q, [[0, 1, 2], [0, 2, 3]], M['x_key']))
    dome = lathe([(60, -8), (58, 14), (42, 40), (0, 60)], 24, M['x_sky']).flip(); ex.append(dome)
    export('podium', parts, M, ex, SPP, dict(drums=[list(d) for d in DRUMS], ring=[RING_C, RING_R, RING_Z], stand=[R0, ROWS, DR, DY]))


main()
