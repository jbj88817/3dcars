"""AFTERGLOW GP offline studio: harmony, sequencing, mixing, mastering, delivery."""
import json, re, sys, time
from pathlib import Path
import numpy as np
from dsp import *

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'public/assets/audio'
WORK = ROOT / 'shots/audio'           # git-ignored scratch: wavs, plots
WORK.mkdir(parents=True, exist_ok=True)
OUT.mkdir(parents=True, exist_ok=True)

PC = {'C': 0, 'C#': 1, 'Db': 1, 'D': 2, 'D#': 3, 'Eb': 3, 'E': 4, 'Fb': 4, 'F': 5, 'F#': 6, 'Gb': 6, 'G': 7, 'G#': 8, 'Ab': 8, 'A': 9, 'A#': 10, 'Bb': 10, 'B': 11, 'Cb': 11}
QUAL = {
    '': (0, 4, 7), 'm': (0, 3, 7), '5': (0, 7), 'maj7': (0, 4, 7, 11), 'maj9': (0, 4, 7, 11, 2), 'maj7#11': (0, 4, 7, 11, 6), '6': (0, 4, 7, 9), '69': (0, 4, 7, 9, 2),
    '7': (0, 4, 7, 10), '9': (0, 4, 7, 10, 2), '13': (0, 4, 10, 2, 9), '7#9': (0, 4, 7, 10, 3), '7b9': (0, 4, 7, 10, 1), '7#5': (0, 4, 8, 10), '7b13': (0, 4, 10, 8), 'm7': (0, 3, 7, 10),
    'm9': (0, 3, 7, 10, 2), 'm11': (0, 3, 7, 10, 5), 'm6': (0, 3, 7, 9), 'mmaj7': (0, 3, 7, 11), 'm7b5': (0, 3, 6, 10), 'dim7': (0, 3, 6, 9), 'dim': (0, 3, 6), 'sus': (0, 5, 7), 'sus2': (0, 2, 7), '7sus': (0, 5, 7, 10),
    '9sus': (0, 5, 7, 10, 2), '13sus': (0, 5, 10, 2, 9), 'add9': (0, 4, 7, 2), 'madd9': (0, 3, 7, 2), '7susb9': (0, 5, 7, 10, 1),
}


def note(s):
    m = re.fullmatch(r'([A-G][#b]?)(-?\d)', s)
    return PC[m[1]] + 12 * (int(m[2]) + 1)


class Chord:
    def __init__(self, name):
        self.name = name
        body, _, bass = name.partition('/')
        if name.endswith('/9') or body == '':
            body, bass = name, ''
        m = re.fullmatch(r'([A-G][#b]?)(.*)', body)
        self.root = PC[m[1]]
        self.iv = QUAL[m[2]]
        self.pcs = [(self.root + i) % 12 for i in self.iv]
        self.bass = PC[bass] if bass else self.root

    def bass_note(self, lo=28):
        return lo + (self.bass - lo) % 12

    def voicing(self, prev=None, lo=55, hi=76, n=4, rootless=False):
        """Closest smooth voicing inside [lo, hi]; avoids mud (no seconds below C4) and keeps guide tones."""
        pcs = list(dict.fromkeys(self.pcs))
        if rootless and len(pcs) > n:
            pcs = [p for p in pcs if p != self.root]
        if len(pcs) > n:  # drop the fifth first
            fifth = (self.root + 7) % 12
            pcs = [p for p in pcs if p != fifth] if fifth in pcs else pcs
            pcs = pcs[:n]
        best, bs = None, 1e9
        import itertools
        opts = [[m for m in range(lo, hi + 1) if m % 12 == p] for p in pcs]
        for combo in itertools.product(*opts):
            c = sorted(combo)
            if len(set(c)) < len(c):
                continue
            sp = c[-1] - c[0]
            cost = max(0, sp - 15) * 2 + max(0, 7 - sp)
            for a, b in zip(c, c[1:]):
                if b - a == 1:
                    cost += 2.5 + (4 if a < 60 else 0)
                if b - a == 2 and a < 57:
                    cost += 2
            cost += abs(np.mean(c) - (lo + hi) / 2) * .35
            if prev is not None:
                p = sorted(prev)
                k = min(len(p), len(c))
                cost += sum(abs(x - y) for x, y in zip(p[-k:], c[-k:])) * .55 + abs(p[-1] - c[-1]) * .4
            if cost < bs:
                best, bs = c, cost
        return best


