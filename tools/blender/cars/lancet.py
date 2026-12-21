"""KESSIG LANCET: needle fuselage, exposed wheels on long arms, canards, canted twin tails and a single big thruster."""
from parts import *
import kernel as K

FY, RY = 1.62, -1.42
FR, RR = .345, .395
FW, RW = .27, .40
FX, RX = .845, .815


def L(name, x, z, **k):
    return dict(name=name, x=x, z=z, **k)


def fuselage():
    S = [2.72, 2.5, 2.25, 1.95, 1.65, 1.35, 1.08, .82, .55, .28, 0, -.28, -.56, -.84, -1.12, -1.42, -1.72, -2.0, -2.22, -2.36]
    lines = [
        L('spine', [(0, 0)], [(2.72, .325), (2.25, .385), (1.65, .455), (1.08, .53), (.55, .60), (0, .66), (-.56, .70), (-1.12, .705), (-1.72, .69), (-2.36, .665)]),
        L('deck', [(2.72, .022), (2.25, .06), (1.65, .10), (1.08, .15), (.55, .20), (0, .22), (-.56, .22), (-1.12, .19), (-1.72, .165), (-2.36, .15)],
          [(2.72, .322), (2.25, .38), (1.65, .447), (1.08, .52), (.55, .59), (0, .65), (-.56, .688), (-1.12, .692), (-1.72, .676), (-2.36, .652)]),
        L('edge', [(2.72, .040), (2.25, .105), (1.65, .17), (1.08, .245), (.55, .315), (0, .345), (-.56, .33), (-1.12, .275), (-1.72, .245), (-2.36, .225)],
          [(2.72, .312), (2.25, .355), (1.65, .408), (1.08, .468), (.55, .53), (0, .58), (-.56, .615), (-1.12, .62), (-1.72, .612), (-2.36, .60)],
          soft=[(2.72, .5), (2.0, .16), (.6, .10), (-.6, .3), (-1.6, .5), (-2.36, .6)]),
        L('flank', [(2.72, .040), (2.25, .098), (1.65, .152), (1.08, .218), (.55, .285), (0, .325), (-.56, .325), (-1.12, .28), (-1.72, .255), (-2.36, .235)],
          [(2.72, .295), (2.25, .31), (1.65, .33), (1.08, .36), (.55, .38), (0, .40), (-.56, .42), (-1.12, .45), (-1.72, .47), (-2.36, .48)]),
        L('chine', [(2.72, .034), (2.25, .078), (1.65, .115), (1.08, .165), (.55, .23), (0, .28), (-.56, .30), (-1.12, .265), (-1.72, .22), (-2.36, .195)],
          [(2.72, .278), (2.25, .262), (1.65, .235), (1.08, .20), (.55, .17), (0, .15), (-.56, .15), (-1.12, .18), (-1.72, .28), (-2.36, .36)], soft=[(2.72, .5), (1.6, .25), (-.5, .3), (-2.36, .6)]),
        L('belly', [(0, 0)], [(2.72, .272), (2.25, .248), (1.65, .215), (1.08, .175), (.55, .14), (0, .12), (-.56, .12), (-1.12, .155), (-1.72, .245), (-2.36, .325)]),
    ]
    return Loft(lines, S, fillet=(.018, .02))


