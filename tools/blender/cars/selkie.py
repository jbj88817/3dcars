"""SKARNE SELKIE: cab-forward streamliner. A glass teardrop that runs out into a needle tail, rear wheels sealed inside
two nacelles that stand clear of the hull. In grav-lock the spats swing up into manta wings above the rotors."""
from parts import *
import kernel as K

FY, RY = 1.40, -1.20
FR, RR = .345, .372
FW, RW = .27, .33
FX, RX = .795, .800
TAIL = -2.74


def L(name, x, z, **k):
    return dict(name=name, x=x, z=z, **k)


def hull():
    """Nose, front wings and the lower half of the teardrop."""
    S = [2.40, 2.36, 2.29, 2.19, 2.05, 1.85, 1.62, 1.40, 1.18, .95, .72, .48, .24, 0, -.3, -.6, -.95, -1.3, -1.65, -2.0, -2.3, -2.55, -2.78]
    sw = lambda a: [(2.40, a), (1.75, a * .22), (1.3, 0), (-2.78, 0)]
    lines = [
        L('spine', [(0, 0)], [(2.40, .335), (2.29, .43), (2.05, .535), (1.85, .60), (1.40, .68), (.95, .72), (0, .73), (-.95, .71), (-1.65, .665), (-2.3, .60), (-2.78, .55)], dy=sw(.05)),
        L('deck', [(2.40, .26), (1.85, .32), (1.40, .36), (.95, .40), (.48, .42), (0, .36), (-.95, .25), (-1.65, .17), (-2.3, .09), (-2.78, .030)],
          [(2.40, .333), (2.29, .425), (2.05, .526), (1.85, .588), (1.40, .655), (.95, .688), (.48, .70), (0, .71), (-.95, .695), (-1.65, .655), (-2.3, .592), (-2.78, .545)], dy=sw(.03)),
        L('dip', [(2.40, .44), (1.85, .54), (1.40, .575), (.95, .585), (.48, .56), (0, .47), (-.95, .33), (-1.65, .23), (-2.3, .125), (-2.78, .042)],
          [(2.40, .328), (2.29, .415), (2.05, .518), (1.85, .585), (1.40, .65), (.95, .655), (.48, .645), (0, .645), (-.95, .635), (-1.65, .605), (-2.3, .56), (-2.78, .525)], dy=sw(-.04)),
        L('crest', [(2.40, .46), (2.36, .54), (2.29, .61), (2.19, .665), (2.05, .712), (1.85, .755), (1.40, .795), (.95, .79), (.72, .755), (.48, .685), (.24, .60), (0, .54), (-.3, .48), (-.95, .375), (-1.65, .265), (-2.3, .145), (-2.78, .048)],
          [(2.40, .320), (2.29, .405), (2.05, .528), (1.85, .620), (1.62, .705), (1.40, .748), (1.18, .752), (.95, .725), (.72, .675), (.48, .625), (.24, .595), (0, .585), (-.95, .575), (-1.65, .56), (-2.3, .525), (-2.78, .505)], dy=sw(-.11)),
        L('shoulder', [(2.40, .545), (2.36, .640), (2.29, .725), (2.19, .800), (2.05, .855), (1.85, .900), (1.40, .930), (1.18, .930), (.95, .910), (.72, .855), (.48, .765), (.24, .665), (0, .59), (-.3, .525), (-.95, .41), (-1.65, .29), (-2.3, .16), (-2.78, .052)],
          [(2.40, .305), (2.29, .37), (2.05, .475), (1.85, .545), (1.40, .625), (.95, .60), (.48, .535), (0, .51), (-.95, .505), (-1.65, .495), (-2.3, .48), (-2.78, .475)], dy=sw(-.20),
          soft=[(2.40, .6), (1.5, .6), (.9, .3), (.4, .14), (-.3, .25), (-1.2, .6), (-2.78, .7)]),
        L('side', [(2.40, .560), (2.36, .660), (2.29, .750), (2.19, .828), (2.05, .885), (1.85, .928), (1.40, .950), (1.18, .945), (.95, .905), (.72, .825), (.48, .715), (.24, .60), (0, .53), (-.3, .485), (-.95, .40), (-1.65, .285), (-2.3, .158), (-2.78, .052)],
          [(2.40, .275), (2.2, .305), (1.85, .35), (1.40, .37), (.48, .35), (0, .345), (-.95, .355), (-1.65, .39), (-2.3, .42), (-2.78, .435)], dy=sw(-.23)),
        L('sill', [(2.40, .545), (2.36, .640), (2.29, .728), (2.19, .805), (2.05, .860), (1.85, .900), (1.40, .915), (.95, .875), (.72, .80), (.48, .69), (.24, .58), (0, .51), (-.95, .37), (-1.65, .255), (-2.3, .135), (-2.78, .045)],
          [(2.40, .235), (2.2, .205), (1.85, .185), (1.40, .175), (0, .165), (-.95, .175), (-1.65, .255), (-2.3, .345), (-2.78, .395)], dy=sw(-.22), soft=.4),
        L('floor', [(2.40, .46), (2.29, .62), (2.05, .74), (1.85, .79), (1.40, .84), (.95, .80), (.48, .62), (0, .45), (-.95, .30), (-1.65, .19), (-2.3, .10), (-2.78, .034)],
          [(2.40, .222), (2.2, .165), (1.85, .13), (1.40, .12), (0, .12), (-.95, .13), (-1.65, .20), (-2.3, .31), (-2.78, .375)], dy=sw(-.18)),
        L('bottom', [(0, 0)], [(2.40, .220), (2.2, .163), (1.85, .13), (1.40, .12), (0, .12), (-.95, .13), (-1.65, .195), (-2.3, .30), (-2.78, .37)], dy=sw(.04)),
    ]
    return Loft(lines, S, fillet=(.050, .012))


