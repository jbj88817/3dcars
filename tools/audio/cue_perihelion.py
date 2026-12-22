"""PERIHELION: grand cosmic electro/trance in G minor, 138 BPM. The Afterglow motif becomes the drop hook, lydian over the VI chord."""
from parts import *

S = Song('perihelion', 138, intro=4, loop=64, key='G minor', target=-12.2)
A, A2, BR, BU, DR, DR2, E, D3, END = 4, 12, 20, 28, 36, 44, 52, 60, 68
S.sections = [['intro', 0], ['A', A], ['A2', A2], ['break', BR], ['build', BU], ['drop', DR], ['drop2', DR2], ['electro', E], ['drop3', D3]]
S.dyn = dict(intro=-1.5, A=-3.4, A2=-2.6, build=-2.6, drop=.4, drop2=.7, electro=-.4, drop3=1.0, **{'break': -3.2})
S.dips = [(DR - .5, DR, -15), (D3 - .25, D3, -12)]
S.set_chords(0, 'Gmadd9 Ebmaj7#11', 2)
S.set_chords(A, 'Gm9 Ebmaj7 Cm9 D7sus;D', 2)
S.set_chords(A2, 'Gm9 Ebmaj7 Abmaj7 D7sus;D', 2)
S.set_chords(BR, 'Ebmaj9 F6 Gm9 Bb/D | Ebmaj9 Cm9 Abmaj7 D7sus')
S.set_chords(BU, 'Ebmaj9 F6 Gm9 Bb/D | Cm9 Ebmaj7 D7sus D')
S.set_chords(DR, 'Gm Ebmaj7 Bb F | Gm Ebmaj7 Abmaj7 D')
S.set_chords(DR2, 'Gm Ebmaj7 Bb F/A | Gm Ebmaj7 Cm9 D7sus;D')
S.set_chords(E, 'Gm . Gm Ab | Gm . Ebmaj7 D7b9')
S.set_chords(D3, 'Ebmaj7 F Gm Bb/D | Ebmaj7 F Abmaj7 D7sus;D')

S.reverb('plate', rt=1.9, pre=.02, size=1.1, bright=9000, hp=300, seed=32)
S.reverb('cosmos', rt=5.2, pre=.045, size=2.4, bright=7000, hp=240, er=.25, seed=33)
S.reverb('room', rt=.6, pre=.004, size=.6, bright=9500, hp=250, er=.8, seed=31)
S.delay('dot', 3, fb=.48, lp=5200, hp=400, rev=('cosmos', -9))
S.delay('eight', 2, fb=.35, lp=5000, hp=500)

# ───────────── tracks ─────────────
S.track('kick', 'base', -17.2, chain=lambda x: saturate(eq(x, ('peak', 49, -3, 1.4), ('peak', 75, 1.5, 1.2), ('peak', 110, 1.5, 1), ('peak', 4200, 3.5, 1)), 1.7, os=2))
S.track('bass', 'base', -18.0, duck=.72, mono_below=250, chain=lambda x: saturate(eq(x, ('hp', 32, 2), ('peak', 50, -2, 1.2), ('peak', 110, 3, .9), ('peak', 900, 2.5, .9)), 1.6, os=2))
S.track('choir', 'base', -22.5, duck=.5, width=1.15, sends={'cosmos': -5}, chain=lambda x: eq(x, ('hp', 170, 2), ('peak', 2800, 3, .8), ('hs', 7000, 2)))
S.track('pad', 'base', -25.0, duck=.7, width=1.35, sends={'cosmos': -9}, chain=lambda x: phaser(eq(x, ('hp', 150, 2), ('hs', 5000, 1.5)), S.lfo(16), 300, 3000, 4, mix=.3))
arp_lp = S.curve([(0, 600), (4, 1200), (12, 3200), (20, 7000), (28, 1800), (35.9, 9000), (36, 9000), (52, 9000), (53, 3000), (60, 9000), (68, 1200)])
S.track('arp', 'base', -22.3, duck=.45, sends={'dot': -9, 'cosmos': -14}, chain=lambda x: svf(eq(x, ('hp', 260, 2)), arp_lp, 1.1))
S.track('bell', 'base', -21.0, duck=.25, width=1.2, sends={'cosmos': -6, 'dot': -10}, chain=lambda x: eq(x, ('hp', 300, 2), ('peak', 3000, 2, 1)))
S.track('piano', 'base', -21.5, duck=.2, sends={'cosmos': -9, 'plate': -13}, chain=lambda x: eq(x, ('hp', 120, 2), ('peak', 350, -2, 1), ('peak', 3200, 3, .8)))

