"""Spectrogram sheets of raw renders: plot_raw.py out.png file [file ...]"""
import sys
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from scipy import signal
from dsp import *
from analyze import ltas, aligned

def load(p):
    return np.fromfile(p, np.float32).reshape(-1, 2) if p.endswith('.f32') else load_audio(p)
fs = sys.argv[2:]
c = 1 if len(fs) < 3 else 2
r = (len(fs) + c - 1) // c
fig, ax = plt.subplots(r, c, figsize=(18, 3.6 * r + 1), squeeze=False)
for a, p in zip(ax.flat, fs):
    x = load(p)
    f, t, S = signal.spectrogram(x.mean(1), SR, nperseg=4096, noverlap=4096 - 480)
    fl = np.geomspace(30, 18000, 360)
    I = np.stack([np.interp(fl, f, S[:, i]) for i in range(S.shape[1])], 1)
    D = 10 * np.log10(I * fl[:, None] / 1000 + 1e-13)
    top = np.percentile(D, 99.7)
    a.pcolormesh(t, fl, D, vmin=top - 60, vmax=top, cmap='magma', shading='nearest'); a.set_yscale('log')
    a.set_title(f'{p.split("/")[-1]}  {lufs(x):.1f} LUFS  TP {true_peak_db(x):.1f}', fontsize=9)
    m = lufs_blocks(x, .4, .25)
    print(p.split('/')[-1], f'LUFS {lufs(x):.1f} TP {true_peak_db(x):.1f} momentary', ' '.join(f'{v:.0f}' for v in m[::4]), 'finite', np.isfinite(x).all())
plt.tight_layout(); plt.savefig(sys.argv[1], dpi=62)
