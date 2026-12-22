"""MERIDIAN BAY: sunlit future funk in D major, 124 BPM. The Afterglow motif (5-1-3-2) opens the chorus."""
from parts import *

S = Song('meridian', 124, intro=4, loop=56, key='D major', swing=.14, target=-12.6)
A1, A2, P, C1, C2, D, C3, END = 4, 12, 20, 28, 36, 44, 52, 60
S.sections = [['intro', 0], ['A1', A1], ['A2', A2], ['pre', P], ['C1', C1], ['C2', C2], ['break', D], ['C3', C3]]
S.dyn = dict(intro=-1, A1=-2.6, A2=-1.8, pre=-1.6, C1=0, C2=.3, **{'break': -2.2}, C3=.6)
S.dips = [(C1 - .25, C1, -12), (C3 - .25, C3, -12)]
S.set_chords(0, 'Gmaj9 F#7b13 Bm9 Am9;D13')
S.set_chords(A1, 'Gmaj9 F#7#9 Bm9 Am9;D13 | Gmaj9 F#7b13 Bm9 E9')
S.set_chords(A2, 'Gmaj9 F#7#9 Bm9 Am9;D13 | Gmaj9 F#7b13 Bm9 E9;A13sus')
S.set_chords(P, 'Em9 F#m7 Gmaj9 A13sus | Em9 F#7b13 Gmaj9;G#dim7 A13sus;A13')
S.set_chords(C1, 'Gmaj9 A13 F#m7 Bm9 | Em9 A13sus Dmaj9 D13')
S.set_chords(C2, 'Gmaj9 A13 F#m7 B7b9 | Em9 Gm6 D/F#;Bm7 Em9;A13sus')
S.set_chords(D, 'Bbmaj9 C69 Dmaj9 . | Bbmaj9 C69 Em9 A13sus')
S.set_chords(C3, 'Gmaj9 A13 F#m7 Bm9 | Em9 Gm6 Dmaj9 Am9;D13')

S.reverb('room', rt=.7, pre=.004, size=.6, bright=9000, hp=220, er=.8, seed=11)
S.reverb('plate', rt=1.7, pre=.022, size=1.0, bright=9500, hp=260, seed=12)
S.reverb('hall', rt=3.0, pre=.03, size=1.6, bright=7500, hp=220, er=.3, seed=13)
S.delay('dot', 3, fb=.42, lp=4800, hp=350, rev=('plate', -8))
S.delay('qtr', 4, fb=.35, lp=4000, hp=400, rev=('hall', -8))

# ───────────── tracks ─────────────
S.track('kick', 'base', -17.6, chain=lambda x: saturate(eq(x, ('peak', 82, 3, 1.0), ('peak', 48, -1.5, 1.4), ('peak', 3500, 3, 1)), 1.5, os=2))
S.track('bass', 'base', -17.4, duck=.55, mono_below=250, chain=lambda x: saturate(eq(compress(x, -20, 3, .012, .12), ('hp', 34, 2), ('peak', 50, -3, 1.1), ('peak', 130, 3.5, .8), ('peak', 780, 3, .9)), 1.9, os=2))
S.track('keys', 'base', -22.0, duck=.45, width=1.35, sends={'plate': -13, 'room': -14},
        chain=lambda x: chorus(eq(saturate(x, 1.4, 'tube', os=2), ('hp', 110, 2), ('peak', 210, 2.5, .8), ('peak', 850, -2.5, .9), ('peak', 3000, 3.5, .8), ('hs', 7000, 2)), phase=S.lfo(1.5), depth=.0016, mix=.45))
