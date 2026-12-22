"""VANTREUX AURELLE: low endurance-prototype wedge. Pod fenders, teardrop canopy, dorsal fin, light-wave tail."""
from parts import *
import kernel as K

FY, RY = 1.42, -1.45       # axle positions
FR, RR = .345, .372        # tyre radii
FW, RW = .32, .38
FX, RX = .81, .80          # wheel centre x
YF, YB = 2.47, -2.46


def L(name, x, z, **k):
    return dict(name=name, x=x, z=z, **k)


def body_loft():
    S = [2.47, 2.36, 2.22, 2.05, 1.85, 1.64, 1.42, 1.2, 1.0, .8, .6, .4, .15, -.1, -.35, -.6, -.85, -1.05, -1.25, -1.45, -1.65, -1.85, -2.05, -2.22, -2.36, -2.46]
    sw = lambda a, b=0: [(2.47, a), (1.6, 0), (-1.9, 0), (-2.46, b)]
    lines = [
        L('spine', [(0, 0)], [(2.47, .225), (2.2, .31), (1.85, .385), (1.42, .45), (1, .51), (.5, .56), (0, .59), (-.5, .62), (-1, .65), (-1.45, .655), (-1.9, .64), (-2.46, .60)], dy=sw(.02)),
        L('deck', [(2.47, .15), (1.42, .19), (.5, .28), (-.5, .3), (-1.45, .24), (-2.46, .24)],
          [(2.47, .223), (2.2, .307), (1.85, .38), (1.42, .445), (1, .505), (.5, .555), (0, .585), (-.5, .612), (-1, .635), (-1.45, .637), (-1.9, .62), (-2.46, .59)], dy=sw(.01)),
        L('noseedge', [(2.47, .30), (1.85, .32), (1.42, .345), (1, .41), (.5, .5), (0, .52), (-.5, .5), (-1, .45), (-1.45, .405), (-2.46, .40)],
          [(2.47, .212), (2.2, .285), (1.85, .345), (1.42, .40), (1, .465), (.5, .525), (0, .56), (-.5, .585), (-1, .595), (-1.45, .585), (-1.9, .565), (-2.46, .55)], dy=sw(-.03),
          soft=[(2.47, .4), (1.6, .18), (.6, .5), (-.4, .6), (-1.4, .22), (-2.46, .15)]),
        L('valley', [(2.47, .42), (1.85, .43), (1.42, .44), (1, .51), (.5, .62), (0, .66), (-.5, .63), (-1, .565), (-1.45, .52), (-2.46, .52)],
          [(2.47, .20), (2.2, .242), (1.85, .275), (1.42, .30), (1, .345), (.5, .445), (0, .515), (-.5, .53), (-1, .515), (-1.45, .485), (-1.9, .475), (-2.46, .49)], dy=sw(-.06)),
        L('fin', [(2.47, .53), (1.85, .545), (1.42, .56), (1, .62), (.5, .73), (0, .765), (-.5, .72), (-1, .635), (-1.45, .59), (-2.46, .605)],
          [(2.47, .215), (2.25, .39), (2.05, .55), (1.85, .67), (1.42, .765), (1, .69), (.5, .52), (0, .515), (-.5, .60), (-1, .775), (-1.45, .855), (-1.9, .84), (-2.46, .735)], dy=sw(-.10),
          soft=[(2.47, .9), (1.4, .42), (.4, 1), (-.6, .8), (-1.5, .32), (-2.46, .22)]),
        L('crest', [(2.47, .73), (1.85, .775), (1.42, .79), (1, .81), (.5, .845), (0, .855), (-.5, .84), (-1, .815), (-1.45, .80), (-2.46, .80)],
          [(2.47, .218), (2.25, .41), (2.05, .58), (1.85, .705), (1.42, .805), (1, .73), (.5, .545), (0, .515), (-.5, .615), (-1, .81), (-1.45, .89), (-1.9, .872), (-2.46, .765)], dy=sw(-.18)),
        L('shoulder', [(2.47, .885), (2.2, .935), (1.85, .97), (1.42, .985), (1, .965), (.5, .92), (0, .908), (-.5, .94), (-1, .985), (-1.45, 1.005), (-1.9, 1.0), (-2.46, .96)],
          [(2.47, .205), (2.25, .355), (2.05, .49), (1.85, .60), (1.42, .69), (1, .625), (.5, .475), (0, .455), (-.5, .55), (-1, .71), (-1.45, .79), (-1.9, .785), (-2.46, .70)], dy=sw(-.30, .02),
          soft=[(2.47, .8), (1.4, .5), (.3, .10), (-.5, .10), (-1.4, .32), (-2.46, .16)]),
        L('side', [(2.47, .90), (2.2, .965), (1.85, 1.0), (1.42, 1.012), (1, .965), (.5, .86), (0, .81), (-.5, .87), (-1, .985), (-1.45, 1.028), (-1.9, 1.018), (-2.46, .97)],
          [(2.47, .165), (2.2, .24), (1.85, .33), (1.42, .37), (1, .35), (.5, .30), (0, .29), (-.5, .335), (-1, .40), (-1.45, .46), (-1.9, .48), (-2.46, .50)], dy=sw(-.32, .02)),
        L('sill', [(2.47, .90), (2.2, .955), (1.85, .985), (1.42, .99), (1, .945), (.5, .82), (0, .765), (-.5, .82), (-1, .95), (-1.45, 1.0), (-1.9, .995), (-2.46, .955)],
          [(2.47, .125), (2.2, .14), (1.42, .15), (0, .155), (-1, .165), (-1.45, .20), (-1.9, .27), (-2.46, .36)], dy=sw(-.32, .02), soft=.4),
        L('floor', [(2.47, .86), (1.42, .93), (.5, .75), (0, .70), (-.5, .76), (-1.45, .93), (-2.46, .90)],
          [(2.47, .095), (1.42, .092), (-1.2, .092), (-1.6, .12), (-2.05, .22), (-2.46, .325)], dy=sw(-.28)),
        L('bottom', [(0, 0)], [(2.47, .095), (1.42, .092), (-1.2, .092), (-1.6, .12), (-2.05, .22), (-2.46, .325)], dy=sw(0)),
    ]
    return Loft(lines, S, fillet=(.028, .016))


