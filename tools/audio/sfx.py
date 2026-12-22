"""AFTERGLOW GP offline studio: one-shots and loops, packed into one sprite.
Tonal effects are written in C (open fifths, ninths: they fit major and minor) and transposed at run time to the key of the music."""
import json, sys
import numpy as np
from inst import *
from song import WORK, OUT

C3, C4, C5, C6, C7 = 48, 60, 72, 84, 96
IR_S = dict(rt=.5, pre=.003, size=.5, bright=9000, hp=250, er=.8, seed=101)
IR_M = dict(rt=1.2, pre=.012, size=1.0, bright=8500, hp=260, seed=102)
IR_L = dict(rt=2.6, pre=.02, size=1.8, bright=7000, hp=220, er=.4, seed=103)
BANK = {}


def sfx(name, level, pk=-1.5, loop=False, tonal=False, var=1):
    """level: loudness target (max momentary, LUFS)."""
    def deco(fn):
        BANK[name] = dict(fn=fn, level=level, pk=pk, loop=loop, tonal=tonal, var=var)
        return fn
    return deco


def buf(sec):
    return np.zeros((secs(sec), 2), np.float32)


def add(b, x, t=0.0, g=1.0, p=0.0):
    x = st(np.asarray(x, np.float32))
    if p:
        x = pan(x, p)
    a = secs(t)
    n = min(len(x), len(b) - a)
    if n > 0:
        b[a:a + n] += x[:n] * np.float32(g)
    return b


def verb(x, ir, wet_db=-10):
    return x + convolve(x, make_ir(**ir)) * np.float32(db(wet_db))


def env_t(n, pts):
    return seg(pts, n).astype(np.float32)


def nz(n, seed, *bands):
    return np.stack([eq(noise(n, (seed, c)), *bands) for c in range(2)], 1)


def whoosh(dur, f0, f1, peak=.35, q=1.1, seed=1, sweep=1.0):
    n = secs(dur)
    u = np.arange(n) / n
    e = np.where(u < peak, (u / peak) ** 1.7, ((1 - u) / (1 - peak)) ** 1.8)
    f = f0 * (f1 / f0) ** (u ** sweep)
    x = np.stack([svf(pink(n, (seed, c)) * 2.2, f * (1 + .06 * (c - .5)), q, 'bp') for c in range(2)], 1)
    return (x * e[:, None]).astype(np.float32)


def thump(f=52, dur=.5, drop=2.6, drive=2.0, tp=.03):
    n = secs(dur)
    t = np.arange(n) / SR
    x = np.tanh(sine(f * (1 + drop * np.exp(-t / tp)), n) * np.exp(-t / (dur * .28)) * drive) / np.tanh(drive)
    return fade(x, .0006, dur * .3)


def metal(freqs, d, L, seed=1, bright=1.0):
    r = rng((seed, 'mt'))
    f = np.asarray(freqs, float) * (1 + r.normal(0, .004, len(freqs)))
    a = r.uniform(.5, 1, len(f)) * (np.arange(1, len(f) + 1) ** (-.35 / bright))
    out = [modal(f * (1 + r.normal(0, .0008, len(f))), a, d * (f[0] / f) ** .5, L, phases=r.uniform(0, 6, len(f))) for _ in range(2)]
    return np.stack(out, 1) / np.sqrt(len(f))


def sparkle(L, n=18, lo=3000, hi=9000, seed=1, start=0.0, spread=.25, scale=(0, 2, 7, 12, 14, 19)):
    r = rng((seed, 'spk'))
    b = buf(L)
    for i in range(n):
        m = 96 + scale[r.integers(len(scale))] + 12 * (r.random() < .3)
        f = float(mtof(m))
        if f > hi * 1.6:
            f /= 2
        t0 = start + r.random() ** 1.4 * spread
        d = r.uniform(.03, .09)
        add(b, modal([f, f * 2.76], [1, .25], [d, d * .4], min(L, d * 7)), t0, r.uniform(.15, .45), r.uniform(-.8, .8))
    return b


# ───────────── start, laps, results ─────────────
@sfx('count', -17, tonal=True)
def _():
    b = buf(.9)
    add(b, bell(C5, .5, .9, 2, 1.1), 0, .8)
    add(b, stab([C4, C5], .13, .9, 3600, 6, 1, .1, .002, .12, .12, 3, .4), 0, .8)
    add(b, thump(66, .28, 1.4), 0, .55)
    return verb(b, IR_M, -11)


@sfx('go', -11.5, tonal=True)
def _():
    b = buf(2.4)
    add(b, stab([C4, C5, 79, C6], .55, 1, 8000, 14, 2, .1, .002, .5, .5, 7, 1.0), 0, 1.0)
    add(b, bell(C6, 1.4, .9, 2, 1.4), 0, .6)
    add(b, boom(65.4 / 2 * 1.5, 1.8, 2.4), 0, .9)
    add(b, cymbal('crash', 4, 2.0), 0, .35)
    add(b, whoosh(1.1, 900, 7000, .2, 1, 3), .02, .7)
    return verb(b, IR_L, -9)


@sfx('lap', -17, tonal=True)
def _():
    b = buf(1.8)
    for i, (m, t0) in enumerate(((79, 0), (84, .085))):
        add(b, bell(m, 1.1, .9, 2, 1.3), t0, .8, -.2 + .4 * i)
        add(b, pluck(m, .18, .8, 5000, .07, 8, i), t0, .7)
    add(b, sparkle(1.2, 14, seed=5, start=.1, spread=.4), 0, .35)
    return verb(b, IR_M, -9)


@sfx('lapbest', -15.5, tonal=True)
def _():
    b = buf(2.4)
    for i, m in enumerate((72, 79, 84, 86, 91)):
        add(b, bell(m, 1.3, .9, 2, 1.3), i * .07, .8, -.4 + .2 * i)
        add(b, pluck(m, .2, .85, 6000, .08, 9, i), i * .07, .7)
    add(b, sparkle(1.8, 30, seed=6, start=.3, spread=.7), 0, .45)
    add(b, whoosh(.8, 1500, 8000, .4, 1, 7), 0, .4)
    return verb(b, IR_M, -8)


