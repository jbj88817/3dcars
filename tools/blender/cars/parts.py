"""Shared mechanical parts: hubless wheels, arms, nozzles, pilots, lamps, wings, hardware."""
from kernel import *
import kernel as K
from mats import M


def hi():
    return K.Q >= .75


def mid():
    return K.Q >= .3


def plain(c, s, mat=0):
    """Unbevelled block for small hardware."""
    x, y, z = np.asarray(s, float) / 2
    v = [(-x, -y, -z), (x, -y, -z), (x, y, -z), (-x, y, -z), (-x, -y, z), (x, -y, z), (x, y, z), (-x, y, z)]
    f = [0, 3, 2, 1, 4, 5, 6, 7, 0, 1, 5, 4, 1, 2, 6, 5, 2, 3, 7, 6, 3, 0, 4, 7]
    return Mesh(np.array(v) + np.asarray(c, float), f, [4] * 6, mat=mat)


# ───────────────────────── Wheel ─────────────────────────
def tread(r, w, pitches=40, depth=.011, style='slick'):
    """Tread band as a height field whose grid lines follow the grooves. Groove floors glow with the drift tier."""
    n = max(10, int(round(pitches * (1 if hi() else .36 if mid() else .3))))
    hw = w / 2 - .018
    crown = lambda x: r - .006 * (x / hw) ** 2 - .010 * np.abs(x / hw) ** 6
    g = {'slick': .010, 'arrow': .014, 'block': .024}[style]
    if not mid():
        depth = 0
    # lateral columns
    if style == 'slick':
        c = .34 * hw
        xs = [(-hw, 0), (-c - g, 0), (-c - g * .8, 1), (-c, 1), (-c + g * .2, 0), (0, 0), (c - g * .2, 0), (c, 1), (c + g * .8, 1), (c + g, 0), (hw, 0)]
        sl, wid, skew = [(.78, .10)], None, .55
    elif style == 'arrow':
        c = .16 * hw; e = .62 * hw
        xs = [(-hw, 0), (-e - g, 0), (-e - g * .7, 1), (-e, 1), (-e + g * .3, 0), (-c, 0), (-c + g * .3, 1), (c - g * .3, 1), (c, 0), (e - g * .3, 0), (e, 1), (e + g * .7, 1), (e + g, 0), (hw, 0)]
        skew = .9
    else:
        c = .0; e = .52 * hw
        xs = [(-hw, 0), (-e - g * .6, 0), (-e - g * .4, 1), (-e + g * .4, 1), (-e + g * .6, 0), (-g * .6, 0), (-g * .4, 1), (g * .4, 1), (g * .6, 0), (e - g * .6, 0), (e - g * .4, 1), (e + g * .4, 1), (e + g * .6, 0), (hw, 0)]
        skew = .5
    if not mid():
        xs = [(-hw, 0), (0, 0), (hw, 0)]
    X = np.array([a for a, _ in xs]); G = np.array([b for _, b in xs], bool)
    # pitch rows: (phase, groove)
    pr = {'slick': [(0, 0), (.80, 0), (.82, 1), (.98, 1)], 'arrow': [(0, 0), (.70, 0), (.73, 1), (.97, 1)], 'block': [(0, 0), (.62, 0), (.68, 1), (.94, 1)]}[style]
    if not mid():
        pr = [(0, 0)]
    nr = len(pr) * n
    ph = np.concatenate([(np.array([p for p, _ in pr]) + i) / n for i in range(n)])
    gr = np.tile(np.array([b for _, b in pr], bool), n)
    lat = np.ones(len(X), bool)
    if style == 'slick':
        lat = np.abs(X) > .30 * hw            # cross slots only on the shoulders
    PH = ph[:, None] + (np.abs(X) / hw)[None] * skew / n * (1 if style != 'block' else 0)
    if style == 'block':
        PH = PH + ((np.arange(len(X)) // 4) % 2)[None] * .5 / n
    groove = (gr[:, None] & lat[None]) | G[None]
    R = crown(X)[None] - depth * groove
    th = PH * 2 * math.pi
    V = np.stack([np.broadcast_to(X, R.shape), R * np.cos(th), R * np.sin(th)], -1)
    k = len(X)
    i, j = np.meshgrid(np.arange(nr), np.arange(k - 1), indexing='ij')
    i, j = i.ravel(), j.ravel()
    i2 = (i + 1) % nr
    f = np.stack([i * k + j, i * k + j + 1, i2 * k + j + 1, i2 * k + j], 1)
    gf = groove.ravel()[f]
    mat = np.where(gf.all(1) & (depth > 0), M['e_tread'], M['rubber'])
    m = Mesh(V.reshape(-1, 3), f.ravel(), np.full(len(f), 4), mat=mat)
    fn = m.face_normals()
    if (fn * (m.v[f].mean(1) * [0, 1, 1])).sum() < 0:
        m = Mesh(m.v, f[:, ::-1].ravel(), m.fs, mat=mat)
    return m.smooth(28)


def wheel(r=.36, w=.34, ri=None, style='slick', pitches=44, rim='blade', dish=.0):
    """Hubless wheel, axis +X, outer face at +X. Returns dict of meshes for the bones spin / blades / hub."""
    ri = ri or r * .72
    h = w / 2
    S = segs(56, 14)
    out = {}
    # tyre carcass (sidewalls and beads)
    side = lambda s: [(r - .0165, s * (h - .0181)), (r - .024, s * (h - .0095)), (r - .040, s * (h - .003)), (r - .040 - (r - ri) * .25, s * h),
                      (ri + (r - ri) * .30, s * (h - .003)), (ri + .012, s * (h - .010)), (ri + .008, s * (h - .016)), (ri - .002, s * (h - .017))]
    sp = side(1)
    if not hi():
        sp = [sp[0], sp[2], sp[4], sp[-1]] if mid() else [sp[0], sp[-1]]
    mats = [M['rubber']] * (len(sp) - 1)
    tyre = [tread(r, w, pitches, style=style)]
    for s in (1, -1):
        q = [(a, b * s) for a, b in sp]
        t = lathe(q, S, 'x', angle=50, mats=mats)
        # outward: face normals should point away from the tyre centre line
        c = np.array([0, 1, 1.]) * t.v[t.fv.reshape(-1, 4)].mean(1)
        cc = unit(c) * (ri + r) / 2
        if (t.face_normals() * (t.v[t.fv.reshape(-1, 4)].mean(1) - cc)).sum() < 0:
            t.flip()
        tyre.append(t)
        if hi():   # raised compound bands: two arcs per side
            for a0 in (20, 200):
                y0, y1 = ri + (r - ri) * .44, ri + (r - ri) * .56
                b = lathe([(y0, s * (h - .0008)), (y0 + .001, s * (h + .0022)), (y1 - .001, s * (h + .0022)), (y1, s * (h - .0008))], segs(26, 6), 'x', M['accent'], arc=(a0, a0 + 78))
                b = _outward(b, s)
                tyre.append(b)
    # rim: outer face ring with a recessed glowing channel, barrel, inner face
    rb = ri - .062                       # inner bore
    gl = [(ri - .002, h - .017), (ri - .006, h - .006), (ri - .016, h - .004), (ri - .019, h - .013), (ri - .039, h - .015), (ri - .042, h - .005), (ri - .055, h - .009), (rb, h - .022)]
    gm = [M['steel'], M['steel'], M['dark'], M['e_ring'], M['dark'], M['steel'], M['dark']]
    if not mid():
        gl = [gl[0], gl[3], gl[4], gl[-1]]; gm = [M['dark'], M['e_ring'], M['dark']]
    bore = [(rb, h - .022), (rb + .010, h - .05), (rb + .010, .022), (rb + .004, .014), (rb + .004, -.014), (rb + .010, -.022), (rb + .010, -h + .05), (rb, -h + .022)]
    bm = [M['dark'], M['carbon'], M['dark'], M['e_ring'], M['dark'], M['carbon'], M['dark']]
    if not hi():
        bore = [bore[0], bore[-1]]; bm = [M['carbon']]
    back = [(a, -b) for a, b in gl[::-1]]
    prof = gl + bore[1:] + back[1:]
    pm = gm + bm + gm[::-1]
    rimm = lathe(prof, S, 'x', angle=30, mats=pm)
    if _vol(rimm) > 0:   # open shell seen from the bore side: normals must point away from the tyre
        pass
    c = rimm.v[rimm.fv.reshape(-1, 4)].mean(1)
    rad = unit(c * [0, 1, 1]) * (ri + .02)
    if (rimm.face_normals() * (c - rad)).sum() < 0:
        rimm.flip()
    spin = [tyre, rimm]
    if hi():
        n = 18
        bl = []
        for i in range(n):   # magnet shoes round the bore: they make the spin readable
            a = 360 / n * i
            b = plain((h * .52, 0, rb + .002), (h * .55, .030, .016), M['steel'])
            b2 = plain((-h * .52, 0, rb + .002), (h * .55, .030, .016), M['steel'])
            bl.append(join(b, b2).rot('x', a))
        spin.append(bl)
        # spokes: short swept blades that stop before the centre, so the wheel still reads as hubless
        nb = {'blade': 9, 'claw': 5, 'mono': 12, 'block': 6, 'turbine': 15, 'fork': 10}.get(rim, 0)
        rin = {'blade': .60, 'claw': .52, 'mono': .74, 'block': .62, 'turbine': .40, 'fork': .56}.get(rim, 1) * rb
        for i in range(nb):
            a = 360 / nb * i
            path = [(h - .030, 0, rb + .004), (h - .038, .016, (rb + rin) / 2 + .01), (h - .062, .055 if rim != 'block' else .0, rin)]
            if rim == 'fork':          # pairs that lean towards each other
                a = 72 * (i // 2) + (11 if i % 2 else -11)
                path = [(h - .026, 0, rb + .004), (h - .040, -.004 if i % 2 else .004, (rb + rin) / 2), (h - .070, -.022 if i % 2 else .022, rin)]
            wd = {'blade': .017, 'claw': .030, 'mono': .010, 'block': .036, 'turbine': .026, 'fork': .013}[rim]
            s = sweep(catmull(path, 3), ellipse(wd, .008, 6, 3), up=(1, 0, 0), scale=np.linspace(1.15, .35, 7), mat=M['steel'] if rim in ('mono',) else M['gold'] if rim == 'fork' else M['dark'])
            spin.append(s.rot('x', a))
    elif mid():
        nb = {'blade': 9, 'claw': 5, 'mono': 12, 'block': 6, 'turbine': 11, 'fork': 5}.get(rim, 0)
        for i in range(nb):
            p = Mesh([(h - .03, -.016, rb + .005), (h - .03, .016, rb + .005), (h - .06, .055, rb * .62)], [0, 1, 2], [3], mat=M['dark'])
            q = p.copy().flip()
            spin.append(join(p, q).rot('x', 360 / nb * i))
    out['spin'] = join(spin)
    # static stator: a clamp that rides inside the bore, coloured like a brake caliper
    if mid():
        st = []
        ra = rb - .006
        prof = [(ra, -h * .75), (ra, h * .52), (ra - .012, h * .62), (ra - .036, h * .55), (ra - .046, h * .35), (ra - .046, -h * .75)]
        st.append(_solid_arc(prof, 205, 287, segs(20, 5), M['dark']))
        if hi():   # maker's colour only as a thin inlay on the clamp
            st.append(_solid_arc([(ra - .016, h * .50), (ra - .016, h * .632), (ra - .027, h * .612), (ra - .027, h * .50)], 222, 270, 12, M['accent']))
        c2 = _solid_arc([(ra, -h * .75), (ra, h * .1), (ra - .02, h * .16), (ra - .03, -h * .75)], 20, 160, segs(26, 5), M['dark'])
        st.append(c2)
        if hi():
            for a in (214, 230, 246, 262, 278):  # cooling fins on the clamp
                st.append(box((h * .30, 0, ra - .047), (h * .55, .007, .014), .002, mat=M['dark']).rot('x', a - 90))
        # carrier plate on the inboard side
        pl = prism(_star(ra - .01, .06, 3), 'x', -h * .80, -h * .62, .02, mat=M['dark'], bevel=.004)
        st.append(pl)
        st.append(lathe([(0, -h * .55), (.045, -h * .55), (.055, -h * .62), (.055, -h * 1.02), (0, -h * 1.02)], segs(20, 8), 'x', M['titan']))
        st[-1] = _fixout(st[-1])
        out['hub'] = join(st)
        # rotor: fan that grows into the bore in grav-lock
        n = 9 if hi() else 6
        bl = []
        for i in range(n):
            path = [(0, 0, .035), (0.0, .02, rb * .5), (0, .055, rb - .004)]
            s = sweep(catmull(path, 3 if hi() else 1), [(-.034, -.003), (.030, -.005), (.034, .0), (.030, .004), (-.034, .003)], up=(.75, -.66, 0), scale=np.linspace(.8, 1.25, 7 if hi() else 3), mat=M['titan'])
            bl.append(s.rot('x', 360 / n * i))
        bl.append(_fixout(lathe([(0, .035), (.030, .028), (.045, .0), (.030, -.028), (0, -.035)], segs(18, 6), 'x', M['e_ring'])))
        out['blades'] = join(bl)
    return out


def _star(r, r2, n):
    p = []
    for i in range(n * 2):
        a = math.pi / n * i + math.pi / 2
        q = r if i % 2 == 0 else r2
        if i % 2 == 0:
            p += [(q * math.cos(a - .16), q * math.sin(a - .16)), (q * math.cos(a + .16), q * math.sin(a + .16))]
        else:
            p.append((q * math.cos(a), q * math.sin(a)))
    return p


def _vol(m):
    T, _ = m.tris()
    p = m.v[m.fv[T]]
    return (np.cross(p[:, 0], p[:, 1]) * p[:, 2]).sum()


def _fixout(m):
    return m.flip() if _vol(m) < 0 else m


def _outward(m, s):
    """Flip so that the average normal points to +-X."""
    return m.flip() if m.face_normals()[:, 0].sum() * s < 0 else m


def _solid_arc(prof, a0, a1, seg, mat):
    """Lathed arc segment with end caps, solid."""
    p = np.asarray(prof, float)
    th = np.radians(np.linspace(a0, a1, seg + 1))
    rings = np.stack([np.stack([p[:, 1], p[:, 0] * math.cos(t), p[:, 0] * math.sin(t)], -1) for t in th])
    return ring_loft(rings, mat=mat, smooth=30)


# ───────────────────────── Suspension ─────────────────────────
def arm(a, b, r=.012, flat=2.4, n=10, mat=None):
    """Aero-section link from a to b."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    mat = M['carbon'] if mat is None else mat
    d = unit(b - a)
    up = np.array([0, 0, 1.])
    p = [a, a + (b - a) * .08, a + (b - a) * .5, a + (b - a) * .92, b]
    s = sweep(p, ellipse(r * flat, r, n), up=up, scale=np.array([[.6, 1.1], [1, 1], [1, 1], [1, 1], [.6, 1.1]]), mat=mat)
    return s


def damper(a, b, r=.022):
    a, b = np.asarray(a, float), np.asarray(b, float)
    d = b - a
    parts = [tube([a, a + d * .5], r * .75, 12, mat=M['gold']), tube([a + d * .45, b], r * .38, 10, mat=M['chrome'])]
    if hi():
        L = np.linalg.norm(d)
        t = np.linspace(0, 1, 60)
        f, u, s = K._frames(np.array([a, b]), None, False)
        turns = 7
        P = a + d * (.12 + .76 * t)[:, None] + (np.cos(t * turns * 2 * math.pi)[:, None] * u[0] + np.sin(t * turns * 2 * math.pi)[:, None] * s[0]) * r * 1.35
        parts.append(tube(P, r * .2, 6, mat=M['accent']))
    return join(parts)


# ───────────────────────── Thrusters ─────────────────────────
def nozzle(R=.11, depth=.22, petals=12, housing=True, squash=1.0):
    """Axis -Y (points backwards), exit plane at y=0. Returns dict: body (fixed), petals (scaled about the axis)."""
    S = segs(48, 10)
    out = []
    # sleeve
    pr = [(R * 1.10, .06), (R * 1.13, .0), (R * 1.10, -.022), (R * 1.02, -.026), (R * .99, -.012), (R * .97, .05), (R * .80, depth * .7), (R * .72, depth)]
    mt = [M['titan'], M['burnt'], M['burnt'], M['burnt'], M['burnt'], M['dark'], M['e_nozzle']]
    if not mid():
        pr = [pr[1], pr[3], pr[-1]]; mt = [M['burnt'], M['e_nozzle']]
    sl = lathe(pr, S, 'y', angle=40, mats=mt)
    c = sl.v[sl.fv.reshape(-1, 4)].mean(1)
    core = unit(c * [1, 0, 1]) * R * 1.05
    if (sl.face_normals() * (c - core - [0, .0, 0])).sum() < 0:
        sl.flip()
    out.append(sl)
    # hot plate with stator vanes
    disc = lathe([(0, depth * .92), (R * .3, depth * .96), (R * .73, depth)], S, 'y', M['e_nozzle'])
    if disc.face_normals()[:, 1].sum() > 0:
        disc.flip()
    out.append(disc)
    if mid():
        nv = 14 if hi() else 7
        for i in range(nv):
            b = box((0, depth * .72, R * .50), (.006, depth * .34, R * .52), .002, axis='z', mat=M['burnt'])
            out.append(b.rot('z', 14, (0, depth * .72, 0)).rot('y', 360 / nv * i))
        cone = lathe([(0, -.0), (R * .10, .03), (R * .20, depth * .45), (R * .24, depth * .9)], segs(24, 8), 'y', M['burnt'])
        out.append(_fixout_axis(cone))
    pet = []
    if mid():
        n = petals if hi() else petals // 2
        for i in range(n):
            a = 360 / n
            w = math.radians(a) * .56
            rs = []
            for (rr, y, tk) in ((R * .955, .035, .006), (R * .93, -.02, .006), (R * .80, -.075, .004), (R * .77, -.088, .003)):
                ring = []
                m_ = 4 if hi() else 2
                for t in np.linspace(-w, w, m_):
                    ring.append((rr * math.sin(t), y, rr * math.cos(t)))
                for t in np.linspace(w, -w, m_):
                    ring.append(((rr - tk) * math.sin(t), y, (rr - tk) * math.cos(t)))
                rs.append(ring)
            p = ring_loft(rs, mat=M['burnt'], smooth=30)
            pet.append(p.rot('y', a * i).scale(1 + .012 * (i % 2)))
    res = {'body': join(out), 'petals': join(pet) if pet else None}
    if squash != 1.0:
        res = {k: (v.scale(1, 1, squash) if v is not None else None) for k, v in res.items()}
    return res


def _fixout_axis(m):
    c = m.v[m.fv]
    fc = np.add.reduceat(c, m.face_start(), axis=0) / m.fs[:, None]
    return m.flip() if (m.face_normals() * (fc * [1, 0, 1])).sum() < 0 else m


# ───────────────────────── Cockpit ─────────────────────────
def pilot(pos=(0, 0, .5), lean=14, scale=1.0, yoke=True):
    """Seated pilot. pos = hip point. Returns (body mesh, helmet mesh, helmet pivot)."""
    b = []
    S = segs(20, 8)
    def blob(c, s, mat, n=S, p=2.3):
        t = np.linspace(-1, 1, max(6, n // 2 + 1))
        rings = []
        for q in t:
            k = max(.02, (1 - abs(q) ** p) ** (1 / p))
            e = ellipse(s[0] * k, s[1] * k, n)
            rings.append(np.column_stack([e, np.full(len(e), q * s[2])]))
        return ring_loft(rings, mat=mat, smooth=60).move(*c)
    b.append(blob((0, .02, .24), (.175, .115, .23), M['suit']))            # torso
    b.append(blob((0, .01, .40), (.225, .085, .075), M['suit']))           # shoulders
    for s in (1, -1):
        b.append(tube(catmull([(s * .20, .02, .40), (s * .245, .13, .27), (s * .17, .30, .27), (s * .13, .37, .30)], 4), .042, 10, scale=np.linspace(1.15, .8, 13), mat=M['suit']))
        b.append(blob((s * .125, .385, .305), (.034, .042, .036), M['plastic'], 10))
        b.append(tube(catmull([(s * .10, .02, .06), (s * .13, .30, .16), (s * .11, .62, .02)], 4), .062, 10, scale=np.linspace(1.2, .75, 9), mat=M['suit']))
        if hi():
            b.append(sweep(catmull([(s * .10, -.05, .47), (s * .085, .10, .36), (s * .05, .125, .10)], 4), [(-.022, -.003), (.022, -.003), (.022, .003), (-.022, .003)], up=(0, 1, 0), mat=M['accent']))
    if yoke:
        b.append(box((0, .40, .30), (.20, .025, .085), .012, axis='y', mat=M['plastic']))
        b.append(box((0, .384, .305), (.10, .004, .05), .004, axis='y', mat=M['e_hud']))
        for s in (1, -1):
            b.append(tube([(s * .115, .398, .255), (s * .125, .392, .30), (s * .115, .398, .345)], .014, 8, mat=M['plastic']))
        b.append(tube([(0, .42, .30), (0, .60, .26)], .018, 8, mat=M['dark']))
    body = join(b)
    # helmet: egg shell, visor patch, crest
    n = segs(28, 10)
    t = np.linspace(-1, 1, max(8, n // 2 + 1))
    rings = []
    for q in t:
        k = math.sqrt(max(1e-4, 1 - abs(q) ** 2.25))
        e = ellipse(.115 * k, (.145 - .012 * q) * k, n, 2.15)
        rings.append(np.column_stack([e[:, 0], e[:, 1] - .01 * (q < 0) * q * -1, np.full(len(e), q * .135)]))
    shell = ring_loft(rings, mat=M['helmet'], smooth=60)
    f = np.repeat(np.arange(len(shell.fs)), shell.fs)
    cen = np.zeros((len(shell.fs), 3)); np.add.at(cen, f, shell.v[shell.fv]); cen /= shell.fs[:, None]
    vis = (cen[:, 1] > .035) & (cen[:, 2] > -.035) & (cen[:, 2] < .052)
    shell.mat[vis] = M['visor']
    hel = [shell]
    if hi():
        hel.append(sweep(catmull([(0, .06, .118), (0, -.04, .132), (0, -.13, .07), (0, -.15, -.02)], 5), [(-.012, -.01), (.012, -.01), (.006, .014), (-.006, .014)], up=(0, .3, 1), mat=M['ink']))
        hel.append(tube(ellipse_path(.112, .135, -.092), .009, 6, closed=True, mat=M['plastic']))
    hel = join(hel)
    piv = np.array([0, -.005, .47])
    hel = hel.rot('x', -4).move(*(piv + [0, .012, .125]))
    r = rotm('x', lean)
    out = []
    for m in (body, hel):
        m = m.scale(scale)
        m.v = m.v @ r.T + np.asarray(pos)
        m.n = m.n @ r.T
        out.append(m)
    return out[0], out[1], (r @ (piv * scale)) + np.asarray(pos)


def ellipse_path(rx, ry, z, n=24):
    t = np.linspace(0, 2 * math.pi, segs(n, 8), endpoint=False)
    return np.stack([rx * np.cos(t), ry * np.sin(t), np.full(len(t), z)], -1)


def seat(pos=(0, 0, .5), lean=14, scale=1.0):
    rings = []
    for z, w, y, d in ((-.02, .19, .0, .05), (.10, .215, -.075, .06), (.30, .235, -.10, .06), (.46, .20, -.11, .055), (.56, .12, -.115, .05), (.66, .105, -.115, .045), (.70, .09, -.112, .03)):
        k = 9
        t = np.linspace(-1, 1, k)
        front = np.stack([t * w, y + .07 * np.abs(t) ** 2.5, np.full(k, z)], -1)
        back = np.stack([t[::-1] * w * 1.04, y - d + .05 * np.abs(t[::-1]) ** 2.5, np.full(k, z)], -1)
        rings.append(np.vstack([front, back]))
    m = ring_loft(rings, mat=M['interior'], smooth=50)
    base = box((0, .22, -.02), (.40, .5, .08), .03, mat=M['interior'])
    m = join(m, base).scale(scale)
    r = rotm('x', lean)
    m.v = m.v @ r.T + np.asarray(pos)
    m.n = m.n @ r.T
    return m


# ───────────────────────── Lamps, slats, hardware ─────────────────────────
def strip(P, N, w=.012, h=.006, mat=None, closed=False, r=2.6, housing=None):
    """Light blade lying on a curve; optional dark housing around it."""
    out = [sweep(P, ellipse(w / 2, h, 8, r), up=N, closed=closed, mat=M['e_tail'] if mat is None else mat)]
    if housing:
        out.append(sweep(P - N * h * .4, ellipse(w / 2 + housing, h * .7, 8, 4), up=N, closed=closed, mat=M['gloss']))
    return join(out)


def bolt(c, n, r=.008, h=.004, mat=None):
    m = _fixout(lathe([(0, h), (r * .8, h), (r, h * .5), (r, -h)], segs(10, 6), 'z', M['steel'] if mat is None else mat))
    return m.xf(frame(c, y=(0, 1, .01) if abs(unit(n)[1]) < .9 else (1, 0, 0), z=n))


def louvre(cutter_pts, axis, depth, n, body, angle=35, mat=None):
    raise NotImplementedError


def airfoil_plate(outline, axis, t=.014, r=.02, mat=None, bevel=None):
    """Flat plate (endplates, fins, splitters) with softened edges, centred on the plane."""
    return prism(outline, axis, -t / 2, t / 2, r, mat=M['carbon'] if mat is None else mat, bevel=t * .3 if bevel is None else bevel)


def pod(pos, side, L=.16, w=.055, h=.04, stalk=None, mat=None):
    """Camera pod instead of a mirror."""
    t = np.linspace(0, 1, 9)
    rings = []
    for q in t:
        k = math.sin(math.pi * min(1, max(.03, q * .93 + .05))) ** .55
        e = ellipse(w / 2 * k, h / 2 * k, 14, 2.4)
        rings.append(np.column_stack([e[:, 0], np.full(len(e), L * (.5 - q)), e[:, 1]]))
    m = [ring_loft(rings, mat=M['paint'] if mat is None else mat, smooth=60)]
    if hi():
        m.append(_fixout(lathe([(0, .004), (.012, .003), (.015, -.004)], 14, 'y', M['visor'])).scale(-1).move(0, -L * .47, 0))
    m = join(m).move(*pos)
    if stalk is not None:
        a, b = np.asarray(pos, float), np.asarray(stalk, float)
        m = join(m, sweep(catmull([a, (a + b) / 2 + [0, .0, .012], b], 4), ellipse(.026, .006, 8), up=(0, 0, 1), mat=M['carbon']))
    return m


def diffuser(y0, y1, z0, z1, hw, fins=5, mat=None, hw1=None, drop=.25):
    """Curved tunnel roof plus vertical fences. y0 front (low) → y1 back (high). With hw1 it fans out behind the tyres."""
    mat = M['carbon'] if mat is None else mat
    t = np.linspace(0, 1, max(4, int(12 * max(K.Q, .3))))
    Y = y0 + (y1 - y0) * t
    Z = z0 + (z1 - z0) * t ** 1.7
    path = np.stack([np.zeros_like(Y), Y, Z], -1)
    roof = sweep(path, [(-hw, -.006), (hw, -.006), (hw, .006), (-hw, .006)], up=(0, 0, 1), mat=mat)
    out = [roof]
    xs = np.linspace(-hw, hw, fins + 2)[1:-1] if fins else []
    for x in xs:
        top = np.stack([Y, Z], -1)
        bot = np.stack([Y[::-1] - .02 * t[::-1], (z0 - .035 + (z1 - z0) * drop * t ** 2)[::-1]], -1)
        out.append(airfoil_plate(np.vstack([top, bot]), 'x', .010, .004, mat).move(x * 1.0))
    m = join(out)
    if hw1:
        q = np.clip((m.v[:, 1] - y0) / (y1 - y0), 0, 1)
        m.v[:, 0] *= 1 + (hw1 / hw - 1) * np.clip((q - .28) / .72, 0, 1) ** 1.3
    return m


def honeycomb(poly_mesh):
    return poly_mesh


# ───────────────────────── Car assembly ─────────────────────────
class Car:
    def __init__(self, id):
        self.id = id
        self.parts = []        # (bone, Mesh)
        self.bones = [dict(name='body', p=[0, 0, 0])]
        self.meta = {}

    def bone(self, name, p, **k):
        self.bones.append(dict(name=name, p=[float(a) for a in p], **k))
        return name

    def add(self, *ms, bone='body'):
        m = join(*ms)
        if len(m.fs):
            assert any(b['name'] == bone for b in self.bones), bone
            self.parts.append((bone, m))
        return m

    def whole(self):
        return join([m for _, m in self.parts])

    def wheels(self, front, rear):
        """front/rear: dict(x, y, r, w, inner=(x,y,z) chassis pickup, style, rim, pitches)."""
        self.meta['wheels'] = []
        for tag, c, s in (('FL', front, -1), ('FR', front, 1), ('RL', rear, -1), ('RR', rear, 1)):
            p = np.array([c['x'] * s, c['y'], c['r']])
            parts = wheel(c['r'], c['w'], c.get('ri'), c.get('style', 'slick'), c.get('pitches', 44), c.get('rim', 'blade'))
            for b in ('hub', 'spin', 'blades'):
                self.bone(f'{b}_{tag}', p)
                if b in parts:
                    m = parts[b]
                    self.add((m if s > 0 else m.mirrored()).move(*p), bone=f'{b}_{tag}')
            # telescopic arms: outer tubes on the chassis side, inner rods on the hub side, both along +X*s at rest
            a = np.array([c['inner'][0] * s, c['inner'][1], c['inner'][2]])
            hubp = p + np.array([-s * c['w'] * .5, 0, 0])
            self.bone(f'armA_{tag}', a)
            self.bone(f'armB_{tag}', hubp)
            self.meta['wheels'].append(dict(tag=tag, p=p.tolist(), r=c['r'], w=c['w'], arm=a.tolist(), side=s, fold=c.get('fold', {})))
            if mid():
                k = c.get('arm_r', .012)
                dz, dy = c.get('arm_dz', .085), c.get('arm_dy', .17)
                A, B = [], []
                for z in (dz, -dz):
                    for y in (dy, -dy):
                        q0 = a + [0, y, z * .8]
                        q1 = hubp + [0, y * .25, z]
                        A.append(arm(q0, q0 + (q1 - q0) * .72, k, 2.2))
                        B.append(tube([q0 + (q1 - q0) * .40, q1], k * .72, 8, mat=M['chrome']))
                B.append(box(hubp, (.05, .10, dz * 2 + .05), .012, mat=M['dark']))
                if c.get('damper'):
                    A.append(damper(a + [0, 0, c['damper']], hubp + [-.03 * s, 0, -dz * .6]))
                self.add(A, bone=f'armA_{tag}')
                self.add(B, bone=f'armB_{tag}')
