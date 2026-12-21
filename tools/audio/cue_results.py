"""Results: relaxed winner's-lap house, 112 BPM, D major. Same harmony family as the Meridian chorus."""
from parts import *

S = Song('results', 112, intro=0, loop=16, key='D major', swing=.18, target=-14.5, tail=3.0)
A, B, END = 0, 8, 16
S.sections = [['A', A], ['B', B]]
S.dyn = dict(A=-.8, B=.3)
S.set_chords(A, 'Gmaj9 A13 F#m7 Bm9 | Em9 A13sus Dmaj9 Am9;D13')
S.set_chords(B, 'Gmaj9 A13 F#m7 B7b9 | Em9 Gm6 Dmaj9;Bm7 Em9;A13sus')
S.reverb('plate', rt=1.8, pre=.02, bright=9000, hp=280, seed=62)
S.reverb('room', rt=.7, pre=.005, size=.6, hp=220, er=.8, seed=61)
S.delay('dot', 3, fb=.4, lp=4200, hp=400, rev=('plate', -8))
S.track('kick', 'full', -19.0, chain=lambda x: saturate(eq(x, ('peak', 82, 2.5, 1)), 1.4, os=2))
S.track('bass', 'full', -18.4, duck=.5, mono_below=250, chain=lambda x: saturate(eq(x, ('hp', 34, 2), ('peak', 130, 3, .8), ('peak', 800, 2, 1)), 1.6, os=2))
S.track('snap', 'full', -23.5, sends={'room': -9, 'plate': -13})
S.track('hats', 'full', -29.5, sends={'room': -16}, chain=lambda x: eq(x, ('hp', 4200, 2)))
S.track('perc', 'full', -28.0, sends={'room': -9})
S.track('keys', 'full', -21.0, duck=.35, width=1.3, sends={'plate': -12}, chain=lambda x: chorus(eq(saturate(x, 1.4, 'tube', os=2), ('hp', 110, 2), ('peak', 850, -2, 1), ('peak', 3000, 3, .8)), phase=S.lfo(1), mix=.4))
S.track('pad', 'full', -26.5, duck=.5, width=1.4, sends={'plate': -9}, chain=lambda x: eq(x, ('hp', 160, 2)))
S.track('pluck', 'full', -20.0, duck=.1, sends={'plate': -11, 'dot': -10}, chain=lambda x: eq(x, ('hp', 280, 2), ('peak', 3200, 2.5, 1)))
S.track('lead', 'full', -19.5, duck=.1, sends={'plate': -11, 'dot': -12}, chain=lambda x: eq(x, ('hp', 280, 2), ('peak', 3000, 2, 1)))
S.track('spark', 'full', -28.0, duck=.3, sends={'dot': -8, 'plate': -10})
S.track('fx', 'full', -28.0, sends={'plate': -8})
al = [*range(END)]
S.drums('kick', al, ['x...x...x...x...'], lambda v, k: kick(49, 160, .025, .2, .04, .2, 1.6) * v, is_kick=True, vary=0)
S.drums('snap', al, ['....x.......x...'], lambda v, k: snap_(k) * v + clap(k, .1)[:len(snap_(k))] * v * .35, human=1.5)
S.drums('hats', al, ["x,o'x,o-x,o'x,o,", "x,o'x-o,x,o'x,oo"], lambda v, k: hat(.018 + .02 * v, 6900, k) * v, human=2, pan_=-.2, vary=.14)
S.drums('hats', [*range(4, END)], ['..x...x...x...x.'], lambda v, k: hat(.07, 6200, k, tone=.7) * v * .8, tag='o')
S.drums('perc', al, ['..-..,o..-..o.,.', '..-..,o.,-.o..-,'], lambda v, k: conga(232, 'open' if v > .6 else 'mute', k) * v, pan_=.35, human=3)
b1 = [(0, 2.6, 0, .9), (3, .8, 0, .4), (6, 1.4, 12, .7), (10, 2, 0, .85), (14, 1.8, 'app', .7)]
b2 = [(0, 1.6, 0, .9), (3, 2.2, 12, .7), (6, 1.5, 7, .65), (8, 1.4, 0, .8), (11, 1.4, 12, .65), (14, 1.8, 'app', .75)]
bass(S, 'bass', 0, END, [b1, b2, b1, b2], funk_bass)
comp(S, 'keys', 0, END, [[(0, 3.5, .66), (6, 1.4, .45), (10, 3.2, .6)], [(3, 2.4, .6), (10, 2.6, .58), (14, 1.8, .62)]], lambda m, d, v: epiano(m, d, v), 57, 77, 4, spread=.5)
pads(S, 'pad', 0, END, lambda V, d: pad(V, d, .7, .3, .6, 2400, 12, V[0], .3), 57, 78, 4)
h = mel("""A4:2 D5:2 F#5!:6 E5:2 F#5:2 E5:2 | E5:3 D5:1 C#5:6 _:6 | A4:2 D5:2 A5!:6 F#5:2 E5:2 D5:2 | F#5:3 E5:1 D5:8 _:4 |
           G5:4 F#5:2 E5:4 D5:2 E5:2 F#5:2 | E5:3 D5:3 B4:10 | D5:3 E5:3 F#5:4 E5:2 D5:4 | _:4 C5:2 D5:2 E5:4 F#5:4""")
h2 = mel("""B5!:6 A5:2 F#5:8 | _:4 E5:2 F#5:2 C#5:8 | A5!:6 F#5:2 E5:8 | F#5:4 D#5:4 A5:8 |
            B5!:6 A5:2 G5:4 F#5:4 | ~G5:4 Bb5:4 D6:6 Bb5:2 | A5:6 F#5:2 D5:4 A4:4 | B4:4 D5:4 E5:4 A5:4""")
S.line('pluck', A, h, lambda m, d, v, g, k: pluck(m, max(.18, d * .8), v, 4600, .09, 8, k % 5), human=2, register='A')
S.line('lead', B, h2, lambda m, d, v, g, k: talk_lead(m, d, v, g, vowels=(('oh', 'ah'), ('oo', 'ah'))[k % 2]), human=3, late=4, register='B')
arp(S, 'spark', B, END, [0, 2, 4, 1, 3, 5, 2, 4, 6, 3, 5, 2, 4, 1, 3, 0], lambda m, d, v: pluck(m, .1, v, 6000, .045, 6, 2, 'square', 1, .2, r=.1), 74, 98, 1, 'x-o,x-o-')
S.put('fx', B, 0, cymbal('crash', 1) * .8)
S.put('fx', 0, 0, cymbal('crash', 2) * .6)
S.put_end('fx', B, 0, rev_cym(S.bar, 1), gain=.7)
S.put_end('fx', END, 0, rev_cym(S.bar, 2), gain=.7)

if __name__ == '__main__':
    S.mix()
