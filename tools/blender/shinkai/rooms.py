"""Room pictures for the windows: 24 homes, offices, capsules and corridors, 8 shops, each a 4 x 3.3 x 4 m room seen from the front
with the back wall at half size (the shader rebuilds the depth). 8 x 4 tiles of 256² → public/assets/shinkai/rooms.webp"""
import bpy, math, os, random, sys
import numpy as np
from PIL import Image
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../..')); OUT = f'{ROOT}/public/assets/shinkai/rooms.webp'; TMP = f'{ROOT}/node_modules/.cache/afterglow-shinkai'; os.makedirs(TMP, exist_ok=True)
S = 256; W, H, D = 4.0, 3.3, 4.0

bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 48; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 6
try: pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'METAL'; pr.get_devices(); [setattr(d, 'use', True) for d in pr.devices]; sc.cycles.device = 'GPU'
except Exception as e: print(e)
sc.render.resolution_x = S; sc.render.resolution_y = S; sc.render.pixel_aspect_x = W / H if W / H >= 1 else 1; sc.render.pixel_aspect_y = 1; sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'
w = bpy.data.worlds.new('w'); sc.world = w; w.color = (0, 0, 0)
cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co; co.location = (0, -4.0, H / 2); co.rotation_euler = (math.pi / 2, 0, 0); cam.sensor_fit = 'HORIZONTAL'; cam.angle = 2 * math.atan(.5); cam.clip_start = 3.98
_m = {}


def mat(c, rough=.6, em=0):
    k = (tuple(c), rough, em)
    if k not in _m: m = bpy.data.materials.new('m'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Emission Color'].default_value = (*c, 1); b.inputs['Emission Strength'].default_value = em; _m[k] = m
    return _m[k]


objs = []
def box(x0, y0, z0, x1, y1, z1, c, rough=.6, em=0):    # x across, y into the room, z up; front at y = 0
    me = bpy.data.meshes.new('b'); v = [(x, y, z) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]; me.from_pydata(v, [], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]); me.materials.append(mat(c, rough, em)); o = bpy.data.objects.new('b', me); sc.collection.objects.link(o); objs.append(o)
def ball(x, y, z, r, c, em=0, sz=1): bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, radius=r, location=(x, y, z)); o = bpy.context.object; o.scale.z = sz; o.data.materials.append(mat(c, .5, em)); [setattr(f, 'use_smooth', True) for f in o.data.polygons]; objs.append(o)
def light(x, y, z, e, c=(1, .82, .6), size=.5): l = bpy.data.lights.new('l', 'AREA'); l.energy = e; l.color = c; l.size = size; o = bpy.data.objects.new('l', l); o.location = (x, y, z); sc.collection.objects.link(o); objs.append(o)
def shell(wall, floor, ceil=(.6, .58, .55)): t = .1; box(-2 - t, -.02, 0, -2, D, H, wall); box(2, -.02, 0, 2 + t, D, H, wall); box(-2, D, 0, 2, D + t, H, wall); box(-2, -.02, -t, 2, D, 0, floor, .4); box(-2, -.02, H, 2, D, H + t, ceil)
def person(x, y, c=(.05, .06, .08)): box(x - .2, y - .12, 0, x + .2, y + .12, 1.42, c); ball(x, y, 1.62, .14, (.45, .28, .2))
def plant(x, y, r, s=1.0): box(x - .14 * s, y - .14 * s, 0, x + .14 * s, y + .14 * s, .3 * s, (.45, .25, .15)); [ball(x + r.uniform(-.22, .22) * s, y + r.uniform(-.2, .2) * s, (.5 + r.random() * .55) * s, .16 * s, (.05, .2, .06)) for _ in range(7)]
def shelf(x0, x1, y, z, r, n=4, gap=.42, depth=.32, bright=1.0):
    for k in range(n):
        box(x0, y - depth, z + k * gap, x1, y, z + k * gap + .03, (.35, .25, .16)); x = x0 + .04
        while x < x1 - .12: ww = r.uniform(.05, .16); hh = r.uniform(.16, gap - .08); box(x, y - depth + .05, z + k * gap + .03, x + ww * .9, y - .04, z + k * gap + .03 + hh, [c * bright for c in r.choice([(.6, .12, .06), (.75, .6, .35), (.08, .3, .26), (.7, .65, .55), (.12, .2, .32), (.7, .35, .08)])]); x += ww


