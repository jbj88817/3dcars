// Generic packer: <base>.json + <base>.bin → GLB with EXT_meshopt_compression. Usage: node pack.mjs <base> <out.glb>
// json: { meshes: [{ name, extras?, nv, ni, attrs: { POSITION: {off, type:'f32', n:3}, NORMAL: ..., COLOR_0|_X: {type:'u8', n:4} }, idx: off }] }
import fs from 'node:fs';
import { MeshoptEncoder as E } from 'meshoptimizer';
await E.ready;
const [, , base, out] = process.argv, man = JSON.parse(fs.readFileSync(base + '.json', 'utf8')), raw = fs.readFileSync(base + '.bin');
const get = (T, off, n) => new T(raw.buffer.slice(raw.byteOffset + off, raw.byteOffset + off + n * T.BYTES_PER_ELEMENT));
const chunks = [], bufferViews = [], accessors = [], meshes = [], nodes = []; let len = 0, fb = 0;
const bv = (enc, count, stride, mode, filter) => {
  const off = len, pad = -enc.length & 3; chunks.push(enc); if (pad) chunks.push(new Uint8Array(pad)); len += enc.length + pad;
  const e = { buffer: 0, byteOffset: off, byteLength: enc.length, byteStride: stride, count, mode }; if (filter) e.filter = filter;
  const v = { buffer: 1, byteOffset: fb, byteLength: count * stride, extensions: { EXT_meshopt_compression: e }, target: mode === 'ATTRIBUTES' ? 34962 : 34963 }; if (mode === 'ATTRIBUTES') v.byteStride = stride;
  fb += count * stride; fb += -fb & 3; return bufferViews.push(v) - 1;
};
const bytes = (a) => new Uint8Array(a.buffer, a.byteOffset, a.byteLength), acc = (a) => accessors.push(a) - 1;
for (const m of man.meshes) {
  const idx = get(Uint32Array, m.idx, m.ni), [remap, nv] = E.reorderMesh(idx, true, false);
  const perm = (src, k) => { const o = new src.constructor(nv * k); for (let i = 0; i < m.nv; i++) { const d = remap[i]; if (d !== 0xffffffff) for (let q = 0; q < k; q++) o[d * k + q] = src[i * k + q]; } return o; };
  const attributes = {};
  for (const [name, a] of Object.entries(m.attrs)) {
    if (name === 'POSITION') {
      const p = perm(get(Float32Array, a.off, m.nv * 3), 3), mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (let i = 0; i < nv * 3; i++) { mn[i % 3] = Math.min(mn[i % 3], p[i]); mx[i % 3] = Math.max(mx[i % 3], p[i]); }
      attributes.POSITION = acc({ bufferView: bv(E.encodeVertexBuffer(E.encodeFilterExp(p, nv, 12, a.bits ?? 15, 'SharedComponent'), nv, 12), nv, 12, 'ATTRIBUTES', 'EXPONENTIAL'), componentType: 5126, count: nv, type: 'VEC3', min: mn, max: mx });
    } else if (name === 'NORMAL') {
      const n3 = perm(get(Float32Array, a.off, m.nv * 3), 3), n4 = new Float32Array(nv * 4); for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) n4[i * 4 + k] = n3[i * 3 + k];
      attributes.NORMAL = acc({ bufferView: bv(E.encodeVertexBuffer(E.encodeFilterOct(n4, nv, 4, 8), nv, 4), nv, 4, 'ATTRIBUTES', 'OCTAHEDRAL'), componentType: 5120, normalized: true, count: nv, type: 'VEC3' });
    } else {
      const u8 = a.type === 'u8', src = perm(get(u8 ? Uint8Array : Uint16Array, a.off, m.nv * a.n), a.n), st = a.n * (u8 ? 1 : 2);
      attributes[name] = acc({ bufferView: bv(E.encodeVertexBuffer(bytes(src), nv, st), nv, st, 'ATTRIBUTES'), componentType: u8 ? 5121 : 5123, normalized: !a.int, count: nv, type: ['', 'SCALAR', 'VEC2', 'VEC3', 'VEC4'][a.n] });
    }
  }
  const big = nv > 65535, ib = big ? idx : new Uint16Array(idx), is = big ? 4 : 2;
  const indices = acc({ bufferView: bv(E.encodeIndexBuffer(bytes(ib), idx.length, is), idx.length, is, 'TRIANGLES'), componentType: big ? 5125 : 5123, count: idx.length, type: 'SCALAR' });
  meshes.push({ name: m.name, primitives: [{ attributes, indices }] }); nodes.push({ name: m.name, mesh: meshes.length - 1, ...(m.extras ? { extras: m.extras } : {}) });
}
const bin = Buffer.concat(chunks.map((c) => Buffer.from(c.buffer, c.byteOffset, c.byteLength)));
const ext = ['EXT_meshopt_compression', 'KHR_mesh_quantization'];
let js = Buffer.from(JSON.stringify({ asset: { version: '2.0', generator: 'afterglow boreal' }, extensionsUsed: ext, extensionsRequired: ext, scene: 0, scenes: [{ nodes: nodes.map((_, i) => i) }], nodes, meshes, accessors, bufferViews, buffers: [{ byteLength: bin.length }, { byteLength: fb, extensions: { EXT_meshopt_compression: { fallback: true } } }] }));
js = Buffer.concat([js, Buffer.alloc(-js.length & 3, 0x20)]); const head = Buffer.alloc(12); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + js.length + bin.length, 8);
const ch = (n, t) => { const b = Buffer.alloc(8); b.writeUInt32LE(n, 0); b.writeUInt32LE(t, 4); return b; };
fs.writeFileSync(out, Buffer.concat([head, ch(js.length, 0x4e4f534a), js, ch(bin.length, 0x004e4942), bin]));
console.log(out.split('/').pop(), (fs.statSync(out).size / 1e6).toFixed(2), 'MB', man.meshes.reduce((a, m) => a + m.ni / 3, 0), 'tris', man.meshes.length, 'meshes');