keys_lp = S.curve([(0, 420), (3.4, 5200), (4, 15000), (43, 15000), (44, 1500), (48, 2500), (51.6, 9000), (52, 15000), (60, 15000)])
S.track('house', 'base', -25.5, duck=.62, width=1.25, sends={'plate': -12}, chain=lambda x: svf(chorus(x, phase=S.lfo(4), mix=.4), keys_lp * .55, .9))
S.track('pad', 'base', -28.5, duck=.7, width=1.4, sends={'hall': -9}, chain=lambda x: eq(x, ('hp', 140, 2), ('peak', 700, -2, 1), ('hs', 6000, 1.5)))
S.track('pluck', 'base', -22.4, duck=.2, sends={'plate': -12, 'dot': -11}, chain=lambda x: eq(x, ('hp', 260, 2), ('peak', 3000, 2, 1)))
S.track('bells', 'base', -24.0, duck=.25, width=1.2, sends={'hall': -7, 'qtr': -9}, chain=lambda x: chorus(eq(x, ('hp', 300, 2)), phase=S.lfo(2), mix=.35))
S.track('kfx', 'base', -27.5, sends={'hall': -10})

S.track('clap', 'drive', -20.8, sends={'room': -11, 'plate': -15}, chain=lambda x: eq(x, ('peak', 200, 2, 1), ('peak', 2200, 1.5, 1)))
S.track('snare', 'drive', -23.5, sends={'room': -12, 'plate': -13})
S.track('hats', 'drive', -28.0, sends={'room': -18}, chain=lambda x: eq(x, ('hp', 4500, 2)))
S.track('ohat', 'drive', -27.2, duck=.35, chain=lambda x: eq(x, ('hp', 4000, 2)))
S.track('shk', 'drive', -31.0, pan=.28)
S.track('gtr', 'drive', -23.0, duck=.18, sends={'room': -11, 'plate': -17}, chain=lambda x: eq(x, ('peak', 1400, 2, 1)))
S.track('lead', 'drive', -16.6, duck=.12, sends={'plate': -12, 'dot': -13, 'hall': -17},
        chain=lambda x: chorus(eq(compress(x, -20, 2.5, .008, .1), ('hp', 230, 2), ('peak', 850, -3, .8), ('peak', 3300, 3.0, .9), ('hs', 9000, 1)), phase=S.lfo(.5), depth=.0012, base=.009, mix=.35))
S.track('strings', 'drive', -23.8, duck=.35, width=1.2, sends={'hall': -10, 'plate': -13}, chain=lambda x: eq(x, ('hp', 300, 2), ('hs', 7000, 1.5)))
S.track('perc', 'drive', -26.0, sends={'room': -10})
S.track('fx', 'drive', -24.0, sends={'hall': -11})

S.track('ride', 'peak', -28.0, duck=.3, width=.8, chain=lambda x: eq(x, ('hp', 3500, 2)))
S.track('congas', 'peak', -25.5, sends={'room': -9})
S.track('harm', 'peak', -22.8, duck=.15, width=1.3, sends={'plate': -11, 'dot': -13}, chain=lambda x: chorus(eq(x, ('hp', 260, 2), ('peak', 900, -2.5, .8), ('peak', 3300, 3, 1)), phase=S.lfo(.5, .3), mix=.6))
S.track('brass', 'peak', -19.8, duck=.2, sends={'room': -11, 'plate': -13}, chain=lambda x: eq(saturate(x, 1.6, os=2), ('hp', 170, 2), ('peak', 850, -1.5, 1), ('peak', 2600, 2.5, 1), ('hs', 6500, 1.5)))
S.track('spark', 'peak', -24.8, duck=.35, sends={'dot': -8, 'hall': -11}, chain=lambda x: eq(x, ('hp', 700, 2)))
S.track('vox', 'peak', -23.5, duck=.3, width=1.2, sends={'dot': -7, 'hall': -9}, chain=lambda x: eq(x, ('hp', 350, 2)))
S.track('snare2', 'peak', -26.0, sends={'plate': -10})
S.track('pfx', 'peak', -24.0, sends={'hall': -9})

