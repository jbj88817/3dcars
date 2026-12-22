"""Everything written on the circuit, one atlas (signs.webp). Own lettering: wide, round, one stroke weight. No fonts."""
import subprocess
import numpy as np
from PIL import Image, ImageDraw
from common import *

INK, PAPER, ICE, ROSE_, AMBER_, DEEP, COP = (13, 24, 38), (238, 243, 247), (112, 205, 232), (228, 92, 98), (255, 170, 84), (22, 62, 104), (214, 128, 84)
def ar(cx, cy, r, a0, a1, ry=None, n=14): A = np.radians(np.linspace(a0, a1, n)); return [(cx + r * math.cos(a), cy + (ry or r) * math.sin(a)) for a in A]
# glyphs in a box 1.0 wide, 1 high, y down
O_ = ar(.5, .5, .5, 0, 360, n=40)
G = {
    'A': [[(0, 1), (.5, 0), (1, 1)], [(.2, .64), (.8, .64)]], 'B': [[(0, 0)] + ar(.62, .24, .24, -90, 90) + [(0, .48)], [(0, .48)] + ar(.70, .74, .26, -90, 90) + [(0, 1), (0, 0)]], 'C': [ar(.5, .5, .5, -48, -312, n=30)], 'D': [[(0, 0)] + ar(.45, .5, .5, -90, 90) + [(0, 1), (0, 0)]],
    'E': [[(.86, 0), (0, 0), (0, 1), (.86, 1)], [(0, .5), (.7, .5)]], 'F': [[(.86, 0), (0, 0), (0, 1)], [(0, .5), (.7, .5)]], 'G': [ar(.5, .5, .5, -45, -360, n=30) + [(.56, .5)]], 'H': [[(0, 0), (0, 1)], [(.9, 0), (.9, 1)], [(0, .5), (.9, .5)]], 'I': [[(0, 0), (0, 1)]],
    'K': [[(0, 0), (0, 1)], [(.86, 0), (.02, .56)], [(.32, .38), (.9, 1)]], 'L': [[(0, 0), (0, 1), (.8, 1)]], 'M': [[(0, 1), (0, 0), (.52, .7), (1.04, 0), (1.04, 1)]], 'N': [[(0, 1), (0, 0), (.9, 1), (.9, 0)]], 'O': [O_], 'P': [[(0, 1), (0, 0)] + ar(.58, .29, .29, -90, 90) + [(0, .58)]],
    'R': [[(0, 1), (0, 0)] + ar(.58, .28, .28, -90, 90) + [(0, .56)], [(.42, .56), (.88, 1)]], 'S': [ar(.45, .25, .25, -25, -270, n=18) + ar(.45, .75, .25, -90, 155, n=18)], 'T': [[(0, 0), (.9, 0)], [(.45, 0), (.45, 1)]], 'U': [[(0, 0)] + ar(.45, .55, .45, 180, 0) + [(.9, 0)]], 'V': [[(0, 0), (.48, 1), (.96, 0)]], 'W': [[(0, 0), (.34, 1), (.68, .1), (1.02, 1), (1.36, 0)]],
    'X': [[(0, 0), (.9, 1)], [(.9, 0), (0, 1)]], 'Y': [[(0, 0), (.45, .5), (.9, 0)], [(.45, .5), (.45, 1)]], 'Z': [[(0, 0), (.86, 0), (0, 1), (.86, 1)]], 'J': [[(.6, 0)] + ar(.3, .7, .3, 0, 150)], 'Q': [O_, [(.6, .66), (1, 1.04)]],
    '0': [ar(.36, .5, .36, 0, 360, .5, 32)], '1': [[(.0, .2), (.3, 0), (.3, 1)]], '2': [ar(.36, .32, .33, -165, 40) + [(0, 1), (.74, 1)]], '3': [ar(.34, .25, .27, -160, 90) + ar(.34, .75, .29, -90, 160)], '4': [[(.6, 1), (.6, 0), (0, .7), (.82, .7)]], '5': [[(.68, 0), (.1, 0), (.04, .45)] + ar(.34, .67, .33, -120, 150)], '6': [[(.6, 0), (.1, .5)] + ar(.36, .68, .32, -160, 200, n=26)],
    '7': [[(0, 0), (.72, 0), (.22, 1)]], '8': [ar(.36, .26, .25, 0, 360, n=26), ar(.36, .75, .29, 0, 360, n=26)], '9': [ar(.36, .32, .32, 20, 380, n=26) + [(.14, 1)]], '-': [[(0, .5), (.5, .5)]], '.': [[(0, 1), (0.01, 1)]], ':': [[(0, .28), (0.01, .28)], [(0, .82), (.01, .82)]], ' ': [], '+': [[(0, .5), (.6, .5)], [(.3, .2), (.3, .8)]],
}
def width(t, track): return sum((max((x for s in G[c] for x, _ in s), default=.42)) + track for c in t) - track

