"""Measurement desk: python analyze.py <cue> [stem]. Writes shots/audio/<cue>.png and prints a table."""
import json, sys
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from scipy import signal
from song import WORK
from dsp import *

BANDS = np.array([31.5, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300, 8000, 10000, 12500, 16000, 20000])
TARGET = np.array([-12, -6, -1, 0, 0, -1, -2, -3.5, -4.5, -5.5, -6.5, -7, -7.5, -8, -8.5, -9, -9.5, -10, -10.5, -11, -11.5, -12.5, -13.5, -14.5, -15.5, -17, -19, -24, -34.])


def ltas(x):
    f, p = signal.welch(x, SR, nperseg=16384, axis=0)
    p = p.sum(axis=1)
    out = [np.sum(p[(f >= b * 2 ** (-1 / 6)) & (f < b * 2 ** (1 / 6))]) for b in BANDS]
    return 10 * np.log10(np.array(out) + 1e-15)


def aligned(l):
    k = (BANDS >= 100) & (BANDS <= 8000)
    return l - np.mean(l[k] - TARGET[k])


def corr_bands(x):
    r = []
    for lo, hi in ((20, 120), (120, 500), (500, 2000), (2000, 8000), (8000, 18000)):
        y = signal.sosfilt(signal.butter(3, (lo, hi), 'bp', fs=SR, output='sos'), x, axis=0)
        r.append(float(np.sum(y[:, 0] * y[:, 1]) / (np.sqrt(np.sum(y[:, 0] ** 2) * np.sum(y[:, 1] ** 2)) + 1e-12)))
    return r


def onset_grid(x, meta):
    """Phase of percussive onsets against the 16th grid, in ms (median, spread)."""
    m = eq(x.mean(1), ('hp', 40, 2))
    hop = 48
    e = np.sqrt(np.convolve(m ** 2, np.ones(192) / 192, 'same')[::hop] + 1e-9)
    d = np.maximum(0, np.diff(np.log(e)))
    pk, _ = signal.find_peaks(d, height=np.percentile(d, 97), distance=40)
    st_ = meta['barSec'] / 16
    t = pk * hop / SR
    ph = (t / st_ + .5) % 1 - .5
    k = np.abs(ph) < .3
    return np.median(ph[k]) * st_ * 1000, np.std(ph[k]) * st_ * 1000, len(pk)


def run(name, stem=None):
    meta = json.loads((WORK / f'{name}.json').read_text())
    x = np.load(WORK / f'{name}_full.npy') if not stem else load_audio(WORK / f'{name}.{stem}.wav')
    fig, ax = plt.subplots(3, 1, figsize=(17, 13), gridspec_kw=dict(height_ratios=[3, 1.2, 1.7]))
    f, t, S = signal.spectrogram(x.mean(1), SR, nperseg=8192, noverlap=8192 - 2400, scaling='spectrum')
    fl = np.geomspace(30, 19000, 420)
    I = np.stack([np.interp(fl, f, S[:, i]) for i in range(S.shape[1])], 1)
    D = 10 * np.log10(I * fl[:, None] / 1000 + 1e-14)
    top = np.percentile(D, 99.8)
    ax[0].pcolormesh(t / meta['barSec'], fl, D, vmin=top - 65, vmax=top, cmap='magma', shading='nearest')
    ax[0].set_yscale('log')
    for n, b in meta['sections']:
        ax[0].axvline(b, color='c', lw=.8)
        ax[0].text(b + .1, 15000, n, color='w', fontsize=10)
        ax[1].axvline(b, color='c', lw=.8)
    ax[0].set_ylabel('Hz'); ax[0].set_xlabel('bar')
    s = lufs_blocks(x, 3.0, .25)
    m = lufs_blocks(x, .4, .1)
    ax[1].plot((np.arange(len(m)) * .1 + .2) / meta['barSec'], m, lw=.5, color='gray')
    ax[1].plot((np.arange(len(s)) * .25 + 1.5) / meta['barSec'], s, lw=1.8)
    ax[1].set_ylim(-32, -6); ax[1].grid(alpha=.3); ax[1].set_xlim(0, len(x) / SR / meta['barSec']); ax[0].set_xlim(0, len(x) / SR / meta['barSec'])
    l = aligned(ltas(x))
    ax[2].semilogx(BANDS, l, 'o-', label='mix')
    ax[2].semilogx(BANDS, TARGET, 'k--', label='target')
    ax[2].fill_between(BANDS, TARGET - 4, TARGET + 4, alpha=.12)
    if not stem:
        for sn in meta['stems']:
            y = load_audio(WORK / f'{name}.{sn}.wav')
            k = (BANDS >= 100) & (BANDS <= 8000)
            ax[2].semilogx(BANDS, ltas(y) - np.mean(ltas(x)[k] - TARGET[k]), lw=.9, label=sn)
    ax[2].legend(); ax[2].grid(alpha=.3, which='both'); ax[2].set_ylim(-45, 6); ax[2].set_xticks(BANDS[::2], [f'{b:g}' for b in BANDS[::2]])
    plt.tight_layout()
    plt.savefig(WORK / f'{name}{"." + stem if stem else ""}.png', dpi=72)
    plt.close()
    dv = l - TARGET
    print(f'{name} {stem or "full"}: LUFS {lufs(x):.1f} TP {true_peak_db(x):.2f}  LRA~{np.percentile(s, 95) - np.percentile(s, 10):.1f}  crest {20 * np.log10(np.abs(x).max() / np.sqrt(np.mean(x ** 2))):.1f}')
    print('  corr sub/low/mid/hi/air ' + ' '.join(f'{c:.2f}' for c in corr_bands(x)) + '   onset vs grid %.1f ms ± %.1f (%d)' % onset_grid(x, meta))
    print('  deviation from target: ' + ' '.join(f'{b:g}:{d:+.0f}' for b, d in zip(BANDS, dv)))
    dc = np.mean(x, axis=0)
    if np.abs(dc).max() > 1e-3:
        print('  DC', dc)


if __name__ == '__main__':
    run(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else None)
