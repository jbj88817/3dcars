/**
 * Instance field: every facade, sign and prop of the city is one row in a float texture; each frame only the indices of the
 * visible rows are uploaded (one shared buffer), split by piece and level of detail. No allocations after `finish`.
 */
import * as THREE from 'three';

export interface Piece { name: string; lods: (THREE.BufferGeometry | null)[]; center: THREE.Vector3; radius: number }
export type Kit = Map<string, Piece>;

export function readKit(root: THREE.Group): Kit {
  const kit: Kit = new Map();
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    const m = o as THREE.Mesh; if (!m.isMesh) return;
    const raw = m.name || m.parent?.name || '', cut = /^(.*?)[._]?([012])$/.exec(raw); if (!cut) return;
    const name = cut[1], q = +cut[2]; let p = kit.get(name); if (!p) kit.set(name, p = { name, lods: [null, null, null], center: new THREE.Vector3(), radius: 0 });
    p.lods[q] = m.geometry;
  });
  for (const p of kit.values()) {
    if (!p.lods[0]) throw new Error(`shinkai kit: ${p.name} has no level 0`);
    p.lods[1] ??= p.lods[0]; p.lods[2] ??= p.lods[1];
    p.lods[0].computeBoundingBox(); const b = p.lods[0].boundingBox!; b.getCenter(p.center); p.radius = b.min.distanceTo(b.max) / 2;
  }
  return kit;
}

/** seed 0..255, style, param, sign cell */
export type P4 = readonly [number, number, number, number];
/** accent colour (linear) and strength; strength 0 = the piece's own colours */
export type C4 = readonly [number, number, number, number];
const NONE: C4 = [0, 0, 0, 0];

interface Lod { d1: number; d2: number; far: number }
const TEX = 256, CELL = 56;

export class Field {
  readonly group = new THREE.Group();
  readonly tex: { value: THREE.DataTexture | null } = { value: null };
  private names: string[] = []; private pieces: Piece[] = []; private lod: Lod[] = []; private index = new Map<string, number>();
  private data: number[] = []; private kind: number[] = []; private bs: number[] = [];
  count = 0; drawn = 0; tris = 0;
  // runtime
  private K!: Uint8Array; private B!: Float32Array; private order!: Uint32Array;
  private cS!: Float32Array; private cA!: Uint32Array;
  private buf!: THREE.InstancedInterleavedBuffer; private slot!: Uint32Array; private n!: Uint32Array; private geos: THREE.InstancedBufferGeometry[] = []; private meshes: THREE.Mesh[] = []; private nt!: Float32Array;
  private fr = new THREE.Frustum(); private pm = new THREE.Matrix4(); private planes = new Float32Array(24);

  constructor(private kit: Kit, private materialFor: (name: string) => THREE.Material, private lodFor: (name: string, r: number) => Lod) {}

  has(name: string) { return this.kit.has(name); }
  piece(name: string): number {
    let i = this.index.get(name);
    if (i === undefined) { const p = this.kit.get(name); if (!p) throw new Error(`shinkai kit: no piece ${name}`); i = this.pieces.length; this.index.set(name, i); this.pieces.push(p); this.names.push(name); this.lod.push(this.lodFor(name, p.radius)); }
    return i;
  }
  /** Placed upright: position, yaw (local +z turns towards sin,cos), scale. */
  add(name: string, x: number, y: number, z: number, yaw: number, p: P4, c: C4 = NONE, sx = 1, sy = sx, sz = sx): number {
    const cs = Math.cos(yaw), sn = Math.sin(yaw);
    return this.addM(name, sx * cs, 0, sz * sn, x, 0, sy, 0, y, -sx * sn, 0, sz * cs, z, p, c);
  }
  /** Full 3 x 4 matrix, row by row. */
  addM(name: string, a: number, b: number, c: number, x: number, d: number, e: number, f: number, y: number, g: number, h: number, i: number, z: number, p: P4, col: C4 = NONE): number {
    const k = this.piece(name), o = this.pieces[k].center, r = this.pieces[k].radius;
    this.data.push(a, b, c, x, d, e, f, y, g, h, i, z, p[0], p[1], p[2], p[3], col[0], col[1], col[2], col[3]);
    const s = Math.sqrt(Math.max(a * a + d * d + g * g, b * b + e * e + h * h, c * c + f * f + i * i));
    this.kind.push(k); this.bs.push(a * o.x + b * o.y + c * o.z + x, d * o.x + e * o.y + f * o.z + y, g * o.x + h * o.y + i * o.z + z, r * s);
    return this.count++;
  }

