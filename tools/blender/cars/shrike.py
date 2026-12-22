"""TOGANE SHRIKE: hillclimb special. A short armoured tub between box fenders that are open at the back, an engine bay
nobody bothered to cover, four thrusters in a square and a swan-neck wing as wide as the car."""
from parts import *
from parts import _fixout
import kernel as K

FY, RY = 1.13, -1.14
FR, RR = .335, .365
FW, RW = .29, .38
FX, RX = .815, .830
CF, CR = .790, .812          # centre lines of the fender boxes


def L(name, x, z, **k):
    return dict(name=name, x=x, z=z, **k)


def tub():
    S = [1.82, 1.74, 1.6, 1.42, 1.22, 1.0, .78, .5, .2, -.15, -.5, -.85, -1.15, -1.42]
    sw = lambda a: [(1.82, a), (1.3, 0), (-1.42, 0)]
    lines = [
        L('spine', [(0, 0)], [(1.82, .400), (1.6, .475), (1.22, .585), (1.0, .650), (.78, .705), (.2, .77), (-.5, .82), (-1.42, .83)], dy=sw(.05)),
        L('deck', [(1.82, .22), (1.22, .26), (.78, .36), (-1.42, .34)], [(1.82, .397), (1.6, .468), (1.22, .572), (1.0, .637), (.78, .695), (.2, .765), (-.5, .815), (-1.42, .825)], dy=sw(.04)),
        L('edge', [(1.82, .47), (1.42, .53), (1.0, .575), (.5, .635), (.0, .66), (-.5, .655), (-1.42, .56)], [(1.82, .375), (1.6, .430), (1.22, .515), (1.0, .575), (.78, .635), (.2, .715), (-.5, .765), (-1.42, .775)], dy=sw(-.05), soft=.07),
        L('flank', [(1.82, .50), (1.42, .565), (1.0, .605), (.5, .665), (.0, .69), (-.5, .68), (-1.42, .585)], [(1.82, .325), (1.6, .36), (1.22, .42), (.78, .49), (.2, .54), (-.5, .57), (-1.42, .58)], dy=sw(-.08), soft=.12),
        L('tuck', [(1.82, .48), (1.42, .54), (1.0, .56), (.5, .575), (.0, .575), (-.5, .575), (-1.42, .53)], [(1.82, .215), (1.42, .22), (.78, .235), (-1.42, .26)], dy=sw(-.07), soft=.2),
        L('floor', [(1.82, .43), (1.0, .50), (-1.42, .47)], [(1.82, .165), (1.42, .145), (-1.0, .14), (-1.42, .17)], dy=sw(-.05)),
        L('bottom', [(0, 0)], [(1.82, .165), (1.42, .145), (-1.0, .14), (-1.42, .17)], dy=sw(.03)),
    ]
    return Loft(lines, S, fillet=(.03, .012), fairing=2)


def cabin():
    S = [1.02, .92, .78, .62, .46, .3, .14, -.02, -.22, -.44, -.66, -.84, -.96]
    lines = [
        L('top', [(0, 0)], [(1.02, .690), (.92, .752), (.78, .848), (.62, .957), (.46, 1.058), (.3, 1.142), (.14, 1.200), (-.02, 1.232), (-.22, 1.248), (-.44, 1.250), (-.66, 1.236), (-.84, 1.212), (-.96, 1.190)]),
        L('mid', [(1.02, .26), (.3, .29), (-.96, .27)], [(1.02, .687), (.92, .747), (.78, .842), (.62, .950), (.46, 1.050), (.3, 1.134), (.14, 1.192), (-.02, 1.225), (-.22, 1.242), (-.44, 1.244), (-.66, 1.230), (-.84, 1.206), (-.96, 1.184)]),
        L('rail', [(1.02, .50), (.62, .505), (.3, .485), (-.2, .455), (-.96, .415)], [(1.02, .665), (.92, .717), (.78, .803), (.62, .903), (.46, .997), (.3, 1.076), (.14, 1.134), (-.02, 1.168), (-.22, 1.186), (-.44, 1.188), (-.66, 1.172), (-.84, 1.146), (-.96, 1.122)], soft=.10),
        L('belt', [(1.02, .57), (.62, .605), (.3, .625), (-.2, .63), (-.96, .575)], [(1.02, .625), (.78, .675), (.3, .735), (-.2, .775), (-.96, .805)], soft=.14),
        L('foot', [(1.02, .55), (.3, .60), (-.96, .55)], [(1.02, .58), (.3, .66), (-.96, .74)], soft=.4),
        L('bot', [(0, 0)], [(1.02, .57), (.3, .65), (-.96, .73)]),
    ]
    return Loft(lines, S, fillet=(.012, .02), fairing=1)


