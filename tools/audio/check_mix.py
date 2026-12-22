"""Is the music heard in the real race? check_mix.py app_meridian [...]   Needs capture_app.mjs output and shots/audio/<cue>_tune.npy.
For every 100 ms of racing: third-octave power of the tune (weighted with the stem gains and ducking the game used) against the player's engine bus and against all effects."""
import json, sys
from scipy import signal
from dsp import *
from song import WORK
C = 2 ** (np.arange(-7, 10) / 3) * 1000                   # 200 Hz .. 8 kHz
VOL = lambda v: v ** 1.2
WORLD, MUSIC = VOL(.9) * 1.25, VOL(.7) * 1.45             # default sliders, as in mixer.ts
HOP, WIN = 4800, 8192
def bands(x):
    f, _, S = signal.stft(x, SR, nperseg=WIN, noverlap=WIN - HOP, boundary=None, padded=False); P = np.abs(S) ** 2
    return np.stack([P[(f >= c / 2 ** (1 / 6)) & (f < c * 2 ** (1 / 6))].sum(0) for c in C])
dbp = lambda a: 10 * np.log10(np.maximum(a, 1e-14))
def go(n):
    L = json.loads((WORK / f'cap/{n}.json').read_text()); b = np.fromfile(WORK / f'cap/{n}.bus.f32', np.float32).reshape(-1, 4) * np.array([1, WORLD, WORLD, WORLD], np.float32)
    F = np.array([f[:9] for f in L['frames']], float); F[:, 0] -= L['t0']; cue = L['cue'] if (WORK / f"{L['cue']}_tune.npy").exists() else L['track']; T = np.load(WORK / f'{cue}_tune.npy')
    B = [bands(b[:, k]) for k in range(4)]; t = (np.arange(B[0].shape[1]) * HOP + WIN / 2) / SR; TB = [bands(x) for x in T]
    ev = lambda k, mine=True: [e[0] - L['t0'] for e in L['events'] if e[1] == k and (not mine or e[4] == 1)]
    t_go, t_end = ev('go', False)[0], (ev('finish') or [t[-1]])[0]
    ip = lambda k: np.interp(t, F[:, 0], F[:, k])
    song = F[np.clip(np.searchsorted(F[:, 0], t), 0, len(F) - 1), 1]; duck = ip(2); lift = ip(8) > .5; g = [np.where(lift, 1, ip(3 + k)) for k in range(3)]
    i = np.clip(((song * SR - WIN / 2) / HOP).round().astype(int), 0, TB[0].shape[1] - 1)
    tune = sum(TB[k][:, i] * g[k] ** 2 for k in range(3)) * (MUSIC * duck) ** 2
    live = (t > t_go + 3) & (t < t_end); lv = tune.sum(0); on = live & (lv > np.percentile(lv[live], 95) / 100)
    eng, sfx = B[1], B[1] + B[2] + B[3]; r = lambda a, q=None: dbp(a) - dbp(q)
    a, z = secs(t_go + 3), secs(t_end); lu = [lufs(np.repeat(b[a:z, k:k + 1], 2, 1)) for k in range(4)]
    print(f'{n}: {t_end - t_go:.0f} s of racing | loudness music {lu[0]:.1f}, engines {lu[1]:.1f}, foley {lu[2]:.1f}, effects {lu[3]:.1f} LUFS (before master)')
    mus = B[0]; w = slice(1, 15)
    print(f'   music over engines in 250 Hz-5 kHz: median {np.median((dbp(mus[w].sum(0)) - dbp(eng[w].sum(0)))[live]):+.1f} dB; over all effects {np.median((dbp(mus[w].sum(0)) - dbp(sfx[w].sum(0)))[live]):+.1f} dB, worst tenth {np.percentile((dbp(mus[w].sum(0)) - dbp(sfx[w].sum(0)))[live], 10):+.1f} dB')
    for nm, q in (('engines', eng), ('all effects', sfx)):
        s = np.sort(r(tune, q)[w][:, on], axis=0); print(f'   tune against {nm:11s}: best band median {np.median(s[-1]):+.1f} dB, third best {np.median(s[-3]):+.1f}; clear (3 bands above 0 dB) {np.mean(s[-3] > 0):.0%} of the time, lost (no band above -4 dB) {np.mean(s[-1] < -4):.0%}')
    d = np.median(r(tune, eng)[:, on], axis=1); print('   tune minus engines by band: ' + ' '.join(f'{c:.0f}:{v:+.0f}' for c, v in zip(C, d)))
    for k in ('boost', 'explode', 'hit', 'nearMiss', 'itemUse'):
        E = [x for x in ev(k, k != 'explode') if t_go + 3 < x < t_end]
        if not E: continue
        m = np.array([[np.interp(x + o, t, dbp(mus[w].sum(0)) - dbp(sfx[w].sum(0))) for o in np.arange(-.5, 3.01, .1)] for x in E]); av = np.median(m, 0)
        print(f'   {k:8s} x{len(E):3d}: music minus effects before {av[0]:+.1f}, at the hit {av[5:9].min():+.1f}, after 1 s {av[15]:+.1f}, after 2 s {av[25]:+.1f} dB')
for n in sys.argv[1:]: go(n)