VEL = {'X': 1.0, 'x': .85, 'o': .68, '-': .5, ',': .32, "'": .2}


def mel(text):
    """'A4:2 D5:2 ~F#5:6 _:2' → [(step, len, midi, vel, glide)]. ! accent, ? soft, ~ glide from the previous note. '|' is a bar check."""
    out, pos = [], 0
    prev = None
    for tok in text.split():
        if tok == '|':
            assert abs(pos % 16) < 1e-6, f'bar line at step {pos}: {text}'
            continue
        nm, ln = tok.split(':')
        ln = float(ln)
        gl = nm.startswith('~')
        nm = nm.lstrip('~')
        v = .78
        if nm.endswith('!'):
            v, nm = .98, nm[:-1]
        elif nm.endswith('?'):
            v, nm = .55, nm[:-1]
        if nm != '_':
            m = note(nm)
            out.append((pos, ln, m, v, prev if gl else None))
            prev = m
        pos += ln
    return out


class Track:
    def __init__(self, song, name, stem, level, sends=None, duck=0.0, chain=None, pan=0.0, width=1.0, mono_below=0, auto=None):
        self.song, self.name, self.stem, self.level = song, name, stem, level
        self.sends, self.duck, self.chain, self.pan, self.width, self.mono_below, self.auto = sends or {}, duck, chain, pan, width, mono_below, auto
        self.buf = np.zeros((song.T, 2), np.float32)
        self.onsets = []


