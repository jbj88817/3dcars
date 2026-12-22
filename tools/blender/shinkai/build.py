"""Builds public/assets/shinkai/kit.glb.

  .venv/bin/python tools/blender/shinkai/build.py [--only name,name] [--no-ao]     models → AO bake → GLB
  .venv/bin/python tools/blender/shinkai/build.py --sheet out.png name,name,...     Cycles contact sheet of LOD 0
"""
import sys, os, json, time, math, subprocess
import pickle
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import numpy as np
import core, facades, props, heroes

ROOT = os.path.abspath(os.path.join(HERE, '../../..')); TMP = os.path.join(ROOT, 'node_modules/.cache/afterglow-shinkai'); OUT = os.path.join(ROOT, 'public/assets/shinkai')
ALL = {**facades.FACADES, **facades.SHOPS, **props.PROPS, **heroes.HEROES, **heroes.TOWERS, **heroes.MEGAS}
NO_AO = {'box', 'ledge', 'light_bar', 'sign_blade', 'sign_flat', 'screen_flat', 'crowd', *heroes.MEGAS}
BIG = {'gate': 9, 'shrine': 6, 'colossal_lantern': 4, 'viaduct': 4, 'tunnel': 4, 'portal': 5, 'stand': 4, 'gantry': 3, **{k: 9 for k in heroes.TOWERS}}
SMOOTH = {'tree', 'tree_green'}


def one(job):
    name, q, ao = job; fn, *a = ALL[name]; g = fn(*a, q); wall = None
    if name in facades.FACADES or name in facades.SHOPS:  # a wall behind and neighbours above and below keep the edges from going bright
        wall = (np.array([(-14, -9, -.4), (14, -9, -.4), (14, 20, -.4), (-14, 20, -.4)], float), np.array([(0, 1, 2), (0, 2, 3)]))
    o = g.finish(ao=ao and name not in NO_AO, rays=44 if q == 0 else 24, dist=BIG.get(name, 2.6), extra=wall, floor=0 if name in facades.SHOPS or name in ('stand', 'stall0', 'stall1', 'shrine') else None)
    return f'{name}.{q}', o