def canopy_loft():
    S = [1.16, 1.0, .82, .64, .44, .22, 0, -.22, -.46, -.72, -1.0, -1.3, -1.6, -1.9, -2.15]
    lines = [
        L('top', [(0, 0)], [(1.16, .44), (1.0, .545), (.82, .665), (.64, .78), (.44, .885), (.22, .965), (0, 1.01), (-.22, 1.025), (-.46, 1.015), (-.72, .975), (-1, .91), (-1.3, .83), (-1.6, .755), (-1.9, .69), (-2.15, .64)]),
        L('crown', [(1.16, .10), (.82, .16), (.44, .205), (0, .225), (-.46, .21), (-1, .15), (-1.6, .085), (-2.15, .04)],
          [(1.16, .435), (1.0, .538), (.82, .655), (.64, .765), (.44, .867), (.22, .945), (0, .988), (-.22, 1.002), (-.46, .99), (-.72, .948), (-1, .882), (-1.3, .805), (-1.6, .735), (-1.9, .675), (-2.15, .63)]),
        L('rail', [(1.16, .20), (1.0, .245), (.82, .29), (.44, .345), (0, .37), (-.46, .345), (-1, .25), (-1.6, .14), (-2.15, .07)],
          [(1.16, .425), (1.0, .515), (.82, .612), (.64, .71), (.44, .80), (.22, .87), (0, .908), (-.22, .918), (-.46, .902), (-.72, .86), (-1, .795), (-1.3, .725), (-1.6, .67), (-1.9, .63), (-2.15, .60)], soft=.6),
        L('belt', [(1.16, .27), (1.0, .325), (.82, .375), (.44, .45), (0, .48), (-.46, .445), (-1, .33), (-1.6, .19), (-2.15, .09)],
          [(1.16, .40), (.82, .52), (.44, .61), (0, .67), (-.46, .68), (-1, .65), (-1.6, .59), (-2.15, .55)]),
        L('foot', [(1.16, .27), (1.0, .33), (.82, .385), (.44, .47), (0, .505), (-.46, .47), (-1, .35), (-1.6, .21), (-2.15, .10)],
          [(1.16, .33), (.44, .43), (0, .46), (-1, .48), (-2.15, .44)], soft=.4),
        L('bot', [(0, 0)], [(1.16, .30), (.44, .39), (0, .41), (-1, .43), (-2.15, .42)]),
    ]
    return Loft(lines, S, fillet=(.02, .02))


