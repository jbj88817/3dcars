"""Audio-side harmony check: chroma of every bar against the written chord, and against all 24 triads."""
import json, sys
import numpy as np
from scipy import signal
from song import WORK
from dsp import *

def run(name):
    meta = json.loads((WORK / f'{name}.json').read_text())
    x = np.load(WORK / f'{name}_full.npy').mean(1)
    f, t, S = signal.stft(x, SR, nperseg=16384, noverlap=16384 - 4800)
    P = np.abs(S) ** 2
    k = (f > 55) & (f < 1800)
    m = 69 + 12 * np.log2(np.maximum(f[k], 1) / 440)
    pc = np.round(m).astype(int) % 12
    tight = np.abs(m - np.round(m)) < .3
    C = np.stack([np.sum((P[k] * f[k][:, None] ** .6)[(pc == i) & tight], axis=0) for i in range(12)])
    b = t / meta['barSec']
    good, tot, share = 0, 0, []
    ch = meta['chords']
    for i, (s, nm, root, pcs) in enumerate(ch):
        e = ch[i + 1][0] if i + 1 < len(ch) else meta['intro'] + meta['bars']
        q = (b > s + .12 * (e - s)) & (b < e - .05)
        if not q.any():
            continue
        c = C[:, q].mean(1); c /= c.sum()
        share.append(c[pcs].sum())
        others = [np.sum(c[[(p + r) % 12 for p in pcs]]) for r in range(12)]
        tot += 1; good += int(np.argmax(others) == 0)
        if np.argmax(others) != 0 and c[pcs].sum() < .6:
            print(f'   {name} bar {s} {nm}: chord tones carry {c[pcs].sum():.2f}')
    print(f'{name}: written chord is the best transposition in {good}/{tot} spans; chord tones carry {np.mean(share):.0%} of pitched energy')
for n in sys.argv[1:]:
    run(n)
