// raw buffers from build.py → GLB with EXT_meshopt_compression. Usage: node pack.mjs <tmp/base> <out.glb>
import fs from 'node:fs';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
const [, , base, out] = process.argv;
const man = JSON.parse(fs.readFileSync(base + '.json', 'utf8'));
const raw = fs.readFileSync(base + '.bin');
const view = (T, off, n) => new T(raw.buffer.slice(raw.byteOffset + off, raw.byteOffset + off + n * T.BYTES_PER_ELEMENT));
const chunks = []; let len = 0; let fallback = 0;
const bufferViews = [], accessors = [], meshes = [], nodes = [];
function push(u8) { const off = len; chunks.push(u8); len += u8.length; const pad = -len & 3; if (pad) { chunks.push(new Uint8Array(pad)); len += pad; } return off; }
function bv(enc, count, stride, mode, filter) {
  const off = push(enc);
  const e = { buffer: 0, byteOffset: off, byteLength: enc.length, byteStride: stride, count, mode };
  if (filter) e.filter = filter;
  const v = { buffer: 1, byteOffset: fallback, byteLength: count * stride, extensions: { EXT_meshopt_compression: e } };
  if (mode === 'ATTRIBUTES') { v.byteStride = stride; v.target = 34962; } else v.target = 34963;
  fallback += count * stride; fallback += -fallback & 3;
  return bufferViews.push(v) - 1;
}
const acc = (a) => accessors.push(a) - 1;
const permute = (src, n, map, count) => { const o = new src.constructor(count * n); for (let i = 0; i < map.length; i++) { const d = map[i]; if (d === 0xffffffff) continue; for (let k = 0; k < n; k++) o[d * n + k] = src[i * n + k]; } return o; };
const bytes = (a) => new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
/** Triangle budgets per LOD. The modeller already builds coarser parts; this takes out what the eye will not miss. */
const BUDGET = [108000, 25000, 5200];
/** All classes are simplified as one mesh, so paint and trim keep meeting along their shared edges. Returns indices per class. */
function simplify(L, li) {
  const total = L.reduce((a, p) => a + p.ni, 0), want = BUDGET[li] * 3; const own = L.map((p) => new Uint32Array(view(Uint32Array, p.idx, p.ni)));
  if (total <= want) return own;
  const nv = L.reduce((a, p) => a + p.nv, 0), idx = new Uint32Array(total), pos = new Float32Array(nv * 3), at = new Float32Array(nv * 5), cls = new Uint8Array(nv), base = []; let v = 0, t = 0;
  L.forEach((p, k) => {
    base.push(v); own[k].forEach((q) => { idx[t++] = q + v; }); pos.set(view(Float32Array, p.pos, p.nv * 3), v * 3);
    const n = view(Float32Array, p.nor, p.nv * 3), c = view(Uint8Array, p.col, p.nv * 4), m = view(Uint8Array, p.mat, p.nv * 4);
    for (let i = 0; i < p.nv; i++) { const o = (v + i) * 5; at[o] = n[i * 3]; at[o + 1] = n[i * 3 + 1]; at[o + 2] = n[i * 3 + 2]; at[o + 3] = c[i * 4 + 3] / 255; at[o + 4] = m[i * 4 + 2] ? 1 : 0; cls[v + i] = k; }
    v += p.nv;
  });
  let out = idx, err = 0;
  for (const [e, flags] of [[li ? 0.004 : 0.0008, []], [li ? 0.02 : 0.003, []], [0.05, ['Prune']], [0.15, ['Prune', 'Permissive']]]) {
    [out, err] = MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, at, 5, li ? [0.35, 0.35, 0.35, 0.25, 0] : [0.8, 0.8, 0.8, 0.5, 0], null, want, e, flags);
    if (out.length <= want * 1.02) break;
  }
  const parts = L.map(() => []); for (let i = 0; i < out.length; i += 3) { const k = cls[out[i]]; parts[k].push(out[i] - base[k], out[i + 1] - base[k], out[i + 2] - base[k]); }
  console.log(`  lod${li}: ${total / 3} -> ${out.length / 3} tris, error ${(err * 100).toFixed(2)}%`);
  return parts.map((a) => new Uint32Array(a));
}
man.lods.forEach((L, li) => {
  const prims = [], cut = simplify(L, li);
  for (const [pi, p] of L.entries()) {
    const idx = cut[pi]; if (!idx.length) continue;
    const [remap, nv] = MeshoptEncoder.reorderMesh(idx, true, false);
    const pos = permute(view(Float32Array, p.pos, p.nv * 3), 3, remap, nv);
    const nor3 = permute(view(Float32Array, p.nor, p.nv * 3), 3, remap, nv);
    const uvf = permute(view(Float32Array, p.uv, p.nv * 2), 2, remap, nv);
    const col = permute(view(Uint8Array, p.col, p.nv * 4), 4, remap, nv);
    const mat = permute(view(Uint8Array, p.mat, p.nv * 4), 4, remap, nv);
    const b1 = permute(view(Uint8Array, p.bone, p.nv), 1, remap, nv);
    const nor = new Float32Array(nv * 4); const uv = new Uint16Array(nv * 2); const bone = new Uint8Array(nv * 4);
    const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
    for (let i = 0; i < nv; i++) {
      for (let k = 0; k < 3; k++) { nor[i * 4 + k] = nor3[i * 3 + k]; mn[k] = Math.min(mn[k], pos[i * 3 + k]); mx[k] = Math.max(mx[k], pos[i * 3 + k]); }
      uv[i * 2] = Math.round(uvf[i * 2] * 65535); uv[i * 2 + 1] = Math.round(uvf[i * 2 + 1] * 65535);
      bone[i * 4] = b1[i];
    }
    const E = (a, stride) => MeshoptEncoder.encodeVertexBuffer(bytes(a), nv, stride);
    const attributes = {
      POSITION: acc({ bufferView: bv(E(MeshoptEncoder.encodeFilterExp(pos, nv, 12, 16, 'SharedComponent'), 12), nv, 12, 'ATTRIBUTES', 'EXPONENTIAL'), componentType: 5126, count: nv, type: 'VEC3', min: mn, max: mx }),
      NORMAL: acc({ bufferView: bv(E(MeshoptEncoder.encodeFilterOct(nor, nv, 8, li ? 11 : 13), 8), nv, 8, 'ATTRIBUTES', 'OCTAHEDRAL'), componentType: 5122, normalized: true, count: nv, type: 'VEC3' }),
      TEXCOORD_0: acc({ bufferView: bv(E(uv, 4), nv, 4, 'ATTRIBUTES'), componentType: 5123, normalized: true, count: nv, type: 'VEC2' }),
      _COL: acc({ bufferView: bv(E(col, 4), nv, 4, 'ATTRIBUTES'), componentType: 5121, normalized: true, count: nv, type: 'VEC4' }),
      _MAT: acc({ bufferView: bv(E(mat, 4), nv, 4, 'ATTRIBUTES'), componentType: 5121, normalized: true, count: nv, type: 'VEC4' }),
      _BONE: acc({ bufferView: bv(E(bone, 4), nv, 4, 'ATTRIBUTES'), componentType: 5121, count: nv, type: 'VEC4' }),
    };
    const big = nv > 65535, ib = big ? idx : new Uint16Array(idx), is = big ? 4 : 2;
    const indices = acc({ bufferView: bv(MeshoptEncoder.encodeIndexBuffer(bytes(ib), idx.length, is), idx.length, is, 'TRIANGLES'), componentType: big ? 5125 : 5123, count: idx.length, type: 'SCALAR' });
    prims.push({ attributes, indices, extras: { cls: p.cls } });
  }
  meshes.push({ name: `lod${li}`, primitives: prims });
  nodes.push({ name: `lod${li}`, mesh: li });
});
const bin = Buffer.concat(chunks.map((c) => Buffer.from(c.buffer, c.byteOffset, c.byteLength)));
const gltf = {
  asset: { version: '2.0', generator: 'afterglow cars' }, extensionsUsed: ['EXT_meshopt_compression'], extensionsRequired: ['EXT_meshopt_compression'],
  scene: 0, scenes: [{ nodes: nodes.map((_, i) => i), extras: { bones: man.bones, meta: man.meta } }], nodes, meshes, accessors, bufferViews,
  buffers: [{ byteLength: bin.length }, { byteLength: fallback, extensions: { EXT_meshopt_compression: { fallback: true } } }],
};
let js = Buffer.from(JSON.stringify(gltf)); js = Buffer.concat([js, Buffer.alloc(-js.length & 3, 0x20)]);
const head = Buffer.alloc(12); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + js.length + 8 + bin.length, 8);
const ch = (n, t) => { const b = Buffer.alloc(8); b.writeUInt32LE(n, 0); b.writeUInt32LE(t, 4); return b; };
fs.writeFileSync(out, Buffer.concat([head, ch(js.length, 0x4e4f534a), js, ch(bin.length, 0x004e4942), bin]));
console.log(out.split('/').pop(), (fs.statSync(out).size / 1e6).toFixed(2), 'MB');