GOODS = [(.6, .12, .06), (.75, .6, .35), (.08, .3, .26), (.7, .65, .55), (.12, .2, .32), (.7, .35, .08)]
def side_shelf(s, y0, y1, z, r, n=5, gap=.46, d=.34, bright=1.2):   # goods along a side wall, s = -1 left, 1 right
    X = lambda a, b: (min(s * a, s * b), max(s * a, s * b))
    for k in range(n):
        a, b = X(2 - d, 2); box(a, y0, z + k * gap, b, y1, z + k * gap + .03, (.35, .25, .16)); y = y0 + .04
        while y < y1 - .14: w = r.uniform(.07, .2); h = r.uniform(.18, gap - .08); a, b = X(2 - d + .04, 1.96); box(a, y, z + k * gap + .03, b, y + w * .88, z + k * gap + .03 + h, [c * bright for c in r.choice(GOODS)]); y += w
def side_things(k, r):   # what a passer-by sees at a slant: pictures, doors, coats, wall lamps, shelves
    for s in (-1, 1):
        X = lambda a, b: (min(s * a, s * b), max(s * a, s * b))
        def flat(y0, z0, y1, z1, c, d=.03, em=0): a, b = X(2 - d, 2); box(a, y0, z0, b, y1, z1, c, .5, em)
        if k < 16:
            t = r.randrange(4)
            if t == 0: [flat(.5 + i * 1.0, 1.4 + .15 * (i % 2), 1.15 + i * 1.0, 2.2 + .1 * (i % 2), r.choice(GOODS)) for i in range(3)]
            elif t == 1: flat(1.2, 0, 2.2, 2.2, (.28, .17, .1), .06); flat(1.3, .1, 2.1, 2.1, (.4, .26, .15), .08); flat(2.7, 1.3, 3.5, 2.3, r.choice(GOODS))
            elif t == 2: side_shelf(s, .7, 2.9, .2, r, 5)
            else: flat(.6, 1.75, 2.8, 1.82, (.25, .16, .1), .1); [flat(.7 + i * .42, .75 + .2 * (i % 2), 1.02 + i * .42, 1.75, r.choice(GOODS), .16) for i in range(5)]
            if r.random() < .6: ball(s * 1.85, 3.2, 2.2, .13, (1, .7, .4), 9)
        elif k < 20: flat(.6, 1.1, 2.0, 2.3, (.75, .78, .8)); flat(2.3, 1.1, 3.5, 2.3, (.2, .35, .4))
        elif k >= 24:
            if (k + (s > 0)) % 3: side_shelf(s, .4, 3.6, .25, r, 6, .44, .36, 1.4)
            else: [flat(.4 + i * .85, 1.2 - .3 * (i % 2), 1.1 + i * .85, 2.3 - .2 * (i % 2), r.choice(GOODS), .03, .15) for i in range(4)]; flat(.3, 2.6, 3.8, 2.68, (1, .8, .55), .05, 3)