@sfx('final', -12, tonal=True)
def _():
    b = buf(3.6)
    # 5-1-5-9 call over a riser, then the hit: lands with the key change in the music
    for i, (m, t0, d) in enumerate(((67, 0, .14), (72, .16, .14), (79, .32, .16), (86, .5, .7))):
        add(b, stab([m, m - 12], d, 1, 6500, 12, i, .12, .003, .3, .25, 7, .9), t0, .85)
        add(b, bell(m, .8, .8, 2, 1.4), t0, .4)
    for i, t0 in enumerate((0, .16, .32, .5, .62, .72, .80, .86)):
        add(b, snare(190 + 8 * i, .1, .12, .8, .8, 5000, .35, 1.6, seed=i), t0, .28 + .045 * i)
    add(b, riser(.98, 4, 500, 9000, 60), 0, .8)
    add(b, boom(49, 2.2, 2.6), 1.0, 1.0)
    add(b, cymbal('crash', 2, 2.4), 1.0, .5)
    add(b, stab([60, 72, 79, 84], .5, 1, 9000, 16, 5, .1, .002, .6, .7, 7, 1.0), 1.0, .8)
    return verb(b, IR_L, -9)


@sfx('finish', -12.5, tonal=True)
def _():
    b = buf(4.6)
    for i, (m, t0, d) in enumerate(((67, 0, .15), (72, .17, .15), (79, .34, .3), (74, .68, .15), (79, .85, 1.4))):
        for k in (0, -12, 7 if i == 4 else 0):
            add(b, stab([m + k], d, 1, 6000, 10, i, .1, .012, .5, .5, 5, .8, scoop=.4), t0, .5)
    add(b, stab([60, 67, 72, 74, 79], 1.4, .9, 7000, 15, 9, .1, .01, 1.2, 1.2, 7, 1.0), .85, .8)
    add(b, boom(65.4 / 2 * 1.5, 2.4, 2.4), .85, .9)
    add(b, cymbal('crash', 1, 3.0), .85, .5)
    add(b, sparkle(3.5, 60, seed=9, start=.95, spread=2.0), 0, .4)
    add(b, whoosh(.9, 400, 6000, .85, 1, 8), 0, .7)
    return verb(b, IR_L, -8)


@sfx('rankup', -20, tonal=True)
def _():
    b = buf(.9)
    add(b, pluck(79, .09, .8, 5200, .05, 7, 1, r=.08), 0, .8, -.2)
    add(b, pluck(84, .16, .95, 6000, .06, 7, 2, r=.1), .065, .9, .2)
    add(b, whoosh(.35, 1200, 5200, .4, 1.2, 11), 0, .45)
    return verb(b, IR_S, -9)


@sfx('rankdown', -22, tonal=True)
def _():
    b = buf(.8)
    add(b, pluck(72, .1, .7, 2200, .05, 7, 1, r=.08), 0, .8, .2)
    add(b, pluck(67, .16, .7, 1700, .06, 7, 2, r=.1), .08, .9, -.2)
    return verb(b, IR_S, -11)


# ───────────── interface ─────────────
@sfx('uimove', -27, tonal=True)
def _():
    b = buf(.22)
    add(b, bell(C6, .12, .7, 2, .7), 0, .7)
    n = secs(.02)
    add(b, nz(n, 1, ('bp', 3800, 1.5)) * np.exp(-np.arange(n) / 120)[:, None], 0, .8)
    return verb(b, IR_S, -16)


@sfx('uiselect', -20.5, tonal=True)
def _():
    b = buf(1.0)
    add(b, bell(79, .5, .8, 2, 1.1), 0, .7, -.15)
    add(b, bell(84, .7, .9, 2, 1.2), .055, .8, .15)
    add(b, pluck(60, .12, .7, 1600, .05, 6, 1), 0, .6)
    add(b, thump(92, .16, .9, 1.4), 0, .4)
    add(b, sparkle(.8, 9, seed=3, start=.06, spread=.15), 0, .25)
    return verb(b, IR_M, -13)


@sfx('uiback', -23, tonal=True)
def _():
    b = buf(.6)
    add(b, bell(79, .3, .7, 2, .8), 0, .6, .1)
    add(b, bell(72, .4, .7, 2, .8), .05, .7, -.1)
    return verb(b, IR_S, -13)


@sfx('uidenied', -21)
def _():
    b = buf(.5)
    for t0 in (0, .095):
        x = ladder(osc('square', 104, secs(.075)) * .6 + osc('saw', 110.5, secs(.075), .3) * .5, 900, .2, 1.5)
        add(b, fade(x, .002, .02), t0, .9)
    return verb(b, IR_S, -15)


# ───────────── pickups and items ─────────────
@sfx('photon', -21, tonal=True)
def _():
    b = buf(.9)
    add(b, bell(C6, .55, .9, 2.0, .9), 0, .9)
    add(b, modal([mtof(C7), mtof(C7) * 1.5, mtof(C7) * 2.41], [.5, .3, .15], [.09, .06, .03], .5), 0, .5)
    add(b, whoosh(.16, 2500, 8000, .3, 1.5, 21), 0, .35)
    return verb(b, IR_S, -10)


@sfx('photonlo', -21, tonal=True)
def _():
    b = buf(.9)
    add(b, bell(C5, .6, .9, 2.0, 1.1), 0, .9)
    add(b, modal([mtof(C6), mtof(C6) * 1.5, mtof(C6) * 2.41], [.5, .3, .15], [.1, .07, .04], .5), 0, .5)
    add(b, whoosh(.16, 2000, 7000, .3, 1.5, 22), 0, .35)
    return verb(b, IR_S, -10)


@sfx('photonmax', -18, tonal=True)
def _():
    b = buf(1.4)
    for i, m in enumerate((84, 91, 96)):
        add(b, bell(m, .9, .8, 2, 1.0), i * .035, .7, (i - 1) * .4)
    add(b, sparkle(1.2, 22, seed=8, start=.05, spread=.4), 0, .45)
    return verb(b, IR_M, -9)