# ───────────── drums ─────────────
K = lambda v, k: kick(49, 175, .024, .23, .045, .32 * v, 1.8) * v
full = [b for b in range(A1, END) if b not in (P + 7, D, D + 1, D + 2, D + 3, D + 7)]
S.drums('kick', full, ['x...x...x...x...'], K, is_kick=True, vary=0)
S.drums('kick', [P + 7], ['x...x.......'.ljust(16, '.')], K, is_kick=True, vary=0)
S.drums('kick', [A1 + 7, C1 + 7, C2 + 7], ['..............,.'], K, is_kick=True)
CL = lambda v, k: clap(k, .13 + .02 * v) * v
grooves = [b for b in range(A1, END) if not (D <= b < D + 4) and b != P + 7]
S.drums('clap', grooves, ['....x.......x...'], CL, vary=.03)
S.drums('snare', grooves, ['....o..,....o...', '....o..,.,..o..,'], lambda v, k: snare(212, .1, .12, .75, .8 * v, 5600, seed=k) * v)
S.drums('snare', [A1 + 7, C1 + 7, C3 + 3], ['..........-,o-ox'], lambda v, k: snare(212, .1, .12, .75, .8 * v, 5600, seed=k) * v, tag='fill')
HH = lambda v, k: hat(.018 + .022 * v, 6900, k) * v
S.drums('hats', [b for b in range(A1, A2)], ["x'-,o'-,x'-,o',-"], HH, human=1.6, pan_=-.18, vary=.12)
S.drums('hats', [b for b in range(A2, END) if not D <= b < D + 4], ["x,o,x,-,x,o,x,-o", "x,o,x,-,x-o,x,-,"], HH, human=1.6, pan_=-.18, vary=.12)
S.drums('ohat', [b for b in range(A1 + 4, END) if not (D <= b < D + 4) and b != P + 7], ['..x...x...x...x.'], lambda v, k: hat(.085, 6300, k, tone=.75) * v, pan_=.1)
S.drums('shk', list(range(A2, D)) + list(range(D + 4, END)), ['o,x,o,x-o,x,o,x-'], lambda v, k: shaker(v, k) * v, human=2.5, late=3, vary=.15)
S.drums('perc', list(range(P, P + 7)) + list(range(C1, D)) + list(range(C3, END)), ['....o.......o...'], lambda v, k: tamb(k) * v, pan_=.35, human=2)
S.drums('perc', list(range(A1, P)) + list(range(D + 4, D + 7)), ['......-....-....', '...-......-..,..'], lambda v, k: rim(k) * v, pan_=-.4, tag='rim')
S.drums('perc', [0, 1, 2, 3], ['....x.......x...'], lambda v, k: snap_(k) * v, tag='snap')
S.drums('perc', list(range(D, D + 4)), ['....x.......x...'], lambda v, k: snap_(k) * v, tag='snap')
S.drums('ride', list(range(C1, D)) + list(range(C3, END)), ['x.-.x.-.x.-.x.-.'], lambda v, k: cymbal('ride', k, 1.1) * v, pan_=.3, rr=3)
cg = ['..-..,o..-..o.,.', '..-..,o.,-.oo.-,']
S.drums('congas', [b for b in range(A2, END) if not D <= b < D + 4], cg, lambda v, k: conga(232, 'open' if v > .6 else 'mute', k) * v, pan_=-.35, human=3, late=2)
S.drums('congas', [b for b in range(A2, END) if not D <= b < D + 4], ['x......,x..,....', 'x...,..,x..,...o'], lambda v, k: conga(172, 'slap' if v > .8 else 'open', k) * v * .8, pan_=.3, human=3, late=2, tag='lo')
S.drums('snare2', list(range(C1, D)) + list(range(C3, END)), ['.......,..,....,', '.......,..,..,.-'], lambda v, k: snare(240, .06, .07, .5, .7, 6400, seed=k + 5) * v, human=2)
for b, f in ((P, .8), (C1, 1.0), (C2, .85), (D, .7), (C3, 1.0), (A1, .8), (C2 + 4, .5)):
    S.put('fx', b, 0, cymbal('crash', b % 3) * f)
for b, st_, f in ((A1 + 7, 8, 210), (A1 + 7, 10, 210), (A1 + 7, 11, 165), (A1 + 7, 13, 165), (A1 + 7, 14, 125), (C1 + 7, 8, 210), (C1 + 7, 11, 165), (C1 + 7, 14, 125), (C3 + 7, 8, 210), (C3 + 7, 10, 190), (C3 + 7, 12, 165), (C3 + 7, 14, 125)):
    S.put('pfx', b, st_, tom(f, .2, st_) * .8, pan_=(210 - f) / 120)
