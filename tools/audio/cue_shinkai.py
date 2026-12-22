"""SHINKAI-9: rainy-night drum & bass in F minor, 172 BPM. Koto states the Afterglow motif in minor (5-1-b3-2); second half turns neuro."""
from parts import *

S = Song('shinkai', 172, intro=8, loop=72, key='F minor', target=-12.4)
A, B, K, N, N2, F, END = 8, 24, 40, 48, 64, 72, 80   # liquid A, liquid B, half-time break, neuro drop, neuro switch, merge
S.sections = [['intro', 0], ['A', A], ['B', B], ['break', K], ['neuro', N], ['switch', N2], ['merge', F]]
S.dyn = dict(intro=-1, A=-2.2, B=-.9, neuro=.9, switch=.6, merge=.4, **{'break': -2.8})
S.dips = [(A - .25, A, -9), (N - .5, N, -14), (N2 - .25, N2, -8)]
S.set_chords(0, 'Fm9 Dbmaj9 Bbm9 C7susb9', 2)
S.set_chords(A, 'Fm9 Dbmaj9 Bbm9 Gbmaj7;C7b9 Fm9 Dbmaj9 Abmaj9 C7susb9;C7b9', 2)
S.set_chords(B, 'Dbmaj9 Eb69 Cm7 Fm9 Dbmaj9 Eb69 Abmaj9;Cm7 Gbmaj7;C7b9', 2)
S.set_chords(K, 'Bbm9 Fm9 Gbmaj7#11 C7susb9;C7b9', 2)
S.set_chords(N, 'Fm9 Fm9 Gbmaj7 Fm9 Fm9 Fm9 Dbmaj9 C7b9', 2)
S.set_chords(N2, 'Fm9 Gbmaj7 Fm9 Bbm9;C7b9', 2)
S.set_chords(F, 'Dbmaj9 Eb69 Fm9 Gbmaj7;C7b9', 2)

S.reverb('room', rt=.55, pre=.003, size=.5, bright=9000, hp=250, er=.9, seed=21)
S.reverb('plate', rt=1.8, pre=.02, size=1.0, bright=8500, hp=300, seed=22)
S.reverb('alley', rt=3.8, pre=.035, size=2.0, bright=6000, hp=260, er=.35, seed=23)
S.delay('dot', 3, fb=.5, lp=3800, hp=450, rev=('alley', -7))
S.delay('six', 6, fb=.4, lp=3200, hp=500, rev=('alley', -6))

# ───────────── tracks ─────────────
S.track('kick', 'base', -18.6, chain=lambda x: saturate(eq(x, ('peak', 95, 2.5, 1.1), ('peak', 4000, 3, 1)), 1.6, os=2))
S.track('snare', 'base', -18.2, sends={'room': -11, 'plate': -17}, chain=lambda x: saturate(eq(x, ('peak', 200, 2.5, 1.2), ('peak', 4200, 1.5, 1)), 1.5, os=2))
S.track('sub', 'base', -17.8, duck=.5, mono_below=300, chain=lambda x: saturate(x, 1.5, os=2))
S.track('pad', 'base', -25.2, duck=.4, width=1.3, sends={'alley': -8}, chain=lambda x: phaser(eq(x, ('hp', 170, 2), ('peak', 450, -1.5, 1), ('hs', 5000, 2)), S.lfo(12), 350, 2600, 4, mix=.3))
S.track('choir', 'base', -27.0, duck=.35, sends={'alley': -6}, chain=lambda x: eq(x, ('hp', 260, 2)))
S.track('koto', 'base', -19.0, sends={'dot': -11, 'alley': -12, 'plate': -14}, chain=lambda x: eq(compress(x, -22, 2.5, .012, .12), ('hp', 170, 2), ('peak', 2600, 3, .9), ('hs', 8000, 2)))
S.track('keys', 'base', -25.5, duck=.3, width=1.3, sends={'plate': -10, 'six': -13}, chain=lambda x: chorus(eq(x, ('hp', 160, 2), ('peak', 900, -1.5, 1)), phase=S.lfo(3), mix=.5))
S.track('atmos', 'base', -33.0, sends={'alley': -9})

