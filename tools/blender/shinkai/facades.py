"""Facade modules: 12 m wide, three storeys of 3.3 m, wall plane at z = 0, relief up to 2.2 m. Street modules are 5.4 m tall."""
import math, random
from core import G, v3

FL, BAY, W = 3.3, 4.0, 12.0


def wall_hole(g, x0, y0, x1, y1, hx0, hy0, hx1, hy1, mat='wall', d=.16, reveal='trim'):
    """Wall panel with a rectangular opening and reveals; the opening is left open."""
    f = lambda a, b, c, e: g.face([(a, b, 0), (c, b, 0), (c, e, 0), (a, e, 0)], mat)
    if hy0 > y0 + .01: f(x0, y0, x1, hy0)
    if hy1 < y1 - .01: f(x0, hy1, x1, y1)
    if hx0 > x0 + .01: f(x0, hy0, hx0, hy1)
    if hx1 < x1 - .01: f(hx1, hy0, x1, hy1)
    g.face([(hx0, hy0, 0), (hx1, hy0, 0), (hx1, hy0, -d), (hx0, hy0, -d)], reveal)
    g.face([(hx0, hy1, -d), (hx1, hy1, -d), (hx1, hy1, 0), (hx0, hy1, 0)], reveal)
    g.face([(hx0, hy0, 0), (hx0, hy0, -d), (hx0, hy1, -d), (hx0, hy1, 0)], reveal)
    g.face([(hx1, hy0, -d), (hx1, hy0, 0), (hx1, hy1, 0), (hx1, hy1, -d)], reveal)


def pane(g, x0, y0, x1, y1, z, q, mull=0, tr=0, fr=.06, mat='metal', kind=0, seed=0):
    g.face([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], 'glass', p1=seed, p2=kind)
    if q > 1: return
    t = .05
    bars = [(x0, y0, x0 + fr, y1), (x1 - fr, y0, x1, y1), (x0 + fr, y0, x1 - fr, y0 + fr), (x0 + fr, y1 - fr, x1 - fr, y1)]
    for i in range(1, mull + 1): c = x0 + (x1 - x0) * i / (mull + 1); bars.append((c - fr / 2, y0 + fr, c + fr / 2, y1 - fr))
    for i in range(1, tr + 1): c = y0 + (y1 - y0) * i / (tr + 1); bars.append((x0 + fr, c - fr / 2, x1 - fr, c + fr / 2))
    for a, b, c, d in bars: g.box(a, b, z, c, d, z + t, mat, 'zyY' if (d - b) > (c - a) else 'zxX')


def ac(g, x, y, z, q, r, mat='plastic', s=1.0):
    """Condenser unit on brackets."""
    w, h, d = .92 * s, .66 * s, .38 * s
    g.box(x, y, z, x + w, y + h, z + d, mat, 'z', b=.03 if q == 0 else 0)
    if q > 1: return
    cx, cy, rr = x + w * .38, y + h * .5, h * .41
    if q == 0:
        n = 14; ring = [(cx + rr * math.cos(2 * math.pi * i / n), cy + rr * math.sin(2 * math.pi * i / n)) for i in range(n)]
        g.face([(a, b, z + d + .004) for a, b in ring], 'fan', [((a - cx) / rr, (b - cy) / rr) for a, b in ring], p1=r.randrange(256))
        for k in range(4): yy = y + h * (.2 + .2 * k); g.box(x + w * .78, yy, z + d, x + w * .95, yy + .03, z + d + .012, 'metal', 'z')
        for bx in (x + .1, x + w - .15): g.box(bx, y - .05, z - .02, bx + .05, y, z + d, 'metal'); g.tube([(bx + .025, y - .03, z + d - .04), (bx + .025, y - .34, z)], .016, 'metal', 4)
    else: g.face([(cx - rr, cy - rr, z + d + .004), (cx + rr, cy - rr, z + d + .004), (cx + rr, cy + rr, z + d + .004), (cx - rr, cy + rr, z + d + .004)], 'fan', [(-1, -1), (1, -1), (1, 1), (-1, 1)], p1=r.randrange(256))
    if q == 0: g.tube([(x + w * .9, y + .08, z + .1), (x + w + .12, y + .02, z + .08), (x + w + .14, y - 1.1 - r.random(), z + .05)], .025, 'black', 5)


