"""Draws melodies against the harmony: pianoroll.py cue [cue ...]"""
import importlib, sys
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from song import WORK
import song
for c in sys.argv[1:]:
    S = importlib.import_module(f'cue_{c}').S
    rows = 3
    fig, ax = plt.subplots(rows, 1, figsize=(19, 12))
    per = S.bars / rows
    for r, a in enumerate(ax):
        x0, x1 = r * per, (r + 1) * per
        cols = plt.cm.tab10.colors
        names = sorted({m[0] for m in S.melodies})
        ks = sorted(S.chords)
        for i, k in enumerate(ks):
            e = ks[i + 1] if i + 1 < len(ks) else S.bars
            for p in range(48, 100):
                if p % 12 in S.chords[k].pcs:
                    a.fill_between([k, e], p - .5, p + .5, color='0.9' if p % 12 != S.chords[k].root else '0.78', lw=0)
            if x0 <= k < x1:
                a.text(k + .04, 97.2, S.chords[k].name, fontsize=7)
        for who, b, ln, m in S.melodies:
            a.plot([b, b + ln * .95], [m, m], lw=4, color=cols[names.index(who) % 10], solid_capstyle='butt')
        a.set_xlim(x0, x1); a.set_ylim(56, 99); a.set_xticks(np.arange(np.ceil(x0), x1 + .01)); a.grid(axis='x', alpha=.4)
    plt.tight_layout(); plt.savefig(WORK / f'roll_{c}.png', dpi=62); plt.close()
