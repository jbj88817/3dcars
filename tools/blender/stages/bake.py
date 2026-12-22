"""Turns kit meshes into a GLB with light baked per vertex.

Every vertex gets four numbers: the light it receives from each of four light groups, path traced in Cycles (direct and bounced).
The runtime multiplies them with live colours, so lamps can be dimmed, swept and tinted while the global illumination stays right.
Sampling trick: each vertex becomes a millimetre-sized triangle with its own texel, so Cycles bakes arbitrary points and no lightmap
or second UV set is needed.
"""
import json, os, subprocess, time
import bpy
import numpy as np
from kit import Mesh, join, unit

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(HERE, '../../..'))
TMP = os.path.join(ROOT, 'node_modules/.cache/afterglow-stages'); OUT = os.path.join(ROOT, 'public/assets/stages')
GROUPS = 4


class Table:
    """Material ids. rgb linear albedo, emi = runtime emission channel (0 none), group = light group it feeds (-1 none), power = radiance while baking."""
    def __init__(s): s.rows = []; s.ids = {}
    def add(s, name, rgb=(.5, .5, .5), rough=.6, metal=0., pat=0, emi=0, group=-1, power=0., export=True):
        if np.isscalar(rgb): rgb = (rgb,) * 3
        s.ids[name] = len(s.rows); s.rows.append(dict(name=name, rgb=rgb, rough=rough, metal=metal, pat=pat, emi=emi, group=group, power=power, export=export)); return s.ids[name]
    def __getitem__(s, k): return s.ids[k]
    def col(s, k): return np.array([r[k] for r in s.rows])


def build_verts(m):
    """Split corners into unique vertices."""
    N = m.corner_normals().reshape(-1, 3); idx = m.t.ravel(); P = m.v[idx]; U = m.uv.reshape(-1, 2); M = np.repeat(m.mat, 3)
    key = np.column_stack([np.round(P * 5e4), np.round(N * 500), np.round(U * 4000), M]).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
    return dict(p=P[first], n=N[first], uv=U[first], mat=M[first], tri=inv.reshape(-1, 3))


def _object(name, v, t, mats=None, mat_idx=None):
    me = bpy.data.meshes.new(name); me.vertices.add(len(v)); me.vertices.foreach_set('co', np.asarray(v, np.float32).ravel())
    me.loops.add(len(t) * 3); me.loops.foreach_set('vertex_index', np.asarray(t, np.int32).ravel())
    me.polygons.add(len(t)); me.polygons.foreach_set('loop_start', np.arange(0, len(t) * 3, 3, dtype=np.int32)); me.polygons.foreach_set('loop_total', np.full(len(t), 3, np.int32))
    if mats:
        for x in mats: me.materials.append(x)
    if mat_idx is not None: me.polygons.foreach_set('material_index', np.asarray(mat_idx, np.int32))
    me.update(calc_edges=True); ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob); return ob