def rail(g, x0, x1, y, z, h, q, style, r, sides=0.0):
    """Balcony front (and side) guard."""
    def run(a, b):
        a, b = v3(*a), v3(*b); L = float(math.hypot(*(b - a)[[0, 2]])); d = (b - a) / L; ry = math.atan2(-d[2], d[0])
        g.push(a, ry)
        if q > 1: g.box(0, 0, -.03, L, h, .03, 'metal' if style < 2 else 'sheet', 'y')
        elif style == 0:  # bars
            g.box(0, h - .06, -.035, L, h, .035, 'metal', 'xX'); g.box(0, .08, -.02, L, .12, .02, 'metal', 'xX')
            if q == 0:
                n = max(2, int(L / .16))
                for i in range(n + 1): c = L * i / n; g.box(c - .011, .1, -.011, c + .011, h - .05, .011, 'metal', 'yYz')
            else:
                n = max(2, int(L / .5))
                for i in range(n + 1): c = L * i / n; g.box(c - .03, .1, -.01, c + .03, h - .05, .01, 'metal', 'yYzxX')
        elif style == 1:  # frosted panels between posts
            n = max(1, round(L / 1.3)); g.box(0, h - .05, -.04, L, h, .04, 'metal', 'xX')
            for i in range(n):
                a0, a1 = L * i / n + .05, L * (i + 1) / n - .05; g.box(a0, .1, -.012, a1, h - .1, .012, 'frost', 'xXyY'); g.box(a0 - .08, 0, -.03, a0 - .02, h, .03, 'metal', 'yY')
        elif style == 2: g.box(0, 0, -.06, L, h, .06, 'wall', 'y', b=.02 if q == 0 else 0, top='trim')
        else:
            g.box(0, .06, -.02, L, h - .04, .02, 'sheet', 'yY'); g.box(0, h - .05, -.04, L, h, .04, 'metal', 'xX')
        g.pop()
    run((x0, y, z), (x1, y, z))
    if sides: run((x1, y, z), (x1, y, z - sides)); run((x0, y, z - sides), (x0, y, z))


def laundry(g, x0, x1, y, z, q, r):
    g.tube([(x0, y, z), (x1, y, z)], .014, 'metal', 4); x = x0 + .1
    while x < x1 - .35:
        w, h = r.uniform(.3, .75), r.uniform(.45, 1.15); w = min(w, x1 - x - .05); c = r.randrange(256)
        if r.random() < .8:
            n = 3 if q == 0 else 1
            for k in range(n):
                a, b = y - h * k / n, y - h * (k + 1) / n; f0, f1 = int(200 * k / n), int(200 * (k + 1) / n)
                # p1 = colour, p2 = flutter weight of the row below; both sides
                for s in ((x, x + w, 1), (x + w, x, -1)):
                    g.face([(s[0], b, z), (s[1], b, z), (s[1], a, z), (s[0], a, z)], 'cloth', p1=c, p2=0); g.M[-1][0:2, 3] = f1; g.M[-1][2:4, 3] = f0
        x += w + r.uniform(.04, .3)


def plant(g, x, y, z, q, r, s=1.0):
    g.box(x - .13 * s, y, z - .13 * s, x + .13 * s, y + .24 * s, z + .13 * s, 'paint', 'y', p1=r.randrange(256))
    for k in range(9 if q == 0 else 3):
        a, h, l = r.uniform(0, 6.28), r.uniform(.25, .75) * s, r.uniform(.15, .4) * s; c, d = math.cos(a), math.sin(a); wv = .06 * s
        p0, p1 = v3(x, y + .2 * s, z), v3(x + c * l, y + .2 * s + h, z + d * l); e = v3(-d, 0, c) * wv; m = (p0 + p1) / 2 + v3(-c * .05, .08, -d * .05)
        g.face([p0, m + e, p1, m - e], 'leaf', p1=r.randrange(256)); g.face([m - e, p1, m + e, p0], 'leaf', p1=r.randrange(256))


def hood(g, x0, x1, y, d, q, r, mat='sheet', rise=.35):
    """Sloping awning over an opening."""
    g.face([(x0, y, d), (x1, y, d), (x1, y + rise, 0), (x0, y + rise, 0)], mat, p1=r.randrange(256)); g.face([(x0, y + rise - .03, 0), (x1, y + rise - .03, 0), (x1, y - .03, d), (x0, y - .03, d)], mat)
    g.face([(x0, y - .1, d), (x1, y - .1, d), (x1, y, d), (x0, y, d)], mat)
    if q == 0:
        for x in (x0 + .06, x1 - .06): g.tube([(x, y - .02, d - .04), (x, y - .35, 0)], .015, 'metal', 4)