def build(k):
    side_things(k, random.Random(900 + k)); r = random.Random(40 + k); warm, cool, jade = (1, .78, .52), (.8, .9, 1), (.5, 1, .8)
    walls = [(.62, .52, .38), (.5, .48, .44), (.42, .5, .46), (.6, .42, .3), (.55, .55, .52)]; floor = r.choice([(.3, .18, .1), (.4, .3, .2), (.25, .24, .23)])
    if k < 16:   # homes
        shell(r.choice(walls), floor); t = k % 8; light(r.uniform(-.6, .6), r.uniform(1.6, 2.6), 3.1, r.uniform(38, 62), warm, .7)
        if t == 0: box(-1.9, 2.6, 0, .4, 3.7, .45, (.12, .25, .24)); box(-1.9, 3.4, .45, .4, 3.7, .95, (.12, .25, .24)); box(-1.1, 3.97, 1.4, .1, 4, 2.3, (.5, .2, .1)); box(.8, 3.2, 0, 1.9, 3.9, 1.0, (.25, .15, .1)); ball(1.3, 3.5, 1.3, .24, (1, .75, .45), 6); box(-1.2, 1.4, .3, -.2, 2.0, .36, (.3, .2, .12))
        elif t == 1: box(-2, 3.4, 0, 1.2, 4, .9, (.7, .66, .58)); box(-2, 3.38, .9, 1.2, 4, .95, (.15, .15, .15)); box(-2, 3.6, 1.6, 1.2, 4, 2.4, (.5, .32, .18)); box(1.3, 3.3, 0, 2, 4, 1.9, (.75, .75, .72)); box(-.8, 1.4, .72, .7, 2.2, .77, (.45, .28, .15)); box(-.05, 1.7, 0, .05, 1.8, .72, (.2, .2, .2)); ball(0, 1.8, 2.1, .2, (1, .7, .4), 9, .7); person(-1.1, 3.0, (.3, .06, .04))
        elif t == 2: box(-1.2, 2.0, 0, 1.0, 4, .5, (.65, .6, .52)); box(-1.2, 3.2, .5, 1.0, 3.9, .68, (.85, .82, .75)); box(-1.3, 3.9, .5, 1.1, 4, 1.3, (.3, .18, .1)); box(1.3, 3.4, 0, 1.9, 4, 2.2, (.3, .22, .16)); ball(-1.6, 3.6, 1.0, .18, (1, .6, .3), 9); box(-.6, 3.96, 1.6, .5, 4, 2.4, (.08, .2, .22))
        elif t == 3: box(-1.3, 3.85, .8, 1.0, 3.98, 2.0, (.3, .65, .9), .4, 3.2); box(-1.6, 3.5, 0, 1.3, 4, .6, (.12, .1, .09)); box(-1.2, 1.6, 0, .9, 2.4, .42, (.3, .08, .06)); box(-1.2, 1.5, .42, .9, 1.75, .8, (.3, .08, .06)); person(-.4, 2.1); plant(1.6, 3.3, r, 1.5)
        elif t == 4: shelf(-1.9, 1.9, 4, .3, r, 6, .45); box(-.9, 2.0, 0, .2, 2.9, .42, (.4, .2, .08)); box(-.9, 2.7, .42, .2, 2.95, 1.0, (.4, .2, .08)); ball(1.0, 2.8, 1.75, .22, (1, .8, .55), 8); box(.98, 2.78, 0, 1.02, 2.82, 1.6, (.1, .1, .1))
        elif t == 5: [plant(x, y, r, s) for x, y, s in ((-1.5, 3.4, 1.7), (-.6, 3.6, 1.2), (1.5, 3.2, 1.9), (.6, 3.7, 1.3), (-1.6, 1.8, 1.1))]; box(-.5, 2.2, .7, .8, 2.9, .76, (.5, .35, .2)); light(0, 2.4, 2.6, 26, jade, .3)
        elif t == 6: box(-1.95, 2.8, 1.5, 1.95, 2.84, 1.53, (.2, .2, .2)); [box(-1.7 + i * .55, 2.78, 1.5 - r.uniform(.5, 1.0), -1.3 + i * .55, 2.86, 1.5, r.choice([(.7, .65, .55), (.6, .1, .06), (.1, .25, .35), (.75, .45, .15)])) for i in range(6)]; box(-1.8, 3.5, 0, -.9, 4, .9, (.75, .75, .75)); box(.4, 3.4, 0, 1.8, 4, .75, (.35, .2, .1)); person(.9, 3.0, (.1, .25, .2))
        else: box(-1.9, 3.94, .6, 1.9, 4, 2.7, (.8, .72, .55), .6, .5); [box(x - .03, 3.9, .6, x + .03, 4, 2.7, (.12, .07, .04)) for x in (-1.9, -.95, 0, .95, 1.9)]; box(-1.9, 3.9, 1.6, 1.9, 4, 1.66, (.12, .07, .04)); box(-.8, 2.0, .3, .8, 2.9, .36, (.25, .08, .05)); [box(x - .25, 1.5, 0, x + .25, 1.9, .08, (.4, .1, .08)) for x in (-.5, .5)]; ball(0, 2.5, 2.4, .3, (1, .78, .5), 5, .8)
    elif k < 20: # offices
        shell((.6, .62, .62), (.16, .18, .2), (.7, .7, .7)); [box(x - .15, y - .55, 3.26, x + .15, y + .55, 3.3, (.85, .93, 1), .5, 5) for x in (-1, 1) for y in (1.0, 2.8)]; light(0, 2, 3.2, 38, cool, 2.0)
        for i, y in enumerate((1.4, 2.9)):
            for x in (-1.2, .5): box(x - .6, y, .7, x + .7, y + .6, .75, (.7, .68, .62)); box(x - .3, y + .35, .9, x + .3, y + .4, 1.3, (.35, .6, .8), .4, 1.8 if r.random() < .7 else .1); box(x - .6, y + .6, .5, x + .7, y + .63, 1.25, (.25, .35, .38)); r.random() < .5 and person(x + .1, y - .2, r.choice([(.08, .1, .14), (.5, .5, .5), (.12, .2, .2)]))
        if k % 2: shelf(-1.9, 1.9, 4, .8, r, 4, .5)
        else: box(-1.9, 3.96, 1.0, 1.9, 4, 2.8, (.3, .42, .46), .2)
    elif k < 24: # capsules, corridors, stairs
        shell((.45, .42, .36), (.2, .2, .2)); light(0, 2.0, 3.1, 40, warm, .8)
        if k == 20: box(-1.9, 1.0, 0, 1.9, 4, .6, (.75, .7, .62)); box(-1.9, 3.5, .6, 1.9, 4, .8, (.9, .88, .8)); box(-1.0, 3.94, 1.5, .8, 4, 2.4, (.5, .75, .9), .4, 2.5)
        elif k == 21: [box(s * 1.98 - .02, y, 0, s * 1.98 + .02, y + .8, 2.1, (.08, .3, .24)) for s in (-1, 1) for y in (.6, 2.2)]; [box(-.12, y, 3.22, .12, y + .6, 3.3, (1, .85, .6), .5, 8) for y in (.6, 1.9, 3.2)]
        elif k == 22: [box(-1.0, 1.0 + i * .28, 0, 1.6, 1.3 + i * .28, .18 * (i + 1), (.45, .44, .42)) for i in range(10)]; box(-1.1, 1, .9, -1.04, 3.9, 1.0, (.5, .1, .06))
        else: box(-1.9, 3.3, 0, 1.9, 4, 1.0, (.3, .3, .32)); shelf(-1.9, 1.9, 4, 1.1, r, 4, .5); person(-.7, 2.6); person(.5, 2.8, (.4, .38, .33))
    else:        # shops
        j = k - 24; shell([(.6, .45, .28), (.62, .62, .58), (.35, .5, .44), (.55, .22, .12), (.6, .56, .5), (.3, .32, .34), (.62, .5, .3), (.45, .45, .42)][j], (.22, .2, .18)); light(-.8, 1.6, 3.15, 70, warm if j % 2 == 0 else cool, .8); light(.9, 2.6, 3.15, 60, warm, .8)
        if j == 0: box(-1.9, 2.2, 0, 1.9, 2.7, 1.05, (.4, .22, .1)); shelf(-1.9, 1.9, 4, 1.2, r, 4, .5, .3, 1.4); person(-.4, 3.1, (.7, .68, .6)); [box(x - .15, 1.6, .6, x + .15, 1.9, .65, (.5, .08, .05)) for x in (-1.4, -.6, .2, 1.0)]; person(1.0, 1.8); [ball(x, 2.4, 2.4, .16, (1, .6, .25), 8) for x in (-1.2, 0, 1.2)]
        elif j == 1: shelf(-1.95, 1.95, 4, .2, r, 7, .42, .35, 1.5); [shelf(-1.6, 1.6, y, .1, r, 3, .42, .4, 1.5) for y in (2.4,)]; [box(-1.7, y, 3.24, 1.7, y + .12, 3.3, (.95, .97, 1), .5, 7) for y in (.8, 2.0, 3.2)]
        elif j == 2: [plant(x, y, r, s) for x, y, s in ((-1.5, 3.2, 1.9), (-.6, 3.5, 1.6), (.4, 3.4, 1.8), (1.5, 3.1, 2.0), (-1.4, 1.5, 1.2), (1.4, 1.4, 1.2))]; box(-.7, 2.0, 0, .7, 2.5, .9, (.6, .55, .45)); light(0, 3, 3.0, 40, jade, .5)
        elif j == 3: [box(-1.9 + i * .78, 3.3, 0, -1.25 + i * .78, 4, 1.9, (.08, .08, .1)) for i in range(5)]; [box(-1.85 + i * .78, 3.26, 1.0, -1.3 + i * .78, 3.3, 1.5, r.choice([(1, .5, .15), (.2, .9, .6), (1, .85, .6)]), .4, 4) for i in range(5)]; person(-.8, 2.8); person(.9, 2.9)
        elif j == 4: [box(-1.8 + i * 1.3, 2.6, .8, -.8 + i * 1.3, 3.2, .86, (.6, .5, .38)) for i in range(3)]; shelf(-1.9, 1.9, 4, .9, r, 4, .5, .3, 1.2); person(.2, 1.7, (.5, .1, .06)); box(-1.9, .5, 0, -1.2, 1.5, 1.0, (.7, .66, .6))
        elif j == 5: box(-1.9, 3.95, .8, 1.9, 4, 2.6, (.25, .3, .32)); [box(x, 3.88, 1.0 + (i % 3) * .5, x + .5, 3.95, 1.35 + (i % 3) * .5, r.choice([(.8, .4, .1), (.5, .5, .5), (.15, .4, .35)])) for i, x in enumerate(np.linspace(-1.8, 1.3, 8))]; box(-1.6, 1.8, 0, .6, 2.6, .9, (.35, .22, .12)); box(-.9, 1.9, .9, -.1, 2.3, 1.3, (.75, .3, .05)); person(1.2, 2.4, (.08, .16, .14))
        elif j == 6: [box(-1.9, 1.2 + i * .9, .5, -.9, 1.9 + i * .9, 1.0, (.6, .5, .35)) for i in range(3)]; [ball(-1.7 + r.random() * .7, 1.3 + r.random() * 2.4, 1.05, .09, r.choice([(.9, .35, .05), (.7, .1, .05), (.3, .5, .1)])) for _ in range(40)]; shelf(-.4, 1.95, 4, .3, r, 6, .44, .35, 1.4); person(.8, 2.6, (.3, .3, .1))
        else: [box(-1.7 + i * 1.2, 2.9, 0, -.9 + i * 1.2, 3.8, .5, (.35, .06, .05)) for i in range(3)]; [box(-1.75 + i * 1.2, 3.93, 1.0, -.85 + i * 1.2, 3.98, 2.2, (.7, .8, .8), .05, .25) for i in range(3)]; person(-1.2, 2.6, (.65, .63, .6)); [ball(-1.75 + i * .6, 3.9, 2.4, .07, (1, .9, .7), 14) for i in range(7)]


A = np.zeros((S * 4, S * 8, 3), np.uint8)
only = [int(x) for x in sys.argv[1].split(',')] if len(sys.argv) > 1 else range(32)
for k in only:
    for o in objs: bpy.data.objects.remove(o, do_unlink=True)
    objs.clear(); build(k); f = f'{TMP}/room{k}.png'; sc.render.filepath = f; sc.render.image_settings.color_mode = 'RGB'; bpy.ops.render.render(write_still=True)
for k in range(32): f = f'{TMP}/room{k}.png'; os.path.exists(f) and A.__setitem__((slice(k // 8 * S, k // 8 * S + S), slice(k % 8 * S, k % 8 * S + S)), np.asarray(Image.open(f).convert('RGB')))
Image.fromarray(A).save(OUT, quality=82, method=6); Image.fromarray(A).save(f'{ROOT}/shots/shinkai/rooms.png'); print(OUT, os.path.getsize(OUT) // 1024, 'KB')
