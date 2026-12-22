"""BOREAL RIFT: melodic breaks into progressive house, E major with a lydian glint, 130 BPM. Struck ice, bowed ice, one human voice.
The Afterglow motif (5-1-3-2) is sung in the peaks; in the ice cave it freezes over with a minor third."""
from parts import *

S = Song('boreal', 130, intro=4, loop=64, key='E major', swing=.10, target=-12.5, tail=3.6)
A, A2, R, P1, P2, CV, BU, SUN, END = 4, 12, 20, 28, 36, 44, 52, 56, 68
S.sections = [['intro', 0], ['A', A], ['A2', A2], ['rise', R], ['peak1', P1], ['peak2', P2], ['cave', CV], ['build', BU], ['sun', SUN]]
S.dyn = dict(intro=-1.5, A=-3.0, A2=-2.0, rise=-2.2, peak1=.2, peak2=.5, cave=-3.4, build=-2.2, sun=.9)
S.dips = [(P1 - .25, P1, -13), (SUN - .5, SUN, -14)]
S.set_chords(0, 'Emaj9 F#/E', 2)
S.set_chords(A, 'Emaj9 F#/E C#m9 Amaj9;B13sus', 2)
S.set_chords(A2, 'Emaj9 G#m7 Amaj9 . | C#m9 B6 Amaj9 B13sus')
S.set_chords(R, 'F#m9 G#m7 Amaj9 B9sus;B', 2)
S.set_chords(P1, 'Amaj9 E/G# F#m9 C#m7 | Amaj9 E/G# B9sus B')
S.set_chords(P2, 'Amaj9 E/G# C#m9 B6 | F#m9 E/G# Amaj9 B9sus;B')
S.set_chords(CV, 'Cmaj7#11 G#m7 Dmaj7#11 F#m9', 2)
S.set_chords(BU, 'C#m9 E/G# Amaj9 B9sus;B')
S.set_chords(SUN, 'Amaj9 B6 C#m9 G#m7 | Amaj9 B/A G#m7 C#m9 | F#m9 E/G# Amaj9 B9sus;B')

S.reverb('room', rt=.55, pre=.004, size=.6, bright=9500, hp=230, er=.8, seed=51)
S.reverb('plate', rt=1.8, pre=.02, size=1.0, bright=9500, hp=280, seed=52)
S.reverb('canyon', rt=5.6, pre=.055, size=2.6, bright=8000, hp=240, er=.35, seed=53)
S.delay('dot', 3, fb=.46, lp=6000, hp=420, rev=('canyon', -9))
S.delay('qtr', 4, fb=.38, lp=4200, hp=400, rev=('canyon', -8))

# ───────────── tracks ─────────────
S.track('kick', 'base', -17.0, chain=lambda x: saturate(eq(x, ('peak', 57, -1.5, 1.4), ('peak', 100, 3.5, .9), ('peak', 3800, 3, 1)), 1.6, os=2))
S.track('sub', 'base', -18.6, duck=.6, mono_below=400, chain=lambda x: eq(saturate(eq(x, ('hp', 31, 2)), 2.6, 'tube', os=2), ('peak', 50, -1.5, 1.2), ('peak', 140, 4, .8)))
S.track('ice', 'base', -19.4, duck=.2, width=1.15, sends={'dot': -8, 'canyon': -8}, chain=lambda x: eq(x, ('hp', 380, 2), ('peak', 850, -2, .9), ('hs', 8000, 1.5)))
S.track('bow', 'base', -22.5, duck=.45, width=1.3, sends={'canyon': -6}, chain=lambda x: eq(x, ('hp', 150, 2), ('peak', 720, -3.5, .8), ('hs', 4000, 3)))
S.track('pad', 'base', -24.5, duck=.6, width=1.35, sends={'canyon': -10}, chain=lambda x: phaser(eq(x, ('hp', 140, 2), ('hs', 5000, 1.5)), S.lfo(16), 350, 3200, 4, mix=.28))
S.track('piano', 'base', -21.5, duck=.15, sends={'canyon': -9, 'plate': -12}, chain=lambda x: eq(x, ('hp', 110, 2), ('peak', 340, -2, 1), ('peak', 3300, 3, .8)))
S.track('bfx', 'base', -25.0, sends={'canyon': -7})