@sfx('box', -16.5)
def _():
    b = buf(1.1)
    r = rng('box')
    for i in range(26):
        f = r.uniform(1900, 9000)
        d = r.uniform(.015, .07)
        add(b, modal([f, f * 1.73, f * 2.4], [1, .5, .3], [d, d * .6, d * .4], d * 7), r.random() ** 2 * .2, r.uniform(.15, .5), r.uniform(-.8, .8))
    add(b, nz(secs(.12), 'bx', ('hp', 3000, 2), ('lp', 12000, 1)) * np.exp(-np.arange(secs(.12)) / 700)[:, None], 0, .8)
    add(b, thump(110, .2, 1.2), 0, .7)
    add(b, whoosh(.45, 600, 3800, .2, 1.2, 23), 0, .8)
    return verb(b, IR_M, -11)


@sfx('tick', -24, tonal=True)
def _():
    b = buf(.2)
    add(b, modal([mtof(C5), mtof(C5) * 3.9, mtof(C5) * 9.2], [1, .35, .12], [.045, .018, .006], .18), 0, .9)
    add(b, fade(nz(secs(.006), 31, ('hp', 2500, 1)), 0, .004), 0, .5)
    return b


@sfx('ready', -16.5, tonal=True)
def _():
    b = buf(1.5)
    for i, (m, t0) in enumerate(((72, 0), (79, .05), (86, .10))):
        add(b, bell(m, 1.0, .9, 2, 1.4), t0, .7, (i - 1) * .35)
        add(b, pluck(m, .22, .9, 5200, .09, 9, i), t0, .7)
    add(b, sparkle(1.2, 16, seed=4, start=.1, spread=.25), 0, .35)
    add(b, thump(82, .2, 1.0), 0, .5)
    return verb(b, IR_M, -10)


@sfx('missile', -13)
def _():
    b = buf(1.7)
    add(b, thump(58, .5, 4.2, 2.4, .022), 0, 1.0)
    n = secs(1.3)
    t = np.arange(n) / SR
    f = 260 + 1500 * np.exp(-t / .13)
    x = (osc('saw', f, n) * .5 + osc('saw', f * 1.012, n, .4) * .5) * np.exp(-t / .22)
    x = st(svf(saturate(x, 2.4, os=2), 900 + 4200 * np.exp(-t / .2), 1.2))
    add(b, x, .01, .7)
    add(b, nz(n, 41, ('hp', 500, 1), ('lp', 9000, 1)) * (np.exp(-t / .16) + .35 * np.exp(-t / .5))[:, None], .005, 1.1)
    add(b, whoosh(1.3, 3200, 380, .12, .9, 42), .02, 1.0)
    return verb(b, IR_M, -12)


@sfx('mine', -17)
def _():
    b = buf(1.3)
    add(b, metal([310, 527, 811, 1244, 1893, 2710], .10, .6, 3), 0, .9)
    add(b, thump(84, .25, 1.4), 0, .8)
    for i, t0 in enumerate((.26, .38, .47, .54, .60)):
        add(b, fade(osc('tri', 1318.5, secs(.035)) * .6, .002, .015), t0, .4 + .06 * i)
    add(b, fade(osc('tri', 1975.5, secs(.14)) * .6, .002, .1), .67, .7)
    return verb(b, IR_S, -10)


@sfx('shieldup', -16, tonal=True)
def _():
    b = buf(1.8)
    n = secs(1.4)
    t = np.arange(n) / SR
    for i, m in enumerate((60, 67, 72, 79)):
        f = float(mtof(m)) * (1 - .5 * np.exp(-t / .07))
        x = osc('tri', f, n, .2 * i) * np.minimum(1, t / .05) * np.exp(-t / .5)
        add(b, chorus(x, 5.0, .001, .006, .6), .02 * i, .35, (i - 1.5) * .4)
    add(b, whoosh(.8, 350, 5200, .5, 2.2, 51), 0, .9)
    add(b, sparkle(1.5, 24, seed=12, start=.2, spread=.4), 0, .3)
    return verb(b, IR_M, -8)


@sfx('shieldblock', -13, tonal=True)
def _():
    b = buf(1.8)
    add(b, metal([mtof(72), mtof(79) * 1.01, mtof(86), mtof(91) * 1.02, mtof(98), 3150, 4420], .38, 1.5, 5), 0, 1.0)
    add(b, thump(72, .45, 2.6), 0, .9)
    add(b, nz(secs(.2), 52, ('hp', 2200, 2)) * np.exp(-np.arange(secs(.2)) / 900)[:, None], 0, .9)
    add(b, whoosh(.7, 5000, 900, .08, 1.4, 53), 0, .6)
    return verb(b, IR_M, -9)


@sfx('shielddown', -20, tonal=True)
def _():
    b = buf(1.1)
    n = secs(.8)
    t = np.arange(n) / SR
    for i, m in enumerate((72, 67, 60)):
        add(b, osc('tri', float(mtof(m)) * (1 - .35 * (t / .8) ** 1.5), n) * np.exp(-t / .24), .03 * i, .4, (i - 1) * .4)
    add(b, whoosh(.7, 3800, 400, .15, 1.6, 54), 0, .6)
    return verb(b, IR_M, -11)


@sfx('emp', -11)
def _():
    b = buf(3.0)
    add(b, whoosh(.32, 500, 9000, .95, 2.0, 61), 0, .9)
    n = secs(2.2)
    t = np.arange(n) / SR
    f = 70 + 1900 * np.exp(-t / .05)
    x = np.tanh(sine(f, n) * 2.2) * np.exp(-t / .5)
    add(b, x, .3, .9)
    add(b, boom(41, 2.2, 3.0), .3, 1.0)
    r = rng('emp')
    g = np.repeat((r.random(200) < .5) * r.uniform(.3, 1, 200), secs(.011))[:n]
    g = np.pad(g, (0, n - len(g)))
    arc = saturate(osc('saw', 118 * (1 + .5 * np.exp(-t / .3)), n) * .8, 4, 'fold', os=4)
    arc = svf(arc, 900 + 3800 * np.exp(-t / .4), 1.5, 'bp') * np.convolve(g, np.ones(48) / 48, 'same') * np.exp(-t / .6)
    add(b, chorus(arc.astype(np.float32), 3, .003, .008, .8), .3, .9)
    add(b, whoosh(2.0, 6500, 200, .06, .8, 62), .3, 1.0)
    return verb(b, IR_L, -10)