S.track('clap', 'drive', -19.6, sends={'plate': -12, 'room': -14}, chain=lambda x: eq(x, ('peak', 220, 2.5, 1), ('peak', 2000, 1.5, 1)))
S.track('hats', 'drive', -27.5, sends={'room': -18}, chain=lambda x: eq(x, ('hp', 4500, 2)))
S.track('ohat', 'drive', -25.0, duck=.4, chain=lambda x: eq(x, ('hp', 3800, 2)))
S.track('saws', 'drive', -19.4, duck=.62, width=1.25, sends={'plate': -13, 'cosmos': -15}, chain=lambda x: eq(compress(x, -20, 2.5, .01, .1), ('hp', 170, 2), ('peak', 320, -2, 1), ('peak', 3500, 1.5, .8), ('hs', 9000, 2)))
S.track('lead', 'drive', -14.9, duck=.25, width=1.1, sends={'plate': -12, 'dot': -11, 'cosmos': -14}, chain=lambda x: eq(compress(x, -20, 2.5, .008, .1), ('hp', 300, 2), ('peak', 800, -1.5, 1), ('peak', 3200, 2.5, .9), ('hs', 9000, 1.5)))
S.track('riff', 'drive', -20.5, duck=.3, sends={'dot': -9, 'plate': -13, 'cosmos': -14}, chain=lambda x: svf(eq(x, ('hp', 280, 2), ('peak', 3000, 2, 1)), S.curve([(0, 900), (4, 1100), (12, 5000), (19.9, 9000), (68, 9000)]), .9))
S.track('growl', 'drive', -19.5, duck=.55, mono_below=250, sends={'room': -14, 'plate': -18}, chain=lambda x: eq(x, ('hp', 90, 2), ('peak', 2000, 1.5, 1)))
S.track('strings', 'drive', -22.5, duck=.45, width=1.2, sends={'cosmos': -8}, chain=lambda x: eq(x, ('hp', 260, 2), ('hs', 7000, 1)))
S.track('snare', 'drive', -22.0, sends={'plate': -9})
S.track('perc', 'drive', -27.0, sends={'room': -9, 'dot': -14})
S.track('fx', 'drive', -22.5, sends={'cosmos': -8})

S.track('ride', 'peak', -25.5, duck=.4, chain=lambda x: eq(x, ('hp', 3000, 2)))
S.track('saws2', 'peak', -20.0, duck=.6, width=1.5, sends={'cosmos': -11}, chain=lambda x: eq(x, ('hp', 450, 2), ('hs', 8000, 2)))
S.track('lead8', 'peak', -22.0, duck=.25, width=1.35, sends={'dot': -10, 'cosmos': -11}, chain=lambda x: eq(x, ('hp', 600, 2), ('hs', 9000, 1)))
S.track('gate', 'peak', -22.5, duck=.4, sends={'eight': -10, 'cosmos': -13}, chain=lambda x: eq(x, ('hp', 500, 2), ('peak', 4000, 2, 1)))
S.track('toms', 'peak', -23.0, sends={'plate': -11, 'cosmos': -14})
S.track('choir2', 'peak', -22.5, duck=.4, width=1.2, sends={'cosmos': -6}, chain=lambda x: eq(x, ('hp', 350, 2), ('peak', 2800, 2.5, 1)))
S.track('pfx', 'peak', -23.0, sends={'cosmos': -8})

