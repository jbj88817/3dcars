"""Garage: laid-back neo-soul after hours, 86 BPM, G major, heavy swing."""
from parts import *

S = Song('garage', 86, intro=0, loop=24, key='G major', swing=.28, target=-15.5, tail=3.0)
A, A2, B, END = 0, 8, 16, 24
S.sections = [['A', A], ['A2', A2], ['B', B]]
S.dyn = dict(A=-.6, A2=0, B=.2)
S.set_chords(A, 'Cmaj9 Bm7;E7#9 Am9 D13;D7b9 | Gmaj9 Em9 Am9 Cm6;D13')
S.set_chords(A2, 'Cmaj9 Bm7;E7#9 Am9 D13;D7b9 | Gmaj9 C#m7b5;F#7b13 Bm9;E7b9 Am9;D13')
S.set_chords(B, 'Ebmaj9 F69 Gmaj9 Em9 | Ebmaj9 F69 Bm7;E7#9 Am9;D13')
S.reverb('room', rt=.9, pre=.006, size=.8, bright=7500, hp=220, er=.7, seed=51)
S.reverb('plate', rt=1.9, pre=.025, bright=7500, hp=300, seed=52)
S.delay('dot', 3, fb=.35, lp=3200, hp=450, rev=('plate', -9))

S.track('kick', 'full', -19.0, chain=lambda x: saturate(eq(x, ('lp', 6500, 2)), 1.5, os=2))
S.track('snare', 'full', -20.5, sends={'room': -9}, chain=lambda x: saturate(eq(x, ('hs', 7000, -3)), 1.4, os=2))
S.track('hats', 'full', -29.5, sends={'room': -13}, chain=lambda x: eq(x, ('hp', 3800, 2), ('lp', 12500, 2)))
S.track('perc', 'full', -29.0, sends={'room': -8})
S.track('bass', 'full', -18.5, duck=.25, mono_below=250, chain=lambda x: saturate(eq(compress(x, -20, 3, .012, .15), ('peak', 110, 2, 1), ('peak', 700, 2, 1), ('lp', 3500, 2)), 1.4, os=2))
S.track('keys', 'full', -19.8, duck=.2, width=1.25, sends={'room': -12, 'plate': -13}, chain=lambda x: phaser(chorus(eq(saturate(x, 1.5, 'tube', os=2), ('hp', 110, 2), ('peak', 380, -2, 1), ('peak', 2500, 3, .8)), phase=S.lfo(1), mix=.35), S.lfo(4), 400, 2200, 4, mix=.25))
S.track('gtr', 'full', -26.5, pan=-.35, sends={'room': -10, 'dot': -13})
S.track('vibes', 'full', -20.0, sends={'plate': -9, 'dot': -10}, chain=lambda x: eq(x, ('hp', 250, 2), ('peak', 3500, 2.5, 1)))
S.track('lead', 'full', -20.0, sends={'plate': -10, 'dot': -12}, chain=lambda x: chorus(eq(x, ('hp', 250, 2), ('lp', 7000, 1)), phase=S.lfo(.5), mix=.35))
S.track('pad', 'full', -28.0, duck=.3, width=1.4, sends={'plate': -10}, chain=lambda x: eq(x, ('hp', 200, 2)))
S.track('fx', 'full', -30.0, sends={'plate': -8})

allb = [*range(0, END)]
S.drums('kick', allb, ['x......-..x.....', 'x..-......x..o..', 'x......-..x.....', 'x.....o...x.....'], lambda v, k: kick(48, 130, .028, .2, .04, .14, 1.6, .4) * v, is_kick=True, vary=.03)
S.drums('snare', allb, ['....x..,.,..x...', '....x..,.,..x..,', '....x..,.,..x...', '....x....,,.x.,-'], lambda v, k: snare(185, .12, .13, .8, .6, 3800, .35, 1.3, seed=k) * v, late=9, human=2)
S.drums('snare', allb, ['....x.......x...'], lambda v, k: snap_(k) * v * .6, late=12, human=2, tag='sn')
S.drums('hats', allb, ['x-o,x-o,x-o,x-oo', 'x-o,x-ox.-o,x-o,'], lambda v, k: hat(.022 + .025 * v, 6200, k, 1.45) * v, human=3, late=4, pan_=.2, vary=.16)
S.drums('hats', [b for b in allb if b >= 8], ['......x.......x.'], lambda v, k: hat(.1, 5600, k, 1.4, tone=.8) * v * .7, human=3, late=4, pan_=.2, tag='o')
S.drums('perc', [b for b in allb if b >= 4], ['..-...,...-..,..', '...-..-....-....'], lambda v, k: conga(220, 'open' if v > .4 else 'mute', k) * v, pan_=.45, human=4)
S.drums('perc', [b for b in allb if b >= 8], ['x.-.x.-.x.-.x.-.'], lambda v, k: shaker(v, k, True) * v * .8, pan_=-.4, human=3, tag='s')

