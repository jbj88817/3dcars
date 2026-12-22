"""AFTERGLOW GP offline studio: instruments. Every function returns mono (n,) or stereo (n,2) float32 at 48 kHz."""
import numpy as np
from numba import njit
from dsp import *

# ═════════════════════════ drums ═════════════════════════


def kick(f0=49, punch=170, tpitch=.026, decay=.26, hold=.05, click=.35, drive=1.8, length=.42, seed=1, knock=.25):
    n = secs(length)
    t = np.arange(n) / SR
    f = f0 + (punch - f0) * np.exp(-t / tpitch) + 1400 * np.exp(-t / .0016)
    b = sine(f, n)
    amp = np.where(t < hold, 1.0, np.exp(-(t - hold) / decay * 2.6)) * np.minimum(1, t / .0004)
    k = sine(f0 * 2.02 + 90 * np.exp(-t / .012), n, .1) * np.exp(-t / .045) * knock
    x = np.tanh((b * amp + k) * drive) / np.tanh(drive)
    c = eq(noise(n, seed), ('hp', 1800, 2), ('lp', 9000, 1)) * np.exp(-t / .0035) * click * 2.2
    c += eq(noise(n, seed + 9), ('bp', 3400, 2.0)) * np.exp(-t / .009) * click
    x = x + c
    return fade(eq(x, ('peak', 320, -3.5, 1.0), ('hp', 26, 2)), .0002, .04)


def snare(f0=190, decay=.13, noise_d=.15, tone=.6, snap=1.0, bright=5200, length=.42, drive=1.6, seed=1, rim=.0):
    n = secs(length)
    t = np.arange(n) / SR
    f = f0 * (1 + .55 * np.exp(-t / .008))
    body = sine(f, n) * np.exp(-t / (decay * .55)) + .55 * sine(f * 1.72, n, .3) * np.exp(-t / (decay * .33)) \
        + .22 * sine(f * 2.63, n, .7) * np.exp(-t / (decay * .2))
    nz = noise(n, (seed, 'n'))
    top = eq(nz, ('hp', 1500, 2), ('peak', bright, 5, .8), ('lp', 12500, 2)) * (np.exp(-t / noise_d * 1.8) * .75 + .6 * np.exp(-t / .018))
    mid = eq(noise(n, (seed, 'm')), ('bp', 900, .9)) * np.exp(-t / (noise_d * .5)) * .9
    crack = eq(noise(n, (seed, 'c')), ('hp', 3000, 1)) * np.exp(-t / .0028) * 1.8 * snap
    x = body * tone * 1.1 + top * 1.5 * snap + mid * .8 + crack
    if rim:
        x += rim * (sine(1720, n) * np.exp(-t / .006) + sine(820, n) * np.exp(-t / .012))
    x = np.tanh(x * drive) / np.tanh(drive)
    x = fade(eq(x, ('hp', 95, 2)), .0002, .05)
    side = eq(noise(n, (seed, 's')), ('hp', 2500, 2)) * np.exp(-t / noise_d * 2.2) * .35 * snap
    return np.stack([x + side, x - side], 1).astype(np.float32)


def clap(seed=1, decay=.13, length=.45, tone=1150, spread=.5):
    n = secs(length)
    t = np.arange(n) / SR
    out = np.zeros((n, 2), np.float32)
    r = rng((seed, 'clap'))
    for ch in range(2):
        e = np.zeros(n)
        for i, d in enumerate((0, .0095, .0205, .031)):
            d = d + r.uniform(-.0012, .0012) * (i > 0)
            m = t >= d
            e[m] = np.maximum(e[m], np.exp(-(t[m] - d) / (.0052 if i < 3 else decay * .42)) * (1 if i == 3 else .82))
        w = noise(n, (seed, ch, 'w')) * spread + noise(n, (seed, 'c', 'w')) * (1 - spread)
        x = eq(w, ('bp', tone, .85)) * 2.6 + eq(w, ('hp', 3000, 2), ('lp', 10500, 2)) * .85
        out[:, ch] = np.tanh(x * e * 2.4)
    return fade(eq(out, ('hp', 420, 2)), .0002, .05)


def _metal(n, base, seed):
    r = (205.3, 304.4, 369.6, 522.7, 540.0, 800.0)
    x = np.zeros(n, np.float32)
    g = rng((seed, 'metal'))
    for f in r:
        x += osc('square', f * base, n, g.random())
    return x / 6


def hat(decay=.035, bright=8200, seed=1, base=1.62, length=None, tone=.6):
    length = length or min(.9, decay * 6 + .02)
    n = secs(length)
    t = np.arange(n) / SR
    x = eq(_metal(n, base, seed) * tone + noise(n, (seed, 'h')) * .9, ('hp', bright, 4), ('peak', bright * 1.15, 4, 1.2), ('hs', 11500, -5), ('lp', 15500, 2))
    e = np.exp(-t / decay) * .8 + .5 * np.exp(-t / .004)
    return fade(x * e * 2.4, .0003, min(.02, length * .3))


@njit(cache=True, fastmath=True)
def _modes(n, f, a, d, ph, sr):
    out = np.zeros(n, np.float32)
    for k in range(len(f)):
        # recursive complex rotation: fast and exact enough for short tails
        w = 2 * np.pi * f[k] / sr
        c, s = np.cos(w), np.sin(w)
        dec = np.exp(-1.0 / (d[k] * sr))
        x = np.cos(ph[k]) * a[k]
        y = np.sin(ph[k]) * a[k]
        for i in range(n):
            out[i] += y
            nx = (x * c - y * s) * dec
            y = (x * s + y * c) * dec
            x = nx
    return out


def modal(freqs, amps, decays, length, seed=1, phases=None):
    n = secs(length)
    f = np.asarray(freqs, float)
    ok = f < 20500
    ph = np.zeros(len(f)) if phases is None else np.asarray(phases, float)
    return _modes(n, f[ok], np.asarray(amps, float)[ok], np.asarray(decays, float)[ok], ph[ok], float(SR))


