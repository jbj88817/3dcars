"""Title: the Afterglow theme, D major, 100 BPM half-time. Dawn over an empty circuit."""
from parts import *

S = Song('title', 100, intro=4, loop=28, key='D major', target=-14.5, tail=4.0)
A, B, C, T, END = 4, 12, 20, 28, 32
S.sections = [['intro', 0], ['A', A], ['B', B], ['lift', C], ['tag', T]]
S.dyn = dict(intro=-2, A=-2.5, B=-.6, lift=.4, tag=-1.8)
S.set_chords(0, 'Dadd9 . Gmaj9 A9sus')
S.set_chords(A, 'Dadd9 Bm9 Gmaj9 A13sus | Dadd9 F#m7 Gmaj9 Gm6')
S.set_chords(B, 'Bm9 F#m7 Gmaj9 D/F# | Em9 F#m7 Gmaj9 A13sus;A13')
S.set_chords(C, 'Bbmaj9 C69 Dadd9 Bm9 | Bbmaj9 C69 Gmaj9 A13sus')
S.set_chords(T, 'Gmaj9 A9sus Dadd9 A9sus')
S.reverb('hall', rt=4.6, pre=.04, size=2.2, bright=7000, hp=220, er=.3, seed=41)
S.reverb('plate', rt=2.0, pre=.02, bright=9000, hp=280, seed=42)
S.delay('dot', 3, fb=.45, lp=4200, hp=400, rev=('hall', -8))

S.track('pad', 'full', -21.5, width=1.35, sends={'hall': -8}, chain=lambda x: phaser(eq(x, ('hp', 110, 2), ('peak', 420, -2, 1), ('hs', 5000, 2)), S.lfo(14), 300, 2600, 4, mix=.25))
S.track('choir', 'full', -24.5, width=1.15, sends={'hall': -4}, chain=lambda x: eq(x, ('hp', 200, 2), ('hs', 6000, 2)))
S.track('piano', 'full', -20.0, sends={'hall': -9, 'plate': -13}, chain=lambda x: eq(x, ('hp', 70, 2), ('peak', 330, -2, 1), ('peak', 3500, 3, .8)))
S.track('lead', 'full', -17.0, sends={'hall': -10, 'dot': -12}, chain=lambda x: chorus(eq(x, ('hp', 220, 2), ('peak', 850, -1.5, 1), ('peak', 3000, 2.5, .9)), phase=S.lfo(1), mix=.4))
S.track('strings', 'full', -21.8, width=1.2, sends={'hall': -7}, chain=lambda x: eq(x, ('hp', 180, 2), ('hs', 7000, 1)))
S.track('arp', 'full', -25.0, sends={'dot': -7, 'hall': -11}, chain=lambda x: svf(eq(x, ('hp', 300, 2)), S.curve([(0, 700), (4, 1400), (12, 3500), (20, 8000), (28, 3000), (32, 1400)]), 1.0))
S.track('sub', 'full', -20.0, mono_below=200, duck=.35, chain=lambda x: saturate(x, 1.5, os=2))
S.track('kick', 'full', -19.0, chain=lambda x: saturate(eq(x, ('peak', 85, 2, 1)), 1.4, os=2), sends={'plate': -20})
S.track('snare', 'full', -20.5, sends={'hall': -8, 'plate': -11})
S.track('hats', 'full', -30.0, sends={'plate': -14}, chain=lambda x: eq(x, ('hp', 4500, 2)))
S.track('toms', 'full', -24.0, sends={'hall': -9})
S.track('fx', 'full', -25.0, sends={'hall': -7})

th = mel("""A4:4 D5:4 F#5!:6 E5:2 | ~D5:10 B4:2 C#5:2 D5:2 | F#5:6 G5:2 F#5:4 D5:4 | E5:12 _:4 |
            A4:4 D5:4 A5!:6 F#5:2 | E5:8 C#5:4 E5:4 | D5:6 F#5:2 B5:6 A5:2 | ~G5:8 E5:4 D5:4""")
th2 = mel("""F#5:6 E5:2 D5:4 C#5:4 | E5:6 C#5:2 A4:8 | B4:4 D5:4 F#5:6 A5:2 | ~F#5:8 E5:4 D5:4 |
             G5!:6 F#5:2 E5:4 B4:4 | A5:6 G5:1 F#5:1 E5:4 C#5:4 | D5:4 F#5:4 B5!:8 | ~A5:8 G5:4 E5:4""")
lift = mel("""A4:4 D5:4 F5!:6 E5:2 | ~G5:6 E5:2 D5:4 C5:4 | A4:4 D5:4 F#5!:6 E5:2 | F#5:6 A5:2 ~D6!:8 |
              C6:6 A5:2 F5:4 D5:4 | E5:4 G5:4 D6:6 C6:2 | B5:6 A5:2 F#5:4 D5:4 | E5:8 A5:8""")
