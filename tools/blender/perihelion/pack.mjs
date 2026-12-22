// raw buffers from kernel.py → one GLB with EXT_meshopt_compression, one node per piece (`name`, far version `name_far`).
// Usage: node pack.mjs out.glb tmp/a tmp/b ...
import fs from 'node:fs';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
const [, , out, ...bases] = process.argv; const chunks = []; let len = 0, fallback = 0; const bufferViews = [], accessors = [], meshes = [], nodes = [];
const push = (u8) => { const off = len; chunks.push(u8); len += u8.length; const pad = -len & 3; if (pad) { chunks.push(new Uint8Array(pad)); len += pad; } return off; };
const bv = (enc, count, stride, mode, filter) => { const e = { buffer: 0, byteOffset: push(enc), byteLength: enc.length, byteStride: stride, count, mode }; if (filter) e.filter = filter; const v = { buffer: 1, byteOffset: fallback, byteLength: count * stride, extensions: { EXT_meshopt_compression: e } }; if (mode === 'ATTRIBUTES') { v.byteStride = stride; v.target = 34962; } else v.target = 34963; fallback += count * stride; fallback += -fallback & 3; return bufferViews.push(v) - 1; };
const acc = (a) => accessors.push(a) - 1, bytes = (a) => new Uint8Array(a.buffer, a.byteOffset, a.byteLength), permute = (src, n, map, count) => { const o = new src.constructor(count * n); for (let i = 0; i < map.length; i++) { const d = map[i]; if (d === 0xffffffff) continue; for (let k = 0; k < n; k++) o[d * n + k] = src[i * n + k]; } return o; };
let tris = 0; const THIN = new Set(['truss_bay', 'mega_bay', 'cable', 'tether', 'masts', 'lamp', 'board', 'chevron', 'bollard', 'crew', 'boom', 'buoy']);
for (const b of bases) {
  const man = JSON.parse(fs.readFileSync(b + '.json', 'utf8')), raw = fs.readFileSync(b + '.bin');
  // `simplify` = [[ratio, metres of error], ...]: levels made here from one dense mesh, open borders locked so neighbours still meet
  const levels = man.simplify ? man.simplify.map((q) => ({ ...man.lods[0], q })) : man.lods;
  levels.forEach((L, li) => {
    let o = raw.byteOffset + L.off; const get = (T, n) => { const a = new T(raw.buffer.slice(o, o + n * T.BYTES_PER_ELEMENT)); o += n * T.BYTES_PER_ELEMENT; return a; };
    const P = get(Float32Array, L.nv * 3), N = get(Float32Array, L.nv * 3), U = get(Float32Array, L.nv * 2), C = get(Uint8Array, L.nv * 4), I0 = get(Uint32Array, L.nt * 3); let I = I0;
    if (L.q) I = MeshoptSimplifier.simplify(I0, P, 3, Math.floor(L.nt * L.q[0]) * 3, L.q[1] / MeshoptSimplifier.getScale(P, 3), ['LockBorder'])[0];
    // smallest level: it takes over at 3.5 x (45 + 2 r) metres (place.ts), so an error of about a pixel there is free. Not for pieces made of thin members: they would vanish
    if (li === 2 && !L.q && !THIN.has(man.name)) { let r = 0; for (let i = 0; i < P.length; i += 3) r = Math.max(r, Math.hypot(P[i], P[i + 1], P[i + 2])); I = MeshoptSimplifier.simplify(I0, P, 3, 0, (0.19 + 0.0084 * Math.min(r, 110)) / MeshoptSimplifier.getScale(P, 3), ['Prune'])[0]; console.log(man.name, 'tiny', L.nt, '→', I.length / 3); }
    tris += I.length / 3; if (L.q) console.log(man.name, li, L.nt, '→', I.length / 3);
    const [remap, nv] = MeshoptEncoder.reorderMesh(I, true, false), pos = permute(P, 3, remap, nv), n3 = permute(N, 3, remap, nv), uv = permute(U, 2, remap, nv), col = permute(C, 4, remap, nv), nor = new Float32Array(nv * 4), mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
    for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) { nor[i * 4 + k] = n3[i * 3 + k]; mn[k] = Math.min(mn[k], pos[i * 3 + k]); mx[k] = Math.max(mx[k], pos[i * 3 + k]); }
    const E = (a, s) => MeshoptEncoder.encodeVertexBuffer(bytes(a), nv, s);
    const attributes = {
      POSITION: acc({ bufferView: bv(E(MeshoptEncoder.encodeFilterExp(pos, nv, 12, 16, 'SharedComponent'), 12), nv, 12, 'ATTRIBUTES', 'EXPONENTIAL'), componentType: 5126, count: nv, type: 'VEC3', min: mn, max: mx }),
      NORMAL: acc({ bufferView: bv(E(MeshoptEncoder.encodeFilterOct(nor, nv, 4, 8), 4), nv, 4, 'ATTRIBUTES', 'OCTAHEDRAL'), componentType: 5120, normalized: true, count: nv, type: 'VEC3' }),
      TEXCOORD_0: acc({ bufferView: bv(E(MeshoptEncoder.encodeFilterExp(uv, nv, 8, 15, 'SharedComponent'), 8), nv, 8, 'ATTRIBUTES', 'EXPONENTIAL'), componentType: 5126, count: nv, type: 'VEC2' }),
      COLOR_0: acc({ bufferView: bv(E(col, 4), nv, 4, 'ATTRIBUTES'), componentType: 5121, normalized: true, count: nv, type: 'VEC4' }),
    };
    const big = nv > 65535, ib = big ? I : new Uint16Array(I), is = big ? 4 : 2, indices = acc({ bufferView: bv(MeshoptEncoder.encodeIndexBuffer(bytes(ib), I.length, is), I.length, is, 'TRIANGLES'), componentType: big ? 5125 : 5123, count: I.length, type: 'SCALAR' });
    const name = man.name + ['', '_far', '_tiny'][li]; meshes.push({ name, primitives: [{ attributes, indices }] }); nodes.push({ name, mesh: meshes.length - 1 });
  });
}
const bin = Buffer.concat(chunks.map((c) => Buffer.from(c.buffer, c.byteOffset, c.byteLength)));
const gltf = { asset: { version: '2.0', generator: 'afterglow perihelion' }, extensionsUsed: ['EXT_meshopt_compression'], extensionsRequired: ['EXT_meshopt_compression'], buffers: [{ byteLength: bin.length }, { byteLength: fallback, extensions: { EXT_meshopt_compression: { fallback: true } } }], bufferViews, accessors, meshes, nodes, scenes: [{ nodes: nodes.map((_, i) => i) }], scene: 0 };
let js = Buffer.from(JSON.stringify(gltf)); js = Buffer.concat([js, Buffer.alloc(-js.length & 3, 32)]);
const head = Buffer.alloc(12), h1 = Buffer.alloc(8), h2 = Buffer.alloc(8); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + js.length + bin.length, 8); h1.writeUInt32LE(js.length, 0); h1.writeUInt32LE(0x4e4f534a, 4); h2.writeUInt32LE(bin.length, 0); h2.writeUInt32LE(0x004e4942, 4);
fs.writeFileSync(out, Buffer.concat([head, h1, js, h2, bin])); console.log(out, `${nodes.length} pieces, ${tris} triangles, ${((28 + js.length + bin.length) / 1048576).toFixed(2)} MB`);