@sfx('emphit', -14)
def _():
    b = buf(1.6)
    n = secs(1.4)
    t = np.arange(n) / SR
    r = rng('eh')
    f = 420 * np.exp(-t / .55) + 32
    st_ = np.repeat(1 + r.uniform(-.25, .25, 90), secs(.017))[:n]
    x = osc('square', f * np.pad(st_, (0, n - len(st_)), constant_values=1), n) * .5 + osc('saw', f * .5, n) * .5
    q = np.round(x * 7) / 7
    x = svf(q.astype(np.float32), 300 + 5200 * np.exp(-t / .3), 1.4) * np.exp(-t / .55)
    add(b, chorus(x.astype(np.float32), 1.3, .002, .008, .6), 0, 1.0)
    for i in range(9):
        L = r.uniform(.01, .05)
        add(b, fade(nz(secs(L), ('eh', i), ('bp', r.uniform(1800, 7000), 2)) * 3, .001, .004), r.random() * .7, r.uniform(.3, .7), r.uniform(-.8, .8))
    return verb(b, IR_S, -12)


@sfx('comet', -11)
def _():
    b = buf(3.0)
    add(b, riser(.5, 71, 300, 7000), 0, .8)
    add(b, boom(44, 2.4, 3.0), .48, 1.0)
    n = secs(2.2)
    t = np.arange(n) / SR
    roar = nz(n, 72, ('lp', 5000, 1), ('peak', 240, 6, .7)) * (np.exp(-t / .7) * (1 + .35 * np.sin(TAU * 23 * t + 3 * np.sin(TAU * 5 * t))))[:, None]
    add(b, saturate(roar * 2.5, 2, os=2), .48, .8)
    add(b, stab([48, 55, 60, 67], .9, 1, 5200, 20, 7, .2, .004, .7, .8, 7, 1), .48, .7)
    add(b, cymbal('crash', 5, 2.2), .48, .4)
    return verb(b, IR_L, -11)


@sfx('explode', -10)
def _():
    b = buf(2.6)
    add(b, boom(38, 2.4, 4.0), 0, 1.1)
    n = secs(2.2)
    t = np.arange(n) / SR
    x = np.stack([svf(pink(n, ('ex', c)) * 2.6, 250 + 8500 * np.exp(-t / .09) + 1100 * np.exp(-t / .5), .7) for c in range(2)], 1)
    x *= (np.exp(-t / .16) + .42 * np.exp(-t / .55))[:, None]
    add(b, saturate(x * 1.6, 2.2, os=2), 0, 1.1)
    add(b, nz(secs(.03), 81, ('hp', 1500, 1)) * np.exp(-np.arange(secs(.03)) / 200)[:, None], 0, 1.8)
    r = rng('deb')
    for i in range(22):
        f = r.uniform(700, 4200)
        d = r.uniform(.01, .05)
        add(b, modal([f, f * 1.47, f * 2.13], [1, .6, .4], [d, d * .7, d * .5], d * 6), .12 + r.random() ** 1.3 * 1.1, r.uniform(.08, .3), r.uniform(-.9, .9))
    return verb(b, IR_L, -11)


@sfx('hit', -10.5)
def _():
    b = buf(1.5)
    add(b, thump(47, .7, 3.6, 2.8, .024), 0, 1.1)
    add(b, metal([187, 311, 468, 702, 1015, 1530, 2290, 3300], .11, .9, 9, 1.4), 0, .9)
    n = secs(.5)
    t = np.arange(n) / SR
    add(b, saturate(nz(n, 82, ('lp', 7000, 1), ('hp', 180, 2)) * np.exp(-t / .07)[:, None] * 3, 2.2, os=2), 0, .9)
    add(b, whoosh(.8, 2600, 260, .06, 1.1, 83), .02, .8)
    return verb(b, IR_M, -13)


@sfx('lock', -18)
def _():
    b = buf(.16)
    n = secs(.075)
    x = osc('square', 1396.9, n) * .35 + osc('tri', 2093, n) * .6
    add(b, fade(svf(x.astype(np.float32), 5200, .8), .002, .012), 0, .9)
    return verb(b, IR_S, -18)


@sfx('locksolid', -16.5)
def _():
    b = buf(.5)
    n = secs(.32)
    t = np.arange(n) / SR
    x = osc('square', np.where((t * 28) % 1 < .5, 1396.9, 1760.0), n) * .35 + osc('tri', 2093, n) * .5
    add(b, fade(svf(x.astype(np.float32), 5600, .8), .002, .03), 0, .9)
    return verb(b, IR_S, -16)


# ───────────── movement ─────────────
@sfx('hop', -21, var=2)
def _(k=0):
    b = buf(.4)
    add(b, whoosh(.2, 700 + 90 * k, 2600, .3, 1.3, 91 + k), 0, .9)
    n = secs(.12)
    t = np.arange(n) / SR
    add(b, sine(130 + 240 * (t / .12), n) * np.exp(-t / .045), 0, .6)
    add(b, nz(secs(.03), ('hp', k), ('bp', 1700, 1)) * np.exp(-np.arange(secs(.03)) / 350)[:, None], 0, 1.1)
    return b


@sfx('land', -15.5, var=2)
def _(k=0):
    b = buf(.7)
    add(b, thump(62 - 4 * k, .35, 1.8, 2.0), 0, 1.0)
    n = secs(.3)
    t = np.arange(n) / SR
    add(b, nz(n, ('ld', k), ('lp', 2600, 2), ('hp', 160, 1)) * np.exp(-t / .045)[:, None], 0, 1.6)
    add(b, metal([420 + 30 * k, 733, 1290, 2110], .03, .25, 11 + k), .004, .35)
    add(b, whoosh(.22, 3000, 1200, .15, 1.6, 95 + k), .03, .5)
    return verb(b, IR_S, -15)


@sfx('landhard', -12)
def _():
    b = buf(1.1)
    add(b, thump(46, .7, 2.4, 2.6), 0, 1.1)
    n = secs(.6)
    t = np.arange(n) / SR
    add(b, saturate(nz(n, 'lh', ('lp', 3600, 1), ('hp', 120, 1)) * np.exp(-t / .075)[:, None] * 2.2, 2, os=2), 0, 1.0)
    add(b, metal([288, 512, 903, 1490, 2380, 3520], .07, .5, 13, 1.2), .006, .5)
    add(b, whoosh(.5, 2400, 500, .1, 1.1, 97), .03, .8)
    return verb(b, IR_M, -14)


