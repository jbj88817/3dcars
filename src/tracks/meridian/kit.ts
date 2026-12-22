/** Kit loading, batching with distance LOD, and swept geometry that shares the kit's vertex format. */
import * as THREE from 'three';
import type { EnvContext, Quality, TrackFrame, TrackRuntime } from '../../core/types';
import { PREMULT } from '../../render';
import { KIT_FRAG, KIT_VERT, LEAF_FRAG, PARAPET_FRAG } from './glsl';

export const IVORY = 0, TRIM = 1, GOLD = 2, FACADE = 3, STONE = 4, GREEN = 5, BRASS = 6, LAMP = 7, FABRIC = 8, WATER = 9, WOOD = 11, DARK = 13, SAND = 14, HULL = 15, ROCK = 19, GLASS = 22;
export type Kind = 'solid' | 'leaf' | 'glass';
export const TIER: Record<Quality, number> = { low: 0, medium: 1, high: 2, ultra: 3 };

export interface Piece { solid?: THREE.BufferGeometry; leaf?: THREE.BufferGeometry; glass?: THREE.BufferGeometry; tris: number }
const isLeaf = (m: number) => m === 17 || m === 18;

/** Splits a kit mesh into opaque, alpha-tested and glass triangles with one common vertex layout. */
function split(g: THREE.BufferGeometry): Piece {
  const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, D = g.attributes._dat, ix = g.index!, n = ix.count, mat = new Uint8Array(P.count);
  for (let i = 0; i < P.count; i++) mat[i] = Math.round(D.getX(i) * 255);
  const sets: Record<Kind, number[]> = { solid: [], leaf: [], glass: [] };
  for (let i = 0; i < n; i += 3) { const a = ix.getX(i), m = mat[a]; (isLeaf(m) ? sets.leaf : m === GLASS ? sets.glass : sets.solid).push(a, ix.getX(i + 1), ix.getX(i + 2)); }
  const out: Piece = { tris: n / 3 };
  for (const k of ['solid', 'leaf', 'glass'] as Kind[]) {
    const s = sets[k]; if (!s.length) continue; const map = new Int32Array(P.count).fill(-1); let c = 0; const idx = new Uint32Array(s.length), src: number[] = [];
    for (let i = 0; i < s.length; i++) { const v = s[i]; if (map[v] < 0) { map[v] = c++; src.push(v); } idx[i] = map[v]; }
    const pos = new Float32Array(c * 3), nor = new Int8Array(c * 4), uv = new Float32Array(c * 2), dat = new Uint8Array(c * 4);
    for (let i = 0; i < c; i++) { const v = src[i]; pos[i * 3] = P.getX(v); pos[i * 3 + 1] = P.getY(v); pos[i * 3 + 2] = P.getZ(v); nor[i * 4] = N.getX(v) * 127; nor[i * 4 + 1] = N.getY(v) * 127; nor[i * 4 + 2] = N.getZ(v) * 127; uv[i * 2] = U.getX(v); uv[i * 2 + 1] = U.getY(v); dat[i * 4] = mat[v]; dat[i * 4 + 1] = D.getY(v) * 255; dat[i * 4 + 2] = D.getZ(v) * 255; }
    out[k] = geometry(pos, nor, uv, dat, idx);
  }
  return out;
}
export function geometry(pos: Float32Array, nor: Int8Array, uv: Float32Array, dat: Uint8Array, idx: Uint32Array) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('aDat', new THREE.BufferAttribute(dat, 4, true)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere(); g.computeBoundingBox(); return g;
}

