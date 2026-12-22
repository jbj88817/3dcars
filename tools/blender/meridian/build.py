"""Builds public/assets/meridian/kit.glb.

  .venv/bin/python tools/blender/meridian/build.py [pieces...] [--fast] [--look out.png] [--jobs 8]

model → bake AO into vertex data → raw buffers → pack.mjs (meshopt GLB). A partial build keeps the other pieces from the cache.
--look renders the given pieces with Cycles for a quick shape check (red = back faces) instead of packing.
"""
import sys, os, json, time, subprocess, math
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import numpy as np
import base as B
from base import *
import kit_road, kit_city, kit_life, kit_rush  # noqa: F401
from kit_road import P as PIECES

ROOT = os.path.abspath(os.path.join(HERE, '../../..'))
TMP = os.path.join(ROOT, 'node_modules/.cache/meridian')
OUT = os.path.join(ROOT, 'public/assets/meridian/kit.glb')
SOFT = (LEAF, FLOWER, FABRIC, GLASS)


def soup(m):
    """Unique (position, normal, uv, mat, tag) vertices and a triangle list."""
    T, F = m.tris()
    c = T.ravel()
    v, n, uv = m.v[m.fv[c]], m.n[c], m.uv[c]
    mt = np.repeat(m.mat[F], 3)
    tg = np.repeat(m.tag[F], 3)
    key = np.column_stack([np.round(v * 2000), np.round(n * 90), np.round(uv * 500), mt, tg]).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    tri = inv.ravel().reshape(-1, 3)
    ok = (tri[:, 0] != tri[:, 1]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 0] != tri[:, 2])
    return v[first], n[first], uv[first], mt[first], tg[first], tri[ok]


def ao(v, n, mt, m, reach, ground, floor, rays):
    solid = m.select(~np.isin(m.mat, SOFT)) if np.isin(m.mat, SOFT).any() else m
    if not len(solid.fs):
        return np.ones(len(v))
    tree = solid.bvh()
    key = np.column_stack([np.round(v * 400), np.round(n * 12)]).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    lo = float(solid.v[:, 2].min()) if floor is None else floor
    a = K.bake_ao(v[first], n[first], tree, rays=rays, reach=reach, ground=ground, floor_z=max(lo, 0.0) if floor is None else floor, bias=.02)
    a = a[inv.ravel()]
    a[np.isin(mt, (LEAF, FLOWER))] = np.maximum(a[np.isin(mt, (LEAF, FLOWER))], .35)
    return a


def make(name, lod, fast):
    o = PIECES[name]
    q = o['lods'][lod]
    setq(q)
    t = time.time()
    m = o['fn']()
    v, n, uv, mt, tg, tri = soup(m)
    a = np.ones(len(v)) if fast else ao(v, n, mt, m, o['reach'], o['ground'], o['floor'], 28 if lod == 0 else 20)
    dat = np.stack([mt, np.clip(a * 255, 0, 255), np.clip(tg, 0, 255), np.zeros(len(v))], -1).astype(np.uint8)
    pos = np.stack([v[:, 0], v[:, 2], -v[:, 1]], -1).astype(np.float32)
    nor = np.stack([n[:, 0], n[:, 2], -n[:, 1]], -1).astype(np.float32)
    f = os.path.join(TMP, f'{name}.{lod}')
    off, blobs = 0, []
    man = dict(name=f'{name}.{lod}', file=f + '.bin', nv=len(v), ni=int(tri.size))
    for k, arr in (('pos', pos), ('nor', nor), ('uv', uv.astype(np.float32)), ('dat', dat), ('idx', tri.astype(np.uint32))):
        man[k] = off
        b = arr.tobytes()
        blobs.append(b)
        off += len(b)
    open(f + '.bin', 'wb').write(b''.join(blobs))
    json.dump(man, open(f + '.json', 'w'))
    print(f'{name}.{lod}: {len(tri)} tris, {len(v)} verts, {time.time() - t:.1f} s', flush=True)


COL = {IVORY: (.8, .72, .6), TRIM: (.85, .85, .85), GOLD: (.75, .45, .12), FACADE: (.10, .16, .22), STONE: (.62, .55, .46), GREEN: (.12, .3, .08), BRASS: (.7, .42, .15), LAMP: (1, .7, .3), FABRIC: (.9, .3, .18), WATER: (.05, .5, .5), STEEL: (.35, .37, .4),
       WOOD: (.4, .22, .1), SCREEN: (.1, .5, .9), DARK: (.05, .05, .05), SAND: (.8, .65, .42), HULL: (.92, .92, .92), BARK: (.3, .22, .14), LEAF: (.13, .34, .07), FLOWER: (.85, .12, .22), ROCK: (.35, .3, .25), CORAL: (.9, .35, .3), SKIN: (.2, .3, .4), GLASS: (.4, .55, .6), BANNER: (.95, .4, .1)}