  finish(static_ = true) {
    const n = this.count, rows = Math.ceil(n / TEX), T = new Float32Array(TEX * 5 * rows * 4);
    // rows are sorted by cell so a chunk is a contiguous run
    const ids = Array.from({ length: n }, (_, i) => i), B = this.bs, key = new Float64Array(n);
    for (let i = 0; i < n; i++) key[i] = (Math.floor(B[i * 4] / CELL) + 500) * 4096 + (Math.floor(B[i * 4 + 2] / CELL) + 500) + (B[i * 4 + 3] > 60 ? 1e9 : 0);
    ids.sort((a, b) => key[a] - key[b]);
    this.K = new Uint8Array(n); this.B = new Float32Array(n * 4); this.order = new Uint32Array(ids);
    const cs: number[] = [], ca: number[] = [];
    for (let j = 0; j < n; j++) {
      const i = ids[j]; T.set(this.data.slice(i * 20, i * 20 + 20), j * 20); this.K[j] = this.kind[i]; for (let k = 0; k < 4; k++) this.B[j * 4 + k] = B[i * 4 + k];
      if (j === 0 || key[i] !== key[ids[j - 1]]) ca.push(j);
    }
    ca.push(n);
    for (let c = 0; c + 1 < ca.length; c++) {
      let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
      for (let j = ca[c]; j < ca[c + 1]; j++) { const x = this.B[j * 4], y = this.B[j * 4 + 1], z = this.B[j * 4 + 2], r = this.B[j * 4 + 3]; x0 = Math.min(x0, x - r); y0 = Math.min(y0, y - r); z0 = Math.min(z0, z - r); x1 = Math.max(x1, x + r); y1 = Math.max(y1, y + r); z1 = Math.max(z1, z + r); }
      cs.push((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2);
    }
    this.cS = new Float32Array(cs); this.cA = new Uint32Array(ca); this.data = []; this.kind = []; this.bs = [];
    const t = new THREE.DataTexture(T, TEX * 5, rows, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; t.onUpdate = () => { if (static_) t.image.data = null as unknown as Float32Array<ArrayBuffer>; t.onUpdate = null; }; this.tex.value = t;
    // one slot range per piece and level, sized for the worst case
    const per = new Uint32Array(this.pieces.length); for (let j = 0; j < n; j++) per[this.K[j]]++;
    this.slot = new Uint32Array(this.pieces.length * 3 + 1); let at = 0;
    for (let k = 0; k < this.pieces.length; k++) for (let q = 0; q < 3; q++) { this.slot[k * 3 + q] = at; at += per[k]; }
    this.slot[this.pieces.length * 3] = at; this.n = new Uint32Array(this.pieces.length * 3); this.nt = new Float32Array(this.pieces.length * 3);
    this.buf = new THREE.InstancedInterleavedBuffer(new Float32Array(at), 1, 1); this.buf.setUsage(THREE.DynamicDrawUsage);
    for (let k = 0; k < this.pieces.length; k++) for (let q = 0; q < 3; q++) {
      const src = this.pieces[k].lods[q]!, g = new THREE.InstancedBufferGeometry(); g.index = src.index; for (const a of ['position', 'normal', 'uv', '_mat']) g.setAttribute(a, src.attributes[a]);
      g.setAttribute('aI', new THREE.InterleavedBufferAttribute(this.buf, 1, this.slot[k * 3 + q])); g.instanceCount = 0; this.nt[k * 3 + q] = src.index!.count / 3;
      const m = new THREE.Mesh(g, this.materialFor(this.names[k])); m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; m.layers.set(1); m.name = `${this.names[k]}.${q}`;
      m.renderOrder = this.pieces[k].radius > 60 ? 5 : 1 + q; this.geos.push(g); this.meshes.push(m); this.group.add(m);
    }
  }

  /** Chooses what to draw. `detail` scales every distance (quality). */
  cull(camera: THREE.Camera, detail: number) {
    const F = this.planes, e = camera.matrixWorld.elements, cx = e[12], cy = e[13], cz = e[14];
    this.pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); this.fr.setFromProjectionMatrix(this.pm, camera.coordinateSystem, (camera as THREE.PerspectiveCamera).reversedDepth);
    for (let i = 0; i < 6; i++) { const p = this.fr.planes[i]; F[i * 4] = p.normal.x; F[i * 4 + 1] = p.normal.y; F[i * 4 + 2] = p.normal.z; F[i * 4 + 3] = p.constant; }
    const n = this.n, slot = this.slot, out = this.buf.array as Float32Array, B = this.B, K = this.K, S = this.cS, A = this.cA, k2 = 1 / detail; n.fill(0);
    for (let c = 0; c + 1 < A.length; c++) {
      let x = S[c * 4], y = S[c * 4 + 1], z = S[c * 4 + 2], r = S[c * 4 + 3], state = 2;
      for (let i = 0; i < 24; i += 4) { const d = F[i] * x + F[i + 1] * y + F[i + 2] * z + F[i + 3]; if (d < -r) { state = 0; break; } if (d < r) state = 1; }
      if (!state) continue;
      for (let j = A[c], e1 = A[c + 1]; j < e1; j++) {
        x = B[j * 4]; y = B[j * 4 + 1]; z = B[j * 4 + 2]; r = B[j * 4 + 3];
        if (state === 1) { let ok = true; for (let i = 0; i < 24; i += 4) if (F[i] * x + F[i + 1] * y + F[i + 2] * z + F[i + 3] < -r) { ok = false; break; } if (!ok) continue; }
        const k = K[j], L = this.lod[k], d = (Math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy) + (z - cz) * (z - cz)) - r * 0.5) * k2;
        if (d > L.far) continue;
        const q = k * 3 + (d < L.d1 ? 0 : d < L.d2 ? 1 : 2); out[slot[q] + n[q]++] = j;
      }
    }
    this.buf.needsUpdate = true; let drawn = 0, tris = 0;
    for (let q = 0; q < n.length; q++) { this.geos[q].instanceCount = n[q]; this.meshes[q].visible = n[q] > 0; drawn += n[q]; tris += n[q] * this.nt[q]; }
    this.drawn = drawn; this.tris = tris;
  }
  /** Lets the engine compile everything once. */
  warm() { for (const g of this.geos) g.instanceCount = 1; }
  dispose() { this.tex.value?.dispose(); for (const g of this.geos) g.dispose(); }
}
