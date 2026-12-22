"""Finds single-sample discontinuities in an in-game capture and names the bus and the sound start they belong to: trace_clicks.py app_boreal [...]"""
import json, sys
from dsp import *
from song import WORK
BUS = ('music', 'engines', 'foley', 'shots')
def hits(x, k=18):
    d = np.abs(np.diff(eq(x, ('hp', 9000, 4)))); loc = np.sqrt(np.convolve(d ** 2, np.ones(4801) / 4801, 'same')) + 1e-4
    out = []
    for i in np.nonzero(d > k * loc)[0]:
        if not out or i - out[-1][0] > 480: out.append([int(i), float(d[i] / loc[i])])
        elif d[i] / loc[i] > out[-1][1]: out[-1] = [int(i), float(d[i] / loc[i])]
    return out
for n in sys.argv[1:]:
    L = json.loads((WORK / f'cap/{n}.json').read_text()); x = np.fromfile(WORK / f'cap/{n}.f32', np.float32).reshape(-1, 2).mean(1); b = np.fromfile(WORK / f'cap/{n}.bus.f32', np.float32).reshape(-1, 4)
    H = hits(x); print(f'{n}: {len(x) / SR:.1f} s, {len(H)} flagged in the master, recorder gaps {len(L["lost"])}')
    for i, r in H:
        t = i / SR + L['t0']; steps = []
        for k in range(4):
            w = b[max(0, i - 700):i + 700, k].astype(float); d2 = np.abs(np.diff(w, 2)); j = int(np.argmax(d2)); steps.append((d2[j] / (np.percentile(d2, 98) + 1e-5), abs(np.diff(w)[j]), BUS[k]))
        near = [f'{s[1]}@{(s[0] - t) * 1000:+.0f}ms' for s in L['shots'] if -60 < (s[0] - t) * 1000 < 12]; ev = [f'{e[1]}:{e[3]}' for e in L['events'] if abs(e[0] - t) < .06][:4]
        ff = any(a - .1 < t < z + .1 for a, z in L['advance'])
        print(f'  {i / SR:8.3f}s x{r:.0f} ' + ' '.join(f'{s[2]} step {s[1]:.3f} (x{s[0]:.0f})' for s in sorted(steps, reverse=True)[:2]) + f' | starts {near} events {ev} {"FAST-FORWARD" if ff else "live"}')
