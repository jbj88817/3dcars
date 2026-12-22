"""Reusable performance helpers: bass lines with approach notes, comping, arpeggios, fills, transitions."""
from song import *
from inst import *


def layer(*parts):
    """Sum sounds of different length and width. parts: (audio, gain)."""
    xs = [(st(x), g) for x, g in parts]
    out = np.zeros((max(len(x) for x, _ in xs), 2), np.float32)
    for x, g in xs:
        out[:len(x)] += x * np.float32(g)
    return out


def approach(cur, nxt, r):
    """A leading note into the next root: chromatic from the closer side, sometimes the fifth."""
    if nxt == cur:
        return cur + (7 if r.random() < .5 else 12) if cur < 36 else cur - 5
    d = 1 if nxt < cur else -1
    return nxt + d


def bass(song, tr, a, b, patterns, fn, lo=28, seed=0, late=0.0):
    """patterns: lists of (step, len16, interval | 'app', vel[, glide]). One pattern per bar, cycled."""
    prev = None
    for i in range(a, b):
        pat = patterns[(i - a) % len(patterns)]
        r = rng((song.name, 'bass', i, seed))
        for ev in pat:
            s, ln, iv, v = ev[:4]
            ch = song.chord_at(i + s / 16 + 1e-4)
            root = ch.bass_note(lo)
            nb = i + 1 if i + 1 < song.bars else song.intro
            if iv == 'app':
                m = approach(root, song.chord_at(nb).bass_note(lo), r)
            else:
                m = root + iv
                if iv == 7 and (ch.root + 7) % 12 not in ch.pcs:
                    m = root + 12
            gl = prev if len(ev) > 4 and prev is not None else None
            vv = float(np.clip(v * (1 + r.normal(0, .04)), .1, 1))
            key = ('b', fn.__name__, m, round(ln, 2), round(vv, 2), gl)
            x = song.get(key, lambda: fn(m, ln * song.st * .94, vv, gl))
            song.put(tr, i, s, x, late=late)
            prev = m


def comp(song, tr, a, b, patterns, fn, lo=55, hi=74, n=4, rootless=True, strum=0.0, anticipate=True, human=2.5, spread=0.0):
    """Chordal rhythm. patterns: lists of (step, len16, vel). Steps >= 14 anticipate the next chord."""
    prev = None
    vc = {}
    for i in range(a, b):
        for s, ln, v in patterns[(i - a) % len(patterns)]:
            look = i + s / 16 + (2.01 / 16 if anticipate and s >= 14 else 1e-4)
            if look >= song.bars:
                look = look - song.loop
            ch = song.chord_at(look)
            if ch.name not in vc or prev != vc.get(ch.name):
                vc[ch.name] = ch.voicing(prev, lo, hi, n, rootless)
            V = vc[ch.name]
            prev = V
            r = rng((song.name, tr, i, s))
            for j, m in enumerate(V):
                vv = round(float(np.clip(v * (1 + r.normal(0, .05)) * (1.06 if j == len(V) - 1 else .96), .1, 1)), 2)
                x = song.get(('c', tr, fn.__name__, m, round(ln, 2), vv), lambda: fn(m, ln * song.st, vv))
                song.put(tr, i, s, x, pan_=(j / (len(V) - 1) - .5) * 2 * spread, late=strum * j * 1000, human=human)
    return vc


def pads(song, tr, a, b, fn, lo=50, hi=74, n=4, rootless=False, overlap=.0):
    """Sustained chords, one event per harmony span."""
    prev = None
    for k, ln, ch in song.spans(a, b):
        prev = ch.voicing(prev, lo, hi, n, rootless)
        x = fn(prev, ln * song.bar + overlap)
        song.put(tr, int(k), (k - int(k)) * 16, x)


def arp(song, tr, a, b, pattern, fn, lo=62, hi=86, rate=1, accents='x-o-', octs=1, pan_=0.45, swing_pan=True, n=4):
    """pattern: indices into the voicing (negative = rest), one per `rate` 16ths."""
    prev = None
    cnt = 0
    for i in range(a, b):
        for s in np.arange(0, 16, rate):
            ch = song.chord_at(i + s / 16 + 1e-4)
            V = ch.voicing(prev, lo, lo + 15, n)
            prev = V
            V = V + [v + 12 for v in V[:max(0, 8 - len(V))]]
            k = pattern[cnt % len(pattern)]
            cnt += 1
            if k is None:
                continue
            m = V[k % len(V)]
            v = VEL[accents[int(s / rate) % len(accents)]] if accents[int(s / rate) % len(accents)] != '.' else 0
            if not v or m > hi + 12:
                continue
            x = song.get(('arp', tr, fn.__name__, m, v), lambda: fn(m, rate * song.st, v))
            song.put(tr, i, float(s), x, pan_=pan_ * (1 if cnt % 2 else -1) if swing_pan else 0, human=1.0)


def roll(song, tr, bar_end, beats, fn, start_v=.25, accel=True, gain=1.0):
    """Snare roll that ends at bar_end, accelerating from 8ths to 32nds."""
    total = beats * 4.0
    s = 0.0
    while s < total - 1e-6:
        u = s / total
        st_ = (2 if u < .5 else 1 if u < .82 else .5) if accel else 1
        v = start_v + (1 - start_v) * u ** 1.3
        x = song.get(('roll', tr, fn.__name__, round(v, 1), round(u * 12)), lambda: fn(round(v, 2), int(u * 12), u))
        song.put(tr, bar_end, s - total, x, gain * v)
        s += st_