def cell(g, x, y, kind, r, q, sty):
    """One 4 x 3.3 m bay. x, y = lower left corner."""
    B, H = BAY, FL; sd = r.randrange(256)
    if kind == 'win' or kind == 'small':
        w = r.choice([1.3, 1.7, 2.4, 2.9]) if kind == 'win' else r.choice([.7, .9]); h = r.choice([1.35, 1.6, 1.9]) if kind == 'win' else .8
        cx = x + B / 2 + r.uniform(-1, 1) * max(0, (B - w) / 2 - .35); y0 = y + r.choice([.8, .95, 1.1]) if kind == 'win' else y + 1.5
        a, b = cx - w / 2, cx + w / 2; h = min(h, H - (y0 - y) - .35)
        wall_hole(g, x, y, x + B, y + H, a, y0, b, y0 + h); pane(g, a, y0, b, y0 + h, -.14, q, mull=(1 if w > 1.2 else 0) + (1 if w > 2.5 else 0), tr=r.choice([0, 0, 1]), seed=sd)
        if q < 2: g.box(a - .08, y0 - .08, 0, b + .08, y0, .11, 'trim', 'z')
        t = r.random()
        if t < .3: hood(g, a - .15, b + .15, y0 + h + .05, .7, q, r, r.choice(['sheet', 'paint', 'sheet']))
        elif t < .45 and q == 0:  # window cage
            zc = .42; g.box(a - .05, y0 - .1, 0, b + .05, y0 - .06, zc, 'metal', 'z')
            for i in range(int(w / .2) + 1): c = a + w * i / int(w / .2); g.box(c - .01, y0 - .06, zc - .02, c + .01, y0 + h * .8, zc, 'metal', 'zyY')
            for yy in (y0 + h * .4, y0 + h * .8): g.box(a - .05, yy, zc - .025, b + .05, yy + .025, zc + .005, 'metal', 'z')
            plant(g, a + w * .3, y0 - .06, zc * .5, q, r, .6)
        if r.random() < .62 and kind == 'win':
            ax = b + .2 if b + 1.25 < x + B else a - 1.15
            if ax < x: ax, ay = cx - .45, y0 - .85
            else: ay = y0 + r.uniform(-.3, .5)
            ac(g, ax, max(y + .12, ay), .08, q, r)
    elif kind == 'balc':
        d = r.choice([1.15, 1.35, 1.5]); gw = 3.1; a, b = x + (B - gw) / 2, x + (B + gw) / 2
        wall_hole(g, x, y, x + B, y + H, a, y + .12, b, y + 2.45, d=.25); pane(g, a, y + .12, b, y + 2.45, -.22, q, mull=2, seed=sd)
        g.box(x + .05, y - .14, 0, x + B - .05, y + .04, d, 'trim', 'z', b=.03 if q == 0 else 0, top='slab')
        st = sty if r.random() < .75 else r.randrange(4); rail(g, x + .1, x + B - .1, y + .04, d - .07, 1.05, q, st, r, sides=d - .1)
        if q < 2:
            if r.random() < .55: laundry(g, x + .25, x + B - .25, y + r.uniform(2.0, 2.3), d - .35, q, r)
            if r.random() < .6: ac(g, x + .2 + r.random() * 2.2, y + .06, .1, q, r)
            for _ in range(r.randrange(3) if q == 0 else 0): plant(g, x + r.uniform(.4, 3.6), y + .04, d - .3, q, r)
            if r.random() < .4: g.box(x + B / 2 - .22, y + H - .3, .3, x + B / 2 + .22, y + H - .22, .42, 'lamp', 'Y')
        if r.random() < .22:  # enclosed with sheeting by a tenant
            g.box(x + .1, y + 1.05, d - .1, x + B * r.uniform(.4, .95), y + H - .16, d - .06, 'sheet', 'zy', p1=sd)
    elif kind == 'pop':
        w, h, d = r.uniform(2.6, 3.7), r.uniform(2.2, 2.9), r.uniform(.9, 1.7); a = x + r.uniform(.1, B - w - .1); y0 = y + .25; m = r.choice(['sheet', 'sheet', 'paint', 'wall'])
        g.face([(x, y, 0), (x + B, y, 0), (x + B, y + H, 0), (x, y + H, 0)], 'wall')
        ww, wh = r.uniform(1.0, w - .8), r.uniform(.8, 1.3); wx, wy = a + (w - ww) / 2 + r.uniform(-.2, .2), y0 + h * .38
        g.push((0, 0, d)); wall_hole(g, a, y0, a + w, y0 + h, wx, wy, wx + ww, wy + wh, m, .1); pane(g, wx, wy, wx + ww, wy + wh, -.08, q, mull=1, seed=sd); g.pop()
        g.box(a, y0, 0, a + w, y0 + h, d, m, 'zZ', p1=sd)
        g.box(a - .12, y0 + h, 0, a + w + .12, y0 + h + .07, d + .2, 'sheet', 'z')
        if q == 0:
            for c in (a + .15, a + w - .15): g.tube([(c, y0, d - .12), (c, y0 - .75, 0)], .035, 'metal', 5)
            g.box(a - .02, y0 - .02, d - .05, a + w + .02, y0 + .06, d + .03, 'metal')
        if r.random() < .5 and q < 2: ac(g, a + w - 1.1, y0 + h + .08, .3, q, r)
    elif kind == 'lou':
        g.face([(x, y, 0), (x + B, y, 0), (x + B, y + H, 0), (x, y + H, 0)], 'wall'); a, b, c, d = x + .5, y + .6, x + B - .5, y + H - .5
        if q < 2:
            g.box(a - .08, b - .08, 0, c + .08, d + .08, .1, 'metal', 'z')
            n = 9 if q == 0 else 4
            for i in range(n): yy = b + (d - b) * i / n; g.face([(a, yy, .2), (c, yy, .2), (c, yy + (d - b) / n * .9, .1), (a, yy + (d - b) / n * .9, .1)], 'metal')
    elif kind == 'bay':
        d = .85; a, b = x + .35, x + B - .35; g.face([(x, y, 0), (x + B, y, 0), (x + B, y + H, 0), (x, y + H, 0)], 'wall')
        g.box(a, y + .1, 0, b, y + .85, d, 'trim', 'z', b=.03 if q == 0 else 0); g.box(a - .06, y + H - .35, 0, b + .06, y + H - .2, d + .08, 'trim', 'z')
        g.push((0, 0, d)); pane(g, a, y + .85, b, y + H - .35, -.05, q, mull=3, tr=1, seed=sd); g.pop()
        for xx, s in ((a, -1), (b, 1)):
            p = [(xx, y + .85, 0), (xx, y + .85, d - .05), (xx, y + H - .35, d - .05), (xx, y + H - .35, 0)]; g.face(p if s < 0 else p[::-1], 'glass', p1=sd)
    elif kind == 'door':  # gallery access flat: door, kitchen window, lamp
        wall_hole(g, x, y, x + B, y + H, x + 2.1, y + 1.1, x + 3.4, y + 2.2, d=.12); pane(g, x + 2.1, y + 1.1, x + 3.4, y + 2.2, -.1, q, mull=1, seed=sd)
        g.box(x + .6, y + .05, 0, x + 1.5, y + 2.15, .04, 'paint', 'zy', p1=sd)
        if q < 2: g.box(x + 1.62, y + 1.9, 0, x + 1.78, y + 2.1, .1, 'lamp'); g.box(x + .5, y + .05, 0, x + .6, y + 2.25, .06, 'trim', 'zy'); g.box(x + 1.5, y + .05, 0, x + 1.6, y + 2.25, .06, 'trim', 'zy'); g.box(x + 1.36, y + 1.0, .04, x + 1.42, y + 1.12, .09, 'metal')
        if r.random() < .5 and q < 2: ac(g, x + 2.3, y + .12, .05, q, r)
    elif kind == 'cap':
        g.face([(x, y, 0), (x + B, y, 0), (x + B, y + H, 0), (x, y + H, 0)], 'wall'); d = r.choice([1.2, 1.6, 2.0]); a, b, c, e = x + .25, y + .2, x + B - .25, y + H - .2
        g.box(a, b, 0, c, e, d, 'plastic', 'zZ', p1=sd); cx, cy, R = (a + c) / 2, (b + e) / 2, .88; n = 20 if q == 0 else (12 if q == 1 else 8)
        ring = [(cx + R * math.cos(2 * math.pi * i / n + math.pi / n), cy + R * math.sin(2 * math.pi * i / n + math.pi / n)) for i in range(n)]
        # square front with a round hole: fan from the corners
        cor = lambda t: (cx + (c - cx) * max(-1, min(1, 1.6 * math.cos(t))), cy + (e - cy) * max(-1, min(1, 1.6 * math.sin(t))))
        for i in range(n):
            t0, t1 = 2 * math.pi * i / n + math.pi / n, 2 * math.pi * (i + 1) / n + math.pi / n; p, s = ring[i], ring[(i + 1) % n]; u, w = cor(t0), cor(t1)
            g.face([(*p, d), (*u, d), (*w, d), (*s, d)], 'plastic', p1=sd); g.face([(*s, d), (*s, d - .22), (*p, d - .22), (*p, d)], 'metal')
        g.face([(*p, d - .2) for p in ring], 'glass', p1=sd, p2=3)
        if q == 0: g.tube([(*p, d + .015) for p in ring + ring[:1]], .045, 'metal', 5)
        if q < 2: g.box(a + .2, e - .02, .2, c - .2, e + .1, d - .3, 'metal', 'zy')
    else:  # blank wall with services
        g.face([(x, y, 0), (x + B, y, 0), (x + B, y + H, 0), (x, y + H, 0)], 'wall')
        if q < 2 and r.random() < .8:
            bx, by = x + r.uniform(.3, 2.6), y + r.uniform(.5, 1.8); g.box(bx, by, 0, bx + r.uniform(.5, 1.0), by + r.uniform(.6, 1.2), r.uniform(.12, .3), 'metal', 'z', b=.02 if q == 0 else 0)
        if q < 2 and r.random() < .5: vx, vy = x + r.uniform(.4, 3), y + r.uniform(1.6, 2.6); g.box(vx, vy, 0, vx + .5, vy + .4, .16, 'metal', 'z'); 
    return g