export class Kit {
  pieces = new Map<string, Piece[]>();
  solid!: THREE.ShaderMaterial; leaf!: THREE.ShaderMaterial; leafDepth!: THREE.ShaderMaterial; glass!: THREE.ShaderMaterial; solidDepth!: THREE.ShaderMaterial;
  grid = { value: new THREE.Vector4(0, 0, 0, 0) };
  async load(ctx: EnvContext, tex: { pano: THREE.Texture; leaves: THREE.Texture; signs: THREE.Texture }) {
    const m = await ctx.loadModel('meridian/kit.glb');
    m.traverse((o) => { const e = o as THREE.Mesh; if (!e.isMesh) return; const [n, l] = splitName(e.name || e.parent!.name); const a = this.pieces.get(n) ?? []; a[l] = split(e.geometry); this.pieces.set(n, a); });
    const S = ctx.shared, base = { agShadow0: S.agShadow0, agShadow1: S.agShadow1, agShadow2: S.agShadow2, agEnv: S.agEnv, agEnvLod: S.agEnvLod, agNoiseTex: S.agNoiseTex, tPano: { value: tex.pano }, tLeaf: { value: tex.leaves }, tSigns: { value: tex.signs }, uGrid: this.grid };
    this.solid = new THREE.ShaderMaterial({ name: 'mbKit', vertexShader: KIT_VERT, fragmentShader: KIT_FRAG, uniforms: base, side: THREE.DoubleSide });
    this.leaf = new THREE.ShaderMaterial({ name: 'mbLeaf', vertexShader: KIT_VERT, fragmentShader: LEAF_FRAG, uniforms: base, side: THREE.DoubleSide, defines: { FOLIAGE: '' } });
    this.leafDepth = new THREE.ShaderMaterial({ name: 'mbLeafDepth', vertexShader: KIT_VERT, fragmentShader: LEAF_FRAG, uniforms: base, side: THREE.DoubleSide, defines: { FOLIAGE: '', DEPTH_ONLY: '' } });
    this.solidDepth = new THREE.ShaderMaterial({ name: 'mbKitDepth', vertexShader: KIT_VERT, fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }', side: THREE.DoubleSide });
    this.glass = new THREE.ShaderMaterial({ name: 'mbParapet', vertexShader: KIT_VERT, fragmentShader: PARAPET_FRAG, uniforms: base, ...PREMULT });
  }
  get(n: string) { const p = this.pieces.get(n); if (!p) throw new Error(`meridian kit: no piece ${n}`); return p; }
  dispose() { for (const a of this.pieces.values()) for (const p of a) { p?.solid?.dispose(); p?.leaf?.dispose(); p?.glass?.dispose(); } for (const m of [this.solid, this.leaf, this.leafDepth, this.solidDepth, this.glass]) m.dispose(); }
}
const splitName = (s: string): [string, number] => { const m = /^(.*?)[._]?(\d)$/.exec(s)!; return [m[1], +m[2]]; };

interface Item { m: THREE.Matrix4; c: THREE.Vector4; r: number; x: number; y: number; z: number; near: number; far: number; lod: number; geo: (number | undefined)[]; id: number; tid: number; tgeo: (number | undefined)[] }
export interface BatchOpts { layer?: number; shadow?: boolean; leafShadow?: boolean; mat?: THREE.ShaderMaterial }

/**
 * One draw call per kind (stone, leaves, glass) for any number of different pieces. Shadow casters get a twin with the next
 * coarser LOD that only shadow cascades and the reflection cube see; the full model is drawn once, for the main view.
 */
export class Batch {
  private list: { piece: Piece[]; m: THREE.Matrix4; c: THREE.Vector4; near: number; far: number }[] = [];
  meshes: THREE.BatchedMesh[] = []; private twins: (THREE.BatchedMesh | undefined)[] = []; private items: Item[][] = []; private data: Float32Array[] = []; private lods: Int8Array[] = []; private cur = 0;
  constructor(readonly name: string, private kit: Kit, private o: BatchOpts = {}) {}
  get count() { return this.list.length; }
  /** near: LOD 0 up to this distance; far: hidden beyond. Returns the index for move(). */
  put(piece: string | Piece[], m: THREE.Matrix4, c: THREE.Vector4, near = 120, far = 1e9) { this.list.push({ piece: typeof piece === 'string' ? this.kit.get(piece) : piece, m: m.clone(), c, near, far }); return this.list.length - 1; }
  build(parent: THREE.Object3D) {
    const kinds: Kind[] = ['solid', 'leaf', 'glass'], sc = new THREE.Vector3();
    for (const k of kinds) {
      const geos = new Map<THREE.BufferGeometry, number>(); let v = 0, ix = 0, n = 0;
      for (const e of this.list) { let any = false; for (const p of e.piece) { const g = p?.[k]; if (!g) continue; any = true; if (!geos.has(g)) { geos.set(g, -1); v += g.attributes.position.count; ix += g.index!.count; } } if (any) n++; }
      if (!n) continue;
      const mat = this.o.mat ?? (k === 'solid' ? this.kit.solid : k === 'leaf' ? this.kit.leaf : this.kit.glass), b = new THREE.BatchedMesh(n, v, ix, mat);
      b.name = `mb.${this.name}.${k}`; b.sortObjects = false; b.perObjectFrustumCulled = true; b.frustumCulled = false; b.receiveShadow = false; b.layers.set(k === 'glass' ? 1 : (this.o.layer ?? 0)); if (k === 'glass') b.renderOrder = 12;
      const cast = k === 'solid' ? !!this.o.shadow : k === 'leaf' ? !!(this.o.leafShadow ?? this.o.shadow) : false, coarse = (g: (THREE.BufferGeometry | undefined)[], l: number) => { for (let q = Math.min(2, l + 1); q >= 0; q--) if (g[q]) return g[q]!; return g.find((q) => q)!; };
      for (const g of geos.keys()) geos.set(g, b.addGeometry(g));
      let tw: THREE.BatchedMesh | undefined; const tg = new Map<THREE.BufferGeometry, number>();
      if (cast) {
        let tv = 0, ti = 0; for (const e of this.list) { const g = e.piece.map((p) => p?.[k]); if (g.some((q) => q)) for (const l of [0, 1, 2]) { const c = coarse(g, l); if (!tg.has(c)) { tg.set(c, -1); tv += c.attributes.position.count; ti += c.index!.count; } } }
        tw = new THREE.BatchedMesh(n, tv, ti, mat); tw.name = `mb.${this.name}.twin`; tw.sortObjects = false; tw.perObjectFrustumCulled = true; tw.frustumCulled = false; tw.receiveShadow = false; tw.castShadow = true; tw.customDepthMaterial = k === 'leaf' ? this.kit.leafDepth : this.kit.solidDepth; tw.layers.set(3); if (!this.o.layer) { tw.layers.enable(2); b.layers.set(1); }
        for (const g of tg.keys()) tg.set(g, tw.addGeometry(g)); parent.add(tw);
      }
      this.twins.push(tw);
      const items: Item[] = [];
      for (let q = 0; q < this.list.length; q++) {
        const e = this.list[q], src = e.piece.map((p) => p?.[k]), geo = src.map((g) => (g ? geos.get(g) : undefined)); if (geo.every((g) => g === undefined)) { items.push(undefined as never); continue; }
        const first = geo.find((g) => g !== undefined)!, id = b.addInstance(first); b.setMatrixAt(id, e.m); b.setColorAt(id, e.c as never);
        const tgeo = tw ? [0, 1, 2].map((l) => tg.get(coarse(src, l))) : []; let tid = -1; if (tw) { tid = tw.addInstance(tgeo[0]!); tw.setMatrixAt(tid, e.m); tw.setColorAt(tid, e.c as never); }
        const s = (e.piece[0]?.[k] ?? e.piece[1]?.[k])!.boundingSphere!, w = s.center.clone().applyMatrix4(e.m); sc.setFromMatrixScale(e.m);
        items.push({ m: e.m, c: e.c, r: s.radius * Math.max(sc.x, sc.y, sc.z), x: w.x, y: w.y, z: w.z, near: e.near, far: e.far, lod: -2, geo, id, tid, tgeo });
      }
      const D = new Float32Array(items.length * 6).fill(-1); items.forEach((e, i) => { if (e) D.set([e.x, e.y, e.z, e.r, Math.min(e.near, 1e6), Math.min(e.far, 1e6)], i * 6); }); this.data.push(D); this.lods.push(new Int8Array(items.length).fill(-2));
      this.items.push(items); this.meshes.push(b); parent.add(b);
    }
    return this;
  }
  /** Move an instance (moving batches only). */
  move(i: number, m: THREE.Matrix4) { const p = m.elements; for (let q = 0; q < this.items.length; q++) { const e = this.items[q][i], D = this.data[q]; if (!e) continue; this.meshes[q].setMatrixAt(e.id, m); this.twins[q]?.setMatrixAt(e.tid, m); D[i * 6] = p[12]; D[i * 6 + 1] = p[13]; D[i * 6 + 2] = p[14]; } }
  show(i: number, on: boolean) { for (let q = 0; q < this.items.length; q++) { const e = this.items[q][i]; if (e) { this.meshes[q].setVisibleAt(e.id, on); this.twins[q]?.setVisibleAt(e.tid, on); } } }
  /** LOD and distance culling, a slice of the list per frame. All numbers stay in typed arrays and locals: nothing is boxed, nothing allocated. */
  update(cam: THREE.Vector3, scale: number, all = false) {
    const parts = all ? 1 : 6; this.cur = (this.cur + 1) % parts; const cx = cam.x, cy = cam.y, cz = cam.z, from = this.cur;
    for (let q = 0; q < this.data.length; q++) {
      const D = this.data[q], lods = this.lods[q], n = lods.length;
      for (let i = from; i < n; i += parts) {
        const o = i * 6, r = D[o + 3], was = lods[i]; if (r < 0) continue;
        const dx = D[o] - cx, dy = D[o + 1] - cy, dz = D[o + 2] - cz, d2 = dx * dx + dy * dy + dz * dz, near = D[o + 4] * scale, f = D[o + 5] * scale * (was === -1 ? 1 : 1.04) + r, l2 = near * (was < 2 ? 3.39 : 3.2) + r, l1 = near * (was === 0 ? 1.08 : 1) + r, lod = d2 > f * f ? -1 : d2 > l2 * l2 ? 2 : d2 > l1 * l1 ? 1 : 0;
        if (lod !== was) this.swap(q, i, lod);
      }
    }
  }
  private swap(q: number, i: number, want: number) {
    const e = this.items[q][i], b = this.meshes[q], t = this.twins[q]; this.lods[q][i] = want; let lod = want;
    while (lod > 0 && e.geo[lod] === undefined) lod--; if (lod === 0 && e.geo[0] === undefined) lod = e.geo[1] !== undefined ? 1 : 2;
    if (lod === e.lod) return; const g = lod < 0 ? undefined : e.geo[lod]; b.setVisibleAt(e.id, g !== undefined); if (g !== undefined) b.setGeometryIdAt(e.id, g); if (t) { t.setVisibleAt(e.tid, g !== undefined); if (lod >= 0) t.setGeometryIdAt(e.tid, e.tgeo[lod]!); } e.lod = lod;
  }
  dispose() { for (const m of [...this.meshes, ...this.twins]) { m?.removeFromParent(); m?.dispose(); } }
}

// ───────────────────────── sweeps ─────────────────────────
/** Profile point: lateral offset (road x), height above the road (or absolute y when `abs`), material and tag of the strip that starts here. */
export interface Pt { x: number; h: number; m?: number; tag?: number; abs?: boolean; ao?: number; gap?: boolean }
/** Extrudes profiles along the track, flat across the strips, smooth along the road. uv = (metres along, metres across). */
export class Sweeper {
  private pos: number[] = []; private nor: number[] = []; private uv: number[] = []; private dat: number[] = []; private idx: number[] = [];
  out: THREE.BufferGeometry[] = [];
  private fr: TrackFrame; private a = new THREE.Vector3(); private b = new THREE.Vector3(); private n = new THREE.Vector3(); private t = new THREE.Vector3();
  constructor(private T: TrackRuntime) { this.fr = T.makeFrame(); }
  /** `profile(s, frame)` must return the same number of points for every station. Chunks of `chunk` metres become separate geometries. */
  run(s0: number, s1: number, step: number, profile: (s: number, hw: number, y: number) => Pt[], chunk = 180, flip = false) {
    const n = Math.max(1, Math.ceil((s1 - s0) / chunk));
    for (let c = 0; c < n; c++) this.one(mix(s0, s1, c / n), mix(s0, s1, (c + 1) / n), step, profile, flip);
  }
  private one(s0: number, s1: number, step: number, profile: (s: number, hw: number, y: number) => Pt[], flip: boolean) {
    const m = Math.max(1, Math.ceil((s1 - s0) / step)), T = this.T, fr = this.fr, rows: { p: Pt[]; w: THREE.Vector3[]; s: number; t: THREE.Vector3 }[] = [];
    for (let i = 0; i <= m; i++) { const s = mix(s0, s1, i / m); T.frameAt(s, fr); const p = profile(s, fr.width / 2, fr.pos.y), t = fr.t.clone(); rows.push({ p, s, t, w: p.map((q) => { const v = new THREE.Vector3(fr.pos.x + fr.r.x * q.x, 0, fr.pos.z + fr.r.z * q.x); v.y = q.abs ? q.h : fr.pos.y + fr.r.y * Math.max(-fr.width / 2, Math.min(fr.width / 2, q.x)) + q.h; return v; }) }); }
    const k = rows[0].p.length;
    for (let j = 0; j < k - 1; j++) {
      if (rows[0].p[j].gap) continue; const base = this.pos.length / 3; let v0 = 0;
      for (let q = 0; q < j; q++) v0 += rows[0].w[q].distanceTo(rows[0].w[q + 1]);
      for (const r of rows) {
        const A = r.w[j], B = r.w[j + 1], L = A.distanceTo(B); this.a.subVectors(B, A); this.n.crossVectors(this.a, r.t).normalize(); if (flip) this.n.negate();
        for (const e of [0, 1]) { const w = e ? B : A, q = r.p[j]; this.pos.push(w.x, w.y, w.z); this.nor.push(this.n.x * 127, this.n.y * 127, this.n.z * 127, 0); this.uv.push(r.s, v0 + e * L); this.dat.push(q.m ?? IVORY, (r.p[j + e].ao ?? 1) * 255, q.tag ?? 0, 0); }
      }
      for (let i = 0; i < rows.length - 1; i++) { const a = base + i * 2; if (flip) this.idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); else this.idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    this.flush();
  }
  /** Raw quads / lofts: rows of points with the same count, smooth normals. */
  loft(rows: THREE.Vector3[][], m: number, tag = 0, flip = false, uvs?: (i: number, j: number) => [number, number], aos?: (i: number, j: number) => number) {
    const w = rows[0].length, h = rows.length, base = this.pos.length / 3; const du = this.a, dv = this.b;
    let vv = 0; for (let i = 0; i < h; i++) { let uu = 0; if (i) vv += rows[i][w >> 1].distanceTo(rows[i - 1][w >> 1]);
      for (let j = 0; j < w; j++) { const p = rows[i][j]; if (j) uu += p.distanceTo(rows[i][j - 1]); du.subVectors(rows[Math.min(h - 1, i + 1)][j], rows[Math.max(0, i - 1)][j]); dv.subVectors(rows[i][Math.min(w - 1, j + 1)], rows[i][Math.max(0, j - 1)]); this.n.crossVectors(du, dv).normalize(); if (flip) this.n.negate(); this.pos.push(p.x, p.y, p.z); this.nor.push(this.n.x * 127, this.n.y * 127, this.n.z * 127, 0); const t = uvs?.(i, j); this.uv.push(t ? t[0] : uu, t ? t[1] : vv); this.dat.push(m, (aos?.(i, j) ?? 1) * 255, tag, 0); } }
    for (let i = 0; i < h - 1; i++) for (let j = 0; j < w - 1; j++) { const a = base + i * w + j; if (flip) this.idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w); else this.idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
  }
  flush() { if (!this.idx.length) return; this.out.push(geometry(new Float32Array(this.pos), new Int8Array(this.nor.map(Math.round)), new Float32Array(this.uv), new Uint8Array(this.dat), new Uint32Array(this.idx))); this.pos = []; this.nor = []; this.uv = []; this.dat = []; this.idx = []; }
  /** All sweeps as one culled draw call. */
  batch(kit: Kit, name: string, parent: THREE.Object3D, o: BatchOpts = {}) { this.flush(); const b = new Batch(name, kit, o), I = new THREE.Matrix4(), c = new THREE.Vector4(1, 1, 1, 0.5); for (const g of this.out) b.put([{ solid: g, tris: 0 }], I, c); b.build(parent); this.out.forEach((g) => g.dispose()); this.out = []; return b; }
}
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Texture from /assets/meridian, decoded off the main thread. */
export async function texture(file: string, o: { srgb?: boolean; repeat?: 's' | 'both' | 'none'; aniso?: number; scale?: number } = {}): Promise<THREE.Texture> {
  const r = await fetch(`${import.meta.env.BASE_URL}assets/meridian/${file}`); if (!r.ok) throw new Error(`meridian: ${file} ${r.status}`);
  const blob = await r.blob(), opt: ImageBitmapOptions = { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
  let bmp = await createImageBitmap(blob, opt); if (o.scale && o.scale < 1) { const small = await createImageBitmap(blob, { ...opt, resizeWidth: Math.round(bmp.width * o.scale), resizeHeight: Math.round(bmp.height * o.scale), resizeQuality: 'high' }); bmp.close(); bmp = small; }
  const t = new THREE.Texture(bmp); t.flipY = false; t.colorSpace = o.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = o.repeat === 'none' ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; t.wrapT = o.repeat === 'both' ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = o.aniso ?? 4; t.needsUpdate = true; return t;
}
