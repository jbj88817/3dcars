"""Tonal dominance of each engine: strongest partial against everything else, while pulling and while cruising."""
import numpy as np
from dsp import *
from song import WORK
for p in range(8):
    x = np.fromfile(WORK / f'engine{p}.f32', np.float32).reshape(-1, 2)
    r = [f'engine{p} LUFS {lufs(x[SR:15 * SR]):5.1f} TP {true_peak_db(x):5.1f}']
    for nm, a, b in (('pull', 6.5, 8.5), ('cruise', 13, 15.3)):
        y = x[int(a * SR):int(b * SR)].mean(1); n = 16384
        S = np.mean([np.abs(np.fft.rfft(y[i:i + n] * np.hanning(n))) ** 2 for i in range(0, len(y) - n, n // 2)], 0); f = np.fft.rfftfreq(n, 1 / SR)
        k = f > 150; j = np.argmax(S * k); w = np.abs(f - f[j]) < 14
        r.append(f'{nm}: loudest partial {f[j]:5.0f} Hz at {10 * np.log10(S[w].sum() / S[k & ~w].sum()):+5.1f} dB re rest above 150 Hz, 2-6 kHz share {10 * np.log10(S[(f > 2000) & (f < 6000)].sum() / S[k].sum()):+.0f} dB')
    print(' | '.join(r))