SN = lambda v, k, u: snare(205 + 45 * u, .09, .1 + .05 * u, .6, .7, 5200 + 1200 * u, seed=k)
roll(S, 'snare2', C1, 12, SN, .15)
roll(S, 'snare', C3, 6, SN, .2)

# ───────────── bass ─────────────
b1 = [(0, 2.6, 0, .95), (3, .8, 0, .4), (6, 1.4, 12, .78), (8, .9, 0, .5), (10, 2, 0, .88), (13, .7, 12, .45), (14, 1.8, 'app', .75)]
b2 = [(0, 1.6, 0, .95), (2, .7, 0, .35), (3, 2.2, 12, .8), (6, 1.5, 7, .7), (8, 1.4, 0, .85), (11, 1.4, 12, .72, 1), (13, .7, 10, .5), (14, 1.8, 'app', .8)]
b3 = [(0, 3, 0, .95), (4, .8, 12, .5), (6, 1.7, 0, .8), (9, .7, 0, .4), (10, 1.5, 12, .85, 1), (12, 1.6, 7, .7), (14, 1.8, 'app', .8)]
bc = [(0, 1.7, 0, 1), (2, .8, 12, .6), (4, 1.6, 0, .75), (6, .9, 12, .85), (7, .8, 0, .45), (8, 1.7, 0, .95), (10, .8, 12, .7), (11, .8, 12, .5), (12, 1.6, 7, .78), (14, .9, 'app', .85), (15, .8, 'app', .6)]
bd = [(0, 1.7, 0, 1), (3, .8, 0, .5), (4, 1.5, 12, .8, 1), (6, 1.7, 0, .85), (8, .8, 0, .6), (9, .7, 12, .5), (10, 1.8, 0, .9), (12, .8, 12, .85), (13, .8, 10, .6), (14, 1.8, 'app', .85)]
bass(S, 'bass', A1, A2, [b1, b2, b1, b3], funk_bass)
bass(S, 'bass', A2, P, [b2, b1, b3, b2], funk_bass)
bass(S, 'bass', P, P + 6, [[(0, 5.6, 0, .9), (6, 1.6, 12, .7), (8, 5.5, 0, .85), (14, 1.8, 'app', .75)]], funk_bass)
bass(S, 'bass', P + 6, P + 8, [[(0, 7.5, 0, .9), (8, 7.5, 0, .9)]], funk_bass)
bass(S, 'bass', C1, C2, [bc, bd, bc, b2], funk_bass)
bass(S, 'bass', C2, D, [bd, bc, b2, bc], funk_bass)
bass(S, 'bass', D, D + 4, [[(0, 14, 0, .6)]], funk_bass)
bass(S, 'bass', D + 4, D + 8, [b1, b3, b2, [(0, 7, 0, .9), (8, 6, 0, .9)]], funk_bass)
bass(S, 'bass', C3, END, [bc, bd, bc, b2, bd, bc, b3, b2], funk_bass)

