"""MESA NORTE BASALTO: tall rally-raid bruiser. Folded-paper surfacing, hex arches with bolted flares, spare rotor on the tailgate."""
from parts import *
import kernel as K

FY, RY = 1.42, -1.36
FR, RR = .465, .465
FW, RW = .35, .37
FX, RX = .885, .885


def L(name, x, z, **k):
    return dict(name=name, x=x, z=z, **k)


def body_loft():
    S = [2.18, 2.10, 1.98, 1.8, 1.55, 1.28, 1.0, .7, .4, .1, -.2, -.5, -.8, -1.1, -1.4, -1.68, -1.88, -2.0, -2.06]
    sw = lambda a, b=0: [(2.18, a), (1.5, 0), (-1.5, 0), (-2.06, b)]
    lines = [
        L('spine', [(0, 0)], [(2.18, .955), (1.98, 1.03), (1.55, 1.075), (1.0, 1.115), (.4, 1.13), (-1.4, 1.13), (-2.06, 1.12)], dy=sw(.03)),
        L('dome', [(2.18, .27), (1.0, .36), (0, .42), (-2.06, .42)], [(2.18, .95), (1.98, 1.024), (1.55, 1.07), (1.0, 1.11), (.4, 1.125), (-1.4, 1.125), (-2.06, 1.115)], dy=sw(.02), soft=.09),
        L('gutter', [(2.18, .34), (1.0, .44), (0, .52), (-2.06, .52)], [(2.18, .92), (1.98, .985), (1.55, 1.025), (1.0, 1.065), (.4, 1.10), (-1.4, 1.11), (-2.06, 1.10)], dy=sw(.01), soft=.3),
        L('ledge', [(2.18, .60), (1.8, .72), (1.0, .765), (0, .775), (-1.4, .785), (-2.06, .745)], [(2.18, .905), (1.98, .975), (1.55, 1.02), (1.0, 1.045), (.4, 1.06), (-1.4, 1.08), (-2.06, 1.07)], dy=sw(-.05, .03), soft=.10),
        L('brow', [(2.18, .66), (1.8, .795), (1.0, .845), (0, .855), (-1.4, .87), (-2.06, .82)], [(2.18, .845), (1.98, .905), (1.55, .945), (1.0, .965), (.4, .975), (-1.4, .995), (-2.06, .985)], dy=sw(-.09, .05), soft=.10),
        L('waist', [(2.18, .675), (1.8, .815), (1.0, .845), (0, .835), (-1.4, .87), (-2.06, .83)], [(2.18, .74), (1.55, .80), (1.0, .795), (.4, .775), (-.4, .775), (-1.4, .82), (-2.06, .82)], dy=sw(-.10, .05)),
        L('blade', [(2.18, .67), (1.8, .82), (1.0, .885), (0, .895), (-.8, .895), (-1.4, .885), (-2.06, .82)], [(2.18, .64), (1.55, .66), (1.0, .64), (.4, .60), (-.4, .60), (-1.4, .68), (-2.06, .70)], dy=sw(-.10, .05), soft=.07),
        L('sill', [(2.18, .60), (1.8, .75), (1.0, .80), (0, .81), (-1.4, .80), (-2.06, .73)], [(2.18, .52), (1.55, .46), (1.0, .42), (-.8, .42), (-1.4, .47), (-2.06, .56)], dy=sw(-.10, .05), soft=.12),
        L('floor', [(2.18, .5), (1.0, .66), (-1.4, .66), (-2.06, .6)], [(2.18, .49), (1.55, .41), (1.0, .375), (-.8, .375), (-1.4, .42), (-2.06, .52)], dy=sw(-.06, .03)),
        L('bottom', [(0, 0)], [(2.18, .49), (1.55, .41), (1.0, .375), (-.8, .375), (-1.4, .42), (-2.06, .52)], dy=sw(0)),
    ]
    return Loft(lines, S, fillet=(.05, .035), fairing=2)


