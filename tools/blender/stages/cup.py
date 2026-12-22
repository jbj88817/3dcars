"""The Afterglow cup. The idea: the last drift of the season, cast in gold. Two tyre tracks leave the base, wind round each other, swing out
and close into the O of the word mark, their ends still running out as they fade; in the middle floats the photon they were chasing.
Stands on y = 0, 0.61 m tall. Materials: 0 polished gold, 1 satin gold, 2 onyx, 3 light line, 4 photon."""
from kit import *  # noqa: F403

C, R = .432, .142


def track(k):
    """One tyre track. k = 0 outer, 1 inner (turned half a circle and nested inside)."""
    P, U, W = [], [], []; s = 1 if k == 0 else -1; r1 = R + (.0 if k == 0 else -.024)
    for y, r, a in ((.050, .034, 0), (.085, .024, 48), (.125, .0195, 112), (.165, .0195, 178), (.205, .0225, 243), (.240, .030, 303)): t = math.radians(a); P.append((s * r * math.cos(t), y, s * r * math.sin(t))); U.append((s * math.cos(t), 0, s * math.sin(t))); W.append(.62 + .25 * (y - .05) / .19)
    P.append((s * .066, .280, -s * .010)); U.append((s * .80, -.45, -s * .38)); W.append(.95)
    for i, a in enumerate(np.linspace(-37, 218 if k == 0 else 236, 15)):
        t = math.radians(a); q = max(0, (a - 95) / 140); rr = r1 + (.040 if k == 0 else -.030) * q ** 1.7; P.append((s * rr * math.cos(t), C + rr * math.sin(t), 0)); U.append((s * math.cos(t), math.sin(t), 0)); W.append(1.06 * (1 - .93 * max(0, (a - 60) / 178) ** 1.6))
    n = 150; p = curve(P, n); u = unit(curve(U, n)); w = np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(W)), W)
    t = unit(np.gradient(p, axis=0)); u = unit(u - t * np.einsum('ij,ij->i', u, t)[:, None]); side = np.cross(t, u); q = rrect(.040, .0072, .0024, 2); q = np.concatenate([q, q[:1]])
    G = p[:, None] + side[:, None] * (q[None, :, :1] * w[:, None, None]) + u[:, None] * (q[None, :, 1:2] * np.maximum(w, .25)[:, None, None]); m = grid(G, 0, ang=38)
    m = join([m, fill(G[0, :-1], 0), fill(G[-1, :-1][::-1], 0)]); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    m.uv[:, :, 0] = np.clip(m.uv[:, :, 0], 0, 1) * 1.0; return orient(m.weld(1e-7)), L[-1]


def cup_mesh():
    o = [track(0)[0], track(1)[0]]
    o.append(lathe([(.072, 0), (.075, .003), (.075, .012), (.0735, .0135)], 64, 2, 30)); o.append(lathe([(.0725, .0135), (.0725, .0175)], 64, 3, 30)); o.append(lathe([(.0735, .0175), (.0745, .019), (.0705, .041), (.066, .045), (0, .045), ], 64, 2, 25)); o.append(lathe([(.075, 0), (0, .0)], 48, 2, 20))
    o.append(lathe([(.052, .045), (.0525, .049), (.044, .054), (.030, .057), (0, .058)], 48, 1, 40))
    # photon: a stretched octahedron with cut edges
    a = np.linspace(0, 2 * PI, 9)[:-1]; ring = lambda r, y: np.c_[np.cos(a) * r, np.full(8, y), np.sin(a) * r]; g = loft([ring(.002, -.046), ring(.0245, -.006), ring(.0245, .006), ring(.002, .046)], 4, 5).move(0, C, 0); o.append(g)
    return join(o)
