"""Measure captures from the browser: loudness over time, true peak, clicks, silence. check_cap.py file.f32 [...]"""
import sys
import numpy as np
from dsp import *
for p in sys.argv[1:]:
    x = np.fromfile(p, np.float32).reshape(-1, 2)
    m = lufs_blocks(x, .4, .1)
    # clicks: isolated jumps far above the local high-frequency level
    d = np.abs(np.diff(eq(x.mean(1), ('hp', 9000, 4))))
    loc = np.sqrt(np.convolve(d ** 2, np.ones(4801) / 4801, 'same')) + 1e-4
    k = np.nonzero(d > 18 * loc)[0]
    ev = [k[0]] if len(k) else []
    for i in k:
        if i - ev[-1] > 2400:
            ev.append(i)
    print(p.split('/')[-1], f'{len(x) / SR:.1f} s  LUFS {lufs(x):.1f}  TP {true_peak_db(x):.2f}  sample peak {20 * np.log10(np.abs(x).max() + 1e-9):.2f}  corr {np.corrcoef(x.T)[0, 1]:.2f}')
    print('   per 2 s:', ' '.join(f'{v:.0f}' for v in m[::20]))
    print('   possible clicks at', [round(float(i) / SR, 2) for i in ev[:20]])