S.track('break', 'drive', -20.0, sends={'room': -13}, chain=lambda x: saturate(compress(eq(x, ('hp', 130, 2), ('peak', 350, -2, 1), ('peak', 5200, 2, .8)), -22, 4, .006, .07), 1.5, os=2))
S.track('hats', 'drive', -27.0, sends={'room': -17}, chain=lambda x: eq(x, ('hp', 4500, 2)))
S.track('ride', 'drive', -28.0, width=.8, chain=lambda x: eq(x, ('hp', 3000, 2), ('hs', 9000, -2)))
S.track('reese', 'drive', -19.8, duck=.5, mono_below=200, sends={'plate': -19}, chain=lambda x: phaser(eq(x, ('hp', 90, 2), ('peak', 180, 2, 1)), S.lfo(4), 250, 1800, 4, mix=.45))
S.track('koto2', 'drive', -22.5, width=1.25, sends={'dot': -9, 'alley': -10}, chain=lambda x: eq(x, ('hp', 300, 2), ('peak', 3000, 2, 1)))
S.track('perc', 'drive', -26.5, sends={'room': -8, 'dot': -16})
S.track('fx', 'drive', -24.0, sends={'alley': -9})

S.track('neuro', 'drive', -19.2, duck=.4, mono_below=220, sends={'room': -17, 'plate': -20}, chain=lambda x: eq(compress(x, -18, 3, .004, .06), ('hp', 110, 2), ('peak', 420, -1.5, 1), ('peak', 2400, 1.5, 1)))
S.track('neuro2', 'peak', -23.0, duck=.4, width=1.4, sends={'plate': -15, 'dot': -17}, chain=lambda x: eq(x, ('hp', 500, 2), ('peak', 3000, 2, 1)))
S.track('lead', 'peak', -21.0, duck=.12, width=1.2, sends={'plate': -11, 'dot': -11}, chain=lambda x: chorus(eq(x, ('hp', 320, 2), ('peak', 2800, 2, 1)), phase=S.lfo(.75), mix=.45))
S.track('stab', 'peak', -23.0, duck=.2, sends={'dot': -8, 'alley': -10}, chain=lambda x: eq(x, ('hp', 260, 2), ('peak', 2500, 2, 1)))
S.track('snare2', 'peak', -25.0, sends={'plate': -9})
S.track('arp', 'peak', -26.0, duck=.3, sends={'dot': -10, 'alley': -11}, chain=lambda x: eq(x, ('hp', 700, 2)))
S.track('pfx', 'peak', -24.0, sends={'alley': -8})