def cymbal(kind='crash', seed=1, length=None):
    r = rng((seed, kind))
    if kind == 'ride':
        L = length or 1.6
        nm, lo, hi, dl, dh = 150, 520, 16000, .7, .2
    elif kind == 'ridebell':
        L = length or 1.4
        nm, lo, hi, dl, dh = 60, 560, 13000, .7, .2
    elif kind == 'splash':
        L = length or 1.2
        nm, lo, hi, dl, dh = 200, 700, 17500, .3, .16
    else:
        L = length or 3.2
        nm, lo, hi, dl, dh = 320, 260, 17500, 1.0, .5
    out = []
    n = secs(L)
    t = np.arange(n) / SR
    f = lo * (hi / lo) ** (r.random(nm) ** (.46 if kind in ('crash', 'splash') else .55))
    for ch in range(2):
        ff = f * (1 + r.normal(0, .0011, nm))
        pos = np.log(ff / lo) / np.log(hi / lo)
        a = r.rayleigh(1.0, nm) * (.25 + .95 * np.clip(pos, 0, 1) ** .9) * (1 - .5 * np.clip(pos, 0, 1) ** 6) / np.sqrt(nm)
        d = dl * (dh / dl) ** pos * r.uniform(.6, 1.4, nm)
        x = modal(ff, a, d, L, phases=r.uniform(0, TAU, nm))
        nz = eq(noise(n, (seed, kind, ch)), ('hp', 4800 if kind != 'crash' else 3000, 2), ('hs', 10500, -4), ('lp', 15000, 2))
        if kind == 'crash':
            x = x * .9 + nz * (1.5 * np.exp(-t / .5) + .5 * np.exp(-t / .04)) * np.minimum(1, t / .002)
        elif kind == 'splash':
            x = x + nz * 1.2 * np.exp(-t / .16)
        else:
            stick = modal(np.array([2380, 3920, 5870, 7900]) * (1 + r.normal(0, .002, 4)), [.5, .45, .35, .25], [.012, .01, .008, .006], L)
            x = x * (.8 if kind == 'ride' else .5) + nz * .28 * np.exp(-t / .22) + stick * .9
            if kind == 'ridebell':
                x += modal([842, 1391, 2217, 3170, 4310], [.5, .6, .4, .3, .2], [.7, .55, .4, .3, .2], L) * .8
        out.append(x)
    y = np.stack(out, 1)
    return fade(eq(y, ('hp', 340 if kind == 'crash' else 480, 2)), .0004, L * .35)


def shaker(vel=1.0, seed=1, long=False):
    L = .16 if long else .09
    n = secs(L)
    t = np.arange(n) / SR
    a = .022 if long else .011
    e = np.minimum(1, (t / a)) ** 1.6 * np.exp(-np.maximum(0, t - a) / (.03 if long else .016))
    x = eq(noise(n, (seed, 'shk')), ('bp', 6400, 1.0), ('hp', 3800, 2), ('lp', 13500, 2)) * 3
    return fade(x * e, .0005, .01)


def tamb(seed=1):
    r = rng((seed, 'tamb'))
    L = .3
    n = secs(L)
    t = np.arange(n) / SR
    f = r.uniform(5200, 14500, 26)
    x = modal(f, r.uniform(.1, .3, 26), r.uniform(.03, .09, 26), L, phases=r.uniform(0, 6, 26))
    x += eq(noise(n, (seed, 't')), ('hp', 6000, 2), ('lp', 14000, 2)) * np.exp(-t / .035) * .8
    return fade(x * (np.exp(-t / .1)), .0004, .08)


def tom(f=110, decay=.25, seed=1, length=.6):
    n = secs(length)
    t = np.arange(n) / SR
    fr = f * (1 + .7 * np.exp(-t / .03))
    x = sine(fr, n) * np.exp(-t / decay) + .4 * sine(fr * 1.59, n, .2) * np.exp(-t / decay * 2.3)
    x += eq(noise(n, (seed, 'tom')), ('bp', 1600, .7)) * np.exp(-t / .02) * 1.2
    return fade(np.tanh(x * 1.6) * .9, .0004, .08)


def conga(f=210, kind='open', seed=1):
    d = {'open': .16, 'slap': .045, 'mute': .035}[kind]
    L = .5 if kind == 'open' else .2
    n = secs(L)
    t = np.arange(n) / SR
    fr = f * (1 + .12 * np.exp(-t / .012))
    x = sine(fr, n) * np.exp(-t / d) + .45 * sine(fr * 1.58, n) * np.exp(-t / d * 1.9) + .2 * sine(fr * 2.24, n) * np.exp(-t / d * 2.6)
    s = {'open': .35, 'slap': 1.5, 'mute': .5}[kind]
    x += eq(noise(n, (seed, 'cg')), ('bp', 2300 if kind == 'slap' else 1100, .8)) * np.exp(-t / .008) * s * 2
    return fade(np.tanh(x * 1.3), .0004, .04)


def rim(seed=1, f=1650):
    L = .09
    n = secs(L)
    x = modal([f, f * 1.51, f * .47, f * 2.76], [1, .6, .7, .3], [.009, .006, .014, .004], L)
    t = np.arange(n) / SR
    return fade(np.tanh((x + eq(noise(n, seed), ('hp', 2500, 1)) * np.exp(-t / .002)) * 1.4), .0002, .02)


def snap_(seed=1):
    n = secs(.22)
    t = np.arange(n) / SR
    out = []
    for c in range(2):
        w = noise(n, (seed, c, 'snap')) * .5 + noise(n, (seed, 'snapc')) * .5
        x = eq(w, ('bp', 2300, 2.2)) * 5 * (np.exp(-t / .011) + .25 * np.exp(-t / .06))
        out.append(np.tanh(x))
    return fade(np.stack(out, 1), .0004, .05)


# ═════════════════════════ plucked strings ═════════════════════════