def services(g, r, q, H, n=2, big=False):
    """Vertical risers and cable looms in front of the wall."""
    if q > 1 and not big: return
    for _ in range(n):
        x = r.choice([-6 + .18, -2, 2, 6 - .18]) + r.uniform(-.12, .12); rr = r.choice([.05, .07, .1]); z = rr + .08; m = r.choice(['metal', 'metal', 'black', 'paint'])
        pts = [(x, 0, z), (x, H, z)]
        if r.random() < .5: j = r.uniform(.3, .7) * H; o = r.choice([-.5, .5, .8]); pts = [(x, 0, z), (x, j, z), (x + o, j + .5, z), (x + o, H, z)]
        g.tube(pts, rr, m, 6 if q == 0 else 4)
        if q == 0:
            for k in range(3): g.box(x - rr - .05, 1 + k * 3.2, 0, x + rr + .05, 1.06 + k * 3.2, z + .02, 'metal', 'z')
    if q == 0:
        for _ in range(2):  # sagging cables
            y0, x0, x1 = r.uniform(.4, H - .3), -6, 6; pts = [(x0 + (x1 - x0) * t / 8, y0 - .35 * math.sin(math.pi * t / 8) + .15 * math.sin(t * 2.1), .14 + .03 * (t % 2)) for t in range(9)]; g.tube(pts, .018, 'black', 4)


KINDS = {  # weights: win small balc pop lou bay door cap blank
    'resi': dict(win=26, balc=50, pop=9, small=6, blank=9), 'slum': dict(pop=40, win=26, balc=12, lou=5, small=8, blank=9), 'mixed': dict(win=40, bay=22, balc=18, lou=8, blank=12), 'caps': dict(cap=82, blank=10, lou=8),
}