# ───────────── drums ─────────────
K = lambda v, k: kick(49, 230, .021, .27, .06, .55 * v, 2.3, .46, knock=.3) * v
beat = [b for b in range(A, END) if not (BR <= b < DR)]
S.drums('kick', [b for b in beat if b not in (E + 3, E + 7)], ['x...x...x...x...'], K, is_kick=True, vary=0)
S.drums('kick', [E + 3, E + 7], ['x...x...x.x.....'], K, is_kick=True, vary=0)
S.drums('kick', [*range(BU, BU + 4)], ['x...x...x...x...'], K, is_kick=True, vary=0)
S.drums('kick', [BU + 4, BU + 5], ['x.x.x.x.x.x.x.x.'], K, is_kick=True, vary=0)
S.drums('clap', [b for b in beat if b >= A + 4], ['....x.......x...'], lambda v, k: clap(k + 3, .15) * v, vary=.02)
S.drums('snare', [b for b in beat if b >= DR], ['....x.......x...'], lambda v, k: snare(188, .14, .17, .85, .9, 4600, .5, 1.8, seed=k) * v, vary=.02)
S.drums('hats', [b for b in beat], ['x,ooo,oox,ooo,oo', 'x,ooo,oox,oo-xoo'], lambda v, k: hat(.016 + .022 * v, 7000, k) * v, pan_=.15, human=1, vary=.12)
S.drums('ohat', [b for b in beat if b >= A + 4], ['..x...x...x...x.'], lambda v, k: hat(.095, 6200, k, 1.5, tone=.8) * v)
S.drums('perc', [b for b in beat if b >= A2], ['...-..-....-..-.', '...-..-..-.-..o.'], lambda v, k: rim(k, 1900) * v, pan_=-.45, human=1.5)
S.drums('perc', [b for b in beat if b >= A2], ['-.....,...-.....', '..,...-.....,..-'], lambda v, k: conga(290, 'mute' if v < .4 else 'open', k) * v, pan_=.4, human=1.5, tag='c')
S.drums('ride', [*range(DR, E), *range(D3, END)], ['x.o.x.o.x.o.x.o.'], lambda v, k: cymbal('ride', k, 1.0) * v, rr=3, pan_=.25)
S.drums('toms', [DR + 7, E - 1, END - 1, A2 - 1], ['........o.oo.xxx'], lambda v, k: tom(92 + 26 * ((k * 7) % 4), .22, k) * v, pan_=0)
S.drums('toms', [*range(BR + 4, BU)], ['x.....o.x...o...'], lambda v, k: tom(74, .5, k, 1.2) * v, tag='big')
S.drums('toms', [*range(DR, E, 2), *range(D3, END, 2)], ['............-.o.'], lambda v, k: tom(110 + 20 * k, .16, k) * v, tag='g')
rl = lambda v, k, u: snare(190 + 90 * u, .09, .1 + .05 * u, .65, .8, 4800 + 2200 * u, seed=k)
roll(S, 'snare', DR, 28, rl, .12)
roll(S, 'snare', D3, 8, rl, .2)
for b, f in ((A, .8), (A2, .7), (BR, .8), (BU, .6), (DR, 1.1), (DR + 4, .5), (DR2, .9), (E, .8), (D3, 1.0)):
    S.put('fx', b, 0, cymbal('crash', b % 3) * f)

# ───────────── bass ─────────────
def tb(m, d, v, g):   # rolling trance bass with sub
    x = saw_bass(m, d, v, 210, 2300, .07, .3, 2.2, 1, 3, 7)
    s = sub(m, d, v, 1.4, None, r=.02)
    n = max(len(x), len(s))
    return np.pad(x, (0, n - len(x))) * .8 + np.pad(s, (0, n - len(s))) * .75
off = [(1, .9, 0, .62), (2, .95, 0, .95), (3, .9, 0, .7), (5, .9, 0, .62), (6, .95, 0, .95), (7, .9, 12, .7), (9, .9, 0, .62), (10, .95, 0, .95), (11, .9, 0, .7), (13, .9, 0, .62), (14, .95, 0, .95), (15, .9, 'app', .7)]
off2 = [(1, .9, 0, .62), (2, .95, 0, .95), (3, .9, 0, .7), (5, .9, 0, .62), (6, .95, 12, .95), (7, .9, 0, .7), (9, .9, 0, .62), (10, .95, 0, .95), (11, .9, 12, .7), (13, .9, 7, .62), (14, .95, 0, .95), (15, .9, 12, .8)]
bass(S, 'bass', A, BR, [off, off, off, off2], tb, lo=30)
LG = lambda m, d, v, g: sub(m, d, v, 1.5, g, .05) * .8 + eq(ladder(supersaw(float(mtof(m)), secs(d + .04), 3, 8, 0, 2)[:, 0], 520, .2, 2.0), ('hp', 60, 2)) * .5 * adsr(secs(d + .04), d, .01, 9, 1, .03)
bass(S, 'bass', BR + 4, BU, [[(0, 15.6, 0, .7)]], lambda m, d, v, g: sub(m, d, v, 1.4), lo=30)
bass(S, 'bass', BU, BU + 4, [[(0, 15.6, 0, .75)]], lambda m, d, v, g: sub(m, d, v, 1.6), lo=30)
bass(S, 'bass', DR, E, [off, off2, off, off2], tb, lo=30)
bass(S, 'bass', D3, END, [off2, off, off2, off], tb, lo=30)