@njit(cache=True, fastmath=True)
def _ks(n, freq, exc, damp, bright, sr):
    """Karplus-Strong with cubic-interpolated variable delay and a two-tap loss filter."""
    N = 4096
    buf = np.zeros(N, np.float64)
    out = np.empty(n, np.float32)
    z = 0.0
    w = 0
    m = len(exc)
    dcx = 0.0
    dcy = 0.0
    for i in range(n):
        d = sr / freq[i] - bright[i] - 0.5 * 0.0
        p = w - d
        j = int(np.floor(p))
        f = p - j
        a = buf[(j - 1) % N]; b = buf[j % N]; c = buf[(j + 1) % N]; e = buf[(j + 2) % N]
        y = b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - e + f * (3 * (b - c) + e - a)))
        # one-pole low-pass written so its phase delay is close to `bright` samples
        k = 1.0 / (1.0 + bright[i])
        z += k * (y - z)
        v = z * damp[i]
        if i < m:
            v += exc[i]
        buf[w % N] = v
        dy = v - dcx + 0.995 * dcy
        dcx = v
        dcy = dy
        out[i] = dy
        w += 1
    return out


def koto(m, dur=1.2, vel=.8, seed=1, bend=0.0, bend_t=.09, vib=0.0, ring=1.0, hard=None):
    """Original plectrum-string model. bend: semitones pressed up into the note (negative = starts below)."""
    n = secs(max(dur, .25) + .9 * ring)
    t = np.arange(n) / SR
    f = float(mtof(m))
    r = rng((seed, 'koto'))
    cents = 26 * vel * np.exp(-t / .035)
    if bend:
        cents = cents + bend * 100 * (1 / (1 + np.exp(-(bend_t - t) / .012)))
    if vib:
        cents = cents + vib * np.sin(TAU * 5.3 * t) * np.clip((t - .22) / .25, 0, 1) * 100
    out = np.zeros((n, 2), np.float32)
    hard = (.35 + .65 * vel) if hard is None else hard
    per = SR / f
    e = r.standard_normal(int(per * 1.02) + 2)
    e -= e.mean()
    # pluck position comb near the bridge plus plectrum hardness
    pp = max(1, int(per * .11))
    e = e - .85 * np.roll(e, pp)
    e = signal.lfilter([1], [1, -(1 - hard) * .85], e)
    e /= np.max(np.abs(e))
    for ch, (det, g) in enumerate(((1.4, 1), (-1.4, 1))):
        fr = f * 2 ** ((cents + det) / 1200)
        t60 = (3.4 * (220 / f) ** .55) * ring
        dm = 10 ** (-3 / (f * t60)) * np.ones(n)
        rel = t > dur + .25 * ring
        dm[rel] *= .985
        br = np.full(n, .18 + .55 * (1 - hard))
        y = _ks(n, fr, e * (1 if ch == 0 else .93), dm, br, SR)
        out[:, ch] = y
    # plectrum tick and wooden body
    tick = eq(noise(n, (seed, 'tick')), ('bp', 4200, 1.2)) * np.exp(-t / .0022) * .7 * hard
    out += tick[:, None]
    out = eq(out, ('hp', 110, 2), ('peak', 285, 3.5, 2.2), ('peak', 560, 2.5, 2.5), ('peak', 1150, 3, 1.2), ('peak', 3300, 3.0, .9), ('hs', 9000, -3))
    m_ = out.mean(axis=1, keepdims=True)
    out = m_ + (out - m_) * .8
    return fade(np.tanh(out * .9) * vel, .0002, .12)


def funk_gtr(notes, dur=.09, vel=.8, seed=1, mute=False, up=False):
    """Strummed clean electric chop."""
    L = .16 if mute else dur + .16
    n = secs(L)
    t = np.arange(n) / SR
    r = rng((seed, 'gtr'))
    out = np.zeros(n, np.float32)
    ns = sorted(notes, reverse=up)
    for i, m in enumerate(ns):
        f = float(mtof(m))
        o = secs(.0045 * i + r.uniform(0, .0008))
        per = SR / f
        e = r.standard_normal(int(per) + 2)
        e = e - .8 * np.roll(e, max(1, int(per * .16)))
        e = signal.lfilter([1], [1, -.35], e)
        e /= np.max(np.abs(e))
        dm = np.full(n, 10 ** (-3 / (f * (2.2 if not mute else .09))))
        if not mute:
            dm[t > dur] *= .90
        y = _ks(n, np.full(n, f * 2 ** (r.normal(0, 2) / 1200)), e, dm, np.full(n, .5 if not mute else 1.6), SR)
        out[o:] += y[:n - o]
    out = eq(out, ('hp', 240, 2), ('peak', 750, -3, 1), ('peak', 2500, 5, .9), ('lp', 7800, 2))
    # envelope-following wah
    e = np.exp(-t / .07)
    out = out * .6 + svf(out, 700 + 1900 * e * (.5 + .5 * vel), 2.2, 'bp') * .9
    return fade(np.tanh(out * 1.5) * vel, .0004, .03)


# ═════════════════════════ keys, bells ═════════════════════════

def epiano(m, dur=.5, vel=.7, seed=1):
    f = float(mtof(m))
    n = secs(dur + .35)
    t = np.arange(n) / SR
    d = 1.6 * (261 / f) ** .5
    I = (0.55 + 1.7 * vel ** 1.6) * np.exp(-t / (.45 * d)) * (330 / max(f, 200)) ** .35
    det = rng((seed, m)).normal(0, 1.2)
    f *= 2 ** (det / 1200)
    a = np.sin(TAU * f * t + I * np.sin(TAU * f * 1.0005 * t))
    tine = np.sin(TAU * f * t + (.9 * vel) * np.exp(-t / .06) * np.sin(TAU * f * 14.0 * t)) if f * 15 < 21000 else np.sin(TAU * f * t)
    x = (a * .72 + tine * .33) * np.exp(-t / d)
    x += .10 * vel * np.sin(TAU * f * 2.003 * t) * np.exp(-t / (.3 * d))
    e = adsr(n, dur, .0022, 9, 1, .16)
    th = eq(noise(n, (seed, 'ep')), ('bp', 700, 1)) * np.exp(-t / .006) * .12 * vel
    return fade((np.tanh(x * 1.25 * (.5 + .6 * vel)) * e + th) * (.35 + .65 * vel), .0004, .02).astype(np.float32)