S.track('snare', 'drive', -18.8, sends={'room': -12, 'plate': -13}, chain=lambda x: eq(compress(x, -18, 2.5, .012, .09), ('peak', 205, 2, 1), ('peak', 3000, 1.5, .8)))
S.track('hats', 'drive', -26.6, sends={'room': -17}, chain=lambda x: eq(x, ('hp', 4300, 2)))
S.track('ohat', 'drive', -26.2, duck=.3, chain=lambda x: eq(x, ('hp', 3900, 2)))
S.track('perc', 'drive', -26.5, sends={'room': -10, 'dot': -13})
S.track('wide', 'drive', -17.8, duck=.55, width=1.3, sends={'plate': -18}, chain=lambda x: eq(x, ('hp', 95, 3), ('peak', 165, 3, 1), ('peak', 1400, 2, .8)))
arp_lp = S.curve([(0, 900), (A, 900), (A2, 1800), (R, 3000), (P1 - .1, 9500), (CV, 8000), (CV + .5, 1500), (SUN - .1, 9500), (END - 2, 9500), (END, 1200)])
S.track('arp', 'drive', -20.8, duck=.4, sends={'dot': -10, 'canyon': -14}, chain=lambda x: svf(eq(x, ('hp', 300, 2)), arp_lp, 1.0))
S.track('voice', 'drive', -13.9, duck=.12, sends={'plate': -12, 'dot': -13, 'canyon': -13}, chain=lambda x: eq(compress(x, -20, 2.5, .010, .12), ('hp', 210, 2), ('peak', 950, -4, .8), ('peak', 2700, 4.5, .8), ('hs', 9000, 2)))
S.track('strings', 'drive', -22.0, duck=.35, width=1.2, sends={'canyon': -8}, chain=lambda x: eq(x, ('hp', 230, 2), ('peak', 900, -2.5, .8), ('hs', 7000, 1)))
S.track('saws', 'drive', -19.6, duck=.62, width=1.3, sends={'plate': -13, 'canyon': -14}, chain=lambda x: eq(compress(x, -20, 2.5, .01, .1), ('hp', 180, 2), ('peak', 330, -2, 1), ('hs', 8500, 1.5)))
S.track('fx', 'drive', -23.0, sends={'canyon': -8})

S.track('ride', 'peak', -25.0, duck=.35, chain=lambda x: eq(x, ('hp', 3200, 2)))
S.track('brk', 'peak', -22.0, sends={'room': -10}, chain=lambda x: eq(compress(x, -22, 4, .004, .08), ('hp', 240, 2), ('peak', 4500, 2, .8)))
S.track('voice2', 'peak', -19.4, duck=.15, width=1.35, sends={'plate': -10, 'canyon': -10}, chain=lambda x: eq(x, ('hp', 260, 2), ('peak', 900, -3, .8), ('peak', 2900, 3, .9)))
S.track('high', 'peak', -20.4, duck=.25, width=1.35, sends={'dot': -10, 'canyon': -10}, chain=lambda x: eq(x, ('hp', 900, 2), ('hs', 9000, 1)))
S.track('saws2', 'peak', -18.0, duck=.6, width=1.5, sends={'canyon': -11}, chain=lambda x: eq(x, ('hp', 450, 2), ('hs', 8000, 1.5)))
S.track('choir', 'peak', -20.8, duck=.4, width=1.2, sends={'canyon': -6}, chain=lambda x: eq(x, ('hp', 300, 2), ('peak', 2800, 2.5, 1)))
S.track('glint', 'peak', -22.0, duck=.3, width=1.3, sends={'dot': -8, 'canyon': -9}, chain=lambda x: eq(x, ('hp', 1200, 2)))
S.track('toms', 'peak', -23.5, sends={'plate': -11, 'canyon': -13})