def build():
    c = Car('aurelle')
    hiq, midq = hi(), mid()
    bl = body_loft()
    b0 = bl.mesh(M["paint"], ang=13, length=.12)
    can0 = canopy_loft().mesh(M["glass"], ang=11, length=.13)
    q = K.Q
    K.set_quality(q * .45 if q > .5 else q * .7)
    can1 = canopy_loft().mesh(M["glass"], ang=11, length=.13)   # coarse copy for the inside
    K.set_quality(q)
    b = b0
    T = dict(arch=1, rear=2, intake=3, vent=4, side=5, cock=6, nose=7, louv=8)

    # wheel housings, tapering inwards so the fender flank stays whole
    for s in (1, -1):
        for (y, r, w, x, g) in ((FY, FR, FW, FX, .036), (RY, RR, RW, RX, .036)):
            R = r + g
            k = lathe([(0, x - w / 2 - .042), (R * .66, x - w / 2 - .042), (R, x - w / 2 + .045), (R, 1.3), (0, 1.3)], segs(72, 20), 'x', M['gap'], angle=50).move(0, y, r + .004)
            b = cut(b, k if s > 0 else k.mirrored(), tag=T['arch'])
    sym_cut = lambda b, k, **kw: cut(cut(b, k, **kw), k.mirrored(), **kw)

    # cockpit opening
    ci = boolean(offset(can1, -.022), halfspace('y', -.44, 3), 'INTERSECT')
    b = cut(b, ci, mat=M['interior'], tag=T['cock'])

    # tail: recessed fascia inside the body outline
    sec = bl.section(-2.43, 140)
    ring = np.vstack([sec, (sec * [-1, 1])[-2:0:-1]])
    ring = even2d(ring, .02, True)
    if (0.5 * np.sum(ring[:, 0] * np.roll(ring[:, 1], -1) - np.roll(ring[:, 0], -1) * ring[:, 1])) < 0:
        ring = ring[::-1]
    face = inset2d(ring, .020)
    # the flank is cut away behind the tyre, so the rear rubber shows from the chase camera
    vc = prism([(-1.70, -.1), (-1.80, .22), (-1.93, .385), (-2.10, .455), (-2.7, .495), (-2.7, -.1)], 'x', .650, 1.4, .05)
    b = cut(b, prism(face, 'y', -2.7, -2.30, .004 if midq else 0), mat=M['gloss'], tag=T['rear'])
    if midq:
        b = sym_cut(b, vc, mat=M['plastic'], tag=9)
    # haunch intakes: mouths that open where the fender rises out of the flank
    if midq:
        duct = prism([(-.36, .515), (-.70, .425), (-.915, .405), (-.945, .455), (-.935, .625), (-.88, .655), (-.70, .615)], 'x', .80, 1.4, .025)
        b, _ = pocket(b, duct, .10, M['gap'], T['intake'])
        b, _ = pocket(b, duct.mirrored(), .10, M['gap'], T['intake'])
        # deck heat vents
        dv = prism([(.115, -.98), (.33, -1.06), (.315, -1.86), (.115, -1.92)], 'z', .3, 1.2, .03)
        b, _ = pocket(b, dv, .055, M['gap'], T['vent'], floor=M['e_accent'])
        b, _ = pocket(b, dv.mirrored(), .055, M['gap'], T['vent'], floor=M['e_accent'])
        # exits behind the front wheels
        sv = prism([(1.0, .185), (1.0, .57), (.70, .455), (.80, .185)], 'x', .78, 1.3, .03)
        b, _ = pocket(b, sv, .085, M['gap'], T['side'])
        b, _ = pocket(b, sv.mirrored(), .085, M['gap'], T['side'])
        # nose inlets in the channel between nose cone and fender
        ni = prism([(.335, .125), (.545, .125), (.53, .222), (.35, .205)], 'y', 1.95, 2.7, .022)
        b = sym_cut(b, ni, mat=M['gap'], tag=T['nose'])
    # fender louvres
    if hiq:
        for i in range(5):
            y = FY + .15 - i * .062
            k = prism([(.655, y), (.905, y - .022), (.905, y - .048), (.655, y - .026)], 'z', .60, 1.0, .010).rot('x', -18, (0, y, .78))
            b = sym_cut(b, k, mat=M['gap'], tag=T['louv'])
    # headlamps
    hl = prism([(.735, 2.235), (.845, 2.16), (.945, 1.80), (.905, 1.70), (.855, 1.80), (.755, 2.06)], 'z', .2, 1.0, .022)
    if midq:
        b, lensR = pocket(b, hl, .045, M['gloss'], T['nose'])
        b, lensL = pocket(b, hl.mirrored(), .045, M['gloss'], T['nose'])
        for l in (lensR, lensL):
            l.v -= vertex_normals(l) * .0015
            c.add(l.set(M['lens']))
    skin0 = Skin(b0)
    # drift flaps on the rear fenders: real panels that leave a pocket behind
    fl = prism([(.655, -2.02), (.925, -2.02), (.915, -2.27), (.665, -2.27)], 'z', .5, 1.2, .025)
    if midq:
        for s, nm in ((1, 'flapR'), (-1, 'flapL')):
            k = fl if s > 0 else fl.mirrored()
            b, pat = pocket(b, k, .022, M['carbonsat'], 0)
            kk = prism([(.659, -2.024), (.921, -2.024), (.911, -2.266), (.669, -2.266)], 'z', .5, 1.2, .022)
            pat = skin_patch(b0, kk if s > 0 else kk.mirrored())
            h = skin0.hit((.79 * s, -2.02, 3), (0, 0, -1))[0]
            c.bone(nm, h - [0, 0, .008])
            c.add(solidify(pat, .012), bone=nm)

    # shut lines
    if midq:
        def groove(b, pts, view, closed=False, r=.05, w=.0075, d=.012):
            P, N = skin0.drop(dense2d(pts, .045, closed, r), view)
            return cut(b, groove_cutter(P, N, w, d, closed), mat=M['gap'], tag=20)
        lines = [
            ([(-1.05, .70), (-.80, .70), (-.47, .86), (-.30, .98)], 'top'),
        ]
        for s in (1, -1):
            v = 'right' if s > 0 else 'left'
            b = groove(b, [(.28, .50), (.40, .30), (.36, .17)], v)                               # door front edge
            b = groove(b, [(-.62, .56), (-.52, .36), (-.42, .17)], v)                            # door rear edge
            if hiq:
                b = groove(b, [(.44 * s, 2.0), (.44 * s, 1.35), (.52 * s, .92), (.80 * s, .70), (.99 * s, .72)], 'top')   # front clam
                b = groove(b, [(.46 * s, -.60), (.60 * s, -.80), (.58 * s, -1.1), (.50 * s, -1.5), (.495 * s, -2.42)], 'top')  # rear deck
                b = groove(b, [(-1.94, .74), (-1.98, .50), (-2.10, .34)], v)
        if hiq:
            b = groove(b, [(-.44, 1.98), (-.20, 2.03), (.20, 2.03), (.44, 1.98)], 'top')         # nose cone
    c.add(b)

    # rolled edges on the cuts
    if hiq:
        for tag, r, mat in ((T['arch'], .0075, M['paint']), (T['rear'], .0050, M['paint']), (T['intake'], .0055, M['paint']), (T['side'], .005, M['paint']), (T['vent'], .0045, M['carbon'])):
            for P, N in cut_loops(b, tag):
                if len(P) < 8:
                    continue
                P, N = resample(P, .035, True, N)
                c.add(bead(P, N, r, mat=mat, n=6))

    # ── canopy: glass front, painted engine cover, hoop, sill trim
    can = boolean(can0, b0, 'DIFFERENCE')
    can = can.select(~can._from_b)
    fc = can.v[can.fv]
    glass = boolean(can0, halfspace('y', -.42, 3), 'INTERSECT')
    glass = boolean(glass, offset(b0, -.004), 'DIFFERENCE')
    glass = glass.select((~glass._from_b) & (unit(glass.face_normals())[:, 1] > -.985))
    c.add(glass.set(M['glass']))
    co = offset(can0, .007)
    cover = boolean(co, halfspace('y', -3, -.44), 'INTERSECT')
    cover.mat[:] = M['paint']
    for s in (1, -1):   # side windows sunk into the engine cover
        q = prism([(-.50, .74), (-.50, .885), (-.98, .765), (-1.12, .70)], 'x', .1, .8, .02)
        q = q if s > 0 else q.mirrored()
        cover, _ = pocket(cover, q, .018, M['gloss'], 1)
    c.add(cover)
    c.add(boolean(offset(can0, .011), halfspace('y', -.455, -.405), 'INTERSECT').set(M['carbon']))
    # central frame strip over the glass and a trim where glass meets body
    sp = prism([(-.030, 1.3), (.030, 1.3), (.050, -.42), (-.050, -.42)], 'z', .3, 1.4, .001)
    c.add(boolean(offset(can0, .005), sp, 'INTERSECT').set(M['gloss']))
    if midq:
        trim = boolean(offset(can0, .006), offset(b0, .016), 'INTERSECT')
        trim = boolean(trim, halfspace('y', -.43, 3), 'INTERSECT')
        c.add(trim.set(M['gloss']))

    # roof snorkel running into the dorsal fin
    if midq:
        rs = []
        for y, w, h0, h1 in ((-.18, .090, .985, 1.055), (-.22, .100, .975, 1.066), (-.45, .100, .94, 1.066), (-.75, .070, .90, 1.050), (-1.05, .036, .83, 1.026), (-1.35, .016, .76, 1.005)):
            e = ellipse(w, (h1 - h0) / 2, 18, 3.2)
            rs.append(np.column_stack([e[:, 0], np.full(len(e), y), e[:, 1] + (h0 + h1) / 2]))
        sn = ring_loft(rs, mat=M['paint'], smooth=50)
        mouth = prism(ellipse(.080, .030, 20, 3.2) + [0, 1.024], 'y', -.05, -.42, .002, taper=.8)
        sn = cut(sn, mouth, mat=M['gap'], tag=1)
        c.add(sn)
        c.add(box((0, -.26, 1.024), (.006, .10, .06), .002, mat=M['paint']))
    fin = prism([(-.95, .84), (-1.15, .985), (-1.40, 1.005), (-2.30, 1.02), (-2.40, .985), (-2.33, .56), (-1.5, .62)], 'x', -.0105, .0105, .03, bevel=.004, mat=M['paint'])
    c.add(fin)
    c.add(box((0, -2.372, .80), (.010, .012, .30), .003, mat=M['e_tail2']).rot('x', -9.5, (0, -2.372, .80)))

    # ── interior
    if midq:
        hip = (0, .02, .245)
        pb, ph, pv = pilot(hip, 24, .96)
        c.add(pb); c.bone('head', pv); c.add(ph, bone='head')
        c.add(seat((0, -.03, .245), 24, .96))
        c.add(box((0, .66, .50), (.62, .16, .06), .02, mat=M['interior']))
        c.add(box((0, .585, .535), (.34, .012, .05), .004, axis='y', mat=M['e_hud']).rot('x', -25, (0, .585, .535)))
        if hiq:
            for s in (1, -1):
                c.add(tube(catmull([(s * .33, -.40, .52), (s * .30, -.36, .82), (0, -.34, .925)], 6), .014, 8, mat=M['dark']))

    # ── aero furniture
    spl = [(0, 2.545), (.42, 2.525), (.74, 2.42), (.915, 2.24), (.975, 2.0), (.965, 1.86), (.90, 1.84), (0, 1.84)]
    spl = spl + [(-x, y) for x, y in spl[-2:0:-1]]
    c.add(prism(spl, 'z', .058, .076, .03, bevel=.005, mat=M['carbon']))
    c.add(prism([(.62, 1.06), (.955, .93), (1.0, .82), (1.0, -.80), (.94, -1.0), (.62, -1.08)], 'z', .070, .088, .05, bevel=.005, mat=M['carbon']).sym())
    c.add(prism([(-1.06, -1.3), (-1.06, 1.3), (1.06, 1.3), (1.06, -1.3)][0:0] or [(-.72, -1.7), (.72, -1.7), (.80, 1.9), (-.80, 1.9)], 'z', .066, .10, .03, mat=M['carbon']))
    if midq:
        for s in (1, -1):
            # sill blade with an accent edge
            c.add(airfoil_plate([(.80, .084), (.72, .155), (-.55, .185), (-.86, .24), (-.92, .084)], 'x', .010, .02).move(.992 * s, 0, 0))
            c.add(sweep([(1.0 * s, .70, .158), (1.0 * s, -.54, .188), (1.0 * s, -.84, .24)], [(-.004, -.004), (.004, -.004), (.004, .004), (-.004, .004)], up=(0, 0, 1), mat=M['accent']))
            # splitter end fences and dive planes
            c.add(airfoil_plate([(2.30, .06), (2.22, .17), (1.90, .22), (1.86, .06)], 'x', .010, .02).rot('z', 13 * s, (0, 2.08, 0)).move(.945 * s, 0, 0))
            for i, (y, z) in enumerate(((2.16, .30), (2.08, .41))):
                w0 = np.array([[0, 0], [.095, -.055], [.105, -.17], [.0, -.20]])
                P = [(.0, 0), (.085, -.06), (.095, -.17), (.0, -.22)]
                m = prism(P, 'z', -.004, .004, .012, bevel=.0015, mat=M['carbon']).rot('x', -14).rot('z', 9)
                x0 = skin0.hit((3, y - .06, z), (-1, 0, 0))[0][0] - .012
                m = m.move(x0, y, z)
                c.add(m if s > 0 else m.mirrored())
            # vanes in the side exit
            for i in range(4 if hiq else 2):
                y = .955 - i * (.058 if hiq else .11)
                p0 = skin0.hit((3, y, .34), (-1, 0, 0))[0]
                m = box((p0[0] - .045, y, .34 + .004 * i), (.075, .007, .33 - i * .026), .002, axis='z', mat=M['carbon']).rot('z', -24, (p0[0], y, 0))
                c.add(m if s > 0 else m.mirrored())
            # slats over the deck vents
            n = 8 if hiq else 4
            for i in range(n):
                y = -1.07 - i * (.80 / n)
                xs = np.linspace(.119, .322, 6)
                P = np.array([skin0.hit((x, y - .036 * (x - .118) / .207, 3), (0, 0, -1))[0] for x in xs]) - [0, 0, .023]
                m = sweep(P, [(-.030, -.010), (-.026, -.013), (.030, .010), (.026, .013)], up=(0, 0, 1), mat=M['carbon'])
                c.add(m if s > 0 else m.mirrored())
            # mirrors
            c.add(pod((.62 * s, .62, .80), s, .17, .06, .045, stalk=(.375 * s, .52, .70)))
        # inlet mouths: mesh and a horizontal blade
        for s in (1, -1):
            c.add(box((.44 * s, 2.02, .17), (.20, .01, .09), .003, axis='y', mat=M['grille']))
            c.add(sweep([(.335 * s, 2.36, .166), (.545 * s, 2.29, .17)], ellipse(.03, .004, 8), up=(0, 0, 1), mat=M['carbon']))
            p0 = skin0.hit((3 * s, -.72, .52), (-s, 0, 0))[0]
            c.add(sweep(catmull([(p0[0] - s * .012, -.50, .505), (p0[0] + s * .010, -.70, .52), (p0[0] + s * .045, -.925, .535)], 5), ellipse(.020, .005, 10, 3), up=(s, 0, 0), mat=M['accent']))

    # ── headlamp internals
    if midq:
        for s in (1, -1):
            P, N = skin0.drop(dense2d([(.765 * s, 2.185), (.848 * s, 2.105), (.925 * s, 1.80), (.905 * s, 1.73)], .03, False, .05), 'top')
            c.add(strip(P - N * .016, N, .012, .005, M['e_drl']))
            for t in (0.18, .40, .62) if hiq else (.3, .6):
                a = np.array([.79, 2.09]) * (1 - t) + np.array([.885, 1.76]) * t
                p, n = skin0.hit((a[0] * s, a[1], 3), (0, 0, -1))
                f = frame(p - n * .030, x=(1, 0, 0), y=(0, 1, 0), z=None)
                f = frame(p - n * .030, y=(-.27 * s, .95, .4), z=n)
                c.add(box((0, 0, 0), (.040, .062, .024), .008, mat=M['chrome']).xf(f))
                c.add(box((0, 0, .010), (.026, .046, .012), .008, mat=M['e_head']).xf(f))

    # ── tail
    top = [p for p in inset2d(ring, .040)]
    top = np.array(top)
    # upper wave from flank to flank
    cz = np.interp(np.abs(top[:, 0]), [0, .5, .9, 1.0], [.50, .44, .56, .56])
    up = top[top[:, 1] > cz]
    up = up[np.argsort(up[:, 0])]
    P = np.column_stack([up[:, 0], np.full(len(up), -2.440), up[:, 1]])
    N = np.tile([0, -1., 0], (len(P), 1))
    c.add(strip(P, N, .015, .008, M['e_tail'], housing=.010))
    back = prism(inset2d(ring, .024), 'y', -2.315, -2.335, .002, mat=M['grille'])
    if midq:
        back = boolean(boolean(back, vc, 'DIFFERENCE'), vc.mirrored(), 'DIFFERENCE')
    c.add(back)
    nz = []
    for i, s in enumerate((1, -1)):
        n = nozzle(.108, .24, 12)
        p = np.array([.150 * s, -2.50, .468])
        c.add(n['body'].move(*p))
        c.bone(f'petal{i}', p)
        if n['petals']:
            c.add(n['petals'].move(*p), bone=f'petal{i}')
        nz.append(dict(p=p.tolist(), r=.108, bone=f'petal{i}'))
        for j in range(3):   # brake blades stacked under the fender crest
            z = .665 - j * .062
            x0, x1 = .625 + .010 * j, .905 - .006 * j
            c.add(box((s * (x0 + x1) / 2, -2.385, z), (x1 - x0, .03, .020), .006, axis='y', mat=M['e_brake']))
            if midq:
                c.add(box((s * (x0 + x1) / 2, -2.372, z), (x1 - x0 + .022, .03, .040), .010, axis='y', mat=M['gloss']))
        if midq:
            c.add(box((s * .77, -2.36, .528), (.25, .04, .036), .012, axis='y', mat=M['dark']))
    if midq:
        c.add(prism(ellipse(.300, .112, 28, 3.2) + [0, .462], 'y', -2.32, -2.425, .001, bevel=.008, mat=M['carbon']))
    c.add(diffuser(-1.62, -2.56, .088, .30, .60, 5 if hiq else 3, M['carbon']))
    c.add(box((0, -2.50, .245), (.05, .02, .10), .008, axis='y', mat=M['e_tail2']))
    for s in (1, -1):
        c.add(airfoil_plate([(-1.86, .085), (-1.98, .36), (-2.50, .40), (-2.60, .33), (-2.56, .13), (-2.40, .085)], 'x', .014, .03).move(.615 * s, 0, 0))
        c.add(airfoil_plate([(-2.06, .30), (-2.10, .47), (-2.44, .505), (-2.52, .44), (-2.47, .27), (-2.30, .235)], 'x', .012, .03).move(.90 * s, 0, 0))

    # ── rear wing
    ws = [(-.905, -2.115, .985, .27, 3, .11, .05), (-.5, -2.10, 1.000, .29, 5, .11, .05), (0, -2.08, 1.012, .31, 6, .11, .05), (.5, -2.10, 1.000, .29, 5, .11, .05), (.905, -2.115, .985, .27, 3, .11, .05)]
    c.add(wing(ws, M['carbon'], n=14, spanwise=13))
    piv = np.array([0, -2.375, 1.045])
    c.bone('wing', piv)
    wf = [(-.895, -2.375, 1.012, .155, 20, .10, .05), (-.45, -2.38, 1.032, .165, 22, .10, .05), (0, -2.38, 1.046, .17, 22, .10, .05), (.45, -2.38, 1.032, .165, 22, .10, .05), (.895, -2.375, 1.012, .155, 20, .10, .05)]
    c.add(wing(wf, M['paint'], n=12, spanwise=13), bone='wing')
    for s in (1, -1):
        ep = [(-1.66, .845), (-1.86, .92), (-2.06, 1.045), (-2.20, 1.085), (-2.545, 1.125), (-2.575, 1.09), (-2.515, .70), (-2.40, .72)]
        c.add(airfoil_plate(ep, 'x', .016, .03, M['paint'], bevel=.005).move(.912 * s, 0, 0))
        c.add(sweep([(.912 * s, -2.583, 1.075), (.912 * s, -2.532, .745)], ellipse(.0065, .006, 8, 4), up=(0, -1, 0), mat=M['e_tail']))

    c.wheels(dict(x=FX, y=FY, r=FR, w=FW, inner=(.40, FY, .30), style='slick', rim='blade', pitches=36),
             dict(x=RX, y=RY, r=RR, w=RW, inner=(.36, RY, .33), style='slick', rim='blade', pitches=36))
    c.meta.update(
        size=[2.04, 1.13, 5.1], nozzles=nz,
        tail=[[-.90, -2.47, .70], [.90, -2.47, .70]], head=[[-.86, 2.05, .45], [.86, 2.05, .45]],
        wing=dict(axis='x', rest=0, brake=52, boost=-14), flap=dict(drift=36),
        gravLift=.10)
    return c


if __name__ == '__main__':
    import studio, sys, time
    t = time.time()
    if len(sys.argv) > 1 and sys.argv[1] not in ('0',):
        K.set_quality(float(sys.argv[1]))
    c = build()
    m = c.whole()
    print('tris', m.ntris, time.time() - t)
    by = {}
    for bn, p in c.parts:
        by[bn] = by.get(bn, 0) + p.ntris
    print(by)
    out = '/Users/cnbjbj/orca/projects/afterglow-gp/shots/cars/form/aurelle'
    studio.sheet(m, out + '_a.png', ('r34', 'f34', 'chase', 'side'), w=960, h=540)
