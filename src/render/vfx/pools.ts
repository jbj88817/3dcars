/** Instanced, pooled building blocks of the effects. Writing a particle is a few float stores; nothing allocates after construction. */
import * as THREE from 'three';

export const PREMULT = {
  transparent: true, depthWrite: false, depthTest: true, toneMapped: false, side: THREE.DoubleSide,
  blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
} as const satisfies THREE.ShaderMaterialParameters;

/** Unit quad x -1..1, y 0..1 (strips) or -1..1 (billboards). */
export function quad(y0: number): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, y0, 0, 1, y0, 0, -1, 1, 0, 1, 1, 0], 3)); g.setIndex([0, 1, 2, 2, 1, 3]);
  return g;
}

function instanced(base: THREE.BufferGeometry, n: number): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry(); g.index = base.index; for (const k in base.attributes) g.setAttribute(k, base.attributes[k]);
  g.instanceCount = n; return g;
}
function mesh(g: THREE.BufferGeometry, m: THREE.Material, order: number, name: string) { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.matrixAutoUpdate = false; o.renderOrder = order; o.name = name; o.visible = false; return o; }

/** Partial buffer uploads without garbage. */
class Upload {
  private a = { start: 0, count: 0 }; private b = { start: 0, count: 0 };
  constructor(private buf: THREE.InstancedInterleavedBuffer) {}
  push(start: number, count: number, start2 = 0, count2 = 0) {
    const r = this.buf.updateRanges; r.length = 0; this.a.start = start; this.a.count = count; r.push(this.a);
    if (count2 > 0) { this.b.start = start2; this.b.count = count2; r.push(this.b); }
    this.buf.needsUpdate = true;
  }
}

const STRIDE = 20;
/** Ring buffer of fire-and-forget particles whose whole life is computed in the vertex shader. */
export class Pool {
  readonly mesh: THREE.Mesh; readonly data: Float32Array;
  private up: Upload; private head = 0; private written = 0; private until = -1;
  constructor(readonly cap: number, base: THREE.BufferGeometry, mat: THREE.Material, order: number, name: string) {
    this.data = new Float32Array(cap * STRIDE); for (let i = 0; i < cap; i++) this.data[i * STRIDE + 3] = -1e6;
    const buf = new THREE.InstancedInterleavedBuffer(this.data, STRIDE, 1); buf.setUsage(THREE.DynamicDrawUsage); this.up = new Upload(buf);
    const g = instanced(base, cap); for (let i = 0; i < 5; i++) g.setAttribute(`a${i}`, new THREE.InterleavedBufferAttribute(buf, 4, i * 4));
    this.mesh = mesh(g, mat, order, name);
  }
  put(x: number, y: number, z: number, t: number, vx: number, vy: number, vz: number, life: number, r: number, g: number, b: number, size: number, grow: number, heat: number, drag: number, grav: number, ux: number, uy: number, uz: number, misc: number) {
    const d = this.data; let o = this.head * STRIDE; this.head = (this.head + 1) % this.cap; this.written++;
    d[o++] = x; d[o++] = y; d[o++] = z; d[o++] = t; d[o++] = vx; d[o++] = vy; d[o++] = vz; d[o++] = life; d[o++] = r; d[o++] = g; d[o++] = b; d[o++] = size;
    d[o++] = grow; d[o++] = heat; d[o++] = drag; d[o++] = grav; d[o++] = ux; d[o++] = uy; d[o++] = uz; d[o] = misc; if (t + life > this.until) this.until = t + life;
  }
  flush(t: number) {
    this.mesh.visible = t < this.until; const n = Math.min(this.written, this.cap); if (!n) return; this.written = 0;
    const first = (this.head - n + this.cap) % this.cap;
    if (first + n <= this.cap) this.up.push(first * STRIDE, n * STRIDE); else this.up.push(0, (first + n - this.cap) * STRIDE, first * STRIDE, (this.cap - first) * STRIDE);
  }
}