class Cv:
    """Canvas in physical proportions, 3x supersampled."""
    def __init__(s, w, h, px, bg): s.k = px * 3; s.w, s.h = w, h; s.im = Image.new('RGB', (round(w * s.k), round(h * s.k)), bg); s.d = ImageDraw.Draw(s.im)
    def line(s, pts, w, col):
        q = [(x * s.k, y * s.k) for x, y in pts]; r = w * s.k / 2; s.d.line(q, fill=col, width=max(1, round(2 * r)))
        for x, y in q: s.d.ellipse((x - r, y - r, x + r, y + r), fill=col)
    def text(s, t, x, y, h, col, weight=.16, track=.34, wide=1.0, align=0, fit=None):
        w = width(t, track / wide) * h * wide
        if fit and w > fit: wide *= fit / w; track *= fit / w; w = fit
        x -= w * align
        for c in t:
            for g in G[c]: s.line([(x + a * h * wide, y + b * h) for a, b in g], weight * h, col)
            x += (max((q for z in G[c] for q, _ in z), default=.42) * wide + track) * h
        return w
    def rect(s, x, y, w, h, col): s.d.rectangle((x * s.k, y * s.k, (x + w) * s.k, (y + h) * s.k), fill=col)
    def poly(s, p, col): s.d.polygon([(x * s.k, y * s.k) for x, y in p], fill=col)
    def disc(s, x, y, r, col): s.d.ellipse(((x - r) * s.k, (y - r) * s.k, (x + r) * s.k, (y + r) * s.k), fill=col)

N = 2048; atlas = Image.new('RGB', (N, N), INK)
def put(cv, u0, v0, u1, v1): x0, x1, y0, y1 = round(u0 * N), round(u1 * N), round((1 - v1) * N), round((1 - v0) * N); atlas.paste(cv.im.resize((x1 - x0, y1 - y0), Image.LANCZOS), (x0, y0))

def mark(c, x, y, r, col, k):
    """Company marks, drawn from a few shapes."""
    if k == 'boreal':     # crystal under an aurora arc
        c.poly([(x, y - r * .5), (x + r * .42, y + r * .1), (x, y + r), (x - r * .42, y + r * .1)], col); c.line([(x + q * r, y + z * r) for q, z in ar(0, .1, .92, -160, -20)], r * .16, col)
    if k == 'halde':
        for i in range(3): c.line([(x + (i - 1) * r * .6 + math.sin(t * 3.1 + 1.4) * r * .16, y + r - t * r * 2 / 3) for t in np.linspace(0, 3, 14)], r * .2, col)
    if k == 'firn': c.poly([(x - r, y + r * .8), (x - r * .1, y - r * .9), (x + r * .2, y - r * .35), (x - r * .45, y + r * .8)], col); c.poly([(x - r * .1, y + r * .8), (x + r * .42, y - r * .1), (x + r, y + r * .8)], col)
    if k == 'lumen': c.disc(x, y, r * .42, col); [c.line([(x + math.cos(a) * r * .66, y + math.sin(a) * r * .66), (x + math.cos(a) * r, y + math.sin(a) * r)], r * .15, col) for a in np.linspace(0, 2 * math.pi, 8, endpoint=False)]
    if k == 'oktant': c.line([(x + q * r, y + z * r) for q, z in ar(0, 0, .92, -90, 200, n=40)], r * .2, col); c.line([(x, y - r * .4), (x, y), (x + r * .42, y + r * .24)], r * .2, col)
    if k == 'vind': [c.poly([(x, y), (x + math.cos(a) * r, y + math.sin(a) * r), (x + math.cos(a + .6) * r * .62, y + math.sin(a + .6) * r * .62)], col) for a in np.radians((-90, 30, 150))]
    if k == 'glow': c.line([(x + q * r, y + z * r) for q, z in ar(0, .3, .95, 180, 360, n=30)], r * .2, col); c.disc(x, y + r * .3, r * .42, col); c.line([(x - r, y + r * .78), (x + r, y + r * .78)], r * .18, col)

