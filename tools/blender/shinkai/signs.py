"""Sign atlas: an invented script (roof + body + foot strokes), invented sponsors and icons, packed as distance fields.
R main shape, G frame, B wide glow. 2048²: 32 blades 1:4, 16 banners 4:1, 16 squares → public/assets/shinkai/signs.webp"""
import math, os, random, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as ndi

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../..')); OUT = f'{ROOT}/public/assets/shinkai/signs.webp'
F = f'{ROOT}/node_modules/@fontsource/special-gothic-%s-one/files/special-gothic-%s-one-latin-400-normal.woff'; SS = 4   # supersampling


class Pen:
    def __init__(s, w, h): s.im = Image.new('L', (w * SS, h * SS), 0); s.d = ImageDraw.Draw(s.im); s.w, s.h = w, h
    def line(s, pts, w, col=255):
        p = [(x * SS, y * SS) for x, y in pts]; s.d.line(p, col, int(w * SS), 'curve'); r = w * SS / 2
        for x, y in (p[0], p[-1]): s.d.ellipse((x - r, y - r, x + r, y + r), col)
    def dot(s, x, y, r, col=255): s.d.ellipse(((x - r) * SS, (y - r) * SS, (x + r) * SS, (y + r) * SS), col)
    def poly(s, pts, col=255): s.d.polygon([(x * SS, y * SS) for x, y in pts], col)
    def text(s, t, x, y, h, kind='expanded', col=255, w=None):
        f = ImageFont.truetype(F % (kind, kind), 400); b = f.getbbox(t); im = Image.new('L', (b[2] - b[0], b[3] - b[1]), 0); ImageDraw.Draw(im).text((-b[0], -b[1]), t, 255, f)
        tw = im.width * h / im.height; k = 1 if not w or tw <= w else w / tw; im = im.resize((max(1, int(tw * k * SS)), max(1, int(h * k * SS))), Image.LANCZOS); s.im.paste(col, (int(x * SS - im.width / 2), int(y * SS - im.height / 2)), im)


arc = lambda cx, cy, r, a0, a1, ry=None, n=22: [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)), cy + (ry or r) * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]
# nothing here is a straight cross or box, so no glyph can pass for a real character
ROOF = [lambda: [arc(.5, .42, .5, 218, 322, .4)], lambda: [arc(.5, .02, .4, 20, 160, .2), 'dot .5 .06'], lambda: [[(.12, .27), (.5, .05), (.88, .27)]], lambda: [arc(.3, .16, .17, 180, 360, .13), arc(.7, .16, .17, 180, 360, .13)], lambda: ['dot .24 .1', 'dot .5 .1', 'dot .76 .1'],
        lambda: [[(.14, .06), (.14, .22), (.86, .1)]], lambda: [arc(.5, .26, .36, 180, 360, .2)]]
BODY = [lambda: [[(.5, .22), (.5, .36)], arc(.5, .5, .15, 0, 360, .13), [(.5, .64), (.5, .8)]], lambda: [arc(.5, .5, .24, 0, 360, .17), 'dot .5 .5'], lambda: [[(.2, .34), (.2, .56)] + arc(.5, .56, .3, 180, 0, .16) + [(.8, .42)]], lambda: [arc(.12, .5, .24, -70, 70, .22), arc(.88, .5, .24, 110, 250, .22)],
        lambda: [arc(.5, .38, .26, 90, 330, .13), arc(.5, .62, .26, -90, 150, .13)], lambda: [arc(.5, .5, .34, 20, 340, .17), [(.5, .5), (.84, .5)]], lambda: [[(.5, .22), (.5, .78)], arc(.72, .5, .2, 150, 270, .16), arc(.28, .5, .2, -30, 90, .16)], lambda: [[(.2, .32), (.78, .7)], arc(.72, .38, .12, 0, 360, .09)],
        lambda: [[(.16, .4), (.38, .62), (.6, .38), (.84, .6)]]]
FOOT = [lambda: [arc(.5, .7, .46, 40, 140, .32)], lambda: [[(.5, .72), (.5, .84), (.3, .95), (.12, .86)]], lambda: [arc(.5, .74, .36, 0, 180, .2)], lambda: ['dot .24 .9', 'dot .76 .9'], lambda: [arc(.18, .72, .28, 0, 90, .22), arc(.82, .72, .28, 90, 180, .22)], lambda: [arc(.5, .7, .34, 30, 150, .2), 'dot .5 .98'],
        lambda: [arc(.3, .86, .17, 0, 180, .1), arc(.68, .86, .17, 180, 360, .1)]]


def glyph(p, k, x, y, s, w=.105, col=255):
    r = random.Random(k * 7919 + 13); parts = r.choice(ROOF)() + r.choice(BODY)() + r.choice(FOOT)()
    for q in parts:
        if isinstance(q, str): _, a, b = q.split(); p.dot(x + float(a) * s, y + float(b) * s, s * .085, col)
        else: p.line([(x + a * s, y + b * s) for a, b in q], w * s, col)


