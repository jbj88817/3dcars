"""AFTERGLOW GP offline studio: DSP primitives (numpy + numba). 48 kHz, float32 stereo arrays shaped (n, 2)."""
import zlib
import numpy as np
from functools import lru_cache
from numba import njit
from scipy import signal, ndimage

SR = 48000
TAU = 2 * np.pi


def db(x):
    return 10.0 ** (x / 20.0)


def mtof(m):
    return 440.0 * 2.0 ** ((np.asarray(m, dtype=np.float64) - 69) / 12)


def rng(seed):
    """Deterministic generator from an int or anything printable."""
    return np.random.default_rng(int(seed) % (2 ** 32) if isinstance(seed, (int, np.integer)) else zlib.crc32(repr(seed).encode()))


def secs(t):
    return int(round(t * SR))


# ───────────────────────── oscillators ─────────────────────────

@lru_cache(maxsize=256)
def table(shape, nh):
    """Band-limited single cycle, 8192 samples, peak about 1."""
    n = 8192
    spec = np.zeros(n // 2 + 1, dtype=np.complex128)
    nh = max(1, min(nh, 2600))
    k = np.arange(1, nh + 1)
    # gentle Lanczos taper on the top octave avoids Gibbs glare
    tap = np.sinc(k / (nh + 1)) ** 0.5
    if shape == 'saw':
        a = -1j * (1.0 / k) * tap
    elif shape == 'square':
        a = -1j * np.where(k % 2 == 1, 1.0 / k, 0) * tap
    elif shape == 'tri':
        a = np.where(k % 2 == 1, 1.0 / k ** 2, 0).astype(complex)
    elif shape == 'pulse25':
        a = -1j * (1 - np.exp(-1j * TAU * k * 0.25)) / k * tap
    elif shape == 'pulse12':
        a = -1j * (1 - np.exp(-1j * TAU * k * 0.12)) / k * tap
    elif shape == 'glottal':  # soft voice source, about -9 dB/oct
        a = -1j * 1.0 / k ** 1.5
    elif shape == 'organ':
        a = np.zeros(nh, complex)
        for h, g in ((1, 1), (2, .7), (3, .5), (4, .35), (6, .2), (8, .16)):
            if h <= nh:
                a[h - 1] = -1j * g
    else:
        a = -1j * np.where(k == 1, 1.0, 0)
    spec[1:nh + 1] = a
    w = np.fft.irfft(spec, n)
    w /= np.max(np.abs(w))
    return w.astype(np.float32)


@njit(cache=True, fastmath=True)
def _osc(freq, tab, ph0, sr):
    n = len(freq)
    N = len(tab)
    out = np.empty(n, np.float32)
    p = ph0 % 1.0
    for i in range(n):
        x = p * N
        j = int(x)
        f = x - j
        a = tab[(j - 1) % N]
        b = tab[j % N]
        c = tab[(j + 1) % N]
        d = tab[(j + 2) % N]
        out[i] = b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)))
        p += freq[i] / sr
        if p >= 1.0:
            p -= 1.0
    return out


def freq_arr(f, n):
    f = np.asarray(f, dtype=np.float64)
    return np.full(n, float(f)) if f.ndim == 0 else f[:n]


def osc(shape, f, n, ph=0.0):
    f = freq_arr(f, n)
    nh = int(20500 / max(20.0, float(f.max())))
    return _osc(f, table(shape, max(1, nh)), ph, SR)


def sine(f, n, ph=0.0):
    f = freq_arr(f, n)
    return np.sin(TAU * (ph + np.concatenate(([0.0], np.cumsum(f[:-1]) / SR)))).astype(np.float32)


def supersaw(f, n, voices=7, detune=18.0, width=1.0, seed=1, shape='saw', centre=0.9):
    """Detune in cents (outermost voice). Stereo, energy normalised."""
    r = rng(seed)
    f = freq_arr(f, n)
    L = np.zeros(n, np.float32)
    R = np.zeros(n, np.float32)
    pos = np.linspace(-1, 1, voices) if voices > 1 else np.zeros(1)
    curve = np.sign(pos) * np.abs(pos) ** 1.35
    order = r.permutation(voices)
    e = 0.0
    for i in range(voices):
        c = curve[i] * detune + r.uniform(-.6, .6)
        g = centre if abs(pos[i]) < 1e-6 else 0.72
        s = osc(shape, f * 2 ** (c / 1200), n, r.random())
        # alternate left and right so the image stays balanced
        pan = (pos[order[i]] if voices > 2 else pos[i]) * width
        a = (pan + 1) * np.pi / 4
        L += s * float(g * np.cos(a))
        R += s * float(g * np.sin(a))
        e += g * g
    k = 1.0 / np.sqrt(e)
    return np.stack([L * k, R * k], 1)


