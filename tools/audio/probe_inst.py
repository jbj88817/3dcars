"""Quick table of each instrument: peak, loudness, centroid, tuning of the fundamental."""
import time, numpy as np
from inst import *
def f0_of(x, guess):
    m = st(x).mean(1); a = m[int(.05*SR):int(.05*SR)+32768]
    if len(a) < 8192: a = m
    w = a*np.hanning(len(a)); S = np.abs(np.fft.rfft(w, 1<<18)); f = np.fft.rfftfreq(1<<18, 1/SR)
    k = (f>guess*.94)&(f<guess*1.06); i = np.argmax(S*k); return f[i]
L = [('kick', lambda: kick(), None), ('snare', lambda: snare(), None), ('clap', lambda: clap(), None), ('hat', lambda: hat(), None),
 ('ohat', lambda: hat(.12), None), ('crash', lambda: cymbal('crash'), None), ('ride', lambda: cymbal('ride'), None), ('shaker', lambda: shaker(), None), ('tamb', lambda: tamb(), None),
 ('koto72', lambda: koto(72), 72), ('koto53', lambda: koto(53), 53), ('koto84', lambda: koto(84), 84), ('gtr', lambda: funk_gtr([66,69,74]), 66), ('ep', lambda: epiano(62,1), 62), ('piano', lambda: piano(62,1.5), 62), ('piano45', lambda: piano(45,1.5), 45),
 ('bell', lambda: bell(74), 74), ('vibes', lambda: vibes(74), 74), ('fbass', lambda: funk_bass(31,.4), 31), ('sbass', lambda: saw_bass(31,.4), 31), ('reese', lambda: reese(41,1.), 41), ('neuro', lambda: neuro(41,.5), 41),
 ('stab', lambda: stab([62,66,69],.5), 62), ('pluck', lambda: pluck(74,.4), 74), ('ssaw', lambda: ssaw(74,1.), 74), ('pad', lambda: pad([50,57,62,66],2.), 50), ('strings', lambda: strings(74,1.5), 74),
 ('choir', lambda: choir(62,2.), 62), ('talk', lambda: talk_lead(74,.8), 74), ('soft', lambda: soft_lead(74,.8), 74), ('riser', lambda: riser(2.), None), ('boom', lambda: boom(), None)]
for nme, fn, m in L:
    fn(); t = time.time(); x = fn(); dt = time.time()-t
    y = st(x); S = np.abs(np.fft.rfft(y.mean(1)))**2; f = np.fft.rfftfreq(len(y), 1/SR)
    tune = '' if m is None else '%+.1f c' % (1200*np.log2(f0_of(x, float(mtof(m)))/float(mtof(m))))
    bad = '' if np.isfinite(y).all() else 'NONFINITE'
    cor = np.corrcoef(y[:,0], y[:,1])[0,1]
    print(f'{nme:8s} {len(y)/SR:5.2f}s peak {np.abs(y).max():5.2f} lufs {lufs(y):6.1f} centroid {np.sum(S*f)/np.sum(S):7.0f} corr {cor:5.2f} {tune:9s} {dt*1000:6.0f} ms end {np.abs(y[-1]).max():.4f} {bad}')