# ───────────── choir, pads, strings, piano ─────────────
def choir_spans(tr, a, b, vw, lo, hi, v=.7, n=4, att=.35):
    prev = None
    for k, ln, ch in S.spans(a, b):
        prev = ch.voicing(prev, lo, hi, n)
        for j, m in enumerate(prev):
            S.put(tr, int(k), (k % 1) * 16, S.get(('ch', m, ln, vw, v, att), lambda: choir(m, ln * S.bar, v, vw, att, .8, 5, 5)), pan_=(j / (n - 1) - .5) * .5)
choir_spans('choir', 0, A, 'oo', 50, 70)
choir_spans('choir', A, BR, 'oh', 50, 69, .55)
choir_spans('choir', BR, DR, 'ah', 53, 75, .85, 5)
choir_spans('choir', DR, E, 'ah', 55, 74, .6)
choir_spans('choir', D3, END, 'ah', 55, 76, .75)
pads(S, 'pad', 0, E, lambda V, d: pad(V, d, .7, .5, 1.0, 2200, 15, V[0], .4), 50, 72, 4)
pads(S, 'pad', E, D3, lambda V, d: pad(V, d, .5, .3, .6, 1300, 15, V[0], .4), 50, 70, 4)
pads(S, 'pad', D3, END, lambda V, d: pad(V, d, .75, .3, .9, 2800, 15, V[0], .4), 50, 74, 4)
STR = lambda m, d, v, g, k: strings(m, d, v, .16, .4, k, legato_from=g, bright=5200)
S.line('strings', BR + 4, mel('Bb4:8 D5:8 | Eb5:16 | Eb5:8 G5:8 | A5:8 G5:4 F5:4 | G5:16 | A5:16 | Bb5:16 | D6:8 F6:8 | Eb6:8 D6:4 C6:4 | D6:8 Eb6:8 | G6:16 | F#6:12 _:4'), STR, register='strings')
S.line('strings', BR + 4, mel('G4:16 | C5:16 | C5:16 | D5:16 | Eb5:16 | F5:16 | G5:16 | F5:16 | G5:16 | Bb5:16 | A5:16 | A5:12 _:4'), STR, .7)
S.line('strings', DR2, mel('D6:16 | D6:8 C6:8 | D6:16 | C6:16 | Bb5:16 | Bb5:8 G5:8 | Eb6:16 | G5:8 F#5:8'), STR, .8, register='strings')
S.line('strings', D3, mel('G5:8 Bb5:8 | A5:8 C6:8 | Bb5:8 D6:8 | F6:16 | Eb6:8 D6:8 | C6:16 | C6:8 Eb6:8 | D6:8 F#5:8'), STR, .85, register='strings')
theme = mel("""D5:4 G5:4 Bb5!:6 A5:2 | A5:8 F5:4 C5:4 | D5:4 G5:4 Bb5:4 D6!:4 | ~C6:4 Bb5:4 F5:8 |
               G5:4 Bb5:4 F6!:6 D6:2 | Eb6:8 D6:4 C6:4 | C6:6 Bb5:2 G5:4 Eb5:4 | G5:8 A5:8""")
PN = lambda m, d, v, g, k: piano(m, max(.5, d * 1.3), v, k % 3)
S.line('piano', BR, theme, PN, human=5, register='theme')
S.line('piano', BR, [(s, l, m - 12, v * .7, None) for s, l, m, v, g in theme], PN, .7, human=5)
for b, ln, ch in S.spans(BR, BU):
    V = [ch.bass_note(36), ch.bass_note(36) + 7 if (ch.root + 7) % 12 in ch.pcs else ch.bass_note(48)] + ch.voicing(None, 55, 72, 3)
    for i, s in enumerate((0, 2, 4, 6, 8, 10, 12, 14)):
        m = V[(0, 1, 2, 3, 4, 3, 2, 1)[i]]
        S.put('piano', int(b), s, piano(m, .9, .42 + .12 * (i == 0), i % 3), .62, human=5)