def pods():
    """Side pods: undercut inlets that sweep down and in, so the rear tyres stand clear."""
    S = [.62, .50, .32, .12, -.1, -.32, -.54, -.76, -.98, -1.2, -1.42, -1.62]
    def f(t, *k):
        return k
    lines = [
        L('top', [(0, 0)], [(.62, .575), (.32, .61), (-.1, .615), (-.54, .565), (-.98, .46), (-1.42, .36), (-1.62, .33)]),
        L('t1', [(.62, .40), (.12, .43), (-.54, .40), (-1.2, .28), (-1.62, .20)], [(.62, .58), (.32, .615), (-.1, .618), (-.54, .565), (-.98, .455), (-1.42, .352), (-1.62, .322)]),
        L('t2', [(.62, .66), (.32, .69), (-.1, .67), (-.54, .59), (-.98, .455), (-1.42, .34), (-1.62, .28)], [(.62, .562), (.32, .592), (-.1, .59), (-.54, .53), (-.98, .418), (-1.42, .325), (-1.62, .298)],
          soft=[(.62, .22), (0, .2), (-1, .45), (-1.62, .6)]),
        L('s1', [(.62, .705), (.32, .735), (-.1, .705), (-.54, .61), (-.98, .465), (-1.42, .345), (-1.62, .285)], [(.62, .49), (.32, .50), (-.1, .48), (-.54, .42), (-.98, .33), (-1.42, .26), (-1.62, .245)]),
        L('s2', [(.62, .655), (.32, .665), (-.1, .60), (-.54, .50), (-.98, .39), (-1.42, .30), (-1.62, .25)], [(.62, .405), (.32, .37), (-.1, .30), (-.54, .24), (-.98, .195), (-1.42, .18), (-1.62, .18)], soft=.35),
        L('u1', [(.62, .45), (0, .42), (-1, .30), (-1.62, .18)], [(.62, .375), (.32, .32), (-.1, .23), (-.54, .17), (-1.62, .15)]),
        L('bot', [(0, 0)], [(.62, .365), (.32, .30), (-.1, .21), (-.54, .15), (-1.62, .14)]),
    ]
    return Loft(lines, S, fillet=(.035, .02))


def canopy():
    S = [1.24, 1.08, .9, .7, .48, .26, .04, -.18, -.42, -.68, -.95, -1.25, -1.55, -1.85]
    lines = [
        L('top', [(0, 0)], [(1.24, .49), (1.08, .565), (.9, .665), (.7, .77), (.48, .865), (.26, .93), (.04, .965), (-.18, .972), (-.42, .955), (-.68, .915), (-.95, .865), (-1.25, .81), (-1.55, .765), (-1.85, .73)]),
        L('c1', [(1.24, .06), (.7, .13), (.26, .165), (-.18, .165), (-.68, .125), (-1.25, .075), (-1.85, .035)],
          [(1.24, .487), (1.08, .558), (.9, .655), (.7, .755), (.48, .845), (.26, .908), (.04, .942), (-.18, .948), (-.42, .93), (-.68, .89), (-.95, .84), (-1.25, .787), (-1.55, .745), (-1.85, .715)]),
        L('c2', [(1.24, .125), (.9, .195), (.48, .265), (.04, .285), (-.42, .25), (-.95, .165), (-1.85, .06)],
          [(1.24, .47), (1.08, .525), (.9, .60), (.7, .68), (.48, .75), (.26, .80), (.04, .828), (-.18, .835), (-.42, .82), (-.68, .785), (-.95, .75), (-1.25, .715), (-1.55, .69), (-1.85, .675)]),
        L('c3', [(1.24, .16), (.9, .235), (.48, .31), (.04, .335), (-.42, .30), (-.95, .20), (-1.85, .07)],
          [(1.24, .43), (.9, .50), (.48, .575), (.04, .63), (-.42, .655), (-.95, .655), (-1.85, .63)]),
        L('bot', [(0, 0)], [(1.24, .39), (.48, .50), (-.42, .58), (-1.85, .58)]),
    ]
    return Loft(lines, S, fillet=(.02, .015))