# ───────────── drums ─────────────
KK = lambda v, k: kick(46, 205, .019, .15, .035, .55 * v, 2.1, .3, knock=.35) * v
SN = lambda v, k: snare(196, .13, .13, .78, .95 * v, 4700, .36, 1.9, seed=k, rim=.12) * v
two = ['x.........x.....', 'x.........x.....', 'x.........x.....', 'x......-..x.....']
S.drums('kick', [*range(A, K)], two, KK, is_kick=True, vary=0)
S.drums('kick', [*range(K, N - 1)], ['x...............', 'x.........-.....'], KK, is_kick=True, vary=0)
S.drums('kick', [*range(N, N + 15)], ['x.........x.....', 'x.....x...x.....', 'x.........x.....', 'x..x......x..-..'], KK, is_kick=True, vary=0)
S.drums('kick', [*range(N2, F)], ['x.....x...x.....', 'x..x......x.....'], KK, is_kick=True, vary=0)
S.drums('kick', [*range(F, END)], two, KK, is_kick=True, vary=0)
nf = [b for b in [*range(A, K), *range(N, END)] if b not in (N + 15,)]
S.drums('snare', nf, ['....x.......x...'], SN, vary=.02, rr=3)
S.drums('snare', [*range(K, N - 1)], ['........x.......'], SN, vary=.02, rr=3)
S.drums('snare', [B - 1, K - 1, N2 - 1, END - 1], ['..............ox', '.........o..-.xo'], SN, tag='f')
# synthetic break: every hit has its own body, tuning and room
G = lambda v, k: snare(224 + 9 * k, .07, .085, .55, .75, 5200, .22, 1.4, seed=k + 20) * v
BK = lambda v, k: kick(88, 190, .02, .07, .02, .7, 1.7, .2) * v
br1 = ['x.....,...x...,.', 'x..,......x..,..', 'x.....,..,x...,.', 'x..,..,...x.....']
gh = ['..,...x-.,..-.,-', '.,....,x.-..,.-,', '..,,..x-.,.,-.,.', '.,..-.,x.,-.,.x-']
bb = [*range(A, K), *range(N, END)]
S.drums('break', bb, br1, BK, tag='k', human=1.2)
S.drums('break', bb, gh, G, tag='g', human=2.2, late=2)
S.drums('break', bb, ['....x.......x...'], lambda v, k: snare(232, .1, .17, .5, 1.1, 5800, .4, 1.4, seed=k + 40) * v, tag='s', human=.6)
S.drums('break', bb, ['x-x-o-x-x-x-o-x-', 'x-x-o-xox-x-o-x-', 'x-x-o-x-x,x-ox,-'], lambda v, k: hat(.03 + .035 * v, 6200, k + 30, 1.35, tone=1.0) * v * .55, tag='h', human=1.6, vary=.14)
S.drums('break', [*range(4, A)], gh, lambda v, k: eq(G(v, k), ('hp', 900, 2)) * .5, tag='gi', human=2.2)
S.drums('break', [*range(4, A)], ['x-x-o-x-x-x-o-x-'], lambda v, k: hat(.03 + .035 * v, 6200, k + 30, 1.35, tone=1.0) * v * .45, tag='hi', human=1.6)
S.drums('hats', [*range(B, K), *range(N, END)], ['x,o,x,o,x,o,x,o-', 'x,o,x,o-x,o,x-o,'], lambda v, k: hat(.016 + .02 * v, 7400, k) * v, pan_=.22, human=1.2, vary=.12)
S.drums('hats', [*range(K, N)], ['x-o-x-o-x-o-x-oo'], lambda v, k: hat(.016 + .02 * v, 7400, k) * v * .8, pan_=.22, human=1.5, tag='k')
S.drums('ride', [*range(A + 8, K), *range(N + 8, END)], ['x...x...x...x...', 'x...x...x...x.-.'], lambda v, k: cymbal('ride', k, .9) * v, rr=3, pan_=-.25)
S.drums('perc', [*range(A, END)], ['......-......-..', '...-......,...-.', '.......-......,.', '..-......-..-...'], lambda v, k: rim(k, 1240 + 170 * k) * v, pan_=-.5, human=2)
S.drums('perc', [*range(B, K), *range(F, END)], ['..........-..-..', '...-..-.........'], lambda v, k: tom(172 + 30 * k, .09, k, .3) * v * .7, pan_=.45, human=2, tag='t', rr=2)
S.drums('snare2', [*range(N, END)], [('.' * 15 + ','), '.......,.....,.-'], lambda v, k: snare(250, .06, .09, .5, .9, 6200, seed=k + 60) * v)
rl = lambda v, k, u: snare(200 + 60 * u, .08, .09, .6, .8, 5000 + 1800 * u, seed=k)
roll(S, 'snare2', N, 12, rl, .12)
roll(S, 'snare', N, 4, rl, .3)
for b, f in ((A, 1), (B, .8), (K, .7), (N, 1.1), (N2, .9), (F, .9), (A + 8, .5), (N + 8, .6)):
    S.put('fx', b, 0, cymbal('crash', b % 3) * f)

