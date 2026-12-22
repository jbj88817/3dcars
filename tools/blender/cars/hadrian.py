"""OKORO HADRIAN: wide-hip muscle GT. Long hood, fastback louvres, exposed rear tyres, twin afterburners with halo lights."""
from parts import *
import kernel as K

FY, RY = 1.38, -1.32
FR, RR = .378, .422
FW, RW = .31, .43
FX, RX = .832, .85
Y0, Y1 = 2.34, -2.30


def L(name, x, z, **k):
    return dict(name=name, x=x, z=z, **k)


def body_loft():
    S = [2.34, 2.24, 2.12, 1.98, 1.8, 1.6, 1.38, 1.16, .94, .7, .45, .2, -.05, -.3, -.52, -.74, -.96, -1.16, -1.36, -1.56, -1.76, -1.96, -2.12, -2.24, -2.30]
    sw = lambda a, b=0: [(2.34, a), (1.5, 0), (-1.7, 0), (-2.30, b)]
    lines = [
        L('spine', [(0, 0)], [(2.34, .435), (2.12, .565), (1.8, .665), (1.38, .745), (.94, .81), (.5, .85), (0, .865), (-.52, .88), (-.96, .895), (-1.36, .905), (-1.76, .915), (-2.12, .935), (-2.30, .955)], dy=sw(.05, -.06)),
        L('hood', [(2.34, .17), (1.38, .23), (.5, .30), (-.52, .3), (-1.36, .24), (-2.30, .26)],
          [(2.34, .435), (2.12, .565), (1.8, .667), (1.38, .75), (.94, .813), (.5, .85), (0, .86), (-.52, .873), (-.96, .885), (-1.36, .895), (-1.76, .907), (-2.12, .93), (-2.30, .95)], dy=sw(.045, -.055)),
        L('bulge', [(2.34, .26), (1.38, .335), (.5, .42), (-.52, .42), (-1.36, .36), (-2.30, .40)],
          [(2.34, .432), (2.12, .56), (1.8, .662), (1.38, .745), (.94, .805), (.5, .838), (0, .848), (-.52, .855), (-.96, .865), (-1.36, .872), (-1.76, .89), (-2.12, .918), (-2.30, .942)], dy=sw(.03, -.045),
          soft=[(2.34, .3), (1.4, .10), (.5, .3), (-.5, .7), (-2.3, .6)]),
        L('dip', [(2.34, .40), (1.38, .455), (.5, .60), (-.52, .62), (-1.36, .55), (-2.30, .56)],
          [(2.34, .42), (2.12, .525), (1.8, .61), (1.38, .675), (.94, .73), (.5, .78), (0, .80), (-.52, .815), (-.96, .83), (-1.36, .84), (-1.76, .865), (-2.12, .908), (-2.30, .935)], dy=sw(.0, -.03)),
        L('fin', [(2.34, .55), (1.8, .60), (1.38, .635), (.5, .74), (-.52, .75), (-1.0, .69), (-1.36, .665), (-1.9, .67), (-2.30, .68)],
          [(2.34, .418), (2.12, .565), (1.8, .695), (1.38, .805), (.94, .79), (.5, .775), (0, .775), (-.52, .83), (-.96, .935), (-1.36, .985), (-1.76, .97), (-2.12, .94), (-2.30, .93)], dy=sw(-.05, -.02)),
        L('crest', [(2.34, .70), (1.8, .79), (1.38, .83), (.94, .84), (.5, .84), (0, .835), (-.52, .86), (-1.0, .885), (-1.36, .895), (-1.9, .885), (-2.30, .82)],
          [(2.34, .415), (2.12, .575), (1.8, .725), (1.38, .85), (.94, .80), (.5, .745), (0, .73), (-.52, .815), (-.96, .97), (-1.36, 1.035), (-1.76, 1.01), (-2.12, .95), (-2.30, .92)], dy=sw(-.13, .0)),
        L('shoulder', [(2.34, .82), (2.12, .90), (1.8, .985), (1.38, 1.03), (.94, .985), (.5, .925), (0, .905), (-.52, .965), (-1.0, 1.06), (-1.36, 1.085), (-1.76, 1.07), (-2.12, 1.015), (-2.30, .955)],
          [(2.34, .40), (2.12, .52), (1.8, .665), (1.38, .775), (.94, .72), (.5, .655), (0, .645), (-.52, .705), (-1.0, .82), (-1.36, .875), (-1.76, .87), (-2.12, .85), (-2.30, .84)], dy=sw(-.22, .04),
          soft=[(2.34, .6), (1.7, .5), (1.1, .16), (.4, .06), (-.3, .10), (-.9, .4), (-1.4, .5), (-1.9, .2), (-2.3, .12)]),
        L('side', [(2.34, .83), (2.12, .915), (1.8, .995), (1.38, 1.04), (.94, .945), (.5, .835), (0, .80), (-.52, .90), (-1.0, 1.06), (-1.36, 1.10), (-1.76, 1.08), (-2.12, 1.01), (-2.30, .945)],
          [(2.34, .33), (2.12, .39), (1.8, .44), (1.38, .47), (.94, .45), (.5, .42), (0, .41), (-.52, .45), (-1.0, .52), (-1.36, .55), (-1.76, .57), (-2.12, .60), (-2.30, .62)], dy=sw(-.24, .05)),
        L('sill', [(2.34, .82), (1.8, .965), (1.38, .99), (.94, .955), (.5, .915), (0, .905), (-.52, .95), (-1.0, 1.02), (-1.36, 1.05), (-2.30, .90)],
          [(2.34, .19), (1.8, .185), (.5, .185), (-.52, .19), (-1.36, .22), (-1.76, .30), (-2.30, .42)], dy=sw(-.24, .05), soft=.3),
        L('floor', [(2.34, .76), (1.38, .92), (.5, .85), (-.52, .87), (-1.36, .95), (-2.30, .82)],
          [(2.34, .135), (1.38, .12), (-1.0, .12), (-1.5, .16), (-2.30, .37)], dy=sw(-.18, .05)),
        L('bottom', [(0, 0)], [(2.34, .135), (1.38, .12), (-1.0, .12), (-1.5, .16), (-2.30, .37)], dy=sw(.03, 0)),
    ]
    return Loft(lines, S, fillet=(.05, .022))


