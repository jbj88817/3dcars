"""Fast EEVEE contact sheets for judging form: gloss paint, zebra and silhouette."""
import bpy, math, zlib, struct, os, numpy as np
from mathutils import Vector
from kernel import to_blender
from mats import TABLE, M

VIEWS = {
    'r34': (212, 13, 7.6, 40), 'r34b': (150, 17, 7.0, 34), 'chase': (180, 17, 7.0, 44), 'f34': (32, 12, 7.6, 40), 'f34l': (-28, 6, 7.0, 34),
    'side': (90, 4, 9.5, 36), 'top': (90, 89, 11, 30), 'front': (0, 8, 8, 30), 'rear': (180, 6, 7, 30), 'rlow': (205, 5, 6.2, 34),
    'r34c': (222, 22, 5.2, 34), 'f34c': (40, 20, 5.2, 34),
}


def write_png(path, a):
    a = np.clip(a, 0, 255).astype(np.uint8)
    h, w, c = a.shape
    raw = np.concatenate([np.zeros((h, 1), np.uint8), a.reshape(h, -1)], 1).tobytes()
    ch = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d))
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, 'wb').write(b'\x89PNG\r\n\x1a\n' + ch(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 6 if c == 4 else 2, 0, 0, 0)) + ch(b'IDAT', zlib.compress(raw, 6)) + ch(b'IEND', b''))


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def _mat(i, mode, paint):
    t = TABLE[i]
    m = bpy.data.materials.new(t['name'])
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    out = nt.nodes['Material Output']
    if mode == 'black':
        e = nt.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (0, 0, 0, 1)
        nt.links.new(e.outputs[0], out.inputs[0])
        return m
    if mode == 'zebra' and t['name'] in ('paint', 'glass'):
        tc = nt.nodes.new('ShaderNodeTexCoord'); sep = nt.nodes.new('ShaderNodeSeparateXYZ')
        nt.links.new(tc.outputs['Reflection'], sep.inputs[0])
        mu = nt.nodes.new('ShaderNodeMath'); mu.operation = 'MULTIPLY'; mu.inputs[1].default_value = 34
        nt.links.new(sep.outputs[2], mu.inputs[0])
        s = nt.nodes.new('ShaderNodeMath'); s.operation = 'SINE'; nt.links.new(mu.outputs[0], s.inputs[0])
        g = nt.nodes.new('ShaderNodeMath'); g.operation = 'GREATER_THAN'; g.inputs[1].default_value = 0; nt.links.new(s.outputs[0], g.inputs[0])
        e = nt.nodes.new('ShaderNodeEmission'); nt.links.new(g.outputs[0], e.inputs[0]); nt.links.new(e.outputs[0], out.inputs[0])
        return m
    rgb = paint if t['name'] in ('paint', 'base') else t['rgb']
    b.inputs['Base Color'].default_value = (*rgb, 1)
    b.inputs['Roughness'].default_value = t['rough']
    b.inputs['Metallic'].default_value = t['metal']
    if t['name'] == 'paint':
        b.inputs['Metallic'].default_value = .35
        b.inputs['Coat Weight'].default_value = 1; b.inputs['Coat Roughness'].default_value = .03
    if t['emi']:
        col = {'e_tail': (1, .02, .03), 'e_tail2': (1, .02, .03), 'e_brake': (1, .05, .03), 'e_head': (1, .95, .85), 'e_drl': (1, .95, .85), 'e_nozzle': (.3, .5, 1)}.get(t['name'], (.2, .8, 1))
        b.inputs['Emission Color'].default_value = (*col, 1)
        b.inputs['Emission Strength'].default_value = 4
    return m