def facade(style, seed, q):
    r = random.Random(seed); g = G(); keys, wts = zip(*KINDS[style].items()); sty = r.randrange(4); col = [r.choices(keys, wts)[0] for _ in range(3)]
    for f in range(3):
        for b in range(3):
            k = col[b] if r.random() < .45 else r.choices(keys, wts)[0]; cell(g, -6 + b * BAY, f * FL, k, r, q, sty)
        if style != 'caps' and r.random() < .7: g.box(-6, (f + 1) * FL - .1, 0, 6, (f + 1) * FL, .09, 'trim', 'zxX')
    services(g, r, q, 3 * FL, 3 if style == 'slum' else 2)
    return g


def gallery(seed, q):
    """Open access decks with doors, lamps and a rail."""
    r = random.Random(seed); g = G(); d = 1.7
    for f in range(3):
        y = f * FL
        for b in range(3): cell(g, -6 + b * BAY, y, 'door' if r.random() < .8 else 'win', r, q, 0)
        g.box(-6, y - .2, 0, 6, y + .03, d, 'trim', 'zxX', b=0, top='slab'); rail(g, -6, 6, y + .03, d - .08, 1.05, q, r.choice([0, 0, 2]) if f else 0, r)
        for x in (-6 + .12, 0, 6 - .12): g.box(x - .1, y, d - .22, x + .1, y + FL - .2, d - .02, 'trim', 'zyY')
        if q < 2:
            for x in (-3, 3): g.box(x - .6, y + FL - .26, .8, x + .6, y + FL - .2, .92, 'lamp', 'Y')
        if q == 0 and r.random() < .7: laundry(g, -5.5 + r.random() * 6, -1 + r.random() * 6, y + 2.25, d - .3, q, r)
        for _ in range(3 if q == 0 else 0): plant(g, r.uniform(-5.5, 5.5), y + .03, d - .3, q, r, 1.1)
    services(g, r, q, 9.9, 1); return g


def office(seed, q):
    """Curtain wall: deep vertical fins, ribbon glass, shadow gaps, one louvred plant strip."""
    r = random.Random(seed); g = G(); fin = r.choice([.35, .6]); n = r.choice([6, 8, 9]); lv = r.randrange(6)
    for f in range(3):
        y = f * FL
        if lv == f: g.face([(-6, y, 0), (6, y, 0), (6, y + FL, 0), (-6, y + FL, 0)], 'metal'); [g.face([(-6, y + .2 + .28 * i, .2), (6, y + .2 + .28 * i, .2), (6, y + .44 + .28 * i, .06), (-6, y + .44 + .28 * i, .06)], 'metal') for i in range(10 if q == 0 else 0)]
        else:
            g.face([(-6, y + .55, -.05), (6, y + .55, -.05), (6, y + FL - .3, -.05), (-6, y + FL - .3, -.05)], 'glass', p1=r.randrange(256), p2=1)
            g.box(-6, y - .3, -.05, 6, y + .55, .06, 'trim', 'zxX')
            if q == 0: g.box(-6, y + 1.35, -.05, 6, y + 1.39, .01, 'metal', 'zxX')
    if q < 2:
        for i in range(n): x = -6 + 12 * (i + .5) / n; g.box(x - .05, 0, -.05, x + .05, 9.9, fin, 'metal', 'zyY', b=0)
    g.box(-6, 9.6, 0, 6, 9.9, fin + .1, 'trim', 'zxX'); return g


def technical(seed, q):
    """Quiet service wall: ducts, big pipes, ladder, catwalk, one lamp."""
    r = random.Random(seed); g = G(); H = 9.9
    g.face([(-6, 0, 0), (6, 0, 0), (6, H, 0), (-6, H, 0)], r.choice(['wall', 'concrete', 'sheet']))
    for x in (-6, -2, 2, 5.75): g.box(x, 0, 0, x + .25, H, .18, 'trim', 'zyY')
    m = 5 if q else 9
    for _ in range(2): x = r.uniform(-5, 4.5); g.tube([(x, 0, .55), (x, H, .55)], r.choice([.28, .36, .42]), r.choice(['metal', 'paint']), m); [g.box(x - .5, y, 0, x + .5, y + .12, 1.0, 'metal', 'z') for y in ((1.4, 4.7, 8) if q < 2 else ())]
    dx, dy = r.uniform(-4, 1), r.uniform(2, 5); g.box(dx, 0, 0, dx + 1.1, dy, .8, 'metal', 'zy'); g.box(dx, dy, 0, dx + 4.2, dy + 1.0, .8, 'metal', 'z', b=.03 if q == 0 else 0)
    if q < 2:
        for i in range(4): g.box(dx + 1.2 + i * .9, dy - .02, .0, dx + 1.26 + i * .9, dy + 1.02, .84, 'trim', 'z')
        lx = r.uniform(-5.5, 5)
        for s in (-.22, .22): g.tube([(lx + s, 0, .4), (lx + s, H, .4)], .025, 'metal', 4)
        for i in range(int(H / (.33 if q == 0 else 1))): g.box(lx - .22, i * (.33 if q == 0 else 1) + .1, .385, lx + .22, i * (.33 if q == 0 else 1) + .13, .415, 'metal', 'xXz')
        y = r.choice([3.1, 6.4]); g.box(-6, y, 0, 6, y + .06, 1.1, 'metal', 'zxX', top='slab'); rail(g, -6, 6, y + .06, 1.05, 1.0, q, 0, r); g.box(-.3, y + 2.3, .1, .3, y + 2.4, .3, 'lamp', 'z')
        for _ in range(3): vx, vy = r.uniform(-5.5, 4.5), r.uniform(6.8, 9); g.box(vx, vy, 0, vx + .9, vy + .7, .25, 'metal', 'z')
    return g