# ───────────── drums: broken beat, then four to the floor with the break riding on top ─────────────
K = lambda v, k: kick(55, 215, .022, .25, .055, .5 * v, 2.1, .46, knock=.3) * v
br_k = ['x.........x.....', 'x..o......x.....', 'x.........x..o..', 'x..o..x...x.....']
S.drums('kick', [*range(A, R)], br_k, K, is_kick=True, vary=0)
S.drums('kick', [*range(R, R + 4)], ['x.........x.....'], K, is_kick=True, vary=0)
S.drums('kick', [R + 4, R + 5], ['x...x...x...x...'], K, is_kick=True, vary=0)
S.drums('kick', [R + 6], ['x.x.x.x.x.x.x.x.'], K, is_kick=True, vary=0)
four = [b for b in (*range(P1, CV), *range(SUN, END)) if b not in (P2 - 1, END - 1)]
S.drums('kick', four, ['x...x...x...x...', 'x...x...x...x...', 'x...x...x...x...', 'x...x...x...x..o'], K, is_kick=True, vary=0)
S.drums('kick', [P2 - 1, END - 1], ['x...x...x.x..o..'], K, is_kick=True, vary=0)
S.drums('kick', [*range(CV + 4, BU)], ['x...............'], K, is_kick=True, vary=0)
S.drums('kick', [BU, BU + 1], ['x...x...x...x...'], K, is_kick=True, vary=0)
S.drums('kick', [BU + 2], ['x.x.x.x.x.x.x.x.'], K, is_kick=True, vary=0)
SN = lambda v, k: snare(196, .12, .16, .8, .95 * v, 5000, .5, 1.7, seed=k) * v
S.drums('snare', [*range(A, R)], ["....x..,.,..x..'", "....x..,.,..x.,-", "....x..,'-..x..,", '....x..,.-..x,-o'], SN, vary=.05)
S.drums('snare', [*range(R, R + 4)], ['........x.......', "........x.....,-"], SN, vary=.03)
S.drums('snare', four + [P2 - 1, END - 1], ['....x.......x...'], lambda v, k: layer((snare(196, .13, .17, .85, .95, 4800, .5, 1.8, seed=k), .8 * v), (clap(k + 2, .14), .5 * v)), vary=.02, tag='four')
S.drums('snare', [A2 - 1, P2 - 1, CV - 1], ['..........o,oxox'], SN, tag='fill')
S.drums('brk', four, ["..,..,.-.,-..,-.", ".,-..,.,.-,..-,-", "..,..,.-.,-.,-.,", ".,-.,-.,.-,o.-o,"], lambda v, k: snare(228, .07, .09, .6, .85 * v, 6000, .3, 1.7, seed=k + 3) * v, human=2, vary=.12)
S.drums('brk', four, ["-.o.-.x.-.o.-.x.", "-.o.-,x.-.o,-.x-"], lambda v, k: shaker(v, k) * v, human=2, vary=.15, pan_=.2, tag='s')
HH = lambda v, k: hat(.016 + .024 * v, 7200, k) * v
S.drums('hats', [*range(A, A + 4)], ["-.o.-.o.-.o.-.o,"], HH, human=1.8, pan_=-.15, vary=.14)
S.drums('hats', [b for b in (*range(A + 4, R), *four)], ["x'o,x-o'x,o-x'o,", "x,o'x-o,x'o,x-oo"], HH, human=1.5, pan_=-.15, vary=.14)
S.drums('hats', [*range(CV, BU)], ["..o...o...o...o."], HH, human=2, pan_=-.2, vary=.1, tag='c')
S.drums('ohat', [b for b in (*range(A2, R), *four)], ['..x...x...x...x.', '..x...x...x..,x.'], lambda v, k: hat(.10, 6400, k, tone=.75) * v, pan_=.08)
S.drums('ride', [b for b in (*range(P2, CV), *range(SUN, END))], ['x.o.x.o.x.o.x.o.'], lambda v, k: cymbal('ride', k, 1.1) * v, rr=3, pan_=.28)
# cracks in the ice: dry rim ticks thrown into the dotted delay, a different figure every other bar
S.drums('perc', [b for b in range(A, END) if b not in (P1 - 1, SUN - 1)], ['......-.........', '...........-..,.', '..............-.', '...-......,.....'], lambda v, k: rim(k, 2300) * v, pan_=.45, human=2)
S.drums('perc', [*range(A2, R), *four], ['..,...-....,..-.', '...,..-..,....o.'], lambda v, k: conga(330, 'mute' if v < .6 else 'open', k) * v, pan_=-.4, human=2, tag='c')
S.drums('toms', [*range(R, R + 6), *range(CV + 4, BU + 2)], ['x.....o...-.....', 'x.....o...o..-..'], lambda v, k: tom(82, .5, k, 1.2) * v, tag='big')
S.drums('toms', [P2 - 1, CV - 1, SUN + 7, END - 1], ['........o.-ox.xx'], lambda v, k: tom(98 + 28 * ((k * 7) % 4), .22, k) * v)
rl = lambda v, k, u: snare(196 + 80 * u, .09, .1 + .05 * u, .65, .8, 5000 + 2000 * u, seed=k)
roll(S, 'snare', P1, 14, rl, .10)
roll(S, 'snare', SUN, 12, rl, .12)
for b, f in ((A, .7), (A2, .6), (R, .6), (P1, 1.1), (P1 + 4, .45), (P2, .9), (P2 + 4, .45), (CV, .8), (SUN, 1.1), (SUN + 4, .5), (SUN + 8, .7)):
    S.put('fx', b, 0, cymbal('crash', b % 3) * f)

