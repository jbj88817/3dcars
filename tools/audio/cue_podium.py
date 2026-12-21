"""Podium: eight-bar fanfare on the Afterglow motif, then a short celebratory vamp. D major, 126 BPM."""
from parts import *

S = Song('podium', 126, intro=8, loop=8, key='D major', target=-13.5, tail=2.5, swing=.08)
S.sections = [['fanfare', 0], ['vamp', 8]]
S.dyn = dict(fanfare=0, vamp=-.8)
S.set_chords(0, 'D G/D Bm7 A7sus;A | Bbmaj7 C D5 D')
S.set_chords(8, 'Gmaj9 A13 F#m7 Bm9 | Bbmaj9 C69 Dadd9 A13sus')
S.reverb('hall', rt=3.0, pre=.03, size=1.9, bright=8500, hp=220, er=.45, seed=71)
S.reverb('room', rt=.7, pre=.005, size=.7, hp=220, er=.8, seed=72)
S.track('kick', 'full', -18.5, chain=lambda x: saturate(eq(x, ('peak', 82, 2.5, 1)), 1.4, os=2))
S.track('bass', 'full', -18.5, duck=.45, mono_below=250, chain=lambda x: saturate(eq(x, ('hp', 34, 2), ('peak', 130, 3, .8), ('peak', 800, 2, 1)), 1.6, os=2))
S.track('clap', 'full', -21.5, sends={'hall': -13, 'room': -11})
S.track('snare', 'full', -21.0, sends={'hall': -9})
S.track('hats', 'full', -28.5, sends={'room': -14}, chain=lambda x: eq(x, ('hp', 4200, 2)))
S.track('timp', 'full', -20.0, sends={'hall': -9})
S.track('brass', 'full', -16.8, sends={'hall': -9, 'room': -12}, chain=lambda x: eq(saturate(x, 1.6, os=2), ('hp', 120, 2), ('peak', 800, -1, 1), ('peak', 2600, 2.5, .9), ('hs', 8000, 1.5)))
S.track('saws', 'full', -21.0, duck=.4, width=1.3, sends={'hall': -10}, chain=lambda x: eq(x, ('hp', 200, 2), ('hs', 9000, 1)))
S.track('choir', 'full', -22.0, width=1.15, sends={'hall': -5}, chain=lambda x: eq(x, ('hp', 220, 2), ('peak', 2800, 2.5, .8)))
S.track('strings', 'full', -21.5, width=1.2, sends={'hall': -8}, chain=lambda x: eq(x, ('hp', 250, 2)))
S.track('bells', 'full', -23.0, sends={'hall': -7}, chain=lambda x: eq(x, ('hp', 500, 2)))
S.track('fx', 'full', -23.5, sends={'hall': -8})

BRS = lambda m, d, v, g, k: stab([m], d, v, 5200, 9, k, .1, .025, .35, .12, 5, .7, scoop=.5) + 0
fan = mel("""A4:3 A4:1 D5!:4 F#5:6 E5:2 | D5:4 G5:4 B5!:8 | A4:3 A4:1 D5!:4 F#5:4 A5:4 | ~G5:6 F#5:2 E5!:8 |
             D5:3 D5:1 F5:4 A5!:6 F5:2 | G5:4 E5:4 G5:4 C6:4 | D6!:12 _:4 | _:8 D6:1 _:1 D6:1 _:1 D6!:4""")
S.line('brass', 0, fan, BRS, register='fanfare')
def harm(notes, st0, k):
    out = []
    for s, l, m, v, g in notes:
        ch = S.chord_at(st0 + s / 16 + 1e-3)
        c = [x for x in range(m - 14, m - 2) if x % 12 in ch.pcs][::-1]
        out.append((s, l, c[min(k, len(c) - 1)], v * .85, None))
    return out
S.line('brass', 0, harm(fan, 0, 0), BRS, .7)
S.line('brass', 0, harm(fan, 0, 1), BRS, .6)
S.line('brass', 0, [(s, l, S.chord_at(s / 16 + 1e-3).bass_note(38), v, None) for s, l, m, v, g in fan], BRS, .7)
S.line('strings', 0, mel('F#5:16 | G5:16 | F#5:16 | D5:8 C#5:8 | D5:16 | E5:16 | F#5:8 A5:4 D6:4 | D6:16'), lambda m, d, v, g, k: strings(m, d, v, .08, .3, k), register='str')
for k, ln, ch in S.spans(0, 16):
    V = ch.voicing(None, 60, 79, 4)
    for j, m in enumerate(V):
        S.put('choir', int(k), (k % 1) * 16, choir(m, ln * S.bar, .8, 'ah', .15, .7, 4, 5), .9 if k < 8 else .6, pan_=(j - 1.5) * .2)