def look(names, out, lod=0):
    import bpy
    from mathutils import Vector
    sc = bpy.context.scene
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = 24
    sc.cycles.use_denoising = True
    pr = bpy.context.preferences.addons['cycles'].preferences
    pr.compute_device_type = 'METAL'
    pr.get_devices()
    for d in pr.devices:
        d.use = True
    sc.cycles.device = 'GPU'
    sc.render.resolution_x, sc.render.resolution_y = 640, 480
    sc.view_settings.view_transform = 'AgX'
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (.35, .45, .6, 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = .7
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 4; sun.data.color = (1, .75, .5); sun.data.angle = .02
    sun.rotation_euler = (math.radians(62), 0, math.radians(35)); sc.collection.objects.link(sun)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 40; cam.data.clip_end = 5000
    mats = {}
    for k, c in COL.items():
        mt = bpy.data.materials.new(str(k)); mt.use_nodes = True
        nt = mt.node_tree; bs = nt.nodes['Principled BSDF']; bs.inputs['Base Color'].default_value = (*c, 1); bs.inputs['Roughness'].default_value = .5
        geo, mix, red = nt.nodes.new('ShaderNodeNewGeometry'), nt.nodes.new('ShaderNodeMixShader'), nt.nodes.new('ShaderNodeEmission')
        red.inputs[0].default_value = (1, 0, 0, 1)
        if k not in (LEAF, FLOWER, FABRIC, GLASS, SCREEN, BANNER):
            nt.links.new(geo.outputs['Backfacing'], mix.inputs[0]); nt.links.new(bs.outputs[0], mix.inputs[1]); nt.links.new(red.outputs[0], mix.inputs[2]); nt.links.new(mix.outputs[0], nt.nodes['Material Output'].inputs[0])
        mats[k] = mt
    files = []
    for nm in names:
        setq(PIECES[nm]['lods'][lod])
        m = PIECES[nm]['fn']()
        ob = K.to_blender(m, nm)
        ids = sorted(set(m.mat.tolist()))
        for i in ids:
            ob.data.materials.append(mats[i])
        ob.data.polygons.foreach_set('material_index', np.array([ids.index(i) for i in m.mat], np.int32))
        ob.data.normals_split_custom_set([tuple(x) for x in m.n])
        lo, hi = m.bounds()
        c, r = (lo + hi) / 2, np.linalg.norm(hi - lo) / 2
        for j, az in enumerate((-60, 125)):
            a = math.radians(az)
            d = np.array([math.cos(a) * .9, math.sin(a) * .9, .34])
            p = c + unit(d) * r * 2.5
            cam.location = p
            cam.rotation_euler = (Vector(c) - Vector(p)).to_track_quat('-Z', 'Y').to_euler()
            f = os.path.join(TMP, f'look_{nm}_{j}.png'); sc.render.filepath = f
            bpy.ops.render.render(write_still=True)
            files.append((f, f'{nm} {m.ntris}'))
        K.kill(ob)
    args = ['magick', 'montage']
    for f, t in files:
        args += ['-label', t, f]
    subprocess.run([*args, '-tile', '6x', '-geometry', '330x248+2+2', '-pointsize', '15', out], check=True)
    print(out)


if __name__ == '__main__':
    av = sys.argv[1:]
    os.makedirs(TMP, exist_ok=True)
    fast = '--fast' in av
    opt = {av[i]: av[i + 1] for i in range(len(av) - 1) if av[i] in ('--look', '--jobs', '--one', '--lod')}
    names = [a for i, a in enumerate(av) if not a.startswith('--') and (i == 0 or av[i - 1] not in opt)] or list(PIECES)
    bad = [n for n in names if n not in PIECES]
    if bad:
        sys.exit(f'unknown pieces {bad}; have {list(PIECES)}')
    if '--look' in opt:
        look(names, opt['--look'], int(opt.get('--lod', 0)))
    elif '--one' in opt:
        make(names[0], int(opt['--one']), fast)
    else:
        jobs = [(n, l) for n in names for l in range(len(PIECES[n]['lods']))]
        N = int(opt.get('--jobs', 7))
        run, fail = [], 0
        while jobs or run:
            while jobs and len(run) < N:
                n, l = jobs.pop(0)
                run.append(((n, l), subprocess.Popen([sys.executable, __file__, n, '--one', str(l)] + (['--fast'] if fast else []), stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)))
            for r in run[:]:
                if r[1].poll() is not None:
                    out = r[1].stdout.read()
                    if r[1].returncode:
                        fail += 1
                        print('FAILED', r[0], out[-1500:])
                    else:
                        print(out.strip().split('\n')[-1])
                    run.remove(r)
            time.sleep(.05)
        man = dict(pieces=[json.load(open(os.path.join(TMP, f'{n}.{l}.json'))) for n in PIECES for l in range(len(PIECES[n]['lods'])) if os.path.exists(os.path.join(TMP, f'{n}.{l}.json'))])
        mf = os.path.join(TMP, 'kit.json')
        json.dump(man, open(mf, 'w'))
        subprocess.run(['node', os.path.join(HERE, 'pack.mjs'), mf, OUT], check=True)
        print('total tris', sum(p['ni'] // 3 for p in man['pieces']))
        sys.exit(1 if fail else 0)