def piano(m, dur=1.0, vel=.7, seed=1):
    """Additive felt/grand hybrid with stiffness, three detuned strings and two-stage decay."""
    f = float(mtof(m))
    L = min(6.0, dur + .5)
    n = secs(L)
    t = np.arange(n) / SR
    B = 0.00022 * 2 ** ((m - 60) / 16)
    nh = int(min(34, 15000 / f))
    k = np.arange(1, nh + 1)
    fk = k * f * np.sqrt(1 + B * k ** 2)
    r = rng((seed, m, 'pf'))
    hammer = 1.0 / (1 + (k * f / (900 + 3600 * vel ** 1.4)) ** 2)
    strike = np.abs(np.sin(np.pi * k * .121)) + .04
    a = hammer * strike / k ** .35
    d = (3.2 * (220 / f) ** .5) / (1 + .22 * (k - 1) + .0012 * (k * f / 100) ** 1.4)
    out = []
    for ch in range(2):
        x = np.zeros(n, np.float32)
        for s, det in enumerate((-.75, .1, .85)):
            fs = fk * 2 ** ((det + r.normal(0, .15)) / 1200)
            x += modal(fs, a * (1.1 if (s == 0) == (ch == 0) else .8), d * .42, L)
            x += modal(fs, a * .28, d * 1.7, L)
        out.append(x)
    y = np.stack(out, 1)
    th = eq(noise(n, (seed, 'pfh')), ('bp', 420, .8)) * np.exp(-t / .014) * .22 * vel
    y = y / 5 + th[:, None]
    return fade(y * adsr(n, dur, .001, 99, 1, .22)[:, None] * (.25 + .75 * vel), .0004, .05).astype(np.float32)


def bell(m, dur=1.0, vel=.7, ratio=3.5, idx=1.6, seed=1, bright=1.0):
    f = float(mtof(m))
    n = secs(dur)
    t = np.arange(n) / SR
    x = np.sin(TAU * f * t + idx * vel * np.exp(-t / (dur * .13)) * np.sin(TAU * f * ratio * t))
    x += .45 * bright * np.sin(TAU * f * 2 * t + .8 * np.exp(-t / .08) * np.sin(TAU * f * 5.01 * t)) * np.exp(-t / (dur * .16))
    x += .3 * np.sin(TAU * f * 1.003 * t)
    return fade(x * np.exp(-t / (dur * .3)) * vel * .6, .0008, dur * .25).astype(np.float32)


def vibes(m, dur=1.2, vel=.6, seed=1):
    f = float(mtof(m))
    x = modal([f, f * 3.98, f * 9.9], [1, .28 * vel, .08 * vel], [.9, .16, .04], dur + .4)
    n = len(x)
    t = np.arange(n) / SR
    tr = 1 + .22 * np.sin(TAU * 5.4 * t)
    return fade(x * tr * vel * .8, .001, .3).astype(np.float32)


# ═════════════════════════ synth voices ═════════════════════════

def sub(m, dur, vel=.9, drive=1.3, glide_from=None, gt=.05, r=.03, a=.004):
    n = secs(dur + r + .01)
    t = np.arange(n) / SR
    f = float(mtof(m)) * np.ones(n)
    if glide_from is not None:
        f = f * 2 ** ((glide_from - m) / 12 * np.exp(-t / gt * 3))
    x = sine(f, n)
    x = np.tanh(x * drive) / np.tanh(drive)
    return fade(x * adsr(n, dur, a, 9, 1, r) * vel, .002, .008).astype(np.float32)


def funk_bass(m, dur, vel=.8, glide_from=None, seed=1, bright=1.0):
    """Rubber synth bass: saw + sub square through a driven ladder, finger-like transient."""
    n = secs(dur + .06)
    t = np.arange(n) / SR
    f = float(mtof(m)) * np.ones(n)
    if glide_from is not None:
        f = f * 2 ** ((glide_from - m) / 12 * np.exp(-t / .028))
    x = .62 * osc('saw', f, n, .1) + .30 * osc('square', f, n, .4) + .16 * osc('saw', f * 1.004, n, .7)
    fc = (150 + 150 * vel) + (650 + 1750 * vel ** 1.5) * bright * np.exp(-t / (.055 + .06 * vel))
    x = ladder(x, fc, .34, 1.7)
    x += .55 * sine(f, n) * .8
    pk = eq(noise(n, (seed, 'fb')), ('bp', 1900, 1.5)) * np.exp(-t / .004) * .55 * vel
    y = (np.tanh((x + pk) * 1.7)) * adsr(n, dur, .0025, .25, .72, .035)
    return fade(y * (.45 + .55 * vel), .0008, .008).astype(np.float32)


def saw_bass(m, dur, vel=.8, fc0=260, fc1=2600, ft=.09, res=.3, drive=2.2, seed=1, voices=3, det=9):
    n = secs(dur + .04)
    t = np.arange(n) / SR
    f = float(mtof(m))
    s = supersaw(f, n, voices, det, .0, seed)[:, 0] * 1.2 + .4 * osc('square', f, n, .2)
    x = ladder(s, fc0 + (fc1 - fc0) * vel * np.exp(-t / ft), res, drive)
    return fade(np.tanh(x * 1.8) * adsr(n, dur, .0015, .3, .8, .025) * vel, .0008, .008).astype(np.float32)


def reese(m, dur, vel=.8, det=16, fc=900, move=None, seed=1, drive=2.4, a=.012, r=.06, width=.55):
    """Detuned-saw bass above about 90 Hz. move: array 0..1 (filter position) or None."""
    n = secs(dur + r + .01)
    f = float(mtof(m))
    rr = rng((seed, 'reese'))
    base = [osc('saw', f * 2 ** (c / 1200), n, rr.random()) for c in (-det, 0, det * .93)]
    L = base[0] * .9 + base[1] * .6 + base[2] * .35
    R = base[2] * .9 + base[1] * .6 + base[0] * .35
    x = np.stack([L, R], 1) * .5
    mv = np.full(n, .5) if move is None else move[:n] if len(move) >= n else np.pad(move, (0, n - len(move)), mode='edge')
    cf = 220 * (fc / 220) ** (0.35 + mv)
    x = ladder(x, cf, .22, 1.4)
    x = x * .7 + svf(x, np.clip(cf * 1.6, 200, 6000), 1.4, 'notch') * .6
    x = saturate(x, drive, os=2)
    x = ms(eq(x, ('hp', 85, 2)), width)
    return fade(x * adsr(n, dur, a, 9, 1, r)[:, None] * vel, .001, .01).astype(np.float32)