def bubble():
    """The teardrop: windscreen, roof and tail in one line."""
    S = [1.98, 1.86, 1.7, 1.52, 1.32, 1.1, .85, .58, .3, 0, -.3, -.62, -.95, -1.3, -1.65, -2.0, -2.3, -2.55, -2.78]
    top = [(1.98, .565), (1.86, .632), (1.7, .715), (1.52, .797), (1.32, .876), (1.1, .945), (.85, 1.002), (.58, 1.040), (.3, 1.058), (0, 1.058), (-.3, 1.040), (-.62, 1.006), (-.95, .960), (-1.3, .902), (-1.65, .838), (-2.0, .770), (-2.3, .710), (-2.55, .660), (-2.78, .612)]
    dz = lambda a, b, c=0: [(y, z - (a if y > .6 else a + (b - a) * min(1, (.6 - y) / 2.4))) for y, z in top]
    lines = [
        L('top', [(0, 0)], top),
        L('c1', [(1.98, .10), (1.7, .18), (1.32, .245), (.85, .28), (.3, .285), (-.3, .255), (-.95, .195), (-1.65, .118), (-2.3, .052), (-2.78, .020)], dz(.013, .012)),
        L('c2', [(1.98, .20), (1.7, .345), (1.32, .455), (.85, .525), (.3, .535), (-.3, .478), (-.95, .365), (-1.65, .225), (-2.3, .102), (-2.78, .034)],
          [(1.98, .552), (1.7, .665), (1.32, .784), (.85, .875), (.3, .915), (-.3, .905), (-.95, .845), (-1.65, .748), (-2.3, .648), (-2.78, .570)]),
        L('c3', [(1.98, .245), (1.7, .42), (1.32, .555), (.85, .645), (.3, .655), (-.3, .585), (-.95, .445), (-1.65, .278), (-2.3, .130), (-2.78, .043)],
          [(1.98, .530), (1.7, .590), (1.32, .655), (.85, .705), (.3, .725), (-.3, .720), (-.95, .685), (-1.65, .635), (-2.3, .580), (-2.78, .528)]),
        L('foot', [(1.98, .23), (1.32, .53), (.3, .62), (-.95, .40), (-2.3, .10), (-2.78, .036)], [(1.98, .50), (1.32, .58), (.3, .62), (-.95, .59), (-2.3, .53), (-2.78, .50)]),
        L('bot', [(0, 0)], [(1.98, .49), (1.32, .56), (.3, .60), (-.95, .57), (-2.3, .52), (-2.78, .49)]),
    ]
    return Loft(lines, S, fillet=(.02, .012))


CX = lambda y: .800 - .050 * smoothstep(-1.3, -2.3, y) + .035 * smoothstep(-.5, .55, y)   # nacelles toe in at both ends