def noise(n, seed=0):
    return rng(seed).standard_normal(n).astype(np.float32) * 0.33


def pink(n, seed=0):
    w = np.fft.rfft(rng(seed).standard_normal(n))
    k = np.arange(len(w))
    k[0] = 1
    x = np.fft.irfft(w / np.sqrt(k), n)
    return (x / (np.std(x) * 3)).astype(np.float32)


# ───────────────────────── envelopes ─────────────────────────

def adsr(n, gate, a=.003, d=.1, s=.7, r=.1, curve=4.0):
    """n total samples, gate in seconds. Exponential decay and release."""
    t = np.arange(n) / SR
    a = max(a, 1e-4)
    env = np.where(t < a, 1 - np.exp(-t / a * 3.0), 0.0)
    peak = 1 - np.exp(-3.0)
    env = np.where(t < a, env / peak, s + (1 - s) * np.exp(-(t - a) / max(d, 1e-4) * curve))
    ig = min(n - 1, secs(gate))
    if ig < n - 1:
        lv = env[ig]
        env[ig:] = lv * np.exp(-(t[ig:] - t[ig]) / max(r, 1e-4) * curve)
    # guaranteed silent end
    m = min(n, 96)
    env[-m:] *= np.linspace(1, 0, m)
    return env.astype(np.float32)


def exp_env(n, tau, a=.0005):
    t = np.arange(n) / SR
    e = np.exp(-t / tau) * np.minimum(1, t / max(a, 1e-5))
    m = min(n, 96)
    e[-m:] *= np.linspace(1, 0, m)
    return e.astype(np.float32)


def seg(points, n):
    """Piecewise linear, points = [(sec, value)]."""
    p = np.array(points, dtype=np.float64)
    return np.interp(np.arange(n) / SR, p[:, 0], p[:, 1])


# ───────────────────────── filters ─────────────────────────

@njit(cache=True, fastmath=True)
def _svf(x, fc, q, mode, sr):
    n = len(x)
    out = np.empty(n, np.float32)
    ic1 = 0.0
    ic2 = 0.0
    for i in range(n):
        f = fc[i]
        if f > sr * 0.47:
            f = sr * 0.47
        if f < 5.0:
            f = 5.0
        g = np.tan(np.pi * f / sr)
        k = 1.0 / q[i]
        a1 = 1.0 / (1.0 + g * (g + k))
        a2 = g * a1
        a3 = g * a2
        v0 = x[i]
        v3 = v0 - ic2
        v1 = a1 * ic1 + a2 * v3
        v2 = ic2 + a2 * ic1 + a3 * v3
        ic1 = 2 * v1 - ic1
        ic2 = 2 * v2 - ic2
        if mode == 0:
            out[i] = v2
        elif mode == 1:
            out[i] = v1 * k
        elif mode == 2:
            out[i] = v0 - k * v1 - v2
        elif mode == 3:
            out[i] = v0 - k * v1
        else:
            out[i] = v0 - 2 * k * v1
    return out


_MODES = {'lp': 0, 'bp': 1, 'hp': 2, 'notch': 3, 'ap': 4}


def svf(x, fc, q=0.707, mode='lp'):
    if x.ndim == 2:
        return np.stack([svf(x[:, 0], fc, q, mode), svf(x[:, 1], fc, q, mode)], 1)
    n = len(x)
    return _svf(np.ascontiguousarray(x, dtype=np.float32), freq_arr(fc, n), freq_arr(q, n), _MODES[mode], SR)