def neuro(m, dur, vel=.9, shape='wow', seed=1, rate=None):
    """Growling formant bass: FM saw, two moving formants, multi-stage distortion."""
    n = secs(dur + .03)
    t = np.arange(n) / SR
    u = np.clip(t / max(dur, .01), 0, 1)
    f = float(mtof(m))
    if shape == 'wow':
        mv = np.sin(np.pi * u) ** 1.2
    elif shape == 'yoi':
        mv = u ** .6
    elif shape == 'down':
        mv = 1 - u ** .7
    elif shape == 'trill':
        mv = .5 - .5 * np.cos(TAU * t * (rate or 11.5))
    elif shape == 'stab':
        mv = np.exp(-t / .05)
    else:
        mv = .5 + 0 * u
    pitch = f * (1 + .5 * np.exp(-t / .007)) * (2 ** (-1.2 * (u ** 6) / 12) if shape in ('down', 'wow') else 1)
    pitch = np.broadcast_to(pitch, (n,)).astype(float)
    ph = np.cumsum(pitch) / SR
    idx = .8 + 5.2 * mv
    m1 = np.sin(TAU * ph * 1.0 + idx * np.sin(TAU * ph * 2.0) + .5 * idx * np.sin(TAU * ph * .5))
    s = osc('saw', pitch, n, .2) * .6 + osc('square', pitch * 1.006, n, .6) * .3
    x = (m1 * .7 + s).astype(np.float32)
    x = saturate(x, 2.6, os=4)
    f1 = 260 + 620 * mv
    f2 = 700 + 2500 * mv ** 1.3
    y = svf(x, f1, 3.2, 'bp') * 1.1 + svf(x, f2, 4.5, 'bp') * 1.0 + svf(x, 380 + 1400 * mv, .9, 'lp') * .55
    y = saturate(y, 3.0, os=4)
    y = svf(y, 1200 + 6800 * mv, .8, 'lp')
    y = eq(y, ('hp', 95, 3), ('peak', 2600, 2.0, 1.0))
    e = adsr(n, dur, .003, 9, 1, .018)
    # gentle stereo from a micro-delay above the lows
    d = secs(.0065)
    hi = eq(y, ('hp', 700, 2))
    sd = np.concatenate([np.zeros(d, np.float32), hi[:-d]]) * .5
    out = np.stack([y * e + sd * e, y * e - sd * e], 1)
    return fade(out * vel, .0008, .008).astype(np.float32)


def stab(notes, dur=.18, vel=.8, fc=2600, det=12, seed=1, res=.15, a=.002, env=.09, r=.08, voices=5, width=.9, shape='saw', drive=1.2, scoop=0):
    """Polyphonic saw stab / brass."""
    n = secs(dur + r + .05)
    t = np.arange(n) / SR
    x = np.zeros((n, 2), np.float32)
    for i, m in enumerate(notes):
        f = float(mtof(m)) * (2 ** (-scoop * np.exp(-t / .03) / 12) if scoop else np.ones(n))
        x += supersaw(f, n, voices, det, width, (seed, i), shape)
    x /= max(1, len(notes)) ** .5
    fcv = 320 + (fc * (.45 + .75 * vel)) * (np.exp(-t / env) * .8 + .2) * np.minimum(1, t / max(a, 1e-4) + .15)
    x = ladder(x, fcv, res, drive)
    return fade(x * adsr(n, dur, a, .4, .75, r)[:, None] * vel, .0008, .01).astype(np.float32)


def pluck(m, dur=.2, vel=.8, fc=5200, ft=.07, det=9, seed=1, shape='saw', voices=3, res=.25, sus=.0, r=.12, width=.7, fc0=350):
    n = secs(dur + r)
    t = np.arange(n) / SR
    x = supersaw(float(mtof(m)), n, voices, det, width, (seed, m), shape)
    x = ladder(x, fc0 + float(mtof(m)) * .6 + fc * (.35 + .65 * vel) * np.exp(-t / ft), res, 1.2)
    e = (np.exp(-t / (dur * .9 + .02)) * (1 - sus) + sus) * adsr(n, dur, .0012, 9, 1, r)
    return fade(x * e[:, None] * vel, .0005, .01).astype(np.float32)


def ssaw(m, dur, vel=.8, det=17, voices=7, fc=9000, a=.006, r=.18, seed=1, width=1.0, fcenv=None, hp=0):
    """Held supersaw note."""
    n = secs(dur + r + .02)
    x = supersaw(float(mtof(m)), n, voices, det, width, (seed, m))
    c = np.full(n, float(fc)) if fcenv is None else fcenv(np.arange(n) / SR)
    x = svf(x, c, .75)
    if hp:
        x = eq(x, ('hp', hp, 2))
    return fade(x * adsr(n, dur, a, 9, 1, r)[:, None] * vel, .0008, .01).astype(np.float32)


def pad(notes, dur, vel=.7, a=.5, r=.9, fc=1800, det=14, seed=1, move=.35, shape='saw', voices=5):
    n = secs(dur + r + .05)
    t = np.arange(n) / SR
    x = np.zeros((n, 2), np.float32)
    rr = rng((seed, 'pad'))
    for i, m in enumerate(notes):
        dr = 2 ** ((2.5 * np.sin(TAU * (rr.uniform(.12, .3) * t + rr.random()))) / 1200)
        x += supersaw(float(mtof(m)) * dr, n, voices, det, 1.0, (seed, i, m), shape)
    x /= max(1, len(notes)) ** .5
    u = np.clip(t / dur, 0, 1)
    x = svf(x, fc * (1 - move + move * 2 * np.sin(np.pi * u * .92 + .08)), .7)
    return fade(x * adsr(n, dur, a, 9, 1, r)[:, None] * vel, .002, .02).astype(np.float32)