def cab_loft():
    S = [1.04, .94, .8, .64, .46, .3, .16, 0, -.25, -.55, -.85, -1.15, -1.45, -1.68, -1.84, -1.93]
    lines = [
        L('top', [(0, 0)], [(1.04, 1.10), (.94, 1.165), (.8, 1.255), (.64, 1.36), (.46, 1.475), (.3, 1.565), (.16, 1.605), (0, 1.622), (-.55, 1.625), (-1.15, 1.605), (-1.68, 1.565), (-1.93, 1.535)]),
        L('mid', [(1.04, .34), (.3, .36), (-.55, .36), (-1.93, .34)], [(1.04, 1.098), (.94, 1.162), (.8, 1.25), (.64, 1.353), (.46, 1.467), (.3, 1.556), (.16, 1.597), (0, 1.615), (-.55, 1.62), (-1.15, 1.60), (-1.68, 1.56), (-1.93, 1.53)]),
        L('rail', [(1.04, .66), (.64, .64), (.3, .615), (-.55, .60), (-1.4, .585), (-1.93, .56)], [(1.04, 1.085), (.94, 1.14), (.8, 1.22), (.64, 1.318), (.46, 1.425), (.3, 1.508), (.16, 1.55), (0, 1.57), (-.55, 1.575), (-1.15, 1.56), (-1.68, 1.525), (-1.93, 1.50)], soft=.12),
        L('belt', [(1.04, .72), (.64, .755), (.3, .765), (-.55, .77), (-1.4, .75), (-1.93, .71)], [(1.04, 1.03), (.64, 1.05), (.3, 1.06), (-1.93, 1.075)], soft=.2),
        L('foot', [(1.04, .70), (.3, .75), (-1.93, .70)], [(1.04, .98), (-1.93, 1.0)], soft=.4),
        L('bot', [(0, 0)], [(1.04, .97), (-1.93, .99)]),
    ]
    return Loft(lines, S, fillet=(.02, .055), fairing=1)


def hexarch(y, r, g=.085, low=-.25):
    q = [(-1.03, low), (-1.0, .30), (-.60, .93), (.60, .93), (1.0, .30), (1.03, low)]
    R = r + g
    return [(y + a * R, r + (b if b > 0 else b) * (R if b > 0 else 1)) for a, b in q]