def cabin_loft():
    S = [.96, .84, .66, .46, .24, .02, -.2, -.42, -.66, -.9, -1.15, -1.4, -1.65, -1.88, -2.06]
    lines = [
        L('top', [(0, 0)], [(.96, .79), (.84, .845), (.66, .925), (.46, 1.005), (.24, 1.075), (.02, 1.125), (-.2, 1.150), (-.42, 1.155), (-.66, 1.14), (-.9, 1.108), (-1.15, 1.066), (-1.4, 1.022), (-1.65, .978), (-1.88, .94), (-2.06, .91)]),
        L('mid', [(.96, .28), (.4, .32), (0, .30), (-.42, .275), (-.9, .225), (-1.4, .165), (-2.06, .11)],
          [(.96, .785), (.84, .84), (.66, .918), (.46, .997), (.24, 1.068), (.02, 1.122), (-.2, 1.152), (-.42, 1.16), (-.66, 1.145), (-.9, 1.110), (-1.15, 1.064), (-1.4, 1.016), (-1.65, .972), (-1.88, .934), (-2.06, .905)]),
        L('rail', [(.96, .51), (.66, .545), (.4, .54), (0, .50), (-.42, .455), (-.9, .375), (-1.4, .275), (-2.06, .19)],
          [(.96, .75), (.84, .795), (.66, .865), (.46, .94), (.24, 1.01), (.02, 1.06), (-.2, 1.088), (-.42, 1.095), (-.66, 1.08), (-.9, 1.045), (-1.15, 1.0), (-1.4, .957), (-1.65, .924), (-1.88, .90), (-2.06, .88)], soft=[(.96, .5), (0, .24), (-1, .16), (-2.06, .3)]),
        L('belt', [(.96, .61), (.66, .67), (.4, .69), (0, .695), (-.42, .675), (-.9, .575), (-1.4, .42), (-2.06, .27)],
          [(.96, .70), (.58, .77), (0, .80), (-.42, .825), (-.9, .85), (-1.4, .86), (-2.06, .85)]),
        L('foot', [(.96, .61), (.66, .68), (0, .71), (-.42, .69), (-.9, .59), (-1.4, .435), (-2.06, .28)],
          [(.96, .64), (0, .70), (-1, .76), (-2.06, .80)], soft=.4),
        L('bot', [(0, 0)], [(.96, .62), (0, .68), (-1, .74), (-2.06, .78)]),
    ]
    return Loft(lines, S, fillet=(.02, .02))