def strings(m, dur, vel=.7, a=.09, r=.25, seed=1, players=7, scoop=0.0, bright=4200, legato_from=None):
    """Disco / cinematic section: each player has its own vibrato, drift and body resonance."""
    n = secs(dur + r + .05)
    t = np.arange(n) / SR
    rr = rng((seed, m, 'str'))
    f = float(mtof(m))
    out = np.zeros((n, 2), np.float32)
    base = np.zeros(n)
    if scoop:
        base += scoop * 100 * -np.exp(-t / .05)
    if legato_from is not None:
        base += (legato_from - m) * 100 * np.exp(-t / .03)
    for p in range(players):
        vr = rr.uniform(4.9, 6.3)
        vd = rr.uniform(7, 15) * np.clip((t - .12) / .3, 0, 1)
        c = rr.normal(0, 5) + vd * np.sin(TAU * (vr * t + rr.random())) + 3 * np.sin(TAU * (rr.uniform(.3, .8) * t + rr.random())) + base
        s = osc('saw', f * 2 ** (c / 1200), n, rr.random())
        at = a * rr.uniform(.7, 1.4)
        s = s * np.minimum(1, t / at) ** .8
        q = np.linspace(-.85, .85, players)[p]
        out += pan(s, q)
    out /= np.sqrt(players)
    out = eq(out, ('hp', 190, 2), ('peak', 480, 2, 1), ('peak', 1100, -2.5, 1), ('peak', 2700, 3.0, .8), ('lp', bright * (1.1 if vel > .6 else .8), 1), ('lp', 12000, 2))
    bow = eq(noise(n, (seed, 'bow')), ('bp', 3300, .8)) * np.minimum(1, t / a) * .05
    return fade((out + bow[:, None]) * adsr(n, dur, .004, 9, 1, r)[:, None] * vel, .002, .02).astype(np.float32)


VOWELS = {  # formant frequencies, gains (dB), bandwidths
    'ah': ((760, 1180, 2700, 3500, 4600), (0, -5, -14, -17, -24), (90, 110, 160, 180, 250)),
    'oh': ((460, 830, 2650, 3400, 4500), (0, -8, -20, -22, -28), (70, 90, 140, 170, 220)),
    'oo': ((330, 720, 2500, 3300, 4400), (0, -13, -28, -28, -34), (60, 80, 140, 170, 220)),
    'eh': ((560, 1750, 2600, 3500, 4700), (0, -7, -11, -16, -24), (80, 110, 150, 180, 230)),
    'ee': ((300, 2150, 2950, 3600, 4700), (0, -11, -13, -17, -24), (60, 110, 150, 180, 230)),
}


def _formant(x, vf, shift=1.0):
    """vf: list of (time, vowel) for a morph."""
    n = len(x)
    y = np.zeros(n, np.float32)
    ts = np.array([v[0] for v in vf], float)
    t = np.arange(n) / SR
    for k in range(5):
        F = np.interp(t, ts, [VOWELS[v[1]][0][k] for v in vf]) * shift
        G = db(np.interp(t, ts, [VOWELS[v[1]][1][k] for v in vf]))
        B = np.interp(t, ts, [VOWELS[v[1]][2][k] for v in vf]) * 1.15
        y += svf(x, F, F / B, 'bp') * G
    return y


def choir(m, dur, vel=.7, vowel='ah', a=.28, r=.6, seed=1, singers=5, breath=.10):
    n = secs(dur + r + .05)
    t = np.arange(n) / SR
    rr = rng((seed, m, 'ch'))
    f = float(mtof(m))
    out = np.zeros((n, 2), np.float32)
    sh = 1.0 if m < 58 else 1.10 if m < 69 else 1.17
    for p in range(singers):
        vr = rr.uniform(4.7, 6.1)
        vd = rr.uniform(14, 30) * np.clip((t - .25) / .5, 0, 1)
        c = rr.normal(0, 7) - 35 * np.exp(-t / .06) + vd * np.sin(TAU * (vr * t + rr.random())) + 5 * np.sin(TAU * (rr.uniform(.4, 1.1) * t + rr.random()))
        s = osc('glottal', f * 2 ** (c / 1200), n, rr.random())
        s = s + eq(noise(n, (seed, p, m)), ('hp', 900, 1)) * breath * 1.6
        v2 = vowel
        s = _formant(s, [(0, 'oo'), (a * .9, v2), (dur + r, v2)], sh * rr.uniform(.97, 1.03))
        e = np.clip((t - rr.uniform(0, .035)) / (a * rr.uniform(.8, 1.25)), 0, 1)
        out += pan(s * e * e * (3 - 2 * e), np.linspace(-.9, .9, singers)[p])
    out /= np.sqrt(singers)
    return fade(out * 2.2 * adsr(n, dur, .004, 9, 1, r, 3)[:, None] * vel, .003, .03).astype(np.float32)


def talk_lead(m, dur, vel=.8, glide_from=None, gt=.045, vowels=('oh', 'ah'), vib=22, seed=1, dry=.45):
    """Singing lead: pulse/saw through a morphing vocal tract, delayed vibrato, legato glides."""
    n = secs(dur + .09)
    t = np.arange(n) / SR
    c = np.zeros(n)
    if glide_from is not None:
        c += (glide_from - m) * 100 * np.exp(-t / gt * 2.6)
    else:
        c += -60 * np.exp(-t / .02)
    c += vib * np.clip((t - .20) / .22, 0, 1) * np.sin(TAU * 5.6 * t)
    f = float(mtof(m)) * 2 ** (c / 1200)
    s = osc('saw', f, n, .1) * .55 + osc('pulse25', f * 1.0025, n, .5) * .35 + osc('saw', f * .9975, n, .8) * .35
    vt = np.linspace(0, max(.08, min(dur * .6, .22)), len(vowels))
    v = _formant(s, list(zip(vt, vowels)) + [(dur + 1, vowels[-1])], 1.12)
    d = ladder(s, 900 + float(mtof(m)) * 2.2 + 2200 * vel * np.exp(-t / .18), .12, 1.2)
    x = v * 2.4 * (1 - dry) + d * dry
    x = saturate(x, 1.6, os=2)
    return fade(x * adsr(n, dur, .006, .5, .82, .06) * (.4 + .6 * vel), .001, .012).astype(np.float32)


