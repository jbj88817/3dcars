"""Tiling detail maps for the station, drawn with numpy: rg = normal, b = tone (0.5 = neutral, dark = groove).
  hull.webp  16 m of panelled plating     foil.webp  3 m of crinkled insulation     rock.webp  40 m of regolith
Usage: .venv/bin/python tools/blender/perihelion/textures.py"""
import os
import numpy as np
from PIL import Image
from scipy import ndimage as nd
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../public/assets/perihelion'); os.makedirs(OUT, exist_ok=True)


def fbm(n, cells, octaves, rng, gain=.5):
    out = np.zeros((n, n)); a = 1.; tot = 0
    for o in range(octaves):
        c = cells * 2 ** o
        if c > n // 2: break
        g = rng.standard_normal((c, c)); z = n / c
        k = nd.zoom(np.pad(g, 3, mode='wrap'), z, order=3, mode='grid-wrap', grid_mode=True)
        s = int(round(3 * z)); out += a * k[s:s + n, s:s + n]; tot += a; a *= gain
    return out / tot


def save(name, h, scale, tone, q=88):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * .5 * scale; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * .5 * scale
    l = np.sqrt(dx * dx + dy * dy + 1)
    im = np.stack([.5 - .5 * dx / l, .5 + .5 * dy / l, tone], -1)      # y up in uv space: image rows go down
    Image.fromarray((np.clip(im, 0, 1) * 255 + .5).astype(np.uint8)).save(os.path.join(OUT, name), quality=q, method=6)
    print(name, os.path.getsize(os.path.join(OUT, name)) // 1024, 'KB')


def hull(n=2048, m=16.):
    rng = np.random.default_rng(4); px = n / m
    H = np.zeros((n, n)); T = np.full((n, n), .5)
    rects = []
    def split(x, y, w, h, d):
        if (w <= 5 and h <= 5 and rng.random() < .30 and d > 2) or max(w, h) < 1.6 or (min(w, h) < .9 and rng.random() < .6): rects.append((x, y, w, h)); return
        if w * rng.uniform(.7, 1.3) > h: c = round(w * rng.choice([.25, .333, .5, .5, .667, .75]) * 4) / 4; c = min(max(c, .5), w - .5); split(x, y, c, h, d + 1); split(x + c, y, w - c, h, d + 1)
        else: c = round(h * rng.choice([.25, .333, .5, .5, .667, .75]) * 4) / 4; c = min(max(c, .5), h - .5); split(x, y, w, c, d + 1); split(x, y + c, w, h - c, d + 1)
    for i in range(4):
        for j in range(4): split(i * 4., j * 4., 4., 4., 1) if rng.random() < .55 else None
    done = np.zeros((4, 4), bool)
    for x, y, w, h in rects: done[int(y // 4), int(x // 4)] = True
    # big plates where nothing was split
    for j in range(4):
        for i in range(4):
            if done[j, i]: continue
            if i < 3 and not done[j, i + 1] and rng.random() < .7: rects.append((i * 4., j * 4., 8., 4.)); done[j, i] = done[j, i + 1] = True
            else: rects.append((i * 4., j * 4., 4., 4.)); done[j, i] = True
    yy, xx = np.mgrid[0:n, 0:n] / px + .5 / px
    for x, y, w, h in rects:
        a, b, c, d = [int(round(v * px)) for v in (x, x + w, y, y + h)]; X, Y = xx[c:d, a:b] - x, yy[c:d, a:b] - y
        e = np.minimum(np.minimum(X, w - X), np.minimum(Y, h - Y)); z = np.zeros_like(e); t = np.full_like(e, .5 + rng.normal(0, .075) + (rng.random() < .08) * -.14)
        z += np.clip((e - .012) / .022, 0, 1) * .020                                  # seam with a rounded edge
        t = np.where(e < .014, .10, t); t += np.clip(1 - (e - .014) / .05, 0, 1) * (e >= .014) * -.05
        kind = rng.random(); mn = min(w, h)
        if .9 <= mn < 2.6 and kind < .22:                                                    # louvres
            u = np.minimum(np.minimum(X - .18, w - .18 - X), np.minimum(Y - .18, h - .18 - Y)); s = (Y if w > h * .6 else X) % .14 / .14; on = u > 0
            z = np.where(on, z - .03 + .045 * s, z); t = np.where(on, t * (.35 + .75 * s), t)
        elif mn >= .9 and kind < .42:                                                  # hatch with rounded corners, handle
            r = .16; qx, qy = np.abs(X - w / 2) - (w / 2 - .2 - r), np.abs(Y - h / 2) - (h / 2 - .2 - r)
            sd = np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r
            z += np.clip(-sd / .02, 0, 1) * .014; t = np.where(np.abs(sd) < .014, .14, t); t = np.where(sd < -.014, t * 1.05, t)
            hd = np.maximum(np.abs(X - w / 2) - .13, np.abs(Y - h * .30) - .025); z += np.clip(-hd / .015, 0, 1) * .03; t = np.where(np.abs(hd) < .012, .2, t)
        elif 1.2 <= mn < 3 and kind < .52:                                                 # recessed equipment bay
            u = np.minimum(np.minimum(X - .22, w - .22 - X), np.minimum(Y - .22, h - .22 - Y)); on = u > 0; z = np.where(on, z - .05, z)
            gx, gy = (X * 2.3) % 1, (Y * 2.9) % 1; blk = (np.minimum(np.minimum(gx, 1 - gx), np.minimum(gy, 1 - gy)) > .10); hh = (np.sin(np.floor(X * 2.3) * 12.9 + np.floor(Y * 2.9) * 78.2) * 43758.5) % 1
            z = np.where(on & blk, z + .055 * hh, z); t = np.where(on, np.where(blk, t * (.55 + .5 * hh), .12), t)
        if rng.random() < .65 and mn > .5:                                             # fasteners along the edge
            per = .20; along = np.where(np.minimum(X, w - X) < np.minimum(Y, h - Y), Y, X); du = (along % per) - per / 2; rr = np.hypot(du, e - .075); z += np.clip((.016 - rr) / .008, 0, 1) * .007; t = np.where(rr < .017, t * .72, t)
        H[c:d, a:b] = z; T[c:d, a:b] = t
    H = nd.gaussian_filter(H, .7, mode='wrap')
    # thermal stains and micrometeorite freckles
    grime = fbm(n, 6, 6, rng); streak = nd.gaussian_filter1d(rng.standard_normal((n, n)), 46, axis=0, mode='wrap'); streak = nd.gaussian_filter1d(streak, 1.5, axis=1, mode='wrap'); streak /= streak.std()
    T = T * (1 + .055 * grime + .022 * streak); pits = nd.gaussian_filter((rng.random((n, n)) > .99985).astype(float), 1.1, mode='wrap') * 8; T -= np.clip(pits, 0, .18)
    H += fbm(n, 5, 4, rng) * .0022
    save('hull.webp', H * px, 1.0, T, 90)


def foil(n=1024, m=3.):
    rng = np.random.default_rng(9); H = np.zeros((n, n)); yy, xx = np.mgrid[0:n, 0:n] / n
    from scipy.spatial import cKDTree
    for cells, amp in ((60, 1.), (240, .55), (900, .28)):                             # facets: distance to random points, tilted planes
        p = rng.random((cells, 2)); P = np.concatenate([p + [i, j] for i in (-1, 0, 1) for j in (-1, 0, 1)]); tr = cKDTree(P); d, ix = tr.query(np.stack([yy, xx], -1).reshape(-1, 2), k=2)
        g = rng.normal(0, 1, (cells, 2)); q = np.stack([yy, xx], -1).reshape(-1, 2) - P[ix[:, 0]]; pl = (q * g[ix[:, 0] % cells]).sum(1); H += (amp * (pl * 1.0 + (d[:, 1] - d[:, 0]) * .8)).reshape(n, n) / np.sqrt(cells) * 8
    H = nd.gaussian_filter(H, 1.0, mode='wrap'); H = H / H.std() * .02
    lap = nd.gaussian_laplace(H, 3, mode='wrap'); T = .5 - np.clip(lap / lap.std() * .08, -.2, .2) + fbm(n, 5, 4, rng) * .04
    save('foil.webp', H * n / m * 1.0, .55, T, 86)


def rock(n=1024, m=40.):
    rng = np.random.default_rng(21); H = fbm(n, 4, 8, rng, .52) * 1.8; ridg = np.abs(fbm(n, 7, 7, rng, .5)); H -= ridg * 1.6; px = n / m
    yy, xx = np.mgrid[0:n, 0:n]
    for k in range(230):
        r = .5 * (1 - rng.random()) ** (-1 / 2.1); r = min(r, 5.5) * px; cx, cy = rng.random(2) * n
        dx = (xx - cx + n / 2) % n - n / 2; dy = (yy - cy + n / 2) % n - n / 2; d = np.hypot(dx, dy) / r; on = d < 1.9
        prof = np.where(d < 1, -.34 * (1 - d ** 2.4) + .10, .10 * np.exp(-(d - 1) * 4.5)); H[on] += (prof * r / px)[on]
    T = .5 + np.clip(nd.gaussian_filter(H, 1, mode='wrap') - nd.gaussian_filter(H, 18, mode='wrap'), -1.2, 1.2) * .16 + fbm(n, 3, 7, rng) * .07
    save('rock.webp', H * px, .62, T, 88)


hull(); foil(); rock()