# ───────────── bass ─────────────
SB = lambda m, d, v, g: sub(m, d, v, 1.4, g, .06)
s1 = [(0, 5.6, 0, .95), (6, 3.4, 0, .75), (10, 5.8, 0, .95)]
s2 = [(0, 9.5, 0, .95), (10, 3.6, 0, .9), (14, 2, 7, .7, 1)]
s3 = [(0, 3, 0, .95), (3, 6.6, 0, .85), (10, 4, 12, .8, 1), (14, 2, 'app', .8, 1)]
bass(S, 'sub', A, B, [s1, s2, s1, s3], SB, lo=29)
bass(S, 'sub', B, K, [s2, s1, s2, s3], SB, lo=29)
bass(S, 'sub', 4, A, [[(0, 15.5, 0, .5)]], SB, lo=29)
bass(S, 'sub', K, N - 1, [[(0, 15.6, 0, .85)]], SB, lo=29)
bass(S, 'sub', F, END, [s1, s3, s2, s3], SB, lo=29)
mv = lambda d, a, b: (a + (b - a) * np.sin(np.pi * np.clip(np.arange(secs(d + .1)) / SR / d, 0, 1)) ** 1.4)
RS = lambda m, d, v, g: reese(m, d, v, 15, 1300, mv(d, .1, .75), 2)
bass(S, 'reese', B, K, [[(0, 9.5, 0, .8), (10, 5.5, 0, .8)], [(0, 13.4, 0, .8), (14, 2, 12, .7)]], RS, lo=41)
bass(S, 'reese', A + 8, B, [[(0, 15.6, 0, .55)], [(0, 9.4, 0, .55), (10, 5.4, 0, .6)]], RS, lo=41)
bass(S, 'reese', K, N - 1, [[(0, 15.6, 0, .5)]], RS, lo=41)
bass(S, 'reese', F, END, [[(0, 5.5, 0, .8), (6, 3.6, 0, .7), (10, 5.5, 0, .85)], [(0, 9.4, 0, .8), (10, 3.4, 12, .8), (14, 2, 'app', .8)]], RS, lo=41)

# neuro riff: call (growl) and response (stabs), written over four bars and mutated
f1 = 41
riffN = [
    [(0, 3, 0, 'wow'), (3, 1, 0, 'stab'), (6, 1.5, 0, 'stab'), (8, 2, 1, 'yoi'), (10, 3.5, 0, 'wow'), (14, 1, 3, 'stab'), (15, 1, 1, 'stab')],
    [(0, 2, 0, 'down'), (2, 1, 12, 'stab'), (5, 1, 0, 'stab'), (6, 5.5, 0, 'trill'), (12, 1.5, -2, 'yoi'), (14, 2, 0, 'wow')],
    [(0, 3, 0, 'wow'), (3, 1, 0, 'stab'), (6, 1.5, 0, 'stab'), (8, 2, 1, 'yoi'), (10, 2, 0, 'wow'), (12, 1, 7, 'stab'), (13, 1, 6, 'stab'), (14, 1, 5, 'stab'), (15, 1, 3, 'stab')],
    [(0, 1.5, 0, 'stab'), (2, 3.5, 0, 'yoi'), (6, 1, 12, 'stab'), (7, 1, 0, 'stab'), (8, 7.5, -4, 'trill')],
]
riffM = [
    [(0, 1, 0, 'stab'), (1, 1, 0, 'stab'), (3, 2.5, 0, 'wow'), (6, 1.5, 1, 'yoi'), (8, 1, 0, 'stab'), (9, 1, 12, 'stab'), (10, 5.5, 0, 'trill')],
    [(0, 1.5, 1, 'yoi'), (2, 1, 1, 'stab'), (3, 3, 1, 'down'), (6, 1, 13, 'stab'), (8, 2, 1, 'wow'), (10, 1, 3, 'stab'), (11, 1, 1, 'stab'), (12, 3.6, 0, 'yoi')],
]
def play_riff(bars, riff, tr='neuro'):
    for i, b in enumerate(bars):
        for s, l, iv, sh in riff[i % len(riff)]:
            # the riff follows the harmony: phrygian colour only over F and C, plain chord tones elsewhere
            ch = S.chord_at(b + s / 16 + 1e-4)
            sh0 = {5: 0, 6: 1, 1: -4, 0: -5, 10: 5}[ch.root]
            if sh0 and iv not in (0, 7, 12) and not (sh0 == -5 and iv in (1, 13)):
                iv = {1: 0, 13: 12, 3: 7, -2: 0, -4: 0, 6: 7, 5: 7}.get(iv, 0)
            m = f1 + sh0 + iv
            d = l * S.st * .92
            x = S.get(('n', m, l, sh, i % 3), lambda: neuro(m, d, .95, sh, i % 3, 172 / 60 * (4 if b % 2 else 3)))
            S.put(tr, b, s, x)
            up = {'wow': 'yoi', 'yoi': 'wow', 'down': 'wow', 'trill': 'trill', 'stab': 'stab'}[sh]
            S.put('neuro2', b, s, S.get(('n2', m, l, sh), lambda: neuro(m + 12, d, .9, up, 7, 172 / 60 * 6)), pan_=.3 if s % 2 else -.3)
            S.put('sub', b, s, S.get(('ns', m, l), lambda: sub(m - 12, d, .92, 1.4, None, r=.02)), .9)
            y = S.get(('nr', m, l), lambda: reese(m, d, .8, 18, 1500, mv(d, .2, .9), 4, 3.0, .004, .02))
            S.put('reese', b, s, y, .85)
