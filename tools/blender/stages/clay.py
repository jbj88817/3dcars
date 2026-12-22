"""Quick clay picture of the driver, to judge the sculpt without the game."""
import math
import bpy
import numpy as np


def preview(out, v, n, t, part, ao, cr, cup, size=(1900, 1150)):
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; cy = sc.cycles; pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'METAL'; pr.get_devices()
    for d in pr.devices: d.use = d.type == 'METAL'
    cy.device = 'GPU'; cy.samples = 48; cy.use_denoising = True; w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.05, .06, .08, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 1.
    def mat(name, c, r, m=0., e=0):
        x = bpy.data.materials.new(name); x.use_nodes = True; b = x.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = r; b.inputs['Metallic'].default_value = m; b.inputs['Coat Weight'].default_value = 1. if r < .3 else 0
        if e: b.inputs['Emission Color'].default_value = (*c, 1); b.inputs['Emission Strength'].default_value = e
        return x
    M = [mat('suit', (.42, .09, .05), .8), mat('yoke', (.05, .05, .055), .28), mat('glove', (.06, .06, .065), .6), mat('boot', (.55, .52, .48), .45), mat('helmet', (.75, .72, .66), .2), mat('rubber', (.02, .02, .02), .7), mat('visor', (.02, .015, .02), .04, .6), mat('gold', (1., .62, .22), .15, 1.), mat('goldS', (.95, .6, .22), .35, 1.), mat('onyx', (.01, .01, .01), .1), mat('line', (1, .5, .2), .3, 0, 6), mat('core', (1, .6, .3), .3, 0, 8)]
    from __main__ import HC, visor_d
    def add(v, n, t, mi, loc, rot=0, s=1):
        me = bpy.data.meshes.new('m'); me.from_pydata(v.tolist(), [], t.tolist()); [me.materials.append(x) for x in M]; me.polygons.foreach_set('material_index', np.asarray(mi, np.int32)); me.polygons.foreach_set('use_smooth', np.ones(len(t), bool)); me.normals_split_custom_set_from_vertices(n.tolist()); ob = bpy.data.objects.new('m', me); sc.collection.objects.link(ob)
        ob.rotation_euler = (math.pi / 2, 0, math.radians(rot)); ob.location = loc; ob.scale = (s,) * 3
    c = v[t].mean(1); fp = np.round(np.median(part[t], 1)).astype(int); vis = (fp == 4) & (visor_d(c - HC) > 0); fp[vis] = 6
    for i, (r, x) in enumerate(((0, -2.05), (40, -.75), (90, .25), (180, 1.35))): add(v, n, t, fp, (x, 0, 0), r)
    add(cup['p'], cup['n'], cup['tri'], 7 + cup['mat'][cup['tri'][:, 0]], (2.35, -.6, .02), 20, 1.9)
    for i, r in enumerate((20, -60, 150)): add(v, n, t, fp, (30 + i * .72, 0, 0), r)
    fl = bpy.data.meshes.new('f'); fl.from_pydata([(-20, -20, 0), (20, -20, 0), (20, 20, 0), (-20, 20, 0)], [], [(0, 1, 2, 3)]); fl.materials.append(mat('floor', (.10, .10, .11), .5)); sc.collection.objects.link(bpy.data.objects.new('f', fl))
    def light(p, tgt, size_, e, c):
        l = bpy.data.lights.new('l', 'AREA'); l.size = size_; l.energy = e; l.color = c; o = bpy.data.objects.new('l', l); sc.collection.objects.link(o); o.location = p; d = np.array(tgt, float) - p; from mathutils import Vector; o.rotation_euler = Vector(d).to_track_quat('-Z', 'Y').to_euler()
    light((-4, -5, 5), (0, 0, 1), 2.5, 700, (1, .95, .88)); light((5, 3, 4), (0, 0, 1), 2, 900, (.7, .82, 1)); light((-5, 4, 3), (0, 0, 1), 2, 600, (1, .7, .5))
    cam = bpy.data.cameras.new('c'); cam.lens = 62; co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); co.location = (.25, -9.0, 1.15); co.rotation_euler = (math.radians(88.6), 0, 0); sc.camera = co
    sc.render.resolution_x, sc.render.resolution_y = size; sc.view_settings.view_transform = 'AgX'; sc.view_settings.exposure = .4; sc.render.filepath = out; bpy.ops.render.render(write_still=True)
    for q in ((26, -5, 5), (35, 3, 4), (25, 4, 3)): light(q, (30.7, 0, 1.4), 2, 700, (1, .95, .9))
    co.location = (30.72, -4.6, 1.52); co.rotation_euler = (math.radians(89.5), 0, 0); cam.lens = 74; sc.render.filepath = out.replace('.png', 'b.png'); bpy.ops.render.render(write_still=True)