# ───────────── harmony ─────────────
ep = lambda m, d, v: epiano(m, d, v)
r1 = [(0, 3.5, .72), (6, 1.4, .5), (10, 3.2, .66)]
r2 = [(3, 2.4, .66), (7, .9, .4), (10, 2.6, .62), (14, 1.8, .7)]
r3 = [(0, 2.2, .7), (3, 1.2, .5), (6, 3.6, .66), (12, 1.4, .5), (14, 1.8, .66)]
comp(S, 'keys', 0, 4, [r1, r2], ep, 57, 76, 4, spread=.45)
comp(S, 'keys', A1, P, [r1, r2, r3, r2], ep, 57, 76, 4, spread=.45)
comp(S, 'keys', P, C1, [[(0, 6, .62), (8, 5, .58)]], ep, 57, 78, 4, spread=.45)
comp(S, 'keys', C1, D, [r3, r2, r1, r2], ep, 58, 78, 4, spread=.45)
comp(S, 'keys', D, C3, [[(0, 14, .6)], [(0, 10, .56), (11, 4, .5)]], ep, 57, 76, 4, spread=.5, strum=.014)
comp(S, 'keys', C3, END, [r3, r2, r1, r3], ep, 58, 78, 4, spread=.45)
hs = lambda m, d, v: stab([m], d, v, 3600, 14, m, .2, .002, .12, .06)
h1 = [(2, 1.5, .8), (6, 1.5, .85), (9, .9, .55), (12, 1.6, .8)]
h2 = [(2, 1.5, .8), (5, .9, .55), (8, 1.5, .8), (11, .9, .6), (14, 1.6, .85)]
comp(S, 'house', 0, A1, [h1, h2], hs, 60, 79, 4)
comp(S, 'house', A1 + 4, P, [h1, h2], hs, 60, 79, 4)
comp(S, 'house', C1, D, [h1, h2], hs, 60, 81, 4)
comp(S, 'house', D + 4, D + 7, [h1, h2], hs, 60, 79, 4)
comp(S, 'house', C3, END, [h1, h2], hs, 60, 81, 4)
pads(S, 'pad', 0, END, lambda V, d: pad(V, d, .7, .25, .5, 2600, 12, V[0], .3), 57, 78, 4)
gp = ['x.m.mx.m.mx.m.xm', 'm.xm.mx.x.m.mxm.', 'x.mm.x.mm.x.x.m.', '.mx.m.x.xm.mx.xm']
for i, b in enumerate(list(range(A1 + 4, P)) + list(range(C1, D)) + list(range(C3, END))):
    for s, c in enumerate(gp[i % 4]):
        if c == '.':
            continue
        ch = S.chord_at(b + s / 16 + 1e-4)
        V = ch.voicing([66, 69, 74], 64, 79, 3, True)
        v = (.85 if s % 4 == 0 else .7) if c == 'x' else .5
        x = S.get(('g', tuple(V), c, v, s % 2, b % 3), lambda: funk_gtr(V, .1, v, b % 3, c == 'm', s % 2 == 1))
        S.put('gtr', b, s, x, pan_=-.45, human=2, late=2)
        if c == 'x' and b >= C1:
            y = S.get(('g2', tuple(V), v, s % 2, b % 3), lambda: funk_gtr([m + (12 if m < 70 else 0) for m in V], .07, v * .8, b % 3 + 7, False, s % 2 == 0))
            S.put('gtr', b, s, y, .55, pan_=.5, human=3, late=9)

# ───────────── melody ─────────────
riff = mel("""_:2 D5:2 F#5:3 D5:3 B4:2 A4:4 | _:2 C#5:2 E5:3 C#5:3 A#4:2 F#4:4 | _:2 D5:2 F#5:3 A5:3 F#5:2 E5:4 | C5:3 B4:3 A4:2 _:2 F#4:2 A4:2 B4:2 |
              _:2 D5:2 F#5:3 D5:3 B4:2 A4:4 | _:2 D5:2 C#5:3 A#4:3 F#4:2 A#4:4 | _:2 D5:2 F#5:3 A5:3 B5:2 A5:4 | G#5!:6 F#5:2 E5:4 _:4""")
verse = mel("""F#5:6 E5:2 D5:4 B4:4 | C#5:6 A#4:2 C#5:4 E5:4 | D5:8 _:2 B4:2 D5:2 E5:2 | E5:4 C5:4 B4:4 A4:4 |
               F#5:6 E5:2 D5:4 F#5:4 | E5:6 D5:2 ~C#5:4 A#4:4 | B4:4 C#5:2 D5!:6 F#5:4 | G#5!:6 ~F#5:2 E5:4 D5:4""")