def stairs(seed, q):
    """Zig-zag fire stair with a lamp at every landing."""
    r = random.Random(seed); g = G(); H = 9.9
    g.face([(-6, 0, 0), (6, 0, 0), (6, H, 0), (-6, H, 0)], 'wall'); a, b, z0, z1 = -3.2, 3.2, .15, 1.15
    for f in range(3):
        y, s = f * FL, 1 if f % 2 == 0 else -1; x0, x1 = (a, b) if s > 0 else (b, a)
        g.box(min(x1, x1 + s * 1.3), y + FL - .08, z0, max(x1, x1 + s * 1.3), y + FL, z1, 'metal', 'z', top='slab')
        n = 14 if q == 0 else 1
        if n > 1:
            for i in range(n): t0, t1 = i / n, (i + 1) / n; xx0, xx1, yy = x0 + (x1 - x0) * t0, x0 + (x1 - x0) * t1, y + FL * t1; g.box(min(xx0, xx1), yy - .05, z0, max(xx0, xx1), yy, z1, 'metal', 'z', top='slab')
        for zz in (z0, z1): p = [(x0, y - .12, zz), (x1, y + FL - .12, zz), (x1, y + FL + .06, zz), (x0, y + .06, zz)]; g.face(p if s > 0 else p[::-1], 'metal'); g.face(p[::-1] if s > 0 else p, 'metal')
        for h in (.55, 1.0): g.tube([(x0, y + h, z1), (x1, y + FL + h, z1), (x1 + s * 1.3, y + FL + h, z1), (x1 + s * 1.3, y + FL + h, z0)], .025, 'metal', 4)
        if q == 0:
            for i in range(9): t = i / 8; xx, yy = x0 + (x1 - x0) * t, y + FL * t; g.box(xx - .012, yy, z1 - .012, xx + .012, yy + 1.0, z1 + .012, 'metal', 'zyY')
        dx = x1 + s * .7; g.box(dx - .45, y + FL, 0, dx + .45, y + FL + 2.1 if f < 2 else y + FL, .05, 'paint', 'z', p1=r.randrange(256)); g.box(dx - .25, y + FL - .22, .2, dx + .25, y + FL - .12, .4, 'lamp', 'Y')
        for bx in (-6, 3.4 + 1.0): 
            if r.random() < .6 and q < 2: cx = bx + .1; g.push((0, 0, 0)); ac(g, cx, y + 1.2, .05, q, r); g.pop()
    for x in (a - 1.25, b + 1.25): g.box(x - .06, 0, z1 - .06, x + .06, H, z1 + .06, 'metal', 'zyY')
    services(g, r, q, H, 1); return g


def scaffold(seed, q):
    """Old wall behind bamboo-style scaffolding and netting."""
    r = random.Random(seed); g = facade('mixed', seed + 5, max(q, 1))
    z = 1.9; n = 5 if q else 8
    for i in range(n + 1):
        x = -6 + 12 * i / n; g.tube([(x, 0, z), (x + r.uniform(-.05, .05), 9.9, z)], .045, 'gold', 5 if q == 0 else 3)
        if q == 0: g.tube([(x, 0, 1.1), (x, 9.9, 1.1)], .04, 'gold', 4)
    for y in (1.6, 3.6, 5.6, 7.6, 9.6): g.tube([(-6, y, z), (6, y + r.uniform(-.06, .06), z)], .04, 'gold', 4 if q == 0 else 3); q == 0 and g.box(-6, y - .3, 1.15, 6, y - .26, 1.85, 'slab', 'xX')
    if q == 0:
        for i in range(0, n, 2): g.tube([(-6 + 12 * i / n, .2, z + .05), (-6 + 12 * (i + 2) / n, 5.4, z + .05)], .035, 'gold', 4)
    for _ in range(2):
        a = r.uniform(-6, 1); w, y0, h = r.uniform(3, 5), r.choice([1.6, 3.6, 5.6]), r.choice([2, 4])
        g.grid(lambda u, v: (a + w * u, y0 + h * v, z + .1 + .12 * math.sin(u * 9 + v * 4)), 6 if q == 0 else 2, 3 if q == 0 else 1, 'cloth', p1=r.choice([30, 90, 160]), p2=40, both=True)
    return g


# ───────────────────────── street level, 5.4 m ─────────────────────────
SH = 5.4


def shutter(g, x0, x1, y0, y1, z, q, seed):
    n = 14 if q == 0 else 1
    if n == 1: g.face([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], 'sheet', p1=seed, p2=1); return
    for i in range(n): a, b = y0 + (y1 - y0) * i / n, y0 + (y1 - y0) * (i + 1) / n; m = (a + b) / 2; g.face([(x0, a, z), (x1, a, z), (x1, m, z + .035), (x0, m, z + .035)], 'metal', p1=seed); g.face([(x0, m, z + .035), (x1, m, z + .035), (x1, b, z), (x0, b, z)], 'metal', p1=seed)


