"""The kit of parts: every man-made piece of Boreal Rift. Writes public/assets/boreal/kit.glb and TMP/kit.npz (for placement checks)."""
import sys
import numpy as np
from kernel import *
from kernel import CARBON, GRAPH, WHITE, ROSE, COPPER, STEEL, RUBBER, GLASS, WINDOW, AMBER, LIGHT, CYAN, BEACON, PIC, TINT, MEMB, PERSON, ROCK, SNOW, CLOTH
from glb import Glb

K = {}
def piece(ground=True, **kw):
    def deco(f): K[f.__name__] = (f, ground, kw); return f
    return deco

# ── shared details ──
def person(seed):
    r = np.random.default_rng(seed); h = r.uniform(.92, 1.06); i = (seed * 37 % 251) / 251 + .001; a = r.uniform(-18, 18); up = r.random() < .3
    def q(p, zone): p.uv[:] = (zone / 4 + .1, 0); p.par[:] = i; p.m[:] = PERSON; return p
    head = q(lathe([(.08, 0), (.125, .10), (.115, .22), (0, .33)], 5).at(0, 1.44, .01), 1); c = head.v[head.t].mean(1); head.uv[c[:, 1] > 1.57] = (3 / 4 + .1, 0)
    o = [q(box(.48, .64, .32, 0, taper=(.80, .85)).at(0, .82, 0), 0), q(box(.34, .86, .24, 0, taper=(1.1, 1.1)), 2), head]
    o += [q(beam((s * .24, 1.36, 0), (s * .34, 1.95, .06), .13, m=PERSON, bev=0), 0) if up else q(beam((s * .27, 1.38, 0), (s * .25, .92, .14), .13, m=PERSON, bev=0), 0) for s in (-1, 1)]
    return merge(o).scale(h).rot('y', a)

def snowcap(w, d, h=.22, seed=0):
    """Drift lying on a flat top."""
    r = np.random.default_rng(seed); n = 9; m = 5; v = []; X = np.linspace(-1, 1, n); Z = np.linspace(-1, 1, m)
    for a in X:
        for b in Z: e = max(0, 1 - abs(a) ** 6) * max(0, 1 - abs(b) ** 4); v.append((a * w / 2, h * e ** .5 * (.75 + .5 * r.random()) - .03, b * d / 2))
    t = []
    for i in range(n - 1):
        for j in range(m - 1): a = i * m + j; t += [(a, a + 1, a + m), (a + 1, a + m + 1, a + m)]
    return Part(v, t, SNOW)