TM = lambda f, k: tom(f, .55, k, 1.4)
for b in range(0, 7):
    f = float(mtof(S.chord_at(b + 1e-3).bass_note(38)))
    for s, v in ((0, 1), (3, .5), (4, .8), (8, .9), (11, .5), (12, .8), (14, .6), (15, .7)) if b % 2 else ((0, 1), (4, .7), (8, .9), (12, .7)):
        S.put('timp', b, s, TM(f, s % 3) * v)
S.put('timp', 7, 8, TM(73.4, 1)); S.put('timp', 7, 10, TM(73.4, 2)); S.put('timp', 7, 12, TM(73.4, 0) * 1.1)
S.drums('snare', [1, 3, 5], ['........o.oooxox'], lambda v, k: snare(200, .1, .14, .7, .8, 5000, .4, 1.4, seed=k) * v)
S.drums('snare', [7], ['........x.x.x...'], lambda v, k: snare(200, .1, .14, .7, .8, 5000, .4, 1.4, seed=k) * v)
roll(S, 'snare', 7, 4, lambda v, k, u: snare(195, .08, .1, .6, .7, 5000, seed=k), .3)
for b, f in ((0, 1), (2, .5), (4, .9), (6, 1), (8, .9), (12, .6)):
    S.put('fx', b, 0, cymbal('crash', b % 3) * f)
S.put('fx', 0, 0, boom(36.7, 2.2), gain=.8)
S.put('fx', 6, 0, boom(36.7, 2.6), gain=.9)
v = [*range(8, 16)]
S.drums('kick', v, ['x...x...x...x...'], lambda v, k: kick(49, 175, .024, .22, .045, .3, 1.8) * v, is_kick=True, vary=0)
S.drums('clap', v, ['....x.......x...'], lambda v, k: clap(k, .14) * v)
S.drums('hats', v, ["x,o'x,o-x,o'x,oo"], lambda v, k: hat(.02 + .02 * v, 6900, k) * v, human=1.6, vary=.12)
S.drums('hats', v, ['..x...x...x...x.'], lambda v, k: hat(.08, 6200, k, tone=.7) * v, tag='o')
bc = [(0, 1.7, 0, 1), (2, .8, 12, .6), (4, 1.6, 0, .75), (6, .9, 12, .85), (8, 1.7, 0, .95), (10, .8, 12, .7), (12, 1.6, 7, .78), (14, .9, 'app', .85), (15, .8, 'app', .6)]
bass(S, 'bass', 8, 16, [bc], funk_bass)
vp = mel("""A4:2 D5:2 F#5!:6 E5:2 F#5:2 E5:2 | E5:3 D5:1 C#5:6 _:2 A4:2 C#5:2 | A4:2 D5:2 A5!:6 F#5:2 E5:2 D5:2 | F#5:3 E5:1 D5:8 _:4 |
            A4:2 D5:2 F5!:6 E5:2 F5:2 A5:2 | G5:6 E5:2 D5:4 C5:4 | A4:2 D5:2 F#5!:6 E5:2 F#5:2 A5:2 | B5:6 A5:2 F#5:4 E5:4""")
S.line('brass', 8, vp, BRS, .8, register='vamp')
S.line('bells', 8, [(s, l, m + 12, v, None) for s, l, m, v, g in vp], lambda m, d, v, g, k: bell(m, .9, v, 2.0, 1.6))
S.line('bells', 0, [(s, l, m + 12, v * .8, None) for s, l, m, v, g in fan if l >= 4], lambda m, d, v, g, k: bell(m, 1.2, v, 3.5, 1.4))
prev = None
for b in range(8, 16):
    for s, l in ((0, 2.6), (3, 2.6), (6, 3.4), (10, 1.6), (12, 1.6), (14, 1.7)):
        prev = S.chord_at(b + s / 16 + 1e-4).voicing(prev, 58, 77, 4)
        for m in prev:
            S.put('saws', b, s, S.get(('sw', m, l), lambda: ssaw(m, l * S.st, .8, 18, 7, 7500, .003, .07, m)))
S.put_end('fx', 16, 0, rev_cym(S.bar, 1), gain=.7)

if __name__ == '__main__':
    S.mix()