# ───────────── bass: pure sub in the centre, slow detuned width above it ─────────────
def sub_(m, d, v, g):
    return sub(m, d, v, 1.5, g, .06, r=.04)
def wide_(m, d, v, g):
    return reese(m + 12, d, v, 15, 950, None, 4, 1.8, .012, .08, .8)
b_a = [[(0, 9.5, 0, .85), (10, 5.6, 0, .75)], [(0, 5.6, 0, .8), (6, 3.6, 12, .5, 1), (10, 3.6, 0, .75), (14, 1.8, 'app', .6)]]
b_a2 = [[(0, 2.6, 0, .95), (3, 2.6, 0, .6), (6, 3.6, 12, .7, 1), (10, 3.6, 0, .85), (14, 1.8, 7, .6)], [(0, 5.6, 0, .9), (6, 1.6, 0, .55), (8, 1.6, 12, .6), (10, 3.6, 0, .85), (14, 1.8, 'app', .7)]]
b_r = [[(0, 15.6, 0, .85)]]
b_p = [[(2, 1.7, 0, .9), (6, 1.7, 0, .9), (8, .9, 12, .5), (10, 1.7, 0, .9), (13, .9, 12, .55), (14, 1.7, 0, .9)],
       [(2, 1.7, 0, .9), (5, .9, 12, .5), (6, 1.7, 0, .9), (10, 1.7, 0, .9), (12, .9, 7, .5), (14, 1.7, 'app', .85)],
       [(2, 1.7, 0, .9), (6, 1.7, 0, .9), (9, .9, 12, .55), (10, 1.7, 0, .9), (14, 1.7, 0, .9)],
       [(2, 1.7, 0, .9), (6, 1.7, 12, .8, 1), (8, .9, 0, .5), (10, 1.7, 0, .9), (13, .9, 7, .5), (14, 1.7, 'app', .85)]]
b_l = [[(0, 5.6, 0, .85), (6, 9.6, 0, .75)], [(0, 9.6, 0, .85), (10, 3.6, 12, .6, 1), (14, 1.8, 'app', .7)]]
for tr, fn in (('sub', sub_), ('wide', wide_)):
    if tr == 'sub':
        bass(S, tr, A, A2, b_a, fn, lo=28)
    bass(S, tr, A2, R, b_a2, fn, lo=28)
    bass(S, tr, R, P1, b_r if tr == 'sub' else [[(0, 5.6, 0, .6), (6, 5.6, 0, .55), (12, 3.6, 12, .5)]], fn, lo=28)
    bass(S, tr, P1, CV, b_p, fn, lo=28)
    bass(S, tr, SUN, END, b_p, fn, lo=28)
    bass(S, tr, BU, SUN, b_r if tr == 'sub' else [[(0, 7.6, 0, .55), (8, 7.6, 0, .6)]], fn, lo=28)
bass(S, 'sub', CV, BU, [[(0, 15.8, 0, .6)]], sub_, lo=28)
# a held low root under the wide off-beat bass keeps the floor from vanishing between kicks
bass(S, 'wide', P1, CV, [[(0, 15.6, 0, .42)]], wide_, lo=28, seed=2)
bass(S, 'wide', SUN, END, [[(0, 15.6, 0, .42)]], wide_, lo=28, seed=2)

# ───────────── ice: the riff that carries the quiet mix ─────────────
G = lambda m, d, v, g, k: glass(m, max(.9, d * 2.4), v, k % 4)
riffA = mel("""G#5:3 B5:3 F#6!:2 _:2 D#6:3 B5:3 | _:4 G#5:3 B5:3 E6:6 | A#5:3 C#6:3 F#6!:2 _:2 E6:3 C#6:3 | _:4 A#5:3 C#6:3 F#6:6 |
               G#5:3 B5:3 E6!:2 _:2 D#6:3 B5:3 | _:4 G#5:3 C#6:3 D#6:6 | E5:3 G#5:3 C#6!:2 _:2 B5:3 G#5:3 | _:4 A5:3 C#6:3 E6:6""")