@njit(cache=True, fastmath=True)
def _ladder(x, fc, res, drive, sr):
    n = len(x)
    out = np.empty(n, np.float32)
    s1 = s2 = s3 = s4 = 0.0
    sr2 = sr * 2.0
    prev = 0.0
    y = 0.0
    for i in range(n):
        f = min(max(fc[i], 10.0), sr * 0.45)
        g = np.tan(np.pi * f / sr2)
        G = g / (1 + g)
        k = res[i] * 4.0
        acc = 0.0
        for o in range(2):
            xin = prev + (x[i] - prev) * (0.5 * (o + 1))
            u = np.tanh((xin * (1 + 0.35 * k) - k * y) * drive) / drive
            v = (u - s1) * G
            y1 = v + s1
            s1 = y1 + v
            v = (y1 - s2) * G
            y2 = v + s2
            s2 = y2 + v
            v = (y2 - s3) * G
            y3 = v + s3
            s3 = y3 + v
            v = (y3 - s4) * G
            y = v + s4
            s4 = y + v
            acc += y
        prev = x[i]
        out[i] = acc * 0.5
    return out


def ladder(x, fc, res=0.2, drive=1.0):
    if x.ndim == 2:
        return np.stack([ladder(x[:, 0], fc, res, drive), ladder(x[:, 1], fc, res, drive)], 1)
    n = len(x)
    return _ladder(np.ascontiguousarray(x, dtype=np.float32), freq_arr(fc, n), freq_arr(res, n), float(drive), SR)


def _rbj(kind, f, g=0.0, q=0.707):
    w = TAU * min(f, SR * .49) / SR
    c, s = np.cos(w), np.sin(w)
    A = 10 ** (g / 40)
    al = s / (2 * q)
    if kind == 'lp':
        b = [(1 - c) / 2, 1 - c, (1 - c) / 2]; a = [1 + al, -2 * c, 1 - al]
    elif kind == 'hp':
        b = [(1 + c) / 2, -(1 + c), (1 + c) / 2]; a = [1 + al, -2 * c, 1 - al]
    elif kind == 'bp':
        b = [al, 0, -al]; a = [1 + al, -2 * c, 1 - al]
    elif kind == 'peak':
        b = [1 + al * A, -2 * c, 1 - al * A]; a = [1 + al / A, -2 * c, 1 - al / A]
    elif kind == 'ls':
        r = 2 * np.sqrt(A) * al
        b = [A * ((A + 1) - (A - 1) * c + r), 2 * A * ((A - 1) - (A + 1) * c), A * ((A + 1) - (A - 1) * c - r)]
        a = [(A + 1) + (A - 1) * c + r, -2 * ((A - 1) + (A + 1) * c), (A + 1) + (A - 1) * c - r]
    elif kind == 'hs':
        r = 2 * np.sqrt(A) * al
        b = [A * ((A + 1) + (A - 1) * c + r), -2 * A * ((A - 1) + (A + 1) * c), A * ((A + 1) + (A - 1) * c - r)]
        a = [(A + 1) - (A - 1) * c + r, 2 * ((A - 1) - (A + 1) * c), (A + 1) - (A - 1) * c - r]
    b = np.array(b) / a[0]
    a = np.array(a) / a[0]
    return np.concatenate([b, a])


def eq(x, *bands):
    """bands: ('hp', f[, order2n]), ('lp', f[, n]), ('peak', f, gain, q), ('ls', f, gain), ('hs', f, gain)."""
    sos = []
    for b in bands:
        k = b[0]
        if k in ('hp', 'lp'):
            o = b[2] if len(b) > 2 else 2
            sos.extend(signal.butter(o, min(b[1], SR * .49), k, fs=SR, output='sos'))
        elif k in ('ls', 'hs'):
            sos.append(_rbj(k, b[1], b[2], 0.707))
        elif k == 'bp':
            sos.append(_rbj('bp', b[1], 0, b[2]))
        else:
            sos.append(_rbj(k, b[1], b[2], b[3] if len(b) > 3 else 1.0))
    return signal.sosfilt(np.array(sos), x, axis=0).astype(np.float32)


# ───────────────────────── nonlinear ─────────────────────────

def saturate(x, drive=2.0, kind='tanh', os=4, bias=0.0, mix=1.0):
    u = signal.resample_poly(x, os, 1, axis=0) if os > 1 else x
    u = u * drive + bias
    if kind == 'tanh':
        y = np.tanh(u) - np.tanh(bias)
        y /= np.tanh(drive)
    elif kind == 'fold':
        y = np.sin(u * 1.4)
    elif kind == 'hard':
        y = np.clip(u, -1, 1)
    elif kind == 'tube':
        y = np.where(u >= 0, 1 - np.exp(-u), -(1 - np.exp(u * .8)) / .8)
        y = y / (1 - np.exp(-drive))
    y = signal.resample_poly(y, 1, os, axis=0) if os > 1 else y
    y = y[:len(x)].astype(np.float32)
    if kind == 'tube':
        y = eq(y, ('hp', 12, 1))
    return y if mix >= 1 else x * (1 - mix) + y * mix