tag = mel("""B4:4 D5:4 F#5:6 E5:2 | D5:8 E5:8 | A4:4 D5:4 F#5:6 E5:2 | ~E5:12 _:4""")
PN = lambda m, d, v, g, k: piano(m, max(.6, d * 1.4), v, k % 3)
LD = lambda m, d, v, g, k: soft_lead(m, d, v, g, .07, 'saw', 3000, 18, 2, 9, .03, .22, breath=.05)
S.line('piano', A, th, PN, human=7, register='A')
S.line('piano', A, [(s, l, m - 12, v * .6, None) for s, l, m, v, g in th if l >= 4], PN, .7, human=8)
S.line('piano', T, tag, PN, human=7, register='tag')
S.line('piano', 0, mel('_:16 | _:16 | A4:4 D5:4 F#5:8 | E5:16'), PN, .8, human=7)
S.line('lead', B, th2, LD, human=4, register='B')
S.line('lead', C, lift, LD, 1.05, human=4, register='lift')
S.line('strings', C, lift, lambda m, d, v, g, k: strings(m, d, v, .06, .2, k, legato_from=g), .8, human=4)
S.line('strings', C, [(s, l, m - 12, v, None) for s, l, m, v, g in lift], lambda m, d, v, g, k: strings(m, d, v, .06, .2, k + 5), .6, human=4)
S.line('strings', B, mel('F#4:16 | A4:16 | B4:16 | A4:16 | B4:16 | C#5:16 | D5:16 | D5:8 C#5:8'), lambda m, d, v, g, k: strings(m, d, v, .25, .5, k), .6, register='str')
S.line('strings', B, mel('D4:16 | E4:16 | F#4:16 | F#4:16 | G4:16 | A4:16 | A4:16 | G4:16'), lambda m, d, v, g, k: strings(m, d, v, .25, .5, k), .5)
# broken-chord left hand
for b in [*range(A, C), *range(T, END), 0, 1, 2, 3]:
    ch = S.chord_at(b + 1e-3)
    V = [ch.bass_note(38)] + ch.voicing(None, 52, 69, 4)
    pat = ((0, 0), (3, 2), (6, 3), (8, 1), (11, 4), (14, 2)) if b % 2 == 0 else ((0, 0), (2, 1), (5, 3), (8, 2), (10, 4), (13, 3))
    for s, i in [(s, min(i, len(V) - 1)) for s, i in pat]:
        S.put('piano', b, s, S.get(('lh', V[i], s % 3), lambda: piano(V[i], 1.6, .42 if i else .55, s % 3)), .6 if b >= B else .75, human=7)
pads(S, 'pad', 0, END, lambda V, d: pad(V, d, .7, .9, 1.8, 1900, 13, V[0], .45), 50, 74, 5)
for a, b, vw, v in ((B, C, 'oo', .6), (C, T, 'ah', .85), (0, A, 'oo', .5)):
    prev = None
    for k, ln, ch in S.spans(a, b):
        prev = ch.voicing(prev, 57, 76, 4)
        for j, m in enumerate(prev):
            S.put('choir', int(k), (k % 1) * 16, S.get(('ch', m, ln, vw), lambda: choir(m, ln * S.bar, v, vw, .5, 1.0, 2, 5)), pan_=(j - 1.5) * .2)
arp(S, 'arp', 0, END, [0, 2, 4, 1, 3, 5, 2, 4, 6, 3, 1, 5], lambda m, d, v: pluck(m, .14, v, 4800, .07, 8, 2, r=.14), 62, 90, 1, 'x-ox-o-x')
SB = lambda m, d, v, g: sub(m, d, v, 1.5, g, .08, .08, .015)
bass(S, 'sub', B, C, [[(0, 15.4, 0, .9)], [(0, 9.4, 0, .9), (10, 5.5, 0, .75)]], SB, lo=30)
bass(S, 'sub', C, T, [[(0, 9.4, 0, .95), (10, 5.5, 0, .8)], [(0, 6, 0, .95), (6, 6, 0, .85), (12, 3.6, 7, .8, 1)]], SB, lo=30)
bass(S, 'sub', A + 4, B, [[(0, 15.4, 0, .6)]], SB, lo=30)
bass(S, 'sub', T, END, [[(0, 15.4, 0, .7)]], SB, lo=30)
K = lambda v, k: kick(46, 140, .03, .3, .06, .22, 1.6, .55) * v
S.drums('kick', [*range(B, C)], ['x.........x.....', 'x......-..x.....'], K, is_kick=True, vary=0)
S.drums('kick', [*range(C, T)], ['x.....x...x.....', 'x..x......x...-.'], K, is_kick=True, vary=0)
S.drums('snare', [*range(B, T)], ['........x.......', '........x......,'], lambda v, k: snare(172, .16, .2, .8, .75, 4200, .6, 1.5, seed=k) * v)
S.drums('snare', [*range(C, T)], ['........x.......'], lambda v, k: clap(k, .2) * v * .7, tag='cl')
S.drums('hats', [*range(B, T)], ['x,o,x,o,x,o,x,o-', 'x,o-x,o,x,ooxo-,'], lambda v, k: hat(.02 + .03 * v, 6800, k) * v, human=2.5, pan_=.2, vary=.14)
S.drums('hats', [*range(C, T)], ['..x...x...x...x.'], lambda v, k: shaker(v, k, True) * v * 1.2, human=2.5, pan_=-.3, tag='s')
S.drums('toms', [B - 1, C - 1, T - 1], ['........-.-.o.xx'], lambda v, k: tom(80 + 24 * k, .35, k, 1.0) * v, human=3)
S.drums('toms', [*range(C, T, 2)], ['x...............'], lambda v, k: tom(62, .7, k, 1.6) * v, tag='b')
for b, f in ((B, .7), (C, 1.0), (T, .5), (C + 4, .5)):
    S.put('fx', b, 0, cymbal('crash', b % 3) * f)
S.put_end('fx', C, 0, riser(S.bar * 2, 3, 250, 7000), gain=.8)
S.put_end('fx', B, 0, rev_cym(S.bar, 1), gain=.7)
S.put_end('fx', END, 0, rev_cym(S.bar, 2), gain=.4)
S.put('fx', C, 0, boom(46, 2.4), gain=.7)

if __name__ == '__main__':
    S.mix()