def build():
    c = Car('lancet')
    hiq, midq = hi(), mid()
    fl = fuselage()
    f0 = fl.mesh(M['paint'], ang=12, length=.11)
    p0 = pods().mesh(M['paint'], ang=13, length=.11)
    b0 = boolean(f0, p0, 'UNION')
    can0 = canopy().mesh(M['glass'], ang=11, length=.12)
    T = dict(cock=6, mouth=3, rear=2, vent=4, nose=7, side=5)
    b = b0
    skin0 = Skin(b0)
    two = lambda b, k, **kw: cut(cut(b, k, **kw), k.mirrored(), **kw)

    b = cut(b, boolean(offset(can0, -.018), halfspace('y', -.40, 3), 'INTERSECT'), mat=M['interior'], tag=T['cock'])
    if midq:
        # pod mouths
        mk = prism([(.345, .435), (.350, .565), (.625, .555), (.675, .49), (.625, .425), (.45, .40)], 'y', .20, .9, .030, taper=1.0)
        b = two(b, mk, mat=M['gap'], tag=T['mouth'])
        for s in (1, -1):
            c.add(box((.52 * s, .22, .49), (.36, .01, .20), .003, axis='y', mat=M['grille']))
            c.add(sweep([(.335 * s, .56, .502), (.50 * s, .575, .508), (.672 * s, .56, .488)], ellipse(.035, .005, 10), up=(0, 0, 1), mat=M['carbon']))
        # pod gills on the falling shoulder: these face the chase camera
        for i in range(5 if hiq else 3):
            y = -.30 - i * (.115 if hiq else .20)
            w = .56 - .055 * i * (1 if hiq else 1.7)
            gk = prism([(.375, y), (w, y - .045), (w - .008, y - .085), (.375, y - .045)], 'z', .2, 1.0, .010)
            b, _ = pocket(b, gk, .045, M['gap'], T['vent'], floor=M['e_nozzle'])
            b, _ = pocket(b, gk.mirrored(), .045, M['gap'], T['vent'], floor=M['e_nozzle'])
        # tail end
        b = cut(b, prism(ellipse(.185, .118, 28, 2.6) + [0, .503], 'y', -2.6, -2.22, .002), mat=M['gap'], tag=T['rear'])
        def groove(b, pts, view, closed=False, r=.05, w=.0065, d=.010):
            P, N = skin0.drop(dense2d(pts, .045, closed, r), view)
            return cut(b, groove_cutter(P, N, w, d, closed), mat=M['gap'], tag=20)
        b = groove(b, [(-.16, 1.86), (0, 1.90), (.16, 1.86)], 'top')
        for s in (1, -1):
            v = 'right' if s > 0 else 'left'
            if hiq:
                b = groove(b, [(1.855, .41), (1.80, .235)], v)
                b = groove(b, [(1.28, .455), (1.20, .30), (1.18, .20)], v)
                b = groove(b, [(.345 * s, -.62), (.32 * s, -1.0), (.262 * s, -1.4), (.235 * s, -2.32)], 'top')
                b = groove(b, [(.36 * s, .30), (.66 * s, .30)], 'top')
    # bottom is covered by the plank
    c.add(b)
    if hiq:
        for tag, r, mat in ((T['mouth'], .008, M['accent']), (T['rear'], .005, M['paint'])):
            for P, N in cut_loops(b, tag):
                if len(P) > 8:
                    P, N = resample(P, .035, True, N)
                    c.add(bead(P, N, r, mat=mat, n=6))

    # ── canopy
    glass = boolean(can0, halfspace('y', -.38, 3), 'INTERSECT')
    glass = boolean(glass, offset(b0, -.004), 'DIFFERENCE')
    glass = glass.select((~glass._from_b) & (unit(glass.face_normals())[:, 1] > -.985))
    c.add(glass.set(M['glass']))
    co = offset(can0, .006)
    cover = boolean(co, halfspace('y', -3, -.40), 'INTERSECT')
    cover.mat[:] = M['paint']
    c.add(cover)
    c.add(boolean(offset(can0, .010), halfspace('y', -.42, -.365), 'INTERSECT').set(M['carbon']))
    if midq:
        sp = prism([(-.016, 1.3), (.016, 1.3), (.022, -.4), (-.022, -.4)], 'z', .3, 1.4, .001)
        c.add(boolean(offset(can0, .005), sp, 'INTERSECT').set(M['gloss']))
        trim = boolean(boolean(offset(can0, .005), offset(b0, .013), 'INTERSECT'), halfspace('y', -.39, 3), 'INTERSECT')
        c.add(trim.set(M['gloss']))
        # airbox
        rs = []
        for y, w, h0, h1 in ((-.22, .085, .955, 1.065), (-.27, .095, .94, 1.078), (-.5, .092, .90, 1.075), (-.85, .062, .82, 1.02), (-1.2, .034, .74, .93), (-1.6, .016, .70, .82)):
            e = ellipse(w, (h1 - h0) / 2, 18, 2.8)
            rs.append(np.column_stack([e[:, 0], np.full(len(e), y), e[:, 1] + (h0 + h1) / 2]))
        ab = ring_loft(rs, mat=M['paint'], smooth=50)
        ab = cut(ab, prism(ellipse(.074, .046, 20, 2.8) + [0, 1.012], 'y', -.1, -.48, .002, taper=.8), mat=M['gap'], tag=1)
        c.add(ab)
        c.add(box((0, -.30, 1.012), (.006, .10, .09), .002, mat=M['paint']))

    # ── interior
    if midq:
        hip = (0, -.08, .235)
        pb, ph, pv = pilot(hip, 27, .92)
        c.add(pb); c.bone('head', pv); c.add(ph, bone='head')
        c.add(seat((0, -.13, .235), 27, .92))
        c.add(box((0, .62, .50), (.34, .12, .05), .02, mat=M['interior']))
        c.add(box((0, .555, .525), (.22, .012, .045), .004, axis='y', mat=M['e_hud']).rot('x', -25, (0, .555, .525)))

    # ── nose: canards that move with the drift, plus a fixed lower plane
    lw = [(-.93, 2.02, .105, .20, 4, .07, .05), (-.6, 2.16, .095, .27, 5, .07, .05), (-.25, 2.36, .125, .30, 5, .07, .05), (0, 2.46, .15, .30, 4, .07, .04), (.25, 2.36, .125, .30, 5, .07, .05), (.6, 2.16, .095, .27, 5, .07, .05), (.93, 2.02, .105, .20, 4, .07, .05)]
    c.add(wing(lw, M['carbon'], n=12, spanwise=17))
    if midq:
        for s in (1, -1):
            c.add(airfoil_plate([(2.42, .14), (2.44, .29), (2.24, .30), (2.18, .115)], 'x', .012, .015, M['carbon']).move(.055 * s, 0, 0))
    for s, nm in ((1, 'flapR'), (-1, 'flapL')):
        pv = np.array([.16 * s, 2.02, .335])
        if midq:
            c.bone(nm, pv)
        up = [(.10 * s, 2.16, .345, .30, 6, .06, .03), (.35 * s, 2.02, .318, .27, 8, .06, .03), (.62 * s, 1.87, .285, .22, 9, .06, .03), (.90 * s, 1.72, .262, .155, 8, .06, .03)]
        if s < 0:
            up = up[::-1]
        w = wing(up, M['paint'], n=12, spanwise=9)
        ep = airfoil_plate([(2.06, .085), (1.98, .24), (1.74, .335), (1.50, .325), (1.52, .20), (1.72, .085)], 'x', .012, .03, M['accent']).move(.925 * s, 0, 0)
        c.add(w, bone=nm if midq else 'body')
        c.add(ep)
        if midq:
            c.add(sweep([(.934 * s, 1.95, .245), (.934 * s, 1.74, .322), (.934 * s, 1.52, .318)], ellipse(.004, .005, 6), up=(s, 0, 0), mat=M['e_drl']))
            # lamps set into the nose flanks
            P, N = skin0.drop(np.column_stack([np.linspace(2.30, 1.98, 8), np.linspace(.335, .352, 8)]), 'right' if s > 0 else 'left')
            c.add(strip(P + N * .001, N, .016, .006, M['e_head'], housing=.010))
            c.add(pod((.40 * s, .62, .78), s, .15, .055, .042, stalk=(.225 * s, .56, .70)))

    # ── floor
    c.add(prism([(.14, 1.15), (.30, .86), (.70, .66), (.80, .46), (.78, -.55), (.56, -.98), (.47, -1.45), (-.47, -1.45), (-.56, -.98), (-.78, -.55), (-.80, .46), (-.70, .66), (-.30, .86), (-.14, 1.15)], 'z', .070, .092, .06, bevel=.005, mat=M['carbon']))
    if midq:
        for s in (1, -1):
            c.add(airfoil_plate([(.58, .09), (.50, .20), (.0, .155), (-.40, .16), (-.62, .225), (-.70, .09)], 'x', .010, .02).move(.785 * s, 0, 0))
            c.add(sweep([(.792 * s, .47, .197), (.792 * s, 0, .158), (.792 * s, -.38, .163), (.792 * s, -.60, .222)], ellipse(.004, .004, 6), up=(0, 0, 1), mat=M['accent']))
            for i, y in enumerate((.92, .84, .76)):   # bargeboards
                c.add(airfoil_plate([(y, .10), (y - .02, .30 - .03 * i), (y - .11, .33 - .03 * i), (y - .13, .10)], 'x', .007, .015).rot('z', 18 * s, (0, y, 0)).move((.33 + .075 * i) * s, 0, 0))

    # ── tail: canted fins, linking wing, one big burner
    fins = []
    for s in (1, -1):
        r0 = np.array([.20 * s, 0, .60]); r1 = np.array([.70 * s, 0, 1.085])
        secs = []
        for t in np.linspace(0, 1, 7 if hiq else 4):
            le = -1.28 - .62 * t - .10 * t * t
            ch = .92 - .52 * t
            x = r0[0] + (r1[0] - r0[0]) * (t ** 1.12)
            z = r0[2] + (r1[2] - r0[2]) * t
            a = airfoil(1, .075 - .02 * t, 0, 14)
            nd = unit(np.array([r1[2] - r0[2], 0, -(r1[0] - r0[0]) * 1.0]) * [1, 0, 1])
            nd = unit(np.array([(r1[2] - r0[2]) * s, 0, -abs(r1[0] - r0[0])]))
            secs.append(np.array([x, 0, z]) + np.stack([a[:, 1] * ch * nd[0], le - a[:, 0] * ch, a[:, 1] * ch * nd[2]], -1))
        c.add(ring_loft(secs, mat=M['paint'], smooth=50))
        te = np.array([[r0[0] + (r1[0] - r0[0]) * (t ** 1.12), -1.28 - .62 * t - .10 * t * t - (.92 - .52 * t) - .004, r0[2] + (r1[2] - r0[2]) * t] for t in np.linspace(.10, .985, 9)])
        c.add(sweep(te, ellipse(.0075, .006, 8, 3), up=(0, -1, 0), mat=M['e_tail']))
        if midq:   # tip fence
            tip = np.array([.70 * s, -2.10, 1.085])
            c.add(airfoil_plate([(-1.90, 1.055), (-2.02, 1.125), (-2.44, 1.165), (-2.50, 1.13), (-2.42, 1.0), (-2.1, 1.02)], 'x', .012, .02, M['accent']).move(.70 * s, 0, 0))
    piv = np.array([0, -2.06, .955])
    c.bone('wing', piv)
    ws = [(-.575, -2.07, .955, .27, 8, .09, .05), (-.3, -2.05, .955, .285, 9, .09, .05), (0, -2.04, .955, .29, 9, .09, .05), (.3, -2.05, .955, .285, 9, .09, .05), (.575, -2.07, .955, .27, 8, .09, .05)]
    c.add(wing(ws, M['carbon'], n=12, spanwise=9), bone='wing')
    if midq:
        c.add(sweep([(-.50, -2.345, .996), (0, -2.33, 1.002), (.50, -2.345, .996)], ellipse(.0045, .006, 6), up=(0, -1, 0), mat=M['e_brake']), bone='wing')
    R = .152
    n = nozzle(R, .30, 16)
    p = np.array([0, -2.44, .503])
    c.add(n['body'].move(*p)); c.bone('petal0', p)
    if n['petals']:
        c.add(n['petals'].move(*p), bone='petal0')
    S = segs(64, 14)
    th = np.linspace(0, 2 * np.pi, S, endpoint=False)
    c.add(tube(np.stack([.195 * np.cos(th), np.full(S, -2.375), .195 * np.sin(th) + .503], -1), .0095, 8, True, M['e_tail']))
    if midq:
        bz = lathe([(R * 1.12, .10), (R * 1.14, .0), (.182, -.006), (.206, -.004), (.214, .05), (.205, .16)], S, 'y', M['gloss'], angle=30)
        if bz.face_normals()[:, 1].sum() > 0: bz.flip()
        c.add(bz.move(0, -2.365, .503))
        c.add(tube(np.stack([.176 * np.cos(th), np.full(S, -2.374), .176 * np.sin(th) + .503], -1), .006, 8, True, M['e_brake']))
        for s in (1, -1):   # vernier jets
            v = nozzle(.045, .10, 8)
            c.add(v['body'].move(.285 * s, -2.20, .40))
            c.add(tube([(.285 * s, -1.70, .395), (.285 * s, -2.16, .40)], .050, 12, mat=M['carbon'], scale=[.5, 1]))
        # crash structure and rain light
        c.add(box((0, -2.40, .285), (.12, .30, .055), .02, axis='y', mat=M['carbon']))
        c.add(box((0, -2.555, .285), (.075, .012, .030), .008, axis='y', mat=M['e_brake']))
    c.add(diffuser(-1.42, -2.32, .085, .30, .50, 5 if hiq else 3, M['carbon']))
    for s in (1, -1):
        c.add(airfoil_plate([(-1.46, .08), (-1.66, .30), (-2.20, .36), (-2.36, .33), (-2.32, .13), (-2.1, .08)], 'x', .012, .03).move(.51 * s, 0, 0))

    ph = lambda x, y, z: (x, y, z)
    c.wheels(dict(x=FX, y=FY, r=FR, w=FW, inner=(.13, FY - .02, .335), style='slick', rim='mono', pitches=36, arm_r=.010, arm_dy=.19, arm_dz=.075, damper=.075, fold=dict(x=.06, y=.25, out=.16)),
             dict(x=RX, y=RY, r=RR, w=RW, inner=(.235, RY + .02, .40), style='slick', rim='mono', pitches=38, arm_r=.012, arm_dy=.21, arm_dz=.085, damper=.12, fold=dict(x=.10, y=.30, out=.20)))
    # tyre deflectors: thin blades that shed wake over the open wheels
    if midq:
        for s in (1, -1):
            for (x, y, r, w, a0, a1) in ((FX, FY, FR, FW, 62, 142), (RX, RY, RR, RW, 58, 128)):
                th = np.radians(np.linspace(a0, a1, 14 if hiq else 7))
                P = np.stack([np.full(len(th), x * s), y - (r + .030) * np.cos(th), r + (r + .030) * np.sin(th)], -1)
                N = np.stack([np.zeros(len(th)), -np.cos(th), np.sin(th)], -1)
                hw = w * .5 + .008
                c.add(sweep(P, [(-hw, -.012), (-hw + .010, .003), (hw - .010, .003), (hw, -.012), (hw - .004, -.014), (hw - .014, -.004), (-hw + .014, -.004), (-hw + .004, -.014)], up=N, scale=np.stack([np.interp(np.linspace(0, 1, len(th)), [0, .15, .85, 1], [.86, 1, 1, .8]), np.ones(len(th))], -1), mat=M['paint'] if r == RR else M['carbon']))
                q = np.array([x * s - s * (w * .5 + .002), y, r])
                top = P[len(P) // 2] + np.array([-s * (hw - .01), 0, -.004])
                c.add(arm(q + [-.02 * s, 0, .06], top, .008, 2.4, 8))
    c.meta.update(size=[2.02, 1.12, 5.15], nozzles=[dict(p=p.tolist(), r=R, bone='petal0')], tail=[[-.66, -2.35, 1.02], [.66, -2.35, 1.02]], head=[[-.15, 2.1, .34], [.15, 2.1, .34]],
                  wing=dict(brake=58, boost=-7), flap=dict(drift=20), gravLift=.10)
    return c


if __name__ == '__main__':
    import studio, sys, time
    t = time.time()
    c = build()
    m = c.whole()
    print('tris', m.ntris, time.time() - t)
    out = '/Users/cnbjbj/orca/projects/afterglow-gp/shots/cars/form/lancet'
    studio.sheet(m, out + '_a.png', ('r34', 'f34', 'chase', 'side', 'top', 'rlow'), w=960, h=540, paint=(.62, .30, .02))