@sfx('wall', -13.5, var=3)
def _(k=0):
    b = buf(.9)
    r = rng(('wl', k))
    base = 240 + 45 * k
    add(b, metal(base * np.array([1, 1.71, 2.53, 3.9, 5.7, 8.1, 11.2]), .08, .6, 15 + k, 1.4), 0, .9)
    add(b, thump(66 - 5 * k, .35, 2.4, 2.4, .018), 0, .9)
    n = secs(.3)
    t = np.arange(n) / SR
    g = (r.random(n) < .012).astype(np.float32)
    crunch = signal.lfilter([1], [1, -.93], g * r.uniform(-1, 1, n)).astype(np.float32)
    add(b, eq(crunch, ('bp', 2600, .6)) * np.exp(-t / .08) * 4, 0, .7)
    add(b, nz(n, ('wn', k), ('hp', 900, 1), ('lp', 9000, 1)) * np.exp(-t / .035)[:, None], 0, 1.4)
    return verb(b, IR_S, -12)


@sfx('bump', -15.5, var=2)
def _(k=0):
    b = buf(.6)
    add(b, metal((330 + 60 * k) * np.array([1, 1.58, 2.37, 3.31, 5.2]), .045, .35, 21 + k), 0, .8)
    add(b, thump(78 + 8 * k, .26, 1.8, 2.0, .02), 0, 1.0)
    n = secs(.15)
    add(b, nz(n, ('bn', k), ('bp', 1400, .7)) * np.exp(-np.arange(n) / 1200)[:, None], 0, 1.6)
    return verb(b, IR_S, -14)


@sfx('driftstart', -21, var=2)
def _(k=0):
    b = buf(.5)
    n = secs(.3)
    t = np.arange(n) / SR
    f = 1050 + 160 * k + 240 * np.exp(-t / .05)
    sq = osc('saw', f * (1 + .012 * np.sin(TAU * 37 * t)), n) * .4
    x = svf(sq + noise(n, ('ds', k)) * 1.3, f * 1.02, 3.5, 'bp') * 1.8
    add(b, chorus((x * np.minimum(1, t / .012) * np.exp(-t / .09)).astype(np.float32), 2, .001, .004, .5), 0, .9)
    add(b, whoosh(.25, 900, 3000, .3, 1.1, 98 + k), 0, .8)
    return b


def _tier(k):
    b = buf(1.0)
    n = secs(.6)
    t = np.arange(n) / SR
    ms_ = {1: (79, 84), 2: (79, 84, 91), 3: (72, 84, 86, 91, 96)}[k]
    for i, m in enumerate(ms_):
        add(b, bell(m, .35 + .14 * k, .9, 2, 1 + .35 * k), .022 * i, .55, (i / max(1, len(ms_) - 1) - .5) * .9)
    # ignition crackle
    r = rng(('tr', k))
    g = (r.random(n) < .0022 * k) * r.uniform(-1, 1, n)
    add(b, st(eq(signal.lfilter([1], [1, -.6], g).astype(np.float32), ('hp', 1800, 1)) * np.exp(-t / (.05 + .05 * k))), 0, 1.6)
    add(b, whoosh(.18 + .07 * k, 1200, 4200 + 1600 * k, .3, 1.3, 110 + k), 0, .5 + .15 * k)
    add(b, thump(96 - 14 * k, .16 + .05 * k, 1.2), 0, .35 + .2 * k)
    return verb(b, IR_S if k < 3 else IR_M, -10)


for _k, _l in ((1, -20), (2, -18), (3, -15.5)):
    BANK[f'tier{_k}'] = dict(fn=(lambda k=_k: _tier(k)), level=_l, pk=-1.5, loop=False, tonal=True, var=1)


def _release(k):
    L = {1: 1.1, 2: 1.5, 3: 2.2}[k]
    b = buf(L)
    add(b, thump(56 - 4 * k, .35 + .18 * k, 2.4 + .7 * k, 2.2, .026), 0, .6 + .17 * k)
    add(b, whoosh(.5 + .25 * k, 700, 4200 + 1200 * k, .12, .9, 120 + k), 0, 1.0)
    add(b, whoosh(.8 + .4 * k, 5200, 420, .05, .8, 130 + k), .015, .8)
    V = {1: (72, 79), 2: (67, 72, 79, 84), 3: (60, 67, 72, 74, 79, 86)}[k]
    add(b, stab(V, .06 + .07 * k, 1, 5200 + 1500 * k, 14, k, .15, .002, .1 + .08 * k, .16 + .12 * k, 5, 1), 0, .5 + .08 * k)
    n = secs(L * .8)
    t = np.arange(n) / SR
    f = 95 * (1 + 2.2 * np.minimum(1, t / (.25 + .1 * k)) ** .7)
    x = svf(saturate((osc('saw', f, n) + osc('saw', f * 1.013, n, .4)) * .5, 2.5, os=2), 500 + 2600 * np.exp(-t / .3), 1.2) * np.exp(-t / (.14 + .1 * k)) * np.minimum(1, t / .012)
    add(b, x.astype(np.float32), 0, .55)
    if k == 3:
        add(b, cymbal('splash', 3, 1.4), 0, .35)
        add(b, sparkle(1.8, 26, seed=31, start=.05, spread=.6), 0, .35)
    return verb(b, IR_M, -13)


for _k, _l in ((1, -15.5), (2, -13.5), (3, -11.5)):
    BANK[f'release{_k}'] = dict(fn=(lambda k=_k: _release(k)), level=_l, pk=-1.3, loop=False, tonal=True, var=1)


@sfx('boostpad', -13.5, tonal=True)
def _():
    b = buf(1.5)
    add(b, thump(52, .5, 3.0, 2.2), 0, .8)
    n = secs(.5)
    t = np.arange(n) / SR
    for i, m in enumerate((60, 67, 72)):
        f = float(mtof(m)) * (.5 + .5 * np.minimum(1, t / .11))
        add(b, st(svf(osc('saw', f, n, .3 * i), 700 + 5200 * np.minimum(1, t / .12), 1.4) * np.exp(-t / .16)), 0, .33, (i - 1) * .5)
    add(b, whoosh(1.0, 900, 5600, .1, .8, 141), 0, 1.0)
    add(b, whoosh(1.3, 6000, 380, .05, .8, 142), .02, .7)
    return verb(b, IR_M, -13)


