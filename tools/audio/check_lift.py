"""Wrap of the final-lap loops (from check_lift.mjs) against the master, resampled a semitone up."""
import json
from fractions import Fraction
from scipy import signal
from dsp import *
from song import WORK
R = 48000 / 45306
for c, k in (('meridian', 'C1'), ('shinkai', 'neuro'), ('perihelion', 'drop'), ('boreal', 'peak1')):
    y = np.fromfile(WORK / f'cap/lift_{c}.wrap.f32', np.float32).reshape(-1, 2); m = json.loads((WORK / f'{c}.json').read_text()); x = np.load(WORK / f'{c}_full.npy'); bar = m['barSec']
    f = Fraction(45306, 48000)
    def ref(song, sec): a = secs(song - .5); return signal.resample_poly(x[a:a + secs(sec * R + 1)], f.numerator, f.denominator, axis=0)[int(round(.5 / R * SR)):][:secs(sec)]
    A, B = ref((m['intro'] + m['bars']) * bar - 2 * R, 1.9), ref(dict(m['sections'])[k] * bar, 2.0)
    def cmp(u, v):
        v = v[:len(u)]; u = u[:len(v)]; s = signal.correlate(u[:, 0], v[:, 0], 'full', method='fft'); lag = int(np.argmax(s)) - len(v) + 1; w = np.roll(v, lag, 0); e = slice(200, -200)
        return lag, 20 * np.log10(np.sqrt(np.mean((u[e] - w[e]) ** 2)) / np.sqrt(np.mean(w[e] ** 2)))
    la, ea = cmp(y[:secs(1.9)], A); lb, eb = cmp(y[secs(2):], B); d = np.abs(np.diff(y.mean(1))); i = secs(2)
    print(f'{c:11s} before the wrap: lag {la} error {ea:.0f} dB | after: lag {lb} error {eb:.0f} dB | step at the wrap {d[i - 3:i + 3].max():.3f}, 99.9 pct {np.percentile(d, 99.9):.3f}')