def sheet(mesh, path, views=('r34', 'side', 'chase', 'f34'), mode='paint', paint=(.55, .035, .02), w=800, h=450, cols=2, scale=1.0):
    """mesh: kernel.Mesh with M ids in .mat"""
    reset()
    sc = bpy.context.scene
    ob = to_blender(mesh, 'car')
    me = ob.data
    n = np.zeros((len(me.loops), 3), np.float32)
    me.attributes['N0'].data.foreach_get('vector', n.ravel())
    n = mesh.n.astype(np.float32)
    me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
    me.normals_split_custom_set([tuple(x) for x in n])
    used = sorted(set(mesh.mat.tolist()))
    for i in used:
        me.materials.append(_mat(i, mode, paint))
    me.polygons.foreach_set('material_index', np.array([used.index(i) for i in mesh.mat], np.int32))
    # studio
    wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True
    bg = wd.node_tree.nodes['Background']
    bg.inputs[0].default_value = (1, 1, 1, 1) if mode == 'black' else (.055, .06, .07, 1)
    bg.inputs[1].default_value = 1
    def area(loc, target, sx, sy, power, col=(1, 1, 1)):
        l = bpy.data.lights.new('a', 'AREA'); l.shape = 'RECTANGLE'; l.size, l.size_y = sx, sy; l.energy = power; l.color = col
        o = bpy.data.objects.new('a', l); sc.collection.objects.link(o)
        o.location = loc; o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    if mode not in ('black',):
        area((0, 0, 5.2), (0, 0, 0), 2.0, 7, 420)
        area((-5.5, -1.5, 2.6), (0, 0, .5), 6, 1.0, 260, (.85, .92, 1))
        area((5.5, -2.5, 2.2), (0, 0, .5), 6, .7, 230, (1, .93, .85))
        area((0, -7, 2.8), (0, 0, .6), 4, .8, 200)
        area((0, 7, 2.5), (0, 0, .6), 4, .8, 160)
        # floor
        me2 = bpy.data.meshes.new('f'); s = 30
        me2.from_pydata([(-s, -s, 0), (s, -s, 0), (s, s, 0), (-s, s, 0)], [], [(0, 1, 2, 3)])
        f = bpy.data.objects.new('f', me2); sc.collection.objects.link(f)
        fm = bpy.data.materials.new('floor'); fm.use_nodes = True
        fb = fm.node_tree.nodes['Principled BSDF']; fb.inputs['Base Color'].default_value = (.10, .105, .115, 1); fb.inputs['Roughness'].default_value = .35
        me2.materials.append(fm)
    sc.render.engine = 'BLENDER_EEVEE'
    ee = sc.eevee
    ee.taa_render_samples = 24
    for k, v in (('use_raytracing', True),):
        if hasattr(ee, k): setattr(ee, k, v)
    sc.view_settings.view_transform = 'Standard' if mode in ('black', 'zebra') else 'AgX'
    if mode not in ('black', 'zebra'):
        sc.view_settings.look = 'AgX - Medium High Contrast'
    sc.render.resolution_x, sc.render.resolution_y = int(w * scale), int(h * scale)
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam
    tiles = []
    for v in views:
        az, el, d, fov = VIEWS[v] if isinstance(v, str) else v[:4]
        tgt = Vector((0, 0, .5)) if isinstance(v, str) or len(v) < 5 else Vector(v[4])
        a, e = math.radians(az), math.radians(el)
        # azimuth 0 = in front of the car (+Y), 90 = its right side
        dirv = Vector((math.sin(a) * math.cos(e), math.cos(a) * math.cos(e), math.sin(e)))
        cam.location = tgt + dirv * d
        cam.rotation_euler = (-dirv).to_track_quat('-Z', 'Y').to_euler()
        cam.data.angle = math.radians(fov)
        fp = '/tmp/_tile.png'
        sc.render.filepath = fp
        bpy.ops.render.render(write_still=True)
        im = bpy.data.images.load(fp, check_existing=False)
        px = np.zeros(len(im.pixels), np.float32); im.pixels.foreach_get(px)
        a4 = px.reshape(im.size[1], im.size[0], 4)[::-1, :, :3]
        im.colorspace_settings.name = 'Non-Color'
        tiles.append((a4 * 255))
        bpy.data.images.remove(im)
    while len(tiles) % cols:
        tiles.append(np.zeros_like(tiles[0]))
    rows = [np.concatenate(tiles[i:i + cols], 1) for i in range(0, len(tiles), cols)]
    write_png(path, np.concatenate(rows, 0))
    print('sheet', path)