# ── icons, unit square ──
def icon(p, k, cx, cy, s, c=255):
    L = lambda pts, w=.07, col=c: p.line([(cx + x * s, cy + y * s) for x, y in pts], w * s, col); D = lambda x, y, r, col=c: p.dot(cx + x * s, cy + y * s, r * s, col); P = lambda pts, col=c: p.poly([(cx + x * s, cy + y * s) for x, y in pts], col)
    if k == 0:    # bowl with steam
        P(arc(0, .02, .42, 0, 180, .36)); P([(-.14, .36), (.14, .36), (.18, .44), (-.18, .44)]); L([(-.46, -.02), (.46, -.02)], .05); [L([(x + .05 * math.sin(t * 6), -.12 - t * .32) for t in np.linspace(0, 1, 14)], .055) for x in (-.18, 0, .18)]
    elif k == 1:  # carp
        P([(.4, .02), (.24, -.16), (-.02, -.2), (-.24, -.08), (-.44, -.24), (-.38, .02), (-.44, .26), (-.24, .1), (-.02, .2), (.24, .16)]); D(.27, -.04, .035, 0); L(arc(.12, 0, .12, -70, 70), .025, 0); L(arc(-.02, 0, .13, -65, 65), .025, 0); L(arc(-.15, 0, .1, -60, 60), .025, 0); P([(.02, -.18), (-.1, -.34), (-.14, -.13)])
    elif k == 2:  # crescent and star
        D(0, 0, .4); D(.16, -.08, .34, 0); P([(.2 + (.17 if i % 2 == 0 else .07) * math.sin(i * math.pi / 5), -.05 - (.17 if i % 2 == 0 else .07) * math.cos(i * math.pi / 5)) for i in range(10)])
    elif k == 3:  # lotus
        for a, l in ((0, .42), (-34, .4), (34, .4), (-66, .38), (66, .38)):
            t = math.radians(a); u, v = (math.sin(t), -math.cos(t)), (math.cos(t), math.sin(t)); q = [(u[0] * l * f + v[0] * .13 * math.sin(math.pi * f) * g, .22 + u[1] * l * f * 1.25 + v[1] * .13 * math.sin(math.pi * f) * g) for f, g in [(i / 10, 1) for i in range(11)] + [(1 - i / 10, -1) for i in range(11)]]; P(q); L(q, .018, 0)
        L([(-.42, .32), (.42, .32)], .05); L([(-.26, .41), (.26, .41)], .04)
    elif k == 4:  # umbrella
        P(arc(0, 0, .43, 180, 360, .4)); [P(arc(x, .0, .145, 180, 360, .09), 0) for x in (-.29, 0, .29)]; L([(0, -.05), (0, .3)], .05); L(arc(.08, .3, .08, 0, 180), .05)
    elif k == 5:  # lantern
        P(arc(0, 0, .3, 0, 360, .34)); [L([(-.29 * math.cos(math.asin(y / .36)), y), (.29 * math.cos(math.asin(y / .36)), y)], .022, 0) for y in (-.2, -.1, 0, .1, .2)]; L([(-.15, -.36), (.15, -.36)], .06); L([(-.15, .36), (.15, .36)], .06); L([(0, .36), (0, .48)], .035)
    elif k == 6:  # eye
        P(arc(0, .22, .5, 208, 332) + arc(0, -.22, .5, 28, 152)); D(0, 0, .17, 0); D(0, 0, .09)
    elif k == 7:  # key
        D(-.24, 0, .2); D(-.24, 0, .1, 0); L([(-.05, 0), (.42, 0)], .08); L([(.4, 0), (.4, .16)], .07); L([(.24, 0), (.24, .13)], .07)
    elif k == 8:  # cup
        P([(-.3, -.12), (.2, -.12), (.15, .3), (-.25, .3)]); L(arc(.2, .06, .12, -90, 90), .05); L([(-.38, .4), (.28, .4)], .05); [L([(x + .04 * math.sin(t * 6), -.2 - t * .22) for t in np.linspace(0, 1, 10)], .045) for x in (-.14, .04)]
    elif k == 9:  # bolt
        P([(.08, -.46), (-.28, .06), (-.03, .06), (-.1, .46), (.28, -.1), (.03, -.1)])
    elif k == 10: # fan
        P([(0, .34)] + arc(0, .34, .72, 205, 335)); [L([(0, .34), (.7 * math.cos(math.radians(a)), .34 + .7 * math.sin(math.radians(a)))], .02, 0) for a in range(222, 330, 16)]; D(0, .34, .06)
    elif k == 11: # waves
        [L([(x, y + .09 * math.sin(x * 12 + y * 5)) for x in np.linspace(-.42, .42, 30)], .075) for y in (-.26, 0, .26)]
    elif k == 12: # stairs up to the ninth
        P([(-.42, .4), (-.42, .2), (-.14, .2), (-.14, 0), (.14, 0), (.14, -.2), (.42, -.2), (.42, .4)]); D(-.05, -.3, .1)
    elif k == 13: # moth
        P([(0, -.1), (.42, -.34), (.4, .02), (.12, .08), (.3, .36), (.06, .24), (0, .36), (-.06, .24), (-.3, .36), (-.12, .08), (-.4, .02), (-.42, -.34)]); L([(0, -.1), (.1, -.38)], .03); L([(0, -.1), (-.1, -.38)], .03); D(.24, -.12, .05, 0); D(-.24, -.12, .05, 0)
    elif k == 14: # nine in a ring
        L(arc(0, 0, .4, 0, 360), .07); p.text('9', cx, cy, s * .46, 'expanded', c)
    else:         # sleeping face
        D(0, 0, .42); [L(arc(x, -.06, .1, 20, 160), .04, 0) for x in (-.17, .17)]; L(arc(0, .1, .12, 30, 150), .04, 0)