def soft_lead(m, dur, vel=.8, glide_from=None, gt=.05, shape='saw', fc=3200, vib=16, seed=1, det=7, a=.012, r=.12, breath=.0):
    """Two detuned oscillators, CS-80 flavoured: filter opens with the note, delayed vibrato."""
    n = secs(dur + r + .01)
    t = np.arange(n) / SR
    c = np.zeros(n)
    if glide_from is not None:
        c += (glide_from - m) * 100 * np.exp(-t / gt * 2.6)
    c += vib * np.clip((t - .25) / .35, 0, 1) * np.sin(TAU * 5.2 * t)
    f = float(mtof(m)) * 2 ** (c / 1200)
    L = osc(shape, f * 2 ** (-det / 1200), n, .13) + .5 * osc(shape, f, n, .57)
    R = osc(shape, f * 2 ** (det / 1200), n, .37) + .5 * osc(shape, f, n, .57)
    x = np.stack([L, R], 1) * .6
    fcv = float(mtof(m)) + fc * (.35 + .65 * vel) * (.35 + .65 * np.minimum(1, t / .05) * (.55 + .45 * np.exp(-t / .4)))
    x = ladder(x, fcv, .14, 1.25)
    if breath:
        x += (eq(noise(n, (seed, 'br')), ('bp', 3000, .7)) * breath)[:, None]
    return fade(x * adsr(n, dur, a, .6, .85, r)[:, None] * (.35 + .65 * vel), .001, .012).astype(np.float32)


# ═════════════════════════ ice ═════════════════════════

def glass(m, dur=1.4, vel=.7, seed=1, air=1.0):
    """Struck ice: a clear fundamental, bar modes that die at once, a beating pair and a tiny crack at the front."""
    f = float(mtof(m))
    k = min(1.0, (880 / f) ** .5)
    n = secs(dur)
    t = np.arange(n) / SR
    out = np.zeros((n, 2), np.float32)
    for c, d in enumerate((-1, 1)):
        x = np.sin(TAU * f * (1 + d * .0007) * t) * np.exp(-t / (.55 * k * (.6 + .4 * dur)))
        x += .34 * np.sin(TAU * f * 2.003 * t + c) * np.exp(-t / (.30 * k))
        for r_, a, tau in ((2.756, .30, .085), (5.404, .20, .040), (8.93, .10, .018)):
            if f * r_ < 17000:
                x += a * vel * np.sin(TAU * f * r_ * (1 + d * .001) * t + c * 1.3) * np.exp(-t / (tau * (.7 + .3 * k)))
        out[:, c] = x
    q = secs(.03)
    tick = eq(noise(q, (seed, 'ice')), ('hp', 5200, 2), ('lp', 13000, 1)) * np.exp(-np.arange(q) / SR / .0035)
    out[:q] += (tick * .30 * vel * air)[:, None]
    return fade(out * vel * .62, .0006, dur * .3).astype(np.float32)


def bowed(m, dur, vel=.7, a=.5, r=.9, seed=1, grit=1.0):
    """Bowed glass: near-sine partials that swell one after the other, stick-slip shimmer, breath of friction around the partials."""
    n = secs(dur + r + .05)
    t = np.arange(n) / SR
    rr = rng((seed, m, 'bow'))
    f = float(mtof(m))
    out = np.zeros((n, 2), np.float32)
    for i, (h, g) in enumerate(((1, 1.0), (2.0, .55), (3.0, .30), (4.0, .16), (5.02, .12), (6.03, .06), (8.1, .035))):
        if f * h > 12000:
            break
        for c in range(2):
            dr = 5 * np.sin(TAU * (rr.uniform(.07, .22) * t + rr.random())) + rr.normal(0, 2.5)
            sh = 1 + .34 * np.sin(TAU * (rr.uniform(.25, .9) * t + rr.random())) * min(1, .4 + .2 * i)
            at = np.clip(t / (a * (1 + .35 * i)), 0, 1)
            out[:, c] += (np.sin(TAU * np.cumsum(f * h * 2 ** (dr / 1200)) / SR + rr.uniform(0, TAU)) * g * sh * at * at * (3 - 2 * at)).astype(np.float32)
    for c in range(2):
        w = noise(n, (seed, m, 'fr', c))
        fr = svf(w, np.full(n, f * 2.0), 14, 'bp') * .5 + svf(w, np.full(n, min(9000, f * 5.0)), 9, 'bp') * .35
        out[:, c] += fr * grit * .45 * np.clip(t / a, 0, 1)
    return fade(out * adsr(n, dur, .004, 9, 1, r, 3)[:, None] * vel * .5, .003, .03).astype(np.float32)