BLf = lambda m, d, v, g, k: bell(m, max(1.6, d * 2), v, 3.5, 1.3)
S.line('bell', BU, [(s, l, m, v, g) for s, l, m, v, g in theme if s < 64], BLf, human=3)
S.line('bell', BU + 4, mel('Eb6:6 D6:6 C6:4 | D6:6 Bb5:6 G5:4 | G5:4 A5:4 C6:4 D6:4 | D6:4 F#6:4 A6:8'), BLf, human=3, register='bell')
S.line('bell', 0, mel('D5:6 G5:6 Bb5:4 | A5:16 | D5:6 G5:6 D6:4 | A5:16'), BLf, .9, human=4, register='intro')
S.line('bell', A2, mel('_:16 | _:8 D6:3 Bb5:3 A5:2 | G5:16 | _:8 Bb5:3 G5:3 D5:2 | C6:16 | _:8 Eb6:3 C6:3 G5:2 | A5:12 G5:4 | F#5:16'), BLf, .8, human=3, register='bellA')

# ───────────── arps ─────────────
AP = lambda m, d, v: pluck(m, .11, v, 6000, .055, 9, 2, 'saw', 3, .3, r=.09)
arp(S, 'arp', 0, A, [0, 1, 2, 3, 4, 3, 2, 1], AP, 62, 88, 1, 'x-o-x-o-')
arp(S, 'arp', A, BR, [0, 2, 4, 1, 3, 5, 2, 4, 6, 3, 5, 2, 4, 1, 3, 2], AP, 62, 90, 1, 'x-ox-ox-')
arp(S, 'arp', BU, DR, [0, 2, 4, 6, 1, 3, 5, 7], AP, 62, 90, 1, 'x-o-x-o-')
arp(S, 'arp', DR, E, [0, 2, 4, 1, 3, 5, 2, 4, 6, 3, 5, 2, 4, 1, 3, 2], AP, 62, 90, 1, 'x-ox-ox-')
arp(S, 'arp', E, D3, [0, None, 0, 1, None, 2, None, 1], AP, 62, 84, 1, 'xxxx')
arp(S, 'arp', D3, END, [0, 2, 4, 6, 1, 3, 5, 7, 2, 4, 6, 3, 5, 1, 3, 2], AP, 62, 90, 1, 'x-ox-ox-')

# ───────────── the hook ─────────────
hook1 = mel("""D5:3 G5:3 Bb5!:4 A5:4 G5:2 | G5:6 F5:2 D5:4 Bb4:4 | D5:3 F5:3 D6!:4 C6:4 Bb5:2 | A5:6 C6:2 A5:4 F5:4 |
               D5:3 G5:3 Bb5!:4 A5:4 G5:2 | Bb5:6 D6:2 G5:8 | Eb6!:6 D6:2 C6:4 G5:4 | A5:6 F#5:2 A5:4 D6:4""")
hook2 = mel("""D5:3 G5:3 Bb5!:4 A5:4 G5:2 | G5:6 Bb5:2 D6:4 Eb6:4 | D6:3 Bb5:3 F6!:4 D6:4 Bb5:2 | C6:6 A5:2 C6:4 F6:4 |
               G6!:6 F6:2 D6:4 Bb5:4 | Bb5:6 D6:2 G5:4 Bb5:4 | Eb6:6 D6:2 C6:4 G5:4 | A5:4 G5:4 F#5:4 A5:4""")
hook3 = mel("""Bb5:3 D6:3 G6!:4 F6:4 D6:2 | C6:6 A5:2 C6:4 F5:4 | D5:3 G5:3 Bb5!:4 A5:4 G5:2 | F5:6 D5:2 Bb5:8 |
               Bb5:3 D6:3 G6!:4 F6:4 Eb6:2 | F6:6 C6:2 A5:4 C6:4 | Eb6:6 C6:2 G5:4 C6:4 | D6:4 G5:4 F#5:4 _:4""")