pre = mel("""B4:4 E5:4 G5:6 F#5:2 | E5:8 C#5:4 E5:4 | D5:4 F#5:4 A5:6 G5:2 | F#5:8 ~E5:8 |
             B4:4 E5:4 G5:6 F#5:2 | F#5:4 E5:4 D5:4 C#5:4 | B4:2 D5:2 F#5:4 D5:2 F5:2 G#5:4 | A5!:12 _:4""")
hook1 = mel("""A4:2 D5:2 F#5!:6 E5:2 F#5:2 E5:2 | E5:3 D5:1 ~C#5:6 _:2 A4:2 C#5:2 | A4:2 D5:2 A5!:6 F#5:2 E5:2 D5:2 | F#5:3 E5:1 ~D5:8 _:2 D5:1 E5:1 |
               G5!:4 F#5:2 E5:4 D5:2 E5:2 F#5:2 | E5:3 D5:3 B4:6 A4:2 B4:2 | D5:3 E5:3 F#5:4 E5:2 ~D5:4 | _:4 A4:2 B4:2 D5:2 E5:2 F#5:2 A5:2""")
hook2 = mel("""A4:2 D5:2 F#5!:6 E5:2 F#5:2 A5:2 | B5!:3 A5:1 ~F#5:4 E5:4 C#5:2 E5:2 | A4:2 D5:2 A5!:6 B5:2 A5:2 F#5:2 | F#5:3 E5:1 ~D#5:8 _:2 D#5:1 F#5:1 |
               G5!:4 F#5:2 E5:4 G5:2 A5:2 B5:2 | Bb5!:6 ~A5:2 G5:4 E5:2 D5:2 | F#5:6 E5:2 ~D5:6 A4:2 | B4:4 D5:4 E5:4 A5:4""")
hook3 = mel("""A4:2 D5:2 F#5!:6 E5:2 F#5:2 E5:2 | E5:3 D5:1 ~C#5:4 E5:2 _:2 A4:2 C#5:2 | A4:2 D5:2 A5!:6 B5:2 A5:2 F#5:2 | F#5:3 E5:1 ~D5:6 F#5:2 A5:2 B5:2 |
               B5!:4 A5:2 G5:4 F#5:2 G5:2 A5:2 | Bb5!:6 ~A5:2 G5:4 E5:2 D5:2 | F#5:3 E5:3 ~D5:10 | _:4 C5:2 D5:2 E5:4 ~F#5:4""")
brk = mel("""A4:4 D5:4 F5:6 E5:2 | E5:6 D5:2 C5:4 D5:4 | A4:4 D5:4 F#5!:6 E5:2 | E5:4 F#5:2 A5!:10 |
             A4:4 D5:4 F5:6 G5:2 | A5!:6 G5:2 E5:4 D5:4 | G5:6 F#5:2 E5:4 B4:4 | D5:2 E5:2 F#5:2 A5:2 B5!:8""")
TL = lambda m, d, v, g, k: talk_lead(m, d, v, g, vowels=(('oh', 'ah'), ('oo', 'ah'), ('eh', 'ah'), ('oh', 'eh'))[k % 4], seed=k)
PL = lambda m, d, v, g, k: pluck(m, max(.16, d * .8), v, 4200, .08, 8, k % 5) * .8 + st(bell(m, max(.5, d), v * .5, 2.0, 1.0))[:secs(max(.16, d * .8) + .12)] * 0 if False else pluck(m, max(.16, d * .8), v, 4200, .08, 8, k % 5)
S.line('pluck', A1, riff, PL, human=2, register='riff')
S.line('pluck', A2, riff, PL, .7, human=2)
S.line('pluck', C1, hook1, PL, 1.0, human=2)
S.line('pluck', C2, hook2, PL, 1.0, human=2)
S.line('pluck', C3, hook3, PL, 1.0, human=2)
S.line('lead', A2, verse, TL, .8, human=3, late=6, register='verse')
S.line('lead', P, pre, TL, .85, human=3, late=6, register='pre')
S.line('lead', C1, hook1, TL, 1, human=3, late=4, register='hook1')
S.line('lead', C2, hook2, TL, 1, human=3, late=4, register='hook2')
S.line('lead', C3, hook3, TL, 1, human=3, late=4, register='hook3')
BL = lambda m, d, v, g, k: bell(m, max(1.2, d * 1.6), v, 2.0, 1.4) + np.pad(vibes(m, max(.8, d), v)[:secs(max(1.2, d * 1.6))], (0, max(0, secs(max(1.2, d * 1.6)) - secs(max(.8, d) + .4))))
S.line('bells', D, brk, BL, human=4, register='break')
S.line('bells', 0, mel('A4:4 D5:4 F#5:8 | E5:16 | A4:4 D5:4 F#5:4 A5:4 | E5:8 B4:8'), BL, .8, human=4, register='intro')
S.line('bells', P, [(s, l, m + 12, v * .7, None) for s, l, m, v, g in pre if l >= 4], BL, .6, human=4)