fb = lambda m, d, v, g: funk_bass(m, d, v, g, 1, .45)
w1 = [(0, 5, 0, .9), (6, .9, 0, .4), (7, 2.4, 7, .65), (10, 3.6, 0, .85), (14, 1.8, 'app', .7, 1)]
w2 = [(0, 3.4, 0, .9), (4, 1.6, 12, .6), (7, .9, 0, .45), (8, 4, 0, .8), (13, .9, 7, .55), (14, 1.8, 'app', .75, 1)]
w3 = [(0, 6, 0, .9), (8, 5, 0, .8), (13, .9, 12, .5), (14, 1.8, 'app', .7, 1)]
bass(S, 'bass', 0, END, [w1, w3, w1, w2, w2, w3, w1, w3], fb, lo=28, late=5)
ep = lambda m, d, v: epiano(m, d, v)
comp(S, 'keys', 0, END, [[(0, 5, .68), (7, 1.2, .4), (10, 4, .55)], [(0, 4, .62), (8, 3.5, .6), (14, 1.8, .5)], [(0, 6, .66), (10, 1.2, .42), (11, 3.6, .55)], [(0, 3, .6), (3, 3, .42), (8, 5, .6)]], ep, 55, 75, 4, spread=.5, strum=.011, human=6)
pads(S, 'pad', 0, END, lambda V, d: pad(V, d, .7, .6, 1.2, 1500, 12, V[0], .3), 55, 74, 4)
for i, b in enumerate(range(4, END)):
    for s, c in enumerate(['..x...m...x..m..', '..x..mx...x.....', '..x...m.x...m...', '..x...x....mx...'][i % 4]):
        if c != '.':
            V = S.chord_at(b + s / 16 + 1e-4).voicing([67, 71, 74], 64, 79, 3, True)
            S.put('gtr', b, s, funk_gtr(V, .16, .6, i % 3, c == 'm', s % 2 == 1), human=5, late=6)
tune = mel("""_:4 E5:2 G5:2 B5:4 D6:2 B5:2 | A5:6 F#5:2 G#5:6 _:2 | _:4 C5:2 E5:2 G5:4 B5:2 A5:2 | F#5:6 E5:2 Eb5:4 _:4 |
              _:2 D5:2 F#5:2 A5:2 B5:6 A5:2 | G5:6 F#5:2 D5:8 | _:4 E5:2 G5:2 C6:4 B5:2 G5:2 | A5:4 G5:4 F#5:4 E5:4""")
tune2 = mel("""_:4 E5:2 G5:2 B5:4 D6:2 E6:2 | D6:6 B5:2 G#5:4 B5:4 | C6:6 B5:2 G5:4 E5:4 | F#5:4 A5:4 Eb5:4 C5:4 |
               B4:2 D5:2 F#5:2 A5:2 D6:6 B5:2 | B5:6 G5:2 A#5:4 F#5:4 | A5:6 F#5:2 G#5:4 F5:4 | E5:4 G5:4 F#5:4 _:4""")
bt = mel("""G5:6 F5:2 D5:4 Bb4:4 | A5:6 G5:2 F5:4 C5:4 | B5!:6 A5:2 F#5:4 D5:4 | G5:10 _:6 |
            G5:6 F5:2 D5:4 G5:4 | A5:4 C6:4 D6:6 C6:2 | B5:6 A5:2 G#5:4 E5:4 | G5:4 E5:4 F#5:8""")
S.line('vibes', A, tune, lambda m, d, v, g, k: vibes(m, max(.8, d * 1.4), v), human=8, late=8, register='A')
S.line('vibes', A2, tune2, lambda m, d, v, g, k: vibes(m, max(.8, d * 1.4), v), human=8, late=8, register='A2')
S.line('lead', B, bt, lambda m, d, v, g, k: soft_lead(m, d, v, g, .06, 'square', 1600, 20, k, 5, .02, .14, breath=.04), human=6, late=8, register='B')
S.line('vibes', B, [(s, l, m - 12 if m > 79 else m, v * .6, None) for s, l, m, v, g in bt if l >= 4], lambda m, d, v, g, k: vibes(m, 1.4, v), .6, human=8, late=12)
S.put('fx', B, 0, cymbal('crash', 1) * .7)
S.put_end('fx', END, 0, rev_cym(S.bar * .75, 1), gain=.6)

if __name__ == '__main__':
    S.mix()