def truss(a, b, w=.7, h=.7, n=8, r=.05, m=CARBON):
    a, b = np.asarray(a, float), np.asarray(b, float); d = b - a; u = np.array([0, 1., 0]) if abs(d[1]) < .8 * np.linalg.norm(d) else np.array([0, 0, 1.]); x = np.cross(d, u); x /= np.linalg.norm(x); u = np.cross(x, d); u /= np.linalg.norm(u)
    C = [a + s * x * w / 2 + t * u * h / 2 for s, t in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; o = [rod(c, c + d, r * 1.5, 6, m) for c in C]
    for i in range(n):
        for j in range(4): k = (j + 1) % 4; p, q = C[j] + d * i / n, C[k] + d * (i + 1) / n; o.append(rod(p, q, r, 4, m)) if (i + j) % 2 else o.append(rod(C[k] + d * i / n, C[j] + d * (i + 1) / n, r, 4, m))
    return merge(o)

def lampstrip(path, r=.05, m=AMBER): return tube(path, r, 6, m)
def arc(rx, ry, a0, a1, n, z=0.0, y=0.0): A = np.radians(np.linspace(a0, a1, n)); return np.stack([np.cos(A) * rx, np.sin(A) * ry + y, np.full(n, z)], 1)
def windows(w, h, n, gap=.18, m=WINDOW, seed=0, frame=GRAPH, sill=.06):
    """A band of n panes in a frame, facing +Z, centred in x."""
    o = []; pw = (w - gap * (n + 1)) / n; r = np.random.default_rng(seed + n)
    for i in range(n): x = -w / 2 + gap + pw / 2 + i * (pw + gap); o.append(quad(pw, h - gap * 2, m, (0, 0, pw, h), r.random()).at(x, gap, -.05))
    for i in range(n + 1): o.append(box(gap, h, .22, .03, frame).at(-w / 2 + gap / 2 + i * (pw + gap), 0, 0))
    o += [box(w, gap, .26, .03, frame).at(0, y, 0) for y in (0, h - gap)]; return merge(o)

# ── trackside ──
@piece()
def gantry():
    """Start gantry: two leaning ice-blade masts, a floating halo truss with the name of the circuit, lamps hanging on rods."""
    def blade(s):
        secs = []
        for k, (y, x, w, d) in enumerate(((0, 17.6, 1.5, 3.4), (3.5, 16.5, 1.15, 2.7), (9, 15.2, .8, 1.9), (13.5, 14.7, .5, 1.2), (17.2, 14.9, .16, .4))): secs.append([(s * (x + w / 2), y, 0), (s * x, y, d / 2), (s * (x - w / 2), y, 0), (s * x, y, -d / 2)])
        return loft(secs, WHITE)
    o = []
    for s in (-1, 1):
        o += [blade(s), box(3.6, .9, 5.4, .2, CARBON, (.8, .8)).at(s * 17.6, -.3, 0), beam((s * 19.8, 0, -.2), (s * 15.0, 12.4, 0), .28, .5, CARBON), lampstrip([(s * 16.55, 1.0, 1.34), (s * 15.72, 3.6, 1.22), (s * 14.85, 9, .9), (s * 14.55, 13, .58)], .06)]
        o += [ring(cyl(.09, .28, 6, m=STEEL), 6).at(0, 0, 0) + cyl(.5, .2, 10, m=STEEL).at(0, 0, 0)][0:0]
        for z in (-1, 1): o.append(rod((s * 14.9, 15.8, z * .15), (s * 6, 10.9, z * .7), .035, 5, STEEL))
    P = [arc(16.2, 2.1, 158, 22, 25, z, 8.8) for z in (-.95, .95)]
    for q in P: o.append(tube(q, .16, 8, CARBON))
    for q in P: o.append(tube(q + (0, 1.7, 0), .12, 8, CARBON))
    for i in range(0, 25): o += [rod(P[0][i], P[1][i], .06, 5, CARBON), rod(P[0][i] + (0, 1.7, 0), P[1][i] + (0, 1.7, 0), .05, 5, CARBON)]
    for i in range(24): o += [rod(P[0][i], P[0][i + 1] + (0, 1.7, 0), .045, 4, CARBON), rod(P[1][i + 1], P[1][i] + (0, 1.7, 0), .045, 4, CARBON)]
    o.append(lampstrip(P[1] + (0, -.24, .02), .07))
    # name board, both sides, and the start lights
    for s, a in ((1, 0), (-1, 180)):
        o.append((box(15.4, 2.7, .34, .08, CARBON) + quad(14.9, 2.3, PIC, (0, 0, 1, .125)).at(0, .2, .18)).rot('y', a).at(0, 10.7, s * 1.35))
    for i in range(5): x = (i - 2) * 1.7; o += [rod((x, 10.6, .9), (x, 9.9, .9), .04, 5, STEEL), box(1.15, .62, .42, .1, CARBON).at(x, 9.28, .9), quad(.8, .34, AMBER, (0, 0, 1, 1)).at(x, 9.42, 1.12), box(1.25, .07, .62, .02, GRAPH).at(x, 9.9, .98)]
    for x in (-10.5, 10.5): o += [box(1.7, 1.0, .5, .1, GRAPH).at(x, 11.0, 1.05), quad(1.4, .74, LIGHT).at(x, 11.13, 1.32)]
    return merge(o)

@piece()
def arch():
    """Timing arch: one carbon hoop, a second of light inside it."""
    o = []; P = arc(16.0, 12.2, 0, 180, 41)
    secs = []
    for i, p in enumerate(P): a = math.pi * i / 40; n = np.array([math.cos(a) / 16, math.sin(a) / 12.2, 0]); n /= np.linalg.norm(n); w = .42 + .34 * abs(math.cos(a)) ** 2; secs.append([p + n * w * .9, p + (0, 0, w * 1.25), p - n * w * .35, p - (0, 0, w * 1.25)])
    o.append(loft(secs, WHITE)); o.append(tube(P * (.968, .962, 1) + (0, 0, 0), .055, 6, AMBER))
    for s in (-1, 1): o += [box(2.0, .8, 3.0, .15, CARBON, (.8, .8)).at(s * 16.1, -.25, 0), beam((s * 18.6, 0, 0), (s * 15.6, 5.2, 0), .2, .34, CARBON), box(.5, 2.4, .9, .06, CARBON).at(s * 15.2, 1.0, 0), quad(.6, 2.0, PIC, (0, .5, .06, .75)).rot('y', -90 * s).at(s * 14.93, 1.2, 0)]
    for s, a in ((1, 0), (-1, 180)): o.append((box(6.4, 1.5, .3, .07, CARBON) + quad(6.0, 1.2, PIC, (.5, .125, 1, .225)).at(0, .15, .16)).rot('y', a).at(0, 12.55, s * .32))
    o += [cyl(.05, 1.8, 6, m=STEEL).at(0, 14, 0), ball(.12, 8, BEACON).at(0, 15.9, 0)]
    return merge(o)

@piece()
def mast():
    """Light mast: a bent carbon stem with a slim twin head."""
    p = np.array([(0, 0, 0), (0, 3.4, -.02), (0, 6.6, .10), (0, 8.8, .55), (0, 9.9, 1.55), (0, 10.25, 2.9)]); o = [tube(p, [.16, .14, .115, .10, .085, .07], 8, CARBON), cyl(.34, .5, 10, m=GRAPH), box(.24, .5, .1, .02, WHITE).at(0, 1.2, .15)]
    for s in (-1, 1): o += [box(.56, .13, 1.9, .05, WHITE).at(s * .42, 10.2, 3.2), quad(.40, 1.6, LIGHT).rot('x', 90).at(s * .42, 10.19, 2.4)]
    o.append(box(1.0, .1, .22, .02, STEEL).at(0, 10.2, 2.9)); return merge(o)

@piece()
def lamp():
    """Marker lamp: bronze post, amber lantern under a snow hat."""
    return merge(cyl(.17, .16, 6, 0, m=GRAPH), lathe([(.075, 0), (.06, .72), (.10, .82)], 6, COPPER).at(0, .1, 0), lathe([(.115, 0), (.115, .34)], 7, AMBER).at(0, .92, 0), lathe([(.17, 0), (.17, .04), (0, .05)], 7, GRAPH).at(0, 1.26, 0), lathe([(.16, 0), (.13, .07), (0, .11)], 7, SNOW).at(0, 1.30, 0))

@piece()
def flood():
    """Tripod flood that lights the ice from below."""
    o = [ring(rod((0, .75, 0), (.62, 0, 0), .035, 5, STEEL), 3), cyl(.09, .3, 8, m=GRAPH).at(0, .66, 0)]
    head = merge(box(.95, .62, .34, .07, ROSE).at(0, -.31, 0), quad(.80, .48, AMBER).at(0, -.24, .18), row(box(.05, .5, .1, .01, GRAPH), 6, dx=.15).at(-.375, -.25, -.2)); o.append(head.rot('x', -38).at(0, 1.2, 0)); o += [rod((s * .52, .92, 0), (s * .52, 1.25, 0), .03, 5, GRAPH) for s in (-1, 1)]; o.append(rod((-.52, .93, 0), (.52, .93, 0), .03, 5, GRAPH)); return merge(o)

def board_(w, h, uv, legs=2):
    o = [box(w, h, .16, .05, CARBON).at(0, 1.0, 0), quad(w - .22, h - .22, PIC, uv).at(0, 1.11, .085), box(w + .1, .09, .26, .03, WHITE).at(0, 1.0 + h, 0), tube([(-w / 2, .97, .02), (w / 2, .97, .02)], .03, 5, AMBER), snowcap(w * .96, .3, .11, int(w)).at(0, 1.08 + h, 0)]
    for i in range(legs + 1): x = -w / 2 + .5 + (w - 1) * i / legs; o += [beam((x, -.4, -.1), (x, h * .8 + 1, -.12), .1, .16, GRAPH), beam((x, -.4, -1.3), (x, h * .7 + 1, -.14), .08, .1, GRAPH)]
    return merge(o)
for _i in range(6):
    def _f(i=_i): return board_(9.0, 1.7, (0, .25 + .0625 * i, .5, .25 + .0625 * (i + 1)) if i < 4 else (.5, .25 + .0625 * (i - 4), 1, .25 + .0625 * (i - 3)), 3)
    K[f'board{_i}'] = (_f, True, {})

@piece()
def tower():
    """Timing tower: a tall blade with a running order on two faces."""
    o = [box(4.4, 1.0, 2.6, .2, CARBON, (.86, .8)).at(0, -.3, 0), prism([(-1.75, 0), (1.75, 0), (1.55, 15.2), (.3, 17.6), (-1.55, 16.2)], .9, .10, WHITE)]
    for a in (0, 180): o.append((box(2.75, 11.9, .12, .04, CARBON) + quad(2.55, 11.6, PIC, (.5, .5, .72, 1)).at(0, .15, .07)).at(0, 2.5, .47).rot('y', a))
    o += [lampstrip([(-1.72, .8, .5), (-1.52, 16.0, .5)], .05), lampstrip([(1.72, .8, -.5), (1.52, 15.2, -.5)], .05), cyl(.04, 2.4, 6, m=STEEL).at(.3, 17.4, 0), ball(.13, 8, BEACON).at(.3, 19.8, 0), box(1.4, .5, 1.1, .08, GRAPH).at(-.8, 16.0, 0)]
    return merge(o)

@piece()
def panel():
    """Marshal light panel."""
    return merge(beam((0, -.3, 0), (0, 2.3, 0), .12, .12, CARBON), box(1.25, .85, .16, .05, CARBON).at(0, 2.2, 0), row(ball(.052, 6, AMBER), 6, dx=.18).at(-.45, 2.45, .09), row(ball(.052, 6, AMBER), 6, dx=.18).at(-.45, 2.80, .09), row(ball(.052, 6, CYAN), 6, dx=.18).at(-.45, 2.625, .09), box(1.35, .06, .34, .02, WHITE).at(0, 3.05, .05))

@piece()
def stand():
    """Grandstand bay, 12 m: raked deck, glass wind screen, a wing roof with radiant heaters. The crowd is separate."""
    o = []; n = 6
    for i in range(n): o += [box(12, .16, 1.0, .03, GRAPH).at(0, 1.2 + i * .52, -i * 1.0), box(11.8, .07, .42, .02, ROSE if i % 2 else WHITE).at(0, 1.62 + i * .52, -i * 1.0 - .25)]
    for x in (-5.7, 0, 5.7): o += [beam((x, .6, .5), (x, 1.2 + n * .52, -n * 1.0 + .4), .2, .5, CARBON), beam((x, -.6, -5.2), (x, 8.6, -6.2), .24, .5, CARBON), beam((x, -.6, .2), (x, 1.1, .2), .2, .3, CARBON), beam((x, 5.0, -5.8), (x, 8.0, -1.5), .12, .2, STEEL)]
    for x in (-5.7, 0, 5.7): o.append(loft([[(x - .1, 8.5, -6.6), (x + .1, 8.5, -6.6), (x + .1, 9.0, -6.6), (x - .1, 9.0, -6.6)], [(x - .1, 7.7, .9), (x + .1, 7.7, .9), (x + .1, 7.86, .9), (x - .1, 7.86, .9)]], CARBON))
    roof = [(-7.2, 8.72), (-4.5, 8.62), (-1.0, 8.20), (1.3, 7.86), (1.55, 7.94), (-1.0, 8.42), (-4.5, 8.88), (-7.2, 9.02)]
    o.append(prism([(-z, y) for z, y in roof][::-1], 12.06, .03, WHITE).rot('y', 90)); o.append(lampstrip([(-6, 7.84, 1.42), (6, 7.84, 1.42)], .055)); o.append(snowcap(11.9, 5.6, .30, 4).rot('x', 7.5).at(0, 8.72, -3.6))
    for x in (-3, 3): o += [box(1.5, .1, .24, .03, GRAPH).at(x, 7.9, -1.6), quad(1.3, .16, AMBER).rot('x', 90).at(x, 7.89, -1.7)]
    o += [quad(11.9, 1.0, GLASS).at(0, 1.35, .52), box(12, .06, .1, .02, STEEL).at(0, 2.35, .5), box(12, 1.9, .14, .03, CARBON).at(0, -.6, .46), quad(11.4, .9, PIC, (0, .125, .5, .1625)).at(0, .15, .54), box(12, 5.0, .12, .03, GRAPH).at(0, 1.2, -6.3)]
    return merge(o)

for _i in range(4):
    def _c(i=_i):
        r = np.random.default_rng(40 + i); o = []; n = 8
        for k in range(n):
            if r.random() < .12: continue
            o.append(person(i * 20 + k + 1).at(-2.8 + 5.6 * k / (n - 1) + r.uniform(-.12, .12), 0, r.uniform(-.1, .1)))
        return merge(o)
    K[f'crowd{_i}'] = (_c, True, dict(rays=24, crease_deg=95))

@piece(rays=40)
def fire():
    """Fire bowl on three legs, embers inside, people come in around it."""
    return merge(lathe([(.10, 0), (.42, .10), (.66, .36), (.70, .46), (.62, .44), (.38, .24), (0, .16)], 14, GRAPH, mats=[COPPER, COPPER, COPPER, GRAPH, AMBER, AMBER]).at(0, .42, 0), ring(beam((.35, .5, 0), (.62, -.1, 0), .06, .09, GRAPH), 3), ring(box(.09, .08, .5, .02, RUBBER).rot('x', 24).at(.2, .72, 0), 5))

@piece()
def flagpole(): return merge(tube([(0, -.5, 0), (0, 9.2, 0)], [.075, .035], 7, WHITE), cyl(.2, .3, 8, m=GRAPH), ball(.09, 8, COPPER).at(0, 9.25, 0))

@piece(ground=False)
def flag():
    """Banner of cloth, moved in the vertex shader: uv.x grows away from the pole."""
    n, m, w, h = 14, 5, 2.9, 1.7; v = [(w * i / n, h * j / m, 0) for i in range(n + 1) for j in range(m + 1)]; t, uv = [], []
    for i in range(n):
        for j in range(m): a = i * (m + 1) + j; q = [a, a + m + 1, a + m + 2, a + 1]; U = [(x // (m + 1) / n, x % (m + 1) / m) for x in q]; t += [(q[0], q[1], q[2]), (q[0], q[2], q[3])]; uv += [[U[0], U[1], U[2]], [U[0], U[2], U[3]]]
    p = Part(v, t, CLOTH, uv); b = Part(v, [x[::-1] for x in t], CLOTH, [x[::-1] for x in uv]); return p + b

# ── the station ──
@piece()
def hall():
    """Main hall of the geothermal station: a low chamfered hull on legs, two bands of amber glass, copper heat exchangers on the roof."""
    o = []; sec = [(-8, 1.6), (-6.6, .7), (6.6, .7), (8, 1.6), (7.4, 8.4), (5.2, 10.4), (-5.2, 10.4), (-7.4, 8.4)]; L = 44
    body = prism([(-z, y) for z, y in sec][::-1], L, .22, WHITE).rot('y', 90); o.append(body)
    for x in np.arange(-L / 2 + 3.5, L / 2, 7.4): o += [prism([(-z * 1.012, (y - 5.5) * 1.012 + 5.5) for z, y in sec][::-1], .5, .06, CARBON).rot('y', 90).at(x, 0, 0)] + [box(.7, 2.6, 1.1, .1, CARBON, (.7, .8)).at(x, -1.7, z) for z in (-5.4, 5.4)]
    for k in range(6): x = -L / 2 + 3.5 + 7.4 * k + 3.7 - 3.7 * 0; 
    for k in range(5): x = -L / 2 + 3.5 + 7.4 * (k + .5); o += [windows(6.2, 2.1, 5, .12, seed=k).rot('x', -4.6).at(x, 5.2, 7.82), windows(6.2, 1.2, 7, .12, seed=k + 9).rot('x', -4.6).at(x, 2.6, 8.05)]
    o += [box(L + 1.6, .22, .5, .05, ROSE).rot('x', -4.6).at(0, 4.35, 7.98), quad(12, 1.5, PIC, (0, .1625, .5, .225)).rot('x', -42).at(-10, 8.7, 7.30)]
    for x in (-15, -9, -3): o += [lathe([(1.5, 0), (1.5, 1.6), (1.15, 2.1), (1.15, 2.7), (1.4, 3.0)], 18, COPPER).at(x, 10.3, -.5), ring(box(.14, 1.7, .2, .03, GRAPH).at(1.55, .1, 0), 10).at(x, 10.3, -.5), cyl(1.05, .1, 14, m=RUBBER).at(x, 13.0, -.5)]
    o += [tube([(-17, 11.4, 1.6), (6, 11.4, 1.6), (7.6, 11.1, 1.6), (8.2, 10.2, 1.6)], .34, 9, COPPER), tube([(-17, 11.0, -2.8), (9, 11.0, -2.8), (10.4, 10.2, -2.8)], .26, 8, STEEL), box(9, 2.4, 6, .3, GRAPH, (.9, .8)).at(14, 10.2, 0), windows(7.6, 1.2, 6, .12, seed=77).at(14, 10.8, 2.85)]
    o += [cyl(.06, 6, 6, m=STEEL).at(17, 12.4, -1), ball(.16, 8, BEACON).at(17, 18.5, -1), snowcap(16, 9.4, .5, 3).at(-14, 10.36, 0).scale(1, 1, 1), snowcap(12, 9.2, .45, 5).at(4, 10.36, 0)]
    # terrace with rail, stairs, doors
    o += [box(L - 6, .35, 5, .08, GRAPH).at(0, .1, 10.6), row(rod((0, .4, 0), (0, 1.5, 0), .035, 5, STEEL), 20, dx=2).at(-19, 0, 13), rod((-19, 1.5, 13), (19, 1.5, 13), .045, 6, STEEL), lampstrip([(-19, .38, 13.08), (19, .38, 13.08)], .04), box(2.6, 2.6, .3, .06, CARBON).at(19.2, .7, 7.9), quad(2.2, 2.2, WINDOW, (0, 0, 2, 2), .4).at(19.2, .8, 8.08)]
    return merge(o)

@piece()
def control():
    """Control tower: a slim stem carrying a glowing ring of glass."""
    o = [lathe([(3.4, 0), (2.3, 2.2), (1.55, 9), (1.45, 18), (2.4, 21.5), (5.2, 23.4)], 28, WHITE), ring(box(.22, 20, .5, .05, CARBON, (.6, .5)).at(1.75, 1, 0), 6)]
    n = 18
    for i in range(n): o.append(merge(quad(1.98, 2.9, WINDOW, (0, 0, 2, 2.9), i / n).rot('x', 10).at(0, 0, 5.52), box(.16, 3.2, .3, .03, CARBON).rot('x', 10).at(1.0, -.08, 5.42)).rot('y', 360 * i / n).at(0, 23.7, 0))
    o += [lathe([(5.2, 23.4), (5.62, 23.6), (5.62, 23.8), (5.2, 23.8)], 36, CARBON), lathe([(6.05, 26.6), (6.7, 26.9), (6.7, 27.15), (4.4, 28.0), (2.2, 28.5), (0, 28.6)], 36, WHITE), lathe([(6.72, 26.98), (6.76, 27.02), (6.72, 27.08)], 36, AMBER), lathe([(3.0, 28.2), (3.0, 29.4), (0, 29.7)], 20, GRAPH), cyl(.08, 7, 6, m=STEEL).at(0, 29.5, 0), ball(.2, 8, BEACON).at(0, 36.6, 0), lathe([(0, 0), (.9, .1), (1.5, .5), (1.55, .55), (.9, .3), (0, .22)], 16, WHITE).rot('x', 60).at(1.4, 30.2, .8)]
    o += [quad(1.0, 2.0, WINDOW, (0, 0, 1, 2), .3).at(0, 1.0, 2.9)]; return merge(o)

@piece()
def stack():
    """Steam stack: a waisted ceramic cooler with a copper collar."""
    o = [lathe([(4.6, 0), (4.1, 2.5), (3.3, 7), (2.85, 11.5), (2.95, 15), (3.35, 17.2), (3.1, 17.25), (2.7, 15), (2.6, 13)], 32, WHITE, mats=[CARBON, WHITE, WHITE, WHITE, WHITE, COPPER, GRAPH, GRAPH]), lathe([(3.05, 13.6), (3.2, 13.7), (3.22, 14.6), (3.08, 14.7)], 32, COPPER), lathe([(4.2, 2.35), (4.34, 2.5), (4.2, 2.65)], 32, AMBER)]
    o += [ring(beam((5.1, -.3, 0), (4.0, 3.2, 0), .3, .5, CARBON), 10), tube([(3.4, 7.5, 0), (5, 7.5, 0), (5.8, 6.7, 0), (5.8, -.4, 0)], .42, 10, COPPER), ring(cyl(.62, .24, 10, m=STEEL).at(0, 0, 0), 1).at(5.8, 3, 0)]; return merge(o)

@piece()
def pipeline():
    """12 m of geothermal main on sledges, with an expansion loop every other piece."""
    o = [rod((-6, 1.7, 0), (6, 1.7, 0), .42, 12, WHITE), rod((-6, 1.25, .75), (6, 1.25, .75), .20, 9, COPPER)]
    for x in (-5.9, -2, 2): o.append(lathe([(.5, 0), (.56, .05), (.56, .23), (.5, .28)], 14, GRAPH).rot('z', -90).at(x, 1.7, 0))
    for x in (-3.8, 3.8): o += [beam((x, -.5, -.6), (x, 1.5, -.1), .14, .2, CARBON), beam((x, -.5, 1.2), (x, 1.4, .5), .14, .2, CARBON), box(.3, .16, 2.1, .04, CARBON).at(x, 1.05, .3)]
    o.append(snowcap(11.6, .5, .12, 8).at(0, 2.1, 0)); return merge(o)

@piece()
def tank():
    return merge(ball(4.2, 28, WHITE).at(0, 5.6, 0), ring(beam((3.7, 0, 0), (3.6, 5.2, 0), .28, .28, CARBON), 8), lathe([(4.24, -.18), (4.34, 0), (4.24, .18)], 32, ROSE).at(0, 5.6, 0), cyl(.8, .5, 12, m=STEEL).at(0, 9.6, 0), tube([(0, 10, 0), (0, 10.8, 0), (1.6, 10.9, 0), (4.9, 9, 0), (5.3, 7, 0), (5.3, 0, 0)], .16, 7, COPPER), lathe([(3.4, 0), (2.4, .7), (0, 1.1)], 16, SNOW).at(0, 8.45, 0).scale(.82, 1, .82))

def geodome(r, seg, mats, rib=.09, cut=.0):
    """Triangulated dome shell with ribs."""
    import bmesh as bmm; bm = bmm.new(); bmm.ops.create_icosphere(bm, subdivisions=seg, radius=r); V = np.array([tuple(v.co) for v in bm.verts])[:, [0, 2, 1]]; F = [[v.index for v in f.verts] for f in bm.faces]; E = [[v.index for v in e.verts] for e in bm.edges]; bm.free(); y0 = -.12 * r; o = []; rr = np.random.default_rng(5); keep = [f for f in F if V[f][:, 1].min() > y0]
    for f in keep:
        q = V[f]; c = q.mean(0); q = c + (q - c) * .97; n = np.cross(q[1] - q[0], q[2] - q[0]); q = q if n @ c > 0 else q[::-1]; o.append(Part(q, [(0, 1, 2)], mats[rr.random() < cut], [[(0, 0), (1, 0), (.5, 1)]], par=rr.random()))
    s = set(); [s.update({tuple(sorted((f[a], f[(a + 1) % 3]))) for a in range(3)}) for f in keep]; o += [rod(V[a] * 1.004, V[b] * 1.004, rib, 5, GRAPH) for a, b in s]; return merge(o)
@piece()
def dome():
    """Research dome: glowing membrane panes in a carbon geodesic, on a ceramic drum."""
    d = geodome(11.5, 3, (MEMB, WHITE), .10, .34).at(0, 2.6, 0); r = 11.55
    return merge(d, lathe([(r + .5, 0), (r + .2, 1.3), (r, 1.5), (r - .5, 1.55)], 40, WHITE, mats=[CARBON, WHITE, WHITE]), lathe([(r + .24, 1.18), (r + .32, 1.24), (r + .2, 1.32)], 40, AMBER), box(4.2, 3.4, 4, .3, WHITE, (.8, .9)).at(0, 0, r), quad(2.0, 2.4, WINDOW, (0, 0, 2, 2.4), .5).at(0, .3, r + 2.05), box(2.4, .2, .3, .05, ROSE).at(0, 2.8, r + 2.05), cyl(.07, 5, 6, m=STEEL).at(3, 13, 0), ball(.16, 8, BEACON).at(3, 18, 0))

@piece()
def hut():
    """Expedition cabin on stilts."""
    o = [prism([(-2.7, 0), (2.7, 0), (3.0, .5), (3.0, 2.4), (1.6, 3.6), (-1.6, 3.6), (-3.0, 2.4), (-3.0, .5)], 7.6, .12, ROSE).at(0, 1.1, 0)]
    for z in (-3.86, 3.86): o += [prism([(-2.5, .1), (2.5, .1), (2.75, .55), (2.75, 2.3), (1.5, 3.35), (-1.5, 3.35), (-2.75, 2.3), (-2.75, .55)], .12, .02, WHITE).at(0, 1.1, z)]
    o += [quad(1.1, 1.0, WINDOW, (0, 0, 1, 1), .2).at(-1.2, 2.3, 3.94), quad(1.0, 1.9, WINDOW, (0, 0, 1, 2), .7).at(1.0, 1.3, 3.94), box(5.6, .14, 1.8, .03, GRAPH).at(0, 1.05, 4.8), snowcap(4.4, 7.4, .4, 2).at(0, 4.68, 0)]
    for s in (-1, 1): o += [windows(4.4, 1.1, 4, .1, seed=5 + s).rot('y', 90 * s).at(s * 3.02, 2.4, 0)] + [beam((s * 2.6, -.8, z), (s * 2.2, 1.2, z), .16, .16, CARBON) for z in (-2.9, 2.9)]
    o += [tube([(1.2, 4.5, -2), (1.2, 6.0, -2)], .16, 8, COPPER), cyl(.24, .12, 8, m=COPPER).at(1.2, 6.0, -2), row(rod((0, 1.1, 0), (0, 2.1, 0), .03, 4, STEEL), 5, dx=1.3).at(-2.6, 0, 5.6), rod((-2.6, 2.1, 5.6), (2.6, 2.1, 5.6), .035, 5, STEEL)]; return merge(o)

@piece(rays=48)
def tent():
    d = geodome(2.3, 2, (MEMB, TINT), .035, .42).at(0, .15, 0); return merge(d, box(1.2, 1.5, .9, .1, TINT, (.8, .8)).at(0, 0, 2.2), quad(.7, 1.1, MEMB, par=.9).at(0, .15, 2.67))

@piece()
def crates():
    r = np.random.default_rng(9); o = []
    for x, y, z, w, h, d, m, a in ((0, 0, 0, 2.4, 1.2, 1.4, WHITE, 3), (.2, 1.2, .1, 1.6, .8, 1.2, ROSE, -8), (2.4, 0, .3, 1.4, 1.0, 1.4, GRAPH, 12), (2.3, 1.0, .2, 1.2, .5, 1.0, WHITE, 25), (-2.1, 0, .4, 1.1, .7, 1.1, ROSE, -20)):
        o.append(merge(box(w, h, d, .06, m), box(w * 1.02, .07, d * 1.02, .02, CARBON).at(0, h * .3, 0), box(w * 1.02, .07, d * 1.02, .02, CARBON).at(0, h * .72, 0), snowcap(w * .9, d * .9, .1, int(w * 10)).at(0, h, 0) if y > 0 or m == GRAPH else Part()).rot('y', a).at(x, y, z))
    return merge(o)

@piece()
def cat():
    """Tracked snow cat."""
    o = []
    for s in (-1, 1): o += [prism([(-2.6, .3), (-2.1, 0), (2.0, 0), (2.7, .5), (2.4, 1.05), (-2.3, 1.05), (-2.7, .75)], .85, .06, RUBBER).rot('y', 90).at(s * 1.35, 0, 0), row(cyl(.3, .9, 10, m=GRAPH).rot('z', 90).at(.45, 0, 0), 5, dz=.95).at(s * 1.35, .5, -1.9)]
    o += [box(2.2, .6, 5.0, .1, CARBON).at(0, .8, 0), prism([(-2.4, 0), (1.6, 0), (2.3, .7), (1.7, .95), (.9, 2.0), (-1.9, 2.1), (-2.4, 1.6)], 2.4, .1, ROSE).rot('y', -90).at(0, 1.35, 0), quad(2.0, 1.2, GLASS).rot('x', -37).at(0, 2.35, 1.55), box(2.2, .16, 1.8, .05, WHITE).at(0, 3.45, -.5), row(cyl(.13, .12, 8, m=LIGHT).rot('x', 90), 4, dx=.5).at(-.75, 3.6, .5), row(quad(.34, .22, LIGHT), 2, dx=1.5).at(-.75, 1.75, 2.12), beam((0, .7, 2.6), (0, .8, 3.3), 1.4, .15, STEEL), prism([(-2.0, 0), (2.0, 0), (1.9, .9), (-1.9, .9)], .12, .03, WHITE).rot('x', -12).at(0, .1, 3.4)]
    for s in (-1, 1): o.append(quad(1.7, .8, WINDOW, (0, 0, 1.7, .8), .6).rot('y', 90 * s).at(s * 1.215, 2.4, -.55))
    return merge(o)

# ── energy and transport ──
@piece()
def turbine():
    """Tower and nacelle; the rotor is separate. Hub at y = 46, z = 3.4."""
    o = [lathe([(2.6, 0), (2.4, .5), (1.75, .9), (1.45, 16), (1.05, 44.4), (0, 44.5)], 24, WHITE), lathe([(1.5, 13.0), (1.53, 13.1), (1.49, 15.0), (1.47, 15.1)], 24, ROSE), loft([[(math.cos(a) * w, 46 + math.sin(a) * w * .95, z) for a in np.linspace(0, 2 * math.pi, 14, endpoint=False)] for z, w in ((-5.2, .9), (-4.6, 1.45), (0, 1.7), (1.9, 1.6), (2.5, 1.15))], WHITE), cyl(.05, 2, 6, m=STEEL).at(0, 47.4, -4), ball(.2, 8, BEACON).at(0, 49.5, -4), quad(.9, 1.9, WINDOW, (0, 0, 1, 2), .3).at(0, 1.1, 1.78)]; return merge(o)
@piece(ground=False)
def rotor():
    """Three swept blades around +Z."""
    o = [lathe([(1.2, -.5), (1.25, .2), (.9, 1.2), (.35, 1.75), (0, 1.85)], 18, WHITE).rot('x', 90)]
    secs = []
    for y, c, th, tw, sw in ((.9, 1.1, .8, 50, 0), (2.4, 1.5, .5, 34, 0), (5, 2.0, .34, 20, 0), (10, 1.55, .22, 11, .15), (16, 1.05, .14, 6, .5), (21, .62, .08, 3, 1.1), (23.2, .12, .03, 1, 1.6)):
        a = math.radians(tw); q = [(-.3, 0), (-.05, .5), (.35, .28), (.7, 0), (.3, -.18), (-.1, -.35)]; secs.append([((x * math.cos(a) * c - z * th * math.sin(a)) + sw, y, x * math.sin(a) * c + z * th * math.cos(a)) for x, z in q])
    b = loft(secs, WHITE); tip = b.v[b.t].mean(1)[:, 1] > 16; b.m[tip] = ROSE; return merge(o, [b.rot('z', 120 * i) for i in range(3)])
@piece()
def pylon():
    """Cable-car pylon: a slender A with a bow yoke. Cable saddles at x = +-3.2, y = 30."""
    o = []
    for s in (-1, 1): o += [loft([[(s * x + w * a, y, z + w * b) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for y, x, z, w in ((-1, 3.2, 0, .62), (12, 1.9, 0, .45), (24, .75, 0, .34), (30, .4, 0, .28))], CARBON), box(2.2, .8, 2.2, .2, GRAPH, (.8, .8)).at(s * 3.2, -.4, 0), box(.8, .35, 2.6, .08, STEEL).at(s * 3.2, 29.6, 0), row(cyl(.24, .16, 10, m=GRAPH).rot('z', 90), 5, dz=.5).at(s * 3.2, 30.02, -1.0)]
    for y in (6, 12, 18, 24): w = 3.2 - (y + 1) * .107; o.append(beam((-w, y, 0), (w, y, 0), .22, .3, CARBON))
    o += [prism([(-4.0, 29.3), (-3.8, 28.9), (-1, 28.2), (1, 28.2), (3.8, 28.9), (4.0, 29.3), (1, 29.4), (-1, 29.4)], .8, .06, WHITE), lampstrip([(-3.8, 28.8, .42), (-1, 28.1, .42), (1, 28.1, .42), (3.8, 28.8, .42)], .05), ball(.18, 8, BEACON).at(0, 30.6, 0), row(rod((-.25, 0, 0), (.25, 0, 0), .025, 4, STEEL), 24, dy=.5).at(1.9, 2, .55)]; return merge(o)
@piece(ground=False)
def cabin():
    """Cable car cabin, hanging from the origin."""
    sec = [(-1.35, 0), (1.35, 0), (1.75, .5), (1.8, 2.3), (1.3, 2.95), (-1.3, 2.95), (-1.8, 2.3), (-1.75, .5)]; o = [prism(sec, 4.6, .14, ROSE).at(0, -6.4, 0), prism([(x * 1.01, y) for x, y in sec], .3, .04, WHITE).at(0, -6.4, 2.0), prism([(x * 1.01, y) for x, y in sec], .3, .04, WHITE).at(0, -6.4, -2.0)]
    for s in (-1, 1): o += [windows(3.5, 1.5, 3, .1, seed=3).rot('y', 90 * s).at(s * 1.80, -5.75, 0), windows(2.7, 1.4, 2, .1, seed=6).rot('y', 0 if s > 0 else 180).at(0, -5.7, s * 2.34)]
    o += [tube([(0, -3.4, 0), (0, -2.0, 0), (.0, -.7, 0), (0, 0, 0)], .11, 8, CARBON), beam((0, -3.42, -1.6), (0, -3.42, 1.6), .16, .2, CARBON), rod((0, -3.4, -1.5), (0, -1.6, 0), .05, 5, STEEL), rod((0, -3.4, 1.5), (0, -1.6, 0), .05, 5, STEEL), box(.3, .3, 1.8, .06, STEEL).at(0, -.12, 0)]; return merge(o)
@piece()
def dish():
    """Radio telescope on the ridge: 9 m mesh dish."""
    o = [lathe([(2.6, 0), (2.2, .8), (1.3, 1.2), (1.1, 5.4), (1.5, 6.0)], 20, WHITE), box(1.0, 3.2, 2.6, .2, GRAPH, (.8, .7)).at(-1.6, 5.6, 0), box(1.0, 3.2, 2.6, .2, GRAPH, (.8, .7)).at(1.6, 5.6, 0)]
    pr = [(r, r * r * .062) for r in np.linspace(0, 5.6, 8)]; d = lathe([(0, -.35)] + [(r, h - .16) for r, h in pr[1:]] + [(5.7, pr[-1][1])] + [(r, h) for r, h in pr[::-1]], 36, WHITE, mats=[GRAPH] * 7 + [ROSE] + [WHITE] * 8)
    d = merge(d, ring(rod((4.4, 1.2, 0), (.3, 4.6, 0), .05, 5, STEEL), 3), cyl(.35, .7, 10, m=CARBON).at(0, 4.4, 0), ring(beam((.4, -.4, 0), (5.2, 1.35, 0), .08, .3, CARBON), 12), ball(.09, 6, BEACON).at(0, 5.2, 0)); o.append(d.rot('x', 48).at(0, 8.6, .4)); return merge(o)

# ── bridges ──
@piece(ground=False)
def deckrib():
    """8 m of deck edge and rib under a 18 m road: carbon trough, copper heating main, lamps on the outside. y = 0 is the road surface."""
    o = [prism([(-10.2, -.9), (-9.4, -1.5), (-3, -2.9), (3, -2.9), (9.4, -1.5), (10.2, -.9), (10.2, -1.3), (9.3, -2.0), (3, -3.5), (-3, -3.5), (-9.3, -2.0), (-10.2, -1.3)], .5, .05, CARBON)]
    for s in (-1, 1): o += [box(.7, .5, 8.0, .08, WHITE).at(s * 10.6, -1.25, 0), tube([(s * 10.98, -1.0, -4), (s * 10.98, -1.0, 4)], .045, 5, AMBER), rod((s * 3, -3.2, -4), (s * 3, -3.2, 4), .24, 8, COPPER if s > 0 else CARBON), rod((s * 3, -3.2, -4), (s * 9.6, -1.6, 0), .09, 5, CARBON), rod((s * 3, -3.2, 4), (s * 9.6, -1.6, 0), .09, 5, CARBON)]
    o.append(box(5.4, .3, 8.0, .05, GRAPH).at(0, -2.8, 0)); return merge(o)
@piece(ground=False)
def stayed():
    """Bridge pylon: two carbon needles that lean together over the road, ring of light at the anchor. y = 0 is the road surface."""
    o = []
    for s in (-1, 1):
        o.append(loft([[(s * (x + w), y, 0), (s * x, y, d), (s * (x - w), y, 0), (s * x, y, -d)] for y, x, w, d in ((-46, 8.5, 1.6, 2.4), (-14, 13.2, 1.15, 1.9), (0, 14.4, .95, 1.6), (12, 13.0, .75, 1.3), (30, 6.2, .5, .9), (46, 1.0, .26, .45))], WHITE)); o.append(lampstrip([(s * 12.3, 12, 1.0), (s * 9.4, 22, .85), (s * 5.7, 30, .62), (s * .8, 45, .3)], .06)); o.append(beam((s * 10.4, -1.2, 0), (s * 14.2, -1.6, 0), 1.6, .9, CARBON))
    o += [beam((-12.6, -15, 0), (12.6, -15, 0), 1.2, 1.4, CARBON), beam((-9.8, 20.6, 0), (9.8, 20.6, 0), .5, .9, CARBON), box(1.4, 3.4, 1.4, .2, CARBON, (.6, .6)).at(0, 44.2, 0), cyl(.06, 5, 6, m=STEEL).at(0, 47, 0), ball(.24, 8, BEACON).at(0, 52, 0)]; return merge(o)
@piece(ground=False)
def rodunit(): return tube([(0, 0, 0), (0, 0, 1)], 1.0, 6, STEEL, caps=False)
@piece(ground=False)
def footbridge():
    """A walkway high over the canyon: 46 m truss with people-sized rails and hanging lamps. y = 0 is the deck."""
    o = [truss((-23, -.9, 0), (23, -.9, 0), 2.6, 1.4, 20, .055), box(46, .12, 2.4, .03, GRAPH).at(0, -.12, 0)]
    for z in (-1.25, 1.25): o += [rod((-23, 1.1, z), (23, 1.1, z), .04, 5, STEEL), row(rod((0, 0, z), (0, 1.1, z), .025, 4, STEEL), 24, dx=2).at(-23, 0, 0), quad(46, .9, GLASS, two=True).at(0, .1, z), lampstrip([(-23, -.2, z * 1.06), (23, -.2, z * 1.06)], .045)]
    for x in (-15, -5, 5, 15): o += [rod((x, -1.6, 0), (x, -3.2, 0), .02, 4, STEEL), lathe([(.05, .5), (.32, .1), (.34, 0)], 10, COPPER).at(x, -3.7, 0), ball(.2, 8, AMBER).at(x, -3.72, 0)]
    return merge(o)
@piece(ground=False)
def lookout():
    """Viewing balcony that juts out from the rim. Origin at the rim, floor y = 0, reaches +Z."""
    o = [prism([(-5, 2), (5, 2), (3.6, -8.5), (2.2, -10), (-2.2, -10), (-3.6, -8.5)], .3, .05, GRAPH).rot('x', 90).scale(1, 1, 1).at(0, -.15, 0)]
    pts = [(-4.6, 0, 0), (-3.4, 0, 8.4), (-2.1, 0, 9.8), (2.1, 0, 9.8), (3.4, 0, 8.4), (4.6, 0, 0)]
    o += [tube([(x, 1.1, z) for x, _, z in pts], .045, 5, STEEL), tube([(x, -.32, z * 1.015) for x, _, z in pts], .05, 5, AMBER)] + [rod((x, 0, z), (x, 1.1, z), .035, 5, STEEL) for x, _, z in pts] + [beam((s * 2.8, -.3, 8), (s * 3.2, -7, -1.5), .22, .5, CARBON) for s in (-1, 1)]
    return merge(o)
@piece(ground=False)
def hoop():
    """Tunnel frame for the way through the ice: slender arch with an amber inner line. Road frame, y = 0 is the surface."""
    P = arc(15.6, 15.2, -4, 184, 33); secs = []
    for i, p in enumerate(P): n = p / np.linalg.norm(p); secs.append([p + n * .30 + (0, 0, .28), p + n * .30 - (0, 0, .28), p - n * .22 - (0, 0, .2), p - n * .22 + (0, 0, .2)])
    return merge(loft(secs, CARBON), tube(P * .982, .05, 6, AMBER))

# ── small things ──
@piece()
def pole(): return merge(tube([(0, -.6, 0), (0, 3.0, 0)], .035, 6, ROSE), cyl(.05, .5, 6, m=WHITE).at(0, 2.2, 0), ball(.075, 6, AMBER).at(0, 3.05, 0))
@piece()
def fence():
    """Snow fence, 10 m."""
    o = [row(beam((0, -.5, 0), (0, 2.1, -.25), .09, .09, CARBON), 5, dx=2.5).at(-5, 0, 0)] + [beam((-5, y, -.02 - y * .1), (5, y + .03, -.02 - y * .1), .03, .15, ROSE if k == 5 else GRAPH) for k, y in enumerate((.35, .65, .95, 1.25, 1.55, 1.85))]; return merge(o)
@piece()
def sensor():
    """Weather mast."""
    o = [tube([(0, -.5, 0), (0, 8.5, 0)], [.07, .04], 6, STEEL), ring(rod((0, 6, 0), (2.6, -.2, 0), .012, 3, STEEL), 3), box(.5, .7, .3, .05, WHITE).at(.0, 1.4, .2), quad(1.4, .9, GLASS).rot('x', -50).at(0, 3.0, .3), box(1.5, .05, 1.0, .02, STEEL).rot('x', 40).at(0, 3.2, 0), rod((-.8, 7.6, 0), (.8, 7.6, 0), .025, 5, STEEL), ring(ball(.09, 6, ROSE).at(.3, 0, 0), 3).at(.8, 7.8, 0), prism([(0, 0), (.6, .16), (.6, -.16)], .02, 0, ROSE).at(-1.2, 7.8, 0), ball(.09, 6, BEACON).at(0, 8.6, 0)]; return merge(o)
@piece(ground=False)
def drone():
    """Broadcast drone, 1.8 m."""
    o = [loft([[(math.cos(a) * w, math.sin(a) * h, z) for a in np.linspace(0, 2 * math.pi, 10, endpoint=False)] for z, w, h in ((-.7, .08, .06), (-.4, .22, .14), (.1, .30, .18), (.5, .2, .12), (.65, .05, .04))], WHITE), ball(.16, 10, GLASS).at(0, -.2, .3)]
    for a in (45, 135, 225, 315): c, s = math.cos(math.radians(a)), math.sin(math.radians(a)); o += [beam((0, 0, 0), (c * .85, .06, s * .85), .06, .05, CARBON), lathe([(.42, -.03), (.45, 0), (.42, .05), (.39, .02)], 20, CARBON).at(c * .9, .08, s * .9), ball(.05, 6, BEACON if a > 180 else AMBER).at(c * .9, .0, s * .9)]
    return merge(o)
@piece(ground=False)
def airship():
    """Survey airship: a faceted ceramic hull, glass gondola with warm light, four ducted fans. 62 m."""
    n = 16; prof = ((-31, .3), (-28, 3.0), (-20, 6.0), (-8, 8.0), (6, 8.4), (18, 7.0), (26, 4.2), (30.4, 1.2), (31, .2)); hullp = loft([[(math.cos(a) * r, math.sin(a) * r * .86, z) for a in np.linspace(0, 2 * math.pi, n, endpoint=False)] for z, r in prof], WHITE); o = [hullp]
    for a in range(0, 360, 45): o.append(tube([(math.cos(math.radians(a)) * r * 1.004, math.sin(math.radians(a)) * r * .864, z) for z, r in prof[1:-1]], .09, 4, GRAPH))
    c = hullp.v[hullp.t].mean(1); hullp.m[(c[:, 2] > 12) & (c[:, 2] < 18.5)] = ROSE
    o += [prism([(-10, 0), (8, 0), (11, 1.6), (11, 2.6), (-12, 2.6), (-12, 1.2)], 4.6, .25, CARBON).rot('y', -90).at(0, -9.4, 0)] + [windows(17, 1.2, 9, .16, seed=8).rot('y', 90 * s).at(s * 2.36, -8.5, -1) for s in (-1, 1)] + [quad(3.6, 1.5, WINDOW, (0, 0, 3.6, 1.5), .5).rot('x', 58 - 90 + 0).at(0, -9.0, 8.6)][0:0]
    for a in (45, 135, 225, 315): q = prism([(5, -22), (12.5, -29), (12.5, -31.5), (4, -30.5)], .5, .08, ROSE if a < 180 else WHITE).rot('x', 90); o.append(q.rot('z', a))
    for s in (-1, 1):
        for z in (-9, 9): o += [beam((s * 6.5, -4.5, z), (s * 10.6, -5.4, z), .9, .22, CARBON), lathe([(1.7, -.9), (1.9, 0), (1.7, 1.0), (1.5, .9), (1.55, -.8)], 20, CARBON).rot('x', 90).at(s * 11.8, -5.6, z), cyl(.5, 1.6, 10, m=GRAPH).rot('x', 90).at(s * 11.8, -5.6, z - .8)]
    o += [ball(.3, 8, BEACON).at(0, 7.4, 0), ball(.3, 8, BEACON).at(0, -8.0, 14), ball(.25, 8, AMBER).at(0, -9.7, -6)]; return merge(o)
@piece(rays=30)
def sledcamp():
    """Folding table, lantern, stools: what stands round a fire."""
    o = [box(1.8, .06, .8, .02, WHITE).at(0, .74, 0)] + [rod((x, 0, z), (x * .8, .74, z * .8), .025, 4, STEEL) for x in (-.8, .8) for z in (-.35, .35)] + [cyl(.24, .42, 8, m=ROSE).at(x, 0, z) for x, z in ((-1.6, .9), (.2, 1.3), (1.7, .7))] + [ball(.13, 8, AMBER).at(.4, .95, 0), cyl(.1, .1, 8, m=COPPER).at(.4, .8, 0), box(.5, .3, .35, .05, COPPER).at(-.4, .8, 0)]; return merge(o)

def rock_(seed, w, h):
    """Weathered outcrop: a hull carved by random planes, snow on what faces up."""
    r = np.random.default_rng(seed); n = 900; p = r.normal(size=(n, 3)); p /= np.linalg.norm(p, axis=1, keepdims=True); d = np.full(n, 1.0)
    for _ in range(26): q = r.normal(size=3); q[1] *= .5; q /= np.linalg.norm(q); c = p @ q; o = r.uniform(.62, 1.0); m = c > .05; d[m] = np.minimum(d[m], o / c[m])
    p = p * d[:, None] * (w, h, w * .8); f = ConvexHull(np.unique(p, axis=0)); v = f.points; q = hull(v[f.vertices], ROCK); return q.cp(q.v * (1, 1, 1)).at(0, h * .25, 0)
for _i, (_w, _h) in enumerate(((3.2, 2.4), (6, 5.2), (9, 5.0))):
    def _r(i=_i, w=_w, h=_h): r = np.random.default_rng(i + 3); return merge([rock_(i * 10 + k, w * s, h * s).rot('y', r.uniform(0, 360)).at(x * w, 0, z * w) for k, (s, x, z) in enumerate(((1, 0, 0), (.6, .8, .3), (.45, -.7, .5), (.3, .3, .9)))])
    K[f'rock{_i}'] = (_r, True, dict(crease_deg=20, rays=40))

if __name__ == '__main__':
    only = sys.argv[1:]; g = Glb(); D = {}; tot = 0
    for name, (f, ground, kw) in K.items():
        if only and name not in only: continue
        p = f(); d = finish(p, ground, **kw); D[name] = d; tot += len(d['i']); print(f"{name:10s} {len(d['i']):6d} tris {len(d['p']):6d} verts  size {np.ptp(d['p'], axis=0).round(1)}")
        u = d['u']; g.add(name, d['p'], d['i'], n=d['n'], u8={'_C': np.round(d['c'] * 255), '_A': np.round(d['a'] * 255)}, u16={'_U': np.clip(np.round(u * 4096), 0, 65535)})
    if not only:
        g.write('kit.glb'); np.savez(os.path.join(TMP, 'kit.npz'), **{f'{n}.{k}': d[k].astype(np.float32 if k != 'i' else np.uint32) for n, d in D.items() for k in ('p', 'n', 'c', 'a', 'u', 'i')})
    print('total', tot, 'tris', len(D), 'pieces')