# harmony voice a diatonic third or sixth below, chosen from the chord
def harmonise(notes, start):
    out = []
    for s, l, m, v, g in notes:
        ch = S.chord_at(start + s / 16 + 1e-3)
        c = [x for x in range(m - 9, m - 2) if x % 12 in ch.pcs]
        out.append((s, l, min(c, key=lambda x: abs(x - (m - 4))) if c else m - 12, v * .85, None))
    return out
HL = lambda m, d, v, g, k: soft_lead(m, d, v, None, fc=3800, det=11, seed=k)
for st_, h in ((C1, hook1), (C2, hook2), (C3, hook3)):
    S.line('harm', st_, harmonise(h, st_), HL, .9, human=3, late=4)
    if st_ != C1:
        S.line('harm', st_, [(s, l, m + 12, v * .8, None) for s, l, m, v, g in h], lambda m, d, v, g, k: soft_lead(m, d, v * .8, None, shape='square', fc=5200, det=6), .42, late=4)

# strings: slow counter-line plus disco runs
STR = lambda m, d, v, g, k: strings(m, d, v, .07, .22, k, legato_from=g)
S.line('strings', P, mel('G5:16 | A5:16 | B5:16 | D6:8 ~C#6:8 | G5:16 | A#5:16 | B5:8 ~D6:8 | D6:8 ~C#6:4 _:4'), STR, .8, register='strings')
S.line('strings', P, mel('B4:16 | C#5:16 | D5:16 | G5:16 | B4:16 | E5:16 | F#5:8 F5:8 | G5:8 ~G5:4 _:4'), STR, .7)
S.line('strings', C1, mel('B5:16 | C#6:12 E6:4 | C#6:16 | D6:8 F#6:8 | E6:8 D6:8 | B5:8 D6:8 | C#6:16 | C6:8 D5:1 E5:1 F#5:1 G5:1 A5:1 B5:1 C6:1 D6:1'), STR, register='strings')
S.line('strings', C2, mel('B5:16 | C#6:12 E6:4 | C#6:16 | A5:8 D#6:8 | E6:8 G6:8 | E6:8 D6:8 | D6:8 B5:8 | G5:8 A5:1 B5:1 C#6:1 D6:1 E6:1 F#6:1 G6:1 A6:1'), STR, register='strings')
S.line('strings', C3, mel('B5:16 | C#6:12 E6:4 | C#6:16 | D6:8 F#6:8 | G6:8 F#6:8 | E6:8 D6:8 | C#6:8 ~C6:8 | B5:8 A5:4 F#5:4'), STR, register='strings')
S.line('strings', D + 4, mel('D5:16 | E5:16 | G5:16 | G5:8 A5:8'), STR, .6)
S.line('strings', C1, mel('D5:16 | G5:16 | A5:16 | F#5:16 | G5:16 | G5:16 | F#5:16 | F#5:8 _:8'), STR, .55)
S.line('strings', C2, mel('D5:16 | G5:16 | A5:16 | F#5:16 | B5:16 | Bb5:16 | A5:8 F#5:8 | E5:8 _:8'), STR, .55)
S.line('strings', C3, mel('D5:16 | G5:16 | A5:16 | F#5:16 | B5:16 | Bb5:16 | F#5:16 | E5:16'), STR, .55)