# gantry board
c = Cv(14.9, 2.3, 140, INK); mark(c, 1.35, 1.12, .72, ICE, 'boreal'); w = c.text('BOREAL RIFT', 7.55, .5, 1.05, PAPER, .15, .42, 1.25, .5, 9.6); c.text('AFTERGLOW GRAND PRIX', 7.55, 1.86, .17, ICE, .15, 1.0, 1.2, .5); c.text('04', 13.6, .60, .85, AMBER_, .13, .2, 1, .5)
for i in range(7): c.poly([(12.0 + i * 0, 0)] * 3, INK)
put(c, 0, 0, 1, .125)
c = Cv(6.0, 1.2, 170, PAPER); mark(c, .72, .6, .36, INK, 'oktant'); c.text('OKTANT', 1.5, .36, .40, INK, .17, .32, 1.15); c.text('TIME IS A PLACE', 1.5, .91, .105, INK, .15, .7, 1.1); c.rect(5.75, 0, .25, 1.2, ROSE_); put(c, .5, .125, 1, .225)
c = Cv(.6, 2.0, 110, INK); mark(c, .3, .4, .17, ICE, 'boreal'); [c.rect(.12, .8 + i * .14, .36 * f, .07, AMBER_ if i == 2 else PAPER) for i, f in enumerate((1, .7, .9, .5, .8, .6))]; put(c, 0, .5, .06, .75)
def spons(i, name, sub, k, bg, fg, ac, wide=1.2, hh=.62):
    c = Cv(8.78, 1.48, 120, bg); c.poly([(7.75, 0), (8.78, 0), (8.78, 1.48), (7.15, 1.48)], ac); mark(c, .95, .73, .46, fg, k); w = width(name, .34 / wide) * hh * wide; c.text(name, 1.8, .30 if sub else .43, hh, fg, .17, .34, wide, 0, 5.25)
    if sub: c.text(sub, 1.82, 1.13, .13, fg, .15, .75, 1.15)
    b = (0, .25 + .0625 * i, .5, .25 + .0625 * (i + 1)) if i < 4 else (.5, .25 + .0625 * (i - 4), 1, .25 + .0625 * (i - 3)); put(c, *b)
spons(0, 'HALDE', 'GEOTHERMAL POWER', 'halde', INK, PAPER, COP, 1.5); spons(1, 'FIRN CARBON', 'LIGHT STRUCTURES', 'firn', PAPER, INK, ICE, 1.0); spons(2, 'LUMENOR', 'POLAR OPTICS', 'lumen', DEEP, PAPER, AMBER_, 1.35)
spons(3, 'OKTANT', 'TIMEKEEPERS', 'oktant', PAPER, INK, ROSE_, 1.4); spons(4, 'VINDAL', 'TURBINES SINCE 2051', 'vind', ICE, INK, PAPER, 1.45); spons(5, 'AFTERGLOW GP', '', 'glow', ROSE_, PAPER, INK, 1.0)
c = Cv(11.4, .9, 90, INK); [c.text('BOREAL RIFT', .55 + i * 3.7, .30, .28, (PAPER, ICE, PAPER)[i], .16, .42, 1.2, 0, 3.0) for i in range(3)]; put(c, 0, .125, .5, .1625)
c = Cv(12, 1.5, 85, (214, 221, 227)); mark(c, .9, .75, .48, INK, 'halde'); c.text('HALDE STATION 7', 1.9, .42, .62, INK, .16, .36, 1.1, 0, 9.5); c.rect(0, 1.42, 12, .08, ROSE_); put(c, 0, .1625, .5, .225)
# timing tower: running order
c = Cv(2.55, 11.6, 80, INK); c.rect(0, 0, 2.55, 1.5, DEEP); mark(c, .5, .75, .34, ICE, 'boreal'); c.text('LAP', 1.05, .48, .22, PAPER, .16, .4, 1.1); c.text('2 3', 1.05, .86, .30, AMBER_, .16, .3)
codes = 'VEY ORR KAI LUX SOL MIR TAO NIX RUE ZED IVO ASH'.split(); r = np.random.default_rng(4); t = 0
for i, n in enumerate(codes): y = 1.72 + i * .80; c.rect(.1, y, 2.35, .70, (24, 38, 56) if i % 2 else (18, 30, 46)); c.rect(.1, y, .07, .70, (ROSE_, ICE, AMBER_, PAPER, COP)[i % 5]); c.text(str(i + 1), .42, y + .21, .28, ICE, .15, .12, .9, .5); c.text(n, .78, y + .21, .28, PAPER, .16, .26, .95); t += r.uniform(.1, .9); c.text('+%.1f' % t if i else '-', 2.28, y + .26, .19, AMBER_ if i == 0 else (150, 170, 190), .15, .2, .9, 1)
put(c, .5, .5, .72, 1)
# snow and frost settle on the lower and upper borders of the boards
atlas.save(os.path.join(SHOTS, '_signs.png')); atlas.transpose(Image.FLIP_TOP_BOTTOM).save(os.path.join(TMP, 'signs.png')); subprocess.run(['cwebp', '-quiet', '-q', '86', '-m', '6', os.path.join(TMP, 'signs.png'), '-o', os.path.join(OUT, 'signs.webp')], check=True); print('signs', os.path.getsize(os.path.join(OUT, 'signs.webp')) // 1024, 'KB')