def sing(events, seed=1, vib=26, low=.35, bright=1.0, takes=3):
    """One breath of a lead, rendered as a single performance. events: [(start s, length s, midi, vel, glide)].
    Pitch, vowel, loudness and tone move continuously, so nothing restarts between the notes."""
    end = max(s + d for s, d, *_ in events)
    n = secs(end + .35)
    t = np.arange(n) / SR
    out = np.zeros((n, 2), np.float32)
    for tk in range(takes):
        rr = rng((seed, tk, 'sing'))
        pit = np.full(n, float(events[0][2]))
        amp = np.zeros(n)
        vd = np.zeros(n)
        op = np.zeros(n)      # vowel: 0 = 'oo', 1 = 'ah'
        off = rr.normal(0, .006) if tk else 0.0
        for i, (s, d, m, v, gl) in enumerate(events):
            a, b = secs(max(0, s + off)), min(n, secs(s + d + off))
            u = np.arange(n - a) / SR
            if i == 0:
                pit[a:] = m - (.9 + .5 * v) * np.exp(-u / .035)
            else:
                iv = m - events[i - 1][2]
                gt = (.085 if gl else .030) * (1 + .035 * abs(iv)) * rr.uniform(.9, 1.15)
                x = np.clip(u / (gt * 1.6), 0, 1)
                k = x * x * (3 - 2 * x)
                over = .10 * np.sign(iv) * min(1, abs(iv) / 5) * np.exp(-((u - gt * 2.2) / (gt * .8)) ** 2)   # slight overshoot, like a voice
                pit[a:] = pit[a] * (1 - k) + m * k + over
            w = np.arange(b - a) / SR
            L = max(.05, d)
            swell = (.78 + .22 * np.sin(np.pi * np.clip(w / L, 0, 1) ** .8)) if d > .4 else np.ones(len(w)) * .95
            lev = (.45 + .55 * v) * swell
            dip = 1 - (.0 if gl or i == 0 else .42) * np.exp(-((w - .004) / .016) ** 2)
            amp[a:b] = lev * dip
            vd[a:b] = np.clip((w - .20 - .06 * rr.random()) / .30, 0, 1) * (vib * (.75 + .5 * v)) * (1 + .15 * rr.normal())
            op[a:b] = np.clip(.42 + .5 * v + .022 * (m - 74) - .55 * np.exp(-w / .055) * (0 if gl else 1), 0, 1)
            if i + 1 < len(events):   # hold through to the next note
                nx = secs(events[i + 1][0] + off)
                if nx > b:
                    amp[b:nx], vd[b:nx], op[b:nx] = amp[b - 1], vd[b - 1], op[b - 1]
        one = lambda x, tau: signal.lfilter([1 - np.exp(-1 / (tau * SR))], [1, -np.exp(-1 / (tau * SR))], x)
        amp, vd, op = one(one(amp, .009), .009), one(vd, .03), one(op, .035)
        rate = 5.35 + .35 * np.sin(TAU * .11 * t + rr.uniform(0, 6)) + .12 * rr.normal()
        jit = one(rr.normal(0, 1, n), .09) * 260 + one(rr.normal(0, 1, n), .5) * 700
        c = vd * np.sin(TAU * np.cumsum(rate) / SR + rr.uniform(0, .8)) + np.clip(jit, -9, 9) + (0, -6, 6)[tk]
        f = mtof(pit) * 2 ** (c / 1200)
        trem = 1 + .05 * vd / max(1, vib) * np.sin(TAU * np.cumsum(rate) / SR + 1.1)
        src = osc('glottal', f, n, rr.random()) * .8 + osc('saw', f, n, rr.random()) * .45 + low * osc('pulse25', f / 2, n, rr.random()) * .5
        br = eq(noise(n, (seed, tk, 'air')), ('hp', 1800, 1), ('lp', 9500, 1)) * (.05 + .06 * op)
        src = src + br
        y = np.zeros(n, np.float32)
        sh = 1.10
        for k in range(5):
            F = (VOWELS['oo'][0][k] * (1 - op) + VOWELS['ah'][0][k] * op) * sh
            F = np.maximum(F, f * 1.02) if k == 0 else F       # singers tune the first formant to the note
            G = db(VOWELS['oo'][1][k] * (1 - op) + VOWELS['ah'][1][k] * op)
            B = (VOWELS['oo'][2][k] * (1 - op) + VOWELS['ah'][2][k] * op) * 1.5
            y += svf(src.astype(np.float32), F, F / B, 'bp') * G
        d = ladder(src.astype(np.float32), 700 + f * 1.6 + 3000 * bright * amp ** 1.5, .10, 1.2)
        x = saturate((y * 2.2 * .6 + d * .5) * amp * trem, 1.5, os=2)
        out += pan(x, (0, -.55, .55)[tk]) * (1, .5, .5)[tk]
    return fade(out * .8, .002, .03).astype(np.float32)


# ═════════════════════════ transitions ═════════════════════════

def riser(dur, seed=1, f0=300, f1=9000, tone=None, trem=None, q=1.3):
    n = secs(dur)
    t = np.arange(n) / SR
    u = t / dur
    out = []
    for ch in range(2):
        w = pink(n, (seed, ch, 'ri')) * 2
        x = svf(w, f0 * (f1 / f0) ** (u ** 1.2), q, 'bp') * 1.6
        out.append(x)
    y = np.stack(out, 1) * ((u ** 1.8) * .95 + .05)[:, None]
    if tone is not None:
        s = supersaw(float(mtof(tone)) * 2 ** (u ** 1.5 * 1.0), n, 7, 25, 1, (seed, 'rt'))
        y += svf(s, 300 + 6000 * u ** 2, 1.0) * (u ** 2)[:, None] * .35
    if trem:
        r0, r1 = trem
        ph = np.cumsum(r0 * (r1 / r0) ** u) / SR
        y *= (.45 + .55 * (np.cos(TAU * ph) > -.2).astype(float))[:, None] if False else (.6 + .4 * np.cos(TAU * ph))[:, None]
    return fade(y.astype(np.float32), .01, .012)


def downer(dur=2.0, seed=1, f0=7000, f1=250):
    n = secs(dur)
    u = np.arange(n) / n
    out = [svf(pink(n, (seed, c, 'dn')) * 2, f0 * (f1 / f0) ** (u ** .7), .9, 'bp') for c in range(2)]
    return fade((np.stack(out, 1) * ((1 - u) ** 1.6)[:, None]).astype(np.float32), .004, .05)


def boom(f=41, dur=2.2, drop=2.2, seed=1):
    n = secs(dur)
    t = np.arange(n) / SR
    fr = f * (1 + drop * np.exp(-t / .055))
    x = np.tanh(sine(fr, n) * np.exp(-t / (dur * .3)) * 1.8)
    nz = eq(noise(n, (seed, 'bm')), ('lp', 900, 2)) * np.exp(-t / .12) * .8
    return fade(x * .9 + nz, .001, dur * .3).astype(np.float32)


def rev_cym(dur=1.5, seed=1):
    x = cymbal('crash', seed, length=max(dur, 1.0) + .4)[:secs(dur)][::-1].copy()
    n = len(x)
    return fade(x * (np.linspace(0, 1, n) ** 1.7)[:, None].astype(np.float32), .02, .004)


def zap(f0=3000, f1=90, dur=.35, seed=1, shape='sine'):
    n = secs(dur)
    t = np.arange(n) / SR
    f = f1 + (f0 - f1) * np.exp(-t / (dur * .16))
    x = sine(f, n) if shape == 'sine' else osc(shape, f, n)
    return fade(x * np.exp(-t / (dur * .4)), .0005, dur * .2).astype(np.float32)