# ───────────────────────── dynamics ─────────────────────────

@njit(cache=True, fastmath=True)
def _comp_gain(level_db, thr, ratio, knee, ca, cr):
    n = len(level_db)
    g = np.empty(n, np.float32)
    s = 0.0
    for i in range(n):
        o = level_db[i] - thr
        if o <= -knee / 2:
            t = 0.0
        elif o >= knee / 2:
            t = -o * (1 - 1 / ratio)
        else:
            t = -(1 - 1 / ratio) * (o + knee / 2) ** 2 / (2 * knee)
        c = ca if t < s else cr
        s = t + (s - t) * c
        g[i] = s
    return g


def compress(x, thr=-18, ratio=3, att=.01, rel=.12, knee=6, makeup=0.0, key=None, mix=1.0, ret_gain=False):
    k = x if key is None else key
    m = np.max(np.abs(k), axis=1) if k.ndim == 2 else np.abs(k)
    lv = 20 * np.log10(np.maximum(m, 1e-6))
    g = db(_comp_gain(lv.astype(np.float64), thr, ratio, knee, np.exp(-1 / (att * SR)), np.exp(-1 / (rel * SR))) + makeup)
    if ret_gain:
        return g.astype(np.float32)
    y = x * (g[:, None] if x.ndim == 2 else g)
    return (y if mix >= 1 else x * (1 - mix) + y * mix).astype(np.float32)


@njit(cache=True, fastmath=True)
def _release(g, c):
    out = np.empty_like(g)
    s = 1.0
    for i in range(len(g)):
        if g[i] < s:
            s = g[i]
        else:
            s = g[i] + (s - g[i]) * c
        out[i] = s
    return out


def true_peak_env(x, os=4):
    u = np.abs(signal.resample_poly(x, os, 1, axis=0, window=('kaiser', 8.0)))
    m = u.max(axis=1) if u.ndim == 2 else u
    n = len(x)
    return m[:n * os].reshape(n, os).max(axis=1)


def limiter_gain(x, ceil_db=-1.2, look=.004, rel=.08):
    """Transparent look-ahead limiter gain curve (sample-exact ceiling on the 4x oversampled signal)."""
    pk = true_peak_env(x)
    # neighbouring samples matter for intersample peaks
    pk = ndimage.maximum_filter1d(pk, 5)
    need = np.minimum(1.0, db(ceil_db) / np.maximum(pk, 1e-9)).astype(np.float64)
    L = secs(look)
    held = ndimage.minimum_filter1d(need, 2 * L + 1)
    held = _release(held, np.exp(-1 / (rel * SR)))
    w = signal.windows.hann(2 * L + 1)
    return ndimage.convolve1d(held, w / w.sum(), mode='nearest').astype(np.float32)


def clip_gain(x, thr_db=-4.0, ceil_db=-1.5, os=4):
    """Soft clip above a threshold expressed as a per-sample gain, so it can be shared between stems."""
    a = np.max(np.abs(x), axis=1)
    t, c = db(thr_db), db(ceil_db)
    over = np.maximum(a - t, 0)
    y = np.where(a > t, t + (c - t) * np.tanh(over / (c - t)), a)
    g = np.where(a > t, y / np.maximum(a, 1e-9), 1.0)
    # one-pole-ish smoothing keeps the clipper's own harmonics below about 8 kHz
    w = signal.windows.hann(9)
    return ndimage.convolve1d(g, w / w.sum()).astype(np.float32)


# ───────────────────────── time effects ─────────────────────────