def bake_light(points, normals, occ, table, spp):
    """points (n, 3), normals → (n, 4) light per group."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; cy = sc.cycles
    pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'METAL'; pr.get_devices()
    for d in pr.devices: d.use = d.type == 'METAL'
    cy.device = 'GPU'; cy.samples = spp; cy.use_denoising = False; cy.use_adaptive_sampling = False; cy.max_bounces = 6; cy.diffuse_bounces = 5; cy.glossy_bounces = 1; cy.caustics_reflective = cy.caustics_refractive = False; cy.sample_clamp_indirect = 8
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[1].default_value = 0
    mats, emit = [], []
    for r in table.rows:
        m = bpy.data.materials.new(r['name']); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); o = nt.nodes.new('ShaderNodeOutputMaterial')
        if r['group'] >= 0:
            e = nt.nodes.new('ShaderNodeEmission'); e.inputs[1].default_value = 0; nt.links.new(e.outputs[0], o.inputs[0]); emit.append((r['group'], r['power'], e))
        else:
            b = nt.nodes.new('ShaderNodeBsdfDiffuse'); k = 1 - .5 * r['metal']; b.inputs[0].default_value = (*[min(.8, c * k) for c in r['rgb']], 1); nt.links.new(b.outputs[0], o.inputs[0])
        mats.append(m)
    _object('set', occ.v, occ.t, mats, occ.mat)
    n = len(points); S = int(np.ceil(np.sqrt(n))); R = S * 2
    a = np.where(np.abs(normals[:, 1:2]) < .9, [[0, 1., 0]], [[1., 0, 0]]); T = unit(np.cross(a, normals)); B = np.cross(normals, T); e = .0012
    V = np.stack([points - T * e - B * e, points + T * 2 * e - B * e, points - T * e + B * 2 * e], 1).reshape(-1, 3)
    mat = bpy.data.materials.new('sample'); mat.use_nodes = True; nt = mat.node_tree; nt.nodes.clear(); o = nt.nodes.new('ShaderNodeOutputMaterial'); b = nt.nodes.new('ShaderNodeBsdfDiffuse'); b.inputs[0].default_value = (1, 1, 1, 1); nt.links.new(b.outputs[0], o.inputs[0])
    img = bpy.data.images.new('light', R, R, alpha=False, float_buffer=True); img.colorspace_settings.name = 'Non-Color'; tx = nt.nodes.new('ShaderNodeTexImage'); tx.image = img; nt.nodes.active = tx
    ob = _object('samples', V, np.arange(n * 3).reshape(-1, 3), [mat])
    for k in ('visible_diffuse', 'visible_glossy', 'visible_shadow', 'visible_transmission', 'visible_volume_scatter'): setattr(ob, k, False)
    i = np.arange(n); x, y = (i % S) * 2, (i // S) * 2
    uv = np.stack([np.stack([x, y], 1), np.stack([x + 2, y], 1), np.stack([x, y + 2], 1)], 1).reshape(-1, 2) / R
    l = ob.data.uv_layers.new(name='u'); l.data.foreach_set('uv', uv.astype(np.float32).ravel())
    bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    out = np.zeros((n, GROUPS)); buf = np.zeros(R * R * 4, np.float32)
    for g in range(GROUPS):
        on = [q for q in emit if q[0] == g]
        if not on: continue
        for q in emit: q[2].inputs[1].default_value = q[1] if q[0] == g else 0
        t = time.time(); bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=0, use_clear=True)
        img.pixels.foreach_get(buf); px = buf.reshape(R, R, 4)[:, :, :3].mean(2); out[:, g] = px[y, x]
        print(f'  light group {g}: {n} points {time.time() - t:.1f}s  mean {out[:, g].mean():.4f} max {out[:, g].max():.3f}', flush=True)
    return out


def export(name, parts, table, occluders=(), spp=256, meta=None):
    """parts: {name: Mesh}. occluders: extra meshes that only exist while baking (window glow, blockers)."""
    t0 = time.time(); os.makedirs(TMP, exist_ok=True); os.makedirs(OUT, exist_ok=True)
    B = {k: build_verts(m) for k, m in parts.items()}
    P, N, own, base = [], [], [], 0
    for k, b in B.items():
        tri = b['tri']; c = b['p'][tri].mean(1); corner = tri.ravel(); face = np.repeat(np.arange(len(tri)), 3)
        # up to three corners per vertex, moved a little into their faces so points in creases do not sit inside the neighbour
        o = np.argsort(corner, kind='stable'); cs = corner[o]; st = np.r_[True, cs[1:] != cs[:-1]]; rank = np.arange(len(cs)) - np.maximum.accumulate(np.where(st, np.arange(len(cs)), 0)); use = o[rank < 3]
        v = corner[use]; d = c[face[use]] - b['p'][v]; L = np.linalg.norm(d, axis=1, keepdims=True); d = d * np.minimum(.22, .03 / np.maximum(L, 1e-9))
        P.append(b['p'][v] + d + b['n'][v] * .004); N.append(b['n'][v]); own.append(v + base); b['base'] = base; base += len(b['p'])
    P, N, own = np.concatenate(P), np.concatenate(N), np.concatenate(own)
    L = bake_light(P, N, join(list(parts.values()) + list(occluders)), table, spp)
    lit = L.sum(1) > 1e-6; s = np.zeros((base, GROUPS)); w = np.zeros(base)
    np.add.at(s, own[lit], L[lit]); np.add.at(w, own[lit], 1); s /= np.maximum(w, 1)[:, None]; have = w > 0
    # vertices buried in a neighbour: take the light of the vertices they are connected to
    E = np.concatenate([np.concatenate([b['tri'][:, [0, 1]], b['tri'][:, [1, 2]], b['tri'][:, [2, 0]]]) + b['base'] for b in B.values()]); E = np.concatenate([E, E[:, ::-1]])
    for _ in range(3):
        k = ~have[E[:, 0]] & have[E[:, 1]]; q = np.zeros((base, GROUPS)); c = np.zeros(base); np.add.at(q, E[k, 0], s[E[k, 1]]); np.add.at(c, E[k, 0], 1); hit = c > 0; s[hit] = q[hit] / c[hit][:, None] * .7; have |= hit
    scale = np.array([max(np.percentile(s[:, g], 99.7), 1e-4) for g in range(GROUPS)])
    enc = np.sqrt(np.clip(s / scale, 0, 1)); enc = (np.round(enc * 1023).astype(np.uint16) << 6)
    blob = bytearray(); man = dict(parts=[], meta=dict(meta or {}, lit=[float(x) for x in scale]))
    rgb, rough, metal, emi, pat, exp = table.col('rgb'), table.col('rough'), table.col('metal'), table.col('emi'), table.col('pat'), table.col('export')
    for k, b in B.items():
        tri = b['tri'][exp[b['mat'][b['tri'][:, 0]]]]; used, inv = np.unique(tri, return_inverse=True); M = b['mat'][used]
        col = np.column_stack([np.sqrt(np.clip(rgb[M], 0, 1)), np.zeros(len(used))]); mt = np.column_stack([rough[M], metal[M], emi[M] / 255, pat[M] / 255])
        e = dict(name=k, ni=len(inv.ravel()), nv=len(used))
        for q, a in dict(idx=inv.ravel().astype(np.uint32), pos=b['p'][used].astype(np.float32), nor=b['n'][used].astype(np.float32), uv=b['uv'][used].astype(np.float32), col=np.round(col * 255).astype(np.uint8), mat=np.round(mt * 255).astype(np.uint8), lit=enc[used + b['base']]).items():
            e[q] = len(blob); blob += a.tobytes(); blob += b'\0' * (-len(blob) % 4)
        man['parts'].append(e); print(f'  {k}: {e["ni"] // 3} tris {e["nv"]} verts', flush=True)
    open(f'{TMP}/{name}.bin', 'wb').write(blob); json.dump(man, open(f'{TMP}/{name}.json', 'w'))
    subprocess.check_call(['node', os.path.join(HERE, 'pack.mjs'), f'{TMP}/{name}', f'{OUT}/{name}.glb'], cwd=ROOT); print(f'{name}: {time.time() - t0:.0f}s')