@sfx('boostsurge', -11, tonal=True)
def _():
    b = buf(2.2)
    add(b, thump(45, .8, 3.8, 2.6, .03), 0, 1.0)
    n = secs(1.6)
    t = np.arange(n) / SR
    f = 82 * (1 + 2.6 * np.minimum(1, t / .35) ** .6)
    x = saturate((osc('saw', f, n) + osc('saw', f * 1.011, n, .4) + osc('square', f * .5, n)) * .4, 3, os=2)
    add(b, svf(x, 500 + 3800 * np.exp(-t / .45), 1.1) * np.exp(-t / .42) * np.minimum(1, t / .01), 0, .8)
    add(b, saturate(nz(n, 151, ('hp', 250, 1), ('lp', 8000, 1)) * (np.exp(-t / .12) + .4 * np.exp(-t / .55))[:, None] * 1.8, 1.8, os=2), 0, .9)
    add(b, whoosh(1.7, 7000, 350, .05, .8, 152), .01, 1.0)
    add(b, stab([60, 67, 72, 79], .18, 1, 7000, 16, 4, .1, .002, .2, .3, 7, 1), 0, .5)
    return verb(b, IR_M, -12)


@sfx('boostslip', -15)
def _():
    b = buf(1.6)
    add(b, whoosh(1.4, 500, 4200, .3, 2.2, 161), 0, 1.0)
    add(b, whoosh(1.2, 1500, 9000, .25, 1.4, 162), 0, .5)
    add(b, thump(60, .4, 1.8), .02, .8)
    n = secs(.9)
    t = np.arange(n) / SR
    add(b, st(sine(330 * (1 + 1.0 * (t / .9) ** .5), n) * np.minimum(1, t / .08) * np.exp(-t / .25)), 0, .22)
    return verb(b, IR_M, -12)


@sfx('booststart', -11.5, tonal=True)
def _():
    b = buf(2.0)
    add(b, BANK['boostsurge']['fn'](), 0, .8)
    for i, m in enumerate((67, 72, 79, 84)):
        add(b, pluck(m, .12, .9, 6500, .06, 9, i), .05 * i, .5, (i - 1.5) * .3)
    return b


@sfx('trick', -19)
def _():
    b = buf(.8)
    for i in range(3):
        add(b, whoosh(.2, 900 + 300 * i, 3200 + 500 * i, .5, 2.0, 171 + i), .1 * i, .9, (-1) ** i * .6)
    return verb(b, IR_S, -10)


@sfx('trickland', -15, tonal=True)
def _():
    b = buf(1.3)
    for i, m in enumerate((79, 84, 91)):
        add(b, pluck(m, .13, .9, 6000, .06, 9, i), .045 * i, .6, (i - 1) * .4)
        add(b, bell(m, .6, .8, 2, 1.2), .045 * i, .4)
    add(b, thump(58, .4, 2.4), 0, .9)
    add(b, whoosh(.9, 1000, 5200, .12, .9, 175), 0, .9)
    return verb(b, IR_M, -11)


@sfx('gravon', -15)
def _():
    b = buf(1.4)
    # servo sweep, mechanical latch, magnetic bloom
    n = secs(.24)
    t = np.arange(n) / SR
    add(b, st(svf(osc('saw', 180 + 900 * (t / .24) ** 1.5, n), 2600, 1.5) * np.minimum(1, t / .02)) * .5, 0, .4)
    for t0, g in ((.2, .6), (.255, 1.0)):
        add(b, metal([210, 389, 655, 1120, 1840, 2950], .035, .3, 23, 1.2), t0, .9 * g)
        add(b, thump(74, .24, 1.6, 2.2, .016), t0, .8 * g)
    m = secs(1.0)
    t = np.arange(m) / SR
    hum = sum(osc('saw', f, m, .1 * i) for i, f in enumerate((55, 55.6, 110.4))) / 3
    add(b, st(svf(hum, 160 + 900 * np.exp(-t / .2), 2.0) * np.exp(-t / .3) * np.minimum(1, t / .015)), .26, 1.0)
    return verb(b, IR_M, -13)


@sfx('gravoff', -18)
def _():
    b = buf(1.0)
    add(b, metal([260, 470, 790, 1370, 2210], .028, .25, 25, 1.1), 0, .8)
    n = secs(.4)
    t = np.arange(n) / SR
    add(b, st(svf(osc('saw', 900 * np.exp(-t / .16) + 110, n), 1900, 1.3) * np.exp(-t / .12)), .01, .4)
    add(b, whoosh(.5, 2600, 500, .1, 1.2, 181), .02, .8)
    add(b, thump(82, .2, 1.4), .3, .6)
    return verb(b, IR_S, -12)


@sfx('respawn', -17, tonal=True)
def _():
    b = buf(1.8)
    add(b, whoosh(.7, 6000, 500, .9, 1.6, 191), 0, .6)
    n = secs(1.0)
    t = np.arange(n) / SR
    for i, m in enumerate((60, 67, 74, 79)):
        add(b, chorus((osc('tri', float(mtof(m)) * (1 + .5 * np.exp(-t / .05)), n) * np.minimum(1, t / .02) * np.exp(-t / .3)).astype(np.float32), 3, .001, .006, .5), .62, .32, (i - 1.5) * .4)
    add(b, thump(64, .3, 1.6), .62, .7)
    return verb(b, IR_M, -9)


@sfx('wrong', -18)
def _():
    b = buf(.8)
    for i, f in enumerate((587.3, 440.0)):
        n = secs(.17)
        add(b, fade(svf(osc('square', f, n) * .4 + osc('tri', f, n) * .5, 2600, .8), .004, .05), .2 * i, .9)
    return verb(b, IR_S, -14)


@sfx('pass', -17, var=2)
def _(k=0):
    b = buf(.75)
    add(b, whoosh(.7, 2600 + 300 * k, 420, .38, 1.3, 201 + k), 0, 1.0)
    add(b, whoosh(.5, 700, 240, .45, 1.0, 211 + k), .05, .9)
    return b