@lru_cache(maxsize=32)
def make_ir(rt=2.0, low=1.15, high=0.45, pre=.012, size=1.0, bright=9000, hp=180, er=0.5, seed=7, width=1.0):
    """Diffuse stereo impulse response: band-wise decaying noise, a soft build-up and a few early reflections."""
    n = secs(rt * 1.25 + pre + .05)
    r = np.random.default_rng(seed)
    t = np.arange(n) / SR
    out = np.zeros((n, 2))
    edges = [0, 250, 700, 1800, 4500, 9000, 24000]
    mul = [low, 1.05, 1.0, .8, .5 + .5 * high, high]
    for ch in range(2):
        w = r.standard_normal(n)
        S = np.fft.rfft(w)
        f = np.fft.rfftfreq(n, 1 / SR)
        for i in range(6):
            lo, hi = edges[i], edges[i + 1]
            m = np.clip((np.log2(np.maximum(f, 1) / max(lo, 1)) * 2 + .5), 0, 1) if lo else np.ones_like(f)
            m = m * np.clip((np.log2(hi / np.maximum(f, 1)) * 2 + .5), 0, 1)
            b = np.fft.irfft(S * m, n)
            out[:, ch] += b * np.exp(-6.91 * t / (rt * mul[i]))
    build = 1 - np.exp(-t / (.006 + .012 * size))
    out *= build[:, None]
    p = secs(pre)
    out = np.concatenate([np.zeros((p, 2)), out])[:n]
    if er > 0:
        for i in range(14):
            d = secs(pre * .5 + (.006 + r.random() ** 1.3 * .055) * size)
            g = er * 2.2 * (1 - i / 18) * r.choice([-1, 1])
            pan = r.uniform(0, 1)
            if d + 3 < n:
                out[d:d + 3, 0] += np.array([.25, .5, .25]) * g * np.sqrt(1 - pan)
                out[d:d + 3, 1] += np.array([.25, .5, .25]) * g * np.sqrt(pan)
    out = eq(out.astype(np.float32), ('hp', hp, 2), ('lp', bright, 1))
    if width != 1.0:
        out = ms(out, width)
    out *= np.minimum(1, (n - np.arange(n)) / (0.1 * n))[:, None] ** 1.0
    return (out / np.sqrt(np.sum(out ** 2) / 2)).astype(np.float32)


def convolve(x, ir):
    if x.ndim == 1:
        x = np.stack([x, x], 1)
    n = len(x)
    y = np.stack([signal.oaconvolve(x[:, c], ir[:, c])[:n] for c in range(2)], 1)
    return y.astype(np.float32)


@njit(cache=True, fastmath=True)
def _pingpong(x, dl, dr, fb, lpc, hpc):
    n = len(x)
    out = np.zeros((n, 2), np.float32)
    N = max(dl, dr) + 1
    bl = np.zeros(N, np.float32)
    br = np.zeros(N, np.float32)
    l1 = l2 = h1 = h2 = 0.0
    w = 0
    for i in range(n):
        a = bl[(w - dl) % N]
        b = br[(w - dr) % N]
        out[i, 0] = a
        out[i, 1] = b
        l1 += lpc * (b - l1)
        l2 += lpc * (a - l2)
        h1 += hpc * (l1 - h1)
        h2 += hpc * (l2 - h2)
        bl[w] = 0.5 * (x[i, 0] + x[i, 1]) + (l1 - h1) * fb
        br[w] = (l2 - h2) * 1.0
        w = (w + 1) % N
    return out


def pingpong(x, time, fb=.45, lp=5000, hp=300):
    """Left tap first, then right. Feedback is filtered."""
    d = secs(time)
    y = _pingpong(np.ascontiguousarray(x, np.float32), d, d, fb, 1 - np.exp(-TAU * lp / SR), 1 - np.exp(-TAU * hp / SR))
    return y


@njit(cache=True, fastmath=True)
def _moddelay(x, dly):
    n = len(x)
    out = np.empty(n, np.float32)
    for i in range(n):
        p = i - dly[i]
        j = int(np.floor(p))
        f = p - j
        if j < 1 or j + 2 >= n:
            out[i] = 0.0 if j < 0 else x[min(j, n - 1)]
            continue
        a = x[j - 1]; b = x[j]; c = x[j + 1]; d = x[j + 2]
        out[i] = b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)))
    return out


def chorus(x, rate=.6, depth=.0025, base=.012, mix=.5, voices=2, phase=None, seed=3):
    """rate in Hz, or pass phase (cycles array) to lock the LFO to the loop."""
    if x.ndim == 1:
        x = np.stack([x, x], 1)
    n = len(x)
    ph = np.arange(n) / SR * rate if phase is None else phase
    out = np.zeros_like(x)
    for c in range(2):
        for v in range(voices):
            o = v / voices + c * .25
            d = (base * (1 + .37 * v) + depth * np.sin(TAU * (ph * (1 if v % 2 == 0 else 1) + o))) * SR
            out[:, c] += _moddelay(np.ascontiguousarray(x[:, c]), d)
    out /= np.sqrt(voices)
    return (x * (1 - mix * .5) + out * mix).astype(np.float32)