def nacelle_loft():
    S = [.62, .52, .38, .2, 0, -.25, -.5, -.8, -1.1, -1.4, -1.7, -1.95, -2.15, -2.28]
    lines = [
        L('top', [(0, 0)], [(.62, .40), (.38, .51), (.2, .59), (0, .665), (-.25, .735), (-.5, .778), (-.8, .803), (-1.1, .805), (-1.4, .785), (-1.7, .74), (-1.95, .69), (-2.15, .645), (-2.28, .618)]),
        L('t1', [(.62, .010), (.38, .030), (0, .070), (-.5, .115), (-1.1, .130), (-1.7, .120), (-2.28, .085)], [(.62, .395), (.38, .50), (.2, .578), (0, .65), (-.25, .718), (-.5, .76), (-.8, .785), (-1.1, .788), (-1.4, .768), (-1.7, .724), (-2.15, .632), (-2.28, .606)]),
        L('t2', [(.62, .017), (.38, .052), (0, .130), (-.5, .205), (-1.1, .235), (-1.7, .205), (-2.28, .130)], [(.62, .37), (.38, .45), (0, .575), (-.5, .665), (-1.1, .692), (-1.7, .64), (-2.28, .566)]),
        L('s', [(.62, .018), (.38, .058), (0, .145), (-.5, .222), (-1.1, .252), (-1.7, .222), (-2.28, .140)], [(.62, .29), (0, .40), (-.5, .44), (-1.1, .455), (-1.7, .475), (-2.28, .490)]),
        L('b2', [(.62, .017), (.38, .054), (0, .135), (-.5, .208), (-1.1, .238), (-1.7, .205), (-2.28, .126)], [(.62, .21), (0, .20), (-1.1, .20), (-1.4, .215), (-1.7, .27), (-2.28, .415)], soft=.35),
        L('b1', [(.62, .010), (0, .09), (-1.1, .16), (-1.7, .13), (-2.28, .08)], [(.62, .175), (0, .145), (-1.1, .14), (-1.4, .155), (-1.7, .22), (-2.28, .372)]),
        L('bot', [(0, 0)], [(.62, .17), (0, .14), (-1.1, .135), (-1.4, .15), (-1.7, .213), (-2.28, .365)]),
    ]
    return Loft(lines, S, fillet=(.006, .02))


def nacelle(mat, **k):
    m = nacelle_loft().mesh(mat, **k)
    e = 1e-3
    y = m.v[:, 1]
    fi = m.fv
    sl = (CX(m.v[fi, 1] + e) - CX(m.v[fi, 1] - e)) / (2 * e)
    m.v = m.v + np.stack([CX(y), 0 * y, 0 * y], -1)
    n = m.n.copy(); n[:, 1] -= n[:, 0] * sl
    m.n = unit(n)
    return m


def spat(g=0.0):
    """Side view of the opening the rear wheel swings out of; g shrinks it for the panel gap."""
    return [(-.720 - g, -.1), (-.862 - g, .745 - g), (-1.575 + g, .745 - g), (-1.665 + g, -.1)]