@sfx('nearmiss', -14, tonal=True)
def _():
    """A whip of air right past the ear. The air itself is tuned (root, fifth, octave), so a streak can climb the scale; a glass ping pays out."""
    b = buf(1.1)
    n = secs(.62)
    t = np.arange(n) / SR
    fall = 2 ** (7 / 12 * np.exp(-t / .055) - 2.5 / 12 * np.clip((t - .16) / .3, 0, 1))     # dives onto the note, sags as it leaves
    e = env_t(n, [(0, 0), (.012, .5), (.075, 1), (.16, .62), (.34, .18), (.62, 0)])
    x = np.zeros(n)
    for f, q, g in ((mtof(C5), 16, 1.0), (mtof(C5) * 1.49831, 18, .62), (mtof(C6), 16, .7), (mtof(C6) * 1.49831, 14, .3)):
        w = noise(n, ('nm', int(f)))
        x += svf(svf(w, f * fall, q, 'bp'), f * fall, 5, 'bp') * g * 9
    add(b, (x * e).astype(np.float32), 0, .62)
    add(b, whoosh(.36, 7200, 900, .2, 1.0, 231), 0, .95)
    add(b, whoosh(.5, 900, 260, .22, .9, 232), .01, .8)
    add(b, thump(74, .2, 2.2, 1.6, .02), .03, .38)
    add(b, bell(C6, .6, .8, 2.0, 1.0), .085, .30)
    add(b, bell(C6 + 7, .5, .7, 2.0, .8), .125, .20)
    return verb(b, IR_S, -13)


@sfx('sub', -13)
def _():
    return st(thump(43, .9, 2.0, 1.8, .05))