def noren(g, x0, x1, y, h, z, q, r, col):
    n = max(2, round((x1 - x0) / .75))
    g.tube([(x0 - .1, y, z), (x1 + .1, y, z)], .02, 'metal', 4)
    for i in range(n):
        a, b = x0 + (x1 - x0) * i / n + .02, x0 + (x1 - x0) * (i + 1) / n - .02
        for s in ((a, b), (b, a)): g.face([(s[0], y - h, z), (s[1], y - h, z), (s[1], y, z), (s[0], y, z)], 'cloth', p1=col, p2=0); g.M[-1][0:2, 3] = 150


def vending(g, x, y, z, q, r):
    w, h, d = 1.0, 1.85, .72; g.box(x, y, z, x + w, y + h, z + d, 'plastic', 'zy', b=.03 if q == 0 else 0, p1=r.randrange(256))
    g.face([(x + .08, y + .75, z + d + .01), (x + w - .08, y + .75, z + d + .01), (x + w - .08, y + h - .1, z + d + .01), (x + .08, y + h - .1, z + d + .01)], 'screen', [(0, 0), (1, 0), (1, 1), (0, 1)], p1=r.randrange(256), p2=1)
    if q == 0: g.box(x + .15, y + .18, z + d, x + w - .15, y + .42, z + d + .02, 'black', 'z'); g.box(x + w - .3, y + .5, z + d, x + w - .12, y + .68, z + d + .03, 'metal', 'z')


def stool(g, x, y, z): g.lathe([(.15, 0), (.03, .05), (.03, .48)], 6, 'metal'); 