def build():
    c = Car('hadrian')
    hiq, midq = hi(), mid()
    bl = body_loft()
    b0 = bl.mesh(M['paint'], ang=13, length=.12)
    cab0 = cabin_loft().mesh(M['paint'], ang=12, length=.13)
    q = K.Q
    K.set_quality(q * .45 if q > .5 else q * .7)
    cabin = cabin_loft().mesh(M['paint'], ang=12, length=.13)   # coarse copy for the inside
    K.set_quality(q)
    b = b0
    T = dict(arch=1, rear=2, intake=3, vent=4, side=5, cock=6, nose=7, dlo=8, lou=9)
    skin0 = Skin(b0)
    two = lambda b, k, **kw: cut(cut(b, k, **kw), k.mirrored(), **kw)

    for (y, r, w, x, g) in ((FY, FR, FW, FX, .040), (RY, RR, RW, RX, .040)):
        R = r + g
        k = lathe([(0, x - w / 2 - .06), (R * .72, x - w / 2 - .06), (R, x - w / 2 + .02), (R, 1.4), (0, 1.4)], segs(72, 20), 'x', M['gap'], angle=50).move(0, y, r + .004)
        b = two(b, k, tag=T['arch'])
    # the rear valance is cut away behind the tyres
    vc = prism([(-1.40, -.1), (-1.60, .30), (-1.735, .52), (-1.82, .575), (-2.7, .635), (-2.7, -.1)], 'x', .635, 1.4, .05)
    if midq:
        b = two(b, vc, mat=M['plastic'], tag=T['rear'])
        b = cut(b, prism([(-1.9, .0), (-2.02, .505), (-2.7, .535), (-2.7, 0)], 'x', -.80, .80, .03), mat=M['plastic'], tag=T['rear'])

    ci = boolean(offset(cabin, -.03), halfspace('y', -.80, 3), 'INTERSECT')
    b = cut(b, ci, mat=M['interior'], tag=T['cock'])

    # tail panel: one wide stadium that both burners sit in
    tp = [(-.86, .545), (.86, .545), (.90, .70), (.80, .845), (-.80, .845), (-.90, .70)]
    b = cut(b, prism(tp, 'y', -2.6, -2.155, .07 if midq else 0), mat=M['gloss'], tag=T['intake'])
    if midq:
        c.add(prism(fillet_poly(inset2d(fillet_poly(tp, .07)[0], .004), .001)[0], 'y', -2.165, -2.185, .002, mat=M['grille']))
        # haunch intake
        hk = prism([(-.40, .345), (-.44, .66), (-.62, .725), (-.735, .60), (-.70, .33)], 'x', .3, 1.4, .035)
        b, _ = pocket(b, hk, .13, M['gap'], T['side'])
        b, _ = pocket(b, hk.mirrored(), .13, M['gap'], T['side'])
        # gills behind the front wheel
        for i in range(3):
            y = .90 - i * .085
            gk = prism([(y, .31), (y + .012, .60 - i * .02), (y - .030, .615 - i * .02), (y - .046, .32)], 'x', .3, 1.4, .010)
            b, _ = pocket(b, gk, .06, M['gap'], T['side'])
            b, _ = pocket(b, gk.mirrored(), .06, M['gap'], T['side'])
        # hood extractors
        hv = prism([(.155, 1.62), (.315, 1.56), (.345, 1.16), (.185, 1.24)], 'z', .5, 1.2, .025)
        b, _ = pocket(b, hv, .05, M['gap'], T['vent'])
        b, _ = pocket(b, hv.mirrored(), .05, M['gap'], T['vent'])
        # mouth
        mo = prism([(-.50, .175), (.50, .175), (.585, .29), (.47, .372), (-.47, .372), (-.585, .29)], 'y', 2.02, 2.9, .04)
        b = cut(b, mo, mat=M['gap'], tag=T['nose'])
        ck = prism([(.615, .175), (.86, .175), (.875, .33), (.70, .335)], 'y', 1.90, 2.9, .03)
        b = two(b, ck, mat=M['gap'], tag=T['nose'])
        c.add(box((0, 2.07, .27), (1.2, .012, .24), .003, axis='y', mat=M['grille']))
        for s in (1, -1):
            c.add(box((.75 * s, 1.95, .26), (.26, .012, .18), .003, axis='y', mat=M['grille']))
            c.add(airfoil_plate([(2.30, .17), (2.24, .345), (2.02, .345), (2.0, .17)], 'x', .012, .02).rot('z', 26 * s, (0, 2.15, 0)).move(.735 * s, 0, 0))
    # headlamps: a thin brow with a second blade under it
    hl = prism([(.44, .412), (.52, .468), (.875, .555), (.935, .53), (.87, .455), (.54, .392)], 'y', 1.6, 2.9, .012)
    if midq:
        b, l1 = pocket(b, hl, .045, M['gloss'], T['nose'])
        b, l2 = pocket(b, hl.mirrored(), .045, M['gloss'], T['nose'])
        for l in (l1, l2):
            l.v -= vertex_normals(l) * .0015
            c.add(l.set(M['lens']))
        for s in (1, -1):
            for z0, z1, mt, w in ((.442, .528, 'e_drl', .013), (.415, .487, 'e_head', .010)):
                pts = np.column_stack([np.linspace(.485, .895, 14) * s, np.linspace(z0, z1, 14)])
                P, N = skin0.drop(pts, 'front')
                c.add(strip(P - N * .020, N, w, .006, M[mt]))

    # drift flaps
    if midq:
        for s, nm in ((1, 'flapR'), (-1, 'flapL')):
            q = [(.70, -1.83), (.985, -1.83), (.955, -2.09), (.70, -2.11)]
            k = prism(q, 'z', .6, 1.3, .025)
            b, _ = pocket(b, k if s > 0 else k.mirrored(), .022, M['carbonsat'], 0)
            kk = prism(inset2d(np.array(q)[::-1], .004), 'z', .6, 1.3, .022)
            pat = skin_patch(b0, kk if s > 0 else kk.mirrored())
            h = skin0.hit((.84 * s, -1.83, 3), (0, 0, -1))[0]
            c.bone(nm, h - [0, 0, .008])
            c.add(solidify(pat, .012), bone=nm)

    # shut lines
    if midq:
        def groove(b, pts, view, closed=False, r=.05, w=.0075, d=.012):
            P, N = skin0.drop(dense2d(pts, .045, closed, r), view)
            return cut(b, groove_cutter(P, N, w, d, closed), mat=M['gap'], tag=20)
        for s in (1, -1):
            v = 'right' if s > 0 else 'left'
            b = groove(b, [(.66, .74), (.60, .55), (.52, .22)], v)
            b = groove(b, [(-.36, .78), (-.33, .60), (-.36, .22)], v)
            b = groove(b, [(.52, .222), (-.36, .222)], v)
            if hiq:
                b = groove(b, [(.40 * s, 2.24), (.44 * s, 1.9), (.52 * s, 1.38), (.64 * s, .84)], 'top')
                b = groove(b, [(1.98, .28), (1.90, .52), (1.72, .655)], v)
                b = groove(b, [(-.55 * s, -2.05), (-.55 * s, -1.70), (-.44 * s, -1.42)], 'top')
        if hiq:
            b = groove(b, [(-.40, 2.215), (-.2, 2.25), (.2, 2.25), (.40, 2.215)], 'top')
    c.add(b)
    if hiq:
        for tag, r, mat in ((T['arch'], .008, M['paint']), (T['intake'], .006, M['paint']), (T['side'], .005, M['paint']), (T['vent'], .0045, M['gloss'])):
            for P, N in cut_loops(b, tag):
                if len(P) < 8:
                    continue
                P, N = resample(P, .035, True, N)
                c.add(bead(P, N, r, mat=mat, n=6))

    # ── greenhouse: painted shell with real openings, flush glass
    shell = cut(cab0, boolean(offset(cabin, -.024), halfspace('y', -.82, 3), 'INTERSECT'), mat=M['interior'], tag=T['cock'])
    ws = prism([(-.52, .92), (.52, .92), (.455, .22), (.37, .06), (-.37, .06), (-.455, .22)], 'z', .4, 1.5, .05)
    sideq = [(.60, .80), (.12, 1.018), (-.20, 1.072), (-.48, 1.07), (-.78, .995), (-.66, .84)]
    dl = prism(sideq, 'x', .30, 1.2, .035)
    # dark surround: windscreen, pillars and side glass read as one visor
    vis = prism([(1.1, .66), (1.02, .80), (.10, 1.062), (-.24, 1.104), (-.62, 1.092), (-1.16, .965), (-.95, .84), (.2, .70)], 'x', .30, 1.2, .03)
    vis2 = prism([(-.60, 1.05), (.60, 1.05), (.52, .18), (.42, .0), (-.42, .0), (-.52, .18)], 'z', .4, 1.5, .05)
    if midq:
        for k in (vis, vis.mirrored(), vis2):
            shell, _ = pocket(shell, k, .006, M['gloss'], T['nose'])
    lv = prism([(-.218, -.85), (.218, -.85), (.140, -1.80), (-.140, -1.80)], 'z', .9, 1.5, .025)
    glass = []
    for k in (ws, dl, dl.mirrored()):
        g = skin_patch(cab0, k)
        g.v -= vertex_normals(g) * .003
        glass.append(g.set(M['glass']))
        shell = cut(shell, k, mat=M['gloss'], tag=T['dlo'])
    if midq:
        shell, _ = pocket(shell, lv, .035, M['gap'], T['lou'], floor=M['e_accent'])
    shell = boolean(shell, offset(b0, -.018), 'DIFFERENCE')
    shell = shell.select(~shell._from_b)
    c.add(shell)
    c.add(glass)
    if hiq:
        for tag in (T['dlo'], T['lou']):
            for P, N in cut_loops(shell, tag):
                if len(P) > 8:
                    P, N = resample(P, .04, True, N)
                    c.add(bead(P, N, .005, mat=M['gloss'], n=6))
    cs = Skin(cab0)
    if midq:   # fastback louvres
        n = 9 if hiq else 5
        for i in range(n):
            t = (i + .5) / n
            y = -.862 - t * .915
            hw = .211 - .072 * t
            xs = np.linspace(-hw, hw, 5)
            P = np.array([cs.hit((x, y, 3), (0, 0, -1))[0] for x in xs])
            c.add(sweep(P + [0, 0, -.004], [(-.040, .012), (-.037, .018), (.042, -.016), (.044, -.022)], up=(0, 0, 1), mat=M['paint'] if i % 1 == 0 else M['carbon']))

    # ── interior
    if midq:
        hip = (-.0, -.18, .40)
        pb, ph, pv = pilot(hip, 20, .98)
        c.add(pb); c.bone('head', pv); c.add(ph, bone='head')
        c.add(seat((0, -.23, .40), 20, .98))
        c.add(box((0, .50, .80), (1.0, .22, .09), .03, mat=M['interior']))
        c.add(box((0, .395, .845), (.42, .012, .05), .004, axis='y', mat=M['e_hud']).rot('x', -25, (0, .395, .845)))
        if hiq:
            for s in (1, -1):
                c.add(tube(catmull([(s * .54, -.62, .78), (s * .42, -.58, .99), (0, -.56, 1.085)], 6), .016, 8, mat=M['dark']))

    # ── aero furniture
    spl = [(0, 2.44), (.45, 2.40), (.74, 2.27), (.90, 2.08), (.965, 1.84), (.93, 1.80), (0, 1.80)]
    spl = spl + [(-x, y) for x, y in spl[-2:0:-1]]
    c.add(prism(spl, 'z', .085, .104, .03, bevel=.005, mat=M['carbon']))
    c.add(prism([(.70, .98), (.985, .86), (1.02, .74), (1.045, -.72), (.98, -.90), (.70, -.94)], 'z', .092, .112, .05, bevel=.005, mat=M['carbon']).sym())
    c.add(prism([(-.70, -1.55), (.70, -1.55), (.84, 1.9), (-.84, 1.9)], 'z', .088, .13, .03, mat=M['carbon']))
    if midq:
        for s in (1, -1):
            c.add(airfoil_plate([(.80, .105), (.74, .165), (-.50, .185), (-.78, .255), (-.86, .105)], 'x', .012, .02).move(1.028 * s, 0, 0))
            c.add(airfoil_plate([(2.20, .09), (2.12, .20), (1.86, .27), (1.80, .09)], 'x', .010, .02).rot('z', 16 * s, (0, 2.0, 0)).move(.915 * s, 0, 0))
            # blade that floats in the haunch intake
            p0 = skin0.hit((3, -.55, .52), (-1, 0, 0))[0]
            bl_ = sweep(catmull([(p0[0] + .012, -.42, .335), (p0[0] + .010, -.50, .50), (p0[0] + .020, -.60, .69)], 5), ellipse(.030, .007, 10, 3), up=(1, 0, 0), mat=M['accent'])
            c.add(bl_ if s > 0 else bl_.mirrored())
            c.add(pod((.90 * s, .50, .945), s, .18, .07, .05, stalk=(.70 * s, .44, .86)))
            # intake back walls
            c.add(box((.90 * s, -.76, .52), (.24, .01, .36), .003, axis='y', mat=M['grille']))
            for i in range(5 if hiq else 3):   # hood extractor slats
                y = 1.545 - i * .075 * (1 if hiq else 1.7)
                P = np.array([skin0.hit((x, y - (x - .17) * .30, 3), (0, 0, -1))[0] for x in (.165, .25, .335)])
                m = sweep(P - [0, 0, .008], [(-.026, -.010), (-.022, -.014), (.026, .010), (.022, .014)], up=(0, 0, 1), mat=M['gloss'])
                c.add(m if s > 0 else m.mirrored())

    # ── tail
    nz = []
    for i, s in enumerate((1, -1)):
        R = .118
        n = nozzle(R, .22, 14)
        p = np.array([.50 * s, -2.335, .695])
        c.add(n['body'].move(*p))
        c.bone(f'petal{i}', p)
        if n['petals']:
            c.add(n['petals'].move(*p), bone=f'petal{i}')
        nz.append(dict(p=p.tolist(), r=R, bone=f'petal{i}'))
        # halo: light ring, brake ring, bezel
        S = segs(56, 14)
        ring = lambda r, w, y, m: tube(np.stack([r * np.cos(np.linspace(0, 2 * np.pi, S, endpoint=False)), np.full(S, 0.), r * np.sin(np.linspace(0, 2 * np.pi, S, endpoint=False))], -1), w, 8, True, m).move(p[0], y, p[2])
        c.add(ring(.178, .0085, -2.262, M['e_tail']))
        if midq:
            c.add(ring(.155, .0065, -2.255, M['e_brake']))
            bz = lathe([(.128, .06), (.136, -.004), (.146, -.012), (.166, -.012), (.196, -.004), (.200, .06)], S, 'y', M['gloss'], angle=30)
            if bz.face_normals()[:, 1].sum() > 0: bz.flip()
            c.add(bz.move(p[0], -2.245, p[2]))
    # slats between and outside the halos
    for z, k in ((.755, 0), (.695, 1), (.635, 2)):
        c.add(sweep([(-.285 + .02 * abs(k - 1), -2.235, z), (0, -2.250, z), (.285 - .02 * abs(k - 1), -2.235, z)], ellipse(.0075, .010, 8, 3), up=(0, -1, 0), mat=M['e_tail'] if k == 1 else M['e_brake']))
        if midq:
            for s in (1, -1):
                c.add(sweep([(.695 * s, -2.225, z), (.80 * s, -2.215, z), (.872 * s, -2.195, z)], ellipse(.0075, .010, 8, 3), up=(0, -1, 0), mat=M['e_tail'] if k == 1 else M['e_brake']))
    # valance and diffuser
    if midq:
        c.add(box((0, -2.14, .49), (1.30, .20, .07), .025, axis='x', mat=M['carbon']))
        c.add(box((0, -2.245, .492), (.09, .02, .030), .008, axis='y', mat=M['e_tail2']))
    c.add(diffuser(-1.42, -2.36, .115, .455, .60, 7 if hiq else 3, M['carbon'], hw1=.80, drop=.36))
    for s in (1, -1):   # end fences follow the fan and tuck up under the bumper
        ep = airfoil_plate([(-1.72, .11), (-1.90, .42), (-2.02, .515), (-2.31, .535), (-2.42, .47), (-2.38, .27), (-2.20, .15)], 'x', .016, .03)
        q = np.clip((ep.v[:, 1] + 1.42) / -.94, 0, 1)
        ep.v[:, 0] += .615 + .205 * np.clip((q - .28) / .72, 0, 1) ** 1.3
        c.add(ep if s > 0 else ep.mirrored())

    # ── active ducktail
    piv = np.array([0, -2.03, .965])
    c.bone('wing', piv)
    ws_ = [(-.86, -2.05, .955, .235, 4, .07, .02), (-.6, -2.03, .968, .275, 6, .07, .02), (0, -2.015, .972, .32, 7, .07, .02), (.6, -2.03, .968, .275, 6, .07, .02), (.86, -2.05, .955, .235, 4, .07, .02)]
    c.add(wing(ws_, M['paint'], n=14, spanwise=15), bone='wing')
    if midq:
        c.add(sweep(np.array([(x, -2.03 - ch * .985, z + ch * math.sin(math.radians(t)) + .004) for x, ch, z, t in ((-.80, .245, .957, 4), (-.4, .295, .970, 6.4), (0, .315, .972, 7), (.4, .295, .970, 6.4), (.80, .245, .957, 4))]), ellipse(.004, .006, 6), up=(0, -1, 0), mat=M['e_tail2']), bone='wing')
        for s in (1, -1):
            c.add(tube([(.45 * s, -2.08, .84), (.45 * s, -2.12, .965)], .014, 8, mat=M['chrome']), bone='wing')

    c.wheels(dict(x=FX, y=FY, r=FR, w=FW, inner=(.40, FY, .36), style='arrow', rim='claw', pitches=34),
             dict(x=RX, y=RY, r=RR, w=RW, inner=(.36, RY, .40), style='arrow', rim='claw', pitches=36))
    c.meta.update(size=[2.17, 1.22, 4.7], nozzles=nz, tail=[[-.86, -2.24, .70], [.86, -2.24, .70]], head=[[-.7, 2.1, .52], [.7, 2.1, .52]],
                  wing=dict(brake=48, boost=-4, rise=.10), flap=dict(drift=36), gravLift=.10)
    return c


if __name__ == '__main__':
    import studio, sys, time
    t = time.time()
    c = build()
    m = c.whole()
    print('tris', m.ntris, time.time() - t)
    out = '/Users/cnbjbj/orca/projects/afterglow-gp/shots/cars/form/hadrian'
    studio.sheet(m, out + '_a.png', ('r34', 'f34', 'chase', 'side', 'top', 'rlow'), w=960, h=540, paint=(.02, .09, .20))
    studio.sheet(m, out + '_z.png', ('r34', 'f34', 'top', 'side'), 'zebra', w=960, h=540)