def build():
    K.FALLBACK = True
    c = Car('selkie')
    hiq, midq = hi(), mid()
    b0 = hull().mesh(M['paint'], ang=12, length=.12)
    can0 = bubble().mesh(M['paint'], ang=11, length=.13)
    n0 = nacelle(M['paint'], ang=13, length=.12)
    q = K.Q
    K.set_quality(q * .45 if q > .5 else q * .7)
    cabin = bubble().mesh(M['paint'], ang=11, length=.13)      # coarse copy for the inside
    K.set_quality(q)
    T = dict(arch=1, mouth=2, vent=4, side=5, cock=6, lamp=7, dlo=8, brake=9, tail=10)
    hs, cs, ns = Skin(b0), Skin(can0), Skin(n0)
    two = lambda b, k, **kw: cut(cut(b, k, **kw), k.mirrored(), **kw)
    top = lambda sk, x, y: sk.hit((x, y, 3), (0, 0, -1))[0]

    # ── hull
    b = b0
    R = FR + .036
    b = two(b, lathe([(0, FX - FW / 2 - .06), (R * .72, FX - FW / 2 - .06), (R, FX - FW / 2 + .02), (R, 1.4), (0, 1.4)], segs(72, 20), 'x', M['gap'], angle=50).move(0, FY, FR + .004), tag=T['arch'])
    b = cut(b, boolean(offset(cabin, -.026), halfspace('y', -.86, 3), 'INTERSECT'), mat=M['interior'], tag=T['cock'])
    def groove(b, sk, pts, view, closed=False, r=.05, w=.0070, d=.011):
        P, N = sk.drop(dense2d(pts, .045, closed, r), view)
        return cut(b, groove_cutter(P, N, w, d, closed), mat=M['gap'], tag=20)
    if midq:
        # mouth: one thin smile, deep enough to swallow the light
        b = cut(b, prism([(-.46, .238), (0, .226), (.46, .238), (.735, .322), (.45, .292), (0, .284), (-.45, .292), (-.735, .322)], 'y', 1.96, 2.9, [.2, .2, .2, .004, .2, .2, .2, .004]), mat=M['gap'], tag=T['mouth'])
        c.add(box((0, 2.04, .262), (1.40, .012, .11), .003, axis='y', mat=M['grille']))
        # a line of light on the upper lip, set back so it reads as a glow inside the smile
        xs = np.linspace(-.66, .66, 25 if hiq else 11)
        P = np.array([hs.hit((x, 5, .273 + .036 * (abs(x) / .7) ** 2.2), (0, -1, 0))[0] - [0, .048, 0] for x in xs])
        c.add(sweep(P + [0, 0, -.004], ellipse(.0045, .0045, 6), up=(0, 1, 0), mat=M['e_drl']))
        # comet lamps: a lens that starts as a drop on the nose and trails off over the wheel
        cm = prism([(.485, 2.085), (.560, 2.115), (.625, 2.060), (.735, 1.800), (.800, 1.500), (.790, 1.490), (.690, 1.700), (.545, 1.960)], 'z', .30, 1.2, [.03, .03, .03, .1, .004, .004, .1, .06])
        b, l1 = pocket(b, cm, .042, M['gloss'], T['lamp'])
        b, l2 = pocket(b, cm.mirrored(), .042, M['gloss'], T['lamp'])
        for l in (l1, l2):
            l.v -= vertex_normals(l) * .0015
            c.add(l.set(M['lens']))
        for s in (1, -1):
            P, N = hs.drop(np.array([(.520 * s, 2.075), (.585 * s, 2.045), (.640 * s, 1.945), (.705 * s, 1.800), (.755 * s, 1.655), (.788 * s, 1.520)]), 'top')
            P2 = catmull(P - N * .018, 5); N2 = catmull(N, 5)
            c.add(sweep(P2, ellipse(.0060, .005, 8, 3), up=N2, mat=M['e_drl'], scale=np.linspace(1.15, .35, len(P2))))
            for (x, y), r in (((.558, 2.035), .023), ((.597, 1.955), .019), ((.637, 1.868), .015)):
                p, n = hs.hit((x * s, y, 3), (0, 0, -1))
                f = frame(p - n * .040, y=(0, 1, .01), z=n)
                c.add(_fix(lathe([(0, .012), (r * .55, .015), (r * .62, .008), (r, .010), (r * 1.08, -.004)], segs(20, 8), 'z', M['chrome'], mats=[M['e_head'], M['e_head'], M['chrome'], M['chrome']])).xf(f))
        # relief slots on the falling shoulder behind the front wheels
        for i in range(4 if hiq else 2):
            y = .955 - i * .075 * (1 if hiq else 1.7)
            gk = prism([(.655, y + .012), (.835 - .022 * i, y - .035), (.835 - .022 * i, y - .066), (.655, y - .019)], 'z', .4, 1.2, .012)
            b, _ = pocket(b, gk, .034, M['gap'], T['vent'])
            b, _ = pocket(b, gk.mirrored(), .034, M['gap'], T['vent'])
        for s in (1, -1):
            v = 'right' if s > 0 else 'left'
            b = groove(b, hs, [(1.93, .30), (1.88, .44), (1.80, .55)], v)
            if hiq:
                b = groove(b, hs, [(.62 * s, .80), (.635 * s, 1.30), (.50 * s, 1.78), (.42 * s, 2.20)], 'top')
                b = groove(b, hs, [(.98, .565), (.62, .515), (.30, .47)], v)
    c.add(b)
    if hiq:
        for tag, r, mat in ((T['arch'], .008, M['paint']), (T['mouth'], .006, M['paint']), (T['lamp'], .0045, M['gloss']), (T['vent'], .0045, M['paint'])):
            for P, N in cut_loops(b, tag):
                if len(P) > 8:
                    P, N = resample(P, .035, True, N)
                    c.add(bead(P, N, r, mat=mat, n=6))

    # ── teardrop: glass in front, painted needle behind
    shell = cut(can0, boolean(offset(cabin, -.022), halfspace('y', -.90, 3), 'INTERSECT'), mat=M['interior'], tag=T['cock'])
    dlo = [(2.3, .30), (2.3, 1.3), (.16, 1.3), (-.02, 1.045), (-.44, .925), (-.985, .806), (-1.03, .778), (-.70, .757), (.20, .785), (1.00, .727), (1.62, .632), (1.90, .575)]
    if midq:
        big = [(2.3, .28), (2.3, 1.32), (.13, 1.32), (-.05, 1.056), (-.46, .944), (-1.02, .827), (-1.10, .775), (-.70, .733), (.20, .760), (1.00, .702), (1.62, .607), (1.90, .550)]
        shell, _ = pocket(shell, prism(big, 'x', -1.2, 1.2, [0, 0, 0, .10, .5, .06, .02, .5, .5, .5, .5, 0]), .005, M['gloss'], 1)
    k = prism(dlo, 'x', -1.2, 1.2, [0, 0, 0, .10, .5, .04, .016, .5, .5, .5, .5, 0] if midq else .001)
    glass = skin_patch(can0, k)
    glass.v -= vertex_normals(glass) * .003
    shell = cut(shell, k, mat=M['gloss'], tag=T['dlo'])
    if midq:   # airbrake well
        ab = lambda g: [(-.215 + g, -.60 - g), (.215 - g, -.60 - g), (.150 - g, -1.30 + g), (-.150 + g, -1.30 + g)]
        shell, _ = pocket(shell, prism(ab(0), 'z', .78, 1.4, .035), .034, M['carbonsat'], T['brake'])
        # channel for the needle light
        ys = np.linspace(-1.40, -2.77, 24 if hiq else 10)
        P = np.array([top(cs, 0, y) for y in ys]); N = np.tile([0, .18, 1.], (len(P), 1))
        shell = cut(shell, groove_cutter(P, N, .034, .014), mat=M['gap'], tag=20)
    shell = boolean(shell, offset(b0, -.018), 'DIFFERENCE')
    shell = shell.select(~shell._from_b)
    c.add(shell)
    glass = boolean(solidify(glass, .004), offset(b0, -.004), 'DIFFERENCE') if False else glass
    c.add(glass.set(M['glass']))
    if midq:
        # two thin hoops hold the bubble; between them the door
        for y, w in ((1.02, .020), (.10, .026)):
            hp = boolean(boolean(offset(can0, .0035), prism([(y - w, 0), (y + w, 0), (y + w - .16, 1.3), (y - w - .16, 1.3)], 'x', -1.2, 1.2, .001), 'INTERSECT'), offset(can0, -.012), 'DIFFERENCE')
            hp = boolean(hp, prism([(p[0], p[1]) for p in dlo], 'x', -1.2, 1.2, .001), 'INTERSECT')
            c.add(hp.set(M['gloss']))
        if hiq:
            for P, N in cut_loops(shell, T['dlo']):
                if len(P) > 8:
                    P, N = resample(P, .045, True, N)
                    c.add(bead(P, N, .0045, mat=M['gloss'], n=6))
            for P, N in cut_loops(shell, T['brake']):
                if len(P) > 8:
                    P, N = resample(P, .04, True, N)
                    c.add(bead(P, N, .004, mat=M['paint'], n=6))
        for i in range(4 if hiq else 2):   # ribs in the well
            y = -.74 - i * .14 * (1 if hiq else 2)
            c.add(sweep([top(cs, x, y) - [0, 0, .031] for x in np.linspace(-.155 + .012 * i, .155 - .012 * i, 7)], [(-.007, 0), (.007, 0), (.007, .010), (-.007, .010)], up=(0, 0, 1), mat=M['dark']))
    # airbrake: a leaf of the back that stands up, brake bar on its underside
    piv = top(cs, 0, -.61) - [0, 0, .010]
    c.bone('wing', piv)
    if midq:
        leaf = solidify(skin_patch(can0, prism(ab(.005), 'z', .78, 1.4, .032)), .012)
        fn = unit(leaf.face_normals())
        leaf.mat[fn[:, 2] < -.5] = M['carbon']
        c.add(leaf, bone='wing')
        for y, hw, m_, r in ((-1.255, .135, 'e_brake', .0065), (-1.10, .150, 'e_brake', .0045)):
            z = top(cs, 0, y)[2]
            zz = lambda x: top(cs, x, y)[2] - .0165
            c.add(sweep([(x, y, zz(x)) for x in np.linspace(-hw, hw, 7)], ellipse(r, .004, 6, 3), up=(0, 0, -1), mat=M[m_]), bone='wing')
        for s in (1, -1):
            p = top(cs, .09 * s, -.80)
            c.add(tube([p - [0, 0, .030], top(cs, .09 * s, -.98) - [0, 0, .021]], .006, 8, mat=M['chrome']), bone='wing')
    # needle light: along the back, over the tip, down the stern
    ys = np.linspace(-1.42, -2.72, 14 if hiq else 7 if midq else 4)
    P = np.array([top(cs, 0, y) + [0, 0, -.004] for y in ys])
    P = np.vstack([P, [(0, -2.785, P[-1, 2] - .035), (0, -2.800, .52), (0, -2.797, .40)]])
    U = np.vstack([np.tile([0, 0, 1.], (len(ys), 1)), [(0, -.8, .6), (0, -1, 0), (0, -1, -.1)]])
    c.add(sweep(P, ellipse(.0105, .0085, 8, 3), up=U, mat=M['e_tail'], scale=np.concatenate([np.linspace(.45, 1.1, len(ys)), [1.5, 1.7, 1.2]])))
    if midq:
        c.add(sweep([(0, -2.70, .60), (0, -2.768, .565), (0, -2.782, .50), (0, -2.775, .385)], ellipse(.034, .014, 8, 3), up=(0, -1, .1), mat=M['gloss']))

    # ── interior
    if midq:
        hip = (0, .22, .285)
        pb, ph, pv = pilot(hip, 24, .95)
        c.add(pb); c.bone('head', pv); c.add(ph, bone='head')
        c.add(seat((0, .17, .285), 24, .95))
        c.add(box((0, 1.03, .60), (.92, .20, .07), .03, mat=M['interior']))
        c.add(box((0, .925, .640), (.36, .012, .045), .004, axis='y', mat=M['e_hud']).rot('x', -25, (0, .925, .640)))
        if hiq:
            c.add(tube(catmull([(.47, -.20, .66), (.36, -.22, .90), (0, -.23, .995), (-.36, -.22, .90), (-.47, -.20, .66)], 5), .014, 8, mat=M['accent']))
            c.add(box((0, -.42, .70), (.60, .30, .14), .04, mat=M['carbonsat']))

    # ── nacelles
    n = n0
    RI, CZ = RR * .72, RR
    sk = prism(spat(), 'x', RX - RW / 2 - .045, 1.5, [.001, .10, .10, .001])
    n = cut(n, sk, mat=M['gap'], tag=T['arch'])
    YE = -2.10
    cone = boolean(n, halfspace('y', -4, YE), 'INTERSECT')
    n = boolean(n, halfspace('y', YE + (.007 if midq else 0), 3), 'INTERSECT')
    pe = np.array([CX(-2.28), -2.335, .492])
    cone = cut(cone, lathe([(0, -.3), (.121, -.3), (.121, .22), (0, .22)], segs(48, 12), 'y', M['gap'], angle=50).move(pe[0], -2.25, pe[2]), tag=T['tail'])
    cone.mat[cone.mat == M['paint']] = M['burnt']
    if midq:
        c.add(_ringband(n0, YE + .0035, .010))
        # slots over the wheel let the pressure out; they glow with the thrust
        for i in range(5 if hiq else 3):
            y = -.700 - i * .085 * (1 if hiq else 1.8)
            gk = prism([(.735, y + .018), (.875, y - .022), (.875, y - .052), (.735, y - .012)], 'z', .5, 1.2, .010)
            n, _ = pocket(n, gk, .026, M['gap'], T['vent'], floor=M['e_accent'])
        fl = lambda g: [(.690 + g, -1.665 - g), (.905 - g, -1.665 - g), (.865 - g, -1.985 + g), (.690 + g, -1.985 + g)]
        n, _ = pocket(n, prism(fl(0), 'z', .5, 1.2, .025), .024, M['carbonsat'], 0)
        n = groove(n, ns, [(.02, .10), (.02, .40), (-.06, .66)], 'right')
        n = groove(n, ns, [(-1.70, .10), (-1.69, .45), (-1.62, .72)], 'right')
        # NACA inlet on the inner cheek feeds the thruster
        nk = prism([(-.30, .43), (-.56, .50), (-.72, .53), (-.72, .33), (-.56, .36)], 'x', .2, .80, .015)
        n, _ = pocket(n, nk, .05, M['gap'], T['side'])
    c.add(n, n.mirrored()); c.add(cone, cone.mirrored())
    if hiq:
        for tag, r, mat in ((T['arch'], .0055, M['paint']), (T['vent'], .004, M['paint'])):
            for P, N in cut_loops(n, tag):
                if len(P) > 8:
                    P, N = resample(P, .04, True, N)
                    c.add(bead(P, N, r, mat=mat, n=6).sym())
    # spats: swing up in grav-lock
    sh = boolean(boolean(n0, offset(n0, -.015), 'DIFFERENCE', mat=M['carbon']), prism(spat(.006), 'x', .90, 1.5, [.001, .094, .094, .001]), 'INTERSECT')
    if midq:   # the ring light shows through a C-shaped slot
        a = np.radians(np.linspace(128, 412, segs(48, 14)))
        ro, ri = RI - .012, RI - .044
        ar = np.vstack([np.column_stack([RY + ro * np.cos(a), CZ + ro * np.sin(a)]), np.column_stack([RY + ri * np.cos(a[::-1]), CZ + ri * np.sin(a[::-1])])])
        sh = cut(sh, _flat(ar, .85, 1.5), mat=M['gloss'], tag=T['dlo'])
        if hiq:
            for P, N in cut_loops(sh, T['dlo']):
                if len(P) > 8 and P[:, 0].mean() > 0:
                    pass
    hz = .742
    hx = ns.hit((3, RY, hz), (-1, 0, 0))[0][0] - .010
    for s, nm in ((1, 'coverR'), (-1, 'coverL')):
        c.bone(nm, (hx * s, RY, hz))
        m = sh if s > 0 else sh.mirrored()
        c.add(m, bone=nm)
        if midq:
            for y in (-1.02, -1.40):
                h = ns.hit((3, y, hz - .03), (-1, 0, 0))[0]
                c.add(box((( h[0] - .035) * s, y, hz - .035), (.030, .05, .05), .008, axis='y', mat=M['dark']), bone=nm)
            # running light on the edge that becomes the wing tip
            e = np.array([ns.hit((3, y, .185 + .30 * max(0, -1.25 - y)), (-1, 0, 0))[0] for y in np.linspace(-.80, -1.60, 9)])
            c.add(sweep(e * [s, 1, 1] + [.001 * s, 0, 0], ellipse(.0045, .0035, 6), up=(s, 0, 0), mat=M['e_tail2']), bone=nm)
    # thrusters with a brow of light
    nz = []
    for i, s in enumerate((1, -1)):
        Rn = .112
        z = nozzle(Rn, .24, 14)
        p = pe * [s, 1, 1]
        c.add(z['body'].move(*p)); c.bone(f'petal{i}', p)
        if z['petals']:
            c.add(z['petals'].move(*p), bone=f'petal{i}')
        nz.append(dict(p=p.tolist(), r=Rn, bone=f'petal{i}'))
        a = np.radians(np.linspace(-8, 188, segs(30, 9)))
        br = np.stack([p[0] + .1405 * np.cos(a), np.full(len(a), -2.300), p[2] + .004 + .1300 * np.sin(a)], -1)
        c.add(sweep(br, ellipse(.0085, .0075, 8, 3), up=(0, -1, 0), mat=M['e_tail']))
        if midq:
            nm = 'flapR' if s > 0 else 'flapL'
            h = ns.hit((.79, -1.668, 3), (0, 0, -1))[0]
            c.bone(nm, (h[0] * s, h[1], h[2] - .006))
            fp = solidify(skin_patch(n0, prism(fl(.004), 'z', .5, 1.2, .022)), .010)
            c.add(fp if s > 0 else fp.mirrored(), bone=nm)
            te = np.array([ns.hit((x, -1.972, 3), (0, 0, -1))[0] for x in np.linspace(.71, .85, 5)]) * [s, 1, 1]
            c.add(sweep(te + [0, 0, .002], ellipse(.004, .003, 6), up=(0, 0, 1), mat=M['e_tail2']), bone=nm)

    # ── what joins the three hulls
    br = wing([(.24, -.50, .700, 1.22, 1.0, .050, .0), (.44, -.60, .705, 1.06, 1.0, .046, .0), (.66, -.72, .712, .90, 1.0, .046, .0)], M['paint'], n=16, spanwise=5)
    c.add(br.sym())
    if midq:
        for s in (1, -1):
            c.add(sweep([(.30 * s, -1.727, .727), (.45 * s, -1.668, .726), (.60 * s, -1.622, .727)], ellipse(.0045, .005, 6), up=(0, -1, 0), mat=M['e_tail2']))
    flr = [(0, 1.08), (.52, 1.02), (.80, .84), (.93, .66), (1.03, .20), (1.045, -1.30), (.98, -1.72), (.62, -1.80), (0, -1.80)]
    c.add(prism(flr + [(-x, y) for x, y in flr[-2:0:-1]], 'z', .088, .108, .05, bevel=.005, mat=M['carbon']))
    spl = [(0, 2.475), (.36, 2.425), (.62, 2.275), (.80, 2.04), (.90, 1.80), (.86, 1.78), (0, 1.78)]
    c.add(prism(spl + [(-x, y) for x, y in spl[-2:0:-1]], 'z', .098, .114, .03, bevel=.004, mat=M['carbon']))
    c.add(diffuser(-1.70, -2.34, .098, .345, .50, 5 if hiq else 3, M['carbon'], drop=.40))
    if midq:
        for s in (1, -1):
            c.add(airfoil_plate([(.86, .100), (.80, .170), (.10, .150), (-.66, .150), (-.70, .100)], 'x', .012, .015).move(1.030 * s, 0, 0).rot('z', 0))
            c.add(airfoil_plate([(2.20, .11), (2.12, .20), (1.90, .235), (1.84, .11)], 'x', .010, .02).rot('z', 24 * s, (0, 2.0, 0)).move(.80 * s, 0, 0))
            c.add(pod((.845 * s, .90, .885), s, .17, .062, .045, stalk=(.66 * s, .80, .745)))
            c.add(sweep([(.505 * s, -1.72, .13), (.505 * s, -2.05, .235), (.505 * s, -2.33, .355)], [(-.006, -.05), (.006, -.05), (.006, .03), (-.006, .03)], up=(0, 0, 1), mat=M['carbon']))

    c.wheels(dict(x=FX, y=FY, r=FR, w=FW, inner=(.36, FY, .34), style='slick', rim='turbine', pitches=36, fold=dict(x=.18, y=.27, out=.24)),
             dict(x=RX, y=RY, r=RR, w=RW, inner=(.31, RY, .40), style='slick', rim='none', pitches=38, arm_r=.013, fold=dict(x=.26, y=.27, out=.34)))
    c.meta.update(size=[2.10, 1.08, 5.24], nozzles=nz, tail=[[-.75, -2.30, .50], [.75, -2.30, .50]], head=[[-.6, 2.0, .48], [.6, 2.0, .48]],
                  wing=dict(brake=52, boost=0), flap=dict(drift=30), cover=dict(open=99), gravLift=.10)
    return c