riffA2 = mel("""G#5:3 B5:3 F#6!:2 _:2 D#6:3 B5:3 | _:4 F#5:3 B5:3 D#6:6 | E5:3 G#5:3 C#6!:2 _:2 B5:3 G#5:3 | _:4 C#6:3 E6:3 G#6:6 |
                G#5:3 B5:3 E6!:2 _:2 D#6:3 B5:3 | _:4 F#5:3 B5:3 D#6:3 F#6:3 | E6!:3 C#6:3 G#5:2 _:2 B5:3 C#6:3 | _:4 A5:3 C#6:3 E6:3 F#6:3""")
S.line('ice', 0, mel('B5:4 E6:4 G#6:8 | ~F#6:12 _:4 | A#5:4 E6:4 A#6:8 | ~F#6:16'), G, .9, human=5, register='intro')
S.line('ice', A, riffA, G, 1, human=2.5, register='riff')
S.line('ice', A2, riffA2, G, 1, human=2.5, register='riff')
S.line('ice', R, mel("""A5:3 C#6:3 E6!:2 _:2 G#6:3 E6:3 | _:4 C#6:3 A5:3 F#5:6 | B5:3 D#6:3 F#6!:2 _:2 G#6:3 F#6:3 | _:4 D#6:3 B5:3 G#5:6 |
                        C#6:3 E6:3 G#6!:2 _:2 B6:3 G#6:3 | C#6:3 E6:3 G#6:2 C#6:3 E6:3 G#6:2 | B5:2 C#6:2 E6:2 F#6:2 A6:2 F#6:2 E6:2 C#6:2 | B5:2 D#6:2 F#6:2 B6:2 _:8"""), G, .95, human=2, register='rise')

# ───────────── bowed ice, pads ─────────────
prev = None
for k, ln, ch in S.spans(0, END):
    prev = ch.voicing(prev, 56, 78, 4)
    pk = P1 <= k < CV or k >= SUN
    for j, m in enumerate(prev):
        S.put('bow', int(k), (k % 1) * 16, S.get(('bw', m, ln, pk), lambda: bowed(m, ln * S.bar, .75, .28 if pk else .7, .9, m, .7 if pk else 1.1)), pan_=(j / 3 - .5) * .7)
pads(S, 'pad', 0, END, lambda V, d: pad(V, d, .7, .45, .9, 2100, 14, V[0], .4), 50, 73, 4)
# a bowed solo string of ice high above the cave
S.line('bow', CV, mel('_:16 | _:8 B5:8 | D#6:16 | _:16 | C#6:16 | _:8 A5:8 | ~G#5:16 | _:16'), lambda m, d, v, g, k: bowed(m, d, .9, .5, 1.4, k + 40, 1.4), 1.2)

# ───────────── arps ─────────────
AP = lambda m, d, v: layer((pluck(m, .10, v, 6500, .05, 8, 2, 'tri', 3, .3, r=.10), .5), (glass(m, .24, v * .8, 2, .4), .6))
p34 = [0, 2, 4, 1, 3, 5, 2, 4, 6, 3, 5, 7]     # twelve steps against sixteen: the pattern turns over every three bars
arp(S, 'arp', A2, R, p34, AP, 62, 90, 1, 'x-o-x-o,')
arp(S, 'arp', R, P1 - 1, [0, 2, 4, 6, 5, 3, 1, 3], AP, 62, 90, 1, 'x-ox-ox-')
arp(S, 'arp', P1, CV, p34, AP, 62, 90, 1, 'x-ox-ox-')
arp(S, 'arp', CV + 2, BU, [0, None, 2, None, 4, None, 3, None, 5, None, 1, None], AP, 62, 90, 1, 'x-o-')
arp(S, 'arp', BU, SUN - 1, [0, 2, 4, 6, 1, 3, 5, 7], AP, 62, 90, 1, 'x-ox-ox-')
arp(S, 'arp', SUN, END, p34, AP, 62, 90, 1, 'x-ox-ox-')