play_riff(range(N, N + 15), riffN)
play_riff(range(N2, F), riffM)

# ───────────── harmony ─────────────
pads(S, 'pad', 0, N, lambda V, d: pad(V, d, .7, .5, 1.0, 1900, 14, V[0], .4), 53, 75, 5)
pads(S, 'pad', N, F, lambda V, d: pad(V, d, .45, .3, .6, 1200, 14, V[0], .4), 53, 72, 4)
pads(S, 'pad', F, END, lambda V, d: pad(V, d, .75, .4, 1.0, 2300, 14, V[0], .4), 53, 75, 5)
for a, b, vw in ((0, A, 'oo'), (B, K, 'ah'), (K, N, 'oh'), (F, END, 'ah')):
    for k, ln, ch in S.spans(a, b):
        V = ch.voicing([60, 65, 68], 58, 74, 3)
        for j, m in enumerate(V):
            S.put('choir', int(k), (k % 1) * 16, S.get(('ch', m, ln, vw), lambda: choir(m, ln * S.bar, .7, vw, .45, .9, 3, 4)), pan_=(j - 1) * .3)
ep = lambda m, d, v: epiano(m, d, v)
comp(S, 'keys', A, K, [[(0, 3, .62), (6, 2, .45), (11, 4, .55)], [(3, 3, .55), (10, 2, .45), (13, 3, .5)]], ep, 58, 77, 4, spread=.6)
comp(S, 'keys', K, N, [[(0, 10, .6)], [(8, 6, .45)]], ep, 58, 77, 4, spread=.6, strum=.02)
comp(S, 'keys', F, END, [[(0, 3, .62), (6, 2, .5), (11, 4, .55)], [(3, 3, .55), (10, 2, .45), (13, 3, .5)]], ep, 58, 77, 4, spread=.6)

# ───────────── koto ─────────────
hookA = mel("""C5:3 F5:3 Ab5!:6 G5:4 | _:2 F5:2 G5:2 Ab5:2 G5:4 F5:2 C5:2 | Db5:3 F5:3 Ab5:6 C6:4 | _:2 Ab5:2 G5:2 F5:2 G5:4 C5:4 |
               C5:3 F5:3 Db6!:6 C6:4 | _:2 Bb5:2 Ab5:2 F5:2 Db5:4 F5:4 | Bb5:3 Ab5:3 F5:6 Db5:4 | C5:4 E5:4 G5:4 Bb5:4 |
               C5:3 F5:3 Ab5!:6 G5:4 | _:2 F5:2 G5:2 Ab5:2 C6:4 G5:2 F5:2 | Db5:3 F5:3 Ab5:6 C6:4 | Eb6:6 Db6:2 C6:4 Ab5:4 |
               C6!:3 Ab5:3 Eb5:6 C5:4 | _:2 Eb5:2 G5:2 Ab5:2 Bb5:4 C6:4 | Db6:6 C6:6 Bb5:4 | G5:3 Bb5:3 C6:2 Db6:4 E5:4""")