def shop(style, seed, q):
    r = random.Random(seed); g = G(); D = 1.2
    def frame(x0, x1):  # pier between shops and beam
        g.box(x0, 0, 0, x0 + .3, SH - 1.2, .25, 'trim', 'zyY', b=.03 if q == 0 else 0); g.box(x1 - .3, 0, 0, x1, SH - 1.2, .25, 'trim', 'zyY', b=.03 if q == 0 else 0)
    g.box(-6, SH - 1.25, 0, 6, SH, .3, 'wall', 'zxX')
    g.box(-6, SH - .12, 0, 6, SH + .02, 1.3, 'metal', 'zxX', top='slab')
    if style == 'glass':  # two bright shops with display windows and door
        for s, (a, b) in enumerate(((-6, 0), (0, 6))):
            frame(a, b); pane(g, a + .3, .45, b - 1.6, SH - 1.25, -.12, q, mull=2, tr=1, seed=r.randrange(256), kind=2); pane(g, b - 1.55, .05, b - .35, 2.4, -.12, q, mull=1, seed=r.randrange(256), kind=2); pane(g, b - 1.55, 2.45, b - .35, SH - 1.25, -.12, q, seed=r.randrange(256), kind=2)
            g.box(a + .3, 0, -.15, b - 1.6, .45, .08, 'tile', 'z')
            if r.random() < .7: hood(g, a + .15, b - .15, SH - 1.75, 1.5, q, r, 'paint', .45)
            g.box(a + 1, SH - 1.36, .9, b - 1, SH - 1.28, 1.02, 'lamp', 'Y')
    elif style == 'food':  # open counter, lanterns, curtain, stools
        for s, (a, b) in enumerate(((-6, 0), (0, 6))):
            frame(a, b); g.face([(a + .3, 1.0, -.1), (b - .3, 1.0, -.1), (b - .3, SH - 1.25, -.1), (a + .3, SH - 1.25, -.1)], 'glass', p1=r.randrange(256), p2=2)
            g.box(a + .3, 0, -.1, b - .3, 1.02, .45, 'lacquer' if s else 'tile', 'z', top='trim'); g.box(a + .2, 1.02, -.1, b - .2, 1.1, .75, 'gold', 'z', b=.02 if q == 0 else 0)
            noren(g, a + .4, b - .4, 3.05, .8, .6, q, r, r.choice([5, 10, 200])); hood(g, a + .05, b - .05, 3.5, 1.7, q, r, r.choice(['sheet', 'paint']), .5)
            for i in range(3): lx = a + 1.0 + i * 2.0; g.push((lx, 2.85, 1.55)); g.lathe([(.08, -.34), (.2, -.27), (.26, 0), (.2, .27), (.08, .34)], 9 if q == 0 else 5, 'lantern', p1=r.randrange(256)); g.pop()
            for i in range(5 if q == 0 else 0): g.push((a + .9 + i * 1.05, 0, 1.15)); g.lathe([(.17, 0), (.03, .05), (.03, .5), (.17, .52), (.17, .58), (0, .59)], 8, 'metal'); g.pop()
            if q < 2: g.box(a + .8, 3.6, .1, a + 1.4, SH - .2, .7, 'metal', 'z'); g.tube([(a + 1.1, 3.6, .4), (a + 1.1, 3.3, .4)], .15, 'metal', 6)
    elif style == 'shut':  # closed shutters, one half open with light underneath, crates
        for a, b in ((-6, -2), (-2, 2), (2, 6)):
            frame(a, b); o = r.choice([0, 0, 0, 1.1]); shutter(g, a + .3, b - .3, o, SH - 1.6, -.02, q, r.randrange(256)); g.box(a + .3, SH - 1.6, -.05, b - .3, SH - 1.25, .22, 'metal', 'z', b=.02 if q == 0 else 0)
            if o: g.face([(a + .3, 0, -.25), (b - .3, 0, -.25), (b - .3, o, -.25), (a + .3, o, -.25)], 'glass', p1=r.randrange(256), p2=2)
            if r.random() < .5: g.box((a + b) / 2 - .25, SH - 1.15, .3, (a + b) / 2 + .25, SH - 1.02, .55, 'lamp', 'z')
        for _ in range(5 if q == 0 else 2): cx, s = r.uniform(-5.5, 5), r.uniform(.4, .65); g.box(cx, 0, .4, cx + s * 1.4, s, .4 + s, r.choice(['paint', 'gold', 'plastic']), 'y', p1=r.randrange(256))
    elif style == 'vend':  # machines, recessed stair entry
        frame(-6, 1.5); frame(1.5, 6); g.face([(-6, 0, 0), (1.5, 0, 0), (1.5, SH - 1.2, 0), (-6, SH - 1.2, 0)], 'tile')
        for i in range(5): vending(g, -5.5 + i * 1.3, .05, .05, q, r)
        g.box(-5.8, SH - 1.6, 0, 1.3, SH - 1.5, .9, 'metal', 'z'); g.box(-5, SH - 1.66, .5, .5, SH - 1.6, .62, 'lamp2', 'Y')
        wall_hole(g, 1.5, 0, 6, SH - 1.2, 2.3, 0, 5.2, 3.3, 'wall', 2.2, 'tile')
        for i in range(9 if q == 0 else 3): n = 9 if q == 0 else 3; g.box(2.3, 0, -2.2, 5.2, .2 * 9 / n * (i + 1), -.25 - .22 * 9 / n * i, 'trim', 'xXyz')
        g.box(3.3, 3.15, -1.2, 4.2, 3.25, -1.0, 'lamp', 'Y'); g.face([(2.3, 0, -2.2), (5.2, 0, -2.2), (5.2, 3.3, -2.2), (2.3, 3.3, -2.2)], 'tile')
    elif style == 'arcade':  # full light: columns of screens and a bulb marquee
        frame(-6, 6)
        for i in range(4): a = -5.6 + i * 2.8; pane(g, a, .3, a + 2.6, 3.0, -.1, q, mull=0, seed=r.randrange(256), kind=2)
        g.box(-6, 3.1, 0, 6, SH - 1.2, .9, 'black', 'z', b=.04 if q == 0 else 0)
        g.face([(-5.6, 3.25, .92), (5.6, 3.25, .92), (5.6, SH - 1.35, .92), (-5.6, SH - 1.35, .92)], 'screen', [(0, 0), (6, 0), (6, 1), (0, 1)], p1=r.randrange(256), p2=2)
        for i in range(24 if q == 0 else 0): g.box(-5.8 + i * .5, 3.02, .75, -5.7 + i * .5, 3.1, .85, 'bulb', 'Y')
        g.box(-6, 0, -.1, 6, .3, .1, 'tile', 'z')
    else:  # blank podium with vents and a door
        g.face([(-6, 0, 0), (6, 0, 0), (6, SH - 1.2, 0), (-6, SH - 1.2, 0)], 'concrete'); g.box(-4.5, 0, 0, -3.4, 2.3, .06, 'paint', 'zy', p1=r.randrange(256)); g.box(-4.2, 2.6, 0, -3.7, 2.75, .25, 'lamp', 'z')
        for i in range(3): a = -2.4 + i * 2.6; g.box(a, .8, 0, a + 2.1, 3.0, .12, 'metal', 'z'); [g.face([(a + .1, 1 + k * .24, .24), (a + 2, 1 + k * .24, .24), (a + 2, 1.2 + k * .24, .12), (a + .1, 1.2 + k * .24, .12)], 'metal') for k in range(8 if q == 0 else 0)]
        g.tube([(5.2, 0, .3), (5.2, SH - .2, .3)], .16, 'paint', 7 if q == 0 else 4)
    return g


FACADES = {}
for i, s in enumerate((11, 12, 13)): FACADES[f'resi{i}'] = (facade, 'resi', s)
for i, s in enumerate((21, 22, 23)): FACADES[f'slum{i}'] = (facade, 'slum', s)
for i, s in enumerate((31, 32)): FACADES[f'mixed{i}'] = (facade, 'mixed', s)
for i, s in enumerate((41,)): FACADES[f'caps{i}'] = (facade, 'caps', s)
for i, s in enumerate((51, 52)): FACADES[f'gall{i}'] = (gallery, s)
for i, s in enumerate((62, 65)): FACADES[f'offi{i}'] = (office, s)
for i, s in enumerate((71, 72)): FACADES[f'tech{i}'] = (technical, s)
FACADES['stair0'] = (stairs, 81); FACADES['scaf0'] = (scaffold, 91)
SHOPS = {f'shop_{k}{i}': (shop, k, 100 + 7 * i + j) for j, k in enumerate(('glass', 'food', 'shut', 'vend', 'arcade', 'plain')) for i in range(2 if k in ('glass', 'food', 'shut') else 1)}