def sheet(out, names, cols=6):
    import bpy
    from mathutils import Vector
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.use_denoising = True
    try: p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices(); [setattr(d, 'use', True) for d in p.devices]; sc.cycles.device = 'GPU'
    except Exception as e: print(e)
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.35, .45, .6, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .55
    col = dict(wall=(.32, .33, .35), trim=(.45, .45, .46), metal=(.12, .13, .15), paint=(.1, .25, .22), sheet=(.25, .24, .23), glass=(.02, .05, .08), cloth=(.55, .5, .45), sign=(.9, .3, .05), leaf=(.05, .2, .06), black=(.02, .02, .02), tile=(.05, .07, .09), lacquer=(.45, .03, .02), slab=(.2, .2, .22), fan=(.05, .05, .05), plastic=(.6, .6, .58), grid=(.15, .2, .3), gold=(.5, .33, .12), concrete=(.35, .34, .33), train=(.5, .52, .55), frost=(.4, .5, .5), stone=(.28, .28, .3), person=(.05, .05, .07), skin=(.5, .32, .24))
    mats = []
    for k, i in core.MAT.items():
        m = bpy.data.materials.new(k); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
        if k in col: b.inputs['Base Color'].default_value = (*col[k], 1); b.inputs['Roughness'].default_value = .2 if k in ('glass', 'tile') else .5
        else: b.inputs['Emission Color'].default_value = (1, .55, .2, 1); b.inputs['Emission Strength'].default_value = 2.5
        mats.append(m)
    rows = math.ceil(len(names) / cols)
    for n, name in enumerate(names):
        nm, q = (name.split('.') + ['0'])[:2]; fn, *a = ALL[nm]; o = fn(*a, int(q)).finish(ao=False); P = o['pos']; lo, hi = P.min(0), P.max(0)
        if nm.startswith('tower'): lo[1] = max(lo[1], -5)
        s = .92 / max(hi[0] - lo[0], hi[1] - lo[1], (hi[2] - lo[2]) * .8); c = (lo + hi) / 2; V = (P - c) * s; T = o['idx'].reshape(-1, 3); me = bpy.data.meshes.new(name); me.from_pydata([(v[0], -v[2], v[1]) for v in V], [], T.tolist())
        for m in mats: me.materials.append(m)
        me.polygons.foreach_set('material_index', o['mat'][T[:, 0], 0].astype(np.int32)); me.polygons.foreach_set('use_smooth', np.ones(len(T), bool)); me.normals_split_custom_set([(x[0], -x[2], x[1]) for x in o['nor'][T.ravel()]]); ob = bpy.data.objects.new(name, me); sc.collection.objects.link(ob)
        ob.location = (n % cols * 1.12, 0, -(n // cols) * 1.12); ob.rotation_euler = (math.radians(16), 0, math.radians(28))
    cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = max(cols * 1.12, rows * 1.12 * cols / max(cols, 1)); co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); co.location = ((cols - 1) * .56, -12, -(rows - 1) * .56); co.rotation_euler = (math.pi / 2, 0, 0); sc.camera = co
    L = bpy.data.lights.new('s', 'SUN'); L.energy = 3.2; L.angle = .1; lo = bpy.data.objects.new('s', L); lo.rotation_euler = (math.radians(50), 0, math.radians(-40)); sc.collection.objects.link(lo)
    sc.render.resolution_x = 1800; sc.render.resolution_y = int(1800 * rows / cols); sc.render.filepath = os.path.abspath(out); sc.view_settings.view_transform = 'AgX'; bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    arg = sys.argv[1:]
    if arg and arg[0] == '--sheet': sheet(arg[1], arg[2].split(','), int(arg[3]) if len(arg) > 3 else 6); sys.exit()
    os.makedirs(TMP, exist_ok=True); os.makedirs(OUT, exist_ok=True); t = time.time(); jobs = [(n, q, '--no-ao' not in arg) for n in ALL for q in range(3)]; N = 3
    if '--shard' in arg:                                # worker: every N-th piece into its own cache file
        i = int(arg[arg.index('--shard') + 1]); only = arg[arg.index('--only') + 1].split(',') if '--only' in arg else None
        pickle.dump(dict(one(j) for n, j in enumerate(jobs) if n // 3 % N == i and (not only or j[0] in only)), open(f'{TMP}/part{i}{"o" if only else ""}.pkl', 'wb')); sys.exit()
    ps = [subprocess.Popen([sys.executable, os.path.abspath(__file__), *arg, '--shard', str(i)]) for i in range(N)]
    if any([p.wait() for p in ps]): sys.exit('a shard failed')
    res = {}
    for k in ('', 'o') if '--only' in arg else ('',):   # --only patches the pieces of the last full build
        for i in range(N): res.update(pickle.load(open(f'{TMP}/part{i}{k}.pkl', 'rb')))
    if '--only' in arg:
        for i in range(N):
            f = f'{TMP}/part{i}.pkl'; d = pickle.load(open(f, 'rb')); o = pickle.load(open(f'{TMP}/part{i}o.pkl', 'rb')); d.update(o); pickle.dump(d, open(f, 'wb'))
    blob, man, off = [], [], 0
    def put(a):
        global off
        b = a.tobytes(); b += b'\0' * (-len(b) % 4); blob.append(b); o = off; off += len(b); return o
    for n, q, _ in jobs:
        o = res[f'{n}.{q}']
        if q and len(o['idx']) >= len(res[f'{n}.{q-1}']['idx']) * .92: continue      # same as the level above: leave it out
        man.append(dict(name=f'{n}.{q}', nv=len(o['pos']), ni=len(o['idx']), pos=put(o['pos']), nor=put(o['nor']), uv=put(o['uv']), mat=put(o['mat']), idx=put(o['idx'])))
    open(f'{TMP}/kit.bin', 'wb').write(b''.join(blob)); json.dump(dict(pieces=man), open(f'{TMP}/kit.json', 'w'))
    subprocess.run(['node', f'{HERE}/pack.mjs', f'{TMP}/kit', f'{OUT}/kit.glb'], check=True, cwd=ROOT); print(f'{time.time() - t:.1f} s')