# ───────────── the voice ─────────────
def sung(tr, start, notes, gain=1.0, seed=1, vib=26, low=.35, bright=1.0, shift=0, scale=1.0, takes=3):
    """Split mel() data into breaths and render each one as a single take."""
    ph, last = [], None
    for ev in notes:
        if last is None or ev[0] > last + 1e-6:
            ph.append([])
        ph[-1].append(ev); last = ev[0] + ev[1]
    for i, p in enumerate(ph):
        s0 = p[0][0]
        r = rng((S.name, tr, start, i))
        ev = [((s - s0) * S.st + (r.normal(.004, .005) if j else 0), l * S.st * (.97 if j < len(p) - 1 else .93), m + shift, v * scale, None if g is None else 1) for j, (s, l, m, v, g) in enumerate(p)]
        S.put(tr, start + int(s0 // 16), s0 % 16, sing(ev, (seed, i, start), vib, low, bright, takes), gain, late=6)
verse = mel("""_:4 B4:4 E5:4 F#5:4 | ~D#5:8 B4:6 _:2 | _:4 C#5:4 E5:4 G#5:4 | ~F#5:6 E5:2 C#5:6 _:2 |
               _:4 E5:4 G#5:4 B5:4 | ~F#5:8 D#5:4 F#5:4 | G#5:6 E5:2 C#5:4 E5:4 | ~F#5:12 _:4""")
rise = mel("""C#5:4 F#5:4 A5:6 G#5:2 | ~E5:14 _:2 | D#5:4 G#5:4 B5:6 A#5:2 | ~F#5:14 _:2 |
              E5:4 A5:4 C#6!:6 B5:2 | ~G#5:8 E5:4 G#5:4 | ~B5:8 C#6:4 A5:4 | ~B5:10 _:6""")
rise = [(s, l, (m if m != note('A#5') else note('B5')), v, g) for s, l, m, v, g in rise]
th1 = mel("""B4:2 E5:4 G#5!:6 ~F#5:4 | E5:6 B4:2 E5:4 G#5:4 | A5!:6 G#5:2 ~F#5:4 E5:4 | G#5:10 _:2 E5:2 F#5:2 |
             G#5:4 ~B5!:6 A5:2 G#5:4 | ~F#5:4 E5:4 B4:4 E5:4 | F#5:6 G#5:2 A5:4 ~C#6!:4 | ~B5:8 ~F#5:4 _:4""")
th2 = mel("""B4:2 E5:4 G#5!:6 ~F#5:4 | E5:4 G#5:4 ~B5!:6 G#5:2 | ~E6!:8 D#6:4 B5:4 | ~G#5:6 F#5:2 D#5:4 F#5:2 _:2 |
             A5!:6 G#5:2 ~F#5:4 C#5:4 | E5:6 F#5:2 ~G#5:6 _:2 | C#6!:6 B5:2 A5:2 G#5:2 ~E5:4 | F#5:8 ~D#5:4 F#5:2 _:2""")
sun = mel("""B4:2 E5:4 G#5!:6 ~F#5:4 | F#5:4 G#5:2 B5:6 ~D#6:4 | E6!:10 D#6:2 C#6:2 B5:2 | ~B5:6 F#5:2 G#5:6 _:2 |
             C#6:4 ~E6!:6 C#6:2 B5:4 | ~D#6:8 B5:4 F#5:2 _:2 | G#5:4 B5:4 ~D#6!:4 C#6:4 | ~E6!:6 C#6:2 ~G#5:6 _:2 |
             A5:4 C#6:4 ~E6!:6 C#6:2 | ~B5:6 G#5:2 E5:6 _:2 | C#6!:4 ~B5:4 G#5:4 E5:4 | F#5:8 ~B4:4 _:4""")
sung('voice', A2, verse, .62, 1, 20, .15, .35, scale=.72)
sung('voice', R, rise, .82, 2, 24, .25, .7, scale=.88)
sung('voice', P1, th1, 1, 3)
sung('voice', P2, th2, 1, 4)
sung('voice', SUN, sun, 1.04, 5, 30)
for who, b, m in (('verse', A2, verse), ('rise', R, rise), ('theme1', P1, th1), ('theme2', P2, th2), ('sun', SUN, sun)):
    S.melodies += [(who, b + s / 16, l / 16, n, ) for s, l, n, v, g in m]

def under(notes, start):
    """Second voice: the nearest chord tone a third to a sixth below."""
    out = []
    for s, l, m, v, g in notes:
        ch = S.chord_at(start + s / 16 + 1e-3)
        c = [x for x in range(m - 9, m - 2) if x % 12 in ch.pcs]
        out.append((s, l, min(c, key=lambda x: abs(x - (m - 4))) if c else m - 12, v * .85, g))
    return out
for b, m, sd in ((P1, th1, 13), (P2, th2, 14), (SUN, sun, 15)):
    sung('voice2', b, under(m, b), 1, sd, 24, .1, .8, takes=2)
# glass doubles the tune an octave up, only on the long notes
for b, m in ((P1, th1), (P2, th2), (SUN, sun)):
    S.line('high', b, [(s, l, n + 12 if n < 84 else n, v * .8, None) for s, l, n, v, g in m], lambda m, d, v, g, k: layer((ssaw(m, d, v, 20, 5, 9000, .012, .16, k + 3), .55), (glass(m, max(.6, d), v, k % 4), .9)), gate=.92)

# ───────────── strings, chords, choir ─────────────
STR = lambda m, d, v, g, k: strings(m, d, v, .14, .4, k, legato_from=g, bright=5400)
S.line('strings', R, mel('A5:16 | C#6:16 | B5:16 | D#6:16 | C#6:8 E6:8 | G#6:16 | F#6:8 E6:8 | D#6:8 F#6:4 _:4'), STR, register='str')
S.line('strings', R, mel('F#5:16 | F#5:16 | G#5:16 | F#5:16 | A5:16 | C#6:16 | A5:16 | B5:12 _:4'), STR, .65)
S.line('strings', P1, mel('C#6:16 | B5:16 | A5:8 C#6:8 | B5:8 G#5:8 | E6:16 | B5:8 E6:8 | E6:8 C#6:8 | D#6:16'), STR, .75, register='str')
S.line('strings', P2, mel('E6:16 | B5:8 E6:8 | G#6:16 | F#6:8 D#6:8 | C#6:16 | E6:8 B5:8 | E6:8 C#6:8 | C#6:8 B5:8'), STR, .85, register='str')
S.line('strings', SUN, mel('C#6:16 | D#6:8 F#6:8 | G#6:16 | F#6:16 | E6:8 G#6:8 | F#6:16 | D#6:16 | E6:8 G#6:8 | A6:16 | G#6:8 E6:8 | E6:8 C#6:8 | C#6:8 B5:4 _:4'), STR, .9, register='str')
S.line('strings', SUN, mel('E5:16 | F#5:16 | G#5:16 | F#5:16 | A5:16 | B5:16 | G#5:16 | C#6:16 | C#6:16 | B5:16 | A5:16 | F#5:12 _:4'), STR, .6)
S.line('strings', BU, mel('E5:8 G#5:8 | B5:16 | C#6:8 E6:8 | F#6:8 _:8'), STR, .9, register='str')
prev = None
rh = [[(2, 2.6), (6, 2.6), (10, 2.6), (13, 2.6)], [(2, 2.6), (6, 2.6), (9, 1.6), (12, 3.4)]]
for i, b in enumerate([*range(P1, CV), *range(SUN, END)]):
    for s, l in rh[i % 2]:
        ch = S.chord_at(b + s / 16 + 1e-4)
        prev = ch.voicing(prev, 57, 76, 4)
        for j, m in enumerate(prev):
            S.put('saws', b, s, S.get(('sw', m, l), lambda: ssaw(m, l * S.st, .8, 19, 7, 6800, .006, .11, m)))
            S.put('saws2', b, s, S.get(('sw2', m, l), lambda: ssaw(m + 12, l * S.st, .8, 26, 7, 11000, .006, .11, m + 1)))
for a, b in ((R, P1), (BU, SUN)):    # the same chords opening slowly in the rises
    for k, ln, ch in S.spans(a, b):
        u = (k - a) / (b - a)
        for m in ch.voicing(prev, 57, 76, 4):
            S.put('saws', int(k), (k % 1) * 16, ssaw(m, ln * S.bar, .7, 18, 7, 450 + 5200 * u ** 1.5, .05, .12, m), .35 + .5 * u)
prev = None
for a, b, vw, v in ((R, P1, 'oo', .6), (P1, CV, 'ah', .75), (CV, BU, 'oo', .8), (BU, SUN, 'oh', .7), (SUN, END, 'ah', .9)):
    for k, ln, ch in S.spans(a, b):
        prev = ch.voicing(prev, 60, 80, 4)
        for j, m in enumerate(prev):
            S.put('choir', int(k), (k % 1) * 16, S.get(('ch', m, ln, vw, v), lambda: choir(m, ln * S.bar, v, vw, .22, .7, 5, 4)), pan_=(j / 3 - .5) * .6)
SPK = lambda m, d, v: glass(m, .5, v, 3, .8)
arp(S, 'glint', P2, CV, [0, None, None, 2, None, None, 4, None, 5, None, None, 3, None, 1, None, None], SPK, 78, 100, 1, 'x')
arp(S, 'glint', SUN, END, [0, None, 3, None, None, 5, None, 2, None, 4, None, None, 6, None, 1, None], SPK, 78, 100, 1, 'x')

# ───────────── the cave: piano, the frozen motif ─────────────
cave = mel("""B4:4 E5:4 G5!:8 | ~F#5:12 E5:4 | B4:4 D#5:4 G#5!:8 | ~F#5:10 D#5:2 B4:4 |
              C#5:4 F#5:4 A5!:8 | ~G#5:10 F#5:2 C#5:4 | E5:4 A5:4 C#6!:8 | ~B5:4 A5:4 G#5:8""")
PN = lambda m, d, v, g, k: piano(m, max(.7, d * 1.5), v, k % 3)
S.line('piano', CV, cave, PN, human=7, register='cave')
S.line('piano', CV, [(s, l, m - 12, v * .65, None) for s, l, m, v, g in cave if l >= 4], PN, .7, human=8)
S.line('ice', CV, [(s, l, m + 12, v * .7, None) for s, l, m, v, g in cave if l >= 4], G, .7, human=6)
for b in range(CV, BU + 4):
    ch = S.chord_at(b + 1e-3)
    V = [ch.bass_note(40)] + ch.voicing(None, 54, 71, 4)
    for s, i in (((0, 0), (3, 2), (6, 3), (8, 1), (11, 4), (14, 2)) if b % 2 == 0 else ((0, 0), (2, 1), (5, 3), (8, 2), (10, 4), (13, 3))):
        i = min(i, len(V) - 1)
        if b < SUN - 1 or s < 8:
            S.put('piano', b, s, S.get(('lh', V[i], s % 3), lambda: piano(V[i], 1.4, .42 if i else .55, s % 3)), .62, human=7)
S.line('ice', BU, mel('E5:4 G#5:4 C#6:4 E6:4 | B5:4 E6:4 G#6:8 | C#6:2 E6:2 G#6:2 B6:2 G#6:2 E6:2 C#6:2 A5:2 | B5:2 C#6:2 F#6:4 _:8'), G, 1, human=3, register='build')
# the verse melody answered by piano in A2's gaps
S.line('piano', A2, mel('_:16 | _:8 F#4:4 B4:4 | _:16 | _:10 E4:2 G#4:4 | _:16 | _:16 | _:16 | _:8 A4:2 C#5:2 E5:4'), PN, .7, human=6)

# ───────────── transitions ─────────────
S.put_end('bfx', A, 0, riser(S.bar * 2, 5, 400, 9000), gain=.8)
S.put_end('fx', P1, 0, riser(S.bar * 6, 6, 220, 10000, 59, (2.2, 17.3)), gain=1.05)
S.put_end('fx', SUN, 0, riser(S.bar * 4, 8, 250, 11000, 59, (2.2, 17.3)), gain=1.1)
for b in (A2, R, P2, CV, SUN + 8, END):
    S.put_end('fx', b, 0, rev_cym(S.bar * 1.1, b % 3), gain=.75)
S.put('fx', P1, 0, boom(55, 2.4), gain=1.0)
S.put('fx', CV, 0, boom(41, 3.4), gain=1.0)
S.put('fx', CV, 0, downer(3.4, 2), gain=.7)
S.put('fx', SUN, 0, boom(55, 3.0), gain=1.15)
S.put('bfx', 0, 0, boom(41, 4.0), gain=.9)
S.master_eq = [('hp', 27, 2), ('peak', 130, 2, .7), ('peak', 850, -2, .7)]
S.solo = ('voice', 'ice', 'piano')

if __name__ == '__main__':
    S.mix()