# brass answers the lead in its gaps
def br(b, hits):
    for s, l, v in hits:
        V = S.chord_at((b + s / 16 + 1e-3)).voicing([62, 66, 69, 74], 60, 77, 4)
        S.put('brass', b, s, S.get(('br', tuple(V), l, v), lambda: stab(V, l * S.st, v, 4600, 8, 3, .1, .022, .16, .07, 3, .6, scoop=.7)), human=2)
for c in (C1, C2, C3):
    br(c + 1, [(10, 1.2, .8), (12, 1.6, .95)])
    br(c + 3, [(8, 1.2, .7), (10, 1.2, .8), (13, 2.4, 1)])
    br(c + 5, [(8, 1.2, .8), (11, 1.2, .9), (14, 1.6, 1)])
    br(c + 7, [(0, 2.4, 1), (3, 1.2, .7)] if c != C2 else [(0, 3, .9), (8, 3, 1)])
br(P + 7, [(0, 11, .8)])
SPK = lambda m, d, v: pluck(m, .1, v, 6500, .045, 6, 2, 'square', 1, .2, r=.1)
arp(S, 'spark', C1, D, [0, 2, 4, 1, 3, 5, 2, 4, 6, 3, 5, 2, 4, 1, 3, 0], SPK, 74, 98, 1, 'x-o,x-o-')
arp(S, 'spark', C3, END, [0, 2, 4, 1, 3, 5, 2, 4, 6, 3, 5, 2, 4, 1, 3, 0], SPK, 74, 98, 1, 'x-o,x-o-')
arp(S, 'spark', A2, P, [0, None, 2, None, None, 3, None, 4, None, None, 5, None, 4, None, 2, None], SPK, 74, 98, 1, 'xxxx')
# vocal chops: ear candy in the turnarounds
for b, s, m, vw in ((A1 + 3, 10, 74, 'ah'), (A1 + 3, 13, 71, 'oh'), (A1 + 7, 6, 76, 'ah'), (A2 + 3, 10, 74, 'eh'), (A2 + 3, 13, 78, 'ah'), (C1 + 3, 6, 78, 'ah'), (C1 + 3, 9, 74, 'oh'), (C1 + 3, 12, 73, 'ah'), (C1 + 7, 0, 81, 'ah'), (C1 + 7, 3, 78, 'oh'),
                    (C2 + 1, 12, 81, 'eh'), (C2 + 3, 6, 78, 'ah'), (C2 + 3, 9, 75, 'oh'), (C3 + 1, 6, 76, 'ah'), (C3 + 3, 4, 78, 'ah'), (C3 + 6, 10, 74, 'oh'), (C3 + 7, 0, 76, 'ah'), (D + 3, 0, 81, 'ah'), (D + 5, 12, 79, 'oh')):
    S.put('vox', b, s, choir(m, .16, .9, vw, .02, .1, m, 4), pan_=.4 if s % 2 else -.4)

# ───────────── transitions ─────────────
S.put_end('kfx', A1, 0, riser(S.bar * 2, 5, 300, 7000))
S.put_end('fx', C1, 0, riser(S.bar * 4, 1, 250, 9500, 62, (4, 16)))
S.put_end('fx', C3, 0, riser(S.bar * 4, 2, 250, 9500, 62, (4, 16)))
S.put_end('fx', A2, 0, rev_cym(S.bar, 1), gain=.8)
S.put_end('fx', C2, 0, rev_cym(S.bar, 2), gain=.8)
S.put_end('fx', D, 0, rev_cym(S.bar, 1), gain=.7)
S.put_end('kfx', END, 0, rev_cym(S.bar, 1), gain=.8)
S.put('fx', D, 0, downer(3.2, 3), gain=.8)
S.put('fx', C1, 0, boom(49, 1.6), gain=.7)
S.put('fx', C3, 0, boom(49, 1.6), gain=.7)
S.master_eq = [('hp', 28, 2), ('peak', 49, -2.2, 1.6)]
S.solo = ('lead', 'pluck', 'bells')

if __name__ == '__main__':
    S.mix()