# ───────────── loops ─────────────
def looped(x, L):
    """Make a texture periodic over L seconds with an equal-power crossfade."""
    n = secs(L)
    m = min(len(x) - n, n // 3)
    w = np.linspace(0, 1, m)[:, None]
    y = x[:n].copy()
    y[:m] = x[:m] * np.sqrt(w) + x[n:n + m] * np.sqrt(1 - w)
    return y.astype(np.float32)


@sfx('rain', -24, loop=True)
def _():
    L = 7.0
    n = secs(L + 1.5)
    x = np.stack([eq(pink(n, ('rn', c)), ('hp', 500, 1), ('lp', 9000, 1), ('peak', 5200, 4, .7)) for c in range(2)], 1) * .55
    r = rng('rain')
    for i in range(2600):
        p = int(r.integers(0, n - 2600))
        f = r.uniform(1500, 7500)
        k = np.arange(1400)
        d = np.sin(TAU * f * k / SR * (1 + .15 * k / 1400)) * np.exp(-k / r.uniform(50, 190)) * r.uniform(.03, .32) ** 1.2
        q = (r.uniform(-1, 1) + 1) * np.pi / 4
        x[p:p + 1400] += (d[:, None] * np.array([np.cos(q), np.sin(q)])).astype(np.float32)
    # rain drumming on the bodywork
    for i in range(240):
        p = int(r.integers(0, n - 5000))
        add(x, modal([r.uniform(260, 520), r.uniform(700, 1300)], [1, .5], [.018, .009], .09), p / SR, r.uniform(.02, .1), r.uniform(-.7, .7))
    return looped(x, L)


@sfx('sea', -27, loop=True)
def _():
    L = 9.0
    n = secs(L + 2)
    t = np.arange(n) / SR
    out = []
    for c in range(2):
        w = pink(n, ('sea', c)) * 1.2
        s = .5 + .5 * np.sin(TAU * (t / 4.5 + .18 * c)) * np.sin(TAU * (t / 9.0 + .3))
        x = svf(w, 380 + 2600 * s ** 2, .7) * (.35 + .65 * s ** 1.5)
        out.append(eq(x, ('hp', 90, 1)))
    b = np.stack(out, 1)
    r = rng('gulls')
    for i in range(5):   # distant sea birds
        t0 = r.uniform(.3, L - 1.6)
        for j in range(int(r.integers(2, 5))):
            m = secs(.16)
            u = np.arange(m) / m
            f = 1500 + 900 * np.sin(np.pi * u) + r.uniform(-120, 120)
            add(b, fade(svf(osc('saw', f, m) * .3, 3000, 1.5) * np.sin(np.pi * u) ** .7, .005, .02).astype(np.float32), t0 + j * .21, .10, r.uniform(-.8, .8))
    return looped(verb(b, IR_L, -14), L)


@sfx('space', -26, loop=True)
def _():
    L = 8.0
    n = secs(L + 2)
    t = np.arange(n) / SR
    b = np.zeros((n, 2), np.float32)
    for i, f in enumerate((55.125, 73.5, 110.25, 147.0, 220.5)):
        for c in range(2):
            a = .5 + .5 * np.sin(TAU * (t * (i % 3 + 1) / L + .2 * i + .25 * c))
            b[:, c] += (np.sin(TAU * np.round(f * L) / L * t + i) * a * (.6 / (1 + .4 * i))).astype(np.float32)
    b += np.stack([svf(pink(n, ('sp', c)), 500 + 380 * np.sin(TAU * (t / L + .25 * c)), 2.0, 'bp') for c in range(2)], 1) * .9
    return looped(b, L)


@sfx('wind', -25, loop=True)
def _():
    """Cold wind in a glacier canyon: gusts that wander across the picture, thin whistles off the ice edges, blown snow."""
    L = 11.0
    n = secs(L + 3)
    t = np.arange(n) / SR
    r = rng('wind')
    b = np.zeros((n, 2), np.float32)
    P = r.uniform(0, 1, 8)
    g = .5 + .27 * np.sin(TAU * (t / L + P[0])) + .15 * np.sin(TAU * (2 * t / L + P[1])) + .08 * np.sin(TAU * (5 * t / L + P[2]))
    for c in range(2):
        lag = .09 * c
        gg = .5 + .27 * np.sin(TAU * (t / L + P[0] + lag)) + .15 * np.sin(TAU * (2 * t / L + P[1] - lag)) + .08 * np.sin(TAU * (5 * t / L + P[2] + lag))
        w = pink(n, ('wn', c))
        b[:, c] = svf(w, 170 + 520 * gg ** 1.5, .9) * 1.3 * (.35 + .65 * gg)
        b[:, c] += svf(w, 420 + 900 * gg ** 1.4, 3.2, 'bp') * .9 * gg ** 1.3
        # blown snow: a dry hiss that comes with the gusts
        b[:, c] += eq(noise(n, ('sn', c)), ('hp', 4200, 1), ('lp', 10500, 1)) * .10 * np.clip(gg - .35, 0, 1) ** 1.6 * (1 + .5 * np.sin(TAU * (t * 23 / L + c * .3)))
    for i, f in enumerate((587.3, 784.0, 1174.7)):   # edges of ice singing, only at the top of a gust
        q = noise(n, ('wh', i))
        fr = f * (1 + .035 * np.sin(TAU * (t * (i + 1) / L + P[3 + i])) + .05 * (g - .5))
        w = svf(svf(q, fr, 28, 'bp'), fr, 16, 'bp') * np.clip(g - .42 + .1 * np.sin(TAU * (t * (i + 2) / L + P[5])), 0, 1) ** 1.5
        b += pan(w.astype(np.float32), (-.6, .5, .1)[i]) * (2.6, 2.0, 1.2)[i]
    return looped(verb(eq(b, ('hp', 45, 2)), IR_L, -13), L)


@sfx('missileloop', -18, loop=True)
def _():
    L = 1.0
    n = secs(L + .4)
    t = np.arange(n) / SR
    x = saturate(osc('saw', 220 * (1 + .02 * np.sin(TAU * 18 * t)), n) * .5 + osc('saw', 331, n, .3) * .4, 2.5, os=2)
    x = svf(x, 1800, 1.6, 'bp') * (.7 + .3 * np.sin(TAU * 18 * t)) + eq(noise(n, 'ml'), ('hp', 1200, 1), ('lp', 7000, 1)) * .8
    return looped(st(x.astype(np.float32)), L)


@sfx('cometloop', -15, loop=True)
def _():
    L = 2.0
    n = secs(L + .6)
    t = np.arange(n) / SR
    x = nz(n, 'cl', ('lp', 3200, 1), ('peak', 180, 7, .7), ('hp', 45, 2)) * 2.2
    x *= (1 + .4 * np.sin(TAU * 21 * t) * np.sin(TAU * 3 * t))[:, None]
    x = saturate(x, 2.2, os=2)
    b = x + st((osc('saw', 65.4, n) + osc('saw', 66.1, n, .3) + osc('saw', 98.2, n, .6)).astype(np.float32) * .13)
    return looped(b.astype(np.float32), L)


@sfx('shieldloop', -27, loop=True, tonal=True)
def _():
    L = 2.0
    n = secs(L + .6)
    t = np.arange(n) / SR
    b = np.zeros((n, 2), np.float32)
    for i, m in enumerate((60, 67, 72, 79)):
        f = np.round(float(mtof(m)) * L) / L
        for c in range(2):
            b[:, c] += (np.sin(TAU * f * t + .6 * np.sin(TAU * f * 2 * t)) * (.6 + .4 * np.sin(TAU * ((i + 1) * t / L + .25 * c + .2 * i))) * .3).astype(np.float32)
    return looped(b, L)


def render():
    pack, idx, pos = [], {}, 0
    def push(x):
        nonlocal pos
        pack.append(x.astype(np.float32)); pos += len(x)
    # sync marker: a click the engine finds after decoding, so codec delay never shifts the sprite
    mk = buf(.12)
    mk[secs(.05):secs(.05) + 24] = .9
    push(mk)
    for name, d in BANK.items():
        for v in range(d['var']):
            x = st(d['fn'](v) if d['var'] > 1 else d['fn']()).astype(np.float32)
            x = eq(x, ('hp', 24, 1), ('lp', 17000, 2)) if not d['loop'] else x
            if not d['loop']:
                # trim the silent tail
                e = np.max(np.abs(x), axis=1)
                last = np.nonzero(e > db(-62) * e.max())[0][-1]
                x = fade(x[:min(len(x), last + 480)], 0, .02)
            m = max(lufs_blocks(np.concatenate([x, np.zeros((secs(.4), 2), np.float32)])))
            g = db(d['level'] - m)
            tp = true_peak_db(x) + 20 * np.log10(g)
            if tp > d['pk']:   # over: soft clip into the ceiling rather than turning it down
                y = x * g
                y = y * clip_gain(y, d['pk'] - 6, d['pk'] - .4)[:, None]
                y = y * limiter_gain(y, d['pk'], .002, .03)[:, None]
                x = y
            else:
                x = x * g
            nm = name if d['var'] == 1 else f'{name}{v + 1}' if not name[-1].isdigit() else f'{name}_{v + 1}'
            S = np.abs(np.fft.rfft(x.mean(1))) ** 2
            f = np.fft.rfftfreq(len(x), 1 / SR)
            cen = np.sum(S * f) / np.sum(S)
            print(f'  {nm:12s} {len(x) / SR:5.2f}s  mom {max(lufs_blocks(x)):6.1f}  TP {true_peak_db(x):5.1f}  centroid {cen:6.0f}  start {np.abs(x[:24]).max():.3f} end {np.abs(x[-1]).max():.4f}' + ('  (limited)' if tp > d['pk'] else ''))
            if d['loop']:
                g_ = secs(.06)
                x2 = np.concatenate([x[-g_:], x, x[:g_]])
                idx[nm] = dict(t=round((pos + g_) / SR, 6), d=round(len(x) / SR, 6), loop=1)
                push(np.concatenate([x2, np.zeros((secs(.03), 2), np.float32)]))
            else:
                idx[nm] = dict(t=round(pos / SR, 6), d=round(len(x) / SR, 6))
                push(np.concatenate([x, np.zeros((secs(.05), 2), np.float32)]))
            if d['tonal']:
                idx[nm]['k'] = 1
    y = np.concatenate(pack)
    save_wav(WORK / 'sfx.wav', y)
    (WORK / 'sfx.json').write_text(json.dumps(idx))
    print(f'sprite {len(y) / SR:.1f} s, {len(idx)} sounds')


if __name__ == '__main__':
    render()