hookB = mel("""F5:4 Ab5:4 C6!:6 Ab5:2 | Db6:6 C6:2 Ab5:8 | G5:4 Bb5:4 Eb6:6 C6:2 | Bb5:6 G5:2 F5:8 |
               Eb5:4 G5:4 C6:6 Bb5:2 | G5:6 F5:2 Eb5:4 G5:4 | Ab5:3 G5:3 F5:4 C5:6 | _:4 F5:2 G5:2 Ab5:4 C6:4 |
               F5:4 Ab5:4 F6!:6 Eb6:2 | Db6:6 C6:2 Ab5:8 | G5:4 Bb5:4 Eb6:6 F6:2 | G6!:6 Eb6:2 Bb5:8 |
               C6:6 Ab5:2 Eb5:4 Ab5:4 | G5:6 Eb5:2 C5:4 G5:4 | Bb5:6 F5:2 Db5:4 Bb5:4 | C6:4 Bb5:4 G5:4 E5:4""")
hookK = mel("""C5:8 F5:8 | Ab5!:10 ~G5:6 | C5:8 F5:8 | C6!:10 ~Ab5:6 | Bb5:8 ~C6:8 | F5:10 Db5:6 | C5:6 Db5:6 F5:4 | E5:4 G5:4 Bb5:4 Db6:4""")
def kt(m, d, v, g, k):
    b = 0
    if g is not None and 0 < abs(m - g) <= 2:
        b = m - g
        return koto(g, max(.3, d), v, k % 4, bend=b, bend_t=.03, vib=.10)
    long = d > .4
    return koto(m, max(.22, d), v, k % 4, vib=.13 if long else 0)
S.line('koto', A, hookA, kt, human=2.5, register='kotoA')
# a bass koto an octave below gives the line a body
low = lambda h: [(s, l, m - 12, v * .8, None) for s, l, m, v, g in h if l >= 3]
S.line('koto', A, low(hookA), kt, .42, human=4, late=5)
S.line('koto', B, low(hookB), kt, .42, human=4, late=5)
S.line('koto', K, low(hookK), kt, .5, human=5, late=5)
S.line('koto', F, [n for n in low(hookB) if n[0] < 96], kt, .42, human=4, late=5)
S.line('koto', B, hookB, kt, .95, human=2.5, register='kotoB')
S.line('koto', K, hookK, kt, 1.1, human=4, register='kotoK')
S.line('koto', F, [(s, l, m - (1 if 96 <= s < 112 and m % 12 == 7 else 0), v, g) for s, l, m, v, g in hookB if s < 7 * 16] + [(7 * 16 + s, l, m, v, g) for s, l, m, v, g in mel('C6:4 Bb5:4 G5:4 E5:4')], kt, 1, human=2.5)
S.line('koto', 0, mel("""_:32 | C5:4 F5:4 Ab5:8 | G5:16 | _:8 F5:2 G5:2 Ab5:4 | Db5:16 | C5:6 Db5:6 G5:4 | C6:2 Bb5:2 G5:2 E5:2 Db5:2 C5:2 Bb4:2 G4:2"""), kt, .85, human=5)
# neuro section: koto answers with fragments
S.line('koto', N, mel("""_:16 | _:12 C6:2 Db6:2 | C6:3 Ab5:3 G5:2 _:8 | _:16 | _:16 | _:8 Db6:3 C6:3 Bb5:2 | _:16 | _:8 F5:2 G5:2 Ab5:2 C6:2 |
                        C5:3 F5:3 Ab5!:6 G5:4 | _:12 C6:2 Db6:2 | C6:3 Ab5:3 G5:2 F5:8 | _:16 | Db5:3 F5:3 C6!:6 Ab5:4 | _:16 | G5:3 Bb5:3 C6:2 Db6:8 | _:16"""), kt, 1, human=2, register='kotoN')