def fender(front):
    if front:
        S = [1.72, 1.64, 1.48, 1.30, 1.13, .95, .78, .62, .54]
        top = [(1.72, .470), (1.64, .545), (1.48, .650), (1.30, .722), (1.13, .752), (.95, .755), (.78, .742), (.62, .720), (.54, .708)]
        w = [(1.72, .150), (1.64, .168), (1.48, .184), (1.13, .190), (.54, .184)]
        low = .185
    else:
        S = [-.42, -.52, -.68, -.90, -1.14, -1.38, -1.56, -1.66]
        top = [(-.42, .735), (-.52, .778), (-.68, .825), (-.90, .862), (-1.14, .878), (-1.38, .872), (-1.56, .858), (-1.66, .850)]
        w = [(-.42, .180), (-.68, .206), (-1.14, .215), (-1.66, .206)]
        low = .19
    dz = lambda d: [(y, z - d) for y, z in top]
    dw = lambda d: [(y, x + d) for y, x in w]
    lines = [
        L('top', [(0, 0)], dz(0)),
        L('in', [(y, x * .55) for y, x in w], dz(.003)),
        L('sh', w, dz(.022), soft=.06),
        L('s1', dw(.028), dz(.085), soft=.10),
        L('s2', dw(.026), [(S[0], low + .10), (S[-1], low + .12)], soft=.2),
        L('b1', dw(.010), [(S[0], low), (S[-1], low)], soft=.2),
        L('bot', [(0, 0)], [(S[0], low), (S[-1], low)]),
    ]
    return Loft(lines, S, fillet=(.022, .010), fairing=1)


def intercooler(w, d, h, n=9):
    """Core with end tanks, lying flat: air passes along z. w across, d along the car."""
    o = [box((0, 0, 0), (w, d, h * .72), .004, axis='z', mat=M['grille'])]
    k = n if hi() else 4
    for i in range(k):
        o.append(plain(((i + .5) / k * w - w / 2, 0, 0), (w / k * .24, d * .98, h), M['steel']))
    for s in (1, -1):
        o.append(tube([(-w / 2 - .004, s * d / 2, 0), (w / 2 + .004, s * d / 2, 0)], h * .62, 14, mat=M['steel']))
    return join(o)


def turbo(r=.075):
    """Snail housing, axis x, with a throat that glows."""
    o = [_fixout(lathe([(0, .055), (r * .45, .052), (r * .55, .040), (r * .62, .0), (r * .55, -.045), (0, -.05)], segs(28, 10), 'x', M['steel']))]
    t = np.linspace(0, 1.75 * math.pi, segs(26, 9))
    P = np.stack([np.zeros(len(t)), r * .78 * np.cos(t), r * .78 * np.sin(t)], -1)
    o.append(tube(P, .034, 12, mat=M['burnt'], up=(1, 0, 0), scale=np.linspace(1.1, .55, len(t))))
    o.append(lathe([(r * .20, .058), (r * .42, .057), (r * .44, .050)], segs(24, 8), 'x', M['e_nozzle']))
    o[-1] = o[-1].flip() if o[-1].face_normals()[:, 0].sum() < 0 else o[-1]
    return join(o)