class Song:
    def __init__(self, name, bpm, intro, loop, key, tail=3.2, swing=0.0, target=-13.0, once=False):
        self.name, self.bpm, self.key, self.swing, self.target = name, bpm, key, swing, target
        self.intro, self.loop, self.once = intro, loop, once
        self.bar = 240.0 / bpm
        self.st = self.bar / 16
        self.I = int(round(intro * self.bar * SR))
        self.L = int(round(loop * self.bar * SR))
        self.guard = secs(.25)
        self.D = secs(tail)
        self.T = self.I + self.L + self.D + self.guard
        self.bars = intro + loop
        self.tracks = {}
        self.kicks = []
        self.chords = {}       # bar (float) → Chord
        self.revs, self.dels = {}, {}
        self.cache = {}
        self.master_eq = [('hp', 24, 2)]
        self.melodies = []
        self.sections = []
        self.tune = {}
        self.solo = ()         # tracks that carry the tune: written out as they sit in the master, for the in-game masking check
        self.dyn = {}          # section → dB, the macro dynamics of the arrangement
        self.dips = []         # (from bar, to bar, dB): the held breath before a drop
        self.t0 = time.time()

    # ── timeline ──
    def pos(self, bar, step=0.0):
        """Absolute bar (intro included) + 16th step → samples, with 16th swing."""
        i = int(np.floor(step))
        fr = step - i
        s = step
        if self.swing and i % 2 == 1:
            s = i + fr * (1 - self.swing) + self.swing
        elif self.swing and fr:
            s = i + fr * (1 + self.swing)
        return int(round((bar * self.bar + s * self.st) * SR))

    def curve(self, points, wrap=True):
        """Automation from [(bar, value)] on the absolute timeline; repeats with the loop."""
        p = np.array(points, float)
        t = np.arange(self.T) / SR / self.bar
        if wrap:
            t = np.where(t >= self.bars, t - self.loop, t)
        return np.interp(t, p[:, 0], p[:, 1]).astype(np.float32)

    def lfo(self, bars_per_cycle, ph=0.0):
        """Phase ramp locked to the loop (whole cycles per loop)."""
        cyc = max(1, round(self.loop / bars_per_cycle))
        return (np.arange(self.T) - self.I) / self.L * cyc + ph

    def track(self, name, stem='base', level=-20.0, **k):
        self.tracks[name] = Track(self, name, stem, level, **k)
        return self.tracks[name]

    def get(self, key, fn):
        if key not in self.cache:
            self.cache[key] = st(fn())
        return self.cache[key]

    def put(self, tr, bar, step, x, gain=1.0, pan_=0.0, late=0.0, human=0.0):
        """Mix a sound in. Anything that starts early in the loop is repeated after the loop end for the seam."""
        t = self.tracks[tr] if isinstance(tr, str) else tr
        p = self.pos(bar, step) + secs(late / 1000)
        if human:
            p += secs(rng((self.name, t.name, bar, round(step, 3))).normal(0, human / 1000))
        x = st(x)
        if pan_:
            x = pan(x, pan_)
        t.onsets.append(p)
        for q in ((p, p + self.L) if self.I - 200 <= p < self.I + self.D + self.guard and not self.once else (p,)):
            a, b = max(q, 0), min(q + len(x), self.T)
            if b > a:
                t.buf[a:b] += x[a - q:b - q] * np.float32(gain)

    def put_end(self, tr, bar, step, x, **k):
        """Place so that the sound ends at the given position (risers, reverse cymbals)."""
        n = len(x) / SR
        self.put(tr, 0, 0, x, late=(self.pos(bar, step) / SR - n) * 1000, **k)

    # ── harmony ──
    def set_chords(self, start, text, bars=1.0):
        """'Gmaj9 F#7 . Bm9' one symbol per `bars`; '.' holds; 'A;B' splits the slot."""
        b = start
        for tok in text.replace('|', ' ').split():
            parts = tok.split(';')
            for i, p in enumerate(parts):
                if p != '.':
                    self.chords[round(b + i * bars / len(parts), 4)] = Chord(p)
            b += bars
        return b

    def chord_at(self, bar):
        ks = [k for k in self.chords if k <= bar + 1e-6]
        return self.chords[max(ks)]

    def spans(self, a, b):
        """[(bar, length, chord)] inside [a, b)."""
        ks = sorted(k for k in self.chords if a - 1e-6 <= k < b - 1e-6)
        if not ks or ks[0] > a + 1e-6:
            ks = [a] + ks
        return [(k, (ks[i + 1] if i + 1 < len(ks) else b) - k, self.chord_at(k)) for i, k in enumerate(ks)]

    # ── drums ──
    def drums(self, tr, bars, patterns, fn, late=0.0, human=0.0, pan_=0.0, gain=1.0, rr=4, is_kick=False, vary=.05, tag=''):
        """patterns: list of 16-step strings cycled over `bars`. fn(vel, seed) → audio."""
        t = self.tracks[tr]
        for i, b in enumerate(bars):
            pat = patterns[i % len(patterns)].replace(' ', '').replace('|', '')
            step = 16 / len(pat)
            for s, c in enumerate(pat):
                if c == '.':
                    continue
                v = VEL[c]
                r = rng((self.name, tr, tag, b, s))
                k = int(r.integers(rr))
                vv = float(np.clip(v * (1 + r.normal(0, vary)), .08, 1.1))
                x = self.get((tr, tag, fn.__code__.co_code, fn.__code__.co_consts, k, round(v, 2)), lambda: fn(v, k))
                self.put(t, b, s * step, x, gain * vv, pan_, late, human)
                if is_kick:
                    self.kicks.append((self.pos(b, s * step), v))

    def line(self, tr, start, notes, fn, gain=1.0, gate=.96, tr_=0, human=0.0, late=0.0, pan_=0.0, register=None):
        """Play mel() data. fn(midi, seconds, vel, glide_from, k)."""
        for i, (s, ln, m, v, gl) in enumerate(notes):
            b, step = start + int(s // 16), s % 16
            dur = ln * self.st * gate
            x = fn(m + tr_, dur, v, None if gl is None else gl + tr_, i)
            self.put(tr, b, step, x, gain, pan_, late, human)
            if register:
                self.melodies.append((register, b + step / 16, ln / 16, m + tr_))

    # ── mix ──
    def reverb(self, name, **k):
        self.revs[name] = k

    def delay(self, name, steps, **k):
        self.dels[name] = (steps * self.st, k)

    def duck_curve(self, depth, rel=.26, shape=1.6):
        g = np.ones(self.T, np.float32)
        n = secs(rel)
        a = secs(.004)
        u = np.arange(n) / n
        base = np.concatenate([np.linspace(1, 0, a), u ** shape * (2 - u ** shape)])
        ks = [(p, v) for p, v in self.kicks]
        ks += [(p + self.L, v) for p, v in ks if self.I <= p < self.I + self.D + self.guard]
        for p, v in ks:
            q = max(0, p - a // 2)
            e = 1 - depth * min(1, v + .1) * (1 - base)
            m = min(len(e), self.T - q)
            if m > 0:
                g[q:q + m] = np.minimum(g[q:q + m], e[:m])
        return g

    def window_bands(self, x, w=6.0):
        """Band powers of a track in its own loudest window, for the masking report."""
        from analyze import ltas
        n = secs(w)
        e = np.concatenate([[0], np.cumsum(np.sum(x[::16] ** 2, axis=1))])
        k = n // 16
        i = int(np.argmax(e[k:] - e[:-k])) * 16 if len(e) > k else 0
        return i, 10 ** (ltas(x[i:i + n]) / 10)

    def mix(self, plot=True):
        stems = {}
        rs, ds = {}, {}
        ducks = {}
        rep = []
        for t in self.tracks.values():
            x = t.buf
            if not np.any(x):
                continue
            if t.chain:
                x = t.chain(x)
            if t.width != 1.0:
                x = ms(x, t.width)
            if t.mono_below:
                x = mono_lows(x, t.mono_below)
            if t.pan:
                x = pan(x, t.pan)
            lv = lufs(x)
            x = x * np.float32(db(t.level - lv))
            if t.auto is not None:
                x = x * t.auto[:, None]
            if t.duck:
                if t.duck not in ducks:
                    ducks[t.duck] = self.duck_curve(t.duck)
                x = x * ducks[t.duck][:, None]
            stems.setdefault(t.stem, np.zeros((self.T, 2), np.float32))
            stems[t.stem] += x
            if t.name in self.solo:
                self.tune[t.stem] = self.tune.get(t.stem, 0) + x
            for s, g in t.sends.items():
                d = rs if s in self.revs else ds
                assert s in self.revs or s in self.dels, s
                k = (t.stem, s)
                if k not in d:
                    d[k] = np.zeros((self.T, 2), np.float32)
                d[k] += x * np.float32(db(g))
            rep.append((t.name, t.stem, t.level, round(lufs(x), 1)) + self.window_bands(x))
            t.buf = None
        for (stem, s), x in ds.items():
            tm, k = self.dels[s]
            k = dict(k)
            rv = k.pop('rev', None)
            y = pingpong(eq(x, ('hp', 250, 2)), tm, **k)
            stems[stem] += y
            if rv:
                rk = (stem, rv[0])
                rs[rk] = rs.get(rk, np.zeros((self.T, 2), np.float32)) + y * np.float32(db(rv[1]))
        wet = self.duck_curve(.45, .3) if self.kicks else None
        for (stem, s), x in rs.items():
            y = convolve(x, make_ir(**self.revs[s]))
            if wet is not None:
                y = y * wet[:, None]
            stems[stem] += y
        return self.master(stems, rep)

    def match_eq(self, full, amount=.75, limit=3.5):
        """Broad, bounded tonal correction towards the target curve (what a mastering engineer does with a wide EQ)."""
        from analyze import ltas, aligned, TARGET, BANDS
        cs = np.array([45, 90, 180, 360, 720, 1450, 2900, 5800, 11500.])
        a = self.I
        g = np.zeros(len(cs))
        for it in range(3):
            x = eq(full[a:], *[('peak', c, v, .75) for c, v in zip(cs, g)]) if it else full[a:]
            d = TARGET - aligned(ltas(x))
            for i, c in enumerate(cs):
                w = np.exp(-(np.log2(BANDS / c) / .55) ** 2) * (BANDS < 15000) * (BANDS > 36)
                g[i] += amount * .6 * np.sum(w * d) / np.sum(w)
            g = np.clip(g, -limit, limit)
        self.match = [('peak', float(c), float(round(v, 2)), .75) for c, v in zip(cs, g)]
        return self.match

    def dyn_curve(self):
        r = .03
        p = []
        first = None
        for n, b in self.sections:
            v = self.dyn.get(n, 0)
            if b == self.intro:
                first = v
            if p:
                p.append((b - r, p[-1][1]))
            p.append((b, v))
        p += [(self.bars - r, p[-1][1]), (self.bars, first if first is not None else p[-1][1])]
        c = self.curve(p)
        t = np.arange(self.T) / SR / self.bar
        for a, b, v in self.dips:
            c = c + v * np.interp(t, [a - .02, a, b - .012, b], [0, 1, 1, 0])
        return db(c).astype(np.float32)

    def master(self, stems, rep):
        if self.dyn:
            d = self.dyn_curve()
            for k in stems:
                stems[k] = stems[k] * d[:, None]
        from analyze import ltas, BANDS
        raw = sum(stems.values())
        self.mask = {}
        for r in rep:
            p = 10 ** (ltas(raw[r[4]:r[4] + secs(6.0)]) / 10)
            snr = 10 * np.log10(r[5] / np.maximum(p - r[5], p * 1e-3))
            j = int(np.argmax(snr[2:-3])) + 2
            # how much of the 100 Hz .. 10 kHz range this part owns
            self.mask[r[0]] = (round(float(snr[j]), 1), int(BANDS[j]), int(np.sum(snr[4:-3] > -3)))
        del raw
        for k in stems:
            stems[k] = mono_lows(eq(stems[k], *self.master_eq, ('lp', 17500, 2)), 120)
        m = self.match_eq(sum(stems.values()))
        for k in stems:
            stems[k] = eq(stems[k], *m)
        full = sum(stems.values())
        pre = db(self.target - lufs(full))
        for it in range(4):
            x = full * np.float32(pre)
            # glue: slow, shallow, keyed from a high-passed copy so the kick does not pump everything
            g = compress(x, thr=-16, ratio=1.8, att=.025, rel=.18, knee=8, key=eq(x, ('hp', 110, 2)), ret_gain=True)
            y = x * g[:, None]
            c = clip_gain(y, -5.0, -1.6)
            y = y * c[:, None]
            l = limiter_gain(y, -1.35)
            G = np.float32(pre) * g * c * l
            y = full * G[:, None]
            lv = lufs(y)
            if abs(lv - self.target) < .1:
                break
            pre *= db(self.target - lv)
        out = {k: self.seam(v * G[:, None]) for k, v in stems.items()}
        if self.solo:
            v = self.dyn_curve()[:, None] if self.dyn else 1
            y = [eq(eq(self.tune[k] * v, *self.master_eq, ('lp', 17500, 2)), *m).mean(1) * G if k in self.tune else np.zeros(self.T) for k in ('base', 'drive', 'peak')]
            np.save(WORK / f'{self.name}_tune.npy', np.array(y, np.float32))
        self.gr = {'glue_db': float(20 * np.log10(np.percentile(g, 5))), 'clip_db': float(20 * np.log10(np.percentile(c, .1))), 'limit_db': float(20 * np.log10(np.percentile(l, 1)))}
        self.report(out, rep)
        return out

    def seam(self, x):
        """Make x periodic over exactly L samples around the loop points (40 ms correlated crossfade)."""
        if self.once:
            return x
        a = self.I + self.D
        b = a + self.L
        xf = secs(.04)
        w = np.linspace(0, 1, xf, dtype=np.float32)[:, None]
        e = float(20 * np.log10(np.sqrt(np.mean((x[b - xf:b] - x[a - xf:a]) ** 2)) + 1e-9))
        self.seam_err = max(getattr(self, 'seam_err', -200), e)
        x[b - xf:b] = x[b - xf:b] * (1 - w) + x[a - xf:a] * w
        m = len(x) - b
        x[b:] = x[a:a + m]
        return x

    # ── checks ──
    def check_melodies(self):
        """Flags long or on-beat melody notes that rub against the harmony."""
        bad = []
        for who, b, ln, m in self.melodies:
            ch = self.chord_at(b + 1e-3)
            pc = m % 12
            if pc in ch.pcs or ch.iv == (0, 7):
                continue
            strong = ln >= 3 / 16 or abs(b * 4 - round(b * 4)) < 1e-6
            rub = (pc - 1) % 12 in ch.pcs
            if rub and ln >= 2 / 16 and strong:
                bad.append(f'{who} bar {b:.2f} {[k for k, v in PC.items() if v == pc][0]} over {ch.name} len {ln * 16:.0f}/16')
        return bad

    def report(self, out, rep):
        full = sum(out.values())
        names = list(out)
        print(f'── {self.name}: {self.bpm} BPM, intro {self.intro} + loop {self.loop} bars = {self.I / SR:.1f} + {self.L / SR:.1f} s, file {self.T / SR:.1f} s, render {time.time() - self.t0:.0f} s')
        for r in rep:
            print(f'   {r[0]:10s} {r[1]:6s} set {r[2]:6.1f}  after duck/auto {r[3]:6.1f}   heard: best {self.mask[r[0]][0]:+5.1f} dB at {self.mask[r[0]][1]:5d} Hz, {self.mask[r[0]][2]:2d} bands > -3 dB')
        cum = np.zeros_like(full)
        for k in names:
            cum = cum + out[k]
            print(f'   stem {k:6s} {lufs(out[k]):6.1f} LUFS  TP {true_peak_db(out[k]):5.2f} | cumulative {lufs(cum):6.1f} LUFS TP {true_peak_db(cum):5.2f}')
        print('   tonal match ' + ' '.join(f'{b[1]:.0f}:{b[2]:+.1f}' for b in self.match))
        print(f'   gain reduction {self.gr}  seam mismatch before crossfade {getattr(self, "seam_err", 0):.1f} dBFS')
        for b in self.check_melodies():
            print('   ! ', b)
        np.save(WORK / f'{self.name}_full.npy', full[:, :].astype(np.float32))
        save_wav(WORK / f'{self.name}.wav', full)
        for k in names:
            save_wav(WORK / f'{self.name}.{k}.wav', out[k])
        a = self.I + self.D
        ch = [[round(k, 4), self.chords[k].name, self.chords[k].root, sorted(set(self.chords[k].pcs))] for k in sorted(self.chords)]
        meta = dict(id=self.name, bpm=self.bpm, key=self.key, intro=self.intro, bars=self.loop, barSec=self.bar, loopStart=a / SR, loopEnd=(a + self.L) / SR, length=self.T / SR, once=self.once, stems=names,
                    sections=self.sections, chords=ch, lufs=round(lufs(full), 2), tp=round(true_peak_db(full), 2))
        (WORK / f'{self.name}.json').write_text(json.dumps(meta))