def _fix(m):
    from parts import _fixout
    return m.flip() if (m.face_normals()[:, 2]).sum() < 0 else m


def _flat(outline, a, b):
    """Prism along x straight from a dense outline (no corner rounding)."""
    r = lambda x: np.column_stack([np.full(len(outline), x), outline])
    return ring_loft([r(a), r(b)], mat=M['gloss'], smooth=30)


def _ringband(m, y, w):
    """Dark sleeve in the joint between nacelle and tail cone."""
    return boolean(offset(m, -.006), halfspace('y', y - w, y + w), 'INTERSECT').set(M['gap']).sym()


if __name__ == '__main__':
    import studio, sys, time
    t = time.time()
    K.set_quality(.5 if 'fast' in sys.argv else 1)
    c = build()
    m = c.whole()
    print('tris', m.ntris, time.time() - t)
    out = '/Users/cnbjbj/orca/projects/afterglow-gp/shots/cars/form/selkie'
    # one sheet per run: Blender does not survive a second scene in the same process
    if 'z' in sys.argv:
        studio.sheet(m, out + '_z.png', ('r34', 'f34', 'top', 'side'), 'zebra', w=960, h=540)
    elif 'd' in sys.argv:
        studio.sheet(m, out + '_d.png', ('r34c', 'f34c', (20, 9, 5.0, 36, (0, 1.4, .45)), (0, 14, 5.0, 36, (0, 1.4, .45))), w=1100, h=700, paint=(.30, .22, .55))
    else:
        studio.sheet(m, out + '_a.png', ('r34', 'f34', 'chase', 'side', 'top', 'rlow'), w=960, h=540, paint=(.30, .22, .55))