S.line('koto', N2, mel("""_:8 C6:2 Ab5:2 G5:2 F5:2 | _:16 | Bb5:3 Db6:3 Bb5:2 F5:8 | _:16 | C5:3 F5:3 Ab5!:6 G5:4 | _:16 | Db6:3 C6:3 Bb5:2 Ab5:4 F5:4 | E5:4 G5:4 Bb5:4 C6:4"""), kt, 1, human=2, register='kotoS')
# second koto: ostinato in hirajoshi plus tremolo swells and glissandi
scale = [note(x) for x in 'F4 G4 Ab4 C5 Db5 F5 G5 Ab5 C6 Db6 F6 G6 Ab6 C7'.split()]
ost = [5, 3, 2, 3, 5, 6, 5, 3, 7, 5, 3, 5, 6, 5, 3, 2]
for b in [*range(B, K), *range(A + 8, B), *range(F, END)]:
    for s in range(0, 16, 1 if b >= B else 2):
        if (s + b) % 7 == 6:
            continue
        ch = S.chord_at(b + s / 16 + 1e-4)
        m = scale[(ost[(s + 3 * (b % 4)) % 16])]
        # move to the nearest chord or hirajoshi tone that does not rub
        if (m - 1) % 12 in ch.pcs:
            m -= 1
        v = (.62 if s % 4 == 0 else .42 if s % 2 == 0 else .3)
        S.put('koto2', b, s, S.get(('k2', m, v, s % 3), lambda: koto(m, .18, v, s % 3 + 5, ring=.6)), pan_=.5 if s % 2 else -.5, human=2)