def phaser(x, phase, lo=300, hi=2400, stages=4, fb=0.0, mix=.5):
    if x.ndim == 1:
        x = np.stack([x, x], 1)
    out = np.empty_like(x)
    for c in range(2):
        m = .5 + .5 * np.sin(TAU * (phase + c * .2))
        fc = lo * (hi / lo) ** m
        y = x[:, c]
        for s in range(stages):
            y = svf(y, fc * (1 + .35 * s), .6, 'ap')
        out[:, c] = y
    return (x * (1 - mix) + out * mix).astype(np.float32)


# ───────────────────────── stereo ─────────────────────────

def pan(x, p=0.0):
    a = (p + 1) * np.pi / 4
    if x.ndim == 1:
        return np.stack([x * float(np.cos(a)), x * float(np.sin(a))], 1) * np.float32(1.0)
    if p == 0:
        return x
    return (x * np.array([np.cos(a), np.sin(a)], np.float32) * np.float32(np.sqrt(2))).astype(np.float32)


def ms(x, width):
    m = (x[:, 0] + x[:, 1]) * .5
    s = (x[:, 0] - x[:, 1]) * .5 * width
    return np.stack([m + s, m - s], 1).astype(np.float32)


def mono_lows(x, fc=130):
    m = (x[:, 0] + x[:, 1]) * .5
    s = (x[:, 0] - x[:, 1]) * .5
    s = eq(s, ('hp', fc, 2))
    return np.stack([m + s, m - s], 1).astype(np.float32)


def st(x):
    return x if x.ndim == 2 else np.stack([x, x], 1)


def fade(x, a=.001, r=.005):
    n = len(x)
    i, j = min(secs(a), n), min(secs(r), n)
    e = np.ones(n, np.float32)
    if i:
        e[:i] *= np.linspace(0, 1, i)
    if j:
        e[-j:] *= np.linspace(1, 0, j)
    return x * (e[:, None] if x.ndim == 2 else e)


# ───────────────────────── loudness ─────────────────────────

_K1 = np.array([[1.53512485958697, -2.69169618940638, 1.19839281085285, 1.0, -1.69065929318241, 0.73248077421585]])
_K2 = np.array([[1.0, -2.0, 1.0, 1.0, -1.99004745483398, 0.99007225036621]])


def lufs_blocks(x, win=.4, hop=.1):
    x = st(x)
    k = signal.sosfilt(np.concatenate([_K1, _K2]), x, axis=0)
    p = np.concatenate([[0], np.cumsum(np.sum(k ** 2, axis=1))])
    w, h = secs(win), secs(hop)
    if len(x) < w:
        return np.array([-0.691 + 10 * np.log10(max(p[-1] / max(len(x), 1), 1e-12))])
    i = np.arange(0, len(x) - w + 1, h)
    return -0.691 + 10 * np.log10(np.maximum((p[i + w] - p[i]) / w, 1e-12))


def lufs(x):
    b = lufs_blocks(x)
    b = b[b > -70]
    if len(b) == 0:
        return -120.0
    e = lambda v: 10 * np.log10(np.mean(10 ** (v / 10)))
    g = b[b > e(b) - 10]
    return float(e(g))


def true_peak_db(x):
    return float(20 * np.log10(max(true_peak_env(st(x)).max(), 1e-9)))


# ───────────────────────── io ─────────────────────────

def save_wav(path, x, bits=24):
    x = st(np.asarray(x))
    import wave
    y = np.clip(x, -1, 1 - 1e-7)
    if bits == 16:
        d = (y * 32767 + (np.random.default_rng(1).random(y.shape) - np.random.default_rng(2).random(y.shape))).round().astype('<i2').tobytes()
    else:
        i = (y * 8388607).round().astype('<i4')
        d = i.reshape(-1).view(np.uint8).reshape(-1, 4)[:, :3].tobytes()
    with wave.open(str(path), 'wb') as w:
        w.setnchannels(2)
        w.setsampwidth(bits // 8)
        w.setframerate(SR)
        w.writeframes(d)


def load_audio(path):
    import subprocess
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).copy()
