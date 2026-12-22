// raw buffers from bake.py → GLB with EXT_meshopt_compression. Usage: node pack.mjs <tmp/base> <out.glb>
import fs from 'node:fs';
import { MeshoptEncoder } from 'meshoptimizer';
await MeshoptEncoder.ready;
const [, , base, out] = process.argv;
const man = JSON.parse(fs.readFileSync(base + '.json', 'utf8')), raw = fs.readFileSync(base + '.bin');
const view = (T, off, n) => new T(raw.buffer.slice(raw.byteOffset + off, raw.byteOffset + off + n * T.BYTES_PER_ELEMENT));
const chunks = [], bufferViews = [], accessors = [], meshes = [], nodes = []; let len = 0, fallback = 0;
const push = (u8) => { const off = len; chunks.push(u8); len += u8.length; const pad = -len & 3; if (pad) { chunks.push(new Uint8Array(pad)); len += pad; } return off; };
function bv(enc, count, stride, mode, filter) {
  const off = push(enc), e = { buffer: 0, byteOffset: off, byteLength: enc.length, byteStride: stride, count, mode }; if (filter) e.filter = filter;
  const v = { buffer: 1, byteOffset: fallback, byteLength: count * stride, extensions: { EXT_meshopt_compression: e } };
  if (mode === 'ATTRIBUTES') { v.byteStride = stride; v.target = 34962; } else v.target = 34963;
  fallback += count * stride; fallback += -fallback & 3; return bufferViews.push(v) - 1;
}
const acc = (a) => accessors.push(a) - 1, bytes = (a) => new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
const permute = (src, n, map, count) => { const o = new src.constructor(count * n); for (let i = 0; i < map.length; i++) { const d = map[i]; if (d === 0xffffffff) continue; for (let k = 0; k < n; k++) o[d * n + k] = src[i * n + k]; } return o; };
for (const p of man.parts) {
  const idx = view(Uint32Array, p.idx, p.ni), [remap, nv] = MeshoptEncoder.reorderMesh(idx, true, false);
  const pos = permute(view(Float32Array, p.pos, p.nv * 3), 3, remap, nv), nor3 = permute(view(Float32Array, p.nor, p.nv * 3), 3, remap, nv), uvf = permute(view(Float32Array, p.uv, p.nv * 2), 2, remap, nv);
  const col = permute(view(Uint8Array, p.col, p.nv * 4), 4, remap, nv), mat = permute(view(Uint8Array, p.mat, p.nv * 4), 4, remap, nv), lit = permute(view(Uint16Array, p.lit, p.nv * 4), 4, remap, nv);
  const nor = new Float32Array(nv * 4), uv = new Uint16Array(nv * 2), mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
  for (let i = 0; i < nv; i++) { for (let k = 0; k < 3; k++) { nor[i * 4 + k] = nor3[i * 3 + k]; mn[k] = Math.min(mn[k], pos[i * 3 + k]); mx[k] = Math.max(mx[k], pos[i * 3 + k]); } uv[i * 2] = Math.round(Math.min(1, Math.max(0, uvf[i * 2])) * 65535); uv[i * 2 + 1] = Math.round(Math.min(1, Math.max(0, uvf[i * 2 + 1])) * 65535); }
  const E = (a, stride) => MeshoptEncoder.encodeVertexBuffer(bytes(a), nv, stride);
  const attributes = {
    POSITION: acc({ bufferView: bv(E(MeshoptEncoder.encodeFilterExp(pos, nv, 12, 15, 'SharedComponent'), 12), nv, 12, 'ATTRIBUTES', 'EXPONENTIAL'), componentType: 5126, count: nv, type: 'VEC3', min: mn, max: mx }),
    NORMAL: acc({ bufferView: bv(E(MeshoptEncoder.encodeFilterOct(nor, nv, 8, 11), 8), nv, 8, 'ATTRIBUTES', 'OCTAHEDRAL'), componentType: 5122, normalized: true, count: nv, type: 'VEC3' }),
    TEXCOORD_0: acc({ bufferView: bv(E(uv, 4), nv, 4, 'ATTRIBUTES'), componentType: 5123, normalized: true, count: nv, type: 'VEC2' }),
    _COL: acc({ bufferView: bv(E(col, 4), nv, 4, 'ATTRIBUTES'), componentType: 5121, normalized: true, count: nv, type: 'VEC4' }),
    _MAT: acc({ bufferView: bv(E(mat, 4), nv, 4, 'ATTRIBUTES'), componentType: 5121, normalized: true, count: nv, type: 'VEC4' }),
    _LIT: acc({ bufferView: bv(E(lit, 8), nv, 8, 'ATTRIBUTES'), componentType: 5123, normalized: true, count: nv, type: 'VEC4' }),
  };
  const big = nv > 65535, ib = big ? idx : new Uint16Array(idx), is = big ? 4 : 2;
  const indices = acc({ bufferView: bv(MeshoptEncoder.encodeIndexBuffer(bytes(ib), idx.length, is), idx.length, is, 'TRIANGLES'), componentType: big ? 5125 : 5123, count: idx.length, type: 'SCALAR' });
  meshes.push({ name: p.name, primitives: [{ attributes, indices }] }); nodes.push({ name: p.name, mesh: meshes.length - 1 });
}
const bin = Buffer.concat(chunks.map((c) => Buffer.from(c.buffer, c.byteOffset, c.byteLength)));
const gltf = { asset: { version: '2.0', generator: 'afterglow stages' }, extensionsUsed: ['EXT_meshopt_compression'], extensionsRequired: ['EXT_meshopt_compression'], scene: 0, scenes: [{ nodes: nodes.map((_, i) => i), extras: man.meta }], nodes, meshes, accessors, bufferViews, buffers: [{ byteLength: bin.length }, { byteLength: fallback, extensions: { EXT_meshopt_compression: { fallback: true } } }] };
let js = Buffer.from(JSON.stringify(gltf)); js = Buffer.concat([js, Buffer.alloc(-js.length & 3, 0x20)]);
const head = Buffer.alloc(12); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + js.length + 8 + bin.length, 8);
const ch = (n, t) => { const b = Buffer.alloc(8); b.writeUInt32LE(n, 0); b.writeUInt32LE(t, 4); return b; };
fs.writeFileSync(out, Buffer.concat([head, ch(js.length, 0x4e4f534a), js, ch(bin.length, 0x004e4942), bin]));
console.log(out.split('/').pop(), (fs.statSync(out).size / 1e6).toFixed(2), 'MB');