def gliss(b, s, up=True, n=10, step=.5, tr='koto2', g=.7):
    sc = scale[2:2 + n] if up else scale[2:2 + n][::-1]
    for i, m in enumerate(sc):
        S.put(tr, b + int((s + i * step) // 16), (s + i * step) % 16, koto(m, .3, .35 + .04 * i, i % 4), g, pan_=-.6 + 1.2 * i / n)
for b, up in ((A + 7, True), (B - 1, False), (B + 7, True), (K - 1, False), (F - 1, True), (END - 1, True), (N + 7, False)):
    gliss(b, 11, up)
def trem(b, s, m, ln, tr='koto2'):   # accelerating repeated notes
    p, d = 0.0, 2.0
    i = 0
    while p < ln:
        S.put(tr, b + int((s + p) // 16), (s + p) % 16, koto(m, .2, .3 + .4 * p / ln, i % 4, ring=.7), .8, pan_=.3)
        p += d
        d = max(.5, d * .86)
        i += 1
trem(K + 3, 8, note('C6'), 8)
trem(K + 6, 0, note('G5'), 22)
trem(A + 5, 6, note('F5'), 8)

# ───────────── peak synths ─────────────
LD = lambda m, d, v, g, k: soft_lead(m, d, v, g, fc=4200, det=12, shape='pulse25', seed=k)
S.line('lead', B, [(s, l, m, v, g) for s, l, m, v, g in hookB if l >= 4], LD, .8, human=2, late=3)
S.line('lead', F, [(s, l, m, v, g) for s, l, m, v, g in hookB if l >= 2 and s < 112], LD, 1, human=2, late=3)
S.line('lead', A + 8, [(s - 128, l, m - 12, v, g) for s, l, m, v, g in hookA if s >= 128], LD, .7, human=2, late=3)
for b, s, l, v in ((N + 1, 12, 1.5, .8), (N + 3, 2, 1.5, .9), (N + 4, 12, 1.5, .8), (N + 5, 6, 3, 1), (N + 8, 14, 1.5, .8), (N + 9, 6, 1.5, .9), (N + 11, 2, 1.5, .8), (N + 12, 12, 3, 1), (N2, 14, 1.5, .8), (N2 + 1, 12, 1.5, .8), (N2 + 3, 6, 3, 1), (N2 + 5, 4, 1.5, .8), (N2 + 6, 14, 1.5, .9),
                   (F, 0, 6, .8), (F + 2, 0, 6, .8), (F + 4, 0, 6, .8), (F + 6, 0, 6, .9), (B, 0, 5, .7), (B + 4, 0, 5, .7), (B + 8, 0, 5, .8), (B + 12, 0, 5, .8)):
    V = S.chord_at(b + s / 16 + 1e-3).voicing([60, 63, 67, 72], 58, 76, 4)
    S.put('stab', b, s, stab(V, l * S.st, v, 3600, 16, 4, .25, .002, .1, .16, 5, 1.0))
AR = lambda m, d, v: pluck(m, .07, v, 5200, .04, 8, 3, 'square', 1, .3, r=.08)
arp(S, 'arp', B + 8, K, [0, 3, 1, 4, 2, 5, 3, 1], AR, 72, 96, 1, 'x-ox-ox-')
arp(S, 'arp', N + 8, N + 15, [0, None, None, 3, None, None, 1, None, None, 4, None, 5, None, 2, None, None], AR, 72, 96, 1, 'xxxx')
arp(S, 'arp', F, END, [0, 3, 1, 4, 2, 5, 3, 1], AR, 72, 96, 1, 'x-ox-ox-')

# ───────────── transitions ─────────────
S.put_end('fx', A, 0, riser(S.bar * 4, 5, 250, 8000))
S.put_end('fx', N, 0, riser(S.bar * 4, 6, 200, 9000, 53, (4, 24)))
S.put_end('pfx', N, 0, riser(S.bar * 2, 8, 500, 11000, 65))
for b in (B, K, N2, F):
    S.put_end('fx', b, 0, rev_cym(S.bar * 1.5, b % 3), gain=.8)
S.put_end('fx', END, 0, rev_cym(S.bar * 1.5, 1), gain=.8)
S.put('fx', N, 0, boom(43.6, 2.0), gain=1.0)
S.put('fx', K, 0, boom(43.6, 2.4), gain=.8)
S.put('fx', K, 0, downer(3, 2), gain=.7)
S.put('pfx', N2, 0, boom(43.6, 1.4), gain=.7)
for b, s in ((N + 3, 14), (N + 7, 14), (N2 + 3, 14), (F + 3, 14)):
    S.put('pfx', b, s, zap(4200, 180, .22, 1, 'saw')[:, None] * np.array([.35, .35], np.float32), pan_=.5 if b % 2 else -.5)
# rain texture under the quiet parts (pink noise plus drops), base only
rn = pink(S.T, 77)
drops = np.zeros(S.T, np.float32)
rr = rng('drops')
for _ in range(1500):
    p = rr.integers(0, S.T - 3000)
    f = rr.uniform(1800, 6500)
    drops[p:p + 1200] += (np.sin(TAU * f * np.arange(1200) / SR) * np.exp(-np.arange(1200) / 160) * rr.uniform(.05, .5)).astype(np.float32)
at = eq(np.stack([rn, np.roll(rn, 9973)], 1), ('hp', 900, 2), ('lp', 9000, 1)) * .25 + st(drops)
at[S.I + S.L:] = at[S.I:S.I + S.D + S.guard]
S.tracks['atmos'].buf += at * S.curve([(0, 1), (7, .8), (9, .25), (39, .25), (41, .9), (47, .7), (48, .15), (72, .15), (79.9, .25)])[:, None]
S.master_eq = [('hp', 26, 2)]
S.solo = ('koto', 'koto2', 'lead')

if __name__ == '__main__':
    S.mix()