def cells():
    r = random.Random(9); W = 'SHINKAI-9,ORBIT NOODLE,TALLOW RAIL,PORTA HOTEL,LUMEN & SONS,NINTH FLOOR,DELTA KETTLE,HALLOW TYRE'.split(',')
    for c in range(32):     # blades 128 x 512
        p, f = Pen(128, 512), Pen(128, 512); m = c % 4
        if m == 3: a = Pen(512, 128); a.text(W[c // 4 % 8], 256, 64, 70, 'expanded', w=440); p.im = a.im.rotate(-90, expand=True)
        else:
            n = (4, 3, 5)[m]; top = 24; s = {4: 96, 3: 100, 5: 80}[n]
            if n == 3: icon(p, (c * 5) % 16, 64, 76, 100); top = 146
            gap = (512 - top - 24 - n * s) / max(1, n - 1)
            for i in range(n): glyph(p, r.randrange(400), 64 - s / 2, top + i * (s + gap), s)
        q = [(9, 9), (119, 9), (119, 503), (9, 503), (9, 9)]; f.line(q, 4) if c % 3 else (f.line([(9, 9), (119, 9)], 5), f.line([(9, 503), (119, 503)], 5)); yield (c % 16 * 128, c // 16 * 512, 128, 512), p, f
    for c in range(16):     # banners 512 x 128
        p, f = Pen(512, 128), Pen(512, 128)
        if c < 8: p.text(W[c], 256, 64, 72, 'expanded' if c % 2 == 0 else 'condensed', w=450)
        else:
            n = 5 if c % 2 and c % 3 else 4; x0 = 20
            if c % 3 == 0: icon(p, c, 62, 64, 100); x0 = 126
            z = min(88, (492 - x0) / n - 8); g = (492 - x0 - n * z) / (n - 1); [glyph(p, r.randrange(400), x0 + i * (z + g), 64 - z / 2, z) for i in range(n)]
        f.line([(8, 8), (504, 8), (504, 120), (8, 120), (8, 8)], 4); yield (c % 4 * 512, 1024 + c // 4 * 128, 512, 128), p, f
    for c in range(16): p, f = Pen(256, 256), Pen(256, 256); icon(p, c, 128, 128, 216); f.line(arc(128, 128, 119, 0, 360, n=60), 5); yield (c % 8 * 256, 1536 + c // 8 * 256, 256, 256), p, f


def sdf(im, spread):
    a = np.asarray(im, np.float32) / 255 > .5; d = ndi.distance_transform_edt(a) - ndi.distance_transform_edt(~a); h, w = d.shape
    return np.clip(.5 + d.reshape(h // SS, SS, w // SS, SS).mean((1, 3)) / SS / (2 * spread), 0, 1)


A = np.zeros((2048, 2048, 3), np.float32)
for (x, y, w, h), p, f in cells():
    g = np.asarray(p.im.resize((w, h), Image.BOX), np.float32) / 255; A[y:y + h, x:x + w] = np.stack([sdf(p.im, 16), sdf(f.im, 16), np.clip(ndi.gaussian_filter(g, 15) * 1.7, 0, 1)], -1)
im = Image.fromarray((A * 255 + .5).astype(np.uint8)); im.save(OUT, quality=86, method=6); print(OUT, os.path.getsize(OUT) // 1024, 'KB')
if len(sys.argv) > 1: Image.fromarray(((A[..., :1] > .5) * 255).astype(np.uint8).repeat(3, 2)).resize((1400, 1400), Image.LANCZOS).save(sys.argv[1])
