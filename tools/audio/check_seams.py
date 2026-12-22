"""Compare the browser's looped output with the studio master and look for a step at the seam."""
import json
import numpy as np
from song import WORK
from dsp import *
for c in ('meridian', 'shinkai', 'perihelion', 'boreal', 'title', 'garage', 'results', 'podium'):
    x = np.fromfile(WORK / f'cap/seam_{c}.f32', np.float32).reshape(-1, 2)
    m = json.loads((WORK / f'{c}.json').read_text())
    ref = np.load(WORK / f'{c}_full.npy')
    e, s, L = int(round(m['loopEnd'] * SR)), int(round(m['loopStart'] * SR)), int(round((m['loopEnd'] - m['loopStart']) * SR))
    want = np.concatenate([ref[e - 2 * SR:e], ref[s:s + 2 * SR]])
    # alignment by cross-correlation
    a, b = want[SR:3 * SR].mean(1), x[SR:3 * SR].mean(1)
    n = 1 << 18
    cc = np.fft.irfft(np.fft.rfft(b, n) * np.conj(np.fft.rfft(a, n)), n); k = int(np.argmax(cc)); k = k - n if k > n // 2 else k
    y = np.roll(x, -k, 0)
    err = 10 * np.log10(np.mean((y[SR:3 * SR] - want[SR:3 * SR]) ** 2) / np.mean(want[SR:3 * SR] ** 2))
    q = 2 * SR + 0
    d = np.abs(np.diff(x.mean(1), 2)); local = np.percentile(d[q - 4800:q + 4800], 99.5)
    e1, e2 = (lufs(x[q - int(.4 * SR):q]), lufs(x[q:q + int(.4 * SR)]))
    print(f'{c:11s} shift {k:+d} samples, codec error {err:.1f} dB, second difference at seam {d[q - 40:q + 40].max():.4f} vs local 99.5th pct {local:.4f}, loudness before/after {e1:.1f}/{e2:.1f}')