def build():
    K.FALLBACK = True
    c = Car('shrike')
    hiq, midq = hi(), mid()
    b0 = tub().mesh(M['paint'], ang=15, length=.17)
    cab0 = cabin().mesh(M['paint'], ang=19, length=.24)
    f0 = fender(True).mesh(M['paint'], ang=17, length=.18).move(CF, 0, 0)
    r0 = fender(False).mesh(M['paint'], ang=17, length=.18).move(CR, 0, 0)
    q = K.Q
    K.set_quality(q * .42 if q > .5 else q * .7)
    inner = cabin().mesh(M['paint'], ang=19, length=.24)
    K.set_quality(q)
    T = dict(arch=1, nose=2, vent=4, side=5, cock=6, bay=7, dlo=8, mask=9, scoop=10)
    bs, cs, fs, rs = Skin(b0), Skin(cab0), Skin(f0), Skin(r0)
    two = lambda b, k, **kw: cut(cut(b, k, **kw), k.mirrored(), **kw)
    def groove(b, sk, pts, view, closed=False, r=.04, w=.0075, d=.011):
        P, N = sk.drop(dense2d(pts, .05, closed, r), view)
        return cut(b, groove_cutter(P, N, w, d, closed), mat=M['gap'], tag=20)
    arch = lambda y, r, x0, x1: lathe([(0, x0), (r, x0), (r, x1), (0, x1)], segs(64, 18), 'x', M['gap'], angle=50).move(0, y, 0)
    edge = lambda m, tag, r, mat, sym=False: [c.add(*( (bd, bd.mirrored()) if sym else (bd,))) for P, N in cut_loops(m, tag) if len(P) > 8 for P, N in [resample(P, .045, True, N)] for bd in [bead(P, N, r, mat=mat, n=5)]]

    # ── tub
    b = b0
    for y, r, x in ((FY, FR + .036, FX - FW / 2 - .05), (RY, RR + .040, RX - RW / 2 - .05)):
        b = two(b, arch(y, r, x, 1.4).move(0, 0, FR if y > 0 else RR), tag=T['arch'])
    b = cut(b, boolean(offset(inner, -.030), halfspace('y', -.86, 3), 'INTERSECT'), mat=M['interior'], tag=T['cock'])
    bay = [(-.455, -.985), (.455, -.985), (.455, -1.9), (-.455, -1.9)]
    b = cut(b, prism(bay, 'z', .40, 1.4, .03 if midq else 0), mat=M['dark'], tag=T['bay'])
    if midq:
        # open snout: the front cooler sits right behind it
        b = cut(b, prism([(-.40, .190), (.40, .190), (.445, .285), (.395, .352), (-.395, .352), (-.445, .285)], 'y', 1.50, 2.6, .022), mat=M['gap'], tag=T['nose'])
        # the shrike's mask runs across the bonnet lip
        b, _ = pocket(b, prism([(-.9, .372), (.9, .372), (.9, .452), (.42, .436), (0, .462), (-.42, .436), (-.9, .452)], 'y', 1.45, 2.6, .004), .006, M['gloss'], T['mask'])
        # bonnet extractors: two big chevrons
        for i in range(2):
            y = 1.40 - i * .16
            hk = prism([(.05, y - .10), (.33, y), (.40, y - .055), (.36, y - .085), (.05, y - .175)], 'z', .4, 1.0, .012)
            b, _ = pocket(b, hk, .045, M['gap'], T['vent'])
            b, _ = pocket(b, hk.mirrored(), .045, M['gap'], T['vent'])
        for s in (1, -1):
            v = 'right' if s > 0 else 'left'
            b = groove(b, bs, [(.48, .66), (.46, .45), (.40, .22)], v)
            b = groove(b, bs, [(-.34, .72), (-.34, .45), (-.30, .22)], v)
            if hiq:
                b = groove(b, bs, [(.40, .235), (-.30, .245)], v)
                b = groove(b, bs, [(.44 * s, 1.72), (.47 * s, 1.30), (.52 * s, .98)], 'top')
    c.add(b)
    if hiq:
        edge(b, T['nose'], .007, M['paint']); edge(b, T['vent'], .0045, M['gloss']); edge(b, T['bay'], .008, M['paint'])
    if midq:
        ic = intercooler(.74, .125, .055, 11).rot('x', 90).move(0, 1.60, .268)
        c.add(ic)
        for s in (1, -1):
            c.add(tube(catmull([(.36 * s, 1.60, .30), (.43 * s, 1.54, .30), (.45 * s, 1.40, .28)], 4), .032, 12, mat=M['accent']))
            for i in range(2):   # slats in the chevrons
                y = 1.40 - i * .16
                P = np.array([bs.hit((x, y - .125 + (x - .05) * .30, 3), (0, 0, -1))[0] for x in (.07, .20, .34)])
                m = sweep(P - [0, 0, .010], [(-.024, -.010), (-.020, -.014), (.026, .009), (.022, .013)], up=(0, 0, 1), mat=M['carbon'])
                c.add(m if s > 0 else m.mirrored())

    # ── fenders: boxes, open behind the wheel
    f = cut(f0, arch(FY, FR + .036, .2, 1.4).move(0, 0, FR), tag=T['arch'])
    f = cut(f, prism([(.86, -.1), (.80, .56), (.72, .655), (.2, .655), (.2, -.1)], 'x', .2, 1.4, .03 if midq else 0), mat=M['gap'], tag=T['side'])
    r = cut(r0, arch(RY, RR + .040, CR - .19, 1.4).move(0, 0, RR), tag=T['arch'])
    r = cut(r, prism([(-1.34, -.1), (-1.44, .62), (-1.52, .765), (-2.2, .765), (-2.2, -.1)], 'x', .2, 1.4, .04 if midq else 0), mat=M['gap'], tag=T['arch'])
    if midq:
        f, _ = pocket(f, prism([(.3, .392), (1.3, .392), (1.3, .505), (.3, .470)], 'y', 1.30, 2.4, .004), .006, M['gloss'], T['mask'])
        for i in range(5 if hiq else 3):      # louvres over the tyre
            y = 1.235 - i * .092 * (1 if hiq else 1.8)
            f, _ = pocket(f, prism([(CF - .125, y), (CF + .125, y), (CF + .125, y - .040), (CF - .125, y - .040)], 'z', .5, 1.2, .010), .028, M['gap'], T['vent'])
        # mouths of the rear fenders: a cooler stands in each
        r = cut(r, prism([(CR - .145, .300), (CR + .175, .300), (CR + .185, .620), (CR + .145, .680), (CR - .120, .680)], 'y', -.62, .2, .025), mat=M['gap'], tag=T['nose'])
        for s in (1, -1):
            c.add(intercooler(.30, .30, .045, 8).rot('x', 78).move((CR + .018) * s, -.600, .480))
        for i in range(4 if hiq else 2):
            y = -1.115 - i * .095 * (1 if hiq else 2)
            r, _ = pocket(r, prism([(CR - .15, y), (CR + .15, y), (CR + .15, y - .042), (CR - .15, y - .042)], 'z', .5, 1.2, .010), .026, M['gap'], T['vent'], floor=M['e_accent'])
        r = groove(r, rs, [(-.60, .16), (-.60, .55), (-.66, .84)], 'right')
        if hiq:
            f = groove(f, fs, [(1.56, .20), (1.53, .52), (1.46, .64)], 'right')
            for y, z in ((1.40, .60), (.90, .70), (.62, .69)):
                p, n = fs.hit((3, y, z - .05), (-1, 0, 0)); bo = bolt(p, n, .009, .003); c.add(bo, bo.mirrored())
            for y, z in ((-.70, .74), (-1.02, .80), (-1.34, .80), (-1.56, .80)):
                p, n = rs.hit((3, y, z - .05), (-1, 0, 0)); bo = bolt(p, n, .009, .003); c.add(bo, bo.mirrored())
    c.add(f, f.mirrored()); c.add(r, r.mirrored())
    if hiq:
        edge(f, T['arch'], .008, M['plastic'], True); edge(r, T['arch'], .009, M['plastic'], True); edge(r, T['nose'], .007, M['paint'], True)
        edge(f, T['vent'], .004, M['paint'], True); edge(r, T['vent'], .004, M['paint'], True)
    if midq:
        for s in (1, -1):
            # eyes in the mask: two square projectors and a hooked beak of light
            for x, z in ((.735, .438), (.850, .446)):
                p, n = fs.hit((x, 5, z), (0, -1, 0))
                fr = frame(p - n * .004, x=(1, 0, 0), z=n)
                e = join(box((0, 0, 0), (.072, .046, .020), .010, axis='z', mat=M['chrome']), box((0, 0, .008), (.048, .026, .012), .006, axis='z', mat=M['e_head'])).xf(fr)
                c.add(e if s > 0 else e.mirrored())
            pts = [(.640, .478), (.80, .490), (.955, .498), (.968, .44), (.960, .345), (.945, .270)]
            P, N = fs.drop(dense2d(pts, .03, False, .02), 'front')
            m = sweep(P + N * .002, ellipse(.0065, .006, 8, 3), up=N, mat=M['e_drl'])
            c.add(m if s > 0 else m.mirrored())
            # dive planes
            for z, y0, w, tw in ((.285, 1.70, .105, 15), (.415, 1.60, .090, 17)):
                m = wing([(CF + .19, y0, z, .40, tw, .035, .05), (CF + .235, y0 - .02, z + .002, .37, tw, .035, .05), (CF + .235 + w, y0 - .14, z + .012, .23, tw + 3, .035, .05)], M['carbon'], n=9)
                tip = airfoil_plate([(y0 - .13, z - .012), (y0 - .15, z + .045), (y0 - .37, z + .145), (y0 - .40, z + .085), (y0 - .24, z + .010)], 'x', .008, .01).move(CF + .235 + w, 0, 0)
                m = join(m, tip)
                c.add(m if s > 0 else m.mirrored())
            for i in range(5 if hiq else 3):   # louvre blades
                y = 1.235 - .020 - i * .092 * (1 if hiq else 1.8)
                P = np.array([fs.hit((x, y, 3), (0, 0, -1))[0] for x in (CF - .118, CF, CF + .118)])
                m = sweep(P - [0, 0, .006], [(-.022, -.012), (-.018, -.016), (.024, .008), (.020, .012)], up=(0, 0, 1), mat=M['carbon'])
                c.add(m if s > 0 else m.mirrored())
            # mesh behind the rear wheels
            c.add(box((CR * s, -1.62, .800), (.40, .012, .060), .003, axis='y', mat=M['grille']))

    # ── cab: a visor over a short roof
    shell = cut(cab0, boolean(offset(inner, -.026), halfspace('y', -.88, 3), 'INTERSECT'), mat=M['interior'], tag=T['cock'])
    ws = prism([(-.470, .955), (.470, .955), (.425, .235), (.36, .160), (-.36, .160), (-.425, .235)], 'z', .4, 1.5, .03)
    sg = prism([(.80, .735), (.255, 1.075), (.10, 1.122), (-.30, 1.135), (-.62, 1.112), (-.40, .835), (.20, .790)], 'x', .30, 1.2, .022)
    vis = prism([(1.10, .60), (1.0, .72), (.26, 1.108), (.09, 1.158), (-.34, 1.170), (-.735, 1.148), (-.44, .800), (.24, .752)], 'x', .30, 1.2, .02)
    vis2 = prism([(-.56, 1.05), (.56, 1.05), (.50, .18), (.41, .095), (-.41, .095), (-.50, .18)], 'z', .4, 1.5, .03)
    if midq:
        for k in (vis, vis.mirrored(), vis2):
            shell, _ = pocket(shell, k, .006, M['gloss'], 1)
    glass = []
    for k in (ws, sg, sg.mirrored()):
        g = skin_patch(cab0, k); g.v -= vertex_normals(g) * .003
        glass.append(g.set(M['glass']))
        shell = cut(shell, k, mat=M['gloss'], tag=T['dlo'])
    if midq:   # firewall window looks into the bay
        shell = cut(shell, prism([(-.29, .90), (.29, .90), (.25, 1.10), (-.25, 1.10)], 'y', -1.2, -.80, .03), mat=M['gloss'], tag=T['bay'])
        c.add(box((0, -.930, 1.0), (.60, .004, .22), .001, axis='y', mat=M['glass']))
    shell = boolean(shell, offset(b0, -.018), 'DIFFERENCE')
    c.add(shell.select(~shell._from_b)); c.add(glass)
    if hiq:
        edge(shell, T['dlo'], .0045, M['gloss'])
    if midq:
        # ram scoop with a splitter
        rr = []
        for y, w, h0, h1 in ((.16, .150, 1.180, 1.320), (.10, .165, 1.185, 1.338), (-.2, .165, 1.20, 1.350), (-.6, .135, 1.18, 1.318), (-.96, .095, 1.14, 1.262), (-1.06, .070, 1.13, 1.225)):
            e = ellipse(w, (h1 - h0) / 2, 22, 5)
            rr.append(np.column_stack([e[:, 0], np.full(len(e), y), e[:, 1] + (h0 + h1) / 2]))
        sc = ring_loft(rr, mat=M['paint'], smooth=35)
        sc = cut(sc, prism(ellipse(.134, .050, 22, 5) + [0, 1.262], 'y', .4, -.16, .002, taper=.85), mat=M['gap'], tag=T['scoop'])
        c.add(sc)
        c.add(box((0, .04, 1.262), (.008, .16, .096), .002, mat=M['paint']))
        c.add(box((0, -.10, 1.262), (.25, .01, .10), .002, axis='y', mat=M['grille']))
        for s in (1, -1):
            c.add(pod((.80 * s, .50, .945), s, .15, .085, .060, stalk=(.60 * s, .48, .80), mat=M['carbon']))

    # ── interior
    if midq:
        hip = (0, -.24, .300)
        pb, ph, pv = pilot(hip, 16, .98)
        c.add(pb); c.bone('head', pv); c.add(ph, bone='head')
        c.add(seat((0, -.29, .300), 16, .98))
        c.add(box((0, .52, .720), (1.02, .20, .10), .03, mat=M['interior']))
        c.add(box((0, .415, .765), (.44, .012, .055), .004, axis='y', mat=M['e_hud']).rot('x', -22, (0, .415, .765)))
        for s in (1, -1):
            c.add(tube(catmull([(s * .52, -.66, .72), (s * .42, -.64, 1.08), (0, -.63, 1.165)], 6), .018, 8, mat=M['accent']))
            c.add(tube([(s * .41, -.64, 1.07), (-s * .48, -.72, .70)], .013, 8, mat=M['accent']))
            c.add(tube(catmull([(s * .415, -.62, 1.10), (s * .44, .10, 1.09), (s * .50, .62, .80)], 6), .015, 8, mat=M['accent']))

    # ── the bay: frame, coolers, turbos, plumbing
    fr = M['accent']
    if midq:
        c.add(box((0, -1.000, .640), (.88, .012, .44), .01, axis='y', mat=M['gold']))
        for s in (1, -1):
            A, B, C_, D = (.375 * s, -.93, 1.125), (.405 * s, -1.56, .800), (.405 * s, -1.60, .440), (.400 * s, -1.02, .800)
            c.add(tube([A, B], .0165, 10, mat=fr)); c.add(tube([B, C_], .0165, 10, mat=fr)); c.add(tube([D, (.405 * s, -1.58, .56)], .0135, 8, mat=fr))
            c.add(tube([D, B], .0135, 8, mat=fr)); c.add(tube([A, (.16 * s, -1.56, .800)], .012, 8, mat=fr))
            for p in (A, B, C_):
                c.add(box(p, (.046, .046, .046), .012, mat=fr))
            # top-mount coolers lean outwards, right in the chase camera's eye
            c.add(intercooler(.30, .30, .062, 9).rot('y', 14 * s).rot('x', -12).move(.215 * s, -1.235, .812))
            c.add(tube(catmull([(.35 * s, -1.075, .765), (.41 * s, -1.03, .68), (.36 * s, -1.06, .56), (.30 * s, -1.20, .52)], 5), .034, 14, mat=M['titan']))
            c.add(tube(catmull([(.08 * s, -1.38, .800), (.06 * s, -1.45, .74), (.10 * s, -1.47, .66), (.22 * s, -1.42, .58)], 5), .034, 14, mat=M['titan']))
            for p, q_ in (((.392 * s, -1.040, .715), (.405 * s, -1.034, .665)), ((.066 * s, -1.440, .765), (.070 * s, -1.457, .715))):
                c.add(tube([p, q_], .0405, 14, mat=M['ink']))
            t = turbo().rot('z', -28)
            c.add((t if s > 0 else t.mirrored()).move(.31 * s, -1.33, .545))
        c.add(tube([(-.405, -1.56, .800), (.405, -1.56, .800)], .0165, 10, mat=fr))
        c.add(box((0, -1.24, .500), (.50, .42, .20), .05, mat=M['dark']))
        c.add(tube([(0, -1.05, .66), (0, -1.42, .66)], .055, 16, mat=M['ink']))
    # four thrusters in a square shroud
    CZ, h = .520, .108
    if midq:
        sq = lambda r, y: np.column_stack([fillet_poly([(-r, -r), (r, -r), (r, r), (-r, r)], .055)[0][:, 0], np.full(len(fillet_poly([(-r, -r), (r, -r), (r, r), (-r, r)], .055)[0]), y), fillet_poly([(-r, -r), (r, -r), (r, r), (-r, r)], .055)[0][:, 1] + CZ])
        c.add(ring_loft([sq(.180, -1.46), sq(.216, -1.60), sq(.224, -1.72), sq(.216, -1.745), sq(.200, -1.735), sq(.196, -1.66)], mat=M['burnt'], smooth=30))
        c.add(sweep(np.vstack([sq(.236, -1.70)]), ellipse(.007, .010, 8, 3), up=(0, -1, 0), closed=True, mat=M['e_tail']))
    else:
        c.add(box((0, -1.58, CZ), (.43, .30, .43), .04, axis='y', mat=M['burnt']))
    nz = []
    for i, (sx, sz) in enumerate(((1, 1), (-1, 1), (1, -1), (-1, -1))):
        R = .078
        n = nozzle(R, .18, 10)
        p = np.array([h * sx, -1.835, CZ + h * sz])
        c.add(n['body'].move(*p)); c.bone(f'petal{i}', p)
        if n['petals']:
            c.add(n['petals'].move(*p), bone=f'petal{i}')
        nz.append(dict(p=p.tolist(), r=R, bone=f'petal{i}'))
    for s in (1, -1):   # stacked brake bars hang from the frame
        for j in range(3):
            c.add(box((.345 * s, -1.665, .610 - .085 * j), (.115, .030, .036), .008, axis='y', mat=M['e_brake'] if j % 2 == 0 else M['e_tail2']))
        if midq:
            c.add(box((.345 * s, -1.642, .525), (.155, .030, .28), .016, axis='y', mat=M['gloss']))

    # ── the wing
    ZW, YW, SP = 1.500, -1.535, .985
    piv = np.array([0, YW - .09, ZW + .012])
    c.bone('wing', piv)
    main = [(-SP + .012, YW - .03, ZW + .030, .40, 5, .10, .06), (-.55, YW, ZW, .44, 7, .10, .07), (0, YW + .02, ZW - .012, .46, 7, .10, .07), (.55, YW, ZW, .44, 7, .10, .07), (SP - .012, YW - .03, ZW + .030, .40, 5, .10, .06)]
    flap = [(-SP + .012, YW - .415, ZW + .108, .175, 27, .09, .06), (-.55, YW - .428, ZW + .096, .190, 30, .09, .06), (0, YW - .432, ZW + .088, .195, 30, .09, .06), (.55, YW - .428, ZW + .096, .190, 30, .09, .06), (SP - .012, YW - .415, ZW + .108, .175, 27, .09, .06)]
    c.add(wing(main, M['carbon'], n=16, spanwise=13), bone='wing')
    c.add(wing(flap, M['paint'], n=12, spanwise=13), bone='wing')
    # crossbar of the goalpost: a lamp along the whole trailing edge
    te = lambda x: np.interp(abs(x), [0, .55, SP], [0, 1, 2])
    def edge_pt(x):
        k = abs(x)
        y = np.interp(k, [0, .55, SP], [YW - .432, YW - .428, YW - .415]); z = np.interp(k, [0, .55, SP], [ZW + .088, ZW + .096, ZW + .108])
        ch = np.interp(k, [0, .55, SP], [.195, .190, .175]); a = math.radians(np.interp(k, [0, .55, SP], [30, 30, 27]))
        return (x, y - ch * math.cos(a) - .004, z + ch * math.sin(a))
    c.add(sweep([edge_pt(x) for x in np.linspace(-SP + .03, SP - .03, 15)], ellipse(.0085, .0070, 8, 3), up=(0, -1, .4), mat=M['e_tail']), bone='wing')
    if midq:
        c.add(sweep([np.array(edge_pt(x)) + [0, .030, -.046] for x in np.linspace(-.42, .42, 7)], ellipse(.008, .006, 8, 3), up=(0, -1, .4), mat=M['e_brake']), bone='wing')
        for x in (-.55, 0, .55):   # brackets between the two elements
            c.add(airfoil_plate([(YW - .36, ZW + .02), (YW - .36, ZW + .085), (YW - .52, ZW + .185), (YW - .55, ZW + .175), (YW - .46, ZW + .055)], 'x', .008, .01).move(x, 0, 0), bone='wing')
    ep = [(YW + .115, ZW + .055), (YW + .125, ZW - .135), (YW - .02, ZW - .330), (YW - .22, ZW - .510), (YW - .60, ZW - .555), (YW - .685, ZW - .470), (YW - .690, ZW + .235), (YW - .56, ZW + .265), (YW - .10, ZW + .175)]
    for s in (1, -1):
        c.add(airfoil_plate(ep, 'x', .016, [.05, .04, .1, .1, .03, .05, .05, .03, .15] if midq else .001, M['paint']).move(SP * s, 0, 0))
        # posts of the goal
        c.add(sweep([(SP * s, YW - .693, ZW + .215), (SP * s, YW - .693, ZW - .455)], ellipse(.0085, .0065, 8, 3), up=(0, -1, 0), mat=M['e_tail']))
        if midq:
            for j in range(3):   # slots bleed the tip vortex
                z = ZW + .205 - j * .030
                c.add(sweep([(SP * s, YW - .50, z + .005), (SP * s, YW - .655, z)], [(-.0095, -.006), (.0095, -.006), (.0095, .006), (-.0095, .006)], up=(0, 0, 1), mat=M['gap']))
            c.add(sweep([(SP * s, YW - .22, ZW - .512), (SP * s, YW - .60, ZW - .556)], ellipse(.030, .006, 8), up=(0, 0, 1), mat=M['carbon']))
        if midq:
            c.add(sweep(catmull([(.930 * s, -1.50, .845), (.955 * s, -1.60, .925), (SP * s - .012 * s, -1.72, ZW - .505)], 4), ellipse(.034, .008, 10, 3), up=(1, 0, .3), mat=M['carbon']))
            c.add(box((.925 * s, -1.495, .862), (.050, .10, .018), .008, axis='z', mat=M['dark']))
        # swan necks: rise from the frame, hook over the top of the wing
        nk = [(-.955, .790), (-1.105, 1.250), (-1.225, 1.545), (-1.415, 1.660), (-1.600, 1.640), (-1.735, 1.585), (-1.715, 1.545), (-1.590, 1.572), (-1.440, 1.580), (-1.330, 1.500), (-1.265, 1.250), (-1.235, .790)]
        neck = airfoil_plate(nk, 'x', .020, [.01, .3, .15, .12, .1, .01, .01, .1, .06, .1, .3, .01] if midq else .001, M['carbon'], bevel=.005)
        c.add(neck.rot('y', -3 * s, (0, 0, 1.5)).move(.385 * s, 0, 0))
        if midq:
            for y, z in ((-1.13, 1.12), (-1.17, .98)):   # lightening holes, drawn as dark inserts
                c.add(_fixout(lathe([(0, .0115), (.036, .0115), (.040, .0095), (.040, -.0095), (.036, -.0115), (0, -.0115)], segs(20, 8), 'x', M['gap'])).move(.385 * s + (1.5 - z) * math.tan(math.radians(3)) * s, y, z))
            for y in (-1.02, -1.17):
                bo = bolt((.400 * s + .034 * s, y, .850), (s, 0, 0), .012, .006); c.add(bo)
    # split beam wing: each half is a drift flap
    for s, nm in ((1, 'flapR'), (-1, 'flapL')):
        if midq:
            pv = np.array([.42 * s, -1.640, .925]); c.bone(nm, pv)
        sec = [(.055 * s, -1.610, .905, .20, 12, .09, .06), (.42 * s, -1.625, .915, .21, 13, .09, .06), (.79 * s, -1.640, .905, .19, 11, .09, .06)]
        c.add(wing(sec if s > 0 else sec[::-1], M['paint'], n=12, spanwise=7), bone=nm if midq else 'body')
        if midq:
            c.add(sweep([(.075 * s, -1.812, .950), (.42 * s, -1.836, .966), (.77 * s, -1.832, .944)], ellipse(.004, .005, 6), up=(0, -1, 0), mat=M['e_tail2']), bone=nm)
            c.add(tube([(.405 * s, -1.57, .800), (.41 * s, -1.68, .900)], .012, 8, mat=M['chrome']))

    # ── floor and front aero
    spl = [(0, 2.055), (.55, 2.045), (.93, 1.955), (1.035, 1.80), (1.050, 1.42), (.98, 1.36), (0, 1.36)]
    c.add(prism(spl + [(-x, y) for x, y in spl[-2:0:-1]], 'z', .066, .088, .04, bevel=.006, mat=M['carbon']))
    c.add(prism([(-.56, -1.3), (.56, -1.3), (.60, 1.5), (-.60, 1.5)], 'z', .084, .15, .03, mat=M['carbon']))
    c.add(prism([(.50, .74), (.98, .70), (1.045, .56), (1.050, -.62), (.98, -.70), (.50, -.70)], 'z', .072, .094, .05, bevel=.005, mat=M['carbon']).sym())
    if midq:
        for s in (1, -1):
            c.add(airfoil_plate([(1.93, .075), (1.90, .185), (1.62, .265), (1.40, .235), (1.38, .075)], 'x', .012, .03).move(1.042 * s, 0, 0))
            c.add(airfoil_plate([(.66, .080), (.60, .215), (.28, .165), (-.20, .165), (-.46, .260), (-.60, .245), (-.62, .080)], 'x', .012, .03).move(1.046 * s, 0, 0))
            c.add(sweep([(1.050 * s, .60, .213), (1.050 * s, .28, .166), (1.050 * s, -.20, .166), (1.050 * s, -.46, .259)], ellipse(.0045, .004, 6), up=(0, 0, 1), mat=M['accent']))
            c.add(tube([(.30 * s, 1.80, .24), (.34 * s, 1.985, .092)], .007, 8, mat=M['steel']))
            c.add(tube([(.62 * s, 1.66, .24), (.70 * s, 1.93, .092)], .007, 8, mat=M['steel']))
            # flank blade over the open side bay
            c.add(airfoil_plate([(.50, .30), (.44, .44), (-.36, .50), (-.44, .34)], 'x', .012, .04, M['accent']).rot('y', 0).move(.735 * s, 0, 0))
            for y in (.30, -.22):
                c.add(tube([(.66 * s, y, .40), (.735 * s, y, .40)], .012, 8, mat=M['dark']))
    c.add(diffuser(-1.02, -1.98, .090, .375, .60, 7 if hiq else 3, M['carbon'], hw1=.86, drop=.38))
    for s in (1, -1):
        e = airfoil_plate([(-1.38, .085), (-1.56, .36), (-1.72, .455), (-1.95, .470), (-2.05, .40), (-2.02, .22), (-1.84, .10)], 'x', .015, .03)
        qq = np.clip((e.v[:, 1] + 1.02) / -.96, 0, 1)
        e.v[:, 0] += .612 + .262 * np.clip((qq - .28) / .72, 0, 1) ** 1.3
        c.add(e if s > 0 else e.mirrored())

    c.wheels(dict(x=FX, y=FY, r=FR, w=FW, inner=(.40, FY, .335), style='arrow', rim='fork', pitches=32, fold=dict(x=.20, y=.27, out=.24)),
             dict(x=RX, y=RY, r=RR, w=RW, inner=(.36, RY, .37), style='arrow', rim='fork', pitches=34, damper=.14, fold=dict(x=.20, y=.28, out=.26)))
    c.meta.update(size=[2.12, 1.76, 4.28], nozzles=nz, tail=[[-SP, -2.22, 1.40], [SP, -2.22, 1.40]], head=[[-.8, 1.7, .44], [.8, 1.7, .44]],
                  wing=dict(brake=40, boost=-9), flap=dict(drift=34), gravLift=.11)
    return c


if __name__ == '__main__':
    import studio, sys, time
    t = time.time()
    K.set_quality(.5 if 'fast' in sys.argv else 1)
    c = build()
    m = c.whole()
    print('tris', m.ntris, time.time() - t)
    out = '/Users/cnbjbj/orca/projects/afterglow-gp/shots/cars/form/shrike'
    # one sheet per run: Blender does not survive a second scene in the same process
    if 'z' in sys.argv:
        studio.sheet(m, out + '_z.png', ('r34', 'f34', 'top', 'side'), 'zebra', w=960, h=540)
    elif 'd' in sys.argv:
        studio.sheet(m, out + '_d.png', ('r34c', 'f34c', (20, 9, 5.0, 36, (0, 1.0, .5)), (180, 25, 3.8, 40, (0, -1.4, .8))), w=1100, h=700, paint=(.42, .60, .03))
    else:
        studio.sheet(m, out + '_a.png', ('r34', 'f34', 'chase', 'side', 'top', 'rlow'), w=960, h=540, paint=(.42, .60, .03))