# opening riff: the motif broken into syncopated plucks, a promise of the drop
riff1 = mel("""D5:3 G5:3 Bb5:2 _:2 A5:3 G5:3 | _:4 F5:2 G5:2 D5:4 _:4 | D5:3 G5:3 Bb5:2 _:2 D6:3 Bb5:3 | _:4 A5:2 Bb5:2 G5:4 _:4 |
               C5:3 Eb5:3 G5:2 _:2 F5:3 Eb5:3 | _:4 D5:2 Eb5:2 C5:4 _:4 | D5:3 G5:3 A5:2 _:2 C6:3 A5:3 | F#5:4 A5:4 D6:4 _:4""")
riff2 = mel("""D5:3 G5:3 Bb5:2 _:2 A5:3 G5:3 | _:4 F5:2 G5:2 D5:4 _:4 | D5:3 G5:3 Bb5:2 _:2 D6:3 Bb5:3 | _:4 A5:2 Bb5:2 G5:4 _:4 |
               C5:3 Eb5:3 Ab5:2 _:2 G5:3 Eb5:3 | _:4 C5:2 Eb5:2 G5:4 _:4 | D5:3 G5:3 A5:2 _:2 C6:3 A5:3 | F#5:4 A5:4 D6:4 _:4""")
PR = lambda m, d, v, g, k: pluck(m, .2, v, 6500, .075, 12, k % 4, 'saw', 5, .3, r=.12, width=.9)
S.line('riff', A, riff1, PR, .8, human=1.5, register='riff')
S.line('riff', A2, riff2, PR, 1, human=1.5, register='riff')

def SL(m, d, v, g, k):
    x = ssaw(m, d, v, 19, 7, 9500, .004, .14, k)
    y = st(soft_lead(m, d, v, None, shape='square', fc=5200, det=5, vib=10)) * .45
    z = ssaw(m - 12, d, v, 12, 5, 5200, .004, .12, k + 9) * .4
    n = max(len(x), len(y), len(z))
    return sum(np.pad(q, ((0, n - len(q)), (0, 0))) for q in (x, y, z))
S.line('lead', DR, hook1, SL, gate=.9, register='hook1')
S.line('lead', DR2, hook2, SL, gate=.9, register='hook2')
S.line('lead', D3, hook3, SL, gate=.9, register='hook3')
S.line('bell', DR, hook1, lambda m, d, v, g, k: bell(m, max(.7, d * 1.3), v, 2.0, 1.8), .9)
S.line('bell', DR2, hook2, lambda m, d, v, g, k: bell(m, max(.7, d * 1.3), v, 2.0, 1.8), .9)
S.line('bell', D3, [(s, l, m - 12, v, g) for s, l, m, v, g in hook3], lambda m, d, v, g, k: bell(m, max(.7, d * 1.3), v, 2.0, 1.8), .9)
S.line('lead', A2 + 4, mel('_:8 C6:3 Bb5:3 G5:2 | Eb5:8 _:8 | _:8 G5:3 A5:3 C6:2 | ~D6:10 _:6'), SL, .55, register='tease')
L8 = lambda m, d, v, g, k: ssaw(m, d, v, 24, 7, 12000, .004, .12, k + 3)
S.line('lead8', DR, [(s, l, m + 12, v * .85, None) for s, l, m, v, g in hook1], L8, gate=.9)
S.line('lead8', DR2, [(s, l, m + 12 if m < 82 else m, v * .85, None) for s, l, m, v, g in hook2], L8, gate=.9)
# descant for the final drop
S.line('lead8', D3, mel("""G5:16 | A5:8 C6:8 | Bb5:8 D6:8 | D6:8 F6:8 | G6:16 | A6:8 F6:8 | G6:8 Eb6:8 | D6:8 A5:8"""), L8, .95)

# supersaw chords: syncopated, voiced wide
prev = None
rh = [[(0, 2.6), (3, 2.6), (6, 3.6), (10, 1.6), (12, 1.6), (14, 1.7)], [(0, 2.6), (3, 2.6), (6, 1.6), (8, 3.4), (12, 3.4)]]
for i, b in enumerate([*range(DR, E), *range(D3, END)]):
    for s, l in rh[i % 2]:
        ch = S.chord_at(b + s / 16 + 1e-4)
        prev = ch.voicing(prev, 58, 77, 4)
        root = ch.bass_note(43)
        for j, m in enumerate(prev + [root]):
            S.put('saws', b, s, S.get(('sw', m, l), lambda: ssaw(m, l * S.st, .8, 21, 7, 8200, .003, .07, m)), .62 if j == 4 else 1)
            if j < 4:
                S.put('saws2', b, s, S.get(('sw2', m, l), lambda: ssaw(m + 12, l * S.st, .8, 28, 7, 12000, .003, .07, m + 1)))