def build():
    c = Car('basalto')
    hiq, midq = hi(), mid()
    bl = body_loft()
    b0 = bl.mesh(M['paint'], ang=14, length=.16)
    cab0 = cab_loft().mesh(M['paint'], ang=15, length=.20)
    q = K.Q
    K.set_quality(q * .4 if q > .5 else q * .7)
    cabin = cab_loft().mesh(M['paint'], ang=15, length=.20)      # coarse copy for the inside
    K.set_quality(q)
    T = dict(arch=1, rear=2, front=3, dlo=8, cock=6, side=5, vent=4)
    b = b0
    skin0 = Skin(b0)
    two = lambda b, k, **kw: cut(cut(b, k, **kw), k.mirrored(), **kw)
    for y, r in ((FY, FR), (RY, RR)):
        b = two(b, prism(hexarch(y, r), 'x', .46, 1.4, .07), mat=M['gap'], tag=T['arch'])
    b = cut(b, boolean(offset(cabin, -.035), halfspace('y', -1.0, 3), 'INTERSECT'), mat=M['interior'], tag=T['cock'])
    b = two(b, prism([(.575, .69), (.80, .69), (.80, .98), (.575, 1.01)], 'y', -2.8, -1.945, .02 if midq else 0), mat=M['gloss'], tag=10)
    if midq:
        # face: one black visor with the lamps in it
        fv = [(-.585, .672), (.585, .672), (.648, .775), (.600, .895), (-.600, .895), (-.648, .775)]
        b = cut(b, prism(fv, 'y', 1.985, 2.8, .025), mat=M['gloss'], tag=T['front'])
        # tailgate recess and corner lamp bays
        b = cut(b, prism([(-.44, .60), (.44, .60), (.50, .74), (.50, 1.3), (-.50, 1.3), (-.50, .74)], 'y', -2.8, -2.005, .04), mat=M['plastic'], tag=T['rear'])
        # hood vents and intake slot
        hv = prism([(.10, 1.50), (.30, 1.46), (.325, 1.14), (.12, 1.16)], 'z', .7, 1.4, .02)
        for k in (hv, hv.mirrored()):
            b, _ = pocket(b, k, .045, M['gap'], T['vent'])
        # flank recess: battery cassette and step
        fr = prism([(.60, .665), (.52, .925), (-.52, .925), (-.62, .80), (-.60, .665)], 'x', .3, 1.4, .03)
        def groove(b, pts, view, closed=False, r=.04, w=.0085, d=.013):
            P, N = skin0.drop(dense2d(pts, .05, closed, r), view)
            return cut(b, groove_cutter(P, N, w, d, closed), mat=M['gap'], tag=20)
        for s in (1, -1):
            v = 'right' if s > 0 else 'left'
            b = groove(b, [(.74, 1.02), (.72, .70), (.66, .45)], v)
            b = groove(b, [(-.30, 1.03), (-.30, .70), (-.36, .45)], v)
            if hiq:
                b = groove(b, [(.66, .455), (-.36, .455)], v)
                b = groove(b, [(.565 * s, 2.08), (.60 * s, 1.5), (.62 * s, 1.06)], 'top')
        # door pulls
        dp = prism(rrect(-.13, .90, .20, .045), 'x', .3, 1.4, .02)
        for k in (dp, dp.mirrored()):
            b, _ = pocket(b, k, .03, M['gap'], T['side'])
    c.add(b)
    if hiq:
        for tag, r, mat in ((T['rear'], .006, M['paint']), (T['front'], .008, M['plastic']), (T['vent'], .005, M['plastic'])):
            for P, N in cut_loops(b, tag):
                if len(P) > 8:
                    P, N = resample(P, .035, True, N)
                    c.add(bead(P, N, r, mat=mat, n=6))

    # ── hex flares, bolted on
    for y, r in ((FY, FR), (RY, RR)):
        h = np.array(hexarch(y, r, .080, -.02))
        path = dense2d(h, .09, False, .11 if midq else 0)
        # painted blister with a hard shoulder, then a black lip that protects the edge
        sec = [(.004, -.10), (.004, .165), (.010, .178), (.032, .176), (.062, .120), (.074, .062), (.066, -.10)]
        lip = [(-.014, -.02), (-.014, .204), (-.004, .216), (.016, .212), (.024, .196), (.012, .170), (.010, -.02)]
        P = np.column_stack([np.full(len(path), .845), path])
        cen = np.array([.9, y, r])
        t, u, sd = K._frames(P[::-1], (1, 0, 0), False)   # section side axis must point away from the wheel
        if (sd * (P[::-1] - cen)).sum() > 0:
            P = P[::-1]
        c.add(sweep(P, sec, up=(1, 0, 0), mat=M['paint']).smooth(24).sym())
        c.add(sweep(P, lip, up=(1, 0, 0), mat=M['plastic']).smooth(24).sym())
        if hiq:
            for i in range(1, len(h)):
                a, b_ = h[i - 1], h[i]
                n2 = unit(np.array([-(b_ - a)[1], (b_ - a)[0]]))
                if n2 @ ((a + b_) / 2 - [y, r]) < 0: n2 = -n2
                for t_ in ((.3, .7) if np.linalg.norm(b_ - a) > .25 else (.5,)):
                    q = a + (b_ - a) * t_ + n2 * .047
                    bo = bolt((.845 + .149, q[0], q[1]), (1, n2[0] * .9, n2[1] * .9), .010, .004)
                    c.add(bo, bo.mirrored())
        # mudflaps
        fl = airfoil_plate([(y - r - .085, .52), (y - r - .085, .15), (y - r - .100, .148), (y - r - .100, .52)], 'x', .34, .003, M['rubber'], bevel=.003).move(.885, 0, 0)
        if y < 0 or midq:
            c.add(fl.sym())

    # ── cab: painted shell, dark visor band, real glass
    shell = cut(cab0, boolean(offset(cabin, -.028), halfspace('y', -1.02, 3), 'INTERSECT'), mat=M['interior'], tag=T['cock'])
    ws = prism([(-.555, .92), (.555, .92), (.535, .36), (-.535, .36)], 'z', .6, 1.9, .05)
    dl = prism([(.735, 1.115), (.31, 1.462), (.18, 1.505), (-.26, 1.505), (-.30, 1.115)], 'x', .30, 1.2, .035)
    dl2 = prism([(-.37, 1.115), (-.37, 1.505), (-.86, 1.49), (-1.02, 1.30), (-1.02, 1.115)], 'x', .30, 1.2, .035)
    rw = prism([(-.42, 1.20), (.42, 1.20), (.40, 1.455), (-.40, 1.455)], 'y', -2.6, -1.70, .04)
    vis = prism([(1.10, 1.02), (.92, 1.09), (.30, 1.535), (.12, 1.545), (-.92, 1.530), (-1.13, 1.32), (-1.13, 1.075)], 'x', .3, 1.2, .03)
    vis2 = prism([(-.75, 1.2), (.75, 1.2), (.60, .30), (-.60, .30)], 'z', .6, 1.9, .03)
    if midq:
        for k in (vis, vis.mirrored(), vis2):
            shell, _ = pocket(shell, k, .006, M['gloss'], 1)
        shell, rg = pocket(shell, rw, .02, M['interior'], T['dlo'])
    glass = []
    for k in (ws, dl, dl.mirrored(), dl2, dl2.mirrored()):
        g = skin_patch(cab0, k)
        g.v -= vertex_normals(g) * .003
        glass.append(g.set(M['glass']))
        shell = cut(shell, k, mat=M['gloss'], tag=T['dlo'])
    if midq:
        rg.v -= vertex_normals(rg) * .002
        glass.append(rg.set(M['glass']))
    shell = boolean(shell, offset(b0, -.02), 'DIFFERENCE')
    c.add(shell.select(~shell._from_b))
    c.add(glass)
    cs = Skin(cab0)
    if hiq:
        for P, N in cut_loops(shell, T['dlo']):
            if len(P) > 8:
                P, N = resample(P, .045, True, N)
                c.add(bead(P, N, .005, mat=M['gloss'], n=6))
    if midq:
        # roof: snorkel scoop, ribs, rails
        rs = []
        for y, w, h0, h1 in ((.02, .20, 1.60, 1.685), (-.03, .215, 1.59, 1.70), (-.35, .21, 1.58, 1.695), (-.8, .19, 1.57, 1.665), (-1.15, .16, 1.55, 1.615)):
            e = ellipse(w, (h1 - h0) / 2, 20, 5)
            rs.append(np.column_stack([e[:, 0], np.full(len(e), y), e[:, 1] + (h0 + h1) / 2]))
        sc = ring_loft(rs, mat=M['paint'], smooth=40)
        sc = cut(sc, prism(ellipse(.182, .030, 20, 5) + [0, 1.652], 'y', .3, -.20, .002, taper=.85), mat=M['gap'], tag=1)
        c.add(sc)
        for x in (-.06, .06):
            c.add(box((x, -.06, 1.652), (.008, .10, .062), .002, mat=M['paint']))
        for s in (1, -1):
            P = np.array([cs.hit((.50 * s, y, 3), (0, 0, -1))[0] for y in np.linspace(.10, -1.60, 9)]) + [0, 0, .045]
            P[0, 2] -= .040; P[-1, 2] -= .040
            c.add(tube(P, .013, 10, mat=M['dark']))
            # roof light pods over the screen
        lbx = box((0, .235, 1.640), (.90, .085, .062), .02, axis='x', mat=M['plastic'])
        c.add(lbx)
        for x in (-.345, -.205, .205, .345):
            c.add(box((x, .281, 1.640), (.115, .012, .042), .008, axis='y', mat=M['chrome']))
            c.add(box((x, .288, 1.640), (.088, .008, .026), .008, axis='y', mat=M['e_head']))

    # ── interior
    if midq:
        hip = (0, -.18, .72)
        pb, ph, pv = pilot(hip, 14, 1.0)
        c.add(pb); c.bone('head', pv); c.add(ph, bone='head')
        c.add(seat((0, -.23, .72), 14, 1.0))
        c.add(box((0, .66, 1.09), (1.2, .22, .12), .03, mat=M['interior']))
        c.add(box((0, .545, 1.135), (.52, .012, .07), .004, axis='y', mat=M['e_hud']).rot('x', -20, (0, .545, 1.135)))
        for s in (1, -1):
            c.add(tube(catmull([(s * .62, -.70, 1.0), (s * .55, -.66, 1.44), (0, -.64, 1.54)], 6), .022, 8, mat=M['accent']))
            c.add(tube([(s * .56, -.68, 1.42), (-s * .52, -.76, .98)], .016, 8, mat=M['accent']))
            c.add(pod((.96 * s, .62, 1.20), s, .15, .10, .08, stalk=(.74 * s, .58, 1.10), mat=M['plastic']))

    # ── face
    if midq:
        for s in (1, -1):
            # hex lamps: light frame, chrome bowl, projector. Same hexagon as the arches
            for i, (x, R, yy) in enumerate(((.302, .094, 2.105), (.502, .094, 2.075))):
                a = np.radians(np.arange(6) * 60)
                hx = lambda r, y: np.stack([r * np.cos(a), np.full(6, y), r * np.sin(a)], -1)
                p_ = np.array([x * s, yy, .782])
                c.add(tube(dense2d(hx(R * .97, 0)[:, [0, 2]], .05, True, .012)[:, [0, 0, 1]] * [1, 0, 1] + p_, .0068, 8, True, M['e_drl']))
                bw = ring_loft([hx(R * .86, .004), hx(R * .80, -.004), hx(R * .52, -.055), hx(R * .30, -.062)], closed=True, caps=False, mat=M['chrome'], smooth=20)
                if (bw.face_normals()[:, 1]).sum() < 0: bw.flip()
                c.add(bw.move(*p_))
                c.add(ring_loft([hx(R * 1.12, -.070), hx(R * 1.12, -.010), hx(R * 1.06, .000), hx(R * .88, .000), hx(R * .85, -.010)], mat=M['plastic'], caps=False, smooth=20).move(*p_))
                c.add(lathe([(0, .000), (.020, -.002), (.033, -.014), (.036, -.060)], segs(24, 8), 'y', M['e_head'], angle=50).move(*p_) if False else box(p_ + [0, -.045, 0], (.062, .05, .062), .020, axis='y', mat=M['e_head']))
        for z in (.722, .762, .802, .842):   # slats between the lamps
            c.add(box((0, 2.095, z), (.372, .040, .017), .006, axis='x', mat=M['plastic']))
        c.add(box((0, 2.055, .782), (1.20, .02, .20), .003, axis='y', mat=M['grille']))
        c.add(box((0, 2.118, .782), (.115, .016, .036), .010, axis='y', mat=M['accent']))
        # skid plate, bull bar, hooks
    sk = [(0, 2.34), (.40, 2.32), (.60, 2.18), (.66, 1.95), (0, 1.95)]
    c.add(ring_loft([[(-.62, 2.02, .64), (.62, 2.02, .64), (.62, 2.02, .50), (-.62, 2.02, .50)], [(-.62, 2.26, .645), (.62, 2.26, .645), (.60, 2.24, .52), (-.60, 2.24, .52)], [(-.56, 2.31, .63), (.56, 2.31, .63), (.54, 2.29, .54), (-.54, 2.29, .54)]], mat=M['plastic'], smooth=20))
    if midq:   # moulded ribs and vent slots in the bumper
        for i in range(-4, 5):
            if i in (-3, 3): continue
            c.add(box((i * .118, 2.292, .583), (.030, .035, .062), .008, axis='y', mat=M['plastic']))
        for s in (1, -1):
            c.add(box((.545 * s, 2.262, .590), (.090, .05, .050), .012, axis='y', mat=M['e_drl']))
    c.add(ring_loft([[(-.52, 2.27, .555), (.52, 2.27, .555), (.52, 2.265, .53), (-.52, 2.265, .53)], [(-.44, 1.98, .345), (.44, 1.98, .345), (.44, 1.98, .325), (-.44, 1.98, .325)], [(-.40, 1.3, .335), (.40, 1.3, .335), (.40, 1.3, .315), (-.40, 1.3, .315)]], mat=M['steel'], smooth=20))
    if midq:
        for s in (1, -1):
            c.add(tube(catmull([(.30 * s, 2.29, .60), (.30 * s, 2.40, .60), (.30 * s, 2.41, .565), (.30 * s, 2.30, .555)], 5), .012, 8, mat=M['steel']))
            c.add(tube(catmull([(.56 * s, 2.24, .60), (.50 * s, 2.32, .74), (.36 * s, 2.33, .79), (0, 2.34, .80)], 6), .017, 10, mat=M['dark']))
            for i in range(4 if hiq else 2):
                y = 1.42 - i * .075 * (1 if hiq else 2)
                P = np.array([skin0.hit((x, y, 3), (0, 0, -1))[0] for x in (.115, .21, .305)])
                m = sweep(P - [0, 0, .010], [(-.030, -.012), (-.026, -.016), (.030, .010), (.026, .014)], up=(0, 0, 1), mat=M['plastic'])
                c.add(m if s > 0 else m.mirrored())
            # rock slider and step
            c.add(tube(catmull([(.80 * s, .78, .43), (.93 * s, .70, .40), (.955 * s, .2, .395), (.955 * s, -.42, .395), (.80 * s, -.58, .43)], 5), .026, 10, mat=M['dark']))
            for y in (.45, .1, -.25):
                c.add(tube([(.955 * s, y, .395), (.78 * s, y, .42)], .015, 8, mat=M['dark']))
    # underbody
    c.add(box((0, -.05, .385), (1.30, 2.5, .09), .04, mat=M['carbonsat']))
    if midq:
        c.add(box((0, FY, .47), (.44, .34, .20), .05, mat=M['dark']))
        c.add(box((0, RY, .49), (.44, .34, .20), .05, mat=M['dark']))

    # ── tail
    c.add(ring_loft([[(-.66, -1.98, .66), (.66, -1.98, .66), (.66, -1.98, .50), (-.66, -1.98, .50)], [(-.66, -2.14, .655), (.66, -2.14, .655), (.64, -2.13, .53), (-.64, -2.13, .53)], [(-.60, -2.19, .64), (.60, -2.19, .64), (.58, -2.175, .545), (-.58, -2.175, .545)]], mat=M['plastic'], smooth=20))
    if midq:
        for i in range(-3, 4):
            c.add(box((i * .085, -2.180, .592), (.024, .03, .066), .008, axis='y', mat=M['plastic']))
        c.add(box((0, -2.186, .640), (.62, .018, .012), .004, axis='x', mat=M['accent']))
    c.add(ring_loft([[(-.50, -2.15, .55), (.50, -2.15, .55), (.50, -2.145, .53), (-.50, -2.145, .53)], [(-.44, -1.80, .37), (.44, -1.80, .37), (.44, -1.80, .35), (-.44, -1.80, .35)], [(-.44, -1.2, .35), (.44, -1.2, .35), (.44, -1.2, .33), (-.44, -1.2, .33)]], mat=M['steel'], smooth=20))
    nz = []
    for i, s in enumerate((1, -1)):
        R = .098
        n = nozzle(R, .22, 12)
        p = np.array([.44 * s, -2.235, .745])
        c.add(n['body'].move(*p)); c.bone(f'petal{i}', p)
        if n['petals']:
            c.add(n['petals'].move(*p), bone=f'petal{i}')
        nz.append(dict(p=p.tolist(), r=R, bone=f'petal{i}'))
        if midq:
            c.add(box((.44 * s, -2.06, .745), (.25, .16, .25), .05, axis='y', mat=M['dark']))
        # pixel lamps: 2 x 4 blocks a side
        for j in range(4):
            for k in range(2):
                x, z = .640 + .088 * k, .735 + .073 * j
                if j == 3 and k == 1: pass
                c.add(box((x * s, -1.985 + .012 * k, z), (.070, .035, .055), .010, axis='y', mat=M['e_tail'] if (j + k) % 2 == 0 else M['e_brake']))
        # D-pillar light blade up to the roof
        c.add(sweep([(.735 * s, -1.945, 1.10), (.655 * s, -1.945, 1.30), (.585 * s, -1.930, 1.475)], ellipse(.012, .008, 8, 4), up=(0, -1, 0), mat=M['e_tail']))
        if midq:
            c.add(tube(catmull([(.30 * s, -2.17, .60), (.30 * s, -2.28, .60), (.30 * s, -2.29, .565), (.30 * s, -2.18, .56)], 5), .012, 8, mat=M['steel']))
    # carrier plate and spare rotor
    # A ringed disc that reaches just inside the rim, so no bodywork shows through the hub. (Tag 99 keeps it whole: the
    # hidden-face pass in build.py samples face centres and would drop the parts centred behind the hub.)
    from parts import _fixout
    c.add(_fixout(lathe([(0, .038), (.07, .038), (.12, .038), (.125, .044), (.165, .044), (.17, .038), (.225, .038), (.27, .030), (.27, -.20)],
                        segs(30, 12), 'x', M['plastic'], tag=99, angle=30)).rot('z', -90).move(0, -2.135 + .078, 1.045))
    q = K.Q
    K.set_quality(q * .62 if q > .5 else q * .8)
    sp = wheel(.385, .20, None, 'block', 26, 'none')
    K.set_quality(q)
    m = sp['spin'].rot('z', -90).move(0, -2.135, 1.045)
    m.mat[m.mat == M['e_tread']] = M['gap']      # the spare never lights up
    c.add(m)
    if midq:
        c.add(_hub().move(0, -2.135, 1.045))

    # ── roof airbrake
    piv = np.array([0, -1.70, 1.60])
    c.bone('wing', piv)
    ws_ = [(-.60, -1.70, 1.565, .34, -1, .09, .03), (-.3, -1.68, 1.605, .37, 0, .09, .03), (0, -1.67, 1.615, .38, 0, .09, .03), (.3, -1.68, 1.605, .37, 0, .09, .03), (.60, -1.70, 1.565, .34, -1, .09, .03)]
    c.add(wing(ws_, M['paint'], n=12, spanwise=9), bone='wing')
    if midq:
        for s in (1, -1):
            c.add(airfoil_plate([(-1.62, 1.50), (-1.70, 1.62), (-2.08, 1.625), (-2.06, 1.52), (-1.9, 1.47)], 'x', .014, .03, M['carbonsat']).move(.605 * s, 0, 0))
        c.add(sweep([(-.26, -2.052, 1.612), (0, -2.056, 1.616), (.26, -2.052, 1.612)], ellipse(.006, .006, 6), up=(0, -1, 0), mat=M['e_brake']), bone='wing')
        # whip aerials
        for s in (1,):
            c.add(tube(catmull([(-.50, -1.30, 1.58), (-.505, -1.42, 1.80), (-.51, -1.62, 2.02)], 5), .004, 6, mat=M['dark'], scale=np.linspace(1, .5, 11)))

    c.wheels(dict(x=FX, y=FY, r=FR, w=FW, ri=.285, inner=(.26, FY, .50), style='block', rim='block', pitches=24, arm_r=.017, arm_dy=.20, arm_dz=.10, damper=.24, fold=dict(x=.13, y=.36, out=.24)),
             dict(x=RX, y=RY, r=RR, w=RW, ri=.285, inner=(.26, RY, .50), style='block', rim='block', pitches=24, arm_r=.017, arm_dy=.20, arm_dz=.10, damper=.24, fold=dict(x=.13, y=.36, out=.24)))
    c.meta.update(size=[2.16, 1.68, 4.6], nozzles=nz, tail=[[-.70, -2.02, .90], [.70, -2.02, .90]], head=[[-.45, 2.1, .78], [.45, 2.1, .78]],
                  wing=dict(brake=56, boost=8), flap=dict(drift=0), gravLift=.13)
    return c


def _hub():
    from parts import _fixout, _star
    m = _fixout(lathe([(0, .012), (.030, .012), (.034, .022), (.046, .022), (.058, .0), (.058, -.09), (0, -.09)], segs(24, 8), 'x', M['dark']))
    m = join(m, _fixout(lathe([(0, .0135), (.028, .0135), (.029, .0), (0, .0)], segs(20, 8), 'x', M['accent'])))
    pl = prism(_star(.255, .075, 3), 'x', -.05, -.015, .02, mat=M['dark'], bevel=.004)
    return join(m, pl).rot('z', -90)


if __name__ == '__main__':
    import studio, sys, time
    t = time.time()
    c = build()
    m = c.whole()
    print('tris', m.ntris, time.time() - t)
    out = '/Users/cnbjbj/orca/projects/afterglow-gp/shots/cars/form/basalto'
    studio.sheet(m, out + '_a.png', ('r34', 'f34', 'chase', 'side', 'top', 'rlow'), w=960, h=540, paint=(.55, .09, .015))