const RS = 12;
/** Light ribbons. All trails share one time cursor, so a frame uploads one small contiguous block. */
export class Ribbons {
  readonly mesh: THREE.Mesh; private d: Float32Array; private up: Upload; private slot = 0; private tSlot = -1e9; private any = -1e9; private filled = 0;
  private dist: Float32Array;
  constructor(readonly trails: number, readonly slots: number, private life: number, mat: THREE.ShaderMaterial, order: number, name: string) {
    // one extra time slot mirrors slot 0 so that the last segment can read "the next point" across the seam
    this.d = new Float32Array(trails * (slots + 1) * RS); for (let i = 0; i < trails * (slots + 1); i++) this.d[i * RS + 3] = -1e6;
    const buf = new THREE.InstancedInterleavedBuffer(this.d, RS, 1); buf.setUsage(THREE.DynamicDrawUsage); this.up = new Upload(buf); this.dist = new Float32Array(trails);
    const g = instanced(quad(0), trails * slots);
    for (let i = 0; i < 3; i++) { g.setAttribute(`a${i}`, new THREE.InterleavedBufferAttribute(buf, 4, i * 4)); g.setAttribute(`b${i}`, new THREE.InterleavedBufferAttribute(buf, 4, trails * RS + i * 4)); }
    mat.uniforms.uLife.value = life; this.mesh = mesh(g, mat, order, name);
  }
  /** Start this frame's points; call `set` for every trail, then `end`. */
  begin(t: number, step = 1 / 66) {
    if (t - this.tSlot >= step || t < this.tSlot) { this.slot = (this.slot + 1) % this.slots; this.tSlot = t; this.filled++; const o = this.slot * this.trails * RS; for (let i = 0; i < this.trails; i++) this.d[o + i * RS + 11] = 0; }
  }
  private prev(i: number) { return ((this.slot - 1 + this.slots) % this.slots * this.trails + i) * RS; }
  /** Vectors, not twelve numbers: every decimal passed to a call that is not inlined becomes an object. */
  set(i: number, t: number, at: THREE.Vector3, side: THREE.Vector3, w: number, col: ArrayLike<number>, strength: number) {
    const x = at.x, y = at.y, z = at.z;
    const d = this.d, p = this.prev(i); let o = (this.slot * this.trails + i) * RS;
    const dx = x - d[p], dy = y - d[p + 1], dz = z - d[p + 2]; let dist = d[p + 7] + Math.sqrt(dx * dx + dy * dy + dz * dz); if (!(dist < 4000)) dist = 0;
    d[o++] = x; d[o++] = y; d[o++] = z; d[o++] = t; d[o++] = side.x * w; d[o++] = side.y * w; d[o++] = side.z * w; d[o++] = dist; d[o++] = col[0]; d[o++] = col[1]; d[o++] = col[2]; d[o] = strength;
    if (strength > 0) this.any = t;
  }
  end(t: number) {
    const n = this.trails * RS, o = this.slot * n; this.mesh.visible = t - this.any < this.life;
    if (this.slot === 0) { this.d.copyWithin(this.slots * n, 0, n); this.up.push(0, n, this.slots * n, n); } else this.up.push(o, n);
  }
}

/** Small instance lists rewritten every frame (arcs, beams, shells). */
export class Dyn {
  readonly mesh: THREE.Mesh; readonly d: Float32Array; n = 0; private up: Upload; private geo: THREE.InstancedBufferGeometry;
  constructor(readonly cap: number, readonly names: string[], base: THREE.BufferGeometry, mat: THREE.Material, order: number, name: string) {
    const s = names.length * 4; this.d = new Float32Array(cap * s); const buf = new THREE.InstancedInterleavedBuffer(this.d, s, 1); buf.setUsage(THREE.DynamicDrawUsage); this.up = new Upload(buf);
    this.geo = instanced(base, cap); names.forEach((k, i) => this.geo.setAttribute(k, new THREE.InterleavedBufferAttribute(buf, 4, i * 4))); this.mesh = mesh(this.geo, mat, order, name);
  }
  begin() { this.n = 0; }
  /** Offset of the next instance, or -1 when full. */
  next(): number { return this.n < this.cap ? this.n++ * this.names.length * 4 : -1; }
  end() { this.mesh.visible = this.n > 0; this.geo.instanceCount = Math.max(1, this.n); if (this.n) this.up.push(0, this.n * this.names.length * 4); else this.d.fill(0, 0, this.names.length * 4); }
}

/** Instanced opaque props with a tint per instance. */
export class Props {
  readonly mesh: THREE.InstancedMesh; private tint: THREE.InstancedBufferAttribute; n = 0;
  constructor(cap: number, g: THREE.BufferGeometry, mat: THREE.Material, name: string) {
    this.tint = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); this.tint.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iTint', this.tint);
    this.mesh = new THREE.InstancedMesh(g, mat, cap); this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.name = name; this.mesh.matrixAutoUpdate = false;
  }
  begin() { this.n = 0; }
  add(m: THREE.Matrix4, r: number, g: number, b: number) { if (this.n >= this.mesh.instanceMatrix.count) return; this.mesh.setMatrixAt(this.n, m); this.tint.setXYZ(this.n, r, g, b); this.n++; }
  end() { this.mesh.visible = this.n > 0; this.mesh.count = Math.max(1, this.n); if (this.n) { this.mesh.instanceMatrix.needsUpdate = true; this.tint.needsUpdate = true; } }
}

/** Box/lathe soup with a colour + emissive amount per vertex. */
export class PropBuilder {
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private idx: number[] = [];
  add(g: THREE.BufferGeometry, m: THREE.Matrix4 | null, c: string, emissive = 0): this {
    const q = g.index ? g : g; if (m) q.applyMatrix4(m); const o = this.pos.length / 3, k = new THREE.Color(c); this.pos.push(...(q.attributes.position.array as Float32Array)); this.nor.push(...(q.attributes.normal.array as Float32Array));
    for (let i = 0; i < q.attributes.position.count; i++) this.col.push(k.r, k.g, k.b, emissive); if (q.index) for (const i of q.index.array) this.idx.push(i + o); else for (let i = 0; i < q.attributes.position.count; i++) this.idx.push(o + i); return this;
  }
  build(): THREE.BufferGeometry { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute('aCol', new THREE.Float32BufferAttribute(this.col, 4)); g.setIndex(this.idx); return g; }
}