# long filtered saws through the build
for k, ln, ch in S.spans(BU, DR):
    V = ch.voicing(prev, 58, 77, 4)
    u = (k - BU) / 8
    for m in V:
        S.put('saws', int(k), (k % 1) * 16, ssaw(m, ln * S.bar, .75, 20, 7, 500 + 7500 * u ** 1.6, .02, .1, m), .55 + .4 * u)
# trance gate in A2 and the electro bridge
gp = 'x.xx.xx.x.xx.x.x'
for b in [*range(A2, BR), *range(E, D3)]:
    for s, c in enumerate(gp):
        if c == 'x':
            V = S.chord_at(b + s / 16 + 1e-4).voicing([67, 70, 74], 65, 82, 3)
            for m in V:
                S.put('gate', b, s, S.get(('gt', m), lambda: ssaw(m, .055, .8, 22, 5, 9000, .002, .05, m)), pan_=.35 if s % 2 else -.35)

# electro bridge: growling riff with holes
g1 = [[(0, 2.6, 0, 'stab'), (3, 1.5, 0, 'yoi'), (6, 1.5, 12, 'stab'), (8, 2.6, 0, 'wow'), (11, 1, 10, 'stab'), (12, 3.4, 0, 'yoi')],
      [(0, 1.5, 0, 'stab'), (2, 1, 0, 'stab'), (3, 2.6, 3, 'wow'), (6, 1.5, 0, 'stab'), (8, 1, 12, 'stab'), (10, 1, 10, 'stab'), (11, 1, 7, 'stab'), (12, 3.4, 0, 'trill')]]
for i, b in enumerate(range(E, D3)):
    for s, l, iv, sh in g1[i % 2]:
        ch = S.chord_at(b + s / 16 + 1e-4)
        r0 = ch.bass_note(31)
        if iv in (3, 10) and (ch.root + iv) % 12 not in ch.pcs + [(ch.root + 2) % 12]:
            iv = 12
        S.put('growl', b, s, S.get(('gw', r0 + iv, l, sh), lambda: neuro(r0 + iv + 12, l * S.st * .92, .95, sh, 3, 138 / 60 * 3)))
        S.put('bass', b, s, S.get(('gs', r0 + iv, l), lambda: sub(r0 + (iv if iv < 12 else iv - 12), l * S.st * .92, .95, 1.6, None, r=.02)))
choir_spans('choir2', DR, E, 'ah', 67, 84, .7, 3, .05)
choir_spans('choir2', D3, END, 'ah', 67, 86, .85, 3, .05)
for b, s, m in ((E + 1, 12, 74), (E + 3, 0, 80), (E + 5, 12, 77), (E + 7, 0, 81), (E + 7, 8, 78)):
    S.put('choir2', b, s, choir(m, .3, 1, 'ah', .02, .25, 3, 5), 1.3)

# ───────────── transitions ─────────────
S.put_end('fx', A, 0, riser(S.bar * 3, 5, 250, 7000))
S.put_end('fx', DR, 0, riser(S.bar * 8, 6, 180, 10000, 55, (2.3, 18.4)), gain=1.1)
S.put_end('pfx', DR, 0, riser(S.bar * 4, 8, 500, 12000, 67))
S.put_end('fx', D3, 0, riser(S.bar * 4, 9, 250, 10000, 55, (4.6, 18.4)))
for b in (A2, BR, DR2, E, END):
    S.put_end('fx', b, 0, rev_cym(S.bar * 1.2, b % 3), gain=.8)
S.put('fx', DR, 0, boom(49, 3.0), gain=1.2)
S.put('fx', BR, 0, boom(39, 3.2), gain=.9)
S.put('fx', BR, 0, downer(3.4, 2), gain=.7)
S.put('fx', D3, 0, boom(39, 2.2), gain=.9)
S.put('fx', E, 0, boom(49, 1.6), gain=.7)
S.master_eq = [('hp', 27, 2), ('peak', 49, -3, 1.6)]
S.solo = ('lead', 'bell', 'riff', 'piano')

if __name__ == '__main__':
    S.mix()
